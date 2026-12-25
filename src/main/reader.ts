import { app, BrowserWindow, protocol } from 'electron'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { unzipSync } from 'fflate'
import type {
  EpisodeFile,
  EpisodeStatus,
  MediaKind,
  ReaderChapterRef,
  ReaderCommand,
  ReaderErrorCode,
  ReaderState,
  ReaderWindowAction,
  TitleDetail,
} from '../shared/types'
import { getSetting, setSetting } from './db'
import { getTitleDetail, savePlaybackProgress } from './library'

export const READER_SCHEME = 'anireader'

const IMAGE_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
}

const ARCHIVE_EXTENSIONS = new Set(['.cbz', '.zip'])
const CBR_EXTENSIONS = new Set(['.cbr'])

function mimeOf(name: string): string | null {
  return IMAGE_MIME[extname(name).toLowerCase()] ?? null
}

function titleNameOf(detail: {
  titleEnglish: string | null
  titleRomaji: string | null
  titleNative: string | null
}): string {
  return detail.titleEnglish || detail.titleRomaji || detail.titleNative || 'بدون عنوان'
}

function filesForNumber(files: EpisodeFile[], number: number): EpisodeFile[] {
  return files.filter((file) => {
    const lo = Math.ceil(file.numberFrom - 1e-9)
    const hi = Math.floor(file.numberTo + 1e-9)
    if (lo > hi) return Math.abs(file.numberFrom - number) < 1e-6
    return number >= lo && number <= hi
  })
}

function initialReaderState(double: boolean, direction: 'rtl' | 'ltr'): ReaderState {
  return {
    seq: 0,
    active: false,
    status: 'starting',
    sessionId: '',
    titleId: null,
    kind: 'manga',
    titleName: '',
    number: null,
    chapterName: null,
    page: 0,
    pageCount: 0,
    double,
    direction,
    chapters: [],
    nextChapter: null,
    prevChapter: null,
    atEnd: false,
    finished: false,
    error: null,
    errorCode: null,
  }
}

interface ChapterPage {
  name: string
  mime: string
  /** للفصول المستخرجة من أرشيف CBZ/ZIP (في الذاكرة) */
  data: Uint8Array | null
  /** لفصول مجلدات الصور (تُقرأ عند الطلب) */
  filePath: string | null
}

interface ReaderSession {
  titleId: number
  titleName: string
  number: number
  chapterName: string
}

interface LoadedChapter {
  pages: ChapterPage[]
  error?: { code: ReaderErrorCode; message: string }
}

function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

/** يفتح فصلاً من أرشيف CBZ/ZIP أو من مجلد صور. */
function loadChapterContent(filePath: string): LoadedChapter {
  if (!existsSync(filePath)) {
    return { pages: [], error: { code: 'no-file', message: 'ملف الفصل غير موجود على القرص.' } }
  }
  let isDir = false
  try {
    isDir = statSync(filePath).isDirectory()
  } catch {
    isDir = false
  }

  if (isDir) {
    let entries
    try {
      entries = readdirSync(filePath, { withFileTypes: true })
    } catch {
      return { pages: [], error: { code: 'folder-failed', message: 'تعذّر قراءة مجلد الصور.' } }
    }
    const names = entries
      .filter((entry) => entry.isFile() && mimeOf(entry.name) !== null)
      .map((entry) => entry.name)
      .sort(naturalCompare)
    const pages: ChapterPage[] = names.map((name) => ({
      name,
      mime: mimeOf(name)!,
      data: null,
      filePath: join(filePath, name),
    }))
    if (pages.length === 0) {
      return { pages: [], error: { code: 'no-images', message: 'لا توجد صور داخل مجلد الفصل.' } }
    }
    return { pages }
  }

  const ext = extname(filePath).toLowerCase()
  if (CBR_EXTENSIONS.has(ext)) {
    return {
      pages: [],
      error: {
        code: 'cbr-unsupported',
        message: 'صيغة CBR غير مدعومة حالياً. حوّل الملف إلى CBZ أو فُك ضغطه إلى مجلد صور ثم أعد الفحص.',
      },
    }
  }
  if (!ARCHIVE_EXTENSIONS.has(ext)) {
    return {
      pages: [],
      error: { code: 'archive-failed', message: 'صيغة الملف غير مدعومة للقراءة. المدعوم: CBZ وZIP ومجلدات الصور.' },
    }
  }

  try {
    const buffer = readFileSync(filePath)
    const entries = unzipSync(new Uint8Array(buffer), {
      filter: (info) => {
        if (info.name.startsWith('__MACOSX/')) return false
        const base = info.name.split('/').pop() ?? ''
        if (!base || base.startsWith('.')) return false
        return mimeOf(base) !== null
      },
    })
    const names = Object.keys(entries).sort(naturalCompare)
    const pages: ChapterPage[] = names.map((name) => {
      const base = name.split('/').pop() ?? name
      return { name: base, mime: mimeOf(base)!, data: entries[name], filePath: null }
    })
    if (pages.length === 0) {
      return { pages: [], error: { code: 'no-images', message: 'لا توجد صور داخل هذا الملف.' } }
    }
    return { pages }
  } catch {
    return {
      pages: [],
      error: { code: 'archive-failed', message: 'تعذّر فتح ملف الفصل. قد يكون الأرشيف تالفاً أو ليس ZIP صالحاً.' },
    }
  }
}

function buildChapters(
  detail: TitleDetail,
  current: { number: number; page: number; pageCount: number; finished: boolean } | null,
): ReaderChapterRef[] {
  const slots: { number: number; status: EpisodeStatus }[] = [
    ...detail.episodes.map((ep) => ({ number: ep.number, status: ep.status })),
    ...detail.extras.map((n) => ({ number: n, status: 'available' as const })),
  ].sort((a, b) => a.number - b.number)
  const progressMap = new Map(detail.progress.map((p) => [p.number, p]))
  return slots.map((slot) => {
    const isCurrent = current !== null && current.number === slot.number
    const prog = progressMap.get(slot.number)
    const finished = isCurrent && current ? current.finished : (prog?.finished ?? false)
    const page = isCurrent && current ? (current.finished ? 0 : current.page) : prog && !prog.finished ? Math.floor(prog.positionSec) : 0
    const pageCount =
      isCurrent && current ? (current.pageCount > 0 ? current.pageCount : null) : prog?.durationSec ? Math.round(prog.durationSec) : null
    return { number: slot.number, status: slot.status, finished, page, pageCount, current: isCurrent }
  })
}

function neighbourChapters(
  chapters: ReaderChapterRef[],
  number: number,
): { nextChapter: number | null; prevChapter: number | null } {
  const available = chapters.filter((chapter) => chapter.status === 'available').map((chapter) => chapter.number)
  return {
    nextChapter: available.find((n) => n > number) ?? null,
    prevChapter: [...available].reverse().find((n) => n < number) ?? null,
  }
}

/** مدير قارئ المانجا: نافذة القارئ، فصول CBZ/المجلدات، بروتوكول الصور، وحفظ تقدم القراءة. */
export class ReaderManager {
  private win: BrowserWindow | null = null
  private state: ReaderState
  private seq = 0
  private busy = false
  private double: boolean
  private direction: 'rtl' | 'ltr'
  private session: ReaderSession | null = null
  private detail: TitleDetail | null = null
  private pages: ChapterPage[] = []
  private pageIndex = 0
  private chapterFinished = false
  private sessionCounter = 0
  private sessionId = ''

  constructor(
    private readonly getDb: () => DatabaseSync,
    private readonly notifyDataChanged: () => void,
  ) {
    this.double = getSetting(this.getDb(), 'reader.double') === '1'
    this.direction = getSetting(this.getDb(), 'reader.direction') === 'ltr' ? 'ltr' : 'rtl'
    this.state = initialReaderState(this.double, this.direction)
    protocol.handle(READER_SCHEME, (request) => this.handleProtocol(request))
  }

  getState(): ReaderState {
    return this.state
  }

  private broadcast(): void {
    const win = this.win
    if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return
    win.webContents.send('reader:event', this.state)
  }

  private emit(partial: Partial<ReaderState>): void {
    this.state = { ...this.state, ...partial, seq: ++this.seq }
    this.broadcast()
  }

  // ===== فتح الفصول =====

  async start(titleId: number, number: number): Promise<void> {
    if (this.busy) return
    this.busy = true
    try {
      const detail = getTitleDetail(this.getDb(), titleId)
      if (!detail) throw new Error('العمل غير موجود في المكتبة.')
      if (detail.kind !== 'manga') throw new Error('هذا العمل ليس مانجا.')
      const files = filesForNumber(detail.files, number)
      if (files.length === 0) throw new Error('لا يوجد ملف فصول متاح لهذا الفصل.')

      // حالة أولية قبل فتح النافذة
      this.state = {
        ...initialReaderState(this.double, this.direction),
        seq: ++this.seq,
        active: true,
        status: 'loading',
        titleId: detail.id,
        kind: detail.kind,
        titleName: titleNameOf(detail),
        number,
        chapterName: files[0].fileName,
        chapters: buildChapters(detail, null),
        ...neighbourChapters(buildChapters(detail, null), number),
      }
      await this.ensureWindow()
      this.loadChapter(detail, number, files[0])
    } finally {
      this.busy = false
    }
  }

  private async ensureWindow(): Promise<BrowserWindow> {
    if (this.win && !this.win.isDestroyed()) {
      if (this.win.isMinimized()) this.win.restore()
      this.win.focus()
      return this.win
    }
    const iconCandidate = app.isPackaged
      ? join(process.resourcesPath, 'icon.png')
      : join(app.getAppPath(), 'build', 'icon.png')
    const win = new BrowserWindow({
      width: 1180,
      height: 840,
      minWidth: 820,
      minHeight: 560,
      frame: false,
      icon: existsSync(iconCandidate) ? iconCandidate : undefined,
      backgroundColor: '#0a0912',
      title: 'AniPlayer — القارئ',
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    })
    this.win = win
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (event, url) => {
      if (!(devUrl && url.startsWith(devUrl))) event.preventDefault()
    })
    win.on('closed', () => this.handleWindowClosed(win))
    if (!app.isPackaged && devUrl) {
      void win.loadURL(`${devUrl.replace(/\/$/, '')}/reader.html`)
    } else {
      void win.loadFile(join(__dirname, '../renderer/reader.html'))
    }
    return win
  }

  private loadChapter(detail: TitleDetail, number: number, file: EpisodeFile): void {
    const loaded = loadChapterContent(file.path)
    this.session = { titleId: detail.id, titleName: titleNameOf(detail), number, chapterName: file.fileName }
    this.detail = detail
    this.pages = loaded.pages
    this.sessionId = `${++this.sessionCounter}-${Date.now().toString(36)}`
    this.pageIndex = 0
    this.chapterFinished = false

    const progress = detail.progress.find((p) => p.number === number)

    if (loaded.error) {
      const chapters = buildChapters(detail, { number, page: 0, pageCount: 0, finished: progress?.finished ?? false })
      const neighbours = neighbourChapters(chapters, number)
      this.emit({
        status: 'error',
        sessionId: this.sessionId,
        titleId: detail.id,
        kind: 'manga',
        titleName: titleNameOf(detail),
        number,
        chapterName: file.fileName,
        page: 0,
        pageCount: 0,
        chapters,
        nextChapter: neighbours.nextChapter,
        prevChapter: neighbours.prevChapter,
        atEnd: false,
        finished: progress?.finished ?? false,
        error: loaded.error.message,
        errorCode: loaded.error.code,
      })
      return
    }

    const pageCount = loaded.pages.length
    const resumePage =
      progress && !progress.finished && progress.positionSec > 0
        ? Math.max(0, Math.min(pageCount - 1, Math.floor(progress.positionSec)))
        : 0
    this.pageIndex = resumePage
    this.chapterFinished = progress?.finished ?? false

    const atEnd = this.computeAtEnd(resumePage, pageCount)
    if (atEnd) this.chapterFinished = true
    const chapters = buildChapters(detail, { number, page: resumePage, pageCount, finished: this.chapterFinished })
    const neighbours = neighbourChapters(chapters, number)
    this.emit({
      active: true,
      status: 'ready',
      sessionId: this.sessionId,
      titleId: detail.id,
      kind: 'manga',
      titleName: titleNameOf(detail),
      number,
      chapterName: file.fileName,
      page: resumePage,
      pageCount,
      chapters,
      nextChapter: neighbours.nextChapter,
      prevChapter: neighbours.prevChapter,
      atEnd,
      finished: this.chapterFinished,
      error: null,
      errorCode: null,
    })
    if (atEnd) {
      this.persist()
      this.notifyDataChanged()
    }
  }

  private playChapterByNumber(number: number): void {
    const titleId = this.session?.titleId ?? this.state.titleId
    if (titleId === null) return
    const detail = getTitleDetail(this.getDb(), titleId)
    if (!detail) return
    const files = filesForNumber(detail.files, number)
    if (files.length === 0) return
    this.loadChapter(detail, number, files[0])
  }

  // ===== التنقل =====

  private computeAtEnd(page: number, pageCount: number): boolean {
    if (pageCount <= 0) return false
    const span = this.double && pageCount > 1 ? 1 : 0
    return page + span >= pageCount - 1
  }

  private chaptersWithCurrent(): ReaderChapterRef[] {
    if (!this.detail || !this.session) return this.state.chapters
    return buildChapters(this.detail, {
      number: this.session.number,
      page: this.pageIndex,
      pageCount: this.pages.length,
      finished: this.chapterFinished,
    })
  }

  private applyPage(nextPage: number): void {
    if (this.state.status !== 'ready' || this.pages.length === 0) return
    const clamped = Math.max(0, Math.min(this.pages.length - 1, Math.round(nextPage)))
    this.pageIndex = clamped
    const atEnd = this.computeAtEnd(clamped, this.pages.length)
    if (atEnd) this.chapterFinished = true
    this.persist()
    this.emit({
      page: clamped,
      atEnd,
      finished: this.chapterFinished,
      chapters: this.chaptersWithCurrent(),
    })
    this.notifyDataChanged()
  }

  private nextPage(): void {
    if (this.state.status !== 'ready') return
    if (this.computeAtEnd(this.pageIndex, this.pages.length)) return
    const step = this.double && this.pages.length > 1 ? 2 : 1
    this.applyPage(this.pageIndex + step)
  }

  private prevPage(): void {
    if (this.state.status !== 'ready') return
    const step = this.double && this.pages.length > 1 ? 2 : 1
    this.applyPage(this.pageIndex - step)
  }

  command(cmd: ReaderCommand): void {
    switch (cmd.type) {
      case 'next-page':
        this.nextPage()
        return
      case 'prev-page':
        this.prevPage()
        return
      case 'go-to-page':
        this.applyPage(cmd.page)
        return
      case 'next-chapter':
        if (this.state.nextChapter !== null) this.playChapterByNumber(this.state.nextChapter)
        return
      case 'prev-chapter':
        if (this.state.prevChapter !== null) this.playChapterByNumber(this.state.prevChapter)
        return
      case 'play-chapter':
        this.playChapterByNumber(cmd.number)
        return
      case 'set-double': {
        this.double = cmd.double
        try {
          setSetting(this.getDb(), 'reader.double', cmd.double ? '1' : '0')
        } catch {
          // تجاهل
        }
        if (this.state.status === 'ready' && this.pages.length > 0) {
          const atEnd = this.computeAtEnd(this.pageIndex, this.pages.length)
          if (atEnd) this.chapterFinished = true
          this.persist()
          this.emit({
            double: cmd.double,
            atEnd,
            finished: this.chapterFinished,
            chapters: this.chaptersWithCurrent(),
          })
          this.notifyDataChanged()
        } else {
          this.emit({ double: cmd.double })
        }
        return
      }
      case 'set-direction': {
        this.direction = cmd.direction
        try {
          setSetting(this.getDb(), 'reader.direction', cmd.direction)
        } catch {
          // تجاهل
        }
        this.emit({ direction: cmd.direction })
        return
      }
    }
  }

  private persist(): void {
    const session = this.session
    if (!session || this.pages.length === 0) return
    savePlaybackProgress(
      this.getDb(),
      session.titleId,
      session.number,
      this.chapterFinished ? 0 : this.pageIndex,
      this.pages.length,
      this.chapterFinished,
    )
  }

  windowAction(action: ReaderWindowAction): void {
    const win = this.win
    if (!win || win.isDestroyed()) return
    if (action === 'minimize') win.minimize()
    else if (action === 'close') win.close()
    else if (action === 'toggle-fullscreen') win.setFullScreen(!win.isFullScreen())
  }

  private handleWindowClosed(win: BrowserWindow): void {
    if (this.win !== win) return
    this.persist()
    this.win = null
    this.session = null
    this.detail = null
    this.pages = []
    this.sessionId = ''
    this.state = { ...initialReaderState(this.double, this.direction), seq: ++this.seq }
    this.notifyDataChanged()
  }

  closeWindow(): void {
    const win = this.win
    if (win && !win.isDestroyed()) win.close()
  }

  dispose(): void {
    this.persist()
    this.session = null
    this.pages = []
    const win = this.win
    this.win = null
    if (win && !win.isDestroyed()) win.destroy()
  }

  // ===== بروتوكول الصور anireader://pages/<sessionId>/<index> =====

  private async handleProtocol(request: Request): Promise<Response> {
    try {
      const url = new URL(request.url)
      const parts = url.pathname.split('/').filter(Boolean)
      if (url.hostname !== 'pages' || parts.length !== 2) return new Response('Not found', { status: 404 })
      const [sid, rawIndex] = parts
      const index = Number(rawIndex)
      if (sid !== this.sessionId || !Number.isInteger(index)) return new Response('Not found', { status: 404 })
      const page = this.pages[index]
      if (!page) return new Response('Not found', { status: 404 })
      let data: Uint8Array
      if (page.data) data = page.data
      else if (page.filePath) data = new Uint8Array(readFileSync(page.filePath))
      else return new Response('Not found', { status: 404 })
      return new Response(data, {
        headers: { 'content-type': page.mime, 'cache-control': 'no-store' },
      })
    } catch {
      return new Response('Error', { status: 500 })
    }
  }
}

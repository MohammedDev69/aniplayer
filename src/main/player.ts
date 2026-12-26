import { app, BrowserWindow } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type {
  EpisodeFile,
  EpisodeStatus,
  MediaKind,
  MpvStatus,
  PlayerCommand,
  PlayerEpisodeRef,
  PlayerState,
  PlayerTrack,
  PlayerWindowAction,
  TitleDetail,
  TitleMarks,
  TitlePrefs,
  UnitProgress,
} from '../shared/types'
import { getSetting, setSetting } from './db'
import {
  getTitleDetail,
  getTitlePrefs,
  saveAudioPref,
  saveMarks,
  savePlaybackProgress,
  saveSubPref,
} from './library'
import { MpvClient } from './mpv'

const OBSERVED_PROPERTIES: [number, string][] = [
  [1, 'time-pos'],
  [2, 'duration'],
  [3, 'pause'],
  [4, 'track-list'],
  [5, 'eof-reached'],
  [6, 'volume'],
  [7, 'mute'],
  [8, 'speed'],
  [9, 'audio-delay'],
  [10, 'sub-delay'],
]

const RESUME_MIN_SECONDS = 5
const FINISH_RATIO = 0.9
const AUTOSAVE_INTERVAL_MS = 5000
const EMIT_THROTTLE_MS = 200

const MPV_MISSING_MESSAGE =
  'مشغّل mpv غير موجود. شغّل الأمر npm run setup:mpv من مجلد المشروع (أو حدّد مسار mpv.exe من الإعدادات) ثم أعد المحاولة.'

interface ActiveSession {
  titleId: number
  kind: MediaKind
  titleName: string
  number: number
  filePath: string
  fileName: string
}

function clampSpeed(value: number): number {
  return Math.max(0.25, Math.min(4, Math.round(value * 100) / 100))
}

function roundDelay(value: number): number {
  return Math.max(-30, Math.min(30, Math.round(value * 1000) / 1000))
}

function initialPlayerState(autoNext: boolean, autoSkipIntro: boolean, speed = 1): PlayerState {
  return {
    seq: 0,
    active: false,
    status: 'starting',
    titleId: null,
    kind: 'anime',
    titleName: '',
    number: null,
    fileName: null,
    position: 0,
    duration: null,
    paused: false,
    volume: 100,
    muted: false,
    speed: clampSpeed(speed),
    audioDelay: 0,
    subDelay: 0,
    audioTracks: [],
    subTracks: [],
    episodes: [],
    nextNumber: null,
    prevNumber: null,
    autoNext,
    autoSkipIntro,
    marks: { introStart: null, introEnd: null },
    fullscreen: false,
    error: null,
    errorCode: null,
    resumedFrom: null,
  }
}

/** مفتاح تعريف المسار لحفظ التفضيل (اللغة أولاً ثم العنوان). */
function trackKey(track: PlayerTrack): string {
  return (track.lang ?? track.title ?? '').trim().toLowerCase()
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

function parseTracks(data: unknown): { audio: PlayerTrack[]; subs: PlayerTrack[] } {
  const list = Array.isArray(data) ? (data as Record<string, unknown>[]) : []
  const audio: PlayerTrack[] = []
  const subs: PlayerTrack[] = []
  for (const raw of list) {
    const type = raw.type
    if (type !== 'audio' && type !== 'sub') continue
    const track: PlayerTrack = {
      id: typeof raw.id === 'number' ? raw.id : 0,
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title : null,
      lang: typeof raw.lang === 'string' && raw.lang.trim() ? raw.lang : null,
      codec: typeof raw.codec === 'string' ? raw.codec : null,
      external: Boolean(raw.external),
      selected: Boolean(raw.selected),
    }
    if (type === 'audio') audio.push(track)
    else subs.push(track)
  }
  return { audio, subs }
}

function buildEpisodeRefs(detail: TitleDetail): PlayerEpisodeRef[] {
  const slots: { number: number; status: EpisodeStatus }[] = [
    ...detail.episodes.map((ep) => ({ number: ep.number, status: ep.status })),
    ...detail.extras.map((n) => ({ number: n, status: 'available' as const })),
  ].sort((a, b) => a.number - b.number)
  const progressMap = new Map<number, UnitProgress>(detail.progress.map((p) => [p.number, p]))
  return slots.map((slot) => {
    const prog = progressMap.get(slot.number)
    return {
      number: slot.number,
      status: slot.status,
      finished: prog?.finished ?? false,
      positionSec: prog && !prog.finished ? prog.positionSec : 0,
      durationSec: prog?.durationSec ?? null,
    }
  })
}

function neighbourNumbers(
  episodes: PlayerEpisodeRef[],
  number: number,
): { nextNumber: number | null; prevNumber: number | null } {
  const available = episodes.filter((ep) => ep.status === 'available').map((ep) => ep.number)
  return {
    nextNumber: available.find((n) => n > number) ?? null,
    prevNumber: [...available].reverse().find((n) => n < number) ?? null,
  }
}

/** يبحث عن mpv بالترتيب: متغير البيئة، إعداد المستخدم، النسخة المرفقة، ثم PATH. */
export function resolveMpv(db: DatabaseSync): MpvStatus {
  const candidates: { path: string; source: NonNullable<MpvStatus['source']> }[] = []
  const envPath = process.env['ANIPLAYER_MPV_PATH']
  if (envPath) candidates.push({ path: envPath, source: 'env' })
  const settingPath = getSetting(db, 'mpv.path')?.trim()
  if (settingPath) candidates.push({ path: settingPath, source: 'setting' })
  const bundled = app.isPackaged
    ? join(process.resourcesPath, 'mpv', 'mpv.exe')
    : join(app.getAppPath(), 'vendor', 'mpv', 'mpv.exe')
  candidates.push({ path: bundled, source: 'bundled' })
  for (const dir of (process.env['PATH'] ?? '').split(';')) {
    const clean = dir.trim().replace(/^"|"$/g, '')
    if (clean) candidates.push({ path: join(clean, 'mpv.exe'), source: 'path' })
  }
  for (const candidate of candidates) {
    if (candidate.path && existsSync(candidate.path)) return { path: candidate.path, source: candidate.source }
  }
  return { path: null, source: null }
}

export class PlayerManager {
  private win: BrowserWindow | null = null
  private mpv: MpvClient | null = null
  private session: ActiveSession | null = null
  private state: PlayerState
  private autoNext: boolean
  private autoSkipIntro: boolean
  private speed: number
  private introSkipped = false
  private prefs: TitlePrefs = { audioKey: null, subKey: null }
  private seq = 0
  private busy = false
  private pipeCounter = 0
  private currentPosition = 0
  private currentDuration: number | null = null
  private currentFinished = false
  private lastSaveAt = 0
  private lastEmitAt = 0
  private lastNotifyAt = 0
  private fullscreenRequested = false

  constructor(
    private readonly getDb: () => DatabaseSync,
    private readonly notifyDataChanged: () => void,
  ) {
    this.autoNext = getSetting(this.getDb(), 'player.autoNext') !== '0'
    this.autoSkipIntro = getSetting(this.getDb(), 'player.autoSkipIntro') === '1'
    const rawSpeed = Number.parseFloat(getSetting(this.getDb(), 'player.speed') ?? '1')
    this.speed = Number.isFinite(rawSpeed) ? clampSpeed(rawSpeed) : 1
    this.state = initialPlayerState(this.autoNext, this.autoSkipIntro, this.speed)
  }

  getState(): PlayerState {
    return this.state
  }

  getMpvStatus(): MpvStatus {
    return resolveMpv(this.getDb())
  }

  private broadcast(): void {
    const win = this.win
    if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return
    win.webContents.send('player:event', this.state)
  }

  private emit(partial: Partial<PlayerState>, throttleable = false): void {
    this.lastEmitAt = Date.now()
    this.state = { ...this.state, ...partial, seq: ++this.seq }
    if (throttleable) return
    this.broadcast()
  }

  private emitPosition(): void {
    const now = Date.now()
    if (now - this.lastEmitAt < EMIT_THROTTLE_MS) return
    this.lastEmitAt = now
    this.state = {
      ...this.state,
      position: this.currentPosition,
      duration: this.currentDuration,
      seq: ++this.seq,
    }
    this.broadcast()
  }

  // ===== بدء التشغيل =====

  async start(titleId: number, number: number): Promise<void> {
    if (this.busy) return
    this.busy = true
    try {
      const db = this.getDb()
      const detail = getTitleDetail(db, titleId)
      if (!detail) throw new Error('العمل غير موجود في المكتبة.')
      const files = filesForNumber(detail.files, number)
      if (files.length === 0) throw new Error('لا يوجد ملف فيديو متاح لهذه الحلقة.')

      const resolved = resolveMpv(db)
      // حالة أولية قبل فتح النافذة حتى تقرأها الصفحة عند أول تحميل
      const episodes = buildEpisodeRefs(detail)
      const neighbours = neighbourNumbers(episodes, number)
      this.state = {
        ...initialPlayerState(this.autoNext, this.autoSkipIntro, this.speed),
        seq: ++this.seq,
        active: true,
        status: 'loading',
        titleId: detail.id,
        kind: detail.kind,
        titleName: titleNameOf(detail),
        number,
        fileName: files[0].fileName,
        volume: this.state.volume,
        episodes,
        nextNumber: neighbours.nextNumber,
        prevNumber: neighbours.prevNumber,
      }

      await this.ensureWindow()
      if (!resolved.path) {
        this.emit({
          status: 'error',
          errorCode: 'mpv-missing',
          error: MPV_MISSING_MESSAGE,
          paused: false,
          audioTracks: [],
          subTracks: [],
          episodes: [],
          nextNumber: null,
          prevNumber: null,
        })
        return
      }

      let ready = false
      try {
        ready = await this.ensureMpv()
      } catch {
        ready = false
      }
      if (!ready) {
        this.emit({
          status: 'error',
          errorCode: 'mpv-failed',
          error: 'تعذّر تشغيل مشغّل mpv. تأكد من سلامة الملف أو أعد تثبيته عبر npm run setup:mpv.',
          paused: false,
        })
        return
      }
      // جلسة جديدة تبدأ بتأخير صفر للصوت والترجمة (قد يكون mpv ما زال يعمل من جلسة سابقة)
      void this.mpv?.setProperty('audio-delay', 0).catch(() => undefined)
      void this.mpv?.setProperty('sub-delay', 0).catch(() => undefined)
      await this.loadEpisode(detail, number, files[0])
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
    const win = new BrowserWindow({
      width: 1280,
      height: 760,
      minWidth: 880,
      minHeight: 540,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      title: 'AniPlayer — المشغل',
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    })
    this.win = win
    this.fullscreenRequested = false
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (event, url) => {
      if (!(devUrl && url.startsWith(devUrl))) event.preventDefault()
    })
    win.on('closed', () => this.handleWindowClosed(win))
    win.on('enter-full-screen', () => {
      if (this.win !== win) return
      this.fullscreenRequested = true
      this.emit({ fullscreen: true })
    })
    win.on('leave-full-screen', () => {
      if (this.win !== win) return
      this.fullscreenRequested = false
      this.emit({ fullscreen: false })
    })
    if (!app.isPackaged && devUrl) {
      void win.loadURL(`${devUrl.replace(/\/$/, '')}/player.html`)
    } else {
      void win.loadFile(join(__dirname, '../renderer/player.html'))
    }
    return win
  }

  private async ensureMpv(): Promise<boolean> {
    if (this.mpv?.isRunning()) return true
    const db = this.getDb()
    const resolved = resolveMpv(db)
    const win = this.win
    if (!resolved.path || !win || win.isDestroyed()) return false

    const hwnd = win.getNativeWindowHandle().readBigUInt64LE(0).toString()
    const pipePath = `\\\\.\\pipe\\aniplayer-mpv-${process.pid}-${++this.pipeCounter}`
    const rawVolume = Number.parseInt(getSetting(db, 'player.volume') ?? '100', 10)
    const volume = Number.isFinite(rawVolume) ? Math.max(0, Math.min(100, rawVolume)) : 100
    const args = [
      '--no-config',
      '--idle=yes',
      '--force-window=yes',
      '--keep-open=yes',
      '--osc=no',
      '--osd-level=0',
      // فك الترميز برمجياً: أكثر استقراراً من dxva2/d3d11va على كروت الرسوميات القديمة (تعليق بعد seek سريع)
      '--hwdec=no',
      `--wid=${hwnd}`,
      '--no-terminal',
      '--msg-level=all=error',
      '--save-position-on-quit=no',
      '--slang=ara,ar,eng,en',
      '--alang=jpn,ja',
      '--audio-client-name=AniPlayer',
      `--volume=${volume}`,
      `--speed=${this.speed}`,
    ]
    const mpv = new MpvClient(resolved.path, args, pipePath, {
      onProperty: (event) => this.handleProperty(event.name, event.data),
      onEvent: (event, payload) => this.handleMpvEvent(event, payload),
      onExit: () => this.handleMpvExit(),
    })
    try {
      await mpv.start()
    } catch (error) {
      mpv.kill()
      throw error
    }
    this.mpv = mpv
    for (const [id, name] of OBSERVED_PROPERTIES) {
      try {
        await mpv.observe(id, name)
      } catch {
        // خاصية غير مدعومة في هذا الإصدار — نتجاهلها
      }
    }
    return true
  }

  private async loadEpisode(detail: TitleDetail, number: number, file: EpisodeFile): Promise<void> {
    const mpv = this.mpv
    if (!mpv) throw new Error('المشغل غير جاهز.')
    // حفظ تقدم الحلقة الحالية قبل الانتقال إلى غيرها
    this.saveNow()
    this.introSkipped = false
    this.prefs = getTitlePrefs(this.getDb(), detail.id)
    const progress = detail.progress.find((p) => p.number === number)
    const resumeFrom =
      progress &&
      !progress.finished &&
      progress.positionSec >= RESUME_MIN_SECONDS &&
      (progress.durationSec === null || progress.positionSec < progress.durationSec * FINISH_RATIO)
        ? progress.positionSec
        : null

    const titleName = titleNameOf(detail)
    this.session = {
      titleId: detail.id,
      kind: detail.kind,
      titleName,
      number,
      filePath: file.path,
      fileName: file.fileName,
    }
    this.currentPosition = resumeFrom ?? 0
    this.currentDuration = progress?.durationSec ?? null
    this.currentFinished = progress?.finished ?? false
    this.lastSaveAt = Date.now()
    this.lastEmitAt = 0

    const episodes = buildEpisodeRefs(detail)
    const { nextNumber, prevNumber } = neighbourNumbers(episodes, number)
    this.emit({
      active: true,
      status: 'loading',
      titleId: detail.id,
      kind: detail.kind,
      titleName,
      number,
      fileName: file.fileName,
      position: resumeFrom ?? 0,
      duration: progress?.durationSec ?? null,
      paused: false,
      audioTracks: [],
      subTracks: [],
      episodes,
      nextNumber,
      prevNumber,
      error: null,
      errorCode: null,
      resumedFrom: resumeFrom,
      marks: detail.marks,
      audioDelay: 0,
      subDelay: 0,
    })

    const args: (string | number)[] = ['loadfile', file.path, 'replace', -1]
    if (resumeFrom !== null) args.push(`start=${resumeFrom.toFixed(2)}`)
    try {
      await mpv.command(...args)
    } catch {
      this.emit({
        status: 'error',
        errorCode: 'load-failed',
        error: 'تعذّر تشغيل الملف.',
        paused: false,
      })
    }
  }

  private async playEpisodeByNumber(number: number): Promise<void> {
    const titleId = this.session?.titleId ?? this.state.titleId
    if (titleId === null) throw new Error('لا يوجد عمل نشط.')
    const detail = getTitleDetail(this.getDb(), titleId)
    if (!detail) throw new Error('العمل غير موجود في المكتبة.')
    const files = filesForNumber(detail.files, number)
    if (files.length === 0) throw new Error('لا يوجد ملف فيديو متاح لهذه الحلقة.')
    if (!this.win || this.win.isDestroyed()) await this.ensureWindow()
    let ready = false
    try {
      ready = await this.ensureMpv()
    } catch {
      ready = false
    }
    if (!ready) {
      this.emit({ status: 'error', errorCode: 'mpv-missing', error: MPV_MISSING_MESSAGE, paused: false })
      return
    }
    await this.loadEpisode(detail, number, files[0])
  }

  // ===== أحداث mpv =====

  private handleProperty(name: string, data: unknown): void {
    switch (name) {
      case 'time-pos': {
        if (typeof data !== 'number') return
        this.currentPosition = data
        if (this.state.status === 'playing') this.maybeAutoSkipIntro(data)
        if (this.state.status === 'playing' || this.state.status === 'paused') this.emitPosition()
        this.maybeAutoSave()
        return
      }
      case 'duration': {
        this.currentDuration = typeof data === 'number' && data > 0 ? data : null
        if (this.state.status !== 'error' && this.state.status !== 'starting') {
          this.emit({ duration: this.currentDuration })
        }
        return
      }
      case 'pause': {
        const paused = Boolean(data)
        if (this.state.status === 'playing' || this.state.status === 'paused') {
          this.emit({ paused, status: paused ? 'paused' : 'playing' })
          if (paused) {
            this.saveNow()
            this.notifyDataChanged()
          }
        }
        return
      }
      case 'track-list': {
        const { audio, subs } = parseTracks(data)
        this.emit({ audioTracks: audio, subTracks: subs })
        this.maybeApplyPrefs(audio, subs)
        return
      }
      case 'eof-reached': {
        if (data === true) this.handleEof()
        return
      }
      case 'volume': {
        if (typeof data !== 'number') return
        const volume = Math.max(0, Math.min(100, Math.round(data)))
        if (volume !== this.state.volume) {
          this.emit({ volume })
          try {
            setSetting(this.getDb(), 'player.volume', String(volume))
          } catch {
            // تجاهل فشل حفظ الإعداد
          }
        }
        return
      }
      case 'mute': {
        this.emit({ muted: Boolean(data) })
        return
      }
      case 'speed': {
        if (typeof data !== 'number' || !Number.isFinite(data)) return
        const speed = clampSpeed(data)
        if (speed !== this.state.speed) {
          this.speed = speed
          this.emit({ speed })
          try {
            setSetting(this.getDb(), 'player.speed', String(speed))
          } catch {
            // تجاهل فشل حفظ الإعداد
          }
        }
        return
      }
      case 'audio-delay': {
        if (typeof data !== 'number' || !Number.isFinite(data)) return
        const audioDelay = roundDelay(data)
        if (audioDelay !== this.state.audioDelay) this.emit({ audioDelay })
        return
      }
      case 'sub-delay': {
        if (typeof data !== 'number' || !Number.isFinite(data)) return
        const subDelay = roundDelay(data)
        if (subDelay !== this.state.subDelay) this.emit({ subDelay })
        return
      }
    }
  }

  private handleMpvEvent(event: string, payload: Record<string, unknown>): void {
    if (event === 'start-file') {
      if (this.session) this.emit({ status: 'loading', paused: false, audioTracks: [], subTracks: [] })
      return
    }
    if (event === 'file-loaded') {
      if (this.session) {
        const current = this.session
        const episodes = this.state.episodes.map((ep) =>
          ep.number === current.number ? { ...ep, positionSec: this.currentPosition } : ep,
        )
        this.emit({ status: 'playing', paused: false, error: null, errorCode: null, episodes })
      }
      return
    }
    if (event === 'end-file') {
      if (payload.reason === 'error' && this.session) {
        this.emit({
          status: 'error',
          errorCode: 'load-failed',
          error: 'تعذّر تشغيل الملف. قد يكون الملف تالفاً أو غير مدعوم.',
          paused: false,
        })
      }
    }
  }

  private handleMpvExit(): void {
    this.mpv = null
    const win = this.win
    if (!win || win.isDestroyed()) return
    if (this.session) {
      this.saveNow()
      this.notifyDataChanged()
    }
    this.emit({
      status: 'error',
      errorCode: 'mpv-failed',
      error: 'توقف مشغّل mpv بشكل غير متوقع.',
      paused: false,
    })
  }

  // ===== تخطي المقدمة وتفضيلات المسارات =====

  private maybeAutoSkipIntro(position: number): void {
    if (this.introSkipped || !this.autoSkipIntro) return
    const { introStart, introEnd } = this.state.marks
    if (introStart === null || introEnd === null || introEnd - introStart < 2) return
    if (position < introStart || position >= introEnd - 1.5) return
    this.introSkipped = true
    const mpv = this.mpv
    if (mpv?.isRunning()) void mpv.command('seek', introEnd, 'absolute').catch(() => undefined)
  }

  /** يطبّق تفضيلات الصوت/الترجمة المحفوظة للعمل على قائمة المسارات الحالية (عملية خاملة قابلة للتكرار). */
  private maybeApplyPrefs(audio: PlayerTrack[], subs: PlayerTrack[]): void {
    if (this.state.status !== 'playing' && this.state.status !== 'paused') return
    const mpv = this.mpv
    if (!mpv?.isRunning()) return
    const { audioKey, subKey } = this.prefs
    if (audioKey !== null) {
      const key = audioKey.toLowerCase()
      const track = audio.find((item) => trackKey(item) === key)
      if (track && !track.selected) void mpv.setProperty('aid', track.id).catch(() => undefined)
    }
    if (subKey === 'off') {
      if (subs.some((item) => item.selected)) void mpv.setProperty('sid', 'no').catch(() => undefined)
    } else if (subKey !== null) {
      const key = subKey.toLowerCase()
      const track = subs.find((item) => trackKey(item) === key)
      if (track && !track.selected) void mpv.setProperty('sid', track.id).catch(() => undefined)
    }
  }

  // ===== نهاية الحلقة =====

  private handleEof(): void {
    const session = this.session
    if (!session) return
    if (this.state.status === 'ended' || this.state.status === 'error' || this.state.status === 'loading') return
    this.currentFinished = true
    this.saveNow()
    this.notifyDataChanged()

    if (this.autoNext && this.state.nextNumber !== null) {
      void this.playEpisodeByNumber(this.state.nextNumber).catch(() => {
        this.emit({ status: 'ended', paused: true, position: this.currentDuration ?? this.currentPosition })
      })
      return
    }
    const episodes = this.state.episodes.map((ep) =>
      ep.number === session.number ? { ...ep, finished: true, positionSec: 0 } : ep,
    )
    this.emit({
      status: 'ended',
      paused: true,
      position: this.currentDuration ?? this.currentPosition,
      duration: this.currentDuration,
      episodes,
    })
  }

  // ===== حفظ التقدم =====

  private saveNow(): void {
    const session = this.session
    if (!session) return
    const duration = this.currentDuration
    const position = this.currentPosition
    const finishedByRatio = duration !== null && duration > 0 && position >= duration * FINISH_RATIO
    const finished = this.currentFinished || finishedByRatio
    if (!finished && position < 1) {
      this.lastSaveAt = Date.now()
      return
    }
    savePlaybackProgress(
      this.getDb(),
      session.titleId,
      session.number,
      finished ? 0 : position,
      duration,
      finished,
    )
    if (finished) this.currentFinished = true
    this.lastSaveAt = Date.now()
  }

  private maybeAutoSave(): void {
    const session = this.session
    if (!session) return
    if (this.state.status !== 'playing' && this.state.status !== 'paused') return
    if (Date.now() - this.lastSaveAt < AUTOSAVE_INTERVAL_MS) return
    const wasFinished = this.currentFinished
    this.saveNow()
    const changed = !wasFinished && this.currentFinished
    if (changed) {
      const episodes = this.state.episodes.map((ep) =>
        ep.number === session.number ? { ...ep, finished: true, positionSec: 0 } : ep,
      )
      this.emit({
        episodes,
        position: this.currentPosition,
        duration: this.currentDuration,
        status: this.state.status,
        paused: this.state.paused,
      })
    }
    // كل 5 ثوانٍ تكفي لحفظ التقدم في القاعدة، لكن إبلاغ الواجهة بكل حفظ يسبب إعادة تحميل كاملة متكررة
    if (changed || Date.now() - this.lastNotifyAt >= 30_000) {
      this.lastNotifyAt = Date.now()
      this.notifyDataChanged()
    }
  }

  // ===== أوامر الواجهة =====

  command(cmd: PlayerCommand): void {
    if (cmd.type === 'set-auto-next') {
      this.autoNext = cmd.enabled
      try {
        setSetting(this.getDb(), 'player.autoNext', cmd.enabled ? '1' : '0')
      } catch {
        // تجاهل
      }
      this.emit({ autoNext: cmd.enabled })
      return
    }
    if (cmd.type === 'set-auto-skip-intro') {
      this.autoSkipIntro = cmd.enabled
      try {
        setSetting(this.getDb(), 'player.autoSkipIntro', cmd.enabled ? '1' : '0')
      } catch {
        // تجاهل
      }
      this.introSkipped = false
      this.emit({ autoSkipIntro: cmd.enabled })
      return
    }
    if (cmd.type === 'set-marks') {
      const titleId = this.session?.titleId ?? this.state.titleId
      if (titleId === null) return
      const marks: TitleMarks = { introStart: cmd.introStart, introEnd: cmd.introEnd }
      saveMarks(this.getDb(), titleId, marks)
      this.introSkipped = false
      this.emit({ marks })
      this.notifyDataChanged()
      return
    }
    if (cmd.type === 'play-episode') {
      void this.playEpisodeByNumber(cmd.number).catch(() => undefined)
      return
    }
    if (cmd.type === 'next') {
      if (this.state.nextNumber !== null) {
        void this.playEpisodeByNumber(this.state.nextNumber).catch(() => undefined)
      }
      return
    }
    if (cmd.type === 'prev') {
      if (this.state.prevNumber !== null) {
        void this.playEpisodeByNumber(this.state.prevNumber).catch(() => undefined)
      }
      return
    }
    if (cmd.type === 'replay') {
      void this.replay()
      return
    }

    const mpv = this.mpv
    if (!mpv || !mpv.isRunning()) return
    const status = this.state.status

    if (status === 'loading' || status === 'starting' || status === 'error') {
      // الصوت مسموح حتى أثناء التحميل
      if (cmd.type === 'set-volume') void mpv.setProperty('volume', cmd.volume).catch(() => undefined)
      return
    }

    switch (cmd.type) {
      case 'toggle-pause': {
        if (status === 'ended') {
          void this.replay()
          return
        }
        void mpv.command('cycle', 'pause').catch(() => undefined)
        return
      }
      case 'seek': {
        const max = this.currentDuration ?? cmd.position
        const position = Math.max(0, Math.min(cmd.position, max))
        void mpv.command('seek', position, 'absolute').catch(() => undefined)
        return
      }
      case 'seek-by': {
        void mpv.command('seek', cmd.delta, 'relative').catch(() => undefined)
        return
      }
      case 'set-volume': {
        void mpv.setProperty('volume', cmd.volume).catch(() => undefined)
        return
      }
      case 'toggle-mute': {
        void mpv.command('cycle', 'mute').catch(() => undefined)
        return
      }
      case 'set-audio': {
        if (cmd.id > 0) {
          const titleId = this.session?.titleId ?? this.state.titleId
          const track = this.state.audioTracks.find((item) => item.id === cmd.id)
          if (track && titleId !== null) {
            const key = trackKey(track)
            if (key) {
              // تحديث النسخة المخزنة قبل إرسال الأمر حتى لا تعيد track-list التالية التطبيق القديم
              this.prefs = { ...this.prefs, audioKey: key }
              saveAudioPref(this.getDb(), titleId, key)
            }
          }
          void mpv.setProperty('aid', cmd.id).catch(() => undefined)
        }
        return
      }
      case 'set-sub': {
        const titleId = this.session?.titleId ?? this.state.titleId
        if (titleId !== null) {
          if (cmd.id === null) {
            this.prefs = { ...this.prefs, subKey: 'off' }
            saveSubPref(this.getDb(), titleId, 'off')
          } else {
            const track = this.state.subTracks.find((item) => item.id === cmd.id)
            const key = track ? trackKey(track) : ''
            if (key) {
              this.prefs = { ...this.prefs, subKey: key }
              saveSubPref(this.getDb(), titleId, key)
            }
          }
        }
        void mpv.setProperty('sid', cmd.id === null ? 'no' : cmd.id).catch(() => undefined)
        return
      }
      case 'set-speed': {
        const speed = clampSpeed(cmd.speed)
        this.speed = speed
        this.emit({ speed })
        try {
          setSetting(this.getDb(), 'player.speed', String(speed))
        } catch {
          // تجاهل فشل حفظ الإعداد
        }
        void mpv.setProperty('speed', speed).catch(() => undefined)
        return
      }
      case 'set-audio-delay': {
        const audioDelay = roundDelay(cmd.delay)
        this.emit({ audioDelay })
        void mpv.setProperty('audio-delay', audioDelay).catch(() => undefined)
        return
      }
      case 'set-sub-delay': {
        const subDelay = roundDelay(cmd.delay)
        this.emit({ subDelay })
        void mpv.setProperty('sub-delay', subDelay).catch(() => undefined)
        return
      }
    }
  }

  private async replay(): Promise<void> {
    const mpv = this.mpv
    if (!mpv || !mpv.isRunning() || !this.session) return
    this.currentFinished = false
    this.introSkipped = false
    this.currentPosition = 0
    this.lastSaveAt = Date.now()
    try {
      await mpv.command('seek', 0, 'absolute')
      await mpv.setProperty('pause', false)
    } catch {
      return
    }
    this.emit({
      status: 'playing',
      paused: false,
      position: 0,
      duration: this.currentDuration,
      resumedFrom: null,
    })
  }

  windowAction(action: PlayerWindowAction): void {
    const win = this.win
    if (!win || win.isDestroyed()) return
    if (action === 'minimize') win.minimize()
    else if (action === 'close') win.close()
    // win.isFullScreen() قد يعيد false لهذه النافذة الشفافة رغم دخولها ملء الشاشة، لذا نتتبّع الحالة بأنفسنا
    else if (action === 'toggle-fullscreen') win.setFullScreen(!this.fullscreenRequested)
  }

  // ===== الإغلاق =====

  private handleWindowClosed(win: BrowserWindow): void {
    if (this.win !== win) return
    this.saveNow()
    this.session = null
    this.win = null
    this.killMpv()
    this.state = { ...initialPlayerState(this.autoNext, this.autoSkipIntro, this.speed), seq: ++this.seq }
    this.notifyDataChanged()
  }

  private killMpv(): void {
    const mpv = this.mpv
    if (!mpv) return
    this.mpv = null
    mpv.quit()
  }

  /** إغلاق نافذة المشغل (عند إغلاق النافذة الرئيسية). */
  closeWindow(): void {
    const win = this.win
    if (win && !win.isDestroyed()) win.close()
  }

  /** عند خروج التطبيق: حفظ فوري ثم إنهاء mpv قسرياً لمنع أي عملية معلقة. */
  dispose(): void {
    this.saveNow()
    this.session = null
    const mpv = this.mpv
    this.mpv = null
    if (mpv) {
      mpv.quit()
      mpv.kill()
    }
    const win = this.win
    this.win = null
    if (win && !win.isDestroyed()) win.destroy()
  }
}

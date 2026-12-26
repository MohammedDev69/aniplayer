import { BrowserWindow, app, dialog, ipcMain } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { compilePattern } from '../shared/pattern'
import type {
  AppInfo,
  BackupExportResult,
  BackupImportResult,
  MediaDetails,
  MediaDetailsBase,
  MediaKind,
  PlayerCommand,
  PreviewInput,
  ReaderCommand,
  RefreshResult,
  RelationBase,
  RelationInfo,
  SearchResult,
  SourceInput,
} from '../shared/types'
import { fetchAnilistDetails, searchAnilist } from './anilist'
import { exportLibraryData, importLibraryData, validateBackup } from './backup'
import { getSetting, getStats, setSetting } from './db'
import {
  addSource,
  addTitleFromDetails,
  findLibraryEntry,
  getContinueWatching,
  getTitleDetail,
  listLibrary,
  removeSource,
  removeTitle,
  rescanAll,
  rescanTitle,
  setWatched,
  updateSource,
  updateTitleFromDetails,
} from './library'
import type { PlayerManager } from './player'
import type { ReaderManager } from './reader'
import { previewSource } from './scanner'

const SETTING_KEY = /^[a-zA-Z0-9_.-]{1,64}$/
const MAX_ID = Number.MAX_SAFE_INTEGER

function fail(message: string): never {
  throw new Error(message)
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`بيانات ${label} غير صالحة.`)
  return value as Record<string, unknown>
}

function asString(value: unknown, label: string, max = 1000): string {
  if (typeof value !== 'string') fail(`${label} غير صالح.`)
  const text = value.trim()
  if (!text || text.length > max) fail(`${label} غير صالح.`)
  return text
}

function asInt(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    fail(`${label} غير صالح.`)
  }
  return value
}

/** إبلاغ كل النوافذ بأن بيانات المكتبة/التقدم تغيّرت. */
export function broadcastDataChanged(): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('data:changed')
  }
}

function asNumber(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    fail(`${label} غير صالح.`)
  }
  return value
}

function asKind(value: unknown): MediaKind {
  if (value !== 'anime' && value !== 'manga') fail('نوع العمل غير صالح.')
  return value
}

function asPlayerCommand(raw: unknown): PlayerCommand {
  const v = asRecord(raw, 'أمر المشغل')
  switch (v.type) {
    case 'toggle-pause':
    case 'toggle-mute':
    case 'next':
    case 'prev':
    case 'replay':
      return { type: v.type }
    case 'seek':
      return { type: 'seek', position: asNumber(v.position, 'الموضع', 0, 1_000_000) }
    case 'seek-by':
      return { type: 'seek-by', delta: asNumber(v.delta, 'المقدار', -3600, 3600) }
    case 'set-volume':
      return { type: 'set-volume', volume: asInt(v.volume, 'مستوى الصوت', 0, 100) }
    case 'set-audio':
      return { type: 'set-audio', id: asInt(v.id, 'المسار', 0, 1000) }
    case 'set-sub':
      return { type: 'set-sub', id: v.id === null ? null : asInt(v.id, 'المسار', 0, 1000) }
    case 'play-episode':
      return { type: 'play-episode', number: asNumber(v.number, 'رقم الحلقة', 0, 100_000) }
    case 'set-auto-next':
      if (typeof v.enabled !== 'boolean') fail('قيمة التشغيل التلقائي غير صالحة.')
      return { type: 'set-auto-next', enabled: v.enabled }
    case 'set-auto-skip-intro':
      if (typeof v.enabled !== 'boolean') fail('قيمة تخطي المقدمة غير صالحة.')
      return { type: 'set-auto-skip-intro', enabled: v.enabled }
    case 'set-marks': {
      const introStart =
        v.introStart === null || v.introStart === undefined
          ? null
          : asNumber(v.introStart, 'بداية المقدمة', 0, 100_000)
      const introEnd =
        v.introEnd === null || v.introEnd === undefined ? null : asNumber(v.introEnd, 'نهاية المقدمة', 0, 100_000)
      if (introStart !== null && introEnd !== null && introEnd - introStart < 2) {
        fail('نهاية المقدمة يجب أن تكون بعد بدايتها بثانيتين على الأقل.')
      }
      return { type: 'set-marks', introStart, introEnd }
    }
    case 'set-speed':
      return { type: 'set-speed', speed: asNumber(v.speed, 'سرعة التشغيل', 0.25, 4) }
    case 'set-audio-delay':
      return { type: 'set-audio-delay', delay: asNumber(v.delay, 'تأخير الصوت', -30, 30) }
    case 'set-sub-delay':
      return { type: 'set-sub-delay', delay: asNumber(v.delay, 'تأخير الترجمة', -30, 30) }
    default:
      fail('أمر مشغل غير معروف.')
  }
}

function asFolderPath(value: unknown): string {
  const text = asString(value, 'مسار المجلد', 1000)
  if (!isAbsolute(text)) fail('مسار المجلد يجب أن يكون مساراً مطلقاً.')
  return resolve(text)
}

function asPattern(value: unknown): string {
  if (typeof value !== 'string') fail('نمط التسمية غير صالح.')
  const pattern = value.trim()
  if (pattern.length > 200) fail('نمط التسمية طويل جداً.')
  const compiled = compilePattern(pattern)
  if (compiled.error) fail(compiled.error)
  return pattern
}

function asFirstLast(firstRaw: unknown, lastRaw: unknown): { firstExpected: number; lastExpected: number | null } {
  const firstExpected = asInt(firstRaw, 'أول حلقة متوقعة', 1, 100_000)
  const lastExpected =
    lastRaw === null || lastRaw === undefined ? null : asInt(lastRaw, 'آخر حلقة متوقعة', 1, 100_000)
  if (lastExpected !== null && lastExpected < firstExpected) {
    fail('آخر حلقة متوقعة يجب أن تكون أكبر من أو تساوي أول حلقة.')
  }
  return { firstExpected, lastExpected }
}

function asSourceInput(value: unknown): SourceInput {
  const v = asRecord(value, 'المصدر')
  const { firstExpected, lastExpected } = asFirstLast(v.firstExpected, v.lastExpected)
  return {
    folderPath: asFolderPath(v.folderPath),
    pattern: asPattern(v.pattern),
    firstExpected,
    lastExpected,
    numberOffset: asInt(v.numberOffset ?? 0, 'إزاحة الترقيم', -10_000, 10_000),
  }
}

function asReaderCommand(raw: unknown): ReaderCommand {
  const v = asRecord(raw, 'أمر القارئ')
  switch (v.type) {
    case 'next-page':
    case 'prev-page':
    case 'next-chapter':
    case 'prev-chapter':
      return { type: v.type }
    case 'go-to-page':
      return { type: 'go-to-page', page: asInt(v.page, 'الصفحة', 0, 1_000_000) }
    case 'play-chapter':
      return { type: 'play-chapter', number: asNumber(v.number, 'رقم الفصل', 0, 100_000) }
    case 'set-double':
      if (typeof v.double !== 'boolean') fail('قيمة وضع الصفحتين غير صالحة.')
      return { type: 'set-double', double: v.double }
    case 'set-direction':
      if (v.direction !== 'rtl' && v.direction !== 'ltr') fail('اتجاه القراءة غير صالح.')
      return { type: 'set-direction', direction: v.direction }
    default:
      fail('أمر قارئ غير معروف.')
  }
}

export function registerIpc(
  getDb: () => DatabaseSync,
  dbPath: string,
  player: PlayerManager,
  reader: ReaderManager,
): void {
  const detailsCache = new Map<string, MediaDetailsBase>()

  async function loadDetails(anilistId: number, kind: MediaKind): Promise<MediaDetailsBase> {
    const key = `${kind}:${anilistId}`
    const cached = detailsCache.get(key)
    if (cached) return cached
    const details = await fetchAnilistDetails(anilistId, kind)
    detailsCache.set(key, details)
    if (detailsCache.size > 60) {
      const oldest = detailsCache.keys().next().value
      if (oldest) detailsCache.delete(oldest)
    }
    return details
  }

  function enrichRelation(relation: RelationBase): RelationInfo {
    const lib = findLibraryEntry(getDb(), relation.relatedAnilistId)
    return { ...relation, inLibrary: Boolean(lib), libraryId: lib?.id ?? null }
  }

  ipcMain.handle(
    'app:info',
    (): AppInfo => ({
      name: 'AniPlayer',
      version: app.getVersion(),
      dbPath,
      electron: process.versions.electron,
      node: process.versions.node,
      chrome: process.versions.chrome,
    }),
  )

  ipcMain.handle('library:stats', () => getStats(getDb()))

  ipcMain.handle('settings:get', (_event, key: unknown) => {
    if (typeof key !== 'string' || !SETTING_KEY.test(key)) fail('مفتاح إعداد غير صالح')
    return getSetting(getDb(), key)
  })

  ipcMain.handle('settings:set', (_event, key: unknown, value: unknown) => {
    if (typeof key !== 'string' || !SETTING_KEY.test(key)) fail('مفتاح إعداد غير صالح')
    if (typeof value !== 'string' || value.length > 10_000) fail('قيمة إعداد غير صالحة')
    if (key === 'mpv.path') {
      const target = value.trim()
      if (target && (!isAbsolute(target) || !existsSync(target))) {
        fail('مسار mpv غير موجود. تحقق من المسار أو اتركه فارغاً للمسار التلقائي.')
      }
      setSetting(getDb(), key, target)
      return
    }
    setSetting(getDb(), key, value)
  })

  ipcMain.handle('dialog:pick-folder', async (): Promise<string | null> => {
    const owner = BrowserWindow.getFocusedWindow()
    const options: Electron.OpenDialogOptions = { title: 'اختر مجلد الحلقات', properties: ['openDirectory'] }
    const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options)
    return result.canceled || !result.filePaths[0] ? null : result.filePaths[0]
  })

  ipcMain.handle('anilist:search', async (_event, rawQuery: unknown, rawKind: unknown): Promise<SearchResult[]> => {
    const query = asString(rawQuery, 'نص البحث', 100)
    const kind = asKind(rawKind)
    const results = await searchAnilist(query, kind)
    const db = getDb()
    return results.map((result): SearchResult => {
      const lib = findLibraryEntry(db, result.anilistId)
      return { ...result, inLibrary: Boolean(lib), libraryId: lib?.id ?? null }
    })
  })

  ipcMain.handle('anilist:details', async (_event, rawId: unknown, rawKind: unknown): Promise<MediaDetails> => {
    const anilistId = asInt(rawId, 'معرّف العمل', 1, 1_000_000_000)
    const kind = asKind(rawKind)
    const details = await loadDetails(anilistId, kind)
    const lib = findLibraryEntry(getDb(), details.anilistId)
    return {
      ...details,
      inLibrary: Boolean(lib),
      libraryId: lib?.id ?? null,
      relations: details.relations.map(enrichRelation),
    }
  })

  ipcMain.handle('preview:source', (_event, rawInput: unknown) => {
    const v = asRecord(rawInput, 'المعاينة')
    const input: PreviewInput = {
      folderPath: asFolderPath(v.folderPath),
      kind: v.kind === undefined ? 'anime' : asKind(v.kind),
    }
    if (v.pattern !== undefined) input.pattern = asPattern(v.pattern)
    if (v.numberOffset !== undefined) input.numberOffset = asInt(v.numberOffset, 'إزاحة الترقيم', -10_000, 10_000)
    return previewSource(input)
  })

  ipcMain.handle('library:add', async (_event, rawInput: unknown) => {
    const v = asRecord(rawInput, 'الإضافة')
    const anilistId = asInt(v.anilistId, 'معرّف العمل', 1, 1_000_000_000)
    const kind = asKind(v.kind)
    const source = asSourceInput(v.source)
    const db = getDb()
    if (findLibraryEntry(db, anilistId)) fail('هذا العمل موجود بالفعل في مكتبتك.')
    const details = await loadDetails(anilistId, kind)
    const titleId = addTitleFromDetails(db, details, source)
    broadcastDataChanged()
    return { titleId }
  })

  ipcMain.handle('library:add-source', (_event, rawTitleId: unknown, rawSource: unknown) => {
    const titleId = asInt(rawTitleId, 'معرّف العمل', 1, MAX_ID)
    const sourceId = addSource(getDb(), titleId, asSourceInput(rawSource))
    broadcastDataChanged()
    return { sourceId }
  })

  ipcMain.handle('library:update-source', (_event, rawSourceId: unknown, rawPatch: unknown) => {
    const sourceId = asInt(rawSourceId, 'معرّف المصدر', 1, MAX_ID)
    const v = asRecord(rawPatch, 'التعديل')
    const { firstExpected, lastExpected } = asFirstLast(v.firstExpected, v.lastExpected)
    updateSource(getDb(), sourceId, {
      pattern: asPattern(v.pattern),
      firstExpected,
      lastExpected,
      numberOffset: asInt(v.numberOffset ?? 0, 'إزاحة الترقيم', -10_000, 10_000),
    })
    broadcastDataChanged()
  })

  ipcMain.handle('library:remove-source', (_event, rawSourceId: unknown) => {
    removeSource(getDb(), asInt(rawSourceId, 'معرّف المصدر', 1, MAX_ID))
    broadcastDataChanged()
  })

  ipcMain.handle('library:remove-title', (_event, rawTitleId: unknown) => {
    removeTitle(getDb(), asInt(rawTitleId, 'معرّف العمل', 1, MAX_ID))
    broadcastDataChanged()
  })

  ipcMain.handle('library:rescan', (_event, rawTitleId: unknown) => {
    const db = getDb()
    if (rawTitleId === null || rawTitleId === undefined) rescanAll(db)
    else rescanTitle(db, asInt(rawTitleId, 'معرّف العمل', 1, MAX_ID))
    broadcastDataChanged()
  })

  ipcMain.handle('library:list', () => listLibrary(getDb()))

  ipcMain.handle('library:get', (_event, rawTitleId: unknown) => {
    return getTitleDetail(getDb(), asInt(rawTitleId, 'معرّف العمل', 1, MAX_ID))
  })

  // ===== المشغل والتقدم =====

  ipcMain.handle('player:start', async (_event, rawTitleId: unknown, rawNumber: unknown) => {
    const titleId = asInt(rawTitleId, 'معرّف العمل', 1, MAX_ID)
    const number = asNumber(rawNumber, 'رقم الحلقة', 0, 100_000)
    await player.start(titleId, number)
  })

  ipcMain.handle('player:state', () => player.getState())

  ipcMain.handle('player:command', (_event, rawCommand: unknown) => {
    player.command(asPlayerCommand(rawCommand))
  })

  ipcMain.handle('player:window', (_event, rawAction: unknown) => {
    if (rawAction !== 'minimize' && rawAction !== 'close' && rawAction !== 'toggle-fullscreen') {
      fail('إجراء نافذة غير صالح.')
    }
    player.windowAction(rawAction)
  })

  ipcMain.handle('player:mpv-status', () => player.getMpvStatus())

  ipcMain.handle('progress:set', (_event, rawTitleId: unknown, rawNumber: unknown, rawWatched: unknown) => {
    const titleId = asInt(rawTitleId, 'معرّف العمل', 1, MAX_ID)
    const number = asNumber(rawNumber, 'رقم الحلقة', 0, 100_000)
    if (typeof rawWatched !== 'boolean') fail('قيمة حالة المشاهدة غير صالحة.')
    setWatched(getDb(), titleId, number, rawWatched)
    broadcastDataChanged()
  })

  ipcMain.handle('library:continue', () => getContinueWatching(getDb()))

  // ===== قارئ المانجا =====

  ipcMain.handle('reader:start', async (_event, rawTitleId: unknown, rawNumber: unknown) => {
    const titleId = asInt(rawTitleId, 'معرّف العمل', 1, MAX_ID)
    const number = asNumber(rawNumber, 'رقم الفصل', 0, 100_000)
    await reader.start(titleId, number)
  })

  ipcMain.handle('reader:state', () => reader.getState())

  ipcMain.handle('reader:command', (_event, rawCommand: unknown) => {
    reader.command(asReaderCommand(rawCommand))
  })

  ipcMain.handle('reader:window', (_event, rawAction: unknown) => {
    if (rawAction !== 'minimize' && rawAction !== 'close' && rawAction !== 'toggle-fullscreen') {
      fail('إجراء نافذة غير صالح.')
    }
    reader.windowAction(rawAction)
  })

  // ===== الصيانة: النسخ الاحتياطي وتحديث الميتاداتا =====

  ipcMain.handle('backup:export', async (): Promise<BackupExportResult> => {
    const owner = BrowserWindow.getFocusedWindow()
    const options: Electron.SaveDialogOptions = {
      title: 'تصدير نسخة احتياطية',
      defaultPath: `aniplayer-backup-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'AniPlayer Backup', extensions: ['json'] }],
    }
    const result = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return { saved: false }
    try {
      const data = exportLibraryData(getDb())
      writeFileSync(result.filePath, JSON.stringify(data, null, 1), 'utf8')
      return {
        saved: true,
        path: result.filePath,
        counts: {
          titles: data.tables.titles.length,
          sources: data.tables.sources.length,
          files: data.tables.files.length,
          progress: data.tables.progress.length,
        },
      }
    } catch (error) {
      fail(`تعذّر حفظ النسخة الاحتياطية: ${error instanceof Error ? error.message : String(error)}`)
    }
  })

  ipcMain.handle('backup:import', async (): Promise<BackupImportResult> => {
    const owner = BrowserWindow.getFocusedWindow()
    const openOptions: Electron.OpenDialogOptions = {
      title: 'استيراد نسخة احتياطية',
      properties: ['openFile'],
      filters: [{ name: 'AniPlayer Backup', extensions: ['json'] }],
    }
    const picked = owner ? await dialog.showOpenDialog(owner, openOptions) : await dialog.showOpenDialog(openOptions)
    if (picked.canceled || !picked.filePaths[0]) return { imported: false }
    try {
      const raw: unknown = JSON.parse(readFileSync(picked.filePaths[0], 'utf8'))
      const backup = validateBackup(raw)
      const messageOptions: Electron.MessageBoxOptions = {
        type: 'warning',
        title: 'استيراد نسخة احتياطية',
        message: 'استبدال المكتبة الحالية؟',
        detail: `ستُستبدل مكتبتك الحالية (الأعمال والمصادر والتقدم والإعدادات) بمحتوى النسخة: ${backup.tables.titles.length} عمل. ملفات الوسائط على القرص لن تُلمس.`,
        buttons: ['استبدال المكتبة', 'إلغاء'],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
      }
      const confirm = owner
        ? await dialog.showMessageBox(owner, messageOptions)
        : await dialog.showMessageBox(messageOptions)
      if (confirm.response !== 0) return { imported: false }
      const db = getDb()
      // نسخة أمان تلقائية للمكتبة الحالية قبل الاستبدال حتى يمكن التراجع عن استيراد خاطئ
      const safetyDir = join(app.getPath('userData'), 'backups')
      mkdirSync(safetyDir, { recursive: true })
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const safetyBackupPath = join(safetyDir, `pre-import-${stamp}.json`)
      writeFileSync(safetyBackupPath, JSON.stringify(exportLibraryData(db), null, 1), 'utf8')
      const counts = importLibraryData(db, backup)
      try {
        rescanAll(db)
      } catch {
        // ملفات مفقودة أو مجلدات غير متاحة — تبقى الحالة كما استوردت
      }
      broadcastDataChanged()
      return { imported: true, counts, safetyBackupPath }
    } catch (error) {
      return { imported: false, error: error instanceof Error ? error.message : String(error) }
    }
  })

  ipcMain.handle('library:refresh-metadata', async (): Promise<RefreshResult> => {
    const db = getDb()
    const rows = db.prepare('SELECT id, anilist_id, kind FROM titles ORDER BY id').all() as unknown as {
      id: number
      anilist_id: number
      kind: MediaKind
    }[]
    let updated = 0
    let failed = 0
    for (const row of rows) {
      try {
        const details = await fetchAnilistDetails(row.anilist_id, row.kind)
        detailsCache.set(`${row.kind}:${row.anilist_id}`, details)
        updateTitleFromDetails(db, row.id, details)
        updated += 1
      } catch {
        failed += 1
      }
      if (rows.length > 1) await new Promise((resolveDelay) => setTimeout(resolveDelay, 350))
    }
    if (updated > 0) broadcastDataChanged()
    return { total: rows.length, updated, failed }
  })
}

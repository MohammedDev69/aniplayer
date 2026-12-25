import { BrowserWindow, app, dialog, ipcMain } from 'electron'
import { isAbsolute, resolve } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { compilePattern } from '../shared/pattern'
import type {
  AppInfo,
  MediaDetails,
  MediaDetailsBase,
  MediaKind,
  PreviewInput,
  RelationBase,
  RelationInfo,
  SearchResult,
  SourceInput,
} from '../shared/types'
import { fetchAnilistDetails, searchAnilist } from './anilist'
import { getSetting, getStats, setSetting } from './db'
import {
  addSource,
  addTitleFromDetails,
  findLibraryEntry,
  getTitleDetail,
  listLibrary,
  removeSource,
  removeTitle,
  rescanAll,
  rescanTitle,
  updateSource,
} from './library'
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

function asKind(value: unknown): MediaKind {
  if (value !== 'anime' && value !== 'manga') fail('نوع العمل غير صالح.')
  return value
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

export function registerIpc(getDb: () => DatabaseSync, dbPath: string): void {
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
    const input: PreviewInput = { folderPath: asFolderPath(v.folderPath) }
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
    return { titleId }
  })

  ipcMain.handle('library:add-source', (_event, rawTitleId: unknown, rawSource: unknown) => {
    const titleId = asInt(rawTitleId, 'معرّف العمل', 1, MAX_ID)
    return { sourceId: addSource(getDb(), titleId, asSourceInput(rawSource)) }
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
  })

  ipcMain.handle('library:remove-source', (_event, rawSourceId: unknown) => {
    removeSource(getDb(), asInt(rawSourceId, 'معرّف المصدر', 1, MAX_ID))
  })

  ipcMain.handle('library:remove-title', (_event, rawTitleId: unknown) => {
    removeTitle(getDb(), asInt(rawTitleId, 'معرّف العمل', 1, MAX_ID))
  })

  ipcMain.handle('library:rescan', (_event, rawTitleId: unknown) => {
    const db = getDb()
    if (rawTitleId === null || rawTitleId === undefined) rescanAll(db)
    else rescanTitle(db, asInt(rawTitleId, 'معرّف العمل', 1, MAX_ID))
  })

  ipcMain.handle('library:list', () => listLibrary(getDb()))

  ipcMain.handle('library:get', (_event, rawTitleId: unknown) => {
    return getTitleDetail(getDb(), asInt(rawTitleId, 'معرّف العمل', 1, MAX_ID))
  })
}

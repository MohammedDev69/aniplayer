import { basename } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { computeAvailability } from '../shared/availability'
import type {
  ContinueItem,
  EpisodeFile,
  MediaDetailsBase,
  MediaKind,
  RelationBase,
  RelationInfo,
  SourceInfo,
  SourceInput,
  TitleDetail,
  TitleSummary,
  UnitProgress,
} from '../shared/types'
import { listVideoFiles, matchVideos } from './scanner'

interface TitleRow {
  id: number
  anilist_id: number
  kind: MediaKind
  title_romaji: string | null
  title_english: string | null
  title_native: string | null
  cover_url: string | null
  banner_url: string | null
  description: string | null
  format: string | null
  status: string | null
  total_units: number | null
  start_year: number | null
  genres_json: string
  score: number | null
  raw_json: string
}

interface SourceRow {
  id: number
  title_id: number
  folder_path: string
  pattern: string
  first_expected: number
  last_expected: number | null
  number_offset: number
  matched_count: number
}

interface FileRow {
  id: number
  title_id: number
  source_id: number
  path: string
  size_bytes: number
  mtime_ms: number
  raw_number: number
  number_from: number
  number_to: number
}

interface RelationRow {
  related_anilist_id: number
  relation_type: string
  kind: string | null
  title_romaji: string | null
  title_english: string | null
  format: string | null
  total_units: number | null
  cover_url: string | null
  status: string | null
  year: number | null
}

interface RawDetails {
  studios?: unknown
  synonyms?: unknown
  volumes?: unknown
  siteUrl?: unknown
  duration?: unknown
  nextAiringEpisode?: unknown
}

export interface NextAiring {
  episode: number
  airingAt: number
}

function parseJson<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T
  } catch {
    return fallback
  }
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}

export function nextAiringFromRaw(rawJson: string): NextAiring | null {
  const raw = parseJson<RawDetails>(rawJson, {})
  const na = raw.nextAiringEpisode as { episode?: unknown; airingAt?: unknown } | null | undefined
  if (na && typeof na.episode === 'number' && typeof na.airingAt === 'number') {
    return { episode: na.episode, airingAt: na.airingAt }
  }
  return null
}

function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function findLibraryEntry(db: DatabaseSync, anilistId: number): { id: number; kind: MediaKind } | null {
  const row = db.prepare('SELECT id, kind FROM titles WHERE anilist_id = ?').get(anilistId) as
    | { id: number; kind: MediaKind }
    | undefined
  return row ?? null
}

function insertRelations(db: DatabaseSync, titleId: number, relations: RelationBase[]): void {
  const stmt = db.prepare(
    `INSERT OR REPLACE INTO title_relations
      (title_id, related_anilist_id, relation_type, title_romaji, title_english, year, kind, format, total_units, cover_url, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  for (const r of relations) {
    stmt.run(
      titleId,
      r.relatedAnilistId,
      r.relationType,
      r.titleRomaji,
      r.titleEnglish,
      r.year,
      r.kind,
      r.format,
      r.totalUnits,
      r.coverUrl,
      r.status,
    )
  }
}

function scanSourceIntoDb(db: DatabaseSync, sourceId: number, titleId: number, source: SourceInput): void {
  const videos = listVideoFiles(source.folderPath)
  const { matched, error } = matchVideos(videos, source.pattern, source.numberOffset)
  if (error) throw new Error(error)

  db.prepare('DELETE FROM files WHERE source_id = ?').run(sourceId)
  const insert = db.prepare(
    `INSERT INTO files (title_id, source_id, path, size_bytes, mtime_ms, raw_number, number_from, number_to)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(path) DO UPDATE SET
       title_id = excluded.title_id,
       source_id = excluded.source_id,
       size_bytes = excluded.size_bytes,
       mtime_ms = excluded.mtime_ms,
       raw_number = excluded.raw_number,
       number_from = excluded.number_from,
       number_to = excluded.number_to`,
  )
  for (const item of matched) {
    insert.run(
      titleId,
      sourceId,
      item.path,
      item.sizeBytes,
      item.mtimeMs,
      item.rawNumber,
      item.numberFrom,
      item.numberTo,
    )
  }
}

function insertSourceAndScan(db: DatabaseSync, titleId: number, source: SourceInput): number {
  const result = db
    .prepare(
      `INSERT INTO sources (title_id, folder_path, pattern, first_expected, last_expected, number_offset)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(titleId, source.folderPath, source.pattern, source.firstExpected, source.lastExpected, source.numberOffset)
  const sourceId = Number(result.lastInsertRowid)
  scanSourceIntoDb(db, sourceId, titleId, source)
  return sourceId
}

export function addTitleFromDetails(db: DatabaseSync, details: MediaDetailsBase, source: SourceInput): number {
  return withTransaction(db, () => {
    const result = db
      .prepare(
        `INSERT INTO titles
          (anilist_id, kind, title_romaji, title_english, title_native, cover_url, banner_url, description,
           format, status, total_units, start_year, genres_json, score, raw_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        details.anilistId,
        details.kind,
        details.titleRomaji,
        details.titleEnglish,
        details.titleNative,
        details.coverUrl,
        details.bannerUrl,
        details.description,
        details.format,
        details.status,
        details.totalUnits,
        details.year,
        JSON.stringify(details.genres),
        details.score,
        JSON.stringify(details),
      )
    const titleId = Number(result.lastInsertRowid)
    insertRelations(db, titleId, details.relations)
    insertSourceAndScan(db, titleId, source)
    return titleId
  })
}

export function addSource(db: DatabaseSync, titleId: number, source: SourceInput): number {
  return withTransaction(db, () => {
    const title = db.prepare('SELECT id FROM titles WHERE id = ?').get(titleId)
    if (!title) throw new Error('العمل غير موجود في المكتبة.')
    const duplicate = db
      .prepare('SELECT id FROM sources WHERE title_id = ? AND folder_path = ?')
      .get(titleId, source.folderPath) as { id: number } | undefined
    if (duplicate) throw new Error('هذا المجلد مربوط بالعمل بالفعل.')
    return insertSourceAndScan(db, titleId, source)
  })
}

export function updateSource(
  db: DatabaseSync,
  sourceId: number,
  patch: Pick<SourceInput, 'pattern' | 'firstExpected' | 'lastExpected' | 'numberOffset'>,
): number {
  return withTransaction(db, () => {
    const row = db.prepare('SELECT id, title_id, folder_path FROM sources WHERE id = ?').get(sourceId) as
      | { id: number; title_id: number; folder_path: string }
      | undefined
    if (!row) throw new Error('المصدر غير موجود.')
    db.prepare(
      'UPDATE sources SET pattern = ?, first_expected = ?, last_expected = ?, number_offset = ? WHERE id = ?',
    ).run(patch.pattern, patch.firstExpected, patch.lastExpected, patch.numberOffset, sourceId)
    scanSourceIntoDb(db, sourceId, row.title_id, { folderPath: row.folder_path, ...patch })
    return row.title_id
  })
}

export function removeSource(db: DatabaseSync, sourceId: number): void {
  db.prepare('DELETE FROM sources WHERE id = ?').run(sourceId)
}

export function removeTitle(db: DatabaseSync, titleId: number): void {
  db.prepare('DELETE FROM titles WHERE id = ?').run(titleId)
}

function rescanTitleNoTx(db: DatabaseSync, titleId: number): void {
  const row = db.prepare('SELECT id FROM titles WHERE id = ?').get(titleId)
  if (!row) throw new Error('العمل غير موجود في المكتبة.')
  const sources = db
    .prepare('SELECT id, title_id, folder_path, pattern, first_expected, last_expected, number_offset FROM sources WHERE title_id = ?')
    .all(titleId) as unknown as Omit<SourceRow, 'matched_count'>[]
  for (const source of sources) {
    scanSourceIntoDb(db, source.id, titleId, {
      folderPath: source.folder_path,
      pattern: source.pattern,
      firstExpected: source.first_expected,
      lastExpected: source.last_expected,
      numberOffset: source.number_offset,
    })
  }
}

export function rescanTitle(db: DatabaseSync, titleId: number): void {
  withTransaction(db, () => rescanTitleNoTx(db, titleId))
}

export function rescanAll(db: DatabaseSync): void {
  withTransaction(db, () => {
    const rows = db.prepare('SELECT id FROM titles ORDER BY id').all() as unknown as { id: number }[]
    for (const row of rows) rescanTitleNoTx(db, row.id)
  })
}

function loadRelations(db: DatabaseSync, titleId: number, fallbackKind: MediaKind): RelationInfo[] {
  const rows = db
    .prepare(
      `SELECT related_anilist_id, relation_type, kind, title_romaji, title_english,
              format, total_units, cover_url, status, year
       FROM title_relations WHERE title_id = ? ORDER BY rowid`,
    )
    .all(titleId) as unknown as RelationRow[]
  return rows.map((row) => {
    const lib = findLibraryEntry(db, row.related_anilist_id)
    return {
      relatedAnilistId: row.related_anilist_id,
      relationType: row.relation_type,
      kind: (row.kind === 'manga' || row.kind === 'anime' ? row.kind : (lib?.kind ?? fallbackKind)) as MediaKind,
      titleRomaji: row.title_romaji,
      titleEnglish: row.title_english,
      format: row.format,
      status: row.status,
      totalUnits: row.total_units,
      coverUrl: row.cover_url,
      year: row.year,
      inLibrary: Boolean(lib),
      libraryId: lib?.id ?? null,
    }
  })
}

export function getTitleDetail(db: DatabaseSync, titleId: number): TitleDetail | null {
  const row = db.prepare('SELECT * FROM titles WHERE id = ?').get(titleId) as unknown as TitleRow | undefined
  if (!row) return null

  const raw = parseJson<RawDetails>(row.raw_json, {})
  const nextAiring = nextAiringFromRaw(row.raw_json)

  const sourceRows = db
    .prepare(
      `SELECT s.id, s.title_id, s.folder_path, s.pattern, s.first_expected, s.last_expected, s.number_offset,
              (SELECT COUNT(*) FROM files f WHERE f.source_id = s.id) AS matched_count
       FROM sources s WHERE s.title_id = ? ORDER BY s.id`,
    )
    .all(titleId) as unknown as SourceRow[]

  const sources: SourceInfo[] = sourceRows.map((s) => ({
    id: s.id,
    titleId: s.title_id,
    folderPath: s.folder_path,
    pattern: s.pattern,
    firstExpected: s.first_expected,
    lastExpected: s.last_expected,
    numberOffset: s.number_offset,
    matchedCount: s.matched_count,
  }))

  const fileRows = db
    .prepare('SELECT * FROM files WHERE title_id = ? ORDER BY number_from, path')
    .all(titleId) as unknown as FileRow[]

  const files: EpisodeFile[] = fileRows.map((f) => ({
    id: f.id,
    sourceId: f.source_id,
    path: f.path,
    fileName: basename(f.path),
    sizeBytes: f.size_bytes,
    mtimeMs: f.mtime_ms,
    rawNumber: f.raw_number,
    numberFrom: f.number_from,
    numberTo: f.number_to,
  }))

  const availability = computeAvailability({
    kind: row.kind,
    status: row.status,
    totalUnits: row.total_units,
    nextAiringEpisode: nextAiring,
    sources: sources.map((s) => ({ firstExpected: s.firstExpected, lastExpected: s.lastExpected })),
    files: files.map((f) => ({ numberFrom: f.numberFrom, numberTo: f.numberTo })),
  })

  return {
    id: row.id,
    anilistId: row.anilist_id,
    kind: row.kind,
    titleRomaji: row.title_romaji,
    titleEnglish: row.title_english,
    titleNative: row.title_native,
    coverUrl: row.cover_url,
    bannerUrl: row.banner_url,
    description: row.description,
    genres: stringArray(parseJson<unknown>(row.genres_json, [])),
    studios: stringArray(raw.studios),
    synonyms: stringArray(raw.synonyms),
    format: row.format,
    status: row.status,
    totalUnits: row.total_units,
    volumes: typeof raw.volumes === 'number' ? raw.volumes : null,
    year: row.start_year,
    score: row.score,
    duration: typeof raw.duration === 'number' ? raw.duration : null,
    siteUrl: typeof raw.siteUrl === 'string' ? raw.siteUrl : null,
    nextAiringEpisode: nextAiring,
    relations: loadRelations(db, titleId, row.kind),
    sources,
    files,
    episodes: availability.episodes,
    extras: availability.extras,
    counts: availability.counts,
    progress: loadProgress(db, titleId),
  }
}

function loadProgress(db: DatabaseSync, titleId: number): UnitProgress[] {
  const rows = db
    .prepare(
      'SELECT number, position_sec, duration_sec, finished_at FROM progress WHERE title_id = ? ORDER BY number',
    )
    .all(titleId) as unknown as {
    number: number
    position_sec: number
    duration_sec: number | null
    finished_at: string | null
  }[]
  return rows.map((row) => ({
    number: row.number,
    positionSec: row.position_sec,
    durationSec: row.duration_sec,
    finished: row.finished_at !== null,
  }))
}

/** حفظ تقدم التشغيل. الحلقة المُشاهدة تبقى مُشاهدة حتى لو أُعيد تشغيلها لاحقاً. */
export function savePlaybackProgress(
  db: DatabaseSync,
  titleId: number,
  number: number,
  positionSec: number,
  durationSec: number | null,
  finished: boolean,
): void {
  const position = finished ? 0 : Math.max(0, positionSec)
  const duration = durationSec !== null && durationSec > 0 ? durationSec : null
  db.prepare(
    `INSERT INTO progress (title_id, number, position_sec, duration_sec, finished_at, updated_at)
     VALUES (?, ?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END, datetime('now'))
     ON CONFLICT(title_id, number) DO UPDATE SET
       position_sec = CASE WHEN progress.finished_at IS NOT NULL OR excluded.finished_at IS NOT NULL THEN 0 ELSE excluded.position_sec END,
       duration_sec = COALESCE(excluded.duration_sec, progress.duration_sec),
       finished_at = COALESCE(progress.finished_at, excluded.finished_at),
       updated_at = datetime('now')`,
  ).run(titleId, number, position, duration, finished ? 1 : 0)
}

/** تعليم/إلغاء تعليم حلقة كمُشاهدة يدوياً. */
export function setWatched(db: DatabaseSync, titleId: number, number: number, watched: boolean): void {
  if (watched) {
    db.prepare(
      `INSERT INTO progress (title_id, number, position_sec, duration_sec, finished_at, updated_at)
       VALUES (?, ?, 0, NULL, datetime('now'), datetime('now'))
       ON CONFLICT(title_id, number) DO UPDATE SET
         position_sec = 0, finished_at = datetime('now'), updated_at = datetime('now')`,
    ).run(titleId, number)
  } else {
    db.prepare(
      `UPDATE progress SET finished_at = NULL, position_sec = 0, updated_at = datetime('now')
       WHERE title_id = ? AND number = ?`,
    ).run(titleId, number)
  }
}

export function getContinueWatching(db: DatabaseSync): ContinueItem[] {
  const rows = db
    .prepare(
      `SELECT p.title_id, p.number, p.position_sec, p.duration_sec, p.updated_at,
              t.anilist_id, t.kind, t.title_romaji, t.title_english, t.title_native, t.cover_url, t.format
       FROM progress p JOIN titles t ON t.id = p.title_id
       WHERE p.finished_at IS NULL AND p.position_sec > 5
       ORDER BY p.updated_at DESC, p.title_id DESC LIMIT 12`,
    )
    .all() as unknown as {
    title_id: number
    number: number
    position_sec: number
    duration_sec: number | null
    updated_at: string
    anilist_id: number
    kind: MediaKind
    title_romaji: string | null
    title_english: string | null
    title_native: string | null
    cover_url: string | null
    format: string | null
  }[]
  return rows.map((row) => ({
    titleId: row.title_id,
    anilistId: row.anilist_id,
    kind: row.kind,
    titleRomaji: row.title_romaji,
    titleEnglish: row.title_english,
    titleNative: row.title_native,
    coverUrl: row.cover_url,
    format: row.format,
    number: row.number,
    positionSec: row.position_sec,
    durationSec: row.duration_sec,
    updatedAt: row.updated_at,
  }))
}

export function listLibrary(db: DatabaseSync): TitleSummary[] {
  const titleRows = db
    .prepare(
      `SELECT id, anilist_id, kind, title_romaji, title_english, title_native, cover_url, format, status,
              total_units, start_year, score, raw_json
       FROM titles ORDER BY updated_at DESC, id DESC`,
    )
    .all() as unknown as TitleRow[]

  const sourceRows = db.prepare('SELECT title_id, first_expected, last_expected FROM sources').all() as unknown as {
    title_id: number
    first_expected: number
    last_expected: number | null
  }[]
  const fileRows = db.prepare('SELECT title_id, number_from, number_to FROM files').all() as unknown as {
    title_id: number
    number_from: number
    number_to: number
  }[]

  const sourcesByTitle = new Map<number, { firstExpected: number; lastExpected: number | null }[]>()
  for (const s of sourceRows) {
    const list = sourcesByTitle.get(s.title_id) ?? []
    list.push({ firstExpected: s.first_expected, lastExpected: s.last_expected })
    sourcesByTitle.set(s.title_id, list)
  }
  const filesByTitle = new Map<number, { numberFrom: number; numberTo: number }[]>()
  for (const f of fileRows) {
    const list = filesByTitle.get(f.title_id) ?? []
    list.push({ numberFrom: f.number_from, numberTo: f.number_to })
    filesByTitle.set(f.title_id, list)
  }

  return titleRows.map((row) => {
    const sources = sourcesByTitle.get(row.id) ?? []
    const files = filesByTitle.get(row.id) ?? []
    const availability = computeAvailability({
      kind: row.kind,
      status: row.status,
      totalUnits: row.total_units,
      nextAiringEpisode: nextAiringFromRaw(row.raw_json),
      sources,
      files,
    })
    return {
      id: row.id,
      anilistId: row.anilist_id,
      kind: row.kind,
      titleRomaji: row.title_romaji,
      titleEnglish: row.title_english,
      titleNative: row.title_native,
      coverUrl: row.cover_url,
      format: row.format,
      status: row.status,
      year: row.start_year,
      totalUnits: row.total_units,
      score: row.score,
      sourceCount: sources.length,
      fileCount: files.length,
      available: availability.counts.available,
      missing: availability.counts.missing,
      upcoming: availability.counts.upcoming,
      extras: availability.extras.length,
    }
  })
}

import type { DatabaseSync } from 'node:sqlite'
import type { BackupCounts } from '../shared/types'

export const BACKUP_VERSION = 1

type TableName =
  | 'titles'
  | 'title_relations'
  | 'sources'
  | 'files'
  | 'progress'
  | 'title_marks'
  | 'title_prefs'
  | 'settings'

/** ترتيب الإدراج يحترم المفاتيح الأجنبية، وترتيب الحذف معكوس (titles CASCADE يحذف التابعين). */
const TABLE_ORDER: TableName[] = [
  'titles',
  'title_relations',
  'sources',
  'files',
  'progress',
  'title_marks',
  'title_prefs',
  'settings',
]

const COLUMNS: Record<TableName, string[]> = {
  titles: [
    'id', 'anilist_id', 'kind', 'title_romaji', 'title_english', 'title_native', 'cover_url', 'banner_url',
    'description', 'format', 'status', 'total_units', 'start_year', 'genres_json', 'score', 'raw_json',
    'created_at', 'updated_at',
  ],
  title_relations: [
    'title_id', 'related_anilist_id', 'relation_type', 'title_romaji', 'title_english', 'year', 'kind',
    'format', 'total_units', 'cover_url', 'status',
  ],
  sources: ['id', 'title_id', 'folder_path', 'pattern', 'first_expected', 'last_expected', 'number_offset', 'created_at'],
  files: ['id', 'title_id', 'source_id', 'path', 'size_bytes', 'mtime_ms', 'raw_number', 'number_from', 'number_to'],
  progress: ['title_id', 'number', 'position_sec', 'duration_sec', 'finished_at', 'updated_at'],
  title_marks: ['title_id', 'intro_start', 'intro_end', 'updated_at'],
  title_prefs: ['title_id', 'audio_key', 'sub_key', 'updated_at'],
  settings: ['key', 'value'],
}

export interface LibraryBackup {
  app: 'AniPlayer'
  version: number
  exportedAt: string
  tables: Record<TableName, Record<string, unknown>[]>
}

/** يصدّر كل جداول المكتبة (بدون ملفات الوسائط نفسها) إلى كائن JSON قابل للحفظ. */
export function exportLibraryData(db: DatabaseSync): LibraryBackup {
  const tables = {} as LibraryBackup['tables']
  for (const table of TABLE_ORDER) {
    const rows = db.prepare(`SELECT ${COLUMNS[table].join(', ')} FROM ${table}`).all() as unknown as Record<string, unknown>[]
    tables[table] = rows.map((row) => ({ ...row }))
  }
  return { app: 'AniPlayer', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), tables }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/** يتحقق من الشكل العام لملف النسخة الاحتياطية. لا يتحقق من كل خلية — أخطاء الإدراج تُعالَج بالتراجع. */
export function validateBackup(raw: unknown): LibraryBackup {
  const invalid = new Error('ملف النسخة الاحتياطية غير صالح.')
  if (!isRecord(raw) || raw.app !== 'AniPlayer') throw invalid
  const version = raw.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > BACKUP_VERSION) {
    throw invalid
  }
  if (!isRecord(raw.tables) || !Array.isArray(raw.tables.titles)) throw invalid
  const rawTables = raw.tables

  const tables = {} as LibraryBackup['tables']
  for (const table of TABLE_ORDER) {
    const rows = rawTables[table]
    if (rows === undefined) {
      tables[table] = []
      continue
    }
    if (!Array.isArray(rows) || !rows.every(isRecord)) throw invalid
    tables[table] = rows as Record<string, unknown>[]
  }
  return { app: 'AniPlayer', version, exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '', tables }
}

function normalizeValue(value: unknown): string | number | null {
  if (value === undefined || value === null) return null
  if (typeof value === 'string' || typeof value === 'number') return value
  if (typeof value === 'boolean') return value ? 1 : 0
  return JSON.stringify(value)
}

/** يستبدل محتوى المكتبة (والجداول المرتبطة بالتقدم/العلامات/التفضيلات/الإعدادات) ببيانات النسخة. */
export function importLibraryData(db: DatabaseSync, backup: LibraryBackup): BackupCounts {
  db.exec('BEGIN')
  try {
    // حذف العناصر الأبناء أولاً ثم الأعمال (حتى لا نعتمد على CASCADE وحده)
    for (const table of [...TABLE_ORDER].reverse()) {
      if (table === 'titles') continue
      db.prepare(`DELETE FROM ${table}`).run()
    }
    db.prepare('DELETE FROM titles').run()

    for (const table of TABLE_ORDER) {
      const rows = backup.tables[table]
      if (rows.length === 0) continue
      const columns = COLUMNS[table]
      const stmt = db.prepare(
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
      )
      for (const row of rows) {
        stmt.run(...columns.map((column) => normalizeValue(row[column])))
      }
    }
    db.exec('COMMIT')
  } catch {
    db.exec('ROLLBACK')
    throw new Error('تعذّر استيراد النسخة الاحتياطية: الملف تالف أو غير متوافق.')
  }
  return {
    titles: backup.tables.titles.length,
    sources: backup.tables.sources.length,
    files: backup.tables.files.length,
    progress: backup.tables.progress.length,
  }
}

import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { LibraryStats } from '../shared/types'

/**
 * الهجرات تُطبَّق بالترتيب حسب PRAGMA user_version.
 * لا تعدّل هجرة موجودة أبداً — أضف هجرة جديدة في النهاية.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE titles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    anilist_id INTEGER NOT NULL UNIQUE,
    kind TEXT NOT NULL CHECK (kind IN ('anime', 'manga')),
    title_romaji TEXT,
    title_english TEXT,
    title_native TEXT,
    cover_url TEXT,
    banner_url TEXT,
    description TEXT,
    format TEXT,
    status TEXT,
    total_units INTEGER,
    start_year INTEGER,
    genres_json TEXT NOT NULL DEFAULT '[]',
    score INTEGER,
    raw_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE title_relations (
    title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    related_anilist_id INTEGER NOT NULL,
    relation_type TEXT NOT NULL,
    title_romaji TEXT,
    format TEXT,
    total_units INTEGER,
    cover_url TEXT,
    status TEXT,
    PRIMARY KEY (title_id, related_anilist_id, relation_type)
  );
  CREATE INDEX idx_title_relations_related ON title_relations(related_anilist_id);

  CREATE TABLE sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    folder_path TEXT NOT NULL,
    pattern TEXT NOT NULL,
    first_expected INTEGER NOT NULL DEFAULT 1,
    last_expected INTEGER,
    number_offset INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (title_id, folder_path)
  );
  CREATE INDEX idx_sources_title ON sources(title_id);

  CREATE TABLE files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    path TEXT NOT NULL UNIQUE,
    size_bytes INTEGER NOT NULL,
    mtime_ms INTEGER NOT NULL,
    raw_number REAL NOT NULL,
    number_from REAL NOT NULL,
    number_to REAL NOT NULL
  );
  CREATE INDEX idx_files_title ON files(title_id);
  CREATE INDEX idx_files_source ON files(source_id);

  CREATE TABLE progress (
    title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    number REAL NOT NULL,
    position_sec REAL NOT NULL DEFAULT 0,
    duration_sec REAL,
    finished_at TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (title_id, number)
  );

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) WITHOUT ROWID;
  `,
  `
  ALTER TABLE title_relations ADD COLUMN title_english TEXT;
  ALTER TABLE title_relations ADD COLUMN year INTEGER;
  ALTER TABLE title_relations ADD COLUMN kind TEXT;
  `,
  `
  CREATE TABLE title_marks (
    title_id INTEGER PRIMARY KEY REFERENCES titles(id) ON DELETE CASCADE,
    intro_start REAL,
    intro_end REAL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE title_prefs (
    title_id INTEGER PRIMARY KEY REFERENCES titles(id) ON DELETE CASCADE,
    audio_key TEXT,
    sub_key TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  `,
]

export function openDatabase(dbPath: string): DatabaseSync {
  mkdirSync(dirname(dbPath), { recursive: true })
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
  migrate(db)
  return db
}

function migrate(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number }
  for (let version = row.user_version; version < MIGRATIONS.length; version++) {
    db.exec('BEGIN')
    try {
      db.exec(MIGRATIONS[version])
      db.exec(`PRAGMA user_version = ${version + 1}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}

export function getStats(db: DatabaseSync): LibraryStats {
  const count = (sql: string): number => (db.prepare(sql).get() as { n: number }).n
  return {
    titles: count('SELECT COUNT(*) AS n FROM titles'),
    anime: count("SELECT COUNT(*) AS n FROM titles WHERE kind = 'anime'"),
    manga: count("SELECT COUNT(*) AS n FROM titles WHERE kind = 'manga'"),
    files: count('SELECT COUNT(*) AS n FROM files'),
    inProgress: count(
      `SELECT COUNT(*) AS n FROM progress p JOIN titles t ON t.id = p.title_id
       WHERE p.finished_at IS NULL AND (
         (t.kind = 'anime' AND p.position_sec > 5) OR (t.kind = 'manga' AND p.position_sec > 0)
       )`,
    ),
    completed: count('SELECT COUNT(*) AS n FROM progress WHERE finished_at IS NOT NULL'),
  }
}

export function getSetting(db: DatabaseSync, key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
  return row?.value ?? null
}

export function setSetting(db: DatabaseSync, key: string, value: string): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, value)
}

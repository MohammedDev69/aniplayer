import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { exportLibraryData, importLibraryData, validateBackup } from './backup.ts'
import { openDatabase } from './db.ts'

let passed = 0
function check(name: string, fn: () => void): void {
  try {
    fn()
    passed += 1
  } catch (error) {
    console.error(`✗ ${name}`)
    throw error
  }
}

function row(db: DatabaseSync, sql: string, ...params: (string | number | null)[]): Record<string, unknown> {
  return db.prepare(sql).get(...params) as unknown as Record<string, unknown>
}

const dir = mkdtempSync(join(tmpdir(), 'aniplayer-backup-check-'))
const dbPath = join(dir, 'test.db')

try {
  check('تصدير واستيراد نسخة احتياطية كاملة', () => {
    const db = openDatabase(dbPath)
    db.prepare(
      `INSERT INTO titles (anilist_id, kind, title_romaji, title_english, title_native, cover_url, banner_url, description,
        format, status, total_units, start_year, genres_json, score, raw_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(116589, 'anime', '86: Eighty Six', '86 EIGHTY-SIX', null, null, null, 'desc', 'TV', 'FINISHED', 11, 2021, '["Action"]', 83, '{}')
    const titleId = Number(row(db, 'SELECT id FROM titles WHERE anilist_id = 116589').id)
    db.prepare(
      `INSERT INTO title_relations (title_id, related_anilist_id, relation_type, title_romaji, title_english, year, kind, format, total_units, cover_url, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(titleId, 131586, 'SEQUEL', '86: Eighty Six Part 2', '86 EIGHTY-SIX Part 2', 2021, 'anime', 'TV', 12, null, 'FINISHED')
    db.prepare(
      'INSERT INTO sources (title_id, folder_path, pattern, first_expected, last_expected, number_offset) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(titleId, 'E:\\Anime\\86', '[Witanime.com] 86 EP {n}', 1, null, 0)
    const sourceId = Number(row(db, 'SELECT id FROM sources WHERE title_id = ?', titleId).id)
    db.prepare(
      'INSERT INTO files (title_id, source_id, path, size_bytes, mtime_ms, raw_number, number_from, number_to) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(titleId, sourceId, 'E:\\Anime\\86\\ep01.mp4', 1000, 123, 1, 1, 1)
    db.prepare(
      "INSERT INTO progress (title_id, number, position_sec, duration_sec, finished_at, updated_at) VALUES (?, ?, ?, ?, datetime('now'), datetime('now'))",
    ).run(titleId, 1, 0, 1420)
    db.prepare('INSERT INTO title_marks (title_id, intro_start, intro_end) VALUES (?, ?, ?)').run(titleId, 90, 180)
    db.prepare('INSERT INTO title_prefs (title_id, audio_key, sub_key) VALUES (?, ?, ?)').run(titleId, 'jpn', 'ara')
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('ui.lastPage', 'anime')

    const exported = exportLibraryData(db)
    const backup = validateBackup(JSON.parse(JSON.stringify(exported)) as unknown)
    assert.equal(backup.tables.titles.length, 1)
    assert.equal(backup.tables.progress.length, 1)

    // تدمير البيانات ثم الاستيراد
    db.exec("DELETE FROM titles; UPDATE settings SET value = 'settings' WHERE key = 'ui.lastPage'")
    assert.equal(row(db, 'SELECT COUNT(*) AS n FROM titles').n, 0)
    const counts = importLibraryData(db, backup)
    assert.deepEqual(counts, { titles: 1, sources: 1, files: 1, progress: 1 })
    assert.equal(row(db, 'SELECT title_english FROM titles WHERE anilist_id = 116589').title_english, '86 EIGHTY-SIX')
    assert.equal(row(db, 'SELECT COUNT(*) AS n FROM title_relations').n, 1)
    assert.equal(row(db, 'SELECT COUNT(*) AS n FROM title_marks WHERE intro_start = 90 AND intro_end = 180').n, 1)
    assert.equal(row(db, 'SELECT sub_key FROM title_prefs').sub_key, 'ara')
    assert.notEqual(row(db, 'SELECT finished_at FROM progress').finished_at, null)
    assert.equal(row(db, "SELECT value FROM settings WHERE key = 'ui.lastPage'").value, 'anime')

    // AUTOINCREMENT يواصل بعد المعرفات المستوردة
    db.prepare('INSERT INTO titles (anilist_id, kind, raw_json) VALUES (?, ?, ?)').run(999, 'manga', '{}')
    const newId = Number(row(db, 'SELECT id FROM titles WHERE anilist_id = 999').id)
    assert.ok(newId > titleId)
    db.close()
  })

  check('رفض النسخ غير الصالحة', () => {
    assert.throws(() => validateBackup(null), /غير صالح/)
    assert.throws(() => validateBackup({ app: 'Other', version: 1, tables: { titles: [] } }), /غير صالح/)
    assert.throws(() => validateBackup({ app: 'AniPlayer', version: 99, tables: { titles: [] } }), /غير صالح/)
    assert.throws(() => validateBackup({ app: 'AniPlayer', version: 1, tables: { titles: 'x' } }), /غير صالح/)
    const ok = validateBackup({ app: 'AniPlayer', version: 1, tables: { titles: [] } })
    assert.equal(ok.tables.settings.length, 0)
  })

  check('التراجع عند فشل الاستيراد يحافظ على البيانات الحالية', () => {
    const db = openDatabase(dbPath)
    const before = Number(row(db, 'SELECT COUNT(*) AS n FROM titles').n)
    const bad = validateBackup({ app: 'AniPlayer', version: 1, tables: { titles: [{ anilist_id: null }] } })
    assert.throws(() => importLibraryData(db, bad), /تعذّر استيراد/)
    assert.equal(Number(row(db, 'SELECT COUNT(*) AS n FROM titles').n), before)
    assert.equal(row(db, "SELECT value FROM settings WHERE key = 'ui.lastPage'").value, 'anime')
    db.close()
  })

  console.log(`✓ backup self-check: ${passed} حالة ناجحة`)
} finally {
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    // تجاهل
  }
}

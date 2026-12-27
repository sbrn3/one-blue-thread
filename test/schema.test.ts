import { describe, expect, it } from 'vitest';
import type { SqlDb } from '../src/log/db';
import { MIGRATIONS, migrate, schemaVersion } from '../src/log/schema';
import { openTestDb } from './util/testDb';

describe('schema + migration harness (W1)', () => {
  it('migrates empty → latest clean', () => {
    const db = openTestDb();
    expect(schemaVersion(db)).toBe(0);
    migrate(db);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);

    const tables = db
      .all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)
      .map((r) => r.name);
    for (const t of [
      'events',
      'days',
      'exp_phases',
      'decisions',
      'bandit',
      'cue',
      'passages',
      'partner',
      'srbai',
      'reports',
      'meta',
      'headnotes',
    ]) {
      expect(tables).toContain(t);
    }
  });

  it('is idempotent — running migrate twice is a no-op', () => {
    const db = openTestDb();
    migrate(db);
    migrate(db);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
  });

  it('v12 adds the cloze ladder + probe span columns without touching old rows', () => {
    const db = openTestDb();
    for (const stmt of MIGRATIONS.slice(0, 11).flat()) db.run(stmt);
    db.run('PRAGMA user_version = 11');
    db.run(
      `INSERT INTO passages (book, chapter, verse_start, verse_end, marked_at, promoted_at, box)
       VALUES ('John', 3, 16, 17, 1, 2, 3)`,
    );
    migrate(db);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
    expect(db.get<{ rung: number | null }>('SELECT rung FROM passages')?.rung).toBeNull();
    for (const [t, cols] of [
      ['probes', ['verse_start', 'verse_end', 'marked']],
      ['days', ['first_verse', 'last_verse']],
      ['events', ['verse_first', 'verse_last']],
    ] as const) {
      const names = db.all<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name);
      for (const c of cols) expect(names).toContain(c);
    }
    migrate(db);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
  });

  it('v13 adds passages.source, NULL for existing rows', () => {
    const db = openTestDb();
    for (const stmt of MIGRATIONS.slice(0, 12).flat()) db.run(stmt);
    db.run('PRAGMA user_version = 12');
    db.run(
      `INSERT INTO passages (book, chapter, verse_start, verse_end, marked_at, promoted_at, box, rung)
       VALUES ('John', 3, 16, 17, 1, 2, 3, 4)`,
    );
    migrate(db);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
    expect(db.get<{ source: string | null; rung: number }>('SELECT source, rung FROM passages')).toEqual({ source: null, rung: 4 });
    migrate(db);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
  });

  it('v14 adds the headnotes table on a v13 db, leaving events untouched', () => {
    const db = openTestDb();
    for (const stmt of MIGRATIONS.slice(0, 13).flat()) db.run(stmt);
    db.run('PRAGMA user_version = 13');
    db.run(`INSERT INTO events (ts, tz_offset, local_date, type, build_sha) VALUES (1, 0, '2026-10-07', 'seal', 'x')`);
    const eventCols = db.all<{ name: string }>('PRAGMA table_info(events)').map((c) => c.name);
    migrate(db);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
    const cols = db.all<{ name: string }>('PRAGMA table_info(headnotes)').map((c) => c.name);
    expect(cols).toEqual(['local_date', 'seal_event_id', 'book', 'chapter', 'chapter_end', 'verse_start', 'verse_end', 'text', 'created_at', 'updated_at']);
    expect(db.all<{ name: string }>('PRAGMA table_info(events)').map((c) => c.name)).toEqual(eventCols);
    expect(db.all('SELECT * FROM events')).toHaveLength(1);
    migrate(db);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
  });

  describe('v15 — review cards, history, session, bookmarks and passage notes', () => {
    const V15_TABLES = ['review_cards', 'review_history', 'review_session', 'bookmarks', 'passage_notes'];

    // A real v14 database: two ranges in one chapter, a promoted mark, a
    // library-added card, a plain candidate, a headnote and a cached chapter.
    function v14Db(): SqlDb {
      const db = openTestDb();
      for (const stmt of MIGRATIONS.slice(0, 14).flat()) db.run(stmt);
      db.run('PRAGMA user_version = 14');
      db.run(
        `INSERT INTO events (id, ts, tz_offset, local_date, type, book, chapter, build_sha)
         VALUES (1, 1700000000000, 60, '2026-10-07', 'seal', 'JHN', 3, 'sha-a'),
                (2, 1700000001000, 60, '2026-10-07', 'candidate_marked', 'JHN', 3, 'sha-a')`,
      );
      db.run(
        `INSERT INTO passages (id, book, chapter, verse_start, verse_end, marked_at, promoted_at, box, due_date, rung, source)
         VALUES (1, 'JHN', 3, 16, 17, 10, 20, 3, '2026-10-09', NULL, NULL),
                (2, 'JHN', 3, 1, 3, 11, NULL, 1, NULL, NULL, NULL),
                (3, 'PSA', 23, 1, 6, 12, 22, 2, NULL, 4, 'added')`,
      );
      db.run(
        `INSERT INTO headnotes (local_date, seal_event_id, book, chapter, text, created_at, updated_at)
         VALUES ('2026-10-07', 1, 'JHN', 3, 'Born again', 1, 1)`,
      );
      db.run(
        `INSERT INTO chapter_cache (translation, book, chapter, verses_json, fetched_at) VALUES ('niv', 'JHN', 3, '["v1"]', 5)`,
      );
      db.run(`INSERT INTO meta (key, value) VALUES ('trial_seed', '42'), ('trial_start', '2026-01-01')`);
      return db;
    }

    function snapshotOldData(db: SqlDb) {
      const out: Record<string, unknown> = {};
      for (const t of ['events', 'passages', 'headnotes', 'chapter_cache', 'meta', 'days']) {
        out[`${t}:rows`] = JSON.stringify(db.all(`SELECT * FROM ${t} ORDER BY rowid`));
        out[`${t}:cols`] = JSON.stringify(db.all(`PRAGMA table_info(${t})`));
      }
      out.indexes = JSON.stringify(
        db.all(`SELECT name, sql FROM sqlite_master WHERE type = 'index' AND name NOT LIKE '%review%' AND name NOT LIKE '%bookmarks%' AND name NOT LIKE '%passage_notes%' ORDER BY name`),
      );
      return out;
    }

    function tablesOf(db: SqlDb): string[] {
      return db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name);
    }

    it('survives an injected failure, then two retries, leaving every old byte alone', () => {
      const db = v14Db();
      const before = snapshotOldData(db);

      // Fail part-way through V15: the first table is created, the second throws.
      let failNext = true;
      const flaky: SqlDb = {
        ...db,
        run(sql, params) {
          if (failNext && /CREATE TABLE IF NOT EXISTS review_history/.test(sql)) {
            failNext = false;
            throw new Error('injected disk error');
          }
          db.run(sql, params);
        },
      };
      expect(() => migrate(flaky)).toThrow('injected disk error');
      expect(schemaVersion(db)).toBe(14);
      for (const t of V15_TABLES) expect(tablesOf(db)).not.toContain(t); // the whole step rolled back
      expect(snapshotOldData(db)).toEqual(before);

      migrate(db);
      migrate(db);
      expect(schemaVersion(db)).toBe(MIGRATIONS.length);
      expect(MIGRATIONS).toHaveLength(MIGRATIONS.length);
      for (const t of V15_TABLES) expect(tablesOf(db)).toContain(t);
      expect(snapshotOldData(db)).toEqual(before); // seeds, dates, event bytes and the chapter cache
    });

    it('creates the columns later sessions read and write', () => {
      const db = v14Db();
      migrate(db);
      const cols = (t: string) => db.all<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name);
      expect(cols('review_cards')).toEqual([
        'card_id', 'passage_id', 'revision', 'mode', 'state', 'model_version', 'card_json', 'due_ms', 'due_day',
        'paused', 'buried_until', 'introduced_day', 'cohort', 'rung', 'legacy_json', 'created_at', 'updated_at',
      ]);
      expect(cols('review_history')).toEqual([
        'id', 'event_id', 'card_id', 'action', 'linked_event_id', 'rating', 'clock_ms', 'day', 'revlog_json',
        'before_json', 'after_json', 'config_version',
      ]);
      expect(cols('review_session')).toEqual([
        'id', 'version', 'day', 'ordered_ids', 'current_id', 'current_revision', 'side', 'source', 'undo_json',
        'admissions_json', 'updated_at',
      ]);
      expect(cols('bookmarks')).toEqual(['id', 'book', 'chapter', 'verse_start', 'verse_end', 'created_at', 'updated_at']);
      expect(cols('passage_notes')).toEqual([
        'id', 'book', 'chapter', 'verse_start', 'verse_end', 'text', 'created_at', 'updated_at',
      ]);
      // Only notes carry words; nothing new stores a cached chapter body.
      for (const t of V15_TABLES) expect(cols(t)).not.toContain('verses_json');
    });

    it('indexes eligibility, keeps one card per passage and one bookmark per exact range', () => {
      const db = v14Db();
      migrate(db);
      const idx = db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'review_cards'`).map((r) => r.name);
      expect(idx).toContain('idx_review_cards_eligible');

      const card = (id: number, passage: number) =>
        db.run(
          `INSERT INTO review_cards (card_id, passage_id, mode, due_day, introduced_day, cohort, created_at, updated_at)
           VALUES (?, ?, 'legacy', '2026-10-09', '2026-10-09', 'imported', 1, 1)`,
          [id, passage],
        );
      card(1, 1);
      expect(() => card(2, 1)).toThrow(); // unique passage_id

      const mark = (start: number, end: number) =>
        db.run(`INSERT INTO bookmarks (book, chapter, verse_start, verse_end, created_at, updated_at) VALUES ('JHN', 3, ?, ?, 1, 1)`, [start, end]);
      mark(16, 17);
      mark(1, 3); // a second range in the same chapter is fine
      expect(() => mark(16, 17)).toThrow(); // the exact same range is not
      expect(() => mark(5, 4)).toThrow(); // and a range must be canonical
    });

    it('never cascades into history: deleting a card leaves its rows behind', () => {
      const db = v14Db();
      migrate(db);
      for (const t of V15_TABLES) expect(db.all(`PRAGMA foreign_key_list(${t})`)).toEqual([]);
      db.run(
        `INSERT INTO review_cards (card_id, passage_id, mode, due_day, introduced_day, cohort, created_at, updated_at)
         VALUES (7, 1, 'legacy', '2026-10-09', '2026-10-09', 'imported', 1, 1)`,
      );
      db.run(`INSERT INTO review_history (card_id, action, clock_ms, day) VALUES (7, 'deleted', 2, '2026-10-09')`);
      db.run('DELETE FROM review_cards WHERE card_id = 7');
      expect(db.all('SELECT card_id FROM review_history')).toEqual([{ card_id: 7 }]);
    });
  });

  describe('v16 — prayer points', () => {
    // A real v15 database with rows in old tables, including the v15 ones.
    function v15Db(): SqlDb {
      const db = openTestDb();
      for (const stmt of MIGRATIONS.slice(0, 15).flat()) db.run(stmt);
      db.run('PRAGMA user_version = 15');
      db.run(
        `INSERT INTO events (id, ts, tz_offset, local_date, type, book, chapter, build_sha)
         VALUES (1, 1700000000000, 60, '2026-12-18', 'seal', 'JHN', 3, 'sha-a')`,
      );
      db.run(
        `INSERT INTO headnotes (local_date, seal_event_id, book, chapter, text, created_at, updated_at)
         VALUES ('2026-12-18', 1, 'JHN', 3, 'Born again', 1, 1)`,
      );
      db.run(
        `INSERT INTO bookmarks (book, chapter, verse_start, verse_end, created_at, updated_at) VALUES ('JHN', 3, 16, 17, 1, 1)`,
      );
      db.run(`INSERT INTO meta (key, value) VALUES ('trial_seed', '42')`);
      return db;
    }

    function snapshot(db: SqlDb) {
      const out: Record<string, unknown> = {};
      const tables = db
        .all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name != 'prayer_points' ORDER BY name`)
        .map((r) => r.name);
      for (const t of tables) {
        out[`${t}:rows`] = JSON.stringify(db.all(`SELECT * FROM ${t} ORDER BY rowid`));
        out[`${t}:cols`] = JSON.stringify(db.all(`PRAGMA table_info(${t})`));
      }
      out.schema = JSON.stringify(
        db.all(`SELECT type, name, sql FROM sqlite_master WHERE tbl_name != 'prayer_points' ORDER BY name`),
      );
      return out;
    }

    const hasPrayer = (db: SqlDb) =>
      db.all(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'prayer_points'`).length === 1;

    it('survives an injected failure, then two retries, leaving every old byte alone', () => {
      const db = v15Db();
      const before = snapshot(db);
      let failNext = true;
      const flaky: SqlDb = {
        ...db,
        run(sql, params) {
          if (failNext && /CREATE TABLE IF NOT EXISTS prayer_points/.test(sql)) {
            failNext = false;
            throw new Error('injected disk error');
          }
          db.run(sql, params);
        },
      };
      expect(() => migrate(flaky)).toThrow('injected disk error');
      expect(schemaVersion(db)).toBe(15);
      expect(hasPrayer(db)).toBe(false);
      expect(snapshot(db)).toEqual(before);

      migrate(db);
      migrate(db);
      // V16's own step is done (later steps may follow it).
      expect(schemaVersion(db)).toBeGreaterThanOrEqual(16);
      expect(hasPrayer(db)).toBe(true);
      expect(snapshot(db)).toEqual(before);
    });

    it('checks timing, length, lead and month day', () => {
      const db = v15Db();
      migrate(db);
      const insert = (timing: string, length: string | null, lead: number | null, monthDay: number | null) =>
        db.run(
          `INSERT INTO prayer_points (text, timing, length, start_day, lead_days, month_day, created_at, updated_at)
           VALUES ('A friend''s exam', ?, ?, '2026-12-18', ?, ?, 1, 1)`,
          [timing, length, lead, monthDay],
        );
      insert('daily', null, null, null);
      insert('length', 'fortnight', null, null);
      insert('date', null, 14, null);
      insert('monthly', null, null, 31);
      expect(() => insert('hourly', null, null, null)).toThrow();
      expect(() => insert('length', 'year', null, null)).toThrow();
      expect(() => insert('date', null, 5, null)).toThrow();
      expect(() => insert('monthly', null, null, 32)).toThrow();
      expect(() => insert('monthly', null, null, 0)).toThrow();
      expect(db.all('SELECT id FROM prayer_points')).toHaveLength(4);
      expect(db.all(`PRAGMA foreign_key_list(prayer_points)`)).toEqual([]);
    });
  });

  describe('v17 — prayer points repeat on chosen days', () => {
    // A real v16 database with one prayer point of each kind (synthetic lines).
    function v16Db(): SqlDb {
      const db = openTestDb();
      for (const stmt of MIGRATIONS.slice(0, 16).flat()) db.run(stmt);
      db.run('PRAGMA user_version = 16');
      db.run(
        `INSERT INTO events (id, ts, tz_offset, local_date, type, book, chapter, build_sha)
         VALUES (1, 1700000000000, 60, '2026-12-18', 'seal', 'JHN', 3, 'sha-a')`,
      );
      const add = (text: string, timing: string, length: string | null, endDay: string | null, eventDay: string | null, lead: number | null, monthDay: number | null, stopped: string | null) =>
        db.run(
          `INSERT INTO prayer_points (text, timing, length, start_day, end_day, event_day, lead_days, month_day, stopped_day, created_at, updated_at)
           VALUES (?, ?, ?, '2026-12-18', ?, ?, ?, ?, ?, 11, 22)`,
          [text, timing, length, endDay, eventDay, lead, monthDay, stopped],
        );
      add("Sam's family", 'daily', null, null, null, null, null, null);
      add("A friend's exam", 'length', 'week', '2026-12-24', null, null, null, null);
      add('The church plant', 'date', null, '2027-01-08', '2027-01-08', 7, null, null);
      add('Rest for Jo', 'monthly', null, null, null, null, 9, '2026-12-20');
      return db;
    }

    const rows = (db: SqlDb) => db.all<Record<string, unknown>>('SELECT * FROM prayer_points ORDER BY id');
    const events = (db: SqlDb) => JSON.stringify(db.all('SELECT * FROM events ORDER BY id'));

    it('adds weekdays as NULL to every row and changes nothing else', () => {
      const db = v16Db();
      const before = rows(db);
      const eventsBefore = events(db);
      migrate(db);
      expect(schemaVersion(db)).toBe(17);
      const after = rows(db);
      expect(after).toHaveLength(4);
      after.forEach((r, i) => {
        expect(r.weekdays).toBeNull();
        const { weekdays: _w, ...rest } = r;
        expect(rest).toEqual(before[i]);
      });
      expect(events(db)).toBe(eventsBefore);
      migrate(db);
      expect(schemaVersion(db)).toBe(MIGRATIONS.length);
    });

    it('refuses 0, 127 and 128, and days on any kind but daily', () => {
      const db = v16Db();
      migrate(db);
      const setDays = (id: number, weekdays: number | null) =>
        db.run('UPDATE prayer_points SET weekdays = ? WHERE id = ?', [weekdays, id]);
      setDays(1, 1);
      setDays(1, 62);
      setDays(1, 126);
      setDays(1, null);
      expect(() => setDays(1, 0)).toThrow();
      expect(() => setDays(1, 127)).toThrow();
      expect(() => setDays(1, 128)).toThrow();
      expect(() => setDays(2, 1)).toThrow(); // length
      expect(() => setDays(3, 1)).toThrow(); // date
      expect(() => setDays(4, 1)).toThrow(); // monthly
      expect(rows(db).map((r) => r.weekdays)).toEqual([null, null, null, null]);
    });
  });

  it('partner table admits exactly one row (a dyad, not a group)', () => {
    const db = openTestDb();
    migrate(db);
    db.run(`INSERT INTO partner (id, name) VALUES (1, 'A')`);
    expect(() => db.run(`INSERT INTO partner (id, name) VALUES (2, 'B')`)).toThrow();
  });

  it('v3 adds cue.validated (§05 onboarding anchor-recency check)', () => {
    const db = openTestDb();
    migrate(db);
    db.run(`INSERT INTO cue (anchor, place, nudge_hour, validated, set_at, active) VALUES ('c', 'p', 21, 1, 0, 1)`);
    const row = db.get<{ validated: number }>('SELECT validated FROM cue');
    expect(row?.validated).toBe(1);
  });
});

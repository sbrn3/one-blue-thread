import { describe, expect, it } from 'vitest';
import type { SqlDb, SqlParam } from '../src/log/db';
import { Log, meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { moveLaterToBookmarks } from '../src/memory/laterMove';
import { openTestDb } from './util/testDb';

// save-merge S01 — Later rows become bookmarks at launch. Synthetic rows only.

function setup() {
  const db = openTestDb();
  migrate(db);
  return db;
}

function later(db: SqlDb, ref: [SqlParam, SqlParam, SqlParam, SqlParam], markedAt: number | null, source: 'added' | null = null) {
  db.run('INSERT INTO passages (book, chapter, verse_start, verse_end, marked_at, box, source) VALUES (?, ?, ?, ?, ?, 1, ?)', [
    ...ref,
    markedAt,
    source,
  ]);
}

function learned(db: SqlDb) {
  db.run(
    `INSERT INTO passages (book, chapter, verse_start, verse_end, marked_at, promoted_at, box, due_date, last_grade)
     VALUES ('john', 3, 16, 17, 10, 20, 3, '2026-12-30', 'good')`,
  );
  const pid = db.get<{ id: number }>('SELECT id FROM passages WHERE promoted_at IS NOT NULL')!.id;
  db.run(
    `INSERT INTO review_cards (card_id, passage_id, mode, due_day, introduced_day, cohort, created_at, updated_at)
     VALUES (7, ?, 'legacy', '2026-12-30', '2026-12-01', 'imported', 20, 20)`,
    [pid],
  );
  db.run(
    `INSERT INTO review_history (event_id, card_id, action, rating, clock_ms, day) VALUES (NULL, 7, 'rated', 'good', 30, '2026-12-02')`,
  );
  new Log({ db, buildSha: 'test-sha' }).write({ type: 'candidate_marked', book: 'john', chapter: 3 });
}

const dump = (db: SqlDb, sql: string) => JSON.stringify(db.all(sql));
const bookmarks = (db: SqlDb) =>
  db.all<{ book: string; chapter: number; verse_start: number; verse_end: number; created_at: number; updated_at: number }>(
    'SELECT book, chapter, verse_start, verse_end, created_at, updated_at FROM bookmarks ORDER BY book, chapter, verse_start',
  );
const unpromoted = (db: SqlDb) => db.get<{ c: number }>('SELECT COUNT(*) AS c FROM passages WHERE promoted_at IS NULL')!.c;

describe('moveLaterToBookmarks (save-merge S01)', () => {
  it('moves read-marked (NULL source) and picker-saved (added) rows', () => {
    const db = setup();
    later(db, ['ruth', 1, 16, 17], 100, null);
    later(db, ['psalms', 23, 1, 1], 200, 'added');
    expect(moveLaterToBookmarks(db, () => 999)).toEqual({ moved: 2, invalid: 0, carded: 0 });
    expect(bookmarks(db).map((b) => [b.book, b.chapter, b.verse_start, b.verse_end])).toEqual([
      ['psalms', 23, 1, 1],
      ['ruth', 1, 16, 17],
    ]);
    expect(unpromoted(db)).toBe(0);
  });

  it('keeps marked_at as the bookmark date, and uses now when it is NULL', () => {
    const db = setup();
    later(db, ['ruth', 1, 16, 16], 123, null);
    later(db, ['ruth', 2, 1, 3], null, 'added');
    moveLaterToBookmarks(db, () => 999);
    const [a, b] = bookmarks(db);
    expect([a.created_at, a.updated_at]).toEqual([123, 123]);
    expect([b.created_at, b.updated_at]).toEqual([999, 999]);
  });

  it('merges with an existing bookmark of the same range without duplicating or redating it', () => {
    const db = setup();
    db.run(
      "INSERT INTO bookmarks (book, chapter, verse_start, verse_end, created_at, updated_at) VALUES ('ruth', 1, 16, 17, 5, 6)",
    );
    later(db, ['ruth', 1, 16, 17], 100, null);
    expect(moveLaterToBookmarks(db, () => 999)).toEqual({ moved: 1, invalid: 0, carded: 0 });
    expect(bookmarks(db)).toEqual([
      { book: 'ruth', chapter: 1, verse_start: 16, verse_end: 17, created_at: 5, updated_at: 6 },
    ]);
    expect(unpromoted(db)).toBe(0);
  });

  it('leaves learned passages, review cards, review history and events byte-identical, and writes no events', () => {
    const db = setup();
    learned(db);
    later(db, ['ruth', 1, 16, 17], 100, null);
    later(db, ['john', 3, 16, 17], 100, 'added'); // same range as the learned passage
    const before = {
      learned: dump(db, 'SELECT * FROM passages WHERE promoted_at IS NOT NULL ORDER BY id'),
      cards: dump(db, 'SELECT * FROM review_cards ORDER BY card_id'),
      history: dump(db, 'SELECT * FROM review_history ORDER BY id'),
      events: dump(db, 'SELECT * FROM events ORDER BY id'),
    };
    expect(moveLaterToBookmarks(db, () => 999)).toEqual({ moved: 2, invalid: 0, carded: 0 });
    expect(dump(db, 'SELECT * FROM passages WHERE promoted_at IS NOT NULL ORDER BY id')).toBe(before.learned);
    expect(dump(db, 'SELECT * FROM review_cards ORDER BY card_id')).toBe(before.cards);
    expect(dump(db, 'SELECT * FROM review_history ORDER BY id')).toBe(before.history);
    expect(dump(db, 'SELECT * FROM events ORDER BY id')).toBe(before.events);
  });

  it('keeps invalid rows in place, never deleting them, and counts them', () => {
    const db = setup();
    later(db, [null, 1, 1, 1], 100);
    later(db, ['ruth', null, 1, 1], 100);
    later(db, ['ruth', 1, 0, 1], 100);
    later(db, ['ruth', 1, 5, 4], 100);
    later(db, ['notabook', 1, 1, 1], 100);
    later(db, ['ruth', 1, 1, 1], 100);
    expect(moveLaterToBookmarks(db, () => 999)).toEqual({ moved: 1, invalid: 5, carded: 0 });
    expect(unpromoted(db)).toBe(5);
    expect(bookmarks(db)).toHaveLength(1);
  });

  it('a row a review card points at is kept in place and gets no bookmark', () => {
    const db = setup();
    later(db, ['ruth', 1, 1, 1], 100);
    const id = db.get<{ id: number }>('SELECT id FROM passages')!.id;
    db.run(
      `INSERT INTO review_cards (card_id, passage_id, mode, due_day, introduced_day, cohort, created_at, updated_at)
       VALUES (1, ?, 'legacy', '2026-12-30', '2026-12-01', 'new', 1, 1)`,
      [id],
    );
    expect(moveLaterToBookmarks(db, () => 999)).toEqual({ moved: 0, invalid: 0, carded: 1 });
    expect(unpromoted(db)).toBe(1);
    // No bookmark either, so a reader who removes it never sees it come back.
    expect(bookmarks(db)).toHaveLength(0);
    expect(moveLaterToBookmarks(db, () => 999)).toEqual({ moved: 0, invalid: 0, carded: 1 });
    expect(bookmarks(db)).toHaveLength(0);
  });

  it('is idempotent: a second run moves nothing and changes nothing', () => {
    const db = setup();
    later(db, ['ruth', 1, 16, 17], 100);
    later(db, ['ruth', 1, 0, 1], 100);
    moveLaterToBookmarks(db, () => 999);
    const snap = dump(db, 'SELECT * FROM bookmarks ORDER BY id') + dump(db, 'SELECT * FROM passages ORDER BY id');
    expect(moveLaterToBookmarks(db, () => 5000)).toEqual({ moved: 0, invalid: 1, carded: 0 });
    expect(dump(db, 'SELECT * FROM bookmarks ORDER BY id') + dump(db, 'SELECT * FROM passages ORDER BY id')).toBe(snap);
  });

  it('moves Later rows that arrive after a first move (an older backup restored)', () => {
    const db = setup();
    later(db, ['ruth', 1, 16, 17], 100);
    moveLaterToBookmarks(db, () => 999);
    later(db, ['ruth', 1, 16, 17], 100);
    later(db, ['jonah', 2, 1, 2], 300, 'added');
    expect(moveLaterToBookmarks(db, () => 999)).toEqual({ moved: 2, invalid: 0, carded: 0 });
    expect(bookmarks(db)).toHaveLength(2);
    expect(unpromoted(db)).toBe(0);
  });

  it('empties later_marked_saves only when the key exists', () => {
    const db = setup();
    moveLaterToBookmarks(db);
    expect(meta.get(db, 'later_marked_saves')).toBeNull();
    meta.set(db, 'later_marked_saves', '[1,2]');
    moveLaterToBookmarks(db);
    expect(meta.get(db, 'later_marked_saves')).toBe('[]');
  });

  it('rolls back fully when something inside fails', () => {
    const db = setup();
    later(db, ['ruth', 1, 16, 17], 100);
    later(db, ['ruth', 2, 1, 1], 100);
    const snap = dump(db, 'SELECT * FROM passages ORDER BY id');
    let calls = 0;
    const failing: SqlDb = {
      ...db,
      run: (sql, params) => {
        if (sql.startsWith('DELETE') && ++calls === 2) throw new Error('boom');
        db.run(sql, params);
      },
      all: (sql, params) => db.all(sql, params),
      get: (sql, params) => db.get(sql, params),
      tx: (fn) => db.tx(fn),
    };
    expect(() => moveLaterToBookmarks(failing, () => 999)).toThrow('boom');
    expect(dump(db, 'SELECT * FROM passages ORDER BY id')).toBe(snap);
    expect(bookmarks(db)).toHaveLength(0);
  });
});

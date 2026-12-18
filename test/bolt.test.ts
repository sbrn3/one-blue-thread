import { beforeEach, describe, expect, it } from 'vitest';
import { deriveBolt, finishedBookWindow } from '../src/flow/bolt';
import type { SqlDb } from '../src/log/db';
import { Log, meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { openTestDb } from './util/testDb';

// deriveBolt is the seam between the log and the weave zone. It carries two
// things that are easy to get wrong and impossible to see without a device:
// the `days` table is derived and SPARSE, and the session store is stale on a
// book-finish day.

let db: SqlDb;
let log: Log;

function sealDay(date: string, book = 'john'): void {
  db.run(
    `INSERT INTO days (local_date, sealed, book, chapter, sitting, dose)
     VALUES (?, 1, ?, 1, 0, 'full')`,
    [date, book],
  );
}

/** A row that exists but was not sealed — distinct from no row at all. */
function unsealedDay(date: string, book = 'john'): void {
  db.run(
    `INSERT INTO days (local_date, sealed, book, chapter, sitting, dose)
     VALUES (?, 0, ?, 1, 0, 'full')`,
    [date, book],
  );
}

beforeEach(() => {
  db = openTestDb();
  migrate(db);
  log = new Log({ db, buildSha: 'test' });
  meta.set(db, 'current_book', 'john');
});

describe('deriveBolt', () => {
  it('spans every calendar day from the book start to today, inclusive', () => {
    meta.set(db, 'book_started_local_date', '2026-07-01');
    const bolt = deriveBolt(db, log, '2026-07-05');
    expect(bolt.sealed).toHaveLength(5);
  });

  it('marks the days that were sealed and only those', () => {
    meta.set(db, 'book_started_local_date', '2026-07-01');
    sealDay('2026-07-01');
    sealDay('2026-07-03');
    expect(deriveBolt(db, log, '2026-07-04').sealed).toEqual([true, false, true, false]);
  });

  it('treats a day with no row at all as a gap', () => {
    // `days` is derived from events, so a day with no activity has no row.
    meta.set(db, 'book_started_local_date', '2026-07-01');
    sealDay('2026-07-01');
    sealDay('2026-07-04');
    const bolt = deriveBolt(db, log, '2026-07-04');
    expect(bolt.sealed).toEqual([true, false, false, true]);
  });

  it('treats an unsealed row and an absent row the same way', () => {
    meta.set(db, 'book_started_local_date', '2026-07-01');
    sealDay('2026-07-01');
    unsealedDay('2026-07-02'); // row exists, sealed = 0
    // 2026-07-03 has no row at all
    sealDay('2026-07-04');
    expect(deriveBolt(db, log, '2026-07-04').sealed).toEqual([true, false, false, true]);
  });

  it('reads the book from meta, not from a cached store', () => {
    meta.set(db, 'book_started_local_date', '2026-07-01');
    meta.set(db, 'current_book', 'ruth');
    expect(deriveBolt(db, log, '2026-07-02').book).toBe('ruth');
  });

  it('gives a one-row bolt for the day a new book starts', () => {
    // session.seal() writes book_started_local_date = today when a book is
    // finished but does not refresh session.book / session.daysInBook in the
    // same commit. Deriving from meta is what keeps this correct.
    meta.set(db, 'book_started_local_date', '2026-07-09');
    meta.set(db, 'current_book', 'ruth');
    const bolt = deriveBolt(db, log, '2026-07-09');
    expect(bolt.book).toBe('ruth');
    expect(bolt.sealed).toEqual([false]);
  });

  it('never returns an empty bolt, even with no meta at all', () => {
    const fresh = openTestDb();
    migrate(fresh);
    const bolt = deriveBolt(fresh, new Log({ db: fresh, buildSha: 'test' }), '2026-07-09');
    expect(bolt.sealed).toHaveLength(1);
    expect(bolt.book).toBe('');
  });

  it('ignores days before the book started', () => {
    sealDay('2026-06-28');
    meta.set(db, 'book_started_local_date', '2026-07-01');
    sealDay('2026-07-01');
    expect(deriveBolt(db, log, '2026-07-02').sealed).toEqual([true, false]);
  });
});

// interface-audit S14 — the journal's cloth. The seal, book_finish and the next
// reading's book_start all land on the finishing day, so that day's row belongs
// to the finished book and never to the next one. Events are inserted the way
// the log orders them (ascending id) and days are re-derived from them.
describe('deriveBolt — book windows (S14)', () => {
  let ts = 1;
  function event(type: string, date: string, book: string, chapter = 1): void {
    db.run(
      `INSERT INTO events (ts, tz_offset, local_date, type, book, chapter, build_sha) VALUES (?, 0, ?, ?, ?, ?, 'test')`,
      [ts++, date, type, book, chapter],
    );
  }
  function readDay(date: string, book: string, chapter = 1): void {
    event('reading_start', date, book, chapter);
    event('seal', date, book, chapter);
  }
  /** Ruth (4 chapters) from 07-01, finished on 07-04, then the next book begins the same day. */
  function finishRuthThen(next: string): void {
    event('book_start', '2026-07-01', 'ruth');
    readDay('2026-07-01', 'ruth', 1);
    readDay('2026-07-02', 'ruth', 2);
    // 07-03 missed
    readDay('2026-07-04', 'ruth', 3);
    event('book_finish', '2026-07-04', 'ruth', 4);
    event('book_start', '2026-07-04', next);
    meta.set(db, 'current_book', next);
    meta.set(db, 'book_started_local_date', '2026-07-04');
    log.rebuildDays('2026-01-01');
  }

  it('the finished book keeps its final row, with the missed day left as a gap', () => {
    finishRuthThen('jonah');
    const window = finishedBookWindow(db, '2026-07-04');
    expect(window).toEqual({ book: 'ruth', start: '2026-07-01', end: '2026-07-04' });
    const bolt = deriveBolt(db, log, '2026-07-04', window!);
    expect(bolt.book).toBe('ruth');
    expect(bolt.sealed).toEqual([true, true, false, true]);
  });

  it('the finished window stays the same on a later day: it never grows past the finish', () => {
    finishRuthThen('jonah');
    const window = finishedBookWindow(db, '2026-07-04')!;
    expect(deriveBolt(db, log, '2026-07-09', window).sealed).toEqual([true, true, false, true]);
  });

  it('is null on a day no book finished', () => {
    finishRuthThen('jonah');
    expect(finishedBookWindow(db, '2026-07-02')).toBeNull();
    expect(finishedBookWindow(db, '2026-07-05')).toBeNull();
  });

  it("never counts the previous book's final seal on the next cloth", () => {
    finishRuthThen('jonah');
    expect(deriveBolt(db, log, '2026-07-04')).toEqual({ book: 'jonah', sealed: [false] });
  });

  it('the next cloth starts the day after the finish, so its first row is its own first reading', () => {
    finishRuthThen('jonah');
    expect(deriveBolt(db, log, '2026-07-05').sealed).toEqual([false]);
    readDay('2026-07-05', 'jonah', 1);
    log.rebuildDays('2026-07-05');
    expect(deriveBolt(db, log, '2026-07-05').sealed).toEqual([true]);
    expect(deriveBolt(db, log, '2026-07-07').sealed).toEqual([true, false, false]);
  });

  it('a same-book reread starts a fresh cloth: the old final row is not carried over', () => {
    finishRuthThen('ruth');
    expect(deriveBolt(db, log, '2026-07-04')).toEqual({ book: 'ruth', sealed: [false] });
    readDay('2026-07-05', 'ruth', 1);
    log.rebuildDays('2026-07-05');
    expect(deriveBolt(db, log, '2026-07-05').sealed).toEqual([true]);
    // The finished reading of the same book is still whole.
    expect(deriveBolt(db, log, '2026-07-05', finishedBookWindow(db, '2026-07-04')!).sealed).toEqual([true, true, false, true]);
  });

  it('a lapse shows every missed day truthfully', () => {
    event('book_start', '2026-07-01', 'john');
    meta.set(db, 'book_started_local_date', '2026-07-01');
    readDay('2026-07-01', 'john', 1);
    readDay('2026-07-08', 'john', 2); // a week away
    log.rebuildDays('2026-01-01');
    expect(deriveBolt(db, log, '2026-07-08').sealed).toEqual([true, false, false, false, false, false, false, true]);
  });

  it('a book chosen on a day with no earlier seal keeps that day as its first row', () => {
    event('book_start', '2026-07-03', 'mark');
    meta.set(db, 'current_book', 'mark');
    meta.set(db, 'book_started_local_date', '2026-07-03');
    readDay('2026-07-03', 'mark', 1);
    log.rebuildDays('2026-01-01');
    expect(deriveBolt(db, log, '2026-07-04')).toEqual({ book: 'mark', sealed: [true, false] });
  });
});

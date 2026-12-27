import { describe, expect, it } from 'vitest';
import { quickPicks } from '../src/library/nextBook';
import { resumeChapter } from '../src/library/search';
import { meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { bundledChapterCount } from '../src/text';
import { CANON, PARTS, partOf } from '../src/text/canon';
import { openTestDb } from './util/testDb';

// end-of-book S02 — quick picks with reasons, a pure read over the log's rows.

type Db = ReturnType<typeof setup>;

function setup() {
  const db = openTestDb();
  migrate(db);
  return db;
}

let day = 0;
function event(db: Db, type: string, book: string, chapter: number | null) {
  day += 1;
  const date = new Date(Date.UTC(2026, 0, 1) + day * 86_400_000).toISOString().slice(0, 10);
  db.run(
    `INSERT INTO events (ts, tz_offset, local_date, type, book, chapter, build_sha) VALUES (?, 0, ?, ?, ?, ?, 'test')`,
    [Date.parse(`${date}T12:00:00Z`), date, type, book, chapter],
  );
}

/** Seals chapters `from`..`to` of a book, in order. */
function seal(db: Db, book: string, from: number, to: number) {
  for (let ch = from; ch <= to; ch++) event(db, 'seal', book, ch);
}

/** Reads a whole book and finishes it, as the session's seal does (seal, then book_finish). */
function finish(db: Db, book: string) {
  const last = bundledChapterCount(book);
  seal(db, book, 1, last);
  event(db, 'book_finish', book, last);
}

const books = (db: Db, finished: string) => quickPicks(db, finished).map((p) => p.book);

describe('PARTS — the six parts of the Bible', () => {
  it('holds every CANON book exactly once, in canon order, and each starter is in its own part', () => {
    expect(PARTS.map((p) => p.name)).toEqual(['Law', 'History', 'Poetry and wisdom', 'Prophets', 'Gospels and Acts', 'Letters and Revelation']);
    expect(PARTS.map((p) => p.books.length)).toEqual([5, 12, 5, 17, 5, 22]);
    expect(PARTS.flatMap((p) => p.books)).toEqual(CANON.map((b) => b.id));
    for (const p of PARTS) expect(p.books, p.name).toContain(p.starter);
    expect(PARTS.map((p) => p.starter)).toEqual(['genesis', 'ruth', 'psalms', 'jonah', 'mark', 'philippians']);
    for (const b of CANON) expect(partOf(b.id)?.books, b.id).toContain(b.id);
    expect(partOf('nonsense')).toBeNull();
  });
});

describe('quickPicks — a few ideas from the reader’s own history', () => {
  it('the demo: James finished, Genesis sealed to 11 → 1 Peter, Genesis from 12, Mark, 2 Peter', () => {
    const db = setup();
    seal(db, 'genesis', 1, 11);
    finish(db, 'james');
    expect(quickPicks(db, 'james')).toEqual([
      { book: '1peter', chapter: 1, reason: 'Next in the Bible' },
      { book: 'genesis', chapter: 12, reason: 'Carry on from chapter 12' },
      { book: 'mark', chapter: 1, reason: 'Something different' },
      { book: '2peter', chapter: 1, reason: 'A short one' },
    ]);
  });

  it('every pick’s chapter is where Start/Continue opens it (resumeChapter)', () => {
    const db = setup();
    seal(db, 'genesis', 1, 11);
    seal(db, '1peter', 1, 2);
    seal(db, 'mark', 1, 3);
    finish(db, 'james');
    meta.set(db, 'next_book', 'psalms');
    const picks = quickPicks(db, 'james');
    expect(picks.length).toBeGreaterThan(3);
    for (const p of picks) expect(p.chapter, p.book).toBe(resumeChapter(db, p.book));
  });

  describe('each rule alone', () => {
    it('1. a next_book left by an older version comes first, "You chose this earlier", and makes five', () => {
      const db = setup();
      seal(db, 'genesis', 1, 11);
      finish(db, 'james');
      meta.set(db, 'next_book', 'ruth');
      const picks = quickPicks(db, 'james');
      expect(picks[0]).toEqual({ book: 'ruth', chapter: 1, reason: 'You chose this earlier' });
      expect(picks).toHaveLength(5);
    });

    it('1. a leftover next_book naming the finished book, or no book, is not offered', () => {
      const db = setup();
      finish(db, 'james');
      meta.set(db, 'next_book', 'james');
      expect(books(db, 'james')).not.toContain('james');
      meta.set(db, 'next_book', 'hezekiah');
      expect(quickPicks(db, 'james').map((p) => p.reason)).not.toContain('You chose this earlier');
    });

    it('2. "Next in the Bible" skips finished books', () => {
      const db = setup();
      finish(db, '1peter');
      finish(db, 'james');
      expect(quickPicks(db, 'james')[0]).toEqual({ book: '2peter', chapter: 1, reason: 'Next in the Bible' });
    });

    it('3. "Carry on" names the book sealed most recently, and is omitted with none', () => {
      const db = setup();
      seal(db, 'exodus', 1, 4);
      seal(db, 'romans', 1, 2);
      finish(db, 'james');
      expect(quickPicks(db, 'james').find((p) => p.reason.startsWith('Carry on'))).toEqual({
        book: 'romans',
        chapter: 3,
        reason: 'Carry on from chapter 3',
      });

      const fresh = setup();
      finish(fresh, 'james');
      expect(quickPicks(fresh, 'james').some((p) => p.reason.startsWith('Carry on'))).toBe(false);
    });

    it('4. "Something different" takes the part sealed least recently, never its own part', () => {
      const db = setup();
      // Every part has been read; Prophets longest ago, so Jonah, its starter.
      seal(db, 'hosea', 1, 1);
      seal(db, 'genesis', 1, 1);
      seal(db, 'ruth', 1, 1);
      seal(db, 'psalms', 1, 1);
      seal(db, 'mark', 1, 1);
      finish(db, 'james');
      expect(quickPicks(db, 'james').find((p) => p.reason === 'Something different')?.book).toBe('jonah');
      // Finishing a Prophet leaves Prophets out: the next oldest part, Law, and its starter.
      const db2 = setup();
      seal(db2, 'genesis', 1, 1);
      seal(db2, 'ruth', 1, 1);
      seal(db2, 'psalms', 1, 1);
      seal(db2, 'mark', 1, 1);
      seal(db2, 'romans', 1, 1);
      finish(db2, 'jonah');
      expect(quickPicks(db2, 'jonah').find((p) => p.reason === 'Something different')?.book).toBe('genesis');
    });

    it('4. never-read parts come first, tied in the plan’s order; a part with none left is passed over', () => {
      const db = setup();
      finish(db, 'mark'); // its own part (Gospels) is left out: Poetry is the first never-read part
      expect(quickPicks(db, 'mark').find((p) => p.reason === 'Something different')?.book).toBe('psalms');

      const db2 = setup();
      for (const id of PARTS.find((p) => p.id === 'poetry')!.books) finish(db2, id);
      finish(db2, 'james');
      // Gospels: Mark. Then with Gospels and Poetry gone, History's starter.
      expect(quickPicks(db2, 'james').find((p) => p.reason === 'Something different')?.book).toBe('mark');
      for (const id of PARTS.find((p) => p.id === 'gospels')!.books) finish(db2, id);
      finish(db2, 'romans');
      expect(quickPicks(db2, 'romans').find((p) => p.reason === 'Something different')?.book).toBe('ruth');
    });

    it('4. a finished starter gives way to the part’s first eligible book', () => {
      const db = setup();
      finish(db, 'mark'); // Gospels read longest ago, its starter finished
      seal(db, 'genesis', 1, 1);
      seal(db, 'ruth', 1, 1);
      seal(db, 'psalms', 1, 1);
      seal(db, 'jonah', 1, 1);
      finish(db, 'james');
      expect(quickPicks(db, 'james').find((p) => p.reason === 'Something different')?.book).toBe('matthew');
    });

    it('5. "A short one" is the next eligible book of four chapters or fewer', () => {
      const db = setup();
      finish(db, 'genesis');
      const short = quickPicks(db, 'genesis').find((p) => p.reason === 'A short one');
      expect(short?.book).toBe('ruth');
      expect(bundledChapterCount('ruth')).toBeLessThanOrEqual(4);
    });
  });

  it('a book already picked is skipped and the rule takes its next match', () => {
    const db = setup();
    // 2 Peter is next in the Bible after 1 Peter, and also short: "A short one" passes it (and 1 John, 5 chapters) for 2 John.
    finish(db, '1peter');
    const picks = quickPicks(db, '1peter');
    expect(picks[0]).toEqual({ book: '2peter', chapter: 1, reason: 'Next in the Bible' });
    expect(picks.find((p) => p.reason === 'A short one')?.book).toBe('2john');
    // The queued book takes rule 1; rule 2 takes the next match.
    meta.set(db, 'next_book', '2peter');
    const queued = quickPicks(db, '1peter');
    expect(queued.slice(0, 2).map((p) => [p.book, p.reason])).toEqual([
      ['2peter', 'You chose this earlier'],
      ['1john', 'Next in the Bible'],
    ]);
    expect(new Set(queued.map((p) => p.book)).size).toBe(queued.length);
  });

  it('a new reader (or an odd finished id) still gets picks, at most four', () => {
    const db = setup();
    const picks = quickPicks(db, '');
    expect(picks.length).toBeGreaterThanOrEqual(1);
    expect(picks.length).toBeLessThanOrEqual(4);
    expect(picks[0]).toEqual({ book: 'genesis', chapter: 1, reason: 'Next in the Bible' });
    // Rows naming no book are ignored.
    event(db, 'seal', 'hezekiah', 3);
    event(db, 'book_finish', 'hezekiah', 3);
    expect(quickPicks(db, 'hezekiah')).toEqual(picks);
  });

  it('wraps after Revelation', () => {
    const db = setup();
    finish(db, 'revelation');
    expect(quickPicks(db, 'revelation')[0]).toEqual({ book: 'genesis', chapter: 1, reason: 'Next in the Bible' });
    expect(quickPicks(db, 'revelation').find((p) => p.reason === 'A short one')?.book).toBe('ruth');
  });

  it('one book left gives that one book, once', () => {
    const db = setup();
    for (const b of CANON) if (b.id !== 'ruth' && b.id !== 'jude') finish(db, b.id);
    finish(db, 'jude');
    expect(quickPicks(db, 'jude')).toEqual([{ book: 'ruth', chapter: 1, reason: 'Next in the Bible' }]);
  });

  it('all 66 finished makes every book but the one just finished eligible again', () => {
    const db = setup();
    for (const b of CANON) if (b.id !== 'jude') finish(db, b.id);
    finish(db, 'jude');
    const picks = quickPicks(db, 'jude');
    expect(picks[0]).toEqual({ book: 'revelation', chapter: 1, reason: 'Next in the Bible' });
    expect(picks.map((p) => p.book)).not.toContain('jude');
    expect(picks.some((p) => p.reason.startsWith('Carry on'))).toBe(false);
    for (const p of picks) expect(p.chapter).toBe(1);
  });

  it('a reread of a finished book in progress carries on; the finished book itself is never offered', () => {
    const db = setup();
    finish(db, 'mark');
    seal(db, 'mark', 1, 3); // reading Mark again
    finish(db, 'james');
    const picks = quickPicks(db, 'james');
    expect(picks.find((p) => p.reason.startsWith('Carry on'))).toEqual({ book: 'mark', chapter: 4, reason: 'Carry on from chapter 4' });
    // James read twice, finished twice: still never offered after itself.
    finish(db, 'james');
    expect(books(db, 'james')).not.toContain('james');
  });

  it('the same history always gives the same picks', () => {
    const build = () => {
      const db = setup();
      seal(db, 'genesis', 1, 11);
      seal(db, 'psalms', 1, 3);
      finish(db, 'james');
      meta.set(db, 'next_book', 'ruth');
      return db;
    };
    const db = build();
    const first = quickPicks(db, 'james');
    for (let i = 0; i < 5; i++) expect(quickPicks(db, 'james')).toEqual(first);
    expect(quickPicks(build(), 'james')).toEqual(first);
  });
});

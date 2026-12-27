import { describe, expect, it } from 'vitest';
import { saveBookmark, savePassageNote } from '../src/library/entries';
import {
  chapterFrameId,
  chapterIntent,
  findEntries,
  findReferences,
  finishedBooks,
  historyEntry,
  nextChapter,
  orderBooks,
  parseChapterFrame,
  recentBooks,
  referenceLabel,
  resolveBook,
  resumeChapter,
} from '../src/library/search';
import { migrate } from '../src/log/schema';
import { bundledChapterCount } from '../src/text';
import { CANON } from '../src/text/canon';
import { openTestDb } from './util/testDb';

// interface-audit S13 — the Library's search and ordering, after
// test/history.test.ts. Everything resolves from CANON and the bundled WEB
// indexes: no chapter is fetched and no Bible text is scanned.

function setup() {
  const db = openTestDb();
  migrate(db);
  return db;
}

function sealDay(db: ReturnType<typeof setup>, date: string, book: string, chapter: number) {
  db.run(`INSERT INTO days (local_date, sealed, book, chapter, sitting, dose) VALUES (?, 1, ?, ?, 0, 'full_chapter')`, [date, book, chapter]);
}

function event(db: ReturnType<typeof setup>, date: string, type: string, book: string, chapter: number | null) {
  db.run(
    `INSERT INTO events (ts, tz_offset, local_date, type, book, chapter, build_sha) VALUES (?, 0, ?, ?, ?, ?, 'test')`,
    [Date.parse(`${date}T12:00:00Z`), date, type, book, chapter],
  );
}

describe('resolveBook and findReferences — names, aliases and bounds', () => {
  it('resolves every canonical book by id, name and USFM code', () => {
    for (const b of CANON) {
      expect(resolveBook(b.id)).toBe(b.id);
      expect(resolveBook(b.name)).toBe(b.id);
      expect(resolveBook(b.usfm)).toBe(b.id);
      expect(findReferences(`${b.name} 1`)[0]).toMatchObject({ kind: 'chapter', book: b.id, chapter: 1 });
    }
  });

  it('takes Psalm aliases and labels a single psalm in the singular', () => {
    for (const q of ['Psalm 23', 'psalms 23', 'Ps 23', 'psa 23']) {
      expect(findReferences(q)[0], q).toMatchObject({ kind: 'chapter', book: 'psalms', chapter: 23 });
    }
    expect(referenceLabel({ book: 'psalms', chapter: 23 })).toBe('Psalm 23');
    expect(referenceLabel({ book: 'psalms', chapter: 23, verse: 1, verseEnd: 3 })).toBe('Psalm 23:1–3');
    expect(referenceLabel({ book: 'psalms' })).toBe('Psalms');
  });

  it('reads ordinal and Roman names for numbered books', () => {
    for (const q of ['1 John 3', 'First John 3', 'I John 3', '1st John 3', '1john 3']) {
      expect(findReferences(q)[0], q).toMatchObject({ kind: 'chapter', book: '1john', chapter: 3 });
    }
    expect(findReferences('ii kings 2')[0]).toMatchObject({ book: '2kings', chapter: 2 });
    expect(findReferences('third john 1')[0]).toMatchObject({ book: '3john', chapter: 1 });
    expect(resolveBook('Isaiah')).toBe('isaiah'); // a leading "I" is not a numeral without a space
  });

  it('keeps long names and their labels whole', () => {
    expect(findReferences('Song of Solomon 8:14')[0]).toMatchObject({ book: 'songofsolomon', chapter: 8, verse: 14 });
    expect(resolveBook('Song of Songs')).toBe('songofsolomon');
    expect(referenceLabel({ book: '1thessalonians', chapter: 5, verse: 16, verseEnd: 18 })).toBe('1 Thessalonians 5:16–18');
  });

  it('returns books for a partial name, in canonical order', () => {
    expect(findReferences('jo').map((r) => r.book)).toEqual(['joshua', 'job', 'joel', 'jonah', 'john', '1john', '2john', '3john']);
    expect(findReferences('jo').every((r) => r.kind === 'book')).toBe(true);
    expect(findReferences('   ')).toEqual([]);
    expect(findReferences('zzz')).toEqual([]);
  });

  it('gives nothing for a chapter or verse out of bounds', () => {
    expect(findReferences('Genesis 0')).toEqual([]);
    expect(findReferences('Genesis 51')).toEqual([]);
    expect(findReferences('Jude 2')).toEqual([]);
    expect(findReferences('John 3:99')).toEqual([]);
    expect(findReferences('John 3:16-12')).toEqual([]);
  });

  it('reaches the first and last chapter and verse of every book', () => {
    for (const b of CANON) {
      const last = bundledChapterCount(b.id);
      expect(findReferences(`${b.name} ${last}`)[0], b.id).toMatchObject({ book: b.id, chapter: last });
    }
    expect(findReferences('Genesis 1:1')[0]).toMatchObject({ book: 'genesis', chapter: 1, verse: 1 });
    expect(findReferences('Revelation 22:21')[0]).toMatchObject({ book: 'revelation', chapter: 22, verse: 21 });
    expect(findReferences('John 3:16-18')[0]).toMatchObject({ book: 'john', chapter: 3, verse: 16, verseEnd: 18 });
  });
});

describe('orderBooks — current first, recent next, then the canon', () => {
  it('orders all 66 once, dropping stale or repeated history', () => {
    const order = orderBooks('psalms', ['john', 'nowhere', 'psalms', 'genesis', 'john']);
    expect(order.slice(0, 3)).toEqual(['psalms', 'john', 'genesis']);
    expect(order).toHaveLength(66);
    expect(new Set(order).size).toBe(66);
    expect(order.slice(3)).toEqual(CANON.map((b) => b.id).filter((id) => !['psalms', 'john', 'genesis'].includes(id)));
  });

  it('falls back to the canon with no current book', () => {
    expect(orderBooks(null, [])).toEqual(CANON.map((b) => b.id));
    expect(orderBooks('stale-book', [])).toEqual(CANON.map((b) => b.id));
  });

  it('reads recent books newest first and finished books from book_finish only', () => {
    const db = setup();
    sealDay(db, '2026-01-01', 'genesis', 1);
    sealDay(db, '2026-01-02', 'john', 1);
    sealDay(db, '2026-01-03', 'genesis', 2);
    expect(recentBooks(db)).toEqual(['genesis', 'john']);
    // Every chapter of Jude sealed, but no book_finish: not finished.
    sealDay(db, '2026-01-04', 'jude', 1);
    event(db, '2026-01-04', 'seal', 'jude', 1);
    expect(finishedBooks(db).has('jude')).toBe(false);
    event(db, '2026-01-04', 'book_finish', 'jude', 1);
    expect(finishedBooks(db).has('jude')).toBe(true);
  });
});

describe('resumeChapter — where a switch to a book starts (change-book S01)', () => {
  it('starts a never-read book at chapter 1', () => {
    const db = setup();
    event(db, '2026-01-01', 'seal', 'james', 2);
    expect(resumeChapter(db, '1peter')).toBe(1);
  });

  it('resumes after the last sealed chapter', () => {
    const db = setup();
    event(db, '2026-01-01', 'seal', 'james', 1);
    event(db, '2026-01-02', 'seal', 'james', 2);
    expect(resumeChapter(db, 'james')).toBe(3);
  });

  it('stays on the last chapter when it was sealed with no finish', () => {
    const db = setup();
    const last = bundledChapterCount('james');
    event(db, '2026-01-01', 'seal', 'james', last);
    expect(resumeChapter(db, 'james')).toBe(last);
  });

  it('starts a book finished after its last seal at chapter 1', () => {
    const db = setup();
    const last = bundledChapterCount('james');
    event(db, '2026-01-01', 'seal', 'james', last);
    event(db, '2026-01-01', 'book_finish', 'james', last);
    expect(resumeChapter(db, 'james')).toBe(1);
  });

  it('resumes a book read again after a finish from its newest seal', () => {
    const db = setup();
    const last = bundledChapterCount('james');
    event(db, '2026-01-01', 'seal', 'james', last);
    event(db, '2026-01-01', 'book_finish', 'james', last);
    event(db, '2026-02-01', 'seal', 'james', 1);
    expect(resumeChapter(db, 'james')).toBe(2);
  });
});

describe('intents — the saved anchor goes to Read, everything else browses', () => {
  it('resumes only the chapter the reader is on', () => {
    const place = { book: 'psalms', chapter: 23 };
    expect(chapterIntent({ book: 'psalms', chapter: 23 }, place)).toEqual({ kind: 'resume' });
    expect(chapterIntent({ book: 'psalms', chapter: 24 }, place)).toEqual({ kind: 'browse', book: 'psalms', chapter: 24, verse: null });
    expect(chapterIntent({ book: 'john', chapter: 23 }, null)).toEqual({ kind: 'browse', book: 'john', chapter: 23, verse: null });
  });

  it('encodes history and browse pages apart, and rejects stale or bad frames', () => {
    const browse = { mode: 'browse', book: 'john', chapter: 3, verse: 16 } as const;
    const history = { mode: 'history', localDate: '2026-01-02' } as const;
    expect(parseChapterFrame(chapterFrameId(browse))).toEqual(browse);
    expect(parseChapterFrame(chapterFrameId(history))).toEqual(history);
    expect(parseChapterFrame(chapterFrameId({ mode: 'browse', book: 'john', chapter: 3, verse: null }))).toEqual({
      mode: 'browse',
      book: 'john',
      chapter: 3,
      verse: null,
    });
    for (const bad of ['browse:nowhere:1', 'browse:john:0', 'browse:john:22', 'history:yesterday', 'seal:john:3', '']) {
      expect(parseChapterFrame(bad), bad).toBeNull();
    }
  });

  it('a history page resolves its sealed day, and a stale one resolves to nothing', () => {
    const db = setup();
    sealDay(db, '2026-01-02', 'john', 3);
    expect(historyEntry(db, '2026-01-02')).toMatchObject({ local_date: '2026-01-02', book: 'john', chapter: 3 });
    expect(historyEntry(db, '2026-01-09')).toBeNull();
  });

  it('the next chapter runs on into the next book and stops after Revelation', () => {
    expect(nextChapter('john', 3)).toEqual({ book: 'john', chapter: 4 });
    expect(nextChapter('malachi', 4)).toEqual({ book: 'matthew', chapter: 1 });
    expect(nextChapter('revelation', 22)).toBeNull();
  });
});

describe('findEntries — the reader\'s own notes and bookmarks, locally', () => {
  it('matches words and references, and nothing for no match', () => {
    const db = setup();
    savePassageNote(db, { id: null, ref: { book: 'john', chapter: 3, verseStart: 16, verseEnd: 16 }, text: 'Loved the world' });
    saveBookmark(db, { book: 'psalms', chapter: 23, verseStart: 1, verseEnd: 2 });
    expect(findEntries(db, 'loved').map((e) => e.kind)).toEqual(['note']);
    expect(findEntries(db, 'Psalm 23').map((e) => e.kind)).toEqual(['bookmark']);
    expect(findEntries(db, 'john').map((e) => e.book)).toEqual(['john']);
    expect(findEntries(db, 'nothing like it')).toEqual([]);
    expect(findEntries(db, '')).toEqual([]);
  });
});

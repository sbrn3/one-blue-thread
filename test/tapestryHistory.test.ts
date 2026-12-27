import { beforeEach, describe, expect, it } from 'vitest';
import type { SqlDb } from '../src/log/db';
import { Log, meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { readWeaveEvents, type WeaveEvent } from '../src/log/tapestry';
import { setSessionClock, setSittingLength, useSession } from '../src/state/session';
import {
  journalSnapshot,
  loadJournal,
  panelsOf,
  project,
  RANGE_UNAVAILABLE,
  sealTime,
  type Canon,
} from '../src/tapestry/history';
import { BundledProvider, bundledChapterCount, bundledVerseIds } from '../src/text';
import type { BundledBible } from '../src/text/provider';
import { openTestDb } from './util/testDb';

// tapestry-art S01 — the journal remembers: real migrated SQLite, the real
// log writer with an injected clock, the real bundled WEB ids. Synthetic history only.

// eslint-disable-next-line @typescript-eslint/no-require-imports
const WEB = require('../assets/bible/web.json') as BundledBible;
const canon: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };

const dayAt = (date: string) => Date.parse(`${date}T12:00:00Z`);

function setup() {
  const db = openTestDb();
  migrate(db);
  let now = dayAt('2026-07-01');
  const clock = () => now;
  const log = new Log({ db, buildSha: 'test-sha', now: clock });
  setSessionClock(clock);
  const on = (date: string) => {
    now = dayAt(date);
  };
  /** A seal as the session writes it, on `date`. */
  const seal = (date: string, chapter: number, first: number | null, last: number | null, extra: { verses_count?: number } = {}) => {
    on(date);
    log.write({ type: 'seal', book: 'james', chapter, sitting: 0, verse_first: first, verse_last: last, ...extra });
  };
  return { db, log, on, seal };
}

/** Rows of every table the app writes, to prove a projection writes nothing. */
function snapshotTables(db: SqlDb): string {
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
  return JSON.stringify(tables.map(({ name }) => [name, db.all(`SELECT * FROM "${name}"`)]));
}

beforeEach(() => {
  useSession.setState({
    status: 'loading',
    error: null,
    book: 'genesis',
    chapter: 1,
    sittingIndex: 0,
    sittings: [],
    portionChapters: [],
    sealedToday: false,
    attribution: null,
    daysInBook: 1,
    justFinishedBook: null,
    nextBookNeeded: false,
    day: null,
    sealing: false,
    readingId: '',
    pendingReading: null,
  });
});

describe('bundledVerseIds — the canonical ids, sparse where the WEB is', () => {
  it('lists the real ids in order, and nothing for a chapter that does not exist', () => {
    expect(bundledVerseIds('james', 1)).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
    expect(bundledVerseIds('james', 6)).toEqual([]);
    expect(bundledVerseIds('nobook', 1)).toEqual([]);
    expect(bundledVerseIds('james', 0)).toEqual([]);
    // Luke 17 has no verse 36 in the WEB: a count of 37 would invent one.
    const luke17 = bundledVerseIds('luke', 17);
    expect(luke17).not.toContain(36);
    expect(luke17).toHaveLength(36);
  });

  it('panels hold at most 20 chapters', () => {
    expect(panelsOf(bundledChapterCount('james'))).toEqual([{ index: 0, firstChapter: 1, lastChapter: 5 }]);
    const psalms = panelsOf(bundledChapterCount('psalms'));
    expect(psalms).toHaveLength(8);
    expect(psalms.every((p) => p.lastChapter - p.firstChapter + 1 <= 20)).toBe(true);
    expect(psalms[7]).toEqual({ index: 7, firstChapter: 141, lastChapter: 150 });
  });
});

describe('readWeaveEvents — a narrow read of the seal facts', () => {
  it('returns only seals, oldest first, with just the weave columns', () => {
    const { db, log, seal } = setup();
    seal('2026-07-01', 1, 1, 12);
    log.write({ type: 'reading_start', book: 'james', chapter: 1 });
    seal('2026-07-02', 1, 13, 27);
    const rows = readWeaveEvents(db);
    expect(rows.map((r) => [r.local_date, r.verse_first, r.verse_last])).toEqual([
      ['2026-07-01', 1, 12],
      ['2026-07-02', 13, 27],
    ]);
    expect(Object.keys(rows[0]).sort()).toEqual(
      ['book', 'chapter', 'id', 'local_date', 'sitting', 'ts', 'tz_offset', 'verse_first', 'verse_last'].sort(),
    );
  });
});

describe('project — coverage from the seals actually made', () => {
  it('a partial seal covers only its range; two disjoint parts complete the chapter', () => {
    const { db, seal } = setup();
    seal('2026-07-01', 1, 1, 12);
    let james = project(readWeaveEvents(db), canon).books.get('james')!;
    expect(james.chapters.get(1)).toMatchObject({ verseTotal: 27, complete: false });
    expect(james.chapters.get(1)!.covered).toHaveLength(12);
    expect(james.chaptersComplete).toBe(0);

    seal('2026-07-02', 1, 13, 27);
    james = project(readWeaveEvents(db), canon).books.get('james')!;
    expect(james.chapters.get(1)!.complete).toBe(true);
    expect(james.chaptersComplete).toBe(1);
    expect(james.chapterTotal).toBe(5);
    expect(james.contributions.map((c) => c.fresh.length)).toEqual([12, 15]);
  });

  it('overlap counts once: a reread is repeated coverage, never new progress', () => {
    const { db, seal } = setup();
    seal('2026-07-01', 1, 1, 15);
    seal('2026-07-02', 1, 10, 27);
    seal('2026-07-03', 1, 1, 27);
    const james = project(readWeaveEvents(db), canon).books.get('james')!;
    const [a, b, c] = james.contributions;
    expect(a.fresh).toHaveLength(15);
    expect(b.fresh).toEqual(Array.from({ length: 12 }, (_, i) => 16 + i));
    expect(b.repeated).toEqual([10, 11, 12, 13, 14, 15]);
    expect(c.fresh).toEqual([]);
    expect(c.repeated).toHaveLength(27);
    expect(james.chapters.get(1)!.covered).toHaveLength(27);
    expect(james.chaptersComplete).toBe(1);
  });

  it('an unknown range is an undyed edge mark; verses_count never infers a finish', () => {
    const { db, seal } = setup();
    seal('2026-07-01', 1, null, null, { verses_count: 27 });
    seal('2026-07-02', 1, 20, 3); // reversed: not trusted
    const james = project(readWeaveEvents(db), canon).books.get('james')!;
    expect(james.contributions.map((c) => [c.kind, c.label])).toEqual([
      ['unavailable', RANGE_UNAVAILABLE],
      ['unavailable', RANGE_UNAVAILABLE],
    ]);
    expect(james.chapters.get(1)!.covered).toEqual([]);
    expect(james.chaptersComplete).toBe(0);
  });

  it('clamps to existing ids, and discards malformed references', () => {
    const { db, log, seal, on } = setup();
    seal('2026-07-01', 1, 20, 40); // past the chapter's end
    seal('2026-07-02', 2, 40, 50); // entirely outside James 2 → unavailable
    seal('2026-07-03', 9, 1, 5); // no James 9
    on('2026-07-04');
    log.write({ type: 'seal', book: null, chapter: 1, verse_first: 1, verse_last: 5 });
    log.write({ type: 'seal', book: 'nobook', chapter: 1, verse_first: 1, verse_last: 5 });
    log.write({ type: 'seal', book: 'luke', chapter: 17, verse_first: 30, verse_last: 37 });
    const h = project(readWeaveEvents(db), canon);
    expect(h.discarded).toBe(3);
    expect(h.books.get('james')!.chapters.get(1)!.covered).toEqual([20, 21, 22, 23, 24, 25, 26, 27]);
    expect(h.books.get('james')!.chapters.get(2)!.contributions[0].kind).toBe('unavailable');
    expect(h.books.get('luke')!.chapters.get(17)!.covered).toEqual([30, 31, 32, 33, 34, 35, 37]);
  });

  it('a later chapter never finishes an earlier one', () => {
    const { db, seal } = setup();
    seal('2026-07-01', 1, 1, 12);
    seal('2026-07-02', 2, 1, 26);
    const james = project(readWeaveEvents(db), canon).books.get('james')!;
    expect(james.chapters.get(1)!.complete).toBe(false);
    expect(james.chapters.get(2)!.complete).toBe(true);
    expect(james.chaptersComplete).toBe(1);
  });

  it('out-of-order input projects the same as id order: the same history makes the same cloth', () => {
    const { db, seal } = setup();
    seal('2026-07-01', 1, 1, 15);
    seal('2026-07-02', 1, 10, 27);
    seal('2026-07-03', 2, 1, 10);
    const events = readWeaveEvents(db);
    const ordered = project(events, canon);
    const shuffled = project([events[2], events[0], events[1]], canon);
    expect(shuffled.contributions).toEqual(ordered.contributions);
    expect([...shuffled.books.get('james')!.chapters.entries()]).toEqual([...ordered.books.get('james')!.chapters.entries()]);
  });
});

describe('the journal snapshot (Requirement 1, 4, 12, 13)', () => {
  it('counts the sealed book across both parts and a restart, after finishing with another book queued', async () => {
    const { db, log, on, seal } = setup();
    const text = new BundledProvider(WEB);
    // James 1 in two parts: 1–12 sealed in an earlier sitting, the place kept at 13.
    seal('2026-07-01', 1, 1, 12);
    meta.set(db, 'current_book', 'james');
    meta.set(db, 'current_chapter', '1');
    meta.set(db, 'current_sitting', '1');
    meta.set(db, 'current_verse', '13');
    meta.set(db, 'book_started_local_date', '2026-07-01');
    meta.set(db, 'next_book', 'philemon');
    expect(loadJournal(db, { day: '2026-07-01', book: 'james', chapter: 1 }, canon)).toMatchObject({
      status: 'ready',
      summary: { chaptersWoven: 0, chapterTotal: 5, versesWoven: 12, verseTotal: 27 },
    });

    // The rest of the chapter through the real session.
    setSittingLength(db, 'whole');
    on('2026-07-02');
    await useSession.getState().load(db, log, text, '2026-07-02');
    expect(useSession.getState().chapter).toBe(1);
    expect(useSession.getState().sittings[useSession.getState().sittingIndex]?.[0]?.verse).toBe(13);
    expect((await useSession.getState().seal(db, log, text, '2026-07-02')).ok).toBe(true);
    // Restart: a fresh load of the sealed day keeps the sealed reading.
    await useSession.getState().load(db, log, text, '2026-07-02');
    const s2 = useSession.getState();
    expect(loadJournal(db, { day: '2026-07-02', book: s2.book, chapter: s2.chapter }, canon)).toMatchObject({
      status: 'ready',
      summary: { book: 'james', chapter: 1, chaptersWoven: 1, versesWoven: 27, verseTotal: 27 },
    });

    // Chapters 2–4 as earlier whole-chapter seals, then James 5 through the session.
    seal('2026-07-03', 2, 1, 26);
    seal('2026-07-04', 3, 1, 18);
    seal('2026-07-05', 4, 1, 17);
    meta.set(db, 'current_chapter', '5');
    meta.set(db, 'current_sitting', '0');
    meta.set(db, 'current_verse', '');
    setSittingLength(db, 'whole');
    on('2026-07-06');
    await useSession.getState().load(db, log, text, '2026-07-06');
    expect(useSession.getState().chapter).toBe(5);
    expect((await useSession.getState().seal(db, log, text, '2026-07-06')).ok).toBe(true);
    // end-of-book S01: the finish waits for a choice; the cursor stays on the finished book.
    expect(meta.get(db, 'current_book')).toBe('james');
    expect(meta.get(db, 'awaiting_next_book')).toBe('james');

    // Restart on the same day: the journal is the finished book, not the queued one.
    useSession.setState({ status: 'loading', book: 'genesis', chapter: 1, day: null, sealedToday: false });
    await useSession.getState().load(db, log, text, '2026-07-06');
    const s6 = useSession.getState();
    expect([s6.book, s6.chapter]).toEqual(['james', 5]);
    // S06: each thread keeps its own seal's light, from that seal's stored ts and offset.
    const seals = readWeaveEvents(db);
    const lightOf = (chapter: number, v: number) => {
      const first = seals.find((e) => e.chapter === chapter && e.verse_first! <= v && v <= e.verse_last!)!;
      return sealTime(first.ts, first.tz_offset)!.light;
    };
    const last = seals[seals.length - 1];
    expect(loadJournal(db, { day: '2026-07-06', book: s6.book, chapter: s6.chapter }, canon)).toEqual({
      status: 'ready',
      summary: {
        book: 'james',
        chapter: 5,
        sealedRange: { first: 1, last: 20 },
        chaptersWoven: 5,
        chapterTotal: 5,
        versesWoven: 20,
        verseTotal: 20,
        sealedAt: sealTime(last.ts, last.tz_offset),
      },
      // S02: the cloth's coverage, every chapter whole, through this seal.
      weave: {
        book: 'james',
        chapterTotal: 5,
        chapters: [27, 26, 18, 17, 20].map((n, i) => {
          const ids = Array.from({ length: n }, (_, v) => v + 1);
          return { chapter: i + 1, verseIds: ids, covered: ids, light: ids.map((v) => lightOf(i + 1, v)) };
        }),
      },
    });
  });

  it('counts only seals up to the day’s own seal', () => {
    const { db, seal } = setup();
    seal('2026-07-01', 1, 1, 27);
    seal('2026-07-02', 2, 1, 26);
    expect(loadJournal(db, { day: '2026-07-01', book: 'james', chapter: 1 }, canon)).toMatchObject({
      status: 'ready',
      summary: { chaptersWoven: 1 },
    });
  });

  it('an empty or mismatched log shows nothing and never rewinds the seal', () => {
    const { db, seal } = setup();
    expect(loadJournal(db, { day: '2026-07-01', book: 'james', chapter: 1 }, canon)).toEqual({ status: 'missing' });
    seal('2026-07-01', 1, 1, 12);
    expect(loadJournal(db, { day: '2026-07-01', book: 'james', chapter: 2 }, canon)).toEqual({ status: 'missing' });
    expect(loadJournal(db, { day: '2026-07-02', book: 'james', chapter: 1 }, canon)).toEqual({ status: 'missing' });
    expect(db.all("SELECT * FROM events WHERE type = 'seal'")).toHaveLength(1);
  });

  it('an interrupted read reports an error, and a retry on the same day reloads the facts', () => {
    const { db, seal } = setup();
    seal('2026-07-01', 1, 1, 12);
    let fail = true;
    const flaky: SqlDb = {
      ...db,
      all: <T,>(sql: string, params?: (string | number | null)[]) => {
        if (fail) throw new Error('database is locked');
        return db.all<T>(sql, params);
      },
    };
    const target = { day: '2026-07-01', book: 'james', chapter: 1 };
    expect(loadJournal(flaky, target, canon)).toEqual({ status: 'error', message: 'database is locked' });
    fail = false;
    expect(loadJournal(flaky, target, canon)).toMatchObject({ status: 'ready', summary: { versesWoven: 12 } });
  });

  it('projection writes nothing', () => {
    const { db, seal } = setup();
    seal('2026-07-01', 1, 1, 12);
    seal('2026-07-02', 1, null, null);
    const before = snapshotTables(db);
    const writes: string[] = [];
    const guarded: SqlDb = {
      ...db,
      run: (sql) => {
        writes.push(sql);
      },
      tx: () => {
        writes.push('tx');
      },
    };
    loadJournal(guarded, { day: '2026-07-02', book: 'james', chapter: 1 }, canon);
    project(readWeaveEvents(guarded), canon);
    journalSnapshot(readWeaveEvents(guarded), { day: '2026-07-01', book: 'james', chapter: 1 }, canon);
    expect(writes).toEqual([]);
    expect(snapshotTables(db)).toBe(before);
  });
});

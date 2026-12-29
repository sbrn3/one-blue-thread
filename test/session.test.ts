import { beforeEach, describe, expect, it } from 'vitest';
import { Log, meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import {
  AWAITING_NEXT_BOOK_KEY,
  makeReading,
  PENDING_READING_KEY,
  previewReadingChange,
  readingLoggable,
  setSessionClock,
  setSittingLength,
  useSession,
} from '../src/state/session';
import type { TextProvider, Verse } from '../src/text/provider';
import { openTestDb } from './util/testDb';

// A tiny fake canon: every book has exactly 2 chapters of 1 short
// verse each, so book_finish is reachable in two seals.
function fakeText(): TextProvider {
  return {
    async getChapter(book: string, ch: number): Promise<Verse[]> {
      return [{ book, chapter: ch, verse: 1, text: `${book} ${ch}:1` }];
    },
    attribution: () => null,
  };
}

function setup(now: () => number = () => Date.parse('2026-07-14T12:00:00Z')) {
  const db = openTestDb();
  migrate(db);
  const log = new Log({ db, buildSha: 'test-sha', now });
  setSessionClock(now); // the session reads the same clock the log stamps with
  const text = fakeText();
  return { db, log, text };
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

describe('session store — book selection (§05 onboarding-set, defensive fallback)', () => {
  it('load() defaults to Genesis and logs book_start only when onboarding never set a book', async () => {
    const { db, log, text } = setup();
    await useSession.getState().load(db, log, text, '2026-07-14');

    expect(useSession.getState().book).toBe('genesis');
    const starts = db.all("SELECT * FROM events WHERE type = 'book_start'");
    expect(starts).toHaveLength(1);
  });

  it('load() picks up onboarding-set current_book without defaulting', async () => {
    const { db, log, text } = setup();
    meta.set(db, 'current_book', 'philippians');
    meta.set(db, 'current_chapter', '1');
    meta.set(db, 'current_sitting', '0');
    meta.set(db, 'book_started_local_date', '2026-07-14');

    await useSession.getState().load(db, log, text, '2026-07-14');

    expect(useSession.getState().book).toBe('philippians');
    expect(db.all("SELECT * FROM events WHERE type = 'book_start'")).toHaveLength(0); // onboarding already logged it
  });
});

describe('session store — verse-normalized dose (§07, Phase 1)', () => {
  it('seal() logs the sitting\'s verse count, and deriveDayRow carries it onto the days row', async () => {
    const { db, log, text } = setup(); // fakeText's chapters are 1 verse each
    meta.set(db, 'current_book', 'genesis');
    meta.set(db, 'current_chapter', '1');
    meta.set(db, 'current_sitting', '0');
    meta.set(db, 'book_started_local_date', '2026-07-14');

    await useSession.getState().load(db, log, text, '2026-07-14');
    await useSession.getState().seal(db, log, text, '2026-07-14');

    const day = db.get<{ verses_read: number; target_verses: number | null }>(
      "SELECT verses_read, target_verses FROM days WHERE local_date = '2026-07-14'",
    );
    expect(day?.verses_read).toBe(1); // fakeText's chapters are exactly 1 verse
    expect(day?.target_verses).toBeNull(); // seed mode — todaysTarget() is null until Phase 2/4
  });
});

describe('session store — verse range read (recall-cloze-ladder)', () => {
  const verses = (chapter: number, from: number, to: number): Verse[] =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ book: 'genesis', chapter, verse: from + i, text: 'x' }));

  async function sealWith(sitting: Verse[]) {
    const { db, log, text } = setup();
    useSession.setState({ status: 'ready', day: '2026-07-14', book: 'genesis', chapter: 1, sittingIndex: 0, sittings: [sitting], portionChapters: [1] });
    log.write({ type: 'reading_start', book: 'genesis', chapter: 1 });
    await useSession.getState().seal(db, log, text, '2026-07-14');
    return db.get<{ first_verse: number | null; last_verse: number | null }>("SELECT first_verse, last_verse FROM days WHERE local_date = '2026-07-14'");
  }

  it('records the verses actually read in a later sitting', async () => {
    expect(await sealWith(verses(1, 18, 36))).toEqual({ first_verse: 18, last_verse: 36 });
  });

  it('records 1..n for a first sitting', async () => {
    expect(await sealWith(verses(1, 1, 17))).toEqual({ first_verse: 1, last_verse: 17 });
  });

  it('a multi-chapter portion records only the session chapter span', async () => {
    expect(await sealWith([...verses(1, 30, 31), ...verses(2, 1, 5)])).toEqual({ first_verse: 30, last_verse: 31 });
  });
});

// A rejecting/deferred TextProvider fake, for the failure and race paths
// below — `loadPortion` only ever awaits `getChapter`.
function rejectingText(message: string): TextProvider {
  return {
    async getChapter(): Promise<Verse[]> {
      throw new Error(message);
    },
    attribution: () => null,
  };
}

function deferredText() {
  const pending: Array<{ resolve: (v: Verse[]) => void; reject: (e: Error) => void }> = [];
  return {
    provider: {
      async getChapter(): Promise<Verse[]> {
        return new Promise<Verse[]>((resolve, reject) => pending.push({ resolve, reject }));
      },
      attribution: () => null,
    } as TextProvider,
    settle(index: number, verses: Verse[]) {
      pending[index].resolve(verses);
    },
  };
}

describe('session store — loading failure and retry (blank-page fix)', () => {
  it('a rejected load() reports status=error with a bounded message and drifts no meta/event', async () => {
    const { db, log } = setup();
    const failing = rejectingText('network unreachable');

    await useSession.getState().load(db, log, failing, '2026-07-14');

    expect(useSession.getState().status).toBe('error');
    expect(useSession.getState().error).toBe('network unreachable');
    // The onboarding-bypassed backstop must not commit until a load succeeds.
    expect(meta.get(db, 'current_book')).toBeNull();
    expect(db.all("SELECT * FROM events WHERE type = 'book_start'")).toHaveLength(0);
  });

  it('retrying with a working provider recovers to status=ready', async () => {
    const { db, log, text } = setup();
    await useSession.getState().load(db, log, rejectingText('boom'), '2026-07-14');
    expect(useSession.getState().status).toBe('error');

    await useSession.getState().load(db, log, text, '2026-07-14');

    expect(useSession.getState().status).toBe('ready');
    expect(useSession.getState().error).toBeNull();
    expect(useSession.getState().book).toBe('genesis');
  });

  it('an overlapping retry wins even if the stale first load settles later', async () => {
    const { db, log } = setup();
    const d = deferredText();

    const first = useSession.getState().load(db, log, d.provider, '2026-07-14'); // generation 1
    const second = useSession.getState().load(db, log, d.provider, '2026-07-14'); // generation 2, supersedes

    // Resolve the newer (second) call first, then the stale first call —
    // the stale one must not overwrite the newer result when it finally settles.
    d.settle(1, [{ book: 'genesis', chapter: 1, verse: 1, text: 'FRESH' }]);
    await second;
    expect(useSession.getState().status).toBe('ready');

    d.settle(0, [{ book: 'genesis', chapter: 1, verse: 1, text: 'STALE' }]);
    await first;

    expect(useSession.getState().status).toBe('ready');
    expect(useSession.getState().sittings[0]?.[0]?.text).toBe('FRESH');
  });
});

// ── interface-audit S14 — finishing a reading reliably ─────────────────────

const NOON_14 = Date.parse('2026-07-14T12:00:00Z');
const NOON_15 = Date.parse('2026-07-15T12:00:00Z');

/** A clock the test can move, for the 4 AM race and the next logical day. */
function clocked() {
  const clock = { now: NOON_14 };
  return { clock, ...setup(() => clock.now) };
}

function place(db: ReturnType<typeof setup>['db'], book: string, chapter = 1, sitting = 0, started = '2026-07-14') {
  meta.set(db, 'current_book', book);
  meta.set(db, 'current_chapter', String(chapter));
  meta.set(db, 'current_sitting', String(sitting));
  meta.set(db, 'book_started_local_date', started);
}

function cursorOf(db: ReturnType<typeof setup>['db']) {
  return [meta.get(db, 'current_book'), meta.get(db, 'current_chapter'), meta.get(db, 'current_sitting')];
}

function count(db: ReturnType<typeof setup>['db'], type: string): number {
  return db.all('SELECT id FROM events WHERE type = ?', [type]).length;
}

function sealedRows(db: ReturnType<typeof setup>['db']): number {
  return db.all('SELECT local_date FROM days WHERE sealed = 1').length;
}

/** Every chapter has `n` verses. */
function versesText(n: number): TextProvider {
  return {
    async getChapter(book: string, ch: number): Promise<Verse[]> {
      return Array.from({ length: n }, (_, i) => ({ book, chapter: ch, verse: i + 1, text: `${book} ${ch}:${i + 1}` }));
    },
    attribution: () => null,
  };
}

describe('seal — one committed seal per day (S14)', () => {
  it('a duplicate tap seals once and advances the cursor once', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');

    const results = await Promise.all([
      useSession.getState().seal(db, log, text, '2026-07-14'),
      useSession.getState().seal(db, log, text, '2026-07-14'),
    ]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const refused = results.find((r) => !r.ok) as { ok: false; reason: string } | undefined;
    expect(['busy', 'already-sealed']).toContain(refused?.reason);
    expect(count(db, 'seal')).toBe(1);
    expect(cursorOf(db)).toEqual(['genesis', '2', '0']);
  });

  it('a relaunch on the sealed day cannot seal again', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    await useSession.getState().seal(db, log, text, '2026-07-14');
    await useSession.getState().load(db, log, text, '2026-07-14');

    const again = await useSession.getState().seal(db, log, text, '2026-07-14');

    expect(again).toMatchObject({ ok: false, reason: 'already-sealed' });
    expect(count(db, 'seal')).toBe(1);
    expect(cursorOf(db)).toEqual(['genesis', '2', '0']);
  });

  it('refuses when the log already holds a seal for today that the store missed', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    log.write({ type: 'seal', book: 'genesis', chapter: 1, sitting: 0 });

    const result = await useSession.getState().seal(db, log, text, '2026-07-14');

    expect(result).toMatchObject({ ok: false, reason: 'already-sealed' });
    expect(count(db, 'seal')).toBe(1);
    expect(cursorOf(db)).toEqual(['genesis', '1', '0']);
    expect(useSession.getState().sealedToday).toBe(true);
  });

  it('refuses a reading other than the one on screen, and a day it was not loaded for', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');

    expect(await useSession.getState().seal(db, log, text, '2026-07-14', { readingId: 'genesis:7:0' })).toMatchObject({
      ok: false,
      reason: 'stale-reading',
    });
    expect(await useSession.getState().seal(db, log, text, '2026-07-15')).toMatchObject({ ok: false, reason: 'stale-day' });
    expect(count(db, 'seal')).toBe(0);
    expect(cursorOf(db)).toEqual(['genesis', '1', '0']);

    const ok = await useSession.getState().seal(db, log, text, '2026-07-14', { readingId: useSession.getState().readingId });
    expect(ok.ok).toBe(true);
  });

  it('the 4 AM race: a seal the clock would stamp on the next day rolls back whole', async () => {
    const { clock, db, log, text } = clocked();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    clock.now = NOON_15; // the logical day turned while the hold ran

    const result = await useSession.getState().seal(db, log, text, '2026-07-14');

    expect(result).toMatchObject({ ok: false, reason: 'day-changed' });
    expect(count(db, 'seal')).toBe(0);
    expect(sealedRows(db)).toBe(0);
    expect(cursorOf(db)).toEqual(['genesis', '1', '0']);
    expect(useSession.getState()).toMatchObject({ sealedToday: false, sealing: false });
  });

  it('a failed write rolls back the seal, the day row and the cursor together, and unlocks a retry', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    const failing = {
      ...db,
      run(sql: string, params?: Parameters<typeof db.run>[1]) {
        if (/INTO meta/.test(sql) && params?.[0] === 'current_chapter') throw new Error('disk I/O error');
        db.run(sql, params);
      },
    };

    const result = await useSession.getState().seal(failing, log, text, '2026-07-14');

    expect(result).toMatchObject({ ok: false, reason: 'failed' });
    expect(count(db, 'seal')).toBe(0);
    expect(sealedRows(db)).toBe(0);
    expect(cursorOf(db)).toEqual(['genesis', '1', '0']);
    expect(useSession.getState()).toMatchObject({ sealedToday: false, sealing: false });

    const retry = await useSession.getState().seal(db, log, text, '2026-07-14');
    expect(retry.ok).toBe(true);
    expect(count(db, 'seal')).toBe(1);
    expect(sealedRows(db)).toBe(1);
    expect(cursorOf(db)).toEqual(['genesis', '2', '0']);
  });

  it('a book finish commits the seal, book_finish and the waiting choice at once; no book starts (end-of-book S01)', async () => {
    const { db, log, text } = setup();
    place(db, 'philemon');
    meta.set(db, 'next_book', 'james');
    await useSession.getState().load(db, log, text, '2026-07-14');

    const result = await useSession.getState().seal(db, log, text, '2026-07-14');

    expect(result).toEqual({ ok: true, finishedBook: 'philemon' });
    expect(count(db, 'book_finish')).toBe(1);
    expect(count(db, 'book_start')).toBe(0);
    expect(meta.get(db, AWAITING_NEXT_BOOK_KEY)).toBe('philemon');
    expect(cursorOf(db)).toEqual(['philemon', '1', '0']);
    expect(meta.get(db, 'next_book')).toBe('james'); // the leftover queue is a pick, never consumed by the app
  });

  // tapestry-art S14 item 2e: Flow disarms the verse offer on a change of
  // [today, session.readingId]. A book-ending seal starts the next book in the
  // log and cursor, but the reading on screen (and so its id) must not move,
  // or the offer armed by that very seal would be disarmed before it opens.
  it('a book-ending seal keeps the sealed reading and its id on screen, then and after a relaunch', async () => {
    const { db, log, text } = setup();
    place(db, 'philemon');
    meta.set(db, 'next_book', 'james');
    await useSession.getState().load(db, log, text, '2026-07-14');
    const before = useSession.getState();
    const sealedId = before.readingId;
    expect(sealedId).not.toBe('');

    const result = await useSession.getState().seal(db, log, text, '2026-07-14', { readingId: sealedId });

    expect(result).toEqual({ ok: true, finishedBook: 'philemon' });
    expect(useSession.getState()).toMatchObject({ book: 'philemon', chapter: before.chapter, readingId: sealedId, justFinishedBook: 'philemon' });
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(useSession.getState()).toMatchObject({ book: 'philemon', readingId: sealedId, sealedToday: true, justFinishedBook: 'philemon' });
  });

  // deep-bugs S03 (#148): no intermediate sealing:true transition before commit.
  it('seal() emits exactly one state transition on commit, none on thrown db.tx, and refuses re-entrancy', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');

    const transitions: Array<{ sealing: boolean; sealedToday: boolean }> = [];
    const unsubscribe = useSession.subscribe((state) => {
      transitions.push({ sealing: state.sealing, sealedToday: state.sealedToday });
    });

    try {
      // Thrown db.tx emits zero transitions and keeps sealing: false.
      const failingDb = {
        ...db,
        tx(_fn: () => void): void {
          throw new Error('tx boom');
        },
      };
      expect(await useSession.getState().seal(failingDb, log, text, '2026-07-14')).toMatchObject({ ok: false, reason: 'failed' });
      expect(transitions).toHaveLength(0);
      expect(useSession.getState().sealing).toBe(false);

      // Refuses when sealing: true is already set.
      useSession.setState({ sealing: true });
      transitions.length = 0;
      expect(await useSession.getState().seal(db, log, text, '2026-07-14')).toMatchObject({ ok: false, reason: 'busy' });
      expect(transitions).toHaveLength(0);
      useSession.setState({ sealing: false });
      transitions.length = 0;

      // Refuses synchronous re-entrancy inside db.tx (hits sealInFlight), while committing once.
      let reentrantPromise: Promise<Awaited<ReturnType<ReturnType<typeof useSession.getState>['seal']>>> | null = null;
      let previewReentrant: ReturnType<typeof previewReadingChange> | null = null;
      const reentrantDb = {
        ...db,
        tx(fn: () => void): void {
          db.tx(() => {
            if (reentrantPromise === null) {
              previewReentrant = previewReadingChange({ book: 'mark', chapter: 1 });
              reentrantPromise = useSession.getState().seal(db, log, text, '2026-07-14');
            }
            fn();
          });
        },
      };

      const committed = await useSession.getState().seal(reentrantDb, log, text, '2026-07-14');
      expect(committed).toEqual({ ok: true, finishedBook: null });
      expect(previewReentrant).toMatchObject({ ok: false, message: expect.stringMatching(/being saved/) });
      expect(await reentrantPromise).toMatchObject({ ok: false, reason: 'busy' });
      expect(transitions).toEqual([{ sealing: false, sealedToday: true }]);
      expect(count(db, 'seal')).toBe(1);
    } finally {
      unsubscribe();
    }
  });
});

describe('seal — the sealed reading stays until the next logical day (S14)', () => {
  it('a relaunch on the sealed day shows the sealed chapter; the next day moves on', async () => {
    const { clock, db, log, text } = clocked();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    const sealedId = useSession.getState().readingId;
    await useSession.getState().seal(db, log, text, '2026-07-14');

    await useSession.getState().load(db, log, text, '2026-07-14'); // relaunch
    expect(useSession.getState()).toMatchObject({ book: 'genesis', chapter: 1, sittingIndex: 0, sealedToday: true, readingId: sealedId });
    expect(cursorOf(db)).toEqual(['genesis', '2', '0']); // the next cursor is kept, not lost

    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState()).toMatchObject({ book: 'genesis', chapter: 2, sealedToday: false });
  });

  it('a split chapter keeps its sealed sitting on relaunch and opens the next sitting the next day', async () => {
    const { clock, db, log } = clocked();
    const text = versesText(70); // over 1.5 × 40 splits into two sittings in seed mode
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(useSession.getState().sittings).toHaveLength(2);
    await useSession.getState().seal(db, log, text, '2026-07-14');
    expect(cursorOf(db)).toEqual(['genesis', '1', '1']);

    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(useSession.getState()).toMatchObject({ chapter: 1, sittingIndex: 0, sealedToday: true });

    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState()).toMatchObject({ chapter: 1, sittingIndex: 1, sealedToday: false });
    await useSession.getState().seal(db, log, text, '2026-07-15');
    expect(cursorOf(db)).toEqual(['genesis', '2', '0']);
  });

  it('a short chapter is read alone, even with an old dose setting, and the next day opens the next chapter', async () => {
    const { clock, db, log, text } = clocked(); // one verse a chapter
    meta.set(db, 'dose', 'half_sitting'); // a retired 20-verse target: it no longer merges
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(useSession.getState().portionChapters).toEqual([1]);
    await useSession.getState().seal(db, log, text, '2026-07-14');
    expect(cursorOf(db)).toEqual(['genesis', '2', '0']);

    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState().chapter).toBe(2);
  });

  it('a relaunch on a book-finish day keeps the finished book and its finish', async () => {
    const { clock, db, log, text } = clocked();
    place(db, 'philemon');
    meta.set(db, 'next_book', 'james');
    await useSession.getState().load(db, log, text, '2026-07-14');
    await useSession.getState().seal(db, log, text, '2026-07-14');

    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(useSession.getState()).toMatchObject({ book: 'philemon', justFinishedBook: 'philemon', sealedToday: true });

    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState()).toMatchObject({ status: 'choosing', book: 'philemon', justFinishedBook: null, sealedToday: false });
  });

  it('shows the latest seal of the day when an older build logged two', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis', 4);
    log.write({ type: 'seal', book: 'genesis', chapter: 1, sitting: 0 });
    log.write({ type: 'seal', book: 'genesis', chapter: 3, sitting: 0 });
    log.rebuildDays('2026-07-14');

    await useSession.getState().load(db, log, text, '2026-07-14');

    expect(useSession.getState()).toMatchObject({ chapter: 3, sealedToday: true });
    expect(cursorOf(db)).toEqual(['genesis', '4', '0']);
  });

});

describe('Make this my reading (S14)', () => {
  it('is refused until today’s reading is loaded, and for the reading already on screen', async () => {
    expect(previewReadingChange({ book: 'mark', chapter: 4 }).ok).toBe(false);
    const { db, log, text } = setup();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(previewReadingChange({ book: 'genesis', chapter: 1 }).ok).toBe(false);
    expect(previewReadingChange({ book: 'mark', chapter: 99 }).ok).toBe(false);
  });

  it('before any reading_start, it replaces today once the chapter has loaded', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    const before = count(db, 'seal') + count(db, 'reading_start');

    const preview = previewReadingChange({ book: 'mark', chapter: 4 });
    expect(preview).toMatchObject({ ok: true, when: 'today' });
    const result = await makeReading({ book: 'mark', chapter: 4 }, preview.ok ? preview.token : '');

    expect(result).toEqual({ ok: true, when: 'today' });
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'mark', chapter: 4, sittingIndex: 0, sealedToday: false });
    expect(cursorOf(db)).toEqual(['mark', '4', '0']);
    expect(meta.get(db, 'book_started_local_date')).toBe('2026-07-14');
    expect(db.all("SELECT book, chapter FROM events WHERE type = 'book_start'")).toEqual([{ book: 'mark', chapter: 4 }]);
    expect(count(db, 'seal') + count(db, 'reading_start')).toBe(before); // history untouched
  });

  it('a chapter of the same book moves the cursor without starting the book again', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis', 1, 0, '2026-07-01');
    await useSession.getState().load(db, log, text, '2026-07-14');
    const preview = previewReadingChange({ book: 'genesis', chapter: 12 });
    await makeReading({ book: 'genesis', chapter: 12 }, preview.ok ? preview.token : '');
    expect(cursorOf(db)).toEqual(['genesis', '12', '0']);
    expect(meta.get(db, 'book_started_local_date')).toBe('2026-07-01');
    expect(count(db, 'book_start')).toBe(0);
  });

  it('once today’s reading has started, it is staged for the next day and today stays as it is', async () => {
    const { clock, db, log, text } = clocked();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    log.write({ type: 'reading_start', book: 'genesis', chapter: 1, sitting: 0 });

    const preview = previewReadingChange({ book: 'mark', chapter: 4 });
    expect(preview).toMatchObject({ ok: true, when: 'next' });
    expect(await makeReading({ book: 'mark', chapter: 4 }, preview.ok ? preview.token : '')).toEqual({ ok: true, when: 'next' });

    expect(useSession.getState()).toMatchObject({ book: 'genesis', chapter: 1, pendingReading: { book: 'mark', chapter: 4 } });
    expect(cursorOf(db)).toEqual(['genesis', '1', '0']);
    expect(count(db, 'book_start')).toBe(0);

    await useSession.getState().load(db, log, text, '2026-07-14'); // a relaunch the same day changes nothing
    expect(useSession.getState().book).toBe('genesis');

    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState()).toMatchObject({ book: 'mark', chapter: 4, pendingReading: null });
    expect(cursorOf(db)).toEqual(['mark', '4', '0']);
    expect(meta.get(db, PENDING_READING_KEY)).toBeFalsy();
    expect(db.all("SELECT local_date, book FROM events WHERE type = 'book_start'")).toEqual([{ local_date: '2026-07-15', book: 'mark' }]);
  });

  it('after the seal, it is staged too, and the sealed reading and seal stay put until the next day', async () => {
    const { clock, db, log, text } = clocked();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    await useSession.getState().seal(db, log, text, '2026-07-14');

    const preview = previewReadingChange({ book: 'mark', chapter: 4 });
    expect(preview).toMatchObject({ ok: true, when: 'next' });
    await makeReading({ book: 'mark', chapter: 4 }, preview.ok ? preview.token : '');
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(useSession.getState()).toMatchObject({ book: 'genesis', chapter: 1, sealedToday: true });
    expect(cursorOf(db)).toEqual(['genesis', '2', '0']);

    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState()).toMatchObject({ book: 'mark', chapter: 4, sealedToday: false });
    expect(count(db, 'seal')).toBe(1);
  });

  it('a chapter that fails to load changes nothing', async () => {
    const { db, log } = setup();
    const text: TextProvider = {
      async getChapter(book: string, ch: number): Promise<Verse[]> {
        if (book === 'mark') throw new Error('offline');
        return [{ book, chapter: ch, verse: 1, text: 'x' }];
      },
      attribution: () => null,
    };
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    const preview = previewReadingChange({ book: 'mark', chapter: 4 });

    const result = await makeReading({ book: 'mark', chapter: 4 }, preview.ok ? preview.token : '');

    expect(result.ok).toBe(false);
    expect(cursorOf(db)).toEqual(['genesis', '1', '0']);
    expect(count(db, 'book_start')).toBe(0);
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'genesis' });
  });

  it('a preview overtaken by reading is refused with nothing written', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    const preview = previewReadingChange({ book: 'mark', chapter: 4 });
    log.write({ type: 'reading_start', book: 'genesis', chapter: 1, sitting: 0 });

    const result = await makeReading({ book: 'mark', chapter: 4 }, preview.ok ? preview.token : '');

    expect(result.ok).toBe(false);
    expect(cursorOf(db)).toEqual(['genesis', '1', '0']);
    expect(meta.get(db, PENDING_READING_KEY)).toBeFalsy();
  });

  it('discloses a queued book it uses up, and empties the queue for a real pick', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis');
    meta.set(db, 'next_book', 'mark');
    await useSession.getState().load(db, log, text, '2026-07-14');

    const preview = previewReadingChange({ book: 'mark', chapter: 1 });
    expect(preview.ok && preview.effects.join(' ')).toMatch(/queued/i);
    await makeReading({ book: 'mark', chapter: 1 }, preview.ok ? preview.token : '');

    expect(meta.get(db, 'next_book')).toBeFalsy();
    expect(useSession.getState().nextBookNeeded).toBe(false); // no finished book is waiting
  });

  it('a second choice for the next day replaces the first, and says so', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    log.write({ type: 'reading_start', book: 'genesis', chapter: 1, sitting: 0 });
    const first = previewReadingChange({ book: 'mark', chapter: 4 });
    await makeReading({ book: 'mark', chapter: 4 }, first.ok ? first.token : '');

    const second = previewReadingChange({ book: 'romans', chapter: 1 });
    expect(second.ok && second.effects.join(' ')).toMatch(/Mark 4/);
    await makeReading({ book: 'romans', chapter: 1 }, second.ok ? second.token : '');

    expect(useSession.getState().pendingReading).toEqual({ book: 'romans', chapter: 1 });
  });

  it('a damaged staged choice is ignored and the cursor is used', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis', 3);
    meta.set(db, PENDING_READING_KEY, '{"book":"nowhere","chapter":0}');
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'genesis', chapter: 3, pendingReading: null });
  });
});

describe('S14 review fixes', () => {
  it('a sealed day logs no new reading: not after the seal, not after a relaunch, and again the next day', async () => {
    const { clock, db, log, text } = clocked();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(readingLoggable(useSession.getState(), '2026-07-14')).toBe(true);
    await useSession.getState().seal(db, log, text, '2026-07-14');
    expect(readingLoggable(useSession.getState(), '2026-07-14')).toBe(false);

    await useSession.getState().load(db, log, text, '2026-07-14'); // relaunch
    expect(readingLoggable(useSession.getState(), '2026-07-14')).toBe(false);
    expect(count(db, 'reading_start') + count(db, 'scroll_end')).toBe(0);

    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(readingLoggable(useSession.getState(), '2026-07-15')).toBe(true);
  });

  it('a book finished while a reading is staged keeps the queued book queued and opens the staged one', async () => {
    const { clock, db, log, text } = clocked(); // one verse a chapter: Genesis 50 is the last portion
    place(db, 'genesis', 50, 0, '2026-06-01');
    meta.set(db, 'next_book', 'exodus');
    await useSession.getState().load(db, log, text, '2026-07-14');
    log.write({ type: 'reading_start', book: 'genesis', chapter: 50, sitting: 0 });
    const preview = previewReadingChange({ book: 'psalms', chapter: 23 });
    expect(preview).toMatchObject({ ok: true, when: 'next' });
    expect(preview.ok && preview.effects.join(' ')).toMatch(/Exodus is no longer queued next/);
    await makeReading({ book: 'psalms', chapter: 23 }, preview.ok ? preview.token : '');

    const sealed = await useSession.getState().seal(db, log, text, '2026-07-14');

    expect(sealed).toEqual({ ok: true, finishedBook: 'genesis' });
    // S04 LOW 7: the staged reading stays staged until it opens, so nothing starts on the finishing seal.
    expect(count(db, 'book_start')).toBe(0);
    expect(cursorOf(db)).toEqual(['genesis', '50', '0']);
    expect(useSession.getState().nextBookNeeded).toBe(false); // story 7: a choice made earlier asks nothing
    expect(useSession.getState().pendingReading).toEqual({ book: 'psalms', chapter: 23 });

    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'psalms', chapter: 23, nextBookNeeded: false, pendingReading: null });
    expect(count(db, 'book_start')).toBe(1);
    expect(db.all("SELECT book FROM events WHERE type = 'book_start'")).toEqual([{ book: 'psalms' }]);
    expect(meta.get(db, 'next_book')).toBeFalsy(); // used up when the change opened, as the preview said
    expect(meta.get(db, AWAITING_NEXT_BOOK_KEY)).toBeFalsy();
  });

  it('staging on a started day names the reading it replaces, even when it is today’s chapter again', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis', 3);
    await useSession.getState().load(db, log, text, '2026-07-14');
    log.write({ type: 'reading_start', book: 'genesis', chapter: 3, sitting: 0 });

    const other = previewReadingChange({ book: 'mark', chapter: 4 });
    expect(other.ok && other.effects.join(' ')).toMatch(/replaces Genesis 4/);
    const again = previewReadingChange({ book: 'genesis', chapter: 3 });
    expect(again).toMatchObject({ ok: true, when: 'next' });
    expect(again.ok && again.effects.join(' ')).toMatch(/replaces Genesis 4/);
  });

  it('after 4 AM a preview and an older token are refused, with nothing written', async () => {
    const { clock, db, log, text } = clocked();
    place(db, 'genesis');
    await useSession.getState().load(db, log, text, '2026-07-14');
    const preview = previewReadingChange({ book: 'mark', chapter: 4 });
    clock.now = NOON_15;

    expect(previewReadingChange({ book: 'mark', chapter: 4 })).toMatchObject({ ok: false });
    const result = await makeReading({ book: 'mark', chapter: 4 }, preview.ok ? preview.token : '');

    expect(result.ok).toBe(false);
    expect(cursorOf(db)).toEqual(['genesis', '1', '0']);
    expect(count(db, 'book_start')).toBe(0);
    expect(meta.get(db, PENDING_READING_KEY)).toBeFalsy();
  });

  it('the session keeps the sealed reading’s own start for the journal', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis', 1, 0, '2026-07-10');
    await useSession.getState().load(db, log, text, '2026-07-14');
    await useSession.getState().seal(db, log, text, '2026-07-14');
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(useSession.getState().startedOn).toBe('2026-07-10');
  });
});

describe('S14 review fixes — the choice after a finish', () => {
  it('staging after a finish names nothing it replaces: the finished book was waiting', async () => {
    const { db, log, text } = setup();
    place(db, 'genesis', 50, 0, '2026-06-01');
    await useSession.getState().load(db, log, text, '2026-07-14');
    await useSession.getState().seal(db, log, text, '2026-07-14');

    const preview = previewReadingChange({ book: 'psalms', chapter: 23 });
    expect(preview).toMatchObject({ ok: true, when: 'next' });
    const said = preview.ok ? preview.effects.join(' ') : '';
    expect(said).toMatch(/Today is sealed, so Psalm 23 opens on your next reading day\./);
    expect(said).not.toMatch(/instead of|stops where it is|which was next|would have come next|Genesis/);
  });
});

// ── match-the-mockup S01 — the reader's sitting length; position anchored to a verse ──

describe('sitting length and the verse position (match-the-mockup S01)', () => {
  const psalm = versesText(176); // Psalm 119-sized chapters, no paragraph marks
  const range = () => {
    const st = useSession.getState();
    const cur = st.sittings[st.sittingIndex];
    return { index: st.sittingIndex, of: st.sittings.length, first: cur[0].verse, last: cur[cur.length - 1].verse };
  };

  it('Psalm 119 at standard → seal sitting 1 → short: sitting 2 of 8 from verse 37', async () => {
    const { clock, db, log } = clocked();
    place(db, 'psalms', 119);
    await useSession.getState().load(db, log, psalm, '2026-07-14');
    expect(range()).toEqual({ index: 0, of: 5, first: 1, last: 36 });
    expect((await useSession.getState().seal(db, log, psalm, '2026-07-14')).ok).toBe(true);
    expect(meta.get(db, 'current_verse')).toBe('37');
    expect(meta.get(db, 'current_sitting')).toBe('1');

    clock.now = NOON_15;
    await useSession.getState().load(db, log, psalm, '2026-07-15');
    expect(range()).toMatchObject({ index: 1, of: 5, first: 37 }); // the unread rest is split afresh
    const before = useSession.getState().readingId;

    setSittingLength(db, 'short');
    expect(meta.get(db, 'sitting_length')).toBe('short');
    await useSession.getState().load(db, log, psalm, '2026-07-15');
    expect(range()).toMatchObject({ index: 1, of: 8, first: 37 });
    // A re-split names a different reading, so a seal armed for the old one is refused.
    expect(useSession.getState().readingId).not.toBe(before);
    const stale = await useSession.getState().seal(db, log, psalm, '2026-07-15', { readingId: before });
    expect(stale).toMatchObject({ ok: false, reason: 'stale-reading' });

    expect((await useSession.getState().seal(db, log, psalm, '2026-07-15')).ok).toBe(true);
    expect(meta.get(db, 'current_sitting')).toBe('2');
    expect(meta.get(db, 'current_verse')).toBe(String(range().last + 1));
  });

  it('whole reads the rest of the chapter in one sitting', async () => {
    const { db, log } = clocked();
    place(db, 'psalms', 119, 1);
    meta.set(db, 'current_verse', '37');
    setSittingLength(db, 'whole');
    await useSession.getState().load(db, log, psalm, '2026-07-14');
    expect(range()).toEqual({ index: 1, of: 2, first: 37, last: 176 });
  });

  it('a sealed day keeps its range when the length changes', async () => {
    const { db, log } = clocked();
    place(db, 'psalms', 119);
    await useSession.getState().load(db, log, psalm, '2026-07-14');
    await useSession.getState().seal(db, log, psalm, '2026-07-14');
    const sealedId = useSession.getState().readingId;
    setSittingLength(db, 'short');
    await useSession.getState().load(db, log, psalm, '2026-07-14');
    expect(range()).toMatchObject({ index: 0, first: 1, last: 36 });
    expect(useSession.getState()).toMatchObject({ sealedToday: true, readingId: sealedId });
  });

  it('the last sitting of a chapter clears the verse for the next chapter', async () => {
    const { db, log } = clocked();
    place(db, 'psalms', 119, 4);
    meta.set(db, 'current_verse', '145');
    await useSession.getState().load(db, log, psalm, '2026-07-14');
    expect(range()).toMatchObject({ index: 4, of: 5, first: 145, last: 176 });
    await useSession.getState().seal(db, log, psalm, '2026-07-14');
    expect(cursorOf(db)).toEqual(['psalms', '120', '0']);
    expect(meta.get(db, 'current_verse')).toBe('');
  });

  it('a legacy install on E10 (sitting 3, last seal to verse 60) resumes at 61 and records it', async () => {
    const { clock, db, log } = clocked();
    place(db, 'psalms', 119, 3);
    clock.now = Date.parse('2026-07-10T12:00:00Z');
    log.write({ type: 'seal', book: 'psalms', chapter: 119, sitting: 2, before_nudge: 1, verses_count: 20, verse_first: 41, verse_last: 60 });
    clock.now = NOON_14;
    await useSession.getState().load(db, log, psalm, '2026-07-14');
    expect(range()).toMatchObject({ index: 3, first: 61 });
    expect(meta.get(db, 'current_verse')).toBe('61');
    expect(meta.get(db, 'current_sitting')).toBe('3');
  });

  it('a legacy install with no seal of its chapter restarts the chapter at verse 1', async () => {
    const { db, log } = clocked();
    place(db, 'psalms', 119, 2);
    await useSession.getState().load(db, log, psalm, '2026-07-14');
    expect(range()).toMatchObject({ index: 0, first: 1 });
    expect(meta.get(db, 'current_verse')).toBe('1');
    expect(meta.get(db, 'current_sitting')).toBe('0');
  });

  it('a recorded verse outside the chapter falls back to the legacy rule', async () => {
    const { db, log } = clocked();
    place(db, 'psalms', 119, 1);
    meta.set(db, 'current_verse', '999');
    await useSession.getState().load(db, log, psalm, '2026-07-14');
    expect(range()).toMatchObject({ index: 0, first: 1 });
  });

  it('choosing another reading for today clears the verse', async () => {
    const { db, log } = clocked();
    place(db, 'psalms', 119, 1);
    meta.set(db, 'current_verse', '37');
    await useSession.getState().load(db, log, psalm, '2026-07-14');
    const preview = previewReadingChange({ book: 'psalms', chapter: 23 });
    expect(preview.ok).toBe(true);
    expect((await makeReading({ book: 'psalms', chapter: 23 }, preview.ok ? preview.token : '')).ok).toBe(true);
    expect(meta.get(db, 'current_verse')).toBe('');
    expect(range()).toMatchObject({ index: 0, first: 1 });
  });
});

// page-transitions S04 — the launch swallow hears load's real steps through an
// optional, read-only fifth argument. It never changes what load does.
describe('load observer (page-transitions S04)', () => {
  function gate() {
    const pending: Array<{ resolve: (v: Verse[]) => void; reject: (e: Error) => void }> = [];
    const provider: TextProvider = {
      getChapter: () => new Promise<Verse[]>((resolve, reject) => pending.push({ resolve, reject })),
      attribution: () => null,
    };
    const verse = (text: string): Verse[] => [{ book: 'genesis', chapter: 1, verse: 1, text }];
    return { provider, pending, verse };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const snapshot = (db: ReturnType<typeof setup>['db']) => ({
    events: db.all('SELECT type, book, chapter FROM events ORDER BY id'),
    cursor: cursorOf(db),
    verse: meta.get(db, 'current_verse'),
  });

  it('hears finding, then opening before the request, then preparing; ready stays with status', async () => {
    const { db, log } = setup();
    const g = gate();
    const heard: string[] = [];
    const done = useSession.getState().load(db, log, g.provider, '2026-07-14', (s) => {
      heard.push(`${s}:${useSession.getState().status}:${g.pending.length}`);
    });
    await flush();
    // opening is told after the cursor is known and before the chapter is asked for.
    expect(heard).toEqual(['finding:loading:0', 'opening:loading:0']);
    expect(g.pending).toHaveLength(1);
    g.pending[0].resolve(g.verse('In the beginning'));
    await done;
    expect(heard).toEqual(['finding:loading:0', 'opening:loading:0', 'preparing:loading:1']);
    expect(useSession.getState().status).toBe('ready');
  });

  it('a rejected request ends at opening: preparing is never told and error stays with status', async () => {
    const { db, log } = setup();
    const heard: string[] = [];
    await useSession.getState().load(db, log, rejectingText('offline'), '2026-07-14', (s) => heard.push(s));
    expect(heard).toEqual(['finding', 'opening']);
    expect(useSession.getState().status).toBe('error');
  });

  it('an empty portion is never told preparing', async () => {
    const { db, log } = setup();
    const heard: string[] = [];
    const empty: TextProvider = { getChapter: async () => [], attribution: () => null };
    await useSession.getState().load(db, log, empty, '2026-07-14', (s) => heard.push(s)).catch(() => undefined);
    expect(heard).not.toContain('preparing');
  });

  it('a throwing observer changes nothing: same log, cursor and state as with no observer', async () => {
    const a = setup();
    place(a.db, 'james', 3);
    await useSession.getState().load(a.db, a.log, versesText(12), '2026-07-14');
    const plain = { ...snapshot(a.db), reading: useSession.getState().readingId, status: useSession.getState().status };

    const b = setup();
    place(b.db, 'james', 3);
    let calls = 0;
    await useSession.getState().load(b.db, b.log, versesText(12), '2026-07-14', () => {
      calls++;
      throw new Error('drawing failed');
    });
    expect(calls).toBe(3);
    expect({ ...snapshot(b.db), reading: useSession.getState().readingId, status: useSession.getState().status }).toEqual(plain);
  });

  it('the first-ever load writes the same book_start with or without an observer', async () => {
    const a = setup();
    await useSession.getState().load(a.db, a.log, fakeText(), '2026-07-14');
    const b = setup();
    await useSession.getState().load(b.db, b.log, fakeText(), '2026-07-14', () => undefined);
    expect(snapshot(b.db)).toEqual(snapshot(a.db));
  });

  it('a superseded load tells nothing more, even when its late first result arrives after a retry', async () => {
    const { db, log } = setup();
    const g = gate();
    const first: string[] = [];
    const second: string[] = [];
    const one = useSession.getState().load(db, log, g.provider, '2026-07-14', (s) => first.push(s));
    await flush();
    const two = useSession.getState().load(db, log, g.provider, '2026-07-14', (s) => second.push(s));
    await flush();
    expect(first).toEqual(['finding', 'opening']);
    expect(second).toEqual(['finding', 'opening']);

    g.pending[0].resolve(g.verse('STALE')); // the first attempt's late answer
    await one;
    expect(first).toEqual(['finding', 'opening']); // stale: no preparing
    expect(useSession.getState().status).toBe('loading');

    g.pending[1].resolve(g.verse('FRESH'));
    await two;
    expect(second).toEqual(['finding', 'opening', 'preparing']);
    expect(useSession.getState().sittings[0]?.[0]?.text).toBe('FRESH');
  });

  it('a superseded load that rejects late tells nothing and leaves the retry ready', async () => {
    const { db, log } = setup();
    const g = gate();
    const first: string[] = [];
    const one = useSession.getState().load(db, log, g.provider, '2026-07-14', (s) => first.push(s));
    await flush();
    const two = useSession.getState().load(db, log, g.provider, '2026-07-14');
    await flush();
    g.pending[1].resolve(g.verse('FRESH'));
    await two;
    g.pending[0].reject(new Error('late failure'));
    await one;
    expect(first).toEqual(['finding', 'opening']);
    expect(useSession.getState().status).toBe('ready');
    expect(useSession.getState().error).toBeNull();
  });

  it('a new logical day supersedes the launch load; the old observer hears nothing more', async () => {
    const { clock, db, log } = clocked();
    place(db, 'james', 3);
    const g = gate();
    const launch: string[] = [];
    const one = useSession.getState().load(db, log, g.provider, '2026-07-14', (s) => launch.push(s));
    await flush();
    clock.now = NOON_15;
    const two = useSession.getState().load(db, log, versesText(12), '2026-07-15');
    await two;
    g.pending[0].resolve(g.verse('STALE'));
    await one;
    expect(launch).toEqual(['finding', 'opening']);
    expect(useSession.getState().day).toBe('2026-07-15');
    expect(cursorOf(db)).toEqual(['james', '3', '0']);
  });
});

// ── end-of-book S01 — finish a book and choose the next one ──────────────────

describe('end-of-book S01 — a finish waits for the reader’s choice', () => {
  const D16 = Date.parse('2026-07-16T12:00:00Z');
  const D17 = Date.parse('2026-07-17T12:00:00Z');
  const startsOf = (db: ReturnType<typeof setup>['db']) =>
    db.all<{ book: string; chapter: number; local_date: string }>(
      "SELECT book, chapter, local_date FROM events WHERE type = 'book_start' ORDER BY id",
    );
  const killApp = () =>
    useSession.setState({ status: 'loading', book: 'genesis', chapter: 1, day: null, sealedToday: false, sittings: [], pendingReading: null, justFinishedBook: null });
  async function finishPhilemon(queued?: string) {
    const c = clocked();
    place(c.db, 'philemon'); // one chapter: a single seal finishes it
    if (queued) meta.set(c.db, 'next_book', queued);
    await useSession.getState().load(c.db, c.log, c.text, '2026-07-14');
    expect(await useSession.getState().seal(c.db, c.log, c.text, '2026-07-14')).toEqual({ ok: true, finishedBook: 'philemon' });
    return c;
  }

  it('the finish writes book_finish and the waiting choice, leaves the cursor and starts no book', async () => {
    const { db, log, text } = await finishPhilemon();
    expect(count(db, 'book_finish')).toBe(1);
    expect(startsOf(db)).toEqual([]);
    expect(cursorOf(db)).toEqual(['philemon', '1', '0']);
    expect(meta.get(db, AWAITING_NEXT_BOOK_KEY)).toBe('philemon');
    expect(useSession.getState()).toMatchObject({ status: 'ready', sealedToday: true, justFinishedBook: 'philemon', nextBookNeeded: true });
    // A relaunch on the sealed day keeps the sealed reading and still asks.
    killApp();
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'philemon', justFinishedBook: 'philemon', nextBookNeeded: true });
  });

  it('a choice on the sealed day is staged and opens on the next day, with its own book_start', async () => {
    const { clock, db, log, text } = await finishPhilemon();
    const preview = previewReadingChange({ book: 'ruth', chapter: 1 });
    expect(preview).toMatchObject({ ok: true, when: 'next' });
    const said = preview.ok ? preview.effects.join(' ') : '';
    expect(said).toBe('Today is sealed, so Ruth 1 opens on your next reading day.');
    expect((await makeReading({ book: 'ruth', chapter: 1 }, preview.ok ? preview.token : '')).ok).toBe(true);
    expect(useSession.getState()).toMatchObject({ pendingReading: { book: 'ruth', chapter: 1 }, nextBookNeeded: false, book: 'philemon', sealedToday: true });
    expect(startsOf(db)).toEqual([]); // written when the book opens, never at the finish

    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'ruth', chapter: 1, pendingReading: null, nextBookNeeded: false });
    expect(startsOf(db)).toEqual([{ book: 'ruth', chapter: 1, local_date: '2026-07-15' }]);
    expect(meta.get(db, AWAITING_NEXT_BOOK_KEY)).toBe('');
  });

  it('changed twice on the sealed day, the last choice wins', async () => {
    const { clock, db, log, text } = await finishPhilemon();
    const first = previewReadingChange({ book: 'ruth', chapter: 1 });
    await makeReading({ book: 'ruth', chapter: 1 }, first.ok ? first.token : '');
    const second = previewReadingChange({ book: 'jonah', chapter: 1 });
    expect(second.ok && second.effects.join(' ')).toMatch(/It replaces your earlier choice, Ruth 1\./);
    await makeReading({ book: 'jonah', chapter: 1 }, second.ok ? second.token : '');

    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'jonah', chapter: 1 });
    expect(startsOf(db).map((r) => r.book)).toEqual(['jonah']);
  });

  // #116: finishing a book must never reopen it at chapter 1 on its own.
  it('with no choice, Read waits on the question for days, through app kills, and never reopens the finished book', async () => {
    const { clock, db, log, text } = await finishPhilemon();
    for (const [now, day] of [[NOON_15, '2026-07-15'], [D16, '2026-07-16'], [D17, '2026-07-17']] as const) {
      clock.now = now;
      killApp();
      await useSession.getState().load(db, log, text, day);
      const s = useSession.getState();
      expect(s).toMatchObject({ status: 'choosing', day, book: 'philemon', sittings: [], readingId: '', sealedToday: false, nextBookNeeded: true });
      // Nothing reads, seals or starts while it waits.
      expect(await useSession.getState().seal(db, log, text, day)).toMatchObject({ ok: false, reason: 'not-ready' });
    }
    expect(startsOf(db)).toEqual([]);
    expect(count(db, 'seal')).toBe(1);
    expect(count(db, 'reading_start') + count(db, 'scroll_end')).toBe(0);
    expect(cursorOf(db)).toEqual(['philemon', '1', '0']);
    expect(sealedRows(db)).toBe(1); // the days waited stay unread, as any missed day
  });

  it('a choice made later opens at once as today’s reading, with one book_start, and stays after a relaunch', async () => {
    const { clock, db, log, text } = await finishPhilemon();
    clock.now = D16;
    await useSession.getState().load(db, log, text, '2026-07-16');
    const preview = previewReadingChange({ book: 'ruth', chapter: 1 });
    expect(preview).toMatchObject({ ok: true, when: 'today' });
    expect(preview.ok && preview.effects).toEqual(['Today’s reading becomes Ruth 1.']);
    expect(await makeReading({ book: 'ruth', chapter: 1 }, preview.ok ? preview.token : '')).toEqual({ ok: true, when: 'today' });
    expect(useSession.getState()).toMatchObject({ status: 'ready', day: '2026-07-16', book: 'ruth', chapter: 1, nextBookNeeded: false });
    expect(useSession.getState().sittings[0]?.length).toBeGreaterThan(0);
    expect(startsOf(db)).toEqual([{ book: 'ruth', chapter: 1, local_date: '2026-07-16' }]);

    killApp();
    await useSession.getState().load(db, log, text, '2026-07-16');
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'ruth', chapter: 1 });
    // ...and the seal works that day.
    expect((await useSession.getState().seal(db, log, text, '2026-07-16')).ok).toBe(true);
    expect(cursorOf(db)).toEqual(['ruth', '2', '0']);
  });

  it('a partly read book continues where its last seal left it', async () => {
    const { clock, db, log, text } = await finishPhilemon();
    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    const preview = previewReadingChange({ book: 'genesis', chapter: 12 });
    await makeReading({ book: 'genesis', chapter: 12 }, preview.ok ? preview.token : '');
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'genesis', chapter: 12 });
  });

  it('a leftover queued book is not consumed by the finish; any choice uses it up, and says so', async () => {
    const { clock, db, log, text } = await finishPhilemon('james');
    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState().status).toBe('choosing');
    expect(meta.get(db, 'next_book')).toBe('james');
    const other = previewReadingChange({ book: 'ruth', chapter: 1 });
    expect(other.ok && other.effects).toContain('James is no longer queued next.');
    const queued = previewReadingChange({ book: 'james', chapter: 1 });
    expect(queued.ok && queued.effects).toContain('James was queued next. This takes it off the queue.');
    await makeReading({ book: 'james', chapter: 1 }, queued.ok ? queued.token : '');
    expect(meta.get(db, 'next_book')).toBe('');
    expect(startsOf(db)).toEqual([{ book: 'james', chapter: 1, local_date: '2026-07-15' }]);
  });

  it('choosing the book just finished starts it again at chapter 1 with its own book_start', async () => {
    const { clock, db, log, text } = await finishPhilemon();
    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    const preview = previewReadingChange({ book: 'philemon', chapter: 1 });
    expect(preview).toMatchObject({ ok: true, when: 'today' });
    expect(preview.ok && preview.effects.join(' ')).not.toMatch(/stops where it is|instead of/);
    await makeReading({ book: 'philemon', chapter: 1 }, preview.ok ? preview.token : '');
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'philemon', chapter: 1, startedOn: '2026-07-15' });
    expect(startsOf(db)).toEqual([{ book: 'philemon', chapter: 1, local_date: '2026-07-15' }]);
  });

  it('the last book of the Bible waits too: nothing wraps on its own', async () => {
    const { clock, db, log, text } = clocked();
    place(db, 'revelation', 22, 0, '2026-06-01');
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(await useSession.getState().seal(db, log, text, '2026-07-14')).toEqual({ ok: true, finishedBook: 'revelation' });
    expect(cursorOf(db)).toEqual(['revelation', '22', '0']);
    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState()).toMatchObject({ status: 'choosing', book: 'revelation' });
  });

  it('a chosen chapter that won’t load keeps the question and writes nothing', async () => {
    const { clock, db, log } = await finishPhilemon();
    const broken: TextProvider = {
      async getChapter(book: string, ch: number): Promise<Verse[]> {
        if (book === 'ruth') throw new Error('no text');
        return [{ book, chapter: ch, verse: 1, text: `${book} ${ch}:1` }];
      },
      attribution: () => null,
    };
    clock.now = NOON_15;
    await useSession.getState().load(db, log, broken, '2026-07-15');
    const before = db.all('SELECT * FROM events').length;
    const preview = previewReadingChange({ book: 'ruth', chapter: 1 });
    const result = await makeReading({ book: 'ruth', chapter: 1 }, preview.ok ? preview.token : '');
    expect(result).toEqual({ ok: false, message: 'Couldn’t open Ruth 1. Nothing was changed.' });
    expect(useSession.getState()).toMatchObject({ status: 'choosing', changing: false, book: 'philemon' });
    expect(db.all('SELECT * FROM events').length).toBe(before);
    expect(meta.get(db, AWAITING_NEXT_BOOK_KEY)).toBe('philemon');
    expect(cursorOf(db)).toEqual(['philemon', '1', '0']);
  });

  it('the 4 AM change with the question open refuses the older choice, with nothing written', async () => {
    const { clock, db, log, text } = await finishPhilemon();
    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    const preview = previewReadingChange({ book: 'ruth', chapter: 1 });
    clock.now = D16;
    expect((await makeReading({ book: 'ruth', chapter: 1 }, preview.ok ? preview.token : '')).ok).toBe(false);
    expect(startsOf(db)).toEqual([]);
    expect(meta.get(db, AWAITING_NEXT_BOOK_KEY)).toBe('philemon');
  });

  it('a rolled-back finishing seal leaves no waiting choice behind', async () => {
    const { db, log, text } = setup();
    place(db, 'philemon');
    await useSession.getState().load(db, log, text, '2026-07-14');
    const failing = {
      ...db,
      run(sql: string, params?: Parameters<typeof db.run>[1]) {
        if (/INTO meta/.test(sql) && params?.[0] === AWAITING_NEXT_BOOK_KEY) throw new Error('disk I/O error');
        db.run(sql, params);
      },
    };
    expect(await useSession.getState().seal(failing, log, text, '2026-07-14')).toMatchObject({ ok: false, reason: 'failed' });
    expect(count(db, 'seal') + count(db, 'book_finish')).toBe(0);
    expect(meta.get(db, AWAITING_NEXT_BOOK_KEY)).toBeNull();
    expect(cursorOf(db)).toEqual(['philemon', '1', '0']);
  });

  it('a waiting key whose cursor moved on (an older build sealed past it) is ignored', async () => {
    const { db, log, text } = setup();
    place(db, 'hebrews');
    meta.set(db, AWAITING_NEXT_BOOK_KEY, 'philemon');
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'hebrews', nextBookNeeded: false });
  });
});

// everyday-bugs S02 (#140): resuming an unfinished book keeps its original start date and day counter.
describe('everyday-bugs S02 — keep book day counter on resume (#140)', () => {
  const startsOf = (db: ReturnType<typeof setup>['db'], book: string) =>
    db.all<{ local_date: string; book: string; chapter: number }>(
      "SELECT local_date, book, chapter FROM events WHERE type = 'book_start' AND book = ? ORDER BY id",
      [book],
    );

  it('resuming an unfinished book midway keeps its original start date, daysInBook, and logs no duplicate book_start', async () => {
    const { clock, db, log, text } = clocked();
    // 1 Peter started on 2026-07-01, sealed ch 1 and ch 2 on Jul 1-2.
    clock.now = Date.parse('2026-07-01T12:00:00Z');
    log.write({ type: 'book_start', book: '1peter', chapter: 1 });
    log.write({ type: 'seal', book: '1peter', chapter: 1, sitting: 0 });
    clock.now = Date.parse('2026-07-02T12:00:00Z');
    log.write({ type: 'seal', book: '1peter', chapter: 2, sitting: 0 });
    // Switched away to Romans.
    clock.now = NOON_14;
    place(db, 'romans', 1, 0, '2026-07-10');
    await useSession.getState().load(db, log, text, '2026-07-14');

    const preview = previewReadingChange({ book: '1peter', chapter: 3 });
    expect(preview).toMatchObject({ ok: true, when: 'today' });
    const result = await makeReading({ book: '1peter', chapter: 3 }, preview.ok ? preview.token : '');

    expect(result).toEqual({ ok: true, when: 'today' });
    expect(meta.get(db, 'book_started_local_date')).toBe('2026-07-01');
    expect(useSession.getState()).toMatchObject({
      book: '1peter',
      chapter: 3,
      startedOn: '2026-07-01',
      daysInBook: 14,
    });
    expect(startsOf(db, '1peter')).toEqual([{ local_date: '2026-07-01', book: '1peter', chapter: 1 }]);
  });

  it('resuming an unfinished book after finishing another book (awaited === true) keeps its earlier start date', async () => {
    const { clock, db, log, text } = clocked();
    clock.now = Date.parse('2026-07-01T12:00:00Z');
    log.write({ type: 'book_start', book: '1peter', chapter: 1 });
    log.write({ type: 'seal', book: '1peter', chapter: 1, sitting: 0 });
    // Finish Philemon on 2026-07-14 so awaited === true on 2026-07-15.
    clock.now = NOON_14;
    place(db, 'philemon', 1, 0, '2026-07-14');
    await useSession.getState().load(db, log, text, '2026-07-14');
    expect(await useSession.getState().seal(db, log, text, '2026-07-14')).toEqual({ ok: true, finishedBook: 'philemon' });

    clock.now = NOON_15;
    await useSession.getState().load(db, log, text, '2026-07-15');
    expect(useSession.getState().status).toBe('choosing');

    const preview = previewReadingChange({ book: '1peter', chapter: 2 });
    expect(preview).toMatchObject({ ok: true, when: 'today' });
    await makeReading({ book: '1peter', chapter: 2 }, preview.ok ? preview.token : '');

    expect(meta.get(db, 'book_started_local_date')).toBe('2026-07-01');
    expect(useSession.getState()).toMatchObject({
      status: 'ready',
      book: '1peter',
      chapter: 2,
      startedOn: '2026-07-01',
      daysInBook: 15,
    });
    expect(startsOf(db, '1peter')).toEqual([{ local_date: '2026-07-01', book: '1peter', chapter: 1 }]);
  });

  it('rereading a finished book starts fresh at today with a new book_start', async () => {
    const { clock, db, log, text } = clocked();
    clock.now = Date.parse('2026-07-01T12:00:00Z');
    log.write({ type: 'book_start', book: 'jude', chapter: 1 });
    log.write({ type: 'seal', book: 'jude', chapter: 1, sitting: 0 });
    log.write({ type: 'book_finish', book: 'jude', chapter: 1 });

    clock.now = NOON_14;
    place(db, 'romans', 1, 0, '2026-07-10');
    await useSession.getState().load(db, log, text, '2026-07-14');

    const preview = previewReadingChange({ book: 'jude', chapter: 1 });
    await makeReading({ book: 'jude', chapter: 1 }, preview.ok ? preview.token : '');

    expect(meta.get(db, 'book_started_local_date')).toBe('2026-07-14');
    expect(useSession.getState()).toMatchObject({
      book: 'jude',
      chapter: 1,
      startedOn: '2026-07-14',
      daysInBook: 1,
    });
    expect(startsOf(db, 'jude')).toEqual([
      { local_date: '2026-07-01', book: 'jude', chapter: 1 },
      { local_date: '2026-07-14', book: 'jude', chapter: 1 },
    ]);
  });

  it('switching to a book with a prior book_start but zero seals starts fresh at today', async () => {
    const { clock, db, log, text } = clocked();
    clock.now = Date.parse('2026-07-01T12:00:00Z');
    log.write({ type: 'book_start', book: 'titus', chapter: 1 });

    clock.now = NOON_14;
    place(db, 'romans', 1, 0, '2026-07-10');
    await useSession.getState().load(db, log, text, '2026-07-14');

    const preview = previewReadingChange({ book: 'titus', chapter: 1 });
    await makeReading({ book: 'titus', chapter: 1 }, preview.ok ? preview.token : '');

    expect(meta.get(db, 'book_started_local_date')).toBe('2026-07-14');
    expect(useSession.getState()).toMatchObject({
      book: 'titus',
      chapter: 1,
      startedOn: '2026-07-14',
      daysInBook: 1,
    });
    expect(startsOf(db, 'titus')).toEqual([
      { local_date: '2026-07-01', book: 'titus', chapter: 1 },
      { local_date: '2026-07-14', book: 'titus', chapter: 1 },
    ]);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { Log } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { readWeaveEvents, type WeaveEvent } from '../src/log/tapestry';
import {
  SEAL_PAGES,
  coverageBefore,
  holdsPriorBands,
  initialSealPage,
  journalVisible,
  mountsJournal,
  priorCoverage,
  reduceSealPage,
  sealPageKey,
  sealRowFrozen,
  type SealLive,
  type SealOutcome,
  type SealPageEvent,
  type SealPageState,
} from '../src/flow/sealPage';
import { setSessionClock, useSession } from '../src/state/session';
import { journalSnapshot, type Canon } from '../src/tapestry/history';
import { replayFromSnapshot, sealStart, stepWeave } from '../src/tapestry/replay';
import { fellRuns, revealOf } from '../src/tapestry/reveal';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import type { TextProvider, Verse } from '../src/text/provider';
import { openTestDb } from './util/testDb';

// seal-flow S03 — the seal's two pages inside Read. The pure page model is fed
// the real session's results (a test database, an injected clock); the held
// prior bands come from the same log projection the journal reads.

const canon: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };
const DAY = '2026-12-15';

function fakeText(): TextProvider {
  return {
    async getChapter(book: string, ch: number): Promise<Verse[]> {
      return [1, 2, 3].map((verse) => ({ book, chapter: ch, verse, text: `${book} ${ch}:${verse}` }));
    },
    attribution: () => null,
  };
}

async function setup(day = DAY) {
  const db = openTestDb();
  migrate(db);
  const now = () => Date.parse(`${day}T12:00:00Z`);
  const log = new Log({ db, buildSha: 'test-sha', now });
  setSessionClock(now);
  const text = fakeText();
  await useSession.getState().load(db, log, text, day);
  return { db, log, text };
}

const live = (readingId = useSession.getState().readingId, day = DAY, dbId = 1): SealLive => ({ dbId, day, readingId });
const run = (s: SealPageState, ...events: SealPageEvent[]) => events.reduce(reduceSealPage, s);

/** handleSeal's order: begin, the one await, then the result by its own attempt. */
async function sealThrough(
  page: SealPageState,
  seal: () => ReturnType<ReturnType<typeof useSession.getState>['seal']>,
): Promise<{ page: SealPageState; outcome: SealOutcome }> {
  const begun = reduceSealPage(page, { type: 'begin' });
  const attempt = begun.attempt;
  if (!attempt) return { page: begun, outcome: 'refused' };
  const result = await seal();
  const outcome: SealOutcome = result.ok ? 'ok' : result.reason === 'already-sealed' ? 'already' : 'refused';
  return { page: reduceSealPage(begun, { type: 'result', token: attempt.token, live: attempt.live, outcome }), outcome };
}

beforeEach(() => {
  useSession.setState({
    status: 'loading',
    error: null,
    book: 'james',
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

describe('a committed seal opens its journal once (sealPage.ts)', () => {
  it('a fresh success slides to the journal, keeps the seal row frozen, then settles; one seal in the log', async () => {
    const { db, log, text } = await setup();
    const start = initialSealPage(live());
    const { page, outcome } = await sealThrough(start, () =>
      useSession.getState().seal(db, log, text, DAY, { readingId: useSession.getState().readingId }),
    );
    expect(outcome).toBe('ok');
    expect(page.view).toBe('entering');
    expect(sealPageKey(page)).toBe('journal');
    expect(sealRowFrozen(page)).toBe(true);
    expect(page.fresh).toEqual(live());
    expect(holdsPriorBands(page)).toBe(true);
    expect(journalVisible(page, true)).toBe(false);
    const settled = run(page, { type: 'settled', token: page.token });
    expect(settled.view).toBe('journal');
    expect(journalVisible(settled, true)).toBe(true);
    expect(journalVisible(settled, false)).toBe(false);
    // The row is no longer frozen once the journal has arrived: back on the passage it is the link.
    expect(sealRowFrozen(settled)).toBe(false);
    expect(db.all("SELECT * FROM events WHERE type = 'seal'")).toHaveLength(1);
    expect(SEAL_PAGES).toEqual(['passage', 'journal']);
  });

  it('a refusal leaves the passage and the reading to retry; the frozen row is released', async () => {
    const { db, log, text } = await setup();
    const start = initialSealPage(live());
    const { page, outcome } = await sealThrough(start, () => useSession.getState().seal(db, log, text, DAY, { readingId: 'james:9:0' }));
    expect(outcome).toBe('refused');
    expect(page.view).toBe('passage');
    expect(page.attempt).toBeNull();
    expect(sealRowFrozen(page)).toBe(false);
    expect(db.all("SELECT * FROM events WHERE type = 'seal'")).toHaveLength(0);
    // The retry is a new attempt and succeeds once.
    const retry = await sealThrough(page, () => useSession.getState().seal(db, log, text, DAY, { readingId: useSession.getState().readingId }));
    expect(retry.page.view).toBe('entering');
    expect(db.all("SELECT * FROM events WHERE type = 'seal'")).toHaveLength(1);
  });

  it('already sealed (another route first, or a restored sealed day) shows the settled sealed row: no journal, no reveal', async () => {
    const { db, log, text } = await setup();
    await useSession.getState().seal(db, log, text, DAY);
    const { page, outcome } = await sealThrough(initialSealPage(live()), () => useSession.getState().seal(db, log, text, DAY));
    expect(outcome).toBe('already');
    expect(page.view).toBe('passage');
    expect(page.fresh).toBeNull();
    expect(holdsPriorBands(page)).toBe(false);
    expect(db.all("SELECT * FROM events WHERE type = 'seal'")).toHaveLength(1);
  });

  it('the prior bands captured at begin are on the page in the same transition that starts the slide', async () => {
    const { db, log, text } = await setup();
    const prior = { weave: coverageBefore(readWeaveEvents(db), useSession.getState().book, DAY, canon) };
    const begun = reduceSealPage(initialSealPage(live()), { type: 'begin', prior });
    expect(begun.prior).toBeNull(); // nothing shown before the commit
    const a = begun.attempt!;
    const result = await useSession.getState().seal(db, log, text, DAY);
    expect(result.ok).toBe(true);
    const opened = reduceSealPage(begun, { type: 'result', token: a.token, live: a.live, outcome: 'ok' });
    expect(sealPageKey(opened)).toBe('journal');
    expect(opened.prior).toBe(prior);
    // Read before the seal, it equals the coverage the journal projects without this seal.
    const { book, chapter } = useSession.getState();
    expect(priorCoverage(readWeaveEvents(db), { day: DAY, book, chapter }, canon)).toEqual(prior.weave);
    // A refusal or a stale result never hands it over.
    const refused = reduceSealPage(reduceSealPage(initialSealPage(live()), { type: 'begin', prior }), { type: 'result', token: 1, live: live(), outcome: 'refused' });
    expect(refused.prior).toBeNull();
  });

  it('the journal page mounts at begin (under the frozen row), not after a refusal, and only for this reading', () => {
    const idle = initialSealPage(live('r'));
    expect(mountsJournal(idle, false, false)).toBe(false);
    const begun = reduceSealPage(idle, { type: 'begin' });
    // Before the await: the session is not sealed yet, the page is already mounted.
    expect(mountsJournal(begun, false, false)).toBe(true);
    const a = begun.attempt!;
    const refused = reduceSealPage(begun, { type: 'result', token: a.token, live: a.live, outcome: 'refused' });
    expect(mountsJournal(refused, false, false)).toBe(false);
    const ok = reduceSealPage(begun, { type: 'result', token: a.token, live: a.live, outcome: 'ok' });
    expect(mountsJournal(ok, true, false)).toBe(true);
    // Another reading on screen: a new page model, no attempt, nothing mounted.
    const other = reduceSealPage(begun, { type: 'live', live: live('other') });
    expect(mountsJournal(other, false, false)).toBe(false);
    // Kept for this reading once shown; sealed passage after Back keeps it mounted.
    const back = run(ok, { type: 'settled', token: ok.token }, { type: 'back' });
    expect(mountsJournal(run(back, { type: 'settled', token: back.token }), true, true)).toBe(true);
  });

  it('a double activation begins once; the second never starts its own attempt', () => {
    const once = run(initialSealPage(live('r')), { type: 'begin' });
    const twice = reduceSealPage(once, { type: 'begin' });
    expect(twice).toBe(once);
  });
});

describe('stale callbacks never change a different reading', () => {
  it('a result after the day, reading or database changed is dropped', () => {
    for (const next of [live('r', '2026-12-16'), live('other'), live('r', DAY, 2)]) {
      const begun = run(initialSealPage(live('r')), { type: 'begin' });
      const attempt = begun.attempt!;
      const moved = reduceSealPage(begun, { type: 'live', live: next });
      expect(moved.attempt).toBeNull();
      expect(moved.token).toBeGreaterThan(begun.token);
      const late = reduceSealPage(moved, { type: 'result', token: attempt.token, live: attempt.live, outcome: 'ok' });
      expect(late).toBe(moved);
      expect(late.view).toBe('passage');
    }
  });

  it('a repeated result and an old slide completion change nothing', () => {
    const begun = run(initialSealPage(live('r')), { type: 'begin' });
    const a = begun.attempt!;
    const opened = reduceSealPage(begun, { type: 'result', token: a.token, live: a.live, outcome: 'ok' });
    expect(reduceSealPage(opened, { type: 'result', token: a.token, live: a.live, outcome: 'ok' })).toBe(opened);
    expect(reduceSealPage(opened, { type: 'settled', token: begun.token })).toBe(opened);
    // Back mid-slide reverses; the entering slide's late completion is ignored.
    const back = reduceSealPage(opened, { type: 'back' });
    expect(back.view).toBe('returning');
    expect(reduceSealPage(back, { type: 'settled', token: opened.token })).toBe(back);
    expect(reduceSealPage(back, { type: 'settled', token: back.token }).view).toBe('passage');
  });

  it('a reveal completion for another seal is ignored; its own is taken once', () => {
    const begun = run(initialSealPage(live('r')), { type: 'begin' });
    const a = begun.attempt!;
    const opened = run(begun, { type: 'result', token: a.token, live: a.live, outcome: 'ok' }, { type: 'settled', token: begun.token + 1 });
    expect(opened.view).toBe('journal');
    expect(reduceSealPage(opened, { type: 'revealed', seal: live('else') })).toBe(opened);
    const done = reduceSealPage(opened, { type: 'revealed', seal: live('r') });
    expect(done.revealPending).toBe(false);
    expect(holdsPriorBands(done)).toBe(false);
    expect(reduceSealPage(done, { type: 'revealed', seal: live('r') })).toBe(done);
  });
});

describe('interruptions, Back and reopening', () => {
  const opened = () => {
    const begun = run(initialSealPage(live('r')), { type: 'begin' });
    const a = begun.attempt!;
    return reduceSealPage(begun, { type: 'result', token: a.token, live: a.live, outcome: 'ok' });
  };

  it('a tab switch, sheet or background mid-slide lands the journal, keeps the reveal for when it shows, drops the offer', () => {
    const s = reduceSealPage(opened(), { type: 'interrupt' });
    expect(s.view).toBe('journal');
    expect(s.revealPending).toBe(true);
    expect(s.offerPending).toBe(false);
    expect(journalVisible(s, false)).toBe(false);
    expect(journalVisible(s, true)).toBe(true);
  });

  it('reduced motion lands at once: the slide settles in the same visit, with no timer', () => {
    const s = opened();
    expect(reduceSealPage(s, { type: 'settled', token: s.token }).view).toBe('journal');
  });

  it('Back returns to the sealed row; reopening shows the journal with no second reveal or offer', () => {
    const journal = run(opened(), { type: 'settled', token: opened().token });
    const back = run(journal, { type: 'back' });
    expect(back.returnTo).toBe('sealed');
    expect(back.revealPending).toBe(false);
    expect(back.offerPending).toBe(false);
    const passage = run(back, { type: 'settled', token: back.token });
    expect(passage.view).toBe('passage');
    expect(sealRowFrozen(passage)).toBe(false);
    const reopened = run(passage, { type: 'open' });
    expect(reopened.view).toBe('entering');
    expect(reopened.fresh).toBeNull();
    expect(holdsPriorBands(reopened)).toBe(false);
    expect(sealRowFrozen(reopened)).toBe(false);
    expect(reopened.offerPending).toBe(false);
  });

  it('Read again and a Read reselect return to the passage opening', () => {
    const s = run(opened(), { type: 'back', to: 'opening' });
    expect(s.view).toBe('returning');
    expect(s.returnTo).toBe('opening');
    expect(sealPageKey(s)).toBe('passage');
  });

  it('the offer is consumed once, and a competing interruption consumes it too', () => {
    const s = opened();
    expect(s.offerPending).toBe(true);
    const used = reduceSealPage(s, { type: 'offerConsumed' });
    expect(used.offerPending).toBe(false);
    expect(reduceSealPage(used, { type: 'offerConsumed' })).toBe(used);
  });

  it('a new day on the journal starts over on the passage', () => {
    const s = reduceSealPage(run(opened(), { type: 'settled', token: opened().token }), { type: 'live', live: live('r', '2026-12-16') });
    expect(s.view).toBe('passage');
    expect(s.fresh).toBeNull();
  });
});

describe('the held bands are the ones the reveal weaves over: no drift of the old bands', () => {
  let nextId = 1;
  const ev = (date: string, chapter: number, range: [number, number], sitting = 0): WeaveEvent => ({
    id: nextId++,
    ts: Date.parse(`${date}T06:52:00Z`),
    tz_offset: 0,
    local_date: date,
    book: 'james',
    chapter,
    sitting,
    verse_first: range[0],
    verse_last: range[1],
  });
  const reveal = (events: WeaveEvent[], day: string, chapter: number) => {
    const target = { day, book: 'james', chapter };
    const journal = journalSnapshot(events, target, canon);
    if (journal.status !== 'ready') throw new Error('no journal');
    const prior = priorCoverage(events, target, canon)!;
    const history = replayFromSnapshot(journal.weave, chapter);
    const { prev, next, chapter: rising } = stepWeave(history, sealStart(history, prior), { before: prior, chapter });
    return { prior, final: journal.weave, prev, next, r: revealOf(prev, next, chapter, rising) };
  };

  it('James 3 after two dawn chapters (the plates): the held frame is chapters 1–2, and only chapter 3 rises', () => {
    const events = [ev('2026-12-13', 1, [1, 27]), ev('2026-12-14', 2, [1, 26]), ev(DAY, 3, [1, 18])];
    const { prior, final, prev, r } = reveal(events, DAY, 3);
    expect(prev).toBe(prior);
    expect(prior.chapters.map((c) => c.chapter)).toEqual([1, 2]);
    expect(final.chapters.map((c) => c.chapter)).toEqual([1, 2, 3]);
    // The earlier bands are the same threads, in the same light, before and after.
    expect(final.chapters.slice(0, 2)).toEqual(prior.chapters);
    expect(r?.band).toBe(3);
  });

  it('a part sitting: the first part stays put and only the new verses rise', () => {
    const events = [ev(DAY, 1, [1, 13], 0), ev(DAY, 1, [14, 27], 1)];
    const { prior, final, r } = reveal(events, DAY, 1);
    expect(prior.chapters[0].covered).toEqual(final.chapters[0].covered.slice(0, 13));
    expect(prior.chapters[0].light).toEqual(final.chapters[0].light?.slice(0, 13));
    const cut = (13 / 27) * 760;
    for (let p = 0.05; p < 1; p += 0.05) {
      for (const at of fellRuns(r!, p).flat()) expect(at.x).toBeGreaterThan(cut - 1);
    }
  });

  it('after days away the held frame shows the open warp up to the seal’s day, mended by the seal', () => {
    const events = [ev('2026-12-10', 1, [1, 27]), ev(DAY, 2, [1, 26])];
    const { prior, final } = reveal(events, DAY, 2);
    expect(prior.repairs?.some((rep) => rep.open)).toBe(true);
    expect(final.repairs?.some((rep) => rep.open)).toBe(false);
    expect(final.repairs?.some((rep) => !rep.open)).toBe(true);
  });

  it('the first seal of a book holds bare warp; a day with no seal of this passage holds nothing', () => {
    const events = [ev(DAY, 1, [1, 27])];
    expect(priorCoverage(events, { day: DAY, book: 'james', chapter: 1 }, canon)).toMatchObject({ book: 'james', chapters: [] });
    expect(priorCoverage(events, { day: '2026-12-16', book: 'james', chapter: 1 }, canon)).toBeNull();
  });

  it('reads the real log: a session seal’s prior is every earlier seal', async () => {
    const { db, log, text } = await setup('2026-12-14');
    await useSession.getState().seal(db, log, text, '2026-12-14');
    const day2 = '2026-12-15';
    setSessionClock(() => Date.parse(`${day2}T12:00:00Z`));
    const log2 = new Log({ db, buildSha: 'test-sha', now: () => Date.parse(`${day2}T12:00:00Z`) });
    await useSession.getState().load(db, log2, text, day2);
    const { book, chapter } = useSession.getState();
    await useSession.getState().seal(db, log2, text, day2);
    const prior = priorCoverage(readWeaveEvents(db), { day: day2, book, chapter }, canon);
    expect(prior?.chapters.length).toBe(1);
    expect(db.all("SELECT * FROM events WHERE type = 'seal'")).toHaveLength(2);
  });
});

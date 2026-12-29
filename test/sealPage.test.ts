import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Log } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { readWeaveEvents, type WeaveEvent } from '../src/log/tapestry';
import {
  OFFER_AFTER_DRAWN_MS,
  SEAL_PAGES,
  coverageBefore,
  dueLine,
  journalRows,
  offerDecision,
  sealEndState,
  type OfferInputs,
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
} from '../src/read/sealPage';
import { setSessionClock, useSession } from '../src/state/session';
import { journalSnapshot, type Canon } from '../src/tapestry/history';
import { replayFromSnapshot, sealStart, stepWeave } from '../src/tapestry/replay';
import { fellRuns, revealOf } from '../src/tapestry/reveal';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import type { TextProvider, Verse } from '../src/text/provider';
import { openTestDb } from './util/testDb';
import type { SqlDb } from '../src/log/db';
import { deriveDayRow, meta } from '../src/log/log';
import { loadSealPickState, savePick } from '../src/log/tapestry';
import { eligibleChoices } from '../src/tapestry/choices';
import { BundledProvider } from '../src/text';
import type { BundledBible } from '../src/text/provider';
import { paneDrawn, restingPlaceAt, type RunShape } from '../src/ui/pageMotion';
import { CLOTH_MAX_WIDTH, offerSheetWidth, offerThumbSize } from '../src/read/journalLayout';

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

// ── seal-flow S04 ──────────────────────────────────────────────────────────

describe('S04 carry-in 1: exactly one Read page is drawn at rest, never none (pageMotion paneDrawn)', () => {
  const W = 390;
  const at = (key: 'passage' | 'journal'): RunShape => ({ from: -1, to: -1, sign: 1, settled: SEAL_PAGES.indexOf(key), gen: 0, start: 0 });
  const drawn = (f: { key: string; previous: string | null; pair: string; started: string }) =>
    SEAL_PAGES.filter((id) => paneDrawn(id, { ...f, holdIncoming: true }));

  /**
   * The frames SlideSection passes through for one page change: the commit that
   * changes the key (the old page is still `previous`), then the pair (fresh
   * slides start two frames later), its frames, and rest.
   */
  function framesOf(from: string, to: string, still: boolean, fresh: boolean) {
    if (from === to) return [{ key: to, previous: null, pair: '', started: '' }];
    const pair = `${from}>${to}`;
    if (still) return [{ key: to, previous: from, pair: '', started: '' }, { key: to, previous: null, pair: '', started: '' }];
    return [
      { key: to, previous: from, pair: '', started: '' },
      ...(fresh ? [{ key: to, previous: to, pair, started: '' }] : []),
      { key: to, previous: to, pair, started: pair },
      { key: to, previous: null, pair: '', started: '' },
    ];
  }

  it('through a seal, Back, the reopen and Read again, in motion and landed', () => {
    for (const still of [false, true]) {
      let page = initialSealPage(live('r1', DAY));
      const states: SealPageState[] = [page];
      page = run(page, { type: 'begin' });
      states.push(page);
      page = run(page, { type: 'result', token: page.attempt!.token, live: page.attempt!.live, outcome: 'ok' });
      states.push(page);
      page = run(page, { type: 'settled', token: page.token });
      states.push(page);
      page = run(page, { type: 'back' });
      states.push(page);
      page = run(page, { type: 'settled', token: page.token });
      states.push(page);
      page = run(page, { type: 'open' });
      states.push(page);
      page = run(page, { type: 'settled', token: page.token });
      states.push(page);
      page = run(page, { type: 'back', to: 'opening' });
      states.push(page);
      page = run(page, { type: 'settled', token: page.token });
      states.push(page);
      for (let i = 1; i < states.length; i++) {
        const before = sealPageKey(states[i - 1]);
        const now = sealPageKey(states[i]);
        const frames = framesOf(before, now, still, states[i].view === 'entering');
        for (const f of frames) {
          const shown = drawn(f);
          expect(shown.length, `${still ? 'landed' : 'sliding'} ${states[i].view} ${JSON.stringify(f)}`).toBeGreaterThan(0);
          if (f.pair === '' && f.previous === null) expect(shown).toEqual([now]);
          // A page arriving from hidden is never drawn before its frames begin.
          if (f.pair !== '' && f.started !== f.pair) expect(shown).toEqual([before]);
        }
      }
    }
  });

  it('at rest every page sits at the origin, so a pose re-applied from mount can never move the shown page', () => {
    for (const key of SEAL_PAGES) {
      for (const id of SEAL_PAGES) {
        const me = SEAL_PAGES.indexOf(id);
        // Live at rest, and as mounted with Read on the passage (the journal pane's mount-time pose).
        expect(restingPlaceAt(me, at(key), W, 1)).toBe(0);
        expect(restingPlaceAt(me, at('passage'), W, 0)).toBe(0);
      }
    }
    // A running pair is still placed by the shared position (forward: −Wu and W(1−u)).
    const sliding: RunShape = { from: 0, to: 1, sign: 1, settled: 1, gen: 1, start: 0 };
    expect(restingPlaceAt(0, sliding, W, 0.5)).not.toBe(0);
    expect(restingPlaceAt(1, sliding, W, 0)).toBe(W);
  });

  it('Read keeps its pair in SlideSection with a rest style, so it rests at the origin and holds the arriving page', () => {
    const src = readFileSync(join(__dirname, '..', 'src', 'ui', 'PageSlide.tsx'), 'utf8');
    expect(src).toMatch(/return props\.restStyle !== undefined \? <KeptSection \{\.\.\.props\} \/> : <ShownSection \{\.\.\.props\} \/>;/);
    expect(src).toMatch(/const drawn = paneDrawn\(id, \{ key: shown \? id : '', previous: wasShown\.current \? id : null, pair, started, holdIncoming: true \}\);/);
    expect(src).toMatch(/<SlidePane slide=\{slide\} id=\{id\} restAtOrigin style=\{styles\.keptPane\} pointerEvents="box-none" collapsable=\{false\}>/);
    expect(src).toMatch(/const x = restAtOrigin \? restingPlaceAt\(me, r, w, t\) : placeAt\(me, r, w, t\);/);
    const flow = readFileSync(join(__dirname, '..', 'src', 'read', 'Read.tsx'), 'utf8');
    expect(flow.match(/<SlideSection slide=\{pages\} id="(passage|journal)" shown=\{pageKey === '\1'\} restStyle=\{styles\.paneAway\}/g)?.length).toBe(2);
  });
});

describe('S04: the one verse offer (offerDecision)', () => {
  const ready: OfferInputs = {
    armed: true,
    sameGeneration: true,
    view: 'journal',
    active: true,
    competing: false,
    artwork: true,
    journal: 'ready',
    pick: 'ready',
    choices: 4,
    woven: true,
    reduced: false,
    sealRevealEnded: true,
    replaying: false,
    drawn: null,
  };

  it('shows once the settled journal has its facts and this seal\'s reveal has ended', () => {
    expect(offerDecision(ready)).toEqual({ kind: 'show', delayMs: 0 });
  });

  it('waits while the journal slides in, loads, or the reveal runs or is paused', () => {
    expect(offerDecision({ ...ready, view: 'entering' }).kind).toBe('wait');
    expect(offerDecision({ ...ready, journal: 'loading', pick: 'loading' }).kind).toBe('wait');
    expect(offerDecision({ ...ready, pick: 'loading' }).kind).toBe('wait');
    expect(offerDecision({ ...ready, sealRevealEnded: false }).kind).toBe('wait');
    expect(offerDecision({ ...ready, armed: false }).kind).toBe('wait');
    // A replay started (or paused) after the reveal: never covered by the offer, even reduced.
    expect(offerDecision({ ...ready, replaying: true }).kind).toBe('wait');
    expect(offerDecision({ ...ready, replaying: true, reduced: true, drawn: true }).kind).toBe('wait');
  });

  it('a replay\'s completion never stands in for the seal\'s own reveal', () => {
    // DismissalZone: only done('seal') / the seal run ending sets sealRevealEnded.
    const zone = readFileSync(join(__dirname, '..', 'src', 'read', 'DismissalZone.tsx'), 'utf8');
    expect(zone).toMatch(/setReplayStatus\('complete'\);\s*\/\/[^\n]*\n\s*if \(mode === 'seal'\) setSealRunEnded\(true\);/);
    expect(zone).toMatch(/sealRevealEnded: sealRunEnded,/);
    expect(zone).not.toMatch(/revealOver\(/);
  });

  it('is spent unshown on exit, a competing sheet, no art, a failed read, no lawful choice or a stale generation', () => {
    expect(offerDecision({ ...ready, sameGeneration: false })).toEqual({ kind: 'consume', reason: 'stale' });
    expect(offerDecision({ ...ready, active: false })).toEqual({ kind: 'consume', reason: 'exit' });
    expect(offerDecision({ ...ready, view: 'returning' })).toEqual({ kind: 'consume', reason: 'exit' });
    expect(offerDecision({ ...ready, view: 'passage' })).toEqual({ kind: 'consume', reason: 'exit' });
    expect(offerDecision({ ...ready, competing: true })).toEqual({ kind: 'consume', reason: 'conflict' });
    expect(offerDecision({ ...ready, artwork: false })).toEqual({ kind: 'consume', reason: 'no-art' });
    expect(offerDecision({ ...ready, journal: 'failed' })).toEqual({ kind: 'consume', reason: 'failed' });
    expect(offerDecision({ ...ready, pick: 'failed' })).toEqual({ kind: 'consume', reason: 'failed' });
    expect(offerDecision({ ...ready, choices: 0 })).toEqual({ kind: 'consume', reason: 'no-match' });
    // Artwork off is spent even before the journal loads: no dead invitation.
    expect(offerDecision({ ...ready, artwork: false, journal: 'loading', view: 'entering' }).kind).toBe('consume');
  });

  it('under reduced motion waits for the finished cloth, then leaves it a moment', () => {
    const reduced = { ...ready, reduced: true, sealRevealEnded: false };
    expect(offerDecision({ ...reduced, drawn: null }).kind).toBe('wait');
    expect(offerDecision({ ...reduced, drawn: true })).toEqual({ kind: 'show', delayMs: OFFER_AFTER_DRAWN_MS });
    expect(offerDecision({ ...reduced, drawn: false })).toEqual({ kind: 'show', delayMs: 0 });
  });

  it('through the page model: one offer per fresh seal, none for a reopen, gone after Back or an interruption', () => {
    let page = initialSealPage(live('r1', DAY));
    page = run(page, { type: 'begin' });
    page = run(page, { type: 'result', token: page.attempt!.token, live: page.attempt!.live, outcome: 'ok' });
    const at = (p: SealPageState): OfferInputs => ({ ...ready, armed: p.offerPending, view: p.view });
    expect(offerDecision(at(page)).kind).toBe('wait'); // entering
    page = run(page, { type: 'settled', token: page.token });
    expect(offerDecision(at(page)).kind).toBe('show');
    page = run(page, { type: 'offerConsumed' });
    expect(offerDecision(at(page)).kind).toBe('wait');
    // Back and reopen: no second offer.
    page = run(page, { type: 'back' }, { type: 'settled', token: page.token + 1 }, { type: 'open' });
    page = run(page, { type: 'settled', token: page.token });
    expect(page.view).toBe('journal');
    expect(offerDecision(at(page)).kind).toBe('wait');
    // A fresh seal interrupted mid-slide (tab loss, a sheet): spent, never shown later.
    let other = initialSealPage(live('r2', DAY));
    other = run(other, { type: 'begin' });
    other = run(other, { type: 'result', token: other.attempt!.token, live: other.attempt!.live, outcome: 'ok' }, { type: 'interrupt' });
    expect(other.offerPending).toBe(false);
    expect(offerDecision(at(other)).kind).toBe('wait');
    // A refused or already-sealed result arms nothing.
    for (const outcome of ['refused', 'already'] as const) {
      let p = initialSealPage(live('r3', DAY));
      p = run(p, { type: 'begin' });
      p = run(p, { type: 'result', token: p.attempt!.token, live: p.attempt!.live, outcome });
      expect(p.offerPending).toBe(false);
    }
  });
});

describe('S04: the daily close (journalRows)', () => {
  const day = { bookEnd: false, canWriteHeadnote: true, tapestries: true, artwork: true, memory: true };

  it('an ordinary day: headnote, My tapestries, a positive due count, then Read again last', () => {
    expect(journalRows({ ...day, dueCount: undefined })).toEqual(['headnote', 'tapestries', 'readAgain']);
    expect(journalRows({ ...day, dueCount: 0 })).toEqual(['headnote', 'tapestries', 'readAgain']);
    expect(journalRows({ ...day, dueCount: 1 })).toEqual(['headnote', 'tapestries', 'due', 'readAgain']);
    expect(journalRows({ ...day, dueCount: 3 })).toEqual(['headnote', 'tapestries', 'due', 'readAgain']);
    expect(journalRows({ ...day, dueCount: Number.NaN })).not.toContain('due');
    expect(dueLine(1)).toBe('1 card due');
    expect(dueLine(3)).toBe('3 cards due');
    for (const dueCount of [undefined, 0, 1, 3]) {
      const rows = journalRows({ ...day, dueCount });
      expect(rows[rows.length - 1]).toBe('readAgain');
      for (const bookEndOnly of ['contents', 'next', 'overview'] as const) expect(rows).not.toContain(bookEndOnly);
    }
  });

  it('artwork off (E13) and no headnote leave the text close; no Memory link without a way there', () => {
    expect(journalRows({ ...day, artwork: false, dueCount: 0 })).toEqual(['headnote', 'readAgain']);
    expect(journalRows({ ...day, canWriteHeadnote: false, dueCount: 2 })).toEqual(['tapestries', 'due', 'readAgain']);
    expect(journalRows({ ...day, memory: false, dueCount: 2 })).not.toContain('due');
  });

  // end-of-book S03, story 9: under "You finished James", Contents, the headnote,
  // the question, BibleProject's overview, then Read again. No verses to learn, no Go to Memory.
  it("a book's end: Contents, headnote, the next book, the overview, then Read again", () => {
    const end = { ...day, bookEnd: true };
    for (const dueCount of [undefined, 0, 3]) {
      expect(journalRows({ ...end, dueCount })).toEqual(['contents', 'headnote', 'next', 'overview', 'readAgain']);
    }
    expect(journalRows({ ...end, canWriteHeadnote: false, dueCount: 3 })).toEqual(['contents', 'next', 'overview', 'readAgain']);
    expect(journalRows({ ...end, artwork: false, tapestries: false, memory: false, dueCount: 0 })).toEqual(['contents', 'headnote', 'next', 'overview', 'readAgain']);
  });
});

// The plates' James 3 (pictures.html Picture contract): two earlier chapters at dawn, James 3 at 6:52 am.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const WEB_BIBLE: BundledBible = require('../assets/bible/web.json');

describe('S04: skip, choose, replace, remove and a failed choice never touch the seal', { timeout: 60_000 }, () => {
  const sealCount = (db: SqlDb) => db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE type = 'seal'`)?.n ?? 0;
  const pickCount = (db: SqlDb) => db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE type = 'tapestry_pick'`)?.n ?? 0;

  async function james3() {
    const db = openTestDb();
    migrate(db);
    let nowMs = Date.UTC(2026, 11, 13, 6, 40);
    const log = new Log({ db, buildSha: 'test-sha', now: () => nowMs });
    meta.set(db, 'current_book', 'james');
    meta.set(db, 'current_chapter', '3');
    meta.set(db, 'current_sitting', '0');
    meta.set(db, 'next_book', '1peter');
    meta.set(db, 'book_started_local_date', '2026-12-13');
    for (const [day, ch] of [['2026-12-13', 1], ['2026-12-14', 2]] as const) {
      const ids = bundledVerseIds('james', ch);
      nowMs = Date.parse(`${day}T06:40:00Z`);
      log.write({ type: 'seal', book: 'james', chapter: ch, sitting: 0, before_nudge: 1, verses_count: ids.length, verse_first: ids[0], verse_last: ids[ids.length - 1] });
      deriveDayRow(db, log, day);
    }
    nowMs = Date.parse(`${DAY}T06:52:00Z`);
    setSessionClock(() => nowMs);
    const text = new BundledProvider(WEB_BIBLE);
    await useSession.getState().load(db, log, text, DAY);
    expect(useSession.getState().chapter).toBe(3);
    return { db, log, text };
  }

  it('the real savePick sequence after a real seal: one seal throughout', async () => {
    const { db, log, text } = await james3();
    const start = initialSealPage(live());
    const { page, outcome } = await sealThrough(start, () => useSession.getState().seal(db, log, text, DAY, { readingId: useSession.getState().readingId }));
    expect(outcome).toBe('ok');
    expect(page.offerPending).toBe(true);
    const seals = sealCount(db);
    expect(seals).toBe(3);
    const target = { day: DAY, book: 'james', chapter: 3 };
    const choicesOf = () => {
      const state = loadSealPickState(db, canon, target)!;
      const choices = eligibleChoices({
        book: 'james',
        chapter: 3,
        sittingIds: state.sittingIds,
        range: state.expectedSeal.range,
        scene: state.preChoiceScene,
        reservations: state.preChoiceReservations,
        coveredInPanel: state.coveredInPanel,
      });
      return { state, choices };
    };
    const first = choicesOf();
    // The plates' offers (D01): flag here if the eligible set ever differs from James 3:4, 3:5, 3:7, 3:12.
    expect(first.choices.map((c) => c.verse)).toEqual([4, 5, 7, 12]);
    // Read in another translation: the same lawful verses, quoted from WEB and labelled so.
    const translated = eligibleChoices({
      book: 'james',
      chapter: 3,
      sittingIds: first.state.sittingIds,
      range: first.state.expectedSeal.range,
      scene: first.state.preChoiceScene,
      reservations: first.state.preChoiceReservations,
      coveredInPanel: first.state.coveredInPanel,
      activeTranslation: 'niv',
    });
    expect(translated.map((c) => c.verse)).toEqual([4, 5, 7, 12]);
    expect(translated.every((c) => c.showSourceLabel && c.excerpt === first.choices.find((f) => f.verse === c.verse)!.excerpt)).toBe(true);
    const ids = first.choices.map((c) => c.verse);
    const choice = (v: number) => first.choices.find((c) => c.verse === v)!;

    // Skip: nothing written; the offer is spent.
    let p = run(page, { type: 'settled', token: page.token }, { type: 'offerConsumed' });
    expect(p.offerPending).toBe(false);
    expect(pickCount(db)).toBe(0);

    // Reopen from the caption, add the ship (D03).
    const ship = savePick(db, log, first.state.expectedSeal, first.state.latestPickId, ids, 4, choice(4).previewKey, { canon });
    expect(ship.ok && ship.status).toBe('saved');
    expect(sealCount(db)).toBe(seals);

    // A failed write keeps the seal and the sheet's retry (D10); the retry saves the songbird (D05).
    const s2 = choicesOf();
    const flaky: SqlDb = Object.create(db);
    flaky.tx = () => {
      throw new Error('disk full');
    };
    const bird = s2.choices.find((c) => c.verse === 7)!;
    const failed = savePick(flaky, log, s2.state.expectedSeal, s2.state.latestPickId, s2.choices.map((c) => c.verse), 7, bird.previewKey, { canon });
    expect(failed.ok).toBe(false);
    expect(sealCount(db)).toBe(seals);
    expect(pickCount(db)).toBe(1);
    const retried = savePick(db, log, s2.state.expectedSeal, s2.state.latestPickId, s2.choices.map((c) => c.verse), 7, bird.previewKey, { canon });
    expect(retried.ok && retried.status).toBe('saved');
    expect(loadSealPickState(db, canon, target)!.currentPick?.verse).toBe(7);
    expect(sealCount(db)).toBe(seals);

    // Remove (D04's Remove): the plain coast again (D02).
    const s3 = choicesOf();
    const removed = savePick(db, log, s3.state.expectedSeal, s3.state.latestPickId, [], null, null, { canon });
    expect(removed.ok && removed.status).toBe('removed');
    expect(loadSealPickState(db, canon, target)!.currentPick).toBeNull();
    expect(sealCount(db)).toBe(seals);

    // Read again and a replay change no page state into a second seal or offer.
    p = run(p, { type: 'back', to: 'opening' });
    p = run(p, { type: 'settled', token: p.token });
    expect(p.view).toBe('passage');
    expect(p.offerPending).toBe(false);
    p = run(p, { type: 'open' });
    p = run(p, { type: 'settled', token: p.token }, { type: 'revealed', seal: live() });
    expect(p.offerPending).toBe(false);
    expect(p.revealPending).toBe(false);
    // A second seal of the same reading is refused as already sealed.
    const again = await useSession.getState().seal(db, log, text, DAY, { readingId: useSession.getState().readingId });
    expect(again.ok).toBe(false);
    expect(sealCount(db)).toBe(seals);
  });
});

describe('S04 device round: the end state under reduced motion, and the offer sheet on a tablet', () => {
  it('the end state waits for the reveal to begin, and under reduced motion for the finished cloth', () => {
    const base = { revealBegun: true, reduced: false, fresh: true, woven: true, clothDrawn: false };
    expect(sealEndState({ ...base, revealBegun: false })).toBe(false);
    expect(sealEndState(base)).toBe(true);
    expect(sealEndState({ ...base, reduced: true })).toBe(false);
    expect(sealEndState({ ...base, reduced: true, clothDrawn: true })).toBe(true);
    // A reopen, artwork off or no hanging: at once.
    expect(sealEndState({ ...base, reduced: true, fresh: false })).toBe(true);
    expect(sealEndState({ ...base, reduced: true, woven: false })).toBe(true);
  });

  it('E10: a 560 pt sheet on a 768 pt tablet (the 540 pt cloth plus its margins); the whole window on a phone', () => {
    expect(offerSheetWidth(390)).toBe(390);
    expect(offerSheetWidth(360)).toBe(360);
    expect(offerSheetWidth(768)).toBe(CLOTH_MAX_WIDTH + 20);
    expect(offerThumbSize(390)).toEqual({ width: 104, height: 74 });
    expect(offerThumbSize(360)).toEqual({ width: 104, height: 74 });
    const tablet = offerThumbSize(offerSheetWidth(768));
    expect(tablet.width).toBeGreaterThan(140);
    expect(tablet.width).toBeLessThanOrEqual(156);
    expect(tablet.height / tablet.width).toBeCloseTo(74 / 104, 2);
  });
});

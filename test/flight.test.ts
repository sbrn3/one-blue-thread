// page-transitions S04 — the swallow's flight and its thread, pure.
// S05 adds the chapter page's loop over a real resolveChapter and ChainedProvider.
import { describe, expect, it } from 'vitest';
import { ChainedProvider, resolveChapter, type ChapterResult, type TextProvider, type Verse } from '../src/text/provider';
import { migrate } from '../src/log/schema';
import { openTestDb } from './util/testDb';
import {
  CHAPTER_SHOW_MS,
  CHAPTER_SPEAK_MS,
  CHAPTER_STATUS,
  CHAPTER_VIEW_H,
  chapterArt,
  chapterReveal,
  chapterStatus,
  loadChapterAttempt,
  CYCLE_S,
  FLIGHT_START,
  HANDOFF_AFTER_MS,
  OTHER_POSES,
  STAGES,
  STOPS,
  VIEW_H,
  VIEW_W,
  WING_POSES,
  amountOf,
  attemptVisibleMs,
  beginAttempt,
  billOf,
  departureAt,
  flightAt,
  flightStage,
  guideStops,
  handsOff,
  phaseAt,
  placeFlight,
  poseAt,
  stopOf,
  swallowPaths,
  threadPath,
  track,
  type FlightEvent,
  type FlightState,
} from '../src/ui/flight';
import { tokens } from '../src/ui/tokens';

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);

function run(events: [number, FlightEvent][], from: FlightState = FLIGHT_START): FlightState {
  return events.reduce((s, [attempt, e]) => flightStage(s, attempt, e), from);
}

describe('the preview\'s drawing, ported (mockup wingPoses, otherPoses, stages)', () => {
  it('keeps seven near and seven far wing poses and the eight beat positions', () => {
    expect(WING_POSES).toHaveLength(7);
    expect(OTHER_POSES).toHaveLength(7);
    for (const p of WING_POSES) expect(p).toHaveLength(16);
    for (const p of OTHER_POSES) expect(p).toHaveLength(14);
    expect(STAGES).toEqual([0, 0.125, 0.23, 0.45, 0.57, 0.765, 0.88, 1]);
  });

  it('passes through every pose at its beat position and closes the loop on the first', () => {
    for (let i = 0; i < 7; i++) {
      const near = poseAt(WING_POSES, STAGES[i]);
      near.forEach((v, j) => expect(v).toBeCloseTo(WING_POSES[i][j], 9));
    }
    const end = poseAt(WING_POSES, 1);
    end.forEach((v, j) => expect(v).toBeCloseTo(WING_POSES[0][j], 9));
    const endFar = poseAt(OTHER_POSES, 1);
    endFar.forEach((v, j) => expect(v).toBeCloseTo(OTHER_POSES[0][j], 9));
  });

  it('moves the wing smoothly: no jump between neighbouring beat positions', () => {
    let prev = poseAt(WING_POSES, 0);
    for (let k = 0.002; k <= 1; k += 0.002) {
      const next = poseAt(WING_POSES, k);
      const jump = Math.max(...next.map((v, j) => Math.abs(v - prev[j])));
      expect(jump).toBeLessThan(4);
      prev = next;
    }
  });

  it('matches the cycle token and wraps the loop on the glide pose (smooth cycle boundary)', () => {
    expect(CYCLE_S * 1000).toBe(tokens.motion.flightCycleMs);
    expect(phaseAt(0)).toBe(0);
    expect(phaseAt(CYCLE_S - 1e-6)).toBe(0);
    // Two different wingbeats, then glides, as in the preview.
    expect(phaseAt(0.735)).toBeCloseTo(0.5, 6);
    expect(phaseAt(1.6)).toBe(0);
    expect(phaseAt(2.44)).toBeCloseTo(0.5, 6);
    // Across the wrap the bird's pose stays continuous.
    const before = flightAt(185 + CYCLE_S * 1000 - 1, false, false);
    const after = flightAt(185 + CYCLE_S * 1000 + 1, false, false);
    expect(Math.abs(before.x - after.x)).toBeLessThan(1);
    expect(Math.abs(before.y - after.y)).toBeLessThan(1);
    expect(Math.abs(before.phase - after.phase)).toBeLessThan(0.01);
  });

  it('starts on the #94 mark: the glide pose at 1.5 scale, centred, before the flight begins', () => {
    const p = placeFlight(0, 0, false, false);
    expect(p).toMatchObject({ t: 0, phase: 0, x: 380, y: 353, scale: 1.5, reveal: 0 });
    expect(Math.abs(p.pitch) + Math.abs(p.tail)).toBe(0);
  });
});

describe('finite geometry inside the view box', () => {
  const samples = Array.from({ length: 241 }, (_, i) => i * 50); // 0..12 s

  it('draws finite paths for every frame, launch and chapter, with any amount and exit', () => {
    for (const small of [false, true]) {
      for (const ms of samples) {
        for (const amount of [0, 1 / 3, 2 / 3, 1]) {
          const p = placeFlight(ms, amount, small, false, amount === 1 ? 0.5 : 0);
          const s = swallowPaths(p);
          const th = threadPath(p, small, amount);
          for (const d of [s.far, s.body, s.near, s.farCuts, s.bodyCuts, s.nearCuts, th.d]) {
            const n = numbers(d);
            expect(n.length).toBeGreaterThan(0);
            expect(n.every(Number.isFinite)).toBe(true);
          }
          expect(Number.isFinite(th.width) && th.width > 0).toBe(true);
          expect(s.farCutAlpha).toBeGreaterThanOrEqual(0);
          expect(s.nearCutAlpha).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('keeps the bird and its loop inside the 760 × 710 box at launch', () => {
    for (const ms of samples) {
      for (const amount of STOPS) {
        const p = placeFlight(ms, amount, false, false);
        const pts = [...numbers(swallowPaths(p).near), ...numbers(swallowPaths(p).body), ...numbers(threadPath(p, false, amount).d)];
        for (let i = 0; i < pts.length; i += 2) {
          expect(pts[i]).toBeGreaterThan(-20);
          expect(pts[i]).toBeLessThan(VIEW_W + 20);
          expect(pts[i + 1]).toBeGreaterThan(0);
          expect(pts[i + 1]).toBeLessThan(VIEW_H);
        }
      }
    }
  }, 30_000);

  it('places the line, its stops and the loop where the preview does', () => {
    expect(track(false)).toEqual({ left: 90, right: 670, y: 548, r: 23 });
    expect(track(true)).toEqual({ left: 123, right: 637, y: 367, r: 17 });
    const marks = guideStops(false, 1 / 3);
    [90, 90 + 580 / 3, 90 + 1160 / 3, 670].forEach((x, i) => expect(marks[i].x).toBeCloseTo(x, 9));
    expect(marks.map((m) => m.passed)).toEqual([true, true, false, false]);
    expect(marks.map((m) => m.hidden)).toEqual([false, true, false, false]); // the loop sits on stop 1
    const p = placeFlight(4000, 1 / 3, false, false);
    expect(threadPath(p, false, 1 / 3).knot).toBeCloseTo(90 + 580 / 3, 6);
  });
});

describe('the bill holds the thread', () => {
  it('starts the thread exactly at the bill on every frame', () => {
    for (let ms = 0; ms <= 9000; ms += 37) {
      for (const amount of STOPS) {
        const p = placeFlight(ms, amount, false, false);
        const [bx, by] = billOf(p);
        const [mx, my] = numbers(threadPath(p, false, amount).d);
        expect(mx).toBeCloseTo(bx, 1);
        expect(my).toBeCloseTo(by, 1);
      }
    }
  });

  it('ends the thread at the start of the line once revealed', () => {
    const p = placeFlight(3000, 2 / 3, false, false);
    expect(p.reveal).toBe(1);
    const n = numbers(threadPath(p, false, 2 / 3).d);
    expect(n.slice(-2)).toEqual([90, 548]);
  });

  it('keeps the loose segment moving while a stop holds', () => {
    const a = threadPath(placeFlight(3000, 1 / 3, false, false), false, 1 / 3);
    const b = threadPath(placeFlight(3600, 1 / 3, false, false), false, 1 / 3);
    expect(a.knot).toBe(b.knot);
    expect(a.d).not.toBe(b.d);
  });
});

describe('stages map to stops, and only real steps move the line', () => {
  it('maps finding / opening / preparing / ready to stops 0 / 1 / 2 / 3', () => {
    expect((['finding', 'opening', 'preparing', 'ready'] as const).map(stopOf)).toEqual([0, 1, 2, 3]);
    expect(amountOf({ attempt: 1, stop: 2, failed: false })).toBeCloseTo(2 / 3, 9);
  });

  it('holds a stop for as long as the step holds: no clock advances it', () => {
    const s = run([[1, 'finding'], [1, 'opening']]);
    expect(s.stop).toBe(1);
    // Nothing else is an input: the state is a function of the events alone.
    expect(run([[1, 'finding'], [1, 'opening']])).toEqual(s);
  });

  it('coalesces quick steps on the latest and skips straight to it', () => {
    expect(run([[1, 'finding'], [1, 'preparing']]).stop).toBe(2);
    expect(run([[1, 'ready']]).stop).toBe(3);
  });

  it('never moves back within an attempt', () => {
    expect(run([[1, 'preparing'], [1, 'opening'], [1, 'finding']]).stop).toBe(2);
  });

  it('ignores a step from a superseded attempt; a retry resets the line', () => {
    const first = run([[1, 'finding'], [1, 'opening']]);
    const retry = flightStage(first, 2, 'finding');
    expect(retry).toEqual({ attempt: 2, stop: 0, failed: false });
    expect(flightStage(retry, 1, 'preparing')).toBe(retry); // late first result
    expect(flightStage(retry, 1, 'ready')).toBe(retry);
    expect(beginAttempt(3)).toEqual({ attempt: 3, stop: 0, failed: false });
  });

  it('an error never completes the line and holds where it stopped', () => {
    const failed = run([[1, 'finding'], [1, 'opening'], [1, 'error']]);
    expect(failed).toEqual({ attempt: 1, stop: 1, failed: true });
    expect(flightStage(failed, 1, 'ready')).toBe(failed);
    expect(amountOf(failed)).toBeLessThan(1);
    expect(amountOf({ attempt: 1, stop: 3, failed: true })).toBeLessThan(1);
    // Retry after the failure starts a fresh, unfailed line.
    expect(flightStage(failed, 2, 'opening')).toEqual({ attempt: 2, stop: 1, failed: false });
  });

  it('keeps the flight clock independent of the stage: the same ms draws the same bird at any stop', () => {
    const a = flightAt(2600, false, false);
    expect(flightAt(2600, false, false)).toEqual(a);
    const at0 = placeFlight(2600, 0, false, false);
    const at1 = placeFlight(2600, 1 / 3, false, false);
    expect(at0.phase).toBe(at1.phase);
    expect(at0.tail).toBe(at1.tail);
  });
});

describe('the loop moves forward per attempt', () => {
  it('the loop\'s place on the line rises monotonically as the amount advances', () => {
    let last = -Infinity;
    for (let amount = 0; amount <= 1.0001; amount += 0.01) {
      const k = threadPath(placeFlight(3000, amount, false, false), false, amount).knot;
      expect(k).toBeGreaterThanOrEqual(last);
      last = k;
    }
  });

  it('the bird rides forward with the line up to the last stop', () => {
    const x = (a: number) => placeFlight(3000, a, false, true).x;
    expect(x(1 / 3)).toBeGreaterThan(x(0));
    expect(x(2 / 3)).toBeGreaterThan(x(1 / 3));
    expect(x(1)).toBe(x(2 / 3)); // the preview caps its travel at the last stop
  });
});

describe('reduced motion', () => {
  it('draws one still pose whatever the clock, with the guide fully shown', () => {
    const a = placeFlight(0, 1 / 3, false, true);
    const b = placeFlight(7777, 1 / 3, false, true);
    expect(b).toEqual(a);
    expect(a.phase).toBe(0);
    expect(a.reveal).toBe(1);
    expect(swallowPaths(b)).toEqual(swallowPaths(a));
    expect(threadPath(b, false, 1 / 3)).toEqual(threadPath(a, false, 1 / 3));
  });
});

describe('the hand-off to the reading', () => {
  const ok = { clockMs: 2400, attemptStartMs: 0, reduced: false, artwork: true, active: true, foreground: true, resolvedAttempt: 1, drawnAttempt: 1 };

  it('plays only for a long wait already on screen', () => {
    expect(HANDOFF_AFTER_MS).toBe(1050);
    expect(handsOff(ok)).toBe(true);
    expect(handsOff({ ...ok, clockMs: 1049 })).toBe(false); // a fast load skips it
    expect(handsOff({ ...ok, reduced: true })).toBe(false);
    expect(handsOff({ ...ok, artwork: false })).toBe(false);
    expect(handsOff({ ...ok, active: false })).toBe(false); // hidden Read
    expect(handsOff({ ...ok, foreground: false })).toBe(false);
  });

  it('measures the wait per attempt: a quick Retry after a long first attempt skips it', () => {
    // 14 s of a stalled first attempt, then a Retry that resolves 300 ms later.
    expect(handsOff({ ...ok, clockMs: 14300, attemptStartMs: 14000, resolvedAttempt: 2, drawnAttempt: 2 })).toBe(false);
    expect(handsOff({ ...ok, clockMs: 15100, attemptStartMs: 14000, resolvedAttempt: 2, drawnAttempt: 2 })).toBe(true);
    expect(attemptVisibleMs(100, 400)).toBe(0);
  });

  it('plays only when the resolved attempt is the one the line was drawn for', () => {
    expect(handsOff({ ...ok, resolvedAttempt: 3, drawnAttempt: 2 })).toBe(false);
  });

  it('finishes the last segment in the first 58% of the Slide and carries the page off', () => {
    expect(departureAt(0, 2 / 3)).toEqual({ amount: 2 / 3, exit: 0, shift: 0 });
    expect(departureAt(0.58, 2 / 3).amount).toBeCloseTo(1, 9);
    expect(departureAt(1, 2 / 3)).toEqual({ amount: 1, exit: 1, shift: 1 });
    const mid = departureAt(0.51, 2 / 3);
    expect(mid.amount).toBeGreaterThan(0.95);
    expect(mid.shift).toBeGreaterThan(0.5);
  });

  it('reveals at least half the live reading within ~150 ms of the 570 ms Slide', () => {
    expect(tokens.motion.pageSlideMs).toBe(570);
    expect(departureAt(150 / 570, 0).shift).toBeGreaterThanOrEqual(0.5);
    let last = 0;
    for (let t = 0; t <= 1; t += 0.01) {
      const s = departureAt(t, 0).shift;
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
  });
});

// ── S05: a chapter page's loop ──────────────────────────────────────────
// A model of ChapterPage's load (src/library/ChapterViewer.tsx): the same request
// counter and commits, folded through flightStage as the page folds its steps.

function verseRun(book: string, chapter: number, nums: number[], tag: string): Verse[] {
  return nums.map((verse) => ({ book, chapter, verse, text: `${tag} ${chapter}:${verse}` }));
}

/** Each request parks until the test settles it (test/text.test.ts `parkedProvider`). */
function parked(tag: string, notice: string | null) {
  const calls: { chapter: number; resolve: (v: Verse[]) => void; reject: (e: Error) => void }[] = [];
  const provider: TextProvider = {
    getChapter: (_book, chapter) => new Promise<Verse[]>((resolve, reject) => calls.push({ chapter, resolve, reject })),
    attribution: () => notice,
  };
  const call = (chapter: number) => {
    const c = calls.filter((x) => x.chapter === chapter).shift();
    if (!c) throw new Error(`no parked ${tag} call for ${chapter}`);
    calls.splice(calls.indexOf(c), 1);
    return c;
  };
  return {
    provider,
    serve: (chapter: number) => call(chapter).resolve(verseRun('james', chapter, [1, 2, 3], tag)),
    fail: (chapter: number) => call(chapter).reject(new Error(`${tag} offline`)),
    pending: () => calls.length,
  };
}

const flush = () => new Promise<void>((r) => setImmediate(r));

type Shown = { status: 'loading' } | { status: 'ready'; result: ChapterResult } | { status: 'error' };

function chapterPage(text: TextProvider) {
  const page = { request: 0, state: { status: 'loading' } as Shown, flight: FLIGHT_START, steps: [] as string[] };
  let place = { book: 'james', chapter: 3 };
  const load = () => {
    const mine = ++page.request;
    const { book, chapter } = place;
    page.state = { status: 'loading' };
    return loadChapterAttempt<ChapterResult>({
      attempt: mine,
      ref: `${book}:${chapter}`,
      current: () => mine === page.request,
      resolve: () => resolveChapter(text, book, chapter),
      valid: (r) => r.book === book && r.chapter === chapter && r.verses.length > 0 && r.verses.every((v) => v.book === book && v.chapter === chapter),
      step: (attempt, ref, event) => {
        page.steps.push(`${attempt}:${ref}:${event}`);
        page.flight = flightStage(page.flight, attempt, event, ref);
      },
      ready: (result) => (page.state = { status: 'ready', result }),
      failed: () => (page.state = { status: 'error' }),
    });
  };
  return {
    page,
    open: (book: string, chapter: number) => {
      place = { book, chapter };
      return load();
    },
    retry: () => load(),
    /** Unmount or supersession: the page's effect cleanup. */
    leave: () => void page.request++,
  };
}

describe('a chapter\'s loop follows its own request (S05)', () => {
  it('a quick answer: every step in one turn, ready at the page\'s commit, nothing left to show', async () => {
    const licensed = parked('NIV', 'Licensed notice');
    const p = chapterPage(new ChainedProvider([{ id: 'NIV', provider: licensed.provider }]));
    const done = p.open('james', 3);
    expect(p.page.flight).toMatchObject({ attempt: 1, stop: 1, failed: false, ref: 'james:3' }); // finding coalesced into opening
    licensed.serve(3);
    await done;
    expect(p.page.steps).toEqual(['1:james:3:finding', '1:james:3:opening', '1:james:3:preparing', '1:james:3:ready']);
    expect(p.page.state).toMatchObject({ status: 'ready', result: { source: 'NIV', attribution: 'Licensed notice', chapter: 3 } });
    expect(p.page.flight.stop).toBe(3);
  });

  it('a slow answer holds on opening for as long as the request does', async () => {
    const licensed = parked('NIV', 'Licensed notice');
    const p = chapterPage(new ChainedProvider([{ id: 'NIV', provider: licensed.provider }]));
    const done = p.open('james', 3);
    for (let i = 0; i < 5; i++) await flush();
    expect(p.page.flight.stop).toBe(1);
    expect(chapterStatus(p.page.flight)).toBe('Opening the text…');
    expect(p.page.state.status).toBe('loading');
    licensed.serve(3);
    await done;
    expect(p.page.state.status).toBe('ready');
  });

  it('a failure ends the loop unfinished; Retry starts a fresh line and loads the same chapter', async () => {
    const licensed = parked('NIV', 'Licensed notice');
    const p = chapterPage(new ChainedProvider([{ id: 'NIV', provider: licensed.provider }]));
    const first = p.open('james', 3);
    licensed.fail(3);
    await first.catch(() => undefined);
    await flush();
    expect(p.page.state.status).toBe('error');
    expect(p.page.flight).toMatchObject({ attempt: 1, failed: true });
    expect(amountOf(p.page.flight)).toBeLessThan(1);
    expect(p.page.steps).not.toContain('1:james:3:ready');
    const again = p.retry();
    expect(p.page.flight).toMatchObject({ attempt: 2, stop: 1, failed: false, ref: 'james:3' });
    licensed.serve(3);
    await again;
    expect(p.page.state).toMatchObject({ status: 'ready', result: { chapter: 3, source: 'NIV' } });
  });

  it('a stale answer for the previous chapter, arriving last, moves nothing and commits nothing', async () => {
    const licensed = parked('NIV', 'Licensed notice');
    const p = chapterPage(new ChainedProvider([{ id: 'NIV', provider: licensed.provider }]));
    const james3 = p.open('james', 3);
    const james4 = p.open('james', 4); // Next: the same page, a new reference
    licensed.serve(4);
    await james4;
    expect(p.page.state).toMatchObject({ status: 'ready', result: { chapter: 4 } });
    const after = p.page.flight;
    licensed.serve(3); // late
    await james3;
    expect(p.page.state).toMatchObject({ status: 'ready', result: { chapter: 4 } });
    expect(p.page.flight).toBe(after);
    expect(p.page.steps.filter((s) => s.startsWith('1:') && /preparing|ready/.test(s))).toEqual([]);
  });

  it('a stale step from another reference cannot move the current attempt\'s loop, even with its number', () => {
    const now = beginAttempt(4, 'james:4');
    expect(flightStage(now, 4, 'preparing', 'james:3')).toBe(now);
    expect(flightStage(now, 3, 'ready', 'james:4')).toBe(now);
    expect(flightStage(now, 4, 'preparing', 'james:4').stop).toBe(2);
    // Launch passes no reference and keeps S04's rules.
    expect(flightStage(FLIGHT_START, 1, 'opening')).toEqual({ attempt: 1, stop: 1, failed: false });
  });

  it('a request still pending as the page is left says and commits nothing when it lands', async () => {
    const licensed = parked('NIV', 'Licensed notice');
    const p = chapterPage(new ChainedProvider([{ id: 'NIV', provider: licensed.provider }]));
    const done = p.open('james', 3);
    p.leave();
    licensed.serve(3);
    await done;
    expect(p.page.state.status).toBe('loading');
    expect(p.page.steps).toEqual(['1:james:3:finding', '1:james:3:opening']);
  });

  it('licensed-to-bundled WEB: the verses carry WEB\'s own (empty) notice, never the licensed one, and no false completion first', async () => {
    const licensed = parked('NIV', 'Licensed notice');
    const web = parked('WEB', null);
    const p = chapterPage(new ChainedProvider([{ id: 'NIV', provider: licensed.provider }, { id: 'WEB', provider: web.provider }]));
    const done = p.open('james', 3);
    licensed.fail(3);
    for (let i = 0; i < 3; i++) await flush();
    // The licensed failure fell through to WEB: still one attempt, still waiting, never an error or ready.
    expect(p.page.state.status).toBe('loading');
    expect(p.page.flight).toMatchObject({ attempt: 1, stop: 1, failed: false });
    web.serve(3);
    await done;
    expect(p.page.state).toMatchObject({ status: 'ready', result: { source: 'WEB', attribution: null, chapter: 3 } });
    if (p.page.state.status === 'ready') expect(p.page.state.result.verses.every((v) => v.text.startsWith('WEB'))).toBe(true);
  });

  it('two pages loading at once keep their own source and notice, whichever lands first', async () => {
    const licensed = parked('NIV', 'Licensed notice');
    const chain = new ChainedProvider([
      { id: 'NIV', provider: licensed.provider },
      { id: 'WEB', provider: { getChapter: async (b, c) => verseRun(b, c, [1, 2], 'WEB'), attribution: () => null } },
    ]);
    const a = chapterPage(chain);
    const b = chapterPage(chain);
    const da = a.open('james', 3);
    const db = b.open('james', 4);
    licensed.fail(4);
    await db;
    licensed.serve(3);
    await da;
    expect(a.page.state).toMatchObject({ status: 'ready', result: { source: 'NIV', attribution: 'Licensed notice', chapter: 3 } });
    expect(b.page.state).toMatchObject({ status: 'ready', result: { source: 'WEB', attribution: null, chapter: 4 } });
  });

  it('a result for another chapter is not "preparing": the loop never claims what it did not get', async () => {
    const wrong: TextProvider = { getChapter: async () => verseRun('james', 9, [1], 'X'), attribution: () => null };
    const p = chapterPage(wrong);
    await p.open('james', 3);
    expect(p.page.steps).not.toContain('1:james:3:preparing');
  });

  it('loading a chapter writes nothing: the reading place and the log are unchanged', async () => {
    const db = openTestDb();
    migrate(db);
    const before = { events: db.all('SELECT * FROM events'), meta: db.all('SELECT * FROM meta') };
    const p = chapterPage({ getChapter: async (b, c) => verseRun(b, c, [1, 2], 'WEB'), attribution: () => null });
    await p.open('james', 3);
    expect(db.all('SELECT * FROM events')).toEqual(before.events);
    expect(db.all('SELECT * FROM meta')).toEqual(before.meta);
  });
});

describe('the chapter drawing (S05, mockup Chapter load)', () => {
  it('hides for 150 ms, then speaks at 400 ms with the drawing; one line per real step', () => {
    expect(CHAPTER_SHOW_MS).toBe(150);
    expect(CHAPTER_SPEAK_MS).toBe(400);
    expect(CHAPTER_STATUS).toEqual(['Finding the chapter…', 'Opening the text…', 'Preparing the page…']);
    expect(chapterStatus(beginAttempt(1))).toBe('Finding the chapter…');
    expect(chapterStatus({ attempt: 1, stop: 3, failed: false })).toBe('Preparing the page…');
  });

  it('fades in over 310 ms from the moment it appears; still at once', () => {
    expect(chapterReveal(CHAPTER_SHOW_MS, false)).toBe(0);
    expect(chapterReveal(CHAPTER_SHOW_MS + 310, false)).toBe(1);
    expect(chapterReveal(CHAPTER_SHOW_MS, true)).toBe(1);
  });

  it('is the top 760 × 458 of the box, at most 370 pt wide, full width at 320', () => {
    expect(CHAPTER_VIEW_H).toBe(458);
    expect(chapterArt(390)).toEqual({ width: 370, height: (370 * 458) / 760, statusLift: 14 });
    expect(chapterArt(320).width).toBe(320);
    expect(chapterArt(Number.NaN).width).toBe(0);
  });

  it('keeps the whole arc, the loop and the guide inside the 760 × 458 crop, the departure included', () => {
    for (let ms = CHAPTER_SHOW_MS; ms <= 12000; ms += 50) {
      for (const amount of STOPS) {
        for (const exit of [0, 1]) {
          const p = placeFlight(ms, amount, true, false, exit);
          const pts = [...numbers(swallowPaths(p).near), ...numbers(swallowPaths(p).far), ...numbers(swallowPaths(p).body), ...numbers(threadPath(p, true, amount).d)];
          for (let i = 0; i < pts.length; i += 2) {
            expect(pts[i]).toBeGreaterThan(0);
            expect(pts[i]).toBeLessThan(VIEW_W);
            expect(pts[i + 1]).toBeGreaterThan(0);
            expect(pts[i + 1]).toBeLessThan(CHAPTER_VIEW_H);
          }
        }
      }
    }
  }, 30_000);

  it('sits where the plates put it: the loop on stop 1 while opening, on stop 2 while preparing', () => {
    // chapter.png / chapter-next.png: 4 stops from x 123 to 637 on y 367; the loop on the reached stop.
    const marks = guideStops(true, 1 / 3);
    expect(marks.map((m) => Math.round(m.x))).toEqual([123, 294, 466, 637]);
    expect(marks.map((m) => m.passed)).toEqual([true, true, false, false]);
    expect(marks[1].hidden).toBe(true);
    expect(threadPath(placeFlight(1620, 1 / 3, true, false), true, 1 / 3).knot).toBeCloseTo(123 + 514 / 3, 6);
    expect(threadPath(placeFlight(4550, 2 / 3, true, false), true, 2 / 3).knot).toBeCloseTo(123 + 1028 / 3, 6);
    // The bird rides ahead of the loop, above the line.
    const bird = placeFlight(1620, 1 / 3, true, false);
    expect(bird.y).toBeLessThan(367);
    expect(bird.scale).toBe(0.81);
  });

});

describe('module hygiene', () => {
  it('flight.ts is pure: no React Native, no timers, no randomness', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const src = readFileSync(join(__dirname, '..', 'src', 'ui', 'flight.ts'), 'utf8');
    expect(src).not.toMatch(/from 'react-native'|setTimeout|setInterval|Date\.now|performance\.now|Math\.random/);
    // Every exported geometry function runs on the UI thread.
    for (const name of ['poseAt', 'phaseAt', 'flightAt', 'track', 'guideStops', 'placeFlight', 'mapPoint', 'billOf', 'swallowPaths', 'threadPath', 'departureAt']) {
      expect(src, name).toMatch(new RegExp(`export function ${name}\\([^)]*\\)[^\\n]*\\{\\s*'worklet'`));
    }
  });
});

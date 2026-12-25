import { describe, expect, it } from 'vitest';
import { initialNav, reduceRoute, type NavAction, type NavState } from '../src/state/navigation';
import {
  CONTACT_MAX,
  contactLength,
  ease,
  liveSetting,
  offset,
  placeAt,
  progressAt,
  quadAt,
  ribbonCurve,
  ribbonThread,
  type RunShape,
  warmWait,
  SEAM_PEAK,
  seamAt,
  seamWidth,
  slide,
  slideTracker,
  TAB_ORDER,
  tabCentre,
  type LiveSource,
} from '../src/ui/pageMotion';
import { tokens } from '../src/ui/tokens';

// docs/plans/page-transitions S01: the tab Slide's pure geometry and its
// bookkeeping, driven by the real route reducer. Only committed nav.tab values
// reach the tracker, exactly as EditionShell feeds usePageSlide.

const DAY = '2026-07-14';
const W = 390;

function journey(state: NavState, actions: NavAction[]) {
  const tracker = slideTracker(state.tab, TAB_ORDER);
  const runs: ({ from: string; to: string; sign: number } | null)[] = [];
  let s = state;
  for (const a of actions) {
    const next = reduceRoute(s, a);
    if (next.tab !== s.tab) {
      const run = tracker.change(next.tab, W, false, 1);
      runs.push(run && { from: run.slide.from, to: run.slide.to, sign: run.slide.sign });
      if (run) tracker.done(run.gen);
    }
    s = next;
  }
  return { state: s, runs, tracker };
}

describe('slide: which committed changes move', () => {
  it('moves forward along the ribbon and back against it', () => {
    expect(slide('read', 'library', TAB_ORDER, W, false)).toEqual({ from: 'read', to: 'library', sign: 1, width: W });
    expect(slide('pray', 'memory', TAB_ORDER, W, false)?.sign).toBe(-1);
  });

  it('refuses the same key, the first layout, an invalid width, an unknown key and reduction', () => {
    expect(slide('read', 'read', TAB_ORDER, W, false)).toBeNull();
    expect(slide(null, 'read', TAB_ORDER, W, false)).toBeNull();
    expect(slide(undefined, 'read', TAB_ORDER, W, false)).toBeNull();
    for (const w of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) expect(slide('read', 'pray', TAB_ORDER, w, false)).toBeNull();
    expect(slide('read', 'settings', TAB_ORDER, W, false)).toBeNull();
    expect(slide('read', 'pray', TAB_ORDER, W, true)).toBeNull();
  });
});

describe('offset: the two pages share one eased position', () => {
  it('forward: Read leaves left as Library arrives from the right', () => {
    expect(offset('out', 1, W, 0)).toBeCloseTo(0);
    expect(offset('in', 1, W, 0)).toBeCloseTo(W);
    expect(offset('out', 1, W, 0.5)).toBeCloseTo(-W / 2);
    expect(offset('in', 1, W, 0.5)).toBeCloseTo(W / 2);
    expect(offset('out', 1, W, 1)).toBeCloseTo(-W);
    expect(offset('in', 1, W, 1)).toBeCloseTo(0);
  });

  it('reverse: the page arrives from the left and the old one leaves right', () => {
    expect(offset('in', -1, W, 0)).toBeCloseTo(-W);
    expect(offset('out', -1, W, 0.5)).toBeCloseTo(W / 2);
    expect(offset('in', -1, W, 1)).toBeCloseTo(0);
    expect(offset('out', -1, W, 1)).toBeCloseTo(W);
  });

  it('keeps the pages exactly one width apart, with no gap or overlap, at every frame', () => {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      for (const sign of [1, -1]) expect(offset('in', sign, W, t) - offset('out', sign, W, t)).toBeCloseTo(sign * W);
    }
  });

  it('eases with a cosine: still at both ends, symmetric, never overshooting', () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBeCloseTo(1);
    expect(ease(-1)).toBe(0);
    expect(ease(2)).toBeCloseTo(1);
    for (let i = 0; i <= 10; i++) expect(ease(1 - i / 10)).toBeCloseTo(1 - ease(i / 10));
    expect(ease(0.01)).toBeLessThan(0.001);
  });

  it('a skipped tab never moves: a direct jump offsets only by one width', () => {
    const s = slide('read', 'library', TAB_ORDER, W, false)!;
    expect(Math.abs(offset('in', s.sign, W, 0))).toBe(W);
  });

  it('placeAt: only the pair moves; Memory and Pray stay one width away throughout Read → Library', () => {
    const r: RunShape = { from: 0, to: 3, sign: 1, settled: 3, gen: 4, start: 0 };
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      expect(placeAt(0, r, W, t)).toBeCloseTo(offset('out', 1, W, t));
      expect(placeAt(3, r, W, t)).toBeCloseTo(offset('in', 1, W, t));
      expect(placeAt(1, r, W, t)).toBe(W);
      expect(placeAt(2, r, W, t)).toBe(W);
    }
    // At rest: the settled page at 0, every other page a width away.
    const rest: RunShape = { from: -1, to: -1, sign: 1, settled: 2, gen: 4, start: 0 };
    expect([0, 1, 2, 3].map((me) => placeAt(me, rest, W, 1))).toEqual([W, W, 0, W]);
  });

  it('progressAt: a phase still on an older generation reads as the run start, never a jump', () => {
    const r: RunShape = { from: 3, to: 0, sign: -1, settled: 0, gen: 7, start: 0.7 };
    // The phase written for generation 6 (any point of it) has not caught up yet.
    expect(progressAt(6.3, r)).toBe(0.7);
    expect(progressAt(6.99, r)).toBe(0.7);
    expect(progressAt(7.7, r)).toBeCloseTo(0.7);
    expect(progressAt(7.85, r)).toBeCloseTo(0.85);
    expect(progressAt(8, r)).toBe(1);
    expect(progressAt(9, r)).toBe(1);
  });

  it('the seam is the incoming page edge, crossing the centre halfway', () => {
    expect(seamAt(1, W, 0)).toBeCloseTo(W);
    expect(seamAt(1, W, 0.5)).toBeCloseTo(W / 2);
    expect(seamAt(1, W, 1)).toBeCloseTo(0);
    expect(seamAt(-1, W, 0)).toBeCloseTo(0);
    expect(seamAt(-1, W, 1)).toBeCloseTo(W);
  });

  it('the woven border is 14 pt at its widest and gone at both ends (mockup 285 ms and 570 ms)', () => {
    expect(seamWidth(0)).toBe(0);
    expect(seamWidth(1)).toBe(0);
    expect(seamWidth(0.5)).toBeCloseTo(SEAM_PEAK);
    expect(SEAM_PEAK).toBe(14);
    for (let i = 1; i < 10; i++) expect(seamWidth(i / 10)).toBeLessThanOrEqual(SEAM_PEAK + 1e-9);
    expect(seamWidth(0.25)).toBeCloseTo(seamWidth(0.75));
  });

  it('the ribbon thread runs from the old tab to the new one and fades at both ends', () => {
    const a = tabCentre(0, 4, W, 12, 12);
    const b = tabCentre(3, 4, W, 12, 12);
    expect(a).toBeCloseTo(12 + (W - 24) / 8);
    // Uneven insets (a landscape cutout) pad each side on its own.
    expect(tabCentre(0, 4, W, 40, 12)).toBeCloseTo(40 + (W - 52) / 8);
    expect(tabCentre(3, 4, W, 40, 12)).toBeCloseTo(W - 12 - (W - 52) / 8);
    expect(ribbonThread(a, b, 0)).toEqual({ start: a, end: a, alpha: 0 });
    expect(ribbonThread(a, b, 1).end).toBeCloseTo(b);
    expect(ribbonThread(a, b, 1).alpha).toBeCloseTo(0);
    expect(ribbonThread(a, b, 0.5).alpha).toBeCloseTo(0.72);
  });

  it('the ribbon thread rises a real 3 pt at its middle: the control sits at twice the dip', () => {
    const c = ribbonCurve(100, tokens.passage.ribbon.dip);
    expect(tokens.passage.ribbon.dip).toBe(3);
    const peak = quadAt(c.edge, c.control, c.edge, 0.5);
    expect(c.edge - peak).toBeCloseTo(3);
    // No point of the curve rises past it.
    for (let i = 0; i <= 20; i++) expect(c.edge - quadAt(c.edge, c.control, c.edge, i / 20)).toBeLessThanOrEqual(3 + 1e-9);
    expect(c.d).toBe(`M0 ${c.edge}Q50 ${c.control} 100 ${c.edge}`);
    expect(c.edge - c.control).toBe(6);
  });

  it('the contact thread stays inside its target and is at most 45 pt', () => {
    expect(CONTACT_MAX).toBe(45);
    expect(contactLength(200)).toBe(45);
    expect(contactLength(40)).toBe(26);
    expect(contactLength(10)).toBe(0);
  });

  it('the durations are the approved ones', () => {
    expect(tokens.motion.pageSlideMs).toBe(570);
    expect(tokens.motion.contactMs).toBe(235);
    expect(tokens.motion.flightCycleMs).toBe(5950);
    expect(tokens.motion.threadAdvanceMs).toBe(1160);
  });
});

describe('slideTracker: reducer journeys', () => {
  it('Read → Library → Memory → Back → Read moves each accepted change once, in its direction', () => {
    const { runs, state } = journey(initialNav(DAY), [
      { type: 'tab', tab: 'library' },
      { type: 'tab', tab: 'memory' },
      { type: 'back' },
      { type: 'tab', tab: 'read' },
    ]);
    expect(runs).toEqual([
      { from: 'read', to: 'library', sign: 1 },
      { from: 'library', to: 'memory', sign: -1 },
      { from: 'memory', to: 'library', sign: 1 },
      { from: 'library', to: 'read', sign: -1 },
    ]);
    expect(state.tab).toBe('read');
  });

  it('a reselect never slides', () => {
    const { runs } = journey(initialNav(DAY), [
      { type: 'tab', tab: 'read' },
      { type: 'tab', tab: 'library' },
      { type: 'tab', tab: 'library' },
    ]);
    expect(runs).toEqual([{ from: 'read', to: 'library', sign: 1 }]);
  });

  it("change-book's openShelf (Library twice in one handler) commits one Read → Library slide and lands on the root", () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = reduceRoute(s, { type: 'push', frame: { key: 'book', id: 'JAS' }, generation: s.generation });
    s = reduceRoute(s, { type: 'tab', tab: 'read' });
    expect(s.stacks.library.length).toBeGreaterThan(1);
    const tracker = slideTracker(s.tab, TAB_ORDER);
    // One React batch: both dispatches commit together.
    const committed = reduceRoute(reduceRoute(s, { type: 'tab', tab: 'library' }), { type: 'tab', tab: 'library' });
    const run = tracker.change(committed.tab, W, false, 1);
    expect(run?.slide).toMatchObject({ from: 'read', to: 'library', sign: 1 });
    expect(committed.stacks.library.length).toBe(1);
    // From the Library itself the tab is unchanged: no tab slide at all.
    expect(tracker.change(reduceRoute(committed, { type: 'tab', tab: 'library' }).tab, W, false, 1)).toBeNull();
  });

  it('a refused action (a dirty draft holding the tab) moves nothing until Discard', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'dirty', dirty: true, overlay: true });
    const tracker = slideTracker(s.tab, TAB_ORDER);
    s = reduceRoute(s, { type: 'tab', tab: 'library' });
    expect(s.tab).toBe('read');
    expect(tracker.change(s.tab, W, false, 1)).toBeNull();
    expect(tracker.run).toBeNull();
    s = reduceRoute(s, { type: 'discard' });
    expect(tracker.change(s.tab, W, false, 1)?.slide.to).toBe(s.tab);
  });

  it('a switch during a slide settles the running pair, then slides from the page that was arriving', () => {
    const tracker = slideTracker('read', TAB_ORDER);
    const first = tracker.change('library', W, false, 0)!;
    const second = tracker.change('memory', W, false, 0.4)!;
    expect(second.slide).toMatchObject({ from: 'library', to: 'memory', sign: -1 });
    expect(second.start).toBe(0);
    expect(second.gen).toBeGreaterThan(first.gen);
    // The first run's late completion cannot end the second.
    expect(tracker.done(first.gen)).toBe(false);
    expect(tracker.run).toBe(second);
    expect(tracker.key).toBe('memory');
    expect(tracker.done(second.gen)).toBe(true);
    expect(tracker.run).toBeNull();
  });

  it('going straight back mid-slide reverses from where the pages are, without a jump', () => {
    const tracker = slideTracker('read', TAB_ORDER);
    tracker.change('library', W, false, 0);
    const back = tracker.change('read', W, false, 0.3)!;
    expect(back.slide).toMatchObject({ from: 'library', to: 'read', sign: -1 });
    expect(back.start).toBeCloseTo(0.7);
    // Same positions at the hand-over frame.
    expect(offset('out', -1, W, back.start)).toBeCloseTo(offset('in', 1, W, 0.3));
    expect(offset('in', -1, W, back.start)).toBeCloseTo(offset('out', 1, W, 0.3));
  });

  it('settling (background, resize, reduction, unmount) drops the run and its completion', () => {
    const tracker = slideTracker('read', TAB_ORDER);
    const run = tracker.change('pray', W, false, 0)!;
    tracker.settle();
    expect(tracker.run).toBeNull();
    expect(tracker.done(run.gen)).toBe(false);
    expect(tracker.key).toBe('pray');
  });

  it('under reduction or before the first measurement the change lands with no run', () => {
    const tracker = slideTracker('read', TAB_ORDER);
    expect(tracker.change('library', W, true, 0)).toBeNull();
    expect(tracker.change('memory', 0, false, 0)).toBeNull();
    expect(tracker.key).toBe('memory');
    expect(tracker.run).toBeNull();
  });

  it('a reduction after an interrupted slide leaves no run to finish', () => {
    const tracker = slideTracker('read', TAB_ORDER);
    const first = tracker.change('library', W, false, 0)!;
    expect(tracker.change('pray', W, true, 0.5)).toBeNull();
    expect(tracker.run).toBeNull();
    expect(tracker.done(first.gen)).toBe(false);
  });
});

describe('liveSetting: the OS reduce-motion flag, shared and live', () => {
  function fakeSource() {
    let emit: ((v: boolean) => void) | null = null;
    let resolve: ((v: boolean) => void) | null = null;
    let listens = 0;
    let removes = 0;
    const source: LiveSource = {
      read: () => new Promise<boolean>((r) => (resolve = r)),
      listen(fn) {
        listens += 1;
        emit = fn;
        return { remove: () => void (removes += 1) };
      },
    };
    return {
      source,
      emit: (v: boolean) => emit?.(v),
      resolve: (v: boolean) => resolve?.(v),
      counts: () => ({ listens, removes }),
    };
  }

  it('one platform listener serves every subscriber and goes with the last one', () => {
    const f = fakeSource();
    const live = liveSetting(f.source);
    const a = live.subscribe(() => undefined);
    const b = live.subscribe(() => undefined);
    expect(f.counts()).toEqual({ listens: 1, removes: 0 });
    a();
    expect(f.counts().removes).toBe(0);
    b();
    expect(f.counts()).toEqual({ listens: 1, removes: 1 });
    expect(live.listeners).toBe(0);
  });

  it('follows a live change and tells subscribers', async () => {
    const f = fakeSource();
    const live = liveSetting(f.source);
    let calls = 0;
    live.subscribe(() => (calls += 1));
    f.resolve(false);
    await Promise.resolve();
    expect(live.get()).toBe(false);
    f.emit(true);
    expect(live.get()).toBe(true);
    expect(calls).toBe(2);
  });

  it('a stale first read resolving after a change cannot re-enable motion', async () => {
    const f = fakeSource();
    const live = liveSetting(f.source);
    live.subscribe(() => undefined);
    f.emit(true);
    f.resolve(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(live.get()).toBe(true);
  });

  it('a read resolving after the last subscriber left changes nothing', async () => {
    const f = fakeSource();
    const live = liveSetting(f.source);
    const off = live.subscribe(() => undefined);
    off();
    f.resolve(true);
    await Promise.resolve();
    expect(live.get()).toBeNull();
  });
});

describe('settling always poses the committed tab (S01 device check, HIGH)', () => {
  // The same bookkeeping usePageSlide does, without React: `at` is its rest run.
  const at = (key: string): RunShape => ({ from: -1, to: -1, sign: 1, settled: TAB_ORDER.indexOf(key as never), gen: 0, start: 0 });
  function viewport(initial: string) {
    const tracker = slideTracker(initial, TAB_ORDER);
    let run = at(initial);
    let phase = 0;
    return {
      tracker,
      change(to: string, reduce: boolean) {
        const current = tracker.run;
        const next = tracker.change(to, W, reduce, current ? Math.min(1, Math.max(0, phase - current.gen)) : 1);
        if (!next) run = at(to);
        else {
          run = { from: TAB_ORDER.indexOf(next.slide.from as never), to: TAB_ORDER.indexOf(next.slide.to as never), sign: next.slide.sign, settled: TAB_ORDER.indexOf(to as never), gen: next.gen, start: next.start };
          phase = next.gen + next.start;
        }
      },
      advance(t: number) {
        if (tracker.run) phase = tracker.run.gen + t;
      },
      settle() {
        tracker.settle();
        run = at(tracker.key);
      },
      poses: () => TAB_ORDER.map((_, me) => placeAt(me, run, W, progressAt(phase, run))),
    };
  }

  it('background mid-slide, return, then a reduction change: Library at 0, every other page a width away', () => {
    const v = viewport('read');
    v.change('library', false);
    v.advance(300 / 570);
    expect(v.poses()[0]).toBeLessThan(0); // Read is leaving
    v.settle(); // HOME
    expect(v.poses()).toEqual([W, W, W, 0]);
    v.settle(); // back to the foreground
    expect(v.poses()).toEqual([W, W, W, 0]);
    v.settle(); // reduce motion turns on (the app's toggle or the OS)
    expect(v.poses()).toEqual([W, W, W, 0]);
    // A late phase from the cancelled run moves nothing.
    v.advance(1);
    expect(v.poses()).toEqual([W, W, W, 0]);
    // The next change under reduction lands at once.
    v.change('read', true);
    expect(v.poses()).toEqual([0, W, W, W]);
  });

  it('a reduction mid-slide lands on the destination at once', () => {
    const v = viewport('read');
    v.change('library', false);
    v.advance(0.5);
    v.settle();
    expect(v.poses()).toEqual([W, W, W, 0]);
    expect(v.tracker.run).toBeNull();
  });
});

describe('warmWait: the Library mounts offscreen only into a quiet moment (S01 recheck D)', () => {
  const Q = 1500;
  it('waits out the quiet after the last touch, and every touch restarts it', () => {
    expect(warmWait(10_000, 0, Q)).toBe(0);
    expect(warmWait(10_000, 9_000, Q)).toBe(500);
    expect(warmWait(10_000, 10_000, Q)).toBe(Q);
    // Repeated taps every 300 ms from launch never let it in.
    let last = 0;
    for (let t = 0; t <= 6_000; t += 300) {
      last = t;
      expect(warmWait(t + 299, last, Q)).toBeGreaterThan(0);
    }
    expect(warmWait(last + Q, last, Q)).toBe(0);
  });

  it('a touch timestamp ahead of the clock never yields a wait past the quiet', () => {
    expect(warmWait(1_000, 1_200, Q)).toBe(Q);
  });
});

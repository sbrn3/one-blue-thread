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

// ── S02: Library and Pray stacks ────────────────────────────────────────
// A model of StackSlide's bookkeeping, fed only committed NavState values
// from the real reducer, as EditionShell feeds Library and Pray.

import { onBack, type Frame, type Tab } from '../src/state/navigation';
import {
  frameIdentity,
  frameMove,
  ghostAt,
  GHOST_WAIT,
  NO_PLACES,
  ruleAt,
  ruleTarget,
  spansWrapped,
  stackChange,
  stackPlaces,
  stackTop,
  sameRun,
  keyboardState,
  typingNow,
  topSerial,
  type StackConditions,

} from '../src/ui/pageMotion';

type Move = { from: number; to: number; sign: number; kind: string } | null;

function stackHost(tab: Tab, first: NavState, exitable: (f: Frame) => boolean = () => true) {
  let places = stackPlaces(NO_PLACES, first.stacks[tab]);
  let frames = first.stacks[tab];
  let wasActive = first.tab === tab;
  const moves: Move[] = [];
  return {
    get places() {
      return places;
    },
    moves,
    commit(s: NavState, extra: Partial<StackConditions> = {}) {
      const next = stackPlaces(places, s.stacks[tab]);
      const active = s.tab === tab;
      if (next !== places) {
        const c: StackConditions = { active, wasActive, blocked: false, reduce: false, typing: false, width: W, ...extra };
        const prevTop = topSerial(places, frames.length);
        const top = topSerial(next, s.stacks[tab].length);
        if (prevTop !== top) moves.push(stackChange(places, frames, next, s.stacks[tab], c, exitable));
      }
      places = next;
      frames = s.stacks[tab];
      wasActive = active;
      return moves[moves.length - 1];
    },
  };
}

const gen0 = (s: NavState) => s.generation;
const push = (s: NavState, frame: Frame): NavState => reduceRoute(s, { type: 'push', frame, generation: gen0(s) });

describe('frameMove: depth and the top identity decide the direction (S02)', () => {
  const top = (frames: Frame[]) => stackTop(frames);
  const lib: Frame = { key: 'library' };
  const book: Frame = { key: 'book', id: 'jas' };

  it('push forward, pop back, replace forward, same top nothing', () => {
    expect(frameMove(top([lib]), top([lib, book]), true)).toEqual({ kind: 'push', sign: 1 });
    expect(frameMove(top([lib, book]), top([lib]), true)).toEqual({ kind: 'pop', sign: -1 });
    expect(frameMove(top([lib, { key: 'chapter', id: 'a' }]), top([lib, { key: 'chapter', id: 'b' }]), true)).toEqual({ kind: 'replace', sign: 1 });
    expect(frameMove(top([lib, book]), top([lib, book]), true)).toBeNull();
  });

  it('an anchor or a refresh is never a move; inactive or no previous stack lands', () => {
    expect(frameMove(top([lib, book]), top([lib, { ...book, anchor: 'row:3' }]), true)).toBeNull();
    expect(frameIdentity({ key: 'book', id: 'jas' })).toBe(frameIdentity({ key: 'book', id: 'jas', anchor: 'x' } as Frame));
    expect(frameMove(top([lib]), top([lib, book]), false)).toBeNull();
    expect(frameMove(null, top([lib]), true)).toBeNull();
  });
});

describe('stackPlaces: two lanes per depth, one serial per page (S02)', () => {
  it('keeps a page in place, gives a replacement the other lane and a new serial', () => {
    const a = stackPlaces(NO_PLACES, [{ key: 'library' }, { key: 'chapter', id: '1' }]);
    expect(stackPlaces(a, [{ key: 'library' }, { key: 'chapter', id: '1' }])).toBe(a);
    const b = stackPlaces(a, [{ key: 'library' }, { key: 'chapter', id: '2' }]);
    expect(b.slots[0]).toBe(a.slots[0]);
    expect(b.slots[1].lane).not.toBe(a.slots[1].lane);
    expect(b.slots[1].serial).not.toBe(a.slots[1].serial);
  });

  it('a pop empties the depth but keeps its lane, so the next page there never shares the leaving image’s lane', () => {
    const a = stackPlaces(NO_PLACES, [{ key: 'library' }, { key: 'book', id: 'jas' }]);
    const popped = stackPlaces(a, [{ key: 'library' }]);
    expect(popped.slots).toHaveLength(2);
    expect(popped.slots[1]).toMatchObject({ identity: null, lane: a.slots[1].lane });
    expect(topSerial(popped, 1)).toBe(a.slots[0].serial);
    const again = stackPlaces(popped, [{ key: 'library' }, { key: 'book', id: 'jas' }]);
    expect(again.slots[1].lane).not.toBe(a.slots[1].lane);
    expect(again.slots[1].serial).not.toBe(a.slots[1].serial);
  });

  it('is pure: the same input from the same places gives equal places', () => {
    const frames: Frame[] = [{ key: 'pray' }, { key: 'prayers', id: 'all' }];
    expect(stackPlaces(NO_PLACES, frames)).toEqual(stackPlaces(NO_PLACES, frames));
  });
});

describe('Library journeys through the real reducer (S02 demo)', () => {
  it('Library → Books → James → chapter → Back twice: forward, forward, back, back', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'library' });
    const host = stackHost('library', s);
    s = push(s, { key: 'book', id: 'jas' });
    expect(host.commit(s)).toMatchObject({ sign: 1, kind: 'push' });
    s = push(s, { key: 'chapter', id: 'browse:jas:3' });
    expect(host.commit(s)).toMatchObject({ sign: 1, kind: 'push' });
    s = onBack(s).state;
    expect(host.commit(s)).toMatchObject({ sign: -1, kind: 'pop' });
    s = onBack(s).state;
    expect(host.commit(s)).toMatchObject({ sign: -1, kind: 'pop' });
    expect(s.stacks.library).toEqual([{ key: 'library' }]);
  });

  it('the next chapter replaces forward, and Back then skips it', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = push(push(s, { key: 'book', id: 'jas' }), { key: 'chapter', id: 'a' });
    const host = stackHost('library', s);
    s = reduceRoute(s, { type: 'replace', frame: { key: 'chapter', id: 'b' }, generation: s.generation });
    expect(host.commit(s)).toMatchObject({ sign: 1, kind: 'replace' });
    s = onBack(s).state;
    expect(host.commit(s)).toMatchObject({ sign: -1, kind: 'pop' });
    expect(s.stacks.library.map((f) => f.key)).toEqual(['library', 'book']);
  });

  it('reselecting the Library tab returns to the root, back', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = push(push(s, { key: 'book', id: 'jas' }), { key: 'chapter', id: 'a' });
    const host = stackHost('library', s);
    s = reduceRoute(s, { type: 'tab', tab: 'library' });
    expect(host.commit(s)).toMatchObject({ sign: -1, kind: 'pop' });
  });

  it('a book opened from Read (tab switch and push together) animates only the outer switch', () => {
    let s = initialNav(DAY);
    const host = stackHost('library', s);
    s = reduceRoute(s, { type: 'tab', tab: 'library' });
    s = push(s, { key: 'book', id: 'jas' });
    expect(host.commit(s)).toBeNull();
  });

  it('change-book openShelf from Read lands; from the Library it slides back to the root', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = push(s, { key: 'book', id: 'jas' });
    s = reduceRoute(s, { type: 'tab', tab: 'read' });
    const host = stackHost('library', s);
    // EditionRoot openShelf: tab library (not there yet), then tab library again (reselect to root), one commit.
    s = reduceRoute(reduceRoute(s, { type: 'tab', tab: 'library' }), { type: 'tab', tab: 'library' });
    expect(s.stacks.library).toEqual([{ key: 'library' }]);
    expect(host.commit(s)).toBeNull();
    s = push(s, { key: 'book', id: 'mrk' });
    expect(host.commit(s)).toMatchObject({ kind: 'push' });
    s = reduceRoute(s, { type: 'tab', tab: 'library' });
    expect(host.commit(s)).toMatchObject({ sign: -1, kind: 'pop' });
  });

  it('a stale generation and a hidden change never move; an outer slide, reduction or focused field lands', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'library' });
    const host = stackHost('library', s);
    const stale = reduceRoute(reduceRoute(s, { type: 'day', day: '2026-07-15' }), { type: 'push', frame: { key: 'book', id: 'jas' }, generation: s.generation });
    expect(stale.stacks.library).toHaveLength(1);
    expect(host.commit(stale)).toBeUndefined();
    s = stale;
    s = push(s, { key: 'book', id: 'jas' });
    expect(host.commit(s, { blocked: true })).toBeNull();
    s = push(s, { key: 'chapter', id: 'a' });
    expect(host.commit(s, { reduce: true })).toBeNull();
    s = onBack(s).state;
    expect(host.commit(s, { typing: true })).toBeNull();
    s = onBack(s).state;
    expect(host.commit(s, { width: 0 })).toBeNull();
  });

  it('a reading that can hold its headnote editor never leaves as an image: that Back lands', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'library' });
    s = push(s, { key: 'chapter', id: 'history:2026-07-01' });
    const host = stackHost('library', s, (f) => f.id?.startsWith('history:') !== true);
    s = onBack(s).state;
    expect(host.commit(s)).toBeNull();
    // Going in still slides: the page arriving is live.
    s = push(s, { key: 'chapter', id: 'history:2026-07-01' });
    expect(host.commit(s)).toMatchObject({ kind: 'push' });
  });
});

describe('Pray journeys and the dirty form (S02 demo)', () => {
  const form = (f: Frame) => f.key !== 'prayer';

  it('Pray → All prayer points → Back slides forward then back', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'pray' });
    const host = stackHost('pray', s, form);
    s = push(s, { key: 'prayers', id: 'all' });
    expect(host.commit(s)).toMatchObject({ sign: 1 });
    s = onBack(s).state;
    expect(host.commit(s)).toMatchObject({ sign: -1 });
  });

  it('a dirty form asks first: Keep editing changes nothing, Discard lands at once', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'pray' });
    const host = stackHost('pray', s, form);
    s = push(s, { key: 'prayer', id: 'new' });
    expect(host.commit(s)).toMatchObject({ kind: 'push' });
    s = reduceRoute(s, { type: 'dirty', dirty: true });
    s = onBack(s).state;
    expect(s.confirm).toBe('discard');
    host.commit(s);
    s = reduceRoute(s, { type: 'stay' });
    host.commit(s);
    expect(host.moves).toHaveLength(1);
    expect(s.stacks.pray.at(-1)?.key).toBe('prayer');
    s = onBack(s).state;
    s = reduceRoute(s, { type: 'discard' });
    expect(s.stacks.pray).toEqual([{ key: 'pray' }]);
    expect(host.commit(s)).toBeNull();
  });

  it('a hidden Pray never moves its stack (a held discard pops the form as another tab shows)', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'pray' });
    s = push(s, { key: 'prayers', id: 'all' });
    const host = stackHost('pray', s, form);
    s = reduceRoute(s, { type: 'tab', tab: 'read' });
    expect(host.commit(s)).toBeUndefined();
    s = reduceRoute(s, { type: 'tab', tab: 'pray' });
    s = reduceRoute(s, { type: 'tab', tab: 'pray' }); // reselect to root, in the commit that shows it
    expect(host.commit(s)).toBeNull();
  });
});

describe('ghostAt: the leaving image follows its run and never outlives it (S02 inert exit)', () => {
  const run = (from: number, to: number, sign: number, gen = 1): RunShape => ({ from, to, sign, settled: to, gen, start: 0 });
  const rest = (settled: number): RunShape => ({ from: -1, to: -1, sign: 1, settled, gen: 0, start: 0 });

  it('slides out on the shared position, matching the page it uncovers', () => {
    const r = run(5, 3, -1);
    for (const t of [0, 0.25, 0.5, 0.75]) {
      const g = ghostAt(5, r, W, t, false, 0);
      expect(g.done).toBe(false);
      expect(g.x).toBeCloseTo(placeAt(5, r, W, t), 6);
      expect(g.x - placeAt(3, r, W, t)).toBeCloseTo(W, 6); // side by side, no gap or overlap
    }
    expect(ghostAt(5, r, W, 1, true, 9).done).toBe(true);
  });

  it('holds where it was drawn only while the run is unwritten, up to GHOST_WAIT frames (review L2)', () => {
    expect(ghostAt(5, rest(5), W, 0, false, 0, true)).toEqual({ x: 0, done: false, seen: false });
    // A busy JS thread on a replace: still waiting well past the old 4 frames.
    expect(ghostAt(5, rest(5), W, 0, false, 12, true).done).toBe(false);
    expect(GHOST_WAIT).toBeGreaterThanOrEqual(30);
    expect(ghostAt(5, rest(5), W, 0, false, GHOST_WAIT, true).done).toBe(true);
    // Once the run is rewritten (a landing names another page), it ends at once, however early.
    expect(ghostAt(5, rest(5), W, 0, false, 0, false).done).toBe(true);
    // Reversed mid-push: it was arriving, and holds its pose there until the reverse run names it.
    const arriving = run(3, 5, 1);
    expect(ghostAt(5, arriving, W, 0.4, false, 1, true).x).toBeCloseTo(placeAt(5, arriving, W, 0.4), 6);
  });

  it('sameRun tells a rewrite from the run the image began under', () => {
    const a = run(5, 3, -1, 4);
    expect(sameRun(a, { ...a })).toBe(true);
    expect(sameRun(a, { ...a, gen: 5 })).toBe(false);
    expect(sameRun(rest(5), rest(3))).toBe(false);
  });

  it('ends at once on a settle, another run or a cancel after it was seen', () => {
    expect(ghostAt(5, rest(3), W, 0, false, 0).done).toBe(true);
    expect(ghostAt(5, run(3, 2, -1, 2), W, 0.1, true, 3).done).toBe(true);
    expect(ghostAt(5, rest(5), W, 0, true, 1).done).toBe(true);
  });
});

describe('the section rule follows measured labels (S02 MovingRule)', () => {
  it('has no target until the selected label is measured, then its span', () => {
    expect(ruleTarget([], 0)).toBeNull();
    expect(ruleTarget([{ x: 20, width: 46 }, undefined], 1)).toBeNull();
    expect(ruleTarget([{ x: 20, width: 46 }, { x: 0, width: 0 }], 1)).toBeNull();
    expect(ruleTarget([{ x: 20, width: 46 }, { x: 110, width: 80 }], 1)).toEqual({ x: 110, width: 80 });
  });

  it('detects wrapped rows only when two finite y values differ by more than 4 pt (accessibility S02, #145)', () => {
    expect(spansWrapped([])).toBe(false);
    expect(spansWrapped([{ x: 20, width: 46 }, { x: 110, width: 80 }])).toBe(false);
    expect(spansWrapped([{ x: 20, y: 0, width: 46 }])).toBe(false);
    expect(spansWrapped([{ x: 20, y: 0, width: 46 }, { x: 110, y: 4, width: 80 }])).toBe(false);
    expect(spansWrapped([{ x: 20, y: 0, width: 46 }, { x: 110, y: 4.1, width: 80 }])).toBe(true);
    expect(spansWrapped([{ x: 20, y: 0, width: 46 }, undefined, { x: 20, y: 48, width: 60 }])).toBe(true);
    expect(spansWrapped([{ x: 20, y: Number.NaN, width: 46 }, { x: 20, y: 12, width: 60 }])).toBe(false);
    expect(spansWrapped([{ x: 20, y: Number.POSITIVE_INFINITY, width: 46 }, { x: 20, y: 12, width: 60 }])).toBe(false);
    expect(spansWrapped([{ x: 20, y: Number.NEGATIVE_INFINITY, width: 46 }, { x: 20, y: 12, width: 60 }])).toBe(false);
  });

  it('ruleTarget returns null when spans wrap across rows, and keeps returning the selected span on one row', () => {
    const oneRow = [
      { x: 20, y: 0, width: 46 },
      { x: 90, y: 2, width: 80 },
      { x: 190, y: 0, width: 52 },
    ];
    expect(ruleTarget(oneRow, 1)).toEqual({ x: 90, y: 2, width: 80 });

    const wrapped = [
      { x: 20, y: 0, width: 90 },
      { x: 130, y: 0, width: 120 },
      { x: 20, y: 52, width: 96 },
      { x: 140, y: 52, width: 130 },
    ];
    expect(ruleTarget(wrapped, 0)).toBeNull();
    expect(ruleTarget(wrapped, 3)).toBeNull();
  });

  it('travels on the page ease: the ends exact, halfway in the middle', () => {
    const a = { x: 20, width: 46 };
    const b = { x: 300, width: 80 };
    expect(ruleAt(a, b, 0)).toEqual(a);
    expect(ruleAt(a, b, 1)).toEqual(b);
    const mid = ruleAt(a, b, 0.5);
    expect(mid.x).toBeCloseTo(160, 6);
    expect(mid.width).toBeCloseTo(63, 6);
    expect(ruleAt(a, b, 0.25).x).toBeCloseTo(20 + 280 * ease(0.25), 6);
  });
});



describe('typing: only the keyboard or a mounted focused field counts (S02 device X1, review M1)', () => {
  function fakeKeyboard() {
    const fns: Record<string, Set<() => void>> = { keyboardDidShow: new Set(), keyboardDidHide: new Set() };
    return {
      emit: (e: 'keyboardDidShow' | 'keyboardDidHide') => fns[e].forEach((f) => f()),
      listeners: () => fns.keyboardDidShow.size + fns.keyboardDidHide.size,
      source: { listen: (e: 'keyboardDidShow' | 'keyboardDidHide', fn: () => void) => (fns[e].add(fn), { remove: () => fns[e].delete(fn) }) },
    };
  }

  it('a closed form no longer blocks later Back slides, even with a stale focus record', () => {
    const kb = fakeKeyboard();
    const state = keyboardState(kb.source);
    const off = state.subscribe(() => undefined);
    // Pray › Add a prayer point › the field focused: the keyboard comes up.
    const field = { isConnected: true };
    kb.emit('keyboardDidShow');
    expect(typingNow(state.get(), field)).toBe(true);
    // Back: the form closes, the keyboard goes; RN's focus record may still point at the gone field.
    field.isConnected = false;
    kb.emit('keyboardDidHide');
    expect(typingNow(state.get(), field)).toBe(false);
    // All prayer points → Back then slides, as on a fresh start.
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'pray' });
    s = push(s, { key: 'prayer', id: 'new' });
    const host = stackHost('pray', s, (f) => f.key !== 'prayer');
    s = onBack(s).state;
    host.commit(s, { typing: typingNow(state.get(), field) });
    s = push(s, { key: 'prayers', id: 'all' });
    host.commit(s, { typing: typingNow(state.get(), field) });
    s = onBack(s).state;
    expect(host.commit(s, { typing: typingNow(state.get(), field) })).toMatchObject({ sign: -1, kind: 'pop' });
    off();
    expect(kb.listeners()).toBe(0);
  });

  it('a field still mounted and focused counts with the keyboard down; none, or an unknown node, does not', () => {
    expect(typingNow(false, { isConnected: true })).toBe(true);
    expect(typingNow(false, null)).toBe(false);
    expect(typingNow(false, {})).toBe(false);
    expect(typingNow(true, null)).toBe(true);
  });
});

// ── S03: Settings and Memory pages, replaced in one window ─────────────────
import { closedSettings, reduceSettings, type SettingsAction, type SettingsNav } from '../src/state/navigation';
import {
  memoryPageAt,
  pageChange,
  pageDirection,
  PRIVATE_SETTINGS,
  settingsLeaves,
  settingsPageAt,
  exitBackGuard,
  windowDeparts,
  type BackSource,
  type PageAt,
  type PageConditions,
} from '../src/ui/pageMotion';

/**
 * A page host as PageSwap runs one: each committed page is compared with the
 * last; whether the page being left may leave as an image is what was true at
 * its own last commit, as its `exiting` was set then.
 */
function pageHost(first: PageAt, firstLeaves: boolean, active = true) {
  let prev = first;
  let leaves = firstLeaves;
  let wasActive = active;
  return {
    commit(next: PageAt, nextLeaves: boolean, extra: Partial<PageConditions> = {}, back = false) {
      const c: PageConditions = { active, wasActive, blocked: false, reduce: false, typing: false, leaves, width: W, ...extra };
      const sign = prev.key === next.key ? undefined : pageChange(prev, next, c, back);
      prev = next;
      leaves = nextLeaves;
      wasActive = c.active;
      return sign;
    },
  };
}

/** Settings driven by the real reducer, its pages fed to a host exactly as Knot feeds PageSwap. */
function settingsJourney() {
  let s: SettingsNav = reduceSettings(closedSettings, { type: 'show' });
  const host = pageHost(settingsPageAt(s), settingsLeaves(s));
  return {
    get state() {
      return s;
    },
    act(a: SettingsAction, extra: Partial<PageConditions> = {}) {
      s = reduceSettings(s, a);
      return host.commit(settingsPageAt(s), settingsLeaves(s), { active: s.open, ...extra });
    },
  };
}

describe('pageDirection over presentation keys and depth (S03)', () => {
  it('deeper goes forward, shallower back, the same key or a non-page lands', () => {
    expect(pageDirection({ key: 'index', depth: 0 }, { key: 'length', depth: 1 })).toBe(1);
    expect(pageDirection({ key: 'length', depth: 1 }, { key: 'index', depth: 0 })).toBe(-1);
    expect(pageDirection({ key: 'browse', depth: 1 }, { key: 'browse', depth: 1 })).toBeNull();
    expect(pageDirection({ key: 'passage:1', depth: 2 }, { key: 'passage:2', depth: 2 })).toBe(1);
    expect(pageDirection({ key: 'passage:1', depth: 2 }, { key: 'picker', depth: null })).toBeNull();
    expect(pageDirection({ key: 'picker', depth: null }, { key: 'passage:1', depth: 2 })).toBeNull();
    expect(pageDirection(null, { key: 'index', depth: 0 })).toBeNull();
    // An explicit back sign wins over the depth.
    expect(pageDirection({ key: 'passage:1', depth: 2 }, { key: 'passage:2', depth: 2 }, true)).toBe(-1);
  });

  it('Memory keys ignore the Browse filter, the card content and confirmations; picker and reviews take no part', () => {
    expect(memoryPageAt({ kind: 'home' })).toEqual({ key: 'home', depth: 0 });
    expect(memoryPageAt({ kind: 'browse' })).toEqual({ key: 'browse', depth: 1 });
    expect(memoryPageAt({ kind: 'passage', id: 4 })).toEqual({ key: 'passage:4', depth: 2 });
    expect(memoryPageAt({ kind: 'preview', id: 4 })).toEqual({ key: 'preview:4', depth: 3 });
    for (const kind of ['picker', 'review', 'early']) expect(memoryPageAt({ kind }).depth, kind).toBeNull();
    // Browse All → Paused is one page: no slide.
    const filtered = [{ kind: 'browse', tab: 'all' }, { kind: 'browse', tab: 'paused' }].map(memoryPageAt);
    expect(pageDirection(filtered[0], filtered[1])).toBeNull();
  });
});

describe('Settings pages from accepted reduceSettings values (S03)', () => {
  it('gear → Sitting length → Back: forward, then back to the index with focus on its row', () => {
    const j = settingsJourney();
    expect(settingsPageAt(j.state)).toEqual({ key: 'index', depth: 0 });
    expect(j.act({ type: 'open', page: 'length' })).toBe(1);
    expect(j.act({ type: 'back' })).toBe(-1);
    expect(j.state.focus).toBe('settings:length');
    // Choosing a length commits it (the chip's own handler) and returns to the row as a translation does.
    j.act({ type: 'open', page: 'length' });
    expect(j.act({ type: 'changed' })).toBe(-1);
    expect(j.state).toMatchObject({ page: null, focus: 'settings:length' });
  });

  it('a private page never leaves as an image: Back from it lands; going to it still slides', () => {
    for (const page of PRIVATE_SETTINGS) {
      const j = settingsJourney();
      expect(j.act({ type: 'open', page }), page).toBe(1);
      expect(j.act({ type: 'back' }), page).toBeNull();
    }
    // A translation switch returns to its row at once.
    const j = settingsJourney();
    j.act({ type: 'open', page: 'translation' });
    expect(j.act({ type: 'changed' })).toBeNull();
    expect(j.state.focus).toBe('settings:translation');
  });

  it('a dirty Back asks in place, Keep editing stays, Discard lands without an image of the draft', () => {
    const j = settingsJourney();
    j.act({ type: 'open', page: 'length' }); // a non-private page, to prove the draft alone protects it
    j.act({ type: 'dirty', dirty: true });
    expect(j.act({ type: 'back' })).toBeUndefined(); // the confirmation: same page
    expect(j.state.confirm).toBe('back');
    expect(j.act({ type: 'stay' })).toBeUndefined();
    expect(j.state).toMatchObject({ page: 'length', confirm: null, dirty: true });
    // Back again, then Discard: the page goes, and it held a draft, so nothing of it slides.
    j.act({ type: 'back' });
    expect(j.act({ type: 'discard' })).toBeNull();
    expect(j.state).toMatchObject({ page: null, dirty: false, focus: 'settings:length' });
    // A page that is no longer dirty leaves as usual.
    j.act({ type: 'open', page: 'length' });
    j.act({ type: 'dirty', dirty: true });
    j.act({ type: 'dirty', dirty: false });
    expect(j.act({ type: 'back' })).toBe(-1);
  });

  it('a page opened directly (the backup request) arrives with the window, with no inner slide', () => {
    const s = reduceSettings(closedSettings, { type: 'show', page: 'backup' });
    expect(settingsPageAt(s)).toEqual({ key: 'backup', depth: 1 });
    // The host mounts with the window: there is no previous page to slide from.
    expect(pageDirection(null, settingsPageAt(s))).toBeNull();
  });

  it('a change while the window slides, typing, reduction or an unmeasured window lands', () => {
    for (const extra of [{ blocked: true }, { typing: true }, { reduce: true }, { width: 0 }] as Partial<PageConditions>[]) {
      const j = settingsJourney();
      expect(j.act({ type: 'open', page: 'length' }, extra), JSON.stringify(extra)).toBeNull();
    }
  });

  it('dismiss and reopen: the window slides away only from the index; reopening starts on the index again', () => {
    let s = reduceSettings(closedSettings, { type: 'show' });
    const quiet = { reduce: false, background: false, restoring: false };
    expect(windowDeparts(s, quiet)).toBe(true);
    expect(windowDeparts(s, { ...quiet, reduce: true })).toBe(false);
    expect(windowDeparts(s, { ...quiet, background: true })).toBe(false);
    expect(windowDeparts(s, { ...quiet, restoring: true })).toBe(false);
    // A close from a page (a discarded draft) goes at once.
    s = reduceSettings(s, { type: 'open', page: 'backup' });
    s = reduceSettings(s, { type: 'dirty', dirty: true });
    const before = s;
    s = reduceSettings(s, { type: 'close' });
    expect(s.confirm).toBe('close');
    s = reduceSettings(s, { type: 'discard' });
    expect(s).toEqual(closedSettings);
    expect(windowDeparts(before, quiet)).toBe(false);
    // Reopened: the index, nothing of the page kept, focus on the title.
    s = reduceSettings(s, { type: 'show' });
    expect(s).toMatchObject({ open: true, page: null, focus: 'heading' });
    // A closed window's host is not active: a page change then lands.
    const host = pageHost({ key: 'length', depth: 1 }, true);
    expect(host.commit({ key: 'index', depth: 0 }, true, { active: false })).toBeNull();
  });
});

describe('Memory pages (S03)', () => {
  const page = (kind: string, id?: number) => memoryPageAt({ kind, id });

  it('home → Browse cards → card details → Back → Back slides each way', () => {
    const host = pageHost(page('home'), true);
    expect(host.commit(page('browse'), true)).toBe(1);
    expect(host.commit(page('browse'), true)).toBeUndefined(); // a filter change
    expect(host.commit(page('passage', 3), true)).toBe(1);
    expect(host.commit(page('preview', 3), true)).toBe(1);
    expect(host.commit(page('passage', 3), true)).toBe(-1);
    expect(host.commit(page('browse'), true)).toBe(-1);
    expect(host.commit(page('home'), true)).toBe(-1);
  });

  it('to and from the picker lands; Memory hidden or just shown lands', () => {
    const host = pageHost(page('passage', 3), true);
    expect(host.commit(page('picker'), false)).toBeNull();
    expect(host.commit(page('passage', 3), true)).toBeNull();
    const hidden = pageHost(page('home'), true, false);
    expect(hidden.commit(page('browse'), true)).toBeNull();
    const shown = pageHost(page('home'), true, false);
    expect(shown.commit(page('browse'), true, { active: true })).toBeNull(); // first activation
    expect(shown.commit(page('home'), true, { active: true })).toBe(-1);
  });
});

// ── S03 device fixes ─────────────────────────────────────────────────────
import { paletteName, swapLane, swapPlaceAt } from '../src/ui/pageMotion';

describe('PageSwap placement and lanes (S03 device fixes)', () => {
  const restAt = (settled: number): RunShape => ({ from: -1, to: -1, sign: 1, settled, gen: 0, start: 0 });

  it('a page whose run has not reached the UI thread is drawn at rest when its change lands, so no frame is empty', () => {
    // The old page's rest run is all the UI thread has: the new page (serial 2) still sits at 0.
    expect(swapPlaceAt(2, restAt(1), W, 0, 0)).toBe(0);
    // Once the run arrives, the same place.
    expect(swapPlaceAt(2, restAt(2), W, 0, 0)).toBe(0);
  });

  it('a page that slides waits one width out on its side, then follows the run', () => {
    expect(swapPlaceAt(2, restAt(1), W, 0, 1)).toBe(W);
    expect(swapPlaceAt(2, restAt(1), W, 0, -1)).toBe(-W);
    const run: RunShape = { from: 1, to: 2, sign: 1, settled: 2, gen: 3, start: 0 };
    expect(swapPlaceAt(2, run, W, 0, 1)).toBeCloseTo(W);
    expect(swapPlaceAt(2, run, W, 0.5, 1)).toBeCloseTo(W / 2);
    expect(swapPlaceAt(2, run, W, 1, 1)).toBeCloseTo(0);
  });

  it('consecutive pages take alternate lanes, so the leaving image never shares the live lane', () => {
    for (let serial = 1; serial < 8; serial++) expect(swapLane(serial)).not.toBe(swapLane(serial + 1));
  });

  it('a palette is named by its values, a copy included', () => {
    const night = tokens.light.palette.night;
    expect(paletteName(night)).toBe('night');
    expect(paletteName({ ...night })).toBe('night');
    expect(paletteName({ ...tokens.light.palette.day })).toBe('day');
    expect(paletteName({ ...night, paper: '#000000' })).toBeNull();
  });
});

// ── S03 recheck Q: a stack change that lands draws the page beneath at once ──
describe('a landed stack pop draws the page beneath in the same commit (S03 recheck Q)', () => {
  const restAt = (settled: number): RunShape => ({ from: -1, to: -1, sign: 1, settled, gen: 0, start: 0 });

  it('reduced motion: Library book page → Back lands, and the shelf is at 0 before the UI thread has its run', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'library' });
    const host = stackHost('library', s);
    s = push(s, { key: 'book', id: 'GEN' });
    host.commit(s, { reduce: true });
    const bookSerial = topSerial(host.places, s.stacks.library.length);
    s = onBack(s).state;
    const change = host.commit(s, { reduce: true });
    expect(change).toBeNull(); // lands
    const shelf = topSerial(host.places, s.stacks.library.length);
    // The UI thread still holds the book's rest run for a frame: the shelf (born 0) is drawn at rest, not off screen.
    expect(swapPlaceAt(shelf, restAt(bookSerial), W, 0, 0)).toBe(0);
    // The old placement drew it one width away: the blank frame the device showed.
    expect(placeAt(shelf, restAt(bookSerial), W, 0)).toBe(W);
    // Pages below the top keep their offscreen place (born 1), as placeAt had them.
    expect(swapPlaceAt(bookSerial + 5, restAt(shelf), W, 0, 1)).toBe(W);
  });

  it('a pop that slides brings the page beneath from the left until the run arrives', () => {
    let s = reduceRoute(initialNav(DAY), { type: 'tab', tab: 'library' });
    const host = stackHost('library', s);
    s = push(s, { key: 'book', id: 'GEN' });
    host.commit(s);
    const bookSerial = topSerial(host.places, s.stacks.library.length);
    s = onBack(s).state;
    const change = host.commit(s);
    expect(change).toMatchObject({ sign: -1, kind: 'pop' });
    const shelf = topSerial(host.places, s.stacks.library.length);
    expect(swapPlaceAt(shelf, restAt(bookSerial), W, 0, change!.sign)).toBe(-W);
    const run: RunShape = { from: bookSerial, to: shelf, sign: -1, settled: shelf, gen: 2, start: 0 };
    expect(swapPlaceAt(shelf, run, W, 0, -1)).toBeCloseTo(-W);
  });
});

/** BackHandler as Android runs it: newest listener first, stopping at the first that returns true. */
function backStack() {
  const handlers: (() => boolean)[] = [];
  const source: BackSource = {
    addEventListener(_type, handler) {
      handlers.push(handler);
      return {
        remove() {
          const i = handlers.indexOf(handler);
          if (i >= 0) handlers.splice(i, 1);
        },
      };
    },
  };
  return {
    source,
    handlers,
    /** True when a listener took the press; false when it would reach the activity (the app exits / the tab pops). */
    press: () => [...handlers].reverse().some((h) => h()),
  };
}

describe('hardware Back during the Settings exit (S03 device FAIL B4)', () => {
  it('is swallowed from the close until closed(), then reaches the screen beneath again', () => {
    const back = backStack();
    let beneath = 0;
    back.source.addEventListener('hardwareBackPress', () => {
      beneath += 1;
      return true;
    });
    const guard = exitBackGuard(back.source);
    // Settings closes from the index (windowDeparts): the guard is held for Android's exit.
    const s = reduceSettings(closedSettings, { type: 'show' });
    expect(windowDeparts(s, { reduce: false, background: false, restoring: false })).toBe(true);
    guard.hold();
    expect(back.press()).toBe(true);
    expect(back.press()).toBe(true);
    expect(beneath).toBe(0);
    // closed(): released, and Back belongs to the screen beneath again.
    guard.release();
    expect(guard.held).toBe(false);
    back.press();
    expect(beneath).toBe(1);
  });

  it('never leaks: one listener at most, released by a reopen or unmount, and a second release is harmless', () => {
    const back = backStack();
    const guard = exitBackGuard(back.source);
    guard.hold();
    guard.hold();
    expect(back.handlers).toHaveLength(1);
    // Reopened mid-exit: released (Settings' own Back listener takes over).
    guard.release();
    expect(back.handlers).toHaveLength(0);
    // Closed again, then unmounted (a restore): released, and again is a no-op.
    guard.hold();
    guard.release();
    guard.release();
    expect(back.handlers).toHaveLength(0);
    expect(back.press()).toBe(false);
  });

  it('a re-hold is the newest listener, so it runs before any added since', () => {
    const back = backStack();
    const guard = exitBackGuard(back.source);
    guard.hold();
    let later = 0;
    back.source.addEventListener('hardwareBackPress', () => {
      later += 1;
      return false;
    });
    guard.hold();
    expect(back.press()).toBe(true);
    expect(later).toBe(0);
  });
});

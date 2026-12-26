import type React from 'react';
import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Keyboard, StyleSheet, TextInput, View, useWindowDimensions, type LayoutChangeEvent, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  defineAnimation,
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type AnimationObject,
  type ExitAnimationsValues,
  type LayoutAnimation,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { G, Line, Path } from 'react-native-svg';
import { PAPER as SCENE_PAPER, SHADOW as SCENE_SHADOW, W as SCENE_W } from '../tapestry/scene';
import { useAppearance } from './Appearance';
import { easing, osMotion, useMotion } from './motion';
import { useReaderPalette } from './readerPalette';
import {
  contactLength,
  ease,
  easeOut,
  ghostAt,
  keyboardState,
  NO_PLACES,
  pageChange,
  paletteName,
  swapLane,
  swapPlaceAt,
  placeAt,
  restingPlaceAt,
  paneDrawn,
  stackChange,
  stackPlaces,
  topSerial,
  type FrameLike,
  type Span,
  type StackPlaces,
  progressAt,
  ribbonCurve,
  ruleAt,
  ruleTarget,
  sameRun,
  typingNow,
  ribbonThread,
  SEAM_PEAK,
  seamAt,
  seamWidth,
  slideTracker,
  tabCentre,
  unit,
  type RunShape,
  type SlideTracker,
} from './pageMotion';
import { tokens } from './tokens';

// The Slide (docs/plans/page-transitions S01; mockup `geometry(0)`, `frame`,
// `down` and `release`). Two whole pages move together inside one clipped
// viewport, both from one shared value, so they can never disagree. The
// decoration (a narrow woven border on the seam, a thread along the ribbon)
// only draws over the boundary: it takes no touch, is hidden from screen
// readers and is left out when artwork is off. Input, focus and spoken
// selection belong to the destination from the first frame: the caller's pane
// flags follow the committed key, never the animation, and no animation
// callback navigates.

/**
 * Whether this viewport's pages, or any viewport around it, are sliding now
 * (S02). Nested page motion asks at the moment of its own change and stays
 * still while an outer slide runs. A function, not a value, so a slide never
 * re-renders the pages to tell them.
 */
export const SlideMoving = createContext<() => boolean>(() => false);

/**
 * seal-flow S01 fix (device item 9): whether the PageSwap page this sits in has
 * settled: its slide finished or was settled, or its landing has had a frame. A
 * page moves screen-reader focus only then, so the slide and its leaving image
 * cannot take it back. True outside a PageSwap.
 */
const SwapSettled = createContext(true);
export function useSwapSettled(): boolean {
  return useContext(SwapSettled);
}

/**
 * The viewport's run, for gestures on its pages (S01 recheck E). A drag
 * recognizer measures the finger in its own view's coordinates, so a page
 * sliding under a still finger reads as a drag: the shelf's sideways pull
 * activated and swallowed the tap, and the sky's drag could change the light.
 * A gesture that begins while `isSliding` is true fails at touch-down
 * (`failWhileSliding`), and the tap goes to the Pressable drawn under the finger.
 */
export const SlideRun = createContext<SharedValue<RunShape> | null>(null);

/** Whether a run is moving the pages now. A worklet: gestures ask on the UI thread. */
export function isSliding(run: SharedValue<RunShape> | null): boolean {
  'worklet';
  return run !== null && run.value.from >= 0;
}

export interface PageSlide {
  readonly order: readonly string[];
  readonly run: SharedValue<RunShape>;
  readonly phase: SharedValue<number>;
  readonly width: SharedValue<number>;
  /** Toggled to make every pane write its pose again (see `repose`). */
  readonly pose: SharedValue<number>;
  /** Re-sends every pane's pose to the native views, from the committed key. */
  readonly repose: () => void;
  /** Whether a pair is sliding, and which: read by the viewport's own parts, so a slide never re-renders the caller's pages. */
  readonly moving: MovingFlag;
  readonly measure: (width: number) => void;
}

/** A tiny external store: the caller of usePageSlide never re-renders when a slide starts or ends. */
interface MovingFlag {
  get(): boolean;
  /** The running pair as `from>to` (keys), or '' at rest. */
  pair(): string;
  /** seal-flow S04: the running pair once its frames have begun (a fresh slide waits two frames), or ''. */
  started(): string;
  set(value: boolean, pair?: string): void;
  /** The pair's frames begin now. */
  start(pair: string): void;
  subscribe(fn: () => void): () => void;
}

function movingFlag(): MovingFlag {
  let value = false;
  let named = '';
  let begun = '';
  const fns = new Set<() => void>();
  const tell = () => {
    for (const fn of [...fns]) fn();
  };
  return {
    get: () => value,
    pair: () => named,
    started: () => begun,
    set(v, p = '') {
      const next = v ? p : '';
      if (v === value && next === named) return;
      value = v;
      named = next;
      if (begun !== named) begun = '';
      tell();
    },
    start(p) {
      if (p !== named || begun === p) return;
      begun = p;
      tell();
    },
    subscribe(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
  };
}

/**
 * Slides between the pages of `order` whenever the committed `key` changes.
 * Each accepted change gets a generation; a completion from an older one is
 * ignored. A change during a slide settles the running pair first (going
 * straight back reverses it from where it is instead). Background, a resize,
 * reduced motion, `enabled` turning off and unmount all cancel to the final pose.
 */
export function usePageSlide(
  key: string,
  order: readonly string[],
  enabled: boolean,
  fresh = false,
  blocked: () => boolean = NEVER,
  /** seal-flow S05: a held incoming page (Read's KeptSection) is drawn only once the UI thread has applied the run's start pose. */
  heldStart = false,
): PageSlide {
  const { reduced, ms } = useMotion();
  const { width: windowWidth } = useWindowDimensions();
  const index = useCallback((k: string) => order.indexOf(k), [order]);
  const at = useCallback((k: string): RunShape => ({ from: -1, to: -1, sign: 1, settled: order.indexOf(k), gen: 0, start: 0 }), [order]);
  const made = useRef<SlideTracker | null>(null);
  made.current ??= slideTracker(key, order);
  const tracker = made.current;
  // Until the viewport is measured, a hidden page waits one window width away, as before.
  const width = useSharedValue(windowWidth);
  const measured = useRef(0);
  const phase = useSharedValue(0);
  const run = useSharedValue<RunShape>(at(key));
  // A React commit re-applies an animated view's mount-time style; Reanimated
  // normally re-merges its own latest props over it. On the device, after a
  // slide was settled while backgrounded, a later commit (a reduce-motion
  // change re-renders every pane) restored the mount-time poses instead: Read
  // at 0 with Library chosen (S01 device check). So the at-rest pose is sent
  // again after every commit of the panes: `pose` flips between 0 and 1 and
  // each pane adds a thousandth of a point for it, which forces the write.
  const pose = useSharedValue(0);
  const poseBit = useRef(0);
  const repose = useCallback(() => {
    poseBit.current ^= 1;
    pose.value = poseBit.current;
  }, [pose]);
  const moving = useRef<MovingFlag | null>(null);
  moving.current ??= movingFlag();
  const flag = moving.current;
  const setMoving = flag.set;
  const still = useRef(reduced || !enabled);
  still.current = reduced || !enabled;
  // The destination was mounted by this very change (a first visit): its
  // native views are created on the UI thread right after this commit, and a
  // slide timed from now would spend its frames behind that work (S01 recheck
  // D: "replaces Read in one frame"). Such a slide starts two frames later,
  // its pair already posed at the start, so the whole 570 ms is seen.
  const freshRef = useRef(fresh);
  freshRef.current = fresh;
  const heldStartRef = useRef(heldStart);
  heldStartRef.current = heldStart;
  const pending = useRef<number | null>(null);
  const dropPending = useCallback(() => {
    if (pending.current !== null) cancelAnimationFrame(pending.current);
    pending.current = null;
  }, []);

  // seal-flow S05: the UI thread's word that a held pair's start pose is on screen.
  const beginHeld = useCallback(
    (pair: string, gen: number) => {
      if (tracker.run?.gen !== gen) return; // settled, reversed or replaced meanwhile
      flag.start(pair);
    },
    [tracker, flag],
  );
  const finish = useCallback(
    (gen: number) => {
      if (!tracker.done(gen)) return;
      run.value = at(tracker.key);
      setMoving(false);
    },
    [at, run, tracker],
  );
  // Always lands on the committed key (the tracker's), never a run's own pages,
  // whether or not a pair is still running.
  const settle = useCallback(() => {
    dropPending();
    if (tracker.run) {
      cancelAnimation(phase);
      tracker.settle();
    }
    run.value = at(tracker.key);
    repose();
    setMoving(false);
  }, [at, phase, run, tracker, repose, dropPending]);

  // Before paint, so the pair starts where the pages already are.
  useLayoutEffect(() => {
    if (key === tracker.key) return;
    dropPending();
    const current = tracker.run;
    const progress = current ? unit(phase.value - current.gen) : 1;
    cancelAnimation(phase);
    // S02: a nested viewport lands while an outer one slides (one movement at a time).
    const next = tracker.change(key, measured.current, still.current || blocked() || AppState.currentState === 'background', progress);
    if (!next) {
      run.value = at(key);
      setMoving(false);
      return;
    }
    const g = next.gen;
    // The run carries its own start, so even if a frame shows it before the
    // phase below catches up, the pages are drawn where this run begins.
    run.value = { from: index(next.slide.from), to: index(next.slide.to), sign: next.slide.sign, settled: index(key), gen: g, start: next.start };
    phase.value = g + next.start;
    const duration = Math.max(1, Math.round(ms('pageSlideMs') * (1 - next.start)));
    const pairName = `${next.slide.from}>${next.slide.to}`;
    const time = () => {
      pending.current = null;
      if (tracker.run?.gen !== g) return;
      phase.value = withTiming(g + 1, { duration, easing: easing('linear') }, (finished) => {
        if (finished) runOnJS(finish)(g);
      });
    };
    setMoving(true, pairName);
    // seal-flow S05 (fh1 / s05r origin flash): a held pair's `started` comes from the UI
    // thread, two of its frames after this run was written there, so the incoming page's
    // pose (+W) is on screen before PaneGate draws it. Other slides start as before.
    const begin = () => {
      if (!heldStartRef.current) {
        flag.start(pairName);
        return;
      }
      runOnUI(() => {
        'worklet';
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            runOnJS(beginHeld)(pairName, g);
          });
        });
      })();
    };
    if (freshRef.current && next.start === 0) {
      // A first visit's native views are made right after this commit (S01 recheck D). Two
      // frames, as before S04: the pair begins in the first (a held incoming page is drawn,
      // PaneGate), the timing starts in the second.
      pending.current = requestAnimationFrame(() => {
        pending.current = null;
        if (tracker.run?.gen !== g) return;
        begin();
        pending.current = requestAnimationFrame(time);
      });
    } else {
      begin();
      time();
    }
    // Only a committed key starts a slide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Reduced motion, or the caller turning motion off, lands the running pair.
  useEffect(() => {
    if (reduced || !enabled) settle();
  }, [reduced, enabled, settle]);

  // The OS setting lands it straight from its event, before React re-renders.
  useEffect(
    () =>
      osMotion.subscribe(() => {
        if (osMotion.get()) settle();
      }),
    [settle],
  );

  // Leaving the foreground lands it too, and coming back re-poses the
  // committed page: nothing resumes half-way.
  useEffect(() => {
    const sub = AppState.addEventListener('change', () => settle());
    return () => sub.remove();
  }, [settle]);

  // Unmount (a restore's lock included) leaves no animation running.
  useEffect(
    () => () => {
      dropPending();
      cancelAnimation(phase);
      tracker.settle();
    },
    [phase, tracker, dropPending],
  );

  const measure = useCallback(
    (w: number) => {
      if (measured.current > 0 && w !== measured.current) settle();
      measured.current = w;
      if (w > 0) width.value = w;
    },
    [settle, width],
  );

  return useMemo(
    () => ({ order, run, phase, width, pose, repose, moving: flag, measure }),
    [order, run, phase, width, pose, repose, flag, measure],
  );
}

/**
 * The one clipped viewport: the pages, then the decoration over their seam.
 * `padLeft` and `padRight` are the ribbon's side paddings, so the ribbon thread
 * meets the tab centres. A nested viewport (Library sections, S02) draws the
 * seam without the ribbon thread.
 */
export function SlideLayer({
  slide,
  style,
  padLeft = 0,
  padRight = 0,
  ribbon = true,
  children,
}: {
  slide: PageSlide;
  style?: StyleProp<ViewStyle>;
  padLeft?: number;
  padRight?: number;
  ribbon?: boolean;
  children: React.ReactNode;
}) {
  const { artwork } = useAppearance();
  const [height, setHeight] = useState(0);
  const { measure, repose, moving } = slide;
  // After every commit of the panes (they are this layer's children, so they
  // commit with it), send the at-rest pose again. A running slide writes every frame anyway.
  useEffect(() => {
    if (!moving.get()) repose();
  });
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      measure(e.nativeEvent.layout.width);
      setHeight(e.nativeEvent.layout.height);
    },
    [measure],
  );
  const run = useNestedRun(slide.run);
  const anyMoving = useNestedMoving(moving.get);
  // `children` keep their identity when only this layer re-renders, so the pages do not.
  return (
    <View style={[style, styles.viewport]} onLayout={onLayout} collapsable={false}>
      <SlideRun.Provider value={run}>
        <SlideMoving.Provider value={anyMoving}>{children}</SlideMoving.Provider>
      </SlideRun.Provider>
      {artwork ? (
        <SlideEdge run={slide.run} phase={slide.phase} width={slide.width} count={slide.order.length} ribbon={ribbon} padLeft={padLeft} padRight={padRight} height={height} />
      ) : null}
    </View>
  );
}

const NEVER = () => false;

/**
 * The run gestures inside this viewport ask about (S01 recheck E): this
 * viewport's own, or the outer one's while that slides, so a drag fails at
 * touch-down under either movement.
 */
function useNestedRun(own: SharedValue<RunShape>): SharedValue<RunShape> {
  const outer = useContext(SlideRun);
  const either = useDerivedValue<RunShape>(() => (outer !== null && outer.value.from >= 0 ? outer.value : own.value));
  return outer === null ? own : (either as SharedValue<RunShape>);
}

/** This viewport's moving flag, or any outer one's. */
function useNestedMoving(own: () => boolean): () => boolean {
  const outer = useContext(SlideMoving);
  return useCallback(() => outer() || own(), [outer, own]);
}

/** One page of the viewport: placed by the shared position; everything else is the caller's. */
export function SlidePane({
  slide,
  id,
  style,
  restAtOrigin = false,
  children,
  ...rest
}: ViewProps & { slide: PageSlide; id: string; /** seal-flow S04: every page at rest sits at 0 (pageMotion restingPlaceAt). */ restAtOrigin?: boolean }) {
  const { run, phase, width, pose } = slide;
  const me = slide.order.indexOf(id);
  const placed = useAnimatedStyle(() => {
    const r = run.value;
    const w = width.value;
    const t = progressAt(phase.value, r);
    const x = restAtOrigin ? restingPlaceAt(me, r, w, t) : placeAt(me, r, w, t);
    return { transform: [{ translateX: x + pose.value * POSE_NUDGE }] };
  });
  // seal-flow S04 review: a stable style, so a render here never hands the view a new one.
  const merged = useMemo(() => [style, placed], [style, placed]);
  return (
    <Animated.View {...rest} style={merged}>
      {children}
    </Animated.View>
  );
}

/**
 * A pane that is laid out only while shown (S02: a Library section keeps
 * `display: none` at rest). It is shown for the length of a slide that
 * names it, then hidden again. Only this pane re-renders for that: its
 * children keep their identity, and the at-rest pose is sent again after.
 */
export function SlideSection(
  props: ViewProps & { slide: PageSlide; id: string; shown: boolean; style?: StyleProp<ViewStyle>; restStyle?: StyleProp<ViewStyle>; children: React.ReactNode },
) {
  // seal-flow S04: a caller that gives a rest style keeps its pair mounted (Read): KeptSection.
  return props.restStyle !== undefined ? <KeptSection {...props} /> : <ShownSection {...props} />;
}

function ShownSection({
  slide,
  id,
  shown,
  style,
  restStyle,
  children,
  ...rest
}: ViewProps & { slide: PageSlide; id: string; shown: boolean; style?: StyleProp<ViewStyle>; restStyle?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { moving, repose } = slide;
  const pair = useSyncExternalStore(moving.subscribe, moving.pair);
  const sliding = pair !== '' && pair.split('>').includes(id);
  // The section being left stays laid out in the commit that changes the
  // selection, before its pair exists (review M2): it is never display:none
  // for a frame, nor remounted, so it keeps its scroll. After that commit's
  // effects (the slide is written by then) it is shown only while sliding.
  const wasShown = useRef(shown);
  const [, recheck] = useState(0);
  useLayoutEffect(() => {
    const was = wasShown.current;
    wasShown.current = shown;
    if (was && !shown) recheck((n) => n + 1);
  });
  useEffect(() => {
    if (!moving.get()) repose();
  });
  const laidOut = shown || sliding || wasShown.current;
  return (
    <SlidePane {...rest} slide={slide} id={id} style={[style, !laidOut && (restStyle ?? styles.gone)]}>
      {children}
    </SlidePane>
  );
}

/** What KeptSection hands its gate: everything that changes with the caller's renders. */
interface GateProps {
  shown: boolean;
  style?: StyleProp<ViewStyle>;
  restStyle?: StyleProp<ViewStyle>;
  rest: ViewProps;
  children: React.ReactNode;
}

interface GateSlot {
  get(): GateProps;
  set(next: GateProps): void;
  subscribe(fn: () => void): () => void;
}

function gateSlot(first: GateProps): GateSlot {
  let value = first;
  const fns = new Set<() => void>();
  return {
    get: () => value,
    set(next) {
      value = next;
      for (const fn of [...fns]) fn();
    },
    subscribe(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
  };
}

/**
 * seal-flow S04 (carry-in 1 and its review): Read's kept pair. Each page rests at the
 * origin and is hidden at rest by the caller's plain `restStyle`. The animated view that
 * places the page (KeptPane › SlidePane) has props that never change, so no render of
 * the caller or of this section re-sends its animated style (a re-sent mount-time pose
 * drew the journal at the origin before its slide). Everything that changes goes to the
 * gate inside it, through a slot: PaneGate alone subscribes to the slide's pair.
 */
function KeptSection({
  slide,
  id,
  shown,
  style,
  restStyle,
  children,
  ...rest
}: ViewProps & { slide: PageSlide; id: string; shown: boolean; style?: StyleProp<ViewStyle>; restStyle?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const gate: GateProps = { shown, style, restStyle, rest, children };
  const slot = useRef<GateSlot | null>(null);
  slot.current ??= gateSlot(gate);
  const box = slot.current;
  // Before paint: the gate renders this commit's props in the same frame.
  useLayoutEffect(() => {
    if (box.get() !== gate) box.set(gate);
  });
  return <KeptPane slide={slide} id={id} slot={box} />;
}

const KeptPane = memo(function KeptPane({ slide, id, slot }: { slide: PageSlide; id: string; slot: GateSlot }) {
  return (
    <SlidePane slide={slide} id={id} restAtOrigin style={styles.keptPane} pointerEvents="box-none" collapsable={false}>
      <PaneGate slide={slide} id={id} slot={slot} />
    </SlidePane>
  );
});

const PaneGate = memo(function PaneGate({ slide, id, slot }: { slide: PageSlide; id: string; slot: GateSlot }) {
  const { moving, repose } = slide;
  const { shown, style, restStyle, rest, children } = useSyncExternalStore(slot.subscribe, slot.get);
  const pair = useSyncExternalStore(moving.subscribe, moving.pair);
  const started = useSyncExternalStore(moving.subscribe, moving.started);
  // As ShownSection: the page being left stays drawn in the commit that changes the key.
  const wasShown = useRef(shown);
  const [, recheck] = useState(0);
  useLayoutEffect(() => {
    const was = wasShown.current;
    wasShown.current = shown;
    if (was && !shown) recheck((n) => n + 1);
  });
  // A page arriving from hidden is drawn only once its pair has begun (pageMotion paneDrawn).
  const drawn = paneDrawn(id, { key: shown ? id : '', previous: wasShown.current ? id : null, pair, started, holdIncoming: true });
  // Review 2: when it turns drawn, its pose is sent again after this commit, so the
  // slide's start pose (+W) is what shows, whatever a commit re-applied.
  const wasDrawn = useRef(drawn);
  useLayoutEffect(() => {
    const before = wasDrawn.current;
    wasDrawn.current = drawn;
    if (drawn && !before) repose();
  });
  useEffect(() => {
    if (!moving.get()) repose();
  });
  return (
    <View {...rest} collapsable={false} style={[styles.keptPane, style, !drawn && restStyle]}>
      {children}
    </View>
  );
});

// ── S02: a stack of pages (Library and Pray) ─────────────────────────────
//
// A push slides the new page in from the right over the same 570 ms pair as a
// tab; a pop, or a reselect back to the root, slides back. Pages that stay in
// the stack are live pages placed by the shared position, as tabs are. A page
// React removes (a pop or a replacement) is gone from React at once: its
// state, refs and handlers are released in that commit. What slides out is
// only its native image (a keyed Reanimated exit), in a lane the same commit
// made untouchable and unspoken, so it can never take a tap or a screen
// reader's focus. That image follows the shared position and ends the moment
// its run does, is replaced or is settled. A page holding an editor (Pray's
// form, a reading's headnote, any focused text field) never leaves as an
// image: that change lands at once.

/** One stack page and, once removed, its image. */
function StackPage({
  serial,
  motion,
  pose,
  exit,
  born,
  style,
  children,
}: {
  serial: number;
  motion: SlideValues;
  pose: SharedValue<number>;
  exit: boolean;
  /** PageSwap only (S03): where this page sits until the run naming it reaches the UI thread (pageMotion swapPlaceAt). */
  born?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const { run, phase, width } = motion;
  const placed = useAnimatedStyle(() => {
    const r = run.value;
    const t = progressAt(phase.value, r);
    const x = born === undefined ? placeAt(serial, r, width.value, t) : swapPlaceAt(serial, r, width.value, t, born);
    return { transform: [{ translateX: x + pose.value * POSE_NUDGE }] };
  });
  // While the keyboard is up no page may leave as an image (review M1): a field
  // may be focused in it. Only this page re-renders for that; its children keep their identity.
  const keyboardUp = useSyncExternalStore(keyboard.subscribe, keyboard.get);
  const leaves = exit && !keyboardUp;
  const exiting = useMemo(() => (leaves ? leaveWithRun(serial, run, phase, width) : undefined), [leaves, serial, run, phase, width]);
  return (
    <Animated.View style={[styles.page, style, placed]} exiting={exiting}>
      {children}
    </Animated.View>
  );
}

/** The removed page's exit: from where it is drawn, on the shared position, until its run ends. */
function leaveWithRun(me: number, run: SharedValue<RunShape>, phase: SharedValue<number>, width: SharedValue<number>) {
  return (_values: ExitAnimationsValues): LayoutAnimation => {
    'worklet';
    const r = run.value;
    const x = ghostAt(me, r, width.value, progressAt(phase.value, r), false, 0, true).x;
    return { initialValues: { transform: [{ translateX: x }] }, animations: { transform: [{ translateX: followRun(me, run, phase, width) }] } };
  };
}

/** An animation that reads the shared run every frame (no timer of its own), so the image and the live page never drift apart. */
function followRun(me: number, run: SharedValue<RunShape>, phase: SharedValue<number>, width: SharedValue<number>): number {
  'worklet';
  return defineAnimation<AnimationObject<number>>(0, () => {
    'worklet';
    const onStart = (a: AnimationObject<number>, value: number) => {
      'worklet';
      a.current = value;
      a.seen = false;
      a.waited = 0;
      // The run this image began under: it waits only until that run is rewritten (review L2).
      a.began = { ...run.value };
    };
    const onFrame = (a: AnimationObject<number>) => {
      'worklet';
      const r = run.value;
      const g = ghostAt(me, r, width.value, progressAt(phase.value, r), a.seen as boolean, a.waited as number, sameRun(r, a.began as RunShape));
      a.seen = g.seen;
      a.waited = (a.waited as number) + 1;
      a.current = g.x;
      return g.done;
    };
    return { onStart, onFrame, current: 0 } as AnimationObject<number>;
  }) as unknown as number;
}

/** The keyboard's shown state, from its show and hide events (one listener pair for the app). */
const keyboard = keyboardState({ listen: (event, fn) => Keyboard.addListener(event, fn) });

const rest = (serial: number): RunShape => ({ from: -1, to: -1, sign: 1, settled: serial, gen: 0, start: 0 });

/**
 * Library's and Pray's stack host. `frames` is the committed stack, root
 * first; `children` draws one page. `active` is the stack's tab on screen:
 * while hidden, just shown, or under an outer slide, a change lands.
 * `exitable` says a page may leave as an image (default: yes).
 */
export function StackSlide<F extends FrameLike>({
  frames,
  active,
  exitable,
  pageStyle,
  children,
}: {
  frames: readonly F[];
  active: boolean;
  exitable?: (frame: F) => boolean;
  pageStyle?: StyleProp<ViewStyle>;
  children: (frame: F, index: number, top: boolean) => React.ReactNode;
}) {
  const { reduced, ms } = useMotion();
  const { artwork } = useAppearance();
  const { width: windowWidth } = useWindowDimensions();
  const outerMoving = useContext(SlideMoving);
  const committed = useRef<StackPlaces>(NO_PLACES);
  const committedFrames = useRef<readonly F[]>(frames);
  const wasActive = useRef(active);
  const places = stackPlaces(committed.current, frames);
  const top = topSerial(places, frames.length);
  // Typing at the change (keyboard up, or a still-mounted focused field): the
  // change lands and the field is let go. A field whose page has closed never counts (device X1).
  const focused = TextInput.State.currentlyFocusedInput() as unknown as { isConnected?: boolean } | null;
  const typing = typingNow(keyboard.get(), focused);
  const canExit = useCallback((f: F) => (exitable ? exitable(f) : true), [exitable]);
  const measured = useRef(0);
  // S03 recheck Q: the change is decided in the render that draws it, as in
  // PageSwap, so the new top is drawn where the change puts it from its first
  // frame. A pop that lands (reduced motion) drew one empty frame: the page
  // beneath was posed off screen until the layout effect's run reached the UI thread.
  const prevTop = topSerial(committed.current, committedFrames.current.length);
  const change =
    prevTop !== top
      ? stackChange(
          committed.current,
          committedFrames.current,
          places,
          frames,
          {
            active,
            wasActive: wasActive.current,
            blocked: outerMoving(),
            reduce: reduced || AppState.currentState === 'background',
            typing,
            width: measured.current,
          },
          canExit,
        )
      : null;
  // The top page's first placement, kept while it is the top (pageMotion swapPlaceAt).
  const topBornFor = useRef<{ serial: number; born: number }>({ serial: top, born: 0 });
  const topBorn = topBornFor.current.serial === top ? topBornFor.current.born : change === null ? 0 : change.sign;

  const width = useSharedValue(windowWidth);
  const phase = useSharedValue(0);
  const run = useSharedValue<RunShape>(rest(top));
  const pose = useSharedValue(0);
  const poseBit = useRef(0);
  const repose = useCallback(() => {
    poseBit.current ^= 1;
    pose.value = poseBit.current;
  }, [pose]);
  const flagRef = useRef<MovingFlag | null>(null);
  flagRef.current ??= movingFlag();
  const flag = flagRef.current;
  const settled = useRef(top);
  const current = useRef<{ from: number; to: number; gen: number } | null>(null);
  const gen = useRef(0);
  const motion = useMemo(() => ({ run, phase, width }), [run, phase, width]);

  const finish = useCallback(
    (g: number) => {
      if (current.current?.gen !== g) return;
      current.current = null;
      run.value = rest(settled.current);
      repose();
      flag.set(false);
    },
    [run, repose, flag],
  );
  // Lands on the committed top; any image still leaving ends with its run.
  const pending = useRef<number | null>(null);
  const dropPending = useCallback(() => {
    if (pending.current !== null) cancelAnimationFrame(pending.current);
    pending.current = null;
  }, []);
  const settle = useCallback(() => {
    dropPending();
    if (current.current) cancelAnimation(phase);
    current.current = null;
    gen.current += 1;
    run.value = rest(settled.current);
    repose();
    flag.set(false);
  }, [phase, run, repose, flag, dropPending]);

  useLayoutEffect(() => {
    const prevPlaces = committed.current;
    const prevFrames = committedFrames.current;
    committed.current = places;
    committedFrames.current = frames;
    const prevTop = topSerial(prevPlaces, prevFrames.length);
    settled.current = top;
    if (prevTop === top) return;
    dropPending();
    if (typing && focused?.isConnected === true) TextInput.State.blurTextInput(focused as never);
    // `change` was decided in this render (above), from the same committed values.
    const prior = current.current;
    const progress = prior ? unit(phase.value - prior.gen) : 1;
    cancelAnimation(phase);
    gen.current += 1;
    const g = gen.current;
    if (change === null) {
      current.current = null;
      run.value = rest(top);
      repose();
      flag.set(false);
      return;
    }
    // Straight back to the page just left, mid-slide, reverses from where the pages are.
    const start = prior !== null && prior.from === top && prior.to === prevTop ? 1 - progress : 0;
    current.current = { from: prevTop, to: top, gen: g };
    run.value = { from: prevTop, to: top, sign: change.sign, settled: top, gen: g, start };
    phase.value = g + start;
    const duration = Math.max(1, Math.round(ms('pageSlideMs') * (1 - start)));
    const go = () => {
      pending.current = null;
      if (current.current?.gen !== g) return;
      phase.value = withTiming(g + 1, { duration, easing: easing('linear') }, (done) => {
        if (done) runOnJS(finish)(g);
      });
    };
    // A page this change mounted (a push or a replacement) is created natively
    // just after this commit; a slide timed from now would spend its first
    // frames behind that work (device: ~200 ms skipped on book → chapter). It
    // starts two frames later, its pair already posed at the start, as S01's first visit.
    if (change.kind !== 'pop' && start === 0) {
      pending.current = requestAnimationFrame(() => {
        pending.current = requestAnimationFrame(go);
      });
    } else go();
    flag.set(true, `${prevTop}>${top}`);
    // Only a committed stack starts a slide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places]);
  // After the effect above, every commit: whether the stack was on screen before the next change.
  useLayoutEffect(() => {
    wasActive.current = active;
    topBornFor.current = { serial: top, born: topBorn };
  });

  // Hidden, reduced, backgrounded or unmounted: land at once.
  useEffect(() => {
    if (reduced || !active) settle();
  }, [reduced, active, settle]);
  useEffect(
    () =>
      osMotion.subscribe(() => {
        if (osMotion.get()) settle();
      }),
    [settle],
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', () => settle());
    return () => sub.remove();
  }, [settle]);
  useEffect(
    () => () => {
      dropPending();
      cancelAnimation(phase);
      current.current = null;
    },
    [phase, dropPending],
  );
  // After every commit at rest, send the poses again (S01 device fix 1).
  useEffect(() => {
    if (!flag.get()) repose();
  });

  const [height, setHeight] = useState(0);
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width;
      if (measured.current > 0 && w !== measured.current) settle();
      measured.current = w;
      if (w > 0) width.value = w;
      setHeight(e.nativeEvent.layout.height);
    },
    [settle, width],
  );
  const nestedRun = useNestedRun(run);
  const anyMoving = useNestedMoving(flag.get);

  const lanes: React.ReactNode[] = [];
  places.slots.forEach((slot, i) => {
    const frame = i < frames.length ? frames[i] : undefined;
    for (const lane of [0, 1] as const) {
      const here = frame !== undefined && slot.lane === lane ? frame : undefined;
      const top = here !== undefined && i === frames.length - 1;
      // A lane without its live page (one whose page left, or never held one) takes no touch and says nothing.
      lanes.push(
        <View
          key={`${i}:${lane}`}
          style={StyleSheet.absoluteFill}
          collapsable={false}
          pointerEvents={top ? 'box-none' : 'none'}
          accessibilityElementsHidden={!top}
          importantForAccessibility={top ? 'auto' : 'no-hide-descendants'}
        >
          {here !== undefined ? (
            <StackPage
              key={slot.serial}
              serial={slot.serial}
              motion={motion}
              pose={pose}
              exit={top && active && !reduced && canExit(here)}
              born={top ? topBorn : 1}
              style={pageStyle}
            >
              {children(here, i, top)}
            </StackPage>
          ) : null}
        </View>,
      );
    }
  });

  return (
    <View style={[styles.stack, styles.viewport]} onLayout={onLayout} collapsable={false}>
      <SlideRun.Provider value={nestedRun}>
        <SlideMoving.Provider value={anyMoving}>{lanes}</SlideMoving.Provider>
      </SlideRun.Provider>
      {artwork ? <SlideEdge run={run} phase={phase} width={width} count={0} ribbon={false} padLeft={0} padRight={0} height={height} /> : null}
    </View>
  );
}

// ── S03: one page at a time in a stable window (Settings and Memory) ─────
//
// The page now showing is the only live page. A new presentation key mounts a
// new page (a new serial) at once, live from its first frame; the page it
// replaces is gone from React in that commit, and only its native image
// slides out (StackPage's keyed exit, read from the shared run). A page that
// may not leave as an image (a private Settings page, a draft, a focused
// field) makes the change land, so its body is never drawn after it is left.

/**
 * Replaces one page with the next inside one clipped viewport. `pageKey` and
 * `depth` are the page's presentation (pageMotion `PageAt`; depth null takes
 * no part and lands). `leaves`: the page showing now may leave as an image.
 * `back` forces the back direction. `active`: the host is on screen; hidden or
 * just shown, a change lands.
 */
export function PageSwap({
  pageKey,
  depth,
  active,
  leaves,
  back = false,
  style,
  children,
}: {
  pageKey: string;
  depth: number | null;
  active: boolean;
  leaves: boolean;
  back?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const { reduced, ms } = useMotion();
  const { artwork } = useAppearance();
  const { width: windowWidth } = useWindowDimensions();
  const outerMoving = useContext(SlideMoving);
  // The committed page; the serial of the page this render draws is derived from it (pure).
  const committed = useRef<{ key: string; depth: number | null; serial: number }>({ key: pageKey, depth, serial: 1 });
  const measured = useRef(0);
  // Each page's first placement, kept for its life (only its first commit can be ahead of its run).
  const bornFor = useRef<{ serial: number; born: number }>({ serial: 1, born: 0 });
  const edgeShown = useRef(false);
  const serial = pageKey === committed.current.key ? committed.current.serial : committed.current.serial + 1;
  const exit = active && !reduced && leaves;
  // What the page being replaced allowed at its own last commit (its exit was set then).
  const lastExit = useRef(exit);
  const wasActive = useRef(active);
  // The change is decided here, in the render that draws the new page, so the
  // page can be drawn where the change puts it from its first frame (device
  // fix 2: a change that lands had one empty frame while the run travelled to
  // the UI thread). Refs read here hold the last commit's values.
  const changing = pageKey !== committed.current.key;
  const focused = changing ? (TextInput.State.currentlyFocusedInput() as unknown as { isConnected?: boolean } | null) : null;
  const typing = changing && typingNow(keyboard.get(), focused);
  const sign = changing
    ? pageChange(
        { key: committed.current.key, depth: committed.current.depth },
        { key: pageKey, depth },
        {
          active,
          wasActive: wasActive.current,
          blocked: outerMoving(),
          reduce: reduced || AppState.currentState === 'background',
          typing,
          leaves: lastExit.current,
          width: measured.current,
        },
        back,
      )
    : null;

  const width = useSharedValue(windowWidth);
  const phase = useSharedValue(0);
  const run = useSharedValue<RunShape>(rest(serial));
  const pose = useSharedValue(0);
  const poseBit = useRef(0);
  const repose = useCallback(() => {
    poseBit.current ^= 1;
    pose.value = poseBit.current;
  }, [pose]);
  const flagRef = useRef<MovingFlag | null>(null);
  flagRef.current ??= movingFlag();
  const flag = flagRef.current;
  const current = useRef<number | null>(null);
  const gen = useRef(0);
  const motion = useMemo(() => ({ run, phase, width }), [run, phase, width]);
  const pending = useRef<number | null>(null);
  // The serial of the page that has settled (see SwapSettled).
  const [settledSerial, setSettledSerial] = useState(1);
  const landFrame = useRef<number | null>(null);
  const dropPending = useCallback(() => {
    if (pending.current !== null) cancelAnimationFrame(pending.current);
    pending.current = null;
  }, []);

  const finish = useCallback(
    (g: number) => {
      if (current.current !== g) return;
      current.current = null;
      run.value = rest(committed.current.serial);
      repose();
      flag.set(false);
      setSettledSerial(committed.current.serial);
    },
    [run, repose, flag],
  );
  const settle = useCallback(() => {
    dropPending();
    if (current.current !== null) cancelAnimation(phase);
    current.current = null;
    gen.current += 1;
    run.value = rest(committed.current.serial);
    repose();
    flag.set(false);
    setSettledSerial(committed.current.serial);
  }, [phase, run, repose, flag, dropPending]);

  useLayoutEffect(() => {
    const prev = committed.current;
    committed.current = { key: pageKey, depth, serial };
    if (prev.key === pageKey) return;
    dropPending();
    if (typing && focused?.isConnected === true) TextInput.State.blurTextInput(focused as never);
    cancelAnimation(phase);
    gen.current += 1;
    const g = gen.current;
    if (sign === null) {
      current.current = null;
      run.value = rest(serial);
      repose();
      flag.set(false);
      // A change that lands settles once its page has had a frame on screen.
      if (landFrame.current !== null) cancelAnimationFrame(landFrame.current);
      landFrame.current = requestAnimationFrame(() => {
        landFrame.current = null;
        setSettledSerial(serial);
      });
      return;
    }
    // Any earlier run is settled first: its image ends, the page it brought leaves from rest.
    current.current = g;
    run.value = { from: prev.serial, to: serial, sign, settled: serial, gen: g, start: 0 };
    phase.value = g;
    const duration = Math.max(1, Math.round(ms('pageSlideMs')));
    const go = () => {
      pending.current = null;
      if (current.current !== g) return;
      phase.value = withTiming(g + 1, { duration, easing: easing('linear') }, (done) => {
        if (done) runOnJS(finish)(g);
      });
    };
    // The new page is created natively just after this commit: start two frames later, posed at the start (S02).
    pending.current = requestAnimationFrame(() => {
      pending.current = requestAnimationFrame(go);
    });
    flag.set(true, `${prev.serial}>${serial}`);
    // Only a committed page starts a slide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey]);
  // After the effect above, every commit: what the page showing allows, and whether the host was on screen.
  useLayoutEffect(() => {
    lastExit.current = exit;
    wasActive.current = active;
    bornFor.current = { serial, born };
    if (sign !== null) edgeShown.current = true;
  });

  useEffect(() => {
    if (reduced || !active) settle();
  }, [reduced, active, settle]);
  useEffect(
    () =>
      osMotion.subscribe(() => {
        if (osMotion.get()) settle();
      }),
    [settle],
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', () => settle());
    return () => sub.remove();
  }, [settle]);
  useEffect(
    () => () => {
      dropPending();
      if (landFrame.current !== null) cancelAnimationFrame(landFrame.current);
      cancelAnimation(phase);
      current.current = null;
    },
    [phase, dropPending],
  );
  useEffect(() => {
    if (!flag.get()) repose();
  });

  const [height, setHeight] = useState(0);
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width;
      if (measured.current > 0 && w !== measured.current) settle();
      measured.current = w;
      if (w > 0) width.value = w;
      setHeight(e.nativeEvent.layout.height);
    },
    [settle, width],
  );
  const nestedRun = useNestedRun(run);
  const anyMoving = useNestedMoving(flag.get);

  // Where this render's page sits until its run reaches the UI thread: at rest
  // for a change that lands (or no change), one width out for a slide. Kept
  // per page: only its first commit can be ahead of the run.
  const born = bornFor.current.serial === serial ? bornFor.current.born : sign === null ? 0 : sign;
  const lane = swapLane(serial);
  const edgeOn = edgeShown.current || sign !== null;
  // Two lanes, as StackSlide's (review M1): the live page's lane takes touch and
  // speech; the other holds only a leaving image and, in the commit that
  // removes its page, takes no touch and says nothing.
  const lanes = ([0, 1] as const).map((l) => (
    <View
      key={l}
      style={StyleSheet.absoluteFill}
      collapsable={false}
      pointerEvents={l === lane ? 'box-none' : 'none'}
      accessibilityElementsHidden={l !== lane}
      importantForAccessibility={l === lane ? 'auto' : 'no-hide-descendants'}
    >
      {l === lane ? (
        <StackPage key={serial} serial={serial} motion={motion} pose={pose} exit={exit} born={born}>
          <SwapSettled.Provider value={settledSerial === serial}>{children}</SwapSettled.Provider>
        </StackPage>
      ) : null}
    </View>
  ));
  return (
    <View style={[styles.stack, style, styles.viewport]} onLayout={onLayout} collapsable={false}>
      <SlideRun.Provider value={nestedRun}>
        <SlideMoving.Provider value={anyMoving}>{lanes}</SlideMoving.Provider>
      </SlideRun.Provider>
      {/* The seam's vectors mount with the first change that slides (S03 latency fix), never with the window: that change starts two frames after its commit. */}
      {artwork && edgeOn ? <SlideEdge run={run} phase={phase} width={width} count={0} ribbon={false} padLeft={0} padRight={0} height={height} /> : null}
    </View>
  );
}

/**
 * The selected section's rule (S02, mockup `frame`): one line that travels
 * from the last selected label to the new one on the section slide's own
 * progress (device item 1), drawn over the row's foot so nothing reflows. It
 * reads the latest measure of both labels every frame, so a label re-measured
 * mid-slide (bold on selection) moves the end it belongs to, never snaps the
 * rule. At rest, or when the change lands (reduced motion, the Library hidden
 * or covered), it sits under the selected label. Null until that label is
 * measured: the caller keeps its static selected line until then.
 */
export function MovingRule({ slide, spans, selected, color }: { slide: PageSlide; spans: readonly (Span | undefined)[]; selected: number; color: string }) {
  const { run, phase, pose } = slide;
  const measured = useSharedValue<Span[]>([]);
  useEffect(() => {
    measured.value = spans.map((s) => s ?? { x: 0, width: 0 });
  }, [spans, measured]);
  const line = useAnimatedStyle(() => {
    const r = run.value;
    const all = measured.value;
    const at = (i: number) => all[i] ?? { x: 0, width: 0 };
    const s = r.from >= 0 ? ruleAt(at(r.from), at(r.to), progressAt(phase.value, r)) : at(r.settled);
    // The pose bit makes the at-rest position be written again after a commit (S01 device fix 1).
    return { transform: [{ translateX: s.x + s.width / 2 - RULE_BASE / 2 + pose.value * POSE_NUDGE }, { scaleX: s.width / RULE_BASE }] };
  });
  if (ruleTarget(spans, selected) === null) return null;
  return (
    <Animated.View
      style={[styles.rule, { backgroundColor: color }, line]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

const RULE_BASE = 100; // the rule's unscaled width (layout only: it is scaled to the target)

// The woven border (mockup `geometry(0)`). Its cloth is the mockup's trim: the
// top border band every tapestry shares (src/tapestry/scene.ts `border`), y 3
// to 41 of the 760-wide scene, laid along the seam in 230 pt repeats. It is
// built once as static vectors per viewport height and only moved during a
// Slide: squeezed across to the seam's width (as the mockup draws its trim into
// a strip of the current width) and drifting 78 pt along it. The binding lines
// on each side keep their own offsets from the cloth's edge, and the bronze
// stitch travels, both as drawn in the mockup.
const BAND_TOP = 3; // the trim's crop of the scene, in scene units
const BAND_BOTTOM = 41;
const BAND_Y = 22; // the top band's centre line
// Design values live in tokens.passage; copied to plain numbers here so each
// worklet captures a number, not the whole token object.
const P = tokens.passage;
const TILE: number = P.tile; // mockup `drawImage(pics.trim, j, …, 230, l)`
const DRIFT: number = P.drift; // mockup `j-78*k`
const STITCH: number = P.stitch.dash + P.stitch.gap; // the dash period (mockup `setLineDash([2.4,2])`)
const STITCH_TRAVEL: number = P.stitch.travel; // mockup `lineDashOffset=s*k*32`
const SIDE: number = P.side;
const RIBBON_DIP: number = P.ribbon.dip; // the quadratic's control point above the ribbon
const CONTACT_ALPHA: number = P.contact.alpha;
const RIBBON_BASE = 100; // the ribbon thread's unscaled length (layout only: it is scaled to length)
const RIBBON = ribbonCurve(RIBBON_BASE, RIBBON_DIP);
const POSE_NUDGE = 0.001; // points: far below a pixel, enough to force a pose write

function diamond(x: number, y: number, w: number, h: number) {
  return `M${x} ${y - h}L${x + w} ${y}L${x} ${y + h}L${x - w} ${y}Z`;
}

function star(x: number, y: number, r: number, w = 0.64) {
  const q = (cx: number, cy: number, ex: number, ey: number) => `Q${cx} ${cy} ${ex} ${ey}`;
  return (
    `M${x} ${y - r}` +
    q(x + r * 0.065, y - r * 0.09, x + r * w, y) +
    q(x + r * 0.065, y + r * 0.09, x, y + r) +
    q(x - r * 0.065, y + r * 0.09, x - r * w, y) +
    q(x - r * 0.065, y - r * 0.09, x, y - r) +
    'Z'
  );
}

/** The top band's shapes in scene units, as scene.ts `border` draws them (top = true). */
function bandPaths() {
  const pitch = SCENE_W / 23;
  const y = BAND_Y;
  let outer = '';
  let inner = '';
  let light = '';
  let dark = '';
  let bar = '';
  for (let j = 0; j < 23; j++) {
    const x = (j + 0.5) * pitch;
    outer += diamond(x, y, pitch / 2, 12.6);
    inner += diamond(x, y, pitch / 2 - 4.4, 9);
    if (j % 2 === 1) {
      light += star(x, y, 7.2, 1);
      dark += diamond(x, y, 2.5, 2.42);
    } else {
      light += diamond(x, y, 5.8, 3.4);
      bar += `M${x - 2.5} ${y}L${x + 2.5} ${y}`;
    }
    light += diamond(x + pitch / 2, y - 9, 3, 3) + diamond(x + pitch / 2, y + 9, 3, 3);
  }
  const rule = (v: number) => `M0 ${v}L${SCENE_W} ${v}`;
  return {
    outer,
    inner,
    light,
    dark,
    bar,
    gold: rule(y - 18) + rule(y + 18),
    pale: rule(y - 15.5) + rule(y + 15.5),
    blue: rule(y - 14) + rule(y + 14),
  };
}

const BAND = bandPaths();

/** The band laid along the seam: scene x runs down the strip, scene y across it. */
/** The woven trim, upright, one SEAM_PEAK wide. Exported for the launch's departing page (S04). */
export const SeamCloth = memo(function SeamCloth({ height }: { height: number }) {
  const band = tokens.passage.seam;
  const tiles = Math.ceil((height + DRIFT) / TILE) + 1;
  const across = SEAM_PEAK / (BAND_BOTTOM - BAND_TOP);
  const along = TILE / SCENE_W;
  return (
    <Svg width={SEAM_PEAK} height={tiles * TILE}>
      {Array.from({ length: tiles }, (_, j) => (
        <G key={j} transform={`matrix(0 ${along} ${across} 0 ${-BAND_TOP * across} ${j * TILE})`}>
          <Path d={`M0 ${BAND_Y - 19}H${SCENE_W}V${BAND_Y + 19}H0Z`} fill={band.band} />
          <Path d={BAND.gold} stroke={band.rule} strokeWidth={1.9} fill="none" />
          <Path d={BAND.pale} stroke={band.pale} strokeWidth={0.74} fill="none" />
          <Path d={BAND.blue} stroke={band.weft} strokeWidth={0.93} fill="none" />
          <Path d={BAND.outer} stroke={SCENE_PAPER} strokeWidth={1.77} fill="none" />
          <Path d={BAND.inner} stroke={band.tan} strokeWidth={0.89} fill="none" />
          <Path d={BAND.light} fill={SCENE_PAPER} />
          <Path d={BAND.dark} fill={SCENE_SHADOW} />
          <Path d={BAND.bar} stroke={SCENE_SHADOW} strokeWidth={1} fill="none" />
        </G>
      ))}
    </Svg>
  );
});

/**
 * One side's binding: gold at the cloth's edge, blue 1 pt out, the bronze
 * stitch 3 pt out (mockup `l*.5`, `l*.5+1`, `l*.5+3`), whatever the cloth's width.
 */
function SeamSide({ motion, side, height }: { motion: SlideValues; side: -1 | 1; height: number }) {
  const { run, phase, width } = motion;
  const seam = tokens.passage.seam;
  // x of each line inside this side's view; the view's edge sits 1 pt inside the cloth.
  const at = (gap: number) => (side > 0 ? 1 + gap : SIDE - 1 - gap);
  const placed = useAnimatedStyle(() => {
    const r = run.value;
    const t = progressAt(phase.value, r);
    const l = r.from >= 0 ? seamWidth(t) : 0;
    if (l === 0) return { opacity: 0, transform: [{ translateX: -SIDE }] };
    const x = seamAt(r.sign, width.value, t);
    return { opacity: 1, transform: [{ translateX: side > 0 ? x + l / 2 - 1 : x - l / 2 - SIDE + 1 }] };
  });
  const stitch = useAnimatedStyle(() => {
    const r = run.value;
    const shift = -side * STITCH_TRAVEL * ease(progressAt(phase.value, r));
    return { transform: [{ translateY: (((shift % STITCH) + STITCH) % STITCH) - STITCH }] };
  });
  return (
    <Animated.View style={[styles.side, { height }, placed]}>
      <Svg width={SIDE} height={height} style={StyleSheet.absoluteFill}>
        <Line x1={at(0)} y1={0} x2={at(0)} y2={height} stroke={seam.gold} strokeWidth={P.binding.gold} />
        <Line x1={at(1)} y1={0} x2={at(1)} y2={height} stroke={seam.blue} strokeWidth={P.binding.blue} />
      </Svg>
      <Animated.View style={stitch}>
        <Svg width={SIDE} height={height + STITCH}>
          <Line x1={at(3)} y1={0} x2={at(3)} y2={height + STITCH} stroke={seam.bronze} strokeWidth={P.binding.bronze} strokeDasharray={`${P.stitch.dash} ${P.stitch.gap}`} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

/** The shared values a viewport's decoration reads. */
interface SlideValues {
  run: SharedValue<RunShape>;
  phase: SharedValue<number>;
  width: SharedValue<number>;
}

/**
 * The seam's border and the ribbon thread: decoration only, untouchable and
 * unspoken. A nested viewport (`ribbon` off: Library sections and stacks, S02)
 * draws only the seam, as the mockup's page slides do.
 */
function SlideEdge({
  run,
  phase,
  width,
  count,
  ribbon: withRibbon,
  padLeft,
  padRight,
  height,
}: SlideValues & { count: number; ribbon: boolean; padLeft: number; padRight: number; height: number }) {
  const motion = useMemo(() => ({ run, phase, width }), [run, phase, width]);
  const { resolved } = useAppearance();
  const seam = tokens.passage.seam;
  const thread = resolved === 'night' ? tokens.passage.thread.night : tokens.passage.thread.day;

  const cloth = useAnimatedStyle(() => {
    const r = run.value;
    const t = progressAt(phase.value, r);
    const l = r.from >= 0 ? seamWidth(t) : 0;
    if (l === 0) return { opacity: 0, transform: [{ translateX: -SEAM_PEAK }, { scaleX: 1 }] };
    return { opacity: 1, transform: [{ translateX: seamAt(r.sign, width.value, t) - SEAM_PEAK / 2 }, { scaleX: l / SEAM_PEAK }] };
  });
  const weave = useAnimatedStyle(() => {
    const r = run.value;
    const t = progressAt(phase.value, r);
    return { transform: [{ translateY: -DRIFT * ease(t) }] };
  });
  const ribbon = useAnimatedStyle(() => {
    const r = run.value;
    if (r.from < 0) return { opacity: 0, transform: [{ translateX: 0 }, { scaleX: 0 }] };
    const w = width.value;
    const th = ribbonThread(tabCentre(r.from, count, w, padLeft, padRight), tabCentre(r.to, count, w, padLeft, padRight), progressAt(phase.value, r));
    const length = Math.abs(th.end - th.start);
    return {
      opacity: th.alpha,
      transform: [{ translateX: (th.start + th.end) / 2 - RIBBON_BASE / 2 }, { scaleX: length / RIBBON_BASE }],
    };
  });

  if (height <= 0) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.cloth, { height, backgroundColor: seam.ground }, cloth]}>
        <Animated.View style={weave}>
          <SeamCloth height={height} />
        </Animated.View>
      </Animated.View>
      <SeamSide motion={motion} side={-1} height={height} />
      <SeamSide motion={motion} side={1} height={height} />
      {/* Along the ribbon's top, its middle 3 pt above its ends (pageMotion ribbonCurve: control at 6 pt). */}
      {withRibbon ? (
      <Animated.View style={[styles.ribbonThread, ribbon]}>
        <Svg width={RIBBON_BASE} height={RIBBON.height}>
          <Path
            d={RIBBON.d}
            stroke={thread}
            strokeWidth={P.ribbon.stroke}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * The contact thread (mockup `down`): a short blue line drawn under a pressed
 * target over 235 ms, at most 45 pt and inside the target. Driven by the
 * Pressable's own `pressed`, so release and cancel both clear it at once; it
 * adds no handler and no delay. Still under reduced motion and gone with the
 * artwork; the press tint remains either way.
 */
export function PressThread({ pressed }: { pressed: boolean }) {
  const { reduced, ms } = useMotion();
  const { artwork } = useAppearance();
  // The local palette (S03): the reading light's, where the target sits on it.
  // A fixed ground (the review's dark page resets it to null) draws no thread.
  const palette = useReaderPalette();
  const drawn = useSharedValue(0);
  // The target's own width decides the length: inside it by 7 pt a side, at most 45 pt.
  const [length, setLength] = useState(0);
  const on = pressed && artwork && !reduced;
  useEffect(() => {
    cancelAnimation(drawn);
    drawn.value = 0;
    if (on) drawn.value = withTiming(1, { duration: ms('contactMs'), easing: easing('linear') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  useEffect(() => () => cancelAnimation(drawn), [drawn]);
  const line = useAnimatedStyle(() => {
    const u = easeOut(drawn.value);
    return { opacity: CONTACT_ALPHA * u, transform: [{ scaleX: u }] };
  });
  if (!artwork || reduced || palette === null) return null;
  const color = paletteName(palette) === 'night' ? tokens.passage.thread.night : tokens.passage.thread.day;
  return (
    <View
      style={styles.contactBox}
      onLayout={(e) => setLength(contactLength(e.nativeEvent.layout.width))}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.contact, { width: length, backgroundColor: color }, line]} />
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: { overflow: 'hidden' },
  gone: { display: 'none' },
  keptPane: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  stack: { flex: 1 },
  page: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  rule: { position: 'absolute', left: 0, bottom: 0, width: RULE_BASE, height: 2 },
  cloth: { position: 'absolute', top: 0, left: 0, width: SEAM_PEAK, overflow: 'hidden' },
  side: { position: 'absolute', top: 0, left: 0, width: SIDE, overflow: 'hidden' },
  // The curve's ends sit on the ribbon's top edge, half the stroke clipped below it, as drawn at y = h.
  ribbonThread: { position: 'absolute', left: 0, bottom: -P.ribbon.stroke / 2, width: RIBBON_BASE, height: RIBBON.height + P.ribbon.stroke / 2 },
  // Inside the target by 7 pt each side, 4 pt above its foot (mockup `r.y+r.h-4`).
  // Spans the whole target, so its width is the target's; the line is centred inside it (mockup `r.y+r.h-4`).
  contactBox: { position: 'absolute', left: 0, right: 0, bottom: P.contact.lift, height: P.contact.stroke, alignItems: 'center' },
  contact: { height: P.contact.stroke, borderRadius: P.contact.stroke / 2 },
});

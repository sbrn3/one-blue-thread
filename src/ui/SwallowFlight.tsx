// The ink swallow carrying its blue thread (docs/plans/page-transitions S04).
// Decoration only: no text, no touch, hidden from TalkBack. One flight clock
// (wings, glide, loose thread) and one progress value (the line) drive it, both
// shared values animated by Reanimated on the UI thread. No JS frame updates.
// The geometry is ./flight.ts, a port of the approved preview.
import { memo, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppearance } from './Appearance';
import {
  CHAPTER_VIEW_H,
  STOPS,
  VIEW_H,
  VIEW_W,
  chapterReveal,
  departureAt,
  type GuideStop,
  guideStops,
  launchBox,
  placeFlight,
  swallowPaths,
  type SwallowPaths,
  threadPath,
  track,
} from './flight';
import { SEAM_PEAK, seamWidth } from './pageMotion';
import { SeamCloth } from './PageSlide';
import { tokens } from './tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The flight clock runs linearly up to this many ms: far beyond any wait (the watchdog is 14 s). */
const CLOCK_SPAN_MS = 3_600_000;
const ADVANCE_MS = tokens.motion.threadAdvanceMs;
const SLIDE_MS = tokens.motion.pageSlideMs;
/** The mockup's `ease`: (1 − cos πt) / 2. */
const THREAD_EASE = Easing.inOut(Easing.sin);

/** The two values the drawing follows. Owned by the caller, so a departing image can carry them on. */
export interface FlightValues {
  /** Flight time in ms. Moves only while the drawing is shown, in motion and in the foreground. */
  clock: SharedValue<number>;
  /** The line's amount, 0..1: only ever animated toward the latest confirmed stop. */
  progress: SharedValue<number>;
}

export function useFlightValues(): FlightValues {
  const clock = useSharedValue(0);
  const progress = useSharedValue(0);
  return useMemo(() => ({ clock, progress }), [clock, progress]);
}

/**
 * Runs the flight clock while `running`, on the UI thread. Stops when hidden,
 * reduced, backgrounded or removed, and resumes from where it stopped.
 *
 * Layout effects, so the run is cancelled in the commit that removes the views,
 * not in a passive cleanup a long first reading mount can delay by frames: a
 * clock still moving then makes the mappers write to views already gone
 * ("synchronouslyUpdateUIProps failed", S04 recheck). `alive` stops a late
 * AppState event from starting another run after cleanup.
 */
function useFlightClock(clock: SharedValue<number>, running: boolean, startAt?: number) {
  // S05: a chapter's drawing starts its own flight when it appears (the clock
  // is the page's, kept across attempts). Declared first, so it lands before the run below.
  const started = useRef(false);
  useLayoutEffect(() => {
    if (startAt === undefined || started.current) return;
    started.current = true;
    cancelAnimation(clock);
    clock.value = startAt;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLayoutEffect(() => {
    if (!running) {
      cancelAnimation(clock);
      return;
    }
    let alive = true;
    const go = () => {
      if (!alive) return;
      const from = clock.value;
      clock.value = withTiming(CLOCK_SPAN_MS, { duration: Math.max(0, CLOCK_SPAN_MS - from), easing: Easing.linear });
    };
    if (AppState.currentState !== 'background') go();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') go();
      else cancelAnimation(clock);
    });
    return () => {
      alive = false;
      sub.remove();
      cancelAnimation(clock);
    };
  }, [clock, running]);
}

/**
 * Moves the line toward `target`, the latest confirmed stop. A newer target
 * replaces the running one (quick steps coalesce). Under reduced motion each
 * stop is a discrete mark. A new attempt starts its line where it is told.
 */
export function useThreadProgress(progress: SharedValue<number>, target: number, still: boolean, attempt: number) {
  useLayoutEffect(() => {
    cancelAnimation(progress);
    progress.value = target; // a new attempt: the line restarts at its own stop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  // Cancelled in the commit that unmounts the launch (see useFlightClock).
  useLayoutEffect(() => {
    if (still) {
      cancelAnimation(progress);
      progress.value = target;
      return;
    }
    progress.value = withTiming(target, { duration: ADVANCE_MS, easing: THREAD_EASE });
    return () => cancelAnimation(progress);
  }, [progress, target, still]);
}

/**
 * Colours for the drawing under the current light: linen and ink by day, night
 * paper and pale feathers at night. `compact` (S05, a chapter page) draws on the
 * reading light's own paper and ink, so it holds in dawn, day, dusk and night.
 */
export function useFlightColours(compact = false) {
  const { resolved, palette } = useAppearance();
  const night = resolved === 'night';
  return {
    ground: night || compact ? palette.paper : tokens.color.paper,
    ink: night || compact ? palette.ink : tokens.light.palette.day.ink,
    thread: night ? tokens.passage.thread.night : tokens.passage.thread.day,
    guide: night ? tokens.passage.guide.night : tokens.passage.guide.day,
    muted: night ? palette.muted : tokens.light.palette.day.muted,
  };
}

interface DrawingProps {
  values: FlightValues;
  width: number;
  /** Reduced motion: one still pose, discrete marks, no clock. */
  /** Read is the visible tab. The clock stops while hidden and resumes from the same time (no new lift-off). */
  active?: boolean;
  still: boolean;
  /** For the departing image: the Slide's progress 0..1 and the amount the line had reached. */
  departure?: { t: SharedValue<number>; from: number };
  /**
   * S05: the smaller chapter drawing, the top 760 × 458 of the view box
   * (mockup Chapter load), on the reading light's paper, fading in as it appears.
   */
  small?: boolean;
  /** S05: where the flight clock starts when this drawing mounts (a chapter's attempt). */
  startAt?: number;
}

/**
 * The launch drawing: the bird, its thread and the fine guide with its stops,
 * in the bounded 760 × 710 view box. Nothing is drawn when artwork is off.
 */
// Memoised, with stable props from its callers: a parent's re-render must not
// re-send this view's mount-time animated props over the live frame (S01 fix 1).
export const SwallowFlight = memo(function SwallowFlight({ values, width, still, departure, active = true, small = false, startAt }: DrawingProps) {
  const { artwork } = useAppearance();
  const colours = useFlightColours(small);
  useFlightClock(values.clock, artwork && !still && active, startAt);
  const { clock, progress } = values;
  const dt = departure?.t;
  const from = departure?.from ?? 0;

  const frame = useDerivedValue(() => {
    const d = dt ? departureAt(dt.value, from) : null;
    const amount = d ? d.amount : progress.value;
    const p = placeFlight(clock.value, amount, small, still, d ? d.exit : 0);
    return { s: swallowPaths(p), th: threadPath(p, small, amount), stops: guideStops(small, amount), reveal: p.reveal };
  });

  const guideProps = useAnimatedProps(() => ({ opacity: frame.value.reveal }));
  const threadProps = useAnimatedProps(() => ({ d: frame.value.th.d, strokeWidth: frame.value.th.width }));

  if (!artwork || width <= 0) return null;
  const line = track(small);
  const viewH = small ? CHAPTER_VIEW_H : VIEW_H;
  const drawing = (
      <Svg width={width} height={(width * viewH) / VIEW_W} viewBox={`0 0 ${VIEW_W} ${viewH}`}>
        <AnimatedPath animatedProps={guideProps} d={`M${line.left} ${line.y}H${line.right}`} stroke={colours.guide} strokeWidth={small ? 1.7 : 2} fill="none" />
        {STOPS.map((_, i) => (
          <StopMark key={i} index={i} frame={frame} colours={colours} />
        ))}
        <AnimatedPath animatedProps={threadProps} stroke={colours.thread} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <SwallowBird frame={frame} ink={colours.ink} ground={colours.ground} />
      </Svg>
  );
  // The chapter drawing fades in from the clock as it appears (ChapterFade). The
  // launch's is there from the splash: a plain View, so no extra mapper runs at launch or hand-off.
  return small ? (
    <ChapterFade clock={clock} still={still}>
      {drawing}
    </ChapterFade>
  ) : (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {drawing}
    </View>
  );
});

/** Anything carrying the bird's paths for this frame (a derived value). */
export type BirdFrame = { readonly value: { s: SwallowPaths } };

/**
 * The swallow itself, back to front: far wing and its cuts, body and forked
 * tail with their cuts, the eye, near wing and its feather cuts. Eight
 * animated nodes for an <Svg> parent, built from `frame` on the UI thread.
 * seal-flow S02: shared by the launch and chapter drawings and the seal's
 * (src/flow/SealFlight.tsx), so there is one bird, never a second asset.
 */
// Memoised: its props are a derived value and two colours, so a parent's commit never re-sends them.
export const SwallowBird = memo(function SwallowBird({ frame, ink, ground }: { frame: BirdFrame; ink: string; ground: string }) {
  const farProps = useAnimatedProps(() => ({ d: frame.value.s.far }));
  const farCutProps = useAnimatedProps(() => ({ d: frame.value.s.farCuts, fillOpacity: frame.value.s.farCutAlpha }));
  const bodyProps = useAnimatedProps(() => ({ d: frame.value.s.body }));
  const bodyCutProps = useAnimatedProps(() => ({ d: frame.value.s.bodyCuts }));
  const nearProps = useAnimatedProps(() => ({ d: frame.value.s.near }));
  const nearCutProps = useAnimatedProps(() => ({ d: frame.value.s.nearCuts, fillOpacity: frame.value.s.nearCutAlpha }));
  const eyeProps = useAnimatedProps(() => ({ cx: frame.value.s.eye.x, cy: frame.value.s.eye.y, r: frame.value.s.eye.r }));
  const pupilProps = useAnimatedProps(() => ({ cx: frame.value.s.pupil.x, cy: frame.value.s.pupil.y, r: frame.value.s.pupil.r }));
  return (
    <>
      <AnimatedPath animatedProps={farProps} fill={ink} />
      <AnimatedPath animatedProps={farCutProps} fill={ground} />
      <AnimatedPath animatedProps={bodyProps} fill={ink} />
      <AnimatedPath animatedProps={bodyCutProps} fill={ground} />
      <AnimatedCircle animatedProps={eyeProps} fill={ground} />
      <AnimatedCircle animatedProps={pupilProps} fill={ink} />
      <AnimatedPath animatedProps={nearProps} fill={ink} />
      <AnimatedPath animatedProps={nearCutProps} fill={ground} />
    </>
  );
});

/** S05: the chapter drawing's fade-in, driven by the flight clock on the UI thread. Only the small drawing mounts it. */
function ChapterFade({ clock, still, children }: { clock: SharedValue<number>; still: boolean; children: ReactNode }) {
  const fade = useAnimatedStyle(() => ({ opacity: chapterReveal(clock.value, still) }));
  return (
    <Animated.View style={fade} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {children}
    </Animated.View>
  );
}

type Frame = { readonly value: { stops: GuideStop[]; reveal: number } };

/**
 * One stop on the guide: an open ring until the thread reaches it, then a
 * filled mark. Two fixed-colour circles crossfaded by opacity, so no colour is
 * animated. A stop the loop sits on is not drawn (mockup `guide`).
 */
function StopMark({ index, frame, colours }: { index: number; frame: Frame; colours: ReturnType<typeof useFlightColours> }) {
  const open = useAnimatedProps(() => {
    const m = frame.value.stops[index];
    return { cx: m.x, cy: m.y, r: m.r, opacity: m.hidden || m.passed ? 0 : frame.value.reveal };
  });
  const filled = useAnimatedProps(() => {
    const m = frame.value.stops[index];
    return { cx: m.x, cy: m.y, r: m.r, opacity: m.hidden || !m.passed ? 0 : frame.value.reveal };
  });
  return (
    <>
      <AnimatedCircle animatedProps={open} fill={colours.ground} stroke={colours.guide} strokeWidth={1.95} />
      <AnimatedCircle animatedProps={filled} fill={colours.thread} stroke={colours.thread} strokeWidth={1.95} />
    </>
  );
}

/**
 * The page the bird leaves on (mockup `finishDrawing`): an inert image of the
 * launch page that slides off to the left over one Slide while the thread runs
 * to its end and the bird rises away. The reading beneath is already mounted
 * and live; this takes no touch and is hidden from TalkBack. It ends at once
 * when the app leaves the foreground, and calls `onDone` exactly once.
 */
export const SwallowDeparture = memo(function SwallowDeparture({
  values,
  from,
  width,
  height,
  onDone,
}: {
  values: FlightValues;
  /** The line's amount when the reading became ready. */
  from: number;
  /** The window, as the launch drawing used it, so the image starts exactly where the flight was. */
  width: number;
  height: number;
  onDone: () => void;
}) {
  const colours = useFlightColours();
  const t = useSharedValue(0);

  // A layout effect, cancelled in the commit that removes the panel (see useFlightClock).
  useLayoutEffect(() => {
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      onDone();
    };
    t.value = withTiming(1, { duration: SLIDE_MS, easing: Easing.linear }, (finished) => {
      if (finished) runOnJS(end)();
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') end();
    });
    return () => {
      ended = true; // a completion arriving after unmount calls nothing
      sub.remove();
      cancelAnimation(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Both from one shift: the page's trailing edge, and S01's woven seam riding
  // on it, widest as it crosses the middle of the screen (plate `release`).
  const panel = useAnimatedStyle(() => ({ transform: [{ translateX: -width * departureAt(t.value, 0).shift }] }));
  const seam = useAnimatedStyle(() => {
    const shift = departureAt(t.value, 0).shift;
    const l = seamWidth(shift);
    return {
      opacity: l > 0 ? 1 : 0,
      transform: [{ translateX: width * (1 - shift) - SEAM_PEAK / 2 }, { scaleX: l / SEAM_PEAK }],
    };
  });
  const departure = useMemo(() => ({ t, from }), [t, from]);
  const at = launchBox(width, height);

  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colours.ground }, panel]}>
        <View style={{ position: 'absolute', top: at.top, left: at.left }}>
          <SwallowFlight values={values} width={at.width} still={false} departure={departure} />
        </View>
      </Animated.View>
      <Animated.View style={[styles.seam, { height }, seam]}>
        <SeamCloth height={height} />
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  seam: { position: 'absolute', top: 0, left: 0, width: SEAM_PEAK, overflow: 'hidden' },
});

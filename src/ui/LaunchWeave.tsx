import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';
import { OpeningMark } from './art/Binding';
import { ActionButton } from './controls';
import { clothSize, geometry, pointsToPath, polylineLength, ridesOver, warpPath, weftPoints } from './loom';
import { useMotion } from './motion';
import { releaseSplash } from '../startup/splash';
import { mark } from '../startup/timing';
import { tokens } from './tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);

// A fixed synthetic 11-chapter/21-day pattern — never derived from the
// reader's own history, never looped, never labelled as percent progress
// (docs/plans/app-quality-foundations/plan.html, active-weft launch).
const ROWS = 21;
const CHAPTERS = 11;
// rowPlan()/warpSett() in ./loom clamp sy/sx to MAX_ROW_PITCH/MAX_SETT (16) on
// any real screen, so a naive geometry(screenW, screenH, 11, 21-true) always
// lands on a 180x340 box at pitch 16. Scaling that box (and inverse-scaling
// stroke width) by 1.625 reproduces the approved mockup's 26px pitch exactly,
// without touching loom.ts's shared constants.
const SCALE = 1.625;
// The slack field's first/last row spans reach this many rows past the
// visible band so the warp never looks clipped at the top/bottom edge.
const EXTRA_ROWS = 3;

const START_MS = tokens.motion.weftStartMs;
const ROW_MS = tokens.motion.weftRowMs;
const WEFT_MS = tokens.motion.weftPassMs;
const TENSION_MS = tokens.motion.tensionMs;
/** The watchdog: past this, still loading, Retry is offered (motion or not). */
const STALL_MS = 14000;
/** The book's woven bookmark, laid over the loom, as a share of the cloth's width. */
const MARK_SHARE = 0.5;

const weftStart = (j: number) => START_MS + j * ROW_MS;

const STROKE_WIDTH = {
  slack: 2 / SCALE,
  taut: 2.5 / SCALE,
  weft: 3.2 / SCALE,
  over: 2.5 / SCALE,
};

interface LaunchWeaveProps {
  width: number;
  height: number;
  /** True once the real session load has resolved: the weave gives way at once. */
  done: boolean;
  /** Called as soon as `done` is true, so the caller can unmount this. No minimum duration. */
  onDismissed: () => void;
  /** Offered only once the sequence has run past STALL_MS while still loading. */
  onRetry: () => void;
  /** The book being opened, for its bookmark; omitted before one is known (first run). */
  book?: string | null;
}

/**
 * The launch state: a decorative, full-page relative of Cloth (see
 * src/flow/ThreadRail.tsx, src/flow/SealZone.tsx) that inserts weft row by
 * row rather than revealing a pre-painted graphic — every taut-warp/fell-line
 * reveal is caused by that row's own weft pass finishing, not by an
 * independent timer.
 *
 * interface-audit S11 (mockup launch): the book's bookmark lies over the
 * threads while the reading is genuinely pending. Ready releases at once, with
 * no minimum duration; a failed load replaces this with Flow's error state.
 * The splash is released on the first frame, the watchdog offers Retry past
 * STALL_MS whatever the motion setting, and reduced motion draws the woven
 * cloth still (the static fallback).
 */
export function LaunchWeave({ width, height, done, onDismissed, onRetry, book }: LaunchWeaveProps) {
  const { reduced: reducedMotion } = useMotion();
  const [statusText, setStatusText] = useState(reducedMotion ? 'Preparing today’s reading…' : '');
  const [stalled, setStalled] = useState(false);

  const { slackGeom, tautGeom, nativeSize, size } = useMemo(() => {
    const slack = geometry(width, height, CHAPTERS, new Array(ROWS).fill(false));
    const taut = geometry(width, height, CHAPTERS, new Array(ROWS).fill(true));
    const box = clothSize(taut);
    return {
      slackGeom: slack,
      tautGeom: taut,
      nativeSize: box,
      size: { width: box.width * SCALE, height: box.height * SCALE },
    };
  }, [width, height]);

  const bandBottomPx = (j: number) => (tautGeom.pad + (j + 0.5) * tautGeom.sy) * SCALE;
  const fellY = useSharedValue(reducedMotion ? bandBottomPx(ROWS - 1) : 0);

  useEffect(() => {
    // Approximately the weave's first painted frame (startup timing).
    const frame = requestAnimationFrame(() => {
      mark('weaveFirstFrame');
      releaseSplash();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // The watchdog runs under reduced motion too: loading never hides Retry.
  useEffect(() => {
    const stall = setTimeout(() => setStalled(true), STALL_MS);
    return () => clearTimeout(stall);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    const showStatus = setTimeout(() => setStatusText('Preparing today’s reading…'), START_MS);
    return () => clearTimeout(showStatus);
  }, [reducedMotion]);

  useEffect(() => {
    if (done) onDismissed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const cols = tautGeom.sett.drawnCols;
  const rows = useMemo(
    () =>
      Array.from({ length: ROWS }, (_, j) => {
        const slackFrom = j === 0 ? -EXTRA_ROWS : j;
        const slackTo = j === ROWS - 1 ? ROWS - 1 + EXTRA_ROWS : j;
        const slackPaths = Array.from({ length: cols }, (_, i) => warpPath(slackGeom, i, slackFrom, slackTo));
        const tautPaths = Array.from({ length: cols }, (_, i) => warpPath(tautGeom, i, j, j));
        const overPaths = Array.from({ length: cols }, (_, i) => i)
          .filter((i) => ridesOver(i, j))
          .map((i) => warpPath(tautGeom, i, j, j));
        const points = weftPoints(tautGeom, j);
        const weftD = pointsToPath(j % 2 === 1 ? [...points].reverse() : points);
        const weftLength = polylineLength(points);
        return { j, slackPaths, tautPaths, overPaths, weftD, weftLength, fellTargetPx: bandBottomPx(j) };
      }),
    [slackGeom, tautGeom, cols],
  );

  const fellStyle = useAnimatedStyle(() => ({ height: fellY.value }));

  return (
    <View style={styles.wrap}>
      <View style={[styles.field, { width: size.width, height: size.height }]}>
        <Svg
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${nativeSize.width} ${nativeSize.height}`}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        >
          {rows.map((row) => (
            <LaunchRow
              key={row.j}
              slackPaths={row.slackPaths}
              tautPaths={row.tautPaths}
              overPaths={row.overPaths}
              weftD={row.weftD}
              weftLength={row.weftLength}
              startMs={weftStart(row.j)}
              fellTargetPx={row.fellTargetPx}
              fellY={fellY}
              reducedMotion={reducedMotion}
            />
          ))}
        </Svg>
        <Animated.View style={[styles.fell, fellStyle]} pointerEvents="none">
          <View style={styles.fellMark} />
        </Animated.View>
        {book ? (
          <View style={styles.markWrap} pointerEvents="none">
            <OpeningMark book={book} width={size.width * MARK_SHARE} />
          </View>
        ) : null}
      </View>
      <Text style={styles.status} accessibilityRole="text" accessibilityLiveRegion="polite">
        {statusText}
      </Text>
      {stalled && !done && (
        <View style={styles.stalledWrap}>
          <Text style={styles.stalledText}>This is taking longer than expected.</Text>
          <ActionButton label="Retry" onPress={onRetry} />
        </View>
      )}
    </View>
  );
}

interface LaunchRowProps {
  slackPaths: string[];
  tautPaths: string[];
  overPaths: string[];
  weftD: string;
  weftLength: number;
  startMs: number;
  fellTargetPx: number;
  fellY: SharedValue<number>;
  reducedMotion: boolean;
}

function LaunchRow({
  slackPaths,
  tautPaths,
  overPaths,
  weftD,
  weftLength,
  startMs,
  fellTargetPx,
  fellY,
  reducedMotion,
}: LaunchRowProps) {
  const weftDash = useSharedValue(reducedMotion ? 0 : weftLength);
  const slackOpacity = useSharedValue(reducedMotion ? 0 : 0.34);
  const wovenOpacity = useSharedValue(reducedMotion ? 0.95 : 0);

  useEffect(() => {
    if (reducedMotion) {
      fellY.value = fellTargetPx; // the last row to run this effect wins, landing on the finished position
      return;
    }
    weftDash.value = withDelay(
      startMs,
      withTiming(0, { duration: WEFT_MS, easing: Easing.linear }, (finished) => {
        if (finished) {
          slackOpacity.value = withTiming(0, { duration: TENSION_MS });
          wovenOpacity.value = withTiming(0.95, { duration: TENSION_MS });
          fellY.value = withTiming(fellTargetPx, { duration: TENSION_MS });
        }
      }),
    );
    return () => {
      cancelAnimation(weftDash);
      cancelAnimation(slackOpacity);
      cancelAnimation(wovenOpacity);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const weftProps = useAnimatedProps(() => ({ strokeDashoffset: weftDash.value }));
  const slackProps = useAnimatedProps(() => ({ opacity: slackOpacity.value }));
  const wovenProps = useAnimatedProps(() => ({ opacity: wovenOpacity.value }));

  return (
    <>
      <AnimatedG animatedProps={slackProps}>
        {slackPaths.map((d, i) => (
          <Path key={`s${i}`} d={d} stroke={tokens.color.warp} strokeWidth={STROKE_WIDTH.slack} strokeLinecap="round" fill="none" />
        ))}
      </AnimatedG>
      <AnimatedPath
        d={weftD}
        stroke={tokens.color.thread}
        strokeWidth={STROKE_WIDTH.weft}
        strokeOpacity={0.92}
        strokeLinecap="round"
        strokeDasharray={weftLength}
        animatedProps={weftProps}
        fill="none"
      />
      <AnimatedG animatedProps={wovenProps}>
        {tautPaths.map((d, i) => (
          <Path key={`t${i}`} d={d} stroke={tokens.color.warp} strokeWidth={STROKE_WIDTH.taut} strokeLinecap="round" fill="none" />
        ))}
        {overPaths.map((d, i) => (
          <Path key={`o${i}`} d={d} stroke={tokens.color.warp} strokeWidth={STROKE_WIDTH.over} strokeLinecap="round" fill="none" />
        ))}
      </AnimatedG>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.color.paper,
    gap: 12,
  },
  field: {
    position: 'relative',
  },
  fell: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    justifyContent: 'flex-end',
  },
  fellMark: {
    height: 2,
    marginHorizontal: 10,
    borderRadius: 1,
    backgroundColor: tokens.color.thread,
    opacity: 0.55,
  },
  status: {
    minHeight: 20,
    fontFamily: tokens.font.display,
    fontSize: 15,
    color: tokens.color.ink60,
  },
  stalledWrap: {
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  stalledText: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    color: tokens.color.ink60,
    textAlign: 'center',
  },
  markWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

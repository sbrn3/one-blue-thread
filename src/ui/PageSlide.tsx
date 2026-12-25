import type React from 'react';
import { createContext, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { G, Line, Path } from 'react-native-svg';
import { PAPER as SCENE_PAPER, SHADOW as SCENE_SHADOW, W as SCENE_W } from '../tapestry/scene';
import { useAppearance } from './Appearance';
import { easing, osMotion, useMotion } from './motion';
import {
  contactLength,
  ease,
  easeOut,
  placeAt,
  progressAt,
  ribbonCurve,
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

/** True while the viewport's own pages are sliding: nested page motion stays still (S02). */
export const SlideMoving = createContext(false);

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
  /** Whether a pair is sliding, read only by SlideLayer, so a slide never re-renders the caller's pages. */
  readonly moving: MovingFlag;
  readonly measure: (width: number) => void;
}

/** A tiny external store: the caller of usePageSlide never re-renders when a slide starts or ends. */
interface MovingFlag {
  get(): boolean;
  set(value: boolean): void;
  subscribe(fn: () => void): () => void;
}

function movingFlag(): MovingFlag {
  let value = false;
  const fns = new Set<() => void>();
  return {
    get: () => value,
    set(v) {
      if (v === value) return;
      value = v;
      for (const fn of [...fns]) fn();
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
export function usePageSlide(key: string, order: readonly string[], enabled: boolean, fresh = false): PageSlide {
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
  const pending = useRef<number | null>(null);
  const dropPending = useCallback(() => {
    if (pending.current !== null) cancelAnimationFrame(pending.current);
    pending.current = null;
  }, []);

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
    const next = tracker.change(key, measured.current, still.current || AppState.currentState === 'background', progress);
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
    const go = () => {
      pending.current = null;
      if (tracker.run?.gen !== g) return;
      phase.value = withTiming(g + 1, { duration, easing: easing('linear') }, (finished) => {
        if (finished) runOnJS(finish)(g);
      });
    };
    if (freshRef.current && next.start === 0) {
      pending.current = requestAnimationFrame(() => {
        pending.current = requestAnimationFrame(go);
      });
    } else go();
    setMoving(true);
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
 * `padLeft` and `padRight` are the ribbon's side paddings, so the ribbon thread meets the tab centres.
 */
export function SlideLayer({
  slide,
  style,
  padLeft,
  padRight,
  children,
}: {
  slide: PageSlide;
  style?: StyleProp<ViewStyle>;
  padLeft: number;
  padRight: number;
  children: React.ReactNode;
}) {
  const { artwork } = useAppearance();
  const moving = useSyncExternalStore(slide.moving.subscribe, slide.moving.get);
  const [height, setHeight] = useState(0);
  const { measure, repose } = slide;
  // After every commit of the panes (they are this layer's children, so they
  // commit with it), send the at-rest pose again. A running slide writes every frame anyway.
  useEffect(() => {
    if (!slide.moving.get()) repose();
  });
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      measure(e.nativeEvent.layout.width);
      setHeight(e.nativeEvent.layout.height);
    },
    [measure],
  );
  // `children` keep their identity when only this layer re-renders, so the pages do not.
  return (
    <View style={[style, styles.viewport]} onLayout={onLayout} collapsable={false}>
      <SlideRun.Provider value={slide.run}>
        <SlideMoving.Provider value={moving}>{children}</SlideMoving.Provider>
      </SlideRun.Provider>
      {artwork ? <SlideEdge slide={slide} padLeft={padLeft} padRight={padRight} height={height} /> : null}
    </View>
  );
}

/** One page of the viewport: placed by the shared position; everything else is the caller's. */
export function SlidePane({ slide, id, style, children, ...rest }: ViewProps & { slide: PageSlide; id: string }) {
  const { run, phase, width, pose } = slide;
  const me = slide.order.indexOf(id);
  const placed = useAnimatedStyle(() => {
    const r = run.value;
    const w = width.value;
    return { transform: [{ translateX: placeAt(me, r, w, progressAt(phase.value, r)) + pose.value * POSE_NUDGE }] };
  });
  return (
    <Animated.View {...rest} style={[style, placed]}>
      {children}
    </Animated.View>
  );
}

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
const SeamCloth = memo(function SeamCloth({ height }: { height: number }) {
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
function SeamSide({ slide, side, height }: { slide: PageSlide; side: -1 | 1; height: number }) {
  const { run, phase, width } = slide;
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

/** The seam's border and the ribbon thread: decoration only, untouchable and unspoken. */
function SlideEdge({ slide, padLeft, padRight, height }: { slide: PageSlide; padLeft: number; padRight: number; height: number }) {
  const { run, phase, width } = slide;
  const { resolved } = useAppearance();
  const seam = tokens.passage.seam;
  const thread = resolved === 'night' ? tokens.passage.thread.night : tokens.passage.thread.day;
  const count = slide.order.length;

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
      <SeamSide slide={slide} side={-1} height={height} />
      <SeamSide slide={slide} side={1} height={height} />
      {/* Along the ribbon's top, its middle 3 pt above its ends (pageMotion ribbonCurve: control at 6 pt). */}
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
  const { artwork, resolved } = useAppearance();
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
  if (!artwork || reduced) return null;
  const color = resolved === 'night' ? tokens.passage.thread.night : tokens.passage.thread.day;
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
  cloth: { position: 'absolute', top: 0, left: 0, width: SEAM_PEAK, overflow: 'hidden' },
  side: { position: 'absolute', top: 0, left: 0, width: SIDE, overflow: 'hidden' },
  // The curve's ends sit on the ribbon's top edge, half the stroke clipped below it, as drawn at y = h.
  ribbonThread: { position: 'absolute', left: 0, bottom: -P.ribbon.stroke / 2, width: RIBBON_BASE, height: RIBBON.height + P.ribbon.stroke / 2 },
  // Inside the target by 7 pt each side, 4 pt above its foot (mockup `r.y+r.h-4`).
  // Spans the whole target, so its width is the target's; the line is centred inside it (mockup `r.y+r.h-4`).
  contactBox: { position: 'absolute', left: 0, right: 0, bottom: P.contact.lift, height: P.contact.stroke, alignItems: 'center' },
  contact: { height: P.contact.stroke, borderRadius: P.contact.stroke / 2 },
});

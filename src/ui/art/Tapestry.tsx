import { Component, memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Image, InteractionManager, PixelRatio, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { cancelAnimation, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { wovenWithDetails } from '../../tapestry/clothCache';
import { cropScene, type ResolvedDetail } from '../../tapestry/details';
import {
  GLINT_GLOW,
  GLINT_GLOW_FADE,
  GLINT_GLOW_R,
  GLINT_STAR,
  glintStarPath,
  withoutRestingGlint,
} from '../../tapestry/glint';
import { gapFacts } from '../../tapestry/history';
import { coverTargets, inspectTargets } from '../../tapestry/linen';
import { fellRuns, revealOf, revealShape, shuttleAt, shuttleLight, type Point, type Reveal } from '../../tapestry/reveal';
import {
  REPLAY_GAP_PAUSE_MS,
  SEAL_GAP_PAUSE_MS,
  SEAL_REVEAL_MS,
  previewAt,
  replayFromSnapshot,
  type ReplayFrame,
  type ReplayHistory,
  type ReplayStatus,
} from '../../tapestry/replay';
import { H, PAPER, SHADOW, W, Y0, Y1, clothKey, drawsOf, type Gradient, type Node, type Scene, type SceneRepair, type WeaveSnapshot } from '../../tapestry/scene';
import { IconButton } from '../controls';
import { afterDrawnFrame } from '../frames';
import { easing, useMotion } from '../motion';
import { createPictureCache } from './pictureCache';
import { clearThumbnailImages, pictureToDataUri, queueThumbnail, thumbnailImage } from './thumbnailImage';

// tapestry-art S02–S09 — the woven hanging, drawn with React Native Skia: the
// scene's commands (src/tapestry/scene.ts) recorded once into a Skia picture
// in logical 760 × 504 units, then replayed at the column's width. No JS runs
// per thread per frame: strokes arrive already pooled by paint, the picture
// is cached for a bounded number of histories, and its box is reserved at the
// cloth's aspect ratio before anything is drawn.
//
// S08: reveal and replay animate a Reanimated clip (reveal.ts) over cached Skia
// pictures, honouring both OS and in-app reduced motion via `useMotion`.
// Pause freezes the shared value and timer, resume continues from where it
// paused, and leaving resets to complete and releases derived state. No
// haptics, prompts, log writes or notifications ever fire here.
//
// S09: committed verse details render strictly under the final grain pass.
// A thumbnail records the same committed scene culled to its crop
// (`cropScene`: the original commands that reach it, nothing redrawn),
// rasterises it once on a CPU surface into a PNG data URI shown by RN's own
// <Image> (thumbnailImage.ts), so the offer sheet adds no live GL surface.
// Thumbnails are kept in their own small cache so the sheet never evicts the
// journal's cloth, and built one per frame so five offers never block in one
// burst. The journal's Canvas is memoised on picture and size: a parent
// re-render (replay progress, the sheet opening, a thumbnail arriving) never
// re-presents a static cloth.
//
// S09 speed: every surface draws from one woven scene per history
// (clothCache.ts): the journal, each offer's thumbnail and the cloth after a
// pick add their details to that cached scene and never reweave it. After a
// pick the previous picture of the same cloth stays on screen until the new
// one is recorded, and a replay records the next step's picture while the
// current step plays.
//
// Safety: Skia is loaded lazily. A dev client built before the dependency, a
// failed build or a failed draw shows `fallback` (the existing BookCloth)
// instead, and the reading stays sealed either way.

type SkiaModule = typeof import('@shopify/react-native-skia');
type SkPicture = import('@shopify/react-native-skia').SkPicture;

let skia: SkiaModule | null | undefined;
function loadSkia(): SkiaModule | null {
  if (skia !== undefined) return skia;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    skia = require('@shopify/react-native-skia') as SkiaModule;
  } catch {
    skia = null;
  }
  return skia;
}

/** The most woven pictures kept in memory at once (never written anywhere). */
export const MAX_PICTURES = 4;
/** A recorded cloth and (S07) the repairs laid in it, whose bounds place the tap targets. */
interface Drawn {
  picture: SkPicture;
  repairs: SceneRepair[];
  /** What it was recorded from: a split sitting's reveal records it again without its resting glint. */
  scene: Scene;
}
/** Bounded, plus the cloth on screen pinned for the seal handoff (pictureCache.ts). */
const pictures = createPictureCache<Drawn>(MAX_PICTURES);

/**
 * A history's identity on one panel: the same coverage, light and committed
 * verse details always map to the same picture (S06/S09). A long book hangs
 * in panels of twenty chapters (S05), so the panel holding `chapter` is part
 * of the key.
 */
export function snapshotKey(s: WeaveSnapshot, chapter = 1, details?: readonly ResolvedDetail[]): string {
  const base = clothKey(s, chapter);
  if (!details || details.length === 0) return base;
  return JSON.stringify([base, details.map((d) => d.previewKey)]);
}

/** Forget every derived picture (a replaced database, history, or saved pick). Nothing was ever written anywhere. */
export function clearTapestryPictures(): void {
  pictures.clear();
  clearThumbnailImages();
}

type SkPath = import('@shopify/react-native-skia').SkPath;
// S09 speed: parsing SVG path strings is most of recording a picture, and a
// pick, a thumbnail or a replay step re-records mostly the same nodes of a
// cached scene (clothCache.ts). Scene nodes are never changed once built, and
// a picture copies each path when it draws it, so a node's parsed path is
// kept with the node and reused.
const parsed = new WeakMap<object, { d: string; path: SkPath }>();
function pathOf(S: SkiaModule, node: object, d: string, what: string): SkPath {
  const hit = parsed.get(node);
  if (hit && hit.d === d) return hit.path;
  const path = S.Skia.Path.MakeFromSVGString(d);
  if (!path) throw new Error(what);
  parsed.set(node, { d, path });
  return path;
}
const excludes = new WeakMap<object, object>();
/** A stand-in key for a group's exclude path, distinct from its clip path. */
function excludeKey(node: object): object {
  let k = excludes.get(node);
  if (!k) excludes.set(node, (k = {}));
  return k;
}

function record(S: SkiaModule, scene: Scene): SkPicture {
  const { Skia, ClipOp, PaintStyle, StrokeCap, StrokeJoin, TileMode, createPicture } = S;
  const colour = (hex: string, alpha: number) => {
    const c = Skia.Color(hex);
    c[3] = alpha;
    return c;
  };
  const shader = (g: Gradient) => {
    const colours = g.stops.map((s) => colour(s.color, s.alpha));
    const at = g.stops.map((s) => s.at);
    return g.kind === 'linear'
      ? Skia.Shader.MakeLinearGradient({ x: g.x0, y: g.y0 }, { x: g.x1, y: g.y1 }, colours, at, TileMode.Clamp)
      : Skia.Shader.MakeRadialGradient({ x: g.cx, y: g.cy }, g.r, colours, at, TileMode.Clamp);
  };
  return createPicture(
    (canvas) => {
      const draw = (node: Node) => {
        if (node.kind === 'group') {
          canvas.save();
          if (node.clip) {
            const clip = pathOf(S, node, node.clip, `clip ${node.id}`);
            canvas.clipPath(clip, ClipOp.Intersect, true);
          }
          if (node.exclude) {
            // S07/S08/S09: protected shapes, nearer foliage and linen patches stay whole.
            const cut = pathOf(S, excludeKey(node), node.exclude, `exclude ${node.id}`);
            canvas.clipPath(cut, ClipOp.Difference, true);
          }
          node.items.forEach(draw);
          canvas.restore();
          return;
        }
        const path = pathOf(S, node, node.d, `path ${node.id}`);
        const paint = Skia.Paint();
        paint.setAntiAlias(true);
        if (typeof node.paint === 'string') {
          if (!node.paint.startsWith('#')) throw new Error(`unresolved paint ${node.paint}`);
          paint.setColor(colour(node.paint, node.alpha));
        } else {
          paint.setShader(shader(node.paint));
          paint.setAlphaf(node.alpha);
        }
        if (node.style === 'stroke') {
          paint.setStyle(PaintStyle.Stroke);
          paint.setStrokeWidth(node.width);
          paint.setStrokeCap(StrokeCap.Round);
          paint.setStrokeJoin(StrokeJoin.Round);
          if (node.dash) paint.setPathEffect(Skia.PathEffect.MakeDash([node.dash[0], node.dash[1]], node.dash[2]));
        } else paint.setStyle(PaintStyle.Fill);
        canvas.drawPath(path, paint);
      };
      draw(scene.root);
    },
    { width: W, height: H },
  );
}

/** Build (or reuse) the picture for a history (with optional committed details); null when Skia is unavailable or the build fails. */
function pictureFor(snapshot: WeaveSnapshot, chapter: number, details?: readonly ResolvedDetail[]): Drawn | null {
  const S = loadSkia();
  if (!S) return null;
  const key = snapshotKey(snapshot, chapter, details);
  const hit = pictures.get(key);
  if (hit) return hit;
  const scene = wovenWithDetails(snapshot, chapter, details);
  if (!scene || drawsOf(scene.root).length === 0) return null;
  const drawn = { picture: record(S, scene), repairs: scene.repairs ?? [], scene };
  pictures.set(key, drawn);
  return drawn;
}

/** Kept with its cloth, so a paused step resumes on the same picture. */
const quiets = new WeakMap<Drawn, { x: number; y: number; picture: SkPicture | null }>();
/**
 * The same cloth without the glint resting at `rest` (glint.ts), for the frames
 * in which the shuttle carries that light; null for a cloth with none there.
 * Only a part-read chapter needs one. Its nodes, and so their parsed paths, are
 * the cloth's own.
 */
function quietOf(drawn: Drawn | null, rest: Point | null | undefined): SkPicture | null {
  const S = loadSkia();
  if (!S || !drawn || !rest) return null;
  const hit = quiets.get(drawn);
  if (hit && hit.x === rest.x && hit.y === rest.y) return hit.picture;
  let picture: SkPicture | null = null;
  try {
    const scene = withoutRestingGlint(drawn.scene, rest);
    if (scene !== drawn.scene) picture = record(S, scene);
  } catch {
    picture = null;
  }
  quiets.set(drawn, { x: rest.x, y: rest.y, picture });
  return picture;
}

export { MAX_THUMBNAILS } from './thumbnailImage';

/** Thumbnail cache key: the history, its details, the crop and the drawn box. */
function thumbnailKey(
  snapshot: WeaveSnapshot,
  chapter: number,
  details: readonly ResolvedDetail[] | undefined,
  crop: readonly [number, number, number, number],
  width: number,
  height: number,
): string {
  return JSON.stringify([snapshotKey(snapshot, chapter, details), crop, width, height]);
}

/**
 * The committed scene culled to one crop, recorded, then rasterised once off
 * screen into a PNG data URI; reused for the same history, details, crop and
 * box. Null (the fallback) when Skia, the cloth or the CPU surface is missing.
 */
function thumbnailFor(
  snapshot: WeaveSnapshot,
  chapter: number,
  details: readonly ResolvedDetail[] | undefined,
  crop: readonly [number, number, number, number],
  width: number,
  height: number,
): string | null {
  const S = loadSkia();
  if (!S) return null;
  return thumbnailImage(thumbnailKey(snapshot, chapter, details, crop, width, height), () => {
    // The offers share the journal's woven cloth (clothCache.ts): never rewoven here.
    const scene = wovenWithDetails(snapshot, chapter, details);
    if (!scene || drawsOf(scene.root).length === 0) return null;
    const picture = record(S, cropScene(scene, crop));
    try {
      return pictureToDataUri(S, picture, crop, width, height, PixelRatio.get());
    } finally {
      picture.dispose?.();
    }
  });
}

/**
 * A picture already recorded for this history, or null: never builds one, so
 * it is free to call while a new cloth is being woven (S08 seal handoff).
 */
function cachedPictureFor(snapshot: WeaveSnapshot, chapter: number, details?: readonly ResolvedDetail[]): Drawn | null {
  return pictures.peek(snapshotKey(snapshot, chapter, details)) ?? null;
}

function safePictureFor(snapshot: WeaveSnapshot, chapter: number, details?: readonly ResolvedDetail[]): Drawn | null {
  try {
    return pictureFor(snapshot, chapter, details);
  } catch {
    return null;
  }
}

/** The accessible name of one tap target: the facts of every repair it opens. */
export function inspectLabel(repairs: readonly SceneRepair[]): string {
  return repairs
    .map((r) => {
      const f = gapFacts(r);
      return `${f.line.replace(' · ', ', ')}, ${f.material.toLowerCase()}`;
    })
    .join('; ');
}

/** A render failure in Skia falls back rather than taking the journal down. */
class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export interface TapestryProps {
  snapshot: WeaveSnapshot;
  /** The sealed chapter: a long book shows the panel of twenty that holds it. Default 1. */
  chapter?: number;
  /** S09: committed verse details drawn strictly under the final grain pass. */
  details?: readonly ResolvedDetail[];
  /** Drawn width in points; measured from the column when omitted. */
  width?: number;
  /** Shown if Skia can't draw: the existing cloth. */
  fallback: ReactNode;
  /** What the cloth shows, for screen readers (the art itself carries no text). */
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  /**
   * S07: called with the repairs under a tapped patch of linen (one, or several
   * where crowded marks share one target), or null when the same patch is
   * tapped again. Without it, the patches are not interactive.
   */
  onInspect?: (repairs: SceneRepair[] | null) => void;
  /** The id of the first repair whose facts are showing, for the selected state. */
  inspecting?: string | null;
  /** S08: optional event-accurate replay timeline. Falls back to snapshot steps when omitted. */
  replayHistory?: ReplayHistory | null;
  /** S08: controlled playback status ('stopped' | 'paused' | 'resumed' | 'complete'). */
  replayStatus?: ReplayStatus;
  /** S08: 'seal' reveals only the newest step once; 'replay' walks from bare warp to complete. */
  replayMode?: 'seal' | 'replay';
  /** S08: increments on each explicit replay request so reopening never auto-replays. */
  replayRunId?: number;
  /** S08: reported on each frame step (and once immediately under reduced motion). */
  onReplayProgress?: (frame: ReplayFrame) => void;
  /** S08: called once when a reveal or replay reaches its final frame. */
  onReplayComplete?: (mode: 'seal' | 'replay') => void;
  /** S08: called when a reveal or replay is cancelled or unmounted mid-flight. */
  onReplayCancel?: (mode: 'seal' | 'replay') => void;
  /**
   * S08 seal handoff (plates e-return0…2): the cloth that was on screen before
   * this one, the open cloth just sealed. While this cloth's picture is being
   * recorded the earlier picture stays (never a blank box or the fallback), and
   * a fresh seal's reveal weaves the new band in over it. Used only when its
   * picture is already recorded; nothing is woven for it here.
   */
  before?: { snapshot: WeaveSnapshot; details?: readonly ResolvedDetail[] } | null;
}

export interface TapestryThumbnailProps {
  snapshot: WeaveSnapshot;
  chapter?: number;
  details?: readonly ResolvedDetail[];
  /** Logical 760 × 504 crop [left, top, width, height] from ResolvedDetail.crop. */
  crop: readonly [number, number, number, number];
  width?: number;
  height?: number;
  accessibilityLabel: string;
  fallback?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * S09 — picker thumbnail: the full tapestry's committed scene with this
 * offer's details, culled to the detail's resolved viewfinder rectangle.
 */
export function TapestryThumbnail({
  snapshot,
  chapter = 1,
  details,
  crop,
  width = 108,
  height = 78,
  accessibilityLabel,
  fallback = null,
  style,
}: TapestryThumbnailProps) {
  const key = thumbnailKey(snapshot, chapter, details, crop, width, height);
  const [state, setState] = useState<{ key: string; uri: string | null } | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    // Each job stands alone: a build that throws shows the fallback, and the
    // queue goes on to the next offer either way (thumbnailImage.ts). Jobs
    // wait until the sheet has finished rising.
    let cancel: (() => void) | null = null;
    let live = true;
    const after = InteractionManager.runAfterInteractions(() => {
      if (live) cancel = queueThumbnail(job);
    });
    return () => {
      live = false;
      after.cancel?.();
      cancel?.();
    };
    function job() {
      let uri: string | null = null;
      try {
        uri = thumbnailFor(snapshot, chapter, details, crop, width, height);
      } catch {
        uri = null;
      } finally {
        if (mountedRef.current) setState({ key, uri });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const ready = state?.key === key ? state : null;
  if (!loadSkia() || (ready && !ready.uri)) return <>{fallback}</>;

  // No Skia Canvas here: the offer sheet must add no live GL surface.
  return (
    <View
      style={[{ width, height, overflow: 'hidden', borderRadius: 4 }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {ready?.uri ? (
        <Image source={{ uri: ready.uri, width, height }} style={{ width, height }} resizeMode="stretch" fadeDuration={0} />
      ) : null}
    </View>
  );
}

/**
 * The woven cloth on ONE Skia Canvas (one live GL surface) at rest and in
 * motion. Memoised on the pictures and box alone, so a re-render of the
 * journal around it (replay progress, the offer sheet, inspect state) never
 * redraws or re-presents it.
 *
 * S09 freeze 2: a reveal used to mount a second Canvas for the previous
 * picture under an Animated.View mask, so every seal created a second
 * SurfaceTexture just as the offer sheet opened. Now the previous picture and
 * the clipped next picture are two layers inside this one Canvas; the clip
 * follows the same Reanimated value on the UI thread. At rest the tree is the
 * plain scaled picture, as before.
 */
const ClothCanvas = memo(
  function ClothCanvas({
    picture,
    revealing,
    prev,
    quiet,
    prevQuiet,
    width,
    height,
    progress,
    weaving,
  }: {
    picture: SkPicture;
    /** A reveal or replay step is running: the woven part of `picture` (reveal.ts) lies over `prev`. */
    revealing: boolean;
    /** The previous picture under the reveal (none from bare warp). */
    prev: SkPicture | null;
    /**
     * `picture` and `prev` without the woven chapter's resting glint, in their
     * place between the first frame and the last (null: that cloth has none).
     */
    quiet: SkPicture | null;
    prevQuiet: SkPicture | null;
    width: number;
    height: number;
    /** 0..1: how far this step is woven. */
    progress: SharedValue<number>;
    /** How the step's band is woven in (reveal.ts), or null for a plain wipe with no shuttle. */
    weaving: Reveal | null;
  }) {
    const { Canvas, Circle, Group, Path, Picture, RadialGradient, rect, usePathValue, vec } = loadSkia()!;
    // fidelity (plates e-return1, j-return1): the fell line rises across the
    // whole width while the picks lower down change behind the shuttle. Only
    // these two small paths and the glint move; both pictures stay as recorded.
    const clip = usePathValue((path) => {
      'worklet';
      for (const polygon of revealShape(weaving, progress.value)) path.addPoly(polygon, true);
    });
    // Whole until the step is woven, then gone: the last frame is the next cloth
    // alone, with none of the earlier one through the gaps in its fringe.
    const under = useDerivedValue(() => (progress.value >= 1 ? rect(0, 0, 0, 0) : rect(0, 0, W, H)));
    // A split sitting: the cloths with their resting glint are whole at the very
    // first frame and the very last. Between them the quiet ones are drawn, and
    // the shuttle's is the only light. Never more than two pictures in a frame.
    const atStart = useDerivedValue(() => (progress.value <= 0 ? rect(0, 0, W, H) : rect(0, 0, 0, 0)));
    const between = useDerivedValue(() => (progress.value > 0 && progress.value < 1 ? rect(0, 0, W, H) : rect(0, 0, 0, 0)));
    const atEnd = useDerivedValue(() => (progress.value >= 1 ? rect(0, 0, W, H) : rect(0, 0, 0, 0)));
    const fell = usePathValue((path) => {
      'worklet';
      for (const run of fellRuns(weaving, progress.value)) path.addPoly(run, false);
    });
    // The shuttle's glint rides that line, hidden before the first pick and once
    // the band is whole (a part-read band's comes to rest on its open edge). Both stay under the border, as loom.js stamps its edge last.
    const shuttle = useDerivedValue(() => {
      const at = weaving ? shuttleAt(weaving, progress.value) : { x: 0, y: 0 };
      return [{ translateX: at.x }, { translateY: at.y }];
    });
    const glintOpacity = useDerivedValue(() => shuttleLight(weaving, progress.value));
    return (
      <Canvas style={{ width, height }} pointerEvents="none">
        <Group transform={[{ scale: width / W }]}>
          {revealing ? (
            <>
              {prev ? (
                <Group clip={prevQuiet ? atStart : under}>
                  <Picture picture={prev} />
                </Group>
              ) : null}
              {prevQuiet ? (
                <Group clip={between}>
                  <Picture picture={prevQuiet} />
                </Group>
              ) : null}
              {quiet ? (
                <Group clip={between}>
                  <Group clip={clip}>
                    <Picture picture={quiet} />
                  </Group>
                </Group>
              ) : null}
              <Group clip={quiet ? atEnd : clip}>
                <Picture picture={picture} />
              </Group>
              {weaving ? (
                <Group clip={rect(0, Y0, W, Y1 - Y0)}>
                  <Path path={fell} style="stroke" strokeWidth={4.5} strokeCap="round" strokeJoin="round" color={SHADOW} />
                  <Path path={fell} style="stroke" strokeWidth={2} strokeCap="round" strokeJoin="round" color={PAPER} />
                  <Group transform={shuttle} opacity={glintOpacity}>
                    <Circle cx={0} cy={0} r={GLINT_GLOW_R}>
                      <RadialGradient
                        c={vec(0, 0)}
                        r={GLINT_GLOW_R}
                        colors={[GLINT_GLOW, GLINT_GLOW_FADE]}
                        positions={[0, 1]}
                      />
                    </Circle>
                    <Path path={STAR_PATH} color={GLINT_STAR} />
                  </Group>
                </Group>
              ) : null}
            </>
          ) : (
            <Picture picture={picture} />
          )}
        </Group>
      </Canvas>
    );
  },
  (a, b) =>
    a.picture === b.picture &&
    a.revealing === b.revealing &&
    a.prev === b.prev &&
    a.quiet === b.quiet &&
    a.prevQuiet === b.prevQuiet &&
    a.width === b.width &&
    a.height === b.height &&
    a.progress === b.progress &&
    a.weaving === b.weaving,
);

/** The glint's star outline, centred on the shuttle (built once). */
const STAR_PATH = glintStarPath();

/** The journal column's last measured width (points): a newly mounted cloth's first guess. */
let lastMeasured = 0;

/** A linen patch's tap target draws nothing of its own (fidelity, plate screen-dates). */
const QUIET_TARGET = { backgroundColor: 'transparent', borderWidth: 0 } as const;

interface ActiveStep {
  prevDrawn: Drawn | null;
  nextDrawn: Drawn;
  /** The two pictures without the woven chapter's resting glint, where they have one (quietOf). */
  prevQuiet: SkPicture | null;
  nextQuiet: SkPicture | null;
  stepIndex: number;
  totalSteps: number;
  stepMs: number;
  remainingMs: number;
  frame: ReplayFrame;
  /** How this step's band is woven in (null: a pause, or no art). */
  weaving: Reveal | null;
}

export function Tapestry({
  snapshot,
  chapter = 1,
  details,
  width,
  fallback,
  accessibilityLabel,
  style,
  onInspect,
  inspecting = null,
  replayHistory = null,
  replayStatus = 'stopped',
  replayMode = 'replay',
  replayRunId = 0,
  onReplayProgress,
  onReplayComplete,
  onReplayCancel,
  before = null,
}: TapestryProps) {
  const { reduced } = useMotion();
  // A cloth mounting where another just stood (the seal's handoff to the
  // journal) starts at the last measured column width, so its first frame is
  // drawn rather than an empty box; its own layout corrects it at once.
  const [measured, setMeasured] = useState(lastMeasured);
  const [state, setState] = useState<{ key: string; cloth: string; drawn: Drawn | null } | null>(null);
  const [active, setActive] = useState<ActiveStep | null>(null);

  const key = snapshotKey(snapshot, chapter, details);
  const cloth = clothKey(snapshot, chapter);
  const needsTimeline = replayHistory !== null || replayStatus !== 'stopped' || replayRunId > 0;
  const timeline = useMemo(
    () => (needsTimeline ? (replayHistory ?? replayFromSnapshot(snapshot, chapter)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [needsTimeline, replayHistory, key, chapter],
  );

  // Reanimated shared value driving the woven clip over cached Skia pictures.
  const maskProgress = useSharedValue(1);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** When the running step's clock started; null while it waits for its first drawn frame, or is paused. */
  const clockRef = useRef<number | null>(null);
  /** A step's clock, to start once its commit has been drawn (a fresh seal's steps). */
  const beginRef = useRef<(() => void) | null>(null);
  const cancelWaitRef = useRef<(() => void) | null>(null);
  const activeRef = useRef<ActiveStep | null>(null);
  activeRef.current = active;
  const runKeyRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const callbacksRef = useRef({ onReplayProgress, onReplayComplete, onReplayCancel });
  callbacksRef.current = { onReplayProgress, onReplayComplete, onReplayCancel };
  const modeRef = useRef<'seal' | 'replay'>(replayMode);
  modeRef.current = replayMode;
  const statusRef = useRef<ReplayStatus>(replayStatus);
  statusRef.current = replayStatus;

  /** Stops the step's clock, running or still waiting for its first frame. */
  const clearTimer = () => {
    clockRef.current = null;
    beginRef.current = null;
    cancelWaitRef.current?.();
    cancelWaitRef.current = null;
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimer();
      cancelAnimation(maskProgress);
      const wasActive = statusRef.current === 'resumed' || statusRef.current === 'paused';
      if (wasActive) callbacksRef.current.onReplayCancel?.(modeRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Build the final complete picture after the first frame so the reserved box paints first.
  useEffect(() => {
    const id = setTimeout(() => {
      const drawn = safePictureFor(snapshot, chapter, details);
      if (!mountedRef.current) return;
      if (drawn) pictures.show(key, drawn);
      setState({ key, cloth, drawn });
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, chapter]);

  const S = loadSkia();
  const ready = state?.key === key ? state : null;
  const w = width ?? measured;
  const finalDrawn = ready?.drawn && w > 0 ? ready.drawn : null;
  // A pick changes only the details on the same cloth: keep the previous
  // picture on screen while the new one is recorded, never a blank cloth.
  const held = !ready && state?.cloth === cloth && state.drawn && w > 0 ? state.drawn : null;
  // S08 seal handoff: the cloth just sealed stays until this one is recorded.
  const beforeKey = before ? snapshotKey(before.snapshot, chapter, before.details) : null;
  const beforeDrawn = useMemo(
    () => (before ? cachedPictureFor(before.snapshot, chapter, before.details) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [beforeKey],
  );
  const beforeRef = useRef<Drawn | null>(null);
  /** Set at a fresh seal's start: its first step weaves over `before`. */
  const handoffRef = useRef(false);
  beforeRef.current = beforeDrawn;
  const beforeShown = beforeDrawn && w > 0 ? beforeDrawn : null;
  // A fresh seal's reveal weaves over `before`: until its first step is set,
  // the earlier cloth stays (never one frame of the whole new cloth first).
  const awaitingReveal = beforeShown !== null && replayMode === 'seal' && replayStatus === 'resumed' && active === null && !reduced;
  const shown = awaitingReveal ? beforeShown : (finalDrawn ?? held ?? beforeShown);

  // Step runner: schedules one step at a time over cached pictures.
  const runStep = (stepIndex: number, fromProgress: number, overrideRemaining?: number, keepPrev?: Drawn | null) => {
    if (!mountedRef.current || !finalDrawn || !timeline || timeline.steps.length === 0) return;
    const steps = timeline.steps;

    if (stepIndex >= steps.length) {
      clearTimer();
      cancelAnimation(maskProgress);
      maskProgress.value = 1;
      setActive(null);
      callbacksRef.current.onReplayProgress?.(previewAt(timeline, 1));
      callbacksRef.current.onReplayComplete?.(modeRef.current);
      return;
    }

    const total = steps.length;
    const step = steps[stepIndex];
    const isLast = stepIndex === total - 1;
    const nextSnap = isLast ? timeline.finalWeave : step.weave;
    const prevSnap = stepIndex === 0 ? timeline.startWeave : steps[stepIndex - 1].weave;
    const nextDrawn = isLast ? finalDrawn : (safePictureFor(nextSnap, chapter) ?? finalDrawn);
    // A fresh seal weaves its band in over the cloth that was on screen (plates
    // e-return0…2): the same picture, details and all, so nothing jumps.
    // A resumed step keeps the picture it started over.
    const handoff = handoffRef.current ? beforeRef.current : null;
    handoffRef.current = false;
    const prevDrawn = keepPrev !== undefined ? keepPrev : (handoff ?? safePictureFor(prevSnap, chapter));
    const weaving = step.kind === 'contribution' ? revealOf(prevSnap, nextSnap, chapter, step.chapter) : null;

    const baseStepMs =
      modeRef.current === 'seal'
        ? step.kind === 'open-gap'
          ? SEAL_GAP_PAUSE_MS
          : SEAL_REVEAL_MS
        : step.kind === 'open-gap'
          ? REPLAY_GAP_PAUSE_MS
          : Math.max(250, Math.round(timeline.durationMs / Math.max(1, total)));
    const remainingMs = Math.max(16, overrideRemaining ?? Math.round(baseStepMs * (1 - fromProgress)));

    const frame = previewAt(timeline, (stepIndex + 0.5) / total);
    const nextActive: ActiveStep = {
      prevDrawn,
      nextDrawn,
      prevQuiet: quietOf(prevDrawn, weaving?.from),
      nextQuiet: quietOf(nextDrawn, weaving?.to),
      stepIndex,
      totalSteps: total,
      stepMs: baseStepMs,
      remainingMs,
      frame,
      weaving,
    };
    setActive(nextActive);
    callbacksRef.current.onReplayProgress?.(frame);

    // Record the next step's picture while this one plays, so the next step
    // starts at once (the last step is the final picture, already built).
    if (stepIndex + 2 < total) {
      const ahead = steps[stepIndex + 1].weave;
      setTimeout(() => {
        if (mountedRef.current && statusRef.current === 'resumed') safePictureFor(ahead, chapter);
      }, 0);
    }

    clearTimer();
    cancelAnimation(maskProgress);
    maskProgress.value = fromProgress;
    // The mask's animation and the step's timer are one clock, started together.
    const begin = () => {
      if (!mountedRef.current || statusRef.current !== 'resumed') return;
      clockRef.current = Date.now();
      maskProgress.value = withTiming(1, { duration: remainingMs, easing: easing('linear') });
      timerRef.current = setTimeout(() => {
        if (!mountedRef.current || statusRef.current !== 'resumed') return;
        runStep(stepIndex + 1, 0);
      }, remainingMs);
    };
    // A fresh seal's step waits for its own commit to be drawn: started here, the
    // clock ran on the UI thread before Skia had this step's layers, and a slow
    // first draw used up the whole reveal (old cloth, then the new one complete).
    // A replay, or a step resumed part way, has its cloth moving already.
    if (modeRef.current === 'seal' && fromProgress === 0) beginRef.current = begin;
    else begin();
  };

  // After the step's commit (Skia's own render ran in its layout effects).
  useEffect(() => {
    const begin = beginRef.current;
    if (!begin || active === null) return;
    beginRef.current = null;
    cancelWaitRef.current = afterDrawnFrame(() => {
      cancelWaitRef.current = null;
      begin();
    });
  }, [active]);

  // Drive playback state transitions: stopped, paused, resumed, complete.
  useEffect(() => {
    const runToken = `${key}|${replayMode}|${replayRunId}`;

    if (replayStatus === 'stopped' || replayStatus === 'complete') {
      clearTimer();
      cancelAnimation(maskProgress);
      maskProgress.value = 1;
      setActive(null);
      if (replayStatus === 'stopped') runKeyRef.current = null;
      return;
    }

    if (!finalDrawn || !timeline) return;

    // Under reduced motion (OS or in-app): skip animation immediately and emit static final progress.
    if (reduced) {
      clearTimer();
      cancelAnimation(maskProgress);
      maskProgress.value = 1;
      setActive(null);
      if (runKeyRef.current !== runToken) {
        runKeyRef.current = runToken;
        callbacksRef.current.onReplayProgress?.(previewAt(timeline, 1));
        callbacksRef.current.onReplayComplete?.(replayMode);
      }
      return;
    }

    if (replayStatus === 'paused') {
      // Paused before its first frame, a step has spent nothing.
      const elapsed = clockRef.current === null ? 0 : Math.max(0, Date.now() - clockRef.current);
      clearTimer();
      cancelAnimation(maskProgress);
      const cur = activeRef.current;
      if (cur) {
        const remainingMs = Math.max(16, cur.remainingMs - elapsed);
        setActive({ ...cur, remainingMs });
      }
      return;
    }

    // replayStatus === 'resumed'
    const cur = activeRef.current;
    if (cur && runKeyRef.current === runToken) {
      // Resume directly from the frozen shared value and remaining step duration.
      const frac = Math.min(1, Math.max(0, 1 - cur.remainingMs / Math.max(1, cur.stepMs)));
      runStep(cur.stepIndex, frac, cur.remainingMs, cur.prevDrawn);
      return;
    }

    // Fresh run: seal reveals only the newest interval (plus its open gap if any);
    // replay walks the entire bounded history from bare warp.
    runKeyRef.current = runToken;
    handoffRef.current = replayMode === 'seal';
    const total = timeline.steps.length;
    if (total === 0) {
      callbacksRef.current.onReplayProgress?.(previewAt(timeline, 1));
      callbacksRef.current.onReplayComplete?.(replayMode);
      return;
    }
    let startIndex = 0;
    if (replayMode === 'seal') {
      startIndex = total - 1;
      if (total >= 2 && timeline.steps[total - 2].kind === 'open-gap') startIndex = total - 2;
    }
    runStep(startIndex, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayStatus, replayMode, replayRunId, reduced, key, finalDrawn !== null]);

  if (!S || (ready && !ready.drawn)) return <>{fallback}</>;

  const h = w > 0 ? (w * H) / W : 0;
  const animating = active !== null && (replayStatus === 'resumed' || replayStatus === 'paused') && !reduced;
  // S07: each patch of linen is tappable at its own measured place, grown to
  // the 44-point floor; crowded patches share one target that opens them all.
  const repairs = !animating ? (finalDrawn?.repairs ?? []) : [];
  const targets = onInspect && repairs.length ? inspectTargets(repairs.map((r) => r.bounds), w, W, H) : [];
  // Owner decision 2026-12-22: a detail stitched over the linen keeps its own
  // place: laid above the linen's targets, a tap there is the detail's, not the dates'.
  const covers = targets.length && details?.length ? coverTargets(repairs, details, w, W, H) : [];

  return (
    <View
      style={[{ width: width ?? '100%', aspectRatio: W / H }, style]}
      onLayout={
        width
          ? undefined
          : (e: LayoutChangeEvent) => {
              lastMeasured = e.nativeEvent.layout.width;
              setMeasured(lastMeasured);
            }
      }
    >
      <View style={{ width: '100%', height: '100%' }} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
        {shown ? (
          <Guard fallback={fallback}>
            {/* One Canvas at rest and in motion (S09 freeze 2): a reveal draws the
                previous and next pictures as layers of the same surface, so
                sealing never creates a second SurfaceTexture, and finishing
                re-presents nothing new as the offer sheet opens. */}
            <ClothCanvas
              picture={animating ? active.nextDrawn.picture : shown.picture}
              revealing={animating}
              prev={animating ? (active.prevDrawn?.picture ?? null) : null}
              quiet={animating ? active.nextQuiet : null}
              prevQuiet={animating ? active.prevQuiet : null}
              width={w}
              height={h}
              progress={maskProgress}
              weaving={animating ? active.weaving : null}
            />
          </Guard>
        ) : null}
      </View>
      {targets.map((t) => {
        const under = t.repairs.map((i) => repairs[i]);
        const selected = inspecting !== null && under.some((r) => r.id === inspecting);
        return (
          <IconButton
            key={under.map((r) => r.id).join('|')}
            accessibilityLabel={inspectLabel(under)}
            accessibilityHint={selected ? 'Shows the reading caption again' : 'Shows these dates under the cloth'}
            selected={selected}
            onPress={() => onInspect?.(selected ? null : under)}
            // fidelity (plate screen-dates): nothing is drawn over the linen, selected or
            // not; the dates under the cloth show which patch is open (and the
            // target's selected state says so to a screen reader). Focus keeps its ring.
            style={[
              { position: 'absolute', left: t.left, top: t.top, width: t.width, height: t.height, borderRadius: 4 },
              QUIET_TARGET,
            ]}
          >
            {null}
          </IconButton>
        );
      })}
      {covers.map((c) => (
        <View
          key={`cover/${c.key}`}
          accessible
          accessibilityRole="image"
          accessibilityLabel={c.label}
          onStartShouldSetResponder={() => true}
          style={{ position: 'absolute', left: c.left, top: c.top, width: c.width, height: c.height }}
        />
      ))}
    </View>
  );
}

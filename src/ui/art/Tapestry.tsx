import { Component, Fragment, memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
} from '../../tapestry/glint';
import { gapFacts } from '../../tapestry/history';
import { coverTargets, inspectTargets, type CoverTarget, type InspectTarget } from '../../tapestry/linen';
import { BODY, STEP_SPAN, clothShape, fellRuns, revealOf, shuttleAt, shuttleLit, stepProgress, type Reveal } from '../../tapestry/reveal';
import {
  REPLAY_GAP_PAUSE_MS,
  SEAL_GAP_PAUSE_MS,
  SEAL_REVEAL_MS,
  previewAt,
  replayFromSnapshot,
  sealStart,
  stepWeave,
  type ReplayFrame,
  type ReplayHistory,
  type ReplayStatus,
} from '../../tapestry/replay';
import { H, PAPER, SHADOW, W, Y0, Y1, clothKey, drawsOf, type Gradient, type Node, type Scene, type SceneRepair, type WeaveSnapshot } from '../../tapestry/scene';
import { IconButton } from '../controls';
import { usePaneFocusable } from '../paneFocus';
import { afterDrawnFrame } from '../frames';
import { easing, useMotion } from '../motion';
import type { HeldClothImage } from './heldCloth';
import { createOwnedPathCache, createPictureCache } from './pictureCache';
import { clearRowImages, rowImage, type RowImage } from './rowImages';
import {
  clearThumbnailImages,
  peekThumbnailImage,
  pictureToImage,
  pictureToDataUri,
  queueThumbnail,
  thumbnailImage,
  thumbnailKey,
  thumbnailSource,
  type ThumbnailSource,
} from './thumbnailImage';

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
// rasterises it once on a CPU surface into a data URI shown by RN's own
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
export type SkImage = import('@shopify/react-native-skia').SkImage;

let skia: SkiaModule | null | undefined;
/** React Native Skia, or null when this build can't load it (exported for PieceThumbnail.tsx). */
export function loadSkia(): SkiaModule | null {
  if (skia !== undefined) return skia;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    skia = require('@shopify/react-native-skia') as SkiaModule;
  } catch {
    skia = null;
  }
  return skia;
}

/** Whether React Native Skia loaded (S14 fix 5: without it My tapestries lists words only). */
export function skiaAvailable(): boolean {
  return loadSkia() !== null;
}

const NO_REPAIRS: readonly SceneRepair[] = [];
const NO_TARGETS: readonly InspectTarget[] = [];
const NO_COVERS: readonly CoverTarget[] = [];

/** The screen-reader action of a cloth that does something (onActivate). */
const ACTIVATE = [{ name: 'activate' as const }];

/** The most woven pictures kept in memory at once (never written anywhere). */
export const MAX_PICTURES = 4;
/** A recorded cloth and (S07) the repairs laid in it, whose bounds place the tap targets. */
interface Drawn {
  picture: SkPicture;
  repairs: SceneRepair[];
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
  clearRowImages();
  parsed.clear();
}

type SkPath = import('@shopify/react-native-skia').SkPath;
// S09 speed: parsing SVG path strings is most of recording a picture, and a
// pick, a thumbnail or a replay step re-records mostly the same nodes of a
// cached scene (clothCache.ts). Scene nodes are never changed once built, and
// a picture copies each path when it draws it, so a node's parsed path is
// kept with the node and reused. S14 memory: kept by the scene that parsed it,
// for a bounded number of scenes, then disposed (pictureCache.ts).
/** The most scenes whose parsed paths are kept (the woven cloths, the journal's and a few crops). */
export const MAX_PATH_SCENES = 16;
const parsed = createOwnedPathCache<SkPath>(MAX_PATH_SCENES);
// A cloth sealed in several lights draws the same paths once per light
// (scene.ts clothScene): `shapes` parses each once for the whole recording.
function pathOf(S: SkiaModule, owner: object, node: object, d: string, what: string, shapes: Map<string, SkPath>): SkPath {
  const hit = parsed.get(node, d);
  if (hit) return hit;
  const path = shapes.get(d) ?? S.Skia.Path.MakeFromSVGString(d);
  if (!path) throw new Error(what);
  shapes.set(d, path);
  parsed.set(owner, node, d, path);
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
  const { Skia, BlendMode, ClipOp, PaintStyle, StrokeCap, StrokeJoin, TileMode, createPicture } = S;
  // S14 memory (lib-long): a recording makes a paint (and maybe a shader and a
  // dash) for every draw, thousands a cloth. The picture keeps its own copies
  // (Skia records paints by value and holds shaders by reference count), so
  // they are released as soon as it is recorded, not whenever the JS
  // collector gets round to their small host objects: a thumbnail rebuilt on
  // each scroll past it otherwise left its native paints behind every time.
  const made: { dispose?: () => void }[] = [];
  const keep = <T extends { dispose?: () => void }>(o: T): T => {
    made.push(o);
    return o;
  };
  const colour = (hex: string, alpha: number) => {
    const c = Skia.Color(hex);
    c[3] = alpha;
    return c;
  };
  const shader = (g: Gradient) => {
    const colours = g.stops.map((s) => colour(s.color, s.alpha));
    const at = g.stops.map((s) => s.at);
    return keep(
      g.kind === 'linear'
        ? Skia.Shader.MakeLinearGradient({ x: g.x0, y: g.y0 }, { x: g.x1, y: g.y1 }, colours, at, TileMode.Clamp)
        : Skia.Shader.MakeRadialGradient({ x: g.cx, y: g.cy }, g.r, colours, at, TileMode.Clamp),
    );
  };
  const shapes = new Map<string, SkPath>();
  parsed.begin(scene.root);
  try {
    return createPicture(
      (canvas) => {
        const draw = (node: Node) => {
          if (node.kind === 'group') {
            canvas.save();
            if (node.clip) {
              const clip = pathOf(S, scene.root, node, node.clip, `clip ${node.id}`, shapes);
              canvas.clipPath(clip, ClipOp.Intersect, true);
            }
            if (node.exclude) {
              // S07/S08/S09: protected shapes, nearer foliage and linen patches stay whole.
              const cut = pathOf(S, scene.root, excludeKey(node), node.exclude, `exclude ${node.id}`, shapes);
              canvas.clipPath(cut, ClipOp.Difference, true);
            }
            node.items.forEach(draw);
            canvas.restore();
            return;
          }
          const path = pathOf(S, scene.root, node, node.d, `path ${node.id}`, shapes);
          const paint = keep(Skia.Paint());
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
            if (node.dash) paint.setPathEffect(keep(Skia.PathEffect.MakeDash([node.dash[0], node.dash[1]], node.dash[2])));
          } else paint.setStyle(PaintStyle.Fill);
          if (node.blend === 'multiply') paint.setBlendMode(BlendMode.Multiply);
          canvas.drawPath(path, paint);
        };
        draw(scene.root);
      },
      { width: W, height: H },
    );
  } finally {
    for (const o of made) o.dispose?.();
  }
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
  const drawn = { picture: record(S, scene), repairs: scene.repairs ?? [] };
  pictures.set(key, drawn);
  return drawn;
}

export { MAX_THUMBNAILS } from './thumbnailImage';

/** Thumbnail cache key (thumbnailImage.ts, rowImages.ts): this history on its panel, with its details, plus crop, box and ground. */
export function thumbnailKeyOf(
  snapshot: WeaveSnapshot,
  chapter: number,
  details: readonly ResolvedDetail[] | undefined,
  crop: readonly [number, number, number, number],
  width: number,
  height: number,
  ground: string | null,
): string {
  return thumbnailKey(snapshotKey(snapshot, chapter, details), crop, width, height, ground);
}

/**
 * The committed scene culled to one crop, recorded, then rasterised once off
 * screen into a data URI (JPEG on `ground`, else PNG); reused for the same
 * history, details, crop, box and ground. Null (the fallback) when Skia,
 * the cloth or the CPU surface is missing.
 */
function thumbnailFor(
  snapshot: WeaveSnapshot,
  chapter: number,
  details: readonly ResolvedDetail[] | undefined,
  crop: readonly [number, number, number, number],
  width: number,
  height: number,
  ground: string | null,
): string | null {
  const S = loadSkia();
  if (!S) return null;
  return thumbnailImage(thumbnailKeyOf(snapshot, chapter, details, crop, width, height, ground), () => {
    // The offers share the journal's woven cloth (clothCache.ts): never rewoven here.
    const scene = wovenWithDetails(snapshot, chapter, details);
    if (!scene || drawsOf(scene.root).length === 0) return null;
    const picture = record(S, cropScene(scene, crop));
    try {
      return pictureToDataUri(S, picture, crop, width, height, PixelRatio.get(), ground);
    } finally {
      picture.dispose?.();
    }
  });
}

/**
 * S14 fix 5: a My tapestries row's thumbnail as an in-memory Skia image
 * (rowImages.ts): the same culled scene, crop, pixel-ratio cap and ground as
 * thumbnailFor, rasterised once on a CPU surface and kept as its snapshot,
 * never encoded to a string. Null (the fallback) when Skia, the cloth or the
 * surface is missing.
 */
export function rowImageFor(
  snapshot: WeaveSnapshot,
  chapter: number,
  details: readonly ResolvedDetail[] | undefined,
  crop: readonly [number, number, number, number],
  width: number,
  height: number,
  ground: string | null,
): RowImage<SkImage> | null {
  const S = loadSkia();
  if (!S) return null;
  return rowImage<SkImage>(thumbnailKeyOf(snapshot, chapter, details, crop, width, height, ground), () => {
    const scene = wovenWithDetails(snapshot, chapter, details);
    if (!scene || drawsOf(scene.root).length === 0) return null;
    const picture = record(S, cropScene(scene, crop));
    try {
      const made = pictureToImage(S, picture, crop, width, height, PixelRatio.get(), ground);
      return made ? Object.freeze({ image: made.image as unknown as SkImage, width: made.width, height: made.height }) : null;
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

/**
 * seal-flow S03: record a cloth's picture ahead of need (Read idle before the
 * seal), so a fresh seal's journal holds its prior bands from the slide's
 * first frame. Bounded by the same cache; a failure records nothing.
 */
export function prewarmTapestryPicture(snapshot: WeaveSnapshot, chapter: number, details?: readonly ResolvedDetail[]): boolean {
  return safePictureFor(snapshot, chapter, details) !== null;
}

/**
 * seal-flow S03: the whole cloth as one image at the journal's cloth slot
 * (`widthPts` × H/W points, at most its pixel size), rasterised off screen from
 * the recorded picture (never rewoven). PNG, so it sits on any reading light.
 * Null without Skia, a cloth or a CPU surface.
 */
export function buildHeldClothImage(
  snapshot: WeaveSnapshot,
  chapter: number,
  details: readonly ResolvedDetail[] | undefined,
  widthPts: number,
): HeldClothImage | null {
  const S = loadSkia();
  if (!S || !(widthPts > 0)) return null;
  const drawn = safePictureFor(snapshot, chapter, details);
  if (!drawn) return null;
  const width = Math.round(widthPts);
  const height = Math.round((widthPts * H) / W);
  const uri = pictureToDataUri(S, drawn.picture, [0, 0, W, H], width, height, PixelRatio.get(), null);
  return uri ? { uri, width, height } : null;
}

/** The held image's cache key: the cloth's own key and the slot's width. */
export function heldClothKeyOf(snapshot: WeaveSnapshot, chapter: number, details: readonly ResolvedDetail[] | undefined, widthPts: number): string {
  return `${snapshotKey(snapshot, chapter, details)}@${Math.round(widthPts)}`;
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
export class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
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
   * Called for each cloth once its finished picture has been drawn on screen,
   * or with drawn false when it can't be (the fallback shows). `cloth` is
   * clothKey(snapshot, chapter), so an earlier cloth is never taken for this one.
   */
  onClothDrawn?: (e: { cloth: string; drawn: boolean }) => void;
  /**
   * seal-flow S03: once the held frame (the bands before this seal) is drawn on
   * screen, or can't be: the journal then lifts its held image and lets the reveal start.
   */
  onHeldDrawn?: () => void;
  /**
   * S08 seal handoff (plates e-return0…2): the cloth that was on screen before
   * this one, the open cloth just sealed. While this cloth's picture is being
   * recorded the earlier picture stays (never a blank box or the fallback), and
   * a fresh seal's reveal weaves the new band in over it. Used only when its
   * picture is already recorded; nothing is woven for it here.
   */
  before?: { snapshot: WeaveSnapshot; details?: readonly ResolvedDetail[] } | null;
  /**
   * S14 device finding (e-many): the cloth's own action when its patches of
   * linen keep their own targets, so the cloth can't be one button. The cloth
   * then says it (`Enlarge …`) and does it on a screen reader's activate; a
   * plain tap still reaches the caller's press around it.
   */
  onActivate?: () => void;
  /** What onActivate does, spoken before the label (default "Enlarge"). */
  activateLabel?: string;
  /**
   * seal-flow S03 (plates C01–C05): a fresh seal's cloth holds its previously
   * committed bands while its journal slides in, until the reveal's first
   * active frame: `before` when given, else the timeline's own previous frame
   * at the seal's start (runStep's rule, its open-gap step included). Never one
   * frame of the finished cloth first; nothing is inspectable meanwhile. Under
   * reduced motion (or once the caller drops it) the cloth settles to the final.
   */
  holdBefore?: boolean;
  /**
   * False when a control around the cloth already owns its one screen-reader stop
   * (the journal's Enlarge button): the picture is then not a second stop with the
   * same words (S14 TalkBack item 1). Default true: the cloth is its own image.
   */
  accessible?: boolean;
}

export interface TapestryThumbnailProps {
  snapshot: WeaveSnapshot;
  chapter?: number;
  details?: readonly ResolvedDetail[];
  /** Logical 760 × 504 crop [left, top, width, height] from ResolvedDetail.crop. */
  crop: readonly [number, number, number, number];
  width?: number;
  height?: number;
  /** Omitted (PieceThumbnail only), the picture is not its own stop: the row around it speaks for it. */
  accessibilityLabel?: string;
  fallback?: ReactNode;
  /** Shown inside the box until the picture is ready (S13 list: the row keeps its frame). */
  pending?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /**
   * S14 memory: the exact colour of the page the thumbnail sits on. Given, the
   * picture is filled with it and encoded as a JPEG about a fifth the size;
   * omitted, a transparent PNG (its background isn't fixed).
   */
  ground?: string | null;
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
  pending = null,
  style,
  ground = null,
}: TapestryThumbnailProps) {
  const key = thumbnailKeyOf(snapshot, chapter, details, crop, width, height, ground);
  const [state, setState] = useState<{ key: string; uri: string | null } | null>(null);
  // A picture already built for this key (a row scrolled back into view) shows at once, with no job.
  const held = state?.key === key || !loadSkia() ? undefined : peekThumbnailImage(key);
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
    if (held !== undefined) return;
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
        uri = thumbnailFor(snapshot, chapter, details, crop, width, height, ground);
      } catch {
        uri = null;
      } finally {
        if (mountedRef.current) setState({ key, uri });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const ready = state?.key === key ? state : held !== undefined ? { key, uri: held } : null;
  const readyUri = ready?.uri ?? null;
  const source = useMemo(() => (readyUri ? thumbnailSource(key, readyUri, width, height) : null), [key, readyUri, width, height]);
  if (!loadSkia() || (ready && !ready.uri)) return <>{fallback}</>;

  // No Skia Canvas here: the offer sheet must add no live GL surface.
  return (
    <View
      style={[{ width, height, overflow: 'hidden', borderRadius: 4 }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {source ? (
        <ThumbImage source={source} />
      ) : (
        pending
      )}
    </View>
  );
}

/**
 * S14 memory: the Image alone, memoised on its source object (one per held
 * URI, thumbnailSource), so a row re-rendered while the list scrolls never
 * gives React Native's Image a new source to marshal.
 */
const ThumbImage = memo(function ThumbImage({ source }: { source: ThumbnailSource }) {
  return <Image source={source} style={{ width: source.width, height: source.height }} resizeMode="stretch" fadeDuration={0} />;
});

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
    width,
    height,
    clock,
    start,
    weaving,
  }: {
    picture: SkPicture;
    /** A reveal or replay step is running: the woven part of `picture` (reveal.ts) lies over `prev`. */
    revealing: boolean;
    /** The previous picture under the reveal. Without one, `picture` is drawn whole. */
    prev: SkPicture | null;
    width: number;
    height: number;
    /** The clock the steps are woven by, and where on it this one starts (reveal.ts stepProgress). */
    clock: SharedValue<number>;
    start: number;
    /** How the step's band is woven in (reveal.ts), or null for a plain wipe with no shuttle. */
    weaving: Reveal | null;
  }) {
    const { Canvas, Group, Picture } = loadSkia()!;
    return (
      <Canvas style={{ width, height }} pointerEvents="none">
        <Group transform={[{ scale: width / W }]}>
          {revealing && prev ? (
            // Keyed by its step: each step's layers bring their own clip, so no
            // clip worked out for one step is ever laid over another's pictures.
            <StepLayers key={start} picture={picture} prev={prev} clock={clock} start={start} weaving={weaving} />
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
    a.width === b.width &&
    a.height === b.height &&
    a.clock === b.clock &&
    a.start === b.start &&
    a.weaving === b.weaving,
);

/**
 * One step of a reveal or replay: the next picture, clipped to what is woven so
 * far, over the previous one. The previous one lies there whole and unanimated
 * (its solid part: reveal.ts BODY), so a frame drawn with an old clip shows an
 * older cloth, never a hole. The clip, the fell line and the glint are plain
 * derived values of one clock, which Reanimated works out together before
 * Skia's draw; Skia's usePathValue doesn't say what it writes, so its paths
 * reached the screen a frame after the rest (device pass 9: blank strips).
 */
function StepLayers({
  picture,
  prev,
  clock,
  start,
  weaving,
}: {
  picture: SkPicture;
  prev: SkPicture;
  clock: SharedValue<number>;
  start: number;
  weaving: Reveal | null;
}) {
  const { Circle, Group, Path, Picture, RadialGradient, Skia, rect, vec } = loadSkia()!;
  // fidelity (plates e-return1, j-return1): the fell line rises across the
  // whole width while the picks lower down change behind the shuttle. Only
  // these two small paths and the glint move; both pictures stay as recorded.
  const clip = useDerivedValue(() => {
    const path = Skia.PathBuilder.Make();
    for (const polygon of clothShape(weaving, stepProgress(clock.value, start))) path.addPoly(polygon, true);
    return path.build();
  });
  const fell = useDerivedValue(() => {
    const path = Skia.PathBuilder.Make();
    for (const run of fellRuns(weaving, stepProgress(clock.value, start))) path.addPoly(run, false);
    return path.build();
  });
  // The shuttle's glint rides that line, hidden before the first pick, once
  // the step is woven and wherever a reread passes bare warp. Both stay under the border, as loom.js stamps its edge last.
  const shuttle = useDerivedValue(() => {
    const at = weaving ? shuttleAt(weaving, stepProgress(clock.value, start)) : { x: 0, y: 0 };
    return [{ translateX: at.x }, { translateY: at.y }];
  });
  const glintOpacity = useDerivedValue(() => (shuttleLit(weaving, stepProgress(clock.value, start)) ? 1 : 0));
  return (
    <>
      <Group clip={rect(0, BODY[0], W, BODY[1] - BODY[0])}>
        <Picture picture={prev} />
      </Group>
      <Group clip={clip}>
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
  );
}

/** The glint's star outline, centred on the shuttle (built once). */
const STAR_PATH = glintStarPath();

/** The journal column's last measured width (points): a newly mounted cloth's first guess. */
let lastMeasured = 0;

/** A linen patch's tap target draws nothing of its own (fidelity, plate screen-dates). */
const QUIET_TARGET = { backgroundColor: 'transparent', borderWidth: 0 } as const;

interface ActiveStep {
  prevDrawn: Drawn | null;
  nextDrawn: Drawn;
  stepIndex: number;
  totalSteps: number;
  stepMs: number;
  remainingMs: number;
  frame: ReplayFrame;
  /** How this step's band is woven in (null: a pause, or no art). */
  weaving: Reveal | null;
  /** Where this step starts on the clock (reveal.ts stepProgress); its own, kept through a pause. */
  start: number;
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
  onClothDrawn,
  before = null,
  onActivate,
  activateLabel = 'Enlarge',
  holdBefore = false,
  onHeldDrawn,
  accessible = true,
}: TapestryProps) {
  // seal-flow S03: on a page kept off screen, no view of the cloth takes keyboard focus.
  const paneFocusable = usePaneFocusable();
  const { reduced } = useMotion();
  // A cloth mounting where another just stood (the seal's handoff to the
  // journal) starts at the last measured column width, so its first frame is
  // drawn rather than an empty box; its own layout corrects it at once.
  const [measured, setMeasured] = useState(lastMeasured);
  const [state, setState] = useState<{ key: string; cloth: string; drawn: Drawn | null } | null>(null);
  const [active, setActive] = useState<ActiveStep | null>(null);

  const key = snapshotKey(snapshot, chapter, details);
  const cloth = clothKey(snapshot, chapter);
  // seal-flow S03: the held frame, while the journal slides in and until the reveal's first step is set.
  const waitingSeal = replayMode === 'seal' && replayStatus === 'resumed' && active === null && !reduced;
  const holdFrame = (holdBefore && !reduced) || waitingSeal;
  // seal-flow S03: with `before` given the held frame needs no timeline, and a
  // replay built from the snapshot is woven after the commit, never in render.
  const needsTimeline = replayHistory !== null || replayStatus !== 'stopped' || replayRunId > 0 || (holdFrame && !before);
  const lateTimeline = before !== null && replayHistory === null;
  const syncTimeline = useMemo(
    () => (needsTimeline && !lateTimeline ? (replayHistory ?? replayFromSnapshot(snapshot, chapter)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [needsTimeline, lateTimeline, replayHistory, key, chapter],
  );
  const [built, setBuilt] = useState<{ key: string; timeline: ReplayHistory } | null>(null);
  useEffect(() => {
    if (!needsTimeline || !lateTimeline || built?.key === key) return;
    const id = setTimeout(() => {
      let t: ReplayHistory | null = null;
      try {
        t = replayFromSnapshot(snapshot, chapter);
      } catch {
        t = null;
      }
      if (t && mountedRef.current) setBuilt({ key, timeline: t });
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsTimeline, lateTimeline, key, chapter]);
  const timeline = lateTimeline ? (built?.key === key ? built.timeline : null) : syncTimeline;

  // The clock driving the woven clip over cached Skia pictures (reveal.ts stepProgress).
  const clock = useSharedValue(0);
  const startRef = useRef(0);
  /** A start on the clock past every step so far: on it, each of them stands complete. */
  const nextStart = () => (startRef.current += STEP_SPAN);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** When the running step's clock started; null while it waits for its first drawn frame, or is paused. */
  const clockRef = useRef<number | null>(null);
  /** A step's clock, to start once its layers are committed (`drawn`: once they have been drawn too). */
  const beginRef = useRef<{ run: () => void; drawn: boolean } | null>(null);
  const cancelWaitRef = useRef<(() => void) | null>(null);
  const activeRef = useRef<ActiveStep | null>(null);
  activeRef.current = active;
  const runKeyRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const callbacksRef = useRef({ onReplayProgress, onReplayComplete, onReplayCancel, onClothDrawn, onHeldDrawn });
  callbacksRef.current = { onReplayProgress, onReplayComplete, onReplayCancel, onClothDrawn, onHeldDrawn };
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
      cancelAnimation(clock);
      const wasActive = statusRef.current === 'resumed' || statusRef.current === 'paused';
      if (wasActive) callbacksRef.current.onReplayCancel?.(modeRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // seal-flow S03: what the held frame shows. `before` when given (its picture is
  // built here if it isn't cached yet), else the bands before the seal's own start
  // on the timeline: the very picture runStep weaves the new band over, so the
  // old bands never move when the reveal begins.
  const heldSource = holdFrame
    ? (before ?? (timeline && timeline.steps.length > 0 ? { snapshot: stepWeave(timeline, sealStart(timeline)).prev, details: undefined } : null))
    : null;
  const heldKey = heldSource ? snapshotKey(heldSource.snapshot, chapter, heldSource.details) : null;
  const [heldBuilt, setHeldBuilt] = useState<{ key: string; drawn: Drawn | null } | null>(null);
  // Declared before the final picture's build, so the held frame is recorded first.
  useEffect(() => {
    if (!heldKey || !heldSource) return;
    const hit = cachedPictureFor(heldSource.snapshot, chapter, heldSource.details);
    if (hit) {
      setHeldBuilt({ key: heldKey, drawn: hit });
      return;
    }
    const id = setTimeout(() => {
      const drawn = safePictureFor(heldSource.snapshot, chapter, heldSource.details);
      if (mountedRef.current) setHeldBuilt({ key: heldKey, drawn });
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldKey]);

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
    [beforeKey, heldBuilt],
  );
  const beforeRef = useRef<Drawn | null>(null);
  /** The cloth a fresh seal weaves over, for the whole of its reveal. */
  const groundRef = useRef<{ snapshot: WeaveSnapshot; drawn: Drawn } | null>(null);
  beforeRef.current = beforeDrawn;
  const beforeShown = beforeDrawn && w > 0 ? beforeDrawn : null;
  // A fresh seal's reveal weaves over `before`: until its first step is set,
  // the earlier cloth stays (never one frame of the whole new cloth first).
  // seal-flow S03: while held, the earlier bands or nothing yet, never the finished cloth.
  // A picture already recorded (prewarmed before the seal) is shown in this very render.
  const heldPicture =
    heldBuilt && heldBuilt.key === heldKey ? heldBuilt.drawn : heldSource ? cachedPictureFor(heldSource.snapshot, chapter, heldSource.details) : null;
  const heldDrawn = heldPicture && w > 0 ? heldPicture : null;
  const shown = holdFrame ? (heldDrawn ?? beforeShown) : (finalDrawn ?? held ?? beforeShown);
  // seal-flow S03: the held frame is on screen (or can't be): said once per held cloth.
  const heldMissing = holdFrame && heldBuilt !== null && heldBuilt.key === heldKey && heldBuilt.drawn === null;
  const heldOnScreen = holdFrame && shown !== null ? heldKey : null;
  useEffect(() => {
    if (heldMissing) {
      callbacksRef.current.onHeldDrawn?.();
      return;
    }
    if (heldOnScreen === null) return;
    return afterDrawnFrame(() => callbacksRef.current.onHeldDrawn?.());
  }, [heldOnScreen, heldMissing]);

  // Said only once the finished cloth itself is on screen (not while the earlier bands are held).
  const finished = holdFrame ? null : finalDrawn ? 'drawn' : ready && !ready.drawn ? 'missing' : null;
  useEffect(() => {
    if (finished === null) return;
    if (finished === 'missing') {
      callbacksRef.current.onClothDrawn?.({ cloth, drawn: false });
      return;
    }
    return afterDrawnFrame(() => callbacksRef.current.onClothDrawn?.({ cloth, drawn: true }));
  }, [cloth, finished]);

  /**
   * Put a step on the loom; its clock starts once its layers are committed. A
   * step resumed from a pause goes on from where the clock froze on the UI
   * thread, which can be a little past what JS counted: set back to that count,
   * a band already complete showed its glint again for a frame.
   */
  const startStep = (step: ActiveStep, resumed = false) => {
    setActive(step);
    clearTimer();
    cancelAnimation(clock);
    if (!resumed) clock.value = step.start;
    // The clip's animation and the step's timer are one clock, started together.
    const run = () => {
      if (!mountedRef.current || statusRef.current !== 'resumed') return;
      clockRef.current = Date.now();
      clock.value = withTiming(step.start + 1, { duration: step.remainingMs, easing: easing('linear') });
      timerRef.current = setTimeout(() => {
        if (!mountedRef.current || statusRef.current !== 'resumed') return;
        runStep(step.stepIndex + 1);
      }, step.remainingMs);
    };
    // A fresh seal's step waits for its own commit to be drawn: started here, the
    // clock ran on the UI thread before Skia had this step's layers, and a slow
    // first draw used up the whole reveal (old cloth, then the new one complete).
    // A replay, or a step resumed part way, has its cloth moving already.
    beginRef.current = { run, drawn: modeRef.current === 'seal' && step.remainingMs >= step.stepMs };
    callbacksRef.current.onReplayProgress?.(step.frame);

    // Record the next step's picture while this one plays, so the next step
    // starts at once (the last step is the final picture, already built).
    if (timeline && step.stepIndex + 2 < timeline.steps.length) {
      const ahead = timeline.steps[step.stepIndex + 1].weave;
      setTimeout(() => {
        if (mountedRef.current && statusRef.current === 'resumed') safePictureFor(ahead, chapter);
      }, 0);
    }
  };

  /** Back to the cloth at rest. */
  const rest = () => {
    clearTimer();
    cancelAnimation(clock);
    clock.value = nextStart();
    setActive(null);
  };

  // Step runner: schedules one step at a time over cached pictures.
  const runStep = (stepIndex: number) => {
    if (!mountedRef.current || !finalDrawn || !timeline || timeline.steps.length === 0) return;
    const steps = timeline.steps;

    if (stepIndex >= steps.length) {
      rest();
      callbacksRef.current.onReplayProgress?.(previewAt(timeline, 1));
      callbacksRef.current.onReplayComplete?.(modeRef.current);
      return;
    }

    const total = steps.length;
    const step = steps[stepIndex];
    const isLast = stepIndex === total - 1;
    // A fresh seal weaves its band in over the cloth that was on screen (plates
    // e-return0…2): the same picture, details and all, so nothing jumps, and
    // only the verses that cloth didn't have.
    const ground = groundRef.current;
    const { prev, next, chapter: rising } = stepWeave(timeline, stepIndex, ground && { before: ground.snapshot, chapter });
    const pause = step.kind === 'open-gap';
    const nextDrawn = isLast ? finalDrawn : ground && pause ? ground.drawn : (safePictureFor(next, chapter) ?? finalDrawn);
    const prevDrawn = ground ? ground.drawn : safePictureFor(prev, chapter);
    const weaving = pause ? null : revealOf(prev, next, chapter, rising);

    const stepMs =
      modeRef.current === 'seal'
        ? pause
          ? SEAL_GAP_PAUSE_MS
          : SEAL_REVEAL_MS
        : pause
          ? REPLAY_GAP_PAUSE_MS
          : Math.max(250, Math.round(timeline.durationMs / Math.max(1, total)));

    let frame = previewAt(timeline, (stepIndex + 0.5) / total);
    if (ground && !pause) {
      // The caption names the chapter just sealed, which need not be the timeline's last.
      frame = { ...frame, chapter: rising, phase: frame.phase === 'repeat' && weaving?.runs.length ? 'weave' : frame.phase };
    }
    startStep(
      { prevDrawn, nextDrawn, stepIndex, totalSteps: total, stepMs, remainingMs: Math.max(16, stepMs), frame, weaving, start: nextStart() },
    );
  };

  // After the step's commit (Skia's own render ran in its layout effects).
  useEffect(() => {
    const begin = beginRef.current;
    if (!begin || active === null) return;
    beginRef.current = null;
    if (!begin.drawn) return begin.run();
    cancelWaitRef.current = afterDrawnFrame(() => {
      cancelWaitRef.current = null;
      begin.run();
    });
  }, [active]);

  // Drive playback state transitions: stopped, paused, resumed, complete.
  useEffect(() => {
    const runToken = `${key}|${replayMode}|${replayRunId}`;

    if (replayStatus === 'stopped' || replayStatus === 'complete') {
      rest();
      if (replayStatus === 'stopped') runKeyRef.current = null;
      return;
    }

    if (!finalDrawn || !timeline) return;

    // Under reduced motion (OS or in-app): skip animation immediately and emit static final progress.
    if (reduced) {
      rest();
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
      cancelAnimation(clock);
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
      // The same step, over the same pictures, from where it was paused (a new object, so its commit starts the clock).
      startStep({ ...cur }, true);
      return;
    }

    // Fresh run: seal reveals only the newest interval (plus its open gap if any);
    // replay walks the entire bounded history from bare warp.
    runKeyRef.current = runToken;
    const ground = replayMode === 'seal' && before ? (beforeRef.current ?? safePictureFor(before.snapshot, chapter, before.details)) : null;
    groundRef.current = before && ground ? { snapshot: before.snapshot, drawn: ground } : null;
    const total = timeline.steps.length;
    if (total === 0) {
      callbacksRef.current.onReplayProgress?.(previewAt(timeline, 1));
      callbacksRef.current.onReplayComplete?.(replayMode);
      return;
    }
    runStep(replayMode === 'seal' ? sealStart(timeline, groundRef.current?.snapshot) : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayStatus, replayMode, replayRunId, reduced, key, finalDrawn !== null, timeline !== null]);

  /** The step's two pictures are one (a fresh seal's pause, its open warp already on screen): drawn whole, no wipe. */
  const still = active !== null && active.prevDrawn === active.nextDrawn;
  const animating = active !== null && (replayStatus === 'resumed' || replayStatus === 'paused') && !reduced;
  // S07: each patch of linen is tappable at its own measured place, grown to
  // the 44-point floor; crowded patches share one target that opens them all.
  // Never against the finished picture while the earlier bands are held (S03).
  const repairs = !animating && !holdFrame ? (finalDrawn?.repairs ?? NO_REPAIRS) : NO_REPAIRS;
  const inspectable = !!onInspect;
  const targets = useMemo(
    () => (inspectable && repairs.length ? inspectTargets(repairs.map((r) => r.bounds), w, W, H) : NO_TARGETS),
    [inspectable, repairs, w],
  );
  // Owner decision 2026-12-22: a detail stitched over the linen keeps its own
  // place: laid above the linen's targets, a tap on its art there is the
  // detail's, not the dates'. S14 fix 4 (e-many): only where its art is drawn
  // over a linen target (linen.ts coverTargets), so the plain linen around it
  // still opens the dates.
  const covers = useMemo(
    () => (targets.length && details?.length ? coverTargets(repairs, details, w, W, H, targets) : NO_COVERS),
    [targets, details, repairs, w],
  );

  if (!S || (ready && !ready.drawn)) return <>{fallback}</>;

  const h = w > 0 ? (w * H) / W : 0;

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
      <View
        style={{ width: '100%', height: '100%' }}
        // seal-flow S04 carry-in 2: a View whose only reason to exist is `accessible` is
        // flattened away while its page is hidden; brought back on the reopened journal it
        // came without its label ("Enlarge James tapestry"). Never flattened, it keeps it.
        // S14 TalkBack item 1: no stop of its own when an outer control owns it.
        collapsable={false}
        accessible={paneFocusable && accessible}
        accessibilityRole={!accessible ? undefined : onActivate ? 'button' : 'image'}
        accessibilityLabel={!accessible ? undefined : onActivate ? `${activateLabel} ${accessibilityLabel}` : accessibilityLabel}
        accessibilityActions={onActivate ? ACTIVATE : undefined}
        onAccessibilityAction={onActivate ? (e) => e.nativeEvent.actionName === 'activate' && onActivate() : undefined}
      >
        {shown ? (
          <Guard fallback={fallback}>
            {/* One Canvas at rest and in motion (S09 freeze 2): a reveal draws the
                previous and next pictures as layers of the same surface, so
                sealing never creates a second SurfaceTexture, and finishing
                re-presents nothing new as the offer sheet opens. */}
            <ClothCanvas
              picture={animating ? active.nextDrawn.picture : shown.picture}
              revealing={animating && !still}
              prev={animating ? (active.prevDrawn?.picture ?? null) : null}
              width={w}
              height={h}
              clock={clock}
              start={animating ? active.start : 0}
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
        <Fragment key={`cover/${c.key}`}>
          {/* What a screen reader finds there: the detail, over the linen it covers. Touch passes through it. */}
          <View
            collapsable={false}
            accessible={paneFocusable}
            accessibilityRole="image"
            accessibilityLabel={c.label}
            pointerEvents="none"
            style={{ position: 'absolute', left: c.left, top: c.top, width: c.width, height: c.height }}
          />
          {/* S14 (e-many): a tap on the detail's art over the linen is the cloth's (it
              enlarges), never the dates' under it: no responder of their own, so it
              bubbles to the cloth's press and not to the sibling target. Only where
              the art is drawn: the plain linen between stays the dates'. */}
          {c.hits.map((r, i) => (
            <View
              key={i}
              importantForAccessibility="no"
              accessibilityElementsHidden
              style={{ position: 'absolute', left: r.left, top: r.top, width: r.width, height: r.height }}
            />
          ))}
        </Fragment>
      ))}
    </View>
  );
}

import { Component, useEffect, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { gapFacts } from '../../tapestry/history';
import { inspectTargets } from '../../tapestry/linen';
import { tapestryCloth } from '../../tapestry/valley';
import { H, W, clothKey, drawsOf, type Gradient, type Node, type Scene, type SceneRepair, type WeaveSnapshot } from '../../tapestry/scene';
import { IconButton } from '../controls';

// tapestry-art S02 — the woven hanging, drawn with React Native Skia: the
// scene's commands (src/tapestry/scene.ts) recorded once into a Skia picture
// in logical 760 × 504 units, then replayed at the column's width. No JS runs
// per thread per frame: strokes arrive already pooled by paint, the picture
// is cached for a bounded number of histories, and its box is reserved at the
// cloth's aspect ratio before anything is drawn.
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
}
const pictures = new Map<string, Drawn>();

/**
 * A history's identity on one panel: the same coverage and light always map
 * to the same picture (S06: `clothKey` — scene version, surface, book, panel,
 * every chapter's coverage and the light of each thread). A long book hangs
 * in panels of twenty chapters (S05), so the panel holding `chapter` is part
 * of the key. Each picture holds at most five light layers (dawn, day, dusk,
 * night, unknown), each the plate once under its own interval mask.
 */
export function snapshotKey(s: WeaveSnapshot, chapter = 1): string {
  return clothKey(s, chapter);
}

/** Forget every derived picture (a replaced database or history). Nothing was ever written anywhere. */
export function clearTapestryPictures(): void {
  pictures.clear();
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
            const clip = Skia.Path.MakeFromSVGString(node.clip);
            if (!clip) throw new Error(`clip ${node.id}`);
            canvas.clipPath(clip, ClipOp.Intersect, true);
          }
          if (node.exclude) {
            // S07: protected shapes and nearer foliage stay whole over a repair.
            const cut = Skia.Path.MakeFromSVGString(node.exclude);
            if (!cut) throw new Error(`exclude ${node.id}`);
            canvas.clipPath(cut, ClipOp.Difference, true);
          }
          node.items.forEach(draw);
          canvas.restore();
          return;
        }
        const path = Skia.Path.MakeFromSVGString(node.d);
        if (!path) throw new Error(`path ${node.id}`);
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

/** Build (or reuse) the picture for a history; null when Skia is unavailable or the build fails. */
function pictureFor(snapshot: WeaveSnapshot, chapter: number): Drawn | null {
  const S = loadSkia();
  if (!S) return null;
  const key = snapshotKey(snapshot, chapter);
  const hit = pictures.get(key);
  if (hit) {
    pictures.delete(key);
    pictures.set(key, hit);
    return hit;
  }
  // James's coast, the Ecclesiastes valley or (S04, S05) the panel of a family
  // book's landscape that holds the sealed chapter: one to twenty bands in the
  // same frame, aspect and finish. A history the bundled book disagrees with
  // keeps its fallback.
  const scene = tapestryCloth(snapshot, chapter);
  if (!scene || drawsOf(scene.root).length === 0) return null;
  const drawn = { picture: record(S, scene), repairs: scene.repairs ?? [] };
  pictures.set(key, drawn);
  while (pictures.size > MAX_PICTURES) pictures.delete(pictures.keys().next().value!);
  return drawn;
}

/** The accessible name of one tap target: the facts of every repair it opens. */
export function inspectLabel(repairs: readonly SceneRepair[]): string {
  return repairs.map((r) => {
    const f = gapFacts(r);
    return `${f.line.replace(' · ', ', ')}, ${f.material.toLowerCase()}`;
  }).join('; ');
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
}

export function Tapestry({ snapshot, chapter = 1, width, fallback, accessibilityLabel, style, onInspect, inspecting = null }: TapestryProps) {
  const [measured, setMeasured] = useState(0);
  const [state, setState] = useState<{ key: string; drawn: Drawn | null } | null>(null);
  const key = snapshotKey(snapshot, chapter);
  useEffect(() => {
    // Build after the first frame, so the reserved box paints first.
    const id = setTimeout(() => {
      let drawn: Drawn | null = null;
      try {
        drawn = pictureFor(snapshot, chapter);
      } catch {
        drawn = null;
      }
      setState({ key, drawn });
    }, 0);
    return () => clearTimeout(id);
    // The key is the snapshot's identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const S = loadSkia();
  const ready = state?.key === key ? state : null;
  if (!S || (ready && !ready.drawn)) return <>{fallback}</>;
  const w = width ?? measured;
  const { Canvas, Group, Picture } = S;
  const drawn = ready?.drawn && w > 0 ? ready.drawn : null;
  // S07: each patch of linen is tappable at its own measured place, grown to
  // the 44-point floor; crowded patches share one target that opens them all.
  const repairs = drawn?.repairs ?? [];
  const targets = onInspect && repairs.length ? inspectTargets(repairs.map((r) => r.bounds), w, W, H) : [];
  return (
    <View
      style={[{ width: width ?? '100%', aspectRatio: W / H }, style]}
      onLayout={width ? undefined : (e: LayoutChangeEvent) => setMeasured(e.nativeEvent.layout.width)}
    >
      <View style={{ width: '100%', height: '100%' }} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
        {drawn ? (
          <Guard fallback={fallback}>
            <Canvas style={{ width: w, height: (w * H) / W }} pointerEvents="none">
              <Group transform={[{ scale: w / W }]}>
                <Picture picture={drawn.picture} />
              </Group>
            </Canvas>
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
            // The linen stays visible under a selected target: an outline, never a fill.
            style={[
              { position: 'absolute', left: t.left, top: t.top, width: t.width, height: t.height, borderRadius: 4 },
              selected ? { backgroundColor: 'transparent', borderWidth: 2 } : null,
            ]}
          >
            {null}
          </IconButton>
        );
      })}
    </View>
  );
}

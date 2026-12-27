import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { tapestryCovers, tapestryFocal, tapestryInk, tapestryPanel, tapestryView } from '../../tapestry/valley';
import { HEADER_GLOW, HEADER_SCALE, HEADER_VIEW, headerAspect, headerInk, headerSceneOf } from '../../tapestry/families';
import { printPalette, type Node as SceneNode, type PrintPalette, type Scene } from '../../tapestry/scene';
import { useMotion } from '../motion';
import { tokens, type Light } from '../tokens';
import {
  LANDSCAPE_ASPECT,
  cachedLandscape,
  landscapePaths,
  type Art,
  type ArtLayer,
  type Detail,
  type Paint,
} from './geometry';
import { ENGRAVING_INK, engravingGround, engravingTreatment, sceneFor, type ArtRef, type Treatment } from './registry';

// A chapter's engraving (docs/plans/interface-audit, S03): sky, ridges, water
// or field, and foreground, drawn from the cached path data in ./geometry.
// Decorative only: it is hidden from screen readers, takes no touches and
// carries no text, so labels always sit outside the art. Its box is reserved
// at the art's aspect ratio before the paths are ready, so the page never
// shifts while the drawing is built. James's and Ecclesiastes's Read headers
// are a little taller than the rest (families headerAspect).

const AnimatedG = Animated.createAnimatedComponent(G);

export type Role = 'ink' | 'paper' | 'sun' | 'shade' | 'shine';
export type Palette = Record<Role, string>;

const paint = (p: Paint, palette: Palette) => (p === 'none' ? 'none' : p.startsWith('#') ? p : palette[p as Role]);

/**
 * The react-native-svg elements for a piece of art. `treatment` hides, fades
 * or moves named layers; `live` wraps one named layer (the animated one).
 */
export function artElements(
  layer: ArtLayer,
  palette: Palette,
  treatment?: Treatment,
  live?: { name: string; wrap: (children: ReactNode) => ReactNode },
): ReactNode[] {
  return layer.items.map((it, i) => {
    if (!('items' in it)) {
      return (
        <Path
          key={`${layer.key}:${i}`}
          d={it.d}
          fill={paint(it.fill, palette)}
          stroke={paint(it.stroke, palette)}
          strokeWidth={it.width}
          strokeDasharray={it.dash}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={it.opacity === 1 ? undefined : it.opacity}
        />
      );
    }
    if (treatment?.hidden.includes(it.name)) return null;
    const kids = artElements(it, palette, treatment, live);
    const offset = treatment?.offset[it.name];
    return (
      <G
        key={it.key}
        opacity={treatment?.opacity[it.name]}
        transform={offset ? `translate(${offset[0]} ${offset[1]})` : undefined}
      >
        {live?.name === it.name ? live.wrap(kids) : kids}
      </G>
    );
  });
}

const DECORATIVE = {
  accessible: false,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  pointerEvents: 'none',
} as const;

export interface EngravingProps {
  /** The chapter. The picture depends on this alone, never on the date. */
  reference: ArtRef;
  /** The resolved reading light (see registry lightFor). */
  light?: Light;
  /** A dye: draw the engraving woven in gold on that cloth instead. */
  cloth?: string;
  /** `plain` drops the faint decorative hatching. */
  detail?: Detail;
  /**
   * Warm the sun (or moon) in once, as the view opens. Static under reduce
   * motion, and never replayed by the same mounted engraving.
   */
  animate?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Engraving(props: EngravingProps) {
  // tapestry-art S02/S04/S05: a book with a tapestry opens on the same drawing
  // in ink. James and Ecclesiastes crop theirs to the chapter; a family book
  // shows its chapter's engraving whole and full-bleed (plates family-*), a
  // chapter with a picture of its own (Psalm 23's relief, Psalm 119's lamp…)
  // that picture. The cloth, cover and plain (compact) paths stay as they
  // were, drawn from the reference alone.
  const { reference, cloth, detail = 'full' } = props;
  if (!cloth && detail === 'full' && tapestryCovers(reference)) return <InkEngraving {...props} />;
  return <SceneEngraving {...props} />;
}

function SceneEngraving({ reference, light = 'day', cloth, detail = 'full', animate = false, style }: EngravingProps) {
  const scene = sceneFor(reference);
  const key = `${scene}:${detail}`;
  const [built, setBuilt] = useState<{ key: string; art: Art } | null>(null);
  const art = built?.key === key ? built.art : cachedLandscape(scene, detail);

  useEffect(() => {
    if (cachedLandscape(scene, detail)) return;
    // Build after the first frame, so the reserved box paints first.
    const id = setTimeout(() => setBuilt({ key, art: landscapePaths(scene, detail) }), 0);
    return () => clearTimeout(id);
  }, [scene, detail, key]);

  const { reduced, to } = useMotion();
  const warm = useSharedValue(1);
  const played = useRef(false);
  useEffect(() => {
    if (!art) return;
    if (played.current || !animate || reduced) {
      warm.value = 1;
      return;
    }
    played.current = true;
    warm.value = 0;
    warm.value = to(1, 'arrivalWeftMs', 'outCubic');
    // `to` is rebuilt each render; the movement depends only on these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art, animate, reduced]);
  const warmProps = useAnimatedProps(() => ({ opacity: warm.value }));

  const palette: Palette = useMemo(
    () =>
      cloth
        ? { ink: tokens.color.foil, paper: cloth, sun: tokens.color.foil, shade: tokens.color.ink, shine: tokens.color.reversed }
        : {
            ink: ENGRAVING_INK[light].ink,
            paper: engravingGround(light),
            sun: ENGRAVING_INK[light].sun,
            shade: tokens.color.ink,
            shine: tokens.color.reversed,
          },
    [cloth, light],
  );

  const elements = useMemo(() => {
    if (!art) return null;
    const treatment = engravingTreatment(scene, cloth ? 'cloth' : light);
    const name = treatment.hidden.includes('sun') ? 'moon' : 'sun';
    return artElements(art.root, palette, treatment, {
      name,
      wrap: (children) => <AnimatedG animatedProps={warmProps}>{children}</AnimatedG>,
    });
  }, [art, scene, cloth, light, palette, warmProps]);

  return (
    <View style={[styles.box, { backgroundColor: palette.paper }, style]} {...DECORATIVE}>
      {art && (
        <Svg width="100%" height="100%" viewBox={art.viewBox} preserveAspectRatio="xMidYMid slice">
          {elements}
        </Svg>
      )}
    </View>
  );
}

export { DECORATIVE };

/** Scene commands → react-native-svg elements; clips become defs; one named layer may be wrapped. */
function sceneElements(
  node: SceneNode,
  palette: PrintPalette,
  ids: string,
  defs: ReactNode[],
  live?: { name: string; wrap: (children: ReactNode) => ReactNode },
  treat?: { treatment: Treatment; scale: number },
): ReactNode {
  if (node.kind === 'draw') {
    if (typeof node.paint !== 'string') return null; // the ink pass has no gradients
    const colour = node.paint.startsWith('#') ? node.paint : palette[node.paint as keyof PrintPalette];
    const alpha = node.alpha === 1 ? undefined : node.alpha;
    return node.style === 'fill' ? (
      <Path key={node.id} d={node.d} fill={colour} fillOpacity={alpha} />
    ) : (
      <Path
        key={node.id}
        d={node.d}
        fill="none"
        stroke={colour}
        strokeOpacity={alpha}
        strokeWidth={node.width}
        strokeDasharray={node.dash ? [node.dash[0], node.dash[1]] : undefined}
        strokeDashoffset={node.dash?.[2]}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  // A header's sky by the reading light: the sun or the moon, the stars or none (layer names, as in the edition).
  const name = node.id.slice(node.id.lastIndexOf('/') + 1);
  if (treat?.treatment.hidden.includes(name)) return null;
  const kids = node.items.map((it) => sceneElements(it, palette, ids, defs, live, treat));
  const offset = treat?.treatment.offset[name];
  const opacity = treat?.treatment.opacity[name];
  let clip: string | undefined;
  if (node.clip) {
    const id = `${ids}c${defs.length}`;
    defs.push(
      <ClipPath key={id} id={id}>
        <Path d={node.clip} />
      </ClipPath>,
    );
    clip = `url(#${id})`;
  }
  return (
    <G
      key={node.id}
      clipPath={clip}
      opacity={opacity}
      transform={offset ? `translate(${offset[0] * treat!.scale} ${offset[1] * treat!.scale})` : undefined}
    >
      {live?.name === node.id ? live.wrap(kids) : kids}
    </G>
  );
}

/**
 * The tapestry's own drawing as Read's ink impression: fixed by book and
 * chapter, recoloured by light. A family book shows its chapter's engraving
 * whole, full-bleed (plates family-*), with the sun, moon and stars the light
 * calls for; James and Ecclesiastes show their own drawing cropped to the chapter.
 */
function InkEngraving({ reference, light = 'day', animate = false, style }: EngravingProps) {
  const { book, chapter } = reference;
  const header = headerSceneOf(book, chapter);
  // A family book's header depends on the chapter's scene alone; James's and
  // the valley's ink on the book (and panel) only, never the chapter within it.
  const key = header ? `header|${header}` : `${book}|${tapestryPanel(book, chapter)}`;
  const [built, setInk] = useState<{ key: string; scene: Scene | null } | null>(null);
  // A drawing built for another book or panel (the reader moved on) is never shown.
  const ink = built?.key === key ? built.scene : null;
  useEffect(() => {
    // Build after the first frame, so the reserved box paints first.
    const id = setTimeout(() => setInk({ key, scene: header ? headerInk(header) : tapestryInk(book, chapter) }), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const treatment = header ? engravingTreatment(header, light) : null;
  // The layer warmed in as Read opens: the header's sun or moon, James's sun, the valley's moon.
  const focal = treatment ? (treatment.hidden.includes('sun') ? 'sky/moon' : 'sky/sun') : tapestryFocal(book, chapter);
  const view = header ? HEADER_VIEW : tapestryView(book, reference.chapter);
  // The light's glow in the header's sky, under the engraving (plates family-*).
  const glow = header ? HEADER_GLOW[light] : null;

  const { reduced, to } = useMotion();
  const warm = useSharedValue(1);
  const played = useRef(false);
  useEffect(() => {
    if (!ink) return;
    if (played.current || !animate || reduced) {
      warm.value = 1;
      return;
    }
    played.current = true;
    warm.value = 0;
    warm.value = to(1, 'arrivalWeftMs', 'outCubic');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ink, animate, reduced]);
  const warmProps = useAnimatedProps(() => ({ opacity: warm.value }));

  const ground = engravingGround(light);
  const palette = useMemo(
    () => printPalette(ground, ENGRAVING_INK[light].ink, ENGRAVING_INK[light].sun, light === 'night'),
    [ground, light],
  );
  const ids = `ink${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const drawing = useMemo(() => {
    if (!ink) return null;
    const defs: ReactNode[] = [];
    const body = sceneElements(
      ink.root,
      palette,
      ids,
      defs,
      { name: focal, wrap: (children) => <AnimatedG animatedProps={warmProps}>{children}</AnimatedG> },
      treatment ? { treatment, scale: HEADER_SCALE } : undefined,
    );
    return { defs, body };
    // The treatment follows the header's scene and the light.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ink, palette, ids, warmProps, focal, header, light]);

  return (
    <View style={[styles.box, { backgroundColor: ground, aspectRatio: headerAspect(book) }, style]} {...DECORATIVE}>
      {drawing && view && (
        <Svg width="100%" height="100%" viewBox={view.join(' ')} preserveAspectRatio="xMidYMid slice">
          <Defs>
            {drawing.defs}
            {glow && (
              <LinearGradient id={`${ids}glow`} x1="0" y1="0" x2="0" y2="1">
                {glow.map((s, i) => (
                  <Stop key={i} offset={s.at} stopColor={s.color} stopOpacity={s.alpha} />
                ))}
              </LinearGradient>
            )}
          </Defs>
          {glow && <Rect x={view[0]} y={view[1]} width={view[2]} height={view[3]} fill={`url(#${ids}glow)`} />}
          {drawing.body}
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', aspectRatio: LANDSCAPE_ASPECT, overflow: 'hidden' },
});

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';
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
// shifts while the drawing is built.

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

export function Engraving({ reference, light = 'day', cloth, detail = 'full', animate = false, style }: EngravingProps) {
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

const styles = StyleSheet.create({
  box: { width: '100%', aspectRatio: LANDSCAPE_ASPECT, overflow: 'hidden' },
});

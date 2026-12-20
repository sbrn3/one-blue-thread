import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';
import { useMotion } from '../motion';
import { tokens } from '../tokens';
import { DECORATIVE, Engraving, artElements, type Palette } from './Engraving';
import { MARK_GOLD, coverPaths, frontispiecePaths, markPaths, recallPaths, rosettePaths, seed, type Art } from './geometry';
import { bindingFor } from './registry';

// The bound book (docs/plans/interface-audit, S03): its cover, the woven
// bookmark the opening shows while a reading loads, and the recall mark. The
// cover and the bookmark share one gold border language and the book's emblem
// (ported from the mockup's jacket and wovenMark); the recall mark, a rosette
// over crossed threads, is the same for every question. All three are
// decorative: hidden from screen readers and touches, with any label (the
// book's name, the reference) drawn by the caller outside the art.

const spine = { shade: tokens.color.ink, shine: tokens.color.reversed };

function Plate({ art, palette, style }: { art: Art; palette: Palette; style: StyleProp<ViewStyle> }) {
  const elements = useMemo(() => artElements(art.root, palette), [art, palette]);
  return (
    <View style={[{ aspectRatio: art.width / art.height }, style]} {...DECORATIVE}>
      <Svg width="100%" height="100%" viewBox={art.viewBox}>
        {elements}
      </Svg>
    </View>
  );
}

export interface BindingProps {
  book: string;
  /** Drawn width; the height follows the art. Omit to fill the parent's width. */
  width?: number;
  style?: StyleProp<ViewStyle>;
}

export interface BookCoverProps extends BindingProps {
  /**
   * Show the page block under the board, as the mockup's jacket does with
   * stacked shadows: a tan line, the cream page edge, then a grey one.
   */
  pageEdge?: boolean;
}

/**
 * The page block's three edges, painted back to front, and how far each drops
 * below the board: under the board a tan line, then the cream pages, then grey.
 */
const PAGE_EDGE = [
  { color: '#9c9586', drop: 4 },
  { color: '#f1e7d2', drop: 3 },
  { color: '#a9a18b', drop: 1.5 },
] as const;

/** A book's cloth cover, foil-stamped with its emblem (156 × 200). */
export function BookCover({ book, width, style, pageEdge = false }: BookCoverProps) {
  const { dye } = bindingFor(book);
  const palette = useMemo<Palette>(() => ({ ink: tokens.color.foil, paper: dye, sun: tokens.color.foil, ...spine }), [dye]);
  if (!pageEdge) {
    return <Plate art={coverPaths(book)} palette={palette} style={[styles.cover, { backgroundColor: dye }, sized(width), style]} />;
  }
  return (
    <View style={[sized(width), styles.withPages, style]} {...DECORATIVE}>
      {PAGE_EDGE.map(({ color, drop }) => (
        <View key={color} style={[styles.cover, styles.pages, { top: drop, bottom: PAGE_EDGE[0].drop - drop, backgroundColor: color }]} />
      ))}
      <Plate art={coverPaths(book)} palette={palette} style={[styles.cover, { backgroundColor: dye }, sized()]} />
    </View>
  );
}

/** The woven bookmark, in the book's dye with gold work (178 × 313). */
export function OpeningMark({ book, width, style }: BindingProps) {
  const { dye } = bindingFor(book);
  const palette = useMemo<Palette>(() => ({ ink: MARK_GOLD, paper: dye, sun: MARK_GOLD, ...spine }), [dye]);
  return <Plate art={markPaths(book)} palette={palette} style={[sized(width), style]} />;
}

export interface RecallMarkProps {
  /** The review ground behind the rosette: reviewInk, or reviewNight under night light. */
  ground?: string;
  width?: number;
  style?: StyleProp<ViewStyle>;
}

/** The rosette over crossed threads that heads every recall question (384 × 170). */
export function RecallMark({ ground = tokens.color.reviewInk, width, style }: RecallMarkProps) {
  const palette = useMemo<Palette>(() => ({ ink: tokens.color.foil, paper: ground, sun: tokens.color.foil, ...spine }), [ground]);
  return <Plate art={recallPaths()} palette={palette} style={[sized(width), style]} />;
}

/** The rosette alone, for the Memory home due band (edition-fidelity F7). */
export function RecallRosette({ ground = tokens.color.reviewInk, width, style }: RecallMarkProps) {
  const palette = useMemo<Palette>(() => ({ ink: tokens.color.foil, paper: ground, sun: tokens.color.foil, ...spine }), [ground]);
  return <Plate art={rosettePaths()} palette={palette} style={[sized(width), style]} />;
}

export interface FrontispieceProps {
  /** The ground it is printed on; the title page's blue. */
  ground?: string;
  width?: number;
  style?: StyleProp<ViewStyle>;
}

/** The title page's frontispiece, in gold on the page's ground (236 × 224, S16). */
export function Frontispiece({ ground = tokens.color.thread, width, style }: FrontispieceProps) {
  const palette = useMemo<Palette>(() => ({ ink: tokens.color.foil, paper: ground, sun: tokens.color.foil, ...spine }), [ground]);
  return <Plate art={frontispiecePaths()} palette={palette} style={[sized(width), style]} />;
}

// ------------------------------------------------------------- the book cloth

// The reading journal's cloth (edition-fidelity-complete S02), ported from the
// mockup's bookCloth: the chapter's engraving woven in gold on the book's dye,
// between navy bands edged with a gold braid, under a fine warp and weft, with
// the newly sealed row, its seal strand, and a fringe below. Fixed colours: a
// woven object, the same under every reading light.

const CLOTH = { w: 390, h: 204, viewW: 394, viewH: 230, pad: 2, sceneTop: 25, sceneH: 134 } as const;
const BAND = '#111b48';
const EDGE_GOLD = '#f2ce8d';
const STRAND_GOLD = '#ffdb96';
const WARP_DARK = '#080d33';
const WEFT_LIGHT = '#f1e4cf';
const END_THREAD = '#ecd6a8';
const FRINGE = ['#cbbca2', '#ae9b80'] as const;

const r1 = (x: number) => Math.round(x * 10) / 10;
const repeat = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');

/** A braid of linked lozenges across the cloth at height y (the mockup's braid). */
function braidPath(width: number, pitch: number, y: number): string {
  const n = Math.round(width / pitch);
  const w = width / n;
  return repeat(
    n,
    (i) =>
      `M${r1(i * w)} ${y}l${r1(w / 2)} ${r1(-w * 0.4)} ${r1(w / 2)} ${r1(w * 0.4)} ${r1(-w / 2)} ${r1(w * 0.4)}z` +
      `M${r1((i + 0.3) * w)} ${y}h${r1(w * 0.4)}`,
  );
}

/** The fringe under the cloth: one seeded thread every 2 units, in two alternating shades. */
function fringePaths(w: number, h: number, depth: number): [string, string] {
  const R = seed(194);
  const out: [string, string] = ['', ''];
  for (let i = 0; i < Math.floor(w / 2); i++) {
    const x = i * 2 + 1;
    const j = r1((R() - 0.5) * 5);
    const dy = r1(depth * (0.69 + R() * 0.31));
    out[i % 2] += `M${x} ${h}q0 6 ${j} ${dy}`;
  }
  return out;
}

interface ClothPaths {
  fringe: [string, string];
  bands: string;
  edgeBraid: string;
  edgeRules: string;
  warp: string;
  weft: string;
  passBraid: string;
  passEnds: string;
}

let clothCache: ClothPaths | null = null;
function clothPaths(): ClothPaths {
  if (clothCache) return clothCache;
  const { w, h } = CLOTH;
  clothCache = {
    fringe: fringePaths(w, h, 22),
    bands: 'M0 0h390v26H0ZM0 159h390v45H0Z',
    edgeBraid: braidPath(w, 15, 12) + braidPath(w, 15, 171),
    edgeRules: 'M0 2h390M0 22h390M0 25h390M0 159h390M0 182h390M0 185h390',
    warp: repeat(Math.ceil(w / 1.84), (i) => `M${r1(0.6 + i * 1.84)} 0v${h}`),
    weft: repeat(Math.floor(h / 1.85), (i) => `M0 ${r1(i * 1.85)}h${w}`),
    passBraid: braidPath(w, 10, 194),
    passEnds: repeat(194, (i) => `M${i * 2 + 1} 186v16`),
  };
  return clothCache;
}

const AnimatedG = Animated.createAnimatedComponent(G);
const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export interface BookClothProps {
  /** The sealed chapter: its book's dye, and its engraving. */
  book: string;
  chapter: number;
  /** Stitch the closing row in once, for a seal made just now. Static under reduce motion. */
  animate?: boolean;
  width?: number;
  style?: StyleProp<ViewStyle>;
}

/** The sealed chapter as a woven sky cloth (394 × 230), the reading journal's picture. */
export function BookCloth({ book, chapter, animate = false, width, style }: BookClothProps) {
  const { dye } = bindingFor(book);
  const reference = useMemo(() => ({ book, chapter }), [book, chapter]);
  const p = clothPaths();
  const { viewW, viewH, pad, sceneTop, sceneH, w } = CLOTH;

  const { reduced, to } = useMotion();
  const stitch = useSharedValue(1);
  const played = useRef(false);
  useEffect(() => {
    if (played.current || !animate || reduced) {
      stitch.value = 1;
      return;
    }
    played.current = true;
    stitch.value = 0;
    stitch.value = to(1, 'arrivalWeftMs', 'outCubic');
    // `to` is rebuilt each render; the stitch depends only on these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, reduced]);
  const stitchProps = useAnimatedProps(() => ({ opacity: stitch.value }));

  const box = (top: number, height: number): ViewStyle => ({
    position: 'absolute',
    left: `${(pad / viewW) * 100}%`,
    width: `${(w / viewW) * 100}%`,
    top: `${((top + pad) / viewH) * 100}%`,
    height: `${(height / viewH) * 100}%`,
  });

  return (
    <View style={[{ aspectRatio: viewW / viewH }, sized(width), style]} {...DECORATIVE}>
      <Svg style={StyleSheet.absoluteFill} viewBox={`-${pad} -${pad} ${viewW} ${viewH}`}>
        <Path d={p.fringe[0]} stroke={FRINGE[0]} strokeWidth={1.45} opacity={0.86} {...line} />
        <Path d={p.fringe[1]} stroke={FRINGE[1]} strokeWidth={1.45} opacity={0.86} {...line} />
        <Path d="M0 0h390v204H0Z" fill={dye} />
        <Path d={p.bands} fill={BAND} />
      </Svg>
      <Engraving reference={reference} cloth={dye} style={box(sceneTop, sceneH)} />
      <Svg style={StyleSheet.absoluteFill} viewBox={`-${pad} -${pad} ${viewW} ${viewH}`}>
        <Path d={p.edgeBraid} stroke={EDGE_GOLD} strokeWidth={1.05} {...line} />
        <Path d={p.edgeRules} stroke={EDGE_GOLD} strokeWidth={1} opacity={0.92} {...line} />
        <Path d={p.warp} stroke={WARP_DARK} strokeWidth={0.9} opacity={0.22} {...line} />
        <Path d={p.weft} stroke={WEFT_LIGHT} strokeWidth={0.88} opacity={0.15} {...line} />
        <Path d={p.warp} stroke={WEFT_LIGHT} strokeWidth={0.86} strokeDasharray="1.85 3.7" opacity={0.2} fill="none" />
        <AnimatedG animatedProps={stitchProps}>
          <Path d="M0 194H390" stroke={dye} strokeWidth={16} {...line} />
          <Path d={p.passBraid} stroke={STRAND_GOLD} strokeWidth={1.05} {...line} />
          <Path d={p.passEnds} stroke={END_THREAD} strokeWidth={1} opacity={0.24} {...line} />
          <Path d="M0 202h390" stroke={STRAND_GOLD} strokeWidth={2} fill="none" />
        </AnimatedG>
      </Svg>
    </View>
  );
}

const sized = (width?: number): ViewStyle => (width == null ? { width: '100%' } : { width });

const styles = StyleSheet.create({
  cover: {
    borderTopLeftRadius: 3,
    borderBottomLeftRadius: 3,
    borderTopRightRadius: 7,
    borderBottomRightRadius: 7,
    overflow: 'hidden',
  },
  withPages: { paddingBottom: PAGE_EDGE[0].drop },
  pages: { position: 'absolute', left: 0, right: 0 },
});

import { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg from 'react-native-svg';
import { tokens } from '../tokens';
import { DECORATIVE, artElements, type Palette } from './Engraving';
import { MARK_GOLD, coverPaths, frontispiecePaths, markPaths, recallPaths, rosettePaths, type Art } from './geometry';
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

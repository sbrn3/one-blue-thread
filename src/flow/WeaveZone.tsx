import { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Cloth } from '../ui/Cloth';
import { dyeFor } from '../ui/dye';
import { bookName } from '../text/canon';
import { useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';
import {
  boltHeight,
  CLOTH_MAX_HEIGHT,
  CLOTH_MAX_HEIGHT_COMPACT,
  clothWidthFor,
  seedZoneWidth,
  WEAVE_PAD_X,
} from './weaveLayout';

interface WeaveZoneProps {
  /** Book id — names the cloth and picks its dye. */
  book: string;
  /** The book's chapter count: the width of the bolt in warp threads. */
  chapterCount: number;
  /** One entry per calendar day since the book started; true = a day read. */
  sealed: boolean[];
  /** §14 E3, applied — omitted/null (the default) shows no count, as before. */
  streak?: number | null;
  /** Used only by the knot's compact "today's weave" summary — lower max height/padding, identical bolt semantics and labels. Flow's own caller always renders full size. */
  compact?: boolean;
  /**
   * How much of the window's width the caller takes before this zone (its own
   * padding, the rail). Seeds the width so the cloth draws on the first frame
   * instead of after onLayout, which made the knot sheet jump (S04, F4).
   */
  insetX?: number;
  /** Weave today's row in (S08). Flow sets it only for a seal that just happened. */
  animateTodayRow?: boolean;
  /**
   * The reading journal (interface-audit S14): the sealed reading's title over
   * the cloth, and its closing row printed in gold. The rows stay the bolt's
   * own, gaps included; only a fresh seal weaves a new one (animateTodayRow).
   */
  journal?: { title: string };
}

/**
 * §04 zone 4 — the current book as a bolt of woven cloth.
 *
 * The warp is the book: one thread per chapter, strung before you start. Each
 * day you read passes the weft through once. A day you missed leaves bare warp
 * you can see through, and the warp across a gap goes slack — a mirror, not a
 * threat (§01, §02). No fire icons and no loss-aversion copy; the mirror shows
 * no numbers by default, and E3 governs whether a streak count appears at all.
 *
 * Replaces the calendar-month grid: the zone now answers "how is this book
 * going" rather than "how was this month".
 */
export function WeaveZone({
  book,
  chapterCount,
  sealed,
  streak,
  compact = false,
  insetX = 0,
  animateTodayRow = false,
  journal,
}: WeaveZoneProps) {
  const { width: windowWidth } = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const zoneWidth = measured ?? seedZoneWidth(windowWidth, insetX);
  const width = clothWidthFor(zoneWidth, compact);
  const days = sealed.length;
  const read = sealed.filter(Boolean).length;
  // On the reader the bolt's words take the reading light (S11b); the Knot's
  // compact bolt stands on fixed paper and keeps its fixed colours.
  const palette = useReaderPalette();
  const muted = palette && { color: palette.muted };
  const closingRow = journal !== undefined && sealed[sealed.length - 1] === true;

  return (
    <View style={[styles.zone, compact && styles.zoneCompact]} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      {journal && (
        <View style={styles.journal}>
          <Text style={[styles.label, muted]}>Reading journal</Text>
          <Text style={[styles.title, palette && { color: palette.ink }]} accessibilityRole="header">
            {journal.title}
          </Text>
        </View>
      )}
      <View style={styles.headerRow}>
        <Text style={[styles.label, muted]}>
          {bookName(book)} · {chapterCount} {chapterCount === 1 ? 'chapter' : 'chapters'}
        </Text>
        {streak != null && (
          <Text style={[styles.streak, palette && { color: palette.accent }]}>
            {streak} day{streak === 1 ? '' : 's'}
          </Text>
        )}
      </View>
      <View style={{ height: boltHeight(zoneWidth, compact, chapterCount, sealed) }}>
        {width > 0 && (
          <Cloth
            width={width}
            maxHeight={compact ? CLOTH_MAX_HEIGHT_COMPACT : CLOTH_MAX_HEIGHT}
            chapterCount={chapterCount}
            sealed={sealed}
            dye={dyeFor(book)}
            weaveLastRow={animateTodayRow}
          />
        )}
      </View>
      {closingRow && (
        // The closing row: the book's dye with the seal strand pressed in gold foil.
        <View style={[styles.closingRow, { width: width > 0 ? width : undefined, backgroundColor: dyeFor(book) }]} accessible={false}>
          <View style={styles.sealStrand} />
        </View>
      )}
      <Text style={[styles.caption, muted]}>
        {read} of {days} day{days === 1 ? '' : 's'} woven
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  zone: {
    paddingHorizontal: WEAVE_PAD_X,
    paddingVertical: 40,
    gap: 20,
  },
  zoneCompact: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 12,
  },
  label: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: tokens.color.ink40,
    flexShrink: 1,
  },
  streak: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    letterSpacing: 0.5,
    color: tokens.color.thread,
  },
  journal: { gap: 4 },
  title: {
    fontFamily: tokens.font.display,
    fontWeight: '900',
    fontSize: 24,
    lineHeight: 28,
    color: tokens.color.ink,
  },
  closingRow: {
    height: 8,
    justifyContent: 'center',
    borderRadius: 1,
  },
  sealStrand: {
    height: 2,
    backgroundColor: tokens.color.foil,
  },
  caption: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 0.5,
    color: tokens.color.ink40,
  },
});

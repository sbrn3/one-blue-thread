import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Engraving } from '../ui/art/Engraving';
import type { ArtRef } from '../ui/art/registry';
import { IconButton } from '../ui/controls';
import { LineIcon } from '../ui/LineIcon';
import { tokens, type Light } from '../ui/tokens';
import { stacksTitle } from './readingTitle';

// The head of a chapter in the illustrated edition (docs/plans/interface-
// audit S04): the date with the reading-light action, text size and
// settings, then the book's title with the chapter numeral, the translation,
// and an optional full-bleed engraving. Every behaviour is passed in. It sits
// in a Page body, whose gutter the engraving bleeds through. A long name
// stands small over "Chapter 12" (the edition's rule, plate screen-read-e);
// titles wrap and are never clipped.

export interface ChapterOpeningProps {
  /** The title as set, such as "Psalm" or "Song of Solomon". */
  title: string;
  numeral: number;
  /** The short form shown, such as "WEB". */
  translation: string;
  /** Its full name, read to screen readers. */
  translationName: string;
  /** The day, already formatted, such as "Thu, 17 December". */
  dateLabel: string;
  /** The resolved reading light; it draws the light glyph and tints the engraving. */
  light: Light;
  /** Draws the chapter's engraving. Omit for a plain opening. */
  reference?: ArtRef;
  /** Warm the engraving's sun in once, on first show. */
  animate?: boolean;
  onLight: () => void;
  onTextSize: () => void;
  onSettings: () => void;
  settingsAttention?: boolean;
  onChapters: () => void;
  onTranslation: () => void;
  /** The chapter text, under the opening. */
  children?: ReactNode;
}

const SUN = 'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4';
const MOON = 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z';
const DOWN = 'm6 9 6 6 6-6';

function Glyph({ d, color, size = 22, sun = false }: { d: string; color: string; size?: number; sun?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no">
      {sun ? <Circle cx={12} cy={12} r={4} stroke={color} strokeWidth={1.8} /> : null}
      <Path d={d} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function ChapterOpening({
  title,
  numeral,
  translation,
  translationName,
  dateLabel,
  light,
  reference,
  animate = false,
  onLight,
  onTextSize,
  onSettings,
  settingsAttention = false,
  onChapters,
  onTranslation,
  children,
}: ChapterOpeningProps) {
  const stacked = stacksTitle(title, numeral);
  const night = light === 'night';
  // Every line and glyph takes the reading light's palette (S11b), so Night is legible.
  const p = tokens.light.palette[light];
  return (
    <View>
      <View style={styles.topRow}>
        <IconButton
          accessibilityLabel={`${dateLabel}. Reading light: ${light}`}
          accessibilityHint="Opens the reading options"
          onPress={onLight}
          style={styles.dateButton}
        >
          <View style={styles.dateRow}>
            <Glyph d={night ? MOON : SUN} sun={!night} color={p.initial} size={20} />
            <Text style={[styles.date, { color: p.ink }]}>{dateLabel}</Text>
          </View>
        </IconButton>
        <View style={styles.actions}>
          <IconButton accessibilityLabel="Reading options" onPress={onTextSize}>
            <Text style={[styles.textSize, { color: p.ink }]} accessibilityElementsHidden importantForAccessibility="no">
              Aa
            </Text>
          </IconButton>
          <IconButton
            accessibilityLabel={settingsAttention ? 'Open settings — needs attention' : 'Open settings'}
            onPress={onSettings}
          >
            <LineIcon name="gear" color={p.ink} />
            {settingsAttention ? <View style={[styles.attentionDot, { backgroundColor: p.mark }]} /> : null}
          </IconButton>
        </View>
      </View>

      {/* The title button already says the whole name, so this line is for the eye. */}
      {stacked ? (
        <Text
          style={[styles.bookLine, { color: p.accent }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {title}
        </Text>
      ) : null}
      <View style={[styles.titleRow, stacked && styles.titleRowStacked]}>
        <IconButton
          accessibilityLabel={`${title} ${numeral}. Choose a chapter`}
          onPress={onChapters}
          style={styles.titleButton}
        >
          <View style={styles.titleLine}>
            <Text style={[styles.title, stacked && styles.titleStacked, { color: p.ink }]} accessibilityRole="header">
              <Text style={styles.titleName}>{stacked ? 'Chapter' : title}</Text> <Text style={{ color: p.initial }}>{numeral}</Text>
            </Text>
            <Glyph d={DOWN} color={p.ink} size={18} />
          </View>
        </IconButton>
        <IconButton accessibilityLabel={`Translation: ${translationName}`} onPress={onTranslation}>
          <View style={styles.translationRow}>
            <Text style={[styles.translation, { color: p.accent }]}>{translation}</Text>
            <Glyph d={DOWN} color={p.accent} size={14} />
          </View>
        </IconButton>
      </View>

      {reference ? <Engraving reference={reference} light={light} animate={animate} style={styles.plate} /> : null}

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space[2],
    marginHorizontal: -tokens.space[2],
  },
  dateButton: { flexShrink: 1, alignItems: 'flex-start', paddingHorizontal: tokens.space[2] },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2] },
  date: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 15,
    flexShrink: 1,
  },
  actions: { flexDirection: 'row', alignItems: 'center' },
  attentionDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  textSize: {
    fontFamily: tokens.font.scripture,
    fontStyle: 'italic',
    fontSize: 24,
    lineHeight: 28,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: tokens.space[2],
    marginTop: tokens.space[4],
    marginBottom: tokens.space[3],
  },
  bookLine: {
    marginTop: tokens.space[4],
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  titleRowStacked: { marginTop: 0 },
  titleButton: { flexShrink: 1, alignItems: 'flex-start', borderRadius: tokens.radius.input },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2], flexShrink: 1 },
  title: {
    flexShrink: 1,
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 58,
    lineHeight: 64,
    letterSpacing: -1.5,
  },
  titleStacked: { fontSize: 44, lineHeight: 50, letterSpacing: -1.2 },
  titleName: { fontFamily: tokens.font.scriptureDisplay, fontWeight: '500', fontStyle: 'italic' },
  translationRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[1] },
  translation: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 13,
    letterSpacing: 1,
  },
  // Full bleed: the engraving runs through the Page body's gutter to both edges.
  plate: {
    width: 'auto',
    alignSelf: 'stretch',
    marginHorizontal: -tokens.reading.gutter,
    marginBottom: tokens.space[6],
  },
});

import { forwardRef, memo, useImperativeHandle, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import type { TermCue } from '../study';
import type { Verse } from '../text/provider';
import { useReaderPalette } from '../ui/readerPalette';
import { usePaneFocusable } from '../ui/paneFocus';
import { tokens, type LightPalette } from '../ui/tokens';
import { openingInitial, sameVerse, verseKey, type VerseBox, type VerseId } from './readingPlace';

/** A dictionary cue named by its chapter too: a merged portion repeats verse numbers. */
export type ChapterTermCue = TermCue & { chapter: number };

interface ScriptureZoneProps {
  verses: Verse[];
  attribution: string | null;
  onLayout?: (y: number, height: number) => void;
  /** Each verse's box, relative to the zone, once laid out (Flow keeps the reading place from these). */
  onVerseLayout?: (box: VerseBox) => void;
  onOpenVerse?: (id: VerseId) => void;
  onOpenTerm?: (articleId: string, id: VerseId) => void;
  onSelectEndpoint?: (id: VerseId) => void;
  onCancelSelection?: () => void;
  selectionAnchor?: VerseId | null;
  terms?: ChapterTermCue[];
  /** Bookmarked ranges in the portion's book, tinted in the text. */
  remembered?: { chapter: number; verseStart: number; verseEnd: number }[];
  /** Verses to highlight like a remembered passage — a headnote's range in the chapter viewer (one chapter). */
  highlight?: { start: number; end: number };
  /** Set a drop initial on each chapter's first verse (the reading's opening). */
  opening?: boolean;
  /** The reader's text-size step (tokens.reading.scale). */
  textScale?: number;
  /** The reading light's colours; omitted, the current reading light (the day palette off the reader). */
  palette?: LightPalette;
  /** Left padding before the numerals. Flow passes 0: its rail is the one left inset. */
  insetLeft?: number;
  /**
   * study-notes S02: the current verse's tint, placed by the follow hook on the UI
   * thread (top, height, opacity). One view behind the verses: no row re-renders for it.
   */
  currentStyle?: AnimatedStyle<ViewStyle>;
  /** study-notes S04: verse keys (`verseKey(id)`) with their own span-0 study note. */
  noted?: ReadonlySet<string>;
}

export interface ScriptureZoneHandle {
  focusVerse: (id: VerseId) => void;
}

const DAY = tokens.light.palette.day;
const NUM = tokens.reading.hangingNumber;

// interface-audit S11 (mockup verses): hanging verse numbers in the gutter,
// Newsreader at the reader's size, and a drop initial on a chapter's first
// verse. The initial is the safe first grapheme only (readingPlace
// openingInitial): the words, the term offsets and the accessible text stay
// exactly the verse. Every id is chapter-qualified, so the second chapter of
// a merged portion never answers for the first.
export const ScriptureZone = memo(
  forwardRef<ScriptureZoneHandle, ScriptureZoneProps>(function ScriptureZone(
  {
    verses,
    attribution,
    onLayout,
    onVerseLayout,
    onOpenVerse,
    onOpenTerm,
    onSelectEndpoint,
    onCancelSelection,
    selectionAnchor = null,
    terms = [],
    remembered = [],
    highlight,
    opening = false,
    textScale = tokens.reading.defaultScale,
    palette: paletteProp,
    insetLeft = tokens.reading.gutter,
    currentStyle,
    noted,
  },
  ref,
) {
  const { fontScale } = useWindowDimensions();
  const paneFocusable = usePaneFocusable();
  // library-contrast (#91): a caller that omits the palette (the Library's
  // chapter page) follows the reading light instead of drawing Day ink on Night paper.
  const readerPalette = useReaderPalette();
  const palette = paletteProp ?? readerPalette ?? DAY;
  const verseRefs = useRef(new Map<string, View>());
  useImperativeHandle(
    ref,
    () => ({
      focusVerse: (id) => {
        const handle = findNodeHandle(verseRefs.current.get(verseKey(id)) ?? null);
        if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
      },
    }),
    [],
  );

  const size = {
    fontSize: tokens.reading.scripture.fontSize * textScale,
    lineHeight: tokens.reading.scripture.lineHeight * textScale,
  };
  // The numeral sits on the first line's centre.
  const numberTop = Math.max(0, (size.lineHeight - NUM.lineHeight) / 2);

  const renderWords = (verse: Verse, offset: number, matches: ChapterTermCue[]): ReactNode[] => {
    const nodes: ReactNode[] = [];
    let cursor = offset;
    matches.forEach((term, index) => {
      if (term.end <= offset) return;
      const start = Math.max(term.start, cursor);
      if (start > cursor) nodes.push(verse.text.slice(cursor, start));
      if (term.end > start) {
        nodes.push(
          // Inline term stays intrinsically sized: tapping the whole verse
          // (below) opens VerseContextSheet, whose Dictionary section lists
          // this same article as a full-size 44pt chip (Read.tsx wires the
          // same study.termsForVerses() cue into VerseContextSheet's
          // `related` prop; see VerseContextSheet.tsx styles.chip).
          <Text
            key={`${term.articleId}-${index}`}
            accessibilityRole="link"
            accessibilityHint="Opens a Tyndale Bible Dictionary article"
            // Told by the light's accent alone (edition-fidelity-complete S02):
            // Android draws a dotted underline on a nested span as a hard rule.
            style={{ color: palette.accent }}
            onPress={(event: GestureResponderEvent) => {
              event.stopPropagation();
              onOpenTerm?.(term.articleId, verse);
            }}
          >
            {verse.text.slice(start, term.end)}
          </Text>,
        );
        cursor = term.end;
      }
    });
    if (cursor < verse.text.length) nodes.push(verse.text.slice(cursor));
    return nodes;
  };

  const anchorChapter = selectionAnchor?.chapter ?? null;

  return (
    <View style={[styles.zone, { paddingLeft: insetLeft }]} onLayout={(event) => onLayout?.(event.nativeEvent.layout.y, event.nativeEvent.layout.height)}>
      {currentStyle ? (
        // The soft tint under the current verse, with a 3 dp accent bar in the inset: a
        // bookmarked verse is tinted the same soft, so the bar tells them apart (plate B06).
        <Animated.View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[styles.current, { left: Math.max(0, insetLeft - CURRENT_BAR), backgroundColor: palette.soft, borderLeftColor: palette.accent }, currentStyle]}
        />
      ) : null}
      {selectionAnchor !== null ? (
        <View accessibilityLiveRegion="polite" style={[styles.selectionBanner, { borderColor: palette.accent }]}>
          <Text style={[styles.selectionText, { color: palette.accent }]}>
            Verse {selectionAnchor.chapter}:{selectionAnchor.verse} selected · tap the last verse
          </Text>
          <Pressable focusable={paneFocusable} collapsable={false} accessible={paneFocusable} accessibilityRole="button" style={styles.cancel} onPress={onCancelSelection}>
            <Text style={[styles.cancelText, { color: palette.accent }]}>Cancel</Text>
          </Pressable>
        </View>
      ) : null}

      {verses.map((verse) => {
        const id: VerseId = { book: verse.book, chapter: verse.chapter, verse: verse.verse };
        const refKey = verseKey(id);
        const hasNote = noted?.has(refKey) ?? false;
        const marked =
          remembered.some(
            (range) => range.chapter === verse.chapter && verse.verse >= range.verseStart && verse.verse <= range.verseEnd,
          ) ||
          (highlight !== undefined && verse.verse >= highlight.start && verse.verse <= highlight.end);
        // A passage is one chapter, so only the anchor's chapter can end it.
        const selecting = selectionAnchor !== null && !!onSelectEndpoint && verse.chapter === anchorChapter;
        const matches = terms
          .filter((term) => term.chapter === verse.chapter && term.verse === verse.verse)
          .sort((a, b) => a.start - b.start);
        const initial = opening && verse.verse === 1 && selectionAnchor === null ? openingInitial(verse.text, matches) : null;
        return (
          <Pressable
            key={verseKey(id)}
            focusable={paneFocusable}
            collapsable={false} accessible={paneFocusable}
            ref={(node) => {
              if (node) verseRefs.current.set(refKey, node);
              else verseRefs.current.delete(refKey);
            }}
            onLayout={(e) => onVerseLayout?.({ ...id, y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height })}
            accessibilityRole="button"
            accessibilityLabel={`Verse ${verse.verse}, ${verse.text}`}
            accessibilityHint={selecting ? 'Select as the end of the passage' : hasNote ? 'Has a study note. Opens it' : 'Open study context'}
            onPress={selecting ? () => onSelectEndpoint(id) : onOpenVerse && selectionAnchor === null ? () => onOpenVerse(id) : undefined}
            disabled={!selecting && (!onOpenVerse || selectionAnchor !== null)}
            style={[
              styles.verse,
              marked && { backgroundColor: palette.soft },
              sameVerse(selectionAnchor, id) && [styles.anchor, { borderBottomColor: palette.accent }],
            ]}
          >
            <View style={[styles.numberCol, { marginTop: numberTop }]}>
              <Text
                style={[styles.number, { color: palette.initial }]}
                // small-bugs S04 (issue 121): a number too wide for the gutter shrinks, never splits.
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                {verse.verse}
              </Text>
              {hasNote ? (
                <View
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  style={[
                    styles.noteMark,
                    { backgroundColor: palette.accent, width: noteMarkWidth(verse.verse, fontScale) },
                  ]}
                />
              ) : null}
            </View>
            {initial ? (
              <Text
                style={[
                  styles.initial,
                  {
                    color: palette.initial,
                    fontSize: Math.round(size.fontSize * 2.8),
                    lineHeight: Math.round(size.lineHeight * 1.95),
                  },
                ]}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                {initial.initial}
              </Text>
            ) : null}
            <Text style={[styles.words, size, { color: palette.ink }]}>
              {renderWords(verse, initial ? initial.initial.length : 0, matches)}
            </Text>
          </Pressable>
        );
      })}

      {attribution ? <Text style={[styles.attribution, { color: palette.muted }]}>{attribution}</Text> : null}
    </View>
  );
  }),
);

/** The current verse's accent bar (study-notes Standing decisions). */
const CURRENT_BAR = 3;
/** study-notes S04: the stitch under a noted verse's number. */
const NOTE_MARK_HEIGHT = 2.5;
const NOTE_MARK_GAP = 2;
/** JetBrains Mono digits are 0.6 em wide; clamp to the hanging-number gutter width. */
const noteMarkWidth = (n: number, fontScale: number) =>
  Math.min(NUM.width, Math.round(String(n).length * NUM.fontSize * 0.6 * fontScale));

const styles = StyleSheet.create({
  current: { position: 'absolute', right: tokens.reading.gutter, borderLeftWidth: CURRENT_BAR },
  // The rail is the reader's one left inset (Flow); the numerals hang in front
  // of the text column, and the gutter closes the right.
  zone: { paddingRight: tokens.reading.gutter, paddingVertical: tokens.space[6], gap: 14 },
  // Whole-verse tap target: a 44pt floor so short verses (e.g. "Jesus
  // wept.") still meet the minimum, without affecting the wrapped prose.
  verse: { minHeight: 44, flexDirection: 'row', alignItems: 'flex-start' },
  numberCol: { width: NUM.width, marginRight: NUM.gap },
  number: {
    width: NUM.width,
    fontFamily: tokens.font.mono,
    fontSize: NUM.fontSize,
    lineHeight: NUM.lineHeight,
    textAlign: 'right',
  },
  noteMark: {
    position: 'absolute',
    right: 0,
    bottom: -(NOTE_MARK_GAP + NOTE_MARK_HEIGHT),
    height: NOTE_MARK_HEIGHT,
  },
  initial: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    includeFontPadding: false,
    marginRight: tokens.space[1],
    marginTop: -2,
  },
  words: { flex: 1, fontFamily: tokens.font.scripture },
  anchor: { borderBottomWidth: 1 },
  selectionBanner: {
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 12,
    marginLeft: NUM.width + NUM.gap,
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectionText: { fontFamily: tokens.font.display, fontWeight: '700', flexShrink: 1 },
  cancel: { minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontFamily: tokens.font.display, fontWeight: '800' },
  attribution: {
    marginTop: 24,
    marginLeft: NUM.width + NUM.gap,
    fontFamily: tokens.font.mono,
    fontSize: 11,
    lineHeight: 16,
  },
});

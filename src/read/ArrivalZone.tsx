import { memo, useContext, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { bookName, chapterBookName } from '../text/canon';
import { useAppearance } from '../ui/Appearance';
import { Engraving } from '../ui/art/Engraving';
import { ActionButton, IconButton } from '../ui/controls';
import { OverviewLink } from '../ui/OverviewLink';
import { isSliding, SlideRun } from '../ui/PageSlide';
import { PaneFocus, usePaneFocusable } from '../ui/paneFocus';
import { LIGHT_NAMES, tokens, type LightPalette } from '../ui/tokens';
import { ChapterOpening } from './ChapterOpening';
import type { VerseId } from './readingPlace';

// The head of today's reading (interface-audit S11; mockup reading, lightWindow).
// The edition's ChapterOpening: the date (the reading light), Aa and Settings,
// the book's title with its numeral, the translation, then the chapter's sky,
// which opens the light picker on a tap and previews the five lights on a
// horizontal drag: release commits, a vertical move cancels and scrolls. Under
// it, the actual portion, the day and sitting counts, and a quiet reminder
// link after a missed day.

interface ArrivalZoneProps {
  today: string; // 'YYYY-MM-DD'
  /** Quiet link to Settings → Reminder after a missed day; null otherwise. */
  returnLink: 'set' | 'change' | null;
  book: string;
  chapter: number;
  /** Today's sitting, chapter-qualified; empty before the text has loaded. */
  verses: readonly VerseId[];
  sittingIndex: number;
  sittingsTotal: number;
  daysInBook: number;
  /** The translation's short form ("WEB") and full name, for the selector. */
  translation: string;
  translationName: string;
  /** Quiet single-line notice shown when a licensed translation falls back to WEB. */
  fallbackNotice?: string | null;
  onChapters: () => void;
  onSettings: () => void;
  settingsAttention?: boolean;
  onTranslation: () => void;
  onReminder: () => void;
  /** Where the heading ends, in the zone's parent (the scroll content). */
  onHeadingLayout?: (bottom: number) => void;
}

function formatDay(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

/** "Psalm 23", never "Psalms 23". */
export function runningTitle(book: string): string {
  return chapterBookName(book);
}

/** The verses actually in today's portion, across a merge if there is one. */
export function portionLabel(verses: readonly VerseId[]): string | null {
  if (verses.length === 0) return null;
  const first = verses[0];
  const last = verses[verses.length - 1];
  if (first.chapter !== last.chapter) return `${first.chapter}:${first.verse} – ${last.chapter}:${last.verse}`;
  return first.verse === last.verse ? `verse ${first.verse}` : `verses ${first.verse}–${last.verse}`;
}

export const ArrivalZone = memo(
  function ArrivalZone({
  today,
  returnLink,
  book,
  chapter,
  verses,
  sittingIndex,
  sittingsTotal,
  daysInBook,
  translation,
  translationName,
  fallbackNotice = null,
  onChapters,
  onSettings,
  settingsAttention = false,
  onTranslation,
  onReminder,
  onHeadingLayout,
}: ArrivalZoneProps) {
  const appearance = useAppearance();
  const { resolved, artwork, palette, openPicker } = appearance;
  const reference = useMemo(() => ({ book, chapter }), [book, chapter]);
  // A book's first sitting opens like a book: BibleProject's overview before you begin.
  const firstSitting = chapter === 1 && sittingIndex === 0;
  const subline = [
    portionLabel(verses),
    sittingsTotal > 1 ? `sitting ${sittingIndex + 1} of ${sittingsTotal}` : null,
    `day ${daysInBook} in ${bookName(book)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const zoneY = useRef(0);
  const headingH = useRef(0);
  const report = () => onHeadingLayout?.(zoneY.current + headingH.current);

  return (
    <View
      style={styles.zone}
      onLayout={(e) => {
        zoneY.current = e.nativeEvent.layout.y;
        report();
      }}
    >
      <View
        onLayout={(e) => {
          if (!artwork) {
            headingH.current = e.nativeEvent.layout.height;
            report();
          }
        }}
      >
        <ChapterOpening
          title={runningTitle(book)}
          numeral={chapter}
          translation={translation}
          translationName={translationName}
          dateLabel={formatDay(today)}
          light={resolved}
          onLight={openPicker}
          onTextSize={openPicker}
          onSettings={onSettings}
          settingsAttention={settingsAttention}
          onChapters={onChapters}
          onTranslation={onTranslation}
        >
          {artwork ? (
            <View
              onLayout={(e) => {
                headingH.current = e.nativeEvent.layout.y;
                report();
              }}
            >
              <Sky reference={reference} />
            </View>
          ) : null}
        </ChapterOpening>
      </View>
      {firstSitting && <OverviewLink book={book} lead="Before you begin:" />}
      {subline !== '' && <Text style={[styles.subline, { color: palette.muted }]}>{subline}</Text>}
      {fallbackNotice !== null && (
        <Text
          style={[styles.fallbackNotice, { color: palette.muted }]}
          numberOfLines={1}
          accessibilityLiveRegion="polite"
        >
          {fallbackNotice}
        </Text>
      )}
      {returnLink !== null && (
        <ActionButton
          label={returnLink === 'set' ? 'Set a reminder' : 'Change reminder'}
          variant="link"
          onPress={onReminder}
          style={styles.returnLink}
        />
      )}
    </View>
  );
  },
);

/**
 * The chapter's engraving as the reading-light control. A tap opens the
 * picker. A horizontal drag previews the light under the finger, from Auto at
 * the left to Night at the right, and release keeps it; a vertical move fails
 * the drag before it starts, so the page scrolls and nothing changes.
 */
function Sky({ reference }: { reference: { book: string; chapter: number } }) {
  const { resolved, light, setLight, previewLight, openPicker } = useAppearance();
  const width = useSharedValue(1);
  const index = useSharedValue(-1);
  const latest = useRef({ setLight, previewLight });
  latest.current = { setLight, previewLight };
  const count = LIGHT_NAMES.length;
  const sliding = useContext(SlideRun);
  const gesture = useMemo(() => {
    const show = (i: number) => latest.current.previewLight(i < 0 ? null : LIGHT_NAMES[i]);
    const keep = (i: number) => {
      if (i >= 0) latest.current.setLight(LIGHT_NAMES[i]);
      latest.current.previewLight(null);
    };
    return Gesture.Pan()
      .activeOffsetX([-12, 12])
      .failOffsetY([-10, 10])
      // Read sliding in under a still finger is no drag: it must never change the light (page-transitions S01).
      .onTouchesDown((_e, manager) => {
        if (isSliding(sliding)) manager.fail();
      })
      .onUpdate((e) => {
        const i = Math.min(count - 1, Math.max(0, Math.floor((e.x / width.value) * count)));
        if (i !== index.value) {
          index.value = i; // only a change of light crosses to JS, never every frame
          runOnJS(show)(i);
        }
      })
      .onEnd((_e, success) => {
        if (success) runOnJS(keep)(index.value);
      })
      .onFinalize(() => {
        index.value = -1;
        runOnJS(show)(-1);
      });
  }, [count, index, width, sliding]);

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={styles.skyBleed}
        onLayout={(e) => {
          width.value = Math.max(1, e.nativeEvent.layout.width);
        }}
      >
        <IconButton
          accessibilityLabel="Change reading light"
          accessibilityHint={`Now ${light === 'auto' ? `Auto (${resolved})` : light}. Or drag across the sky`}
          onPress={openPicker}
          style={styles.sky}
        >
          <Engraving reference={reference} light={resolved} animate />
        </IconButton>
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * The compact running title (mockup syncPlace's `.running`): it shows only
 * once the heading has left the viewport, decided on the UI thread from the
 * scroll. study-notes S03: it carries Aa (plate C02), touchable and in the
 * accessibility tree only while shown; JS hears only the change of shown.
 */
export function RunningTitle({
  scrollY,
  headingBottom,
  top,
  label,
  palette,
  onOptions,
}: {
  scrollY: SharedValue<number>;
  headingBottom: SharedValue<number>;
  /** The top safe-area inset: the title sits just under it. */
  top: number;
  label: string;
  palette: LightPalette;
  /** Aa on the strip: opens Reading options. */
  onOptions: () => void;
}) {
  const shown = useAnimatedStyle(() => ({
    opacity: headingBottom.value > 0 && scrollY.value > headingBottom.value ? 1 : 0,
  }));
  const [live, setLive] = useState(false);
  useAnimatedReaction(
    () => headingBottom.value > 0 && scrollY.value > headingBottom.value,
    (now, before) => {
      if (now !== before) runOnJS(setLive)(now);
    },
  );
  const outer = usePaneFocusable();
  return (
    <Animated.View
      style={[styles.running, { top, backgroundColor: palette.paper, borderBottomColor: palette.rule }, shown]}
      pointerEvents={live ? 'box-none' : 'none'}
      importantForAccessibility={live ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!live}
    >
      {/* The title is for the eye: the heading already says it. */}
      <Text
        style={[styles.runningText, { color: palette.ink }]}
        numberOfLines={1}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {label}
      </Text>
      <PaneFocus.Provider value={outer && live}>
        <IconButton accessibilityLabel="Reading options" onPress={onOptions} style={styles.runningAa}>
          <Text style={[styles.runningAaText, { color: palette.ink }]} accessibilityElementsHidden importantForAccessibility="no">
            Aa
          </Text>
        </IconButton>
      </PaneFocus.Provider>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Symmetric reading gutters across the top header and sky.
  zone: {
    paddingHorizontal: tokens.reading.gutter,
    paddingTop: tokens.space[4],
    paddingBottom: tokens.space[4],
  },
  // Full bleed: through both reading gutters to both edges.
  skyBleed: {
    marginHorizontal: -tokens.reading.gutter,
    marginBottom: tokens.space[4],
  },
  sky: { alignSelf: 'stretch', borderRadius: 0, padding: 0 },
  subline: {
    fontFamily: tokens.font.mono,
    fontSize: 13,
    lineHeight: 18,
  },
  fallbackNotice: {
    fontFamily: tokens.font.display,
    fontSize: 12,
    lineHeight: 16,
    marginTop: tokens.space[1],
  },
  returnLink: {
    alignSelf: 'flex-start',
    paddingHorizontal: 0,
    marginTop: tokens.space[1],
  },
  running: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    paddingHorizontal: tokens.reading.gutter,
    paddingVertical: tokens.space[2],
    borderBottomWidth: StyleSheet.hairlineWidth,
    zIndex: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
  },
  // The 44 dp target overhangs the strip's padding, so the strip keeps its height (plate C02).
  runningAa: { marginVertical: -10, marginRight: -tokens.space[2] },
  runningAaText: {
    fontFamily: tokens.font.scripture,
    fontStyle: 'italic',
    fontSize: 24,
    lineHeight: 28,
  },
  runningText: {
    flex: 1,
    fontFamily: tokens.font.scripture,
    fontStyle: 'italic',
    fontSize: 17,
    lineHeight: 24,
  },
});

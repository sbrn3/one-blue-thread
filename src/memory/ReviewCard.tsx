import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import type { ReviewRating } from './scheduler';
import { REVIEW_RATINGS } from './scheduler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RecallMark } from '../ui/art/Binding';
import { ActionButton, IconButton } from '../ui/controls';
import { LineIcon } from '../ui/LineIcon';
import { useMotion } from '../ui/motion';
import { Page } from '../ui/Page';
import { tokens } from '../ui/tokens';

// One memory review card (docs/plans/interface-audit S04): the prompt on the
// indigo ground under the gold rosette, with the reveal or the four ratings
// pinned below. Everything is controlled by the caller: which face shows,
// what is pending, and any error.
//
// Two guarantees are built into the types and the tree, not left to callers:
// - The front cannot carry the answer. A blank holds no text, and the front
//   face has no answer field, so neither the screen nor its accessibility
//   text can show it.
// - Reveal and grading are distinct press identities. The reveal button and
//   each grade button have their own keys, and every action fires on release
//   only, so the release that reveals the answer cannot land as a grade.
// - interface-audit S09: Show answer also reveals when dragged right by 28% of
//   its width; a vertical scroll or a shorter drag cancels and reveals
//   nothing. A face takes one action: a repeated key or a second tap before
//   the caller answers is dropped, so one face can never submit twice.

/**
 * One piece of a prompt: words, a blank, or a stub. A blank holds no text at
 * all; a stub holds only the first letter the hint shows on screen.
 */
export type PromptPart = { readonly text: string } | { readonly blank: true } | { readonly stub: string };

/** One piece of an answer; `filled` marks a word that was blank on the front. */
export interface AnswerPart {
  readonly text: string;
  readonly filled?: boolean;
}

export type ReviewFace =
  | { side: 'front'; prompt: readonly PromptPart[] }
  | { side: 'back'; answer: readonly AnswerPart[]; waits: Readonly<Record<ReviewRating, string>> };

export interface ReviewCounts {
  new: number;
  learning: number;
  review: number;
  /** The queue the shown card comes from, underlined. */
  active?: 'new' | 'learning' | 'review';
}

export interface ReviewCardProps {
  /** The reference, such as "Psalm 119:105". */
  reference: string;
  face: ReviewFace;
  /** The translation's credit line, such as "World English Bible". */
  credit: string;
  onReveal: () => void;
  onGrade: (rating: ReviewRating) => void;
  /** Shown on the back face instead of the disabled grade strip when loading intervals failed. */
  onRetryPreview?: () => void;
  /** A grade or the next card is on its way: actions are disabled and say so. */
  pending?: boolean;
  /** Written out above the actions; the card keeps its face so the reader can retry. */
  error?: string | null;
  counts?: ReviewCounts;
  /** Usually a ReviewHeader with an Exit target. */
  header?: ReactNode;
}

interface ReviewHeaderProps {
  /** Set in small spaced capitals ("MEMORY REVIEW"); the accessible name keeps the words as written. */
  title: string;
  onClose: () => void;
  closeLabel: string;
  /** Trailing actions (undo, more), each its own 44 pt control. */
  right?: ReactNode;
}

/**
 * The review's top bar as the edition draws it (edition-fidelity F5): a close
 * cross, then the title in small letter-spaced capitals ranged left, and the
 * card's own actions at the right.
 */
export function ReviewHeader({ title, onClose, closeLabel, right }: ReviewHeaderProps) {
  return (
    <View style={styles.header}>
      <IconButton accessibilityLabel={closeLabel} onPress={onClose}>
        <LineIcon name="close" color={tokens.color.reversed} size={23} />
      </IconButton>
      <Text style={styles.headerTitle} accessibilityRole="header" accessibilityLabel={title}>
        {title.toUpperCase()}
      </Text>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </View>
  );
}

/** "Psalm 119:105" → ["Psalm", "119:105"]: the edition sets the book in italic and the numbers upright. */
export function splitReference(reference: string): [string, string] {
  const m = /^(.*\S)\s+(\d[\d:.,\u2013-]*)$/.exec(reference.trim());
  return m ? [m[1], m[2]] : [reference, ''];
}

/** The mockup's divider between ratings (#fffaea75) and its peach Again (#ffbc90). */
const GRADE_DIVIDER = 'rgba(255, 250, 234, 0.46)';
const GRADE_AGAIN = '#FFBC90';

const GRADE_LABEL: Record<ReviewRating, string> = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' };

/** Answers longer than this set smaller and ranged left, and the page scrolls. */
const LONG_ANSWER = 120;

/** What a screen reader says for the front: each blank is the word "blank", each stub its first letter. */
function promptLabel(prompt: readonly PromptPart[]): string {
  return prompt
    .map((part) => ('blank' in part ? ' blank ' : 'stub' in part ? ` blank, starts with ${part.stub} ` : part.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

function FrontText({ prompt, long }: { prompt: readonly PromptPart[]; long: boolean }) {
  return (
    <Text style={[styles.quote, long && styles.quoteLong]} accessibilityLabel={promptLabel(prompt)} accessibilityLiveRegion="polite">
      {prompt.map((part, i) =>
        'blank' in part ? (
          <Text key={i} style={styles.blank}>
            {BLANK}
          </Text>
        ) : 'stub' in part ? (
          <Text key={i} style={styles.blank}>
            {part.stub}
            {STUB_GAP}
          </Text>
        ) : (
          <Text key={i}>{part.text}</Text>
        ),
      )}
    </Text>
  );
}

const BLANK = '      ';
const STUB_GAP = '    ';

/** The share of its width a rightward drag must travel to reveal. */
export const REVEAL_SHARE = 0.28;

/**
 * Show answer, by tap or by a rightward drag past REVEAL_SHARE. A vertical
 * move fails the drag (the page scrolls instead) and a short drag springs
 * back: neither reveals, and once the drag has begun the touch is cancelled
 * for the button underneath, so it cannot land as a tap either.
 */
function RevealControl({ onReveal, pending }: { onReveal: () => void; pending: boolean }) {
  const { reduced } = useMotion();
  const width = useSharedValue(1);
  const travel = useSharedValue(0);
  const latest = useRef(onReveal);
  latest.current = onReveal;
  const fire = useCallback(() => latest.current(), []);
  const drag = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!pending)
        .activeOffsetX(12)
        .failOffsetY([-10, 10])
        .onUpdate((e) => {
          travel.value = Math.max(0, e.translationX) / width.value;
        })
        .onEnd((e) => {
          if (Math.max(0, e.translationX) / width.value >= REVEAL_SHARE) runOnJS(fire)();
        })
        .onFinalize(() => {
          travel.value = 0;
        }),
    [pending, fire, travel, width],
  );
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: reduced ? 0 : Math.min(1, travel.value / REVEAL_SHARE) * 13 }],
  }));
  return (
    <GestureDetector gesture={drag}>
      <Animated.View
        style={moved}
        onLayout={(e) => {
          width.value = Math.max(1, e.nativeEvent.layout.width);
        }}
      >
        <ActionButton
          key="reveal"
          label="Show answer"
          variant="reversed"
          arrow
          onPress={onReveal}
          disabled={pending}
          busy={pending}
          accessibilityHint="Or drag it to the right"
          style={styles.reveal}
        />
      </Animated.View>
    </GestureDetector>
  );
}

function BackText({ answer, long }: { answer: readonly AnswerPart[]; long: boolean }) {
  return (
    <Text style={[styles.quote, long && styles.quoteLong]} accessibilityLiveRegion="polite">
      {answer.map((part, i) => (
        <Text key={i} style={part.filled ? styles.filled : undefined}>
          {part.text}
        </Text>
      ))}
    </Text>
  );
}

function Counts({ counts }: { counts: ReviewCounts }) {
  const items = [
    ['new', counts.new, 'New'],
    ['learning', counts.learning, 'Learning'],
    ['review', counts.review, 'Review'],
  ] as const;
  return (
    <View style={styles.counts} accessible accessibilityLabel={items.map(([, n, label]) => `${n} ${label}`).join(', ')}>
      {items.map(([key, n, label]) => (
        <Text key={key} style={[styles.count, counts.active === key && styles.countActive]}>
          <Text style={styles.countNumber}>{n}</Text> {label}
        </Text>
      ))}
    </View>
  );
}

function GradeButton({
  rating,
  wait,
  pending,
  onGrade,
  twoRows,
  index,
}: {
  rating: ReviewRating;
  wait: string;
  pending: boolean;
  onGrade: (rating: ReviewRating) => void;
  twoRows: boolean;
  /** Its place in the strip: the last in each row has no divider after it. */
  index: number;
}) {
  const [focused, setFocused] = useState(false);
  const good = rating === 'good';
  const again = rating === 'again';
  const perRow = twoRows ? 2 : REVIEW_RATINGS.length;
  const endOfRow = index % perRow === perRow - 1;
  const topRow = twoRows && index < perRow;
  return (
    <Pressable
      onPress={() => onGrade(rating)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      disabled={pending}
      accessibilityRole="button"
      accessibilityLabel={`${GRADE_LABEL[rating]}, next in ${wait}`}
      accessibilityState={{ disabled: pending, busy: pending }}
      style={({ pressed }) => [
        styles.grade,
        twoRows ? styles.gradeTwoRows : styles.gradeOneRow,
        !endOfRow && styles.gradeDivided,
        topRow && styles.gradeTopRow,
        good && styles.gradeGood,
        pressed && !pending && styles.gradePressed,
        pending && styles.gradePending,
        focused && styles.focused,
      ]}
    >
      <Text style={[styles.gradeWait, again && styles.gradeTextAgain, good && styles.gradeTextGood]}>{wait}</Text>
      <Text style={[styles.gradeLabel, again && styles.gradeTextAgain, good && styles.gradeTextGood]}>{GRADE_LABEL[rating]}</Text>
    </Pressable>
  );
}

export function ReviewCard({
  reference,
  face,
  credit,
  onReveal,
  onGrade,
  onRetryPreview,
  pending = false,
  error = null,
  counts,
  header,
}: ReviewCardProps) {
  const { fontScale, width } = useWindowDimensions();
  // Four across until the text is large or the screen narrow, then two rows of two.
  const twoRows = fontScale >= 1.3 || width < 340;
  // One action per face: a repeated key or a second tap before the caller
  // answers is dropped. A pending action that ends without moving the face
  // (an error) opens the face again for a retry.
  const faceKey = `${reference}|${face.side}`;
  const acted = useRef<string | null>(null);
  useEffect(() => {
    if (!pending) acted.current = null;
  }, [faceKey, pending, error, face]);
  const once = useCallback(
    (act: () => void) => {
      if (pending || acted.current === faceKey) return;
      acted.current = faceKey;
      act();
    },
    [faceKey, pending],
  );
  const reveal = useCallback(() => once(onReveal), [once, onReveal]);
  const grade = useCallback((rating: ReviewRating) => once(() => onGrade(rating)), [once, onGrade]);

  // The next card is announced by its reference, once.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(reference);
  }, [reference]);

  const actions =
    face.side === 'front'
      ? [{ name: 'activate', label: 'Show answer' }]
      : REVIEW_RATINGS.map((rating) => ({ name: rating, label: `${GRADE_LABEL[rating]}, next in ${face.waits[rating]}` }));
  const onAction = (name: string) => {
    if (face.side === 'front') {
      if (name === 'activate') reveal();
      return;
    }
    const rating = REVIEW_RATINGS.find((r) => r === name);
    if (rating) grade(rating);
  };

  const insets = useSafeAreaInsets();
  // The band runs edge to edge of the page's column, through both gutters.
  const bandWidth = Math.min(width - insets.left - insets.right, tokens.reading.measure + tokens.reading.gutter * 2);
  const [book, numbers] = splitReference(reference);

  const length = face.side === 'front' ? promptLabel(face.prompt).length : face.answer.reduce((n, p) => n + p.text.length, 0);
  const long = length > LONG_ANSWER;

  const footer = (
    <View style={styles.footer}>
      {counts ? <Counts counts={counts} /> : null}
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {pending && face.side === 'back' && !onRetryPreview ? <ActivityIndicator size="small" color={tokens.color.reversed} /> : null}
      {face.side === 'front' ? (
        <RevealControl onReveal={reveal} pending={pending} />
      ) : onRetryPreview ? (
        <ActionButton label="Try again" variant="reversed" onPress={onRetryPreview} />
      ) : (
        <View style={styles.grades}>
          {REVIEW_RATINGS.map((rating, index) => (
            <GradeButton
              key={`grade-${rating}`}
              index={index}
              rating={rating}
              wait={face.waits[rating]}
              pending={pending}
              onGrade={grade}
              twoRows={twoRows}
            />
          ))}
        </View>
      )}
    </View>
  );

  return (
    <Page tone="review" header={header} footer={footer} contentStyle={styles.body}>
      <View style={[styles.band, { width: bandWidth }, long && styles.bandLong]}>
        <RecallMark width={long ? 108 : bandWidth} />
      </View>
      <View style={[styles.card, long && styles.cardLong]}>
        <Text
          style={styles.reference}
          accessibilityRole="header"
          accessibilityLabel={reference}
          accessibilityActions={pending ? [] : actions}
          onAccessibilityAction={(e) => onAction(e.nativeEvent.actionName)}
        >
          {numbers ? (
            <>
              <Text style={styles.referenceBook}>{book}</Text> {numbers}
            </>
          ) : (
            reference
          )}
        </Text>
        {face.side === 'front' ? <FrontText prompt={face.prompt} long={long} /> : <BackText answer={face.answer} long={long} />}
        <Text style={styles.credit}>{credit}</Text>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 55,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[1],
    paddingHorizontal: tokens.space[2],
  },
  headerTitle: {
    flex: 1,
    fontFamily: tokens.font.display,
    fontWeight: '500',
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: 1.3,
    color: tokens.color.reversed,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  body: { paddingTop: 1 },
  // The rosette band sits right under the header and bleeds through both
  // gutters to the page's edges (its width, the column's, is set inline).
  band: { marginHorizontal: -tokens.reading.gutter, alignItems: 'center' },
  bandLong: { height: 48, justifyContent: 'center', overflow: 'hidden' },
  // The words sit in the middle of what is left; a long answer starts at the top and scrolls.
  card: { flexGrow: 1, justifyContent: 'center', paddingTop: 15, paddingBottom: 21 },
  cardLong: { justifyContent: 'flex-start' },
  reference: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.6,
    color: tokens.color.foil,
    marginBottom: 22,
  },
  referenceBook: { fontFamily: tokens.font.scriptureDisplay, fontWeight: '400', fontStyle: 'italic' },
  quote: {
    fontFamily: tokens.font.scripture,
    fontSize: tokens.reading.recall.fontSize,
    lineHeight: tokens.reading.recall.lineHeight,
    letterSpacing: -0.6,
    color: tokens.color.reversed,
  },
  quoteLong: { fontSize: 24, lineHeight: 35, letterSpacing: -0.2 },
  blank: {
    color: tokens.color.foil,
    textDecorationLine: 'underline',
    textDecorationColor: tokens.color.foil,
  },
  filled: {
    color: tokens.color.foil,
    textDecorationLine: 'underline',
    textDecorationColor: tokens.color.foil,
  },
  credit: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    letterSpacing: 0.45,
    color: tokens.color.reviewMuted,
    marginTop: 19,
  },
  footer: {
    gap: tokens.space[3],
    paddingHorizontal: 22,
    paddingTop: 13,
    paddingBottom: tokens.space[6],
  },
  counts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 21, rowGap: tokens.space[1], marginBottom: 5 },
  count: { fontFamily: tokens.font.display, fontSize: 13, letterSpacing: -0.2, color: tokens.color.reviewMuted },
  countActive: {
    color: tokens.color.foil,
    textDecorationLine: 'underline',
    textDecorationColor: tokens.color.foil,
  },
  countNumber: { fontFamily: tokens.font.mono, fontWeight: '500', color: tokens.color.reversed },
  error: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 14,
    color: tokens.color.reversed,
    textAlign: 'center',
  },
  reveal: { minHeight: 63 },
  // edition-fidelity-complete S04, the mockup's `.blue .grades`: one strip
  // between two hairlines, the four ratings split by thin dividers, Again in
  // peach and Good on the cream.
  grades: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    borderRadius: 2,
  },
  grade: {
    minHeight: 62,
    paddingVertical: 7,
    paddingHorizontal: 2,
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeOneRow: { flexBasis: '25%', flexGrow: 1 },
  gradeTwoRows: { flexBasis: '50%', flexGrow: 1 },
  gradeDivided: { borderRightWidth: 1, borderRightColor: GRADE_DIVIDER },
  gradeTopRow: { borderBottomWidth: 1, borderBottomColor: GRADE_DIVIDER },
  gradeGood: { backgroundColor: tokens.color.reversed },
  gradePressed: { opacity: 0.8 },
  gradePending: { opacity: 0.4 },
  focused: {
    outlineWidth: 2,
    outlineStyle: 'solid',
    outlineColor: tokens.color.foil,
    outlineOffset: 2,
  },
  gradeWait: { fontFamily: tokens.font.mono, fontSize: 12, color: tokens.color.reviewMuted, textAlign: 'center' },
  gradeLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 15,
    color: tokens.color.reversed,
    textAlign: 'center',
  },
  gradeTextGood: { color: tokens.color.reviewInk },
  gradeTextAgain: { color: GRADE_AGAIN },
});

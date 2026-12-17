import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { ReviewRating } from '../memory/scheduler';
import { REVIEW_RATINGS } from '../memory/scheduler';
import { RecallMark } from '../ui/art/Binding';
import { ActionButton } from '../ui/controls';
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

/** One piece of a prompt: words, or a blank. A blank holds no text at all. */
export type PromptPart = { readonly text: string } | { readonly blank: true };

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
  /** A grade or the next card is on its way: actions are disabled and say so. */
  pending?: boolean;
  /** Written out above the actions; the card keeps its face so the reader can retry. */
  error?: string | null;
  counts?: ReviewCounts;
  /** Usually a review-tone PageHeader with an Exit target. */
  header?: ReactNode;
}

const GRADE_LABEL: Record<ReviewRating, string> = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' };

/** Answers longer than this set smaller and ranged left, and the page scrolls. */
const LONG_ANSWER = 120;

/** What a screen reader says for the front: each blank is the word "blank". */
function promptLabel(prompt: readonly PromptPart[]): string {
  return prompt
    .map((part) => ('blank' in part ? ' blank ' : part.text))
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
        ) : (
          <Text key={i}>{part.text}</Text>
        ),
      )}
    </Text>
  );
}

const BLANK = '      ';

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
}: {
  rating: ReviewRating;
  wait: string;
  pending: boolean;
  onGrade: (rating: ReviewRating) => void;
  twoRows: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const good = rating === 'good';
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
        good && styles.gradeGood,
        pressed && !pending && styles.gradePressed,
        pending && styles.gradePending,
        focused && styles.focused,
      ]}
    >
      <Text style={[styles.gradeWait, good && styles.gradeTextGood]}>{wait}</Text>
      <Text style={[styles.gradeLabel, good && styles.gradeTextGood]}>{GRADE_LABEL[rating]}</Text>
    </Pressable>
  );
}

export function ReviewCard({
  reference,
  face,
  credit,
  onReveal,
  onGrade,
  pending = false,
  error = null,
  counts,
  header,
}: ReviewCardProps) {
  const { fontScale, width } = useWindowDimensions();
  // Four across until the text is large or the screen narrow, then two rows of two.
  const twoRows = fontScale >= 1.3 || width < 340;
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
      {pending && face.side === 'back' ? <ActivityIndicator size="small" color={tokens.color.reversed} /> : null}
      {face.side === 'front' ? (
        <ActionButton
          key="reveal"
          label="Show answer"
          variant="reversed"
          onPress={onReveal}
          disabled={pending}
          busy={pending}
          style={styles.reveal}
        />
      ) : (
        <View style={styles.grades}>
          {REVIEW_RATINGS.map((rating) => (
            <GradeButton
              key={`grade-${rating}`}
              rating={rating}
              wait={face.waits[rating]}
              pending={pending}
              onGrade={onGrade}
              twoRows={twoRows}
            />
          ))}
        </View>
      )}
    </View>
  );

  return (
    <Page tone="review" header={header} footer={footer} contentStyle={[styles.body, long && styles.bodyLong]}>
      <RecallMark style={long ? styles.markLong : styles.mark} />
      <Text style={styles.reference} accessibilityRole="header">
        {reference}
      </Text>
      {face.side === 'front' ? <FrontText prompt={face.prompt} long={long} /> : <BackText answer={face.answer} long={long} />}
      <Text style={styles.credit}>{credit}</Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { justifyContent: 'center', paddingVertical: tokens.space[6] },
  bodyLong: { justifyContent: 'flex-start' },
  // The rosette bleeds through the gutter, as the reader's engraving does.
  mark: { width: 'auto', alignSelf: 'stretch', marginHorizontal: -tokens.reading.gutter, marginBottom: tokens.space[8] },
  markLong: { width: 140, alignSelf: 'center', marginBottom: tokens.space[4] },
  reference: {
    fontFamily: tokens.font.scriptureItalic,
    fontSize: 28,
    lineHeight: 34,
    color: tokens.color.foil,
    marginBottom: tokens.space[4],
  },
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
    fontWeight: '600',
    fontSize: 13,
    color: tokens.color.reviewMuted,
    marginTop: tokens.space[6],
  },
  footer: {
    gap: tokens.space[3],
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[2],
    paddingBottom: tokens.space[4],
  },
  counts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: tokens.space[4] },
  count: { fontFamily: tokens.font.display, fontSize: 13, color: tokens.color.reviewMuted },
  countActive: {
    color: tokens.color.foil,
    textDecorationLine: 'underline',
    textDecorationColor: tokens.color.foil,
  },
  countNumber: { fontWeight: '700', color: tokens.color.reversed },
  error: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 14,
    color: tokens.color.reversed,
    textAlign: 'center',
  },
  reveal: { minHeight: 64 },
  grades: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space[2], justifyContent: 'space-between' },
  grade: {
    minHeight: tokens.control.minTarget + tokens.space[4],
    paddingVertical: tokens.space[2],
    paddingHorizontal: tokens.space[1],
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.input,
    borderWidth: 1,
    borderColor: tokens.color.reviewMuted,
  },
  gradeOneRow: { flexBasis: '22%', flexGrow: 1 },
  gradeTwoRows: { flexBasis: '45%', flexGrow: 1 },
  gradeGood: { backgroundColor: tokens.color.reversed, borderColor: tokens.color.reversed },
  gradePressed: { opacity: 0.8 },
  gradePending: { opacity: 0.4 },
  focused: {
    outlineWidth: 2,
    outlineStyle: 'solid',
    outlineColor: tokens.color.foil,
    outlineOffset: 2,
  },
  gradeWait: { fontFamily: tokens.font.display, fontSize: 12, color: tokens.color.reviewMuted, textAlign: 'center' },
  gradeLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 15,
    color: tokens.color.reversed,
    textAlign: 'center',
  },
  gradeTextGood: { color: tokens.color.reviewInk },
});

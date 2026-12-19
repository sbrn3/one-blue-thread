import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { bookName } from '../text/canon';
import { useAppearance } from '../ui/Appearance';
import { ActionButton, ChoiceChip } from '../ui/controls';
import { tokens } from '../ui/tokens';
import type { ProbeGrade } from '../lab/probe';

interface ProbeZoneProps {
  book: string;
  chapter: number;
  verseStart: number;
  verseEnd: number;
  getSpanText: () => Promise<string>;
  onGrade: (grade: ProbeGrade) => void;
  /** Inside the "Before you read" list (S06): no outer padding or box; the row supplies them. */
  embedded?: boolean;
}

/**
 * §10/E9 — the next-day recall probe. Free recall on a few verses of
 * YESTERDAY's chapter (distinct from RecallZone's Leitner passages),
 * reveal, one of four self-grades. Consequence-free, same guarantee as
 * ordinary recall: grading never touches seal, streak, weave, or dose.
 */
export function ProbeZone({ book, chapter, verseStart, verseEnd, getSpanText, onGrade, embedded = false }: ProbeZoneProps) {
  const [revealed, setRevealed] = useState<string | null>(null);
  const [graded, setGraded] = useState(false);
  const { palette } = useAppearance(); // the reading light (S11b)

  const single = verseStart === verseEnd;
  const range = single ? `${verseStart}` : `${verseStart}–${verseEnd}`;

  const reveal = async () => {
    try {
      setRevealed(await getSpanText());
    } catch {
      // stay on the prompt; Reveal can be pressed again
    }
  };

  const grade = (g: ProbeGrade) => {
    onGrade(g);
    setGraded(true);
  };

  if (graded) {
    return (
      <View style={[styles.zone, embedded && styles.embedded]}>
        <Text style={[styles.done, { color: palette.muted }]}>Probe done for today.</Text>
      </View>
    );
  }

  return (
    <View style={[styles.zone, embedded && styles.embedded]}>
      <Text style={[styles.prompt, { color: palette.ink }]}>
        Yesterday you read {bookName(book)} {chapter}.{' '}
        {single ? `Do you remember verse ${verseStart}?` : `What do you remember of verses ${range}?`}
      </Text>
      <Text style={[styles.reference, { color: palette.muted }]}>
        {bookName(book)} {chapter}:{range}
      </Text>
      {revealed === null ? (
        <ActionButton label="Reveal" variant="secondary" onPress={() => void reveal()} style={styles.revealBtn} />
      ) : (
        <>
          <Text style={[styles.revealed, { color: palette.ink }]}>{revealed}</Text>
          <View style={styles.gradeRow}>
            <ChoiceChip label="Held it" onPress={() => grade('held')} />
            <ChoiceChip label="Partly" onPress={() => grade('partial')} />
            <ChoiceChip label="Lost it" onPress={() => grade('lost')} />
          </View>
        </>
      )}
      <ActionButton
        label="Skip"
        variant="link"
        onPress={() => grade('skipped')}
        accessibilityHint="Skip today's probe"
        style={styles.skipBtn}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  zone: {
    paddingHorizontal: 32,
    paddingVertical: 24,
    gap: 16,
  },
  embedded: {
    paddingHorizontal: 0,
    paddingVertical: 4,
  },
  prompt: {
    fontFamily: tokens.font.display,
    fontSize: 15,
  },
  reference: {
    fontFamily: tokens.font.mono,
    fontSize: 13,
    letterSpacing: 0.5,
  },
  revealBtn: {
    alignSelf: 'flex-start',
  },
  revealed: {
    fontFamily: tokens.font.scripture,
    fontStyle: 'italic',
    fontSize: 17,
    lineHeight: 26,
  },
  gradeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skipBtn: {
    alignSelf: 'flex-start',
  },
  done: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
  },
});

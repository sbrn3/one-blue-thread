import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import { setSittingLength } from '../state/session';
import { parseSittingLength, SITTING_LENGTH_LABELS, type SittingLength } from '../text/sittings';
import { ChoiceChip } from '../ui/controls';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

const readerTone = byPalette((p) => ({ hint: { color: p.muted } }));

const ORDER: SittingLength[] = ['short', 'standard', 'long', 'whole'];

interface SittingLengthSectionProps {
  db: SqlDb;
  /** After a choice: the reading reloads, re-splitting the unread rest of today's chapter. */
  onChanged: () => void;
}

/** Settings → Reading → Sitting length (match-the-mockup S01). */
export function SittingLengthSection({ db, onChanged }: SittingLengthSectionProps) {
  const t = readerTone(useReaderPalette());
  const [length, setLength] = useState<SittingLength>(() => parseSittingLength(meta.get(db, 'sitting_length')));

  const choose = (next: SittingLength) => {
    if (next === length) return;
    setSittingLength(db, next);
    setLength(next);
    onChanged();
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.hint, t?.hint]}>
        Long chapters split into sittings of about this many verses. Short chapters are read whole. A change applies to
        the rest of today&apos;s chapter.
      </Text>
      <View style={styles.chips}>
        {ORDER.map((v) => (
          <ChoiceChip
            key={v}
            label={SITTING_LENGTH_LABELS[v].title}
            accessibilityHint={SITTING_LENGTH_LABELS[v].detail}
            selected={v === length}
            onPress={() => choose(v)}
          />
        ))}
      </View>
      <Text style={[styles.hint, t?.hint]}>{SITTING_LENGTH_LABELS[length].detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space[2] },
  hint: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    lineHeight: 18,
    color: tokens.color.ink60,
  },
});

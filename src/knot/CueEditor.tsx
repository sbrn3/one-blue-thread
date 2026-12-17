import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { Cue } from '../cue';
import { ActionButton } from '../ui/controls';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

interface CueEditorProps {
  cue: Cue | null;
  onSave: (cue: Cue) => void;
}

const DEFAULT_CUE: Cue = {
  anchor: 'my morning coffee',
  place: 'the armchair by the window',
  nudgeHour: 21,
  validated: false,
};

function formatHour(h: number | null): string {
  if (h === null) return 'no reminder';
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${period}`;
}

/**
 * §04 — the most important screen in the app. Rendered as a
 * fill-in-the-blank sentence, not a settings form. Anchor (event) +
 * place (context) + nudge hour (safety net) — Gollwitzer's if-then
 * format, literally. The standing warning is load-bearing: changing
 * the cue often weakens it, since sameness is the active ingredient.
 */
// On the reader (the lapse row, S11b) it takes the reading light; in Settings it keeps its fixed colours.
const readerTone = byPalette((p) => ({
  warning: { color: p.muted },
  sentence: { color: p.ink },
  blank: { color: p.accent },
  input: { color: p.accent, borderBottomColor: p.accent },
}));

export function CueEditor({ cue, onSave }: CueEditorProps) {
  const t = readerTone(useReaderPalette());
  const current = cue ?? DEFAULT_CUE;
  const [editing, setEditing] = useState<'anchor' | 'place' | null>(null);
  const [draft, setDraft] = useState('');
  // onBlur and onSubmitEditing both fire for one confirmation; without this the
  // second call re-saves from the same stale closure (a duplicate cue row and a
  // duplicate cue_changed event).
  const committing = useRef(false);

  const startEdit = (field: 'anchor' | 'place') => {
    setDraft(current[field]);
    committing.current = false;
    setEditing(field);
  };

  const commitEdit = () => {
    if (committing.current) return;
    committing.current = true;
    if (editing) {
      const value = draft.trim() || current[editing];
      // Editing the anchor via the knot doesn't re-run the 3-question
      // validation (that lives in onboarding) — so a changed anchor's
      // validated flag reverts to false rather than carrying forward
      // a verdict about text that no longer exists.
      const validated = editing === 'anchor' && value !== current.anchor ? false : current.validated;
      onSave({ ...current, [editing]: value, validated });
    }
    setEditing(null);
  };

  const adjustHour = (delta: number) => {
    const base = current.nudgeHour ?? 21;
    onSave({ ...current, nudgeHour: (base + delta + 24) % 24 });
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.warning, t?.warning]}>
        Changing your cue often weakens it — sameness is what builds the habit.
      </Text>

      <Text style={[styles.sentence, t?.sentence]}>
        After{' '}
        {editing === 'anchor' ? (
          <TextInput
            style={[styles.input, t?.input]}
            value={draft}
            onChangeText={setDraft}
            onBlur={commitEdit}
            onSubmitEditing={commitEdit}
            autoFocus
          />
        ) : (
          <Text style={[styles.blank, t?.blank]} onPress={() => startEdit('anchor')}>
            {current.anchor}
          </Text>
        )}
        {',\n'}I read in{' '}
        {editing === 'place' ? (
          <TextInput
            style={[styles.input, t?.input]}
            value={draft}
            onChangeText={setDraft}
            onBlur={commitEdit}
            onSubmitEditing={commitEdit}
            autoFocus
          />
        ) : (
          <Text style={[styles.blank, t?.blank]} onPress={() => startEdit('place')}>
            {current.place}
          </Text>
        )}
        {".\n"}If I haven't by <Text style={[styles.blank, t?.blank]}>{formatHour(current.nudgeHour)}</Text>, remind me.
      </Text>

      <View style={styles.stepper}>
        <ActionButton
          label="− 1h"
          variant="secondary"
          onPress={() => adjustHour(-1)}
          accessibilityHint="Moves the reminder time an hour earlier"
        />
        <ActionButton
          label="+ 1h"
          variant="secondary"
          onPress={() => adjustHour(1)}
          accessibilityHint="Moves the reminder time an hour later"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  warning: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    lineHeight: 16,
    color: tokens.color.ink40,
  },
  sentence: {
    fontFamily: tokens.font.scripture,
    fontSize: 19,
    lineHeight: 30,
    color: tokens.color.ink,
  },
  blank: {
    color: tokens.color.thread,
    textDecorationLine: 'underline',
  },
  input: {
    fontFamily: tokens.font.scripture,
    fontSize: 19,
    color: tokens.color.thread,
    borderBottomWidth: 1,
    borderBottomColor: tokens.color.thread,
    minWidth: 120,
    padding: 0,
  },
  stepper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
});

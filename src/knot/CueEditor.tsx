import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Cue } from '../cue';
import { AnchorValidation } from '../onboarding/AnchorValidation';
import { ActionButton, ChoiceChip, LabelledField } from '../ui/controls';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

interface CueEditorProps {
  cue: Cue | null;
  /** `firstSet` only when there was no cue before, so the first one is not logged as a change. */
  onSave: (cue: Cue, opts?: { firstSet?: boolean }) => void;
  /** The reader has just chosen a reminder. Only then may the host ask the OS for permission. */
  onReminderOn?: () => void;
  /** An unsaved draft: Settings asks before Back or Close would lose it. */
  onDirty?: (dirty: boolean) => void;
}

/** Where the reminder starts once the reader turns it on. */
const FIRST_REMINDER_HOUR = 21;

function formatHour(h: number | null): string {
  if (h === null) return 'no reminder';
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${period}`;
}

interface Draft {
  anchor: string;
  place: string;
  nudgeHour: number | null;
  /** null until the optional check is answered, or when the anchor is unchanged. */
  validated: boolean | null;
}

/**
 * §04 — the most important screen in the app. Rendered as a
 * fill-in-the-blank sentence, not a settings form. Anchor (event) +
 * place (context) + nudge hour (safety net) — Gollwitzer's if-then
 * format, literally. The standing warning is load-bearing: changing
 * the cue often weakens it, since sameness is the active ingredient.
 *
 * interface-audit S15: a missing cue starts empty, with examples as
 * placeholders, never sample answers. Both blanks must be filled before an
 * explicit Save, the anchor check is offered but optional, and the reminder is
 * off until the reader turns it on. Cancel keeps nothing.
 */
// On the reader (the lapse row, S11b) it takes the reading light; in Settings it keeps its fixed colours.
const readerTone = byPalette((p) => ({
  warning: { color: p.muted },
  sentence: { color: p.ink },
  blank: { color: p.accent },
}));

export function CueEditor({ cue, onSave, onReminderOn, onDirty }: CueEditorProps) {
  const t = readerTone(useReaderPalette());
  const [draft, setDraft] = useState<Draft | null>(() =>
    cue ? null : { anchor: '', place: '', nudgeHour: null, validated: null },
  );
  const [checking, setChecking] = useState(false);
  const [tried, setTried] = useState(false);

  const dirty =
    draft !== null &&
    (cue
      ? draft.anchor !== cue.anchor || draft.place !== cue.place || draft.nudgeHour !== cue.nudgeHour
      : draft.anchor.trim() !== '' || draft.place.trim() !== '' || draft.nudgeHour !== null);
  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty, onDirty]);
  useEffect(() => () => onDirty?.(false), [onDirty]);

  const startEdit = () => {
    if (!cue) return;
    setDraft({ anchor: cue.anchor, place: cue.place, nudgeHour: cue.nudgeHour, validated: null });
    setTried(false);
    setChecking(false);
  };

  const cancel = () => {
    setDraft(cue ? null : { anchor: '', place: '', nudgeHour: null, validated: null });
    setTried(false);
    setChecking(false);
  };

  const anchorError = draft && !draft.anchor.trim() ? 'Say what your reading follows.' : undefined;
  const placeError = draft && !draft.place.trim() ? 'Say where you read.' : undefined;

  const save = () => {
    if (!draft) return;
    setTried(true);
    if (anchorError || placeError) return;
    const anchor = draft.anchor.trim();
    // An unchecked new anchor is stored unvalidated, never carrying a verdict about other words.
    const validated = draft.validated ?? (cue !== null && anchor === cue.anchor ? cue.validated : false);
    const next: Cue = { anchor, place: draft.place.trim(), nudgeHour: draft.nudgeHour, validated };
    if (cue) onSave(next);
    else onSave(next, { firstSet: true });
    if (next.nudgeHour !== null && (cue?.nudgeHour ?? null) === null) onReminderOn?.();
    setDraft(null);
    setChecking(false);
  };

  // A saved cue's reminder hour moves on the reader's own tap, as before.
  const adjustHour = (delta: number) => {
    if (!cue) return;
    const base = cue.nudgeHour ?? FIRST_REMINDER_HOUR;
    onSave({ ...cue, nudgeHour: (base + delta + 24) % 24 });
  };
  const setReminder = (on: boolean) => {
    if (!cue) return;
    onSave({ ...cue, nudgeHour: on ? FIRST_REMINDER_HOUR : null });
    if (on && cue.nudgeHour === null) onReminderOn?.();
  };

  if (cue && draft === null) {
    return (
      <View style={styles.wrap}>
        <Text style={[styles.warning, t?.warning]}>
          Changing your cue often weakens it — sameness is what builds the habit.
        </Text>
        <Text style={[styles.sentence, t?.sentence]}>
          After <Text style={[styles.blank, t?.blank]}>{cue.anchor}</Text>
          {',\n'}I read in <Text style={[styles.blank, t?.blank]}>{cue.place}</Text>
          {cue.nudgeHour === null ? '.' : (
            <>
              {".\n"}If I haven&apos;t by <Text style={[styles.blank, t?.blank]}>{formatHour(cue.nudgeHour)}</Text>, remind me.
            </>
          )}
        </Text>
        <ActionButton label="Change routine" variant="secondary" onPress={startEdit} style={styles.start} />
        {cue.nudgeHour === null ? (
          <ActionButton label="Add a reminder" variant="secondary" onPress={() => setReminder(true)} style={styles.start} />
        ) : (
          <View style={styles.stepper}>
            <ActionButton label="− 1h" variant="secondary" onPress={() => adjustHour(-1)} accessibilityHint="Moves the reminder time an hour earlier" />
            <ActionButton label="+ 1h" variant="secondary" onPress={() => adjustHour(1)} accessibilityHint="Moves the reminder time an hour later" />
            <ActionButton label="No reminder" variant="quiet" onPress={() => setReminder(false)} />
          </View>
        )}
      </View>
    );
  }

  if (!draft) return null;
  return (
    <View style={styles.wrap}>
      {cue ? (
        <Text style={[styles.warning, t?.warning]}>
          Changing your cue often weakens it — sameness is what builds the habit.
        </Text>
      ) : (
        <Text style={[styles.warning, t?.warning]}>Tie your reading to something that already happens every day.</Text>
      )}
      <LabelledField
        label="After"
        value={draft.anchor}
        onChangeText={(anchor) => {
          setDraft((d) => (d ? { ...d, anchor, validated: null } : d));
          setChecking(false);
        }}
        placeholder="e.g. I pour the first coffee"
        error={tried ? anchorError : undefined}
      />
      <LabelledField
        label="I read in"
        value={draft.place}
        onChangeText={(place) => setDraft((d) => (d ? { ...d, place } : d))}
        placeholder="e.g. the chair by the window"
        error={tried ? placeError : undefined}
      />
      {draft.anchor.trim() !== '' && draft.anchor.trim() !== cue?.anchor ? (
        checking ? (
          <AnchorValidation key={draft.anchor} onResult={(ok) => setDraft((d) => (d ? { ...d, validated: ok } : d))} />
        ) : (
          <ActionButton label="Check this happens every day (optional)" variant="quiet" onPress={() => setChecking(true)} style={styles.start} />
        )
      ) : null}
      <View style={styles.chips}>
        <ChoiceChip
          label={draft.nudgeHour === null ? 'No reminder' : `Remind me at ${formatHour(draft.nudgeHour)}`}
          selected={draft.nudgeHour !== null}
          onPress={() => setDraft((d) => (d ? { ...d, nudgeHour: d.nudgeHour === null ? FIRST_REMINDER_HOUR : null } : d))}
          accessibilityHint="Turns a reminder on or off. The phone asks for permission only after you save it on."
        />
        {draft.nudgeHour !== null ? (
          <>
            <ActionButton label="− 1h" variant="secondary" onPress={() => setDraft((d) => (d && d.nudgeHour !== null ? { ...d, nudgeHour: (d.nudgeHour + 23) % 24 } : d))} />
            <ActionButton label="+ 1h" variant="secondary" onPress={() => setDraft((d) => (d && d.nudgeHour !== null ? { ...d, nudgeHour: (d.nudgeHour + 1) % 24 } : d))} />
          </>
        ) : null}
      </View>
      <View style={styles.stepper}>
        <ActionButton label="Cancel" variant="secondary" onPress={cancel} />
        <ActionButton label={cue ? 'Save routine' : 'Save'} onPress={save} />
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
  start: { alignSelf: 'flex-start' },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  stepper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
});

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Notifier } from '../notify/notifier';
import { DEFAULT_REMINDER_HOUR, formatReminderHour, type ReminderService } from '../reminder';
import { ActionButton } from '../ui/controls';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { SwitchRow } from '../ui/SwitchRow';
import { tokens } from '../ui/tokens';

interface ReminderSectionProps {
  reminder: ReminderService;
  notifier: Notifier;
}

const readerTone = byPalette((p) => ({
  sentence: { color: p.ink },
  hour: { color: p.accent },
  hint: { color: p.muted },
  error: { color: p.mark },
}));

/** Settings → Reading → Reminder (match-the-mockup S03). */
export function ReminderSection({ reminder, notifier }: ReminderSectionProps) {
  const t = readerTone(useReaderPalette());
  const [hour, setHour] = useState<number | null>(() => reminder.hour());
  const [paused, setPaused] = useState<boolean>(() => reminder.paused());
  // memory-reminders S01: the short-wait notification's own switch.
  const [cards, setCards] = useState<boolean>(() => reminder.cards());
  const [denied, setDenied] = useState(false);
  const mounted = useRef(true);
  const toggleSeq = useRef(0);
  const cardsSeq = useRef(0);

  useEffect(() => {
    mounted.current = true;
    const unsub = reminder.subscribe((state) => {
      setHour(state.hour);
      setPaused(state.paused);
      setCards(state.cards);
    });
    if (reminder.hour() !== null || reminder.cards()) {
      // memory-reminders D24/D25: Android 13+ reports denied before it has ever asked;
      // once the app has asked, anything but a grant is "off" (remindersOff).
      void notifier.remindersOff().then((off) => {
        if (mounted.current && off) setDenied(true);
      });
    }
    return () => {
      mounted.current = false;
      unsub();
    };
  }, [reminder, notifier]);

  const toggle = async (next: boolean) => {
    const seq = ++toggleSeq.current;
    if (!next) {
      if (!reminder.cards()) setDenied(false);
      reminder.setHour(null);
      return;
    }
    const status = await notifier.permission();
    if (toggleSeq.current !== seq) return;
    reminder.setHour(reminder.hour() ?? DEFAULT_REMINDER_HOUR);
    if (mounted.current) setDenied(status === 'denied');
  };

  // Turning it on asks permission exactly as the daily switch does.
  const toggleCards = async (next: boolean) => {
    const seq = ++cardsSeq.current;
    if (!next) {
      if (reminder.hour() === null) setDenied(false);
      reminder.setCards(false);
      return;
    }
    const status = await notifier.permission();
    if (cardsSeq.current !== seq) return;
    reminder.setCards(true);
    if (mounted.current) setDenied(status === 'denied');
  };

  const adjustHour = (delta: number) => {
    if (hour === null) return;
    reminder.setHour((hour + delta + 24) % 24);
  };

  return (
    <View style={styles.wrap}>
      <SwitchRow label="Daily reminder" value={hour !== null} onToggle={(next) => void toggle(next)} />

      {denied && (
        <Text style={[styles.error, t?.error]} accessibilityLiveRegion="polite">
          Reminders are off in your phone&apos;s settings.
        </Text>
      )}

      {hour !== null && (
        <>
          {/* memory-reminders S04: the daily reminder covers ready cards too. */}
          <Text style={[styles.sentence, t?.sentence]}>
            At <Text style={[styles.hour, t?.hour]}>{formatReminderHour(hour)}</Text>, remind me if I haven&apos;t read or cards are ready.
          </Text>
          <View style={styles.controls}>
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
        </>
      )}

      <SwitchRow
        label="When cards are ready"
        value={cards}
        onToggle={(next) => void toggleCards(next)}
        hint="Once, when cards on a short wait are ready."
      />
      <Text style={[styles.hint, t?.hint]}>Once, when cards on a short wait are ready.</Text>

      {/* Pause silences both kinds; Resume brings both back. */}
      {(hour !== null || cards) && (
        <>
          {paused && <Text style={[styles.hint, t?.hint]}>Reminders are paused.</Text>}
          <View style={styles.controls}>
            <ActionButton
              label={paused ? 'Resume' : 'Pause'}
              variant="secondary"
              onPress={() => reminder.setPaused(!paused)}
            />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  sentence: {
    fontFamily: tokens.font.scripture,
    fontSize: 19,
    lineHeight: 28,
    color: tokens.color.ink,
  },
  hour: {
    color: tokens.color.thread,
  },
  hint: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    lineHeight: 18,
    color: tokens.color.ink60,
  },
  error: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    lineHeight: 18,
    color: tokens.color.madder,
  },
  controls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space[2],
  },
});

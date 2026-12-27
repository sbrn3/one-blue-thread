import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type StyleProp, StyleSheet, Text, type TextStyle } from 'react-native';
import type { Notifier } from '../notify/notifier';
import type { ReminderService } from '../reminder';
import { ActionButton } from './controls';
import { tokens } from './tokens';

// memory-reminders S03, story 10: on a Learning break, a reader who hasn't
// allowed notifications can do it at the moment it helps. Shown only while
// "When cards are ready" is on and reminders aren't paused. The button asks
// once; a grant is confirmed only after the notifier has planned the alarm,
// and a refusal changes nothing about reviewing.

export interface CardsOfferProps {
  notifier: Pick<Notifier, 'permissionOffer' | 'permission' | 'sync'>;
  reminder: Pick<ReminderService, 'cards' | 'paused' | 'subscribe'>;
  /** A failed sync after a grant: logged by the host; no confirmation shows. */
  onSyncError?: (e: unknown) => void;
  /** The host's note style, so the words sit with the screen's own. */
  noteStyle?: StyleProp<TextStyle>;
}

type Phase = 'checking' | 'ask' | 'asking' | 'syncing' | 'on' | 'denied' | 'failed';

export function CardsOffer({ notifier, reminder, onSyncError, noteStyle }: CardsOfferProps) {
  const [shown, setShown] = useState(() => reminder.cards() && !reminder.paused());
  const [phase, setPhase] = useState<Phase>('checking');
  const live = useRef(true);
  // A refusal in this visit keeps the plain words until the phone reports a grant.
  const refused = useRef(false);
  // The latest check or press wins; an older answer arriving late is dropped.
  const seq = useRef(0);
  // The phone's dialog sends the app to the background and back: that return is not a re-check.
  const asking = useRef(false);

  useEffect(() => {
    live.current = true;
    const unsub = reminder.subscribe((s) => setShown(s.cards && !s.paused));
    return () => {
      live.current = false;
      unsub();
    };
  }, [reminder]);

  const confirm = useCallback(
    async (n: number) => {
      // Already confirmed (a foreground re-check): the words stay while it re-plans.
      setPhase((p) => (p === 'on' ? 'on' : 'syncing'));
      try {
        await notifier.sync();
        if (live.current && seq.current === n) setPhase('on');
      } catch (e) {
        onSyncError?.(e);
        if (live.current && seq.current === n) setPhase('failed');
      }
    },
    [notifier, onSyncError],
  );

  const check = useCallback(async () => {
    if (asking.current) return;
    const n = ++seq.current;
    try {
      const offer = await notifier.permissionOffer(refused.current);
      if (!live.current || seq.current !== n) return;
      if (offer === 'granted') await confirm(n);
      else setPhase(offer);
    } catch {
      if (live.current && seq.current === n) setPhase('failed');
    }
  }, [notifier, confirm]);

  // Checked on show and again on each return to the app (the phone's settings may have changed).
  useEffect(() => {
    if (!shown) return;
    void check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => sub.remove();
  }, [shown, check]);

  const ask = async () => {
    if (asking.current) return;
    asking.current = true;
    const n = ++seq.current;
    setPhase('asking');
    let status: Awaited<ReturnType<typeof notifier.permission>>;
    try {
      status = await notifier.permission();
    } catch {
      if (live.current && seq.current === n) setPhase('failed');
      return;
    } finally {
      asking.current = false;
    }
    if (status === 'granted') {
      if (live.current && seq.current === n) await confirm(n);
      return;
    }
    // Refused: kept for this visit even if the screen has moved on.
    refused.current = true;
    if (live.current && seq.current === n) setPhase('denied');
  };

  if (!shown) return null;
  if (phase === 'ask' || phase === 'asking') {
    return (
      <ActionButton label="Tell me when it's ready" variant="reversed" busy={phase === 'asking'} onPress={() => void ask()} />
    );
  }
  if (phase === 'on') {
    return (
      <Text style={[styles.note, noteStyle]} accessibilityLiveRegion="polite">
        You&apos;ll get a notification.
      </Text>
    );
  }
  if (phase === 'denied') {
    return (
      <Text style={[styles.note, noteStyle]} accessibilityLiveRegion="polite">
        Reminders are off in your phone&apos;s settings.
      </Text>
    );
  }
  // Checking, planning, or a failed check: nothing to say yet.
  return null;
}

const styles = StyleSheet.create({
  note: { fontFamily: tokens.font.display, fontSize: 15, lineHeight: 22, color: tokens.color.reversed },
});

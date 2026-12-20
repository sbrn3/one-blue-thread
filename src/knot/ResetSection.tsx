import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { deriveBolt } from '../flow/bolt';
import type { SqlDb } from '../log/db';
import type { Log } from '../log/log';
import { logicalToday } from '../log/time';
import { nativeResetEnv } from '../reset/nativeEnv';
import { performReset } from '../reset/perform';
import { ActionButton } from '../ui/controls';
import { dyeFor } from '../ui/dye';
import { useHoldGesture } from '../ui/holdGesture';
import { useMotion } from '../ui/motion';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';
import { UnravelRing } from '../ui/UnravelRing';

const readerTone = byPalette((p) => ({
  zone: { borderColor: p.edge },
  zoneStranded: { borderColor: p.mark },
  zoneLabel: { color: p.ink },
  body: { color: p.muted },
  failure: { color: p.mark },
  holdLabel: { color: p.ink },
  btn: { borderColor: p.edge },
  spinner: p.muted,
}));

// Matches the seal's tap-mode fallback ring (SealZone.tsx's `ringFallback`) —
// reader feedback (issue #31) wanted this to read as "a normal circular
// button" rather than the old wide cloth-strip bolt view.
const UNRAVEL_RING_SIZE = 96;
const RESTORE_MS = tokens.motion.restoreMs;

interface ResetSectionProps {
  db: SqlDb;
  log: Log;
  /** Injected in tests; the app uses performReset + the native env. */
  onReset?: (onWiped: () => void) => Promise<void>;
  /**
   * The hold sits inside the knot's own ScrollView. Without composing the
   * gesture as Gesture.Simultaneous(hold, Gesture.Native()) and disabling
   * scroll for the hold's duration — exactly like SealZone.tsx's
   * onScrollLock — the ScrollView's own responder can steal the touch
   * mid-hold on a real device, cancelling it (and unwinding the animation)
   * almost before it starts.
   */
  onScrollLock: (locked: boolean) => void;
  /**
   * Dev builds only (MoreSection). Everything behaves as normal except the
   * erase, which is a no-op, so the hold can be checked on a phone without
   * wiping its data.
   */
  rehearsal?: boolean;
}

/**
 * §20 "a clean start" — returning the app to first run.
 *
 * Not headed "Danger zone": One Blue Thread avoids alarm language everywhere else, and
 * this section is not exempt from its own register. The guard is the gesture,
 * not the shouting. Holding unravels the cloth of the book you are reading —
 * the deliberate inverse of the seal (docs/CONTEXT.md) — and the hold is
 * longer than the seal's so muscle memory from a daily action cannot carry into
 * an irreversible one. Release early and the cloth re-weaves.
 *
 * Where a hold cannot be offered (screen reader active, or reduced motion) this
 * falls back to a two-tap confirm rather than a single tap: the accessible path
 * keeps the same deliberation as the default one.
 */
export function ResetSection({ db, log, onReset, onScrollLock, rehearsal = false }: ResetSectionProps) {
  const t = readerTone(useReaderPalette());
  const [rehearsed, setRehearsed] = useState(false);
  // The OS setting and the reader's own reduce-motion choice alike (S15).
  const { reduced: reducedMotion } = useMotion();
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stranded, setStranded] = useState(false);
  // A failure before the wipe leaves everything intact, but must not be silent:
  // saying nothing made a broken native step look like a dead button.
  const [failure, setFailure] = useState<string | null>(null);
  // Said in words when a hold is let go before the ring closes: nothing was erased.
  const [released, setReleased] = useState(false);
  const progress = useSharedValue(0);

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReaderEnabled);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReaderEnabled);
    return () => sub.remove();
  }, []);

  const bolt = confirming ? deriveBolt(db, log, logicalToday()) : null;

  const run = async () => {
    if (rehearsal) {
      setRehearsed(true);
      setConfirming(false);
      return;
    }
    setFailure(null);
    setBusy(true);
    let wiped = false;
    try {
      const markWiped = () => {
        wiped = true;
      };
      await (onReset ? onReset(markWiped) : performReset(db, nativeResetEnv, markWiped));
      // performReset reloads the app; nothing after this normally runs.
      if (wiped) setStranded(true);
    } catch (e) {
      // A failure before the wipe leaves everything intact — returning to the
      // sheet is correct. A failure after it has already destroyed the data,
      // and carrying on would let stores write deleted rows back.
      if (wiped) setStranded(true);
      else {
        setFailure(e instanceof Error ? e.message : String(e));
        setBusy(false);
        setConfirming(false);
      }
    }
  };

  // Composed with Gesture.Native() (inside useHoldGesture), so the hold and the
  // enclosing ScrollView share the touch through gesture-handler rather than
  // the ScrollView's own responder silently winning. See SealZone.tsx.
  const composed = useHoldGesture(
    progress,
    { holdMs: tokens.reset.holdMs, maxDriftPx: tokens.seal.maxDriftPx, releaseMs: RESTORE_MS, enabled: true },
    {
      onPressIn: () => {
        setReleased(false);
        onScrollLock(true);
      },
      onCommit: () => void run(),
      onPressOut: () => onScrollLock(false),
      onCancel: () => setReleased(true), // released early: it re-weaves
    },
  );

  if (stranded) {
    return (
      <View style={[styles.zone, t?.zone, styles.zoneStranded, t?.zoneStranded]}>
        <Text style={[styles.zoneLabel, t?.zoneLabel]}>Erased</Text>
        <Text style={[styles.body, t?.body]}>
          Everything has been erased, but the app could not restart itself. Close it completely and
          open it again to begin.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.zone, t?.zone]}>
      <Text style={[styles.zoneLabel, t?.zoneLabel]}>{rehearsal ? 'Rehearse the unravel (dev)' : 'Starting over'}</Text>
      {rehearsal && (
        <Text style={[styles.body, t?.body]}>
          {rehearsed ? 'Unravelled. Nothing was erased.' : 'The same hold as Start over. Nothing is erased.'}
        </Text>
      )}

      {busy ? (
        <ActivityIndicator color={t?.spinner ?? tokens.color.ink40} />
      ) : !confirming ? (
        <>
          <Text style={[styles.body, t?.body]}>Erase everything and return to the beginning.</Text>
          {failure && (
            <Text style={[styles.failure, t?.failure]}>Couldn&apos;t start over — nothing was erased. {failure}</Text>
          )}
          <ActionButton
            label="Start over"
            variant="secondary"
            onPress={() => {
              setRehearsed(false);
              setReleased(false);
              setConfirming(true);
            }}
            style={[styles.btn, t?.btn]}
          />
        </>
      ) : (
        <>
          <Text style={[styles.body, t?.body]}>
            This erases everything — your reading history, what you&apos;re remembering, your cue and
            partner, your prayer points, and any backup passphrase. It cannot be undone. The app restarts at the
            beginning.
          </Text>

          {reducedMotion || screenReaderEnabled ? (
            <View style={styles.confirmRow}>
              <ActionButton label="Erase and start over" onPress={run} />
              <ActionButton label="Cancel" variant="secondary" onPress={() => setConfirming(false)} style={[styles.btn, t?.btn]} />
            </View>
          ) : (
            <>
              <GestureDetector gesture={composed}>
                <View style={styles.unravelWrap} accessible={false}>
                  {bolt && (
                    <UnravelRing size={UNRAVEL_RING_SIZE} dye={dyeFor(bolt.book)} progress={progress} />
                  )}
                </View>
              </GestureDetector>
              <Text style={[styles.body, t?.body]} accessibilityLiveRegion="polite">
                {released ? 'Released early. Nothing was erased.' : `Hold for ${tokens.reset.holdMs / 1000} seconds while the ring unravels. Let go to stop.`}
              </Text>
              <View style={styles.confirmRow}>
                <Text style={[styles.holdLabel, t?.holdLabel]}>Hold to unravel</Text>
                <ActionButton label="Cancel" variant="secondary" onPress={() => setConfirming(false)} style={[styles.btn, t?.btn]} />
              </View>
            </>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  zone: {
    gap: 12,
    borderWidth: 1,
    borderColor: tokens.color.ink,
    borderRadius: 12,
    padding: 16,
  },
  zoneStranded: {
    borderColor: tokens.color.madder,
  },
  zoneLabel: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: tokens.color.ink,
  },
  body: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    lineHeight: 18,
    color: tokens.color.ink60,
  },
  failure: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    lineHeight: 18,
    color: tokens.color.madder,
  },
  unravelWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    minHeight: UNRAVEL_RING_SIZE,
  },
  holdLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 13,
    color: tokens.color.ink,
    alignSelf: 'center',
  },
  confirmRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  btn: {
    alignSelf: 'flex-start',
    borderColor: tokens.color.ink15,
  },
});

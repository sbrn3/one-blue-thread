import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { AccessibilityInfo, AppState, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAppearance } from '../ui/Appearance';
import { ActionButton } from '../ui/controls';
import { LineIcon } from '../ui/LineIcon';
import { afterFirstFrame } from '../ui/frames';
import { useHoldGesture } from '../ui/holdGesture';
import { focusOn } from '../ui/Page';
import { usePaneFocusable } from '../ui/paneFocus';
import { sealAction, sealFace } from '../ui/sealGesture';
import { tokens } from '../ui/tokens';
import { SealFlight } from './SealFlight';
import {
  SEAL_ART_DIM_OPACITY,
  SEAL_FEEDBACK_H,
  SEAL_FACE,
  SEAL_PRESSED_MIX,
  SEAL_PRESSED_SCALE,
  HOLD_VERDICT_MS,
  faceOpacity,
  holdNote,
  holdVerdict,
  logsHoldCancel,
  mixHex,
  sealLayout,
  type HoldOutcome,
} from './sealFlightMath';

// seal-flow S02 (plates B01–B11): one filled action under the ink swallow. The
// drawing and the face are one press area and one accessible target. Holding
// carries the swallow and its blue thread along the guide on the hold's own
// progress (useHoldGesture, UI thread); an early release or a slip of more
// than 20 pt draws it back over 220 ms. Same gesture, timings and shared value
// as the fell line it replaces; only the mark changes.
const PULSES = 6; // haptic pulses over the hold, evenly spaced
const UNWIND_MS = tokens.motion.unwindMs;
const SETTLE_MS = tokens.motion.settleMs;
const FADE_MS = tokens.motion.fadeMs;

interface SealZoneProps {
  sealed: boolean;
  reducedMotion: boolean;
  /**
   * Commits the seal. Resolves false when it failed (interface-audit S14): the
   * line unwinds and the pill takes a retry. Nothing else here claims success.
   * `held` is true for the hold, false for a tap or the two-tap confirm.
   */
  onSeal: (held: boolean) => Promise<boolean | 'already'> | void;
  onHoldCancel: () => void;
  onScrollLock: (locked: boolean) => void;
  /** Whether today's reading has met the bar to seal yet. Defaults to true (no gate) when omitted. */
  canSeal?: boolean;
  /** Day number shown on the sealed line ("Sealed · day 12"); null when omitted. */
  dayLabel?: number | null;
  /** Content-Y of the seal line's centre, so the rail's fell can lock onto it. */
  onLineLayout?: (contentY: number) => void;
  /** A seal is being committed: every route to seal waits (S14). */
  busy?: boolean;
  /** Why the last seal failed, announced under the line; null when it did not. */
  error?: string | null;
  /**
   * Seal handoff variant A: the seal moves from under the open cloth to over
   * the journal as it commits, so it mounts afresh already sealed. Set when
   * that seal was made just now, to how it was made: it mounts as the press
   * left it (line drawn, pill in its last words, never "Hold to seal") and
   * crossfades to sealed once that frame is on screen, rather than appearing
   * sealed at once as on a day that loaded sealed.
   */
  sealedJustNow?: 'held' | 'tapped' | null;
  /**
   * seal-flow S01: the live reading this seal belongs to (database, day,
   * reading, Settings visit). Any change disarms a pending second tap.
   */
  identity?: string;
  /** Read is the showing tab. Hidden, a pending second tap is dropped. */
  visible?: boolean;
  /**
   * seal-flow S03 (plate C01): the seal just made, while its journal slides in.
   * The row keeps its height and the moment: the finished thread over
   * "Reading sealed", inert, with no fade.
   */
  frozen?: boolean;
  /**
   * seal-flow S03 (plate D07): once sealed and settled, the row is one ruled
   * link to the reading's journal, never a seal. Omitted (the dev rehearsal),
   * the sealed label fades in as before.
   */
  onOpenJournal?: () => void;
  /** The journal link, for focus on return from the journal. */
  linkRef?: RefObject<View | null>;
}

/**
 * §05 / §13.4 — the highest-risk code in the app. A LongPress
 * (minDuration ~1.2s, maxDistance 20px so small drift doesn't cancel
 * it) on the pill, composed with the scroll view via Gesture.Simultaneous
 * so neither steals the other. Scroll is disabled for the duration of
 * the hold (onScrollLock) rather than relying on gesture arbitration
 * alone. Release early → the line unwinds and nothing is logged but
 * hold_cancel (§06 — the annoyance signal); holding the full duration
 * commits the seal.
 *
 * §04 accessibility floor: every gesture needs a tap fallback. A
 * screen reader flattens gesture-handler's press timing, so with one
 * active (or under reduced motion, where the line wouldn't animate
 * anyway) the pill is a plain button that seals immediately instead.
 */
export function SealZone({
  sealed,
  reducedMotion,
  onSeal,
  onHoldCancel,
  onScrollLock,
  canSeal = true,
  dayLabel = null,
  onLineLayout,
  busy = false,
  error = null,
  sealedJustNow = null,
  identity = '',
  visible = true,
  frozen: frozenProp = false,
  onOpenJournal,
  linkRef,
}: SealZoneProps) {
  const paneFocusable = usePaneFocusable();
  // seal-flow S03: frozen only once sealed (a refusal leaves the live face); the link only after.
  const frozen = sealed && frozenProp;
  const linked = sealed && !frozen && onOpenJournal !== undefined;
  // The reading light (S11b): the line, the pill and its label take the palette.
  const { palette, sealGesture, artwork } = useAppearance();
  const { ink, accent, onAccent } = palette;
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);
  // seal-flow S01: Two taps (Settings → Reading → Seal gesture): the first tap arms, the next submits.
  const [armed, setArmed] = useState(false);
  // When the face armed, by a plain clock: a confirm inside CONFIRM_GUARD_MS is the same touch twice.
  const armedAt = useRef(0);
  const faceRef = useRef<View>(null);
  // S14: the hold says it is running, and an early release says nothing was sealed.
  const [holding, setHolding] = useState(false);
  // How the last hold that did not seal ended (fix round 3, 9): null says nothing.
  const [cancelled, setCancelled] = useState<HoldOutcome | null>(null);
  const ringProgress = useSharedValue(sealed ? 1 : 0);
  // S02: the face's pressed look, set at contact and cleared at release (not when the thread is back).
  const pressed = useSharedValue(0);
  // Read at mount: a seal made just now fades in from the hold's last frame.
  // Reduced motion has no fade, so it mounts sealed with no pill at all.
  const settled = sealed && (!sealedJustNow || reducedMotion);
  const sealFade = useSharedValue(settled ? 1 : 0);

  useEffect(() => {
    if (sealed) {
      setArmed(false);
      setCancelled(null);
    }
  }, [sealed]);
  // A pending second tap never outlives its reading, its tab, the preference or the foreground.
  useEffect(() => {
    setArmed(false);
    setCancelled(null);
  }, [identity, visible, sealGesture]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') setArmed(false);
    });
    return () => sub.remove();
  }, []);

  // A screen reader or reduced motion: with Hold, a plain tap seals, so "Hold" would be wrong there.
  const direct = screenReaderEnabled || reducedMotion;
  const face = sealFace(sealGesture, direct, armed);
  // The pill is a button for any tap face; only the hold face carries the held gesture.
  const interactive = face !== 'hold';
  // A seal just made keeps the press's own last words while the pill fades.
  const lastWords = sealed && sealedJustNow ? (sealedJustNow === 'held' ? 'Keep holding…' : 'Sealing…') : null;
  // Before the last verse the face keeps its own words (B01); the line under it explains.
  const restingText = busy
    ? 'Sealing…'
    : face === 'confirm'
      ? 'Confirm seal'
      : face === 'tap'
        ? 'Tap to seal'
        : holding && canSeal
          ? 'Keep holding…'
          : 'Hold to seal';
  const helperText = frozen ? 'Reading sealed' : (lastWords ?? restingText);
  // The bar, said in words under the line rather than only by a dimmed pill.
  const floorNote = 'The seal opens when you reach the last verse.';

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReaderEnabled);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReaderEnabled);
    return () => sub.remove();
  }, []);

  const triggerPulse = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  // One seal at a time, by any route: a repeated press, a second tap or a
  // hold landing while a seal is in flight is ignored. A failure unwinds the
  // line so the reader can try again. The success haptic follows a seal that
  // resolved true (or a rehearsal's finish), never the press or a prop change.
  const firing = useRef(false);
  const scrollLockRef = useRef(onScrollLock);
  scrollLockRef.current = onScrollLock;
  const unwind = () => {
    pressed.value = 0;
    cancelAnimation(ringProgress);
    ringProgress.value = reducedMotion ? 0 : withTiming(0, { duration: UNWIND_MS });
  };
  // S02: an interrupted or replaced hold never submits: the app left the
  // foreground, Read was covered, or the reading changed under the finger.
  const pressIdentity = useRef<string | null>(null);
  // When the finger came down, and whether the hold was cut off by the app rather than the reader.
  const pressStartedAt = useRef(0);
  const interrupted = useRef(false);
  const live = useRef({ identity, visible });
  live.current = { identity, visible };
  const holdStillValid = () =>
    AppState.currentState === 'active' && live.current.visible && pressIdentity.current === live.current.identity;
  const triggerSuccess = (held: boolean) => {
    // A refused hold must not leave the line drawn.
    if (firing.current || sealed || busy || !canSeal) {
      if (!sealed) unwind();
      return;
    }
    firing.current = true;
    setCancelled(null);
    setArmed(false);
    Promise.resolve(onSeal(held))
      .then((ok) => {
        if (ok === false) unwind();
        // seal-flow S03: already sealed by another route shows the sealed row, with no new success signal.
        else if (ok !== 'already') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      })
      .catch(unwind)
      .finally(() => {
        firing.current = false;
      });
  };

  // A tap, or an accessibility activation (`assistive`: TalkBack, a keyboard), by the
  // reader's choice: Hold needs no timed hold from an assistive route or under reduced
  // motion; Two taps always asks once more. The held gesture is never this route.
  const tap = (assistive: boolean) => {
    const action = sealAction(sealGesture, direct || assistive, armed, armed ? Date.now() - armedAt.current : undefined);
    if (action === 'arm') {
      if (canSeal && !busy && !sealed) {
        armedAt.current = Date.now();
        setArmed(true);
        AccessibilityInfo.announceForAccessibility('Confirm seal. Cancel is below.');
      }
    } else if (action === 'submit') {
      triggerSuccess(false);
    }
  };

  // Haptic pulses over the hold, evenly spaced; the last lands with the seal.
  const pulses = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stopPulses = () => {
    pulses.current.forEach(clearTimeout);
    pulses.current = [];
  };
  // Release, by any route: the label comes back and the scroll unlocks at once (B08).
  const releaseHold = () => {
    stopPulses();
    pressed.value = 0;
    pressIdentity.current = null;
    setHolding(false);
    scrollLockRef.current(false);
  };
  const holdingRef = useRef(false);
  holdingRef.current = holding;
  const sealedRef = useRef(sealed);
  sealedRef.current = sealed;
  // Recheck 2 (A): every return to the foreground remounts the face and drawing (`paintKey`):
  // the native views can keep a stale pressed frame that rewriting 0 over 0 never repaints.
  // `awayCount` numbers each time the app left, so a deferred cancel verdict can see it.
  const wentAway = useRef(false);
  const awayCount = useRef(0);
  const [paintKey, setPaintKey] = useState(0);
  // Recheck 2 (A): onCancel's verdict waits HOLD_VERDICT_MS, because Android's touch cancel reaches
  // JS while AppState still says active, before the app is known to be leaving.
  const verdict = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearVerdict = () => {
    if (verdict.current !== null) clearTimeout(verdict.current);
    verdict.current = null;
  };
  // Backgrounded mid-hold: the recogniser may never report its release, so free the scroll here.
  // Its late cancel is the app's, not the reader's (no hold_cancel). Back in the foreground no
  // finger can still be down, so the face drops its pressed look at once.
  useEffect(() => {
    // Recheck A: an animated unwind started in the background never paints, so every change
    // writes the idle frame directly (no withTiming), unless a seal is in flight or made. Back in
    // the foreground after a cut-off hold, the face and drawing also remount (`paintKey`), which
    // resets their animated views whatever the UI thread kept.
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        wentAway.current = true;
        awayCount.current += 1;
      }
      if (state !== 'active' && holdingRef.current) {
        interrupted.current = true;
        setCancelled('interrupted');
        releaseHold();
      }
      if (!firing.current && !sealedRef.current) {
        cancelAnimation(ringProgress);
        ringProgress.value = 0;
      }
      pressed.value = 0;
      if (state === 'active' && wentAway.current) {
        wentAway.current = false;
        setPaintKey((n) => n + 1);
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Unmounted mid-hold (a new day, a remount): no pulse outlives it and the scroll is free.
  useEffect(
    () => () => {
      stopPulses();
      clearVerdict();
      if (holdingRef.current) scrollLockRef.current(false);
    },
    [],
  );

  const composed = useHoldGesture(
    ringProgress,
    { holdMs: tokens.seal.holdMs, maxDriftPx: tokens.seal.maxDriftPx, releaseMs: UNWIND_MS, enabled: canSeal && !busy },
    {
      onPressIn: () => {
        pressIdentity.current = live.current.identity;
        pressStartedAt.current = Date.now();
        interrupted.current = false;
        clearVerdict();
        pressed.value = 1;
        setHolding(true);
        setCancelled(null);
        onScrollLock(true);
        stopPulses();
        for (let i = 1; i < PULSES; i++) pulses.current.push(setTimeout(triggerPulse, (tokens.seal.holdMs / PULSES) * i));
      },
      onCommit: () => {
        stopPulses();
        if (!holdStillValid()) {
          // Interrupted at the last instant: nothing is sealed, the thread goes back, neutrally.
          interrupted.current = true;
          setCancelled('interrupted');
          unwind();
          releaseHold();
          return;
        }
        triggerSuccess(true);
      },
      onCancel: () => {
        stopPulses();
        // A scroll begun on the drawing fails at once: silent. A real early release says so and logs
        // hold_cancel. One the app cut off says only that nothing was sealed (fix round 3, 9).
        // Recheck 2 (A): Android cancels the touch as the app leaves, before AppState changes, so the
        // inputs are taken now and the verdict waits HOLD_VERDICT_MS: leaving in that window makes it
        // the app's cut-off, not the reader's release.
        const elapsed = Date.now() - pressStartedAt.current;
        const cut = interrupted.current;
        const awayAt = awayCount.current;
        clearVerdict();
        verdict.current = setTimeout(() => {
          verdict.current = null;
          const left = awayCount.current !== awayAt || AppState.currentState !== 'active';
          const outcome = holdVerdict(elapsed, cut, left);
          if (outcome !== 'silent') setCancelled(outcome);
          if (logsHoldCancel(outcome)) onHoldCancel(); // the line unwinds, and only hold_cancel is logged
        }, HOLD_VERDICT_MS);
      },
      onPressOut: () => {
        releaseHold();
      },
    },
  );

  // Fix round 7: the face leaves the hold (TalkBack on, reduced motion, Two taps) with a finger
  // down. The gesture unmounts and may never report: unwind and release here, without a line.
  useEffect(() => {
    if (face === 'hold' || !holdingRef.current) return;
    interrupted.current = true;
    unwind();
    releaseHold();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face]);

  // S02: the column's width, measured, for the drawing and the face (sealLayout).
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [zoneWidth, setZoneWidth] = useState(windowWidth);
  // seal-flow S03: the frozen row keeps the finished drawing (C01).
  const showArt = artwork && (!sealed || frozen);
  const layout = sealLayout(zoneWidth, fontScale, showArt);

  // Sealed by any route (hold, tap, two taps): pull the line taut if it is not
  // already. Unsealed (a new day) resets. The crossfade is below.
  useEffect(() => {
    if (sealed) {
      ringProgress.value = reducedMotion ? 1 : withTiming(1, { duration: SETTLE_MS });
    } else {
      cancelAnimation(ringProgress);
      ringProgress.value = 0;
      sealFade.value = 0;
    }
  }, [sealed, reducedMotion, ringProgress, sealFade]);

  // Swap the pill for the day label. The fade starts after the sealed layout's
  // first frame: that commit moves the whole journal, and a fade started inside
  // it was spent before anything painted (the label snapped in). The wait is one
  // frame, queued before the journal's own load (a child's effects run first),
  // so the load never holds the fade back.
  // The pill leaves the tree once its fade has had its time (at once under
  // reduced motion). A JS timer, not the fade's own callback, so a stalled UI
  // thread or a dropped animated frame can never leave "Hold to seal" showing.
  const [pillGone, setPillGone] = useState(settled);
  useEffect(() => {
    if (!sealed) {
      setPillGone(false);
      return;
    }
    const leave = () => {
      setPillGone(true);
      // An unmounted gesture may never report its release: free the scroll.
      setHolding(false);
      scrollLockRef.current(false);
    };
    if (frozen) {
      // seal-flow S03: the face stays as the seal left it while the journal slides
      // in; the gesture is gone, so the scroll is freed here.
      sealFade.value = 0;
      setPillGone(false);
      setHolding(false);
      scrollLockRef.current(false);
      return;
    }
    if (linked || reducedMotion) {
      sealFade.value = 1;
      leave();
      return;
    }
    let id: ReturnType<typeof setTimeout> | null = null;
    const cancel = afterFirstFrame(() => {
      sealFade.value = withTiming(1, { duration: FADE_MS });
      id = setTimeout(leave, FADE_MS);
    });
    return () => {
      cancel();
      if (id !== null) clearTimeout(id);
    };
  }, [sealed, reducedMotion, sealFade, frozen, linked]);

  const confirming = face === 'confirm';
  // The filled face (B02): accent with its own ink; pressed, a touch smaller and deeper (B03).
  const pressedFill = mixHex(accent, ink, SEAL_PRESSED_MIX);
  // Fix round B10/B01: the state's dim is part of the animated opacity, never a static style it overrides.
  const faceBusy = busy && !sealed;
  const faceEnabled = canSeal || sealed;
  const pillStyle = useAnimatedStyle(() => {
    const down = pressed.value > 0 && sealFade.value === 0;
    return {
      opacity: faceOpacity(sealFade.value, faceBusy, faceEnabled),
      backgroundColor: down ? pressedFill : accent,
      transform: [{ scale: down ? SEAL_PRESSED_SCALE : 1 }],
    };
  }, [accent, pressedFill, faceBusy, faceEnabled]);
  const sealedStyle = useAnimatedStyle(() => ({ opacity: sealFade.value }));

  // Report the guide's content-Y (zone y + the guide's y in the drawing), so the
  // rail and the rehearsal can find the seal. With artwork off, the face's centre.
  // Fix round 8: the row's own y (it starts under the zone's top padding) is measured, and with
  // artwork off the face's measured height is used, not its minimum.
  const zoneY = useRef<number | null>(null);
  const rowY = useRef(0);
  const [faceH, setFaceH] = useState<number>(SEAL_FACE.minHeight);
  const guideY = showArt ? layout.guideY : faceH / 2;
  const guideRef = useRef(guideY);
  guideRef.current = guideY;
  const reportLine = () => {
    if (zoneY.current !== null) onLineLayout?.(zoneY.current + rowY.current + guideRef.current);
  };
  useEffect(reportLine, [guideY]); // eslint-disable-line react-hooks/exhaustive-deps

  const pillBody = (
    <Text style={[styles.pillLabel, { color: onAccent }]}>{helperText}</Text>
  );
  const dim = !canSeal || busy;
  // The face: centred, 196 wide at default type and wider with large type, never narrower than its words.
  const faceBox = { width: layout.faceWidth, alignSelf: 'center' as const };
  // The drawing, centred on the column (E09), its dim on a plain wrapper so SealFlight's props stay
  // the same while saving (fix round 5). Inert and outside the target when only a tap seals with
  // Hold (reduced motion, TalkBack: fix round 4); otherwise part of the one press area.
  const artInTarget = !(sealGesture === 'hold' && direct);
  const art = showArt ? (
    <View
      key={`art-${paintKey}`}
      style={[styles.art, { width: layout.artWidth }, dim && styles.artDim]}
      pointerEvents={artInTarget ? 'box-none' : 'none'}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <SealFlight progress={ringProgress} width={layout.artWidth} />
    </View>
  ) : null;
  // What the line under the face says: the actual refusal (mark colour), how a hold ended, or the floor.
  const feedback = sealed ? '' : error ? error : (holdNote(cancelled) ?? (!canSeal ? floorNote : ''));

  // The armed face's ring (A05) sits outside the face, so the face keeps its centre and width.
  const face_ = (
    <View key={`face-${paintKey}`} style={faceBox}>
      <Animated.View style={[styles.pill, pillStyle]} onLayout={(e) => setFaceH(e.nativeEvent.layout.height)}>
        {pillBody}
      </Animated.View>
      {confirming ? <View pointerEvents="none" style={[styles.armedRing, { borderColor: accent }]} /> : null}
    </View>
  );

  // seal-flow S03 (D07): back from the journal, the row is one ruled link to it.
  if (linked) {
    return (
      <View style={styles.zone} onLayout={(e) => (zoneY.current = e.nativeEvent.layout.y)}>
        <Pressable
          ref={linkRef}
          focusable={paneFocusable}
          collapsable={false} accessible={paneFocusable}
          onPress={onOpenJournal}
          accessibilityRole="button"
          accessibilityLabel="Reading sealed"
          accessibilityHint="Opens the reading journal"
          style={({ pressed: down }) => [styles.link, { borderColor: palette.rule }, down && { backgroundColor: palette.soft }]}
        >
          <LineIcon name="check" size={16} color={accent} />
          <Text style={[styles.linkLabel, { color: accent }]}>Reading sealed</Text>
          <LineIcon name="next" size={17} color={accent} />
        </Pressable>
      </View>
    );
  }

  return (
    <View
      style={styles.zone}
      onLayout={(e) => {
        zoneY.current = e.nativeEvent.layout.y;
        setZoneWidth(e.nativeEvent.layout.width);
        reportLine();
      }}
    >
      <View
        style={styles.row}
        onLayout={(e) => {
          rowY.current = e.nativeEvent.layout.y;
          reportLine();
        }}
      >
        {/* seal-flow S03 (C01): frozen, the same tree stays mounted (no remount at the seal's
            commit); sealed, both routes are already inert and hidden from screen readers. */}
        {pillGone || artInTarget ? null : art}
        {pillGone ? null : interactive ? (
          // One press area and one accessible target for the swallow and the face.
          <Pressable
            ref={faceRef}
            focusable={paneFocusable}
            onPress={() => tap(false)}
            disabled={sealed || !canSeal || busy}
            // The face's pressed look, as for the hold (B03): smaller and deeper, the drawing still.
            onPressIn={() => {
              pressed.value = 1;
            }}
            onPressOut={() => {
              pressed.value = 0;
            }}
            collapsable={false} accessible={paneFocusable && !sealed}
            accessibilityElementsHidden={sealed}
            importantForAccessibility={sealed ? 'no-hide-descendants' : 'auto'}
            accessibilityRole="button"
            accessibilityLabel={face === 'confirm' ? 'Confirm seal' : "Seal today's reading"}
            accessibilityHint={face === 'confirm' ? 'Seals today’s reading. Cancel is below.' : undefined}
            accessibilityState={{ disabled: !canSeal || busy, busy }}
          >
            {artInTarget ? art : null}
            {face_}
          </Pressable>
        ) : (
          <GestureDetector gesture={composed}>
            <Animated.View
              // An accessible target of its own: its activate action (TalkBack, a keyboard) seals directly.
              // Once sealed it is only fading out: a screen reader finds "Sealed", not a seal to press.
              collapsable={false} accessible={paneFocusable && !sealed}
              accessibilityElementsHidden={sealed}
              importantForAccessibility={sealed ? 'no-hide-descendants' : 'auto'}
              accessibilityRole="button"
              accessibilityLabel="Seal today's reading"
              accessibilityHint="Hold until the thread reaches the end."
              accessibilityState={{ disabled: !canSeal || busy, busy }}
              accessibilityActions={[{ name: 'activate' }]}
              onAccessibilityAction={() => tap(true)}
              pointerEvents={sealed || busy ? 'none' : 'auto'}
            >
              {artInTarget ? art : null}
              {face_}
            </Animated.View>
          </GestureDetector>
        )}

        {sealed && !frozen ? (
          <Animated.View style={[styles.sealedWrap, { backgroundColor: palette.paper }, sealedStyle]} pointerEvents="none">
            <Text style={[styles.sealedLabel, { color: accent }]}>{typeof dayLabel === 'number' ? `Sealed · day ${dayLabel}` : 'Sealed'}</Text>
          </Animated.View>
        ) : null}
      </View>

      {/* Two taps: room for Cancel is kept under the face, so the confirmation stays under the finger.
          Idle, it is a plain spacer of the same height: no control, so no touch, speech or keyboard stop. */}
      {(!sealed || frozen) && sealGesture === 'two' ? (
        armed && !sealed ? (
          <View style={styles.cancelSlot}>
            <ActionButton
              label="Cancel"
              variant="link"
              onPress={() => {
                setArmed(false);
                // Back to the face, which now reads "Tap to seal" again.
                requestAnimationFrame(() => focusOn(faceRef));
              }}
              style={styles.cancel}
            />
          </View>
        ) : (
          <View style={styles.cancelSlot} accessible={false} importantForAccessibility="no-hide-descendants" />
        )
      ) : null}

      {/* The feedback line (B01, B08, B09, B11): always mounted, so each change is said once; its room is
          kept in Hold, so a message never moves the face. A refusal is the session's own words, in mark. */}
      {sealed && !frozen ? null : (
        <Text
          style={[styles.note, feedback !== '' && styles.notePad, sealGesture !== 'two' && styles.noteRoom, { color: error ? palette.mark : palette.muted }]}
          accessibilityLiveRegion="polite"
          accessibilityRole={error ? 'alert' : undefined}
        >
          {feedback}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  zone: {
    alignItems: 'stretch',
    paddingTop: 10,
  },
  row: {
    alignItems: 'stretch',
    justifyContent: 'center',
  },
  // The face (B02): a filled 196 × 51 at default type, radius 4. It grows with its words.
  pill: {
    minHeight: SEAL_FACE.minHeight,
    paddingVertical: SEAL_FACE.padV,
    paddingHorizontal: SEAL_FACE.padH,
    borderRadius: SEAL_FACE.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: SEAL_FACE.fontSize,
    lineHeight: SEAL_FACE.lineHeight,
    letterSpacing: -0.24,
    textAlign: 'center',
  },
  // The drawing, centred on the column (E09); it stands back with the face (B01, B10).
  art: {
    alignSelf: 'center',
  },
  artDim: {
    opacity: SEAL_ART_DIM_OPACITY,
  },
  armedRing: {
    position: 'absolute',
    top: -5,
    left: -5,
    right: -5,
    bottom: -5,
    borderWidth: 2,
    borderRadius: SEAL_FACE.radius + 4,
  },
  sealedWrap: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  sealedLabel: {
    fontFamily: tokens.font.mono,
    fontSize: 13,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  note: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    marginHorizontal: 12,
  },
  notePad: {
    paddingTop: 8,
  },
  noteRoom: {
    minHeight: SEAL_FEEDBACK_H,
  },
  cancelSlot: {
    minHeight: tokens.control.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  cancel: {
    alignSelf: 'center',
  },
  // seal-flow S03 (D07): the sealed row, ruled above and below, inside the reading gutters.
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    minHeight: tokens.control.minTarget + tokens.space[4],
    marginHorizontal: tokens.reading.gutter,
    paddingHorizontal: tokens.space[1],
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  linkLabel: {
    flex: 1,
    fontFamily: tokens.font.display,
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 22,
  },
});

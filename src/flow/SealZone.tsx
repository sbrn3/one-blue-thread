import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useAppearance } from '../ui/Appearance';
import { ActionButton } from '../ui/controls';
import { fellLineLength, fellLinePath, lineAmp } from '../ui/fellLine';
import { afterFirstFrame } from '../ui/frames';
import { useHoldGesture } from '../ui/holdGesture';
import { focusOn } from '../ui/Page';
import { sealAction, sealFace } from '../ui/sealGesture';
import { tokens } from '../ui/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// The seal is the fell line, made a thing you press: a thread run across the
// page at the edge between what is read and what is not. Holding draws the weft
// along it and pulls it taut; releasing early pulls it back out. Same gesture,
// same timings, same shared value — only the mark changes.
const ROW_H = 84;
const LINE_X0 = 0; // edge-to-edge across the reading page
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
  onSeal: (held: boolean) => Promise<boolean> | void;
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
}: SealZoneProps) {
  // The reading light (S11b): the line, the pill and its label take the palette.
  const { palette, sealGesture } = useAppearance();
  const { ink, accent } = palette;
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);
  // seal-flow S01: Two taps (Settings → Reading → Seal gesture): the first tap arms, the next submits.
  const [armed, setArmed] = useState(false);
  // When the face armed, by a plain clock: a confirm inside CONFIRM_GUARD_MS is the same touch twice.
  const armedAt = useRef(0);
  const faceRef = useRef<View>(null);
  // S14: the hold says it is running, and an early release says nothing was sealed.
  const [holding, setHolding] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const ringProgress = useSharedValue(sealed ? 1 : 0);
  // Read at mount: a seal made just now fades in from the hold's last frame.
  // Reduced motion has no fade, so it mounts sealed with no pill at all.
  const settled = sealed && (!sealedJustNow || reducedMotion);
  const sealFade = useSharedValue(settled ? 1 : 0);

  useEffect(() => {
    if (sealed) {
      setArmed(false);
      setCancelled(false);
    }
  }, [sealed]);
  // A pending second tap never outlives its reading, its tab, the preference or the foreground.
  useEffect(() => setArmed(false), [identity, visible, sealGesture]);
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
  const restingText = busy
    ? 'Sealing…'
    : canSeal
      ? face === 'confirm'
        ? 'Confirm seal'
        : face === 'tap'
          ? 'Tap to seal'
          : holding
            ? 'Keep holding…'
            : 'Hold to seal'
      : 'Read to the end to seal';
  const helperText = lastWords ?? restingText;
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
  const unwind = () => {
    cancelAnimation(ringProgress);
    ringProgress.value = reducedMotion ? 0 : withTiming(0, { duration: UNWIND_MS });
  };
  const triggerSuccess = (held: boolean) => {
    // A refused hold must not leave the line drawn.
    if (firing.current || sealed || busy || !canSeal) {
      if (!sealed) unwind();
      return;
    }
    firing.current = true;
    setCancelled(false);
    setArmed(false);
    Promise.resolve(onSeal(held))
      .then((ok) => {
        if (ok === false) unwind();
        else void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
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
  useEffect(() => stopPulses, []);

  const composed = useHoldGesture(
    ringProgress,
    { holdMs: tokens.seal.holdMs, maxDriftPx: tokens.seal.maxDriftPx, releaseMs: UNWIND_MS, enabled: canSeal && !busy },
    {
      onPressIn: () => {
        setHolding(true);
        setCancelled(false);
        onScrollLock(true);
        stopPulses();
        for (let i = 1; i < PULSES; i++) pulses.current.push(setTimeout(triggerPulse, (tokens.seal.holdMs / PULSES) * i));
      },
      onCommit: () => {
        stopPulses();
        triggerSuccess(true);
      },
      onCancel: () => {
        stopPulses();
        setCancelled(true);
        onHoldCancel(); // released early: the line unwinds, and only hold_cancel is logged
      },
      onPressOut: () => {
        stopPulses();
        setHolding(false);
        onScrollLock(false);
      },
    },
  );

  // react-native-svg has no getTotalLength, so the dash length comes from the
  // generated polyline at its slackest — guessing high would make the pass
  // finish before the hold does.
  const { width: windowWidth } = useWindowDimensions();
  const [rowWidth, setRowWidth] = useState(windowWidth);
  const liveLength = useMemo(() => fellLineLength(rowWidth, LINE_X0), [rowWidth]);
  const baseY = ROW_H / 2;
  const barePath = useMemo(() => fellLinePath(rowWidth, LINE_X0, lineAmp(0), baseY), [rowWidth, baseY]);

  const weftProps = useAnimatedProps(() => ({
    d: fellLinePath(rowWidth, LINE_X0, lineAmp(ringProgress.value), baseY),
    strokeDashoffset: liveLength * (1 - ringProgress.value),
  }));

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
  const scrollLockRef = useRef(onScrollLock);
  scrollLockRef.current = onScrollLock;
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
    if (reducedMotion) {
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
  }, [sealed, reducedMotion, sealFade]);

  const confirming = face === 'confirm';
  const pillStyle = useAnimatedStyle(() => {
    const holding = ringProgress.value > 0 && sealFade.value === 0;
    return {
      opacity: 1 - sealFade.value,
      borderColor: holding || confirming ? accent : ink,
      transform: [{ scale: holding ? 0.985 : 1 }],
    };
  }, [accent, ink, confirming]);
  const pillLabelStyle = useAnimatedStyle(() => ({
    color: ringProgress.value > 0 && sealFade.value === 0 ? accent : ink,
  }), [accent, ink]);
  const sealedStyle = useAnimatedStyle(() => ({ opacity: sealFade.value }));

  // Report the line's content-Y (zone y + row y + half the row) so the rail can
  // lock onto it. The two layouts arrive separately, children first.
  const zoneY = useRef<number | null>(null);
  const rowY = useRef<number | null>(null);
  const reportLine = () => {
    if (zoneY.current !== null && rowY.current !== null) onLineLayout?.(zoneY.current + rowY.current + ROW_H / 2);
  };

  const pillBody = <Animated.Text style={[styles.pillLabel, pillLabelStyle]}>{helperText}</Animated.Text>;

  return (
    <View
      style={styles.zone}
      onLayout={(e) => {
        zoneY.current = e.nativeEvent.layout.y;
        reportLine();
      }}
    >
      <View
        style={styles.row}
        onLayout={(e) => {
          rowY.current = e.nativeEvent.layout.y;
          setRowWidth(e.nativeEvent.layout.width);
          reportLine();
        }}
      >
        {/* the warp line at rest, and the weft passing along it */}
        <Svg style={styles.line} width={rowWidth} height={ROW_H} pointerEvents="none" accessible={false}>
          <Path d={barePath} stroke={palette.edge} strokeWidth={1.6} strokeOpacity={0.45} strokeLinecap="round" fill="none" />
          <AnimatedPath
            stroke={accent}
            strokeWidth={3}
            strokeOpacity={0.95}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={liveLength}
            animatedProps={weftProps}
          />
        </Svg>

        {pillGone ? null : interactive ? (
          <Pressable
            ref={faceRef}
            onPress={() => tap(false)}
            disabled={sealed || !canSeal || busy}
            style={({ pressed }) => [!canSeal && !sealed && styles.disabled, pressed && canSeal && styles.pillPressed]}
            accessible={!sealed}
            accessibilityElementsHidden={sealed}
            importantForAccessibility={sealed ? 'no-hide-descendants' : 'auto'}
            accessibilityRole="button"
            accessibilityLabel={face === 'confirm' ? 'Confirm seal' : "Seal today's reading"}
            accessibilityHint={face === 'confirm' ? 'Seals today’s reading. Cancel is below.' : undefined}
            accessibilityState={{ disabled: !canSeal || busy, busy }}
          >
            <Animated.View
              style={[styles.pill, { backgroundColor: palette.paper }, pillStyle, confirming && styles.pillArmed]}
              pointerEvents={sealed ? 'none' : 'auto'}
            >
              {pillBody}
            </Animated.View>
          </Pressable>
        ) : (
          <GestureDetector gesture={composed}>
            <Animated.View
              style={[styles.pill, { backgroundColor: palette.paper }, pillStyle, !canSeal && !sealed && styles.disabled]}
              // An accessible target of its own: its activate action (TalkBack, a keyboard) seals directly.
              // Once sealed it is only fading out: a screen reader finds "Sealed", not a seal to press.
              accessible={!sealed}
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
              {pillBody}
            </Animated.View>
          </GestureDetector>
        )}

        {sealed ? (
          <Animated.View style={[styles.sealedWrap, { backgroundColor: palette.paper }, sealedStyle]} pointerEvents="none">
            <Text style={[styles.sealedLabel, { color: accent }]}>{typeof dayLabel === 'number' ? `Sealed · day ${dayLabel}` : 'Sealed'}</Text>
          </Animated.View>
        ) : null}
      </View>

      {!sealed && !canSeal ? <Text style={[styles.note, { color: palette.muted }]}>{floorNote}</Text> : null}
      {!sealed && cancelled && !error ? (
        <Text style={[styles.note, { color: palette.muted }]} accessibilityLiveRegion="polite">
          Released early. Nothing was sealed.
        </Text>
      ) : null}
      {!sealed && error ? (
        <Text style={[styles.note, { color: palette.ink }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      {/* Two taps: room for Cancel is kept under the face, so the confirmation stays under the finger.
          Idle, it is a plain spacer of the same height: no control, so no touch, speech or keyboard stop. */}
      {!sealed && sealGesture === 'two' ? (
        armed ? (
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
    </View>
  );
}

const styles = StyleSheet.create({
  zone: {
    alignItems: 'stretch',
    marginTop: tokens.space[4],
  },
  row: {
    height: ROW_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  pill: {
    minHeight: 48,
    paddingHorizontal: tokens.space[6],
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillPressed: {
    transform: [{ scale: 0.985 }],
  },
  pillLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 14,
  },
  disabled: {
    opacity: 0.4,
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
    textAlign: 'center',
    marginTop: 4,
  },
  pillArmed: {
    borderWidth: 2,
  },
  cancelSlot: {
    minHeight: tokens.control.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancel: {
    alignSelf: 'center',
  },

});

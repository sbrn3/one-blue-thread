import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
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
import { useHoldGesture } from '../ui/holdGesture';
import { tokens } from '../ui/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// The seal is the fell line, made a thing you press: a thread run across the
// page at the edge between what is read and what is not. Holding draws the weft
// along it and pulls it taut; releasing early pulls it back out. Same gesture,
// same timings, same shared value — only the mark changes. The rail's fell
// meets this line (ThreadRail), so the page and the rail read as one object.
const ROW_H = 84;
const LINE_X0 = 13; // the rail's centre, so the line leaves the rail
const SCROLL_PAD_LEFT = 30; // Flow's ScrollView paddingLeft; the row bleeds back over it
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
   */
  onSeal: () => Promise<boolean> | void;
  onHoldCancel: () => void;
  onScrollLock: (locked: boolean) => void;
  /** §14 E1, applied: 'tap' renders the pressable pill unconditionally, independent of accessibility state. Defaults to 'hold'. */
  sealMode?: 'hold' | 'tap';
  /** §14 E4, applied — the completion floor: whether today's reading has met the bar to seal yet. Defaults to true (no gate) when omitted. */
  canSeal?: boolean;
  /** §14 E4, applied — which floor is active, so the helper text names the actual bar ("Read to the end" vs "Start reading"). Defaults to 'full_chapter'. */
  floor?: 'full_chapter' | 'one_verse';
  /** Day number shown on the sealed line ("Sealed · day 12"); null when the day count is hidden. */
  dayLabel?: number | null;
  /** Content-Y of the seal line's centre, so the rail's fell can lock onto it. */
  onLineLayout?: (contentY: number) => void;
  /** A seal is being committed: every route to seal waits (S14). */
  busy?: boolean;
  /** Why the last seal failed, announced under the line; null when it did not. */
  error?: string | null;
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
  sealMode = 'hold',
  canSeal = true,
  floor = 'full_chapter',
  dayLabel = null,
  onLineLayout,
  busy = false,
  error = null,
}: SealZoneProps) {
  // The reading light (S11b): the line, the pill and its label take the palette.
  const { palette } = useAppearance();
  const { ink, accent } = palette;
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);
  const [twoTapArmed, setTwoTapArmed] = useState(false);
  // S14: the hold says it is running, and an early release says nothing was sealed.
  const [holding, setHolding] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const ringProgress = useSharedValue(sealed ? 1 : 0);
  const sealFade = useSharedValue(sealed ? 1 : 0);

  useEffect(() => {
    if (sealed) {
      setTwoTapArmed(false);
      setCancelled(false);
    }
  }, [sealed]);

  // A plain tap seals whenever the pill is a button, so "Hold" would be wrong there.
  const interactive = sealMode === 'tap' || screenReaderEnabled || reducedMotion;
  const helperText = busy
    ? 'Sealing…'
    : canSeal
      ? interactive
        ? 'Tap to seal'
        : holding
          ? 'Keep holding…'
          : 'Hold to seal'
      : floor === 'one_verse'
        ? 'Start reading to seal'
        : 'Read to the end to seal';
  // §14 E4 — the floor, said in words under the line rather than only by a dimmed pill.
  const floorNote = floor === 'one_verse' ? 'The seal opens once you start reading.' : 'The seal opens when you reach the last verse.';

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
  const triggerSuccess = () => {
    // A refused hold must not leave the line drawn.
    if (firing.current || sealed || busy || !canSeal) {
      if (!sealed) unwind();
      return;
    }
    firing.current = true;
    setCancelled(false);
    Promise.resolve(onSeal())
      .then((ok) => {
        if (ok === false) unwind();
        else void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      })
      .catch(unwind)
      .finally(() => {
        firing.current = false;
      });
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
        triggerSuccess();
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
  // already, and swap the pill for the day label. Unsealed (a new day) resets.
  useEffect(() => {
    if (sealed) {
      if (reducedMotion) {
        ringProgress.value = 1;
        sealFade.value = 1;
      } else {
        ringProgress.value = withTiming(1, { duration: SETTLE_MS });
        sealFade.value = withTiming(1, { duration: FADE_MS });
      }
    } else {
      cancelAnimation(ringProgress);
      ringProgress.value = 0;
      sealFade.value = 0;
    }
  }, [sealed, reducedMotion, ringProgress, sealFade]);

  const pillStyle = useAnimatedStyle(() => {
    const holding = ringProgress.value > 0 && sealFade.value === 0;
    return {
      opacity: 1 - sealFade.value,
      borderColor: holding ? accent : ink,
      transform: [{ scale: holding ? 0.985 : 1 }],
    };
  }, [accent, ink]);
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

        {interactive ? (
          <Pressable
            onPress={triggerSuccess}
            disabled={sealed || !canSeal || busy}
            style={({ pressed }) => [!canSeal && styles.disabled, pressed && canSeal && styles.pillPressed]}
            accessibilityRole="button"
            accessibilityLabel="Seal today's reading"
            accessibilityState={{ disabled: !canSeal || busy, busy }}
          >
            <Animated.View style={[styles.pill, { backgroundColor: palette.paper }, pillStyle]} pointerEvents={sealed ? 'none' : 'auto'}>
              {pillBody}
            </Animated.View>
          </Pressable>
        ) : (
          <GestureDetector gesture={composed}>
            <Animated.View
              style={[styles.pill, { backgroundColor: palette.paper }, pillStyle, !canSeal && styles.disabled]}
              // An accessible target of its own: its activate action opens the two-tap confirm.
              accessible
              accessibilityRole="button"
              accessibilityLabel="Seal today's reading"
              accessibilityHint="Hold until the thread is drawn across, or use two taps."
              accessibilityState={{ disabled: !canSeal || busy, busy }}
              accessibilityActions={[{ name: 'activate' }]}
              onAccessibilityAction={() => {
                if (canSeal && !busy) setTwoTapArmed(true);
              }}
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

      {!sealed && !interactive ? (
        !twoTapArmed ? (
          <ActionButton
            label="Use two taps instead"
            variant="link"
            onPress={() => setTwoTapArmed(true)}
            disabled={!canSeal || busy}
            style={styles.twoTapLink}
          />
        ) : (
          <View style={styles.twoTapConfirmRow}>
            <ActionButton
              label="Seal today"
              onPress={() => {
                setTwoTapArmed(false);
                triggerSuccess();
              }}
              disabled={!canSeal || busy}
              busy={busy}
            />
            <ActionButton label="Cancel" variant="secondary" onPress={() => setTwoTapArmed(false)} />
          </View>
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
    marginLeft: -SCROLL_PAD_LEFT,
    paddingLeft: SCROLL_PAD_LEFT, // keeps the pill centred on the text column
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
  twoTapLink: {
    alignSelf: 'center',
    marginTop: 4,
  },
  twoTapConfirmRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 8,
  },
});

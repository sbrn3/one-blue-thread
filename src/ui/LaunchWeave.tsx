import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppearance } from './Appearance';
import { ActionButton } from './controls';
import { amountOf, launchBox, type FlightState } from './flight';
import { useMotion } from './motion';
import { SwallowFlight, useFlightColours, useThreadProgress, type FlightValues } from './SwallowFlight';
import { releaseSplash } from '../startup/splash';
import { mark } from '../startup/timing';
import { tokens } from './tokens';

/** The watchdog: past this, still loading, Retry is offered (motion or not). */
const STALL_MS = 14000;
/** The status line waits this long, so a quick start never flashes words (mockup `drawWait`). */
const SPEAK_AFTER_MS = 400;
/** Without the drawing, the words are the only sign, so they come sooner. */
const SPEAK_PLAIN_MS = 150;

/** One line per real step: finding, opening, preparing (mockup `stageLabels`). */
const STATUS = ['Finding your place…', 'Opening the chapter…', 'Preparing the page…'] as const;
const STALLED = 'This is taking longer than expected.';

interface LaunchWeaveProps {
  /** The window: the drawing is centred where the splash's mark was. */
  width: number;
  height: number;
  /** True once the real session load has resolved: the launch gives way at once. */
  done: boolean;
  /** Called as soon as `done` is true, so the caller can unmount this. No minimum duration. */
  onDismissed: () => void;
  /** Offered only once the launch has run past STALL_MS while still loading. */
  onRetry: () => void;
  /** The flight clock and the line, owned by Flow so the departing image can carry them on. */
  flight: FlightValues;
  /** The latest real loading step of the current attempt (session.load's observer). */
  stage: FlightState;
  /** Read is the visible tab: the flight clock only runs while it is seen. */
  active: boolean;
}

/**
 * The launch state (page-transitions S04): the ink swallow lifts from the #94
 * splash mark and carries its blue thread from one real loading step to the
 * next. The line moves only when the load does; the wings and the free thread
 * keep moving while a step holds. Ready releases at once, with no minimum
 * duration; a failed load is replaced by Flow's error state. The splash is
 * released on the first frame, the watchdog offers Retry past STALL_MS whatever
 * the motion setting, reduced motion draws one still pose with discrete marks,
 * and with artwork hidden the status line alone remains.
 */
export function LaunchWeave({ width, height, done, onDismissed, onRetry, flight, stage, active }: LaunchWeaveProps) {
  const { reduced: reducedMotion } = useMotion();
  const { artwork } = useAppearance();
  const colours = useFlightColours();
  const [speaking, setSpeaking] = useState(reducedMotion);
  const [stalled, setStalled] = useState(false);

  useThreadProgress(flight.progress, amountOf(stage), reducedMotion, stage.attempt);

  useEffect(() => {
    // Approximately the launch's first painted frame (startup timing).
    const frame = requestAnimationFrame(() => {
      mark('weaveFirstFrame');
      releaseSplash();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // The watchdog runs under reduced motion too: loading never hides Retry. Each
  // attempt arms its own: a Retry clears the stall, so the new attempt's steps
  // show and are announced again, and offers Retry again only if it stalls.
  useEffect(() => {
    setStalled(false);
    const stall = setTimeout(() => setStalled(true), STALL_MS);
    return () => clearTimeout(stall);
  }, [stage.attempt]);

  useEffect(() => {
    if (reducedMotion) {
      setSpeaking(true);
      return;
    }
    const speak = setTimeout(() => setSpeaking(true), artwork ? SPEAK_AFTER_MS : SPEAK_PLAIN_MS);
    return () => clearTimeout(speak);
  }, [reducedMotion, artwork]);

  useEffect(() => {
    if (done) onDismissed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  // One polite status: the current step only, so a skipped step is never spoken.
  const status = stalled && !done ? STALLED : speaking ? STATUS[Math.min(stage.stop, STATUS.length - 1)] : '';
  const box = launchBox(width, height);
  const words = artwork ? { top: box.status } : { top: Math.max(0, height / 2 - STATUS_LINE) };

  return (
    <View style={[styles.wrap, { backgroundColor: colours.ground }]}>
      {artwork ? (
        <View style={[styles.art, { top: box.top, left: box.left }]} pointerEvents="none">
          <SwallowFlight values={flight} width={box.width} still={reducedMotion} active={active} />
        </View>
      ) : null}
      <View style={[styles.words, words]}>
        <Text style={[styles.status, { color: colours.muted }]} accessibilityRole="text" accessibilityLiveRegion="polite">
          {status}
        </Text>
        {stalled && !done ? <ActionButton label="Retry" onPress={onRetry} /> : null}
      </View>
    </View>
  );
}

/** The status line's height: italic Newsreader Display 21 on 1.5 (mockup `#loadStatus`). */
const STATUS_LINE = 32;

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
  },
  art: {
    position: 'absolute',
  },
  words: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: tokens.space[4],
    gap: tokens.space[3],
  },
  status: {
    minHeight: STATUS_LINE,
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '400',
    fontStyle: 'italic',
    fontSize: 21,
    lineHeight: 31.5,
    textAlign: 'center',
  },
});

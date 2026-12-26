// The seal's drawing: the shipped ink swallow carrying its blue thread along a
// fine guide above the action (docs/plans/seal-flow S02, plates B02–B11, E01–E04).
// Presentational only: no words, no touch, hidden from TalkBack (the action
// around it carries the one label). It follows the hold's own progress, a
// shared value useHoldGesture animates on the UI thread: no clock, no timer
// and no state write per frame here. Under reduced motion the hold never runs,
// so the drawing rests in its first pose. With artwork off it is not mounted.
import { memo } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedProps, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppearance } from '../ui/Appearance';
import { swallowPaths } from '../ui/flight';
import { SwallowBird } from '../ui/SwallowFlight';
import { tokens } from '../ui/tokens';
import { SEAL_GUIDE, SEAL_THREAD_W, SEAL_VIEW_H, SEAL_VIEW_W, sealPose, sealThreadPath } from './sealFlightMath';

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface SealFlightProps {
  /** The hold's progress, 0..1 (SealZone's shared value). */
  progress: SharedValue<number>;
  /** The drawing's width in points; its height follows the 760 × 267 box. */
  width: number;
  /** Disabled or saving: the drawing stands back with the face (B01, B10). */
  dim: boolean;
}

// Memoised with stable props, so a parent's re-render never re-sends the
// mount-time animated props over the live frame (page-transitions S01 fix 1).
export const SealFlight = memo(function SealFlight({ progress, width, dim }: SealFlightProps) {
  const { palette, resolved } = useAppearance();
  const thread = resolved === 'night' ? tokens.passage.thread.night : tokens.passage.thread.day;

  const frame = useDerivedValue(() => {
    const p = sealPose(progress.value);
    return { s: swallowPaths(p), th: sealThreadPath(p, progress.value) };
  });
  const threadProps = useAnimatedProps(() => ({ d: frame.value.th }));

  if (width <= 0) return null;
  const { x0, x1, y, stroke, endR } = SEAL_GUIDE;
  return (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={dim ? { opacity: 0.6 } : undefined}
    >
      <Svg width={width} height={(width * SEAL_VIEW_H) / SEAL_VIEW_W} viewBox={`0 0 ${SEAL_VIEW_W} ${SEAL_VIEW_H}`}>
        <Path d={`M${x0} ${y}H${x1}`} stroke={palette.rule} strokeWidth={stroke} fill="none" />
        <Circle cx={x0} cy={y} r={endR} fill={thread} />
        <Circle cx={x1} cy={y} r={endR} fill={palette.paper} stroke={palette.edge} strokeWidth={stroke} />
        <AnimatedPath animatedProps={threadProps} stroke={thread} strokeWidth={SEAL_THREAD_W} strokeLinecap="round" fill="none" />
        <SwallowBird frame={frame} ink={palette.ink} ground={palette.paper} />
      </Svg>
    </View>
  );
});

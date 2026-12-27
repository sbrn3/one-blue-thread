import { createContext, useContext, useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import { Easing, useReducedMotion, withTiming } from 'react-native-reanimated';
import { motionMs, type MotionKey } from './motionTiming';
import { liveSetting } from './pageMotion';

export type EasingName = 'linear' | 'inOutCubic' | 'outCubic' | 'inCubic';

/**
 * The app's four easings. No spring and no bounce: see tokens.motion.
 * A worklet, because animation callbacks run on the UI thread and call it there
 * (Cloth's beat). A plain function called from the UI thread throws and takes
 * the whole React instance down: v0.13.0 went blank white on every seal.
 */
export function easing(name: EasingName) {
  'worklet';
  switch (name) {
    case 'linear':
      return Easing.linear;
    case 'inOutCubic':
      return Easing.inOut(Easing.cubic);
    case 'outCubic':
      return Easing.out(Easing.cubic);
    case 'inCubic':
      return Easing.in(Easing.cubic);
  }
}

/**
 * The reader's own "reduce motion" choice, kept locally and off by default.
 * The owner of the persisted setting wraps the app in
 * `<MotionPreference.Provider value={reduce}>`; with no provider it is false
 * and only the OS setting applies.
 */
export const MotionPreference = createContext(false);

/**
 * The OS reduce-motion flag, live (page-transitions S01). Reanimated's hook
 * reads it once at launch; this follows a change made while the app is open.
 * Every useMotion shares one AccessibilityInfo listener, removed with the last
 * one, and a late first read never overrides a newer change (pageMotion.ts).
 */
export const osMotion = liveSetting({
  read: () => AccessibilityInfo.isReduceMotionEnabled(),
  listen: (fn) => AccessibilityInfo.addEventListener('reduceMotionChanged', fn),
});

/**
 * `reduced` is true when either the OS or the reader asks for less motion.
 * `ms(key)` is the token's duration, or 0 when reduced. `to(target, key)`
 * animates a shared value there, or, when reduced, is the final pose itself, so
 * a preference changing mid-animation leaves the value at rest where it ends.
 */
export function useMotion() {
  // Seeded by the launch-time value until the live flag has been read.
  const seed = useReducedMotion();
  const live = useSyncExternalStore(osMotion.subscribe, osMotion.get);
  const osReduced = live ?? seed;
  const localReduced = useContext(MotionPreference);
  const reduced = osReduced || localReduced;
  return {
    reduced,
    osReduced,
    localReduced,
    ms: (key: MotionKey) => motionMs(key, reduced),
    to: (target: number, key: MotionKey, ease: EasingName = 'inOutCubic') =>
      reduced ? target : withTiming(target, { duration: motionMs(key, reduced), easing: easing(ease) }),
  };
}

import { StatusBar } from 'expo-status-bar';
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, useWindowDimensions, type Text, type View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { easing, useMotion } from './motion';
import { focusOn } from './Page';
import { useReaderPalette } from './readerPalette';
import { tokens } from './tokens';

interface SheetProps {
  visible: boolean;
  /** Android back. The owner decides what it means (close, or step back a screen). */
  onRequestClose: () => void;
  onShow?: () => void;
  children: ReactNode;
  /** Screen-reader focus moves here once the sheet is shown (usually its header). */
  initialFocusRef?: RefObject<View | Text | null>;
  /** And back here once it has gone (usually the control that opened it). */
  returnFocusRef?: RefObject<View | Text | null>;
  /**
   * The status-bar icons over the sheet's ground. Left out: light icons only
   * where the sheet sits on the reader under Night light, dark everywhere else.
   */
  statusBar?: 'light' | 'dark';
}

/**
 * A full-screen sheet that rises from the bottom and falls away again
 * (docs/plans/reading-screen-and-motion, S04: F5).
 *
 * The device audit found the opaque sheets (history, memory, a past chapter, the
 * dictionary) appearing within a frame: Android's own `animationType='slide'`
 * gave them no visible slide, while the transparent knot sheet did slide. So the
 * Modal here is transparent with no animation of its own, and Reanimated moves
 * the content on the UI thread. Every full-screen sheet now enters and leaves
 * the same way, whatever the window does.
 *
 * Closing keeps the Modal up until the fall finishes, drawing the last children
 * it was given while visible, so an owner can clear its state on close.
 * Reduce motion: shown and hidden at once.
 *
 * interface-audit S02: one sheet is the host for its context; deeper screens
 * are routes inside it, never a second sheet (test/ui-contracts.test.ts). Android
 * delivers hardware Back to the topmost window, so Back reaches the open sheet's
 * owner; while the sheet is falling away it is already closed, and Back is
 * ignored rather than closing whatever it was on top of twice. The Modal hides
 * the page behind it from touch and from screen readers. It is a separate
 * Android window, so it carries its own gesture root (as the knot does), and
 * its own status-bar style: without one Android draws white icons on the
 * cream paper (edition-fidelity-complete S04).
 */
export function Sheet({ visible, onRequestClose, onShow, children, initialFocusRef, returnFocusRef, statusBar }: SheetProps) {
  const reader = useReaderPalette();
  const icons = statusBar ?? (reader === tokens.light.palette.night ? 'light' : 'dark');
  const { reduced, ms } = useMotion();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const shown = useRef(children);
  if (visible) shown.current = children;
  // 0 = in place, 1 = a full window height below.
  const offset = useSharedValue(visible ? 0 : 1);
  const wasMounted = useRef(mounted);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      if (reduced) offset.value = 0;
      else offset.value = withTiming(0, { duration: ms('sheetInMs'), easing: easing('outCubic') });
    } else if (reduced) {
      offset.value = 1;
      setMounted(false);
    } else {
      offset.value = withTiming(1, { duration: ms('sheetOutMs'), easing: easing('inCubic') }, (done) => {
        if (done) runOnJS(setMounted)(false);
      });
    }
    // ms is rebuilt each render; reduced is what it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reduced, offset]);

  // Focus returns to the opener once the sheet has actually gone.
  useEffect(() => {
    if (wasMounted.current && !mounted) focusOn(returnFocusRef);
    wasMounted.current = mounted;
  }, [mounted, returnFocusRef]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value * height }] }));

  const requestClose = () => {
    if (!visible) return;
    onRequestClose();
  };

  const show = () => {
    onShow?.();
    focusOn(initialFocusRef);
  };

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={requestClose} onShow={show}>
      <GestureHandlerRootView style={styles.fill}>
        <StatusBar style={icons} />
        <Animated.View style={[styles.fill, style]} accessibilityViewIsModal>
          {shown.current}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});

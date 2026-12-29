import { StatusBar } from 'expo-status-bar';
import {
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BackHandler, Modal, StyleSheet, View, useWindowDimensions, type Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { easing, useMotion } from './motion';
import { focusOn } from './Page';
import { PaneFocus, usePaneFocusable } from './paneFocus';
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
  /**
   * tapestry-art S09 freeze 2: present inside the app's own window (through
   * the nearest SheetHost) instead of a separate Android window. Same look,
   * slide, Back and focus behaviour; see InTreeSheet.
   */
  inTree?: boolean;
  /**
   * fidelity (plate screen-choose): an in-tree sheet that rises only as high
   * as its content (at most `PARTIAL_MAX` of the window) over a dimmed screen,
   * whose top stays in view. A tap on the dimmed part closes it, as Back does.
   * The owner paints the sheet's own ground. In-tree only.
   */
  partial?: boolean;
  /**
   * study-notes S01: an in-tree sheet docked over a live page. No scrim, the
   * page behind keeps its touches, its screen-reader access and its keyboard
   * focus (the host does not count it as covering); the sheet rises only as
   * high as its content, at most `DOCKED_MAX` of the window. Hardware Back
   * still reaches it first. It may switch to a full sheet (false) and back while
   * open, without remounting. In-tree only.
   */
  docked?: boolean;
  /** Optional override for the docked sheet's height cap as a share of window height (defaults to `DOCKED_MAX`). */
  maxHeightRatio?: number;
}

/** The tallest a partial sheet grows, as a share of the window height. */
export const PARTIAL_MAX = 0.8;
/** The tallest a docked sheet grows, as a share of the window height (study-notes: Sizes). */
export const DOCKED_MAX = 0.6;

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
 * are routes inside it, never a second sheet (test/uiContracts.test.ts). Android
 * delivers hardware Back to the topmost window, so Back reaches the open sheet's
 * owner; while the sheet is falling away it is already closed, and Back is
 * ignored rather than closing whatever it was on top of twice. The Modal hides
 * the page behind it from touch and from screen readers. It is a separate
 * Android window, so it carries its own gesture root (as the knot does), and
 * its own status-bar style: without one Android draws white icons on the
 * cream paper (edition-fidelity-complete S04).
 */
export function Sheet(props: SheetProps) {
  return props.inTree ? <InTreeSheet {...props} /> : <WindowSheet {...props} />;
}

function WindowSheet({ visible, onRequestClose, onShow, children, initialFocusRef, returnFocusRef, statusBar }: SheetProps) {
  const reader = useReaderPalette();
  const icons = statusBar ?? (reader === tokens.light.palette.night ? 'light' : 'dark');
  const { reduced, ms } = useMotion();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const shown = useRef(children);
  if (visible) shown.current = children;
  // In place and at rest (see the note above styles.inPlace).
  const [risen, setRisen] = useState(visible);
  // 0 = in place, 1 = a full window height below.
  const offset = useSharedValue(visible ? 0 : 1);
  const wasMounted = useRef(mounted);

  const fallen = useCallback(() => {
    setMounted(false);
    setRisen(false);
  }, []);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      if (reduced) {
        offset.value = 0;
        setRisen(true);
      } else {
        offset.value = withTiming(0, { duration: ms('sheetInMs'), easing: easing('outCubic') }, (done) => {
          if (done) runOnJS(setRisen)(true);
        });
      }
    } else if (reduced) {
      offset.value = 1;
      setMounted(false);
      setRisen(false);
    } else {
      offset.value = withTiming(1, { duration: ms('sheetOutMs'), easing: easing('inCubic') }, (done) => {
        if (done) runOnJS(fallen)();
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
        <Animated.View style={[styles.fill, style, risen ? styles.inPlace : null]} accessibilityViewIsModal>
          {shown.current}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// In-tree sheets (tapestry-art S09 freeze 2).
//
// On the Android emulator the seal's offer sheet, a transparent RN Modal,
// opened its own window just as the journal's Skia surface was being set up;
// the window came up blank, kept input focus, and the app stopped drawing. An
// in-tree sheet is drawn by the app's own window instead: the owner renders
// <Sheet inTree> wherever it likes, and the nearest <SheetHost> (EditionRoot,
// above the panes and tab ribbon) draws it as an absolute-fill layer over the
// whole screen. While one is up, what is behind is hidden from screen readers
// and from touch, and hardware Back goes to the sheet first (BackHandler runs
// the newest listener first). study-notes S01: a docked layer is the exception:
// it covers nothing, so what is behind keeps touch, screen readers and focus.

interface SheetHostApi {
  /** `covers`: false for a docked layer, which leaves the page behind live. */
  set(id: string, node: ReactNode | null, covers?: boolean): void;
}
interface HostLayer {
  node: ReactNode;
  covers: boolean;
}
const SheetHostContext = createContext<SheetHostApi | null>(null);
// study-notes S01 (device check, TalkBack): a docked sheet is up. Its sheet sits over the
// tab ribbon, so the shell hides the ribbon from screen readers and keyboard while it is.
const DockedSheetOpen = createContext(false);

/** True while a docked in-tree sheet is up (it covers the bottom of the screen, the tabs included). */
export function useDockedSheetOpen(): boolean {
  return useContext(DockedSheetOpen);
}

/** Hosts in-tree sheets over `children` (the whole screen). */
export function SheetHost({ children }: { children: ReactNode }) {
  const [layers, setLayers] = useState<ReadonlyMap<string, HostLayer>>(() => new Map());
  const set = useCallback((id: string, node: ReactNode | null, covers = true) => {
    setLayers((prev) => {
      if (node === null && !prev.has(id)) return prev;
      const next = new Map(prev);
      if (node === null) next.delete(id);
      else next.set(id, { node, covers });
      return next;
    });
  }, []);
  const api = useMemo(() => ({ set }), [set]);
  // study-notes S01: only a layer that blocks the page covers it; a docked one does not.
  const covered = [...layers.values()].some((layer) => layer.covers);
  const docked = [...layers.values()].some((layer) => !layer.covers);
  // small-bugs S03 (issue 128): importantForAccessibility hides what is behind from TalkBack
  // only; its keyboard (Tab) focus goes through PaneFocus. The sheet layers keep `outer`.
  const outer = usePaneFocusable();
  return (
    <SheetHostContext.Provider value={api}>
      <View style={styles.fill}>
        <View
          style={styles.fill}
          collapsable={false}
          importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
          accessibilityElementsHidden={covered}
        >
          <DockedSheetOpen.Provider value={docked}>
            <PaneFocus.Provider value={outer && !covered}>{children}</PaneFocus.Provider>
          </DockedSheetOpen.Provider>
        </View>
        {[...layers].map(([id, layer]) => (
          // Not flattened away: this layer is what catches touches meant for the page behind.
          // A docked layer passes them through to the page, outside its own sheet.
          <View key={id} style={StyleSheet.absoluteFill} collapsable={false} pointerEvents={layer.covers ? 'auto' : 'box-none'}>
            {layer.node}
          </View>
        ))}
      </View>
    </SheetHostContext.Provider>
  );
}

function InTreeSheet({ visible, onRequestClose, onShow, children, initialFocusRef, returnFocusRef, statusBar, partial = false, maxHeightRatio, docked = false }: SheetProps) {
  const reader = useReaderPalette();
  const icons = statusBar ?? (reader === tokens.light.palette.night ? 'light' : 'dark');
  const { reduced, ms } = useMotion();
  const { height } = useWindowDimensions();
  const host = useContext(SheetHostContext);
  const id = useId();
  const [mounted, setMounted] = useState(visible);
  const shown = useRef(children);
  if (visible) shown.current = children;
  // In place and at rest (see the note above styles.inPlace).
  const [risen, setRisen] = useState(visible);
  const offset = useSharedValue(visible ? 0 : 1);
  // False at first, so a sheet that mounts already visible still announces itself.
  const wasMounted = useRef(false);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const closeRef = useRef(onRequestClose);
  closeRef.current = onRequestClose;

  const fallen = useCallback(() => {
    setMounted(false);
    setRisen(false);
  }, []);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      if (reduced) {
        offset.value = 0;
        setRisen(true);
      } else {
        offset.value = withTiming(0, { duration: ms('sheetInMs'), easing: easing('outCubic') }, (done) => {
          if (done) runOnJS(setRisen)(true);
        });
      }
    } else if (reduced) {
      offset.value = 1;
      setMounted(false);
      setRisen(false);
    } else {
      offset.value = withTiming(1, { duration: ms('sheetOutMs'), easing: easing('inCubic') }, (done) => {
        if (done) runOnJS(fallen)();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reduced, offset]);

  // Shown: the owner hears it and screen-reader focus moves in (a frame later,
  // once the layer is laid out). Gone: focus returns to the opener.
  useEffect(() => {
    if (mounted && !wasMounted.current) {
      const frame = requestAnimationFrame(() => {
        onShow?.();
        focusOn(initialFocusRef);
      });
      wasMounted.current = mounted;
      return () => cancelAnimationFrame(frame);
    }
    if (wasMounted.current && !mounted) focusOn(returnFocusRef);
    wasMounted.current = mounted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  // Hardware Back reaches the open sheet before the routes; while it is falling
  // away Back is swallowed, never passed to what it was on top of.
  useEffect(() => {
    if (!mounted) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (visibleRef.current) closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, [mounted]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value * height }] }));
  // The dimming comes and goes with the sheet (risen: held fully dimmed in React, as inPlace is).
  const dim = useAnimatedStyle(() => ({ opacity: 1 - offset.value }));

  const layer = mounted ? (
    docked && !partial ? (
      // study-notes S01: docked over the live page. One tree whether docked or full,
      // so switching between them keeps the sheet's own state and its layer.
      <View style={styles.fill} collapsable={false} pointerEvents="box-none">
        <StatusBar style={icons} />
        <Animated.View style={[styles.partial, { maxHeight: height * (maxHeightRatio ?? DOCKED_MAX) }, style, risen ? styles.inPlace : null]}>
          {shown.current}
        </Animated.View>
      </View>
    ) : partial ? (
      <View style={styles.fill} collapsable={false} accessibilityViewIsModal>
        <StatusBar style={icons} />
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.scrim, dim, risen ? styles.dimmed : null]}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          onStartShouldSetResponder={() => true}
          onResponderRelease={() => {
            if (visibleRef.current) closeRef.current();
          }}
        />
        <Animated.View style={[styles.partial, { maxHeight: height * PARTIAL_MAX }, style, risen ? styles.inPlace : null]}>
          {shown.current}
        </Animated.View>
      </View>
    ) : (
      <View style={styles.fill} collapsable={false} accessibilityViewIsModal>
        <StatusBar style={icons} />
        <Animated.View style={[styles.fill, style, risen ? styles.inPlace : null]}>{shown.current}</Animated.View>
      </View>
    )
  ) : null;

  // Hand the layer to the host on every render, so it always draws the latest children.
  useLayoutEffect(() => {
    host?.set(id, layer, !(docked && !partial));
  });
  useLayoutEffect(() => () => host?.set(id, null), [host, id]);

  // No host (a screen outside EditionRoot): cover the owner's own box instead.
  if (host || !layer) return null;
  return (
    <View style={StyleSheet.absoluteFill} collapsable={false} pointerEvents={docked && !partial ? 'box-none' : 'auto'}>
      {layer}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // tapestry-art S09 freeze 3: a risen sheet's resting place is a plain React
  // style, not only the Reanimated value. Reanimated keeps an animation's last
  // props in a registry that JS polls every 500 ms and drops after 2 s; when the
  // JS thread is busy longer than that (the offer's thumbnail rasters on the
  // emulator), the drop happens before the props are synced back to React, and
  // the next commit inside the sheet (a thumbnail filling in) restores the
  // initial translateY: the sheet vanishes below the screen while its layer
  // still takes every touch and Back. Kept through the fall; cleared on unmount.
  inPlace: { transform: [{ translateY: 0 }] },
  // A partial sheet: anchored to the bottom over the dimmed screen.
  partial: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  scrim: { backgroundColor: tokens.color.scrim },
  dimmed: { opacity: 1 },
});

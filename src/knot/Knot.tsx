import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Line, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WeaveZone } from '../flow/WeaveZone';
import { deriveBolt, finishedBookWindow } from '../flow/bolt';
import { bundledChapterCount } from '../text';
import { getSupportSummary, hasSupportAttention } from '../support/diagnostics';
import type { Services } from '../services';
import { useSealRehearsal } from '../state/sealRehearsal';
import { closedSettings, reduceSettings, type SettingsPage } from '../state/navigation';
import { useAppearance } from '../ui/Appearance';
import { ActionBar, focusOn, PageHeader } from '../ui/Page';
import { ActionButton } from '../ui/controls';
import { fellLinePath, fellLinePoints } from '../ui/fellLine';
import { easing, useMotion } from '../ui/motion';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens, type LightChoice } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  devRow: { borderTopColor: p.rule },
  button: { borderColor: p.edge, backgroundColor: p.soft },
  buttonBadge: { backgroundColor: p.mark },
  sheet: { backgroundColor: p.paper },
  close: { color: p.muted },
  pausedBanner: { backgroundColor: p.soft },
  pausedText: { color: p.muted },
  resumeLabel: { color: p.accent },
  icon: p.ink,
  warp: p.rule,
  accent: p.accent,
}));
import { KnotIcon } from './KnotIcon';
import { SETTINGS_TITLE, SettingsIndex, SettingsPageBody } from './MoreSection';

interface KnotProps {
  services: Services;
  /** The logical day (4 AM boundary), from the host: it moves on at a live day change. */
  day: string;
  /** The reader switched translation — App.tsx rebuilds services so it takes effect. */
  onTranslationChanged: () => void;
  /** A restore replaced the data: the host locks every route until a clean reload (S15). */
  onRestored: () => void;
  /** Opens Settings at a page from elsewhere (Memory's passphrase guidance opens Safekeeping); bump `n` to ask again. */
  request?: { page: SettingsPage; n: number } | null;
}

const LIGHT_LABEL: Record<LightChoice, string> = { auto: 'Auto', dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Night' };

/**
 * §04 — the gear: Settings, reachable from Read. interface-audit S15 flattened
 * it: one modal holding a short grouped index (src/knot/MoreSection.tsx) and
 * one page at a time with Back (src/state/navigation.ts reduceSettings). The
 * sheet looks and orders itself the same every time: nothing is promoted or
 * opened for the reader; only Support carries attention and lights the gear's
 * dot. Backup state never does. History, memory and study have their own
 * destinations. A dirty page asks before Back or Close loses it, inside this
 * same modal. Appearance hands off to the reader's own sheets once this closes.
 */
export function Knot({ services, day: today, onTranslationChanged, onRestored, request }: KnotProps) {
  const t = readerTone(useReaderPalette());
  const { db, log } = services;
  const { reduced } = useMotion();
  const insets = useSafeAreaInsets();
  const appearance = useAppearance();

  const [settings, dispatch] = useReducer(reduceSettings, closedSettings);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const open = settings.open;
  const rehearsalPhase = useSealRehearsal((st) => st.phase);
  const [paused, setPaused] = useState(() => services.reminder.paused());
  useEffect(() => {
    setPaused(services.reminder.paused());
    return services.reminder.subscribe((state) => setPaused(state.paused));
  }, [services.reminder]);

  // The unravel hold (the reset page) needs the sheet's own ScrollView to get
  // out of the way for its duration, exactly like the seal's hold needs
  // Flow's — see SealZone.tsx's onScrollLock. Without this the ScrollView's
  // native responder can steal the touch mid-hold on a real device.
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const openerRef = useRef<View>(null);
  const closeRef = useRef<View>(null);
  const titleRef = useRef<Text>(null);

  // The gear's dot, readable on the reading screen with Settings closed.
  // Support problems only — backup state never raises it. Deliberately the
  // cheap hasSupportAttention() probe, reading only three meta keys and the
  // newest error row rather than building the full summary on every mount.
  const [openerAttention, setOpenerAttention] = useState(false);
  const refreshOpenerAttention = useCallback(() => {
    setOpenerAttention(hasSupportAttention(db));
  }, [db]);
  useEffect(refreshOpenerAttention, [refreshOpenerAttention]);

  // Same derivation the flow uses, on an unsealed day too. On a finishing day
  // the cloth is the finished book's (S14), never an empty one for the next.
  const bolt = useMemo(
    () => (open ? deriveBolt(db, log, today, finishedBookWindow(db, today) ?? undefined) : { book: '', sealed: [] }),
    [open, db, log, today],
  );

  // Re-read on every open — a Support-worthy error may have happened since.
  const supportSummary = useMemo(() => (open ? getSupportSummary(db) : null), [open, db]);

  // One knot_open per visit: moving between pages inside it logs nothing.
  const show = useCallback(
    (page?: SettingsPage) => {
      if (!settingsRef.current.open) log.write({ type: 'knot_open' });
      dispatch({ type: 'show', page });
    },
    [log],
  );
  useEffect(() => {
    if (request) show(request.page);
    // A request is answered once, by its number.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.n]);

  const back = useCallback(() => dispatch({ type: 'back' }), []);
  const close = useCallback(() => dispatch({ type: 'close' }), []);
  const go = useCallback((page: SettingsPage) => dispatch({ type: 'open', page }), []);
  const setDirty = useCallback((dirty: boolean) => dispatch({ type: 'dirty', dirty }), []);
  const translationChanged = useCallback(() => {
    dispatch({ type: 'changed' });
    onTranslationChanged();
  }, [onTranslationChanged]);

  // Appearance is the reader's own sheet (src/ui/Appearance.tsx). It opens once
  // this modal has closed, so it is never a second modal over this one.
  const handOff = useRef<(() => void) | null>(null);
  const toAppearance = () => {
    handOff.current = () => appearance.openPicker('type');
    close();
  };
  const toLight = () => {
    handOff.current = () => appearance.openPicker('light');
    close();
  };

  // Closed: focus back to the gear, the gear's dot re-read, any hand-off run.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    setScrollEnabled(true);
    const handle = findNodeHandle(openerRef.current);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    refreshOpenerAttention();
    const next = handOff.current;
    handOff.current = null;
    next?.();
  }, [open, refreshOpenerAttention]);

  // A new page takes focus on its title; the index returns it to the row (SettingsIndex).
  useEffect(() => {
    if (open && settings.page && settings.focus === 'heading') focusOn(titleRef);
  }, [open, settings.page, settings.focus]);

  const focusCloseControl = useCallback(() => {
    const handle = findNodeHandle(closeRef.current);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  }, []);

  const handleResume = () => {
    services.reminder.setPaused(false);
  };

  const closeButton = (
    <Pressable ref={closeRef} style={styles.closeRow} onPress={close} accessibilityRole="button" accessibilityLabel="Close">
      <Text style={[styles.close, t?.close]}>Close</Text>
    </Pressable>
  );

  return (
    <>
      <Pressable
        ref={openerRef}
        style={[styles.button, t?.button, { right: tokens.space[4] + insets.right }]}
        onPress={() => show()}
        accessibilityRole="button"
        accessibilityLabel={openerAttention ? 'Open settings — needs attention' : 'Open settings'}
      >
        <KnotIcon color={t?.icon} />
        {/* The badge appears only when something needs attention — the
            accessible name above always carries the same information in
            words, so the dot is never the sole carrier of meaning. */}
        {openerAttention && <View style={[styles.buttonBadge, t?.buttonBadge]} />}
      </Pressable>

      <Modal
        visible={open}
        animationType={reduced ? 'none' : 'slide'}
        transparent
        onRequestClose={back}
        onShow={focusCloseControl}
      >
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          {/* An Android <Modal> is a separate native window, so the app's root
              GestureHandlerRootView does not reach it: without its own here,
              ResetSection's long-press never fires. */}
          <GestureHandlerRootView style={styles.gestureRoot}>
            <View
              style={[styles.sheet, t?.sheet, settings.page ? styles.sheetPage : null, { paddingBottom: insets.bottom }]}
              accessibilityViewIsModal
            >
              <Selvedge />
              {settings.page ? (
                <PageHeader title={SETTINGS_TITLE[settings.page]} onBack={back} titleRef={titleRef} right={closeButton} />
              ) : (
                <PageHeader title="Settings" titleRef={titleRef} right={closeButton} />
              )}
              <ScrollView
                contentContainerStyle={styles.sheetContent}
                keyboardShouldPersistTaps="handled"
                scrollEnabled={scrollEnabled}
              >
                {settings.page ? (
                  <SettingsPageBody
                    page={settings.page}
                    services={services}
                    db={db}
                    log={log}
                    supportSummary={supportSummary}
                    onTranslationChanged={translationChanged}
                    onScrollLock={(locked) => setScrollEnabled(!locked)}
                    onDirty={setDirty}
                    onRestored={onRestored}
                  />
                ) : (
                  <>
                    {paused && (
                      <View style={[styles.pausedBanner, t?.pausedBanner]}>
                        <Text style={[styles.pausedText, t?.pausedText]}>Notifications are paused.</Text>
                        <Pressable onPress={handleResume} style={styles.resume} accessibilityRole="button">
                          <Text style={[styles.resumeLabel, t?.resumeLabel]}>Resume</Text>
                        </Pressable>
                      </View>
                    )}

                    <WeaveZone
                      book={bolt.book}
                      chapterCount={bundledChapterCount(bolt.book)}
                      sealed={bolt.sealed}
                      compact
                      insetX={KNOT_PAD_X * 2}
                    />
                    <HeadingWeft index={0} />

                    <SettingsIndex
                      services={services}
                      db={db}
                      supportSummary={supportSummary}
                      focus={settings.focus}
                      go={go}
                      onAppearance={toAppearance}
                      onLight={toLight}
                      lightLabel={LIGHT_LABEL[appearance.light]}
                    />

                    {/* Dev builds only: re-watch the seal's hold, animation and art
                        without sealing anything (src/state/sealRehearsal.ts). */}
                    {__DEV__ && (
                      <View style={[styles.devRow, t?.devRow]}>
                        <ActionButton
                          label={rehearsalPhase === 'off' ? 'Replay the seal (dev)' : 'Stop replaying the seal (dev)'}
                          variant="quiet"
                          accessibilityHint="Shows today's seal unsealed so the hold can be watched again. Nothing is saved."
                          onPress={() => {
                            if (rehearsalPhase === 'off') {
                              useSealRehearsal.getState().start();
                              close();
                            } else {
                              useSealRehearsal.getState().stop();
                            }
                          }}
                        />
                      </View>
                    )}
                  </>
                )}
              </ScrollView>

              {/* A dirty page asks here, in this same modal: never a second one. */}
              {settings.confirm ? (
                <ActionBar note="Discard your changes on this page?">
                  <ActionButton label="Keep editing" variant="secondary" onPress={() => dispatch({ type: 'stay' })} />
                  <ActionButton label="Discard" onPress={() => dispatch({ type: 'discard' })} />
                </ActionBar>
              ) : null}
            </View>
          </GestureHandlerRootView>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const KNOT_PAD_X = 24;

// S09 (docs/plans/reading-screen-and-motion): the knot comes off the beam.
// The sheet's top edge is a selvedge (warp ticks over one dyed thread), and as
// it opens a light weft draws under each everyday-tier row, 45 ms apart. The
// rows themselves never fade. Reduce motion: drawn still.
const SELVEDGE_H = 12;
const SELVEDGE_TICK = 8;
const HEADING_WEFT_H = 6;
const HEADING_WEFT_STAGGER_MS = 45;
// fellLine stops 16 px short of the width it is given.
const FELL_END_INSET = 16;

function Selvedge() {
  const t = readerTone(useReaderPalette());
  const [width, setWidth] = useState(0);
  const ticks = Math.max(0, Math.floor(width / SELVEDGE_TICK));
  return (
    <View
      style={styles.selvedge}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {width > 0 && (
        <Svg width={width} height={SELVEDGE_H}>
          {Array.from({ length: ticks }, (_, i) => (
            <Line
              key={i}
              x1={i * SELVEDGE_TICK + SELVEDGE_TICK / 2}
              y1={0}
              x2={i * SELVEDGE_TICK + SELVEDGE_TICK / 2}
              y2={SELVEDGE_H - 4}
              stroke={t?.warp ?? tokens.color.warp}
              strokeWidth={1}
              strokeOpacity={0.55}
            />
          ))}
          <Line x1={0} y1={SELVEDGE_H - 2.5} x2={width} y2={SELVEDGE_H - 2.5} stroke={t?.accent ?? tokens.color.thread} strokeWidth={3} />
        </Svg>
      )}
    </View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

function HeadingWeft({ index }: { index: number }) {
  const t = readerTone(useReaderPalette());
  const { reduced, ms } = useMotion();
  const [width, setWidth] = useState(0);
  const d = useMemo(() => fellLinePath(width + FELL_END_INSET, 0, 0.9, HEADING_WEFT_H / 2), [width]);
  const length = useMemo(() => {
    const pts = fellLinePoints(width + FELL_END_INSET, 0, 0.9, HEADING_WEFT_H / 2);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return Math.ceil(len) + 1;
  }, [width]);
  const drawn = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (width <= 0 || reduced) return;
    drawn.value = withDelay(
      index * HEADING_WEFT_STAGGER_MS,
      withTiming(1, { duration: ms('stitchMs'), easing: easing('outCubic') }),
    );
    // Once per open: the sheet's contents mount each time it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width > 0]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - drawn.value) }));
  return (
    <View
      style={styles.headingWeft}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {width > 0 && (
        <Svg width={width} height={HEADING_WEFT_H}>
          <AnimatedPath
            d={d}
            stroke={t?.accent ?? tokens.color.thread}
            strokeWidth={1.5}
            strokeOpacity={0.5}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={length}
            animatedProps={props}
          />
        </Svg>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  devRow: {
    borderTopWidth: 1,
    borderTopColor: tokens.color.ink15,
    paddingTop: 12,
    marginTop: 12,
    alignItems: 'flex-start',
  },
  button: {
    position: 'absolute',
    // interface-audit S15: the bottom corner of the Read pane, above the
    // ribbon, so the gear never covers the chapter opening's light, Aa and
    // settings row. `right` adds insets.right inline: a display cutout or
    // curved-edge screen can otherwise clip it (issue #30).
    bottom: tokens.space[4],
    right: tokens.space[4],
    width: tokens.control.minTarget,
    height: tokens.control.minTarget,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.color.ink15,
    // Translucent, not opaque paper, so the gear still holds its shape
    // over scripture without becoming a solid card on the reading screen.
    backgroundColor: 'rgba(244, 241, 233, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 200,
  },
  buttonBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: tokens.color.madder,
  },
  gestureRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
    backgroundColor: tokens.color.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: tokens.color.paper,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    paddingTop: 12,
  },
  // A page keeps one height while its content changes, so the sheet never jumps.
  sheetPage: { height: '85%' },
  selvedge: {
    height: SELVEDGE_H,
    marginHorizontal: 20, // clear of the sheet's rounded corners
  },
  headingWeft: {
    height: HEADING_WEFT_H,
    marginVertical: 2,
  },
  sheetContent: {
    paddingHorizontal: KNOT_PAD_X,
    paddingBottom: 40,
    gap: 4,
  },
  closeRow: {
    minHeight: tokens.control.minTarget,
    minWidth: tokens.control.minTarget,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  close: {
    fontFamily: tokens.font.mono,
    fontSize: 13,
    color: tokens.color.ink40,
  },
  pausedBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: tokens.color.ink15,
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  pausedText: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    color: tokens.color.ink60,
  },
  resume: {
    minHeight: tokens.control.minTarget,
    justifyContent: 'center',
  },
  resumeLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 13,
    color: tokens.color.thread,
  },
});

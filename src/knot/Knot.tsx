import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AppState, BackHandler, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions, type ScrollView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { getSupportSummary, hasSupportAttention } from '../support/diagnostics';
import type { Services } from '../services';
import { useSealRehearsal } from '../state/sealRehearsal';
import { closedSettings, reduceSettings, type SettingsPage } from '../state/navigation';
import { useAppearance } from '../ui/Appearance';
import { ActionBar, focusOn, Page, PageHeader } from '../ui/Page';
import { ActionButton } from '../ui/controls';
import { useMotion } from '../ui/motion';
import { PageSwap, SlideLayer, SlidePane, useWindowSlide } from '../ui/PageSlide';
import { settingsLeaves, settingsPageAt, windowDeparts } from '../ui/pageMotion';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens, type LightChoice } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  devRow: { borderTopColor: p.rule },
  pausedBanner: { backgroundColor: p.soft },
  pausedText: { color: p.muted },
  resumeLabel: { color: p.accent },
}));
import { SETTINGS_TITLE, SettingsIndex, SettingsPageBody } from './MoreSection';

interface KnotProps {
  services: Services;
  /**
   * The logical day (4 AM boundary), from the host: it moves on at a live day change.
   * Settings no longer draws the day's cloth (edition-fidelity-complete S01), so it is unread here.
   */
  day: string;
  /** The reader switched translation — App.tsx rebuilds services so it takes effect. */
  onTranslationChanged: () => void;
  /** A restore replaced the data: the host locks every route until a clean reload (S15). */
  onRestored: () => void;
  /** Opens Settings from a tab header gear or elsewhere (omit `page` for the index); bump `n` to ask again. */
  request?: { page?: SettingsPage; n: number } | null;
  /** Reports whether Support needs attention (lights the header gear dots). */
  onAttentionChange?: (attention: boolean) => void;
  /** change-book S02: Settings › Change book. Runs once this modal has closed: the host opens the Library's shelf. */
  onChangeBook: () => void;
}

/**
 * page-transitions S03: the window's own Slide. 'caller' is the screen it was
 * opened over, which never moves (it is another window); 'window' is this one,
 * arriving from the right edge and leaving the same way.
 */
/** The index, memoised: an open, a close or a window move re-renders none of its rows or reads (S03 latency fix). */
const MemoIndex = memo(SettingsIndex);

const WINDOW_ORDER: readonly [string, string] = ['caller', 'window'];

/** How long the entrance waits for Android's onShow before starting anyway. */
const SHOW_FALLBACK_MS = 400;

/**
 * page-transitions S03 latency check: which route moves the Settings window.
 * 'worklet': the Reanimated slide from the right edge (useWindowSlide).
 * 'native': Android's own Modal slide (animationType="slide"; "none" under
 * reduced motion) for its entrance and exit, as before S03; the window then
 * rests in place and only the page swaps inside it move. Flipped by the
 * checker between timing runs.
 */
export const WINDOW_SLIDE: 'worklet' | 'native' = 'worklet';
const NATIVE = (WINDOW_SLIDE as string) === 'native';

/** Native route: the close's bookkeeping runs on onDismiss, or after this if Android never sends it. */
const DISMISS_FALLBACK_MS = 400;

const LIGHT_LABEL: Record<LightChoice, string> = { auto: 'Auto', dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Night' };

/**
 * §04 — the gear: Settings, reachable from every tab header. interface-audit S15 flattened
 * it: one full-screen modal page (edition-fidelity-complete S01) holding a short grouped index (src/knot/MoreSection.tsx) and
 * one page at a time with Back (src/state/navigation.ts reduceSettings). The
 * page looks and orders itself the same every time: nothing is promoted or
 * opened for the reader; only Support carries attention and lights the gear's
 * dot. Backup state never does. History, memory and study have their own
 * destinations. A dirty page asks before Back or Close loses it, inside this
 * same modal. Appearance hands off to the reader's own sheets once this closes.
 */
export function Knot({ services, onTranslationChanged, onRestored, request, onAttentionChange, onChangeBook }: KnotProps) {
  const t = readerTone(useReaderPalette());
  const { db, log } = services;
  const { reduced } = useMotion();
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

  // The unravel hold (the reset page) needs the page's own ScrollView to get
  // out of the way for its duration, exactly like the seal's hold needs
  // Flow's — see SealZone.tsx's onScrollLock. Without this the ScrollView's
  // native responder can steal the touch mid-hold on a real device.
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const titleRef = useRef<Text>(null);

  // Support attention probe — reported up to the tab header gear icons.
  // Support problems only — backup state never raises it. Deliberately the
  // cheap hasSupportAttention() probe, reading only three meta keys and the
  // newest error row rather than building the full summary on every mount.
  const refreshOpenerAttention = useCallback(() => {
    onAttentionChange?.(hasSupportAttention(db));
  }, [db, onAttentionChange]);
  useEffect(refreshOpenerAttention, [refreshOpenerAttention]);

  // Re-read on every open — a Support-worthy error may have happened since.
  // While the window slides away (S03) the index keeps the summary it showed.
  const openSummary = useMemo(() => (open ? getSupportSummary(db) : null), [open, db]);
  // Written after commit (review L2), so a render that never commits records nothing.
  const lastSummary = useRef(openSummary);
  useLayoutEffect(() => {
    if (openSummary) lastSummary.current = openSummary;
  });
  const supportSummary = openSummary ?? lastSummary.current;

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
  // The row lets its press go before it calls this (controls.tsx useReleasedPress, S03 recheck T).
  const go = useCallback((page: SettingsPage) => dispatch({ type: 'open', page }), []);
  const setDirty = useCallback((dirty: boolean) => dispatch({ type: 'dirty', dirty }), []);
  const translationChanged = useCallback(() => {
    dispatch({ type: 'changed' });
    onTranslationChanged();
  }, [onTranslationChanged]);

  // Appearance is the reader's own sheet (src/ui/Appearance.tsx). It opens once
  // this modal has closed, so it is never a second modal over this one.
  const handOff = useRef<(() => void) | null>(null);
  // Stable, so the memoised index never re-renders for them (S03 latency fix).
  const { openPicker } = appearance;
  const toAppearance = useCallback(() => {
    handOff.current = () => openPicker('type');
    close();
  }, [openPicker, close]);
  const toLight = useCallback(() => {
    handOff.current = () => openPicker('light');
    close();
  }, [openPicker, close]);
  // change-book S02: the shelf opens behind a closed modal, like the appearance hand-off.
  const toChangeBook = useCallback(() => {
    handOff.current = onChangeBook;
    close();
  }, [onChangeBook, close]);

  // page-transitions S03: the window slides in from the right edge over its
  // stationary caller once Android has shown it, and an ordinary close from
  // the index slides it back out before it goes. The Modal stays up (`mounted`)
  // only for that departure, drawing the index the closed state already shows.
  // A close from a page (a discarded draft), reduced motion, the background or
  // a restore (which unmounts this whole component) goes at once.
  // S03 latency fix: the Modal mounts in the very commit that opens it (state
  // adjusted while rendering, no effect step), its window posed one width out
  // from the first frame. The slide is started from Android's onShow by
  // writing shared values (useWindowSlide), so no React render stands between
  // the show and the first moving frame.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const windowSlide = useWindowSlide(WINDOW_ORDER);
  // The last open state: whether the close came from the index decides the departure.
  const lastOpen = useRef(settings);
  useLayoutEffect(() => {
    if (open) lastOpen.current = settings;
  });
  const restoring = useRef(false);
  const restored = useCallback(() => {
    restoring.current = true;
    onRestored();
  }, [onRestored]);
  // A departure in progress: its close bookkeeping runs once, when the window has gone.
  const departing = useRef(false);

  // Closed: the window gone, the gear's dot re-read, any hand-off run, exactly once.
  const closed = useCallback(() => {
    departing.current = false;
    restoring.current = false; // review L1
    windowSlide.land(0);
    setMounted(false);
    lastSummary.current = null;
    indexScroll.current = 0;
    setScrollEnabled(true);
    refreshOpenerAttention();
    const next = handOff.current;
    handOff.current = null;
    // A frame later (S03 device fix 4): the window's own teardown commits first,
    // so the shelf's tab slide or the picker's rise doesn't start under it.
    if (next) requestAnimationFrame(next);
  }, [refreshOpenerAttention, windowSlide]);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      if (departing.current) {
        // Reopened while sliding away: the hand-off is dropped (no stale action after a reopen), the window comes back from where it is.
        departing.current = false;
        handOff.current = null;
        if (NATIVE) windowSlide.land(1);
        else windowSlide.enter();
        return;
      }
      if (NATIVE || reduced) {
        // Native route: the Modal's own animation moves the window; it rests in place.
        // Reduced motion: in place at once, without waiting for the window's show.
        windowSlide.land(1);
        return;
      }
      // The entrance begins on whichever comes first: Android's show (below) or
      // this fallback, so the window never sits off screen holding every touch.
      // A second start toward the same page is a no-op.
      const late = setTimeout(() => {
        if (settingsRef.current.open) windowSlide.enter();
      }, SHOW_FALLBACK_MS);
      return () => clearTimeout(late);
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    const departs = windowDeparts(lastOpen.current, {
      reduce: reduced,
      background: AppState.currentState !== 'active',
      restoring: restoring.current,
    });
    if (!departs) {
      closed();
      return;
    }
    departing.current = true;
    if (NATIVE) {
      // The Modal hides now and Android slides it out; its bookkeeping runs once,
      // on onDismiss or the fallback, whichever is first (closed() runs once: `departing`).
      setMounted(false);
      const late = setTimeout(dismissed, DISMISS_FALLBACK_MS);
      return () => clearTimeout(late);
    }
    // The departure ends when its run does (finished, or settled by the
    // background or reduction); a reopen's entrance drops it.
    windowSlide.leave(() => {
      if (departing.current) closed();
    });
    // `closed` is stable for a visit; `reduced` is read at the moment of closing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Native route: the window has gone (onDismiss, or the fallback).
  const dismissed = useCallback(() => {
    if (departing.current && !settingsRef.current.open) closed();
  }, [closed]);

  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  // Shown by Android: the entrance starts now, from this handler, with no
  // render: the window's content is already mounted and posed off screen.
  const shown = useCallback(() => {
    if (!NATIVE && settingsRef.current.open && !reducedRef.current) windowSlide.enter();
    focusOn(titleRef);
  }, [windowSlide]);

  // Hardware Back is Settings' Back while open; while the window slides away it is swallowed (src/ui/Sheet.tsx).
  const requestBack = useCallback(() => {
    if (settingsRef.current.open) back();
  }, [back]);
  // S03 device fix 5: until Android has shown the window, hardware Back still
  // reaches the activity, and went to the tab layer under the opening window.
  // While Settings is open or leaving, Back belongs to it (this listener is
  // newer than the routes', so it runs first): it closes Settings, never the layer beneath.
  useEffect(() => {
    if (!open && !mounted) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      requestBack();
      return true;
    });
    return () => sub.remove();
  }, [open, mounted, requestBack]);

  // S03 device fix 6: Back to the index keeps where it was scrolled, so the
  // row returned to stays where it was (large text put it under the gesture bar).
  const scrollRef = useRef<ScrollView>(null);
  const indexScroll = useRef(0);
  const onIndexScroll = useCallback((y: number) => {
    if (settingsRef.current.page === null) indexScroll.current = y;
  }, []);

  // A new page takes focus on its title; the index returns it to the row (SettingsIndex).
  useEffect(() => {
    if (open && settings.page && settings.focus === 'heading') focusOn(titleRef);
  }, [open, settings.page, settings.focus]);

  const page = settingsPageAt(settings);
  // The window's full height, known up front, so its seam mounts with the window (no layout pass first).
  const { height: windowHeight } = useWindowDimensions();

  const handleResume = () => {
    services.reminder.setPaused(false);
  };

  // The window's content, the same on both routes.
  // edition-fidelity-complete S01: a full-screen page (mockup `preferences`),
  // not a sheet. The Page owns the safe-area insets and follows the reading light.
  const windowBody = (
    <View style={styles.fill} accessibilityViewIsModal>
      {/* S03: index and destination replace each other in this one window, from accepted reduceSettings values only. */}
      <PageSwap pageKey={page.key} depth={page.depth} active={open} leaves={settingsLeaves(settings)}>
        <Page
          scrollEnabled={scrollEnabled}
          contentStyle={styles.content}
          scrollRef={scrollRef}
          onScroll={settings.page === null ? onIndexScroll : undefined}
          initialScroll={settings.page === null ? indexScroll.current : 0}
          header={
            <PageHeader
              title={settings.page ? SETTINGS_TITLE[settings.page] : 'Settings'}
              onBack={back}
              backLabel={settings.page ? 'Back' : 'Close settings'}
              titleRef={titleRef}
            />
          }
          footer={
            // A dirty page asks here, in this same modal: never a second one.
            settings.confirm ? (
              <ActionBar note="Discard your changes on this page?">
                <ActionButton label="Keep editing" variant="secondary" onPress={() => dispatch({ type: 'stay' })} />
                <ActionButton label="Discard" onPress={() => dispatch({ type: 'discard' })} />
              </ActionBar>
            ) : undefined
          }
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
              onRestored={restored}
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

              <MemoIndex
                services={services}
                db={db}
                supportSummary={supportSummary}
                focus={settings.focus}
                go={go}
                onAppearance={toAppearance}
                onLight={toLight}
                light={appearance.light}
                lightLabel={LIGHT_LABEL[appearance.light]}
                onChangeBook={toChangeBook}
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
        </Page>
      </PageSwap>
    </View>
  );

  return (
    // One window, no native animation: its Slide is Reanimated's (page-transitions S03).
    <Modal
      visible={mounted}
      animationType={NATIVE && !reduced ? 'slide' : 'none'}
      transparent
      onRequestClose={requestBack}
      onShow={shown}
      onDismiss={NATIVE ? dismissed : undefined}
    >
      {/* An Android <Modal> is a separate native window, so the app's root
          GestureHandlerRootView does not reach it: without its own here,
          ResetSection's long-press never fires. */}
      <GestureHandlerRootView style={styles.fill}>
        {/* The modal is its own Android window: set its status-bar icons to read on the page's ground. */}
        <StatusBar style={appearance.resolved === 'night' ? 'light' : 'dark'} />
        {/* The window's viewport: the page arrives from the right edge over the
            stationary caller, the woven seam on its leading edge. While it
            slides away it takes no touch and says nothing. */}
        {NATIVE ? (
          // Native route: the Modal's own animation moves the window, which rests in place.
          <View
            style={styles.fill}
            pointerEvents={open ? 'auto' : 'none'}
            importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
            accessibilityElementsHidden={!open}
          >
            {windowBody}
          </View>
        ) : (
          <SlideLayer slide={windowSlide} ribbon={false} style={styles.fill} height={windowHeight}>
            <SlidePane
              slide={windowSlide}
              id="window"
              style={StyleSheet.absoluteFill}
              pointerEvents={open ? 'auto' : 'none'}
              importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
              accessibilityElementsHidden={!open}
            >
              {windowBody}
            </SlidePane>
          </SlideLayer>
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    paddingBottom: 40,
    gap: 4,
  },
  devRow: {
    borderTopWidth: 1,
    borderTopColor: tokens.color.ink15,
    paddingTop: 12,
    marginTop: 12,
    alignItems: 'flex-start',
  },
  pausedBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: tokens.color.ink15,
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 16,
    marginTop: tokens.space[2],
    marginBottom: 4,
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

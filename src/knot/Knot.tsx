import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AppState, BackHandler, Modal, Pressable, StyleSheet, Text, View, type ScrollView } from 'react-native';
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
import { PageSwap } from '../ui/PageSlide';
import { exitBackGuard, settingsLeaves, settingsPageAt, windowDeparts, type ExitBackGuard } from '../ui/pageMotion';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens, type LightChoice } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  devRow: { borderTopColor: p.rule },
  pausedBanner: { backgroundColor: p.soft },
  pausedText: { color: p.muted },
  resumeLabel: { color: p.accent },
}));
import { SEAL_GESTURE_LABEL, SETTINGS_TITLE, SettingsIndex, SettingsPageBody } from './MoreSection';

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
  /**
   * memory-reminders S02: a tapped notification asks Settings to close; bump to
   * ask again. Refused while a page holds an unsaved entry (no prompt): the
   * host waits until the reader closes it.
   */
  closeRequest?: number;
  /** Settings is showing (open, or its window still leaving): false once it has gone. */
  onShownChange?: (shown: boolean) => void;
  /** A close request met an unsaved entry and was refused: the host drops what it was waiting to do. */
  onCloseRefused?: () => void;
}

/** The index, memoised: an open, a close or a page swap re-renders none of its rows or reads (S03 latency fix). */
const MemoIndex = memo(SettingsIndex);

/**
 * page-transitions S03: the Settings window moves by Android's own Modal
 * animation (animationType="slide"; "none" under reduced motion), as before
 * S03, and rests in place; only the page swaps inside it move. The plan's
 * slide from the right edge was dropped for latency (S03 device timing:
 * gear → first moving frame 1167 ms that way, 833 ms this way).
 * The close's bookkeeping runs on onDismiss, or after this if Android never sends it.
 */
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
export function Knot({ services, onTranslationChanged, onRestored, request, onAttentionChange, onChangeBook, closeRequest, onShownChange, onCloseRefused }: KnotProps) {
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
  // memory-reminders S02: a tap's close request, answered once by its number; refused (and said so) while dirty.
  const lastClose = useRef(closeRequest);
  useEffect(() => {
    if (lastClose.current === closeRequest) return;
    lastClose.current = closeRequest;
    const st = settingsRef.current;
    if (!st.open) return; // already leaving: onShownChange(false) follows
    if (st.dirty) onCloseRefused?.();
    else close();
  }, [closeRequest, close, onCloseRefused]);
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

  // page-transitions S03: the Modal mounts in the very commit that opens
  // Settings (state adjusted while rendering, no effect step), and Android
  // slides it up. An ordinary close from the index hides it at once; Android
  // slides it away and its bookkeeping runs on onDismiss (or the fallback).
  // A close from a page (a discarded draft), reduced motion, the background or
  // a restore (which unmounts this whole component) closes at once.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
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

  // S03 device FAIL B4: while the window leaves (the close until closed()),
  // hardware Back does nothing. Without this it reached the screen beneath
  // (Read exited the app, Library popped to Read). Registered only for the
  // departure, newest so it runs first; released by closed(), a reopen and unmount.
  const exitBackRef = useRef<ExitBackGuard | null>(null);
  exitBackRef.current ??= exitBackGuard(BackHandler);
  const exitBack = exitBackRef.current;
  useEffect(() => () => exitBack.release(), [exitBack]);

  // Closed: the window gone, the gear's dot re-read, any hand-off run, exactly once.
  const closed = useCallback(() => {
    departing.current = false;
    exitBack.release();
    restoring.current = false; // review L1
    setMounted(false);
    lastSummary.current = null;
    indexScroll.current = 0;
    setScrollEnabled(true);
    refreshOpenerAttention();
    onShownChange?.(false);
    const next = handOff.current;
    handOff.current = null;
    // A frame later (S03 device fix 4): the window's own teardown commits first,
    // so the shelf's tab slide or the picker's rise doesn't start under it.
    if (next) requestAnimationFrame(next);
  }, [refreshOpenerAttention, exitBack, onShownChange]);

  // The window has gone (onDismiss, or the fallback).
  const dismissed = useCallback(() => {
    if (departing.current && !settingsRef.current.open) closed();
  }, [closed]);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      onShownChange?.(true);
      if (departing.current) {
        // Reopened while leaving: the hand-off is dropped (no stale action after a reopen), and Back is Settings' again.
        departing.current = false;
        handOff.current = null;
        exitBack.release();
      }
      return;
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
    // The Modal hides now and Android slides it out; its bookkeeping runs once,
    // on onDismiss or the fallback, whichever is first (closed() runs once: `departing`).
    departing.current = true;
    exitBack.hold();
    setMounted(false);
    const late = setTimeout(dismissed, DISMISS_FALLBACK_MS);
    return () => clearTimeout(late);
    // `closed` is stable for a visit; `reduced` is read at the moment of closing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Shown by Android: focus goes to the title.
  const shown = useCallback(() => {
    focusOn(titleRef);
  }, []);

  // Hardware Back is Settings' Back while open; while the window leaves it is swallowed (exitBack, above).
  const requestBack = useCallback(() => {
    if (settingsRef.current.open) back();
  }, [back]);
  // S03 device fix 5: until Android has shown the window, hardware Back still
  // reaches the activity, and went to the tab layer under the opening window.
  // While Settings is open, Back belongs to it (this listener is newer than
  // the routes', so it runs first): it closes Settings, never the layer beneath.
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

  const handleResume = () => {
    services.reminder.setPaused(false);
  };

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
                sealGestureLabel={SEAL_GESTURE_LABEL[appearance.sealGesture]}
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
    // One window, moved by Android's own animation (none under reduced motion).
    <Modal
      visible={mounted}
      animationType={reduced ? 'none' : 'slide'}
      transparent
      onRequestClose={requestBack}
      onShow={shown}
      onDismiss={dismissed}
    >
      {/* An Android <Modal> is a separate native window, so the app's root
          GestureHandlerRootView does not reach it: without its own here,
          ResetSection's long-press never fires. */}
      <GestureHandlerRootView style={styles.fill}>
        {/* The modal is its own Android window: set its status-bar icons to read on the page's ground. */}
        <StatusBar style={appearance.resolved === 'night' ? 'light' : 'dark'} />
        {/* The window rests in place. While it leaves it takes no touch and says nothing. */}
        <View
          style={styles.fill}
          pointerEvents={open ? 'auto' : 'none'}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          accessibilityElementsHidden={!open}
        >
          {windowBody}
        </View>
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

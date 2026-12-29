import type React from 'react';
import { StatusBar } from 'expo-status-bar';
import { startTransition, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AppState, BackHandler, InteractionManager, StyleSheet, Text, View, type ViewProps } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorBoundary } from '../errors/ErrorBoundary';
import { logErrorOncePerLaunch, logErrorQuietly } from '../errors';
import { Read } from '../read/Read';
import type { DraftGuard } from '../read/HeadnoteSheet';
import { Settings } from '../settings';
import { MemoryTab } from '../memory/MemoryModal';
import { Library } from '../library/Library';
import { meta } from '../log/log';
import { clearPickReplayMemo } from '../log/tapestry';
import { Pray } from '../prayer/Pray';
import type { ReviewsGate, Services } from '../services';
import { useHeadnoteEpoch } from '../state/headnoteEpoch';
import { useMemoryEpoch } from '../state/memoryEpoch';
import { dueBadge, initialNav, onBack, reduceRoute, routeStep, type Frame, type SettingsPage, type Tab } from '../state/navigation';
import { nativeResetEnv } from '../reset/nativeEnv';
import { useSession } from '../state/session';
import { latestReleaseId, RELEASES, unseenReleases, WHATS_NEW_SEEN_KEY, type Release } from '../whatsNew';
import { Appearance, ReaderTone, useAppearance } from './Appearance';
import { ActionButton } from './controls';
import { focusOn, Page } from './Page';
import { TAB_ORDER, warmWait } from './pageMotion';
import { SlideLayer, SlideSection, usePageSlide } from './PageSlide';
import { ReadingOptions } from './ReadingOptions';
import { SheetHost, useDockedSheetOpen } from './Sheet';
import { PaneFocus, usePaneFocusable } from './paneFocus';
import { ThreadTabs } from './ThreadTabs';
import { WhatsNewPopup } from './WhatsNewPopup';
import { tokens } from './tokens';
import { useNotificationRoutes } from './useNotificationRoutes';

interface EditionRootProps {
  services: Services;
  /** Where review activation stands, and its retry (interface-audit S09). */
  reviews: ReviewsGate;
  /** The logical day (4 AM boundary). App moves it on at foreground or a live day change. */
  day: string;
  /** The reader switched translation: App rebuilds services so it takes effect. */
  onTranslationChanged: () => void;
}

/**
 * The edition's shell (interface-audit S10; mockup `nav`, `changeTab`, `back`).
 * Read, Memory, Pray and Library each keep a stable home along one ribbon. Read
 * is always mounted; Memory, Pray and Library mount on their first visit. A hidden pane
 * stays mounted, so it keeps its place, but it sits offscreen, takes no touch
 * and is hidden from screen readers; every tab at rest is also `display: 'none'`,
 * out of keyboard and D-pad focus. Over the panes sits the
 * focused review (no ribbon). The Library's pages, a recorded chapter
 * included, are frames in its own stack (S13), never a sheet over the routes.
 * Hardware Back goes to Memory's own pages, or the top Library page's inner
 * screen, first, then to the route reducer
 * (src/state/navigation.ts), then to the system. The reader's appearance
 * (light, size, artwork and the local reduce-motion choice) wraps every tab
 * and overlay (S11).
 */
export function EditionRoot({ services, reviews, day, onTranslationChanged }: EditionRootProps) {
  const { db, text } = services;
  const [nav, dispatch] = useReducer(reduceRoute, day, initialNav);
  const navRef = useRef(nav);
  navRef.current = nav;
  const insets = useSafeAreaInsets();

  // A new logical day: work started on the old one can no longer route.
  useEffect(() => {
    dispatch({ type: 'day', day });
  }, [day]);

  // Memory, Pray and Library mount on their first visit and then stay.
  const seen = useRef<Record<Tab, boolean>>({ read: true, memory: false, pray: false, library: false });
  // A tab mounted by this very change: its slide waits for the mount (PageSlide `fresh`).
  const firstVisit = useRef<Tab | null>(null);
  const shownTab = useRef(nav.tab);
  if (shownTab.current !== nav.tab) {
    firstVisit.current = seen.current[nav.tab] ? null : nav.tab;
    shownTab.current = nav.tab;
  }
  seen.current[nav.tab] = true;
  // page-transitions S01: mounting the Library (shelf, covers, tapestry pages)
  // on the tap that opens it held that tap ~750 ms and ate half the Slide on the
  // device. So the Library is mounted ahead of time, offscreen, inactive,
  // untouchable and silent like any hidden pane. It reads only (its one write
  // is a layout toggle the reader makes). It must never get in a tap's way
  // (S01 recheck D): it waits until the reading is up, the JS thread is idle and
  // no touch has landed for WARM_QUIET_MS (every touch pushes it back,
  // pageMotion `warmWait`); it renders as a transition, which React slices and
  // drops for any tap; and a first tap on the Library before then simply
  // mounts it on that tap, as before.
  const [launched, setLaunched] = useState(false);
  const [warm, setWarm] = useState(false);
  const lastTouch = useRef(0);
  // seal-flow S05: Read says while it seals, slides or reveals (Flow `busyRef`).
  const readBusy = useRef<(() => boolean) | null>(null);
  const markTouch = useCallback(() => {
    lastTouch.current = Date.now();
  }, []);
  useEffect(() => {
    if (!launched || warm) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let idle: { cancel: () => void } | null = null;
    const check = () => {
      timer = null;
      if (seen.current.library) return; // a tap got there first: mounted on that tap
      // seal-flow S05: never while Read seals, slides or reveals (its commits come first).
      if (readBusy.current?.()) {
        timer = setTimeout(check, WARM_QUIET_MS);
        return;
      }
      const wait = warmWait(Date.now(), lastTouch.current, WARM_QUIET_MS);
      if (wait > 0) {
        timer = setTimeout(check, wait);
        return;
      }
      idle = InteractionManager.runAfterInteractions(() => {
        idle = null;
        if (seen.current.library || readBusy.current?.() || warmWait(Date.now(), lastTouch.current, WARM_QUIET_MS) > 0) {
          timer = setTimeout(check, WARM_QUIET_MS);
          return;
        }
        startTransition(() => setWarm(true));
      });
    };
    lastTouch.current = Math.max(lastTouch.current, Date.now());
    timer = setTimeout(check, WARM_QUIET_MS);
    return () => {
      idle?.cancel();
      if (timer) clearTimeout(timer);
    };
  }, [launched, warm]);
  // Read from state, never written into `seen` during render: a transition
  // render React drops for a tap must leave nothing behind for that tap to mount.
  const visited = warm && !seen.current.library ? { ...seen.current, library: true } : seen.current;
  useEffect(() => {
    if (warm) seen.current.library = true;
  }, [warm]);
  // seal-flow S04 recheck §3 / S05: every tab at rest off screen, Read included, is
  // `display: 'none'` (SlideSection), the one block Android's Tab / D-pad focus search
  // honours for a whole subtree (Fabric keeps its native views and scroll; the pane turns
  // INVISIBLE). The warm Library is laid out for two frames first, so its first slide in
  // finds its layout already measured; that render also waits while Read is busy.
  const [primed, setPrimed] = useState(false);
  useEffect(() => {
    if (!warm || primed) return;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let frames = 0;
    const tick = () => {
      frame = 0;
      frames += 1;
      if (frames < 2) {
        frame = requestAnimationFrame(tick);
        return;
      }
      if (readBusy.current?.()) {
        timer = setTimeout(tick, PRIME_RETRY_MS);
        return;
      }
      startTransition(() => setPrimed(true));
    };
    frame = requestAnimationFrame(tick);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (timer) clearTimeout(timer);
    };
  }, [warm, primed]);
  const laidOut = (tab: Tab) => nav.tab === tab || (tab === 'library' && warm && !primed);
  const fresh = firstVisit.current === nav.tab;

  const ribbon = nav.review === null;
  // The ribbon carries the bottom inset, so the panes above it take none.
  const paneInsets = useMemo(() => ({ ...insets, bottom: 0 }), [insets]);

  // Where a pane sits is the Slide's (page-transitions S01, PageSlide.tsx): at
  // rest the shown pane is at 0 and the rest wait a width away. Who owns touch
  // and the screen reader is decided here, from the committed tab alone, so the
  // destination has them from the first frame of a slide.
  const pane = (tab: Tab): ViewProps => {
    const shown = nav.tab === tab;
    return {
      style: [StyleSheet.absoluteFill, styles.pane],
      pointerEvents: shown ? 'auto' : 'none',
      accessibilityElementsHidden: !shown,
      importantForAccessibility: shown ? 'auto' : 'no-hide-descendants',
    };
  };

  // The Memory badge: the review queue's due count, exactly as Memory counts it,
  // re-read after every commit, on each tab change, at foreground and as time
  // passes. Until setup is ready there is no badge, never a zero.
  const epoch = useMemoryEpoch((s) => s.epoch);
  const [clock, setClock] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setClock((c) => c + 1), 15_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setClock((c) => c + 1);
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, []);
  const badge = useMemo(() => {
    if (reviews.status.kind !== 'ready') return undefined;
    try {
      return dueBadge(reviews.status.kind, services.reviews.peek().counts);
    } catch {
      return undefined; // a Memory fault never reaches the ribbon or Read
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [services.reviews, reviews.status.kind, epoch, clock, nav.tab]);

  // The selected Memory tab pressed again returns Memory to its overview, and
  // the selected Read tab returns the reading to its top.
  const [memoryHome, setMemoryHome] = useState(0);
  const [readTop, setReadTop] = useState(0);
  // change-book: each shelf request returns the Library's sub-tab to Books (device check item 6).
  const [shelfHome, setShelfHome] = useState(0);
  const select = useCallback((tab: Tab) => {
    if (tab === navRef.current.tab && tab === 'memory') setMemoryHome((n) => n + 1);
    if (tab === navRef.current.tab && tab === 'read') setReadTop((n) => n + 1);
    dispatch({ type: 'tab', tab });
  }, []);
  const back = useCallback(() => dispatch({ type: 'back' }), []);
  // The chapter title on Read: the book's page in the Library, where its chapters live.
  const openBook = useCallback((book: string) => {
    dispatch({ type: 'tab', tab: 'library' });
    dispatch({ type: 'anchor', anchor: `book:${book}` });
    dispatch({ type: 'push', frame: { key: 'book', id: book }, generation: navRef.current.generation });
  }, []);
  // change-book S01: the Library's shelf. Selecting the Library and then the
  // selected Library again returns its stack to the root (navigation.ts 'tab').
  const openShelf = useCallback(() => {
    if (navRef.current.tab !== 'library') dispatch({ type: 'tab', tab: 'library' });
    dispatch({ type: 'tab', tab: 'library' });
    setShelfHome((n) => n + 1);
  }, []);
  const onFocusedChange = useCallback((focused: boolean) => dispatch({ type: 'review', open: focused }), []);
  // tapestry-art S13: My tapestries from the journal (or an enlarged piece),
  // guarded like any route: a dirty draft holds it, an older generation drops it.
  const openTapestries = useCallback(
    (piece?: string) => dispatch({ type: 'tapestries', piece: piece ?? null, generation: navRef.current.generation }),
    [],
  );
  // S12: an unsaved headnote or note draft over Read holds Back, a tab switch
  // and its own dismissal until the reader chooses Keep editing or Discard.
  const setDraftDirty = useCallback((dirty: boolean) => dispatch({ type: 'dirty', dirty, overlay: true }), []);
  const draftGuard = useMemo<DraftGuard>(
    () => ({
      confirming: nav.confirm === 'discard',
      setDirty: setDraftDirty,
      // Marked dirty first, so the ask can never fall through to popping a route.
      ask: () => {
        setDraftDirty(true);
        dispatch({ type: 'back' });
      },
      stay: () => dispatch({ type: 'stay' }),
      discard: () => dispatch({ type: 'discard' }),
    }),
    [nav.confirm, setDraftDirty],
  );

  // Library and Pray pages arrive from the route generation they were started in.
  const routePush = useCallback((frame: Frame) => dispatch({ type: 'push', frame, generation: navRef.current.generation }), []);
  const routeReplace = useCallback((frame: Frame) => dispatch({ type: 'replace', frame, generation: navRef.current.generation }), []);
  const routeAnchor = useCallback((anchor: string) => dispatch({ type: 'anchor', anchor }), []);
  // A page's own draft (Pray's form): Discard pops that page.
  // Pray's form marks the route dirty only while Pray is the selected tab: a
  // hidden form never holds another tab's routes. A new identity on return
  // lets the form re-assert its draft.
  const prayActive = nav.tab === 'pray';
  const setPageDirty = useCallback(
    (dirty: boolean) => {
      if (prayActive) dispatch({ type: 'dirty', dirty });
    },
    [prayActive],
  );
  const stay = useCallback(() => dispatch({ type: 'stay' }), []);
  const discard = useCallback(() => dispatch({ type: 'discard' }), []);
  const resume = useCallback(() => select('read'), [select]);

  // Settings modal opens from any tab's header gear (edition-fidelity F7).
  const [settingsAttention, setSettingsAttention] = useState(false);
  const [settingsRequest, setSettingsRequest] = useState<{ page?: SettingsPage; n: number } | null>(null);
  const openSettings = useCallback((page?: SettingsPage) => {
    setSettingsRequest((r) => ({ page: typeof page === 'string' ? page : undefined, n: (r?.n ?? 0) + 1 }));
  }, []);
  const openSafekeeping = useCallback(() => {
    openSettings('backup');
  }, [openSettings]);

  // memory-reminders S02: a tapped notification's tab, held as one pending
  // target and stepped toward on every change that could unblock it
  // (navigation.ts routeStep): Settings closes first (a page with an unsaved
  // entry refuses, and the target is dropped), the focused review is left as
  // its own exit does, a dirty draft asks through the existing tab guard, and
  // a restore's lock drops it. The response is cleared once routed or refused.
  const [settingsShown, setSettingsShown] = useState(false);
  const [settingsClose, setSettingsClose] = useState(0);
  const [routeTarget, setRouteTarget] = useState<{ tab: Tab; key: string; n: number } | null>(null);
  const routeTargetRef = useRef(routeTarget);
  routeTargetRef.current = routeTarget;
  const settingsShownRef = useRef(settingsShown);
  settingsShownRef.current = settingsShown;
  const memoryVisible = useCallback(() => {
    const s = navRef.current;
    return s.tab === 'memory' && !s.locked && !settingsShownRef.current && AppState.currentState === 'active';
  }, []);
  const onRoute = useCallback((tab: Tab, key: string) => setRouteTarget((r) => ({ tab, key, n: (r?.n ?? 0) + 1 })), []);
  // Kept across JS reloads (Reset, Restart after restore): Android replays a launch's tap to each new listener.
  const handledTap = useMemo(
    () => ({ get: () => meta.get(db, NOTIFICATION_TAP_KEY), set: (key: string) => meta.set(db, NOTIFICATION_TAP_KEY, key) }),
    [db],
  );
  const { settle } = useNotificationRoutes({ onRoute, memoryVisible, handled: handledTap });
  // Settings refused the close (a page holds an unsaved entry): its own guard is the reader's answer, so the tap goes.
  const onSettingsCloseRefused = useCallback(() => {
    const target = routeTargetRef.current;
    if (!target) return;
    setRouteTarget(null);
    settle(target.key);
  }, [settle]);
  // Settings is asked to close once per target, not on every step.
  const closeAsked = useRef<number | null>(null);
  useEffect(() => {
    if (!routeTarget) return;
    const step = routeStep(nav, routeTarget.tab, settingsShown);
    if (step === 'settings') {
      if (closeAsked.current !== routeTarget.n) {
        closeAsked.current = routeTarget.n;
        setSettingsClose((n) => n + 1);
      }
      return; // waits for Settings to report it has gone, or to refuse
    }
    if (step === 'review') {
      // Memory's own Back leaves the review (saving its place) and returns to
      // the overview; the review's close then lets the next step switch tabs.
      if (!memoryBack.current?.()) dispatch({ type: 'review', open: false });
      return;
    }
    if (step === 'tab') select(routeTarget.tab);
    setRouteTarget(null);
    settle(routeTarget.key);
  }, [routeTarget, nav, settingsShown, select, settle]);

  // Memory on screen with the app in front: a delivered short-wait notification has done its job.
  const memorySelected = nav.tab === 'memory' && !nav.locked;
  useEffect(() => {
    if (!memorySelected) return;
    const dismiss = () => {
      services.notifier.dismissCards().catch((e: unknown) => logErrorQuietly(db, 'card notification dismiss failed', e));
    };
    if (AppState.currentState === 'active') dismiss();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') dismiss();
    });
    return () => sub.remove();
  }, [memorySelected, services.notifier, db]);
  // A restore replaced the data under every store: lock the routes until a clean reload.
  // tapestry-art S14: a restore rewrites the log under the same row ids; no remembered pick verdict survives it.
  // memory-reminders S01: and no alarm planned from the old data survives; the reload plans afresh.
  // Restart waits until the clear has settled, success or failure; a failure is
  // logged, and the reload's first sync repairs it (clearAll forgets the hour).
  const [clearingNotifications, setClearingNotifications] = useState(false);
  const restored = useCallback(() => {
    setClearingNotifications(true);
    services.notifier
      .clearAll()
      .catch((e: unknown) => logErrorQuietly(db, 'notification clear after restore failed', e))
      .finally(() => setClearingNotifications(false));
    clearPickReplayMemo();
    dispatch({ type: 'restored' });
  }, [services.notifier, db]);

  // Hardware Back. Open sheets and the settings sheet are their own windows
  // and take it first (an in-tree sheet's listener is newer, so it runs
  // first too); this sees only what is left.
  const memoryBack = useRef<(() => boolean) | null>(null);
  const libraryBack = useRef<(() => boolean) | null>(null);
  // seal-flow S03: Read's journal page. Asked only on a clean Read tab with no
  // route review, sheet, draft or confirmation left: those keep priority.
  const readBack = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const s = navRef.current;
      if (s.tab === 'read' && !s.locked && !s.dirty && !s.confirm && !s.review && !s.sheet && readBack.current?.()) return true;
      if (s.tab === 'memory' && !s.dirty && memoryBack.current?.()) return true;
      if (s.tab === 'library' && !s.dirty && libraryBack.current?.()) return true;
      const r = onBack(s);
      if (r.handled) dispatch({ type: 'back' });
      return r.handled;
    });
    return () => sub.remove();
  }, []);

  // Focus after a route change. A tab press leaves focus on the tab; Memory
  // moves its own; a Library page takes it on its title.
  const libraryTitle = useRef<Text>(null);
  const libraryDepth = nav.stacks.library.length;
  useEffect(() => {
    if (!nav.focus || nav.focus.startsWith('pane:') || nav.tab !== 'library') return;
    focusOn(libraryTitle);
  }, [nav.focus, nav.tab, libraryDepth]);
  // A Pray page takes it on its title; every other focus key (a row, Add) is Pray's own.
  const prayTitle = useRef<Text>(null);
  const prayDepth = nav.stacks.pray.length;
  useEffect(() => {
    if (nav.focus !== 'heading' || nav.tab !== 'pray') return;
    focusOn(prayTitle);
  }, [nav.focus, nav.tab, prayDepth]);

  // A headnote, note or bookmark committed anywhere refreshes the Library (S12).
  const headnoteEpoch = useHeadnoteEpoch((s) => s.epoch);
  const sessionStatus = useSession((s) => s.status);
  const sessionBook = useSession((s) => s.book);
  const sessionChapter = useSession((s) => s.chapter);
  // end-of-book S01: while a finished book waits for its next one, no book is the current reading.
  const choosing = sessionStatus === 'choosing';
  const place = useMemo(
    () => (!choosing && sessionBook && sessionChapter ? { book: sessionBook, chapter: sessionChapter } : null),
    [choosing, sessionBook, sessionChapter],
  );

  // What's new after an update (whats-new-popup S01): decided once per launch,
  // shown once the launch weave has gone. Onboarding sets the marker, so a new
  // reader sees none; Settings › What's new shares the same marker.
  const [whatsNew, setWhatsNew] = useState(() => unseenReleases(RELEASES, meta.get(db, WHATS_NEW_SEEN_KEY)));
  const onLaunched = useCallback(() => setLaunched(true), []);
  const closeWhatsNew = useCallback(() => {
    const latest = latestReleaseId(RELEASES);
    if (latest) meta.set(db, WHATS_NEW_SEEN_KEY, latest);
    setWhatsNew([]);
  }, [db]);

  if (nav.locked) {
    // Every pane is unmounted, so nothing holding the old data can write to the
    // restored database. Only a reload goes on from here.
    return <RestoredLock clearing={clearingNotifications} />;
  }

  return (
    <Appearance db={db}>
      <ReaderTone>
        {/* tapestry-art S09 freeze 2: in-tree sheets draw over the whole screen here. */}
        <SheetHost>
          <EditionShell
            services={services}
            reviews={reviews}
            day={day}
            nav={nav}
            dispatch={dispatch}
            insets={insets}
            paneInsets={paneInsets}
            pane={pane}
            laidOut={laidOut}
            ribbon={ribbon}
            visited={visited}
            fresh={fresh}
            markTouch={markTouch}
            badge={badge}
            select={select}
            back={back}
            openBook={openBook}
            openShelf={openShelf}
            openTapestries={openTapestries}
            onFocusedChange={onFocusedChange}
            draftGuard={draftGuard}
            routePush={routePush}
            routeReplace={routeReplace}
            routeAnchor={routeAnchor}
            setPageDirty={setPageDirty}
            stay={stay}
            discard={discard}
            prayTitle={prayTitle}
            resume={resume}
            settingsRequest={settingsRequest}
            settingsAttention={settingsAttention}
            onSettingsAttentionChange={setSettingsAttention}
            openSafekeeping={openSafekeeping}
            openSettings={openSettings}
            settingsClose={settingsClose}
            onSettingsShown={setSettingsShown}
            onSettingsCloseRefused={onSettingsCloseRefused}
            restored={restored}
            memoryBack={memoryBack}
            libraryBack={libraryBack}
            readBack={readBack}
            readBusy={readBusy}
            memoryHome={memoryHome}
            shelfHome={shelfHome}
            readTop={readTop}
            libraryTitle={libraryTitle}
            headnoteEpoch={headnoteEpoch}
            place={place}
            onTranslationChanged={onTranslationChanged}
            onLaunched={onLaunched}
            launched={launched}
            whatsNew={whatsNew}
            closeWhatsNew={closeWhatsNew}
          />
          {/* study-notes S03: every reading option on one sheet, docked over whichever page opened it. */}
          <ReadingOptions />
        </SheetHost>
      </ReaderTone>
    </Appearance>
  );
}

/**
 * Inside `<Appearance>` and ReaderTone, so the shell ground, pane grounds,
 * tab ribbon and status bar all follow the resolved reading light (F6).
 */
function EditionShell({
  services,
  reviews,
  day,
  nav,
  insets,
  paneInsets,
  pane,
  laidOut,
  ribbon,
  visited,
  fresh,
  markTouch,
  badge,
  select,
  back,
  openBook,
  openShelf,
  openTapestries,
  onFocusedChange,
  draftGuard,
  routePush,
  routeReplace,
  routeAnchor,
  setPageDirty,
  stay,
  discard,
  prayTitle,
  resume,
  settingsRequest,
  settingsAttention,
  onSettingsAttentionChange,
  openSafekeeping,
  openSettings,
  settingsClose,
  onSettingsShown,
  onSettingsCloseRefused,
  restored,
  memoryBack,
  libraryBack,
  readBack,
  readBusy,
  memoryHome,
  shelfHome,
  readTop,
  libraryTitle,
  headnoteEpoch,
  place,
  onTranslationChanged,
  onLaunched,
  launched,
  whatsNew,
  closeWhatsNew,
}: {
  services: Services;
  reviews: ReviewsGate;
  day: string;
  nav: ReturnType<typeof initialNav>;
  dispatch: unknown;
  insets: ReturnType<typeof useSafeAreaInsets>;
  paneInsets: ReturnType<typeof useSafeAreaInsets>;
  pane: (tab: Tab) => ViewProps;
  /** Whether a tab is laid out at rest (else `display: 'none'`, out of focus search). */
  laidOut: (tab: Tab) => boolean;
  ribbon: boolean;
  visited: Record<Tab, boolean>;
  fresh: boolean;
  markTouch: () => void;
  badge: number | undefined;
  select: (tab: Tab) => void;
  back: () => void;
  openBook: (book: string) => void;
  openShelf: () => void;
  openTapestries: (piece?: string) => void;
  onFocusedChange: (focused: boolean) => void;
  draftGuard: DraftGuard;
  routePush: (frame: Frame) => void;
  routeReplace: (frame: Frame) => void;
  routeAnchor: (anchor: string) => void;
  setPageDirty: (dirty: boolean) => void;
  stay: () => void;
  discard: () => void;
  prayTitle: React.RefObject<Text | null>;
  resume: () => void;
  settingsRequest: { page?: SettingsPage; n: number } | null;
  settingsAttention: boolean;
  onSettingsAttentionChange: (attention: boolean) => void;
  openSafekeeping: () => void;
  openSettings: (page?: SettingsPage) => void;
  settingsClose: number;
  onSettingsShown: (shown: boolean) => void;
  onSettingsCloseRefused: () => void;
  restored: () => void;
  memoryBack: React.MutableRefObject<(() => boolean) | null>;
  libraryBack: React.MutableRefObject<(() => boolean) | null>;
  readBack: React.MutableRefObject<(() => boolean) | null>;
  readBusy: React.MutableRefObject<(() => boolean) | null>;
  memoryHome: number;
  shelfHome: number;
  readTop: number;
  libraryTitle: React.RefObject<Text | null>;
  headnoteEpoch: number;
  place: { book: string; chapter: number } | null;
  onTranslationChanged: () => void;
  onLaunched: () => void;
  launched: boolean;
  whatsNew: readonly Release[];
  closeWhatsNew: () => void;
}) {
  const { palette } = useAppearance();
  const sessionStatus = useSession((s) => s.status);
  const { db, text } = services;
  // seal-flow S05: stable, so the memoised Flow is not re-rendered by a shell render.
  const openMemory = useCallback(() => select('memory'), [select]);
  // memory-reminders S03: a sync after the Learning break's grant that failed; the next sync repairs it.
  const onNotifyError = useCallback((e: unknown) => logErrorOncePerLaunch(db, 'notification sync failed', e), [db]);
  const themedPane = (tab: Tab): ViewProps => {
    const p = pane(tab);
    return { ...p, style: [p.style, { backgroundColor: palette.paper }] };
  };
  // One Slide for the four panes, keyed by the committed tab (page-transitions S01).
  const slide = usePageSlide(nav.tab, TAB_ORDER, true, fresh);
  const ribbonCovered = useDockedSheetOpen();
  const ribbonFocusable = usePaneFocusable();
  const noteTouch = useCallback(() => {
    markTouch();
    return false;
  }, [markTouch]);
  return (
    // Any touch, anywhere, pushes the Library's offscreen mount back: asked of the
    // root first on every touch, it records the time and never takes the touch.
    <View style={[styles.root, { backgroundColor: palette.paper }]} onStartShouldSetResponderCapture={noteTouch}>
      <ReaderStatusBar review={nav.review !== null} reading={nav.tab === 'read'} />
      <SlideLayer slide={slide} style={styles.panes} padLeft={tokens.space[3] + insets.left} padRight={tokens.space[3] + insets.right}>
        <SlideSection slide={slide} id="read" shown={laidOut('read')} {...themedPane('read')}>
          <SafeAreaInsetsContext.Provider value={paneInsets}>
            <Read services={services} active={nav.tab === 'read'} day={day}
              topSignal={readTop}
              onChapters={openBook}
              onTranslationChanged={onTranslationChanged}
              onOpenSettings={openSettings}
              settingsAttention={settingsAttention}
              draftGuard={draftGuard}
              overlayOpen={launched && (sessionStatus === 'ready' || sessionStatus === 'choosing') && whatsNew.length > 0}
              onMemory={openMemory}
              // seal-flow S04 (D11): the journal's quiet Memory link, from the ribbon's own badge.
              dueCount={badge}
              onTapestries={openTapestries}
              onLaunched={onLaunched}
              backRef={readBack}
              busyRef={readBusy}
            />
          </SafeAreaInsetsContext.Provider>
        </SlideSection>

        {visited.memory && (
          <SlideSection slide={slide} id="memory" shown={laidOut('memory')} {...themedPane('memory')}>
            <SafeAreaInsetsContext.Provider value={ribbon ? paneInsets : insets}>
              {/* A Memory fault stays in Memory: reading keeps working. */}
              <ErrorBoundary>
                <MemoryTab
                  active={nav.tab === 'memory'}
                  memory={services.memory}
                  store={services.reviews}
                  reviews={reviews}
                  text={text}
                  onClose={back}
                  backRef={memoryBack}
                  onFocusedChange={onFocusedChange}
                  homeSignal={memoryHome}
                  onOpenSafekeeping={openSafekeeping}
                  onOpenSettings={openSettings}
                  settingsAttention={settingsAttention}
                  notifier={services.notifier}
                  reminder={services.reminder}
                  onNotifyError={onNotifyError}
                />
              </ErrorBoundary>
            </SafeAreaInsetsContext.Provider>
          </SlideSection>
        )}

        {visited.pray && (
          <SlideSection slide={slide} id="pray" shown={laidOut('pray')} {...themedPane('pray')}>
            <SafeAreaInsetsContext.Provider value={paneInsets}>
              {/* A Pray fault stays in Pray: reading keeps working. */}
              <ErrorBoundary>
                <Pray
                  db={db}
                  day={day}
                  stack={nav.stacks.pray}
                  active={nav.tab === 'pray'}
                  focus={nav.focus}
                  onPush={routePush}
                  onReplace={routeReplace}
                  onBack={back}
                  onAnchor={routeAnchor}
                  setDirty={setPageDirty}
                  confirming={nav.confirm === 'discard'}
                  stay={stay}
                  discard={discard}
                  onOpenSettings={openSettings}
                  settingsAttention={settingsAttention}
                  titleRef={prayTitle}
                />
              </ErrorBoundary>
            </SafeAreaInsetsContext.Provider>
          </SlideSection>
        )}

        {visited.library && (
          <SlideSection slide={slide} id="library" shown={laidOut('library')} {...themedPane('library')}>
            <SafeAreaInsetsContext.Provider value={paneInsets}>
              <Library
                db={db}
                text={text}
                study={services.study}
                memory={services.memory}
                day={day}
                draftGuard={draftGuard}
                stack={nav.stacks.library}
                active={nav.tab === 'library'}
                section={nav.section !== null && nav.section.generation === nav.generation ? nav.section : null}
                place={place}
                refreshKey={headnoteEpoch}
                onPush={routePush}
                onReplace={routeReplace}
                onBack={back}
                onResume={resume}
                onShelf={openShelf}
                shelfSignal={shelfHome}
                onAnchor={routeAnchor}
                onOpenSettings={openSettings}
                settingsAttention={settingsAttention}
                titleRef={libraryTitle}
                backRef={libraryBack}
              />
            </SafeAreaInsetsContext.Provider>
          </SlideSection>
        )}
      </SlideLayer>

      <Settings
        services={services}
        day={day}
        onTranslationChanged={onTranslationChanged}
        onRestored={restored}
        request={settingsRequest}
        onAttentionChange={onSettingsAttentionChange}
        onChangeBook={openShelf}
        closeRequest={settingsClose}
        onShownChange={onSettingsShown}
        onCloseRefused={onSettingsCloseRefused}
      />

      {/* Never over the launch weave or a load error; a fault inside hides only the card. */}
      {launched && (sessionStatus === 'ready' || sessionStatus === 'choosing') && <WhatsNewPopup releases={whatsNew} onClose={closeWhatsNew} />}

      {ribbon ? (
        <View
          style={[
            styles.ribbon,
            { backgroundColor: palette.paper, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right },
          ]}
          // study-notes S01: a docked verse sheet covers the ribbon; it is hidden from TalkBack and keyboard until it goes.
          importantForAccessibility={ribbonCovered ? 'no-hide-descendants' : 'auto'}
          accessibilityElementsHidden={ribbonCovered}
        >
          <PaneFocus.Provider value={ribbonFocusable && !ribbonCovered}>
            <ThreadTabs selected={nav.tab} onSelect={select} dueCount={badge} />
          </PaneFocus.Provider>
        </View>
      ) : null}
    </View>
  );
}

/**
 * After a restore (S15): the data on this phone was replaced, and the stores
 * that read it at launch still hold the old copy. Nothing can be used until the
 * app restarts. If the restart cannot run, the reader is told to reopen it.
 */
function RestoredLock({ clearing }: { clearing: boolean }) {
  const [failed, setFailed] = useState(false);
  const restart = () => {
    setFailed(false);
    nativeResetEnv.reloadApp().catch(() => setFailed(true));
  };
  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <Page>
        <View style={styles.lock}>
          <Text style={styles.lockTitle} accessibilityRole="header">
            Restore complete
          </Text>
          <Text style={styles.lockBody}>
            Your data on this phone has been replaced. Restart One Blue Thread to open it. Nothing can be changed until
            then.
          </Text>
          <ActionButton label="Restart now" onPress={restart} busy={clearing} />
          {failed ? (
            <Text style={styles.lockBody} accessibilityLiveRegion="polite">
              The app couldn&apos;t restart itself. Close it completely and open it again.
            </Text>
          ) : null}
        </View>
      </Page>
    </View>
  );
}

/**
 * Light status-bar icons over a dark ground: the focused review, and the reader
 * under Night light (S11b). It sits inside <Appearance> to read the resolved light.
 */
function ReaderStatusBar({ review }: { review: boolean; reading?: boolean }) {
  const { resolved } = useAppearance();
  return <StatusBar style={review || resolved === 'night' ? 'light' : 'dark'} />;
}

/** memory-reminders S02: the last notification tap handed to the routes (`identifier@date`). */
const NOTIFICATION_TAP_KEY = 'notification_tap_handled';

/** The quiet, with no touch, the Library's offscreen mount waits for once the reading is up. */
const WARM_QUIET_MS = 1500;
// seal-flow S05: how often the warm Library's priming asks again while Read is busy.
const PRIME_RETRY_MS = 250;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: tokens.color.paper },
  panes: { flex: 1 },
  pane: { backgroundColor: tokens.color.paper },
  ribbon: { backgroundColor: tokens.color.paper },
  lock: { flex: 1, justifyContent: 'center', gap: tokens.space[4] },
  lockTitle: { fontFamily: tokens.font.display, fontWeight: '700', fontSize: 22, color: tokens.color.ink },
  lockBody: { fontFamily: tokens.font.display, fontSize: 16, lineHeight: 24, color: tokens.color.ink60 },
});

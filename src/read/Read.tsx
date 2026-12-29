import { memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { isLoaded as fontLoaded } from 'expo-font';
import { AppState, ScrollView, StyleSheet, View, useWindowDimensions, type Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedRef, runOnJS, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { contentsFor, getHeadnote, headnoteRange, latestSeal, removeHeadnote, type Headnote } from '../headnote';
import {
  bookmarksForChapter,
  getPassageNote,
  removePassageNote,
  draftKey,
  saveDraft,
  type DraftTarget,
  type EntryRef,
} from '../library/entries';
import { meta } from '../log/log';
import {
  clearPickReplayMemo,
  loadSealPickState,
  readWeaveEvents,
  savePick,
  type ExpectedSeal,
  type SavePickResult,
  type SealPickState,
} from '../log/tapestry';
import { addDays } from '../log/time';
import { pickFailureReloads } from './pickFailure';
import { logErrorOncePerLaunch, logErrorQuietly } from '../errors';
import type { Services } from '../services';
import type { SettingsPage } from '../state/navigation';
import { afterCommit, useHeadnoteEpoch } from '../state/headnoteEpoch';
import { useSealRehearsal } from '../state/sealRehearsal';
import { readingLoggable, useSession, type LoadObserver } from '../state/session';
import { quickPicks } from '../library/nextBook';
import { resumeChapter } from '../library/search';
import { IconButton } from '../ui/controls';
import { LineIcon } from '../ui/LineIcon';
import { NextBook } from './NextBook';
import { chapterBookName, verseReference } from '../text/canon';
import { bundledChapterCount, bundledVerseIds, computeLookaheadTargets } from '../text';
import { loadJournal, type Canon, type JournalSnapshot } from '../tapestry/history';
import type { Verse } from '../text/provider';
import { TranslationSection, translationName } from '../settings/TranslationSection';
import { ArrivalZone, RunningTitle, runningTitle } from './ArrivalZone';
import { ScriptureZone, type ChapterTermCue, type ScriptureZoneHandle } from './ScriptureZone';
import { StudyHint } from './StudyHint';
import { SealZone } from './SealZone';
import { DismissalZone } from './DismissalZone';
import { journalClothWidth } from './journalLayout';
import { markSeal, sinceSeal } from './sealTiming';
import { peekHeldCloth, releaseHeldCloth } from '../ui/art/heldCloth';
import { readingTitle, sittingCount } from './readingTitle';
import { deferJournalLoad, pickGenerationOf } from './sealHandoff';
import {
  SEAL_PAGES,
  holdsPriorBands,
  initialSealPage,
  journalVisible,
  mountsJournal,
  priorCoverage,
  reduceSealPage,
  sameLive,
  sealPageKey,
  sealRowFrozen,
  type HeldPrior,
  type ReturnIntent,
  type SealPageEvent,
  type SealPageState,
} from './sealPage';
import { afterDrawnFrame, afterFirstFrame } from '../ui/frames';
import { SlideLayer, SlideMoving, SlideSection, usePageSlide } from '../ui/PageSlide';
import { PaneFocus, usePaneFocusable } from '../ui/paneFocus';
import type { WeaveSnapshot } from '../tapestry/scene';
import { HeadnoteSheet, type DraftGuard, type NarrowedRange } from './HeadnoteSheet';
import { showReturnLink } from './returnLink';
import { readingEndReached, scriptureFitsOnScreen } from './readingProgress';
import {
  PLACE_KEY,
  anchorAt,
  canPersistPlace,
  offsetUnderStrip,
  openingOffset,
  parsePlace,
  placeFor,
  restoreAnchor,
  sameVerse,
  serializePlace,
  verseKey,
  visibleStripOffset,
  type Anchor,
  type VerseBox,
  type VerseId,
} from './readingPlace';
import { releaseSplash } from '../startup/splash';
import { mark, summary } from '../startup/timing';
import { ErrorState } from '../ui/FeedbackState';
import { LaunchWeave } from '../ui/LaunchWeave';
import { FLIGHT_START, beginAttempt, flightStage, handsOff, type FlightState } from '../ui/flight';
import { SwallowDeparture, useFlightValues } from '../ui/SwallowFlight';
import { useAppearance } from '../ui/Appearance';
import { BookCloth } from '../ui/art/Binding';
import { clearTapestryPictures } from '../ui/art/Tapestry';
import { holdPriorImage, warmPrior } from './warmPrior';
import { useMotion } from '../ui/motion';
import { Page, PageHeader, focusOn } from '../ui/Page';
import { Sheet } from '../ui/Sheet';
import { tokens } from '../ui/tokens';
import { VerseContextSheet } from '../study/VerseContextSheet';
import { useNotesFollow } from './useNotesFollow';
import { useVerseStudy } from './useVerseStudy';
import { visibleTermCues } from '../study/selection';

interface ReadProps {
  services: Services;
  /**
   * Read is the showing tab (interface-audit S10). Offscreen it stays mounted
   * and keeps its place, but logs no reading, probe exposure or seal and
   * prewarms nothing.
   */
  active: boolean;
  /** The logical day (4 AM boundary), from the host: it moves on at a live day change. */
  day: string;
  /** Bumped when the selected Read tab is pressed again: back to the top. */
  topSignal?: number;
  /** The chapter title: choose a chapter (the book's page in the Library). */
  onChapters?: (book: string) => void;
  /** A translation switch succeeded: the host rebuilds services so it takes effect. */
  onTranslationChanged?: () => void;
  /** Opens Settings (optionally at a specific page, e.g. Reminder from the arrival return link). */
  onOpenSettings: (page?: SettingsPage) => void;
  /** Support needs attention (lights the Settings gear dot). */
  settingsAttention?: boolean;
  /** The route reducer's hold on an unsaved headnote or note draft (interface-audit S12). */
  draftGuard?: DraftGuard;
  /** The reading journal's Memory link (D11): the Memory tab. */
  onMemory?: () => void;
  /** seal-flow S04: Memory's due count, the ribbon badge's own (undefined while unknown). */
  dueCount?: number;
  /** tapestry-art S13: the journal's My tapestries (the Library's section), or one piece enlarged by its detail key. */
  onTapestries?: (piece?: string) => void;
  /** The launch weave has gone: the host may now show what's new (whats-new-popup S01). */
  onLaunched?: () => void;
  /** seal-flow S01 fix: a shell overlay (What's new) is over Read. */
  overlayOpen?: boolean;
  /**
   * seal-flow S03: hardware Back on a clean Read tab (EditionRoot asks only
   * after its overlays, review, drafts and confirmations). True when Read took
   * it: the journal slides back to the sealed passage.
   */
  backRef?: MutableRefObject<(() => boolean) | null>;
  /** seal-flow S05: whether Read is sealing, sliding or revealing, for the shell's offscreen Library mount to wait. */
  busyRef?: MutableRefObject<(() => boolean) | null>;
}

/** The canon the journal counts against: the bundled WEB's own verse ids. */
const JOURNAL_CANON: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };

// §04 — one flow, no navigation: Arrival → Recall (if due) →
// Scripture → Seal → Weave → Dismissal, one continuous scroll. Weave
// is also reachable any time via the knot (W5), independent of
// today's seal.
// seal-flow S05: memoised, so a shell render (the Library's offscreen mount) never re-renders Read mid-seal.
export const Read = memo(function Read({ services, active, day, topSignal = 0, onChapters, onTranslationChanged, onOpenSettings, settingsAttention = false, draftGuard, onMemory, dueCount, onTapestries, onLaunched, overlayOpen = false, backRef, busyRef }: ReadProps) {
  mark('flowRender');
  const { db, log, text, study, memory, notifier } = services;
  const session = useSession();
  // The OS setting and the reader's own choice, together (interface-audit S11).
  const { reduced: reducedMotion } = useMotion();
  const appearance = useAppearance();
  const { palette } = appearance;
  const insets = useSafeAreaInsets();

  const scrollY = useSharedValue(0);
  const contentHeight = useSharedValue(1);
  const layoutHeight = useSharedValue(1);
  const scriptureTop = useSharedValue(0);
  const scriptureBottom = useSharedValue(0);
  const sealLineY = useSharedValue(-1);
  const headingBottom = useSharedValue(0);
  // study-notes S01: how much of the viewport's foot the docked verse sheet covers,
  // and the spacer that lets the reading's end rise above it (never counted as reading).
  const coveredBottom = useSharedValue(0);
  const spacerHeight = useSharedValue(0);
  const coveredRef = useRef(0);
  const spacerRef = useRef(0);
  // True while the verse sheet is on a full page: the reading behind it is not seen (proofreader F1).
  const studyBlocked = useSharedValue(false);
  // JS-thread mirrors for checkEndShown: a shared value read right after a JS write can be stale.
  const blockedRef = useRef(false);
  const contentHeightRef = useRef(0);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const readingStartFired = useSharedValue(false);
  const scrollEndFired = useSharedValue(false);
  // True while a restore moves the page: that scroll is the app's, never reading.
  const restoring = useSharedValue(false);
  // Read's visibility, for the JS thread (activeRef) and the scroll worklet (onScreen).
  const activeRef = useRef(active);
  activeRef.current = active;
  const onScreen = useSharedValue(active);
  // seal-flow S03: set again below once the passage page's ownership is known.
  useEffect(() => {
    onScreen.value = activeRef.current;
  });

  // Plain mirrors of the measured heights (see checkFitsOnScreen below).
  const viewportHeightRef = useRef(0);
  const scriptureBottomRef = useRef(0);

  // The day this screen shows. It follows the host's logical day, except that
  // an open headnote draft holds the old day until it closes (see below).
  const [today, setToday] = useState(day);
  const readingStartLogged = useRef(false);
  const scrollEndLogged = useRef(false);

  // page-transitions S04: while the launch shows, each load gets its own
  // read-only observer, so the swallow's line follows that load's real steps.
  // A newer load, a retry or unmount retires the old one: a late step from it
  // changes nothing. After launch, day and translation reloads get none.
  const launching = useRef(true);
  const loadAttempt = useRef(0);
  const [flightState, setFlightState] = useState<FlightState>(FLIGHT_START);
  const flight = useFlightValues();
  // The flight clock when the current attempt began: the long-wait rule is per attempt.
  const attemptStartMs = useRef(0);
  const startLoad = useCallback(() => {
    const attempt = ++loadAttempt.current;
    let observe: LoadObserver | undefined;
    if (launching.current) {
      attemptStartMs.current = flight.clock.value;
      setFlightState(beginAttempt(attempt));
      observe = (stage) => {
        if (attempt !== loadAttempt.current || !launching.current) return;
        setFlightState((prev) => flightStage(prev, attempt, stage));
      };
    }
    void session.load(db, log, text, today, observe);
  }, [session, db, log, text, today]);
  useEffect(() => {
    startLoad();
    return () => {
      loadAttempt.current++; // superseded or gone: the old observer goes quiet
    };
  }, [db, log, text, today]);

  const [reminderHour, setReminderHour] = useState<number | null>(() => services.reminder.hour());
  useEffect(() => {
    setReminderHour(services.reminder.hour());
    return services.reminder.subscribe((state) => setReminderHour(state.hour));
  }, [services.reminder]);

  const yesterday = addDays(today, -1);
  // seal-flow S03 stall cut: the return link shows only before today's seal, so a sealed
  // render (the seal's own commit included) never scans every day row for it.
  const earlierSealed = useMemo(
    () => (session.sealedToday ? [] : log.daysBetween('0000-01-01', yesterday).filter((d) => d.sealed === 1)),
    [log, yesterday, session.sealedToday],
  );
  const returnLink: 'set' | 'change' | null = showReturnLink({
    sealedToday: session.sealedToday,
    yesterdaySealed: earlierSealed.some((d) => d.local_date === yesterday),
    anyEarlierSeal: earlierSealed.length > 0,
  })
    ? reminderHour === null
      ? 'set'
      : 'change'
    : null;

  // Once per logical day: a translation switch reloads the session but never
  // re-plans notifications (interface-audit S10).
  const syncedFor = useRef<string | null>(null);
  useEffect(() => {
    // end-of-book S01: a day waiting on "What will you read next?" is still today's, unread.
    if ((session.status !== 'ready' && session.status !== 'choosing') || syncedFor.current === today) return;
    syncedFor.current = today;
    notifier.sync(today).catch((e: unknown) => logErrorOncePerLaunch(db, 'notification sync failed', e));
  }, [session.status, notifier, today, db]);

  // The seal opens once the reader reaches the end of the reading. Mirrors the
  // worklet-side scrollEndFired shared value into plain React state so
  // SealZone (a JS-thread component) can read it.
  const [hasReachedEnd, setHasReachedEnd] = useState(false);

  const logReadingStart = useCallback(() => {
    if (!activeRef.current) return;
    // A sealed day's reading stays on screen without being read into the log again (S14).
    if (!readingLoggable(useSession.getState(), today)) return;
    if (readingStartLogged.current) return;
    readingStartLogged.current = true;
    log.write({ type: 'reading_start', book: session.book, chapter: session.chapter, sitting: session.sittingIndex });
  }, [log, session.book, session.chapter, session.sittingIndex, today]);

  const logScrollEnd = useCallback(
    (scrollPct: number) => {
      if (!activeRef.current) return;
      if (!readingLoggable(useSession.getState(), today)) return;
      if (scrollEndLogged.current) return;
      scrollEndLogged.current = true;
      setHasReachedEnd(true);
      log.write({
        type: 'scroll_end',
        book: session.book,
        chapter: session.chapter,
        sitting: session.sittingIndex,
        scroll_pct: scrollPct,
      });
    },
    [log, session.book, session.chapter, session.sittingIndex, today],
  );

  // interface-audit S11 — the line the reader left (src/read/readingPlace.ts).
  // Each verse reports its box; once the whole sitting is measured and its
  // font is in, the stored place is restored once per sitting, without
  // counting as reading. The place is written on scroll end, tab exit and
  // background, and only after that restore has run.
  const sittingVerses = useMemo(
    () => session.sittings[session.sittingIndex] ?? [],
    [session.sittings, session.sittingIndex],
  );
  const verseBoxes = useRef(new Map<string, VerseBox>());
  const scriptureTopRef = useRef(-1);
  const placeKey = `${today}|${session.book}|${session.chapter}|${session.sittingIndex}|${sittingVerses.length}`;
  const restoredFor = useRef<string | null>(null);
  const lastSavedPlace = useRef<string | null>(null);
  /** The sitting's boxes in scroll-content coordinates, or null until every one is measured. */
  const contentBoxes = useCallback((): VerseBox[] | null => {
    if (scriptureTopRef.current < 0 || sittingVerses.length === 0) return null;
    const boxes: VerseBox[] = [];
    for (const v of sittingVerses) {
      const box = verseBoxes.current.get(verseKey(v));
      if (!box) return null;
      boxes.push({ ...box, y: box.y + scriptureTopRef.current });
    }
    return boxes;
  }, [sittingVerses]);
  const savePlace = useCallback(
    (y?: number, leaving = false) => {
      // seal-flow S05: the place is Read's own: never written while Read is hidden, save the leave itself.
      if (!activeRef.current && !leaving) return;
      if (!canPersistPlace({ ready: session.status === 'ready', restored: restoredFor.current === placeKey })) return;
      if (__DEV__ && useSealRehearsal.getState().phase !== 'off') return;
      const boxes = contentBoxes();
      if (!boxes) return;
      const anchor = anchorAt(boxes, y ?? scrollY.value);
      const raw = anchor
        ? serializePlace(placeFor(anchor, { sittingIndex: session.sittingIndex }, session.sealedToday ? today : null))
        : '';
      if (raw === lastSavedPlace.current) return;
      lastSavedPlace.current = raw;
      meta.set(db, PLACE_KEY, raw);
    },
    [session.status, session.sittingIndex, session.sealedToday, placeKey, contentBoxes, scrollY, today, db],
  );
  const restoreTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The font is bundled and normally in before the text lays out; if not,
  // wait for it a few times (its reflow re-measures), then restore anyway.
  const fontWaits = useRef(0);
  const tryRestore = useCallback(() => {
    if (session.status !== 'ready' || restoredFor.current === placeKey) return;
    if (viewportHeightRef.current <= 0) return;
    const boxes = contentBoxes();
    if (!boxes) return;
    if (!fontLoaded(tokens.font.scripture) && fontWaits.current < 8) {
      fontWaits.current += 1;
      if (restoreTimer.current) clearTimeout(restoreTimer.current);
      restoreTimer.current = setTimeout(() => tryRestoreRef.current(), 250);
      return;
    }
    restoredFor.current = placeKey;
    lastSavedPlace.current = meta.get(db, PLACE_KEY);
    const anchor = restoreAnchor(
      parsePlace(lastSavedPlace.current),
      { book: session.book, sittingIndex: session.sittingIndex, verses: sittingVerses },
      today,
    );
    // A portion with no place of its own (a new day's chapter) opens at the top, never at the last one's offset.
    const y = openingOffset(anchor, boxes, viewportHeightRef.current, scrollY.value);
    if (y === null) return;
    restoring.value = true;
    scrollRef.current?.scrollTo({ y, animated: false });
    if (restoreTimer.current) clearTimeout(restoreTimer.current);
    restoreTimer.current = setTimeout(() => {
      restoring.value = false;
    }, 500);
  }, [session.status, session.book, session.sittingIndex, placeKey, contentBoxes, sittingVerses, today, db, restoring, scrollRef, scrollY]);
  const tryRestoreRef = useRef(tryRestore);
  tryRestoreRef.current = tryRestore;
  useEffect(() => () => {
    if (restoreTimer.current) clearTimeout(restoreTimer.current);
  }, []);
  // Batched to one attempt a frame, however many verses report at once.
  const restoreFrame = useRef<number | null>(null);
  const scheduleRestore = useCallback(() => {
    if (restoredFor.current === placeKey || restoreFrame.current !== null) return;
    restoreFrame.current = requestAnimationFrame(() => {
      restoreFrame.current = null;
      tryRestore();
    });
  }, [placeKey, tryRestore]);
  useEffect(() => scheduleRestore(), [scheduleRestore]);

  // study-notes S03: a text-size or artwork change keeps the line on top. The anchor is
  // taken before the boxes re-measure (a layout effect, ahead of any onLayout), under the
  // running title strip if shown, and held across rapid consecutive taps until
  // PLACE_HOLD_QUIET_MS pass after a coalesced re-measure (or PLACE_HOLD_MAX_MS before
  // any layout arrives) or the reader drags. `restoring` marks those moves as the app's.
  const heldPlace = useRef<Anchor | null>(null);
  const heldStripOffset = useRef(0);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdFrame = useRef<number | null>(null);
  const releaseHold = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    if (holdFrame.current !== null) cancelAnimationFrame(holdFrame.current);
    holdFrame.current = null;
    if (heldPlace.current === null) return;
    heldPlace.current = null;
    heldStripOffset.current = 0;
    restoring.value = false;
  }, [restoring]);
  const armHoldTimer = useCallback(
    (ms: number) => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      holdTimer.current = setTimeout(releaseHold, ms);
    },
    [releaseHold],
  );
  const flushHold = useCallback(() => {
    if (heldPlace.current === null) return;
    const boxes = contentBoxes();
    const y = boxes ? offsetUnderStrip(heldPlace.current, boxes, heldStripOffset.current) : null;
    if (y !== null && Math.abs(y - scrollY.value) > 0.5) {
      restoring.value = true;
      scrollRef.current?.scrollTo({ y, animated: false });
    }
    armHoldTimer(PLACE_HOLD_QUIET_MS);
  }, [contentBoxes, scrollY, restoring, scrollRef, armHoldTimer]);
  const applyHold = useCallback(() => {
    if (heldPlace.current === null || holdFrame.current !== null) return;
    holdFrame.current = requestAnimationFrame(() => {
      holdFrame.current = null;
      flushHold();
    });
  }, [flushHold]);
  const holdKey = `${appearance.textScale}|${appearance.artwork}`;
  const lastHoldKey = useRef(holdKey);
  useLayoutEffect(() => {
    if (lastHoldKey.current === holdKey) return;
    lastHoldKey.current = holdKey;
    // Until the opening's own restore has run, that restore places the page.
    if (restoredFor.current !== placeKey) return;
    if (heldPlace.current === null) {
      const stripOffset = visibleStripOffset(scrollY.value, headingBottom.value, RUNNING_TITLE_OFFSET);
      const boxes = contentBoxes();
      const anchor = boxes ? anchorAt(boxes, scrollY.value + stripOffset) : null;
      if (!anchor) return; // at the top: the page opens at the top again by itself
      heldPlace.current = anchor;
      heldStripOffset.current = stripOffset;
    }
    restoring.value = true;
    armHoldTimer(PLACE_HOLD_MAX_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdKey]);
  useEffect(() => () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (holdFrame.current !== null) cancelAnimationFrame(holdFrame.current);
  }, []);

  // Tab exit and background keep the place too.
  const savePlaceRef = useRef(savePlace);
  savePlaceRef.current = savePlace;
  useEffect(() => {
    if (!active) savePlace(undefined, true);
    // Only the change of tab: savePlace itself changes with every reading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') savePlaceRef.current();
    });
    return () => sub.remove();
  }, []);

  const scriptureRef = useRef<ScriptureZoneHandle>(null);
  // study-notes S01: the verse sheet's state and actions (src/read/useVerseStudy.ts).
  // A new chapter or portion closes it; a Memory change does not.
  const focusVerse = useCallback((id: VerseId) => scriptureRef.current?.focusVerse(id), []);
  const verseStudy = useVerseStudy({
    db,
    study,
    memory,
    today,
    verses: sittingVerses,
    resetKey: `${session.book}|${session.portionChapters.join(',')}`,
    onFocusVerse: focusVerse,
  });
  const { contextVerse, rangeAnchor, contextRef, dismissContext } = verseStudy;
  // Docked over the live page: the page keeps its touches and reading; a full page blocks it.
  const studyDocked = contextVerse !== null && verseStudy.docked;
  const [studyHeight, setStudyHeight] = useState(0);
  // Kept while the sheet is open in any form, so going to a full page changes no layout (F1).
  const covered = contextVerse !== null ? studyHeight : 0;
  // study-notes S02: the spacer keeps the tallest the sheet has been while open, so
  // dropping low never shortens the page under the reader (only the cover changes).
  const spacerMax = useRef(0);
  const spacer = contextVerse !== null ? Math.max(spacerMax.current, covered) : 0;
  spacerMax.current = spacer;

  // study-notes S02: the note keeps up with the reading (src/read/useNotesFollow.ts).
  // What brought the sheet's verse: a tap, an arrow, or following.
  const movedRef = useRef<'tap' | 'step' | 'follow'>('tap');
  const followVerse = verseStudy.rangePreview ? null : contextVerse;
  const follow = useNotesFollow({
    open: contextVerse !== null,
    // study-notes S03: and while Reading options hide the notes.
    paused: !verseStudy.docked || verseStudy.rangePreview !== null || appearance.pickerOpen,
    verse: followVerse,
    boxes: () => contentBoxes(),
    origin: () => scriptureTopRef.current,
    scrollTo: (y, animated) => scrollRef.current?.scrollTo({ y, animated }),
    offset: () => scrollY.value,
    onVerse: (id) => {
      movedRef.current = 'follow';
      verseStudy.handleOpenVerse(id);
    },
  });
  // A tap (or "Next note") raises the sheet and moves focus to its title.
  const openVerse = useCallback(
    (id: VerseId) => {
      movedRef.current = 'tap';
      follow.raise();
      verseStudy.handleOpenVerse(id);
    },
    [follow.raise, verseStudy.handleOpenVerse], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const openTerm = useCallback(
    (articleId: string, id: VerseId) => {
      movedRef.current = 'tap';
      follow.raise();
      verseStudy.handleOpenTerm(articleId, id);
    },
    [follow.raise, verseStudy.handleOpenTerm], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const handleStudyDocked = useCallback(
    (next: boolean) => {
      if (next && !verseStudy.docked && !verseStudy.rangePreview && !appearance.pickerOpen) {
        verseStudy.setDocked(true);
        follow.catchUp();
        return;
      }
      verseStudy.setDocked(next);
    },
    [verseStudy.docked, verseStudy.rangePreview, verseStudy.setDocked, appearance.pickerOpen, follow.catchUp], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const stepAt = followVerse ? sittingVerses.findIndex((v) => sameVerse(v, followVerse)) : -1;
  const stepVerse = (direction: -1 | 1) => {
    const to = sittingVerses[stepAt + direction];
    if (stepAt < 0 || !to) return;
    movedRef.current = 'step';
    verseStudy.handleOpenVerse({ book: to.book, chapter: to.chapter, verse: to.verse });
  };

  // Only the two worklets go into the scroll worklet's closure, never the whole hook result.
  const { onFrame: followFrame, onDrag: followDrag, settle: followSettle } = follow;
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
      if (!onScreen.value) return;
      if (restoring.value) return;
      // study-notes S02: the tint and the line, on the UI thread; JS only when a new verse is entered.
      followFrame(event.contentOffset.y);

      const viewportMid = event.contentOffset.y + layoutHeight.value / 2;
      if (!readingStartFired.value && viewportMid > scriptureTop.value) {
        readingStartFired.value = true;
        runOnJS(logReadingStart)();
      }

      // study-notes S01: the end counts only when it is seen above the docked sheet,
      // never under a full page (src/read/readingProgress.ts readingEndReached).
      if (!scrollEndFired.value) {
        const share = readingEndReached({
          offset: event.contentOffset.y,
          layoutHeight: layoutHeight.value,
          contentHeight: contentHeight.value,
          scriptureBottom: scriptureBottom.value,
          coveredBottom: coveredBottom.value,
          spacerHeight: spacerHeight.value,
          blocked: studyBlocked.value,
        });
        if (share !== null) {
          scrollEndFired.value = true;
          runOnJS(logScrollEnd)(share);
        }
      }
    },
    onBeginDrag: () => {
      restoring.value = false; // the reader's own hand from here on
      runOnJS(releaseHold)();
      followDrag();
    },
    // The place is kept at rest only: never per frame.
    onEndDrag: (event) => {
      runOnJS(savePlace)(event.contentOffset.y);
      runOnJS(followSettle)(event.contentOffset.y);
    },
    // study-notes S02 (device check 5): at rest the line's verse comes from the final offset.
    onMomentumEnd: (event) => {
      runOnJS(savePlace)(event.contentOffset.y);
      runOnJS(followSettle)(event.contentOffset.y);
    },
  });

  // A sitting short enough to fit on screen never scrolls, so the scroll
  // handler above would never mark it started or finished and the seal would
  // stay locked. Judge it from layout instead (src/read/readingProgress.ts).
  // Plain mirrors of the two heights: a shared value read on the JS thread
  // right after a JS-thread write can still return its previous value.
  const checkFitsOnScreen = useCallback(() => {
    if (!activeRef.current) return;
    if (session.sealedToday || (session.sittings[session.sittingIndex]?.length ?? 0) === 0) return;
    // study-notes S01: a docked verse sheet hides the viewport's foot; a full page hides it all.
    if (studyBlocked.value) return;
    if (!scriptureFitsOnScreen(scriptureBottomRef.current, viewportHeightRef.current - coveredRef.current)) return;
    if (!readingStartFired.value) {
      readingStartFired.value = true;
      logReadingStart();
    }
    if (!scrollEndFired.value) {
      scrollEndFired.value = true;
      logScrollEnd(1);
    }
  }, [session.sealedToday, session.sittings, session.sittingIndex, readingStartFired, scrollEndFired, logReadingStart, logScrollEnd]);
  // study-notes S01: the end already in view (a sheet just closed, or Read shown again
  // after a tab switch closed it) counts without waiting for the next scroll.
  // Device check item 4: it reads the plain mirrors (the sheet's room, the heights, the
  // block), never shared values just written on this thread, and runs again once the
  // content's new size is known, so a spacer that has just gone is never counted.
  const checkEndShown = useCallback(() => {
    if (!activeRef.current || restoring.value || scrollEndFired.value || scrollEndLogged.current) return;
    const share = readingEndReached({
      offset: scrollY.value,
      layoutHeight: viewportHeightRef.current,
      contentHeight: contentHeightRef.current,
      scriptureBottom: scriptureBottomRef.current,
      coveredBottom: coveredRef.current,
      spacerHeight: spacerRef.current,
      blocked: blockedRef.current,
    });
    if (share === null) return;
    scrollEndFired.value = true;
    logScrollEnd(share);
  }, [restoring, scrollEndFired, scrollY, logScrollEnd]);
  // Layout that happened offscreen is judged when Read shows again.
  useEffect(() => {
    if (active) {
      checkFitsOnScreen();
      checkEndShown();
    }
  }, [active, checkFitsOnScreen]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new day re-arms the once-per-reading guards (the session reloads for it above),
  // and so does a new reading on screen: a re-split (match-the-mockup S01) names a
  // different verse range, so the seal stays locked until its own end is reached.
  const guardsKey = `${today}|${session.readingId}`;
  const guardsFor = useRef(guardsKey);
  useEffect(() => {
    if (guardsFor.current === guardsKey) return;
    guardsFor.current = guardsKey;
    readingStartLogged.current = false;
    scrollEndLogged.current = false;
    readingStartFired.value = false;
    scrollEndFired.value = false;
    setHasReachedEnd(false);
  }, [guardsKey, readingStartFired, scrollEndFired]);

  // S08: today's row weaves in only after a seal made just now, never for a
  // day that loaded already sealed. Keyed by date so midnight clears it.
  const [justSealedOn, setJustSealedOn] = useState<string | null>(null);
  // S09: one-shot verse-choice offer, armed strictly after result.ok in handleSeal.
  const [pickOfferArmed, setPickOfferArmed] = useState(false);
  // interface-audit S14: why the last seal failed, shown under the line until the next try.
  const [sealError, setSealError] = useState<string | null>(null);
  useEffect(() => setSealError(null), [today]);
  // seal-flow S02: Read no longer shows the open cloth over the seal (the swallow
  // shows the hold; the journal shows what the reading added), so there is no
  // pre-seal cloth to carry into the journal: S03 holds the prior bands instead.
  // Seal handoff variant A: the seal moves over the journal as it commits, so
  // its SealZone mounts again; set before the commit, it fades in from the hold.
  // `held`: by the hold, so the pill keeps the hold's words as it fades.
  const [sealedHere, setSealedHere] = useState<{ day: string; held: boolean } | null>(null);
  // The seal line's Y within the stage, and the stage's in the scroll content.
  const sealStageY = useRef(0);
  const sealLineInStage = useRef<number | null>(null);
  // S09: stable DB identity so a restore or replacement invalidates caches and generation.
  const dbIdsRef = useRef(new WeakMap<object, number>());
  const nextDbIdRef = useRef(1);
  const dbId = useMemo(() => {
    let id = dbIdsRef.current.get(db);
    if (!id) {
      id = nextDbIdRef.current++;
      dbIdsRef.current.set(db, id);
    }
    return id;
  }, [db]);
  // seal-flow S03: the cloth as it stands before today's seal, read while Read is idle
  // (never shown on Read: plate B02), so a fresh seal's journal holds it from the slide's first frame.
  // Keyed on the visit, the reading and the picks: a pick change (savePick) bumps
  // warmEpoch, so a prior woven before it is never handed to the journal.
  const warmPriorRef = useRef<{ key: string; prior: HeldPrior } | null>(null);
  const [warmEpoch, setWarmEpoch] = useState(0);
  // The held image is built at the journal cloth's own size (DismissalZone journalClothWidth).
  const { width: frameWidth } = useWindowDimensions();
  const clothWidth = journalClothWidth(frameWidth, insets.right);
  const warmFor = `${dbId}|${today}|${session.readingId}|${warmEpoch}|${Math.round(clothWidth)}`;
  // seal-flow S03 — Read's two pages, the passage and the reading's journal
  // (src/read/sealPage.ts). The model lives in a ref so a seal's await can
  // read the attempt it began; each accepted change re-renders once.
  const pageRef = useRef<SealPageState | null>(null);
  const [, setPageTick] = useState(0);
  const dispatchPage = useCallback((e: SealPageEvent) => {
    const cur = pageRef.current;
    if (!cur) return;
    const next = reduceSealPage(cur, e);
    if (next === cur) return;
    pageRef.current = next;
    setPageTick((n) => n + 1);
  }, []);
  const handleSeal = useCallback(async (held: boolean): Promise<boolean | 'already'> => {
    if (!activeRef.current) return false;
    // S03: the visit and reading this seal belongs to, and the cloth as it stands now
    // (the journal's held bands, C02–C04), captured before the await from the warm read
    // (woven while Read was idle, picture recorded). Cold (no warm read yet): no full-log
    // read here; the journal reads its prior after the seal, as before (accepted departure).
    const prior: HeldPrior | null = warmPriorRef.current?.key === warmFor ? warmPriorRef.current.prior : null;
    const cold = prior === null && appearance.artwork;
    // Warm, but its image not built yet: the journal holds a paper box of the cloth's size instead.
    const noImage = prior !== null && appearance.artwork && peekHeldCloth(prior.imageKey) === null;
    // study-notes S01: sealing closes the verse sheet.
    dismissContext(null);
    markSeal();
    // One reading, one seal: only a begin the model accepts goes on to the commit.
    const before = pageRef.current;
    dispatchPage({ type: 'begin', prior });
    const began = pageRef.current;
    const attempt = began !== before ? (began?.attempt ?? null) : null;
    if (!attempt) return false;
    setSealError(null);
    setSealedHere({ day: today, held });
    const t0 = performance.now();
    let result: Awaited<ReturnType<typeof session.seal>>;
    try {
      result = await session.seal(db, log, text, today, { readingId: session.readingId });
    } catch (e) {
      dispatchPage({ type: 'result', token: attempt.token, live: attempt.live, outcome: 'refused' });
      throw e;
    }
    // S03 stall check (seal-timing.md): the commit with its sealed render, then the wait for the next frame.
    if (DEBUG_TIMING) {
      const t1 = performance.now();
      afterFirstFrame(() => console.log('[seal] commit+sealed render', Math.round(t1 - t0), 'ms · to next frame', Math.round(performance.now() - t1), 'ms'));
    }
    const outcome = result.ok ? 'ok' : result.reason === 'already-sealed' ? 'already' : 'refused';
    const settle = () => dispatchPage({ type: 'result', token: attempt.token, live: attempt.live, outcome });
    // S03 stall cut: the frozen "Reading sealed" row paints first; the journal page mounts
    // (and its slide starts) on the next frame. The attempt keeps the row frozen meanwhile,
    // and its token makes the late result a no-op if the reading changed in between.
    if (outcome === 'ok') afterFirstFrame(settle);
    else settle();
    // The cold case is worth knowing about: its held cloth is woven while the slide runs.
    if (outcome === 'ok' && cold) logErrorQuietly(db, 'seal-flow: no warm prior at seal', null);
    else if (outcome === 'ok' && noImage) logErrorQuietly(db, 'seal-flow: held image not ready', null);
    if (!result.ok) {
      // Already sealed (another route got there first) is shown as the settled sealed row, not as a failure.
      if (result.reason === 'already-sealed') return 'already';
      setSealError(result.message);
      return false;
    }
    // Committed. Only now does the new row weave in and the phone go quiet
    // for the day (§08). The sealed reading stays on screen until the next
    // logical day, so the once-per-reading guards are not re-armed here.
    setJustSealedOn(today);
    // memory-reminders D29: the cancel is at once; its re-plan can fail, so the rejection is logged, not left unhandled.
    notifier.cancelToday(today).catch((e: unknown) => logErrorOncePerLaunch(db, 'notification seal cancel failed', e));
    // S09: arm the one-shot picker offer only after a committed new seal (never on retry/refusal/rehearsal).
    if (activeRef.current && (!__DEV__ || useSealRehearsal.getState().phase === 'off')) {
      setPickOfferArmed(true);
    }
    return true;
  }, [session, db, log, text, today, notifier, dispatchPage, warmFor, appearance.artwork, dismissContext]);

  // Dev builds only — "Replay the seal" (knot). The seal and rail show their
  // unsealed look; a completed hold finishes the rehearsal instead of sealing,
  // and a released hold logs nothing. Everything else reads the real day.
  const rehearsal = useSealRehearsal((st) => st.phase);
  const rehearsing = __DEV__ && rehearsal !== 'off';
  const sealShown = rehearsing ? rehearsal === 'sealed' : session.sealedToday;
  useEffect(() => {
    if (!rehearsing || rehearsal !== 'ready') return;
    // Bring the seal line into view to rehearse on.
    const y = Math.max(0, sealLineY.value - layoutHeight.value / 2);
    scrollRef.current?.scrollTo({ y, animated: true });
  }, [rehearsing, rehearsal, sealLineY, layoutHeight, scrollRef]);
  useEffect(() => () => useSealRehearsal.getState().stop(), []);

  const handleHoldCancel = useCallback(() => {
    log.write({ type: 'hold_cancel', book: session.book, chapter: session.chapter, sitting: session.sittingIndex });
  }, [log, session.book, session.chapter, session.sittingIndex]);

  const [scrollEnabled, setScrollEnabled] = useState(true);

  // §04 — one-time study-tap hint. ChapterViewer (the knot's recorded-portion
  // viewer) is a separate component entirely, so this never shows there.
  const [studyHintSeen, setStudyHintSeen] = useState(() => meta.get(db, 'study_hint_seen') === '1');
  const handleDismissStudyHint = useCallback(() => {
    meta.set(db, 'study_hint_seen', '1');
    setStudyHintSeen(true);
  }, [db]);

  // interface-audit S11: what's new left Read for Settings (More · What's new).
  // Cues are found per chapter, so each carries its chapter and a merged
  // portion's repeated verse numbers never collide. Once per sitting, never on scroll.
  const termsByChapter = useMemo(() => {
    const groups = new Map<number, Verse[]>();
    for (const v of sittingVerses) {
      const list = groups.get(v.chapter);
      if (list) list.push(v);
      else groups.set(v.chapter, [v]);
    }
    return [...groups].flatMap(([chapter, vs]) =>
      study.termsForVerses(vs, 4).map((cue): ChapterTermCue => ({ ...cue, chapter })),
    );
  }, [sittingVerses, study]);
  const anchorVerse = rangeAnchor?.verse ?? null;
  const visibleTerms = useMemo(
    () =>
      appearance.dictionaryWords
        ? (visibleTermCues(termsByChapter, anchorVerse) as ChapterTermCue[])
        : [],
    [appearance.dictionaryWords, termsByChapter, anchorVerse],
  );


  // docs/plans/bibleproject-book-videos — today's headnote, offered after the
  // seal and never required. Keyed on the seal event itself (its own
  // local_date and passage), never on this screen's mount-time `today` or on
  // the session's book/chapter, which a restart has already moved on. Nothing
  // here logs, and saving never reloads the session.
  const headnoteSeal = useMemo(
    () => (session.sealedToday && !rehearsing ? latestSeal(db) : null),
    [session.sealedToday, rehearsing, db],
  );
  const [headnote, setHeadnote] = useState<Headnote | null>(null);
  // tapestry-art S01 — the journal's memory: the sealed book's coverage,
  // projected from the seal events for the loaded day's own seal and the
  // session's sealed book and chapter (never the advanced meta cursor, which a
  // finished book has already moved to the queued one). Re-read on a committed
  // seal, a new logical day, a replaced database and on coming back to Read.
  // Read-only: a failed read leaves the seal standing and offers a retry.
  const journalReady = session.status === 'ready' && session.sealedToday && session.day === today && !rehearsing;
  const [journal, setJournal] = useState<JournalSnapshot | null>(null);
  const journalRef = useRef<JournalSnapshot | null>(null);
  journalRef.current = journal;
  const [pickState, setPickState] = useState<SealPickState | null>(null);
  // seal-flow S03: the bands before a fresh seal, held while its journal slides in.
  const [prior, setPrior] = useState<HeldPrior | null>(null);
  const [journalEpoch, setJournalEpoch] = useState(0);
  const pickGeneration = pickGenerationOf({ dbId, day: today, readingId: session.readingId, active });
  // seal-flow S01: each opening of Settings from Read is a new visit; with the
  // database, day and reading it names the seal's live identity, so a pending
  // second tap is dropped when any of them changes.
  const [settingsVisit, setSettingsVisit] = useState(0);
  const openSettingsFromRead = useCallback(
    (page?: SettingsPage) => {
      setSettingsVisit((n) => n + 1);
      onOpenSettings(page);
    },
    [onOpenSettings],
  );
  const sealIdentity = `${dbId}|${today}|${session.readingId}|${settingsVisit}`;
  // seal-flow S03: the page model follows the reading on screen. A new database,
  // day or reading starts over on the passage with a new visit token, in this
  // very render, so nothing stale can be shown or acted on for one frame.
  const sealLive = useMemo(() => ({ dbId, day: today, readingId: session.readingId }), [dbId, today, session.readingId]);
  if (pageRef.current === null) pageRef.current = initialSealPage(sealLive);
  else if (!sameLive(pageRef.current.live, sealLive)) pageRef.current = reduceSealPage(pageRef.current, { type: 'live', live: sealLive });
  const page = pageRef.current;
  const pageKey = sealPageKey(page);
  // small-bugs S03 (issue 128): false while an in-tree sheet covers the screen (SheetHost).
  const hostFocusable = usePaneFocusable();
  // Reading events, the seal and the scroll worklet belong to the passage only while it owns Read.
  const passageLive = active && pageKey === 'passage';
  activeRef.current = passageLive;
  const sealingHere = page.attempt !== null || page.fresh !== null;
  const pageView = page.view;
  const livePickGenRef = useRef(pickGeneration);
  livePickGenRef.current = pickGeneration;
  useEffect(() => {
    clearTapestryPictures();
    clearPickReplayMemo();
    setPickOfferArmed(false);
  }, [db]);
  useEffect(() => {
    if (!active) setPickOfferArmed(false);
  }, [active]);
  useEffect(() => {
    setPickOfferArmed(false);
  }, [today, session.readingId]);
  const warmReady = session.status === 'ready' && !session.sealedToday && session.day === today && !rehearsing && appearance.artwork;
  useEffect(() => {
    if (!warmReady || !active) return;
    // seal-flow S05: the held image is released when Read is left (below); coming back to a
    // prior already read, only its image is built again, never the log read.
    const warmed = warmPriorRef.current;
    if (warmed?.key === warmFor) {
      if (peekHeldCloth(warmed.prior.imageKey) !== null) return;
      return holdPriorImage(warmed.prior, session.chapter, clothWidth, (e) => logErrorQuietly(db, 'seal-flow: held image failed', e));
    }
    // S14 re-review M1: stepped, one placement per idle callback (src/read/warmPrior.ts).
    return warmPrior(
      db,
      JOURNAL_CANON,
      { day: today, book: session.book, chapter: session.chapter },
      clothWidth,
      (prior) => {
        warmPriorRef.current = { key: warmFor, prior };
      },
      (e) => logErrorQuietly(db, 'seal-flow: warm prior failed', e),
    );
  }, [warmReady, active, db, today, session.book, session.chapter, warmFor, clothWidth]);
  // The one held image goes when Read is left or the warm key changes (heldCloth.ts).
  useEffect(() => {
    if (!active) releaseHeldCloth();
  }, [active]);
  useEffect(() => () => releaseHeldCloth(), [warmFor]);
  useEffect(() => {
    if (!journalReady) {
      setJournal(null);
      setPickState(null);
      setPrior(null);
      return;
    }
    if (!active) return;
    const target = { day: today, book: session.book, chapter: session.chapter };
    // seal-flow S03: a seal made in this visit, known from the page model. justSealedOn is set
    // only after the await, but the session's own set() renders the sealed day first, so keyed
    // on it this effect ran the whole journal load (the pick weave) inside the seal's commit.
    const fresh = sealingHere || justSealedOn === today;
    // That journal loads once its page is at rest (the slide settled), never in the seal's
    // commit and never over the slide's frames; the held image covers the wait (C02–C04).
    if (fresh && journalRef.current === null && pageView !== 'journal') return;
    // S14: like the open cloth and the collection, a failed pick read only hides the picker
    // (re-review L2: and its reason is kept in error_log).
    const load = () => {
      const t0 = DEBUG_TIMING ? performance.now() : 0;
      setJournal(loadJournal(db, target, JOURNAL_CANON));
      // seal-flow S03: only a fresh seal's reveal weaves over the bands it had before.
      // A prior captured at begin (warm) is already on the page; only the cold case reads it here.
      if (fresh && pageRef.current?.prior == null) {
        try {
          const weave = priorCoverage(readWeaveEvents(db), target, JOURNAL_CANON);
          setPrior(weave ? { weave } : null);
        } catch (e) {
          setPrior(null); // the reveal falls back to the timeline's own earlier frame
          logErrorQuietly(db, 'tapestry: priorCoverage failed', e);
        }
      }
      try {
        setPickState(loadSealPickState(db, JOURNAL_CANON, target));
      } catch (e) {
        setPickState(null);
        logErrorQuietly(db, 'tapestry: loadSealPickState failed', e);
      }
      if (DEBUG_TIMING && fresh) console.log('[seal] journal load', Math.round(performance.now() - t0), 'ms');
    };
    // seal-flow S02 fix 1: on a fresh seal, load after the sealed frame has painted, so the
    // journal's reads and the sealed cloth's weave never stall the seal moment itself.
    // S03: one frame later still, so the page slide (two frames after the journal page
    // mounts) has started on the UI thread before this JS work runs.
    if (deferJournalLoad({ handoff: fresh, loaded: journalRef.current !== null })) {
      return afterDrawnFrame(load);
    }
    load();
  }, [journalReady, active, db, today, session.book, session.chapter, session.readingId, justSealedOn, journalEpoch, sealingHere, pageView]);
  const retryJournal = useCallback(() => setJournalEpoch((n) => n + 1), []);
  const handleSavePick = useCallback(
    (
      expectedSeal: ExpectedSeal,
      expectedPickId: number | null,
      eligibleIds: readonly number[],
      verse: number | null,
      previewKey: string | null,
    ): SavePickResult => {
      // S14 re-review L4: savePick reads the sitting's verses from the latest seal row itself, as replay does.
      const res = savePick(db, log, expectedSeal, expectedPickId, eligibleIds, verse, previewKey, {
        canon: JOURNAL_CANON,
        liveGeneration: () => livePickGenRef.current,
      });
      // S14 re-review L2: past the pre-checks these mean a code fault, not a stale sheet: keep a trace.
      if (!res.ok && (res.reason === 'ineligible' || res.reason === 'unplaceable')) logErrorQuietly(db, `tapestry: savePick ${res.reason}`, null);
      // seal-flow S03: any pick change makes the warm prior stale.
      if (res.ok ? res.status !== 'noop' : pickFailureReloads(res.reason)) {
        warmPriorRef.current = null;
        setWarmEpoch((n) => n + 1);
      }
      if (res.ok && res.status !== 'noop') {
        // S09 speed: a pick only changes the details, which are part of every
        // picture's key, so the cached cloth, its earlier pictures and the
        // offers' thumbnails all stay valid: the journal lays the new detail
        // on the cloth it already wove instead of starting over.
        setJournalEpoch((n) => n + 1);
      } else if (!res.ok && pickFailureReloads(res.reason)) {
        setPickOfferArmed(false);
        clearTapestryPictures();
        setJournalEpoch((n) => n + 1);
      }
      return res;
    },
    [db, log],
  );
  // interface-audit S12: the one writing sheet holds either the day's headnote
  // or a note on verses, each by its own record.
  const [writing, setWriting] = useState<DraftTarget | null>(null);
  const headnoteOpen = writing !== null;
  // Follow the host's day, but never under an open headnote draft: re-keying
  // would drop it. The reload waits until the sheet closes.
  useEffect(() => {
    if (day !== today && !headnoteOpen) setToday(day);
  }, [day, today, headnoteOpen]);
  // Bumped when the chapter viewer edits or deletes a headnote, so today's
  // never goes stale here.
  const headnoteEpoch = useHeadnoteEpoch((st) => st.epoch);
  useEffect(() => {
    setHeadnote(headnoteSeal ? getHeadnote(db, headnoteSeal.localDate) : null);
  }, [headnoteSeal, db, headnoteEpoch]);
  // The merged-forward chapter span is only known in the sealing session,
  // while the session still holds the sealed portion.
  const headnoteChapterEnd =
    headnoteSeal && session.book === headnoteSeal.book && session.chapter === headnoteSeal.chapter
      ? session.portionChapters[session.portionChapters.length - 1] ?? null
      : null;
  const handleWriteHeadnote = useCallback(() => {
    if (headnoteSeal) setWriting({ kind: 'headnote', seal: headnoteSeal, chapterEnd: headnoteChapterEnd });
  }, [headnoteSeal, headnoteChapterEnd]);
  // Daily words go through saveHeadnote, a verse note through passage_notes
  // (saveDraft routes them). The sheet closes only after a committed write;
  // a failure keeps it open with the words.
  const handleSaveDraft = useCallback(
    (words: string, narrowed?: NarrowedRange | null): boolean => {
      if (!writing) return false;
      const result = afterCommit(saveDraft(db, writing, words, narrowed));
      if (!result.ok) return false;
      if (writing.kind === 'headnote') setHeadnote(getHeadnote(db, writing.seal.localDate));
      setWriting(null);
      return true;
    },
    [db, writing],
  );
  // The finished reading's contents at "You finished" — recomputed when today's
  // headnote changes, so a line kept on the finishing day appears straight
  // away. Kept for the finishing day (S14); Reading history is the durable home.
  const finishedContents = useMemo(() => {
    if (!session.justFinishedBook) return null;
    const reading = contentsFor(db, session.justFinishedBook)[0];
    return reading?.hasHeadnotes ? reading.rows : null;
  }, [db, session.justFinishedBook, headnote]);
  const handleDeleteDraftRecord = useCallback(() => {
    if (!writing) return;
    if (writing.kind === 'headnote') {
      removeHeadnote(db, writing.seal.localDate);
      setHeadnote(null);
      afterCommit({ ok: true });
    } else if (writing.id !== null) {
      afterCommit({ ok: removePassageNote(db, writing.id) !== null });
    }
    setWriting(null);
  }, [db, writing]);

  // Every chapter in today's portion, not just the first.
  const portionChapterKey = session.portionChapters.join(',');
  // study-notes S04: own-note marks for every chapter of the portion, filled in the
  // idle prewarm callback (never during render). Keyed by portion so a chapter
  // change never flashes the previous chapter's marks.
  const portionKey = `${session.book}|${portionChapterKey}`;
  const [notedState, setNotedState] = useState<{ key: string; keys: ReadonlySet<string> } | null>(null);
  const noted = appearance.noteMarks && notedState?.key === portionKey ? notedState.keys : undefined;
  // save-merge S02: Read tints the bookmarks in every chapter of the portion.
  // A bookmark saved or removed in the verse sheet bumps its entriesEpoch; one
  // changed in the Library bumps headnoteEpoch through afterCommit.
  const { entriesEpoch } = verseStudy;
  const portionBookmarks = useMemo(() => {
    const chapters = session.portionChapters.length > 0 ? session.portionChapters : [session.chapter];
    return chapters.flatMap((ch) => bookmarksForChapter(db, session.book, ch));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, session.book, session.chapter, portionChapterKey, entriesEpoch, headnoteEpoch]);
  const handleWriteNote = useCallback(
    (id: number | null) => {
      if (id !== null) {
        const note = getPassageNote(db, id);
        if (note) setWriting({ kind: 'note', id, ref: note });
        return;
      }
      if (contextRef) setWriting({ kind: 'note', id: null, ref: contextRef });
    },
    [db, contextRef],
  );

  // study-notes S01: the docked sheet leaves room at the page's foot (the spacer
  // after the seal stage), and the scroll worklet counts the end only above it.
  const studyGone = contextVerse === null;
  const studyOnFullPage = contextVerse !== null && !verseStudy.docked;
  const optionsOpen = appearance.pickerOpen;
  useEffect(() => {
    coveredRef.current = covered;
    spacerRef.current = spacer;
    coveredBottom.value = covered;
    spacerHeight.value = spacer;
    // study-notes S03: Reading options is docked (the page stays live to touch and focus) but
    // counts as blocking for the end: its height isn't the verse sheet's cover, and nothing
    // is read while choosing. Closing it re-runs the checks below with what then shows.
    const endBlocked = studyOnFullPage || optionsOpen;
    studyBlocked.value = endBlocked;
    blockedRef.current = endBlocked;
    if (endBlocked) return; // a full page blocks the page: nothing behind it is seen
    checkFitsOnScreen();
    // study-notes S02 (proofreader F2): the sheet has settled low and the end now shows
    // above it. The cover only shrinks at rest (sheetCover), so this never counts early.
    if (!studyGone) checkEndShown();
    // The sheet has gone and the end now shows: counted without waiting for a scroll.
    // And again on the next frame, once the spacer's removal is laid out (device check item 4).
    if (studyGone) {
      checkEndShown();
      const frame = requestAnimationFrame(checkEndShown);
      return () => cancelAnimationFrame(frame);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [covered, spacer, studyGone, studyOnFullPage, optionsOpen]);
  // Opening (or tapping another verse behind the sheet) brings the verse, or the
  // range's first verse, to 54 below the viewport's top; again once the spacer
  // first makes room, so a verse near the end can rise that far.
  const studyScrollKey = studyDocked && contextRef ? `${contextRef.chapter}:${contextRef.verseStart}` : null;
  const spacerReady = spacer > 0;
  // Device check 2b: each verse is scrolled to once per opening (and once more when the
  // spacer first makes room). Back from a full page is not a new verse: the page stays
  // where the reader left it, and the note catches up with the line instead (below).
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (contextVerse === null) scrolledFor.current = null;
  }, [contextVerse]);
  useEffect(() => {
    if (!studyScrollKey || !contextRef) return;
    const scrollFor = `${studyScrollKey}|${spacerReady}`;
    if (scrolledFor.current === scrollFor) return;
    scrolledFor.current = scrollFor;
    // Followed: the reader's own scroll put it there. Tapped or stepped: through the
    // follow hook, so its own scroll is never taken for the reader's line.
    if (movedRef.current === 'follow') {
      movedRef.current = 'tap';
      return;
    }
    if (followVerse && follow.goTo(followVerse)) return;
    const box = verseBoxes.current.get(verseKey({ book: contextRef.book, chapter: contextRef.chapter, verse: contextRef.verseStart }));
    if (!box || scriptureTopRef.current < 0) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, scriptureTopRef.current + box.y - STUDY_VERSE_TOP), animated: !reducedMotion });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studyScrollKey, spacerReady]);
  // Back from a full page (Background, a dictionary article): following resumes at the
  // line where the page now rests, so a fling made just before it still counts.
  const wasFullPage = useRef(false);
  useEffect(() => {
    if (studyOnFullPage) {
      wasFullPage.current = true;
      return;
    }
    if (studyDocked && wasFullPage.current) follow.settle();
    wasFullPage.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studyOnFullPage, studyDocked]);

  // The end of a reading's links (S14): back to the sealed reading's top, and
  // learning a passage through the verse sheet (Add to Memory; Save bookmark is
  // there too, but a bookmark is not learning).
  const scrollToOpening = useCallback(() => {
    scrollRef.current?.scrollTo({ y: Math.max(0, scriptureTopRef.current - 24), animated: !reducedMotion });
  }, [scrollRef, reducedMotion]);
  // seal-flow S03: Back, Read again and a Read reselect leave the journal by the
  // same reverse slide; once it has landed, Read again opens the passage at its
  // opening, a reselect at its top, and Back on its sealed row (D07, D08).
  const afterReturn = useRef<'readAgain' | 'top' | null>(null);
  const leaveJournal = useCallback(
    (to: ReturnIntent = 'sealed', after: 'readAgain' | 'top' | null = null): boolean => {
      const view = pageRef.current?.view;
      if (view !== 'journal' && view !== 'entering') return false;
      afterReturn.current = after;
      dispatchPage({ type: 'back', to });
      return true;
    },
    [dispatchPage],
  );
  // D08: Read again lands on the page's top (date row, heading, engraving): the passage,
  // still hidden, is set there before it slides back in, and again once landed.
  const handleReadAgain = useCallback(() => {
    if (pageRef.current?.view !== 'journal' && pageRef.current?.view !== 'entering') {
      scrollToOpening();
      return;
    }
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    leaveJournal('opening', 'readAgain');
  }, [leaveJournal, scrollToOpening, scrollRef]);

  // end-of-book S01: where a chosen book continues, read from the log (change-book's resumeChapter).
  const resumeAt = useCallback((book: string) => resumeChapter(db, book), [db]);
  // end-of-book S02: the question's few ideas, each with its reason, read from the log.
  const quickPicksFor = useCallback((book: string) => quickPicks(db, book), [db]);

  // interface-audit S09/S11: review lives in Memory. Read neither grades nor
  // lists due passages.

  const handleRetryLoad = useCallback(() => {
    startLoad();
  }, [startLoad]);

  // The launch weave keeps playing through its own success dissolve even
  // after status flips to 'ready', so it stays mounted one tick longer than
  // the loading state itself.
  const [showLaunch, setShowLaunch] = useState(true);
  // A ref, so dismissLaunch keeps one identity whatever the host passes.
  const onLaunchedRef = useRef(onLaunched);
  onLaunchedRef.current = onLaunched;
  // The departing swallow (S04), decided as the reading mounts and never waited
  // for: only after a wait already on screen ≥ 1050 ms, in motion, with
  // artwork, while Read is visible and the app is in the foreground.
  const [departure, setDeparture] = useState<{ from: number } | null>(null);
  const handOff = useRef(() => undefined as void);
  handOff.current = () => {
    launching.current = false;
    const plays = handsOff({
      clockMs: flight.clock.value,
      attemptStartMs: attemptStartMs.current,
      reduced: reducedMotion,
      artwork: appearance.artwork,
      active: activeRef.current,
      foreground: AppState.currentState === 'active',
      // The newest attempt is the only one the session can resolve; the line must be drawn for it.
      resolvedAttempt: loadAttempt.current,
      drawnAttempt: flightState.attempt,
    });
    if (plays) setDeparture({ from: flight.progress.value });
  };
  const endDeparture = useCallback(() => setDeparture(null), []);
  useEffect(() => {
    if (!active || reducedMotion || !appearance.artwork) setDeparture(null);
  }, [active, reducedMotion, appearance.artwork]);
  const dismissLaunch = useCallback(() => {
    mark('launchDismissed');
    handOff.current();
    // Release-speed timing: start Metro with EXPO_PUBLIC_DEBUG_STARTUP=1 and
    // read `adb logcat -s ReactNativeJS` (docs/plans/reading-screen-and-motion).
    if (DEBUG_TIMING) console.log('[startup]', JSON.stringify(summary()));
    setShowLaunch(false);
    onLaunchedRef.current?.();
  }, []);
  // S04 (F6): decode today's book's study pack once the reading is on screen and
  // the JS thread is idle, so the first verse tap opens its sheet straight away.
  useEffect(() => {
    if (!active || showLaunch || session.status !== 'ready') return;
    const book = session.book;
    const chapters = session.portionChapters.length > 0 ? session.portionChapters : [session.chapter];
    const key = portionKey;
    const id = requestIdleCallback(() => {
      const t0 = performance.now();
      study.prewarm(book);
      const keys = new Set<string>();
      for (const chapter of chapters) {
        for (const verse of study.ownNoteVerses(book, chapter)) {
          keys.add(verseKey({ book, chapter, verse }));
        }
      }
      setNotedState({ key, keys });
      if (DEBUG_TIMING) console.log('[study] prewarm', book, Math.round(performance.now() - t0), 'ms');
    });
    return () => cancelIdleCallback(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, showLaunch, session.status, session.book, portionKey, study]);
  useEffect(() => {
    if (session.status === 'ready') mark('sessionReady');
    if (session.status === 'error') releaseSplash(); // the error screen replaces the weave
  }, [session.status]);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  // The selected Read tab pressed again: back to the opening.
  const lastTop = useRef(topSignal);
  const scrollToTop = useCallback(() => scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion }), [scrollRef, reducedMotion]);
  useEffect(() => {
    if (lastTop.current === topSignal) return;
    lastTop.current = topSignal;
    // seal-flow S03: from the journal, back to the passage first, then its top.
    if (!leaveJournal('opening', 'top')) scrollToTop();
  }, [topSignal, leaveJournal, scrollToTop]);

  // The translation selector under the title: the same switch as Settings.
  const [translationOpen, setTranslationOpen] = useState(false);
  const closeTranslation = useCallback(() => setTranslationOpen(false), []);
  const provider = services.translation.current();
  const servedSource = session.portionSources[0]?.source ?? (provider ? provider.toUpperCase() : 'WEB');
  const servedProvider =
    servedSource === 'NIV'
      ? 'niv'
      : servedSource === 'NLT'
        ? 'nlt'
        : servedSource === 'ESV'
          ? 'esv'
          : servedSource === 'WEB'
            ? null
            : provider;
  const fallbackNotice =
    provider && servedSource === 'WEB'
      ? `Showing WEB — ${provider.toUpperCase()} unavailable right now`
      : null;
  // Quietly top up the rolling lookahead window once an online licensed read succeeds.
  useEffect(() => {
    if (!active || showLaunch || session.status !== 'ready') return;
    const lookahead = services.lookahead;
    if (!lookahead || !provider || servedSource === 'WEB') return;
    const nextBook = meta.get(db, 'next_book');
    const targets = computeLookaheadTargets(
      { book: session.book, chapter: session.chapter },
      nextBook && nextBook !== '' ? nextBook : null,
      provider,
    );
    if (targets.length === 0) return;
    const controller = new AbortController();
    void lookahead.prefetch({ targets, signal: controller.signal }).catch(() => undefined);
    return () => controller.abort();
  }, [active, showLaunch, session.status, session.book, session.chapter, servedSource, provider, services.lookahead, db]);
  // study-notes S01: the verse sheet competes only on a full page; docked notes leave Read live.
  const studyFullPage = contextVerse !== null && !verseStudy.docked;
  const competingSheetOpen = headnoteOpen || studyFullPage || translationOpen;
  // The journal page or leaving Read closes the verse sheet.
  useEffect(() => {
    if (contextVerse !== null && (!active || pageKey !== 'passage')) dismissContext(null);
  }, [active, pageKey, contextVerse, dismissContext]);
  useEffect(() => {
    if (competingSheetOpen) setPickOfferArmed(false);
  }, [competingSheetOpen]);

  // seal-flow S03 — the paired page slide between the passage and the journal:
  // the shipped 570 ms Slide (page-transitions), one shared phase, nested under
  // the tabs' own (an outer slide makes it land). The journal page mounts with
  // the change that first shows it, so its slide starts two frames later.
  const outerMoving = useContext(SlideMoving);
  const pages = usePageSlide(pageKey, SEAL_PAGES, active, page.view === 'entering', outerMoving, true);
  // Once the pair is at rest (its slide ended, or it landed at once: reduced
  // motion, Read hidden, an outer slide), this visit's page is settled.
  useEffect(() => {
    const check = () => {
      const cur = pageRef.current;
      if (cur && !pages.moving.get()) dispatchPage({ type: 'settled', token: cur.token });
    };
    check();
    return pages.moving.subscribe(check);
  }, [pageKey, pages.moving, dispatchPage]);
  // Tab loss, a sheet over Read, What's new or the background lands the slide and drops the offer.
  useEffect(() => {
    if (!active || competingSheetOpen || overlayOpen) dispatchPage({ type: 'interrupt' });
  }, [active, competingSheetOpen, overlayOpen, dispatchPage]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') return;
      // exec S03: an interruption clears the one-shot offer (and lands the slide).
      setPickOfferArmed(false);
      dispatchPage({ type: 'interrupt' });
    });
    return () => sub.remove();
  }, [dispatchPage]);
  // Hardware Back (EditionRoot): the journal slides back to the sealed passage.
  useEffect(() => {
    if (!backRef) return;
    // While the journal slides back, Back is swallowed: the passage is already on its way.
    const fn = () => {
      if (!active) return false;
      if (pageRef.current?.view === 'returning') return true;
      return leaveJournal('sealed');
    };
    backRef.current = fn;
    return () => {
      if (backRef.current === fn) backRef.current = null;
    };
  }, [backRef, active, leaveJournal]);
  // seal-flow S05: Read is busy from the seal's hold (its scroll lock) until the journal's band
  // has grown: the shell holds the Library's offscreen mount and its priming meanwhile.
  const holdLocked = useRef(false);
  const busyNow = useRef(false);
  busyNow.current = session.sealing || page.attempt !== null || page.view === 'entering' || page.view === 'returning' || page.revealPending;
  useEffect(() => {
    if (!busyRef) return;
    const fn = () => holdLocked.current || busyNow.current || pages.moving.get();
    busyRef.current = fn;
    return () => {
      if (busyRef.current === fn) busyRef.current = null;
    };
  }, [busyRef, pages]);
  // The journal page is kept once shown, for this reading only.
  const journalFor = `${dbId}|${today}|${session.readingId}`;
  const [journalKept, setJournalKept] = useState<string | null>(null);
  useEffect(() => {
    if (pageKey === 'journal') setJournalKept(journalFor);
  }, [pageKey, journalFor]);
  // A: from the seal's begin, so the journal page's native views are made under the
  // frozen row while the seal commits; no canvas until the page is at rest (DismissalZone).
  const journalMounted = !rehearsing && mountsJournal(page, session.sealedToday, journalKept === journalFor);
  useLayoutEffect(() => {
    if (DEBUG_TIMING && journalMounted) console.log('[seal] journal mount', sinceSeal(), 'ms since begin');
  }, [journalMounted]);
  const journalScrollRef = useRef<ScrollView>(null);
  const journalTitleRef = useRef<Text>(null);
  const sealLinkRef = useRef<View>(null);
  const openJournal = useCallback(() => {
    if (!activeRef.current) return;
    journalScrollRef.current?.scrollTo({ y: 0, animated: false });
    dispatchPage({ type: 'open' });
  }, [dispatchPage]);
  // Focus follows the settled page: the journal's title on arrival; back on the
  // passage, the sealed row, or its opening or top once there.
  const lastView = useRef(page.view);
  useEffect(() => {
    const was = lastView.current;
    lastView.current = page.view;
    if (was === page.view) return;
    if (page.view === 'journal') {
      requestAnimationFrame(() => focusOn(journalTitleRef));
      return;
    }
    if (page.view !== 'passage' || was !== 'returning') return;
    const after = afterReturn.current;
    afterReturn.current = null;
    if (after === 'readAgain') scrollRef.current?.scrollTo({ y: 0, animated: false });
    else if (after === 'top') scrollToTop();
    else requestAnimationFrame(() => focusOn(sealLinkRef));
  }, [page.view, scrollToTop, scrollRef]);
  const onReveal = useCallback(
    (mode: 'seal' | 'replay') => {
      const fresh = pageRef.current?.fresh ?? null;
      if (mode === 'seal' && fresh) dispatchPage({ type: 'revealed', seal: fresh });
    },
    [dispatchPage],
  );
  const consumeOffer = useCallback(() => {
    setPickOfferArmed(false);
    dispatchPage({ type: 'offerConsumed' });
  }, [dispatchPage]);

  // deep-bugs S03 (#148): stable callbacks so memoised ArrivalZone/ScriptureZone skip seal-moment renders.
  const handleChapters = useCallback(() => onChapters?.(session.book), [onChapters, session.book]);
  const handleSettings = useCallback(() => openSettingsFromRead(), [openSettingsFromRead]);
  const handleTranslation = useCallback(() => setTranslationOpen(true), []);
  const handleReminder = useCallback(() => openSettingsFromRead('reminder'), [openSettingsFromRead]);
  const handleHeadingLayout = useCallback((bottom: number) => {
    headingBottom.value = bottom;
  }, [headingBottom]);
  const layoutActionsRef = useRef({
    checkFitsOnScreen,
    scheduleRestore,
    applyHold,
    refreshFollow: follow.refresh,
  });
  layoutActionsRef.current = {
    checkFitsOnScreen,
    scheduleRestore,
    applyHold,
    refreshFollow: follow.refresh,
  };
  const handleScriptureLayout = useCallback(
    (y: number, height: number) => {
      scriptureTop.value = y;
      scriptureBottom.value = y + height;
      scriptureBottomRef.current = y + height;
      scriptureTopRef.current = y;
      const actions = layoutActionsRef.current;
      actions.checkFitsOnScreen();
      actions.scheduleRestore();
      actions.applyHold();
      actions.refreshFollow();
    },
    [scriptureTop, scriptureBottom],
  );
  const handleVerseLayout = useCallback((box: VerseBox) => {
    verseBoxes.current.set(verseKey(box), box);
    const actions = layoutActionsRef.current;
    actions.scheduleRestore();
    actions.applyHold();
    actions.refreshFollow();
  }, []);
  const handleCancelSelection = useCallback(() => verseStudy.setRangeAnchor(null), [verseStudy.setRangeAnchor]);
  const handleScrollLock = useCallback((locked: boolean) => {
    holdLocked.current = locked;
    setScrollEnabled(!locked);
  }, []);
  const handleSealLineLayout = useCallback(
    (y: number) => {
      // The line's Y in the stage; the stage's own Y makes it the scroll content's.
      sealLineInStage.current = y;
      sealLineY.value = sealStageY.current + y;
    },
    [sealLineY],
  );

  if (session.status === 'error') {
    return (
      <ErrorState
        message={session.error ?? 'Something went wrong while loading today’s reading.'}
        onRetry={handleRetryLoad}
      />
    );
  }

  if (showLaunch) {
    return (
      <LaunchWeave
        width={windowWidth}
        height={windowHeight}
        done={session.status === 'ready' || session.status === 'choosing'}
        onDismissed={dismissLaunch}
        onRetry={handleRetryLoad}
        flight={flight}
        stage={flightState}
        active={active}
      />
    );
  }

  // end-of-book S01: a finished book waits for its next one. Read's page is the
  // question: no passage, so no reading_start, place, prewarm or seal runs.
  // The choice opens at once; the page changes with no motion of its own.
  if (session.status === 'choosing') {
    return (
      <Page>
        <View style={styles.choosingTop}>
          {/* As ChapterOpening's gear: the same Read path (a new Settings visit) and attention dot. */}
          <IconButton
            accessibilityLabel={settingsAttention ? 'Open settings — needs attention' : 'Open settings'}
            onPress={() => openSettingsFromRead()}
          >
            <LineIcon name="gear" color={palette.ink} />
            {settingsAttention ? <View style={[styles.attentionDot, { backgroundColor: palette.mark }]} /> : null}
          </IconButton>
        </View>
        <NextBook asPage finishedBook={session.book} resumeAt={resumeAt} quickPicksFor={quickPicksFor} />
      </Page>
    );
  }

  const canSeal = hasReachedEnd;
  // seal-flow S03: a page off screen is inert: no touch, no screen reader, no focus
  // (keyboard focus through PaneFocus: Android has no subtree-wide block).
  const pagePane = (id: 'passage' | 'journal') => {
    const shown = pageKey === id;
    return {
      style: [StyleSheet.absoluteFill, { backgroundColor: palette.paper }],
      pointerEvents: shown ? ('auto' as const) : ('none' as const),
      accessibilityElementsHidden: !shown,
      importantForAccessibility: shown ? ('auto' as const) : ('no-hide-descendants' as const),
    };
  };
  // The sealed reading's title, for the journal and Read again: "Psalm 23", never "Psalms 23".
  const sealedLabel = readingTitle(session);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.paper, paddingTop: insets.top, paddingBottom: insets.bottom, paddingRight: insets.right },
      ]}
      onLayout={(e) => {
        layoutHeight.value = e.nativeEvent.layout.height;
        viewportHeightRef.current = e.nativeEvent.layout.height;
        checkFitsOnScreen();
      }}
    >
      {/* seal-flow S03: one retained Read tree, two pages in one clipped viewport under the
          tabs' ribbon: the passage (with the seal) and the reading's journal. Only the page
          the slide shows takes touch, focus and reading events. */}
      <SlideLayer slide={pages} style={styles.pages} ribbon={false}>
        <SlideSection slide={pages} id="passage" shown={pageKey === 'passage'} restStyle={styles.paneAway} {...pagePane('passage')}>
          <PaneFocus.Provider value={hostFocusable && pageKey === 'passage'}>
          <Animated.ScrollView
            focusable={pageKey === 'passage'}
            ref={scrollRef}
            style={styles.scroll}
            onScroll={onScroll}
            scrollEventThrottle={16}
            scrollEnabled={scrollEnabled}
            onContentSizeChange={(_, h) => {
              contentHeight.value = h;
              contentHeightRef.current = h;
              checkEndShown();
              applyHold();
            }}
          >
            <ArrivalZone
              today={today}
              returnLink={returnLink}
              book={session.book}
              chapter={session.chapter}
              verses={sittingVerses}
              sittingIndex={session.sittingIndex}
              sittingsTotal={sittingCount(session.sittings)}
              daysInBook={session.daysInBook}
              translation={servedSource}
              translationName={translationName(servedProvider)}
              fallbackNotice={fallbackNotice}
              onChapters={handleChapters}
              onSettings={handleSettings}
              settingsAttention={settingsAttention}
              onTranslation={handleTranslation}
              onReminder={handleReminder}
              onHeadingLayout={handleHeadingLayout}
            />
            {/* About tapping verses, so it sits right above them. */}
            {sittingVerses.length > 0 && !studyHintSeen && (
              <StudyHint onDismiss={handleDismissStudyHint} />
            )}
            <ScriptureZone
              ref={scriptureRef}
              verses={sittingVerses}
              attribution={session.attribution}
              onLayout={handleScriptureLayout}
              onVerseLayout={handleVerseLayout}
              currentStyle={follow.tintStyle}
              onOpenVerse={openVerse}
              onOpenTerm={openTerm}
              onSelectEndpoint={verseStudy.handleSelectEndpoint}
              onCancelSelection={handleCancelSelection}
              selectionAnchor={rangeAnchor}
              remembered={portionBookmarks}
              // Grouped by chapter above; visibleTermCues only hides them all while selecting.
              terms={visibleTerms}
              noted={noted}
              opening
              textScale={appearance.textScale}
              palette={palette}
              insetLeft={12}
            />
            <View
              style={styles.sealStage}
              onLayout={(e) => {
                sealStageY.current = e.nativeEvent.layout.y;
                if (sealLineInStage.current !== null) sealLineY.value = sealStageY.current + sealLineInStage.current;
              }}
            >
              <SealZone
                sealed={sealShown}
                sealedJustNow={sealedHere?.day !== today ? null : sealedHere.held ? 'held' : 'tapped'}
                reducedMotion={reducedMotion}
                onSeal={rehearsing ? useSealRehearsal.getState().finish : handleSeal}
                onHoldCancel={rehearsing ? () => undefined : handleHoldCancel}
                onScrollLock={handleScrollLock}
                busy={session.sealing}
                error={sealError}
                canSeal={rehearsing || canSeal}
                dayLabel={session.daysInBook}
                identity={sealIdentity}
                // Any sheet over Read (translation, verse, headnote, Aa/light, What's new) drops a pending second tap.
                visible={passageLive && !competingSheetOpen && !appearance.pickerOpen && !overlayOpen}
                // seal-flow S03: the seal's moment held while its journal slides in (C01); then one ruled link to it (D07).
                frozen={sealRowFrozen(page)}
                onOpenJournal={rehearsing ? undefined : openJournal}
                linkRef={sealLinkRef}
                onLineLayout={handleSealLineLayout}
              />
              {/* Dev rehearsal: the journal's cloth with today's row stitched in, so the
                  seal can be watched without sealing. Nothing is logged or saved. */}
              {rehearsing && rehearsal === 'sealed' && !session.sealedToday && (
                <View style={styles.rehearsalCloth}>
                  <BookCloth book={session.book} chapter={session.chapter} animate />
                </View>
              )}
            </View>
            {/* study-notes S01: room for the docked verse sheet, so the end can rise above it. */}
            {spacer > 0 ? <View style={{ height: spacer }} importantForAccessibility="no" accessibilityElementsHidden /> : null}
          </Animated.ScrollView>
          <RunningTitle
            scrollY={scrollY}
            headingBottom={headingBottom}
            top={0}
            label={
              session.portionChapters.length > 1
                ? `${runningTitle(session.book)} ${session.portionChapters[0]}–${session.portionChapters[session.portionChapters.length - 1]}`
                : `${runningTitle(session.book)} ${session.chapter}`
            }
            palette={palette}
            onOptions={appearance.openPicker}
          />
          </PaneFocus.Provider>
        </SlideSection>
        <SlideSection slide={pages} id="journal" shown={pageKey === 'journal'} restStyle={styles.paneAway} {...pagePane('journal')}>
          <PaneFocus.Provider value={hostFocusable && pageKey === 'journal'}>
          {journalMounted ? (
            <ScrollView ref={journalScrollRef} focusable={pageKey === 'journal'} style={styles.scroll} contentContainerStyle={styles.journalContent}>
              <DismissalZone
                book={session.book}
                chapter={session.chapter}
                sealed={session.sealedToday}
                onBack={() => leaveJournal('sealed')}
                titleRef={journalTitleRef}
                visible={journalVisible(page, active)}
                prior={page.prior ?? prior}
                preloadImageKey={page.attempt?.prior?.imageKey ?? null}
                day={today}
                readingLabel={sealedLabel}
                animateCloth={holdsPriorBands(page)}
                onReplayComplete={onReveal}
                onReplayCancel={onReveal}
                onMemory={onMemory}
                onTapestries={onTapestries}
                justFinishedBook={session.justFinishedBook}
                needsNextBookPick={session.nextBookNeeded}
                resumeAt={resumeAt}
                quickPicksFor={quickPicksFor}
                canWriteHeadnote={headnoteSeal !== null}
                headnote={headnote}
                onWriteHeadnote={handleWriteHeadnote}
                finishedContents={finishedContents}
                journal={journal}
                onRetryJournal={retryJournal}
                pickState={pickState}
                pickGeneration={pickGeneration}
                // seal-flow S04: armed only for this fresh seal, unconsumed; DismissalZone's offerDecision
                // waits for the settled journal and spends it on exit, a competing sheet or a stale generation.
                pickOfferArmed={pickOfferArmed && page.offerPending && !rehearsing}
                onPickOfferConsumed={consumeOffer}
                pageView={page.view}
                offerActive={active}
                offerCompeting={competingSheetOpen || overlayOpen}
                dueCount={dueCount}
                onSavePick={handleSavePick}
                activeTranslation={provider}
                onReadAgain={handleReadAgain}
                onContents={onChapters ? () => onChapters(session.justFinishedBook ?? session.book) : undefined}
                pendingReading={session.pendingReading ? `${chapterBookName(session.pendingReading.book)} ${session.pendingReading.chapter}` : null}
              />
            </ScrollView>
          ) : null}
          </PaneFocus.Provider>
        </SlideSection>
      </SlideLayer>
      {/* S04: the departing swallow, inert over the live reading for one Slide. */}
      {departure ? (
        <SwallowDeparture values={flight} from={departure.from} width={windowWidth} height={windowHeight} onDone={endDeparture} />
      ) : null}
      <HeadnoteSheet
        visible={writing !== null}
        recordKey={writing ? draftKey(writing) : ''}
        noun={writing?.kind === 'note' ? 'note' : 'headnote'}
        text={text}
        guard={draftGuard}
        onSave={handleSaveDraft}
        onClose={() => setWriting(null)}
        {...writingProps(writing, headnote, db)}
        onDelete={
          writing?.kind === 'headnote' ? (headnote ? handleDeleteDraftRecord : undefined) : writing?.id != null ? handleDeleteDraftRecord : undefined
        }
      />
      <VerseContextSheet
        // study-notes S03: the notes step aside while Reading options is up, and return after.
        verse={appearance.pickerOpen ? null : contextVerse}
        study={study}
        resources={verseStudy.resources}
        studyNotes={verseStudy.notes}
        bookResources={verseStudy.bookResources}
        related={verseStudy.related}
        initialArticleId={verseStudy.activeArticleId}
        articleFor={(id) => study.article(id)}
        preview={verseStudy.rangePreview ? { start: verseStudy.rangePreview.start, end: verseStudy.rangePreview.end } : null}
        nextNote={verseStudy.nextNote}
        onOpenVerse={openVerse}
        low={follow.low}
        onRaise={follow.raise}
        onStep={stepVerse}
        atFirst={stepAt === 0}
        atLast={stepAt === sittingVerses.length - 1}
        moved={movedRef.current}
        bookmarked={verseStudy.contextBookmarked}
        inMemory={verseStudy.contextInMemory}
        notes={verseStudy.contextNotes}
        status={verseStudy.verseStatus}
        onClose={() => dismissContext(contextVerse)}
        onSelectPassage={verseStudy.handleSelectPassage}
        onAddToMemory={verseStudy.handleAddToMemory}
        onToggleBookmark={verseStudy.handleToggleBookmark}
        onWriteNote={handleWriteNote}
        onHeight={setStudyHeight}
        onDocked={handleStudyDocked}
      />
      {/* Last: nothing that opens a modal may follow a sheet (ui-contracts). */}
      <Sheet visible={translationOpen} onRequestClose={closeTranslation}>
        <Page header={<PageHeader title="Translation" onBack={closeTranslation} backLabel="Close" />}>
          <TranslationSection
            translation={services.translation}
            lookahead={services.lookahead}
            db={services.db}
            onChanged={() => {
              closeTranslation();
              onTranslationChanged?.();
            }}
          />
        </Page>
      </Sheet>
    </View>
  );
});

/** study-notes Follow line: a tapped verse is scrolled to this far below the viewport's top (dp). */
const STUDY_VERSE_TOP = 54;
/** study-notes S03: the place is held until the boxes have been this quiet (ms) after a size or artwork change. */
const PLACE_HOLD_QUIET_MS = 300;
/** Safety ceiling (ms) waiting for the first native layout batch after a size or artwork change. */
const PLACE_HOLD_MAX_MS = 1500;
/** RunningTitle's vertical height: paddingVertical (space[2] * 2) + lineHeight (24) in ArrivalZone. */
const RUNNING_TITLE_OFFSET = tokens.space[2] * 2 + 24;

// Timing logs for device checks: on in dev, or in a release-speed bundle served
// with EXPO_PUBLIC_DEBUG_STARTUP=1 (docs/plans/reading-screen-and-motion).
const DEBUG_TIMING = __DEV__ || process.env.EXPO_PUBLIC_DEBUG_STARTUP === '1';

// Symmetric reading gutters across the zones (edition-fidelity F7).
const styles = StyleSheet.create({
  container: { flex: 1 },
  pages: { flex: 1 },
  scroll: { flex: 1 },
  choosingTop: { flexDirection: 'row', justifyContent: 'flex-end' },
  attentionDot: { position: 'absolute', top: 8, right: 8, width: 9, height: 9, borderRadius: 5 },
  // The seal row closes the passage page (seal-flow S03).
  sealStage: { alignSelf: 'stretch', paddingBottom: 40 },
  journalContent: { flexGrow: 1 },
  // seal-flow S03 recheck: the page not shown, at rest, is out of view by a plain style
  // (still mounted and laid out: its scroll, state and native views are kept), so a
  // recommit of the pane's base style while a frame is stalled can never show it.
  paneAway: { opacity: 0 },
  rehearsalCloth: { paddingHorizontal: tokens.reading.gutter, paddingVertical: tokens.space[4] },
});

/**
 * The writing sheet's words and passage for its record (interface-audit S12):
 * the day's headnote about its sealed passage, or a note about its verses.
 */
function writingProps(writing: DraftTarget | null, headnote: Headnote | null, db: Services['db']) {
  if (!writing) {
    return { heading: '', passageLabel: '', initialText: '', narrowable: null, narrowedAtOpen: false };
  }
  if (writing.kind === 'note') {
    const { ref } = writing;
    const saved = writing.id !== null ? getPassageNote(db, writing.id) : null;
    const range = ref.verseStart === ref.verseEnd ? `${ref.verseStart}` : `${ref.verseStart}–${ref.verseEnd}`;
    return {
      heading: verseReference(ref.book, ref.chapter, ref.verseStart, ref.verseEnd),
      passageLabel: `About: ${ref.chapter}:${range}`,
      initialText: saved?.text ?? '',
      narrowable: { book: ref.book, chapter: ref.chapter, start: ref.verseStart, end: ref.verseEnd },
      narrowedAtOpen: false,
    };
  }
  const seal = writing.seal;
  const start = headnote?.verseStart ?? seal.verseFirst ?? 1;
  return {
    heading: `${chapterBookName(seal.book)} ${seal.chapter}`,
    passageLabel: `About: ${headnoteRange(
      headnote ?? { chapter: seal.chapter, chapterEnd: writing.chapterEnd ?? null, verseStart: seal.verseFirst, verseEnd: seal.verseLast },
    )}`,
    initialText: headnote?.text ?? '',
    narrowable: { book: seal.book, chapter: seal.chapter, start, end: headnote?.verseEnd ?? seal.verseLast ?? start },
    narrowedAtOpen:
      !!headnote && (headnote.chapter !== seal.chapter || headnote.verseStart !== seal.verseFirst || headnote.verseEnd !== seal.verseLast),
  };
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isLoaded as fontLoaded } from 'expo-font';
import { AppState, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedRef, runOnJS, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import type { Cue } from '../cue';
import { useCue } from '../cue/useCue';
import { dayCountVisible, sittingCountVisible } from '../lab/arrivalVisibility';
import { getPendingReport, markApplied, type PendingReport } from '../lab/analysis/report';
import { phaseMetrics, type PhaseMetric } from '../lab/analysis/reversal';
import { getPendingLadderResponse, markLadderResponded, type PendingLapseResponse } from '../lab/lapse';
import { gradeProbe, resolveTodaysProbe, type DailyProbe, type ProbeGrade } from '../lab/probe';
import { getProfile } from '../lab/profile';
import { eyeballDates, isSrbaiDue, saveSrbai, type SrbaiAnswers } from '../lab/srbai';
import { buildYearReview, isYearReviewDue, type YearReviewReport } from '../lab/analysis/yearReview';
import { contentsFor, getHeadnote, headnoteRange, latestSeal, removeHeadnote, type Headnote } from '../headnote';
import {
  bookmarkFor,
  getPassageNote,
  notesForChapter,
  removeBookmark,
  removePassageNote,
  restoreBookmark,
  saveBookmark,
  draftKey,
  saveDraft,
  type DraftTarget,
  type EntryRef,
} from '../library/entries';
import { computeStreak, meta } from '../log/log';
import type { Services } from '../services';
import { afterCommit, useHeadnoteEpoch } from '../state/headnoteEpoch';
import { summarisePromotions } from '../memory/memory';
import { useMemoryEpoch } from '../state/memoryEpoch';
import { useSealRehearsal } from '../state/sealRehearsal';
import { makeReading, previewReadingChange, readingLoggable, useSession } from '../state/session';
import type { Passage } from '../log/types';
import { bundledChapterCount } from '../text';
import { bookName, chapterBookName, verseReference } from '../text/canon';
import type { Verse } from '../text/provider';
import { TranslationSection, translationName } from '../knot/TranslationSection';
import { ArrivalZone, RunningTitle, runningTitle } from './ArrivalZone';
import { LapseZone } from './LapseZone';
import { BeforeYouRead } from './BeforeYouRead';
import { ProbeZone } from './ProbeZone';
import { ScriptureZone, type ChapterTermCue, type ScriptureZoneHandle } from './ScriptureZone';
import { StudyHint } from './StudyHint';
import { SealZone } from './SealZone';
import { SrbaiZone } from './SrbaiZone';
import { WeaveZone } from './WeaveZone';
import { YearReviewZone } from './YearReviewZone';
import { DismissalZone } from './DismissalZone';
import { HeadnoteSheet, type DraftGuard, type NarrowedRange } from './HeadnoteSheet';
import { ThreadRail } from './ThreadRail';
import { deriveBolt, finishedBookWindow, type Bolt } from './bolt';
import { isDismissalReady } from './dismissalReadiness';
import { scriptureFitsOnScreen } from './readingProgress';
import {
  PLACE_KEY,
  anchorAt,
  canPersistPlace,
  parsePlace,
  placeFor,
  restoreAnchor,
  restoreOffset,
  sameVerse,
  serializePlace,
  verseKey,
  type VerseBox,
  type VerseId,
} from './readingPlace';
import { releaseSplash } from '../startup/splash';
import { mark, summary } from '../startup/timing';
import { ErrorState } from '../ui/FeedbackState';
import { LaunchWeave } from '../ui/LaunchWeave';
import { useAppearance } from '../ui/Appearance';
import { useMotion } from '../ui/motion';
import { Page, PageHeader } from '../ui/Page';
import { RAIL_WIDTH } from '../ui/rail';
import { Sheet } from '../ui/Sheet';
import { tokens } from '../ui/tokens';
import { sourceLine } from '../study/labels';
import { VerseContextSheet, type VerseNote } from '../study/VerseContextSheet';
import { visibleTermCues } from '../study/selection';

interface FlowProps {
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
  /** The route reducer's hold on an unsaved headnote or note draft (interface-audit S12). */
  draftGuard?: DraftGuard;
}

// §04 — one flow, no navigation: Arrival → Recall (if due) →
// Scripture → Seal → Weave → Dismissal, one continuous scroll. Weave
// is also reachable any time via the knot (W5), independent of
// today's seal.
export function Flow({ services, active, day, topSignal = 0, onChapters, onTranslationChanged, draftGuard }: FlowProps) {
  mark('flowRender');
  const { db, log, text, study, memory, notifier, partner } = services;
  const session = useSession();
  // The OS setting and the reader's own choice, together (interface-audit S11).
  const { reduced: reducedMotion } = useMotion();
  const appearance = useAppearance();
  const { palette } = appearance;
  const insets = useSafeAreaInsets();
  const [railHeight, setRailHeight] = useState(0);

  const scrollY = useSharedValue(0);
  const contentHeight = useSharedValue(1);
  const layoutHeight = useSharedValue(1);
  const scriptureTop = useSharedValue(0);
  const scriptureBottom = useSharedValue(0);
  const sealLineY = useSharedValue(-1);
  const headingBottom = useSharedValue(0);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const readingStartFired = useSharedValue(false);
  const scrollEndFired = useSharedValue(false);
  // True while a restore moves the page: that scroll is the app's, never reading.
  const restoring = useSharedValue(false);
  // Read's visibility, for the JS thread (activeRef) and the scroll worklet (onScreen).
  const activeRef = useRef(active);
  activeRef.current = active;
  const onScreen = useSharedValue(active);
  useEffect(() => {
    onScreen.value = active;
  }, [active, onScreen]);

  const [bolt, setBolt] = useState<Bolt>({ book: '', sealed: [] });
  // Plain mirrors of the measured heights (see checkFitsOnScreen below).
  const viewportHeightRef = useRef(0);
  const scriptureBottomRef = useRef(0);

  // The day this screen shows. It follows the host's logical day, except that
  // an open headnote draft holds the old day until it closes (see below).
  const [today, setToday] = useState(day);
  const readingStartLogged = useRef(false);
  const scrollEndLogged = useRef(false);

  useEffect(() => {
    void session.load(db, log, text, today);
  }, [db, log, text, today]);

  // The journal's cloth (S14): on a finishing day, the finished book through
  // its final row; otherwise the current book. Never the next book's empty cloth.
  // Read live from the store: a seal that just committed has not re-rendered yet.
  const refreshBolt = useCallback(() => {
    const s = useSession.getState();
    const sealedWindow = s.sealedToday && s.day === today ? { book: s.book, start: s.startedOn, end: today } : undefined;
    setBolt(deriveBolt(db, log, today, finishedBookWindow(db, today) ?? sealedWindow));
  }, [db, log, today]);

  useEffect(() => {
    if (session.sealedToday) refreshBolt();
  }, [session.sealedToday, refreshBolt]);

  // §15 — reports surface once, after a seal, never before or during
  // reading.
  const [pendingReport, setPendingReport] = useState<PendingReport | null>(null);
  const [reportPhases, setReportPhases] = useState<PhaseMetric[]>([]);
  useEffect(() => {
    if (!session.sealedToday) return;
    const report = getPendingReport(db);
    setPendingReport(report);
    setReportPhases(report ? phaseMetrics(db, report.expId) : []);
  }, [session.sealedToday, db]);

  // §09/§19 — SRBAI + the monthly eyeball, once a month, after a seal.
  const [srbaiDue, setSrbaiDue] = useState(false);
  useEffect(() => {
    if (session.sealedToday) setSrbaiDue(isSrbaiDue(db, today));
  }, [session.sealedToday, db, today]);

  const handleSaveSrbai = useCallback(
    (answers: SrbaiAnswers) => {
      saveSrbai(db, today, answers);
      setSrbaiDue(false); // §04 zone 5 — resolved, so the dismissal gate can clear
    },
    [db, today],
  );

  // §12 R6 "the year" — due exactly once, day 365+.
  const [yearReview, setYearReview] = useState<YearReviewReport | null>(null);
  useEffect(() => {
    if (!session.sealedToday) return;
    const trialStart = meta.get(db, 'trial_start');
    if (!trialStart) return;
    if (isYearReviewDue(db, today, trialStart, meta.get(db, 'year_review_shown') === '1')) {
      setYearReview(buildYearReview(db, today, trialStart));
    }
  }, [session.sealedToday, db, today]);

  const handleDismissYearReview = useCallback(() => {
    meta.set(db, 'year_review_shown', '1');
    setYearReview(null);
  }, [db]);

  const handleApplyReport = useCallback(
    (expId: string) => {
      markApplied(db, expId, true);
      setPendingReport(null);
    },
    [db],
  );
  const handleKeepReport = useCallback(
    (expId: string) => {
      markApplied(db, expId, false);
      setPendingReport(null);
    },
    [db],
  );

  // §11/§12 — the lapse ladder's user-facing tiers. Ungated by
  // sealedToday, unlike a report: this exists precisely because today
  // may not get sealed.
  const [pendingLapse, setPendingLapse] = useState<PendingLapseResponse | null>(null);
  const [partnerName, setPartnerName] = useState<string | null>(null);
  // One source of truth for the cue: the arrival screen and the knot both
  // edit it, so both read it from the service rather than keeping a copy (#32).
  const cueState = useCue(services.cue);

  useEffect(() => {
    if (session.status !== 'ready') return;
    setPendingLapse(getPendingLadderResponse(db, today));
  }, [session.status, db, today]);

  useEffect(() => {
    void partner.get().then((p) => setPartnerName(p?.name ?? null));
  }, [partner]);

  const handleSaveCue = useCallback(
    (c: Cue) => {
      // A reader with no cue yet (S16 saves none at first run) is setting one, not changing it.
      services.cue.set(c, services.cue.current() ? {} : { firstSet: true });
    },
    [services.cue],
  );

  // The lapse ladder's "exit book" goes through the same validated command as
  // "Make this my reading" (S14): before any reading it switches today, as it
  // always did; once today has started it waits for the next day, and says so.
  const [exitNotice, setExitNotice] = useState<string | null>(null);
  useEffect(() => setExitNotice(null), [today]);
  const handleExitBook = useCallback(
    (bookId: string) => {
      const target = { book: bookId, chapter: 1 };
      const preview = previewReadingChange(target);
      if (!preview.ok) {
        setExitNotice(preview.message);
        return;
      }
      void makeReading(target, preview.token)
        .then((result) => {
          if (!result.ok) {
            setExitNotice(result.message);
            return;
          }
          const more = preview.effects.slice(1).join(' ');
          setExitNotice(result.when === 'next' ? preview.effects.join(' ') : more || null);
          refreshBolt();
        })
        .catch(() => setExitNotice('Couldn’t change the book. Nothing was changed.'));
    },
    [refreshBolt],
  );

  const handlePause = useCallback(() => {
    meta.set(db, 'paused', '1');
  }, [db]);

  const handleKeepNudging = useCallback(() => {
    // No state change — nudging continues exactly as it was.
  }, []);

  const handleHandoff = useCallback(() => {
    void partner.openConversation();
  }, [partner]);

  const handleDismissLapse = useCallback(() => {
    markLadderResponded(db, today);
    setPendingLapse(null);
  }, [db, today]);

  // Once per logical day: a translation switch reloads the session but never
  // re-plans notifications (interface-audit S10).
  const syncedFor = useRef<string | null>(null);
  useEffect(() => {
    if (session.status !== 'ready' || syncedFor.current === today) return;
    syncedFor.current = today;
    // Known simplification: runs once per app open against whatever
    // cue is active then. Editing the cue mid-session (via the knot)
    // doesn't retroactively reschedule notifications already planned
    // for future dates — they catch up on the next open.
    const currentCue = services.cue.current();
    if (currentCue) void notifier.syncWindow(currentCue, today);
  }, [session.status, notifier, services.cue, today]);

  // §14 E4, applied — the completion floor. 'one_verse' only requires
  // reading to have started; the default 'full_chapter' requires
  // having scrolled to the bottom. Mirrors the worklet-side
  // readingStartFired/scrollEndFired shared values into plain React
  // state so SealZone (a JS-thread component) can read them.
  const [hasStartedReading, setHasStartedReading] = useState(false);
  const [hasReachedEnd, setHasReachedEnd] = useState(false);

  const logReadingStart = useCallback(() => {
    if (!activeRef.current) return;
    // A sealed day's reading stays on screen without being read into the log again (S14).
    if (!readingLoggable(useSession.getState(), today)) return;
    if (readingStartLogged.current) return;
    readingStartLogged.current = true;
    setHasStartedReading(true);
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

  // interface-audit S11 — the line the reader left (src/flow/readingPlace.ts).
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
    (y?: number) => {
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
    const y = anchor ? restoreOffset(anchor, boxes, viewportHeightRef.current) : null;
    if (y === null) return;
    restoring.value = true;
    scrollRef.current?.scrollTo({ y, animated: false });
    if (restoreTimer.current) clearTimeout(restoreTimer.current);
    restoreTimer.current = setTimeout(() => {
      restoring.value = false;
    }, 500);
  }, [session.status, session.book, session.sittingIndex, placeKey, contentBoxes, sittingVerses, today, db, restoring, scrollRef]);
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

  // Tab exit and background keep the place too.
  const savePlaceRef = useRef(savePlace);
  savePlaceRef.current = savePlace;
  useEffect(() => {
    if (!active) savePlace();
    // Only the change of tab: savePlace itself changes with every reading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') savePlaceRef.current();
    });
    return () => sub.remove();
  }, []);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
      if (!onScreen.value) return;
      if (restoring.value) return;

      const viewportMid = event.contentOffset.y + layoutHeight.value / 2;
      if (!readingStartFired.value && viewportMid > scriptureTop.value) {
        readingStartFired.value = true;
        runOnJS(logReadingStart)();
      }

      const reachedBottom =
        scriptureBottom.value > 0 && event.contentOffset.y + layoutHeight.value >= scriptureBottom.value;
      if (!scrollEndFired.value && reachedBottom) {
        scrollEndFired.value = true;
        const scrollable = Math.max(1, contentHeight.value - layoutHeight.value);
        runOnJS(logScrollEnd)(Math.min(1, event.contentOffset.y / scrollable));
      }
    },
    onBeginDrag: () => {
      restoring.value = false; // the reader's own hand from here on
    },
    // The place is kept at rest only: never per frame.
    onEndDrag: (event) => {
      runOnJS(savePlace)(event.contentOffset.y);
    },
    onMomentumEnd: (event) => {
      runOnJS(savePlace)(event.contentOffset.y);
    },
  });

  // A sitting short enough to fit on screen never scrolls, so the scroll
  // handler above would never mark it started or finished and the seal would
  // stay locked. Judge it from layout instead (src/flow/readingProgress.ts).
  // Plain mirrors of the two heights: a shared value read on the JS thread
  // right after a JS-thread write can still return its previous value.
  const checkFitsOnScreen = useCallback(() => {
    if (!activeRef.current) return;
    if (session.sealedToday || (session.sittings[session.sittingIndex]?.length ?? 0) === 0) return;
    if (!scriptureFitsOnScreen(scriptureBottomRef.current, viewportHeightRef.current)) return;
    if (!readingStartFired.value) {
      readingStartFired.value = true;
      logReadingStart();
    }
    if (!scrollEndFired.value) {
      scrollEndFired.value = true;
      logScrollEnd(1);
    }
  }, [session.sealedToday, session.sittings, session.sittingIndex, readingStartFired, scrollEndFired, logReadingStart, logScrollEnd]);
  // Layout that happened offscreen is judged when Read shows again.
  useEffect(() => {
    if (active) checkFitsOnScreen();
  }, [active, checkFitsOnScreen]);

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
    setHasStartedReading(false);
    setHasReachedEnd(false);
  }, [guardsKey, readingStartFired, scrollEndFired]);

  // S08: today's row weaves in only after a seal made just now, never for a
  // day that loaded already sealed. Keyed by date so midnight clears it.
  const [justSealedOn, setJustSealedOn] = useState<string | null>(null);
  // interface-audit S14: why the last seal failed, shown under the line until the next try.
  const [sealError, setSealError] = useState<string | null>(null);
  useEffect(() => setSealError(null), [today]);
  const handleSeal = useCallback(async (): Promise<boolean> => {
    if (!activeRef.current) return false;
    setSealError(null);
    const result = await session.seal(db, log, text, today, { readingId: session.readingId });
    if (!result.ok) {
      // Already sealed (another route got there first) is shown as sealed, not as a failure.
      if (result.reason === 'already-sealed') return true;
      setSealError(result.message);
      return false;
    }
    // Committed. Only now does the new row weave in and the phone go quiet
    // for the day (§08). The sealed reading stays on screen until the next
    // logical day, so the once-per-reading guards are not re-armed here.
    setJustSealedOn(today);
    void notifier.cancelToday(today);
    refreshBolt();
    return true;
  }, [session, db, log, text, today, refreshBolt, notifier]);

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
  const scriptureRef=useRef<ScriptureZoneHandle>(null);

  const [candidates, setCandidates] = useState<Passage[]>([]);
  const [chapterCandidates, setChapterCandidates] = useState<Passage[]>([]);
  // Chapter-qualified throughout: a merged portion repeats verse numbers.
  const [contextVerse, setContextVerse] = useState<VerseId | null>(null);
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);
  const [rangeAnchor, setRangeAnchor] = useState<VerseId | null>(null);
  const [rangePreview, setRangePreview] = useState<{ chapter: number; start: number; end: number } | null>(null);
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
  const contextTarget = contextVerse;
  const contextResources = useMemo(
    () => {
      if (!contextTarget) return [];
      const t0 = performance.now();
      const found = study.resourcesForVerse(contextTarget);
      if (DEBUG_TIMING) console.log('[study] verse lookup', Math.round(performance.now() - t0), 'ms');
      return found;
    },
    [contextTarget?.book, contextTarget?.chapter, contextTarget?.verse, study],
  );
  const contextBookResources = useMemo(
    () => contextTarget ? study.bookResources(session.book) : [],
    [contextTarget?.book, session.book, study],
  );
  const relatedArticles = useMemo(() => {
    if (contextVerse === null) return [];
    return study
      .termsForVerses(sittingVerses.filter((verse) => sameVerse(verse, contextVerse)), 4)
      .map((cue) => study.article(cue.articleId))
      .filter((article): article is NonNullable<typeof article> => article !== null);
  }, [contextVerse, sittingVerses, study]);

  // docs/plans/recall-settings — library changes (adds, deletes, learning a
  // mark) bump this so the reading screen re-reads; see memoryEpoch.ts.
  const memoryEpoch = useMemoryEpoch((st) => st.epoch);
  const bumpMemory = useMemoryEpoch((st) => st.bump);

  // The book-end offer: the marks as they stood when the book finished.
  // Learning one keeps it in the list (shown "Learning ✓"); deleting one in
  // the library removes it.
  useEffect(() => {
    setCandidates(session.justFinishedBook ? memory.candidates(session.justFinishedBook) : []);
  }, [session.justFinishedBook, memory]);
  useEffect(() => {
    setCandidates((prev) => {
      if (prev.length === 0) return prev;
      const alive = new Set([...memory.learned(), ...memory.marked()].map((p) => p.id));
      const next = prev.filter((p) => alive.has(p.id));
      return next.length === prev.length ? prev : next;
    });
  }, [memoryEpoch, memory]);
  const learnedIds = useMemo(
    () => new Set(memory.learned().map((p) => p.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memory, memoryEpoch, candidates],
  );

  // §04 zone 5 / §21 — the book-end promotion choice, keyed to the finishing
  // day and book so an old resolution can't silently satisfy a new one. It
  // stays open across a relaunch that day (S14) until the reader taps Done,
  // which is the only thing that records it.
  const promotionKey = session.justFinishedBook ? `${today}:${session.justFinishedBook}` : null;
  const [promotionResolved, setPromotionResolved] = useState(false);
  const [promotionMessage, setPromotionMessage] = useState<string | null>(null);
  useEffect(() => {
    setPromotionResolved(promotionKey !== null && meta.get(db, 'book_end_offer_done') === promotionKey);
    setPromotionMessage(null);
  }, [promotionKey, db]);
  // docs/plans/recall-settings — the book end is an offer: learn none, one or
  // several, then Done.
  const handleFinishPromotion = useCallback(() => {
    if (promotionKey) meta.set(db, 'book_end_offer_done', promotionKey);
    setPromotionResolved(true);
  }, [db, promotionKey]);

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
  const refreshChapterCandidates = useCallback(() => {
    const chapters = session.portionChapters.length > 0 ? session.portionChapters : [session.chapter];
    setChapterCandidates(chapters.flatMap((ch) => memory.candidatesForChapter(session.book, ch)));
    // memoryEpoch: a mark learned or deleted in the library refreshes the highlights.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memory, session.book, session.chapter, portionChapterKey, memoryEpoch]);

  useEffect(() => {
    refreshChapterCandidates();
  }, [refreshChapterCandidates]);
  // A new chapter or portion closes the study sheet. A Memory change does not:
  // the sheet's own actions bump the epoch and stay on the same verse.
  useEffect(() => {
    setContextVerse(null);
    setActiveArticleId(null);
    setRangeAnchor(null);
    setRangePreview(null);
    setVerseStatus(null);
  }, [session.book, portionChapterKey]);

  const handleOpenVerse = useCallback((id: VerseId) => {
    setActiveArticleId(null);
    setContextVerse(id);
  }, []);
  const handleOpenTerm = useCallback((articleId: string, id: VerseId) => {
    setActiveArticleId(articleId);
    setContextVerse(id);
  }, []);
  // Closing returns focus to the verse that opened the sheet. The reading
  // anchor is never moved: the page stays where the reader left it.
  const dismissContext = useCallback((returnVerse: VerseId | null, preserveRange = false) => {
    setContextVerse(null);
    setActiveArticleId(null);
    setRangePreview(null);
    setVerseStatus(null);
    if(!preserveRange)setRangeAnchor(null);
    if(returnVerse!==null)setTimeout(()=>scriptureRef.current?.focusVerse(returnVerse),100);
  },[]);
  // interface-audit S12: every action takes the verse, or the selected range,
  // in its own chapter. A range never spans two chapters of a merged portion.
  const [verseStatus, setVerseStatus] = useState<{ text: string; undo?: () => void } | null>(null);
  const [entriesEpoch, setEntriesEpoch] = useState(0);
  const contextRef = useMemo<EntryRef | null>(() => {
    if (contextVerse === null) return null;
    if (rangePreview && rangePreview.chapter === contextVerse.chapter) {
      return { book: contextVerse.book, chapter: rangePreview.chapter, verseStart: rangePreview.start, verseEnd: rangePreview.end };
    }
    return { book: contextVerse.book, chapter: contextVerse.chapter, verseStart: contextVerse.verse, verseEnd: contextVerse.verse };
  }, [contextVerse, rangePreview]);
  // edition-fidelity F4: the sheet quotes the verse, or the selected range, with its source line.
  const contextText = useMemo(() => {
    if (!contextRef) return null;
    const words = sittingVerses
      .filter((v) => v.chapter === contextRef.chapter && v.verse >= contextRef.verseStart && v.verse <= contextRef.verseEnd)
      .map((v) => v.text.trim());
    return words.length ? words.join(' ') : null;
  }, [contextRef, sittingVerses]);
  const contextSource = contextVerse
    ? sourceLine(session.portionSources[session.portionChapters.indexOf(contextVerse.chapter)]?.source)
    : null;
  const contextBookmarked = useMemo(
    () => (contextRef ? bookmarkFor(db, contextRef) !== null : false),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, contextRef, entriesEpoch, headnoteEpoch],
  );
  const contextNotes = useMemo<VerseNote[]>(() => {
    if (!contextRef) return [];
    return notesForChapter(db, contextRef.book, contextRef.chapter)
      .filter((n) => n.verseStart <= contextRef.verseEnd && n.verseEnd >= contextRef.verseStart)
      .map((n) => ({
        id: n.id,
        range: `${n.chapter}:${n.verseStart === n.verseEnd ? n.verseStart : `${n.verseStart}–${n.verseEnd}`}`,
        text: n.text,
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, contextRef, entriesEpoch, headnoteEpoch]);
  const contextInMemory = useMemo(
    () =>
      contextRef !== null &&
      memory.learned().some(
        (p) => p.book === contextRef.book && p.chapter === contextRef.chapter && p.verse_start === contextRef.verseStart && p.verse_end === contextRef.verseEnd,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memory, contextRef, memoryEpoch],
  );
  // Later: a genuine reading mark, made by a tap while reading (E4). Its
  // Remove row in the sheet is the undo.
  const handleLater = useCallback(() => {
    if (!contextRef) return;
    memory.markCandidate(contextRef);
    refreshChapterCandidates();
    bumpMemory();
    setVerseStatus({ text: 'Saved for later.' });
  }, [contextRef, memory, refreshChapterCandidates, bumpMemory]);
  // Add to Memory, after the sheet's own preview. A range already marked is
  // learned in place, so its E4 mark is never repeated.
  const handleAddToMemory = useCallback(() => {
    if (!contextRef) return;
    const result = memory.add(contextRef, today);
    if (result.ok) {
      refreshChapterCandidates();
      bumpMemory();
    }
    setVerseStatus({
      text: result.ok ? 'Added to Memory.' : result.reason === 'duplicate' ? 'Already in Memory.' : 'Not added. Try again.',
    });
  }, [contextRef, memory, today, refreshChapterCandidates, bumpMemory]);
  const handleToggleBookmark = useCallback(() => {
    if (!contextRef) return;
    const existing = bookmarkFor(db, contextRef);
    if (existing) {
      const removed = removeBookmark(db, existing.id);
      afterCommit({ ok: removed !== null });
      setEntriesEpoch((n) => n + 1);
      setVerseStatus({
        text: 'Bookmark removed.',
        undo: removed
          ? () => {
              restoreBookmark(db, removed);
              afterCommit({ ok: true });
              setEntriesEpoch((n) => n + 1);
              setVerseStatus({ text: 'Bookmark restored.' });
            }
          : undefined,
      });
      return;
    }
    const saved = afterCommit(saveBookmark(db, contextRef));
    setEntriesEpoch((n) => n + 1);
    setVerseStatus({ text: saved.ok ? 'Bookmarked.' : 'Not bookmarked. Try again.' });
  }, [db, contextRef]);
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
  const handleSelectPassage = useCallback(() => {
    if (contextVerse !== null) setRangeAnchor(contextVerse);
    dismissContext(contextVerse,true);
  }, [contextVerse,dismissContext]);
  const handleSelectEndpoint = useCallback((id: VerseId) => {
    // A passage is one chapter: only the anchor's chapter can end it.
    if (rangeAnchor === null || id.book !== rangeAnchor.book || id.chapter !== rangeAnchor.chapter) return;
    setRangePreview({ chapter: id.chapter, start: Math.min(rangeAnchor.verse, id.verse), end: Math.max(rangeAnchor.verse, id.verse) });
    setContextVerse(id);
  }, [rangeAnchor]);
  const handleRemoveCandidate = useCallback((passage: Passage) => {
    memory.unmarkCandidateById(passage.id);
    refreshChapterCandidates();
    bumpMemory();
    setVerseStatus(null);
  }, [memory, refreshChapterCandidates, bumpMemory]);

  // interface-audit S09: several picks start together, with one combined outcome.
  const handlePromote = useCallback(
    (ids: readonly number[]) => {
      const results = ids.map((id) => memory.promote(id, today));
      setPromotionMessage(summarisePromotions(results));
      if (results.some((r) => r.ok)) bumpMemory();
    },
    [memory, today, bumpMemory],
  );

  // The end of a reading's links (S14): back to the sealed reading's top, and
  // learning a passage through the verse sheet (Add to Memory, or Later).
  const handleReadAgain = useCallback(() => {
    scrollRef.current?.scrollTo({ y: Math.max(0, scriptureTopRef.current - 24), animated: !reducedMotion });
  }, [scrollRef, reducedMotion]);
  const handleLearn = useCallback(() => {
    const first = sittingVerses[0];
    if (!first) return;
    handleReadAgain();
    handleOpenVerse({ book: first.book, chapter: first.chapter, verse: first.verse });
  }, [sittingVerses, handleReadAgain, handleOpenVerse]);

  const handlePickNextBook = useCallback(
    (bookId: string) => {
      session.pickNextBook(db, bookId);
    },
    [session, db],
  );

  // interface-audit S09/S11: review lives in Memory. Read neither grades nor
  // lists due passages; ProbeZone below is a separate practice and is unchanged.

  // §10/E9 — the next-day recall probe. Decided (and persisted) once
  // per day; resolveTodaysProbe() is itself idempotent, so re-running
  // this effect never re-rolls it.
  const [probe, setProbe] = useState<DailyProbe | null>(null);
  // The day `probe` was resolved for, so a new day never logs the old day's probe.
  const [probeFor, setProbeFor] = useState<string | null>(null);
  // The day probe_fired was last logged for: once per day, and only on screen.
  const probeLoggedFor = useRef<string | null>(null);

  useEffect(() => {
    if (session.status !== 'ready') return;
    const trialSeed = meta.get(db, 'trial_seed') ?? 'thread-default-seed';
    const probeRate = Number(getProfile(db, 'probeRate') ?? '0.6'); // §14 E9, applied
    setProbe(resolveTodaysProbe(db, today, trialSeed, probeRate));
    setProbeFor(today);
  }, [session.status, db, today]);

  useEffect(() => {
    if (!active || !probe || probeFor !== today || session.status !== 'ready') return;
    if (probeLoggedFor.current === today) return;
    probeLoggedFor.current = today;
    log.write({ type: 'probe_fired', book: probe.book, chapter: probe.chapter });
  }, [active, probe, probeFor, session.status, today, log]);

  const getProbeSpanText = useCallback(async () => {
    if (!probe) return '';
    const verses = await text.getChapter(probe.book, probe.chapter);
    return verses
      .filter((v) => v.verse >= probe.verseStart && v.verse <= probe.verseEnd)
      .map((v) => v.text)
      .join(' ');
  }, [text, probe]);

  const handleGradeProbe = useCallback(
    (grade: ProbeGrade) => {
      if (!probe) return;
      gradeProbe(db, today, grade);
      log.write({ type: 'probe_graded', book: probe.book, chapter: probe.chapter });
    },
    [db, today, log, probe],
  );

  const handleRetryLoad = useCallback(() => {
    void session.load(db, log, text, today);
  }, [session, db, log, text, today]);

  // The launch weave keeps playing through its own success dissolve even
  // after status flips to 'ready', so it stays mounted one tick longer than
  // the loading state itself.
  const [showLaunch, setShowLaunch] = useState(true);
  const dismissLaunch = useCallback(() => {
    mark('launchDismissed');
    // Release-speed timing: start Metro with EXPO_PUBLIC_DEBUG_STARTUP=1 and
    // read `adb logcat -s ReactNativeJS` (docs/plans/reading-screen-and-motion).
    if (DEBUG_TIMING) console.log('[startup]', JSON.stringify(summary()));
    setShowLaunch(false);
  }, []);
  // S04 (F6): decode today's book's study pack once the reading is on screen and
  // the JS thread is idle, so the first verse tap opens its sheet straight away.
  useEffect(() => {
    if (!active || showLaunch || session.status !== 'ready') return;
    const book = session.book;
    const id = requestIdleCallback(() => {
      const t0 = performance.now();
      study.prewarm(book);
      if (DEBUG_TIMING) console.log('[study] prewarm', book, Math.round(performance.now() - t0), 'ms');
    });
    return () => cancelIdleCallback(id);
  }, [active, showLaunch, session.status, session.book, study]);
  useEffect(() => {
    if (session.status === 'ready') mark('sessionReady');
    if (session.status === 'error') releaseSplash(); // the error screen replaces the weave
  }, [session.status]);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // The book the launch shows its bookmark for: the stored cursor, known before the text loads.
  const [launchBook] = useState(() => meta.get(db, 'current_book'));

  // The selected Read tab pressed again: back to the opening.
  const lastTop = useRef(topSignal);
  useEffect(() => {
    if (lastTop.current === topSignal) return;
    lastTop.current = topSignal;
    scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion });
  }, [topSignal, reducedMotion, scrollRef]);

  // The translation selector under the title: the same switch as Settings.
  const [translationOpen, setTranslationOpen] = useState(false);
  const closeTranslation = useCallback(() => setTranslationOpen(false), []);
  const provider = services.translation.current();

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
        done={session.status === 'ready'}
        onDismissed={dismissLaunch}
        onRetry={handleRetryLoad}
        book={launchBook}
      />
    );
  }

  // §14, applied settings — read fresh each render (a plain SQLite
  // read, same pattern as services.cue.current() below) so a report
  // Applied moments ago takes effect on the very next render.
  const sealMode = getProfile(db, 'seal') === 'tap' ? 'tap' : 'hold';
  const floor = getProfile(db, 'floor') === 'one_verse' ? 'one_verse' : 'full_chapter';
  const canSeal = floor === 'one_verse' ? hasStartedReading : hasReachedEnd;
  const streak = getProfile(db, 'streakVisible') === '1' && session.sealedToday ? computeStreak(db, today) : null;
  const showDayCount = dayCountVisible(db, today);
  const showSittingCount = sittingCountVisible(db, today);
  // The sealed reading's title, for the journal and Read again.
  const sealedLabel =
    session.portionChapters.length > 1
      ? `${bookName(session.book)} ${session.portionChapters[0]}–${session.portionChapters[session.portionChapters.length - 1]}`
      : session.sittings.length > 1
        ? `${bookName(session.book)} ${session.chapter} · sitting ${session.sittingIndex + 1} of ${session.sittings.length}`
        : `${bookName(session.book)} ${session.chapter}`;
  const lapseAction = pendingLapse?.response.action;
  const lapseKind =
    lapseAction === 'one_question' || lapseAction === 'offramp' || lapseAction === 'dormant' ? lapseAction : null;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.paper, paddingTop: insets.top, paddingBottom: insets.bottom, paddingRight: insets.right },
      ]}
      onLayout={(e) => {
        layoutHeight.value = e.nativeEvent.layout.height;
        setRailHeight(e.nativeEvent.layout.height);
        viewportHeightRef.current = e.nativeEvent.layout.height;
        checkFitsOnScreen();
      }}
    >
      <ThreadRail
        scrollY={scrollY}
        contentHeight={contentHeight}
        layoutHeight={layoutHeight}
        railHeight={railHeight}
        sealLineY={sealLineY}
        viewportTop={insets.top}
        sealed={sealShown}
      />
      <Animated.ScrollView
        ref={scrollRef}
        style={styles.scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        scrollEnabled={scrollEnabled}
        onContentSizeChange={(_, h) => (contentHeight.value = h)}
      >
        <ArrivalZone
          today={today}
          cue={cueState}
          book={session.book}
          chapter={session.chapter}
          verses={sittingVerses}
          sittingIndex={session.sittingIndex}
          sittingsTotal={session.sittings.length}
          daysInBook={session.daysInBook}
          showDayCount={showDayCount}
          showSittingCount={showSittingCount}
          translation={provider ? provider.toUpperCase() : 'WEB'}
          translationName={translationName(provider)}
          onChapters={() => onChapters?.(session.book)}
          onSettings={() => appearance.openPicker('type', { book: session.book, chapter: session.chapter })}
          onTranslation={() => setTranslationOpen(true)}
          onHeadingLayout={(bottom) => {
            headingBottom.value = bottom;
          }}
        />
        {/* S06, Direction A, narrowed in interface-audit S11: the lapse and
            yesterday's probe fold into one list. Each zone's logging, grading,
            skip and dismiss are unchanged; probe_fired is still logged at load (above). */}
        <BeforeYouRead
          key={today}
          input={{ lapse: lapseKind, probe }}
          renderBody={(kind, finish) => {
            switch (kind) {
              case 'lapse':
                return pendingLapse ? (
                  <LapseZone
                    embedded
                    response={pendingLapse.response}
                    partnerName={partnerName}
                    cue={cueState}
                    currentBookId={session.book}
                    onSaveCue={handleSaveCue}
                    onExitBook={handleExitBook}
                    onPause={handlePause}
                    onKeepNudging={handleKeepNudging}
                    onHandoff={handleHandoff}
                    onDismiss={() => {
                      finish();
                      handleDismissLapse();
                    }}
                  />
                ) : null;
              case 'probe':
                return probe ? (
                  <ProbeZone
                    embedded
                    book={probe.book}
                    chapter={probe.chapter}
                    verseStart={probe.verseStart}
                    verseEnd={probe.verseEnd}
                    getSpanText={getProbeSpanText}
                    onGrade={(g) => {
                      handleGradeProbe(g);
                      finish();
                    }}
                  />
                ) : null;
            }
          }}
        />
        {exitNotice ? (
          <Text style={[styles.notice, { color: palette.muted }]} accessibilityLiveRegion="polite">
            {exitNotice}
          </Text>
        ) : null}
        {/* About tapping verses, so it sits right above them. */}
        {sittingVerses.length > 0 && !studyHintSeen && (
          <StudyHint onDismiss={handleDismissStudyHint} />
        )}
        <ScriptureZone
          ref={scriptureRef}
          verses={sittingVerses}
          attribution={session.attribution}
          onLayout={(y, height) => {
            scriptureTop.value = y;
            scriptureBottom.value = y + height;
            scriptureBottomRef.current = y + height;
            scriptureTopRef.current = y;
            checkFitsOnScreen();
            scheduleRestore();
          }}
          onVerseLayout={(box) => {
            verseBoxes.current.set(verseKey(box), box);
            scheduleRestore();
          }}
          onOpenVerse={handleOpenVerse}
          onOpenTerm={handleOpenTerm}
          onSelectEndpoint={handleSelectEndpoint}
          onCancelSelection={() => setRangeAnchor(null)}
          selectionAnchor={rangeAnchor}
          remembered={chapterCandidates}
          // Grouped by chapter above; visibleTermCues only hides them all while selecting.
          terms={visibleTermCues(termsByChapter, rangeAnchor?.verse ?? null) as ChapterTermCue[]}
          opening
          textScale={appearance.textScale}
          palette={palette}
          insetLeft={0}
        />
        <SealZone
          sealed={sealShown}
          reducedMotion={reducedMotion}
          onSeal={rehearsing ? useSealRehearsal.getState().finish : handleSeal}
          onHoldCancel={rehearsing ? () => undefined : handleHoldCancel}
          onScrollLock={(locked) => setScrollEnabled(!locked)}
          sealMode={sealMode}
          busy={session.sealing}
          error={sealError}
          canSeal={rehearsing || canSeal}
          floor={floor}
          dayLabel={showDayCount ? session.daysInBook : null}
          onLineLayout={(y) => {
            sealLineY.value = y;
          }}
        />
        {/* Dev rehearsal: the real bolt with today woven, so the weave can be
            watched without sealing. Nothing is logged or saved. */}
        {rehearsing && rehearsal === 'sealed' && !session.sealedToday && (
          <WeaveZone
            book={bolt.book}
            chapterCount={bundledChapterCount(bolt.book)}
            sealed={bolt.sealed.map((s, i) => s || i === bolt.sealed.length - 1)}
            insetX={RAIL_WIDTH}
            animateTodayRow
          />
        )}
        {session.sealedToday && (
          <>
            <WeaveZone
              book={bolt.book}
              chapterCount={bundledChapterCount(bolt.book)}
              sealed={bolt.sealed}
              streak={streak}
              insetX={RAIL_WIDTH}
              animateTodayRow={justSealedOn === today || (rehearsing && rehearsal === 'sealed')}
              journal={{ title: sealedLabel }}
            />
            <DismissalZone
              book={session.book}
              chapter={session.chapter}
              chapterCount={bundledChapterCount(session.book)}
              justFinishedBook={session.justFinishedBook}
              candidates={candidates}
              onPromote={handlePromote}
              batchSize={memory.suggestedBatchSize()}
              learnedIds={learnedIds}
              promotionMessage={promotionMessage}
              promotionResolved={promotionResolved}
              onFinishPromotion={handleFinishPromotion}
              needsNextBookPick={session.nextBookNeeded}
              onPickNextBook={handlePickNextBook}
              pendingReport={pendingReport}
              reportPhases={reportPhases}
              onApplyReport={handleApplyReport}
              onKeepReport={handleKeepReport}
              terminalReady={isDismissalReady({ sealed: session.sealedToday, mutating: session.sealing || session.changing })}
              canWriteHeadnote={headnoteSeal !== null}
              headnote={headnote}
              onWriteHeadnote={handleWriteHeadnote}
              finishedContents={finishedContents}
              readingLabel={sealedLabel}
              onReadAgain={handleReadAgain}
              onLearn={handleLearn}
              onContents={onChapters ? () => onChapters(session.justFinishedBook ?? session.book) : undefined}
              pendingReading={session.pendingReading ? `${bookName(session.pendingReading.book)} ${session.pendingReading.chapter}` : null}
            >
              {/* Offers, answered or dismissed only by the reader's own action (S14). */}
              {srbaiDue && <SrbaiZone eyeballDates={eyeballDates(db, today)} onSave={handleSaveSrbai} />}
              {yearReview && <YearReviewZone report={yearReview} onDismiss={handleDismissYearReview} />}
            </DismissalZone>
          </>
        )}
      </Animated.ScrollView>
      <RunningTitle
        scrollY={scrollY}
        headingBottom={headingBottom}
        top={insets.top}
        label={
          session.portionChapters.length > 1
            ? `${runningTitle(session.book)} ${session.portionChapters[0]}–${session.portionChapters[session.portionChapters.length - 1]}`
            : `${runningTitle(session.book)} ${session.chapter}`
        }
        palette={palette}
      />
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
        verse={contextTarget}
        verseText={contextText}
        source={contextSource}
        study={study}
        resources={contextResources}
        bookResources={contextBookResources}
        related={relatedArticles}
        initialArticleId={activeArticleId}
        articleFor={(id) => study.article(id)}
        remembered={
          contextRef === null
            ? []
            : chapterCandidates.filter(
                (passage) =>
                  passage.book === contextRef.book &&
                  passage.chapter === contextRef.chapter &&
                  contextRef.verseStart <= passage.verse_end &&
                  contextRef.verseEnd >= passage.verse_start,
              )
        }
        preview={rangePreview ? { start: rangePreview.start, end: rangePreview.end } : null}
        bookmarked={contextBookmarked}
        inMemory={contextInMemory}
        notes={contextNotes}
        status={verseStatus}
        onClose={() => dismissContext(contextVerse)}
        onLater={handleLater}
        onSelectPassage={handleSelectPassage}
        onAddToMemory={handleAddToMemory}
        onToggleBookmark={handleToggleBookmark}
        onWriteNote={handleWriteNote}
        onRemove={handleRemoveCandidate}
      />
      {/* Last: nothing that opens a modal may follow a sheet (ui-contracts). */}
      <Sheet visible={translationOpen} onRequestClose={closeTranslation}>
        <Page header={<PageHeader title="Translation" onBack={closeTranslation} backLabel="Close" />}>
          <TranslationSection
            translation={services.translation}
            onChanged={() => {
              closeTranslation();
              onTranslationChanged?.();
            }}
          />
        </Page>
      </Sheet>
    </View>
  );
}

// Timing logs for device checks: on in dev, or in a release-speed bundle served
// with EXPO_PUBLIC_DEBUG_STARTUP=1 (docs/plans/reading-screen-and-motion).
const DEBUG_TIMING = __DEV__ || process.env.EXPO_PUBLIC_DEBUG_STARTUP === '1';

// interface-audit S11: one left inset, the rail's own lane. The zones carry
// only the reading gutter on the right; Scripture's numerals hang in front of
// its text, so there is no second gutter beside the rail.
const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1, paddingLeft: RAIL_WIDTH },
  notice: { fontFamily: tokens.font.display, fontSize: 14, lineHeight: 20, paddingRight: 24, paddingVertical: 8 },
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

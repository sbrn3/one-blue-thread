import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Sheet } from '../ui/Sheet';
import { AccessibilityInfo, findNodeHandle, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { runOnJS, useAnimatedRef, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeadnoteSheet, type DraftGuard, type NarrowedRange } from '../read/HeadnoteSheet';
import { sameVerse, verseKey, type VerseBox, type VerseId } from '../read/readingPlace';
import { ScriptureZone, type ChapterTermCue, type ScriptureZoneHandle } from '../read/ScriptureZone';
import { useNotesFollow } from '../read/useNotesFollow';
import { useVerseStudy } from '../read/useVerseStudy';
import { getHeadnote, headnoteRange, removeHeadnote, saveHeadnote, sealById, type Headnote, type SealRef } from '../headnote';
import { bookmarksForChapter, draftKey, getPassageNote, removePassageNote, saveDraft, type EntryRef } from './entries';
import { nextChapter, referenceLabel, type Place } from './search';
import type { SqlDb } from '../log/db';
import type { Memory } from '../memory/memory';
import { afterCommit, useHeadnoteEpoch } from '../state/headnoteEpoch';
import type { StudyProvider } from '../study';
import { visibleTermCues } from '../study/selection';
import { VerseContextSheet } from '../study/VerseContextSheet';
import type { HistoryEntry } from './history';
import { resolveChapter, type ChapterResult, type TextProvider, type Verse } from '../text/provider';
import { bookName, verseReference } from '../text/canon';
import { ActionButton } from '../ui/controls';
import { HeadnoteEditor } from '../ui/HeadnoteEditor';
import { MakeReadingAction } from './MakeReadingAction';
import { PassagePicker } from '../memory/PassagePicker';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';
import { useAppearance } from '../ui/Appearance';
import { useMotion } from '../ui/motion';
import {
  CHAPTER_SHOW_MS,
  CHAPTER_SPEAK_MS,
  FLIGHT_START,
  amountOf,
  chapterArt,
  chapterStatus,
  flightStage,
  loadChapterAttempt,
  type FlightEvent,
  type FlightState,
} from '../ui/flight';
import { SwallowFlight, useFlightValues, useThreadProgress } from '../ui/SwallowFlight';

const readerTone = byPalette((p) => ({
  wrap: { backgroundColor: p.paper },
  close: { color: p.muted },
  headnote: { borderLeftColor: p.mark },
  headnoteText: { color: p.muted },
  title: { color: p.ink },
  status: { color: p.muted },
  ask: { color: p.ink },
  danger: { borderColor: p.mark },
  dangerText: { color: p.mark },
}));

/**
 * What a chapter page shows (interface-audit S13). A history page is a sealed
 * day: its matching headnote, and only that one, may be edited there. A
 * browse page is any chapter opened from the Library: it edits nothing, and
 * it never loads the reading session or seals. "Make this my reading" goes
 * through the session's validated command (interface-audit S14): it says
 * whether the change is for today or the next day, and what it replaces,
 * before anything is written.
 */
export type ChapterReference =
  | { mode: 'history'; entry: HistoryEntry }
  | { mode: 'browse'; book: string; chapter: number; verse: number | null };

/** study-notes Follow line: a tapped verse is scrolled to this far below the viewport's top (dp). */
const STUDY_VERSE_TOP = 54;
const EMPTY_VERSES: Verse[] = [];

interface ChapterPageProps {
  reference: ChapterReference;
  text: TextProvider;
  db: SqlDb;
  /** With onOpenArticle, links the chapter's dictionary terms. */
  study?: StudyProvider;
  onOpenArticle?: (articleId: string) => void;
  /** study-notes S05: Memory store, logical day and draft guard for the docked verse sheet. */
  memory?: Memory;
  today?: string;
  draftGuard?: DraftGuard;
  /** Offers the next chapter, running on into the next book. */
  onNext?: (place: Place) => void;
  /** Set to a step out of the editor or picker; it returns false when there is nothing inside to leave. */
  backRef?: MutableRefObject<(() => boolean) | null>;
  /**
   * page-transitions S05: the page is seen (its tab active and it the top of
   * its stack). A covered page neither animates nor announces its loading.
   * Hosts with no stack (the sheet) keep the default.
   */
  visible?: boolean;
}

type LoadState = { status: 'loading' } | { status: 'ready'; result: ChapterResult } | { status: 'error'; message: string };

function placeOf(r: ChapterReference): Place {
  return r.mode === 'history' ? { book: r.entry.book, chapter: r.entry.chapter } : { book: r.book, chapter: r.chapter };
}

/**
 * One chapter, as a page: loading, error and Retry around the chapter, the
 * notice that came with exactly these verses, linked dictionary terms and the
 * next chapter. A host owns its frame: the Library's page stack, reading
 * history's own stack, or the sheet below.
 */
export function ChapterPage({ reference, text, db, study, onOpenArticle, memory, today, draftGuard, onNext, backRef, visible = true }: ChapterPageProps) {
  const t = readerTone(useReaderPalette());
  const { book, chapter } = placeOf(reference);
  const day = reference.mode === 'history' ? reference.entry.local_date : null;
  const refKey = `${day ?? 'browse'}:${book}:${chapter}`;
  const studyEnabled = study !== undefined && memory !== undefined && today !== undefined;
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  // The headnote kept on this entry's day, if it is about this chapter — set
  // above the text the way a printed Bible sets a chapter's headnote. Editing
  // is a screen inside this page, never a second Modal. Browse pages have none.
  const headnoteEpoch = useHeadnoteEpoch((st) => st.epoch);
  const [headnote, setHeadnote] = useState<Headnote | null>(null);
  const [editing, setEditing] = useState(false);
  // Choosing verses swaps the editor for the picker (its lists can't nest in a
  // ScrollView); the words typed so far are kept here across the swap.
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  // A chosen range waits for "Keep it", as in the reading flow's sheet:
  // undefined keeps the headnote's passage, null returns to the whole passage.
  const [narrowed, setNarrowed] = useState<{ start: number; end: number } | null | undefined>(undefined);
  const [askedLocally, setAskedLocally] = useState(false);
  // study-notes S05: note writing sheet (separate from the history page's inline headnote editor).
  const [writing, setWriting] = useState<{ id: number | null; ref: EntryRef } | null>(null);

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useSharedValue(0);
  const visibleValue = useSharedValue(visible);
  useEffect(() => {
    visibleValue.value = visible;
  }, [visible, visibleValue]);
  const scriptureRef = useRef<ScriptureZoneHandle>(null);
  const scriptureTopRef = useRef(-1);
  const verseBoxes = useRef(new Map<string, VerseBox>());

  useEffect(() => {
    setEditing(false);
    setPicking(false);
    setDraft(null);
    setNarrowed(undefined);
    setAskedLocally(false);
    setWriting(null);
    verseBoxes.current.clear();
    scriptureTopRef.current = -1;
    scrollY.value = 0;
  }, [refKey, scrollY]);
  useEffect(() => {
    const h = day ? getHeadnote(db, day) : null;
    setHeadnote(h && h.book === book && h.chapter === chapter ? h : null);
  }, [db, day, book, chapter, headnoteEpoch]);

  // page-transitions S05: the swallow follows this page's real request. Its
  // loop is the current attempt's only (flightStage drops a step for an older
  // attempt or another reference), the drawing is hidden for its first 150 ms
  // so a quick answer never shows it, and a covered page draws and says nothing.
  // No departing image (orchestrator, S05): the drawing leaves in the ready
  // commit and the verses appear in one cut, never covered by motion.
  const { reduced } = useMotion();
  const { artwork, dictionaryWords, noteMarks, pickerOpen } = useAppearance();
  const flightValues = useFlightValues();
  const [flight, setFlight] = useState<FlightState>(FLIGHT_START);
  // -1: nothing is shown or said before a real attempt's own 150 ms timer (fix M1:
  // the first render is loading at attempt 0, before load() has run).
  const [shownFor, setShownFor] = useState(-1);
  const [speakingFor, setSpeakingFor] = useState(-1);
  const [pageWidth, setPageWidth] = useState(0);

  // study-notes S05: the same docked verse sheet, follow, marks and actions as Read.
  // Never logs reading events or saves the reader's place.
  const chapterVerses = state.status === 'ready' ? state.result.verses : EMPTY_VERSES;
  const focusVerse = useCallback((id: VerseId) => scriptureRef.current?.focusVerse(id), []);
  const verseStudy = useVerseStudy({
    db,
    study,
    memory,
    today: today ?? '',
    verses: chapterVerses,
    resetKey: refKey,
    onFocusVerse: focusVerse,
  });
  const { contextVerse, rangeAnchor, contextRef, dismissContext, entriesEpoch } = verseStudy;
  const studyDocked = contextVerse !== null && verseStudy.docked;
  const studyOnFullPage = contextVerse !== null && !verseStudy.docked;
  const [studyHeight, setStudyHeight] = useState(0);
  const covered = contextVerse !== null ? studyHeight : 0;
  const spacerMax = useRef(0);
  const spacer = contextVerse !== null ? Math.max(spacerMax.current, covered) : 0;
  spacerMax.current = spacer;

  const contentBoxes = useCallback((): VerseBox[] | null => {
    if (scriptureTopRef.current < 0 || chapterVerses.length === 0) return null;
    const out: VerseBox[] = [];
    for (const v of chapterVerses) {
      const box = verseBoxes.current.get(verseKey(v));
      if (!box) return null;
      out.push({ ...box, y: box.y + scriptureTopRef.current });
    }
    return out;
  }, [chapterVerses]);

  const movedRef = useRef<'tap' | 'step' | 'follow'>('tap');
  const followVerse = verseStudy.rangePreview ? null : contextVerse;
  const follow = useNotesFollow({
    open: studyEnabled && contextVerse !== null,
    paused: !studyEnabled || !verseStudy.docked || verseStudy.rangePreview !== null || pickerOpen || !visible,
    verse: followVerse,
    boxes: contentBoxes,
    origin: () => scriptureTopRef.current,
    scrollTo: (y, animated) => scrollRef.current?.scrollTo({ y, animated }),
    offset: () => scrollY.value,
    onVerse: (id) => {
      movedRef.current = 'follow';
      verseStudy.handleOpenVerse(id);
    },
  });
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
      if (next && studyEnabled && !verseStudy.docked && !verseStudy.rangePreview && !pickerOpen) {
        verseStudy.setDocked(true);
        follow.catchUp();
        return;
      }
      verseStudy.setDocked(next);
    },
    [studyEnabled, verseStudy.docked, verseStudy.rangePreview, verseStudy.setDocked, pickerOpen, follow.catchUp], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const stepAt = followVerse ? chapterVerses.findIndex((v) => sameVerse(v, followVerse)) : -1;
  const stepVerse = (direction: -1 | 1) => {
    const to = chapterVerses[stepAt + direction];
    if (stepAt < 0 || !to) return;
    movedRef.current = 'step';
    verseStudy.handleOpenVerse({ book: to.book, chapter: to.chapter, verse: to.verse });
  };

  // Close the verse sheet when the page is covered, the tab changes, or the inline headnote editor opens.
  useEffect(() => {
    if (contextVerse !== null && (!visible || editing)) dismissContext(null);
  }, [visible, editing, contextVerse, dismissContext]);

  // Each verse is scrolled to once per opening (and once more when the spacer first makes room).
  // Back from a full page keeps the scroll position and lets the note catch up with the line.
  const studyScrollKey = studyEnabled && studyDocked && contextRef ? `${contextRef.chapter}:${contextRef.verseStart}` : null;
  const spacerReady = spacer > 0;
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (contextVerse === null) scrolledFor.current = null;
  }, [contextVerse]);
  useEffect(() => {
    if (!studyScrollKey || !contextRef) return;
    const scrollFor = `${studyScrollKey}|${spacerReady}`;
    if (scrolledFor.current === scrollFor) return;
    scrolledFor.current = scrollFor;
    if (movedRef.current === 'follow') {
      movedRef.current = 'tap';
      return;
    }
    if (followVerse && follow.goTo(followVerse)) return;
    const box = verseBoxes.current.get(verseKey({ book: contextRef.book, chapter: contextRef.chapter, verse: contextRef.verseStart }));
    if (!box || scriptureTopRef.current < 0) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, scriptureTopRef.current + box.y - STUDY_VERSE_TOP), animated: !reduced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studyScrollKey, spacerReady]);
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

  const { onFrame: followFrame, onDrag: followDrag, settle: followSettle } = follow;
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
      if (!visibleValue.value) return;
      followFrame(event.contentOffset.y);
    },
    onBeginDrag: () => {
      followDrag();
    },
    onEndDrag: (event) => {
      runOnJS(followSettle)(event.contentOffset.y);
    },
    onMomentumEnd: (event) => {
      runOnJS(followSettle)(event.contentOffset.y);
    },
  });

  const handleWriteNote = useCallback(
    (id: number | null) => {
      if (id !== null) {
        const note = getPassageNote(db, id);
        if (note) setWriting({ id, ref: note });
        return;
      }
      if (contextRef) setWriting({ id: null, ref: contextRef });
    },
    [db, contextRef],
  );
  const handleSaveNote = useCallback(
    (words: string, nextNarrowed?: NarrowedRange | null): boolean => {
      if (!writing) return false;
      const result = afterCommit(saveDraft(db, { kind: 'note', ...writing }, words, nextNarrowed));
      if (!result.ok) return false;
      setWriting(null);
      return true;
    },
    [db, writing],
  );
  const handleDeleteNote = useCallback(() => {
    if (!writing || writing.id === null) return;
    afterCommit({ ok: removePassageNote(db, writing.id) !== null });
    setWriting(null);
  }, [db, writing]);
  const noteWritingProps = useMemo(() => {
    if (!writing) {
      return { heading: '', passageLabel: '', initialText: '', narrowable: null, narrowedAtOpen: false };
    }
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
  }, [writing, db]);

  const editorDirty =
    editing &&
    headnote !== null &&
    ((draft !== null && draft.trim() !== headnote.text.trim()) || narrowed !== undefined);
  const setGuardDirty = draftGuard?.setDirty;
  useEffect(() => {
    if (editing) setGuardDirty?.(editorDirty);
    else if (!writing) setGuardDirty?.(false);
  }, [editing, writing, editorDirty, setGuardDirty]);
  useEffect(() => () => setGuardDirty?.(false), [setGuardDirty]);
  const confirming = (draftGuard ? draftGuard.confirming : askedLocally) && editorDirty;

  const closeEditor = () => {
    setEditing(false);
    setPicking(false);
    setDraft(null);
    setNarrowed(undefined);
    setAskedLocally(false);
  };
  const requestLeaveEditor = () => {
    if (!editorDirty) {
      closeEditor();
      return;
    }
    if (confirming) return;
    if (draftGuard) draftGuard.ask();
    else setAskedLocally(true);
  };
  const keepEditing = () => {
    draftGuard?.stay();
    setAskedLocally(false);
  };
  const discardEdit = () => {
    draftGuard?.discard();
    closeEditor();
  };

  // Hardware back steps out one level: picker → editor → the host's own Back.
  const stepOut = useRef<() => boolean>(() => false);
  stepOut.current = () => {
    if (picking) setPicking(false);
    else if (editing) requestLeaveEditor();
    else return false;
    return true;
  };
  useEffect(() => {
    if (!backRef) return;
    backRef.current = () => stepOut.current();
    return () => {
      backRef.current = null;
    };
  }, [backRef]);

  // The seal the headnote followed carries the whole sealed passage; fall back
  // to the headnote's own passage if that event is somehow missing.
  const sealOf = (h: Headnote): SealRef =>
    sealById(db, h.sealEventId) ?? { id: h.sealEventId, localDate: h.localDate, book: h.book, chapter: h.chapter, verseFirst: h.verseStart, verseLast: h.verseEnd };
  const startEditing = () => {
    dismissContext(null);
    setDraft(null);
    setNarrowed(undefined);
    setAskedLocally(false);
    setPicking(false);
    setEditing(true);
  };
  const saveEdit = (words: string) => {
    if (!headnote) return;
    const range = narrowed === undefined ? undefined : narrowed === null ? null : { chapter: headnote.chapter, ...narrowed };
    const saved = saveHeadnote(db, { seal: sealOf(headnote), text: words, narrowed: range });
    afterCommit({ ok: saved !== null });
    if (saved) setHeadnote(saved);
    closeEditor();
  };
  const isNarrowed = (h: Headnote) => {
    const sealed = sealOf(h);
    return h.chapter !== sealed.chapter || h.verseStart !== sealed.verseFirst || h.verseEnd !== sealed.verseLast;
  };
  const editLabel = (h: Headnote) =>
    narrowed === null
      ? 'About: the whole passage you read'
      : narrowed
        ? `About: ${headnoteRange({ chapter: h.chapter, chapterEnd: null, verseStart: narrowed.start, verseEnd: narrowed.end })}`
        : `About: ${headnoteRange(h)}`;
  const deleteHeadnote = () => {
    if (!headnote) return;
    removeHeadnote(db, headnote.localDate);
    afterCommit({ ok: true });
    setHeadnote(null);
    closeEditor();
  };

  // Each request keeps its own verses and notice; a late answer for an
  // earlier chapter is dropped.
  const request = useRef(0);
  const load = useCallback(() => {
    const mine = ++request.current;
    setState({ status: 'loading' });
    const step = (attempt: number, ref: string, event: FlightEvent) => setFlight((s) => flightStage(s, attempt, event, ref));
    void loadChapterAttempt({
      attempt: mine,
      ref: `${book}:${chapter}`,
      current: () => mine === request.current,
      resolve: () => resolveChapter(text, book, chapter),
      valid: (r) => r.book === book && r.chapter === chapter && r.verses.length > 0 && r.verses.every((v) => v.book === book && v.chapter === chapter),
      step,
      ready: (result) => setState({ status: 'ready', result }),
      failed: (e) => setState({ status: 'error', message: e instanceof Error ? e.message : String(e) }),
    });
  }, [text, book, chapter]);
  useEffect(() => {
    load();
    // A request superseded by the next chapter, or by leaving, says and commits nothing.
    return () => {
      request.current++;
    };
  }, [load]);

  const loading = state.status === 'loading';
  // Nothing for the first 150 ms; then the drawing, and the words a little later
  // (at once with it when the drawing is off or still). Per attempt.
  useEffect(() => {
    if (!loading || flight.attempt <= 0) return; // no real attempt yet (M1)
    const attempt = flight.attempt;
    const show = setTimeout(() => setShownFor(attempt), CHAPTER_SHOW_MS);
    const speak = setTimeout(() => setSpeakingFor(attempt), artwork && !reduced ? CHAPTER_SPEAK_MS : CHAPTER_SHOW_MS);
    return () => {
      clearTimeout(show);
      clearTimeout(speak);
    };
  }, [loading, flight.attempt, artwork, reduced]);
  useThreadProgress(flightValues.progress, amountOf(flight), reduced || !visible || !loading, flight.attempt);

  // study-notes S04/S05: own-note marks loaded while idle, never during render.
  const [notedState, setNotedState] = useState<{ key: string; keys: ReadonlySet<string> } | null>(null);
  useEffect(() => {
    if (!study || !studyEnabled || !visible || state.status !== 'ready') return;
    const key = refKey;
    const id = requestIdleCallback(() => {
      study.prewarm(book);
      const keys = new Set<string>();
      for (const verse of study.ownNoteVerses(book, chapter)) {
        keys.add(verseKey({ book, chapter, verse }));
      }
      setNotedState({ key, keys });
    });
    return () => cancelIdleCallback(id);
  }, [study, studyEnabled, visible, state.status, book, chapter, refKey]);
  const noted = noteMarks && notedState?.key === refKey ? notedState.keys : undefined;

  const chapterBookmarks = useMemo(
    () => (studyEnabled ? bookmarksForChapter(db, book, chapter) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, book, chapter, studyEnabled, entriesEpoch, headnoteEpoch],
  );

  const terms = useMemo<ChapterTermCue[] | undefined>(() => {
    if (!study || (!studyEnabled && !onOpenArticle) || state.status !== 'ready') return undefined;
    if (!dictionaryWords) return [];
    const cues = study.termsForVerses(state.result.verses, 4).map((cue) => ({ ...cue, chapter }));
    return studyEnabled ? (visibleTermCues(cues, rangeAnchor?.verse ?? null) as ChapterTermCue[]) : cues;
  }, [study, studyEnabled, onOpenArticle, dictionaryWords, state, chapter, rangeAnchor?.verse]);

  const highlight =
    reference.mode === 'history'
      ? headnote && headnote.verseStart != null && headnote.verseEnd != null
        ? { start: headnote.verseStart, end: headnote.verseEnd }
        : reference.entry.highlight
      : reference.verse != null
        ? { start: reference.verse, end: reference.verse }
        : undefined;
  const next = onNext ? nextChapter(book, chapter) : null;

  if (editing && headnote && picking) {
    return (
      <View style={styles.picker}>
        <PassagePicker
          mode="headnote"
          text={text}
          initial={{
            book: headnote.book,
            chapter: headnote.chapter,
            start: narrowed?.start ?? headnote.verseStart ?? 1,
            end: narrowed?.end ?? headnote.verseEnd ?? headnote.verseStart ?? 1,
          }}
          onConfirm={(ref) => {
            setNarrowed({ start: ref.verseStart, end: ref.verseEnd });
            setPicking(false);
          }}
          onCancel={() => setPicking(false)}
        />
      </View>
    );
  }
  if (editing && headnote) {
    return (
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.editor} keyboardShouldPersistTaps="handled">
          {confirming ? (
            <View accessibilityLiveRegion={visible ? 'polite' : 'none'}>
              <Text style={[styles.ask, t?.ask]}>Discard what you wrote? It hasn&apos;t been saved.</Text>
              <View style={styles.askActions}>
                <ActionButton label="Keep editing" onPress={keepEditing} />
                <Pressable accessibilityRole="button" accessibilityLabel="Discard what you wrote" onPress={discardEdit} style={[styles.danger, t?.danger]}>
                  <Text style={[styles.dangerText, t?.dangerText]}>Discard</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <HeadnoteEditor
                heading={`${bookName(book)} ${chapter}`}
                passageLabel={editLabel(headnote)}
                initialText={draft ?? headnote.text}
                onTextChange={setDraft}
                onSave={saveEdit}
                onDelete={deleteHeadnote}
                onChooseVerses={() => setPicking(true)}
                onWholePassage={(narrowed === undefined ? isNarrowed(headnote) : narrowed !== null) ? () => setNarrowed(null) : undefined}
              />
              <ActionButton label="Cancel" variant="link" onPress={requestLeaveEditor} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }
  const real = loading && flight.attempt > 0;
  const shown = real && shownFor === flight.attempt;
  const speaking = real && speakingFor === flight.attempt;
  const said = speaking && visible ? chapterStatus(flight) : '';
  const art = chapterArt(pageWidth);
  const drawn = shown && artwork && art.width > 0;
  return (
    <>
      <Animated.ScrollView
        ref={scrollRef}
        style={styles.fill}
        contentContainerStyle={[styles.page, state.status !== 'ready' && styles.waitingPage]}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}
      >
        {headnote && (
          <View style={[styles.headnote, t?.headnote]}>
            <Text style={[styles.headnoteText, t?.headnoteText]}>{headnote.text}</Text>
            <ActionButton label="Edit headnote" variant="link" onPress={startEditing} style={styles.editLink} />
          </View>
        )}
        <Text style={[styles.title, t?.title]} accessibilityRole="header">
          {referenceLabel({ book, chapter })}
        </Text>
        {loading && (
          // S05 (mockup Chapter load): the smaller swallow carries the line beneath
          // the reference, centred in the page, with one polite status under it.
          <View style={styles.waiting}>
            <View style={styles.waitingColumn}>
              {drawn ? (
                <SwallowFlight
                  key={flight.attempt}
                  values={flightValues}
                  width={art.width}
                  still={reduced}
                  active={visible}
                  small
                  startAt={CHAPTER_SHOW_MS}
                />
              ) : null}
              <Text
                style={[styles.status, t?.status, drawn ? { marginTop: -art.statusLift } : null]}
                accessibilityRole="text"
                accessibilityLiveRegion={visible ? 'polite' : 'none'}
                // Empty, it keeps its height but is no element for TalkBack (fix L4).
                importantForAccessibility={said ? 'auto' : 'no-hide-descendants'}
                accessibilityElementsHidden={!said}
              >
                {said}
              </Text>
            </View>
          </View>
        )}
        {state.status === 'error' && (
          // The error and Retry replace the flight; the line never claims success (plate retry).
          <View style={styles.waiting}>
            <View style={styles.waitingColumn}>
              <Text style={[styles.status, t?.status]} accessibilityLiveRegion={visible ? 'polite' : 'none'}>
                Couldn&apos;t load this chapter.
              </Text>
              <ActionButton label="Retry" onPress={load} style={styles.retry} />
            </View>
          </View>
        )}
        {state.status === 'ready' && (
          <ScriptureZone
            ref={scriptureRef}
            verses={state.result.verses}
            attribution={state.result.attribution}
            highlight={highlight}
            remembered={chapterBookmarks}
            noted={noted}
            terms={terms}
            currentStyle={studyEnabled ? follow.tintStyle : undefined}
            onLayout={
              studyEnabled
                ? (y) => {
                    scriptureTopRef.current = y;
                    follow.refresh();
                  }
                : undefined
            }
            onVerseLayout={
              studyEnabled
                ? (box) => {
                    verseBoxes.current.set(verseKey(box), box);
                    follow.refresh();
                  }
                : undefined
            }
            onOpenVerse={studyEnabled ? openVerse : undefined}
            onOpenTerm={studyEnabled ? openTerm : onOpenArticle ? (articleId) => onOpenArticle(articleId) : undefined}
            onSelectEndpoint={studyEnabled ? verseStudy.handleSelectEndpoint : undefined}
            onCancelSelection={studyEnabled ? () => verseStudy.setRangeAnchor(null) : undefined}
            selectionAnchor={studyEnabled ? rangeAnchor : undefined}
          />
        )}
        {state.status === 'ready' && (
          <MakeReadingAction target={{ book, chapter }} label="Make this my reading" resetKey={refKey} />
        )}
        {state.status === 'ready' && next && onNext ? (
          <ActionButton
            label={`Next: ${referenceLabel(next)}`}
            variant="secondary"
            onPress={() => onNext(next)}
            style={styles.next}
          />
        ) : null}
        {studyEnabled && spacer > 0 ? <View style={{ height: spacer }} importantForAccessibility="no" accessibilityElementsHidden /> : null}
      </Animated.ScrollView>
      {studyEnabled && study ? (
        <>
          <HeadnoteSheet
            visible={writing !== null}
            recordKey={writing ? draftKey({ kind: 'note', ...writing }) : ''}
            noun="note"
            text={text}
            guard={editing ? undefined : draftGuard}
            onSave={handleSaveNote}
            onClose={() => setWriting(null)}
            {...noteWritingProps}
            onDelete={writing?.id != null ? handleDeleteNote : undefined}
          />
          <VerseContextSheet
            verse={pickerOpen || !visible ? null : contextVerse}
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
            atLast={stepAt === chapterVerses.length - 1}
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
        </>
      ) : null}
    </>
  );
}

interface ChapterViewerProps {
  /** Null closes the viewer. Reading history's own state (search/pagination) lives in HistoryModal and is untouched by this opening or closing. */
  entry: HistoryEntry | null;
  text: TextProvider;
  /** For the day's headnote, shown above the chapter (docs/plans/bibleproject-book-videos). */
  db: SqlDb;
  onClose: () => void;
}

/**
 * A recorded portion as a sheet, for a host with no page stack of its own
 * (the settings sheet, until S15 retires its history entry). Same
 * reduced-motion/safe-area/modal-isolation/focus pattern as the knot itself.
 */
export function ChapterViewer({ entry, text, db, onClose }: ChapterViewerProps) {
  const t = readerTone(useReaderPalette());
  const insets = useSafeAreaInsets();
  const closeRef = useRef<View>(null);
  const inner = useRef<(() => boolean) | null>(null);
  const back = () => {
    if (!inner.current?.()) onClose();
  };
  const focusClose = useCallback(() => {
    const handle = findNodeHandle(closeRef.current);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  }, []);

  return (
    <Sheet visible={entry !== null} onRequestClose={back} onShow={focusClose}>
      <View style={[styles.wrap, t?.wrap, { paddingTop: insets.top, paddingBottom: insets.bottom }]} accessibilityViewIsModal>
        <Pressable ref={closeRef} style={styles.closeRow} onPress={back} accessibilityRole="button" accessibilityLabel="Close">
          <Text style={[styles.close, t?.close]}>Close</Text>
        </Pressable>
        {entry && <ChapterPage reference={{ mode: 'history', entry }} text={text} db={db} backRef={inner} />}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: tokens.color.paper,
  },
  fill: { flex: 1 },
  page: { paddingBottom: tokens.space[12] },
  closeRow: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  close: {
    fontFamily: tokens.font.mono,
    fontSize: 13,
    color: tokens.color.ink40,
  },
  headnote: {
    marginHorizontal: 32,
    marginBottom: 8,
    borderLeftWidth: 2,
    borderLeftColor: tokens.color.madder,
    paddingLeft: 12,
  },
  headnoteText: {
    fontFamily: tokens.font.display,
    fontSize: 15,
    lineHeight: 22,
    color: tokens.color.ink60,
  },
  editLink: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  editor: { padding: 24, gap: 8 },
  picker: { flex: 1, padding: 24 },
  ask: { fontFamily: tokens.font.display, fontSize: 15, lineHeight: 22, color: tokens.color.ink, marginBottom: tokens.space[4] },
  askActions: { gap: tokens.space[3] },
  danger: {
    minHeight: tokens.control.minTarget,
    borderRadius: tokens.radius.input,
    borderWidth: 1,
    borderColor: tokens.color.madder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { fontFamily: tokens.font.display, fontSize: 15, color: tokens.color.madder },
  title: {
    fontFamily: tokens.font.display,
    fontWeight: '800',
    fontSize: 28,
    color: tokens.color.ink,
    paddingHorizontal: 32,
  },
  // S05: while waiting, the content fills the page so the flight sits in the
  // middle of what is left under the reference (mockup `.chapter .waitingContent`).
  waitingPage: { flexGrow: 1 },
  waiting: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingTop: tokens.space[4],
    paddingBottom: 100,
  },
  waitingColumn: { alignItems: 'center' },
  retry: { marginTop: tokens.space[3] },
  // Italic Newsreader Display 21 on 1.5, as the launch status (mockup `#loadStatus`); wraps at large sizes.
  status: {
    minHeight: 32,
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '400',
    fontStyle: 'italic',
    fontSize: 21,
    lineHeight: 31.5,
    textAlign: 'center',
    paddingHorizontal: tokens.space[4],
    color: tokens.color.ink60,
  },
  next: { alignSelf: 'center', marginTop: tokens.space[6] },
});

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Sheet } from '../ui/Sheet';
import { AccessibilityInfo, findNodeHandle, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScriptureZone, type ChapterTermCue } from '../flow/ScriptureZone';
import { getHeadnote, headnoteRange, removeHeadnote, saveHeadnote, sealById, type Headnote, type SealRef } from '../headnote';
import { nextChapter, referenceLabel, type Place } from '../library/search';
import type { SqlDb } from '../log/db';
import { afterCommit, useHeadnoteEpoch } from '../state/headnoteEpoch';
import type { StudyProvider } from '../study';
import type { HistoryEntry } from './history';
import { resolveChapter, type ChapterResult, type TextProvider } from '../text/provider';
import { bookName } from '../text/canon';
import { ActionButton } from '../ui/controls';
import { HeadnoteEditor } from '../ui/HeadnoteEditor';
import { MakeReadingAction } from './MakeReadingAction';
import { PassagePicker } from './PassagePicker';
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

interface ChapterPageProps {
  reference: ChapterReference;
  text: TextProvider;
  db: SqlDb;
  /** With onOpenArticle, links the chapter's dictionary terms. */
  study?: StudyProvider;
  onOpenArticle?: (articleId: string) => void;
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
export function ChapterPage({ reference, text, db, study, onOpenArticle, onNext, backRef, visible = true }: ChapterPageProps) {
  const t = readerTone(useReaderPalette());
  const { book, chapter } = placeOf(reference);
  const day = reference.mode === 'history' ? reference.entry.local_date : null;
  const refKey = `${day ?? 'browse'}:${book}:${chapter}`;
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
  useEffect(() => {
    setEditing(false);
    setPicking(false);
    setNarrowed(undefined);
  }, [refKey]);
  useEffect(() => {
    const h = day ? getHeadnote(db, day) : null;
    setHeadnote(h && h.book === book && h.chapter === chapter ? h : null);
  }, [db, day, book, chapter, headnoteEpoch]);

  // Hardware back steps out one level: picker → editor → the host's own Back.
  const stepOut = useRef<() => boolean>(() => false);
  stepOut.current = () => {
    if (picking) setPicking(false);
    else if (editing) setEditing(false);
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
    setDraft(null);
    setNarrowed(undefined);
    setPicking(false);
    setEditing(true);
  };
  const saveEdit = (words: string) => {
    if (!headnote) return;
    const range = narrowed === undefined ? undefined : narrowed === null ? null : { chapter: headnote.chapter, ...narrowed };
    const saved = saveHeadnote(db, { seal: sealOf(headnote), text: words, narrowed: range });
    afterCommit({ ok: saved !== null });
    if (saved) setHeadnote(saved);
    setEditing(false);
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
    setEditing(false);
  };

  // page-transitions S05: the swallow follows this page's real request. Its
  // loop is the current attempt's only (flightStage drops a step for an older
  // attempt or another reference), the drawing is hidden for its first 150 ms
  // so a quick answer never shows it, and a covered page draws and says nothing.
  // No departing image (orchestrator, S05): the drawing leaves in the ready
  // commit and the verses appear in one cut, never covered by motion.
  const { reduced } = useMotion();
  const { artwork, dictionaryWords } = useAppearance();
  const flightValues = useFlightValues();
  const [flight, setFlight] = useState<FlightState>(FLIGHT_START);
  // -1: nothing is shown or said before a real attempt's own 150 ms timer (fix M1:
  // the first render is loading at attempt 0, before load() has run).
  const [shownFor, setShownFor] = useState(-1);
  const [speakingFor, setSpeakingFor] = useState(-1);
  const [pageWidth, setPageWidth] = useState(0);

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

  const terms = useMemo<ChapterTermCue[] | undefined>(() => {
    if (!study || !onOpenArticle || state.status !== 'ready') return undefined;
    if (!dictionaryWords) return [];
    return study.termsForVerses(state.result.verses, 4).map((cue) => ({ ...cue, chapter }));
  }, [study, onOpenArticle, dictionaryWords, state, chapter]);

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
          <ActionButton label="Cancel" variant="link" onPress={() => setEditing(false)} />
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
    <ScrollView
      style={styles.fill}
      contentContainerStyle={[styles.page, state.status !== 'ready' && styles.waitingPage]}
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
          verses={state.result.verses}
          attribution={state.result.attribution}
          highlight={highlight}
          terms={terms}
          onOpenTerm={onOpenArticle ? (articleId) => onOpenArticle(articleId) : undefined}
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
    </ScrollView>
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
        <Pressable ref={closeRef} style={styles.closeRow} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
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

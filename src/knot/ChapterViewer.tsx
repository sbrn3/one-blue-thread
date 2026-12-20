import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Sheet } from '../ui/Sheet';
import { AccessibilityInfo, ActivityIndicator, findNodeHandle, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScriptureZone, type ChapterTermCue } from '../flow/ScriptureZone';
import { getHeadnote, headnoteRange, removeHeadnote, saveHeadnote, sealById, type Headnote, type SealRef } from '../headnote';
import { nextChapter, referenceLabel, type Place } from '../library/search';
import type { SqlDb } from '../log/db';
import { afterCommit, useHeadnoteEpoch } from '../state/headnoteEpoch';
import { makeReading, previewReadingChange, type ReadingChangePreview } from '../state/session';
import type { StudyProvider } from '../study';
import type { HistoryEntry } from './history';
import { resolveChapter, type ChapterResult, type TextProvider } from '../text/provider';
import { bookName } from '../text/canon';
import { ActionButton } from '../ui/controls';
import { HeadnoteEditor } from '../ui/HeadnoteEditor';
import { PassagePicker } from './PassagePicker';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  wrap: { backgroundColor: p.paper },
  close: { color: p.muted },
  headnote: { borderLeftColor: p.mark },
  headnoteText: { color: p.muted },
  title: { color: p.ink },
  spinner: p.accent,
  errorText: { color: p.muted },
  changeTitle: { color: p.ink },
  changeText: { color: p.muted },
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
}

type LoadState = { status: 'loading' } | { status: 'ready'; result: ChapterResult } | { status: 'error'; message: string };

type ReadingChange =
  | { step: 'idle' }
  | { step: 'confirm'; preview: Extract<ReadingChangePreview, { ok: true }> }
  | { step: 'saving' }
  | { step: 'done'; message: string }
  | { step: 'failed'; message: string };

function placeOf(r: ChapterReference): Place {
  return r.mode === 'history' ? { book: r.entry.book, chapter: r.entry.chapter } : { book: r.book, chapter: r.chapter };
}

/**
 * One chapter, as a page: loading, error and Retry around the chapter, the
 * notice that came with exactly these verses, linked dictionary terms and the
 * next chapter. A host owns its frame: the Library's page stack, reading
 * history's own stack, or the sheet below.
 */
export function ChapterPage({ reference, text, db, study, onOpenArticle, onNext, backRef }: ChapterPageProps) {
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
  // "Make this my reading": idle → confirm (with what it does) → saving → done or failed.
  const [change, setChange] = useState<ReadingChange>({ step: 'idle' });
  // A result belongs to the page that asked for it: one arriving after the page moved on is dropped.
  const changeKey = useRef(refKey);
  changeKey.current = refKey;
  useEffect(() => {
    setEditing(false);
    setPicking(false);
    setNarrowed(undefined);
    setChange({ step: 'idle' });
  }, [refKey]);
  const askToMakeReading = () => {
    const preview = previewReadingChange({ book, chapter });
    setChange(preview.ok ? { step: 'confirm', preview } : { step: 'failed', message: preview.message });
  };
  const confirmMakeReading = () => {
    if (change.step !== 'confirm') return;
    const { label, when } = change.preview;
    const key = refKey;
    setChange({ step: 'saving' });
    void makeReading({ book, chapter }, change.preview.token)
      .then((result) => {
        if (changeKey.current !== key) return;
        setChange(
          result.ok
            ? {
                step: 'done',
                message: when === 'today' ? `${label} is now today’s reading. It’s waiting on Read.` : `${label} opens on your next reading day.`,
              }
            : { step: 'failed', message: result.message },
        );
      })
      .catch(() => {
        if (changeKey.current !== key) return;
        setChange({ step: 'failed', message: `Couldn’t make ${label} your reading. Nothing was changed.` });
      });
  };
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

  // Each request keeps its own verses and notice; a late answer for an
  // earlier chapter is dropped.
  const request = useRef(0);
  const load = useCallback(() => {
    const mine = ++request.current;
    setState({ status: 'loading' });
    resolveChapter(text, book, chapter)
      .then((result) => {
        if (mine === request.current) setState({ status: 'ready', result });
      })
      .catch((e: unknown) => {
        if (mine === request.current) setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      });
  }, [text, book, chapter]);
  useEffect(load, [load]);

  const terms = useMemo<ChapterTermCue[] | undefined>(() => {
    if (!study || !onOpenArticle || state.status !== 'ready') return undefined;
    return study.termsForVerses(state.result.verses, 4).map((cue) => ({ ...cue, chapter }));
  }, [study, onOpenArticle, state, chapter]);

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
  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.page}>
      {headnote && (
        <View style={[styles.headnote, t?.headnote]}>
          <Text style={[styles.headnoteText, t?.headnoteText]}>{headnote.text}</Text>
          <ActionButton label="Edit headnote" variant="link" onPress={startEditing} style={styles.editLink} />
        </View>
      )}
      <Text style={[styles.title, t?.title]} accessibilityRole="header">
        {referenceLabel({ book, chapter })}
      </Text>
      {state.status === 'loading' && (
        <View style={styles.center}>
          <ActivityIndicator color={t?.spinner ?? tokens.color.thread} accessibilityLabel="Loading the chapter" />
        </View>
      )}
      {state.status === 'error' && (
        <View style={styles.center}>
          <Text style={[styles.errorText, t?.errorText]} accessibilityLiveRegion="polite">
            Couldn&apos;t load this chapter.
          </Text>
          <ActionButton label="Retry" onPress={load} />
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
        <View style={styles.change}>
          {change.step === 'idle' && <ActionButton label="Make this my reading" variant="secondary" onPress={askToMakeReading} />}
          {change.step === 'confirm' && (
            <>
              <Text style={[styles.changeTitle, t?.changeTitle]} accessibilityRole="header">
                {change.preview.when === 'today'
                  ? `Make ${change.preview.label} today’s reading?`
                  : `Make ${change.preview.label} your next reading?`}
              </Text>
              {change.preview.effects.map((line) => (
                <Text key={line} style={[styles.changeText, t?.changeText]}>
                  {line}
                </Text>
              ))}
              <ActionButton
                label={change.preview.when === 'today' ? 'Read it today' : 'Read it next'}
                onPress={confirmMakeReading}
              />
              <ActionButton label="Cancel" variant="link" onPress={() => setChange({ step: 'idle' })} />
            </>
          )}
          {change.step === 'saving' && <ActionButton label="Changing the reading" onPress={() => undefined} busy disabled />}
          {(change.step === 'done' || change.step === 'failed') && (
            <>
              <Text style={[styles.changeText, t?.changeText]} accessibilityLiveRegion="polite">
                {change.message}
              </Text>
              {change.step === 'failed' ? <ActionButton label="Try again" variant="link" onPress={askToMakeReading} /> : null}
            </>
          )}
        </View>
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
  center: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 40,
  },
  errorText: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    color: tokens.color.ink60,
  },
  next: { alignSelf: 'center', marginTop: tokens.space[6] },
  change: { alignItems: 'center', gap: tokens.space[2], marginTop: tokens.space[6], paddingHorizontal: 32 },
  changeTitle: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 16,
    color: tokens.color.ink,
    textAlign: 'center',
  },
  changeText: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    lineHeight: 20,
    color: tokens.color.ink60,
    textAlign: 'center',
  },
});

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  bookmarkFor,
  notesForChapter,
  removeBookmark,
  restoreBookmark,
  saveBookmark,
  type EntryRef,
} from '../library/entries';
import type { Services } from '../services';
import { afterCommit, useHeadnoteEpoch } from '../state/headnoteEpoch';
import { useMemoryEpoch } from '../state/memoryEpoch';
import type { StudyResource, VerseLookup } from '../study/types';
import { hasStudyNote, nextNoted, sheetNotes } from '../study/verseNotes';
import type { VerseNote } from '../study/VerseContextSheet';
import type { Verse } from '../text/provider';
import { sameVerse, type VerseId } from './readingPlace';

// study-notes S01: the verse sheet's state and actions, moved out of Flow
// unchanged in behaviour (interface-audit S12, memory-one-tap, save-merge S02).
// Chapter-qualified throughout: a merged portion repeats verse numbers. Flow
// keeps the writing sheet; this hands it the verse or range (contextRef).

type VerseStatus = { text: string; undo?: () => void };

/** The status to show: only the one made on the verse or range the sheet shows now. */
export function statusFor<S>(state: { key: string; status: S } | null, key: string): S | null {
  return state && key !== '' && state.key === key ? state.status : null;
}

export interface VerseStudyInputs {
  db: Services['db'];
  study?: Services['study'];
  memory?: Services['memory'];
  today: string;
  /** The sitting's verses, in reading order. */
  verses: Verse[];
  /** A new chapter or portion closes the sheet. A Memory change does not. */
  resetKey: string;
  /** Closing returns focus to the verse that opened the sheet. */
  onFocusVerse: (id: VerseId) => void;
}

export function useVerseStudy({ db, study, memory, today, verses, resetKey, onFocusVerse }: VerseStudyInputs) {
  const [contextVerse, setContextVerse] = useState<VerseId | null>(null);
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);
  const [rangeAnchor, setRangeAnchor] = useState<VerseId | null>(null);
  const [rangePreview, setRangePreview] = useState<{ chapter: number; start: number; end: number } | null>(null);
  // The sheet on its verse page (docked over the live page) or on a full page that blocks it.
  const [docked, setDocked] = useState(true);
  // study-notes S02 (device check B06): a status belongs to the verse or range it was
  // made on. Any change of verse (a tap, an arrow, following) hides it at once.
  const [statusState, setStatusState] = useState<{ key: string; status: VerseStatus } | null>(null);
  const statusKey = useRef('');
  const setVerseStatus = useCallback((status: VerseStatus | null) => {
    setStatusState(status ? { key: statusKey.current, status } : null);
  }, []);
  const [entriesEpoch, setEntriesEpoch] = useState(0);
  const memoryEpoch = useMemoryEpoch((st) => st.epoch);
  const bumpMemory = useMemoryEpoch((st) => st.bump);
  const headnoteEpoch = useHeadnoteEpoch((st) => st.epoch);

  useEffect(() => {
    setContextVerse(null);
    setActiveArticleId(null);
    setRangeAnchor(null);
    setRangePreview(null);
    setDocked(true);
    setVerseStatus(null);
  }, [resetKey]);

  // The verse, or the selected range's verses, in verse order.
  const targets = useMemo<VerseLookup[]>(() => {
    if (contextVerse === null) return [];
    if (rangePreview && rangePreview.chapter === contextVerse.chapter) {
      const out: VerseLookup[] = [];
      for (let n = rangePreview.start; n <= rangePreview.end; n++) out.push({ book: contextVerse.book, chapter: rangePreview.chapter, verse: n });
      return out;
    }
    return [{ book: contextVerse.book, chapter: contextVerse.chapter, verse: contextVerse.verse }];
  }, [contextVerse, rangePreview]);
  const targetsKey = targets.map((v) => `${v.chapter}:${v.verse}`).join(',');
  // For a range, each verse's lookups one after another (sheetNotes merges them by id).
  const resources = useMemo<StudyResource[]>(
    () => (study ? targets.flatMap((v) => study.resourcesForVerse(v)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contextVerse?.book, targetsKey, study],
  );
  const notes = useMemo(() => sheetNotes(resources, targets), [resources, targets]);
  const bookResources = useMemo(
    () => (contextVerse && study ? study.bookResources(contextVerse.book) : []),
    [contextVerse?.book, study], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const related = useMemo(() => {
    if (contextVerse === null || !study) return [];
    return study
      .termsForVerses(verses.filter((verse) => sameVerse(verse, contextVerse)), 4)
      .map((cue) => study.article(cue.articleId))
      .filter((article): article is NonNullable<typeof article> => article !== null);
  }, [contextVerse, verses, study]);
  // "Next note: verse 44", only when nothing covers the verse; read in reading order.
  const nextNote = useMemo(() => {
    if (contextVerse === null || !study || rangePreview || notes.lead.length > 0) return null;
    return nextNoted(contextVerse, verses, (v) => hasStudyNote(study.resourcesForVerse(v)));
  }, [contextVerse, rangePreview, notes, verses, study]);

  const handleOpenVerse = useCallback((id: VerseId) => {
    setActiveArticleId(null);
    setDocked(true);
    setContextVerse(id);
  }, []);
  const handleOpenTerm = useCallback((articleId: string, id: VerseId) => {
    setActiveArticleId(articleId);
    setDocked(false);
    setContextVerse(id);
  }, []);
  // Closing returns focus to the verse that opened the sheet. The reading
  // anchor is never moved: the page stays where the reader left it.
  const dismissContext = useCallback(
    (returnVerse: VerseId | null, preserveRange = false) => {
      setContextVerse(null);
      setActiveArticleId(null);
      setRangePreview(null);
      setVerseStatus(null);
      if (!preserveRange) setRangeAnchor(null);
      if (returnVerse !== null) setTimeout(() => onFocusVerse(returnVerse), 100);
    },
    [onFocusVerse],
  );

  const contextRef = useMemo<EntryRef | null>(() => {
    if (contextVerse === null) return null;
    if (rangePreview && rangePreview.chapter === contextVerse.chapter) {
      return { book: contextVerse.book, chapter: rangePreview.chapter, verseStart: rangePreview.start, verseEnd: rangePreview.end };
    }
    return { book: contextVerse.book, chapter: contextVerse.chapter, verseStart: contextVerse.verse, verseEnd: contextVerse.verse };
  }, [contextVerse, rangePreview]);
  const refKey = contextRef ? `${contextRef.chapter}:${contextRef.verseStart}-${contextRef.verseEnd}` : '';
  statusKey.current = refKey;
  const verseStatus = statusFor(statusState, refKey);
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
      memory !== undefined &&
      memory.learned().some(
        (p) => p.book === contextRef.book && p.chapter === contextRef.chapter && p.verse_start === contextRef.verseStart && p.verse_end === contextRef.verseEnd,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memory, contextRef, memoryEpoch],
  );
  // Add to Memory, after the sheet's own preview. A leftover unpromoted row of
  // the same range is learned in place rather than duplicated.
  const handleAddToMemory = useCallback(() => {
    if (!contextRef || !memory) return;
    const result = memory.add(contextRef, today);
    if (!result.ok) {
      setVerseStatus({ text: result.reason === 'duplicate' ? 'Already in Memory.' : 'Not added. Try again.' });
      return;
    }
    bumpMemory();
    // Undo only a passage this tap created: one learned from an earlier mark stays.
    const { id } = result;
    setVerseStatus({
      text: 'Added to Memory.',
      undo: result.created
        ? () => {
            memory.remove(id);
            bumpMemory();
            setVerseStatus({ text: 'Removed from Memory.' });
          }
        : undefined,
    });
  }, [contextRef, memory, today, bumpMemory]);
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
  const handleSelectPassage = useCallback(() => {
    if (contextVerse !== null) setRangeAnchor(contextVerse);
    dismissContext(contextVerse, true);
  }, [contextVerse, dismissContext]);
  const handleSelectEndpoint = useCallback(
    (id: VerseId) => {
      // A passage is one chapter: only the anchor's chapter can end it.
      if (rangeAnchor === null || id.book !== rangeAnchor.book || id.chapter !== rangeAnchor.chapter) return;
      setRangePreview({ chapter: id.chapter, start: Math.min(rangeAnchor.verse, id.verse), end: Math.max(rangeAnchor.verse, id.verse) });
      setDocked(true);
      setContextVerse(id);
    },
    [rangeAnchor],
  );

  return {
    contextVerse,
    activeArticleId,
    rangeAnchor,
    setRangeAnchor,
    rangePreview,
    docked,
    setDocked,
    resources,
    notes,
    bookResources,
    related,
    nextNote,
    verseStatus,
    entriesEpoch,
    contextRef,
    contextBookmarked,
    contextNotes,
    contextInMemory,
    handleOpenVerse,
    handleOpenTerm,
    dismissContext,
    handleAddToMemory,
    handleToggleBookmark,
    handleSelectPassage,
    handleSelectEndpoint,
  };
}

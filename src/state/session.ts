import { create } from 'zustand';
import { deriveDayRow, meta } from '../log/log';
import type { Log } from '../log/log';
import type { SqlDb } from '../log/db';
import type { AppEvent } from '../log/types';
import { daysBetweenInclusive, logicalDate } from '../log/time';
import { bookName, CANON, chapterBookName, nextBook } from '../text/canon';
import { bundledChapterCount } from '../text';
import type { ChapterSource, TextProvider } from '../text/provider';
import type { Verse } from '../text/provider';
import {
  buildDailyPortion,
  layoutChapter,
  legacyPosition,
  parseSittingLength,
  SITTING_SIZES,
  type DailyPortion,
  type Sitting,
  type SittingLength,
} from '../text/sittings';

// §04 — one book at a time. Onboarding (§05) requires picking both a
// current book and a next one before it can complete, so by the time
// this ever runs, current_book/next_book are already set — the
// Genesis/canon-order fallbacks below are a defensive backstop for
// onboarding-bypassed states (tests), not the primary path.
//
// interface-audit S14 — the cursor in meta is always the NEXT reading. On a
// sealed day the screen keeps the reading that was sealed (read back from
// today's seal event), and only the next logical day opens the cursor. A
// seal commits its event, the day row and the next cursor in one transaction.

export type SessionStatus = 'loading' | 'ready' | 'error';

/** A chapter to read: the target of "Make this my reading". */
export interface ReadingTarget {
  book: string;
  chapter: number;
}

/** meta key for a reading staged for the next logical day: JSON { book, chapter, stagedOn }. */
export const PENDING_READING_KEY = 'pending_reading';

export type SealFailure = 'busy' | 'not-ready' | 'stale-day' | 'stale-reading' | 'already-sealed' | 'day-changed' | 'failed';
export type SealResult = { ok: true; finishedBook: string | null } | { ok: false; reason: SealFailure; message: string };

const SEAL_MESSAGES: Record<SealFailure, string> = {
  busy: 'Already sealing.',
  'not-ready': 'Today’s reading isn’t ready yet. Try again in a moment.',
  'stale-day': 'A new day has begun, so today’s reading is reloading. Nothing was sealed.',
  'stale-reading': 'The reading on screen changed. Nothing was sealed; seal again when you’re ready.',
  'already-sealed': 'Today is already sealed.',
  'day-changed': 'It’s past 4 AM, so a new day has begun. Nothing was sealed.',
  failed: 'Couldn’t seal. Nothing was saved, so you can try again.',
};

export interface SessionState {
  status: SessionStatus;
  /** Bounded, allowlist-free message for the last failed load — cleared on success. */
  error: string | null;
  /** The logical day this reading was loaded for; null before the first load. */
  day: string | null;
  book: string;
  chapter: number;
  sittingIndex: number;
  sittings: Sitting[];
  /** WEB-canon chapter numbers merged into today's portion (§21.2) — length 1 unless a short chapter merged forward. */
  portionChapters: number[];
  /** Source and notice of each portion chapter, parallel to portionChapters (S05). Kept as-is when a reload fails or goes stale. */
  portionSources: ChapterSource[];
  /** `book:chapter:sitting:first-last` of the reading on screen — a seal must name it, so a re-split changes it. */
  readingId: string;
  sealedToday: boolean;
  /** A seal is being committed. */
  sealing: boolean;
  /** "Make this my reading" is loading today's replacement. */
  changing: boolean;
  /** A reading staged for the next logical day, shown until it opens. */
  pendingReading: ReadingTarget | null;
  /** Every distinct notice in today's portion, joined. Per-chapter notices live in portionSources. */
  attribution: string | null;
  daysInBook: number;
  /** Where the reading on screen's book began (its cloth's first day), for the journal (S14). */
  startedOn: string;
  /** The book today's seal finished, kept for the whole sealed day (S14). */
  justFinishedBook: string | null;
  /** True whenever the queue is empty — persists across sessions until the user actually picks (§04). */
  nextBookNeeded: boolean;

  /**
   * `observe` (page-transitions S04) hears the load's real steps, read-only:
   * finding on entry, opening once the cursor is known, preparing once this
   * load's nonempty portion has resolved. Ready and error stay with `status`.
   */
  load(db: SqlDb, log: Log, text: TextProvider, today: string, observe?: LoadObserver): Promise<void>;
  /** Seals the reading on screen once. Pass `expected` from the screen so a reading that changed underneath is refused. */
  seal(db: SqlDb, log: Log, text: TextProvider, today: string, expected?: { readingId: string }): Promise<SealResult>;
  pickNextBook(db: SqlDb, bookId: string): void;
}

/** A load's real steps, in order (page-transitions S04). Ready and error are `status`. */
export type LoadStage = 'finding' | 'opening' | 'preparing';
export type LoadObserver = (stage: LoadStage) => void;

/**
 * Tell the observer a step, only while this load is still the newest one. A
 * throwing observer is the drawing's problem, never the load's: it is swallowed.
 */
function tell(observe: LoadObserver | undefined, generation: number, stage: LoadStage): void {
  if (!observe || generation !== loadGeneration) return;
  try {
    observe(stage);
  } catch {
    // decoration only: the reading loads whatever the observer does
  }
}

function loadPortion(text: TextProvider, book: string, chapter: number): Promise<DailyPortion> {
  return buildDailyPortion(text, book, chapter);
}

/** The reader's sitting size in verses (match-the-mockup S01). */
function sittingSize(db: SqlDb): number {
  return SITTING_SIZES[parseSittingLength(meta.get(db, 'sitting_length'))];
}

/** Settings → Reading → Sitting length. The caller reloads the session, which re-splits the unread rest. */
export function setSittingLength(db: SqlDb, v: SittingLength): void {
  meta.set(db, 'sitting_length', parseSittingLength(v));
}

/** A whole verse number of this chapter, or null. */
function verseIn(verses: Verse[], raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN;
  return Number.isInteger(n) && verses.some((v) => v.verse === n) ? n : null;
}

/** The portion's notices, from its own chapter results — never from the provider's mutable last-used state. */
function portionAttribution(sources: ChapterSource[]): string | null {
  const notices = [...new Set(sources.map((s) => s.attribution).filter((a): a is string => a !== null))];
  return notices.length > 0 ? notices.join('\n') : null;
}

function readingIdOf(book: string, chapter: number, sitting: number, verses: Sitting | undefined): string {
  const first = verses?.[0]?.verse ?? '';
  const last = verses?.[verses.length - 1]?.verse ?? '';
  return `${book}:${chapter}:${sitting}:${first}-${last}`;
}

function labelOf(t: ReadingTarget): string {
  return `${chapterBookName(t.book)} ${t.chapter}`;
}

function isTarget(t: { book?: unknown; chapter?: unknown }): t is ReadingTarget {
  return (
    typeof t.book === 'string' &&
    CANON.some((b) => b.id === t.book) &&
    typeof t.chapter === 'number' &&
    Number.isInteger(t.chapter) &&
    t.chapter >= 1 &&
    t.chapter <= bundledChapterCount(t.book)
  );
}

interface StagedReading extends ReadingTarget {
  stagedOn: string;
}

/** The staged next reading, or null when there is none or it is damaged (then it is ignored). */
function readPending(db: SqlDb): StagedReading | null {
  const raw = meta.get(db, PENDING_READING_KEY);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { book?: unknown; chapter?: unknown; stagedOn?: unknown };
    const stagedOn = v.stagedOn;
    if (!isTarget(v) || typeof stagedOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(stagedOn)) return null;
    return { book: v.book, chapter: v.chapter, stagedOn };
  } catch {
    return null;
  }
}

function lastOf(events: AppEvent[], type: AppEvent['type']): AppEvent | null {
  for (let i = events.length - 1; i >= 0; i--) if (events[i].type === type) return events[i];
  return null;
}

/** Where a book's reading began: its latest book_start before `beforeId`, or `fallback`. */
function startedOn(db: SqlDb, book: string, beforeId: number, fallback: string): string {
  const r = db.get<{ local_date: string }>(
    `SELECT local_date FROM events WHERE type = 'book_start' AND book = ? AND id < ? ORDER BY id DESC LIMIT 1`,
    [book, beforeId],
  );
  return r?.local_date ?? fallback;
}

/**
 * Points the cursor at `target` (no transaction of its own). A new book starts
 * today with a book_start; a queued book it uses is taken off the queue (the
 * preview disclosed it). Events and days are never touched: history stays.
 */
function commitTarget(db: SqlDb, log: Log, target: ReadingTarget, today: string): void {
  const current = meta.get(db, 'current_book');
  meta.set(db, 'current_book', target.book);
  meta.set(db, 'current_chapter', String(target.chapter));
  meta.set(db, 'current_sitting', '0');
  meta.set(db, 'current_verse', '');
  if (current !== target.book) {
    meta.set(db, 'book_started_local_date', today);
    log.write({ type: 'book_start', book: target.book, chapter: target.chapter });
  }
  if (meta.get(db, 'next_book') === target.book) meta.set(db, 'next_book', '');
  meta.set(db, PENDING_READING_KEY, '');
}

class DayChanged extends Error {}

// Guards overlapping load()/retry calls: a load only commits if it is still
// the most recently started one when its await resolves, so a slow first
// attempt can never clobber a faster retry that superseded it.
let loadGeneration = 0;

// The services the reading was last loaded with, so "Make this my reading"
// can run from a page that holds no log (the Library, history). Set by load().
let bound: { db: SqlDb; log: Log; text: TextProvider } | null = null;

export const useSession = create<SessionState>((set, get) => ({
  status: 'loading',
  error: null,
  day: null,
  book: CANON[0].id,
  chapter: 1,
  sittingIndex: 0,
  sittings: [],
  portionChapters: [],
  portionSources: [],
  readingId: '',
  sealedToday: false,
  sealing: false,
  changing: false,
  pendingReading: null,
  attribution: null,
  daysInBook: 1,
  startedOn: '',
  justFinishedBook: null,
  nextBookNeeded: false,

  async load(db, log, text, today, observe) {
    const generation = ++loadGeneration;
    bound = { db, log, text };
    set({ status: 'loading', error: null });
    tell(observe, generation, 'finding');

    // S14 — a sealed day keeps the reading it sealed: the latest seal today.
    const todays = log.eventsOn(today);
    const seal = lastOf(todays, 'seal');
    const sealedToday = seal !== null || log.daysBetween(today, today)[0]?.sealed === 1;
    const sealed = seal?.book && seal.chapter != null ? seal : null;
    const staged = readPending(db);
    const applying = !sealedToday && staged && staged.stagedOn < today ? staged : null;

    // §05 onboarding-bypassed backstop (see module comment above) — staged in
    // memory only; committed to meta/the log below, and only after the
    // portion actually loads, so a rejected load leaves no book_start behind.
    const isFirstEver = !sealed && !applying && meta.get(db, 'current_book') === null;
    let book: string;
    let chapter: number;
    let sittingIndex: number;
    if (sealed) {
      book = sealed.book as string;
      chapter = sealed.chapter as number;
      sittingIndex = sealed.sitting ?? 0;
    } else if (applying) {
      ({ book, chapter } = applying);
      sittingIndex = 0;
    } else {
      book = isFirstEver ? CANON[0].id : (meta.get(db, 'current_book') as string);
      chapter = isFirstEver ? 1 : Number(meta.get(db, 'current_chapter') ?? '1');
      sittingIndex = isFirstEver ? 0 : Number(meta.get(db, 'current_sitting') ?? '0');
    }

    let verses: Verse[];
    let chapters: number[];
    let chapterSources: ChapterSource[];
    tell(observe, generation, 'opening');
    try {
      const portion = await loadPortion(text, book, chapter);
      ({ chapters, chapterSources } = portion);
      verses = portion.sittings.flat();
    } catch (e) {
      if (generation !== loadGeneration) return; // superseded by a newer load()/retry
      set({ status: 'error', error: (e instanceof Error ? e.message : String(e)).slice(0, 300) });
      return;
    }
    if (generation !== loadGeneration) return; // superseded by a newer load()/retry
    if (verses.length > 0) tell(observe, generation, 'preparing');

    // match-the-mockup S01 — lay the chapter out around the reader's verse.
    const size = sittingSize(db);
    const firstVerse = verses[0]?.verse ?? 1;
    let done = Number.isInteger(sittingIndex) && sittingIndex > 0 ? sittingIndex : 0;
    let fromVerse = firstVerse;
    let sealedTo: number | undefined;
    let recordPlace = false;
    if (sealed) {
      // A sealed day keeps the range it sealed, whatever the length is now.
      const f = verseIn(verses, sealed.verse_first);
      const l = verseIn(verses, sealed.verse_last);
      if (f !== null && l !== null) {
        fromVerse = f;
        sealedTo = l;
      } else {
        done = 0; // an older seal with no range: show the chapter from its start
      }
    } else if (!applying && !isFirstEver) {
      const recorded = verseIn(verses, meta.get(db, 'current_verse'));
      if (recorded !== null) {
        fromVerse = recorded;
      } else if (done > 0) {
        // The legacy upgrade rule: after the latest seal of this chapter, else restart it.
        const last = db.get<{ verse_last: number | null }>(
          `SELECT verse_last FROM events WHERE type = 'seal' AND book = ? AND chapter = ? ORDER BY id DESC LIMIT 1`,
          [book, chapter],
        );
        const legacy = legacyPosition(last ? { verse_last: last.verse_last } : null, verses);
        if (legacy === null) done = 0;
        fromVerse = legacy ?? firstVerse;
        recordPlace = true;
      }
    } else {
      done = 0;
    }
    const laid = layoutChapter(verses, size, done, fromVerse, sealedTo);
    const sittings = laid.sittings;
    if (recordPlace) {
      meta.set(db, 'current_verse', String(fromVerse));
      meta.set(db, 'current_sitting', String(laid.index));
    }

    if (isFirstEver) {
      meta.set(db, 'current_book', book);
      meta.set(db, 'current_chapter', String(chapter));
      meta.set(db, 'current_sitting', String(sittingIndex));
      meta.set(db, 'book_started_local_date', today);
      log.write({ type: 'book_start', book, chapter });
    }
    if (applying) {
      // The reading chosen yesterday opens today, once its chapter has loaded.
      try {
        db.tx(() => commitTarget(db, log, applying, today));
      } catch (e) {
        set({ status: 'error', error: (e instanceof Error ? e.message : String(e)).slice(0, 300) });
        return;
      }
    }

    const clampedIndex = sealed && sealedTo === undefined
      ? Math.max(0, Math.min(sittingIndex, sittings.length - 1))
      : laid.index;
    const finish = sealed ? lastOf(todays, 'book_finish') : null;
    const justFinishedBook = finish && sealed && finish.id > sealed.id && finish.book === sealed.book ? sealed.book : null;
    const metaStart = meta.get(db, 'book_started_local_date') ?? today;
    const bookStarted =
      sealed && (justFinishedBook || meta.get(db, 'current_book') !== book) ? startedOn(db, book, sealed.id, today) : metaStart;
    const pending = readPending(db);

    set({
      status: 'ready',
      error: null,
      day: today,
      book,
      chapter,
      sittingIndex: clampedIndex,
      sittings,
      portionChapters: chapters,
      portionSources: chapterSources,
      readingId: readingIdOf(book, chapter, clampedIndex, sittings[clampedIndex]),
      sealedToday,
      attribution: portionAttribution(chapterSources),
      daysInBook: daysBetweenInclusive(bookStarted, today),
      startedOn: bookStarted,
      justFinishedBook,
      nextBookNeeded: !meta.get(db, 'next_book'),
      pendingReading: pending ? { book: pending.book, chapter: pending.chapter } : null,
    });
  },

  async seal(db, log, text, today, expected) {
    const s = get();
    const refuse = (reason: SealFailure): SealResult => ({ ok: false, reason, message: SEAL_MESSAGES[reason] });
    // Validate before any write: one seal in flight, for the loaded day and the reading on screen, once a day.
    if (s.sealing) return refuse('busy');
    if (s.status !== 'ready' || s.changing) return refuse('not-ready');
    if (s.day !== today) return refuse('stale-day');
    if (expected && expected.readingId !== s.readingId) return refuse('stale-reading');
    if (s.sealedToday || log.eventsOn(today).some((e) => e.type === 'seal')) {
      set({ sealedToday: true });
      return refuse('already-sealed');
    }

    const { book, chapter, sittingIndex, sittings, portionChapters } = s;
    const versesInSitting = sittings[sittingIndex]?.length ?? 0;
    // The verses of the session chapter actually read — the next-day probe
    // may only ask about these (recall-cloze-ladder).
    const readNums = (sittings[sittingIndex] ?? []).filter((v) => v.chapter === chapter).map((v) => v.verse);
    set({ sealing: true });

    let finishedBook: string | null = null;
    let staged: StagedReading | null = null;
    try {
      db.tx(() => {
        log.write({
          type: 'seal',
          book,
          chapter,
          sitting: sittingIndex,
          before_nudge: 1, // no nudge system yet — always "before" until W6b
          verses_count: versesInSitting,
          ...(readNums.length > 0 ? { verse_first: Math.min(...readNums), verse_last: Math.max(...readNums) } : {}),
        });
        // The 4 AM race: the writer stamps the clock's logical day. A seal that
        // lands on another day than the one on screen is rolled back whole.
        if (!log.eventsOn(today).some((e) => e.type === 'seal')) throw new DayChanged();
        deriveDayRow(db, log, today);

        let nextChapter = chapter;
        let nextSittingIndex = sittingIndex;
        let nextVerse = '';
        let nextBookId = book;
        let bookStarted = meta.get(db, 'book_started_local_date') ?? today;
        finishedBook = null;
        staged = null;

        if (sittingIndex + 1 < sittings.length) {
          nextSittingIndex = sittingIndex + 1;
          // The place is the next sitting's first verse, so a later re-split resumes exactly there.
          nextVerse = String(sittings[nextSittingIndex]?.[0]?.verse ?? '');
        } else {
          const totalChapters = bundledChapterCount(book);
          // §21.2 — advance past every chapter merged into today's portion,
          // not just the one it started on (a merge-forward day may have
          // pulled in several short chapters at once).
          const lastMergedChapter = portionChapters[portionChapters.length - 1] ?? chapter;
          if (lastMergedChapter < totalChapters) {
            nextChapter = lastMergedChapter + 1;
            nextSittingIndex = 0;
          } else {
            log.write({ type: 'book_finish', book, chapter: lastMergedChapter });
            finishedBook = book;
            staged = readPending(db);
          }
          if (finishedBook && staged) {
            // A reading chosen for the next day opens instead of the queue
            // (S14): the queued book stays queued, and starts only when it
            // actually starts. A reread of the finished book starts afresh.
            commitTarget(db, log, staged, today);
            if (staged.book === book) {
              meta.set(db, 'book_started_local_date', today);
              log.write({ type: 'book_start', book, chapter: staged.chapter });
            }
            return;
          }
          if (finishedBook) {
            // §05 onboarding queues the next book one deep; consume it
            // here. Canon order is only a defensive fallback for the
            // onboarding-bypassed case (see module comment above) — it is
            // NOT re-applied automatically after this: the queue is left
            // empty and nextBookNeeded is set, so the user picks the next
            // one themselves (§04) instead of the app silently choosing.
            const queued = meta.get(db, 'next_book');
            const next = queued || nextBook(book)?.id || null;
            nextBookId = next ?? book; // stays on the last book if the canon is exhausted
            nextChapter = 1;
            nextSittingIndex = 0;
            bookStarted = today;
            meta.set(db, 'next_book', ''); // consumed — the queue is empty until the user re-fills it
            if (next) log.write({ type: 'book_start', book: nextBookId, chapter: 1 });
          }
        }

        meta.set(db, 'current_book', nextBookId);
        meta.set(db, 'current_chapter', String(nextChapter));
        meta.set(db, 'current_sitting', String(nextSittingIndex));
        meta.set(db, 'current_verse', nextVerse);
        meta.set(db, 'book_started_local_date', bookStarted);
      });
    } catch (e) {
      set({ sealing: false });
      return refuse(e instanceof DayChanged ? 'day-changed' : 'failed');
    }

    set({
      sealing: false,
      sealedToday: true,
      justFinishedBook: finishedBook,
      nextBookNeeded: finishedBook !== null ? !meta.get(db, 'next_book') : get().nextBookNeeded,
    });
    return { ok: true, finishedBook };
  },

  pickNextBook(db, bookId) {
    meta.set(db, 'next_book', bookId);
    set({ nextBookNeeded: false });
  },
}));

// ── "Make this my reading" (interface-audit S14) ───────────────────────────

export type ReadingChangePreview =
  | {
      ok: true;
      /** 'today' replaces today's unstarted reading; 'next' stages it for the next logical day. */
      when: 'today' | 'next';
      label: string;
      /** Plain lines saying everything the change does, the queue included. */
      effects: string[];
      /** Echo to makeReading: refused if anything it was based on has changed. */
      token: string;
    }
  | { ok: false; message: string };

export type ReadingChangeResult = { ok: true; when: 'today' | 'next' } | { ok: false; message: string };

// The clock the log stamps with, so a preview knows when 4 AM has passed. Tests set it.
let clockNow: () => number = Date.now;
export function setSessionClock(now: () => number): void {
  clockNow = now;
}

/** False on the sealed day itself: the sealed reading stays on screen, and is not read again into the log (S14). */
export function readingLoggable(s: Pick<SessionState, 'sealedToday' | 'day'>, today: string): boolean {
  return !(s.sealedToday && s.day === today);
}

/** What would open after today's reading if it were sealed: its next sitting, next chapter or the next book. */
function nextAfterToday(s: SessionState, db: SqlDb): { target: ReadingTarget; label: string; queuedBook: string | null } {
  if (s.sittingIndex + 1 < s.sittings.length) {
    return {
      target: { book: s.book, chapter: s.chapter },
      label: `${labelOf(s)}, sitting ${s.sittingIndex + 2}`,
      queuedBook: null,
    };
  }
  const last = s.portionChapters[s.portionChapters.length - 1] ?? s.chapter;
  if (last < bundledChapterCount(s.book)) {
    const target = { book: s.book, chapter: last + 1 };
    return { target, label: labelOf(target), queuedBook: null };
  }
  const queued = meta.get(db, 'next_book') || null;
  const target = { book: queued ?? nextBook(s.book)?.id ?? s.book, chapter: 1 };
  return { target, label: labelOf(target), queuedBook: queued };
}

/**
 * True when today's seal finished a book and started the queued one, which a
 * staged choice would otherwise push out of the queue: it goes back in.
 */
function requeuesOnStage(s: SessionState, db: SqlDb, target: ReadingTarget): string | null {
  const cursorBook = meta.get(db, 'current_book');
  if (!s.sealedToday || !s.justFinishedBook || !cursorBook || cursorBook === target.book) return null;
  if (meta.get(db, 'next_book') || meta.get(db, 'current_chapter') !== '1' || meta.get(db, 'current_sitting') !== '0') return null;
  return cursorBook;
}

function assess(target: ReadingTarget): ReadingChangePreview {
  const s = useSession.getState();
  if (!bound || s.status !== 'ready' || !s.day) {
    return { ok: false, message: 'Today’s reading isn’t open yet. Try again in a moment.' };
  }
  if (logicalDate(clockNow()) !== s.day) {
    return { ok: false, message: 'A new day has begun, so today’s reading is reloading. Nothing was changed.' };
  }
  if (!isTarget(target)) return { ok: false, message: 'That chapter isn’t in this Bible.' };
  const { db, log } = bound;
  const label = labelOf(target);
  // Before any reading_start the day is still open; once started or sealed, the change waits for the next day.
  const begun = s.sealedToday || log.eventsOn(s.day).some((e) => e.type === 'reading_start' || e.type === 'seal');
  const when = begun ? 'next' : 'today';
  const pending = readPending(db);
  const current = { book: s.book, chapter: s.chapter };
  const cursorBook = meta.get(db, 'current_book');
  const cursor = cursorBook ? { book: cursorBook, chapter: Number(meta.get(db, 'current_chapter') ?? '1') } : null;
  const same = (a: ReadingTarget | null) => !!a && a.book === target.book && a.chapter === target.chapter;

  if (when === 'today' && same(current)) return { ok: false, message: `${label} is already today’s reading.` };
  if (when === 'next' && (same(pending) || (!pending && s.sealedToday && same(cursor)))) {
    return { ok: false, message: `${label} is already your next reading.` };
  }

  const effects: string[] = [];
  if (when === 'today') {
    effects.push(`Today’s reading becomes ${label} instead of ${labelOf(current)}.`);
  } else {
    effects.push(
      s.sealedToday
        ? `Today is sealed, so ${label} opens on your next reading day.`
        : `You’ve started today’s reading, so it stays as it is. ${label} opens on your next reading day.`,
    );
    if (pending) effects.push(`It replaces your earlier choice, ${labelOf(pending)}.`);
    else if (cursor && s.sealedToday) effects.push(`It replaces ${labelOf(cursor)}, which was next.`);
    else {
      const after = nextAfterToday(s, db);
      effects.push(`It replaces ${after.label}, which would have come next.`);
      if (after.queuedBook && after.queuedBook !== target.book) effects.push(`${bookName(after.queuedBook)} stays queued.`);
    }
    const requeued = requeuesOnStage(s, db, target);
    if (requeued) effects.push(`${bookName(requeued)} goes back in the queue.`);
  }
  const leaving = cursorBook ?? s.book;
  if (leaving !== target.book) effects.push(`${bookName(leaving)} stops where it is. Your readings of it stay in your history.`);
  const queued = meta.get(db, 'next_book');
  if (queued === target.book) effects.push(`${bookName(queued)} was queued next. This takes it off the queue.`);

  const token = JSON.stringify([s.day, s.readingId, begun, pending, cursor, queued, target.book, target.chapter]);
  return { ok: true, when, label, effects, token };
}

/** What making `target` the reading would do, said before anything is written. */
export function previewReadingChange(target: ReadingTarget): ReadingChangePreview {
  const s = useSession.getState();
  if (s.sealing || s.changing) return { ok: false, message: 'Today’s reading is being saved. Try again in a moment.' };
  return assess(target);
}

/**
 * Makes `target` the reading, as previewed. Refused, with nothing written, if
 * the preview's token no longer matches. Today's replacement is written only
 * after its chapter has loaded; a staged one is a single meta write.
 */
export async function makeReading(target: ReadingTarget, token: string): Promise<ReadingChangeResult> {
  const changed = { ok: false as const, message: 'Today’s reading changed while you were choosing. Nothing was changed.' };
  const preview = previewReadingChange(target);
  if (!preview.ok) return { ok: false, message: preview.message };
  if (preview.token !== token || !bound) return changed;
  const { db, log, text } = bound;
  const day = useSession.getState().day as string;
  const failed = { ok: false as const, message: `Couldn’t make ${preview.label} your reading. Nothing was changed.` };

  if (preview.when === 'next') {
    const requeued = requeuesOnStage(useSession.getState(), db, target);
    try {
      db.tx(() => {
        meta.set(db, PENDING_READING_KEY, JSON.stringify({ book: target.book, chapter: target.chapter, stagedOn: day }));
        if (requeued) meta.set(db, 'next_book', requeued); // disclosed: the queued book is never lost
      });
    } catch {
      return failed;
    }
    useSession.setState({
      pendingReading: { book: target.book, chapter: target.chapter },
      nextBookNeeded: !meta.get(db, 'next_book'),
    });
    return { ok: true, when: 'next' };
  }

  const generation = ++loadGeneration;
  useSession.setState({ changing: true });
  let portion: DailyPortion;
  try {
    portion = await loadPortion(text, target.book, target.chapter);
  } catch {
    useSession.setState({ changing: false });
    return { ok: false, message: `Couldn’t open ${preview.label}. Nothing was changed.` };
  }
  // Nothing may have started, sealed or reloaded while the chapter loaded.
  const again = assess(target);
  if (generation !== loadGeneration || !again.ok || again.token !== token) {
    useSession.setState({ changing: false });
    return changed;
  }
  try {
    db.tx(() => commitTarget(db, log, target, day));
  } catch {
    useSession.setState({ changing: false });
    return failed;
  }
  const verses = portion.sittings.flat();
  const sittings = layoutChapter(verses, sittingSize(db), 0, verses[0]?.verse ?? 1).sittings;
  useSession.setState({
    status: 'ready',
    error: null,
    book: target.book,
    chapter: target.chapter,
    sittingIndex: 0,
    sittings,
    portionChapters: portion.chapters,
    portionSources: portion.chapterSources,
    readingId: readingIdOf(target.book, target.chapter, 0, sittings[0]),
    attribution: portionAttribution(portion.chapterSources),
    daysInBook: daysBetweenInclusive(meta.get(db, 'book_started_local_date') ?? day, day),
    startedOn: meta.get(db, 'book_started_local_date') ?? day,
    justFinishedBook: null,
    nextBookNeeded: !meta.get(db, 'next_book'),
    pendingReading: null,
    changing: false,
  });
  return { ok: true, when: 'today' };
}

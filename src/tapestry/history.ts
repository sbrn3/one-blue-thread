// tapestry-art S01 — the tapestry's memory. A pure projection of the seal
// events onto the canonical verse ids: which verses of which chapter each
// seal actually covered, in the order they were sealed. Nothing here writes;
// the log is the only history, and the same log always makes the same cloth.
//
// What it refuses to do, deliberately:
// - infer a finish from verses_count, from a later chapter having been read,
//   or from a historical merge of short chapters (only the sealed chapter's
//   own range counts);
// - invent verses: ranges are clamped to the chapter's real (sometimes
//   sparse) ids, so a count can never exceed the chapter;
// - drop a seal whose range is unknown: it stays as an undyed edge mark,
//   "Range unavailable", that covers nothing.

import type { SqlDb } from '../log/db';
import { readWeaveEvents, type WeaveEvent } from '../log/tapestry';
import { lightAt, type Light } from '../ui/tokens';
import type { Dye, WeaveSnapshot } from './scene';

/** The canon the cloth is woven against: the bundled WEB in the app. */
export interface Canon {
  /** The chapter's ordered verse ids; empty when the chapter doesn't exist. */
  verseIds(book: string, chapter: number): readonly number[];
  /** The book's chapter total; 0 for an unknown book. */
  chapterTotal(book: string): number;
}

/** The longest run of chapters one panel of a book's hanging holds. */
export const PANEL_CHAPTERS = 20;

export const RANGE_UNAVAILABLE = 'Range unavailable';

export interface Contribution {
  eventId: number;
  ts: number;
  tzOffset: number;
  localDate: string;
  book: string;
  chapter: number;
  sitting: number | null;
  /** The recorded inclusive range, or null when the seal's range is unknown. */
  range: { first: number; last: number } | null;
  /** 'dyed' covered real verses; 'unavailable' is an undyed edge mark only. */
  kind: 'dyed' | 'unavailable';
  label: string | null;
  /** Canonical ids inside the range, in order. */
  verses: number[];
  /** Of those, the ids no earlier seal had covered. */
  fresh: number[];
  /** Of those, the ids an earlier seal already covered: a reread, never new progress. */
  repeated: number[];
  /** S06: the local time of the seal, from its own stored ts and offset; null when they can't be trusted. */
  sealedAt: SealTime | null;
  /** S06: the light its fresh threads are dyed in, for good: 'unknown' (neutral) when the time is. */
  dye: Dye;
}

/** A seal's local wall-clock time and the light of that hour. */
export interface SealTime {
  hour: number;
  minute: number;
  light: Light;
}

/** The widest real UTC offsets are −12:00 and +14:00; anything past ±14 h is corrupt. */
const MAX_OFFSET_MIN = 14 * 60;

/**
 * tapestry-art S06 — the local time a seal was made, from its stored `ts`
 * and east-positive `tz_offset` (minutes) alone: never the current clock or
 * the device's current zone, so travel, DST and a later restore keep each
 * thread's light. A malformed time is null (a neutral thread), never a guess.
 */
export function sealTime(ts: unknown, tzOffset: unknown): SealTime | null {
  if (!isWhole(ts) || ts <= 0 || !isWhole(tzOffset) || Math.abs(tzOffset) > MAX_OFFSET_MIN) return null;
  const local = new Date(ts + tzOffset * 60_000);
  if (Number.isNaN(local.getTime())) return null;
  const hour = local.getUTCHours();
  return { hour, minute: local.getUTCMinutes(), light: lightAt(hour) };
}

export interface ChapterCoverage {
  chapter: number;
  /** The chapter's canonical verse total. */
  verseTotal: number;
  /** The disjoint union of every dyed contribution, in canonical order. */
  covered: number[];
  complete: boolean;
  contributions: Contribution[];
}

export interface Panel {
  index: number;
  firstChapter: number;
  lastChapter: number;
}

export interface BookHistory {
  book: string;
  chapterTotal: number;
  panels: Panel[];
  /** Only chapters some seal touched, keyed by chapter number. */
  chapters: Map<number, ChapterCoverage>;
  /** Every kept seal of this book, in seal order. */
  contributions: Contribution[];
  chaptersComplete: number;
}

export interface History {
  books: Map<string, BookHistory>;
  /** Every kept seal, in seal (id) order. */
  contributions: Contribution[];
  /** Seals discarded for a malformed reference (no book, no such chapter). */
  discarded: number;
}

/** A book's panels: consecutive runs of at most PANEL_CHAPTERS chapters. */
export function panelsOf(chapterTotal: number): Panel[] {
  const panels: Panel[] = [];
  for (let first = 1, index = 0; first <= chapterTotal; first += PANEL_CHAPTERS, index++) {
    panels.push({ index, firstChapter: first, lastChapter: Math.min(chapterTotal, first + PANEL_CHAPTERS - 1) });
  }
  return panels;
}

const isWhole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

/** A checked inclusive range, or null when it can't be trusted. */
function rangeOf(e: WeaveEvent): { first: number; last: number } | null {
  if (!isWhole(e.verse_first) || !isWhole(e.verse_last)) return null;
  if (e.verse_first > e.verse_last) return null;
  return { first: e.verse_first, last: e.verse_last };
}

export function project(events: readonly WeaveEvent[], canon: Canon): History {
  const ordered = [...events].sort((a, b) => a.id - b.id);
  const books = new Map<string, BookHistory>();
  const contributions: Contribution[] = [];
  const coveredSets = new Map<string, Set<number>>();
  let discarded = 0;

  for (const e of ordered) {
    if (typeof e.book !== 'string' || !isWhole(e.chapter)) {
      discarded++;
      continue;
    }
    const total = canon.chapterTotal(e.book);
    const ids = total > 0 && e.chapter >= 1 && e.chapter <= total ? canon.verseIds(e.book, e.chapter) : [];
    if (ids.length === 0) {
      discarded++;
      continue;
    }

    let book = books.get(e.book);
    if (!book) {
      book = { book: e.book, chapterTotal: total, panels: panelsOf(total), chapters: new Map(), contributions: [], chaptersComplete: 0 };
      books.set(e.book, book);
    }
    let chapter = book.chapters.get(e.chapter);
    if (!chapter) {
      chapter = { chapter: e.chapter, verseTotal: ids.length, covered: [], complete: false, contributions: [] };
      book.chapters.set(e.chapter, chapter);
    }
    const key = `${e.book}:${e.chapter}`;
    const seen = coveredSets.get(key) ?? new Set<number>();
    coveredSets.set(key, seen);

    const range = rangeOf(e);
    const verses = range ? ids.filter((v) => v >= range.first && v <= range.last) : [];
    const fresh = verses.filter((v) => !seen.has(v));
    const repeated = verses.filter((v) => seen.has(v));
    for (const v of fresh) seen.add(v);
    const dyed = verses.length > 0;
    const sealedAt = sealTime(e.ts, e.tz_offset);

    const c: Contribution = {
      eventId: e.id,
      ts: e.ts,
      tzOffset: e.tz_offset,
      localDate: e.local_date,
      book: e.book,
      chapter: e.chapter,
      sitting: isWhole(e.sitting) ? e.sitting : null,
      range,
      kind: dyed ? 'dyed' : 'unavailable',
      label: dyed ? null : RANGE_UNAVAILABLE,
      verses,
      fresh,
      repeated,
      sealedAt,
      dye: sealedAt?.light ?? 'unknown',
    };
    chapter.contributions.push(c);
    book.contributions.push(c);
    contributions.push(c);
    if (fresh.length > 0) {
      chapter.covered = ids.filter((v) => seen.has(v));
      const wasComplete = chapter.complete;
      chapter.complete = chapter.covered.length === ids.length;
      if (chapter.complete && !wasComplete) book.chaptersComplete++;
    }
  }

  return { books, contributions, discarded };
}

/**
 * tapestry-art S06 — the seal's own local time, as the mockup's: "6:40 am".
 * It sits after the date line, which keeps the logical day (a seal at
 * 1:30 am belongs to the day before). Null when the stored time is unknown.
 */
export function sealedClock(t: SealTime | null | undefined): string | null {
  if (!t) return null;
  const h = t.hour % 12 === 0 ? 12 : t.hour % 12;
  return `${h}:${String(t.minute).padStart(2, '0')} ${t.hour < 12 ? 'am' : 'pm'}`;
}

/** What the journal shows under "Reading sealed" for the day's seal. */
export interface JournalSummary {
  book: string;
  chapter: number;
  /** The day's sealed range as recorded, or null when unknown. */
  sealedRange: { first: number; last: number } | null;
  chaptersWoven: number;
  chapterTotal: number;
  /** The sealed chapter's own coverage, counting every part sealed so far. */
  versesWoven: number;
  verseTotal: number;
  /** S06: the seal's own local time (the date line keeps the logical day); null when unknown. */
  sealedAt: SealTime | null;
}

export type JournalSnapshot =
  /** `weave` (S02): the book's coverage through this seal, for the cloth. */
  | { status: 'ready'; summary: JournalSummary; weave: WeaveSnapshot }
  /** No seal for this day and passage in the log: show nothing, never rewind the seal. */
  | { status: 'missing' }
  | { status: 'error'; message: string };

export interface JournalTarget {
  /** The logical day on screen. */
  day: string;
  /** The session's sealed book and chapter (never the advanced meta cursor). */
  book: string;
  chapter: number;
}

/**
 * The committed journal for the loaded day: the latest seal on `day` for the
 * target's book and chapter, with the book's coverage up to and including it.
 * Seals after it (none on a sealed day, but a restore can bring any) do not count.
 */
export function journalSnapshot(events: readonly WeaveEvent[], target: JournalTarget, canon: Canon): JournalSnapshot {
  const seal = [...events]
    .filter((e) => e.local_date === target.day && e.book === target.book && e.chapter === target.chapter)
    .sort((a, b) => b.id - a.id)[0];
  if (!seal) return { status: 'missing' };
  const history = project(
    events.filter((e) => e.id <= seal.id),
    canon,
  );
  const book = history.books.get(target.book);
  const chapter = book?.chapters.get(target.chapter);
  if (!book || !chapter) return { status: 'missing' };
  return {
    status: 'ready',
    summary: {
      book: target.book,
      chapter: target.chapter,
      sealedRange: rangeOf(seal),
      chaptersWoven: book.chaptersComplete,
      chapterTotal: book.chapterTotal,
      versesWoven: chapter.covered.length,
      verseTotal: chapter.verseTotal,
      sealedAt: sealTime(seal.ts, seal.tz_offset),
    },
    weave: weaveOf(book, canon),
  };
}

/**
 * A book's coverage as the cloth weaves it: every touched chapter, its ids,
 * what is covered and (S06) the light of the seal that first wove each id.
 * A reread never re-dyes a thread with its own, later hour.
 */
export function weaveOf(book: BookHistory, canon: Canon): WeaveSnapshot {
  return {
    book: book.book,
    chapterTotal: book.chapterTotal,
    chapters: [...book.chapters.values()]
      .sort((a, b) => a.chapter - b.chapter)
      .map((c) => {
        const dyed = new Map<number, Dye>();
        for (const k of c.contributions) for (const v of k.fresh) if (!dyed.has(v)) dyed.set(v, k.dye);
        return {
          chapter: c.chapter,
          verseIds: canon.verseIds(book.book, c.chapter),
          covered: [...c.covered],
          light: c.covered.map((v): Dye => dyed.get(v) ?? 'unknown'),
        };
      }),
  };
}

/** Reads the log and projects it. A failed read is reported, never thrown: the seal stands regardless. */
export function loadJournal(db: SqlDb, target: JournalTarget, canon: Canon): JournalSnapshot {
  try {
    return journalSnapshot(readWeaveEvents(db), target, canon);
  } catch (e) {
    return { status: 'error', message: (e instanceof Error ? e.message : String(e)).slice(0, 200) };
  }
}

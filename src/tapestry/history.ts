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
import { addDays, daysBetweenInclusive } from '../log/time';
import { lightAt, type Light } from '../ui/tokens';
import type { Dye, PreviousSealFact, WeaveSnapshot, WovenFade, WovenRepair, WovenRepeat } from './scene';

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

/** Bounded number of repeat passes tracked for deepening (first reading is pass 0, repeats cap at 3). */
export const MAX_REPEAT_COUNT = 3;
/** Maximum number of prior seal facts retained per repeated contribution or chapter. */
export const MAX_PREVIOUS_FACTS = 8;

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
  /** S08: bounded repeat count (0 when no verse intersects an earlier seal; 1..MAX_REPEAT_COUNT otherwise). */
  repeatCount: number;
  /** S08: earlier seals whose known coverage intersected this contribution, capped and ordered by id. */
  previous: PreviousSealFact[];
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
  // S08: per-verse prior seals and pass counts, to classify only intersecting
  // known coverage as repeat without confusing split sittings for rereads.
  const versePassCounts = new Map<string, Map<number, number>>();
  const verseOwners = new Map<string, Map<number, PreviousSealFact[]>>();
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
    const passMap = versePassCounts.get(key) ?? new Map<number, number>();
    versePassCounts.set(key, passMap);
    const ownerMap = verseOwners.get(key) ?? new Map<number, PreviousSealFact[]>();
    verseOwners.set(key, ownerMap);

    let repeatCount = 0;
    const prevById = new Map<number, PreviousSealFact>();
    for (const v of repeated) {
      const priorPasses = passMap.get(v) ?? 1;
      repeatCount = Math.max(repeatCount, Math.min(MAX_REPEAT_COUNT, priorPasses));
      for (const p of ownerMap.get(v) ?? []) {
        if (!prevById.has(p.eventId)) prevById.set(p.eventId, p);
      }
    }
    const previous = [...prevById.values()]
      .sort((a, b) => a.eventId - b.eventId)
      .slice(-MAX_PREVIOUS_FACTS);

    const dyed = verses.length > 0;
    const sealedAt = sealTime(e.ts, e.tz_offset);
    const dye: Dye = sealedAt?.light ?? 'unknown';

    for (const v of fresh) seen.add(v);
    if (dyed) {
      const fact: PreviousSealFact = { eventId: e.id, localDate: e.local_date, dye };
      for (const v of verses) {
        passMap.set(v, (passMap.get(v) ?? 0) + 1);
        const list = ownerMap.get(v) ?? [];
        list.push(fact);
        if (list.length > MAX_PREVIOUS_FACTS) list.splice(0, list.length - MAX_PREVIOUS_FACTS);
        ownerMap.set(v, list);
      }
    }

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
      repeatCount,
      previous,
      sealedAt,
      dye,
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
  const prefix = events.filter((e) => e.id <= seal.id);
  const history = project(prefix, canon);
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
    // S07: the days away, from every seal through this one (all books), never the clock.
    weave: weaveOf(book, canon, awayFor(book, history, daysAway(prefix))),
  };
}

/**
 * A book's coverage as the cloth weaves it: every touched chapter, its ids,
 * what is covered and (S06) the light of the seal that first wove each id.
 * A reread never re-dyes a thread with its own, later hour.
 */
export function weaveOf(book: BookHistory, canon: Canon, away?: BookAway): WeaveSnapshot {
  const chaptersSorted = [...book.chapters.values()].sort((a, b) => a.chapter - b.chapter);
  const repeats: WovenRepeat[] = [];
  for (const c of chaptersSorted) {
    const counts = new Map<number, number>();
    const prevById = new Map<number, PreviousSealFact>();
    for (const k of c.contributions) {
      if (k.repeated.length === 0) continue;
      for (const v of k.repeated) counts.set(v, Math.min(MAX_REPEAT_COUNT, (counts.get(v) ?? 0) + 1));
      for (const p of k.previous) if (!prevById.has(p.eventId)) prevById.set(p.eventId, p);
    }
    if (counts.size === 0) continue;
    const ids = canon.verseIds(book.book, c.chapter);
    const verses = ids.filter((v) => counts.has(v));
    if (verses.length === 0) continue;
    const verseCounts = verses.map((v) => counts.get(v)!);
    repeats.push({
      chapter: c.chapter,
      verses,
      counts: verseCounts,
      count: Math.max(...verseCounts),
      previous: [...prevById.values()].sort((a, b) => a.eventId - b.eventId).slice(-MAX_PREVIOUS_FACTS),
    });
  }
  return {
    ...(away && away.repairs.length ? { repairs: away.repairs } : {}),
    ...(away && away.fades.length ? { fades: away.fades } : {}),
    ...(repeats.length ? { repeats } : {}),
    book: book.book,
    chapterTotal: book.chapterTotal,
    chapters: chaptersSorted.map((c) => {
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

// ---------------------------------------------------------------------------
// The days away (tapestry-art S07)

/** A run of whole logical days with no seal anywhere, between two sealed days. */
export interface Gap {
  /** The first and last missed logical day, inclusive. */
  from: string;
  to: string;
  days: number;
  /** The last seal before the pause: the work left open. */
  afterEventId: number;
  /** The seal that ended it; null while the warp is still open (no return yet). */
  returnEventId: number | null;
}

export interface DaysAway {
  /** Closed gaps in seal order, then at most one open tail. */
  gaps: Gap[];
  /** The distinct accepted sealed days, ascending. */
  dates: string[];
}

const ISO_DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/** A real calendar day, exactly YYYY-MM-DD (no 2026-02-30, no "Invalid Date"). */
export function isLogicalDay(d: unknown): d is string {
  if (typeof d !== 'string' || !ISO_DAY.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
}

/**
 * tapestry-art S07 — the complete days with no seal anywhere, from the stored
 * logical dates of every seal (any book: reading another book is never an
 * absence). Both sealed endpoints are excluded, nothing is counted before the
 * first seal, and a seal whose date is malformed or earlier than one already
 * seen (a corrupt row, a restored clock) is ignored rather than trusted. With
 * `today`, the days between the last seal and today (today itself is still
 * open, so never counted) are an open tail until a real return. Pure: no
 * event is written for a missed day.
 */
export function daysAway(events: readonly WeaveEvent[], today?: string): DaysAway {
  const ordered = [...events].sort((a, b) => a.id - b.id);
  const gaps: Gap[] = [];
  const dates: string[] = [];
  let last: { date: string; id: number } | null = null;
  for (const e of ordered) {
    if (!isLogicalDay(e.local_date)) continue;
    const date = e.local_date;
    if (last && date < last.date) continue; // backwards: never a gap, never a new endpoint
    if (last && date === last.date) {
      last = { date, id: e.id };
      continue;
    }
    if (last) {
      const missed = daysBetweenInclusive(last.date, date) - 2;
      if (missed > 0) gaps.push({ from: addDays(last.date, 1), to: addDays(date, -1), days: missed, afterEventId: last.id, returnEventId: e.id });
    }
    dates.push(date);
    last = { date, id: e.id };
  }
  if (last && today !== undefined && isLogicalDay(today) && today > last.date) {
    const missed = daysBetweenInclusive(last.date, today) - 2;
    if (missed > 0) gaps.push({ from: addDays(last.date, 1), to: addDays(today, -1), days: missed, afterEventId: last.id, returnEventId: null });
  }
  return { gaps, dates };
}

/** What one book's cloth shows of the days away: linen repairs and the pale bands after a return. */
export interface BookAway {
  repairs: WovenRepair[];
  fades: WovenFade[];
}

/** How pale the returning band starts (loom.js: 0.18 + 0.1 a day, at most 0.6), before the 0.65 wash. */
function startFade(days: number): number {
  return Math.min(0.6, 0.18 + 0.1 * Math.min(days, 7));
}
/** Each later sealed day recovers this much dye; after two it is whole again. */
const RECOVERY = 0.22;
const RECOVERY_DAYS = 2;

/**
 * tapestry-art S07 — a book's share of the days away. A closed gap belongs
 * once, to the seal that ended it, so only the returning seal's book shows
 * it; an open tail belongs to the book of the last work. Where it goes, in
 * order of preference: the last work before the pause (already woven, and
 * the same place an open tail showed), then the returning seal's own new
 * verses. The returning seal and the next two sealed days start pale.
 */
export function awayFor(book: BookHistory, history: History, away: DaysAway): BookAway {
  const byId = new Map(history.contributions.map((c) => [c.eventId, c]));
  const site = (c: Contribution | undefined, own = false) =>
    c && c.book === book.book && c.kind === 'dyed'
      ? [{ chapter: c.chapter, verses: own && c.fresh.length > 0 ? [...c.fresh] : [...c.verses] }]
      : [];
  const repairs: WovenRepair[] = [];
  const fades = new Map<number, number>();
  const dateIndex = new Map(away.dates.map((d, i) => [d, i]));
  for (const g of away.gaps) {
    const before = byId.get(g.afterEventId);
    const back = g.returnEventId === null ? undefined : byId.get(g.returnEventId);
    const owner = g.returnEventId === null ? before : back;
    if (!owner || owner.book !== book.book) continue;
    const sites = [...site(before), ...(back ? site(back, true) : [])];
    repairs.push({ from: g.from, to: g.to, days: g.days, open: g.returnEventId === null, sites });
    if (!back) continue;
    const at = dateIndex.get(back.localDate);
    if (at === undefined) continue;
    const start = startFade(g.days);
    for (const c of book.contributions) {
      if (c.eventId < back.eventId || c.fresh.length === 0) continue;
      const k = (dateIndex.get(c.localDate) ?? -1) - at;
      if (k < 0 || k > RECOVERY_DAYS) continue;
      const alpha = Math.round(Math.max(0, start - RECOVERY * k) * 0.65 * 64) / 64;
      if (alpha > 0) fades.set(c.eventId, Math.max(fades.get(c.eventId) ?? 0, alpha));
    }
  }
  const fadeList: WovenFade[] = book.contributions
    .filter((c) => fades.has(c.eventId))
    .map((c) => ({ chapter: c.chapter, verses: [...c.fresh], alpha: fades.get(c.eventId)! }));
  return { repairs, fades: fadeList };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function dayMonth(d: string): { day: number; month: string; year: number } {
  const [y, m, day] = d.split('-').map(Number);
  return { day, month: MONTHS[m - 1], year: y };
}

/** "12 December", "12–14 December", "30 November – 2 December", "30 December 2026 – 2 January 2027". */
export function gapDates(from: string, to: string): string {
  const a = dayMonth(from);
  const b = dayMonth(to);
  if (from === to) return `${a.day} ${a.month}`;
  if (a.year !== b.year) return `${a.day} ${a.month} ${a.year} – ${b.day} ${b.month} ${b.year}`;
  if (a.month !== b.month) return `${a.day} ${a.month} – ${b.day} ${b.month}`;
  return `${a.day}–${b.day} ${a.month}`;
}

/** The facts of one pause, as plain text: never a score, never a reproach. */
export function gapFacts(g: Pick<WovenRepair, 'from' | 'to' | 'days' | 'open'>): { line: string; material: string } {
  return {
    line: `${g.days} ${g.days === 1 ? 'day' : 'days'} away · ${gapDates(g.from, g.to)}`,
    material: g.open ? 'Open warp' : 'Undyed linen',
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

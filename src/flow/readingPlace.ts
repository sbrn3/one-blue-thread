import { scriptureFitsOnScreen } from './readingProgress';

// The line the reader left (docs/plans/interface-audit S11; mockup syncPlace,
// rememberPlace, attachRail). The first visible verse is kept by reference,
// with how far into it the top of the viewport sat, so a place survives a
// text-size change, a font swap and a relaunch. Pure, so the suite runs it
// under node (test/readingPlace.test.ts). Flow measures the boxes and owns the
// timing: it restores once per sitting, after layout, and writes the place on
// scroll end, tab exit and background, never per frame.

/**
 * A verse named in full. A merged portion repeats verse numbers across its
 * chapters, so keys, callbacks, the focus map, markers, selection and layout
 * all use this, never a bare verse number.
 */
export interface VerseId {
  book: string;
  chapter: number;
  verse: number;
}

export function verseKey(id: VerseId): string {
  return `${id.book}.${id.chapter}.${id.verse}`;
}

export function sameVerse(a: VerseId | null | undefined, b: VerseId | null | undefined): boolean {
  return !!a && !!b && a.book === b.book && a.chapter === b.chapter && a.verse === b.verse;
}

/** A verse's box in scroll-content coordinates. */
export interface VerseBox extends VerseId {
  y: number;
  height: number;
}

/** A verse at the top of the viewport, and the share of it already scrolled past (0–1). */
export interface Anchor {
  id: VerseId;
  fraction: number;
}

const idOf = (v: VerseId): VerseId => ({ book: v.book, chapter: v.chapter, verse: v.verse });
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * The first verse whose bottom is below `scrollY` (boxes in reading order).
 * Null while the opening is still at the top: there is no place to keep yet.
 * The gap after a verse belongs to the next one.
 */
export function anchorAt(boxes: readonly VerseBox[], scrollY: number): Anchor | null {
  if (boxes.length === 0 || scrollY < boxes[0].y) return null;
  let lo = 0;
  let hi = boxes.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (boxes[mid].y + boxes[mid].height <= scrollY) lo = mid + 1;
    else hi = mid;
  }
  const box = boxes[lo];
  return { id: idOf(box), fraction: clamp01((scrollY - box.y) / Math.max(1, box.height)) };
}

/** The scroll offset that puts an anchor back at the top of the viewport. */
export function offsetFor(anchor: Anchor, boxes: readonly VerseBox[]): number | null {
  const box = boxes.find((b) => sameVerse(b, anchor.id));
  return box ? box.y + clamp01(anchor.fraction) * box.height : null;
}

/**
 * study-notes S03: how far down the top visible line sits under a pinned strip.
 * Zero while the heading is still in view (matching RunningTitle's own rule).
 */
export function visibleStripOffset(scrollY: number, headingBottom: number, stripHeight: number): number {
  return headingBottom > 0 && scrollY > headingBottom ? Math.max(0, stripHeight) : 0;
}

/** Where to scroll so `anchor` sits directly beneath a pinned strip of `stripOffset` dp. */
export function offsetUnderStrip(anchor: Anchor, boxes: readonly VerseBox[], stripOffset: number): number | null {
  const y = offsetFor(anchor, boxes);
  return y === null ? null : Math.max(0, y - Math.max(0, stripOffset));
}

/**
 * Where to scroll on restore, or null for none. A sitting that fits in the
 * viewport is never scrolled (Flow's layout check marks it read instead), and
 * the viewport is the measured tab, above the ribbon, not the window.
 */
export function restoreOffset(anchor: Anchor, boxes: readonly VerseBox[], viewportHeight: number): number | null {
  if (boxes.length === 0 || viewportHeight <= 0) return null;
  const last = boxes[boxes.length - 1];
  if (scriptureFitsOnScreen(last.y + last.height, viewportHeight)) return null;
  return offsetFor(anchor, boxes);
}

/**
 * Where a portion opens once its boxes are measured: at its own anchor, else
 * at the top. S14 device finding (4 AM): Read keeps one scroll view across
 * portions, so a new day's chapter with no place of its own used to open at
 * the previous chapter's offset (Acts 15 at v26–30). `currentY` is where the
 * view sits now; null means leave it (it is already at the top, or the
 * anchor's verse can't be measured yet).
 */
export function openingOffset(anchor: Anchor | null, boxes: readonly VerseBox[], viewportHeight: number, currentY: number): number | null {
  if (boxes.length === 0 || viewportHeight <= 0) return null;
  const y = anchor ? restoreOffset(anchor, boxes, viewportHeight) : null;
  if (y !== null) return y;
  return currentY > 0 ? 0 : null;
}

/** The stored place: a reference, never text. */
export interface ReadingPlace extends VerseId {
  sitting: number;
  fraction: number;
  /** The logical day it was kept on, when that day was already sealed. */
  sealedOn: string | null;
}

export const PLACE_KEY = 'reading_place';

export interface PortionRef {
  book: string;
  sittingIndex: number;
  verses: readonly VerseId[];
}

export function placeFor(anchor: Anchor, portion: Pick<PortionRef, 'sittingIndex'>, sealedOn: string | null): ReadingPlace {
  return { ...idOf(anchor.id), sitting: portion.sittingIndex, fraction: clamp01(anchor.fraction), sealedOn };
}

/**
 * The anchor to restore into this portion, or null. Only the same book and
 * sitting qualify. A sealed day's place belongs to that day alone, so it never
 * lands in tomorrow's portion. A verse that is no longer there (the sitting's
 * bounds moved, or the translation omits it) clamps to the nearest verse of
 * the same chapter.
 */
export function restoreAnchor(place: ReadingPlace | null, portion: PortionRef, today: string): Anchor | null {
  if (!place || place.book !== portion.book || place.sitting !== portion.sittingIndex) return null;
  if (place.sealedOn !== null && place.sealedOn !== today) return null;
  const chapter = portion.verses.filter((v) => v.book === place.book && v.chapter === place.chapter);
  if (chapter.length === 0) return null;
  const exact = chapter.find((v) => v.verse === place.verse);
  if (exact) return { id: idOf(exact), fraction: clamp01(place.fraction) };
  let best = chapter[0];
  for (const v of chapter) if (Math.abs(v.verse - place.verse) < Math.abs(best.verse - place.verse)) best = v;
  return { id: idOf(best), fraction: 0 };
}

export function serializePlace(p: ReadingPlace): string {
  return JSON.stringify({
    book: p.book,
    chapter: p.chapter,
    verse: p.verse,
    sitting: p.sitting,
    fraction: Math.round(clamp01(p.fraction) * 1000) / 1000,
    sealedOn: p.sealedOn,
  });
}

const BOOK = /^[a-z0-9]{1,24}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const int = (n: unknown, lo: number, hi: number): n is number => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;

export function parsePlace(raw: string | null): ReadingPlace | null {
  if (!raw || raw.length > 200) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.book !== 'string' || !BOOK.test(o.book)) return null;
  if (!int(o.chapter, 1, 200) || !int(o.verse, 1, 200) || !int(o.sitting, 0, 99)) return null;
  if (typeof o.fraction !== 'number' || !(o.fraction >= 0 && o.fraction <= 1)) return null;
  if (o.sealedOn !== null && (typeof o.sealedOn !== 'string' || !DATE.test(o.sealedOn))) return null;
  return { book: o.book, chapter: o.chapter, verse: o.verse, sitting: o.sitting, fraction: o.fraction, sealedOn: o.sealedOn };
}

/** A place is written only once today's reading is loaded and its restore has run, so a write can never clobber it with the top of the page. */
export function canPersistPlace(s: { ready: boolean; restored: boolean }): boolean {
  return s.ready && s.restored;
}

/**
 * The opening's drop initial: the first grapheme (a letter with its combining
 * marks) split from the rest, or null when it would be unsafe: a quote,
 * numeral or lone letter first. Dictionary terms starting inside the initial
 * still render their remainder as a link (ScriptureZone renderWords).
 * `initial + rest` is always the verse text, unchanged.
 */
export function openingInitial(text: string, _terms?: readonly { start: number }[]): { initial: string; rest: string } | null {
  const m = /^\p{L}\p{M}*/u.exec(text);
  if (!m) return null;
  const initial = m[0];
  const rest = text.slice(initial.length);
  if (!/\p{L}/u.test(rest)) return null;
  return { initial, rest };
}

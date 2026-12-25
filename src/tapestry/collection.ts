// tapestry-art S13 — My tapestries: every panel the reader has visited, as
// the Library lists it. A pure projection of the seal and tapestry_pick
// stream (the log is the only history, so the same log always lists the same
// pieces in the same order, and a detail key survives a reload). Nothing
// here writes, reads headnotes or reaches the network.
//
// A panel is "visited" once any kept seal touched one of its chapters, a seal
// whose range is unknown included (it is an undyed edge mark on the cloth,
// and the piece keeps it): only a panel no seal ever touched is left out.

import { resolvePickStream, type PickStreamResult, type WeaveEvent, type WeaveStreamEvent } from '../log/tapestry';
import { CANON, bookName, verseReference } from '../text/canon';
import { awayFor, daysAway, project, weaveOf, type Canon, type Contribution, type History } from './history';
import type { ResolvedDetail } from './details';
import { PANEL_CHAPTERS, holdDetails, panelOf, type HeldDetail, type WeaveSnapshot } from './scene';
import { hasCloth } from './valley';

/** One piece in My tapestries: a book's panel of at most twenty chapters. */
export interface CollectionPiece {
  /** Stable detail key, `book:panel`: the same after a reload or a restore of the same history. */
  key: string;
  book: string;
  /** 0-based panel. */
  panel: number;
  /** The panel's chapter range, inclusive. */
  first: number;
  last: number;
  /** Whole chapters of this panel woven, and the chapters it holds. */
  woven: number;
  total: number;
  /** The book's chapter total and how many panels it hangs in. */
  chapterTotal: number;
  panels: number;
  /** The latest kept seal on this panel: the collection's order. */
  lastSealId: number;
  /** That seal's chapter: the cloth is drawn for it, as the journal drew it. */
  lastChapter: number;
  /** The first and latest logical day a seal touched this panel. */
  firstDate: string;
  lastDate: string;
  /** Seals on this panel whose range is unknown (kept as undyed edge marks, never dropped). */
  unknown: number;
  /** The book has a woven hanging whose history agrees with the bundled book. */
  artwork: boolean;
  /** "James", or "Psalms 1–20" for a book that hangs in more than one panel. */
  title: string;
  /** "5 of 5 chapters", the count beside each piece (plates screen-library, proposal-panels). */
  summary: string;
  /** Every panel chapter woven. */
  complete: boolean;
}

/** The detail key of one book's panel. */
export function pieceKey(book: string, panel: number): string {
  return `${book}:${panel}`;
}

/** A detail key's book and panel, or null when it can't be one. */
export function parsePieceKey(key: string | undefined | null): { book: string; panel: number } | null {
  if (typeof key !== 'string') return null;
  const m = /^([a-z0-9]+):(0|[1-9][0-9]{0,2})$/.exec(key);
  return m ? { book: m[1], panel: Number(m[2]) } : null;
}

const CANON_ORDER = new Map(CANON.map((b, i) => [b.id, i]));
const canonIndex = (book: string) => CANON_ORDER.get(book) ?? CANON.length;

/**
 * Latest seal first; then canonical book order, panel and the key, so two
 * pieces never swap places between two reads of the same history.
 */
export function comparePieces(a: CollectionPiece, b: CollectionPiece): number {
  return (
    b.lastSealId - a.lastSealId ||
    canonIndex(a.book) - canonIndex(b.book) ||
    a.panel - b.panel ||
    (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
  );
}

/** Every visited panel of every book in the history, in collection order. */
export function collection(history: History): CollectionPiece[] {
  const pieces: CollectionPiece[] = [];
  for (const book of history.books.values()) {
    const byPanel = new Map<number, Contribution[]>();
    for (const c of book.contributions) {
      const p = panelOf(c.chapter);
      const list = byPanel.get(p) ?? [];
      list.push(c);
      byPanel.set(p, list);
    }
    const panels = Math.max(1, book.panels.length);
    const artwork = hasCloth({ book: book.book, chapterTotal: book.chapterTotal });
    for (const [panel, list] of byPanel) {
      const latest = list.reduce((a, b) => (b.eventId > a.eventId ? b : a));
      const first = panel * PANEL_CHAPTERS + 1;
      const last = Math.min(book.chapterTotal, first + PANEL_CHAPTERS - 1);
      const total = last - first + 1;
      let woven = 0;
      for (const c of book.chapters.values()) if (c.complete && c.chapter >= first && c.chapter <= last) woven++;
      const progress = { first, last, woven, total };
      const days = list.map((c) => c.localDate).filter((d) => typeof d === 'string' && d.length > 0).sort();
      const title = panels > 1 ? `${bookName(book.book)} ${progress.first === progress.last ? progress.first : `${progress.first}–${progress.last}`}` : bookName(book.book);
      pieces.push({
        key: pieceKey(book.book, panel),
        book: book.book,
        panel,
        first: progress.first,
        last: progress.last,
        woven: progress.woven,
        total: progress.total,
        chapterTotal: book.chapterTotal,
        panels,
        lastSealId: latest.eventId,
        lastChapter: latest.chapter,
        firstDate: days[0] ?? latest.localDate,
        lastDate: days[days.length - 1] ?? latest.localDate,
        unknown: list.filter((c) => c.kind === 'unavailable').length,
        artwork,
        title,
        summary: `${progress.woven} of ${progress.total} ${progress.total === 1 ? 'chapter' : 'chapters'}`,
        complete: progress.woven === progress.total,
      });
    }
  }
  return pieces.sort(comparePieces);
}

/** What My tapestries holds after one read of the log. */
export interface Collection {
  pieces: CollectionPiece[];
  /** The kept seals and the history projected from them, for a piece's detail. */
  seals: WeaveEvent[];
  history: History;
  picks: PickStreamResult;
}

/**
 * The collection from the seal and pick stream (log/tapestry.ts
 * readWeaveStream): one projection, one pick replay, shared by the list and
 * every detail opened from it until the next read.
 */
export function loadCollection(
  stream: readonly WeaveStreamEvent[],
  canon: Canon,
  options: { picks?: PickStreamResult } = {},
): Collection {
  const seals = stream.filter((e) => e.type === 'seal');
  const history = project(seals, canon);
  const pieces = collection(history);
  // Picks resolve only when some piece can show them (each resolution weaves the seal's prefix).
  const picks = options.picks ?? (pieces.some((p) => p.artwork) ? resolvePickStream(stream, canon) : EMPTY_PICKS);
  return { pieces, seals, history, picks };
}

const EMPTY_PICKS: PickStreamResult = { picksBySeal: new Map(), latestPickIdBySeal: new Map(), ignoredPicks: 0 };

/** An enlarged piece: its cloth, its chosen details and the words beside it. */
export interface PieceDetail {
  piece: CollectionPiece;
  /** The book's coverage through every seal, with its days away (no open tail: the piece is not on the loom). */
  weave: WeaveSnapshot;
  /** The chapter the cloth is drawn for (the panel's latest seal). */
  chapter: number;
  /** The details chosen on this panel, in seal order. */
  details: ResolvedDetail[];
  /** "12–14 December", the days a seal touched this panel. */
  dates: string;
  /** Each chosen detail, by its verse: "James 5:14 · Oil flask". */
  verses: { key: string; label: string }[];
}

/** A piece's detail by key, or null when the key no longer names a piece in this collection. */
export function pieceDetail(c: Collection, key: string | undefined | null, canon: Canon): PieceDetail | null {
  const piece = c.pieces.find((p) => p.key === key);
  if (!piece) return null;
  const book = c.history.books.get(piece.book);
  if (!book) return null;
  const details: ResolvedDetail[] = [];
  const held: HeldDetail[] = [];
  const verses: { key: string; label: string }[] = [];
  for (const [sealId, pick] of [...c.picks.picksBySeal].sort((a, b) => a[0] - b[0])) {
    if (pick.book !== piece.book || panelOf(pick.chapter) !== piece.panel) continue;
    details.push(pick.resolved);
    held.push({ id: `pick:${sealId}`, day: pick.localDate, boxes: pick.resolved.reserved });
    verses.push({ key: `pick:${sealId}`, label: `${verseReference(pick.book, pick.chapter, pick.verse)} · ${pick.resolved.label}` });
  }
  const weave = holdDetails(weaveOf(book, canon, awayFor(book, c.history, daysAway(c.seals))), held);
  return { piece, weave, chapter: piece.lastChapter, details, dates: dateSpan(piece.firstDate, piece.lastDate), verses };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function dayParts(d: string): [number, number, number] | null {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(d);
  if (!m) return null;
  const [y, mo, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return mo >= 1 && mo <= 12 && day >= 1 && day <= 31 ? [y, mo, day] : null;
}

/**
 * The days a piece was woven, as the plate's caption: "12 December",
 * "12–14 December", "28 November – 3 December"; a span across a new year
 * names both years. Empty when a date can't be read.
 */
export function dateSpan(from: string, to: string): string {
  const a = dayParts(from);
  const b = dayParts(to);
  if (!a || !b) return '';
  const [ay, am, ad] = a;
  const [by, bm, bd] = b;
  if (ay === by && am === bm) return ad === bd ? `${ad} ${MONTHS[am - 1]}` : `${ad}–${bd} ${MONTHS[am - 1]}`;
  if (ay === by) return `${ad} ${MONTHS[am - 1]} – ${bd} ${MONTHS[bm - 1]}`;
  return `${ad} ${MONTHS[am - 1]} ${ay} – ${bd} ${MONTHS[bm - 1]} ${by}`;
}

/** The most thumbnails the list keeps drawn at once (each is one bounded image, never a Canvas). */
export const MAX_DRAWN_PIECES = 4;

/**
 * Which pieces the list draws: those on screen and `margin` either side,
 * never more than `cap`, nearest the first visible first. Every other piece
 * holds its place without artwork, so no full picture is made for a piece
 * nobody can see.
 */
export function drawnPieces(keys: readonly string[], visible: readonly string[], margin = 1, cap = MAX_DRAWN_PIECES): Set<string> {
  const shown = visible.map((k) => keys.indexOf(k)).filter((i) => i >= 0).sort((x, y) => x - y);
  const out = new Set<string>();
  if (shown.length === 0) {
    for (const k of keys.slice(0, Math.min(cap, 1 + margin))) out.add(k);
    return out;
  }
  const lo = Math.max(0, shown[0] - margin);
  const hi = Math.min(keys.length - 1, shown[shown.length - 1] + margin);
  const anchor = shown[0];
  const order: number[] = [];
  for (let i = lo; i <= hi; i++) order.push(i);
  order.sort((x, y) => {
    const vx = shown.includes(x) ? 0 : 1;
    const vy = shown.includes(y) ? 0 : 1;
    return vx - vy || Math.abs(x - anchor) - Math.abs(y - anchor) || x - y;
  });
  for (const i of order.slice(0, cap)) out.add(keys[i]);
  return out;
}

/** What a screen reader hears for one piece in the list. */
export function pieceLabel(p: CollectionPiece): string {
  const parts = [`${p.title} tapestry`, `${p.summary} woven`];
  if (p.panels > 1 && p.title === bookName(p.book)) parts.push(`chapters ${p.first} to ${p.last}`);
  return parts.join(', ');
}

/** The cloth's logical size (border and fringe included): its aspect everywhere it is drawn. */
export const CLOTH_W = 760;
export const CLOTH_H = 504;

/**
 * An enlarged piece's drawn size (plate screen-zoom): the full height left
 * under the title once the band of dates and verses has its room, at the
 * cloth's own aspect, so it runs wider than the screen and pans sideways.
 * Never smaller than the width-fitted cloth (large type can take most of the
 * height; the page then scrolls instead of shrinking the cloth below the list's).
 */
export function zoomedCloth(viewWidth: number, viewHeight: number, bandHeight: number): { width: number; height: number } {
  const fit = Math.max(0, viewWidth) * (CLOTH_H / CLOTH_W);
  const height = Math.round(Math.max(fit, Math.max(0, viewHeight) - Math.max(0, bandHeight)));
  return { width: Math.round((height * CLOTH_W) / CLOTH_H), height };
}

/** The enlarged page's caption type (Library zoomCaption): line height and the band's padding. */
export const ZOOM_CAPTION_LINE = 19;
export const ZOOM_BAND_PADDING = 12 + 16;

/**
 * The enlarged page's layout: a fixed band at the bottom for the dates and
 * verse lines, from the first frame, sized for two caption lines at the
 * reader's font scale (longer text scrolls inside it), and the cloth at the
 * height left above. It depends on nothing the caption says, so opening a
 * patch's dates never resizes the cloth under the reader's finger.
 */
export function zoomLayout(viewWidth: number, viewHeight: number, fontScale = 1): { band: number; cloth: { width: number; height: number } } {
  const band = Math.ceil(ZOOM_BAND_PADDING + 2 * ZOOM_CAPTION_LINE * Math.max(1, fontScale || 1));
  return { band, cloth: zoomedCloth(viewWidth, viewHeight, band) };
}

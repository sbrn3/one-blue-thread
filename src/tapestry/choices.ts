// tapestry-art S09 — frozen v1 WEB catalogue and eligibility filter.
//
// Starts with the five James 5 (`j05`) entries from atlas.json; S10 registers
// James 1–4 (`j01`–`j04`), sixteen James choices in all; S11 registers the
// twenty-nine Ecclesiastes choices (`e01`–`e12`), forty-five in all. S12: every
// other book's verses are matched by pictureWords.ts (frozen v1 word map; the
// whole verse is quoted), deduplicated by picture and capped at five. Quotations
// are NEVER stored here: each eligible verse is queried from bundledPassage
// one verse at a time (respecting omitted verses), and carries a WEB source
// label whenever the reader's active translation differs. Candidates are
// filtered through details.ts -> placement.ts against one common pre-choice
// scene snapshot (without this seal's current choice). An immutable remaining
// panel index is passed to placement.ts without ever exposing forecast
// subjects in the picker.

import { bundledChapterCount, bundledPassage, bundledVerseIds } from '../text';
import { verseReference } from '../text/canon';
import { detailSites, resolveDetail, type DetailFuture, type DetailSpec, type ResolvedDetail } from './details';
import type { Box, FutureSubject, Reservation } from './placement';
import { matchVerse } from './pictureWords';
import { PANEL_CHAPTERS, panelOf, type Scene } from './scene';

/** Frozen v1 catalogue identifier. Never mutate released entries in place. */
export const CATALOGUE_VERSION = 1;

/** Frozen v1 WEB catalogue entries — James 5 (`j05`) from docs/plans/tapestry-art/atlas.json. */
export const J05_CATALOGUE: readonly DetailSpec[] = Object.freeze([
  Object.freeze({
    key: 'j05-v2',
    book: 'james',
    chapter: 5,
    verse: 2,
    symbol: 'moths',
    label: 'Embroidered moths',
    swatch: Object.freeze([321, 128, 149] as const),
  }),
  Object.freeze({
    key: 'j05-v7',
    book: 'james',
    chapter: 5,
    verse: 7,
    symbol: 'wheat',
    label: 'Ears of wheat',
    swatch: Object.freeze([424, 355, 175] as const),
  }),
  Object.freeze({
    key: 'j05-v9',
    book: 'james',
    chapter: 5,
    verse: 9,
    symbol: 'door',
    label: 'Lit doorway',
    swatch: Object.freeze([358, 263, 125] as const),
  }),
  Object.freeze({
    key: 'j05-v14',
    book: 'james',
    chapter: 5,
    verse: 14,
    symbol: 'flask',
    label: 'Oil flask',
    swatch: Object.freeze([541, 328, 133] as const),
  }),
  Object.freeze({
    key: 'j05-v18',
    book: 'james',
    chapter: 5,
    verse: 18,
    symbol: 'rain',
    label: 'Rainfall',
    swatch: Object.freeze([101, 114, 156] as const),
  }),
]);

type Entry = readonly [chapter: number, verse: number, symbol: DetailSpec['symbol'], label: string, x: number, y: number, width: number];
const entry = ([chapter, verse, symbol, label, x, y, width]: Entry): DetailSpec =>
  Object.freeze({ key: `j0${chapter}-v${verse}`, book: 'james', chapter, verse, symbol, label, swatch: Object.freeze([x, y, width] as const) });

/** S10: frozen v1 WEB catalogue entries — James 1–4 (`j01`–`j04`) from docs/plans/tapestry-art/atlas.json. */
export const J01_J04_CATALOGUE: readonly DetailSpec[] = Object.freeze(
  ([
    [1, 6, 'waves', 'Sea waves', 126, 375, 125],
    [1, 11, 'flowers', 'Meadow flowers', 332, 393, 93],
    [1, 12, 'crown', 'Laurel crown', 616, 380, 110],
    [2, 2, 'ring', 'Gold ring', 196, 322, 107],
    [2, 15, 'wheat', 'Ears of wheat', 224, 355, 175],
    [3, 4, 'boat', 'Sailing ship', 108, 275, 164],
    [3, 5, 'fire', 'Forest fire', 664, 293, 133],
    [3, 7, 'songbird', 'Songbird', 513, 267, 148],
    [3, 12, 'olive', 'Olive sprig', 578, 351, 140],
    [4, 13, 'village', 'Coastal city', 245, 215, 150],
    [4, 14, 'mist', 'Veil of mist', 191, 315, 156],
  ] as const satisfies readonly Entry[]).map(entry),
);

type ValleyEntry = readonly [chapter: number, verse: number, symbol: DetailSpec['symbol'], label: string, x: number, y: number, width: number];
const valleyEntry = ([chapter, verse, symbol, label, x, y, width]: ValleyEntry): DetailSpec =>
  Object.freeze({
    key: `e${String(chapter).padStart(2, '0')}-v${verse}`,
    book: 'ecclesiastes',
    chapter,
    verse,
    symbol,
    label,
    swatch: Object.freeze([x, y, width] as const),
  });

/**
 * S11: frozen v1 WEB catalogue entries — Ecclesiastes 1–12 (`e01`–`e12`, 29
 * verses) from docs/plans/tapestry-art/atlas.json. Every entry is registered
 * now so its id and mapping never change; a verse whose picture is not yet
 * drawn (details.ts has no pose for it) is simply never offered.
 */
export const E01_E12_CATALOGUE: readonly DetailSpec[] = Object.freeze(
  ([
    [1, 5, 'gleam', 'Sun on water', 395, 408, 49],
    [1, 7, 'current', 'River current', 394, 408, 51],
    [2, 4, 'grapes', 'Grapevine', 596, 400, 75],
    [2, 5, 'flowers', 'Meadow flowers', 332, 393, 93],
    [3, 1, 'autumn', 'Autumn leaves', 247, 375, 124],
    [3, 5, 'stones', 'River stones', 438, 382, 111],
    [4, 6, 'wind', 'Windblown leaves', 222, 347, 133],
    [4, 12, 'cord', 'Threefold cord', 389, 351, 129],
    [5, 2, 'stars', 'Starlight', 390, 319, 128],
    [5, 9, 'wheat', 'Golden field', 617, 342, 156],
    [6, 9, 'mist', 'Veil of mist', 191, 315, 156],
    [6, 12, 'shadow', 'Long shadows', 295, 315, 126],
    [7, 6, 'fire', 'Thorn fire', 665, 238, 116],
    [7, 19, 'village', 'Hilltop city', 435, 236, 132],
    [8, 1, 'light', 'Glints of light', 409, 276, 109],
    [8, 16, 'stars', 'Stars', 280, 195, 103],
    [9, 7, 'grapes', 'Wine grapes', 107, 296, 144],
    [9, 11, 'rays', 'Golden rays', 380, 191, 160],
    [9, 12, 'fish', 'River fish', 346, 377, 131],
    [10, 9, 'stones', 'Carved stone', 255, 279, 113],
    [10, 20, 'birds', 'Birds in flight', 244, 142, 156],
    [11, 1, 'waves', 'River ripples', 424, 301, 124],
    [11, 3, 'rain', 'Silver rain', 499, 127, 159],
    [11, 6, 'wheat', 'Golden field', 144, 342, 156],
    [11, 7, 'rays', 'Golden rays', 380, 116, 170],
    [12, 2, 'stars', 'Stars', 483, 148, 147],
    [12, 4, 'songbird', 'Songbird', 604, 139, 156],
    [12, 5, 'almond', 'Almond blossom', 111, 135, 140],
    [12, 6, 'silver', 'Silver cord', 380, 81, 184],
  ] as const satisfies readonly ValleyEntry[]).map(valleyEntry),
);

/** All frozen v1 catalogue entries registered so far, in canonical order (S09: j05; S10: j01–j04; S11: e01–e12). */
export const V1_CATALOGUE: readonly DetailSpec[] = Object.freeze([...J01_J04_CATALOGUE, ...J05_CATALOGUE, ...E01_E12_CATALOGUE]);

/**
 * The catalogue the linen's repair index was frozen from (S09: James 5).
 * Later registrations never join it: an old repair never moves.
 */
const REPAIR_CATALOGUE: readonly DetailSpec[] = J05_CATALOGUE;

/**
 * The frozen v1 verse-detail poses of one book, as a panel index for the
 * days away (scene.ts): each authored pose of each chapter–motif pair is
 * counted on its own, so a repair breaks ties between equally good windows
 * by keeping clear of as many poses as it can, the primary ones included.
 * Built from the frozen v1 catalogue only, so an old repair never moves.
 */
export function repairIndex(book: string): readonly FutureSubject[] {
  const out: FutureSubject[] = [];
  const seen = new Set<string>();
  for (const entry of REPAIR_CATALOGUE) {
    const pair = `${entry.chapter}:${entry.symbol}`;
    if (entry.book !== book || seen.has(pair)) continue;
    seen.add(pair);
    detailSites(entry).forEach((site: Box, k) => out.push(Object.freeze({ id: `${pair}/${k}`, sites: Object.freeze([site]) })));
  }
  return Object.freeze(out);
}

/**
 * fidelity (plates screen-choose, screen-flask): the picker and the journal
 * caption quote the part of the verse the detail pictures, as atlas.json's
 * excerpts do. Stored as word positions into the bundled WEB verse (first and
 * last word, counted from 0 on whitespace), never as wording: the words are
 * read live from bundledPassage. Frozen with the v1 catalogue.
 */
const EXCERPT_WORDS: Readonly<Record<string, readonly [first: number, last: number]>> = Object.freeze({
  'j01-v6': [14, 25],
  'j01-v11': [13, 17],
  'j01-v12': [13, 19],
  'j02-v2': [2, 10],
  'j02-v15': [0, 13],
  'j03-v4': [1, 14],
  'j03-v5': [12, 22],
  'j03-v7': [1, 10],
  'j03-v12': [0, 11],
  'j04-v13': [5, 12],
  'j04-v14': [16, 30],
  'j05-v2': [0, 8],
  'j05-v7': [10, 20],
  'j05-v9': [12, 18],
  'j05-v14': [20, 29],
  'j05-v18': [0, 13],
  'e01-v5': [0, 8],
  'e01-v7': [0, 12],
  'e02-v4': [9, 12],
  'e02-v5': [0, 5],
  'e03-v1': [0, 5],
  'e03-v5': [7, 12],
  'e04-v6': [0, 14],
  'e04-v12': [14, 20],
  'e05-v2': [18, 32],
  'e05-v9': [9, 14],
  'e06-v9': [13, 21],
  'e06-v12': [10, 22],
  'e07-v6': [0, 15],
  'e07-v19': [0, 16],
  'e08-v1': [14, 20],
  'e08-v16': [19, 27],
  'e09-v7': [2, 14],
  'e09-v11': [0, 14],
  'e09-v12': [7, 16],
  'e10-v9': [0, 8],
  'e10-v20': [18, 26],
  'e11-v1': [0, 5],
  'e11-v3': [0, 12],
  'e11-v6': [0, 5],
  'e11-v7': [0, 17],
  'e12-v2': [0, 11],
  'e12-v4': [18, 27],
  'e12-v5': [15, 19],
  'e12-v6': [0, 5],
});

const OPEN_QUOTES = /^[“‘"'(]+/;
const CLOSE_TRIM = /[,;:”’"')]+$/;

/**
 * The quoted part of one verse: its words `first`..`last`, without a quotation
 * mark it opens or closes on and without a trailing comma, colon or semicolon.
 * A quote that starts a sentence keeps the sentence's own closing mark; one
 * taken from inside a sentence ends without its full stop, as atlas.json's
 * excerpts do. The whole verse when the span does not fit the text (a
 * different bundled text never invents words).
 */
export function verseExcerpt(text: string, span: readonly [number, number] | null | undefined): string {
  const words = text.trim().split(/\s+/);
  if (!span || span[0] < 0 || span[1] < span[0] || span[1] >= words.length) return text.trim();
  // A span that starts on a word joined by a dash ("way—eat") quotes from after the dash.
  const part = words
    .slice(span[0], span[1] + 1)
    .join(' ')
    .replace(/^[^\s—]+—(?=\S)/, '')
    .replace(OPEN_QUOTES, '')
    .replace(CLOSE_TRIM, '');
  const startsSentence = span[0] === 0 || /[.?!][”’"')]*$/.test(words[span[0] - 1]);
  return startsSentence ? part : part.replace(/\.$/, '');
}

/** The excerpt a catalogue entry quotes, read live from bundled WEB; null when the verse is missing. */
export function choiceExcerpt(
  book: string,
  chapter: number,
  verse: number,
  quote: (book: string, chapter: number, verse: number) => string | null = queryBundledVerse,
): string | null {
  const text = quote(book, chapter, verse);
  if (!text) return null;
  const entry = catalogueEntry(book, chapter, verse);
  return verseExcerpt(text, entry ? EXCERPT_WORDS[entry.key] : null);
}

/**
 * S12: books with a curated list of their own. Their chapters use it
 * exclusively, never the word map; every other book's verses are matched by
 * pictureWords.ts. Frozen per identity: a book added here later keeps the
 * word-map entry of any verse a reader may already have saved
 * (curatedEntry is consulted only for these books).
 */
export const CURATED_BOOKS: ReadonlySet<string> = new Set(['james', 'ecclesiastes']);

/** S12: the picker's name for a word-matched picture (the family scenes' shared vocabulary). */
export const WORD_LABELS: Readonly<Partial<Record<DetailSpec['symbol'], string>>> = Object.freeze({
  waves: 'Waves',
  flowers: 'Wild flowers',
  ring: 'Gold ring',
  wheat: 'Ears of grain',
  boat: 'Sailing ship',
  songbird: 'Songbird',
  olive: 'Olive sprig',
  village: 'Hill town',
  mist: 'Veil of mist',
  moths: 'Embroidered moths',
  door: 'Lit doorway',
  flask: 'Oil flask',
  rain: 'Rainfall',
  gleam: 'Dawn on the water',
  current: 'Running water',
  grapes: 'Grapevine',
  autumn: 'Autumn leaves',
  stones: 'Stones',
  wind: 'Windblown leaves',
  cord: 'Cord',
  stars: 'Stars',
  light: 'Glints of light',
  rays: 'Sun rays',
  fish: 'Fish',
  birds: 'Birds in flight',
  almond: 'Almond blossom',
  silver: 'Silver cord',
  pen: 'Quill and inkwell',
});

/** Default thumbnail width for a word-matched picture (its crop is fitted to the placed detail). */
const WORD_SWATCH = Object.freeze([380, 230, 120] as const);

const wordChapters = new Map<string, readonly DetailSpec[]>();

/**
 * S12: one non-curated chapter's word-matched entries, in verse order, from
 * the bundled WEB text (never the reader's translation). Each verse carries
 * at most one picture (pictureWords.ts matchVerse). Keys are stable:
 * `w-<book>-<chapter>-v<verse>`.
 */
export function wordEntriesFor(book: string, chapter: number): readonly DetailSpec[] {
  if (CURATED_BOOKS.has(book)) return [];
  const id = `${book}:${chapter}`;
  const hit = wordChapters.get(id);
  if (hit) return hit;
  const out: DetailSpec[] = [];
  for (const verse of bundledVerseIds(book, chapter)) {
    const text = queryBundledVerse(book, chapter, verse);
    const m = text ? matchVerse(text) : null;
    if (!m) continue;
    out.push(
      Object.freeze({
        key: `w-${book}-${chapter}-v${verse}`,
        book,
        chapter,
        verse,
        symbol: m.symbol,
        label: WORD_LABELS[m.symbol] ?? m.symbol,
        swatch: WORD_SWATCH,
      }),
    );
  }
  const frozen = Object.freeze(out);
  wordChapters.set(id, frozen);
  return frozen;
}

/** Catalogue entries for one book and chapter. Empty when none are registered or matched. */
export function catalogueFor(book: string, chapter: number): readonly DetailSpec[] {
  if (!CURATED_BOOKS.has(book)) return wordEntriesFor(book, chapter);
  return V1_CATALOGUE.filter((e) => e.book === book && e.chapter === chapter);
}

/** Lookup one v1 entry by (book, chapter, verse): curated for James and Ecclesiastes, word-matched elsewhere. */
export function catalogueEntry(book: string, chapter: number, verse: number): DetailSpec | null {
  if (!CURATED_BOOKS.has(book)) return wordEntriesFor(book, chapter).find((e) => e.verse === verse) ?? null;
  return V1_CATALOGUE.find((e) => e.book === book && e.chapter === chapter && e.verse === verse) ?? null;
}

/** S12: at most this many word-matched pictures are offered per seal. */
export const WORD_OFFER_CAP = 5;

/** One offered verse choice returned to the picker. Carries no forecast subjects. */
export interface VerseChoice {
  readonly key: string;
  readonly book: string;
  readonly chapter: number;
  readonly verse: number;
  readonly symbol: DetailSpec['symbol'];
  readonly reference: string;
  /** The pictured part of the bundled WEB verse (queried live, never persisted). */
  readonly excerpt: string;
  readonly sourceLabel: 'WEB';
  /** True whenever the active translation differs from WEB. */
  readonly showSourceLabel: boolean;
  readonly label: string;
  readonly accessibilityLabel: string;
  readonly crop: readonly [number, number, number, number];
  readonly previewKey: string;
  readonly placement: ResolvedDetail;
}

/** True when the reader's active translation differs from bundled WEB. */
export function differsFromWeb(activeTranslation: string | null | undefined): boolean {
  if (!activeTranslation) return false;
  return activeTranslation.trim().toLowerCase() !== 'web';
}

/** Query bundled WEB one verse at a time; returns null for missing/omitted verses. */
export function queryBundledVerse(book: string, chapter: number, verse: number): string | null {
  try {
    const rows = bundledPassage(book, chapter, verse, verse);
    const text = rows[0]?.text?.trim();
    return text ? text : null;
  } catch {
    return null;
  }
}

/**
 * Intersect canonical ids, actual sitting ids, and the seal's recorded range.
 * Unknown, empty, or inverted ranges yield nothing.
 */
export function eligibleVerseIds(
  book: string,
  chapter: number,
  sittingIds: readonly number[],
  range: { first: number; last: number } | null,
  canonicalIds: readonly number[] = bundledVerseIds(book, chapter),
): number[] {
  if (!range || !Number.isInteger(range.first) || !Number.isInteger(range.last) || range.first > range.last) {
    return [];
  }
  if (sittingIds.length === 0 || canonicalIds.length === 0) return [];
  const entries = catalogueFor(book, chapter);
  if (entries.length === 0) return [];
  const canonical = new Set(canonicalIds);
  const sitting = new Set(sittingIds);
  return entries
    .map((e) => e.verse)
    .filter((v) => v >= range.first && v <= range.last && canonical.has(v) && sitting.has(v))
    .sort((a, b) => a - b);
}

/**
 * Immutable remaining panel index for Room-for-later-chapters tie breaking.
 * Includes still-unwoven catalogue entries on this panel only (excluding this
 * sitting and already-covered verses). Passed only into placement.ts; never
 * returned to or exposed in the picker UI.
 */
export function remainingPanelSubjects(
  book: string,
  chapter: number,
  sittingIds: readonly number[],
  coveredInPanel: ReadonlyMap<number, ReadonlySet<number>>,
): readonly DetailFuture[] {
  const panel = panelOf(chapter);
  const currentSitting = new Set(sittingIds);
  const seen = new Set<string>();
  const out: DetailFuture[] = [];

  for (const entry of panelEntries(book, panel)) {
    if (entry.chapter === chapter && currentSitting.has(entry.verse)) continue;
    if (coveredInPanel.get(entry.chapter)?.has(entry.verse)) continue;
    const pairId = `${entry.chapter}:${entry.symbol}`;
    if (seen.has(pairId)) continue;
    seen.add(pairId);
    // Each pose's own site; a fitted subject's sites are measured on the scene itself (details.ts sceneSites).
    const subject: DetailFuture = { id: pairId, sites: Object.freeze(detailSites(entry).map((b) => Object.freeze({ ...b }))), spec: entry };
    out.push(Object.freeze(subject));
  }
  return Object.freeze(out);
}

/** Every v1 entry of one panel, in canonical order (curated, or word-matched for the other books). */
function panelEntries(book: string, panel: number): readonly DetailSpec[] {
  if (CURATED_BOOKS.has(book)) return V1_CATALOGUE.filter((e) => e.book === book && panelOf(e.chapter) === panel);
  const out: DetailSpec[] = [];
  const total = bundledChapterCount(book);
  for (let c = panel * PANEL_CHAPTERS + 1; c <= Math.min(total, (panel + 1) * PANEL_CHAPTERS); c++) out.push(...wordEntriesFor(book, c));
  return out;
}

/** Resolve one pick verse against a pre-choice scene and reservations. */
export function resolveChoicePlacement(
  book: string,
  chapter: number,
  verse: number,
  scene: Scene,
  reservations: readonly Reservation[] = [],
  future: readonly FutureSubject[] = [],
): ResolvedDetail | null {
  const entry = catalogueEntry(book, chapter, verse);
  if (!entry) return null;
  return resolveDetail(entry, scene, reservations, future);
}

export interface EligibleChoicesInput {
  book: string;
  chapter: number;
  sittingIds: readonly number[];
  range: { first: number; last: number } | null;
  /** Pre-choice scene snapshot (without this seal's current choice). */
  scene: Scene;
  /** Reservations from other seals and repairs (excluding this seal's current choice). */
  reservations?: readonly Reservation[];
  /** Covered verse sets per chapter on this panel, used only for the hidden remaining index. */
  coveredInPanel?: ReadonlyMap<number, ReadonlySet<number>>;
  /** Reader's active translation id (e.g. 'web', 'niv', 'esv'). */
  activeTranslation?: string | null;
  /** Canonical verse ids override (for testing omissions). */
  canonicalVerseIds?: readonly number[];
  /** Per-verse WEB query override (defaults to bundledPassage one verse at a time). */
  quoteVerse?: (book: string, chapter: number, verse: number) => string | null;
}

/**
 * Build the picker's offered choices for the sealed sitting.
 * Filters through eligibility, one-verse bundled WEB queries, and placement.ts
 * before forming the list. Empty list means no unsolicited empty sheet.
 */
export function eligibleChoices(input: EligibleChoicesInput): readonly VerseChoice[] {
  const ids = eligibleVerseIds(
    input.book,
    input.chapter,
    input.sittingIds,
    input.range,
    input.canonicalVerseIds ?? bundledVerseIds(input.book, input.chapter),
  );
  if (ids.length === 0) return [];

  const reservations = input.reservations ?? [];
  const future = remainingPanelSubjects(
    input.book,
    input.chapter,
    input.sittingIds,
    input.coveredInPanel ?? new Map(),
  );
  const showSourceLabel = differsFromWeb(input.activeTranslation);
  const quote = input.quoteVerse ?? queryBundledVerse;
  const out: VerseChoice[] = [];
  // S12: a word-matched chapter keeps one offer per picture, the first that fits in verse order, at most five.
  // Placement filters first: a candidate that does not fit never displaces a later one that does.
  const curated = CURATED_BOOKS.has(input.book);
  const pictured = new Set<string>();

  for (const v of ids) {
    if (!curated && out.length >= WORD_OFFER_CAP) break;
    const entry = catalogueEntry(input.book, input.chapter, v);
    if (!entry) continue;
    if (!curated && pictured.has(entry.symbol)) continue;
    const excerpt = choiceExcerpt(input.book, input.chapter, v, quote);
    if (!excerpt) continue;
    const placement = resolveDetail(entry, input.scene, reservations, future);
    if (!placement) continue;
    pictured.add(entry.symbol);
    out.push(
      Object.freeze({
        key: entry.key,
        book: entry.book,
        chapter: entry.chapter,
        verse: entry.verse,
        symbol: entry.symbol,
        reference: verseReference(entry.book, entry.chapter, entry.verse),
        excerpt,
        sourceLabel: 'WEB' as const,
        showSourceLabel,
        label: placement.label,
        accessibilityLabel: placement.accessibilityLabel,
        crop: placement.crop,
        previewKey: placement.previewKey,
        placement,
      }),
    );
  }
  return Object.freeze(out);
}

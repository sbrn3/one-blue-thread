// tapestry-art S09 — frozen v1 WEB catalogue and eligibility filter.
//
// Starts with the five James 5 (`j05`) entries from atlas.json. Quotations
// are NEVER stored here: each eligible verse is queried from bundledPassage
// one verse at a time (respecting omitted verses), and carries a WEB source
// label whenever the reader's active translation differs. Candidates are
// filtered through details.ts -> placement.ts against one common pre-choice
// scene snapshot (without this seal's current choice). An immutable remaining
// panel index is passed to placement.ts without ever exposing forecast
// subjects in the picker.

import { bundledPassage, bundledVerseIds } from '../text';
import { verseReference } from '../text/canon';
import { detailSites, resolveDetail, type DetailSpec, type ResolvedDetail } from './details';
import type { Box, FutureSubject, Reservation } from './placement';
import { panelOf, type Scene } from './scene';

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

/** All frozen v1 catalogue entries registered so far (S09: j05). */
export const V1_CATALOGUE: readonly DetailSpec[] = J05_CATALOGUE;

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
  for (const entry of V1_CATALOGUE) {
    const pair = `${entry.chapter}:${entry.symbol}`;
    if (entry.book !== book || seen.has(pair)) continue;
    seen.add(pair);
    detailSites(entry).forEach((site: Box, k) => out.push(Object.freeze({ id: `${pair}/${k}`, sites: Object.freeze([site]) })));
  }
  return Object.freeze(out);
}

/** Catalogue entries for one book and chapter. Empty when none are registered. */
export function catalogueFor(book: string, chapter: number): readonly DetailSpec[] {
  return V1_CATALOGUE.filter((e) => e.book === book && e.chapter === chapter);
}

/** Lookup one curated v1 entry by (book, chapter, verse). */
export function catalogueEntry(book: string, chapter: number, verse: number): DetailSpec | null {
  return V1_CATALOGUE.find((e) => e.book === book && e.chapter === chapter && e.verse === verse) ?? null;
}

/** One offered verse choice returned to the picker. Carries no forecast subjects. */
export interface VerseChoice {
  readonly key: string;
  readonly book: string;
  readonly chapter: number;
  readonly verse: number;
  readonly symbol: DetailSpec['symbol'];
  readonly reference: string;
  /** Exact bundled WEB verse text (queried live, never persisted). */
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
): readonly FutureSubject[] {
  const panel = panelOf(chapter);
  const currentSitting = new Set(sittingIds);
  const seen = new Set<string>();
  const out: FutureSubject[] = [];

  for (const entry of V1_CATALOGUE) {
    if (entry.book !== book || panelOf(entry.chapter) !== panel) continue;
    if (entry.chapter === chapter && currentSitting.has(entry.verse)) continue;
    if (coveredInPanel.get(entry.chapter)?.has(entry.verse)) continue;
    const pairId = `${entry.chapter}:${entry.symbol}`;
    if (seen.has(pairId)) continue;
    seen.add(pairId);
    const [cx, cy, w] = entry.swatch;
    const h = (w * 156) / 216;
    out.push(
      Object.freeze({
        id: pairId,
        sites: Object.freeze([
          Object.freeze({
            x0: cx - w / 2,
            y0: cy - h / 2,
            x1: cx + w / 2,
            y1: cy + h / 2,
          }),
        ]),
      }),
    );
  }
  return Object.freeze(out);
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

  for (const v of ids) {
    const entry = catalogueEntry(input.book, input.chapter, v);
    if (!entry) continue;
    const excerpt = quote(input.book, input.chapter, v);
    if (!excerpt) continue;
    const placement = resolveDetail(entry, input.scene, reservations, future);
    if (!placement) continue;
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

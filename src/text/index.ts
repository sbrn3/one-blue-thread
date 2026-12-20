import type { SqlDb } from '../log/db';
import { ApiBibleProvider } from './apiBible';
import { EsvProvider } from './esv';
import {
  BundledProvider,
  ChainedProvider,
  resolvePassage,
  type BundledBible,
  type PassageResult,
  type TextProvider,
} from './provider';

// Metro bundles the JSON into the app binary — offline, always available.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const WEB: BundledBible = require('../../assets/bible/web.json');

export interface TextConfig {
  db: SqlDb;
  /** Chosen at onboarding (§05), read from meta at runtime — never baked into the build. */
  provider: 'niv' | 'esv' | null;
  apiKey: string | null;
}

/**
 * Chapter counts follow the bundled WEB versification regardless of
 * which provider is actually serving text — the only canon-complete
 * offline data we have. NIV/ESV chapter/verse boundaries match closely
 * enough for navigation purposes (book_finish, next-chapter advance).
 */
export function bundledChapterCount(book: string): number {
  return WEB.books[book]?.length ?? 0;
}

/**
 * The ordered verse numbers of one chapter in the bundled WEB, as they
 * actually occur: some chapters are sparse (a verse the WEB omits is simply
 * absent), so a count or a 1..n range would invent verses. Empty for a book
 * or chapter the bundle doesn't have.
 */
export function bundledVerseIds(book: string, chapter: number): number[] {
  if (!Number.isInteger(chapter) || chapter < 1) return [];
  const rows = WEB.books[book]?.[chapter - 1];
  return rows ? rows.map(({ v }) => v) : [];
}

/**
 * A small, exact passage from the bundled public-domain floor. Brand and
 * other fixed offline surfaces use this instead of maintaining copied Bible
 * text that can drift from the reading surface.
 */
export function bundledPassage(book: string, chapter: number, fromVerse: number, toVerse: number) {
  const rows = WEB.books[book]?.[chapter - 1];
  if (!rows) throw new Error(`No such chapter: ${book} ${chapter}`);

  const verses = rows
    .filter(({ v }) => v >= fromVerse && v <= toVerse)
    .map(({ v, t }) => ({ verse: v, text: t }));
  const expectedLength = toVerse - fromVerse + 1;
  if (verses.length !== expectedLength) {
    throw new Error(`Incomplete bundled passage: ${book} ${chapter}:${fromVerse}-${toVerse}`);
  }
  return verses;
}

/**
 * Licensed provider (NIV or ESV, whichever was chosen at onboarding)
 * when a key is present; bundled WEB as the offline floor always.
 * §05: "Skip for now" at onboarding leaves provider/apiKey null and
 * the app reads WEB until a key is added later from the knot.
 */
export function createTextProvider(cfg: TextConfig): TextProvider {
  const bundled = new BundledProvider(WEB);
  if (!cfg.provider || !cfg.apiKey) return bundled;

  const primary =
    cfg.provider === 'niv'
      ? { id: 'NIV', provider: new ApiBibleProvider({ apiKey: cfg.apiKey, db: cfg.db }) }
      : { id: 'ESV', provider: new EsvProvider({ apiKey: cfg.apiKey, db: cfg.db }) };

  return new ChainedProvider([primary, { id: bundled.sourceId, provider: bundled }]);
}

/**
 * One complete verse range in one translation. When `text` cannot serve
 * the whole range, the result is rejected and carries the entire range
 * from bundled WEB as `offer`, to be shown as WEB, never merged in.
 */
export function resolveRange(
  text: TextProvider,
  book: string,
  chapter: number,
  fromVerse: number,
  toVerse: number,
): Promise<PassageResult> {
  return resolvePassage(text, book, chapter, fromVerse, toVerse, new BundledProvider(WEB));
}

export { BundledProvider, ChainedProvider, resolveChapter, resolvePassage, UNLABELLED_SOURCE } from './provider';
export type {
  BundledBible,
  ChapterResult,
  ChapterSource,
  LabelledProvider,
  PassageOk,
  PassageResult,
  PassageUnavailable,
  TextProvider,
  Verse,
} from './provider';

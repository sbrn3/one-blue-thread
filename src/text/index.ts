import type { SqlDb } from '../log/db';
import { ApiBibleProvider } from './apiBible';
import { EsvProvider } from './esv';
import { normalizeProxyUrl } from './proxyConfig';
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
  /** Chosen at onboarding (§05) or Settings, read from meta at runtime — never baked into the build. */
  provider: 'niv' | 'nlt' | 'esv' | null;
  /** Optional personal key (BYOK). Wins over proxyBaseUrl when present. */
  apiKey: string | null;
  /** Optional base URL of the stateless Worker proxy for built-in NIV & NLT access. */
  proxyBaseUrl?: string | null;
}

/**
 * Chapter counts follow the bundled WEB versification regardless of
 * which provider is actually serving text — the only canon-complete
 * offline data we have. NIV/NLT/ESV chapter/verse boundaries match closely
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
 * Builds the primary licensed provider alone (without the WEB fallback floor),
 * so callers like `prefetchLookahead` can warm the licensed cache directly.
 * Returns null when WEB is selected or no key/proxy is configured.
 */
export function createPrimaryLicensedProvider(
  cfg: TextConfig,
): { id: 'NIV' | 'NLT' | 'ESV'; provider: TextProvider } | null {
  if (!cfg.provider) return null;
  const key = cfg.apiKey?.trim() || null;

  if (cfg.provider === 'esv') {
    if (!key) return null;
    return { id: 'ESV', provider: new EsvProvider({ apiKey: key, db: cfg.db }) };
  }

  const proxyBaseUrl = normalizeProxyUrl(cfg.proxyBaseUrl);
  if (!key && !proxyBaseUrl) return null;

  const id = cfg.provider === 'niv' ? 'NIV' : 'NLT';
  return {
    id,
    provider: new ApiBibleProvider({
      db: cfg.db,
      translation: cfg.provider,
      ...(key ? { apiKey: key } : { proxyBaseUrl }),
    }),
  };
}

/** Builds a chained text provider from an already-created primary licensed provider over bundled WEB. */
export function chainWithBundledWeb(
  primary: { id: 'NIV' | 'NLT' | 'ESV'; provider: TextProvider } | null,
): TextProvider {
  const bundled = new BundledProvider(WEB);
  if (!primary) return bundled;
  return new ChainedProvider([primary, { id: bundled.sourceId, provider: bundled }]);
}

/**
 * Licensed provider (NIV, NLT, or ESV) when a personal key or built-in proxy
 * URL is available; bundled WEB as the offline floor always.
 */
export function createTextProvider(cfg: TextConfig): TextProvider {
  return chainWithBundledWeb(createPrimaryLicensedProvider(cfg));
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

export { NIV_NOTICE, NLT_NOTICE, resolveApiBibleId, resolveNivBibleId } from './apiBible';
export type { ApiBibleTranslation } from './apiBible';
export {
  API_BIBLE_CACHE_MAX_AGE_MS,
  countCachedForWindow,
  listValidCachedChapters,
  readCachedChapter,
  writeCachedChapter,
} from './chapterCache';
export type { CacheAgeOptions, ChapterTarget } from './chapterCache';
export {
  computeLookaheadTargets,
  DEFAULT_LOOKAHEAD_CHAPTERS,
  ESV_MAX_VERSE_BUDGET,
  prefetchLookahead,
} from './lookahead';
export type { LookaheadDeps, LookaheadOptions, LookaheadResult } from './lookahead';
export { DEFAULT_BIBLE_PROXY_URL, normalizeProxyUrl } from './proxyConfig';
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

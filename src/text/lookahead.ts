import type { SqlDb } from '../log/db';
import {
  API_BIBLE_CACHE_MAX_AGE_MS,
  readCachedChapter,
  type ChapterTarget,
} from './chapterCache';
import type { BundledBible, TextProvider } from './provider';

// Metro & Node share the cached require of the bundled WEB versification.
// Loaded here (instead of importing from ./index) to avoid a circular import.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const WEB: BundledBible = require('../../assets/bible/web.json');

/** Two full weeks at 1 chapter/day for NIV & NLT travel preparation. */
export const DEFAULT_LOOKAHEAD_CHAPTERS = 14;

/** Conservative ceiling under Crossway's 500-consecutive-verse ESV limit. */
export const ESV_MAX_VERSE_BUDGET = 450;

export interface LookaheadDeps {
  db: SqlDb;
  /** Primary licensed provider (never bundled WEB). */
  provider: TextProvider;
  /** Cache translation key in chapter_cache. */
  translation: 'NIV' | 'NLT' | 'ESV';
}

export interface LookaheadOptions {
  targets: ChapterTarget[];
  maxAgeMs?: number;
  now?: () => number;
  signal?: AbortSignal;
  onProgress?: (progress: { cached: number; total: number }) => void;
}

export interface LookaheadResult {
  fetched: number;
  skipped: number;
  stoppedOnError: boolean;
}

function webChapterCount(book: string): number {
  return WEB.books[book]?.length ?? 0;
}

function webVerseCount(book: string, chapter: number): number {
  if (!Number.isInteger(chapter) || chapter < 1) return 0;
  return WEB.books[book]?.[chapter - 1]?.length ?? 0;
}

/**
 * Computes the rolling lookahead window starting at `cursor`:
 * - NIV / NLT: up to `maxChapters` (default 14), rolling into `nextBook` if near the end.
 * - ESV: never crosses into `nextBook`, caps at `max(1, floor(bookChapters / 2))`,
 *   and stops before estimated WEB verse count exceeds `ESV_MAX_VERSE_BUDGET` (450).
 */
export function computeLookaheadTargets(
  cursor: { book: string; chapter: number },
  nextBook: string | null,
  provider: 'niv' | 'nlt' | 'esv',
  maxChapters: number = DEFAULT_LOOKAHEAD_CHAPTERS,
): ChapterTarget[] {
  const bookTotal = webChapterCount(cursor.book);
  const startCh = Math.max(1, Math.floor(cursor.chapter));
  if (bookTotal <= 0 || startCh > bookTotal || maxChapters <= 0) return [];

  const targets: ChapterTarget[] = [];

  if (provider === 'esv') {
    const esvCap = Math.max(1, Math.floor(bookTotal / 2));
    const limit = Math.min(maxChapters, esvCap);
    let verseTotal = 0;
    for (let ch = startCh; ch <= bookTotal && targets.length < limit; ch++) {
      const chVerses = webVerseCount(cursor.book, ch);
      if (verseTotal + chVerses > ESV_MAX_VERSE_BUDGET) break;
      targets.push({ book: cursor.book, chapter: ch });
      verseTotal += chVerses;
    }
    return targets;
  }

  for (let ch = startCh; ch <= bookTotal && targets.length < maxChapters; ch++) {
    targets.push({ book: cursor.book, chapter: ch });
  }
  if (targets.length < maxChapters && nextBook && nextBook !== cursor.book) {
    const nextTotal = webChapterCount(nextBook);
    for (let ch = 1; ch <= nextTotal && targets.length < maxChapters; ch++) {
      targets.push({ book: nextBook, chapter: ch });
    }
  }
  return targets;
}

/**
 * Sequentially populates missing or expired chapters in `targets` using the
 * primary licensed provider. Skips validly cached rows, honours AbortSignal,
 * and stops cleanly on the first error (offline/429/503).
 */
export async function prefetchLookahead(
  deps: LookaheadDeps,
  opts: LookaheadOptions,
): Promise<LookaheadResult> {
  const total = opts.targets.length;
  const maxAgeMs = opts.maxAgeMs ?? API_BIBLE_CACHE_MAX_AGE_MS;
  let fetched = 0;
  let skipped = 0;
  let stoppedOnError = false;

  for (const target of opts.targets) {
    if (opts.signal?.aborted) break;

    const cached = readCachedChapter(deps.db, deps.translation, target.book, target.chapter, {
      maxAgeMs,
      now: opts.now,
    });
    if (cached) {
      skipped++;
      opts.onProgress?.({ cached: fetched + skipped, total });
      continue;
    }

    try {
      await deps.provider.getChapter(target.book, target.chapter);
      fetched++;
      if (opts.signal?.aborted) break;
      opts.onProgress?.({ cached: fetched + skipped, total });
    } catch {
      stoppedOnError = true;
      break;
    }
  }

  return { fetched, skipped, stoppedOnError };
}

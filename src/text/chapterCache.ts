import type { SqlDb } from '../log/db';
import type { Verse } from './provider';

// Shared cache-on-read helper for licensed providers (§07 Path A).
// One row per (translation, book, chapter); never bulk-populated.

/** API.Bible cached chapters refresh after 30 days using the existing fetched_at column. */
export const API_BIBLE_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export interface CacheAgeOptions {
  /** Maximum age in ms before a cached row is treated as expired. Omit to accept any age. */
  maxAgeMs?: number;
  now?: () => number;
}

export interface ChapterTarget {
  book: string;
  chapter: number;
}

function isFresh(fetchedAt: number, opts?: CacheAgeOptions): boolean {
  if (opts?.maxAgeMs === undefined) return true;
  const now = opts.now ?? Date.now;
  return now() - fetchedAt <= opts.maxAgeMs;
}

export function readCachedChapter(
  db: SqlDb,
  translation: string,
  book: string,
  ch: number,
  opts?: CacheAgeOptions,
): Verse[] | null {
  const row = db.get<{ verses_json: string; fetched_at: number }>(
    'SELECT verses_json, fetched_at FROM chapter_cache WHERE translation = ? AND book = ? AND chapter = ?',
    [translation, book, ch],
  );
  if (!row || !isFresh(row.fetched_at, opts)) return null;
  return JSON.parse(row.verses_json) as Verse[];
}

export function listValidCachedChapters(
  db: SqlDb,
  translation: string,
  book: string,
  opts?: CacheAgeOptions,
): number[] {
  const rows = db.all<{ chapter: number; fetched_at: number }>(
    'SELECT chapter, fetched_at FROM chapter_cache WHERE translation = ? AND book = ? ORDER BY chapter ASC',
    [translation, book],
  );
  return rows.filter((r) => isFresh(r.fetched_at, opts)).map((r) => r.chapter);
}

export function countCachedForWindow(
  db: SqlDb,
  translation: string,
  targets: ChapterTarget[],
  opts?: CacheAgeOptions,
): { cached: number; total: number; missing: ChapterTarget[] } {
  const byBook = new Map<string, Set<number>>();
  const missing: ChapterTarget[] = [];
  for (const target of targets) {
    let valid = byBook.get(target.book);
    if (!valid) {
      valid = new Set(listValidCachedChapters(db, translation, target.book, opts));
      byBook.set(target.book, valid);
    }
    if (!valid.has(target.chapter)) missing.push(target);
  }
  return { cached: targets.length - missing.length, total: targets.length, missing };
}

export function writeCachedChapter(
  db: SqlDb,
  translation: string,
  book: string,
  ch: number,
  verses: Verse[],
  now: () => number = Date.now,
): void {
  db.run(
    `INSERT INTO chapter_cache (translation, book, chapter, verses_json, fetched_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(translation, book, chapter) DO UPDATE SET
       verses_json = excluded.verses_json, fetched_at = excluded.fetched_at`,
    [translation, book, ch, JSON.stringify(verses), now()],
  );
}

import { describe, expect, it } from 'vitest';
import { migrate } from '../src/log/schema';
import {
  API_BIBLE_CACHE_MAX_AGE_MS,
  countCachedForWindow,
  listValidCachedChapters,
  readCachedChapter,
  writeCachedChapter,
} from '../src/text/chapterCache';
import {
  computeLookaheadTargets,
  DEFAULT_LOOKAHEAD_CHAPTERS,
  ESV_MAX_VERSE_BUDGET,
  prefetchLookahead,
} from '../src/text/lookahead';
import type { TextProvider, Verse } from '../src/text/provider';
import { bundledVerseIds } from '../src/text';
import { openTestDb } from './util/testDb';

const DAY_MS = 24 * 60 * 60 * 1000;

function sampleVerses(book: string, chapter: number): Verse[] {
  return [{ book, chapter, verse: 1, text: `${book} ${chapter}:1` }];
}

describe('chapterCache TTL and inspection helpers', () => {
  it('readCachedChapter honours maxAgeMs using fetched_at', () => {
    const db = openTestDb();
    migrate(db);
    const t0 = 1_000_000;
    writeCachedChapter(db, 'NIV', 'john', 3, sampleVerses('john', 3), () => t0);

    // At exactly 30 days, still valid.
    expect(
      readCachedChapter(db, 'NIV', 'john', 3, {
        maxAgeMs: API_BIBLE_CACHE_MAX_AGE_MS,
        now: () => t0 + API_BIBLE_CACHE_MAX_AGE_MS,
      }),
    ).toHaveLength(1);

    // 1 ms past 30 days, expired.
    expect(
      readCachedChapter(db, 'NIV', 'john', 3, {
        maxAgeMs: API_BIBLE_CACHE_MAX_AGE_MS,
        now: () => t0 + API_BIBLE_CACHE_MAX_AGE_MS + 1,
      }),
    ).toBeNull();

    // Without maxAgeMs, returns row regardless of age.
    expect(readCachedChapter(db, 'NIV', 'john', 3)).toHaveLength(1);
  });

  it('listValidCachedChapters returns sorted valid chapters only', () => {
    const db = openTestDb();
    migrate(db);
    const now = 100 * DAY_MS;

    writeCachedChapter(db, 'NIV', 'john', 5, sampleVerses('john', 5), () => now - 2 * DAY_MS);
    writeCachedChapter(db, 'NIV', 'john', 2, sampleVerses('john', 2), () => now - 31 * DAY_MS); // expired
    writeCachedChapter(db, 'NIV', 'john', 1, sampleVerses('john', 1), () => now - 10 * DAY_MS);
    writeCachedChapter(db, 'NLT', 'john', 3, sampleVerses('john', 3), () => now - 1 * DAY_MS); // other translation
    writeCachedChapter(db, 'NIV', 'luke', 1, sampleVerses('luke', 1), () => now - 1 * DAY_MS); // other book

    expect(
      listValidCachedChapters(db, 'NIV', 'john', { maxAgeMs: API_BIBLE_CACHE_MAX_AGE_MS, now: () => now }),
    ).toEqual([1, 5]);
  });

  it('countCachedForWindow summarizes cached, total, and missing targets', () => {
    const db = openTestDb();
    migrate(db);
    const now = 100 * DAY_MS;

    writeCachedChapter(db, 'NLT', 'john', 20, sampleVerses('john', 20), () => now - DAY_MS);
    writeCachedChapter(db, 'NLT', 'john', 21, sampleVerses('john', 21), () => now - 31 * DAY_MS); // expired
    writeCachedChapter(db, 'NLT', 'acts', 1, sampleVerses('acts', 1), () => now - DAY_MS);

    const targets = [
      { book: 'john', chapter: 20 },
      { book: 'john', chapter: 21 },
      { book: 'acts', chapter: 1 },
      { book: 'acts', chapter: 2 },
    ];
    const summary = countCachedForWindow(db, 'NLT', targets, {
      maxAgeMs: API_BIBLE_CACHE_MAX_AGE_MS,
      now: () => now,
    });
    expect(summary).toEqual({
      cached: 2,
      total: 4,
      missing: [
        { book: 'john', chapter: 21 },
        { book: 'acts', chapter: 2 },
      ],
    });
  });
});

describe('computeLookaheadTargets', () => {
  it('defaults to 14 chapters for NIV and NLT within a book', () => {
    expect(DEFAULT_LOOKAHEAD_CHAPTERS).toBe(14);
    const niv = computeLookaheadTargets({ book: 'john', chapter: 4 }, 'acts', 'niv');
    expect(niv).toHaveLength(14);
    expect(niv[0]).toEqual({ book: 'john', chapter: 4 });
    expect(niv[13]).toEqual({ book: 'john', chapter: 17 });

    const nlt = computeLookaheadTargets({ book: 'john', chapter: 4 }, 'acts', 'nlt');
    expect(nlt).toEqual(niv);
  });

  it('rolls into nextBook for NIV and NLT when near the end of a book', () => {
    const targets = computeLookaheadTargets({ book: 'john', chapter: 19 }, 'acts', 'niv');
    expect(targets).toHaveLength(14);
    expect(targets.slice(0, 3)).toEqual([
      { book: 'john', chapter: 19 },
      { book: 'john', chapter: 20 },
      { book: 'john', chapter: 21 },
    ]);
    expect(targets[3]).toEqual({ book: 'acts', chapter: 1 });
    expect(targets[13]).toEqual({ book: 'acts', chapter: 11 });
  });

  it('stops at book end when nextBook is null', () => {
    const targets = computeLookaheadTargets({ book: 'john', chapter: 20 }, null, 'nlt');
    expect(targets).toEqual([
      { book: 'john', chapter: 20 },
      { book: 'john', chapter: 21 },
    ]);
  });

  it('never crosses into nextBook for ESV and caps at floor(bookChapters / 2)', () => {
    // John has 21 chapters -> floor(21 / 2) = 10 chapters max
    const nearStart = computeLookaheadTargets({ book: 'john', chapter: 1 }, 'acts', 'esv');
    expect(nearStart.every((t) => t.book === 'john')).toBe(true);
    expect(nearStart.length).toBeLessThanOrEqual(10);

    // Near book end: never enters acts
    const nearEnd = computeLookaheadTargets({ book: 'john', chapter: 20 }, 'acts', 'esv');
    expect(nearEnd).toEqual([
      { book: 'john', chapter: 20 },
      { book: 'john', chapter: 21 },
    ]);

    // 1-chapter book (philemon): at least 1 chapter allowed
    expect(computeLookaheadTargets({ book: 'philemon', chapter: 1 }, 'hebrews', 'esv')).toEqual([
      { book: 'philemon', chapter: 1 },
    ]);
  });

  it('caps ESV targets so estimated WEB verse count stays <= 450', () => {
    // Starting at Psalm 118 (29 vv) + Psalm 119 (176 vv) + Psalm 120.. -> verify budget
    const targets = computeLookaheadTargets({ book: 'john', chapter: 1 }, 'acts', 'esv');
    const totalVerses = targets.reduce((sum, t) => sum + bundledVerseIds(t.book, t.chapter).length, 0);
    expect(totalVerses).toBeLessThanOrEqual(ESV_MAX_VERSE_BUDGET);

    // John 1..10 is 51+25+36+54+47+71+53+59+41+42 = 479 > 450, so must stop before chapter 10
    expect(targets.length).toBe(9);

    // Luke 1..8 has very long chapters (80, 52, 38, 44, 39, 49, 50, 56 = 408) -> stops well below 12
    const luke = computeLookaheadTargets({ book: 'luke', chapter: 1 }, 'john', 'esv');
    const lukeVerses = luke.reduce((sum, t) => sum + bundledVerseIds(t.book, t.chapter).length, 0);
    expect(lukeVerses).toBeLessThanOrEqual(450);
    expect(luke.length).toBeLessThan(12);
  });

  it('returns [] for unknown book or out-of-range cursor chapter', () => {
    expect(computeLookaheadTargets({ book: 'nope', chapter: 1 }, null, 'niv')).toEqual([]);
    expect(computeLookaheadTargets({ book: 'john', chapter: 99 }, 'acts', 'niv')).toEqual([]);
  });
});

describe('prefetchLookahead', () => {
  it('skips valid cached chapters, fetches missing ones sequentially, and reports progress', async () => {
    const db = openTestDb();
    migrate(db);
    const now = 100 * DAY_MS;
    writeCachedChapter(db, 'NIV', 'john', 1, sampleVerses('john', 1), () => now - DAY_MS);

    const calls: string[] = [];
    const progress: Array<{ cached: number; total: number }> = [];
    const provider: TextProvider = {
      async getChapter(book, ch) {
        calls.push(`${book}.${ch}`);
        const verses = sampleVerses(book, ch);
        writeCachedChapter(db, 'NIV', book, ch, verses, () => now);
        return verses;
      },
      attribution: () => 'NIV',
    };

    const result = await prefetchLookahead(
      { db, provider, translation: 'NIV' },
      {
        targets: [
          { book: 'john', chapter: 1 },
          { book: 'john', chapter: 2 },
          { book: 'john', chapter: 3 },
        ],
        now: () => now,
        onProgress: (p) => progress.push(p),
      },
    );

    expect(result).toEqual({ fetched: 2, skipped: 1, stoppedOnError: false });
    expect(calls).toEqual(['john.2', 'john.3']);
    expect(progress).toEqual([
      { cached: 1, total: 3 },
      { cached: 2, total: 3 },
      { cached: 3, total: 3 },
    ]);
  });

  it('stops cleanly on the first network/quota error without attempting later targets', async () => {
    const db = openTestDb();
    migrate(db);
    const calls: string[] = [];
    const provider: TextProvider = {
      async getChapter(book, ch) {
        calls.push(`${book}.${ch}`);
        if (ch === 2) throw new Error('API.Bible 429');
        const verses = sampleVerses(book, ch);
        writeCachedChapter(db, 'NLT', book, ch, verses, () => 1);
        return verses;
      },
      attribution: () => 'NLT',
    };

    const result = await prefetchLookahead(
      { db, provider, translation: 'NLT' },
      {
        targets: [
          { book: 'john', chapter: 1 },
          { book: 'john', chapter: 2 },
          { book: 'john', chapter: 3 },
        ],
        now: () => 1,
      },
    );

    expect(result).toEqual({ fetched: 1, skipped: 0, stoppedOnError: true });
    expect(calls).toEqual(['john.1', 'john.2']);
  });

  it('stops immediately when AbortSignal is aborted', async () => {
    const db = openTestDb();
    migrate(db);
    const controller = new AbortController();
    const calls: string[] = [];
    const provider: TextProvider = {
      async getChapter(book, ch) {
        calls.push(`${book}.${ch}`);
        controller.abort();
        const verses = sampleVerses(book, ch);
        writeCachedChapter(db, 'NIV', book, ch, verses, () => 1);
        return verses;
      },
      attribution: () => 'NIV',
    };

    const result = await prefetchLookahead(
      { db, provider, translation: 'NIV' },
      {
        targets: [
          { book: 'john', chapter: 1 },
          { book: 'john', chapter: 2 },
        ],
        now: () => 1,
        signal: controller.signal,
      },
    );

    expect(result).toEqual({ fetched: 1, skipped: 0, stoppedOnError: false });
    expect(calls).toEqual(['john.1']);
  });
});

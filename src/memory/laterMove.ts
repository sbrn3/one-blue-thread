import { canonicalRef } from '../library/entries';
import type { SqlDb } from '../log/db';
import { meta } from '../log/log';

// save-merge S01 — Later and Bookmark become one thing. On every launch, each
// unpromoted `passages` row (a Later mark, read-marked or picker-saved) with a
// canonical range becomes a bookmark and leaves `passages`. Idempotent, so a
// restored older backup's Later rows move on the next launch too. Learned
// passages, review cards, review history and `events` are never touched; no
// events are written. Rows that can't be a valid bookmark stay where they are.

interface LaterRow {
  id: number;
  book: string | null;
  chapter: number | null;
  verse_start: number | null;
  verse_end: number | null;
  marked_at: number | null;
}

/**
 * Moves every valid Later row into `bookmarks`, in one transaction. A row is
 * deleted only once its range exists in `bookmarks`. Rows left in place are
 * counted apart: `invalid` (no canonical range) and `carded` (a review card
 * points at it; it gets no bookmark either, so removing one never comes back).
 */
export function moveLaterToBookmarks(
  db: SqlDb,
  now: () => number = Date.now,
): { moved: number; invalid: number; carded: number } {
  let moved = 0;
  let invalid = 0;
  let carded = 0;
  db.tx(() => {
    const at = now();
    const rows = db.all<LaterRow>(
      'SELECT id, book, chapter, verse_start, verse_end, marked_at FROM passages WHERE promoted_at IS NULL ORDER BY id',
    );
    for (const row of rows) {
      const range =
        row.book === null || row.chapter === null || row.verse_start === null || row.verse_end === null
          ? null
          : canonicalRef({ book: row.book, chapter: row.chapter, verseStart: row.verse_start, verseEnd: row.verse_end });
      if (!range) {
        invalid += 1;
        continue;
      }
      if (db.get<{ ok: number }>('SELECT 1 AS ok FROM review_cards WHERE passage_id = ?', [row.id])) {
        carded += 1;
        continue;
      }
      const params = [range.book, range.chapter, range.verseStart, range.verseEnd];
      db.run(
        `INSERT OR IGNORE INTO bookmarks (book, chapter, verse_start, verse_end, created_at, updated_at)
         VALUES (?, ?, ?, ?, COALESCE(?, ?), COALESCE(?, ?))`,
        [...params, row.marked_at, at, row.marked_at, at],
      );
      const movable = db.get<{ ok: number }>(
        `SELECT 1 AS ok FROM passages
          WHERE id = ? AND promoted_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM review_cards WHERE passage_id = passages.id)
            AND EXISTS (SELECT 1 FROM bookmarks b
                         WHERE b.book = ? AND b.chapter = ? AND b.verse_start = ? AND b.verse_end = ?)`,
        [row.id, ...params],
      );
      if (!movable) {
        carded += 1;
        continue;
      }
      db.run(
        `DELETE FROM passages
          WHERE id = ? AND promoted_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM review_cards WHERE passage_id = passages.id)
            AND EXISTS (SELECT 1 FROM bookmarks b
                         WHERE b.book = ? AND b.chapter = ? AND b.verse_start = ? AND b.verse_end = ?)`,
        [row.id, ...params],
      );
      moved += 1;
    }
    if (meta.get(db, 'later_marked_saves') !== null) meta.set(db, 'later_marked_saves', '[]');
  });
  return { moved, invalid, carded };
}

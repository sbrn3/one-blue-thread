import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import { bundledChapterCount } from '../text';
import { CANON, PARTS, partOf, type Part } from '../text/canon';
import { resumeChapter } from './search';

// end-of-book S02 — a few ideas for the next book, each saying why, read from
// the reader's own log. A pure read: nothing is written, nothing is selected,
// and the same history always gives the same picks (no clock, no randomness).

export interface QuickPick {
  book: string;
  /** Where Start/Continue opens it: change-book's resumeChapter. */
  chapter: number;
  reason: string;
}

/** Parts no seal has touched yet are offered in this order. */
const NEVER_READ_ORDER: Part['id'][] = ['gospels', 'poetry', 'history', 'law', 'letters', 'prophets'];

const SHORT_BOOK_CHAPTERS = 4;

const IDS = new Set(CANON.map((b) => b.id));

/** The newest seal and newest finish of each book, by event id (the log's own order). */
function lastEvents(db: SqlDb): { seal: Map<string, number>; finish: Map<string, number> } {
  const rows = db.all<{ type: string; book: string; last: number }>(
    `SELECT type, book, MAX(id) AS last FROM events
      WHERE type IN ('seal', 'book_finish') AND book IS NOT NULL
      GROUP BY type, book`,
  );
  const seal = new Map<string, number>();
  const finish = new Map<string, number>();
  for (const r of rows) {
    if (!IDS.has(r.book)) continue; // stale history names no book
    (r.type === 'seal' ? seal : finish).set(r.book, r.last);
  }
  return { seal, finish };
}

/**
 * Up to four picks (five with an older version's queued book), in rule order:
 * 1. "You chose this earlier": a `next_book` left by an older version.
 * 2. "Next in the Bible": the next eligible book after the finished one.
 * 3. "Carry on from chapter N": the eligible book sealed most recently.
 * 4. "Something different": the part sealed least recently (never-read parts
 *    first), not the finished book's own part: its starter, else its first eligible book.
 * 5. "A short one": the next eligible book of four chapters or fewer.
 * A book already picked is skipped and the rule takes its next match.
 *
 * Eligible: not the book just finished, and not finished since its last seal
 * (a reread in progress counts as unfinished, as resumeChapter does). With
 * none left, every book but the finished one. "After" is canon order, wrapping once.
 */
export function quickPicks(db: SqlDb, finishedBook: string): QuickPick[] {
  const { seal, finish } = lastEvents(db);
  const finished = (id: string) => {
    const f = finish.get(id);
    return f !== undefined && f > (seal.get(id) ?? -1);
  };
  let eligible = new Set(CANON.filter((b) => b.id !== finishedBook && !finished(b.id)).map((b) => b.id));
  if (eligible.size === 0) eligible = new Set(CANON.filter((b) => b.id !== finishedBook).map((b) => b.id));

  // Canon order starting after the finished book (from Genesis for one the canon doesn't know).
  const start = CANON.findIndex((b) => b.id === finishedBook) + 1;
  const after = [...CANON.slice(start), ...CANON.slice(0, start)].map((b) => b.id).filter((id) => eligible.has(id));

  const picks: QuickPick[] = [];
  const taken = new Set<string>();
  const add = (book: string | undefined, reason: (chapter: number) => string) => {
    if (!book) return;
    const chapter = resumeChapter(db, book);
    picks.push({ book, chapter, reason: reason(chapter) });
    taken.add(book);
  };
  const free = (id: string) => !taken.has(id);

  // 1. The reader's own earlier choice, whatever its history: never the book just finished.
  const queued = meta.get(db, 'next_book');
  if (queued && IDS.has(queued) && queued !== finishedBook) add(queued, () => 'You chose this earlier');

  // 2.
  add(after.find(free), () => 'Next in the Bible');

  // 3. Only a book sealed since its last finish has a place to carry on from.
  const inProgress = after
    .filter((id) => free(id) && seal.has(id) && !finished(id))
    .sort((a, b) => (seal.get(b) ?? 0) - (seal.get(a) ?? 0));
  add(inProgress[0], (chapter) => `Carry on from chapter ${chapter}`);

  // 4.
  const own = partOf(finishedBook)?.id;
  const partSeal = (p: Part) => Math.max(-1, ...p.books.map((id) => seal.get(id) ?? -1));
  const parts = PARTS.filter((p) => p.id !== own).sort((a, b) => {
    const sa = partSeal(a);
    const sb = partSeal(b);
    if (sa < 0 && sb < 0) return NEVER_READ_ORDER.indexOf(a.id) - NEVER_READ_ORDER.indexOf(b.id);
    return sa - sb;
  });
  for (const part of parts) {
    const candidates = [part.starter, ...part.books.filter((id) => id !== part.starter)];
    const book = candidates.find((id) => eligible.has(id) && free(id));
    if (book) {
      add(book, () => 'Something different');
      break;
    }
  }

  // 5.
  add(
    after.find((id) => free(id) && bundledChapterCount(id) <= SHORT_BOOK_CHAPTERS),
    () => 'A short one',
  );

  return picks;
}

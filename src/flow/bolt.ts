import type { Log } from '../log/log';
import { meta } from '../log/log';
import { addDays, daysBetweenInclusive } from '../log/time';
import type { SqlDb } from '../log/db';

export interface Bolt {
  /** The book being woven — read from meta, never from a cached store. */
  book: string;
  /** One entry per calendar day of the window; true = a day read. */
  sealed: boolean[];
}

/** One reading of one book, by logical day, inclusive (interface-audit S14). */
export interface BoltWindow {
  book: string;
  start: string;
  end: string;
}

/**
 * A book as a bolt of cloth: the current book by default, or a given window
 * (the book a seal just finished, for the reading journal).
 *
 * Shared by the flow and the knot, which both used to derive a calendar month
 * the same way and are now the two callers of WeaveZone.
 *
 * The current book and its start come from `meta`/the log rather than from the
 * session store. Since end-of-book S01 a finish leaves meta on the finished
 * book until the reader's choice opens; an older finish named the next book.
 *
 * `days` is derived and sparse — a day with no activity at all has no row — so
 * membership is tested against dates generated from the calendar, not against
 * the rows that came back. An absent row and a `sealed = 0` row both fall
 * through to `false`, which is exactly the gap that should be shown.
 *
 * A finish logs the seal and book_finish; since end-of-book S01 the next book's
 * book_start is written when the reader's choice opens (the next reading day, or
 * later). Older finishes, and a reading staged before the finish, logged it the
 * same day. Then that day's row is the finished book's last, so a cloth whose
 * start day holds a seal from before its own book_start begins the day after (S14).
 */
export function deriveBolt(db: SqlDb, log: Log, today: string, window?: BoltWindow): Bolt {
  const book = window?.book ?? meta.get(db, 'current_book') ?? '';
  const end = window ? (window.end < today ? window.end : today) : today;
  let start = window?.start ?? meta.get(db, 'book_started_local_date') ?? end;
  if (start < end && startsAfterEarlierSeal(log, book, start)) start = addDays(start, 1);
  const rows = Math.max(1, daysBetweenInclusive(start, end));
  const sealedDates = new Set(
    log
      .daysBetween(start, end)
      .filter((d) => d.sealed === 1)
      .map((d) => d.local_date),
  );
  if (startsAfterEarlierSeal(log, book, start)) sealedDates.delete(start);
  return {
    book,
    sealed: Array.from({ length: rows }, (_, i) => sealedDates.has(addDays(start, i))),
  };
}

/** True when `date`'s seal came before this book's latest start that day: the seal was the previous reading's. */
function startsAfterEarlierSeal(log: Log, book: string, date: string): boolean {
  const events = log.eventsOn(date);
  let startAt = -1;
  events.forEach((e, i) => {
    if (e.type === 'book_start' && e.book === book) startAt = i;
  });
  if (startAt < 0) return false;
  const sealAt = events.findIndex((e) => e.type === 'seal');
  return sealAt >= 0 && sealAt < startAt;
}

/**
 * The reading a seal finished on `date`, for the journal: from that book's
 * last start before the finish, through the finishing day. Null on a day no
 * book finished. A start that cannot be found falls back to the finishing day.
 */
export function finishedBookWindow(db: SqlDb, date: string): BoltWindow | null {
  const finish = db.get<{ id: number; book: string | null }>(
    `SELECT id, book FROM events WHERE type = 'book_finish' AND local_date = ? ORDER BY id DESC LIMIT 1`,
    [date],
  );
  if (!finish?.book) return null;
  const started = db.get<{ local_date: string }>(
    `SELECT local_date FROM events WHERE type = 'book_start' AND book = ? AND id < ? ORDER BY id DESC LIMIT 1`,
    [finish.book, finish.id],
  );
  return { book: finish.book, start: started?.local_date ?? date, end: date };
}

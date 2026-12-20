import type { SqlDb } from './db';

/** The facts of one seal the tapestry is rebuilt from: nothing else from the row. */
export interface WeaveEvent {
  id: number;
  ts: number;
  tz_offset: number;
  local_date: string;
  book: string | null;
  chapter: number | null;
  sitting: number | null;
  verse_first: number | null;
  verse_last: number | null;
}

/**
 * Every seal, oldest first by id (tapestry-art S01). A read only: the
 * tapestry is a projection of the log, so nothing here writes, backfills or
 * repairs history. SQL stays in /src/log.
 */
export function readWeaveEvents(db: SqlDb): WeaveEvent[] {
  return db.all<WeaveEvent>(
    `SELECT id, ts, tz_offset, local_date, book, chapter, sitting, verse_first, verse_last
       FROM events WHERE type = ? ORDER BY id`,
    ['seal'],
  );
}

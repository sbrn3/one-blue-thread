// Prayer points: the reader's own lines, kept in `prayer_points` (schema v16; `weekdays` v17).
// Never in `events`, never logged. Errors carry a reason code only, never a
// point's words.
import type { SqlDb, SqlParam } from '../log/db';
import {
  endFor,
  isDay,
  isPast,
  dueOn,
  normaliseWeekdays,
  LEADS,
  LENGTHS,
  sameTiming,
  type PrayerPoint,
  type Timing,
} from './timing';

export const MAX_PRAYER_POINT = 200;

export type PrayerRefusal = 'blank' | 'invalid' | 'missing';

export class PrayerError extends Error {
  readonly reason: PrayerRefusal;
  constructor(reason: PrayerRefusal) {
    super(`prayer point refused: ${reason}`);
    this.name = 'PrayerError';
    this.reason = reason;
  }
}

interface Row {
  id: number;
  text: string;
  timing: string;
  length: string | null;
  start_day: string;
  end_day: string | null;
  event_day: string | null;
  lead_days: number | null;
  month_day: number | null;
  /** v17: a daily point's days as a 7-bit mask; NULL = every day. */
  weekdays: number | null;
  stopped_day: string | null;
  created_at: number;
  updated_at: number;
}

function timingOf(row: Row): Timing {
  switch (row.timing) {
    case 'length':
      return { kind: 'length', length: row.length as 'week' | 'fortnight' | 'month' };
    case 'date':
      return { kind: 'date', eventDay: row.event_day ?? row.start_day, lead: (row.lead_days ?? 0) as 0 | 3 | 7 | 14 };
    case 'monthly':
      return { kind: 'monthly', day: row.month_day ?? 1 };
    default:
      // NULL (every day) is omitted, so a plain daily point equals { kind: 'daily' }.
      return row.weekdays === null || row.weekdays === undefined ? { kind: 'daily' } : { kind: 'daily', weekdays: row.weekdays };
  }
}

function toPoint(row: Row): PrayerPoint {
  return {
    id: row.id,
    text: row.text,
    timing: timingOf(row),
    startDay: row.start_day,
    endDay: row.end_day,
    stoppedDay: row.stopped_day,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function allPoints(db: SqlDb): PrayerPoint[] {
  return db.all<Row>('SELECT * FROM prayer_points ORDER BY id').map(toPoint);
}

/** Points due on `day`, in id order. */
export function todayPoints(db: SqlDb, day: string): PrayerPoint[] {
  return allPoints(db).filter((p) => dueOn(p, day));
}

/** Every point not yet Past, in id order. */
export function currentPoints(db: SqlDb, day: string): PrayerPoint[] {
  return allPoints(db).filter((p) => !isPast(p, day));
}

/** Past points, the most recently ended first. */
export function pastPoints(db: SqlDb, day: string): PrayerPoint[] {
  const ended = (p: PrayerPoint) => p.stoppedDay ?? p.endDay ?? '';
  return allPoints(db)
    .filter((p) => isPast(p, day))
    .sort((a, b) => (ended(a) === ended(b) ? b.id - a.id : ended(a) < ended(b) ? 1 : -1));
}

export function getPoint(db: SqlDb, id: number): PrayerPoint | null {
  const row = db.get<Row>('SELECT * FROM prayer_points WHERE id = ?', [id]);
  return row ? toPoint(row) : null;
}

/** Trim and cap to MAX_PRAYER_POINT characters (code points, so no split pairs). */
export function cleanText(text: string): string {
  return Array.from(text.trim()).slice(0, MAX_PRAYER_POINT).join('').trim();
}

function validTiming(t: Timing, day: string): boolean {
  switch (t?.kind) {
    case 'daily':
      return normaliseWeekdays(t.weekdays) !== undefined;
    case 'length':
      return LENGTHS.includes(t.length);
    case 'date':
      return isDay(t.eventDay) && t.eventDay >= day && LEADS.includes(t.lead);
    case 'monthly':
      return Number.isInteger(t.day) && t.day >= 1 && t.day <= 31;
    default:
      return false;
  }
}

/** kind, length, event_day, lead_days, month_day, weekdays. All seven days are written as NULL, never 127. */
function timingColumns(t: Timing): [string, SqlParam, SqlParam, SqlParam, SqlParam, SqlParam] {
  switch (t.kind) {
    case 'length':
      return ['length', t.length, null, null, null, null];
    case 'date':
      return ['date', null, t.eventDay, t.lead, null, null];
    case 'monthly':
      return ['monthly', null, null, null, t.day, null];
    default:
      return ['daily', null, null, null, null, normaliseWeekdays(t.weekdays) ?? null];
  }
}

export interface PrayerDraft {
  id?: number;
  text: string;
  timing: Timing;
}

/**
 * Add or edit a point on logical `day`. An edit restarts the timing (new
 * start and end, no longer stopped) only when the timing changed or the point
 * is leaving Past; a text-only edit keeps start_day and end_day.
 */
export function savePoint(db: SqlDb, draft: PrayerDraft, day: string, now: number): PrayerPoint {
  const text = cleanText(typeof draft.text === 'string' ? draft.text : '');
  if (text === '') throw new PrayerError('blank');
  if (!isDay(day) || !validTiming(draft.timing, day)) throw new PrayerError('invalid');
  const [kind, length, eventDay, lead, monthDay, weekdays] = timingColumns(draft.timing);

  if (draft.id === undefined) {
    let id = 0;
    db.tx(() => {
      db.run(
        `INSERT INTO prayer_points (text, timing, length, start_day, end_day, event_day, lead_days, month_day, weekdays, stopped_day, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
        [text, kind, length, day, endFor(draft.timing, day), eventDay, lead, monthDay, weekdays, now, now],
      );
      id = db.get<{ id: number }>('SELECT last_insert_rowid() AS id')?.id ?? 0;
    });
    const saved = getPoint(db, id);
    if (!saved) throw new PrayerError('missing');
    return saved;
  }

  const old = getPoint(db, draft.id);
  if (!old) throw new PrayerError('missing');
  const restart = !sameTiming(old.timing, draft.timing) || isPast(old, day);
  if (restart) {
    db.run(
      `UPDATE prayer_points SET text = ?, timing = ?, length = ?, event_day = ?, lead_days = ?, month_day = ?, weekdays = ?,
         start_day = ?, end_day = ?, stopped_day = NULL, updated_at = ? WHERE id = ?`,
      [text, kind, length, eventDay, lead, monthDay, weekdays, day, endFor(draft.timing, day), now, old.id],
    );
  } else {
    db.run('UPDATE prayer_points SET text = ?, updated_at = ? WHERE id = ?', [text, now, old.id]);
  }
  return getPoint(db, old.id) as PrayerPoint;
}

/** Move a point to Past from `day`. A point already stopped keeps its day. */
export function stopPoint(db: SqlDb, id: number, day: string): void {
  if (!isDay(day)) throw new PrayerError('invalid');
  if (!getPoint(db, id)) throw new PrayerError('missing');
  db.run('UPDATE prayer_points SET stopped_day = COALESCE(stopped_day, ?) WHERE id = ?', [day, id]);
}

/** Delete a point for good (owner decision Q1). A missing id is a no-op. */
export function deletePoint(db: SqlDb, id: number): void {
  db.run('DELETE FROM prayer_points WHERE id = ?', [id]);
}

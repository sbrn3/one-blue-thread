import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

// Day boundary (§06): a "day" ends at 4:00 AM local, not midnight.
// Reading at 12:40 AM counts for the day that just ended. Hard-coded;
// not user-configurable.
export const DAY_BOUNDARY_HOUR = 4;
const BOUNDARY_MS = DAY_BOUNDARY_HOUR * 60 * 60 * 1000;

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * 'YYYY-MM-DD' the given instant counts for, honouring the 4 AM boundary.
 * Reads the wall clock (#123): before 04:00 local is the previous calendar
 * day, from 04:00 the current one, on clock-change days too. Subtracting four
 * elapsed hours instead would move the turn to 05:00 or 03:00 on those days
 * and disagree with logicalDateFromOffset, which the reconcile check uses.
 */
export function logicalDate(ts: number, timeZone: string = deviceTimeZone()): string {
  const [date, hour] = formatInTimeZone(new Date(ts), timeZone, 'yyyy-MM-dd HH').split(' ');
  return Number(hour) < DAY_BOUNDARY_HOUR ? addDays(date, -1) : date;
}

export function logicalToday(now: () => number = Date.now): string {
  return logicalDate(now());
}

/**
 * Milliseconds from `now` until the logical day next changes: 4:00 AM local
 * on the following calendar day (S14 item 4: a stale offer closes at the
 * boundary itself). Never negative.
 */
export function msUntilNextDay(now: number, timeZone: string = deviceTimeZone()): number {
  const next = addDays(logicalDate(now, timeZone), 1);
  const boundary = fromZonedTime(`${next}T${String(DAY_BOUNDARY_HOUR).padStart(2, '0')}:00:00`, timeZone).getTime();
  return Math.max(0, boundary - now);
}

/** Device UTC offset in minutes at the given instant (east-positive). */
export function tzOffsetMinutes(ts: number): number {
  return -new Date(ts).getTimezoneOffset();
}

/**
 * §19 invariant 5 — re-derives the logical date from a stored
 * `ts`/`tz_offset` pair directly (no IANA zone lookup, no dependence
 * on the device's CURRENT timezone), so a past event can be checked
 * for internal consistency even if the device has since travelled.
 * Gives the same answer as logicalDate() at every instant (#123): both
 * read the local wall clock, this one from a raw offset instead of a
 * zone name.
 */
export function logicalDateFromOffset(ts: number, tzOffsetMin: number): string {
  const localMs = ts + tzOffsetMin * 60_000 - BOUNDARY_MS;
  return new Date(localMs).toISOString().slice(0, 10);
}

/** Calendar dates after `fromExclusive` up to and including `toInclusive`. */
/** Every stored/derived logical date is exactly YYYY-MM-DD; anything else is a bug. */
const ISO_DATE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export function datesBetween(fromExclusive: string, toInclusive: string): string[] {
  // The loop below compares dates as STRINGS. A malformed bound silently
  // breaks that ordering - "2026-09-06" < "Invalid Date" is true, and stays
  // true for millennia - so the walk becomes an unbounded allocation that
  // pins the JS thread. Fail loudly instead: a surfaced error is recoverable,
  // a frozen launch screen is not.
  if (!ISO_DATE.test(fromExclusive) || !ISO_DATE.test(toInclusive)) {
    throw new Error(
      `datesBetween: expected YYYY-MM-DD bounds, got ${JSON.stringify(fromExclusive)}..${JSON.stringify(toInclusive)}`,
    );
  }
  const out: string[] = [];
  let cursor = fromExclusive;
  // Walk in UTC so DST transitions cannot skip or repeat a date.
  while (cursor < toInclusive) {
    const next = new Date(Date.parse(`${cursor}T00:00:00Z`) + 24 * 60 * 60 * 1000);
    cursor = next.toISOString().slice(0, 10);
    out.push(cursor);
  }
  return out;
}

/**
 * Whole days from `from` to `to`, counting both ends. Pure UTC string
 * arithmetic, so it is unaffected by DST.
 */
export function daysBetweenInclusive(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000) + 1;
}

export function addDays(date: string, days: number): string {
  const next = new Date(Date.parse(`${date}T00:00:00Z`) + days * 24 * 60 * 60 * 1000);
  return next.toISOString().slice(0, 10);
}

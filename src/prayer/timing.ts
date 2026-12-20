// Prayer-point timing: pure day arithmetic on logical (4 AM) dates.
// Every day is a 'YYYY-MM-DD' string; calendar fields are read in UTC from
// the string itself, never from the device clock.
import { addDays } from '../log/time';

export type PrayerLength = 'week' | 'fortnight' | 'month';
export type PrayerLead = 0 | 3 | 7 | 14;

export const LENGTHS: readonly PrayerLength[] = ['week', 'fortnight', 'month'];
export const LEADS: readonly PrayerLead[] = [0, 3, 7, 14];

export type Timing =
  | { kind: 'daily' }
  | { kind: 'length'; length: PrayerLength }
  | { kind: 'date'; eventDay: string; lead: PrayerLead }
  | { kind: 'monthly'; day: number };

export interface PrayerPoint {
  id: number;
  text: string;
  timing: Timing;
  startDay: string;
  endDay: string | null;
  stoppedDay: string | null;
  createdAt: number;
  updatedAt: number;
}

/** The parts of a point the timing rules read. */
export type TimedPoint = Pick<PrayerPoint, 'timing' | 'startDay' | 'endDay' | 'stoppedDay'>;

const ISO_DATE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/** True for a real calendar date written exactly as YYYY-MM-DD. */
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

function parts(day: string): { y: number; m: number; d: number } {
  return { y: Number(day.slice(0, 4)), m: Number(day.slice(5, 7)), d: Number(day.slice(8, 10)) };
}

/** Days in month `m` (1–12) of year `y`. */
export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * "A month" ends on the same day of the next month, clamped to that month's
 * last day, minus one day: 1 Mar → 31 Mar, 18 Dec → 17 Jan,
 * 31 Jan 2027 → 27 Feb 2027 (28 Feb in a leap year).
 */
function monthEnd(startDay: string): string {
  const { y, m, d } = parts(startDay);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const nd = Math.min(d, daysInMonth(ny, nm));
  return addDays(`${ny}-${pad(nm)}-${pad(nd)}`, -1);
}

/** The last day a point with this timing is prayed, or null when it runs on. */
export function endFor(t: Timing, startDay: string): string | null {
  switch (t.kind) {
    case 'daily':
    case 'monthly':
      return null;
    case 'date':
      return t.eventDay;
    case 'length':
      if (t.length === 'week') return addDays(startDay, 6);
      if (t.length === 'fortnight') return addDays(startDay, 13);
      return monthEnd(startDay);
  }
}

export function sameTiming(a: Timing, b: Timing): boolean {
  switch (a.kind) {
    case 'daily':
      return b.kind === 'daily';
    case 'length':
      return b.kind === 'length' && a.length === b.length;
    case 'date':
      return b.kind === 'date' && a.eventDay === b.eventDay && a.lead === b.lead;
    case 'monthly':
      return b.kind === 'monthly' && a.day === b.day;
  }
}

/** Past is derived: stopped, or its last day is behind `day`. */
export function isPast(point: TimedPoint, day: string): boolean {
  return point.stoppedDay !== null || (point.endDay !== null && point.endDay < day);
}

/** Whether the point belongs on `day`'s list. */
export function dueOn(point: TimedPoint, day: string): boolean {
  if (day < point.startDay || isPast(point, day)) return false;
  const t = point.timing;
  switch (t.kind) {
    case 'daily':
    case 'length':
      return true;
    case 'date':
      return day >= addDays(t.eventDay, -t.lead) && day <= t.eventDay;
    case 'monthly': {
      const { y, m, d } = parts(day);
      return d === Math.min(t.day, daysInMonth(y, m));
    }
  }
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Thu 25 Dec", from the string's own calendar fields. */
export function shortDay(day: string): string {
  const { y, m, d } = parts(day);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[weekday]} ${d} ${MONTHS[m - 1]}`;
}

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const unit = n % 10;
  return `${n}${unit === 1 ? 'st' : unit === 2 ? 'nd' : unit === 3 ? 'rd' : 'th'}`;
}

/** One plain line saying when the point is prayed, as of `day`. */
export function describe(point: TimedPoint, day: string): string {
  if (point.stoppedDay !== null) return `Stopped ${shortDay(point.stoppedDay)}`;
  if (point.endDay !== null && point.endDay < day) return `Ended ${shortDay(point.endDay)}`;
  const t = point.timing;
  switch (t.kind) {
    case 'daily':
      return 'Every morning';
    case 'length':
      return `Until ${shortDay(point.endDay ?? endFor(t, point.startDay) ?? point.startDay)}`;
    case 'date':
      return t.lead === 0 ? `On ${shortDay(t.eventDay)}` : `Leading up to ${shortDay(t.eventDay)}`;
    case 'monthly':
      return `On the ${ordinal(t.day)} of each month`;
  }
}

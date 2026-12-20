// prayer-list S04 — the form's draft, pure. What the reader has chosen so
// far, turned into a Timing only once it is whole. Every day is a logical
// (4 AM) 'YYYY-MM-DD' string; months are 'YYYY-MM'.
import { addDays } from '../log/time';
import { cleanText } from './store';
import {
  daysInMonth,
  describe,
  endFor,
  isDay,
  isPast,
  sameTiming,
  shortDay,
  type PrayerLead,
  type PrayerLength,
  type PrayerPoint,
  type Timing,
} from './timing';

export type DraftKind = Timing['kind'];

export interface Draft {
  text: string;
  kind: DraftKind | null;
  length: PrayerLength | null;
  /** The event's month, 'YYYY-MM'. */
  month: string | null;
  /** The event's day of `month`. */
  day: number | null;
  lead: PrayerLead | null;
  /** Monthly: the day of each month, 1–31. */
  monthDay: number | null;
}

export const EMPTY_TIMING = { kind: null, length: null, month: null, day: null, lead: null, monthDay: null } as const;

/** One line: any newline the keyboard or a paste brings becomes a space. */
export function oneLine(text: string): string {
  return text.replace(/[\r\n]+/g, ' ');
}

/**
 * The draft a point opens with: its text and every part of its timing. A Past
 * point keeps its text, but its timing is empty, to be chosen afresh.
 */
export function draftFrom(point: PrayerPoint | null, today: string): Draft {
  if (!point) return { text: '', ...EMPTY_TIMING };
  if (isPast(point, today)) return { text: point.text, ...EMPTY_TIMING };
  const t = point.timing;
  const draft: Draft = { text: point.text, ...EMPTY_TIMING, kind: t.kind };
  switch (t.kind) {
    case 'length':
      return { ...draft, length: t.length };
    case 'date':
      return { ...draft, month: t.eventDay.slice(0, 7), day: Number(t.eventDay.slice(8, 10)), lead: t.lead };
    case 'monthly':
      return { ...draft, monthDay: t.day };
    default:
      return draft;
  }
}

export function sameDraft(a: Draft, b: Draft): boolean {
  return (
    a.text === b.text &&
    a.kind === b.kind &&
    a.length === b.length &&
    a.month === b.month &&
    a.day === b.day &&
    a.lead === b.lead &&
    a.monthDay === b.monthDay
  );
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function monthParts(month: string): { y: number; m: number } {
  return { y: Number(month.slice(0, 4)), m: Number(month.slice(5, 7)) };
}

/** `count` months, starting with today's. */
export function monthsFrom(today: string, count: number): string[] {
  let y = Number(today.slice(0, 4));
  let m = Number(today.slice(5, 7));
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(`${y}-${pad(m)}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export function daysIn(month: string): number {
  const { y, m } = monthParts(month);
  return daysInMonth(y, m);
}

export function dayOf(month: string, d: number): string {
  return `${month}-${pad(d)}`;
}

/** A day already behind today can't be chosen. */
export function dayDisabled(month: string, d: number, today: string): boolean {
  return dayOf(month, d) < today;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "March 2027". */
export function monthLabel(month: string): string {
  const { y, m } = monthParts(month);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** "Mar 2027", for a chip; its spoken name is monthLabel. */
export function monthChip(month: string): string {
  const { y, m } = monthParts(month);
  return `${MONTH_NAMES[m - 1].slice(0, 3)} ${y}`;
}

export type TimingResult = Timing | { error: string };

/** The draft's timing, or what is still missing. */
export function toTiming(draft: Draft, today: string): TimingResult {
  switch (draft.kind) {
    case 'daily':
      return { kind: 'daily' };
    case 'length':
      return draft.length ? { kind: 'length', length: draft.length } : { error: 'Choose how long.' };
    case 'date': {
      if (!draft.month || draft.day === null) return { error: 'Choose the date.' };
      const eventDay = dayOf(draft.month, draft.day);
      if (!isDay(eventDay) || eventDay < today) return { error: 'Choose a date from today on.' };
      if (draft.lead === null) return { error: 'Choose when to start.' };
      return { kind: 'date', eventDay, lead: draft.lead };
    }
    case 'monthly':
      return draft.monthDay !== null && draft.monthDay >= 1 && draft.monthDay <= 31
        ? { kind: 'monthly', day: draft.monthDay }
        : { error: 'Choose the day of the month.' };
    default:
      return { error: 'Choose when.' };
  }
}

export function isTiming(r: TimingResult): r is Timing {
  return !('error' in r);
}

/** Whole enough to save: a line of words and a full timing. */
export function isComplete(draft: Draft, today: string): boolean {
  return cleanText(draft.text) !== '' && isTiming(toTiming(draft, today));
}

/**
 * One plain line saying when the point will be prayed once saved on `today`.
 * A current point whose timing is unchanged keeps its own dates. Null while
 * the timing is incomplete.
 */
export function previewLine(draft: Draft, today: string, point: PrayerPoint | null = null): string | null {
  const timing = toTiming(draft, today);
  if (!isTiming(timing)) return null;
  const kept = point !== null && !isPast(point, today) && sameTiming(point.timing, timing);
  const start = kept ? point.startDay : today;
  const end = kept ? point.endDay : endFor(timing, today);
  switch (timing.kind) {
    case 'daily':
      return 'Every morning, until you move it to Past.';
    case 'length':
      return `Every morning until ${shortDay(end ?? start)}.`;
    case 'date': {
      if (timing.lead === 0) return `${describe({ timing, startDay: start, endDay: end, stoppedDay: null }, today)} only.`;
      const from = addDays(timing.eventDay, -timing.lead);
      return `Every morning from ${shortDay(from > today ? from : today)} to ${shortDay(timing.eventDay)}.`;
    }
    case 'monthly':
      return `${describe({ timing, startDay: start, endDay: end, stoppedDay: null }, today)}.`;
  }
}

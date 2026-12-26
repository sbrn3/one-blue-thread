import { beforeEach, describe, expect, it } from 'vitest';
import type { SqlDb } from '../src/log/db';
import { migrate } from '../src/log/schema';
import { addDays, logicalDate } from '../src/log/time';
import {
  MAX_PRAYER_POINT,
  PrayerError,
  currentPoints,
  deletePoint,
  getPoint,
  pastPoints,
  savePoint,
  stopPoint,
  todayPoints,
} from '../src/prayer/store';
import {
  describe as describeTiming,
  dueOn,
  endFor,
  hasWeekday,
  isPast,
  normaliseWeekdays,
  sameTiming,
  weekdaysLabel,
  type TimedPoint,
  type Timing,
} from '../src/prayer/timing';
import { openTestDb } from './util/testDb';

// Synthetic lines only.
const EXAM = "A friend's exam";
const FAMILY = "Sam's family";

function point(timing: Timing, startDay: string, stoppedDay: string | null = null): TimedPoint {
  return { timing, startDay, endDay: endFor(timing, startDay), stoppedDay };
}

/** Days from `from` through `to` on which the point is due. */
function dueDays(p: TimedPoint, from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (dueOn(p, d)) out.push(d);
  return out;
}

function refusal(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof PrayerError) return e.reason;
    throw e;
  }
  return 'accepted';
}

describe('prayer timing', () => {
  it('daily is due every day from its start and never before', () => {
    const p = point({ kind: 'daily' }, '2026-12-18');
    expect(dueDays(p, '2026-12-15', '2026-12-24')).toEqual([
      '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24',
    ]);
    expect(isPast(p, '2099-01-01')).toBe(false);
  });

  it('a week runs 7 days, a fortnight 14, then the point is Past', () => {
    const week = point({ kind: 'length', length: 'week' }, '2026-12-18');
    expect(week.endDay).toBe('2026-12-24');
    expect(dueDays(week, '2026-12-01', '2027-01-31')).toHaveLength(7);
    expect(isPast(week, '2026-12-24')).toBe(false);
    expect(isPast(week, '2026-12-25')).toBe(true);
    const fortnight = point({ kind: 'length', length: 'fortnight' }, '2026-12-18');
    expect(fortnight.endDay).toBe('2026-12-31');
    expect(dueDays(fortnight, '2026-12-01', '2027-01-31')).toHaveLength(14);
  });

  it('a month ends the same day next month, clamped, minus one day', () => {
    const month = (start: string) => endFor({ kind: 'length', length: 'month' }, start);
    expect(month('2026-03-01')).toBe('2026-03-31');
    expect(month('2026-12-18')).toBe('2027-01-17');
    expect(month('2027-01-31')).toBe('2027-02-27');
    expect(month('2028-01-31')).toBe('2028-02-28');
  });

  it('a date runs up from eventDay − lead through eventDay, across a month end', () => {
    const p = point({ kind: 'date', eventDay: '2027-03-02', lead: 3 }, '2027-02-01');
    expect(dueDays(p, '2027-02-01', '2027-03-10')).toEqual(['2027-02-27', '2027-02-28', '2027-03-01', '2027-03-02']);
    expect(isPast(p, '2027-03-03')).toBe(true);
    const onTheDay = point({ kind: 'date', eventDay: '2027-03-02', lead: 0 }, '2027-02-01');
    expect(dueDays(onTheDay, '2027-02-01', '2027-03-10')).toEqual(['2027-03-02']);
  });

  it('a point added inside its run-up starts on the day it was added', () => {
    const p = point({ kind: 'date', eventDay: '2026-12-25', lead: 14 }, '2026-12-20');
    expect(dueDays(p, '2026-12-01', '2026-12-31')).toEqual([
      '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25',
    ]);
  });

  it('monthly on the 31st falls on 28/29 Feb and 30 Apr', () => {
    const p = point({ kind: 'monthly', day: 31 }, '2027-01-01');
    expect(dueDays(p, '2027-01-01', '2027-05-31')).toEqual([
      '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31',
    ]);
    const leap = point({ kind: 'monthly', day: 31 }, '2028-02-01');
    expect(dueDays(leap, '2028-02-01', '2028-02-29')).toEqual(['2028-02-29']);
    const first = point({ kind: 'monthly', day: 1 }, '2027-01-15');
    expect(dueDays(first, '2027-01-01', '2027-03-31')).toEqual(['2027-02-01', '2027-03-01']);
  });

  it('stopped is Past at once; ended is Past after its last day', () => {
    const stopped = point({ kind: 'daily' }, '2026-12-01', '2026-12-19');
    expect(isPast(stopped, '2026-12-19')).toBe(true);
    expect(dueOn(stopped, '2026-12-19')).toBe(false);
    const ended = point({ kind: 'length', length: 'week' }, '2026-12-19');
    expect(dueOn(ended, '2026-12-25')).toBe(true);
    expect(dueOn(ended, '2026-12-26')).toBe(false);
  });

  it('sameTiming compares kind and every field', () => {
    expect(sameTiming({ kind: 'daily' }, { kind: 'daily' })).toBe(true);
    expect(sameTiming({ kind: 'length', length: 'week' }, { kind: 'length', length: 'month' })).toBe(false);
    expect(sameTiming({ kind: 'date', eventDay: '2027-01-01', lead: 3 }, { kind: 'date', eventDay: '2027-01-01', lead: 7 })).toBe(false);
    expect(sameTiming({ kind: 'monthly', day: 3 }, { kind: 'monthly', day: 3 })).toBe(true);
    expect(sameTiming({ kind: 'monthly', day: 3 }, { kind: 'daily' })).toBe(false);
  });

  it('describes each timing in one plain line from the string, not the clock', () => {
    expect(describeTiming(point({ kind: 'daily' }, '2026-12-18'), '2026-12-18')).toBe('Every morning');
    expect(describeTiming(point({ kind: 'length', length: 'week' }, '2026-12-19'), '2026-12-20')).toBe('Until Fri 25 Dec');
    expect(describeTiming(point({ kind: 'date', eventDay: '2027-03-15', lead: 7 }, '2027-03-01'), '2027-03-01')).toBe(
      'Leading up to Mon 15 Mar',
    );
    expect(describeTiming(point({ kind: 'date', eventDay: '2027-03-15', lead: 0 }, '2027-03-01'), '2027-03-01')).toBe('On Mon 15 Mar');
    expect(describeTiming(point({ kind: 'monthly', day: 1 }, '2026-12-18'), '2026-12-18')).toBe('On the 1st of each month');
    expect(describeTiming(point({ kind: 'monthly', day: 22 }, '2026-12-18'), '2026-12-18')).toBe('On the 22nd of each month');
    expect(describeTiming(point({ kind: 'length', length: 'week' }, '2026-12-19'), '2026-12-26')).toBe('Ended Fri 25 Dec');
    expect(describeTiming(point({ kind: 'daily' }, '2026-12-01', '2026-12-18'), '2026-12-20')).toBe('Stopped Fri 18 Dec');
  });
});

// Masks: bit n = getUTCDay() n. 2026-12-20 is a Sunday.
const SUN = 1;
const MON_WED_FRI = 2 | 8 | 32;
const WEEKDAYS = 62;
const WEEKENDS = 65;

describe('prayer repeats on chosen days (prayer-repeat S01)', () => {
  it('is due only on its weekdays, read from the string', () => {
    const sunday = point({ kind: 'daily', weekdays: SUN }, '2026-12-14');
    expect(dueDays(sunday, '2026-12-14', '2027-01-10')).toEqual(['2026-12-20', '2026-12-27', '2027-01-03', '2027-01-10']);
    const mwf = point({ kind: 'daily', weekdays: MON_WED_FRI }, '2026-12-20');
    expect(dueDays(mwf, '2026-12-20', '2026-12-27')).toEqual(['2026-12-21', '2026-12-23', '2026-12-25']);
    const weekends = point({ kind: 'daily', weekdays: WEEKENDS }, '2026-12-20');
    expect(dueDays(weekends, '2026-12-20', '2026-12-27')).toEqual(['2026-12-20', '2026-12-26', '2026-12-27']);
    // Null and absent both mean every day.
    expect(dueDays(point({ kind: 'daily', weekdays: null }, '2026-12-20'), '2026-12-20', '2026-12-26')).toHaveLength(7);
    // Never before its start, never once Past.
    expect(dueOn(point({ kind: 'daily', weekdays: SUN }, '2026-12-21'), '2026-12-20')).toBe(false);
    expect(dueOn(point({ kind: 'daily', weekdays: SUN }, '2026-12-01', '2026-12-19'), '2026-12-20')).toBe(false);
    // Every weekday across a leap day and a year end.
    for (const [day, n] of [['2028-02-29', 2], ['2026-12-31', 4], ['2027-01-01', 5], ['2027-01-02', 6]] as const) {
      expect(hasWeekday(1 << n, day)).toBe(true);
      expect(hasWeekday(EVERY_BUT(n), day)).toBe(false);
    }
  });

  it('a Sunday point shows from Sunday 4 AM until Monday 4 AM', () => {
    const at = (iso: string) => logicalDate(Date.parse(iso), 'UTC');
    const p = point({ kind: 'daily', weekdays: SUN }, '2026-12-14');
    expect(dueOn(p, at('2026-12-20T03:59:00Z'))).toBe(false); // still Saturday
    expect(dueOn(p, at('2026-12-20T04:01:00Z'))).toBe(true);
    expect(dueOn(p, at('2026-12-21T03:30:00Z'))).toBe(true); // still Sunday
    expect(dueOn(p, at('2026-12-21T04:01:00Z'))).toBe(false);
  });

  it('a Sunday point follows the local 4 AM, away from UTC and across a DST change', () => {
    // Brisbane (UTC+10, no DST): Sunday 4 AM local is Saturday 18:00 UTC.
    const bne = (iso: string) => logicalDate(Date.parse(iso), 'Australia/Brisbane');
    const p = point({ kind: 'daily', weekdays: SUN }, '2026-12-14');
    expect(dueOn(p, bne('2026-12-19T17:59:00Z'))).toBe(false); // Sun 03:59 local, still Saturday
    expect(dueOn(p, bne('2026-12-19T18:01:00Z'))).toBe(true);
    expect(dueOn(p, bne('2026-12-20T17:30:00Z'))).toBe(true); // Mon 03:30 local, still Sunday
    expect(dueOn(p, bne('2026-12-20T18:01:00Z'))).toBe(false);
    // London across DST. logicalDate (src/log/time.ts) moves the instant back four
    // hours and reads the zone's calendar there, so on a change day the boundary
    // follows elapsed time, not the wall clock: Sunday 28 March 2027 (GMT → BST at
    // 01:00 UTC) starts at 05:00 BST; Sunday 31 October 2027 (back to GMT) at 03:00 GMT.
    const lon = (iso: string) => logicalDate(Date.parse(iso), 'Europe/London');
    const q = point({ kind: 'daily', weekdays: SUN }, '2027-03-01');
    expect(dueOn(q, lon('2027-03-28T03:59:00Z'))).toBe(false); // 04:59 BST, still Saturday
    expect(dueOn(q, lon('2027-03-28T04:01:00Z'))).toBe(true); // 05:01 BST
    expect(dueOn(q, lon('2027-03-29T02:30:00Z'))).toBe(true); // Mon 03:30 BST, still Sunday
    expect(dueOn(q, lon('2027-03-29T03:01:00Z'))).toBe(false); // Mon 04:01 BST
    expect(dueOn(q, lon('2027-10-31T02:59:00Z'))).toBe(false); // 02:59 GMT, still Saturday
    expect(dueOn(q, lon('2027-10-31T03:01:00Z'))).toBe(true); // 03:01 GMT
    expect(dueOn(q, lon('2027-11-01T03:59:00Z'))).toBe(true); // Mon 03:59 GMT, still Sunday
    expect(dueOn(q, lon('2027-11-01T04:01:00Z'))).toBe(false);
  });

  it('says the days in words', () => {
    expect(weekdaysLabel(null)).toBe('Every morning');
    expect(weekdaysLabel(undefined)).toBe('Every morning');
    expect(weekdaysLabel(127)).toBe('Every morning');
    expect(weekdaysLabel(SUN)).toBe('Every Sunday');
    expect(weekdaysLabel(2)).toBe('Every Monday');
    expect(weekdaysLabel(WEEKDAYS)).toBe('Weekdays');
    expect(weekdaysLabel(WEEKENDS)).toBe('Weekends');
    expect(weekdaysLabel(MON_WED_FRI)).toBe('Mon, Wed and Fri');
    expect(weekdaysLabel(SUN | 2)).toBe('Mon and Sun');
    expect(weekdaysLabel(126)).toBe('Mon, Tue, Wed, Thu, Fri and Sat');
    expect(describeTiming(point({ kind: 'daily', weekdays: SUN }, '2026-12-20'), '2026-12-20')).toBe('Every Sunday');
    expect(describeTiming(point({ kind: 'daily', weekdays: WEEKENDS }, '2026-12-20'), '2026-12-20')).toBe('Weekends');
    expect(describeTiming(point({ kind: 'daily', weekdays: SUN }, '2026-12-01', '2026-12-18'), '2026-12-20')).toBe('Stopped Fri 18 Dec');
  });

  it('normalises masks: all seven is every day, nothing or out of range is invalid', () => {
    expect(normaliseWeekdays(127)).toBeNull();
    expect(normaliseWeekdays(null)).toBeNull();
    expect(normaliseWeekdays(undefined)).toBeNull();
    expect(normaliseWeekdays(1)).toBe(1);
    expect(normaliseWeekdays(126)).toBe(126);
    for (const bad of [0, 128, -1, 2.5, '1', Number.NaN]) expect(normaliseWeekdays(bad)).toBeUndefined();
  });

  it('sameTiming compares the days; absent, null and all seven alike', () => {
    expect(sameTiming({ kind: 'daily' }, { kind: 'daily', weekdays: null })).toBe(true);
    expect(sameTiming({ kind: 'daily', weekdays: 127 }, { kind: 'daily' })).toBe(true);
    expect(sameTiming({ kind: 'daily', weekdays: SUN }, { kind: 'daily', weekdays: SUN })).toBe(true);
    expect(sameTiming({ kind: 'daily', weekdays: SUN }, { kind: 'daily' })).toBe(false);
    expect(sameTiming({ kind: 'daily' }, { kind: 'daily', weekdays: WEEKDAYS })).toBe(false);
    expect(sameTiming({ kind: 'daily', weekdays: SUN }, { kind: 'daily', weekdays: WEEKENDS })).toBe(false);
  });
});

function EVERY_BUT(n: number): number {
  return 127 & ~(1 << n);
}

describe('prayer store', () => {
  let db: SqlDb;
  const NOW = 1_800_000_000_000;

  beforeEach(() => {
    db = openTestDb();
    migrate(db);
  });

  it('today moves on at the 4 AM boundary', () => {
    const at = (hhmm: string) => logicalDate(Date.parse(`2026-12-20T${hhmm}:00Z`), 'UTC');
    expect(at('03:59')).toBe('2026-12-19');
    expect(at('04:01')).toBe('2026-12-20');
    savePoint(db, { text: EXAM, timing: { kind: 'date', eventDay: '2026-12-19', lead: 3 } }, '2026-12-18', NOW);
    savePoint(db, { text: FAMILY, timing: { kind: 'daily' } }, '2026-12-18', NOW);
    expect(todayPoints(db, at('03:59')).map((p) => p.text)).toEqual([EXAM, FAMILY]);
    expect(todayPoints(db, at('04:01')).map((p) => p.text)).toEqual([FAMILY]);
    expect(pastPoints(db, at('04:01')).map((p) => p.text)).toEqual([EXAM]);
  });

  it("a date save at 04:01 refuses the previous day's date that a 03:59 save accepts", () => {
    const day = (hhmm: string) => logicalDate(Date.parse(`2026-12-20T${hhmm}:00Z`), 'UTC');
    const timing: Timing = { kind: 'date', eventDay: '2026-12-19', lead: 0 };
    expect(refusal(() => savePoint(db, { text: EXAM, timing }, day('04:01'), NOW))).toBe('invalid');
    expect(refusal(() => savePoint(db, { text: EXAM, timing }, day('03:59'), NOW))).toBe('accepted');
  });

  it('refuses blank lines and timings outside their sets, and caps at 200 characters', () => {
    const day = '2026-12-20';
    expect(refusal(() => savePoint(db, { text: '   ', timing: { kind: 'daily' } }, day, NOW))).toBe('blank');
    const bad: unknown[] = [
      { kind: 'monthly', day: 32 },
      { kind: 'monthly', day: 0 },
      { kind: 'monthly', day: 1.5 },
      { kind: 'length', length: 'year' },
      { kind: 'date', eventDay: '2026-12-25', lead: 5 },
      { kind: 'date', eventDay: '2026-02-30', lead: 0 },
      { kind: 'hourly' },
    ];
    for (const timing of bad) expect(refusal(() => savePoint(db, { text: EXAM, timing: timing as Timing }, day, NOW))).toBe('invalid');
    expect(db.all('SELECT id FROM prayer_points')).toEqual([]);

    const saved = savePoint(db, { text: `  ${'x'.repeat(250)}  `, timing: { kind: 'daily' } }, day, NOW);
    expect(saved.text).toHaveLength(MAX_PRAYER_POINT);
  });

  it('a new point starts today; current is id order, past is newest-ended first', () => {
    const day = '2026-12-01';
    const a = savePoint(db, { text: 'One', timing: { kind: 'length', length: 'week' } }, day, NOW);
    const b = savePoint(db, { text: 'Two', timing: { kind: 'daily' } }, day, NOW);
    const c = savePoint(db, { text: 'Three', timing: { kind: 'daily' } }, day, NOW);
    expect(a.startDay).toBe(day);
    expect(a.endDay).toBe('2026-12-07');
    expect(currentPoints(db, day).map((p) => p.id)).toEqual([a.id, b.id, c.id]);
    stopPoint(db, c.id, '2026-12-10');
    expect(currentPoints(db, '2026-12-10').map((p) => p.id)).toEqual([b.id]);
    expect(pastPoints(db, '2026-12-10').map((p) => p.id)).toEqual([c.id, a.id]);
    deletePoint(db, a.id);
    expect(getPoint(db, a.id)).toBeNull();
    expect(pastPoints(db, '2026-12-10').map((p) => p.id)).toEqual([c.id]);
  });

  it('a text-only edit keeps start_day and end_day', () => {
    const p = savePoint(db, { text: EXAM, timing: { kind: 'length', length: 'fortnight' } }, '2026-12-01', NOW);
    const edited = savePoint(db, { id: p.id, text: FAMILY, timing: { kind: 'length', length: 'fortnight' } }, '2026-12-05', NOW + 1);
    expect(edited.text).toBe(FAMILY);
    expect(edited.startDay).toBe('2026-12-01');
    expect(edited.endDay).toBe('2026-12-14');
    expect(edited.updatedAt).toBe(NOW + 1);
    expect(edited.createdAt).toBe(NOW);
  });

  it('a timing edit restarts the timing', () => {
    const p = savePoint(db, { text: EXAM, timing: { kind: 'length', length: 'fortnight' } }, '2026-12-01', NOW);
    const edited = savePoint(db, { id: p.id, text: EXAM, timing: { kind: 'length', length: 'week' } }, '2026-12-05', NOW);
    expect(edited.startDay).toBe('2026-12-05');
    expect(edited.endDay).toBe('2026-12-11');
    expect(edited.timing).toEqual({ kind: 'length', length: 'week' });
  });

  it('writes NULL for all seven days and the mask otherwise', () => {
    const column = (id: number) => db.get<{ weekdays: number | null }>('SELECT weekdays FROM prayer_points WHERE id = ?', [id])?.weekdays;
    const plain = savePoint(db, { text: EXAM, timing: { kind: 'daily' } }, '2026-12-20', NOW);
    const all = savePoint(db, { text: EXAM, timing: { kind: 'daily', weekdays: 127 } }, '2026-12-20', NOW);
    const sunday = savePoint(db, { text: FAMILY, timing: { kind: 'daily', weekdays: SUN } }, '2026-12-20', NOW);
    expect(column(plain.id)).toBeNull();
    expect(column(all.id)).toBeNull();
    expect(column(sunday.id)).toBe(SUN);
    expect(plain.timing).toEqual({ kind: 'daily' });
    expect(all.timing).toEqual({ kind: 'daily' });
    expect(sunday.timing).toEqual({ kind: 'daily', weekdays: SUN });
    expect(todayPoints(db, '2026-12-20').map((p) => p.id)).toEqual([plain.id, all.id, sunday.id]);
    expect(todayPoints(db, '2026-12-21').map((p) => p.id)).toEqual([plain.id, all.id]);
    expect(currentPoints(db, '2026-12-21').map((p) => p.id)).toEqual([plain.id, all.id, sunday.id]);
    for (const bad of [0, 128, 2.5]) {
      expect(refusal(() => savePoint(db, { text: EXAM, timing: { kind: 'daily', weekdays: bad } }, '2026-12-20', NOW))).toBe('invalid');
    }
  });

  it('a days change restarts the timing; the same days keep it', () => {
    const p = savePoint(db, { text: EXAM, timing: { kind: 'daily' } }, '2026-12-14', NOW);
    const same = savePoint(db, { id: p.id, text: FAMILY, timing: { kind: 'daily', weekdays: 127 } }, '2026-12-16', NOW);
    expect(same.startDay).toBe('2026-12-14');
    const weekly = savePoint(db, { id: p.id, text: FAMILY, timing: { kind: 'daily', weekdays: SUN } }, '2026-12-18', NOW);
    expect(weekly.startDay).toBe('2026-12-18');
    expect(weekly.timing).toEqual({ kind: 'daily', weekdays: SUN });
    const monthly = savePoint(db, { id: p.id, text: FAMILY, timing: { kind: 'monthly', day: 3 } }, '2026-12-19', NOW);
    expect(monthly.timing).toEqual({ kind: 'monthly', day: 3 });
    expect(db.get<{ weekdays: number | null }>('SELECT weekdays FROM prayer_points WHERE id = ?', [p.id])?.weekdays).toBeNull();
  });

  it('saving again from Past restarts the timing and clears stopped', () => {
    const p = savePoint(db, { text: EXAM, timing: { kind: 'length', length: 'week' } }, '2026-12-01', NOW);
    stopPoint(db, p.id, '2026-12-03');
    const again = savePoint(db, { id: p.id, text: EXAM, timing: { kind: 'length', length: 'week' } }, '2026-12-20', NOW);
    expect(again.stoppedDay).toBeNull();
    expect(again.startDay).toBe('2026-12-20');
    expect(again.endDay).toBe('2026-12-26');
    expect(currentPoints(db, '2026-12-20').map((x) => x.id)).toEqual([p.id]);

    const ended = savePoint(db, { text: FAMILY, timing: { kind: 'length', length: 'week' } }, '2026-11-01', NOW);
    const renewed = savePoint(db, { id: ended.id, text: FAMILY, timing: { kind: 'length', length: 'week' } }, '2026-12-20', NOW);
    expect(renewed.startDay).toBe('2026-12-20');
  });

  it("no refusal ever carries the point's words", () => {
    const secret = "Sam's family — a private line";
    const p = savePoint(db, { text: secret, timing: { kind: 'daily' } }, '2026-12-20', NOW);
    const attempts = [
      () => savePoint(db, { id: p.id, text: secret, timing: { kind: 'monthly', day: 40 } }, '2026-12-20', NOW),
      () => savePoint(db, { id: 999, text: secret, timing: { kind: 'daily' } }, '2026-12-20', NOW),
      () => savePoint(db, { text: secret, timing: { kind: 'date', eventDay: '2026-01-01', lead: 0 } }, '2026-12-20', NOW),
      () => stopPoint(db, 999, '2026-12-20'),
    ];
    for (const attempt of attempts) {
      let caught: unknown;
      try {
        attempt();
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(PrayerError);
      const err = caught as PrayerError;
      expect(`${err.message} ${err.stack ?? ''} ${JSON.stringify(err)}`).not.toContain('private line');
    }
  });

  it('writes nothing to events', () => {
    savePoint(db, { text: EXAM, timing: { kind: 'daily' } }, '2026-12-20', NOW);
    expect(db.all('SELECT id FROM events')).toEqual([]);
  });
});

// prayer-list S04 — the form's draft.
import {
  dayDisabled,
  daysIn,
  draftFrom,
  isComplete,
  monthLabel,
  monthsFrom,
  oneLine,
  previewLine,
  sameDraft,
  toggleWeekday,
  toTiming,
  weekdayLayout,
  withKind,
  type Draft,
} from '../src/prayer/draft';

const BLANK: Draft = { text: '', kind: null, length: null, month: null, day: null, lead: null, monthDay: null, weekdays: 127 };

function stored(timing: Timing, startDay: string, stoppedDay: string | null = null) {
  return { id: 7, text: EXAM, createdAt: 1, updatedAt: 1, ...point(timing, startDay, stoppedDay) };
}

describe('prayer draft (S04)', () => {
  const TODAY = '2026-12-20';

  it('repeats: days round-trip through the draft and its preview', () => {
    const d = { ...BLANK, text: EXAM, kind: 'daily' as const };
    expect(toTiming(d, TODAY)).toEqual({ kind: 'daily' });
    expect(toTiming({ ...d, weekdays: SUN }, TODAY)).toEqual({ kind: 'daily', weekdays: SUN });
    expect(toTiming({ ...d, weekdays: 0 }, TODAY)).toHaveProperty('error');
    expect(previewLine({ ...d, weekdays: SUN }, TODAY)).toBe('Every Sunday, until you move it to Past.');
    expect(previewLine({ ...d, weekdays: MON_WED_FRI }, TODAY)).toBe('Mon, Wed and Fri, until you move it to Past.');
    expect(previewLine({ ...d, weekdays: WEEKDAYS }, TODAY)).toBe('Weekdays, until you move it to Past.');
    const weekly = stored({ kind: 'daily', weekdays: SUN }, TODAY);
    expect(draftFrom(weekly, TODAY)).toEqual({ ...BLANK, text: EXAM, kind: 'daily', weekdays: SUN });
    expect(sameDraft(draftFrom(weekly, TODAY), draftFrom(weekly, TODAY))).toBe(true);
    expect(sameDraft(draftFrom(weekly, TODAY), { ...draftFrom(weekly, TODAY), weekdays: WEEKENDS })).toBe(false);
    // A Past point chooses its days afresh.
    expect(draftFrom(stored({ kind: 'daily', weekdays: SUN }, '2026-12-01', '2026-12-10'), TODAY)).toEqual({ ...BLANK, text: EXAM });
  });

  it('repeats: seven day chips share one row whenever seven fit at 44 points', () => {
    const fit = (w: number, scale: number) => weekdayLayout(w, scale, 44);
    expect(fit(0, 1)).toBeNull();
    for (const [w, scale, perRow] of [[312, 1, 7], [330, 1, 7], [412, 1, 7], [312, 2, 4], [330, 2, 4], [412, 2, 7]] as const) {
      const l = fit(w, scale)!;
      expect(l.perRow).toBe(perRow);
      expect(l.width).toBeGreaterThanOrEqual(44);
      expect(l.width).toBeGreaterThanOrEqual(21 + 14 * scale);
      expect(l.gap).toBeGreaterThanOrEqual(0);
      expect(l.gap).toBeLessThanOrEqual(2);
      // The row never fills its width exactly: float32 layout would wrap the last chip.
      expect(l.perRow * l.width + (l.perRow - 1) * l.gap).toBeLessThanOrEqual(w - 0.25);
    }
    // 360-dp phone at 100%: the gap shrinks to fit, never below 0.
    expect(fit(312, 1)!.gap).toBeCloseTo(3.5 / 6);
    expect(fit(412, 1)!.gap).toBe(2);
    // The wrapped branch never gives a chip less than its need; a row too narrow
    // for four at that need takes fewer.
    for (const [w, scale] of [[312, 2], [200, 2], [150, 2], [140, 3], [120, 1]] as const) {
      const l = fit(w, scale)!;
      const need = Math.max(44, 21 + 14 * scale);
      if (l.perRow < 7) expect(l.width, `${w} @ ${scale}`).toBeGreaterThanOrEqual(need);
      expect(l.perRow * l.width + (l.perRow - 1) * l.gap).toBeLessThanOrEqual(w - 0.25);
    }
    expect(fit(150, 2)!.perRow).toBe(2);
    expect(fit(200, 2)!.perRow).toBe(3);
  });

  it('repeats: the last day stays on', () => {
    expect(toggleWeekday(127, 1)).toBe(125);
    expect(toggleWeekday(SUN, 1)).toBe(SUN | 2);
    expect(toggleWeekday(SUN, 0)).toBeNull();
    let mask = 127;
    for (const n of [1, 2, 3, 4, 5, 6]) mask = toggleWeekday(mask, n) as number;
    expect(mask).toBe(SUN);
  });

  it('repeats: the opened days survive a switch to Monthly and back', () => {
    const opened = draftFrom(stored({ kind: 'daily', weekdays: SUN }, TODAY), TODAY);
    const monthly = withKind(opened, opened, 'monthly');
    expect(monthly.kind).toBe('monthly');
    expect(monthly.weekdays).toBe(127);
    const back = withKind({ ...monthly, monthDay: 4 }, opened, 'daily');
    expect(back.weekdays).toBe(SUN);
    expect(sameDraft(back, opened)).toBe(true);
    expect(withKind(opened, opened, 'daily')).toBe(opened);
    // A new point starts with all seven days on.
    expect(withKind(draftFrom(null, TODAY), draftFrom(null, TODAY), 'daily').weekdays).toBe(127);
  });

  it('refuses incomplete drafts', () => {
    expect(toTiming(BLANK, TODAY)).toEqual({ error: 'Choose when.' });
    expect(toTiming({ ...BLANK, kind: 'length' }, TODAY)).toHaveProperty('error');
    expect(toTiming({ ...BLANK, kind: 'date', month: '2027-03' }, TODAY)).toHaveProperty('error');
    expect(toTiming({ ...BLANK, kind: 'date', month: '2027-03', day: 15 }, TODAY)).toHaveProperty('error');
    expect(toTiming({ ...BLANK, kind: 'date', month: '2026-12', day: 19, lead: 0 }, TODAY)).toHaveProperty('error');
    expect(toTiming({ ...BLANK, kind: 'date', month: '2027-02', day: 29, lead: 0 }, TODAY)).toHaveProperty('error');
    expect(toTiming({ ...BLANK, kind: 'monthly' }, TODAY)).toHaveProperty('error');
    expect(isComplete({ ...BLANK, text: '   ', kind: 'daily' }, TODAY)).toBe(false);
    expect(isComplete({ ...BLANK, text: EXAM }, TODAY)).toBe(false);
  });

  it('turns a whole draft into its timing', () => {
    expect(toTiming({ ...BLANK, kind: 'daily' }, TODAY)).toEqual({ kind: 'daily' });
    expect(toTiming({ ...BLANK, kind: 'length', length: 'month' }, TODAY)).toEqual({ kind: 'length', length: 'month' });
    expect(toTiming({ ...BLANK, kind: 'date', month: '2026-12', day: 20, lead: 3 }, TODAY)).toEqual({
      kind: 'date',
      eventDay: '2026-12-20',
      lead: 3,
    });
    expect(toTiming({ ...BLANK, kind: 'monthly', monthDay: 31 }, TODAY)).toEqual({ kind: 'monthly', day: 31 });
    expect(isComplete({ ...BLANK, text: FAMILY, kind: 'daily' }, TODAY)).toBe(true);
  });

  it('offers months from today on, and days that respect today and leap years', () => {
    const months = monthsFrom(TODAY, 13);
    expect(months).toHaveLength(13);
    expect(months[0]).toBe('2026-12');
    expect(months[1]).toBe('2027-01');
    expect(months[12]).toBe('2027-12');
    expect(daysIn('2027-02')).toBe(28);
    expect(daysIn('2028-02')).toBe(29);
    expect(daysIn('2026-12')).toBe(31);
    expect(dayDisabled('2026-12', 19, TODAY)).toBe(true);
    expect(dayDisabled('2026-12', 20, TODAY)).toBe(false);
    expect(dayDisabled('2027-01', 1, TODAY)).toBe(false);
  });

  it('names a month aloud', () => {
    expect(monthLabel('2027-03')).toBe('March 2027');
    expect(monthLabel('2026-12')).toBe('December 2026');
  });

  it('previews each timing in one line', () => {
    const d = { ...BLANK, text: EXAM };
    expect(previewLine(BLANK, TODAY)).toBeNull();
    expect(previewLine({ ...d, kind: 'daily' }, TODAY)).toBe('Every morning, until you move it to Past.');
    expect(previewLine({ ...d, kind: 'length', length: 'week' }, TODAY)).toBe('Every morning until Sat 26 Dec.');
    expect(previewLine({ ...d, kind: 'date', month: '2027-03', day: 15, lead: 0 }, TODAY)).toBe('On Mon 15 Mar only.');
    expect(previewLine({ ...d, kind: 'date', month: '2027-03', day: 15, lead: 7 }, TODAY)).toBe('Every morning from Mon 8 Mar to Mon 15 Mar.');
    expect(previewLine({ ...d, kind: 'date', month: '2026-12', day: 22, lead: 14 }, TODAY)).toBe('Every morning from Sun 20 Dec to Tue 22 Dec.');
    expect(previewLine({ ...d, kind: 'monthly', monthDay: 31 }, TODAY)).toBe('On the 31st of each month.');
    // An unchanged timing keeps the point's own dates.
    const p = stored({ kind: 'length', length: 'fortnight' }, '2026-12-15');
    expect(previewLine(draftFrom(p, TODAY), TODAY, p)).toBe('Every morning until Mon 28 Dec.');
  });

  it('pre-fills every kind, length included, and clears a Past point\'s timing', () => {
    expect(draftFrom(null, TODAY)).toEqual(BLANK);
    expect(draftFrom(stored({ kind: 'daily' }, TODAY), TODAY)).toEqual({ ...BLANK, text: EXAM, kind: 'daily' });
    expect(draftFrom(stored({ kind: 'length', length: 'fortnight' }, TODAY), TODAY)).toEqual({ ...BLANK, text: EXAM, kind: 'length', length: 'fortnight' });
    expect(draftFrom(stored({ kind: 'date', eventDay: '2027-03-15', lead: 7 }, TODAY), TODAY)).toEqual({
      ...BLANK,
      text: EXAM,
      kind: 'date',
      month: '2027-03',
      day: 15,
      lead: 7,
    });
    expect(draftFrom(stored({ kind: 'monthly', day: 9 }, TODAY), TODAY)).toEqual({ ...BLANK, text: EXAM, kind: 'monthly', monthDay: 9 });
    expect(draftFrom(stored({ kind: 'daily' }, '2026-12-01', '2026-12-10'), TODAY)).toEqual({ ...BLANK, text: EXAM });
    expect(draftFrom(stored({ kind: 'length', length: 'week' }, '2026-11-01'), TODAY)).toEqual({ ...BLANK, text: EXAM });
  });

  it('needs a baseline frozen at open: the same point drafts differently after 4 AM', () => {
    // A fortnight started 14 days ago ends today: current today, Past tomorrow.
    const p = stored({ kind: 'length', length: 'fortnight' }, '2026-12-07');
    const opened = draftFrom(p, TODAY);
    expect(opened.kind).toBe('length');
    expect(sameDraft(opened, draftFrom(p, '2026-12-21'))).toBe(false);
    // The form compares its draft only with what opened, so nothing reads as changed.
    expect(sameDraft(opened, { ...opened })).toBe(true);
  });

  it('keeps a draft to one line and knows when it changed', () => {
    expect(oneLine(`${EXAM}\nand\r\nmore`)).toBe(`${EXAM} and more`);
    const p = stored({ kind: 'daily' }, TODAY);
    expect(sameDraft(draftFrom(p, TODAY), draftFrom(p, TODAY))).toBe(true);
    expect(sameDraft(draftFrom(p, TODAY), { ...draftFrom(p, TODAY), text: FAMILY })).toBe(false);
  });
});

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
  isPast,
  sameTiming,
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

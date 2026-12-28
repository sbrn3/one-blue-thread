import { describe, expect, it } from 'vitest';
import { addDays, datesBetween, logicalDate, logicalDateFromOffset } from '../src/log/time';

const NY = 'America/New_York';

describe('4 AM day boundary (§06)', () => {
  it('12:40 AM counts for the day that just ended', () => {
    // 2026-07-14 00:40 in New York = 04:40 UTC (EDT, UTC-4)
    const ts = Date.UTC(2026, 6, 14, 4, 40);
    expect(logicalDate(ts, NY)).toBe('2026-07-13');
  });

  it('4:01 AM counts for the new day', () => {
    const ts = Date.UTC(2026, 6, 14, 8, 1); // 04:01 EDT
    expect(logicalDate(ts, NY)).toBe('2026-07-14');
  });

  it('is exact at the boundary: 3:59 → previous day, 4:00 → new day', () => {
    expect(logicalDate(Date.UTC(2026, 6, 14, 7, 59), NY)).toBe('2026-07-13');
    expect(logicalDate(Date.UTC(2026, 6, 14, 8, 0), NY)).toBe('2026-07-14');
  });

  it('survives the DST fall-back night (Nov 1 2026, US)', () => {
    // 01:30 EDT (05:30 UTC) and the repeated 01:30 EST (06:30 UTC)
    // both fall before 4 AM → both count for Oct 31.
    expect(logicalDate(Date.UTC(2026, 10, 1, 5, 30), NY)).toBe('2026-10-31');
    expect(logicalDate(Date.UTC(2026, 10, 1, 6, 30), NY)).toBe('2026-10-31');
    // 05:00 EST is past the boundary → Nov 1.
    expect(logicalDate(Date.UTC(2026, 10, 1, 10, 0), NY)).toBe('2026-11-01');
  });

  it('respects an explicit non-device timezone', () => {
    const ts = Date.UTC(2026, 6, 14, 1, 0); // 10:00 in Tokyo, 21:00 (Jul 13) in NY
    expect(logicalDate(ts, 'Asia/Tokyo')).toBe('2026-07-14');
    expect(logicalDate(ts, NY)).toBe('2026-07-13');
  });
});

describe('date arithmetic', () => {
  it('datesBetween is exclusive-from, inclusive-to', () => {
    expect(datesBetween('2026-07-10', '2026-07-13')).toEqual([
      '2026-07-11',
      '2026-07-12',
      '2026-07-13',
    ]);
    expect(datesBetween('2026-07-13', '2026-07-13')).toEqual([]);
  });

  it('crosses month and DST boundaries without skipping a date', () => {
    const dates = datesBetween('2026-10-30', '2026-11-02');
    expect(dates).toEqual(['2026-10-31', '2026-11-01', '2026-11-02']);
  });

  it('addDays matches the Leitner intervals use-case', () => {
    expect(addDays('2026-07-14', 1)).toBe('2026-07-15');
    expect(addDays('2026-07-14', 60)).toBe('2026-09-12');
  });
});

// #123: on a clock-change day the logical day still turns at 04:00 on the wall clock.
describe('4 AM wall-clock boundary on clock-change days (#123)', () => {
  const at = (iso: string) => Date.parse(iso);
  const pins: [zone: string, label: string, before: string, after: string, oldDay: string, newDay: string][] = [
    // London springs forward 2027-03-28 01:00 UTC: 03:59 BST = 02:59Z, 04:00 BST = 03:00Z.
    ['Europe/London', 'spring forward', '2027-03-28T02:59:00Z', '2027-03-28T03:00:00Z', '2027-03-27', '2027-03-28'],
    // London falls back 2027-10-31 01:00 UTC: 03:59 GMT = 03:59Z, 04:00 GMT = 04:00Z.
    ['Europe/London', 'fall back', '2027-10-31T03:59:00Z', '2027-10-31T04:00:00Z', '2027-10-30', '2027-10-31'],
    // New York springs forward 2027-03-14: 03:59 EDT = 07:59Z, 04:00 EDT = 08:00Z.
    ['America/New_York', 'spring forward', '2027-03-14T07:59:00Z', '2027-03-14T08:00:00Z', '2027-03-13', '2027-03-14'],
    // New York falls back 2027-11-07: 03:59 EST = 08:59Z, 04:00 EST = 09:00Z.
    ['America/New_York', 'fall back', '2027-11-07T08:59:00Z', '2027-11-07T09:00:00Z', '2027-11-06', '2027-11-07'],
    // Lord Howe ends DST 2027-04-04 (02:00 +11:00 to 01:30 +10:30): 03:59 = 17:29Z, 04:00 = 17:30Z.
    ['Australia/Lord_Howe', '30-minute fall back', '2027-04-03T17:29:00Z', '2027-04-03T17:30:00Z', '2027-04-03', '2027-04-04'],
    // Lord Howe starts DST 2027-10-03 (02:00 +10:30 to 02:30 +11:00): 03:59 = 16:59Z, 04:00 = 17:00Z.
    ['Australia/Lord_Howe', '30-minute spring forward', '2027-10-02T16:59:00Z', '2027-10-02T17:00:00Z', '2027-10-02', '2027-10-03'],
    // Brisbane has no DST: 03:59 AEST = 17:59Z, 04:00 AEST = 18:00Z.
    ['Australia/Brisbane', 'no clock change', '2027-06-30T17:59:00Z', '2027-06-30T18:00:00Z', '2027-06-30', '2027-07-01'],
  ];

  for (const [zone, label, before, after, oldDay, newDay] of pins) {
    it(`${zone} ${label}: 03:59 local is the old day, 04:00 local the new one`, () => {
      expect(logicalDate(at(before), zone)).toBe(oldDay);
      expect(logicalDate(at(after), zone)).toBe(newDay);
    });
  }

  it('the spring-forward hour in London counts for the new day (the #123 demo)', () => {
    // 2027-03-28 03:30 UTC is 04:30 BST.
    expect(logicalDate(at('2027-03-28T03:30:00Z'), 'Europe/London')).toBe('2027-03-28');
  });

  // The zone's UTC offset in minutes at `ts`, read from Intl's wall clock the way
  // Date#getTimezoneOffset reports it on the device. Not date-fns-tz's
  // getTimezoneOffset: it still answers +11:00 after Lord Howe's 30-minute fall back.
  const formats = new Map<string, Intl.DateTimeFormat>();
  const offsetMinutes = (zone: string, ts: number): number => {
    let format = formats.get(zone);
    if (!format) {
      format = new Intl.DateTimeFormat('en-US', {
        timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
      });
      formats.set(zone, format);
    }
    const parts = format.formatToParts(ts);
    const n = (type: string) => Number(parts.find((p) => p.type === type)!.value);
    const wall = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
    return Math.round((wall - Math.floor(ts / 1000) * 1000) / 60_000);
  };

  it('reads Lord Howe offsets across its 30-minute change', () => {
    expect(offsetMinutes('Australia/Lord_Howe', at('2027-04-03T14:30:00Z'))).toBe(660);
    expect(offsetMinutes('Australia/Lord_Howe', at('2027-04-03T17:00:00Z'))).toBe(630);
  });

  it('agrees with logicalDateFromOffset every 15 minutes through 2027', () => {
    const start = Date.UTC(2027, 0, 1);
    const end = Date.UTC(2028, 0, 1);
    const step = 15 * 60_000;
    for (const zone of ['Europe/London', 'America/New_York', 'Australia/Brisbane', 'Australia/Lord_Howe']) {
      let mismatches = 0;
      let first = '';
      for (let ts = start; ts < end; ts += step) {
        const fromZone = logicalDate(ts, zone);
        const fromOffset = logicalDateFromOffset(ts, offsetMinutes(zone, ts));
        if (fromZone !== fromOffset) {
          mismatches += 1;
          if (!first) first = `${new Date(ts).toISOString()} ${fromZone} != ${fromOffset}`;
        }
      }
      expect(first, zone).toBe('');
      expect(mismatches, zone).toBe(0);
    }
  }, 60_000);
});

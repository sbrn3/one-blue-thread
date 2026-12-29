import { describe, expect, it } from 'vitest';
import { Log, meta } from '../src/log/log';
import {
  RECONCILE_STEPS,
  checkInvariants,
  closeDay,
  reconcile,
  type ReconcileContext,
  type ReconcileSteps,
} from '../src/log/reconcile';
import { migrate } from '../src/log/schema';
import { openTestDb } from './util/testDb';

function setup(): ReconcileContext {
  const db = openTestDb();
  migrate(db);
  const log = new Log({ db, buildSha: 'test-sha' });
  return { db, log };
}

describe('reconcile() (§13.4)', () => {
  const countingSteps = (calls: string[]): ReconcileSteps => ({
    closeDay: (_ctx, d) => calls.push(`close:${d}`),
    checkInvariants: () => {},
  });

  it('walks each day once, advances the watermark, and re-running is a no-op', () => {
    const ctx = setup();
    meta.set(ctx.db, 'watermark', '2026-07-10');

    const calls: string[] = [];
    reconcile(ctx, countingSteps(calls), '2026-07-13');
    expect(calls).toEqual(['close:2026-07-11', 'close:2026-07-12', 'close:2026-07-13']);
    expect(meta.get(ctx.db, 'watermark')).toBe('2026-07-13');

    reconcile(ctx, countingSteps(calls), '2026-07-13');
    expect(calls).toHaveLength(3); // byte-identical no-op
  });

  it('does nothing before onboarding sets the watermark', () => {
    const ctx = setup();
    const calls: string[] = [];
    reconcile(ctx, countingSteps(calls), '2026-07-13');
    expect(calls).toHaveLength(0);
  });

  it('derives 3 days rows with no violations when the watermark is 3 days ago, and a second run is a no-op', () => {
    const ctx = setup();
    meta.set(ctx.db, 'watermark', '2026-07-10');
    ctx.db.run(
      `INSERT INTO events (ts, tz_offset, local_date, type, book, chapter, build_sha)
       VALUES (?, 0, '2026-07-11', 'seal', 'john', 3, 'test-sha')`,
      [Date.UTC(2026, 6, 11, 12, 0, 0)],
    );

    reconcile(ctx, RECONCILE_STEPS, '2026-07-13');

    const rows = ctx.db.all<{ local_date: string; sealed: number; disturbed: number }>(
      'SELECT local_date, sealed, disturbed FROM days ORDER BY local_date',
    );
    expect(rows).toEqual([
      { local_date: '2026-07-11', sealed: 1, disturbed: 0 },
      { local_date: '2026-07-12', sealed: 0, disturbed: 0 },
      { local_date: '2026-07-13', sealed: 0, disturbed: 0 },
    ]);
    expect(meta.get(ctx.db, 'watermark')).toBe('2026-07-13');
    expect(meta.get(ctx.db, 'invariant_failed')).toBeNull();

    // Re-running is a no-op.
    reconcile(ctx, RECONCILE_STEPS, '2026-07-13');
    expect(ctx.db.all('SELECT local_date, sealed, disturbed FROM days ORDER BY local_date')).toEqual(rows);
    expect(meta.get(ctx.db, 'watermark')).toBe('2026-07-13');
    expect(meta.get(ctx.db, 'invariant_failed')).toBeNull();
  });

  it('writes the watermark last in each date transaction so a failure leaves the watermark behind', () => {
    const ctx = setup();
    meta.set(ctx.db, 'watermark', '2026-07-10');
    const failingSteps: ReconcileSteps = {
      closeDay,
      checkInvariants: (_c, d) => {
        if (d === '2026-07-12') throw new Error('boom');
      },
    };

    expect(() => reconcile(ctx, failingSteps, '2026-07-13')).toThrow('boom');
    expect(meta.get(ctx.db, 'watermark')).toBe('2026-07-11');
    expect(
      ctx.db.all<{ local_date: string }>('SELECT local_date FROM days ORDER BY local_date').map((r) => r.local_date),
    ).toEqual(['2026-07-11']);
  });
});

describe('closeDay (§13.4 reconcile step 1)', () => {
  it("derives the days row from that date's events, same as Log.rebuildDays", () => {
    const ctx = setup();
    ctx.log.write({ type: 'seal', book: 'john', chapter: 3, before_nudge: 1 });
    const date = ctx.db.get<{ local_date: string }>('SELECT local_date FROM events')!.local_date;

    closeDay(ctx, date);

    const day = ctx.db.get<{ sealed: number; book: string; disturbed: number }>(
      'SELECT * FROM days WHERE local_date = ?',
      [date],
    );
    expect(day?.sealed).toBe(1);
    expect(day?.book).toBe('john');
    expect(day?.disturbed).toBe(0);
  });

  it("has no transaction of its own — safe to call inside reconcile's outer transaction", () => {
    const ctx = setup();
    ctx.log.write({ type: 'seal', book: 'john', chapter: 3 });
    const date = ctx.db.get<{ local_date: string }>('SELECT local_date FROM events')!.local_date;
    expect(() => ctx.db.tx(() => closeDay(ctx, date))).not.toThrow();
  });

  it('keeps disturbed at its default (0)', () => {
    const ctx = setup();
    ctx.log.write({ type: 'seal', book: 'john', chapter: 3 });
    const date = ctx.db.get<{ local_date: string }>('SELECT local_date FROM events')!.local_date;

    closeDay(ctx, date);

    expect(
      ctx.db.get<{ disturbed: number }>('SELECT disturbed FROM days WHERE local_date = ?', [date])?.disturbed,
    ).toBe(0);
  });
});

describe('checkInvariants (§13.4 reconcile step 2, §17 — flag, never auto-repair)', () => {
  it('flags a sealed day with no corresponding seal event, and never deletes/fixes it', () => {
    const ctx = setup();
    ctx.db.run(`INSERT INTO days (local_date, sealed, dose) VALUES ('2026-07-14', 1, 'full_chapter')`);

    checkInvariants(ctx, '2026-07-14');

    expect(meta.get(ctx.db, 'invariant_failed')).toMatch(/sealed=1.*no seal event/);
    // Never auto-repaired:
    expect(ctx.db.get('SELECT sealed FROM days')).toEqual({ sealed: 1 });
  });

  it('is silent when nothing is wrong', () => {
    const ctx = setup();
    ctx.log.write({ type: 'seal', book: 'john', chapter: 3 });
    const date = ctx.db.get<{ local_date: string }>('SELECT local_date FROM events')!.local_date;
    ctx.db.run(`INSERT INTO days (local_date, sealed, dose) VALUES (?, 1, 'full_chapter')`, [date]);

    checkInvariants(ctx, date);

    expect(meta.get(ctx.db, 'invariant_failed')).toBeNull();
  });

  it('flags a watermark regression', () => {
    const ctx = setup();
    meta.set(ctx.db, 'watermark', '2026-07-20');

    checkInvariants(ctx, '2026-07-14');

    expect(meta.get(ctx.db, 'invariant_failed')).toMatch(/watermark regression/);
  });

  it('flags a seal-event/sealed-day count mismatch', () => {
    const ctx = setup();
    ctx.db.run(
      `INSERT INTO events (ts, tz_offset, local_date, type, build_sha) VALUES (0, 0, '2026-07-14', 'seal', 't')`,
    );
    ctx.db.run(
      `INSERT INTO events (ts, tz_offset, local_date, type, build_sha) VALUES (0, 0, '2026-07-14', 'seal', 't')`,
    );
    ctx.db.run(`INSERT INTO days (local_date, sealed, dose) VALUES ('2026-07-14', 1, 'full_chapter')`);

    checkInvariants(ctx, '2026-07-14');

    expect(meta.get(ctx.db, 'invariant_failed')).toMatch(/seal event count.*!=.*sealed day count/);
  });

  it("flags an event whose stored local_date disagrees with its own ts/tz_offset", () => {
    const ctx = setup();
    const ts = Date.UTC(2026, 6, 14, 12, 0, 0);
    ctx.db.run(
      `INSERT INTO events (ts, tz_offset, local_date, type, build_sha) VALUES (?, 0, '2026-07-20', 'app_open', 't')`,
      [ts],
    );

    checkInvariants(ctx, '2026-07-20');

    expect(meta.get(ctx.db, 'invariant_failed')).toMatch(/local_date 2026-07-20 != re-derived 2026-07-14/);
  });
});

describe('checkInvariants on a clock-change day (#123)', () => {
  it('an event logged at 04:30 BST on 2027-03-28 leaves invariant_failed unset', () => {
    const tz = process.env.TZ;
    process.env.TZ = 'Europe/London';
    try {
      const db = openTestDb();
      migrate(db);
      // 03:30 UTC is 04:30 BST, inside the hour after the spring-forward change.
      const log = new Log({ db, buildSha: 'test-sha', now: () => Date.UTC(2027, 2, 28, 3, 30) });
      log.write({ type: 'app_open' });
      const row = db.get<{ tz_offset: number; local_date: string }>('SELECT tz_offset, local_date FROM events')!;
      expect(row).toEqual({ tz_offset: 60, local_date: '2027-03-28' });

      checkInvariants({ db, log }, '2027-03-28');

      expect(meta.get(db, 'invariant_failed')).toBeNull();
    } finally {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });
});

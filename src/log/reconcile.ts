import type { SqlDb } from './db';
import { deriveDayRow, meta, type Log } from './log';
import { datesBetween, logicalDateFromOffset, logicalToday } from './time';

// §13.4 — everything the app "does at 4 AM" happens here instead, lazily,
// on foreground (§16.2). It must be idempotent: running it twice is a
// byte-identical no-op.

export interface ReconcileContext {
  db: SqlDb;
  log: Log;
}

export interface ReconcileSteps {
  closeDay(ctx: ReconcileContext, date: string): void;
  checkInvariants(ctx: ReconcileContext, date: string): void;
}

/** 1. Derive the days row for this date from its events. `disturbed` keeps its default. */
export function closeDay(ctx: ReconcileContext, date: string): void {
  deriveDayRow(ctx.db, ctx.log, date);
}

/** 2. Flag, never auto-repair (§17). Structural checks that protect the log's integrity. */
export function checkInvariants(ctx: ReconcileContext, date: string): void {
  const violations: string[] = [];

  // 1. watermark never regresses. Checked against the value as it stood
  // before THIS iteration's own update — reconcile() sets it last.
  const watermark = meta.get(ctx.db, 'watermark');
  if (watermark !== null && date <= watermark) {
    violations.push(`watermark regression: reconciling ${date} but watermark is already ${watermark}`);
  }

  // 2. a sealed day always has the seal event that should have produced it.
  const day = ctx.db.get<{ sealed: number }>('SELECT sealed FROM days WHERE local_date = ?', [date]);
  if (day?.sealed === 1) {
    const sealEvent = ctx.db.get('SELECT 1 FROM events WHERE local_date = ? AND type = ?', [date, 'seal']);
    if (!sealEvent) violations.push(`days.sealed=1 for ${date} but no seal event exists`);
  }

  // 3. Σ(seal events) === Σ(days shown sealed in the weave) up to this date.
  const sealCounts = ctx.db.get<{ seal_events: number; sealed_days: number }>(
    `SELECT
       (SELECT COUNT(*) FROM events WHERE type = 'seal' AND local_date <= ?) as seal_events,
       (SELECT COUNT(*) FROM days WHERE sealed = 1 AND local_date <= ?) as sealed_days`,
    [date, date],
  );
  if (sealCounts && sealCounts.seal_events !== sealCounts.sealed_days) {
    violations.push(
      `seal event count (${sealCounts.seal_events}) != sealed day count (${sealCounts.sealed_days}) as of ${date}`,
    );
  }

  // 4. every event's local_date matches what its own ts/tz_offset re-derives,
  // independent of the device's current timezone.
  const todaysEvents = ctx.db.all<{ id: number; ts: number; tz_offset: number; local_date: string }>(
    'SELECT id, ts, tz_offset, local_date FROM events WHERE local_date = ?',
    [date],
  );
  for (const e of todaysEvents) {
    const recomputed = logicalDateFromOffset(e.ts, e.tz_offset);
    if (recomputed !== e.local_date) {
      violations.push(`event ${e.id}: stored local_date ${e.local_date} != re-derived ${recomputed}`);
    }
  }

  if (violations.length > 0) {
    const existing = meta.get(ctx.db, 'invariant_failed');
    meta.set(ctx.db, 'invariant_failed', existing ? `${existing}; ${violations.join('; ')}` : violations.join('; '));
  }
}

export const RECONCILE_STEPS: ReconcileSteps = {
  closeDay,
  checkInvariants,
};

export function reconcile(ctx: ReconcileContext, steps: ReconcileSteps, today: string = logicalToday()): void {
  const watermark = meta.get(ctx.db, 'watermark');
  if (watermark === null) return; // not initialised until onboarding completes
  for (const d of datesBetween(watermark, today)) {
    ctx.db.tx(() => {
      steps.closeDay(ctx, d);
      steps.checkInvariants(ctx, d);
      meta.set(ctx.db, 'watermark', d); // LAST. In-tx = idempotent.
    });
  }
}

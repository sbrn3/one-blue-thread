// Pure planning logic for Notifier.sync(), kept separate from
// the actual expo-notifications calls so it's testable without a
// device. iOS caps 64 pending notifications, so this plans at most
// today plus the next 30 days, one request per day.
//
// memory-reminders S04: the daily reminder covers ready cards too, so each
// day's words (and where a tap lands) follow from whether it is read and
// whether cards are ready at its hour. A pending request that already says
// the right thing at the right time is left alone; any other is replaced by
// scheduling under the same identifier, which also upgrades requests pending
// from older versions (no `data.open`, or the old time).

/** Where the daily reminder's tap lands (routeFor in cards.ts reads it back). */
export type NudgeRoute = 'read' | 'memory';

export interface NudgeCopy {
  body: string;
  open: NudgeRoute;
}

/**
 * Story 7's words. No passage, reference or count: they show on the lock
 * screen. notifier.ts re-exports the first as REMINDER_COPY.body.
 */
export const NUDGE_BODY = {
  unread: "You haven't read today yet.",
  unreadCards: "You haven't read today yet, and memory cards are ready.",
  cards: 'Your memory cards are ready.',
} as const;

/** Story 7: the day at its hour → the words, or none (read, no cards ready). */
export function nudgeCopy(sealed: boolean, cardsReady: boolean): NudgeCopy | null {
  if (!sealed) return { body: cardsReady ? NUDGE_BODY.unreadCards : NUDGE_BODY.unread, open: 'read' };
  return cardsReady ? { body: NUDGE_BODY.cards, open: 'memory' } : null;
}

export interface SyncDay {
  date: string;
  sealed: boolean;
  /** Any card ready at this day's hour. */
  cardsReady: boolean;
  /** This day's trigger instant (epoch ms). */
  at: number;
  /** Its hour has already come (only ever today): never scheduled. */
  past: boolean;
}

/** What a pending `nudge-<date>` says now, as the OS reports it. */
export interface PendingNudge {
  body: string | null;
  /** routeFor(content.data): null for a request from an older version. */
  open: string | null;
  /** Its trigger instant, or null when it can't be read. */
  at: number | null;
}

export interface SyncPlanInput {
  days: readonly SyncDay[]; // ascending, one per date
  pending: ReadonlyMap<string, PendingNudge>; // by date
  /** Re-schedule matching non-past days once per process start so alarms dropped by Force stop return. */
  rearm?: boolean;
}

export interface PlannedNudge {
  date: string;
  copy: NudgeCopy;
  at: number;
}

export interface SyncPlan {
  /** Dates whose pending request goes. */
  cancel: string[];
  /** Dates to schedule (a pending one under the same id is replaced). */
  schedule: PlannedNudge[];
}

const matches = (p: PendingNudge, copy: NudgeCopy, at: number) =>
  // An unreadable time is unknown, not known to be wrong (as S01's R4): the words and route still decide.
  p.body === copy.body && p.open === copy.open && (p.at === null || p.at === at);

export function planSyncWindow({ days, pending, rearm = false }: SyncPlanInput): SyncPlan {
  const cancel: string[] = [];
  const schedule: PlannedNudge[] = [];
  for (const day of days) {
    const copy = nudgeCopy(day.sealed, day.cardsReady);
    const p = pending.get(day.date);
    if (day.past) {
      // Android may still be delivering it late: leave it unless it is now
      // wrong to say anything, or the seal makes "You haven't read" false.
      if (p && (copy === null || (day.sealed && p.body !== NUDGE_BODY.cards))) cancel.push(day.date);
      continue;
    }
    if (copy === null) {
      if (p) cancel.push(day.date);
      continue;
    }
    if (!rearm && p && matches(p, copy, day.at)) continue;
    schedule.push({ date: day.date, copy, at: day.at });
  }
  return { cancel, schedule };
}

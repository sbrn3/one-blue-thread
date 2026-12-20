// Pure planning logic for Notifier.sync(), kept separate from
// the actual expo-notifications calls so it's testable without a
// device. iOS caps 64 pending notifications, so this plans at most
// today (when eligible) plus the next 30 days and skips dates already
// scheduled or already sealed (no nudge needed for a day already read).

export interface SyncPlanInput {
  days: readonly string[]; // dates, ascending
  alreadyScheduled: ReadonlySet<string>;
  sealedDays: ReadonlySet<string>;
}

export interface PlannedNudge {
  date: string;
}

export function planSyncWindow({ days, alreadyScheduled, sealedDays }: SyncPlanInput): PlannedNudge[] {
  return days.filter((d) => !alreadyScheduled.has(d) && !sealedDays.has(d)).map((date) => ({ date }));
}

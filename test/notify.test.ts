import { describe, expect, it, vi } from 'vitest';
import { meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import type { NotificationsLike } from '../src/notify/notifier';
import { identifierFor, Notifier, REMINDER_COPY, triggerFor } from '../src/notify/notifier';
import { planSyncWindow } from '../src/notify/schedule';
import { ReminderService } from '../src/reminder';
import { openTestDb } from './util/testDb';

/** Android expo-notifications output trigger shape (no input `date` field). */
interface AndroidOutputTrigger {
  type: 'date';
  value: number;
  channelId: string | null;
}

interface StoredRequest {
  identifier: string;
  content: {
    title: string | null;
    body: string | null;
    subtitle: string | null;
    categoryIdentifier: string | null;
    sound: string | null;
    data: Record<string, unknown> | null;
  };
  trigger: AndroidOutputTrigger | null;
}

function toAndroidOutputTrigger(trigger: unknown): AndroidOutputTrigger | null {
  if (!trigger || typeof trigger !== 'object') return null;
  const t = trigger as { type?: unknown; date?: unknown; value?: unknown; channelId?: unknown };
  if (typeof t.value === 'number') {
    return { type: 'date', value: t.value, channelId: typeof t.channelId === 'string' ? t.channelId : null };
  }
  if (t.date instanceof Date) {
    return { type: 'date', value: t.date.getTime(), channelId: null };
  }
  if (typeof t.date === 'number') {
    return { type: 'date', value: t.date, channelId: null };
  }
  return null;
}

function fakeNotifications(opts?: {
  permission?: { status: string; canAskAgain: boolean };
  onSchedule?: () => Promise<void>;
  onGetAll?: () => Promise<void>;
}): NotificationsLike & {
  scheduled: Map<string, StoredRequest>;
  cancelled: string[];
  scheduleCalls: Array<{ identifier: string; content: unknown; trigger: unknown }>;
  failNewTitleOnce: boolean;
  setPermission(status: string, canAskAgain: boolean): void;
} {
  let perm = opts?.permission ?? { status: 'granted', canAskAgain: true };
  const scheduled = new Map<string, StoredRequest>();
  const cancelled: string[] = [];
  const scheduleCalls: Array<{ identifier: string; content: unknown; trigger: unknown }> = [];
  return {
    scheduled,
    cancelled,
    scheduleCalls,
    failNewTitleOnce: false,
    setPermission(status: string, canAskAgain: boolean) {
      perm = { status, canAskAgain };
    },
    async getPermissionsAsync() {
      return perm;
    },
    async requestPermissionsAsync() {
      return { status: perm.status };
    },
    async scheduleNotificationAsync(request) {
      scheduleCalls.push({ identifier: request.identifier ?? '', content: request.content, trigger: request.trigger });
      if (opts?.onSchedule) await opts.onSchedule();
      if (this.failNewTitleOnce && request.content.title === REMINDER_COPY.title) {
        this.failNewTitleOnce = false;
        throw new Error('replacement failed');
      }
      const id = request.identifier ?? `id-${scheduled.size}`;
      scheduled.set(id, {
        identifier: id,
        content: {
          title: request.content.title ?? null,
          body: request.content.body ?? null,
          subtitle: null,
          categoryIdentifier: null,
          sound: null,
          data: (request.content.data as Record<string, unknown> | undefined) ?? null,
        },
        trigger: toAndroidOutputTrigger(request.trigger),
      });
      return id;
    },
    async cancelScheduledNotificationAsync(identifier) {
      cancelled.push(identifier);
      scheduled.delete(identifier);
    },
    async getAllScheduledNotificationsAsync() {
      if (opts?.onGetAll) await opts.onGetAll();
      return [...scheduled.values()].map((r) => ({
        identifier: r.identifier,
        content: { ...r.content },
        trigger: r.trigger ? { ...r.trigger } : null,
      })) as never;
    },
  };
}

function setup(nowMs: number, opts?: Parameters<typeof fakeNotifications>[0]) {
  const db = openTestDb();
  migrate(db);
  const reminder = new ReminderService(db);
  const fake = fakeNotifications(opts);
  const notifier = new Notifier(db, fake, reminder, () => nowMs);
  return { db, reminder, fake, notifier };
}

function localMs(year: number, month1: number, day: number, hour: number, minute = 0): number {
  return new Date(year, month1 - 1, day, hour, minute, 0).getTime();
}

describe('planSyncWindow (pure)', () => {
  const days = ['2026-07-14', '2026-07-15', '2026-07-16', '2026-07-17'];

  it('plans every day with no schedule and no seal', () => {
    expect(planSyncWindow({ days, alreadyScheduled: new Set(), sealedDays: new Set() }).map((p) => p.date)).toEqual(
      days,
    );
  });

  it('skips days already scheduled', () => {
    expect(
      planSyncWindow({ days, alreadyScheduled: new Set(['2026-07-15']), sealedDays: new Set() }).map((p) => p.date),
    ).toEqual(['2026-07-14', '2026-07-16', '2026-07-17']);
  });

  it('skips days already sealed', () => {
    expect(
      planSyncWindow({
        days,
        alreadyScheduled: new Set(),
        sealedDays: new Set(['2026-07-14', '2026-07-17']),
      }).map((p) => p.date),
    ).toEqual(['2026-07-15', '2026-07-16']);
  });
});

describe('triggerFor (4 AM logical day boundary)', () => {
  it('uses the same calendar date for hours 4..23', () => {
    expect(triggerFor('2026-07-14', 4).getTime()).toBe(localMs(2026, 7, 14, 4));
    expect(triggerFor('2026-07-14', 20).getTime()).toBe(localMs(2026, 7, 14, 20));
  });

  it('uses the next calendar date for hours 0..3', () => {
    expect(triggerFor('2026-07-14', 0).getTime()).toBe(localMs(2026, 7, 15, 0));
    expect(triggerFor('2026-07-14', 2).getTime()).toBe(localMs(2026, 7, 15, 2));
    expect(triggerFor('2026-07-14', 3).getTime()).toBe(localMs(2026, 7, 15, 3));
  });
});

describe('Notifier', () => {
  it('schedules 31 requests when today hour is still ahead, and 30 when it has passed', async () => {
    const today = '2026-07-14';
    const ahead = setup(localMs(2026, 7, 14, 15, 0));
    ahead.reminder.setHour(19);
    await ahead.notifier.sync(today);

    expect(ahead.fake.scheduled.size).toBe(31);
    expect(ahead.fake.scheduled.has(identifierFor(today))).toBe(true);
    expect(ahead.fake.scheduled.get(identifierFor(today))?.content.title).toBe(REMINDER_COPY.title);
    expect(ahead.fake.scheduled.get(identifierFor(today))?.content.body).toBe(REMINDER_COPY.body);
    expect(ahead.fake.scheduled.get(identifierFor(today))?.trigger?.value).toBe(localMs(2026, 7, 14, 19));
    expect(meta.get(ahead.db, 'reminder_scheduled_hour')).toBe('19');
    expect(ahead.db.all('SELECT * FROM decisions')).toHaveLength(0);

    const passed = setup(localMs(2026, 7, 14, 19, 30));
    passed.reminder.setHour(19);
    await passed.notifier.sync(today);

    expect(passed.fake.scheduled.size).toBe(30);
    expect(passed.fake.scheduled.has(identifierFor(today))).toBe(false);
    expect(passed.fake.scheduled.has(identifierFor('2026-07-15'))).toBe(true);
    expect(passed.db.all('SELECT * FROM decisions')).toHaveLength(0);
  });

  it('changing the hour cancels all old reminders and reschedules all at the new hour', async () => {
    const today = '2026-07-14';
    const { db, reminder, fake, notifier } = setup(localMs(2026, 7, 14, 15, 0));
    reminder.setHour(19);
    await notifier.sync(today);
    expect(fake.scheduled.size).toBe(31);

    fake.cancelled.length = 0;
    reminder.setHour(18);
    await notifier.sync(today);

    expect(fake.cancelled).toHaveLength(31);
    expect(fake.scheduled.size).toBe(31);
    for (const [id, req] of fake.scheduled) {
      const date = id.slice('nudge-'.length);
      expect(req.trigger?.value).toBe(triggerFor(date, 18).getTime());
    }
    expect(meta.get(db, 'reminder_scheduled_hour')).toBe('18');
  });

  it('pause, off, or denied permission cancels all nudges and leaves none scheduled', async () => {
    const today = '2026-07-14';
    const { db, reminder, fake, notifier } = setup(localMs(2026, 7, 14, 15, 0));
    reminder.setHour(20);
    await notifier.sync(today);
    expect(fake.scheduled.size).toBe(31);

    // Pause leaves none.
    reminder.setPaused(true);
    await notifier.sync(today);
    expect(fake.scheduled.size).toBe(0);
    expect(meta.get(db, 'reminder_scheduled_hour')).toBe('');

    // Resume brings them back.
    reminder.setPaused(false);
    await notifier.sync(today);
    expect(fake.scheduled.size).toBe(31);

    // Off leaves none.
    reminder.setHour(null);
    await notifier.sync(today);
    expect(fake.scheduled.size).toBe(0);
    expect(meta.get(db, 'reminder_scheduled_hour')).toBe('');

    // Re-enable then revoke permission leaves none.
    reminder.setHour(20);
    await notifier.sync(today);
    expect(fake.scheduled.size).toBe(31);
    fake.setPermission('denied', false);
    await notifier.sync(today);
    expect(fake.scheduled.size).toBe(0);
    expect(meta.get(db, 'reminder_scheduled_hour')).toBe('');
  });

  it('skips sealed days including today when sealed', async () => {
    const today = '2026-07-14';
    const { db, reminder, fake, notifier } = setup(localMs(2026, 7, 14, 10, 0));
    reminder.setHour(20);
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES (?, 1, 'full_chapter')`, [today]);
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES ('2026-07-16', 1, 'full_chapter')`);

    await notifier.sync(today);

    expect(fake.scheduled.has(identifierFor(today))).toBe(false);
    expect(fake.scheduled.has(identifierFor('2026-07-16'))).toBe(false);
    expect(fake.scheduled.has(identifierFor('2026-07-15'))).toBe(true);
    expect(fake.scheduled.size).toBe(29);
  });

  it('cancelToday cancels only nudge-<today> and never touches decisions', async () => {
    const today = '2026-07-14';
    const { db, reminder, fake, notifier } = setup(localMs(2026, 7, 14, 10, 0));
    reminder.setHour(20);
    await notifier.sync(today);
    expect(fake.scheduled.has(identifierFor(today))).toBe(true);
    expect(fake.scheduled.has(identifierFor('2026-07-15'))).toBe(true);

    fake.cancelled.length = 0;
    await notifier.cancelToday(today);

    expect(fake.cancelled).toEqual([identifierFor(today)]);
    expect(fake.scheduled.has(identifierFor(today))).toBe(false);
    expect(fake.scheduled.has(identifierFor('2026-07-15'))).toBe(true);
    expect(db.all('SELECT * FROM decisions')).toHaveLength(0);
  });

  it('refuses duplicates when OS already has a pending nudge for that date', async () => {
    const today = '2026-07-14';
    const { reminder, fake, notifier } = setup(localMs(2026, 7, 14, 10, 0));
    reminder.setHour(20);
    await notifier.sync(today);
    const firstCalls = fake.scheduleCalls.length;
    expect(firstCalls).toBe(31);

    // Running sync again at the same hour schedules zero duplicates.
    await notifier.sync(today);
    expect(fake.scheduleCalls.length).toBe(firstCalls);
  });

  it('runs the one-time meta.reminder_v2 sweep only once', async () => {
    const today = '2026-07-14';
    const { db, reminder, fake, notifier } = setup(localMs(2026, 7, 14, 10, 0));
    meta.set(db, 'brand_notification_title_v1', '1');
    meta.set(db, 'reminder_scheduled_hour', '20');
    reminder.setHour(20);

    // Legacy pending notification using Android output trigger shape (no input `date`).
    fake.scheduled.set('nudge-2026-07-15', {
      identifier: 'nudge-2026-07-15',
      content: { title: 'One Blue Thread', body: 'old body', subtitle: null, categoryIdentifier: null, sound: null, data: null },
      trigger: { type: 'date', value: localMs(2026, 7, 15, 21), channelId: null },
    });

    await notifier.sync(today);

    expect(meta.get(db, 'reminder_v2')).toBe('1');
    expect(fake.cancelled).toContain('nudge-2026-07-15');
    expect(fake.scheduled.get('nudge-2026-07-15')?.content.body).toBe(REMINDER_COPY.body);
    expect(fake.scheduled.get('nudge-2026-07-15')?.trigger?.value).toBe(localMs(2026, 7, 15, 20));

    // Second run must NOT sweep again.
    fake.cancelled.length = 0;
    const beforeCalls = fake.scheduleCalls.length;
    await notifier.sync(today);
    expect(fake.cancelled).toHaveLength(0);
    expect(fake.scheduleCalls.length).toBe(beforeCalls);
  });

  it('serializes overlapping sync runs so rapid -1h/+1h ends at the last hour', async () => {
    const today = '2026-07-14';
    let releaseFirst!: () => void;
    let firstPaused = false;
    const firstBlocked = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const { db, reminder, fake, notifier } = setup(localMs(2026, 7, 14, 10, 0), {
      onSchedule: async () => {
        if (!firstPaused) {
          firstPaused = true;
          await firstBlocked;
        }
      },
    });
    meta.set(db, 'brand_notification_title_v1', '1');
    meta.set(db, 'reminder_v2', '1');

    reminder.setHour(19);
    const p1 = notifier.sync(today);
    // While p1 is mid-flight, the reader taps +1h twice quickly.
    reminder.setHour(20);
    const p2 = notifier.sync(today);
    reminder.setHour(21);
    const p3 = notifier.sync(today);

    releaseFirst();
    await Promise.all([p1, p2, p3]);

    expect(meta.get(db, 'reminder_scheduled_hour')).toBe('21');
    expect(fake.scheduled.size).toBe(31);
    for (const [id, req] of fake.scheduled) {
      const date = id.slice('nudge-'.length);
      expect(req.trigger?.value).toBe(triggerFor(date, 21).getTime());
    }
  });

  it('hour 2 triggers on the next calendar day (4 AM boundary)', async () => {
    const today = '2026-07-14';
    // At 11 PM on July 14 (still logical day 2026-07-14), hour 2 triggers at 2 AM July 15 (still ahead!).
    const { reminder, fake, notifier } = setup(localMs(2026, 7, 14, 23, 0));
    reminder.setHour(2);
    await notifier.sync(today);

    expect(fake.scheduled.size).toBe(31);
    expect(fake.scheduled.get(identifierFor('2026-07-14'))?.trigger?.value).toBe(localMs(2026, 7, 15, 2));
    expect(fake.scheduled.get(identifierFor('2026-07-15'))?.trigger?.value).toBe(localMs(2026, 7, 16, 2));
  });

  it('keeps the decisions table empty throughout', async () => {
    const today = '2026-07-14';
    const { db, reminder, notifier } = setup(localMs(2026, 7, 14, 10, 0));
    reminder.setHour(20);
    await notifier.sync(today);
    reminder.setHour(19);
    await notifier.sync(today);
    await notifier.cancelToday(today);
    reminder.setPaused(true);
    await notifier.sync(today);
    reminder.setHour(null);
    await notifier.sync(today);

    expect(db.all('SELECT * FROM decisions')).toHaveLength(0);
  });

  it('sync() checks permission without prompting when undetermined or denied', async () => {
    const { fake, reminder, notifier } = setup(localMs(2026, 7, 14, 10, 0), {
      permission: { status: 'undetermined', canAskAgain: true },
    });
    const requestSpy = vi.spyOn(fake, 'requestPermissionsAsync');
    reminder.setHour(20);
    await notifier.sync('2026-07-14');
    expect(requestSpy).not.toHaveBeenCalled();
    expect(fake.scheduled.size).toBe(0);

    fake.setPermission('denied', true);
    reminder.setHour(19);
    await notifier.sync('2026-07-14');
    expect(requestSpy).not.toHaveBeenCalled();
    expect(fake.scheduled.size).toBe(0);
    expect(await notifier.permissionStatus()).toBe('denied');
  });

  it('permission() requests only when askable, and reports denied without asking otherwise', async () => {
    const { fake, notifier } = setup(localMs(2026, 7, 14, 10, 0), {
      permission: { status: 'denied', canAskAgain: false },
    });
    const requestSpy = vi.spyOn(fake, 'requestPermissionsAsync');

    expect(await notifier.permission()).toBe('denied');
    expect(requestSpy).not.toHaveBeenCalled();
  });

  it('refreshDisplayName renames legacy Thread notifications and restores on failure', async () => {
    const { db, fake, notifier } = setup(localMs(2026, 7, 14, 10, 0));
    const request: StoredRequest = {
      identifier: 'nudge-2026-07-15',
      content: {
        title: 'Thread',
        body: "Haven't read yet today.",
        subtitle: null,
        categoryIdentifier: null,
        sound: null,
        data: { localDate: '2026-07-15' },
      },
      trigger: { type: 'date', value: localMs(2026, 7, 15, 21), channelId: null },
    };
    fake.scheduled.set(request.identifier, request);
    fake.failNewTitleOnce = true;

    await expect(notifier.refreshDisplayName()).rejects.toThrow('replacement failed');
    expect(fake.scheduled.get(request.identifier)?.content.title).toBe('Thread');
    expect(meta.get(db, 'brand_notification_title_v1')).toBeNull();

    await notifier.refreshDisplayName();
    expect(fake.scheduled.get(request.identifier)?.content.title).toBe(REMINDER_COPY.title);
    expect(meta.get(db, 'brand_notification_title_v1')).toBe('1');

    const callsAfterFirst = fake.scheduleCalls.length;
    await notifier.refreshDisplayName();
    expect(fake.scheduleCalls).toHaveLength(callsAfterFirst);
  });
});

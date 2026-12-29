import { describe, expect, it, vi } from 'vitest';
import { meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import type { ReviewCardRow } from '../src/log/types';
import { CARDS_ID, cardsOffer, DAILY_COVERS_MS, inAppBehavior, planCards, remindersOff, routeFor, showInApp, tapDecision, tapKey, cardsJustAnnounced, type TapResponse } from '../src/notify/cards';
import { addDays } from '../src/log/time';
import type { NotificationsLike } from '../src/notify/notifier';
import { CARDS_CHANNEL, CARDS_CHANNEL_ID, CARDS_COPY, CARDS_QUIET, PERMISSION_ASKED_KEY, identifierFor, Notifier, REMINDER_COPY, triggerFor } from '../src/notify/notifier';
import { NUDGE_BODY, nudgeCopy, planSyncWindow, type PendingNudge, type SyncDay } from '../src/notify/schedule';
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
    return { type: 'date', value: t.date.getTime(), channelId: typeof t.channelId === 'string' ? t.channelId : null };
  }
  if (typeof t.date === 'number') {
    return { type: 'date', value: t.date, channelId: typeof t.channelId === 'string' ? t.channelId : null };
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
  /** Delivered and still showing in the shade. */
  presented: Map<string, StoredRequest>;
  dismissed: string[];
  /** Android fires a pending request: it leaves the pending list and shows. */
  deliver(identifier: string): void;
  /** Channels created, by id, in call order (D16). */
  channels: Array<{ id: string; channel: Record<string, unknown> }>;
} {
  let perm = opts?.permission ?? { status: 'granted', canAskAgain: true };
  const scheduled = new Map<string, StoredRequest>();
  const cancelled: string[] = [];
  const scheduleCalls: Array<{ identifier: string; content: unknown; trigger: unknown }> = [];
  const presented = new Map<string, StoredRequest>();
  const dismissed: string[] = [];
  const channels: Array<{ id: string; channel: Record<string, unknown> }> = [];
  return {
    channels,
    async setNotificationChannelAsync(id, channel) {
      channels.push({ id, channel: { ...channel } });
      return null;
    },
    scheduled,
    cancelled,
    scheduleCalls,
    presented,
    dismissed,
    deliver(identifier: string) {
      const req = scheduled.get(identifier);
      if (!req) throw new Error(`nothing pending as ${identifier}`);
      scheduled.delete(identifier);
      presented.set(identifier, req);
    },
    async dismissNotificationAsync(identifier) {
      dismissed.push(identifier);
      presented.delete(identifier);
    },
    async getPresentedNotificationsAsync() {
      return [...presented.values()].map((r) => ({ date: 0, request: { identifier: r.identifier, content: { ...r.content }, trigger: null } })) as never;
    },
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

describe('nudgeCopy (pure, story 7)', () => {
  it('has four outcomes, in the plan\'s words, with their tap targets', () => {
    expect(nudgeCopy(false, false)).toEqual({ body: "You haven't read today yet.", open: 'read' });
    expect(nudgeCopy(false, true)).toEqual({ body: "You haven't read today yet, and memory cards are ready.", open: 'read' });
    expect(nudgeCopy(true, true)).toEqual({ body: 'Your memory cards are ready.', open: 'memory' });
    expect(nudgeCopy(true, false)).toBeNull();
    expect(REMINDER_COPY.body).toBe(NUDGE_BODY.unread);
    // Lock-screen privacy: no passage, reference or count in any of them.
    for (const body of Object.values(NUDGE_BODY)) expect(body).not.toMatch(/\d/);
  });
});

describe('planSyncWindow (pure)', () => {
  const at = (d: number) => localMs(2026, 7, d, 20);
  const day = (d: number, over: Partial<SyncDay> = {}): SyncDay => ({
    date: `2026-07-${d}`,
    sealed: false,
    cardsReady: false,
    at: at(d),
    past: false,
    ...over,
  });
  const said = (body: string | null, open: string | null, when: number | null): PendingNudge => ({ body, open, at: when });
  const days = [day(14), day(15), day(16), day(17)];

  it('plans every unread day with nothing pending', () => {
    const plan = planSyncWindow({ days, pending: new Map() });
    expect(plan.cancel).toEqual([]);
    expect(plan.schedule.map((p) => p.date)).toEqual(days.map((d) => d.date));
    expect(plan.schedule[0]).toEqual({ date: '2026-07-14', copy: nudgeCopy(false, false), at: at(14) });
  });

  it('leaves a matching pending request alone and replaces a different body, route or time', () => {
    const pending = new Map<string, PendingNudge>([
      ['2026-07-14', said(NUDGE_BODY.unread, 'read', at(14))], // matches
      ['2026-07-15', said(NUDGE_BODY.unread, 'read', at(15))], // body wrong: cards are ready
      ['2026-07-16', said(NUDGE_BODY.unread, null, at(16))], // an older version: no route
      ['2026-07-17', said(NUDGE_BODY.unread, 'read', at(17) - 3_600_000)], // wrong time
    ]);
    const plan = planSyncWindow({ days: [day(14), day(15, { cardsReady: true }), day(16), day(17)], pending });
    expect(plan.cancel).toEqual([]);
    expect(plan.schedule.map((p) => [p.date, p.copy.body])).toEqual([
      ['2026-07-15', NUDGE_BODY.unreadCards],
      ['2026-07-16', NUDGE_BODY.unread],
      ['2026-07-17', NUDGE_BODY.unread],
    ]);
  });

  it('an unreadable pending time is judged on its words and route alone', () => {
    const pending = new Map([['2026-07-14', said(NUDGE_BODY.unread, 'read', null)]]);
    expect(planSyncWindow({ days: [day(14)], pending })).toEqual({ cancel: [], schedule: [] });
  });

  it('a read day: cards-only when cards are ready, else nothing and any pending one cancelled', () => {
    const pending = new Map([
      ['2026-07-14', said(NUDGE_BODY.unread, 'read', at(14))],
      ['2026-07-15', said(NUDGE_BODY.unread, 'read', at(15))],
    ]);
    const plan = planSyncWindow({ days: [day(14, { sealed: true }), day(15, { sealed: true, cardsReady: true })], pending });
    expect(plan.cancel).toEqual(['2026-07-14']);
    expect(plan.schedule).toEqual([{ date: '2026-07-15', copy: { body: NUDGE_BODY.cards, open: 'memory' }, at: at(15) }]);
  });

  it('today past its hour: never scheduled; cancelled only when none or the seal makes its words false', () => {
    const past = (over: Partial<SyncDay>) => day(14, { past: true, ...over });
    const one = (body: string) => new Map([['2026-07-14', said(body, body === NUDGE_BODY.cards ? 'memory' : 'read', at(14))]]);
    // Nothing pending: nothing scheduled, whatever the day.
    for (const over of [{}, { cardsReady: true }, { sealed: true, cardsReady: true }]) {
      expect(planSyncWindow({ days: [past(over)], pending: new Map() })).toEqual({ cancel: [], schedule: [] });
    }
    // Unread: a late one is left to arrive, even with older words.
    expect(planSyncWindow({ days: [past({ cardsReady: true })], pending: one(NUDGE_BODY.unread) }).cancel).toEqual([]);
    // Read: "You haven't read" goes; the cards-only one stays while cards are ready.
    expect(planSyncWindow({ days: [past({ sealed: true, cardsReady: true })], pending: one(NUDGE_BODY.unread) }).cancel).toEqual(['2026-07-14']);
    expect(planSyncWindow({ days: [past({ sealed: true, cardsReady: true })], pending: one(NUDGE_BODY.unreadCards) }).cancel).toEqual(['2026-07-14']);
    expect(planSyncWindow({ days: [past({ sealed: true, cardsReady: true })], pending: one(NUDGE_BODY.cards) })).toEqual({ cancel: [], schedule: [] });
    // Read, no cards: none, so anything pending goes.
    expect(planSyncWindow({ days: [past({ sealed: true })], pending: one(NUDGE_BODY.cards) }).cancel).toEqual(['2026-07-14']);
  });

  it('rearm: true re-schedules matching non-past days, skips past days, and still cancels wrong ones', () => {
    const pending = new Map<string, PendingNudge>([
      ['2026-07-14', said(NUDGE_BODY.unread, 'read', at(14))], // past unread: kept, not rescheduled
      ['2026-07-15', said(NUDGE_BODY.unread, 'read', at(15))], // matches: still rescheduled under rearm
      ['2026-07-16', said(NUDGE_BODY.unread, 'read', at(16))], // sealed, no cards: cancelled
      ['2026-07-17', said(NUDGE_BODY.cards, 'memory', at(17))], // sealed, cards ready: matches, still rescheduled
    ]);
    const plan = planSyncWindow({
      days: [
        day(14, { past: true }),
        day(15),
        day(16, { sealed: true }),
        day(17, { sealed: true, cardsReady: true }),
      ],
      pending,
      rearm: true,
    });
    expect(plan.cancel).toEqual(['2026-07-16']);
    expect(plan.schedule).toEqual([
      { date: '2026-07-15', copy: { body: NUDGE_BODY.unread, open: 'read' }, at: at(15) },
      { date: '2026-07-17', copy: { body: NUDGE_BODY.cards, open: 'memory' }, at: at(17) },
    ]);

    // Past sealed day with false "You haven't read" is still cancelled under rearm.
    const pastSealed = new Map([['2026-07-14', said(NUDGE_BODY.unread, 'read', at(14))]]);
    expect(
      planSyncWindow({
        days: [day(14, { past: true, sealed: true, cardsReady: true })],
        pending: pastSealed,
        rearm: true,
      }),
    ).toEqual({ cancel: ['2026-07-14'], schedule: [] });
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

  it('cancelToday (after a seal) cancels only nudge-<today> and never touches decisions', async () => {
    const today = '2026-07-14';
    const { db, reminder, fake, notifier } = setup(localMs(2026, 7, 14, 10, 0));
    reminder.setHour(20);
    await notifier.sync(today);
    expect(fake.scheduled.has(identifierFor(today))).toBe(true);
    expect(fake.scheduled.has(identifierFor('2026-07-15'))).toBe(true);

    fake.cancelled.length = 0;
    const calls = fake.scheduleCalls.length;
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES (?, 1, 'full_chapter')`, [today]);
    await notifier.cancelToday(today);

    // S04: at once, then again on the chain; the re-plan schedules nothing (no cards).
    expect(fake.cancelled).toEqual([identifierFor(today), identifierFor(today)]);
    expect(fake.scheduleCalls).toHaveLength(calls);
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

// memory-reminders S01 — the short-wait notification. Synthetic cards only.
const MIN = 60_000;

/** A synthetic FSRS card; `state` 1 = learning, 2 = review. */
function cardRow(id: number, over: Partial<ReviewCardRow> = {}): ReviewCardRow {
  return {
    card_id: id,
    passage_id: id,
    revision: 1,
    mode: 'fsrs',
    state: 1,
    model_version: 'test',
    card_json: '{}',
    due_ms: null,
    due_day: '2026-07-14',
    paused: 0,
    buried_until: null,
    introduced_day: '2026-07-14',
    cohort: 'new',
    rung: null,
    legacy_json: null,
    created_at: 0,
    updated_at: 0,
    ...over,
  };
}

function cardsSetup(start: number, opts?: Parameters<typeof fakeNotifications>[0]) {
  const db = openTestDb();
  migrate(db);
  meta.set(db, 'brand_notification_title_v1', '1');
  meta.set(db, 'reminder_v2', '1');
  const reminder = new ReminderService(db);
  const fake = fakeNotifications(opts);
  const state = { now: start, rows: [] as ReviewCardRow[] };
  const make = () => new Notifier(db, fake, reminder, () => state.now, () => state.rows);
  return { db, reminder, fake, state, notifier: make(), make };
}

const cardsPending = (fake: ReturnType<typeof fakeNotifications>) =>
  [...fake.scheduled.keys()].filter((id) => id === CARDS_ID);
const cardsCalls = (fake: ReturnType<typeof fakeNotifications>) =>
  fake.scheduleCalls.filter((c) => c.identifier === CARDS_ID);

describe('planCards (pure)', () => {
  const now = localMs(2026, 7, 14, 10);
  it('at the latest waiting card; keep for a ready learning card; none otherwise', () => {
    const a = cardRow(1, { due_ms: now + MIN });
    const b = cardRow(2, { due_ms: now + 10 * MIN });
    expect(planCards([a, b], { now })).toEqual({ kind: 'at', at: now + 10 * MIN });
    expect(planCards([cardRow(3, { due_ms: now - MIN })], { now })).toEqual({ kind: 'keep' });
    expect(planCards([cardRow(4, { state: 2, due_day: '2026-07-14' })], { now })).toEqual({ kind: 'none' });
    expect(planCards([cardRow(5, { state: 0, card_json: null })], { now })).toEqual({ kind: 'none' });
    expect(planCards([], { now })).toEqual({ kind: 'none' });
  });

  it('a paused or buried card is neither waiting nor ready', () => {
    const waiting = { due_ms: now + MIN };
    expect(planCards([cardRow(1, { ...waiting, paused: 1 })], { now })).toEqual({ kind: 'none' });
    expect(planCards([cardRow(2, { ...waiting, buried_until: '2026-07-15' })], { now })).toEqual({ kind: 'none' });
    // A paused or buried ready learning card does not hold an alarm either.
    expect(planCards([cardRow(3, { due_ms: now - MIN, paused: 1 })], { now })).toEqual({ kind: 'none' });
    expect(planCards([cardRow(4, { due_ms: now - MIN, buried_until: '2026-07-15' })], { now })).toEqual({ kind: 'none' });
    // Only the unpaused waiting card counts toward the group's time.
    expect(
      planCards([cardRow(5, { due_ms: now + MIN }), cardRow(6, { due_ms: now + 10 * MIN, paused: 1 })], { now }),
    ).toEqual({ kind: 'at', at: now + MIN });
  });
});

describe('Notifier short wait (cards-waiting)', () => {
  const start = localMs(2026, 7, 14, 10, 0);

  it('one card: one notification at its due time, with no card data in the request', async () => {
    const { fake, state, notifier } = cardsSetup(start);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.syncCards();

    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    const req = fake.scheduled.get(CARDS_ID)!;
    expect(req.trigger?.value).toBe(start + MIN);
    expect(req.content.title).toBe(CARDS_COPY.title);
    expect(req.content.body).toBe('Your memory cards are ready.');
    expect(req.content.data).toEqual({ open: 'memory' });
    const call = cardsCalls(fake)[0].content as Record<string, unknown>;
    expect(Object.keys(call).sort()).toEqual(['body', 'data', 'sound', 'title', 'vibrate']);
    expect(JSON.stringify(call)).not.toMatch(/passage|card_id|"1"|\d+ card/);

    // A repeat sync with nothing changed schedules nothing more.
    await notifier.syncCards();
    expect(cardsCalls(fake)).toHaveLength(1);
  });

  it('a group: one notification, once the last is ready', async () => {
    const { fake, state, notifier } = cardsSetup(start);
    state.rows = [cardRow(1, { due_ms: start + MIN }), cardRow(2, { due_ms: start + 10 * MIN })];
    await notifier.syncCards();
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    expect(fake.scheduled.get(CARDS_ID)?.trigger?.value).toBe(start + 10 * MIN);
  });

  it('a new rating moves it later by replacing, never by cancelling first', async () => {
    const { fake, state, notifier } = cardsSetup(start);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.syncCards();
    state.now = start + 30_000;
    state.rows = [cardRow(1, { due_ms: state.now + 10 * MIN, revision: 2 })];
    await notifier.syncCards();

    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    expect(fake.scheduled.get(CARDS_ID)?.trigger?.value).toBe(start + 30_000 + 10 * MIN);
    expect(fake.cancelled).not.toContain(CARDS_ID);
  });

  it('keep leaves an overdue pending alarm but cancels a future one', async () => {
    const { fake, state, notifier } = cardsSetup(start);
    // Card A is ready (learning), waiting card B holds the alarm.
    const a = cardRow(1, { due_ms: start - MIN });
    const b = cardRow(2, { due_ms: start + 10 * MIN });
    state.rows = [a, b];
    await notifier.syncCards();
    expect(fake.scheduled.get(CARDS_ID)?.trigger?.value).toBe(start + 10 * MIN);

    // B is deleted: only A, ready, remains. The future alarm is now wrong.
    state.rows = [a];
    await notifier.syncCards();
    expect(cardsPending(fake)).toEqual([]);
    expect(fake.cancelled).toContain(CARDS_ID);

    // Android late: B's alarm is due but still pending when B turns ready. Kept.
    state.rows = [a, b];
    await notifier.syncCards();
    state.now = start + 11 * MIN;
    const cancels = fake.cancelled.length;
    const dismissals = fake.dismissed.length;
    await notifier.syncCards();
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    expect(fake.cancelled).toHaveLength(cancels);
    expect(fake.dismissed).toHaveLength(dismissals);
  });

  it('two Notifiers on one database stay serialized on one chain', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    let held = false;
    const { fake, state, notifier, make } = cardsSetup(start, {
      onSchedule: async () => {
        if (!held) {
          held = true;
          await gate;
        }
      },
    });
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    const first = notifier.syncCards();
    await vi.waitFor(() => expect(held).toBe(true));
    // A translation switch built a second Notifier; a new rating arrives meanwhile.
    state.rows = [cardRow(1, { due_ms: start + 10 * MIN, revision: 2 })];
    const second = make().syncCards();
    release();
    await Promise.all([first, second]);
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    expect(fake.scheduled.get(CARDS_ID)?.trigger?.value).toBe(start + 10 * MIN);
  });

  it('clearAll cancels and dismisses both kinds only, and forgets the scheduled hour', async () => {
    const { db, reminder, fake, state, notifier } = cardsSetup(start);
    reminder.setHour(19);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.sync('2026-07-14');
    expect(fake.scheduled.size).toBe(32);
    fake.deliver(identifierFor('2026-07-14'));
    fake.deliver(CARDS_ID);
    state.rows = [cardRow(1, { due_ms: start + 5 * MIN, revision: 2 })];
    await notifier.syncCards();
    const foreign: StoredRequest = {
      identifier: 'someone-else',
      content: { title: 'x', body: 'y', subtitle: null, categoryIdentifier: null, sound: null, data: null },
      trigger: null,
    };
    fake.scheduled.set(foreign.identifier, foreign);
    fake.presented.set('shown-else', { ...foreign, identifier: 'shown-else' });

    await notifier.clearAll();
    expect([...fake.scheduled.keys()]).toEqual(['someone-else']);
    expect([...fake.presented.keys()]).toEqual(['shown-else']);
    expect(meta.get(db, 'reminder_scheduled_hour')).toBe('');
  });

  it('re-rating dismisses a delivered one', async () => {
    const { fake, state, notifier } = cardsSetup(start);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.syncCards();
    fake.deliver(CARDS_ID);
    state.now = start + 2 * MIN;
    state.rows = [cardRow(1, { due_ms: state.now + 10 * MIN, revision: 2 })];
    await notifier.syncCards();
    expect(fake.presented.has(CARDS_ID)).toBe(false);
    expect(fake.scheduled.get(CARDS_ID)?.trigger?.value).toBe(start + 12 * MIN);
  });

  it.each([
    ['finished (graduated to review, due on a later day)', { state: 2, due_ms: null, due_day: '2026-07-17' }],
    ['paused', { paused: 1 }],
    ['buried', { buried_until: '2026-07-15' }],
  ] as const)('a %s waiting card cancels it, and dismisses a shown one', async (_name, change) => {
    const { fake, state, notifier } = cardsSetup(start);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.syncCards();
    fake.presented.set(CARDS_ID, fake.scheduled.get(CARDS_ID)!); // an earlier one still showing
    state.rows = [cardRow(1, { due_ms: start + MIN, revision: 2, ...change })];
    await notifier.syncCards();
    expect(cardsPending(fake)).toEqual([]);
    expect(fake.presented.has(CARDS_ID)).toBe(false);
  });

  it('a deleted waiting card cancels it', async () => {
    const { fake, state, notifier } = cardsSetup(start);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.syncCards();
    state.rows = [];
    await notifier.syncCards();
    expect(cardsPending(fake)).toEqual([]);
    expect(fake.cancelled).toEqual([CARDS_ID]);
  });

  it('the switch off, Pause and denied permission each cancel; on again schedules', async () => {
    const { reminder, fake, state, notifier } = cardsSetup(start);
    state.rows = [cardRow(1, { due_ms: start + MIN })];

    for (const [off, on] of [
      [() => reminder.setCards(false), () => reminder.setCards(true)],
      [() => reminder.setPaused(true), () => reminder.setPaused(false)],
      [() => fake.setPermission('denied', false), () => fake.setPermission('granted', true)],
    ] as const) {
      await notifier.syncCards();
      expect(cardsPending(fake)).toEqual([CARDS_ID]);
      off();
      await notifier.syncCards();
      expect(cardsPending(fake)).toEqual([]);
      on();
    }
    await notifier.syncCards();
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
  });

  it('never touches nudge-*, and the nudge sweeps never touch it', async () => {
    const { reminder, fake, state, notifier } = cardsSetup(start);
    reminder.setHour(19);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.sync('2026-07-14');
    const nudges = [...fake.scheduled.keys()].filter((id) => id.startsWith('nudge-'));
    expect(nudges).toHaveLength(31);

    state.rows = [];
    await notifier.syncCards();
    expect([...fake.scheduled.keys()].filter((id) => id.startsWith('nudge-'))).toEqual(nudges);
    expect(fake.cancelled.filter((id) => id.startsWith('nudge-'))).toEqual([]);
    expect(fake.dismissed.filter((id) => id.startsWith('nudge-'))).toEqual([]);

    // Hour change and the daily reminder turned off sweep nudges only.
    state.rows = [cardRow(1, { due_ms: start + 2 * MIN })];
    await notifier.syncCards();
    reminder.setHour(20);
    await notifier.sync('2026-07-14');
    reminder.setHour(null);
    await notifier.sync('2026-07-14');
    expect([...fake.scheduled.keys()]).toEqual([CARDS_ID]);
  });

  it('rapid ratings leave one, at the last rating', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    let held = false;
    const { fake, state, notifier } = cardsSetup(start, {
      onSchedule: async () => {
        if (!held) {
          held = true;
          await gate;
        }
      },
    });
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    const runs = [notifier.syncCards()];
    await vi.waitFor(() => expect(held).toBe(true));
    for (let i = 2; i <= 6; i++) {
      state.rows = [cardRow(1, { due_ms: start + i * MIN, revision: i })];
      runs.push(notifier.syncCards(), notifier.sync('2026-07-14'));
    }
    release();
    await Promise.all(runs);
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    expect(fake.scheduled.get(CARDS_ID)?.trigger?.value).toBe(start + 6 * MIN);
    // The first run, one coalesced trailing syncCards and one coalesced sync().
    expect(cardsCalls(fake).length).toBeLessThanOrEqual(2);
  });

  it('a failed short-wait schedule never blocks the daily reminder; the next sync repairs it', async () => {
    let fail = true;
    const { reminder, fake, state, notifier } = cardsSetup(start, {
      onSchedule: async () => {
        if (fail) {
          fail = false;
          throw new Error('schedule failed');
        }
      },
    });
    reminder.setHour(19);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await expect(notifier.sync('2026-07-14')).rejects.toThrow('schedule failed');
    expect([...fake.scheduled.keys()].filter((id) => id.startsWith('nudge-'))).toHaveLength(31);
    expect(cardsPending(fake)).toEqual([]);
    await notifier.sync('2026-07-14');
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
  });

  it('a pending alarm whose time cannot be read is kept, never rescheduled or dismissed each sync', async () => {
    const { fake, state, notifier } = cardsSetup(start);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.syncCards();
    fake.scheduled.get(CARDS_ID)!.trigger = null; // an output trigger with no numeric value
    const calls = cardsCalls(fake).length;
    const dismissals = fake.dismissed.length;
    for (let i = 0; i < 3; i++) await notifier.syncCards();
    expect(cardsCalls(fake)).toHaveLength(calls);
    expect(fake.dismissed).toHaveLength(dismissals);
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    // keep: an unknown time is kept too.
    state.now = start + 2 * MIN;
    await notifier.syncCards();
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    expect(fake.cancelled).toEqual([]);
  });

  it('a restore then a reload leaves no nudge at the old hour, even when the clear fails (Smart Review #2)', async () => {
    const today = '2026-07-14';
    let failCancel = false;
    const { db, reminder, fake, notifier, make } = cardsSetup(start);
    const realCancel = fake.cancelScheduledNotificationAsync.bind(fake);
    fake.cancelScheduledNotificationAsync = async (id: string) => {
      if (failCancel) throw new Error('cancel failed');
      await realCancel(id);
    };
    reminder.setHour(19);
    await notifier.sync(today);
    expect([...fake.scheduled.values()].every((r) => new Date(r.trigger!.value).getHours() === 19)).toBe(true);

    // The restore writes the backup's meta: hour 21, and a scheduled-hour key
    // that already says 21, so a plain reload would keep every 19:00 alarm.
    meta.set(db, 'reminder_hour', '21');
    meta.set(db, 'reminder_scheduled_hour', '21');
    failCancel = true;
    await expect(notifier.clearAll()).rejects.toThrow('cancel failed');
    expect(meta.get(db, 'reminder_scheduled_hour')).toBe('');
    failCancel = false;

    // The reload: a fresh Notifier on the restored data.
    await make().sync(today);
    const nudges = [...fake.scheduled.values()].filter((r) => r.identifier.startsWith('nudge-'));
    expect(nudges).toHaveLength(31);
    expect(nudges.every((r) => new Date(r.trigger!.value).getHours() === 21)).toBe(true);
  });

  it('keeps the decisions table empty', async () => {
    const { db, state, notifier } = cardsSetup(start);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.sync('2026-07-14');
    await notifier.clearAll();
    expect(db.all('SELECT * FROM decisions')).toHaveLength(0);
  });
});

describe('memory-reminders S02: where a tap lands', () => {
  const start = localMs(2026, 7, 14, 10, 0);

  it('routeFor: only read and memory route; missing, unknown or older requests open as today', () => {
    expect(routeFor({ open: 'memory' })).toBe('memory');
    expect(routeFor({ open: 'read' })).toBe('read');
    for (const data of [undefined, null, {}, { open: 'pray' }, { open: 'library' }, { open: 1 }, 'memory', { route: 'memory' }]) {
      expect(routeFor(data), JSON.stringify(data)).toBeNull();
    }
  });

  it('showInApp: only the short wait, and only while Memory is not on screen', () => {
    expect(showInApp(CARDS_ID, false)).toBe(true);
    expect(showInApp(CARDS_ID, true)).toBe(false);
    // The daily reminder stays silent in the app, as it is today.
    expect(showInApp(identifierFor('2026-07-14'), false)).toBe(false);
    expect(showInApp(identifierFor('2026-07-14'), true)).toBe(false);
    expect(showInApp('something-else', false)).toBe(false);
  });

  it('tapDecision: the default action routes once per tap, even across a JS reload; anything else is refused', () => {
    const DEFAULT = 'expo.modules.notifications.actions.DEFAULT';
    const tap = (date: number, data: unknown, action = DEFAULT): TapResponse => ({
      actionIdentifier: action,
      notification: { date, request: { identifier: CARDS_ID, content: { data } } },
    });
    // A cold-start tap on a notification delivered long before this run: still routes.
    const delivered = start - 3 * 60 * MIN;
    const first = tapDecision(tap(delivered, { open: 'memory' }), DEFAULT, null);
    expect(first).toEqual({ kind: 'route', key: `${CARDS_ID}@${delivered}`, tab: 'memory' });
    // Reset / Restart reloads JS in the same process and Android replays the same response
    // to the new listener: the key kept in meta skips it.
    const db = openTestDb();
    migrate(db);
    meta.set(db, 'notification_tap_handled', tapKey(tap(delivered, { open: 'memory' })));
    expect(tapDecision(tap(delivered, { open: 'memory' }), DEFAULT, meta.get(db, 'notification_tap_handled'))).toEqual({ kind: 'skip' });
    // A later tap on a new delivery routes.
    expect(tapDecision(tap(delivered + MIN, { open: 'read' }), DEFAULT, meta.get(db, 'notification_tap_handled'))).toMatchObject({ kind: 'route', tab: 'read' });
    // Not the tap itself, or nowhere to go: refused (and cleared at once by the hook).
    expect(tapDecision(tap(delivered, { open: 'memory' }, 'dismiss'), DEFAULT, null)).toMatchObject({ kind: 'refuse' });
    expect(tapDecision(tap(delivered, undefined), DEFAULT, null)).toMatchObject({ kind: 'refuse' });
  });

  it('dismissCards takes down a delivered short-wait notification and leaves the rest', async () => {
    const { reminder, fake, state, notifier } = cardsSetup(start);
    reminder.setHour(19);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.sync('2026-07-14');
    fake.deliver(CARDS_ID);
    fake.deliver(identifierFor('2026-07-14'));
    const pendingBefore = [...fake.scheduled.keys()].sort();
    await notifier.dismissCards();
    expect(fake.presented.has(CARDS_ID)).toBe(false);
    expect(fake.presented.has(identifierFor('2026-07-14'))).toBe(true);
    expect(fake.dismissed.filter((id) => id !== CARDS_ID)).toEqual([]);
    // Nothing pending is cancelled or added.
    expect([...fake.scheduled.keys()].sort()).toEqual(pendingBefore);
  });

  it('dismissCards waits its turn on the shared chain', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    let held = false;
    const order: string[] = [];
    const { fake, state, notifier, make } = cardsSetup(start, {
      onSchedule: async () => {
        if (!held) {
          held = true;
          await gate;
        }
        order.push('schedule');
      },
    });
    const dismiss = fake.dismissNotificationAsync.bind(fake);
    fake.dismissNotificationAsync = async (id) => {
      order.push(`dismiss:${id}`);
      await dismiss(id);
    };
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    const sync = notifier.syncCards();
    await vi.waitFor(() => expect(held).toBe(true));
    const done = make().dismissCards();
    release();
    await Promise.all([sync, done]);
    // syncCards' own dismiss, its schedule, then the queued dismissCards.
    expect(order).toEqual([`dismiss:${CARDS_ID}`, 'schedule', `dismiss:${CARDS_ID}`]);
  });
});

describe('memory-reminders S03: the Learning break offer', () => {
  const start = localMs(2026, 7, 14, 10, 0);

  it('cardsOffer: granted; askable is the button (Android 13 reports denied before asking); else the plain words', () => {
    expect(cardsOffer({ status: 'granted', canAskAgain: false }, true)).toBe('granted');
    expect(cardsOffer({ status: 'undetermined', canAskAgain: true }, false)).toBe('ask');
    expect(cardsOffer({ status: 'denied', canAskAgain: true }, false)).toBe('ask');
    expect(cardsOffer({ status: 'denied', canAskAgain: false }, false)).toBe('denied');
    // Refused in this visit: the button asks once.
    expect(cardsOffer({ status: 'denied', canAskAgain: true }, true)).toBe('denied');
  });

  it('undetermined, then granted by the ask, then sync() leaves one alarm', async () => {
    const { fake, state, notifier } = cardsSetup(start, { permission: { status: 'undetermined', canAskAgain: true } });
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    // Before the ask: the offer never prompts, and nothing is planned.
    const requestSpy = vi.spyOn(fake, 'requestPermissionsAsync');
    expect(await notifier.permissionOffer()).toBe('ask');
    await notifier.sync('2026-07-14');
    expect(requestSpy).not.toHaveBeenCalled();
    expect(cardsPending(fake)).toEqual([]);

    // The reader allows it.
    requestSpy.mockImplementationOnce(async () => {
      fake.setPermission('granted', true);
      return { status: 'granted' };
    });
    expect(await notifier.permission()).toBe('granted');
    await notifier.sync('2026-07-14');
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    expect(cardsCalls(fake)).toHaveLength(1);
    expect(await notifier.permissionOffer()).toBe('granted');

    // A second sync (the foreground re-check) adds none.
    await notifier.sync('2026-07-14');
    expect(cardsCalls(fake)).toHaveLength(1);
  });

  it('refused: nothing is planned and the offer turns to the plain words', async () => {
    const { fake, state, notifier } = cardsSetup(start, { permission: { status: 'denied', canAskAgain: true } });
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    vi.spyOn(fake, 'requestPermissionsAsync').mockImplementationOnce(async () => {
      fake.setPermission('denied', false);
      return { status: 'denied' };
    });
    expect(await notifier.permission()).toBe('denied');
    await notifier.sync('2026-07-14');
    expect(cardsPending(fake)).toEqual([]);
    expect(await notifier.permissionOffer()).toBe('denied');
  });
});

describe('memory-reminders D16: the short wait is a silent heads-up (owner, 2026-12-27)', () => {
  const start = localMs(2026, 7, 14, 10, 0);

  it('its own channel: HIGH importance (heads-up), no sound, no vibration, a fresh id', () => {
    expect(CARDS_CHANNEL_ID).toBe('cards-waiting-quiet-v1');
    expect(CARDS_CHANNEL).toEqual({ name: 'Memory cards', importance: 6, sound: null, enableVibrate: false });
  });

  it('the channel is created before the first schedule, once per notifier, and the cards use it', async () => {
    const order: string[] = [];
    const { fake, state, notifier } = cardsSetup(start);
    const setChannel = fake.setNotificationChannelAsync.bind(fake);
    fake.setNotificationChannelAsync = async (id, channel) => {
      order.push(`channel:${id}`);
      return setChannel(id, channel);
    };
    const schedule = fake.scheduleNotificationAsync.bind(fake);
    fake.scheduleNotificationAsync = async (request) => {
      order.push(`schedule:${request.identifier}`);
      return schedule(request);
    };
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.syncCards();
    expect(order).toEqual([`channel:${CARDS_CHANNEL_ID}`, `schedule:${CARDS_ID}`]);
    expect(fake.channels).toEqual([{ id: CARDS_CHANNEL_ID, channel: { ...CARDS_CHANNEL } }]);
    expect(fake.scheduled.get(CARDS_ID)!.trigger?.channelId).toBe(CARDS_CHANNEL_ID);

    // Moved later by a new rating: the same channel, not created again.
    state.rows = [cardRow(1, { due_ms: start + 10 * MIN })];
    await notifier.syncCards();
    expect(fake.channels).toHaveLength(1);
    expect(fake.scheduled.get(CARDS_ID)!.trigger?.channelId).toBe(CARDS_CHANNEL_ID);
  });

  it('a failed channel schedules nothing (the fallback channel sounds) and the next sync retries', async () => {
    const { fake, state, notifier } = cardsSetup(start);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    const setChannel = fake.setNotificationChannelAsync.bind(fake);
    let fail = true;
    fake.setNotificationChannelAsync = async (id, channel) => {
      if (fail) {
        fail = false;
        throw new Error('channel failed');
      }
      return setChannel(id, channel);
    };
    await expect(notifier.syncCards()).rejects.toThrow('channel failed');
    expect(cardsPending(fake)).toEqual([]);
    await notifier.syncCards();
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    expect(fake.channels).toHaveLength(1);
  });

  it('the daily reminder keeps the fallback channel: no channel on its trigger, none created for it', async () => {
    const { reminder, fake, notifier } = cardsSetup(start);
    reminder.setHour(20);
    await notifier.sync('2026-07-14');
    const nudges = [...fake.scheduled.values()].filter((r) => r.identifier.startsWith('nudge-'));
    expect(nudges.length).toBeGreaterThan(0);
    for (const n of nudges) expect(n.trigger?.channelId).toBeNull();
    expect(fake.channels).toEqual([]);
  });

  it('in the app: the short wait is a banner with shouldPlaySound true (no setSilent); the daily reminder is unchanged', () => {
    expect(inAppBehavior(CARDS_ID, false)).toEqual({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false });
    expect(inAppBehavior(CARDS_ID, true)).toEqual({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false });
    for (const memoryVisible of [false, true]) {
      expect(inAppBehavior('nudge-2026-07-14', memoryVisible)).toEqual({
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      });
    }
  });
});

describe('memory-reminders D25: Settings says "off" once the app has asked', () => {
  const start = localMs(2026, 7, 14, 10, 0);

  it('remindersOff (pure): never asked and askable is not off; asked, anything but granted is', () => {
    expect(remindersOff({ status: 'denied', canAskAgain: true }, false)).toBe(false);
    expect(remindersOff({ status: 'undetermined', canAskAgain: true }, false)).toBe(false);
    expect(remindersOff({ status: 'denied', canAskAgain: false }, false)).toBe(true);
    expect(remindersOff({ status: 'denied', canAskAgain: true }, true)).toBe(true);
    expect(remindersOff({ status: 'granted', canAskAgain: true }, true)).toBe(false);
  });

  it('never asked (Android 13 fresh install): not off; asked then denied, still askable: off', async () => {
    const { db, fake, notifier } = cardsSetup(start, { permission: { status: 'denied', canAskAgain: true } });
    expect(await notifier.remindersOff()).toBe(false);
    expect(meta.get(db, PERMISSION_ASKED_KEY)).toBeNull();

    // The dialog shows and the reader refuses; Android 13 still lets the app ask again.
    expect(await notifier.permission()).toBe('denied');
    expect(meta.get(db, PERMISSION_ASKED_KEY)).toBe('1');
    expect(await notifier.permissionOffer()).toBe('ask');
    expect(await notifier.remindersOff()).toBe(true);
    // A later grant clears it.
    fake.setPermission('granted', true);
    expect(await notifier.remindersOff()).toBe(false);
  });

  it('no dialog shown (already granted, or no longer askable): not recorded as asked', async () => {
    const { db, fake, notifier } = cardsSetup(start);
    await notifier.permission();
    fake.setPermission('denied', false);
    await notifier.permission();
    expect(meta.get(db, PERMISSION_ASKED_KEY)).toBeNull();
  });
});

describe('memory-reminders D26: quiet before Android O, where the channel is ignored', () => {
  const start = localMs(2026, 7, 14, 10, 0);

  it('the cards content carries sound false and a zero vibration; the daily reminder carries neither', async () => {
    const { reminder, fake, state, notifier } = cardsSetup(start);
    expect(CARDS_QUIET).toEqual({ sound: false, vibrate: [0, 0] });
    reminder.setHour(20);
    state.rows = [cardRow(1, { due_ms: start + MIN })];
    await notifier.sync('2026-07-14');
    const cards = cardsCalls(fake)[0].content as Record<string, unknown>;
    expect(cards.sound).toBe(false);
    expect(cards.vibrate).toEqual([0, 0]);
    const nudge = fake.scheduleCalls.find((c) => c.identifier.startsWith('nudge-'))!.content as Record<string, unknown>;
    expect('sound' in nudge).toBe(false);
    expect('vibrate' in nudge).toBe(false);
  });
});

// memory-reminders S04 — the daily reminder covers cards. Synthetic cards only.
describe('memory-reminders S04: the daily reminder covers cards', () => {
  const TODAY = '2026-07-14';
  const start = localMs(2026, 7, 14, 10, 0);
  const review = (id: number, due_day: string) => cardRow(id, { state: 2, due_day });
  const seal = (db: ReturnType<typeof cardsSetup>['db'], date: string) =>
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES (?, 1, 'full_chapter')`, [date]);
  const nudge = (fake: ReturnType<typeof fakeNotifications>, date: string) => fake.scheduled.get(identifierFor(date));
  const nudgeCalls = (fake: ReturnType<typeof fakeNotifications>) => fake.scheduleCalls.filter((c) => c.identifier.startsWith('nudge-'));
  const window = Array.from({ length: 31 }, (_, i) => addDays(TODAY, i));

  it('all four outcomes, each with its tap target', async () => {
    const { db, reminder, fake, state, notifier } = cardsSetup(start);
    reminder.setHour(20);
    await notifier.sync(TODAY);
    expect(nudge(fake, TODAY)?.content).toMatchObject({ body: "You haven't read today yet.", data: { open: 'read' } });

    state.rows = [review(1, TODAY)];
    await notifier.sync(TODAY);
    expect(nudge(fake, TODAY)?.content).toMatchObject({ body: "You haven't read today yet, and memory cards are ready.", data: { open: 'read' } });
    expect(routeFor(nudge(fake, TODAY)?.content.data)).toBe('read');

    seal(db, TODAY);
    await notifier.sync(TODAY);
    expect(nudge(fake, TODAY)?.content).toMatchObject({ body: 'Your memory cards are ready.', data: { open: 'memory' } });
    expect(routeFor(nudge(fake, TODAY)?.content.data)).toBe('memory');

    state.rows = [];
    await notifier.sync(TODAY);
    expect(nudge(fake, TODAY)).toBeUndefined();
    expect(fake.scheduled.size).toBe(30);
    expect(db.all('SELECT * FROM decisions')).toHaveLength(0);
  });

  it('a card due on day 5 changes days 5–30 only, and reviewing it changes them back', async () => {
    const { reminder, fake, state, notifier } = cardsSetup(start);
    reminder.setHour(20);
    await notifier.sync(TODAY);
    const before = fake.scheduleCalls.length;

    state.rows = [review(1, window[4])];
    await notifier.sync(TODAY);
    const changed = fake.scheduleCalls.slice(before).map((c) => c.identifier);
    expect(changed).toEqual(window.slice(4).map(identifierFor));
    for (const [i, date] of window.entries()) {
      expect(nudge(fake, date)?.content.body).toBe(i < 4 ? NUDGE_BODY.unread : NUDGE_BODY.unreadCards);
    }
    expect(fake.cancelled).toEqual([]);

    // Reviewed: next due beyond the window.
    const mid = fake.scheduleCalls.length;
    state.rows = [review(1, '2026-09-01')];
    await notifier.sync(TODAY);
    expect(fake.scheduleCalls.slice(mid).map((c) => c.identifier)).toEqual(window.slice(4).map(identifierFor));
    for (const date of window) expect(nudge(fake, date)?.content.body).toBe(NUDGE_BODY.unread);
    expect(fake.scheduled.size).toBe(31);
  });

  it('seal with cards ready: today becomes cards-only; without: today goes and nothing replaces it', async () => {
    const withCards = cardsSetup(start);
    withCards.reminder.setHour(20);
    withCards.state.rows = [review(1, TODAY)];
    await withCards.notifier.sync(TODAY);
    expect(nudge(withCards.fake, TODAY)?.content.body).toBe(NUDGE_BODY.unreadCards);
    seal(withCards.db, TODAY);
    await withCards.notifier.cancelToday(TODAY);
    expect(nudge(withCards.fake, TODAY)?.content).toMatchObject({ body: NUDGE_BODY.cards, data: { open: 'memory' } });
    expect(nudge(withCards.fake, TODAY)?.trigger?.value).toBe(localMs(2026, 7, 14, 20));
    expect(nudge(withCards.fake, '2026-07-15')?.content.body).toBe(NUDGE_BODY.unreadCards);

    const without = cardsSetup(start);
    without.reminder.setHour(20);
    await without.notifier.sync(TODAY);
    seal(without.db, TODAY);
    const calls = without.fake.scheduleCalls.length;
    await without.notifier.cancelToday(TODAY);
    expect(nudge(without.fake, TODAY)).toBeUndefined();
    expect(without.fake.scheduleCalls).toHaveLength(calls);
    expect(without.fake.scheduled.size).toBe(30);
  });

  it('seal during a running sync: the cancel is immediate, and the chain undoes what the sync then added', async () => {
    let reached!: () => void;
    const blocked = new Promise<void>((r) => (reached = r));
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let first = true;
    const { db, reminder, fake, state, notifier } = cardsSetup(start, {
      onSchedule: async () => {
        if (!first) return;
        first = false;
        reached();
        await gate;
      },
    });
    reminder.setHour(20);
    state.rows = [review(1, TODAY)];
    const running = notifier.sync(TODAY);
    await blocked; // mid-schedule of today's "You haven't read…, and memory cards are ready."

    seal(db, TODAY);
    const sealing = notifier.cancelToday(TODAY);
    await Promise.resolve();
    // The first cancel ran at once, not behind the running sync.
    expect(fake.cancelled).toEqual([identifierFor(TODAY)]);

    release();
    await Promise.all([running, sealing]);
    expect(fake.cancelled).toEqual([identifierFor(TODAY), identifierFor(TODAY)]);
    expect(nudge(fake, TODAY)?.content.body).toBe(NUDGE_BODY.cards);
    expect(fake.scheduled.size).toBe(31);
  });

  it('a failure while sealing leaves silence, never a false "You haven\'t read"', async () => {
    let failGetAll = false;
    const { db, reminder, fake, state, notifier } = cardsSetup(start, {
      onGetAll: async () => {
        if (failGetAll) throw new Error('pending read failed');
      },
    });
    reminder.setHour(20);
    state.rows = [review(1, TODAY)];
    await notifier.sync(TODAY);
    seal(db, TODAY);
    failGetAll = true;
    await expect(notifier.cancelToday(TODAY)).rejects.toThrow('pending read failed');
    expect(nudge(fake, TODAY)).toBeUndefined();

    // The immediate cancel failing still leaves the chain's cancel and re-plan.
    failGetAll = false;
    await notifier.sync(TODAY);
    const second = cardsSetup(start);
    second.reminder.setHour(20);
    await second.notifier.sync(TODAY);
    seal(second.db, TODAY);
    const cancel = second.fake.cancelScheduledNotificationAsync.bind(second.fake);
    let failOnce = true;
    second.fake.cancelScheduledNotificationAsync = async (id: string) => {
      if (failOnce) {
        failOnce = false;
        throw new Error('cancel failed');
      }
      return cancel(id);
    };
    await expect(second.notifier.cancelToday(TODAY)).rejects.toThrow('cancel failed');
    expect(nudge(second.fake, TODAY)).toBeUndefined();
  });

  it('a late reminder still pending after its hour: left while unread, cancelled once the seal makes it false', async () => {
    const { db, reminder, fake, state, notifier } = cardsSetup(start);
    reminder.setHour(20);
    state.rows = [review(1, TODAY)];
    await notifier.sync(TODAY);
    // 20:30 and Android hasn't delivered it yet.
    state.now = localMs(2026, 7, 14, 20, 30);
    const calls = fake.scheduleCalls.length;
    await notifier.sync(TODAY);
    expect(nudge(fake, TODAY)?.content.body).toBe(NUDGE_BODY.unreadCards);
    expect(fake.scheduleCalls).toHaveLength(calls);

    seal(db, TODAY);
    await notifier.sync(TODAY); // a sync alone (the seal's own cancel aside) takes it down
    expect(nudge(fake, TODAY)).toBeUndefined();
    expect(fake.scheduleCalls).toHaveLength(calls); // never scheduled past its hour
    await notifier.cancelToday(TODAY);
    expect(nudge(fake, TODAY)).toBeUndefined();
    expect(fake.scheduleCalls).toHaveLength(calls);
  });

  it('same hour key but a wrong pending time is corrected by replacing, not cancelling', async () => {
    const { db, reminder, fake, notifier } = cardsSetup(start);
    reminder.setHour(20);
    await notifier.sync(TODAY);
    expect(meta.get(db, 'reminder_scheduled_hour')).toBe('20');
    const id = identifierFor('2026-07-20');
    fake.scheduled.get(id)!.trigger!.value = localMs(2026, 7, 20, 21);
    const calls = fake.scheduleCalls.length;
    await notifier.sync(TODAY);
    expect(fake.scheduleCalls.slice(calls).map((c) => c.identifier)).toEqual([id]);
    expect(fake.scheduled.get(id)?.trigger?.value).toBe(localMs(2026, 7, 20, 20));
    expect(fake.cancelled).toEqual([]);
  });

  it('hour 2: cards are counted at 2 AM the next calendar day, still on the day before', async () => {
    const now = localMs(2026, 7, 14, 23, 0);
    const { reminder, fake, state, notifier } = cardsSetup(now);
    reminder.setHour(2);
    // Due the 15th by calendar: at 2 AM on the 15th the logical day is still the 14th.
    state.rows = [review(1, '2026-07-15')];
    await notifier.sync(TODAY);
    expect(nudge(fake, TODAY)?.trigger?.value).toBe(localMs(2026, 7, 15, 2));
    expect(nudge(fake, TODAY)?.content.body).toBe(NUDGE_BODY.unread);
    expect(nudge(fake, '2026-07-15')?.content.body).toBe(NUDGE_BODY.unreadCards);

    // A learning step ready by 1 AM is ready at today's 2 AM reminder.
    state.rows = [cardRow(2, { due_ms: localMs(2026, 7, 15, 1) })];
    await notifier.sync(TODAY);
    expect(nudge(fake, TODAY)?.content.body).toBe(NUDGE_BODY.unreadCards);
  });

  it('requests pending from an older version (no route) are replaced once, at the same hour', async () => {
    const { db, reminder, fake, notifier } = cardsSetup(start);
    meta.set(db, 'reminder_scheduled_hour', '20');
    reminder.setHour(20);
    for (const date of window) {
      fake.scheduled.set(identifierFor(date), {
        identifier: identifierFor(date),
        content: { title: 'One Blue Thread', body: NUDGE_BODY.unread, subtitle: null, categoryIdentifier: null, sound: null, data: null },
        trigger: { type: 'date', value: triggerFor(date, 20).getTime(), channelId: null },
      });
    }
    await notifier.sync(TODAY);
    expect(nudgeCalls(fake)).toHaveLength(31);
    expect(fake.cancelled).toEqual([]);
    for (const date of window) expect(nudge(fake, date)?.content.data).toEqual({ open: 'read' });
    await notifier.sync(TODAY);
    expect(nudgeCalls(fake)).toHaveLength(31);
    expect(meta.get(db, 'reminder_scheduled_hour')).toBe('20');
  });

  it('31 at most and no duplicates across changes; pending read once per run; decisions stay empty', async () => {
    let reads = 0;
    const { db, reminder, fake, state, notifier } = cardsSetup(start, {
      onGetAll: async () => {
        reads++;
      },
    });
    reminder.setHour(20);
    await notifier.sync(TODAY);
    // One read for the short wait, one for the daily run: not one per day.
    expect(reads).toBe(2);
    for (const step of [
      () => (state.rows = [review(1, window[3])]),
      () => seal(db, TODAY),
      () => reminder.setHour(19),
      () => (state.rows = []),
    ]) {
      step();
      reads = 0;
      await notifier.sync(TODAY);
      expect(reads).toBe(2);
      const nudges = [...fake.scheduled.keys()].filter((k) => k.startsWith('nudge-'));
      expect(nudges.length).toBeLessThanOrEqual(31);
      expect(new Set(nudges).size).toBe(nudges.length);
    }
    reads = 0;
    seal(db, '2026-07-15');
    await notifier.cancelToday('2026-07-15');
    expect(reads).toBe(1);
    expect(db.all('SELECT * FROM decisions')).toHaveLength(0);
  });
});

describe('memory-reminders D27: the short wait always fires; a daily reminder minutes later leaves the cards out', () => {
  const TODAY = '2026-07-14';
  const daily = (fake: ReturnType<typeof fakeNotifications>, date: string) => fake.scheduled.get(identifierFor(date))?.content.body;

  it('cardsJustAnnounced (pure)', () => {
    const at = localMs(2026, 7, 14, 20);
    expect(cardsJustAnnounced(at, at)).toBe(true);
    expect(cardsJustAnnounced(at - DAILY_COVERS_MS, at)).toBe(true);
    expect(cardsJustAnnounced(at - DAILY_COVERS_MS - 1, at)).toBe(false);
    expect(cardsJustAnnounced(at + 1, at)).toBe(false);
    expect(cardsJustAnnounced(null, at)).toBe(false);
  });

  it('cards ready five minutes before the hour: the short wait fires (the in-app banner) and the daily one leaves cards out', async () => {
    const { db, reminder, fake, state, notifier } = cardsSetup(localMs(2026, 7, 14, 19, 50));
    reminder.setHour(20);
    state.rows = [cardRow(1, { due_ms: localMs(2026, 7, 14, 19, 55) })];
    await notifier.sync(TODAY);
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    expect(fake.scheduled.get(CARDS_ID)?.trigger?.value).toBe(localMs(2026, 7, 14, 19, 55));
    expect(daily(fake, TODAY)).toBe(NUDGE_BODY.unread);
    // Later days still count the card.
    expect(daily(fake, '2026-07-15')).toBe(NUDGE_BODY.unreadCards);
    // Read: nothing at the hour, rather than a second "Your memory cards are ready."
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES (?, 1, 'full_chapter')`, [TODAY]);
    await notifier.cancelToday(TODAY);
    expect(daily(fake, TODAY)).toBeUndefined();
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    // Fifteen minutes before is not "just announced".
    const far = cardsSetup(localMs(2026, 7, 14, 19, 40));
    far.reminder.setHour(20);
    far.state.rows = [cardRow(1, { due_ms: localMs(2026, 7, 14, 19, 45) })];
    await far.notifier.sync(TODAY);
    expect(cardsPending(far.fake)).toEqual([CARDS_ID]);
    expect(daily(far.fake, TODAY)).toBe(NUDGE_BODY.unreadCards);
  });

  it('hour 4: a card at 3:55 AM is matched to that morning\'s 4 AM reminder, a new logical day', async () => {
    // 3:40 AM on the 15th is still logical 2026-07-14; its own 4 AM reminder has passed.
    const { reminder, fake, state, notifier } = cardsSetup(localMs(2026, 7, 15, 3, 40));
    reminder.setHour(4);
    state.rows = [cardRow(1, { due_ms: localMs(2026, 7, 15, 3, 55) })];
    await notifier.sync(TODAY);
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    expect(fake.scheduled.get(identifierFor('2026-07-15'))?.trigger?.value).toBe(localMs(2026, 7, 15, 4));
    expect(daily(fake, '2026-07-15')).toBe(NUDGE_BODY.unread);
    expect(daily(fake, '2026-07-16')).toBe(NUDGE_BODY.unreadCards);
  });

  it('a review that cancels the short wait gives the daily reminder its cards wording back', async () => {
    const { reminder, fake, state, notifier } = cardsSetup(localMs(2026, 7, 14, 19, 50));
    reminder.setHour(20);
    const due = cardRow(2, { state: 2, due_day: TODAY }); // a review card due today
    state.rows = [cardRow(1, { due_ms: localMs(2026, 7, 14, 19, 55) }), due];
    await notifier.sync(TODAY);
    expect(cardsPending(fake)).toEqual([CARDS_ID]);
    expect(daily(fake, TODAY)).toBe(NUDGE_BODY.unread);
    // Card 1 rated Good: it graduates, due in days. Nothing waits now.
    state.rows = [cardRow(1, { state: 2, due_day: '2026-07-20' }), due];
    await notifier.sync(TODAY);
    expect(cardsPending(fake)).toEqual([]);
    expect(daily(fake, TODAY)).toBe(NUDGE_BODY.unreadCards);
  });

  it('the short wait failing to schedule: the daily reminder keeps the cards', async () => {
    const { reminder, fake, state, notifier } = cardsSetup(localMs(2026, 7, 14, 19, 50));
    fake.setNotificationChannelAsync = async () => {
      throw new Error('channel failed');
    };
    reminder.setHour(20);
    state.rows = [cardRow(1, { due_ms: localMs(2026, 7, 14, 19, 55) })];
    await expect(notifier.sync(TODAY)).rejects.toThrow('channel failed');
    expect(cardsPending(fake)).toEqual([]);
    expect(daily(fake, TODAY)).toBe(NUDGE_BODY.unreadCards);
  });
});

// S02 (#125) — Re-register OS alarms once per process start.
describe('deep-bugs S02: re-register OS alarms once per process start', () => {
  const TODAY = '2026-07-14';
  const start = localMs(2026, 7, 14, 10, 0);
  const window = Array.from({ length: 31 }, (_, i) => addDays(TODAY, i));

  function seedMatchingAlarms(
    db: ReturnType<typeof cardsSetup>['db'],
    fake: ReturnType<typeof fakeNotifications>,
    hour: number,
    cardsAt: number | null,
  ) {
    meta.set(db, 'reminder_scheduled_hour', String(hour));
    const body = cardsAt !== null ? NUDGE_BODY.unreadCards : NUDGE_BODY.unread;
    for (const date of window) {
      const id = identifierFor(date);
      fake.scheduled.set(id, {
        identifier: id,
        content: {
          title: REMINDER_COPY.title,
          body,
          subtitle: null,
          categoryIdentifier: null,
          sound: null,
          data: { open: 'read' },
        },
        trigger: { type: 'date', value: triggerFor(date, hour).getTime(), channelId: null },
      });
    }
    if (cardsAt !== null) {
      fake.scheduled.set(CARDS_ID, {
        identifier: CARDS_ID,
        content: {
          title: CARDS_COPY.title,
          body: CARDS_COPY.body,
          subtitle: null,
          categoryIdentifier: null,
          sound: null,
          data: { open: 'memory' },
        },
        trigger: { type: 'date', value: cardsAt, channelId: CARDS_CHANNEL_ID },
      });
    }
  }

  it('cold launch (fresh db) re-registers all 32 matching alarms without cancelling or dismissing cards', async () => {
    const cardsAt = start + 10 * MIN;
    const { db, reminder, fake, state, notifier, make } = cardsSetup(start);
    reminder.setHour(20);
    state.rows = [cardRow(1, { due_ms: cardsAt })];
    seedMatchingAlarms(db, fake, 20, cardsAt);

    await notifier.sync(TODAY);

    expect(fake.scheduleCalls).toHaveLength(32);
    expect(fake.cancelled).toEqual([]);
    expect(fake.dismissed).not.toContain(CARDS_ID);
    expect(fake.scheduled.size).toBe(32);

    // Second sync and second Notifier instance on the same db (translation switch) schedule 0 more.
    await notifier.sync(TODAY);
    await make().sync(TODAY);
    expect(fake.scheduleCalls).toHaveLength(32);
  });

  it('mid-rearm throw leaves existing alarms intact (0 cancels) and retries cleanly on next sync', async () => {
    const cardsAt = start + 10 * MIN;
    let nudgeAttempts = 0;
    let failFifthNudge = true;
    let failCards = true;
    const { db, reminder, fake, state, notifier } = cardsSetup(start);
    reminder.setHour(20);
    state.rows = [cardRow(1, { due_ms: cardsAt })];
    seedMatchingAlarms(db, fake, 20, cardsAt);

    const realSchedule = fake.scheduleNotificationAsync.bind(fake);
    fake.scheduleNotificationAsync = async (request) => {
      if (request.identifier === CARDS_ID && failCards) {
        failCards = false;
        throw new Error('cards rearm failed');
      }
      if (request.identifier?.startsWith('nudge-')) {
        nudgeAttempts++;
        if (failFifthNudge && nudgeAttempts === 5) {
          failFifthNudge = false;
          throw new Error('nudge rearm failed');
        }
      }
      return realSchedule(request);
    };

    // First sync: cards throws (stays unrearmed) and 5th nudge throws (stays unrearmed).
    await expect(notifier.sync(TODAY)).rejects.toThrow('nudge rearm failed');
    expect(fake.cancelled).toEqual([]);
    expect(fake.scheduled.size).toBe(32);

    // Next sync retries both cleanly (1 cards + 31 nudges = 32 calls), still zero cancels.
    const beforeRetry = fake.scheduleCalls.length;
    await notifier.sync(TODAY);
    expect(fake.scheduleCalls.length - beforeRetry).toBe(32);
    expect(fake.cancelled).toEqual([]);
    expect(fake.dismissed).not.toContain(CARDS_ID);

    // Once both succeed, subsequent sync schedules 0.
    const afterRetry = fake.scheduleCalls.length;
    await notifier.sync(TODAY);
    expect(fake.scheduleCalls.length).toBe(afterRetry);
  });

  it.each([
    ['off', (r: ReminderService, _f: ReturnType<typeof fakeNotifications>) => { r.setHour(null); r.setCards(false); }],
    ['paused', (r: ReminderService, _f: ReturnType<typeof fakeNotifications>) => { r.setPaused(true); }],
    ['denied', (_r: ReminderService, f: ReturnType<typeof fakeNotifications>) => { f.setPermission('denied', false); }],
  ] as const)('%s cold launch marks both rearmed, and subsequent re-enable schedules 31 cleanly', async (_label, disable) => {
    // 1) Prove both flags are set to true after an off/paused/denied cold launch.
    const cardsAt = start + 10 * MIN;
    const cold = cardsSetup(start);
    cold.reminder.setHour(20);
    cold.reminder.setCards(true);
    cold.state.rows = [cardRow(1, { due_ms: cardsAt })];
    disable(cold.reminder, cold.fake);
    await cold.notifier.sync(TODAY);
    expect(cold.fake.scheduled.size).toBe(0);

    // If matching alarms already exist when re-enabled in the same process, neither is re-armed again.
    cold.reminder.setHour(20);
    cold.reminder.setCards(true);
    cold.reminder.setPaused(false);
    cold.fake.setPermission('granted', true);
    seedMatchingAlarms(cold.db, cold.fake, 20, cardsAt);
    const beforeMatching = cold.fake.scheduleCalls.length;
    await cold.notifier.sync(TODAY);
    expect(cold.fake.scheduleCalls).toHaveLength(beforeMatching);

    // 2) Clean re-enable with nothing pending schedules all 31 nudges cleanly.
    const clean = cardsSetup(start);
    clean.reminder.setHour(20);
    disable(clean.reminder, clean.fake);
    await clean.notifier.sync(TODAY);
    clean.reminder.setHour(20);
    clean.reminder.setCards(true);
    clean.reminder.setPaused(false);
    clean.fake.setPermission('granted', true);
    await clean.notifier.sync(TODAY);
    expect([...clean.fake.scheduled.keys()].filter((id) => id.startsWith('nudge-'))).toHaveLength(31);
  });

  it('keep cold launch does not reschedule into the past and marks rearmedCards true', async () => {
    const overdueAt = start - MIN;
    const { fake, state, notifier } = cardsSetup(start);
    state.rows = [cardRow(1, { due_ms: overdueAt })];
    fake.scheduled.set(CARDS_ID, {
      identifier: CARDS_ID,
      content: {
        title: CARDS_COPY.title,
        body: CARDS_COPY.body,
        subtitle: null,
        categoryIdentifier: null,
        sound: null,
        data: { open: 'memory' },
      },
      trigger: { type: 'date', value: overdueAt, channelId: CARDS_CHANNEL_ID },
    });

    await notifier.syncCards();
    expect(cardsCalls(fake)).toHaveLength(0);
    expect(fake.cancelled).toEqual([]);
    expect(cardsPending(fake)).toEqual([CARDS_ID]);

    // Subsequent matching future alarm in the same process is not re-armed (flag is already true).
    const futureAt = start + 10 * MIN;
    state.rows = [cardRow(1, { due_ms: futureAt, revision: 2 })];
    fake.scheduled.get(CARDS_ID)!.trigger!.value = futureAt;
    await notifier.syncCards();
    expect(cardsCalls(fake)).toHaveLength(0);
  });

  it('in-flight sync racing with clearAll resets both rearm flags in clearAll finally', async () => {
    const cardsAt = start + 10 * MIN;
    let reached!: () => void;
    const blocked = new Promise<void>((r) => {
      reached = r;
    });
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    let held = false;
    const { db, reminder, fake, state, notifier, make } = cardsSetup(start, {
      onSchedule: async () => {
        if (!held) {
          held = true;
          reached();
          await gate;
        }
      },
    });
    reminder.setHour(20);
    state.rows = [cardRow(1, { due_ms: cardsAt })];

    const syncing = notifier.sync(TODAY);
    await blocked;
    const clearing = notifier.clearAll();
    release();
    await Promise.all([syncing, clearing]);
    expect(fake.scheduled.size).toBe(0);
    expect(meta.get(db, 'reminder_scheduled_hour')).toBe('');

    // Re-seed matching alarms + matching hour key: if clearAll's finally reset both flags,
    // the next sync re-registers all 32 without cancelling or dismissing cards.
    seedMatchingAlarms(db, fake, 20, cardsAt);
    fake.cancelled.length = 0;
    fake.dismissed.length = 0;
    const before = fake.scheduleCalls.length;
    await make().sync(TODAY);
    expect(fake.scheduleCalls.length - before).toBe(32);
    expect(fake.cancelled).toEqual([]);
    expect(fake.dismissed).not.toContain(CARDS_ID);
  });
});

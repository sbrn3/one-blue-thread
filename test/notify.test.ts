import { describe, expect, it, vi } from 'vitest';
import { meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import type { ReviewCardRow } from '../src/log/types';
import { CARDS_ID, cardsOffer, inAppBehavior, planCards, remindersOff, routeFor, showInApp, tapDecision, tapKey, type TapResponse } from '../src/notify/cards';
import type { NotificationsLike } from '../src/notify/notifier';
import { CARDS_CHANNEL, CARDS_CHANNEL_ID, CARDS_COPY, CARDS_QUIET, PERMISSION_ASKED_KEY, identifierFor, Notifier, REMINDER_COPY, triggerFor } from '../src/notify/notifier';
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

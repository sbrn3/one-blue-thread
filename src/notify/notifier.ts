// Type-only import — erased at compile time, so this module never
// actually loads the native expo-notifications package (which isn't
// loadable outside React Native, and so isn't testable under vitest).
// The real module is supplied at construction time (see services/index.ts).
import type * as ExpoNotifications from 'expo-notifications';
import { DISPLAY_NAME } from '../brand';
import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import { addDays, DAY_BOUNDARY_HOUR, logicalToday } from '../log/time';
import type { ReminderService } from '../reminder';
import { planSyncWindow } from './schedule';

export const REMINDER_V2_KEY = 'reminder_v2';
export const REMINDER_SCHEDULED_HOUR_KEY = 'reminder_scheduled_hour';
export const REMINDER_COPY = {
  title: DISPLAY_NAME,
  body: "You haven't read today yet.",
} as const;

// Minimal surface of expo-notifications this module needs — injectable
// so tests can supply a fake instead of touching the real native module.
export interface NotificationsLike {
  getPermissionsAsync(): Promise<{ status: string; canAskAgain: boolean }>;
  requestPermissionsAsync(): Promise<{ status: string }>;
  getAllScheduledNotificationsAsync(): Promise<ExpoNotifications.NotificationRequest[]>;
  scheduleNotificationAsync(request: ExpoNotifications.NotificationRequestInput): Promise<string>;
  cancelScheduledNotificationAsync(identifier: string): Promise<void>;
}

export function identifierFor(date: string): string {
  return `nudge-${date}`;
}

/**
 * Calendar instant for a logical date's reminder hour. Hours 0..3 belong to
 * the preceding logical day (4 AM boundary), so they trigger on `date + 1`.
 */
export function triggerFor(date: string, hour: number): Date {
  const calendarDate = hour < DAY_BOUNDARY_HOUR ? addDays(date, 1) : date;
  const [y, m, d] = calendarDate.split('-').map(Number);
  return new Date(y, m - 1, d, hour, 0, 0);
}

function dateTrigger(date: string, hour: number): ExpoNotifications.DateTriggerInput {
  return {
    // Runtime value of ExpoNotifications.SchedulableTriggerInputTypes.DATE —
    // asserted rather than referenced, since the enum object itself is
    // only available as a type here (see the import note above).
    type: 'date' as ExpoNotifications.SchedulableTriggerInputTypes.DATE,
    date: triggerFor(date, hour),
  };
}

/**
 * Daily reminder scheduler. A reminder is a safety net: scheduled only for
 * unsealed days at the reader's chosen hour, at most once per day. Runs are
 * serialized on a single promise chain and read the current hour and paused
 * flag when they execute so rapid setting changes never leave stale nudges.
 */
export class Notifier {
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private readonly db: SqlDb,
    private readonly notifications: NotificationsLike,
    private readonly reminder: ReminderService,
    private readonly now: () => number = Date.now,
  ) {}

  /** Non-prompting OS permission check for automatic syncs and UI display. */
  async permissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
    const current = await this.notifications.getPermissionsAsync();
    if (current.status === 'granted') return 'granted';
    return current.status === 'denied' ? 'denied' : 'undetermined';
  }

  async permission(): Promise<'granted' | 'denied' | 'undetermined'> {
    const current = await this.notifications.getPermissionsAsync();
    if (current.status === 'granted') return 'granted';
    if (!current.canAskAgain) return current.status === 'denied' ? 'denied' : 'undetermined';
    const requested = await this.notifications.requestPermissionsAsync();
    return requested.status as 'granted' | 'denied' | 'undetermined';
  }

  /**
   * One-time display-name migration for local requests scheduled by an older
   * build. Expo has no update-in-place API for a scheduled request, so each
   * matching request is cancelled and recreated with the same identifier. If
   * recreation fails, the old request is restored before the error is rethrown.
   */
  async refreshDisplayName(): Promise<void> {
    const marker = 'brand_notification_title_v1';
    if (meta.get(this.db, marker) === '1') return;

    const pending = await this.notifications.getAllScheduledNotificationsAsync();
    for (const request of pending) {
      if (!request.identifier.startsWith('nudge-') || request.content.title !== 'Thread') continue;

      const original = {
        identifier: request.identifier,
        // These nudges were created with title/body/data only. Expo's pending
        // request output also contains normalized, output-only fields (often
        // null); do not pass those back into NotificationContentInput.
        content: {
          title: request.content.title,
          body: request.content.body,
          ...(request.content.data ? { data: request.content.data } : {}),
        },
        trigger: request.trigger as ExpoNotifications.NotificationTriggerInput,
      };
      const replacement = {
        ...original,
        content: { ...original.content, title: DISPLAY_NAME },
      };

      await this.notifications.cancelScheduledNotificationAsync(request.identifier);
      try {
        await this.notifications.scheduleNotificationAsync(replacement);
      } catch (error) {
        await this.notifications.scheduleNotificationAsync(original);
        throw error;
      }
    }

    meta.set(this.db, marker, '1');
  }

  /**
   * Maintains today (when unsealed and still ahead) plus the next 30 days.
   * Serialized so overlapping calls execute in order and each reads the
   * latest reminder hour and paused state when it runs.
   */
  sync(today: string = logicalToday(this.now)): Promise<void> {
    const next = this.chain.then(() => this.runSync(today));
    this.chain = next.catch(() => {});
    return next;
  }

  private async runSync(today: string): Promise<void> {
    // 1. Display-name migration for older builds.
    await this.refreshDisplayName();

    // 2. Read current hour and paused state now.
    const hour = this.reminder.hour();
    const paused = this.reminder.paused();

    // 3. One-time sweep clearing legacy schedules so reminder_scheduled_hour
    //    matches what is actually pending in the OS.
    if (meta.get(this.db, REMINDER_V2_KEY) !== '1') {
      await this.cancelAllNudges();
      meta.set(this.db, REMINDER_SCHEDULED_HOUR_KEY, '');
      meta.set(this.db, REMINDER_V2_KEY, '1');
    }

    // 4. Off, paused, or no permission: cancel everything and stop.
    if (hour === null || paused || (await this.permissionStatus()) !== 'granted') {
      await this.cancelAllNudges();
      meta.set(this.db, REMINDER_SCHEDULED_HOUR_KEY, '');
      return;
    }

    // 5. Hour changed: cancel all old-hour reminders before rescheduling.
    if (meta.get(this.db, REMINDER_SCHEDULED_HOUR_KEY) !== String(hour)) {
      await this.cancelAllNudges();
      meta.set(this.db, REMINDER_SCHEDULED_HOUR_KEY, String(hour));
    }

    // 6. Plan today (if unsealed and ahead) plus the next 30 days.
    const sealedDays = new Set(
      this.db
        .all<{ local_date: string }>('SELECT local_date FROM days WHERE sealed = 1')
        .map((r) => r.local_date),
    );
    const pending = await this.notifications.getAllScheduledNotificationsAsync();
    const alreadyScheduled = new Set(
      pending
        .filter((r) => r.identifier.startsWith('nudge-'))
        .map((r) => r.identifier.slice('nudge-'.length)),
    );

    const days: string[] = [];
    if (!sealedDays.has(today) && triggerFor(today, hour).getTime() > this.now()) {
      days.push(today);
    }
    for (let i = 1; i <= 30; i++) {
      days.push(addDays(today, i));
    }

    const plan = planSyncWindow({ days, alreadyScheduled, sealedDays });

    // 7. Schedule each planned day with REMINDER_COPY.
    for (const { date } of plan) {
      await this.scheduleNudgeOnce(date, {
        identifier: identifierFor(date),
        content: { title: REMINDER_COPY.title, body: REMINDER_COPY.body },
        trigger: dateTrigger(date, hour),
      });
    }
  }

  private async cancelAllNudges(): Promise<void> {
    const pending = await this.notifications.getAllScheduledNotificationsAsync();
    for (const request of pending) {
      if (request.identifier.startsWith('nudge-')) {
        await this.notifications.cancelScheduledNotificationAsync(request.identifier);
      }
    }
  }

  /**
   * At most once per day: checks live OS pending identifiers before calling
   * scheduleNotificationAsync.
   */
  private async scheduleNudgeOnce(
    date: string,
    request: ExpoNotifications.NotificationRequestInput,
  ): Promise<boolean> {
    const id = identifierFor(date);
    const pending = await this.notifications.getAllScheduledNotificationsAsync();
    if (pending.some((r) => r.identifier === id)) return false;
    await this.notifications.scheduleNotificationAsync(request);
    return true;
  }

  /**
   * On seal: cancel only today's notification.
   */
  async cancelToday(today: string = logicalToday(this.now)): Promise<void> {
    await this.notifications.cancelScheduledNotificationAsync(identifierFor(today));
  }
}

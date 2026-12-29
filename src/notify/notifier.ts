// Type-only import — erased at compile time, so this module never
// actually loads the native expo-notifications package (which isn't
// loadable outside React Native, and so isn't testable under vitest).
// The real module is supplied at construction time (see services/index.ts).
import type * as ExpoNotifications from 'expo-notifications';
import { DISPLAY_NAME } from '../brand';
import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import { addDays, DAY_BOUNDARY_HOUR, logicalToday } from '../log/time';
import type { ReviewCardRow } from '../log/types';
import { eligibility } from '../memory/queue';
import type { ReminderService } from '../reminder';
import { CARDS_ID, cardsOffer, planCards, remindersOff, cardsJustAnnounced, routeFor, type CardsOfferKind } from './cards';
import { NUDGE_BODY, planSyncWindow, type PendingNudge, type SyncDay } from './schedule';

export const REMINDER_V2_KEY = 'reminder_v2';
export const REMINDER_SCHEDULED_HOUR_KEY = 'reminder_scheduled_hour';
/** memory-reminders D25: '1' once permission() has shown the phone's dialog. */
export const PERMISSION_ASKED_KEY = 'notification_permission_asked';
export const REMINDER_COPY = {
  title: DISPLAY_NAME,
  // memory-reminders S04: story 7's other words sit beside it in schedule.ts (nudgeCopy).
  body: NUDGE_BODY.unread,
} as const;
/** memory-reminders S01: the short-wait notification. No passage, reference or count. */
export const CARDS_COPY = {
  title: DISPLAY_NAME,
  body: 'Your memory cards are ready.',
} as const;

/**
 * memory-reminders D16 (owner, 2026-12-27): the short wait's own Android
 * channel, silent everywhere, still a heads-up. A channel's sound and
 * vibration can't change once created, so a different setting needs a new id.
 * The daily reminder keeps expo's fallback channel, unchanged.
 */
export const CARDS_CHANNEL_ID = 'cards-waiting-quiet-v1';
/** D26: the short wait's content fields for Android before O, where the channel doesn't apply. */
export const CARDS_QUIET: { sound: false; vibrate: number[] } = { sound: false, vibrate: [0, 0] };
export const CARDS_CHANNEL = {
  name: 'Memory cards',
  // Runtime value of ExpoNotifications.AndroidImportance.HIGH (a type-only import here).
  importance: 6 as ExpoNotifications.AndroidImportance.HIGH,
  // null means no sound (expo's AndroidXNotificationsChannelManager.createSoundUriFromArguments).
  sound: null,
  enableVibrate: false,
} as const;

// Minimal surface of expo-notifications this module needs — injectable
// so tests can supply a fake instead of touching the real native module.
export interface NotificationsLike {
  getPermissionsAsync(): Promise<{ status: string; canAskAgain: boolean }>;
  requestPermissionsAsync(): Promise<{ status: string }>;
  getAllScheduledNotificationsAsync(): Promise<ExpoNotifications.NotificationRequest[]>;
  scheduleNotificationAsync(request: ExpoNotifications.NotificationRequestInput): Promise<string>;
  cancelScheduledNotificationAsync(identifier: string): Promise<void>;
  /** Removes a delivered notification from the shade; harmless when none is showing. */
  dismissNotificationAsync(identifier: string): Promise<void>;
  /** Delivered notifications still showing, so clearAll() dismisses only this app's two kinds. */
  getPresentedNotificationsAsync(): Promise<ExpoNotifications.Notification[]>;
  /** Creates (or leaves as is) an Android channel; null off Android. */
  setNotificationChannelAsync(
    channelId: string,
    channel: ExpoNotifications.NotificationChannelInput,
  ): Promise<ExpoNotifications.NotificationChannel | null>;
}

const isNudge = (identifier: string) => identifier.startsWith('nudge-');

/** The pending request's trigger instant: Android reports `value`; inputs carry `date`. */
function pendingTime(request: ExpoNotifications.NotificationRequest | undefined): number | null {
  const t = request?.trigger as { value?: unknown; date?: unknown } | null | undefined;
  if (!t) return null;
  if (typeof t.value === 'number') return t.value;
  if (t.date instanceof Date) return t.date.getTime();
  if (typeof t.date === 'number') return t.date;
  return null;
}

/**
 * One serialized chain per database, not per Notifier: createServices builds a
 * new Notifier on every translation switch, and two chains on one database
 * could interleave a schedule with a cancel. Queued, not-yet-started runs are
 * shared so a burst of ratings leaves one trailing run.
 */
interface SharedChain {
  tail: Promise<void>;
  cards: Promise<void> | null;
  syncs: Map<string, Promise<void>>;
  rearmedNudges: boolean;
  rearmedCards: boolean;
}
const chains = new WeakMap<SqlDb, SharedChain>();
function chainFor(db: SqlDb): SharedChain {
  let c = chains.get(db);
  if (!c) {
    c = { tail: Promise.resolve(), cards: null, syncs: new Map(), rearmedNudges: false, rearmedCards: false };
    chains.set(db, c);
  }
  return c;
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
  constructor(
    private readonly db: SqlDb,
    private readonly notifications: NotificationsLike,
    private readonly reminder: ReminderService,
    private readonly now: () => number = Date.now,
    /** Live review cards, or none before Memory is activated (services/index.ts). */
    private readonly cards: () => ReviewCardRow[] = () => [],
  ) {}

  /** D16: the short wait's channel, created once per notifier before its first schedule; retried after a failure. */
  private cardsChannel: Promise<unknown> | null = null;
  private ensureCardsChannel(): Promise<unknown> {
    if (!this.cardsChannel) {
      this.cardsChannel = this.notifications.setNotificationChannelAsync(CARDS_CHANNEL_ID, { ...CARDS_CHANNEL }).catch((e: unknown) => {
        this.cardsChannel = null;
        throw e;
      });
    }
    return this.cardsChannel;
  }

  /** Runs `task` after everything already on this database's chain. */
  private enqueue(task: () => Promise<void>): Promise<void> {
    const shared = chainFor(this.db);
    const next = shared.tail.then(task);
    shared.tail = next.catch(() => {});
    return next;
  }

  /** Non-prompting OS permission check for automatic syncs and UI display. */
  async permissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
    const current = await this.notifications.getPermissionsAsync();
    if (current.status === 'granted') return 'granted';
    return current.status === 'denied' ? 'denied' : 'undetermined';
  }

  /** memory-reminders S03: the Learning break's offer. Never prompts. */
  async permissionOffer(refused = false): Promise<CardsOfferKind> {
    return cardsOffer(await this.notifications.getPermissionsAsync(), refused);
  }

  /** memory-reminders D25: Settings' "Reminders are off…" note. Never prompts. */
  async remindersOff(): Promise<boolean> {
    return remindersOff(await this.notifications.getPermissionsAsync(), meta.get(this.db, PERMISSION_ASKED_KEY) === '1');
  }

  async permission(): Promise<'granted' | 'denied' | 'undetermined'> {
    const current = await this.notifications.getPermissionsAsync();
    if (current.status === 'granted') return 'granted';
    if (!current.canAskAgain) return current.status === 'denied' ? 'denied' : 'undetermined';
    // D25: recorded before the dialog, so a refusal is never mistaken for "never asked".
    meta.set(this.db, PERMISSION_ASKED_KEY, '1');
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
    const shared = chainFor(this.db);
    const queued = shared.syncs.get(today);
    if (queued) return queued;
    const next = this.enqueue(async () => {
      shared.syncs.delete(today); // a call from here on queues a fresh run
      // The short wait first; its failure never holds back the daily reminder.
      let cardsError: unknown = null;
      try {
        await this.runCards();
      } catch (e) {
        cardsError = e;
      }
      await this.runSync(today);
      if (cardsError !== null) throw cardsError;
    });
    shared.syncs.set(today, next);
    return next;
  }

  /**
   * memory-reminders S01: the one `cards-waiting` notification, on the shared
   * chain. Overlapping calls coalesce into one trailing run, which reads the
   * cards, switch, pause and permission when it executes.
   */
  syncCards(): Promise<void> {
    const shared = chainFor(this.db);
    if (shared.cards) return shared.cards;
    const next = this.enqueue(() => {
      shared.cards = null;
      return this.runCards();
    });
    shared.cards = next;
    return next;
  }

  private async runCards(): Promise<void> {
    const shared = chainFor(this.db);
    const all = await this.notifications.getAllScheduledNotificationsAsync();
    const pending = all.find((r) => r.identifier === CARDS_ID);
    const cancel = async () => {
      if (pending) await this.notifications.cancelScheduledNotificationAsync(CARDS_ID);
    };

    // Off, paused or no permission: nothing pending.
    if (!this.reminder.cards() || this.reminder.paused() || (await this.permissionStatus()) !== 'granted') {
      await cancel();
      shared.rearmedCards = true;
      return;
    }

    const now = this.now();
    const plan = planCards(this.cards(), { now });
    const at = pendingTime(pending);
    if (plan.kind === 'at') {
      // A pending alarm whose time matches (or can't be read) is left alone on
      // repeat syncs in the same process, and re-registered once per process
      // start without dismissing a notification that may already be showing.
      const alreadyMatches = Boolean(pending && (at === plan.at || at === null));
      if (shared.rearmedCards && alreadyMatches) return;
      // Without its channel Android would use the fallback one, which sounds: fail instead.
      await this.ensureCardsChannel();
      // A delivered one is about cards the new rating moved: take it down.
      if (!alreadyMatches) await this.notifications.dismissNotificationAsync(CARDS_ID);
      // Same identifier replaces the pending one; never cancel first, which
      // would lose it if scheduling then failed.
      await this.notifications.scheduleNotificationAsync({
        identifier: CARDS_ID,
        // D26: before Android O the channel is ignored. `sound: false` stops the
        // default sound; a zero vibration keeps expo from setSilent(true) (which
        // would stop the heads-up on every version). Both are ignored on O+.
        content: { title: CARDS_COPY.title, body: CARDS_COPY.body, data: { open: 'memory' }, sound: CARDS_QUIET.sound, vibrate: [...CARDS_QUIET.vibrate] },
        trigger: {
          type: 'date' as ExpoNotifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(plan.at),
          channelId: CARDS_CHANNEL_ID,
        },
      });
      shared.rearmedCards = true;
      return;
    }
    if (plan.kind === 'keep') {
      // Only an alarm already due may still be on its way; a future one is wrong.
      // One whose time can't be read is kept (unknown, not known to be wrong).
      if (pending && at !== null && at > now) await cancel();
      shared.rearmedCards = true;
      return;
    }
    await cancel();
    await this.notifications.dismissNotificationAsync(CARDS_ID);
    shared.rearmedCards = true;
  }

  /**
   * memory-reminders S02: Memory is on screen, so a delivered short-wait
   * notification has done its job: take it down. Pending alarms are left to
   * syncCards. On the shared chain, after any run already queued.
   */
  dismissCards(): Promise<void> {
    return this.enqueue(() => this.notifications.dismissNotificationAsync(CARDS_ID));
  }

  /**
   * After a restore: cancel and dismiss both kinds and forget the scheduled
   * hour, so the reload plans from the restored data alone. The hour is
   * forgotten at once, and again when the run settles (a run already on the
   * chain may have written it): if cancelling fails, the first sync after the
   * reload still sees no scheduled hour and sweeps every `nudge-*` (Smart Review #2).
   */
  clearAll(): Promise<void> {
    const shared = chainFor(this.db);
    shared.rearmedNudges = false;
    shared.rearmedCards = false;
    meta.set(this.db, REMINDER_SCHEDULED_HOUR_KEY, '');
    return this.enqueue(async () => {
      try {
        const mine = (id: string) => isNudge(id) || id === CARDS_ID;
        for (const request of await this.notifications.getAllScheduledNotificationsAsync()) {
          if (mine(request.identifier)) await this.notifications.cancelScheduledNotificationAsync(request.identifier);
        }
        for (const shown of await this.notifications.getPresentedNotificationsAsync()) {
          const id = shown.request.identifier;
          if (mine(id)) await this.notifications.dismissNotificationAsync(id);
        }
      } finally {
        shared.rearmedNudges = false;
        shared.rearmedCards = false;
        meta.set(this.db, REMINDER_SCHEDULED_HOUR_KEY, '');
      }
    });
  }

  /** memory-reminders S04: any card ready at `date`'s hour (`at`), counted on that day. */
  private static cardsReadyAt(rows: readonly ReviewCardRow[], date: string, at: number): boolean {
    return rows.some((row) => eligibility(row, { now: at, day: date }) === 'ready');
  }

  private async runSync(today: string): Promise<void> {
    const shared = chainFor(this.db);
    // 1. Display-name migration for older builds (reads pending only until its marker is set).
    await this.refreshDisplayName();

    // 2. Read current hour and paused state now.
    const hour = this.reminder.hour();
    const paused = this.reminder.paused();

    // Pending requests are read once per run; cancels below keep this map current.
    const pending = new Map<string, ExpoNotifications.NotificationRequest>();
    // D27: the short wait as it actually stands (sync() has just planned it): none if it failed to schedule.
    let cardsAt: number | null = null;
    for (const request of await this.notifications.getAllScheduledNotificationsAsync()) {
      if (isNudge(request.identifier)) pending.set(request.identifier.slice('nudge-'.length), request);
      else if (request.identifier === CARDS_ID) cardsAt = pendingTime(request);
    }
    const cancelAllNudges = async () => {
      for (const date of [...pending.keys()]) {
        await this.notifications.cancelScheduledNotificationAsync(identifierFor(date));
        pending.delete(date);
      }
    };

    // 3. One-time sweep clearing legacy schedules so reminder_scheduled_hour
    //    matches what is actually pending in the OS.
    if (meta.get(this.db, REMINDER_V2_KEY) !== '1') {
      await cancelAllNudges();
      meta.set(this.db, REMINDER_SCHEDULED_HOUR_KEY, '');
      meta.set(this.db, REMINDER_V2_KEY, '1');
    }

    // 4. Off, paused, or no permission: cancel everything and stop.
    if (hour === null || paused || (await this.permissionStatus()) !== 'granted') {
      await cancelAllNudges();
      meta.set(this.db, REMINDER_SCHEDULED_HOUR_KEY, '');
      shared.rearmedNudges = true;
      return;
    }

    // 5. Hour changed: cancel all old-hour reminders before rescheduling.
    if (meta.get(this.db, REMINDER_SCHEDULED_HOUR_KEY) !== String(hour)) {
      await cancelAllNudges();
      meta.set(this.db, REMINDER_SCHEDULED_HOUR_KEY, String(hour));
    }

    // 6. Today plus the next 30 days: read or not, and cards ready at each day's hour.
    const sealedDays = new Set(
      this.db
        .all<{ local_date: string }>('SELECT local_date FROM days WHERE sealed = 1')
        .map((r) => r.local_date),
    );
    const rows = this.cards();
    const now = this.now();
    const days: SyncDay[] = [];
    for (let i = 0; i <= 30; i++) {
      const date = addDays(today, i);
      const at = triggerFor(date, hour).getTime();
      // D27: cards the short wait announces minutes before this hour are not repeated.
      const cardsReady = !cardsJustAnnounced(cardsAt, at) && Notifier.cardsReadyAt(rows, date, at);
      days.push({ date, sealed: sealedDays.has(date), cardsReady, at, past: at <= now });
    }
    const said = new Map<string, PendingNudge>();
    for (const [date, request] of pending) {
      said.set(date, { body: request.content.body ?? null, open: routeFor(request.content.data), at: pendingTime(request) });
    }
    const plan = planSyncWindow({ days, pending: said, rearm: !shared.rearmedNudges });

    // 7. Cancel what is now wrong; schedule the rest. Scheduling under a pending
    //    identifier replaces it, so nothing is cancelled first.
    for (const date of plan.cancel) {
      await this.notifications.cancelScheduledNotificationAsync(identifierFor(date));
    }
    for (const { date, copy } of plan.schedule) {
      await this.notifications.scheduleNotificationAsync({
        identifier: identifierFor(date),
        content: { title: REMINDER_COPY.title, body: copy.body, data: { open: copy.open } },
        trigger: dateTrigger(date, hour),
      });
    }
    shared.rearmedNudges = true;
  }

  /**
   * On seal. Today's reminder goes at once, off the chain, so other queued
   * work never delays the silence (Smart Review #4). Then, on the chain, it
   * goes again (a sync running as the seal landed may have just scheduled it)
   * and today is planned afresh: the cards-only reminder if cards will be
   * ready, else nothing. A failure anywhere leaves silence, never a false
   * "You haven't read". Errors are rethrown after both steps have run.
   */
  async cancelToday(today: string = logicalToday(this.now)): Promise<void> {
    const id = identifierFor(today);
    let immediate: unknown = null;
    try {
      await this.notifications.cancelScheduledNotificationAsync(id);
    } catch (e) {
      immediate = e;
    }
    await this.enqueue(async () => {
      let again: unknown = null;
      try {
        await this.notifications.cancelScheduledNotificationAsync(id);
      } catch (e) {
        again = e;
      }
      // Even after a failed cancel: this run replaces or cancels a wrong one.
      await this.runSync(today);
      if (again !== null) throw again;
    });
    if (immediate !== null) throw immediate;
  }
}

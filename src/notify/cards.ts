import type { ReviewCardRow } from '../log/types';
import { cardKind, eligibility, type ReviewClock } from '../memory/queue';
import type { Tab } from '../state/navigation';

// memory-reminders S01 — the one short-wait notification. Pure: the notifier
// reads the cards and the clock, and this decides what should be pending.

/** The single identifier of the short-wait notification. Never a `nudge-*`. */
export const CARDS_ID = 'cards-waiting';

export type CardsPlan =
  /** Cards are on a short wait: one alarm, when the last of them is ready. */
  | { kind: 'at'; at: number }
  /** Nothing waits, but a learning card is ready: an alarm Android is delivering late may still be pending. */
  | { kind: 'keep' }
  /** Nothing to tell. */
  | { kind: 'none' };

export function planCards(rows: readonly ReviewCardRow[], clock: ReviewClock): CardsPlan {
  let latest: number | null = null;
  let learningReady = false;
  for (const row of rows) {
    const e = eligibility(row, clock);
    if (e === 'waiting') {
      // eligibility() returns 'waiting' only for a learning step with a due_ms ahead.
      const due = row.due_ms!;
      if (latest === null || due > latest) latest = due;
    } else if (e === 'ready' && cardKind(row) === 'learning') {
      learningReady = true;
    }
  }
  if (latest !== null) return { kind: 'at', at: latest };
  return learningReady ? { kind: 'keep' } : { kind: 'none' };
}

/**
 * memory-reminders D27: how soon before the daily reminder a short-wait
 * alarm counts as having just told the reader. Ten minutes is the longest short wait.
 */
export const DAILY_COVERS_MS = 10 * 60_000;

/**
 * Whether the short-wait alarm pending at `cardsAt` (null: none, or its time
 * unreadable) fires 0–10 minutes before a daily reminder due at `dailyAt`.
 * The short wait always fires (it is the only kind that shows in the app), so
 * that daily reminder is planned as if no cards were ready: it says "You
 * haven't read today yet." or nothing, and never repeats the cards minutes later.
 * Compared by instant, so the 4 AM boundary needs no day arithmetic.
 */
export function cardsJustAnnounced(cardsAt: number | null, dailyAt: number): boolean {
  return cardsAt !== null && cardsAt <= dailyAt && dailyAt - cardsAt <= DAILY_COVERS_MS;
}

// memory-reminders S02 — where a tap lands, and whether the app shows one.

/**
 * The tab a tapped notification opens, from its `data.open`. Anything else
 * (missing, unknown, or a request pending from an older version) is null:
 * the app opens as it does today.
 */
export function routeFor(data: unknown): Tab | null {
  if (!data || typeof data !== 'object') return null;
  const open = (data as { open?: unknown }).open;
  return open === 'read' || open === 'memory' ? open : null;
}

/**
 * Whether a notification arriving while the app is open shows. Only the short
 * wait, and only while Memory is not on screen; the daily reminder stays
 * silent in the app, as it always has.
 */
export function showInApp(identifier: string, memoryVisible: boolean): boolean {
  return identifier === CARDS_ID && !memoryVisible;
}

/** The in-app handler's answer (expo's NotificationBehavior fields this app sets). */
export interface InAppBehavior {
  shouldShowBanner: boolean;
  shouldShowList: boolean;
  shouldPlaySound: boolean;
  shouldSetBadge: boolean;
}

/**
 * memory-reminders D16 (owner, 2026-12-27): the short wait shows as a heads-up
 * banner and makes no sound, in the app and out of it. Silence comes from its
 * own channel (CARDS_CHANNEL in notifier.ts), so `shouldPlaySound` is true when
 * it shows: false would make expo call setSilent(true), which also stops the
 * heads-up. The daily reminder stays as it was: not shown in the app.
 */
export function inAppBehavior(identifier: string, memoryVisible: boolean): InAppBehavior {
  const show = showInApp(identifier, memoryVisible);
  return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
}

/** The parts of a notification response a tap decision reads. */
export interface TapResponse {
  actionIdentifier: string;
  notification: { date: number; request: { identifier: string; content: { data?: unknown } } };
}

/** One tap, by its notification's identifier and delivery time. */
export function tapKey(response: TapResponse): string {
  return `${response.notification.request.identifier}@${response.notification.date}`;
}

export type TapDecision =
  /** Already handed over, in this JS run or an earlier one in the same process (a reload replays it). */
  | { kind: 'skip' }
  /** Not the tap itself, or routes nowhere: cleared at once. */
  | { kind: 'refuse'; key: string }
  | { kind: 'route'; key: string; tab: Tab };

/**
 * What a notification response does. `handled` is the key last handed over,
 * kept across JS reloads: Android's notification manager keeps a launch's
 * response for the whole process and replays it to every new listener.
 */
export function tapDecision(response: TapResponse, defaultAction: string, handled: string | null): TapDecision {
  const key = tapKey(response);
  if (key === handled) return { kind: 'skip' };
  const tab = response.actionIdentifier === defaultAction ? routeFor(response.notification.request.content.data) : null;
  return tab === null ? { kind: 'refuse', key } : { kind: 'route', key, tab };
}

// memory-reminders S03 — what the Learning break offers.

/** Allowed; can be asked (the button); or refused, so only the phone's settings can change it. */
export type CardsOfferKind = 'granted' | 'ask' | 'denied';

/**
 * The Learning break's offer from a non-prompting permission check. Android
 * 13+ reports `denied` before it has ever asked, so askable decides, not the
 * status. A refusal in this visit (`refused`) keeps the plain words until the
 * phone reports a grant: the button asks once.
 */
export function cardsOffer(permission: { status: string; canAskAgain: boolean }, refused: boolean): CardsOfferKind {
  if (permission.status === 'granted') return 'granted';
  return permission.canAskAgain && !refused ? 'ask' : 'denied';
}

/**
 * memory-reminders D25: whether Settings says "Reminders are off in your
 * phone's settings." Android 13+ reports denied, still askable, both before
 * the first ask and after one refusal, so `asked` (the app has shown the
 * dialog) tells them apart: never asked and askable is not "off".
 */
export function remindersOff(permission: { status: string; canAskAgain: boolean }, asked: boolean): boolean {
  if (permission.status === 'granted') return false;
  return asked || !permission.canAskAgain;
}

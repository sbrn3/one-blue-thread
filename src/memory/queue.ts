import { addDays, logicalDate } from '../log/time';
import type { ReviewCardRow, ReviewSessionRow } from '../log/types';
import { DAILY_RECALL_CAP, MAX_RECALL_CAP } from './leitner';

// The review queue (docs/plans/interface-audit, S07). Pure functions over
// card rows, an injected clock and the saved session: nothing here reads the
// clock, the database or any randomness. The store (S08) persists what these
// return and calls revalidate at every foreground, wake, clock jump and action.
//
// Eligibility:
// - learning and relearning steps are due at their exact instant (due_ms), so
//   a ten-minute retry is never pushed to the next day;
// - reviews (and imported Leitner placeholders) are due by logical day (due_day);
// - an admitted, never-rated card is ready at once;
// - paused cards wait for resume; buried cards for their buried_until day.
// Order: ready learning, then due reviews, then admitted new cards; within
// each, earliest due first and card_id breaks every tie.

/** The injected clock. `day` overrides the logical day (see effectiveDay). */
export interface ReviewClock {
  readonly now: number;
  /** IANA zone; defaults to the device's. */
  readonly timeZone?: string;
  /** The session's logical day, when it differs from logicalDate(now). */
  readonly day?: string;
}

export type QueueKind = 'learning' | 'review' | 'new';
/** ready: show it now. waiting: a step due later. scheduled: a later day. */
export type Eligibility = 'ready' | 'waiting' | 'scheduled' | 'paused' | 'buried';
export type QueueStatus = 'ready' | 'waiting' | 'done' | 'paused' | 'empty';
export type ReviewSide = 'front' | 'back';

export interface QueueCounts {
  /** Ready now, by kind. None of these is ever capped. */
  readonly learning: number;
  readonly review: number;
  readonly new: number;
  /** Learning steps due later. */
  readonly waiting: number;
  readonly paused: number;
  readonly buried: number;
  readonly total: number;
}

export interface QueueView {
  readonly now: number;
  /** The logical day eligibility was judged by. */
  readonly day: string;
  /** Ready card ids in order. */
  readonly ids: number[];
  readonly counts: QueueCounts;
  readonly status: QueueStatus;
  /** The earliest learning step still to come, if any. */
  readonly waitingUntil: number | null;
  /** When eligibility next changes on its own: a step falls due or the day turns. */
  readonly nextWake: number | null;
}

/** New cards admitted on `day`, so undo can restore the count. */
export interface Admissions {
  readonly day: string;
  readonly ids: number[];
}

/** The persisted queue (review_session id = 1), minus the store's undo snapshot. */
export interface QueueSession {
  readonly version: number;
  readonly day: string;
  readonly orderedIds: number[];
  readonly currentId: number | null;
  readonly currentRevision: number | null;
  readonly side: ReviewSide;
  readonly source: string | null;
  readonly admissions: Admissions;
}

export interface Revalidated {
  readonly session: QueueSession;
  readonly view: QueueView;
  /** True when anything persisted differs from the input session. */
  readonly changed: boolean;
  /** True when the logical day moved: the store drops its undo snapshot. */
  readonly rolledOver: boolean;
}

const ISO_DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const STATE_LEARNING = 1;
const STATE_REVIEW = 2;
const STATE_RELEARNING = 3;

function deviceDay(clock: ReviewClock): string {
  if (!Number.isFinite(clock.now)) throw new Error('queue: now must be finite epoch ms');
  return clock.timeZone ? logicalDate(clock.now, clock.timeZone) : logicalDate(clock.now);
}

/** The logical day the clock stands in: its override, else logicalDate(now). */
export function clockDay(clock: ReviewClock): string {
  return clock.day ?? deviceDay(clock);
}

/**
 * The session's day never steps back by a single logical day: a westward
 * flight or a small clock correction cannot hide a card already due. A larger
 * jump back means the clock was wrong, and the device's day wins.
 */
export function effectiveDay(sessionDay: string | null | undefined, clock: ReviewClock): string {
  const today = deviceDay(clock);
  if (sessionDay && ISO_DAY.test(sessionDay) && sessionDay > today && sessionDay <= addDays(today, 1)) {
    return sessionDay;
  }
  return today;
}

export function cardKind(row: ReviewCardRow): QueueKind {
  if (row.mode === 'legacy') return 'review';
  if (row.card_json === null || row.state === null || row.state === 0) return 'new';
  if (row.state === STATE_LEARNING || row.state === STATE_RELEARNING) return 'learning';
  return 'review';
}

export function eligibility(row: ReviewCardRow, clock: ReviewClock): Eligibility {
  if (row.paused) return 'paused';
  const day = clockDay(clock);
  if (row.buried_until && row.buried_until > day) return 'buried';
  const kind = cardKind(row);
  if (kind === 'new') return 'ready';
  if (kind === 'learning') {
    // A missing instant is a damaged row: show it rather than hide it.
    return row.due_ms === null || row.due_ms <= clock.now ? 'ready' : 'waiting';
  }
  return row.due_day <= day ? 'ready' : 'scheduled';
}

const RANK: Record<QueueKind, number> = { learning: 0, review: 1, new: 2 };

function compareReady(a: ReviewCardRow, b: ReviewCardRow): number {
  const ka = cardKind(a);
  const kb = cardKind(b);
  if (ka !== kb) return RANK[ka] - RANK[kb];
  if (ka === 'learning') return (a.due_ms ?? 0) - (b.due_ms ?? 0) || a.card_id - b.card_id;
  if (a.due_day !== b.due_day) return a.due_day < b.due_day ? -1 : 1;
  if (ka === 'review') return (a.due_ms ?? 0) - (b.due_ms ?? 0) || a.card_id - b.card_id;
  return a.card_id - b.card_id;
}

/** One row per card id; a repeated row keeps its newest revision. */
function unique(cards: readonly ReviewCardRow[]): ReviewCardRow[] {
  const byId = new Map<number, ReviewCardRow>();
  for (const c of cards) {
    const seen = byId.get(c.card_id);
    if (!seen || c.revision > seen.revision) byId.set(c.card_id, c);
  }
  return [...byId.values()];
}

/**
 * The first instant whose logical date is after `day`, found by bisecting
 * logicalDate itself so the 4 AM rule lives only in src/log/time.ts.
 */
export function nextDayStart(day: string, clock: ReviewClock): number | null {
  const zone = clock.timeZone;
  const dateAt = (t: number) => (zone ? logicalDate(t, zone) : logicalDate(t));
  let lo = clock.now;
  if (dateAt(lo) > day) return lo;
  let hi = lo + 3 * 86_400_000;
  if (dateAt(hi) <= day) return null;
  while (hi - lo > 1) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (dateAt(mid) > day) hi = mid;
    else lo = mid;
  }
  return hi;
}

function judge(cards: readonly ReviewCardRow[], clock: ReviewClock) {
  const rows = unique(cards);
  const ready: ReviewCardRow[] = [];
  let waitingUntil: number | null = null;
  let waiting = 0;
  let paused = 0;
  let buried = 0;
  let dayGated = false;
  for (const row of rows) {
    const e = eligibility(row, clock);
    if (e === 'ready') ready.push(row);
    else if (e === 'waiting') {
      waiting++;
      if (waitingUntil === null || row.due_ms! < waitingUntil) waitingUntil = row.due_ms!;
    } else if (e === 'paused') paused++;
    else {
      if (e === 'buried') buried++;
      dayGated = true;
    }
  }
  ready.sort(compareReady);
  const dayTurn = dayGated ? nextDayStart(clockDay(clock), clock) : null;
  const wake =
    waitingUntil === null ? dayTurn : dayTurn === null ? waitingUntil : Math.min(waitingUntil, dayTurn);
  return { rows, ready, waitingUntil, waiting, paused, buried, nextWake: wake };
}

function view(j: ReturnType<typeof judge>, ordered: ReviewCardRow[], clock: ReviewClock): QueueView {
  const count = (k: QueueKind) => ordered.filter((r) => cardKind(r) === k).length;
  const status: QueueStatus =
    ordered.length > 0
      ? 'ready'
      : j.waitingUntil !== null
        ? 'waiting'
        : j.rows.length === 0
          ? 'empty'
          : j.paused === j.rows.length
            ? 'paused'
            : 'done';
  return {
    now: clock.now,
    day: clockDay(clock),
    ids: ordered.map((r) => r.card_id),
    counts: {
      learning: count('learning'),
      review: count('review'),
      new: count('new'),
      waiting: j.waiting,
      paused: j.paused,
      buried: j.buried,
      total: j.rows.length,
    },
    status,
    waitingUntil: j.waitingUntil,
    nextWake: j.nextWake,
  };
}

/** The queue as it stands at `clock`, with no session. */
export function deriveQueue(cards: readonly ReviewCardRow[], clock: ReviewClock): QueueView {
  const j = judge(cards, clock);
  return view(j, j.ready, clock);
}

/** When the queue next changes on its own, for the store's wake timer. */
export function nextWake(cards: readonly ReviewCardRow[], clock: ReviewClock): number | null {
  return judge(cards, clock).nextWake;
}

const sameIds = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Re-derives the session against fresh rows. The current card keeps its
 * place and side while it is still ready; an edited card (new revision)
 * stays but turns face down; anything no longer ready leaves.
 */
export function revalidate(
  session: QueueSession | null,
  cards: readonly ReviewCardRow[],
  clock: ReviewClock,
  source?: string | null,
): Revalidated {
  const day = clock.day ?? effectiveDay(session?.day, clock);
  const at: ReviewClock = { ...clock, day };
  const j = judge(cards, at);
  let ordered = j.ready;
  let side: ReviewSide = 'front';
  const kept = session?.currentId != null ? ordered.find((r) => r.card_id === session.currentId) : undefined;
  if (kept && session) {
    ordered = [kept, ...ordered.filter((r) => r !== kept)];
    side = kept.revision === session.currentRevision ? session.side : 'front';
  }
  const current = ordered[0] ?? null;
  if (!kept) side = 'front';
  const admissions: Admissions =
    session && session.admissions.day === day ? session.admissions : { day, ids: [] };
  const next: QueueSession = {
    version: session?.version ?? 0,
    day,
    orderedIds: ordered.map((r) => r.card_id),
    currentId: current?.card_id ?? null,
    currentRevision: current?.revision ?? null,
    side,
    source: source !== undefined ? source : (session?.source ?? null),
    admissions,
  };
  const changed =
    !session ||
    session.day !== next.day ||
    !sameIds(session.orderedIds, next.orderedIds) ||
    session.currentId !== next.currentId ||
    session.currentRevision !== next.currentRevision ||
    session.side !== next.side ||
    session.source !== next.source ||
    session.admissions !== next.admissions;
  return { session: next, view: view(j, ordered, at), changed, rolledOver: !!session && session.day !== day };
}

/** Records a new card admitted today (once). */
export function withAdmission(session: QueueSession, cardId: number): QueueSession {
  if (session.admissions.ids.includes(cardId)) return session;
  return { ...session, admissions: { day: session.day, ids: [...session.admissions.ids, cardId] } };
}

/** The stored recall_cap as a batch size: 1–10, default 2. */
export function recallBatchSize(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n <= 0) return DAILY_RECALL_CAP;
  return Math.min(MAX_RECALL_CAP, Math.max(1, Math.round(n)));
}

export interface AdmissionPlan {
  /** Start these now. */
  readonly batch: number[];
  /** Over the suggestion: the reader chooses Start all or keeps these in Later. */
  readonly remainder: number[];
  readonly overSuggestion: boolean;
}

/**
 * Splits picked candidates at the suggested batch size. Nothing is admitted
 * here and nothing is capped: due and relearning cards never pass through it.
 */
export function planAdmission(picked: readonly number[], cap: number): AdmissionPlan {
  const ids = [...new Set(picked)];
  const size = recallBatchSize(cap);
  const batch = ids.slice(0, size);
  const remainder = ids.slice(size);
  return { batch, remainder, overSuggestion: remainder.length > 0 };
}

function idList(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || !raw.every((x) => Number.isInteger(x))) return null;
  return raw as number[];
}

/** Reads the saved session; null when absent or damaged (the queue is then re-derived). */
export function parseSession(row: ReviewSessionRow | null | undefined): QueueSession | null {
  if (!row) return null;
  try {
    const orderedIds = idList(JSON.parse(row.ordered_ids));
    const adm = row.admissions_json ? (JSON.parse(row.admissions_json) as Admissions) : null;
    const side = row.side ?? 'front';
    if (!orderedIds || !ISO_DAY.test(row.day) || !Number.isInteger(row.version)) return null;
    if (side !== 'front' && side !== 'back') return null;
    const admissions: Admissions =
      adm && typeof adm.day === 'string' && ISO_DAY.test(adm.day) && idList(adm.ids)
        ? { day: adm.day, ids: adm.ids }
        : { day: row.day, ids: [] };
    return {
      version: row.version,
      day: row.day,
      orderedIds,
      currentId: row.current_id,
      currentRevision: row.current_revision,
      side,
      source: row.source,
      admissions,
    };
  } catch {
    return null;
  }
}

/** The row the store writes; it owns undo_json and the version bump. */
export function toSessionRow(
  session: QueueSession,
  extra: { undoJson: string | null; updatedAt: number },
): ReviewSessionRow {
  return {
    id: 1,
    version: session.version,
    day: session.day,
    ordered_ids: JSON.stringify(session.orderedIds),
    current_id: session.currentId,
    current_revision: session.currentRevision,
    side: session.side,
    source: session.source,
    undo_json: extra.undoJson,
    admissions_json: JSON.stringify(session.admissions),
    updated_at: extra.updatedAt,
  };
}

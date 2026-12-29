import { logErrorQuietly } from '../errors';
import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import type { Log } from '../log/log';
import type { EventType, Passage, ReviewAction, ReviewCardRow, ReviewHistoryRow, ReviewSessionRow } from '../log/types';
import {
  cardKind,
  effectiveDay,
  eligibility,
  parseSession,
  revalidate,
  toSessionRow,
  withAdmission,
  type QueueCounts,
  type QueueKind,
  type QueueSession,
  type QueueStatus,
  type ReviewClock,
  type ReviewSide,
} from './queue';
import {
  applyRating,
  bury as buryRow,
  cardActions,
  modelCard,
  presentation,
  previewChoices,
  resume as resumeRow,
  suspend,
  unbury as unburyRow,
  type PolicyOptions,
  type Presentation,
  type ReviewChoices,
} from './reviewPolicy';
import { REVIEW_RATINGS, SCHEDULER_CONFIG_VERSION, type ReviewRating, type Scheduler } from './scheduler';

// The review store (docs/plans/interface-audit, S08). The one writer of
// review cards, review history and the review session. Every action reads,
// checks and writes inside a single SqlDb.tx, so the card, its event, the
// linked history row and the next session commit together or not at all.
//
// - The scheduler loads lazily, so rate() awaits it before the transaction
//   opens; inside, the session version, card revision, eligibility and logical
//   day are compared again, so a stale or repeated tap writes nothing.
// - Only Log.write stamps events; the event id is read with
//   last_insert_rowid() on this connection straight after it.
// - Undo appends a compensating event and a linked history row. Earlier rows
//   are never changed. One level: the last rating, pause or bury.
// - The session keeps ids, side, version, source and the undo snapshot. It
//   never holds verse text.
// - Listeners hear once per committed change, after the commit.
//
// This module reaches nothing in the lab, the reading habit or notifications.

/** Names the card a reader is looking at, as the snapshot gave it. */
export interface ReviewToken {
  readonly version: number;
  readonly cardId: number;
  readonly revision: number;
}

/** A card action from outside the queue (Browse) may omit the session version. */
export interface CardTarget {
  readonly cardId: number;
  readonly revision: number;
  readonly version?: number;
}

export type UndoKind = 'rated' | 'paused' | 'buried' | 'unburied';

export interface ReviewCurrent {
  readonly cardId: number;
  readonly revision: number;
  readonly passageId: number;
  readonly book: string;
  readonly chapter: number;
  readonly verseStart: number;
  readonly verseEnd: number;
  readonly kind: QueueKind;
  readonly presentation: Presentation;
}

/** Everything a review surface draws. No verse text: the reference is loaded by the caller. */
export interface ReviewSnapshot {
  readonly now: number;
  /** 0 until a session has been saved. */
  readonly version: number;
  readonly day: string;
  readonly status: QueueStatus;
  readonly counts: QueueCounts;
  /** Ready card ids in order, the current card first. */
  readonly ids: number[];
  readonly current: ReviewCurrent | null;
  readonly token: ReviewToken | null;
  readonly side: ReviewSide;
  readonly source: string | null;
  readonly undo: { readonly kind: UndoKind; readonly cardId: number } | null;
  /** New cards admitted on `day`. */
  readonly admitted: number;
  readonly waitingUntil: number | null;
  readonly nextWake: number | null;
}

export type ReviewRefusal =
  /** The token no longer names the session's current card (an older tap, or another change). */
  | 'stale'
  /** A rating is already being saved. */
  | 'busy'
  /** The logical day turned: refresh() first. */
  | 'expired'
  /** The answer could not be shown in full. */
  | 'unavailable'
  /** The card is not ready, or the action is not available for it. */
  | 'not-ready'
  | 'not-revealed'
  /** The intervals shown are no longer what the buttons do: `choices` holds fresh ones. */
  | 'changed'
  /** Nothing to undo. */
  | 'nothing'
  /** The clock stands before the card's last review. */
  | 'clock'
  /** A write failed or a stored model is damaged; nothing was written. */
  | 'error';

/**
 * What an early rating hands back to the early-review screen: its own undo.
 * The queue's undo slot is never touched by an early review.
 */
export interface EarlyReceipt {
  readonly cardId: number;
  readonly eventId: number;
  readonly afterRevision: number;
  readonly before: ReviewCardRow;
  readonly day: string;
}

export type ReviewOutcome =
  | { readonly ok: true; readonly snapshot: ReviewSnapshot; readonly early?: EarlyReceipt }
  | { readonly ok: false; readonly reason: ReviewRefusal; readonly message?: string; readonly choices?: ReviewChoices };

export type PreviewOutcome =
  | { readonly ok: true; readonly choices: ReviewChoices }
  | { readonly ok: false; readonly reason: ReviewRefusal; readonly message?: string };

export interface ReviewStoreDeps {
  readonly db: SqlDb;
  readonly log: Log;
  readonly scheduler: () => Promise<Scheduler>;
  readonly clock: () => ReviewClock;
}

/** interface-audit S09: an action on a card reviewed early carries the reader's explicit intent. */
export interface EarlyIntent {
  readonly early?: boolean;
}

export interface RateOptions extends PolicyOptions {
  /** The choices the buttons displayed; a mismatch refreshes them instead of committing. */
  readonly shown?: ReviewChoices;
}

interface UndoSnapshot {
  readonly kind: UndoKind;
  /** The event the action wrote, which the undo links to. */
  readonly eventId: number;
  readonly cardId: number;
  /** The card's revision right after the action; anything later invalidates the undo. */
  readonly afterRevision: number;
  readonly before: ReviewCardRow;
  /** The queue as it was before the action. */
  readonly session: QueueSession;
}

/** Where the last real presentation is remembered, so a re-render never logs twice. */
export const PRESENTED_KEY = 'review_presented';

// ---------------------------------------------------------------------------
// Transaction-internal helpers. None opens a transaction: the caller owns it.

const CARD_COLUMNS = [
  'card_id',
  'passage_id',
  'revision',
  'mode',
  'state',
  'model_version',
  'card_json',
  'due_ms',
  'due_day',
  'paused',
  'buried_until',
  'introduced_day',
  'cohort',
  'rung',
  'legacy_json',
  'created_at',
  'updated_at',
] as const satisfies readonly (keyof ReviewCardRow)[];

export function readCard(db: SqlDb, cardId: number): ReviewCardRow | undefined {
  return db.get<ReviewCardRow>('SELECT * FROM review_cards WHERE card_id = ?', [cardId]);
}

export function cardForPassage(db: SqlDb, passageId: number): ReviewCardRow | undefined {
  return db.get<ReviewCardRow>('SELECT * FROM review_cards WHERE passage_id = ?', [passageId]);
}

/** Cards whose learned passage still exists; an orphan is never shown. */
export function liveCards(db: SqlDb): ReviewCardRow[] {
  return db.all<ReviewCardRow>(
    `SELECT c.* FROM review_cards c JOIN passages p ON p.id = c.passage_id
      WHERE p.promoted_at IS NOT NULL ORDER BY c.card_id`,
  );
}

export function insertCard(db: SqlDb, row: ReviewCardRow): void {
  db.run(
    `INSERT INTO review_cards (${CARD_COLUMNS.join(', ')}) VALUES (${CARD_COLUMNS.map(() => '?').join(', ')})`,
    CARD_COLUMNS.map((c) => row[c]),
  );
}

export function updateCard(db: SqlDb, row: ReviewCardRow): void {
  const cols = CARD_COLUMNS.filter((c) => c !== 'card_id');
  db.run(`UPDATE review_cards SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE card_id = ?`, [
    ...cols.map((c) => row[c]),
    row.card_id,
  ]);
}

export function deleteCard(db: SqlDb, cardId: number): void {
  db.run('DELETE FROM review_cards WHERE card_id = ?', [cardId]);
}

/** Log.write, then this connection's last_insert_rowid(): the id of the event just stamped. */
export function writeEvent(db: SqlDb, log: Log, type: EventType, ref: { book: string; chapter: number } | null): number {
  log.write(ref ? { type, book: ref.book, chapter: ref.chapter } : { type });
  const id = db.get<{ id: number }>('SELECT last_insert_rowid() AS id')?.id;
  if (typeof id !== 'number' || !(id > 0)) throw new Error('review: the event id was not returned');
  return id;
}

export function appendHistory(
  db: SqlDb,
  h: {
    eventId: number | null;
    cardId: number;
    action: ReviewAction;
    linkedEventId?: number | null;
    rating?: ReviewRating | null;
    clockMs: number;
    day: string;
    revlogJson?: string | null;
    before?: ReviewCardRow | null;
    after?: ReviewCardRow | null;
    configVersion?: string | null;
  },
): void {
  db.run(
    `INSERT INTO review_history (event_id, card_id, action, linked_event_id, rating, clock_ms, day,
       revlog_json, before_json, after_json, config_version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      h.eventId,
      h.cardId,
      h.action,
      h.linkedEventId ?? null,
      h.rating ?? null,
      h.clockMs,
      h.day,
      h.revlogJson ?? null,
      h.before ? JSON.stringify(h.before) : null,
      h.after ? JSON.stringify(h.after) : null,
      h.configVersion ?? null,
    ],
  );
}

interface StoredSession {
  readonly row: ReviewSessionRow | undefined;
  readonly session: QueueSession | null;
  readonly undo: UndoSnapshot | null;
}

function parseUndo(raw: string | null | undefined): UndoSnapshot | null {
  if (!raw) return null;
  try {
    const u = JSON.parse(raw) as UndoSnapshot;
    const kinds: readonly string[] = ['rated', 'paused', 'buried', 'unburied'];
    if (!u || !kinds.includes(u.kind) || !Number.isInteger(u.eventId) || !Number.isInteger(u.cardId)) return null;
    if (!Number.isInteger(u.afterRevision) || !u.before || u.before.card_id !== u.cardId || !u.session) return null;
    if (!Array.isArray(u.session.orderedIds) || !u.session.admissions) return null;
    return u;
  } catch {
    return null;
  }
}

export function readSession(db: SqlDb): StoredSession {
  const row = db.get<ReviewSessionRow>('SELECT * FROM review_session WHERE id = 1');
  return { row, session: parseSession(row), undo: parseUndo(row?.undo_json) };
}

/** Writes the session with its version one above the stored row's. */
function writeSession(
  db: SqlDb,
  stored: StoredSession,
  session: QueueSession,
  undo: UndoSnapshot | null,
  now: number,
): QueueSession {
  const next: QueueSession = { ...session, version: (stored.row?.version ?? 0) + 1 };
  const r = toSessionRow(next, { undoJson: undo ? JSON.stringify(undo) : null, updatedAt: now });
  db.run(
    `INSERT INTO review_session (id, version, day, ordered_ids, current_id, current_revision, side, source,
       undo_json, admissions_json, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET version = excluded.version, day = excluded.day,
       ordered_ids = excluded.ordered_ids, current_id = excluded.current_id,
       current_revision = excluded.current_revision, side = excluded.side, source = excluded.source,
       undo_json = excluded.undo_json, admissions_json = excluded.admissions_json, updated_at = excluded.updated_at`,
    [r.version, r.day, r.ordered_ids, r.current_id, r.current_revision, r.side, r.source, r.undo_json, r.admissions_json, r.updated_at],
  );
  return next;
}

/**
 * For the memory library, inside its own transaction: re-derive a saved
 * session against the cards as they now stand. An edit turns the current
 * card face down (its revision moved); `dropUndoFor` drops an undo that
 * names that card. Does nothing before the first session is saved.
 */
export function syncReviewSession(db: SqlDb, clock: ReviewClock, opts: { dropUndoFor?: number } = {}): void {
  const stored = readSession(db);
  if (!stored.row) return;
  const r = revalidate(stored.session, liveCards(db), clock);
  const drop = r.rolledOver || (stored.undo !== null && opts.dropUndoFor === stored.undo.cardId);
  if (r.changed || drop) writeSession(db, stored, r.session, drop ? null : stored.undo, clock.now);
}

/**
 * True when rating this card introduces its passage for the first time, the
 * only rating that takes a slot in the day's new-card batch. Not for an
 * imported card, nor for a reset one (a restart of a passage already
 * introduced): its earlier rating still stands. An undone first rating does
 * not stand, so the next rating introduces it again.
 */
export function firstIntroduction(db: SqlDb, row: ReviewCardRow): boolean {
  if (cardKind(row) !== 'new' || row.cohort !== 'new') return false;
  const standing = db.get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM review_history r
      WHERE r.card_id = ? AND r.action = 'rated'
        AND NOT EXISTS (
          SELECT 1 FROM review_history u
           WHERE u.action = 'undone' AND u.card_id = r.card_id AND u.linked_event_id = r.event_id
        )`,
    [row.card_id],
  )?.n;
  return (standing ?? 0) === 0;
}

function passageOf(db: SqlDb, row: ReviewCardRow): Passage | undefined {
  return db.get<Passage>('SELECT * FROM passages WHERE id = ? AND promoted_at IS NOT NULL', [row.passage_id]);
}

function presentedKey(day: string, row: ReviewCardRow): string {
  return `${day}:${row.card_id}:${row.revision}`;
}

class Refused extends Error {
  constructor(readonly reason: ReviewRefusal) {
    super(reason);
  }
}

function labelsChanged(shown: ReviewChoices, now: ReviewChoices): boolean {
  return REVIEW_RATINGS.some(
    (r) =>
      !shown[r] || shown[r].label !== now[r].label || shown[r].state !== now[r].state || shown[r].rung !== now[r].rung,
  );
}

// ---------------------------------------------------------------------------

export class ReviewStore {
  private readonly db: SqlDb;
  private readonly log: Log;
  private readonly loadScheduler: () => Promise<Scheduler>;
  private readonly clock: () => ReviewClock;
  private readonly listeners = new Set<(s: ReviewSnapshot) => void>();
  private rating = false;

  constructor(deps: ReviewStoreDeps) {
    this.db = deps.db;
    this.log = deps.log;
    this.loadScheduler = deps.scheduler;
    this.clock = deps.clock;
  }

  /** Hears every committed change, once, after the commit. Returns the unsubscribe. */
  subscribe(listener: (s: ReviewSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** The queue as it stands now. Never writes: for overviews and counts. */
  peek(): ReviewSnapshot {
    const clock = this.clock();
    const stored = readSession(this.db);
    const cards = liveCards(this.db);
    const r = revalidate(stored.session, cards, clock);
    const undo = r.rolledOver ? null : stored.undo;
    return this.snapshot({ ...r.session, version: stored.row?.version ?? 0 }, r.view, undo, cards, clock);
  }

  /**
   * For a change committed elsewhere (a Memory library edit, add, reset or
   * delete, which syncs the session in its own transaction): tells listeners
   * once, with the queue as it now stands. Writes nothing.
   */
  announce(): ReviewSnapshot {
    const snapshot = this.peek();
    for (const l of [...this.listeners]) l(snapshot);
    return snapshot;
  }

  /**
   * Starts or resumes the session at the injected clock (same-day restart
   * included) and saves it if anything moved. A new `source` turns a shown
   * answer face down.
   */
  open(opts: { source?: string | null } = {}): ReviewOutcome {
    return this.settle(opts.source, 'open');
  }

  /** At foreground, wake or a clock jump: re-derive; a new logical day drops undo. */
  refresh(): ReviewOutcome {
    return this.settle(undefined, 'refresh');
  }

  /** Leaving keeps the card, side and undo, so the same day resumes exactly here. */
  exit(): ReviewOutcome {
    return this.settle(undefined, 'exit');
  }

  /** Logs recall_shown once per real presentation of a card revision; re-renders log nothing. */
  present(token: ReviewToken): ReviewOutcome {
    return this.commit('present', (clock) => {
      const { stored, row, passage, session } = this.check(token, clock);
      const key = presentedKey(session.day, row);
      if (meta.get(this.db, PRESENTED_KEY) !== key) {
        writeEvent(this.db, this.log, 'recall_shown', passage);
        meta.set(this.db, PRESENTED_KEY, key);
      }
      return { stored, session, written: false };
    });
  }

  /**
   * Turns the card over once its answer is loaded. The answer must be the
   * complete range in the session's translation; anything else is refused.
   */
  reveal(token: ReviewToken, answer: { source: string | null; complete: boolean }, intent: EarlyIntent = {}): ReviewOutcome {
    if (intent.early) {
      // An early card is not the session's: turning it over is the screen's
      // own state, so this checks and writes nothing.
      try {
        this.checkEarly(token, this.clock());
        if (!answer.complete) throw new Refused('unavailable');
        return { ok: true, snapshot: this.peek() };
      } catch (e) {
        return this.refusal('reveal', e);
      }
    }
    return this.commit('reveal', (clock) => {
      const { stored, session } = this.check(token, clock);
      if (session.side !== 'front') throw new Refused('stale');
      if ((answer.source ?? null) !== (session.source ?? null)) throw new Refused('stale');
      if (!answer.complete) throw new Refused('unavailable');
      const next = writeSession(this.db, stored, { ...session, side: 'back' }, stored.undo, clock.now);
      return { stored, session: next, written: true };
    });
  }

  /** What each button would do now. Writes nothing. */
  async preview(token: ReviewToken, opts: PolicyOptions = {}): Promise<PreviewOutcome> {
    const clock = this.clock();
    try {
      const scheduler = await this.loadScheduler();
      const { row, day } = opts.early ? this.checkEarly(token, clock) : (() => {
        const c = this.check(token, clock);
        return { row: c.row, day: c.session.day };
      })();
      return { ok: true, choices: previewChoices(scheduler, row, { ...clock, day }, opts) };
    } catch (e) {
      return this.refusal('preview', e);
    }
  }

  /** Commits one of the four ratings for the revealed current card, at the instant of the tap. */
  async rate(token: ReviewToken, rating: ReviewRating, opts: RateOptions = {}): Promise<ReviewOutcome> {
    if (this.rating) return { ok: false, reason: 'busy' };
    this.rating = true;
    const clock = this.clock();
    try {
      let scheduler: Scheduler;
      try {
        scheduler = await this.loadScheduler();
      } catch (e) {
        return this.refusal('rate', e);
      }
      let choices: ReviewChoices | undefined;
      if (opts.early) {
        let receipt: EarlyReceipt | undefined;
        const early = this.commit(
          'rate',
          (c) =>
            this.rateEarly(scheduler, token, rating, opts, c, {
              changed: (fresh) => (choices = fresh),
              receipt: (r) => (receipt = r),
            }),
          clock,
        );
        if (!early.ok && early.reason === 'changed') return { ...early, choices };
        return early.ok && receipt ? { ...early, early: receipt } : early;
      }
      const out = this.commit(
        'rate',
        (c) => {
        const { stored, row, passage, session } = this.check(token, c, { ready: false });
        const at: ReviewClock = { ...c, day: session.day };
        if (row.card_json !== null) {
          const last = modelCard(scheduler, row, c.now).lastReviewAt;
          if (last !== null && c.now < last) throw new Refused('clock');
        }
        if (eligibility(row, at) !== 'ready') throw new Refused('not-ready');
        if (session.side !== 'back') throw new Refused('not-revealed');
        if (opts.shown) {
          const now = previewChoices(scheduler, row, at, opts);
          if (labelsChanged(opts.shown, now)) {
            choices = now;
            throw new Refused('changed');
          }
        }
        const result = applyRating(scheduler, row, rating, at, opts);
        const introduces = firstIntroduction(this.db, row);
        updateCard(this.db, result.row);
        const eventId = writeEvent(this.db, this.log, 'recall_graded', passage);
        appendHistory(this.db, {
          eventId,
          cardId: row.card_id,
          action: 'rated',
          rating,
          clockMs: c.now,
          day: session.day,
          revlogJson: JSON.stringify(result.revlog),
          before: result.before,
          after: result.row,
          configVersion: SCHEDULER_CONFIG_VERSION,
        });
        const r = revalidate({ ...session, currentId: null, currentRevision: null }, liveCards(this.db), at);
        const advanced = introduces ? withAdmission(r.session, row.card_id) : r.session;
        const undo: UndoSnapshot = {
          kind: 'rated',
          eventId,
          cardId: row.card_id,
          afterRevision: result.row.revision,
          before: result.before,
          session,
        };
        return { stored, session: writeSession(this.db, stored, advanced, undo, c.now), written: true };
      }, clock);
      if (!out.ok && out.reason === 'changed') return { ...out, choices };
      return out;
    } finally {
      this.rating = false;
    }
  }

  /** Takes back the last rating, pause or bury: the card, side, queue and admissions as they were. */
  undo(expect: { version?: number } = {}): ReviewOutcome {
    return this.commit('undo', (clock) => {
      const stored = readSession(this.db);
      const undo = stored.undo;
      if (!stored.session || !undo) throw new Refused('nothing');
      if (expect.version !== undefined && expect.version !== stored.session.version) throw new Refused('stale');
      if (effectiveDay(stored.session.day, clock) !== stored.session.day || undo.session.day !== stored.session.day) {
        throw new Refused('expired');
      }
      const row = readCard(this.db, undo.cardId);
      if (!row || row.revision !== undo.afterRevision) throw new Refused('stale');
      const passage = passageOf(this.db, row);
      if (!passage || row.passage_id !== undo.before.passage_id) throw new Refused('stale');
      const at: ReviewClock = { ...clock, day: stored.session.day };

      const restored: ReviewCardRow = { ...undo.before, revision: row.revision + 1, updated_at: clock.now };
      updateCard(this.db, restored);
      const eventId = writeEvent(this.db, this.log, 'recall_undone', passage);
      appendHistory(this.db, {
        eventId,
        cardId: row.card_id,
        action: 'undone',
        linkedEventId: undo.eventId,
        clockMs: clock.now,
        day: stored.session.day,
        before: row,
        after: restored,
      });
      const prior = undo.session;
      const base: QueueSession =
        prior.currentId === restored.card_id ? { ...prior, currentRevision: restored.revision } : prior;
      const r = revalidate(base, liveCards(this.db), at);
      const next = writeSession(this.db, stored, r.session, null, clock.now);
      if (next.currentId === restored.card_id && meta.get(this.db, PRESENTED_KEY) === presentedKey(next.day, row)) {
        // The card was already presented: showing it again after undo is not a new presentation.
        meta.set(this.db, PRESENTED_KEY, presentedKey(next.day, restored));
      }
      return { stored, session: next, written: true };
    });
  }

  /** Holds a card out of the queue until resumed. The schedule is untouched. */
  pause(target: CardTarget): ReviewOutcome {
    return this.cardAction(target, 'paused');
  }

  /** Sets a card aside until the next logical day. The schedule is untouched. */
  bury(target: CardTarget): ReviewOutcome {
    return this.cardAction(target, 'buried');
  }

  /**
   * Takes back one early rating, from the early-review screen that made it.
   * Leaves the queue's own undo slot as it is (its revision check refuses
   * anything this made stale).
   */
  undoEarly(receipt: EarlyReceipt): ReviewOutcome {
    return this.commit('undoEarly', (clock) => {
      const stored = readSession(this.db);
      const row = readCard(this.db, receipt.cardId);
      if (!row || row.revision !== receipt.afterRevision) throw new Refused('stale');
      const passage = passageOf(this.db, row);
      if (!passage || row.passage_id !== receipt.before.passage_id) throw new Refused('stale');
      const day = effectiveDay(stored.session?.day, clock);
      if (receipt.day !== day) throw new Refused('expired');
      const at: ReviewClock = { ...clock, day };
      const restored: ReviewCardRow = { ...receipt.before, revision: row.revision + 1, updated_at: clock.now };
      updateCard(this.db, restored);
      const eventId = writeEvent(this.db, this.log, 'recall_undone', passage);
      appendHistory(this.db, {
        eventId,
        cardId: row.card_id,
        action: 'undone',
        linkedEventId: receipt.eventId,
        clockMs: clock.now,
        day,
        before: row,
        after: restored,
      });
      const r = revalidate(stored.session, liveCards(this.db), at);
      return { stored, session: writeSession(this.db, stored, r.session, stored.undo, clock.now), written: true };
    });
  }

  /** Brings a buried card back into today's queue. Undoable; the schedule is untouched. */
  unbury(target: CardTarget): ReviewOutcome {
    return this.cardAction(target, 'unburied');
  }

  /**
   * A card the reader may review early, with its token: a later day or a
   * waiting learning step. Null for a card that is ready (review it in the
   * queue), paused, buried or gone. Writes nothing.
   */
  peekEarly(cardId: number): { token: ReviewToken; current: ReviewCurrent } | null {
    const clock = this.clock();
    const stored = readSession(this.db);
    const row = readCard(this.db, cardId);
    if (!row) return null;
    const p = passageOf(this.db, row);
    if (!p) return null;
    const day = effectiveDay(stored.session?.day, clock);
    if (!cardActions(row, { ...clock, day }).early) return null;
    return {
      token: { version: stored.row?.version ?? 0, cardId: row.card_id, revision: row.revision },
      current: {
        cardId: row.card_id,
        revision: row.revision,
        passageId: p.id,
        book: p.book,
        chapter: p.chapter,
        verseStart: p.verse_start,
        verseEnd: p.verse_end,
        kind: cardKind(row),
        presentation: presentation(row),
      },
    };
  }

  /** Puts a paused card back. Clears the undo slot (resume is not undoable). */
  resumeCard(target: CardTarget): ReviewOutcome {
    return this.cardAction(target, 'resumed');
  }

  // -------------------------------------------------------------------------

  private cardAction(target: CardTarget, action: 'paused' | 'buried' | 'resumed' | 'unburied'): ReviewOutcome {
    return this.commit(action, (clock) => {
      const stored = readSession(this.db);
      if (target.version !== undefined && target.version !== stored.session?.version) throw new Refused('stale');
      const row = readCard(this.db, target.cardId);
      if (!row || row.revision !== target.revision) throw new Refused('stale');
      const passage = passageOf(this.db, row);
      if (!passage) throw new Refused('stale');
      const day = effectiveDay(stored.session?.day, clock);
      if (stored.session && stored.session.day !== day) throw new Refused('expired');
      const at: ReviewClock = { ...clock, day };
      const prior = revalidate(stored.session, liveCards(this.db), at).session;

      let next: ReviewCardRow;
      try {
        next =
          action === 'paused'
            ? suspend(row, at)
            : action === 'buried'
              ? buryRow(row, at)
              : action === 'unburied'
                ? unburyRow(row, at)
                : resumeRow(row, at);
      } catch {
        throw new Refused('not-ready');
      }
      updateCard(this.db, next);
      // An unbury has no event type or history action of its own (log/types.ts):
      // it is logged as recall_resumed / 'resumed'; before_json and after_json
      // show buried_until cleared, where a resume clears paused.
      const type: EventType =
        action === 'paused' ? 'recall_paused' : action === 'buried' ? 'recall_buried' : 'recall_resumed';
      const eventId = writeEvent(this.db, this.log, type, passage);
      const recorded = action === 'unburied' ? 'resumed' : action;
      appendHistory(this.db, { eventId, cardId: row.card_id, action: recorded, clockMs: clock.now, day, before: row, after: next });
      const moved = prior.currentId === row.card_id ? { ...prior, currentId: null, currentRevision: null } : prior;
      const r = revalidate(moved, liveCards(this.db), at);
      const undo: UndoSnapshot | null =
        action === 'resumed'
          ? null
          : { kind: action, eventId, cardId: row.card_id, afterRevision: next.revision, before: row, session: prior };
      return { stored, session: writeSession(this.db, stored, r.session, undo, clock.now), written: true };
    });
  }

  /**
   * The token must name the card as the reader saw it, at the session's
   * version, and the card must still be reviewable early. Not the session's
   * current card: an early review never takes the queue's place.
   */
  private checkEarly(token: ReviewToken, clock: ReviewClock) {
    const stored = readSession(this.db);
    // Not the session's version: queue commits elsewhere must not lose the
    // reader's answer. The card's revision names exactly what they saw.
    const row = readCard(this.db, token.cardId);
    if (!row || row.revision !== token.revision) throw new Refused('stale');
    const passage = passageOf(this.db, row);
    if (!passage) throw new Refused('stale');
    const day = effectiveDay(stored.session?.day, clock);
    if (stored.session && stored.session.day !== day) throw new Refused('expired');
    // A waiting step that fell due while the reader was on it is still taken:
    // it is simply rated as due. Paused and buried cards are out of reach.
    const e = eligibility(row, { ...clock, day });
    if (e === 'paused' || e === 'buried') throw new Refused('not-ready');
    return { stored, row, passage, day };
  }

  /** One early rating, inside the caller's transaction. The due cards keep their order and the current card. */
  private rateEarly(
    scheduler: Scheduler,
    token: ReviewToken,
    rating: ReviewRating,
    opts: RateOptions,
    c: ReviewClock,
    out: { changed: (fresh: ReviewChoices) => void; receipt: (r: EarlyReceipt) => void },
  ): { stored: StoredSession; session: QueueSession; written: boolean } {
    const { stored, row, passage, day } = this.checkEarly(token, c);
    const at: ReviewClock = { ...c, day };
    if (row.card_json !== null) {
      const last = modelCard(scheduler, row, c.now).lastReviewAt;
      if (last !== null && c.now < last) throw new Refused('clock');
    }
    const policy: PolicyOptions = { ...opts, early: true };
    if (opts.shown) {
      const now = previewChoices(scheduler, row, at, policy);
      if (labelsChanged(opts.shown, now)) {
        out.changed(now);
        throw new Refused('changed');
      }
    }
    const prior = revalidate(stored.session, liveCards(this.db), at).session;
    const result = applyRating(scheduler, row, rating, at, policy);
    const introduces = firstIntroduction(this.db, row);
    updateCard(this.db, result.row);
    const eventId = writeEvent(this.db, this.log, 'recall_graded', passage);
    appendHistory(this.db, {
      eventId,
      cardId: row.card_id,
      action: 'rated',
      rating,
      clockMs: c.now,
      day,
      revlogJson: JSON.stringify(result.revlog),
      before: result.before,
      after: result.row,
      configVersion: SCHEDULER_CONFIG_VERSION,
    });
    const r = revalidate(prior, liveCards(this.db), at);
    const next = introduces ? withAdmission(r.session, row.card_id) : r.session;
    out.receipt({ cardId: row.card_id, eventId, afterRevision: result.row.revision, before: result.before, day });
    // The queue's undo slot stays as it was.
    return { stored, session: writeSession(this.db, stored, next, stored.undo, c.now), written: true };
  }

  private settle(source: string | null | undefined, op = 'settle'): ReviewOutcome {
    return this.commit(op, (clock) => {
      const stored = readSession(this.db);
      let session = stored.session;
      let flipped = false;
      if (session && source !== undefined && source !== session.source && session.side === 'back') {
        session = { ...session, side: 'front' };
        flipped = true;
      }
      const r = revalidate(session, liveCards(this.db), clock, source);
      const undo = r.rolledOver ? null : stored.undo;
      if (!stored.row || r.changed || flipped || undo !== stored.undo) {
        return { stored, session: writeSession(this.db, stored, r.session, undo, clock.now), written: true };
      }
      return { stored, session: { ...r.session, version: stored.row.version }, written: false };
    });
  }

  /** The token must still name the session's current card, at its revision, on the session's day. */
  private check(token: ReviewToken, clock: ReviewClock, opts: { ready?: boolean } = {}) {
    const stored = readSession(this.db);
    const session = stored.session;
    if (!stored.row || !session || session.version !== token.version) throw new Refused('stale');
    if (session.currentId !== token.cardId || session.currentRevision !== token.revision) throw new Refused('stale');
    const row = readCard(this.db, token.cardId);
    if (!row || row.revision !== token.revision) throw new Refused('stale');
    const passage = passageOf(this.db, row);
    if (!passage) throw new Refused('stale');
    if (effectiveDay(session.day, clock) !== session.day) throw new Refused('expired');
    if (opts.ready !== false && eligibility(row, { ...clock, day: session.day }) !== 'ready') {
      throw new Refused('not-ready');
    }
    return { stored, session, row, passage };
  }

  /**
   * Runs `fn` in one transaction. A refusal or a failure rolls everything
   * back and is returned, never thrown; listeners hear only a committed write.
   */
  private commit(
    op: string,
    fn: (clock: ReviewClock) => { stored: StoredSession; session: QueueSession; written: boolean },
    clock: ReviewClock = this.clock(),
  ): ReviewOutcome {
    let result: { session: QueueSession; written: boolean; undo: UndoSnapshot | null } | undefined;
    try {
      this.db.tx(() => {
        const r = fn(clock);
        result = { session: r.session, written: r.written, undo: readSession(this.db).undo };
      });
    } catch (e) {
      return this.refusal(op, e);
    }
    if (!result) return { ok: false, reason: 'error', message: 'review: the transaction returned nothing' };
    let snapshot: ReviewSnapshot;
    try {
      const cards = liveCards(this.db);
      const view = revalidate(result.session, cards, { ...clock, day: result.session.day }).view;
      snapshot = this.snapshot(result.session, view, result.undo, cards, clock);
    } catch (e) {
      return this.refusal(op, e);
    }
    if (result.written) for (const l of [...this.listeners]) l(snapshot);
    return { ok: true, snapshot };
  }

  private refusal(op: string, e: unknown): { ok: false; reason: ReviewRefusal; message?: string } {
    if (e instanceof Refused) return { ok: false, reason: e.reason };
    logErrorQuietly(this.db, `review ${op} failed`, e);
    return { ok: false, reason: 'error', message: e instanceof Error ? e.message : String(e) };
  }

  private snapshot(
    session: QueueSession,
    view: ReturnType<typeof revalidate>['view'],
    undo: UndoSnapshot | null,
    cards: readonly ReviewCardRow[],
    clock: ReviewClock,
  ): ReviewSnapshot {
    const row = session.currentId === null ? undefined : cards.find((c) => c.card_id === session.currentId);
    const p = row ? passageOf(this.db, row) : undefined;
    const current: ReviewCurrent | null =
      row && p
        ? {
            cardId: row.card_id,
            revision: row.revision,
            passageId: p.id,
            book: p.book,
            chapter: p.chapter,
            verseStart: p.verse_start,
            verseEnd: p.verse_end,
            kind: cardKind(row),
            presentation: presentation(row),
          }
        : null;
    return {
      now: clock.now,
      version: session.version,
      day: session.day,
      status: view.status,
      counts: view.counts,
      ids: view.ids,
      current,
      token: current ? { version: session.version, cardId: current.cardId, revision: current.revision } : null,
      side: current ? session.side : 'front',
      source: session.source,
      undo: undo ? { kind: undo.kind, cardId: undo.cardId } : null,
      admitted: session.admissions.day === session.day ? session.admissions.ids.length : 0,
      waitingUntil: view.waitingUntil,
      nextWake: view.nextWake,
    };
  }
}

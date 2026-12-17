import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import type { Log } from '../log/log';
import { logicalDate } from '../log/time';
import type { Grade, Passage, ReviewCardRow } from '../log/types';
import { allocateReviewCardId, reviewsInitialised } from './importLegacy';
import { DAILY_RECALL_CAP, MAX_RECALL_CAP, reschedule } from './leitner';
import { effectiveRung, nextRung } from './ladder';
import { clockDay, recallBatchSize, type ReviewClock } from './queue';
import { admitCard } from './reviewPolicy';
import {
  appendHistory,
  cardForPassage,
  deleteCard,
  insertCard,
  syncReviewSession,
  updateCard,
  writeEvent,
} from './reviewStore';

/** The outcome of anything that makes or changes a learned passage; refusals are shown, never thrown. */
export type PassageResult =
  | { ok: true; id: number }
  | { ok: false; reason: 'duplicate' | 'invalid' | 'missing' };

export interface PassageRef {
  book: string;
  chapter: number;
  verseStart: number;
  verseEnd: number; // a RANGE — meaning rarely stops at a verse (§21)
}

// §13.3 /src/memory contract. HARD RULE (§13.6): this module imports
// nothing from /src/lab or the seal/dose stores — a recall grade
// cannot, by construction, affect the reading habit.
export class Memory {
  constructor(
    private readonly db: SqlDb,
    private readonly log: Log,
  ) {}

  /** A tap while reading. No text is stored — only the reference. */
  markCandidate(r: PassageRef, now: () => number = Date.now): void {
    // Already marked, or already being learned: nothing new to mark.
    const existing = this.db.get<{ id:number }>(
      `SELECT id FROM passages WHERE book = ? AND chapter = ? AND verse_start = ? AND verse_end = ?`,
      [r.book, r.chapter, r.verseStart, r.verseEnd],
    );
    if (existing) return;
    this.db.run(
      `INSERT INTO passages (book, chapter, verse_start, verse_end, marked_at, box)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [r.book, r.chapter, r.verseStart, r.verseEnd, now()],
    );
    this.log.write({ type: 'candidate_marked', book: r.book, chapter: r.chapter });
  }

  /**
   * Retracts a tap — the reader marked a verse, then changed their
   * mind before it ever became a real commitment. Only ever removes
   * an unpromoted candidate; a promoted passage represents a real
   * decision made at book-end and is never touched here.
   */
  unmarkCandidate(r: PassageRef): void {
    this.db.run(
      `DELETE FROM passages
         WHERE book = ? AND chapter = ? AND verse_start = ? AND verse_end = ? AND promoted_at IS NULL`,
      [r.book, r.chapter, r.verseStart, r.verseEnd],
    );
  }

  /**
   * Repairs the marked list (idempotent; run at launch). Removes marks that
   * repeat an earlier mark of the same range — copies left by the July
   * re-tap bug fixed in 0f6dc00 — and marks of a range already being
   * learned. Learned passages and picker adds are never touched. Returns
   * how many rows were removed.
   */
  tidyMarks(): number {
    const before = this.db.get<{ c: number }>('SELECT COUNT(*) AS c FROM passages')?.c ?? 0;
    this.db.tx(() => {
      this.db.run(
        `DELETE FROM passages
          WHERE promoted_at IS NULL
            AND EXISTS (
              SELECT 1 FROM passages l
               WHERE l.promoted_at IS NOT NULL AND l.book = passages.book AND l.chapter = passages.chapter
                 AND l.verse_start = passages.verse_start AND l.verse_end = passages.verse_end
            )`,
      );
      this.db.run(
        `DELETE FROM passages
          WHERE promoted_at IS NULL
            AND id NOT IN (
              SELECT MIN(id) FROM passages WHERE promoted_at IS NULL
               GROUP BY book, chapter, verse_start, verse_end
            )`,
      );
    });
    const after = this.db.get<{ c: number }>('SELECT COUNT(*) AS c FROM passages')?.c ?? 0;
    return before - after;
  }

  candidates(book: string): Passage[] {
    return this.db.all<Passage>(
      'SELECT * FROM passages WHERE book = ? AND promoted_at IS NULL ORDER BY marked_at DESC',
      [book],
    );
  }

  /** Removes exactly one unpromoted candidate, including in databases that predate de-duplication. */
  unmarkCandidateById(id: number): void {
    this.db.run('DELETE FROM passages WHERE id = ? AND promoted_at IS NULL', [id]);
  }

  candidatesForChapter(book: string, chapter: number): Passage[] {
    return this.db.all<Passage>(
      'SELECT * FROM passages WHERE book = ? AND chapter = ? AND promoted_at IS NULL ORDER BY verse_start, verse_end, marked_at',
      [book, chapter],
    );
  }

  /**
   * A mark becomes a memory passage — from the library's "Learn this" or the
   * book end. Any number per book (docs/plans/recall-settings drops §21's
   * one-per-book rule); refused only if the row is gone or that exact range
   * is already being learned. Once reviews are activated, its review card is
   * created in the same transaction.
   */
  promote(id: number, today: string, now: () => number = Date.now): PassageResult {
    return this.inTx(() => this.promoteIn(id, { now: now(), day: today }));
  }

  /** Every learned passage, soonest due first. */
  learned(): Passage[] {
    return this.db.all<Passage>(
      'SELECT * FROM passages WHERE promoted_at IS NOT NULL ORDER BY due_date, book, chapter, verse_start, id',
    );
  }

  /** Verses marked while reading and not yet learned, newest first. */
  marked(): Passage[] {
    return this.db.all<Passage>(
      'SELECT * FROM passages WHERE promoted_at IS NULL AND source IS NULL ORDER BY marked_at DESC, id DESC',
    );
  }

  /**
   * The memory library's picker: learn any passage, read today or not. Not an
   * E4 mark. An exact range already waiting in Later is learned in place, so
   * no second row appears and that mark keeps its source and its E4 count.
   */
  add(r: PassageRef, today: string, now: () => number = Date.now): PassageResult {
    if (!validRange(r.verseStart, r.verseEnd)) return { ok: false, reason: 'invalid' };
    return this.inTx((): PassageResult => {
      const range = { book: r.book, chapter: r.chapter, verse_start: r.verseStart, verse_end: r.verseEnd };
      if (this.isLearned(range, null)) return { ok: false, reason: 'duplicate' };
      const clock: ReviewClock = { now: now(), day: today };
      const later = this.db.get<{ id: number }>(
        `SELECT id FROM passages
          WHERE promoted_at IS NULL AND book = ? AND chapter = ? AND verse_start = ? AND verse_end = ?
          ORDER BY id LIMIT 1`,
        [r.book, r.chapter, r.verseStart, r.verseEnd],
      );
      if (later) return this.promoteIn(later.id, clock);
      this.db.run(
        `INSERT INTO passages (book, chapter, verse_start, verse_end, marked_at, promoted_at, box, due_date, source)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, 'added')`,
        [r.book, r.chapter, r.verseStart, r.verseEnd, clock.now, clock.now, today],
      );
      const id = this.db.get<{ id: number }>('SELECT last_insert_rowid() AS id')?.id ?? 0;
      this.log.write({ type: 'passage_added', book: r.book, chapter: r.chapter });
      if (this.activated()) {
        this.ensureCardIn(id, clock, true);
        syncReviewSession(this.db, clock);
      }
      return { ok: true, id };
    });
  }

  /**
   * Fix a range picked too short or too long. A learned passage keeps its
   * schedule; its cloze ladder steps back one so the new words get stubs.
   * Its review card keeps its schedule too: the hint level steps back, a
   * shown answer turns face down and an undo for that card is dropped.
   */
  editRange(id: number, verseStart: number, verseEnd: number, now: () => number = Date.now): PassageResult {
    return this.inTx(() => this.editIn(id, verseStart, verseEnd, { now: now() }));
  }

  /**
   * "Learn this" from the library: set a mark's range and learn it in one
   * step. Checked first and applied in one transaction, so a refusal never
   * leaves a half-edited mark or a stray passage_edited event.
   */
  learnRange(id: number, verseStart: number, verseEnd: number, today: string, now: () => number = Date.now): PassageResult {
    return this.inTx((): PassageResult => {
      const row = this.db.get<Passage>('SELECT * FROM passages WHERE id = ?', [id]);
      if (!row) return { ok: false, reason: 'missing' };
      if (!validRange(verseStart, verseEnd)) return { ok: false, reason: 'invalid' };
      const clock: ReviewClock = { now: now(), day: today };
      if (row.promoted_at !== null) return this.editIn(id, verseStart, verseEnd, clock);
      const next = { book: row.book, chapter: row.chapter, verse_start: verseStart, verse_end: verseEnd };
      if (this.isLearned(next, id)) return { ok: false, reason: 'duplicate' };
      const edited = this.editIn(id, verseStart, verseEnd, clock);
      return edited.ok ? this.promoteIn(id, clock) : edited;
    });
  }

  /** Start over: box 1, rung 1, due today. Its review card restarts as a new card. */
  reset(id: number, today: string, now: () => number = Date.now): void {
    this.inTx(() => {
      const row = this.db.get<Passage>('SELECT * FROM passages WHERE id = ?', [id]);
      if (!row) return;
      this.db.run(
        'UPDATE passages SET box = 1, rung = 1, due_date = ?, last_grade = NULL, held_since = NULL WHERE id = ?',
        [today, id],
      );
      const card = row.promoted_at !== null && this.activated() ? cardForPassage(this.db, id) : undefined;
      if (!card) {
        this.log.write({ type: 'passage_reset', book: row.book, chapter: row.chapter });
        return;
      }
      const clock: ReviewClock = { now: now(), day: today };
      const restarted: ReviewCardRow = {
        ...card,
        revision: card.revision + 1,
        mode: 'fsrs',
        state: 0,
        model_version: null,
        card_json: null,
        due_ms: null,
        due_day: today,
        paused: 0,
        buried_until: null,
        rung: 1,
        updated_at: clock.now,
      };
      updateCard(this.db, restarted);
      const eventId = writeEvent(this.db, this.log, 'passage_reset', row);
      appendHistory(this.db, {
        eventId,
        cardId: card.card_id,
        action: 'reset',
        clockMs: clock.now,
        day: today,
        before: card,
        after: restarted,
      });
      syncReviewSession(this.db, clock, { dropUndoFor: card.card_id });
    });
  }

  /**
   * Delete a passage (learned or marked). The event keeps the record. Its
   * review card, and only that card, goes too; a tombstone keeps its id.
   */
  remove(id: number, now: () => number = Date.now): void {
    this.inTx(() => {
      const row = this.db.get<Passage>('SELECT * FROM passages WHERE id = ?', [id]);
      if (!row) return;
      this.db.run('DELETE FROM passages WHERE id = ?', [id]);
      const card = this.activated() ? cardForPassage(this.db, id) : undefined;
      if (!card) {
        this.log.write({ type: 'passage_deleted', book: row.book, chapter: row.chapter });
        return;
      }
      const clock: ReviewClock = { now: now() };
      const eventId = writeEvent(this.db, this.log, 'passage_deleted', row);
      appendHistory(this.db, {
        eventId,
        cardId: card.card_id,
        action: 'deleted',
        clockMs: clock.now,
        day: clockDay(clock),
        before: card,
      });
      deleteCard(this.db, card.card_id);
      syncReviewSession(this.db, clock, { dropUndoFor: card.card_id });
    });
  }

  /** The stored batch size (1–10, default 2). A suggestion for starting new cards; due reviews are never capped. */
  recallCap(): number {
    const raw = Number(meta.get(this.db, 'recall_cap'));
    return Number.isFinite(raw) && raw > 0 ? clampCap(raw) : DAILY_RECALL_CAP;
  }

  /** recallCap() read as the suggested batch size for new cards (planAdmission). */
  suggestedBatchSize(): number {
    return recallBatchSize(meta.get(this.db, 'recall_cap'));
  }

  setRecallCap(n: number): number {
    const cap = clampCap(n);
    if (cap === this.recallCap() && meta.get(this.db, 'recall_cap') !== null) return cap;
    meta.set(this.db, 'recall_cap', String(cap));
    this.log.write({ type: 'recall_cap_changed' });
    return cap;
  }

  private isLearned(
    r: Pick<Passage, 'book' | 'chapter' | 'verse_start' | 'verse_end'>,
    excludeId: number | null,
  ): boolean {
    return !!this.db.get<{ id: number }>(
      `SELECT id FROM passages
        WHERE promoted_at IS NOT NULL AND book = ? AND chapter = ? AND verse_start = ? AND verse_end = ? AND id != ?`,
      [r.book, r.chapter, r.verse_start, r.verse_end, excludeId ?? -1],
    );
  }

  /** True once the review store owns scheduling: the import marker is set, or any card exists. */
  private activated(): boolean {
    return reviewsInitialised(this.db);
  }

  /** The one transaction a public mutation opens. The *In helpers never open another. */
  private inTx<T>(fn: () => T): T {
    let out: { value: T } | undefined;
    this.db.tx(() => {
      out = { value: fn() };
    });
    if (!out) throw new Error('memory: the transaction returned nothing');
    return out.value;
  }

  private promoteIn(id: number, clock: ReviewClock): PassageResult {
    const row = this.db.get<Passage>('SELECT * FROM passages WHERE id = ?', [id]);
    if (!row) return { ok: false, reason: 'missing' };
    if (row.promoted_at !== null) {
      // Already learned: heal a missing card, never add a second one.
      if (this.activated() && this.ensureCardIn(id, clock, false)) syncReviewSession(this.db, clock);
      return { ok: true, id };
    }
    if (this.isLearned(row, id)) return { ok: false, reason: 'duplicate' };

    this.db.run('UPDATE passages SET promoted_at = ?, due_date = ? WHERE id = ?', [clock.now, clockDay(clock), id]);
    this.log.write({ type: 'passage_promoted', book: row.book, chapter: row.chapter });
    if (this.activated()) {
      this.ensureCardIn(id, clock, false);
      syncReviewSession(this.db, clock);
    }
    return { ok: true, id };
  }

  private editIn(id: number, verseStart: number, verseEnd: number, clock: ReviewClock): PassageResult {
    const row = this.db.get<Passage>('SELECT * FROM passages WHERE id = ?', [id]);
    if (!row) return { ok: false, reason: 'missing' };
    if (!validRange(verseStart, verseEnd)) return { ok: false, reason: 'invalid' };
    if (verseStart === row.verse_start && verseEnd === row.verse_end) return { ok: true, id };
    const next = { book: row.book, chapter: row.chapter, verse_start: verseStart, verse_end: verseEnd };
    if (row.promoted_at !== null && this.isLearned(next, id)) return { ok: false, reason: 'duplicate' };

    if (row.promoted_at !== null) {
      const rung = Math.max(1, effectiveRung(row.rung, row.box) - 1);
      this.db.run('UPDATE passages SET verse_start = ?, verse_end = ?, rung = ? WHERE id = ?', [verseStart, verseEnd, rung, id]);
    } else {
      this.db.run('UPDATE passages SET verse_start = ?, verse_end = ? WHERE id = ?', [verseStart, verseEnd, id]);
    }
    const card = row.promoted_at !== null && this.activated() ? cardForPassage(this.db, id) : undefined;
    if (!card) {
      this.log.write({ type: 'passage_edited', book: row.book, chapter: row.chapter });
      return { ok: true, id };
    }
    // The schedule stays; the hint level steps back so the new words get stubs.
    const edited: ReviewCardRow = {
      ...card,
      revision: card.revision + 1,
      rung: Math.max(1, (card.rung ?? 1) - 1),
      updated_at: clock.now,
    };
    updateCard(this.db, edited);
    const eventId = writeEvent(this.db, this.log, 'passage_edited', row);
    appendHistory(this.db, {
      eventId,
      cardId: card.card_id,
      action: 'edited',
      clockMs: clock.now,
      day: clockDay(clock),
      before: card,
      after: edited,
    });
    syncReviewSession(this.db, clock, { dropUndoFor: card.card_id });
    return { ok: true, id };
  }

  /**
   * Gives a learned passage its one card. A card already on this passage id
   * that predates it (`fresh`, or created before the passage was marked) is
   * left over from a reused id: it is tombstoned, never inherited. True when
   * a card was created.
   */
  private ensureCardIn(passageId: number, clock: ReviewClock, fresh: boolean): boolean {
    const passage = this.db.get<Passage>('SELECT * FROM passages WHERE id = ?', [passageId]);
    if (!passage) return false;
    const existing = cardForPassage(this.db, passageId);
    if (existing && !fresh && existing.created_at >= passage.marked_at) return false;
    if (existing) {
      appendHistory(this.db, {
        eventId: null,
        cardId: existing.card_id,
        action: 'deleted',
        clockMs: clock.now,
        day: clockDay(clock),
        before: existing,
      });
      deleteCard(this.db, existing.card_id);
    }
    insertCard(this.db, admitCard({ cardId: allocateReviewCardId(this.db), passageId, clock, rung: 1 }));
    return true;
  }

  /**
   * The old Leitner due list. Once reviews are activated it is empty, so a
   * second grader can never show a card; the review store's queue owns it.
   */
  due(date: string): Passage[] {
    if (this.activated()) return [];
    return this.db.all<Passage>(
      'SELECT * FROM passages WHERE promoted_at IS NOT NULL AND due_date <= ? ORDER BY due_date',
      [date],
    );
  }

  /** The old Leitner grade. Refused once reviews are activated: only the review store advances a card then. */
  grade(id: number, g: Grade, today: string): void {
    if (this.activated()) throw new Error('memory: the Leitner grader is retired once reviews are activated');
    const row = this.db.get<Passage>('SELECT * FROM passages WHERE id = ?', [id]);
    if (!row) throw new Error(`No such passage: ${id}`);
    const next = reschedule(row, g, today);
    // The cloze ladder moves with the grade but never feeds back into the box.
    const rung = nextRung(effectiveRung(row.rung, row.box), g);
    this.db.run(
      'UPDATE passages SET box = ?, last_grade = ?, due_date = ?, held_since = ?, rung = ? WHERE id = ?',
      [next.box, next.last_grade, next.due_date, next.held_since, rung, id],
    );
    this.log.write({ type: 'recall_graded', book: row.book, chapter: row.chapter });
  }

  /** §12 R6 hollowness check — passages held (box 5) for at least 60 days. */
  retention(today: string): { promoted: number; held60: number } {
    const row = this.db.get<{ promoted: number; held60: number }>(
      `SELECT
         COUNT(*) AS promoted,
         SUM(CASE WHEN held_since IS NOT NULL AND julianday(?) - julianday(held_since) >= 60
                  THEN 1 ELSE 0 END) AS held60
       FROM passages WHERE promoted_at IS NOT NULL`,
      [today],
    );
    return { promoted: row?.promoted ?? 0, held60: row?.held60 ?? 0 };
  }

  /**
   * E4 secondary metric (§10) — did a low completion bar make the
   * reading shallow? Bucketed by logical (4 AM boundary) date in JS
   * rather than SQLite's date(), which would assume UTC midnight.
   */
  marksPerChapter(from: string, to: string): number {
    const marksInRange = this.db
      // Picker adds are not marks — only verses marked while reading count.
      .all<Passage>('SELECT * FROM passages WHERE source IS NULL')
      .filter((p) => {
        const d = logicalDate(p.marked_at);
        return d >= from && d <= to;
      }).length;

    const chapters = this.db.get<{ c: number }>(
      `SELECT COUNT(DISTINCT book || '-' || chapter) as c
         FROM days WHERE local_date BETWEEN ? AND ? AND sealed = 1`,
      [from, to],
    );
    if (!chapters || chapters.c === 0) return 0;
    return marksInRange / chapters.c;
  }
}

function validRange(start: number, end: number): boolean {
  return Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end >= start;
}

function clampCap(n: number): number {
  return Math.min(MAX_RECALL_CAP, Math.max(1, Math.round(n)));
}

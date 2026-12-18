import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import type { Log } from '../log/log';
import { logicalDate } from '../log/time';
import type { Grade, Passage, ReviewCardRow } from '../log/types';
import { toCloze } from './cloze';
import { allocateReviewCardId, importLegacy, reviewsInitialised } from './importLegacy';
import { DAILY_RECALL_CAP, MAX_RECALL_CAP, reschedule } from './leitner';
import { effectiveRung, nextRung } from './ladder';
import { cardKind, clockDay, eligibility, recallBatchSize, type Eligibility, type QueueKind, type ReviewClock } from './queue';
import { admitCard, type Presentation } from './reviewPolicy';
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

/** One learned passage as Browse shows it: its card, and where that card stands now. */
export interface BrowseEntry {
  passage: Passage;
  /** Null only before activation, or for a passage whose card is missing. */
  card: ReviewCardRow | null;
  kind: QueueKind | null;
  eligibility: Eligibility | null;
}

/**
 * Picker saves that were later marked while reading (meta, a JSON id list).
 * Unmarking one puts it back in Later as a picker save instead of deleting it.
 */
const MARKED_SAVES_KEY = 'later_marked_saves';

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
    const existing = this.db.get<{ id: number; source: string | null; promoted_at: number | null }>(
      `SELECT id, source, promoted_at FROM passages WHERE book = ? AND chapter = ? AND verse_start = ? AND verse_end = ?`,
      [r.book, r.chapter, r.verseStart, r.verseEnd],
    );
    if (existing && existing.promoted_at === null && existing.source === 'added') {
      // Saved from the picker, now marked while reading: from here it is a real
      // mark, and it remembers it was saved, so an unmark returns it to Later.
      this.db.run('UPDATE passages SET source = NULL, marked_at = ? WHERE id = ?', [now(), existing.id]);
      this.setMarkedSaves([...this.markedSaves(), existing.id]);
      this.log.write({ type: 'candidate_marked', book: r.book, chapter: r.chapter });
      return;
    }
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
    const rows = this.db.all<{ id: number }>(
      `SELECT id FROM passages
         WHERE book = ? AND chapter = ? AND verse_start = ? AND verse_end = ? AND promoted_at IS NULL AND source IS NULL`,
      [r.book, r.chapter, r.verseStart, r.verseEnd],
    );
    for (const { id } of rows) this.unmarkOne(id);
  }

  /** Deletes a reading mark, or returns a once-saved one to Later as a picker save. */
  private unmarkOne(id: number): void {
    const saves = this.markedSaves();
    if (saves.includes(id)) {
      this.db.run("UPDATE passages SET source = 'added' WHERE id = ? AND promoted_at IS NULL", [id]);
      this.setMarkedSaves(saves.filter((x) => x !== id));
      return;
    }
    this.db.run('DELETE FROM passages WHERE id = ? AND promoted_at IS NULL AND source IS NULL', [id]);
  }

  private markedSaves(): number[] {
    try {
      const raw: unknown = JSON.parse(meta.get(this.db, MARKED_SAVES_KEY) ?? '[]');
      return Array.isArray(raw) ? raw.filter((x): x is number => Number.isInteger(x)) : [];
    } catch {
      return [];
    }
  }

  private setMarkedSaves(ids: number[]): void {
    const unique = [...new Set(ids)];
    if (unique.length === 0 && meta.get(this.db, MARKED_SAVES_KEY) === null) return;
    meta.set(this.db, MARKED_SAVES_KEY, JSON.stringify(unique));
  }

  /** A row that is learned or gone is no longer a once-saved mark. */
  private forgetMarkedSave(id: number): void {
    const saves = this.markedSaves();
    if (saves.includes(id)) this.setMarkedSaves(saves.filter((x) => x !== id));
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
      'SELECT * FROM passages WHERE book = ? AND promoted_at IS NULL AND source IS NULL ORDER BY marked_at DESC',
      [book],
    );
  }

  /** Removes exactly one unpromoted candidate, including in databases that predate de-duplication. */
  unmarkCandidateById(id: number): void {
    const row = this.db.get<{ source: string | null }>('SELECT source FROM passages WHERE id = ? AND promoted_at IS NULL', [id]);
    if (!row) return;
    if (row.source === null && this.markedSaves().includes(id)) this.unmarkOne(id);
    else this.db.run('DELETE FROM passages WHERE id = ? AND promoted_at IS NULL', [id]);
  }

  candidatesForChapter(book: string, chapter: number): Passage[] {
    return this.db.all<Passage>(
      'SELECT * FROM passages WHERE book = ? AND chapter = ? AND promoted_at IS NULL AND source IS NULL ORDER BY verse_start, verse_end, marked_at',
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

  /** Browse: every learned passage with its card and its eligibility at `clock`. Reads only. */
  browse(clock: ReviewClock = { now: Date.now() }): BrowseEntry[] {
    return this.db
      .all<Passage>('SELECT * FROM passages WHERE promoted_at IS NOT NULL ORDER BY book, chapter, verse_start, id')
      .map((passage) => {
        const card = cardForPassage(this.db, passage.id) ?? null;
        return {
          passage,
          card,
          kind: card ? cardKind(card) : null,
          eligibility: card ? eligibility(card, clock) : null,
        };
      });
  }

  /** Verses marked while reading and not yet learned, newest first. */
  marked(): Passage[] {
    return this.db.all<Passage>(
      'SELECT * FROM passages WHERE promoted_at IS NULL AND source IS NULL ORDER BY marked_at DESC, id DESC',
    );
  }

  /**
   * Later: everything waiting to be learned, reading marks and picker saves
   * alike, newest first. Neither has a card until it is started.
   */
  later(): Passage[] {
    return this.db.all<Passage>(
      'SELECT * FROM passages WHERE promoted_at IS NULL ORDER BY marked_at DESC, id DESC',
    );
  }

  /**
   * The picker's "Save for later": an unscheduled passage with source
   * 'added'. Not an E4 mark (marksPerChapter, the book-end offer and the
   * chapter's mark highlights all skip it) and no card until it is started.
   * An exact range already waiting keeps its one row; one being learned is
   * refused as a duplicate.
   */
  saveForLater(r: PassageRef, now: () => number = Date.now): PassageResult {
    if (!validRange(r.verseStart, r.verseEnd)) return { ok: false, reason: 'invalid' };
    return this.inTx((): PassageResult => {
      const range = { book: r.book, chapter: r.chapter, verse_start: r.verseStart, verse_end: r.verseEnd };
      if (this.isLearned(range, null)) return { ok: false, reason: 'duplicate' };
      const waiting = this.db.get<{ id: number }>(
        `SELECT id FROM passages
          WHERE promoted_at IS NULL AND book = ? AND chapter = ? AND verse_start = ? AND verse_end = ?
          ORDER BY id LIMIT 1`,
        [r.book, r.chapter, r.verseStart, r.verseEnd],
      );
      if (waiting) return { ok: true, id: waiting.id };
      this.db.run(
        `INSERT INTO passages (book, chapter, verse_start, verse_end, marked_at, box, source)
         VALUES (?, ?, ?, ?, ?, 1, 'added')`,
        [r.book, r.chapter, r.verseStart, r.verseEnd, now()],
      );
      const id = this.db.get<{ id: number }>('SELECT last_insert_rowid() AS id')?.id ?? 0;
      this.log.write({ type: 'passage_added', book: r.book, chapter: r.chapter });
      return { ok: true, id };
    });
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
      this.forgetMarkedSave(id);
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
    this.forgetMarkedSave(id);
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

// ---------------------------------------------------------------------------
// Activation (interface-audit S09, release safety). The point of no return is
// the first review card. Before it: a pre-edition snapshot, written once and
// awaited. Only then, in one transaction, the legacy import and its marker.

/** What activation needs from the backup: Backup itself satisfies this. */
export interface PreEditionSafety {
  writePreEditionSnapshot(now?: () => number): Promise<void>;
  listRecoverySnapshots(): Promise<readonly { readonly handle: { readonly slot: string } }[]>;
}

/**
 * Why activation stopped: 'passphrase' when backups are encrypted but the
 * passphrase is not available on this device (the reader sets or confirms it
 * in Settings, then retries; nothing is ever written unencrypted instead).
 * 'failed' for anything else.
 */
export type ActivationFailure = 'passphrase' | 'failed';

export type ActivationResult =
  | { readonly ok: true; readonly already: boolean; readonly imported: number }
  | { readonly ok: false; readonly reason: ActivationFailure; readonly message: string };

/** Backup's own wording for an encrypted snapshot with no passphrase stored. */
export function activationFailure(e: unknown): ActivationFailure {
  return /passphrase/i.test(messageOf(e)) ? 'passphrase' : 'failed';
}

const inFlight = new WeakMap<SqlDb, Promise<ActivationResult>>();

async function hasPreEditionSnapshot(safety: PreEditionSafety): Promise<boolean> {
  try {
    return (await safety.listRecoverySnapshots()).some((s) => s.handle.slot === 'pre-edition');
  } catch {
    return false;
  }
}

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Hands scheduling to the review store, once per device. An activated store
 * returns at once and is never snapshotted or imported again. Otherwise the
 * pre-edition snapshot must exist first: one already in its slot (a retry
 * after a failed activation) counts; else it is written and awaited, and a
 * failure activates nothing. Concurrent calls share one attempt.
 */
export function activateReviews(
  db: SqlDb,
  safety: PreEditionSafety,
  at: () => { now: number; today: string },
): Promise<ActivationResult> {
  if (reviewsInitialised(db)) return Promise.resolve({ ok: true, already: true, imported: 0 });
  const running = inFlight.get(db);
  if (running) return running;
  const attempt = (async (): Promise<ActivationResult> => {
    if (!(await hasPreEditionSnapshot(safety))) {
      try {
        await safety.writePreEditionSnapshot(() => at().now);
      } catch (e) {
        // A write that lost a race with a complete snapshot still leaves one in place.
        if (!(await hasPreEditionSnapshot(safety))) return { ok: false, reason: activationFailure(e), message: messageOf(e) };
      }
    }
    if (reviewsInitialised(db)) return { ok: true, already: true, imported: 0 };
    try {
      let imported = 0;
      db.tx(() => {
        imported = importLegacy(db, at()).imported.length;
      });
      return { ok: true, already: false, imported };
    } catch (e) {
      return { ok: false, reason: 'failed', message: messageOf(e) };
    }
  })();
  inFlight.set(db, attempt);
  void attempt.finally(() => inFlight.delete(db));
  return attempt;
}

// ---------------------------------------------------------------------------
// The two faces of a review card, built from the passage text and the card's
// presentation. The front holds no hidden word: a blank holds nothing, and a
// stub only the first letter the hint already shows.

export type FrontPiece = { readonly text: string } | { readonly blank: true } | { readonly stub: string };
export interface BackPiece {
  readonly text: string;
  readonly filled?: boolean;
}

export function reviewFaces(
  text: string,
  presentation: Presentation,
  passageId: number,
): { prompt: FrontPiece[]; answer: BackPiece[] } {
  const words = text.trim();
  const cloze = presentation.fullRecall ? null : toCloze(words, presentation.rung, passageId);
  if (!cloze) {
    return { prompt: [{ text: 'Say the passage from memory.' }], answer: [{ text: words }] };
  }
  const prompt: FrontPiece[] = [];
  const answer: BackPiece[] = [];
  cloze.forEach((t, i) => {
    const space = i < cloze.length - 1 ? ' ' : '';
    if (!t.hidden) {
      prompt.push({ text: t.text + space });
      answer.push({ text: t.text + space });
      return;
    }
    if (t.lead) prompt.push({ text: t.lead });
    prompt.push(presentation.hint === 'stub' ? { stub: t.stub } : { blank: true });
    prompt.push({ text: t.trail + space });
    if (t.lead) answer.push({ text: t.lead });
    answer.push({ text: t.word, filled: true });
    answer.push({ text: t.trail + space });
  });
  return { prompt: prompt.filter((p) => !('text' in p) || p.text !== ''), answer: answer.filter((p) => p.text !== '') };
}

/**
 * One outcome for several starts at once (the book end): how many started,
 * and why any did not. Null when nothing was asked.
 */
export function summarisePromotions(results: readonly PassageResult[]): string | null {
  if (results.length === 0) return null;
  const started = results.filter((r) => r.ok).length;
  const count = (reason: string) => results.filter((r) => !r.ok && r.reason === reason).length;
  const parts = [`Started ${started === 0 ? 'none' : started}.`];
  const dup = count('duplicate');
  if (dup > 0) parts.push(`${dup} ${dup === 1 ? 'was' : 'were'} already being learned.`);
  const gone = count('missing') + count('invalid');
  if (gone > 0) parts.push(`${gone} ${gone === 1 ? 'is' : 'are'} gone.`);
  return parts.join(' ');
}

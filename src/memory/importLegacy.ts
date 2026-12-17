import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import type { Passage } from '../log/types';
import { effectiveRung } from './ladder';

// Moving the learned passages onto review cards (docs/plans/interface-audit,
// S06). Each promoted passage gets exactly one 'legacy' card that keeps its
// Leitner appointment; the scheduler model starts at the next real rating.
// Nothing is inferred: no ratings, no repetitions, no history rows, and
// passages and events are never written. Ordinary candidates stay unscheduled.
//
// The caller owns the transaction: this never opens one, so it can run inside
// restoreDump's (a format-1 restore) or inside activation's (S09).

/** Set once, by the first import. Its presence means the edition owns scheduling. */
export const IMPORT_MARKER_KEY = 'review_import';
/** The highest card id ever allocated, so a deleted card's id is never reused. */
export const CARD_ID_HIGH_KEY = 'review_card_id_high';

const ISO_DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export interface LegacyImportResult {
  /** Cards created by this call, in passage id order. */
  imported: { cardId: number; passageId: number }[];
  /** Learned passages that already had a card and were left alone. */
  existing: number;
}

function maxOf(db: SqlDb, sql: string): number {
  const v = db.get<{ m: number | null }>(sql)?.m;
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function recordedHigh(db: SqlDb): number {
  const raw = meta.get(db, CARD_ID_HIGH_KEY);
  if (raw === null || raw === '') return 0;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`review: ${CARD_ID_HIGH_KEY} is not a card id`);
  return n;
}

/** The next card id: above every live card, every historical (tombstoned) card and the recorded high-water mark. */
export function nextReviewCardId(db: SqlDb): number {
  return (
    Math.max(
      maxOf(db, 'SELECT MAX(card_id) AS m FROM review_cards'),
      maxOf(db, 'SELECT MAX(card_id) AS m FROM review_history'),
      recordedHigh(db),
    ) + 1
  );
}

/** Reserves the next card id and records it, so it can never be handed out again. */
export function allocateReviewCardId(db: SqlDb): number {
  const id = nextReviewCardId(db);
  meta.set(db, CARD_ID_HIGH_KEY, String(id));
  return id;
}

/**
 * True once the edition owns scheduling: the import marker is set, or cards
 * exist. A v2 snapshot taken before activation has neither, and restores as
 * uninitialised, so activation imports it then.
 */
export function reviewsInitialised(db: SqlDb): boolean {
  if (meta.get(db, IMPORT_MARKER_KEY) !== null) return true;
  return (db.get<{ n: number }>('SELECT COUNT(*) AS n FROM review_cards')?.n ?? 0) > 0;
}

/**
 * Idempotent: inserts a legacy-due card for every promoted passage that has
 * none. A missing due_date is due today; a pre-v12 passage (rung NULL) takes
 * its effective rung from its box. `now` is epoch ms, `today` the logical date.
 */
export function importLegacy(db: SqlDb, at: { now: number; today: string }): LegacyImportResult {
  if (!Number.isFinite(at.now)) throw new Error('importLegacy: now must be finite epoch ms');
  if (!ISO_DAY.test(at.today)) throw new Error(`importLegacy: today must be YYYY-MM-DD, got ${JSON.stringify(at.today)}`);

  const missing = db.all<Passage>(
    `SELECT p.* FROM passages p
     WHERE p.promoted_at IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM review_cards c WHERE c.passage_id = p.id)
     ORDER BY p.id`,
  );
  const existing =
    db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM passages p
       WHERE p.promoted_at IS NOT NULL AND EXISTS (SELECT 1 FROM review_cards c WHERE c.passage_id = p.id)`,
    )?.n ?? 0;

  const imported: LegacyImportResult['imported'] = [];
  for (const p of missing) {
    const rung = effectiveRung(p.rung ?? null, p.box);
    const legacy = {
      passage_id: p.id,
      box: p.box,
      due_date: p.due_date ?? null,
      rung: p.rung ?? null,
      effective_rung: rung,
      source: p.source ?? null,
      marked_at: p.marked_at ?? null,
      promoted_at: p.promoted_at,
      held_since: p.held_since ?? null,
      last_grade: p.last_grade ?? null,
    };
    const cardId = allocateReviewCardId(db);
    db.run(
      `INSERT INTO review_cards (card_id, passage_id, revision, mode, state, model_version, card_json, due_ms, due_day,
         paused, buried_until, introduced_day, cohort, rung, legacy_json, created_at, updated_at)
       VALUES (?, ?, 0, 'legacy', NULL, NULL, NULL, NULL, ?, 0, NULL, ?, 'imported', ?, ?, ?, ?)`,
      [cardId, p.id, p.due_date || at.today, at.today, rung, JSON.stringify(legacy), at.now, at.now],
    );
    imported.push({ cardId, passageId: p.id });
  }

  if (meta.get(db, IMPORT_MARKER_KEY) === null) {
    meta.set(db, IMPORT_MARKER_KEY, JSON.stringify({ at: at.now, day: at.today }));
  }
  return { imported, existing };
}

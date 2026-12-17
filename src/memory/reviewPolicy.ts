import { addDays, logicalDate } from '../log/time';
import type { ReviewCardRow } from '../log/types';
import { MAX_RUNG, hintStyle, ladderStep, nextRungForRating, type HintStyle, type LadderStep } from './ladder';
import { clockDay, eligibility, type ReviewClock } from './queue';
import {
  CardState,
  REVIEW_RATINGS,
  SCHEDULER_CONFIG_VERSION,
  type ReviewRating,
  type Scheduler,
  type StoredCard,
  type StoredRevlog,
} from './scheduler';

// Grading and card actions (docs/plans/interface-audit, S07). Pure: each call
// takes the scheduler, a card row and an injected clock, and returns the next
// row for the store (S08) to write. Preview and rating share one path, so the
// interval on a button is exactly what pressing it does at that instant.
//
// - A card with no model (an imported Leitner placeholder or an admitted new
//   card) starts its model at its first real rating, through newCard at that
//   instant: no invented reviews, no fake elapsed time. Its due_day is the
//   first appointment and nothing may rate it earlier.
// - Steps keep their exact instant in due_ms. A review falls on the logical
//   day of FSRS dueAt, at least the next logical day; raw dueAt stays in due_ms.
// - Hint level: Again back one, Hard holds, Good and Easy up one on
//   graduation or a successful review. Full recall shows no masks and leaves
//   the level alone.
// - Bury sets buried_until to the next logical day; pause holds until resume.
//   Neither touches the schedule.

export interface PolicyOptions {
  /** The reader recites the whole passage: masks are bypassed. */
  readonly fullRecall?: boolean;
  /**
   * interface-audit S09: the reader chose, for this one action, to review a
   * card before it is due (a later day, or a learning step still waiting).
   * Never stored as a mode. Paused and buried cards stay out of reach.
   */
  readonly early?: boolean;
}

export interface ReviewChoice {
  readonly rating: ReviewRating;
  readonly card: StoredCard;
  readonly revlog: StoredRevlog;
  readonly state: number;
  /** Raw FSRS dueAt. */
  readonly dueMs: number;
  /** The logical day the card is next eligible by (reviews), or of its step. */
  readonly dueDay: string;
  /** Hint level after this rating. */
  readonly rung: number;
  /** Short interval for the button: '10m', '3d'. */
  readonly label: string;
}

export type ReviewChoices = Record<ReviewRating, ReviewChoice>;

export interface RatingResult {
  readonly rating: ReviewRating;
  /** The row as it was: the store's undo snapshot and history before_json. */
  readonly before: ReviewCardRow;
  /** The row to write; its revision is one higher. */
  readonly row: ReviewCardRow;
  readonly card: StoredCard;
  readonly revlog: StoredRevlog;
}

export interface CardActions {
  readonly reveal: boolean;
  readonly rate: boolean;
  readonly pause: boolean;
  readonly resume: boolean;
  readonly bury: boolean;
  /** Back today, out of turn: only a buried card. */
  readonly unbury: boolean;
  /** Reviewable early, with the reader's explicit intent: a later day or a waiting step. */
  readonly early: boolean;
}

export interface Presentation {
  readonly rung: number;
  readonly step: LadderStep;
  readonly hint: HintStyle;
  /** True when the whole passage is recited: full recall or the top rung. */
  readonly fullRecall: boolean;
}

export function isReviewRating(x: unknown): x is ReviewRating {
  return typeof x === 'string' && (REVIEW_RATINGS as readonly string[]).includes(x);
}

function zoneDay(t: number, clock: ReviewClock): string {
  return clock.timeZone ? logicalDate(t, clock.timeZone) : logicalDate(t);
}

/** A review's logical due day: that of dueAt, never before the next logical day. Steps keep their own day. */
export function reviewDueDay(card: StoredCard, clock: ReviewClock): string {
  const day = zoneDay(card.dueAt, clock);
  if (card.state !== CardState.Review) return day;
  const earliest = addDays(clockDay(clock), 1);
  return day < earliest ? earliest : day;
}

/** Brief interval text: under a minute rounds up to 1m. */
export function intervalLabel(ms: number): string {
  if (!(ms > 0)) return 'Now';
  if (ms >= 86_400_000) return `${Math.round(ms / 86_400_000)}d`;
  if (ms >= 3_600_000) return `${Math.ceil(ms / 3_600_000)}h`;
  return `${Math.ceil(ms / 60_000)}m`;
}

const rungOf = (row: ReviewCardRow) => (row.rung === null ? 1 : row.rung);

/** What the reader sees for this card: the existing cloze ladder, or the whole passage. */
export function presentation(row: ReviewCardRow, opts: PolicyOptions = {}): Presentation {
  const rung = Math.min(MAX_RUNG, Math.max(1, Math.round(rungOf(row) || 1)));
  if (opts.fullRecall) return { rung, step: 4, hint: 'none', fullRecall: true };
  const step = ladderStep(rung);
  return { rung, step, hint: hintStyle(rung), fullRecall: step === 4 };
}

/** The hint level after `rating`, given the card's next state. */
export function advanceHint(row: ReviewCardRow, rating: ReviewRating, nextState: number, opts: PolicyOptions = {}): number {
  const rung = presentation(row).rung;
  if (opts.fullRecall) return rung;
  return nextRungForRating(rung, rating, nextState === CardState.Review);
}

/**
 * The card's scheduler model: parsed and checked, or a fresh one at `now`
 * when it has none. Throws on a damaged or foreign payload (fail closed).
 */
export function modelCard(scheduler: Scheduler, row: ReviewCardRow, now: number): StoredCard {
  if (row.card_json === null) return scheduler.newCard(String(row.card_id), now);
  const card = JSON.parse(row.card_json) as StoredCard;
  if (!card || typeof card !== 'object') throw new Error(`review: card ${row.card_id} has no model`);
  if (card.cardId !== String(row.card_id)) {
    throw new Error(`review: card id ${row.card_id} carries the model of card id ${card.cardId}`);
  }
  if (card.configVersion !== SCHEDULER_CONFIG_VERSION) {
    throw new Error(`review: card ${row.card_id} has config version ${card.configVersion}`);
  }
  return card;
}

function choiceFrom(
  row: ReviewCardRow,
  rating: ReviewRating,
  card: StoredCard,
  revlog: StoredRevlog,
  clock: ReviewClock,
  opts: PolicyOptions,
): ReviewChoice {
  const dueDay = reviewDueDay(card, clock);
  const label =
    card.state === CardState.Review
      ? `${Math.round((Date.parse(`${dueDay}T00:00:00Z`) - Date.parse(`${clockDay(clock)}T00:00:00Z`)) / 86_400_000)}d`
      : intervalLabel(card.dueAt - clock.now);
  return {
    rating,
    card,
    revlog,
    state: card.state,
    dueMs: card.dueAt,
    dueDay,
    rung: advanceHint(row, rating, card.state, opts),
    label,
  };
}

/** All four choices as they stand at `clock.now`. */
export function previewChoices(
  scheduler: Scheduler,
  row: ReviewCardRow,
  clock: ReviewClock,
  opts: PolicyOptions = {},
): ReviewChoices {
  const preview = scheduler.preview(modelCard(scheduler, row, clock.now), clock.now);
  const out = {} as Record<ReviewRating, ReviewChoice>;
  for (const rating of REVIEW_RATINGS) {
    out[rating] = choiceFrom(row, rating, preview[rating].card, preview[rating].revlog, clock, opts);
  }
  return out;
}

/** True when any button would now do something other than what it showed. */
export function choicesChanged(shown: ReviewChoices, current: ReviewChoices): boolean {
  return REVIEW_RATINGS.some(
    (r) =>
      shown[r].dueMs !== current[r].dueMs ||
      shown[r].dueDay !== current[r].dueDay ||
      shown[r].state !== current[r].state ||
      shown[r].rung !== current[r].rung,
  );
}

function refuse(action: string, row: ReviewCardRow): never {
  throw new Error(`review: ${action} is not available for card ${row.card_id}`);
}

/** Which actions the card allows at `clock`. Rating needs the card to be ready now. */
export function cardActions(row: ReviewCardRow, clock: ReviewClock): CardActions {
  const e = eligibility(row, clock);
  return {
    reveal: e === 'ready',
    rate: e === 'ready',
    pause: e !== 'paused',
    resume: e === 'paused',
    bury: e === 'ready' || e === 'waiting',
    unbury: e === 'buried',
    early: e === 'scheduled' || e === 'waiting',
  };
}

/** Ready now, or (with the explicit early intent) reviewable early. */
export function rateable(row: ReviewCardRow, clock: ReviewClock, opts: PolicyOptions = {}): boolean {
  const e = eligibility(row, clock);
  return e === 'ready' || (opts.early === true && (e === 'scheduled' || e === 'waiting'));
}

/** Applies one of the four ratings to a ready card. The old three grades never reach here. */
export function applyRating(
  scheduler: Scheduler,
  row: ReviewCardRow,
  rating: ReviewRating,
  clock: ReviewClock,
  opts: PolicyOptions = {},
): RatingResult {
  if (!isReviewRating(rating)) throw new Error(`review: ${JSON.stringify(rating)} is not a rating`);
  if (!rateable(row, clock, opts)) throw new Error(`review: card ${row.card_id} is not ready`);
  const { card, revlog } = scheduler.grade(modelCard(scheduler, row, clock.now), rating, clock.now);
  const choice = choiceFrom(row, rating, card, revlog, clock, opts);
  const next: ReviewCardRow = {
    ...row,
    revision: row.revision + 1,
    mode: 'fsrs',
    state: card.state,
    model_version: card.configVersion,
    card_json: JSON.stringify(card),
    due_ms: card.dueAt,
    due_day: choice.dueDay,
    buried_until: null,
    rung: choice.rung,
    updated_at: clock.now,
  };
  return { rating, before: row, row: next, card, revlog };
}

/** Pause: out of the queue until resumed; schedule untouched. */
export function suspend(row: ReviewCardRow, clock: ReviewClock): ReviewCardRow {
  if (!cardActions(row, clock).pause) refuse('pause', row);
  return { ...row, paused: 1, revision: row.revision + 1, updated_at: clock.now };
}

export function resume(row: ReviewCardRow, clock: ReviewClock): ReviewCardRow {
  if (!cardActions(row, clock).resume) refuse('resume', row);
  return { ...row, paused: 0, revision: row.revision + 1, updated_at: clock.now };
}

/** Unbury: back in today's queue; schedule untouched. */
export function unbury(row: ReviewCardRow, clock: ReviewClock): ReviewCardRow {
  if (!cardActions(row, clock).unbury) refuse('unbury', row);
  return { ...row, buried_until: null, revision: row.revision + 1, updated_at: clock.now };
}

/** Bury: out until the next logical day; schedule untouched. */
export function bury(row: ReviewCardRow, clock: ReviewClock): ReviewCardRow {
  if (!cardActions(row, clock).bury) refuse('bury', row);
  return {
    ...row,
    buried_until: addDays(clockDay(clock), 1),
    revision: row.revision + 1,
    updated_at: clock.now,
  };
}

/**
 * A newly admitted card: unrated, no model, ready today. Its model starts at
 * the first real rating. The id comes from allocateReviewCardId.
 */
export function admitCard(args: {
  cardId: number;
  passageId: number;
  clock: ReviewClock;
  rung?: number | null;
}): ReviewCardRow {
  const day = clockDay(args.clock);
  return {
    card_id: args.cardId,
    passage_id: args.passageId,
    revision: 0,
    mode: 'fsrs',
    state: CardState.New,
    model_version: null,
    card_json: null,
    due_ms: null,
    due_day: day,
    paused: 0,
    buried_until: null,
    introduced_day: day,
    cohort: 'new',
    rung: args.rung ?? 1,
    legacy_json: null,
    created_at: args.clock.now,
    updated_at: args.clock.now,
  };
}

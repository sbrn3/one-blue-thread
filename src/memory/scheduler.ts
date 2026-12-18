import {
  DefaultScheduler,
  Rating,
  State,
  type DefaultSchedulerCard,
  type DefaultSchedulerCardInput,
  type DefaultSchedulerRevlog,
} from 'ts-fsrs';

// FSRS adapter: the only module that touches ts-fsrs. Everything here is
// pure: every call names its own `now` (epoch ms), nothing reads the
// clock, the trial seed or any randomness, and inputs are never mutated.
// Fuzz is off and every card gets an explicit cardId, so the library never
// reaches for crypto (absent on Hermes) or its unseeded random fallback.
// Not wired into production yet: S04 is the first consumer.

/** The pinned scheduler. Changing any value means a new SCHEDULER_CONFIG_VERSION. */
export const SCHEDULER_CONFIG = {
  version: 'FSRS-7',
  desiredRetention: 0.9,
  learningSteps: ['1m', '10m'],
  relearningSteps: ['10m'],
  allowModelOverride: false,
  enableFuzz: false,
} as const;

/** Stamped on every stored card and revlog, so a later config change can be detected. */
export const SCHEDULER_CONFIG_VERSION = 'fsrs-7/preset/r0.90/l1m,10m/rl10m/v1';

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';
export const REVIEW_RATINGS: readonly ReviewRating[] = ['again', 'hard', 'good', 'easy'];

/** Card states, as stored: New 0, Learning 1, Review 2, Relearning 3. */
export const CardState = State;

const TO_LIBRARY = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
} as const satisfies Record<ReviewRating, number>;

const FROM_LIBRARY: Record<number, ReviewRating> = {
  [Rating.Again]: 'again',
  [Rating.Hard]: 'hard',
  [Rating.Good]: 'good',
  [Rating.Easy]: 'easy',
};

type LibCard = DefaultSchedulerCard;
type LibRevlog = DefaultSchedulerRevlog;
type LibScheduler = Awaited<ReturnType<typeof DefaultScheduler<'FSRS-7'>>>;

/** The complete library card with dates as epoch ms: plain JSON, lossless. */
export type StoredCard = Omit<LibCard, 'dueAt' | 'lastReviewAt' | 'cardId'> & {
  readonly configVersion: string;
  readonly cardId: string;
  readonly dueAt: number;
  readonly lastReviewAt: number | null;
};

/** The complete library revlog with dates as epoch ms and the rating translated. */
export type StoredRevlog = Omit<LibRevlog, 'dueAt' | 'lastReviewAt' | 'reviewTime' | 'rating' | 'cardId'> & {
  readonly configVersion: string;
  readonly cardId: string;
  readonly rating: ReviewRating;
  readonly reviewTime: number;
  readonly dueAt: number;
  readonly lastReviewAt: number | null;
};

export interface GradeResult {
  readonly card: StoredCard;
  readonly revlog: StoredRevlog;
}

export interface Scheduler {
  newCard(cardId: string, now: number): StoredCard;
  /** What each rating would do. Each entry equals grade(card, rating, now). */
  preview(card: StoredCard, now: number): Record<ReviewRating, GradeResult>;
  grade(card: StoredCard, rating: ReviewRating, now: number): GradeResult;
}

export type SchedulerFactory = (config: typeof SCHEDULER_CONFIG) => Promise<LibScheduler>;

function instant(ms: number, field: string): Date {
  if (!Number.isFinite(ms)) throw new Error(`scheduler: ${field} must be finite epoch ms`);
  return new Date(ms);
}

const epoch = (d: Date | null): number | null => (d === null ? null : d.getTime());

function store(card: LibCard): StoredCard {
  return {
    ...card,
    configVersion: SCHEDULER_CONFIG_VERSION,
    cardId: String(card.cardId),
    dueAt: card.dueAt.getTime(),
    lastReviewAt: epoch(card.lastReviewAt),
  };
}

function storeRevlog(revlog: LibRevlog): StoredRevlog {
  const rating = FROM_LIBRARY[revlog.rating];
  if (!rating) throw new Error(`scheduler: unexpected rating ${revlog.rating}`);
  return {
    ...revlog,
    configVersion: SCHEDULER_CONFIG_VERSION,
    cardId: String(revlog.cardId),
    rating,
    reviewTime: revlog.reviewTime.getTime(),
    dueAt: revlog.dueAt.getTime(),
    lastReviewAt: epoch(revlog.lastReviewAt),
  };
}

function revive(card: StoredCard): DefaultSchedulerCardInput {
  const { configVersion, dueAt, lastReviewAt, ...rest } = card;
  if (configVersion !== SCHEDULER_CONFIG_VERSION) {
    throw new Error(`scheduler: card ${card.cardId} has config version ${configVersion}`);
  }
  return {
    ...rest,
    dueAt: instant(dueAt, 'dueAt'),
    lastReviewAt: lastReviewAt === null ? null : instant(lastReviewAt, 'lastReviewAt'),
  };
}

function wrap(lib: LibScheduler): Scheduler {
  return {
    newCard(cardId, now) {
      if (!cardId) throw new Error('scheduler: newCard needs a stable cardId');
      return store(lib.newCard({ now: instant(now, 'now'), cardId }));
    },
    preview(card, now) {
      const at = instant(now, 'now');
      const out: Partial<Record<ReviewRating, GradeResult>> = {};
      for (const item of lib.preview({ card: revive(card), now: at })) {
        const rating = FROM_LIBRARY[item.grade];
        if (!rating) throw new Error(`scheduler: unexpected preview grade ${item.grade}`);
        out[rating] = { card: store(item.card), revlog: storeRevlog(item.revlog) };
      }
      for (const rating of REVIEW_RATINGS) {
        if (!out[rating]) throw new Error(`scheduler: preview lacks ${rating}`);
      }
      return out as Record<ReviewRating, GradeResult>;
    },
    grade(card, rating, now) {
      const result = lib.review({ card: revive(card), grade: TO_LIBRARY[rating], now: instant(now, 'now') });
      return { card: store(result.card), revlog: storeRevlog(result.revlog) };
    },
  };
}

/**
 * A loader around the async library factory (it lazy-loads the model
 * module). One shared promise; a failed load clears it so the next call retries.
 */
export function createScheduler(
  factory: SchedulerFactory = (config) => DefaultScheduler(config),
): () => Promise<Scheduler> {
  let pending: Promise<Scheduler> | null = null;
  return () => {
    if (!pending) {
      const attempt = factory(SCHEDULER_CONFIG).then(wrap);
      pending = attempt;
      attempt.catch(() => {
        if (pending === attempt) pending = null;
      });
    }
    return pending;
  };
}

/** The app-wide scheduler. */
export const getScheduler = createScheduler();

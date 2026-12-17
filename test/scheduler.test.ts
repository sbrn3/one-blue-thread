import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CardState,
  REVIEW_RATINGS,
  SCHEDULER_CONFIG,
  SCHEDULER_CONFIG_VERSION,
  createScheduler,
  getScheduler,
  type Scheduler,
  type StoredCard,
} from '../src/memory/scheduler';

// The clock is always injected: every call names its own `now`.
const T0 = Date.UTC(2026, 6, 14, 9, 0, 0);
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/** A card walked through a fixed history of (rating, minutes after T0) steps. */
function walk(s: Scheduler, steps: [(typeof REVIEW_RATINGS)[number], number][], id = 'john-3-16'): StoredCard {
  let card = s.newCard(id, T0);
  for (const [rating, at] of steps) card = s.grade(card, rating, T0 + at * MIN).card;
  return card;
}

afterEach(() => vi.restoreAllMocks());

describe('FSRS adapter (src/memory/scheduler)', () => {
  it('pins FSRS-7 at 0.90 retention, 1m/10m learning, 10m relearning, no fuzz, no override', () => {
    expect(SCHEDULER_CONFIG).toEqual({
      version: 'FSRS-7',
      desiredRetention: 0.9,
      learningSteps: ['1m', '10m'],
      relearningSteps: ['10m'],
      allowModelOverride: false,
      enableFuzz: false,
    });
    expect(REVIEW_RATINGS).toEqual(['again', 'hard', 'good', 'easy']);
  });

  it('a new card is due now, carries its stable id and config version, and stores epoch ms', async () => {
    const s = await getScheduler();
    const card = s.newCard('john-3-16', T0);
    expect(card.cardId).toBe('john-3-16');
    expect(card.configVersion).toBe(SCHEDULER_CONFIG_VERSION);
    expect(card.dueAt).toBe(T0);
    expect(card.lastReviewAt).toBeNull();
    expect(card.state).toBe(CardState.New);
    expect(() => s.newCard('', T0)).toThrow();
  });

  it('learning steps follow the pinned config: again → 1m, good → 10m', async () => {
    const s = await getScheduler();
    const card = s.newCard('p', T0);
    expect(s.grade(card, 'again', T0).card.dueAt).toBe(T0 + 1 * MIN);
    expect(s.grade(card, 'good', T0).card.dueAt).toBe(T0 + 10 * MIN);
  });

  it('preview matches the actual grade for every state and every rating', async () => {
    const s = await getScheduler();
    const cards: StoredCard[] = [
      s.newCard('p', T0), // New
      walk(s, [['again', 0]]), // Learning
      walk(s, [['easy', 0]]), // Review
      walk(s, [['easy', 0], ['again', 4 * DAY / MIN]]), // Relearning
    ];
    expect(cards.map((c) => c.state)).toEqual([
      CardState.New,
      CardState.Learning,
      CardState.Review,
      CardState.Relearning,
    ]);
    for (const card of cards) {
      const now = Math.max(card.dueAt, T0) + 5 * MIN;
      const preview = s.preview(card, now);
      expect(Object.keys(preview).sort()).toEqual([...REVIEW_RATINGS].sort());
      for (const rating of REVIEW_RATINGS) {
        expect(preview[rating]).toEqual(s.grade(card, rating, now));
        expect(preview[rating].revlog.rating).toBe(rating);
      }
    }
  });

  it('a lapse after graduation moves to Relearning with a 10-minute step', async () => {
    const s = await getScheduler();
    const graduated = walk(s, [['easy', 0]]);
    expect(graduated.state).toBe(CardState.Review);
    const now = graduated.dueAt;
    const { card, revlog } = s.grade(graduated, 'again', now);
    expect(card.state).toBe(CardState.Relearning);
    expect(card.dueAt).toBe(now + 10 * MIN);
    expect(card.lapses).toBe(graduated.lapses + 1);
    expect(revlog.reviewTime).toBe(now);
    expect(revlog.state).toBe(CardState.Review);
  });

  it('different histories lead to different schedules', async () => {
    const s = await getScheduler();
    const easy = walk(s, [['easy', 0]]);
    const hard = walk(s, [['good', 0], ['good', 10], ['hard', 2 * DAY / MIN]]);
    expect(easy.stability).not.toBe(hard.stability);
    expect(easy.dueAt).not.toBe(hard.dueAt);
  });

  it('serialises to plain JSON and resumes losslessly', async () => {
    const s = await getScheduler();
    const card = walk(s, [['good', 0], ['good', 10]]);
    const resumed = JSON.parse(JSON.stringify(card)) as StoredCard;
    expect(resumed).toEqual(card);
    expect(typeof resumed.dueAt).toBe('number');
    const now = card.dueAt + DAY;
    const direct = s.grade(card, 'good', now);
    expect(s.grade(resumed, 'good', now)).toEqual(direct);
    expect(JSON.parse(JSON.stringify(direct))).toEqual(direct);
  });

  it('rejects a card scheduled under another config version or with a bad date', async () => {
    const s = await getScheduler();
    const card = s.newCard('p', T0);
    expect(() => s.grade({ ...card, configVersion: 'other' }, 'good', T0)).toThrow(/config version/);
    expect(() => s.grade({ ...card, dueAt: Number.NaN }, 'good', T0)).toThrow();
    expect(() => s.grade(card, 'good', Number.NaN)).toThrow();
  });

  it('is pure and repeatable: frozen inputs, fresh instances, no Math.random', async () => {
    const random = vi.spyOn(Math, 'random');
    const a = await createScheduler()();
    const b = await createScheduler()();
    const card = deepFreeze(walk(a, [['good', 0], ['good', 10]]));
    const frozen = JSON.stringify(card);
    const now = card.dueAt + 3 * DAY;
    expect(a.grade(card, 'hard', now)).toEqual(b.grade(card, 'hard', now));
    expect(a.preview(card, now)).toEqual(b.preview(card, now));
    expect(JSON.stringify(card)).toBe(frozen);
    expect(walk(a, [['again', 0]], 'x')).toEqual(walk(b, [['again', 0]], 'x'));
    expect(random).not.toHaveBeenCalled();
  });

  it('loads the library once, shares the promise, and retries after a failed load', async () => {
    const real = await createScheduler()();
    expect(real).toBeTruthy();
    let calls = 0;
    const load = createScheduler(async (config) => {
      calls += 1;
      if (calls === 1) throw new Error('model chunk failed');
      const { DefaultScheduler } = await import('ts-fsrs');
      return DefaultScheduler(config);
    });
    await expect(load()).rejects.toThrow('model chunk failed');
    const [x, y] = await Promise.all([load(), load()]);
    expect(x).toBe(y);
    expect(await load()).toBe(x);
    expect(calls).toBe(2);
  });
});

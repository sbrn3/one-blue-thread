import { describe, expect, it } from 'vitest';
import type { ReviewCardRow } from '../src/log/types';
import { deriveQueue, type ReviewClock } from '../src/memory/queue';
import {
  admitCard,
  applyRating,
  bury,
  cardActions,
  choicesChanged,
  intervalLabel,
  presentation,
  previewChoices,
  resume,
  reviewDueDay,
  suspend,
  unbury,
} from '../src/memory/reviewPolicy';
import {
  CardState,
  REVIEW_RATINGS,
  SCHEDULER_CONFIG_VERSION,
  getScheduler,
  type StoredCard,
} from '../src/memory/scheduler';

// Grading policy (docs/plans/interface-audit, S07): the same scheduler call
// both previews and applies a rating, at the same instant, exactly.
const NY = 'America/New_York';
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const T = Date.UTC(2026, 6, 14, 13, 0); // 09:00 EDT, logical 2026-07-14
const NEXT_DAY = Date.UTC(2026, 6, 15, 8, 0); // 04:00 EDT on the 15th
const at = (now: number): ReviewClock => ({ now, timeZone: NY });

function legacyRow(over: Partial<ReviewCardRow> = {}): ReviewCardRow {
  return {
    card_id: 7,
    passage_id: 70,
    revision: 0,
    mode: 'legacy',
    state: null,
    model_version: null,
    card_json: null,
    due_ms: null,
    due_day: '2026-07-12',
    paused: 0,
    buried_until: null,
    introduced_day: '2026-07-01',
    cohort: 'imported',
    rung: 5,
    legacy_json: '{"box":4}',
    created_at: T - 13 * DAY,
    updated_at: T - 13 * DAY,
    ...over,
  };
}

describe('previews and ratings', () => {
  it('a newly admitted card is unrated, due today, and has no model yet', () => {
    const row = admitCard({ cardId: 12, passageId: 3, clock: at(T) });
    expect(row).toMatchObject({
      card_id: 12,
      passage_id: 3,
      mode: 'fsrs',
      state: CardState.New,
      card_json: null,
      due_ms: null,
      due_day: '2026-07-14',
      introduced_day: '2026-07-14',
      cohort: 'new',
      rung: 1,
      paused: 0,
      revision: 0,
    });
    expect(deriveQueue([row], at(T)).ids).toEqual([12]);
  });

  it('previews all four ratings with the exact instants the rating then applies', async () => {
    const s = await getScheduler();
    const row = admitCard({ cardId: 12, passageId: 3, clock: at(T) });
    const choices = previewChoices(s, row, at(T));
    expect(Object.keys(choices).sort()).toEqual([...REVIEW_RATINGS].sort());
    expect(choices.again).toMatchObject({ dueMs: T + MIN, dueDay: '2026-07-14', state: CardState.Learning, label: '1m' });
    expect(choices.good).toMatchObject({ dueMs: T + 10 * MIN, state: CardState.Learning, label: '10m' });
    expect(choices.easy.state).toBe(CardState.Review);
    expect(choices.easy.dueDay > '2026-07-14').toBe(true);
    const fromNew = s.newCard('12', T);
    for (const rating of REVIEW_RATINGS) {
      const applied = applyRating(s, row, rating, at(T));
      expect(applied.card).toEqual(s.grade(fromNew, rating, T).card);
      expect(applied.card).toEqual(choices[rating].card);
      expect(applied.revlog).toEqual(choices[rating].revlog);
      expect(applied.row.due_ms).toBe(choices[rating].dueMs);
      expect(applied.row.due_day).toBe(choices[rating].dueDay);
      expect(applied.row.rung).toBe(choices[rating].rung);
    }
  });

  it("a legacy card's first answer starts its model at that instant, with no invented history", async () => {
    const s = await getScheduler();
    const row = legacyRow();
    const { row: next, card, revlog, before } = applyRating(s, row, 'good', at(T));
    expect(before).toBe(row);
    expect(card).toEqual(s.grade(s.newCard('7', T), 'good', T).card);
    expect(card).toMatchObject({ reps: 1, lapses: 0, cardId: '7' });
    expect(revlog).toMatchObject({ rating: 'good', state: CardState.New, lastReviewAt: null, reviewTime: T });
    expect(next).toMatchObject({
      mode: 'fsrs',
      state: CardState.Learning,
      model_version: SCHEDULER_CONFIG_VERSION,
      due_ms: T + 10 * MIN,
      due_day: '2026-07-14',
      revision: 1,
      updated_at: T,
      legacy_json: row.legacy_json,
      cohort: 'imported',
      passage_id: 70,
    });
    expect(JSON.parse(next.card_json!)).toEqual(card);
  });

  it('protects the first appointment: a legacy card is not rateable before its due day', async () => {
    const s = await getScheduler();
    const early = legacyRow({ due_day: '2026-07-15' });
    expect(cardActions(early, at(T)).rate).toBe(false);
    expect(() => applyRating(s, early, 'good', at(T))).toThrow(/not ready/);
    expect(applyRating(s, early, 'good', at(NEXT_DAY)).card.reps).toBe(1);
  });

  it('never accepts the old three grades', async () => {
    const s = await getScheduler();
    for (const old of ['held', 'partial', 'lost']) {
      expect(() => applyRating(s, legacyRow(), old as never, at(T))).toThrow(/rating/);
    }
  });

  it('a lapse relearns ten minutes later, the same day, one hint level back', async () => {
    const s = await getScheduler();
    const graduated = applyRating(s, legacyRow({ rung: 4 }), 'easy', at(T)).row;
    expect(graduated.state).toBe(CardState.Review);
    const due = graduated.due_ms!;
    const dueAt = Math.max(due, Date.parse(`${graduated.due_day}T12:00:00Z`));
    const lapse = applyRating(s, graduated, 'again', at(dueAt));
    expect(lapse.row).toMatchObject({ state: CardState.Relearning, due_ms: dueAt + 10 * MIN, rung: 4 });
    expect(lapse.card.lapses).toBe(1);
    expect(deriveQueue([lapse.row], at(dueAt + 10 * MIN - 1)).status).toBe('waiting');
    expect(deriveQueue([lapse.row], at(dueAt + 10 * MIN)).ids).toEqual([7]);
  });

  it('refuses a corrupt or mismatched model payload rather than guessing', async () => {
    const s = await getScheduler();
    const good = applyRating(s, legacyRow(), 'again', at(T)).row;
    expect(() => applyRating(s, { ...good, card_json: '{oops' }, 'good', at(T + HOUR))).toThrow();
    const other = JSON.stringify({ ...(JSON.parse(good.card_json!) as StoredCard), cardId: '8' });
    expect(() => applyRating(s, { ...good, card_json: other }, 'good', at(T + HOUR))).toThrow(/card id/);
    const stale = JSON.stringify({ ...(JSON.parse(good.card_json!) as StoredCard), configVersion: 'old' });
    expect(() => applyRating(s, { ...good, card_json: stale }, 'good', at(T + HOUR))).toThrow();
  });

  it('reports when the choices on screen have gone stale', async () => {
    const s = await getScheduler();
    const row = applyRating(s, legacyRow(), 'easy', at(T)).row;
    const due = Date.parse(`${row.due_day}T14:00:00Z`);
    const shown = previewChoices(s, row, at(due));
    expect(choicesChanged(shown, previewChoices(s, row, at(due)))).toBe(false);
    expect(choicesChanged(shown, previewChoices(s, row, at(due + 5 * DAY)))).toBe(true);
  });
});

describe('due days and labels', () => {
  const card = (state: number, dueAt: number) => ({ state, dueAt }) as unknown as StoredCard;

  it('a review falls on the logical day of its due instant, at least the next day', () => {
    expect(reviewDueDay(card(CardState.Review, T + 2 * HOUR), at(T))).toBe('2026-07-15');
    expect(reviewDueDay(card(CardState.Review, T + 3 * DAY), at(T))).toBe('2026-07-17');
    // Rated at 02:00 (still the 13th): a due at 03:00 on the 15th counts for the 14th.
    const late = Date.UTC(2026, 6, 14, 6, 0);
    expect(reviewDueDay(card(CardState.Review, late + DAY + HOUR), at(late))).toBe('2026-07-14');
    expect(reviewDueDay(card(CardState.Learning, T + 10 * MIN), at(T))).toBe('2026-07-14');
  });

  it('labels intervals briefly', () => {
    expect([0, 30_000, MIN, 10 * MIN, 2 * HOUR, 3 * DAY].map(intervalLabel)).toEqual(['Now', '1m', '1m', '10m', '2h', '3d']);
  });
});

describe('hint levels and full recall', () => {
  it('hard holds, again steps back, good and easy advance only on graduation or a successful review', async () => {
    const s = await getScheduler();
    let row = admitCard({ cardId: 1, passageId: 1, clock: at(T), rung: 3 });
    row = applyRating(s, row, 'good', at(T)).row; // first step: still learning
    expect(row.rung).toBe(3);
    row = applyRating(s, row, 'again', at(T + 10 * MIN)).row;
    expect(row.rung).toBe(2);
    row = applyRating(s, row, 'hard', at(row.due_ms!)).row;
    expect(row.rung).toBe(2);
    let now = row.due_ms!;
    while (row.state !== CardState.Review) {
      row = applyRating(s, row, 'good', at(now)).row;
      now = Math.max(row.due_ms!, now);
    }
    expect(row.rung).toBe(3); // graduation
    const reviewAt = Date.parse(`${row.due_day}T14:00:00Z`);
    const hard = applyRating(s, row, 'hard', at(reviewAt)).row;
    expect(hard.rung).toBe(3);
    expect(applyRating(s, row, 'good', at(reviewAt)).row.rung).toBe(4); // successful review
    const easy = admitCard({ cardId: 2, passageId: 2, clock: at(T), rung: 7 });
    expect(applyRating(s, easy, 'easy', at(T)).row.rung).toBe(7); // capped
  });

  it('keeps the existing masks per rung; full recall shows no masks and leaves the level alone', async () => {
    const s = await getScheduler();
    const row = legacyRow({ rung: 3 });
    expect(presentation(row)).toEqual({ rung: 3, step: 2, hint: 'stub', fullRecall: false });
    expect(presentation({ ...row, rung: 7 })).toEqual({ rung: 7, step: 4, hint: 'none', fullRecall: true });
    expect(presentation({ ...row, rung: null })).toMatchObject({ rung: 1, step: 1 });
    expect(presentation(row, { fullRecall: true })).toEqual({ rung: 3, step: 4, hint: 'none', fullRecall: true });
    expect(applyRating(s, row, 'easy', at(T), { fullRecall: true }).row.rung).toBe(3);
    expect(previewChoices(s, row, at(T), { fullRecall: true }).again.rung).toBe(3);
  });
});

describe('pause, resume and bury', () => {
  it('pause holds the card out until resumed, without touching its schedule', () => {
    const row = legacyRow();
    const paused = suspend(row, at(T));
    expect(paused).toEqual({ ...row, paused: 1, revision: 1, updated_at: T });
    expect(deriveQueue([paused], at(T + 30 * DAY)).ids).toEqual([]);
    const back = resume(paused, at(T + HOUR));
    expect(back).toEqual({ ...row, revision: 2, updated_at: T + HOUR });
    expect(deriveQueue([back], at(T + HOUR)).ids).toEqual([7]);
  });

  it('bury sets the card aside until the next logical day, schedule untouched', () => {
    const row = legacyRow();
    const buried = bury(row, at(T));
    expect(buried).toEqual({ ...row, buried_until: '2026-07-15', revision: 1, updated_at: T });
    expect(deriveQueue([buried], at(NEXT_DAY - 1)).ids).toEqual([]);
    expect(deriveQueue([buried], at(NEXT_DAY)).ids).toEqual([7]);
  });

  it('offers only the actions that make sense, and refuses the rest', async () => {
    const s = await getScheduler();
    expect(cardActions(legacyRow(), at(T))).toEqual({ reveal: true, rate: true, pause: true, resume: false, bury: true, unbury: false, early: false });
    const paused = suspend(legacyRow(), at(T));
    expect(cardActions(paused, at(T))).toEqual({ reveal: false, rate: false, pause: false, resume: true, bury: false, unbury: false, early: false });
    expect(() => suspend(paused, at(T))).toThrow(/not available/);
    expect(() => bury(paused, at(T))).toThrow(/not available/);
    expect(() => applyRating(s, paused, 'good', at(T))).toThrow(/not ready/);
    expect(() => resume(legacyRow(), at(T))).toThrow(/not available/);
    const buried = bury(legacyRow(), at(T));
    expect(cardActions(buried, at(T))).toEqual({ reveal: false, rate: false, pause: true, resume: false, bury: false, unbury: true, early: false });
    const stepping = applyRating(s, legacyRow(), 'good', at(T)).row;
    expect(cardActions(stepping, at(T + MIN))).toEqual({ reveal: false, rate: false, pause: true, resume: false, bury: true, unbury: false, early: true });
    const future = legacyRow({ due_day: '2026-07-20' });
    expect(cardActions(future, at(T))).toMatchObject({ rate: false, bury: false, pause: true, early: true });
  });

  // interface-audit S09: unbury and explicit early review.
  it('unbury brings a buried card back today with its schedule untouched, and refuses any other card', () => {
    const row = legacyRow();
    const buried = bury(row, at(T));
    const back = unbury(buried, at(T));
    expect(back).toEqual({ ...buried, buried_until: null, revision: buried.revision + 1, updated_at: T });
    expect(deriveQueue([back], at(T)).ids).toEqual([row.card_id]);
    expect(() => unbury(row, at(T))).toThrow(/not available/);
  });

  it('rates a card that is not yet due only with the explicit early intent', async () => {
    const s = await getScheduler();
    const future = legacyRow({ due_day: '2026-07-20' });
    expect(() => applyRating(s, future, 'good', at(T))).toThrow(/not ready/);
    const early = applyRating(s, future, 'good', at(T), { early: true });
    expect(early.row.revision).toBe(future.revision + 1);
    expect(early.row.mode).toBe('fsrs');
    const stepping = applyRating(s, legacyRow(), 'good', at(T)).row;
    expect(() => applyRating(s, stepping, 'good', at(T + MIN))).toThrow(/not ready/);
    expect(applyRating(s, stepping, 'good', at(T + MIN), { early: true }).row.revision).toBe(stepping.revision + 1);
    // Early never reaches a paused or buried card.
    expect(() => applyRating(s, suspend(future, at(T)), 'good', at(T), { early: true })).toThrow(/not ready/);
    expect(() => applyRating(s, bury(legacyRow(), at(T)), 'good', at(T), { early: true })).toThrow(/not ready/);
  });
});

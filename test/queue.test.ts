import { describe, expect, it } from 'vitest';
import { logicalDate } from '../src/log/time';
import type { ReviewCardRow } from '../src/log/types';
import {
  deriveQueue,
  effectiveDay,
  eligibility,
  nextDayStart,
  nextWake,
  parseSession,
  planAdmission,
  recallBatchSize,
  revalidate,
  toSessionRow,
  withAdmission,
  type QueueSession,
  type ReviewClock,
} from '../src/memory/queue';

// Queue order, waits and counts (docs/plans/interface-audit, S07). Pure: every
// call names its own clock; the logical day always comes from src/log/time.
const NY = 'America/New_York';
const TOKYO = 'Asia/Tokyo';
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** 09:00 EDT on 2026-07-14: logical day 2026-07-14. */
const T = Date.UTC(2026, 6, 14, 13, 0);
/** 04:00 EDT on 2026-07-15: the first instant of logical day 2026-07-15. */
const NEXT_DAY = Date.UTC(2026, 6, 15, 8, 0);

const at = (now: number, extra: Partial<ReviewClock> = {}): ReviewClock => ({ now, timeZone: NY, ...extra });

function base(card_id: number, over: Partial<ReviewCardRow>): ReviewCardRow {
  return {
    card_id,
    passage_id: 100 + card_id,
    revision: 1,
    mode: 'fsrs',
    state: null,
    model_version: null,
    card_json: null,
    due_ms: null,
    due_day: '2026-07-14',
    paused: 0,
    buried_until: null,
    introduced_day: '2026-07-01',
    cohort: 'new',
    rung: 1,
    legacy_json: null,
    created_at: T - 30 * DAY,
    updated_at: T - DAY,
    ...over,
  };
}
/** An imported Leitner placeholder: due by day, no model yet. */
const legacy = (id: number, due_day: string, over: Partial<ReviewCardRow> = {}) =>
  base(id, { mode: 'legacy', cohort: 'imported', due_day, legacy_json: '{}', ...over });
/** An admitted, never-rated card. */
const fresh = (id: number, over: Partial<ReviewCardRow> = {}) => base(id, { state: 0, ...over });
/** A scheduled card; only the queue-relevant columns matter here. */
const fsrs = (id: number, state: 1 | 2 | 3, due_ms: number, due_day: string, over: Partial<ReviewCardRow> = {}) =>
  base(id, { state, due_ms, due_day, card_json: '{}', model_version: 'v', ...over });

describe('queue order', () => {
  it('ready learning and relearning first, due reviews (imported included) second, admitted new last', () => {
    const cards = [
      fresh(9),
      fsrs(5, 2, T - 2 * DAY, '2026-07-12'),
      legacy(7, '2026-07-10'),
      fsrs(3, 3, T - 5 * MIN, '2026-07-14'),
      fresh(2),
      fsrs(8, 1, T - 20 * MIN, '2026-07-14'),
    ];
    const view = deriveQueue(cards, at(T));
    expect(view.ids).toEqual([8, 3, 7, 5, 2, 9]);
    expect(view.counts).toMatchObject({ learning: 2, review: 2, new: 2, waiting: 0 });
    expect(view.status).toBe('ready');
    expect(deriveQueue([...cards].reverse(), at(T)).ids).toEqual(view.ids);
  });

  it('breaks tied instants and tied days by card id, whatever the input order', () => {
    const cards = [
      fsrs(4, 1, T - MIN, '2026-07-14'),
      fsrs(2, 3, T - MIN, '2026-07-14'),
      legacy(9, '2026-07-13'),
      legacy(6, '2026-07-13'),
    ];
    expect(deriveQueue(cards, at(T)).ids).toEqual([2, 4, 6, 9]);
    expect(deriveQueue([cards[3], cards[1], cards[2], cards[0]], at(T)).ids).toEqual([2, 4, 6, 9]);
  });

  it('keeps every overdue card after missed days, oldest first, and holds future ones back', () => {
    const cards = [legacy(1, '2026-07-01'), fsrs(2, 2, T - 9 * DAY, '2026-07-05'), fsrs(3, 2, T + DAY, '2026-07-15')];
    const view = deriveQueue(cards, at(T + 6 * DAY));
    expect(view.ids).toEqual([1, 2, 3]);
    expect(deriveQueue(cards, at(T)).ids).toEqual([1, 2]);
    expect(eligibility(cards[2], at(T))).toBe('scheduled');
  });

  it('a 03:59 miss: the logical day turns at 04:00, never at midnight', () => {
    const tomorrow = fsrs(1, 2, T + 20 * HOUR, '2026-07-15');
    const today = legacy(2, '2026-07-14');
    const at359 = at(NEXT_DAY - MIN); // 03:59 EDT on the 15th still counts for the 14th
    expect(deriveQueue([tomorrow, today], at359).ids).toEqual([2]);
    expect(deriveQueue([tomorrow, today], at(NEXT_DAY)).ids).toEqual([2, 1]);
  });
});

describe('waits and status', () => {
  it('a learning step waits for its exact instant, then is ready', () => {
    const card = fsrs(1, 1, T + 10 * MIN, '2026-07-14');
    const waiting = deriveQueue([card], at(T));
    expect(waiting).toMatchObject({ status: 'waiting', waitingUntil: T + 10 * MIN, nextWake: T + 10 * MIN, ids: [] });
    expect(waiting.counts.waiting).toBe(1);
    expect(deriveQueue([card], at(T + 10 * MIN - 1)).ids).toEqual([]);
    expect(deriveQueue([card], at(T + 10 * MIN)).ids).toEqual([1]);
  });

  it('a same-day retry that crosses 04:00 is ready at its instant, not pushed to the next day', () => {
    const retry = fsrs(1, 3, NEXT_DAY + 5 * MIN, '2026-07-15');
    expect(deriveQueue([retry], at(NEXT_DAY - 5 * MIN)).status).toBe('waiting');
    expect(deriveQueue([retry], at(NEXT_DAY + 5 * MIN)).ids).toEqual([1]);
  });

  it('an interrupted queue with a card still stepping is waiting, never done', () => {
    const cards = [fsrs(1, 3, T + 10 * MIN, '2026-07-14'), fsrs(2, 2, T + 3 * DAY, '2026-07-17')];
    const session = revalidate(null, cards, at(T - HOUR)).session; // the night before, nothing ready
    const view = revalidate(session, cards, at(T)).view;
    expect(view.status).toBe('waiting');
    expect(view.nextWake).toBe(T + 10 * MIN);
  });

  it('all done: only future reviews, waking at the next logical day', () => {
    const view = deriveQueue([fsrs(1, 2, T + 3 * DAY, '2026-07-17')], at(T));
    expect(view).toMatchObject({ status: 'done', ids: [], waitingUntil: null, nextWake: NEXT_DAY });
  });

  it('empty: no cards at all', () => {
    expect(deriveQueue([], at(T))).toMatchObject({ status: 'empty', ids: [], nextWake: null });
  });

  it('paused cards leave the queue until resumed, and all-paused says so', () => {
    const cards = [legacy(1, '2026-07-01', { paused: 1 }), fsrs(2, 3, T - MIN, '2026-07-14', { paused: 1 })];
    const view = deriveQueue(cards, at(T));
    expect(view).toMatchObject({ status: 'paused', ids: [], nextWake: null });
    expect(view.counts.paused).toBe(2);
    expect(deriveQueue([...cards, legacy(3, '2026-07-14')], at(T)).ids).toEqual([3]);
  });

  it('a buried card is out until the next logical day and is not counted as waiting', () => {
    const cards = [
      legacy(1, '2026-07-10', { buried_until: '2026-07-15' }),
      fsrs(2, 1, T + 10 * MIN, '2026-07-14', { buried_until: '2026-07-15' }),
    ];
    const view = deriveQueue(cards, at(T));
    expect(view).toMatchObject({ status: 'done', ids: [], waitingUntil: null, nextWake: NEXT_DAY });
    expect(view.counts).toMatchObject({ buried: 2, waiting: 0 });
    expect(deriveQueue(cards, at(NEXT_DAY - 1)).ids).toEqual([]);
    expect(deriveQueue(cards, at(NEXT_DAY)).ids).toEqual([2, 1]);
  });

  it('nextWake is the earliest of a learning step and the next logical day', () => {
    const cards = [fsrs(1, 1, T + 3 * HOUR, '2026-07-14'), fsrs(2, 2, T + 2 * DAY, '2026-07-16')];
    expect(nextWake(cards, at(T))).toBe(T + 3 * HOUR);
    expect(nextWake(cards, at(T + 20 * HOUR))).toBe(NEXT_DAY + DAY);
    expect(nextWake([legacy(1, '2026-07-01')], at(T))).toBeNull();
  });

  it('finds the next logical day across the DST fall-back night, exactly where logicalDate turns', () => {
    const turn = nextDayStart('2026-10-31', at(Date.UTC(2026, 9, 31, 13, 0)))!;
    expect(logicalDate(turn - 1, NY)).toBe('2026-10-31');
    expect(logicalDate(turn, NY)).toBe('2026-11-01');
    expect(turn - Date.UTC(2026, 9, 31, 13, 0)).toBeLessThan(26 * HOUR);
    expect(nextDayStart('2026-07-14', at(T))).toBe(NEXT_DAY);
  });
});

describe('recall_cap is a batch suggestion, never a cap on due cards', () => {
  it('serves every due and relearning card and every admitted new card', () => {
    const cards = [
      ...Array.from({ length: 15 }, (_, i) => legacy(i + 1, '2026-07-10')),
      ...Array.from({ length: 4 }, (_, i) => fsrs(30 + i, 3, T - MIN, '2026-07-14')),
      ...Array.from({ length: 5 }, (_, i) => fresh(50 + i)),
    ];
    const view = deriveQueue(cards, at(T));
    expect(view.ids).toHaveLength(24);
    expect(view.counts).toMatchObject({ review: 15, learning: 4, new: 5 });
  });

  it('suggests a batch of picks and keeps the rest for Later; one pick always starts', () => {
    expect(planAdmission([11, 12, 13, 14, 12], 2)).toEqual({ batch: [11, 12], remainder: [13, 14], overSuggestion: true });
    expect(planAdmission([11], 2)).toEqual({ batch: [11], remainder: [], overSuggestion: false });
    expect(planAdmission([11, 12, 13], 1).batch).toEqual([11]);
  });

  it('reads the stored cap as 1–10, default 2', () => {
    expect(recallBatchSize(null)).toBe(2);
    expect(recallBatchSize('abc')).toBe(2);
    expect(recallBatchSize('0')).toBe(2);
    expect(recallBatchSize('4')).toBe(4);
    expect(recallBatchSize(99)).toBe(10);
  });
});

describe('session', () => {
  const cards = [legacy(1, '2026-07-10'), legacy(2, '2026-07-11'), fresh(3)];

  it('starts on the first ready card, face down', () => {
    const { session, view } = revalidate(null, cards, at(T), 'memory');
    expect(session).toMatchObject({
      version: 0,
      day: '2026-07-14',
      orderedIds: [1, 2, 3],
      currentId: 1,
      currentRevision: 1,
      side: 'front',
      source: 'memory',
      admissions: { day: '2026-07-14', ids: [] },
    });
    expect(view.ids).toEqual([1, 2, 3]);
  });

  it('resumes after process death on the same card and side, and is not done', () => {
    const first = revalidate(null, cards, at(T)).session;
    const revealed: QueueSession = { ...first, currentId: 2, currentRevision: 1, side: 'back', orderedIds: [2, 1, 3] };
    const stored = JSON.parse(JSON.stringify(toSessionRow(revealed, { undoJson: null, updatedAt: T })));
    const reopened = parseSession(stored);
    expect(reopened).toEqual(revealed);
    const { session, view, changed } = revalidate(reopened, cards, at(T + HOUR));
    expect(session).toMatchObject({ currentId: 2, side: 'back', orderedIds: [2, 1, 3] });
    expect(changed).toBe(false);
    expect(view.status).toBe('ready');
  });

  it('drops a current card that is no longer ready and closes the reveal', () => {
    const s = { ...revalidate(null, cards, at(T)).session, side: 'back' as const };
    const paused = [legacy(1, '2026-07-10', { paused: 1 }), cards[1], cards[2]];
    const next = revalidate(s, paused, at(T));
    expect(next.session).toMatchObject({ currentId: 2, side: 'front', orderedIds: [2, 3] });
    expect(next.changed).toBe(true);
  });

  it('keeps an edited current card but closes its reveal', () => {
    const s = { ...revalidate(null, cards, at(T)).session, side: 'back' as const };
    const edited = [legacy(1, '2026-07-10', { revision: 2 }), cards[1], cards[2]];
    expect(revalidate(s, edited, at(T)).session).toMatchObject({ currentId: 1, currentRevision: 2, side: 'front' });
  });

  it('never repeats a rated card until it is due again', () => {
    const s = revalidate(null, cards, at(T)).session;
    const rated = [fsrs(1, 3, T + 10 * MIN, '2026-07-14', { revision: 2 }), cards[1], cards[2]];
    expect(revalidate(s, rated, at(T + MIN)).session.orderedIds).toEqual([2, 3]);
    expect(revalidate(s, rated, at(T + 10 * MIN)).session.orderedIds).toEqual([1, 2, 3]);
  });

  it('collapses duplicate rows and duplicate session ids', () => {
    const dup = [cards[0], legacy(1, '2026-07-10', { revision: 4 }), cards[1]];
    expect(deriveQueue(dup, at(T)).ids).toEqual([1, 2]);
    const s = { ...revalidate(null, cards, at(T)).session, orderedIds: [1, 1, 2, 3, 3] };
    expect(revalidate(s, cards, at(T)).session.orderedIds).toEqual([1, 2, 3]);
    expect(revalidate(s, dup, at(T)).session.currentRevision).toBe(4);
  });

  it('a damaged session row is ignored, never trusted', () => {
    const good = toSessionRow(revalidate(null, cards, at(T)).session, { undoJson: null, updatedAt: T });
    expect(parseSession(null)).toBeNull();
    expect(parseSession({ ...good, ordered_ids: 'not json' })).toBeNull();
    expect(parseSession({ ...good, side: 'sideways' })).toBeNull();
    expect(parseSession({ ...good, day: '14/07/2026' })).toBeNull();
  });

  it('rolls over at the next logical day and resets admissions', () => {
    const s = withAdmission(revalidate(null, cards, at(T)).session, 3);
    expect(s.admissions).toEqual({ day: '2026-07-14', ids: [3] });
    expect(withAdmission(s, 3).admissions.ids).toEqual([3]);
    const same = revalidate(s, cards, at(NEXT_DAY - 1));
    expect(same.rolledOver).toBe(false);
    const next = revalidate(s, cards, at(NEXT_DAY));
    expect(next.rolledOver).toBe(true);
    expect(next.session.day).toBe('2026-07-15');
    expect(next.session.admissions).toEqual({ day: '2026-07-15', ids: [] });
  });

  it('a clock jump forward surfaces what became due; a jump back of a day cannot hide it', () => {
    const later = [fsrs(1, 2, T + 2 * DAY, '2026-07-16')];
    const jumped = revalidate(null, later, at(T + 2 * DAY));
    expect(jumped.view.ids).toEqual([1]);
    const back = revalidate(jumped.session, later, at(T + DAY)); // corrected by a day
    expect(back.session.day).toBe('2026-07-16');
    expect(back.view.ids).toEqual([1]);
    const farBack = revalidate(jumped.session, later, at(T)); // two days back: the device wins
    expect(farBack.session.day).toBe('2026-07-14');
    expect(farBack.view.ids).toEqual([]);
  });

  it('travel west keeps a card already due by the session day; learning steps use exact instants', () => {
    // 07:00 in Tokyo on the 15th is still the 14th in New York.
    const now = Date.UTC(2026, 6, 14, 22, 0);
    const cards2 = [fsrs(1, 2, now - HOUR, '2026-07-15'), fsrs(2, 1, now + 10 * MIN, '2026-07-15')];
    const tokyo = revalidate(null, cards2, { now, timeZone: TOKYO });
    expect(tokyo.session.day).toBe('2026-07-15');
    expect(tokyo.view.ids).toEqual([1]);
    const ny = revalidate(tokyo.session, cards2, at(now + MIN));
    expect(effectiveDay(tokyo.session.day, at(now + MIN))).toBe('2026-07-15');
    expect(ny.view.ids).toEqual([1]);
    // The card on screen stays first; the stepped card joins as soon as it is due.
    expect(revalidate(ny.session, cards2, at(now + 10 * MIN)).view.ids).toEqual([1, 2]);
    expect(deriveQueue(cards2, at(now + 10 * MIN, { day: ny.session.day })).ids).toEqual([2, 1]);
  });
});

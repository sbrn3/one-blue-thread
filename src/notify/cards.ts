import type { ReviewCardRow } from '../log/types';
import { cardKind, eligibility, type ReviewClock } from '../memory/queue';

// memory-reminders S01 — the one short-wait notification. Pure: the notifier
// reads the cards and the clock, and this decides what should be pending.

/** The single identifier of the short-wait notification. Never a `nudge-*`. */
export const CARDS_ID = 'cards-waiting';

export type CardsPlan =
  /** Cards are on a short wait: one alarm, when the last of them is ready. */
  | { kind: 'at'; at: number }
  /** Nothing waits, but a learning card is ready: an alarm Android is delivering late may still be pending. */
  | { kind: 'keep' }
  /** Nothing to tell. */
  | { kind: 'none' };

export function planCards(rows: readonly ReviewCardRow[], clock: ReviewClock): CardsPlan {
  let latest: number | null = null;
  let learningReady = false;
  for (const row of rows) {
    const e = eligibility(row, clock);
    if (e === 'waiting') {
      // eligibility() returns 'waiting' only for a learning step with a due_ms ahead.
      const due = row.due_ms!;
      if (latest === null || due > latest) latest = due;
    } else if (e === 'ready' && cardKind(row) === 'learning') {
      learningReady = true;
    }
  }
  if (latest !== null) return { kind: 'at', at: latest };
  return learningReady ? { kind: 'keep' } : { kind: 'none' };
}

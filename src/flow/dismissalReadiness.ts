/** What the end of a reading needs to show its completion (interface-audit S14). */
export interface DismissalReadinessInput {
  /** Today's seal is committed: the seal event, its day row and the next cursor landed together. */
  sealed: boolean;
  /** A seal or a reading change is still in flight. */
  mutating: boolean;
}

/** Everything a seal can open. Each is an offer: answered, picked or dismissed only by the reader. */
export interface OfferInput {
  /** §09/§19 — the monthly questions, due after a seal, not yet saved. */
  srbaiDue: boolean;
  /** §12 R6 — day 365+, due once, not yet dismissed. */
  yearReviewDue: boolean;
  /** §15 — a completed experiment's report, not yet applied or kept. */
  hasPendingReport: boolean;
  /** §04 — the next-book queue is empty. */
  needsNextBookPick: boolean;
  /** §21, W5 — unpromoted candidates exist from the book just finished. */
  hasPromotionChoice: boolean;
  /** True once the reader tapped Done on the book-end offer (learning none, one or several marks). */
  promotionResolved: boolean;
}

export type Offer = 'learning' | 'next-book' | 'monthly-questions' | 'year-review' | 'report';

/**
 * §04 zone 5, revised in interface-audit S14 — completion shows as soon as the
 * seal is committed and nothing is in flight. It used to wait for every due
 * state, which made the monthly questions, a report or the next-book pick a
 * toll on finishing. They are offers now (openOffers), shown beside it.
 */
export function isDismissalReady(input: DismissalReadinessInput): boolean {
  return input.sealed && !input.mutating;
}

/**
 * The offers still open, in the order the end of a reading lists them. Pure:
 * reading them resolves nothing, and leaving the screen never counts as an answer.
 */
export function openOffers(input: OfferInput): Offer[] {
  const open: Offer[] = [];
  if (input.hasPromotionChoice && !input.promotionResolved) open.push('learning');
  if (input.needsNextBookPick) open.push('next-book');
  if (input.srbaiDue) open.push('monthly-questions');
  if (input.yearReviewDue) open.push('year-review');
  if (input.hasPendingReport) open.push('report');
  return open;
}

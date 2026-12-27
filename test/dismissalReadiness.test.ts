import { describe, expect, it } from 'vitest';
import { isDismissalReady, openOffers, type OfferInput } from '../src/flow/dismissalReadiness';

// interface-audit S14: completion is shown the moment the seal commits. What a
// seal opens (the monthly questions, the year review, a report, the next-book
// pick) is offered beside it, never required
// before it, and nothing here marks any of them answered or dismissed.
// save-merge S03: the book end offers no verses to learn.

const noOffers: OfferInput = {
  srbaiDue: false,
  yearReviewDue: false,
  hasPendingReport: false,
  needsNextBookPick: false,
};

const everyOffer: OfferInput = {
  srbaiDue: true,
  yearReviewDue: true,
  hasPendingReport: true,
  needsNextBookPick: true,
};

describe('isDismissalReady (S14: completion comes from the committed seal)', () => {
  it('is ready as soon as the seal is committed and nothing is in flight', () => {
    expect(isDismissalReady({ sealed: true, mutating: false })).toBe(true);
  });

  it('is not ready before the seal commits', () => {
    expect(isDismissalReady({ sealed: false, mutating: false })).toBe(false);
  });

  it('is not ready while a seal or a reading change is still in flight', () => {
    expect(isDismissalReady({ sealed: false, mutating: true })).toBe(false);
    expect(isDismissalReady({ sealed: true, mutating: true })).toBe(false);
  });

  it('takes no offer as an input: open offers can never hold completion back', () => {
    // The input type has only the committed state; every offer stays open beside it.
    expect(isDismissalReady({ sealed: true, mutating: false })).toBe(true);
    expect(openOffers(everyOffer)).toHaveLength(4);
  });
});

describe('openOffers (S14: unresolved offers, listed separately)', () => {
  it('lists nothing when nothing is due', () => {
    expect(openOffers(noOffers)).toEqual([]);
  });

  it('lists every unresolved offer, in a fixed order', () => {
    expect(openOffers(everyOffer)).toEqual(['next-book', 'monthly-questions', 'year-review', 'report']);
  });

  it('keeps the monthly questions open until they are answered', () => {
    expect(openOffers({ ...noOffers, srbaiDue: true })).toEqual(['monthly-questions']);
  });

  it('keeps a pending report and the year review open until the reader responds', () => {
    expect(openOffers({ ...noOffers, hasPendingReport: true })).toEqual(['report']);
    expect(openOffers({ ...noOffers, yearReviewDue: true })).toEqual(['year-review']);
  });

  it('keeps the next-book choice open across days until a book is picked', () => {
    expect(openOffers({ ...noOffers, needsNextBookPick: true })).toEqual(['next-book']);
  });

  it('never offers learning at a book end (save-merge S03)', () => {
    expect(openOffers(everyOffer)).not.toContain('learning');
  });

  it('is pure: reading the offers resolves none of them', () => {
    const input = { ...everyOffer };
    openOffers(input);
    expect(input).toEqual(everyOffer);
  });
});

import { create } from 'zustand';
import type { ReviewSnapshot } from '../memory/reviewStore';

// docs/plans/recall-settings — the memory library (in the knot) and the
// reading screen's recall zone (in Flow) are siblings with no shared parent
// state. Any library change bumps `epoch` so Flow re-reads; Flow publishes
// the passage ids it showed today so "Review now" can put the rest first.
//
// interface-audit S08: the review store reports here. Every committed change
// is published once (epoch + 1 and the new snapshot). A failure keeps the
// last snapshot on screen and offers a retry; it does not bump the epoch.
interface MemoryEpochState {
  epoch: number;
  bump: () => void;
  shownToday: number[];
  setShownToday: (ids: number[]) => void;
  /** The last committed review snapshot, kept on screen through an error. */
  review: ReviewSnapshot | null;
  error: { message: string; retry: () => void } | null;
  publish: (snapshot: ReviewSnapshot) => void;
  fail: (message: string, retry: () => void) => void;
  /** Wires a review store's commits to publish(). Returns the unsubscribe. */
  bindReviewStore: (store: { subscribe(listener: (s: ReviewSnapshot) => void): () => void }) => () => void;
}

export const useMemoryEpoch = create<MemoryEpochState>((set, get) => ({
  epoch: 0,
  bump: () => set((s) => ({ epoch: s.epoch + 1 })),
  shownToday: [],
  setShownToday: (ids) => set({ shownToday: ids }),
  review: null,
  error: null,
  publish: (snapshot) => set((s) => ({ epoch: s.epoch + 1, review: snapshot, error: null })),
  fail: (message, retry) => set({ error: { message, retry } }),
  bindReviewStore: (store) => store.subscribe((snapshot) => get().publish(snapshot)),
}));

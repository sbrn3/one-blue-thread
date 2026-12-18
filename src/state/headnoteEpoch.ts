import { create } from 'zustand';

// docs/plans/bibleproject-book-videos — a headnote can be edited or deleted
// from the chapter viewer (in the knot) while the reading screen (Flow) shows
// today's. They are siblings with no shared parent state, so any change made
// outside Flow bumps `epoch` and Flow re-reads today's headnote.
//
// interface-audit S12: the reader's notes and bookmarks (src/library/entries.ts)
// share it, so the Library, a historical chapter and an open editor all
// re-read. It moves only after a committed change: a refused or failed write
// leaves every surface as it was.
interface HeadnoteEpochState {
  epoch: number;
  bump: () => void;
}

export const useHeadnoteEpoch = create<HeadnoteEpochState>((set) => ({
  epoch: 0,
  bump: () => set((s) => ({ epoch: s.epoch + 1 })),
}));

/** Bumps the epoch only for a committed write, and passes its result through. */
export function afterCommit<T extends { ok: boolean }>(result: T): T {
  if (result.ok) useHeadnoteEpoch.getState().bump();
  return result;
}

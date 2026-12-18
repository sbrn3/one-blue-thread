// §05, reshaped by interface-audit S16 — the draft a first reading is built
// from before anything is written (src/onboarding/initialise.ts). First run
// asks only for a book and a chapter; `nextBook` is an optional queue.
// Routine, reminder, translation, partner and backup are set up in Settings.
export interface OnboardingDraft {
  book: string | null;
  /** The starting chapter of `book`; 1 until the reader picks another. */
  chapter: number | null;
  nextBook: string | null;
}

export const EMPTY_DRAFT: OnboardingDraft = {
  book: null,
  chapter: null,
  nextBook: null,
};

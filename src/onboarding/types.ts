// §05, reshaped by interface-audit S16 — the draft a first reading is built
// from before anything is written (src/onboarding/initialise.ts). First run
// asks for a book and a chapter (with an optional built-in translation choice);
// `nextBook` is an optional queue. Routine, reminder, partner, ESV and backup
// are set up in Settings.
export type OnboardingTranslation = 'niv' | 'nlt' | null;

export interface OnboardingDraft {
  book: string | null;
  /** The starting chapter of `book`; 1 until the reader picks another. */
  chapter: number | null;
  nextBook: string | null;
  /** Null keeps bundled offline WEB; 'niv' or 'nlt' enables zero-key built-in access. */
  translation: OnboardingTranslation;
}

export const EMPTY_DRAFT: OnboardingDraft = {
  book: null,
  chapter: null,
  nextBook: null,
  translation: null,
};

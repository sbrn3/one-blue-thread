// §05, reshaped by interface-audit S16 — the draft a first reading is built
// from before anything is written (src/onboarding/initialise.ts). First run now
// asks only for a book and a chapter; `nextBook` is an optional queue. The
// cue, reminder, translation and partner fields belong to the retired setup
// screens and stay only until S17 removes them: routine, reminder,
// translation, partner and backup are set up in Settings.
export interface OnboardingDraft {
  anchor: string;
  anchorValidated: boolean;
  place: string;
  nudgeHour: number | null; // null = "No nudge at all"
  provider: 'niv' | 'esv' | null;
  apiKey: string;
  book: string | null;
  /** The starting chapter of `book`; 1 until the reader picks another. */
  chapter: number | null;
  nextBook: string | null;
  partnerName: string;
}

export const EMPTY_DRAFT: OnboardingDraft = {
  anchor: '',
  anchorValidated: false,
  place: '',
  nudgeHour: null,
  provider: null,
  apiKey: '',
  book: null,
  chapter: null,
  nextBook: null,
  partnerName: '',
};

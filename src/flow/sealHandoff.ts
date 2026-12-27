import type { ReplayStatus } from '../tapestry/replay';

// tapestry-art S08 seal handoff (plates e-return0…2): the open cloth just
// sealed must paint in the journal on the very first frame.
//
// The journal's cloth is a new Skia Canvas. Its first picture reaches the
// screen only after the Skia reconciler's own task runs on the JS thread,
// which comes after everything the seal's commit runs synchronously. The
// journal load (loadJournal, and loadSealPickState, which weaves the newly
// sealed cloth: the slowest pure step in the app) used to run right there,
// in the sealed render's effects, so the cloth box stood empty for as long
// as that weave took (~0.6–0.75 s on the emulator). Loading after the first
// frame lets the handoff picture paint first; the load then runs while the
// open cloth is already on screen.

/**
 * Whether the journal load waits for the first frame: only while the sealed
 * open cloth stands in for a journal not loaded yet. Any other load (a pick,
 * a retry, coming back to Read) runs at once, as before.
 */
export function deferJournalLoad(o: { handoff: boolean; loaded: boolean }): boolean {
  return o.handoff && !o.loaded;
}

/**
 * Whether the heading keeps the replay control's place empty: a woven cloth is
 * coming but its journal hasn't loaded yet. Without it the title had the whole
 * row for that second, so "James 1 · sitting 2 of 2" went from two lines to
 * one and back, and the cloth under it jumped ~40 px (device pass 9).
 */
export function keepsReplayPlace(o: { sealed: boolean; journalLoaded: boolean; artwork: boolean; reduced: boolean }): boolean {
  return o.sealed && !o.journalLoaded && o.artwork && !o.reduced;
}

/** Under reduced motion, how long the finished cloth is on screen before the verse offer covers it (ms). */
export const FINISHED_CLOTH_MS = 1000;

/**
 * When the verse offer opens over a fresh seal's cloth: ms from now, or null
 * while it must still wait. With motion on, the reader has watched the band
 * rise, so it opens as the reveal ends. Reduced motion has no reveal: the new
 * band appears all at once, so the offer waits until that cloth is drawn
 * (`drawn`: true once on screen, false if it can't be, null not yet) and then
 * leaves it uncovered for a moment (device pass 9: the sheet came with it).
 */
export function offerDelay(o: { woven: boolean; reduced: boolean; revealed: boolean; drawn: boolean | null }): number | null {
  if (!o.woven) return 0;
  if (!o.reduced) return o.revealed ? 0 : null;
  if (o.drawn === null) return null;
  return o.drawn ? FINISHED_CLOTH_MS : 0;
}

/**
 * S14 device finding (j-last): whether a fresh seal's reveal is over, for the
 * verse offer. It is over when it finished, and also when it ended early with
 * the cloth at rest: the reader stopped a paused reveal, or the cloth was
 * remounted mid-reveal (its Tapestry cancels the run). Before this the offer
 * waited for a 'complete' that never came, so it stayed armed but never
 * opened, and only the inline "Weave a verse in?" link offered the verses.
 */
export function revealOver(o: { status: ReplayStatus; sealRunEnded: boolean }): boolean {
  if (o.status === 'complete') return true;
  return o.status === 'stopped' && o.sealRunEnded;
}

/**
 * The verse offer's generation: the database, the logical day, the reading
 * and whether Read is the tab on screen. Any change closes an open offer
 * (DismissalZone) and disarms an unopened one (Flow), so an offer left open
 * across 4 AM closes when the day watch moves the day (S14 item 4).
 */
export function pickGenerationOf(o: { dbId: number; day: string; readingId: string; active: boolean }): string {
  return `${o.dbId}|${o.day}|${o.readingId}|${o.active ? 1 : 0}`;
}

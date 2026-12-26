import type { SqlDb } from '../log/db';
import { loadOpenClothSteps } from '../log/tapestry';
import type { Canon } from '../tapestry/history';
import { runSteps, type StepScheduler } from '../tapestry/steps';
import { prewarmTapestryPicture } from '../ui/art/Tapestry';
import type { HeldPrior } from './sealPage';

/** One step of stepped work per idle callback (S14 re-review M1). */
export const onIdle: StepScheduler = (fn) => {
  const id = requestIdleCallback(fn);
  return () => cancelIdleCallback(id);
};

/**
 * seal-flow S03: the cloth as it stands before today's seal, for the journal's held
 * bands (C02–C04). Read only here, only stepped, one placement per idle callback
 * (the S14 memory guard: never in render, never in one task), then its picture
 * recorded in its own idle moment so the held cloth is drawn at once. Never shown
 * on Read (B02). Returns the cancel.
 */
export function warmPrior(
  db: SqlDb,
  canon: Canon,
  target: { day: string; book: string; chapter: number },
  onReady: (prior: HeldPrior) => void,
  onError: (e: unknown) => void,
): () => void {
  let cancelPicture: (() => void) | null = null;
  const cancel = runSteps(
    () => loadOpenClothSteps(db, canon, target),
    onIdle,
    (cloth) => {
      if (!cloth) return;
      const prior: HeldPrior = { weave: cloth.weave, details: cloth.details };
      onReady(prior);
      cancelPicture = onIdle(() => {
        prewarmTapestryPicture(prior.weave, target.chapter, prior.details);
      });
    },
    onError,
  );
  return () => {
    cancel();
    cancelPicture?.();
  };
}

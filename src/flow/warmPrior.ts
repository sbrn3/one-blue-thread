import type { SqlDb } from '../log/db';
import { loadOpenClothSteps } from '../log/tapestry';
import type { Canon } from '../tapestry/history';
import { runSteps, type StepScheduler } from '../tapestry/steps';
import { buildHeldClothImage, heldClothKeyOf, prewarmTapestryPicture } from '../ui/art/Tapestry';
import { holdClothImage } from '../ui/art/heldCloth';
import type { HeldPrior } from './sealPage';

/** One step of stepped work per idle callback (S14 re-review M1). */
export const onIdle: StepScheduler = (fn) => {
  const id = requestIdleCallback(fn);
  return () => cancelIdleCallback(id);
};

/**
 * seal-flow S03: the cloth as it stands before today's seal, for the journal's held
 * bands (C02–C04). Read only here, only stepped, one placement per idle callback
 * (the S14 memory guard: never in render, never in one task). Then, each in its own
 * idle moment: its picture is recorded, and rasterised once into the one held image
 * at the journal's cloth slot (`clothWidth` points), which the journal shows during
 * the page slide with no live canvas. Never shown on Read (B02). Returns the cancel.
 */
export function warmPrior(
  db: SqlDb,
  canon: Canon,
  target: { day: string; book: string; chapter: number },
  clothWidth: number,
  onReady: (prior: HeldPrior) => void,
  onError: (e: unknown) => void,
): () => void {
  let cancelIdle: (() => void) | null = null;
  const cancel = runSteps(
    () => loadOpenClothSteps(db, canon, target),
    onIdle,
    (cloth) => {
      if (!cloth) return;
      const imageKey = heldClothKeyOf(cloth.weave, target.chapter, cloth.details, clothWidth);
      const prior: HeldPrior = { weave: cloth.weave, details: cloth.details, imageKey };
      onReady(prior);
      cancelIdle = holdPriorImage(prior, target.chapter, clothWidth, onError);
    },
    onError,
  );
  return () => {
    cancel();
    cancelIdle?.();
  };
}

/**
 * The warm prior's picture, then its one held image, each in its own idle moment.
 * seal-flow S05: also run alone when Read comes back to a prior it already read,
 * whose image was released when Read was left. Returns the cancel.
 */
export function holdPriorImage(prior: HeldPrior, chapter: number, clothWidth: number, onError: (e: unknown) => void): () => void {
  const imageKey = prior.imageKey;
  if (!imageKey) return () => undefined;
  let cancelIdle: (() => void) | null = onIdle(() => {
    prewarmTapestryPicture(prior.weave, chapter, prior.details);
    cancelIdle = onIdle(() => {
      cancelIdle = null;
      try {
        holdClothImage(imageKey, () => buildHeldClothImage(prior.weave, chapter, prior.details, clothWidth));
      } catch (e) {
        onError(e);
      }
    });
  });
  return () => cancelIdle?.();
}

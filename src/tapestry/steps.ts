import type { Steps } from '../log/tapestry';

// tapestry-art S14 re-review M1 — stepped work off the busy moments. A pick
// replay that has to weave several prefix scenes is split into steps
// (log/tapestry.ts resolvePickStreamSteps); this runs those steps one per
// scheduled callback, so no single JS task weaves a whole dense panel. The
// scheduler decides what "later" means (an idle callback on Read, after
// interactions in the Library). Pure: no React Native here, so tests can
// drive the steps by hand.

/** Schedules `fn` once, later; returns a cancel. */
export type StepScheduler = (fn: () => void) => () => void;

/**
 * Runs `start()`'s steps one per `schedule` callback, then hands the result
 * to `done`, or the first thrown error to `failed`. The steps begin on the
 * first callback (never in the caller's own task). The returned function
 * cancels: no further step runs and neither callback is called.
 */
export function runSteps<T>(
  start: () => Steps<T>,
  schedule: StepScheduler,
  done: (value: T) => void,
  failed: (error: unknown) => void,
): () => void {
  let live = true;
  let steps: Steps<T> | null = null;
  let cancel: (() => void) | null = null;
  const tick = () => {
    cancel = null;
    if (!live) return;
    let r: IteratorResult<void, T>;
    try {
      if (!steps) steps = start();
      r = steps.next();
    } catch (e) {
      live = false;
      failed(e);
      return;
    }
    if (r.done) {
      live = false;
      done(r.value);
      return;
    }
    cancel = schedule(tick);
  };
  cancel = schedule(tick);
  return () => {
    live = false;
    cancel?.();
    cancel = null;
  };
}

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

type Frame = (cb: () => void) => number;

export interface FrameScheduler {
  requestFrame: Frame;
  cancelFrame: (id: number) => void;
  later: (cb: () => void) => ReturnType<typeof setTimeout>;
  cancelLater: (id: ReturnType<typeof setTimeout>) => void;
}

const host: FrameScheduler = {
  requestFrame: (cb) => requestAnimationFrame(cb),
  cancelFrame: (id) => cancelAnimationFrame(id),
  later: (cb) => setTimeout(cb, 0),
  cancelLater: (id) => clearTimeout(id),
};

/**
 * Whether the journal load waits for the first frame: only while the sealed
 * open cloth stands in for a journal not loaded yet. Any other load (a pick,
 * a retry, coming back to Read) runs at once, as before.
 */
export function deferJournalLoad(o: { handoff: boolean; loaded: boolean }): boolean {
  return o.handoff && !o.loaded;
}

/**
 * Run `fn` after the frame being committed now has been handed to the screen:
 * the next animation frame, then a fresh task (so Skia's first draw, already
 * queued, goes first). Returns a cancel for an effect's cleanup.
 */
export function afterFirstFrame(fn: () => void, s: FrameScheduler = host): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let done = false;
  const frame = s.requestFrame(() => {
    if (done) return;
    timer = s.later(() => {
      timer = null;
      if (done) return;
      done = true;
      fn();
    });
  });
  return () => {
    if (done) return;
    done = true;
    s.cancelFrame(frame);
    if (timer !== null) s.cancelLater(timer);
  };
}

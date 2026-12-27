// Waiting for the screen: work that must follow a frame, not race it.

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

/**
 * Run `fn` once a Skia picture committed now has been drawn. Skia's reconciler
 * and its draw are queued after the commit, so the first frame may still come
 * before them; the next one is delivered only after the UI thread has got
 * through that draw, however long it took. Returns a cancel.
 */
export function afterDrawnFrame(fn: () => void, s: FrameScheduler = host): () => void {
  let cancel = afterFirstFrame(() => {
    cancel = afterFirstFrame(fn, s);
  }, s);
  return () => cancel();
}

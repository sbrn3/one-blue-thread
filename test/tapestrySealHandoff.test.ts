import { describe, expect, it } from 'vitest';
import { afterFirstFrame, deferJournalLoad, type FrameScheduler } from '../src/flow/sealHandoff';
import { createPictureCache } from '../src/ui/art/pictureCache';

// tapestry-art S08 seal handoff (plates e-return0…2): the open cloth just
// sealed paints in the journal on its very first frame.

describe('the picture cache keeps the cloth on screen for the seal handoff', () => {
  it('a replay of the open cloth (a picture per step) no longer evicts the open cloth itself', () => {
    const cache = createPictureCache<string>(4);
    cache.set('open', 'open-cloth');
    cache.show('open', 'open-cloth');
    // Replay before the seal records each step's picture.
    for (let i = 0; i < 7; i++) cache.set(`step${i}`, `p${i}`);
    expect(cache.size).toBe(4);
    // The journal's `before` reads it without building anything.
    expect(cache.peek('open')).toBe('open-cloth');
    expect(cache.get('open')).toBe('open-cloth');
    expect(cache.size).toBe(4);
  });

  it('without a cloth on screen the bound alone applies (the earlier behaviour)', () => {
    const cache = createPictureCache<string>(4);
    cache.set('open', 'open-cloth');
    for (let i = 0; i < 4; i++) cache.set(`step${i}`, `p${i}`);
    expect(cache.peek('open')).toBeUndefined();
  });

  it('peek never reorders; get refreshes; the next cloth shown replaces the pin; clear forgets all', () => {
    const cache = createPictureCache<string>(2);
    cache.set('a', 'A');
    cache.set('b', 'B');
    cache.peek('a');
    cache.set('c', 'C');
    expect(cache.peek('a')).toBeUndefined();
    cache.get('b');
    cache.set('d', 'D');
    expect(cache.peek('b')).toBe('B');
    expect(cache.peek('c')).toBeUndefined();
    cache.show('x', 'X');
    cache.show('y', 'Y');
    expect(cache.peek('x')).toBeUndefined();
    expect(cache.peek('y')).toBe('Y');
    cache.clear();
    expect(cache.peek('y')).toBeUndefined();
    expect(cache.size).toBe(0);
  });
});

function fakeFrames() {
  const log: string[] = [];
  const frames = new Map<number, () => void>();
  const tasks = new Map<number, () => void>();
  let n = 0;
  const s: FrameScheduler = {
    requestFrame: (cb) => {
      frames.set(++n, cb);
      log.push('frame requested');
      return n;
    },
    cancelFrame: (id) => {
      frames.delete(id);
      log.push('frame cancelled');
    },
    later: (cb) => {
      tasks.set(++n, cb);
      log.push('task queued');
      return n as unknown as ReturnType<typeof setTimeout>;
    },
    cancelLater: (id) => {
      tasks.delete(id as unknown as number);
      log.push('task cancelled');
    },
  };
  const flushFrames = () => {
    const due = [...frames.values()];
    frames.clear();
    due.forEach((f) => f());
  };
  const flushTasks = () => {
    const due = [...tasks.values()];
    tasks.clear();
    due.forEach((f) => f());
  };
  return { s, log, flushFrames, flushTasks };
}

describe('the journal loads after the handoff frame', () => {
  it('defers only while the sealed open cloth stands in for a journal not loaded yet', () => {
    expect(deferJournalLoad({ handoff: true, loaded: false })).toBe(true);
    expect(deferJournalLoad({ handoff: true, loaded: true })).toBe(false);
    expect(deferJournalLoad({ handoff: false, loaded: false })).toBe(false);
  });

  it('nothing runs in the sealed commit: the load waits for the next frame and then a fresh task', () => {
    const f = fakeFrames();
    let loads = 0;
    afterFirstFrame(() => loads++, f.s);
    expect(loads).toBe(0);
    f.flushTasks();
    expect(loads).toBe(0);
    f.flushFrames();
    expect(loads).toBe(0);
    f.flushTasks();
    expect(loads).toBe(1);
    f.flushFrames();
    f.flushTasks();
    expect(loads).toBe(1);
  });

  it("an effect's cleanup cancels it at either stage (the seal's second render reschedules)", () => {
    const f = fakeFrames();
    let loads = 0;
    const cancelEarly = afterFirstFrame(() => loads++, f.s);
    cancelEarly();
    f.flushFrames();
    f.flushTasks();
    expect(loads).toBe(0);
    const cancelLate = afterFirstFrame(() => loads++, f.s);
    f.flushFrames();
    cancelLate();
    f.flushTasks();
    expect(loads).toBe(0);
    expect(f.log).toContain('task cancelled');
    cancelLate();
    expect(loads).toBe(0);
  });
});

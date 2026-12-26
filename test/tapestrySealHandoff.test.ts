import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FINISHED_CLOTH_MS, deferJournalLoad, keepsReplayPlace, offerDelay } from '../src/flow/sealHandoff';
import { afterDrawnFrame, afterFirstFrame, type FrameScheduler } from '../src/ui/frames';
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

// Device check of variant A (2026-12-23): 1 of 3 seals showed no frame of the
// reveal: its clock ran out before the step's first draw reached the screen.
describe("a fresh seal's reveal starts its clock after its first drawn frame", () => {
  it('waits for a second frame, which the UI thread only delivers after the draw', () => {
    const f = fakeFrames();
    let begun = 0;
    afterDrawnFrame(() => begun++, f.s);
    f.flushFrames();
    f.flushTasks();
    expect(begun).toBe(0);
    // However long the draw takes, no task or timer starts it: only the next frame does.
    f.flushTasks();
    expect(begun).toBe(0);
    f.flushFrames();
    f.flushTasks();
    expect(begun).toBe(1);
    f.flushFrames();
    f.flushTasks();
    expect(begun).toBe(1);
  });

  it('a pause, stop or unmount cancels the wait at any stage', () => {
    for (let stage = 0; stage < 4; stage++) {
      const f = fakeFrames();
      let begun = 0;
      const cancel = afterDrawnFrame(() => begun++, f.s);
      const steps = [f.flushFrames, f.flushTasks, f.flushFrames];
      steps.slice(0, stage).forEach((step) => step());
      cancel();
      for (let i = 0; i < 3; i++) {
        f.flushFrames();
        f.flushTasks();
      }
      expect(begun, `cancelled after ${stage}`).toBe(0);
    }
  });
});

// Device pass 9: "James 1 · sitting 2 of 2" went two lines → one → two in the
// first second after the seal, as the replay control left and came back.
describe('the title keeps its width from the hold to the settled journal', () => {
  /** Whether the title shares its row with the control or its empty place. */
  const narrow = (o: { sealed: boolean; journalLoaded: boolean; openCloth: boolean; artwork?: boolean; reduced?: boolean }) => {
    const { artwork = true, reduced = false } = o;
    const control = (o.sealed ? o.journalLoaded && artwork : o.openCloth) && !reduced;
    return control || keepsReplayPlace({ sealed: o.sealed, journalLoaded: o.journalLoaded, artwork, reduced });
  };
  const seal = [
    { sealed: false, journalLoaded: false, openCloth: true },
    { sealed: true, journalLoaded: false, openCloth: false },
    { sealed: true, journalLoaded: true, openCloth: false },
  ];

  it('holds the control’s place while the journal loads', () => {
    expect(seal.map((s) => narrow(s))).toEqual([true, true, true]);
    // A book's first seal has no open cloth and so no heading before it; from the seal on it is steady too.
    expect(seal.slice(1).map((s) => narrow(s))).toEqual([true, true]);
  });

  it('keeps no place where no control is coming: reduced motion, or artwork off', () => {
    expect(seal.map((s) => narrow({ ...s, reduced: true }))).toEqual([false, false, false]);
    expect(seal.slice(1).map((s) => narrow({ ...s, artwork: false }))).toEqual([false, false]);
  });
});

// Device pass 9, reduced motion: the old cloth stood until 1.72 s and the offer
// covered it at 1.85 s, so the new band was never seen before the sheet.
describe('the verse offer waits for the finished cloth', () => {
  it('with motion on it opens as the reveal ends, as before', () => {
    for (const drawn of [null, true, false]) {
      expect(offerDelay({ woven: true, reduced: false, revealed: false, drawn })).toBeNull();
      expect(offerDelay({ woven: true, reduced: false, revealed: true, drawn })).toBe(0);
    }
  });

  it('under reduced motion it waits until the finished cloth is drawn, then leaves it in view', () => {
    // The status says complete at once, before anything is drawn: that alone used to open it.
    expect(offerDelay({ woven: true, reduced: true, revealed: true, drawn: null })).toBeNull();
    expect(offerDelay({ woven: true, reduced: true, revealed: true, drawn: true })).toBe(FINISHED_CLOTH_MS);
    expect(FINISHED_CLOTH_MS).toBeGreaterThanOrEqual(600);
  });

  it('opens at once when there is no cloth to wait for', () => {
    expect(offerDelay({ woven: true, reduced: true, revealed: true, drawn: false })).toBe(0);
    for (const reduced of [true, false]) expect(offerDelay({ woven: false, reduced, revealed: false, drawn: null })).toBe(0);
  });

  it('the cloth reports itself after its frame, by its own key, and the offer listens for this seal’s', () => {
    const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
    const tapestry = read('src/ui/art/Tapestry.tsx');
    // seal-flow S03: never while the earlier bands are held in its place.
    expect(tapestry).toMatch(/const finished = holdFrame \? null : finalDrawn \? 'drawn' : ready && !ready\.drawn \? 'missing' : null;/);
    expect(tapestry).toMatch(/return afterDrawnFrame\(\(\) => callbacksRef\.current\.onClothDrawn\?\.\(\{ cloth, drawn: true \}\)\);\s*\}, \[cloth, finished\]\);/);
    const zone = read('src/flow/DismissalZone.tsx');
    expect(zone).toMatch(/onClothDrawn=\{onClothDrawn\}/);
    expect(zone).toMatch(/const onClothDrawn = useCallback\(\(e: \{ cloth: string; drawn: boolean \}\) => \{[\s\S]{0,240}setClothDrawn\(e\);/);
    expect(zone).toMatch(/drawn: clothDrawn !== null && clothDrawn\.cloth === finishedCloth \? clothDrawn\.drawn : null,/);
    // seal-flow S04: through sealPage.ts offerDecision.
    expect(zone).toMatch(/const id = setTimeout\(openOffer, offer\.delayMs\);\s*return \(\) => clearTimeout\(id\);/);
  });
});

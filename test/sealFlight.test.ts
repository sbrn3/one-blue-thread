// seal-flow S02: the seal's swallow, thread and layout, held to plates B02–B11, E06, E09.
import { describe, expect, it } from 'vitest';
import {
  SEAL_ART_MAX_W,
  SEAL_FACE,
  SEAL_FEEDBACK_H,
  SEAL_GUIDE,
  SEAL_PRESSED_MIX,
  SEAL_PRESSED_SCALE,
  SEAL_THREAD_W,
  SEAL_VIEW_H,
  SEAL_VIEW_W,
  mixHex,
  sealBill,
  sealKnot,
  sealLayout,
  sealPose,
  sealThreadPath,
  sealTrack,
} from '../src/flow/sealFlightMath';
import { billOf, swallowPaths } from '../src/ui/flight';
import { tokens } from '../src/ui/tokens';

const numbers = (d: string) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const first = (d: string) => numbers(d).slice(0, 2);
const last = (d: string) => numbers(d).slice(-2);

describe('sealPose: the study’s flight, on the hold’s progress', () => {
  it('ports mockup `flight`: x = 253 + 325u, y = 121 − 25 sin πu + 7 sin 2πu, with the study easing u', () => {
    expect(sealPose(0)).toMatchObject({ x: 253, y: 121, phase: 0, t: 0, scale: 1.12 });
    const half = sealPose(0.5); // u = ease(.5) = .5
    expect(half.x).toBeCloseTo(253 + 325 * 0.5, 6);
    expect(half.y).toBeCloseTo(121 - 25, 6);
    expect(half.pitch).toBeCloseTo(0, 6);
    expect(sealPose(1).x).toBeCloseTo(578, 6);
    expect(sealPose(1).y).toBeCloseTo(121, 6);
    // Eased: a quarter of the hold is less than a quarter of the way.
    expect(sealPose(0.25).x).toBeLessThan(253 + 325 * 0.25);
  });

  it('clamps any input to a real pose: below 0, above 1, NaN and Infinity', () => {
    expect(sealPose(-2)).toEqual(sealPose(0));
    expect(sealPose(3)).toEqual(sealPose(1));
    expect(sealPose(Number.NaN)).toEqual(sealPose(0));
    expect(sealPose(Number.POSITIVE_INFINITY)).toEqual(sealPose(0));
  });

  it('draws the shipped bird at every sampled pose: finite paths, eye inside the box', () => {
    for (let i = 0; i <= 24; i++) {
      const p = sealPose(i / 24);
      const s = swallowPaths(p);
      for (const d of [s.far, s.body, s.near, s.farCuts, s.bodyCuts, s.nearCuts]) {
        expect(numbers(d).every(Number.isFinite)).toBe(true);
      }
      expect(s.eye.x).toBeGreaterThan(0);
      expect(s.eye.x).toBeLessThan(SEAL_VIEW_W);
      expect(s.eye.y).toBeGreaterThan(0);
      expect(s.eye.y).toBeLessThan(SEAL_VIEW_H);
    }
  });

  it('plate B05 (600 ms): the bill clears the finger near (495, 70) in the 760 × 267 box', () => {
    const [x, y] = sealBill(0.5);
    expect(Math.abs(x - 495)).toBeLessThan(14);
    expect(Math.abs(y - 70)).toBeLessThan(10);
  });
});

describe('sealThreadPath: the thread stays in the beak and runs back along the guide', () => {
  it('starts at the bill and ends at the start dot through every pose', () => {
    for (let i = 0; i <= 20; i++) {
      const a = i / 20;
      const p = sealPose(a);
      const d = sealThreadPath(p, a);
      const [bx, by] = billOf(p);
      expect(first(d)[0]).toBeCloseTo(bx, 1);
      expect(first(d)[1]).toBeCloseTo(by, 1);
      expect(last(d)).toEqual([SEAL_GUIDE.x0, SEAL_GUIDE.y]);
      expect(numbers(d).every(Number.isFinite)).toBe(true);
      // Three cubic segments: cord, loop, back along the guide.
      expect(d.match(/C/g)).toHaveLength(3);
    }
  });

  it('the loop travels the track (67 → 670) and never reaches the end ring at 693', () => {
    expect(sealTrack()).toEqual({ left: 67, right: 670, y: 224, r: 15 });
    expect(sealKnot(0)).toBe(67);
    expect(sealKnot(0.5)).toBeCloseTo(368.5, 6);
    expect(sealKnot(1)).toBe(670);
    expect(sealKnot(2)).toBe(670);
    expect(sealKnot(-1)).toBe(67);
    expect(sealKnot(1)).toBeLessThan(SEAL_GUIDE.x1);
  });

  it('guide and endpoints are the plan’s: (67, 224) to (693, 224), 2-unit stroke, 4.8-unit endpoints; thread 3.9', () => {
    expect(SEAL_GUIDE).toEqual({ x0: 67, x1: 693, y: 224, stroke: 2, endR: 4.8 });
    expect(SEAL_THREAD_W).toBe(3.9);
    expect([SEAL_VIEW_W, SEAL_VIEW_H]).toEqual([760, 267]);
  });
});

describe('sealLayout: the drawing above one centred face', () => {
  it('B02 at 390 pt: the drawing spans 390 × 137 and the face is 196 wide at x 97', () => {
    const l = sealLayout(390, 1, true);
    expect(l.artWidth).toBe(390);
    expect(Math.round(l.artHeight)).toBe(137);
    expect(l.artLeft).toBe(0);
    expect(l.faceWidth).toBe(196);
    expect(l.faceLeft).toBe(97);
    // The guide sits 115 pt into the drawing (224 of 267).
    expect(l.guideY).toBeCloseTo((137.0 * 224) / 267, 0);
    expect(SEAL_FACE).toMatchObject({ width: 196, minHeight: 51, radius: 4, fontSize: 16 });
  });

  it('E09 at 768 pt: the drawing caps at 560 × 197, centred at x 104', () => {
    const l = sealLayout(768, 1, true);
    expect(l.artWidth).toBe(SEAL_ART_MAX_W);
    expect(SEAL_ART_MAX_W).toBe(560);
    expect(Math.round(l.artHeight)).toBe(197);
    expect(l.artLeft).toBe(104);
    expect(l.faceLeft).toBe(286);
  });

  it('E06 at 360 pt, 128 % type: the face widens to 251 and stays centred; never wider than the column less 48', () => {
    const l = sealLayout(360, 1.28, true);
    expect(Math.round(l.faceWidth)).toBe(251);
    expect(Math.round(l.faceLeft)).toBe(55);
    const huge = sealLayout(360, 3, true);
    expect(huge.faceWidth).toBe(360 - 48);
    expect(huge.faceLeft).toBe(24);
    // Small type never shrinks it.
    expect(sealLayout(390, 0.85, true).faceWidth).toBe(196);
  });

  it('E12 artwork off: the drawing slot collapses, the face keeps its size', () => {
    const l = sealLayout(390, 1, false);
    expect([l.artWidth, l.artHeight, l.guideY]).toEqual([0, 0, 0]);
    expect(l.faceWidth).toBe(196);
  });

  it('only finite, nonnegative values for a bad width', () => {
    for (const w of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
      const l = sealLayout(w, Number.NaN, true);
      for (const v of Object.values(l)) {
        expect(Number.isFinite(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('the hold’s feel: timings, press and drift', () => {
  it('1,200 ms hold, 20 pt drift budget, 220 ms return, six pulses kept', () => {
    expect(tokens.seal.holdMs).toBe(1200);
    expect(tokens.seal.maxDriftPx).toBe(20);
    expect(tokens.motion.unwindMs).toBe(220);
  });

  it('pressed: scale .982 and the accent mixed 84 % with ink', () => {
    expect(SEAL_PRESSED_SCALE).toBe(0.982);
    expect(SEAL_PRESSED_MIX).toBe(0.84);
    expect(mixHex('#203989', '#171C27', 1)).toBe('#203989');
    expect(mixHex('#203989', '#171C27', 0)).toBe('#171C27');
    expect(mixHex('#203989', '#171C27', 0.84)).toBe('#1F3479');
    expect(SEAL_FEEDBACK_H).toBe(28);
  });

  it('the face keeps a 44 pt target', () => {
    expect(SEAL_FACE.minHeight).toBeGreaterThanOrEqual(tokens.control.minTarget);
  });
});

// S02 fix round: the face's state opacity (B10, B01) and how a hold that did not seal ends (fix 3, 9).
import {
  HOLD_SLIP_MS,
  SEAL_BUSY_OPACITY,
  SEAL_DISABLED_OPACITY,
  faceOpacity,
  holdNote,
  holdOutcome,
  logsHoldCancel,
} from '../src/flow/sealFlightMath';

describe('fix round: the face stands back while saving and before the last verse', () => {
  it('B10 saving .62, B01 disabled .35, ready 1, all times the crossfade', () => {
    expect(faceOpacity(0, true, true)).toBe(SEAL_BUSY_OPACITY);
    expect(SEAL_BUSY_OPACITY).toBe(0.62);
    expect(faceOpacity(0, false, false)).toBe(SEAL_DISABLED_OPACITY);
    expect(SEAL_DISABLED_OPACITY).toBe(0.35);
    expect(faceOpacity(0, true, false)).toBe(SEAL_BUSY_OPACITY); // saving wins
    expect(faceOpacity(0, false, true)).toBe(1);
    expect(faceOpacity(0.5, true, true)).toBeCloseTo(0.31, 6);
    expect(faceOpacity(1, false, true)).toBe(0);
    expect(faceOpacity(2, false, true)).toBe(0);
  });
});

describe('fix round: a hold that did not seal', () => {
  it('any end before 300 ms (a quarter of the hold) is silent and logs nothing', () => {
    expect(HOLD_SLIP_MS).toBe(300);
    expect(HOLD_SLIP_MS / tokens.seal.holdMs).toBe(0.25);
    for (const ms of [0, 40, 149, 250, 299, Number.NaN]) {
      expect(holdOutcome(ms, false)).toBe('silent');
    }
    expect(logsHoldCancel('silent')).toBe(false);
    expect(holdNote('silent')).toBeNull();
  });

  it('a real early release says so and logs hold_cancel', () => {
    for (const ms of [300, 600, 1199]) expect(holdOutcome(ms, false)).toBe('released');
    expect(logsHoldCancel('released')).toBe(true);
    expect(holdNote('released')).toBe('Released early. Nothing was sealed.');
  });

  it('a hold the app cut off (background, covered, new reading, refused at 1.2 s) is neutral and logs nothing', () => {
    for (const ms of [0, 600, 1200]) expect(holdOutcome(ms, true)).toBe('interrupted');
    expect(logsHoldCancel('interrupted')).toBe(false);
    expect(holdNote('interrupted')).toBe('Nothing was sealed.');
    expect(holdNote(null)).toBeNull();
  });
});

import { HOLD_VERDICT_MS, holdVerdict } from '../src/flow/sealFlightMath';

describe('recheck 2: the cancel verdict waits for the app to say whether it left', () => {
  it('leaving the foreground within 400 ms makes any hold the app’s cut-off; staying keeps the hold’s own outcome', () => {
    expect(HOLD_VERDICT_MS).toBe(400);
    expect(holdVerdict(900, false, true)).toBe('interrupted');
    expect(holdVerdict(100, false, true)).toBe('interrupted');
    expect(logsHoldCancel(holdVerdict(900, false, true))).toBe(false);
    expect(holdVerdict(900, false, false)).toBe('released');
    expect(holdVerdict(100, false, false)).toBe('silent');
    expect(holdVerdict(900, true, false)).toBe('interrupted');
  });
});

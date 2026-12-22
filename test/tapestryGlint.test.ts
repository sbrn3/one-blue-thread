import { describe, expect, it } from 'vitest';
import {
  FELL_SAMPLES,
  GLINT_GLOW_R,
  GLINT_STAR_R,
  fellAt,
  fellLine,
  glintStarPath,
} from '../src/tapestry/glint';
import { H, W, Y0, Y1, boundary } from '../src/tapestry/scene';
import { tapestryArt } from '../src/tapestry/valley';

// Plate e-return1 (plate audit 2026-12-23): during a seal's reveal a glint
// rides the top of the new band at the shuttle's place. loom.js draws it at
// (W·fraction, frontier(x)) with a 40-unit glow and a 13-unit star.
describe('the shuttle glint (plate e-return1)', () => {
  it('rides the top edge of the band being woven, within the 2% registration rule', () => {
    const art = tapestryArt('james', 3)!;
    const fell = fellLine('james', 3, 3)!;
    expect(fell).toHaveLength(FELL_SAMPLES);
    for (let i = 0; i < FELL_SAMPLES; i++) {
      const x = (i / (FELL_SAMPLES - 1)) * W;
      expect(fell[i]).toBeCloseTo(boundary(art, 3, x), 6);
    }
    // Between samples the line is interpolated close to the true edge (2% of the cloth's height).
    for (const p of [0.13, 0.4, 0.61, 0.97]) {
      expect(Math.abs(fellAt(fell, p) - boundary(art, 3, p * W))).toBeLessThan(0.02 * H);
    }
    // It lies in the woven area, above the band below it.
    for (const y of fell) {
      expect(y).toBeGreaterThan(Y0);
      expect(y).toBeLessThan(Y1);
    }
    const below = fellLine('james', 3, 2)!;
    fell.forEach((y, i) => expect(y).toBeLessThan(below[i]));
  });

  it('a family book places it on the chapter\u2019s band of its own panel of twenty', () => {
    const fell = fellLine('psalms', 143, 143);
    const art = tapestryArt('psalms', 143)!;
    expect(fell).not.toBeNull();
    // Psalm 143 is band 3 of the panel 141–150.
    expect(fell![0]).toBeCloseTo(boundary(art, 3, 0), 6);
    // A chapter on another panel has no fell line here.
    expect(fellLine('psalms', 143, 23)).toBeNull();
  });

  it('a book with no tapestry has none', () => {
    expect(fellLine('no-such-book', 1, 1)).toBeNull();
  });

  it('interpolates and clamps at the edges', () => {
    expect(fellAt([10, 20, 30], 0)).toBe(10);
    expect(fellAt([10, 20, 30], 1)).toBe(30);
    expect(fellAt([10, 20, 30], 0.25)).toBe(15);
    expect(fellAt([10, 20, 30], -1)).toBe(10);
    expect(fellAt([10, 20, 30], 2)).toBe(30);
    expect(fellAt([7], 0.5)).toBe(7);
    expect(fellAt([], 0.5)).toBe(0);
  });

  it('keeps loom.js sizes: a 40-unit glow and a 13-unit four-point star', () => {
    expect(GLINT_GLOW_R).toBe(40);
    expect(GLINT_STAR_R).toBe(13);
    const d = glintStarPath();
    expect(d.startsWith('M0 -13 ')).toBe(true);
    expect(d.match(/Q/g)).toHaveLength(4);
    expect(d).toContain(' 13 0');
    expect(d).toContain(' 0 13');
    expect(d).toContain(' -13 0');
    expect(d.endsWith('Z')).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { GLINT_GLOW_R, GLINT_STAR_R, glintStarPath } from '../src/tapestry/glint';

// Plates e-return1 and j-return1: the glint on the rising fell line. Where it
// goes is test/tapestryReveal.test.ts.
describe('the shuttle glint (plate e-return1)', () => {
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

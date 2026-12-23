import { describe, expect, it } from 'vitest';
import { withoutRestingGlint } from '../src/tapestry/glint';
import { FELL_LIP, REST_LIGHT, edgeAt, fellRuns, revealOf, revealShape, shuttleAt, shuttleLight, type Point, type Reveal } from '../src/tapestry/reveal';
import { H, W, Y0, Y1, boundary, boundsOf, type Draw, type Group, type Scene, type WeaveSnapshot } from '../src/tapestry/scene';
import { tapestryArt, tapestryCloth } from '../src/tapestry/valley';

// Plates e-return1 and j-return1, loom.js draw(canvas, m, amount) with
// amount = back - 1 + p:
//   frontier = x => boundary(m.book, amount, x)         everything woven lies below it
//   fraction = clamp((amount - m.back + 1) * 1.22)      the mend, left of W * fraction
//   x = W * (amount % 1); star(x, frontier(x), 13)      the shuttle's light
// Both plates were taken at p = 0.4: the light at 0.40 W, the linen cut at 0.488 W.
const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const VERSES = 20;
const chapter = (n: number, covered = ids(VERSES)) => ({ chapter: n, verseIds: ids(VERSES), covered });
const weave = (book: string, chapters: ReturnType<typeof chapter>[]): WeaveSnapshot => ({ book, chapterTotal: 150, chapters }) as unknown as WeaveSnapshot;
const upTo = (book: string, n: number, from = 1) => weave(book, ids(n - from + 1).map((i) => chapter(i + from - 1)));

const TOLERANCE = 0.02 * W;
const PS = [0.02, 0.1, 0.25, 0.4, 0.5, 0.75, 0.82, 0.9, 0.99];
const xs = Array.from({ length: 77 }, (_, i) => i * 10);

/** Non-zero winding: whether the union of the polygons holds the point. */
function inside(polygons: Point[][], x: number, y: number): boolean {
  let winding = 0;
  for (const poly of polygons) {
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const side = (b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y);
      if (a.y <= y && b.y > y && side > 0) winding++;
      if (a.y > y && b.y <= y && side < 0) winding--;
    });
  }
  return winding !== 0;
}

const CASES: [string, number, number][] = [
  ['james', 3, 5],
  ['james', 1, 5],
  ['james', 5, 5],
  ['ecclesiastes', 7, 12],
];

describe('the reveal of a new band (plates e-return1, j-return1)', () => {
  it.each(CASES)('%s %i: the fell line stands at the reference frontier across the whole width', (book, back) => {
    const art = tapestryArt(book, back)!;
    const r = revealOf(upTo(book, back - 1), upTo(book, back), back, back)!;
    expect(r.runs).toEqual([[0, W]]);
    for (const p of PS) {
      const frontier = (x: number) => boundary(art, back - 1 + p, x);
      for (const x of xs) expect(Math.abs(edgeAt(r, back - 1 + p, x) - frontier(x))).toBeLessThan(0.1);
      const [line, ...more] = fellRuns(r, p);
      expect(more).toEqual([]);
      expect([line[0].x, line[line.length - 1].x]).toEqual([0, W]);
      for (const at of line) expect(Math.abs(at.y - Math.max(Y0, Math.min(Y1, frontier(at.x))))).toBeLessThan(0.1);
      const light = shuttleAt(r, p);
      expect(Math.abs(light.x - W * p)).toBeLessThan(TOLERANCE);
      expect(Math.abs(light.y - frontier(W * p))).toBeLessThan(TOLERANCE);
    }
  });

  it.each(CASES)('%s %i: the next picture shows in the risen band, and lower down left of the shuttle only', (book, back) => {
    const art = tapestryArt(book, back)!;
    const r = revealOf(upTo(book, back - 1), upTo(book, back), back, back)!;
    for (const p of PS) {
      const shape = revealShape(r, p);
      const cut = W * Math.min(1, p * 1.22);
      for (const x of xs.slice(1, -1)) {
        const frontier = boundary(art, back - 1 + p, x);
        const foot = boundary(art, back - 1, x);
        // In the band: below the frontier, wherever the shuttle is; nothing yet above it.
        if (foot - frontier > 1) expect(inside(shape, x, (foot + frontier) / 2), `band ${x} at ${p}`).toBe(true);
        const top = boundary(art, back, x);
        if (frontier - top > 1) expect(inside(shape, x, (frontier + top) / 2), `above ${x} at ${p}`).toBe(false);
        // The mend in the cloth already woven: loom.js's shuttle rectangle, within 2%.
        if (Math.abs(x - cut) < TOLERANCE) continue;
        for (let y = foot + FELL_LIP + 1; y < Y1; y += 20) expect(inside(shape, x, y), `below ${x},${y} at ${p}`).toBe(x < cut);
      }
      // The counting diamonds light when the band is whole.
      for (const x of xs) expect(inside(shape, x + 0.5, 439)).toBe(false);
    }
  });

  it('matches where both plates stand: the light at 0.40 W, the linen cut at 0.488 W', () => {
    const r = revealOf(upTo('ecclesiastes', 6), upTo('ecclesiastes', 7), 7, 7)!;
    expect(shuttleAt(r, 0.4).x / W).toBeCloseTo(345 / 863, 2);
    const y = Y1 - 40;
    const edges = xs.filter((x) => inside(revealShape(r, 0.4), x + 0.5, y));
    expect(Math.abs(Math.max(...edges) - (421 / 863) * W)).toBeLessThan(TOLERANCE);
  });

  it('starts as the earlier cloth and ends as the next, exactly', () => {
    for (const r of [revealOf(upTo('james', 2), upTo('james', 3), 3, 3), null]) {
      for (const p of [-1, 0]) expect(revealShape(r, p)).toEqual([]);
      for (const p of [1, 2]) expect(revealShape(r, p)).toEqual([[{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }]]);
      for (const p of [0, 1]) expect(fellRuns(r, p)).toEqual([]);
    }
  });

  it('the earlier fell line is covered as soon as the new one leaves it', () => {
    const art = tapestryArt('james', 3)!;
    const shape = revealShape(revealOf(upTo('james', 2), upTo('james', 3), 3, 3), 0.1);
    for (const x of xs.slice(1, -1)) expect(inside(shape, x, boundary(art, 2, x) + 2)).toBe(true);
  });

  it('part of a chapter rises over its own verses, with the shuttle crossing them', () => {
    const half = weave('james', [chapter(1, ids(10))]);
    const r = revealOf(half, upTo('james', 1), 1, 1)!;
    expect(r.runs).toEqual([[W / 2, W]]);
    const [line] = fellRuns(r, 0.5);
    expect([line[0].x, line[line.length - 1].x]).toEqual([W / 2, W]);
    expect(shuttleAt(r, 0.5).x).toBeCloseTo(0.75 * W, 6);
  });

  it('a reread adds no band: laid in from the left, the glint on the band’s own edge', () => {
    const r = revealOf(upTo('james', 5), upTo('james', 5), 2, 2)!;
    expect(r.runs).toEqual([]);
    expect(fellRuns(r, 0.4)).toEqual([]);
    expect(revealShape(r, 0.4)).toEqual([[{ x: 0, y: 0 }, { x: W * 0.4, y: 0 }, { x: W * 0.4, y: H }, { x: 0, y: H }]]);
    expect(shuttleAt(r, 0.4).y).toBeCloseTo(boundary(tapestryArt('james', 2)!, 2, W * 0.4), 0);
  });

  it('a long book places the band on its own panel; other panels and books have none', () => {
    const r = revealOf(upTo('psalms', 142, 141), upTo('psalms', 143, 141), 143, 143) as Reveal;
    expect([r.band, r.chapters]).toEqual([3, 10]);
    expect(revealOf(upTo('psalms', 22), upTo('psalms', 23), 143, 23)).toBeNull();
    expect(revealOf(upTo('no-such-book', 0), upTo('no-such-book', 1), 1, 1)).toBeNull();
  });
});

// James 1:1–13 sealed alone: the finished picture has a glint resting on the
// band's open edge (scene.ts seams), and the reveal's shape cut it into a hard
// block of gold beside the band. The shuttle now carries the one light.
describe('a sitting that ends part-way through a chapter', { timeout: 60_000 }, () => {
  const range = (a: number, b: number) => ids(VERSES).filter((v) => v >= a && v <= b);
  const bare = weave('james', []);
  const half = weave('james', [chapter(1, range(1, 10))]);
  const more = weave('james', [chapter(1, range(1, 15))]);
  const reread = { ...half, repeats: [{ chapter: 1, verses: range(1, 10), counts: range(1, 10).map(() => 1), count: 1 }] } as unknown as WeaveSnapshot;
  const seams = (s: Scene) => s.root.items.find((n): n is Group => n.kind === 'group' && n.id === 'seams')!;
  /** The glints at rest in a cloth: its seams' fills, a glow and a star each. */
  const glints = (s: Scene): Point[] =>
    seams(s).items.filter((n): n is Draw => n.kind === 'draw' && n.style === 'fill').map((n) => {
      const b = boundsOf(n.d);
      return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    });
  const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < 0.2;
  const STEPS: [string, WeaveSnapshot, WeaveSnapshot][] = [
    ['a first part', bare, half],
    ['a middle part', half, more],
    ['a second part that completes the chapter', half, upTo('james', 1)],
    ['a reread of a first part', half, reread],
  ];

  it.each(STEPS)('%s: no resting glint shows under the shuttle, and nothing else leaves the cloth', (_, prev, next) => {
    const r = revealOf(prev, next, 1, 1)!;
    for (const [weaveOf, rest] of [[prev, r.from], [next, r.to]] as const) {
      const cloth = tapestryCloth(weaveOf, 1)!;
      const at = glints(cloth);
      if (!rest) {
        expect(at).toEqual([]);
        continue;
      }
      expect(at).toHaveLength(2);
      for (const g of at) expect(near(g, rest)).toBe(true);
      const quiet = withoutRestingGlint(cloth, rest);
      expect(glints(quiet)).toEqual([]);
      expect(seams(quiet).items).toEqual(seams(cloth).items.filter((n) => n.kind !== 'draw' || n.style !== 'fill'));
      // Every other layer is the very same node, so its recorded paths are reused.
      quiet.root.items.forEach((n, i) => n.kind === 'group' && n.id === 'seams' ? null : expect(n).toBe(cloth.root.items[i]));
    }
  });

  it.each(STEPS)('%s: the light leaves and lands exactly on the resting places, without a jump', (_, prev, next) => {
    const r = revealOf(prev, next, 1, 1)!;
    if (r.from) expect(near(shuttleAt(r, 0), r.from)).toBe(true);
    if (r.to) expect(near(shuttleAt(r, 1), r.to)).toBe(true);
    // One 60 Hz frame of a 1650 ms reveal moves it under a glow's radius.
    for (let i = 1; i <= 100; i++) {
      const [a, b] = [shuttleAt(r, (i - 1) / 100), shuttleAt(r, i / 100)];
      expect(Math.hypot(a.x - b.x, a.y - b.y), `at ${i}`).toBeLessThan(40);
    }
    // Lit from the resting place at the first moment, and to the last; out at rest, where the cloth's own shows.
    expect([shuttleLight(r, 0), shuttleLight(r, 1)]).toEqual([0, 0]);
    expect(shuttleLight(r, 1e-6)).toBeCloseTo(r.from ? REST_LIGHT : 0, 3);
    expect(shuttleLight(r, 1 - 1e-6)).toBeCloseTo(r.to ? REST_LIGHT : 0, 3);
  });

  it('while it weaves, the light rides the fell line as in a whole chapter', () => {
    const r = revealOf(bare, half, 1, 1)!;
    for (const p of [0.1, 0.4, 0.5, 0.8]) {
      const at = shuttleAt(r, p);
      expect(at.x).toBeCloseTo((W / 2) * p, 6);
      expect(at.y).toBeCloseTo(edgeAt(r, p, at.x), 6);
      expect(shuttleLight(r, p)).toBe(1);
    }
  });

  it('a whole chapter has no resting place: its light is as it was', () => {
    const r = revealOf(upTo('james', 2), upTo('james', 3), 3, 3)!;
    expect([r.from, r.to]).toEqual([null, null]);
    expect([0, 0.004, 0.005, 0.5, 0.995, 0.996, 1].map((p) => shuttleLight(r, p))).toEqual([0, 0, 1, 1, 1, 0, 0]);
    const cloth = tapestryCloth(upTo('james', 3), 3)!;
    expect(withoutRestingGlint(cloth, { x: W / 2, y: 300 })).toBe(cloth);
  });

  it("another part-read chapter's glint stays in the cloth", () => {
    const two = weave('james', [chapter(1, range(1, 10)), chapter(2, range(1, 5))]);
    const r = revealOf(half, two, 2, 2)!;
    expect(r.from).toBeNull();
    const cloth = tapestryCloth(two, 2)!;
    expect(glints(cloth)).toHaveLength(4);
    const left = glints(withoutRestingGlint(cloth, r.to!));
    expect(left).toHaveLength(2);
    for (const g of left) expect(g.x).toBeCloseTo(W / 2, 0);
  });
});

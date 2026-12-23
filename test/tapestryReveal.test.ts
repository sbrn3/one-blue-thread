import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BODY, FELL_LIP, STEP_SPAN, clothShape, edgeAt, fellRuns, revealOf, revealShape, shuttleAt, shuttleLit, stepProgress, type Point, type Reveal } from '../src/tapestry/reveal';
import { visible } from '../src/tapestry/cull';
import { H, W, Y0, Y1, boundary, drawsOf, type Group, type WeaveSnapshot } from '../src/tapestry/scene';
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

// Plate fit-cut: a chapter read in part simply ends. The cloth carries no light
// of its own; only the shuttle's shows, while a step is being woven.
describe('a sitting that ends part-way through a chapter', { timeout: 60_000 }, () => {
  const range = (a: number, b: number) => ids(VERSES).filter((v) => v >= a && v <= b);
  const part = (a: number, b: number) => weave('james', [chapter(1, range(a, b))]);
  const bare = weave('james', []);
  const half = part(1, 10);
  const STEPS: [string, WeaveSnapshot, WeaveSnapshot, number, number][] = [
    ['a first part', bare, half, 0, W / 2],
    ['a middle part', half, part(1, 15), W / 2, 0.75 * W],
    ['a second part that completes the chapter', half, upTo('james', 1), W / 2, W],
    ['a reread of a first part', half, half, 0, W / 2],
  ];

  it.each(['james', 'ecclesiastes', 'psalms'])('%s: nothing glows on the open edge of the finished cloth', (book) => {
    const s = tapestryCloth(weave(book, [chapter(1, range(1, 10)), chapter(2, range(4, 9))]), 1)!;
    const seams = s.root.items.find((n): n is Group => n.kind === 'group' && n.id === 'seams')!;
    expect(drawsOf(seams).length).toBeGreaterThan(0);
    expect(drawsOf(seams).filter((d) => d.style === 'fill')).toEqual([]);
  });

  it.each(STEPS)('%s: the light crosses only the verses being read, on their edge, and is out at both ends', (_, prev, next, x0, x1) => {
    const r = revealOf(prev, next, 1, 1)!;
    const rising = r.runs.length > 0;
    expect([shuttleLit(r, 0), shuttleLit(r, 1)]).toEqual([false, false]);
    const lit = Array.from({ length: 199 }, (_u, i) => (i + 1) / 200).filter((p) => shuttleLit(r, p));
    expect(lit.length).toBeGreaterThan(90);
    for (const p of lit) {
      const at = shuttleAt(r, p);
      expect(at.x).toBeGreaterThanOrEqual(x0);
      expect(at.x).toBeLessThanOrEqual(x1);
      expect(at.y).toBeCloseTo(edgeAt(r, rising ? p : 1, at.x), 6);
    }
    // It starts at the first of them and gets to the last, in even steps.
    expect(shuttleAt(r, lit[0]).x - x0).toBeLessThan(8);
    expect(x1 - shuttleAt(r, lit[lit.length - 1]).x).toBeLessThan(8);
    for (let i = 1; i < lit.length; i++) expect(shuttleAt(r, lit[i]).x - shuttleAt(r, lit[i - 1]).x).toBeCloseTo(shuttleAt(r, lit[1]).x - shuttleAt(r, lit[0]).x, 6);
    // Before the first pick only the earlier cloth shows; at the end, the whole of the next.
    expect([revealShape(r, 0), fellRuns(r, 0), fellRuns(r, 1)]).toEqual([[], [], []]);
    expect(inside(revealShape(r, 1), W - 1, H - 1)).toBe(true);
  });

  it('a whole chapter’s light, new or reread, is as it was', () => {
    for (const r of [revealOf(upTo('james', 2), upTo('james', 3), 3, 3)!, revealOf(upTo('james', 3), upTo('james', 3), 3, 3)!, null]) {
      expect([0, 0.004, 0.005, 0.5, 0.995, 0.996, 1].map((p) => shuttleLit(r, p))).toEqual([false, false, true, true, true, false, false]);
    }
  });
});

// Emulator pass 8 (v8-rp3-c.png): at 2 of ~20 step changes the cloth fell back
// a chapter for 0.15–0.6 s. The progress was set to 0 for the next step while
// the earlier step's pictures were still on screen, so they un-wove.
describe('a step’s pictures only ever show their own progress', () => {
  const [one, two, three] = [1, 2, 3].map((n) => n * STEP_SPAN);

  it('the clock set on to the next step leaves the earlier one complete, however late React commits', () => {
    const r = revealOf(upTo('james', 1), upTo('james', 2), 2, 2)!;
    for (const clock of [one + 1, two, two + 0.3, two + 1, three]) {
      expect(revealShape(r, stepProgress(clock, one))).toEqual(revealShape(r, 1));
      expect(shuttleLit(r, stepProgress(clock, one))).toBe(false);
    }
  });

  it('pictures committed before the clock reaches them show nothing woven yet', () => {
    const r = revealOf(upTo('james', 2), upTo('james', 3), 3, 3)!;
    for (const clock of [0, one, one + 0.6, one + 1, two]) expect(revealShape(r, stepProgress(clock, two))).toEqual([]);
  });

  it('runs 0 to 1 over its own stretch', () => {
    expect([0, 0.25, 0.5, 1].map((p) => stepProgress(three + p, three))).toEqual([0, 0.25, 0.5, 1]);
  });

  it('the cloth reads the clock only through its step, in layers of that step’s own', () => {
    const src = readFileSync(join(__dirname, '..', 'src/ui/art/Tapestry.tsx'), 'utf8');
    const layers = src.slice(src.indexOf('function StepLayers('), src.indexOf('const STAR_PATH'));
    expect(layers.match(/clock\.value/g)!.length).toBe(layers.match(/stepProgress\(clock\.value, start\)/g)!.length);
    expect(src).toMatch(/<StepLayers key=\{start\}/);
    // Every write is a step's own stretch, or a start past them all; a resumed step is never set back.
    expect(src).toMatch(/if \(!resumed\) clock\.value = step\.start;/);
    const writes = [...src.matchAll(/clock\.value = (.*);/g)].map((m) => m[1].split(',')[0]);
    expect(writes.sort()).toEqual(['nextStart()', 'step.start', 'withTiming(step.start + 1']);
  });
});

// Device pass 9 (v9-e2-w1.png): at the end of a step the earlier picture was
// already hidden while the next one's clip still stood at an older progress:
// the right 45% blank, then both borders and the fringe, for 0.14–0.4 s.
describe('no late or missed update can leave a hole in the cloth', () => {
  const art = revealOf(upTo('james', 2), upTo('james', 3), 3, 3)!;
  const SHAPES: [string, Reveal | null][] = [
    ['a rising band', art],
    ['part of a chapter', revealOf(weave('james', [chapter(1, ids(10))]), upTo('james', 1), 1, 1)],
    ['a reread', revealOf(upTo('james', 5), upTo('james', 5), 2, 2)],
    ['a pause', null],
  ];
  const points = xs.map((x) => Math.min(W - 0.5, x + 0.5)).flatMap((x) => Array.from({ length: 126 }, (_, i) => [x, i * 4 + 0.5] as const));
  /** The earlier picture: whatever the progress. */
  const earlier = (y: number) => y > BODY[0] && y < BODY[1];

  it.each(SHAPES)('%s: at every progress each point has the earlier picture or the next', (_, r) => {
    for (const p of [-1, 0, 0.004, ...PS, 0.996, 0.9999, 1, 2]) {
      const shape = clothShape(r, p);
      const bare = points.filter(([x, y]) => !earlier(y) && !inside(shape, x, y));
      expect(bare, `p ${p}`).toEqual([]);
    }
  });

  it.each(SHAPES)('%s: only the earlier cloth at 0, only the next at 1', (_, r) => {
    const [start, end] = [clothShape(r, 0), clothShape(r, 1)];
    for (const [x, y] of points) {
      // The edging is the next picture's from the start; it is the same on both.
      if (y > BODY[0] + 1 && y < BODY[1] - 1) expect(inside(start, x, y)).toBe(false);
      expect(inside(end, x, y)).toBe(true);
    }
    // The two overlap at the seams, so no hairline parts them there.
    for (const y of [BODY[0] + 0.5, BODY[1] - 0.5]) expect(inside(start, W / 2, y)).toBe(true);
  });

  it('the edging is the same on every cloth, so it may always be the next picture’s', { timeout: 60_000 }, () => {
    const edging = (s: WeaveSnapshot) =>
      JSON.stringify(visible(tapestryCloth(s, 1)!.root, [{ x0: 0, y0: 0, x1: W, y1: BODY[0] + 1 }, { x0: 0, y0: BODY[1] - 1, x1: W, y1: H }]));
    const bare = edging(weave('james', []));
    expect(bare.length).toBeGreaterThan(10_000);
    for (const s of [upTo('james', 3), upTo('james', 5), upTo('ecclesiastes', 12), { ...upTo('jonah', 4), chapterTotal: 4 }]) expect(edging(s) === bare, s.book).toBe(true);
  });

  it('every cloth is solid through BODY: opaque ground from border edge to border edge', () => {
    const root = tapestryCloth(weave('james', []), 1)!.root;
    // Full-width opaque rectangles, top to bottom, that meet with no gap.
    const grounds = drawsOf(root)
      .filter((d) => d.style === 'fill' && d.alpha === 1)
      .flatMap((d) => [...d.d.matchAll(/M0 ([\d.]+)L760 \1L760 ([\d.]+)L0 \2Z/g)].map((m) => [Number(m[1]), Number(m[2])]))
      .sort((a, b) => a[0] - b[0]);
    let to = grounds[0][0];
    expect(to).toBeLessThan(BODY[0]);
    for (const [y0, y1] of grounds) {
      expect(y0).toBeLessThanOrEqual(to);
      to = Math.max(to, y1);
    }
    expect(to).toBeGreaterThan(BODY[1]);
  });
});

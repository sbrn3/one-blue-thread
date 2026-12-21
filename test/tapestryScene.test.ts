import { afterEach, describe, expect, it, vi } from 'vitest';
import { JAMES, hasTapestry, jamesCloth, jamesInk, jamesView } from '../src/tapestry/james';
import {
  H,
  HEADER_RATIO,
  Pen,
  SCENE_VERSION,
  W,
  Y0,
  Y1,
  bandMasks,
  boundary,
  boundsOf,
  clothScene,
  drawsOf,
  groupsOf,
  inkScene,
  intervalsOf,
  objectSeed,
  parsePaint,
  pointsOf,
  printPalette,
  seed,
  type Scene,
  type WeaveSnapshot,
} from '../src/tapestry/scene';
import { MAX_ART_PATHS, seed as artSeed } from '../src/ui/art/geometry';

// tapestry-art S02 — James, from ink to cloth. The suite can't render (Node
// only, AGENTS.md), so it checks the draw commands both renderers replay:
// determinism, registration between the ink and the dyed pass, the five Read
// windows, bare warp, partial band masks and the path budget. Raster texture,
// performance and feel are the dev-client gate's.

const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const LENGTHS = [27, 26, 18, 17, 20]; // James in the bundled WEB

function snap(chapters: [number, number[]][]): WeaveSnapshot {
  return {
    book: 'james',
    chapterTotal: 5,
    chapters: chapters.map(([chapter, covered]) => ({ chapter, verseIds: ids(LENGTHS[chapter - 1]), covered })),
  };
}
const FULL = snap(LENGTHS.map((n, i) => [i + 1, ids(n)]));
const EMPTY = snap([]);

const textOf = (s: Scene) => drawsOf(s.root).reduce((n, d) => n + d.d.length, 0);
const group = (s: Scene, id: string) => groupsOf(s.root).find((g) => g.id === id);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the scene is fixed by its inputs', () => {
  it('draws the same commands for the same history, on any date, without Math.random', { timeout: 30_000 }, () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Math.random');
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T06:00:00'));
    const half = snap([[1, ids(27)], [2, ids(12)]]);
    const first = [jamesCloth(half), jamesCloth(FULL), inkScene(JAMES)].map((s) => JSON.stringify(s));
    vi.setSystemTime(new Date('2027-07-19T22:30:00'));
    const second = [jamesCloth(half), jamesCloth(FULL), inkScene(JAMES)].map((s) => JSON.stringify(s));
    expect(second).toEqual(first);
    expect(random).not.toHaveBeenCalled();
    expect(jamesInk()).toBe(jamesInk());
  });

  it('ports the study PRNG and keeps a fixed seed per book, panel, object and detail', () => {
    const r = seed(108);
    const s = artSeed(108);
    expect([r(), r(), r()]).toEqual([s(), s(), s()]);
    const table = { olive: 31 };
    expect(objectSeed(table, SCENE_VERSION, 'james', 0, 'olive')).toBe(31);
    const other = objectSeed(table, SCENE_VERSION, 'james', 0, 'olive', 1);
    expect(other).not.toBe(31);
    expect(objectSeed(table, SCENE_VERSION, 'james', 0, 'olive', 1)).toBe(other);
    expect(objectSeed(table, SCENE_VERSION, 'james', 1, 'olive')).not.toBe(objectSeed(table, SCENE_VERSION, 'james', 0, 'olive', 1));
    expect(objectSeed(table, SCENE_VERSION + 1, 'james', 0, 'olive')).not.toBe(31);
  });

  it('emits only finite, quantised coordinates, valid paints and unique stable ids', { timeout: 30_000 }, () => {
    for (const s of [jamesInk(), jamesCloth(FULL), jamesCloth(EMPTY)]) {
      const all = [...groupsOf(s.root).map((g) => g.id), ...drawsOf(s.root).map((d) => d.id)];
      expect(new Set(all).size).toBe(all.length);
      for (const d of drawsOf(s.root)) {
        expect(d.d, d.id).toMatch(/^M/);
        expect(d.d, d.id).not.toMatch(/NaN|Infinity|undefined/);
        for (const [x, y] of pointsOf(d.d)) {
          expect(Number.isFinite(x) && Number.isFinite(y), d.id).toBe(true);
          expect(Math.abs((x * 16) % 1), d.id).toBe(0);
        }
        expect(d.alpha).toBeGreaterThan(0);
        expect(d.alpha).toBeLessThanOrEqual(1);
        if (d.style === 'stroke') expect(d.width).toBeGreaterThan(0);
      }
    }
  });
});

describe('ink and cloth are one drawing', () => {
  const shared = (s: Scene) =>
    s.supports.filter((p) => /^(hills|field|water|cottage|olive|sky\/open)/.test(p.id)).map((p) => JSON.stringify(p));

  it('registers the ridges, shore, field, cottage, doorway and olive limbs identically in both passes', { timeout: 30_000 }, () => {
    const ink = shared(jamesInk());
    expect(ink.length).toBeGreaterThan(40);
    expect(shared(jamesCloth(FULL))).toEqual(ink);
    // Bare warp keeps the geometry for placement, never the paint.
    expect(shared(jamesCloth(EMPTY))).toEqual(ink);
    const kinds = new Set(jamesInk().supports.map((p) => p.kind));
    for (const k of ['branch', 'water', 'bank', 'flow', 'field', 'ledge', 'doorway', 'sky', 'ridge']) expect(kinds, k).toContain(k);
    expect(jamesCloth(FULL).supports.map((p) => p.kind)).toContain('slope');
  });

  it('protects the sun, the cottage, the border and the counting row', { timeout: 30_000 }, () => {
    const ids = jamesCloth(FULL).protected.map((p) => p.id);
    for (const id of ['sun', 'cottage', 'border/top', 'border/bottom', 'count/1', 'count/5']) expect(ids).toContain(id);
    expect(jamesInk().protected.map((p) => p.id)).toEqual(expect.arrayContaining(['sun', 'cottage']));
  });

  it('keeps every olive limb on its parent: each bough grows from the end of another, or the trunk', () => {
    const limbs = jamesInk().supports.filter((p) => p.kind === 'branch');
    expect(limbs.length).toBeGreaterThan(60);
    const ends = limbs.map((l) => `${l.points![4]},${l.points![5]}`);
    const roots = limbs.filter((l) => !ends.includes(`${l.points![0]},${l.points![1]}`));
    expect(roots).toHaveLength(4); // the four limbs out of the trunk
    for (const l of limbs) {
      expect(l.points).toHaveLength(6);
      expect(l.width!).toBeGreaterThan(0);
      // The support's curve is the drawn curve: same start and end.
      const pts = pointsOf(l.d);
      expect(pts[0]).toEqual([l.points![0], l.points![1]]);
      expect(pts[pts.length - 1]).toEqual([l.points![4], l.points![5]]);
    }
  });

  it('registers a support under a reflected, rotated transform exactly where it is drawn', () => {
    const pen = new Pen('t');
    pen.place(400, 300, -0.8, 0.3, () => {
      const p = pen.path().moveTo(0, 0).quadraticCurveTo(20, -10, 40, -30);
      pen.draw(p, null, '#000000', 2);
      pen.support({ id: 'bough', kind: 'branch', d: p, depth: 1, points: [0, 0, 20, -10, 40, -30], width: 2 });
    });
    const [s] = pen.supports;
    const drawn = pointsOf(drawsOf(pen.root)[0].d);
    expect(drawn).toEqual([
      [s.points![0], s.points![1]],
      [s.points![2], s.points![3]],
      [s.points![4], s.points![5]],
    ]);
    // Reflected: x runs back from the origin.
    expect(s.points![4]).toBeLessThan(400);
    expect(s.width).toBe(1.625); // 2 × 0.8, to 1/16
    expect(drawsOf(pen.root)[0].width).toBeCloseTo(1.6);
  });

  it('the ink pass is light-independent: every paint is a print role the reading light resolves', () => {
    for (const d of drawsOf(jamesInk().root)) {
      expect(typeof d.paint === 'string' && !d.paint.startsWith('#'), d.id).toBe(true);
    }
    for (const dark of [false, true]) {
      const p = printPalette('#faf5e8', '#1b3884', '#e0502a', dark);
      for (const v of Object.values(p)) expect(v).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(parsePaint('@inkbc')).toEqual({ paint: 'ink', alpha: 0xbc / 255 });
    expect(parsePaint('#fff4c934')).toEqual({ paint: '#fff4c9', alpha: 0x34 / 255 });
    expect(() => parsePaint('@nope')).toThrow();
  });
});

describe('Read’s five windows', () => {
  it('crops each chapter from the one drawing at the header ratio; the last pulls back to the whole', () => {
    const views = [1, 2, 3, 4, 5].map(jamesView);
    expect(new Set(views.map((v) => v.join())).size).toBe(5);
    for (const [x, y, w, h] of views) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(W);
      expect(y + h).toBeLessThanOrEqual(Y1);
      expect(h / w).toBeCloseTo(HEADER_RATIO, 3);
    }
    expect(views[4][0]).toBe(0);
    expect(views[4][2]).toBe(W);
    // A chapter outside the book falls back to the nearest window, never a blank one.
    expect(jamesView(9)).toEqual(views[4]);
    expect(jamesView(0)).toEqual(views[0]);
  });

  it('every window frames a landmark of the shared drawing', () => {
    const ink = jamesInk();
    const marks = [...ink.protected.filter((p) => p.id === 'sun' || p.id === 'cottage'), ...ink.supports.filter((p) => p.id === 'olive/limb0')];
    for (let c = 1; c <= 5; c++) {
      const [x, y, w, h] = jamesView(c);
      const framed = marks.filter((m) => {
        const b = boundsOf(m.d);
        return b.x1 > x && b.x0 < x + w && b.y1 > y && b.y0 < y + h;
      });
      expect(framed.length, `James ${c}`).toBeGreaterThan(0);
    }
  });

  it('only James has a tapestry for now', () => {
    expect(hasTapestry('james')).toBe(true);
    expect(hasTapestry('ecclesiastes')).toBe(false);
    expect(hasTapestry('psalms')).toBe(false);
  });
});

describe('bands and masks', () => {
  it('bare warp: no plate, no seams, no counted chapter', { timeout: 30_000 }, () => {
    const s = jamesCloth(EMPTY);
    expect(s.bands).toEqual([]);
    expect(group(s, 'woven')).toBeUndefined();
    expect(group(s, 'plate')).toBeUndefined();
    expect(drawsOf(group(s, 'seams')!)).toEqual([]);
    expect(drawsOf(group(s, 'count')!).some((d) => d.paint === '#ce7738')).toBe(false);
    expect(group(s, 'warp')).toBeDefined();
    expect(group(s, 'border')).toBeDefined();
  });

  it('a whole book weaves five whole bands and counts five chapters', { timeout: 30_000 }, () => {
    const s = jamesCloth(FULL);
    expect(s.bands.map((b) => [b.band, b.complete])).toEqual([1, 2, 3, 4, 5].map((n) => [n, true]));
    expect(drawsOf(group(s, 'seams')!)).toEqual([]);
    const lit = drawsOf(group(s, 'count')!).filter((d) => d.paint === '#ce7738' && d.style === 'fill');
    expect(lit.reduce((n, d) => n + (d.d.match(/M/g) ?? []).length, 0)).toBe(5);
  });

  it('reveals only the recorded verse interval of a split sitting, inside its own band', { timeout: 30_000 }, () => {
    const s = jamesCloth(snap([[1, ids(12)]]));
    const [band] = s.bands;
    expect(band.intervals).toEqual([[0, Math.round(((12 / 27) * W) * 16) / 16]]);
    expect(band.complete).toBe(false);
    const b = boundsOf(band.d);
    expect(b.x0).toBe(-2);
    expect(b.x1).toBeCloseTo((12 / 27) * W, 1);
    for (const [x, y] of pointsOf(band.d)) {
      expect(y).toBeGreaterThanOrEqual(boundary(JAMES, 1, x) - 0.05);
      expect(y).toBeLessThanOrEqual(Y1 + 3);
    }
    expect(group(s, 'woven')!.clip).toBe(band.d);
    // The edge of the woven run is seamed, and the shuttle rests at its end.
    expect(drawsOf(group(s, 'seams')!).length).toBeGreaterThan(0);
    // The rest of that sitting, later, completes the band: the same cloth as whole.
    const both = jamesCloth(snap([[1, [...ids(27).slice(12), ...ids(12)]]]));
    expect(both.bands[0].complete).toBe(true);
    expect(JSON.stringify(both.bands)).toBe(JSON.stringify(jamesCloth(snap([[1, ids(27)]])).bands));
  });

  it('weaves a chapter read out of order in its own band, never below or above it', { timeout: 30_000 }, () => {
    const s = jamesCloth(snap([[3, ids(18)]]));
    expect(s.bands.map((b) => b.band)).toEqual([3]);
    for (const [x, y] of pointsOf(s.bands[0].d)) {
      expect(y).toBeGreaterThanOrEqual(boundary(JAMES, 3, x) - 0.05);
      expect(y).toBeLessThanOrEqual(boundary(JAMES, 2, x) + 0.05);
    }
  });

  it('keeps every band apart, so a fresh band never overwrites an earlier one', () => {
    for (let x = -2; x <= W + 2; x += 1) {
      for (let j = 1; j <= 5; j++) {
        expect(boundary(JAMES, j, x), `${j} at ${x}`).toBeLessThan(boundary(JAMES, j - 1, x));
      }
      expect(boundary(JAMES, 0, x)).toBe(Y1);
      expect(boundary(JAMES, 5, x)).toBeCloseTo(Y0, 6);
    }
  });

  it('maps a sparse chapter by its real ids and ignores chapters the panel does not hold', () => {
    expect(intervalsOf({ chapter: 1, verseIds: [1, 2, 4, 5], covered: [1, 2] })).toEqual([[0, W / 2]]);
    expect(intervalsOf({ chapter: 1, verseIds: [1, 2, 3, 4], covered: [1, 3, 4] })).toEqual([
      [0, W / 4],
      [W / 2, W],
    ]);
    expect(intervalsOf({ chapter: 1, verseIds: [], covered: [] })).toEqual([]);
    const masks = bandMasks(JAMES, { book: 'james', chapterTotal: 5, chapters: [{ chapter: 7, verseIds: ids(3), covered: ids(3) }] });
    expect(masks).toEqual([]);
  });

  it('seams only the woven edge with no band above it', { timeout: 30_000 }, () => {
    const s = clothScene(JAMES, snap([[1, ids(27)], [2, ids(26)], [4, ids(17)]]));
    const seams = drawsOf(group(s, 'seams')!);
    // Band 2's top (band 3 unwoven) and band 4's top (band 5 unwoven): an outline and a light thread each.
    expect(seams.reduce((n, d) => n + (d.d.match(/M/g) ?? []).length, 0)).toBe(4);
  });
});

describe('cost', () => {
  it('keeps Read’s ink within the existing SVG art budget', () => {
    const ink = jamesInk();
    expect(drawsOf(ink.root).length).toBeLessThanOrEqual(MAX_ART_PATHS);
    expect(textOf(ink)).toBeLessThan(600_000);
  });

  it('pools the cloth’s threads by paint: a few hundred paths, not one per thread', { timeout: 30_000 }, () => {
    const full = jamesCloth(FULL);
    const n = drawsOf(full.root).length;
    expect(n).toBeLessThan(700);
    expect(textOf(full)).toBeLessThan(1_800_000);
    // Coverage changes the mask, never the fan-out: a split sitting costs about the same.
    const half = jamesCloth(snap([[1, ids(27)], [2, ids(12)]]));
    expect(Math.abs(drawsOf(half.root).length - n)).toBeLessThanOrEqual(8);
    // Grain, warp and border don't depend on the history at all.
    expect(JSON.stringify(group(half, 'grain'))).toBe(JSON.stringify(group(full, 'grain')));
    expect(full.width / full.height).toBe(W / H);
  });
});

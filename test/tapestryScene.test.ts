import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { JAMES, jamesCloth, jamesInk, jamesView } from '../src/tapestry/james';
import {
  RIVER,
  VALLEY,
  fieldSurface,
  hasTapestry,
  samplePath,
  tapestryCloth,
  tapestryInk,
  tapestryView,
  valleyCloth,
  valleyInk,
} from '../src/tapestry/valley';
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

  it('emits only finite, quantised coordinates, valid paints and unique stable ids', { timeout: 90_000 }, () => {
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

  it('James and Ecclesiastes have a tapestry; an id outside the canon keeps its fallback', () => {
    expect(hasTapestry('james')).toBe(true);
    expect(hasTapestry('ecclesiastes')).toBe(true);
    // S05 weaves every book of the canon (test/tapestryCanon.test.ts); an unknown id has none.
    expect(hasTapestry('genesis')).toBe(true);
    expect(hasTapestry('nowhere')).toBe(false);
    expect(tapestryInk('nowhere')).toBeNull();
    expect(tapestryView('nowhere', 1)).toBeNull();
    expect(tapestryCloth({ book: 'nowhere', chapterTotal: 50, chapters: [] })).toBeNull();
    // A history that disagrees with the bundled book keeps its cloth.
    expect(tapestryCloth({ book: 'psalms', chapterTotal: 149, chapters: [] })).toBeNull();
    expect(tapestryInk('james')).toBe(jamesInk());
    expect(tapestryView('james', 3)).toEqual(jamesView(3));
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
    // Leaves and ears that overlap need paths of their own to keep the study's order: 442, no more path text.
    expect(drawsOf(ink.root).length).toBeLessThanOrEqual(MAX_ART_PATHS + 50);
    expect(textOf(ink)).toBeLessThan(600_000);
  });

  it('pools the cloth’s threads by paint: about a thousand paths, not one per thread (over 20,000)', { timeout: 30_000 }, () => {
    const full = jamesCloth(FULL);
    const n = drawsOf(full.root).length;
    expect(n).toBeLessThan(1_200);
    expect(textOf(full)).toBeLessThan(1_800_000);
    // Coverage changes the mask, never the fan-out: a split sitting costs about the same.
    const half = jamesCloth(snap([[1, ids(27)], [2, ids(12)]]));
    expect(Math.abs(drawsOf(half.root).length - n)).toBeLessThanOrEqual(8);
    // Grain, warp and border don't depend on the history at all.
    expect(JSON.stringify(group(half, 'grain'))).toBe(JSON.stringify(group(full, 'grain')));
    expect(full.width / full.height).toBe(W / H);
  });
});


// ---------------------------------------------------------------------------
// tapestry-art S03 — Ecclesiastes by moonlight.

const ECC = [18, 26, 22, 16, 20, 12, 29, 17, 18, 20, 10, 14]; // Ecclesiastes in the bundled WEB
function esnap(chapters: [number, number[]][]): WeaveSnapshot {
  return {
    book: 'ecclesiastes',
    chapterTotal: 12,
    chapters: chapters.map(([chapter, covered]) => ({ chapter, verseIds: ids(ECC[chapter - 1]), covered })),
  };
}
const EFULL = esnap(ECC.map((n, i) => [i + 1, ids(n)]));
const EEMPTY = esnap([]);
const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');

/** Even-odd point-in-polygon over a sampled outline. */
function inside(poly: [number, number][], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const nearest = (line: [number, number][], x: number, y: number) => Math.min(...line.map(([u, v]) => Math.hypot(u - x, v - y)));
const angle = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

describe('James is untouched by the valley', () => {
  it('draws byte-identical James commands, supports and windows to S02', { timeout: 30_000 }, () => {
    // Re-pinned 2026-12-23 when overlapping shapes went back to the study's paint order (tapestryPaintOrder);
    // the partial cloth again when its resting gold star went (plate fit-cut), from cb9baf6c….
    expect(digest(jamesInk())).toBe('6b9d3dbf9c2244c4c6d34c7fd0d34aebe900611b0432e1c6531ac13946b13d26');
    expect(digest(jamesCloth(FULL))).toBe('f63323b8ff93d2ba934d51f6dbfb2400322f5420ac84103ab75ff653c24fb69f');
    expect(digest(jamesCloth(EMPTY))).toBe('78a7aef7be76c06188e9807bd43fd2caf1b506b45de7006a6942c45b31d06701');
    expect(digest(jamesCloth(snap([[1, ids(12)], [3, ids(18)]])))).toBe('96a236ac90ddf39cca7ba89912dec0f5dc42983fc6c64b5d71a8506ca6682c33');
    expect(digest([1, 2, 3, 4, 5, 9].map(jamesView))).toBe('91aa4c760b37f19358d27db3bae53050df9e305f5b678a788f06bf1f5b4c51fb');
  });
});

describe('the valley is fixed by its inputs', () => {
  it('draws the same commands for the same history, on any date, without Math.random', { timeout: 30_000 }, () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Math.random');
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T06:00:00'));
    const part = esnap([[1, ids(18)], [6, ids(5)]]);
    const first = [valleyCloth(part), valleyCloth(EFULL), inkScene(VALLEY)].map(digest);
    vi.setSystemTime(new Date('2027-07-19T22:30:00'));
    const second = [valleyCloth(part), valleyCloth(EFULL), inkScene(VALLEY)].map(digest);
    expect(second).toEqual(first);
    expect(random).not.toHaveBeenCalled();
    expect(valleyInk()).toBe(valleyInk());
    expect(tapestryInk('ecclesiastes')).toBe(valleyInk());
    expect(digest(tapestryCloth(part))).toBe(first[0]);
  });

  it('emits only finite, quantised coordinates, valid paints and unique stable ids', { timeout: 90_000 }, () => {
    for (const s of [valleyInk(), valleyCloth(EFULL), valleyCloth(EEMPTY)]) {
      const all = [...groupsOf(s.root).map((g) => g.id), ...drawsOf(s.root).map((d) => d.id)];
      expect(new Set(all).size).toBe(all.length);
      for (const d of drawsOf(s.root)) {
        expect(d.d, d.id).toMatch(/^M/);
        expect(d.d, d.id).not.toMatch(/NaN|Infinity|undefined/);
        for (const [x, y] of pointsOf(d.d)) expect(Math.abs((x * 16) % 1) + Math.abs((y * 16) % 1), d.id).toBe(0);
        expect(d.alpha).toBeGreaterThan(0);
        expect(d.alpha).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('the valley: ink and cloth share one frame', () => {
  // The study draws its ridges, cypresses and leaves anew in each medium (tapestryValleyStudy.test.ts holds each to it).
  const drawn = /^(hills\/|sky\/open|tree\/)/;
  const geometry = (s: Scene) => ({
    supports: s.supports.filter((p) => !drawn.test(p.id)).map((p) => JSON.stringify(p)),
    protected: s.protected.filter((p) => !/^(border|count)\//.test(p.id) && !drawn.test(p.id)).map((p) => JSON.stringify(p)),
    ids: [...s.supports, ...s.protected.filter((p) => !/^(border|count)\//.test(p.id)), ...(s.occluders ?? [])].map((p) => p.id),
  });

  it('registers fields, river, banks, flow, boughs, joints, dial and moon identically, with the same ridges and groves by name', { timeout: 30_000 }, () => {
    const ink = geometry(valleyInk());
    expect(ink.supports.length).toBeGreaterThan(50);
    expect(geometry(valleyCloth(EFULL))).toEqual(ink);
    // Bare warp keeps the geometry for placement, never the paint.
    expect(geometry(valleyCloth(EEMPTY))).toEqual(ink);
    const kinds = new Set(valleyInk().supports.map((p) => p.kind));
    for (const k of ['branch', 'joint', 'water', 'bank', 'flow', 'field', 'ridge', 'sky', 'arc']) expect(kinds, k).toContain(k);
    const prot = valleyInk().protected.map((p) => p.id);
    for (const id of ['moon', 'dial/phase0', 'dial/phase3', 'dial/phase6', 'tree/west0', 'tree/east3']) expect(prot).toContain(id);
    expect(valleyInk().occluders!.map((o) => o.id)).toEqual(['grove/west', 'bough/west', 'grove/east', 'bough/east']);
  });

  it('the ink pass is light-independent: every paint is a print role', () => {
    for (const d of drawsOf(valleyInk().root)) expect(typeof d.paint === 'string' && !d.paint.startsWith('#'), d.id).toBe(true);
  });

  it('keeps the moon, its seven phases and the dial arc; the crescent is cut by a reversed circle', () => {
    const s = valleyCloth(EFULL);
    const arc = s.supports.find((p) => p.id === 'dial/arc')!;
    expect(arc.kind).toBe('arc');
    expect(arc.points).toEqual([209, 179, 380, 60, 551, 179]);
    for (let i = 0; i <= 6; i++) {
      const b = boundsOf(s.protected.find((p) => p.id === `dial/phase${i}`)!.d);
      const [x, y] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
      expect(((x - 380) / 171) ** 2 + ((y - 179) / 119) ** 2).toBeCloseTo(1, 2);
    }
    const moon = drawsOf(group(s, 'sky/moon')!);
    expect(moon.some((d) => /A[\d.]+ [\d.]+ 0 1 1 /.test(d.d))).toBe(true);
    // Negative space: no plate star within the moon's halo.
    const halo = boundsOf(s.protected.find((p) => p.id === 'moon')!.d);
    expect((halo.x0 + halo.x1) / 2).toBe(380);
    expect((halo.y0 + halo.y1) / 2).toBe(130);
  });

  it('paints in semantic depth order: sky, dial, hills, fields, river, groves and boughs, then the meadow', { timeout: 30_000 }, () => {
    const order = groupsOf(valleyCloth(EFULL).root).map((g) => g.id);
    const at = (id: string) => {
      const i = order.indexOf(id);
      expect(i, id).toBeGreaterThanOrEqual(0);
      return i;
    };
    const seq = ['sky', 'sky/moon', 'dial', 'hills', 'fields', 'river', 'grove/west', 'bough/west', 'grove/east', 'bough/east', 'flowers'].map(at);
    expect([...seq].sort((a, b) => a - b)).toEqual(seq);
    // All of it inside the woven plate.
    expect(seq[0]).toBeGreaterThan(at('plate'));
  });
});

describe('the river runs between its banks', () => {
  const s = valleyInk();
  const by = (id: string) => s.supports.find((p) => p.id === id)!;

  it('is the study’s outline, drawn and supported as one connected polygon', () => {
    expect(RIVER).toBe(
      'M379 220C474 235 334 237 361 250C385 261 537 249 523 284C512 316 292 289 292 326C290 361 539 334 573 431H303C347 389 186 379 214 323C238 273 493 293 491 277C489 262 342 270 346 252C351 234 452 238 373 221Z',
    );
    const water = by('water/river');
    expect(water.d.match(/M/g)).toHaveLength(1);
    const fill = drawsOf(group(s, 'river')!).find((d) => d.style === 'fill')!;
    expect(fill.d).toBe(water.d);
    // Every glint is clipped to the same water.
    expect(groupsOf(group(s, 'river')!).some((g) => g.clip === water.d)).toBe(true);
  });

  it('puts every current sample inside the water, clear of both banks', () => {
    const [outline] = samplePath(by('water/river').d.replace(/H303/, 'L303 431'), 64);
    const east = samplePath(by('river/bank/east').d, 64)[0];
    const west = samplePath(by('river/bank/west').d, 64)[0];
    const flow = by('river/flow');
    const pts = flow.points!;
    expect(pts.length / 2).toBeGreaterThan(24);
    for (let i = 0; i < pts.length; i += 2) {
      const [x, y] = [pts[i], pts[i + 1]];
      expect(inside(outline, x, y), `${x},${y}`).toBe(true);
      // Between the banks: never on either, and about midway (the far source is only a few units wide).
      const [e, w] = [nearest(east, x, y), nearest(west, x, y)];
      expect(Math.min(e, w), `${x},${y}`).toBeGreaterThan(1);
      expect(Math.abs(e - w), `${x},${y}`).toBeLessThanOrEqual(Math.max(1, 0.15 * (e + w)));
    }
    // Downstream: the current starts at the source and reaches the foot of the cloth.
    expect(pts[1]).toBeLessThan(222);
    expect(pts[pts.length - 1]).toBeGreaterThan(400);
    // The banks meet the outline at both ends.
    expect(east[0]).toEqual([379, 220]);
    expect(east[east.length - 1]).toEqual([573, 431]);
    expect(west[0]).toEqual([373, 221]);
    expect(west[west.length - 1]).toEqual([303, 431]);
  });
});

describe('the almond boughs', () => {
  const s = valleyInk();
  const side = (name: string) => s.supports.filter((p) => p.id.startsWith(`bough/${name}/`));

  it('grows every limb from the trunk or another limb, and every joint on a limb', () => {
    for (const name of ['west', 'east']) {
      const limbs = side(name).filter((p) => p.kind === 'branch');
      expect(limbs).toHaveLength(6);
      const lines = limbs.map((l) => samplePath(l.d, 48)[0]);
      // The trunk's upper reach continues its lower; the other four branch off a limb.
      expect(lines[1][0]).toEqual(lines[0][lines[0].length - 1]);
      for (let i = 2; i < 6; i++) {
        const [x, y] = lines[i][0];
        const gap = Math.min(...lines.filter((_, j) => j !== i).map((l) => nearest(l, x, y)));
        // Within one limb's stroke (10 units): the strokes overlap, so the limb is attached.
        expect(gap, `${name} limb${i}`).toBeLessThanOrEqual(10);
      }
      const joints = side(name).filter((p) => p.kind === 'joint');
      expect(joints).toHaveLength(19);
      for (const j of joints) {
        const [x, y] = j.points!;
        const gap = Math.min(...lines.map((l) => nearest(l, x, y)));
        // The joint's disc (6) overlaps its limb's stroke (half of 10): leaves and blossom sit on wood.
        expect(gap, j.id).toBeLessThanOrEqual(11);
        expect(Number.isFinite(j.tangent!)).toBe(true);
      }
    }
  });

  it('mirrors the east bough exactly: x reflected, tangents turned', () => {
    const west = side('west');
    const east = side('east');
    expect(east.map((p) => p.id.replace('east', 'west'))).toEqual(west.map((p) => p.id));
    west.forEach((w, i) => {
      const e = east[i];
      for (let k = 0; k < w.points!.length; k += 2) {
        expect(e.points![k]).toBeCloseTo(W - w.points![k], 6);
        expect(e.points![k + 1]).toBe(w.points![k + 1]);
      }
      if (w.tangent !== undefined) expect(angle(e.tangent!)).toBeCloseTo(angle(Math.PI - w.tangent), 6);
    });
  });

  it('keeps base blossoms apart from the verse bloom, which only the ink shows for now', { timeout: 30_000 }, () => {
    const cloth = valleyCloth(EFULL);
    // Blossom centres: six base blossoms a side on the cloth, all nineteen joints and tips in ink.
    const centres = (sc: Scene, name: string, paint: string) =>
      drawsOf(group(sc, `bough/${name}/blossom`)!)
        .filter((d) => d.paint === paint && d.style === 'fill')
        .reduce((n, d) => n + d.d.split('M').length - 1, 0);
    for (const name of ['west', 'east']) {
      expect(centres(cloth, name, '#a93442'), name).toBe(6);
      // Thirteen buds wait for the verse.
      expect(centres(cloth, name, '#bd3c44') + centres(cloth, name, '#f16148'), name).toBe(13);
    }
  });

  it('turns a reflected support’s tangent with the reflection', () => {
    const pen = new Pen('t');
    pen.place(W, 0, -1, 0, () => pen.support({ id: 'j', kind: 'joint', d: 'M0 0', depth: 0, tangent: 0.3 }), 1);
    expect(angle(pen.supports[0].tangent!)).toBeCloseTo(Math.PI - 0.3, 9);
  });
});

describe('Read’s twelve windows', () => {
  it('crops each chapter from the one drawing at the header ratio; the last pulls back to the whole', () => {
    const views = ECC.map((_, i) => tapestryView('ecclesiastes', i + 1)!);
    expect(new Set(views.map((v) => v.join())).size).toBe(12);
    for (const [x, y, w, h] of views) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(W);
      expect(y + h).toBeLessThanOrEqual(Y1);
      expect(h / w).toBeCloseTo(HEADER_RATIO, 3);
    }
    expect(views[11]).toEqual([0, 45, 760, 292]);
    expect(tapestryView('ecclesiastes', 13)).toEqual(views[11]);
    expect(tapestryView('ecclesiastes', 0)).toEqual(views[0]);
  });

  it('every window frames the moon, the river or a bough of the shared drawing', () => {
    const ink = valleyInk();
    const marks = [
      ...ink.protected.filter((p) => p.id === 'moon'),
      ...ink.supports.filter((p) => p.id === 'water/river' || /^bough\/\w+\/limb1$/.test(p.id)),
    ];
    for (let c = 1; c <= 12; c++) {
      const [x, y, w, h] = tapestryView('ecclesiastes', c)!;
      const framed = marks.filter((m) => {
        const b = boundsOf(m.d);
        return b.x1 > x && b.x0 < x + w && b.y1 > y && b.y0 < y + h;
      });
      expect(framed.length, `Ecclesiastes ${c}`).toBeGreaterThan(0);
    }
  });
});

describe('the valley’s twelve bands', () => {
  it('follows the study’s band edge and keeps every band apart', () => {
    const study = (count: number, x: number) => {
      const t = count / 12;
      return Y1 + (Y0 - Y1) * t + Math.sin(t * Math.PI) * (11 * Math.sin(x * 0.013 - 0.5) + 5 * Math.cos(x * 0.029));
    };
    for (let x = -2; x <= W + 2; x += 1) {
      for (let j = 1; j <= 12; j++) {
        expect(boundary(VALLEY, j, x)).toBeCloseTo(study(j, x), 9);
        expect(boundary(VALLEY, j, x)).toBeLessThan(boundary(VALLEY, j - 1, x));
      }
    }
  });

  it('bare warp shows no valley paint; sealing 12 weaves all twelve bands and both banks', { timeout: 30_000 }, () => {
    const bare = valleyCloth(EEMPTY);
    expect(group(bare, 'plate')).toBeUndefined();
    const full = valleyCloth(EFULL);
    expect(full.bands.map((b) => [b.band, b.complete])).toEqual(ECC.map((_, i) => [i + 1, true]));
    expect(drawsOf(group(full, 'seams')!)).toEqual([]);
    const lit = drawsOf(group(full, 'count')!).filter((d) => d.paint === '#ce7738' && d.style === 'fill');
    expect(lit.reduce((n, d) => n + (d.d.match(/M/g) ?? []).length, 0)).toBe(12);
    for (const id of ['river', 'grove/west', 'grove/east', 'bough/west', 'bough/east']) expect(group(full, id), id).toBeDefined();
  });

  it('weaves a split or out-of-order chapter only inside its own band and interval', { timeout: 30_000 }, () => {
    const s = valleyCloth(esnap([[6, ids(6)]]));
    const [band] = s.bands;
    expect(band.band).toBe(6);
    expect(band.intervals).toEqual([[0, W / 2]]);
    for (const [x, y] of pointsOf(band.d)) {
      expect(x).toBeLessThanOrEqual(W / 2 + 0.05);
      expect(y).toBeGreaterThanOrEqual(boundary(VALLEY, 6, x) - 0.05);
      expect(y).toBeLessThanOrEqual(boundary(VALLEY, 5, x) + 0.05);
    }
    expect(group(s, 'woven')!.clip).toBe(band.d);
  });

  it('keeps each chapter’s fields on the panel: the near fields reach the first band, the far the last', () => {
    // The five field surfaces lie between the hills and the foot, so every band shows landscape.
    for (let x = 0; x <= W; x += 20) {
      expect(fieldSurface(0)(x)).toBeGreaterThan(Y0);
      expect(fieldSurface(4)(x)).toBeLessThan(Y1);
    }
  });
});

describe('the valley’s cost', () => {
  it('keeps Read’s ink within the SVG art budget', () => {
    // The boughs' leaves, almonds and hatching in the study's order: 526, no more path text.
    expect(drawsOf(valleyInk().root).length).toBeLessThanOrEqual(MAX_ART_PATHS + 135);
    expect(textOf(valleyInk())).toBeLessThan(600_000);
  });

  it('pools the cloth by paint, and coverage changes the mask, never the fan-out', { timeout: 30_000 }, () => {
    const full = valleyCloth(EFULL);
    const n = drawsOf(full.root).length;
    expect(n).toBeLessThan(1_200);
    expect(textOf(full)).toBeLessThan(1_800_000);
    const part = valleyCloth(esnap([[1, ids(18)], [2, ids(9)]]));
    // Besides the seams, each woven band adds the one faint shape of its seal's colour.
    const woven = (c: Scene) => drawsOf(c.root).length - drawsOf(group(c, 'wash')!).length;
    expect(Math.abs(woven(part) - woven(full))).toBeLessThanOrEqual(8);
    expect(JSON.stringify(group(part, 'grain'))).toBe(JSON.stringify(group(full, 'grain')));
  });
});

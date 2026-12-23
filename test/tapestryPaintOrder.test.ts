import { afterEach, describe, expect, it, vi } from 'vitest';
import { JAMES, jamesCloth, jamesInk } from '../src/tapestry/james';
import { flatten } from '../src/tapestry/pool';
import {
  Pen,
  W,
  boundary,
  boundsOf,
  drawsOf,
  groupsOf,
  inkScene,
  pointsOf,
  printPalette,
  sealWashAlpha,
  seed,
  type Draw,
  type Dye,
  type Scene,
  type WeaveSnapshot,
} from '../src/tapestry/scene';
import { VALLEY, valleyCloth } from '../src/tapestry/valley';
import { bundledVerseIds } from '../src/text';

// tapestry-art: James as the plates show him. Shapes that overlap are painted
// in the study's order however they are pooled, the sky follows each seal's
// light, and a second reading is stitched across the whole picture.

const LIGHTS = ['dawn', 'day', 'dusk', 'night', 'unknown'] as const;
/** A book read whole, each chapter in its own light (one light for all when only one is given). */
function read(art: { book: string; chapters: number }, lights: readonly Dye[], again = false): WeaveSnapshot {
  const chapters = Array.from({ length: art.chapters }, (_, i) => {
    const verseIds = bundledVerseIds(art.book, i + 1);
    return { chapter: i + 1, verseIds, covered: verseIds, light: verseIds.map(() => lights[i % lights.length]) };
  });
  const repeats = chapters.map((c) => ({ chapter: c.chapter, verses: c.verseIds, counts: c.verseIds.map(() => 1), count: 1, previous: [] }));
  return { book: art.book, chapterTotal: art.chapters, chapters, ...(again ? { repeats } : {}) };
}
const layer = (s: Scene, id: string) => {
  const g = groupsOf(s.root).find((x) => x.id === id);
  if (!g) throw new Error(`no layer ${id}`);
  return g;
};
const has = (s: Scene, id: string) => groupsOf(s.root).some((g) => g.id === id);

afterEach(() => {
  vi.restoreAllMocks();
});

/** Whether (x, y) is on a draw, off it, or too near its edge to say. */
function on(d: { runs: number[][]; draw: Draw }, x: number, y: number): boolean | null {
  let inside = false;
  let near = Infinity;
  for (const run of d.runs) {
    let odd = false;
    for (let i = 0; i + 3 < run.length; i += 2) {
      const [x0, y0, x1, y1] = [run[i], run[i + 1], run[i + 2], run[i + 3]];
      if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) odd = !odd;
      const l2 = (x1 - x0) ** 2 + (y1 - y0) ** 2;
      const t = l2 ? Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / l2)) : 0;
      near = Math.min(near, Math.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0)));
    }
    inside ||= odd;
  }
  if (d.draw.style === 'fill') return near < 0.2 ? null : inside;
  const edge = near - d.draw.width / 2;
  return Math.abs(edge) < 0.2 ? null : edge < 0;
}
/** The paint a reader sees at (x, y): the last solid shape there; null where an edge runs too close. */
function seen(draws: { runs: number[][]; draw: Draw; box: ReturnType<typeof boundsOf> }[], x: number, y: number): string | null {
  for (let i = draws.length - 1; i >= 0; i--) {
    const { box, draw } = draws[i];
    if (x < box.x0 - draw.width || x > box.x1 + draw.width || y < box.y0 - draw.width || y > box.y1 + draw.width) continue;
    const hit = on(draws[i], x, y);
    if (hit === null) return null;
    if (hit) return String(draw.paint);
  }
  return 'none';
}
const shapes = (draws: Draw[]) => draws.filter((d) => d.alpha === 1).map((draw) => ({ draw, runs: flatten(draw.d), box: boundsOf(draw.d) }));

/**
 * Pooled widths are rounded to a quarter unit, so a point right by an edge may differ.
 * The share of sample points where the pooled layer shows the same paint as the study's one-by-one painting.
 */
function agreement(build: () => Scene, id: string, [x0, y0, x1, y1]: readonly number[], points = 700): number {
  const pooled = shapes(drawsOf(layer(build(), id)));
  const spy = vi.spyOn(Pen.prototype, 'loose').mockImplementation((draw: () => void) => draw());
  const study = shapes(drawsOf(layer(build(), id)));
  spy.mockRestore();
  const r = seed(77);
  let same = 0;
  let asked = 0;
  for (let i = 0; i < points; i++) {
    const [x, y] = [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)];
    const want = seen(study, x, y);
    const got = seen(pooled, x, y);
    if (want === null || got === null || want === 'none') continue;
    asked++;
    if (want === got) same++;
  }
  expect(asked).toBeGreaterThan(points / 6);
  return same / asked;
}

describe('overlapping shapes keep the study’s paint order', { timeout: 60_000 }, () => {
  it('puts a later leaf over an earlier one, outline and all, and still shares paths between leaves apart', () => {
    const pen = new Pen();
    const at = (x: number) => pen.path().rect(x, 100, 20, 20);
    pen.loose(() => {
      for (const x of [100, 110, 300]) pen.draw(at(x), '#112233', '#ffeedd', 1);
    });
    const draws = drawsOf(pen.root);
    const index = (x: number, style: string) => draws.findIndex((d) => d.style === style && d.d.includes(at(x).d));
    expect(index(110, 'fill')).toBeGreaterThan(index(100, 'stroke'));
    expect(index(110, 'stroke')).toBeGreaterThan(index(110, 'fill'));
    expect(draws).toHaveLength(4); // six shapes: the third joins paths already there
  });

  it('never lets a shape after a clipped group join a path under it', () => {
    const pen = new Pen();
    pen.loose(() => {
      pen.rect(0, 0, 10, 10, '#112233');
      pen.clip(pen.path().rect(0, 0, 50, 50), () => pen.rect(0, 0, 50, 50, '#ffeedd'));
      pen.rect(5, 5, 10, 10, '#112233');
    });
    expect(pen.root.items.map((n) => n.kind)).toEqual(['draw', 'group', 'draw']);
  });

  it('weaves the olive as the plates do: bark grain on the limbs, each olive on its own spray', () => {
    const cloth = () => jamesCloth(read(JAMES, ['dawn']));
    expect(agreement(cloth, 'olive', [440, 90, 755, 350])).toBeGreaterThan(0.98);
  });

  it('weaves the wheat ears and the fringe in order', () => {
    const cloth = () => jamesCloth(read(JAMES, ['dawn']));
    expect(agreement(cloth, 'harvest', [0, 300, 180, 420])).toBeGreaterThan(0.99);
    // Bundles of the fringe only brush each other; every other one is laid first.
    expect(agreement(cloth, 'fringe', [0, 453, 760, 484])).toBeGreaterThan(0.95);
  });

  it('prints the olive and the wheat in order on Read too', () => {
    const ink = () => inkScene(JAMES);
    expect(agreement(ink, 'olive', [440, 90, 755, 350])).toBeGreaterThan(0.98);
    expect(agreement(ink, 'wheat', [0, 260, 180, 384])).toBeGreaterThan(0.99);
  });
});

describe('James’s sky follows the light of its seal', { timeout: 60_000 }, () => {
  it('hangs a crescent and stars at night, and the sun with its birds in every other light', () => {
    for (const light of LIGHTS) {
      const s = jamesCloth(read(JAMES, [light]));
      expect(has(s, 'sky/moon'), light).toBe(light === 'night');
      expect(has(s, 'sky/sun'), light).toBe(light !== 'night');
      expect(has(s, 'sky/birds'), light).toBe(light !== 'night');
    }
  });

  it('gives each band of a mixed cloth its own sky (j-mixed)', () => {
    const s = jamesCloth(read(JAMES, ['night', 'dawn', 'day', 'dusk', 'night']));
    expect(has(s, 'night:sky/moon')).toBe(true);
    for (const light of ['dawn', 'day', 'dusk']) expect(has(s, `${light}:sky/sun`)).toBe(true);
  });

  it('moves nothing a verse detail is placed by', () => {
    const facts = (s: Scene) => JSON.stringify([s.supports, s.protected, s.occluders]);
    const dawn = facts(jamesCloth(read(JAMES, ['dawn'])));
    for (const light of LIGHTS) expect(facts(jamesCloth(read(JAMES, [light]))), light).toBe(dawn);
    expect(facts(jamesCloth(read(JAMES, ['night', 'dawn', 'day', 'dusk', 'night'])))).toBe(dawn);
  });

  it('keeps the sun on Read, whatever the light', () => {
    expect(has(jamesInk(), 'sky/sun')).toBe(true);
    expect(has(jamesInk(), 'sky/moon')).toBe(false);
  });

  it('parts bands of different light with one dark thread, and bands of one light with none', () => {
    const thread = (s: Scene) => drawsOf(layer(s, 'seams')).flatMap((d) => flatten(d.d));
    expect(thread(jamesCloth(read(JAMES, ['dusk'])))).toEqual([]);
    const joins = thread(jamesCloth(read(JAMES, ['night', 'dawn', 'dawn', 'dusk', 'night'])));
    expect(joins).toHaveLength(3); // 1|2, 3|4 and 4|5
    joins.forEach((run, i) => {
      for (let k = 0; k < run.length; k += 2) expect(Math.abs(run[k + 1] - boundary(JAMES, [1, 3, 4][i], run[k]))).toBeLessThan(0.1);
    });
  });
});

describe('a second reading is stitched across the whole picture', { timeout: 60_000 }, () => {
  it.each([
    ['James', JAMES, 'dawn', jamesCloth],
    ['Ecclesiastes', VALLEY, 'night', valleyCloth],
  ] as const)('%s: nothing is cut out for the sun, cottage, moon or boughs, and the ornaments sit where the study sets them', (_n, art, light, weave) => {
    const s = weave(read(art, [light], true));
    // loom.js embroidery(): one generator for the panel.
    const r = seed(art.chapters * 223);
    for (let band = 1; band <= art.chapters; band++) {
      const g = layer(s, `repeat/embroidery/${band}`);
      expect(g.exclude).toBeUndefined();
      const wash = groupsOf(s.root).filter((x) => x.id.startsWith(`repeat/wash/${band}/`));
      for (const w of wash) expect(w.exclude).toBeUndefined();
      const want: number[] = [];
      for (let x = 21 + r() * 36; x < 750; x += 54) {
        want.push(x);
        r();
      }
      const gold = drawsOf(g).filter((d) => d.paint === '#ffcc6a').flatMap((d) => flatten(d.d)).filter((run) => run.length > 4);
      const got = gold.map((run) => run[0]).sort((a, b) => a - b);
      expect(got).toHaveLength(want.length);
      got.forEach((x, i) => expect(Math.abs(x - want[i])).toBeLessThan(0.1));
      gold.forEach((run) => expect(Math.abs((run[1] + run[5]) / 2 - boundary(art, band, run[0]) - 5)).toBeLessThan(0.2));
    }
  });
});

describe('the study’s colours', { timeout: 60_000 }, () => {
  it('prints Read in the study’s own tones (loom.js engrave)', () => {
    expect(printPalette('#141f3a', '#becde6', '#f9d391', true)).toMatchObject({ bright: '#dae3ec', mid: '#8ca2be', soft: '#263c5a', shade: '#1b304b' });
    expect(printPalette('#faf5e8', '#1b3884', '#e0502a', false)).toMatchObject({ bright: '#1b3884', mid: '#abb5d0', soft: '#e2dece', shade: '#f1e4cb' });
  });

  it('lays the seal’s faint colour over its band, one shape each, and none by day', () => {
    // tapestry.js: 0.065 + 0.058 sin(0.21 t), t the minute of the study's seal; the last band's is the hour itself.
    expect(sealWashAlpha('night', 12, 12)).toBeCloseTo(0.065 + 0.058 * Math.sin(1214 * 0.21), 9);
    expect(sealWashAlpha('dusk', 1, 12)).toBeGreaterThan(0.1);
    expect(sealWashAlpha('day', 1, 12)).toBe(0);
    const wash = drawsOf(layer(valleyCloth(read(VALLEY, ['dusk'])), 'wash'));
    expect(wash.reduce((n, d) => n + flatten(d.d).filter((run) => run.length > 4).length, 0)).toBe(12);
    expect(new Set(wash.map((d) => d.paint))).toEqual(new Set(['#ff6947']));
    expect(has(jamesCloth(read(JAMES, ['day'])), 'wash')).toBe(false);
  });

  it('beds Ecclesiastes’s linen in the valley’s dark dye (loom.js terrace)', () => {
    const w = read(VALLEY, ['night']);
    const s = valleyCloth({ ...w, repairs: [{ from: '2026-12-11', to: '2026-12-11', days: 1, open: false, sites: [{ chapter: 7, verses: w.chapters[6].verseIds }] }] });
    const paints = new Set(drawsOf(layer(s, 'repair/2026-12-11')).map((d) => d.paint));
    for (const c of ['#0a1138', '#101635', '#a6b6de']) expect(paints).toContain(c);
    for (const c of ['#102e78', '#f6db9f']) expect(paints).not.toContain(c);
  });
});

it('covers a shape’s curves and closes when it is asked where it lies', () => {
  const pen = new Pen();
  const ring = flatten(pen.path().circle(50, 50, 10).d)[0];
  for (let i = 0; i < ring.length; i += 2) expect(Math.hypot(ring[i] - 50, ring[i + 1] - 50)).toBeCloseTo(10, 1);
  expect(Math.max(...ring.filter((_, i) => i % 2))).toBeGreaterThan(59.5);
  expect(pointsOf(pen.path().rect(0, 0, W, 5).d)).toHaveLength(4);
});

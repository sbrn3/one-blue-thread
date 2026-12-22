// tapestry-art S03 — Ecclesiastes: the winding river, the dial of moons and
// the almond boughs, one drawing for both media. Ported from the drawing
// study (docs/plans/tapestry-art/loom.js: valley, almond, bough, flower and the
// moonlit engravedSky), 760 × 504 logical units, twelve chapter windows.
//
// As in james.ts, the function that draws a branch, bank, field or arc also
// emits it as a support under the same transform, in the ink and the dyed
// pass alike; the ink pass takes no history. The study draws the whole valley
// from one random stream; each object here starts from the state that stream
// had reached (STUDY), so it stands where the plates show it and still never
// moves when another object changes.
//
// This module also dispatches every book that has a tapestry (S04: the
// family landscapes of ./families).

import {
  JAMES,
  PRINT,
  hills,
  jamesInk,
  leaf,
  stitches,
  tree,
  type Dyes,
  type Print,
  type R,
} from './james';
import { bundledChapterCount } from '../text';
import { bandOf, familyArt, landmarkOf } from './families';
import {
  PANEL_CHAPTERS,
  VALLEY_DYES,
  W,
  Y0,
  Y1,
  clothScene,
  inkScene,
  dyeMasks,
  panelOf,
  seed,
  viewFor,
  type BookArt,
  type Dye,
  type DyeSet,
  type Pen,
  type Scene,
  type WeaveSnapshot,
  type WovenChapter,
} from './scene';

const { sin, cos, abs, atan2, hypot, PI } = Math;
const TAU = PI * 2;

const PAPER = '#ffdfa1';
const SHADOW = '#0b1c44';
const IVORY = '#fff1bd';
const GOLD = '#ffcc6a';

/**
 * The night dyes (loom.js skyDyes[4]) the valley's plate is drawn in; S06
 * recolours each seal's own threads to the light it was sealed in (VALLEY_DYES).
 */
const N: Dyes = VALLEY_DYES.night;

/**
 * The day dyes, read off plate e-day: loom.js has no day preset, and the
 * blues VALLEY_DYES proposes leave the plate's teal hills and fields blue.
 */
const DAY_DYES: DyeSet = ['#3f77a5', '#79c9da', '#fff5bf', '#f2c886', '#193b52', '#187985', '#58969b', '#c9803a', '#f6c25a'];

/** The seed the study's one stream starts from, at the sky (loom.js fabricFor and engrave). */
const SKY_SEED = 156202;

type Side = 'west' | 'east';
/** Whose sky a cloth shows: the study hangs its crescent and stars at night only, the sun and birds otherwise. */
type SkyBody = 'moon' | 'sun';
/** One drawing of the valley's land: the generator state each object starts from. */
interface Land {
  hills: number;
  fields: number;
  river: number;
  grove: Readonly<Record<Side, number>>;
  bough: Readonly<Record<Side, number>>;
  /** The cloth's meadow; the engraving has none. */
  flowers: number;
}

/**
 * The study's stream (loom.js seed, from SKY_SEED) as each object begins.
 * What a sky draws before the land differs (stars at night, birds by day, the
 * engraving's own), so the plates have three lands: the engraving's, the
 * night cloth's and the day cloth's. A blossom draws a size where a bud draws
 * none, so the east side and the meadow also differ once the boughs bloom.
 * test/tapestryValleyStudy.test.ts reads every number back out of loom.js.
 */
const NIGHT = { hills: 2708611859, fields: 1354083649, river: 891284560 } as const;
const DAY = { hills: 929597790, fields: 963499892, river: 3000551650 } as const;
export const STUDY: Readonly<Record<'ink' | `${SkyBody}/${'bud' | 'bloom'}`, Land>> = {
  ink: {
    hills: 1597288714,
    fields: 4097866432,
    river: 3074664014,
    grove: { west: 3730499134, east: 3536031080 },
    bough: { west: 1893018564, east: 4252620029 },
    flowers: 0,
  },
  'moon/bud': { ...NIGHT, grove: { west: 1706350432, east: 3300961157 }, bough: { west: 3653466435, east: 1830938578 }, flowers: 2103352716 },
  'moon/bloom': { ...NIGHT, grove: { west: 1706350432, east: 2858041751 }, bough: { west: 3653466435, east: 3291615110 }, flowers: 1369571274 },
  'sun/bud': { ...DAY, grove: { west: 1069420146, east: 1499619276 }, bough: { west: 969500690, east: 2478529067 }, flowers: 3353115565 },
  'sun/bloom': { ...DAY, grove: { west: 1069420146, east: 1912950806 }, bough: { west: 969500690, east: 3501927994 }, flowers: 461351614 },
};

// ---------------------------------------------------------------------------
// Curves

type Pt = readonly [number, number];
/** A cubic: start, two controls, end. */
type Cubic = readonly [Pt, Pt, Pt, Pt];

function cubicAt([a, b, c, d]: Cubic, t: number): [number, number] {
  const u = 1 - t;
  return [
    u * u * u * a[0] + 3 * t * u * u * b[0] + 3 * t * t * u * c[0] + t * t * t * d[0],
    u * u * u * a[1] + 3 * t * u * u * b[1] + 3 * t * t * u * c[1] + t * t * t * d[1],
  ];
}

/**
 * Sample an absolute M/L/Q/C path (the curves this module draws) into
 * polylines, one per subpath, `n` points per segment.
 */
export function samplePath(d: string, n = 24): [number, number][][] {
  const out: [number, number][][] = [];
  let cur: [number, number][] = [];
  let at: [number, number] = [0, 0];
  for (const seg of d.split(/(?=[MLQCZ])/)) {
    const c = seg[0];
    const v = seg.slice(1).trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (c === 'M') {
      if (cur.length) out.push(cur);
      at = [v[0], v[1]];
      cur = [at];
    } else if (c === 'L') {
      at = [v[0], v[1]];
      cur.push(at);
    } else if (c === 'Q') {
      const [x0, y0] = at;
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const u = 1 - t;
        cur.push([u * u * x0 + 2 * t * u * v[0] + t * t * v[2], u * u * y0 + 2 * t * u * v[1] + t * t * v[3]]);
      }
      at = [v[2], v[3]];
    } else if (c === 'C') {
      const q: Cubic = [at, [v[0], v[1]], [v[2], v[3]], [v[4], v[5]]];
      for (let i = 1; i <= n; i++) cur.push(cubicAt(q, i / n));
      at = [v[4], v[5]];
    } else if (c === 'Z' && cur.length) cur.push(cur[0]);
  }
  if (cur.length) out.push(cur);
  return out;
}

// ---------------------------------------------------------------------------
// The river (loom.js valley): two banks of four cubics, the east bank down
// from the source and the west bank back up to it.

const SOURCE: Pt = [379, 220];
const EAST: readonly (readonly [Pt, Pt, Pt])[] = [
  [[474, 235], [334, 237], [361, 250]],
  [[385, 261], [537, 249], [523, 284]],
  [[512, 316], [292, 289], [292, 326]],
  [[290, 361], [539, 334], [573, 431]],
];
const MOUTH_WEST: Pt = [303, 431];
const WEST_UP: readonly (readonly [Pt, Pt, Pt])[] = [
  [[347, 389], [186, 379], [214, 323]],
  [[238, 273], [493, 293], [491, 277]],
  [[489, 262], [342, 270], [346, 252]],
  [[351, 234], [452, 238], [373, 221]],
];
const p2 = (p: Pt) => `${p[0]} ${p[1]}`;
const cubics = (from: Pt, segs: readonly (readonly [Pt, Pt, Pt])[]) => {
  const out: Cubic[] = [];
  let a = from;
  for (const [b, c, d] of segs) {
    out.push([a, b, c, d]);
    a = d;
  }
  return out;
};
const EAST_BANK = cubics(SOURCE, EAST);
const WEST_UP_BANK = cubics(MOUTH_WEST, WEST_UP);
/** The west bank read downstream, like the east. */
const WEST_BANK: Cubic[] = WEST_UP_BANK.map(([a, b, c, d]): Cubic => [d, c, b, a]).reverse();
const curveText = (segs: readonly Cubic[]) => `M${p2(segs[0][0])}` + segs.map(([, b, c, d]) => `C${p2(b)} ${p2(c)} ${p2(d)}`).join('');

/** The study's river outline, rebuilt from its two banks. */
export const RIVER =
  `M${p2(SOURCE)}` +
  EAST.map(([b, c, d]) => `C${p2(b)} ${p2(c)} ${p2(d)}`).join('') +
  `H${MOUTH_WEST[0]}` +
  WEST_UP.map(([b, c, d]) => `C${p2(b)} ${p2(c)} ${p2(d)}`).join('') +
  'Z';

/** Even-odd point-in-polygon over a sampled outline. */
function inside(poly: readonly Pt[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const nearest = (line: readonly Pt[], x: number, y: number) => {
  let d = Infinity;
  for (const [u, v] of line) d = Math.min(d, hypot(u - x, v - y));
  return d;
};

let centre: [number, number][] | null = null;
/**
 * Where the current runs, downstream: from each east-bank sample, step into
 * the water along the bank's normal until the west bank is as near as the
 * east. Where the banks pinch to under two units (the far hairpin, which the
 * bank stroke closes) no sample is taken.
 */
function riverCentre(): [number, number][] {
  if (centre) return centre;
  const sample = (segs: readonly Cubic[], n: number) => segs.flatMap((c, k) => Array.from({ length: n + (k ? 0 : 1) }, (_, i) => cubicAt(c, (i + (k ? 1 : 0)) / n)));
  const east = sample(EAST_BANK, 48);
  const west = sample(WEST_BANK, 48);
  const outline = [...east, ...[...west].reverse()];
  const out: [number, number][] = [];
  for (let i = 0; i < east.length; i += 4) {
    const [ex, ey] = east[i];
    const [ax, ay] = east[Math.max(0, i - 1)];
    const [bx, by] = east[Math.min(east.length - 1, i + 1)];
    const len = hypot(bx - ax, by - ay) || 1;
    let [nx, ny] = [-(by - ay) / len, (bx - ax) / len];
    if (!inside(outline, ex + nx, ey + ny)) [nx, ny] = [-nx, -ny];
    for (let t = 0.5; t < 160; t += 0.25) {
      const [x, y] = [ex + nx * t, ey + ny * t];
      if (!inside(outline, x, y)) break;
      const de = nearest(east, x, y);
      const dw = nearest(west, x, y);
      if (dw <= de) {
        if (de >= 1 && dw >= 1) out.push([x, y]);
        break;
      }
    }
  }
  return (centre = out);
}

function river(pen: Pen, r: R, print?: Print) {
  pen.layer('river', () => {
    const shape = pen.draw(RIVER, print?.ground ?? '#167e99', print?.bright ?? IVORY, print ? 2.15 : 3.8);
    pen.support({ id: 'water/river', kind: 'water', d: shape, depth: 3 });
    pen.support({ id: 'river/bank/east', kind: 'bank', d: pen.svg(curveText(EAST_BANK)), depth: 3 });
    pen.support({ id: 'river/bank/west', kind: 'bank', d: pen.svg(curveText(WEST_BANK)), depth: 3 });
    const centre = riverCentre();
    const flow = pen.path().moveTo(...centre[0]);
    for (const p of centre.slice(1)) flow.lineTo(...p);
    const [x0, y0] = centre[0];
    const [x1, y1] = centre[1];
    pen.support({ id: 'river/flow', kind: 'flow', d: flow, depth: 3, points: centre.flat(), tangent: atan2(y1 - y0, x1 - x0) });
    pen.clip(shape, () => {
      if (print) {
        pen.loose(() => {
          for (let i = 0; i < 940; i++) {
            const x = 174 + 415 * r(),
              y = 217 + 210 * r();
            pen.line(x, y, x + 6 + 41 * r(), y - 0.35, i % 11 === 0 ? print.accent : print.ink + (i % 2 ? 'cb' : '70'), 0.53 + 1.05 * r());
          }
        });
        return;
      }
      pen.rect(201, 211, 400, 223, pen.linear(210, 217, ['#ffd96c', '#008994', '#173a7a', '#0e7b92']));
      pen.loose(() => {
        for (let i = 0; i < 1780; i++) {
          const x = 174 + 415 * r(),
            y = 217 + 210 * r();
          pen.line(x, y, x + 7 + 52 * r(), y - 0.6, i % 4 === 0 ? '#ffe09c' : i % 2 ? '#afe1c8af' : '#111e5591', 0.58 + 1.53 * r());
        }
      });
    });
  });
}

// ---------------------------------------------------------------------------
// The sky: the moon or the sun, the dial and the stars

const MOON_X = 380;
const MOON_Y = 130;
/** The moon's keep-clear disc, the same in both passes (the dyed disc is 51 units, the ink 47). */
const MOON_CLEAR = 60;

/** The dyed sky (loom.js sky): gradient and weft, then stars and the crescent at night, or the sun and four birds. */
function dyedSky(pen: Pen, r: R, body: SkyBody, x = MOON_X, y = MOON_Y, radius = 51) {
  const night = body === 'moon';
  pen.layer('sky', () => {
    pen.rect(0, Y0, W, Y1 - Y0, pen.linear(Y0, 210, [N[0], N[1], N[2], N[3]]));
    pen.loose(() => {
      for (let i = 0; i < 1300; i++) {
        const a = W * r(),
          b = Y0 + 205 * r();
        pen.line(a, b, a + r() * 63, b + 0.2, r() > 0.45 ? '#fff4c934' : '#1a1d3d20', 0.36 + r());
      }
    });
    if (night) pen.loose(() => {
      for (let i = 0; i < 166; i++) {
        const a = r() * W,
          b = 49 + r() * 151;
        if (hypot(x - a, y - b) < radius + 14) continue;
        if (i % 6 === 0) pen.star(a, b, 3 + r() * 4, IVORY);
        else pen.dot(a, b, 0.5 + r(), PAPER);
      }
    });
    pen.layer(`sky/${body}`, () => {
      pen.light(x, y, radius * 2.54, night ? '#7ea5ff4c' : '#ffde85c2');
      pen.loose(() => {
        for (let i = 0; i < 116; i++) {
          const a = (i * TAU) / 116,
            s = radius + 9,
            t = s + (i % 4 === 0 ? 29 : i % 2 === 0 ? 16 : 7) + r() * 5;
          pen.line(x + cos(a) * s, y + sin(a) * s, x + cos(a) * t, y + sin(a) * t, IVORY + 'd2', i % 2 ? 1.12 : 1.73);
        }
      });
      pen.dot(x, y, radius + 5, null, IVORY, 1.43);
      pen.protect(body, pen.path().circle(MOON_X, MOON_Y, MOON_CLEAR));
      const disk = pen.path().circle(x, y, radius);
      pen.clip(disk, () => {
        // By night the lit crescent: the disk less a reversed circle (the study's evenodd cut).
        const lit = pen.path().circle(x, y, radius);
        if (night) lit.add(pen.path().circle(x + radius * 0.45, y - radius * 0.32, radius * 0.9, true));
        pen.draw(lit, pen.linear(y - radius, 2 * radius, ['#fffac9', '#ffe49a', '#ffbe59']));
        pen.clip(lit, () => {
          for (let i = 0; i < radius * 2; i += 3.5) pen.line(x - radius, y - radius + i, x + radius, y - radius + i, '#b75b3266', 1.27);
        });
      });
      if (night) pen.star(x + radius * 0.46, y - radius * 0.2, 10, IVORY);
    });
    if (night) return;
    pen.layer('sky/birds', () => {
      for (let i = 0; i < 4; i++) {
        pen.place(x + 99 + 38 * i, 108 + 21 * cos(i * 2.4) + r() * 16, 0.75 + r() * 0.48, r() * 0.4 - 0.22, () =>
          pen.draw('M-15 -5Q-5 -6 0 0Q5 -6 18 -5Q6 -3 0 5Q-6 -2 -15 -5', N[4]),
        );
      }
    });
  });
}

/** The moon in ink (loom.js engravedSky, moon). */
function engravedMoon(pen: Pen, r: R, print: Print) {
  const { ground, accent, bright, ink } = print;
  const cx = MOON_X,
    cy = MOON_Y;
  pen.layer('sky', () => {
    pen.layer('sky/moon', () => {
      pen.loose(() => {
        for (let i = 0; i < 99; i++) {
          const a = (i * TAU) / 99,
            radius = 52 + 8 * r() + (i % 3 ? 7 : 26);
          pen.line(cx + 51 * cos(a), cy + 51 * sin(a), cx + radius * cos(a), cy + radius * sin(a), i % 3 ? ink + '95' : accent + 'ad', i % 3 ? 0.66 : 1);
        }
      });
      const disk = pen.path().circle(cx, cy, 47);
      pen.protect('moon', pen.path().circle(MOON_X, MOON_Y, MOON_CLEAR));
      pen.clip(disk, () => {
        // Pooled by width (quarter units): the hatching never overlaps, and Read's path budget is tight.
        pen.loose(() => {
          for (let j = -46; j <= 46; j += 3) pen.line(cx - 48, cy + j, cx + 48, cy + j, accent, 0.77 + (1.15 * (j + 46)) / 92);
        });
        pen.dot(cx + 21, cy - 15, 42, ground, accent, 1.15);
        pen.star(cx + 22, cy - 10, 9, accent);
      });
      pen.draw(disk, null, accent, 1.37);
    });
    pen.loose(() => {
      for (let j = 0; j < 178; j++) {
        const x = W * r(),
          y = 42 + r() * 145;
        if (hypot(x - cx, y - cy) < 78) continue;
        if (j % 13 === 0) pen.star(x, y, 2.4 + r() * 2.5, bright);
        else pen.dot(x, y, 0.43 + r() * 0.62, ink + 'af');
      }
    });
  });
}

/** The dial of sun and moon phases cut into the sky: the valley's ornamental arc. */
const DIAL = { cx: 380, cy: 179, rx: 171, ry: 119 } as const;
const dialAt = (t: number): [number, number] => [DIAL.cx + DIAL.rx * cos(PI * (1 + t)), DIAL.cy + DIAL.ry * sin(PI * (1 + t))];

function dial(pen: Pen, ground: string, rim: string, shine: string, fleck: string) {
  pen.layer('dial', () => {
    const arc = pen.path().moveTo(...dialAt(0));
    for (let i = 1; i <= 120; i++) arc.lineTo(...dialAt(i / 120));
    pen.support({ id: 'dial/arc', kind: 'arc', d: arc, depth: 0, points: [...dialAt(0), ...dialAt(0.5), ...dialAt(1)] });
    // The study walks the arc in order: the fleck after a phase lies over its rim, every other under or clear of it.
    const flecks = (which: (i: number) => boolean) =>
      pen.loose(() => {
        for (let i = 0; i < 61; i++) {
          if (i % 10 === 0 || !which(i)) continue;
          const [x, y] = dialAt(i / 60);
          if (i % 5 === 0) pen.star(x, y, 4.8, rim);
          else pen.dot(x, y, 1.34, fleck);
        }
      });
    flecks((i) => i % 10 !== 1);
    for (let i = 0; i <= 60; i += 10) {
      const [x, y] = dialAt(i / 60);
      pen.dot(x, y, 9, ground, rim, 1.5);
      pen.clip(pen.path().circle(x, y, 7), () => {
        pen.dot(x, y, 7, shine);
        if (i !== 30) pen.dot(x + (i < 30 ? -1 : 1) * (1 + 11 * (1 - abs(i - 30) / 30)), y, 7, ground);
      });
      pen.protect(`dial/phase${i / 10}`, pen.path().circle(x, y, 10));
    }
    flecks((i) => i % 10 === 1);
  });
}

// ---------------------------------------------------------------------------
// Fields, groves and boughs

/** The five hill fields, far to near. */
export const fieldSurface = (j: number) => (x: number) =>
  195 + 43 * j + 39 * sin((x * PI) / W) + 8 * sin(x * 0.021 + j * 0.85) + 3 * cos(x * 0.045 - 2 * j);

function fields(pen: Pen, r: R, print?: Print) {
  const colours = [N[6], N[7], N[4], N[5], N[4]];
  pen.layer('fields', () => {
    for (let j = 0; j < 5; j++) {
      const fn = fieldSurface(j);
      pen.support({ id: `fields/${j}`, kind: 'field', d: pen.trace(fn, 4, -2, W + 2, true), depth: 3 + j });
      if (print) {
        pen.draw(pen.below(fn), print.ground, print.bright, 1.7);
        stitches(pen, fn, 14, 4.2, print.ink + (j % 2 ? 'e7' : 'b6'), 1.14, 1.3);
      } else {
        pen.draw(pen.below(fn), colours[j], PAPER, 2.4);
        stitches(pen, fn, 16, 3.41, j === 1 ? '#ffe589c9' : j % 2 ? '#f5bd89a1' : '#a4b9ff99', 1.24, 2);
      }
      // One row of slender trees per far field, pooled by paint (they stand apart).
      if (j < 2)
        pen.loose(() => {
          for (let i = j; i < 12; i += 2) {
            const x = 170 + (i % 6) * 18 + (i < 6 ? 0 : 312);
            tree(pen, x, fn(x) + 2, 26 + 72 * r(), r, j === 1, print, `tree/field${j}-${i}`, N);
          }
        });
      // S07: linen of the days away is woven into its strip (loom.js terrace), under the river, groves and boughs.
      if (!print) pen.inlay(`terrace/${j}`);
    }
  });
}

/** Four trees at the valley's edge. */
function grove(pen: Pen, r: R, side: string, print?: Print) {
  pen.layer(`grove/${side}`, () => {
    const from = pen.protectedAreas.length;
    pen.loose(() => {
      for (let j = 0; j < 4; j++) tree(pen, 72 + j * 31, 328 + 11 * r(), 60 + r() * 98, r, j % 2 === 1, print, `tree/${side}${j}`, N);
    });
    pen.occlude(`grove/${side}`, pen.protectedAreas.slice(from).map((p) => p.d).join(''));
  });
}

function almond(pen: Pen, x: number, y: number, k: number, angle: number, print?: Print) {
  pen.place(x, y, k, angle, () => {
    for (let i = 0; i < 5; i++) {
      pen.place(0, 0, 1, (TAU * i) / 5, () => {
        pen.draw(
          'M0 0Q-13 -10 -5 -15Q-1 -18 0 -14Q4 -19 8 -13Q12 -6 0 0',
          print ? (i % 2 ? print.ground : print.shade) : i % 2 ? '#ffc8ab' : '#ffedbd',
          print?.bright ?? '#7d344b',
          1.2,
        );
        pen.draw('M0 -1L-2 -10M1 -2L4 -10', null, print?.ink ?? '#cf6472', 1.1);
      });
    }
  });
}
function almondCentre(pen: Pen, x: number, y: number, k: number, angle: number, print?: Print) {
  pen.place(x, y, k, angle, () => {
    pen.dot(0, 0, 5, print?.ground ?? '#a93442', print?.accent ?? GOLD, 1);
    for (let i = 0; i < 8; i++) pen.dot(3 * cos((i * PI) / 4), 3 * sin((i * PI) / 4), 1.12, print?.bright ?? IVORY);
    pen.dot(0, 0, 1.7, print?.accent ?? GOLD);
  });
}

/** The bough's limbs, each one curve: the trunk's lower and upper reach, then four branches. */
const LIMBS = [
  'M-20 430Q22 377 29 321',
  'M29 321C47 192 56 126 213 92',
  'M24 354Q102 336 152 209',
  'M84 154Q37 137 14 65',
  'M120 267Q189 253 215 187',
  'M75 171Q140 148 186 163',
] as const;
/** The study's bough stroke (the same limbs, the trunk unbroken). */
const STEM = 'M-20 430Q22 377 29 321C47 192 56 126 213 92M24 354Q102 336 152 209M84 154Q37 137 14 65M120 267Q189 253 215 187M75 171Q140 148 186 163';
/** Leafy joints [x, y, side, scale]: as in the study, those whose x divides by 3 blossom and the rest bud. */
const JOINTS: readonly (readonly [number, number, number, number])[] = [
  [34, 310, -1, 1],
  [45, 248, 1, 1],
  [55, 199, -1, 0.85],
  [96, 144, 1, 0.77],
  [147, 111, -1, 0.71],
  [180, 102, 1, 0.55],
  [65, 336, 1, 0.84],
  [113, 282, -1, 0.72],
  [136, 245, 1, 0.73],
  [179, 234, 1, 0.67],
  [54, 123, -1, 0.64],
  [30, 91, 1, 0.72],
  [142, 158, 1, 0.53],
];
/** Bare twig ends that only ever bud, unless the verse brings them into bloom. */
const TIPS: readonly Pt[] = [
  [195, 96],
  [219, 92],
  [159, 160],
  [150, 211],
  [217, 185],
  [23, 78],
];

/** The nearest limb sample to a joint: its limb and local direction (in the bough's own frame). */
function onLimb(x: number, y: number): { limb: number; tangent: number; gap: number } {
  let best = { limb: 0, tangent: 0, gap: Infinity };
  LIMBS.forEach((d, limb) => {
    const [pts] = samplePath(d, 48);
    for (let i = 0; i < pts.length; i++) {
      const gap = hypot(pts[i][0] - x, pts[i][1] - y);
      if (gap >= best.gap) continue;
      const [a, b] = i === 0 ? [pts[0], pts[1]] : [pts[i - 1], pts[i]];
      best = { limb, tangent: atan2(b[1] - a[1], b[0] - a[0]), gap };
    }
  });
  return best;
}

function bough(pen: Pen, r: R, side: string, bloom: boolean, print?: Print) {
  pen.layer(`bough/${side}`, () => {
    const stem = pen.svg(STEM);
    pen.draw(stem, null, print?.ground ?? N[4], 10);
    pen.draw(stem, null, print?.ink ?? GOLD, 4);
    pen.draw(stem, null, print?.ground ?? '#7b302a', 1.8);
    LIMBS.forEach((d, i) => {
      const nums = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      pen.support({ id: `bough/${side}/limb${i}`, kind: 'branch', d: pen.svg(d), depth: 9, points: nums, width: 10 });
    });
    const base: [number, number, number, number][] = [];
    const blooms: [number, number, number, number][] = [];
    const buds: [number, number, number][] = [];
    const leaves: string[] = [];
    pen.loose(() => {
      JOINTS.forEach(([x, y, dir, s], i) => {
        for (let j = -1; j <= 1; j++) {
          const a = -1.34 + dir * 0.97 + j * 0.56;
          const fill = print ? (j === 0 ? print.soft : print.ground) : j === 0 ? '#178282' : '#114d58';
          leaves.push(leaf(pen, x, y, a, (44 + r() * 27) * s, (15 + r() * 15) * s, fill, print?.ink ?? PAPER));
        }
        // As in the study, only a blossom draws a size and a turn.
        if (bloom || x % 3 === 0) (x % 3 === 0 ? base : blooms).push([x, y, s * (0.76 + 0.58 * r()), r() * 2]);
        else buds.push([x, y, 6]);
        const at = onLimb(x, y);
        pen.support({
          id: `bough/${side}/joint${i}`,
          kind: 'joint',
          d: pen.path().circle(x, y, 6),
          depth: 9,
          points: [x, y],
          width: 6,
          tangent: at.tangent,
        });
      });
      TIPS.forEach(([x, y], i) => {
        if (bloom) blooms.push([x, y, 0.55 + r() * 0.38, r()]);
        else buds.push([x, y, 4.5]);
        const at = onLimb(x, y);
        pen.support({ id: `bough/${side}/tip${i}`, kind: 'joint', d: pen.path().circle(x, y, 4.5), depth: 9, points: [x, y], width: 4.5, tangent: at.tangent });
      });
    }, true);
    pen.occlude(`bough/${side}`, stem.d + leaves.join(''));
    const flowers = (list: [number, number, number, number][]) => {
      pen.loose(() => list.forEach(([x, y, k, a]) => almond(pen, x, y, k, a, print)), true);
      pen.loose(() => list.forEach(([x, y, k, a]) => almondCentre(pen, x, y, k, a, print)));
    };
    // The base blossoms and the buds. The verse bloom opens the buds (`blooms`):
    // the ink always shows it, as the study engraves it; on the cloth it waits
    // for the reader's almond detail (S11), which gets its own layer.
    pen.layer(`bough/${side}/blossom`, () => {
      flowers(bloom ? [...base, ...blooms] : base);
      pen.loose(() => {
        for (const [x, y, z] of buds) pen.dot(x, y, z, print?.ground ?? (z > 5 ? '#bd3c44' : '#f16148'), print?.ink ?? (z > 5 ? PAPER : GOLD), z > 5 ? 2 : 1.5);
      });
    });
  });
}

function flower(pen: Pen, x: number, y: number, k: number, r: R) {
  pen.place(x, y, k, (r() - 0.5) * 0.56, () => {
    const q = 'M0 0Q-3 -16 0 -39M-1 -14Q-8 -29 -14 -29M-1 -8Q8 -20 11 -27';
    pen.draw(q, null, SHADOW, 3.9);
    pen.draw(q, null, '#ffda89', 1.62);
    for (const s of [-1, 1]) pen.place(0, 0, s, 0, () => pen.draw('M0 -8 Q7 -19 16 -18 Q12 -9 0 -8Z M0 -20Q2 -33 9 -34Q10 -27 0 -20Z', PAPER, SHADOW, 0.9), 1);
    for (const [a, b, z] of [
      [-14, -30, 3.5],
      [0, -40, 6],
      [12, -27, 3.8],
    ]) {
      pen.dot(a, b, z, SHADOW);
      for (let i = 0; i < 5; i++) pen.dot(a + cos((i * TAU) / 5) * z * 0.78, b + sin((i * TAU) / 5) * z * 0.78, z * 0.54, '#ffedb8', SHADOW, 0.42);
      pen.dot(a, b, z * 0.47, '#fc9450', SHADOW, 0.92);
    }
  });
}

/** The two sides of the valley: the west as drawn, the east its mirror. */
function sides(pen: Pen, land: Land, bloom: boolean, print?: Print) {
  for (const [side, mirror] of [
    ['west', false],
    ['east', true],
  ] as const) {
    const draw = () => {
      grove(pen, seed(land.grove[side]), side, print);
      bough(pen, seed(land.bough[side]), side, bloom, print);
    };
    if (mirror) pen.place(W, 0, -1, 0, draw, 1);
    else draw();
  }
}

/**
 * The dyed valley (loom.js fabricFor, Ecclesiastes, with no gap, reread or
 * detail): the sky of this pass's own light over the cloth's one land.
 */
function plate(pen: Pen, sky: SkyBody = 'moon', body: SkyBody = 'moon', bloom = false) {
  const land = STUDY[`${body}/${bloom ? 'bloom' : 'bud'}`];
  dyedSky(pen, seed(SKY_SEED), sky);
  dial(pen, N[4], GOLD, IVORY, PAPER);
  hills(pen, seed(land.hills), 205, undefined, N);
  fields(pen, seed(land.fields));
  river(pen, seed(land.river));
  sides(pen, land, bloom);
  pen.layer('flowers', () => {
    const r = seed(land.flowers);
    pen.loose(() => {
      for (let i = 0; i < 36; i++) {
        const x = i % 2 ? W - 207 * r() : 211 * r();
        flower(pen, x, 431 - 27 * r(), 0.34 + 0.55 * r(), r);
      }
    });
  });
}

/** The valley in ink (loom.js engrave, Ecclesiastes): the moon, the dial, the boughs in blossom. */
function engravedValley(pen: Pen) {
  const print = PRINT;
  const land = STUDY.ink;
  engravedMoon(pen, seed(SKY_SEED), print);
  dial(pen, print.ground, print.accent, print.bright, print.ink);
  hills(pen, seed(land.hills), 205, print, N);
  fields(pen, seed(land.fields), print);
  river(pen, seed(land.river), print);
  sides(pen, land, true, print);
}

export const VALLEY: BookArt = {
  book: 'ecclesiastes',
  chapters: 12,
  ripple: (x) => 11 * sin(x * 0.013 - 0.5) + 5 * cos(x * 0.029),
  plate: (pen) => plate(pen),
  ink: engravedValley,
  // Twelve windows [left, top, width]; the last pulls back to the whole valley.
  views: [
    [108, 43, 544],
    [0, 123, 386],
    [164, 45, 430],
    [304, 154, 456],
    [0, 69, 578],
    [139, 118, 500],
    [406, 78, 350],
    [204, 62, 378],
    [0, 144, 509],
    [264, 52, 496],
    [139, 205, 504],
    [0, 45, 760],
  ],
  focal: 'sky/moon',
  dyes: { ...VALLEY_DYES, day: DAY_DYES },
  dye: 'night',
  // S07: the study lays its linen on the middle field (loom.js valley, j = 2), under the river; later pauses take the next.
  terrace: { surface: fieldSurface, strips: [2, 3, 1, 0, 4], hidden: underRiver },
};

let riverOutline: Pt[] | null = null;
/** Whether a point lies in the river, which the plate draws over the fields. */
function underRiver(x: number, y: number): boolean {
  riverOutline ??= [...EAST_BANK, ...WEST_UP_BANK].flatMap((c) => Array.from({ length: 24 }, (_, i) => cubicAt(c, i / 24)));
  return inside(riverOutline, x, y);
}

let inkCache: Scene | null = null;
/** The valley's ink impression: the same for every chapter, date and history. */
export function valleyInk(): Scene {
  return (inkCache ??= inkScene(VALLEY));
}

/** The crescent hangs in the night dye only (and in the neutral one, whose hour is unknown: the book's own plate is moonlit). */
const skyOf = (dye: Dye): SkyBody => (dye === 'night' || dye === 'unknown' ? 'moon' : 'sun');

/**
 * The valley's cloth through one seal. Each light weaves its own sky, as the
 * study draws one hour's plate per light (j-mixed: a moonlit band over a sunny
 * one). The land is one drawing across the whole cloth, so no ridge or
 * cypress breaks at a band's edge: that of the light the lowest woven verse
 * was sealed in, which later chapters never change.
 *
 * `bloom` opens every bud, with the land the study draws beside open boughs.
 * Nothing in the app asks for it yet: S11 weaves Ecclesiastes 12:5.
 */
export function valleyCloth(snapshot: WeaveSnapshot, bloom = false): Scene {
  // clothScene draws the plate once per light, in this order.
  const lights = dyeMasks(VALLEY, snapshot)?.map((l) => l.dye) ?? [];
  const lowest = snapshot.chapters.filter((c) => c.covered.length > 0).sort((a, b) => a.chapter - b.chapter)[0];
  const body = skyOf(lowest?.light ? (firstLight(lowest) ?? 'unknown') : 'night');
  let pass = 0;
  return clothScene({ ...VALLEY, plate: (pen) => plate(pen, skyOf(lights[pass++] ?? 'night'), body, bloom) }, snapshot);
}

/** The light of a chapter's first woven verse. */
function firstLight(c: WovenChapter): Dye | undefined {
  const at = c.covered.indexOf(c.verseIds.find((v) => c.covered.includes(v)) ?? -1);
  return c.light?.[at];
}

// ---------------------------------------------------------------------------
// Every book with a tapestry: James and Ecclesiastes have their own; every
// other book of the canon is woven from its family's landscape (S04, S05),
// one panel per twenty chapters, with each chapter that has a picture of its
// own set into it as a landmark.

const ARTS: readonly BookArt[] = [JAMES, VALLEY];

/** The art of the panel holding `chapter`; a dedicated book takes precedence over its family. */
export function tapestryArt(book: string, chapter = 1): BookArt | null {
  return ARTS.find((a) => a.book === book) ?? familyArt(book, chapter);
}

export function hasTapestry(book: string): boolean {
  return tapestryArt(book) !== null;
}

/**
 * Whether Read draws this chapter from its book's tapestry: every chapter of
 * a book with one (S05). A family book's header is its chapter's engraving
 * whole (families headerInk); a chapter with a picture of its own (Psalm 23's
 * relief, Exodus 14's sea, Mark 11's city…) shows that picture, while its
 * cloth keeps it as a landmark set into the landscape.
 */
export function tapestryCovers(ref: { book: string; chapter: number }): boolean {
  return hasTapestry(ref.book);
}

/**
 * The ink layer Read warms in as a chapter opens: the landmark of a chapter
 * that has one, else the art's own (James's sun, the valley's moon).
 */
export function tapestryFocal(book: string, chapter: number): string {
  const art = tapestryArt(book, chapter);
  if (!art) return 'sky/sun';
  if (ARTS.includes(art)) return art.focal ?? 'sky/sun';
  const lm = landmarkOf(book, chapter);
  return lm ? `landmark/${lm.chapter}` : (art.focal ?? 'sky/sun');
}

const MAX_INKS = 4;
const inks = new Map<string, Scene>();

/** A book's ink impression for the panel holding `chapter`, or null when it has no tapestry. */
export function tapestryInk(book: string, chapter = 1): Scene | null {
  if (book === JAMES.book) return jamesInk();
  if (book === VALLEY.book) return valleyInk();
  const art = familyArt(book, chapter);
  if (!art) return null;
  // One per book and panel, a handful kept at once.
  const key = `${book}|${tapestryPanel(book, chapter)}`;
  let ink = inks.get(key);
  if (ink) inks.delete(key);
  else ink = inkScene(art);
  inks.set(key, ink);
  while (inks.size > MAX_INKS) inks.delete(inks.keys().next().value!);
  return ink;
}

/** The 0-based panel a chapter hangs on (clamped to the book). */
export function tapestryPanel(book: string, chapter: number): number {
  const total = bundledChapterCount(book);
  return panelOf(Math.min(Math.max(1, Math.floor(chapter) || 1), Math.max(1, total)));
}

/** A chapter's window on its panel's ink (Read's crop for James and Ecclesiastes), or null when it has no tapestry. */
export function tapestryView(book: string, chapter: number): [number, number, number, number] | null {
  const art = tapestryArt(book, chapter);
  if (!art) return null;
  return viewFor(art, ARTS.includes(art) ? chapter : bandOf(book, chapter));
}

/**
 * Whether the journal can weave this history: any book with a tapestry whose
 * history agrees with the bundled book's length (a history that disagrees is
 * never woven against the wrong panel).
 */
export function hasCloth(snapshot: Pick<WeaveSnapshot, 'book' | 'chapterTotal'>): boolean {
  if (ARTS.some((a) => a.book === snapshot.book)) return true;
  return familyArt(snapshot.book, 1) !== null && snapshot.chapterTotal >= 1 && snapshot.chapterTotal === bundledChapterCount(snapshot.book);
}

/**
 * A book's cloth through one seal, for the panel holding `chapter` (the
 * sealed chapter), or null when it has no tapestry. Only that panel's
 * chapters are woven on it; every other chapter stays warp.
 */
export function tapestryCloth(snapshot: WeaveSnapshot, chapter = 1): Scene | null {
  if (!hasCloth(snapshot)) return null;
  if (snapshot.book === VALLEY.book) return valleyCloth(snapshot);
  const art = tapestryArt(snapshot.book, chapter);
  return art ? clothScene(art, snapshot) : null;
}

/** One panel's place in a book and how much of it is woven, for the journal's words. */
export interface PanelProgress {
  /** 0-based. */
  panel: number;
  panels: number;
  first: number;
  last: number;
  /** Whole chapters of this panel woven through this seal. */
  woven: number;
  /** Chapters on this panel. */
  total: number;
}

/** The panel holding `chapter` and its whole woven chapters, from the seal's own snapshot. */
export function panelProgress(snapshot: WeaveSnapshot, chapter: number): PanelProgress {
  const total = Math.max(1, snapshot.chapterTotal);
  const panel = panelOf(Math.min(Math.max(1, Math.floor(chapter) || 1), total));
  const first = panel * PANEL_CHAPTERS + 1;
  const last = Math.min(total, first + PANEL_CHAPTERS - 1);
  const woven = snapshot.chapters.filter((c) => {
    if (c.chapter < first || c.chapter > last || c.verseIds.length === 0) return false;
    const covered = new Set(c.covered);
    return c.verseIds.every((id) => covered.has(id));
  }).length;
  return { panel, panels: Math.ceil(total / PANEL_CHAPTERS), first, last, woven, total: last - first + 1 };
}

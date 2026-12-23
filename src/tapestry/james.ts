// tapestry-art S02 — James: the coast, the cottage and the olive tree, one
// drawing for both media. Ported from the drawing study
// (docs/plans/tapestry-art/loom.js: sky, hills, water, field, building,
// cottage, olive, wheat, harvest, vapour, engravedSky, engravedCoast) with
// the study's own seeds, so the shapes register with the frozen plates.
//
// Each function that draws a branch, bank, field, ledge or doorway also emits
// it as a support under the same transform, from the same numbers, in both the
// ink and the dyed pass. The ink pass takes no history at all.

import {
  COAST_DYES,
  SCENE_VERSION,
  W,
  Y0,
  Y1,
  clothScene,
  inkScene,
  objectSeed,
  seed,
  viewFor,
  type BookArt,
  type Dye,
  type DyeSet,
  type Pen,
  type Scene,
  type WeaveSnapshot,
} from './scene';
import { repairIndex } from './choices';

const { sin, cos, abs, floor, round, min, max, pow, PI } = Math;
const TAU = PI * 2;

const PAPER = '#ffdfa1';
const SHADOW = '#0b1c44';
const IVORY = '#fff1bd';
const GOLD = '#ffcc6a';

/**
 * The dawn dyes (loom.js skyDyes[0]) the plate is drawn in; S06 recolours
 * each seal's own threads to the light it was sealed in (COAST_DYES).
 */
const D = COAST_DYES.dawn;

/**
 * The day dyes, fitted to plate j-day (loom.js has no day preset): a softer
 * blue over a warm lower sky, teal water and hills. James's own, so the family
 * landscapes keep the coast's shared day.
 */
const DAY_DYES: DyeSet = ['#407ca7', '#8cd0d6', '#feecbc', '#f6cf8a', '#213e55', '#30808a', '#55969b', '#cf8032', '#f8c65f'];

/** The engraving's pigments, as print roles the renderer resolves from the reading light. */
export interface Print {
  ground: string;
  ink: string;
  accent: string;
  bright: string;
  mid: string;
  soft: string;
  shade: string;
}
export const PRINT: Print = {
  ground: '@ground',
  ink: '@ink',
  accent: '@accent',
  bright: '@bright',
  mid: '@mid',
  soft: '@soft',
  shade: '@shade',
};

/** The v1 seeds the plates were drawn with (loom.js fabricFor and engravedCoast). */
const SEEDS: Readonly<Record<string, number>> = {
  sky: 181103,
  hills: 28,
  water: 321,
  vapour: 891,
  field: 410,
  cottage: 37,
  olive: 31,
  harvest: 224,
};
/** One object's own generator: additions elsewhere never move it. */
const rng = (object: string) => seed(objectSeed(SEEDS, SCENE_VERSION, 'james', 0, object));

export type R = () => number;
/** A palette of nine dyes (loom.js skyDyes). */
export type Dyes = readonly string[];

export function stitches(pen: Pen, curve: (x: number) => number, num: number, dy: number, col: string, weight: number, offset = 0) {
  // The rows never meet, so the plain ones share a path, and so does every fifth, heavier row.
  for (const heavy of [false, true]) {
    for (let i = 1; i <= num; i++) {
      if ((i % 5 === 0) !== heavy) continue;
      pen.draw(
        pen.trace((x) => curve(x + offset * i) + i * dy + 0.56 * sin(x * 0.15 + i * 0.8), 3),
        null,
        col,
        weight + (heavy ? 0.47 : 0),
      );
    }
  }
}

export function tree(pen: Pen, x: number, y: number, h: number, r: R, lit: boolean, print?: Print, id = 'tree', dyes: Dyes = D) {
  const wide = h * (0.084 + r() * 0.032);
  const lean = (r() - 0.5) * h * 0.064;
  const turn = (t: number) => x + sin(5 * t) * wide * 0.085 + lean * (1 - t);
  const outer = (t: number) => wide * pow(max(0, sin(t * PI)), 0.62) * (0.48 + 0.78 * t);
  const ground = print?.ground ?? dyes[4];
  const edge = print?.ink ?? PAPER;
  const ink = lit ? ground : edge;
  const bark = lit ? edge : ground;
  const p = pen.path().moveTo(turn(0), y - h);
  for (const side of [1, -1]) {
    for (let i = 0; i <= 84; i++) {
      const t = side === 1 ? i / 84 : 1 - i / 84;
      p.lineTo(turn(t) + side * outer(t) * (0.86 + r() * 0.26), y - h + t * 0.93 * h);
    }
  }
  p.closePath();
  pen.line(x, y, x, y - h * 0.51, ground, max(2.2, h * 0.044));
  pen.line(x, y, x, y - h * 0.52, edge, max(1.1, h * 0.018));
  pen.draw(p, bark, lit ? (print?.bright ?? '#edc987') : edge, h > 60 ? 1.32 : 0.76);
  pen.protect(id, p);
  if (h < 35) return;
  pen.clip(p, () =>
    pen.loose(() => {
      for (let i = 0; i < round(h * 0.34); i++) {
        const t = r() * 0.85 + 0.08,
          u = turn(t),
          v = y - h + 0.93 * t * h,
          s = i % 2 ? -1 : 1;
        pen.line(u - 0.2, v, u + s * outer(t) * 1.25, v - h * (0.047 + r() * 0.112), ink + (s < 0 ? '52' : 'a0'), 0.35 + r() * 0.75);
      }
      for (let i = -3; i < 4; i += 2) {
        const q = pen.path();
        for (let j = 0; j <= 50; j++) {
          const t = j / 50;
          if (j === 0) q.moveTo(turn(t) + i * outer(t) * 0.185, y - h + t * h * 0.96);
          else q.lineTo(turn(t) + i * outer(t) * 0.185, y - h + t * h * 0.96);
        }
        pen.draw(q, null, ink + (i < 0 ? '40' : '9b'), 0.56);
      }
    }),
  );
  pen.line(turn(0.66), y - h * 0.075, turn(0.27), y - h * 0.63, ink, 0.85);
}

/** The three ridges behind the water (shared by ink and cloth). */
export function hills(pen: Pen, r: R, base = 210, print?: Print, dyes: Dyes = D) {
  pen.layer('hills', () => {
    for (let j = 0; j < 3; j++) {
      const p = r() * 6,
        v = r() * 3,
        fn = (x: number) => base + (j - 2) * 13 + 11 * sin(x * 0.017 + p) + 6 * cos(x * 0.033 + v) + 2.3 * sin(x * 0.13 + p) + 0.88 * sin(x * 0.32);
      const ridge = pen.below(fn);
      pen.draw(ridge, print?.ground ?? [dyes[6], dyes[5], dyes[4]][j], print?.ink ?? PAPER, 1.26);
      pen.support({ id: `hills/ridge${j}`, kind: 'ridge', d: pen.trace(fn, 4, -2, W + 2, true), depth: j });
      if (j === 0) {
        // Open sky: above the farthest ridge.
        const sky = pen.trace(fn, 4, -2, W + 2, true).lineTo(W + 2, Y0).lineTo(-2, Y0).closePath();
        pen.support({ id: 'sky/open', kind: 'sky', d: sky, depth: 0 });
      }
      if (print) stitches(pen, fn, 17, 3.23, print.ink + 'bc', 0.95, 0.79);
      else stitches(pen, fn, 17, 3.15, IVORY + '88', 1.04, 0.79);
    }
  });
}

function water(pen: Pen, r: R, y = 230, sun = 160) {
  pen.layer('water', () => {
    pen.rect(0, y, W, Y1 - y, pen.linear(y, Y1 - y, [D[6], D[5], D[4]]));
    pen.line(0, y, W, y, PAPER, 2);
    pen.loose(() => {
      for (let i = 0; i < 1650; i++) {
        const x = r() * W,
          q = r(),
          b = y + q * (Y1 - y);
        const lit = abs(x - sun + 11 + sin(b * 0.17) * 15) < 11 + r() * (27 + q * 54);
        pen.line(x, b, x + r() * (13 + q * 24), b - 0.6, lit ? IVORY + 'f2' : r() > 0.4 ? '#c9f5e979' : '#0017377a', 0.4 + r() * 1.7);
      }
    });
    for (let j = 0; j < 6; j++) {
      const p = r() * 6,
        fn = (x: number) => y + 24 + j * 34 + (4 + j * 1.44) * sin(0.036 * x + p) + 3 * sin(0.09 * x + j);
      pen.draw(pen.below(fn, 3), j % 2 ? D[4] + 'a4' : D[5] + '9c', j % 3 ? IVORY : '#9ce0d7', 2);
      stitches(pen, fn, 12, 3.95, j % 2 ? '#82c9c6d9' : '#ffe3abbb', 1.52, 1.28);
      pen.loose(() => {
        for (let k = 0; k < 41; k++) {
          const x = r() * W;
          pen.line(x, fn(x) - 2, x + 7, fn(x + 7) - 2, PAPER, 1.2);
        }
      });
    }
  });
}

/** The coast's field surfaces, nearest last; j = 0 is the bank above the sea. */
function fieldSurface(r: R, y: number, coast: boolean) {
  const phase = r() * 3;
  return (j: number) => (x: number) =>
    y + 42 * j + 14 * sin(x * 0.012 + phase - j * 1.34) + 6 * sin(x * 0.024 + phase * 0.5) + (coast ? max(0, 357 - x) * (0.47 - j * 0.08) : 0);
}

function field(pen: Pen, r: R, y = 273, coast = false, print?: Print) {
  const surface = fieldSurface(r, y, coast);
  pen.layer('field', () => {
    for (let j = 0; j < 5; j++) {
      const fn = surface(j);
      pen.support({ id: `field/${j}`, kind: j === 0 ? 'bank' : 'field', d: pen.trace(fn, 4, -2, W + 2, true), depth: 2 + j });
      if (j === 0) {
        // The sea runs from the shoreline down to the bank: one connected polygon.
        const sea = pen.path().moveTo(-2, 221).lineTo(W + 2, 221);
        for (let x = W + 2; x >= -2; x -= 4) sea.lineTo(x, min(Y1, fn(x)));
        pen.support({ id: 'water/sea', kind: 'water', d: sea.closePath(), depth: 1 });
        pen.support({ id: 'water/flow', kind: 'flow', d: pen.path().moveTo(0, 300).lineTo(340, 300), depth: 1, tangent: 0 });
      }
      if (print) {
        pen.draw(pen.below(fn), print.ground, print.bright, 1.92);
        stitches(pen, fn, 15, 4.37, j % 2 ? print.ink : print.ink + 'cf', j % 2 ? 1.2 : 0.84, 1.4);
        pen.loose(() => {
          for (let x = 0; x < W; x += 5.62) {
            const h = fn(x);
            pen.line(x, h, x + r() * 9, h + 5 + 26 * r(), print.ink + '6a', 0.8);
            if (!j && r() > 0.4) pen.line(x, h, x - 4 * r(), h - 12 * r(), print.ink, 1.14);
          }
        });
        continue;
      }
      const col = [D[7], D[8], D[5], D[7], D[4]][j];
      const tone = j === 1 || j === 3 ? D[4] : IVORY;
      pen.draw(pen.below(fn), col, IVORY, 2.8);
      stitches(pen, fn, 20, 4.21, tone + 'dc', 1.51, 1.4);
      pen.loose(() => {
        for (let x = 0; x < W; x += 3.9) {
          const b = fn(x);
          pen.line(x, b, x + r() * 12, b + 6 + r() * 30, tone + '76', 0.97);
          if (j === 0) pen.line(x, b, x - 3 + r() * 5, b - r() * 11, tone, 1.25);
        }
      });
      // S07: linen of the days away is woven into its strip (loom.js terrace), under the cottage, olive and wheat.
      pen.inlay(`terrace/${j}`);
    }
  });
}

function building(pen: Pen, x: number, y: number, k: number, print?: Print) {
  const wall = print?.ground ?? '#ebb96a',
    outline = print?.ink ?? D[4],
    edge = print?.ink ?? PAPER;
  pen.place(x, y, k, 0, () => {
    pen.protect('cottage', pen.svg('M-55 0V-40L-26 -60H22L55 -39V0Z'));
    pen.draw('M-48 0V-40L-27 -55H20L47 -41V0Z', wall, outline, print ? 1.6 : 3.1);
    pen.draw('M-48 0V-40L-24 -56 -2 -39V0Z', print?.mid ?? IVORY, print?.bright ?? outline, print ? 1.6 : 2.4);
    pen.draw('M-55 -38L-26 -60H22L55 -39H-2L-25 -54Z', print?.ground ?? '#bc5733', outline, print ? 1.6 : 2.8);
    const tiles = print ? 12 : 10;
    pen.loose(() => {
      for (let i = 0; i < tiles; i++) pen.line(-19 + (i * 45) / tiles, -57, 3 + (i * 46) / tiles, -41, edge, print ? 0.94 : 1.46);
      for (let i = 0; i < 8; i++) pen.line(1, -36 + i * 4.2, 45, -36 + i * 4.2, print ? edge + 'ae' : '#7f421d9e', 1.15);
    });
    const door = pen.draw('M-34 1V-21a9 9 0 0 1 18 0V1Z', print?.ground ?? D[4]);
    pen.support({ id: 'cottage/door', kind: 'doorway', d: door, depth: 3 });
    for (const i of [9, 27]) {
      pen.rect(i, -28, 10, 14, outline);
      pen.line(i + 3, -25, i + 3, -17, print?.accent ?? GOLD, 2.1);
    }
    const plinth = pen.draw('M-57 0Q-45 -5 0 -2L56 -3 62 4H-59Z', print?.ground ?? D[4], edge, 1.75);
    pen.support({ id: 'cottage/ledge', kind: 'ledge', d: plinth, depth: 3, points: [-57, 0, 56, -3] });
  });
}

function cottage(pen: Pen, r: R, print?: Print) {
  pen.layer('cottage', () => {
    tree(pen, 456, 268, 91, r, false, print, 'cypress/0');
    tree(pen, 477, 269, 69, r, true, print, 'cypress/1');
    tree(pen, 309, 276, 64, r, false, print, 'cypress/2');
    building(pen, 375, 270, 1.02, print);
    const fn = (x: number) => 268 + (x - 410) ** 2 * 0.0012 + 2.8 * sin(x * 0.06);
    pen.clip(pen.below(fn), () => {
      pen.draw(pen.trace(fn), null, print?.ink ?? IVORY, print ? 1.5 : 3);
      stitches(pen, fn, 4, 3.2, print?.ink ?? D[4], print ? 0.82 : 1.41);
    });
  });
}

export function leaf(pen: Pen, x: number, y: number, a: number, length: number, width: number, fill: string, vein: string): string {
  let d = '';
  pen.place(x, y, 1, a, () => {
    const p = pen.path().moveTo(0, 0);
    p.quadraticCurveTo(length * 0.36, -width, length, 0);
    p.quadraticCurveTo(length * 0.5, width * 0.84, 0, 0);
    pen.draw(p, fill, vein, 0.75);
    pen.line(1, 0, length * 0.83, 0, vein, 0.72);
    d = p.d;
  });
  return d;
}

function olive(pen: Pen, x: number, y: number, k: number, r: R, print?: Print) {
  const ground = print?.ground ?? D[4],
    edge = print?.ink ?? PAPER,
    trim = print?.ink ?? GOLD;
  const leaves = print ? [ground, ground, print.shade, print.soft, print.mid] : [ground, '#245a50', '#3c7665', '#74956d', edge];
  let limbs = 0;
  pen.layer('olive', () =>
    pen.place(x, y, k, 0, () => {
      const branches: [number, number, number, number, number, number][] = [
        [-3, -3, -1.92, 105, 23, 4],
        [-15, -71, -2.81, 86, 12, 3],
        [-13, -56, -0.82, 94, 16, 4],
        [9, -33, -0.51, 65, 11, 3],
      ];
      const tips: [number, number, number][] = [];
      const limb = (a: number, b: number, angle: number, len: number, w: number, n: number, depth: number) => {
        const t = angle + (r() - 0.5) * 0.36;
        const dx = cos(t) * len,
          dy = sin(t) * len,
          X = a + dx,
          Y = b + dy;
        const u = a + dx * 0.44 - dy * 0.23,
          v = b + dy * 0.52 + dx * 0.21;
        const p = pen.path().moveTo(a, b).quadraticCurveTo(u, v, X, Y);
        pen.draw(p, null, edge, w + 2.5);
        pen.draw(p, null, ground, w);
        pen.support({ id: `olive/limb${limbs++}`, kind: 'branch', d: p, depth, points: [a, b, u, v, X, Y], width: w, tangent: t });
        if (w > 7) {
          for (let i = -1; i <= 1; i++) {
            const q = pen.path().moveTo(a + i * w * 0.24, b).quadraticCurveTo(u + i * w * 0.27, v, X + i * w * 0.13, Y);
            pen.draw(q, null, print?.mid ?? '#cf9153', 1.76);
          }
        }
        if (n <= 1) tips.push([X, Y, t]);
        if (!n) return;
        for (const s of [-1, 1]) {
          let dir = t + s * (0.4 + r() * 0.69);
          if (dir < -3.46) dir = -3.2 + r() * 0.54;
          if (dir > 0.32) dir = -0.13 - r() * 0.63;
          if (X < -80 && Y > -166) dir = max(-2.53, dir);
          limb(X, Y, dir, len * (0.57 + r() * 0.22), w * 0.58, n - 1, depth + 1);
        }
      };
      pen.draw('M-57 1Q-2 -13 -20 -74Q-17 -98 -33 -118L-2 -107Q-9 -55 16 -30Q13 -11 56 5Q9 -2 -57 1Z', ground, trim, print ? 1.9 : 2.8);
      pen.loose(() => branches.forEach(([a, b, angle, len, w, n]) => limb(a, b, angle, len, w, n, 4)));
      pen.loose(() => {
        for (const [u, v, a] of tips) {
          const count = 7 + floor(r() * 5);
          for (let j = 0; j < count; j++) {
            const t = a - 2.73 + (j * 5.5) / count,
              dx = u + 6 * cos(t),
              dy = v + 6 * sin(t);
            const fill = leaves[floor(r() * 5)],
              length = r(),
              width = r();
            if (!print) leaf(pen, dx, dy, t, 17 + length * 20, 7 + width * 9, fill, fill === edge ? ground : '#f5d896');
            else if (j % 4 !== 2) leaf(pen, dx, dy, t, 15 + length * 17, 6 + width * 7, fill, fill === print.mid ? ground : print.bright);
          }
          // The olive lies on its own spray: later sprays may cover it.
          if (r() > 0.26) {
            pen.dot(u, v + 5, 4.8, print?.ground ?? '#17283b', trim, print ? 1.2 : 1.8);
            pen.dot(u - 1.4, v + 3.4, 1.2, edge);
          }
        }
      });
      pen.draw('M-67 4Q-31 -8 3 -7T68 4Q23 10 -67 4Z', ground, trim, print ? 1.45 : 2);
      pen.line(-42, 4, 46, 2, edge, 1.64);
    }),
  );
}

function wheat(pen: Pen, x: number, y: number, k: number, tilt: number, r: R, print?: Print) {
  const vein = print?.ink ?? D[4];
  pen.place(x, y, k, tilt, () => pen.loose(() => {
    pen.draw('M0 2Q-3 -44 1 -123', null, print?.ground ?? vein, 5);
    pen.draw('M0 2Q-3 -44 1 -123', null, print?.ink ?? GOLD, print ? 1.5 : 2.5);
    for (const s of [-1, 1]) {
      leaf(pen, 0, -11 + s * 7, -PI / 2 + s * 0.51, 59, 11, print?.ground ?? GOLD, vein);
      for (let j = 0; j < 6; j++) {
        const v = -57 - j * 9;
        pen.line(14 * s, v - 15, 20 * s, v - 40, print?.ink ?? PAPER, 0.88);
        leaf(pen, 0, v, -PI / 2 + s * (0.64 + (0.5 - r()) * 0.2), 23, 12, print?.ground ?? '#ffda7d', vein);
      }
    }
    leaf(pen, 0, -109, -PI / 2, 27, 11, print?.ground ?? IVORY, vein);
  }));
}

function harvest(pen: Pen, r: R) {
  pen.layer('harvest', () => {
    const slope = (x: number) => 404 + 16 * sin(x * 0.009 - 1.6);
    pen.draw(pen.below(slope), D[4], PAPER, 2.9);
    pen.support({ id: 'harvest/slope', kind: 'slope', d: pen.trace(slope, 4, -2, W + 2, true), depth: 8 });
    stitches(pen, slope, 9, 4.21, GOLD, 1.63);
    pen.loose(() => {
      for (let i = 0; i < 26; i++) {
        const x = r() * W,
          y = slope(x) + 5;
        wheat(pen, x, y, 0.19 + r() * 0.31, (r() - 0.5) * 0.6, r);
      }
        for (const [x, k, a] of [
      [28, 0.87, -0.19],
      [50, 1.1, 0.19],
      [95, 0.74, 0.5],
      [158, 0.52, 0.19],
      [725, 1.1, 0.2],
      [705, 0.89, -0.4],
      [668, 0.71, -0.51],
      [615, 0.63, -0.4],
    ])
      wheat(pen, x, 422, k, a, r);
    });
  });
}

function vapour(pen: Pen, r: R) {
  pen.layer('vapour', () => {
    for (const [x, y, w, k] of [
      [-12, 184, 332, 1],
      [134, 213, 260, 0.83],
      [338, 159, 210, 0.76],
      [612, 207, 211, 0.71],
    ]) {
      const shift = r() * 9 - 5;
      pen.place(x, y + shift, k, 0, () => {
        const haze = pen.path().moveTo(0, 5);
        haze.bezierCurveTo(w * 0.22, -34, w * 0.62, 34, w, 0);
        haze.bezierCurveTo(w * 0.7, 49, w * 0.4, -9, 0, 15);
        pen.draw(haze, '#d0ecdca6');
        for (let j = 0; j < 6; j++) {
          const u = w - j * j * 1.9;
          const p = pen.path().moveTo(j * 5, 5 + j * 2.75);
          p.bezierCurveTo(w * 0.22, -36 + j * 2.3, w * 0.62, 38 + j * 3, u, j * 3.8);
          pen.draw(p, null, j % 2 ? '#e2faefb9' : '#fff3d5f2', j % 2 ? 1.63 : 2.7);
        }
        pen.draw('M16 -5Q42 -24 87 -13T154 -6M137 24Q198 36 242 25', null, '#fffadabe', 2);
      });
    }
  });
}

/**
 * The dyed sky (loom.js sky): gradient and weft streaks, then the sun, its rays
 * and four birds, or by night the stars and a crescent in the same place. The
 * disc keeps one protected area in every light, under one id, so no verse
 * detail can move with the hour of a seal.
 */
function sky(pen: Pen, r: R, night: boolean, x = 195, y = 150, radius = 57) {
  pen.layer('sky', () => {
    pen.rect(0, Y0, W, Y1 - Y0, pen.linear(Y0, 210, [D[0], D[1], D[2], D[3]]));
    pen.loose(() => {
      for (let i = 0; i < 1300; i++) {
        const a = W * r(),
          b = Y0 + 205 * r();
        pen.line(a, b, a + r() * 63, b + 0.2, r() > 0.45 ? '#fff4c934' : '#1a1d3d20', 0.36 + r());
      }
    });
    if (night) {
      pen.loose(() => {
        for (let i = 0; i < 166; i++) {
          const a = r() * W,
            b = 49 + r() * 151;
          if (Math.hypot(x - a, y - b) < radius + 14) continue;
          if (i % 6 === 0) pen.star(a, b, 3 + r() * 4, IVORY);
          else pen.dot(a, b, 0.5 + r(), PAPER);
        }
      });
    }
    pen.layer(night ? 'sky/moon' : 'sky/sun', () => {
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
      const disk = pen.path().circle(x, y, radius);
      pen.protect('sun', pen.path().circle(x, y, radius + 9));
      // The crescent is the disc less a reversed circle (the study's even-odd cut).
      const lit = pen.path().circle(x, y, radius);
      if (night) lit.add(pen.path().circle(x + radius * 0.45, y - radius * 0.32, radius * 0.9, true));
      const shine = () => {
        pen.draw(lit, pen.linear(y - radius, 2 * radius, ['#fffac9', '#ffe49a', '#ffbe59']));
        for (let i = 0; i < radius * 2; i += 3.5) pen.line(x - radius, y - radius + i, x + radius, y - radius + i, '#b75b3266', 1.27);
      };
      pen.clip(disk, () => (night ? pen.clip(lit, shine) : shine()));
      if (night) pen.star(x + radius * 0.46, y - radius * 0.2, 10, IVORY);
    });
    if (night) return;
    pen.layer('sky/birds', () => {
      for (let i = 0; i < 4; i++) {
        const a = x + 99 + 38 * i;
        if (a > W - 15) continue;
        pen.place(a, 108 + 21 * cos(i * 2.4) + r() * 16, 0.75 + r() * 0.48, r() * 0.4 - 0.22, () =>
          pen.draw('M-15 -5Q-5 -6 0 0Q5 -6 18 -5Q6 -3 0 5Q-6 -2 -15 -5', D[4]),
        );
      }
    });
  });
}

function engravedSky(pen: Pen, r: R, print: Print) {
  const { accent, bright, ink } = print;
  const cx = 174,
    cy = 139;
  pen.layer('sky', () => {
    pen.layer('sky/sun', () => {
      pen.loose(() => {
        for (let i = 0; i < 99; i++) {
          const a = (i * TAU) / 99,
            radius = 52 + 8 * r() + (i % 3 ? 7 : 26);
          pen.line(cx + 51 * cos(a), cy + 51 * sin(a), cx + radius * cos(a), cy + radius * sin(a), i % 3 ? ink + '95' : accent + 'ad', i % 3 ? 0.66 : 1);
        }
      });
      const disk = pen.path().circle(cx, cy, 47);
      pen.protect('sun', pen.path().circle(cx, cy, 56));
      pen.clip(disk, () => {
        pen.loose(() => {
          for (let j = -46; j <= 46; j += 3) pen.line(cx - 48, cy + j, cx + 48, cy + j, accent, 0.77 + (1.15 * (j + 46)) / 92);
        });
      });
      pen.draw(disk, null, accent, 1.37);
    });
    pen.loose(() => {
      for (let j = 0; j < 125; j++) {
        const x = W * r(),
          y = 71 + r() * 102;
        if (Math.hypot(x - cx, y - cy) < 78 || x > 490) continue;
        if (j % 13 === 0) pen.star(x, y, 2.4 + r() * 2.5, bright);
        else pen.dot(x, y, 0.43 + r() * 0.62, ink + 'af');
      }
    });
    pen.layer('sky/birds', () => {
      for (let j = 0; j < 4; j++) {
        const x = 278 + 29 * j,
          y = 113 + 10 * sin(j * 2.7);
        pen.place(x, y, 0.62 + 0.45 * r(), 0.25 * r() - 0.1, () =>
          pen.draw('M-15 -6 Q-5 -6 0 0 Q5 -6 16 -6 Q5 -4 0 3 Q-6 -4 -15 -6', ink),
        );
      }
    });
  });
}

function engravedCoast(pen: Pen) {
  const print = PRINT;
  const r = rng('sky'),
    coast = rng('water');
  engravedSky(pen, r, print);
  hills(pen, rng('hills'), 204, print);
  pen.layer('water', () => {
    pen.rect(0, 221, W, 200, print.ground);
    pen.line(0, 221, W, 221, print.bright, 1.8);
    pen.loose(() => {
      for (let j = 0; j < 450; j++) {
        const x = coast() * 340,
          y = 224 + coast() * 133;
        const glint = abs(x - 174 + 14 * cos(y * 0.08)) < coast() * 55;
        pen.line(x, y, x + coast() * 18 + 2, y, glint ? print.accent + 'be' : print.ink + '7f', glint ? 1.5 : 0.78);
      }
    });
    for (let j = 0; j < 4; j++) {
      const fn = (x: number) => 246 + j * 25 + (4 + j) * sin(0.032 * x + j) + 2.3 * sin(0.079 * x + j);
      pen.draw(pen.trace(fn, 3), null, print.ink, 1.3);
      stitches(pen, fn, 4, 3.6, print.ink + 'cb', 1, 0.98);
    }
  });
  field(pen, rng('field'), 265, true, print);
  cottage(pen, rng('cottage'), print);
  olive(pen, 610, 349, 0.974, rng('olive'), print);
  pen.layer('wheat', () => pen.loose(() => {
    for (const [x, k, a] of [
      [18, 0.91, -0.09],
      [58, 1.08, 0.18],
      [101, 0.68, 0.42],
      [143, 0.57, 0.14],
      [738, 1.15, 0.13],
      [704, 0.82, -0.35],
      [674, 0.61, -0.5],
      [620, 0.51, -0.34],
    ])
      wheat(pen, x, 384, k, a, r, print);
  }));
}

/** The moon hangs in the night dye only. */
const skyOf = (light: Dye) => (light === 'night' ? 'moon' : 'sun');
const dyedSky = (pen: Pen, light: Dye) => sky(pen, rng('sky'), skyOf(light) === 'moon', 174, 136, 53);

/** The dyed coast (loom.js fabricFor, James, with no gap, reread or detail), under the sky of `light`. */
function plate(pen: Pen, _woven?: (chapter: number) => boolean, light: Dye = 'dawn') {
  dyedSky(pen, light);
  hills(pen, rng('hills'), 204);
  water(pen, rng('water'), 221, 174);
  vapour(pen, rng('vapour'));
  field(pen, rng('field'), 265, true);
  cottage(pen, rng('cottage'));
  olive(pen, 610, 349, 0.974, rng('olive'));
  harvest(pen, rng('harvest'));
}

export const JAMES: BookArt = {
  book: 'james',
  chapters: 5,
  ripple: (x) => 26 * cos((x - 385) * 0.009) + 6 * sin(x * 0.023),
  plate,
  sky: { of: skyOf, draw: dyedSky },
  ink: engravedCoast,
  dyes: { ...COAST_DYES, day: DAY_DYES },
  // Chapter windows [left, top, width]; the last pulls back to the whole panorama.
  views: [
    [0, 163, 377],
    [159, 133, 424],
    [375, 117, 385],
    [32, 53, 590],
    [0, 78, 760],
  ],
  // S09: linen leaves the verse details room (one panel: James has five chapters).
  detailSites: repairIndex('james'),
  // S07: the study lays its linen on the middle field (loom.js field, j = 2). A later pause takes the
  // field below, then above (below first keeps the cottage door's detail site clear), then the bank.
  terrace: {
    surface: (j) => fieldSurface(rng('field'), 265, true)(j),
    strips: [2, 3, 1, 0],
  },
};

let inkCache: Scene | null = null;
/** James's ink impression: the same for every chapter, date and history. */
export function jamesInk(): Scene {
  return (inkCache ??= inkScene(JAMES));
}

/** James's Read window for a chapter. */
export function jamesView(chapter: number): [number, number, number, number] {
  return viewFor(JAMES, chapter);
}

/** James's cloth through one seal. */
export function jamesCloth(snapshot: WeaveSnapshot): Scene {
  return clothScene(JAMES, snapshot);
}


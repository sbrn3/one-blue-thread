// tapestry-art S11 — the valley's (Ecclesiastes) verse-detail strokes.
//
// Translated from docs/plans/tapestry-art/loom.js landscapeDetail() and
// accessory() for the Ecclesiastes-only motifs, with each verse's authored
// pose (the study's own place, as on plates eNN-vV). details.ts fits every
// pose to the valley's supports, masks and reservations; this file only
// draws, in the shared 760 × 504 logical grid. Each motif starts its own
// fresh seed stream exactly as loom.js does (landscapeDetail: 351 + chapter
// × 11; accessory: 789 + chapter × 37), and every helper that measures a
// motif draws the same numbers from it in the same order. Nothing here reads
// the clock, the log or Math.random().

import { Pen, VALLEY_DYES, seed } from './scene';

const { sin, cos, PI } = Math;
const TAU = PI * 2;

const PAPER = '#ffdfa1';
const IVORY = '#fff1bd';
const GOLD = '#ffcc6a';
const INK = '#102742';
const SHADOW = '#0b1c44';
/** The valley's plate dyes (loom.js skyDyes[4], the night valley of every eNN-vV plate). */
export const VALLEY_D = VALLEY_DYES.night;

/**
 * The Ecclesiastes-only motifs (the shared ones reuse details.ts strokes).
 * rays, fish, birds, almond and silver are catalogued but not yet drawn (S11 Part B).
 */
export type ValleySymbol =
  | 'gleam'
  | 'current'
  | 'grapes'
  | 'autumn'
  | 'stones'
  | 'wind'
  | 'cord'
  | 'stars'
  | 'shadow'
  | 'light'
  | 'rays'
  | 'fish'
  | 'birds'
  | 'almond'
  | 'silver';

/** loom.js seed streams, fresh for each motif. */
export const landscapeSeed = (chapter: number) => seed(351 + chapter * 11);
export const accessorySeed = (chapter: number) => seed(789 + chapter * 37);

/**
 * One verse's authored pose: loom.js detail() centre (x, y) and the study's
 * own scale. Keyed by catalogue key: a verse with no entry here has no
 * picture yet and is never offered (S11 Part B adds chapters 9–12).
 */
export interface ValleyPose {
  readonly x: number;
  readonly y: number;
  readonly k: number;
}
export const VALLEY_POSES: Readonly<Record<string, ValleyPose>> = Object.freeze({
  'e01-v5': { x: 395, y: 408, k: 1 },
  'e01-v7': { x: 394, y: 408, k: 0.6 },
  'e02-v4': { x: 596, y: 400, k: 0.57 },
  'e02-v5': { x: 332, y: 393, k: 1 },
  'e03-v1': { x: 247, y: 375, k: 1 },
  'e03-v5': { x: 438, y: 382, k: 1 },
  'e04-v6': { x: 222, y: 347, k: 1 },
  'e04-v12': { x: 389, y: 351, k: 1 },
  'e05-v2': { x: 390, y: 319, k: 1 },
  'e05-v9': { x: 617, y: 377, k: 1 },
  'e06-v9': { x: 191, y: 315, k: 1 },
  'e06-v12': { x: 295, y: 315, k: 1 },
  'e07-v6': { x: 665, y: 238, k: 1 },
  'e07-v19': { x: 435, y: 236, k: 1 },
  'e08-v1': { x: 409, y: 276, k: 1 },
  'e08-v16': { x: 280, y: 195, k: 1 },
});

export function drawLeaf(pen: Pen, x: number, y: number, a: number, length: number, width: number, fill: string, vein: string) {
  pen.place(x, y, 1, a, () => {
    const p = pen.path().moveTo(0, 0);
    p.quadraticCurveTo(length * 0.36, -width, length, 0);
    p.quadraticCurveTo(length * 0.5, width * 0.84, 0, 0);
    pen.draw(p, fill, vein, 0.75);
    pen.line(1, 0, length * 0.83, 0, vein, 0.72);
  });
}

/** loom.js gleam / light: 48 streaks, each [x, y, length, star radius or 0], in drawing order. */
export function glints(x: number, y: number, chapter: number): { x: number; y: number; len: number; w: number; star: number }[] {
  const r = landscapeSeed(chapter);
  return Array.from({ length: 48 }, (_, i) => {
    const u = x + 64 * (r() - 0.5);
    const v = y + 27 * (r() - 0.5);
    const len = 3 + r() * 18;
    const w = 1.1 + r();
    return { x: u, y: v, len, w, star: i % 7 === 0 ? 5 + 6 * r() : 0 };
  });
}
export function drawGlints(pen: Pen, x: number, y: number, chapter: number) {
  glints(x, y, chapter).forEach((g, i) => {
    pen.line(g.x, g.y, g.x + g.len, g.y, i % 2 ? GOLD : IVORY, g.w);
    if (g.star) pen.star(g.x, g.y, g.star, IVORY);
  });
}

/** loom.js current: place(x, y, .6) waves(0, 5) — three small crests riding the flow. */
export function drawCurrent(pen: Pen, x: number, y: number, k: number) {
  pen.place(x, y, k, 0, () =>
    pen.place(0, 5, 1, 0, () => {
      for (let j = 0; j < 3; j++) {
        pen.place(j * 8 - 8, j * 8 - 12, 1 - j * 0.08, 0, () => {
          const crest = 'M-62 4C-32 4 -28 -22 -15 -8Q-27 -10 -23 -4C-12 8 21 -23 36 -11C26 -10 21 0 53 -5Q36 9 -62 4Z';
          pen.draw(crest, j === 1 ? '#11889a' : '#153960', IVORY, 1.6);
          pen.draw('M-47 3Q-25 -4 -24 -7M-16 1Q6 0 24 -9Q17 0 33 0', null, '#91ede2', 1.45);
          for (let i = 0; i < 5; i++) pen.dot(-7 + i * 9, -6 - 6 * sin(i * 0.66), 1.7, IVORY);
        });
      }
    }),
  );
}

/** The vine's foot (local): the end of its short stem, set on the ground. */
export const VINE_FOOT = [-4, 0] as const;
/** loom.js grapevine(x, y, k): the vine, its two leaf fans (each side mirrored in x) and a hanging cluster. */
export function drawGrapevine(pen: Pen, x: number, y: number, k: number) {
  pen.place(x, y, k, 0, () => {
    const vine = 'M-56 -28C-24 -2 -9 -37 23 -27S42 -7 58 -21M-2 -26L-4 0';
    pen.draw(vine, null, INK, 5.4);
    pen.draw(vine, null, GOLD, 2.1);
    for (const side of [1, -1]) {
      pen.place(side * 16, -24, 0.92, side * 0.23, () =>
        // loom.js c.scale(side, 1): mirrored across x only.
        pen.place(0, 0, side, 0, () => {
          for (let j = 0; j < 5; j++) drawLeaf(pen, 0, 0, 0.63 * j - 0.76, 29 + (j === 2 ? 8 : 0), 19, '#187363', PAPER);
          pen.draw('M7 -1C14 -25 38 -28 36 -18C34 -9 19 -13 27 -18', null, PAPER, 1.55);
        }, 1),
      );
    }
    for (let j = 4; j >= 0; j--) {
      for (let i = 0; i < 5 - j; i++) {
        const u = (i - (4 - j) / 2) * 10 - 2;
        const v = -10 + j * 9 + cos(i + j) * 2;
        pen.dot(u, v, 6.85, ['#4a2864', '#832f56', '#282953'][(i + j) % 3], GOLD, 1.4);
        pen.dot(u - 1.8, v - 2, 2.2, '#ffc49f');
        pen.line(u + 1, v + 4, u + 4, v + 2, '#db7895', 1);
      }
    }
  });
}

/** loom.js autumn: fifteen leaves drifting across the valley. */
export function autumnLeaves(chapter: number): { x: number; y: number; a: number; l: number; w: number; fill: string }[] {
  const r = accessorySeed(chapter);
  return Array.from({ length: 15 }, (_, i) => {
    const a = 4 * r();
    const l = 16 + 17 * r();
    const w = 12 + r() * 9;
    return { x: 153 + i * 31, y: 360 + 24 * sin(i * 0.54), a, l, w, fill: i % 2 ? '#d65529' : '#ffc146' };
  });
}
export function drawAutumn(pen: Pen, chapter: number) {
  for (const f of autumnLeaves(chapter)) drawLeaf(pen, f.x, f.y, f.a, f.l, f.w, f.fill, IVORY);
}

/** loom.js stones: six banded stones, three, two and one, about (x, y). */
export function riverStones(x: number, y: number, chapter: number): { x: number; y: number; k: number; a: number }[] {
  const r = landscapeSeed(chapter);
  return Array.from({ length: 6 }, (_, i) => {
    const k = 0.81 + r() * 0.25;
    const a = r() * 0.2 - 0.1;
    return { x: x + [-27, 0, 30, -14, 13, 1][i], y: y + 14 - 12 * (i < 3 ? 0 : i < 5 ? 1 : 2), k, a };
  });
}
export function drawStones(pen: Pen, x: number, y: number, chapter: number) {
  riverStones(x, y, chapter).forEach((s, i) =>
    pen.place(s.x, s.y, s.k, s.a, () => {
      const p = pen.draw('M-18 0Q-18 -10 3 -9Q17 -9 18 4Q8 8 -14 6Z', i % 2 ? '#376886' : '#994932', IVORY, 1.7);
      pen.clip(p, () => {
        for (let j = -11; j < 7; j += 3) pen.draw(`M-19 ${j}q11 4 36 0`, null, j < 0 ? PAPER : INK, 1.15);
      });
    }),
  );
}

/** loom.js wind: eleven red leaves blown along a wave. */
export function windLeaves(x: number, y: number, chapter: number): { x: number; y: number; a: number; l: number; w: number }[] {
  const r = landscapeSeed(chapter);
  return Array.from({ length: 11 }, (_, j) => {
    const u = x - 70 + j * 14;
    const v = y + 12 * sin(u * 0.05) + 9 * sin(j * 2.5);
    return { x: u, y: v, a: 1.7 * sin(j + 1), l: 15 + 12 * r(), w: 12 + (j % 4) };
  });
}
export function drawWind(pen: Pen, x: number, y: number, chapter: number) {
  for (const f of windLeaves(x, y, chapter)) drawLeaf(pen, f.x, f.y, f.a, f.l, f.w, '#d15a35', IVORY);
}

/** loom.js cord: three strands plaited along y = 355 from x 287 to 491 (the valley's authored cord lane). */
export const CORD = { x0: 287, x1: 491, y: 355, amp: 7 } as const;
export function drawCord(pen: Pen) {
  for (let j = 0; j < 3; j++) {
    const strand = pen.trace((x) => CORD.y + CORD.amp * sin(x * 0.073 + (TAU * j) / 3), 2, CORD.x0, CORD.x1);
    pen.draw(strand, null, SHADOW, 6);
    pen.draw(strand, null, [IVORY, '#f47349', GOLD][j], 3.2);
  }
}

/** loom.js stars: 22 stars over a chapter's own spread (5: 129 × 22; 8: 89 × 40). */
export function starField(x: number, y: number, chapter: number): { x: number; y: number; k: number }[] {
  const r = accessorySeed(chapter);
  const sx = chapter === 8 ? 89 : 129;
  const sy = chapter === 5 ? 22 : chapter === 8 ? 40 : 75;
  return Array.from({ length: 22 }, () => {
    const u = x + sx * (r() - 0.5);
    const v = y + sy * (r() - 0.5);
    return { x: u, y: v, k: 4 + 8 * r() };
  });
}
export function drawStars(pen: Pen, x: number, y: number, chapter: number) {
  starField(x, y, chapter).forEach((s, i) => {
    if (i % 4 === 0) pen.light(s.x, s.y, 21, '#ffba5898');
    pen.star(s.x, s.y, s.k, IVORY);
    if (i % 3 === 0) pen.star(s.x, s.y, s.k * 0.75, GOLD, 1.43);
  });
}

/** loom.js shadow: three lit cypresses, each casting its long shadow to the right, rooted at these feet. */
export function shadowFeet(x: number, y: number): [number, number][] {
  return [0, 1, 2].map((j) => [x - 59 + j * 26, y + 9 * cos(j * 1.5)]);
}
export function drawShadows(
  pen: Pen,
  x: number,
  y: number,
  chapter: number,
  tree: (pen: Pen, x: number, y: number, h: number, r: () => number, lit: boolean) => void,
) {
  const r = landscapeSeed(chapter);
  shadowFeet(x, y).forEach(([u, v], j) => {
    pen.draw(`M${u} ${v}q23 0 66 22q-36 -4 -66 -22`, INK, GOLD, 1.2);
    tree(pen, u, v, 34 + j * 6, r, true);
  });
}

/** loom.js thorn fire (not the forest): logs, three small flames and the pot hung over them, at place(x, y + 32). */
export function drawThornFire(pen: Pen, x: number, y: number, chapter: number) {
  const r = accessorySeed(chapter);
  pen.place(x, y + 32, 1, 0, () => {
    for (let i = 0; i < 6; i++) {
      const t = -31 + 12 * i;
      pen.draw(`M${t} 1l12 -14 -2 -8m2 8 6 -6`, null, INK, 3.7);
      pen.draw(`M${t} 1l12 -14 -2 -8m2 8 6 -6`, null, GOLD, 1.2);
    }
    for (let j = -1; j <= 1; j++) {
      pen.place(14 * j, -5, (j === 0 ? 1 : 0.64) * 0.72, j * 0.36, () => {
        pen.draw('M0 0Q-33 -2 -15 -35L-11 -21Q-1 -29 -6 -47Q32 -7 0 0Z', '#c44922', INK, 2.7);
        pen.draw('M0 -2Q-21 -6 -3 -31Q1 -18 8 -24Q18 -9 0 -2Z', '#ffa841', GOLD, 1.32);
        pen.draw('M0 -2Q-10 -6 0 -18Q9 -7 0 -2', IVORY);
      });
    }
    for (let j = 0; j < 11; j++) pen.star(r() * 53 - 27, -29 - r() * 27, 1 + r() * 3.2, GOLD);
    pen.draw('M-22 -63H22Q28 -37 0 -35Q-28 -37 -22 -63Z', INK, GOLD, 2.1);
    pen.draw('M-24 -60H24M-21 -52H21M-18 -45H18', null, PAPER, 2);
    for (let j = -2; j <= 2; j++) pen.diamond(j * 8, -56, 4, 3, '#d46631', IVORY, 1);
  });
}

/** loom.js flowers: eleven garden flowers, flower(238 + 27i, 416 + 6 sin i, .73 + .67r) each with its own lean. */
export function gardenBlooms(chapter: number): { x: number; y: number; k: number; a: number }[] {
  const r = accessorySeed(chapter);
  return Array.from({ length: 11 }, (_, i) => {
    const k = 0.73 + r() * 0.67;
    const a = (r() - 0.5) * 0.56;
    return { x: 238 + i * 27, y: 416 + 6 * sin(i), k, a };
  });
}

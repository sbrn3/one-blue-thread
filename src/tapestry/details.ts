// tapestry-art S09 — verse detail motifs and placement resolution.
//
// Starts with the five James 5 (`j05`) motifs ported from
// docs/plans/tapestry-art/loom.js: moths (5:2), wheat (5:7), carved lit
// doorway (5:9), woven oil flask (5:14), and rainfall (5:18).
//
// Every motif emits its pose bounds, scale limits, contact path, clip rule,
// protected recognition features, and immutable draw commands in the shared
// 760 × 504 logical grid (quantised to 1/16 unit). Both the picker thumbnail
// and the committed tapestry draw the exact same resolved commands under the
// final grain pass. Nothing here reads the clock, the log, or Math.random().

import { PATH_NUMBER, PATH_SEGMENT, cull, pathContours } from './cull';
import { textileFamily } from './families';
import {
  choose,
  roomOf,
  union,
  type Box,
  type Candidate,
  type FutureSubject,
  type Placement,
  type Reservation,
} from './placement';
import {
  COAST_DYES,
  H,
  Pen,
  SCENE_VERSION,
  W,
  Y0,
  Y1,
  boundsOf,
  pointsOf,
  q16,
  seed,
  type Group,
  type Node,
  type Scene,
  type Support,
} from './scene';

import {
  CORD,
  VALLEY_D,
  VALLEY_POSES,
  VINE_FOOT,
  autumnLeaves,
  drawAutumn,
  drawCord,
  drawCurrent,
  drawGlints,
  drawGrapevine,
  drawLeaf as drawValleyLeaf,
  drawShadows,
  drawStars,
  drawStones,
  drawThornFire,
  drawWind,
  gardenBlooms,
  glints,
  riverStones,
  shadowFeet,
  starField,
  windLeaves,
  FISH_POSES,
  budAt,
  cordY,
  drawBirds,
  drawBlossom,
  drawFish,
  drawRays,
  drawRipples,
  drawSilverCord,
  flock,
  openedBuds,
  rays,
  RAY_BODY,
  rippleCrests,
  type ValleySymbol,
  accessorySeed,
} from './valleyDetails';

export { pathContours } from './cull';

const { sin, cos, hypot, max, min, abs, atan2, round, pow, PI } = Math;
const TAU = PI * 2;

/** S09: James 5. */
export type J05Symbol = 'moths' | 'wheat' | 'door' | 'flask' | 'rain';
/** S10: James 1–4, fitted to the supports their scene emits. */
export type FittedSymbol =
  | 'waves'
  | 'flowers'
  | 'crown'
  | 'ring'
  | 'boat'
  | 'fire'
  | 'songbird'
  | 'olive'
  | 'village'
  | 'mist';
/** S12: the quill and inkwell (plates/ink-pen.svg), the one motif new to the family scenes. */
export type FamilySymbol = 'pen';
export type DetailSymbol = J05Symbol | FittedSymbol | ValleySymbol | FamilySymbol;

const FITTED: ReadonlySet<string> = new Set<FittedSymbol>([
  'waves',
  'flowers',
  'crown',
  'ring',
  'boat',
  'fire',
  'songbird',
  'olive',
  'village',
  'mist',
]);
/** True for a symbol fitted to its scene's supports (S10), not to a fixed authored box. */
export const isFitted = (s: DetailSymbol): s is FittedSymbol => FITTED.has(s);
/** S11: every Ecclesiastes detail is fitted to the valley's own supports (valleyTries), whatever its symbol. */
export const isValley = (spec: Pick<DetailSpec, 'book'>): boolean => spec.book === 'ecclesiastes';
/** True when a catalogue entry is fitted to its scene's supports (S10 James 1–4, S11 the valley). */
export const isFittedSpec = (spec: Pick<DetailSpec, 'book' | 'symbol'>): boolean => isValley(spec) || isFamilySpec(spec) || isFitted(spec.symbol);

const PAPER = '#ffdfa1';
const IVORY = '#fff1bd';
const GOLD = '#ffcc6a';
const INK = '#102742';
const SHADOW = '#0b1c44';
const D4 = '#042940';

/** A catalogue item descriptor fed into placement and motif rendering. */
export interface DetailSpec {
  readonly key: string;
  readonly book: string;
  readonly chapter: number;
  readonly verse: number;
  readonly symbol: DetailSymbol;
  readonly label: string;
  /** Viewfinder swatch from atlas.json: [centreX, centreY, width]. */
  readonly swatch: readonly [number, number, number];
}

/** An immutable resolved verse detail, ready for preview, validation and commit. */
export interface ResolvedDetail {
  readonly key: string;
  readonly version: number;
  readonly book: string;
  readonly chapter: number;
  readonly verse: number;
  readonly symbol: DetailSymbol;
  readonly poseId: string;
  readonly supportId: string;
  readonly label: string;
  readonly accessibilityLabel: string;
  readonly transform: Readonly<{ x: number; y: number; scale: number; angle: number }>;
  readonly scaleLimits: Readonly<{ min: number; max: number }>;
  readonly bounds: Box;
  /** [left, top, width, height] in logical 760 × 504 units (216:156, clamped to Y0..Y1). */
  readonly crop: readonly [number, number, number, number];
  /** Contact line/surface SVG path in logical space. */
  readonly contact: string;
  /** Clipping rule: SVG path or woven-mask identifier. */
  readonly clipRule: string;
  /** Recognition features that must remain visible above background and below grain. */
  readonly protectedFeatures: readonly string[];
  /** Occupied shape plus breathing room, held across later seals. */
  readonly reserved: readonly Box[];
  readonly paintOrder: 'under-grain' | 'in-place' | 'atmosphere';
  /** Changes on any change to pose, support, transform, crop, bounds, version, or scene state. */
  readonly previewKey: string;
  /** Immutable draw commands in logical 760 × 504 space. */
  readonly nodes: readonly Node[];
}

/** The 216:156 swatch crop from atlas.json, clamped to the woven area Y0..Y1. */
export function detailCrop(cx: number, cy: number, width: number): readonly [number, number, number, number] {
  // Never taller than the woven field: a thumbnail never shows the border strips.
  const w = q16(min(W, ((Y1 - Y0) * 216) / 156, max(32, width)));
  const h = q16((w * 156) / 216);
  const left = q16(min(W - w, max(0, cx - w / 2)));
  const top = q16(min(Y1 - h, max(Y0, cy - h / 2)));
  return Object.freeze([left, top, w, h] as const);
}

// ---------------------------------------------------------------------------
// Pure geometry helpers on the scene's logical grid

function boxFrom(x0: number, y0: number, x1: number, y1: number): Box {
  return Object.freeze({ x0: q16(x0), y0: q16(y0), x1: q16(x1), y1: q16(y1) });
}

function sampleSubpaths(d: string, steps = 16): [number, number][][] {
  const out: [number, number][][] = [];
  let cur: [number, number][] = [];
  let at: [number, number] = [0, 0];
  let sx = 0;
  let sy = 0;
  const tok = d.match(/[MmLlHhVvQqCcAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  let i = 0;
  let cmd = '';
  const num = () => Number(tok[i++]);
  while (i < tok.length) {
    if (/[a-z]/i.test(tok[i])) cmd = tok[i++];
    const C = cmd.toUpperCase();
    const rel = cmd !== C;
    const ox = rel ? at[0] : 0;
    const oy = rel ? at[1] : 0;
    switch (C) {
      case 'M': {
        if (cur.length > 0) out.push(cur);
        const x = ox + num();
        const y = oy + num();
        at = [x, y];
        sx = x;
        sy = y;
        cur = [at];
        cmd = rel ? 'l' : 'L';
        break;
      }
      case 'L': {
        const x = ox + num();
        const y = oy + num();
        at = [x, y];
        cur.push(at);
        break;
      }
      case 'H': {
        const x = ox + num();
        at = [x, at[1]];
        cur.push(at);
        break;
      }
      case 'V': {
        const y = oy + num();
        at = [at[0], y];
        cur.push(at);
        break;
      }
      case 'Q': {
        const cx = ox + num();
        const cy = oy + num();
        const x = ox + num();
        const y = oy + num();
        const [x0, y0] = at;
        for (let k = 1; k <= steps; k++) {
          const t = k / steps;
          const u = 1 - t;
          cur.push([u * u * x0 + 2 * t * u * cx + t * t * x, u * u * y0 + 2 * t * u * cy + t * t * y]);
        }
        at = [x, y];
        break;
      }
      case 'C': {
        const ax = ox + num();
        const ay = oy + num();
        const bx = ox + num();
        const by = oy + num();
        const x = ox + num();
        const y = oy + num();
        const [x0, y0] = at;
        for (let k = 1; k <= steps; k++) {
          const t = k / steps;
          const u = 1 - t;
          cur.push([
            u * u * u * x0 + 3 * t * u * u * ax + 3 * t * t * u * bx + t * t * t * x,
            u * u * u * y0 + 3 * t * u * u * ay + 3 * t * t * u * by + t * t * t * y,
          ]);
        }
        at = [x, y];
        break;
      }
      case 'A': {
        num(); num(); num(); num(); num();
        const x = ox + num();
        const y = oy + num();
        at = [x, y];
        cur.push(at);
        break;
      }
      case 'Z':
        if (cur.length > 0) cur.push([sx, sy]);
        at = [sx, sy];
        break;
      default:
        break;
    }
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

function insidePoly(poly: readonly [number, number][], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function insideAnyPoly(polys: readonly [number, number][][], x: number, y: number): boolean {
  let hit = false;
  for (const p of polys) if (insidePoly(p, x, y)) hit = !hit;
  return hit;
}

function boxInsideMask(box: Box, polys: readonly [number, number][][]): boolean {
  if (polys.length === 0) return false;
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  const pts: [number, number][] = [
    [box.x0 + 1, box.y0 + 1],
    [box.x1 - 1, box.y0 + 1],
    [box.x0 + 1, box.y1 - 1],
    [box.x1 - 1, box.y1 - 1],
    [cx, box.y0 + 1],
    [cx, box.y1 - 1],
    [box.x0 + 1, cy],
    [box.x1 - 1, cy],
    [cx, cy],
  ];
  return pts.every(([x, y]) => x >= 0 && x <= W && y >= Y0 && y <= Y1 && insideAnyPoly(polys, x, y));
}

function boxHitsProtected(box: Box, scene: Scene, exempt: ReadonlySet<string>): boolean {
  for (const p of scene.protected) {
    if (exempt.has(p.id)) continue;
    const pts = pointsOf(p.d);
    if (pts.length === 0) continue;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of pts) {
      x0 = min(x0, x);
      y0 = min(y0, y);
      x1 = max(x1, x);
      y1 = max(y1, y);
    }
    if (box.x0 < x1 && x0 < box.x1 && box.y0 < y1 && y0 < box.y1) return true;
  }
  return false;
}

function findSupport(scene: Scene, id: string): Support | null {
  return scene.supports.find((s) => s.id === id) ?? null;
}

function buildPreviewKey(
  spec: DetailSpec,
  poseId: string,
  supportId: string,
  transform: { x: number; y: number; scale: number; angle: number },
  crop: readonly [number, number, number, number],
  bounds: Box,
  scene: Scene,
): string {
  const bandsSig = scene.bands
    .map((b) => `${b.chapter}:${b.intervals.map(([a, z]) => `${q16(a)}-${q16(z)}`).join(',')}`)
    .join(';');
  return [
    `s${SCENE_VERSION}`,
    spec.key,
    `pose:${poseId}`,
    `sup:${supportId}`,
    `t:${q16(transform.x)},${q16(transform.y)},${q16(transform.scale)},${q16(transform.angle)}`,
    `c:${crop.map(q16).join(',')}`,
    `b:${q16(bounds.x0)},${q16(bounds.y0)},${q16(bounds.x1)},${q16(bounds.y1)}`,
    `w:${bandsSig}`,
  ].join('|');
}

// ---------------------------------------------------------------------------
// Motif draw command emitters (ported from docs/plans/tapestry-art/loom.js)

function drawLeaf(pen: Pen, x: number, y: number, a: number, length: number, width: number, fill: string, vein: string) {
  pen.place(x, y, 1, a, () => {
    const p = pen.path().moveTo(0, 0);
    p.quadraticCurveTo(length * 0.36, -width, length, 0);
    p.quadraticCurveTo(length * 0.5, width * 0.84, 0, 0);
    pen.draw(p, fill, vein, 0.75);
    pen.line(1, 0, length * 0.83, 0, vein, 0.72);
  });
}

function drawMoth(pen: Pen, x: number, y: number, k: number, turn: number) {
  pen.place(x, y, k, turn, () => {
    // loom.js c.scale(side, 1): mirror each wing pair across the body (x), not y.
    for (const side of [-1, 1]) {
      pen.place(0, 0, side, 0, () => {
        const lower = pen.draw('M1 3Q26 -7 29 14Q22 30 12 25Q2 22 1 3Z', '#bd4931', INK, 2.2);
        pen.clip(lower, () => {
          for (let j = 0; j < 9; j++) pen.line(0, 1, 8 + j * 3, 28 - j, IVORY, 1.3);
        });
        pen.draw('M5 14Q15 30 27 13', null, INK, 3.2);
        const wing = pen.draw('M2 11Q-2 -16 42 -29Q48 -19 38 7Q28 21 2 11Z', IVORY, INK, 2.4);
        pen.clip(wing, () => {
          for (let j = 0; j < 13; j++) pen.line(1, 5, 40 + j, -28 + j * 4.2, '#c67927', 1.4);
          pen.draw('M23 -27Q22 2 36 15', null, INK, 6);
          pen.draw('M27 -27Q28 5 40 12', null, '#cc562d', 3);
          for (let j = 0; j < 6; j++) pen.dot(34 + 2 * cos(j * 0.6), -18 + j * 5, 1.5, INK);
          pen.draw('M10 -3Q24 -16 21 3Q16 9 10 -3Z', '#167577', INK, 1.7);
          pen.star(17, 0, 4.8, IVORY);
        });
        pen.draw('M0 -6Q3 -20 11 -22', null, INK, 1.65);
        pen.dot(11, -22, 1.8, GOLD, INK, 1);
      }, 1);
    }
    pen.draw('M0 -10Q9 -5 0 21Q-9 -5 0 -10Z', INK, GOLD, 1.2);
    for (let j = 0; j < 4; j++) pen.line(-2, -3 + 4 * j, 2, -3 + 4 * j, IVORY, 1);
    pen.dot(0, -9, 4, INK, PAPER, 0.9);
  });
}

function drawWheatStalk(pen: Pen, x: number, y: number, k: number, tilt: number, r: () => number) {
  pen.place(x, y, k, tilt, () => {
    pen.draw('M0 2Q-3 -44 1 -123', null, D4, 5);
    pen.draw('M0 2Q-3 -44 1 -123', null, GOLD, 2.5);
    for (const s of [-1, 1]) {
      drawLeaf(pen, 0, -11 + s * 7, -PI / 2 + s * 0.51, 59, 11, GOLD, D4);
      for (let j = 0; j < 6; j++) {
        const v = -57 - j * 9;
        pen.line(14 * s, v - 15, 20 * s, v - 40, PAPER, 0.88);
        drawLeaf(pen, 0, v, -PI / 2 + s * (0.64 + (0.5 - r()) * 0.2), 23, 12, '#ffda7d', D4);
      }
    }
    drawLeaf(pen, 0, -109, -PI / 2, 27, 11, IVORY, D4);
  });
}

function emitMoths(pen: Pen, x: number, y: number, scale: number, angle: number) {
  pen.place(x, y, scale, angle, () => {
    drawMoth(pen, 11, 0, 0.96, 0.17);
    drawMoth(pen, -44, 20, 0.44, -0.53);
    drawMoth(pen, 53, -31, 0.36, 0.35);
  });
}

function emitWheat(pen: Pen, x: number, y: number, scale: number, angle: number, chapter: number) {
  const r = seed(789 + chapter * 37);
  pen.place(x, y, scale, angle, () => {
    for (let i = 0; i < 8; i++) {
      drawWheatStalk(pen, -84 + 24 * i, 0, 0.62 + 0.26 * r(), 0.51 * r() - 0.23, r);
    }
  });
}

function emitDoor(pen: Pen, x: number, y: number, scale: number, angle: number) {
  pen.place(x, y, scale, angle, () => {
    // Light starts inside the existing cottage arch and falls down the hillside.
    pen.light(-9, -3, 42, '#ffb633c2');
    pen.draw('M-19 7V-14A10 10 0 0 1 1 -14V7Z', IVORY, INK, 2.5);
    pen.draw('M-18 6V-14Q-18 -21 -10 -22V0Z', '#b54e27', INK, 1.4);
    for (let i = 0; i < 3; i++) pen.line(-17 + i * 2.4, -14 - i * 2, -17 + i * 2.4, 3 - i, GOLD, 1.2);
    pen.draw('M-19 5H1Q-62 30 20 47Q40 54 54 67L10 68Q-75 37 -19 5Z', '#ed9530', INK, 1.8);
    for (let j = 0; j < 12; j++) {
      const t = j / 12;
      pen.draw(
        `M${-18 + t * 18} 5Q${-55 - t * 6} 31 ${1 + 24 * t} 50L${10 + t * 40} 67`,
        null,
        j % 3 === 0 ? '#aa4b27' : IVORY,
        1.3,
      );
    }
    for (let j = 0; j < 4; j++) pen.line(-21 - j * 3, 7 + j * 2.7, -j * 4, 7 + j * 2.7, INK, 1.3);
    for (const wx of [26, 45]) pen.rect(wx, -20, 10, 13, IVORY);
  });
}

function emitFlask(pen: Pen, x: number, y: number, scale: number, angle: number) {
  pen.place(x, y, scale, angle, () => {
    pen.draw('M-47 0Q-12 -9 44 0Q29 10 -47 0Z', INK, GOLD, 1.4);
    for (const side of [-1, 1]) {
      pen.place(0, 0, side, 0, () => {
        pen.draw('M7 -60C36 -77 33 -40 17 -33', null, INK, 8);
        pen.draw('M7 -60C36 -77 33 -40 17 -33', null, PAPER, 4);
        pen.draw('M7 -60C36 -77 33 -40 17 -33', null, '#c4672e', 1.5);
      }, 1);
    }
    const vase = pen.draw(
      'M-10 -69H10L7 -49C38 -33 19 -15 10 -7L16 -2H-16L-10 -7C-19 -15 -38 -33 -7 -49Z',
      '#0c4581',
      INK,
      3,
    );
    pen.clip(vase, () => {
      for (let i = 0; i < 15; i++) {
        pen.draw(`M${i - 7} -59q${(i - 7) * 4} 31 0 58`, null, i % 2 ? '#31afaa' : '#8ce4df', 1);
      }
      for (const ry of [-64, -59, -51, -48, -38, -34, -19, -15, -8, -4]) {
        pen.draw(`M-25 ${ry}q25 6 50 0`, null, IVORY, 1.7);
      }
      for (let j = -2; j <= 2; j++) {
        pen.diamond(j * 10, -24 - j * j * 0.5, 5, 7, '#b8452d', GOLD, 1.4);
        pen.star(j * 10, -24 - j * j * 0.5, 3, IVORY);
      }
    });
    pen.draw('M-13 -70H13L11 -65H-11Z', GOLD, INK, 1.8);
    for (let j = 0; j < 5; j++) {
      drawLeaf(pen, 22 + j * 4, -2 - j * 3, -1.3 + j * 0.38, 27 - j, 12, '#12554a', IVORY);
      pen.dot(19 + j * 5, -3 - j * 1.6, 4.6, INK, GOLD, 1.2);
    }
  });
}

/**
 * loom.js rain: 112 streaks started anywhere across the panel's width and the
 * sky's depth (y 47–197), each falling 12–29 units at the loom's slant, none
 * starting on the sun's disc. The pose's reserved box never bounds the
 * drawing, so rain over the whole sky holds only that box against other
 * details and later chapters (placement is unchanged). The cloth's woven mask
 * still clips it (applyDetailsToScene).
 */
function emitRain(pen: Pen, chapter: number, sunX: number, sunY: number, sunR: number) {
  const r = seed(789 + chapter * 37);
  pen.loose(() => {
    for (let i = 0; i < 112; i++) {
      const x = r() * W;
      const y = 47 + r() * 150;
      if (hypot(x - sunX, y - sunY) < sunR) continue;
      const length = 12 + 17 * r();
      const u = x - length * 0.39;
      const v = y + length;
      if (v > Y1) continue;
      pen.line(x + 1.2, y, u + 1.2, v, '#16316980', 2);
      pen.line(x, y, u, v, '#fffad4df', 1.94);
      if (i % 5 === 0) pen.star(u, v, 5.4, IVORY);
      else if (i % 3 === 0) pen.dot(u, v + 4, 1.4, IVORY);
    }
  });
}

// ---------------------------------------------------------------------------
// Pose candidates & resolution (Placement rules)

interface PoseCandidateData {
  readonly poseId: string;
  readonly supportId: string;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly angle: number;
  readonly scaleLimits: Readonly<{ min: number; max: number }>;
  readonly crop: readonly [number, number, number, number];
  readonly contact: string;
  readonly clipRule: string;
  readonly protectedFeatures: readonly string[];
  readonly paintOrder: 'under-grain' | 'in-place' | 'atmosphere';
  readonly label: string;
  readonly accessibilityLabel: string;
  /** S10: drawn reflected (a bird facing the open side, a sprig growing the other way). */
  readonly mirror?: boolean;
}

const MOTH_POSES = [
  { poseId: 'primary', x: 321, y: 128, scale: 1, angle: 0, q: 0, desc: 'in open sky above the hills' },
  { poseId: 'sky-high', x: 321, y: 92, scale: 1, angle: 0, q: 1, desc: 'in the upper sky pocket' },
  // Only where chapter 5 is woven without the cloth beneath it: its own band is too shallow for the full size.
  { poseId: 'sky-pocket', x: 321, y: 92, scale: 0.85, angle: 0, q: 2, desc: 'in the upper sky pocket' },
] as const;
const mothBox = (p: (typeof MOTH_POSES)[number]) =>
  boxFrom(p.x - 56 * p.scale, p.y - 44 * p.scale, p.x + 68 * p.scale, p.y + 38 * p.scale);
const WHEAT_FOOT = 420;
const wheatBox = (sx: number) => boxFrom(sx - 96, 304, sx + 96, WHEAT_FOOT);
const DOOR_BOX = boxFrom(292, 232, 412, 332);
const FLASK_AT = { x: 541, y: 367 } as const;
const FLASK_BOX = boxFrom(FLASK_AT.x - 48, FLASK_AT.y - 72, FLASK_AT.x + 52, FLASK_AT.y + 8);
// A pose's `box` is only what rain reserves and must find woven (placement,
// detailSites, held). It never bounds the drawing: whichever pose is held,
// the streaks fall across the whole sky as loom.js draws them (emitRain).
const RAIN_POSES = [
  { poseId: 'full-sky', box: boxFrom(20, 46, 130, 196), q: 0, desc: 'falling across the woven sky' },
  { poseId: 'upper-sky', box: boxFrom(20, 46, 128, 118), q: 1, desc: 'falling across the woven sky' },
] as const;

/**
 * Every authored pose box of one catalogue entry, independent of any scene:
 * this panel's finite verse-detail sites (Room for later chapters). Repairs
 * use them to leave the verse details room (placement.ts futureCost).
 */
export function detailSites(spec: DetailSpec): readonly Box[] {
  // S10: a fitted subject's sites come from its scene's supports (sceneSites), not a fixed box.
  if (isFittedSpec(spec)) return [];
  switch (spec.symbol) {
    case 'moths':
      // The sky-high pose holds the pocket inside it, so the pocket alone says whether the upper sky is open.
      return MOTH_POSES.filter((p) => p.poseId !== 'sky-high').map(mothBox);
    case 'wheat':
      return [wheatBox(spec.swatch[0])];
    case 'door':
      return [DOOR_BOX];
    case 'flask':
      return [FLASK_BOX];
    case 'rain':
      return RAIN_POSES.map((p) => p.box);
  }
  return [];
}

function candidatesFor(
  spec: DetailSpec,
  scene: Scene,
  wovenPolys: readonly [number, number][][],
): Candidate<PoseCandidateData>[] {
  if (isFittedSpec(spec)) return fittedCandidates(spec, scene);
  const out: Candidate<PoseCandidateData>[] = [];
  const [sx, sy, sw] = spec.swatch;

  if (spec.symbol === 'moths') {
    const sky = findSupport(scene, 'sky/open');
    if (!sky) return out;
    for (const p of MOTH_POSES) {
      const box = mothBox(p);
      if (!boxInsideMask(box, wovenPolys)) continue;
      if (boxHitsProtected(box, scene, new Set())) continue;
      out.push({
        id: `${spec.key}/${sky.id}/${p.poseId}/0`,
        boxes: [box],
        quality: p.q,
        data: {
          poseId: p.poseId,
          supportId: sky.id,
          x: p.x,
          y: p.y,
          scale: p.scale,
          angle: p.angle,
          scaleLimits: { min: 0.75, max: 1.05 },
          crop: detailCrop(p.x, p.y, sw),
          contact: `M${q16(p.x - 10)} ${q16(p.y)}L${q16(p.x + 10)} ${q16(p.y)}`,
          clipRule: sky.d,
          protectedFeatures: ['wing-markings', 'eye-spots', 'antennae'],
          paintOrder: 'atmosphere',
          label: spec.label,
          accessibilityLabel: `${spec.label}, ${p.desc}`,
        },
      });
    }
    return out;
  }

  if (spec.symbol === 'wheat') {
    const slope = findSupport(scene, 'harvest/slope');
    if (!slope) return out;
    const x = sx;
    const y = WHEAT_FOOT;
    const box = wheatBox(sx);
    if (!boxInsideMask(box, wovenPolys)) return out;
    if (boxHitsProtected(box, scene, new Set(['harvest/slope']))) return out;
    out.push({
      id: `${spec.key}/${slope.id}/primary/0`,
      boxes: [box],
      quality: 0,
      data: {
        poseId: 'primary',
        supportId: slope.id,
        x,
        y,
        scale: 1,
        angle: 0,
        scaleLimits: { min: 0.85, max: 1.05 },
        crop: detailCrop(sx, sy, sw),
        contact: `M${q16(x - 84)} ${y}L${q16(x + 84)} ${y}`,
        clipRule: 'woven',
        protectedFeatures: ['wheat-heads', 'stalks'],
        paintOrder: 'under-grain',
        label: spec.label,
        accessibilityLabel: `${spec.label} rooted along the harvest slope`,
      },
    });
    return out;
  }

  if (spec.symbol === 'door') {
    const doorway = findSupport(scene, 'cottage/door');
    if (!doorway) return out;
    const x = 358;
    const y = 263;
    const box = DOOR_BOX;
    if (!boxInsideMask(box, wovenPolys)) return out;
    // Named in-place change to the cottage doorway itself.
    if (boxHitsProtected(box, scene, new Set(['cottage', 'cypress/0', 'cypress/1', 'cypress/2']))) return out;
    out.push({
      id: `${spec.key}/${doorway.id}/in-place/0`,
      boxes: [box],
      quality: 0,
      data: {
        poseId: 'in-place',
        supportId: doorway.id,
        x,
        y,
        scale: 1,
        angle: 0,
        scaleLimits: { min: 1, max: 1 },
        crop: detailCrop(sx, sy, sw),
        contact: doorway.d,
        clipRule: 'woven',
        protectedFeatures: ['carved-arch', 'door-panel', 'threshold-light'],
        paintOrder: 'in-place',
        label: spec.label,
        accessibilityLabel: `${spec.label} shining from the cottage arch`,
      },
    });
    return out;
  }

  if (spec.symbol === 'flask') {
    const field = findSupport(scene, 'field/2') ?? findSupport(scene, 'field/1') ?? findSupport(scene, 'cottage/ledge');
    if (!field) return out;
    const { x, y } = FLASK_AT;
    const box = FLASK_BOX;
    if (!boxInsideMask(box, wovenPolys)) return out;
    if (boxHitsProtected(box, scene, new Set())) return out;
    out.push({
      id: `${spec.key}/${field.id}/resting/0`,
      boxes: [box],
      quality: 0,
      data: {
        poseId: 'resting',
        supportId: field.id,
        x,
        y,
        scale: 1,
        angle: 0,
        scaleLimits: { min: 0.9, max: 1.05 },
        crop: detailCrop(sx, sy, sw),
        contact: `M${q16(x - 47)} ${y}L${q16(x + 44)} ${y}`,
        clipRule: 'woven',
        protectedFeatures: ['woven-body', 'handles', 'rim', 'olive-leaves'],
        paintOrder: 'under-grain',
        label: spec.label,
        accessibilityLabel: `${spec.label} resting on the woven ground`,
      },
    });
    return out;
  }

  if (spec.symbol === 'rain') {
    const sky = findSupport(scene, 'sky/open');
    if (!sky) return out;
    const poses = RAIN_POSES.map((p) => ({ ...p, cx: sx, cy: p.poseId === 'full-sky' ? sy : 84 }));
    for (const p of poses) {
      if (!boxInsideMask(p.box, wovenPolys)) continue;
      if (boxHitsProtected(p.box, scene, new Set())) continue;
      out.push({
        id: `${spec.key}/${sky.id}/${p.poseId}/0`,
        boxes: [p.box],
        quality: p.q,
        data: {
          poseId: p.poseId,
          supportId: sky.id,
          x: p.cx,
          y: p.cy,
          scale: 1,
          angle: 0,
          scaleLimits: { min: 0.9, max: 1.05 },
          crop: detailCrop(p.cx, p.cy, sw),
          contact: `M${q16(p.box.x0)} ${q16(p.box.y0)}L${q16(p.box.x1)} ${q16(p.box.y0)}`,
          clipRule: sky.d,
          protectedFeatures: ['rain-streaks', 'sun-clearance'],
          paintOrder: 'atmosphere',
          label: spec.label,
          accessibilityLabel: `${spec.label} ${p.desc}`,
        },
      });
    }
    return out;
  }

  return out;
}

function emitNodes(spec: DetailSpec, data: PoseCandidateData, scene: Scene): Node[] {
  const pen = new Pen(`detail/${spec.key}`, 1.25);
  if (isFamilySpec(spec)) {
    pen.loose(() => emitFamily(pen, spec, data, scene));
    return pen.root.items;
  }
  if (isValley(spec)) {
    // Pooled (pool.ts): overlapping strokes keep loom.js's paint order, the rest share a path per paint.
    pen.loose(() => emitValley(pen, spec, data, scene));
    return pen.root.items;
  }
  if (isFitted(spec.symbol)) {
    emitFitted(pen, spec.symbol, data, spec.chapter, scene);
    return pen.root.items;
  }
  switch (spec.symbol) {
    case 'moths':
      emitMoths(pen, data.x, data.y, data.scale, data.angle);
      break;
    case 'wheat':
      emitWheat(pen, data.x, data.y, data.scale, data.angle, spec.chapter);
      break;
    case 'door':
      emitDoor(pen, data.x, data.y, data.scale, data.angle);
      break;
    case 'flask':
      emitFlask(pen, data.x, data.y, data.scale, data.angle);
      break;
    case 'rain':
      emitRain(pen, spec.chapter, 174, 136, 62);
      break;
  }
  return pen.root.items;
}

/**
 * Resolve one verse detail against the scene's woven bands, supports,
 * protected shapes and prior reservations, using placement.ts rules.
 * Returns null if no valid pose fits; never fabricates a fallback or icon.
 */
export function resolveDetail(
  spec: DetailSpec,
  scene: Scene,
  reservations: readonly Reservation[] = [],
  future: readonly FutureSubject[] = [],
): ResolvedDetail | null {
  // S09 speed: a scene is never changed once built, and placement is a pure
  // function of it and these plain inputs, so the offers, the save check and
  // the reload after a pick share one resolution per verse.
  let byScene = resolved.get(scene);
  if (!byScene) resolved.set(scene, (byScene = new Map()));
  const key = JSON.stringify([spec, reservations, future]);
  if (byScene.has(key)) return byScene.get(key)!;
  const out = resolveDetailNow(spec, scene, reservations, future);
  byScene.set(key, out);
  return out;
}

const resolved = new WeakMap<Scene, Map<string, ResolvedDetail | null>>();

function resolveDetailNow(
  spec: DetailSpec,
  scene: Scene,
  reservations: readonly Reservation[],
  future: readonly FutureSubject[],
): ResolvedDetail | null {
  if (scene.bands.length === 0) return null;
  const wovenD = scene.bands.map((b) => b.d).join('');
  if (!wovenD) return null;
  const wovenPolys = sampleSubpaths(wovenD, 8);
  // Owner decision 2026-12-22: linen never blocks a verse. Every detail is
  // stitched after the linen (loom.js order: linen on the field strip, then
  // what stands on it), so a missed day costs no verse; only other details
  // (and held earlier ones) are reserved.
  // 12:5 is the boughs' own state (owner decision): it opens buds already on the cloth, where earlier
  // details may already lie, so no reservation blocks it; it still reserves its open blossoms.
  const allReserved = spec.symbol === 'almond' ? [] : reservations;

  const cands = candidatesFor(spec, scene, wovenPolys);
  // Room for later chapters: a fitted subject's possible sites are measured on this
  // very scene, as though the rest of the panel were woven (sceneSites).
  const ahead = future.map((f) => {
    const s = (f as DetailFuture).spec;
    return s && isFittedSpec(s) ? { id: f.id, sites: sceneSites(s, scene) } : f;
  });
  const picked = inPlace(cands, allReserved, `${spec.book}:${spec.chapter}:${spec.verse}`) ?? choose(cands, allReserved, ahead);
  if (!picked) return null;

  const data = picked.data;
  const bounds = picked.box;
  const nodes = emitNodes(spec, data, scene);
  if (nodes.length === 0) return null;

  const previewKey = buildPreviewKey(spec, data.poseId, data.supportId, data, data.crop, bounds, scene);
  return Object.freeze({
    key: spec.key,
    version: SCENE_VERSION,
    book: spec.book,
    chapter: spec.chapter,
    verse: spec.verse,
    symbol: spec.symbol,
    poseId: data.poseId,
    supportId: data.supportId,
    label: data.label,
    accessibilityLabel: data.accessibilityLabel,
    transform: Object.freeze({
      x: q16(data.x),
      y: q16(data.y),
      scale: q16(data.scale),
      angle: q16(data.angle),
    }),
    scaleLimits: Object.freeze({ ...data.scaleLimits }),
    bounds: Object.freeze({ ...bounds }),
    crop: data.crop,
    contact: data.contact,
    clipRule: data.clipRule,
    protectedFeatures: Object.freeze([...data.protectedFeatures]),
    reserved: picked.reserved,
    paintOrder: data.paintOrder,
    previewKey,
    nodes: Object.freeze(nodes),
  });
}

/** The scene's own layers that lie over the chosen details, besides each `fade/n`. */
const OVER_DETAILS: ReadonlySet<string> = new Set(['repeats', 'wash', 'seams', 'fringe', 'border', 'count', 'grain']);

/**
 * Return a copy of `scene` with committed `details` laid where the study lays
 * them (loom.js fabricFor): straight after the picture and its linen, so a
 * detail on the field lies over the linen, and a reread's wash and stitching,
 * the hour's wash and a return's paleness all lie over the detail. Clipped to
 * the woven mask only.
 */
export function applyDetailsToScene(scene: Scene, details: readonly ResolvedDetail[]): Scene {
  if (details.length === 0) return scene;
  const wovenD = scene.bands.map((b) => b.d).join('');
  if (!wovenD) return scene;
  const seen = new Map<string, number>();
  const group: Group = {
    kind: 'group',
    id: 'details',
    clip: wovenD,
    items: details.map((d) => {
      // A repeat of the same verse deepens its own thread in place: drawn again, its own id.
      const n = (seen.get(d.key) ?? 0) + 1;
      seen.set(d.key, n);
      return { kind: 'group' as const, id: n === 1 ? `detail/${d.key}` : `detail/${d.key}#${n}`, items: [...d.nodes] };
    }),
  };

  const items = [...scene.root.items];
  const insertAt = items.findIndex(
    (n) => n.kind === 'group' && (OVER_DETAILS.has(n.id) || n.id.startsWith('fade/')),
  );
  if (insertAt >= 0) items.splice(insertAt, 0, group);
  else items.push(group);

  return {
    ...scene,
    root: {
      ...scene.root,
      items,
    },
  };
}

// ---------------------------------------------------------------------------
// S10 — James 1–4: subjects fitted to the supports their scene emits.
//
// Each fitted pose is tried on the real scene: its contact (hull on water,
// toes on a branch, roots on ground, feet on a terrace) is checked against the
// support itself, its silhouette against the woven mask and protected shapes,
// and textures (waves, mist) need one connected run over visible water.
// A failed check is a named reason, never a smaller or moved substitute.

/** A still-unwoven subject of this panel, carrying its catalogue entry so its sites are measured on the scene. */
export interface DetailFuture extends FutureSubject {
  readonly spec?: DetailSpec;
}

/**
 * The in-place repeat rule: a later seal choosing the same verse deepens the
 * thread where it already lies, treating that one reservation as its support
 * instead of competing for another slot. Every other reservation still holds.
 */
function inPlace<T>(cands: readonly Candidate<T>[], reserved: readonly Reservation[], verse: string): Placement<T> | null {
  if (reserved.length === 0) return null;
  const ordered = [...cands].sort((a, b) => a.quality - b.quality || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const c of ordered) {
    const room = roomOf(c.boxes);
    // S12: a reservation that names its verse is only this verse's own (two verses of one picture share sites).
    const own = reserved.find((r) => sameBoxes(r.boxes, room) && (r.verse === undefined || r.verse === verse));
    if (!own) continue;
    const p = choose([c], reserved.filter((r) => r !== own));
    if (p) return p;
  }
  return null;
}

function sameBoxes(a: readonly Box[], b: readonly Box[]): boolean {
  return a.length === b.length && a.every((p, i) => p.x0 === b[i].x0 && p.y0 === b[i].y0 && p.x1 === b[i].x1 && p.y1 === b[i].y1);
}

type Pt = [number, number];

/** Vertical runs [y0, y1] of a region, one list per column every COL units across the grid. */
interface Columns {
  readonly cols: readonly (readonly [number, number][])[];
}
const COL = 2;

function columnsOf(polys: readonly (readonly Pt[])[]): Columns {
  const cols: [number, number][][] = [];
  for (let i = 0; i <= W / COL; i++) {
    const x = i * COL + 1e-3;
    const ys: number[] = [];
    for (const p of polys) {
      for (let a = 0, b = p.length - 1; a < p.length; b = a++) {
        const [xa, ya] = p[a];
        const [xb, yb] = p[b];
        if (xa > x !== xb > x) ys.push(ya + ((yb - ya) * (x - xa)) / (xb - xa));
      }
    }
    ys.sort((u, v) => u - v);
    const runs: [number, number][] = [];
    for (let k = 0; k + 1 < ys.length; k += 2) {
      const last = runs[runs.length - 1];
      // Adjacent bands share an edge: touching runs are one run.
      if (last && ys[k] - last[1] <= 0.75) last[1] = max(last[1], ys[k + 1]);
      else runs.push([ys[k], ys[k + 1]]);
    }
    cols.push(runs);
  }
  return { cols };
}

const colAt = (c: Columns, x: number) => (x < 0 || x > W ? null : c.cols[round(x / COL)] ?? null);
const inCols = (c: Columns, x: number, y: number) => !!colAt(c, x)?.some(([a, b]) => y >= a && y <= b);
const spanIn = (c: Columns, x: number, y0: number, y1: number) => !!colAt(c, x)?.some(([a, b]) => a <= y0 && b >= y1);

/** Every column of `box` (inset by a unit) lies wholly inside the region. */
function boxIn(c: Columns, box: Box, inset = 1): boolean {
  const x0 = box.x0 + inset;
  const x1 = box.x1 - inset;
  const y0 = box.y0 + inset;
  const y1 = box.y1 - inset;
  if (x0 < 0 || x1 > W || y0 < Y0 || y1 > Y1 + 3 || x1 < x0) return false;
  for (let x = x0; ; x += COL) {
    const at = min(x, x1);
    if (!spanIn(c, at, y0, y1)) return false;
    if (at >= x1) return true;
  }
}

/** A support curve (a trace, monotonic in x) as its sampled points. */
function curveOf(d: string): Pt[] {
  return (sampleSubpaths(d, 8)[0] ?? []) as Pt[];
}
function curveY(pts: readonly Pt[], x: number): number {
  if (pts.length === 0) return NaN;
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][0] >= x) {
      const [a, b] = pts[i - 1];
      const [c, d] = pts[i];
      return c === a ? d : b + ((d - b) * (x - a)) / (c - a);
    }
  }
  return pts[pts.length - 1][1];
}

interface ProtShape {
  readonly id: string;
  readonly box: Box;
  readonly circle?: { x: number; y: number; r: number };
}
const CIRCLE = /^M(-?[\d.]+) (-?[\d.]+)A([\d.]+) [\d.]+ 0 1 [01] (-?[\d.]+) (-?[\d.]+)A/;

/** One scene's placement facts, measured once (a scene never changes after it is built). */
interface Geo {
  readonly woven: Columns;
  /** Water you can see: water supports, less what nearer ground (a slope) covers. */
  readonly water: Columns;
  readonly sea: Support | null;
  /** The slope's covered ground as one closed shape, excluded from water textures. */
  readonly slopeBelow: string | null;
  readonly shapes: readonly ProtShape[];
}
const geos = new WeakMap<Scene, Geo>();

function geoOf(scene: Scene): Geo {
  const hit = geos.get(scene);
  if (hit) return hit;
  const wovenD = scene.bands.map((b) => b.d).join('');
  const woven = columnsOf(wovenD ? (sampleSubpaths(wovenD, 8) as Pt[][]) : []);
  const sea = scene.supports.find((s) => s.kind === 'water') ?? null;
  const slope = scene.supports.find((s) => s.kind === 'slope') ?? null;
  const ground = slope ? curveOf(slope.d) : [];
  const raw = columnsOf(sea ? (sampleSubpaths(sea.d, 8) as Pt[][]) : []);
  const water: Columns = {
    cols: raw.cols.map((runs, i) => {
      const top = ground.length ? curveY(ground, i * COL) : Infinity;
      return runs.map(([a, b]) => [a, min(b, top)] as [number, number]).filter(([a, b]) => b - a > 0.5);
    }),
  };
  const shapes = scene.protected.map((p): ProtShape => {
    const m = CIRCLE.exec(p.d);
    if (m) {
      const [x0, y, r, x1] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
      const x = (x0 + x1) / 2;
      return { id: p.id, box: { x0: x - r, y0: y - r, x1: x + r, y1: y + r }, circle: { x, y, r } };
    }
    return { id: p.id, box: boundsOf(p.d) };
  });
  const geo: Geo = {
    woven,
    water,
    sea,
    slopeBelow: slope ? `${slope.d}L${W + 2} ${Y1 + 3}L-2 ${Y1 + 3}Z` : null,
    shapes,
  };
  geos.set(scene, geo);
  return geo;
}

/** The protected shape `box` meets (a circle by its true radius), or null. */
function protectedHit(box: Box, geo: Pick<Geo, 'shapes'>, exempt: ReadonlySet<string> = new Set()): string | null {
  for (const s of geo.shapes) {
    if (exempt.has(s.id)) continue;
    if (s.circle) {
      const { x, y, r } = s.circle;
      const dx = x - max(box.x0, min(x, box.x1));
      const dy = y - max(box.y0, min(y, box.y1));
      if (dx * dx + dy * dy < r * r) return s.id;
    } else if (box.x0 < s.box.x1 && s.box.x0 < box.x1 && box.y0 < s.box.y1 && s.box.y0 < box.y1) return s.id;
  }
  return null;
}

/** The box of everything a set of draw commands can paint, within its clips (mask-aware bounds). */
function nodeBounds(nodes: readonly Node[]): Box | null {
  let out: Box | null = null;
  const meet = (a: Box, b: Box | null): Box | null => {
    if (!b) return a;
    const c = { x0: max(a.x0, b.x0), y0: max(a.y0, b.y0), x1: min(a.x1, b.x1), y1: min(a.y1, b.y1) };
    return c.x1 > c.x0 && c.y1 > c.y0 ? c : null;
  };
  const visit = (n: Node, clip: Box | null) => {
    if (n.kind === 'draw') {
      const raw = pathBox(n.d);
      const pad = n.style === 'stroke' ? n.width / 2 : 0;
      const b = meet({ x0: raw.x0 - pad, y0: raw.y0 - pad, x1: raw.x1 + pad, y1: raw.y1 + pad }, clip);
      if (b) out = out ? union([out, b]) : b;
      return;
    }
    const c = n.clip ? meet(boundsOf(n.clip), clip) : clip;
    if (n.clip && !c) return;
    for (const item of n.items) visit(item, c);
  };
  for (const n of nodes) visit(n, null);
  return out;
}

/**
 * A path's box: end and control points, and a half-circle arc (every circle
 * the pens draw) by its true radius; any other arc grows by its reach.
 */
function pathBox(d: string): Box {
  const segs = d.match(PATH_SEGMENT);
  if (!segs || segs.join('') !== d) return boundsOf(d);
  let b: Box | null = null;
  const grow = (x: number, y: number, r = 0) => {
    const c = { x0: x - r, y0: y - r, x1: x + r, y1: y + r };
    b = b ? union([b, c]) : c;
  };
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  for (const seg of segs) {
    const c = seg[0];
    const n = (seg.slice(1).match(PATH_NUMBER) ?? []).map(Number);
    switch (c) {
      case 'M':
      case 'L':
        for (let i = 0; i + 1 < n.length; i += 2) grow((x = n[i]), (y = n[i + 1]));
        if (c === 'M') [sx, sy] = [x, y];
        break;
      case 'Q':
      case 'C':
        for (let i = 0; i + 1 < n.length; i += 2) grow(n[i], n[i + 1]);
        [x, y] = [n[n.length - 2], n[n.length - 1]];
        break;
      case 'H':
        grow((x = n[n.length - 1]), y);
        break;
      case 'V':
        grow(x, (y = n[n.length - 1]));
        break;
      case 'h':
        for (const v of n) grow((x += v), y);
        break;
      case 'v':
        for (const v of n) grow(x, (y += v));
        break;
      case 'l':
        for (let i = 0; i + 1 < n.length; i += 2) grow((x += n[i]), (y += n[i + 1]));
        break;
      case 'A':
        for (let i = 0; i + 6 < n.length + 0; i += 7) {
          const [rx, ry, , , , ex, ey] = n.slice(i, i + 7);
          const R = max(abs(rx), abs(ry));
          const chord = hypot(ex - x, ey - y);
          if (abs(rx - ry) < 1e-6 && abs(chord - 2 * R) < 0.02 * R + 0.02) grow((x + ex) / 2, (y + ey) / 2, R);
          else {
            const reach = max(2 * R, chord);
            grow(x, y, reach);
            grow(ex, ey, reach);
          }
          [x, y] = [ex, ey];
        }
        break;
      case 'Z':
      case 'z':
        [x, y] = [sx, sy];
        break;
      default:
        return boundsOf(d);
    }
  }
  return b ?? boundsOf(d);
}

/** The box of a local box carried by a pose (translate, rotate, scale; mirrored in x). */
function placeBox(local: Box, x: number, y: number, k: number, angle: number, mirror = false): Box {
  const kx = mirror ? -k : k;
  const c = cos(angle);
  const s = sin(angle);
  const pts = [
    [local.x0, local.y0],
    [local.x1, local.y0],
    [local.x0, local.y1],
    [local.x1, local.y1],
  ].map(([u, v]) => [x + c * kx * u - s * k * v, y + s * kx * u + c * k * v]);
  return boxFrom(
    min(...pts.map((p) => p[0])),
    min(...pts.map((p) => p[1])),
    max(...pts.map((p) => p[0])),
    max(...pts.map((p) => p[1])),
  );
}
function placePt(lx: number, ly: number, x: number, y: number, k: number, angle: number, mirror = false): Pt {
  const kx = mirror ? -k : k;
  return [x + cos(angle) * kx * lx - sin(angle) * k * ly, y + sin(angle) * kx * lx + cos(angle) * k * ly];
}

/** A rigid motif's own box at the origin (drawn once, measured from its commands). */
const localBoxes = new Map<string, Box>();
function localBox(id: string, draw: (pen: Pen) => void): Box {
  const hit = localBoxes.get(id);
  if (hit) return hit;
  const pen = new Pen('measure', 1.25);
  draw(pen);
  const b = nodeBounds(pen.root.items) ?? { x0: 0, y0: 0, x1: 0, y1: 0 };
  localBoxes.set(id, b);
  return b;
}

/** One authored pose tried on a scene: where it would lie, and every reason it can't. */
interface Try {
  readonly poseId: string;
  readonly supportId: string;
  readonly sample: number;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly angle: number;
  readonly mirror: boolean;
  readonly q: number;
  readonly box: Box;
  /** All it draws, for its offer picture, when a tip of it isn't reserved. */
  readonly shown?: Box;
  /** S11: a scattered motif (leaves, stars) reserves each of its parts, not the air between them. */
  readonly parts?: readonly Box[];
  readonly contact: string;
  readonly clipRule: string;
  readonly desc: string;
  readonly reasons: string[];
}

/** One pose's fit on a scene, for evidence: lexical candidates, suitable placements and offers are told apart. */
export interface FitTry {
  readonly id: string;
  readonly poseId: string;
  readonly supportId: string;
  readonly box: Box;
  /** The authored quality band (lower is better). */
  readonly quality: number;
  /** Empty when the pose fits; otherwise every failed rule, by name. */
  readonly reasons: readonly string[];
}

const D = COAST_DYES.dawn;
const MIN_WAVE_RUN = 48;
const MIN_MIST_RUN = 120;
/**
 * The tip of the top strand over the hill isn't reserved: it ends in the breathing
 * room of the lit doorway (5:9), clear of the door itself, and neither rules out the other.
 */
const MIST_TIP = 8;
/** Likewise the crests' last curl over the hill: it ends in the breathing room of the gold ring (2:2), clear of the ring itself. */
const WAVE_TIP = 10;
/** Authored ornament lanes of the coast: the only places a ring or a crown may lie. */
const LANES = {
  crown: { id: 'ornament/laurel', x: 616, y: 379, desc: 'among the wheat below the olive' },
  ring: { id: 'ornament/ring', x: 206, y: 325, desc: 'on the near bank of the bay' },
} as const;

const line = (pts: readonly Pt[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${q16(x)} ${q16(y)}`).join('');

/** The longest connected stretch, in logical units, of a horizontal line where `ok` holds. */
function longestRun(x0: number, x1: number, y: number, ok: (x: number, y: number) => boolean): number {
  let best = 0;
  let start: number | null = null;
  for (let x = max(0, x0); x <= min(W, x1); x += 1) {
    if (ok(x, y)) {
      if (start === null) start = x;
      best = max(best, x - start);
    } else start = null;
  }
  return best;
}

/** A texture's box cut to the visible water it is clipped to; null when none shows. */
function waterBox(geo: Geo, box: Box): Box | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let x = max(0, box.x0); x <= min(W, box.x1); x += COL) {
    for (const [a, b] of colAt(geo.water, x) ?? []) {
      const u = max(a, box.y0);
      const v = min(b, box.y1);
      if (v <= u) continue;
      x0 = min(x0, x);
      x1 = max(x1, x);
      y0 = min(y0, u);
      y1 = max(y1, v);
    }
  }
  return x1 > x0 && y1 > y0 ? boxFrom(x0, y0, x1, y1) : null;
}

/** Every piece of visible water inside `box` is woven (else the clip would leave stray fragments). */
function waterWoven(geo: Geo, box: Box): boolean {
  for (let x = max(0, box.x0); x <= min(W, box.x1); x += COL) {
    for (const [a, b] of colAt(geo.water, x) ?? []) {
      const u = max(a, box.y0);
      const v = min(b, box.y1);
      if (v - u > 1 && !spanIn(geo.woven, x, u + 0.5, v - 0.5)) return false;
    }
  }
  return true;
}

/** The nearest ground surface (field or bank) at or above a foot: what it stands on. */
function groundUnder(scene: Scene, x: number, y: number): Support | null {
  let best: Support | null = null;
  let at = -Infinity;
  for (const s of scene.supports) {
    if (s.kind !== 'field' && s.kind !== 'bank' && s.kind !== 'slope') continue;
    const top = curveY(curveOf(s.d), x);
    if (top <= y + 1 && top > at) [best, at] = [s, top];
  }
  return best;
}

/** A quadratic limb's point, direction and the direction's angle at t. */
function limbAt(p: readonly number[], t: number): { pt: Pt; angle: number } {
  const [a, b, u, v, X, Y] = p;
  const s = 1 - t;
  const pt: Pt = [s * s * a + 2 * s * t * u + t * t * X, s * s * b + 2 * s * t * v + t * t * Y];
  const dx = 2 * s * (u - a) + 2 * t * (X - u);
  const dy = 2 * s * (v - b) + 2 * t * (Y - v);
  return { pt, angle: atan2(dy, dx) };
}
/** Fold a direction into (-π/2, π/2]: a perch has no front or back. */
const level = (a: number) => {
  let t = a;
  while (t > PI / 2) t -= PI;
  while (t <= -PI / 2) t += PI;
  return t;
};

function branchWoven(geo: Geo, p: readonly number[], t0: number, t1: number): boolean {
  for (let t = t0; t <= t1 + 1e-9; t += 0.05) {
    const [x, y] = limbAt(p, min(t, t1)).pt;
    if (!inCols(geo.woven, x, y)) return false;
  }
  return true;
}

/** Every authored pose of a fitted subject, tried on `scene`. `ahead` assumes the whole panel woven. */
function fittedTries(spec: DetailSpec, scene: Scene, ahead = false): Try[] {
  const geo = geoOf(scene);
  const woven = (b: Box) => ahead || boxIn(geo.woven, b);
  const wovenAt = (x: number, y: number) => ahead || inCols(geo.woven, x, y);
  const out: Try[] = [];
  const add = (t: Omit<Try, 'reasons'>, reasons: string[]) => {
    const hit = protectedHit(t.box, geo);
    if (hit) reasons.push(`protected:${hit}`);
    out.push({ ...t, reasons });
  };
  const flat = { scale: 1, angle: 0, mirror: false, sample: 0 };
  if (isValley(spec)) return valleyTries(spec, scene, ahead);
  if (isFamilySpec(spec)) return familyTries(spec, scene, ahead);

  switch (spec.symbol as FittedSymbol) {
    case 'waves':
    case 'mist': {
      const sea = geo.sea;
      if (!sea) return out;
      const tangent = scene.supports.find((s) => s.kind === 'flow')?.tangent ?? 0;
      const waves = spec.symbol === 'waves';
      const poses = waves
        ? [
            { poseId: 'shore', x: 126, y: 381, q: 0, desc: 'breaking along the shore' },
            { poseId: 'open-sea', x: 150, y: 305, q: 1, desc: 'rolling in the open sea' },
          ]
        : [
            { poseId: 'over-sea', x: 191, y: 315, q: 0, desc: 'drifting low over the bay' },
            { poseId: 'high-sea', x: 191, y: 250, q: 1, desc: 'drifting over the far water' },
          ];
      for (const p of poses) {
        const angle = waves ? tangent : 0;
        const local = waves ? localBox('waves', (pen) => drawWaves(pen, 0, 0, 0)) : localBox('mist', (pen) => drawMist(pen, 0, 0));
        const whole = placeBox(local, p.x, p.y, 1, angle);
        // Both must lie on seen water, and both run on over the hill beside it (plates j01-v6 and j04-v14).
        const wet = waterBox(geo, whole);
        const box = boxFrom(whole.x0, whole.y0, max(wet?.x1 ?? 0, whole.x1 - (waves ? WAVE_TIP : MIST_TIP)), whole.y1);
        const reasons: string[] = [];
        // The run is measured along the texture's middle line, over water that is seen (and woven).
        const mid = waves ? p.y - 8 : p.y + 4;
        const run = longestRun(whole.x0, whole.x1, mid, (x, y) => inCols(geo.water, x, y) && wovenAt(x, y));
        if (!wet) reasons.push('no-water');
        if (run < (waves ? MIN_WAVE_RUN : MIN_MIST_RUN)) reasons.push('short-run');
        if (wet && !ahead && !waterWoven(geo, wet)) reasons.push('fragment');
        add(
          {
            ...flat,
            angle,
            poseId: p.poseId,
            supportId: sea.id,
            x: p.x,
            y: p.y,
            q: p.q,
            box,
            ...(waves ? { shown: whole } : {}),
            contact: line([
              [whole.x0, mid],
              [whole.x1, mid],
            ]),
            clipRule: 'woven',
            desc: p.desc,
          },
          reasons,
        );
      }
      return out;
    }

    case 'flowers': {
      const slope = scene.supports.find((s) => s.kind === 'slope');
      if (!slope) return out;
      const blooms = meadow(curveOf(slope.d), spec.chapter);
      const pen = new Pen('measure', 1.25);
      drawMeadow(pen, blooms);
      const raw = nodeBounds(pen.root.items)!;
      const box = boxFrom(raw.x0, raw.y0, raw.x1, min(raw.y1, Y1));
      const reasons: string[] = [];
      for (const b of blooms) {
        if (inCols(geo.water, b.x, b.y - 2)) reasons.push(`wet-root:${round(b.x)}`);
        else if (!wovenAt(b.x, b.y - 2)) reasons.push(`unwoven-root:${round(b.x)}`);
      }
      // Each bloom stands in woven cloth (the meadow's outer box also spans the band's open sky).
      for (const b of blooms) {
        const one = new Pen('measure', 1.25);
        drawMeadow(one, [b]);
        const own = nodeBounds(one.root.items)!;
        if (!woven(boxFrom(own.x0, own.y0, own.x1, min(own.y1, Y1)))) reasons.push(`unwoven-bloom:${round(b.x)}`);
      }
      add(
        {
          ...flat,
          poseId: 'meadow',
          supportId: slope.id,
          x: 373,
          y: q16(curveY(curveOf(slope.d), 373)),
          q: 0,
          box,
          contact: line(blooms.map((b) => [b.x, b.y] as Pt)),
          clipRule: 'woven',
          desc: 'rooted along the harvest slope',
        },
        reasons,
      );
      return out;
    }

    case 'crown':
    case 'ring': {
      const lane = LANES[spec.symbol as 'crown' | 'ring'];
      const local = spec.symbol === 'crown' ? localBox('crown', (pen) => drawCrown(pen, 0, 0)) : localBox('ring', (pen) => drawRing(pen, 0, 0));
      const box = placeBox(local, lane.x, lane.y, 1, 0);
      const reasons: string[] = [];
      if (!woven(box)) reasons.push('unwoven');
      add(
        {
          ...flat,
          poseId: 'lane',
          supportId: lane.id,
          x: lane.x,
          y: lane.y,
          q: 0,
          box,
          contact: line([
            [box.x0, box.y1],
            [box.x1, box.y1],
          ]),
          clipRule: 'woven',
          desc: lane.desc,
        },
        reasons,
      );
      return out;
    }

    case 'boat': {
      const sea = geo.sea;
      if (!sea) return out;
      // Offshore, a little below the study's (108, 301) so the far shore's city keeps its breathing room.
      const [x, y, k] = [108, 307, 0.52];
      const box = placeBox(localBox('boat', (pen) => drawBoat(pen, 0, 0, 1, null, null)), x, y, k, 0);
      const reasons: string[] = [];
      // The hull: one unbroken stretch of seen, woven water under the whole waterline.
      const hull: Pt[] = [];
      for (let u = -90; u <= 90; u += 10) hull.push(placePt(u, 4, x, y, k, 0));
      if (hull.some(([hx, hy]) => !inCols(geo.water, hx, hy))) reasons.push('dry-hull');
      else if (hull.some(([hx, hy]) => !wovenAt(hx, hy))) reasons.push('partial-hull');
      // The mast and sails: woven, unobstructed space above it, clear of the headland.
      const sails = placeBox({ x0: -95, y0: -137, x1: 87, y1: -19 }, x, y, k, 0);
      if (!woven(sails)) reasons.push('blocked-mast');
      const mastHit = protectedHit(sails, geo);
      if (mastHit) reasons.push(`blocked-mast:${mastHit}`);
      const bank = scene.supports.find((s) => s.kind === 'bank');
      if (bank) {
        const shore = curveOf(bank.d);
        for (let u = sails.x0; u <= sails.x1; u += 4) if (curveY(shore, u) < sails.y1) reasons.push('headland');
      }
      if (!woven(box)) reasons.push('unwoven');
      add(
        { ...flat, scale: k, poseId: 'offshore', supportId: sea.id, x, y, q: 0, box, contact: line([hull[0], hull[hull.length - 1]]), clipRule: sea.id, desc: 'sailing offshore' },
        [...new Set(reasons)],
      );
      return out;
    }

    case 'fire': {
      const [x, y] = [664, 325];
      const box = placeBox(localBox(`fire:${spec.chapter}`, (pen) => drawFire(pen, 0, 0, spec.chapter)), x, y, 1, 0);
      const reasons: string[] = [];
      const base: Pt[] = [];
      for (let u = -40; u <= 44; u += 6) base.push([x + u, y + 1]);
      const ground = groundUnder(scene, x, y + 1);
      if (!ground) reasons.push('no-ground');
      for (const [bx, by] of base) {
        if (inCols(geo.water, bx, by) || !groundUnder(scene, bx, by)) reasons.push('no-ground');
        else if (!wovenAt(bx, by)) reasons.push('unwoven-ground');
      }
      // Tree by tree, then the fire (their joint box has empty corners below and between the crowns).
      if (fireParts(spec.chapter).some((part) => !woven(placeBox(part, x, y, 1, 0)))) reasons.push('unwoven');
      add(
        { ...flat, poseId: 'clearing', supportId: ground?.id ?? 'none', x, y, q: 0, box, contact: line([base[0], base[base.length - 1]]), clipRule: 'woven', desc: 'kindled in a woodland clearing' },
        [...new Set(reasons)],
      );
      return out;
    }

    case 'village': {
      const ridges = scene.supports.filter((s) => s.kind === 'ridge').sort((a, b) => b.depth - a.depth);
      const ridge = ridges[0];
      if (!ridge || !geo.sea) return out;
      const crest = curveOf(ridge.d);
      // loom.js's own site (plates/j04-v13): on the far shore, just right of the sun.
      const [x, y] = [245, 215];
      const box = placeBox(localBox(`village:${spec.chapter}`, (pen) => drawVillage(pen, 0, 0, spec.chapter)), x, y, 1, 0);
      const reasons: string[] = [];
      const feet = VILLAGE.map(([u, v]) => [x + u, y + v] as Pt);
      for (const [fx, fy] of feet) {
        // A buildable terrace: on the hill's face, above the water line.
        // The front row stands on the waterfront, as on the plate: at most QUAY below the water's far edge.
        const wet = inCols(geo.water, fx, fy - 0.5) && !(colAt(geo.water, fx) ?? []).some(([a, b]) => a <= fy && fy <= b && fy - a <= QUAY);
        if (curveY(crest, fx) > fy + 1 || wet) reasons.push('no-terrace');
        else if (!wovenAt(fx, fy - 1)) reasons.push('unwoven-terrace');
      }
      if (!woven(box)) reasons.push('unwoven');
      // Protected shapes are tried house by house and tree by tree (the town's joint box has empty corners).
      // As on the plate, the western spires and first roof rise into the sun's halo just below its disk:
      // the one exemption, for this site alone.
      for (const part of villageParts(spec.chapter)) {
        const hit = protectedHit(placeBox(part, x, y, 1, 0), geo, CITY_EXEMPT);
        if (hit) reasons.push(`protected:${hit}`);
      }
      out.push({
        ...flat,
        poseId: 'far-shore',
        supportId: ridge.id,
        x,
        y,
        q: 0,
        box,
        contact: line(feet),
        clipRule: 'woven',
        desc: 'on the terrace of the far shore',
        reasons: [...new Set(reasons)],
      });
      return out;
    }

    case 'songbird': {
      // loom.js's own pose (plates/j03-v7): on its twig, which springs from the trunk at the long left limb.
      {
        const [x, y] = BIRD_STUDY;
        const box = placeBox(localBox('songbird:twig', (pen) => drawSongbird(pen, 0, 0, 1, 0, false, true)), x, y, 1, 0);
        const root = placePt(TWIG_ROOT[0], TWIG_ROOT[1], x, y, 1, 0);
        const limb = nearestLimbStart(scene, root, 8);
        const reasons: string[] = [];
        if (!limb) reasons.push('no-limb');
        else if (!ahead && !branchWoven(geo, limb.points!, 0, 0.2)) reasons.push('severed');
        if (!woven(box)) reasons.push('unwoven');
        // Protected shapes are tried against the bird and its twig apart: their joint box has an empty corner
        // beside the tall cypress that neither silhouette paints. As on the plate, the bird sits in front of
        // the small lit cypress behind it (the one exemption; every other perch keeps clear of it).
        for (const part of [
          localBox('songbird', (pen) => drawSongbird(pen, 0, 0, 1, 0, false)),
          localBox('songbird:twig-only', (pen) => drawTwig(pen)),
        ]) {
          const hit = protectedHit(placeBox(part, x, y, 1, 0), geo, TWIG_EXEMPT);
          if (hit) reasons.push(`protected:${hit}`);
        }
        out.push({
          ...flat,
          poseId: 'twig',
          supportId: limb?.id ?? 'none',
          x,
          y,
          q: 0,
          box,
          contact: line([root, root]),
          clipRule: 'woven',
          desc: 'on a twig of the olive',
          reasons: [...new Set(reasons)],
        });
      }
      const local = localBox('songbird', (pen) => drawSongbird(pen, 0, 0, 1, 0, false));
      for (const limb of scene.supports) {
        if (limb.kind !== 'branch' || !limb.points || limb.points.length < 6) continue;
        const w = limb.width ?? 0;
        if (w < 3 || w > 16) continue;
        PERCHES.forEach((t, sample) => {
          const { pt, angle: dir } = limbAt(limb.points!, t);
          const angle = level(dir);
          if (abs(angle) > 0.5) return;
          // Toes rest on the branch's upper edge.
          const top: Pt = [pt[0] + sin(angle) * (w / 2), pt[1] - cos(angle) * (w / 2)];
          const mirror = top[0] < W / 2; // face the open side of the scene
          const [ax, ay] = BIRD_FEET;
          const o0 = placePt(ax, ay, 0, 0, 1, angle, mirror);
          const x = top[0] - o0[0];
          const y = top[1] - o0[1];
          const box = placeBox(local, x, y, 1, angle, mirror);
          const reasons: string[] = [];
          for (const toe of BIRD_TOES) {
            const [tx, ty] = placePt(toe, ay, x, y, 1, angle, mirror);
            if (edgeDistance(limb.points!, w, tx, ty) > 1) reasons.push('loose-toes');
          }
          if (!ahead && !branchWoven(geo, limb.points!, 0, 1)) reasons.push('severed');
          if (!woven(box)) reasons.push('unwoven');
          add(
            {
              poseId: 'perched',
              supportId: limb.id,
              sample,
              x,
              y,
              scale: 1,
              angle,
              mirror,
              q: abs(angle) <= 0.3 && w >= 4 ? 1 : 2,
              box,
              contact: line(BIRD_TOES.map((toe) => placePt(toe, ay, x, y, 1, angle, mirror))),
              clipRule: 'woven',
              desc: 'perched on an olive branch',
            },
            [...new Set(reasons)],
          );
        });
      }
      return out;
    }

    case 'olive': {
      const local = localBox('olive', (pen) => drawSprig(pen, 0, 0, false));
      // loom.js's own pose (plates/j03-v12): hanging low beside the trunk, its tip grafted on the bole.
      {
        const [x, y] = SPRIG_STUDY;
        const k = SPRIG_K;
        const box = placeBox(local, x, y, k, SPRIG_ANGLE);
        const tip = placePt(SPRIG_TIP[0], SPRIG_TIP[1], x, y, k, SPRIG_ANGLE);
        const limb = nearestLimb(scene, tip, 16);
        const reasons: string[] = [];
        if (!limb) reasons.push('no-limb');
        else if (!ahead && !branchWoven(geo, limb.points!, 0, 0.5)) reasons.push('severed');
        if (!woven(box)) reasons.push('unwoven');
        add(
          { poseId: 'hanging', supportId: limb?.id ?? 'none', sample: 0, x, y, scale: k, angle: SPRIG_ANGLE, mirror: false, q: 0, box, contact: line([tip, tip]), clipRule: 'woven', desc: 'hanging beside the olive trunk' },
          reasons,
        );
      }
      const seen = new Set<string>();
      for (const limb of scene.supports) {
        if (limb.kind !== 'branch' || !limb.points || limb.points.length < 6) continue;
        if ((limb.width ?? 0) < 4) continue;
        const joint: Pt = [limb.points[0], limb.points[1]];
        const at = `${q16(joint[0])},${q16(joint[1])}`;
        if (seen.has(at)) continue;
        seen.add(at);
        for (const [poseId, mirror, q] of [
          ['sprig', false, 1],
          ['sprig-left', true, 2],
        ] as const) {
          const k = SPRIG_K;
          const o0 = placePt(SPRIG_FOOT[0], SPRIG_FOOT[1], 0, 0, k, SPRIG_ANGLE, mirror);
          const x = joint[0] - o0[0];
          const y = joint[1] - o0[1];
          const box = placeBox(local, x, y, k, SPRIG_ANGLE, mirror);
          const reasons: string[] = [];
          // The joint and the limb it grows from stay whole: a sprig never hangs off a cut branch.
          if (!ahead && !branchWoven(geo, limb.points, 0, 0.5)) reasons.push('severed');
          if (!woven(box)) reasons.push('unwoven');
          add(
            { poseId, supportId: limb.id, sample: 0, x, y, scale: k, angle: SPRIG_ANGLE, mirror, q, box, contact: line([joint, joint]), clipRule: 'woven', desc: 'grafted at a joint of the olive' },
            reasons,
          );
        }
      }
      return out;
    }
  }
  return out;
}

const PERCHES = [0.35, 0.5, 0.65] as const;
/** loom.js songbird(513, 267): the study's perch, on its own twig. */
const BIRD_STUDY: Pt = [513, 267];
/** The twig's root (local), where it meets the tree. */
const TWIG_ROOT: Pt = [80, 19];
const TWIG_EXEMPT: ReadonlySet<string> = new Set(['cypress/1']);

/** The branch of at least `w` width whose start (its joint with the tree) lies nearest `at`, within 12. */
function nearestLimbStart(scene: Scene, at: Pt, w: number): Support | null {
  let best: Support | null = null;
  let d = 12;
  for (const s of scene.supports) {
    if (s.kind !== 'branch' || !s.points || s.points.length < 6 || (s.width ?? 0) < w) continue;
    const e = hypot(s.points[0] - at[0], s.points[1] - at[1]);
    if (e < d) [best, d] = [s, e];
  }
  return best;
}
/** The songbird's feet (local): the toe line from x -20 to 2 at y 28, centred at -9. */
const BIRD_FEET: Pt = [-9, 28];
const BIRD_TOES = [-20, 2] as const;
const SPRIG_K = 0.98;
const SPRIG_ANGLE = -0.12;
/** The sprig's stem foot (local), set on the joint. */
const SPRIG_FOOT: Pt = [-39, 35];
/** loom.js place(568, 361, .98, -.12): the study's sprig, and its stem tip (local) where it meets the trunk. */
const SPRIG_STUDY: Pt = [568, 361];
const SPRIG_TIP: Pt = [60, -59];

/** The branch of at least `w` width whose centreline passes nearest `at`, within its own half-width plus 12. */
function nearestLimb(scene: Scene, at: Pt, w: number): Support | null {
  let best: Support | null = null;
  let d = Infinity;
  for (const s of scene.supports) {
    if (s.kind !== 'branch' || !s.points || s.points.length < 6 || (s.width ?? 0) < w) continue;
    for (let i = 0; i <= 32; i++) {
      const [px, py] = limbAt(s.points, i / 32).pt;
      const e = hypot(px - at[0], py - at[1]);
      if (e < d && e <= s.width! / 2 + 12) [best, d] = [s, e];
    }
  }
  return best;
}
/** How far below the water's far edge a waterfront house may stand. */
const QUAY = 16;
const CITY_EXEMPT: ReadonlySet<string> = new Set(['sun']);

/** The forest fire's four trees and then its fire, each on its own (local boxes, in drawing order). */
function fireParts(chapter: number): readonly Box[] {
  const hit = fires.get(chapter);
  if (hit) return hit;
  const r = seed(789 + chapter * 37);
  const out = [...FIRE_TREES.map((u) => (pen: Pen) => drawFireTree(pen, u, r)), (pen: Pen) => drawFlames(pen, r)].map((draw) => {
    const pen = new Pen('measure', 1.25);
    draw(pen);
    return nodeBounds(pen.root.items)!;
  });
  fires.set(chapter, out);
  return out;
}
const fires = new Map<number, readonly Box[]>();

/** The coastal city's trees and houses, each on its own (local boxes, in drawing order). */
function villageParts(chapter: number): readonly Box[] {
  const hit = parts.get(chapter);
  if (hit) return hit;
  const r = seed(351 + chapter * 11);
  const out: Box[] = [];
  const measure = (draw: (pen: Pen) => void) => {
    const pen = new Pen('measure', 1.25);
    draw(pen);
    const b = nodeBounds(pen.root.items);
    if (b) out.push(b);
  };
  for (const [u, v] of VILLAGE) {
    measure((pen) => drawTree(pen, u - 14, v, 25 + 18 * r(), r, true));
    measure((pen) => drawHouse(pen, u, v, 0.3 + 0.13 * r()));
  }
  parts.set(chapter, out);
  return out;
}
const parts = new Map<number, readonly Box[]>();

/** The coastal city's houses: offset of each foot from the pose (loom.js: back row of four, then front of three). */
const VILLAGE: readonly Pt[] = Array.from({ length: 7 }, (_, j) => [(j % 4) * 32 - 48 + (j > 3 ? 13 : 0), (j < 4 ? 0 : 15) + 5 * cos(j)] as Pt);

/** Distance from a point to a limb's upper edge (its centreline raised by half its width). */
function edgeDistance(p: readonly number[], w: number, x: number, y: number): number {
  let best = Infinity;
  for (let i = 0; i <= 64; i++) {
    const { pt, angle } = limbAt(p, i / 64);
    const a = level(angle);
    const ex = pt[0] + sin(a) * (w / 2);
    const ey = pt[1] - cos(a) * (w / 2);
    best = min(best, hypot(ex - x, ey - y));
  }
  return best;
}

/** Each meadow flower's root on the slope, its scale and its lean (the slope's incline plus its own tilt). */
function meadow(slope: readonly Pt[], chapter: number): { x: number; y: number; k: number; a: number }[] {
  const r = seed(789 + chapter * 37);
  const out: { x: number; y: number; k: number; a: number }[] = [];
  for (let i = 0; i < 11; i++) {
    const x = 238 + i * 27;
    // loom.js's own scale (0.73–1.4), as on plates/j01-v11.
    const k = 0.73 + r() * 0.67;
    const tilt = (r() - 0.5) * 0.56;
    const y = curveY(slope, x) + 4;
    const incline = atan2(curveY(slope, x + 2) - curveY(slope, x - 2), 4);
    out.push({ x, y, k, a: incline + tilt });
  }
  return out;
}

// 3:1's leaves drift across the whole valley too: their full extent would crop into the top border.
const SWATCH_CROPPED: ReadonlySet<string> = new Set(['almond', 'silver', 'autumn']);
function fittedData(spec: DetailSpec, t: Try): PoseCandidateData {
  const [, , sw] = spec.swatch;
  const view = t.shown ?? t.box;
  const bw = view.x1 - view.x0;
  const bh = view.y1 - view.y0;
  const width = min(W, max(sw, bw * 1.2, (bh * 1.2 * 216) / 156));
  // A change across the whole picture (12:5's opening buds, 12:6's cord across the sky, 3:1's leaves) would crop to nearly
  // the whole cloth: its thumbnail is the atlas swatch the plate shows (screen-choose-e).
  const authored = SWATCH_CROPPED.has(spec.symbol);
  return {
    poseId: t.poseId,
    supportId: t.supportId,
    x: t.x,
    y: t.y,
    scale: t.scale,
    angle: t.angle,
    scaleLimits: { min: t.scale, max: t.scale },
    crop: authored ? detailCrop(spec.swatch[0], spec.swatch[1], sw) : detailCrop((view.x0 + view.x1) / 2, (view.y0 + view.y1) / 2, width),
    contact: t.contact,
    clipRule: t.clipRule,
    protectedFeatures: (isValley(spec) || isFamilySpec(spec) ? VALLEY_FEATURES[spec.symbol] : undefined) ?? FEATURES[spec.symbol as FittedSymbol] ?? [],
    paintOrder: ATMOSPHERE.has(spec.symbol) ? 'atmosphere' : 'under-grain',
    label: spec.label,
    accessibilityLabel: `${spec.label} ${t.desc}`,
    ...(t.mirror ? { mirror: true } : {}),
  };
}

const FEATURES: Readonly<Record<FittedSymbol, readonly string[]>> = {
  waves: ['crests', 'foam'],
  flowers: ['blooms', 'stems'],
  crown: ['laurel-leaves', 'jewel'],
  ring: ['band', 'setting'],
  boat: ['hull', 'mast', 'sails'],
  fire: ['flames', 'logs'],
  songbird: ['head', 'feet', 'tail'],
  olive: ['stem', 'olives', 'leaves'],
  village: ['roofs', 'doors'],
  mist: ['veil'],
};

function fittedCandidates(spec: DetailSpec, scene: Scene): Candidate<PoseCandidateData>[] {
  return fittedTries(spec, scene)
    .filter((t) => t.reasons.length === 0)
    .map((t) => ({ id: `${spec.key}/${t.supportId}/${t.poseId}/${t.sample}`, boxes: t.parts ? [...t.parts] : [t.box], quality: t.q, data: fittedData(spec, t) }));
}

const siteCache = new WeakMap<Scene, Map<string, readonly Box[]>>();
/**
 * Room for later chapters: a fitted subject's possible sites on this panel,
 * measured on the scene's own supports as though every band were woven
 * (contact, protected shapes and visible water still apply). Earlier
 * reservations are applied by placement.ts; nothing looks further ahead.
 */
export function sceneSites(spec: DetailSpec, scene: Scene): readonly Box[] {
  let byScene = siteCache.get(scene);
  if (!byScene) siteCache.set(scene, (byScene = new Map()));
  const hit = byScene.get(spec.key);
  if (hit) return hit;
  const sites = Object.freeze(fittedTries(spec, scene, true).filter((t) => t.reasons.length === 0).map((t) => t.box));
  byScene.set(spec.key, sites);
  return sites;
}

/**
 * Evidence: every authored pose of one subject on this scene, with the rules
 * it breaks (reservations included). A fitted subject reports its contact,
 * mask and protected checks separately; a James 5 subject reports only
 * whether it placed.
 */
export function fitReport(spec: DetailSpec, scene: Scene, reservations: readonly Reservation[] = []): readonly FitTry[] {
  if (!isFittedSpec(spec)) return [];
  // Linen is not a reason: details stitch over it (owner decision 2026-12-22).
  const held = spec.symbol === 'almond' ? [] : reservations; // see resolveDetailNow
  return fittedTries(spec, scene).map((t) => {
    const room = held.filter((r) => r.boxes.some((b) => t.box.x0 < b.x1 && b.x0 < t.box.x1 && t.box.y0 < b.y1 && b.y0 < t.box.y1));
    return {
      id: `${spec.key}/${t.supportId}/${t.poseId}/${t.sample}`,
      poseId: t.poseId,
      supportId: t.supportId,
      box: t.box,
      quality: t.q,
      reasons: [...t.reasons, ...room.map((r) => `occupied:${r.id}`)],
    };
  });
}

// ---------------------------------------------------------------------------
// S12 — verse pictures for the other books: the shared vocabulary fitted to
// each family scene's own supports (families.ts walk). The family scene says
// where land, water and sky lie (painted far to near, so what you see at a
// point is its nearest layer); a picture is tried at finite authored anchors
// and rejected, never moved or shrunk, when its contact, cloth or clearance
// fails. Symbols a family scene has no valid support for are never offered
// (FAMILY_OMITTED), rather than forced into a border or a bare hillside.

/** The family scenes' symbols that have no valid support there, and why. */
export const FAMILY_OMITTED: Readonly<Partial<Record<DetailSymbol, string>>> = Object.freeze({
  crown: 'no authored ornament lane on a family scene',
  ring: 'no authored ornament lane on a family scene',
  cord: 'no authored ornament lane on a family scene',
  silver: 'no authored ornament lane on a family scene',
  moths: 'no woven textile, lamp or doorway pocket',
  olive: 'no olive branch support with a joint (the garden olives are protected crowns)',
  almond: 'no almond branch support',
  autumn: 'no designated foliage to recolour',
  grapes: 'the vineyard stems carry no joints to hang from',
  songbird: 'no branch support with a measured perch',
  fire: 'no grounded hearth or woodland clearing',
  shadow: 'no casting object support',
});

/** True for a word-matched entry of a book woven in a shared family scene (not James or Ecclesiastes). */
export const isFamilySpec = (spec: Pick<DetailSpec, 'book'>): boolean => textileFamily(spec.book) !== null;

const GROUNDS: ReadonlySet<string> = new Set(['ridge', 'slope', 'field', 'bank']);
const LAYERED: ReadonlySet<string> = new Set([...GROUNDS, 'water']);
const ROWS = Y1 - Y0 + 1;

interface FamGeo {
  /** What shows at each point: [column][row], row y − Y0; null is open air. */
  readonly owner: readonly (readonly (Support | null)[])[];
  readonly water: Columns;
  readonly air: Columns;
  readonly woven: Columns;
  readonly shapes: readonly ProtShape[];
  readonly sun: { x: number; y: number; r: number } | null;
  readonly sky: Support | null;
}
const famGeos = new WeakMap<Scene, FamGeo>();

function famGeoOf(scene: Scene): FamGeo {
  const hit = famGeos.get(scene);
  if (hit) return hit;
  const layers = scene.supports
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => LAYERED.has(s.kind))
    .sort((a, b) => a.s.depth - b.s.depth || a.i - b.i);
  const owner = Array.from({ length: W / COL + 1 }, () => new Array<Support | null>(ROWS).fill(null));
  for (const { s } of layers) {
    columnsOf(sampleSubpaths(s.d, 8) as Pt[][]).cols.forEach((runs, c) => {
      for (const [a, b] of runs) for (let r = max(0, Math.ceil(a - Y0)); r <= min(ROWS - 1, Math.floor(b - Y0)); r++) owner[c][r] = s;
    });
  }
  const runsWhere = (ok: (s: Support | null) => boolean): Columns => ({
    cols: owner.map((col) => {
      const runs: [number, number][] = [];
      let start = -1;
      for (let r = 0; r <= ROWS; r++) {
        const on = r < ROWS && ok(col[r]);
        if (on && start < 0) start = r;
        if (!on && start >= 0) {
          runs.push([start + Y0, r - 1 + Y0]);
          start = -1;
        }
      }
      return runs;
    }),
  });
  const shapes: ProtShape[] = [];
  let sun: FamGeo['sun'] = null;
  for (const p of [...scene.protected, ...(scene.occluders ?? [])]) {
    const m = CIRCLE.exec(p.d);
    if (m) {
      const [x0, y, r, x1] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
      const x = (x0 + x1) / 2;
      shapes.push({ id: p.id, box: { x0: x - r, y0: y - r, x1: x + r, y1: y + r }, circle: { x, y, r } });
      if (p.id === 'sun') sun = { x, y, r };
      continue;
    }
    // A protected group (the cypresses, the town) is tried shape by shape: its joint box is mostly air.
    for (const c of pathContours(p.d) ?? [{ box: boundsOf(p.d) }]) shapes.push({ id: p.id, box: c.box });
  }
  // A branch support (the vineyard's stems) is part of the picture: nothing is laid across it.
  for (const s of scene.supports) {
    if (s.kind !== 'branch') continue;
    for (const c of pathContours(s.d) ?? [{ box: boundsOf(s.d) }]) shapes.push({ id: s.id, box: c.box });
  }
  const geo: FamGeo = {
    owner,
    water: runsWhere((s) => s?.kind === 'water'),
    air: runsWhere((s) => s === null),
    woven: geoOf(scene).woven,
    shapes,
    sun,
    sky: scene.supports.find((s) => s.id === 'sky/open') ?? null,
  };
  famGeos.set(scene, geo);
  return geo;
}

const ownerAt = (fg: FamGeo, x: number, y: number): Support | null | undefined =>
  x < 0 || x > W || y < Y0 || y > Y1 ? undefined : fg.owner[round(x / COL)]?.[round(y - Y0)];
/** The top edge of `s` where it shows at column x (the surface a thing stands on), or null. */
function surfaceOf(fg: FamGeo, s: Support, x: number): number | null {
  const col = fg.owner[round(x / COL)];
  if (!col || x < 0 || x > W) return null;
  for (let r = 0; r < ROWS; r++) if (col[r] === s && (r === 0 || col[r - 1] !== s)) return r + Y0;
  return null;
}

/** Each top-level command's box, drawn once at the origin (a motif's parts). */
const famParts = new Map<string, readonly Box[]>();
function partsOf(id: string, draw: (pen: Pen) => void): readonly Box[] {
  const hit = famParts.get(id);
  if (hit) return hit;
  const pen = new Pen('measure', 1.25);
  draw(pen);
  const out = pen.root.items.map((n) => nodeBounds([n])).filter((b): b is Box => !!b);
  famParts.set(id, out);
  return out;
}
const shift = (b: Box, x: number, y: number): Box => ({ x0: b.x0 + x, y0: b.y0 + y, x1: b.x1 + x, y1: b.y1 + y });

/** Anchor columns, centre outward: the lower sample index is the authored preference. */
const FAM_XS: readonly number[] = [380, 340, 420, 300, 460, 260, 500, 220, 540, 180, 580, 140, 620, 100, 660, 60, 700];
const SKY_ROWS: readonly number[] = [104, 134, 74, 164];
const FAM_SAMPLE0 = 100;
/** The quill and inkwell's authored scale (plates/ink-pen.svg is drawn at 1). */
const PEN_K = 0.28;
const FAMILY_FISH = [
  [0, 0, 0.86, 0.21],
  [53, 13, 0.7, 0.16],
] as const;
const RAY_RUN = 18;
/** The share of the loom's width water must span at the hull line for a ship (the sea, not a river). */
const OPEN_WATER = 0.6;
const WHEAT_K = 0.55;
const FLOWER_STEP = 22;

/** Every authored pose of a word-matched subject on a family scene. `ahead` assumes the whole panel woven. */
function familyTries(spec: DetailSpec, scene: Scene, ahead: boolean): Try[] {
  if (FAMILY_OMITTED[spec.symbol]) return [];
  const fg = famGeoOf(scene);
  const c = spec.chapter;
  const out: Try[] = [];
  const woven = (b: Box) => ahead || boxIn(fg.woven, b, 0);
  const wovenAt = (x: number, y: number) => ahead || inCols(fg.woven, x, y);
  const flat = { scale: 1, angle: 0, mirror: false, q: 0 };
  const push = (t: Omit<Try, 'reasons' | 'q' | 'scale' | 'angle' | 'mirror'> & Partial<Try>, parts: readonly Box[], reasons: string[], exempt: ReadonlySet<string> = new Set()) => {
    for (const p of parts) {
      const hit = protectedHit(p, fg, exempt);
      if (hit) reasons.push(`protected:${hit}`);
    }
    out.push({ ...flat, ...t, reasons: [...new Set(reasons)] });
  };
  let sample = FAM_SAMPLE0;

  switch (spec.symbol) {
    case 'stars':
    case 'birds':
    case 'wind':
    case 'rain': {
      // Atmosphere: every part in open, woven sky.
      const draw = (pen: Pen, x: number, y: number) => {
        if (spec.symbol === 'stars') drawStars(pen, x, y, c);
        else if (spec.symbol === 'birds') pen.place(x - 250, y - 141, 1, 0, () => drawBirds(pen, c));
        else if (spec.symbol === 'wind') drawWind(pen, x, y, c);
        else drawRainPatch(pen, x, y, c);
      };
      const local = partsOf(`fam:${spec.symbol}:${c}`, (pen) => draw(pen, 0, 0));
      for (const y of SKY_ROWS) {
        for (const x of FAM_XS) {
          const parts = local.map((b) => shift(b, x, y));
          const reasons: string[] = [];
          if (parts.some((b) => !boxIn(fg.air, b, 0))) reasons.push('not-sky');
          if (parts.some((b) => !woven(b))) reasons.push('unwoven');
          push({ poseId: 'sky', supportId: fg.sky?.id ?? 'sky', sample: sample++, x, y, box: union(parts), contact: line([[x - 10, y], [x + 10, y]]), clipRule: 'woven', desc: SKY_DESC[spec.symbol] ?? 'in the woven sky' }, parts, reasons);
        }
      }
      return out;
    }

    case 'rays': {
      // Light follows a source: the scene's own sun. A clipped texture, held to the open sky; half the fan must show.
      const sun = fg.sun;
      if (!sun || !fg.sky) return out;
      const tips: Box[] = [];
      let run = 0;
      let best = 0;
      for (const { a, l } of rays(c)) {
        const [bx, by] = [sun.x + RAY_BODY.from * cos(a), sun.y + RAY_BODY.from * sin(a)];
        const [tx, ty] = [sun.x + l * cos(a), sun.y + l * sin(a)];
        const tipBox = boxFrom(min(bx, tx), min(by, ty), max(bx, tx), max(by, ty));
        const seen = inCols(fg.air, bx, by) && inCols(fg.air, tx, ty) && wovenAt(bx, by) && wovenAt(tx, ty) && !protectedHit(boxFrom(tx - 1, ty - 1, tx + 1, ty + 1), fg, SUN_ONLY);
        if (seen) tips.push(tipBox);
        run = seen ? run + 1 : 0;
        best = max(best, run);
      }
      const reasons: string[] = [];
      if (best < RAY_RUN) reasons.push('short-run');
      push({ poseId: 'sun', supportId: fg.sky.id, sample: sample++, x: sun.x, y: sun.y, box: tips.length ? union(tips) : boxFrom(sun.x - 1, sun.y - 1, sun.x + 1, sun.y + 1), contact: line([[sun.x, sun.y], [sun.x, sun.y]]), clipRule: fg.sky.id, desc: 'streaming from the sun' }, [], reasons);
      return out;
    }

    case 'gleam':
    case 'light': {
      // A reflection requires water, under its source: every glint on seen, woven water below the sun.
      const sun = fg.sun;
      if (!sun) return out;
      for (const dx of [0, -40, 40]) {
        const x = sun.x + dx;
        for (const [a, b] of colAt(fg.water, x) ?? []) {
          for (let y = a + 16; y <= b - 14; y += 24) {
            const gs = glints(x, y, c);
            const reasons: string[] = [];
            if (gs.some((g) => !inCols(fg.water, g.x, g.y) || !inCols(fg.water, g.x + g.len, g.y))) reasons.push('dry-glint');
            if (gs.some((g) => !wovenAt(g.x, g.y) || !wovenAt(g.x + g.len, g.y))) reasons.push('unwoven');
            const parts = gs.map((g) => boxFrom(g.x - g.star, g.y - max(g.w, g.star), g.x + g.len + g.star, g.y + max(g.w, g.star)));
            const water = ownerAt(fg, x, y);
            push({ poseId: 'reflection', supportId: water?.id ?? 'water', sample: sample++, x, y, box: union(parts), contact: line([[x - 32, y], [x + 32, y]]), clipRule: 'woven', desc: 'glinting on the water below the sun' }, [union(parts)], reasons);
          }
        }
      }
      return out;
    }

    case 'fish':
    case 'current':
    case 'waves':
    case 'mist':
    case 'boat': {
      const water = scene.supports.find((s) => s.kind === 'water');
      if (!water) return out;
      for (const x of FAM_XS) {
        for (const [a, b] of colAt(fg.water, x) ?? []) {
          // Every depth of the water, surface to foot: a fish keeps below the surface lines wherever the cloth is woven.
          for (let y = a + 14; y <= b - 8; y += 20) {
            const reasons: string[] = [];
            if (spec.symbol === 'fish') {
              // Discrete: each fish wholly underwater and woven.
              const parts = FAMILY_FISH.map(([u, v, k, ang], i) => shift(partsOf(`fam:fish:${i}`, (pen) => drawFish(pen, 0, 0, k, ang)).reduce((p, q) => union([p, q])), x + u, y + v));
              if (parts.some((p) => !boxIn(fg.water, p, 0))) reasons.push('not-underwater');
              if (parts.some((p) => !woven(p))) reasons.push('unwoven');
              push({ poseId: 'swimming', supportId: water.id, sample: sample++, x, y, box: union(parts), contact: line([[x, y], [x + 53, y + 13]]), clipRule: 'woven', desc: 'swimming in the water' }, parts, reasons);
            } else if (spec.symbol === 'current' || spec.symbol === 'waves') {
              const box = spec.symbol === 'current' ? placeBox(localBox('current', (pen) => drawCurrent(pen, 0, 0, 0.6)), x, y, 1, 0) : placeBox(localBox('waves', (pen) => drawWaves(pen, 0, 0, 0)), x, y, 1, 0);
              if (!boxIn(fg.water, box, 0)) reasons.push('not-on-water');
              if (!woven(box)) reasons.push('unwoven');
              push({ poseId: spec.symbol === 'current' ? 'flow' : 'crests', supportId: water.id, sample: sample++, x, y, box, contact: line([[box.x0, y], [box.x1, y]]), clipRule: 'woven', desc: spec.symbol === 'current' ? 'running on the water' : 'rolling on the water' }, [box], reasons);
            } else if (spec.symbol === 'mist') {
              const box = placeBox(localBox('mist', (pen) => drawMist(pen, 0, 0)), x, y, 1, 0);
              const runLen = longestRun(box.x0, box.x1, y + 4, (u, v) => inCols(fg.water, u, v) && wovenAt(u, v));
              if (runLen < MIN_MIST_RUN) reasons.push('short-run');
              if (!woven(box)) reasons.push('unwoven');
              push({ poseId: 'over-water', supportId: water.id, sample: sample++, x, y, box, contact: line([[box.x0, y + 4], [box.x1, y + 4]]), clipRule: 'woven', desc: 'drifting low over the water' }, [box], reasons);
            } else {
              const k = 0.52;
              const box = placeBox(localBox('boat', (pen) => drawBoat(pen, 0, 0, 1, null, null)), x, y, k, 0);
              const hull: Pt[] = [];
              for (let u = -90; u <= 90; u += 10) hull.push(placePt(u, 4, x, y, k, 0));
              if (hull.some(([hx, hy]) => !inCols(fg.water, hx, hy))) reasons.push('dry-hull');
              // A ship needs open water: a narrow river can take ripples while rejecting a ship.
              else if (longestRun(0, W, y + 4 * k, (u, v) => inCols(fg.water, u, v)) < OPEN_WATER * W) reasons.push('narrow-water');
              else if (hull.some(([hx, hy]) => !wovenAt(hx, hy))) reasons.push('partial-hull');
              const sails = placeBox({ x0: -95, y0: -137, x1: 87, y1: -19 }, x, y, k, 0);
              if (!woven(sails)) reasons.push('blocked-mast');
              for (let u = sails.x0; u <= sails.x1; u += 4) {
                for (let v = sails.y0; v <= sails.y1; v += 4) {
                  const o = ownerAt(fg, u, v);
                  if (o && o.kind !== 'water' && o.depth > water.depth) reasons.push(`blocked-mast:${o.id}`);
                }
              }
              if (!woven(box)) reasons.push('unwoven');
              push({ poseId: 'afloat', supportId: water.id, sample: sample++, x, y, scale: k, box, contact: line([hull[0], hull[hull.length - 1]]), clipRule: water.id, desc: 'sailing on the water' }, [box], reasons);
            }
          }
        }
      }
      return out;
    }

    case 'door': {
      // A named in-place change to one of the scene's own arched doorways (city family): lit within its arch.
      for (const s of scene.supports) {
        if (s.kind !== 'doorway') continue;
        const box = boundsOf(s.d);
        const reasons: string[] = [];
        if (!woven(box)) reasons.push('unwoven');
        // The doorway belongs to its building (the protected town); anything else in front of it still blocks.
        const hit = protectedHit(box, fg, DOOR_EXEMPT);
        if (hit) reasons.push(`protected:${hit}`);
        const w = box.x1 - box.x0;
        out.push({
          ...flat,
          // The larger doorways read best lit; the smallest are a second band.
          q: w >= DOOR_MIN_W ? 0 : 1,
          poseId: 'in-place',
          supportId: s.id,
          sample: sample++,
          x: (box.x0 + box.x1) / 2,
          y: box.y1,
          box,
          contact: s.d,
          clipRule: s.d,
          desc: 'shining from an arched doorway of the city',
          reasons,
        });
      }
      return out;
    }

    case 'flowers':
    case 'stones':
    case 'wheat':
    case 'village':
    case 'flask':
    case 'pen': {
      const kinds: ReadonlySet<string> =
        spec.symbol === 'village' ? new Set(['ridge', 'slope', 'field']) : spec.symbol === 'pen' ? new Set(['bank']) : spec.symbol === 'flask' ? new Set(['bank', 'field']) : new Set(['slope', 'field', 'bank']);
      for (const s of scene.supports) {
        if (!kinds.has(s.kind)) continue;
        for (const x of FAM_XS) {
          const top = surfaceOf(fg, s, x);
          if (top === null) {
            sample++;
            continue;
          }
          const reasons: string[] = [];
          const onGround = (u: number, v: number) => ownerAt(fg, u, v) === s;
          if (spec.symbol === 'flowers') {
            const { blooms, missing } = familyBlooms(fg, s, x, c);
            if (missing) reasons.push('no-ground');
            const local = partsOf('fam:bloom', (pen) => drawMeadow(pen, [{ x: 0, y: 0, k: 1, a: 0 }])).reduce((p, q) => union([p, q]));
            const parts = blooms.map((b) => placeBox(local, b.x, b.y, b.k, b.a));
            for (const b of blooms) {
              if (!onGround(b.x, b.y)) reasons.push(`wet-root:${round(b.x)}`);
              else if (!wovenAt(b.x, b.y)) reasons.push(`unwoven-root:${round(b.x)}`);
            }
            for (const p of parts) if (!woven(p)) reasons.push('unwoven-bloom');
            push({ poseId: 'meadow', supportId: s.id, sample: sample++, x, y: top, box: parts.length ? union(parts) : boxFrom(x, top, x + 1, top + 1), contact: line(blooms.map((b) => [b.x, b.y] as Pt)), clipRule: 'woven', desc: 'rooted on the hillside', parts }, parts, reasons);
          } else if (spec.symbol === 'stones') {
            const y = top + 8;
            const stones = riverStones(x, y, c);
            const parts = stones.map((st) => placeBox({ x0: -19, y0: -11, x1: 19, y1: 8 }, st.x, st.y, st.k, st.a));
            for (const st of stones) {
              if (!onGround(st.x, st.y + 4)) reasons.push('no-ground');
              else if (!wovenAt(st.x, st.y + 4)) reasons.push('unwoven-ground');
            }
            for (const p of parts) if (!woven(p)) reasons.push('unwoven');
            push({ poseId: 'resting', supportId: s.id, sample: sample++, x, y, box: union(parts), contact: line(stones.slice(0, 3).map((st) => [st.x, st.y + 6] as Pt)), clipRule: 'woven', desc: 'set on the ground' }, parts, reasons);
          } else if (spec.symbol === 'wheat') {
            const y = top + 2;
            const feet: Pt[] = Array.from({ length: 8 }, (_, i) => [x + (-84 + 24 * i) * WHEAT_K, y]);
            for (const [fx] of feet) {
              const t = surfaceOf(fg, s, fx);
              if (t === null || t > y + 1 || t < y - 8) reasons.push('no-field');
              else if (!wovenAt(fx, y)) reasons.push('unwoven-field');
            }
            const box = placeBox(localBox(`wheat:${c}`, (pen) => emitWheat(pen, 0, 0, 1, 0, c)), x, y, WHEAT_K, 0);
            if (!woven(box)) reasons.push('unwoven');
            push({ poseId: 'field', supportId: s.id, sample: sample++, x, y, scale: WHEAT_K, box, contact: line([feet[0], feet[feet.length - 1]]), clipRule: 'woven', desc: 'rooted in the field' }, [box], reasons);
          } else if (spec.symbol === 'village') {
            const y = top + 3;
            const feet = VILLAGE.map(([u, v]) => [x + u, y + v] as Pt);
            for (const [fx, fy] of feet) {
              const o = ownerAt(fg, fx, fy + 1);
              if (!o || !GROUNDS.has(o.kind)) reasons.push('no-terrace');
              else if (!wovenAt(fx, fy)) reasons.push('unwoven-terrace');
            }
            const parts = villageParts(c).map((p) => placeBox(p, x, y, 1, 0));
            for (const p of parts) if (!woven(p)) reasons.push('unwoven');
            push({ poseId: 'terrace', supportId: s.id, sample: sample++, x, y, box: union(parts), contact: line(feet), clipRule: 'woven', desc: 'on a terrace of the hillside' }, parts, reasons);
          } else {
            // A vessel or writing set rests on a level foreground ledge: its whole base on one flat run.
            const half = spec.symbol === 'pen' ? 80 * PEN_K + 2 : 47;
            const ys: number[] = [];
            for (let u = x - half; u <= x + half; u += 4) {
              const t = surfaceOf(fg, s, u);
              if (t === null) reasons.push('no-ledge');
              else ys.push(t);
            }
            if (ys.length && max(...ys) - min(...ys) > 3) reasons.push(`not-level:${round(max(...ys) - min(...ys))}`);
            const y = ys.length ? max(...ys) + 1 : top;
            if (!wovenAt(x - half, y) || !wovenAt(x + half, y)) reasons.push('unwoven-ledge');
            const box =
              spec.symbol === 'pen'
                ? placeBox(localBox('pen', (pen) => drawQuill(pen, 0, 0, 1)), x, y, PEN_K, 0)
                : placeBox(localBox('flask', (pen) => emitFlask(pen, 0, 0, 1, 0)), x, y, 1, 0);
            if (!woven(box)) reasons.push('unwoven');
            push({ poseId: 'resting', supportId: s.id, sample: sample++, x, y, scale: spec.symbol === 'pen' ? PEN_K : 1, box, contact: line([[x - half, y], [x + half, y]]), clipRule: 'woven', desc: spec.symbol === 'pen' ? 'set out on a level ledge' : 'resting on a level ledge' }, [box], reasons);
          }
        }
      }
      return out;
    }
  }
  return out;
}

const SUN_ONLY: ReadonlySet<string> = new Set(['sun']);
const DOOR_EXEMPT: ReadonlySet<string> = new Set(['town']);
/** A doorway at least this wide (logical units) is in the first quality band. */
const DOOR_MIN_W = 10;

/**
 * The lit doorway on a family scene (loom.js's 5:9 door, translated to the
 * city's own arches): the opening filled with lamplight, a half-open leaf
 * against the left jamb and light falling to the threshold, all clipped to
 * the doorway's own outline so the arch and its building stay as woven.
 */
function drawLitArch(pen: Pen, door: string, box: Box) {
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  pen.clip(door, () => {
    pen.light((box.x0 + box.x1) / 2, box.y1 - h * 0.35, max(w, h) * 0.9, '#ffb633e0');
    pen.draw(door, '#ffcf6ad0');
    // The open leaf: a dark panel against the left jamb, its edge caught in the light.
    const leaf = pen.path().moveTo(box.x0, box.y0).lineTo(box.x0 + w * 0.34, box.y0 + h * 0.18).lineTo(box.x0 + w * 0.34, box.y1).lineTo(box.x0, box.y1).closePath();
    pen.draw(leaf, '#b54e27', INK, 0.8);
    pen.line(box.x0 + w * 0.34, box.y0 + h * 0.2, box.x0 + w * 0.34, box.y1, GOLD, 0.9);
    for (let i = 1; i <= 3; i++) pen.line(box.x0 + w * (0.34 + i * 0.15), box.y1 - h * 0.05, box.x0 + w * (0.3 + i * 0.2), box.y1 - h * 0.45, IVORY + 'b0', 0.7);
  });
  pen.draw(door, null, INK, 1);
}
const SKY_DESC: Readonly<Partial<Record<DetailSymbol, string>>> = {
  stars: 'scattered across the woven sky',
  birds: 'flying across the woven sky',
  wind: 'blown across the woven sky',
  rain: 'falling from the woven sky',
};

/** loom.js rain, as a patch of sky (36 streaks over 140 × 80) so it can be placed and reserved. */
function drawRainPatch(pen: Pen, x: number, y: number, chapter: number) {
  const r = seed(789 + chapter * 37);
  for (let i = 0; i < 36; i++) {
    const u = x - 62 + r() * 124;
    const v = y - 38 + r() * 56;
    const length = 12 + 17 * r();
    const a = u - length * 0.39;
    const b = v + length;
    pen.line(u + 1.2, v, a + 1.2, b, '#16316980', 2);
    pen.line(u, v, a, b, '#fffad4df', 1.94);
    if (i % 5 === 0) pen.star(a, b, 5.4, IVORY);
    else if (i % 3 === 0) pen.dot(a, b + 4, 1.4, IVORY);
  }
}

/** plates/ink-pen.svg barb half-lengths, shaft tip to foot (every fourth a dark stitch). */
const BARBS: readonly number[] = [
  23.7, 27.26, 30.64, 33.82, 36.78, 39.5, 41.97, 44.17, 46.08, 47.69, 48.99, 49.97, 50.63, 50.96, 50.96, 50.63, 49.97, 48.99, 47.69, 46.08, 44.17,
  41.97, 39.5, 36.78, 33.82, 30.64, 27.26, 23.7, 19.99, 16.15, 12.21,
];
/**
 * plates/ink-pen.svg: the white quill (vane, highlight, barbs, shaft) laid at
 * 44° behind the blue inkwell (body, lid and foot, bands and a row of
 * diamonds). Local origin: the middle of the inkwell's foot; scaled by k,
 * stroke widths with it.
 */
function drawQuill(pen: Pen, x: number, y: number, k: number) {
  pen.place(x, y, k, 0, () => {
    pen.place(10, -61, 1, (44 * PI) / 180, () => {
      pen.draw('M-2 27C-58 -48 -74 -120 -39 -224Q-17 -293 0 -321Q63 -219 50 -138L35 -124 49 -129Q46 -45 3 24Z', '#f5db98', '#0d1c47', 8 * k);
      pen.draw('M0 22Q-66 -135 0 -316Q27 -152 0 22', '#fff1c4');
      BARBS.forEach((b, i) => {
        const v = -249 + 8.4 * i;
        const dark = i % 4 === 0;
        pen.draw(`M0 ${q16(v)}q${q16(-0.64 * b)} -16 ${q16(-b)} -48M1 ${q16(v)}q${q16(0.7 * b)} -16 ${q16(b)} -49`, null, dark ? '#032445' : '#b86b33', (dark ? 2.7 : 1.7) * k);
      });
      pen.draw('M-5 30Q-19 -142 0 -317Q-6 -135 6 26Z', '#fcdf89', '#663720', 3 * k);
      // The stitch layer: a running stitch down the shaft.
      pen.draw('M0 -300Q-7 -140 0 20', null, IVORY, 1.2 * k, [6 * k, 5 * k, 0]);
    });
    pen.place(0, -80, 1, 0, () => {
      pen.draw('M-38 -18H38V9L75 34V74H-75V34L-38 9Z', '#1f5f7a', '#ffda86', 3 * k);
      pen.draw('M-30 -14V10M30 -14V10', null, '#2b7f94', 6 * k);
      pen.draw('M-42 -23H42V-10H-42ZM-80 72H80V80H-80Z', '#b85629', '#ffda86', 3 * k);
      pen.draw('M-72 36H72M-72 66H72M-52 20H52', null, '#ffda86', 3 * k);
      for (let i = 0; i < 5; i++) {
        const u = -56 + 28 * i;
        pen.draw(`M${u - 14} 51l14 -13 14 13-14 13Z`, '#9d3e2b', '#ffda86', 3 * k);
        pen.dot(u, 51, 4, '#fff0a8');
      }
      pen.draw('M-70 29H70', null, IVORY, 1.2 * k, [5 * k, 4 * k, 0]);
    });
  });
}

/** Five meadow flowers rooted along one ground's visible top, centred on x (loom.js scale and lean). */
function familyBlooms(fg: FamGeo, s: Support, x: number, c: number): { blooms: { x: number; y: number; k: number; a: number }[]; missing: boolean } {
  const r = accessorySeed(c);
  const blooms: { x: number; y: number; k: number; a: number }[] = [];
  let missing = false;
  const top = surfaceOf(fg, s, x);
  for (let i = 0; i < 5; i++) {
    const u = x - 2 * FLOWER_STEP + i * FLOWER_STEP;
    const t = surfaceOf(fg, s, u);
    const k = 0.73 + r() * 0.67;
    const tilt = (r() - 0.5) * 0.56;
    if (t === null || top === null || abs(t - top) > FLOWER_STEP) {
      missing = true;
      continue;
    }
    const incline = atan2((surfaceOf(fg, s, u + 2) ?? t) - (surfaceOf(fg, s, u - 2) ?? t), 4);
    blooms.push({ x: u, y: t + 3, k, a: incline + tilt });
  }
  return { blooms, missing };
}

function emitFamily(pen: Pen, spec: DetailSpec, data: PoseCandidateData, scene: Scene) {
  const { x, y, scale } = data;
  const c = spec.chapter;
  const water = scene.supports.find((s) => s.kind === 'water') ?? null;
  switch (spec.symbol) {
    case 'stars':
      drawStars(pen, x, y, c);
      return;
    case 'birds':
      pen.place(x - 250, y - 141, 1, 0, () => drawBirds(pen, c));
      return;
    case 'wind':
      drawWind(pen, x, y, c);
      return;
    case 'rain':
      drawRainPatch(pen, x, y, c);
      return;
    case 'rays': {
      const sky = scene.supports.find((s) => s.id === 'sky/open');
      if (sky) pen.clip(sky.d, () => pen.place(x - RAY_BODY.x, y - RAY_BODY.y, 1, 0, () => drawRays(pen, c)));
      return;
    }
    case 'gleam':
    case 'light':
      drawGlints(pen, x, y, c);
      return;
    case 'fish':
      for (const [u, v, k, a] of FAMILY_FISH) drawFish(pen, x + u, y + v, k, a);
      return;
    case 'current':
      drawCurrent(pen, x, y, 0.6);
      return;
    case 'waves':
      drawWaves(pen, x, y, 0);
      return;
    case 'mist':
      drawMist(pen, x, y);
      return;
    case 'boat':
      drawBoat(pen, x, y, scale, water?.d ?? null, null);
      return;
    case 'flowers': {
      const s = scene.supports.find((u) => u.id === data.supportId);
      if (s) drawMeadow(pen, familyBlooms(famGeoOf(scene), s, x, c).blooms);
      return;
    }
    case 'stones':
      drawStones(pen, x, y, c);
      return;
    case 'wheat':
      emitWheat(pen, x, y, scale, 0, c);
      return;
    case 'village':
      drawVillage(pen, x, y, c);
      return;
    case 'flask':
      emitFlask(pen, x, y, 1, 0);
      return;
    case 'door': {
      const s = scene.supports.find((u) => u.id === data.supportId);
      if (s) drawLitArch(pen, s.d, boundsOf(s.d));
      return;
    }
    case 'pen':
      drawQuill(pen, x, y, scale);
      return;
  }
}

// --- Fitted motif commands (ported from loom.js) ---------------------------

function emitFitted(pen: Pen, symbol: FittedSymbol, data: PoseCandidateData, chapter: number, scene: Scene) {
  const geo = geoOf(scene);
  const { x, y, scale, angle } = data;
  const mirror = data.mirror ?? false;
  const seaD = geo.sea?.d ?? null;
  switch (symbol) {
    case 'waves':
      // The crests break on over the foot of the hill, as loom.js draws them (plate j01-v6): only the woven cloth ends them.
      drawWaves(pen, x, y, angle);
      return;
    case 'mist':
      // Drifts off the water and over the hillside, as loom.js draws it (plate j04-v14): only the woven cloth ends it.
      drawMist(pen, x, y);
      return;
    case 'flowers': {
      // Rooted again on this scene's slope, exactly as the pose was tried.
      const slope = scene.supports.find((s) => s.kind === 'slope');
      if (slope) drawMeadow(pen, meadow(curveOf(slope.d), chapter));
      return;
    }
    case 'crown':
      drawCrown(pen, x, y);
      return;
    case 'ring':
      drawRing(pen, x, y);
      return;
    case 'boat':
      drawBoat(pen, x, y, scale, seaD, geo.slopeBelow);
      return;
    case 'fire':
      drawFire(pen, x, y, chapter);
      return;
    case 'village':
      drawVillage(pen, x, y, chapter);
      return;
    case 'songbird':
      drawSongbird(pen, x, y, scale, angle, mirror, data.poseId === 'twig');
      return;
    case 'olive':
      pen.place(x, y, mirror ? -scale : scale, angle, () => drawSprig(pen, 0, 0, false), scale);
      return;
  }
}

function drawWaves(pen: Pen, x: number, y: number, angle: number) {
  pen.place(x, y, 1, angle, () => {
    for (let j = 0; j < 3; j++) {
      pen.place(j * 8 - 8, j * 8 - 12, 1 - j * 0.08, 0, () => {
        const crest = 'M-62 4C-32 4 -28 -22 -15 -8Q-27 -10 -23 -4C-12 8 21 -23 36 -11C26 -10 21 0 53 -5Q36 9 -62 4Z';
        pen.draw(crest, j === 1 ? '#11889a' : '#153960', IVORY, 1.6);
        pen.draw('M-47 3Q-25 -4 -24 -7M-16 1Q6 0 24 -9Q17 0 33 0', null, '#91ede2', 1.45);
        for (let i = 0; i < 5; i++) pen.dot(-7 + i * 9, -6 - 6 * sin(i * 0.66), 1.7, IVORY);
      });
    }
  });
}

function drawMist(pen: Pen, cx: number, cy: number) {
  // loom.js plume(x - 100, y - 4, 196).
  const x = cx - 100;
  const y = cy - 4;
  const width = 196;
  for (let j = 0; j < 3; j++) {
    const curve = (u: number) => y + j * 8 + 6 * sin(u * 0.042 - j * 0.42);
    const start = x + j * 13;
    const stop = x + width - j * 16;
    const p = pen.trace(curve, 1, start, stop);
    pen.draw(p, null, '#184360aa', 5.5);
    pen.draw(p, null, '#faefd3', 2.5);
    pen.draw(pen.trace((u) => curve(u) - 2, 1, start + 10, stop - 10), null, '#d1f4eb', 0.87);
    pen.loose(() => {
      for (let i = start + 1; i < stop; i += 6) pen.line(i, curve(i), i + 2, curve(i) - 1, '#629c9d', 0.84);
    });
  }
}

function drawMeadow(pen: Pen, blooms: readonly { x: number; y: number; k: number; a: number }[]) {
  for (const b of blooms) {
    pen.place(b.x, b.y, b.k, b.a, () => {
      const q = 'M0 0Q-3 -16 0 -39M-1 -14Q-8 -29 -14 -29M-1 -8Q8 -20 11 -27';
      pen.draw(q, null, SHADOW, 3.9);
      pen.draw(q, null, '#ffda89', 1.62);
      for (const s of [-1, 1]) {
        pen.place(0, 0, s, 0, () => pen.draw('M0 -8 Q7 -19 16 -18 Q12 -9 0 -8Z M0 -20Q2 -33 9 -34Q10 -27 0 -20Z', PAPER, SHADOW, 0.9), 1);
      }
      for (const [a, c, z] of [
        [-14, -30, 3.5],
        [0, -40, 6],
        [12, -27, 3.8],
      ]) {
        pen.dot(a, c, z, SHADOW);
        for (let i = 0; i < 5; i++) pen.dot(a + cos((i * TAU) / 5) * z * 0.78, c + sin((i * TAU) / 5) * z * 0.78, z * 0.54, '#ffedb8', SHADOW, 0.42);
        pen.dot(a, c, z * 0.47, '#fc9450', SHADOW, 0.92);
      }
    });
  }
}

function drawCrown(pen: Pen, x: number, y: number) {
  for (let i = 0; i < 19; i++) {
    const t = i / 18;
    const a = PI * (t * 1.4 - 0.2);
    const u = x + 36 * cos(a);
    const v = y + 24 * sin(a);
    drawLeaf(pen, u, v, a + 1.22, 17, 9, '#e49832', IVORY);
    drawLeaf(pen, u, v, a + 0.35, 17, 10, '#117568', GOLD);
    pen.dot(u, v, 2.6, IVORY, INK, 1.2);
  }
  pen.diamond(x, y + 25, 9, 7, '#a53622', GOLD, 1.6);
  pen.star(x, y + 25, 5.5, IVORY);
}

function drawRing(pen: Pen, x: number, y: number) {
  pen.place(x, y, 1, 0, () => {
    pen.dot(0, 0, 22, null, SHADOW, 10);
    pen.dot(0, 0, 22, null, GOLD, 7);
    pen.dot(0, 0, 20, null, '#b06024', 1.8);
    pen.loose(() => {
      for (let i = 0; i < 36; i++) {
        const a = (i * TAU) / 36;
        pen.line(20 * cos(a), 20 * sin(a), 25 * cos(a + 0.047), 25 * sin(a + 0.047), IVORY, 1.43);
      }
    });
    pen.diamond(0, -22, 14, 10, GOLD, INK, 1.8);
    pen.diamond(0, -22, 9, 7, '#10586c', PAPER, 1.1);
    pen.star(0, -22, 7, IVORY);
  });
}

function drawBoat(pen: Pen, x: number, y: number, k: number, seaD: string | null, below: string | null) {
  pen.place(x, y, k, 0, () => {
    // Reflections lie on the water only, clipped to its banks.
    const wake = () => {
      for (let j = 0; j < 8; j++) pen.line(-99 + j * 6, 25 + j * 4, 105 - j * 8, 25 + j * 4, PAPER + 'a8', 1.65);
    };
    pen.draw('M-110 -12Q-9 16 108 -15L80 12Q2 33-78 15Z', D[4], PAPER, 3);
    pen.draw('M-89 0Q0 21 91 -1M-81 7Q0 28 85 6', null, GOLD, 2);
    pen.line(0, -136, 0, 2, D[4], 6);
    pen.line(0, -136, 0, -1, PAPER, 2);
    pen.draw('M-7 -128Q-92 -72 -94 -27Q-46 -6 -7 -21Z', IVORY, D[4], 3);
    pen.draw('M8 -103Q79 -53 86 -27L8 -20Z', D[7], PAPER, 2.6);
    for (let i = 0; i < 12; i++) {
      const t = i / 12;
      const p = pen.path().moveTo(-10, -122 + t * 98);
      p.quadraticCurveTo(-90 + 74 * t, -66 + 42 * t, -85 + 74 * t, -25 + 4 * sin(t * PI));
      pen.draw(p, null, D[7], 1.82);
      pen.line(10 + i * 4.4, -92 + i * 4.27, 10 + i * 4.88, -23 - i * 0.56, PAPER, 1.15);
    }
    pen.draw('M2 -133l42 8-42 8Z', '#d36641', PAPER, 1.35);
    // A clip is in logical units whatever the transform: the wake stays on the bay's own water.
    if (seaD) pen.clip(seaD, wake, undefined, below ?? undefined);
    else wake();
  });
}

/** loom.js tree(), without the protection a landscape tree records (a detail's trees protect nothing). */
function drawTree(pen: Pen, x: number, y: number, h: number, r: () => number, lit: boolean, ground: string = D[4]) {
  const wide = h * (0.084 + r() * 0.032);
  const lean = (r() - 0.5) * h * 0.064;
  const turn = (t: number) => x + sin(5 * t) * wide * 0.085 + lean * (1 - t);
  const outer = (t: number) => wide * pow(max(0, sin(t * PI)), 0.62) * (0.48 + 0.78 * t);
  const edge = PAPER;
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
  pen.draw(p, bark, lit ? '#edc987' : edge, h > 60 ? 1.32 : 0.76);
  // Only a taller tree has bark, and its bark draws from the same stream: the next tree's height follows it.
  if (h < 35) return;
  const ink = lit ? ground : edge;
  pen.clip(p, () =>
    pen.loose(() => {
      for (let i = 0; i < round(h * 0.34); i++) {
        const t = r() * 0.85 + 0.08;
        const u = turn(t);
        const v = y - h + 0.93 * t * h;
        const s = i % 2 ? -1 : 1;
        pen.line(u - 0.2, v, u + s * outer(t) * 1.25, v - h * (0.047 + r() * 0.112), ink + (s < 0 ? '52' : 'a0'), 0.35 + r() * 0.75);
      }
      for (let i = -3; i < 4; i += 2) {
        const q = pen.path().moveTo(turn(0) + i * outer(0) * 0.185, y - h);
        for (let j = 1; j <= 50; j++) q.lineTo(turn(j / 50) + i * outer(j / 50) * 0.185, y - h + (j / 50) * h * 0.96);
        pen.draw(q, null, ink + (i < 0 ? '40' : '9b'), 0.56);
      }
    }),
  );
  pen.line(turn(0.66), y - h * 0.075, turn(0.27), y - h * 0.63, ink, 0.85);
}

const FIRE_TREES = [-43, -26, 25, 44] as const;

function drawFireTree(pen: Pen, u: number, r: () => number) {
  drawTree(pen, u, -5, 37 + 42 * r(), r, u % 2 === 0);
}

/** The logs, the three flames and their sparks. */
function drawFlames(pen: Pen, r: () => number) {
  for (let i = 0; i < 6; i++) {
    const t = -31 + 12 * i;
    pen.draw(`M${t} 1l12 -14 -2 -8m2 8 6 -6`, null, INK, 3.7);
    pen.draw(`M${t} 1l12 -14 -2 -8m2 8 6 -6`, null, GOLD, 1.2);
  }
  for (let j = -1; j <= 1; j++) {
    pen.place(14 * j, -5, j === 0 ? 1 : 0.64, j * 0.36, () => {
      pen.draw('M0 0Q-33 -2 -15 -35L-11 -21Q-1 -29 -6 -47Q32 -7 0 0Z', '#c44922', INK, 2.7);
      pen.draw('M0 -2Q-21 -6 -3 -31Q1 -18 8 -24Q18 -9 0 -2Z', '#ffa841', GOLD, 1.32);
      pen.draw('M0 -2Q-10 -6 0 -18Q9 -7 0 -2', IVORY);
    });
  }
  for (let j = 0; j < 11; j++) pen.star(r() * 53 - 27, -29 - r() * 27, 1 + r() * 3.2, GOLD);
}

function drawFire(pen: Pen, x: number, y: number, chapter: number) {
  const r = seed(789 + chapter * 37);
  pen.place(x, y, 1, 0, () => {
    for (const u of FIRE_TREES) drawFireTree(pen, u, r);
    drawFlames(pen, r);
  });
}

/** loom.js building(), a small town house. */
function drawHouse(pen: Pen, x: number, y: number, k: number, ground: string = D[4]) {
  pen.place(x, y, k, 0, () => {
    pen.draw('M-48 0V-40L-27 -55H20L47 -41V0Z', '#ebb96a', ground, 3.1);
    pen.draw('M-48 0V-40L-24 -56 -2 -39V0Z', IVORY, ground, 2.4);
    pen.draw('M-55 -38L-26 -60H22L55 -39H-2L-25 -54Z', '#bc5733', ground, 2.8);
    pen.loose(() => {
      for (let i = 0; i < 10; i++) pen.line(-19 + (i * 45) / 10, -57, 3 + (i * 46) / 10, -41, PAPER, 1.46);
      for (let i = 0; i < 8; i++) pen.line(1, -36 + i * 4.2, 45, -36 + i * 4.2, '#7f421d9e', 1.15);
    });
    pen.draw('M-34 1V-21a9 9 0 0 1 18 0V1Z', ground);
    for (const i of [9, 27]) {
      pen.rect(i, -28, 10, 14, ground);
      pen.line(i + 3, -25, i + 3, -17, GOLD, 2.1);
    }
    pen.draw('M-57 0Q-45 -5 0 -2L56 -3 62 4H-59Z', ground, PAPER, 1.75);
  });
}

function drawVillage(pen: Pen, x: number, y: number, chapter: number, ground: string = D[4]) {
  const r = seed(351 + chapter * 11);
  pen.place(x, y, 1, 0, () => {
    // loom.js: seven houses, each with a small cypress at its left shoulder; the back row first.
    for (const [u, v] of VILLAGE) {
      drawTree(pen, u - 14, v, 25 + 18 * r(), r, true, ground);
      drawHouse(pen, u, v, 0.3 + 0.13 * r(), ground);
    }
  });
}

function drawSongbird(pen: Pen, x: number, y: number, k: number, angle: number, mirror: boolean, twig = false, flight = false) {
  const kx = mirror ? -k : k;
  // S11 (plate fit-flight): in flight the wings keep their full size; only the body is drawn slim.
  if (flight) pen.place(x, y, kx, angle, () => drawFarWing(pen), k);
  pen.place(x, y, kx, angle, () => {
    // loom.js: the toes close over a twig, the long primaries follow the wing.
    if (twig) drawTwig(pen);
    // Otherwise the feet close on the real branch beneath them (no twig of its own); in flight they tuck away.
    if (!flight) for (const u of [-16, -5]) pen.draw(`M${u} 9l4 15 -8 4m8 -4 3 4`, null, INK, 2.1);
    pen.draw('M12 -6L60 10 51 12 58 20 5 9Z', INK, PAPER, 1.6);
    pen.line(15, 1, 50, 13, '#63bbc4', 2);
    pen.line(20, -1, 54, 10, GOLD, 1.4);
    pen.draw('M-31 -9Q-35 -32 -14 -31C-4 -30 -5 -19 10 -15L35 6Q-19 40 -31 -9Z', '#df612e', INK, 2.8);
    pen.draw('M-29 -4Q-19 14 13 7L18 13Q-19 33 -29 -4Z', IVORY, INK, 1.25);
    pen.draw('M-31 -13Q-31 -32 -13 -30L-3 -20 -10 -14Q-20 -23 -31 -13Z', '#0a4758', GOLD, 1.65);
    pen.draw('M-31 -18L-45 -12 -30 -11Z', GOLD, INK, 1.4);
    pen.dot(-23, -18, 3.6, INK, IVORY, 1.15);
    pen.dot(-24, -19, 1, IVORY);
    if (!flight) {
      pen.draw('M-11 -9Q0 -23 35 6Q9 19 -11 -9Z', '#09647b', INK, 2);
      for (let i = 0; i < 6; i++) pen.draw(`M-6 ${-11 + i * 2}q9 ${-3 + i} ${36 - i * 2} 16`, null, i % 2 ? GOLD : '#a8e4cd', 1.3);
      for (let j = 0; j < 5; j++) pen.dot(-11 + j * 4, -9 + j * 2, 1.35, IVORY);
    }
    for (let j = 0; j < 3; j++) pen.draw(`M-24 ${-8 + 3 * j}l2 3 2 -3`, null, GOLD, 1.4);
  }, flight ? k * FLIGHT_SLIM : k);
  if (flight) pen.place(x, y, kx, angle, () => drawNearWing(pen), k);
}
const FLIGHT_SLIM = 0.62;

/** The flying songbird's wings (local, the bird facing left): swept up and back over its tail. */
function drawFarWing(pen: Pen) {
  // Angled up over the head, behind the body (plate fit-flight).
  pen.draw('M8 -6Q-2 -30 -32 -36Q-22 -18 -4 -2Z', '#0a4758', INK, 2);
  for (let i = 0; i < 3; i++) pen.draw(`M${4 - i * 2} ${-6 - i * 2}Q${-6 - i * 3} ${-24 - i * 2} ${-26 + i * 3} ${-33 + i * 3}`, null, i % 2 ? GOLD : '#a8e4cd', 1.2);
}
function drawNearWing(pen: Pen) {
  // Raised high and spread back over the tail, in front of the body (plate fit-flight).
  pen.draw('M12 -2Q30 -42 74 -30Q58 -10 24 4Z', '#187660', INK, 2.2);
  for (let i = 0; i < 5; i++) pen.draw(`M${16 + i * 2} ${-2 + i}Q${34 + i * 3} ${-34 + i * 5} ${68 - i * 5} ${-28 + i * 4}`, null, i % 2 ? GOLD : '#a8e4cd', 1.2);
  for (let j = 0; j < 3; j++) pen.dot(30 + j * 10, -18 - j * 3, 1.3, IVORY);
}

/** loom.js songbird's twig and its two leaves (local to the bird). */
function drawTwig(pen: Pen) {
  pen.draw('M-47 31Q-8 18 37 31L80 19', null, INK, 6);
  pen.draw('M-47 31Q-8 18 37 31L80 19', null, GOLD, 2.1);
  drawLeaf(pen, 37, 31, 0.27, 29, 18, '#187660', PAPER);
  drawLeaf(pen, -27, 26, 3.68, 29, 15, '#125143', PAPER);
}

/** loom.js olive sprig, with its stem foot at local (-39, 35). */
function drawSprig(pen: Pen, x: number, y: number, mirror: boolean) {
  pen.place(x, y, mirror ? -1 : 1, 0, () => {
    pen.draw('M-39 35Q22 16 60 -59', null, SHADOW, 6);
    pen.draw('M-39 35Q22 16 60 -59', null, PAPER, 2.2);
    for (let j = 0; j < 5; j++) {
      const lx = -19 + 16 * j;
      const ly = 27 - j * 14;
      drawLeaf(pen, lx, ly, -1.93, 35, 20, '#0c5750', IVORY);
      drawLeaf(pen, lx, ly, 0.18, 39, 22, '#258273', IVORY);
      pen.dot(lx + 4, ly + 3, 6, SHADOW, GOLD, 1.4);
    }
  }, 1);
}

// ---------------------------------------------------------------------------
// Thumbnail crop: the committed scene, culled to what can show in the crop


// ---------------------------------------------------------------------------
// S11 — the valley (Ecclesiastes 1–8): each verse's authored pose (loom.js
// detail(), as on its plate eNN-vV) tried on the valley's own supports. A
// verse with no authored pose yet (VALLEY_POSES) has no tries, so it is
// never offered; nothing falls back to another verse or a border icon.

/** Atmosphere passes (Placement rules: sky, air or water), painted as such. */
const ATMOSPHERE: ReadonlySet<string> = new Set(['waves', 'mist', 'gleam', 'light', 'stars', 'wind', 'autumn', 'current']);

const VALLEY_FEATURES: Readonly<Partial<Record<DetailSymbol, readonly string[]>>> = {
  gleam: ['glints', 'stars'],
  light: ['glints', 'stars'],
  current: ['crests', 'foam'],
  grapes: ['cluster', 'leaves', 'vine'],
  flowers: ['blooms', 'stems'],
  autumn: ['leaves'],
  stones: ['stones', 'bands'],
  wind: ['leaves'],
  cord: ['three-strands'],
  stars: ['stars', 'glow'],
  wheat: ['wheat-heads', 'stalks'],
  mist: ['veil'],
  shadow: ['cypresses', 'shadows'],
  fire: ['flames', 'logs', 'pot'],
  village: ['roofs', 'doors'],
  rays: ['rays', 'stars'],
  fish: ['bodies', 'fins', 'eyes'],
  birds: ['wings'],
  waves: ['crests', 'foam'],
  rain: ['streaks'],
  songbird: ['head', 'feet', 'tail'],
  almond: ['petals', 'centres'],
  silver: ['strands', 'beads', 'clasps'],
  pen: ['quill', 'barbs', 'inkwell'],
  flask: ['woven-body', 'handles', 'rim'],
  boat: ['hull', 'mast', 'sails'],
};

/** How each valley verse is pictured, for its spoken label (after the detail's own name). */
const VALLEY_DESC: Readonly<Record<string, string>> = {
  'e01-v5': 'glinting on the river',
  'e01-v7': 'running down the river',
  'e02-v4': 'growing on the east bank',
  'e02-v5': 'planted across the foot of the valley',
  'e03-v1': 'drifting across the valley',
  'e03-v5': 'gathered in the river',
  'e04-v6': 'blown over the west hills',
  'e04-v12': 'plaited across the river',
  'e05-v2': 'reflected in the river',
  'e05-v9': 'standing in the east field',
  'e06-v9': 'drifting over the west hills',
  'e06-v12': 'cast by cypresses by the river',
  'e07-v6': 'burning under a pot in the east grove',
  'e07-v19': 'on the hilltop by the river',
  'e08-v1': 'shining on the river',
  'e08-v16': 'over the far hills',
  'e09-v7': 'on the vine in the west field',
  'e09-v11': 'rising round the moon',
  'e09-v12': 'swimming in the river',
  'e10-v9': 'quarried by the river',
  'e10-v20': 'flying across the night sky',
  'e11-v1': 'rippling down the river',
  'e11-v3': 'falling from the clouds over the valley',
  'e11-v6': 'sown in the west field',
  'e11-v7': 'shining round the moon',
  'e12-v2': 'over the far hills',
  'e12-v4': 'singing on an almond bough',
  'e12-v5': 'opening on the almond boughs',
  'e12-v6': 'hung across the sky',
};

/**
 * Protected shapes a plate's own pose already overlaps (the study draws the
 * detail over them): exempt for that verse's site alone, as S10 did for the
 * city's sun and the songbird's cypress. Every other protected shape holds.
 */
const SKY_BODY = ['moon', ...[0, 1, 2, 3, 4, 5, 6].map((i) => `dial/phase${i}`)];
const VALLEY_EXEMPT: Readonly<Record<string, ReadonlySet<string>>> = {
  // e08-v16: the stars shine into the moon's halo, clear of its disc.
  'e08-v16': new Set(['moon']),
  // The rays are the moon's own (a named change to the sky body), clipped by the cloth at the top.
  'e09-v11': new Set([...SKY_BODY, 'border/top']),
  'e11-v7': new Set([...SKY_BODY, 'border/top']),
  // Rain falls across the dial (it never crosses the moon: emitRain leaves its disc clear).
  'e11-v3': new Set(SKY_BODY),
  // Stars among the dial's phases and in the moon's halo (plate e12-v2).
  'e12-v2': new Set(SKY_BODY),
  // The silver cord hangs from the dial's top phase and passes under its neighbours (plate e12-v6).
  'e12-v6': new Set(SKY_BODY),
};
/**
 * Verses whose plate lays the detail over the valley's cypresses (the study
 * draws every detail after the scene): the trees (tree/*) don't rule them
 * out. The moon, the dial, the border and the counting diamonds still do.
 */
const OVER_TREES: ReadonlySet<string> = new Set(['e05-v9', 'e06-v9', 'e07-v6', 'e07-v19', 'e08-v16', 'e09-v7', 'e10-v9', 'e10-v20', 'e11-v3', 'e11-v6', 'e12-v2']);
const NONE: ReadonlySet<string> = new Set();

/** Each measured piece's outline points, for its visible share (keyed by the piece's box). */
const outlines = new WeakMap<Box, readonly Pt[]>();
function outlineOf(items: readonly Node[]): Pt[] {
  const out: Pt[] = [];
  const walk = (n: Node) => {
    if (n.kind === 'group') n.items.forEach(walk);
    else for (const p of sampleSubpaths(n.d, 4)) for (const q of p) out.push(q as Pt);
  };
  items.forEach(walk);
  return out;
}
function cut(b: Box, items: readonly Node[]): Box {
  const box = boxFrom(b.x0, b.y0, b.x1, min(b.y1, Y1));
  outlines.set(box, outlineOf(items).filter(([, v]) => v <= Y1));
  return box;
}
function measured(draw: (pen: Pen) => void): Box | null {
  const pen = new Pen('measure', 1.25);
  draw(pen);
  const b = nodeBounds(pen.root.items);
  return b ? cut(b, pen.root.items) : null;
}
const partCache = new Map<string, readonly Box[]>();
/** Each separately drawn piece of a valley motif, in logical units (cut at the hem line Y1). */
function valleyParts(spec: DetailSpec): readonly Box[] {
  const hit = partCache.get(spec.key);
  if (hit) return hit;
  const pose = VALLEY_POSES[spec.key];
  const { x, y, k } = pose;
  const c = spec.chapter;
  const each = <T,>(xs: readonly T[], draw: (pen: Pen, item: T, i: number) => void) =>
    xs.map((item, i) => measured((pen) => draw(pen, item, i))).filter((b): b is Box => !!b);
  let out: Box[];
  switch (spec.symbol) {
    case 'gleam':
    case 'light':
      out = each(glints(x, y, c), (pen, g) => {
        pen.line(g.x, g.y, g.x + g.len, g.y, GOLD, g.w);
        if (g.star) pen.star(g.x, g.y, g.star, IVORY);
      });
      break;
    case 'autumn':
      out = each(autumnLeaves(c), (pen, f) => drawValleyLeaf(pen, f.x, f.y, f.a, f.l, f.w, f.fill, IVORY));
      break;
    case 'wind':
      out = each(windLeaves(x, y, c), (pen, f) => drawValleyLeaf(pen, f.x, f.y, f.a, f.l, f.w, GOLD, IVORY));
      break;
    case 'stones':
      out = each(riverStones(x, y, c), (pen, st) => pen.place(st.x, st.y, st.k, st.a, () => pen.draw('M-18 0Q-18 -10 3 -9Q17 -9 18 4Q8 8 -14 6Z', GOLD, IVORY, 1.7)));
      break;
    case 'stars':
      out = each(starField(x, y, c), (pen, st, i) => {
        pen.star(st.x, st.y, st.k, IVORY);
        if (i % 3 === 0) pen.star(st.x, st.y, st.k * 0.75, GOLD, 1.43);
      });
      break;
    case 'flowers':
      out = each(gardenBlooms(c), (pen, b) => drawMeadow(pen, [b]));
      break;
    case 'shadow': {
      // Each cypress with its own shadow, drawn from the one stream in order (a tree's height follows the last).
      const pens: Box[] = [];
      const pen = new Pen('measure', 1.25);
      let from = 0;
      drawShadows(pen, x, y, c, (p, u, v, h, r, lit) => {
        drawTree(p, u, v, h, r, lit, VALLEY_D[4]);
        const items = p.root.items.slice(from);
        const b = nodeBounds(items);
        from = p.root.items.length;
        if (b) pens.push(cut(b, items));
      });
      out = pens;
      break;
    }
    case 'village':
      out = villageParts(c).map((b) => placeBox(b, x, y, 1, 0));
      break;
    case 'rays':
      out = each(rays(c), (pen, ray, j) => {
        const { x: bx, y: by, from } = RAY_BODY;
        pen.line(bx + from * cos(ray.a), by + from * sin(ray.a), bx + ray.l * cos(ray.a), by + ray.l * sin(ray.a), PAPER, 1.6);
        if (j % 4 === 0) pen.star(bx + ray.l * cos(ray.a), by + ray.l * sin(ray.a), 6, IVORY);
      });
      break;
    case 'birds':
      out = each(flock(c), (pen, b) => pen.place(b.x, b.y, b.k, b.a, () => pen.draw('M-14 -8Q-4 -8 0 0Q3 -8 16 -8Q4 -4 0 5Q-3 -5 -14 -8', IVORY, SHADOW, 1.4)));
      break;
    case 'waves':
      out = rippleCrests().map((cr) => {
        let [y0, y1] = [Infinity, -Infinity];
        for (let u = cr.x0; u <= cr.x1; u += 1) [y0, y1] = [min(y0, cr.y(u) - 6), max(y1, cr.y(u) + 4)];
        return boxFrom(cr.x0 - 1, y0, cr.x1 + 1, y1);
      });
      break;
    case 'rain':
      // Rain falls across the whole woven sky (emitRain); what it holds is its viewfinder's patch of sky.
      out = [boxFrom(spec.swatch[0] - spec.swatch[2] / 2, 70, spec.swatch[0] + spec.swatch[2] / 2, 184)];
      break;
    case 'almond':
      out = (['west', 'east'] as const).flatMap((side) =>
        openedBuds(side).map((b) => {
          const [u, v] = budAt(side, b, W);
          const rr = 16 * b.k;
          return boxFrom(u - rr, v - rr, u + rr, v + rr);
        }),
      );
      break;
    case 'wheat': {
      // Stalk by stalk, from the one stream in order, as emitWheat draws them.
      const r = seed(789 + c * 37);
      out = [];
      for (let i = 0; i < 8; i++) {
        const [kk, tilt] = [0.62 + 0.26 * r(), 0.51 * r() - 0.23];
        const b = measured((pen) => drawWheatStalk(pen, x - 84 + 24 * i, y, kk, tilt, r));
        if (b) out.push(b);
      }
      break;
    }
    default: {
      const b = measured((pen) => emitValley(pen, spec, null, null));
      out = b ? [b] : [];
    }
  }
  const frozen = Object.freeze(out.map((b) => Object.freeze(b)));
  partCache.set(spec.key, frozen);
  return frozen;
}

/**
 * How far below the river's far edge a house may stand at the waterside, as
 * S10's QUAY: on plate e07-v19 the city's front row sits on the river's top
 * loop, about 19 units below its far edge.
 */
const VALLEY_QUAY = 20;
/** The unreserved foot of each wheat stalk, and the vine's reserved top (local, above its foot): see valleyTries. */
const WHEAT_FEET = 12;
const VINE_TOP = 28;
/** The unreserved end of the 3:5 stone row, each side (see valleyTries). */
const STONES_END = 10;
/** Scattered textures: each glint, star or leaf is clipped by the cloth like the study's. */
const TEXTURES: ReadonlySet<string> = new Set(['gleam', 'light', 'stars', 'autumn', 'wind', 'rays', 'birds', 'almond', 'waves']);
/** 11:1: the share of each crest that must run on visible woven river (the tips may be cut at the banks). */
const RIPPLE_RUN = 0.6;
/** Placement rules: a discrete subject at least 85% visible. */
const MIN_VISIBLE = 0.85;
const DEBUG_SHARE = false;

/** The share of a piece on the woven cloth: of its outline when measured, else of its box column by column. */
function wovenShare(c: Columns, box: Box): number {
  const pts = outlines.get(box);
  if (pts && pts.length) return pts.filter(([u, v]) => inCols(c, u, v)).length / pts.length;
  const h = box.y1 - box.y0;
  if (h <= 0 || box.x1 <= box.x0) return 0;
  let seen = 0;
  let n = 0;
  for (let x = box.x0; x <= box.x1; x += COL) {
    n++;
    for (const [a, b] of colAt(c, x) ?? []) seen += max(0, min(b, box.y1) - max(a, box.y0)) / h;
  }
  return n ? seen / n : 0;
}

function unionBox(bs: readonly Box[]): Box {
  return boxFrom(min(...bs.map((b) => b.x0)), min(...bs.map((b) => b.y0)), max(...bs.map((b) => b.x1)), max(...bs.map((b) => b.y1)));
}

/** A foot stands on dry ground: a field or hill whose surface is at or above it, and no visible river under it (but a quay). */
function dryGround(scene: Scene, geo: Geo, x: number, y: number, quay = 0): Support | null {
  const wet = inCols(geo.water, x, y - 0.5) && !(colAt(geo.water, x) ?? []).some(([a, b]) => a <= y && y <= b && y - a <= quay);
  if (wet) return null;
  let best: Support | null = null;
  let at = -Infinity;
  for (const s of scene.supports) {
    // A field, or the far hills' slope (a ridge), as the city's back row stands on (plate e07-v19).
    if (s.kind !== 'field' && s.kind !== 'ridge') continue;
    const top = curveY(curveOf(s.d), x);
    if (top <= y + 1 && top > at) [best, at] = [s, top];
  }
  return best;
}

/** The valley verse's authored pose tried on `scene`: contact, woven mask and protected shapes. `ahead` assumes the panel woven. */
function valleyTries(spec: DetailSpec, scene: Scene, ahead: boolean): Try[] {
  const pose = VALLEY_POSES[spec.key];
  if (!pose) return [];
  const geo = geoOf(scene);
  if (spec.symbol === 'fish') return fishTries(spec, scene, geo, ahead);
  if (spec.symbol === 'songbird') return songbirdTries(spec, scene, geo, ahead);
  const parts = valleyParts(spec);
  if (parts.length === 0) return [];
  const { x, y, k } = pose;
  const c = spec.chapter;
  const reasons: string[] = [];
  const wovenAt = (u: number, v: number) => ahead || inCols(geo.woven, u, v);
  const water = scene.supports.find((s) => s.kind === 'water') ?? null;
  const onWater = (u: number, v: number) => inCols(geo.water, u, v);
  let supportId = water?.id ?? 'none';
  let contact: Pt[] = [];

  switch (spec.symbol) {
    case 'gleam': {
      // Sun on water: a reflection requires water, so every glint lies on the river, end to end.
      for (const g of glints(x, y, c)) {
        if (!onWater(g.x, g.y) || !onWater(g.x + g.len, g.y)) reasons.push('dry-glint');
        contact.push([g.x, g.y]);
      }
      break;
    }
    case 'current':
    case 'stones': {
      if (spec.key === 'e10-v9') {
        // Carved stone: the quarried blocks rest on the field, never in the river.
        contact = riverStones(x, y, c).map((st) => [st.x, st.y + 6] as Pt);
        for (const [u, v] of contact) {
          // The pile stands at the river's edge (plate e10-v9).
          const g = dryGround(scene, geo, u, v, VALLEY_QUAY);
          if (!g) reasons.push(`no-ground:${round(u)}`);
          else supportId = g.id;
        }
        break;
      }
      // On the river: the crests ride its flow; the stones lie on its bed.
      const pts: Pt[] =
        spec.symbol === 'stones'
          ? riverStones(x, y, c).map((st) => [st.x, st.y] as Pt)
          : [-62, -30, 0, 30, 53].map((u) => [x + u * k, y + 5 * k] as Pt);
      for (const [u, v] of pts) if (!onWater(u, v)) reasons.push('dry-bed');
      if (spec.symbol === 'current' && !boxIn(geo.water, parts[0], 0)) reasons.push('crosses-bank');
      contact = pts;
      break;
    }
    case 'grapes':
    case 'wheat':
    case 'shadow':
    case 'fire':
    case 'village': {
      const feet: Pt[] =
        spec.symbol === 'grapes'
          ? [[x + VINE_FOOT[0] * k, y + VINE_FOOT[1] * k]]
          : spec.symbol === 'wheat'
            ? Array.from({ length: 8 }, (_, i) => [x - 84 + 24 * i, y] as Pt)
            : spec.symbol === 'shadow'
              ? shadowFeet(x, y)
              : spec.symbol === 'fire'
                ? [-31, -19, -7, 5, 17, 29, 35].map((u) => [x + u, y + 33] as Pt)
                : VILLAGE.map(([u, v]) => [x + u, y + v] as Pt);
      for (const [u, v] of feet) {
        // The city's front row stands at the waterside (plate e07-v19). The three cypresses of 6:12 stand
        // in the river's shallows, their shadows on the water (plate e06-v12): a field above them is enough.
        const g = dryGround(scene, geo, u, v, spec.symbol === 'village' ? VALLEY_QUAY : spec.symbol === 'shadow' ? Infinity : 0);
        if (!g) reasons.push(`no-ground:${round(u)}`);
        else {
          supportId = supportId === (water?.id ?? 'none') ? g.id : supportId;
          if (!wovenAt(u, v - 1)) reasons.push('unwoven-ground');
        }
      }
      contact = feet;
      break;
    }
    case 'flowers':
      // The study's garden across the foot of the valley (plate e02-v5): its roots stand in woven cloth.
      contact = gardenBlooms(c).map((b) => [b.x, b.y] as Pt);
      for (const [u, v] of contact) if (!wovenAt(u, v - 2)) reasons.push('unwoven-root');
      supportId = 'fields/4';
      break;
    case 'waves': {
      // 11:1: every crest runs on visible, woven river for most of its length (the rest is clipped at the banks).
      for (const cr of rippleCrests()) {
        const run = longestRun(cr.x0, cr.x1, 0, (u) => onWater(u, cr.y(u)) && wovenAt(u, cr.y(u)));
        if (run < RIPPLE_RUN * (cr.x1 - cr.x0)) reasons.push('short-run');
      }
      contact = rippleCrests().map((cr) => [(cr.x0 + cr.x1) / 2, cr.y((cr.x0 + cr.x1) / 2)] as Pt);
      break;
    }
    case 'rays': {
      // The rays leave the sky body and the cloth clips them (plate e09-v11): at least half of them leave it on cloth.
      supportId = 'sky/moon';
      contact = [[RAY_BODY.x, RAY_BODY.y]];
      const tips = rays(c).map(({ a }) => [RAY_BODY.x + RAY_BODY.from * cos(a), RAY_BODY.y + RAY_BODY.from * sin(a)] as Pt);
      if (!ahead && tips.filter(([u, v]) => inCols(geo.woven, u, v)).length < tips.length / 2) reasons.push('unwoven');
      break;
    }
    case 'rain':
      supportId = 'sky/open';
      contact = [[x, y]];
      break;
    case 'almond':
      // A state of the branch: every bud it opens is on woven cloth.
      supportId = 'bough/joints';
      for (const side of ['west', 'east'] as const) for (const b of openedBuds(side)) contact.push(budAt(side, b, W));
      for (const [u, v] of contact) if (!wovenAt(u, v)) reasons.push('unwoven-bud');
      break;
    case 'silver':
      supportId = 'dial/arc';
      contact = [
        [180, cordY(200)],
        [580, cordY(200)],
      ];
      break;
    case 'cord':
      supportId = 'ornament/cord';
      contact = [
        [CORD.x0, CORD.y],
        [CORD.x1, CORD.y],
      ];
      break;
    default:
      // Air: wind, autumn leaves, stars, mist. Only the woven cloth and protected shapes limit them.
      supportId = 'air/valley';
      contact = [[x, y]];
  }

  const exempt = VALLEY_EXEMPT[spec.key] ?? NONE;
  const texture = TEXTURES.has(spec.symbol);
  for (const part of parts) {
    // A texture's piece needs its own centre on cloth (the woven mask clips the rest, as loom.js does);
    // a discrete subject at least 85% of itself visible.
    const cx = (part.x0 + part.x1) / 2;
    const cy = (part.y0 + part.y1) / 2;
    if (!ahead && spec.symbol !== 'rays' && (texture ? !inCols(geo.woven, cx, cy) : wovenShare(geo.woven, part) < MIN_VISIBLE)) reasons.push('unwoven');
    const trees = OVER_TREES.has(spec.key);
    // The blossom is the boughs' own state: it changes them in place and nothing else.
    if (spec.symbol === 'almond') continue;
    for (const shape of geo.shapes) {
      if (exempt.has(shape.id) || (trees && shape.id.startsWith('tree/'))) continue;
      const hit = protectedHit(part, { ...geo, shapes: [shape] });
      if (hit) reasons.push(`protected:${hit}`);
    }
    if (!ahead && !texture && DEBUG_SHARE) reasons.push(`share:${wovenShare(geo.woven, part).toFixed(2)}`);
  }
  const whole = unionBox(parts);
  // What a pose reserves is kept apart from what it draws. On plate e-many the golden field (5:9) and the
  // vine (2:4) meet: the stalks' feet and the vine's upper leaf tips aren't reserved, so each ends in the
  // other's breathing room, clear of the other's ears, cluster and vine (as S10's mist and wave tips).
  const held =
    spec.symbol === 'wheat'
      ? parts.map((b) => boxFrom(b.x0, b.y0, b.x1, min(b.y1, y - WHEAT_FEET)))
      : spec.symbol === 'grapes'
        ? [boxFrom(whole.x0, max(whole.y0, y - VINE_TOP * k), whole.x1, whole.y1)]
        : spec.key === 'e03-v5'
          ? // The row's end stones lie low in the water and aren't reserved: on plate e-many the
            // 9:12 fish swim up to the 3:5 stones in the bend.
            [boxFrom(whole.x0 + STONES_END, whole.y0, whole.x1 - STONES_END, whole.y1)]
          : parts;
  const box = unionBox(held);
  const scattered = spec.symbol === 'autumn' || spec.symbol === 'wind' || spec.symbol === 'stars' || spec.symbol === 'wheat' || spec.symbol === 'almond';
  return [
    {
      poseId: 'study',
      supportId,
      sample: 0,
      x,
      y,
      scale: k,
      angle: 0,
      mirror: false,
      q: 0,
      box,
      ...(scattered ? { parts: held } : {}),
      ...(box !== whole ? { shown: whole } : {}),
      contact: line(contact.length > 1 ? contact : [...contact, ...contact]),
      clipRule: 'woven',
      desc: VALLEY_DESC[spec.key] ?? 'in the valley',
      reasons: [...new Set(reasons)],
    },
  ];
}

/** 9:12: the two fish, in the bend or downstream (exec.md fixture), both equally good: Room for later chapters decides. */
function fishTries(spec: DetailSpec, scene: Scene, geo: Geo, ahead: boolean): Try[] {
  const water = scene.supports.find((s) => s.kind === 'water');
  if (!water) return [];
  return (['bend', 'downstream'] as const).map((poseId) => {
    const reasons: string[] = [];
    const parts: Box[] = [];
    for (const [u, v, k, a] of FISH_POSES[poseId]) {
      const pen = new Pen('measure', 1.25);
      drawFish(pen, u, v, k, a);
      const b = nodeBounds(pen.root.items)!;
      const pts = outlineOf(pen.root.items);
      // Fish stay underwater: every point of each fish on visible water, and on the cloth.
      if (pts.some(([px, py]) => !inCols(geo.water, px, py))) reasons.push('out-of-water');
      if (!ahead && pts.some(([px, py]) => !inCols(geo.woven, px, py))) reasons.push('unwoven');
      const hit = protectedHit(b, geo);
      if (hit) reasons.push(`protected:${hit}`);
      parts.push(boxFrom(b.x0, b.y0, b.x1, b.y1));
    }
    const box = unionBox(parts);
    const [[x, y]] = FISH_POSES[poseId];
    return {
      poseId,
      supportId: water.id,
      sample: 0,
      x,
      y,
      scale: FISH_POSES[poseId][0][2],
      angle: FISH_POSES[poseId][0][3],
      mirror: false,
      q: 0,
      box,
      parts,
      contact: line(FISH_POSES[poseId].map(([u, v]) => [u, v] as Pt)),
      clipRule: 'woven',
      desc: poseId === 'bend' ? 'swimming in the bend of the river' : 'swimming downstream',
      reasons: [...new Set(reasons)],
    };
  });
}

/** 12:4 in flight (plate fit-flight): in the gap of sky between the dial's phases, the crescent's halo and the treetops, facing the moon. */
const FLIGHT: Readonly<{ x: number; y: number; k: number; a: number }> = { x: 272, y: 148, k: 0.58, a: 0 };
/** loom.js songbird(604, 139): the study's perch, on the east bough's upper branch (plate e12-v4). */
const SONGBIRD_STUDY: Pt = [604, 139];
/** The study draws its own twig under the bird; here the bird takes a real limb, so the limb is walked finely
 * (every 5% from 20% to 80%) and the perch nearest the study (within SONGBIRD_NEAR) ranks first. */
const VALLEY_PERCHES = Array.from({ length: 13 }, (_, i) => 0.2 + i * 0.05);
const SONGBIRD_NEAR = 20;
/** The perched bird's size on plates e12-v4 and fit-perch (loom.js draws it at 1 on its own twig; measured 0.83 of that). */
const PERCH_K = 0.83;
/** 12:4: a two-foot perch on a real bough limb, else the approved flight pose, else nothing. */
function songbirdTries(spec: DetailSpec, scene: Scene, geo: Geo, ahead: boolean): Try[] {
  const out: Try[] = [];
  const local = localBox('songbird', (pen) => drawSongbird(pen, 0, 0, 1, 0, false));
  const check = (box: Box, reasons: string[]) => {
    if (!ahead && wovenShare(geo.woven, box) < 1 - 1e-9) reasons.push('unwoven');
    const hit = protectedHit(box, geo);
    if (hit) reasons.push(`protected:${hit}`);
  };
  for (const limb of scene.supports) {
    if (limb.kind !== 'branch' || !limb.points || limb.points.length < 6) continue;
    const w = limb.width ?? 0;
    VALLEY_PERCHES.forEach((t, sample) => {
      const { pt, angle: dir } = limbAt(limb.points!, t);
      const angle = level(dir);
      if (abs(angle) > 0.5) return;
      const top: Pt = [pt[0] + sin(angle) * (w / 2), pt[1] - cos(angle) * (w / 2)];
      // Face the open valley: toward the middle.
      const mirror = top[0] < W / 2;
      const o0 = placePt(BIRD_FEET[0], BIRD_FEET[1], 0, 0, PERCH_K, angle, mirror);
      const x = top[0] - o0[0];
      const y = top[1] - o0[1];
      const box = placeBox(local, x, y, PERCH_K, angle, mirror);
      const reasons: string[] = [];
      // Both feet on the branch's upper edge.
      for (const toe of BIRD_TOES) {
        const [tx, ty] = placePt(toe, BIRD_FEET[1], x, y, PERCH_K, angle, mirror);
        if (edgeDistance(limb.points!, w, tx, ty) > 1) reasons.push('loose-toes');
      }
      if (!ahead && !branchWoven(geo, limb.points!, 0, 1)) reasons.push('severed');
      check(box, reasons);
      out.push({
        poseId: 'perched',
        supportId: limb.id,
        sample,
        x,
        y,
        scale: PERCH_K,
        angle,
        mirror,
        // The study's own perch first, then any level one, then the rest.
        q: hypot(x - SONGBIRD_STUDY[0], y - SONGBIRD_STUDY[1]) <= SONGBIRD_NEAR ? 0 : abs(angle) <= 0.3 ? 1 : 2,
        box,
        contact: line(BIRD_TOES.map((toe) => placePt(toe, BIRD_FEET[1], x, y, PERCH_K, angle, mirror))),
        clipRule: 'woven',
        desc: 'perched on an almond bough',
        reasons: [...new Set(reasons)],
      });
    });
  }
  // The approved flying pose: the whole wingspan in clear sky.
  const sky = scene.supports.find((s) => s.kind === 'sky');
  const flyBox = placeBox(localBox('songbird:flight', (pen) => drawSongbird(pen, 0, 0, 1, 0, false, false, true)), FLIGHT.x, FLIGHT.y, FLIGHT.k, FLIGHT.a, true);
  const reasons: string[] = [];
  if (!sky || !boxIn(skyColumns(sky), flyBox, 0)) reasons.push('no-sky');
  if (!ahead && wovenShare(geo.woven, flyBox) < 1 - 1e-9) reasons.push('unwoven');
  // The wings pass close by the dial's phases (plate fit-flight): the drawn outline, not its box, must stay clear.
  const flown = new Pen('measure', 1.25);
  drawSongbird(flown, FLIGHT.x, FLIGHT.y, FLIGHT.k, FLIGHT.a, true, false, true);
  const outline = outlineOf(flown.root.items);
  for (const shape of geo.shapes) {
    const hit = shape.circle
      ? outline.some(([u, v]) => hypot(u - shape.circle!.x, v - shape.circle!.y) < shape.circle!.r)
      : protectedHit(flyBox, { ...geo, shapes: [shape] }) !== null;
    if (hit) reasons.push(`protected:${shape.id}`);
  }
  out.push({
    poseId: 'flight',
    supportId: sky?.id ?? 'none',
    sample: 0,
    x: FLIGHT.x,
    y: FLIGHT.y,
    scale: FLIGHT.k,
    angle: FLIGHT.a,
    mirror: true,
    q: 5,
    box: flyBox,
    contact: line([
      [flyBox.x0, flyBox.y1],
      [flyBox.x1, flyBox.y1],
    ]),
    clipRule: 'woven',
    desc: 'flying across the night sky',
    reasons,
  });
  return out;
}
const skies = new WeakMap<Support, Columns>();
function skyColumns(sky: Support): Columns {
  let c = skies.get(sky);
  if (!c) skies.set(sky, (c = columnsOf(sampleSubpaths(sky.d, 8) as Pt[][])));
  return c;
}

/** The valley verse's strokes at its authored pose (loom.js landscapeDetail, then accessory). */
function emitValley(pen: Pen, spec: DetailSpec, data: PoseCandidateData | null, scene: Scene | null) {
  const pose = VALLEY_POSES[spec.key];
  if (!pose) return;
  const { x, y, k } = pose;
  const c = spec.chapter;
  switch (spec.symbol) {
    case 'gleam':
    case 'light':
      drawGlints(pen, x, y, c);
      return;
    case 'current':
      drawCurrent(pen, x, y, k);
      return;
    case 'grapes':
      drawGrapevine(pen, x, y, k);
      return;
    case 'flowers':
      drawMeadow(pen, gardenBlooms(c));
      return;
    case 'autumn':
      drawAutumn(pen, c);
      return;
    case 'stones':
      drawStones(pen, x, y, c);
      return;
    case 'wind':
      drawWind(pen, x, y, c);
      return;
    case 'cord':
      drawCord(pen);
      return;
    case 'stars':
      drawStars(pen, x, y, c);
      return;
    case 'wheat':
      emitWheat(pen, x, y, 1, 0, c);
      return;
    case 'mist':
      drawMist(pen, x, y);
      return;
    case 'shadow':
      drawShadows(pen, x, y, c, (p, u, v, h, r, lit) => drawTree(p, u, v, h, r, lit, VALLEY_D[4]));
      return;
    case 'fire':
      drawThornFire(pen, x, y, c);
      return;
    case 'village':
      drawVillage(pen, x, y, c, VALLEY_D[4]);
      return;
    case 'rays':
      drawRays(pen, c);
      return;
    case 'fish':
      for (const [u, v, kk, a] of FISH_POSES[(data?.poseId as 'bend' | 'downstream') ?? 'bend']) drawFish(pen, u, v, kk, a);
      return;
    case 'birds':
      drawBirds(pen, c);
      return;
    case 'waves':
      // The crests bend with the river and stop at its banks (plate fit-ripples).
      drawRipples(pen, scene?.supports.find((s) => s.kind === 'water')?.d ?? null);
      return;
    case 'rain':
      emitRain(pen, c, RAY_BODY.x, 136, 62);
      return;
    case 'songbird':
      if (data) drawSongbird(pen, data.x, data.y, data.scale, data.angle, data.mirror ?? false, false, data.poseId === 'flight');
      return;
    case 'almond':
      drawBlossom(pen, 'west', W);
      drawBlossom(pen, 'east', W);
      return;
    case 'silver':
      drawSilverCord(pen);
      return;
  }
}

/**
 * S09 thumbnails: the same scene, keeping only the commands that can reach
 * the crop. Every kept draw is the original draw (same id, paint, width,
 * dash), its path the original's contours that touch the crop, in order; a
 * group whose clip lies wholly outside is dropped. Nothing is redrawn or
 * restyled, so inside the crop the result paints exactly what the full cloth
 * paints there (a contour outside a region can't change fill or stroke
 * inside it; Skia restarts dashes per contour). Anything unparsed is kept
 * whole.
 */
export function cropScene(scene: Scene, crop: readonly [number, number, number, number]): Scene {
  const [cx, cy, cw, ch] = crop;
  const root = cull(scene.root, [{ x0: cx, y0: cy, x1: cx + cw, y1: cy + ch }]);
  return { ...scene, root: root && root.kind === 'group' ? root : { ...scene.root, items: [] } };
}

/** Default scene extent constants re-exported for callers cropping thumbnails. */
export { W as DETAIL_SCENE_W, H as DETAIL_SCENE_H };

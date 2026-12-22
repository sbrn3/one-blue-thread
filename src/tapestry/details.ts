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

import {
  choose,
  type Box,
  type Candidate,
  type FutureSubject,
  type Reservation,
} from './placement';
import {
  H,
  Pen,
  SCENE_VERSION,
  W,
  Y0,
  Y1,
  pointsOf,
  q16,
  seed,
  type Group,
  type Node,
  type Scene,
  type Support,
} from './scene';

const { sin, cos, hypot, max, min, PI } = Math;

export type DetailSymbol = 'moths' | 'wheat' | 'door' | 'flask' | 'rain';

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
  const w = q16(min(W, max(32, width)));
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
    for (const side of [-1, 1]) {
      pen.place(0, 0, 1, 0, () => {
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
      }, side);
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
      pen.place(0, 0, 1, 0, () => {
        pen.draw('M7 -60C36 -77 33 -40 17 -33', null, INK, 8);
        pen.draw('M7 -60C36 -77 33 -40 17 -33', null, PAPER, 4);
        pen.draw('M7 -60C36 -77 33 -40 17 -33', null, '#c4672e', 1.5);
      }, side);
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

function emitRain(pen: Pen, bounds: Box, chapter: number, sunX: number, sunY: number, sunR: number) {
  const r = seed(789 + chapter * 37);
  pen.loose(() => {
    for (let i = 0; i < 112; i++) {
      const x = r() * W;
      const y = 47 + r() * 150;
      if (hypot(x - sunX, y - sunY) < sunR) continue;
      if (x < bounds.x0 || x > bounds.x1 || y < bounds.y0 || y > bounds.y1 - 8) continue;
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
}

const MOTH_POSES = [
  { poseId: 'primary', x: 321, y: 128, scale: 1, angle: 0, q: 0, desc: 'in open sky above the hills' },
  { poseId: 'sky-high', x: 321, y: 92, scale: 0.85, angle: 0, q: 1, desc: 'in the upper sky pocket' },
] as const;
const mothBox = (p: (typeof MOTH_POSES)[number]) =>
  boxFrom(p.x - 56 * p.scale, p.y - 44 * p.scale, p.x + 68 * p.scale, p.y + 38 * p.scale);
const WHEAT_FOOT = 420;
const wheatBox = (sx: number) => boxFrom(sx - 96, 304, sx + 96, WHEAT_FOOT);
const DOOR_BOX = boxFrom(292, 232, 412, 332);
const FLASK_AT = { x: 541, y: 367 } as const;
const FLASK_BOX = boxFrom(FLASK_AT.x - 48, FLASK_AT.y - 72, FLASK_AT.x + 52, FLASK_AT.y + 8);
const RAIN_POSES = [
  { poseId: 'full-sky', box: boxFrom(20, 46, 130, 196), q: 0, desc: 'falling across the woven sky' },
  { poseId: 'upper-sky', box: boxFrom(20, 46, 128, 118), q: 1, desc: 'falling across the upper woven sky' },
] as const;

/**
 * Every authored pose box of one catalogue entry, independent of any scene:
 * this panel's finite verse-detail sites (Room for later chapters). Repairs
 * use them to leave the verse details room (placement.ts futureCost).
 */
export function detailSites(spec: DetailSpec): readonly Box[] {
  switch (spec.symbol) {
    case 'moths':
      return MOTH_POSES.map(mothBox);
    case 'wheat':
      return [wheatBox(spec.swatch[0])];
    case 'door':
      return [DOOR_BOX];
    case 'flask':
      return [FLASK_BOX];
    case 'rain':
      return RAIN_POSES.map((p) => p.box);
  }
}

function candidatesFor(
  spec: DetailSpec,
  scene: Scene,
  wovenPolys: readonly [number, number][][],
): Candidate<PoseCandidateData>[] {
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

function emitNodes(spec: DetailSpec, data: PoseCandidateData, bounds: Box): Node[] {
  const pen = new Pen(`detail/${spec.key}`, 1.25);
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
      emitRain(pen, bounds, spec.chapter, 174, 136, 62);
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
  // Each repair's strip as the columns it holds (its exact shape, not one box over its whole run).
  const repairRes: Reservation[] = (scene.repairs ?? []).map((r) => ({ id: `repair:${r.id}`, boxes: r.boxes ?? [r.bounds] }));
  const allReserved = [...repairRes, ...reservations];

  const cands = candidatesFor(spec, scene, wovenPolys);
  const picked = choose(cands, allReserved, future);
  if (!picked) return null;

  const data = picked.data;
  const bounds = picked.box;
  const nodes = emitNodes(spec, data, bounds);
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

/**
 * Return a copy of `scene` with committed `details` inserted under seams,
 * border, counting diamonds, and the final grain pass. Clipped to the woven
 * mask and excluding linen repairs so protected strips remain untouched.
 */
export function applyDetailsToScene(scene: Scene, details: readonly ResolvedDetail[]): Scene {
  if (details.length === 0) return scene;
  const wovenD = scene.bands.map((b) => b.d).join('');
  if (!wovenD) return scene;
  const exclude = (scene.repairs ?? []).map((r) => r.d).filter(Boolean).join('') || undefined;
  const group: Group = {
    kind: 'group',
    id: 'details',
    clip: wovenD,
    ...(exclude ? { exclude } : {}),
    items: details.map((d) => ({
      kind: 'group' as const,
      id: `detail/${d.key}`,
      items: [...d.nodes],
    })),
  };

  const items = [...scene.root.items];
  const insertAt = items.findIndex(
    (n) => n.kind === 'group' && (n.id === 'seams' || n.id === 'fringe' || n.id === 'border' || n.id === 'count' || n.id === 'grain'),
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
// Thumbnail crop: the committed scene, culled to what can show in the crop

const PATH_SEGMENT = /[MLHVQCAZmlhvqcazSsTt][^MLHVQCAZmlhvqcazSsTt]*/g;
const PATH_NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
const ARGS: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, A: 7, Z: 0, l: 2, h: 1, v: 1 };

/**
 * A path split at each absolute moveto into its contours, each with a
 * conservative box (end and control points; an arc grows by its reach). The
 * pieces join back to exactly `d`. Null for anything not parsed with
 * certainty (relative moveto or curves, smooth curves): callers then keep
 * the whole path.
 */
export function pathContours(d: string): { text: string; box: Box }[] | null {
  const segs = d.match(PATH_SEGMENT);
  if (!segs || segs.join('') !== d || segs[0][0] !== 'M') return null;
  const out: { text: string; box: Box }[] = [];
  let cur: { text: string; x0: number; y0: number; x1: number; y1: number } | null = null;
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  const grow = (px: number, py: number, r = 0) => {
    cur!.x0 = min(cur!.x0, px - r);
    cur!.y0 = min(cur!.y0, py - r);
    cur!.x1 = max(cur!.x1, px + r);
    cur!.y1 = max(cur!.y1, py + r);
  };
  const close = () => {
    if (cur) out.push({ text: cur.text, box: { x0: cur.x0, y0: cur.y0, x1: cur.x1, y1: cur.y1 } });
  };
  for (const seg of segs) {
    const c = seg[0];
    const arity = ARGS[c];
    if (arity === undefined) return null;
    const n = (seg.slice(1).match(PATH_NUMBER) ?? []).map(Number);
    if (arity === 0 ? n.length !== 0 : n.length === 0 || n.length % arity !== 0) return null;
    if (n.some((v) => !Number.isFinite(v))) return null;
    if (c === 'M') {
      close();
      cur = { text: '', x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      [x, y] = [n[0], n[1]];
      [sx, sy] = [x, y];
      grow(x, y);
      for (let i = 2; i < n.length; i += 2) grow((x = n[i]), (y = n[i + 1]));
    } else {
      grow(x, y);
      for (let i = 0; i < n.length; i += arity) {
        const a = n.slice(i, i + arity);
        if (c === 'L' || c === 'Q' || c === 'C') {
          for (let k = 0; k < a.length; k += 2) grow(a[k], a[k + 1]);
          [x, y] = [a[a.length - 2], a[a.length - 1]];
        } else if (c === 'H') grow((x = a[0]), y);
        else if (c === 'V') grow(x, (y = a[0]));
        else if (c === 'h') grow((x += a[0]), y);
        else if (c === 'v') grow(x, (y += a[0]));
        else if (c === 'l') grow((x += a[0]), (y += a[1]));
        else if (c === 'A') {
          // The arc never leaves its ellipse, which holds both ends: reach covers it, radii scaled up or not.
          const reach = max(2 * max(Math.abs(a[0]), Math.abs(a[1])), hypot(a[5] - x, a[6] - y));
          grow(x, y, reach);
          [x, y] = [a[5], a[6]];
          grow(x, y, reach);
        }
      }
      if (c === 'Z') [x, y] = [sx, sy];
    }
    cur!.text += seg;
  }
  close();
  return out;
}

const touches = (b: Box, c: Box, pad: number) => b.x1 + pad >= c.x0 && b.x0 - pad <= c.x1 && b.y1 + pad >= c.y0 && b.y0 - pad <= c.y1;

// S09 speed: every offer's thumbnail crops the same woven cloth, so each
// path is split into contours once (per drawn node, which is never changed
// after it is built) and reused by every later crop.
const contourCache = new WeakMap<object, { d: string; parts: ReturnType<typeof pathContours> }>();
function contoursOf(node: object, d: string): ReturnType<typeof pathContours> {
  const hit = contourCache.get(node);
  if (hit && hit.d === d) return hit.parts;
  const parts = pathContours(d);
  contourCache.set(node, { d, parts });
  return parts;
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
  const view: Box = { x0: cx, y0: cy, x1: cx + cw, y1: cy + ch };
  const visit = (node: Node): Node | null => {
    if (node.kind === 'draw') {
      const parts = contoursOf(node, node.d);
      if (!parts) return node;
      // One logical unit for antialiasing, plus half a round-capped stroke.
      const pad = 1 + (node.style === 'stroke' ? node.width / 2 : 0);
      const kept = parts.filter((p) => touches(p.box, view, pad));
      if (kept.length === parts.length) return node;
      if (kept.length === 0) return null;
      return { ...node, d: kept.map((p) => p.text).join('') };
    }
    if (node.clip) {
      const clip = contoursOf(node, node.clip);
      if (clip && !clip.some((p) => touches(p.box, view, 1))) return null;
    }
    const items: Node[] = [];
    let same = true;
    for (const item of node.items) {
      const next = visit(item);
      if (next !== item) same = false;
      if (next) items.push(next);
    }
    if (same) return node;
    return items.length === 0 ? null : { ...node, items };
  };
  const root = visit(scene.root);
  return { ...scene, root: root && root.kind === 'group' ? root : { ...scene.root, items: [] } };
}

/** Default scene extent constants re-exported for callers cropping thumbnails. */
export { W as DETAIL_SCENE_W, H as DETAIL_SCENE_H };

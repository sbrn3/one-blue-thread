// tapestry-art S02 — the scene: immutable, versioned draw commands for a
// book's tapestry and its Read engraving, in the drawing study's fixed logical
// grid (docs/plans/tapestry-art/loom.js: 760 × 504, woven area y 41…420).
//
// Pure data, no renderer: Skia (src/ui/art/Tapestry.tsx) and react-native-svg
// (src/ui/art/Engraving.tsx) both draw these same commands, and the suite
// checks them in Node. Nothing here reads the clock, the log or Math.random():
// every object draws from its own fixed integer seed, so the same history
// always makes the same cloth.
//
// What the scene carries besides paint:
// - supports: the branch, water, bank, field, slope, ledge, doorway and open
//   sky each drawing function emitted under the very transform it drew with,
//   for the placement rules of later slices (exec.md → Placement rules);
// - protected areas: sun, buildings, border and counting row;
// - band masks: each canonical chapter clips its own band, bottom up, and only
//   the recorded horizontal verse intervals inside it are woven.

import { slabs, visible } from './cull';
import { coursesFor, layLinen, lanesFor, linenBounds, linenColumns, picksFor, weftOf } from './linen';
import { choose, union, type Box, type Candidate, type FutureSubject, type Reservation } from './placement';
import { Pool } from './pool';

export const SCENE_VERSION = 1;
export const W = 760;
export const H = 504;
export const Y0 = 41;
export const Y1 = 420;
/** Read's header strip is 760:292 of the drawing (loom.js engrave). */
export const HEADER_RATIO = 292 / 760;

const { sin, cos, PI, sqrt, atan2, abs, round } = Math;

// ---------------------------------------------------------------------------
// Seeds

/** The mockup's PRNG (an LCG), ported exactly so the drawing registers with the plates. */
export function seed(n: number): () => number {
  let i = n >>> 0;
  return () => {
    i = (Math.imul(1664525, i) + 1013904223) >>> 0;
    return i / 4294967296;
  };
}

/** FNV-1a over a string, for seeds no table names. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * The fixed integer seed of one object of one panel of one book, for one
 * scene version. `table` holds the v1 values the plates were drawn with; any
 * other object or detail gets a stable hash, never a time or a random draw.
 */
export function objectSeed(
  table: Readonly<Record<string, number>>,
  version: number,
  book: string,
  panel: number,
  object: string,
  detail = 0,
): number {
  const fixed = table[object];
  if (version === SCENE_VERSION && panel === 0 && detail === 0 && fixed !== undefined) return fixed;
  return hash(`${version}|${book}|${panel}|${object}|${detail}`);
}

// ---------------------------------------------------------------------------
// Commands

export type Role = 'ground' | 'ink' | 'accent' | 'bright' | 'mid' | 'soft' | 'shade';
/** The engraving's pigments, resolved by the renderer from the reading light. */
export type PrintPalette = Record<Role, string>;

export interface Stop {
  at: number;
  color: string;
  alpha: number;
}
export type Gradient =
  | { kind: 'linear'; id: string; x0: number; y0: number; x1: number; y1: number; stops: Stop[] }
  | { kind: 'radial'; id: string; cx: number; cy: number; r: number; stops: Stop[] };

export interface Draw {
  kind: 'draw';
  id: string;
  style: 'fill' | 'stroke';
  /** '#rrggbb', a print Role, or a gradient. */
  paint: string | Gradient;
  alpha: number;
  width: number;
  /** [on, off, phase] for a dashed stroke. */
  dash?: [number, number, number];
  /** S08: darkens what lies beneath instead of covering it (loom.js globalCompositeOperation). Absent: painted over. */
  blend?: 'multiply';
  d: string;
}

export interface Group {
  kind: 'group';
  id: string;
  clip?: string;
  /** S07: areas cut out of the clip (protected shapes, nearer foliage): nothing inside draws. */
  exclude?: string;
  items: Node[];
}
export type Node = Draw | Group;

export type SupportKind =
  | 'branch'
  | 'water'
  | 'bank'
  | 'flow'
  | 'field'
  | 'slope'
  | 'ledge'
  | 'doorway'
  | 'sky'
  | 'ridge'
  /** A point on a branch where a leaf, bud or blossom grows (S03 almond). */
  | 'joint'
  /** An authored ornamental curve (S03: the valley's dial of moons). */
  | 'arc';

export interface Support {
  id: string;
  kind: SupportKind;
  /** The support's outline or curve, in logical units. */
  d: string;
  /** 0 is the far distance; larger is nearer. */
  depth: number;
  /** Key points under the same transform: a branch is [start, control, end]. */
  points?: number[];
  /** Local thickness (a branch's stroke), in logical units. */
  width?: number;
  /** Local direction in radians (flow, branch tip). */
  tangent?: number;
}

export interface ProtectedArea {
  id: string;
  d: string;
}

export interface BandMask {
  chapter: number;
  /** 1-based, bottom up. */
  band: number;
  /** Woven horizontal runs [x0, x1] in logical units. */
  intervals: [number, number][];
  complete: boolean;
  d: string;
}

export interface Scene {
  version: number;
  book: string;
  pass: 'ink' | 'cloth';
  width: number;
  height: number;
  root: Group;
  supports: Support[];
  protected: ProtectedArea[];
  /** The cloth's woven bands; empty on the ink pass and on bare warp. */
  bands: BandMask[];
  /**
   * Foreground shapes that may hide part of what is woven behind them (S03:
   * the valley's boughs and groves). Absent when a scene has none.
   */
  occluders?: ProtectedArea[];
  /**
   * S06: the woven area by the light each part was sealed in, in DYES order.
   * Absent when the snapshot carries no light (a preview, the legacy dye).
   */
  dyes?: { dye: Dye; d: string }[];
  /** S07: each placed repair of the days away, in the order it was laid. Absent when there are none. */
  repairs?: SceneRepair[];
  /** S08: each intersecting reread band rendered with capped darkening and seam embroidery. Absent when none. */
  repeats?: SceneRepeat[];
}

/** S08: facts from an earlier seal that originally covered repeated verses. */
export interface PreviousSealFact {
  eventId: number;
  localDate: string;
  dye: Dye;
}

/** S08: intersecting reread coverage on one chapter, with a bounded repeat count and previous seal facts. */
export interface WovenRepeat {
  chapter: number;
  /** Canonical verse ids covered by more than one seal (intersecting known coverage only). */
  verses: readonly number[];
  /** Bounded repeat count (1..3) parallel to `verses`. */
  counts: readonly number[];
  /** Highest bounded repeat count on this chapter. */
  count: number;
  /** Earlier seals whose coverage intersected, capped. */
  previous: readonly PreviousSealFact[];
}

/** S08: one rendered repeat overlay: its band, intersecting intervals, capped wash and previous facts. */
export interface SceneRepeat {
  chapter: number;
  band: number;
  intervals: [number, number][];
  count: number;
  washAlpha: number;
  d: string;
  previous: readonly PreviousSealFact[];
}

/** S07: one laid repair: its facts, where it lies and the exact undyed mask (also the tap region). */
export interface SceneRepair {
  /** Stable: the first missed day. */
  id: string;
  from: string;
  to: string;
  days: number;
  picks: number;
  open: boolean;
  chapter: number;
  band: number;
  d: string;
  bounds: Box;
  /** The strip as the columns it holds (linenColumns): what later verse details must stay out of. */
  boxes: readonly Box[];
}

// ---------------------------------------------------------------------------
// Light kept in each band (tapestry-art S06)

/**
 * The light a thread was dyed in: the local hour of its own seal (dawn from
 * 5, day 8, dusk 17, night 20), or 'unknown' for a seal whose stored time
 * can't be trusted, which weaves in a neutral dye.
 */
export type Dye = 'dawn' | 'day' | 'dusk' | 'night' | 'unknown';
/** The fixed order light layers are drawn in (never the order they were sealed). */
export const DYES: readonly Dye[] = ['dawn', 'day', 'dusk', 'night', 'unknown'];

/** Nine dyes in loom.js skyDyes order: sky top→horizon (0–3), dark, two waters/hills, bank, gold. */
export type DyeSet = readonly [string, string, string, string, string, string, string, string, string];

const NEUTRAL: DyeSet = ['#4a5466', '#8d939b', '#cfc6b2', '#c3ab8a', '#1e2430', '#4d5664', '#7a838f', '#9c8668', '#d9c39a'];

/** The coast's light (every family landscape, and James but for his own day: james.ts): loom.js skyDyes 0, 2, 1 and a day sky. */
export const COAST_DYES: Readonly<Record<Dye, DyeSet>> = {
  dawn: ['#145c83', '#81c7bb', '#ffd18a', '#fb8234', '#042940', '#03657c', '#209b9b', '#c97721', '#fac052'],
  day: ['#2f6fa3', '#8fc3dc', '#e9e6c4', '#f6cf8a', '#0b2f4e', '#1f6f8f', '#3fa3b0', '#c98a3a', '#f9cc63'],
  dusk: ['#933d50', '#ef8d5a', '#f9bf65', '#ffdf94', '#2c2347', '#663f70', '#9f6682', '#ce6236', '#fead4d'],
  night: ['#101e4e', '#1d4084', '#73609c', '#f69b6c', '#101e48', '#244688', '#4e7ab1', '#bb713e', '#eab660'],
  unknown: NEUTRAL,
};
/** The valley's light (Ecclesiastes): loom.js skyDyes 0, 3, 4 and a day sky. */
export const VALLEY_DYES: Readonly<Record<Dye, DyeSet>> = {
  dawn: COAST_DYES.dawn,
  day: ['#2a5ea8', '#7fb0d8', '#d9e4cf', '#f2c886', '#0a1f4a', '#1d4f8f', '#4a86c0', '#c9803a', '#f6c25a'],
  dusk: ['#181441', '#483882', '#bd4772', '#fa8846', '#151b44', '#433470', '#9c4671', '#c75635', '#ffb33d'],
  night: ['#050f44', '#103286', '#514698', '#c2577d', '#0a1138', '#102e78', '#3756af', '#d74a54', '#f3ab57'],
  unknown: NEUTRAL,
};

/**
 * The recolouring that turns an art's plate from the light it is drawn in
 * (`base`) to `dye`: each of the nine dyes maps to its counterpart. Geometry
 * never changes, only pigment; null when nothing changes.
 */
export function dyeMap(dyes: Readonly<Record<Dye, DyeSet>>, base: Dye, dye: Dye): ReadonlyMap<string, string> | null {
  if (dye === base) return null;
  const from = dyes[base];
  const to = dyes[dye];
  return new Map(from.map((c, i) => [c.toLowerCase(), to[i].toLowerCase()]));
}

// ---------------------------------------------------------------------------
// Numbers and colours

/** Quantise to 1/16 unit (Placement rules → Geometry). */
export function q16(v: number): number {
  const q = round(v * 16) / 16;
  return q === 0 ? 0 : q;
}
const f = (v: number) => String(q16(v));

const ROLES: readonly Role[] = ['ground', 'ink', 'accent', 'bright', 'mid', 'soft', 'shade'];
const ROLE_PAINT = /^@(ground|ink|accent|bright|mid|soft|shade)([0-9a-f]{2})?$/;

/** '#rrggbb[aa]' or '@role[aa]' → a paint and its alpha. */
export function parsePaint(spec: string): { paint: string; alpha: number } {
  if (spec.startsWith('#')) {
    if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(spec)) throw new Error(`bad colour ${spec}`);
    return { paint: spec.slice(0, 7).toLowerCase(), alpha: spec.length === 9 ? parseInt(spec.slice(7), 16) / 255 : 1 };
  }
  const m = ROLE_PAINT.exec(spec);
  if (!m || !(ROLES as readonly string[]).includes(m[1])) throw new Error(`bad paint ${spec}`);
  return { paint: m[1], alpha: m[2] ? parseInt(m[2], 16) / 255 : 1 };
}

const hex2 = (n: number) => Math.max(0, Math.min(255, round(n))).toString(16).padStart(2, '0');

/** Mix two '#rrggbb' colours: t = 0 is `a`. */
export function mixHex(a: string, b: string, t: number): string {
  const ch = (s: string, i: number) => parseInt(s.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2].map((i) => hex2(ch(a, i) + (ch(b, i) - ch(a, i)) * t)).join('')}`;
}

/** Lift a '#rrggbb' colour toward full light by t. */
export function lighten(a: string, t: number): string {
  const ch = (i: number) => parseInt(a.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2].map((i) => hex2(ch(i) + (255 - ch(i)) * t)).join('')}`;
}

/**
 * The engraving's seven pigments: the reading light's paper, ink and sun, and
 * the study's own highlight and three tones for its light and dark prints
 * (loom.js engrave).
 */
export function printPalette(ground: string, ink: string, accent: string, dark: boolean): PrintPalette {
  return dark
    ? { ground, ink, accent, bright: '#dae3ec', mid: '#8ca2be', soft: '#263c5a', shade: '#1b304b' }
    : { ground, ink, accent, bright: ink, mid: '#abb5d0', soft: '#e2dece', shade: '#f1e4cb' };
}

// ---------------------------------------------------------------------------
// The pen: a canvas-like recorder that emits transformed, batched commands.

type M6 = [number, number, number, number, number, number];
const mul = (m: M6, n: M6): M6 => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** A path under construction, in local coordinates, emitted already transformed. */
export class PathBuilder {
  private out: string[] = [];
  constructor(private readonly pen: Pen) {}
  private pt(x: number, y: number): string {
    const [u, v] = this.pen.pt(x, y);
    return `${f(u)} ${f(v)}`;
  }
  moveTo(x: number, y: number): this {
    this.out.push(`M${this.pt(x, y)}`);
    return this;
  }
  lineTo(x: number, y: number): this {
    this.out.push(`L${this.pt(x, y)}`);
    return this;
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): this {
    this.out.push(`Q${this.pt(cx, cy)} ${this.pt(x, y)}`);
    return this;
  }
  bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number): this {
    this.out.push(`C${this.pt(ax, ay)} ${this.pt(bx, by)} ${this.pt(x, y)}`);
    return this;
  }
  /**
   * A whole circle (the study only ever arcs full turns). `reverse` winds it
   * the other way, so inside another circle it cuts a hole under the nonzero
   * rule both renderers fill and clip with (the crescent moon).
   */
  circle(x: number, y: number, r: number, reverse = false): this {
    const s = this.pen.scale;
    const [cx, cy] = this.pen.pt(x, y);
    const R = f(r * s);
    const w = reverse ? 1 : 0;
    this.out.push(`M${f(cx - r * s)} ${f(cy)}A${R} ${R} 0 1 ${w} ${f(cx + r * s)} ${f(cy)}A${R} ${R} 0 1 ${w} ${f(cx - r * s)} ${f(cy)}Z`);
    return this;
  }
  rect(x: number, y: number, w: number, h: number): this {
    return this.moveTo(x, y).lineTo(x + w, y).lineTo(x + w, y + h).lineTo(x, y + h).closePath();
  }
  closePath(): this {
    this.out.push('Z');
    return this;
  }
  /** Append another path (Path2D.addPath). */
  add(other: PathBuilder | string): this {
    this.out.push(typeof other === 'string' ? other : other.d);
    return this;
  }
  get d(): string {
    return this.out.join('');
  }
}

const SVG_TOKEN = /[MmLlHhVvQqTtCcSsAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g;

export class Pen {
  readonly root: Group;
  readonly supports: Support[] = [];
  readonly protectedAreas: ProtectedArea[] = [];
  readonly occluders: ProtectedArea[] = [];
  private m: M6 = [1, 0, 0, 1, 0, 0];
  private stack: M6[] = [];
  private groups: Group[];
  private buckets: (Pool | null)[] = [null];
  private fade = 1;
  private blend: Draw['blend'];
  private gradients = 0;
  /** S06: the dye recolouring in force (a light layer), and its id namespace. */
  private tint: ReadonlyMap<string, string> | null = null;
  private ns = '';
  /** S07: work woven into the plate at a named point of its drawing order (linen on its terrace). */
  private inlays: ReadonlyMap<string, () => void> | null = null;

  /**
   * @param coarse how much coarser than the study the drawn curves sample: the
   * study draws at twice design resolution; a phone shows about one logical
   * unit per point, so smooth curves keep their shape with fewer vertices.
   */
  constructor(id = 'root', readonly coarse = 1) {
    this.root = { kind: 'group', id, items: [] };
    this.groups = [this.root];
  }

  pt(x: number, y: number): [number, number] {
    const m = this.m;
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }
  get scale(): number {
    const m = this.m;
    return sqrt(abs(m[0] * m[3] - m[1] * m[2]));
  }
  get flipped(): boolean {
    const m = this.m;
    return m[0] * m[3] - m[1] * m[2] < 0;
  }
  get angle(): number {
    return atan2(this.m[1], this.m[0]);
  }

  /** loom.js place(): translate, rotate, then scale (k may be negative to reflect). */
  place(x: number, y: number, k: number, angle: number, draw: () => void, ky = k): void {
    this.stack.push(this.m);
    const c = cos(angle);
    const s = sin(angle);
    this.m = mul(mul(mul(this.m, [1, 0, 0, 1, x, y]), [c, s, -s, c, 0, 0]), [k, 0, 0, ky, 0, 0]);
    try {
      draw();
    } finally {
      this.m = this.stack.pop()!;
    }
  }

  path(): PathBuilder {
    return new PathBuilder(this);
  }

  /** Parse an SVG path in local coordinates and emit it under the current transform. */
  svg(d: string): PathBuilder {
    const p = this.path();
    const tok = d.match(SVG_TOKEN) ?? [];
    let i = 0;
    let cmd = '';
    let x = 0;
    let y = 0;
    let sx = 0;
    let sy = 0;
    let qx = 0;
    let qy = 0;
    let cx2 = 0;
    let cy2 = 0;
    let prev = '';
    const num = () => Number(tok[i++]);
    while (i < tok.length) {
      if (/[a-z]/i.test(tok[i])) cmd = tok[i++];
      const rel = cmd === cmd.toLowerCase();
      const C = cmd.toUpperCase();
      const ox = rel ? x : 0;
      const oy = rel ? y : 0;
      switch (C) {
        case 'M':
          x = ox + num();
          y = oy + num();
          sx = x;
          sy = y;
          p.moveTo(x, y);
          cmd = rel ? 'l' : 'L';
          break;
        case 'L':
          x = ox + num();
          y = oy + num();
          p.lineTo(x, y);
          break;
        case 'H':
          x = ox + num();
          p.lineTo(x, y);
          break;
        case 'V':
          y = oy + num();
          p.lineTo(x, y);
          break;
        case 'Q':
          qx = ox + num();
          qy = oy + num();
          x = ox + num();
          y = oy + num();
          p.quadraticCurveTo(qx, qy, x, y);
          break;
        case 'T':
          if (prev === 'Q' || prev === 'T') {
            qx = 2 * x - qx;
            qy = 2 * y - qy;
          } else {
            qx = x;
            qy = y;
          }
          x = ox + num();
          y = oy + num();
          p.quadraticCurveTo(qx, qy, x, y);
          break;
        case 'C': {
          const ax = ox + num();
          const ay = oy + num();
          cx2 = ox + num();
          cy2 = oy + num();
          x = ox + num();
          y = oy + num();
          p.bezierCurveTo(ax, ay, cx2, cy2, x, y);
          break;
        }
        case 'S': {
          const ax = prev === 'C' || prev === 'S' ? 2 * x - cx2 : x;
          const ay = prev === 'C' || prev === 'S' ? 2 * y - cy2 : y;
          cx2 = ox + num();
          cy2 = oy + num();
          x = ox + num();
          y = oy + num();
          p.bezierCurveTo(ax, ay, cx2, cy2, x, y);
          break;
        }
        case 'A': {
          const rx = num();
          const ry = num();
          const rot = num();
          const large = num();
          let sweep = num();
          x = ox + num();
          y = oy + num();
          const s = this.scale;
          const deg = rot + (this.angle * 180) / PI;
          if (this.flipped) sweep = 1 - sweep;
          const [u, v] = this.pt(x, y);
          p.add(`A${f(rx * s)} ${f(ry * s)} ${f(deg)} ${large} ${sweep} ${f(u)} ${f(v)}`);
          break;
        }
        case 'Z':
          p.closePath();
          x = sx;
          y = sy;
          break;
        default:
          throw new Error(`unsupported path command ${cmd}`);
      }
      prev = C;
    }
    return p;
  }

  private get group(): Group {
    return this.groups[this.groups.length - 1];
  }

  private emit(style: 'fill' | 'stroke', spec: string | Gradient, width: number, d: string, dash?: [number, number, number]) {
    if (!d) return;
    const loose = this.buckets[this.buckets.length - 1];
    let paint: string | Gradient;
    let alpha: number;
    if (typeof spec === 'string') ({ paint, alpha } = parsePaint(spec));
    else {
      paint = spec;
      alpha = 1;
    }
    const tint = this.tint;
    if (tint) {
      if (typeof paint === 'string') paint = tint.get(paint) ?? paint;
      else paint = { ...paint, stops: paint.stops.map((s) => ({ ...s, color: tint.get(s.color) ?? s.color })) };
    }
    alpha *= this.fade;
    let w = style === 'stroke' ? width * this.scale : 0;
    if (loose) {
      if (style === 'stroke') w = Math.max(0.25, round(w * 4) / 4);
      alpha = round(alpha * 64) / 64;
    } else {
      w = round(w * 1000) / 1000;
      alpha = round(alpha * 1000) / 1000;
    }
    const key =
      typeof paint === 'string' ? `${style}|${paint}|${alpha}|${w}|${dash ? dash.join(',') : ''}` : `gradient|${paint.id}`;
    const group = this.group;
    const start = (all: string) => {
      const draw: Draw = { kind: 'draw', id: `${group.id}:${group.items.length}`, style, paint, alpha, width: w, d: all };
      if (dash) draw.dash = dash;
      if (this.blend) draw.blend = this.blend;
      group.items.push(draw);
    };
    if (loose) return loose.add(key, style, w, alpha, d, start);
    const last = group.items[group.items.length - 1];
    if (last && last.kind === 'draw' && last.blend === this.blend && keyOf(last) === key) last.d += d;
    else start(d);
  }

  /** loom.js path(): fill, then stroke. */
  draw(
    shape: PathBuilder | string,
    fill?: string | Gradient | null,
    stroke?: string | null,
    width = 1,
    dash?: [number, number, number],
  ): PathBuilder {
    const p = typeof shape === 'string' ? this.svg(shape) : shape;
    if (fill) this.emit('fill', fill, 0, p.d);
    if (stroke) this.emit('stroke', stroke, width, p.d, dash);
    return p;
  }
  line(x: number, y: number, u: number, v: number, col: string, w = 1, dash?: [number, number, number]): void {
    this.emit('stroke', col, w, this.path().moveTo(x, y).lineTo(u, v).d, dash);
  }
  rect(x: number, y: number, w: number, h: number, col: string | Gradient): void {
    this.emit('fill', col, 0, this.path().rect(x, y, w, h).d);
  }
  /** A tiny axis-aligned fleck in relative form (grain): the shortest path text. */
  fleck(x: number, y: number, w: number, h: number, col: string): void {
    const [u, v] = this.pt(x, y);
    const s = this.scale;
    this.emit('fill', col, 0, `M${f(u)} ${f(v)}h${f(w * s)}v${f(h * s)}h${f(-w * s)}Z`);
  }
  dot(x: number, y: number, r: number, fill?: string | null, stroke?: string | null, w = 1): void {
    this.draw(this.path().circle(x, y, r), fill, stroke, w);
  }
  diamond(x: number, y: number, w: number, h: number, col?: string | null, edge?: string | null, l = 1): void {
    const p = this.path().moveTo(x, y - h).lineTo(x + w, y).lineTo(x, y + h).lineTo(x - w, y).closePath();
    this.draw(p, col, edge, l);
  }
  star(x: number, y: number, r: number, col: string, w = 0.64): void {
    const p = this.path().moveTo(x, y - r);
    p.quadraticCurveTo(x + r * 0.065, y - r * 0.09, x + r * w, y);
    p.quadraticCurveTo(x + r * 0.065, y + r * 0.09, x, y + r);
    p.quadraticCurveTo(x - r * 0.065, y + r * 0.09, x - r * w, y);
    p.quadraticCurveTo(x - r * 0.065, y - r * 0.09, x, y - r);
    this.draw(p, col);
  }
  linear(y: number, h: number, colours: string[]): Gradient {
    const [x0, y0] = this.pt(0, y);
    const [x1, y1] = this.pt(0, y + h);
    return { kind: 'linear', id: `g${this.gradients++}`, x0, y0, x1, y1, stops: stops(colours) };
  }
  /** loom.js light(): a radial glow fading to transparent. */
  light(x: number, y: number, r: number, col: string): void {
    const { paint, alpha } = parsePaint(col);
    const [cx, cy] = this.pt(x, y);
    const g: Gradient = {
      kind: 'radial',
      id: `g${this.gradients++}`,
      cx,
      cy,
      r: r * this.scale,
      stops: [
        { at: 0, color: paint, alpha },
        { at: 1, color: paint, alpha: 0 },
      ],
    };
    this.rect(x - r, y - r, 2 * r, 2 * r, g);
  }
  /**
   * loom.js trace(). Drawn curves sample at `step × coarse` (the pass's
   * sampling, see the constructor); `exact` traces (supports) never coarsen,
   * so both passes register the same geometry.
   */
  trace(fn: (x: number) => number, step = 2, start = -2, end = W + 2, exact = false): PathBuilder {
    const by = exact ? step : step * this.coarse;
    const p = this.path().moveTo(start, fn(start));
    let last = start;
    for (let i = start + by; i <= end; i += by) p.lineTo((last = i), fn(i));
    if (end - last > 1e-6) p.lineTo(end, fn(end));
    return p;
  }
  below(fn: (x: number) => number, step = 2): PathBuilder {
    return this.trace(fn, step).lineTo(W + 2, Y1 + 3).lineTo(-2, Y1 + 3).closePath();
  }

  /** Children drawn inside a clip; the clip is in logical units. */
  clip(shape: PathBuilder | string, draw: () => void, id?: string, exclude?: string): void {
    const d = typeof shape === 'string' ? shape : shape.d;
    const g: Group = { kind: 'group', id: id !== undefined ? this.ns + id : `${this.group.id}/clip${this.group.items.length}`, clip: d, items: [] };
    if (exclude) g.exclude = exclude;
    this.nest(g, draw);
  }
  /** A named layer (renderers can find, hide or animate it). Ids are stable: a parent's id and position. */
  layer(id: string, draw: () => void): void {
    this.nest({ kind: 'group', id: this.ns + id, items: [] }, draw);
  }
  /**
   * S06: draw in another light. Every '#rrggbb' paint (and gradient stop) in
   * `tint` is recoloured and every named group id is prefixed with `ns`, so
   * the same geometry can be woven again under another mask.
   */
  dyed(tint: ReadonlyMap<string, string> | null, ns: string, draw: () => void): void {
    const was = [this.tint, this.ns] as const;
    this.tint = tint;
    this.ns = ns;
    try {
      draw();
    } finally {
      [this.tint, this.ns] = was;
    }
  }
  /**
   * S07: draw with `inlays` in force. A plate calls inlay(id) at the point in
   * its own drawing order where that work belongs, so nearer land, plants and
   * water the plate draws afterwards lie over it, as in the study.
   */
  inlaid(inlays: ReadonlyMap<string, () => void> | null, draw: () => void): void {
    const was = this.inlays;
    this.inlays = inlays;
    try {
      draw();
    } finally {
      this.inlays = was;
    }
  }
  /** Weave the inlay named `id` here, if there is one (a plate without inlays draws as it always did). */
  inlay(id: string): void {
    this.inlays?.get(id)?.();
  }
  private nest(g: Group, draw: () => void) {
    // Whatever is pooled so far lies under this group.
    this.buckets[this.buckets.length - 1]?.flush();
    this.group.items.push(g);
    this.groups.push(g);
    this.buckets.push(null);
    try {
      draw();
    } finally {
      this.groups.pop();
      this.buckets.pop();
    }
  }
  alpha(a: number, draw: () => void): void {
    const was = this.fade;
    this.fade *= a;
    try {
      draw();
    } finally {
      this.fade = was;
    }
  }
  /** Draw so as to darken the picture beneath (loom.js 'multiply'). Not for use inside a pool. */
  multiply(draw: () => void): void {
    const was = this.blend;
    this.blend = 'multiply';
    try {
      draw();
    } finally {
      this.blend = was;
    }
  }
  /**
   * Draw many small shapes as few paths (pool.ts). Shapes that overlap keep the
   * study's paint order; the rest share a path per paint. `'free'` skips the
   * overlap test for work whose order is known not to matter, such as the grain.
   * (`true` once asked for fills under outlines; it is ordered like any other.)
   */
  loose(draw: () => void, order: boolean | 'free' = false): void {
    const at = this.buckets.length - 1;
    const was = this.buckets[at];
    if (was) return draw(); // already pooling: nested pools share it
    const pool = new Pool(order === 'free');
    this.buckets[at] = pool;
    try {
      draw();
      pool.flush();
    } finally {
      this.buckets[at] = was;
    }
  }

  support(s: Omit<Support, 'd' | 'points'> & { d: PathBuilder | string; points?: number[] }): void {
    const points = s.points ? s.points.flatMap((_, i, a) => (i % 2 ? [] : this.pt(a[i], a[i + 1]).map(q16))) : undefined;
    this.supports.push({
      ...s,
      d: typeof s.d === 'string' ? s.d : s.d.d,
      ...(points ? { points } : {}),
      ...(s.width !== undefined ? { width: q16(s.width * this.scale) } : {}),
      ...(s.tangent !== undefined ? { tangent: this.direction(s.tangent) } : {}),
    });
  }
  /** A local direction under the current transform; a reflection turns it, not just adds the rotation. */
  private direction(t: number): number {
    if (!this.flipped) return t + this.angle;
    const m = this.m;
    return atan2(m[1] * cos(t) + m[3] * sin(t), m[0] * cos(t) + m[2] * sin(t));
  }
  protect(id: string, d: PathBuilder | string): void {
    this.protectedAreas.push({ id, d: typeof d === 'string' ? d : d.d });
  }
  /** A foreground shape, already transformed, that hides what lies behind it. */
  occlude(id: string, d: PathBuilder | string): void {
    this.occluders.push({ id, d: typeof d === 'string' ? d : d.d });
  }
}

function keyOf(d: Draw): string {
  return typeof d.paint === 'string'
    ? `${d.style}|${d.paint}|${d.alpha}|${d.width}|${d.dash ? d.dash.join(',') : ''}`
    : `gradient|${d.paint.id}`;
}

function stops(colours: string[]): Stop[] {
  return colours.map((c, i) => {
    const { paint, alpha } = parsePaint(c);
    return { at: colours.length === 1 ? 0 : i / (colours.length - 1), color: paint, alpha };
  });
}

// ---------------------------------------------------------------------------
// The weave

export interface WovenChapter {
  chapter: number;
  /** The chapter's canonical verse ids, in order (left to right across the band). */
  verseIds: readonly number[];
  /** The ids some seal covered, through the seal on screen. */
  covered: readonly number[];
  /**
   * S06: parallel to `covered`, the light of the seal that first wove each id.
   * Absent: the art's own fixed dye (previews and older callers).
   */
  light?: readonly Dye[];
}

/**
 * S07: one pause in reading (whole days with no seal anywhere), as this
 * book's cloth shows it. `sites` are where it may lie, in order of
 * preference, each a chapter and verse ids already woven.
 */
export interface WovenRepair {
  from: string;
  to: string;
  days: number;
  /** No return yet: open warp. */
  open: boolean;
  sites: readonly { chapter: number; verses: readonly number[] }[];
}

/** S07: a seal's new threads woven paler after a return (alpha of the undyed wash). */
export interface WovenFade {
  chapter: number;
  verses: readonly number[];
  alpha: number;
}

/** What the cloth is woven from: a book's coverage through one seal. */
export interface WeaveSnapshot {
  book: string;
  chapterTotal: number;
  chapters: readonly WovenChapter[];
  /** S07: the days away this cloth shows; absent when there were none. */
  repairs?: readonly WovenRepair[];
  fades?: readonly WovenFade[];
  /** S08: intersecting reread coverage on this book; absent when none. */
  repeats?: readonly WovenRepeat[];
}

/** A committed verse detail's reserved area, chosen on its seal's logical day. */
export interface HeldDetail {
  id: string;
  day: string;
  boxes: readonly Box[];
}

/**
 * The snapshot a later pause's linen is laid on, given the details chosen
 * before it: the same snapshot. Owner decision 2026-12-22: verse details
 * stitch over linen, so linen never routes around them; the plates
 * (j-many) lay a pause's linen from the seals alone, under the flowers.
 * Kept so callers that pass their held details stay unchanged.
 */
export function holdDetails(snapshot: WeaveSnapshot, _held: readonly HeldDetail[]): WeaveSnapshot {
  return snapshot;
}

/** One book's art: its bands, plate, engraving and Read windows. */
export interface BookArt {
  book: string;
  /** Chapters on the panel (bands, bottom up). */
  chapters: number;
  /**
   * The canonical chapter woven in the panel's first band (S05: a long book
   * hangs in panels of twenty, so Psalm 141 is band 1 of its panel). Default 1.
   */
  first?: number;
  /** The band edge's ripple at x. */
  ripple: (x: number) => number;
  /**
   * The landscape, dyed, in the woven area (drawn inside the band mask).
   * `woven` says which chapters have threads on this cloth (absent: all), so a
   * family panel's cartouche shows only once its own chapter is woven
   * (panel-next), never as a dark patch in a neighbour's band. `light` is the
   * light this pass is woven in, for a sky that shows a moon by night; its
   * supports and protected areas must be the same in every light.
   */
  plate: (pen: Pen, woven?: (chapter: number) => boolean, light?: Dye) => void;
  /**
   * S06: the plate's 'sky' layer, where it changes with the light: `of` names
   * the sky a light has, `draw` draws that layer alone, just as `plate` does.
   * All else on the plate is the same drawing in every light, so a cloth of
   * several lights draws it once. Absent: nothing changes but the dyes.
   */
  sky?: { of: (light: Dye) => string; draw: (pen: Pen, light: Dye) => void };
  /** The landscape as a fixed ink impression: no history input. */
  ink: (pen: Pen) => void;
  /** [left, top, width] per chapter on Read; the last pulls back to the whole. */
  views: readonly (readonly [number, number, number])[];
  /** The ink layer Read warms in as it opens (default 'sky/sun'). */
  focal?: string;
  /** S06: the art's dyes by light, and the light its plate is drawn in. Default: the coast, at dawn. */
  dyes?: Readonly<Record<Dye, DyeSet>>;
  dye?: Dye;
  /**
   * The panel's verse-detail sites (frozen v1 index, as data): a repair laid
   * along its band takes the bounded stretch that leaves the most of them open.
   */
  detailSites?: readonly FutureSubject[];
  /**
   * S07: the land a pause is woven into (loom.js terrace). Absent: a repair
   * follows its band's own contour (the family landscapes).
   */
  terrace?: Terrace;
}

/**
 * S07: the plate's field strips, where the study lays its linen. Strip j lies
 * between surface(j) and surface(j + 1); the plate calls pen.inlay(`terrace/${j}`)
 * right after drawing it, so the land, water and plants drawn later stay in
 * front of the repair.
 */
export interface Terrace {
  surface: (j: number) => (x: number) => number;
  /** The strips a repair may take, in order of preference: the study's own first. */
  strips: readonly number[];
  /** Whether a point of a strip lies under nearer water the plate draws over it (the valley's river). */
  hidden?: (x: number, y: number) => boolean;
}

const mix = (x: number, y: number, t: number) => x + (y - x) * t;

/** The top edge of band `count` (0 is the foot of the woven area). */
export function boundary(art: Pick<BookArt, 'chapters' | 'ripple'>, count: number, x: number): number {
  const t = count / art.chapters;
  return mix(Y1, Y0, t) + sin(t * PI) * art.ripple(x);
}

/** Runs of covered verse indices → [x0, x1] in logical units. */
export function intervalsOf(c: WovenChapter): [number, number][] {
  const total = c.verseIds.length;
  if (total === 0) return [];
  const covered = new Set(c.covered);
  const out: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= total; i++) {
    const on = i < total && covered.has(c.verseIds[i]);
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      out.push([q16((start / total) * W), q16((i / total) * W)]);
      start = -1;
    }
  }
  return out;
}

function bandPolygon(pen: Pen, art: BookArt, band: number, x0: number, x1: number): string {
  const a = x0 <= 0 ? -2 : x0;
  const b = x1 >= W ? W + 2 : x1;
  const p = pen.path().moveTo(a, boundary(art, band, a));
  for (let x = Math.ceil(a / 2) * 2; x < b; x += 2) if (x > a) p.lineTo(x, boundary(art, band, x));
  p.lineTo(b, boundary(art, band, b));
  const foot = (x: number) => (band === 1 ? Y1 + 3 : boundary(art, band - 1, x));
  p.lineTo(b, foot(b));
  for (let x = Math.floor(b / 2) * 2; x > a; x -= 2) if (x < b) p.lineTo(x, foot(x));
  p.lineTo(a, foot(a));
  return p.closePath().d;
}

/**
 * Each chapter's band clipped to its own woven intervals, bottom up. Only the
 * art's own panel is woven: a chapter on another panel paints nothing here.
 */
export function bandMasks(art: BookArt, snapshot: WeaveSnapshot, pen = new Pen()): BandMask[] {
  const first = art.first ?? 1;
  return [...snapshot.chapters]
    .filter((c) => c.chapter >= first && c.chapter < first + art.chapters)
    .sort((a, b) => a.chapter - b.chapter)
    .map((c) => {
      const intervals = intervalsOf(c);
      const band = c.chapter - first + 1;
      return {
        chapter: c.chapter,
        band,
        intervals,
        complete: intervals.length === 1 && intervals[0][0] === 0 && intervals[0][1] === W,
        d: intervals.map(([x0, x1]) => bandPolygon(pen, art, band, x0, x1)).join(''),
      };
    })
    .filter((m) => m.intervals.length > 0);
}

/**
 * S06: the panel's woven polygons grouped by the light each verse was sealed
 * in, in DYES order; null when no chapter on the panel carries light (the
 * legacy fixed dye). A verse keeps the light of the seal that first wove it:
 * a later seal never repaints it, whatever its hour.
 */
export function dyeMasks(art: BookArt, snapshot: WeaveSnapshot, pen = new Pen()): { dye: Dye; d: string }[] | null {
  const first = art.first ?? 1;
  const base = art.dye ?? 'dawn';
  const chapters = [...snapshot.chapters]
    .filter((c) => c.chapter >= first && c.chapter < first + art.chapters)
    .sort((a, b) => a.chapter - b.chapter);
  if (!chapters.some((c) => c.light)) return null;
  const out = new Map<Dye, string>();
  for (const c of chapters) {
    const band = c.chapter - first + 1;
    const dyeOf = (i: number): Dye => (c.light ? (c.light[i] ?? 'unknown') : base);
    for (const dye of DYES) {
      const covered = c.covered.filter((_, i) => dyeOf(i) === dye);
      if (covered.length === 0) continue;
      const d = intervalsOf({ ...c, covered })
        .map(([x0, x1]) => bandPolygon(pen, art, band, x0, x1))
        .join('');
      if (d) out.set(dye, (out.get(dye) ?? '') + d);
    }
  }
  return DYES.filter((dye) => out.has(dye)).map((dye) => ({ dye, d: out.get(dye)! }));
}

/** Each closed outline of a mask we emitted, as its points. */
const outlinesOf = (d: string): [number, number][][] => d.split(/(?=M)/).map(pointsOf);

/** The same drawing in another light: its paints through `tint`, its ids through `rename`. */
function redyed(node: Node, tint: ReadonlyMap<string, string> | null, rename: (id: string) => string): Node {
  const id = rename(node.id);
  if (node.kind === 'group') return { ...node, id, items: node.items.map((n) => redyed(n, tint, rename)) };
  const { paint } = node;
  if (!tint) return { ...node, id };
  if (typeof paint === 'string') return { ...node, id, paint: tint.get(paint) ?? paint };
  return { ...node, id, paint: { ...paint, stops: paint.stops.map((s) => ({ ...s, color: tint.get(s.color) ?? s.color })) } };
}

/** One woven run of a band and the light it was sealed in. */
interface LitRun {
  band: number;
  dye: Dye;
  x0: number;
  x1: number;
}

/** Every woven run on the panel by its light, bottom up; without light, the art's own. */
function litRuns(art: BookArt, snapshot: WeaveSnapshot): LitRun[] {
  const first = art.first ?? 1;
  return [...snapshot.chapters]
    .filter((c) => c.chapter >= first && c.chapter < first + art.chapters)
    .sort((a, b) => a.chapter - b.chapter)
    .flatMap((c) =>
      DYES.flatMap((dye) => {
        const covered = c.covered.filter((_, i) => (c.light ? (c.light[i] ?? 'unknown') : (art.dye ?? 'dawn')) === dye);
        return intervalsOf({ ...c, covered }).map(([x0, x1]) => ({ band: c.chapter - first + 1, dye, x0, x1 }));
      }),
    );
}

/**
 * The study's faint colour of each seal's hour over its own band (loom.js draw,
 * m.inks): hand-dyed thread is never quite even, so the strength drifts from
 * band to band by the study's own sum. It has none for the day.
 */
const SEAL_INK: Partial<Record<Dye, { colour: string; minutes: number }>> = {
  dawn: { colour: '#ffce7d', minutes: 384 },
  dusk: { colour: '#ff6947', minutes: 1066 },
  night: { colour: '#3130aa', minutes: 1214 },
};
/** The books the study weaves; the family landscapes have no such wash. */
const STUDY_BOOKS = new Set(['james', 'ecclesiastes']);

export function sealWashAlpha(dye: Dye, band: number, bands: number): number {
  const ink = SEAL_INK[dye];
  if (!ink) return 0;
  const t = ink.minutes + (band === bands ? 0 : round(sin((band - 1) * 7.7 + bands) * 28));
  return 0.065 + 0.058 * sin(t * 0.21);
}

function sealWash(pen: Pen, art: BookArt, lit: readonly LitRun[]) {
  if (!STUDY_BOOKS.has(art.book) || !lit.some((r) => SEAL_INK[r.dye])) return;
  pen.layer('wash', () => {
    for (const { band, dye, x0, x1 } of lit) {
      const ink = SEAL_INK[dye];
      if (ink) pen.alpha(sealWashAlpha(dye, band, art.chapters), () => pen.draw(bandPolygon(pen, art, band, x0, x1), ink.colour));
    }
  });
}

/** Where two bands sealed in different lights meet, a fine dark thread parts them (j-mixed). */
function joins(pen: Pen, art: BookArt, lit: readonly LitRun[]) {
  for (const a of lit) {
    for (const b of lit) {
      if (b.band !== a.band + 1 || b.dye === a.dye) continue;
      const [x0, x1] = [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)];
      if (x1 - x0 < 1) continue;
      pen.draw(pen.trace((x) => boundary(art, a.band, x), 2, x0 <= 0 ? -2 : x0, x1 >= W ? W + 2 : x1), null, `${SHADOW}b8`, 1.1);
    }
  }
}

/** [x0, x1] runs of `a` not covered by `b`. */
function subtract(a: [number, number][], b: [number, number][]): [number, number][] {
  let out = a.map(([x, y]) => [x, y] as [number, number]);
  for (const [u, v] of b) {
    out = out.flatMap(([x, y]): [number, number][] => {
      if (v <= x || u >= y) return [[x, y]];
      const parts: [number, number][] = [];
      if (u > x) parts.push([x, u]);
      if (v < y) parts.push([v, y]);
      return parts;
    });
  }
  return out.filter(([x, y]) => y - x > 0.5);
}

// The border, warp and grain of every hanging (loom.js border, warp, grain).
export const PAPER = '#ffdfa1';
export const SHADOW = '#0b1c44';
const IVORY = '#fff1bd';

/** Specks of loose fibre over the cloth; the study's 49,000 thinned for phone scale. */
export const GRAIN_SPECKS = 9000;
/** Drawn-curve sampling per pass (see Pen): the journal cloth, and Read's ink. */
export const CLOTH_COARSE = 1.5;
export const INK_COARSE = 2.5;

function warp(pen: Pen) {
  pen.clip(pen.path().rect(0, Y0, W, Y1 - Y0), () => {
    pen.rect(0, Y0, W, Y1 - Y0, pen.linear(Y0, Y1 - Y0, ['#142443', '#253f59', '#142448']));
    pen.loose(() => {
      for (let x = 1; x < 760; x += 4) {
        pen.line(x, Y0, x, Y1, '#080e2266', 2.2);
        pen.line(x + 1, Y0, x + 1, Y1, x % 12 === 1 ? '#f2d49b88' : '#e3b98251', 1.46);
      }
    }, 'free');
  }, 'warp');
}

function border(pen: Pen) {
  const r = seed(194);
  const pitch = W / 23;
  pen.layer('fringe', () =>
    pen.loose(() => {
      // Bundles only brush their neighbours: every other one first, so the whole row shares its layers.
      const bundles: (() => void)[][] = [[], []];
      for (let i = 0; i < 76; i++) {
        const threads: (() => void)[] = [];
        const x = 5 + i * 10;
        const h = 22 + 10 * r();
        const s = (r() - 0.5) * 6;
        for (let j = 0; j < 6; j++) {
          const z = x + (j - 2.5) * 1.55;
          const v = 456 + h + r() * 10;
          const p = pen.path().moveTo(z, 451);
          p.quadraticCurveTo(x, 464, z + s, v);
          const w = 1.34 + r() * 0.62;
          threads.push(() => {
            pen.draw(p, null, '#0b142b', 2.5);
            pen.draw(p, null, ['#d9b77e', '#8e7760', '#f6d6a2', '#c3a682'][j % 4], w);
          });
        }
        threads.push(() => {
          for (let j = 0; j < 3; j++) pen.line(x - 2.7, 459 + j * 1.25, x + 2.8, 460 + j * 1.23, j % 2 ? '#ca9d5d' : PAPER, 0.9);
        });
        bundles[i % 2].push(() => threads.forEach((t) => t()));
      }
      bundles.flat().forEach((b) => b());
    }),
  );
  pen.layer('border', () => {
    for (const top of [true, false]) {
      const y = top ? 22 : 439;
      pen.rect(0, y - 19, W, 38, top ? '#10224b' : '#172e61');
      pen.protect(top ? 'border/top' : 'border/bottom', pen.path().rect(0, y - 19, W, 38));
      for (const s of [-1, 1]) {
        pen.line(0, y + 18 * s, W, y + 18 * s, '#ffda94', 1.9);
        pen.line(0, y + 15.5 * s, W, y + 15.5 * s, '#f2d08f', 0.74);
        pen.line(0, y + 14 * s, W, y + 14 * s, '#7ea1cb', 0.93);
      }
      pen.loose(() => {
        for (let j = 0; j < 23; j++) {
          const x = (j + 0.5) * pitch;
          if (top) {
            pen.diamond(x, y, pitch / 2, 12.6, null, PAPER, 1.77);
            pen.diamond(x, y, pitch / 2 - 4.4, 9, null, '#bd945b', 0.89);
            if (j % 2 === 1) {
              pen.star(x, y, 7.2, PAPER, 1);
              pen.diamond(x, y, 2.5, 2.42, SHADOW);
            } else {
              pen.diamond(x, y, 5.8, 3.4, PAPER);
              pen.line(x - 2.5, y, x + 2.5, y, SHADOW, 1);
            }
            pen.diamond(x + pitch / 2, y - 9, 3, 3, PAPER);
            pen.diamond(x + pitch / 2, y + 9, 3, 3, PAPER);
          } else {
            pen.diamond(x, y, pitch / 2, 12, null, '#ddad70', 1.5);
            pen.diamond(x, y, 12, 8, null, '#8995ae', 0.82);
            for (const s of [-1, 1]) {
              pen.line(x + 1, y + 12.5 * s, x + pitch / 2, y + 12.5 * s, PAPER, 1);
              pen.line(x - 1, y + 12.5 * s, x - pitch / 2, y + 12.5 * s, PAPER, 1);
              pen.diamond(x + pitch / 2, y + s * 8, 3, 3, '#e6bd80');
            }
          }
        }
      });
    }
    pen.loose(() => {
      for (let i = 0; i < 380; i++) pen.line(i * 2, 456, i * 2, 458, i % 3 === 0 ? '#ffd990' : '#b79161', 1.47);
    });
  });
}

function grain(pen: Pen) {
  const r = seed(566);
  // The warp's threads never meet and the specks are too fine to tell which came first.
  pen.layer('grain', () =>
    pen.loose(() => {
      // Two-ply warp. Highlights alternate over and under each crossing.
      for (let i = 0; i < 330; i++) {
        const x = 1.15 + i * 2.31;
        pen.line(x, 3, x, 456, '#040d2f42', 1.18);
        pen.line(x + 0.77, 3, x + 0.77, 456, '#ffe6af30', 0.63);
        pen.line(x, 3, x, 456, '#ffecc040', 1.14, [1.92, 2.7, i % 2 ? 0 : 2.31]);
      }
      for (let i = 0; i < 196; i++) {
        const y = 3 + i * 2.31;
        pen.line(0, y, W, y, '#060d2238', 0.9);
        pen.line(0, y + 0.83, W, y + 0.83, '#ffebb523', 0.88);
      }
      for (let i = 0; i < GRAIN_SPECKS; i++) {
        const x = r() * W;
        const y = 4 + 450 * r();
        pen.fleck(x, y, 0.54 + r() * 1.4, 0.54 + r(), r() > 0.48 ? '#ffedc22d' : '#0808192c');
      }
    }, 'free'),
  );
}

let grainCache: Node[] | null = null;
/** The grain is the same on every cloth: drawn once, and its long paths parsed once. */
function grainNodes(): Node[] {
  if (!grainCache) {
    const pen = new Pen('cloth', CLOTH_COARSE);
    pen.alpha(0.53, () => grain(pen));
    grainCache = pen.root.items;
  }
  return grainCache;
}

/**
 * The tapestry for one book through one seal: bare warp, the dyed plate
 * revealed only through the woven band intervals, the seams at an unwoven
 * edge, border, counting diamonds and grain.
 */
export function clothScene(art: BookArt, snapshot: WeaveSnapshot): Scene {
  const pen = new Pen('cloth', CLOTH_COARSE);
  const bands = bandMasks(art, snapshot, pen);
  const layers = dyeMasks(art, snapshot, pen);
  // S07: every pause is placed first; those on the terrace are woven inside the plate.
  const plan = snapshot.repairs?.length ? planRepairs(art, snapshot, bands) : [];
  const inlays = plan.length ? terraceInlays(art, plan, pen) : null;
  const dyes = art.dyes ?? COAST_DYES;
  const base = art.dye ?? 'dawn';
  warp(pen);
  const woven = bands.map((b) => b.d).join('');
  const area = () => pen.path().rect(0, Y0, W, Y1 - Y0);
  const chaptersWoven = new Set(bands.map((b) => b.chapter));
  const wovenChapter = (chapter: number) => chaptersWoven.has(chapter);
  if (woven && (!layers || layers.length === 1)) {
    // One light: the plate as it always was, recoloured if the light isn't its own.
    const light = layers?.[0].dye ?? base;
    const tint = dyeMap(dyes, base, light);
    pen.clip(woven, () => pen.clip(area(), () => pen.dyed(tint, '', () => pen.inlaid(inlays, () => art.plate(pen, wovenChapter, light))), 'plate'), 'woven');
  } else if (woven && layers) {
    // S06: several lights. The same plate, once per light, each under the mask
    // of the threads sealed in it; placement facts come from the first pass only.
    // Drawing the plate is the slow part, so it is drawn once, in the art's own
    // dyes (and its sky once more where the light changes it), then recoloured
    // for each light, less what can't show through that light's bands (speed:
    // device pass 8, j-mixed). Paths that stay are the same strings, so the
    // renderer parses each once for every light.
    const first = layers[0].dye;
    const ns = `${first}:`;
    const at = pen.root.items.length;
    pen.clip(area(), () => pen.dyed(null, ns, () => pen.inlaid(inlays, () => art.plate(pen, wovenChapter, first))), `plate/${first}`);
    const plate = pen.root.items.splice(at)[0] as Group;
    const skies = new Map<string, Node[] | null>([[art.sky?.of(first) ?? '', null]]);
    for (const { dye, d } of layers) {
      const sky = art.sky?.of(dye) ?? '';
      if (!skies.has(sky)) {
        const own = new Pen('sky', CLOTH_COARSE);
        own.dyed(null, ns, () => art.sky!.draw(own, dye));
        skies.set(sky, own.root.items);
      }
      const other = skies.get(sky);
      const whole = other ? { ...plate, items: plate.items.flatMap((n) => (n.id === `${ns}sky` ? other : [n])) } : plate;
      const rename = (id: string) =>
        id.startsWith(ns) ? `${dye}:${id.slice(ns.length)}` : id.replace(`plate/${first}`, `plate/${dye}`);
      const shown = visible(whole, slabs(outlinesOf(d))) ?? { ...whole, items: [] };
      pen.root.items.push({ kind: 'group', id: `woven/${dye}`, clip: d, items: [redyed(shown, dyeMap(dyes, base, dye), rename)] });
    }
  } else {
    // Bare warp: the plate's geometry still exists for placement, never its paint.
    const ghost = new Pen('ghost', CLOTH_COARSE);
    art.plate(ghost);
    pen.supports.push(...ghost.supports);
    pen.protectedAreas.push(...ghost.protectedAreas);
    pen.occluders.push(...ghost.occluders);
  }
  const lit = litRuns(art, snapshot);
  // The study's order (loom.js fabricFor, then draw): the plate and its linen, the chosen
  // details (applyDetailsToScene lays them here), the rereads, each seal's hour, the paleness of a return.
  const repairs = plan.length ? bandLinen(pen, art, bands, plan) : [];
  const repeats = snapshot.repeats?.length ? rereads(pen, art, snapshot, bands, repairs) : [];
  sealWash(pen, art, lit);
  if (snapshot.fades?.length) returnFades(pen, art, snapshot);
  pen.layer('seams', () => {
    const byBand = new Map(bands.map((b) => [b.band, b]));
    joins(pen, art, lit);
    for (const b of bands) {
      if (b.band >= art.chapters) continue;
      const open = subtract(b.intervals, byBand.get(b.band + 1)?.intervals ?? []);
      for (const [x0, x1] of open) {
        const edge = pen.trace((x) => boundary(art, b.band, x), 2, x0 <= 0 ? -2 : x0, x1 >= W ? W + 2 : x1);
        pen.draw(edge, null, SHADOW, 4.5);
        pen.draw(edge, null, PAPER, 2);
      }
    }
  });
  border(pen);
  pen.layer('count', () => {
    const done = new Set(bands.filter((b) => b.complete).map((b) => b.band));
    for (let i = 0; i < art.chapters; i++) {
      const x = (W * (i + 0.5)) / art.chapters;
      pen.diamond(x, 439, 17, 12, done.has(i + 1) ? '#ce7738' : SHADOW, PAPER, 2);
      pen.diamond(x, 439, 11, 8, SHADOW, IVORY, 1.5);
      if (done.has(i + 1)) pen.star(x, 439, 6.4, IVORY, 1);
      pen.protect(`count/${i + 1}`, pen.path().moveTo(x, 427).lineTo(x + 17, 439).lineTo(x, 451).lineTo(x - 17, 439).closePath());
    }
  });
  pen.root.items.push(...grainNodes());
  return {
    version: SCENE_VERSION,
    book: art.book,
    pass: 'cloth',
    width: W,
    height: H,
    root: pen.root,
    supports: pen.supports,
    protected: pen.protectedAreas,
    bands,
    ...(pen.occluders.length ? { occluders: pen.occluders } : {}),
    ...(layers ? { dyes: layers } : {}),
    ...(repairs.length ? { repairs } : {}),
    ...(repeats.length ? { repeats } : {}),
  };
}

// ---------------------------------------------------------------------------
// Deepened rereads and running embroidery (tapestry-art S08)

/** Maximum darkening wash alpha applied over intersecting reread fibres. */
export const MAX_REPEAT_WASH = 0.36;
/** loom.js fabricFor: a second reading is multiplied by this plum at 0.24. */
const REPEAT_WASH_COLOR = '#542469';
const REPEAT_SEAM_SHADOW = '#17214699';
const REPEAT_GOLD = '#ffcc6a';

/**
 * Capped wash alpha for a bounded repeat count: the study's 0.24 for a second
 * reading, a little deeper for each after it, never past the cap, and zero
 * when there is no intersection.
 */
export function repeatWashAlpha(count: number): number {
  if (!(count > 0)) return 0;
  return Math.min(MAX_REPEAT_WASH, 0.18 + 0.06 * Math.min(3, Math.floor(count)));
}

/**
 * The ornaments of every band's seam, bottom up, as the study sets them
 * (loom.js embroidery): one run of numbers for the whole panel, so a stop never
 * moves when more of its band is read again.
 */
function embroideryStops(chapters: number): { x: number; k: number }[][] {
  const r = seed(chapters * 223);
  return Array.from({ length: chapters }, () => {
    const stops: { x: number; k: number }[] = [];
    for (let x = 21 + r() * 36; x < 750; x += 54) stops.push({ x, k: 0.6 + r() * 0.37 });
    return stops;
  });
}

/**
 * Darken only intersecting fibres with a capped wash, and add running
 * embroidery with small gold ornaments along the actual curved seam of each
 * repeated interval. Both lie over the whole picture, sun, cottage and boughs
 * included, as in the study (loom.js fabricFor); only the undyed linen of the
 * days away stays clear of them.
 */
function rereads(
  pen: Pen,
  art: BookArt,
  snapshot: WeaveSnapshot,
  bands: BandMask[],
  repairs: SceneRepair[],
): SceneRepeat[] {
  const first = art.first ?? 1;
  const onPanel = (chapter: number) => chapter >= first && chapter < first + art.chapters;
  const chapterByNum = new Map(snapshot.chapters.map((c) => [c.chapter, c]));
  const masks = new Map(bands.map((b) => [b.chapter, b]));
  const dyes = (art.dyes ?? COAST_DYES)[art.dye ?? 'dawn'];
  const exclude = repairs.map((p) => p.d).join('') || undefined;
  // An ornament is taller than its seam is deep: it may lie over the band above, but only on woven cloth.
  const woven = bands.map((b) => b.d).join('');
  const stops = embroideryStops(art.chapters);
  const out: SceneRepeat[] = [];

  pen.layer('repeats', () => {
    for (const rep of snapshot.repeats ?? []) {
      if (!onPanel(rep.chapter) || !masks.has(rep.chapter) || rep.verses.length === 0) continue;
      const ch = chapterByNum.get(rep.chapter);
      if (!ch) continue;
      const coveredSet = new Set(ch.covered);
      const countByVerse = new Map<number, number>();
      rep.verses.forEach((v, i) => {
        if (coveredSet.has(v)) {
          const c = Math.max(1, Math.min(3, Math.floor(rep.counts[i] ?? rep.count)));
          countByVerse.set(v, c);
        }
      });
      if (countByVerse.size === 0) continue;

      const band = rep.chapter - first + 1;
      const activeVerses = ch.verseIds.filter((v) => countByVerse.has(v));
      const allIntervals = intervalsOf({ ...ch, covered: activeVerses });
      if (allIntervals.length === 0) continue;
      const fullD = allIntervals.map(([x0, x1]) => bandPolygon(pen, art, band, x0, x1)).join('');
      const maxCount = Math.max(...countByVerse.values());
      const washAlpha = repeatWashAlpha(maxCount);

      // Partition wash by exact bounded depth so overlapping intervals never stack darker than the cap.
      const depths = [...new Set(countByVerse.values())].sort((a, b) => a - b);
      for (const depth of depths) {
        const levelVerses = activeVerses.filter((v) => countByVerse.get(v) === depth);
        const levelD = intervalsOf({ ...ch, covered: levelVerses })
          .map(([x0, x1]) => bandPolygon(pen, art, band, x0, x1))
          .join('');
        if (!levelD) continue;
        const alpha = repeatWashAlpha(depth);
        pen.clip(
          levelD,
          () => pen.multiply(() => pen.alpha(alpha, () => pen.rect(0, Y0, W, Y1 - Y0, REPEAT_WASH_COLOR))),
          `repeat/wash/${rep.chapter}/${depth}`,
          exclude,
        );
      }

      // Running embroidery along the actual curved seam of each intersecting run,
      // kept inside the woven area and off the linen.
      const seamY = (x: number) => boundary(art, band, x) + 5;
      pen.clip(
        woven,
        () => {
          for (const [x0, x1] of allIntervals) {
            const a = x0 <= 0 ? -2 : x0;
            const b = x1 >= W ? W + 2 : x1;
            const seam = pen.trace(seamY, 2, a, b);
            pen.draw(seam, null, REPEAT_SEAM_SHADOW, 3.6);
            pen.draw(seam, null, IVORY, 2.3, [5, 3, 0]);
            if (x1 - x0 < 16) continue;
            const here = stops[band - 1].filter(({ x }) => (x0 <= 0 || x >= x0 + 12) && (x1 >= W || x <= x1 - 12));
            pen.loose(() => {
              for (const { x, k } of here.length ? here : [{ x: (x0 + x1) / 2, k: 0.6 }]) {
                pen.place(x, seamY(x), k, 0, () => {
                  pen.diamond(0, 0, 11, 8, dyes[4], REPEAT_GOLD, 2);
                  pen.star(0, 0, 6, PAPER);
                });
              }
            });
          }
        },
        `repeat/embroidery/${rep.chapter}`,
        exclude,
      );

      out.push({
        chapter: rep.chapter,
        band,
        intervals: allIntervals,
        count: maxCount,
        washAlpha,
        d: fullD,
        previous: rep.previous,
      });
    }
  });

  return out;
}

// ---------------------------------------------------------------------------
// The days away (tapestry-art S07)

const LINEN_PALE = '#f6db9f';
/** The narrowest woven run a repair may span: shorter runs can't show a pick. */
const MIN_REPAIR_RUN = 12;
/** A repair laid along a band is a bounded patch, never the band's whole width: a day 96 units wide, a week 192. */
export function repairSpan(picks: number): number {
  return 96 + 16 * (Math.max(1, Math.min(7, picks)) - 1);
}
/** Where a patch may start along its run, every this many units. */
const REPAIR_STEP = 8;

/**
 * The bounded windows a patch of `span` may take on the run [x0, x1], ordered
 * from the run's centre outward (left first on a tie): the sample order that
 * breaks the last tie. A run no wider than the span is one window, the run.
 */
export function repairWindows(x0: number, x1: number, span: number): [number, number][] {
  if (x1 - x0 <= span) return [[x0, x1]];
  const starts: number[] = [];
  for (let s = x0; s < x1 - span; s += REPAIR_STEP) starts.push(q16(s));
  starts.push(q16(x1 - span));
  const mid = (x0 + x1 - span) / 2;
  return starts
    .map((s, i) => ({ s, i }))
    .sort((p, q) => Math.abs(p.s - mid) - Math.abs(q.s - mid) || p.i - q.i)
    .map(({ s }) => [s, q16(s + span)]);
}
/** The wash a returning band is woven under, paler at first. */
const UNDYED = '#ffebbc';

/** Seed of one repair: its first missed day, never a time or a random draw. */
function repairSeed(id: string): number {
  return hash(`${SCENE_VERSION}|repair|${id}`) % 100_000;
}

/** One pause, placed before anything is drawn: on its terrace (in the plate) or along its band (over it). */
interface PlannedRepair {
  repair: WovenRepair;
  id: string;
  picks: number;
  where:
    | { kind: 'terrace'; strip: number; runs: [number, number][]; shown: [number, number][]; a: number; b: number }
    | { kind: 'band'; chapter: number; band: number; x0: number; x1: number; a: number; b: number };
  boxes: readonly Box[];
  /** Filled in when it is laid (the first light that weaves it). */
  laid?: { d: string; bounds: Box };
}

/** How finely a terrace is sampled for woven, hidden and reserved ground, and the columns a repair holds. */
const TERRACE_COLUMN = 8;
/** A terrace repair shows at least this much of its strip, or tries the next. */
const MIN_TERRACE_RUN = 48;

/**
 * Where each pause lies, in order, each holding its reservation so a later one
 * routes around an earlier one and never moves it. With a terrace (loom.js):
 * the study's field strip first, across all of it that is woven through this
 * seal, leaving out what lies under the river and what an earlier repair or a
 * held detail reserves; then the next strip. Otherwise, or when no strip has
 * room, a bounded window along the band of one of the repair's sites. A pause
 * that finds no room is omitted from the picture (its dates stay in the history).
 */
function planRepairs(art: BookArt, snapshot: WeaveSnapshot, bands: BandMask[]): PlannedRepair[] {
  const first = art.first ?? 1;
  const onPanel = (chapter: number) => chapter >= first && chapter < first + art.chapters;
  const verseIds = new Map(snapshot.chapters.map((c) => [c.chapter, c]));
  const masks = new Map(bands.map((b) => [b.chapter, b]));
  const byBand = new Map(bands.map((b) => [b.band, b]));
  const top = (band: number) => (x: number) => boundary(art, band, x);
  const foot = (band: number) => (x: number) => (band === 1 ? Y1 : boundary(art, band - 1, x));
  const runsOf = (chapter: number, verses: readonly number[]): [number, number][] => {
    const c = verseIds.get(chapter);
    if (!c) return [];
    const covered = new Set(c.covered);
    return intervalsOf({ ...c, covered: verses.filter((v) => covered.has(v)) });
  };
  /** Whether [x0, x1] × [y0, y1] is all woven cloth: every band it reaches holds the whole column. */
  const woven = (x0: number, x1: number, y0: number, y1: number) => {
    if (!(y0 < Y1 - 2)) return false;
    const xm = (x0 + x1) / 2;
    for (let k = 1; k <= art.chapters; k++) {
      if (!(boundary(art, k, xm) < Math.min(y1, Y1) && y0 < boundary(art, k - 1, xm))) continue;
      const b = byBand.get(k);
      if (!b || !b.intervals.some(([u, v]) => u <= x0 && x1 <= v)) return false;
    }
    return true;
  };
  const terrace = art.terrace;
  const strips = terrace ? terrace.strips.filter((j) => j >= 0) : [];
  const edges = (j: number) => ({ top: terrace!.surface(j), foot: terrace!.surface(j + 1) });

  const reserved: Reservation[] = [];
  /** The strip each earlier terrace repair lies on: the strip's own edge parts it from linen on the next. */
  const stripOf = new Map<string, number>();
  const out: PlannedRepair[] = [];
  for (const repair of snapshot.repairs ?? []) {
    const picks = picksFor(repair.days);
    const id = repair.from;
    // Verse details never bend linen (they stitch over it): only earlier linen is kept out of.
    const room = reserved;
    /** What a repair on strip j must keep out of: everything but the linen of the other strips. */
    const roomOn = (j: number) => room.filter((r) => (stripOf.get(r.id) ?? j) === j);

    type Where = PlannedRepair['where'];
    /** Each strip's candidates, in order of preference, with the room they must keep out of. */
    const onTerrace = (lanes: [number, number][], rank: number) => {
      const byStrip: { room: Reservation[]; candidates: Candidate<Where>[] }[] = [];
      // A pause belongs to this panel through one of its sites, woven here; then it takes the panel's terrace.
      if (!terrace || !repair.sites.some((site) => onPanel(site.chapter) && masks.has(site.chapter))) return byStrip;
      strips.forEach((j, s) => {
        const { top: upper, foot: lower } = edges(j);
        const here = roomOn(j);
        const blocked = (box: Box) => here.some((r) => r.boxes.some((q) => box.x0 < q.x1 && q.x0 < box.x1 && box.y0 < q.y1 && q.y0 < box.y1));
        const candidates: Candidate<Where>[] = [];
        lanes.forEach(([a, b], l) => {
          const weft = weftOf({ top: upper, foot: lower });
          // Woven and unreserved: where the linen is drawn (on under the river, as in the study).
          // Shown: the same, less what the river hides: its undyed mask, hit region and reservation.
          const lay: boolean[] = [];
          const show: boolean[] = [];
          for (let x = 0; x + TERRACE_COLUMN <= W; x += TERRACE_COLUMN) {
            const x1 = x + TERRACE_COLUMN;
            const col = linenBounds({ top: upper, foot: lower, x0: x, x1, a, b });
            const xm = x + TERRACE_COLUMN / 2;
            const ok = woven(x, x1, col.y0, col.y1) && !blocked(clampBox(col));
            lay.push(ok);
            show.push(ok && !terrace.hidden?.(xm, weft(xm, (a + b) / 2)));
          }
          const runsOfColumns = (on: boolean[]) => {
            const found: [number, number][] = [];
            let start = -1;
            for (let i = 0; i <= on.length; i++) {
              if (on[i] && start < 0) start = i;
              if (!on[i] && start >= 0) {
                if ((i - start) * TERRACE_COLUMN >= MIN_REPAIR_RUN) found.push([start * TERRACE_COLUMN, i * TERRACE_COLUMN]);
                start = -1;
              }
            }
            return found;
          };
          const shown = runsOfColumns(show);
          if (shown.reduce((n, [u, v]) => n + v - u, 0) < MIN_TERRACE_RUN) return;
          const runs = runsOfColumns(lay);
          const boxes = shown.flatMap(([x0, x1]) => linenColumns({ top: upper, foot: lower, x0, x1, a, b }, TERRACE_COLUMN).map(clampBox));
          candidates.push({ id: `t${rank}/${s}/${l}`, boxes, quality: rank * 100 + s * 10 + l, data: { kind: 'terrace', strip: j, runs, shown, a, b } });
        });
        byStrip.push({ room: here, candidates });
      });
      return byStrip;
    };
    const firstFit = (strips: { room: Reservation[]; candidates: Candidate<Where>[] }[], future: readonly FutureSubject[]) => {
      for (const { room, candidates } of strips) {
        const placed = choose(candidates, room, future);
        if (placed) return placed;
      }
      return null;
    };
    const alongBands = (lanes: [number, number][], rank: number) => {
      const candidates: Candidate<Where>[] = [];
      repair.sites.forEach((site, s) => {
        if (!onPanel(site.chapter) || !masks.has(site.chapter)) return;
        const band = site.chapter - first + 1;
        const runs = runsOf(site.chapter, site.verses).filter(([x0, x1]) => x1 - x0 >= MIN_REPAIR_RUN);
        if (runs.length === 0) return;
        // The longest run of the site, the leftmost on a tie; the patch is a bounded window of it.
        const [r0, r1] = runs.reduce((best, r) => (r[1] - r[0] > best[1] - best[0] ? r : best));
        const windows = repairWindows(r0, r1, repairSpan(picks));
        lanes.forEach(([a, b], l) => {
          windows.forEach(([x0, x1], w) => {
            const boxes = linenColumns({ top: top(band), foot: foot(band), x0, x1, a, b });
            const sample = String(w).padStart(3, '0');
            candidates.push({ id: `${s}/${l}/${sample}`, boxes, quality: rank * 100 + s * 10 + l, data: { kind: 'band', chapter: site.chapter, band, x0, x1, a, b } });
          });
        });
      });
      return candidates;
    };
    // On the terrace, routed around earlier linen. Without a terrace, or with none left: a bounded
    // window of the band, the one leaving the most verse-detail sites open (Room for later chapters).
    const future = art.detailSites ?? [];
    const placed =
      (terrace ? firstFit(onTerrace(lanesFor(picks), 0), future) : null) ??
      choose(alongBands(lanesFor(picks), 0), room, future);
    if (!placed) continue;
    reserved.push({ id, boxes: placed.reserved });
    if (placed.data.kind === 'terrace') stripOf.set(id, placed.data.strip);
    out.push({ repair, id, picks, where: placed.data, boxes: placed.boxes });
  }
  return out;
}

/** A box kept on the woven cloth (a terrace may run on below the hem, where nothing shows). */
function clampBox(b: Box): Box {
  return { x0: b.x0, y0: Math.max(Y0, b.y0), x1: b.x1, y1: Math.min(Y1, b.y1) };
}

/** A strip's undyed outline and bounds over `runs`, traced without drawing (what the river leaves in view). */
function linenMask(pen: Pen, spec: Parameters<typeof layLinen>[1]): { d: string; bounds: Box } {
  const weft = weftOf(spec);
  let d = '';
  for (const [x0, x1] of spec.runs) {
    const cloth = pen.trace((x) => weft(x, spec.a), 1, x0, x1);
    for (let x = Math.floor(x1); x > x0; x--) cloth.lineTo(x, weft(x, spec.b));
    d += cloth.lineTo(x0, weft(x0, spec.b)).closePath().d;
  }
  const bounds = union(spec.runs.map(([x0, x1]) => linenBounds({ top: spec.top, foot: spec.foot, a: spec.a, b: spec.b, x0, x1 })));
  return { d, bounds: clampBox(bounds) };
}

/** The linen's colours on this art (loom.js terrace): the field it lies in, its ink and its edge. */
function linenPaint(art: BookArt) {
  const dyes = (art.dyes ?? COAST_DYES)[art.dye ?? 'dawn'];
  if (art.book === 'ecclesiastes') return { ground: dyes[4], ink: '#101635', pale: '#a6b6de' };
  return { ground: dyes[5], ink: dyes[4], pale: LINEN_PALE };
}

/**
 * The plate's inlays for the repairs that lie on its terrace: each strip lays
 * its repairs, in order, right after the plate draws it.
 */
function terraceInlays(art: BookArt, plan: readonly PlannedRepair[], pen: Pen): Map<string, () => void> | null {
  const byStrip = new Map<number, PlannedRepair[]>();
  for (const p of plan) if (p.where.kind === 'terrace') byStrip.set(p.where.strip, [...(byStrip.get(p.where.strip) ?? []), p]);
  if (byStrip.size === 0 || !art.terrace) return null;
  const paint = linenPaint(art);
  const inlays = new Map<string, () => void>();
  for (const [j, list] of byStrip) {
    const top = art.terrace.surface(j);
    const foot = art.terrace.surface(j + 1);
    inlays.set(`terrace/${j}`, () => {
      for (const p of list) {
        if (p.where.kind !== 'terrace') continue;
        const { runs, shown, a, b } = p.where;
        const spec = { id: p.id, picks: p.picks, open: p.repair.open, runs, top, foot, a, b, seed: repairSeed(p.id), ...paint };
        const laid = layLinen(pen, spec);
        p.laid ??= JSON.stringify(shown) === JSON.stringify(runs) ? { d: laid.d, bounds: clampBox(laid.bounds) } : linenMask(pen, { ...spec, runs: shown });
      }
    });
  }
  return inlays;
}

/** The pale bands of a return: over the picture, its details and its rereads, under the seams. */
function returnFades(pen: Pen, art: BookArt, snapshot: WeaveSnapshot) {
  const first = art.first ?? 1;
  const verseIds = new Map(snapshot.chapters.map((c) => [c.chapter, c]));
  (snapshot.fades ?? []).forEach((fade, i) => {
    const c = verseIds.get(fade.chapter);
    if (!c || fade.chapter < first || fade.chapter >= first + art.chapters || !(fade.alpha > 0)) return;
    const covered = new Set(c.covered);
    const d = intervalsOf({ ...c, covered: fade.verses.filter((v) => covered.has(v)) })
      .map(([x0, x1]) => bandPolygon(pen, art, fade.chapter - first + 1, x0, x1))
      .join('');
    if (d) pen.clip(d, () => pen.alpha(fade.alpha, () => pen.rect(0, Y0, W, Y1 - Y0, UNDYED)), `fade/${i}`);
  });
}

/**
 * The linen of each pause along a band, over the woven plate and under the
 * details (terrace linen is already in the plate). Protected shapes and nearer
 * foliage are cut out of a band's strip, so the sun, buildings and boughs stay
 * whole.
 */
function bandLinen(pen: Pen, art: BookArt, bands: BandMask[], plan: readonly PlannedRepair[]): SceneRepair[] {
  const first = art.first ?? 1;
  const masks = new Map(bands.map((b) => [b.chapter, b]));
  const top = (band: number) => (x: number) => boundary(art, band, x);
  const foot = (band: number) => (x: number) => (band === 1 ? Y1 : boundary(art, band - 1, x));

  const exclude = [...pen.protectedAreas, ...pen.occluders].map((p) => p.d).join('') || undefined;
  const paint = linenPaint(art);
  const out: SceneRepair[] = [];
  for (const p of plan) {
    const { repair, id, picks } = p;
    let chapter: number;
    let band: number;
    let laid: { d: string; bounds: Box };
    if (p.where.kind === 'band') {
      const { x0, x1, a, b } = p.where;
      ({ chapter, band } = p.where);
      const bandNo = band;
      laid = { d: '', bounds: union(p.boxes) };
      pen.clip(
        masks.get(chapter)!.d,
        () => {
          laid = layLinen(pen, { id, picks, open: repair.open, runs: [[x0, x1]], top: top(bandNo), foot: foot(bandNo), a, b, seed: repairSeed(id), ...paint });
        },
        `linen/${id}`,
        exclude,
      );
    } else {
      laid = p.laid ?? { d: '', bounds: union(p.boxes) };
      // The band holding the middle of its longest run: where the dates are told.
      const [r0, r1] = p.where.runs.reduce((best, r) => (r[1] - r[0] > best[1] - best[0] ? r : best));
      const xm = (r0 + r1) / 2;
      const weft = weftOf({ top: art.terrace!.surface(p.where.strip), foot: art.terrace!.surface(p.where.strip + 1) });
      const ym = Math.min(Y1, weft(xm, (p.where.a + p.where.b) / 2));
      band = 1;
      while (band < art.chapters && boundary(art, band, xm) > ym) band++;
      chapter = first + band - 1;
    }
    out.push({ id, from: repair.from, to: repair.to, days: repair.days, picks, open: repair.open, chapter, band, d: laid.d, bounds: laid.bounds, boxes: p.boxes });
  }
  return out;
}

/** The fixed ink impression of the whole landscape (Read crops it per chapter). */
export function inkScene(art: BookArt): Scene {
  const pen = new Pen('ink', INK_COARSE);
  pen.rect(0, 0, W, H, '@ground');
  art.ink(pen);
  return {
    version: SCENE_VERSION,
    book: art.book,
    pass: 'ink',
    width: W,
    height: H,
    root: pen.root,
    supports: pen.supports,
    protected: pen.protectedAreas,
    bands: [],
    ...(pen.occluders.length ? { occluders: pen.occluders } : {}),
  };
}

/** A chapter's Read window [x, y, width, height] in logical units, at the header's 760:292. */
export function viewFor(art: BookArt, chapter: number): [number, number, number, number] {
  const i = Math.min(Math.max(1, Math.floor(chapter)), art.views.length) - 1;
  const [left, top, span] = art.views[i];
  return [left, top, span, q16(span * HEADER_RATIO)];
}

// ---------------------------------------------------------------------------
// Panels (tapestry-art S04): a book hangs in panels of at most twenty chapters.

/** The most chapters one panel holds. */
export const PANEL_CHAPTERS = 20;

/** The 0-based panel a chapter hangs on. */
export function panelOf(chapter: number): number {
  const c = Number.isFinite(chapter) ? Math.max(1, Math.floor(chapter)) : 1;
  return Math.floor((c - 1) / PANEL_CHAPTERS);
}

/** How many chapters panel `panel` of a `total`-chapter book holds (0 past the end). */
export function panelSize(total: number, panel: number): number {
  return Math.max(0, Math.min(PANEL_CHAPTERS, total - PANEL_CHAPTERS * panel));
}

/**
 * The fixed seed of one panel of one book for one scene version: never the
 * reading light, the date or the reading order.
 */
export function panelSeed(book: string, panel: number, version = SCENE_VERSION): number {
  return hash(`${version}|${book}|panel|${panel}`);
}

/**
 * Read's windows [left, top, width] for a panel of `chapters` bands: each
 * chapter frames its own band, swept across the panel by a fixed seed, never
 * so high that it holds only sky (every window reaches down to `horizon`)
 * and, given a `sky` limit (S05), never so low that it holds none (its top
 * stays at or above `sky(left, right)`); the last chapter pulls back to the
 * whole panel.
 */
export function panelViews(
  art: Pick<BookArt, 'chapters' | 'ripple'>,
  r: () => number,
  horizon: number,
  sky?: (x0: number, x1: number) => number,
): [number, number, number][] {
  const spans = [404, 468, 384, 520, 440];
  const phase = r();
  const out: [number, number, number][] = [];
  for (let c = 1; c <= art.chapters; c++) {
    if (c === art.chapters) {
      out.push([0, q16(Y1 - W * HEADER_RATIO), W]);
      break;
    }
    const span = spans[(c - 1) % spans.length];
    const h = q16(span * HEADER_RATIO);
    const left = q16((W - span) * ((phase + c * 0.618034) % 1));
    const cx = left + span / 2;
    const yc = (boundary(art, c - 1, cx) + boundary(art, c, cx)) / 2;
    let top = Math.min(Math.max(yc - h / 2, Y0, horizon - h), Y1 - h);
    if (sky) top = Math.max(Y0, Math.min(top, sky(left, left + span)));
    out.push([left, Math.floor(top * 16) / 16, span]);
  }
  return out;
}

/**
 * The identity of one drawn cloth (S06), for the renderer's picture cache:
 * scene version, surface, book, panel and every contribution's coverage and
 * light. The same history always maps to the same key; any change to it
 * (a new seal, a restore that brings another history) maps to another. The
 * picture is recorded in logical units and scaled when drawn, so the render
 * scale never needs a picture of its own.
 */
export function clothKey(s: WeaveSnapshot, chapter = 1, surface: 'journal' = 'journal'): string {
  const panel = panelOf(Math.min(Math.max(1, chapter), Math.max(1, s.chapterTotal)));
  return JSON.stringify([
    SCENE_VERSION,
    surface,
    s.book,
    s.chapterTotal,
    panel,
    s.chapters.map((c) => [c.chapter, c.verseIds.length, c.covered, c.light ?? null]),
    // S07: the days away, only when there are any (an unbroken history keeps its key).
    ...(s.repairs?.length || s.fades?.length ? [s.repairs ?? [], s.fades ?? []] : []),
    // S08: intersecting rereads, only when there are any (keeps keys stable without repeats).
    ...(s.repeats?.length ? [{ repeats: s.repeats }] : []),
  ]);
}

// ---------------------------------------------------------------------------
// Inspection helpers (tests, budgets)

export function drawsOf(node: Node): Draw[] {
  return node.kind === 'draw' ? [node] : node.items.flatMap(drawsOf);
}

export function groupsOf(node: Node): Group[] {
  return node.kind === 'draw' ? [] : [node, ...node.items.flatMap(groupsOf)];
}

/** Every coordinate pair of a path we emitted (absolute commands only). */
export function pointsOf(d: string): [number, number][] {
  const out: [number, number][] = [];
  for (const seg of d.split(/(?=[MLQCAZhv])/)) {
    const c = seg[0];
    // Relative h/v only ever follow a fleck's absolute M (grain).
    if (c === 'Z' || c === 'h' || c === 'v' || !c) continue;
    const n = seg.slice(1).trim().split(/[\s,]+/).map(Number);
    if (c === 'A') out.push([n[5], n[6]]);
    else for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
  }
  return out;
}

export function boundsOf(d: string): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pointsOf(d)) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

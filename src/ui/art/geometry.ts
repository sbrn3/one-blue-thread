import { bindingFor, plateOf, type EmblemTheme, type Plate, type SceneId } from './registry';

// The edition's engravings and bindings as pure path data (docs/plans/
// interface-audit, S03), ported from the edition mockup's landscape, relief
// cut (riverPrint), emblemFor, jacket, wovenMark and threadPrint.
//
// The port builds a small tree of paths and groups exactly as the mockup
// does, then flattens it: every group transform is applied to the coordinates,
// paints are kept as roles (ink, paper, sun ...) that the renderer maps to the
// light or the cloth, and like strokes inside a layer are merged into one path.
// So a landscape is a few hundred paths rather than thousands of elements, the
// geometry never depends on the light, and nothing here touches XML, CSS
// filters, the network or Math.random (every scatter uses the mockup's seeded
// generator, below).

// ---------------------------------------------------------------- primitives

/** The mockup's seeded generator (an LCG), ported exactly. */
export function seed(n: number): () => number {
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}

const { sin, cos, PI: pi } = Math;
const rnd = (x: number) => Math.round(x * 10) / 10;

/**
 * A paint role. `ink` is the etching, `paper` the ground it is cut into,
 * `sun` the horizon colour, `shade` and `shine` the cover's spine light. Any
 * other value is a fixed textile colour.
 */
export type Paint = 'none' | 'ink' | 'paper' | 'sun' | 'shade' | 'shine' | `#${string}`;
type Source = Paint | 'current';

interface Style {
  fill?: Source;
  stroke?: Source;
  width?: number;
  opacity?: number;
  dash?: number[];
  /** What `current` means inside the group. */
  color?: Source;
}

type Matrix = [number, number, number, number, number, number];
const ID: Matrix = [1, 0, 0, 1, 0, 0];
const mul = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const tr = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y];
const sc = (x: number, y = x): Matrix => [x, 0, 0, y, 0, 0];
function rot(deg: number, cx = 0, cy = 0): Matrix {
  const a = (deg * pi) / 180;
  const r: Matrix = [cos(a), sin(a), -sin(a), cos(a), 0, 0];
  return cx || cy ? mul(mul(tr(cx, cy), r), tr(-cx, -cy)) : r;
}
/** SVG's "A B C": the rightmost applies first. */
const chain = (...ms: Matrix[]): Matrix => ms.reduce(mul, ID);

type Node =
  | { d: string; s: Style }
  | { kids: Node[]; t?: Matrix; s?: Style; layer?: string };
type Ink = Node[];

const cat = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
const each = (n: number, f: (i: number) => Ink): Ink => Array.from({ length: n }, (_, i) => f(i)).flat();
const path = (d: string, s: Style = {}): Ink => [{ d, s }];
const circleD = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const circ = (x: number, y: number, r: number, s: Style = {}) => path(circleD(x, y, r), s);
const group = (kids: Ink, t?: Matrix, s?: Style): Ink => [{ kids, t, s }];
const layer = (name: string, kids: Ink, s?: Style): Ink => [{ kids, s, layer: name }];
const details = (body: Ink, x: number, y: number, scale: number, r = 0) =>
  group(body, chain(tr(x, y), rot(r), sc(scale)));
const rotated = (n: number, f: (i: number) => Ink) => each(n, (i) => group(f(i), rot((360 * i) / n)));
const line = (x: number, y: number, u: number, v: number) => 'M' + x + ' ' + y + 'L' + u + ' ' + v;
const points = (n: number, f: (i: number) => number[]) =>
  cat(n, (i) => (i ? 'L' : 'M') + f(i).map(rnd).join(' '));

function star(x: number, y: number, r: number): Ink {
  return path(
    `M${x - r} ${y}q${r} 0 ${r} ${-r * 1.5}q0 ${r * 1.5} ${r} ${r * 1.5}q-${r} 0 -${r} ${r * 1.5}q0 -${r * 1.5} -${r} -${r * 1.5}`,
    { fill: 'current', stroke: 'none' },
  );
}

const stroke = (d: string, w = 0.75, a = 1, fill: Source = 'none', c: Source = 'ink'): Ink =>
  path(d, { fill, stroke: c, opacity: a, width: w });

// ------------------------------------------------------------ path transform

const TOKEN = /([MmLlHhVvCcSsQqTtAaZz])|([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g;
const ARITY: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

function fmt(n: number): string {
  const r = Math.round(n * 100) / 100;
  return String(r === 0 ? 0 : r);
}

/** Rewrites path data in absolute coordinates under an affine transform. */
function transformPath(d: string, m: Matrix): string {
  const tokens = d.match(TOKEN) ?? [];
  if (d.replace(TOKEN, '').replace(/[\s,]/g, '') !== '') throw new Error(`Unreadable path data: ${d.slice(0, 60)}`);
  const X = (x: number, y: number) => m[0] * x + m[2] * y + m[4];
  const Y = (x: number, y: number) => m[1] * x + m[3] * y + m[5];
  const det = m[0] * m[3] - m[1] * m[2];
  const k = Math.sqrt(Math.abs(det));
  const turn = (Math.atan2(m[1], m[0]) * 180) / pi;
  let out = '';
  const emit = (c: string, nums: number[]) => {
    out += c;
    nums.forEach((n, i) => {
      const s = fmt(n);
      out += i === 0 || s.startsWith('-') ? s : ' ' + s;
    });
  };
  const pt = (x: number, y: number) => [X(x, y), Y(x, y)];
  let cx = 0, cy = 0, sx = 0, sy = 0;
  let cmd = '';
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (/[a-z]/i.test(t)) {
      cmd = t;
      i++;
      if (cmd === 'z' || cmd === 'Z') {
        out += 'Z';
        cx = sx;
        cy = sy;
        continue;
      }
    } else if (!cmd) throw new Error('Path data starts without a command');
    const lower = cmd.toLowerCase();
    const n = ARITY[lower];
    const v = tokens.slice(i, i + n).map(Number);
    if (v.length < n || v.some((x) => !Number.isFinite(x))) throw new Error(`Bad ${cmd} in ${d.slice(0, 60)}`);
    i += n;
    const rel = cmd !== cmd.toUpperCase();
    const ox = rel ? cx : 0, oy = rel ? cy : 0;
    switch (lower) {
      case 'm':
        cx = v[0] + ox; cy = v[1] + oy; sx = cx; sy = cy;
        emit('M', pt(cx, cy));
        cmd = rel ? 'l' : 'L'; // further pairs are lines
        break;
      case 'l':
        cx = v[0] + ox; cy = v[1] + oy;
        emit('L', pt(cx, cy));
        break;
      case 'h':
        cx = v[0] + (rel ? cx : 0);
        emit('L', pt(cx, cy));
        break;
      case 'v':
        cy = v[0] + (rel ? cy : 0);
        emit('L', pt(cx, cy));
        break;
      case 'c': {
        const p = [v[0] + ox, v[1] + oy, v[2] + ox, v[3] + oy, v[4] + ox, v[5] + oy];
        emit('C', [...pt(p[0], p[1]), ...pt(p[2], p[3]), ...pt(p[4], p[5])]);
        cx = p[4]; cy = p[5];
        break;
      }
      case 's':
      case 'q': {
        const p = [v[0] + ox, v[1] + oy, v[2] + ox, v[3] + oy];
        emit(lower.toUpperCase(), [...pt(p[0], p[1]), ...pt(p[2], p[3])]);
        cx = p[2]; cy = p[3];
        break;
      }
      case 't':
        cx = v[0] + ox; cy = v[1] + oy;
        emit('T', pt(cx, cy));
        break;
      case 'a': {
        // The mockup's arcs are all circular and its transforms similarities,
        // so radii scale by k, the axis turns with the matrix and a mirror
        // reverses the sweep.
        cx = v[5] + ox; cy = v[6] + oy;
        const sweep = det < 0 ? 1 - v[4] : v[4];
        emit('A', [v[0] * k, v[1] * k, v[2] + turn, v[3], sweep, ...pt(cx, cy)]);
        break;
      }
    }
  }
  return out;
}

// ------------------------------------------------------------- flattening

export interface ArtPath {
  d: string;
  fill: Paint;
  stroke: Paint;
  width: number;
  opacity: number;
  dash?: number[];
}
export interface ArtLayer {
  /** Unique within the art: the layer names from the root, joined by "/". */
  key: string;
  name: string;
  items: ArtItem[];
}
export type ArtItem = ArtPath | ArtLayer;
export interface Art {
  viewBox: string;
  width: number;
  height: number;
  root: ArtLayer;
  pathCount: number;
}

export type Detail = 'full' | 'plain';

/**
 * Width over height of an engraving (390 × 134), so a page can reserve its box.
 * Read's header for James and Ecclesiastes has its own (families headerAspect).
 */
export const LANDSCAPE_ASPECT = 390 / 134;
/** The bookmark's gold thread (the mockup's wovenMark). */
export const MARK_GOLD = '#efce8a';

/**
 * The most paths any one piece of art may hold once merged (the densest
 * scene, Psalm 23's relief, has under 200). The loom keeps its own, separate
 * node budget (src/ui/loom.ts MAX_NODES).
 */
export const MAX_ART_PATHS = 400;

interface Ctx {
  m: Matrix;
  fill: Source;
  stroke: Source;
  width: number;
  color: Source;
}

const ROOT_CTX: Ctx = { m: ID, fill: 'none', stroke: 'none', width: 1, color: 'ink' };

function flatten(ink: Ink, viewBox: [number, number, number, number], detail: Detail = 'full'): Art {
  let pathCount = 0;
  const resolve = (p: Source, ctx: Ctx): Paint => (p === 'current' ? (ctx.color === 'current' ? 'ink' : ctx.color) : p);

  function build(name: string, key: string, nodes: Ink, ctx: Ctx): ArtLayer {
    const items: ArtItem[] = [];
    // Stroke-only paths between two filled shapes (or sub-layers) are merged
    // by style; a filled shape is a barrier, because it occludes what came
    // before it. Consecutive fills of one style merge too (stars, dots).
    let bucket = new Map<string, ArtPath>();
    let lastFill: { key: string; path: ArtPath } | null = null;
    const flush = () => {
      for (const p of bucket.values()) items.push(p);
      bucket = new Map();
    };
    const add = (p: ArtPath) => {
      const styleKey = [p.fill, p.stroke, p.width, p.opacity, p.dash?.join(' ') ?? ''].join('|');
      if (p.fill === 'none') {
        lastFill = null;
        const same = bucket.get(styleKey);
        if (same) same.d += p.d;
        else bucket.set(styleKey, p);
        return;
      }
      if (p.stroke === 'none' && p.fill !== 'paper' && lastFill?.key === styleKey) {
        lastFill.path.d += p.d;
        return;
      }
      flush();
      items.push(p);
      lastFill = { key: styleKey, path: p };
    };

    const visit = (node: Node, c: Ctx) => {
      if ('d' in node) {
        const s = node.s;
        const k = Math.sqrt(Math.abs(c.m[0] * c.m[3] - c.m[1] * c.m[2]));
        const fill = resolve(s.fill ?? c.fill, c);
        const strokePaint = resolve(s.stroke ?? c.stroke, c);
        if (fill === 'none' && strokePaint === 'none') return;
        const opacity = s.opacity ?? 1;
        if (detail === 'plain' && fill === 'none' && opacity < 0.5) return; // decorative hatching
        const p: ArtPath = {
          d: transformPath(node.d, c.m),
          fill,
          stroke: strokePaint,
          width: Math.round((s.width ?? c.width) * k * 1000) / 1000,
          opacity,
        };
        if (s.dash) p.dash = s.dash.map((x) => Math.round(x * k * 1000) / 1000);
        add(p);
        return;
      }
      const inner: Ctx = {
        m: node.t ? mul(c.m, node.t) : c.m,
        fill: node.s?.fill ?? c.fill,
        stroke: node.s?.stroke ?? c.stroke,
        width: node.s?.width ?? c.width,
        color: node.s?.color ?? c.color,
      };
      if (node.layer) {
        flush();
        lastFill = null;
        const childKey = key === 'root' ? node.layer : `${key}/${node.layer}`;
        items.push(build(node.layer, childKey, node.kids, inner));
        return;
      }
      for (const kid of node.kids) visit(kid, inner);
    };

    for (const n of nodes) visit(n, ctx);
    flush();
    pathCount += items.filter((it) => !('items' in it)).length;
    return { key, name, items };
  }

  const root = build('root', 'root', ink, ROOT_CTX);
  return { viewBox: viewBox.join(' '), width: viewBox[2], height: viewBox[3], root, pathCount };
}

// ---------------------------------------------------------------- motifs

function sprig(x: number, y: number, r: number, k = 1): Ink {
  const leaf = path('M0 0Q-6 -5 -3 -12Q3 -7 0 0ZM0 0l-2 -8');
  return group(
    [
      ...path('M0 0Q-7 -16 0 -34'),
      ...each(4, (i) => [
        ...group(leaf, chain(tr(i === 0 ? -1 : -2, -i * 7 - 1), rot(-36 + i * 4), sc(0.75))),
        ...group(leaf, chain(tr(-2, -i * 7 - 3), rot(56), sc(-0.75, 0.75))),
      ]),
      ...group(leaf, chain(tr(0, -33), rot(25), sc(0.85))),
    ],
    chain(tr(x, y), rot(r), sc(k)),
  );
}

function olive(): Ink {
  const R = seed(55);
  const twigs = [
    ...stroke('M-6 48Q4 21 -3 3L-21 -15 -7 -8 -12 -25 0 -9 12 -29 6 -10 34 -23 6 2Q-4 19 6 48Z', 1.35, 1, 'ink'),
    ...stroke('M0 46q-5 -29 1 -38M-2 30q4 -21 -3 -32', 0.9, 1, 'none', 'paper'),
  ];
  const canopy: Ink = [];
  const clusters: [number, number, number][] = [
    [-22, -16, 15], [0, -27, 19], [26, -19, 14], [6, -12, 15], [-31, -8, 11], [34, -11, 9], [-12, -8, 8],
  ];
  for (const [x, y, w] of clusters) {
    canopy.push(
      ...stroke(
        points(56, (i) => {
          const a = (i * pi) / 27.5, j = w * (0.84 + R() * 0.28);
          return [x + j * cos(a), y + j * sin(a) * 0.75];
        }),
        1, 1, 'paper',
      ),
    );
    canopy.push(
      ...each(54, (i) => {
        const a = R() * pi * 2, len = R() ** 0.5 * w * 0.9;
        return stroke(
          `M${rnd(x + len * cos(a))} ${rnd(y + len * sin(a) * 0.69)}l${i % 2 ? 1.9 : -2} ${i % 3 ? 1.2 : 2.6}`,
          i % 3 ? 1 : 1.4, 0.78,
        );
      }),
    );
  }
  return [...twigs, ...canopy];
}

function palm(): Ink {
  const frond = [
    ...stroke('M0 0q18 -12 38 10Q17 0 0 0Z', 1, 1, 'paper'),
    ...each(11, (i) => stroke(`M${4 + i * 2.8} ${-1 - i * 0.75 + i * i * 0.11}l-3 ${4 + i * 0.5}`, 1.2)),
  ];
  return [
    ...stroke('M-6 62Q4 26 -2 0H2Q9 26 0 63Z', 1.3, 1, 'ink'),
    ...each(10, (i) => stroke(`M${i < 6 ? 0 : -1} ${9 + 5 * i}l3 1`, 0.95, 0.84, 'none', 'paper')),
    ...each(7, (i) => group(frond, chain(rot(i * 42 - 212), sc(0.86 + 0.12 * (i % 2))))),
  ];
}

function wheat(): Ink {
  return [
    ...stroke('M0 51Q2 31 0 -26M-1 50Q1 30 -1 -22', 1.25, 1, 'paper'),
    ...each(7, (j) =>
      group(stroke('M0 0Q-10 -2 -8 -13Q1 -7 0 0ZM-2 -2l-5 -8 -2 -12', 1.25, 1, 'paper'), chain(tr(0, 16 - 6 * j), sc(j % 2 ? 1 : -1, 1))),
    ),
    ...stroke('M0 -24q-5 -6 0-17 6 9 0 17V-53', 1.25, 1, 'paper'),
  ];
}

function sail(): Ink {
  return [
    ...stroke(
      'M-50 0Q-8 7 53 -4L39 11Q8 20 -34 12ZM-43 5Q-6 11 45 1M0 3V-72L21 -65 0 -60M-4 -54Q-18 -20 -41 -4L-4 -1ZM5 -51Q45 -31 44 -9L5 -4Z',
      1.8, 1, 'paper',
    ),
    ...each(11, (i) =>
      stroke(`M${8 + i * 3} ${-45 + i * 2.8}q5 11 2 ${36 - i * 3.1}M-7 ${-44 + i * 3.7}l${-25 + i * 2.4} ${39 - i * 3.6}`, 0.84, 0.88),
    ),
    ...stroke('M-2 -72V2M-35 11l64 -3', 1.4),
  ];
}

function oilLamp(): Ink {
  const body = stroke(
    'M-42 -10Q-27 -8 -17 -4C19 -11 25 -4 25 6C26 26 -17 25 -25 10Q-33 -1 -42 -10ZM-17 18h31l4 5h-39ZM25 8Q45 -13 25 -17Q15 -18 15 -7L20 -5Q22 -17 29 -10Q33 -3 24 0Z',
    1.45, 1, 'paper',
  );
  const flame = stroke('M-39 -11C-51 -22 -38 -25 -42 -38C-27 -23 -32 -21 -39 -11ZM-38 -15q-5 -6 -2 -12', 1.5, 1, 'sun', 'sun');
  return [
    ...body,
    ...flame,
    ...stroke('M-32 -3q33 10 57 2M-24 7q22 9 49 0M-25 3q21 9 49 1', 1.2),
    ...each(10, (i) => stroke(`M${-20 + i * 4} 10l4 6`, 0.86, 0.85)),
    ...each(12, (i) => group(stroke('M-40 -44v-8', 0.94, 1, 'none', 'sun'), rot(i * 22 - 121, -40, -23))),
  ];
}

/** A book's emblem, centred on the origin (about ±50 units). */
function emblem(theme: EmblemTheme): Ink {
  const rays = rotated(48, (i) => path(`M0 -35V-${i % 2 ? 38 : 42}`, { width: 0.85 }));
  switch (theme) {
    case 'harp': {
      const arms = each(2, (i) =>
        group(
          [
            ...path('M0 31C-15 31-28 23-23 4S-15-17-24-26Q-31-35-22-35Q-18-35-19-31C-28-32-18-25-15-21C-6-5-29 13-9 20L0 22', { width: 1.6 }),
            ...path('M-23 -28C-7 -14 -34 11-14 23L-5 26M-4 27l-7-1'),
          ],
          sc(i ? 1 : -1, 1),
        ),
      );
      return [
        ...arms,
        ...path('M-18-15H18M-18-12H18M-12 34H12M-7 31v3M7 31v3'),
        ...each(7, (i) => path(`M${(i - 3) * 3.9} -15v${36 - 0.7 * Math.abs(3 - i)}`, { width: 0.82 })),
        ...circ(0, 26, 2),
        ...sprig(-8, 47, -48, 0.89),
        ...group(sprig(-8, 47, -48, 0.89), sc(-1, 1)),
        ...star(0, -40, 5), ...star(0, -57, 2.4), ...star(-9, -34, 1.7), ...star(9, -34, 1.7),
        ...path('M0 -49v-6M0-30v5'),
        ...each(2, (i) => group([...path('M-45 6q1-30 11-38M-40-9l4-4m-5-5-3-4m8-3 5-3'), ...star(-41, 14, 2.6)], sc(i ? -1 : 1, 1))),
      ];
    }
    case 'boat':
      return [
        ...path('M-32 10Q0 17 33 5L22 19H-21ZM-22 14Q3 20 29 9M0 10V-40l15 5L0-30M-3-29Q-14-7-29 5L-3 7ZM4-25Q25-8 27 2L4 6Z', { width: 1.6 }),
        ...each(7, (i) =>
          path(`M${6 + i * 2.7} ${-21 + i * 3.1}q4 12 2 ${25 - i * 3.6}M-6 ${-19 + i * 3}l${-13 + i * 1.5} ${24 - i * 3}`, { width: 0.72 }),
        ),
        ...each(6, (i) => path(`M${i * 4 - 42} ${i * 5 + 22}q5-4 10 0t10 0 10 0 10 0 10 0 10 0${i < 3 ? ' 10 0' : ''}`)),
        ...star(-26, -30, 5), ...star(26, -25, 2.5), ...star(-10, -50, 2), ...star(23, -49, 3),
      ];
    case 'wheat':
      return [
        ...each(3, (i) =>
          group(
            [
              ...path('M0 51Q2 31 0 -26M-1 50Q1 30 -1 -22'),
              ...each(7, (j) => group(path('M0 0Q-10 -2 -8 -13Q1 -7 0 0ZM-2 -2l-5 -8 -2 -12'), chain(tr(0, 16 - 6 * j), sc(j % 2 ? 1 : -1, 1)))),
              ...path('M0 -24q-5 -6 0-17 6 9 0 17V-53'),
            ],
            chain(tr(0, 26), rot((i - 1) * 30), sc(0.87), tr(0, -26)),
          ),
        ),
        ...star(-25, -40, 3), ...star(25, -40, 3),
        ...path('M-20 43q16 -16 36 -13M-14 31q14-1 28 10'),
      ];
    case 'arch':
      return [
        ...path('M-32 34v-38a32 32 0 0 1 64 0v38h-8v-38a24 24 0 0 0-48 0v38zM-36 35h72M-40 40h80M-44 45h88M-36 -4h15m42 0h15M-28 0v31M28 0v31'),
        ...each(13, (i) => group(path('M0 -25v-7'), chain(tr(0, -4), rot(i * 15 - 90)))),
        ...circ(0, 0, 8),
        ...rotated(16, () => path('M0 -12v-7')),
        ...path('M-22 22q10-10 25 0l19-11M-20 28l40 1M-15 34h31'),
        ...star(0, -53, 4),
      ];
    case 'vine': {
      const tendril = path(
        'M-3 52C-1 20 -38 -2 -14 -29C3 -45 25 -32 27 -16C29 -3 11 0 12 -10Q14 -16 20 -12Q24 -7 19 -6M-6 39C-4 23 21 23 20 7M-16 10Q-23 -7 -33 -6Q-43 -4 -37 3Q-32 5 -33 0M-16 -26Q-35 -29 -31 -39M-23 -15Q-3 -23 1 -5M-5 -34Q0 -45 -7 -50',
      );
      const out = [
        ...tendril,
        ...sprig(4, 34, 58, 0.87), ...sprig(-9, 32, -55, 0.86), ...sprig(-12, -30, -43, 0.6),
        ...star(4, -51, 3.5), ...star(25, -37, 2.5), ...star(-37, 18, 2),
      ];
      for (let i = 0; i < 4; i++) out.push(...each(4 - i, (j) => circ(2 + (j - (3 - i) / 2) * 7, -3 + i * 6.6, 3.5, { fill: 'paper' })));
      return out;
    }
    case 'star':
      return [
        ...rays,
        ...circ(0, 0, 30),
        ...rotated(8, () => path('M0 -28Q20 0 0 28Q-20 0 0 -28')),
        ...star(0, 0, 8),
      ];
    case 'summit':
      return [
        ...path('M-45 24L-12 -33L3 -9L19 -21L44 24ZM-33 5L-18 -9L-10 0L-5 -11L7 4L17 -5L27 2M-42 31H41M-31 37H29M-20 43H19'),
        ...star(17, -39, 6),
        ...each(12, (i) => path('M' + (-39 + 3 * i) + ' 23l' + i * 1.6 + ' -' + 3 * i)),
      ];
    case 'olive':
      return details(olive(), 0, 0, 0.9);
    case 'palm':
      return [...details(palm(), 0, -13, 0.92), ...path('M-26 45Q-4 41 28 46M-17 50H17'), ...star(28, 12, 4)];
  }
}

// ------------------------------------------------------------------- sky

function starfield(R: () => number, n: number, depth = 53): Ink {
  return each(n, (i) => {
    const x = rnd(8 + R() * 375), y = rnd(4 + R() * depth);
    return i % 7 === 0 ? star(x, y, 1 + R() * 1.35) : circ(x, y, 0.38 + R() * 0.65, { fill: 'current' });
  });
}

function sky(family: Plate): Ink {
  const R = seed(108);
  const starry = family === 'stars';
  const x = family === 'lamp' || family === 'sea' || family === 'city' || family === 'vines' ? 121 : 247;
  const rays = each(42, (i) =>
    group(path(`M${x} 20V${rnd(18 - R() * 12)}`, { stroke: 'sun', width: 0.7, opacity: 0.6 }), rot((i * 360) / 42, x, 40)),
  );
  const disk = [
    ...circ(x, 40, 17, { fill: 'sun' }),
    ...each(12, (i) => path(`M${x - 17} ${34 + i * 1.36}h${i < 5 ? 5 : i + 2}`, { stroke: 'paper', width: 0.5 })),
  ];
  const moon = [...path(`M${x + 2} 23a16 16 0 1 0 13 23 15 15 0 0 1-13-23`, { fill: 'sun' }), ...star(x + 8, 33, 2.6)];
  const s: Ink = [
    ...layer('air', each(38, () => stroke(`M${rnd(R() * 380)} ${rnd(12 + R() * 43)}h${rnd(5 + R() * 43)}`, 0.55, 0.2))),
  ];
  s.push(...layer('constellation', starfield(R, starry ? 128 : 90, starry ? 76 : 48), { color: 'sun' }));
  s.push(...layer('sun', [...rays, ...disk]), ...layer('moon', moon, { color: 'sun' }));
  if (starry) {
    s.push(
      ...layer(
        'firmament',
        [
          ...each(9, (i) => stroke(`M${94 + i * 8} 6q-21 29 -98 54`, 0.55, 0.62, 'none', 'sun')),
          ...star(89, 24, 7), ...star(123, 42, 4), ...star(49, 40, 3), ...star(303, 22, 4), ...star(337, 10, 2),
        ],
        { color: 'sun' },
      ),
    );
  } else {
    const birds = stroke('M137 18q7-1 10 4 2-6 9-8M161 26q4 0 6 3 2-5 6-5M123 28q3-1 6 2 1-3 5-4', 1.25);
    s.push(...layer('swallows', x === 121 ? details(birds, 135, 0, 0.95) : birds));
  }
  return layer('sky', s);
}

// ------------------------------------------------------------- landscapes

function landscape(scene: Exclude<SceneId, 'relief'>): Ink {
  const family = plateOf(scene);
  const creation = scene === 'first-waters', cityRiver = scene === 'river-of-life';
  const R = seed(1226), sh = stroke, pts = points;
  let s: Ink = [];
  const print: Ink = sky(family);
  const foreground: Ink = [];
  const mount = (name: string) => {
    print.push(...layer(name, s));
    s = [];
  };
  const ridge = (y: (x: number) => number, rows: number, alpha: number, width: number, step: number) => {
    const d = pts(99, (i) => [i * 4, y(i * 4)]);
    s.push(...sh(d + 'L400 153H0Z', 0.3, 1, 'paper'));
    let lines = '';
    for (let j = 0; j < rows; j++) {
      lines += pts(99, (i) => [i * 4, y(i * 4) + j * step * (1 + 0.17 * sin(i * 0.1 + j * 0.036)) + 0.48 * R() + 0.4 * sin(i * 2 + j * 0.5)]);
    }
    s.push(...sh(lines, width, alpha));
  };
  const range = (x: number) => {
    if (family === 'peaks') {
      return 24 + Math.min(Math.abs(x - 81) * 0.62, Math.abs(x - 147) * 0.77 + 18, Math.abs(x - 321) * 0.75 + 6) + 1.4 * sin(x * 0.33) + 1.5 * cos(x * 0.17);
    }
    if (family === 'desert') return 72 + 15 * sin(x * 0.026) + 1.5 * sin(x * 0.1);
    if (family === 'stars') return 78 + 13 * cos(x * 0.046) + 2 * sin(x * 0.21);
    if (family === 'sea') return 58 + 12 * sin(x * 0.036) + 4 * cos(x * 0.045) + 1.4 * sin(x * 0.2);
    if (family === 'fields' || family === 'vines') return 67 + 9 * cos(x * 0.03) + 2 * sin(x * 0.088);
    return 47 + 7 * sin(x * 0.049) + 3 * sin(x * 0.12) + 3 * cos(x * 0.02) + Math.abs(193 - x) * -0.02 + 1.2 * sin(x * 0.36);
  };
  ridge(range, 18, 0.5, 0.68, 2);
  if (!['desert', 'stars', 'fields', 'vines', 'peaks'].includes(family)) {
    ridge((x) => (family === 'sea' ? 72 : 64) + 8 * sin(x * 0.031 + 2) + 4 * sin(x * 0.064) + 1.5 * sin(x * 0.19), 15, 0.6, 0.77, 2);
  }
  if (family === 'peaks') {
    s.push(
      ...each(160, (i) => {
        const x = i * 2.5;
        return sh(`M${x} ${rnd(range(x))}l${rnd(-9 + 18 * sin(x * 0.03))} ${rnd(9 + R() * 19)}`, 0.74, 0.7);
      }),
    );
  }
  if (family !== 'stars' && family !== 'desert') {
    ridge(
      (x) => (family === 'sea' ? 81 : family === 'fields' || family === 'vines' ? 82 : 68) + 13 * sin(x * 0.021 - 2.3) + 2 * sin(x * 0.041),
      17, 0.7, 0.94, 1.93,
    );
  }
  if (family === 'desert') ridge((x) => 84 + 15 * cos(x * 0.03), 17, 0.56, 0.84, 2.1);
  mount('hills');

  const town = (x: number, y: number, k: number): Ink => {
    const d: Ink = [];
    for (let j = 0; j < 5; j++) {
      const w = 18 + R() * 19, h = 15 + R() * 20;
      const a = j * 24, b = -h;
      d.push(
        ...sh(`M${a} ${b}h${w}V0h-${w}Z`, 1, 1, 'paper'),
        ...each(9, (i) => sh(`M${a + w - i * 0.92} ${b}v${h}`, 0.68, 0.74)),
        ...sh(`M${a} ${b}v-3h${w + 1}v3h-${w + 1}ZM${a + 5} -2v-7a3 3 0 0 1 6 0v7Z`, 1, 1, 'paper'),
      );
    }
    d.push(...sh('M28 -47h58v40H28ZM24 -47v-3l33 -16 32 16v3H24M30 -52h52L57 -63Z', 1.25, 1, 'paper'));
    d.push(...each(7, (i) => sh(`M${30 + i * 8} -45h5v31h-5ZM${32 + i * 8} -43v27`, 1, 1, 'paper')));
    d.push(...sh('M25 -13H89v4H25ZM22 -9h71v4H22Z', 1, 1, 'paper'));
    return details(d, x, y, k);
  };
  const tree = (x: number, y: number, h: number): Ink => {
    const w = h * (0.066 + 0.04 * R());
    let d = `M${x} ${y - h}`;
    for (const t of [1, -1]) {
      for (let i = 0; i <= 48; i++) {
        const f = t === 1 ? i / 48 : 1 - i / 48;
        d += `L${rnd(x + t * w * Math.pow(sin(pi * f), 0.63) * (0.73 + R() * 0.39) * (0.56 + f * 0.75) + sin(f * 8) * w * 0.09)} ${rnd(y - h + f * h * 0.92)}`;
      }
    }
    return [
      ...sh(d, 0.65, 1, 'ink'),
      ...sh(`M${x} ${y}v-${h * 0.7}`, 1.5),
      ...path(`M${x} ${y - h * 0.16}q${rnd(-w / 3)} -${rnd(h * 0.31)} .2 -${rnd(h * 0.63)}`, {
        stroke: 'paper', width: 0.4, fill: 'none', opacity: 0.73,
      }),
    ];
  };

  if (cityRiver) {
    s.push(...town(20, 91, 0.61), ...town(265, 87, 0.87), ...town(336, 90, 0.59));
    mount('stone');
  }
  if (family === 'city') {
    s.push(...town(35, 92, 0.57), ...town(239, 91, 1.12), ...town(165, 98, 0.66), ...tree(220, 93, 41), ...tree(235, 94, 53), ...tree(379, 94, 37));
    mount('stone');
  }
  if (creation) {
    s.push(...sh('M0 82Q121 66 194 82T392 78V148H0Z', 0.86, 1, 'paper'));
    s.push(...each(24, (j) => sh(pts(80, (i) => [5 * i, 84 + j * 2.5 + sin(i * 0.29 + j * 0.43) * 4 + sin(i * 1.5 + j) * 1.18 + R() * 0.93]), 0.92, 0.91)));
    s.push(
      ...layer(
        'water',
        each(69, () => {
          const y = R() * 51, x = 246 + (R() - 0.5) * (y + 11) * 1.41;
          return sh(`M${rnd(x)} ${rnd(85 + y)}l${rnd(5 + R() * 14)} -.6`, 1.2, 1, 'none', 'sun');
        }),
      ),
    );
    s.push(...each(8, (i) => sh(pts(99, (j) => [j * 4, 120 + i * 3.4 + sin(j * 0.12 + i * 0.1) * 13 + sin(j * 0.18) * 4]), 1.2, 1)));
    mount('waters');
  } else if (family === 'sea') {
    s.push(...sh('M0 79Q93 88 216 80T390 82V153H0Z', 1, 1, 'paper'));
    s.push(...each(14, (j) => sh(pts(79, (i) => [5 * i, 84 + j * 4.1 + sin(i * 0.8 + j * 0.75) * 1.22 + R()]), 0.8, 0.8)));
    s.push(...layer('water', each(130, (i) => sh(`M${rnd(R() * 391)} ${rnd(86 + R() * 48)}l${rnd(2 + R() * 18)} -1`, i % 4 ? 0.92 : 1.45, 0.86))));
    s.push(...details(sail(), 66, 91, 0.31), ...details(sail(), 306, 87, 0.21));
    s.push(...layer('boat', details(sail(), 215, 96, 0.97)));
    s.push(...each(13, () => sh(`M${rnd(184 + R() * 45)} ${rnd(112 + R() * 16)}h${rnd(5 + R() * 21)}`, 0.96, 0.88)));
    s.push(...sh('M0 95l16 5 14 7 14 -3 22 14 17 -1 35 21H0ZM390 98l-28 7 -14 -3 -20 15 -30 3 -28 20h120Z', 1, 1, 'ink'));
    s.push(...each(26, () => sh(`M${rnd(R() * 54)} ${rnd(119 + R() * 23)}l12 -1M${rnd(347 + R() * 37)} ${rnd(111 + R() * 25)}l-10 7`, 1, 0.83, 'none', 'paper')));
    mount('lake');
  } else {
    ridge((x) => 91 - 7 * cos(x * 0.025) + 3 * cos(x * 0.05), 22, 0.83, 1.1, 2.18);
    if (family === 'river' || family === 'garden' || family === 'lamp') {
      s.push(...sh('M214 78c-44 7 66 3 54 16s-100 8-103 21c-3 11 69 12 48 38H69c55-26 9-27 34-44s131-8 145-17c9-7-82-6-34-14Z', 0.95, 1, 'paper'));
      s.push(
        ...layer(
          'water',
          each(22, () => {
            const x = 118 + R() * 121, y = 97 + R() * 29;
            return sh(`M${rnd(x)} ${rnd(y)}h${rnd(R() * 14)}`, 0.57, 0.71);
          }),
        ),
      );
      s.push(...sh('M200 82q3 2 28 3M220 90q22-1 21 2-1 3-43 5m-30 8q9-2 25-2m-62 11h16m-21 4h15m-10 6h36m-30 5h38', 0.76));
      if (family === 'garden') s.push(...details(olive(), 91, 90, 0.99), ...details(olive(), 317, 93, 0.55));
      if (family === 'lamp') foreground.push(...details(oilLamp(), 290, 81, 1.19));
      if (cityRiver) {
        s.push(...details(olive(), 87, 96, 0.87), ...details(olive(), 289, 95, 0.78));
      } else if (family === 'river') {
        s.push(...each(35, (i) => tree(271 + i * 2.5, 82 + 4 * sin(i * 0.16), 3 + R() * 12)));
        s.push(...tree(287, 86, 39), ...tree(301, 88, 55), ...tree(313, 88, 42), ...tree(327, 88, 28));
        s.push(...tree(77, 89, 51), ...tree(56, 86, 65), ...tree(40, 86, 43), ...tree(26, 83, 31));
      }
    } else if (family === 'fields' || family === 'vines') {
      s.push(...town(280, 86, 0.44), ...tree(263, 86, 32), ...tree(254, 86, 23), ...tree(344, 88, 21));
      s.push(...sh('M0 91Q130 70 212 89Q320 115 392 92V142H0Z', 1.1, 1, 'paper'));
      s.push(
        ...each(52, (i) => {
          const x = -390 + i * 22;
          return sh(`M${90 + i * 4} ${83 + sin(i * 0.141) * 3}Q${rnd(x * 0.38 + 120)} 103 ${x} 139`, 0.8, 0.88);
        }),
      );
      s.push(...each(15, (j) => sh(`M0 ${89 + j * 3}q97 -11 200 3t198 0`, 0.72, 0.85)));
      if (family === 'fields') {
        s.push(...each(65, (i) => stroke(`M${5 * i} 105l${i % 3} -${rnd(2 + R() * 8)}`, 0.97, 0.78)));
        foreground.push(
          ...layer(
            'grainheads',
            each(10, (i) =>
              details(wheat(), i < 5 ? 15 + i * 19 : 300 + 16 * (i - 5), 101 + R() * 17, 0.65 + R() * 0.52, i < 5 ? -30 + i * 15 : -26 + (i - 5) * 13),
            ),
          ),
        );
      } else {
        const leafy = () => group(sprig(0, 0, 0, 1), undefined, { fill: 'paper', stroke: 'ink' });
        s.push(...each(6, (i) => details(leafy(), 14 + i * 17, 119, 1.22 + R() * 0.57, i * 13 - 36)));
        foreground.push(...details(group(emblem('vine'), undefined, { fill: 'none', stroke: 'ink', width: 1.25 }), 311, 78, 1.22));
        foreground.push(...details(leafy(), 310, 67, 1.35, 57));
      }
    } else if (family === 'desert') {
      s.push(...details(palm(), 83, 52, 1.1, -8), ...details(palm(), 110, 72, 0.7, 7), ...details(palm(), 309, 73, 0.4));
      ridge((x) => 114 + 12 * sin(x * 0.023 + 4), 15, 0.85, 0.97, 2.21);
    } else if (family === 'stars') {
      s.push(...each(34, (i) => tree(i * 12, 113 + sin(i) * 5, 5 + R() * 24)));
    }
    if (family === 'peaks' || family === 'lamp') s.push(...each(33, (i) => tree(i * 4, 100 + R() * 10, 10 + R() * 23)));
    mount('valley');
  }

  const bank = (right: boolean) => {
    const g = (x: number) =>
      right ? 149 - 69 * Math.pow(x / 400, 0.47) + 51 / (1 + Math.exp((x - 244) / 20)) : 81 + 62 * Math.pow(x / 106, 1.8);
    const field = pts(101, (i) => [4 * i, g(4 * i)]) + 'V162H0Z';
    const hatches = cat(102, (i) => {
      const x = i * 4;
      return cat(4, (j) => {
        const xx = x + j, yy = g(xx);
        return line(xx, rnd(yy), rnd(xx + (right ? 10 : -9)), rnd(yy + 8 + R() * 25));
      });
    });
    const vegetation = cat(112, () => {
      const x = R() * 394, y = g(x) + R() * 7, h = R() * 6;
      return `M${rnd(x)} ${rnd(y)}l${rnd((R() - 0.5) * 6)} -${rnd(h)}`;
    });
    const strata = cat(30, (i) => pts(80, (j) => [5 * j, g(5 * j) + i * 1.95 + sin(j * 0.15 + i * 0.1) * 2 + R() * 0.5]));
    s.push(...sh(field, 0.8, 1, 'paper'), ...sh(hatches, 0.66, 0.42), ...sh(strata, 0.92, 0.94), ...sh(vegetation, 0.86));
  };
  if (!creation && !['sea', 'fields', 'vines', 'desert'].includes(family)) {
    bank(true);
    bank(false);
    mount('banks');
  }
  if (foreground.length) print.push(...layer('foreground', foreground));
  return print;
}

/** Psalm 23's relief cut: the river in letterpress, cut rather than etched. */
function riverPrint(): Ink {
  const R = seed(1204);
  const m: Source = 'ink', g: Source = 'paper', red: Source = 'sun';
  const fill = (d: string, c: Source = m, o = 1) => path(d, { fill: c, opacity: o });
  const cut = (d: string, w = 1, c: Source = g, o = 1) => stroke(d, w, o, 'none', c);
  const f = (fn: (x: number) => number) => points(132, (i) => [3 * i, fn(i * 3)]);
  const bank = (fn: (x: number) => number, depth: number, step: number, opacity: number, direction = 1): Ink => {
    const d = f(fn) + 'V149H0Z';
    const striation = cat(depth, (i) => f((x) => fn(x + direction * 0.56 * i) + 1.4 + i * step + R() * 0.64 + 0.4 * sin(x * 0.13 + i * 0.5)));
    return [...fill(d, g), ...fill(d, m, opacity), ...cut(striation, step * 0.37, g, 0.85)];
  };
  const cypress = (x: number, y: number, h: number): Ink => {
    const a = (t: number) => h * 0.086 * (0.8 + 0.2 * R()) * Math.pow(Math.max(0, sin(t * pi)), 0.6) * (0.51 + 0.78 * t);
    let d = `M${x} ${y - h}`;
    for (const flip of [1, -1]) {
      for (let i = 0; i <= 40; i++) {
        const k = flip === 1 ? i / 40 : 1 - i / 40;
        d += `L${rnd(x + flip * a(k) + sin(k * 8) * 0.38)} ${rnd(y - h + h * 0.91 * k)}`;
      }
    }
    return [
      ...fill(d),
      ...cut(`M${x} ${y - 1}v-${rnd(h * 0.4)}`, Math.max(0.8, h * 0.035), m),
      ...cut(`M${x - 1} ${rnd(y - h * 0.23)}q-1 -${rnd(0.36 * h)} .2 -${rnd(h * 0.52)}`, 0.5, g, 0.67),
    ];
  };
  const bg = layer('sky', [
    ...layer('sun', [...circ(267, 37, 23.5, { fill: red }), ...each(7, (i) => cut(`M243 ${38 + i * 2}h${6 + i * 2}`, 0.7))]),
    ...layer('moon', [...path('M271 12a22 22 0 1 0 16 32 22 22 0 0 1-16-32', { fill: red }), ...star(278, 25, 3.5)], { color: red }),
    ...layer('constellation', starfield(R, 71, 46), { color: red }),
    ...layer('swallows', cut('M109 31q6-2 10 3 1-6 9-8M131 23q6-2 10 3 1-7 11-10M148 30q5 0 7 3 2-5 8-6', 1.45, m)),
    ...each(26, () => cut(`M${rnd(390 * R())} ${rnd(15 + R() * 34)}h${rnd(12 + R() * 45)}`, 0.54, m, 0.29)),
  ]);
  let d: Ink = [
    ...bank((x) => 55 + 5.2 * sin(0.053 * x + 0.3) + 3.5 * sin(x * 0.09) + 1.5 * sin(x * 0.21) + 1.4 * R() - Math.abs(x - 200) * 0.059, 19, 1.45, 0.35),
  ];
  d.push(...bank((x) => 62 + 6 * cos(0.038 * x - 1) + 3.6 * cos(x * 0.061) + 1.1 * sin(0.41 * x), 21, 1.72, 0.73));
  d.push(...bank((x) => 75 + 10 * sin(x * 0.027 + 2.4) + 3.4 * sin(0.048 * x), 16, 2.3, 0.96, -1));
  const horizon = layer('hills', d);
  const meadow = 'M0 81Q65 73 117 86T230 81Q343 67 390 90V143H0Z';
  d = [...fill(meadow, g), ...fill(meadow, m, 0.9)];
  d.push(...each(28, (i) => cut(f((x) => 83 + 5 * sin(0.03 * x - 1.6) + i * 2 + R() * 0.58), 0.9)));
  d.push(...fill('M219 80C149 82 249 90 234 94C222 98 112 88 105 105C101 114 180 116 181 132L178 141H288C283 110 126 113 143 104C163 96 275 106 266 93C261 86 169 85 219 80Z', g));
  d.push(...layer('water', cut('M192 83h23m3 7h15m-35 9l41 .4m-120 8h9m10 3h16m23 9h29m-14 3h32m-4 2h17m-51 6h25', 0.93, m, 0.77)));
  d.push(...each(31, (i) => cypress(275 + i * 2.6, 80 + 2 * sin(i * 0.37), 2 + 12 * R())));
  d.push(...each(15, (i) => cypress(i * 3, 84 + 3 * cos(i * 0.4), 6 + 13 * R())));
  const tall: [number, number, number][] = [
    [9, 95, 50], [28, 94, 75], [46, 94, 58], [64, 94, 68], [82, 96, 39], [349, 97, 63], [365, 97, 81], [383, 99, 51], [330, 97, 38],
  ];
  for (const [x, y, h] of tall) d.push(...cypress(x, y, h));
  for (const side of [0, 1]) {
    const shape = (x: number) => (side ? 79 + Math.pow(Math.max(0, 390 - x) / 116, 1.57) * 59 : 80 + Math.pow(x / 172, 1.45) * 61);
    d.push(...fill(f(shape) + 'V150H0Z'));
    const grass = cat(138, (i) => {
      const x = side ? 390 - i * 0.87 : i * 1.14;
      const sy = shape(x) + R() * 7, h = R() * 8;
      return `M${rnd(x)} ${rnd(sy)}l${rnd(R() * 5 - 2.5)} -${rnd(h)}`;
    });
    d.push(...cut(grass, 0.95, m));
    d.push(...each(14, (i) => cut(f((x) => shape(x) + 4 + i * 3.3 + sin(i * 2 + x * 0.1) * 0.5 + R() * 0.57), i % 4 === 0 ? 1 : 0.54, g, 0.96)));
  }
  return [...bg, ...horizon, ...layer('valley', d)];
}

// ----------------------------------------------------------------- textile

function braid(width: number, pitch: number, y: number, foil: Source = 'current'): Ink {
  const n = Math.round(width / pitch), w = width / n;
  const d = cat(
    n,
    (i) =>
      `M${rnd(i * w)} 0l${rnd(w / 2)} ${rnd(-w * 0.4)} ${rnd(w / 2)} ${rnd(w * 0.4)} ${rnd(-w / 2)} ${rnd(w * 0.4)}zM${rnd((i + 0.3) * w)} 0h${rnd(w * 0.4)}`,
  );
  return group(stroke(d, 1.05, 1, 'none', foil), tr(0, y));
}

function textile(w: number, h: number): Ink {
  const warp = cat(Math.ceil(w / 1.84), (i) => `M${rnd(0.6 + i * 1.84)} 0v${h}`);
  const weft = cat(Math.floor(h / 1.85), (i) => `M0 ${rnd(i * 1.85)}h${w}`);
  return [
    ...stroke(warp, 0.9, 0.22, 'none', '#080d33'),
    ...stroke(weft, 0.88, 0.15, 'none', '#f1e4cf'),
    ...path(warp, { stroke: '#f1e4cf', width: 0.86, fill: 'none', dash: [1.85, 3.7], opacity: 0.2 }),
  ];
}

function fringe(w: number, h: number, depth: number, under = false): Ink {
  const R = seed(194);
  return each(Math.floor(w / 2), (i) => {
    const x = i * 2 + 1, j = rnd((R() - 0.5) * 5), dy = rnd(depth * (0.69 + R() * 0.31));
    return stroke(`M${x} ${h}q0 6 ${j} ${dy}`, 1.45, 0.86, 'none', under ? (i % 2 ? '#ae9b80' : '#cbbca2') : i % 4 ? '#ead0a1' : '#aa8353');
  });
}

const bookSeal = (theme: EmblemTheme, k = 1, x = 0, y = 0) =>
  group(details(emblem(theme), x, y, k), undefined, { fill: 'none', stroke: 'current', width: 1.18 });

// ------------------------------------------------------------------ public

const cache = new Map<string, Art>();
function cached(key: string, make: () => Art): Art {
  let art = cache.get(key);
  if (!art) {
    art = make();
    cache.set(key, art);
  }
  return art;
}

/** Drops cached geometry (tests only; the cache is bounded by scenes × details). */
export function clearArtCache(): void {
  cache.clear();
}

/** The engraving if it is already built, so a renderer can draw it at once. */
export function cachedLandscape(scene: SceneId, detail: Detail = 'full'): Art | undefined {
  return cache.get(`scene:${scene}:${detail}`);
}

/** The engraving for a scene, 390 × 134, in `ink`, `paper` and `sun`. */
export function landscapePaths(scene: SceneId, detail: Detail = 'full'): Art {
  return cached(`scene:${scene}:${detail}`, () =>
    flatten(scene === 'relief' ? riverPrint() : landscape(scene), [0, 0, 390, 134], detail),
  );
}

/** A book's emblem alone, centred in a 120-unit box, stroked in `ink`. */
export function emblemPaths(book: string): Art {
  const theme = bindingFor(book).emblem;
  return cached(`emblem:${theme}`, () =>
    flatten(group(emblem(theme), undefined, { fill: 'none', stroke: 'current', width: 1.02 }), [-60, -64, 120, 128]),
  );
}

/** A book's cover stamp, 156 × 200: rim, corner flourishes, stars and emblem, in `ink` on `paper`. */
export function coverPaths(book: string): Art {
  const theme = bindingFor(book).emblem;
  return cached(`cover:${theme}`, () => {
    const rim = [
      ...path('M-58-85H58V85H-58ZM-55-82H55V82H-55Z', { width: 0.65 }),
      ...each(4, (i) =>
        group([...path('M-46-82q1 10-9 10M-55-63q19-1 19-19M-55-69q13 0 13-13'), ...star(-45, -72, 2.7)], sc(i % 2 ? -1 : 1, i > 1 ? -1 : 1)),
      ),
    ];
    const field = [...star(-38, -46, 2.8), ...star(38, 46, 2.8), ...star(33, -51, 1.9), ...star(-33, 51, 1.9)];
    const stamp = group(
      [...rim, ...field, ...emblem(theme), ...star(0, 68, 2.7), ...path('M-18 68h12m12 0h12')],
      tr(83, 100),
      { stroke: 'current', fill: 'none', width: 1.02 },
    );
    const spine = [
      ...path('M0 0h10v200H0z', { fill: 'shade', opacity: 0.16 }),
      ...path('M3 0v200M12 0v200', { stroke: 'shine', opacity: 0.28 }),
      ...path('M10 0v200', { stroke: 'shade', width: 2, opacity: 0.32 }),
    ];
    return flatten([...layer('spine', spine), ...layer('stamp', stamp)], [0, 0, 156, 200]);
  });
}

/**
 * The woven bookmark the opening shows while a reading loads, -11 -6 178 313:
 * the cloth in `paper` (the book's dye), gold work in `ink`.
 */
export function markPaths(book: string): Art {
  const theme = bindingFor(book).emblem;
  return cached(`mark:${theme}`, () => {
    const w = 156, h = 270;
    const gold: Source = 'ink';
    const hem = (y: number, pitch = 13) => braid(w, pitch, y, gold);
    const fabric = [
      ...path('M0 0h156v270H0Z', { fill: 'paper' }),
      ...path('M0 0h156v28H0ZM0 242h156v28H0Z', { fill: '#111b48' }),
      ...stroke('M2 3h152v264H2zM5 6h146v258H5zM3 23h150M3 27h150M3 243h150M3 247h150', 1, 0.83, 'none', gold),
      ...hem(15),
      ...hem(255),
      ...stroke('M13 30h130v210H13zM78 40l63 94 -63 95 -63 -95zM78 50l56 84 -56 85 -56 -85z', 0.9, 1, 'none', gold),
      ...each(4, (i) =>
        group(
          [...sprig(24, 83, -10, 1.18), ...star(39, 50, 4), ...star(43, 67, 2)],
          chain(tr(i % 2 ? 156 : 0, i >= 2 ? 270 : 0), sc(i % 2 ? -1 : 1, i >= 2 ? -1 : 1)),
          { fill: 'none', stroke: 'current' },
        ),
      ),
      ...bookSeal(theme, 1.05, 78, 135),
      ...star(78, 67, 4),
      ...star(78, 201, 4),
      ...textile(w, h),
    ];
    const under = stroke(cat(52, (i) => `M${i * 3} 0v270`), 1, 0.5, 'none', '#e3d5ba');
    const shuttle = each(7, (i) => path(`M0 ${i * 1.5}H156`, { stroke: i % 2 ? gold : '#f9e4b4', width: 1.1 }));
    return flatten(
      [...layer('under', under), ...layer('fabric', fabric), ...layer('shuttle', shuttle), ...layer('fringe', fringe(w, h, 33))],
      [-11, -6, 178, 313],
    );
  });
}

/**
 * The recall mark, 384 × 170: two sets of crossed threads and a rosette. The
 * same for every question; stroked in `ink` with the rosette's disc in `paper`.
 */
export function recallPaths(): Art {
  return cached('recall', () => {
    const draw = (d: string, w = 0.8, a = 1) => path(d, { stroke: 'current', width: w, opacity: a, fill: 'none' });
    const set = (n: number, fn: (t: number, i: number) => string, w = 0.75, o = 0.84) =>
      draw(cat(n, (i) => fn(i / (n - 1), i)), w, o);
    const threads = [
      ...set(13, (t) => `M-4 ${71 + 58 * t}C63 ${99 + t * 58} 123 ${2 + 68 * t} 198 ${71 + t * 20}S304 ${164 - t * 54} 389 ${70 - t * 45}`, 0.8),
      ...set(13, (t) => `M-3 ${73 - t * 19}C72 ${-18 + 76 * t} 163 ${202 - t * 68} 227 ${85 - t * 14}S287 ${48 + 38 * t} 389 ${102 + 17 * t}`, 0.82),
    ];
    const round = rotated(24, () => [
      ...draw('M0 17C5 35 23 53 0 71C-23 53 -5 35 0 17ZM0 27Q19 48 0 65Q-19 48 0 27', 0.75),
      ...circ(0, 74, 1, { fill: 'current' }),
    ]);
    const rosette = [
      ...details([...circ(0, 0, 78, { fill: 'paper' }), ...round, ...circ(0, 0, 12, { fill: 'none', stroke: 'current' }), ...star(0, 0, 6.5)], 249, 83, 0.85),
      ...star(41, 115, 3.3), ...star(151, 42, 2.5), ...star(357, 149, 2.1),
    ];
    return flatten([...layer('threads', threads), ...layer('rosette', rosette)], [0, 0, 384, 170]);
  });
}

/**
 * The twenty-four-petal rosette alone, centred on (0, 0) for the Memory home
 * due band (edition-fidelity F7). Stroked in `ink` with its backing disc in `paper`.
 */
export function rosettePaths(): Art {
  return cached('rosette', () => {
    const draw = (d: string, w = 0.8, a = 1) => path(d, { stroke: 'current', width: w, opacity: a, fill: 'none' });
    const round = rotated(24, () => [
      ...draw('M0 17C5 35 23 53 0 71C-23 53 -5 35 0 17ZM0 27Q19 48 0 65Q-19 48 0 27', 0.75),
      ...circ(0, 74, 1, { fill: 'current' }),
    ]);
    const nodes = [
      ...circ(0, 0, 78, { fill: 'paper' }),
      ...round,
      ...circ(0, 0, 12, { fill: 'none', stroke: 'current' }),
      ...star(0, 0, 6.5),
    ];
    return flatten(layer('rosette', nodes), [-82, -82, 164, 164]);
  });
}

/**
 * The title page's frontispiece, -118 -112 236 224 (interface-audit S16, the
 * mockup's frontispiece): a rosette of twenty-four petals around a double
 * ring, four sprays at the corners and the woven mark at the centre. No
 * scatter, so nothing to seed; stroked and starred in `ink` alone, so the page
 * gives it one colour (the gold of the title page).
 */
export function frontispiecePaths(): Art {
  return cached('frontispiece', () => {
    const thread = each(24, (i) =>
      group(
        [
          ...path('M0 -42C-12 -55 -12 -71 0 -82C12 -71 12 -55 0 -42ZM0 -45Q-14 -65 0 -76Q14 -65 0 -45', { width: 0.68 }),
          ...star(0, -89, i % 2 ? 1.4 : 2.8),
          ...path('M0 -77v-11'),
        ],
        rot(i * 15),
      ),
    );
    const edge = [
      ...circ(0, 0, 46),
      ...circ(0, 0, 43),
      ...circ(0, 0, 84),
      ...circ(0, 0, 86, { width: 0.5 }),
      ...rotated(4, () => [...path('M0 -91v-14M-7 -98H7'), ...star(0, -98, 4)]),
    ];
    const sprays = rotated(4, () => [
      ...sprig(59, -68, 35, 0.94),
      ...sprig(69, -59, 56, 0.94),
      ...path('M65 -65q-2 -16 19 -19q0 17-19 19l19-19'),
      ...star(91, -91, 3),
    ]);
    const mark = group(
      each(4, (i) => group(path('M7 20Q-2 10 7 5Q12 2 17 7L33 23M9 22Q3 15 7 11Q10 7 15 12L27 24'), rot(i * 90, 20, 20))),
      chain(sc(1.47), tr(-20, -20)),
      { width: 2.1 },
    );
    const plate = { fill: 'none', stroke: 'current', width: 0.88 } as const;
    return flatten(
      [...layer('thread', thread, plate), ...layer('edge', edge, plate), ...layer('sprays', sprays, plate), ...layer('mark', mark, plate)],
      [-118, -112, 236, 224],
    );
  });
}

// tapestry-art — many small shapes as few paths, without changing the picture.
//
// loom.js paints every leaf, stitch and thread on its own, one over another.
// Thousands of draw commands are too many for a phone, so pen.loose() (scene.ts)
// gathers shapes of one paint into one path, but never paints a shape before
// one it lies over in the study. What overlaps therefore keeps its paint order,
// and what doesn't still shares a path.
//
// "Touches" is read off a coarse map of the drawing: one-unit rows and columns
// holding what was painted there last. Shapes are widened to whole cells,
// never narrowed, so a doubt costs an extra path and not a wrong picture.

const COLS = 800;
const ROWS = 544;
/** Room for work that leans off the drawing's edge (760 × 504). */
const PAD = 20;
/**
 * Threads whose order among themselves can't be seen at phone scale (a unit is
 * about half a point): single fibres finer than a unit, and see-through hatching
 * (glints, weft, slubs, grain), where either order gives the same mingled tone.
 * They keep their order against everything else.
 */
const isThread = (style: 'fill' | 'stroke', width: number, alpha: number) => style === 'stroke' && (width < 1 || (alpha < 1 && width <= 2.5));

const SEGMENT = /[MLQCAZhv]|-?\d+(?:\.\d+)?/g;

/** The runs of points of a path we emitted (absolute M L Q C A Z, and a fleck's relative h v). */
export function flatten(d: string): number[][] {
  const t = d.match(SEGMENT) ?? [];
  const out: number[][] = [];
  let run: number[] = [];
  let x = 0;
  let y = 0;
  let cmd = '';
  let i = 0;
  const num = () => Number(t[i++]);
  const to = (u: number, v: number) => {
    run.push(u, v);
    x = u;
    y = v;
  };
  while (i < t.length) {
    if (t[i] >= 'A') cmd = t[i++];
    if (cmd === 'M') {
      out.push((run = []));
      to(num(), num());
    } else if (cmd === 'L') to(num(), num());
    else if (cmd === 'h') to(x + num(), y);
    else if (cmd === 'v') to(x, y + num());
    else if (cmd === 'Z') {
      const [sx, sy] = run;
      run.push(sx, sy);
      out.push((run = []));
      to(sx, sy); // whatever follows a close starts again from the run's start
    } else if (cmd === 'Q') {
      const [ax, ay, u, v] = [num(), num(), num(), num()];
      const [sx, sy] = [x, y];
      const n = steps(Math.abs(ax - sx) + Math.abs(ay - sy) + Math.abs(u - ax) + Math.abs(v - ay));
      for (let k = 1; k <= n; k++) {
        const s = k / n;
        const q = 1 - s;
        to(q * q * sx + 2 * q * s * ax + s * s * u, q * q * sy + 2 * q * s * ay + s * s * v);
      }
    } else if (cmd === 'C') {
      const [ax, ay, bx, by, u, v] = [num(), num(), num(), num(), num(), num()];
      const [sx, sy] = [x, y];
      const n = steps(Math.abs(ax - sx) + Math.abs(ay - sy) + Math.abs(bx - ax) + Math.abs(by - ay) + Math.abs(u - bx) + Math.abs(v - by));
      for (let k = 1; k <= n; k++) {
        const s = k / n;
        const q = 1 - s;
        to(q * q * q * sx + 3 * q * q * s * ax + 3 * q * s * s * bx + s * s * s * u, q * q * q * sy + 3 * q * q * s * ay + 3 * q * s * s * by + s * s * s * v);
      }
    } else if (cmd === 'A') {
      const [rx, ry, , large, sweep, u, v] = [num(), num(), num(), num(), num(), num(), num()];
      // Every arc we draw is part of a circle; the larger radius covers one that isn't.
      const r = Math.max(rx, ry, Math.hypot(u - x, v - y) / 2);
      const [mx, my, hx, hy] = [(x + u) / 2, (y + v) / 2, (u - x) / 2, (v - y) / 2];
      const half = Math.hypot(hx, hy);
      const off = half > 0 ? (Math.sqrt(Math.max(0, r * r - half * half)) / half) * (large === sweep ? 1 : -1) : 0;
      const [cx, cy] = [mx + off * hy, my - off * hx];
      const a0 = Math.atan2(y - cy, x - cx);
      let turn = Math.atan2(v - cy, u - cx) - a0;
      if (sweep && turn <= 0) turn += 2 * Math.PI;
      if (!sweep && turn >= 0) turn -= 2 * Math.PI;
      const n = steps(Math.abs(turn) * r);
      for (let k = 1; k < n; k++) to(cx + r * Math.cos(a0 + (turn * k) / n), cy + r * Math.sin(a0 + (turn * k) / n));
      to(u, v);
    } else throw new Error(`unpooled path command ${cmd}`);
  }
  return out;
}
const steps = (length: number) => Math.max(2, Math.min(24, Math.ceil(length / 4)));

/** Rows of cells a shape covers, as [row, first column, last column] triples. */
function cover(d: string, style: 'fill' | 'stroke', width: number): number[] {
  const out: number[] = [];
  const row = (j: number, x0: number, x1: number) => {
    if (j < 0 || j >= ROWS) return;
    const a = x0 < -PAD ? 0 : Math.floor(x0 + PAD);
    const b = Math.min(COLS - 1, Math.floor(x1 + PAD));
    if (a <= b) out.push(j, a, b);
  };
  const stroke = style === 'stroke';
  const r = stroke ? width / 2 : 0;
  for (const run of flatten(d)) {
    const size = run.length;
    if (size < (stroke ? 4 : 6)) continue;
    // A fill's rows are found edge by edge, then written once, each from its first cell to its last.
    let first = 0;
    let lo: number[] = [];
    let hi: number[] = [];
    if (!stroke) {
      let top = run[1];
      let foot = run[1];
      for (let i = 3; i < size; i += 2) {
        if (run[i] < top) top = run[i];
        else if (run[i] > foot) foot = run[i];
      }
      first = Math.floor(top + PAD);
      const n = Math.floor(foot + PAD) - first + 1;
      lo = new Array<number>(n).fill(Infinity);
      hi = new Array<number>(n).fill(-Infinity);
    }
    for (let i = 0; i < (stroke ? size - 2 : size); i += 2) {
      const k = i + 2 < size ? i + 2 : 0;
      const down = run[i + 1] <= run[k + 1];
      const x0 = down ? run[i] : run[k];
      const y0 = down ? run[i + 1] : run[k + 1];
      const x1 = down ? run[k] : run[i];
      const y1 = down ? run[k + 1] : run[i + 1];
      const slope = y1 > y0 ? (x1 - x0) / (y1 - y0) : 0;
      const end = Math.floor(y1 + r + PAD);
      for (let j = Math.floor(y0 - r + PAD); j <= end; j++) {
        // The part of this edge within the row, a stroke's half width either way.
        const v = j - PAD - r;
        const w = j - PAD + 1 + r;
        const p = v > y0 ? x0 + slope * (Math.min(v, y1) - y0) : x0;
        const q = w < y1 ? x0 + slope * (Math.max(w, y0) - y0) : x1;
        const left = p < q ? p : q;
        const right = p < q ? q : p;
        if (stroke) row(j, left - r, right + r);
        else {
          if (left < lo[j - first]) lo[j - first] = left;
          if (right > hi[j - first]) hi[j - first] = right;
        }
      }
    }
    for (let j = 0; j < lo.length; j++) row(first + j, lo[j], hi[j]);
  }
  return out;
}

interface Shape {
  key: string;
  d: string;
  start: (d: string) => void;
  /** Shapes painted over this one, and how many still lie under it. */
  over: number[];
  under: number;
  style: 'fill' | 'stroke';
  width: number;
  thread: boolean;
}

/**
 * Per cell, the last shape there that is more than a thread, and the last thread
 * laid since (threads chain back through `earlier`). Both are numbers above a
 * base: one map serves every pool in turn, and raising the base clears it.
 */
let solid: Uint32Array | null = null;
let laid: Uint32Array | null = null;
let solidBase = 0;
let laidBase = 0;

/** The shapes of one pen.loose() run, painted together when it ends. */
export class Pool {
  private shapes: Shape[] = [];

  /** @param free the shapes' order is known not to matter (or never to overlap): one path per paint. */
  constructor(private readonly free = false) {}

  /** One shape; `start` paints the path that begins with it. */
  add(key: string, style: 'fill' | 'stroke', width: number, alpha: number, d: string, start: (d: string) => void): void {
    this.shapes.push({ key, d, start, over: [], under: 0, style, width, thread: isThread(style, width, alpha) });
  }

  /** Which shapes lie directly over which. */
  private stack(shapes: Shape[]): void {
    const last = (solid ??= new Uint32Array(COLS * ROWS));
    const top = (laid ??= new Uint32Array(COLS * ROWS));
    /** Each laid thread's shape, and the thread under it in the same cell (0: none). */
    const owner = [-1];
    const earlier = [0];
    for (let n = 0; n < shapes.length; n++) {
      const { d, style, width, thread } = shapes[n];
      const below = new Set<number>();
      const rows = cover(d, style, width);
      let seen = -1;
      for (let i = 0; i < rows.length; i += 3) {
        const at = rows[i] * COLS;
        for (let c = at + rows[i + 1], end = at + rows[i + 2]; c <= end; c++) {
          const q = last[c] - solidBase - 1;
          if (q >= 0 && q !== n && q !== seen) below.add((seen = q));
          let t = top[c] > laidBase ? top[c] - laidBase : 0;
          if (thread) {
            if (t > 0 && owner[t] === n) continue;
            owner.push(n);
            earlier.push(t);
            top[c] = laidBase + owner.length - 1;
          } else {
            for (; t > 0; t = earlier[t]) below.add(owner[t]);
            top[c] = 0;
            last[c] = solidBase + 1 + n;
          }
        }
      }
      for (const q of below) shapes[q].over.push(n);
      shapes[n].under = below.size;
    }
    solidBase += shapes.length;
    laidBase += owner.length;
  }

  /**
   * Paint everything so far, one path at a time. A shape is ready once all it
   * lies over is painted; the next path takes every ready shape of the paint
   * with the tallest pile still to come (then the most shapes, then the first).
   */
  flush(): void {
    const { shapes } = this;
    this.shapes = [];
    // Threads alone have no order to keep: a path per paint.
    if (this.free || shapes.every((s) => s.thread)) {
      const paths = new Map<string, { start: Shape['start']; d: string[] }>();
      for (const { key, d, start } of shapes) {
        const own = paths.get(key);
        if (own) own.d.push(d);
        else paths.set(key, { start, d: [d] });
      }
      for (const { start, d } of paths.values()) start(d.join(''));
      return;
    }
    this.stack(shapes);
    /** How many changes of paint are piled over each shape. */
    const pile = new Array<number>(shapes.length).fill(0);
    for (let n = shapes.length - 1; n >= 0; n--) {
      for (const o of shapes[n].over) pile[n] = Math.max(pile[n], pile[o] + (shapes[o].key === shapes[n].key ? 0 : 1));
    }
    const ready = new Map<string, { list: number[]; pile: number }>();
    const offer = (n: number) => {
      const at = ready.get(shapes[n].key);
      if (!at) ready.set(shapes[n].key, { list: [n], pile: pile[n] });
      else {
        at.list.push(n);
        at.pile = Math.max(at.pile, pile[n]);
      }
    };
    shapes.forEach((s, n) => {
      if (s.under === 0) offer(n);
    });
    while (ready.size > 0) {
      let best = { list: [] as number[], pile: -1 };
      for (const r of ready.values()) {
        if (r.pile > best.pile || (r.pile === best.pile && r.list.length > best.list.length)) best = r;
      }
      const { list } = best;
      const { key, start } = shapes[list[0]];
      const d: string[] = [];
      // Grows as it goes: a shape over another of its own paint joins the same path.
      for (let i = 0; i < list.length; i++) {
        d.push(shapes[list[i]].d);
        for (const n of shapes[list[i]].over) if (--shapes[n].under === 0) offer(n);
      }
      ready.delete(key);
      start(d.join(''));
    }
  }
}

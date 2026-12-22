// tapestry-art S07 — the days away, woven as undyed linen (loom.js terrace).
//
// A pause is never a score: one flax pick per missed day, up to seven, laid
// between two contour lines of the land (loom.js: the field terrace's upper
// and lower edges), so the weft follows the land's own slope and never runs
// straight across the picture. While the reader is still away the same strip
// stays open warp. Pure geometry: the threads are emitted into the scene's
// Pen, and the strip's exact outline and bounds come back with them, so the
// picture and the touch target agree.

import { overlaps, union, type Box } from './placement';
import type { Gradient, Pen } from './scene';

/** At most seven picks are drawn; a longer pause keeps seven and tells its full count on tap. */
export const MAX_PICKS = 7;

export function picksFor(days: number): number {
  return Math.max(1, Math.min(MAX_PICKS, Math.floor(days)));
}

/** How much of the band's height the strip takes (loom.js courses: 0.28 for a day, 0.73 for three). */
export function coursesFor(picks: number): number {
  return Math.min(0.94, 0.28 + 0.225 * (picks - 1));
}

/**
 * The strip's places in a band, as [a, b] fractions of its height from the
 * top edge, in order of preference: centred (the study's), then a quieter
 * upper and lower lane where the strip leaves room for them.
 */
export function lanesFor(picks: number): [number, number][] {
  const c = coursesFor(picks);
  const a = 0.48 - c * 0.46;
  const out: [number, number][] = [[a, a + c]];
  if (c <= 0.46) out.push([0.03, 0.03 + c], [0.97 - c, 0.97]);
  return out;
}

export interface LinenSpec {
  /** Stable id of the repair (its first missed day); names layers and gradients. */
  id: string;
  picks: number;
  /** Still away: open warp instead of flax. */
  open: boolean;
  /**
   * The woven runs [x0, x1] the strip spans, left to right, in logical x: one
   * run, or several where it passes under the river or around a held detail.
   */
  runs: readonly (readonly [number, number])[];
  /** The upper and lower contour at x (a terrace's two edges, or a band's): what the weft follows. */
  top: (x: number) => number;
  foot: (x: number) => number;
  /** The strip, as fractions of the band's height from the top. */
  a: number;
  b: number;
  /** Fixed integer seed: the same repair always lays the same slubs. */
  seed: number;
  /** The local ground and shade the strip sits on, and its pale edge. */
  ground: string;
  ink: string;
  pale: string;
}

export interface Linen {
  /** The exact undyed area: the strip's outline. */
  d: string;
  /** The strip's bounds, sampled from the same weft: the hit region. */
  bounds: Box;
}

/** The mockup's LCG, local so this module stays free of runtime imports. */
function lcg(n: number): () => number {
  let i = n >>> 0;
  return () => {
    i = (Math.imul(1664525, i) + 1013904223) >>> 0;
    return i / 4294967296;
  };
}

const mix = (x: number, y: number, t: number) => x + (y - x) * t;
const FLAX = ['#bfae8d', '#eee3bd', '#ebd7ae', '#fff6de', '#d0b287', '#f4ebd6'];

/** The weft at height v of the band, with the study's gentle wobble. */
export function weftOf(spec: Pick<LinenSpec, 'top' | 'foot'>): (x: number, v: number) => number {
  return (x, v) => mix(spec.top(x), spec.foot(x), v + 0.009 * Math.sin(x * 0.104 + v * 5) + 0.004 * Math.sin(x * 0.53 + v));
}

/** One run of a strip: its contour, its lane and its extent in x. */
export type LinenRun = Pick<LinenSpec, 'top' | 'foot' | 'a' | 'b'> & { x0: number; x1: number };

/** The strip's bounds, from the weft sampled every unit across its run. */
export function linenBounds(spec: LinenRun): Box {
  const weft = weftOf(spec);
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let x = spec.x0; ; x = Math.min(spec.x1, x + 1)) {
    y0 = Math.min(y0, weft(x, spec.a));
    y1 = Math.max(y1, weft(x, spec.b));
    if (x >= spec.x1) break;
  }
  return { x0: spec.x0, y0: Math.floor(y0 * 16) / 16, x1: spec.x1, y1: Math.ceil(y1 * 16) / 16 };
}

/** The strip as columns at most `step` units wide, each with its own local bounds: its shape for placement. */
export function linenColumns(spec: LinenRun, step = 40): Box[] {
  const out: Box[] = [];
  for (let x = spec.x0; x < spec.x1; x += step) out.push(linenBounds({ ...spec, x0: x, x1: Math.min(spec.x1, x + step) }));
  return out;
}

/**
 * Lay one repair into `pen` (already clipped to the woven band by the
 * caller). Replaces the dyed fibres inside the strip only: highlight and
 * shadow stitches, slubs along the local grain, loose flax. Returns the
 * strip's outline and bounds.
 */
export function layLinen(pen: Pen, spec: LinenSpec): Linen {
  const { a, b, picks: n, runs } = spec;
  const r = lcg(55067 + 13 * n + spec.seed);
  const weft = weftOf(spec);
  const stitch = (v: number, colour: string, width: number) => {
    for (const [x0, x1] of runs) pen.draw(pen.trace((x) => weft(x, v), 1, x0, x1), null, colour, width);
  };
  const between = (p: number, q: number, paint: string | Gradient) => {
    let out = '';
    for (const [x0, x1] of runs) {
      const cloth = pen.trace((x) => weft(x, p), 1, x0, x1);
      for (let x = Math.floor(x1); x > x0; x--) cloth.lineTo(x, weft(x, q));
      cloth.lineTo(x0, weft(x0, q)).closePath();
      pen.draw(cloth, paint);
      out += cloth.d;
    }
    return out;
  };
  let d = '';
  pen.layer(`repair/${spec.id}`, () => {
    d = between(a, b, spec.open ? '#10243d' : spec.ground);
    if (spec.open) {
      // Still away: bare warp, the picks to come marked by their own sheds.
      pen.loose(() => {
        for (const [x0, x1] of runs) {
          for (let x = x0 + 2.3; x < x1; x += 4.6) {
            const y = weft(x, a);
            const v = weft(x, b);
            const bend = r() * 1.8 - 0.9;
            const p = pen.path().moveTo(x, y);
            p.quadraticCurveTo(x + bend * 2, (v + y) / 2, x, v);
            pen.draw(p, null, '#907359', 1.8);
            pen.draw(p, null, '#ffe0a7', 0.77);
          }
        }
      });
      for (let j = 0; j <= n; j++) {
        const v = mix(a, b, j / n);
        stitch(v, spec.ink, 3.5);
        stitch(v, spec.pale, j === 0 || j === n ? 1.65 : 0.7);
      }
      return;
    }
    for (let i = 0; i <= n; i++) stitch(mix(a, b, i / n), `${spec.ink}bd`, 1);
    const pitch = (b - a) / n;
    const spread = n === 1 ? 0.56 : n === 3 ? 0.58 : 0.63;
    for (let j = 0; j < n; j++) {
      const start = a + pitch * j;
      const v0 = start + (0.5 - spread / 2) * pitch;
      const v1 = start + (0.5 + spread / 2) * pitch;
      between(v0, v1, '#c1a883');
      const sheen: Gradient = {
        kind: 'linear',
        id: `repair/${spec.id}/sheen${j}`,
        x0: 0,
        y0: 0,
        x1: 760,
        y1: 0,
        stops: Array.from({ length: 32 }, (_, k) => ({ at: k / 31, color: FLAX[(k * 3 + Math.floor(k / 5)) % FLAX.length], alpha: 1 })),
      };
      between(mix(v0, v1, 0.1), mix(v0, v1, 0.85), sheen);
      pen.loose(() => {
        // Picks over and under the warp, with small changes in thickness and twist.
        for (const [x0, x1] of runs) {
          for (let x = x0, idx = 0; x < x1; idx++, x += 2.31) {
            const y = weft(x, v0);
            const z = weft(x, v1);
            pen.line(x, y, x + 0.5, z, idx % 2 === 0 ? '#fbf4dfb3' : '#70533362', 0.64 + r() * 0.5);
            if (idx % 2 === 0) {
              const slubs = 3 + Math.round((z - y) / 6);
              for (let k = 0; k < slubs; k++) {
                const v = mix(v0, v1, (k + 0.42 + r() * 0.17) / slubs);
                const u = x + (k % 2) * 2.31;
                if (u + 4.3 > x1) continue;
                pen.line(u, weft(u, v), u + 2 + r() * 2.3, weft(u + 3, v), '#ffffefe0', 0.91);
              }
            }
          }
        }
      });
      stitch(v0, '#fff7dc', 0.93);
      stitch(v1, '#e6dabe', 0.72);
      const inner = n === 1 ? 7 : n === 3 ? 4 : 2;
      for (let q = 1; q < inner; q++) stitch(mix(v0, v1, q / inner), q % 2 ? '#fffdf1b8' : '#76614369', 0.73);
      pen.loose(() => {
        // Loose flax along the grain, never longer than a short run.
        for (const [x0, x1] of runs) {
          const fibres = Math.max(4, Math.round((104 * (x1 - x0)) / 760));
          for (let k = 0; k < fibres; k++) {
            const x = x0 + r() * Math.max(0, x1 - x0 - 4);
            const v = mix(v0, v1, r());
            const end = Math.min(x1, x + 3 + 22 * r());
            pen.draw(pen.trace((u) => weft(u, v), 0.8, x, end), null, r() > 0.5 ? '#fffef4c2' : '#9b794a70', 0.3 + 0.77 * r());
          }
        }
      });
    }
    stitch(a, spec.pale, 0.87);
    stitch(b, spec.pale, 0.77);
  });
  const boxes = runs.map(([x0, x1]) => linenBounds({ top: spec.top, foot: spec.foot, a, b, x0, x1 }));
  return { d, bounds: union(boxes) };
}

/** One tap target over the drawn cloth, in points, and the repairs it opens. */
export interface InspectTarget {
  /** Indices into the scene's repairs, in order. */
  repairs: number[];
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Tap targets for the repairs drawn at `width` points: each strip's own
 * measured bounds scaled from the logical grid, grown to at least `min`
 * points (44) and kept on the cloth. Targets that would overlap merge into
 * one, which opens every repair it covers as a single list.
 */
export function inspectTargets(regions: readonly Box[], width: number, logicalWidth = 760, logicalHeight = 504, min = 44): InspectTarget[] {
  if (!(width > 0)) return [];
  const k = width / logicalWidth;
  const height = logicalHeight * k;
  const fit = (lo: number, size: number, span: number) => {
    const s = Math.min(Math.max(size, min), span);
    return [Math.min(Math.max(lo - (s - size) / 2, 0), span - s), s] as const;
  };
  const sized = (repairs: number[], b: Box): InspectTarget => {
    const [left, w] = fit(b.x0 * k, (b.x1 - b.x0) * k, width);
    const [top, h] = fit(b.y0 * k, (b.y1 - b.y0) * k, height);
    return { repairs, left, top, width: w, height: h };
  };
  const hit = (p: InspectTarget, q: InspectTarget) =>
    p.left < q.left + q.width && q.left < p.left + p.width && p.top < q.top + q.height && q.top < p.top + p.height;
  let targets: { t: InspectTarget; box: Box }[] = [];
  regions.forEach((b, i) => {
    let merged = { t: sized([i], b), box: { ...b } };
    for (;;) {
      const clash = targets.find((o) => hit(o.t, merged.t));
      if (!clash) break;
      targets = targets.filter((o) => o !== clash);
      const box = {
        x0: Math.min(clash.box.x0, merged.box.x0),
        y0: Math.min(clash.box.y0, merged.box.y0),
        x1: Math.max(clash.box.x1, merged.box.x1),
        y1: Math.max(clash.box.y1, merged.box.y1),
      };
      merged = { t: sized([...clash.t.repairs, ...merged.t.repairs].sort((x, y) => x - y), box), box };
    }
    targets.push(merged);
  });
  return targets.map((o) => o.t).sort((p, q) => p.repairs[0] - q.repairs[0]);
}

/** A verse detail stitched over the linen, as its own tap target in points: where it covers the linen, it wins. */
export interface CoverTarget {
  key: string;
  label: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Owner decision 2026-12-22: details stitch over the linen. Each committed
 * detail whose bounds meet a repair's columns gets a target of its own drawn
 * bounds (scaled, kept on the cloth), laid above the linen's, so a tap there
 * is the detail's and its label is read, not the dates under the cloth.
 */
export function coverTargets(
  repairs: readonly { bounds: Box; boxes?: readonly Box[] }[],
  details: readonly { key: string; accessibilityLabel: string; bounds: Box }[],
  width: number,
  logicalWidth = 760,
  logicalHeight = 504,
): CoverTarget[] {
  if (!(width > 0) || repairs.length === 0) return [];
  const k = width / logicalWidth;
  const out: CoverTarget[] = [];
  const seen = new Set<string>();
  for (const d of details) {
    if (seen.has(d.key)) continue;
    if (!repairs.some((r) => (r.boxes ?? [r.bounds]).some((b) => overlaps(b, d.bounds)))) continue;
    seen.add(d.key);
    const x0 = Math.max(0, d.bounds.x0) * k;
    const y0 = Math.max(0, d.bounds.y0) * k;
    const x1 = Math.min(logicalWidth, d.bounds.x1) * k;
    const y1 = Math.min(logicalHeight, d.bounds.y1) * k;
    if (x1 <= x0 || y1 <= y0) continue;
    out.push({ key: d.key, label: d.accessibilityLabel, left: x0, top: y0, width: x1 - x0, height: y1 - y0 });
  }
  return out;
}

/** What a tap at (x, y) points lands on: a covering detail first, then the linen beneath it. */
export function clothHit(
  x: number,
  y: number,
  linen: readonly InspectTarget[],
  covers: readonly CoverTarget[],
): { kind: 'detail'; key: string } | { kind: 'linen'; repairs: number[] } | null {
  const inside = (t: { left: number; top: number; width: number; height: number }) =>
    x >= t.left && x < t.left + t.width && y >= t.top && y < t.top + t.height;
  const c = covers.find(inside);
  if (c) return { kind: 'detail', key: c.key };
  const l = linen.find(inside);
  return l ? { kind: 'linen', repairs: l.repairs } : null;
}

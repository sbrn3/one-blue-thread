// tapestry-art — keep only the drawing that can show in part of the cloth.
//
// Two callers: an offer's thumbnail (details.ts cropScene, one crop: `cull`),
// and a cloth sealed in several lights (scene.ts clothScene), which lays the
// same plate once per light, each seen only through that light's own bands
// (`visible`). Pure geometry: nothing is redrawn or restyled, only left out.

import type { Box } from './placement';
import type { Node } from './scene';

const { hypot, max, min } = Math;

export const PATH_SEGMENT = /[MLHVQCAZmlhvqcazSsTt][^MLHVQCAZmlhvqcazSsTt]*/g;
export const PATH_NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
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

const meets = (b: Box, c: Box, pad: number) => b.x1 + pad >= c.x0 && b.x0 - pad <= c.x1 && b.y1 + pad >= c.y0 && b.y0 - pad <= c.y1;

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
 * The node as it shows through `view` (a union of boxes): every draw keeps
 * only its contours that can reach it, in order, and a group whose clip lies
 * wholly outside is dropped. Null when nothing is left; the same node when
 * nothing goes. A contour outside a region can't change fill or stroke inside
 * it (Skia restarts dashes per contour). Anything unparsed is kept whole.
 */
export function cull(node: Node, view: readonly Box[]): Node | null {
  const shows = (b: Box, pad: number) => view.some((v) => meets(b, v, pad));
  if (node.kind === 'draw') {
    const parts = contoursOf(node, node.d);
    if (!parts) return node;
    // One logical unit for antialiasing, plus half a round-capped stroke.
    const pad = 1 + (node.style === 'stroke' ? node.width / 2 : 0);
    const kept = parts.filter((p) => shows(p.box, pad));
    if (kept.length === parts.length) return node;
    if (kept.length === 0) return null;
    return { ...node, d: kept.map((p) => p.text).join('') };
  }
  if (node.clip) {
    const clip = contoursOf(node, node.clip);
    if (clip && !clip.some((p) => shows(p.box, 1))) return null;
  }
  const items: Node[] = [];
  let same = true;
  for (const item of node.items) {
    const next = cull(item, view);
    if (next !== item) same = false;
    if (next) items.push(next);
  }
  if (same) return node;
  return items.length === 0 ? null : { ...node, items };
}

const POINT = /[MLQCAZhv]|-?\d+(?:\.\d+)?/g;

/**
 * Whether any contour of a path we emitted (absolute M L Q C A Z, and a
 * fleck's relative h v) has a box that meets `view`: end and control points,
 * and an arc by its reach. Stops at the first that does.
 */
function reaches(d: string, view: readonly Box[], pad: number): boolean {
  POINT.lastIndex = 0;
  const box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const hit = () => box.x0 <= box.x1 && view.some((v) => meets(box, v, pad));
  let cmd = '';
  let x = 0;
  let y = 0;
  let arc: number[] = [];
  let held: number | null = null;
  const to = (u: number, v: number, r = 0) => {
    if (u - r < box.x0) box.x0 = u - r;
    if (u + r > box.x1) box.x1 = u + r;
    if (v - r < box.y0) box.y0 = v - r;
    if (v + r > box.y1) box.y1 = v + r;
  };
  for (let m = POINT.exec(d); m; m = POINT.exec(d)) {
    const t = m[0];
    if (t >= 'A') {
      if (t === 'M') {
        if (hit()) return true;
        [box.x0, box.y0, box.x1, box.y1] = [Infinity, Infinity, -Infinity, -Infinity];
      }
      cmd = t;
      arc = [];
      held = null;
      continue;
    }
    const n = +t;
    if (cmd === 'h') to((x += n), y);
    else if (cmd === 'v') to(x, (y += n));
    else if (cmd === 'A') {
      arc.push(n);
      if (arc.length < 7) continue;
      const [rx, ry, , , , u, v] = arc;
      const reach = max(2 * max(rx, ry), hypot(u - x, v - y));
      to(x, y, reach);
      to(u, v, reach);
      [x, y, arc] = [u, v, []];
    } else if (held === null) held = n;
    else {
      to((x = held), (y = n));
      held = null;
    }
  }
  return hit();
}

/**
 * The node less every draw, and every clipped group, that can't show through
 * `view`. What stays is whole, path and all: the renderer smooths a long path
 * and its shortened copy differently, and an unchanged path is parsed once
 * however many lights draw it. Null when nothing is left.
 */
export function visible<N extends Node>(node: N, view: readonly Box[]): N | null {
  if (node.kind === 'draw') return reaches(node.d, view, 1 + (node.style === 'stroke' ? node.width / 2 : 0)) ? node : null;
  if (node.clip && !reaches(node.clip, view, 1)) return null;
  const items = node.items.flatMap((n) => visible(n, view) ?? []);
  return items.length === 0 ? null : { ...node, items };
}

/** How wide a slice of a mask each of its boxes covers (logical units). */
const SLAB = 40;

/**
 * Boxes that together hold everything inside a mask's outlines, in upright
 * slabs, so a band that dips across the cloth keeps a close fit.
 */
export function slabs(outlines: readonly (readonly (readonly [number, number])[])[]): Box[] {
  const out: Box[] = [];
  for (const points of outlines) {
    const own = new Map<number, Box>();
    points.forEach(([xa, ya], i) => {
      const [xb, yb] = points[(i + 1) % points.length];
      const [x0, x1, y0, y1] = [min(xa, xb), max(xa, xb), min(ya, yb), max(ya, yb)];
      for (let k = Math.floor(x0 / SLAB); k <= Math.floor(x1 / SLAB); k++) {
        const b = own.get(k);
        // An edge is counted whole in every slab it crosses: wider than needed, never narrower.
        if (!b) own.set(k, { x0: k * SLAB, y0, x1: (k + 1) * SLAB, y1 });
        else {
          b.y0 = min(b.y0, y0);
          b.y1 = max(b.y1, y1);
        }
      }
    });
    out.push(...own.values());
  }
  return out;
}

// tapestry-art S08 fidelity (plates e-return1, j-return1) — the shape of a
// band being woven in. loom.js draw(canvas, m, amount): the fell line stands
// at boundary(amount) across the whole width, the shuttle's light at
// W · (amount % 1) on it, and the picks already laid lower down (a pause's
// linen) change under a shuttle that crosses 1.22 times as fast. Here `p` is
// that amount within one step, 0 (the earlier cloth) to 1 (the next one), and
// the shape is the part of the next picture shown over the earlier one. Pure
// geometry; everything that runs per frame is a worklet over plain numbers.

import { H, W, Y0, Y1, boundary, intervalsOf, type BookArt, type WeaveSnapshot } from './scene';
import { tapestryArt } from './valley';

/** Samples of the band edge's ripple, evenly spaced from x = 0 to x = W (8 units apart). */
export const RIPPLE_SAMPLES = 96;
/** loom.js draw: fraction = clamp((amount - back + 1) * 1.22). */
export const SHUTTLE_LEAD = 1.22;
/** Reaches past a fell line's own stroke (4.5 wide), so the old line goes as the new one rises. */
export const FELL_LIP = 3;
/** How much of a step the shuttle takes to leave a resting place, or to come down onto one. */
export const SETTLE = 0.12;
/** The light at a resting place: the cloth's own resting glint lies under the grain, a little dimmer. */
export const REST_LIGHT = 0.8;

export type Point = { x: number; y: number };

export interface Reveal {
  /** The band being woven on its panel (1 at the foot), of `chapters`. */
  readonly band: number;
  readonly chapters: number;
  /** The art's ripple at RIPPLE_SAMPLES + 1 even places. */
  readonly ripple: readonly number[];
  /** [x0, x1] runs this step adds to the band; none for a reread of a woven band. */
  readonly runs: readonly (readonly [number, number])[];
  /**
   * The resting glint a part-read chapter shows on its open edge (scene.ts
   * seams), in the earlier picture and in the next one; null for a whole band.
   * While the step runs both are left out of the cloth (glint.ts) and the
   * shuttle carries the one light from `from` to `to`.
   */
  readonly from: Point | null;
  readonly to: Point | null;
}

/** Where a part-read chapter's shuttle rests, as scene.ts draws it; null when its last run reaches the edge. */
function restOf(art: BookArt, s: WeaveSnapshot, chapter: number, band: number): Point | null {
  const c = s.chapters.find((k) => k.chapter === chapter);
  const run = c ? intervalsOf(c).at(-1) : undefined;
  if (!run || run[1] >= W || band >= art.chapters) return null;
  const x = run[1];
  return { x, y: (boundary(art, band, x) + boundary(art, band - 1, x)) / 2 };
}

/** The verses `next` adds to the chapter, as runs across the cloth. */
function addedRuns(prev: WeaveSnapshot, next: WeaveSnapshot, chapter: number): [number, number][] {
  const after = next.chapters.find((c) => c.chapter === chapter);
  if (!after) return [];
  const had = new Set(prev.chapters.find((c) => c.chapter === chapter)?.covered ?? []);
  return intervalsOf({ ...after, covered: after.covered.filter((v) => !had.has(v)) });
}

/**
 * How `chapter` is woven in between two snapshots, on the panel holding
 * `panelChapter`. Null when the book has no tapestry or the chapter hangs on
 * another panel.
 */
export function revealOf(prev: WeaveSnapshot, next: WeaveSnapshot, panelChapter: number, chapter: number): Reveal | null {
  const art = tapestryArt(next.book, panelChapter);
  if (!art) return null;
  const band = Math.floor(chapter) - (art.first ?? 1) + 1;
  if (!(band >= 1 && band <= art.chapters)) return null;
  return {
    band,
    chapters: art.chapters,
    ripple: Array.from({ length: RIPPLE_SAMPLES + 1 }, (_, i) => art.ripple((i / RIPPLE_SAMPLES) * W)),
    runs: addedRuns(prev, next, chapter),
    from: restOf(art, prev, chapter, band),
    to: restOf(art, next, chapter, band),
  };
}

function unit(p: number): number {
  'worklet';
  return Math.max(0, Math.min(1, p));
}

/** scene.ts boundary() at any `amount` of bands, from the sampled ripple. */
export function edgeAt(r: Reveal, amount: number, x: number): number {
  'worklet';
  const n = r.ripple.length - 1;
  const f = unit(x / W) * n;
  const i = Math.min(n - 1, Math.floor(f));
  const ripple = r.ripple[i] + (r.ripple[i + 1] - r.ripple[i]) * (f - i);
  const t = amount / r.chapters;
  return Y1 + (Y0 - Y1) * t + Math.sin(t * Math.PI) * ripple;
}

/** The band's edge from xa to xb (either way), a point at every sample between. */
function edge(r: Reveal, amount: number, xa: number, xb: number, dy: number): Point[] {
  'worklet';
  const step = W / (r.ripple.length - 1);
  const count = Math.max(1, Math.ceil(Math.abs(xb - xa) / step - 1e-6));
  const out: Point[] = [];
  for (let i = 0; i <= count; i++) {
    const x = xa + ((xb - xa) * i) / count;
    out.push({ x, y: Math.max(Y0, Math.min(Y1, edgeAt(r, amount, x) + dy)) });
  }
  return out;
}

const box = (x1: number, y0: number, y1: number): Point[] => {
  'worklet';
  return [{ x: 0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: 0, y: y1 }];
};

/**
 * The part of the next picture shown at `p`, as closed clockwise polygons
 * (their union; none at 0, the whole cloth at 1):
 * - the new band, across the whole width, up to the risen fell line;
 * - the rest of the woven area, above and below that band, left of the shuttle.
 * The border and its counting diamonds wait for the end, as loom.js counts
 * whole bands only. With no rising band (a pause, or a reread of cloth already
 * woven) the next picture is laid in from the left.
 */
export function revealShape(r: Reveal | null, p: number): Point[][] {
  'worklet';
  const t = unit(p);
  if (t <= 0) return [];
  if (t >= 1) return [box(W, 0, H)];
  if (!r || r.runs.length === 0) return [box(W * t, 0, H)];
  const crossed = W * unit(t * SHUTTLE_LEAD);
  return [
    [...edge(r, r.band - 1 + t, 0, W, 0), ...edge(r, r.band - 1, W, 0, FELL_LIP)],
    [{ x: 0, y: Y0 }, { x: crossed, y: Y0 }, ...edge(r, r.band, crossed, 0, -FELL_LIP)],
    [...edge(r, r.band - 1, 0, crossed, 0), { x: crossed, y: Y1 }, { x: 0, y: Y1 }],
  ];
}

/** The risen fell line at `p`, one open line per run (none when no band rises, or at either end). */
export function fellRuns(r: Reveal | null, p: number): Point[][] {
  'worklet';
  if (!r || p <= 0 || p >= 1) return [];
  return r.runs.map(([x0, x1]) => edge(r, r.band - 1 + p, x0, x1, 0));
}

function ease(t: number): number {
  'worklet';
  const u = unit(t);
  return u * u * (3 - 2 * u);
}

/** How far down onto its next resting place the shuttle is, 0 to 1: at rest as it reaches the band's open edge. */
function landed(r: Reveal, t: number): number {
  'worklet';
  if (!r.to) return 0;
  const arrives = r.runs.length > 0 ? 1 : r.to.x / W;
  return ease((t - arrives) / SETTLE + 1);
}

/**
 * Where the shuttle's light is at `p`: crossing what this step weaves, on its
 * fell line. In a part-read chapter it sets out from the earlier resting place
 * and comes to rest exactly on the next one (a reread's as the wipe passes it).
 */
export function shuttleAt(r: Reveal, p: number): Point {
  'worklet';
  const t = unit(p);
  const rising = r.runs.length > 0;
  const end = r.to ? r.to.x : rising ? r.runs[r.runs.length - 1][1] : W;
  const x0 = rising ? r.runs[0][0] : 0;
  let x = rising ? x0 + (end - x0) * t : Math.min(end, W * t);
  let y = edgeAt(r, rising ? r.band - 1 + t : r.band, x);
  if (r.to) y += (r.to.y - y) * landed(r, t);
  if (r.from) {
    const away = ease(t / SETTLE);
    x = r.from.x + (x - r.from.x) * away;
    y = r.from.y + (y - r.from.y) * away;
  }
  return { x, y };
}

/**
 * How bright the shuttle's light is at `p`: full from the first pick to the
 * last, out at either end. At a resting place it is as bright as the glint it
 * takes over from, or hands over to, so neither change shows.
 */
export function shuttleLight(r: Reveal | null, p: number): number {
  'worklet';
  if (p <= (r?.from ? 0 : 0.004) || p >= (r?.to ? 1 : 0.996)) return 0;
  if (!r) return 1;
  const resting = Math.max(landed(r, p), r.from ? 1 - ease(p / SETTLE) : 0);
  return 1 - (1 - REST_LIGHT) * resting;
}

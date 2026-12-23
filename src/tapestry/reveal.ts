// tapestry-art S08 fidelity (plates e-return1, j-return1) — the shape of a
// band being woven in. loom.js draw(canvas, m, amount): the fell line stands
// at boundary(amount) across the whole width, the shuttle's light at
// W · (amount % 1) on it, and the picks already laid lower down (a pause's
// linen) change under a shuttle that crosses 1.22 times as fast. Here `p` is
// that amount within one step, 0 (the earlier cloth) to 1 (the next one), and
// the shape is the part of the next picture shown over the earlier one. Pure
// geometry; everything that runs per frame is a worklet over plain numbers.

import { H, W, Y0, Y1, intervalsOf, type WeaveSnapshot } from './scene';
import { tapestryArt } from './valley';

/** Samples of the band edge's ripple, evenly spaced from x = 0 to x = W (8 units apart). */
export const RIPPLE_SAMPLES = 96;
/** loom.js draw: fraction = clamp((amount - back + 1) * 1.22). */
export const SHUTTLE_LEAD = 1.22;
/** Reaches past a fell line's own stroke (4.5 wide), so the old line goes as the new one rises. */
export const FELL_LIP = 3;

export type Point = { x: number; y: number };

export interface Reveal {
  /** The band being woven on its panel (1 at the foot), of `chapters`. */
  readonly band: number;
  readonly chapters: number;
  /** The art's ripple at RIPPLE_SAMPLES + 1 even places. */
  readonly ripple: readonly number[];
  /** [x0, x1] runs this step adds to the band; none for a reread of a woven band. */
  readonly runs: readonly (readonly [number, number])[];
  /** [x0, x1] runs the chapter has once the step is woven: where a reread's light has cloth to cross. */
  readonly woven: readonly (readonly [number, number])[];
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
    woven: next.chapters.filter((c) => c.chapter === chapter).flatMap((c) => intervalsOf(c)),
  };
}

function unit(p: number): number {
  'worklet';
  return Math.max(0, Math.min(1, p));
}

/**
 * The clock every step is woven by. Each step owns one stretch of it, from its
 * own start to 1 past it, and a later step's start lies beyond every earlier
 * stretch. The clock moves on the UI thread as soon as it is set, the pictures
 * only when React commits them, so a step's layers read the clock through
 * their own start: set on to the next step they stand complete, and one not
 * yet reached shows nothing woven. No step can show another's progress.
 */
export const STEP_SPAN = 2;

/** 0..1: how far the step that starts at `start` is woven when the clock stands at `clock`. */
export function stepProgress(clock: number, start: number): number {
  'worklet';
  return unit(clock - start);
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

/**
 * The cloth's solid part, [top, bottom]: from just inside the top border's
 * edge to just inside the bottom one's, every cloth is opaque right across, so
 * the next picture laid over an earlier one hides it there completely.
 */
export const BODY = [4, 457] as const;
/** How far the edging (borders' outer edges, fringe) reaches into the body, so the two never part at a seam. */
const SEAM = 1;

/**
 * Where the next picture shows while the earlier one lies whole beneath it in
 * BODY: what is woven so far, and always the edging outside BODY, which is the
 * same on every cloth and thin enough that two copies would show as heavier
 * threads. The earlier picture never waits on the progress, so whatever `p`
 * a frame is drawn with, late or not, one picture or the other is everywhere.
 */
export function clothShape(r: Reveal | null, p: number): Point[][] {
  'worklet';
  if (p >= 1) return [box(W, 0, H)];
  return [box(W, 0, BODY[0] + SEAM), box(W, BODY[1] - SEAM, H), ...revealShape(r, p)];
}

/** The risen fell line at `p`, one open line per run (none when no band rises, or at either end). */
export function fellRuns(r: Reveal | null, p: number): Point[][] {
  'worklet';
  if (!r || p <= 0 || p >= 1) return [];
  return r.runs.map(([x0, x1]) => edge(r, r.band - 1 + p, x0, x1, 0));
}

/** Where the shuttle's light is at `p`: crossing what this step weaves, on its fell line. */
export function shuttleAt(r: Reveal, p: number): Point {
  'worklet';
  const t = unit(p);
  if (r.runs.length === 0) return { x: W * t, y: edgeAt(r, r.band, W * t) };
  const x0 = r.runs[0][0];
  const x = x0 + (r.runs[r.runs.length - 1][1] - x0) * t;
  return { x, y: edgeAt(r, r.band - 1 + t, x) };
}

/**
 * Whether the shuttle's light shows at `p`: from the first pick to the last,
 * and on a reread, which is laid in across the whole cloth, only while it is
 * over the chapter's own threads, never over bare warp.
 */
export function shuttleLit(r: Reveal | null, p: number): boolean {
  'worklet';
  if (p <= 0.004 || p >= 0.996) return false;
  if (!r || r.runs.length > 0) return true;
  const { x } = shuttleAt(r, p);
  return r.woven.some(([x0, x1]) => x >= x0 && x <= x1);
}

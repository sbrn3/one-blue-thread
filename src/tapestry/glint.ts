// tapestry-art S08 fidelity (plate e-return1) — the shuttle's glint. While a
// seal's new band (or a replay step) is woven in, a small star with a warm
// glow rides the fell line, the top edge of the band being woven, at the
// shuttle's place across the cloth (loom.js draw: light(x, frontier(x), 40)
// and star(x, frontier(x), 13)). Pure geometry, no React.

import { W, boundary } from './scene';
import { tapestryArt } from './valley';

/** Samples of the fell line across the cloth, evenly spaced from x = 0 to x = W. */
export const FELL_SAMPLES = 39;
/** The glow's radius and the star's, in logical units (loom.js). */
export const GLINT_GLOW_R = 40;
export const GLINT_STAR_R = 13;
/** loom.js: a '#ffc853e3' glow fading to clear, and an ivory '#fff1bd' star. */
export const GLINT_GLOW = '#ffc853e3';
export const GLINT_GLOW_FADE = '#ffc85300';
export const GLINT_STAR = '#fff1bd';

/**
 * The fell line of `chapter`'s band on the panel holding `panelChapter`: its
 * top edge's y at FELL_SAMPLES evenly spaced x. Null when the book has no
 * tapestry or the chapter is not on that panel.
 */
export function fellLine(book: string, panelChapter: number, chapter: number): number[] | null {
  const art = tapestryArt(book, panelChapter);
  if (!art) return null;
  const band = Math.floor(chapter) - (art.first ?? 1) + 1;
  if (!(band >= 1 && band <= art.chapters)) return null;
  return Array.from({ length: FELL_SAMPLES }, (_, i) => boundary(art, band, (i / (FELL_SAMPLES - 1)) * W));
}

/** The fell line's y at the shuttle's progress p (0..1 across the cloth), by linear interpolation. */
export function fellAt(fell: readonly number[], p: number): number {
  'worklet';
  const n = fell.length;
  if (n === 0) return 0;
  if (n === 1) return fell[0];
  const f = Math.max(0, Math.min(1, p)) * (n - 1);
  const i = Math.min(n - 2, Math.floor(f));
  return fell[i] + (fell[i + 1] - fell[i]) * (f - i);
}

/** The star's outline centred on the origin (loom.js star, w = 1). */
export function glintStarPath(r = GLINT_STAR_R): string {
  const k = (v: number) => Math.round(v * 1000) / 1000;
  const a = k(r * 0.065);
  const b = k(r * 0.09);
  return [
    `M0 ${-r}`,
    `Q${a} ${-b} ${r} 0`,
    `Q${a} ${b} 0 ${r}`,
    `Q${-a} ${b} ${-r} 0`,
    `Q${-a} ${-b} 0 ${-r}`,
    'Z',
  ].join(' ');
}

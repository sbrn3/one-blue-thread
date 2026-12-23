// tapestry-art S08 fidelity (plate e-return1) — the shuttle's glint. While a
// seal's new band (or a replay step) is woven in, a small star with a warm
// glow rides the rising fell line at the shuttle's place across the cloth
// (reveal.ts; loom.js draw: light(x, frontier(x), 40) and star(x, frontier(x),
// 13)). Pure geometry, no React.

/** The glow's radius and the star's, in logical units (loom.js). */
export const GLINT_GLOW_R = 40;
export const GLINT_STAR_R = 13;
/** loom.js: a '#ffc853e3' glow fading to clear, and an ivory '#fff1bd' star. */
export const GLINT_GLOW = '#ffc853e3';
export const GLINT_GLOW_FADE = '#ffc85300';
export const GLINT_STAR = '#fff1bd';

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

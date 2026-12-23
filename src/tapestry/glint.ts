// tapestry-art S08 fidelity (plate e-return1) — the shuttle's glint. While a
// seal's new band (or a replay step) is woven in, a small star with a warm
// glow rides the rising fell line at the shuttle's place across the cloth
// (reveal.ts; loom.js draw: light(x, frontier(x), 40) and star(x, frontier(x),
// 13)). Pure geometry, no React.
//
// A part-read chapter's finished picture has a glint of its own at rest on the
// open edge (scene.ts seams). While that chapter is woven in, the cloth is
// drawn without it: sliced by the reveal's shape it showed as a block of gold.

import { boundsOf, type Group, type Scene } from './scene';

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

/**
 * `scene` without the glint resting at `at`, every other node kept as it is
 * (so recorded paths are reused); the scene itself when there is none there.
 */
export function withoutRestingGlint(scene: Scene, at: { x: number; y: number }): Scene {
  let found = false;
  const items = scene.root.items.map((n) => {
    if (n.kind !== 'group' || n.id !== 'seams') return n;
    // The seams are strokes; the only fills among them are the resting glints.
    const kept = n.items.filter((k) => {
      if (k.kind !== 'draw' || k.style !== 'fill') return true;
      const b = boundsOf(k.d);
      return Math.hypot((b.x0 + b.x1) / 2 - at.x, (b.y0 + b.y1) / 2 - at.y) > 1;
    });
    if (kept.length === n.items.length) return n;
    found = true;
    return { ...n, items: kept } satisfies Group;
  });
  return found ? { ...scene, root: { ...scene.root, items } } : scene;
}

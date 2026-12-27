// tapestry-art S04 — landscapes for the wider canon: river, sea, fields,
// desert and peaks, woven from the edition's own engravings
// (src/ui/art/geometry.ts landscapePaths) rather than new assets.
//
// Each family's 390 × 134 engraving is mapped once into the panel's logical
// 760 × 504 world: the land is widened to the full loom and lifted a quarter
// taller so it fills the woven area (y 41…420) instead of squeezing a whole
// picture into one thin band; the sky keeps true proportions (the sun stays a
// disc) and is anchored so the sun sits where it rose behind the ridges.
//
// One walk over the same paths, under the same mapping, draws both passes:
// - ink: every paint a print role (Read crops it per chapter, any light);
// - cloth: the paper shapes become ranked dye layers from far to near, each
//   seamed with a doubled thread; the engraving's hatching becomes the
//   stitching, in a thread that reads against the dye beneath it; the
//   panel's own seed scatters weft streaks in the sky and glints on water.
// The walk emits every support and exclusion mask from the very path it
// draws, so both passes register exactly. Nothing here reads the clock, the
// log or Math.random().

import { bundledChapterCount } from '../text';
import type { Light } from '../ui/tokens';
import { LANDSCAPE_ASPECT, MARK_GOLD, landscapePaths, type ArtLayer, type ArtPath, type Paint } from '../ui/art/geometry';
import { baseFamilyOf, bindingFor, engravingTreatment, sceneFor, type Family, type SceneId } from '../ui/art/registry';
import {
  COAST_DYES,
  HEADER_RATIO,
  SCENE_VERSION,
  W,
  Y0,
  Y1,
  PANEL_CHAPTERS,
  boundary,
  boundsOf,
  objectSeed,
  panelOf,
  panelSeed,
  panelSize,
  panelViews,
  q16,
  seed,
  type BookArt,
  type Scene,
  Pen,
  type SupportKind,
} from './scene';

const { sin, cos } = Math;

/**
 * Every family is woven: S04's river, sea, fields, desert and peaks, and S05's
 * stars, garden, vines and city. A chapter with a picture of its own (Psalm
 * 23's relief, Psalm 119's lamp, Genesis 1's first waters…) keeps it as a
 * landmark set into its book's landscape (see Landmarks below).
 */
export type TextileFamily = Family;
export const TEXTILE_FAMILIES: readonly TextileFamily[] = ['river', 'sea', 'fields', 'desert', 'peaks', 'stars', 'garden', 'vines', 'city'];

/** Books with a bespoke tapestry of their own, which take precedence over their family. */
const DEDICATED = new Set(['james', 'ecclesiastes']);

/** The family a book's hanging is woven in, or null (dedicated, unsupported or unknown). */
export function textileFamily(book: string): TextileFamily | null {
  if (DEDICATED.has(book)) return null;
  const family = baseFamilyOf(book);
  return family && (TEXTILE_FAMILIES as readonly string[]).includes(family) ? (family as TextileFamily) : null;
}

// ---------------------------------------------------------------------------
// The mapping from the engraving's 390 × 134 into the panel's world

const ART_W = 390;
const ART_H = 134;
/** Horizontal scale: the engraving spans the loom. */
export const SX = W / ART_W;
/** Vertical scale of the land: a quarter taller than true, so it fills the woven area. */
export const SY = SX * 1.283;
/** Where the engraving's top edge lands, so its foot meets the foot of the woven area. */
export const TOP = Y1 - ART_H * SY;
/** The engraving's sun row: the sky is anchored here, in true proportion. */
const SUN_ROW = 40;
const SKY_TOP = TOP + SUN_ROW * (SY - SX);
/** Below the farthest ridges of every family (their crests lie above engraving row 85). */
export const HORIZON = TOP + 90 * SY;

interface Mapping {
  kx: number;
  ky: number;
  dy: number;
  /** Horizontal offset (S05 cartouches); none for the panel's own landscape. */
  dx?: number;
}
const LAND: Mapping = { kx: SX, ky: SY, dy: TOP };
const SKY: Mapping = { kx: SX, ky: SX, dy: SKY_TOP };

const TOKEN = /([A-Za-z])|([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g;
const ARITY: Readonly<Record<string, number>> = { M: 2, L: 2, C: 6, Q: 4, S: 4, T: 2, A: 7, Z: 0 };
const f = (v: number) => String(q16(v));

/**
 * An engraving path (geometry.ts emits absolute commands only) in world
 * units, as M, L, Q, C, A and Z alone: a smooth S or T is spelt out as the
 * curve it stands for, so every reader of the scene's paths (pointsOf, the
 * placement rules) sees each control point. The mapping is axis-aligned, so a
 * circular arc becomes an exact axis-aligned elliptical arc.
 */
export function worldPath(d: string, m: Mapping): string {
  const tok = d.match(TOKEN) ?? [];
  let out = '';
  let cmd = '';
  let prev = '';
  let i = 0;
  // Pen position and the last control point, in engraving units.
  let x = 0;
  let y = 0;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  const dx = m.dx ?? 0;
  const P = (u: number, v: number) => `${f(u * m.kx + dx)} ${f(v * m.ky + m.dy)}`;
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) {
      cmd = tok[i++];
      if (ARITY[cmd] === undefined) throw new Error(`unsupported path command ${cmd}`);
      if (cmd === 'Z') {
        out += 'Z';
        x = sx;
        y = sy;
        prev = 'Z';
        continue;
      }
    } else if (!cmd) throw new Error('path data starts without a command');
    const n = ARITY[cmd];
    const v = tok.slice(i, i + n).map(Number);
    if (v.length < n || v.some((q) => !Number.isFinite(q))) throw new Error(`bad ${cmd} in ${d.slice(0, 40)}`);
    i += n;
    switch (cmd) {
      case 'M':
        out += `M${P(v[0], v[1])}`;
        [x, y, sx, sy] = [v[0], v[1], v[0], v[1]];
        break;
      case 'L':
        out += `L${P(v[0], v[1])}`;
        [x, y] = [v[0], v[1]];
        break;
      case 'Q':
      case 'T': {
        const smooth = cmd === 'T';
        const [qx, qy] = smooth ? (prev === 'Q' || prev === 'T' ? [2 * x - cx, 2 * y - cy] : [x, y]) : [v[0], v[1]];
        const [ex, ey] = smooth ? [v[0], v[1]] : [v[2], v[3]];
        out += `Q${P(qx, qy)} ${P(ex, ey)}`;
        [cx, cy, x, y] = [qx, qy, ex, ey];
        break;
      }
      case 'C':
      case 'S': {
        const smooth = cmd === 'S';
        const [ax, ay] = smooth ? (prev === 'C' || prev === 'S' ? [2 * x - cx, 2 * y - cy] : [x, y]) : [v[0], v[1]];
        const rest = smooth ? v : v.slice(2);
        out += `C${P(ax, ay)} ${P(rest[0], rest[1])} ${P(rest[2], rest[3])}`;
        [cx, cy, x, y] = [rest[0], rest[1], rest[2], rest[3]];
        break;
      }
      case 'A': {
        const round = Math.abs(v[0] - v[1]) < 1e-6;
        out += `A${f(v[0] * m.kx)} ${f(v[1] * m.ky)} ${round ? 0 : f(v[2])} ${v[3]} ${v[4]} ${P(v[5], v[6])}`;
        [x, y] = [v[5], v[6]];
        break;
      }
    }
    prev = cmd;
    if (cmd === 'M') cmd = 'L';
  }
  return out;
}

// ---------------------------------------------------------------------------
// Dyes: the dawn palette the plate is drawn in; S06 recolours each seal's own
// threads to the light it was sealed in (COAST_DYES)

const D = COAST_DYES.dawn;
const PAPER = '#ffdfa1';
const SHADOW = '#0b1c44';
const IVORY = '#fff1bd';
const SEA = '#145c83';
const FOAM = '#c9f5e9';

/** Ranked dye layers, far to near, for the broad surfaces of each part of the engraving. */
type Ramp = Readonly<Record<'hills' | 'valley' | 'banks', readonly string[]>>;
const RAMP: Readonly<Record<TextileFamily, Ramp>> = {
  river: { hills: [D[1], D[6], D[5]], valley: ['#245a50'], banks: [D[7], D[8]] },
  sea: { hills: [D[1], D[6], D[5]], valley: [D[5]], banks: [D[7]] },
  fields: { hills: [D[1], D[6]], valley: ['#3c7665', D[8]], banks: [D[7]] },
  desert: { hills: ['#f0b46a', D[7]], valley: ['#d98a3d', D[8]], banks: [D[7]] },
  peaks: { hills: [D[1], D[6], D[5]], valley: ['#245a50'], banks: [D[7], D[8]] },
  stars: { hills: [D[6], D[5]], valley: ['#245a50'], banks: [D[7]] },
  garden: { hills: [D[1], D[6], D[5]], valley: ['#3c7665'], banks: [D[7], D[8]] },
  vines: { hills: [D[1], D[6]], valley: ['#3c7665', '#6f8f3a'], banks: [D[7]] },
  city: { hills: [D[1], D[6], D[5]], valley: ['#245a50'], banks: [D[7], D[8]] },
};
/** The small shapes a family cuts in paper: houses, sails, fronds and grain. */
const DETAIL: Readonly<Record<TextileFamily, string>> = {
  river: '#ebb96a',
  sea: IVORY,
  fields: '#ebb96a',
  desert: '#3c7665',
  peaks: '#ebb96a',
  stars: '#ebb96a',
  garden: '#6f9a4e',
  vines: '#ebb96a',
  city: '#ebb96a',
};
/** Leaves cut in paper: the garden's olive crowns, the vineyard's sprigs. */
const LEAF = '#8fb85a';

const hex2 = (a: number) => Math.max(0, Math.min(255, Math.round(a * 255))).toString(16).padStart(2, '0');
const withAlpha = (colour: string, a: number) => (a >= 1 ? colour : `${colour}${hex2(a)}`);
function luma(colour: string): number {
  const ch = (k: number) => parseInt(colour.slice(1 + 2 * k, 3 + 2 * k), 16) / 255;
  return 0.299 * ch(0) + 0.587 * ch(1) + 0.114 * ch(2);
}
/** A thread that reads against the dye beneath it. */
const threadOn = (dye: string) => (luma(dye) > 0.55 ? D[4] : IVORY);

// ---------------------------------------------------------------------------
// The walk

/** A surface the engraving fills edge to edge (ridge, field, bank, sea), as opposed to a detail. */
const isSurface = (p: ArtPath) => p.fill === 'paper' && /^M-|^M0[ .]/.test(p.d) && spans(p.d);
/** Whether a path reaches across the engraving (a sprig that happens to start at its left edge does not). */
const spans = (d: string) => (d.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).some((v, i) => i % 2 === 0 && Number(v) >= 380);

interface Walk {
  family: TextileFamily;
  /** Undefined on the ink pass. */
  cloth?: { r: () => number };
}

const PRINT_ROLE: Readonly<Record<string, string>> = { ink: '@ink', paper: '@ground', sun: '@accent', shade: '@shade', shine: '@ground' };

function walk(pen: Pen, layer: ArtLayer, w: Walk) {
  const { family, cloth } = w;
  let hills = 0;
  let valley = 0;
  let banks = 0;
  let doors = 0;
  /** The dye under the hatching now being stitched. */
  let tone: string = D[0];
  const town: string[] = [];
  const trees: string[] = [];
  const fronds: string[] = [];
  const grain: string[] = [];
  /** S05: olive crowns and vine leaves cut in paper, vine stems, the vineyard's foreground leaves. */
  const leaves: string[] = [];
  const stems: string[] = [];
  const near: string[] = [];

  const visit = (l: ArtLayer) => {
    // The stars keep their constellations on the cloth; elsewhere the sky is dyed plain.
    if (l.name === 'moon' || (cloth && l.name === 'constellation' && family !== 'stars')) return;
    const m = l.key === 'sky' || l.key.startsWith('sky/') ? SKY : LAND;
    pen.layer(l.key, () => {
      l.items.forEach((it, i) => {
        if ('items' in it) {
          if (it.name === 'boat') {
            const hull = it.items.find((p): p is ArtPath => !('items' in p) && p.fill === 'paper');
            if (hull) pen.protect('boat', worldPath(hull.d, m));
          }
          visit(it);
          return;
        }
        const d = worldPath(it.d, m);
        const shape = pen.path().add(d);
        const next = l.items[i + 1];
        const water =
          it.fill === 'paper' &&
          ((l.name === 'valley' && next !== undefined && 'items' in next && next.name === 'water') ||
            (l.name === 'lake' && isSurface(it)));
        const surface = !water && isSurface(it);
        const leafy =
          it.fill === 'paper' &&
          ((family === 'garden' && l.name === 'valley') ||
            (family === 'vines' && ((l.name === 'valley' && valley >= 2) || l.name === 'foreground')));

        // Supports and exclusion masks, from the very path drawn.
        if (water) {
          pen.support({ id: family === 'sea' ? 'water/sea' : 'water/river', kind: 'water', d, depth: family === 'sea' ? 3 : 4 });
        } else if (surface) {
          const top = l.name;
          if (top === 'hills') {
            pen.support({ id: `hills/ridge${hills}`, kind: 'ridge', d, depth: hills });
            if (hills === 0) pen.support({ id: 'sky/open', kind: 'sky', d: openSky(it.d), depth: 0 });
            hills++;
          } else if (top === 'banks') {
            pen.support({ id: banks === 0 ? 'bank/right' : 'bank/left', kind: 'bank', d, depth: 6 });
            banks++;
          } else {
            const kind: SupportKind = (family === 'fields' || family === 'vines') && valley > 0 ? 'field' : 'slope';
            pen.support({ id: `${kind}/${valley}`, kind, d, depth: 3 + valley });
            valley++;
          }
        } else if (family === 'sea' && l.name === 'lake' && it.fill === 'paper') {
          // S12: a far boat's paper outline (hull and sails): no verse detail lies over it.
          pen.protect('boat', d);
        } else if (it.fill === 'ink' && l.name === 'lake') {
          pen.support({ id: 'shore/rocks', kind: 'bank', d, depth: 5 });
        } else if (it.fill === 'ink' && (l.name === 'valley' || l.name === 'stone') && family !== 'desert') trees.push(d);
        else if (it.fill === 'paper' && l.name === 'valley' && family === 'fields') town.push(d);
        else if (it.fill === 'paper' && ((l.name === 'valley' && family === 'vines' && valley < 2) || l.name === 'stone')) {
          town.push(d);
          // S12: each arched doorway the city cuts in its buildings is a support, from the very path drawn.
          if (family === 'city') for (const door of doorways(d)) pen.support({ id: `city/door${doors++}`, kind: 'doorway', d: door, depth: 4 });
        }
        else if (it.fill === 'paper' && l.name === 'valley' && family === 'desert') fronds.push(d);
        else if (it.fill === 'paper' && l.name === 'grainheads') grain.push(d);
        else if (leafy && l.name === 'foreground') near.push(d);
        else if (leafy) leaves.push(d);
        else if (family === 'vines' && l.name === 'foreground' && it.fill === 'none') stems.push(d);

        if (!cloth) {
          // The ink pass: print roles only, so the reading light resolves them.
          const fill = it.fill === 'none' ? null : withRole(it.fill, l.name === 'constellation' ? 0.5 : 1);
          const stroke = it.stroke === 'none' ? null : withRole(it.stroke, it.opacity);
          if (fill && !stroke) pen.draw(shape, fill);
          else if (fill || stroke) pen.draw(shape, fill, stroke, it.width * INK_WEIGHT);
          return;
        }

        // The cloth.
        const k = scaleOf(m);
        if (water) {
          tone = SEA;
          pen.draw(shape, SEA);
          glints(pen, shape.d, cloth.r, family);
          pen.draw(shape, null, SHADOW + '99', 3);
          pen.draw(shape, null, '#9ce0d7', 1.3);
          return;
        }
        if (surface) {
          const part = l.name === 'hills' ? 'hills' : l.name === 'banks' ? 'banks' : 'valley';
          const ramp = RAMP[family][part];
          const rank = part === 'hills' ? hills - 1 : part === 'banks' ? banks - 1 : valley - 1;
          tone = ramp[Math.min(rank, ramp.length - 1)];
          pen.draw(shape, tone);
          pen.draw(shape, null, SHADOW + '80', 2.8);
          pen.draw(shape, null, l.name === 'hills' ? PAPER : threadOn(tone), 1.26);
          return;
        }
        if (it.fill !== 'none') {
          const sunY = SKY_TOP + SUN_ROW * SX;
          const fill =
            it.fill === 'ink'
              ? D[4]
              : it.fill === 'sun'
                ? l.name === 'sun'
                  ? pen.linear(sunY - 17 * SX, 34 * SX, ['#fffac9', '#ffe49a', '#ffbe59'])
                  : GOLD
                : it.fill === 'paper'
                  ? leafy
                    ? LEAF
                    : detailDye(family, l.name)
                  : it.fill;
          // A tree or rock keeps a fine light edge; a cut shape a dark one.
          const edge = it.stroke === 'none' ? null : it.fill === 'ink' ? IVORY + 'c0' : D[4];
          pen.draw(shape, fill, edge, Math.max(0.5, it.width * k * (it.fill === 'ink' ? 0.6 : 1)));
          return;
        }
        // A stroke alone: hatching, rays, foam, a highlight cut.
        let colour: string;
        if (l.name === 'sun') colour = it.stroke === 'paper' ? '#b75b32' : IVORY;
        else if (l.name === 'air') colour = '#fff4c9';
        else if (l.name === 'swallows') colour = D[4];
        else if (l.name === 'water') colour = FOAM;
        else if (l.name === 'firmament' || l.name === 'constellation') colour = '#ffe49a';
        else if (it.stroke === 'paper') colour = IVORY;
        else colour = tone === SEA ? FOAM : threadOn(tone);
        const alpha = l.name === 'sun' && it.stroke === 'paper' ? 0.45 : it.opacity * 0.92;
        pen.draw(shape, null, withAlpha(colour, alpha), Math.max(0.5, it.width * k));
      });
      if (l.name === 'sun') {
        const sun = SUN_X[family];
        pen.protect('sun', pen.path().circle(sun * SX, SKY_TOP + SUN_ROW * SX, 26 * SX));
      }
    });
  };
  for (const it of layer.items) if ('items' in it) visit(it);

  if (town.length) pen.protect('town', town.join(''));
  if (trees.length) pen.protect('trees', trees.join(''));
  if (fronds.length) pen.protect('palms', fronds.join(''));
  if (grain.length) pen.occlude('grainheads', grain.join(''));
  // S05: the city's walls are a built surface; the garden's olives and the
  // vineyard's leaves are protected; the vine's stems carry what may perch.
  if (family === 'city' && town.length) pen.support({ id: 'city/walls', kind: 'ledge', d: town.join(''), depth: 4 });
  if (leaves.length) pen.protect(family === 'garden' ? 'olives' : 'vines', leaves.join(''));
  if (stems.length) pen.support({ id: 'vine/stems', kind: 'branch', d: stems.join(''), depth: 7 });
  if (near.length) pen.occlude('vine/leaves', near.join(''));
}

/** The arched subpaths of a building's path (geometry.ts town: a door is two jambs under a half-circle arch). */
function doorways(d: string): string[] {
  return d.split(/(?=M)/).filter((sub) => /^M[^A]*L[^A]*A[\d. -]+L[^A]*Z$/.test(sub));
}

const GOLD = '#ffcc6a';
/** The engraving's sun column (geometry.ts sky): to the left over the sea. */
const SUN_X: Readonly<Record<TextileFamily, number>> = {
  river: 247, sea: 121, fields: 247, desert: 247, peaks: 247, stars: 247, garden: 247, vines: 121, city: 121,
};

const scaleOf = (m: Mapping) => Math.sqrt(m.kx * m.ky);
/**
 * The ink's line weight per engraving unit: finer than the cloth's, because
 * Read shows a chapter's window, about half the panel, at the width the
 * engraving had whole.
 */
const INK_WEIGHT = 1.4;
function withRole(p: string, alpha: number): string {
  if (p.startsWith('#')) return withAlpha(p, alpha);
  const role = PRINT_ROLE[p];
  if (!role) throw new Error(`unknown paint ${p}`);
  return alpha >= 1 ? role : `${role}${hex2(alpha)}`;
}
function detailDye(family: TextileFamily, layer: string): string {
  if (layer === 'grainheads') return '#ffda7d';
  if (layer === 'boat') return IVORY;
  return DETAIL[family];
}

/** The farthest ridge's crest, left to right, in engraving units. */
function crestOf(ridge: string): [number, number][] {
  const pts: [number, number][] = [];
  const tok = ridge.match(TOKEN) ?? [];
  for (let i = 0; i < tok.length; ) {
    if (/[A-Za-z]/.test(tok[i])) {
      i++;
      continue;
    }
    pts.push([Number(tok[i]), Number(tok[i + 1])]);
    i += 2;
  }
  // The closing corners drop below the frame.
  return pts.filter(([, y]) => y < ART_H);
}

/** Open sky: everything above the farthest ridge's crest, in world units. */
function openSky(ridge: string): string {
  const crest = crestOf(ridge);
  let d = `M-2 ${f(crest[0][1] * SY + TOP)}`;
  for (const [x, y] of crest) d += `L${f(x * SX)} ${f(y * SY + TOP)}`;
  return `${d}L${W + 2} ${f(crest[crest.length - 1][1] * SY + TOP)}L${W + 2} ${Y0}L-2 ${Y0}Z`;
}

/**
 * The water's weft, clipped to its banks (loom.js valley river): dense
 * horizontal picks of pale teal and deep blue with a gold glint in every
 * fourth, so even one thin band of water shows its fibre (plate panel-next).
 */
function glints(pen: Pen, water: string, r: () => number, family: TextileFamily) {
  const b = boundsOf(water);
  const x0 = Math.max(-40, b.x0 - 40);
  const x1 = Math.min(W, b.x1);
  const y0 = Math.max(Y0, b.y0);
  const y1 = Math.min(Y1 + 2, b.y1);
  if (!(x1 > x0 && y1 > y0)) return;
  // The study's density: 1,780 picks over its 415 × 210 river.
  const n = Math.round((x1 - x0) * (y1 - y0) * (1780 / (415 * 210)) * (family === 'sea' ? 1.2 : 1));
  pen.clip(water, () =>
    pen.loose(() => {
      for (let i = 0; i < n; i++) {
        const x = x0 + r() * (x1 - x0);
        const y = y0 + r() * (y1 - y0);
        pen.line(x, y, x + 7 + 52 * r(), y - 0.6, i % 4 === 0 ? '#ffe09c' : i % 2 ? '#afe1c8af' : '#111e5591', 0.58 + 1.53 * r());
      }
    }),
  );
}

/** Weft streaks across the dyed sky, scattered by the panel's own seed. */
function weft(pen: Pen, r: () => number) {
  pen.layer('weft', () =>
    pen.loose(() => {
      for (let i = 0; i < 640; i++) {
        const a = W * r();
        const b = Y0 + (TOP + 70 * SY - Y0) * r();
        pen.line(a, b, a + r() * 58, b + 0.2, r() > 0.45 ? '#fff4c934' : '#1a1d3d20', 0.36 + r());
      }
    }),
  );
}

/** A few streaks of air in the sky above the engraving's own (ink). */
function air(pen: Pen, r: () => number) {
  pen.layer('air', () =>
    pen.loose(() => {
      for (let i = 0; i < 36; i++) {
        const a = W * r();
        const b = Y0 + 4 + (SKY_TOP - Y0) * r();
        pen.line(a, b, a + 10 + r() * 80, b, '@ink33', 1.07);
      }
    }),
  );
}

// ---------------------------------------------------------------------------
// The panel art

// ---------------------------------------------------------------------------
// Landmarks (S05): a chapter with a picture of its own

/**
 * A chapter whose plate differs from its book's family (PLATES, and the
 * relief, first waters and river of life) keeps that original engraving,
 * whole, in a framed cartouche woven into its book's landscape: a reserved
 * local layer over the continuous base, centred on the chapter's own band.
 * Its frame is protected from the first seal of the panel, woven or not, and
 * Read frames the cartouche for that chapter.
 */
export interface Landmark {
  chapter: number;
  /** 1-based band on the panel. */
  band: number;
  scene: SceneId;
  /** The outer frame [x, y, width, height], in logical units. */
  frame: readonly [number, number, number, number];
}

/** The engraving inside a cartouche, and the frame around it. */
const LM_W = 264;
const LM_K = LM_W / ART_W;
const LM_H = ART_H * LM_K;
const LM_INSET = 6;
const FRAME_W = LM_W + 2 * LM_INSET;
const FRAME_H = q16(LM_H + 2 * LM_INSET);
/** Breathing room kept between a cartouche and anything it must not cover. */
const LM_GAP = 8;
/** Where a cartouche may sit across the loom, as fractions of the width. */
const LM_SLOTS = [0.5, 0.25, 0.75, 0.15, 0.85, 0.38, 0.62];
/** How far a cartouche may move off its band, in cartouche heights, when every slot on it is taken. */
const LM_SHIFTS = [0, 0.5, -0.5, 1, -1];

type Box = { x0: number; y0: number; x1: number; y1: number };
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** The base landscape's features a cartouche must leave clear: sun, boat, buildings, palms. */
const KEEP_CLEAR = new Set(['sun', 'boat', 'town', 'palms']);

/** A path's bounds, arcs included (the sun is two half-circle arcs, whose ends alone lie on one row). */
function extent(d: string): Box {
  const b = boundsOf(d);
  const r = Math.max(0, ...[...d.matchAll(/A([\d.]+) ([\d.]+) /g)].map((m) => Number(m[2])));
  return { x0: b.x0, y0: b.y0 - r, x1: b.x1, y1: b.y1 + r };
}

function placeLandmarks(
  book: string,
  family: TextileFamily,
  first: number,
  art: Pick<BookArt, 'chapters' | 'ripple'>,
  r: () => number,
): Landmark[] {
  const wanted: { chapter: number; band: number; scene: SceneId }[] = [];
  for (let band = 1; band <= art.chapters; band++) {
    const chapter = first + band - 1;
    const scene = sceneFor({ book, chapter });
    if (scene !== family) wanted.push({ chapter, band, scene });
  }
  if (!wanted.length) return [];
  // What the base drawing protects, from a pass that is thrown away.
  const ghost = new Pen('ghost');
  walk(ghost, landscapePaths(family).root, { family });
  // The sun (and the moon) are never covered; a building, boat or palm as little as can be.
  const clear = ghost.protectedAreas
    .filter((p) => KEEP_CLEAR.has(p.id))
    .map((p) => ({ box: extent(p.d), weight: p.id === 'sun' ? 1e3 : 1 }));
  const placed: Landmark[] = [];
  const start = Math.floor(r() * LM_SLOTS.length);
  for (const w of wanted) {
    let best: { box: Box; cost: number } | null = null;
    // Centred on its band where it can be, else half a cartouche above or below it.
    for (let i = 0; i < LM_SLOTS.length * LM_SHIFTS.length; i++) {
      const cx = Math.min(Math.max(W * LM_SLOTS[(start + i) % LM_SLOTS.length], FRAME_W / 2 + 10), W - FRAME_W / 2 - 10);
      const yc = (boundary(art, w.band - 1, cx) + boundary(art, w.band, cx)) / 2 + LM_SHIFTS[Math.floor(i / LM_SLOTS.length)] * FRAME_H;
      const y = Math.min(Math.max(yc - FRAME_H / 2, Y0 + 8), Y1 - 8 - FRAME_H);
      const box = { x0: q16(cx - FRAME_W / 2), y0: q16(y), x1: q16(cx + FRAME_W / 2), y1: q16(y + FRAME_H) };
      const wide = { x0: box.x0 - LM_GAP, y0: box.y0 - LM_GAP, x1: box.x1 + LM_GAP, y1: box.y1 + LM_GAP };
      // Never over an earlier cartouche; the base's own features as little as can be.
      const cost =
        placed.reduce((n, p) => n + 1e6 * overlap(wide, { x0: p.frame[0], y0: p.frame[1], x1: p.frame[0] + p.frame[2], y1: p.frame[1] + p.frame[3] }), 0) +
        clear.reduce((n, c) => n + c.weight * overlap(wide, c.box), 0);
      if (!best || cost < best.cost) best = { box, cost };
      if (cost === 0) break;
    }
    const { box } = best!;
    placed.push({ ...w, frame: [box.x0, box.y0, FRAME_W, FRAME_H] });
  }
  return placed;
}

/** How far a dropped point may stray from the line that replaces it, in logical units. */
const THIN = 0.3;
const q4 = (v: number) => String(Math.round(v * 4) / 4 || 0);

/**
 * A world path (M, L, Q, C, A and Z alone) at a cartouche's small scale:
 * straight runs lose the points that no longer show, and every coordinate
 * keeps a quarter unit (still on the 1/16 grid).
 */
export function thin(d: string): string {
  const seg = d.match(/[MLQCAZ][^MLQCAZ]*/g) ?? [];
  let out = '';
  /** The pen's anchor (already written), then the straight run after it. */
  let run: [number, number][] = [];
  let start: [number, number] = [0, 0];
  const flush = () => {
    if (run.length > 2) {
      const keep: [number, number][] = [run[0]];
      for (let i = 1; i < run.length - 1; i++) {
        const [ax, ay] = keep[keep.length - 1];
        const [bx, by] = run[i + 1];
        const [px, py] = run[i];
        const len = Math.hypot(bx - ax, by - ay);
        const off = len < 1e-9 ? Math.hypot(px - ax, py - ay) : Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
        if (off > THIN) keep.push(run[i]);
      }
      keep.push(run[run.length - 1]);
      run = keep;
    }
    for (let i = 1; i < run.length; i++) out += `L${q4(run[i][0])} ${q4(run[i][1])}`;
    run = run.length ? [run[run.length - 1]] : [];
  };
  for (const s of seg) {
    const c = s[0];
    const n = s.slice(1).trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (c === 'L') {
      run.push([n[0], n[1]]);
      continue;
    }
    flush();
    if (c === 'M') {
      start = [n[0], n[1]];
      out += `M${q4(n[0])} ${q4(n[1])}`;
      run = [start];
    } else if (c === 'Z') {
      out += 'Z';
      run = [start];
    } else {
      out += c === 'A' ? `A${q4(n[0])} ${q4(n[1])} ${n[2]} ${n[3]} ${n[4]} ${q4(n[5])} ${q4(n[6])}` : c + n.map(q4).join(' ');
      run = [[n[n.length - 2], n[n.length - 1]]];
    }
  }
  flush();
  return out;
}

function roundRect(pen: Pen, x: number, y: number, w: number, h: number, c: number) {
  return pen
    .path()
    .moveTo(x + c, y)
    .lineTo(x + w - c, y)
    .quadraticCurveTo(x + w, y, x + w, y + c)
    .lineTo(x + w, y + h - c)
    .quadraticCurveTo(x + w, y + h, x + w - c, y + h)
    .lineTo(x + c, y + h)
    .quadraticCurveTo(x, y + h, x, y + h - c)
    .lineTo(x, y + c)
    .quadraticCurveTo(x, y, x + c, y)
    .closePath();
}

/** The paints of a cartouche: print roles in ink; on cloth, the book's binding dye worked in gold. */
type Inks = Readonly<Record<'paper' | 'ink' | 'sun' | 'shade' | 'shine', string>>;
const INK_ROLES: Inks = { paper: '@ground', ink: '@ink', sun: '@accent', shade: '@shade', shine: '@ground' };

function landmark(pen: Pen, lm: Landmark, book: string, cloth: boolean, shown = true) {
  const [x, y, w, h] = lm.frame;
  const outline = roundRect(pen, x, y, w, h, 7).d;
  // Reserved before it is woven: placement never builds over a landmark to come.
  pen.protect(`landmark/${lm.chapter}`, outline);
  pen.support({ id: `landmark/${lm.chapter}/frame`, kind: 'arc', d: outline, depth: 8 });
  // Not yet woven: a neighbour's band shows the landscape beneath, not part of the frame (panel-next).
  if (!shown) return;
  const inks: Inks = cloth
    ? { paper: bindingFor(book).dye, ink: MARK_GOLD, sun: '#ffb25a', shade: SHADOW, shine: IVORY }
    : INK_ROLES;
  const paint = (p: Paint, alpha: number) => {
    if (p === 'none') return null;
    const base = p.startsWith('#') ? p : inks[p as keyof Inks];
    if (!base) throw new Error(`unknown paint ${p}`);
    if (alpha >= 1) return base;
    return base.startsWith('@') ? `${base}${hex2(alpha)}` : withAlpha(base, alpha);
  };
  const treatment = engravingTreatment(lm.scene, cloth ? 'cloth' : 'day');
  // On the panel a cartouche is small: the cloth keeps every thread at least this fine.
  const least = cloth ? 0.55 / LM_K : 0;
  // A cartouche is small, so its threads are pooled: fills go down in order,
  // while each thread waits, pooled by paint, until an opaque shape (a paper
  // cut, a whole surface) would cover it, and is laid just before that shape.
  // Nothing an opaque shape should hide shows through; a row of cypresses or a
  // colonnade becomes a handful of paths.
  const waiting = new Map<string, { stroke: string; width: number; d: string; boxes: Box[] }>();
  const lay = () => {
    for (const w of waiting.values()) pen.draw(w.d, null, w.stroke, w.width);
    waiting.clear();
  };
  const touches = (a: Box, b: Box) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
  let at: Mapping = { kx: LM_K, ky: LM_K, dx: x + LM_INSET, dy: y + LM_INSET };
  const draw = (l: ArtLayer, fade: number) => {
    for (const it of l.items) {
      if ('items' in it) {
        if (treatment.hidden.includes(it.name)) continue;
        const [dx, dy] = treatment.offset[it.name] ?? [0, 0];
        const was = at;
        at = { ...at, dx: (at.dx ?? 0) + dx * LM_K, dy: at.dy + dy * LM_K };
        draw(it, fade * (treatment.opacity[it.name] ?? 1));
        at = was;
        continue;
      }
      const a = it.opacity * fade;
      const d = thin(worldPath(it.d, at));
      const box = boundsOf(d);
      const fill = paint(it.fill, a);
      const stroke = paint(it.stroke, a);
      const opaque = it.fill === 'paper' || (it.fill !== 'none' && isSurface({ ...it, fill: 'paper' }));
      if (opaque && [...waiting.values()].some((w) => w.boxes.some((b) => touches(b, box)))) lay();
      if (fill) pen.draw(d, fill);
      if (stroke) {
        const width = Math.max(0.125, Math.round(Math.max(least, it.width) * LM_K * 8) / 8);
        const key = `${stroke}|${width}`;
        const w = waiting.get(key);
        if (w) {
          w.d += d;
          w.boxes.push(box);
        } else waiting.set(key, { stroke, width, d, boxes: [box] });
      }
    }
  };
  pen.layer(`landmark/${lm.chapter}`, () => {
    pen.draw(outline, cloth ? SHADOW : '@ground');
    const inner = roundRect(pen, x + LM_INSET, y + LM_INSET, LM_W, q16(LM_H), 4);
    pen.clip(inner, () => {
      pen.draw(inner.d, inks.paper);
      draw(landscapePaths(lm.scene, 'plain').root, 1);
      lay();
    });
    if (cloth) {
      pen.draw(outline, null, '#ffda94', 1.9);
      pen.draw(inner.d, null, '#7ea1cb', 0.93);
    } else {
      pen.draw(outline, null, '@ink', 1.1);
      pen.draw(inner.d, null, '@ink99', 0.6);
    }
  });
}

/** Read's window on a landmark chapter: its cartouche, with a little of the landscape around it. */
function landmarkView(lm: Landmark): [number, number, number] {
  const [x, y, w, h] = lm.frame;
  const span = q16(Math.min(W, Math.max(w + 28, (h + 28) / HEADER_RATIO)));
  const tall = span * HEADER_RATIO;
  const left = Math.min(Math.max(x + w / 2 - span / 2, 0), W - span);
  const top = Math.min(Math.max(y + h / 2 - tall / 2, Y0), Y1 - tall);
  return [q16(left), Math.floor(top * 16) / 16, span];
}

// ---------------------------------------------------------------------------
// The panel art

/** The far ridge's crest in world units, for keeping a little sky in every Read window. */
function skyline(root: ArtLayer): (x0: number, x1: number) => number {
  const hills = root.items.find((it): it is ArtLayer => 'items' in it && it.name === 'hills');
  const ridge = hills?.items.find((it): it is ArtPath => !('items' in it) && isSurface(it));
  if (!ridge) return () => Y1;
  const crest = crestOf(ridge.d).map(([x, y]) => [x * SX, y * SY + TOP] as const);
  return (x0, x1) => {
    const ys = crest.filter(([x]) => x >= x0 && x <= x1).map(([, y]) => y);
    // The window's top sits above the crest's mean across it, with room for the sky.
    return ys.length ? ys.reduce((n, y) => n + y, 0) / ys.length - SKY_ROOM : Y1;
  };
}
/** How much sky a window keeps above the far ridge, in logical units. */
const SKY_ROOM = 22;

/** A family book's panel: its art and the landmarks set into it. */
export interface FamilyArt extends BookArt {
  first: number;
  landmarks: readonly Landmark[];
}

function makeArt(book: string, family: TextileFamily, panel: number, chapters: number): FamilyArt {
  const rng = (object: string) => seed(objectSeed({}, SCENE_VERSION, book, panel, object));
  const engraving = landscapePaths(family);
  const ph = seed(panelSeed(book, panel))();
  const ripple = (x: number) => 14 * cos((x - 380) * 0.009 + ph * 2) + 5 * sin(x * 0.023 + ph * 6);
  const first = panel * PANEL_CHAPTERS + 1;
  const shape = { chapters, ripple };
  const landmarks = placeLandmarks(book, family, first, shape, rng('landmarks'));
  // The stars hang in a deeper sky, so their constellations read.
  const skyDye = family === 'stars' ? ['#0b1c44', D[0], D[6], D[2]] : [D[0], D[1], D[2], D[3]];
  const plate = (pen: Pen, woven?: (chapter: number) => boolean) => {
    pen.layer('sky/dye', () => {
      pen.rect(0, Y0, W, Y1 - Y0, pen.linear(Y0, TOP + 70 * SY - Y0, skyDye));
      const sunX = SUN_X[family] * SX;
      pen.light(sunX, SKY_TOP + SUN_ROW * SX, 17 * SX * 4.2, '#ffde85c2');
    });
    weft(pen, rng('weft'));
    walk(pen, engraving.root, { family, cloth: { r: rng('glints') } });
    for (const lm of landmarks) landmark(pen, lm, book, true, woven ? woven(lm.chapter) : true);
  };
  const ink = (pen: Pen) =>
    pen.clip(pen.path().rect(0, Y0, W, Y1 - Y0), () => {
      air(pen, rng('air'));
      walk(pen, engraving.root, { family });
      for (const lm of landmarks) landmark(pen, lm, book, false);
    }, 'world');
  // No window sits so high that it holds only sky (each reaches below the far
  // ridges), nor so low that it holds none; a landmark chapter frames its cartouche.
  const views = panelViews(shape, rng('views'), HORIZON, skyline(engraving.root));
  for (const lm of landmarks) views[lm.band - 1] = landmarkView(lm);
  return { book, chapters, first, ripple, plate, ink, views, focal: 'sky/sun', landmarks };
}

// ---------------------------------------------------------------------------
// Read's header (plates family-*): the chapter's own engraving, whole

/**
 * The header shows the chapter's engraving whole and full-bleed, at its own
 * 390 × 134 proportions, as the plates draw it: the same paths the panel
 * weaves, widened to the loom's 760 (so every landmark keeps the x it has on
 * the cloth) but never stretched taller. Every sky layer is drawn, sun and
 * moon and stars alike; the reading light chooses between them as Read
 * renders (registry engravingTreatment, by layer name), so the commands
 * depend on the scene alone. A chapter with a picture of its own (Psalm 119's
 * lamp, Genesis 1's first waters…) shows that picture, not a cartouche.
 */
export const HEADER_H = q16(ART_H * SX);
/** The header's window [x, y, width, height]: the whole engraving, edge to edge. */
export const HEADER_VIEW: readonly [number, number, number, number] = [0, 0, W, HEADER_H];
/** How the header maps engraving units into its own: one scale on both axes. */
export const HEADER_SCALE = SX;
const TRUE: Mapping = { kx: SX, ky: SX, dy: 0 };

/** The scene Read's header draws for a chapter of a family book, or null for a dedicated or unknown book. */
export function headerSceneOf(book: string, chapter: number): SceneId | null {
  if (!textileFamily(book)) return null;
  const total = Math.max(1, bundledChapterCount(book));
  const c = Math.min(Math.max(1, Math.floor(chapter) || 1), total);
  return sceneFor({ book, chapter: c });
}

/**
 * Width over height of a book's Read header, so its box is reserved before
 * the drawing is built: a family book shows its engraving whole at its own
 * 390:134; James and Ecclesiastes show a chapter's window on their drawing,
 * which is 760:292 (loom.js engrave, plates j01…j05 and e01…e12).
 */
export function headerAspect(book: string): number {
  return DEDICATED.has(book) ? 1 / HEADER_RATIO : LANDSCAPE_ASPECT;
}

/**
 * The glow of the light in the header's sky, as the plates lay it under the
 * engraving (edition mockup .light-N .panorama): a vertical band of colour
 * over the paper, from the top of the header down. None by day.
 */
export const HEADER_GLOW: Readonly<Record<Light, readonly { at: number; color: string; alpha: number }[] | null>> = {
  dawn: [
    { at: 0.01, color: '#ebbdac', alpha: 0 },
    { at: 0.38, color: '#ebbdac', alpha: 0x72 / 255 },
    { at: 0.72, color: '#ebbdac', alpha: 0 },
  ],
  day: null,
  dusk: [
    { at: 0, color: '#e29660', alpha: 0 },
    { at: 0.33, color: '#e29660', alpha: 0x69 / 255 },
    { at: 0.7, color: '#e29660', alpha: 0 },
  ],
  night: [
    { at: 0, color: '#303971', alpha: 0 },
    { at: 0.48, color: '#303971', alpha: 1 },
    { at: 0.68, color: '#303971', alpha: 0 },
  ],
};

const MAX_HEADERS = 4;
const headers = new Map<SceneId, Scene>();

/** The header's ink commands for one scene, cached (a handful kept at once). */
export function headerInk(scene: SceneId): Scene {
  let ink = headers.get(scene);
  if (ink) headers.delete(scene);
  else ink = drawHeader(scene);
  headers.set(scene, ink);
  while (headers.size > MAX_HEADERS) headers.delete(headers.keys().next().value!);
  return ink;
}

function drawHeader(scene: SceneId): Scene {
  // No ground of its own: Read lays the paper and the light's glow beneath (HEADER_GLOW).
  const pen = new Pen('ink');
  const visit = (l: ArtLayer) =>
    pen.layer(l.key, () => {
      for (const it of l.items) {
        if ('items' in it) {
          visit(it);
          continue;
        }
        // Exactly the edition's engraving: each path's opacity on fill and stroke alike.
        const fill = it.fill === 'none' ? null : withRole(it.fill, it.opacity);
        const stroke = it.stroke === 'none' ? null : withRole(it.stroke, it.opacity);
        const dash = it.dash && it.dash.length >= 2 ? ([it.dash[0] * SX, it.dash[1] * SX, 0] as [number, number, number]) : undefined;
        pen.draw(worldPath(it.d, TRUE), fill, stroke, it.width * SX, dash);
      }
    });
  for (const it of landscapePaths(scene).root.items) if ('items' in it) visit(it);
  return {
    version: SCENE_VERSION,
    book: `header:${scene}`,
    pass: 'ink',
    width: W,
    height: HEADER_H,
    root: pen.root,
    supports: [],
    protected: [],
    bands: [],
  };
}

const arts = new Map<string, FamilyArt>();

/**
 * A family book's panel art, the panel holding `chapter`, or null for a book
 * with no family landscape here. Chapters outside the book clamp to it.
 */
export function familyArt(book: string, chapter = 1): FamilyArt | null {
  const family = textileFamily(book);
  const total = bundledChapterCount(book);
  if (!family || total < 1) return null;
  const panel = panelOf(Math.min(Math.max(1, Math.floor(chapter) || 1), total));
  const key = `${book}|${panel}`;
  let art = arts.get(key);
  if (!art) {
    art = makeArt(book, family, panel, panelSize(total, panel));
    arts.set(key, art);
  }
  return art;
}

/** The chapter's place on its panel (1-based band), clamped to the book. */
export function bandOf(book: string, chapter: number): number {
  const total = Math.max(1, bundledChapterCount(book));
  const c = Math.min(Math.max(1, Math.floor(chapter) || 1), total);
  return c - panelOf(c) * PANEL_CHAPTERS;
}

/** The landmark a chapter keeps on its panel, or null when it shows its book's own landscape. */
export function landmarkOf(book: string, chapter: number): Landmark | null {
  const art = familyArt(book, chapter);
  return art?.landmarks.find((l) => l.chapter === Math.floor(chapter)) ?? null;
}

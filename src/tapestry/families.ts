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
import { landscapePaths, type ArtLayer, type ArtPath } from '../ui/art/geometry';
import { baseFamilyOf, type Family } from '../ui/art/registry';
import {
  SCENE_VERSION,
  W,
  Y0,
  Y1,
  PANEL_CHAPTERS,
  objectSeed,
  panelOf,
  panelSeed,
  panelSize,
  panelViews,
  q16,
  seed,
  type BookArt,
  type Pen,
  type SupportKind,
} from './scene';

const { sin, cos } = Math;

/** The five families S04 weaves. The rest keep their fallback until S05. */
export type TextileFamily = Extract<Family, 'river' | 'sea' | 'fields' | 'desert' | 'peaks'>;
export const TEXTILE_FAMILIES: readonly TextileFamily[] = ['river', 'sea', 'fields', 'desert', 'peaks'];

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
  const P = (u: number, v: number) => `${f(u * m.kx)} ${f(v * m.ky + m.dy)}`;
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
// Dyes: the dawn palette James is woven in until S06 keeps each seal's light

const D = ['#145c83', '#81c7bb', '#ffd18a', '#fb8234', '#042940', '#03657c', '#209b9b', '#c97721', '#fac052'] as const;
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
};
/** The small shapes a family cuts in paper: houses, sails, fronds and grain. */
const DETAIL: Readonly<Record<TextileFamily, string>> = {
  river: '#ebb96a',
  sea: IVORY,
  fields: '#ebb96a',
  desert: '#3c7665',
  peaks: '#ebb96a',
};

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
const isSurface = (p: ArtPath) => p.fill === 'paper' && /^M-|^M0[ .]/.test(p.d);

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
  /** The dye under the hatching now being stitched. */
  let tone: string = D[0];
  const town: string[] = [];
  const trees: string[] = [];
  const fronds: string[] = [];
  const grain: string[] = [];

  const visit = (l: ArtLayer) => {
    if (l.name === 'moon' || (cloth && l.name === 'constellation')) return;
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
            const kind: SupportKind = family === 'fields' && valley > 0 ? 'field' : 'slope';
            pen.support({ id: `${kind}/${valley}`, kind, d, depth: 3 + valley });
            valley++;
          }
        } else if (it.fill === 'ink' && l.name === 'lake') {
          pen.support({ id: 'shore/rocks', kind: 'bank', d, depth: 5 });
        } else if (it.fill === 'ink' && l.name === 'valley' && family !== 'desert') trees.push(d);
        else if (it.fill === 'paper' && l.name === 'valley' && family === 'fields') town.push(d);
        else if (it.fill === 'paper' && l.name === 'valley' && family === 'desert') fronds.push(d);
        else if (it.fill === 'paper' && l.name === 'grainheads') grain.push(d);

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
                  ? detailDye(family, l.name)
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
}

const GOLD = '#ffcc6a';
/** The engraving's sun column (geometry.ts sky): to the left over the sea. */
const SUN_X: Readonly<Record<TextileFamily, number>> = { river: 247, sea: 121, fields: 247, desert: 247, peaks: 247 };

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

/** Open sky: everything above the farthest ridge's crest, in world units. */
function openSky(ridge: string): string {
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
  // The crest runs left to right; the closing corners drop below the frame.
  const crest = pts.filter(([, y]) => y < ART_H);
  let d = `M-2 ${f(crest[0][1] * SY + TOP)}`;
  for (const [x, y] of crest) d += `L${f(x * SX)} ${f(y * SY + TOP)}`;
  return `${d}L${W + 2} ${f(crest[crest.length - 1][1] * SY + TOP)}L${W + 2} ${Y0}L-2 ${Y0}Z`;
}

/** Light caught on open water, clipped to its banks. */
function glints(pen: Pen, water: string, r: () => number, family: TextileFamily) {
  pen.clip(water, () =>
    pen.loose(() => {
      const n = family === 'sea' ? 320 : 140;
      for (let i = 0; i < n; i++) {
        const x = r() * W;
        const y = TOP + 76 * SY + r() * (Y1 - TOP - 76 * SY);
        const lit = r() > 0.55;
        pen.line(x, y, x + 4 + r() * 16, y - 0.4, lit ? IVORY + 'c8' : '#00173766', 0.5 + r() * 1.3);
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

function makeArt(book: string, family: TextileFamily, panel: number, chapters: number): BookArt {
  const rng = (object: string) => seed(objectSeed({}, SCENE_VERSION, book, panel, object));
  const engraving = landscapePaths(family);
  const ph = seed(panelSeed(book, panel))();
  const ripple = (x: number) => 14 * cos((x - 380) * 0.009 + ph * 2) + 5 * sin(x * 0.023 + ph * 6);
  const plate = (pen: Pen) => {
    pen.layer('sky/dye', () => {
      pen.rect(0, Y0, W, Y1 - Y0, pen.linear(Y0, TOP + 70 * SY - Y0, [D[0], D[1], D[2], D[3]]));
      const sunX = SUN_X[family] * SX;
      pen.light(sunX, SKY_TOP + SUN_ROW * SX, 17 * SX * 4.2, '#ffde85c2');
    });
    weft(pen, rng('weft'));
    walk(pen, engraving.root, { family, cloth: { r: rng('glints') } });
  };
  const ink = (pen: Pen) =>
    pen.clip(pen.path().rect(0, Y0, W, Y1 - Y0), () => {
      air(pen, rng('air'));
      walk(pen, engraving.root, { family });
    }, 'world');
  const shape = { chapters, ripple };
  // No window sits so high that it holds only sky: each reaches below the far ridges.
  const views = panelViews(shape, rng('views'), HORIZON);
  return { book, chapters, ripple, plate, ink, views, focal: 'sky/sun' };
}

const arts = new Map<string, BookArt>();

/**
 * A family book's panel art, the panel holding `chapter`, or null for a book
 * with no family landscape here. Chapters outside the book clamp to it.
 */
export function familyArt(book: string, chapter = 1): BookArt | null {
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

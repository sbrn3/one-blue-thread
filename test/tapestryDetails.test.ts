import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  J01_J04_CATALOGUE,
  J05_CATALOGUE,
  V1_CATALOGUE,
  catalogueEntry,
  queryBundledVerse,
  repairIndex,
} from '../src/tapestry/choices';
import { applyDetailsToScene, detailSites, isFitted, resolveDetail, type ResolvedDetail } from '../src/tapestry/details';
import { JAMES, jamesCloth } from '../src/tapestry/james';
import { overlaps, type Reservation } from '../src/tapestry/placement';
import { W, boundsOf, drawsOf, groupsOf, type Scene, type WeaveSnapshot } from '../src/tapestry/scene';
import { bundledVerseIds } from '../src/text';

// tapestry-art S10 — Keep details across James: the sixteen James verse
// details against the real bundled lines, their fitting and unfitting
// scenes, accumulated choices and repeated draws. Synthetic histories only.

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ATLAS: { id: string; book: string; ch: number; verses: { verse: number; symbol: string; excerpt: string; key: string; detail: [string, number, number, number] }[] }[] = require('../docs/plans/tapestry-art/atlas.json');

const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const ids = (ch: number) => bundledVerseIds('james', ch);
/** A James weave: each chapter whole, or the listed verses. */
function snap(chapters: readonly (number | readonly [number, readonly number[]])[]): WeaveSnapshot {
  return {
    book: 'james',
    chapterTotal: 5,
    chapters: chapters.map((c) => {
      const [chapter, covered] = typeof c === 'number' ? [c, ids(c)] : c;
      return { chapter, verseIds: ids(chapter), covered };
    }),
  };
}
const prefix = (ch: number) => snap(Array.from({ length: ch }, (_, i) => i + 1));
const scenes = new Map<string, Scene>();
const cloth = (key: string, s: WeaveSnapshot) => scenes.get(key) ?? scenes.set(key, jamesCloth(s)).get(key)!;
const held = (d: ResolvedDetail, i: number): Reservation => ({ id: `pick:${i}`, boxes: d.reserved });
const norm = (t: string) => t.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ');

describe('tapestry-art S10 — James verse details', { timeout: 90_000 }, () => {
  it('registers all sixteen James choices from atlas.json, each tied to its real bundled WEB line', () => {
    const atlas = ATLAS.filter((p) => p.book === 'james');
    const fromAtlas = atlas.flatMap((p) => p.verses.map((v) => ({ p, v })));
    expect(fromAtlas).toHaveLength(16);
    expect(V1_CATALOGUE).toHaveLength(16);
    expect(J01_J04_CATALOGUE.map((e) => e.key)).toEqual(fromAtlas.filter(({ p }) => p.ch < 5).map(({ v }) => v.key));
    for (const { p, v } of fromAtlas) {
      const e = catalogueEntry('james', p.ch, v.verse)!;
      expect(e, v.key).not.toBeNull();
      expect([e.key, e.symbol, e.label, ...e.swatch]).toEqual([v.key, v.symbol, ...v.detail]);
      // The curated excerpt is a real part of the bundled verse; the catalogue stores no wording.
      const line = queryBundledVerse('james', p.ch, v.verse);
      expect(line, v.key).not.toBeNull();
      expect(norm(line!)).toContain(norm(v.excerpt));
      expect('excerpt' in e).toBe(false);
      expect(ids(p.ch)).toContain(v.verse);
    }
  });

  it('places every detail on a fitting history and never on a fresh one-verse panel or bare warp', () => {
    const bare = cloth('bare', snap([]));
    for (const e of V1_CATALOGUE) {
      const fitting = cloth(`prefix${e.chapter}`, prefix(e.chapter));
      const placed = resolveDetail(e, fitting);
      expect(placed, `${e.key} on James 1–${e.chapter}`).not.toBeNull();
      expect(placed!.nodes.length).toBeGreaterThan(0);
      expect(placed!.accessibilityLabel.startsWith(e.label)).toBe(true);
      // A fitted detail's thumbnail crop is centred on, and holds, its own measured bounds.
      if (isFitted(e.symbol)) {
        const [cx, cy, cw, ch] = placed!.crop;
        expect(cx).toBeLessThanOrEqual(placed!.bounds.x0 + 0.01);
        expect(cx + cw).toBeGreaterThanOrEqual(placed!.bounds.x1 - 0.01);
        expect(cy + ch).toBeGreaterThan(placed!.bounds.y0);
      }
      // Unfitting: only verse 1 of its own chapter on a fresh panel, and bare warp.
      const sliver = cloth(`sliver${e.chapter}`, snap([[e.chapter, [1]]]));
      expect(resolveDetail(e, sliver), `${e.key} on ${e.chapter}:1 alone`).toBeNull();
      expect(resolveDetail(e, bare)).toBeNull();
    }
  });

  it('fits the ship only with James 1–3 woven: never on James 3 alone or verse 4 alone', () => {
    const boat = catalogueEntry('james', 3, 4)!;
    expect(resolveDetail(boat, cloth('three', snap([3])))).toBeNull();
    expect(resolveDetail(boat, cloth('verse4', snap([[3, [4]]])))).toBeNull();
    const ship = resolveDetail(boat, cloth('prefix3', prefix(3)))!;
    expect(ship.poseId).toBe('offshore');
    expect(ship.supportId).toBe('water/sea');
    expect(ship.transform.scale).toBeCloseTo(0.52, 1);
    expect(ship.scaleLimits).toEqual({ min: 0.52, max: 0.52 });
  });

  it('drifts the mist off the water and over the hillside, as plate j04-v14 and loom.js plume(x - 100, y - 4, 196)', () => {
    const full = cloth('prefix4', prefix(4));
    const mist = resolveDetail(catalogueEntry('james', 4, 14)!, full)!;
    expect([mist.poseId, mist.transform.x, mist.transform.y]).toEqual(['over-sea', 191, 315]);
    // Nothing cuts the strands but the woven cloth: no clip at the shore, no hill taken out.
    const root = { kind: 'group' as const, id: 'm', items: [...mist.nodes] };
    expect(groupsOf(root).filter((g) => g.clip || g.exclude)).toEqual([]);
    const strands = drawsOf(root).filter((n) => n.style === 'stroke' && n.paint === '#faefd3').map((n) => boundsOf(n.d));
    expect(strands).toHaveLength(3);
    // The plate's strands end at 0.378, 0.358 and 0.338 of the cloth, out over the field.
    [0.378, 0.358, 0.338].forEach((end, i) => expect(Math.abs(strands[i].x1 / W - end), `strand ${i}`).toBeLessThanOrEqual(0.02));
    [91, 104, 117].forEach((start, i) => expect(Math.abs(strands[i].x0 - start)).toBeLessThanOrEqual(1));
    // Its offer picture shows the whole drift.
    expect(mist.crop[0] + mist.crop[2]).toBeGreaterThan(strands[0].x1);
  });

  it('the longer mist rules out no verse it did not before: the lit doorway keeps its place, in either order', () => {
    const full = cloth('prefix5', prefix(5));
    const [mist, door] = [catalogueEntry('james', 4, 14)!, catalogueEntry('james', 5, 9)!];
    const [m, d] = [resolveDetail(mist, full)!, resolveDetail(door, full)!];
    expect(resolveDetail(door, full, [held(m, 1)])?.bounds).toEqual(d.bounds);
    expect(resolveDetail(mist, full, [held(d, 1)])?.bounds).toEqual(m.bounds);
    // The unreserved tip still ends short of the door itself.
    const ink = Math.max(...drawsOf({ kind: 'group', id: 'm', items: [...m.nodes] }).map((n) => boundsOf(n.d).x1 + (n.style === 'stroke' ? n.width / 2 : 0)));
    expect(ink).toBeLessThan(d.bounds.x0);
    // All the rest of what it draws is reserved.
    expect(ink - m.bounds.x1).toBeLessThanOrEqual(9);
  });

  it('leaves the plain scene untouched and draws a repeated detail exactly as before', () => {
    const full = cloth('prefix5', prefix(5));
    const before = digest(full);
    const boat = resolveDetail(catalogueEntry('james', 3, 4)!, full)!;
    const ring = resolveDetail(catalogueEntry('james', 2, 2)!, full, [held(boat, 1)])!;
    expect(digest(full)).toBe(before);
    // The same input resolves to the very same immutable result; a fresh identical scene to an equal one.
    expect(resolveDetail(catalogueEntry('james', 3, 4)!, full)).toBe(boat);
    expect(JSON.stringify(resolveDetail(catalogueEntry('james', 3, 4)!, jamesCloth(prefix(5))))).toBe(JSON.stringify(boat));
    const one = applyDetailsToScene(full, [boat]);
    const two = applyDetailsToScene(full, [boat, ring]);
    const group = (s: Scene, id: string) => groupsOf(s.root).find((g) => g.id === id)!;
    expect(digest(group(two, 'detail/j03-v4'))).toBe(digest(group(one, 'detail/j03-v4')));
    expect(digest(full)).toBe(before);
  });

  it('accumulates the five-chapter example (j-many) in seal order and excludes what would crowd earlier choices', () => {
    const full = cloth('prefix5', prefix(5));
    // j-many: flowers, ring, ship, city and moths, one per chapter, chosen in seal order.
    const order: [number, number][] = [
      [1, 11],
      [2, 2],
      [3, 4],
      [4, 13],
      [5, 2],
    ];
    const kept: ResolvedDetail[] = [];
    for (const [ch, v] of order) {
      const d = resolveDetail(catalogueEntry('james', ch, v)!, full, kept.map(held));
      expect(d, `${ch}:${v}`).not.toBeNull();
      for (const k of kept) expect(d!.bounds.x0 < k.reserved[0].x1 && k.reserved[0].x0 < d!.bounds.x1 && d!.bounds.y0 < k.reserved[0].y1 && k.reserved[0].y0 < d!.bounds.y1).toBe(false);
      kept.push(d!);
    }
    // Exclusions: the meadow holds the foot of the cloth, so neither wheat field fits beside it.
    expect(resolveDetail(catalogueEntry('james', 2, 15)!, full, kept.map(held))).toBeNull();
    expect(resolveDetail(catalogueEntry('james', 5, 7)!, full, kept.map(held))).toBeNull();
    // ...and the mist would cross the ship and the ring.
    expect(resolveDetail(catalogueEntry('james', 4, 14)!, full, kept.map(held))).toBeNull();
    const composed = applyDetailsToScene(full, kept);
    const layer = groupsOf(composed.root).find((g) => g.id === 'details')!;
    expect(layer.items.map((g) => g.id)).toEqual(kept.map((d) => `detail/${d.key}`));

    // Switching just one verse (3:4 → 3:5) leaves every other detail's commands as they were.
    const swapped = [...kept];
    swapped[2] = resolveDetail(catalogueEntry('james', 3, 5)!, full, kept.filter((_, i) => i !== 2).map(held))!;
    expect(swapped[2]).not.toBeNull();
    const other = applyDetailsToScene(full, swapped);
    for (const d of kept.filter((_, i) => i !== 2)) {
      const id = `detail/${d.key}`;
      expect(digest(groupsOf(other.root).find((g) => g.id === id))).toBe(digest(groupsOf(composed.root).find((g) => g.id === id)));
    }
  });

  it('keeps the linen repair index frozen to the S09 catalogue: registering James 1–4 moves no repair', () => {
    const frozen = J05_CATALOGUE.flatMap((e) => detailSites(e).map((s, k) => ({ id: `${e.chapter}:${e.symbol}/${k}`, sites: [s] })));
    expect(JSON.stringify(repairIndex('james'))).toBe(JSON.stringify(frozen));
    expect(JAMES.detailSites).toEqual(repairIndex('james'));
    expect(repairIndex('james').every((f) => f.id.startsWith('5:'))).toBe(true);
    // A cloth with days away lays its linen exactly where it lay before S10. Re-pinned by the S07
    // fidelity fix (linen now on the study's middle-field terrace, plates j-gap*, not a band window);
    // the S09 digests were da6f40c3… (repairs) and 69a369b2… (scene).
    const away = { ...prefix(4), repairs: [{ from: '2026-12-05', to: '2026-12-07', days: 3, open: false, sites: [{ chapter: 4, verses: ids(4) }] }] };
    const repaired = jamesCloth(away);
    expect(repaired.repairs).toHaveLength(1);
    expect(repaired.repairs![0].bounds).toEqual({ x0: 128, y0: 341.125, x1: 760, y1: 420 });
    expect(digest(repaired.repairs)).toBe('134666e7a0cbb6877b37ee2c5ef08bf272ed16216ec9f2dadc8ff1cc17c1ec26');
    expect(digest(repaired)).toBe('6cb78c1bcecddfb228fe80870f0a09b52984bd98bba26bafe8ecd2a188432a97');
  });

  it('every fitted detail stays clear of overlap with any other in the same seal-order history', () => {
    const full = cloth('prefix5', prefix(5));
    for (const a of J01_J04_CATALOGUE) {
      const first = resolveDetail(a, full)!;
      for (const b of J01_J04_CATALOGUE) {
        if (b === a) continue;
        const second = resolveDetail(b, full, [held(first, 1)]);
        if (second) expect(second.bounds && first.reserved.some((r) => overlaps(r, second.bounds))).toBe(false);
      }
    }
  });
});

describe('James 5:18 rain covers the whole sky (loom.js rain, plates j05-v18 and j-gap*)', () => {
  // loom.js: 112 streaks, x = r()·W, y = 47 + r()·150, none starting on the
  // sun's disc (174, 136, r 62), each 12–29 long at a 0.39 slant.
  const rain = catalogueEntry('james', 5, 18)!;
  const streaks = (d: ResolvedDetail) =>
    drawsOf({ kind: 'group', id: 'r', items: [...d.nodes] })
      .filter((n) => n.style === 'stroke' && n.paint === '#fffad4')
      .flatMap((n) => [...n.d.matchAll(/M(-?[\d.]+) (-?[\d.]+)L(-?[\d.]+) (-?[\d.]+)/g)].map((m) => m.slice(1).map(Number)));

  it('falls across the width and depth of the sky, clear of the sun, at the loom slant', () => {
    // The sun's disc rules out the full-sky box, so James 1–5 holds the upper-sky pose;
    // the drawing is the loom's whole-sky rain either way.
    const placed = resolveDetail(rain, cloth('prefix5', prefix(5)))!;
    expect(placed.poseId).toBe('upper-sky');
    const s = streaks(placed);
    // Every loom streak off the sun is drawn: none is lost to the pose box.
    expect(s.length).toBeGreaterThanOrEqual(95);
    expect(s.length).toBeLessThanOrEqual(112);
    const xs = s.map(([x]) => x);
    const ys = s.map(([, y]) => y);
    // Starts reach both edges of the sky and its full depth (random starts, so
    // within 5% of each edge), and every eighth of the width and third of the
    // depth has rain: the sun edge, sea, hills and olive crown, not one corner.
    expect(Math.min(...xs)).toBeLessThan(0.05 * W);
    expect(Math.max(...xs)).toBeGreaterThan(0.95 * W);
    expect(Math.min(...ys)).toBeLessThan(47 + 0.05 * 150);
    expect(Math.max(...ys)).toBeGreaterThan(197 - 0.05 * 150);
    for (let c = 0; c < 8; c++) expect(xs.filter((x) => x >= (c * W) / 8 && x < ((c + 1) * W) / 8).length, `column ${c}`).toBeGreaterThanOrEqual(3);
    for (let k = 0; k < 3; k++) expect(ys.filter((y) => y >= 47 + k * 50 && y < 97 + k * 50).length, `row ${k}`).toBeGreaterThanOrEqual(10);
    for (const [x, y, u, v] of s) {
      expect(Math.hypot(x - 174, y - 136)).toBeGreaterThanOrEqual(62);
      expect(y).toBeGreaterThanOrEqual(47);
      expect(y).toBeLessThanOrEqual(197);
      const len = v - y;
      expect(len).toBeGreaterThanOrEqual(12 - 0.01);
      expect(len).toBeLessThanOrEqual(29 + 0.01);
      expect((x - u) / len).toBeCloseTo(0.39, 2);
    }
  });

  it('reserves only its pose box: the drawing never widens what it holds against other details', () => {
    const placed = resolveDetail(rain, cloth('prefix5', prefix(5)))!;
    // The upper-sky box (20, 46)–(128, 118) with placement's margin, as before the fix.
    expect(placed.reserved).toEqual([{ x0: 12.8, y0: 38.8, x1: 135.2, y1: 125.2 }]);
    expect(detailSites(rain)).toEqual([
      { x0: 20, y0: 46, x1: 130, y1: 196 },
      { x0: 20, y0: 46, x1: 128, y1: 118 },
    ]);
  });
});

describe('James 5:2 moths fly with wings spread (loom.js moth, plates j05-v2 and j-many)', () => {
  // loom.js moth(): each wing pair is drawn once and mirrored by c.scale(side, 1),
  // so the eye-spots sit either side of the body; three moths at (x+11, y, .96),
  // (x-44, y+20, .44) and (x+53, y-31, .36).
  it('mirrors each wing pair across the body, not top to bottom', () => {
    const moths = catalogueEntry('james', 5, 2)!;
    const placed = resolveDetail(moths, cloth('prefix5', prefix(5)))!;
    expect(placed.poseId).toBe('primary');
    const { x, y, scale } = placed.transform;
    const spots = drawsOf({ kind: 'group', id: 'm', items: [...placed.nodes] })
      .filter((n) => n.style === 'fill' && n.paint === '#167577')
      .map((n) => boundsOf(n.d))
      .map((b) => ({ cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, w: b.x1 - b.x0 }));
    // Two eye-spots per moth.
    expect(spots).toHaveLength(6);
    const [a, b] = [...spots].sort((p, q) => q.w - p.w);
    // The big moth's spots lie left and right of its body, about 17 · .96 out (within 2%).
    const body = x + 11 * scale;
    expect(Math.min(a.cx, b.cx)).toBeLessThan(body - 10);
    expect(Math.max(a.cx, b.cx)).toBeGreaterThan(body + 10);
    expect(Math.abs((a.cx + b.cx) / 2 - body)).toBeLessThan(0.02 * W);
    // Both above the body's midline, as on the plate: not one flipped below it.
    expect(Math.abs(a.cy - b.cy)).toBeLessThan(0.02 * W);
    expect(Math.max(a.cy, b.cy)).toBeLessThan(y + 4);
  });
});

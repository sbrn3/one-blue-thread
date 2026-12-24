import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  E01_E12_CATALOGUE,
  J01_J04_CATALOGUE,
  choiceExcerpt,
  eligibleChoices,
  J05_CATALOGUE,
  V1_CATALOGUE,
  catalogueEntry,
  queryBundledVerse,
  repairIndex,
} from '../src/tapestry/choices';
import { applyDetailsToScene, cropScene, detailCrop, detailSites, fitReport, isFitted, isFittedSpec, resolveDetail, sceneSites as sceneSitesOf, type ResolvedDetail } from '../src/tapestry/details';
import { BLOSSOM_SEEDS, VALLEY_POSES, budAt, openedBuds } from '../src/tapestry/valleyDetails';
import { JAMES, jamesCloth } from '../src/tapestry/james';
import { futureCost, overlaps, type Reservation } from '../src/tapestry/placement';
import { W, boundsOf, drawsOf, groupsOf, pointsOf, seed, type Scene, type WeaveSnapshot } from '../src/tapestry/scene';
import { STUDY, tapestryCloth } from '../src/tapestry/valley';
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
    expect(V1_CATALOGUE.filter((e) => e.book === 'james')).toHaveLength(16);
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
    for (const e of V1_CATALOGUE.filter((x) => x.book === 'james')) {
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

  it('breaks the waves over the foot of the hill, as plate j01-v6 and loom.js waves(126, 381), and rules nothing out', () => {
    const full = cloth('prefix5', prefix(5));
    const [wave, gold] = [catalogueEntry('james', 1, 6)!, catalogueEntry('james', 2, 2)!];
    const [w, g] = [resolveDetail(wave, full)!, resolveDetail(gold, full)!];
    expect([w.poseId, w.transform.x, w.transform.y]).toEqual(['shore', 126, 381]);
    const root = { kind: 'group' as const, id: 'w', items: [...w.nodes] };
    expect(groupsOf(root).filter((n) => n.clip || n.exclude)).toEqual([]);
    // Three crests, each -62…53 about (118 + 8j, 369 + 8j) at 1 - 0.08j.
    const crests = drawsOf(root).filter((n) => n.style === 'fill' && (n.paint === '#153960' || n.paint === '#11889a')).map((n) => boundsOf(n.d));
    expect(crests).toHaveLength(3);
    crests.forEach((b, j) => {
      const k = 1 - j * 0.08;
      expect(Math.abs(b.x0 - (118 + 8 * j - 62 * k))).toBeLessThan(0.2);
      expect(Math.abs(b.x1 - (118 + 8 * j + 53 * k))).toBeLessThan(0.2);
    });
    // Its offer picture shows all of it; the ring keeps its place beside it, in either order.
    const ink = Math.max(...drawsOf(root).map((n) => boundsOf(n.d).x1 + (n.style === 'stroke' ? n.width / 2 : 0)));
    expect(w.crop[0] + w.crop[2]).toBeGreaterThan(ink + 4);
    expect(resolveDetail(gold, full, [held(w, 1)])?.bounds).toEqual(g.bounds);
    expect(resolveDetail(wave, full, [held(g, 1)])?.bounds).toEqual(w.bounds);
    expect(ink - w.bounds.x1).toBeLessThanOrEqual(11);
    // The unreserved tip passes well below the ring itself (centre 206, 325, reach 27).
    for (const d of drawsOf(root)) for (const [x, y] of pointsOf(d.d)) expect(Math.hypot(x - 206, y - 325)).toBeGreaterThan(27 + 20);
  });

  it('grows the fire’s four trees from loom.js’s one stream, bark and all (plate j03-v5)', () => {
    const fire = resolveDetail(catalogueEntry('james', 3, 5)!, cloth('prefix3', prefix(3)))!;
    // loom.js tree(): a height, a width and a lean, 170 edge points, then three draws for each bark thread.
    const r = seed(789 + 3 * 37);
    const heights = [0, 1, 2, 3].map(() => {
      const h = 37 + 42 * r();
      for (let i = 0; i < 172 + 3 * Math.round(h * 0.34); i++) r();
      return h;
    });
    const root = { kind: 'group' as const, id: 'f', items: [...fire.nodes] };
    // Dark, lit, dark, lit: the crown is the clip its bark is drawn in.
    const crowns = groupsOf(root).filter((g) => g.clip);
    expect(crowns).toHaveLength(4);
    [-43, -26, 25, 44].forEach((u, i) => {
      const b = boundsOf(crowns[i].clip!);
      expect(Math.abs(b.y0 - (325 - 5 - heights[i])), `tree ${i}`).toBeLessThan(0.2);
      expect(Math.abs((b.x0 + b.x1) / 2 - (664 + u))).toBeLessThan(2);
      const fill = drawsOf(root).find((d) => d.style === 'fill' && d.d === crowns[i].clip)!;
      expect(fill.paint).toBe(i % 2 ? '#ffdfa1' : '#042940');
      expect(drawsOf(crowns[i]).length).toBeGreaterThan(0);
    });
  });

  it('flies the moths at the plate’s size when the city takes their usual sky (plate j-many)', () => {
    const full = cloth('prefix5', prefix(5));
    const [moths, city] = [catalogueEntry('james', 5, 2)!, catalogueEntry('james', 4, 13)!];
    const town = resolveDetail(city, full)!;
    const high = resolveDetail(moths, full, [held(town, 1)])!;
    expect([high.poseId, high.transform.x, high.transform.y, high.transform.scale]).toEqual(['sky-high', 321, 92, 1]);
    expect(overlaps(high.bounds, town.reserved[0])).toBe(false);
    // Exactly the usual moths, lifted: the same wingspan.
    const usual = resolveDetail(moths, full)!;
    expect(high.bounds.x1 - high.bounds.x0).toBe(usual.bounds.x1 - usual.bounds.x0);
    // Chapter 5 woven alone is too shallow for them: there they keep the smaller size they had.
    const alone = resolveDetail(moths, cloth('five', snap([5])))!;
    expect([alone.poseId, alone.transform.y, alone.transform.scale]).toEqual(['sky-pocket', 92, 0.875]);
  });

  it('lays details where loom.js does: over the linen, under rereads, the hour’s wash and a return’s paleness', () => {
    const every = (ch: number) => ({ chapter: ch, verses: ids(ch) });
    const busy = jamesCloth({
      ...prefix(5),
      chapters: prefix(5).chapters.map((c) => ({ ...c, light: c.covered.map(() => 'dawn' as const) })),
      repairs: [{ from: '2026-12-12', to: '2026-12-14', days: 3, open: false, sites: [every(2)] }],
      fades: [{ ...every(3), alpha: 0.3 }],
      repeats: [{ ...every(1), counts: ids(1).map(() => 1), count: 1, previous: [] }],
    });
    const ship = resolveDetail(catalogueEntry('james', 3, 4)!, busy)!;
    const scene = applyDetailsToScene(busy, [ship]);
    const order = scene.root.items.map((n) => n.id);
    const at = (id: string) => {
      expect(order, id).toContain(id);
      return order.indexOf(id);
    };
    expect(at('details')).toBeGreaterThan(order.findIndex((id) => id.startsWith('woven')));
    const over = ['repeats', 'wash', 'fade/0', 'seams', 'fringe', 'border', 'count', 'grain'].map(at);
    expect(over).toEqual([...over].sort((a, b) => a - b));
    expect(at('details')).toBe(over[0] - 1);
    // Everything else is as it was, and its offer picture keeps the same order.
    expect(scene.root.items.filter((n) => n.id !== 'details')).toEqual(busy.root.items);
    const thumb = cropScene(scene, ship.crop).root.items.map((n) => n.id);
    expect(thumb).toContain('details');
    expect(thumb.indexOf('details')).toBeLessThan(thumb.indexOf('fade/0'));
    // Only one layer each: a return with nothing reread puts them straight under its paleness.
    const pale = applyDetailsToScene(jamesCloth({ ...prefix(3), fades: [{ ...every(3), alpha: 0.3 }] }), [ship]).root.items.map((n) => n.id);
    expect(pale.indexOf('details')).toBeLessThan(pale.indexOf('fade/0'));
  });

  it('lays a family’s band linen below the return’s paleness too, so a detail can lie between them', () => {
    const verses = bundledVerseIds('jonah', 1);
    const s = tapestryCloth({
      book: 'jonah',
      chapterTotal: 4,
      chapters: [{ chapter: 1, verseIds: verses, covered: verses }],
      repairs: [{ from: '2026-12-12', to: '2026-12-14', days: 3, open: false, sites: [{ chapter: 1, verses }] }],
      fades: [{ chapter: 1, verses, alpha: 0.3 }],
    })!;
    const order = s.root.items.map((n) => n.id);
    expect(order.indexOf('linen/2026-12-12')).toBeGreaterThan(0);
    expect(order.indexOf('linen/2026-12-12')).toBeLessThan(order.indexOf('fade/0'));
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

// tapestry-art S11 (Part A) — the valley's verse details, Ecclesiastes 1–8.
// All twenty-nine choices are catalogued; the sixteen of chapters 1–8 are
// drawn at loom.js's own poses (plates eNN-vV) and fitted to the valley's
// supports. A verse with no drawing yet is simply never offered.
describe('tapestry-art S11 — the valley’s verse details (chapters 1–8)', { timeout: 120_000 }, () => {
  const eIds = (ch: number) => bundledVerseIds('ecclesiastes', ch);
  const eSnap = (chapters: readonly (number | readonly [number, readonly number[]])[]): WeaveSnapshot => ({
    book: 'ecclesiastes',
    chapterTotal: 12,
    chapters: chapters.map((c) => {
      const [chapter, covered] = typeof c === 'number' ? [c, eIds(c)] : c;
      return { chapter, verseIds: eIds(chapter), covered };
    }),
  });
  const valley = new Map<string, Scene>();
  const eCloth = (key: string, s: WeaveSnapshot, ch: number) => valley.get(key) ?? valley.set(key, tapestryCloth(s, ch)!).get(key)!;
  const through = (ch: number) => eCloth(`through${ch}`, eSnap(Array.from({ length: ch }, (_, i) => i + 1)), ch);
  const ecc = ATLAS.filter((p) => p.book === 'ecclesiastes').flatMap((p) => p.verses.map((v) => ({ p, v })));
  const drawn = E01_E12_CATALOGUE.filter((e) => e.chapter <= 8);
  const nodesOf = (d: ResolvedDetail) => drawsOf({ kind: 'group', id: 'd', items: [...d.nodes] });
  // Each shape drawn, however the pool (pool.ts) merged same-paint shapes into one path.
  const shapes = (d: ResolvedDetail, style: 'fill' | 'stroke', paint: string, width?: number) =>
    nodesOf(d)
      .filter((n) => n.style === style && n.paint === paint && (width === undefined || n.width === width))
      .flatMap((n) => n.d.split(/(?=M)/).filter(Boolean))
      .map((d) => boundsOf(d));
  const fills = (d: ResolvedDetail, paint: string) => shapes(d, 'fill', paint);
  const IVORY_CORD = '#fff1bd';
  const end = (t: string) => norm(t).replace(/[.?!]$/, '');

  it('registers all twenty-nine Ecclesiastes choices from atlas.json (45 in all), each excerpt part of its bundled WEB line', () => {
    expect(ecc).toHaveLength(29);
    expect(E01_E12_CATALOGUE.map((e) => e.key)).toEqual(ecc.map(({ v }) => v.key));
    expect(V1_CATALOGUE).toHaveLength(45);
    expect(new Set(V1_CATALOGUE.map((e) => e.key)).size).toBe(45);
    for (const { p, v } of ecc) {
      const e = catalogueEntry('ecclesiastes', p.ch, v.verse)!;
      expect([e.key, e.symbol, e.label, ...e.swatch]).toEqual([v.key, v.symbol, ...v.detail]);
      expect('excerpt' in e).toBe(false);
      expect(eIds(p.ch)).toContain(v.verse);
      const line = queryBundledVerse('ecclesiastes', p.ch, v.verse)!;
      const quoted = choiceExcerpt('ecclesiastes', p.ch, v.verse)!;
      // The quote is the atlas excerpt (up to its closing stop) and a real part of the line.
      expect(norm(line)).toContain(norm(quoted));
      expect(end(quoted), v.key).toBe(end(v.excerpt));
    }
    // v1 mappings: James stays first and unchanged; the repair index stays the James 5 one.
    expect(V1_CATALOGUE.slice(0, 16).map((e) => e.key)).toEqual([...J01_J04_CATALOGUE, ...J05_CATALOGUE].map((e) => e.key));
    expect(repairIndex('ecclesiastes')).toEqual([]);
  });

  it('places each of the sixteen drawn verses on its own history, never on a one-verse sliver or bare warp', () => {
    const bare = eCloth('bare', eSnap([]), 1);
    for (const e of drawn) {
      expect(isFittedSpec(e), e.key).toBe(true);
      const placed = resolveDetail(e, through(e.chapter));
      expect(placed, `${e.key} on Ecclesiastes 1–${e.chapter}`).not.toBeNull();
      expect(placed!.nodes.length).toBeGreaterThan(0);
      expect(placed!.accessibilityLabel.startsWith(e.label)).toBe(true);
      expect(placed!.poseId).toBe('study');
      // Held to loom.js's own place: atlas.json's detail centre, but for the wheat's foot line (loom.js y 377).
      expect([placed!.transform.x, placed!.transform.y]).toEqual([e.swatch[0], e.symbol === 'wheat' ? 377 : e.swatch[1]]);
      expect(placed!.transform.scale).toBeCloseTo(VALLEY_POSES[e.key].k, 1);
      // The thumbnail crop holds its measured bounds, which stay on the woven field above the hem.
      // (3:1's leaves cross the valley: their thumbnail is the swatch window, tested with the S11 crops.)
      const [cx, cy, cw, chh] = placed!.crop;
      if (e.symbol !== 'autumn') {
        expect(cx).toBeLessThanOrEqual(placed!.bounds.x0 + 0.01);
        expect(cx + cw).toBeGreaterThanOrEqual(placed!.bounds.x1 - 0.01);
      }
      expect(cy + chh).toBeGreaterThan(placed!.bounds.y0);
      expect(placed!.bounds.y1).toBeLessThanOrEqual(420);
      const sliver = eCloth(`sliver${e.chapter}`, eSnap([[e.chapter, [1]]]), e.chapter);
      expect(resolveDetail(e, sliver), `${e.key} on ${e.chapter}:1 alone`).toBeNull();
      expect(fitReport(e, sliver)[0].reasons).toContain('unwoven');
      expect(resolveDetail(e, bare)).toBeNull();
    }
  });

  it('offers each drawn verse of a sitting with its own excerpt, label and crop, and only the sitting’s own verses', () => {
    // A verse with no picture would only lose its own offer: every catalogue entry is now drawn (Part B: chapters 9–12).
    for (const e of E01_E12_CATALOGUE) expect(isFittedSpec(e), e.key).toBe(true);
    const offers = eligibleChoices({ book: 'ecclesiastes', chapter: 8, sittingIds: eIds(8), range: { first: 1, last: eIds(8).at(-1)! }, scene: through(8) });
    expect(offers.map((o) => o.key)).toEqual(['e08-v1', 'e08-v16']);
    for (const o of offers) {
      expect(o.excerpt).toBe(choiceExcerpt('ecclesiastes', 8, o.verse));
      expect(o.label).toBe(catalogueEntry('ecclesiastes', 8, o.verse)!.label);
      expect(o.crop).toEqual(o.placement.crop);
    }
    // Only the sitting's own verses: a split sitting of 8:1–8 offers 8:1 alone.
    const split = eligibleChoices({ book: 'ecclesiastes', chapter: 8, sittingIds: eIds(8).slice(0, 8), range: { first: 1, last: 8 }, scene: through(8) });
    expect(split.map((o) => o.key)).toEqual(['e08-v1']);
  });

  it('draws each motif with loom.js’s counts and extents (within 2% of the cloth)', () => {
    const at = (key: string) => resolveDetail(catalogueEntry('ecclesiastes', +key.slice(1, 3), +key.slice(5))!, through(+key.slice(1, 3)))!;
    const near = (a: number, b: number, what = '') => expect(Math.abs(a - b), `${what} ${a} vs ${b}`).toBeLessThanOrEqual(0.02 * W);
    // 1:5 sun on water and 8:1 glints: 48 streaks, a star every seventh, within 64 × 27 of the centre.
    for (const key of ['e01-v5', 'e08-v1']) {
      const d = at(key);
      expect(nodesOf(d).filter((n) => n.style === 'stroke').length).toBeGreaterThan(0);
      near((d.bounds.x0 + d.bounds.x1) / 2, d.transform.x + 9);
      expect(d.bounds.x1 - d.bounds.x0).toBeLessThanOrEqual(64 + 21 + 22);
    }
    // 1:7 current: three crests at 0.6, the river's own width apart from its banks.
    expect(fills(at('e01-v7'), '#11889a')).toHaveLength(1);
    expect(fills(at('e01-v7'), '#153960')).toHaveLength(2);
    // 2:4 the vine at 0.57: fifteen grapes in five rows.
    const vine = at('e02-v4');
    expect(nodesOf(vine).filter((n) => n.style === 'fill' && ['#4a2864', '#832f56', '#282953'].includes(n.paint as string)).length).toBeGreaterThan(0);
    near(vine.bounds.x1 - vine.bounds.x0, 116 * 0.57 + 6);
    // 2:5 eleven flowers from x 238, 27 apart.
    const garden = at('e02-v5');
    near(garden.bounds.x0, 238 - 20);
    near(garden.bounds.x1, 238 + 270 + 20);
    // 3:5 six stones; 4:12 three strands from x 287 to 491 about y 355.
    const stones = at('e03-v5');
    expect(fills(stones, '#994932').length + fills(stones, '#376886').length).toBe(6);
    const cord = at('e04-v12');
    expect([IVORY_CORD, '#f47349', '#ffcc6a'].flatMap((paint) => shapes(cord, 'stroke', paint))).toHaveLength(3);
    near(cord.bounds.x0, 287 - 3);
    near(cord.bounds.x1, 491 + 3);
    near((cord.bounds.y0 + cord.bounds.y1) / 2, 355);
    // 5:2 starlight spread 129 × 22 about (390, 319); 8:16 89 × 40 about (280, 195).
    for (const [key, sx, sy] of [['e05-v2', 129, 22], ['e08-v16', 89, 40]] as const) {
      const d = at(key);
      // Centres fall inside the spread; the biggest stars reach up to 12 beyond it.
      expect(d.bounds.x1 - d.bounds.x0).toBeLessThanOrEqual(sx + 24);
      expect(d.bounds.x1 - d.bounds.x0).toBeGreaterThanOrEqual(0.8 * sx);
      expect(d.bounds.y1 - d.bounds.y0).toBeLessThanOrEqual(sy + 24);
      near((d.bounds.x0 + d.bounds.x1) / 2, d.transform.x, key);
    }
    // 5:9 eight stalks from 617 - 84; 7:6 the pot hung above the flames at (665, 270).
    const wheat = at('e05-v9');
    near(wheat.bounds.x0, 617 - 84 - 18);
    near(wheat.bounds.x1, 617 + 84 + 14);
    const fire = at('e07-v6');
    expect(fills(fire, '#c44922')).toHaveLength(3);
    near(fire.bounds.y1, 270 + 3);
    near(fire.bounds.y0, 270 - 64);
    // 6:12 three cypresses with their shadows; 7:19 seven houses on the hilltop.
    expect(fills(at('e06-v12'), '#102742')).toHaveLength(3);
    const city = at('e07-v19');
    expect(fills(city, '#bc5733')).toHaveLength(7);
    near((city.bounds.x0 + city.bounds.x1) / 2, 435);
    // 3:1 fifteen leaves from x 153 to 587; 4:6 eleven from x 152 to 292.
    const autumn = at('e03-v1');
    expect(fills(autumn, '#d65529').length + fills(autumn, '#ffc146').length).toBe(15);
    near(autumn.bounds.x0, 153 - 22);
    expect(fills(at('e04-v6'), '#d15a35')).toHaveLength(11);
  });

  it('rules out a second subject on the same reach of river: the cord and the stones never share it', () => {
    const full = through(4);
    const stones = resolveDetail(catalogueEntry('ecclesiastes', 3, 5)!, full)!;
    expect(resolveDetail(catalogueEntry('ecclesiastes', 4, 12)!, full, [held(stones, 1)])).toBeNull();
    expect(fitReport(catalogueEntry('ecclesiastes', 4, 12)!, full, [held(stones, 1)])[0].reasons).toContain('occupied:pick:1');
  });

  it('fits each subject to its support: water for reflections and the riverbed, ground for roots and walls, a lane for the cord', () => {
    const sup = (key: string) => resolveDetail(catalogueEntry('ecclesiastes', +key.slice(1, 3), +key.slice(5))!, through(+key.slice(1, 3)))!.supportId;
    expect(['e01-v5', 'e01-v7', 'e03-v5'].map(sup)).toEqual(['water/river', 'water/river', 'water/river']);
    expect(sup('e02-v4')).toMatch(/^fields\//);
    expect(sup('e05-v9')).toMatch(/^fields\//);
    expect(sup('e07-v6')).toMatch(/^fields\//);
    expect(sup('e07-v19')).toMatch(/^(fields|hills)\//);
    expect(sup('e04-v12')).toBe('ornament/cord');
    // A trimmed river (its mouth unwoven: chapter 1 read only in part) holds no glint.
    const part = eCloth('e1part', eSnap([[1, eIds(1).slice(0, 6)]]), 1);
    expect(resolveDetail(catalogueEntry('ecclesiastes', 1, 5)!, part)).toBeNull();
  });

  it('keeps every earlier choice fixed as more are woven, in either order, and draws the same commands on replay', () => {
    const full = through(8);
    // e-many's own choices of these chapters (2:4, 3:5, 5:9, 7:19: the vine and the wheat meet, as on the plate), and two more.
    const keys = ['e02-v4', 'e03-v5', 'e05-v9', 'e07-v19', 'e06-v9', 'e08-v16'];
    const entries = keys.map((k) => catalogueEntry('ecclesiastes', +k.slice(1, 3), +k.slice(5))!);
    const alone = entries.map((e) => resolveDetail(e, full)!);
    for (const order of [entries, [...entries].reverse()]) {
      const kept: ResolvedDetail[] = [];
      for (const e of order) {
        const d = resolveDetail(e, full, kept.map(held))!;
        expect(d, e.key).not.toBeNull();
        expect(d.bounds).toEqual(alone[entries.indexOf(e)].bounds);
        kept.push(d);
      }
      for (let i = 0; i < kept.length; i++) for (let j = i + 1; j < kept.length; j++) expect(overlaps(kept[i].bounds, kept[j].bounds) && kept[i].symbol !== 'stars' && kept[j].symbol !== 'stars' ? `${kept[i].key}×${kept[j].key}` : '').toBe('');
    }
    // A fresh build of the same history draws the same commands.
    const again = tapestryCloth(eSnap(Array.from({ length: 8 }, (_, i) => i + 1)), 8)!;
    for (const e of entries) expect(JSON.stringify(resolveDetail(e, again))).toBe(JSON.stringify(resolveDetail(e, full)));
    // Laid on the cloth after the picture, under the wash, seams and grain; one group per verse.
    const laid = applyDetailsToScene(full, alone);
    const order = laid.root.items.map((n) => n.id);
    expect(order.indexOf('details')).toBeLessThan(order.indexOf('wash'));
    const group = laid.root.items.find((n) => n.id === 'details')!;
    const ids = groupsOf(group).slice(1).filter((g) => group.kind === 'group' && group.items.includes(g)).map((g) => g.id);
    expect(ids).toEqual(keys.map((k) => `detail/${k}`));
  });

  it('leaves James and every James pick exactly as it was', () => {
    const james = cloth('prefix5', prefix(5));
    for (const e of [...J01_J04_CATALOGUE, ...J05_CATALOGUE]) expect(isFittedSpec(e)).toBe(isFitted(e.symbol));
    expect(digest(resolveDetail(catalogueEntry('james', 4, 13)!, james))).toBe(digest(resolveDetail(catalogueEntry('james', 4, 13)!, jamesCloth(prefix(5)))));
  });
});

// tapestry-art S11 (Part B) — chapters 9–12: the thirteen remaining valley
// verses, the songbird's perch or flight, ripples bent to the river, the
// room-ahead fish fixture and 12:5 as a blossom-only change. Synthetic histories.
describe('tapestry-art S11 — the valley’s verse details (chapters 9–12)', { timeout: 180_000 }, () => {
  const eIds = (ch: number) => bundledVerseIds('ecclesiastes', ch);
  const eSnap = (chapters: readonly (number | readonly [number, readonly number[]])[]): WeaveSnapshot => ({
    book: 'ecclesiastes',
    chapterTotal: 12,
    chapters: chapters.map((c) => {
      const [chapter, covered] = typeof c === 'number' ? [c, eIds(c)] : c;
      return { chapter, verseIds: eIds(chapter), covered };
    }),
  });
  const valley = new Map<string, Scene>();
  const eCloth = (key: string, s: WeaveSnapshot, ch: number) => valley.get(key) ?? valley.set(key, tapestryCloth(s, ch)!).get(key)!;
  const upto = (ch: number) => Array.from({ length: ch }, (_, i) => i + 1);
  const through = (ch: number) => eCloth(`through${ch}`, eSnap(upto(ch)), ch);
  const entry = (key: string) => catalogueEntry('ecclesiastes', +key.slice(1, 3), +key.slice(5))!;
  const at = (key: string) => resolveDetail(entry(key), through(entry(key).chapter))!;
  const nodesOf = (d: ResolvedDetail) => drawsOf({ kind: 'group', id: 'd', items: [...d.nodes] });
  const shapes = (d: ResolvedDetail, style: 'fill' | 'stroke', paint: string) =>
    nodesOf(d)
      .filter((n) => n.style === style && n.paint === paint)
      .flatMap((n) => n.d.split(/(?=M)/).filter(Boolean))
      .map((d) => boundsOf(d));
  const near = (a: number, b: number, what = '') => expect(Math.abs(a - b), `${what} ${a} vs ${b}`).toBeLessThanOrEqual(0.02 * W);
  const late = E01_E12_CATALOGUE.filter((e) => e.chapter > 8);
  const fish = entry('e09-v12');
  const ripples = entry('e11-v1');
  const ahead = (...keys: string[]) => keys.map((k) => ({ id: k, spec: entry(k), sites: [] }));
  const fishOf = (d: ResolvedDetail) => JSON.stringify(d.nodes);

  it('places each of the thirteen verses of chapters 9–12 on its own history, never on a one-verse sliver or bare warp', () => {
    const bare = eCloth('bare', eSnap([]), 1);
    expect(late.map((e) => e.key)).toEqual(['e09-v7', 'e09-v11', 'e09-v12', 'e10-v9', 'e10-v20', 'e11-v1', 'e11-v3', 'e11-v6', 'e11-v7', 'e12-v2', 'e12-v4', 'e12-v5', 'e12-v6']);
    for (const e of late) {
      const placed = resolveDetail(e, through(e.chapter));
      expect(placed, `${e.key} on Ecclesiastes 1–${e.chapter}`).not.toBeNull();
      expect(placed!.nodes.length).toBeGreaterThan(0);
      expect(placed!.accessibilityLabel.startsWith(e.label)).toBe(true);
      expect(placed!.accessibilityLabel).not.toContain('in the valley');
      expect(placed!.bounds.y1).toBeLessThanOrEqual(420);
      const [cx, , cw] = placed!.crop;
      // The blossom and the cord change the whole picture: their thumbnails are the plate's swatch window.
      if (e.symbol !== 'almond' && e.symbol !== 'silver') {
        expect(cx).toBeLessThanOrEqual(placed!.bounds.x0 + 0.01);
        expect(cx + cw).toBeGreaterThanOrEqual(placed!.bounds.x1 - 0.01);
      }
      const sliver = eCloth(`sliver${e.chapter}`, eSnap([[e.chapter, [1]]]), e.chapter);
      expect(resolveDetail(e, sliver), `${e.key} on ${e.chapter}:1 alone`).toBeNull();
      expect(resolveDetail(e, bare)).toBeNull();
    }
    // Chapter 12 offers all four of its verses, each with the placement its thumbnail shows.
    const offers = eligibleChoices({ book: 'ecclesiastes', chapter: 12, sittingIds: eIds(12), range: { first: 1, last: eIds(12).at(-1)! }, scene: through(12) });
    expect(offers.map((o) => o.key)).toEqual(['e12-v2', 'e12-v4', 'e12-v5', 'e12-v6']);
    for (const o of offers) expect(o.crop).toEqual(o.placement.crop);
  });

  it('draws each motif at loom.js’s place, counts and extents (within 2% of the cloth)', () => {
    // Authored centres, as atlas.json (the fish, perch, ripples and blossom are checked in their own tests).
    for (const key of ['e09-v7', 'e10-v9', 'e10-v20', 'e11-v6', 'e12-v2']) {
      const d = at(key);
      near(d.transform.x, VALLEY_POSES[key].x, key);
      near(d.transform.y, VALLEY_POSES[key].y, key);
    }
    // 9:11 and 11:7: 37 rays about the moon from radius 56 to 76–98, on opposite halves of it (loom.js adds π in chapter 11).
    const [r9, r11] = [at('e09-v11'), at('e11-v7')];
    for (const d of [r9, r11]) {
      near((d.bounds.x0 + d.bounds.x1) / 2, 380, d.key);
      expect(d.bounds.x1 - d.bounds.x0).toBeGreaterThan(2 * 76);
      expect(d.bounds.x1 - d.bounds.x0).toBeLessThanOrEqual(2 * 98 + 8);
    }
    expect(r9.bounds.y0).toBeGreaterThanOrEqual(130 - 14);
    expect(r11.bounds.y1).toBeLessThanOrEqual(130 + 14);
    near(r9.bounds.y1 - 130, 130 - r11.bounds.y0, 'ray reach');
    // 10:20 five birds in a 140-wide flock; 11:3 the rain swatch about the moon; 12:6 the cord from 181 to 579 near y 54–90.
    const birds = at('e10-v20');
    expect(birds.bounds.x1 - birds.bounds.x0).toBeLessThanOrEqual(160);
    // Rain falls across the whole sky (as James 5:18); it holds its viewfinder's patch, atlas.json's swatch.
    const rain = at('e11-v3');
    near((rain.bounds.x0 + rain.bounds.x1) / 2, 499, 'rain');
    const cord = at('e12-v6');
    near(cord.bounds.x0, 380 - 199 - 7);
    near(cord.bounds.x1, 380 + 199 + 7);
    expect(cord.bounds.y1).toBeLessThanOrEqual(54 + 36 + 12);
    // 12:2 stars and 9:7 grapes keep their loom extents.
    expect(at('e09-v7').bounds.x1 - at('e09-v7').bounds.x0).toBeLessThanOrEqual(116 + 6);
  });

  it('12:4 perches with both feet on a real limb near the study, draws no twig of its own, else flies, else is not offered', () => {
    const full = through(12);
    const bird = entry('e12-v4');
    const perched = resolveDetail(bird, full)!;
    expect([perched.poseId, perched.supportId]).toEqual(['perched', 'bough/east/limb5']);
    near(perched.transform.x, 604, 'perch x');
    near(perched.transform.y, 139, 'perch y');
    // At the plates' size (e12-v4, fit-perch): 0.83 of loom.js's own, beak to tail about 92 across.
    expect(perched.transform.scale).toBeCloseTo(0.83, 1);
    near(perched.bounds.x1 - perched.bounds.x0, 92, 'perched width');
    // Both toes on the limb's upper edge (the fit report's 'loose-toes' check), and no twig: loom.js's own twig is a
    // 6-wide ink stroke with two leaves under the feet; the cloth's limb is the perch.
    const tries = fitReport(bird, full).filter((t) => t.poseId === 'perched');
    const chosen = tries.filter((t) => t.supportId === perched.supportId && t.quality === 0 && t.reasons.length === 0);
    expect(chosen.length).toBeGreaterThan(0);
    // Its two toes both lie within 1 of the limb's upper edge (the fit's 'loose-toes' check).
    for (const t of chosen) expect(t.reasons).not.toContain('loose-toes');
    expect(nodesOf(perched).some((n) => n.style === 'stroke' && n.width === 6)).toBe(false);
    expect(shapes(perched, 'fill', '#187660')).toHaveLength(0);
    // Every limb taken: the approved flying pose, wings clear in open sky.
    const limbs: Reservation = { id: 'boughs', boxes: tries.map((t) => t.box) };
    const flying = resolveDetail(bird, full, [limbs])!;
    expect(flying.poseId).toBe('flight');
    expect(flying.supportId).toBe('sky/open');
    // Plate fit-flight: from the near wing's tip (x 230) to the beak (298), wing tips down to the tail (y 129–166).
    near(flying.bounds.x0, 230, 'wing tip');
    near(flying.bounds.x1, 298, 'beak');
    near(flying.bounds.y0, 129, 'wings up');
    near(flying.bounds.y1, 166, 'tail');
    expect(fitReport(bird, full, [limbs]).find((t) => t.poseId === 'flight')!.reasons).toEqual([]);
    expect(overlaps(flying.bounds, { x0: 320, y0: 70, x1: 440, y1: 190 })).toBe(false); // clear of the moon
    // The sky taken too (or unwoven): no offer.
    const sky: Reservation = { id: 'sky', boxes: [flying.bounds] };
    expect(resolveDetail(bird, full, [limbs, sky])).toBeNull();
    const noSky = eCloth('e12part', eSnap([...upto(9), [10, [1]], [11, [1]], [12, [1]]]), 12);
    expect(resolveDetail(bird, noSky, [limbs])).toBeNull();
    expect(fitReport(bird, noSky).find((t) => t.poseId === 'flight')!.reasons).toContain('unwoven');
  });

  it('11:1 bends its crests along the river and clips them at the banks; without a run of woven river there is no offer', () => {
    const full = through(11);
    const d = resolveDetail(ripples, full)!;
    expect(d.supportId).toBe('water/river');
    const water = full.supports.find((s) => s.id === 'water/river')!;
    const clipped = groupsOf({ kind: 'group', id: 'd', items: [...d.nodes] }).filter((g) => g.kind === 'group' && g.clip === water.d);
    expect(clipped.length).toBeGreaterThan(0);
    // Four long crests at the plate's reach (fit-ripples, room-together): x 242–402, y 343–399.
    expect(shapes(d, 'fill', '#127e98')).toHaveLength(4);
    expect(shapes(d, 'fill', '#153960')).toHaveLength(4);
    expect(shapes(d, 'stroke', '#102742')).toHaveLength(4);
    expect(shapes(d, 'stroke', '#fff1bd')).toHaveLength(4);
    near(d.bounds.x0, 242);
    near(d.bounds.x1, 402);
    // A bank cut in two (chapter 2 read only in part) leaves no run long enough.
    const dry = eCloth('e11dry', eSnap([1, [2, [1]], ...upto(11).slice(2)]), 11);
    expect(resolveDetail(ripples, dry)).toBeNull();
  });

  it('room for later chapters: the fish take the downstream site while 11:1 is still to come, and never move', () => {
    const nine = through(9);
    const tries = fitReport(fish, nine);
    expect(tries.map((t) => t.poseId)).toEqual(['bend', 'downstream']);
    for (const t of tries) expect(t.reasons, t.id).toEqual([]);
    // Two equally good sites (both q0); only the bend takes the ripples' one long run: costs 1 and 0.
    const sites = [...sceneSitesOf(ripples, nine)];
    expect(sites.length).toBeGreaterThan(0);
    const cost = (t: (typeof tries)[number]) => futureCost([t.box], [], [{ id: 'e11-v1', sites }]);
    expect(tries.map((t) => [t.quality, cost(t)])).toEqual([[0, 1], [0, 0]]);
    const fishes = resolveDetail(fish, nine, [], ahead('e11-v1'))!;
    expect(fishes.poseId).toBe('downstream');
    // Unaware of the ripples, the stable order takes the bend (plate room-centre).
    expect(resolveDetail(fish, nine)!.poseId).toBe('bend');
    // The ripples then fit beside the fish; the fish's commands are the same whether or not 11:1 is added.
    const eleven = through(11);
    const kept = resolveDetail(fish, eleven, [], ahead('e11-v1'))!;
    expect(fishOf(kept)).toBe(fishOf(fishes));
    const waves = resolveDetail(ripples, eleven, [held(kept, 0)])!;
    expect(waves).not.toBeNull();
    const withWaves = applyDetailsToScene(eleven, [kept, waves]);
    const without = applyDetailsToScene(eleven, [kept]);
    const fishGroup = (s: Scene) => JSON.stringify(groupsOf(s.root).find((g) => g.id === 'detail/e09-v12'));
    expect(fishGroup(withWaves)).toBe(fishGroup(without));
    // When the bend is the only valid site today, the fish keep it even though the ripples then lose theirs.
    const downstreamTaken: Reservation = { id: 'pick:x', boxes: [tries[1].box] };
    const central = resolveDetail(fish, nine, [downstreamTaken], ahead('e11-v1'))!;
    expect(central.poseId).toBe('bend');
    expect(resolveDetail(ripples, eleven, [downstreamTaken, held(central, 1)])).toBeNull();
    // Reverse the reading order: the ripples first, then the fish still downstream; a replay draws the same commands.
    const first = resolveDetail(ripples, eleven)!;
    const after = resolveDetail(fish, eleven, [held(first, 0)])!;
    expect(after.poseId).toBe('downstream');
    expect(fishOf(after)).toBe(fishOf(fishes));
    const replay = tapestryCloth(eSnap(upto(11)), 11)!;
    expect(JSON.stringify(resolveDetail(fish, replay, [held(resolveDetail(ripples, replay)!, 0)]))).toBe(JSON.stringify(after));
  });

  it('12:5 opens only the blossom: the land is untouched and each opened bud sits on its own bough joint or tip', () => {
    const full = through(12);
    const blossom = at('e12-v5');
    expect(BLOSSOM_SEEDS).toEqual(STUDY['moon/bloom'].bough);
    const laid = applyDetailsToScene(full, [blossom]);
    const rest = (s: Scene) => JSON.stringify(s.root.items.filter((n) => n.id !== 'details'));
    expect(rest(laid)).toBe(rest(full));
    const joints = full.supports.filter((s) => /^bough\/(west|east)\/(joint|tip)\d+$/.test(s.id)).map((s) => s.points!);
    for (const side of ['west', 'east'] as const) {
      const buds = openedBuds(side);
      expect(buds.length).toBeGreaterThan(0);
      for (const b of buds) {
        const [x, y] = budAt(side, b, W);
        expect(Math.min(...joints.map((p) => Math.hypot(p[0] - x, p[1] - y))), `${side} ${b.x},${b.y}`).toBeLessThanOrEqual(1);
      }
    }
    // The earlier details already stitched over the boughs never block it.
    const busy: Reservation = { id: 'all', boxes: [{ x0: 0, y0: 41, x1: W, y1: 420 }] };
    expect(resolveDetail(entry('e12-v5'), full, [busy])).not.toBeNull();
  });

  it('crops each thumbnail to the plate’s window (screen-choose-e) and never into the border', () => {
    // Chapter 12's four offers, against their atlas.json swatch windows, edge by edge within 2% of the cloth.
    for (const key of ['e12-v4', 'e12-v5', 'e12-v6']) {
      const e = entry(key);
      const [x, y, w, h] = at(key).crop;
      const [px, py, pw, ph] = detailCrop(e.swatch[0], e.swatch[1], e.swatch[2]);
      near(x, px, `${key} left`);
      near(x + w, px + pw, `${key} right`);
      near(y, py, `${key} top`);
      near(y + h, py + ph, `${key} bottom`);
    }
    // 12:2's starfield frames its whole spread: its crop holds the plate's window, its right edge 15.7 out (2.07%).
    {
      const e = entry('e12-v2');
      const [x, y, w, h] = at('e12-v2').crop;
      const [px, py, pw, ph] = detailCrop(e.swatch[0], e.swatch[1], e.swatch[2]);
      expect(x <= px && y <= py && x + w >= px + pw && y + h >= py + ph).toBe(true);
      for (const [a, b] of [[x, px], [y, py], [y + h, py + ph]]) near(a, b, 'e12-v2');
      expect(x + w - (px + pw)).toBeLessThanOrEqual(16);
    }
    // The blossom and the cord crop to their swatch exactly (not their cloth-wide bounds); so do 3:1's leaves.
    for (const key of ['e12-v5', 'e12-v6', 'e03-v1']) expect(at(key).crop).toEqual(detailCrop(entry(key).swatch[0], entry(key).swatch[1], entry(key).swatch[2]));
    // No thumbnail of either book reaches the border strips.
    for (const e of E01_E12_CATALOGUE) {
      const [, y, , h] = at(e.key).crop;
      expect(y, e.key).toBeGreaterThanOrEqual(41);
      expect(y + h, e.key).toBeLessThanOrEqual(420);
    }
  });

  it('e-many: every pick in seal order, and the picker’s crop and thumbnail come from the placement the cloth draws', () => {
    const picks = ['e02-v4', 'e03-v5', 'e05-v9', 'e07-v19', 'e09-v12', 'e10-v20', 'e12-v5'];
    const kept: ResolvedDetail[] = [];
    for (const key of picks) {
      const e = entry(key);
      const sitting = eIds(e.chapter);
      const offers = eligibleChoices({
        book: 'ecclesiastes',
        chapter: e.chapter,
        sittingIds: sitting,
        range: { first: 1, last: sitting.at(-1)! },
        scene: through(e.chapter),
        reservations: kept.map(held),
      });
      const o = offers.find((x) => x.key === key);
      expect(o, key).toBeDefined();
      expect(o!.crop).toEqual(o!.placement.crop);
      kept.push(o!.placement);
    }
    // The 3:5 stones hold the downstream reach, so the fish take the bend (plate e-many).
    expect(kept[4].poseId).toBe('bend');
    const cloth = applyDetailsToScene(through(12), kept);
    for (const d of kept) expect(JSON.stringify(groupsOf(cloth.root).find((g) => g.id === `detail/${d.key}`)!.kind === 'group' ? (groupsOf(cloth.root).find((g) => g.id === `detail/${d.key}`) as { items: unknown }).items : null)).toBe(JSON.stringify(d.nodes));
  });
});

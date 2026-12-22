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
import { groupsOf, type Scene, type WeaveSnapshot } from '../src/tapestry/scene';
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
    expect(digest(repaired)).toBe('fdbb20dae035192453f87f4f814a16221fff188e60fc31820547b4b5e1ea6ccb');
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

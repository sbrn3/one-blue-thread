import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { CANON } from '../src/text/canon';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import { baseFamilyOf, bindingFor, familyOf, sceneFor } from '../src/ui/art/registry';
import { MAX_ART_PATHS } from '../src/ui/art/geometry';
import { TEXTILE_FAMILIES, bandOf, familyArt, textileFamily, worldPath } from '../src/tapestry/families';
import {
  hasCloth,
  hasTapestry,
  tapestryArt,
  tapestryCloth,
  tapestryCovers,
  tapestryInk,
  tapestryPanel,
  tapestryView,
} from '../src/tapestry/valley';
import {
  HEADER_RATIO,
  PANEL_CHAPTERS,
  W,
  Y0,
  Y1,
  boundsOf,
  drawsOf,
  groupsOf,
  panelOf,
  panelSeed,
  panelSize,
  parsePaint,
  pointsOf,
  type Scene,
  type WeaveSnapshot,
} from '../src/tapestry/scene';

// tapestry-art S04 — landscapes for the wider canon. Node only: the suite
// checks the commands both renderers replay (coverage of the canon, chapter
// bounds, seeds, supports, masks and budgets); raster texture and feel are the
// device check's.

const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const textOf = (s: Scene) => drawsOf(s.root).reduce((n, d) => n + d.d.length, 0);
const group = (s: Scene, id: string) => groupsOf(s.root).find((g) => g.id === id);

/** One short book per family, and the one-chapter Obadiah. */
const SAMPLES = { river: 'amos', sea: 'jonah', fields: 'ruth', desert: 'nahum', peaks: 'obadiah' } as const;

function weave(book: string, chapters: [number, number[] | 'all'][]): WeaveSnapshot {
  return {
    book,
    chapterTotal: bundledChapterCount(book),
    chapters: chapters.map(([chapter, covered]) => {
      const verseIds = bundledVerseIds(book, chapter);
      return { chapter, verseIds, covered: covered === 'all' ? verseIds : covered };
    }),
  };
}
const whole = (book: string) =>
  weave(book, Array.from({ length: bundledChapterCount(book) }, (_, i) => [i + 1, 'all'] as [number, 'all']));
const bare = (book: string) => weave(book, []);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the wider canon', () => {
  const covered = CANON.filter((b) => textileFamily(b.id) !== null);

  it('weaves every book of the five families, and only those; James and Ecclesiastes keep their own', () => {
    for (const b of CANON) {
      const family = baseFamilyOf(b.id);
      const expected = family !== null && (TEXTILE_FAMILIES as readonly string[]).includes(family) && b.id !== 'james';
      expect(textileFamily(b.id) !== null, b.id).toBe(expected);
      expect(hasTapestry(b.id), b.id).toBe(expected || b.id === 'james' || b.id === 'ecclesiastes');
    }
    expect(tapestryArt('james')?.book).toBe('james');
    expect(tapestryArt('ecclesiastes')?.book).toBe('ecclesiastes');
    expect(covered.length).toBe(35);
  });

  it('reports a missing family: each of the five holds books and draws a landscape with supports', () => {
    for (const family of TEXTILE_FAMILIES) {
      const books = covered.filter((b) => textileFamily(b.id) === family);
      expect(books.length, family).toBeGreaterThan(0);
      const ink = tapestryInk(books[0].id)!;
      expect(ink, family).not.toBeNull();
      expect(ink.supports.filter((s) => s.kind === 'ridge').length, family).toBeGreaterThan(0);
      expect(drawsOf(ink.root).length, family).toBeGreaterThan(20);
    }
  });

  it('keeps the base family apart from chapter overrides, and leaves those overrides untouched', () => {
    expect(baseFamilyOf('psalms')).toBe('river');
    expect(familyOf({ book: 'psalms', chapter: 1 })).toBe('garden');
    expect(baseFamilyOf('mark')).toBe('sea');
    expect(familyOf({ book: 'mark', chapter: 11 })).toBe('city');
    expect(baseFamilyOf('nowhere')).toBeNull();
    // Read draws a chapter from the tapestry only when it shows its book's own landscape.
    expect(tapestryCovers({ book: 'psalms', chapter: 2 })).toBe(true);
    expect(tapestryCovers({ book: 'psalms', chapter: 23 })).toBe(false); // relief
    expect(tapestryCovers({ book: 'psalms', chapter: 119 })).toBe(false); // lamp
    expect(tapestryCovers({ book: 'mark', chapter: 11 })).toBe(false); // city
    expect(tapestryCovers({ book: 'mark', chapter: 4 })).toBe(true);
    expect(tapestryCovers({ book: 'exodus', chapter: 14 })).toBe(false); // sea
    expect(tapestryCovers({ book: 'exodus', chapter: 16 })).toBe(true);
    expect(tapestryCovers({ book: 'genesis', chapter: 1 })).toBe(false);
    expect(tapestryCovers({ book: 'james', chapter: 1 })).toBe(true);
    expect(tapestryCovers({ book: 'ecclesiastes', chapter: 12 })).toBe(true);
    for (const b of covered) {
      for (let c = 1; c <= bundledChapterCount(b.id); c++) {
        const ref = { book: b.id, chapter: c };
        expect(tapestryCovers(ref), `${b.id} ${c}`).toBe(sceneFor(ref) === baseFamilyOf(b.id));
      }
    }
  });

  it('leaves every binding as it was', () => {
    expect(digest(CANON.map((b) => [b.id, bindingFor(b.id)]))).toBe(
      '4a1bc81e554a1c5d5f43e247b667f76104765999c846282d812fe2d1e819cc95',
    );
  });
});

describe('chapters and panels', () => {
  it('gives every bundled chapter of every covered book a window inside its panel', { timeout: 30_000 }, () => {
    let routes = 0;
    for (const b of CANON.filter((x) => textileFamily(x.id) !== null)) {
      const total = bundledChapterCount(b.id);
      expect(total, b.id).toBeGreaterThan(0);
      for (let c = 1; c <= total; c++) {
        const art = familyArt(b.id, c)!;
        expect(art.chapters).toBe(panelSize(total, panelOf(c)));
        expect(bandOf(b.id, c)).toBe(c - panelOf(c) * PANEL_CHAPTERS);
        const [x, y, w, h] = tapestryView(b.id, c)!;
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(Y0);
        expect(x + w).toBeLessThanOrEqual(W);
        expect(y + h).toBeLessThanOrEqual(Y1);
        expect(h / w).toBeCloseTo(HEADER_RATIO, 3);
        // The panel's last chapter pulls back to the whole panel.
        if (bandOf(b.id, c) === art.chapters) expect([x, w]).toEqual([0, W]);
        routes++;
      }
    }
    expect(routes).toBe(CANON.filter((x) => textileFamily(x.id) !== null).reduce((n, b) => n + bundledChapterCount(b.id), 0));
  });

  it('hangs a long book in panels of twenty: Psalms 141–150 is its own ten-band panel', () => {
    expect(tapestryPanel('psalms', 20)).toBe(0);
    expect(tapestryPanel('psalms', 21)).toBe(1);
    expect(tapestryPanel('psalms', 150)).toBe(7);
    expect(familyArt('psalms', 150)!.chapters).toBe(10);
    expect(familyArt('psalms', 1)!.chapters).toBe(20);
    expect(familyArt('psalms', 21)).not.toBe(familyArt('psalms', 1));
    expect(bandOf('psalms', 141)).toBe(1);
    // Read draws a panel's own ink, not the first panel's.
    expect(tapestryInk('psalms', 150)).not.toBe(tapestryInk('psalms', 2));
  });

  it('clamps a chapter outside the book to the book, never a blank window', () => {
    const one = tapestryView('obadiah', 1)!;
    expect(one).toEqual([0, Y1 - W * HEADER_RATIO, W, W * HEADER_RATIO]);
    expect(tapestryView('obadiah', 0)).toEqual(one);
    expect(tapestryView('obadiah', 2)).toEqual(one);
    expect(tapestryView('obadiah', 99)).toEqual(one);
    expect(tapestryView('obadiah', Number.NaN)).toEqual(one);
    expect(tapestryView('amos', 40)).toEqual(tapestryView('amos', 9));
    expect(tapestryPanel('psalms', 999)).toBe(7);
  });

  it('weaves the journal only where one panel holds the whole book; longer books keep their cloth', () => {
    expect(hasCloth({ book: 'obadiah', chapterTotal: 1 })).toBe(true);
    expect(hasCloth({ book: 'amos', chapterTotal: 9 })).toBe(true);
    expect(hasCloth({ book: 'hebrews', chapterTotal: 13 })).toBe(true);
    expect(hasCloth({ book: 'james', chapterTotal: 5 })).toBe(true);
    expect(hasCloth({ book: 'psalms', chapterTotal: 150 })).toBe(false);
    expect(hasCloth({ book: 'judges', chapterTotal: 21 })).toBe(false);
    expect(hasCloth({ book: 'genesis', chapterTotal: 50 })).toBe(false);
    // A history that disagrees with the bundled book is not woven against the wrong panel.
    expect(hasCloth({ book: 'amos', chapterTotal: 8 })).toBe(false);
    expect(tapestryCloth(whole('psalms'))).toBeNull();
  });
});

describe('Obadiah, one chapter', () => {
  it('is one band: bare warp counts nothing, the seal weaves the whole panel', { timeout: 30_000 }, () => {
    const empty = tapestryCloth(bare('obadiah'))!;
    expect(empty.bands).toEqual([]);
    expect(group(empty, 'woven')).toBeUndefined();
    expect(empty.supports.some((s) => s.id === 'bank/left')).toBe(true); // geometry exists for placement, never its paint
    const full = tapestryCloth(whole('obadiah'))!;
    expect(full.bands).toHaveLength(1);
    expect(full.bands[0].complete).toBe(true);
    const b = boundsOf(full.bands[0].d);
    expect(b.y0).toBeLessThanOrEqual(Y0);
    expect(b.y1).toBeGreaterThanOrEqual(Y1);
    // One counting diamond, lit.
    expect(full.protected.filter((p) => p.id.startsWith('count/')).map((p) => p.id)).toEqual(['count/1']);
    expect(drawsOf(group(full, 'seams')!)).toHaveLength(0);
  });

  it('reveals only the sealed verses of a split sitting, and ignores a chapter the book lacks', { timeout: 30_000 }, () => {
    const ids = bundledVerseIds('obadiah', 1);
    const half = ids.slice(0, Math.floor(ids.length / 2));
    const s = tapestryCloth(weave('obadiah', [[1, half], [2, [1, 2]]]))!;
    expect(s.bands.map((b) => b.chapter)).toEqual([1]);
    const [[x0, x1]] = s.bands[0].intervals;
    expect(x0).toBe(0);
    expect(x1).toBeCloseTo((half.length / ids.length) * W, 1);
    for (const [x] of pointsOf(s.bands[0].d)) expect(x).toBeLessThanOrEqual(x1 + 2);
  });
});

describe('one drawing in ink and cloth', () => {
  const kinds = (s: Scene) => new Set(s.supports.map((p) => p.kind));

  it('registers every support and exclusion mask identically in both passes', { timeout: 30_000 }, () => {
    for (const book of Object.values(SAMPLES)) {
      const ink = tapestryInk(book)!;
      const cloth = tapestryCloth(whole(book))!;
      expect(cloth.supports, book).toEqual(ink.supports);
      expect(cloth.protected.filter((p) => !/^(border|count)\//.test(p.id)), book).toEqual(ink.protected);
      expect(cloth.occluders ?? [], book).toEqual(ink.occluders ?? []);
      expect(new Set(ink.supports.map((p) => p.id)).size, book).toBe(ink.supports.length);
    }
  });

  it('exposes only what each family draws: water by the river and the sea, none in the dry desert', () => {
    const of = (family: keyof typeof SAMPLES) => tapestryInk(SAMPLES[family])!;
    expect(of('river').supports.map((p) => p.id)).toEqual(expect.arrayContaining(['water/river', 'bank/left', 'bank/right', 'sky/open']));
    expect(of('sea').supports.map((p) => p.id)).toEqual(expect.arrayContaining(['water/sea', 'shore/rocks']));
    expect(of('sea').protected.map((p) => p.id)).toContain('boat');
    expect(kinds(of('fields'))).toContain('field');
    expect(of('fields').protected.map((p) => p.id)).toContain('town');
    expect(of('fields').occluders?.map((p) => p.id)).toEqual(['grainheads']);
    expect(kinds(of('desert')).has('water')).toBe(false);
    expect(kinds(of('desert')).has('flow')).toBe(false);
    expect(kinds(of('desert'))).toContain('slope');
    expect(of('desert').protected.map((p) => p.id)).toContain('palms');
    expect(kinds(of('peaks')).has('water')).toBe(false);
    expect(kinds(of('peaks'))).toContain('bank');
    for (const family of TEXTILE_FAMILIES) expect(of(family).protected.map((p) => p.id), family).toContain('sun');
  });

  it('keeps the sun round and in the sky, and every support inside the loom', () => {
    for (const book of Object.values(SAMPLES)) {
      const ink = tapestryInk(book)!;
      const sun = ink.protected.find((p) => p.id === 'sun')!;
      // A full circle: two arcs of equal radii, high in the sky.
      const arcs = [...sun.d.matchAll(/A([\d.]+) ([\d.]+) /g)].map((m) => [Number(m[1]), Number(m[2])]);
      expect(arcs.length, book).toBe(2);
      for (const [rx, ry] of arcs) expect(rx, book).toBe(ry);
      const b = boundsOf(sun.d);
      expect(Math.abs(b.x1 - b.x0 - 2 * arcs[0][0]), book).toBeLessThanOrEqual(0.125);
      expect(b.y1 + arcs[0][0], book).toBeLessThan(Y1 - 150);
      for (const s of ink.supports) {
        for (const [x, y] of pointsOf(s.d)) {
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
          // The engraving runs its fills a few units past its right edge (400 of 390), so do they.
          expect(x, s.id).toBeGreaterThanOrEqual(-4);
          expect(x, s.id).toBeLessThanOrEqual(W + 24);
          expect(y, s.id).toBeGreaterThanOrEqual(Y0);
        }
        // A bank's field runs on under the foot of the loom, which clips it, as in the
        // engraving; every support still lies, in part, on the woven area.
        expect(pointsOf(s.d).some(([x, y]) => x >= 0 && x <= W && y >= Y0 && y <= Y1), s.id).toBe(true);
      }
    }
  });

  it('clips the water’s glints to its own outline', { timeout: 30_000 }, () => {
    for (const book of [SAMPLES.river, SAMPLES.sea]) {
      const cloth = tapestryCloth(whole(book))!;
      const water = cloth.supports.find((p) => p.kind === 'water')!;
      const clips = groupsOf(cloth.root).filter((g) => g.clip === water.d);
      expect(clips.length, book).toBe(1);
      expect(drawsOf(clips[0]).length, book).toBeGreaterThan(0);
    }
  });

  it('the ink pass is light-independent: every paint is a print role', () => {
    for (const book of Object.values(SAMPLES)) {
      for (const d of drawsOf(tapestryInk(book)!.root)) {
        expect(typeof d.paint, book).toBe('string');
        expect(String(d.paint).startsWith('#'), `${book} ${d.id}`).toBe(false);
        expect(() => parsePaint(`@${String(d.paint)}`)).not.toThrow();
      }
    }
  });

  it('maps the engraving’s arcs exactly: a circle stays an axis-aligned ellipse through the same ends', () => {
    expect(worldPath('M10 20A5 5 0 1 0 20 20Z', { kx: 2, ky: 3, dy: 7 })).toBe('M20 67A10 15 0 1 0 40 67Z');
    expect(() => worldPath('m1 1l2 2', { kx: 1, ky: 1, dy: 0 })).toThrow();
    // Smooth curves are spelt out, reflecting the last control point.
    expect(worldPath('M0 0Q1 2 2 0T4 0', { kx: 1, ky: 1, dy: 0 })).toBe('M0 0Q1 2 2 0Q3 -2 4 0');
    expect(worldPath('M0 0C0 1 1 1 1 0S2 -1 2 0', { kx: 1, ky: 1, dy: 0 })).toBe('M0 0C0 1 1 1 1 0C1 -1 2 -1 2 0');
    // Every drawn path is M, L, Q, C, A and Z alone.
    for (const book of Object.values(SAMPLES)) {
      for (const d of drawsOf(tapestryInk(book)!.root)) expect(/[STHVstlhvmqca]/.test(d.d), `${book} ${d.id}`).toBe(false);
    }
  });

  it('weaves each band of a family panel bottom up and only its own chapter', { timeout: 30_000 }, () => {
    const amos = tapestryCloth(weave('amos', [[3, 'all'], [1, 'all']]))!;
    expect(amos.bands.map((b) => b.band)).toEqual([1, 3]);
    const [one, three] = amos.bands.map((b) => boundsOf(b.d));
    expect(one.y0).toBeGreaterThan(three.y0);
    expect(three.y1).toBeLessThan(one.y1);
  });
});

describe('seeds', () => {
  it('binds a distinct seed to every book and panel, the same on any date', () => {
    const seeds = CANON.filter((b) => textileFamily(b.id) !== null).flatMap((b) => {
      const total = bundledChapterCount(b.id);
      return Array.from({ length: Math.ceil(total / PANEL_CHAPTERS) }, (_, p) => panelSeed(b.id, p));
    });
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(panelSeed('amos', 0)).toBe(panelSeed('amos', 0));
    expect(panelSeed('amos', 0, 2)).not.toBe(panelSeed('amos', 0));
  });

  it('draws the same cloth for the same history on any date, without Math.random', { timeout: 30_000 }, () => {
    const random = vi.spyOn(Math, 'random');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-01T06:00:00Z'));
    const first = digest([tapestryCloth(whole('micah')), tapestryInk('micah')]);
    vi.setSystemTime(new Date('2031-11-20T23:00:00Z'));
    const second = digest([tapestryCloth(whole('micah')), tapestryInk('micah')]);
    expect(second).toBe(first);
    expect(random).not.toHaveBeenCalled();
  });

  it('two books of one family share the landscape and its supports but not their weft', { timeout: 30_000 }, () => {
    const amos = tapestryCloth(whole('amos'))!;
    const joel = tapestryCloth(whole('joel'))!;
    expect(joel.supports).toEqual(amos.supports);
    expect(JSON.stringify(group(joel, 'weft'))).not.toBe(JSON.stringify(group(amos, 'weft')));
    expect(tapestryView('amos', 1)).not.toEqual(tapestryView('joel', 1));
  });
});

describe('Read and the woven band frame the same landscape', () => {
  it('every window frames a ridge, water, bank, field or slope of the shared drawing', () => {
    for (const book of [...Object.values(SAMPLES), 'hebrews', 'psalms']) {
      const ink = tapestryInk(book)!;
      const total = Math.min(bundledChapterCount(book), PANEL_CHAPTERS);
      const marks = ink.supports.filter((s) => s.kind !== 'sky');
      for (let c = 1; c <= total; c++) {
        const [x, y, w, h] = tapestryView(book, c)!;
        const framed = marks.filter((m) => {
          const b = boundsOf(m.d);
          return b.x1 > x && b.x0 < x + w && b.y1 > y && b.y0 < y + h;
        });
        expect(framed.length, `${book} ${c}`).toBeGreaterThan(0);
        // Never only sky: the window reaches below the far ridges.
        expect(y + h, `${book} ${c}`).toBeGreaterThan(300);
      }
    }
  });
});

describe('cost', () => {
  it('keeps each family within the art budget, well under the valley’s ink', { timeout: 60_000 }, () => {
    for (const [family, book] of Object.entries(SAMPLES)) {
      const ink = tapestryInk(book)!;
      expect(drawsOf(ink.root).length, family).toBeLessThanOrEqual(MAX_ART_PATHS);
      expect(textOf(ink), family).toBeLessThan(531_000);
      const full = tapestryCloth(whole(book))!;
      const n = drawsOf(full.root).length;
      expect(n, family).toBeLessThan(700);
      expect(textOf(full), family).toBeLessThan(1_800_000);
      // Coverage changes the mask, never the fan-out.
      const part = tapestryCloth(weave(book, [[1, bundledVerseIds(book, 1).slice(0, 3)]]))!;
      expect(Math.abs(drawsOf(part.root).length - n), family).toBeLessThanOrEqual(8);
      expect(JSON.stringify(group(part, 'grain'))).toBe(JSON.stringify(group(full, 'grain')));
    }
  });
});

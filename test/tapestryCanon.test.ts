import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { CANON } from '../src/text/canon';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import { PLATES, SCENES, baseFamilyOf, bindingFor, engravingTreatment, familyOf, sceneFor, type SceneId } from '../src/ui/art/registry';
import { LANDSCAPE_ASPECT, MAX_ART_PATHS } from '../src/ui/art/geometry';
import {
  HEADER_GLOW,
  HEADER_H,
  HEADER_VIEW,
  headerAspect,
  TEXTILE_FAMILIES,
  bandOf,
  familyArt,
  headerInk,
  headerSceneOf,
  landmarkOf,
  textileFamily,
  thin,
  worldPath,
} from '../src/tapestry/families';
import {
  hasCloth,
  hasTapestry,
  panelProgress,
  tapestryArt,
  tapestryCloth,
  tapestryCovers,
  tapestryFocal,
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

// tapestry-art S04 — landscapes for the wider canon; S05 — every book has a
// home (the last four families, landmarks, panels of twenty). Node only: the suite
// checks the commands both renderers replay (coverage of the canon, chapter
// bounds, seeds, supports, masks and budgets); raster texture and feel are the
// device check's.

const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const textOf = (s: Scene) => drawsOf(s.root).reduce((n, d) => n + d.d.length, 0);
const group = (s: Scene, id: string) => groupsOf(s.root).find((g) => g.id === id);

/** One short book per family, and the one-chapter Obadiah and Philemon. */
const SAMPLES = {
  river: 'amos',
  sea: 'jonah',
  fields: 'ruth',
  desert: 'nahum',
  peaks: 'obadiah',
  stars: 'jude',
  garden: 'philemon',
  vines: 'galatians',
  city: 'philippians',
} as const;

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

const covered = CANON.filter((b) => textileFamily(b.id) !== null);

describe('the wider canon', () => {

  it('weaves every one of the 66 books: James and Ecclesiastes their own, every other its family', () => {
    expect(CANON.length).toBe(66);
    for (const b of CANON) {
      const own = b.id === 'james' || b.id === 'ecclesiastes';
      expect(textileFamily(b.id), b.id).toBe(own ? null : baseFamilyOf(b.id));
      expect(hasTapestry(b.id), b.id).toBe(true);
    }
    expect(tapestryArt('james')?.book).toBe('james');
    expect(tapestryArt('ecclesiastes')?.book).toBe('ecclesiastes');
    expect(covered.length).toBe(64);
    expect(TEXTILE_FAMILIES).toHaveLength(9);
    // An unknown id has no tapestry and no nearest-book stand-in.
    expect(hasTapestry('nowhere')).toBe(false);
    expect(tapestryInk('nowhere')).toBeNull();
    expect(tapestryView('nowhere', 1)).toBeNull();
    expect(tapestryCovers({ book: 'nowhere', chapter: 1 })).toBe(false);
    expect(tapestryCloth({ book: 'nowhere', chapterTotal: 3, chapters: [] })).toBeNull();
  });

  it('reports a missing family: each of the nine holds books and draws a landscape with supports', { timeout: 60_000 }, () => {
    for (const family of TEXTILE_FAMILIES) {
      const books = covered.filter((b) => textileFamily(b.id) === family);
      expect(books.length, family).toBeGreaterThan(0);
      const ink = tapestryInk(books[0].id)!;
      expect(ink, family).not.toBeNull();
      expect(ink.supports.filter((s) => s.kind === 'ridge').length, family).toBeGreaterThan(0);
      expect(drawsOf(ink.root).length, family).toBeGreaterThan(20);
    }
  });

  it('keeps the base family apart from chapter overrides, and sets each exception into its panel as a landmark', { timeout: 60_000 }, () => {
    expect(baseFamilyOf('psalms')).toBe('river');
    expect(familyOf({ book: 'psalms', chapter: 1 })).toBe('garden');
    expect(baseFamilyOf('mark')).toBe('sea');
    expect(familyOf({ book: 'mark', chapter: 11 })).toBe('city');
    expect(baseFamilyOf('nowhere')).toBeNull();
    // Read draws every chapter of the canon from its book's tapestry.
    for (const b of CANON) for (const c of [1, bundledChapterCount(b.id)]) expect(tapestryCovers({ book: b.id, chapter: c }), b.id).toBe(true);
    // The named exceptions keep their own picture, as a landmark of that very scene.
    expect(landmarkOf('psalms', 23)?.scene).toBe('relief');
    expect(landmarkOf('psalms', 119)?.scene).toBe('lamp');
    expect(landmarkOf('genesis', 1)?.scene).toBe('first-waters');
    expect(landmarkOf('revelation', 22)?.scene).toBe('river-of-life');
    expect(landmarkOf('revelation', 21)?.scene).toBe('city');
    expect(landmarkOf('mark', 11)?.scene).toBe('city');
    expect(landmarkOf('exodus', 14)?.scene).toBe('sea');
    expect(landmarkOf('psalms', 2)).toBeNull();
    expect(landmarkOf('mark', 4)).toBeNull();
    let exceptions = 0;
    for (const b of covered) {
      for (let c = 1; c <= bundledChapterCount(b.id); c++) {
        const ref = { book: b.id, chapter: c };
        const own = sceneFor(ref) === baseFamilyOf(b.id);
        const lm = landmarkOf(b.id, c);
        expect(lm === null, `${b.id} ${c}`).toBe(own);
        if (lm) {
          exceptions++;
          expect(lm.scene).toBe(sceneFor(ref));
          expect(lm.band).toBe(bandOf(b.id, c));
          // Read warms in the landmark itself as the chapter opens.
          expect(tapestryFocal(b.id, c)).toBe(`landmark/${c}`);
        } else expect(tapestryFocal(b.id, c)).toBe('sky/sun');
      }
    }
    // Every PLATES override, and Genesis 1's first waters (Psalm 23 and Revelation 22 are overrides too).
    expect(exceptions).toBe(Object.keys(PLATES).length + 1);
    expect(tapestryFocal('ecclesiastes', 3)).toBe(tapestryArt('ecclesiastes')!.focal ?? 'sky/sun');
  });

  it('leaves every binding as it was', () => {
    expect(digest(CANON.map((b) => [b.id, bindingFor(b.id)]))).toBe(
      '4a1bc81e554a1c5d5f43e247b667f76104765999c846282d812fe2d1e819cc95',
    );
  });
});

describe('chapters and panels', () => {
  it('gives every one of the 1,189 chapters a window inside its own panel', { timeout: 60_000 }, () => {
    let routes = 0;
    for (const b of CANON) {
      const total = bundledChapterCount(b.id);
      expect(total, b.id).toBeGreaterThan(0);
      for (let c = 1; c <= total; c++) {
        const view = tapestryView(b.id, c);
        expect(view, `${b.id} ${c}`).not.toBeNull();
        const [x, y, w, h] = view!;
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(Y0);
        expect(x + w).toBeLessThanOrEqual(W);
        expect(y + h).toBeLessThanOrEqual(Y1);
        expect(h / w).toBeCloseTo(HEADER_RATIO, 3);
        routes++;
        if (textileFamily(b.id) === null) continue;
        const art = familyArt(b.id, c)!;
        expect(art.chapters).toBe(panelSize(total, panelOf(c)));
        expect(art.first).toBe(panelOf(c) * PANEL_CHAPTERS + 1);
        expect(bandOf(b.id, c)).toBe(c - panelOf(c) * PANEL_CHAPTERS);
        const lm = landmarkOf(b.id, c);
        if (lm) {
          // A landmark chapter frames its cartouche whole.
          const [fx, fy, fw, fh] = lm.frame;
          expect(x).toBeLessThanOrEqual(fx);
          expect(y).toBeLessThanOrEqual(fy);
          expect(x + w).toBeGreaterThanOrEqual(fx + fw);
          expect(y + h).toBeGreaterThanOrEqual(fy + fh);
        } else if (bandOf(b.id, c) === art.chapters) expect([x, w]).toEqual([0, W]); // the panel's last pulls back to the whole
      }
    }
    expect(routes).toBe(1189);
  });

  it('places each landmark on the loom, clear of the sun and of every other landmark, reserved before it is woven', { timeout: 60_000 }, () => {
    const boxOf = (f: readonly number[]) => ({ x0: f[0], y0: f[1], x1: f[0] + f[2], y1: f[1] + f[3] });
    const meet = (a: ReturnType<typeof boxOf>, b: ReturnType<typeof boxOf>) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
    let panels = 0;
    for (const b of covered) {
      const total = bundledChapterCount(b.id);
      for (let p = 0; p * PANEL_CHAPTERS < total; p++) {
        const art = familyArt(b.id, p * PANEL_CHAPTERS + 1)!;
        if (!art.landmarks.length) continue;
        panels++;
        const ink = tapestryInk(b.id, art.first)!;
        const sun = boundsOf(ink.protected.find((a) => a.id === 'sun')!.d);
        art.landmarks.forEach((lm, i) => {
          const box = boxOf(lm.frame);
          expect(box.x0, `${b.id} ${lm.chapter}`).toBeGreaterThanOrEqual(0);
          expect(box.x1).toBeLessThanOrEqual(W);
          expect(box.y0).toBeGreaterThanOrEqual(Y0);
          expect(box.y1).toBeLessThanOrEqual(Y1);
          expect(meet(box, sun), `${b.id} ${lm.chapter} covers the sun`).toBe(false);
          for (const other of art.landmarks.slice(0, i)) expect(meet(box, boxOf(other.frame)), `${b.id} ${lm.chapter}`).toBe(false);
          expect(ink.protected.map((a) => a.id)).toContain(`landmark/${lm.chapter}`);
          expect(ink.supports.find((s) => s.id === `landmark/${lm.chapter}/frame`)?.kind).toBe('arc');
        });
        // On bare warp the landmark is reserved already, and nothing of it is painted.
        const empty = tapestryCloth(bare(b.id), art.first)!;
        expect(empty.protected.filter((a) => a.id.startsWith('landmark/'))).toEqual(ink.protected.filter((a) => a.id.startsWith('landmark/')));
        expect(group(empty, 'woven')).toBeUndefined();
      }
    }
    // Psalms 1–20, 21–40, 41–60, 101–120, 121–140; Genesis 1–20; Exodus 1–20; Mark 1–16; John 1–20 and 21; Revelation 21–22.
    expect(panels).toBe(11);
  });

  it('hangs a long book in panels of twenty: Psalms 141–150 is its own ten-band panel', { timeout: 60_000 }, () => {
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

  it('weaves the journal for every book, a long one panel by panel; a history that disagrees keeps its cloth', () => {
    expect(hasCloth({ book: 'obadiah', chapterTotal: 1 })).toBe(true);
    expect(hasCloth({ book: 'amos', chapterTotal: 9 })).toBe(true);
    expect(hasCloth({ book: 'hebrews', chapterTotal: 13 })).toBe(true);
    expect(hasCloth({ book: 'james', chapterTotal: 5 })).toBe(true);
    expect(hasCloth({ book: 'psalms', chapterTotal: 150 })).toBe(true);
    expect(hasCloth({ book: 'judges', chapterTotal: 21 })).toBe(true);
    expect(hasCloth({ book: 'genesis', chapterTotal: 50 })).toBe(true);
    // A history that disagrees with the bundled book is not woven against the wrong panel.
    expect(hasCloth({ book: 'amos', chapterTotal: 8 })).toBe(false);
    expect(hasCloth({ book: 'psalms', chapterTotal: 151 })).toBe(false);
    expect(tapestryCloth({ ...whole('genesis'), chapterTotal: 49 }, 21)).toBeNull();
  });

  it('joins panels at twenty: sealing Genesis 20 finishes the first panel, Genesis 21 begins the next', { timeout: 60_000 }, () => {
    const through20 = weave('genesis', Array.from({ length: 20 }, (_, i) => [i + 1, 'all'] as [number, 'all']));
    const first = tapestryCloth(through20, 20)!;
    expect(first.bands.map((b) => b.chapter)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(first.bands.every((b) => b.complete)).toBe(true);
    expect(first.protected.filter((p) => p.id.startsWith('count/'))).toHaveLength(20);
    // Twenty diamonds stay legible: each fits its own pitch along the hem.
    expect((2 * 17) / (W / 20)).toBeLessThan(1);
    const through21 = weave('genesis', [...through20.chapters.map((c) => [c.chapter, 'all'] as [number, 'all']), [21, 'all']]);
    const next = tapestryCloth(through21, 21)!;
    // The next panel: one band, chapter 21 at its foot, nothing of panel one painted on it.
    expect(next.bands.map((b) => [b.chapter, b.band])).toEqual([[21, 1]]);
    const foot = boundsOf(next.bands[0].d);
    expect(foot.y1).toBeGreaterThanOrEqual(Y1);
    expect(foot.y0).toBeGreaterThan(Y0 + (Y1 - Y0) * 0.9);
    expect(next.protected.filter((p) => p.id.startsWith('count/'))).toHaveLength(20);
    // Panel one, through chapter 21's seal, is unchanged by it.
    expect(digest(tapestryCloth(through21, 20))).toBe(digest(first));
    // Each panel has its own seed: panel two is not panel one's landscape again.
    expect(JSON.stringify(group(next, 'weft'))).not.toBe(JSON.stringify(group(first, 'weft')));
  });

  it('weaves a cartouche only once its own chapter is: Psalm 21 alone shows no part of Psalm 23 (panel-next)', { timeout: 60_000 }, () => {
    const through = (n: number) => weave('psalms', Array.from({ length: n }, (_, i) => [i + 1, 'all'] as [number, 'all']));
    const lm = familyArt('psalms', 21)!.landmarks.find((l) => l.chapter === 23)!;
    // Its frame reaches down into band 1, where Psalm 21 is woven.
    expect(lm.frame[1] + lm.frame[3]).toBeGreaterThan(boundsOf(tapestryCloth(through(21), 21)!.bands[0].d).y0);
    const drawn = (s: Scene) => groupsOf(s.root).some((g) => /(^|\/)landmark\/23$/.test(g.id) && drawsOf(g).length > 0);
    const one = tapestryCloth(through(21), 21)!;
    expect(drawn(one)).toBe(false);
    // Still reserved, so nothing is built where it will be woven.
    expect(one.protected.map((a) => a.id)).toContain('landmark/23');
    expect(one.supports.map((a) => a.id)).toContain('landmark/23/frame');
    expect(drawn(tapestryCloth(through(23), 23)!)).toBe(true);
  });

  it('hangs the last ten Psalms on a shorter panel that the last seal completes', { timeout: 60_000 }, () => {
    const full = tapestryCloth(whole('psalms'), 150)!;
    expect(full.bands.map((b) => b.chapter)).toEqual(Array.from({ length: 10 }, (_, i) => 141 + i));
    expect(full.bands.map((b) => b.band)).toEqual(Array.from({ length: 10 }, (_, i) => i + 1));
    expect(full.bands.every((b) => b.complete)).toBe(true);
    expect(full.protected.filter((p) => p.id.startsWith('count/'))).toHaveLength(10);
    // The top band reaches the head of the woven area: a complete frame.
    expect(boundsOf(full.bands[9].d).y0).toBeLessThanOrEqual(Y0);
    expect(drawsOf(group(full, 'seams')!)).toHaveLength(0);
    // Panel 1–20 of the same history is a separate twenty-band hanging.
    expect(tapestryCloth(whole('psalms'), 1)!.bands).toHaveLength(20);
    expect(tapestryCloth(whole('psalms'), 30)!.bands.map((b) => b.chapter)[0]).toBe(21);
  });

  it('leaves an unvisited panel as bare warp and an untouched chapter as warp', { timeout: 30_000 }, () => {
    const early = weave('psalms', [[1, 'all'], [2, 'all'], [3, bundledVerseIds('psalms', 3).slice(0, 2)]]);
    const late = tapestryCloth(early, 141)!;
    expect(late.bands).toEqual([]);
    expect(group(late, 'woven')).toBeUndefined();
    const own = tapestryCloth(early, 3)!;
    expect(own.bands.map((b) => [b.chapter, b.complete])).toEqual([[1, true], [2, true], [3, false]]);
  });

  it('counts each panel on its own, for the journal', { timeout: 60_000 }, () => {
    const s = weave('psalms', [[1, 'all'], [141, 'all'], [142, 'all'], [143, bundledVerseIds('psalms', 143).slice(0, 1)]]);
    expect(panelProgress(s, 143)).toEqual({ panel: 7, panels: 8, first: 141, last: 150, woven: 2, total: 10 });
    expect(panelProgress(s, 5)).toEqual({ panel: 0, panels: 8, first: 1, last: 20, woven: 1, total: 20 });
    expect(panelProgress(weave('judges', [[21, 'all']]), 21)).toEqual({ panel: 1, panels: 2, first: 21, last: 21, woven: 1, total: 1 });
  });
});

describe('a one-chapter letter', () => {
  it('Philemon, Jude, 2 John and 3 John each hang as one band that the seal weaves whole', { timeout: 60_000 }, () => {
    for (const book of ['philemon', 'jude', '2john', '3john']) {
      expect(bundledChapterCount(book), book).toBe(1);
      const full = tapestryCloth(whole(book), 1)!;
      expect(full.bands.map((b) => [b.chapter, b.band, b.complete]), book).toEqual([[1, 1, true]]);
      expect(full.protected.filter((p) => p.id.startsWith('count/')).map((p) => p.id), book).toEqual(['count/1']);
      expect(tapestryView(book, 1), book).toEqual([0, Y1 - W * HEADER_RATIO, W, W * HEADER_RATIO]);
      expect(drawsOf(full.root).length, book).toBeGreaterThan(100);
    }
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

  it('exposes only what each family draws: water by the river and the sea, none in the dry desert', { timeout: 60_000 }, () => {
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
    // S05: the garden's olives and the vineyard's leaves are kept; the vine's stems
    // can carry a perch; the city's walls are a built surface; the stars keep a sky.
    expect(of('garden').supports.map((p) => p.id)).toEqual(expect.arrayContaining(['water/river', 'bank/left', 'bank/right']));
    expect(of('garden').protected.map((p) => p.id)).toContain('olives');
    expect(of('vines').protected.map((p) => p.id)).toEqual(expect.arrayContaining(['town', 'vines']));
    expect(of('vines').supports.find((p) => p.id === 'vine/stems')?.kind).toBe('branch');
    expect(of('vines').occluders?.map((p) => p.id)).toEqual(['vine/leaves']);
    expect(kinds(of('vines'))).toContain('field');
    expect(of('city').supports.find((p) => p.id === 'city/walls')?.kind).toBe('ledge');
    expect(of('city').protected.map((p) => p.id)).toContain('town');
    expect(kinds(of('stars')).has('water')).toBe(false);
    expect(of('stars').supports.map((p) => p.id)).toContain('sky/open');
  });

  it('weaves the stars’ constellations into the cloth, and no other family’s', { timeout: 30_000 }, () => {
    const stars = tapestryCloth(whole('jude'))!;
    expect(groupsOf(stars.root).some((g) => g.id === 'sky/constellation')).toBe(true);
    expect(groupsOf(stars.root).some((g) => g.id === 'sky/firmament')).toBe(true);
    expect(groupsOf(tapestryCloth(whole('amos'))!.root).some((g) => g.id === 'sky/constellation')).toBe(false);
  });

  it('keeps the sun round and in the sky, and every support inside the loom', { timeout: 60_000 }, () => {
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

  it('the ink pass is light-independent: every paint is a print role', { timeout: 60_000 }, () => {
    for (const book of Object.values(SAMPLES)) {
      for (const d of drawsOf(tapestryInk(book)!.root)) {
        expect(typeof d.paint, book).toBe('string');
        expect(String(d.paint).startsWith('#'), `${book} ${d.id}`).toBe(false);
        expect(() => parsePaint(`@${String(d.paint)}`)).not.toThrow();
      }
    }
  });

  it('maps the engraving’s arcs exactly: a circle stays an axis-aligned ellipse through the same ends', { timeout: 60_000 }, () => {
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
  it('every window frames a ridge, water, bank, field or slope of the shared drawing, under a strip of sky', { timeout: 60_000 }, () => {
    for (const book of [...Object.values(SAMPLES), 'hebrews', 'psalms', 'genesis']) {
      const ink = tapestryInk(book)!;
      const total = Math.min(bundledChapterCount(book), PANEL_CHAPTERS);
      const marks = ink.supports.filter((s) => s.kind !== 'sky' && !s.id.startsWith('landmark/'));
      const crest = pointsOf(ink.supports.find((s) => s.id === 'sky/open')!.d).filter(([, y]) => y > Y0);
      for (let c = 1; c <= total; c++) {
        if (landmarkOf(book, c)) continue; // framed on its cartouche (above)
        const [x, y, w, h] = tapestryView(book, c)!;
        const framed = marks.filter((m) => {
          const b = boundsOf(m.d);
          return b.x1 > x && b.x0 < x + w && b.y1 > y && b.y0 < y + h;
        });
        expect(framed.length, `${book} ${c}`).toBeGreaterThan(0);
        // Never only sky: the window reaches below the far ridges.
        expect(y + h, `${book} ${c}`).toBeGreaterThan(300);
        // Never no sky: the far ridge's crest runs below the window's top, on average across it.
        const under = crest.filter(([px]) => px >= x && px <= x + w).map(([, py]) => py);
        const mean = under.reduce((n, v) => n + v, 0) / under.length;
        expect(mean - y, `${book} ${c}`).toBeGreaterThanOrEqual(20);
      }
    }
  });
});

describe('cost', () => {
  it('keeps every panel of every book within the art budget, landmarks and all', { timeout: 120_000 }, () => {
    for (const b of covered) {
      const total = bundledChapterCount(b.id);
      for (let p = 0; p * PANEL_CHAPTERS < total; p++) {
        const art = familyArt(b.id, p * PANEL_CHAPTERS + 1)!;
        const ink = tapestryInk(b.id, art.first)!;
        const n = drawsOf(ink.root).length;
        // A panel never draws blank.
        expect(n, `${b.id} ${p}`).toBeGreaterThan(20);
        expect(textOf(ink), `${b.id} ${p}`).toBeLessThan(531_000);
        // Read's element budget, with a little room for a panel holding two landmarks.
        expect(n, `${b.id} ${p}`).toBeLessThanOrEqual(MAX_ART_PATHS + (art.landmarks.length > 1 ? 40 : 0));
      }
    }
    for (const [book, chapter] of [['psalms', 140], ['revelation', 22], ['genesis', 20]] as const) {
      const full = tapestryCloth(whole(book), chapter)!;
      expect(drawsOf(full.root).length, book).toBeLessThan(700);
      expect(textOf(full), book).toBeLessThan(1_800_000);
    }
  });

  it('thins a cartouche’s straight runs without moving their ends', () => {
    expect(thin('M0 0L1 0.01L2 0L3 5Z')).toBe('M0 0L2 0L3 5Z');
    expect(thin('M0 0L1 1Q2 2 3 3L4 4L5 5')).toBe('M0 0L1 1Q2 2 3 3L5 5');
    expect(thin('M0.13 0.4A2 2 0 1 0 4 4Z')).toBe('M0.25 0.5A2 2 0 1 0 4 4Z');
  });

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

// Fidelity (exec.md "Mockup fidelity"): Read's header for a family book is
// held to plates/family-*.png, each the chapter's engraving whole at
// 780 × 268 under Night light. Plate positions below were measured on the
// plates and converted to the header's 760-unit width; each must register
// within 2% of that width.
describe('Read headers against the family plates', () => {
  const TOL = 0.02 * W;
  const HEADERS = SCENES;
  /** Centre of the circle a moon's first arc lies on (SVG endpoint parameterisation). */
  function arcCentre(d: string): [number, number, number] {
    const m = /M(-?[\d.]+) (-?[\d.]+)A([\d.]+) ([\d.]+) [\d.]+ (\d) (\d) (-?[\d.]+) (-?[\d.]+)/.exec(d)!;
    const [x1, y1, r, , fa, fs, x2, y2] = m.slice(1).map(Number);
    const mx = (x1 - x2) / 2;
    const my = (y1 - y2) / 2;
    const k = Math.sqrt(Math.max(0, (r * r - mx * mx - my * my) / (mx * mx + my * my))) * (fa === fs ? -1 : 1);
    return [k * my + (x1 + x2) / 2, -k * mx + (y1 + y2) / 2, r];
  }
  const drawsIn = (s: Scene, id: string) => drawsOf(group(s, id) ?? { kind: 'group', id, items: [] });
  const centreX = (b: { x0: number; x1: number }) => (b.x0 + b.x1) / 2;

  it('draws every chapter of a family book from its own scene, whole and full-bleed', { timeout: 60_000 }, () => {
    // The header's window is the whole engraving at the header box's own aspect: nothing is cropped.
    expect(HEADER_VIEW).toEqual([0, 0, W, HEADER_H]);
    expect(W / HEADER_H).toBeCloseTo(LANDSCAPE_ASPECT, 3);
    for (const b of CANON) {
      const family = textileFamily(b.id);
      for (const c of [1, 2, 20, 21, bundledChapterCount(b.id)]) {
        if (c > bundledChapterCount(b.id)) continue;
        expect(headerSceneOf(b.id, c), `${b.id} ${c}`).toBe(family ? sceneFor({ book: b.id, chapter: c }) : null);
      }
    }
    expect(headerSceneOf('psalms', 119)).toBe('lamp');
    expect(headerSceneOf('genesis', 1)).toBe('first-waters');
    expect(headerSceneOf('psalms', 23)).toBe('relief');
    expect(headerSceneOf('revelation', 22)).toBe('river-of-life');
    expect(headerSceneOf('james', 1)).toBeNull();
    expect(headerSceneOf('nowhere', 1)).toBeNull();
    for (const s of HEADERS) {
      const ink = headerInk(s);
      expect([ink.width, ink.height], s).toEqual([W, HEADER_H]);
      // No cartouche, no inner frame: the landmark is the header.
      expect(groupsOf(ink.root).some((g) => g.id.includes('landmark') || g.clip), s).toBe(false);
      // The far ridge runs edge to edge, and the land reaches the foot of the header.
      const hills = boundsOf(drawsIn(ink, 'hills').map((d) => d.d).join(''));
      expect(hills.x0, s).toBeLessThanOrEqual(0);
      expect(hills.x1, s).toBeGreaterThanOrEqual(W);
      const all = boundsOf(drawsOf(ink.root).map((d) => d.d).join(''));
      expect(all.y1, s).toBeGreaterThanOrEqual(HEADER_H);
      expect(drawsOf(ink.root).length, s).toBeLessThanOrEqual(MAX_ART_PATHS);
      // Same scene, same commands.
      expect(digest(headerInk(s))).toBe(digest(ink));
    }
  });

  it("gives James and Ecclesiastes the plates' 760:292 header, and every family book the engraving's 390:134", () => {
    // plates j01…j05 and e01…e12 are 760 × 292 (loom.js engrave); family-* are 780 × 268.
    for (const [book, chapters] of [['james', 5], ['ecclesiastes', 12]] as const) {
      expect(headerAspect(book), book).toBeCloseTo(760 / 292, 6);
      for (let c = 1; c <= chapters; c++) {
        const [, , w, h] = tapestryView(book, c)!;
        // The box is filled by `slice`: what it cuts off the chapter's window, as a share of its height.
        const shown = Math.min(h, w / headerAspect(book));
        expect(1 - shown / h, `${book} ${c}`).toBeLessThan(0.001);
      }
    }
    for (const b of CANON) {
      if (textileFamily(b.id)) expect(headerAspect(b.id), b.id).toBe(LANDSCAPE_ASPECT);
    }
    expect(headerAspect('nowhere')).toBe(LANDSCAPE_ASPECT);
  });

  it('shows a crescent moon and a field of stars under Night, the sun by day, never clipped', () => {
    // [moon centre x on the plate, in header units]
    const PLATE_MOON: Partial<Record<SceneId, number>> = { river: 472, desert: 481, 'first-waters': 481, lamp: 231, sea: 234, stars: 481, relief: 515 };
    for (const s of HEADERS) {
      const night = engravingTreatment(s, 'night');
      expect(night.hidden, s).toContain('sun');
      expect(night.hidden, s).not.toContain('moon');
      expect(night.hidden, s).not.toContain('constellation');
      expect(engravingTreatment(s, 'day').hidden, s).toContain('moon');
      const ink = headerInk(s);
      const moon = drawsIn(ink, 'sky/moon');
      expect(moon.length, s).toBeGreaterThan(0);
      expect(moon.every((d) => d.paint === 'accent'), s).toBe(true);
      const [cx, cy, r] = arcCentre(moon[0].d);
      // Whole inside the header: never cut by its top or sides.
      expect(cx - r, s).toBeGreaterThanOrEqual(0);
      expect(cx + r, s).toBeLessThanOrEqual(W);
      expect(cy - r, s).toBeGreaterThanOrEqual(0);
      if (PLATE_MOON[s] !== undefined) expect(Math.abs(cx - PLATE_MOON[s]!), s).toBeLessThanOrEqual(TOL);
      // The stars: dozens of points scattered across the sky.
      const stars = drawsIn(ink, 'sky/constellation');
      expect(stars.reduce((n, d) => n + (d.d.match(/M/g) ?? []).length, 0), s).toBeGreaterThanOrEqual(40);
      // The day's sun sits in the same column, whole too.
      const sun = boundsOf(drawsIn(ink, 'sky/sun').filter((d) => d.style === 'fill').map((d) => d.d).join(''));
      expect(Math.abs(centreX(sun) - cx), s).toBeLessThanOrEqual(TOL);
    }
  });

  it('keeps each plate’s named elements, registered within 2%', () => {
    // family-river: the bend of water and the right-hand group of cypresses.
    const river = headerInk('river');
    expect(drawsIn(river, 'valley/water').length).toBeGreaterThan(0);
    const cypresses = drawsIn(river, 'valley').filter((d) => d.style === 'fill' && d.paint === 'ink').map((d) => boundsOf(d.d));
    expect(cypresses.filter((b) => centreX(b) > 0.66 * W && b.x1 < W).length).toBeGreaterThanOrEqual(3);
    expect(cypresses.filter((b) => centreX(b) < 0.25 * W).length).toBeGreaterThanOrEqual(3);
    // family-desert: the small right-hand palm, its crown about x 602 on the plate.
    const fronds = drawsIn(headerInk('desert'), 'valley').filter((d) => d.style === 'fill' && d.paint === 'ground' && boundsOf(d.d).x0 > 0.7 * W);
    expect(fronds.length).toBeGreaterThan(0);
    expect(Math.abs(centreX(boundsOf(fronds.map((d) => d.d).join(''))) - 602)).toBeLessThanOrEqual(TOL);
    // family-lamp: the lamp on the right-hand hill, about x 468–648 on the plate, its flame lit.
    const lamp = drawsIn(headerInk('lamp'), 'foreground');
    const vessel = boundsOf(lamp.filter((d) => d.paint === 'ground').map((d) => d.d).join(''));
    expect(Math.abs(centreX(vessel) - 557)).toBeLessThanOrEqual(TOL);
    expect(lamp.some((d) => d.style === 'fill' && d.paint === 'accent')).toBe(true);
    // family-first-waters: the streaming firmament and the moon's path on the water.
    const waters = headerInk('first-waters');
    expect(drawsIn(waters, 'sky/firmament').length).toBeGreaterThan(0);
    expect(drawsIn(waters, 'waters/water').length).toBeGreaterThan(0);
  });

  it('lays the light’s glow in the sky as the plates do: none by day, the night’s at mid-height', () => {
    expect(HEADER_GLOW.day).toBeNull();
    const night = HEADER_GLOW.night!;
    const peak = night.reduce((a, b) => (b.alpha > a.alpha ? b : a));
    expect([peak.color, peak.at, peak.alpha]).toEqual(['#303971', 0.48, 1]);
    for (const l of ['dawn', 'dusk', 'night'] as const) {
      const g = HEADER_GLOW[l]!;
      expect(g[0].alpha, l).toBe(0);
      expect(g[g.length - 1].alpha, l).toBe(0);
    }
  });

  it('weaves fibre into even one thin band of water (plate panel-next)', { timeout: 60_000 }, () => {
    const ids = bundledVerseIds('psalms', 21);
    const cloth = tapestryCloth({ book: 'psalms', chapterTotal: 150, chapters: [{ chapter: 21, verseIds: ids, covered: ids, light: ids.map(() => 'night' as const) }] }, 21)!;
    const art = familyArt('psalms', 21)!;
    // Below the first band's upper edge, with room for its ripple.
    const top = Y1 - (Y1 - Y0) / art.chapters - 20;
    // Picks in the water's pale and deep threads, inside the first band.
    const picks = drawsOf(cloth.root)
      .filter((d) => d.style === 'stroke' && (d.paint === '#afe1c8' || d.paint === '#111e55'))
      .flatMap((d) => d.d.split('M').slice(1))
      .filter((m) => Number(m.split(/[ L]/)[1]) > top);
    expect(picks.length).toBeGreaterThanOrEqual(30);
  });
});

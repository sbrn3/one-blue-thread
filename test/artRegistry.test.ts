import { afterEach, describe, expect, it, vi } from 'vitest';
import { CANON } from '../src/text/canon';
import { dyeFor } from '../src/ui/dye';
import { tokens } from '../src/ui/tokens';
import {
  ARTWORK_SAMPLES,
  COVER_PALETTE,
  SCENES,
  bindingFor,
  engravingTreatment,
  familyOf,
  lightFor,
  sceneFor,
  validateRegistry,
  PLATES,
} from '../src/ui/art/registry';
import {
  clearArtCache,
  coverPaths,
  emblemPaths,
  frontispiecePaths,
  landscapePaths,
  markPaths,
  recallPaths,
  seed,
  type Art,
  type ArtItem,
  type ArtLayer,
  type ArtPath,
  MAX_ART_PATHS,
} from '../src/ui/art/geometry';

// The illustrated edition's art (docs/plans/interface-audit, S03). Like the
// loom, none of it can be checked by rendering (the suite is logic-only, per
// AGENTS.md), so the invariants live in the data: every book of the canon has
// a scene and a binding, art is keyed by reference and never by date, light
// only recolours, layers are uniquely keyed, and the path count is bounded.

// eslint-disable-next-line @typescript-eslint/no-require-imports
const WEB = require('../assets/bible/web.json') as { books: Record<string, unknown[]> };

const isLayer = (it: ArtItem): it is ArtLayer => 'items' in it;

function layersOf(art: Art): ArtLayer[] {
  const out: ArtLayer[] = [];
  const walk = (l: ArtLayer) => {
    out.push(l);
    for (const it of l.items) if (isLayer(it)) walk(it);
  };
  walk(art.root);
  return out;
}

function pathsOf(art: Art): ArtPath[] {
  return layersOf(art).flatMap((l) => l.items.filter((it): it is ArtPath => !isLayer(it)));
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  clearArtCache();
});

describe('scene table', () => {
  it('covers the whole canon and names only canonical books', () => {
    expect(validateRegistry()).toEqual([]);
    for (const b of CANON) {
      expect(SCENES).toContain(sceneFor({ book: b.id, chapter: 1 }));
      const binding = bindingFor(b.id);
      expect(binding.dye).toMatch(/^#[0-9a-f]{6}$/i);
      expect(emblemPaths(b.id).pathCount).toBeGreaterThan(0);
    }
  });

  it('draws all twelve art samples, each as a different scene', () => {
    const scenes = ARTWORK_SAMPLES.map(sceneFor);
    expect(scenes).toEqual([
      'relief', // Psalm 23, the letterpress river
      'sea', // Mark 4
      'fields', // Ruth 2
      'garden', // Psalm 1
      'first-waters', // Genesis 1
      'peaks', // Psalm 121
      'desert', // Exodus 16
      'city', // Philippians 1
      'vines', // John 15
      'lamp', // Psalm 119
      'stars', // Psalm 19
      'river-of-life', // Revelation 22
    ]);
    expect(new Set(scenes).size).toBe(12);
    for (const s of scenes) expect(landscapePaths(s).pathCount).toBeGreaterThan(10);
  });

  it('lets a chapter override its book, and only real chapters are overridden', () => {
    expect(familyOf({ book: 'psalms', chapter: 46 })).toBe('peaks');
    expect(familyOf({ book: 'psalms', chapter: 2 })).toBe('river');
    expect(familyOf({ book: 'exodus', chapter: 14 })).toBe('sea');
    expect(familyOf({ book: 'exodus', chapter: 1 })).toBe('desert');
    expect(familyOf({ book: 'john', chapter: 6 })).toBe('sea');
    expect(familyOf({ book: 'john', chapter: 1 })).toBe('vines');
    expect(familyOf({ book: 'mark', chapter: 11 })).toBe('city');
    expect(familyOf({ book: 'nowhere', chapter: 1 })).toBe('peaks');
    for (const key of Object.keys(PLATES)) {
      const [book, chapter] = key.split('.');
      expect(WEB.books[book], key).toBeDefined();
      expect(Number(chapter), key).toBeLessThanOrEqual(WEB.books[book].length);
    }
  });

  it('binds the six featured books explicitly and every other book by its canonical place', () => {
    expect(bindingFor('psalms')).toEqual({ dye: '#263982', emblem: 'harp' });
    expect(bindingFor('mark')).toEqual({ dye: '#9e402a', emblem: 'boat' });
    expect(bindingFor('ruth')).toEqual({ dye: '#315747', emblem: 'wheat' });
    expect(bindingFor('philippians')).toEqual({ dye: '#724630', emblem: 'arch' });
    expect(bindingFor('john')).toEqual({ dye: '#603147', emblem: 'vine' });
    expect(bindingFor('genesis')).toEqual({ dye: '#405879', emblem: 'star' });
    expect(bindingFor('exodus')).toEqual({ dye: '#263982', emblem: 'palm' }); // index 1, desert
    expect(bindingFor('joshua')).toEqual({ dye: '#5e344b', emblem: 'summit' }); // index 5, peaks
    expect(bindingFor('jeremiah').emblem).toBe('olive'); // river
    expect(bindingFor('leviticus').emblem).toBe('summit'); // desert, but Exodus already has the palm
    expect(bindingFor('isaiah').emblem).toBe('vine'); // river, but the Song of Songs already has the olive
  });

  it('never gives neighbouring books the same emblem or dye, and every dye comes from the palette', () => {
    CANON.forEach((b, i) => {
      const here = bindingFor(b.id);
      expect(COVER_PALETTE, b.id).toContain(here.dye);
      const next = CANON[i + 1];
      if (!next) return;
      const there = bindingFor(next.id);
      expect(there.emblem, `${b.id} / ${next.id}`).not.toBe(here.emblem);
      expect(there.dye, `${b.id} / ${next.id}`).not.toBe(here.dye);
    });
    // The harp stays Psalms' own.
    expect(CANON.filter((b) => bindingFor(b.id).emblem === 'harp').map((b) => b.id)).toEqual(['psalms']);
  });

  it('leaves the historical thread dyes alone', () => {
    CANON.forEach((b, i) => expect(dyeFor(b.id)).toBe(tokens.dye[i % tokens.dye.length]));
  });
});

describe('light', () => {
  it('Auto follows the four boundaries of the hour at opening', () => {
    const at = (h: number) => lightFor('auto', h);
    expect([4, 5, 7, 8, 16, 17, 19, 20, 23, 0].map(at)).toEqual([
      'night', 'dawn', 'dawn', 'day', 'day', 'dusk', 'dusk', 'night', 'night', 'night',
    ]);
  });

  it('a chosen light wins over the hour', () => {
    expect(lightFor('dusk', 9)).toBe('dusk');
    expect(lightFor('night', 12)).toBe('night');
  });

  it('only changes what is shown, never the geometry', () => {
    const art = landscapePaths('garden');
    expect(engravingTreatment('garden', 'night').hidden).toEqual(expect.arrayContaining(['sun', 'swallows']));
    expect(engravingTreatment('garden', 'day').hidden).toEqual(expect.arrayContaining(['moon', 'constellation']));
    expect(engravingTreatment('stars', 'day').hidden).not.toContain('constellation');
    expect(engravingTreatment('garden', 'cloth').hidden).toContain('swallows');
    expect(landscapePaths('garden')).toBe(art);
  });
});

describe('geometry', () => {
  it('is keyed by reference: the same paths on any date, with no unseeded randomness', { timeout: 30_000 }, () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Math.random');
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T06:00:00'));
    const first = SCENES.map((s) => JSON.stringify(landscapePaths(s)));
    clearArtCache();
    vi.setSystemTime(new Date('2027-07-19T22:30:00'));
    const second = SCENES.map((s) => JSON.stringify(landscapePaths(s)));
    expect(second).toEqual(first);
    expect(random).not.toHaveBeenCalled();
  });

  it('ports the mockup PRNG exactly', () => {
    const r = seed(108);
    expect([r(), r(), r()].map((x) => x.toFixed(6))).toEqual(['0.277924', '0.074574', '0.768027']);
  });

  it('keys every layer uniquely and keeps the sky layers the light needs', () => {
    for (const s of SCENES) {
      const keys = layersOf(landscapePaths(s)).map((l) => l.key);
      expect(new Set(keys).size, s).toBe(keys.length);
      expect(keys, s).toEqual(expect.arrayContaining(['sky', 'sky/sun', 'sky/moon', 'sky/constellation']));
    }
    for (const art of [coverPaths('psalms'), markPaths('psalms'), recallPaths()]) {
      const keys = layersOf(art).map((l) => l.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it('bounds the path count and never emits a non-finite coordinate', { timeout: 30_000 }, () => {
    const arts: [string, Art][] = [
      ...SCENES.flatMap((s): [string, Art][] => [
        [s, landscapePaths(s)],
        [`${s}:plain`, landscapePaths(s, 'plain')],
      ]),
      ...['psalms', 'mark', 'ruth', 'philippians', 'john', 'genesis', 'exodus', 'joshua', 'isaiah'].flatMap(
        (b): [string, Art][] => [
          [`cover ${b}`, coverPaths(b)],
          [`mark ${b}`, markPaths(b)],
        ],
      ),
      ['recall', recallPaths()],
      ['frontispiece', frontispiecePaths()],
    ];
    for (const [name, art] of arts) {
      const paths = pathsOf(art);
      expect(paths.length, name).toBe(art.pathCount);
      expect(art.pathCount, name).toBeLessThanOrEqual(MAX_ART_PATHS);
      for (const p of paths) {
        expect(p.d, name).not.toMatch(/NaN|Infinity|undefined/);
        expect(p.d, name).toMatch(/^M/);
        expect(Number.isFinite(p.width) && p.width >= 0, name).toBe(true);
      }
    }
    for (const s of SCENES) {
      expect(landscapePaths(s, 'plain').pathCount, s).toBeLessThanOrEqual(landscapePaths(s).pathCount);
    }
  });

  it('caches by scene and detail, so a repeat costs nothing', () => {
    expect(landscapePaths('sea')).toBe(landscapePaths('sea'));
    expect(landscapePaths('sea', 'plain')).not.toBe(landscapePaths('sea'));
    expect(coverPaths('mark')).toBe(coverPaths('mark'));
  });

  it('reuses one emblem for the cover, the bookmark and the cloth seal', () => {
    const emblem = emblemPaths('ruth');
    expect(emblem).toBe(emblemPaths('ruth'));
    expect(coverPaths('ruth')).not.toBe(coverPaths('mark'));
    // Books that share a theme share their geometry; only the dye differs.
    expect(bindingFor('exodus').emblem).toBe(bindingFor('job').emblem);
    expect(coverPaths('exodus')).toBe(coverPaths('job'));
  });

  it('draws the recall mark the same for every question', () => {
    expect(JSON.stringify(recallPaths())).toBe(JSON.stringify(recallPaths()));
    expect(layersOf(recallPaths()).map((l) => l.key)).toEqual(['root', 'threads', 'rosette']);
  });

  it('draws the title page frontispiece the same every time, in ink alone', () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Math.random');
    });
    const first = JSON.stringify(frontispiecePaths());
    clearArtCache();
    expect(JSON.stringify(frontispiecePaths())).toBe(first);
    expect(random).not.toHaveBeenCalled();
    const art = frontispiecePaths();
    expect(art.viewBox).toBe('-118 -112 236 224');
    expect(layersOf(art).map((l) => l.key)).toEqual(['root', 'thread', 'edge', 'sprays', 'mark']);
    // One gold on one ground: every path is drawn in ink, nothing in a fixed colour.
    for (const p of pathsOf(art)) {
      expect(['ink', 'none']).toContain(p.fill);
      expect(['ink', 'none']).toContain(p.stroke);
    }
    expect(art.pathCount).toBeGreaterThan(0);
    expect(art.pathCount).toBeLessThanOrEqual(MAX_ART_PATHS);
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openingOffset, restoreAnchor, type ReadingPlace, type VerseBox } from '../src/read/readingPlace';
import { loadSealPickState } from '../src/log/tapestry';
import { wovenWithDetails } from '../src/tapestry/clothCache';
import { detailCrop } from '../src/tapestry/details';
import { loadJournal, type Canon } from '../src/tapestry/history';
import { clothHit, coverTargets, detailArtBoxes, inspectTargets } from '../src/tapestry/linen';
import { W, Y0, Y1 } from '../src/tapestry/scene';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import {
  MAX_THUMBNAILS,
  MAX_THUMBNAIL_CHARS,
  THUMBNAIL_JPEG_QUALITY,
  THUMBNAIL_LOSSY,
  clearThumbnailImages,
  heldThumbnailChars,
  peekThumbnailImage,
  pictureToDataUri,
  thumbnailImage,
  thumbnailKey,
  thumbnailSource,
  type RasterSkia,
} from '../src/ui/art/thumbnailImage';
import { tokens } from '../src/ui/tokens';
import { buildFixtureDb, plateFixture } from '../scripts/device/plate-fixtures-data';
import { openTestDb } from './util/testDb';

// tapestry-art S14 fix 4 (.device/s14/memory.md, recheck.md): thumbnail
// garbage cut at its source (JPEG on the page's own colour, a byte-budget
// cache, one Image source per URI), the e-many detail covers clipped to their
// art, and a new day's chapter opening at the top. Pure logic only (AGENTS.md).

const ROOT = join(__dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

function fakeSkia() {
  const calls: string[] = [];
  const S: RasterSkia = {
    ImageFormat: { PNG: 4, JPEG: 3 },
    Skia: {
      Color: (c: string) => {
        calls.push(`color ${c}`);
        return new Float32Array([0, 0, 0, 1]);
      },
      Surface: {
        Make: (w, h) => {
          calls.push(`make ${w}x${h}`);
          return {
            getCanvas: () => ({
              drawColor: () => calls.push('fill'),
              scale: () => calls.push('scale'),
              translate: () => calls.push('translate'),
              drawPicture: () => calls.push('draw'),
            }),
            flush: () => calls.push('flush'),
            makeImageSnapshot: () => ({
              encodeToBase64: (fmt?: number, q?: number) => {
                calls.push(`encode ${fmt} ${q}`);
                return 'QUJD';
              },
              dispose: () => calls.push('image dispose'),
            }),
            dispose: () => calls.push('surface dispose'),
          };
        },
      },
    },
  };
  return { S, calls };
}

describe('fix 1a: a thumbnail on a known page is filled with that colour, then JPEG', () => {
  it('fills the whole box with the exact page colour before any transform or drawing, then encodes (PNG while lossy is off)', () => {
    const { S, calls } = fakeSkia();
    const day = tokens.light.palette.day.paper;
    const uri = pictureToDataUri(S, 'pic', [0, 0, 760, 504], 363, 241, 2, day);
    expect(THUMBNAIL_LOSSY).toBe(false);
    expect(uri).toBe(THUMBNAIL_LOSSY ? 'data:image/jpeg;base64,QUJD' : 'data:image/png;base64,QUJD');
    expect(calls).toEqual([
      'make 726x482',
      `color ${day}`,
      'fill',
      'scale',
      'translate',
      'draw',
      'flush',
      THUMBNAIL_LOSSY ? `encode 3 ${THUMBNAIL_JPEG_QUALITY}` : 'encode 4 100',
      'image dispose',
      'surface dispose',
    ]);
    expect(THUMBNAIL_JPEG_QUALITY).toBeGreaterThanOrEqual(88);
    expect(THUMBNAIL_JPEG_QUALITY).toBeLessThanOrEqual(92);
  });

  it('without a page colour it stays a transparent PNG (nothing filled)', () => {
    const { S, calls } = fakeSkia();
    expect(pictureToDataUri(S, 'pic', [0, 0, 760, 504], 100, 66, 1)).toBe('data:image/png;base64,QUJD');
    expect(calls).not.toContain('fill');
    expect(calls).toContain('encode 4 100');
  });

  it('the page colour is part of the key: a day JPEG is never shown on the night page, nor on a transparent one', () => {
    const crop = [0, 0, 760, 504] as const;
    const day = thumbnailKey('cloth', crop, 363, 241, tokens.light.palette.day.paper);
    const night = thumbnailKey('cloth', crop, 363, 241, tokens.light.palette.night.paper);
    const png = thumbnailKey('cloth', crop, 363, 241, null);
    expect(new Set([day, night, png]).size).toBe(3);
    expect(thumbnailKey('cloth', crop, 363, 241)).toBe(png);
    // Wired: Tapestry keys and builds with the same ground.
    const src = read('src/ui/art/Tapestry.tsx');
    expect(src).toMatch(/thumbnailKey\(snapshotKey\(snapshot, chapter, details\), crop, width, height, ground\)/);
    expect(src).toMatch(/pictureToDataUri\(S, picture, crop, width, height, PixelRatio\.get\(\), ground\)/);
  });

  it('the Library fills with exactly the ground its Page paints; the offer sheet with its own paper', () => {
    const lib = read('src/library/Library.tsx');
    const row = lib.slice(lib.indexOf('const PieceRow = memo('), lib.indexOf('const ZOOM_ICON'));
    expect(row).toMatch(/const ground = usePageGround\('paper'\);/);
    expect(row).toMatch(/ground=\{ground\}/);
    const page = read('src/ui/Page.tsx');
    expect(page).toMatch(/const ground = usePageGround\(tone\);/);
    const dz = read('src/read/DismissalZone.tsx');
    expect(dz).toMatch(/backgroundColor: palette\.paper[\s\S]*<TapestryThumbnail[\s\S]*ground=\{palette\.paper\}/);
  });

  it('an offer crop lies inside the opaque woven field, so its fill never shows (pressed rows included)', () => {
    for (const cx of [0, 120, 380, 700, 760])
      for (const cy of [0, 60, 230, 400, 504])
        for (const width of [32, 120, 216, 900]) {
          const [x, y, w, h] = detailCrop(cx, cy, width);
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x + w).toBeLessThanOrEqual(W + 1e-9);
          expect(y).toBeGreaterThanOrEqual(Y0);
          expect(y + h).toBeLessThanOrEqual(Y1 + 1e-9);
        }
    // The warp is one opaque rect over exactly that field.
    expect(read('src/tapestry/scene.ts')).toMatch(/pen\.rect\(0, Y0, W, Y1 - Y0, pen\.linear\(/);
  });
});

describe('fix 1b: a byte-budget cache that never re-encodes a held key', () => {
  beforeEach(() => clearThumbnailImages());

  it('holds every piece of a long list while it scrolls: 14 pieces × 17 cycles build 14 times', () => {
    let builds = 0;
    const jpeg = 'x'.repeat(260_000); // a whole-cloth JPEG URI at 2× (measured ≈ 0.25 MB)
    const build = () => {
      builds += 1;
      return jpeg.slice(0); // a fresh string each build, as an encode makes
    };
    for (let cycle = 0; cycle < 17; cycle++) {
      for (let i = 0; i < 14; i++) thumbnailImage(`piece${i}`, build);
      for (let i = 13; i >= 0; i--) thumbnailImage(`piece${i}`, build);
    }
    expect(builds).toBe(14);
    // Even as PNGs (≈ 1.2 MB each) they fit.
    clearThumbnailImages();
    builds = 0;
    const png = () => {
      builds += 1;
      return 'p'.repeat(1_200_000);
    };
    for (let cycle = 0; cycle < 5; cycle++) for (let i = 0; i < 14; i++) thumbnailImage(`png${i}`, png);
    expect(builds).toBe(14);
  });

  it('never builds a held key, and a peek never builds', () => {
    let builds = 0;
    thumbnailImage('held', () => {
      builds += 1;
      return 'u';
    });
    expect(peekThumbnailImage('held')).toBe('u');
    expect(
      thumbnailImage('held', () => {
        builds += 1;
        return 'other';
      }),
    ).toBe('u');
    expect(builds).toBe(1);
    expect(peekThumbnailImage('never')).toBeUndefined();
  });

  it('evicts the least recently used once the held text passes MAX_THUMBNAIL_CHARS', () => {
    const quarter = Math.floor(MAX_THUMBNAIL_CHARS / 4) + 1;
    const big = () => 'b'.repeat(quarter);
    for (const k of ['a', 'b', 'c']) thumbnailImage(k, big);
    thumbnailImage('a', big); // touch: b is now the oldest
    thumbnailImage('d', big); // 4 × (¼ + 1) is over the budget: b goes
    expect(heldThumbnailChars()).toBeLessThanOrEqual(MAX_THUMBNAIL_CHARS);
    expect(peekThumbnailImage('b')).toBeUndefined();
    for (const k of ['a', 'c', 'd']) expect(peekThumbnailImage(k)).toBeDefined();
    expect(heldThumbnailChars()).toBe(3 * quarter);
  });

  it('caps the count too, and keeps the newest even when it alone is over the budget', () => {
    for (let i = 0; i < MAX_THUMBNAILS + 10; i++) thumbnailImage(`k${i}`, () => `u${i}`);
    expect(peekThumbnailImage('k0')).toBeUndefined();
    expect(peekThumbnailImage(`k${MAX_THUMBNAILS + 9}`)).toBe(`u${MAX_THUMBNAILS + 9}`);
    let held = 0;
    for (let i = 0; i < MAX_THUMBNAILS + 10; i++) if (peekThumbnailImage(`k${i}`) !== undefined) held += 1;
    expect(held).toBe(MAX_THUMBNAILS);
    clearThumbnailImages();
    expect(heldThumbnailChars()).toBe(0);
    const huge = 'h'.repeat(MAX_THUMBNAIL_CHARS + 5);
    expect(thumbnailImage('huge', () => huge)).toBe(huge);
    expect(peekThumbnailImage('huge')).toBe(huge);
    thumbnailImage('small', () => 's');
    expect(peekThumbnailImage('huge')).toBeUndefined();
    expect(heldThumbnailChars()).toBe(1);
  });

  it('is still cleared on a replaced database and a pick that reloads (clearTapestryPictures)', () => {
    const tap = read('src/ui/art/Tapestry.tsx');
    expect(tap.slice(tap.indexOf('export function clearTapestryPictures'), tap.indexOf('type SkPath'))).toMatch(/clearThumbnailImages\(\);/);
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/useEffect\(\(\) => \{\s*clearTapestryPictures\(\);[\s\S]*?\}, \[db\]\);/);
    expect(flow).toMatch(/pickFailureReloads\(res\.reason\)\) \{[\s\S]*?clearTapestryPictures\(\);/);
  });
});

describe('fix 1c: one Image source per held URI, never re-sent on a re-render', () => {
  beforeEach(() => clearThumbnailImages());

  it('returns the same frozen source object for a held key and URI', () => {
    const uri = thumbnailImage('k', () => 'data:image/jpeg;base64,QUJD')!;
    const a = thumbnailSource('k', uri, 100, 66);
    const b = thumbnailSource('k', uri, 100, 66);
    expect(a).toBe(b);
    expect(a).toEqual({ uri, width: 100, height: 66 });
    expect(Object.isFrozen(a)).toBe(true);
    clearThumbnailImages();
    expect(thumbnailSource('k', uri, 100, 66)).not.toBe(a);
  });

  it('the thumbnail memoises its source and draws it through a memoised Image; no inline source objects', () => {
    const src = read('src/ui/art/Tapestry.tsx');
    const thumb = src.slice(src.indexOf('export function TapestryThumbnail'), src.indexOf('const ClothCanvas'));
    expect(thumb).toMatch(/const source = useMemo\(\(\) => \(readyUri \? thumbnailSource\(key, readyUri, width, height\) : null\), \[key, readyUri, width, height\]\);/);
    expect(thumb).toMatch(/<ThumbImage source=\{source\} \/>/);
    expect(thumb).toMatch(/const ThumbImage = memo\(function ThumbImage\(\{ source \}/);
    expect(thumb).toMatch(/<Image source=\{source\}/);
    for (const f of ['src/ui/art/Tapestry.tsx', 'src/library/Library.tsx']) expect(read(f)).not.toMatch(/source=\{\{/);
  });

  it('Library rows are memoised with one shared press handler, so scrolling re-renders only changed rows', () => {
    const lib = read('src/library/Library.tsx');
    expect(lib).toMatch(/const PieceRow = memo\(function PieceRow\(/);
    expect(lib).toMatch(/const openPiece = useCallback\(\(key: string\) => \{/);
    expect(lib).toMatch(/onOpen=\{openPiece\}/);
    expect(lib).not.toMatch(/onOpen=\{\(\) =>/);
  });
});

describe('fix 2: e-many, a detail claims only the linen its art is drawn on', () => {
  const CANON: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };
  let tz: string | undefined;
  beforeAll(() => {
    tz = process.env.TZ;
    process.env.TZ = 'UTC';
  });
  afterAll(() => {
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  });

  function eMany() {
    const p = plateFixture('e-many');
    const { db } = buildFixtureDb(p, openTestDb);
    const last = p.seals[p.seals.length - 1];
    const target = { day: p.today.date, book: last.book, chapter: last.chapter };
    const journal = loadJournal(db, target, CANON);
    if (journal.status !== 'ready') throw new Error('e-many journal');
    const details = loadSealPickState(db, CANON, target)!.committedDetails;
    const scene = wovenWithDetails(journal.weave, last.chapter, details)!;
    return { details, repairs: scene.repairs ?? [] };
  }

  it('plain linen beside the almond blossom opens the dates; the blossom and the golden field still enlarge', () => {
    const { details, repairs } = eMany();
    expect(repairs.length).toBe(1);
    // The device (recheck item 3): cloth [26,523]–[1054,1204] px at 2.625 px a point.
    const width = 1028 / 2.625;
    const at = (px: number, py: number) => [(px - 26) / 2.625, (py - 523) / 2.625] as const;
    const linen = inspectTargets(repairs.map((r) => r.bounds), width);
    const covers = coverTargets(repairs, details, width, 760, 504, linen);
    const almond = details.find((d) => d.symbol === 'almond')!;
    const field = details.find((d) => d.symbol === 'wheat')!;
    // The almond's reservation spans nearly the whole cloth; its cover now holds only its art over the linen.
    expect(almond.bounds.x1 - almond.bounds.x0).toBeGreaterThan(700);
    const cover = covers.find((c) => c.key === almond.key)!;
    expect(cover.hits.length).toBeGreaterThan(0);
    const area = (rs: readonly { width: number; height: number }[]) => rs.reduce((a, r) => a + r.width * r.height, 0);
    expect(area(cover.hits)).toBeLessThan(0.3 * area(linen));
    // The taps that enlarged on the device now show the dates; the field tap still enlarges.
    expect(clothHit(...at(400, 968), linen, covers)?.kind).toBe('linen');
    expect(clothHit(...at(400, 1006), linen, covers)?.kind).toBe('linen');
    expect(clothHit(...at(880, 960), linen, covers)).toEqual({ kind: 'detail', key: field.key });
    // Most of the linen band is the dates' again (it was an 11 px strip).
    let plain = 0;
    let all = 0;
    for (const t of linen)
      for (let x = t.left + 1; x < t.left + t.width; x += 2)
        for (let y = t.top + 1; y < t.top + t.height; y += 2) {
          all += 1;
          if (clothHit(x, y, linen, covers)?.kind === 'linen') plain += 1;
        }
    expect(plain / all).toBeGreaterThan(0.5);
  }, 30_000); // builds the whole e-many cloth: ~2–4 s alone, past 5 s under a loaded full run

  it("owner rule: wherever a detail's art lies over the linen, the tap is the detail's, not the dates'", () => {
    const { details, repairs } = eMany();
    const width = 391;
    const k = width / 760;
    const linen = inspectTargets(repairs.map((r) => r.bounds), width);
    const covers = coverTargets(repairs, details, width, 760, 504, linen);
    let checked = 0;
    for (const d of details) {
      for (const b of detailArtBoxes(d.nodes)) {
        // The middle of each drawn contour that sits on a linen target.
        const x = ((b.x0 + b.x1) / 2) * k;
        const y = ((b.y0 + b.y1) / 2) * k;
        if (!linen.some((t) => x >= t.left && x < t.left + t.width && y >= t.top && y < t.top + t.height)) continue;
        const hit = clothHit(x, y, linen, covers);
        expect(hit?.kind, `${d.key} at ${x.toFixed(1)},${y.toFixed(1)}`).toBe('detail');
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(50);
    // Each cover's accessible box bounds its hits and keeps its label.
    for (const c of covers) {
      expect(c.label).toBe(details.find((d) => d.key === c.key)!.accessibilityLabel);
      for (const h of c.hits) {
        expect(h.left).toBeGreaterThanOrEqual(c.left - 1e-9);
        expect(h.top).toBeGreaterThanOrEqual(c.top - 1e-9);
        expect(h.left + h.width).toBeLessThanOrEqual(c.left + c.width + 1e-9);
        expect(h.top + h.height).toBeLessThanOrEqual(c.top + c.height + 1e-9);
      }
    }
  });

  it('art boxes follow the drawn contours and their clips, never the reservation box', () => {
    const boxes = detailArtBoxes([
      {
        kind: 'group',
        id: 'g',
        clip: 'M0 0L50 0L50 50L0 50Z',
        items: [
          { kind: 'draw', id: 'a', style: 'fill', paint: '#ffffff', alpha: 1, width: 0, d: 'M10 10L20 10L20 20ZM100 100L110 100L110 110Z' },
          { kind: 'draw', id: 'b', style: 'stroke', paint: '#ffffff', alpha: 1, width: 4, d: 'M30 30L40 40' },
        ],
      },
    ]);
    // The second contour of `a` lies outside the clip; the stroke grows by half its width plus the slop.
    expect(boxes).toEqual([
      { x0: 8, y0: 8, x1: 22, y1: 22 },
      { x0: 26, y0: 26, x1: 44, y1: 44 },
    ]);
  });

  it('the cloth lays one touch view per hit, under an accessible box touch passes through', () => {
    const src = read('src/ui/art/Tapestry.tsx');
    const body = src.slice(src.indexOf('{covers.map((c) => ('));
    expect(body).toMatch(/accessibilityLabel=\{c\.label\}\s*pointerEvents="none"/);
    expect(body).toMatch(/c\.hits\.map\(\(r, i\) => \(/);
    expect(src).toMatch(/coverTargets\(repairs, details, w, W, H, targets\)/);
  });
});

describe('fix 3: a new day’s chapter opens at the top, not at the last chapter’s offset', () => {
  const boxes = (chapter: number): VerseBox[] =>
    Array.from({ length: 30 }, (_, i) => ({ book: 'acts', chapter, verse: i + 1, y: 200 + i * 120, height: 100 }));
  const portion = (chapter: number) => ({ book: 'acts', sittingIndex: 0, verses: boxes(chapter).map(({ book, verse }) => ({ book, chapter, verse })) });

  it('Acts 14 sealed yesterday with its place at v26: Acts 15 today has no anchor and scrolls to the top', () => {
    const place: ReadingPlace = { book: 'acts', chapter: 14, verse: 26, sitting: 0, fraction: 0.2, sealedOn: '2026-12-17' };
    const anchor = restoreAnchor(place, portion(15), '2026-12-18');
    expect(anchor).toBeNull();
    // The view still sits where Acts 14 was left.
    expect(openingOffset(anchor, boxes(15), 700, 3200)).toBe(0);
  });

  it('an unsealed place in another chapter does not carry over either', () => {
    const place: ReadingPlace = { book: 'acts', chapter: 14, verse: 26, sitting: 0, fraction: 0, sealedOn: null };
    expect(openingOffset(restoreAnchor(place, portion(15), '2026-12-18'), boxes(15), 700, 3200)).toBe(0);
  });

  it("a chapter's own saved place is still restored; at the top already nothing scrolls", () => {
    const place: ReadingPlace = { book: 'acts', chapter: 15, verse: 10, sitting: 0, fraction: 0.5, sealedOn: null };
    const anchor = restoreAnchor(place, portion(15), '2026-12-18');
    expect(openingOffset(anchor, boxes(15), 700, 3200)).toBe(200 + 9 * 120 + 50);
    expect(openingOffset(null, boxes(15), 700, 0)).toBeNull();
    expect(openingOffset(null, [], 700, 3200)).toBeNull();
    expect(openingOffset(null, boxes(15), 0, 3200)).toBeNull();
  });

  it('Flow opens each portion through openingOffset with the current scroll position', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/const y = openingOffset\(anchor, boxes, viewportHeightRef\.current, scrollY\.value\);\s*if \(y === null\) return;/);
  });
});

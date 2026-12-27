import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_DRAWN_PIECES, drawnPieces } from '../src/tapestry/collection';
import {
  MAX_ROW_IMAGES,
  MAX_ROW_IMAGE_BYTES,
  ROW_IMAGE_SWEEP_MS,
  clearRowImages,
  peekRowImage,
  retainRowImage,
  rowImage,
  rowImageStats,
  sweepRowImages,
  type RowImage,
} from '../src/ui/art/rowImages';
import { pictureToDataUri, pictureToImage, type RasterSkia } from '../src/ui/art/thumbnailImage';

// tapestry-art S14 fix 5 (.device/s14/memory3.md): My tapestries' rows no
// longer hand React Native's <Image> a PNG data URI (a native copy of it was
// left on every row mount). Each drawn row keeps its raster as an in-memory
// Skia image in a bounded cache and draws it on one small Canvas. Pure logic
// and source contracts only (AGENTS.md).

const ROOT = join(__dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
/** Source without comments, so a contract never matches its own explanation. */
const code = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

class FakeImage {
  disposed = 0;
  constructor(readonly name: string) {}
  dispose() {
    this.disposed += 1;
  }
}
const row = (name: string, width = 726, height = 482): RowImage<FakeImage> => ({ image: new FakeImage(name), width, height });
const FULL = 726 * 482 * 4;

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
              scale: (sx: number, sy: number) => calls.push(`scale ${sx.toFixed(4)} ${sy.toFixed(4)}`),
              translate: (dx: number, dy: number) => calls.push(`translate ${dx} ${dy}`),
              drawPicture: () => calls.push('draw'),
            }),
            flush: () => calls.push('flush'),
            makeImageSnapshot: () => ({
              encodeToBase64: () => {
                calls.push('encode');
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

describe('pictureToImage: the PNG path’s raster, kept as an image (no encode, no string)', () => {
  it('draws exactly what pictureToDataUri draws (crop, ratio cap 2, ground first), then keeps the snapshot', () => {
    const a = fakeSkia();
    const b = fakeSkia();
    const crop = [40, 30, 380, 252] as const;
    const made = pictureToImage(a.S, 'pic', crop, 363, 241, 2.625, '#f3ede1');
    pictureToDataUri(b.S, 'pic', crop, 363, 241, 2.625, '#f3ede1');
    expect(made).not.toBeNull();
    expect([made!.width, made!.height]).toEqual([726, 482]);
    const drawing = (calls: string[]) => calls.slice(0, calls.indexOf('flush') + 1);
    expect(drawing(a.calls)).toEqual(drawing(b.calls));
    expect(drawing(a.calls)).toEqual(['make 726x482', 'color #f3ede1', 'fill', 'scale 1.9105 1.9127', 'translate -40 -30', 'draw', 'flush']);
    // Never encoded; the surface is released, the image is the caller's.
    expect(a.calls).not.toContain('encode');
    expect(a.calls).toContain('surface dispose');
    expect(a.calls).not.toContain('image dispose');
  });

  it('returns null for an empty crop or box', () => {
    const { S, calls } = fakeSkia();
    expect(pictureToImage(S, 'pic', [0, 0, 0, 504], 100, 66)).toBeNull();
    expect(pictureToImage(S, 'pic', [0, 0, 760, 504], 0, 66)).toBeNull();
    expect(calls).toEqual([]);
  });
});

describe('rowImages: a bounded cache of in-memory images', () => {
  beforeEach(() => {
    clearRowImages();
    sweepRowImages();
  });

  it('builds each key once; a peek never builds', () => {
    let builds = 0;
    const a = rowImage('a', () => {
      builds += 1;
      return row('a');
    });
    expect(rowImage('a', () => row('other'))).toBe(a);
    expect(peekRowImage('a')).toBe(a);
    expect(peekRowImage('never')).toBeUndefined();
    expect(builds).toBe(1);
    // A failed build is remembered as null (the fallback), not retried.
    expect(rowImage('bad', () => { throw new Error('x'); })).toBeNull();
    expect(peekRowImage('bad')).toBeNull();
  });

  it('a long list scrolling for many cycles holds every piece: 14 pieces × 17 cycles build 14 times', () => {
    let builds = 0;
    for (let c = 0; c < 17; c++)
      for (const i of [...Array(14).keys(), ...[...Array(14).keys()].reverse()])
        rowImage(`p${i}`, () => {
          builds += 1;
          return row(`p${i}`);
        });
    expect(builds).toBe(14);
    expect(rowImageStats().bytes).toBe(14 * FULL);
  });

  it('evicts the least recently used past the byte budget and disposes it (none retained)', () => {
    vi.useFakeTimers();
    try {
      const fit = Math.floor(MAX_ROW_IMAGE_BYTES / FULL);
      const made: RowImage<FakeImage>[] = [];
      for (let i = 0; i <= fit; i++) made.push(rowImage(`k${i}`, () => row(`k${i}`))!);
      expect(rowImageStats().bytes).toBeLessThanOrEqual(MAX_ROW_IMAGE_BYTES);
      expect(peekRowImage('k0')).toBeUndefined();
      expect(peekRowImage(`k${fit}`)).toBe(made[fit]);
      // Disposed on the sweep, not in the build.
      expect(made[0].image.disposed).toBe(0);
      vi.advanceTimersByTime(ROW_IMAGE_SWEEP_MS);
      expect(made[0].image.disposed).toBe(1);
      expect(made[1].image.disposed).toBe(0);
      expect(rowImageStats().retired).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('caps the count too, and keeps the newest even alone over the budget', () => {
    for (let i = 0; i < MAX_ROW_IMAGES + 5; i++) rowImage(`s${i}`, () => row(`s${i}`, 10, 10));
    expect(rowImageStats().held).toBe(MAX_ROW_IMAGES);
    expect(peekRowImage('s0')).toBeUndefined();
    clearRowImages();
    const huge = rowImage('huge', () => row('huge', 8000, 8000))!;
    expect(peekRowImage('huge')).toBe(huge);
    rowImage('small', () => row('small', 1, 1));
    expect(peekRowImage('huge')).toBeUndefined();
    expect(rowImageStats().bytes).toBe(4);
  });

  it('never disposes an image a mounted row still draws: disposal waits for the last release', () => {
    vi.useFakeTimers();
    try {
      const a = rowImage('a', () => row('a', 100, 100))!;
      const one = retainRowImage(a);
      const two = retainRowImage(a);
      expect(rowImageStats().retained).toBe(2);
      for (let i = 0; i < MAX_ROW_IMAGES + 1; i++) rowImage(`e${i}`, () => row(`e${i}`, 10, 10));
      expect(peekRowImage('a')).toBeUndefined(); // out of the cache
      vi.advanceTimersByTime(ROW_IMAGE_SWEEP_MS * 4);
      expect(a.image.disposed).toBe(0); // still drawn
      one();
      one(); // a second release does nothing
      vi.advanceTimersByTime(ROW_IMAGE_SWEEP_MS);
      expect(a.image.disposed).toBe(0);
      two();
      expect(a.image.disposed).toBe(0); // never inside the release (a commit)
      vi.advanceTimersByTime(ROW_IMAGE_SWEEP_MS);
      expect(a.image.disposed).toBe(1);
      expect(rowImageStats()).toMatchObject({ retired: 0, retained: 0 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('a held image released by its row stays held and undisposed (scrolling back shows it at once)', () => {
    const a = rowImage('a', () => row('a'))!;
    retainRowImage(a)();
    sweepRowImages();
    expect(a.image.disposed).toBe(0);
    expect(peekRowImage('a')).toBe(a);
  });

  it('clear forgets and disposes every image, deferring those still drawn', () => {
    const a = rowImage('a', () => row('a'))!;
    const b = rowImage('b', () => row('b'))!;
    const release = retainRowImage(b);
    clearRowImages();
    expect(rowImageStats()).toMatchObject({ bytes: 0, held: 0, retired: 2 });
    sweepRowImages();
    expect(a.image.disposed).toBe(1);
    expect(b.image.disposed).toBe(0);
    release();
    sweepRowImages();
    expect(b.image.disposed).toBe(1);
    expect(peekRowImage('a')).toBeUndefined();
  });

  it('is cleared with the cloth’s pictures (replaced database, restore, a pick that reloads)', () => {
    const tap = code('src/ui/art/Tapestry.tsx');
    expect(tap.slice(tap.indexOf('export function clearTapestryPictures'), tap.indexOf('type SkPath'))).toMatch(/clearRowImages\(\);/);
    const flow = read('src/flow/Flow.tsx');
    expect(flow).toMatch(/useEffect\(\(\) => \{\s*clearTapestryPictures\(\);[\s\S]*?\}, \[db\]\);/);
  });

  it('nothing is persisted and nothing is random', () => {
    for (const f of ['src/ui/art/rowImages.ts', 'src/ui/art/PieceThumbnail.tsx']) {
      const src = code(f);
      expect(src).not.toMatch(/Math\.random|expo-file-system|AsyncStorage|writeFile|cacheDirectory|documentDirectory|encodeToBase64|data:image/);
    }
  });
});

describe('My tapestries rows draw a Skia image on a small Canvas, never a data URI through RN Image', () => {
  const lib = code('src/library/Library.tsx');
  const rowSrc = lib.slice(lib.indexOf('const PieceRow = memo('), lib.indexOf('const ZOOM_ICON'));
  const piece = code('src/ui/art/PieceThumbnail.tsx');

  it('the Library row uses TapestryPieceThumbnail; the Library renders no RN Image or data-URI thumbnail', () => {
    expect(rowSrc).toMatch(/<TapestryPieceThumbnail\b/);
    expect(lib).not.toMatch(/<TapestryThumbnail\b/);
    expect(lib).not.toMatch(/<Image\b|data:image|thumbnailSource|ThumbImage/);
    expect(lib).toMatch(/import \{ TapestryPieceThumbnail \} from '\.\.\/ui\/art\/PieceThumbnail';/);
  });

  it('the row thumbnail is one Canvas with one Image draw (fill), no Picture, no animation, no RN Image', () => {
    expect(piece.match(/<Canvas\b/g)).toHaveLength(1);
    const canvas = piece.slice(piece.indexOf('const RowImageCanvas'));
    expect(canvas).toMatch(/<Canvas style=\{\{ width, height \}\} pointerEvents="none">\s*<SkiaImage image=\{row\.image\} x=\{0\} y=\{0\} width=\{width\} height=\{height\} fit="fill" \/>\s*<\/Canvas>/);
    expect(piece).not.toMatch(/<Picture\b|<Image\b|useSharedValue|useDerivedValue|withTiming|Animated|thumbnailImage\(|thumbnailSource|data:image/);
    expect(piece).toMatch(/const RowImageCanvas = memo\(function RowImageCanvas/);
    // Built through the image cache, retained while mounted.
    expect(piece).toMatch(/rowImageFor\(snapshot, chapter, details, crop, width, height, ground\)/);
    expect(piece).toMatch(/peekRowImage<SkImage>\(key\)/);
    expect(piece).toMatch(/useLayoutEffect\(\(\) => \(image \? retainRowImage\(image\) : undefined\), \[image\]\);/);
    // The Canvas mounts only once the image is ready; until then the row's pending frame.
    expect(piece).toMatch(/\{image \? \(\s*<Guard fallback=\{pending\}>\s*<RowImageCanvas row=\{image\} width=\{width\} height=\{height\} \/>\s*<\/Guard>\s*\) : \(\s*pending\s*\)\}/);
  });

  it('the image is rasterised like the PNG was (same culled scene, crop, pixel ratio and ground, its own key)', () => {
    const tap = code('src/ui/art/Tapestry.tsx');
    const body = tap.slice(tap.indexOf('export function rowImageFor'), tap.indexOf('function cachedPictureFor'));
    expect(body).toMatch(/rowImage<SkImage>\(thumbnailKeyOf\(snapshot, chapter, details, crop, width, height, ground\)/);
    expect(body).toMatch(/record\(S, cropScene\(scene, crop\)\)/);
    expect(body).toMatch(/pictureToImage\(S, picture, crop, width, height, PixelRatio\.get\(\), ground\)/);
    expect(body).toMatch(/picture\.dispose\?\.\(\);/);
    // The journal's file still mounts only the one cloth Canvas.
    expect(tap.match(/<Canvas\b/g)).toHaveLength(1);
  });

  it('rows outside the drawn set mount no Canvas: only rows with a detail mount the thumbnail, and details are only for drawn pieces', () => {
    // A row without a resolved detail shows its placeholder (no TapestryPieceThumbnail, so no Canvas).
    expect(rowSrc).toMatch(/\{detail && width > 0 \? \(\s*<TapestryPieceThumbnail\b[\s\S]*?\/>\s*\) : \(\s*placeholder\s*\)\}/);
    expect(lib).toMatch(/const drawnArt = useMemo\(\(\) => \(artwork \? pieces\.filter\(\(x\) => x\.artwork && drawn\.has\(x\.key\)\)/);
    expect(lib).toMatch(/for \(const k of drawnArt\) \{\s*const r = resolved\.get\(k\);/);
    // So at most MAX_DRAWN_PIECES rows draw, wherever the list is scrolled.
    const keys = Array.from({ length: 40 }, (_, i) => `k${i}`);
    for (let first = 0; first < 38; first++) expect(drawnPieces(keys, [keys[first], keys[first + 1], keys[first + 2]]).size).toBeLessThanOrEqual(MAX_DRAWN_PIECES);
    expect(MAX_DRAWN_PIECES).toBeLessThanOrEqual(6);
  });

  it('without Skia: no Canvas, the thumbnail gives its fallback and the list shows words only', () => {
    expect(piece).toMatch(/if \(!loadSkia\(\) \|\| \(ready && !ready\.image\)\) return <>\{fallback\}<\/>;/);
    expect(piece.indexOf('return <>{fallback}</>;')).toBeLessThan(piece.indexOf('<RowImageCanvas'));
    expect(lib).toMatch(/const artwork = artSetting && skiaAvailable\(\);/);
    const tap = code('src/ui/art/Tapestry.tsx');
    expect(tap).toMatch(/export function skiaAvailable\(\): boolean \{\s*return loadSkia\(\) !== null;/);
    expect(tap).toMatch(/skia = require\('@shopify\/react-native-skia'\) as SkiaModule;\s*\} catch \{\s*skia = null;/);
  });

  it('the offer sheet keeps its data-URI thumbnails through RN Image (about five, static)', () => {
    const dz = code('src/flow/DismissalZone.tsx');
    expect(dz).toMatch(/<TapestryThumbnail\b/);
    expect(dz).not.toMatch(/TapestryPieceThumbnail/);
  });
});

afterEach(() => vi.useRealTimers());

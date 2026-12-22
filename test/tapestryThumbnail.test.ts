import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_THUMBNAILS,
  MAX_THUMBNAIL_PIXEL_RATIO,
  clearThumbnailImages,
  pictureToDataUri,
  thumbnailImage,
  type RasterSkia,
} from '../src/ui/art/thumbnailImage';

// tapestry-art S09 (surfaces): offer thumbnails are rasterised once on a CPU
// surface and shown by React Native's <Image>, never on a live Skia Canvas.

const ROOT = join(__dirname, '..');

function fakeSkia(opts: { make?: 'null' | 'throw'; encode?: string | 'throw' } = {}) {
  const calls: string[] = [];
  const S: RasterSkia = {
    ImageFormat: { PNG: 4 },
    Skia: {
      Surface: {
        Make(w, h) {
          calls.push(`make ${w}x${h}`);
          if (opts.make === 'throw') throw new Error('no surface');
          if (opts.make === 'null') return null;
          return {
            getCanvas: () => ({
              scale: (sx: number, sy: number) => calls.push(`scale ${sx.toFixed(3)} ${sy.toFixed(3)}`),
              translate: (dx: number, dy: number) => calls.push(`translate ${dx} ${dy}`),
              drawPicture: (p: never) => calls.push(`draw ${String(p)}`),
            }),
            flush: () => calls.push('flush'),
            makeImageSnapshot: () => ({
              encodeToBase64: (fmt?: number) => {
                calls.push(`encode ${fmt}`);
                if (opts.encode === 'throw') throw new Error('encode');
                return opts.encode ?? 'QUJD';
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

describe('pictureToDataUri', () => {
  it('draws the picture through the crop at device pixels and returns a PNG data URI', () => {
    const { S, calls } = fakeSkia();
    const uri = pictureToDataUri(S, 'pic', [100, 50, 216, 156], 108, 78, 2);
    expect(uri).toBe('data:image/png;base64,QUJD');
    expect(calls).toEqual([
      'make 216x156',
      'scale 1.000 1.000',
      'translate -100 -50',
      'draw pic',
      'flush',
      'encode 4',
      'image dispose',
      'surface dispose',
    ]);
  });

  it('caps the pixel ratio and never goes below one pixel per point', () => {
    const hi = fakeSkia();
    pictureToDataUri(hi.S, 'p', [0, 0, 10, 10], 10, 10, 9);
    expect(hi.calls[0]).toBe(`make ${10 * MAX_THUMBNAIL_PIXEL_RATIO}x${10 * MAX_THUMBNAIL_PIXEL_RATIO}`);
    const lo = fakeSkia();
    pictureToDataUri(lo.S, 'p', [0, 0, 10, 10], 10, 10, 0.5);
    expect(lo.calls[0]).toBe('make 10x10');
  });

  it('returns null without a surface or with an empty crop, and still releases the surface on failure', () => {
    expect(pictureToDataUri(fakeSkia({ make: 'null' }).S, 'p', [0, 0, 10, 10], 10, 10)).toBeNull();
    const empty = fakeSkia();
    expect(pictureToDataUri(empty.S, 'p', [0, 0, 0, 10], 10, 10)).toBeNull();
    expect(empty.calls).toEqual([]);
    const failing = fakeSkia({ encode: 'throw' });
    expect(() => pictureToDataUri(failing.S, 'p', [0, 0, 10, 10], 10, 10)).toThrow();
    expect(failing.calls.slice(-2)).toEqual(['image dispose', 'surface dispose']);
  });
});

describe('thumbnailImage cache', () => {
  beforeEach(() => clearThumbnailImages());

  it('builds each key once and reuses it', () => {
    let builds = 0;
    const build = () => {
      builds += 1;
      return 'data:image/png;base64,QQ==';
    };
    expect(thumbnailImage('a', build)).toBe('data:image/png;base64,QQ==');
    expect(thumbnailImage('a', build)).toBe('data:image/png;base64,QQ==');
    expect(builds).toBe(1);
    clearThumbnailImages();
    thumbnailImage('a', build);
    expect(builds).toBe(2);
  });

  it('remembers an offscreen failure as null (the fallback) instead of retrying', () => {
    let builds = 0;
    const boom = () => {
      builds += 1;
      throw new Error('offscreen');
    };
    expect(thumbnailImage('x', boom)).toBeNull();
    expect(thumbnailImage('x', boom)).toBeNull();
    expect(builds).toBe(1);
    expect(thumbnailImage('y', () => pictureToDataUri(fakeSkia({ make: 'null' }).S, 'p', [0, 0, 1, 1], 1, 1))).toBeNull();
  });

  it('keeps at most MAX_THUMBNAILS, dropping the least recently used', () => {
    let builds = 0;
    const build = () => `u${++builds}`;
    for (let i = 0; i < MAX_THUMBNAILS; i++) thumbnailImage(`k${i}`, build);
    thumbnailImage('k0', build); // touch: k1 is now the oldest
    thumbnailImage('extra', build);
    const before = builds;
    thumbnailImage('k0', build);
    expect(builds).toBe(before);
    thumbnailImage('k1', build);
    expect(builds).toBe(before + 1);
  });
});

describe('surfaces in the offer sheet and journal (source contract)', () => {
  const src = readFileSync(join(ROOT, 'src/ui/art/Tapestry.tsx'), 'utf8');

  it('TapestryThumbnail shows an RN Image and mounts no Skia Canvas', () => {
    const body = src.slice(src.indexOf('export function TapestryThumbnail'), src.indexOf('const ClothCanvas'));
    expect(body.length).toBeGreaterThan(0);
    expect(body).toMatch(/<Image\b/);
    expect(body).not.toMatch(/<Canvas\b|<Picture\b/);
    expect(body).toMatch(/accessibilityRole="image"/);
    expect(body).toMatch(/fallback/);
  });

  it('every journal Canvas goes through the memoised ClothCanvas', () => {
    expect(src.match(/<Canvas\b/g)).toHaveLength(1);
    expect(src).toMatch(/const ClothCanvas = memo\(/);
    expect(src).toMatch(/a\.picture === b\.picture && a\.width === b\.width && a\.height === b\.height/);
  });

  it('the end of a reveal keeps the top cloth Canvas in place (no new GL surface as the offer opens)', () => {
    const body = src.slice(src.indexOf('<Guard fallback={fallback}>'), src.indexOf('</Guard>'));
    // One shape at rest and in motion: the mask view and its Canvas are always there.
    expect(body).not.toMatch(/\{animating \? \(/);
    expect(body).toMatch(/<Animated\.View style=\{\[styles\.maskOverlay[\s\S]*picture=\{animating \? active\.nextDrawn\.picture : finalDrawn\.picture\}/);
    expect(body.match(/<ClothCanvas\b/g)).toHaveLength(2);
  });

  it('the offer sheet renders thumbnails only through TapestryThumbnail', () => {
    const dz = readFileSync(join(ROOT, 'src/flow/DismissalZone.tsx'), 'utf8');
    expect(dz).not.toMatch(/react-native-skia|<Canvas\b/);
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_THUMBNAILS,
  MAX_THUMBNAIL_PIXEL_RATIO,
  clearThumbnailImages,
  THUMBNAIL_JOB_GAP_MS,
  peekThumbnailImage,
  pendingThumbnailJobs,
  pictureToDataUri,
  queueThumbnail,
  thumbnailImage,
  type RasterSkia,
} from '../src/ui/art/thumbnailImage';

// tapestry-art S09 (surfaces): offer thumbnails are rasterised once on a CPU
// surface and shown by React Native's <Image>, never on a live Skia Canvas.

const ROOT = join(__dirname, '..');

function fakeSkia(opts: { make?: 'null' | 'throw'; encode?: string | 'throw' } = {}) {
  const calls: string[] = [];
  const S: RasterSkia = {
    ImageFormat: { PNG: 4, JPEG: 3 },
    Skia: {
      Color: (c: string) => {
        calls.push(`color ${c}`);
        return new Float32Array([0, 0, 0, 1]);
      },
      Surface: {
        Make(w, h) {
          calls.push(`make ${w}x${h}`);
          if (opts.make === 'throw') throw new Error('no surface');
          if (opts.make === 'null') return null;
          return {
            getCanvas: () => ({
              drawColor: () => calls.push('fill'),
              scale: (sx: number, sy: number) => calls.push(`scale ${sx.toFixed(3)} ${sy.toFixed(3)}`),
              translate: (dx: number, dy: number) => calls.push(`translate ${dx} ${dy}`),
              drawPicture: (p: never) => calls.push(`draw ${String(p)}`),
            }),
            flush: () => calls.push('flush'),
            makeImageSnapshot: () => ({
              encodeToBase64: (fmt?: number, quality?: number) => {
                calls.push(`encode ${fmt} ${quality}`);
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
      'encode 4 100',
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
    expect(MAX_THUMBNAILS).toBeGreaterThanOrEqual(32);
    for (let i = 0; i < MAX_THUMBNAILS; i++) thumbnailImage(`k${i}`, build);
    thumbnailImage('k0', build); // touch: k1 is now the oldest
    thumbnailImage('extra', build);
    const before = builds;
    thumbnailImage('k0', build);
    expect(builds).toBe(before);
    thumbnailImage('k1', build);
    expect(builds).toBe(before + 1);
  });

  it('peeks a built thumbnail without building one (S13 list: a row scrolled back shows its picture at once)', () => {
    expect(peekThumbnailImage('row')).toBeUndefined();
    thumbnailImage('row', () => 'u-row');
    expect(peekThumbnailImage('row')).toBe('u-row');
    thumbnailImage('failed', () => null);
    expect(peekThumbnailImage('failed')).toBeNull();
    clearThumbnailImages();
    expect(peekThumbnailImage('row')).toBeUndefined();
  });

  it('TapestryThumbnail uses a held picture on its first frame and queues no job for it', () => {
    const src = readFileSync(join(ROOT, 'src', 'ui', 'art', 'Tapestry.tsx'), 'utf8');
    const body = src.slice(src.indexOf('export function TapestryThumbnail'), src.indexOf('const ClothCanvas'));
    expect(body).toMatch(/peekThumbnailImage\(key\)/);
    expect(body.indexOf('if (held !== undefined) return;')).toBeLessThan(body.indexOf('queueThumbnail(job)'));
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
    expect(src).toMatch(/a\.picture === b\.picture &&[\s\S]*a\.prev === b\.prev &&[\s\S]*a\.width === b\.width/);
  });

  it('a seal reveal draws on the one cloth Canvas: no second GL surface mounts as the offer opens (S09 freeze 2)', () => {
    const body = src.slice(src.indexOf('<Guard fallback={fallback}>'), src.indexOf('</Guard>'));
    // One ClothCanvas, always there, at rest and in motion.
    expect(body.match(/<ClothCanvas\b/g)).toHaveLength(1);
    expect(body).not.toMatch(/\{animating[^}]*<ClothCanvas/);
    expect(body).toMatch(/picture=\{animating \? active\.nextDrawn\.picture : shown\.picture\}/);
    // S09 speed: a pick holds the previous picture of the same cloth until the new one is recorded.
    expect(src).toMatch(/const held = !ready && state\?\.cloth === cloth && state\.drawn/);
    expect(body).toMatch(/prev=\{animating \?/);
    // The reveal clips inside that Canvas, on the UI thread, instead of an Animated.View mask over a second Canvas.
    const canvas = src.slice(src.indexOf('const ClothCanvas'), src.indexOf('interface ActiveStep'));
    expect(canvas).toMatch(/<Group clip=\{clip\}>/);
    expect(canvas).toMatch(/useDerivedValue\(/);
    expect(src).not.toMatch(/styles\.maskOverlay|<Animated\.View/);
  });

  it('the offer sheet renders thumbnails only through TapestryThumbnail', () => {
    const dz = readFileSync(join(ROOT, 'src/flow/DismissalZone.tsx'), 'utf8');
    expect(dz).not.toMatch(/react-native-skia|<Canvas\b/);
  });
});

describe('thumbnail queue (S09 freeze 2)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('runs one job per frame, in order', () => {
    const ran: string[] = [];
    queueThumbnail(() => ran.push('a'));
    queueThumbnail(() => ran.push('b'));
    expect(ran).toEqual([]);
    vi.advanceTimersByTime(THUMBNAIL_JOB_GAP_MS);
    expect(ran).toEqual(['a']);
    vi.advanceTimersByTime(THUMBNAIL_JOB_GAP_MS);
    expect(ran).toEqual(['a', 'b']);
    expect(pendingThumbnailJobs()).toBe(0);
  });

  it('a job that throws never stalls the ones behind it, now or later', () => {
    const ran: string[] = [];
    queueThumbnail(() => {
      throw new Error('doorway failed');
    });
    queueThumbnail(() => ran.push('rain'));
    vi.advanceTimersByTime(THUMBNAIL_JOB_GAP_MS * 3);
    expect(ran).toEqual(['rain']);
    // The pump is idle again, so a later offer still gets built.
    queueThumbnail(() => ran.push('later'));
    vi.advanceTimersByTime(THUMBNAIL_JOB_GAP_MS);
    expect(ran).toEqual(['rain', 'later']);
  });

  it('a thumbnail that unmounts before its turn is skipped and the rest still run', () => {
    const ran: string[] = [];
    const cancelA = queueThumbnail(() => ran.push('a'));
    queueThumbnail(() => ran.push('b'));
    cancelA();
    vi.advanceTimersByTime(THUMBNAIL_JOB_GAP_MS * 2);
    expect(ran).toEqual(['b']);
    // Cancelling the only job leaves the pump free for the next one.
    const cancelC = queueThumbnail(() => ran.push('c'));
    cancelC();
    vi.advanceTimersByTime(THUMBNAIL_JOB_GAP_MS * 2);
    queueThumbnail(() => ran.push('d'));
    vi.advanceTimersByTime(THUMBNAIL_JOB_GAP_MS);
    expect(ran).toEqual(['b', 'd']);
  });

  it('each job sets its own state whether its build succeeds or throws (the fallback shows)', () => {
    const src = readFileSync(join(ROOT, 'src/ui/art/Tapestry.tsx'), 'utf8');
    const body = src.slice(src.indexOf('export function TapestryThumbnail'), src.indexOf('const ClothCanvas'));
    // S09 speed: queued once the sheet has risen; unmounting cancels the wait and the job.
    expect(body).toMatch(/InteractionManager\.runAfterInteractions\(\(\) => \{\s*if \(live\) cancel = queueThumbnail\(job\);/);
    expect(body).toMatch(/after\.cancel\?\.\(\);\s*cancel\?\.\(\);/);
    expect(body).toMatch(/finally \{\s*if \(mountedRef\.current\) setState\(\{ key, uri \}\);/);
  });
});

describe('the offer sheet is drawn in-tree (S09 freeze 2)', () => {
  const sheet = readFileSync(join(ROOT, 'src/ui/Sheet.tsx'), 'utf8');
  const dz = readFileSync(join(ROOT, 'src/flow/DismissalZone.tsx'), 'utf8');
  const root = readFileSync(join(ROOT, 'src/ui/EditionRoot.tsx'), 'utf8');

  it('the offer uses <Sheet inTree>, so no RN Modal (separate Android window) opens over the journal', () => {
    const opens = [...dz.matchAll(/<Sheet\b[^>]*>/g)].map((m) => m[0]);
    expect(opens).toHaveLength(1);
    expect(opens[0]).toMatch(/\binTree\b/);
    expect(dz).not.toMatch(/<Modal\b/);
  });

  it('an in-tree sheet renders no Modal and goes through the SheetHost above the panes', () => {
    const inTree = sheet.slice(sheet.indexOf('function InTreeSheet'), sheet.indexOf('const styles = StyleSheet.create'));
    expect(inTree.length).toBeGreaterThan(0);
    expect(inTree).not.toMatch(/<Modal\b/);
    expect(sheet).toMatch(/props\.inTree \? <InTreeSheet \{\.\.\.props\} \/> : <WindowSheet \{\.\.\.props\} \/>/);
    expect(root).toMatch(/<SheetHost>\s*(\{\/\*[\s\S]*?\*\/\}\s*)?<EditionShell/);
  });

  it('keeps Back, focus, background hiding and reduced motion', () => {
    const inTree = sheet.slice(sheet.indexOf('function InTreeSheet'), sheet.indexOf('const styles = StyleSheet.create'));
    expect(inTree).toMatch(/BackHandler\.addEventListener\('hardwareBackPress'/);
    expect(inTree).toMatch(/if \(visibleRef\.current\) closeRef\.current\(\);\s*return true;/);
    expect(inTree).toMatch(/accessibilityViewIsModal/);
    expect(inTree).toMatch(/focusOn\(initialFocusRef\)/);
    expect(inTree).toMatch(/focusOn\(returnFocusRef\)/);
    expect(inTree).toMatch(/if \(reduced\) \{\s*offset\.value = 0;/);
    expect(sheet).toMatch(/importantForAccessibility=\{covered \? 'no-hide-descendants' : 'auto'\}/);
  });

  // S09 freeze 3: Reanimated drops a settled animation's props from its registry
  // after 2 s, and a JS thread busy past that (thumbnail rasters) never syncs them
  // back to React; the next commit inside the sheet put it back below the screen.
  it('a risen sheet holds its resting place in React props, not only in Reanimated', () => {
    for (const name of ['function WindowSheet', 'function InTreeSheet']) {
      const start = sheet.indexOf(name);
      const end = sheet.indexOf('\nfunction ', start + 1);
      const body = sheet.slice(start, end > 0 ? end : sheet.indexOf('const styles = StyleSheet.create'));
      expect(body, name).toMatch(/<Animated\.View style=\{\[styles\.fill, style, risen \? styles\.inPlace : null\]\}/);
      expect(body, name).toMatch(/withTiming\(0, [^;]*\(done\) => \{\s*if \(done\) runOnJS\(setRisen\)\(true\);/);
      expect(body, name).toMatch(/offset\.value = 0;\s*setRisen\(true\);/);
      // Cleared only once it has fallen away (unmounted), never as the fall starts.
      expect(body, name).toMatch(/const fallen = useCallback\(\(\) => \{\s*setMounted\(false\);\s*setRisen\(false\);/);
      expect(body, name).toMatch(/if \(done\) runOnJS\(fallen\)\(\);/);
    }
    expect(sheet).toMatch(/inPlace: \{ transform: \[\{ translateY: 0 \}\] \}/);
  });
});

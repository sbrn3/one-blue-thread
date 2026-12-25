// tapestry-art S09 (surfaces) — offer thumbnails without a live GL surface.
//
// Each Skia <Canvas> is its own GL surface. With the journal cloth plus five
// thumbnail canvases mounted at once, the emulator's frames slowed to ~15 s
// apart. So a thumbnail is rasterised ONCE on a CPU surface (Skia.Surface.Make:
// no GL context, no window), encoded to a data URI and shown by React
// Native's own <Image>. The picture drawn is the committed scene culled to the
// offer's crop (cropScene), the same commands the cloth draws.
//
// S14 memory (lib-long): a whole-cloth PNG thumbnail is a ~1.2 MB base64
// string, and every re-encode of an evicted key left byte-identical copies
// that Hermes and the native side held long after (13 distinct URIs, 138
// live copies). So, at the source:
// - A thumbnail shown on a known page colour (`ground`) is filled with that
//   exact colour first and encoded as JPEG: the cloth is opaque, so only the
//   fringe's gaps change, and they now hold the colour they showed through
//   to anyway. About 4.7× smaller (measured with CanvasKit on the James and
//   Ecclesiastes cloths: 1.19–1.21 MB → 0.25–0.26 MB of URI). Without a
//   ground (a thumbnail whose background isn't fixed) it stays PNG.
// - The cache is bounded by the bytes it holds, not a count of 8, so a list
//   of tens of pieces never re-encodes a held key while scrolling.
// - Each held URI has one stable Image source object (thumbnailSource), so a
//   re-render never hands React Native a new one.
//
// The URIs live only in this bounded in-memory map: nothing is ever written
// anywhere, and clearThumbnailImages() forgets them with the cloth's pictures.
//
// S14 fix 5: data URIs are now the offer sheet's only (about five static
// thumbnails). In My tapestries' scrolling list each row mount left another
// native copy of its URI (memory3.md), so the list's rows draw the same
// raster kept as an image (pictureToImage, rowImages.ts) on a small Canvas.

/** Skia's colour (RN Skia: a Float32Array RGBA). */
type RasterColor = Float32Array;

/** The slice of React Native Skia used here (structural, so tests can stand in for it). */
export interface RasterSkia {
  Skia: {
    Surface: { Make(width: number, height: number): RasterSurface | null };
    Color(color: string): RasterColor;
  };
  ImageFormat: { PNG: number; JPEG: number };
}
interface RasterSurface {
  getCanvas(): {
    drawColor(color: RasterColor): void;
    scale(sx: number, sy: number): void;
    translate(dx: number, dy: number): void;
    drawPicture(picture: never): void;
  };
  flush(): void;
  makeImageSnapshot(): RasterImage;
  dispose?(): void;
}
/** A CPU surface's snapshot (an SkImage on device). */
export interface RasterImage {
  encodeToBase64(fmt?: number, quality?: number): string;
  dispose?(): void;
}

/** Device pixels are capped (2×: a 108-point thumbnail stays sharp) so five offers stay cheap to encode and hold. */
export const MAX_THUMBNAIL_PIXEL_RATIO = 2;
/** JPEG quality for a thumbnail on a known ground: luma within ~37 dB of the PNG, the fibres intact. */
export const THUMBNAIL_JPEG_QUALITY = 90;
/**
 * Whether a thumbnail on a known ground is encoded as JPEG. Off (S14 recheck
 * 2): Skia's JPEG halves colour resolution, and thin saturated gold on navy
 * (the Ecclesiastes moon ring, stars) turned dark against the plates. The
 * ground is still filled, so the PNG is opaque; the byte budget and stable
 * sources carry the memory fix.
 */
export const THUMBNAIL_LOSSY = false;

/**
 * Rasterise `picture` (recorded in logical 760 × 504 units) through the crop
 * [left, top, width, height] into a width × height point box at the device's
 * pixel ratio. With `ground` (the exact colour of the page it is shown on)
 * the box is filled with it first and encoded as JPEG; without one it is a
 * PNG that keeps its transparency. Returns the data URI, or null when there
 * is nothing to draw or the CPU surface can't be made.
 */
export function pictureToDataUri<P>(
  S: RasterSkia,
  picture: P,
  crop: readonly [number, number, number, number],
  width: number,
  height: number,
  pixelRatio = 1,
  ground: string | null = null,
): string | null {
  const [cx, cy, cw, ch] = crop;
  if (!(cw > 0 && ch > 0 && width > 0 && height > 0)) return null;
  const ratio = Math.min(MAX_THUMBNAIL_PIXEL_RATIO, Math.max(1, pixelRatio || 1));
  const pw = Math.max(1, Math.round(width * ratio));
  const ph = Math.max(1, Math.round(height * ratio));
  const surface = S.Skia.Surface.Make(pw, ph);
  if (!surface) return null;
  try {
    const canvas = surface.getCanvas();
    // The page colour under everything, before any transform: the whole box, edge to edge.
    if (ground) canvas.drawColor(S.Skia.Color(ground));
    canvas.scale(pw / cw, ph / ch);
    canvas.translate(-cx, -cy);
    canvas.drawPicture(picture as never);
    surface.flush();
    const image = surface.makeImageSnapshot();
    try {
      if (ground && THUMBNAIL_LOSSY) {
        const base64 = image.encodeToBase64(S.ImageFormat.JPEG, THUMBNAIL_JPEG_QUALITY);
        return base64 ? `data:image/jpeg;base64,${base64}` : null;
      }
      const base64 = image.encodeToBase64(S.ImageFormat.PNG, 100);
      return base64 ? `data:image/png;base64,${base64}` : null;
    } finally {
      image.dispose?.();
    }
  } finally {
    surface.dispose?.();
  }
}

/**
 * S14 fix 5 (rowImages.ts): the same raster as pictureToDataUri, through the
 * same crop, pixel-ratio cap and ground fill, but kept as the surface's
 * snapshot image instead of encoded: no PNG, no base64 string. The surface
 * is disposed; the snapshot (a raster image holding its own pixels) is the
 * caller's to dispose. Null when there is nothing to draw or no surface.
 */
export function pictureToImage<P>(
  S: RasterSkia,
  picture: P,
  crop: readonly [number, number, number, number],
  width: number,
  height: number,
  pixelRatio = 1,
  ground: string | null = null,
): { image: RasterImage; width: number; height: number } | null {
  const [cx, cy, cw, ch] = crop;
  if (!(cw > 0 && ch > 0 && width > 0 && height > 0)) return null;
  const ratio = Math.min(MAX_THUMBNAIL_PIXEL_RATIO, Math.max(1, pixelRatio || 1));
  const pw = Math.max(1, Math.round(width * ratio));
  const ph = Math.max(1, Math.round(height * ratio));
  const surface = S.Skia.Surface.Make(pw, ph);
  if (!surface) return null;
  try {
    const canvas = surface.getCanvas();
    if (ground) canvas.drawColor(S.Skia.Color(ground));
    canvas.scale(pw / cw, ph / ch);
    canvas.translate(-cx, -cy);
    canvas.drawPicture(picture as never);
    surface.flush();
    const image = surface.makeImageSnapshot();
    return image ? { image, width: pw, height: ph } : null;
  } finally {
    surface.dispose?.();
  }
}

/**
 * A thumbnail's cache key: the cloth's own key (history, panel, details), the
 * crop, the drawn box and (S14 memory) the page colour it was filled with, or
 * null for a transparent PNG: a day-filled JPEG is never shown on the night page.
 */
export function thumbnailKey(
  cloth: string,
  crop: readonly [number, number, number, number],
  width: number,
  height: number,
  ground: string | null = null,
): string {
  return JSON.stringify([cloth, crop, width, height, ground]);
}

/** The most thumbnails kept in memory (apart from the journal's pictures), whatever their size. */
export const MAX_THUMBNAILS = 64;
/** The most URI text kept, in characters (one byte each in base64): about 27 whole-cloth PNGs at 2×. */
export const MAX_THUMBNAIL_CHARS = 32 * 1024 * 1024;

/** An Image source for a held thumbnail: one object per URI, so React Native is never handed a new one. */
export interface ThumbnailSource {
  readonly uri: string;
  readonly width: number;
  readonly height: number;
}
interface Held {
  uri: string | null;
  source: ThumbnailSource | null;
}
const images = new Map<string, Held>();
let heldChars = 0;

function touch(key: string, held: Held): void {
  images.delete(key);
  images.set(key, held);
}

function drop(key: string): void {
  const held = images.get(key);
  if (!held) return;
  heldChars -= held.uri?.length ?? 0;
  images.delete(key);
}

/**
 * The thumbnail for `key`, built once and reused while it is held (least
 * recently used first to go, past MAX_THUMBNAILS or MAX_THUMBNAIL_CHARS). A
 * held key is never built again. A build that throws is remembered as null,
 * so the offer shows its fallback rather than retrying every render.
 */
export function thumbnailImage(key: string, build: () => string | null): string | null {
  const hit = images.get(key);
  if (hit) {
    touch(key, hit);
    return hit.uri;
  }
  let uri: string | null = null;
  try {
    uri = build();
  } catch {
    uri = null;
  }
  images.set(key, { uri, source: null });
  heldChars += uri?.length ?? 0;
  // The newest always stays, even alone over the budget: it is on screen.
  while (images.size > 1 && (images.size > MAX_THUMBNAILS || heldChars > MAX_THUMBNAIL_CHARS)) {
    drop(images.keys().next().value!);
  }
  return uri;
}

/**
 * A thumbnail already built for `key` (undefined when none is held): never
 * builds, so a row scrolled back into view shows its picture on its first
 * frame instead of waiting in the build queue.
 */
export function peekThumbnailImage(key: string): string | null | undefined {
  const hit = images.get(key);
  if (!hit) return undefined;
  touch(key, hit);
  return hit.uri;
}

/**
 * The Image source for `uri`, built for `key`: the same object every time
 * while the key holds that URI (no LRU touch, no string compare beyond
 * identity in practice). A URI no longer held gets a fresh object, which its
 * caller memoises.
 */
export function thumbnailSource(key: string, uri: string, width: number, height: number): ThumbnailSource {
  const held = images.get(key);
  if (held && held.uri === uri) {
    if (!held.source || held.source.width !== width || held.source.height !== height) held.source = Object.freeze({ uri, width, height });
    return held.source;
  }
  return Object.freeze({ uri, width, height });
}

/** URI text held now, in characters (tests and diagnostics). */
export function heldThumbnailChars(): number {
  return heldChars;
}

/** Forget every thumbnail (a replaced database, history, or saved pick). */
export function clearThumbnailImages(): void {
  images.clear();
  heldChars = 0;
}

// One thumbnail build per frame, so the offer sheet appears at once and fills
// in. S09 freeze 2: every job is independent. A job that throws, or whose
// thumbnail unmounted (its cancel removes it), never stalls the ones behind
// it: the pump always clears its timer and goes on while jobs remain.
const jobs: (() => void)[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
/** Milliseconds between thumbnail builds (about one frame). */
export const THUMBNAIL_JOB_GAP_MS = 16;

function pump(): void {
  timer = setTimeout(() => {
    timer = null;
    const job = jobs.shift();
    try {
      job?.();
    } catch {
      // A failed job already shows its fallback; the rest still run.
    } finally {
      if (jobs.length > 0 && timer === null) pump();
    }
  }, THUMBNAIL_JOB_GAP_MS);
}

/** Queue one thumbnail build; the returned function cancels it if it has not run. */
export function queueThumbnail(job: () => void): () => void {
  jobs.push(job);
  if (timer === null) pump();
  return () => {
    const at = jobs.indexOf(job);
    if (at >= 0) jobs.splice(at, 1);
  };
}

/** Jobs waiting to run (tests). */
export function pendingThumbnailJobs(): number {
  return jobs.length;
}

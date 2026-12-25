// tapestry-art S09 (surfaces) — offer thumbnails without a live GL surface.
//
// Each Skia <Canvas> is its own GL surface. With the journal cloth plus five
// thumbnail canvases mounted at once, the emulator's frames slowed to ~15 s
// apart. So a thumbnail is rasterised ONCE on a CPU surface (Skia.Surface.Make:
// no GL context, no window), encoded to a PNG data URI and shown by React
// Native's own <Image>. The picture drawn is the committed scene culled to the
// offer's crop (cropScene), the same commands the cloth draws.
//
// The URIs live only in this bounded in-memory map: nothing is ever written
// anywhere, and clearThumbnailImages() forgets them with the cloth's pictures.

/** The slice of React Native Skia used here (structural, so tests can stand in for it). */
export interface RasterSkia {
  Skia: { Surface: { Make(width: number, height: number): RasterSurface | null } };
  ImageFormat: { PNG: number };
}
interface RasterSurface {
  getCanvas(): {
    scale(sx: number, sy: number): void;
    translate(dx: number, dy: number): void;
    drawPicture(picture: never): void;
  };
  flush(): void;
  makeImageSnapshot(): { encodeToBase64(fmt?: number, quality?: number): string; dispose?(): void };
  dispose?(): void;
}

/** Device pixels are capped (2×: a 108-point thumbnail stays sharp) so five offers stay cheap to encode and hold. */
export const MAX_THUMBNAIL_PIXEL_RATIO = 2;

/**
 * Rasterise `picture` (recorded in logical 760 × 504 units) through the crop
 * [left, top, width, height] into a width × height point box at the device's
 * pixel ratio. Returns a PNG data URI, or null when there is nothing to draw
 * or the CPU surface can't be made.
 */
export function pictureToDataUri<P>(
  S: RasterSkia,
  picture: P,
  crop: readonly [number, number, number, number],
  width: number,
  height: number,
  pixelRatio = 1,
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
    canvas.scale(pw / cw, ph / ch);
    canvas.translate(-cx, -cy);
    canvas.drawPicture(picture as never);
    surface.flush();
    const image = surface.makeImageSnapshot();
    try {
      const base64 = image.encodeToBase64(S.ImageFormat.PNG, 100);
      return base64 ? `data:image/png;base64,${base64}` : null;
    } finally {
      image.dispose?.();
    }
  } finally {
    surface.dispose?.();
  }
}

/** The most offer thumbnails kept in memory, apart from the journal's pictures. */
export const MAX_THUMBNAILS = 8;
const images = new Map<string, string | null>();

/**
 * The thumbnail for `key`, built once and reused (least recently used first
 * to go). A build that throws is remembered as null, so the offer shows its
 * fallback rather than retrying every render.
 */
export function thumbnailImage(key: string, build: () => string | null): string | null {
  if (images.has(key)) {
    const hit = images.get(key)!;
    images.delete(key);
    images.set(key, hit);
    return hit;
  }
  let uri: string | null = null;
  try {
    uri = build();
  } catch {
    uri = null;
  }
  images.set(key, uri);
  while (images.size > MAX_THUMBNAILS) images.delete(images.keys().next().value!);
  return uri;
}

/**
 * A thumbnail already built for `key` (undefined when none is held): never
 * builds, so a row scrolled back into view shows its picture on its first
 * frame instead of waiting in the build queue.
 */
export function peekThumbnailImage(key: string): string | null | undefined {
  if (!images.has(key)) return undefined;
  const hit = images.get(key)!;
  images.delete(key);
  images.set(key, hit);
  return hit;
}

/** Forget every thumbnail (a replaced database, history, or saved pick). */
export function clearThumbnailImages(): void {
  images.clear();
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

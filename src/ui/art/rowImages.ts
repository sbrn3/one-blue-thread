// tapestry-art S14 fix 5 — My tapestries' row thumbnails as in-memory Skia images.
//
// S14 memory 3 (.device/s14/memory3.md): a row thumbnail shown through React
// Native's <Image> as a PNG data URI (~1.1 MB of base64) left a new native
// ASCII copy of the URI on every row mount: about 35 copies a scroll cycle,
// NatAlloc 520 → 1405 MB over 16 cycles, nothing released by leaving or by
// trim-memory. The JS cache was bounded; the copies were made natively per
// mount. So the list's rows no longer use strings at all: each drawn row's
// thumbnail is the CPU surface's snapshot (an SkImage: no encode, no string),
// held here and drawn by the row's own small Skia Canvas as one image draw.
//
// Bounded by the decoded bytes it holds (width × height × 4) and by count,
// least recently used first to go. An image is disposed when it leaves the
// cache (evicted, or cleared with the cloth's pictures on a replaced
// database, history or restore), but never while a mounted row still draws
// it: rows retain what they show, and a retired image is disposed only once
// nothing retains it, on a short sweep timer (never in the middle of a commit).
//
// Nothing here is ever written anywhere: the images live only in this map.

/** What is held: anything with an optional dispose (an SkImage on device, a stand-in in tests). */
export interface Disposable {
  dispose?(): void;
}

/** A held row image and its size in device pixels. One object per build: rows memoise on it. */
export interface RowImage<I extends Disposable = Disposable> {
  readonly image: I;
  readonly width: number;
  readonly height: number;
}

/** Decoded bytes held at most: about 34 full-width thumbnails at 2× (726 × 482 × 4 ≈ 1.4 MB). */
export const MAX_ROW_IMAGE_BYTES = 48 * 1024 * 1024;
/** The most row images held, whatever their size. */
export const MAX_ROW_IMAGES = 40;
/** Milliseconds after a retire or release before unretained images are disposed. */
export const ROW_IMAGE_SWEEP_MS = 500;

const held = new Map<string, RowImage | null>();
let heldBytes = 0;
/** How many mounted rows draw each image. */
const refs = new Map<Disposable, number>();
/** Images out of the cache, waiting for their last row to let go. */
const retired = new Set<Disposable>();
let sweepTimer: ReturnType<typeof setTimeout> | null = null;

const bytesOf = (r: RowImage | null) => (r ? r.width * r.height * 4 : 0);

function dispose(image: Disposable): void {
  try {
    image.dispose?.();
  } catch {
    // Already gone; nothing else to release.
  }
}

function scheduleSweep(): void {
  if (sweepTimer !== null || retired.size === 0) return;
  sweepTimer = setTimeout(() => {
    sweepTimer = null;
    sweepRowImages();
  }, ROW_IMAGE_SWEEP_MS);
}

/** Dispose every retired image no row retains (also run by the sweep timer). */
export function sweepRowImages(): void {
  if (sweepTimer !== null) {
    clearTimeout(sweepTimer);
    sweepTimer = null;
  }
  for (const image of [...retired]) {
    if ((refs.get(image) ?? 0) > 0) continue;
    retired.delete(image);
    dispose(image);
  }
}

function retire(r: RowImage | null): void {
  if (!r) return;
  retired.add(r.image);
  scheduleSweep();
}

function drop(key: string): void {
  if (!held.has(key)) return;
  const r = held.get(key) ?? null;
  held.delete(key);
  heldBytes -= bytesOf(r);
  retire(r);
}

/**
 * The row image for `key`, built once and reused while held. A build that
 * throws or returns null is remembered as null (the row's fallback), so it
 * is not retried every render. The newest always stays, even alone over the
 * budget: it is about to be on screen.
 */
export function rowImage<I extends Disposable>(key: string, build: () => RowImage<I> | null): RowImage<I> | null {
  if (held.has(key)) {
    const hit = held.get(key) ?? null;
    held.delete(key);
    held.set(key, hit);
    return hit as RowImage<I> | null;
  }
  let made: RowImage<I> | null = null;
  try {
    made = build();
  } catch {
    made = null;
  }
  held.set(key, made);
  heldBytes += bytesOf(made);
  while (held.size > 1 && (held.size > MAX_ROW_IMAGES || heldBytes > MAX_ROW_IMAGE_BYTES)) drop(held.keys().next().value!);
  return made;
}

/** The row image held for `key` (undefined when none): never builds, so a row scrolled back shows at once. */
export function peekRowImage<I extends Disposable>(key: string): RowImage<I> | null | undefined {
  if (!held.has(key)) return undefined;
  const hit = held.get(key) ?? null;
  held.delete(key);
  held.set(key, hit);
  return hit as RowImage<I> | null;
}

/**
 * A mounted row draws `r`: it is not disposed, even out of the cache, until
 * the returned release runs (once; later calls do nothing).
 */
export function retainRowImage(r: RowImage): () => void {
  const image = r.image;
  refs.set(image, (refs.get(image) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const n = (refs.get(image) ?? 1) - 1;
    if (n > 0) refs.set(image, n);
    else refs.delete(image);
    if (n <= 0 && retired.has(image)) scheduleSweep();
  };
}

/** Forget every row image (a replaced database, history, restore or saved pick); retained ones go when released. */
export function clearRowImages(): void {
  for (const r of held.values()) retire(r);
  held.clear();
  heldBytes = 0;
}

/** Diagnostics and tests: bytes held, images held, retired images still waiting, rows retaining. */
export function rowImageStats(): { bytes: number; held: number; retired: number; retained: number } {
  let retained = 0;
  for (const n of refs.values()) retained += n;
  return { bytes: heldBytes, held: held.size, retired: retired.size, retained };
}

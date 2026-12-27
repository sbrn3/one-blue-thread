/**
 * seal-flow S03 — the held cloth as one image: the warm prior (the cloth as it
 * stood before today's seal) rasterised once while Read is idle, so a fresh
 * seal's journal shows its prior bands during the page slide with no live GL
 * surface (the canvas mounts only once the slide has settled).
 *
 * One slot, never more: a new key replaces the old image, and the caller
 * releases it when Read is left, when the warm key changes, or once the canvas
 * has taken over.
 */
export interface HeldClothImage {
  readonly uri: string;
  /** Points: the cloth slot's size (the image itself is at most its pixel size). */
  readonly width: number;
  readonly height: number;
}

let slot: { key: string; image: HeldClothImage } | null = null;

/** Holds the image built for `key` (replacing any other); a failed or empty build holds nothing. */
export function holdClothImage(key: string, build: () => HeldClothImage | null): HeldClothImage | null {
  if (slot?.key === key) return slot.image;
  slot = null;
  let image: HeldClothImage | null = null;
  try {
    image = build();
  } catch {
    image = null;
  }
  if (image) slot = { key, image };
  return image;
}

/** The image held for `key`, or null (never builds). */
export function peekHeldCloth(key: string | null | undefined): HeldClothImage | null {
  return key && slot?.key === key ? slot.image : null;
}

/** The key held now (tests and diagnostics). */
export function heldClothKey(): string | null {
  return slot?.key ?? null;
}

/** Drops the image (all of it, or only if it is still `key`'s). */
export function releaseHeldCloth(key?: string): void {
  if (key === undefined || slot?.key === key) slot = null;
}

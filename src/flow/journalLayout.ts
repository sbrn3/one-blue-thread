import { tokens } from '../ui/tokens';

/**
 * seal-flow S03 — the journal column's horizontal layout, in one place: the
 * zone's gutters and the cloth's bleed into them are these very values in
 * DismissalZone's styles, so the cloth width derived here (for the held image,
 * built before the journal ever lays out) is the width the column lays out.
 */
export const ZONE_GUTTER = tokens.reading.gutter;
export const CLOTH_BLEED = tokens.reading.gutter - 10;
/** The journal cloth's widest (plate E11: the whole hanging in a ~540 pt column on a wide window). */
export const CLOTH_MAX_WIDTH = 540;

/**
 * The journal cloth's width in points: the window, less Read's right inset
 * (Flow's container pads only the right), less the zone's two gutters, plus the
 * cloth's bleed on each side; capped at CLOTH_MAX_WIDTH, so its height
 * (width × H/W) always shows the whole hanging.
 */
export function journalClothWidth(windowWidth: number, rightInset: number): number {
  const column = windowWidth - rightInset - 2 * ZONE_GUTTER + 2 * CLOTH_BLEED;
  return Math.max(0, Math.min(CLOTH_MAX_WIDTH, column));
}

/**
 * seal-flow S04 (plate E10) — the verse offer's sheet width: the whole window on a
 * phone; on a wide window centred on the journal column, the cloth's 540 pt plus its
 * 10 pt margin each side (560 pt), the dim layer still covering the whole viewport.
 */
export function offerSheetWidth(windowWidth: number): number {
  return Math.max(0, Math.min(windowWidth, CLOTH_MAX_WIDTH + 2 * (ZONE_GUTTER - CLOTH_BLEED)));
}

/** The offer's thumbnail (104 × 74 at a 390 pt phone), grown with the sheet up to 156 pt wide (E10). */
export const OFFER_THUMB = { width: 104, height: 74, phone: 390, max: 156 } as const;
export function offerThumbSize(sheetWidth: number): { width: number; height: number } {
  const width = Math.round(Math.min(OFFER_THUMB.max, Math.max(OFFER_THUMB.width, (OFFER_THUMB.width * sheetWidth) / OFFER_THUMB.phone)));
  return { width, height: Math.round((width * OFFER_THUMB.height) / OFFER_THUMB.width) };
}

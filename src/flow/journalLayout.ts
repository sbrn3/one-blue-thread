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

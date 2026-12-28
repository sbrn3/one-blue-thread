/**
 * Whether today's Scripture is wholly on screen without scrolling — its
 * bottom edge (in scroll-content coordinates) within the first viewport.
 *
 * "Read to the end" is normally detected from scroll events, but a short
 * sitting on a tall screen never scrolls, so no event would ever fire and the
 * seal would stay locked. When this is true, Flow treats the reading as
 * started and its end as reached. Zero heights mean "not laid out yet".
 */
export function scriptureFitsOnScreen(scriptureBottom: number, viewportHeight: number): boolean {
  if (scriptureBottom <= 0 || viewportHeight <= 0) return false;
  return scriptureBottom <= viewportHeight;
}

export interface ReadingEndInput {
  /** The scroll offset. */
  offset: number;
  layoutHeight: number;
  contentHeight: number;
  /** Scripture's bottom edge in scroll-content coordinates (0: not laid out yet). */
  scriptureBottom: number;
  /** How much of the viewport's foot the docked verse sheet covers (study-notes S01). */
  coveredBottom: number;
  /** The room left for that sheet after the seal: never counted as reading. */
  spacerHeight: number;
  /** A full page over the reading: nothing behind it is seen. */
  blocked: boolean;
}

/**
 * The scroll_end share when this scroll shows the reading's end above any
 * docked sheet, else null. Never while a full page blocks the reading
 * (study-notes S01, proofreader F1). Runs in the scroll worklet.
 */
export function readingEndReached(i: ReadingEndInput): number | null {
  'worklet';
  if (i.blocked || i.scriptureBottom <= 0) return null;
  // A stale offset past content that has just shrunk (the spacer gone) sits at the new end.
  const offset = i.contentHeight > 0 ? Math.min(i.offset, Math.max(0, i.contentHeight - i.layoutHeight)) : i.offset;
  if (offset + i.layoutHeight - i.coveredBottom < i.scriptureBottom) return null;
  const scrollable = Math.max(1, i.contentHeight - i.spacerHeight - i.layoutHeight);
  return Math.min(1, offset / scrollable);
}

export interface SheetCoverInput {
  /** The docked sheet's height as last laid out. */
  laidOut: number;
  /** Its raised height: the one it is rising to, or the one it is falling from. */
  raised: number;
  /** True while it moves between low and raised. */
  moving: boolean;
}

/**
 * study-notes S02: how much of the viewport's foot the docked sheet covers, for
 * readingEndReached. At rest, its real height in that state (low 248, or raised).
 * While it moves either way it counts as raised, the larger, so an end it still
 * hides is never counted mid-move.
 */
export function sheetCover(i: SheetCoverInput): number {
  return i.moving ? Math.max(i.laidOut, i.raised) : i.laidOut;
}

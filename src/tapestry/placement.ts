// tapestry-art S07 — the placement rules (exec.md → Placement rules), as pure
// data: any pose descriptor offers finite candidate sites, earlier work holds
// its reservations, and the choice is the same every time for the same input.
// Nothing here reads the clock, the log, a renderer or Math.random(), and it
// never looks at later events: the caller hands in this panel's state through
// the seal on screen. S07 uses it for linen repairs; S09 for verse details.

/** An axis-aligned box in the fixed 760 × 504 logical grid. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Space already taken, breathing room included (a Placement's `reserved`), kept through every later pass. */
export interface Reservation {
  id: string;
  /** The reserved shape as boxes (a contour strip is a run of columns, not one rectangle). */
  boxes: readonly Box[];
  /**
   * S12: the saved verse a detail reservation holds (`book:chapter:verse`, from its pick event's
   * verse_first). Only a later choice of that same verse may deepen it in place.
   */
  verse?: string;
}

/** One finite site for one pose. */
export interface Candidate<T = unknown> {
  /** Stable: support id, pose id and sample index, for the final tie-break. */
  id: string;
  /** The subject's shape as one or more boxes; a long contour is cut into columns. */
  boxes: readonly Box[];
  /** The authored quality band: lower is better (primary pose, secure contact, clear space). */
  quality: number;
  data: T;
}

/** A still-unwoven subject of this panel (Room for later chapters): its finite viable sites. */
export interface FutureSubject {
  /** One chapter–motif pair, counted once. */
  id: string;
  sites: readonly Box[];
}

/** An immutable placement: the site, and the area it reserves with its breathing room. */
export interface Placement<T = unknown> {
  readonly id: string;
  /** The shape's overall bounds. */
  readonly box: Box;
  readonly boxes: readonly Box[];
  /** The shape grown by its breathing room: what later work must stay out of. */
  readonly reserved: readonly Box[];
  readonly data: T;
}

/** Breathing room around a subject: at least 6 logical units or 10% of its short side. */
export function breathing(box: Box): number {
  return Math.max(6, 0.1 * Math.min(box.x1 - box.x0, box.y1 - box.y0));
}

export function grow(box: Box, by: number): Box {
  return { x0: box.x0 - by, y0: box.y0 - by, x1: box.x1 + by, y1: box.y1 + by };
}

/** The bounds of several boxes. */
export function union(boxes: readonly Box[]): Box {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

const anyOverlap = (a: readonly Box[], b: readonly Box[]) => a.some((p) => b.some((q) => overlaps(p, q)));

/** Strict overlap: boxes that only touch don't collide. */
export function overlaps(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

/** A shape may not enter an earlier reservation (which already holds its breathing room). */
function blocked(boxes: readonly Box[], reservations: readonly Reservation[]): boolean {
  return reservations.some((r) => anyOverlap(boxes, r.boxes));
}

/** A shape's boxes grown by the breathing room of its whole extent. */
export function roomOf(boxes: readonly Box[]): Box[] {
  const by = breathing(union(boxes));
  return boxes.map((b) => grow(b, by));
}

/**
 * How many future subjects lose their last viable site if `box` is taken:
 * a preference between equally good sites, never a promise.
 */
export function futureCost(boxes: readonly Box[], reservations: readonly Reservation[], future: readonly FutureSubject[]): number {
  const room = roomOf(boxes);
  let lost = 0;
  for (const f of future) {
    const open = f.sites.filter((s) => !blocked([s], reservations));
    if (open.length === 0) continue; // already had no site: not this choice's cost
    if (open.every((s) => anyOverlap([s], room))) lost++;
  }
  return lost;
}

/**
 * Choose one candidate: reject any that crowds an earlier reservation, keep
 * the best quality band, break ties by the fewest future subjects left with
 * no site, then by stable id. Null when nothing fits: no shrinking, no random
 * retries, no substitute.
 */
export function choose<T>(
  candidates: readonly Candidate<T>[],
  reservations: readonly Reservation[],
  future: readonly FutureSubject[] = [],
): Placement<T> | null {
  const open = candidates.filter(
    (c) => c.boxes.length > 0 && c.boxes.every((b) => b.x1 > b.x0 && b.y1 > b.y0) && !blocked(c.boxes, reservations),
  );
  if (open.length === 0) return null;
  const best = Math.min(...open.map((c) => c.quality));
  const tied = open.filter((c) => c.quality === best);
  const scored = tied.map((c) => ({ c, cost: tied.length > 1 ? futureCost(c.boxes, reservations, future) : 0 }));
  scored.sort((a, b) => a.cost - b.cost || (a.c.id < b.c.id ? -1 : a.c.id > b.c.id ? 1 : 0));
  const pick = scored[0].c;
  return Object.freeze({
    id: pick.id,
    box: Object.freeze(union(pick.boxes)),
    boxes: Object.freeze(pick.boxes.map((b) => Object.freeze({ ...b }))),
    reserved: Object.freeze(roomOf(pick.boxes).map((b) => Object.freeze(b))),
    data: pick.data,
  });
}

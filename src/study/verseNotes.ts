import type { ResourceBlock, StudyReference, StudyResource, VerseLookup } from './types';

// study-notes S01: what the docked verse sheet shows, and in what order. Pure, so
// the suite runs it under node (test/verseNotes.test.ts). The sheet leads with the
// verse's own note; background articles and the wider passage's notes follow,
// labelled, and nothing is shown twice.

export interface SheetNotes {
  /** Study notes on exactly one target verse (a span-0 ref), in verse order. */
  own: StudyResource[];
  /** Theme notes and profiles ("Background: Living Water"). */
  background: StudyResource[];
  /** Every other study note, narrowest first, then in source order. Never repeats the lead. */
  passage: StudyResource[];
  /** What the sheet opens with: `own`, or the narrowest passage note when there is no own note. */
  lead: StudyResource[];
}

const point = (chapter: number, verse: number) => chapter * 1000 + verse;

function contains(ref: StudyReference, target: VerseLookup): boolean {
  if (ref.book !== target.book) return false;
  const p = point(target.chapter, target.verse);
  return p >= point(ref.startChapter, ref.startVerse) && p <= point(ref.endChapter, ref.endVerse);
}

function span(ref: StudyReference): number {
  return point(ref.endChapter, ref.endVerse) - point(ref.startChapter, ref.startVerse);
}

/** The refs a resource is found by: its versified lookup refs when it has them. */
export const lookupRefsOf = (r: Pick<StudyResource, 'refs' | 'lookupRefs'>): StudyReference[] => r.lookupRefs ?? r.refs;

/** The index of the first target verse this resource's span-0 ref sits on, or -1. */
function ownIndex(r: StudyResource, verses: VerseLookup[]): number {
  if (r.type !== 'StudyNote') return -1;
  const refs = lookupRefsOf(r).filter((ref) => span(ref) === 0);
  return verses.findIndex((v) => refs.some((ref) => contains(ref, v)));
}

/** The narrowest of a resource's refs that covers a target verse (any ref when none does). */
function narrowest(r: StudyResource, verses: VerseLookup[]): number {
  const refs = lookupRefsOf(r);
  const covering = refs.filter((ref) => verses.some((v) => contains(ref, v)));
  const pool = covering.length ? covering : refs;
  return pool.length ? Math.min(...pool.map(span)) : Number.MAX_SAFE_INTEGER;
}

/**
 * The sheet's notes for one verse or a selected range (`verses`, in verse
 * order). `resources` may hold each verse's lookup results one after another:
 * they are merged by id.
 */
export function sheetNotes(resources: readonly StudyResource[], verses: readonly VerseLookup[]): SheetNotes {
  const targets = [...verses];
  const seen = new Set<string>();
  const unique: StudyResource[] = [];
  for (const r of resources) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    unique.push(r);
  }
  const own = unique
    .map((r) => ({ r, at: ownIndex(r, targets) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at || a.r.sourceOrder - b.r.sourceOrder)
    .map((x) => x.r);
  const ownIds = new Set(own.map((r) => r.id));
  const background = unique.filter((r) => r.type === 'ThemeNote' || r.type === 'Profile');
  let passage = unique
    .filter((r) => r.type === 'StudyNote' && !ownIds.has(r.id))
    .sort((a, b) => narrowest(a, targets) - narrowest(b, targets) || a.sourceOrder - b.sourceOrder);
  let lead = own;
  if (lead.length === 0 && passage.length > 0) {
    lead = [passage[0]];
    passage = passage.slice(1);
  }
  return { own, background, passage, lead };
}

/** Whether any study note (own or passage) covers this verse, from its lookup results. */
export function hasStudyNote(resources: readonly StudyResource[]): boolean {
  return resources.some((r) => r.type === 'StudyNote');
}

/**
 * The next verse after `from`, in reading order (`verses`, which may run across
 * a merged portion's chapters), that has a note; null at the end of the reading
 * or when none follows.
 */
export function nextNoted(
  from: VerseLookup,
  verses: readonly VerseLookup[],
  hasNote: (verse: VerseLookup) => boolean,
): VerseLookup | null {
  const at = verses.findIndex((v) => v.book === from.book && v.chapter === from.chapter && v.verse === from.verse);
  if (at < 0) return null;
  for (let i = at + 1; i < verses.length; i++) if (hasNote(verses[i])) return verses[i];
  return null;
}

/** "4:4–6" for one chapter, "4:43–5:2" across two: a passage note's label after "This passage ·". */
export function passageLabel(ref: StudyReference): string {
  if (ref.startChapter === ref.endChapter) {
    return ref.startVerse === ref.endVerse ? `${ref.startChapter}:${ref.startVerse}` : `${ref.startChapter}:${ref.startVerse}–${ref.endVerse}`;
  }
  return `${ref.startChapter}:${ref.startVerse}–${ref.endChapter}:${ref.endVerse}`;
}

/** The verse a note of `own` belongs to, for a range's "Verse 10" label. */
export function ownVerse(r: StudyResource, verses: readonly VerseLookup[]): VerseLookup | null {
  const at = ownIndex(r, [...verses]);
  return at >= 0 ? verses[at] : null;
}

/** The ref a note is labelled by: the narrowest one covering a target verse. */
export function labelRef(r: StudyResource, verses: readonly VerseLookup[]): StudyReference | null {
  const refs = lookupRefsOf(r);
  const covering = refs.filter((ref) => verses.some((v) => contains(ref, v)));
  const pool = covering.length ? covering : refs;
  if (!pool.length) return null;
  return pool.reduce((best, ref) => (span(ref) < span(best) ? ref : best));
}

const dashless = (s: string) => s.replace(/[–—]/g, '-').replace(/\s+/g, '');

/** "4:9", "4:1-42", "4:43-5:2": a ref's chapter:verse form, as the notes print it. */
function printedRange(ref: StudyReference): string {
  if (ref.startChapter === ref.endChapter) {
    return ref.startVerse === ref.endVerse ? `${ref.startChapter}:${ref.startVerse}` : `${ref.startChapter}:${ref.startVerse}-${ref.endVerse}`;
  }
  return `${ref.startChapter}:${ref.startVerse}-${ref.endChapter}:${ref.endVerse}`;
}

/** Whether a leading reference only repeats the note's own range ("4:9 The woman…"). */
function echoesOwnRange(r: StudyResource, part: { v: string; r: string }): boolean {
  if (r.id === `${r.type}:${part.r}`) return true;
  const printed = dashless(part.v);
  return r.refs.some((ref) => dashless(printedRange(ref)) === printed);
}

/**
 * study-notes S01 (device check A01, A04): a note's body as the sheet shows it.
 * A study note's text opens with its own range ("4:1-42 At a historic well…"),
 * which the kicker already says; a background article opens with a heading that
 * repeats its title. Both are dropped; nothing else changes.
 */
export function noteBody(r: StudyResource): ResourceBlock[] {
  const [first, ...rest] = r.content;
  if (!first) return r.content;
  if (first.t === 'h' && r.type !== 'StudyNote' && first.c.length === 1 && typeof first.c[0] === 'string' && first.c[0].trim() === r.title.trim()) {
    return rest;
  }
  const lead = first.c[0];
  if (first.t !== 'p' || !lead || typeof lead === 'string' || lead.t !== 'ref' || !echoesOwnRange(r, lead)) return r.content;
  const after = first.c.slice(1);
  if (typeof after[0] === 'string') after[0] = after[0].replace(/^\s+/, '');
  if (after[0] === '') after.shift();
  return after.length ? [{ ...first, c: after }, ...rest] : rest;
}

/**
 * study-notes S02: the index of the verse at `y` (scroll-content coordinates):
 * the last verse whose top is at or above it, so a gap between verses still
 * answers for the verse above. Clamped to the first verse above the reading and
 * to the last past it; -1 with no boxes. A binary search, as readingPlace's
 * anchorAt. Runs on the UI thread, once per scroll frame.
 */
export function verseIndexAt(boxes: readonly { y: number }[], y: number): number {
  'worklet';
  const n = boxes.length;
  if (n === 0) return -1;
  if (y < boxes[0].y) return 0;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (boxes[mid].y <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

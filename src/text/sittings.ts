import { resolveChapter, type ChapterResult, type ChapterSource, type TextProvider, type Verse } from './provider';

// §04 — chapters over the threshold (default 40 verses) split into
// sittings: "Psalm 119 · sitting 2 of 4". Computed at book-selection
// time and stored; the reader never has to decide.

export type Sitting = Verse[];

const SEARCH_RADIUS = 6; // how far a cut may slide to land on a paragraph start

/** The reader's sitting length (match-the-mockup S01), stored as meta.sitting_length. */
export type SittingLength = 'short' | 'standard' | 'long' | 'whole';

/** About how many verses a sitting holds; `whole` never splits. */
export const SITTING_SIZES: Record<SittingLength, number> = { short: 20, standard: 40, long: 60, whole: Infinity };

export const SITTING_LENGTH_LABELS: Record<SittingLength, { title: string; detail: string }> = {
  short: { title: 'Short', detail: 'About 20 verses' },
  standard: { title: 'Standard', detail: 'About 40 verses' },
  long: { title: 'Long', detail: 'About 60 verses' },
  whole: { title: 'Whole chapter', detail: 'Never split' },
};

/** Absent or unknown means standard. */
export function parseSittingLength(raw: string | null | undefined): SittingLength {
  return raw === 'short' || raw === 'standard' || raw === 'long' || raw === 'whole' ? raw : 'standard';
}

/**
 * §13.4/§16.5 — balanced, not 40/40/40/40/16 (176 → 5 sittings), and
 * cuts land on paragraph boundaries when one is nearby: never split
 * mid-thought. The no-split threshold is `target * 1.5`, not `target`
 * itself — a 41-verse chapter against a 40-verse target shouldn't
 * produce a near-useless 21/20 split.
 */
export function splitSittings(verses: Verse[], target = 40): Sitting[] {
  // "Whole chapter" is a real choice, checked before the unusable-target guard.
  if (target === Infinity) return verses.length > 0 ? [verses] : [];
  // A target of 0 (or NaN/negative) makes n below Infinity, and the cut loop
  // then never terminates - it allocates until the device gives out. Because
  // the app has already rendered by then, this presents as a hang, not a
  // crash. Treat any unusable target as the default rather than trust it.
  const safeTarget = Number.isFinite(target) && target > 0 ? target : 40;
  if (verses.length <= safeTarget * 1.5) return [verses];

  const n = Math.ceil(verses.length / safeTarget);
  const size = Math.ceil(verses.length / n);

  const cuts: number[] = [];
  let prev = 0;
  for (let i = 1; i < n; i++) {
    const ideal = Math.min(i * size, verses.length - 1);
    cuts.push(nearestParagraphCut(verses, ideal, prev + 1));
    prev = cuts[cuts.length - 1];
  }

  const out: Sitting[] = [];
  let start = 0;
  for (const cut of [...cuts, verses.length]) {
    out.push(verses.slice(start, cut));
    start = cut;
  }
  return out.filter((s) => s.length > 0);
}

/** Index to cut BEFORE — the verse at the returned index starts the next sitting. */
function nearestParagraphCut(verses: Verse[], ideal: number, min: number): number {
  let best = ideal;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let d = 0; d <= SEARCH_RADIUS; d++) {
    for (const idx of [ideal - d, ideal + d]) {
      if (idx <= min - 1 || idx >= verses.length) continue;
      if (verses[idx].paragraphStart && d < bestDist) {
        best = idx;
        bestDist = d;
      }
    }
    if (bestDist <= d) break;
  }
  return Math.max(best, min);
}

/** `verses` cut into `k` balanced, non-empty slices (k ≤ verses.length). */
function balancedSlices(verses: Verse[], k: number): Sitting[] {
  const out: Sitting[] = [];
  let start = 0;
  for (let i = 0; i < k; i++) {
    const end = Math.round(((i + 1) * verses.length) / k);
    out.push(verses.slice(start, end));
    start = end;
  }
  return out.filter((x) => x.length > 0);
}

/** Index of verse number `n` in `verses`, clamped into the chapter. */
function indexOfVerse(verses: Verse[], n: number): number {
  const i = verses.findIndex((v) => v.verse >= n);
  return i < 0 ? verses.length - 1 : i;
}

/**
 * match-the-mockup S01 — today's chapter laid out around the reader's place.
 * The verses before `fromVerse` are the `done` sittings, re-cut into balanced
 * slices; the current sitting starts at `fromVerse` and runs to `sealedTo`
 * when given (a sealed day keeps its exact range), else it is the first part of
 * the unread rest split at `size`. No verse is ever lost or repeated.
 */
export function layoutChapter(
  verses: Verse[],
  size: number,
  done: number,
  fromVerse: number,
  sealedTo?: number,
): { sittings: Sitting[]; index: number } {
  if (verses.length === 0) return { sittings: [], index: 0 };
  const from = indexOfVerse(verses, fromVerse);
  const prefix = verses.slice(0, from);
  const safeDone = Number.isInteger(done) && done > 0 ? done : 0;
  // A prefix is never dropped, even if nothing was counted done.
  const k = prefix.length === 0 ? 0 : Math.max(1, Math.min(safeDone, prefix.length));
  const before = balancedSlices(prefix, k);

  let after: Sitting[];
  if (sealedTo !== undefined && Number.isFinite(sealedTo)) {
    const end = Math.max(from, verses.findLastIndex((v) => v.verse <= sealedTo));
    after = [verses.slice(from, end + 1), ...splitSittings(verses.slice(end + 1), size)];
  } else {
    after = splitSittings(verses.slice(from), size);
  }
  return { sittings: [...before, ...after], index: before.length };
}

/**
 * The legacy upgrade rule: an install with no recorded verse resumes after the
 * last verse its latest seal of this chapter covered, or null if that is not a
 * verse of the chapter (then the caller restarts: re-reading is the safe failure).
 */
export function legacyPosition(lastSeal: { verse_last?: number | null } | null, verses: Verse[]): number | null {
  const last = lastSeal?.verse_last;
  if (typeof last !== 'number' || !Number.isInteger(last)) return null;
  return verses.some((v) => v.verse === last + 1) ? last + 1 : null;
}

export interface DailyPortion {
  sittings: Sitting[];
  /** WEB-canon chapter numbers included, in order — length 1 unless a merge occurred. */
  chapters: number[];
  /** Source and notice of each chapter, parallel to `chapters`. A merged portion may mix sources. */
  chapterSources: ChapterSource[];
}

/** Source of the chapter a portion verse came from; Verse itself carries no source. */
export function sourceOfVerse(portion: Pick<DailyPortion, 'chapterSources'>, verse: Verse): ChapterSource | null {
  return portion.chapterSources.find((s) => s.chapter === verse.chapter) ?? null;
}

function sourceOf(r: ChapterResult): ChapterSource {
  return { chapter: r.chapter, source: r.source, attribution: r.attribution };
}

/**
 * Today's chapter, whole, as one sitting. Short chapters are read alone and
 * never merge forward (match-the-mockup S01); the session lays the chapter out
 * into sittings at the reader's length with `layoutChapter`.
 */
export async function buildDailyPortion(text: TextProvider, book: string, chapter: number): Promise<DailyPortion> {
  const head = await resolveChapter(text, book, chapter);
  return { sittings: [head.verses], chapters: [chapter], chapterSources: [sourceOf(head)] };
}

import { chapterBookName } from '../text/canon';
import type { Sitting } from '../text/sittings';

// How a reading is named on Read and in the journal. Pure, so it is tested.

/**
 * How many sittings the chapter really has. A sealed day is laid out around
 * the exact range it sealed, and the layout can leave an empty sitting after a
 * range that reached the chapter's end: nothing is left to read there, so it
 * is not a sitting ("James 5", never "James 5 · sitting 1 of 2").
 */
export function sittingCount(sittings: readonly Sitting[]): number {
  return sittings.filter((s) => s.length > 0).length;
}

/** The journal's title: "James 5", "Psalm 119 · sitting 2 of 4", or a merged "Genesis 1–2". */
export function readingTitle(r: {
  book: string;
  chapter: number;
  portionChapters: readonly number[];
  sittings: readonly Sitting[];
  sittingIndex: number;
}): string {
  const name = chapterBookName(r.book);
  const chapters = r.portionChapters;
  if (chapters.length > 1) return `${name} ${chapters[0]}–${chapters[chapters.length - 1]}`;
  const total = sittingCount(r.sittings);
  return total > 1 ? `${name} ${r.chapter} · sitting ${r.sittingIndex + 1} of ${total}` : `${name} ${r.chapter}`;
}

/**
 * The edition mockup's chapterLine rule (docs/plans/interface-audit/edition,
 * plate screen-read-e): a long name stands small over "Chapter 12" instead of
 * sharing the line with its numeral ("James 5", "Psalm 119").
 */
export function stacksTitle(name: string, chapter: number): boolean {
  return name.length > 6 || name.length + String(chapter).length > 8;
}

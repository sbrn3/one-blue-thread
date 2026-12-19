import { bookName, verseReference } from '../text/canon';
import type { StudyReference, StudyResource } from './types';

// Human names for what the study pages show (edition-fidelity F4). The
// Tyndale notes are titled by OSIS id ("Ps.23.2", "Ps.20.1-24.10"); the
// reader sees references as the reader names them.

/**
 * "Psalm 23:2", "Psalm 23:1–3" within one chapter; across chapters the book
 * keeps its own name: "Psalms 20–24" from a chapter's start, else
 * "Psalms 20:5–21:3".
 */
export function studyReferenceLabel(r: StudyReference): string {
  if (r.startChapter === r.endChapter) return verseReference(r.book, r.startChapter, r.startVerse, r.endVerse);
  if (r.startVerse <= 1) return `${bookName(r.book)} ${r.startChapter}–${r.endChapter}`;
  return `${bookName(r.book)} ${r.startChapter}:${r.startVerse}–${r.endChapter}:${r.endVerse}`;
}

/** A resource's title as a reader reads it: a study note by the passage it covers, the rest by their own titles. */
export function resourceTitle(r: Pick<StudyResource, 'type' | 'title' | 'refs'>): string {
  if (r.type === 'StudyNote' && r.refs.length > 0) return studyReferenceLabel(r.refs[0]);
  return r.title;
}

const SOURCE_LINE: Record<string, string> = {
  WEB: 'World English Bible · Public domain',
  NIV: 'New International Version',
  ESV: 'English Standard Version',
};

/** The line under a quoted verse ("World English Bible · Public domain"), or null for a source with no name. */
export function sourceLine(source: string | null | undefined): string | null {
  return source ? (SOURCE_LINE[source] ?? null) : null;
}

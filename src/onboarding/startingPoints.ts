import { findReferences, referenceLabel } from '../library/search';
import { bundledChapterCount, bundledPassage } from '../text';
import { CANON } from '../text/canon';

// edition-fidelity F3 — what "Choose a book" lists. With nothing typed, the
// canon in order, each book that opens offline with its chapter count. A typed
// name or reference resolves through the Library's own reference search, so
// "jo" lists the books it could be and "Mark 4:39" the one passage, whose
// chapter becomes the starting chapter.

export interface StartingPoint {
  key: string;
  book: string;
  /** The starting chapter a tap preselects. */
  chapter: number;
  title: string;
  detail: string;
}

const chaptersLine = (n: number) => `${n} ${n === 1 ? 'chapter' : 'chapters'}`;

function verseText(book: string, chapter: number, verse: number, verseEnd: number | null): string | null {
  try {
    const rows = bundledPassage(book, chapter, verse, verseEnd ?? verse);
    return rows.map((r) => r.text).join(' ') || null;
  } catch {
    return null;
  }
}

export function startingPoints(query: string): StartingPoint[] {
  const bookRow = (book: string): StartingPoint | null => {
    const n = bundledChapterCount(book);
    const name = CANON.find((b) => b.id === book)?.name ?? book;
    return n > 0 ? { key: book, book, chapter: 1, title: name, detail: chaptersLine(n) } : null;
  };
  if (!query.trim()) return CANON.map((b) => bookRow(b.id)).filter((p): p is StartingPoint => p !== null);
  return findReferences(query)
    .map((r): StartingPoint | null => {
      if (r.kind === 'book') return bookRow(r.book);
      const detail = (r.verse !== null && verseText(r.book, r.chapter, r.verse, r.verseEnd)) || 'World English Bible';
      return { key: `${r.book}:${r.chapter}:${r.verse ?? ''}`, book: r.book, chapter: r.chapter, title: referenceLabel(r), detail };
    })
    .filter((p): p is StartingPoint => p !== null);
}

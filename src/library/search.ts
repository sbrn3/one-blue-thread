import { getHeadnote } from '../headnote';
import type { HistoryEntry } from '../knot/history';
import type { SqlDb } from '../log/db';
import { bundledChapterCount, bundledPassage } from '../text';
import { bookName, CANON, chapterBookName, nextBook, verseReference } from '../text/canon';
import { headnoteRange } from '../headnote';
import { listEntries, type EntryCursor, type LibraryEntry } from './entries';

// interface-audit S13 — the Library's search and ordering. A query resolves
// against CANON and the bundled WEB indexes (chapter counts, verse bounds)
// only: it never scans Bible text and never fetches a licensed chapter. The
// reader's own notes and bookmarks are searched locally, through listEntries.

const ALIASES: Record<string, string[]> = {
  psalms: ['psalm', 'ps', 'pss'],
  songofsolomon: ['songofsongs', 'song', 'canticles'],
  revelation: ['revelations', 'rev'],
  ecclesiastes: ['qoheleth'],
};

const ORDINALS: [RegExp, string][] = [
  [/^(?:iii|third|3rd)\s+/, '3 '],
  [/^(?:ii|second|2nd)\s+/, '2 '],
  [/^(?:i|first|1st)\s+/, '1 '],
];

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Every exact key a book answers to: its id, name, USFM code and aliases. */
const KEYS: Map<string, string> = (() => {
  const m = new Map<string, string>();
  for (const b of CANON) for (const k of [b.id, b.name, b.usfm, ...(ALIASES[b.id] ?? [])]) m.set(key(k), b.id);
  return m;
})();

const IDS = new Set(CANON.map((b) => b.id));

function normalise(query: string): string {
  let q = query.toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  for (const [pattern, to] of ORDINALS) q = q.replace(pattern, to);
  return q;
}

/** The book a name means exactly ("Psalm", "1 John", "First John", "JHN"), or null. */
export function resolveBook(name: string): string | null {
  return KEYS.get(key(normalise(name))) ?? null;
}

/** Books a (partial) name could mean, in canonical order: one book for an exact name. */
function matchBooks(part: string): string[] {
  const exact = resolveBook(part);
  if (exact) return [exact];
  const k = key(normalise(part));
  if (!k) return [];
  const prefixed = new Set<string>();
  for (const [alias, id] of KEYS) if (alias.startsWith(k)) prefixed.add(id);
  return CANON.filter((b) => prefixed.has(b.id) || key(b.name).includes(k)).map((b) => b.id);
}

export type ReferenceResult =
  | { kind: 'book'; book: string }
  | { kind: 'chapter'; book: string; chapter: number; verse: number | null; verseEnd: number | null };

function versesExist(book: string, chapter: number, from: number, to: number): boolean {
  try {
    bundledPassage(book, chapter, from, to);
    return true;
  } catch {
    return false;
  }
}

/**
 * Books and references a query names: "jo" lists the books it could be,
 * "Psalm 23", "1 John 3" or "John 3:16-18" the one passage. A chapter or
 * verse outside the bundled bounds gives nothing.
 */
export function findReferences(query: string): ReferenceResult[] {
  const q = normalise(query);
  if (!q) return [];
  const m = q.match(/^(.*?)\s*(\d+)(?:\s*[:.]\s*(\d+)(?:\s*-\s*(\d+))?)?$/);
  if (!m) return matchBooks(q).map((book) => ({ kind: 'book', book }));
  const chapter = Number(m[2]);
  const verse = m[3] ? Number(m[3]) : null;
  const verseEnd = m[4] ? Number(m[4]) : null;
  const out: ReferenceResult[] = [];
  for (const book of matchBooks(m[1])) {
    if (chapter < 1 || chapter > bundledChapterCount(book)) continue;
    if (verse !== null && !versesExist(book, chapter, verse, verseEnd ?? verse)) continue;
    out.push({ kind: 'chapter', book, chapter, verse, verseEnd });
  }
  return out;
}

/** "Psalm 23:1–3", "John 3", "Psalms": a single psalm is named in the singular. */
export function referenceLabel(r: { book: string; chapter?: number | null; verse?: number | null; verseEnd?: number | null }): string {
  if (r.chapter == null) return bookName(r.book);
  if (r.verse == null) return `${chapterBookName(r.book)} ${r.chapter}`;
  return verseReference(r.book, r.chapter, r.verse, r.verseEnd ?? r.verse);
}

/** An entry's reference, with the book. */
export function entryLabel(e: Pick<LibraryEntry, 'book' | 'chapter' | 'chapterEnd' | 'verseStart' | 'verseEnd'>): string {
  if (e.book === 'psalms' && (e.chapterEnd == null || e.chapterEnd === e.chapter)) {
    return referenceLabel({ book: e.book, chapter: e.chapter, verse: e.verseStart, verseEnd: e.verseEnd });
  }
  return `${bookName(e.book)} ${headnoteRange(e)}`;
}

/**
 * The reader's notes, headnotes and bookmarks that match a query by their
 * words or their reference, newest first, at most `limit`.
 */
export function findEntries(db: SqlDb, query: string, limit = 50): LibraryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const passages = findReferences(query).filter((r) => r.kind === 'chapter');
  const matches = (e: LibraryEntry) =>
    (e.text ?? '').toLowerCase().includes(q) ||
    entryLabel(e).toLowerCase().includes(q) ||
    passages.some((r) => r.book === e.book && r.chapter >= e.chapter && r.chapter <= (e.chapterEnd ?? e.chapter));
  const found: LibraryEntry[] = [];
  let after: EntryCursor | undefined;
  for (;;) {
    const page = listEntries(db, { limit: 200, after });
    for (const e of page.entries) {
      if (matches(e)) found.push(e);
      if (found.length >= limit) return found;
    }
    if (!page.next) return found;
    after = page.next;
  }
}

/** The shelf's order: the current book, then recent books, then the rest of the canon. */
export function orderBooks(current: string | null, recent: readonly string[]): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  for (const id of [current, ...recent, ...CANON.map((b) => b.id)]) {
    if (!id || !IDS.has(id) || seen.has(id)) continue; // stale history names no book
    seen.add(id);
    order.push(id);
  }
  return order;
}

/** Books with a sealed day, most recently sealed first. */
export function recentBooks(db: SqlDb): string[] {
  return db
    .all<{ book: string }>(
      `SELECT book, MAX(local_date) AS last FROM days WHERE sealed = 1 AND book IS NOT NULL GROUP BY book ORDER BY last DESC`,
    )
    .map((r) => r.book);
}

/** Books the log says were finished. Only an actual book_finish counts, never a tally of chapters. */
export function finishedBooks(db: SqlDb): Set<string> {
  return new Set(
    db.all<{ book: string }>(`SELECT DISTINCT book FROM events WHERE type = 'book_finish' AND book IS NOT NULL`).map((r) => r.book),
  );
}

/**
 * The chapter a switch to `book` starts at (change-book S01): the one after
 * its last sealed chapter, read from the log alone. Never read, or finished
 * since its last seal, starts at 1; a last seal on the final chapter with no
 * finish stays on that chapter.
 */
export function resumeChapter(db: SqlDb, book: string): number {
  const row = db.get<{ seal_id: number | null; chapter: number | null; finish_id: number | null }>(
    `SELECT
       (SELECT id FROM events WHERE type = 'seal' AND book = ? AND chapter IS NOT NULL ORDER BY id DESC LIMIT 1) AS seal_id,
       (SELECT chapter FROM events WHERE type = 'seal' AND book = ? AND chapter IS NOT NULL ORDER BY id DESC LIMIT 1) AS chapter,
       (SELECT id FROM events WHERE type = 'book_finish' AND book = ? ORDER BY id DESC LIMIT 1) AS finish_id`,
    [book, book, book],
  );
  if (!row || row.seal_id == null || row.chapter == null) return 1;
  if (row.finish_id != null && row.finish_id > row.seal_id) return 1;
  const count = bundledChapterCount(book);
  return Math.max(1, Math.min(row.chapter + 1, count));
}

// ── Intents ──────────────────────────────────────────────────────────────

export interface Place {
  book: string;
  chapter: number;
}

/**
 * What opening a chapter means. The reader's saved anchor resumes the reading
 * on Read; any other chapter browses, apart from the reading: a browse never
 * loads the session and never seals.
 */
export type ChapterIntent = { kind: 'resume' } | { kind: 'browse'; book: string; chapter: number; verse: number | null };

export function chapterIntent(target: Place & { verse?: number | null }, place: Place | null): ChapterIntent {
  if (place && target.book === place.book && target.chapter === place.chapter) return { kind: 'resume' };
  return { kind: 'browse', book: target.book, chapter: target.chapter, verse: target.verse ?? null };
}

/**
 * A chapter page in the Library stack: a sealed day from history (whose
 * matching headnote may be edited there), or a chapter browsed (which edits nothing).
 */
export type ChapterFrame =
  | { mode: 'history'; localDate: string }
  | { mode: 'browse'; book: string; chapter: number; verse: number | null };

export function chapterFrameId(f: ChapterFrame): string {
  return f.mode === 'history' ? `history:${f.localDate}` : `browse:${f.book}:${f.chapter}${f.verse != null ? `:${f.verse}` : ''}`;
}

/** The frame an id names, or null for one that is malformed, stale or out of bounds. */
export function parseChapterFrame(id: string): ChapterFrame | null {
  const parts = id.split(':');
  if (parts[0] === 'history' && parts.length === 2 && /^\d{4}-\d{2}-\d{2}$/.test(parts[1])) {
    return { mode: 'history', localDate: parts[1] };
  }
  if (parts[0] !== 'browse' || parts.length < 3 || parts.length > 4) return null;
  const [, book, c, v] = parts;
  const chapter = Number(c);
  const verse = v === undefined ? null : Number(v);
  if (!IDS.has(book) || !Number.isInteger(chapter) || chapter < 1 || chapter > bundledChapterCount(book)) return null;
  if (verse !== null && (!Number.isInteger(verse) || !versesExist(book, chapter, verse, verse))) return null;
  return { mode: 'browse', book, chapter, verse };
}

/** A sealed day as history shows it, with its headnote's verses; null once the day is gone. */
export function historyEntry(db: SqlDb, localDate: string): HistoryEntry | null {
  const day = db.get<HistoryEntry>(
    `SELECT local_date, book, chapter, sitting FROM days WHERE local_date = ? AND sealed = 1 AND book IS NOT NULL`,
    [localDate],
  );
  const h = getHeadnote(db, localDate);
  const base: HistoryEntry | null = day ?? (h ? { local_date: h.localDate, book: h.book, chapter: h.chapter, sitting: null } : null);
  if (!base) return null;
  const highlight =
    h && h.book === base.book && h.chapter === base.chapter && h.verseStart != null && h.verseEnd != null
      ? { start: h.verseStart, end: h.verseEnd }
      : undefined;
  return highlight ? { ...base, highlight } : base;
}

/** The chapter after this one, running on into the next book; null after Revelation 22. */
export function nextChapter(book: string, chapter: number): Place | null {
  if (chapter < bundledChapterCount(book)) return { book, chapter: chapter + 1 };
  const next = nextBook(book);
  return next ? { book: next.id, chapter: 1 } : null;
}

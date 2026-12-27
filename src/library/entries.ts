import { MAX_HEADNOTE, saveHeadnote, type SealRef } from '../headnote';
import type { SqlDb } from '../log/db';
import { CANON } from '../text/canon';

// interface-audit S12 — the reader's own entries beside the daily headnote:
// bookmarks (a reference, nothing more) and passage notes (a reference and
// the reader's words). Both live in their own V15 tables with their own ids,
// apart from v14's headnotes, which stay one per sealed day. Nothing here
// writes to `events`: a bookmark or a note is never a seal or an E4 mark.
// The Library reads all three through listEntries, by kind and id.

/** A canonical, single-chapter reference. */
export interface EntryRef {
  book: string;
  chapter: number;
  verseStart: number;
  verseEnd: number;
}

export interface Bookmark extends EntryRef {
  id: number;
  createdAt: number;
  updatedAt: number;
}

export interface PassageNote extends EntryRef {
  id: number;
  text: string;
  createdAt: number;
  updatedAt: number;
}

const BOOKS = new Set(CANON.map((b) => b.id));
const whole = (n: number) => Number.isInteger(n) && n >= 1;

/** A canonical book id, a chapter and an ordered verse range, or null. */
export function canonicalRef(r: EntryRef): EntryRef | null {
  if (!BOOKS.has(r.book) || !whole(r.chapter) || !whole(r.verseStart) || !whole(r.verseEnd) || r.verseEnd < r.verseStart) return null;
  return { book: r.book, chapter: r.chapter, verseStart: r.verseStart, verseEnd: r.verseEnd };
}

interface RangeRow {
  id: number;
  book: string;
  chapter: number;
  verse_start: number;
  verse_end: number;
  created_at: number;
  updated_at: number;
}

const bookmarkOf = (r: RangeRow): Bookmark => ({
  id: r.id,
  book: r.book,
  chapter: r.chapter,
  verseStart: r.verse_start,
  verseEnd: r.verse_end,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const noteOf = (r: RangeRow & { text: string }): PassageNote => ({ ...bookmarkOf(r), text: r.text });

// ── Bookmarks ────────────────────────────────────────────────────────────

export type BookmarkResult = { ok: true; bookmark: Bookmark; created: boolean } | { ok: false; reason: 'invalid' };

export function bookmarkFor(db: SqlDb, r: EntryRef): Bookmark | null {
  const row = db.get<RangeRow>(
    'SELECT * FROM bookmarks WHERE book = ? AND chapter = ? AND verse_start = ? AND verse_end = ?',
    [r.book, r.chapter, r.verseStart, r.verseEnd],
  );
  return row ? bookmarkOf(row) : null;
}

/** One bookmark per exact range: saving it again returns the one already kept. */
export function saveBookmark(db: SqlDb, r: EntryRef, now: () => number = Date.now): BookmarkResult {
  const range = canonicalRef(r);
  if (!range) return { ok: false, reason: 'invalid' };
  const existing = bookmarkFor(db, range);
  if (existing) return { ok: true, bookmark: existing, created: false };
  const at = now();
  db.run(
    `INSERT INTO bookmarks (book, chapter, verse_start, verse_end, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
    [range.book, range.chapter, range.verseStart, range.verseEnd, at, at],
  );
  const saved = bookmarkFor(db, range);
  if (!saved) return { ok: false, reason: 'invalid' };
  return { ok: true, bookmark: saved, created: saved.createdAt === at };
}

/** Removes a bookmark and returns it, so the removal can be undone; null if already gone. */
export function removeBookmark(db: SqlDb, id: number): Bookmark | null {
  const row = db.get<RangeRow>('SELECT * FROM bookmarks WHERE id = ?', [id]);
  if (!row) return null;
  db.run('DELETE FROM bookmarks WHERE id = ?', [id]);
  return bookmarkOf(row);
}

/** Bookmarks on one chapter of one book, in verse order. Read tints these; a merged portion asks per chapter. */
export function bookmarksForChapter(db: SqlDb, book: string, chapter: number): Bookmark[] {
  return db
    .all<RangeRow>('SELECT * FROM bookmarks WHERE book = ? AND chapter = ? ORDER BY verse_start, verse_end, id', [book, chapter])
    .map(bookmarkOf);
}

/** Undo: the removed bookmark back exactly, id and date included. A second undo is a no-op. */
export function restoreBookmark(db: SqlDb, b: Bookmark): void {
  db.run(
    `INSERT OR IGNORE INTO bookmarks (id, book, chapter, verse_start, verse_end, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [b.id, b.book, b.chapter, b.verseStart, b.verseEnd, b.createdAt, b.updatedAt],
  );
}

// ── Passage notes ────────────────────────────────────────────────────────

export type NoteResult = { ok: true; note: PassageNote } | { ok: false; reason: 'invalid' | 'blank' | 'missing' };

export function getPassageNote(db: SqlDb, id: number): PassageNote | null {
  const row = db.get<RangeRow & { text: string }>('SELECT * FROM passage_notes WHERE id = ?', [id]);
  return row ? noteOf(row) : null;
}

/** Notes on one chapter of one book, in verse order. A merged portion asks per chapter. */
export function notesForChapter(db: SqlDb, book: string, chapter: number): PassageNote[] {
  return db
    .all<RangeRow & { text: string }>(
      'SELECT * FROM passage_notes WHERE book = ? AND chapter = ? ORDER BY verse_start, verse_end, id',
      [book, chapter],
    )
    .map(noteOf);
}

/**
 * A new note (id null) or an edit of one by its id. Words are trimmed and
 * capped at MAX_HEADNOTE. Blank words are refused, never taken as a deletion:
 * removal is its own confirmed action.
 */
export function savePassageNote(
  db: SqlDb,
  input: { id: number | null; ref: EntryRef; text: string },
  now: () => number = Date.now,
): NoteResult {
  const range = canonicalRef(input.ref);
  if (!range) return { ok: false, reason: 'invalid' };
  const text = input.text.trim().slice(0, MAX_HEADNOTE);
  if (text.length === 0) return { ok: false, reason: 'blank' };
  const at = now();
  if (input.id !== null) {
    if (!getPassageNote(db, input.id)) return { ok: false, reason: 'missing' };
    db.run(
      'UPDATE passage_notes SET book = ?, chapter = ?, verse_start = ?, verse_end = ?, text = ?, updated_at = ? WHERE id = ?',
      [range.book, range.chapter, range.verseStart, range.verseEnd, text, at, input.id],
    );
    return { ok: true, note: getPassageNote(db, input.id)! };
  }
  let id = 0;
  db.tx(() => {
    db.run(
      `INSERT INTO passage_notes (book, chapter, verse_start, verse_end, text, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [range.book, range.chapter, range.verseStart, range.verseEnd, text, at, at],
    );
    id = db.get<{ id: number }>('SELECT last_insert_rowid() AS id')?.id ?? 0;
  });
  return { ok: true, note: getPassageNote(db, id)! };
}

/** Removes a note and returns it; null if already gone. Callers confirm first. */
export function removePassageNote(db: SqlDb, id: number): PassageNote | null {
  const note = getPassageNote(db, id);
  if (note) db.run('DELETE FROM passage_notes WHERE id = ?', [id]);
  return note;
}

// ── Drafts: one sheet, two repositories ──────────────────────────────────

/** What a draft is written to: the sealed day's headnote, or a passage note by id (null: new). */
export type DraftTarget =
  | { kind: 'headnote'; seal: SealRef; chapterEnd?: number | null }
  | { kind: 'note'; id: number | null; ref: EntryRef };

/** A single-chapter range chosen in the sheet's picker; null: back to the whole passage. */
export type DraftRange = { chapter: number; start: number; end: number } | null | undefined;

export type DraftResult = { ok: true; key: string } | { ok: false; reason: 'blank' | 'invalid' | 'missing' | 'failed' };

/** The record a draft belongs to: a draft is never carried from one record to another. */
export function draftKey(t: DraftTarget): string {
  if (t.kind === 'headnote') return `headnote:${t.seal.localDate}`;
  if (t.id !== null) return `note:${t.id}`;
  const r = t.ref;
  return `note:new:${r.book}.${r.chapter}.${r.verseStart}-${r.verseEnd}`;
}

/**
 * Writes a draft through the right repository: a daily headnote through
 * saveHeadnote, a verse note through passage_notes. Never throws: a failed
 * write is reported, and the caller keeps the words on screen.
 */
export function saveDraft(db: SqlDb, target: DraftTarget, words: string, narrowed?: DraftRange, now: () => number = Date.now): DraftResult {
  if (words.trim().length === 0) return { ok: false, reason: 'blank' };
  try {
    if (target.kind === 'headnote') {
      const saved = saveHeadnote(db, { seal: target.seal, text: words, chapterEnd: target.chapterEnd ?? null, narrowed }, now);
      return saved ? { ok: true, key: draftKey(target) } : { ok: false, reason: 'failed' };
    }
    const ref = narrowed
      ? { book: target.ref.book, chapter: narrowed.chapter, verseStart: narrowed.start, verseEnd: narrowed.end }
      : target.ref;
    const r = savePassageNote(db, { id: target.id, ref, text: words }, now);
    return r.ok ? { ok: true, key: `note:${r.note.id}` } : r;
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

// ── The Library's list ───────────────────────────────────────────────────

export type EntryKind = 'bookmark' | 'headnote' | 'note';

/** One row of the Library's list. `kind` + `id` name its record and its repository. */
export interface LibraryEntry {
  kind: EntryKind;
  /** A headnote's local_date, or a bookmark's or note's id, as text. */
  id: string;
  book: string;
  chapter: number;
  /** A headnote's last merged chapter; null otherwise. */
  chapterEnd: number | null;
  /** Null for a headnote about its whole chapter. */
  verseStart: number | null;
  verseEnd: number | null;
  /** The reader's words; null for a bookmark. */
  text: string | null;
  createdAt: number;
}

/** Where the next page starts: the last entry shown. Opaque to callers. */
export interface EntryCursor {
  at: number;
  kind: EntryKind;
  key: string;
}

interface EntryRow {
  kind: EntryKind;
  id: string;
  sort_key: string;
  book: string;
  chapter: number;
  chapter_end: number | null;
  verse_start: number | null;
  verse_end: number | null;
  text: string | null;
  at: number;
}

/**
 * Headnotes, notes and bookmarks merged, newest written first. The order is
 * by creation (then kind, then id), so an edit never moves an entry and the
 * pages are stable. `book` filters to one book.
 */
export function listEntries(
  db: SqlDb,
  opts: { limit?: number; after?: EntryCursor; book?: string } = {},
): { entries: LibraryEntry[]; next: EntryCursor | null } {
  const limit = Math.max(1, Math.floor(opts.limit ?? 50));
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (opts.book) {
    where.push('book = ?');
    params.push(opts.book);
  }
  if (opts.after) {
    const { at, kind, key } = opts.after;
    where.push('(at < ? OR (at = ? AND (kind > ? OR (kind = ? AND sort_key < ?))))');
    params.push(at, at, kind, kind, key);
  }
  const rows = db.all<EntryRow>(
    `SELECT * FROM (
       SELECT 'headnote' AS kind, local_date AS id, local_date AS sort_key, book, chapter, chapter_end,
              verse_start, verse_end, text, created_at AS at FROM headnotes
       UNION ALL
       SELECT 'note', CAST(id AS TEXT), printf('%015d', id), book, chapter, NULL,
              verse_start, verse_end, text, created_at FROM passage_notes
       UNION ALL
       SELECT 'bookmark', CAST(id AS TEXT), printf('%015d', id), book, chapter, NULL,
              verse_start, verse_end, NULL, created_at FROM bookmarks
     )
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY at DESC, kind ASC, sort_key DESC
     LIMIT ?`,
    [...params, limit + 1],
  );
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    entries: page.map((r) => ({
      kind: r.kind,
      id: r.id,
      book: r.book,
      chapter: r.chapter,
      chapterEnd: r.chapter_end,
      verseStart: r.verse_start,
      verseEnd: r.verse_end,
      text: r.text,
      createdAt: r.at,
    })),
    next: rows.length > limit && last ? { at: last.at, kind: last.kind, key: last.sort_key } : null,
  };
}

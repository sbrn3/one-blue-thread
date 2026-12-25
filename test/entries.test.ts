import { describe, expect, it } from 'vitest';
import { getHeadnote, latestSeal, MAX_HEADNOTE, saveHeadnote } from '../src/headnote';
import {
  bookmarkFor,
  bookmarksForChapter,
  draftKey,
  getPassageNote,
  listEntries,
  notesForChapter,
  removeBookmark,
  removePassageNote,
  restoreBookmark,
  saveBookmark,
  saveDraft,
  savePassageNote,
} from '../src/library/entries';
import type { SqlDb } from '../src/log/db';
import { migrate } from '../src/log/schema';
import { openTestDb } from './util/testDb';

// interface-audit S12 — the reader's own bookmarks and passage notes, beside
// the daily headnote. After test/headnote.test.ts: synthetic rows only.

function fresh(): SqlDb {
  const db = openTestDb();
  migrate(db);
  return db;
}

let ts = 1;
function seal(db: SqlDb, date: string, book: string, chapter: number, first: number, last: number): void {
  db.run(
    `INSERT INTO events (ts, tz_offset, local_date, type, book, chapter, verse_first, verse_last, build_sha)
     VALUES (?, 0, ?, 'seal', ?, ?, ?, ?, 'test')`,
    [ts++, date, book, chapter, first, last],
  );
}

const clock = (start = 1000) => {
  let t = start;
  return () => t++;
};

const count = (db: SqlDb, sql: string) => db.get<{ n: number }>(sql)!.n;
const ref = (chapter: number, verseStart: number, verseEnd = verseStart) => ({ book: 'philippians', chapter, verseStart, verseEnd });

describe('bookmarks', () => {
  it('keeps one bookmark per exact range, however often it is saved', () => {
    const db = fresh();
    const a = saveBookmark(db, ref(4, 6, 7), clock());
    const b = saveBookmark(db, ref(4, 6, 7), clock(2000));
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.bookmark.id).toBe(a.bookmark.id);
    expect(count(db, 'SELECT count(*) AS n FROM bookmarks')).toBe(1);
    // A different range on the same verse is its own bookmark.
    expect(saveBookmark(db, ref(4, 6), clock()).ok).toBe(true);
    expect(count(db, 'SELECT count(*) AS n FROM bookmarks')).toBe(2);
  });

  it('takes canonical references only', () => {
    const db = fresh();
    expect(saveBookmark(db, { book: 'Philippians', chapter: 4, verseStart: 6, verseEnd: 6 })).toEqual({ ok: false, reason: 'invalid' });
    expect(saveBookmark(db, { book: 'philippians', chapter: 0, verseStart: 6, verseEnd: 6 })).toEqual({ ok: false, reason: 'invalid' });
    expect(saveBookmark(db, ref(4, 7, 6))).toEqual({ ok: false, reason: 'invalid' });
    expect(saveBookmark(db, ref(4, 1.5, 2))).toEqual({ ok: false, reason: 'invalid' });
    expect(count(db, 'SELECT count(*) AS n FROM bookmarks')).toBe(0);
  });

  it('a removal can be undone exactly, keeping its id and place in the list', () => {
    const db = fresh();
    const saved = saveBookmark(db, ref(4, 13), clock());
    if (!saved.ok) throw new Error('not saved');
    const gone = removeBookmark(db, saved.bookmark.id);
    expect(gone).toEqual(saved.bookmark);
    expect(bookmarkFor(db, ref(4, 13))).toBeNull();
    expect(removeBookmark(db, saved.bookmark.id)).toBeNull(); // twice is harmless
    restoreBookmark(db, gone!);
    restoreBookmark(db, gone!); // and so is a double undo
    expect(bookmarkFor(db, ref(4, 13))).toEqual(saved.bookmark);
  });

  // save-merge S02: Read tints these, one chapter of the portion at a time.
  it('bookmarksForChapter lists one chapter of one book, in verse order', () => {
    const db = fresh();
    saveBookmark(db, ref(4, 13), clock());
    saveBookmark(db, ref(4, 6, 7), clock(2000));
    saveBookmark(db, ref(4, 6), clock(3000));
    saveBookmark(db, ref(3, 1), clock());
    saveBookmark(db, { book: 'ruth', chapter: 4, verseStart: 1, verseEnd: 1 }, clock());
    expect(bookmarksForChapter(db, 'philippians', 4).map((b) => [b.chapter, b.verseStart, b.verseEnd])).toEqual([
      [4, 6, 6],
      [4, 6, 7],
      [4, 13, 13],
    ]);
    expect(bookmarksForChapter(db, 'philippians', 2)).toEqual([]);
    const gone = bookmarkFor(db, ref(4, 13))!;
    removeBookmark(db, gone.id);
    expect(bookmarksForChapter(db, 'philippians', 4).map((b) => b.verseStart)).toEqual([6, 6]);
  });
});

describe('passage notes', () => {
  it('two notes on identical references stay two notes, each edited by its own id', () => {
    const db = fresh();
    const a = savePassageNote(db, { id: null, ref: ref(4, 6, 7), text: 'First' }, clock());
    const b = savePassageNote(db, { id: null, ref: ref(4, 6, 7), text: 'Second' }, clock(2000));
    if (!a.ok || !b.ok) throw new Error('not saved');
    expect(a.note.id).not.toBe(b.note.id);
    const edited = savePassageNote(db, { id: a.note.id, ref: ref(4, 6, 7), text: '  First, edited  ' }, clock(3000));
    expect(edited.ok && edited.note.text).toBe('First, edited');
    expect(getPassageNote(db, b.note.id)?.text).toBe('Second');
    expect(getPassageNote(db, a.note.id)?.createdAt).toBe(a.note.createdAt);
  });

  it('never deletes on a blank save, and caps its words', () => {
    const db = fresh();
    const a = savePassageNote(db, { id: null, ref: ref(4, 8), text: 'Whatever is true' }, clock());
    if (!a.ok) throw new Error('not saved');
    expect(savePassageNote(db, { id: a.note.id, ref: ref(4, 8), text: '   ' })).toEqual({ ok: false, reason: 'blank' });
    expect(getPassageNote(db, a.note.id)?.text).toBe('Whatever is true');
    const long = savePassageNote(db, { id: null, ref: ref(4, 8), text: 'x'.repeat(MAX_HEADNOTE + 20) });
    expect(long.ok && long.note.text.length).toBe(MAX_HEADNOTE);
    expect(savePassageNote(db, { id: 9999, ref: ref(4, 8), text: 'Gone' })).toEqual({ ok: false, reason: 'missing' });
  });

  it('a chapter shows only its own notes, never the next chapter of a merged portion', () => {
    const db = fresh();
    savePassageNote(db, { id: null, ref: ref(4, 6), text: 'Four' });
    savePassageNote(db, { id: null, ref: ref(5, 6), text: 'Not in Philippians' });
    savePassageNote(db, { id: null, ref: { book: 'colossians', chapter: 4, verseStart: 6, verseEnd: 6 }, text: 'Other book' });
    expect(notesForChapter(db, 'philippians', 4).map((n) => n.text)).toEqual(['Four']);
  });

  it('removal reports what it removed and leaves other rows alone', () => {
    const db = fresh();
    const a = savePassageNote(db, { id: null, ref: ref(4, 6), text: 'Keep' });
    const b = savePassageNote(db, { id: null, ref: ref(4, 6), text: 'Remove' });
    if (!a.ok || !b.ok) throw new Error('not saved');
    expect(removePassageNote(db, b.note.id)?.text).toBe('Remove');
    expect(removePassageNote(db, b.note.id)).toBeNull();
    expect(getPassageNote(db, a.note.id)?.text).toBe('Keep');
  });
});

describe('drafts route to the right record', () => {
  it('a daily headnote goes to saveHeadnote, a verse note to passage_notes, and neither makes the other', () => {
    const db = fresh();
    seal(db, '2026-10-07', 'philippians', 4, 1, 23);
    const sealed = latestSeal(db)!;
    const events = count(db, 'SELECT count(*) AS n FROM events');

    expect(saveDraft(db, { kind: 'headnote', seal: sealed }, 'Rejoice', undefined, clock())).toEqual({ ok: true, key: 'headnote:2026-10-07' });
    const note = saveDraft(db, { kind: 'note', id: null, ref: ref(4, 6, 7) }, 'Do not be anxious', undefined, clock());
    expect(note.ok).toBe(true);
    expect(note.ok && note.key).toMatch(/^note:\d+$/);

    expect(getHeadnote(db, '2026-10-07')?.text).toBe('Rejoice');
    expect(count(db, 'SELECT count(*) AS n FROM headnotes')).toBe(1);
    expect(count(db, 'SELECT count(*) AS n FROM passage_notes')).toBe(1);
    // Never a seal, a mark or any other event.
    expect(count(db, 'SELECT count(*) AS n FROM events')).toBe(events);
    expect(count(db, 'SELECT count(*) AS n FROM passages')).toBe(0);
  });

  it('a blank draft is refused, never a silent deletion of the saved headnote', () => {
    const db = fresh();
    seal(db, '2026-10-07', 'philippians', 4, 1, 23);
    const sealed = latestSeal(db)!;
    saveHeadnote(db, { seal: sealed, text: 'Kept' });
    expect(saveDraft(db, { kind: 'headnote', seal: sealed }, '  ')).toEqual({ ok: false, reason: 'blank' });
    expect(getHeadnote(db, '2026-10-07')?.text).toBe('Kept');
  });

  it('a failed write reports failure and changes nothing, so the sheet keeps the words', () => {
    const db = fresh();
    const broken: SqlDb = {
      run: () => {
        throw new Error('disk full');
      },
      get: db.get.bind(db),
      all: db.all.bind(db),
      tx: db.tx.bind(db),
    };
    expect(saveDraft(broken, { kind: 'note', id: null, ref: ref(4, 6) }, 'Words')).toEqual({ ok: false, reason: 'failed' });
    expect(count(db, 'SELECT count(*) AS n FROM passage_notes')).toBe(0);
  });

  it('a narrowed note keeps its book and takes the chosen chapter and verses', () => {
    const db = fresh();
    const r = saveDraft(db, { kind: 'note', id: null, ref: ref(4, 6) }, 'Peace', { chapter: 4, start: 6, end: 9 });
    if (!r.ok) throw new Error('not saved');
    const note = getPassageNote(db, Number(r.key.slice('note:'.length)))!;
    expect(note).toMatchObject({ book: 'philippians', chapter: 4, verseStart: 6, verseEnd: 9 });
  });

  it('each record keeps its own draft key, so one draft never opens over another', () => {
    const sealed = { id: 3, localDate: '2026-10-07', book: 'philippians', chapter: 4, verseFirst: 1, verseLast: 23 };
    expect(draftKey({ kind: 'headnote', seal: sealed })).toBe('headnote:2026-10-07');
    expect(draftKey({ kind: 'note', id: 12, ref: ref(4, 6) })).toBe('note:12');
    expect(draftKey({ kind: 'note', id: null, ref: ref(4, 6) })).toBe('note:new:philippians.4.6-6');
    expect(draftKey({ kind: 'note', id: null, ref: ref(5, 6) })).not.toBe(draftKey({ kind: 'note', id: null, ref: ref(4, 6) }));
  });
});

describe('listEntries', () => {
  it('distinguishes the day’s headnote from same-day notes on two chapters', () => {
    const db = fresh();
    seal(db, '2026-10-07', 'philippians', 4, 1, 23);
    const sealed = latestSeal(db)!;
    const at = clock(5000);
    saveHeadnote(db, { seal: sealed, text: 'The day’s line' }, at);
    savePassageNote(db, { id: null, ref: ref(4, 6), text: 'On four' }, at);
    savePassageNote(db, { id: null, ref: ref(3, 14), text: 'On three' }, at);
    saveBookmark(db, ref(4, 6), at);

    const { entries, next } = listEntries(db);
    expect(next).toBeNull();
    expect(entries.map((e) => `${e.kind}:${e.chapter}`)).toEqual(['bookmark:4', 'note:3', 'note:4', 'headnote:4']);
    expect(entries.find((e) => e.kind === 'headnote')).toMatchObject({ id: '2026-10-07', text: 'The day’s line' });
    // An identical reference is two distinct entries, by kind and id.
    const onSix = entries.filter((e) => e.chapter === 4 && e.verseStart === 6);
    expect(new Set(onSix.map((e) => `${e.kind}:${e.id}`)).size).toBe(2);
    expect(entries.find((e) => e.kind === 'bookmark')?.text).toBeNull();
  });

  it('pages stably: an edit never moves an entry between pages', () => {
    const db = fresh();
    const at = clock(1);
    const ids: number[] = [];
    for (let i = 1; i <= 5; i++) {
      const r = savePassageNote(db, { id: null, ref: ref(4, i), text: `Note ${i}` }, at);
      if (r.ok) ids.push(r.note.id);
    }
    const first = listEntries(db, { limit: 2 });
    expect(first.entries.map((e) => e.text)).toEqual(['Note 5', 'Note 4']);
    // Editing an older note between page loads does not lift it to the front.
    savePassageNote(db, { id: ids[0], ref: ref(4, 1), text: 'Note 1, edited' }, clock(9999));
    const second = listEntries(db, { limit: 2, after: first.next! });
    const third = listEntries(db, { limit: 2, after: second.next! });
    expect(second.entries.map((e) => e.text)).toEqual(['Note 3', 'Note 2']);
    expect(third.entries.map((e) => e.text)).toEqual(['Note 1, edited']);
    expect(third.next).toBeNull();
  });

  it('entries written in the same millisecond keep a fixed order across pages', () => {
    const db = fresh();
    const same = () => 7;
    for (let i = 1; i <= 12; i++) savePassageNote(db, { id: null, ref: ref(4, i), text: `n${i}` }, same);
    saveBookmark(db, ref(4, 1), same);
    const seen: string[] = [];
    let page = listEntries(db, { limit: 5 });
    seen.push(...page.entries.map((e) => `${e.kind}:${e.id}`));
    while (page.next) {
      page = listEntries(db, { limit: 5, after: page.next });
      seen.push(...page.entries.map((e) => `${e.kind}:${e.id}`));
    }
    expect(seen).toHaveLength(13);
    expect(new Set(seen).size).toBe(13);
    expect(seen).toEqual(listEntries(db, { limit: 50 }).entries.map((e) => `${e.kind}:${e.id}`));
  });

  it('filters to one book', () => {
    const db = fresh();
    saveBookmark(db, ref(4, 6));
    saveBookmark(db, { book: 'ruth', chapter: 1, verseStart: 16, verseEnd: 16 });
    expect(listEntries(db, { book: 'ruth' }).entries.map((e) => e.book)).toEqual(['ruth']);
  });
});

describe('the headnote epoch', () => {
  it('moves only after a committed change', async () => {
    const { afterCommit, useHeadnoteEpoch } = await import('../src/state/headnoteEpoch');
    const before = useHeadnoteEpoch.getState().epoch;
    afterCommit({ ok: false, reason: 'failed' });
    expect(useHeadnoteEpoch.getState().epoch).toBe(before);
    afterCommit({ ok: true });
    expect(useHeadnoteEpoch.getState().epoch).toBe(before + 1);
  });
});

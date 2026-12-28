import { describe, expect, it } from 'vitest';
import { hasStudyNote, labelRef, nextNoted, noteBody, ownVerse, passageLabel, sheetNotes, verseIndexAt } from '../src/study/verseNotes';
import type { StudyReference, StudyResource, VerseLookup } from '../src/study/types';

// study-notes S01 — the docked sheet's notes (synthetic resources only).

const ref = (startChapter: number, startVerse: number, endChapter = startChapter, endVerse = startVerse): StudyReference => ({
  book: 'JHN',
  startChapter,
  startVerse,
  endChapter,
  endVerse,
});
let order = 0;
const res = (id: string, type: StudyResource['type'], refs: StudyReference[], extra: Partial<StudyResource> = {}): StudyResource => ({
  id,
  type,
  title: id,
  refs,
  content: [{ t: 'p', c: [id] }],
  sourceOrder: ++order,
  ...extra,
});
const v = (chapter: number, verse: number): VerseLookup => ({ book: 'JHN', chapter, verse });
const ids = (list: StudyResource[]) => list.map((r) => r.id);

const own9 = res('own9', 'StudyNote', [ref(4, 9)]);
const own10 = res('own10', 'StudyNote', [ref(4, 10)]);
const own11 = res('own11', 'StudyNote', [ref(4, 11)]);
const wide = res('wide', 'StudyNote', [ref(4, 1, 4, 42)]);
const mid = res('mid', 'StudyNote', [ref(4, 7, 4, 15)]);
const narrow = res('narrow', 'StudyNote', [ref(4, 4, 4, 6)]);
const theme = res('theme', 'ThemeNote', [ref(4, 10, 4, 14)]);
const profile = res('profile', 'Profile', [ref(4, 7, 4, 9)]);

describe('sheetNotes (study-notes S01)', () => {
  it('leads with the verse’s own note, then background, then the passage narrowest first', () => {
    const notes = sheetNotes([wide, theme, own9, mid, profile], [v(4, 9)]);
    expect(ids(notes.own)).toEqual(['own9']);
    expect(ids(notes.lead)).toEqual(['own9']);
    expect(ids(notes.background)).toEqual(['theme', 'profile']);
    expect(ids(notes.passage)).toEqual(['mid', 'wide']);
  });

  it('with no own note, the narrowest passage note leads and is not repeated below', () => {
    const notes = sheetNotes([wide, narrow], [v(4, 5)]);
    expect(notes.own).toEqual([]);
    expect(ids(notes.lead)).toEqual(['narrow']);
    expect(ids(notes.passage)).toEqual(['wide']);
    expect(passageLabel(labelRef(notes.lead[0], [v(4, 5)])!)).toBe('4:4–6');
  });

  it('a tie in width falls back to source order', () => {
    const a = res('a', 'StudyNote', [ref(4, 1, 4, 10)]);
    const b = res('b', 'StudyNote', [ref(4, 2, 4, 11)]);
    expect(ids(sheetNotes([b, a], [v(4, 5)]).passage)).toEqual(['b']);
    expect(ids(sheetNotes([b, a], [v(4, 5)]).lead)).toEqual(['a']);
  });

  it('a range merges each verse’s lookups by id, own notes in verse order', () => {
    const notes = sheetNotes([own11, wide, own9, wide, own10, theme, own10], [v(4, 9), v(4, 10), v(4, 11)]);
    expect(ids(notes.own)).toEqual(['own9', 'own10', 'own11']);
    expect(ids(notes.lead)).toEqual(['own9', 'own10', 'own11']);
    expect(ids(notes.passage)).toEqual(['wide']);
    expect(ids(notes.background)).toEqual(['theme']);
    expect(ownVerse(own10, [v(4, 9), v(4, 10), v(4, 11)])).toEqual(v(4, 10));
  });

  it('a versified note is placed by its lookup refs, not its printed refs', () => {
    const versified = res('versified', 'StudyNote', [ref(5, 1)], { lookupRefs: [ref(4, 54)], versificationNote: 'Numbered 5:1 in some Bibles.' });
    const notes = sheetNotes([versified, wide], [v(4, 54)]);
    expect(ids(notes.own)).toEqual(['versified']);
    expect(ids(sheetNotes([versified], [v(5, 1)]).own)).toEqual([]);
  });

  it('nothing at all: empty everywhere, and no study note', () => {
    const notes = sheetNotes([], [v(4, 43)]);
    expect(notes).toEqual({ own: [], background: [], passage: [], lead: [] });
    expect(hasStudyNote([theme])).toBe(false);
    expect(hasStudyNote([theme, wide])).toBe(true);
  });
});

describe('nextNoted (study-notes S01)', () => {
  const verses = [v(4, 42), v(4, 43), v(4, 44), v(4, 45), v(4, 54), v(5, 1), v(5, 2)];

  it('finds the next verse with a note in reading order', () => {
    expect(nextNoted(v(4, 43), verses, (x) => x.verse === 44 || x.verse === 45)).toEqual(v(4, 44));
  });

  it('crosses a merged portion’s chapters, where verse numbers repeat', () => {
    expect(nextNoted(v(4, 44), verses, (x) => x.chapter === 5 && x.verse === 2)).toEqual(v(5, 2));
    // 5:1 is after 4:54 even though 1 < 54.
    expect(nextNoted(v(4, 54), verses, (x) => x.chapter === 5)).toEqual(v(5, 1));
  });

  it('is null at the end of the reading, when none follows, or for a verse outside it', () => {
    expect(nextNoted(v(5, 2), verses, () => true)).toBeNull();
    expect(nextNoted(v(4, 43), verses, () => false)).toBeNull();
    expect(nextNoted(v(3, 1), verses, () => true)).toBeNull();
  });
});

describe('passageLabel (study-notes S01)', () => {
  it('names one chapter’s span, one verse, or two chapters', () => {
    expect(passageLabel(ref(4, 1, 4, 42))).toBe('4:1–42');
    expect(passageLabel(ref(4, 9))).toBe('4:9');
    expect(passageLabel(ref(4, 43, 5, 2))).toBe('4:43–5:2');
  });
});

describe('noteBody (study-notes S01 device check A01, A04)', () => {
  const lead = (v: string, r: string) => ({ t: 'ref' as const, v, r });
  const note = (id: string, refs: StudyReference[], first: StudyResource['content'][number]['c'], type: StudyResource['type'] = 'StudyNote') =>
    res(id, type, refs, { content: [{ t: 'p', c: first }, { t: 'p', c: ['More.'] }] });

  it('drops a leading reference that repeats the note’s own verse, with its space', () => {
    const r = note('StudyNote:JHN.4.9', [ref(4, 9)], [lead('4:9', 'JHN.4.9'), ' The woman was surprised (', lead('4:18', 'JHN.4.18'), ').']);
    expect(noteBody(r)[0].c).toEqual(['The woman was surprised (', lead('4:18', 'JHN.4.18'), ').']);
    expect(noteBody(r)[1].c).toEqual(['More.']);
  });

  it('matches the data’s own forms: a hyphen range, an en dash across chapters', () => {
    expect(noteBody(note('x1', [ref(4, 1, 4, 42)], [lead('4:1-42', 'other'), ' At a well.']))[0].c).toEqual(['At a well.']);
    expect(noteBody(note('x2', [ref(4, 43, 5, 2)], [lead('4:43–5:2', 'other'), ' Onward.']))[0].c).toEqual(['Onward.']);
    expect(noteBody(note('x3', [ref(4, 1, 4, 42)], [lead('4:1–42', 'other'), ' En dash.']))[0].c).toEqual(['En dash.']);
  });

  it('keeps a leading reference to somewhere else, and text that starts with words', () => {
    const elsewhere = note('x4', [ref(4, 9)], [lead('4:18', 'JHN.4.18'), ' is cited first.']);
    expect(noteBody(elsewhere)).toBe(elsewhere.content);
    const words = note('x5', [ref(4, 9)], ['4:9 is only text here.']);
    expect(noteBody(words)).toBe(words.content);
  });

  it('a background article drops the heading that repeats its title, and only that', () => {
    const theme = res('ThemeNote:LivingWater', 'ThemeNote', [ref(4, 10, 4, 14)], { title: 'Living Water', content: [{ t: 'h', c: ['Living Water'] }, { t: 'p', c: ['In Israel…'] }] });
    expect(noteBody(theme)).toEqual([{ t: 'p', c: ['In Israel…'] }]);
    const other = res('ThemeNote:Other', 'ThemeNote', [ref(4, 10)], { title: 'Wells', content: [{ t: 'h', c: ['Water in Samaria'] }, { t: 'p', c: ['x'] }] });
    expect(noteBody(other)).toBe(other.content);
  });

  it('the bundled John 4:9 and 4:1–42 notes lose their echo', async () => {
    const { createStudyProvider } = await import('../src/study');
    const found = createStudyProvider().resourcesForVerse({ book: 'john', chapter: 4, verse: 9 });
    const own = found.find((r) => r.id === 'StudyNote:John.4.9');
    const wide = found.find((r) => r.id === 'StudyNote:John.4.1-42');
    expect(own && wide).toBeTruthy();
    expect(noteBody(own!)[0].c[0]).toMatch(/^The woman was surprised/);
    expect(noteBody(wide!)[0].c[0]).toMatch(/^At a historic well/);
  });
});

describe('verseIndexAt (study-notes S02)', () => {
  // Tops in scroll-content coordinates, with gaps between verses (the zone's 14 dp gap).
  const boxes = [{ y: 100 }, { y: 200 }, { y: 330 }, { y: 400 }];

  it('above the first verse: the first', () => {
    expect(verseIndexAt(boxes, 0)).toBe(0);
    expect(verseIndexAt(boxes, 99)).toBe(0);
  });

  it('on and between verses: the last whose top is at or above the line', () => {
    expect(verseIndexAt(boxes, 100)).toBe(0);
    expect(verseIndexAt(boxes, 199)).toBe(0);
    expect(verseIndexAt(boxes, 200)).toBe(1);
    expect(verseIndexAt(boxes, 329)).toBe(1);
    expect(verseIndexAt(boxes, 330)).toBe(2);
  });

  it('past the last verse: the last', () => {
    expect(verseIndexAt(boxes, 400)).toBe(3);
    expect(verseIndexAt(boxes, 99999)).toBe(3);
  });

  it("a merged portion: the second chapter's verses follow the first's, past its heading", () => {
    // 4:53, 4:54, then the chapter 5 heading's room, then 5:1, 5:2.
    const merged = [{ y: 5000 }, { y: 5100 }, { y: 5400 }, { y: 5480 }];
    expect(verseIndexAt(merged, 5300)).toBe(1); // in the heading: still 4:54
    expect(verseIndexAt(merged, 5400)).toBe(2);
    expect(verseIndexAt(merged, 5479)).toBe(2);
  });

  it('no boxes: -1', () => {
    expect(verseIndexAt([], 100)).toBe(-1);
  });

  it('one box: always it', () => {
    expect(verseIndexAt([{ y: 50 }], 0)).toBe(0);
    expect(verseIndexAt([{ y: 50 }], 500)).toBe(0);
  });
});

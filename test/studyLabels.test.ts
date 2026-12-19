import { describe, expect, it } from 'vitest';
import { chapterBookName, verseReference } from '../src/text/canon';
import { resourceTitle, sourceLine, studyReferenceLabel } from '../src/study/labels';

// edition-fidelity F4: the verse sheet, Study notes, the review card and the
// Add to Memory confirm name a reference as the reader does.

describe('reference naming', () => {
  it('names a single psalm in the singular and every other book as it is', () => {
    expect(chapterBookName('psalms')).toBe('Psalm');
    expect(chapterBookName('john')).toBe('John');
    expect(verseReference('psalms', 23, 2)).toBe('Psalm 23:2');
    expect(verseReference('psalms', 23, 1, 3)).toBe('Psalm 23:1–3');
    expect(verseReference('john', 3, 16, 16)).toBe('John 3:16');
  });

  it('labels a study note by its passage, never by its OSIS id', () => {
    const ref = (startChapter: number, startVerse: number, endChapter: number, endVerse: number) => ({ book: 'psalms', startChapter, startVerse, endChapter, endVerse });
    expect(studyReferenceLabel(ref(23, 2, 23, 2))).toBe('Psalm 23:2');
    expect(studyReferenceLabel(ref(23, 1, 23, 3))).toBe('Psalm 23:1–3');
    expect(studyReferenceLabel(ref(20, 1, 24, 10))).toBe('Psalms 20–24');
    expect(studyReferenceLabel(ref(20, 5, 21, 3))).toBe('Psalms 20:5–21:3');
    expect(resourceTitle({ type: 'StudyNote', title: 'Ps.23.2', refs: [ref(23, 2, 23, 2)] })).toBe('Psalm 23:2');
    expect(resourceTitle({ type: 'StudyNote', title: 'Ps.20.1-24.10', refs: [ref(20, 1, 24, 10)] })).toBe('Psalms 20–24');
    expect(resourceTitle({ type: 'ThemeNote', title: 'The Shepherd', refs: [ref(23, 1, 23, 6)] })).toBe('The Shepherd');
  });

  it('gives the quoted text its source line', () => {
    expect(sourceLine('WEB')).toBe('World English Bible · Public domain');
    expect(sourceLine('unlabelled')).toBeNull();
    expect(sourceLine(null)).toBeNull();
  });
});

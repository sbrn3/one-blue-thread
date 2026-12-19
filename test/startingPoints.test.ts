import { describe, expect, it } from 'vitest';
import { startingPoints } from '../src/onboarding/startingPoints';
import { CANON } from '../src/text/canon';

// edition-fidelity F3 — what "Choose a book" lists for what is typed.
describe('first-run starting points', () => {
  it('lists every book of the canon in order, at chapter 1, with its chapter count, when nothing is typed', () => {
    const all = startingPoints('  ');
    expect(all.map((p) => p.book)).toEqual(CANON.map((b) => b.id));
    expect(all.every((p) => p.chapter === 1)).toBe(true);
    expect(all.find((p) => p.book === 'psalms')).toMatchObject({ title: 'Psalms', detail: '150 chapters' });
    expect(all.find((p) => p.book === 'obadiah')?.detail).toBe('1 chapter');
  });

  it('a reference leads to its book with that chapter preselected', () => {
    const [mark, ...rest] = startingPoints('Mark 4:39');
    expect(rest).toHaveLength(0);
    expect(mark).toMatchObject({ book: 'mark', chapter: 4, title: 'Mark 4:39' });
    expect(mark.detail).toMatch(/Peace, be still|wind/i);
    expect(startingPoints('psalm 23')).toEqual([
      expect.objectContaining({ book: 'psalms', chapter: 23, title: 'Psalm 23', detail: 'World English Bible' }),
    ]);
  });

  it('a partial name lists the books it could be; a chapter past the end or nonsense lists nothing', () => {
    const jo = startingPoints('jo').map((p) => p.book);
    expect(jo).toEqual(expect.arrayContaining(['joshua', 'john', 'job', 'joel', 'jonah']));
    expect(startingPoints('jo').every((p) => p.chapter === 1)).toBe(true);
    expect(startingPoints('Mark 17')).toEqual([]);
    expect(startingPoints('zzz')).toEqual([]);
  });
});

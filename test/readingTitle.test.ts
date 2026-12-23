import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readingTitle, sittingCount, stacksTitle } from '../src/flow/readingTitle';
import { Log, meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { setSessionClock, setSittingLength, useSession } from '../src/state/session';
import type { TextProvider, Verse } from '../src/text/provider';
import type { SittingLength } from '../src/text/sittings';
import { openTestDb } from './util/testDb';

const DAY = '2026-12-17';
const NEXT = '2026-12-18';

function chapters(verses: number): TextProvider {
  return {
    async getChapter(book: string, ch: number): Promise<Verse[]> {
      return Array.from({ length: verses }, (_, i) => ({ book, chapter: ch, verse: i + 1, text: `${ch}:${i + 1}` }));
    },
    attribution: () => null,
  };
}

/** James at `chapter`, open on DAY; `relaunch` loads it again the way a restart does. */
async function open(verses: number, chapter: number, length?: SittingLength) {
  const clock = { now: Date.parse(`${DAY}T12:00:00Z`) };
  const db = openTestDb();
  migrate(db);
  const log = new Log({ db, buildSha: 'test-sha', now: () => clock.now });
  setSessionClock(() => clock.now);
  const text = chapters(verses);
  meta.set(db, 'current_book', 'james');
  meta.set(db, 'current_chapter', String(chapter));
  meta.set(db, 'current_sitting', '0');
  meta.set(db, 'book_started_local_date', DAY);
  if (length) setSittingLength(db, length);
  const load = (day: string) => {
    clock.now = Date.parse(`${day}T12:00:00Z`);
    return useSession.getState().load(db, log, text, day);
  };
  await load(DAY);
  return { load, seal: (day: string) => useSession.getState().seal(db, log, text, day) };
}
const title = () => readingTitle(useSession.getState());

describe('the reading’s title says what was sealed', () => {
  it.each<SittingLength>(['short', 'standard', 'long', 'whole'])(
    'a whole chapter sealed at once has no sitting after a relaunch (%s)',
    async (length) => {
      const s = await open(20, 4, length);
      expect(title()).toBe('James 4');
      expect((await s.seal(DAY)).ok).toBe(true);
      expect(title()).toBe('James 4');
      await s.load(DAY);
      expect(useSession.getState().sealedToday).toBe(true);
      expect(title()).toBe('James 4');
      expect(sittingCount(useSession.getState().sittings)).toBe(1);
      // Only the name was wrong: tomorrow is the next chapter from its first verse.
      await s.load(NEXT);
      expect(useSession.getState()).toMatchObject({ chapter: 5, sittingIndex: 0, sealedToday: false });
      expect(useSession.getState().sittings[0]?.[0]?.verse).toBe(1);
    },
  );

  it('a part-read chapter keeps its sitting, and its last sitting is 2 of 2, not 2 of 3', async () => {
    const s = await open(70, 3);
    expect(title()).toBe('James 3 · sitting 1 of 2');
    await s.seal(DAY);
    await s.load(DAY);
    expect(title()).toBe('James 3 · sitting 1 of 2');
    await s.load(NEXT);
    expect(title()).toBe('James 3 · sitting 2 of 2');
    await s.seal(NEXT);
    await s.load(NEXT);
    expect(title()).toBe('James 3 · sitting 2 of 2');
  });

  it('Flow takes the title and Read’s day line from these facts', () => {
    const flow = readFileSync(join(__dirname, '..', 'src/flow/Flow.tsx'), 'utf8');
    expect(flow).toMatch(/const sealedLabel = readingTitle\(session\);/);
    expect(flow).toMatch(/sittingsTotal=\{sittingCount\(session\.sittings\)\}/);
    expect(flow).not.toMatch(/session\.sittings\.length/);
  });
});

describe('a long name stands over its chapter (plate screen-read-e)', () => {
  it.each([
    ['Ecclesiastes', 12, true],
    ['Song of Solomon', 1, true],
    ['Genesis', 1, true],
    ['James', 5, false],
    ['Psalm', 119, false],
    ['Romans', 16, false],
  ] as const)('%s %i', (name, chapter, stacked) => expect(stacksTitle(name, chapter)).toBe(stacked));

  it('ChapterOpening draws the name small in the accent, then "Chapter 12", and is still named in full', () => {
    const src = readFileSync(join(__dirname, '..', 'src/flow/ChapterOpening.tsx'), 'utf8');
    expect(src).toMatch(/const stacked = stacksTitle\(title, numeral\);/);
    expect(src).toMatch(/\{stacked \? \(\s*<Text\s+style=\{\[styles\.bookLine, \{ color: p\.accent \}\]\}/);
    expect(src).toMatch(/\{stacked \? 'Chapter' : title\}/);
    expect(src).toMatch(/accessibilityLabel=\{`\$\{title\} \$\{numeral\}\. Choose a chapter`\}/);
    expect(src.indexOf('styles.bookLine')).toBeLessThan(src.indexOf('styles.titleRow,'));
  });
});

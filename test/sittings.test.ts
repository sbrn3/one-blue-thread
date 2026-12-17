import { beforeEach, describe, expect, it } from 'vitest';
import { Log, meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { useSession } from '../src/state/session';
import { ChainedProvider, type TextProvider, type Verse } from '../src/text/provider';
import { buildDailyPortion, sourceOfVerse, splitSittings } from '../src/text/sittings';
import { openTestDb } from './util/testDb';

function verses(n: number, paragraphEvery?: number): Verse[] {
  return Array.from({ length: n }, (_, i) => ({
    book: 'Psalms',
    chapter: 119,
    verse: i + 1,
    text: `v${i + 1}`,
    paragraphStart: paragraphEvery ? i % paragraphEvery === 0 : undefined,
  }));
}

describe('splitSittings (§04, §13.4)', () => {
  it('leaves short chapters whole', () => {
    expect(splitSittings(verses(2))).toHaveLength(1); // Psalm 117
    expect(splitSittings(verses(40))).toHaveLength(1); // exactly at threshold
  });

  it('Psalm 119 (176 verses) splits into 5 balanced sittings', () => {
    const sittings = splitSittings(verses(176));
    expect(sittings).toHaveLength(5);
    const sizes = sittings.map((s) => s.length);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(176);
    // balanced, not 40/40/40/40/16
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(8);
    expect(Math.min(...sizes)).toBeGreaterThan(20);
  });

  it('never loses or duplicates a verse', () => {
    for (const n of [41, 66, 89, 150, 176]) {
      const flat = splitSittings(verses(n, 8)).flat();
      expect(flat.map((v) => v.verse)).toEqual(verses(n).map((v) => v.verse));
    }
  });

  it('cuts land on paragraph starts when one is nearby', () => {
    // Paragraphs every 8 verses: every cut should start a paragraph.
    const sittings = splitSittings(verses(176, 8));
    for (const s of sittings.slice(1)) {
      expect(s[0].paragraphStart).toBe(true);
    }
  });
});

// ── S05: per-chapter source through joins, splits and session load ───

function chapterVerses(book: string, chapter: number, count: number, tag: string, paragraphEvery?: number): Verse[] {
  return Array.from({ length: count }, (_, i) => ({
    book,
    chapter,
    verse: i + 1,
    text: `${tag} ${chapter}:${i + 1}`,
    ...(paragraphEvery && i % paragraphEvery === 0 ? { paragraphStart: true } : {}),
  }));
}

const NOTICE = 'Licensed notice © Example';

/** Chapter `n` comes from the licensed source unless listed in `offline`, which the WEB floor serves. */
function mixedChain(counts: Record<number, number>, offline: number[] = [], paragraphEvery?: number) {
  const store = new Map<string, Verse[]>();
  const make = (tag: string, notice: string | null, serves: (ch: number) => boolean): TextProvider => ({
    async getChapter(book, ch) {
      if (!serves(ch) || counts[ch] === undefined) throw new Error(`${tag} cannot serve ${ch}`);
      const key = `${tag}:${ch}`;
      if (!store.has(key)) store.set(key, chapterVerses(book, ch, counts[ch], tag, paragraphEvery));
      return store.get(key)!;
    },
    attribution: () => notice,
  });
  return {
    store,
    text: new ChainedProvider([
      { id: 'NIV', provider: make('NIV', NOTICE, (ch) => !offline.includes(ch)) },
      { id: 'WEB', provider: make('WEB', null, () => true) },
    ]),
  };
}

describe('buildDailyPortion — per-chapter source (S05)', () => {
  it('a mixed-source join keeps repeated verse numbers distinct and each chapter attributed', async () => {
    const { text, store } = mixedChain({ 1: 3, 2: 3, 3: 30 }, [2]);
    const portion = await buildDailyPortion(text, 'jude', 1, 3, 10);

    expect(portion.chapters).toEqual([1, 2, 3]);
    expect(portion.chapterSources).toEqual([
      { chapter: 1, source: 'NIV', attribution: NOTICE },
      { chapter: 2, source: 'WEB', attribution: null },
      { chapter: 3, source: 'NIV', attribution: NOTICE },
    ]);
    const flat = portion.sittings.flat();
    expect(flat.filter((v) => v.verse === 1).map((v) => `${v.chapter}:${v.text}`)).toEqual([
      '1:NIV 1:1',
      '2:WEB 2:1',
      '3:NIV 3:1',
    ]);
    // Verse identity is untouched: the very objects the provider returned.
    expect(flat[0]).toBe(store.get('NIV:1')![0]);
    expect(flat[3]).toBe(store.get('WEB:2')![0]);
    expect(sourceOfVerse(portion, flat[3])).toEqual({ chapter: 2, source: 'WEB', attribution: null });
    expect(sourceOfVerse(portion, flat[0])?.source).toBe('NIV');
  });

  it('a split chapter keeps its cut boundaries and one source for every sitting', async () => {
    const { text } = mixedChain({ 1: 176 }, [], 8);
    const portion = await buildDailyPortion(text, 'psalms', 1, 1, null);
    const expected = splitSittings(chapterVerses('psalms', 1, 176, 'NIV', 8));
    expect(portion.sittings.map((s) => s.length)).toEqual(expected.map((s) => s.length));
    expect(portion.chapterSources).toEqual([{ chapter: 1, source: 'NIV', attribution: NOTICE }]);
  });

  it('simple provider fakes still work and are labelled unlabelled', async () => {
    const fake: TextProvider = {
      async getChapter(book, ch) {
        return chapterVerses(book, ch, 2, 'F');
      },
      attribution: () => null,
    };
    const portion = await buildDailyPortion(fake, 'x', 1, 1, null);
    expect(portion.chapterSources).toEqual([{ chapter: 1, source: 'unlabelled', attribution: null }]);
  });
});

describe('session load — chapter metadata (S05)', () => {
  function setup() {
    const db = openTestDb();
    migrate(db);
    const log = new Log({ db, buildSha: 'test-sha', now: () => Date.parse('2026-07-14T12:00:00Z') });
    meta.set(db, 'current_book', 'philippians');
    meta.set(db, 'current_chapter', '1');
    meta.set(db, 'current_sitting', '0');
    meta.set(db, 'book_started_local_date', '2026-07-14');
    return { db, log };
  }

  beforeEach(() => {
    useSession.setState({ status: 'loading', error: null, sittings: [], portionChapters: [], portionSources: [], attribution: null });
  });

  it('threads per-chapter sources and the serving notice into the session', async () => {
    const { db, log } = setup();
    await useSession.getState().load(db, log, mixedChain({ 1: 30 }).text, '2026-07-14');
    const s = useSession.getState();
    expect(s.status).toBe('ready');
    expect(s.portionSources).toEqual([{ chapter: 1, source: 'NIV', attribution: NOTICE }]);
    expect(s.attribution).toBe(NOTICE);
  });

  it('a rejected reload keeps the original portion and its sources, and logs no book event on retry', async () => {
    const { db, log } = setup();
    await useSession.getState().load(db, log, mixedChain({ 1: 30 }, [1]).text, '2026-07-14');
    const original = useSession.getState().sittings;
    const failing: TextProvider = {
      async getChapter() {
        throw new Error('offline');
      },
      attribution: () => null,
    };
    await useSession.getState().load(db, log, failing, '2026-07-14');
    const s = useSession.getState();
    expect(s.status).toBe('error');
    expect(s.sittings).toBe(original);
    expect(s.portionSources).toEqual([{ chapter: 1, source: 'WEB', attribution: null }]);
    expect(db.all("SELECT * FROM events WHERE type LIKE 'book_%'")).toHaveLength(0);
  });

  it('a stale load settling late cannot overwrite the newer sources', async () => {
    const { db, log } = setup();
    const parked: Array<(v: Verse[]) => void> = [];
    const slow: TextProvider = {
      getChapter: () => new Promise<Verse[]>((r) => parked.push(r)),
      attribution: () => 'STALE notice',
    };
    const first = useSession.getState().load(db, log, slow, '2026-07-14');
    await useSession.getState().load(db, log, mixedChain({ 1: 30 }, [1]).text, '2026-07-14');
    parked[0](chapterVerses('philippians', 1, 30, 'STALE'));
    await first;
    const s = useSession.getState();
    expect(s.portionSources).toEqual([{ chapter: 1, source: 'WEB', attribution: null }]);
    expect(s.attribution).toBeNull();
    expect(s.sittings[0][0].text).toBe('WEB 1:1');
  });
});

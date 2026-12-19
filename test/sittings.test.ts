import { beforeEach, describe, expect, it } from 'vitest';
import { Log, meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { useSession } from '../src/state/session';
import { ChainedProvider, type TextProvider, type Verse } from '../src/text/provider';
import {
  buildDailyPortion,
  layoutChapter,
  legacyPosition,
  parseSittingLength,
  SITTING_SIZES,
  sourceOfVerse,
  splitSittings,
} from '../src/text/sittings';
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

describe('sitting length (match-the-mockup S01)', () => {
  it('parses the four sizes and falls back to standard', () => {
    expect(SITTING_SIZES).toEqual({ short: 20, standard: 40, long: 60, whole: Infinity });
    expect(parseSittingLength('short')).toBe('short');
    expect(parseSittingLength('whole')).toBe('whole');
    expect(parseSittingLength(null)).toBe('standard');
    expect(parseSittingLength('huge')).toBe('standard');
  });

  it('whole never splits', () => {
    expect(splitSittings(verses(176), Infinity)).toHaveLength(1);
    expect(splitSittings(verses(176), Infinity)[0]).toHaveLength(176);
  });
});

describe('layoutChapter (match-the-mockup S01)', () => {
  const nums = (s: Verse[][]) => s.map((x) => x.map((v) => v.verse));
  const flatNums = (s: Verse[][]) => s.flat().map((v) => v.verse);

  it('from the first verse with nothing done, it is exactly splitSittings', () => {
    for (const size of [20, 40, 60, Infinity]) {
      const vs = verses(176, 8);
      const laid = layoutChapter(vs, size, 0, 1);
      expect(nums(laid.sittings)).toEqual(nums(splitSittings(vs, size)));
      expect(laid.index).toBe(0);
    }
  });

  it('re-splits the unread rest mid-chapter: Psalm 119, one sitting done, from 37, short', () => {
    const vs = verses(176);
    const laid = layoutChapter(vs, 20, 1, 37);
    expect(laid.index).toBe(1);
    expect(laid.sittings).toHaveLength(8);
    expect(laid.sittings[1][0].verse).toBe(37);
    expect(nums(laid.sittings)[0]).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
    expect(flatNums(laid.sittings)).toEqual(vs.map((v) => v.verse));
  });

  it('keeps several done sittings as balanced, non-empty slices', () => {
    const vs = verses(176);
    const laid = layoutChapter(vs, 40, 3, 61);
    expect(laid.index).toBe(3);
    expect(laid.sittings.slice(0, 3).map((s) => s.length)).toEqual([20, 20, 20]);
    expect(laid.sittings[3][0].verse).toBe(61);
    expect(flatNums(laid.sittings)).toEqual(vs.map((v) => v.verse));
  });

  it('a sealed sitting keeps its exact range', () => {
    const vs = verses(176);
    const laid = layoutChapter(vs, 20, 1, 37, 72);
    expect(laid.index).toBe(1);
    expect(laid.sittings[1].map((v) => v.verse)).toEqual(Array.from({ length: 36 }, (_, i) => i + 37));
    expect(flatNums(laid.sittings)).toEqual(vs.map((v) => v.verse));
  });

  it('clamps: more done than verses before, a verse past the end, a seal end before its start', () => {
    const vs = verses(50);
    const many = layoutChapter(vs, 20, 9, 4);
    expect(many.index).toBe(3);
    expect(many.sittings.slice(0, 3).every((s) => s.length === 1)).toBe(true);
    expect(flatNums(many.sittings)).toEqual(vs.map((v) => v.verse));

    const past = layoutChapter(vs, 20, 1, 999);
    expect(past.sittings[past.index].length).toBeGreaterThan(0);
    expect(flatNums(past.sittings)).toEqual(vs.map((v) => v.verse));

    const backwards = layoutChapter(vs, 20, 1, 30, 10);
    expect(backwards.sittings[backwards.index][0].verse).toBe(30);
    expect(flatNums(backwards.sittings)).toEqual(vs.map((v) => v.verse));
  });

  it('never loses a verse read before when nothing was counted done', () => {
    const vs = verses(80);
    const laid = layoutChapter(vs, 20, 0, 41);
    expect(laid.sittings[laid.index][0].verse).toBe(41);
    expect(flatNums(laid.sittings)).toEqual(vs.map((v) => v.verse));
  });

  it('never loses or duplicates a verse across sizes and positions', () => {
    for (const n of [5, 41, 89, 176]) {
      const vs = verses(n, 8);
      for (const size of [20, 40, 60, Infinity]) {
        for (const done of [0, 1, 2, 5]) {
          for (const from of [1, 2, Math.ceil(n / 2), n]) {
            const laid = layoutChapter(vs, size, done, from);
            expect(flatNums(laid.sittings)).toEqual(vs.map((v) => v.verse));
            expect(laid.sittings.every((s) => s.length > 0)).toBe(true);
            expect(laid.index).toBeLessThan(laid.sittings.length);
            expect(laid.sittings[laid.index][0].verse).toBe(from);
          }
        }
      }
    }
  });
});

describe('legacyPosition (match-the-mockup S01)', () => {
  it('is the verse after the last sealed one, when it is in the chapter', () => {
    expect(legacyPosition({ verse_last: 60 }, verses(176))).toBe(61);
  });

  it('is null past the chapter end, with no seal, or with no range', () => {
    expect(legacyPosition({ verse_last: 176 }, verses(176))).toBeNull();
    expect(legacyPosition(null, verses(176))).toBeNull();
    expect(legacyPosition({}, verses(176))).toBeNull();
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

describe('buildDailyPortion — one chapter, never merged (S05, match-the-mockup S01)', () => {
  it('a short chapter is read alone: nothing merges forward', async () => {
    const { text } = mixedChain({ 1: 3, 2: 3, 3: 30 }, [2]);
    const portion = await buildDailyPortion(text, 'jude', 1);
    expect(portion.chapters).toEqual([1]);
    expect(portion.sittings).toHaveLength(1);
    expect(portion.sittings[0].map((v) => v.verse)).toEqual([1, 2, 3]);
  });

  it('a long chapter comes back whole, with its own source; the session splits it', async () => {
    const { text, store } = mixedChain({ 1: 176 }, [], 8);
    const portion = await buildDailyPortion(text, 'psalms', 1);
    expect(portion.sittings).toHaveLength(1);
    expect(portion.sittings[0]).toHaveLength(176);
    // Verse identity is untouched: the very objects the provider returned.
    expect(portion.sittings[0][0]).toBe(store.get('NIV:1')![0]);
    expect(portion.chapterSources).toEqual([{ chapter: 1, source: 'NIV', attribution: NOTICE }]);
    expect(sourceOfVerse(portion, portion.sittings[0][0])?.source).toBe('NIV');
  });

  it('a chapter served by the fallback is attributed to it', async () => {
    const { text } = mixedChain({ 1: 3 }, [1]);
    const portion = await buildDailyPortion(text, 'jude', 1);
    expect(portion.chapterSources).toEqual([{ chapter: 1, source: 'WEB', attribution: null }]);
  });

  it('simple provider fakes still work and are labelled unlabelled', async () => {
    const fake: TextProvider = {
      async getChapter(book, ch) {
        return chapterVerses(book, ch, 2, 'F');
      },
      attribution: () => null,
    };
    const portion = await buildDailyPortion(fake, 'x', 1);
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

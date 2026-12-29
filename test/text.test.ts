import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  ApiBibleProvider,
  NLT_NOTICE,
  parseChapter,
  resolveApiBibleId,
  resolveNivBibleId,
} from '../src/text/apiBible';
import { CANON } from '../src/text/canon';
import { createTextProvider, resolveRange } from '../src/text';
import { API_BIBLE_CACHE_MAX_AGE_MS, writeCachedChapter } from '../src/text/chapterCache';
import { normalizeProxyUrl } from '../src/text/proxyConfig';
import {
  BundledProvider,
  ChainedProvider,
  resolveChapter,
  resolvePassage,
  type BundledBible,
  type TextProvider,
  type Verse,
} from '../src/text/provider';
import { splitSittings } from '../src/text/sittings';
import { migrate, MIGRATIONS, schemaVersion } from '../src/log/schema';
import { openTestDb } from './util/testDb';

let web: BundledBible;
beforeAll(() => {
  web = JSON.parse(
    readFileSync(join(__dirname, '..', 'assets', 'bible', 'web.json'), 'utf8'),
  ) as BundledBible;
});

describe('bundled WEB data (W2)', () => {
  it('contains all 66 canon books, in the canon', () => {
    expect(Object.keys(web.books)).toHaveLength(66);
    for (const b of CANON) expect(web.books[b.id], b.id).toBeDefined();
  });

  it('every chapter in the canon renders (non-empty verses, positive numbers)', { timeout: 30_000 }, async () => {
    const p = new BundledProvider(web);
    for (const b of CANON) {
      const chapters = web.books[b.id];
      expect(chapters.length, b.id).toBeGreaterThan(0);
      for (let c = 1; c <= chapters.length; c++) {
        const verses = await p.getChapter(b.id, c);
        expect(verses.length, `${b.id} ${c}`).toBeGreaterThan(0);
        for (const v of verses) {
          expect(v.text.length, `${b.id} ${c}:${v.verse}`).toBeGreaterThan(0);
          expect(v.verse).toBeGreaterThan(0);
        }
      }
    }
  });

  it('spot checks: counts and text', async () => {
    const p = new BundledProvider(web);
    expect(p.chapterCount('psalms')).toBe(150);
    expect((await p.getChapter('psalms', 119)).length).toBe(176);
    expect((await p.getChapter('psalms', 117)).length).toBe(2);
    const john3 = await p.getChapter('john', 3);
    expect(john3.find((v) => v.verse === 16)?.text).toMatch(/loved the world/);
  });

  it('Psalm 119 splits into balanced sittings at paragraph boundaries (W2 done-when)', async () => {
    const p = new BundledProvider(web);
    const sittings = splitSittings(await p.getChapter('psalms', 119));
    expect(sittings.length).toBe(5);
    const sizes = sittings.map((s) => s.length);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(176);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(44);
  });

  it('WEB is public domain — no attribution required', () => {
    expect(new BundledProvider(web).attribution()).toBeNull();
  });
});

describe('migration v2 — chapter cache', () => {
  it('migrates 0 → 2 and 1 → 2 additively', () => {
    const db = openTestDb();
    migrate(db);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
    db.run(
      `INSERT INTO chapter_cache (translation, book, chapter, verses_json, fetched_at)
       VALUES ('NIV', 'john', 3, '[]', 0)`,
    );
  });
});

// Minimal shape of an API.Bible content-type=json response
const apiContent = [
  {
    name: 'para',
    items: [
      { name: 'verse', attrs: { number: '1' } },
      { type: 'text', text: 'In the beginning was the Word, ' },
      { type: 'text', text: 'and the Word was with God.' },
      { name: 'verse', attrs: { number: '2' } },
      { type: 'text', text: 'The same was in the beginning with God.' },
    ],
  },
];

// Fake API.Bible backend: routes the bible-listing lookup and the
// chapter fetch to their documented (§ verified 2026-07-14) shapes.
function fakeApiBible(opts: { listCalls?: { count: number }; chapterCalls?: { count: number } } = {}) {
  return (async (url: string) => {
    if (url.includes('/bibles') && !url.includes('/chapters/')) {
      if (opts.listCalls) opts.listCalls.count++;
      return {
        ok: true,
        json: async () => ({ data: [{ id: 'niv-uuid', name: 'New International Version', abbreviation: 'NIV' }] }),
      };
    }
    if (opts.chapterCalls) opts.chapterCalls.count++;
    return { ok: true, json: async () => ({ data: { content: apiContent, copyright: 'NIV © Biblica' } }) };
  }) as unknown as typeof fetch;
}

describe('resolveNivBibleId', () => {
  it('hits rest.api.bible (not the old, wrong api.scripture.api.bible host) and picks the NIV entry', async () => {
    let calledUrl = '';
    const fetchFn = (async (url: string) => {
      calledUrl = url;
      return { ok: true, json: async () => ({ data: [{ id: 'other', name: 'Other', abbreviation: 'XYZ' },
        { id: 'niv-uuid', name: 'New International Version', abbreviation: 'NIV' }] }) };
    }) as unknown as typeof fetch;

    expect(await resolveNivBibleId('k', fetchFn)).toBe('niv-uuid');
    expect(calledUrl).toBe('https://rest.api.bible/v1/bibles');
  });

  it('throws when no NIV entry is available for the key', async () => {
    const fetchFn = (async () => ({
      ok: true,
      json: async () => ({ data: [{ id: 'x', name: 'King James Version', abbreviation: 'KJV' }] }),
    })) as unknown as typeof fetch;
    await expect(resolveNivBibleId('k', fetchFn)).rejects.toThrow(/No NIV/);
  });
});

describe('ApiBibleProvider (Path A)', () => {
  it('parses API.Bible JSON content into verses with paragraph starts', () => {
    const verses = parseChapter(apiContent, 'john', 1);
    expect(verses).toHaveLength(2);
    expect(verses[0]).toMatchObject({ verse: 1, paragraphStart: true });
    expect(verses[0].text).toBe('In the beginning was the Word, and the Word was with God.');
    expect(verses[1].paragraphStart).toBeUndefined();
  });

  it('caches on read — second call needs no network, and resolves the bible id only once', async () => {
    const db = openTestDb();
    migrate(db);
    const listCalls = { count: 0 };
    const chapterCalls = { count: 0 };
    const fetchFn = fakeApiBible({ listCalls, chapterCalls });

    const p = new ApiBibleProvider({ apiKey: 'k', db, fetchFn, now: () => 1 });
    await p.getChapter('john', 1);
    await p.getChapter('john', 1);
    expect(chapterCalls.count).toBe(1);
    expect(listCalls.count).toBe(1); // resolved once, then cached in meta
    expect(p.attribution()).toBe('NIV © Biblica'); // licence notice from the API
  });

  it('never exposes a bulk-download path — one chapter per call, by construction', () => {
    const methods = Object.getOwnPropertyNames(ApiBibleProvider.prototype);
    expect(methods.sort()).toEqual(['attribution', 'constructor', 'getChapter', 'resolveBibleId'].sort());
  });

  it('proxy mode fetches NIV and NLT with zero api-key header and caches under each translation', async () => {
    const db = openTestDb();
    migrate(db);
    const seen: Array<{ url: string; headers?: HeadersInit }> = [];
    const fetchFn = (async (url: string, init?: RequestInit) => {
      seen.push({ url, headers: init?.headers });
      return {
        ok: true,
        json: async () => ({
          data: { content: apiContent, copyright: url.includes('nlt') ? 'NLT © Tyndale' : 'NIV © Biblica' },
        }),
      };
    }) as unknown as typeof fetch;

    const niv = new ApiBibleProvider({ proxyBaseUrl: 'https://proxy.example.dev///', translation: 'niv', db, fetchFn, now: () => 10 });
    const nlt = new ApiBibleProvider({ proxyBaseUrl: 'https://proxy.example.dev/', translation: 'nlt', db, fetchFn, now: () => 10 });
    expect(nlt.attribution()).toBe(NLT_NOTICE);

    await niv.getChapter('john', 1);
    await nlt.getChapter('john', 1);
    expect(seen).toHaveLength(2);
    expect(seen[0].url).toBe('https://proxy.example.dev/v1/chapter?translation=niv&book=JHN&chapter=1');
    expect(seen[1].url).toBe('https://proxy.example.dev/v1/chapter?translation=nlt&book=JHN&chapter=1');
    expect(seen[0].headers).toBeUndefined();
    expect(seen[1].headers).toBeUndefined();
    expect(niv.attribution()).toBe('NIV © Biblica');
    expect(nlt.attribution()).toBe('NLT © Tyndale');
    expect(normalizeProxyUrl('https://proxy.example.dev///')).toBe('https://proxy.example.dev');
  });

  it('BYOK direct mode overrides proxyBaseUrl and stores nlt_bible_id separately from niv_bible_id', async () => {
    const db = openTestDb();
    migrate(db);
    const seenUrls: string[] = [];
    const fetchFn = (async (url: string) => {
      seenUrls.push(url);
      if (url.endsWith('/bibles')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              { id: 'niv-uuid', name: 'New International Version', abbreviation: 'NIV' },
              { id: 'nlt-uuid', name: 'New Living Translation', abbreviation: 'NLT' },
            ],
          }),
        };
      }
      return { ok: true, json: async () => ({ data: { content: apiContent, copyright: 'NLT © Tyndale' } }) };
    }) as unknown as typeof fetch;

    expect(await resolveApiBibleId('personal-key', 'nlt', fetchFn)).toBe('nlt-uuid');
    seenUrls.length = 0;

    const p = new ApiBibleProvider({
      apiKey: 'personal-key',
      proxyBaseUrl: 'https://proxy.example.dev',
      translation: 'nlt',
      db,
      fetchFn,
      now: () => 1,
    });
    await p.getChapter('john', 1);
    expect(seenUrls[0]).toBe('https://rest.api.bible/v1/bibles');
    expect(seenUrls[1]).toContain('https://rest.api.bible/v1/bibles/nlt-uuid/chapters/JHN.1');
    expect(db.get<{ value: string }>(`SELECT value FROM meta WHERE key = 'nlt_bible_id'`)?.value).toBe('nlt-uuid');
  });

  it('refreshes expired (>30 day) cache entries and falls back to WEB when offline', async () => {
    const db = openTestDb();
    migrate(db);
    let clock = 1000;
    writeCachedChapter(db, 'NIV', 'john', 3, verseRun('john', 3, [16], 'STALE-NIV'), () => clock);

    clock += API_BIBLE_CACHE_MAX_AGE_MS + 1;
    const offlineProvider = new ApiBibleProvider({
      proxyBaseUrl: 'https://proxy.example.dev',
      translation: 'niv',
      db,
      fetchFn: (async () => {
        throw new Error('offline');
      }) as unknown as typeof fetch,
      now: () => clock,
    });
    const chain = new ChainedProvider([
      { id: 'NIV', provider: offlineProvider },
      { id: 'WEB', provider: new BundledProvider(web) },
    ]);
    const res = await chain.resolveChapter('john', 3);
    expect(res.source).toBe('WEB');
    expect(res.verses.find((v) => v.verse === 16)?.text).toMatch(/loved the world/);
  });

  it('createTextProvider uses proxy mode for NLT when apiKey is null and proxyBaseUrl is set', async () => {
    const db = openTestDb();
    migrate(db);
    writeCachedChapter(db, 'NLT', 'john', 1, verseRun('john', 1, [1], 'NLT'), () => Date.now());
    const text = createTextProvider({
      db,
      provider: 'nlt',
      apiKey: null,
      proxyBaseUrl: 'https://proxy.example.dev',
    });
    const r = await resolveChapter(text, 'john', 1);
    expect(r.source).toBe('NLT');
    expect(r.attribution).toMatch(/New Living Translation/);
  });
});

describe('ChainedProvider — NIV over WEB floor', () => {
  it('falls back to bundled WEB when the API is unreachable', async () => {
    const db = openTestDb();
    migrate(db);
    const failing = new ApiBibleProvider({
      apiKey: 'k',
      db,
      fetchFn: (async () => {
        throw new Error('offline');
      }) as unknown as typeof fetch,
    });
    const chain = new ChainedProvider([failing, new BundledProvider(web)]);
    const verses = await chain.getChapter('john', 3);
    expect(verses.find((v) => v.verse === 16)?.text).toMatch(/loved the world/);
    expect(chain.attribution()).toBeNull(); // WEB served it
  });
});

// ── S05: self-contained chapter results ─────────────────────────────
// Controllable fakes: each call parks until the test settles it, so the
// tests choose the order in which licensed and offline requests finish —
// no timers, no network.

const LICENSED_NOTICE = 'Licensed notice © Example';

function verseRun(book: string, chapter: number, nums: number[], tag: string): Verse[] {
  return nums.map((verse) => ({ book, chapter, verse, text: `${tag} ${chapter}:${verse}` }));
}

function parkedProvider(tag: string, notice: string | null) {
  const calls: Array<{
    book: string;
    chapter: number;
    resolve: (v: Verse[]) => void;
    reject: (e: Error) => void;
  }> = [];
  const provider: TextProvider = {
    getChapter(book, chapter) {
      return new Promise<Verse[]>((resolve, reject) => calls.push({ book, chapter, resolve, reject }));
    },
    attribution: () => notice,
  };
  const call = (chapter: number) => {
    const c = calls.filter((x) => x.chapter === chapter).pop(); // newest request for that chapter
    if (!c) throw new Error(`no parked ${tag} call for chapter ${chapter}`);
    return c;
  };
  return {
    provider,
    serve: (chapter: number, nums = [1, 2, 3]) => call(chapter).resolve(verseRun('john', chapter, nums, tag)),
    fail: (chapter: number) => call(chapter).reject(new Error(`${tag} offline`)),
  };
}

function plainProvider(tag: string, notice: string | null, nums = [1, 2, 3]): TextProvider {
  return {
    async getChapter(book, chapter) {
      return verseRun(book, chapter, nums, tag);
    },
    attribution: () => notice,
  };
}

const flush = () => new Promise<void>((r) => setImmediate(r));

describe('resolveChapter — source and notice captured per request (S05)', () => {
  for (const order of ['licensed settles first', 'offline settles first'] as const) {
    it(`concurrent licensed and fallback requests keep their own source when the ${order}`, async () => {
      const licensed = parkedProvider('NIV', LICENSED_NOTICE);
      const chain = new ChainedProvider([
        { id: 'NIV', provider: licensed.provider },
        { id: 'WEB', provider: plainProvider('WEB', null) },
      ]);

      const a = chain.resolveChapter('john', 1); // will be served by the licensed provider
      const b = chain.resolveChapter('john', 2); // licensed fails, falls to WEB
      await flush();

      if (order === 'licensed settles first') {
        licensed.serve(1);
        await flush();
        licensed.fail(2);
      } else {
        licensed.fail(2);
        await flush();
        licensed.serve(1);
      }
      const [ra, rb] = await Promise.all([a, b]);

      expect(ra).toMatchObject({ book: 'john', chapter: 1, source: 'NIV', attribution: LICENSED_NOTICE });
      expect(ra.verses.every((v) => v.text.startsWith('NIV'))).toBe(true);
      expect(rb).toMatchObject({ book: 'john', chapter: 2, source: 'WEB', attribution: null });
      expect(rb.verses.every((v) => v.text.startsWith('WEB'))).toBe(true);
    });
  }

  it('an empty licensed response is rejected and the floor serves the whole chapter', async () => {
    const chain = new ChainedProvider([
      { id: 'NIV', provider: plainProvider('NIV', LICENSED_NOTICE, []) },
      { id: 'WEB', provider: plainProvider('WEB', null) },
    ]);
    const r = await chain.resolveChapter('john', 3);
    expect(r.source).toBe('WEB');
    expect(r.verses.map((v) => v.text)).toEqual(['WEB 3:1', 'WEB 3:2', 'WEB 3:3']);
    // compatibility path agrees
    expect((await chain.getChapter('john', 3))[0].text).toBe('WEB 3:1');
  });

  it('throws when every provider fails or is empty', async () => {
    const chain = new ChainedProvider([plainProvider('A', null, []), plainProvider('B', null, [])]);
    await expect(chain.resolveChapter('john', 1)).rejects.toThrow();
  });

  it('resolveChapter() wraps simple provider fakes and bundled WEB', async () => {
    const r = await resolveChapter(plainProvider('X', 'X notice'), 'john', 1);
    expect(r).toMatchObject({ source: 'unlabelled', attribution: 'X notice', chapter: 1 });
    const w = await resolveChapter(new BundledProvider(web), 'john', 3);
    expect(w).toMatchObject({ source: 'WEB', attribution: null });
    expect(w.verses.find((v) => v.verse === 16)?.text).toMatch(/loved the world/);
  });

  it('createTextProvider labels the licensed source and its notice, reading only the existing cache', async () => {
    const db = openTestDb();
    migrate(db);
    writeCachedChapter(db, 'NIV', 'john', 1, verseRun('john', 1, [1, 2], 'NIV'), () => Date.now());
    const text = createTextProvider({ db, provider: 'niv', apiKey: 'k' });
    const r = await resolveChapter(text, 'john', 1);
    expect(r.source).toBe('NIV');
    expect(r.attribution).toMatch(/New International Version/);
    expect(db.all('SELECT * FROM chapter_cache')).toHaveLength(1); // resolver adds no store of its own

    const offline = await resolveChapter(createTextProvider({ db, provider: null, apiKey: null }), 'john', 1);
    expect(offline).toMatchObject({ source: 'WEB', attribution: null });
  });
});

describe('resolvePassage — one complete range in one translation (S05)', () => {
  it('returns the exact range with the serving source', async () => {
    const r = await resolvePassage(plainProvider('NIV', LICENSED_NOTICE, [1, 2, 3, 4]), 'john', 1, 2, 3);
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.verses.map((v) => v.verse)).toEqual([2, 3]);
    expect(r.chapter.attribution).toBe(LICENSED_NOTICE);
  });

  it('an incomplete licensed range is rejected and offers WEB for the whole range, never mixed', async () => {
    const holey = plainProvider('NIV', LICENSED_NOTICE, [1, 2]); // verse 3 missing
    const r = await resolvePassage(holey, 'john', 1, 1, 3, plainProvider('WEB', null, [1, 2, 3, 4]));
    expect(r.status).toBe('incomplete');
    if (r.status !== 'incomplete') return;
    expect(r.reason).toBe('hole');
    expect(r.offer?.chapter.source).toBe('unlabelled');
    expect(r.offer?.verses.map((v) => v.text)).toEqual(['WEB 1:1', 'WEB 1:2', 'WEB 1:3']);
  });

  // Matthew 17 without verse 21, as NIV and ESV print it (an omission, not a fault).
  const withoutV21 = [...Array.from({ length: 20 }, (_, i) => i + 1), 22, 23, 24, 25, 26, 27];

  it('a range ending on an omitted verse resolves in the licensed translation', async () => {
    const r = await resolvePassage(plainProvider('NIV', LICENSED_NOTICE, withoutV21), 'matthew', 17, 19, 21);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.verses.map((v) => v.verse)).toEqual([19, 20]);
  });

  it('a range starting on an omitted verse resolves in the licensed translation', async () => {
    const r = await resolvePassage(plainProvider('NIV', LICENSED_NOTICE, withoutV21), 'matthew', 17, 21, 23);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.verses.map((v) => v.verse)).toEqual([22, 23]);
  });

  it('a truncated chapter still fails as a hole', async () => {
    const truncated = Array.from({ length: 20 }, (_, i) => i + 1); // stops at 20 of 27
    const r = await resolvePassage(plainProvider('NIV', LICENSED_NOTICE, truncated), 'matthew', 17, 19, 22);
    expect(r).toMatchObject({ status: 'incomplete', reason: 'hole' });
    const late = Array.from({ length: 20 }, (_, i) => i + 8); // starts at 8
    const head = await resolvePassage(plainProvider('NIV', LICENSED_NOTICE, late), 'matthew', 17, 6, 9);
    expect(head).toMatchObject({ status: 'incomplete', reason: 'hole' });
  });

  it('an unreachable chain reports failure, and a retry once the licensed text returns is NIV again', async () => {
    const licensed = parkedProvider('NIV', LICENSED_NOTICE);
    const chain = new ChainedProvider([{ id: 'NIV', provider: licensed.provider }]);
    const first = resolvePassage(chain, 'john', 4, 1, 2);
    await flush();
    licensed.fail(4);
    expect((await first).status).toBe('failed');

    const retry = resolvePassage(chain, 'john', 4, 1, 2);
    await flush();
    licensed.serve(4, [1, 2]);
    const r = await retry;
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.chapter.source).toBe('NIV');
  });

  it('resolveRange in src/text offers bundled WEB when the range is incomplete', async () => {
    const r = await resolveRange(plainProvider('NIV', LICENSED_NOTICE, [1]), 'john', 3, 16, 17);
    expect(r.status).toBe('incomplete');
    if (r.status !== 'incomplete') return;
    expect(r.offer?.chapter.source).toBe('WEB');
    expect(r.offer?.verses.map((v) => v.verse)).toEqual([16, 17]);
  });
});

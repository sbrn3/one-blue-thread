import { describe, expect, it, vi } from 'vitest';
import {
  ALLOWED_TRANSLATIONS,
  CACHE_CONTROL_HEADER,
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_MS,
  VALID_USFM_BOOKS,
  createRateLimiter,
  handleRequest,
  type AllowedTranslation,
  type WorkerCache,
  type WorkerCtx,
  type WorkerDeps,
  type WorkerEnv,
} from '../proxy/api-bible-worker/worker';

const FAKE_SECRET = 'test-api-bible-secret-do-not-use-12345';

function makeEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    API_BIBLE_KEY: FAKE_SECRET,
    NIV_BIBLE_ID: 'niv-uuid-001',
    NLT_BIBLE_ID: 'nlt-uuid-002',
    ...overrides,
  };
}

function makeCache() {
  const store = new Map<string, Response>();
  const cache: WorkerCache = {
    async match(request) {
      const key = typeof request === 'string' ? request : request.url;
      const hit = store.get(key);
      return hit ? hit.clone() : undefined;
    },
    async put(request, response) {
      const key = typeof request === 'string' ? request : request.url;
      store.set(key, response.clone());
    },
  };
  return { cache, store };
}

function makeCtx() {
  const pending: Promise<unknown>[] = [];
  const ctx: WorkerCtx = {
    waitUntil(promise) {
      pending.push(promise);
    },
  };
  return {
    ctx,
    pending,
    flush: async () => {
      await Promise.all(pending);
    },
  };
}

function makeDeps(overrides: Partial<WorkerDeps> = {}) {
  const { cache, store } = makeCache();
  let nowMs = 1_700_000_000_000;
  const fetchFn = vi.fn<typeof fetch>();
  const rateLimiter = createRateLimiter(RATE_LIMIT_MAX_REQUESTS, RATE_LIMIT_WINDOW_MS);
  const bibleIdCache = new Map<AllowedTranslation, string>();
  const deps: WorkerDeps = {
    fetchFn,
    cache,
    now: () => nowMs,
    rateLimiter,
    bibleIdCache,
    ...overrides,
  };
  return {
    deps,
    store,
    fetchFn,
    advanceTime: (ms: number) => {
      nowMs += ms;
    },
  };
}

describe('api-bible-worker proxy', () => {
  it('exposes all 66 canonical USFM book codes and NIV/NLT allowlist', () => {
    expect(VALID_USFM_BOOKS.size).toBe(66);
    expect(VALID_USFM_BOOKS.has('GEN')).toBe(true);
    expect(VALID_USFM_BOOKS.has('JHN')).toBe(true);
    expect(VALID_USFM_BOOKS.has('REV')).toBe(true);
    expect(ALLOWED_TRANSLATIONS).toEqual(['niv', 'nlt']);
  });

  it('GET /v1/health returns 200 with ok and allowed translations', async () => {
    const { deps, fetchFn } = makeDeps();
    const { ctx } = makeCtx();
    const req = new Request('https://bible-proxy.example/v1/health');
    const res = await handleRequest(req, makeEnv(), ctx, deps);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, translations: ['niv', 'nlt'] });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('rejects non-GET methods with 405', async () => {
    const { deps, fetchFn } = makeDeps();
    const { ctx } = makeCtx();
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const req = new Request('https://bible-proxy.example/v1/chapter?translation=niv&book=JHN&chapter=3', {
        method,
      });
      const res = await handleRequest(req, makeEnv(), ctx, deps);
      expect(res.status).toBe(405);
      expect(res.headers.get('Allow')).toBe('GET');
    }
    const healthPost = new Request('https://bible-proxy.example/v1/health', { method: 'POST' });
    expect((await handleRequest(healthPost, makeEnv(), ctx, deps)).status).toBe(405);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('returns 404 for unknown paths', async () => {
    const { deps } = makeDeps();
    const { ctx } = makeCtx();
    const res = await handleRequest(new Request('https://bible-proxy.example/v1/other'), makeEnv(), ctx, deps);
    expect(res.status).toBe(404);
  });

  it('rejects disallowed translations (esv, foo, missing) with 400', async () => {
    const { deps, fetchFn } = makeDeps();
    const { ctx } = makeCtx();
    const urls = [
      'https://bible-proxy.example/v1/chapter?translation=esv&book=JHN&chapter=3',
      'https://bible-proxy.example/v1/chapter?translation=foo&book=JHN&chapter=3',
      'https://bible-proxy.example/v1/chapter?book=JHN&chapter=3',
    ];
    for (const url of urls) {
      const res = await handleRequest(new Request(url), makeEnv(), ctx, deps);
      expect(res.status).toBe(400);
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('rejects invalid book codes and out-of-range/non-integer chapters with 400', async () => {
    const { deps, fetchFn } = makeDeps();
    const { ctx } = makeCtx();
    const urls = [
      'https://bible-proxy.example/v1/chapter?translation=niv&book=XXX&chapter=1',
      'https://bible-proxy.example/v1/chapter?translation=niv&chapter=1',
      'https://bible-proxy.example/v1/chapter?translation=niv&book=PSA&chapter=0',
      'https://bible-proxy.example/v1/chapter?translation=niv&book=PSA&chapter=151',
      'https://bible-proxy.example/v1/chapter?translation=niv&book=PSA&chapter=-3',
      'https://bible-proxy.example/v1/chapter?translation=niv&book=PSA&chapter=1.5',
      'https://bible-proxy.example/v1/chapter?translation=niv&book=PSA&chapter=abc',
      'https://bible-proxy.example/v1/chapter?translation=niv&book=PSA',
    ];
    for (const url of urls) {
      const res = await handleRequest(new Request(url), makeEnv(), ctx, deps);
      expect(res.status).toBe(400);
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('fetches upstream on cache miss, returns ApiBibleProvider shape, and writes edge cache via waitUntil', async () => {
    const { deps, fetchFn, store } = makeDeps();
    const { ctx, flush } = makeCtx();
    const sampleContent = [
      { name: 'para', type: 'para', items: [{ name: 'verse', attrs: { number: '16' } }, { type: 'text', text: 'For God so loved the world.' }] },
    ];
    fetchFn.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: 'JHN.3',
            content: sampleContent,
            copyright: '  NIV Copyright Notice  ',
            extraIgnored: true,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const req = new Request('https://bible-proxy.example/v1/chapter?translation=niv&book=JHN&chapter=3');
    const res = await handleRequest(req, makeEnv(), ctx, deps);

    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe(CACHE_CONTROL_HEADER);
    expect(await res.json()).toEqual({
      data: {
        content: sampleContent,
        copyright: 'NIV Copyright Notice',
      },
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchFn.mock.calls[0]!;
    expect(calledUrl).toBe(
      'https://rest.api.bible/v1/bibles/niv-uuid-001/chapters/JHN.3?content-type=json&include-notes=false&include-titles=false'
    );
    expect((calledInit?.headers as Record<string, string>)['api-key']).toBe(FAKE_SECRET);

    await flush();
    expect(store.size).toBe(1);
  });

  it('serves cached response on edge-cache hit with zero upstream calls (independent of param order)', async () => {
    const { deps, fetchFn } = makeDeps();
    const { ctx, flush } = makeCtx();
    fetchFn.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            content: [{ name: 'verse', attrs: { number: '1' } }, { type: 'text', text: 'The Lord is my shepherd.' }],
            copyright: 'NLT Copyright Notice',
          },
        }),
        { status: 200 }
      )
    );

    const first = await handleRequest(
      new Request('https://bible-proxy.example/v1/chapter?translation=nlt&book=PSA&chapter=23'),
      makeEnv(),
      ctx,
      deps
    );
    expect(first.status).toBe(200);
    await flush();

    const second = await handleRequest(
      new Request('https://bible-proxy.example/v1/chapter?book=PSA&chapter=23&translation=nlt'),
      makeEnv(),
      ctx,
      deps
    );
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({
      data: {
        content: [{ name: 'verse', attrs: { number: '1' } }, { type: 'text', text: 'The Lord is my shepherd.' }],
        copyright: 'NLT Copyright Notice',
      },
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('resolves bible id once per isolate via /v1/bibles when env bible id is omitted', async () => {
    const { deps, fetchFn } = makeDeps();
    const { ctx, flush } = makeCtx();
    const env = makeEnv({ NIV_BIBLE_ID: undefined, NLT_BIBLE_ID: undefined });

    fetchFn
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { id: 'resolved-niv-id', name: 'New International Version', abbreviation: 'NIV' },
              { id: 'resolved-nlt-id', name: 'New Living Translation', abbreviation: 'NLT' },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ data: { content: [], copyright: 'NLT notice' } }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ data: { content: [], copyright: 'NLT notice' } }),
          { status: 200 }
        )
      );

    const r1 = await handleRequest(
      new Request('https://bible-proxy.example/v1/chapter?translation=nlt&book=JHN&chapter=1'),
      env,
      ctx,
      deps
    );
    expect(r1.status).toBe(200);
    await flush();

    const r2 = await handleRequest(
      new Request('https://bible-proxy.example/v1/chapter?translation=nlt&book=JHN&chapter=2'),
      env,
      ctx,
      deps
    );
    expect(r2.status).toBe(200);
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(fetchFn.mock.calls[0]![0]).toBe('https://rest.api.bible/v1/bibles');
    expect(fetchFn.mock.calls[1]![0]).toContain('/bibles/resolved-nlt-id/chapters/JHN.1');
    expect(fetchFn.mock.calls[2]![0]).toContain('/bibles/resolved-nlt-id/chapters/JHN.2');
  });

  it('enforces per-IP sliding-window rate limit and resets after window expires', async () => {
    const { deps, fetchFn, advanceTime } = makeDeps();
    const { ctx, flush } = makeCtx();
    fetchFn.mockImplementation(async () =>
      new Response(JSON.stringify({ data: { content: [], copyright: 'Notice' } }), { status: 200 })
    );

    const ipHeaders = { 'CF-Connecting-IP': '198.51.100.10' };
    for (let i = 0; i < RATE_LIMIT_MAX_REQUESTS; i++) {
      const ch = (i % 150) + 1;
      const res = await handleRequest(
        new Request(`https://bible-proxy.example/v1/chapter?translation=niv&book=PSA&chapter=${ch}`, {
          headers: ipHeaders,
        }),
        makeEnv(),
        ctx,
        deps
      );
      expect(res.status).toBe(200);
    }
    await flush();

    const blocked = await handleRequest(
      new Request('https://bible-proxy.example/v1/chapter?translation=niv&book=JHN&chapter=1', {
        headers: ipHeaders,
      }),
      makeEnv(),
      ctx,
      deps
    );
    expect(blocked.status).toBe(429);

    // Different IP is unaffected.
    const otherIp = await handleRequest(
      new Request('https://bible-proxy.example/v1/chapter?translation=niv&book=JHN&chapter=1', {
        headers: { 'CF-Connecting-IP': '198.51.100.11' },
      }),
      makeEnv(),
      ctx,
      deps
    );
    expect(otherIp.status).toBe(200);

    // After sliding window passes, original IP is allowed again.
    advanceTime(RATE_LIMIT_WINDOW_MS + 1);
    const recovered = await handleRequest(
      new Request('https://bible-proxy.example/v1/chapter?translation=niv&book=JHN&chapter=2', {
        headers: ipHeaders,
      }),
      makeEnv(),
      ctx,
      deps
    );
    expect(recovered.status).toBe(200);
  });

  it('maps upstream 429 and 500 and thrown errors to 503 without leaking API_BIBLE_KEY', async () => {
    const cases: Array<() => Promise<Response>> = [
      async () =>
        new Response(`rate limited for key ${FAKE_SECRET}`, { status: 429 }),
      async () =>
        new Response(`upstream boom key=${FAKE_SECRET}`, { status: 500 }),
      async () => {
        throw new Error(`network failure using ${FAKE_SECRET}`);
      },
    ];

    for (const impl of cases) {
      const { deps, fetchFn } = makeDeps();
      const { ctx } = makeCtx();
      fetchFn.mockImplementationOnce(impl);

      const res = await handleRequest(
        new Request('https://bible-proxy.example/v1/chapter?translation=niv&book=JHN&chapter=3'),
        makeEnv(),
        ctx,
        deps
      );
      expect(res.status).toBe(503);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      const text = await res.text();
      expect(text).not.toContain(FAKE_SECRET);
    }
  });

  it('returns 503 when API_BIBLE_KEY is missing', async () => {
    const { deps, fetchFn } = makeDeps();
    const { ctx } = makeCtx();
    const res = await handleRequest(
      new Request('https://bible-proxy.example/v1/chapter?translation=niv&book=JHN&chapter=3'),
      makeEnv({ API_BIBLE_KEY: undefined }),
      ctx,
      deps
    );
    expect(res.status).toBe(503);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

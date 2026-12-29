/**
 * Stateless Cloudflare Worker proxy for One Blue Thread (NIV & NLT via API.Bible).
 *
 * Security & privacy invariants:
 * - API_BIBLE_KEY lives solely in Cloudflare Worker secrets; never echoed in errors.
 * - Allowlists only NIV and NLT, canonical 66 USFM book codes, and integer chapters 1..150.
 * - Zero persistent user or IP logging (in-memory sliding-window counter only).
 * - Zero Math.random().
 * - Lives outside src/ so Metro/Expo never bundles it.
 */

export type AllowedTranslation = 'niv' | 'nlt';

export interface WorkerEnv {
  API_BIBLE_KEY?: string;
  NIV_BIBLE_ID?: string;
  NLT_BIBLE_ID?: string;
}

export interface WorkerCtx {
  waitUntil(promise: Promise<unknown>): void;
}

export interface WorkerCache {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
}

export interface RateLimiter {
  allow(key: string, nowMs: number): boolean;
}

export interface WorkerDeps {
  fetchFn?: typeof fetch;
  cache?: WorkerCache | null;
  now?: () => number;
  rateLimiter?: RateLimiter;
  bibleIdCache?: Map<AllowedTranslation, string>;
}

const API_BASE = 'https://rest.api.bible/v1';

export const ALLOWED_TRANSLATIONS: readonly AllowedTranslation[] = ['niv', 'nlt'];
export const CACHE_CONTROL_HEADER = 'public, max-age=604800'; // 7 days (< API.Bible 30-day rule)
export const RATE_LIMIT_MAX_REQUESTS = 60;
export const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_TRACKED_IPS = 1000;

export const VALID_USFM_BOOKS: ReadonlySet<string> = new Set([
  // Old Testament (39)
  'GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA',
  '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST', 'JOB', 'PSA', 'PRO',
  'ECC', 'SNG', 'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO',
  'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL',
  // New Testament (27)
  'MAT', 'MRK', 'LUK', 'JHN', 'ACT', 'ROM', '1CO', '2CO', 'GAL', 'EPH',
  'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM', 'HEB', 'JAS',
  '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD', 'REV',
]);

const BIBLE_MATCHERS: Record<AllowedTranslation, { abbr: string; pattern: RegExp }> = {
  niv: { abbr: 'NIV', pattern: /new international version/i },
  nlt: { abbr: 'NLT', pattern: /new living translation/i },
};

export function createRateLimiter(
  maxRequests: number = RATE_LIMIT_MAX_REQUESTS,
  windowMs: number = RATE_LIMIT_WINDOW_MS
): RateLimiter {
  const buckets = new Map<string, number[]>();

  return {
    allow(key: string, nowMs: number): boolean {
      const cutoff = nowMs - windowMs;
      if (buckets.size > MAX_TRACKED_IPS) {
        for (const [entryKey, timestamps] of buckets) {
          const active = timestamps.filter((t) => t > cutoff);
          if (active.length === 0) buckets.delete(entryKey);
          else buckets.set(entryKey, active);
        }
      }

      const prev = buckets.get(key) ?? [];
      const active = prev.filter((t) => t > cutoff);
      if (active.length >= maxRequests) {
        buckets.set(key, active);
        return false;
      }
      active.push(nowMs);
      buckets.set(key, active);
      return true;
    },
  };
}

const defaultRateLimiter = createRateLimiter();
const defaultBibleIdCache = new Map<AllowedTranslation, string>();

function stripSecret(message: string, secret: string | undefined): string {
  if (!secret) return message;
  return message.split(secret).join('[redacted]');
}

function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

function errorResponse(status: number, message: string, secret?: string, extraHeaders: Record<string, string> = {}): Response {
  return jsonResponse(
    { error: stripSecret(message, secret) },
    status,
    { 'Cache-Control': 'no-store', ...extraHeaders }
  );
}

function isAllowedTranslation(value: string): value is AllowedTranslation {
  return value === 'niv' || value === 'nlt';
}

function getClientKey(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return cfIp;
  const forwarded = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  return 'unknown';
}

async function resolveBibleId(
  translation: AllowedTranslation,
  env: WorkerEnv,
  apiKey: string,
  fetchFn: typeof fetch,
  bibleIdCache: Map<AllowedTranslation, string>
): Promise<string> {
  const envId = (translation === 'niv' ? env.NIV_BIBLE_ID : env.NLT_BIBLE_ID)?.trim();
  if (envId) return envId;

  const cached = bibleIdCache.get(translation);
  if (cached) return cached;

  const res = await fetchFn(`${API_BASE}/bibles`, {
    headers: { 'api-key': apiKey },
  });
  if (!res.ok) {
    throw new Error(`upstream_bibles_${res.status}`);
  }

  const body = (await res.json()) as {
    data?: Array<{ id?: string; name?: string; abbreviation?: string }>;
  };
  const matcher = BIBLE_MATCHERS[translation];
  const match = body.data?.find(
    (b) =>
      typeof b.id === 'string' &&
      b.id.length > 0 &&
      (b.abbreviation === matcher.abbr || (typeof b.name === 'string' && matcher.pattern.test(b.name)))
  );
  if (!match?.id) {
    throw new Error(`bible_not_found_${translation}`);
  }

  bibleIdCache.set(translation, match.id);
  return match.id;
}

export async function handleRequest(
  request: Request,
  env: WorkerEnv,
  ctx: WorkerCtx,
  deps: WorkerDeps = {}
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path !== '/v1/health' && path !== '/v1/chapter') {
    return errorResponse(404, 'Not found');
  }

  if (request.method !== 'GET') {
    return errorResponse(405, 'Method not allowed', undefined, { Allow: 'GET' });
  }

  if (path === '/v1/health') {
    return jsonResponse({ ok: true, translations: [...ALLOWED_TRANSLATIONS] }, 200, {
      'Cache-Control': 'no-store',
    });
  }

  const translationParam = (url.searchParams.get('translation') ?? '').trim().toLowerCase();
  if (!isAllowedTranslation(translationParam)) {
    return errorResponse(400, 'Invalid translation');
  }

  const bookParam = (url.searchParams.get('book') ?? '').trim().toUpperCase();
  if (!VALID_USFM_BOOKS.has(bookParam)) {
    return errorResponse(400, 'Invalid book code');
  }

  const chapterRaw = (url.searchParams.get('chapter') ?? '').trim();
  if (!/^\d+$/.test(chapterRaw)) {
    return errorResponse(400, 'Invalid chapter');
  }
  const chapter = Number(chapterRaw);
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > 150) {
    return errorResponse(400, 'Invalid chapter');
  }

  const now = deps.now ?? Date.now;
  const rateLimiter = deps.rateLimiter ?? defaultRateLimiter;
  if (!rateLimiter.allow(getClientKey(request), now())) {
    return errorResponse(429, 'Rate limit exceeded', undefined, { 'Retry-After': '60' });
  }

  const cache = deps.cache ?? null;
  const cacheUrl = `${url.origin}/v1/chapter?translation=${translationParam}&book=${bookParam}&chapter=${chapter}`;
  const cacheKey = new Request(cacheUrl, { method: 'GET' });

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  const apiKey = env.API_BIBLE_KEY?.trim();
  if (!apiKey) {
    return errorResponse(503, 'Translation service unavailable');
  }

  const fetchFn = deps.fetchFn ?? fetch;
  const bibleIdCache = deps.bibleIdCache ?? defaultBibleIdCache;

  try {
    const bibleId = await resolveBibleId(translationParam, env, apiKey, fetchFn, bibleIdCache);
    const upstreamUrl =
      `${API_BASE}/bibles/${encodeURIComponent(bibleId)}/chapters/${bookParam}.${chapter}` +
      `?content-type=json&include-notes=false&include-titles=false`;
    const upstreamRes = await fetchFn(upstreamUrl, {
      headers: { 'api-key': apiKey },
    });

    if (upstreamRes.status === 429) {
      return errorResponse(503, 'Translation quota temporarily reached', apiKey);
    }
    if (!upstreamRes.ok) {
      return errorResponse(503, 'Translation service unavailable', apiKey);
    }

    const upstreamBody = (await upstreamRes.json()) as {
      data?: { content?: unknown; copyright?: unknown };
    };
    if (!upstreamBody?.data || !Array.isArray(upstreamBody.data.content)) {
      return errorResponse(503, 'Translation service unavailable', apiKey);
    }

    const payload = {
      data: {
        content: upstreamBody.data.content,
        copyright:
          typeof upstreamBody.data.copyright === 'string'
            ? upstreamBody.data.copyright.trim()
            : undefined,
      },
    };

    const response = jsonResponse(payload, 200, {
      'Cache-Control': CACHE_CONTROL_HEADER,
    });

    if (cache) {
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
    }

    return response;
  } catch {
    return errorResponse(503, 'Translation service unavailable', apiKey);
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: WorkerCtx): Promise<Response> {
    const defaultCache = (globalThis as { caches?: { default?: WorkerCache } }).caches?.default ?? null;
    return handleRequest(request, env, ctx, { cache: defaultCache });
  },
};

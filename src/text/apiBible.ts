import { meta } from '../log/log';
import type { SqlDb } from '../log/db';
import { CANON } from './canon';
import {
  API_BIBLE_CACHE_MAX_AGE_MS,
  readCachedChapter,
  writeCachedChapter,
} from './chapterCache';
import { normalizeProxyUrl } from './proxyConfig';
import type { TextProvider, Verse } from './provider';

// Path A (§07): NIV & NLT via API.Bible, free non-commercial Starter tier.
// Two access modes:
//   1. Proxy mode (default): fetches one chapter at a time from our stateless
//      Cloudflare Worker proxy with zero API key on device.
//   2. BYOK direct mode: when a reader saves their own API.Bible key, fetches
//      directly from rest.api.bible using that key.
//
// Cache-on-read with 30-day refresh using the existing chapter_cache.fetched_at
// column (no schema migration). Bulk-downloading the translation is NOT
// permitted by the licence — there is deliberately no method here that fetches
// more than one chapter.
//
// Base host verified against docs.api.bible (2026-07-14): rest.api.bible.
//
// VERIFICATION: like esv.ts, direct calls against a real key have not yet been
// exercised in CI — every test mocks fetchFn (test/text.test.ts). Update or
// remove this note once live smoke tests run in S05.

const API_BASE = 'https://rest.api.bible/v1';

export type ApiBibleTranslation = 'niv' | 'nlt';

// Copyright notices are a condition of the licence (§07). Rendered under every
// chapter; the real string for the account's entitlement comes from the API's
// `copyright` field and replaces this default on first successful fetch.
export const NIV_NOTICE =
  'Scripture quotations taken from The Holy Bible, New International Version® NIV®. ' +
  'Copyright © 1973, 1978, 1984, 2011 by Biblica, Inc. Used by permission. All rights reserved worldwide.';

export const NLT_NOTICE =
  'Scripture quotations marked (NLT) are taken from the Holy Bible, New Living Translation, ' +
  'copyright ©1996, 2004, 2015 by Tyndale House Foundation. Used by permission of Tyndale House ' +
  'Publishers, Carol Stream, Illinois 60188. All rights reserved.';

const TRANSLATION_META: Record<
  ApiBibleTranslation,
  {
    cacheId: 'NIV' | 'NLT';
    metaKey: 'niv_bible_id' | 'nlt_bible_id';
    defaultNotice: string;
    label: 'NIV' | 'NLT';
    namePattern: RegExp;
  }
> = {
  niv: {
    cacheId: 'NIV',
    metaKey: 'niv_bible_id',
    defaultNotice: NIV_NOTICE,
    label: 'NIV',
    namePattern: /new international version/i,
  },
  nlt: {
    cacheId: 'NLT',
    metaKey: 'nlt_bible_id',
    defaultNotice: NLT_NOTICE,
    label: 'NLT',
    namePattern: /new living translation/i,
  },
};

export interface ApiBibleConfig {
  /** Personal API.Bible key (BYOK direct mode). When set, overrides proxyBaseUrl. */
  apiKey?: string | null;
  /** Base URL of the stateless Worker proxy (proxy mode when no apiKey). */
  proxyBaseUrl?: string | null;
  /** Translation to serve; defaults to 'niv' for backwards compatibility. */
  translation?: ApiBibleTranslation;
  db: SqlDb;
  fetchFn?: typeof fetch;
  now?: () => number;
}

interface ApiContentItem {
  type?: string;
  name?: string;
  attrs?: { verseId?: string; number?: string; style?: string };
  items?: ApiContentItem[];
  text?: string;
}

export class ApiBibleProvider implements TextProvider {
  private readonly translation: ApiBibleTranslation;
  private notice: string;
  private bibleId: string | null = null;

  constructor(private readonly cfg: ApiBibleConfig) {
    this.translation = cfg.translation ?? 'niv';
    this.notice = TRANSLATION_META[this.translation].defaultNotice;
  }

  async getChapter(book: string, ch: number): Promise<Verse[]> {
    const spec = TRANSLATION_META[this.translation];
    const cached = readCachedChapter(this.cfg.db, spec.cacheId, book, ch, {
      maxAgeMs: API_BIBLE_CACHE_MAX_AGE_MS,
      now: this.cfg.now,
    });
    if (cached) return cached;

    const usfm = CANON.find((b) => b.id === book)?.usfm;
    if (!usfm) throw new Error(`Unknown book id: ${book}`);

    const fetchFn = this.cfg.fetchFn ?? fetch;
    const personalKey = this.cfg.apiKey?.trim() || null;
    const proxyBase = normalizeProxyUrl(this.cfg.proxyBaseUrl);

    let res: Response;
    if (personalKey) {
      const bibleId = await this.resolveBibleId();
      const url =
        `${API_BASE}/bibles/${bibleId}/chapters/${usfm}.${ch}` +
        `?content-type=json&include-notes=false&include-titles=false`;
      res = await fetchFn(url, { headers: { 'api-key': personalKey } });
    } else if (proxyBase) {
      const url =
        `${proxyBase}/v1/chapter?translation=${this.translation}` +
        `&book=${encodeURIComponent(usfm)}&chapter=${ch}`;
      res = await fetchFn(url);
    } else {
      throw new Error(`${spec.label} is unavailable — no API key or proxy URL configured`);
    }

    if (!res.ok) throw new Error(`API.Bible ${res.status} for ${book} ${ch}`);

    const body = (await res.json()) as {
      data: { content: ApiContentItem[]; copyright?: string };
    };
    if (body.data.copyright) this.notice = body.data.copyright.trim();

    const verses = parseChapter(body.data.content, book, ch);
    if (verses.length === 0) throw new Error(`API.Bible returned no verses for ${book} ${ch}`);
    writeCachedChapter(this.cfg.db, spec.cacheId, book, ch, verses, this.cfg.now);
    return verses;
  }

  attribution(): string {
    return this.notice;
  }

  /** Resolved once per key, then cached in meta so later app opens skip the lookup. */
  private async resolveBibleId(): Promise<string> {
    if (this.bibleId) return this.bibleId;
    const spec = TRANSLATION_META[this.translation];
    const cached = meta.get(this.cfg.db, spec.metaKey);
    if (cached) {
      this.bibleId = cached;
      return cached;
    }
    const apiKey = this.cfg.apiKey?.trim();
    if (!apiKey) throw new Error(`Missing API.Bible key for ${spec.label}`);
    const resolved = await resolveApiBibleId(apiKey, this.translation, this.cfg.fetchFn ?? fetch);
    meta.set(this.cfg.db, spec.metaKey, resolved);
    this.bibleId = resolved;
    return resolved;
  }
}

/**
 * Resolves the UUID identifying NIV or NLT from the reader's own API.Bible
 * /v1/bibles listing instead of asking them to hunt it down manually.
 */
export async function resolveApiBibleId(
  apiKey: string,
  translation: ApiBibleTranslation,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const spec = TRANSLATION_META[translation];
  const res = await fetchFn(`${API_BASE}/bibles`, { headers: { 'api-key': apiKey } });
  if (!res.ok) throw new Error(`API.Bible ${res.status} listing bibles`);
  const body = (await res.json()) as { data: Array<{ id: string; name: string; abbreviation?: string }> };
  const match = body.data.find((b) => b.abbreviation === spec.label || spec.namePattern.test(b.name));
  if (!match) throw new Error(`No ${spec.label} translation available for this API.Bible key`);
  return match.id;
}

/** Backwards-compatible wrapper for resolving the NIV bible id. */
export async function resolveNivBibleId(apiKey: string, fetchFn: typeof fetch = fetch): Promise<string> {
  return resolveApiBibleId(apiKey, 'niv', fetchFn);
}

/**
 * Flatten API.Bible's nested JSON content into verses. Verse starts
 * are marked by `verse` items carrying attrs.number; text accrues to
 * the current verse. Paragraph starts map from `para` blocks.
 */
export function parseChapter(content: ApiContentItem[], book: string, ch: number): Verse[] {
  const verses: Verse[] = [];
  let current: Verse | null = null;

  const walk = (items: ApiContentItem[], newParagraph: { flag: boolean }): void => {
    for (const item of items) {
      if (item.name === 'para' || item.type === 'para') newParagraph.flag = true;
      if (item.name === 'verse' && item.attrs?.number) {
        const n = Number(item.attrs.number);
        if (!Number.isNaN(n)) {
          current = { book, chapter: ch, verse: n, text: '' };
          if (newParagraph.flag) current.paragraphStart = true;
          newParagraph.flag = false;
          verses.push(current);
        }
      } else if (item.type === 'text' && item.text && current) {
        current.text = `${current.text} ${item.text}`.replace(/\s+/g, ' ').trim();
      }
      if (item.items) walk(item.items, newParagraph);
    }
  };

  walk(content, { flag: false });
  return verses.filter((v) => v.text.length > 0);
}

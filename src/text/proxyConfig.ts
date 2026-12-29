/**
 * Public base URL of the stateless Cloudflare Worker proxy for NIV & NLT
 * (proxy/api-bible-worker/). Empty string when not yet deployed — callers
 * treat empty as "proxy disabled" and fall back cleanly to bundled WEB
 * unless the reader saved a personal API.Bible key.
 *
 * Normalized with no trailing slash so path concatenation is deterministic.
 */
export function normalizeProxyUrl(raw: string | null | undefined): string {
  return (raw ?? '').trim().replace(/\/+$/, '');
}

export const DEFAULT_BIBLE_PROXY_URL: string = normalizeProxyUrl(
  typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_BIBLE_PROXY_URL : undefined,
);

# One Blue Thread — API.Bible Worker Proxy

Stateless Cloudflare Worker that proxies single-chapter **NIV** and **NLT** requests to `rest.api.bible` without shipping `API_BIBLE_KEY` inside the open-source app.

## Endpoints

- `GET /v1/health` — returns `{ ok: true, translations: ["niv", "nlt"] }`
- `GET /v1/chapter?translation=niv|nlt&book=<USFM>&chapter=<1..150>` — returns `{ data: { content, copyright } }` with `Cache-Control: public, max-age=604800` (7 days)

## Deploy (4 steps)

Run from `proxy/api-bible-worker/` using Wrangler (`npx wrangler` works without installing project deps):

1. **Sign in to Cloudflare**
   ```sh
   npx wrangler login
   ```
2. **Store your API.Bible key as a Worker secret** (never put it in `wrangler.toml` or git)
   ```sh
   npx wrangler secret put API_BIBLE_KEY
   ```
3. **Deploy the Worker**
   ```sh
   npx wrangler deploy
   ```
   Copy the printed `https://one-blue-thread-bible.<subdomain>.workers.dev` URL into `src/text/proxyConfig.ts` (or set `EXPO_PUBLIC_BIBLE_PROXY_URL`).
4. **Smoke check**
   ```sh
   curl -i "https://one-blue-thread-bible.<subdomain>.workers.dev/v1/health"
   curl -s "https://one-blue-thread-bible.<subdomain>.workers.dev/v1/chapter?translation=niv&book=JHN&chapter=3" | head -c 400
   ```

## Privacy & Limits

- Zero persistent user or IP logging.
- Only `niv` and `nlt`, canonical 66 USFM book codes, and integer chapters `1..150` are allowed.
- In-memory per-IP rate limit: 60 requests per minute (supports a 14-chapter travel cache top-up).
- Upstream errors and quota exhaustion return `503` without echoing `API_BIBLE_KEY`.
- Optional: uncomment `NIV_BIBLE_ID` / `NLT_BIBLE_ID` in `wrangler.toml` to skip the once-per-isolate `/v1/bibles` lookup.

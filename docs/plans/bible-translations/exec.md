# Execute Bible Translations (zero-key NIV & NLT proxy, 14-chapter travel cache, offline visualizer, onboarding picker, BYOK ESV)

Grade: C3 — 5 ordered slices across proxy, text/cache layer, Settings, Library, onboarding, Read, and docs (~20 files, 3 hotspots: `Read.tsx`, `TranslationSection.tsx`, `services/index.ts`; zero DB schema migration since `chapter_cache.fetched_at` already exists, zero notification/backup crypto changes, zero new app npm dependencies).

## Requirements

1. As a new or existing reader, I want to read in **NIV** or **NLT** immediately without creating an API.Bible account or pasting an API key, so switching translations is effortless.
2. As the app owner hosting NIV/NLT on API.Bible's free non-commercial Starter tier (5,000 calls/month, up to 3 licensed Bibles), I want my `API_BIBLE_KEY` kept strictly off-device inside a stateless $0 Cloudflare Worker proxy with allowlisted translations, edge caching, per-IP rate limiting, and zero user logging, so the open-source APK never leaks credentials and the monthly quota stretches cleanly.
3. As a reader and license-compliant publisher, I want cached API.Bible chapters in SQLite `chapter_cache` to refresh after 30 days (using the existing `fetched_at` column, no migration) and always show the publisher's required copyright notice.
4. As a reader preparing for a 1–2 week trip offline, I want NIV/NLT to maintain a **14-chapter rolling lookahead** ahead of my current reading (continuing smoothly into my queued `next_book` near a book's end), populated quietly in the background when online or on demand via a **"Prepare next 14 chapters"** button in Settings — while staying license-safe (never bulk-downloading whole Bibles; ESV bounded strictly within Crossway's `≤500 consecutive verses` and `≤50% of any book` ceiling).
5. As a reader checking offline readiness before travelling, I want to **visualize what is available offline** in two natural places: a summary + upcoming range in **Settings › Bible translation** (e.g. `Ready offline: 14 of 14 upcoming chapters (John 4 – John 17)` + `Entire Bible always offline in WEB`) and a subtle cached-chapter dot + count on each book's **Library** chapter grid (`12 of 21 chapters ready offline in NIV`).
6. As an offline reader (or when the shared quota is temporarily reached), I want any valid cached chapter (<30 days) to open offline, and any uncached/unavailable chapter to fall back cleanly to bundled **WEB** with a quiet single-line notice (`"Showing WEB — NIV unavailable right now"`), never blocking reading.
7. As a reader who prefers **ESV** or wants to use my own personal API.Bible key, I want a clear step-by-step `KeyGuide` for `api.esv.org` and an optional collapsible `"Use my own API.Bible key"` escape hatch in Settings.
8. As a brand-new reader in first-run onboarding, I want a simple translation picker on `FirstReadingScreen` (NIV, NLT, or offline WEB — while keeping `"Try Psalm 23"` 1-tap instant and zero network required during onboarding), and plain privacy disclosure in Settings and `docs/what-thread-asks-you.html`.

Testing decisions: Vitest (`node` environment) with `better-sqlite3` for SQLite cache/TTL tests and mocked `fetch` / Cache API for the Worker proxy and `ApiBibleProvider`; contract/palette/voice pins in `uiContracts`, `appearancePalette`, and `brandVoice`; Inspector emulator check on AVD `edition` (`com.sngugi.thread.dev`, synthetic data only) plus live NIV/NLT/ESV smoke test after owner deploys the Cloudflare Worker.

## Protocol

Use one fresh session (or delegated worker) per slice in order (`S01 → S02 → S03 → S04 → S05`). Read only `AGENTS.md`, this protocol, the slice, `git status --short`, `git log --oneline -5`, and named files. Do not read `plan.html`, other slices, project status/history, or `../thread-plan_3.html` unless the slice names that dependency. Append one bounded `PROGRESS.md` entry (`SNN status | files N | focused result | suite result | types result | gap …`, ≤80 tokens), return the Builder report at most 150 tokens, and stop.

Run the slice's focused tests, `npm test`, and `npm run typecheck` before every commit.

## Standing decisions

- Branch/worktree/PR policy: `feat/bible-translations` in a sibling build worktree branched from `main` **after `everyday-bugs` (`4c70ae3`) merges**; 5 ordered commits (`S01 → S02 → S03 → S04 → S05`), 1 PR, release tag with a 1–2 line `What's new` entry (reader-visible feature).
- Hard rules: `events` append-only; zero DB schema migration (`chapter_cache.fetched_at` and `meta` already exist); no `Math.random()`; `test/boundaries.test.ts` stays green; NEVER commit `API_BIBLE_KEY` anywhere in the repo or APK; no new app dependencies in `package.json`.
- `#167` disposition: this plan delivers parts 2 & 3 of `#167` (NIV/NLT/ESV) plus a simple translation picker in first-run onboarding; any broader first-run app tour remains separate (comment on `#167` rather than auto-closing unless the owner closes it).
- External deploy gate: the owner runs `wrangler login`, `wrangler secret put API_BIBLE_KEY`, and `wrangler deploy` once to obtain the public Worker URL for `src/text/proxyConfig.ts` and complete the live NIV/NLT/ESV smoke test in S05.
- Parallel waves: none (serial `S01 → S02 → S03 → S04 → S05`).
- Unverifiable steps: record a gap; never claim a pass.
- Cross-slice integration owner: Foreman (`inline`).

## Queue fit

Checked 2026-12-29 against the Build queue (#84) and all 5 unshipped handoffs (`housekeeping`, `canonical-names`, `project-kit-sync`, `deep-bugs`, `everyday-bugs`). Recommended position: **last, after `everyday-bugs` (`4c70ae3`)**.

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| `canonical-names` (`cf2e009`) | Renames `src/knot/TranslationSection.tsx` → `src/settings/TranslationSection.tsx`, `src/flow/Flow.tsx` → `src/read/Read.tsx`, `src/flow/ArrivalZone.tsx` → `src/read/ArrivalZone.tsx`, `test/ui-contracts.test.ts` → `test/uiContracts.test.ts`, `test/brand-voice.test.ts` → `test/brandVoice.test.ts`, and updates `docs/CONTEXT.md`. | Build after `canonical-names` merges; use the final canonical paths with zero merge conflict. |
| `deep-bugs` (`850cd47`) | Touches `src/services/index.ts`, `src/read/Read.tsx`, and `test/uiContracts.test.ts`. | Re-read those 3 files after `deep-bugs` merges before S02/S04. |
| `everyday-bugs` (`4c70ae3`) | Touches `src/library/Library.tsx`, `src/read/Read.tsx`, and `test/uiContracts.test.ts`. | Re-read `Library.tsx` and `Read.tsx` after `everyday-bugs` merges before S03/S04. |

No overlap: `housekeeping` (`fd094cd`), `project-kit-sync` (`ee96526`) (other than `docs/plans/README.md`).

## Slices

Run in order: `S01 → S02 → S03 → S04 → S05`.

## S01 — Stateless Cloudflare Worker proxy (`proxy/api-bible-worker/`) + unit tests

Depends: none. Worker: `slice-builder`.

Outcome: A standalone, zero-logging Cloudflare Worker under `proxy/api-bible-worker/` that safely proxies single-chapter NIV & NLT requests to `rest.api.bible` using a Cloudflare secret, with edge caching, allowlisting, and per-IP rate limiting — fully unit-tested in Vitest.
Demo: `npx vitest run test/bibleProxy.test.ts` exercises allowlist, validation, edge-cache hit/miss, rate limit, error masking, and upstream forwarding.
Safety/recovery: `API_BIBLE_KEY` lives only in Cloudflare Worker secrets (never in code/config); error responses strip any secret string; `proxy/` sits outside `src/` so Metro/Expo never bundles it.

### Files

- `proxy/api-bible-worker/worker.ts` — NEW — Exports pure `handleRequest(request, env, ctx, deps)` and default Cloudflare Worker `{ fetch }`:
  - `GET /v1/health` → `200 { ok: true, translations: ['niv', 'nlt'] }`
  - `GET /v1/chapter?translation=niv|nlt&book=<USFM>&chapter=<N>`:
    - Only `GET` (else `405`).
    - Validates `translation` in allowlist `['niv', 'nlt']`, `book` in the 66 USFM book codes, and integer `chapter` `1..150` (else `400`).
    - Lightweight per-IP sliding-window rate limit (e.g. 60 req/min per IP — high enough to support a 14-chapter travel top-up cleanly while stopping abuse; returns `429` if exceeded; never logs IPs).
    - Checks Cloudflare Cache API (`caches.default`) first; on miss, reads `env.NIV_BIBLE_ID` / `env.NLT_BIBLE_ID` (or resolves once per isolate via `/v1/bibles` with `env.API_BIBLE_KEY`), fetches `https://rest.api.bible/v1/bibles/${bibleId}/chapters/${book}.${chapter}?content-type=json&include-notes=false&include-titles=false`, returns `200` JSON `{ data: { content, copyright } }` (exact `ApiBibleProvider` shape) with `Cache-Control: public, max-age=604800` (7 days, within API.Bible's 30-day refresh rule) and caches it via `ctx.waitUntil`.
    - Returns `503` on upstream error/quota exhaustion without ever echoing `env.API_BIBLE_KEY`.
    - Zero `Math.random()`, zero persistent user/IP logging.
- `proxy/api-bible-worker/wrangler.toml` — NEW — Minimal Wrangler config (`name = "one-blue-thread-bible"`, `main = "worker.ts"`, `compatibility_date`), commenting `API_BIBLE_KEY` secret and optional `NIV_BIBLE_ID`/`NLT_BIBLE_ID` vars.
- `proxy/api-bible-worker/README.md` — NEW — Concrete 4-step deploy guide (`wrangler login`, `wrangler secret put API_BIBLE_KEY`, `wrangler deploy`, `curl` smoke check).
- `test/bibleProxy.test.ts` — NEW — Unit tests covering health endpoint, allowlist rejection (`esv`/`foo` → 400), invalid book/chapter → 400, non-GET → 405, cache miss → upstream fetch + cache write, cache hit → 0 upstream calls, rate limit → 429, upstream 429/500 → 503 with zero key leakage.

### Tests

- `test/bibleProxy.test.ts` — exercises every endpoint, validation guard, cache hit/miss, rate limit, and key-stripping error path with injectable fake `fetch` and cache.

### Stop inspecting when

- Worker handlers, Wrangler config, deploy README, and unit tests are in place and green.

### Verify

- `npx vitest run test/bibleProxy.test.ts`
- `npm test` and `npm run typecheck`

### Done when

- Gate is green, `proxy/` sits cleanly outside `src/`, and zero secrets appear in the repo.
- Acceptance story #2 is satisfied.
- Rollback: Revert the S01 commit.

## S02 — NLT support, 30-day `chapter_cache` TTL, proxy + BYOK `ApiBibleProvider`, and 14-chapter rolling lookahead engine

Depends: S01. Worker: `slice-builder`.

Outcome: `src/text/` supports `'niv' | 'nlt' | 'esv' | null`; NIV and NLT work via the built-in proxy with zero user key (or via direct `rest.api.bible` if the reader saved a personal key); cached API.Bible chapters expire after 30 days using existing `chapter_cache.fetched_at`; pure cache-inspection and 14-chapter rolling lookahead helpers power both background travel caching and offline visualizers.
Demo: Unit tests prove proxy-backed NIV & NLT fetch with no key header, personal-key direct override, 30-day cache expiry & offline WEB fallback, 14-chapter lookahead rolling into `next_book` (and ESV's `≤500 verses` & `≤50% book` cap), and `listValidCachedChapters` / `countCachedForWindow`.
Safety/recovery: Zero DB schema migration; prefetch runs sequentially, skips already-valid chapters, supports `AbortSignal`, and stops immediately on first offline/network/429/503 failure without disturbing active reading.

### Files

- `src/text/proxyConfig.ts` — NEW — Exports `DEFAULT_BIBLE_PROXY_URL` (reads `process.env.EXPO_PUBLIC_BIBLE_PROXY_URL` or public Worker URL string, normalized with no trailing slash; empty string when not yet deployed).
- `src/text/chapterCache.ts` — MODIFY —
  - Export `API_BIBLE_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000`.
  - Update `readCachedChapter(db, translation, book, ch, opts?)` to check `fetched_at` against `opts.maxAgeMs` (`now() - fetched_at > maxAgeMs` → return `null`).
  - Export `listValidCachedChapters(db, translation, book, opts?): number[]` — returns sorted chapter numbers for `book` whose `fetched_at` is within `maxAgeMs` (powers Library chapter-grid dots & count).
  - Export `countCachedForWindow(db, translation, targets, opts?): { cached: number; total: number; missing: ChapterTarget[] }` — powers Settings `"Ready offline: X of 14 upcoming chapters"` summary.
- `src/text/lookahead.ts` — NEW — Pure, testable rolling-window prefetch module:
  - `DEFAULT_LOOKAHEAD_CHAPTERS = 14` (2 full weeks at 1 chapter/day for NIV & NLT).
  - `computeLookaheadTargets(cursor: { book: string; chapter: number }, nextBook: string | null, provider: 'niv' | 'nlt' | 'esv'): ChapterTarget[]`:
    - For `'niv'` / `'nlt'`: up to 14 chapters starting at `cursor` (`cursor.chapter .. end of book`), and if fewer than 14 remain in the current book and `nextBook` is set, continues into `nextBook` (`chapter 1..`) until 14 chapters total (using `bundledChapterCount`).
    - For `'esv'`: strictly complies with Crossway's published terms — never crosses into `nextBook`, caps count at `Math.max(1, Math.floor(bundledChapterCount(cursor.book) / 2))`, and stops adding chapters once estimated WEB verse count would exceed `450` verses (`≤500` consecutive-verse limit).
  - `prefetchLookahead(deps, opts): Promise<{ fetched: number; skipped: number; stoppedOnError: boolean }>` — skips already validly cached chapters, fetches missing ones sequentially via the primary licensed provider (not bundled WEB), reports progress via `onProgress({ cached, total })`, honours `AbortSignal`, and stops cleanly on the first error (offline/429/503).
- `src/text/apiBible.ts` — MODIFY — Generalize `ApiBibleTranslation = 'niv' | 'nlt'`, add `NLT_NOTICE` alongside `NIV_NOTICE`, support **proxy mode** (`proxyBaseUrl` + no `apiKey`, zero `api-key` header) and **BYOK direct mode** (`apiKey` set, `resolveApiBibleId(apiKey, translation, fetchFn)`, per-translation `niv_bible_id` / `nlt_bible_id` in `meta`), and pass `{ maxAgeMs: API_BIBLE_CACHE_MAX_AGE_MS, now: this.cfg.now }` to `readCachedChapter`.
- `src/text/translationService.ts` — MODIFY — Expand `Provider = 'niv' | 'nlt' | 'esv'`, add `setBuiltIn('niv' | 'nlt')`, `clearKey(provider)`, `usesOwnKey(provider)`, validate/store `'nlt'`, and update `migrateLegacyProviderKey`.
- `src/text/index.ts` & `src/services/index.ts` — MODIFY — *(re-read `src/services/index.ts` after `deep-bugs` merges)* Support `'niv' | 'nlt' | 'esv' | null` and `proxyBaseUrl` in `createTextProvider` (BYOK wins when key present; else built-in proxy for `niv`/`nlt`; always chain `BundledProvider(WEB)` as offline floor). Expose a small helper on `Services` (or pass `db` + primary provider) so Read and Settings can inspect cache status and trigger `prefetchLookahead`.
- `test/text.test.ts`, `test/translationService.test.ts`, `test/lookahead.test.ts` (NEW) — Focused TDD tests for NLT, proxy mode, BYOK override, 30-day cache expiry + offline fallback, 14-chapter window crossing into `next_book`, ESV `≤50% book` & `≤450 verse` cap, abort/error stop, and `listValidCachedChapters`.

### Tests

- `npx vitest run test/text.test.ts test/translationService.test.ts test/lookahead.test.ts test/boundaries.test.ts`

### Stop inspecting when

- All text/cache/lookahead modules, service wiring, and unit tests pass cleanly.

### Verify

- `npx vitest run test/text.test.ts test/translationService.test.ts test/lookahead.test.ts test/boundaries.test.ts`
- `npm test` and `npm run typecheck`

### Done when

- Gate is green, zero DB migrations added, and all proxy/BYOK/TTL/lookahead invariants are tested.
- Acceptance stories #1, #3, and the engine half of #4 are satisfied.
- Rollback: Revert the S02 commit.

## S03 — Settings (`TranslationSection` + `KeyGuide`) & Library offline visualizer

Depends: S02. Worker: `slice-builder`.

Outcome: Settings › Bible translation lets readers switch to **NIV**, **NLT**, or **WEB** in one tap, shows exact offline readiness (`Ready offline: X of 14 upcoming chapters (Book C1 – Book C2)` + `Entire Bible always offline in WEB`), offers a **"Prepare next 14 chapters"** travel top-up button with inline progress, keeps optional BYOK + improved ESV `KeyGuide`; and **Library's book page** (`Library.tsx`) visualizes cached chapters with a count line (`12 of 21 chapters ready offline in NIV`) and a subtle dot on each cached chapter tile.
Demo: Open Settings › Bible translation (Day & Night) → pick NIV/NLT in 1 tap, see offline readiness summary + `"Prepare next 14 chapters"`, expand optional personal key; open Library › current book → see `X of N chapters ready offline in NIV` and dots on cached chapter cells.
Safety/recovery: Top-up cancels cleanly on unmount; offline/error shows a quiet message and never disrupts reading or clears existing valid cache.

### Files

*(post-`canonical-names` paths; re-read `Library.tsx` after `everyday-bugs` merges)*

- `src/settings/TranslationSection.tsx` — MODIFY —
  - 1-tap radio cards: **NIV** (`New International Version — free, fetches chapters online`), **NLT** (`New Living Translation — free, fetches chapters online`), **World English Bible (WEB)** (`Public domain — always offline`), **ESV** (`English Standard Version — requires free api.esv.org key`).
  - When active translation is licensed (`niv`, `nlt`, or `esv`), show a quiet **Offline availability** block right below `Reading in <Name>`:
    - Summary line: `Ready offline: <cached> of <total> upcoming chapters (<firstRef> – <lastRef>)` (refreshes within 30 days) + `Entire Bible always offline in WEB`.
    - Secondary button **`Prepare next 14 chapters`** (for NIV/NLT; or **`Prepare upcoming chapters`** for ESV) when `cached < total` (or to refresh before a trip), showing inline progress (`Caching 6 of 14…`), cancelling cleanly on unmount, and showing a quiet note if offline/unavailable.
  - For NIV/NLT editing: immediate `"Use NIV"` / `"Use NLT"` via `translation.setBuiltIn(picked)`, 1-line privacy note (*"Fetches one chapter at a time; your reading history and notes stay on your device."*), and a quiet collapsible `"Use my own API.Bible key"` disclosure (with `KeyGuide`, key input, `"Verify and save"`, and `"Use built-in access instead"` when a personal key is saved).
  - Keep `KeyGuide` + `"Verify and save"` for ESV, and keep `onDirty` accurate.
- `src/ui/KeyGuide.tsx` — MODIFY — Support `'niv' | 'nlt' | 'esv'`; concrete step-by-step instructions for `api.esv.org` and optional personal `api.bible` Starter key.
- `src/library/Library.tsx` — MODIFY — On the book page (around lines 633–675), when the active translation is licensed (`niv`, `nlt`, `esv`):
  - Read `cachedSet = new Set(listValidCachedChapters(db, source, book, { maxAgeMs: API_BIBLE_CACHE_MAX_AGE_MS }))` (memoized on `db`, `source`, `book`, `refreshKey`).
  - Under `Chapters` heading (or in the book subtitle), show a subtle muted line: `${cachedSet.size} of ${n} chapters ready offline in ${source}` (respecting `readerTone` / Day & Night palette).
  - Inside each chapter cell `c` in `cachedSet`, render a subtle 4–5 pt accent dot (`p.accent` / `tokens.color.thread`, `pointerEvents="none"`) at the bottom-centre of the cell, and include `, ready offline` in that cell's `accessibilityLabel`. (When reading in WEB, skip the dot/count since the entire Bible is always offline.)
- `test/uiContracts.test.ts`, `test/appearancePalette.test.ts`, `test/brandVoice.test.ts`, `docs/brand-voice-inventory.json` — MODIFY as needed (ensure zero hardcoded hex/fixed tokens violating `appearancePalette.test.ts` and all copy surfaces pass `brandVoice.test.ts`).

### Tests

- `npx vitest run test/uiContracts.test.ts test/appearancePalette.test.ts test/brandVoice.test.ts`

### Stop inspecting when

- Settings UI, `KeyGuide`, Library cached-chapter dots/count, and contract/palette/voice tests are green.

### Verify

- `npx vitest run test/uiContracts.test.ts test/appearancePalette.test.ts test/brandVoice.test.ts`
- `npm test` and `npm run typecheck`

### Done when

- Gate is green and both offline visualizers follow Day/Night palette and accessibility rules.
- Acceptance stories #5 and #7 are satisfied.
- Rollback: Revert the S03 commit.

## S04 — Onboarding translation picker + Read background lookahead & quiet fallback notice

Depends: S03. Worker: `slice-builder`.

Outcome: First-run onboarding lets new readers pick **NIV**, **NLT**, or **WEB** right on `FirstReadingScreen` (tapping the existing `"Bible translation"` row) without slowing down `"Try Psalm 23"` or requiring network; opening `Read` online quietly tops up the rolling lookahead window in the background; and whenever a licensed translation falls back to WEB (offline or quota reached), `Read` shows `'WEB'` and a quiet single-line notice (`"Showing WEB — NIV unavailable right now"`).
Demo: Tap `"Bible translation"` on onboarding `FirstReadingScreen` → pick NIV/NLT/WEB → opens first reading; online Read silently fills upcoming chapters in `chapter_cache`; offline uncached NIV chapter shows `'WEB'` badge and `"Showing WEB — NIV unavailable right now"`.
Safety/recovery: Onboarding validates strictly against bundled WEB chapter counts (never fails offline); background lookahead aborts cleanly on unmount or provider change.

### Files

*(re-read `src/read/Read.tsx` after `deep-bugs` & `everyday-bugs` merge)*

- `src/onboarding/types.ts` & `src/onboarding/initialise.ts` — MODIFY — Add `translation: 'niv' | 'nlt' | null` to `OnboardingDraft` (default `null` = WEB) and optional `translation?: 'niv' | 'nlt' | null` to `FirstReadingChoice`; write `meta.set(db, 'text_provider', choice.translation)` inside `initialiseReading`'s transaction when set (never requiring network during onboarding).
- `src/onboarding/screens/BooksScreen.tsx` & `src/onboarding/OnboardingFlow.tsx` — MODIFY — Turn the existing static `"Bible translation"` `View` in `FirstReadingScreen` into a tappable `Pressable` with a chevron opening a `Sheet` with **World English Bible (WEB)**, **NIV** (`New International Version`), and **NLT** (`New Living Translation`), plus note *"ESV is available later in Settings with a free key."* Wire `draft.translation` through `OnboardingFlow` → `initialiseReading` (leaving `"Try Psalm 23"` instant offline WEB).
- `src/read/Read.tsx` & `src/read/ArrivalZone.tsx` — MODIFY —
  - Derive `servedSource = session.portionSources[0]?.source ?? (provider ? provider.toUpperCase() : 'WEB')` and `fallbackNotice = provider && servedSource === 'WEB' ? \`Showing WEB — ${provider.toUpperCase()} unavailable right now\` : null`.
  - Pass `translation={servedSource}`, matching `translationName`, and `fallbackNotice` to `ArrivalZone` (rendered as a quiet muted single line respecting `readerPalette` and `accessibilityLiveRegion="polite"`).
  - After `session.status === 'ready'` and `servedSource !== 'WEB'` (online licensed read succeeded), schedule a quiet background `prefetchLookahead(...)` with `AbortController` cancelled on unmount/provider change so the 14-chapter rolling window stays topped up effortlessly without blocking initial paint or scroll.
- `test/initialise.test.ts`, `test/uiContracts.test.ts`, `test/appearancePalette.test.ts`, `test/brandVoice.test.ts` — MODIFY — Add TDD tests for `initialiseReading` saving `'niv'`/`'nlt'`/`null`, and contract tests for the onboarding sheet, Read fallback notice, and background lookahead wiring.

### Tests

- `npx vitest run test/initialise.test.ts test/uiContracts.test.ts test/appearancePalette.test.ts test/brandVoice.test.ts`

### Stop inspecting when

- Onboarding picker, Read fallback notice, background lookahead hook, and all contract tests pass.

### Verify

- `npx vitest run test/initialise.test.ts test/uiContracts.test.ts test/appearancePalette.test.ts test/brandVoice.test.ts`
- `npm test` and `npm run typecheck`

### Done when

- Gate is green and both onboarding and Read paths handle offline gracefully.
- Acceptance stories #4, #6, and the onboarding half of #8 are satisfied.
- Rollback: Revert the S04 commit.

## S05 — Privacy docs, emulator check, owner deploy & live smoke-test gate, and `What's new`

Depends: S04. Worker: `inline` (Foreman + Inspector on emulator + owner Worker deploy gate).

Outcome: Privacy disclosures honestly describe bundled WEB vs stateless NIV/NLT proxy vs BYOK ESV; emulator Inspector verifies onboarding picker, Settings translation & offline readiness UI, Library cached-chapter dots, and offline WEB fallback notice in Day & Night; once the owner deploys the Worker and supplies the public URL, live NIV/NLT/ESV smoke tests pass and `What's new` is added for the release tag.
Demo: All Inspector emulator checks pass on AVD `edition` (`com.sngugi.thread.dev`, synthetic data); real NIV & NLT chapters + `"Prepare next 14 chapters"` succeed through the deployed Worker; `What's new` entry passes `test/whatsNew.test.ts`.
Safety/recovery: Owner keeps `API_BIBLE_KEY` solely in Cloudflare Worker secrets; clearing `DEFAULT_BIBLE_PROXY_URL` disables proxy mode cleanly back to WEB + BYOK.

### Files

- `docs/what-thread-asks-you.html` — MODIFY — Add plain-language disclosure explaining bundled WEB (100% offline, zero network) vs NIV/NLT via the stateless translation proxy (sends only translation, book, and chapter — zero logs, zero reading history; rolling 14-chapter cache refreshes within 30 days) vs BYOK ESV (`api.esv.org`).
- `docs/CONTEXT.md` — MODIFY — Update `**Licensed translation**` to cover NIV & NLT via API.Bible (built-in stateless proxy or personal key, rolling 14-chapter offline buffer with 30-day refresh) and ESV via `api.esv.org`.
- `src/text/proxyConfig.ts` — MODIFY (once owner deploys Worker) — Set `DEFAULT_BIBLE_PROXY_URL` to the deployed `workers.dev` URL; remove `"never been exercised against a real key"` comments in `apiBible.ts` / `esv.ts` after live smoke-test passes.
- `src/whatsNew/index.ts` — MODIFY (at release tag) — Add 1–3 plain operational lines ≤120 chars each (e.g. `"Read in NIV or NLT without an API key, with up to 14 chapters cached ahead for travel."` / `"See which chapters are ready offline in Settings and each book's Library page."`).

### Inspector emulator check (AVD `edition`, dev app, synthetic data)

- Fresh-install onboarding (`FirstReadingScreen`): tap `"Bible translation"` → confirm WEB / NIV / NLT sheet opens, selects cleanly, and opens first reading.
- Settings › Bible translation (Day + Night): confirm 1-tap NIV/NLT/WEB cards, offline readiness summary, `"Prepare next 14 chapters"` button, collapsible `"Use my own API.Bible key"`, and ESV `KeyGuide`.
- Library › Book page (Day + Night, with synthetic cached chapters in SQLite): confirm `X of N chapters ready offline in NIV` and subtle dots on cached chapter tiles (and absent on WEB).
- Offline fallback (airplane mode / unreachable proxy on uncached NIV chapter, Day + Night): confirm Read shows `'WEB'` badge and `"Showing WEB — NIV unavailable right now"` without blocking reading.
- Live smoke-test (after owner deploys Worker with `API_BIBLE_KEY`): fetch real NIV & NLT chapters + test `"Prepare next 14 chapters"`, confirm verses, copyright notice, and Library dots update cleanly; optionally test a real ESV key in Settings.

### Verify

- `npm test`, `npm run typecheck`, `npx vitest run test/whatsNew.test.ts`
- Inspector emulator check passes.
- Live smoke-test passes against the deployed Worker (and optional ESV key).

### Done when

- Docs, emulator check, live smoke test, and `What's new` are green; PR merges and release tag publishes.
- Acceptance story #8 is satisfied (comment on `#167` listing what shipped and noting any remaining broader onboarding tour).
- Rollback: Revert S05 commit (or clear `DEFAULT_BIBLE_PROXY_URL` to fall back cleanly to bundled WEB + BYOK).

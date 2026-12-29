# Execute Book Editions · Wave 1 (Ruth & Jonah)

Grade: C4 Programme — multi-wave Book Editions architecture (acyclic `dedicated.ts` → `scene.ts` → `editions.ts` registry + repeatable headless plate script + playbook), frozen `WORD_MAP_VERSION` 1 → 2 contract bump (strictly additive Tier-2 invariant), 7 slices (`S01 → S07`), ~24 files across 4 layers (`ui/art`, `tapestry`, `scripts`, `whatsNew`, `test`, `docs`), 0 shared hotspots, and 20 frozen visual reference plates in `docs/plans/book-editions-ruth-jonah/plates/`.

## Requirements

### Stories

1. As a reader browsing Library, I want Ruth and Jonah to have bespoke gold-stamped covers and opening bookmarks (`#101`) that no neighbouring book borrows, so every upgraded book feels hand-bound.
2. As a reader opening Ruth 1–4 or Jonah 1–4 on Read, I want chapter-specific ink engravings cropped from each book's bespoke landscape (in Day, Dawn, Dusk, and Night lights), so the header matches the book's woven world.
3. As a reader sealing chapters of Ruth or Jonah, I want a continuous 760×504 bespoke tapestry with diamond-braid borders, knotted warp fringe, and no framed chapter thumbnails (`#168`), so the hanging reads as one unified cloth.
4. As a reader returning after missed days in Ruth or Jonah, I want undyed linen inlaid cleanly into the landscape's terraces (Ruth) or band-linen with protected cutouts (Jonah) with gradual colour return, matching James and Ecclesiastes.
5. As a reader who already saved `tapestry_pick` rows before this release, I want frozen `WORD_MAP_V1` matches to remain 100% unchanged under `WORD_MAP_V2` Tier 2, so no saved verse picture ever shifts.
6. As a reader finishing Ruth 1–4 or Jonah 1–4, I want concrete Tier-2 verse flourishes (`sheaf`, `threshing`, `sandal`, `gate`, `bread`, `vine`, `sackcloth`) offered where the landscape has room, so every chapter has rich visual choices.
7. As a reader reading any other book of the Bible (shared family landscapes), I want those 7 new Tier-2 reusable motifs to appear automatically whenever the bundled WEB verse matches and the scene's supports have room, so the whole canon benefits from each wave.
8. As a reader using Reduce motion, TalkBack, or large text, I want Ruth and Jonah covers, bookmarks, Read engravings, and My tapestries pieces to preserve decorative accessibility hiding, contrast, and non-animated finished cloth under Reduce motion.
9. As a reader reading offline or with a licensed translation (NIV/ESV/NLT), I want verse matching to stay anchored to bundled WEB text (with source attribution when active translation differs) and all artwork to render 100% offline with zero `Math.random()`.
10. As a reader restoring an encrypted backup or upgrading over legacy v14/v17 data, I want Ruth and Jonah reading history and saved picks to project and restore deterministically with identical draw-command digests.
11. As a future wave builder (Wave 2: Philippians & Colossians, etc.), I want an acyclic `src/tapestry/editions.ts` registration hook and a zero-dependency headless Chromium/Edge plate script (`scripts/render-edition-plates.mjs` + `scripts/lib/edition-plate-svg.mjs`) + playbook (`docs/agents/book-editions-playbook.md`), so adding 1–2 books never requires scattering hardcoded checks.
12. As a reader updating the app, I want a concise `What's new` note introducing the new Ruth & Jonah book editions and reusable verse flourishes.

### Testing decisions

- **Seams tested:** pure Node Vitest logic suite (`npm test` + `npm run typecheck`); no component rendering (`AGENTS.md`).
- **Closest existing tests & fakes:** `test/artRegistry.test.ts`, `test/tapestryWords.test.ts`, `test/tapestryCanon.test.ts`, `test/tapestryCollection.test.ts`, `test/tapestryLight.test.ts`, `test/tapestryDetails.test.ts`, `test/tapestryJourney.test.ts` (uses `openTestDb` / `better-sqlite3` + deterministic `fakeCrypto` / `fakeIo`), `test/whatsNew.test.ts`.
- **Synthetic data only:** bundled public-domain WEB Scripture and synthetic reading histories; zero `Math.random()`.
- **Visual / device-only verification:** Skia raster texture, phone/tablet framing, Reduce motion, and TalkBack reading order verified via the 20 frozen plates (`docs/plans/book-editions-ruth-jonah/plates/` + `atlas.json` + `plate-verdicts.json`) and emulator checks in S07.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice, `git status --short`, `git log --oneline -5`, and named files. Do not read `plan.html` (except its Try it tab when the slice runs it), other slices, project status/history, or `../thread-plan_3.html` unless the slice names that dependency. Append one bounded `PROGRESS.md` entry, return at most 150 tokens, and stop.

Budgets: shared instructions <=500 estimated tokens; slice target <=1,200 and hard limit 2,000; progress entry <=80; worker result <=150. Work budget: at most about 8 files per slice (S01 notes an explicit mechanical extraction exception), at most 3 of them shared hotspots, within one builder's turn cap.

Inspect narrowly: list paths first, search bounded symbols, read line ranges, inspect `git diff --stat` / `--name-only` before targeted diffs, and show quiet test output unless a failure needs expansion. Never paste worker logs or diffs into the coordinator context.

## Standing decisions

- **Branch/worktree/PR policy:** standing authority covers commit, push, PR, merge, and release tag once approved and queued (`AGENTS.md` → Orchestration); build on sibling worktree `thread-book-editions-ruth-jonah-build` on `feat/book-editions-ruth-jonah` from current `main` when its turn arrives on `#84`.
- **Worktree-pruning safeguard (`housekeeping` S03):** once approved by the owner, push `docs/book-editions-ruth-jonah` (including `plates/*.png` and `atlas.json`) to `origin` before `housekeeping` S03 prunes local sibling worktrees.
- **Hard rules:** `events` append-only; no SQLite schema migration; zero `Math.random()`; zero image libraries in `package.json` (use local headless Chromium/Edge like `scripts/build-icons.mjs`); frozen `WORD_MAP_V1` entries never mutated in place; synthetic data only.
- **Unverifiable steps:** record a gap in `PROGRESS.md`; never claim a pass.
- **Cross-slice integration owner:** Foreman (orchestrator) running the full gate after every slice + S07 inline audit.
- **Worktrees for parallel waves:** N/A (serial slices `S01 → S07`).
- **Visual authority:** the 20 frozen plates in `docs/plans/book-editions-ruth-jonah/plates/` and `atlas.json` (never replace them with implementation captures).

## Queue fit

Checked 2026-12-30 against Build queue `#84`. Recommended position: **6th — after `bibleproject-overviews` (`145c359`)** (active/queued: `bible-translations` → `accessibility` → `native-keyboard-focus` → `quiet-journal-close` → `bibleproject-overviews`; `housekeeping`, `canonical-names`, `project-kit-sync`, `deep-bugs`, and `everyday-bugs` already shipped on `main` `fbc5397`).

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| `housekeeping` (`abced5d`, merged on `main`) | S03 prunes local sibling worktrees other than `thread` and its own build worktree. | Push `docs/book-editions-ruth-jonah` (with all 20 frozen plates) to `origin` immediately upon approval. |
| `canonical-names` (`28b636b`, merged on `main`) | Renamed `src/flow/*` → `src/read/*`, `test/ui-contracts.test.ts` → `test/uiContracts.test.ts`, `test/brand-voice.test.ts` → `test/brandVoice.test.ts`, `test/tapestryS14*.test.ts`, and `docs/agents/orchestrator.md` → `docs/agents/foreman.md`. Enforces `kebab-case` in `scripts/`. Did **not** rename `src/tapestry/*` or `src/ui/art/*`. | S05/S06 use post-`canonical-names` paths (`docs/agents/foreman.md`, `test/uiContracts.test.ts`, `test/brandVoice.test.ts`) and `kebab-case` script filenames (`scripts/render-edition-plates.mjs`, `scripts/lib/edition-plate-svg.mjs`). |
| `deep-bugs` (`9000008`, merged on `main`) | Appended a release entry to `src/whatsNew/index.ts` (`v0.14.19`). | S06 re-reads `src/whatsNew/index.ts` at build time and prepends Wave 1's entry at the top. |
| `bible-translations` (`7111ac3`, building) | Appends a release entry to `src/whatsNew/index.ts`; adds NLT translation. | S06 prepends cleanly to `src/whatsNew/index.ts`. Tier-2 word matching stays strictly anchored to bundled WEB (`queryBundledVerse`), unaffected by NLT. |
| `quiet-journal-close` (`7d9dba2`, queued) | Appends a release entry to `src/whatsNew/index.ts` (UI/navigation cleanup on Reading journal close). | S06 re-reads `src/whatsNew/index.ts` at build time and prepends cleanly. Zero overlap with tapestry rendering or `tapestry_pick`. |
| `bibleproject-overviews` (`145c359`, queued) | Appends a release entry to `src/whatsNew/index.ts` only. Zero overlap with `src/tapestry/*` or `src/ui/art/*`. | S06 re-reads `src/whatsNew/index.ts` at build time and prepends cleanly. |
| `native-keyboard-focus` (`33bd7aa`, queued) | Modifies `src/library/Library.tsx` vertical scroller `scrollEnabled`. | Zero overlap with `src/ui/art/*` or `src/tapestry/*`. |

No overlap: `project-kit-sync` (`e386245`, merged on `main`), `everyday-bugs` (`cab192f`, merged on `main`), `accessibility` (`5fcb6d7`, queued).

## Smart Review

Independent read-only C4 Smart Review (`research` subagent `d9fc4533-14d6-4768-b151-4ea6064b9042`, 2026-12-29) found **8 HIGH, 7 MEDIUM, and 4 LOW** items. Every item is resolved below:

| ID | Severity | Finding | Resolution |
| --- | --- | --- | --- |
| H1 | HIGH | Circular imports & TDZ crashes between `scene.ts`, `editions.ts`, `james.ts`, `valley.ts`, `families.ts`, `details.ts`, `choices.ts`. | Strict acyclic DAG in S01: zero-import leaf `src/tapestry/dedicated.ts`, optional `studyWash`/`linenPaint` on `BookArt` in `scene.ts`, mechanical `src/tapestry/ecclesiastes.ts` extraction, `valley.ts` re-exports & dispatches via `editions.ts`; S02 `details.ts` imports `isCuratedBook` from `dedicated.ts` (never `./choices`). |
| H2 | HIGH | `ruth:3:2` (`barley`), `ruth:2:14` (`grain`), and `jonah:4:7` (`dawn`) already match frozen `WORD_MAP_V1`; `canonReach` counts were pre-V1 totals. | Updated `atlas.json`, `study.js`, `grill-summary.md`, `exec.md`, and `plan.html` to exact post-V1-null triggers & counts (`ruth:3:3`, `sheaf` 7/9, `threshing` 13/25, `sandal` 16/32, `gate` 34/247, `bread` 38/301, `vine` 22/44, `sackcloth` 20/40). Re-rendered affected plates. |
| H3 | HIGH | `famGeoOf`/`familyTries` ignore `ledge`, treat `branch` as blocker, require closed polygons, and `threshing/rim` & `booth` overlap their own ledges. | S02 adds `ledge` anchoring (`boundsOf(s.d)`), `branch` anchoring with self-exemption for `vine`, explicit per-symbol exemptions (`threshing/rim`, `booth`), and `EDITION_FEATURES`. S03/S04 emit closed polygons (`pen.below(fn)` / closed shapes) for all rasterized supports. |
| H4 | HIGH | `scripts/render-edition-plates.mjs` cannot import TS `src/` directly in plain Node, and CLI top-level code would run on Vitest import. | S05 splits pure ESM `scripts/lib/edition-plate-svg.mjs` (`sceneToSvg`, `artToSvg`, zero side effects) and loads TS app modules in `scripts/render-edition-plates.mjs` via Vite `runnerImport` + `createRequire` plugin (exact pattern from `scripts/device/plate-fixtures.mjs:40-58`). |
| H5 | HIGH | `test/tapestryCanon.test.ts:168` pins `bindingFor` SHA-256 digest (`ruth` → `ruth-sheaf` also returns `judges` to `wheat`; `jonah` → `jonah-fish`). | Added `test/tapestryCanon.test.ts` to S01 `Files` to update the pinned digest and document the intentional Ruth, Judges, and Jonah change. |
| H6 | HIGH | Unowned breaking test assertions across S02 (`FROZEN_WORD_INDEX`), S03 (`tapestryWords.test.ts` `ruth`, `tapestryCanon.test.ts` `covered.length`), and S04 (`tapestryLight.test.ts:273`, `tapestryDetails.test.ts:223-233`, `tapestryWords.test.ts:271-356`, `tapestryCanon.test.ts`). | Added every affected test file explicitly to S02, S03, and S04 `Files` with exact line-level resolutions (keeping `FROZEN_WORD_INDEX` intact over the v1 subset). |
| H7 | HIGH | Bespoke Jonah's sea (~322 px) fails `OPEN_WATER` (456 px), contradicting S04 Demo's `boat` flourish. | Removed `boat` from S04 Demo (Jonah already features the prominent Tarshish ship); moved shared-sea `boat` assertion in `test/tapestryWords.test.ts` to `'1peter'`. |
| H8 | HIGH | `BookArt.dyes.unknown` and `BookArt.sky` (for Night crescent moon & mixed-light sky swapping) were missing from S03/S04 specs. | Explicitly specified `dyes: { ...RUTH_DYES/JONAH_DYES, unknown: COAST_DYES.unknown }` (9 distinct hexes in `day`) and `sky: { of, draw }` inside `pen.layer('sky', ...)` in S03 & S04. |
| M1 | MEDIUM | `STAND_INS` exhaustiveness, `FEATURED_DYE_INDEX` (`jonah: 6`), and lowercase hex `#1f4e5f` in `registry.ts`. | Added both keys to `STAND_INS` (unborrowed), added `jonah: 6` to `FEATURED_DYE_INDEX`, standardized `#1f4e5f` across `registry.ts`, `atlas.json`, `exec.md`, `plan.html`, and `grill-summary.md`. |
| M2 | MEDIUM | `families.ts` checks `DEDICATED.has(book)` in both `textileFamily` (line 64) and `headerAspect` (line 860). | S01 explicitly updates both lines to `isDedicatedBook(book)`. |
| M3 | MEDIUM | Jonah's `terrace` inlay geometry was under-specified (western half is open sea). | S04 omits `terrace` on `JONAH` so `scene.ts` lays clean undyed band-linen with protected cutouts (`boat`, `nineveh`, `booth`, `sun`). |
| M4 | MEDIUM | `Queue fit` missed `quiet-journal-close` `src/whatsNew/index.ts` append and `housekeeping` S03 worktree pruning. | Updated `Queue fit` and `Standing decisions` for both. |
| M5 | MEDIUM | `deuteronomy` (2 panels) & `mark` (landmark `mark.11`) are heavy replacements for `SAMPLES` in `test/tapestryCanon.test.ts`. | Switched S03 `SAMPLES.fields` to `'habakkuk'` (3 ch, 0 landmarks) and S04 `SAMPLES.sea` to `'1peter'` (5 ch, 0 landmarks). |
| M6 | MEDIUM | `test/tapestryCollection.test.ts:212` comment assumes bespoke books bypass `chapterTotal` check. | Added `test/tapestryCollection.test.ts` to S01 to update comment and assert mismatched James returns `artwork: false`. |
| M7 | MEDIUM | `test/artRegistry.test.ts:205` uses a fixed book list; `markPaths` bookmark scale should stay `1.05` for existing books. | S01 adds `'jonah'` to line 205's list and uses `0.90` only for `'ruth-sheaf'` / `'jonah-fish'` in `markPaths`. |
| L1 | LOW | S01 totals 13 files due to mechanical `ecclesiastes.ts` extraction + `dedicated.ts` leaf. | Documented explicitly in S01; 0 shared hotspots modified. |
| L2 | LOW | `test/tapestryJourney.test.ts` already asserts legacy v14 `LEGACY_RUTH` (3 chapters, null range ch 2). | S06 adds a separate Wave-1 Ruth/Jonah journey block rather than mutating `LEGACY_RUTH`. |
| L3 | LOW | No `.tsx`/copy-bearing surfaces change beyond `src/whatsNew/index.ts` (1–3 lines, ≤120 chars/line). | Noted in S06 verification. |
| L4 | LOW | Keep `plan.html`, `checks.json`, `atlas.json`, and `exec.md` 100% consistent after H2/H7. | Synced across all 4 files (10 auto, 2 in-use, 3 you = 15 checks; 20 frozen plates). |

## Slices

Run serially: `S01 → S02 → S03 → S04 → S05 → S06 → S07`. Zero shared hotspots modified.

## S01 — Acyclic edition registry & Ruth/Jonah bespoke covers + bookmarks

Depends: none. Worker: `slice-builder`.
*(Note L1: 13 files total because `ecclesiastes.ts` extraction and `dedicated.ts` leaf keep the module DAG strictly acyclic; 0 shared hotspots modified.)*

Outcome: A strictly acyclic registry (`dedicated.ts` → `scene.ts` → `james.ts`/`ecclesiastes.ts` → `editions.ts` → `valley.ts`) drives every dedicated Book Edition, fixes the `hasCloth` chapter-count guard, and gives Ruth & Jonah bespoke unborrowed gold-stamped covers and opening bookmarks across Library and reading launch.
Demo: Open Library › Books → Ruth shows deep Bethlehem sage (`#315747`) with nodding barley sheaf & star; Jonah shows deep storm-teal (`#1f4e5f`) with curving great fish, waves & vine sprig; neither emblem appears on any other book (Judges returns to its own `'wheat'`); opening either book displays its matching woven bookmark (`covers-shelf.png`, `covers-zoom.png`).
Safety/recovery: `hasCloth` enforces `snapshot.chapterTotal === ed.art.chapters` for bespoke editions as well as family books so a mismatched history can never weave against the wrong panel.

### Files

- `src/tapestry/dedicated.ts` — NEW — zero-import leaf exporting `DEDICATED_BOOKS`, `isDedicatedBook(book)`, `CURATED_BOOK_IDS` (`'james' | 'ecclesiastes'`), and `isCuratedBook(book)`. Initialized with `['james', 'ecclesiastes']`.
- `src/tapestry/scene.ts` — MODIFY — add optional `studyWash?: boolean` and `linenPaint?: { ground: string; ink: string; pale: string }` directly on `BookArt`; `sealWash()` and `linenPaint()` read `art.studyWash` and `art.linenPaint` directly (**zero import of `editions.ts`**).
- `src/tapestry/james.ts` — MODIFY — set `studyWash: true` on `JAMES`.
- `src/tapestry/ecclesiastes.ts` — NEW — mechanical extraction of `VALLEY` (with `studyWash: true` and `linenPaint: { ground: N[4], ink: '#101635', pale: '#a6b6de' }`), `STUDY`, `RIVER`, `fieldSurface`, `samplePath`, `valleyInk`, `valleyCloth` from `valley.ts`.
- `src/tapestry/editions.ts` — NEW — `BookEdition` interface (`book`, `art`, `cloth?`), `BOOK_EDITIONS` initialized with `JAMES` and `VALLEY`, helpers `editionOf(book)`, `dedicatedEditions()`, `editionInk(book)` (bounded cache), and `editionCloth(snapshot)`.
- `src/tapestry/valley.ts` — MODIFY — re-export `VALLEY`, `STUDY`, `RIVER`, `samplePath`, `valleyInk`, `valleyCloth` from `./ecclesiastes` so existing callers stay unbroken; replace hardcoded `ARTS` / `if (book === ...)` branches in `tapestryArt`, `tapestryFocal`, `tapestryInk`, `tapestryView`, `hasCloth` (enforcing `snapshot.chapterTotal === ed.art.chapters`!), and `tapestryCloth` with `./editions`.
- `src/tapestry/families.ts` — MODIFY — replace local `DEDICATED` with `isDedicatedBook(book)` from `./dedicated` at **both** `textileFamily` (line 64) and `headerAspect` (line 860).
- `src/ui/art/registry.ts` — MODIFY — extend `EmblemTheme` union with `'ruth-sheaf' | 'jonah-fish'`; add both keys to `STAND_INS` (never borrowed by any other book, matching `'harp'`); update `FEATURED` with `ruth: { dye: '#315747', emblem: 'ruth-sheaf' }` and `jonah: { dye: '#1f4e5f', emblem: 'jonah-fish' }`; add `jonah: 6` to `FEATURED_DYE_INDEX` (lowercase hex convention).
- `src/ui/art/geometry.ts` — MODIFY — add `'ruth-sheaf'` and `'jonah-fish'` cases to `emblem(theme)` ported from approved `study.js` `emblemSVG` (`x=-33..+33, y=-48..+41`); in `markPaths`, scale bespoke `'ruth-sheaf'` / `'jonah-fish'` seals at `0.90` while keeping existing books at `1.05`; stay well below `MAX_ART_PATHS` (400).
- `test/artRegistry.test.ts` — MODIFY — update `bindingFor('ruth')` expectation to `ruth-sheaf`, add `bindingFor('jonah')` (`#1f4e5f`, `jonah-fish`), add `'jonah'` to the path-count & finite-coordinate loop at line 205, assert neither bespoke emblem is borrowed by any other canonical book, assert `COVER_PALETTE` contains `#1f4e5f`.
- `test/tapestryCanon.test.ts` — MODIFY — update pinned `bindingFor` SHA-256 digest at line 168 (documenting intentional Ruth, Judges → `'wheat'`, and Jonah changes).
- `test/tapestryCollection.test.ts` — MODIFY — update stale comment at line 212 and assert mismatched-length bespoke James returns `artwork: false`.
- `test/tapestryEditions.test.ts` — NEW — verify acyclic imports, `editionOf`, `isDedicatedBook`, `isCuratedBook`, `hasCloth` chapter-count mismatch guard, and unchanged James/Ecclesiastes dispatch.

### Stop inspecting when

- All 13 files above are updated; `test/boundaries.test.ts` stays green with zero cycles.

### Verify

- `npx vitest run test/artRegistry.test.ts test/tapestryEditions.test.ts test/tapestryCanon.test.ts test/tapestryCollection.test.ts test/boundaries.test.ts`
- `npm test && npm run typecheck`
- Reference plates: `docs/plans/book-editions-ruth-jonah/plates/covers-shelf.png`, `covers-zoom.png`.

### Done when

- Gate green, stories `#1`, `#8`, `#11` satisfied, `PROGRESS.md` appended.
- Rollback: revert the single S01 commit; James, Ecclesiastes, Ruth, and Jonah return to their previous registry and binding tables.

---

## S02 — Strictly-additive Tier-2 word map (`WORD_MAP_V2`) & 7 reusable verse flourishes

Depends: `S01`. Worker: `slice-builder-hard`.
🟡 high-effort: updates frozen `WORD_MAP_VERSION` contract (1 → 2) and adds 7 pure `Pen` motif renderers with `ledge`/`branch` support-fitting across all 66 books.

Outcome: Frozen `WORD_MAP_V1` stays 100% untouched while strictly-additive Tier-2 matching unlocks 7 concrete reusable motifs (`sheaf`, `threshing`, `sandal`, `gate`, `bread`, `vine`, `sackcloth`) across Ruth, Jonah, and the rest of the 66-book canon whenever v1 returns `null`.
Demo: Call `matchVerse` on any v1-matched verse across all 1,189 chapters → identical symbol returned; call `matchVerse` on Ruth 1:6 (`bread`), 2:7 (`sheaf`), 3:3 (`threshing`), 4:7 (`sandal`), 4:1 (`gate`), Jonah 3:5 (`sackcloth`), and 4:6 (`vine`) → matches Tier-2 symbol and renders deterministically onto scene supports (`motifs-v2.png`).
Safety/recovery: Tier-2 runs strictly when frozen `PHRASES_V1` (including `STOP_PHRASES`) returns `null`, guaranteeing zero already-saved `tapestry_pick` rows ever shift motif.

### Files

- `src/tapestry/pictureWords.ts` — MODIFY — bump `WORD_MAP_VERSION = 2`. Keep `WORD_MAP_V1` and `STOP_PHRASES` frozen and untouched. Add `WORD_MAP_V2_ADDITIONS` (7 entries matching `atlas.json`). Update `matchVerse(text)` to evaluate `PHRASES_V1` first; only if `null`, evaluate `PHRASES_V2` (longest phrase, then Tier-2 order).
- `src/tapestry/editionsMotifs.ts` — NEW — pure deterministic `Pen` draw functions (`drawSheaf`, `drawThreshing`, `drawSandal`, `drawGate`, `drawBread`, `drawVine`, `drawSackcloth`) ported from approved `study.js` `drawMotifAt` (clipped basket/burlap weave, zero `Math.random()`), exporting `EditionSymbol` union.
- `src/tapestry/details.ts` — MODIFY — import `isCuratedBook` from `./dedicated` (zero import from `./choices`!). Extend `DetailSymbol` with `EditionSymbol`. Add `isWordFittedSpec` (true for all `!isCuratedBook(spec.book)`, keeping `isFamilySpec` exported). Add explicit `ledge` support anchoring (`boundsOf(s.d)`), `branch` anchoring for `vine` with self-exemption from `fg.shapes`, per-symbol protected exemptions (`threshing` exempts `threshing/rim`; `vine` on `booth/ledge` exempts `booth`), and `EDITION_FEATURES` entries for all 7 symbols. Add draw dispatch in `emitFamily`.
- `src/tapestry/choices.ts` — MODIFY — add picker labels in `WORD_LABELS`: `sheaf: 'Barley sheaf'`, `threshing: 'Threshing floor'`, `sandal: 'Leather sandal'`, `gate: 'City gate'`, `bread: 'Loaves of bread'`, `vine: 'Climbing vine'`, `sackcloth: 'Sackcloth'`.
- `test/tapestryWords.test.ts` — MODIFY — update `WORD_MAP_VERSION` expectation to `2`; keep `FROZEN_WORD_INDEX` (`'a792dc05...'`) pinned over the v1-only subset proving 0/1,189-chapter v1 regressions; add a separate v2 index digest check.
- `test/tapestryV2Motifs.test.ts` — NEW — assert exact post-V1-null Ruth/Jonah triggers (`ruth:1:6`, `2:7`, `3:3`, `4:7`, `4:1`, `jonah:3:5`, `4:6`), verify `ruth:3:2` stays `wheat`, `ruth:2:14` stays `wheat`, `jonah:4:7` stays `gleam`; assert cross-canon Tier-2 reach counts match `atlas.json`; assert support-fitting placement & protected-zone clearance, determinism, and zero `Math.random()`.

### Stop inspecting when

- All 6 files above are updated; `WORD_MAP_V1` arrays and `STOP_PHRASES` are byte-identical to `origin/main`.

### Verify

- `npx vitest run test/tapestryWords.test.ts test/tapestryV2Motifs.test.ts test/tapestryDetails.test.ts`
- `npm test && npm run typecheck`
- Reference plate: `docs/plans/book-editions-ruth-jonah/plates/motifs-v2.png`.

### Done when

- Gate green, 1,189-chapter v1-invariance test passes, stories `#5`, `#6`, `#7`, `#9` satisfied, `PROGRESS.md` appended.
- Rollback: revert S02 commit; `WORD_MAP_VERSION` returns to `1` and all saved v1 picks continue unaffected.

---

## S03 — Ruth bespoke continuous tapestry & 4 Read chapter engravings

Depends: `S01, S02`. Worker: `slice-builder-hard`.
🟡 high-effort: dual-pass ink + 4-light cloth 760×504 woodcut scene with closed-polygon supports, `BookArt.sky` moon/sun swapping, protected areas, and terrace inlays.

Outcome: Ruth leaves the shared `fields` family and becomes a complete Book Edition: continuous 4-band bespoke Bethlehem landscape with diamond-braid borders, knotted warp fringe, undyed linen terrace inlays, zero framed chapter thumbnails (`#168`), and 4 chapter-cropped Read header ink engravings.
Demo: Open Ruth 1–4 on Read → each chapter shows its cropped Bethlehem ink engraving in Day/Night light; seal Ruth 1–4 → journal weaves the continuous golden barley-fields-to-Bethlehem tapestry in each seal's hour dye with optional `bread`, `sheaf`, `threshing`, and `sandal` flourishes; Library › Tapestries shows Ruth as a unified hanging.
Safety/recovery: `ruthCloth` honours `hasCloth` chapter-count check, undyed linen inlays on `field/2`, and deterministic seeded LCG (`seed(3104)`) with zero `Math.random()`.

### Files

- `src/tapestry/ruth.ts` — NEW — `RUTH: BookArt` (`book: 'ruth'`, `chapters: 4`, `views: [[20,56,520], [0,128,520], [145,112,510], [0,45,760]]`, `focal: 'sky/sun'`, `dyes: { ...RUTH_DYES, unknown: COAST_DYES.unknown }` with 9 distinct hexes in `day` for `dyeMap`, `dye: 'day'`, `studyWash: true`, `sky: { of: (d) => d === 'night' || d === 'unknown' ? 'moon' : 'sun', draw }` inside `pen.layer('sky', ...)`, `terrace` across `field/0..4` with `pen.inlay('terrace/' + j)`), `ruthInk()`, and `ruthCloth(snapshot)`. Emits **closed polygons** (`pen.below(fn)` / closed shapes) for `sky/open`, `hills/ridge0..2`, `field/0..4`, `threshing/ledge`, and `bethlehem/door`, plus protected areas (`sun`, `bethlehem`, `terebinth`, `threshing/rim`) matching `plates/supports-map.png`.
- `src/tapestry/dedicated.ts` — MODIFY — add `'ruth'` to `DEDICATED_BOOKS`.
- `src/tapestry/editions.ts` — MODIFY — register `ruth` (`art: RUTH`, `cloth: ruthCloth`) in `BOOK_EDITIONS`.
- `test/tapestryRuth.test.ts` — NEW — verify Ruth ink & cloth scenes across Dawn/Day/Dusk/Night/Mixed/Partial/Linen-gap snapshots, 4 Read crop views matching `atlas.json`, zero framed chapter thumbnails (`textileFamily('ruth') === null`), placement of `bread` (Ch 1:6), `sheaf` (Ch 2:7), `threshing` (Ch 3:3), and `sandal` (Ch 4:7) clear of protected zones, and deterministic scene digest.
- `test/tapestryCanon.test.ts` — MODIFY — change `SAMPLES.fields` from `'ruth'` to `'habakkuk'` (3 ch, 0 landmarks); update `own` / `covered.length` (`63`) / `headerAspect` checks.
- `test/tapestryWords.test.ts` — MODIFY — move shared `fields` family assertions (`lines 281–289, 296`) from `'ruth'` to `'habakkuk'`.
- `test/tapestryCollection.test.ts` — MODIFY — confirm Ruth collection piece + `chapterTotal` mismatch guard pass with Ruth registered in `BOOK_EDITIONS`.

### Stop inspecting when

- Ruth renders deterministically in Node across ink and cloth passes with zero `NaN` path coords and all 7 files updated.

### Verify

- `npx vitest run test/tapestryRuth.test.ts test/tapestryCanon.test.ts test/tapestryWords.test.ts test/tapestryCollection.test.ts test/tapestryEditions.test.ts`
- `npm test && npm run typecheck`
- Reference plates: `ruth-complete.png`, `ruth-dawn.png`, `ruth-dusk.png`, `ruth-night.png`, `ruth-mixed.png`, `ruth-partial.png`, `ruth-engravings.png`, `ruth-flourishes-close.png`, `supports-map.png`.

### Done when

- Gate green, stories `#2`, `#3`, `#4`, `#6`, `#8`, `#9` satisfied for Ruth, `PROGRESS.md` appended.
- Rollback: remove `'ruth'` from `DEDICATED_BOOKS` and `BOOK_EDITIONS` (or revert S03); Ruth returns cleanly to the shared `fields` landscape.

---

## S04 — Jonah bespoke continuous tapestry & 4 Read chapter engravings

Depends: `S01, S02`. Worker: `slice-builder-hard`.
🟡 high-effort: dual-pass ink + 4-light cloth 760×504 woodcut scene with open storm sea, protected Tarshish ship, Assyrian Nineveh bedrock plateau, and `BookArt.sky` moon/sun swapping.

Outcome: Jonah leaves the shared `sea` family and becomes a complete Book Edition: continuous 4-band stormy-sea-to-Nineveh landscape with diamond-braid borders, knotted warp fringe, clean undyed band-linen with protected cutouts, zero framed chapter thumbnails (`#168`), and 4 chapter-cropped Read header ink engravings.
Demo: Open Jonah 1–4 on Read → each chapter shows its cropped ink engraving (Ch 1 breaking storm & full ship, Ch 2 swells & breakers, Ch 3 walled Nineveh, Ch 4 full panorama); seal Jonah 1–4 → journal weaves the continuous tapestry with optional `waves`, `fish`, `sackcloth`, and `vine` flourishes (no extra `boat` flourish — Jonah's 322 px sea already holds the prominent Tarshish ship and intentionally fails `OPEN_WATER = 456`); Library › Tapestries shows Jonah as a unified hanging.
Safety/recovery: `jonahCloth` enforces `hasCloth` chapter-count check, omits `terrace` so `scene.ts` lays clean undyed band-linen around protected cutouts (`boat`, `nineveh`, `booth`, `sun`), and uses deterministic seeded LCG (`seed(4011)`) with zero `Math.random()`.

### Files

- `src/tapestry/jonah.ts` — NEW — `JONAH: BookArt` (`book: 'jonah'`, `chapters: 4`, `views: [[0,68,620], [30,148,480], [270,68,490], [0,45,760]]`, `focal: 'sky/sun'`, `dyes: { ...JONAH_DYES, unknown: COAST_DYES.unknown }` with 9 distinct hexes in `day` for `dyeMap`, `dye: 'day'`, `studyWash: true`, `sky: { of: (d) => d === 'night' || d === 'unknown' ? 'moon' : 'sun', draw }` inside `pen.layer('sky', ...)`; **no `terrace`** so band-linen handles missed days cleanly), `jonahInk()`, and `jonahCloth(snapshot)`. Emits **closed polygons** (`pen.below(fn)` / closed shapes) for `sky/open`, `water/sea`, `water/flow`, `cliff/ridge`, `hill/slope`, `booth/ledge`, and `nineveh/door`, plus protected areas (`sun`, `boat` [1 Tarshish ship], `nineveh`, `booth`) matching `plates/supports-map.png`.
- `src/tapestry/dedicated.ts` — MODIFY — add `'jonah'` to `DEDICATED_BOOKS`.
- `src/tapestry/editions.ts` — MODIFY — register `jonah` (`art: JONAH`, `cloth: jonahCloth`) in `BOOK_EDITIONS`.
- `test/tapestryJonah.test.ts` — NEW — verify Jonah ink & cloth scenes across Dawn/Day/Dusk/Night/Mixed/Partial/Band-linen snapshots, 4 Read crop views matching `atlas.json`, zero framed chapter thumbnails (`textileFamily('jonah') === null`), placement of `fish` (1:17, 2:1), `sackcloth` (Ch 3:5), and `vine` (Ch 4:6) clear of protected zones, `boat` rejected (`narrow-water`), and deterministic scene digest.
- `test/tapestryCanon.test.ts` — MODIFY — change `SAMPLES.sea` from `'jonah'` to `'1peter'` (5 ch, 0 landmarks); update `own` / `covered.length` (`62`) / `headerAspect` checks.
- `test/tapestryLight.test.ts` — MODIFY — switch family `COAST_DYES` assertion at line 273 from `'jonah'` to `'1peter'`.
- `test/tapestryDetails.test.ts` — MODIFY — switch family band-linen assertion at lines 223–233 from `'jonah'` to `'1peter'` (or verify Jonah's own band-linen explicitly).
- `test/tapestryWords.test.ts` — MODIFY — move shared-sea assertions (`lines 271, 276–289, 294, 333, 356`: `isFamilySpec`, `textileFamily`, `boat`, `no-door`, `3 boats`) from `'jonah'` to `'1peter'`; keep Jonah 1:17 & 2:1 `fish` assertions passing on bespoke Jonah (with 1 protected `'boat'`).

### Stop inspecting when

- Jonah renders deterministically in Node across ink and cloth passes with zero `NaN` path coords and all 8 files updated.

### Verify

- `npx vitest run test/tapestryJonah.test.ts test/tapestryCanon.test.ts test/tapestryLight.test.ts test/tapestryDetails.test.ts test/tapestryWords.test.ts test/tapestryEditions.test.ts`
- `npm test && npm run typecheck`
- Reference plates: `jonah-complete.png`, `jonah-dawn.png`, `jonah-dusk.png`, `jonah-night.png`, `jonah-mixed.png`, `jonah-partial.png`, `jonah-engravings.png`, `jonah-flourishes-close.png`, `supports-map.png`.

### Done when

- Gate green, stories `#2`, `#3`, `#4`, `#6`, `#8`, `#9` satisfied for Jonah, `PROGRESS.md` appended.
- Rollback: remove `'jonah'` from `DEDICATED_BOOKS` and `BOOK_EDITIONS` (or revert S04); Jonah returns cleanly to the shared `sea` landscape.

---

## S05 — Reusable headless plate-generator script & Book Editions playbook

Depends: `S03, S04`. Worker: `slice-builder`.

Outcome: Wave 2+ (Philippians, Colossians, etc.) can be generated, verified, and signed off using one zero-dependency headless Chromium/Edge plate script (using Vite `runnerImport`, matching `scripts/device/plate-fixtures.mjs`) and a concise repeatable playbook.
Demo: Run `node scripts/render-edition-plates.mjs --book ruth,jonah` → renders real app `Scene` objects (`tapestryInk`, `tapestryCloth`, `coverPaths`, `markPaths`) into `.device/edition-plates/` without any npm image dependency.
Safety/recovery: Writes only into `--out` (default `.device/edition-plates/`); never overwrites frozen plan plates under `docs/plans/*/plates/`.

### Files

- `scripts/lib/edition-plate-svg.mjs` — NEW — pure ESM module (matching `scripts/lib/icon-mark.mjs`, zero CLI/browser side effects when imported by Vitest) exporting `sceneToSvg(scene, options)` and `artToSvg(art, options)`.
- `scripts/render-edition-plates.mjs` — NEW — zero-dependency Node script modeled on `scripts/build-icons.mjs` (local `msedge.exe` / `chrome.exe` via `CHROME_PATH` or standard paths), loading TypeScript `src/tapestry/*` and `src/ui/art/*` via Vite `runnerImport` + `createRequire` plugin (exact pattern from `scripts/device/plate-fixtures.mjs:40-58`), capturing PNG plates for `--book <comma-list>`.
- `docs/agents/book-editions-playbook.md` — NEW — concise repeatable checklist for Wave 2+: grill → `study.js` + `mockup.html` + 20 frozen plates + `atlas.json` → owner sign-off → register in `src/tapestry/dedicated.ts`, `editions.ts`, & `src/ui/art/registry.ts` → add strictly-additive Tier-2 motifs if needed → run `scripts/render-edition-plates.mjs` → Inspector `plate-verdicts.json` sign-off. References `docs/agents/foreman.md` (post-`canonical-names` name).
- `test/editionPlateScript.test.ts` — NEW — pure Node tests importing `scripts/lib/edition-plate-svg.mjs` verifying valid SVG viewBox, zero `NaN` values, and identical deterministic output across runs for Ruth & Jonah ink/cloth scenes and covers.

### Stop inspecting when

- `edition-plate-svg.mjs` has zero side effects on import, unit tests pass, and `scripts/render-edition-plates.mjs --book ruth,jonah` runs cleanly (or dry-run SVG verified when sandbox blocks Edge).

### Verify

- `npx vitest run test/editionPlateScript.test.ts`
- `npm test && npm run typecheck`

### Done when

- Gate green, story `#11` satisfied, `PROGRESS.md` appended.
- Rollback: delete the 4 new files; app runtime is unaffected.

---

## S06 — What's new entry & end-to-end journey / backup regression

Depends: `S03, S04, S05`. Worker: `slice-builder`.

Outcome: Readers see a concise, Scripture-first `What's new` note describing Wave 1 (Ruth & Jonah bespoke editions + 7 reusable verse pictures), and a new Wave-1 journey block proves Ruth & Jonah seal, pick, export, and restore deterministically with zero drift across 4 AM boundaries while keeping `LEGACY_RUTH` untouched.
Demo: Launch after upgrade → unseen `What's new` popup shows the Wave 1 summary once; offline synthetic journey seals Ruth 1–4 & Jonah 1–4 with Tier-2 picks, exports encrypted backup, restores onto a clean DB, and confirms identical draw-plan SHA-256 digests.
Safety/recovery: No migration; backup format unchanged; `tapestry_pick` rows remain append-only; `LEGACY_RUTH` v14 fixture assertions stay intact.

### Files

- `src/whatsNew/index.ts` — MODIFY — re-read top entries after upstream queued plans merge (`deep-bugs`, `bible-translations`, `quiet-journal-close`), and prepend a concise Wave 1 release entry (1–3 lines, ≤120 chars/line per `test/whatsNew.test.ts:57-66`) in Scripture-first voice.
- `test/whatsNew.test.ts` — MODIFY — verify the new entry's shape, copy length, and release order.
- `test/tapestryJourney.test.ts` — MODIFY — add a separate Wave-1 journey block sealing Ruth 1–4 with Tier-2 picks (`bread`, `sheaf`, `threshing`, `sandal`) and Jonah 1–4 with `fish`, `sackcloth`, and `vine`, asserting identical draw-plan digests before/after encrypted export + restore and 4 AM writer-clock safety (do **not** mutate existing `LEGACY_RUTH` v14 fixture assertions at lines 558–589).
- `test/uiContracts.test.ts` & `test/brandVoice.test.ts` *(post-`canonical-names` paths; pre-rename `test/ui-contracts.test.ts` / `test/brand-voice.test.ts`)* — VERIFY only (no `.tsx` or copy-bearing surfaces changed).

### Stop inspecting when

- Journey test passes, `What's new` tests pass, and brand-voice / UI-contract checks stay green.

### Verify

- `npx vitest run test/tapestryJourney.test.ts test/whatsNew.test.ts test/uiContracts.test.ts test/brandVoice.test.ts`
- `npm test && npm run typecheck`

### Done when

- Gate green, stories `#5`, `#10`, `#12` satisfied, `PROGRESS.md` appended.
- Rollback: revert S06 commit; no data schema change to undo.

---

## S07 — Emulator visual verification (20 frozen plates), C4 independent audit & `OUTCOME.md`

Depends: `S06`. Worker: `inline`.

Outcome: All 20 app-rendered plates are judged against the 20 frozen reference plates (`plate-verdicts.json`), live emulator screenshots verify phone/tablet/Day/Night/Reduce motion/TalkBack, an independent C4 diff audit clears all HIGH/MEDIUM findings, `OUTCOME.md` records the shipped result, and `plan.html` How it works is redrawn as Built.
Demo: Owner walks the 3 `you` items in `plan.html` Try it before release tag.

### Emulator verification checklist (dev client, synthetic data only)
1. Library › Books (Day & Night): Ruth (`#315747`, sheaf & star) & Jonah (`#1f4e5f`, fish & vine) sit cleanly beside Psalms/Mark/Genesis.
2. Open Ruth & Jonah → woven opening bookmarks render centered with clean diamond-lozenge margins.
3. Read header engravings for Ruth 1–4 & Jonah 1–4 (Day & Night): each matches its cropped window in `atlas.json`.
4. Seal Ruth 1–4 & Jonah 1–4 → "Weave a verse in?" sheet offers Tier-2 motifs (`bread`, `sheaf`, `threshing`, `sandal`, `sackcloth`, `vine`) with accurate WEB quotes and clean 216:156 thumbnails.
5. Enlarged piece in Library › Tapestries (phone + tablet widths): continuous tapestry with no framed chapter thumbnails, diamond-braid borders, knotted fringe, and crisp woven flourishes.
6. Reduce motion ON → opening a finished Ruth or Jonah tapestry displays the complete cloth immediately with zero replay animation.
7. TalkBack → decorative covers/bookmarks/engravings remain hidden from screen readers; labels read cleanly outside the art.

### Files

- `docs/plans/book-editions-ruth-jonah/plate-verdicts.json` — NEW — 20/20 verdicts (`PASS` / `ACCEPTED` with notes) comparing `scripts/render-edition-plates.mjs` output against `docs/plans/book-editions-ruth-jonah/plates/*.png`.
- `docs/plans/book-editions-ruth-jonah/OUTCOME.md` — NEW — shipped summary, commits/PRs, gate counts, plate verdict totals, accepted departures, follow-ups, and What's new note.
- `docs/plans/book-editions-ruth-jonah/plan.html` — MODIFY — redraw How it works as `Built DATE`, mark all 7 slice cards `done`.
- `docs/plans/book-editions-ruth-jonah/PROGRESS.md` — MODIFY — final S07 entry with audit & plate verdict counts.

### Done when

- 20/20 plate verdicts `PASS` or owner-`ACCEPTED`, independent C4 diff audit has 0 open HIGH/MEDIUM items, 3 `you` checks answered by owner before tag, full gate green.
- Rollback: fix-forward before tag, or revert wave PR prior to release.

# Execute Canonical Names (consistent folders, files, and glossary)

Grade: C3 — Mechanical rename refactor across 6 ordered slices (zero behaviour, schema, notification, crypto, or visual changes; total file count exceeds 24 mechanically due to import-path updates, guarded at every commit by `tsc --noEmit` and `vitest run`).

## Requirements

1. As a developer or agent navigating `src/`, I want Memory and Library screens/helpers moved out of `src/knot/`, `src/flow/`, and `src/review/` into `src/memory/` and `src/library/`, so every feature owns its own code.
2. As a developer or agent working on Settings, I want `src/knot/` renamed to `src/settings/` (`Knot.tsx` → `Settings.tsx`, `MoreSection.tsx` → `SettingsPages.tsx`) with `src/support/diagnostics.ts` folded in, so the retired word "knot" is gone from active code paths.
3. As a developer or agent navigating tabs, I want `src/flow/` renamed to `src/read/` (`Flow.tsx` → `Read.tsx`), so the four tab folders match the four app tabs (`read`, `memory`, `prayer`, `library`).
4. As a developer or agent running tests and device scripts, I want all `test/*.test.ts` files in descriptive `camelCase` (no kebab-case outliers, no slice-numbered `*S14*` names, no misleading `cueTerms*` name) and all `scripts/` files in `kebab-case`, so naming is predictable everywhere.
5. As the owner or an agent reading `AGENTS.md`, `docs/CONTEXT.md`, `docs/BRAND.md`, and skills, I want those docs to match the current four tabs, canonical folder names, and retired-feature removals.
6. As the owner keeping the codebase tidy over time, I want the `librarian` to fix factual vocabulary drift in `docs/CONTEXT.md`/`docs/BRAND.md` and flag future folder/file naming drift as a grouped `group:housekeeping` GitHub issue during big tidy (without ever editing app code).
7. As the owner running the agent crew, I want the live rulebook, skills, agent briefs, and `#84` queue header to use the canonical crew names **Foreman** (replacing `Orchestrator` and leftover `coordinator`; `docs/agents/orchestrator.md` → `docs/agents/foreman.md`) and **Inspector** (replacing `Checker`), while preserving the `AGENTS.md` `## Orchestration` heading and `#84`'s `orchestration` label so signposts and `catch-me-up.mjs` keep working.

Testing decisions: pure mechanical refactor and documentation sync — `npm test` (with unchanged test count, including `brandVoice`, `appearancePalette`, `uiContracts`, and `boundaries`) and `npm run typecheck` prove import/type/contract integrity on every slice. No component renderer, no network, no emulator check needed.

## Protocol

Use one fresh session (or delegated worker) per slice in order (`S01 → S02 → S03 → S04 → S05 → S06`). Read only `AGENTS.md`, this protocol, the slice, `git status --short`, `git log --oneline -5`, and named files. Do not read `plan.html`, other slices, project status/history, or `../thread-plan_3.html` unless the slice names that dependency. Append one bounded `PROGRESS.md` entry (`SNN status | files N | focused result | suite result | types result | gap …`, ≤80 tokens), return the Builder report at most 150 tokens, and stop.

Run the slice's focused tests, `npm test`, and `npm run typecheck` before every commit.

## Standing decisions

- Branch/worktree/PR policy: `refactor/canonical-names` in a sibling build worktree branched from `main` **after `housekeeping` merges**; 6 ordered commits (`S01 → S02 → S03 → S04 → S05 → S06`), 1 PR. No release tag and no `What's new` entry (pure internal refactor + docs; nothing a reader notices changes).
- Hard rules: zero behaviour change, zero event-log/migration change, no `Math.random()`, `test/boundaries.test.ts` stays green.
- Protected compatibility identifiers (per `docs/BRAND.md`, **NEVER rename**): `com.sngugi.thread`, Expo slug `thread`, `thread.db`, `thread_backup_passphrase`, `thread-backup-*.json`, primary clone `thread`, technical textile names (`bolt`, `loom`, `fellLine`, `heldCloth`, `ThreadTabs`, `tokens.color.thread`), historical `docs/plans/*` folders, public website paths (`docs/what-thread-asks-you.html`, `docs/thread/`), the 7 redirect skill shims under `.agents/skills/`, the `AGENTS.md` `## Orchestration` heading (external signposts such as `Bible Reading App/AGENTS.md` and global rules point to it), and `#84`'s `orchestration` label (`scripts/catch-me-up.mjs` filters by it).
- Crew workflow HTML guide: the interactive HTML crew guide is **not** added to One Blue Thread; an updated, live, agent-neutral version will be included in **`project-kit` (#147)** when `#147` is planned next.
- Historical `gone:` path assertions in `test/ui-contracts.test.ts` (renamed `test/uiContracts.test.ts` in S04), such as `src/flow/WhatsNewCard.tsx` and `src/knot/DisclosureSection.tsx`, remain as historical deleted-path checks; only their `home:` targets update.
- Parallel waves: none (serial `S01 → S02 → S03 → S04 → S05 → S06`; each slice touches shared test files such as `ui-contracts.test.ts`, `appearancePalette.test.ts`, `brand-voice.test.ts`, and `docs/brand-voice-inventory.json`).
- Unverifiable steps: record a gap; never claim a pass.
- Cross-slice integration owner: Foreman (`inline`).

## Queue fit

Checked 2026-12-29 against the Build queue (#84) and the unqueued handoff `housekeeping` (`docs/housekeeping`, commit `fd094cd55da84dc74c3cce6952d73ea3f420daf1`). Recommended position: **after `housekeeping`**, so doc/rule edits merge cleanly without conflict and the build starts from a workspace with the 43 old worktrees already pruned.

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| `housekeeping` (`fd094cd`, pending queue row) | Overlaps `AGENTS.md` (Working rules vs Source layout), `.claude/agents/librarian.md` (`group:*` labels vs naming/vocabulary check), `docs/agents/device.md` (emulator-first note vs `rec.mjs settings` example), `docs/agents/orchestrator.md` (automatic post-ship housekeeping note; S06 also renames it to `docs/agents/foreman.md`), and `docs/plans/README.md`. | Queue after `housekeeping` merges; rebase/branch from the updated `main` before S01. |

No overlap: no other unshipped plans in #84 (queue was otherwise empty at planning).

## Slices

Run in order: `S01 → S02 → S03 → S04 → S05 → S06`.

## S01 — Move stranded Memory & Library files into `src/memory/` and `src/library/`

Depends: none. Worker: `slice-builder` (mechanical moves + import rewrites; exceeds 8 files mechanically, zero logic change).

Outcome: All Memory screens and helpers live in `src/memory/`, all Library screens and helpers live in `src/library/`, `src/review/` is gone, and `test/brand-voice.test.ts` scans `src/memory/`.
Demo: `npm test && npm run typecheck` passes with `src/review/` removed and zero Memory/Library files left in `src/knot/` or `src/flow/`.
Safety/recovery: Pure `git mv` plus import/path updates; zero runtime behaviour change.

### Files

- Move to `src/memory/` (`git mv`):
  - `src/flow/RecallZone.tsx` → `src/memory/ReviewSession.tsx` (rename exported `RecallZone` → `ReviewSession`, `RecallZoneProps` → `ReviewSessionProps`; update callers: `src/memory/MemoryModal.tsx` and `test/ui-contracts.test.ts` lines 435 & 2494).
  - `src/review/ReviewCard.tsx` → `src/memory/ReviewCard.tsx` (removes 1-file folder `src/review/`).
  - `src/knot/MemoryModal.tsx` → `src/memory/MemoryModal.tsx` (update relative imports to `./ReviewSession`, `./PassagePicker`, `./passageRange`, `../library/*`, `../knot/*`, etc.).
  - `src/knot/PassagePicker.tsx` → `src/memory/PassagePicker.tsx`.
  - `src/knot/passageRange.ts` → `src/memory/passageRange.ts`.
  - `src/knot/markGroups.ts` → `src/memory/markGroups.ts`.
- Move to `src/library/` (`git mv`):
  - `src/knot/BookContents.tsx` → `src/library/BookContents.tsx`.
  - `src/knot/ChapterViewer.tsx` → `src/library/ChapterViewer.tsx`.
  - `src/knot/MakeReadingAction.tsx` → `src/library/MakeReadingAction.tsx`.
  - `src/knot/history.ts` → `src/library/history.ts`.
- Update callers & source-path tests (MODIFY):
  - All `src/` importers (including `src/ui/EditionRoot.tsx`, `src/library/Library.tsx`, `src/library/ReadingHistory.tsx`, `src/library/search.ts`, `src/knot/Knot.tsx`, `src/knot/MoreSection.tsx`, etc.).
  - All `test/` importers (`test/history.test.ts`, `test/markGroups.test.ts`, `test/passageRange.test.ts`, `test/appearancePalette.test.ts`, `test/ui-contracts.test.ts`, etc.).
  - `test/brand-voice.test.ts` — add `'src/memory'` to `COPY_ROOTS`.
  - `docs/brand-voice-inventory.json` — update keys for all moved `.tsx` files (`src/memory/MemoryModal.tsx`, `src/memory/PassagePicker.tsx`, `src/memory/ReviewSession.tsx`, `src/library/BookContents.tsx`, `src/library/ChapterViewer.tsx`, `src/library/MakeReadingAction.tsx`) AND **add** `"src/memory/ReviewCard.tsx": ["scripture", "operation-consent-error"]` (because `ReviewCard.tsx` contains `<Text` markers and is now discovered under `'src/memory'`).

### Tests

- `npx vitest run test/brand-voice.test.ts test/appearancePalette.test.ts test/ui-contracts.test.ts test/boundaries.test.ts` — verifies copy inventory, palette guards, source-contract checks, and module boundaries.
- `npm test` and `npm run typecheck` — full gate with unchanged test count.

### Stop inspecting when

- All 10 moved files, their direct importers, and source-path test entries are updated and typecheck cleanly.

### Verify

- `npx vitest run test/brand-voice.test.ts test/appearancePalette.test.ts test/ui-contracts.test.ts test/boundaries.test.ts`
- `npm test` and `npm run typecheck`
- Confirm `src/review/` no longer exists and `git grep "RecallZone"` returns nothing in `src/` or `test/` (except any adapted anti-regression check using `ReviewSession`).

### Done when

- Gate is green, `src/review/` is gone, and all 10 files live in `src/memory/` or `src/library/`.
- Acceptance story #1 is satisfied.
- Rollback: Revert the S01 commit.

## S02 — Rename `src/knot/` → `src/settings/` and fold in `src/support/diagnostics.ts`

Depends: S01. Worker: `slice-builder` (mechanical moves + import rewrites; zero logic change).

Outcome: `src/knot/` and `src/support/` are gone; all Settings screens and diagnostics live in `src/settings/` (`Settings.tsx`, `SettingsPages.tsx`, `diagnostics.ts`, and all `*Section.tsx` files).
Demo: `src/ui/EditionRoot.tsx` renders `<Settings ... />` from `../settings`; `npm test && npm run typecheck` passes.
Safety/recovery: Pure `git mv` plus import/path updates; zero runtime behaviour change.

### Files

- Move & rename to `src/settings/` (`git mv`):
  - `src/knot/Knot.tsx` → `src/settings/Settings.tsx` (rename exported `Knot` → `Settings`, `KnotProps` → `SettingsProps`, update internal comment).
  - `src/knot/MoreSection.tsx` → `src/settings/SettingsPages.tsx` (keep exported `SEAL_GESTURE_LABEL`, `SETTINGS_TITLE`, `SettingsIndex`, `SettingsPageBody`; update imports in `Settings.tsx` and tests).
  - `src/knot/index.ts` → `src/settings/index.ts` (update comment and `export { Settings } from './Settings';`).
  - `src/knot/BackupSection.tsx`, `DiagnosticsSection.tsx`, `ReminderSection.tsx`, `ResetSection.tsx`, `SittingLengthSection.tsx`, `TranslationSection.tsx`, `WhatsNewHistory.tsx`, `issueLink.ts` → `src/settings/` (same basenames).
  - `src/support/diagnostics.ts` → `src/settings/diagnostics.ts` (removes 1-file folder `src/support/`).
- Update callers & source-path tests (MODIFY):
  - `src/ui/EditionRoot.tsx` (`import { Settings } from '../settings';` and `<Settings ... />`) plus any other `src/` importers (such as `src/services/index.ts` if importing `support/diagnostics`).
  - `test/diagnostics.test.ts`, `test/issueLink.test.ts`, `test/sealGesture.test.ts`.
  - `test/appearancePalette.test.ts` — update `src/knot/*` paths AND `<Knot` → `<Settings` at line 118.
  - `test/ui-contracts.test.ts` — update `src/knot/*` paths, `MoreSection.tsx` → `SettingsPages.tsx`, and `<Knot` → `<Settings` (lines 982, 1018, 1941, 2184, 2456); **keep** historical `gone: 'src/knot/DisclosureSection.tsx'` untouched while updating its `home:` to `'src/settings/SettingsPages.tsx'`.
  - `test/brand-voice.test.ts` — `'src/knot'` → `'src/settings'` in `COPY_ROOTS`.
  - `docs/brand-voice-inventory.json` — update all `src/knot/*` keys to `src/settings/*`, with `Knot.tsx` → `Settings.tsx` and `MoreSection.tsx` → `SettingsPages.tsx`.

### Tests

- `npx vitest run test/brand-voice.test.ts test/appearancePalette.test.ts test/ui-contracts.test.ts test/diagnostics.test.ts test/boundaries.test.ts`
- `npm test` and `npm run typecheck` — full gate with unchanged test count.

### Stop inspecting when

- All 12 moved files, their direct importers, and source-path test entries are updated and typecheck cleanly.

### Verify

- `npx vitest run test/brand-voice.test.ts test/appearancePalette.test.ts test/ui-contracts.test.ts test/diagnostics.test.ts test/boundaries.test.ts`
- `npm test` and `npm run typecheck`
- Confirm `src/knot/` and `src/support/` no longer exist.

### Done when

- Gate is green, `src/knot/` and `src/support/` are gone, and all Settings/diagnostics files live in `src/settings/`.
- Acceptance story #2 is satisfied.
- Rollback: Revert the S02 commit.

## S03 — Rename `src/flow/` → `src/read/` (`Flow.tsx` → `Read.tsx`)

Depends: S02. Worker: `slice-builder` (mechanical moves + import rewrites; zero logic change).

Outcome: `src/flow/` is gone; the Read tab lives in `src/read/` (`Read.tsx` exporting `Read` / `ReadProps`), so all four tab folders match the four app tabs (`read`, `memory`, `prayer`, `library`).
Demo: `src/ui/EditionRoot.tsx` imports `Read` from `../read/Read`; `npm test && npm run typecheck` passes.
Safety/recovery: Pure `git mv` plus import/path updates; zero runtime behaviour change.

### Files

- Move & rename `src/flow/*` → `src/read/*` (`git mv`):
  - `src/flow/Flow.tsx` → `src/read/Read.tsx` (rename exported `Flow` → `Read`, `FlowProps` → `ReadProps`, `memo(function Read(...))`).
  - `src/flow/index.ts` → `src/read/index.ts` (refresh header comment to drop stale 5-zone / `cue echo` / `Recall` wording).
  - Move all remaining 25 files in `src/flow/` (`ArrivalZone.tsx`, `ChapterOpening.tsx`, `DismissalZone.tsx`, `HeadnoteSheet.tsx`, `NextBook.tsx`, `PickRetry.tsx`, `ScriptureZone.tsx`, `SealFlight.tsx`, `SealZone.tsx`, `StudyHint.tsx`, `bolt.ts`, `followPause.ts`, `journalLayout.ts`, `pickFailure.ts`, `readingPlace.ts`, `readingProgress.ts`, `readingTitle.ts`, `returnLink.ts`, `sealFlightMath.ts`, `sealHandoff.ts`, `sealPage.ts`, `sealTiming.ts`, `useNotesFollow.ts`, `useVerseStudy.ts`, `warmPrior.ts`) into `src/read/`.
- Update callers & source-path tests (MODIFY):
  - `src/ui/EditionRoot.tsx` (`import { Read } from '../read/Read'`, `import type { DraftGuard } from '../read/HeadnoteSheet'`, `<Read ... />`) and any other `src/` importers (`src/library/*`, `src/study/*`, `src/tapestry/*`, `src/ui/*`, etc.).
  - All `test/` importers (`bolt`, `editionJourney`, `flight`, `followPause`, `heldCloth`, `pickRetry`, `readingPlace`, `readingProgress`, `readingTitle`, `returnLink`, `sealFlight`, `sealGesture`, `sealPage`, `tapestryReplay`, `tapestryReplayMemo`, `tapestryS14*`, `tapestrySealHandoff`, `tapestryThumbnail`, `verseStatus`, etc.).
  - `test/appearancePalette.test.ts` — update `src/flow/*` paths AND `<Flow` → `<Read` at line 118.
  - `test/ui-contracts.test.ts` — update `src/flow/*` paths and `<Flow` / `export const Flow = memo(function Flow(` → `<Read` / `export const Read = memo(function Read(` (lines 677, 678, 701, 946, 982, 1018, 1851, 2049, 2184); **keep** historical `gone: 'src/flow/WhatsNewCard.tsx'` untouched.
  - `test/brand-voice.test.ts` — `'src/flow'` → `'src/read'` in `COPY_ROOTS`.
  - `docs/brand-voice-inventory.json` — update all `src/flow/*` keys to `src/read/*`, with `Flow.tsx` → `Read.tsx`.

### Tests

- `npx vitest run test/brand-voice.test.ts test/appearancePalette.test.ts test/ui-contracts.test.ts test/boundaries.test.ts`
- `npm test` and `npm run typecheck` — full gate with unchanged test count.

### Stop inspecting when

- All 27 moved files, their direct importers, and source-path test entries are updated and typecheck cleanly.

### Verify

- `npx vitest run test/brand-voice.test.ts test/appearancePalette.test.ts test/ui-contracts.test.ts test/boundaries.test.ts`
- `npm test` and `npm run typecheck`
- Confirm `src/flow/` no longer exists.

### Done when

- Gate is green, `src/flow/` is gone, and the four tab folders are `src/read/`, `src/memory/`, `src/prayer/`, and `src/library/`.
- Acceptance story #3 is satisfied.
- Rollback: Revert the S03 commit.

## S04 — Standardize `test/` and `scripts/device/` filenames

Depends: S03. Worker: `slice-builder` (mechanical renames + 3 import updates).

Outcome: Every `test/*.test.ts` file uses descriptive `camelCase` (zero kebab-case, zero slice-numbered `*S14*`, no misleading `cueTerms*`), and every file under `scripts/` uses `kebab-case`.
Demo: Listing `test/*.test.ts` and `scripts/**/*` shows 100% consistent casing; full Vitest suite passes with the exact same test count.
Safety/recovery: Pure `git mv` plus import/comment pointer updates; zero test-logic changes.

### Files

- Rename 10 kebab-case test files to `camelCase` (`git mv`):
  - `test/brand-voice.test.ts` → `test/brandVoice.test.ts`
  - `test/catch-me-up-parse.test.ts` → `test/catchMeUpParse.test.ts`
  - `test/launch-hang.test.ts` → `test/launchHang.test.ts`
  - `test/reconcile-steps.test.ts` → `test/reconcileSteps.test.ts`
  - `test/render-path-cost.test.ts` → `test/renderPathCost.test.ts`
  - `test/study-assets.test.ts` → `test/studyAssets.test.ts`
  - `test/study-build.test.ts` → `test/studyBuild.test.ts`
  - `test/study-cue-cost.test.ts` → `test/studyCueCost.test.ts`
  - `test/study-selection.test.ts` → `test/studySelection.test.ts`
  - `test/ui-contracts.test.ts` → `test/uiContracts.test.ts`
- Rename 4 confusing / slice-numbered test files to descriptive `camelCase` (`git mv`):
  - `test/cueTermsFastPath.test.ts` → `test/studyTermsFastPath.test.ts`
  - `test/tapestryS14Device.test.ts` → `test/tapestryOfferLifecycle.test.ts`
  - `test/tapestryS14Fix4.test.ts` → `test/tapestryThumbnailCache.test.ts`
  - `test/tapestryS14Fix5.test.ts` → `test/tapestryRowImages.test.ts`
- Align `scripts/device/` (`git mv` + 3 caller updates):
  - `scripts/device/plateFixtures.ts` → `scripts/device/plate-fixtures.ts`
  - Update references in `scripts/device/plate-fixtures.mjs`, `test/plateFixtures.test.ts`, and `test/tapestryThumbnailCache.test.ts` (ex-`tapestryS14Fix4.test.ts`).
- Update test-filename comment pointers (MODIFY):
  - `test/appearancePalette.test.ts` (`test/ui-contracts.test.ts` → `test/uiContracts.test.ts`)
  - `test/navigation.test.ts` (`test/ui-contracts.test.ts` → `test/uiContracts.test.ts`)

### Tests

- `npm test` and `npm run typecheck` — confirm total test count is unchanged.

### Stop inspecting when

- All 15 renames and 5 reference updates pass the gate.

### Verify

- `npm test` and `npm run typecheck`
- PowerShell check confirming zero `test/*.test.ts` filenames contain `-` or `S14`, and zero `scripts/**/*` filenames contain uppercase letters.

### Done when

- Gate is green with identical test count and consistent filename casing across `test/` and `scripts/`.
- Acceptance story #4 is satisfied.
- Rollback: Revert the S04 commit.

## S05 — Sync canonical vocabulary in `AGENTS.md`, `docs/CONTEXT.md`, `docs/BRAND.md`, skills, and `librarian.md`

Depends: S04. Worker: `slice-builder` (or `inline`).

Outcome: All live docs, glossary, brand rules, skills, and the `librarian` agent definition match the new canonical folder/file names and four-tab app, and the `librarian` now catches future naming/vocabulary drift automatically during post-ship and big tidy visits.
Demo: `git grep -nE "src/knot|src/flow|src/review|src/support|ui-contracts\.test|brand-voice\.test" -- AGENTS.md docs/CONTEXT.md docs/BRAND.md docs/agents/ .agents/ .claude/` returns nothing; `npm test && npm run typecheck` passes.
Safety/recovery: Pure docs/rules edits; zero app code changes.

### Files

1. `AGENTS.md` — MODIFY — Under `## Source layout`: update `flow` → `read`, `knot (the settings sheet)` → `settings`, remove `support` (folded into `settings`), and list the active folders accurately (`onboarding · read (Arrival·Scripture·Seal·Dismissal) · settings · library · memory · prayer · study · tapestry · reminder · notify · text · headnote · log · backup · reset · brand · whatsNew · ui · errors · services · startup · state`).
2. `docs/CONTEXT.md` — MODIFY —
   - Under `## The reading screen` → `**The arrival**`: remove `, and the cue` (retired in `v0.14.0`).
   - Under `## Where things live` → `**The tabs**`: change `Read · Memory · Library, the app's three homes` to `Read · Memory · Pray · Library, the app's four homes`.
   - Under `## Actions` → `**Settings (the knot)**`: change to `**Settings**` and remove `"Knot" is the code's name for it;`.
3. `docs/BRAND.md` — MODIFY — Under `## Scripture is the voice`: replace `cue, remembered passage, and partner name` with `remembered passages, verse notes, headnotes, and prayer points`; remove `Validated SRBAI questions, factual experiment reports,` (leaving `safety copy, consent, and instructions are not devotional prose and remain when needed`).
4. `.agents/skills/plan/SKILL.md` — MODIFY —
   - Update **Shared hotspots** line: `src/flow/Flow.tsx` → `src/read/Read.tsx`, `src/knot/Knot.tsx` → `src/settings/Settings.tsx`, `src/knot/MoreSection.tsx` → `src/settings/SettingsPages.tsx`.
   - Update Phase 2 test callers: `test/ui-contracts.test.ts` → `test/uiContracts.test.ts`, `test/brand-voice.test.ts` → `test/brandVoice.test.ts`.
5. `.agents/skills/visual-surgery/SKILL.md` — MODIFY — Line 40: update `src/flow, src/knot` → `src/read, src/settings`.
6. `.agents/skills/level-up-ui/references/production-gate.md` — MODIFY — Line 28: update `the knot editor` → `the Settings editor` (keeping the commit ref).
7. `docs/agents/device.md` — MODIFY — Lines 66–67: update `rec.mjs knot 3 ... → .device/knot.png` example to `rec.mjs settings 3 ... → .device/settings.png`.
8. `.claude/agents/librarian.md` — MODIFY —
   - Under **After a plan ships** step 2: explicitly note that factual doc sync includes keeping `docs/CONTEXT.md` and `docs/BRAND.md` free of retired-feature mentions (factual sync only, never changing rules).
   - Under **Big tidy, when asked**: add **Naming & vocabulary consistency** — audit `src/` folder names against `docs/CONTEXT.md` canonical domains/tabs, check `test/*.test.ts` for descriptive `camelCase` (no kebab-case or slice-numbered `*SNN*` names) and `scripts/` for `kebab-case`, and lodge a grouped `group:housekeeping` GitHub issue for any drift (still **never editing app code itself**).
9. `docs/agents/orchestrator.md` — MODIFY — Under `## Additions` → `Automatic post-ship housekeeping`: mention that the `librarian` also flags folder/file naming drift as a grouped `group:housekeeping` issue during big tidy (never editing app code).

### Tests

- `npm test` and `npm run typecheck` — full gate.
- `node scripts/catch-me-up.mjs` — runs cleanly.

### Stop inspecting when

- All 9 named docs/rule files match the renamed paths and canonical vocabulary.

### Verify

- `npm test` and `npm run typecheck`
- `node scripts/catch-me-up.mjs`
- `git grep -nE "src/knot|src/flow|src/review|src/support|ui-contracts\.test|brand-voice\.test" -- AGENTS.md docs/CONTEXT.md docs/BRAND.md docs/agents/ .agents/ .claude/` returns nothing.

### Done when

- Gate is green, zero stale folder/test references remain in live docs/skills/rules, and `librarian.md` enforces ongoing naming checks.
- Acceptance stories #5 and #6 are satisfied.
- Rollback: Revert the S05 commit.

## S06 — Adopt canonical crew names (`Foreman` & `Inspector`)

Depends: S05. Worker: `slice-builder` (or `inline` — touches `#84` header line once merged/built).

Outcome: Every live rulebook file, skill, and agent brief uses **Foreman** (replacing `Orchestrator` and leftover `coordinator`) and **Inspector** (replacing `Checker`), `docs/agents/orchestrator.md` is renamed to `docs/agents/foreman.md`, and `#84`'s `Orchestrator:` line becomes `Foreman:` — while `AGENTS.md`'s `## Orchestration` heading and `#84`'s `orchestration` label stay intact for signpost and `catch-me-up.mjs` compatibility.
Demo: `git grep -inE "orchestrator|coordinator|\bchecker\b" -- AGENTS.md docs/agents/ .claude/agents/ .agents/skills/ scripts/device/` returns zero stale role references; `npm test && npm run typecheck` and `node scripts/catch-me-up.mjs` pass.
Safety/recovery: Mechanical doc rename (`git mv` + text updates); preserves `## Orchestration` heading and `orchestration` label so external pointers and `catch-me-up.mjs` never break.

### Files

- `docs/agents/orchestrator.md` → `docs/agents/foreman.md` (`git mv`) — rename title `# Orchestrator rules` → `# Foreman rules`; replace role terms `orchestrator`/`Orchestrator` → `Foreman` (`Foreman:` on `#84` body layout), `checker`/`Checker` → `Inspector`, and update `Name workers by role.` crew list (`Builder`, `Inspector`, `Proofreader`, `Librarian`, `Scout`) and example (`Inspector: study-notes S02 recheck`). Keep the `orchestration` GitHub label reference for `#84`.
- `AGENTS.md` — MODIFY — Keep the `## Orchestration` heading (for external signposts), update `docs/agents/orchestrator.md` → `docs/agents/foreman.md`, replace `orchestrator`/`Orchestrator:` → `Foreman`/`Foreman:`, and rename the `Checker:` worker report block to `Inspector:`.
- `docs/agents/device.md` — MODIFY — Update `docs/agents/orchestrator.md` → `docs/agents/foreman.md` and `checker`/`Checker` → `Inspector`.
- `.claude/agents/librarian.md`, `.claude/agents/proofreader.md`, `.claude/agents/slice-builder.md`, `.claude/agents/slice-builder-hard.md` — MODIFY — Replace `orchestrator` and `coordinator` → `Foreman` (leaving `slice-builder` / `slice-builder-hard` agent filenames intact as Claude Code subagent IDs).
- `.agents/skills/catch-me-up/SKILL.md`, `.agents/skills/dev/SKILL.md`, `.agents/skills/plan/SKILL.md`, `.agents/skills/plan/references/complex-plans.md`, `.agents/skills/plan/references/exec-template.md`, `.agents/skills/plan/references/parking.md`, `.agents/skills/user-test/SKILL.md`, `.agents/skills/wrap-up/SKILL.md` — MODIFY — Replace `orchestrator`/`coordinator` → `Foreman`, `docs/agents/orchestrator.md` → `docs/agents/foreman.md`, and `checker` → `Inspector`. (In `complex-plans.md` line 57, clarify that planning is separate from the Foreman's execution role.)
- `scripts/device/plate-fixtures.mjs` and `scripts/device/plate-fixtures.ts` — MODIFY — Update comment references from `checker` → `Inspector`.

### GitHub side-effect (executed by the Foreman during S06)

- Update `#84`'s header line `Orchestrator: <session-id>` → `Foreman: <session-id>` and the intro sentence (`Only the Foreman edits this body.`), keeping the `orchestration` label untouched so `scripts/catch-me-up.mjs` continues detecting `#84`.

### Tests

- `npm test` and `npm run typecheck`
- `node scripts/catch-me-up.mjs`

### Stop inspecting when

- All named rule, skill, agent, and script-comment files are updated and grep confirms zero stale role names remain.

### Verify

- `npm test` and `npm run typecheck`
- `node scripts/catch-me-up.mjs` (still finds `#84` cleanly via label `orchestration`)
- `git grep -inE "orchestrator|coordinator|\bchecker\b" -- AGENTS.md docs/agents/ .claude/agents/ .agents/skills/ scripts/device/` returns nothing.
- Confirm `docs/agents/foreman.md` exists and `docs/agents/orchestrator.md` is gone.

### Done when

- Gate is green, `docs/agents/foreman.md` is live, zero stale `orchestrator`/`coordinator`/`checker` role references remain in live docs/skills/agents, and `#84` uses `Foreman:`.
- Acceptance story #7 is satisfied.
- Rollback: Revert the S06 commit and restore `Orchestrator:` on `#84`.

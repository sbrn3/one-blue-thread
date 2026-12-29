# Execute Housekeeping (#158, #160, #161 + librarian labels)

Grade: C2 — 11 docs/rule files across 1 layer, 3 ordered slices, plus git/GitHub housekeeping; no app code, no schema/migration, no emulator, no release tag.

## Requirements

1. As an agent or owner reading the workflow rules, I want zero contradictions across `AGENTS.md`, `docs/agents/*`, `.agents/skills/*`, `.claude/agents/*`, and `docs/handover-plan-token-efficiency.md`, so that every session follows one consistent contract (#158).
2. As the owner triaging GitHub issues, I want every open non-#84 issue to carry one type label and one `group:*` label maintained automatically by the `librarian`, so that issues stay grouped cleanly for planning.
3. As the owner reviewing project history and pending decisions, I want `docs/plans/README.md` to reflect shipped/superseded plans accurately and `STATUS.md` to hold only active owner-only items (with the 3 small app-UX questions moved to a GitHub issue), so that `STATUS.md` stays short and actionable (#160).
4. As the owner preserving lasting product decisions, I want the missing `2026-12-20 — the picture follows the reader (grill: tapestry-art)` entry salvaged from `thread-tapestry` into `JOURNAL.md`, and the 6-line `Name workers by role.` rule salvaged from `thread-crew-rulebook` into `docs/agents/orchestrator.md`, before any old worktree is removed (#158, #161).
5. As the owner managing this workspace, I want all 43 old local worktrees removed (keeping only `thread`, fast-forwarded to `origin/main`, plus the active build worktree until merge) and the 62 already-merged remote branches deleted while preserving all 8 unmerged remote branches, so the workspace and remote stay tidy without losing unmerged history (#161).
6. As the owner planning follow-up work, I want #147 (`project-kit` & `/new-project`) left untouched here so it can be planned separately after these reconciled rules land on `main`.

Testing decisions: pure docs/rule/git housekeeping — the existing `npm test` (including `test/catch-me-up-parse.test.ts`), `npm run typecheck`, `node scripts/catch-me-up.mjs`, targeted `git grep`, `gh` label verification, and `git worktree` / `git branch -r` checks cover everything automatically. One lightweight owner spot-check confirms the GitHub Issues page and trimmed `STATUS.md` look right.

## Protocol

Use one fresh session (or the orchestrator inline) per slice in order (`S01 → S02 → S03`). Read only `AGENTS.md`, this protocol, the slice, `git status --short`, `git log --oneline -5`, and named files. Do not read `plan.html`, other slices, or `../thread-plan_3.html` unless the slice names that dependency. Append one bounded `PROGRESS.md` entry (`SNN status | files N | focused result | suite result | types result | gap …`, ≤80 tokens), return at most 150 tokens, and stop.

Run `npm test` and `npm run typecheck` before every commit.

## Standing decisions

- Branch/worktree/PR policy: `docs/housekeeping` (orchestrator builds in a sibling build worktree or updates `docs/housekeeping` from `main`), 1 commit per slice, 1 PR closing `#158`, `#160`, and `#161`. No release tag and no `What's new` entry since nothing a reader notices changes.
- Hard rules: zero app code edits, zero schema/migration changes, no `Math.random()`.
- Owner explicitly authorized (2026-12-29):
  - removing all 43 old local worktrees (including the 7 dirty/unmerged ones, **only after** S01 and S02 have salvaged `thread-crew-rulebook`'s 6-line rule and `thread-tapestry`'s 22-line `JOURNAL.md` entry);
  - deleting the 62 remote branches merged into `origin/main`;
  - keeping all 8 unmerged remote branches intact on `origin`;
  - creating and applying the 7 `group:*` labels on GitHub;
  - opening 1 GitHub `question` issue for the 3 small app-UX decisions moved from `STATUS.md`.
- Out of scope: `#147` (`project-kit` & `/new-project`) is left untouched and planned separately after this PR merges.
- Cross-slice integration owner: orchestrator (`inline`).

## Slices

Run in order: `S01 → S02 → S03`.

## S01 — Reconcile workflow rules & add librarian `group:*` labels (#158)

Depends: none. Worker: inline (or `slice-builder`).

Outcome: Every workflow/agent rule file agrees on `plan.html` updates, `proofreader`, Standing authority, emulator-first device checks, role-prefixed worker names, `PROGRESS.md` format, and `group:*` issue labels; all 33 open non-#84 GitHub issues carry at least 1 type label and exactly 1 `group:*` label.
Demo: Read `AGENTS.md`, `docs/agents/orchestrator.md`, `docs/agents/device.md`, `.agents/skills/plan/references/complex-plans.md`, `.claude/agents/slice-builder*.md`, `.claude/agents/librarian.md`, and `docs/handover-plan-token-efficiency.md` with zero contradictions; list open GitHub issues and see every non-#84 issue carrying its type + `group:*` label.
Safety/recovery: Non-destructive label additions; doc edits stay on branch and revert cleanly.

### Files

- `AGENTS.md` — MODIFY — Under `## Working rules`, update `Commit/push/merge/deploy each require explicit user authorization` to add inline parenthetical: `(for plans in the Build queue, standing authority in docs/agents/orchestrator.md provides this authorization)`.
- `docs/agents/orchestrator.md` — MODIFY —
  1. Insert the salvaged 6-line rule verbatim right before `**Watch workers' pace.**`:
     ```markdown
     **Name workers by role.** Start every worker's label with its crew role, then the plan, slice and
     job: `Checker: study-notes S02 recheck`. The label is what the owner sees in the agent list
     (Claude Code: the Agent tool's `description`). The roles are `Builder`, `Checker`,
     `Proofreader`, `Librarian` and `Scout` (read-only lookups). A worker fixing a slice is still a
     `Builder`. Use one of these for every worker; don't invent a role for a single job.
     ```
  2. Under `## Additions` → `Automatic post-ship housekeeping` → `*Automatic:*`, update the label mention from `enforces the standard format and labels (bug, enhancement, documentation, question; ...)` to also include the 7 `group:*` planning-group labels (`group:small-bugs`, `group:accessibility`, `group:deep-bug`, `group:product-public`, `group:visual-polish`, `group:big-feature`, `group:housekeeping`).
- `docs/agents/device.md` — MODIFY — Under `**Screen reviews.**`, state explicitly at the top of the section that automated/checker runs target the **Android emulator (`edition`) by default** per `docs/agents/orchestrator.md`, and only target the owner's phone (`ZY22KR4XFF`, dev app `com.sngugi.thread.dev`) when the owner explicitly hands over the phone. Keep all phone-safety rules intact.
- `.agents/skills/plan/references/complex-plans.md` — MODIFY — Under `## Execution contract` step 4, align with the per-slice checklist and `docs/agents/orchestrator.md`: state that risky slices (🟡 or touching event log, migrations, notifications, or backup crypto) use a fresh read-only `proofreader` *instead of* `$code-review`.
- `.claude/agents/slice-builder.md` — MODIFY — Step 6: drop `| turns used: N (approx)` so the format matches `SKILL.md` and `exec-template.md`: `SNN status | files N | focused result | suite result | types result | gap ...`.
- `.claude/agents/slice-builder-hard.md` — MODIFY — Step 6: remove `Add turns used: N (approx).` so it matches `slice-builder.md`, `SKILL.md`, and `exec-template.md`.
- `docs/handover-plan-token-efficiency.md` — MODIFY — Add a prominent status banner at the top marking it **Historical / archived (superseded by `.agents/skills/plan/` and `AGENTS.md`)** and explicitly noting that live rules (including updating `plan.html` slice cards during execution and Windows PowerShell-compatible verification commands instead of POSIX `tail -5`) live in `.agents/skills/plan/SKILL.md` and `references/complex-plans.md`. Replace the POSIX `tail -5` example line or mark it clearly as historical so no agent copies it.
- `.claude/agents/librarian.md` — MODIFY — Under `**Issue-tracker stewardship (every non-#84 issue)**` item 1, expand label stewardship so every open non-#84 issue carries **1 type label** (`bug`, `enhancement`, `documentation`, `question`) **and 1 `group:*` label** from this fixed set of 7:
  - `group:small-bugs` — Self-contained everyday bugs good to batch
  - `group:accessibility` — TalkBack, keyboard Tab, font scale 2.0, contrast
  - `group:deep-bug` — Crashes, stalls, or protected mechanisms (C4 / needs investigation)
  - `group:product-public` — Onboarding, translations, flow UX, website/README, distribution
  - `group:visual-polish` — Edition artwork, icons, covers, highlight cues, drawn cards
  - `group:big-feature` — Larger new capabilities needing a full grill & plan
  - `group:housekeeping` — Worktrees, branches, workflow rules, stale docs, project-kit

### GitHub side-effects (executed by orchestrator during S01)

Create the 7 `group:*` labels via `gh label create --repo sbrn3/one-blue-thread --force`:

| Label | Color | Description |
| --- | --- | --- |
| `group:small-bugs` | `d93f0b` | Self-contained everyday bugs good to batch |
| `group:accessibility` | `5319e7` | TalkBack, keyboard Tab, font scale 2.0, contrast |
| `group:deep-bug` | `b60205` | Crashes, stalls, or protected mechanisms (C4 / needs investigation) |
| `group:product-public` | `0e8a16` | Onboarding, translations, flow UX, website/README, distribution |
| `group:visual-polish` | `fbca04` | Edition artwork, icons, covers, highlight cues, drawn cards |
| `group:big-feature` | `1d76db` | Larger new capabilities needing a full grill & plan |
| `group:housekeeping` | `6e7781` | Worktrees, branches, workflow rules, stale docs, project-kit |

Backfill type + `group:*` labels on all 33 open non-#84 issues:

- `group:small-bugs`: `#138` (`bug`), `#139` (`bug`), `#140` (`bug`), `#156` (`bug`), `#157` (`bug`), `#162` (`bug`)
- `group:accessibility`: `#137` (`bug`), `#145` (`bug`), `#149` (`bug`), `#152` (`bug`), `#159` (`bug`)
- `group:deep-bug`: `#122` (`bug`), `#125` (`bug`), `#148` (`bug`)
- `group:product-public`: `#97` (`documentation`), `#164` (`enhancement`), `#165` (`question`), `#166` (`documentation`), `#167` (`enhancement`)
- `group:visual-polish`: `#101` (`enhancement`), `#102` (`enhancement`), `#103` (`enhancement`), `#105` (`enhancement`), `#106` (`enhancement`), `#107` (`enhancement`), `#108` (`enhancement`), `#141` (`enhancement`)
- `group:big-feature`: `#142` (`enhancement`), `#143` (`enhancement`)
- `group:housekeeping`: `#147` (`documentation`), `#158` (`documentation`, `question`), `#160` (`documentation`, `question`), `#161` (`question`)

### Tests

- Existing gate suite (`npm test` and `npm run typecheck`) — no new unit tests needed for instruction/markdown edits.

### Stop inspecting when

- The 8 named files are located and each target heading/line is confirmed.
- No unexpected caller references `turns used`.

### Verify

- `npm test` and `npm run typecheck` pass.
- `git grep -n "turns used" -- .claude/agents .agents/skills` returns nothing.
- `gh issue list --repo sbrn3/one-blue-thread --state open --limit 50 --json number,labels` confirms every non-#84 open issue has at least 1 type label and exactly 1 `group:*` label.

### Done when

- The gate is green and edits stay inside the 8 named files.
- Acceptance stories #1, #2, and the `thread-crew-rulebook` half of #4 are satisfied.
- Rollback: Revert the S01 commit; GitHub labels are non-destructive and removable via `gh label delete`.

## S02 — Salvage `JOURNAL.md`, clean `docs/plans/README.md` & `STATUS.md`, open UX-questions issue (#160 + #161 salvage)

Depends: S01. Worker: inline (or `slice-builder`).

Outcome: `JOURNAL.md` contains the salvaged tapestry-art decision; `docs/plans/README.md` has accurate past-tense shipped rows and closed pre-v0.13.0 open notes; `STATUS.md` holds only Cultural review and `react-native-web`; the 3 small app-UX questions live in a new GitHub issue (`question`, `group:product-public`).
Demo: Run `node scripts/catch-me-up.mjs` and see the 2 remaining `STATUS.md` items with zero false drift in `docs/plans/README.md`; view the newly opened GitHub UX-questions issue.
Safety/recovery: Salvages the full 22-line `JOURNAL.md` entry verbatim below so S02 does not depend on `thread-tapestry` still existing.

### Files

- `JOURNAL.md` — MODIFY — Insert the salvaged entry from `thread-tapestry/JOURNAL.md` directly above `## 2026-12-20 — v0.14.0: match the mockup` (preserving exact reverse-chronological order):
  ```markdown
  ## 2026-12-20 — the picture follows the reader (grill: tapestry-art)

  The owner, on a concept mockup that joined the art and the cloth: "I'm a big fan of
  the idea of the procedurally generated art based on the user's interaction and
  reading history."

  - **Decision:** a book's picture is generated from the reader's own history and
    merges with the cloth into one tapestry, woven band by band as chapters are sealed.
    This reverses the edition rule that art is keyed by reference "and never by date"
    (`src/ui/art/registry.ts`). The owner chose this over a fixed picture with added details.
  - **Also decided:** an optional verse pick per seal adds that verse's detail, which makes
    this new stored input. The texture needs React Native Skia, a new dependency.
  - **Missed days:** a gap stays open until the reader returns, then a gold mend closes it
    and the thread comes back pale, regaining colour day by day. Chosen from six options in
    `docs/plans/tapestry-art/mockup.html` because a missed week should still leave the
    piece beautiful.
  - **Rereading** weaves over the same tapestry: embroidery on top and deeper colour.
  - **Past reading:** every tapestry, finished books included, is woven from the existing
    seal events. Nothing new is stored for the past.
  - **Verse pictures** come only from hand-chosen pictures (bespoke books) or plain words in
    the verse matched to a motif library. The app never decides what a verse means.
  ```
- `docs/plans/README.md` — MODIFY —
  1. Update the 5 shipped rows with stale future/pre-ship wording to concise past-tense outcomes: `seal-flow`, `page-transitions`, `save-merge`, `change-book`, `memory-reminders` (citing PRs/tags & `OUTCOME.md`).
  2. Update the 8 pre-`v0.13.0` rows (`aesthetic-thread-textile`, `app-quality-foundations`, `one-blue-thread-rebrand`, `knot-declutter`, `knot-opener-icon`, `recall-cloze-ladder`, `recall-settings`, `seal-affordance`) so their superseded UI device-check `Open:` notes are replaced with concise past-tense notes (pre-v0.13.0 device checks superseded by the illustrated edition; Cultural review tracked in `STATUS.md`, live NIV/ESV setup in `#167`).
  3. Add/update the `housekeeping` row to `✅ done` when wrapping up after S03 (or right before PR merge).
- `STATUS.md` — MODIFY — Under `## Needs the owner`:
  - Retire all 11 accumulated skipped phone-check bullets (`interface-audit`, `match-the-mockup`, `prayer-list`, `save-merge`, `tapestry-art`, `page-transitions`, `seal-flow`, `memory-reminders`, `end-of-book`, `small-bugs`, `study-notes` — their historical check records remain in each plan's `OUTCOME.md`/`PROGRESS.md`).
  - Remove the 3 bullets already tracked in GitHub issues (`Old remote branches` → `#161`, `Licensed translations` → `#167`, `stand-in row icons` → `#106`/`#141`).
  - Remove the 3 small app-UX open decisions after opening the new GitHub issue below.
  - Keep **only** these 2 owner-only bullets:
    - **Cultural review:** find someone competent in Jewish biblical practice to review the origin context line. [plan](docs/plans/one-blue-thread-rebrand/plan.html)
    - **Component renderer:** decide whether tests may add `react-native-web` for real render tests.

### GitHub side-effect (executed by orchestrator during S02)

Check `gh issue list --state open` first to avoid duplicates, then open one concise GitHub issue with labels `question` and `group:product-public`, title `Three small UX decisions from shipped plans (gear badge, Settings Done / Card details, Saved vs Bookmarks)`, using the librarian's standard `question` format (**What** · **Context** · **Decision needed**) listing:

1. Should the Settings gear also signal a new release? (`docs/plans/interface-audit/OUTCOME.md`)
2. Keep Card details' extra rows, and keep `Done` on a Settings subpage closing all of Settings? (`docs/plans/edition-fidelity-complete/OUTCOME.md`)
3. Rename `Library › Saved` to `Bookmarks`? (`docs/plans/save-merge/OUTCOME.md`)

### Tests

- `npx vitest run test/catch-me-up-parse.test.ts` — confirms `STATUS.md` and `docs/plans/README.md` parse cleanly.

### Stop inspecting when

- Insertion point in `JOURNAL.md`, the 13 rows in `docs/plans/README.md`, and all 17 bullets in `STATUS.md` are verified.

### Verify

- `npx vitest run test/catch-me-up-parse.test.ts`
- `node scripts/catch-me-up.mjs` (runs cleanly, prints the 2 remaining `STATUS.md` items, reports no false drift in `docs/plans/README.md`).
- `npm test` and `npm run typecheck` pass.

### Done when

- The gate is green and edits stay inside the 3 named files.
- Acceptance stories #3 and the `thread-tapestry` half of #4 are satisfied.
- Rollback: Revert the S02 commit (and close the newly opened UX-questions issue if reverting).

## S03 — Prune 43 old local worktrees & delete 62 merged remote branches (#161)

Depends: S01, S02 (MUST verify both S01 and S02 are committed first so salvaged content is safely in git!). Worker: inline (orchestrator only — destructive git/remote operations).

Outcome: Only primary clone `thread` (fast-forwarded to `origin/main`) and the active build worktree remain locally; all 62 merged remote branches are deleted; all 8 unmerged remote branches remain untouched on `origin`.
Demo: `git -C thread worktree list` shows only `thread` (and the active build worktree until post-merge cleanup); `git -C thread branch -r` shows `origin/main`, `origin/HEAD`, the active build branch (until merge), and the exact 8 preserved unmerged remote branches.
Safety/recovery: Verify S01 and S02 salvage commits and assert zero overlap with the 8 protected unmerged remote branches before running any removal or deletion.

### Safety pre-checks (abort if any fails)

1. Confirm S01 (`docs/agents/orchestrator.md` contains `Name workers by role.`) and S02 (`JOURNAL.md` contains `2026-12-20 — the picture follows the reader`) are committed on the build branch.
2. Confirm `git -C thread status --porcelain` is empty before fast-forwarding `thread` (`main`) to `origin/main`.
3. Record the exact list of **8 protected unmerged remote branches** and assert **none** appear in the delete list:
   - `origin/docs/experiment-suite-review`
   - `origin/docs/library-contrast`
   - `origin/docs/match-the-mockup`
   - `origin/docs/memory-one-tap`
   - `origin/docs/prayer-list-grill`
   - `origin/docs/tapestry-art`
   - `origin/docs/whats-new-popup`
   - `origin/feat/reading-motion`

### Steps (Windows PowerShell)

1. Fast-forward primary clone `thread`: `git -C thread fetch origin --prune`; `git -C thread merge --ff-only origin/main`.
2. Enumerate `git -C thread worktree list --porcelain` and remove every worktree **except** `thread` and the active build worktree (use `git -C thread worktree remove` for clean ones and `--force` for the 7 owner-approved dirty/unmerged worktrees: `thread-crew-rulebook`, `thread-main-check`, `thread-tapestry`, `thread-experiment-suite-review`, `thread-library-contrast`, `thread-prayer-plan`, `thread-whats-new-popup`). Run `git -C thread worktree prune`. Also delete stale local branches already merged into `origin/main` (keeping `main` and the active build branch).
3. Compute the exact merged remote branch list: `git -C thread branch -r --merged origin/main`, exclude `origin/main`, `origin/HEAD`, and the active build branch; verify the list has zero overlap with the 8 protected unmerged remote branches; delete those merged remote branches via `git -C thread push origin --delete <branches>` (in batches if needed).
4. Run `git -C thread fetch origin --prune`.
5. Open PR for `docs/housekeeping` with `Closes #158`, `Closes #160`, `Closes #161`, merge with `--match-head-commit`, fast-forward `thread` to `origin/main`, and remove the build worktree per automatic post-ship housekeeping.

### Files

- None modified inside the repo (git worktree / remote branch cleanup only; `docs/plans/housekeeping/PROGRESS.md` and `plan.html` updated as normal).

### Tests

- `npm test` and `npm run typecheck` pass.

### Stop inspecting when

- Worktree list and remote branch list match the expected counts and protected branch list exactly.

### Verify

- `git -C thread worktree list` shows only `thread` (plus the active build worktree until post-merge cleanup).
- `git -C thread branch -r` shows `origin/main`, `origin/HEAD`, the active build branch (until merge), and the exact 8 preserved unmerged remote branches — 0 of the 62 merged remote branches remain.
- `npm test` and `npm run typecheck` pass.

### Done when

- Pre-checks passed, cleanup verified, PR merged, and `#158`, `#160`, `#161` closed.
- Acceptance stories #5 and #6 are satisfied.
- Rollback: Local worktrees can be recreated from `origin` or `main` commits; remote branch deletion is irreversible (all 62 deleted branches are already merged ancestors of `origin/main`, so zero commits are lost).

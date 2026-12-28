# Execute the crew rulebook

Grade: C2. Three slices, in order, one commit each, one PR. No tag: nothing a reader can notice changes.

## Protocol

Read `AGENTS.md`, this file and the files a slice names. Append one line per slice to `PROGRESS.md`. The orchestrator can build this inline.

## Standing decisions

- Branch `docs/crew-rulebook`, which already holds this plan. Update it from `main` first.
- Old plan folders are history. Don't edit them, even where they mention `ROADMAP.md`.
- Delete nothing beyond the files named here. Remove no worktrees.

## S01: split the rulebook

Files in `docs/plans/crew-rulebook/draft/` are the exact text to install. They are based on `AGENTS.md` at be3377e.

1. Run `git diff be3377e origin/main -- AGENTS.md`. Carry any change into the matching draft file.
2. Move `draft/AGENTS.draft.md` to `AGENTS.md`, `draft/docs-agents/*` to `docs/agents/`, and `draft/claude-agents/*` to `.claude/agents/`. The `draft/` folder is then gone.
3. `.claude/agents/slice-builder.md` and `slice-builder-hard.md`: step 7 becomes "Reply with the Builder report from `AGENTS.md` → Worker reports, at most 150 tokens. Never paste logs or diffs. Report failures as failures."
4. `.agents/skills/plan/references/exec-template.md`, under `### Verify`: add "For each screen to check: how to reach it (a fixture or exact steps) and the mockup it must match. Prove the first one can be reached before building past the first slice."
5. Other files that point to `AGENTS.md` → Orchestration still work, because the section stays and links on. Fix `STATUS.md` and `app.config.js` only if a pointer names moved text.

**Verify**
- Every line of the old `AGENTS.md` is in `AGENTS.md`, `docs/agents/orchestrator.md` or `docs/agents/device.md`, except the lines that only pointed to its old place.
- `npm test` and `npm run typecheck` pass.
- A fresh read-only worker, given only `AGENTS.md`, can say which files a checker and an orchestrator must read.

## S02: one home for each fact

| Fact | Home |
|---|---|
| What is released | GitHub releases |
| What is being built, and what's next | Build queue, issue #84 |
| Status of each plan | `docs/plans/README.md` |
| Ideas and bugs | GitHub issues |
| Lasting decisions, and why | `JOURNAL.md`, with details in the plan |
| What needs the owner | `STATUS.md` |

1. `ROADMAP.md`: delete. Its open items are already issues #138 to #144 (#144, Apple support, is closed as parked). Before deleting, check for items added since 2026-12-28 and open an issue for each.
2. `STATUS.md`: reduce to a short intro linking to the homes above, then one list, "Needs the owner". Go through its old next actions and each `OUTCOME.md` since v0.13.0: keep what is still true and needs the owner, such as skipped phone checks. Open an issue for a bug that has none. Drop what is done.
3. `docs/plans/README.md`: remove the older duplicate rows for tapestry-art, save-merge and page-transitions; add memory-one-tap; correct agent-neutral-orchestration (done, PR #85); drop the line about keeping it in sync with `STATUS.md`.
4. `AGENTS.md`: put the table above in Project documents in place of the `STATUS.md` and `ROADMAP.md` rows, with the rule "Every fact has one home, and everywhere else links to it." Change the `JOURNAL.md` row to lasting decisions only. Fix the `ROADMAP.md` mention under What this is.
   `docs/agents/orchestrator.md`: change the line calling `STATUS.md` the short human snapshot.
5. Skills `catch-me-up`, `plan`, `save-plan`, `wrap-up` and `level-up-ui`: replace each instruction to read or update `ROADMAP.md`, or to copy plan status into `STATUS.md`, with the fact's home.
6. `scripts/catch-me-up.mjs` and `scripts/lib/catch-me-up-parse.mjs`: stop reading `ROADMAP.md`; remove the `STATUS.md` checks for last-updated date, branch state and Active plans; keep reporting a plan folder that the index misses, and also report a slug listed twice. Read bracketed links such as `[slug](slug/plan.html)` as slugs, which the ledger parser skips today. Print the "Needs the owner" list in place of next actions. Update `test/catch-me-up-parse.test.ts` to match, starting with a failing test for the double row and the linked slug.

**Verify**
- `npm test` and `npm run typecheck` pass.
- `node scripts/catch-me-up.mjs` runs and reports no false drift.
- `git grep -n "ROADMAP.md" -- ':!docs/plans' ':!JOURNAL.md'` finds nothing.

## S03: fewer skills, and none out of date

Depends: S02, which edits some of the same files. Worker: inline. One commit. About 20 files, which is over the usual C2 count, but every one is instruction text and most are a few lines.

Outcome: nine working skills instead of sixteen, and none that contradicts the rules.
Demo: a fresh session given `/close-tab` closes a task using `wrap-up`, and compares with `origin/main`.

### Files to install

`docs/plans/crew-rulebook/draft-s03/skills/` holds the exact text, based on `.agents/skills/` at be3377e. First run `git diff be3377e origin/main -- .agents/skills` and carry in any later change, S02's included. Then copy each file over the same path under `.agents/skills/` and delete `draft-s03/`.

- **Rewritten:** `wrap-up`, `dev`, `visual-surgery` and the skills `README.md`.
- **New:** `plan/references/parking.md`, from `save-plan`.
- **One line each, saying where to go:** `close-tab`, `save-plan`, `kill-node`, `design-audit`, `user-test`, `write-tests`, `update-wiki`. Leave their `agents/openai.yaml` files alone.

### Small edits

| File | Change |
|---|---|
| `plan/SKILL.md`, Before Phase 1 | Run `git fetch origin`, then compare with `git log --oneline HEAD..origin/main`, not local `main` |
| `plan/SKILL.md`, Phase 9 step 8 | `/save-plan` if approved but deferred becomes `references/parking.md` if the owner parks it |
| `plan/SKILL.md`, Phase 6 | Drop "Thread has no in-app owner-check strip, so"; keep where `you` items appear |
| `plan/references/complex-plans.md` | Drop Repowise, both plan linter mentions, the owner-check strip, and where `/new-project` copies workers from |
| same, per-slice step 4 | Add: a risky slice gets the `proofreader` instead (`docs/agents/orchestrator.md`) |
| same, Execution contract step 1 | One failing test at a seam, following the closest existing test file. No mention of `$write-tests` |
| `plan/templates/plan-template.html`, Check panel comment | Drop the in-app strip option; keep how to list each `you` check |
| `code-review/SKILL.md`, step 1 | Fetch first, then `git merge-base HEAD origin/main` |
| `code-review/SKILL.md`, step 4 | Do both axes yourself, start no more agents, and let no other agent edit the checkout. The `proofreader` follows this skill, so "sub-agents only on request" no longer fits |
| `level-up-ui/SKILL.md` | `/design-audit` becomes `/visual-surgery` → Audit only |
| `.claude/agents/slice-builder.md`, step 1 | `STATUS/ROADMAP/JOURNAL` becomes `STATUS/JOURNAL` |
| `.claude/agents/librarian.md`, After a plan ships | Add: if what a reader sees or does changed, make the smallest matching correction to `README.md` and `docs/index.html` |
| `AGENTS.md`, Working rules | `/kill-node` becomes the `dev` skill |
| `docs/plans/README.md` | `/save-plan` becomes `plan`'s `references/parking.md` |

`catch-me-up` changes only in S02. `grill` and `improve-codebase-architecture` don't change.

### Verify

- `npm test` and `npm run typecheck` pass.
- `git grep -nE "Repowise|plan linter|owner-check|merge-base HEAD main|\.\.main" -- .agents .claude` finds nothing.
- `git grep -nE '/(close-tab|save-plan|kill-node|design-audit|user-test|write-tests|update-wiki)\b|[$]write-tests' -- .agents/skills .claude AGENTS.md docs/plans/README.md ':!*/openai.yaml'` finds nothing.
- Every file the skills name exists.
- A fresh read-only worker, given only `.agents/skills/`, says what it would do for `/close-tab`, `/kill-node` and `/user-test`. It should reach `wrap-up`, reach `dev` only on an explicit request, and refuse the retired one.

### Known limits

- The shared kit and the owner's global shortcuts don't change here. The shortcuts still list the old names, and the one-line files catch them.
- No Codex or Antigravity run is part of this check.

Going back: revert the commit.

## After merging

- Start study-notes as planned.
- The first `librarian` visit is after study-notes ships. Its first big tidy is when the queue is next empty.

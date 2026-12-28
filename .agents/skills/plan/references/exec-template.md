# Execute {{PLAN_TITLE}}

Grade: {{C2|C3|C4}} — {{triggering signals}}

## Requirements

Numbered stories (Phase 3), then Testing decisions. Slices cite story numbers.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice,
`git status --short`, `git log --oneline -5`, and named files. Do not read
`plan.html` (except its Check tab when the slice runs it), other slices, project status/history, or `../thread-plan_3.html` unless the slice
names that dependency. Append one bounded `PROGRESS.md` entry, return at most
150 tokens, and stop.

Budgets: shared instructions <=500 estimated tokens; slice target <=1,200 and
hard limit 2,000; progress entry <=80; worker result <=150. Work budget: at most about 8 files per slice, at most 3 of them shared hotspots, within one builder's turn cap. Estimate tokens as
UTF-8 bytes divided by four until telemetry is available.

Inspect narrowly: list paths first, search bounded symbols, read line ranges,
inspect `git diff --stat` / `--name-only` before targeted diffs, and show quiet
test output unless a failure needs expansion. Never paste worker logs or diffs
into the coordinator context.

## Standing decisions

- Branch/worktree/PR policy: {{explicitly authorized policy or unresolved gate}}
- Hard rules: `events` append-only; migrations additive-only; no `Math.random()`. A slice that seems to need a migration stops and re-plans.
- Unverifiable steps: record a gap; never claim a pass.
- Cross-slice integration owner: {{inline task}}

## Queue fit

<!-- C3-C4 only. Delete for C2. -->

Checked {{DATE}} against the Build queue (#84). Recommended position: {{after …, because …}}.

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| {{slug}} | {{shared file, screen, dependency or reuse}} | {{reuse, re-read, order}} |

No overlap: {{the other unshipped plans}}.

## Smart Review

<!-- C4 only: each finding HIGH/MEDIUM/LOW, its evidence, and how the plan resolves it. Delete for C2-C3. -->

## Slices

Run in order. {{S01 → S02 → …}}
<!-- Only if two ready slices share no files: add an "Execution waves" table
(Task | Wave | Depends | Mode | Worker | Usable outcome | Exclusive ownership) and a
Standing decision "Worktrees for parallel waves: approved". See references/complex-plans.md. -->

## S01 — {{owner action and usable result}}

Depends: {{task IDs or none}}. Worker: {{slice-builder | slice-builder-hard | inline}}.
{{🟡 high-effort: why — omit for ordinary slices}}

Outcome: {{what the owner can now do, with supported scope and exclusions}}
Demo: {{trigger → UI/CLI → service → persistence/adapter → visible result}}
Safety/recovery: {{included from this workflow's first usable write; N/A with reason}}

<!-- Keep every applicable layer inside this workflow. Narrow behavior or recipient
count to fit the budget; do not split out schema/adapters/UI as separate slices. -->

### Files

- `{{path}}` — {{NEW|MODIFY|DELETE}} — {{stable symbol and exact change / data flow}}

### Tests

- `{{acceptance test}}` — {{exercise the complete local journey, mocking external adapters only}}
- `{{test file}}` — {{behaviours and closest existing pattern; better-sqlite3 for expo-sqlite and the expo-notifications fake; no component rendering}}

### Stop inspecting when

- Named symbols, callers, and closest tests are found.
- No unexpected caller crosses the ownership boundary.

### Verify

- `npx vitest run test/{{x}}.test.ts`
- `npm test` and `npm run typecheck` (the gate)
- For each screen to check: how to reach it (a fixture or exact steps) and the mockup it must match. Prove the first one can be reached before building past the first slice.

### Done when

- The gate is green and changes stay inside `Owns`.
- Acceptance stories {{#N}} are satisfied.
- The complete demo works; required safety/recovery is included, not deferred.
- Unverifiable behaviour is recorded in `PROGRESS.md`.
- Rollback: {{one sentence}}.

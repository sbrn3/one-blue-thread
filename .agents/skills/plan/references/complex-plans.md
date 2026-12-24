# C3-C4 planning

Read this only after `SKILL.md` assigns C3 or C4. Apply the matching sections,
then return to Phase 9.

## C4 — Smart Review

Before slicing a C4 plan, ask the user to authorize an independent read-only
review agent if delegation is not already authorized. This skill explicitly
authorizes that review delegation. Give the reviewer the approved intent draft
and the minimum repository evidence needed to find gaps, risks, and integration
issues — not the conversation history. Rate each finding HIGH/MEDIUM/LOW and
resolve every HIGH and MEDIUM item before approval. Record the findings and their
resolutions in `exec.md` § Smart Review.

**This is not optional.** If you find yourself tempted to skip it, that's the
sign you should do it.

Give the reviewer the Build queue rows and the plan's § Queue fit, and have it check
that section independently against the queued plans' own `exec.md` or `plan.md` (read
from each row's branch and commit) and the `Now:` branch. A missed overlap, a broken
dependency or a wrong queue position is a finding like any other.

Feed the reviewer the Phase 2 evidence (including Repowise `get_risk` results
if Repowise was available).

## Slices `[C3-C4]`

Cut the Phase 5 recipe into vertical slices: small usable owner workflows through
every applicable layer (UI, service, schema, adapter and acceptance tests),
each demoable on its own and sized for one fresh session. Name the owner outcome
and demo first, then group the consuming file changes under it. Rewrite layer-based
blocks if necessary. A slice must be executable from `AGENTS.md`, `exec.md`'s shared
protocol, its own section, and its named source files; copy a necessary cross-slice
fact into the slice instead of requiring another slice read.

Bring safety, lifecycle guards and interrupted-work recovery with the first
workflow that needs them. A first write may support one recipient and one
operation; it must already fail and recover safely. Later slices expand supported
behavior, recipient count or destinations. When a slice is too large, narrow its
end-to-end behavior rather than create separate schema/adapter/UI/recovery slices.
A final audit/acceptance checkpoint may stand alone; justify any other exception.
Size a slice by work as well as by instruction tokens: it changes at most about 8 files, at most 3 of them shared hotspots (the project's busiest files, named in its adapted `SKILL.md`), and fits one builder's turn cap. When it is bigger, narrow it by behaviour, not by layer. A project plan linter, if it has one, flags slices over these limits.
For backend-only work, the observable CLI/API journey is the vertical slice. For removal work, one retired behaviour end to end (its UI, logic and tests) is the vertical slice.

Each slice records: ID/title, `Depends:`, `Worker:`, usable outcome and demo,
exact file/symbol changes, tests, stop conditions, verification, acceptance-story
IDs (point at Phase 3 numbers), rollback, and unverifiable gaps. Mark a 🟡
high-effort slice with one clause saying why (a protected mechanism, a migration,
auth or security, a tricky algorithm, no existing pattern). No other tier tagging.

Before approval, review each slice: can the owner exercise its complete journey,
and does its acceptance test cross the real local layers? Rename or re-slice steps
such as "add schema," "write adapters" or "wire UI."

## Workers `[C3-C4]`

Slices run in order by default. The coordinator session (strongest model) plans,
hands each slice to a worker, and verifies; it does not build delegated slices.
Each worker is a fresh context per slice: a subagent if the tool has one (Claude Code
subagents, defined in `.claude/agents/`; Codex subagents; Antigravity `invoke_subagent`),
otherwise a new session given only `AGENTS.md`, the exec protocol and the slice. The
`Worker:` names below are roles; in Claude Code they match `.claude/agents/`, which
`/new-project` copies from the kit's `project-template/.claude/agents/`:

| Slice | `Worker:` | Model |
| --- | --- | --- |
| 🟢 follows an existing pattern | `slice-builder` | Sonnet |
| 🟡 high-effort | `slice-builder-hard` | Opus |
| needs the owner, a live check, or the coordinator's context (e.g. final audit) | `inline` | coordinator |

Bounded read-only lookups during planning or review may go to `scout` (Haiku).
Serial delegation needs no worktree: the worker edits the stage branch checkout.
The gain is cost, not speed; do not claim savings without telemetry.

**Per slice, the coordinator:**

1. Spawns the worker with only the slice ID, `exec.md` path and `PROGRESS.md` path.
2. Treats the report as a claim: checks `git diff --name-only` against the slice's
   files and rejects edits outside them.
3. Runs the gate itself (the `AGENTS.md` gate). A slice is `done` only on
   the coordinator's green run.
4. Runs `$code-review` from the slice's starting commit, then updates the
   `plan.html` card.

**Parallel waves are opt-in.** Add an `Execution waves` table only when two ready
slices share no files (check the real files, including shared CSS and the
migration list) and each is big enough to matter. Then: columns Task,
Wave, Depends, Mode, Worker, Usable outcome, Exclusive ownership; each parallel
worker runs in its own worktree (`isolation: "worktree"`); and Phase 9 asks once
whether worktrees are allowed, recorded in `exec.md` § Standing decisions as
"Worktrees for parallel waves: approved". Merge worktree branches in slice order,
then run the gate. Without that recorded yes, run serially.

If the project has a plan linter, run it on `exec.md` before asking for approval;
it must print no problems.

Present the slices, their order and workers (and any waves) as part of approval.
Phase 9's approval covers the slices and their seams; there is no separate
per-slice check later. Detailed recipes stay only in `exec.md`; `plan.html` keeps
the owner's summary, why and decisions. Commits follow `AGENTS.md`.

## Execution contract

For each slice on the frontier (all its blockers `done`), build it with a TDD
red-green loop rather than writing all its code in one pass:

1. Write one failing test at a seam using the shared `$write-tests` skill's
   per-seam mode when available, or its equivalent workflow (mock-pattern lookup
   against the closest existing test file, same review checklist) — never a
   whole-file test written blind after the fact.
2. Write the minimal code to pass it.
3. Repeat per seam until the slice's acceptance-story IDs are all satisfied.
4. Don't refactor mid-loop. Once the slice is green, invoke the shared
   `$code-review` skill when available, or an equivalent fixed-point review from
   the commit at the start of the slice, before marking it `done`. Confirmed
   Standards-axis fixes may be applied; Spec-axis findings return as judgement
   calls.

Use one fresh session (or one delegated worker) per slice. Keep full searches, diffs, and test output in
the worker/slice context. Append one bounded result to `PROGRESS.md`, and in
`plan.html` change only that card's `state` and `NOW`. Mark the slice `done` once its
acceptance-story IDs pass, then move to the next frontier slice.

Run `auto` checks in the gate per slice. The Phase 6 builder checklist is the whole-feature rollup, run once after the slices. Owner-only `you` items live in `checks.json` (shown in the app's owner-check strip if it has one, otherwise in `plan.html` Try it); obtain answers once before merge. Skips and failed answers do not close the work. Cite `in_use` counts with sample sizes and their limits.

After a parallel wave joins, validate ownership, resolve conflicts inline, and
run its integration gate. C4 completion also requires an independent final diff
audit against `plan.html` + `exec.md`; fix HIGH/MEDIUM gaps, then create
`OUTCOME.md` with commits/PRs, verification results, known gaps, and disposition.
Last, redraw the plan's How it works tab from the code as built and mark it Built (SKILL.md Phase 9 step 7).

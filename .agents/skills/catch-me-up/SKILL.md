---
name: catch-me-up
description: Orient a new One Blue Thread session from a deterministic fact sheet (git state across worktrees, open issues/PRs, CI, doc drift, what needs the owner) and hand back a short brief. Read-only by default; `--fix` also repairs stale docs, labels feature-request bugs as ideas, re-triages the ideas, and batches real bugs.
---

# Catch me up

Facts come from a script; this skill only adds judgment. Default mode is
read-only and should finish in well under a minute.

## 1. Facts (one call)

```
node scripts/catch-me-up.mjs
```

Treat its output as true — do not re-run the git or `gh` commands it already
covers, and do not re-read the plans ledger to re-check what its "Doc drift"
section reports. `--no-fetch` skips the network fetch if the user
asks for speed over freshness.

If your tool can list other sessions (Claude Code: `ListAgents`), note other
`thread*` sessions. Do not message them or wait on them; the script's
dirty-worktree flags cover the "forgotten work" risk. Read the queue state from
the script's `## Build queue` section (do not re-run `gh issue view` unless you
need comments).

Read further only when the brief needs it: GitHub releases (`gh release list --limit 3`)
if the fact sheet leaves "what shipped last" unclear, the newest `JOURNAL.md`
entry if the last session's context matters. Your tool has already loaded
`AGENTS.md` (if it didn't, read `git show origin/main:AGENTS.md`).

## 2. Brief (hard cap ~180 words)

Only these sections. No preamble. One clause per bullet. Empty section → "none".

- **State** — up to 3 bullets: branch, what shipped last, anything dirty,
  divergent, or failing in CI (from the script's Flags / CI).
- **Orchestration** — the queue's `Orchestrator:`/`Now:` lines and next plan,
  plus other sessions if your tool lists them.
- **Doc drift** — count plus the one or two that matter; mention `--fix`.
- **Bugs** — one line per open issue: `#n title — <=10-word read`, marking any
  that look like feature requests; skip the `orchestration`-labelled issue.
- **Needs the owner** — how many items the script lists, and the one that matters most.
- **Next** — one recommended action. At most one alternative.

Stop here unless the user ran `/catch-me-up --fix` or asks for the triage.

## 3. `--fix` — repair and triage (writes allowed)

Only on a branch that starts at current `origin/main` (a fresh `docs/…` or
`chore/…` branch in its own worktree, or the checkout that holds an up-to-date
`main`). Never write these docs on an unrelated feature branch — each worktree
would drift its own copy. If no suitable checkout exists, say so and stop.

1. **Doc drift.** Fix each item the script reported: flip landed 🔨/📋 items to
   ✅ with the evidence inline, add a plan folder's missing row to
   `docs/plans/README.md` or remove its duplicate row, and drop a `STATUS.md`
   "Needs the owner" line that is done.
   Re-word surrounding prose that the flip makes false (e.g. "PR open"). Flag,
   don't guess, anything ambiguous — e.g. a plan folder intentionally left out of
   the ledger. Don't touch code, branches, or the §13.6 invariants.
2. **Feature requests out of the bug list.** For each open issue whose body
   describes a new capability or enhancement with no broken behaviour behind it:
   keep it open as an idea: `gh issue edit <n> --remove-label bug --add-label enhancement`.
   Ideas live in GitHub issues; nothing moves to another file.
   Borderline cases are flagged, not relabelled. **Never** reclassify, comment on,
   or close an `orchestration`-labelled issue.
3. **Re-triage the ideas.** Order the open `enhancement` issues by leverage and
   dependency (unblockers and cheap high-pain wins first) and group related ones
   into batches that could each ship as one plan. Report the order in the brief;
   don't edit the issues or the queue. The owner sets the build order in #84.
4. **Batch the real bugs** into 2–4 groups by shared surface or root cause: issue
   numbers, one-line theme, size (S/M/L), and whether it fits an active plan.

Add to the brief: **Docs fixed** (one line per file), **Reclassified**
(`#n → enhancement`), **Idea order**, **Bug batches**. The cap rises to ~250 words.

Never expose the user's real reading data in the brief or in any command.

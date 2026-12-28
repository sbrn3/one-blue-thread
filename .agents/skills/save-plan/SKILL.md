---
name: save-plan
description: Reconcile a completed One Blue Thread plan with the plan ledger and project status so it stays findable, correctly ordered, and clearly unimplemented.
---

# Save plan

For a plan the owner explicitly parks or defers. An approved plan normally goes
straight to the build queue instead: it hands off with a `Handoff:` comment on the
Build queue issue (`AGENTS.md` → Orchestration), and approved means queued. Updates
planning documentation only — no implementing, committing, pushing, or deploying.

1. Identify the plan folder. For graded plans, confirm approval intent/scope in
   `plan.html`, the executable graph and gates in `exec.md`, and live status in
   `PROGRESS.md`. Do not copy content between them. Legacy plans may have only
   `plan.html`; do not retrofit them unless requested.
2. Read `STATUS.md`, the plan's GitHub issues, and `docs/plans/README.md` (create the last
   one if this is the first saved plan — a short table: slug, one-line intent,
   status, next action). Determine ordering from dependencies, overlapping
   files, risk against the §13.6 hard rules, and current priorities. Do this
   analysis locally unless the user asks for delegation.
3. Update the plan's row in `docs/plans/README.md`, or add one. Keep it
   authoritative and concise.
4. Plan status lives only in `docs/plans/README.md`; don't copy it into
   `STATUS.md`. Add a `STATUS.md` "Needs the owner" line only for something
   the owner must do.
5. If the plan has a GitHub issue, link the plan from it. Build order belongs
   to the queue, issue #84, which only the orchestrator edits.
6. Inspect the diff for duplicate plans, stale status, or stray generated
   artifacts. Report the saved path, status, ordering rationale, and the exact
   next invocation.

Never create a separate memory file or a parallel planning location. The
grade-appropriate repository artifacts are the shared source of truth.

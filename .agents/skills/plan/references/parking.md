# Parking a plan

Only for a plan the owner explicitly parks. An approved plan normally goes straight to the
build queue (`docs/agents/orchestrator.md` → Handing a plan over). This changes planning
documents only.

1. Check the plan folder is complete: intent and scope in the plan page, recipe and gates in
   `exec.md`, status in `PROGRESS.md`. Don't copy text between them.
2. Update the plan's one row in `docs/plans/README.md`: slug, one-line intent, status
   `parked`, and what would bring it back. Never add a second row.
3. If bringing it back needs a decision from the owner, add that to `STATUS.md` → Needs the
   owner. Plan status itself lives only in `docs/plans/README.md`.
4. If the plan has a GitHub issue, link the plan from it. Build order belongs to the queue,
   issue #84, which only the orchestrator edits.
5. Report the path, the reason it is parked, and what would restart it.

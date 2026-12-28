---
name: wrap-up
description: Close a One Blue Thread session or one focused side task by checking the work, updating only the documents it changed, and handing off what is left, without assuming commit or push permission.
---

# Wrap up

This does not authorize committing, pushing, merging, stopping processes or discarding
work. For a queued plan, the orchestrator and the `librarian` do this job instead
(`docs/agents/orchestrator.md`).

## Every time

1. `git fetch origin`, then `git status --short` and `git log --oneline origin/main..HEAD`.
   The session's range starts at `git merge-base HEAD origin/main` unless the user names a
   base. Never compare with local `main`; it can be weeks old.
2. Review that range. Preserve changes this session didn't make, and name them.
3. If code changed since the last green run, run the gate: `npm test` and
   `npm run typecheck`. Report failures and skipped checks.
4. If the user asked to commit, follow the commit rules in `AGENTS.md`. Otherwise leave the
   work uncommitted and say so.
5. Report the outcome, checks run, branch and worktree, what is left, and the next action.

**One focused task:** stop here. Add a `JOURNAL.md` entry only for a lasting decision that
isn't already recorded.

## Whole session

6. Run `git worktree list`, then `git -C <path> status --short` for each. Warn about
   unsaved work. Never remove a worktree.
7. Update only the homes that changed (`AGENTS.md` → Project documents); link to a fact's
   home, don't copy it. A lasting decision goes in `JOURNAL.md`. Something that needs the
   owner goes in `STATUS.md` → Needs the owner; drop the lines that are done. An idea or bug
   goes in a GitHub issue if the user agrees; close the issues this work finished.
8. If what a reader sees or does changed, make the smallest matching correction to
   `README.md` and `docs/index.html`. `docs/index.html` goes live when it reaches `main`.

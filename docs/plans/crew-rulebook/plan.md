# Crew rulebook: read less, and one home for each fact

C2. Three slices, documents plus one script and its test. No app code, no release, no What's new entry.
Approved by the owner 2026-12-28, S03 included. Open decisions: none.

## Why

- Every worker is given the whole of `AGENTS.md`, about 3,150 words. Nearly half is for the orchestrator only and a quarter is about devices.
- The same facts live in several files and drift apart. `STATUS.md` still says v0.12.0 is the latest release, and the plans index lists three plans twice.
- In one tapestry-art audit, 41 of 56 plates were CANNOT-REPRODUCE.

## What changes

1. **S01, the rulebook.** `AGENTS.md` keeps what everyone needs. Orchestrator rules move to `docs/agents/orchestrator.md` and device rules to `docs/agents/device.md`, word for word except for pointers. Builder and checker reports answer set questions. Two specialists are added: a read-only `proofreader` for risky slices, and a `librarian` after a plan ships. Every plan with screens says how to reach each one.
2. **S02, one home for each fact.** `ROADMAP.md` goes, `STATUS.md` holds only what needs the owner, and the plans index is corrected.
3. **S03, fewer skills.** Sixteen workflow skills become nine, and the ones left stop contradicting the rules. Details below.

| Role | Words read now | After S01 |
|---|---|---|
| Builder | 3,150 | 1,250 |
| Checker | 3,150 | 2,000 |
| Orchestrator | 3,150 | 2,800 |

## S03 in detail

**Why.** Some skills have fallen behind how you work now:
- Reviews compare against the local copy of `main`, which is still at v0.13.0, so they can cover weeks of work that has already shipped.
- `dev` says to reuse a running Metro. The rules say to start your own.
- `wrap-up` says never to update a plan's page during a build. `plan` says to.

| You type | What happens after S03 |
|---|---|
| `/plan`, `/grill`, `/catch-me-up`, `/code-review`, `/level-up-ui`, `/improve-codebase-architecture` | Same job as now |
| `/wrap-up` | Shorter; also closes a single task |
| `/dev` | Runs the app by the device rules; also stops processes, only when you ask |
| `/visual-surgery` | Restyles a screen; can also just audit for design drift |
| `/close-tab`, `/save-plan`, `/kill-node`, `/design-audit` | Still work, and use the skill they merged into |
| `/user-test`, `/write-tests`, `/update-wiki` | Say they're retired and what does the job now |

**What you lose.** `/user-test`'s clickable pass/fail page and its history between rounds. The emulator checker replaces it. No saved test batches exist in the repository.

**Later.** Project-kit and `/new-project` get the improved versions after study-notes ships, as separate work.

## Not in scope

- A runner, scheduler or script that starts agents. The owner ruled this out.
- Lessons lists, scorecards, extra forms and a separate detective or triage role. Considered and cut.
- The July product spec (`../thread-plan_3.html`) and other old documents. The librarian lists them at the first big tidy, for the owner to decide.

## Queue fit

Runs after small-bugs and before study-notes, at the owner's request, so the rules don't change partway through a build. It shares no app files with either. The study-notes recipe still works: its workers read `AGENTS.md` and return at most 150 tokens, as before.

## Going back

Each slice is one commit. Reverting it restores the old files.

## From here

Add a rule or a role only after the same problem has happened twice.

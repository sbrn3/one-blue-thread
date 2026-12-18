# Illustrated edition: outcome

_Written 2026-12-18, after the final audit. Branch `feat/illustrated-edition`, cut from `main` at `5a9b199`._

## What landed

All 17 sessions in `exec.md`, plus two follow-ups (S05b, S11b). The orchestrator committed each one after rerunning its gates. Commits, oldest first:

| Session | Commit | What it did |
|---|---|---|
| S01 | `572141a` | FSRS adapter (ts-fsrs 6.0.1, srs-kit 1.0.1) isolated in `src/memory/scheduler.ts`; CI on Node 24 |
| S02 | `21d151a` | Edition tokens, Page, Sheet, controls, motion preference |
| S03 | `1fefbcc` | Engravings and bindings ported as seeded SVG |
| S04 | `b235ccb` | Three real screens behind a dev-only proof switch (removed in S17) |
| S05 / S05b | `cb1b9ab`, `b009b14` | Chapter and range results carry their own source and attribution |
| S06 | `32714ae` | V15 additive schema, legacy import, backup format 2 (reads 1), write-once pre-edition slot |
| S07 | `b8f2f9a` | Review queue order, time rules, pause, bury and rating rules |
| S08 | `41b3b8e` | ReviewStore: atomic rate and undo; Leitner grader retired after activation |
| S09 | `3d3d78e` | Memory home, browse, later, early review; activation behind the pre-edition snapshot |
| S10 | `0f4bb96` | Read, Memory and Library tabs; Back; day-change watch |
| S11 / S11b | `80dc939`, `c9e84bd` | Reading place, Aa and Auto/Dawn/Day/Dusk/Night, chapter opening, launch; Night readable across the reader |
| S12 | `5f01bae` | Bookmarks, verse notes, Add to Memory and Later; unsaved-draft confirmation |
| S13 | `1078cdb` | Illustrated Library, reference search, one page stack |
| S14 | `4e5578c` | Seal in one transaction, validated "Make this my reading", hold-to-seal |
| S15 | `380338d` | Settings as an index of pages; pre-edition recovery listed; restore lock |
| S16 | `e567e36` | First run: title, book, chapter, read; `initialiseReading` |
| S17 | `dc95036` | Proof harness and 11 retired modules removed; edition journey test; docs |

The per-session ledger, with counts and gaps, is in `PROGRESS.md`.

## Verification

- **Tests:** 1,280 passed and 1 todo, up from 662 on the base. The typecheck is clean. The Vitest suite is logic-only.
- **Android export:** passed at every checkpoint (S04, S08, S10, S14, S17), producing a 21 MB Hermes bundle with no harness strings.
- **Scheduler on Hermes:** a Metro-built bundle of the FSRS adapter ran on the Windows Hermes runtime and matched Node exactly: same states and due dates, no random calls (S04).
- **Code reviews:** a medium-effort review for S01, S05, S06, S08, S09, S14 and S16. All important findings were fixed before each commit.
- **Final audit:** an independent read-only audit of `5a9b199..HEAD` found no HIGH and no MEDIUM findings. Verdict: ship.

## Not verified (dropped by owner decision)

The owner dropped all device and visual checks for this work, so none of these were run:

- comparisons against the mockup on a dev build;
- TalkBack order;
- 200% text, and the 320 pt and tablet layouts;
- native gestures, holds and haptics;
- real launch timing;
- the rollback rehearsal;
- notification delivery;
- live NIV/ESV keys;
- the on-device recovery snapshot and restore.

**Not cleared: the blank white screen.** STATUS recorded it on `main` at `743eab4`, a commit included in this branch's base. S11 rewrote the launch path, but nothing has checked it on a device.

## Low findings, accepted

- **The Year Review label changed in `src/lab/analysis/yearReview.ts`.** This is a sanctioned S08 change: it labels the metric legacy, mixed or FSRS. It touches no assignments, seeds or probe.
- **A fallback book can be re-queued.** If a seal finishes a book with an empty queue, the canon fallback book can be put back in the queue as if you had queued it. The preview says so, and nothing is lost.
- **"What's new" now appears only in Settings.** Readers see it under Settings → Updates ("N new"), because the in-flow card was retired by plan. The gear's dot stays reserved for Support problems, by S15's design. The owner may want the gear to signal new releases too.
- **A full reset deletes the pre-edition copy.** The next activation then saves the post-reset data under the "Before the illustrated edition" label.
- **Some modules are unreachable but kept:** `src/flow/index.ts`, `src/knot/markGroups.ts`, `src/startup/begin.ts` and `src/lab/analysis/dose.ts`.

## Known gaps

- **Reminder changes don't cancel nudges already planned.** This was already true before the edition. Turning the reminder off, or changing its hour, leaves planned nudges in place. Fixing it would void bandit `nudge_hour` decision rows, which counts as an experiment change, so it waits for the owner. The edition doesn't make it worse: turning a reminder on plans nothing until the next day-open.
- **Night isn't applied everywhere.** Settings, the Library, first run, the headnote and translation sheets and the report prompt stay on the day palette. Memory and review keep their own ink.
- **Library rows can't edit or remove entries yet.** They open the passage, and you edit or remove from the verse.
- **A staged reading can be replaced but not cancelled.**
- **Some areas are tested by source contracts only.** There's no component renderer, so no render tests.

## Disposition

- Merged to `main` through a single PR.
- Commit footers are mixed:
  - S01 to S07 carry Claude Code's default footer;
  - later commits follow the AGENTS.md footer;
  - history was not rewritten.
- **Tagged `v0.13.0` without a device check.** The owner chose this on 2026-12-18: they can't connect the phone and don't mind resetting the app's data. If launch is blank, the fix goes forward as a new version installed over it.

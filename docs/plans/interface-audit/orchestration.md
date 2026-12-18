# Orchestrating the illustrated edition

How exec.md gets executed with one orchestrator and one fresh worker per session, and as few owner touchpoints as possible. Where this file conflicts with exec.md's Protocol or Standing decisions, this file wins. The owner asked for orchestration on 2026-12-17, which replaces "one inline owner, no delegates".

## Owner touchpoints

1. **Before S00:** one grant of authority (below).
2. **After release:** sideload the tagged APK, as for any update.

Nothing in between, unless a halt needs a product or data decision that only the owner can make (see Escalation). The owner chose not to have a merge approval step, because they would approve it without anything to check. The protection sits in the build instead (see Release safety).

### Authority requested up front

- Create the sibling worktree `thread-edition` on `feat/illustrated-edition` from current `main`.
- Make one commit per session on that branch, and push the branch to origin as a backup.
- Change the dependency (ts-fsrs 6.0.1) and move both Android workflows to Node 24.
- Open one PR to `main` after S17, merge it once CI is green and the final audit has no HIGH or MEDIUM findings, then tag the next version so `android-apk.yml` publishes the APK. Draft the release's "What's new" entry.

## After merge and tag

**Confirmed by the owner 2026-12-17:** bring `docs/prayer-list-grill` up to date. It is one docs-only commit, e75cf3c, cut from 5a9b199, which the "Prayer tracking feature design" session asked for on the owner's behalf.
1. Rebase it onto the new main. Conflicts in JOURNAL.md and docs/CONTEXT.md are additive, so keep both sides, newest first by date.
2. Push with `--force-with-lease`. Open no PR and make no other changes.
3. **Confirmed by the owner 2026-12-18:** don't stop at "ready for /plan". Go straight on to the plan:
   - Create a sibling worktree, `thread-prayer-plan`, on `docs/prayer-list-grill`.
   - One fresh worker runs `.agents/skills/plan/SKILL.md` for slug `prayer-list`. Its inputs are `docs/plans/prayer-list/grill-summary.md` (confirmed decisions, so don't re-ask them), the JOURNAL decision entry and the CONTEXT "Prayer" terms. It plans against the merged main code, not the edition plan docs.
   - Phase 4: Pray reuses the edition direction, so there's no new direction round. Escalate only a genuine open product choice.
   - Commit and push only `docs/plans/prayer-list/` to that branch. No PR, no product code.
   - Stop at the plan skill's Phase 9 and tell the owner the plan is ready for review. Approval and implementation stay with the owner.

## Release safety (replaces the owner's merge approval)

- **There is a pre-activation snapshot.** V15 is purely additive. The point of no return is S09's `activateReviews`, which runs before the first FSRS write. So that's where the safety net goes, not inside the synchronous `openDb()` migration.
  - S06 adds a format-1 dump option, restorable by the current release as well, and a third recovery slot, `pre-edition`, that rotation never touches.
  - S09 writes that snapshot immediately before activation, honouring the existing encryption setting, and doesn't activate if the write fails. Memory then shows its scoped retry, and Read keeps working.
  - S15 lists the `pre-edition` slot in recovery.
  - The snapshot is tested in `test/backup.test.ts` and `test/reviewStore.test.ts`. A bad release is then recoverable from the phone itself.
- **No partial cutover reaches `main`.** The single PR merges only after S17's full gates and the final audit pass.
- **Merge is blocked on red.** Any failing Android CI, the export smoke test or the Hermes smoke test blocks the merge. A blocked merge is reported to the owner rather than worked around.

## Roles

**Orchestrator (main session).** Owns the branch, PROGRESS.md, every commit and every gate. It never edits product source itself, apart from conflict fixes. For each session it:

1. Writes the brief (template below) and starts one worker with `subagent_type: general-purpose` in the background. Workers run strictly in sequence, because the slices share files.
2. When the worker reports back, it checks the diff against the session's Files list (`git diff --stat`, then `git status --short`). Any path outside the list goes back to the worker or gets reverted.
3. Runs the gates itself and does not trust the worker's claim: the focused suites, `npm.cmd test -- --reporter=dot` and `npm.cmd run typecheck`.
4. Reviews: a `/code-review medium` pass for high-effort sessions (S01, S06, S08, S09, S14, S16) and a read of the diff for the others. Real findings go back to the same worker through SendMessage, at most twice.
5. Commits (`feat(edition): SNN <title>`), appends one PROGRESS.md line and pushes the branch. The footer follows AGENTS.md: `Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>`. The first nine branch commits (1fa38f4..b8f2f9a) used a different footer. Before the PR, the orchestrator rewords only those footers, then pushes the branch with `--force-with-lease`.

**Worker (one per session, fresh context).** Implements exactly one exec.md section, test first. It doesn't commit, push or touch files outside its list, and it returns a handoff of 150 tokens or less.

## Worker brief template

```
You are implementing session SNN of docs/plans/interface-audit/exec.md in the worktree
<abs path>/thread-edition on feat/illustrated-edition. Read AGENTS.md, the Protocol and
Standing decisions of exec.md, and section "SNN" only. Do not read plan.html or
edition/mockup.html whole.
Visual reference: read only these index entries: <list from edition/index/manifest.json>.
Previous handoff: <≤150 tokens from SNN-1>.
Own only the Files list of SNN. Failing test first, smallest green change, then refactor.
Run the focused suites listed in SNN, then npm.cmd test -- --reporter=dot and
npm.cmd run typecheck. Do not commit, push, install packages (except S01) or touch a device.
If a Stop condition triggers, stop and report it: don't work around it.
Reply with: status (done|blocked), files touched, gate results, deviations from the
section, gaps, and a ≤150-token handoff for the next session.
```

## Reinterpreted rules

- **Budgets.** The 1,200/2,000-token figures cap the worker's report and handoff, not its working context. "Up to 10 turns" is advisory. A session that runs over is split (SNNa/SNNb) by the orchestrator, with the split recorded in PROGRESS.md.
- **Device and visual checks are dropped, by owner decision.** That covers mockup comparisons on a dev build, cold-launch timing, TalkBack, 320/768 pt and 200% text checks, and the rollback rehearsal. Each is recorded once as a gap in OUTCOME.md rather than in every session. The automated tests the sessions name stay in.
- **Native proof is automated instead.** At each checkpoint (S04, S08, S10, S14, S17) the orchestrator runs `npx.cmd expo export --platform android --output-dir .device/edition-export`, then compiles the bundle with the repo's `hermesc` and runs it on the Windows Hermes runtime as a smoke test, alongside the full suite and typecheck.
- **Halts.** A Stop condition in exec.md halts the session. The orchestrator then reverts, re-scopes or re-briefs. Only the cases under Escalation reach the owner.

## Escalation (the only mid-run owner contact)

- Possible loss or rewriting of existing user data, or a migration that can't stay additive.
- Any change to lab assignments, seeds, the probe or the experiment policy.
- A Hermes or Metro incompatibility in the scheduler with no in-plan fix, which would mean dropping or replacing FSRS.
- A product choice the plan genuinely leaves open.

Anything else is decided, logged in PROGRESS.md as a gap and carried forward.

## S00: setup (orchestrator, before S01)

1. `git fetch`, confirm `main` is level with origin, and create the worktree and branch.
2. Copy the untracked `docs/plans/interface-audit/` into the new worktree, leaving the original untouched. Run `npm ci`.
3. **Build the visual index** with `node docs/plans/interface-audit/edition/index.cjs [--screens]`, which writes `edition/index/`. Done 2026-12-17.
   - `styles.css` (52 KB): both style blocks, with the embedded fonts replaced by a marker.
   - `js/<name>.js`: 173 entries, one per top-level declaration of the main script (91 KB in total), plus `_prelude.js` for the shared helpers. Nested helpers such as `ridge` and `tree` are part of their parent (`landscape`).
   - `manifest.json`: for each entry, its line range, size, calls, callers and sessions, plus `sessions.SNN` as a ready-made reading list.
   - `screens/scene<n>-<slug>.png`: the six preview scenes at 1440×1000, three phones each, from headless Edge. They are gitignored at about 7 MB; `--screens` regenerates them.
   - The packed payload (the Bible text and study data, 28 MB unpacked) is deliberately excluded. Workers use the repo's bundled text.
   - **Brief rule:** a worker gets `manifest.sessions.SNN` and the screens listed for SNN. It may follow `calls` one level deep, but never opens mockup.html.
4. Baseline, done: 71 files and 662 tests pass (1 todo), and the typecheck is clean, at 5a9b199.

### Index → session map (the authoritative copy is SESSIONS in index.cjs)

| Sessions | Mockup functions |
|---|---|
| S02 | styles.css custom properties, `lightingOptions`, `lightButtons` |
| S03 | `starfield sky oilLamp palm wheat olive sail landscape mount ridge range town tree bank plate emblemFor jacket braid textile fringe bookSeal wovenMark ornament` |
| S04 | `changeTab nav coverScreen library opening review rate` |
| S07–S09 | `review rate counts holesFor masked pending memory cards createCard pauseCard stateText` |
| S10 | `nav changeTab push back home sheet` |
| S11 | `opening launch rail setRail lightButtons lightingOptions verses reading range` |
| S12 | `study notePage studyControls sheet sheetContent save dismiss` |
| S13 | `library book findResults searchPage articleText coverScreen` |
| S14 | `finish bookCloth textileEnd textile fringe bookSeal` |
| S15 | `preferences sheetContent` and `../mockup.html` supporting states |
| S16 | `../mockup.html` supporting states only |

## Scheduler pre-check (done 2026-12-17)

ts-fsrs 6.0.1 with srs-kit 1.0.1 ran under Hermes 1.0.0 (Microsoft's Windows build) with exec.md's S01 config: FSRS-7, retention 0.90, steps 1m/10m, relearning 10m, no model override, no fuzz. The output was byte-identical to Node 24, both as an esnext bundle and down-levelled to es2019. Preview matched review for all four ratings, a lapse after graduation moved to Relearning with a 10-minute step, results repeated across instances, and `Math.random` was never called. The repo's own `hermesc` (RN 0.86) compiled the bundle. Neither package ships WebAssembly. `Temporal` sits behind an optional adapter that isn't used here. `crypto` is used only to generate a `cardId`.

Notes for S01:
- The card field is `dueAt`, not `due`.
- Always pass `cardId` to `newCard`, otherwise it mints a UUID, and Hermes has no `crypto`, so that falls back to `Math.random`.
- The factory is async because it lazy-loads the model module.

Not yet proven: Metro's resolution of the package `exports` map, and the real engine on the phone. The S04 checkpoint export covers the first.

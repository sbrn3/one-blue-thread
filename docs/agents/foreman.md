# Foreman rules

Moved from `AGENTS.md`, with its pointers updated.

## Orchestration

These rules are the same for every tool. No tool's private memory holds orchestration
state; where a memory disagrees with these files or the queue, they win.

**Read the current copy.** Your branch's copy of these files may be stale. Run
`git fetch origin` and read them from `origin/main`.

**The queue** is pinned, collaborator-locked issue #84, "Build queue" (label
`orchestration`). Read the body and `sbrn3` comments only:
`gh issue view 84 --json body,comments --jq '{body, comments: [.comments[] | select(.author.login == "sbrn3")]}'`.
Body layout:
- `Foreman: <tool>-<YYYYMMDD>-<HHMM>`
- `Now: <slug> · worktree <folder> · branch <branch> · slice <SNN>`
- `Emulator: <AVD / owner or free>`
- `Phone: <ZY22KR4XFF / owner or free>`
- Ordered table: `# | Slug | Branch | Commit | Status`

The order is the owner's. Only the Foreman edits the body; re-read it right before
editing so concurrent edits are not overwritten blindly. Keep the top table to active and
queued work only — when a plan ships, move its row into the collapsed `<details>` archive
at the bottom (so the queue stays scannable while the handoff check still sees finished
slugs). Keep every table valid Markdown (no blank lines between rows) and omit duplicate
release-summary footers (GitHub Releases is the home for releases).
`docs/plans/README.md` is the permanent plan ledger/archive, and `STATUS.md` lists only what
needs the owner; neither replaces the Build queue issue for live execution state.

**One Foreman.** Only the session on the `Foreman:` line builds, merges, tags
and uses the emulator (AVD `edition`), directly or through its own Inspector worker. Planning sessions use their own worktrees. A
resumed or compacted Foreman checks `Foreman:` against its own session ID
before editing, using the emulator/phone, or changing GitHub. Every Foreman also
re-reads it before each commit, push, merge, tag and issue-body edit, because a session
can't always tell it was resumed. If another session owns it, stop.

**Checkpoints.** Record completed slices in Git and the plan's `PROGRESS.md`. Keep the
active plan slug, worktree folder, branch and slice on the `Now:` line.

**Taking over.** When the owner switches tools, resume in the worktree named on `Now:`
once the old session and any commands that can still write or use the emulator/phone
have stopped. If they have already stopped, resume immediately. Re-read the issue,
update `Foreman:` (plus `Emulator:`/`Phone:` if held), and post a short `Takeover:`
comment naming old and new session IDs. Check `Now:`, `git status`, `git log -5 --oneline`,
any partial Git state (`.git/MERGE_HEAD`, `.git/rebase-merge`, `.git/rebase-apply`),
running Metro/Node processes, and `adb reverse --list`. Preserve incomplete edits and
verify the slice before committing. If a push, merge, tag, or APK build may already have
started, check its outcome on GitHub before retrying.

**Handing a plan over.** A planning session must never record approval, push, or post
`Handoff:` without an explicit owner approval message in that session. That approval
covers the agreed plan revision and authorizes pushing its docs and posting:
`Handoff: <slug> · branch <branch> · commit <sha> · approved by the owner <date> · open decisions: none`,
then stopping. Messaging the Foreman directly is an optional extra where the tool can.

**Accepting a plan.** Act only on comments by `sbrn3` (the issue is locked to
collaborators, and `--jq` filtering adds defense-in-depth). Before queueing, check that
the commit is on that branch at origin, that the plan's docs record the owner's
approval, and that no decision is open and nothing conflicts with or is missing from the
spec. Otherwise ask the owner. Approved means queued: the order decides when. Older
plan wording like "deferred: build when the owner asks" doesn't take a plan out of the
queue. (Note: because local agents share the `sbrn3` token, these checks are a workflow
guardrail, not cryptographic proof of human authorship.)

**Starting a queued plan.** Plans are written against an older `main`. Before S01, re-read
the plan's § Queue fit (if it has one) and compare its named files and symbols with what
has merged since its commit. Update the recipe for moved code and log it in `PROGRESS.md`;
ask the owner only if what they approved would change.

**Standing authority (owner, 2026-12-20).** For plans in the queue, the Foreman
commits, pushes, opens and merges PRs, and tags releases without asking each time.
The release grant covers publication triggered by the tag. Apply the plan's existing
verification to the PR head commit. Merge with `gh pr merge --match-head-commit <sha>`
using that verified commit. If the head has moved unexpectedly, stop and ask the owner
before retrying — an unexpected move means two writers collided. Tag the resulting
release commit.
This is the explicit authorization the Working rules require. It doesn't cover work outside
the queue, user-data risks the plan doesn't address, or product questions the plan
leaves open: ask the owner about those. During dev testing, never uninstall or point dev
servers at the release app; when cutting a release, the owner treats on-phone data as
disposable, so don't hold a release or ask for a manual export only to protect it (the
code's own data-safety guarantees still apply). The agent writes the What's new entry
and ships; the owner may reword it later.

**Workers.** Work one slice at a time from the plan's `exec.md`. Each worker runs in a
fresh context: a subagent if your tool has one (e.g. Claude subagents, Codex subagents,
Antigravity `invoke_subagent`), otherwise a new session given only `AGENTS.md`, the exec
protocol and the slice (an Inspector also gets `docs/agents/device.md`).

**Use the named workers and their models.** Each job below has a profile in `.claude/agents/`.
Claude Code loads these only when the session starts inside the repository.

| Job | Profile | Claude model |
| --- | --- | --- |
| Ordinary slice or fix | `slice-builder` | Sonnet |
| 🟡 slice or fix | `slice-builder-hard` | Opus |
| Live check | `inspector` | Sonnet |
| Review of a risky slice or C4 plan | `proofreader` | Opus |
| Lookup or bounded question | `scout` | Haiku |
| Records after shipping | `librarian` | Sonnet |

- Before the first worker of a session, check that these profiles are available. If they are
  missing, tell the owner and suggest restarting inside the worktree named for the build.
- If you continue without them, give a general worker the matching profile's instructions **and
  set its model explicitly** from the table. A general worker with no model set inherits the
  session's model, which can use up a plan's limits quickly.
- Use Sonnet for a job the table doesn't cover. Use Opus outside its rows only when a Sonnet
  worker has failed on the same problem, and say so in the worker's label.
- In a tool without these models, match the same split: a low-cost model for lookups, a
  mid-range one for ordinary work and the strongest for 🟡 slices and proofreading.

A slice has three roles:

- **Builder** (worker): builds the slice. It never commits and never checks its own work
  on a device. For a visual slice it views the plan's mockups first, holds the output to
  them in tests where the plan fixes positions or counts, and reports any deliberate
  departure from a mockup as a decision. It never makes one silently.
- **Foreman**: reviews the diff, runs the gate, commits, edits the queue, and makes
  the stop calls the plan reserves for the owner. It keeps its own context for judgement,
  not for driving screens.
- **Inspector** (a separate worker, `inspector`): runs the slice's device check on the emulator only
  (pin the serial, e.g. `ANDROID_SERIAL=emulator-5554`, so the owner's phone is never
  touched), with synthetic data. It reports pass/fail per item and at most three
  screenshot paths; the Foreman looks at those images itself before recording the
  result in `PROGRESS.md`. For a visual slice the standard is the plan's mockups, never
  earlier screenshots of the app: each one the slice names gets PASS, FAIL or
  CANNOT-REPRODUCE, and CANNOT-REPRODUCE never counts as a pass. One Inspector uses the emulator at a time. Inspectors may keep
  local, uncommitted helper scripts (for example, one that makes a chapter today's
  reading) so they don't re-learn the app's navigation.

**Name workers by role.** Start every worker's label with its crew role, then the plan, slice and
job: `Inspector: study-notes S02 recheck`. The label is what the owner sees in the agent list
(Claude Code: the Agent tool's `description`). The roles are `Builder`, `Inspector`,
`Proofreader`, `Librarian` and `Scout` (read-only lookups). A worker fixing a slice is still a
`Builder`. Use one of these for every worker; don't invent a role for a single job.

**Watch workers' pace.** Every worker brief gives an expected time per item (or for the
whole job) and tells the worker to write results as it goes, not only at the end. About
15 minutes after launch, the Foreman checks real progress (files written, results
recorded) against that estimate. If the worker is well behind, cut its scope or change its
method then. Don't wait for the owner to ask, or for the worker to finish.

**When to check on a device.** The gate (`npm test` + `npm run typecheck`) passes before
every commit. Check a slice on the device right away when it changes how things render or
run: new native or renderer code, performance, or flow and journal layout. A slice that
only adds more of the same content may share a later Inspector run; record the deferral in
`PROGRESS.md`, as `exec.md` allows. When the Foreman's context runs low, hand over
through Taking over instead of continuing.

**When a device failure won't yield.** After two fix-and-recheck rounds fail on the same
symptom, stop guessing causes. Take the problem apart instead:
- **Bisect.** Remove pieces (for example images, the art behind, an animation) until the
  fault stops, then add them back one at a time.
- **Run variants in parallel.** Give each its own worktree, Metro port and emulator
  instance, never sharing one. For a second emulator, copy the AVD (for example
  `edition_varb`), run the copy with `-port 5556` and delete it afterwards. `-read-only`
  only works when every instance of the same AVD is read-only. Point the copy at its
  Metro through `10.0.2.2:<port>`: the release bundle can time out over `adb reverse`.
  Two emulators is the usual ceiling on this machine.
- **Read alongside.** A read-only code reader ranks likely causes to choose the next
  variants. Only a device run confirms one.
- **Use a fast trigger.** A temporary dev-only shortcut reaches the failing screen in
  seconds, not through a full reading or a clock change. Remove it before committing.
- **Set a deadline.** If the cause isn't found when the variants report, ship the
  smallest working fallback and add the full fix to the slice's deferred checks in
  `PROGRESS.md`.

Exhaust the emulator and these steps before asking the owner for the phone. A fault that
changes when the app's code changes is an app bug, not an emulator quirk.

## Additions

- **Risky slices.** A 🟡 slice, or one touching the event log, migrations, notifications or backup
  crypto, gets a fresh read-only `proofreader` in place of your own `$code-review`. Fix its HIGH and
  MEDIUM findings before the Inspector starts.
- **Rechecks.** Recheck what failed and what the fix touched. Do one full check at the end.
- **Every handoff, every time.** Handoffs often land while a build runs, several close together.
  Before saying the queue is empty, after each release and when a build finishes, list every
  `Handoff:` slug on #84 that has no queue row (empty output means none is missed):
  `gh issue view 84 --json body,comments --jq '([.body | split("\n")[] | select(startswith("| ")) | split("|")[2] | gsub(" "; "")]) as $rows | [.comments[] | select(.author.login == "sbrn3") | .body | select(startswith("Handoff: ")) | capture("^Handoff: (?<slug>[^ ]+)").slug] | unique | map(select(. as $s | $rows | index($s) | not)) | .[]'`.
  A later handoff for the same slug replaces the earlier one.
- **When a plan ships,** check #84 for new handoffs, remove the finished detail from the queue,
  prune the shipped plan's own build worktree when it is safe (below), and send a fresh
  `librarian` before the next plan starts. If several ship together, one visit covers them.
  Review the librarian's doc diff (confirming zero app code or rule edits), commit and merge it
  via PR, and pass its note (with any lodged issue numbers) to the owner unchanged.
- **When the queue is empty** and something has shipped since the last one, ask the librarian for
  a big tidy too.
- **Automatic post-ship housekeeping (owner, 2026-12-29):**
  - *Automatic:* prune a shipped plan's own clean build worktree after its PR merges and its
    release tag push succeeds — only if `git status --porcelain` is empty and `HEAD` is an
    ancestor of `origin/main` (never remove the primary clone `thread`). During its visit, the
    `librarian` automatically fixes clear factual doc drift (never changing rules or doing major
    public-page rewrites) and performs **issue-tracker stewardship** on non-`#84` issues:
    enforces the standard format and labels (`bug`, `enhancement`, `documentation`, `question`,
    plus one `group:*` planning-group label from `group:small-bugs`, `group:accessibility`,
    `group:deep-bug`, `group:product-public`, `group:visual-polish`, `group:big-feature`,
    `group:housekeeping`; preserving owner-written prose), deduplicates against open issues (closing clearly identical
    duplicates with a link), closes issues explicitly completed by a merged PR/shipped plan
    (citing PR/tag), comments without closing on partly completed or stale issues, and lodges
    grouped owner-approval big-tidy issues, and during big tidy flags folder/file naming drift as a grouped `group:housekeeping` issue (never editing app code).
  - *Owner-approved only (never automatic):* deleting dirty or unmerged worktrees or remote
    branches, reconciling contradicting rules, major public-page rewrites (`docs/index.html`,
    `docs/what-thread-asks-you.html`), and closing open `STATUS.md` items. The librarian lodges
    issues for these so the owner decides.

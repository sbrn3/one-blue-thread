# AGENTS.md — shared contract for Claude Code, Codex and Antigravity

Repository skills under `.agents/skills/` are the canonical workflow instructions.
Host-local skills (Claude Code's `~/.claude/skills/`, Codex wrappers, Antigravity's global skills) may provide
discovery shims and tool-specific syntax, but defer to the matching repository
skill and to this file on any conflict.

## What this is

**One Blue Thread** — a quiet place to read Scripture. Expo / React Native, offline,
no account, nothing leaves the device. The full product spec is
`../thread-plan_3.html` (v3.0), outside this repo. `README.md` covers only how to
run the repo. Work packages W1–W13 from the plan's table are all landed; current
effort is polish, verification, and the items in `ROADMAP.md`.

## Stack

- **Expo ~57**, React Native 0.86, React 19, TypeScript (strict), Zustand,
  Reanimated 4, `react-native-svg`.
- Storage: `expo-sqlite`. Notifications: `expo-notifications` (needs a dev build,
  not Expo Go). Secrets: `expo-secure-store` / SQLite `meta` table.
- Tests: **Vitest**, `node` environment — pure logic and simulation/invariant
  suites only. No component rendering, no network, no Supabase, no Testing
  Library. Test fakes: `better-sqlite3` stands in for `expo-sqlite`.

## Commands

```sh
npm start          # Expo dev server (Metro) — QR / press a for Android
npm run android    # build+run on Android (dev build required for notifications)
npm run ios | web  # other targets
npm test           # vitest run — the invariant/simulation suite (currently ~1099)
npm run typecheck  # tsc --noEmit, strict
```

**The gate is `npm test` && `npm run typecheck`.** There is no lint or `ship`
script. Every push to `main` builds `one-blue-thread.apk` in GitHub Actions; tagging
`vX.Y.Z` publishes it under Releases.

**What's new:** a tag that changes anything a reader can notice also adds a
newest-first entry to `RELEASES` in `src/whatsNew/index.ts`, keyed by that tag:
1–3 plain operational lines, each ≤120 characters. The agent that prepares the
release writes it; the owner may reword it later. Fix-only and internal tags (CI,
docs, refactors) add none. `test/whatsNew.test.ts` guards the format.

## The owner's phone (dev client)

The owner's phone (motorola edge 50 neo, adb serial `ZY22KR4XFF`) has **two
apps side by side**:

- **One Blue Thread** (`com.sngugi.thread`): the release APK from
  `android-apk.yml`. It holds the owner's **real reading data** and works with
  no laptop. Update it only by installing a newer release APK over it
  (`adb install -r`; same package and debug signing key, so data survives).
  Never uninstall it, and never point a dev server at it. (For releases, see
  Standing authority in Orchestration: don't hold a release or ask for a manual
  export only to protect on-phone data.)
- **One Blue Thread (dev)** (`com.sngugi.thread.dev`, hazard-striped DEV icon):
  the dev-client debug build from the `Dev client APK` workflow, built with
  `APP_VARIANT=development` (`app.config.js`). It has its **own separate
  data**. Restore a backup into it to test against real data. **It won't open
  without a Metro server it can reach.** JS-only changes never need a new APK;
  only `app.json`/`app.config.js`, `package.json` or native-config changes do.

**Don't guess. Check the phone.** `adb` is installed via winget, and a shell
started before 2026-10-07 may lack it on PATH. Use the full path:
`%LOCALAPPDATA%\Microsoft\WinGet\Packages\Google.PlatformTools_Microsoft.Winget.Source_8wekyb3d8bbwe\platform-tools\adb.exe`

```sh
adb devices                                        # phone listed? if empty: ask the owner to plug in / accept the prompt
adb shell pm list packages com.sngugi              # expect com.sngugi.thread and com.sngugi.thread.dev
adb shell dumpsys activity activities | grep topResumedActivity   # DevLauncherErrorActivity = the dev app failed to load a bundle
adb exec-out screencap -p > phone.png              # see exactly what the owner sees
```

**Serving the dev app a bundle.** Start your own Metro rather than trusting one
you found running. A long-lived Metro whose terminal has gone can't spawn child
processes: its manifest returns HTTP 500 (`runtimeversion:resolve … exited with
non-zero code: 3221225794`), and the phone shows "There was a problem loading the
project". Before pointing the phone at any server, check that its manifest
returns 200. Start Metro with `APP_VARIANT=development` so the manifest matches
the dev app:

```sh
APP_VARIANT=development npx expo start --dev-client --lan --port <free port>   # --lan listens on IPv4 too
curl -s -o /dev/null -w "%{http_code}" -H "expo-platform: android" http://127.0.0.1:<port>/   # must be 200
adb reverse tcp:<port> tcp:<port>
adb shell am start -a android.intent.action.VIEW -d "exp+thread-dev://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A<port>"
```

Metro serves the working tree it starts in, uncommitted changes included. Start
it from the checkout you mean to test, not from a worktree holding another
session's work. One Metro per session; stop it when you are done.

**Screen reviews.** Use `scripts/device/` to see what the phone shows, including
motion that happens too fast for a single screenshot. The scripts need `adb` and
`ffmpeg` (`winget install Gyan.FFmpeg.Essentials`); they find both on PATH or
under winget. They work on the **dev app only**: any command that names the
release app throws, because each launch of it writes an `app_open` row to the
owner's real log. If the phone is locked they stop and say so; ask the owner to
unlock it.

```sh
node scripts/device/ui.mjs open --port <port>         # adb reverse + open the dev app on your Metro
node scripts/device/ui.mjs find "Hold to seal"        # x y label of on-screen elements, by text or accessibility label
node scripts/device/ui.mjs tap "Open settings"        # tap by label; `hold <label> <ms>` presses and holds
node scripts/device/rec.mjs knot 3 --fps 8 --tap "Open settings"
                                                      # record a tap → .device/knot.png, frames tiled and numbered
node scripts/device/rec.mjs seal 4 --hold "Hold to seal" 1900 --crop 600:110:0:1180
                                                      # record a press-and-hold, zoomed on one row
```

`--crop w:h:x:y` (in 600×1334 recording pixels) zooms in on one area, such as
the seal row. A recording stops early once the screen stops changing. A dev
bundle's cold start includes about 8 s of bundle loading; time release-speed
behaviour with `EXPO_NO_METRO_LAZY=1 APP_VARIANT=development npx expo start --dev-client --no-dev --minify --lan`. Without `EXPO_NO_METRO_LAZY=1` a `--no-dev` bundle splits dynamic imports into chunks it cannot load on native, so Memory grading fails with "That wasn't saved" (ts-fsrs model). Release APKs are not affected.
**One session drives the phone at a time.** Before you relaunch or force-stop
the dev app, run `adb reverse --list`. A tunnel to a port that isn't yours means
another session is mid-test on it: check the `Phone:` line on the Build queue
issue or find out whose it is first: ask the owner, or message the session if your
tool can. `ui.mjs open`
refuses in that case unless you pass `--force`. Output goes to `.device/` (gitignored). Images of the dev app can show the
owner's restored data, so keep them local; commit only synthetic-data images.

## Source layout (README "Repository shape", plan §05)

`/src` — `onboarding` · `flow` (Arrival·Scripture·Seal·Weave·Dismissal) ·
`knot` (the settings sheet) · `reminder` · `notify` · `text` (TextProvider WEB/NIV/ESV) ·
`log` (append-only event log, `reconcile`) · `memory` (FSRS / Leitner import) ·
`backup` (encrypted export/restore) · `support` (local diagnostics) ·
`ui` (`tokens.ts`) · `errors` · `services` · `state` (Zustand stores). Tests in `/test`, one file per area.

## Hard rules (plan §13.6 — enforced by tests, do not break)

- `events` is **append-only**; migrations are **additive-only**.
- The log writer stamps `ts`, `local_date` (4 AM boundary), and `build_sha` —
  callers never do.
- **No `Math.random()` anywhere.**
- Import boundaries: no import of `/src/lab`, `/src/partner` or `/src/cue`;
  `/src/headnote` logs nothing and reaches no notification or network code.
- `test/boundaries.test.ts` enforces the import rules; keep it green.

## Privacy

Personal, offline, single-user. Use **synthetic data only** in mockups,
screenshots, fixtures, and test batches — never the user's real reading history,
verse notes, cue times, prayer/partner contact, or API keys. On-device API keys
live in SQLite `meta`, never in the build or the repo.

## Design

One visual register. App styling is React Native `StyleSheet` reading
`src/ui/tokens.ts` — there is no CSS and no theme switcher. The public demo
landing page `docs/index.html` is the canonical reference for palette and
typography (its `:root` custom properties: `--scripture`, `--display`,
`--thread`, `--ink*`). Vector work uses `react-native-svg`; motion uses
Reanimated and must honour the OS reduce-motion setting.

## Project documents — keep these current

| File | Role |
|---|---|
| `STATUS.md` | Snapshot: current phase, working tree, next actions, Active Plans table. Not a log — replace the "just shipped" line, don't stack. |
| `ROADMAP.md` | Future features / larger changes. `📋 planned · 🔨 in progress · ✅ shipped · ❄️ parked`. New feature ideas land here. |
| `JOURNAL.md` | One short entry per working session, newest first. Durable decisions and completed-work history. |
| `README.md` | Public pitch + how to run the repo + hard rules. |
| `docs/CONTEXT.md` | Glossary of canonical project terms. Created on first use by `/grill`; absent until then. |
| `docs/plans/<slug>/` | One folder per C2-C4 change: `plan.html` owns approved intent/scope; `exec.md` owns recipes; `PROGRESS.md` owns live status; C4 adds `OUTCOME.md` after completion. `grill-summary.md` / `level-up.md` / `mockup.html` remain evidence/scratch. |
| `docs/plans/README.md` | Index / triage ledger of all plans. Created with the first saved plan. |

## Orchestration

This section is the same for every tool. No tool's private memory holds orchestration
state; where a memory disagrees with this section or the queue, they win.

**Read the current copy.** Your branch's copy of this file may be stale. Run
`git fetch origin` and follow this section as it reads in `git show origin/main:AGENTS.md`.

**The queue** is pinned, collaborator-locked issue #84, "Build queue" (label
`orchestration`). Read the body and `sbrn3` comments only:
`gh issue view 84 --json body,comments --jq '{body, comments: [.comments[] | select(.author.login == "sbrn3")]}'`.
Body layout:
- `Orchestrator: <tool>-<YYYYMMDD>-<HHMM>`
- `Now: <slug> · worktree <folder> · branch <branch> · slice <SNN>`
- `Emulator: <AVD / owner or free>`
- `Phone: <ZY22KR4XFF / owner or free>`
- Ordered table: `# | Slug | Branch | Commit | Status`

The order is the owner's. Only the orchestrator edits the body; re-read it right before
editing so concurrent edits are not overwritten blindly.
`docs/plans/README.md` is the permanent plan ledger/archive, and `STATUS.md` is the
short human snapshot; neither replaces the Build queue issue for live execution state.

**One orchestrator.** Only the session on the `Orchestrator:` line builds, merges, tags
and uses the emulator (AVD `edition`), directly or through its own checker worker. Planning sessions use their own worktrees. A
resumed or compacted orchestrator checks `Orchestrator:` against its own session ID
before editing, using the emulator/phone, or changing GitHub. Every orchestrator also
re-reads it before each commit, push, merge, tag and issue-body edit, because a session
can't always tell it was resumed. If another session owns it, stop.

**Checkpoints.** Record completed slices in Git and the plan's `PROGRESS.md`. Keep the
active plan slug, worktree folder, branch and slice on the `Now:` line.

**Taking over.** When the owner switches tools, resume in the worktree named on `Now:`
once the old session and any commands that can still write or use the emulator/phone
have stopped. If they have already stopped, resume immediately. Re-read the issue,
update `Orchestrator:` (plus `Emulator:`/`Phone:` if held), and post a short `Takeover:`
comment naming old and new session IDs. Check `Now:`, `git status`, `git log -5 --oneline`,
any partial Git state (`.git/MERGE_HEAD`, `.git/rebase-merge`, `.git/rebase-apply`),
running Metro/Node processes, and `adb reverse --list`. Preserve incomplete edits and
verify the slice before committing. If a push, merge, tag, or APK build may already have
started, check its outcome on GitHub before retrying.

**Handing a plan over.** A planning session must never record approval, push, or post
`Handoff:` without an explicit owner approval message in that session. That approval
covers the agreed plan revision and authorizes pushing its docs and posting:
`Handoff: <slug> · branch <branch> · commit <sha> · approved by the owner <date> · open decisions: none`,
then stopping. Messaging the orchestrator directly is an optional extra where the tool can.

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

**Standing authority (owner, 2026-12-20).** For plans in the queue, the orchestrator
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
Antigravity `invoke_subagent`), otherwise a new session given only this file, the exec
protocol and the slice. A slice has three roles:

- **Builder** (worker): builds the slice. It never commits and never checks its own work
  on a device. For a visual slice it views the plan's mockups first, holds the output to
  them in tests where the plan fixes positions or counts, and reports any deliberate
  departure from a mockup as a decision. It never makes one silently.
- **Orchestrator**: reviews the diff, runs the gate, commits, edits the queue, and makes
  the stop calls the plan reserves for the owner. It keeps its own context for judgement,
  not for driving screens.
- **Checker** (a separate worker): runs the slice's device check on the emulator only
  (pin the serial, e.g. `ANDROID_SERIAL=emulator-5554`, so the owner's phone is never
  touched), with synthetic data. It reports pass/fail per item and at most three
  screenshot paths; the orchestrator looks at those images itself before recording the
  result in `PROGRESS.md`. For a visual slice the standard is the plan's mockups, never
  earlier screenshots of the app: each one the slice names gets PASS, FAIL or
  CANNOT-REPRODUCE, and CANNOT-REPRODUCE never counts as a pass. One checker uses the emulator at a time. Checkers may keep
  local, uncommitted helper scripts (for example, one that makes a chapter today's
  reading) so they don't re-learn the app's navigation.

**Watch workers' pace.** Every worker brief gives an expected time per item (or for the
whole job) and tells the worker to write results as it goes, not only at the end. About
15 minutes after launch, the orchestrator checks real progress (files written, results
recorded) against that estimate. If the worker is well behind, cut its scope or change its
method then. Don't wait for the owner to ask, or for the worker to finish.

**When to check on a device.** The gate (`npm test` + `npm run typecheck`) passes before
every commit. Check a slice on the device right away when it changes how things render or
run: new native or renderer code, performance, or flow and journal layout. A slice that
only adds more of the same content may share a later checker run; record the deferral in
`PROGRESS.md`, as `exec.md` allows. When the orchestrator's context runs low, hand over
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

## Working rules

- Preserve unrelated pre-existing changes in the working tree.
- Commits: narrow, by concern, agent-neutral message body. End with a `Co-Authored-By:`
  line naming the model that wrote the change, in its tool's own format; PR descriptions
  end with that tool's generation line if it has one. Never name another tool or model.
- Commit/push/merge/deploy each require explicit user authorization — verifying
  and handing off does not.
- Use a sibling **worktree** for broad, risky, multi-session, or 10+ commit work.
  Two or more active worktrees/agents → separate branches, merge via PR in order.
  A small clean single-session change stays on `main` only when explicitly requested
  by the owner outside queued plans; queued plans and releases are orchestrator-only.
- Process termination (`/kill-node`) is destructive — only on explicit request.
- No image library in `package.json`. Raster assets come from screenshotting HTML/SVG
  with the machine's headless Edge/Chrome (copy `scripts/build-icons.mjs`). Never add
  sharp, ImageMagick or similar; install one-off checkers outside the repo.

## Verification policy

Automated (`npm test` + `npm run typecheck`) plus CI is the real ship gate.
Catching the rest in real use on a dev build is the accepted fallback — do not
write itemised manual walkthroughs no one runs. Add a mandatory manual checklist
**only** when a change touches the event-log schema/migrations,
notification scheduling, or the backup crypto — the places
where "find out later" is genuinely unsafe.

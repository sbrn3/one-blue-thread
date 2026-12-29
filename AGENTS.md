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
effort is polish, verification, and the ideas in GitHub issues.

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

## The owner's phone

The phone (adb serial `ZY22KR4XFF`) has two apps. `com.sngugi.thread` is the release app with
the owner's **real data**: never uninstall it, open it, or point a dev server at it.
`com.sngugi.thread.dev` is the dev app, with separate data. Before using the phone, the
emulator or Metro, read `docs/agents/device.md`.

## Source layout (README "Repository shape", plan §05)

`/src` — `onboarding` · `read` (Arrival·Scripture·Seal·Dismissal) ·
`settings` (Settings sheet and local diagnostics) · `library` · `memory` (FSRS / Leitner import) ·
`prayer` · `study` · `tapestry` · `reminder` · `notify` ·
`text` (TextProvider WEB/NIV/ESV) · `headnote` ·
`log` (append-only event log, `reconcile`) · `backup` (encrypted export/restore) ·
`reset` · `brand` · `whatsNew` · `ui` (`tokens.ts`) · `errors` · `services` ·
`startup` · `state` (Zustand stores). Tests in `/test`, one file per area.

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

Every fact has one home, and everywhere else links to it.

| Fact | Home |
|---|---|
| What is released | GitHub releases |
| What is being built, and what's next | Build queue, issue #84 |
| Status of each plan | `docs/plans/README.md` |
| Ideas and bugs | GitHub issues |
| Lasting decisions, and why | `JOURNAL.md`, with details in the plan |
| What needs the owner | `STATUS.md` |

| File | Role |
|---|---|
| `JOURNAL.md` | Lasting decisions and why, newest first. Details stay in the plan. |
| `README.md` | Public pitch + how to run the repo + hard rules. |
| `docs/CONTEXT.md` | Glossary of canonical project terms. Created on first use by `/grill`; absent until then. |
| `docs/plans/<slug>/` | One folder per C2-C4 change: `plan.html` owns approved intent/scope; `exec.md` owns recipes; `PROGRESS.md` owns live status; C4 adds `OUTCOME.md` after completion. `grill-summary.md` / `level-up.md` / `mockup.html` remain evidence/scratch. |
| `docs/plans/README.md` | Index / triage ledger of all plans. Created with the first saved plan. |

## Orchestration

One orchestrator session builds, merges, tags and uses the emulator. The live queue is pinned
issue #84, "Build queue". No tool's private memory holds orchestration state; where a memory
disagrees with these files or the queue, they win.

- **Orchestrating, taking over, or handing a plan over:** read `docs/agents/orchestrator.md`.
- **Checking on a device:** read `docs/agents/device.md`.
- **Building a slice:** read this file, the plan's `exec.md` § Protocol, your slice and the files it names.
- Your branch's copies may be stale: run `git fetch origin` and read them from `origin/main`,
  for example `git show origin/main:docs/agents/orchestrator.md`.

If you are not the session on the queue's `Orchestrator:` line, never merge, tag, edit the
queue or use the emulator, unless the orchestrator gave you that job as its worker. Workers
never commit.

**Worker reports.** Reply in this form, at most 150 tokens, with details in a file. Fill in every
line; write `none` rather than leave one out. A report is a claim: the orchestrator still checks.

Builder:
```
STATUS: done | partly done | blocked
CHANGED: <files>
GATE: tests <passed/failed> · types <clean/errors>
CHOICES I MADE: <anything the plan didn't decide, or any departure from a mockup>
NOT SURE ABOUT: <or unchecked>
DETAILS: <file>
```
Checker:
```
BUILD: <commit actually tested>
RESULT: <n> PASS · <n> FAIL · <n> CANNOT-REPRODUCE
FAILED OR COULDN'T CHECK: <item: what was seen, or why not>
ANYTHING ODD: <problems outside the list>
DETAILS: <results file, up to three screenshots>
```

## Working rules

- Preserve unrelated pre-existing changes in the working tree.
- Commits: narrow, by concern, agent-neutral message body. End with a `Co-Authored-By:`
  line naming the model that wrote the change, in its tool's own format; PR descriptions
  end with that tool's generation line if it has one. Never name another tool or model.
- Commit/push/merge/deploy each require explicit user authorization (for plans in the Build queue, standing authority in `docs/agents/orchestrator.md` provides this authorization) — verifying
  and handing off does not.
- Use a sibling **worktree** for broad, risky, multi-session, or 10+ commit work.
  Two or more active worktrees/agents → separate branches, merge via PR in order.
  A small clean single-session change stays on `main` only when explicitly requested
  by the owner outside queued plans; queued plans and releases are orchestrator-only.
- Process termination (the `dev` skill) is destructive — only on explicit request.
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

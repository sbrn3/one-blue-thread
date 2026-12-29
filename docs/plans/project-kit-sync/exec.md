# Execute Project-Kit Sync (#147 — Foreman/Inspector, Librarian labels & naming check, crew website & GitHub Pages)

Grade: C2 — 3 ordered slices targeting external repo `C:\Users\sngug\Documents\AI projects\project-kit` and its clean public mirror `https://github.com/sbrn3/project-kit`; zero One Blue Thread app code changes, no emulator, no One Blue Thread release tag.

## Background context discovered at planning

- Local `C:\Users\sngug\Documents\AI projects\project-kit` (`main` at `9b74ca8`, 2026-12-29) **already landed** the v3.0.0 migration (split rulebook, 9 active skills, updated `/new-project`, onboarding README, dropped `ROADMAP.md` and job-runner rules from `project-template/`).
- Public `https://github.com/sbrn3/project-kit` **already exists** as a clean single-commit public repo containing ONLY `.gitignore`, `README.md`, `project-template/`, `scripts/`, and `skills/` (deliberately excluding local-only `claude/settings.json` with personal Windows paths/`Surgery Logbook`, `kitjobs/`, `tests/`, and `PROGRESS.md`). GitHub Pages is not enabled yet (404).

## Requirements

1. As the owner starting new projects from `project-kit`, I want `project-template/` and `skills/` to use **Foreman** (`docs/agents/foreman.md`, replacing `Orchestrator` and leftover `coordinator`) and **Inspector** (replacing `Checker`), adopt `Name workers by role.`, drop `turns used` from `slice-builder*.md`, and include the 6 generic starter `group:*` labels + Librarian naming/vocabulary audit, so new projects match One Blue Thread's proven workflow (#147).
2. As the owner sharing `project-kit`, I want `project-template/` to stay lean (no `crew.html` copied into new repos), while `project-kit` itself has a live, generic, agent-neutral interactive crew website at `docs/index.html` (adapted from `docs/plans/project-kit-sync/crew-source.html`) plus a crisp hero banner `docs/banner.png` linked from the top of `README.md`.
3. As the owner publishing `project-kit` publicly, I want ONLY the public-safe subset (`.gitignore`, `README.md`, `docs/`, `project-template/`, `scripts/`, `skills/`) pushed to `https://github.com/sbrn3/project-kit` — strictly excluding `claude/settings.json`, `kitjobs/`, `tests/`, `PROGRESS.md`, and any personal paths (`sngug`, `Surgery`, `Knife`, `hotmail`, `ZY22KR4XFF`).
4. As a visitor clicking the `README.md` banner, I want GitHub Pages enabled on `sbrn3/project-kit` (`main` / `/docs`) so `https://sbrn3.github.io/project-kit/` serves the live interactive crew guide.
5. As the owner tracking progress in One Blue Thread, I want this plan executed via `#84` (after `canonical-names`), logged in `docs/plans/project-kit-sync/PROGRESS.md`, and closing `#147` once published and verified.

Testing decisions: `pytest` in `project-kit`, `python scripts/install.py --check`, strict string/privacy grep checks, visual inspection of `docs/banner.png`, and HTTP 200 verification of `https://sbrn3.github.io/project-kit/`. No One Blue Thread app code or emulator checks needed.

## Protocol

Run in order (`S01 → S02 → S03`). Read only `AGENTS.md`, this protocol, the slice, and the named files. Append one bounded `PROGRESS.md` entry (`SNN status | files N | focused result | suite result | types result | gap …`, ≤80 tokens) after each slice, and stop.

## Standing decisions

- Queue position: **after `canonical-names`** (so One Blue Thread's own Foreman/Inspector and librarian wording is finalized first; zero file overlap with `housekeeping` or `canonical-names` inside One Blue Thread except `docs/plans/README.md`).
- Owner explicitly authorized (2026-12-29): editing `C:\Users\sngug\Documents\AI projects\project-kit`, re-running `python scripts/install.py`, syncing the sanitized public subset to `https://github.com/sbrn3/project-kit`, enabling GitHub Pages (`main` / `/docs`), and closing `#147`.
- **Privacy hard rule:** NEVER copy or push `claude/settings.json`, `kitjobs/`, `PROGRESS.md`, or any file mentioning `sngug`, `Surgery`, `Knife to Screen`, `hotmail`, `ZY22KR4XFF`, or Bible-app-specific paths into `https://github.com/sbrn3/project-kit`. Keep `kitjobs/` and local `claude/settings.json` untouched in the local `project-kit` repo (other projects may still use `kitjobs/`).
- Keep the `## Orchestration` heading in `project-template/AGENTS.md` and the `orchestration` label in `/new-project` for Build queue compatibility.
- No new image-processing dependencies: render `docs/banner.png` from an HTML/SVG template screenshotted with headless Edge/Chrome (same pattern as One Blue Thread's `scripts/build-icons.mjs`).
- Zero One Blue Thread app code changes, no emulator run, no release tag, and no `What's new` entry.

## Slices

Run in order: `S01 → S02 → S03`.

## S01 — Update `project-kit` template, skills, and README to Foreman/Inspector + `group:*` labels + naming check

Depends: none. Worker: `inline` (edits external repo `C:\Users\sngug\Documents\AI projects\project-kit`).

Outcome: `project-kit` uses **Foreman** & **Inspector** everywhere, includes `Name workers by role.`, drops `turns used`, adds the 6 generic starter `group:*` labels + Librarian naming/vocabulary audit, passes `pytest`, and regenerates `~/.claude/skills/` pointers cleanly.
Demo: `pytest` passes in `project-kit`, `python scripts/install.py --check` reports zero drift, and stale-role grep returns nothing.
Safety/recovery: Local git commit in `project-kit`; reverts cleanly.

### Files (in `C:\Users\sngug\Documents\AI projects\project-kit`)

1. `project-template/docs/agents/orchestrator.md` → `project-template/docs/agents/foreman.md` (`git mv`) —
   - Rename `# Orchestrator rules` → `# Foreman rules`; replace `Orchestrator`/`orchestrator` → `Foreman` (`Foreman:` on `#{{QUEUE_ISSUE}}` body layout) and `Checker`/`checker` → `Inspector`. Keep the `orchestration` label reference.
   - Insert `**Name workers by role.**` rule right before `**Watch workers' pace.**` (`Builder`, `Inspector`, `Proofreader`, `Librarian`, `Scout`; generic example `Inspector: auth-flow S02 recheck`).
   - Update `## Additions` → `Automatic post-ship housekeeping` to mention the 6 customizable `group:*` labels and big-tidy naming/vocabulary drift issue lodging (never editing app code).
2. `project-template/AGENTS.md` — Keep `## Orchestration` heading, update `docs/agents/orchestrator.md` → `docs/agents/foreman.md`, replace `orchestrator`/`Orchestrator:` → `Foreman`/`Foreman:`, rename `Checker:` worker report block → `Inspector:`.
3. `project-template/.claude/agents/librarian.md` —
   - Replace `orchestrator` → `Foreman`.
   - Under **After a plan ships** step 2: include keeping `docs/CONTEXT.md` free of retired-feature mentions (factual sync only).
   - Under **Issue-tracker stewardship** item 1: ensure every open non-queue issue carries 1 type label (`bug`, `enhancement`, `documentation`, `question`) and 1 `group:*` label from the project's configured set (starter default of 6: `group:small-bugs`, `group:deep-bug`, `group:ui-polish`, `group:product`, `group:big-feature`, `group:housekeeping`, customizable per project).
   - Under **Big tidy, when asked**: add **Naming & vocabulary consistency** — audit folder/file names against `docs/CONTEXT.md` and project naming conventions (no slice-numbered test filenames like `*SNN*`), lodging a grouped `group:housekeeping` issue for any drift (never editing app code).
4. `project-template/.claude/agents/proofreader.md`, `slice-builder.md`, `slice-builder-hard.md` — Replace `orchestrator`/`coordinator` → `Foreman`; drop `| turns used: N (approx)` / `Add turns used: N (approx).` from both `slice-builder*.md` files.
5. `skills/new-project/SKILL.md` —
   - Update `docs/agents/orchestrator.md` → `docs/agents/foreman.md`, `Orchestrator: none` → `Foreman: none`.
   - Under Step 2 (optional GitHub setup): also offer/create the 6 starter `group:*` labels (`group:small-bugs`, `group:deep-bug`, `group:ui-polish`, `group:product`, `group:big-feature`, `group:housekeeping`) with clean colors/descriptions.
   - Bump `version:` in frontmatter (e.g. `3.1.0`).
6. `skills/catch-me-up/SKILL.md`, `skills/dev/SKILL.md`, `skills/plan/SKILL.md`, `skills/plan/references/complex-plans.md`, `skills/plan/references/exec-template.md`, `skills/plan/references/parking.md`, `skills/wrap-up/SKILL.md` — Replace `orchestrator`/`coordinator` → `Foreman`, `docs/agents/orchestrator.md` → `docs/agents/foreman.md`, `checker` → `Inspector`. (In `complex-plans.md`, clarify planning is separate from the Foreman's execution role.)
7. `README.md` — Update **Meet the crew** and **Skills at a glance** / **Layout** tables to use **Planner**, **Foreman**, **Builder**, **Inspector**, **Proofreader**, **Librarian**, **Scout**, and `docs/agents/foreman.md`.

### Verify

- Run `pytest` in `C:\Users\sngug\Documents\AI projects\project-kit` (all tests pass).
- Run `python scripts/install.py` and `python scripts/install.py --check` (0 drift).
- `git -C "..\project-kit" grep -inE "orchestrator|coordinator|\bchecker\b|turns used" -- project-template/ skills/catch-me-up skills/dev skills/new-project skills/plan skills/wrap-up README.md` returns nothing.
- Commit on local `project-kit` `main`.

### Done when

- Local `project-kit` commit passes `pytest`, `install.py --check`, and stale-role grep.
- Acceptance story #1 is satisfied.
- Rollback: Revert the local S01 commit in `project-kit` and re-run `python scripts/install.py`.

## S02 — Build live, generic, agent-neutral interactive crew website (`docs/index.html`) + hero banner (`docs/banner.png`) + README banner

Depends: S01. Worker: `inline` (edits `C:\Users\sngug\Documents\AI projects\project-kit`).

Outcome: `project-kit/docs/index.html` is a live, generic, agent-neutral interactive crew website adapted from `docs/plans/project-kit-sync/crew-source.html`; `docs/banner.png` is a crisp hero banner; `project-kit/README.md` opens with the clickable banner linking to `https://sbrn3.github.io/project-kit/`. `project-template/` remains lean (no `crew.html` added to it).
Demo: Open `docs/index.html` locally to click through all tabs (Simple & Detailed), and view `docs/banner.png` and the updated `README.md`.
Safety/recovery: Local git commit in `project-kit`; reverts cleanly.

### Files (in `C:\Users\sngug\Documents\AI projects\project-kit`)

1. `docs/.nojekyll` — NEW (empty file so GitHub Pages serves cleanly).
2. `docs/index.html` — NEW — Adapted from `docs/plans/project-kit-sync/crew-source.html` with these exact changes:
   - Title & heading: `How your AI crew builds software` (meta description genericized for `project-kit`).
   - Remove all One Blue Thread / Bible app specifics: replace `"How my Bible app gets built"`, `"tapestry pictures"`, `"my phone"`, `"pretend phone"` with generic project/app equivalents (`"your app"`, `"test environment"`, `"visual checks"`).
   - Make it **LIVE** (not a draft): remove all `"Joining soon"` badges (drop the `soon` flag on Proofreader & Librarian), remove the `"Soon"` edge label and dashed `.new` styling on live steps, update the Rules tab intro from `"These rules are a draft. The crew doesn't follow them yet."` to `"How the crew stays organized and reliable."`, and update the Notes tab lead from `"Soon they'll pass..."` / `"Two proposed reports."` to live present tense (`"Short reports with set questions..."` / `"Two standard reports..."`).
   - Make it **agent-neutral**: replace hardcoded `"Claude Sonnet"`, `"Claude Opus"`, `"Claude Haiku"` in `D` facts with tool-neutral tiers (`"Standard coding model (or strongest model for tricky pieces)"`, `"Fast, lightweight model"`, `"Strongest reasoning model"` — works in Claude Code, Codex, and Antigravity).
   - Update **Librarian** facts to reflect current live capabilities: one home for each fact, automatic post-ship doc sync, `group:*` issue stewardship (no duplicates, closes completed issues), and big-tidy naming/vocabulary & worktree audits (suggests cleanups, never edits app code or deletes without approval).
   - Add a subtle header/footer link bar linking to `https://github.com/sbrn3/project-kit` ("View on GitHub · Quick start") and Open Graph `<meta property="og:image" content="https://sbrn3.github.io/project-kit/banner.png">`.
3. `docs/banner.png` — NEW — Crisp 1200×420 (or 1200×480) hero banner on paper-white `#FBFAF7` with blue `#1F3FFF` and gold `#FFC21A`, showing the cartoon robot crew lineup + title `"project-kit"` + subtitle `"A calm AI crew for building software — click to meet the crew"` rendered via a one-off HTML/SVG template screenshotted with headless Edge/Chrome (zero new npm/python deps; delete any temp generator file afterwards).
4. `README.md` — MODIFY — Add the clickable hero banner right below `# project-kit` (matching One Blue Thread's README pattern):
   `[![Meet the AI crew behind project-kit — interactive guide](docs/banner.png)](https://sbrn3.github.io/project-kit/)`
   Plus a clean `[Meet the crew in your browser →](https://sbrn3.github.io/project-kit/)` link right above Quick start.

### Verify

- Check `docs/index.html` contains zero occurrences of `Bible`, `tapestry`, `Joining soon`, `draft`, `proposed`, `Claude Sonnet`, `Claude Opus`, `Claude Haiku`, `sngug`, or `Surgery`.
- Confirm `docs/banner.png` exists, is non-empty, and visually inspect it to confirm crisp layout and legible text.
- Run `pytest` in `project-kit` and commit on local `project-kit` `main`.

### Done when

- `docs/.nojekyll`, `docs/index.html`, `docs/banner.png`, and `README.md` banner are committed locally in `project-kit`.
- Acceptance story #2 is satisfied.
- Rollback: Revert the local S02 commit in `project-kit`.

## S03 — Sync clean public subset to `sbrn3/project-kit`, enable GitHub Pages, and close `#147`

Depends: S01, S02. Worker: `inline` (Foreman — git push, GitHub Pages API, closing `#147`).

Outcome: `https://github.com/sbrn3/project-kit` holds the updated public-safe kit + `docs/index.html` + `docs/banner.png` (zero private files/paths); `https://sbrn3.github.io/project-kit/` is live (HTTP 200); One Blue Thread issue `#147` is closed with links.
Demo: Visit `https://sbrn3.github.io/project-kit/` and `https://github.com/sbrn3/project-kit`; inspect `#147` closed with commit & URL cited.
Safety/recovery: Mandatory privacy gate runs on the staged public clone BEFORE committing or pushing.

### Steps

1. Clone `https://github.com/sbrn3/project-kit.git` into a temporary directory outside One Blue Thread (e.g. `%TEMP%\project-kit-public`).
2. Replace ONLY the public-safe paths from local `C:\Users\sngug\Documents\AI projects\project-kit`:
   - `.gitignore` (ensure `claude/settings.json` is ignored or not present)
   - `README.md`
   - `docs/` (`docs/.nojekyll`, `docs/index.html`, `docs/banner.png`)
   - `project-template/` (remove old `project-template/docs/agents/orchestrator.md` if present in the clone!)
   - `scripts/`
   - `skills/`
   - **STRICTLY EXCLUDE:** `claude/`, `kitjobs/`, `tests/`, `PROGRESS.md`, `pyproject.toml`.
3. Run the **mandatory privacy gate** on the staged public clone BEFORE committing or pushing:
   - `git grep -inE "sngug|Surgery Logbook|Knife to Screen|hotmail|ZY22KR4XFF|one-blue-thread"` MUST return nothing (abort if anything matches!).
   - Verify `claude/settings.json` and `kitjobs/` do not exist in the public clone.
4. Commit and push to `origin/main` on `sbrn3/project-kit`. Remove the temp clone afterwards.
5. Enable GitHub Pages on `sbrn3/project-kit` (`main`, `/docs`):
   `gh api -X POST repos/sbrn3/project-kit/pages -f "source[branch]=main" -f "source[path]=/docs"` (or `PUT` if already configured).
6. Poll/verify `https://sbrn3.github.io/project-kit/` returns HTTP 200 and serves `How your AI crew builds software`.
7. In One Blue Thread: update `docs/plans/project-kit-sync/PROGRESS.md` + `plan.html`, mark `project-kit-sync` `✅ done` in `docs/plans/README.md`, merge the docs PR, and close `#147` citing the `sbrn3/project-kit` commit SHA and `https://sbrn3.github.io/project-kit/`.

### Verify

- Privacy grep on public clone returns 0 matches.
- `https://sbrn3.github.io/project-kit/` returns HTTP 200 and serves `How your AI crew builds software`.
- `gh issue view 147 --repo sbrn3/one-blue-thread` shows `CLOSED` with commit & live URL cited.

### Done when

- Public mirror is updated, GitHub Pages is live, temp clone is removed, and `#147` is closed.
- Acceptance stories #3, #4, and #5 are satisfied.
- Rollback: Revert the commit on `sbrn3/project-kit` (GitHub Pages automatically rebuilds from `main`).

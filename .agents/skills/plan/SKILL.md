---
name: plan
description: Grade and design a One Blue Thread change before implementation. Produces proportionate artifacts, from a brief in-chat scope up to an owner-facing HTML plan backed by exact file recipes, vertical slices with a worker each, Smart Review and verification.
version: 5.4.0-thread
---

Adapted from project-kit 5.3.0 for One Blue Thread: Expo / React Native, Zustand, Reanimated, `expo-sqlite`, a Vitest logic suite (node environment, no component rendering), offline and single-user. `AGENTS.md` outranks this skill.

Plan only. Do not edit product code, install dependencies, commit, push, deploy, or apply an event-log migration. Planning artifacts under `docs/plans/<slug>/` are allowed; read-only probes are fine.

## Complexity grade `[always]`

File counts guide; risk overrides size. Record the grade and its triggers; re-grade if evidence crosses a boundary.

| Grade | Signals | Output |
| --- | --- | --- |
| C0 Patch | 1-2 files; obvious behaviour | In chat: intent, change, focused test, gate. Stop. |
| C1 Scoped | 3-4 files; one layer; one session | In chat: scope, files, risks, verification. Stop. |
| C2 Structured | 5-9 files; two layers; a UI direction decision; or 2-3 slices | `plan.html` (with How it works) + `exec.md` + `PROGRESS.md`; Phases 1-6 and 9. |
| C3 Sliced | 10-24 files; 3+ layers; or 3-6 slices | C2 plus slices with a worker each. Read `references/complex-plans.md`. |
| C4 Programme | 25+ files; 7+ slices; high uncertainty; or a protected mechanism | C3 plus Smart Review, final audit, `OUTCOME.md`. Read `references/complex-plans.md`. |

Protected (C4 minimum): the event-log schema or a migration, notification scheduling, the backup crypto, a destructive reset, a dependency migration. C3 minimum: new cross-layer persistent state. UI needing direction mockups: C2 minimum.

Shared hotspots (count toward the slice budget): `src/read/Read.tsx`, `src/state/session.ts`, `src/settings/Settings.tsx`, `src/settings/SettingsPages.tsx`, `src/services/index.ts`, `App.tsx`.

## Before Phase 1

Read `AGENTS.md` and `git status`, and run `git fetch origin`, then check the branch against `origin/main` (`git log --oneline HEAD..origin/main`). For C2+ also read `STATUS.md`, the related GitHub issues and `JOURNAL.md` entries, `docs/plans/README.md`, `docs/CONTEXT.md`, and only the relevant sections of `../thread-plan_3.html`. Reuse an existing `docs/plans/<slug>/` folder and its companion files (`grill-summary.md`, `level-up.md`, `mockup.html`); their confirmed decisions are inputs, not questions.

## Phase 1 — Intent

Settle repo facts by inspection. Ask (one question at a time, or a structured question tool) only about product decisions that change scope. Capture: the problem and outcome, hard constraints (AGENTS.md hard rules and privacy), scope and non-goals, dependencies and gates, and plain-language acceptance.

## Phase 2 — Evidence

Trace the real screens, data flow, tests, the event-log schema and external boundaries (`TextProvider`, notifier, backup crypto); cite paths and stable symbols. Keep the stack: no new framework, state library or broad abstraction without an explicit decision. UI work: read `src/ui/tokens.ts` yourself; the palette and type reference is `docs/index.html`. A protected mechanism carries the §13.6 hard rules and the additive-only migration rule forward as explicit gates. Test files that read source by path (`test/uiContracts.test.ts`, `test/brandVoice.test.ts` with `docs/brand-voice-inventory.json`, `test/appearancePalette.test.ts`, `test/boundaries.test.ts`) are callers too: list every one a change touches.

**Queue check (C3-C4 only).** Skip it for C0-C2. Compare the plan with every unshipped plan in the Build queue (issue #84), reading each plan from the branch and commit in its row, plus the work in progress on the `Now:` branch. For each one, look for shared files and symbols, the same screen or behaviour changed twice, something this plan relies on that another removes, something another plan builds that this one can reuse, and competing migration numbers or `meta` keys. Record it in `exec.md` § Queue fit (one row per plan that matters, then name the rest as clear) with a recommended queue position and why. A contradiction between plans is the owner's decision: ask before approval. Read the issue only; never edit it. Repeat the check just before handing over if the queue has changed.

## Phase 3 — Requirements

Numbered stories, `<N>. As a <actor>, I want <behaviour>, so that <benefit>.`, proportionate to the grade; the numbers are the traceability spine. Cover the golden path, loading/empty/error/retry, accessibility (TalkBack, reduce motion, large text), offline (the bundled WEB always works), and the edge cases that apply: a missed day, the 4 AM day boundary, a translation switch, restoring an older backup, upgrading over existing data. Stories and testing decisions go in `exec.md` § Requirements. Out of scope goes in `plan.html` § Why as Not doing. **Testing decisions**: the seams tested, the closest existing `test/*.test.ts` and its fake (better-sqlite3 for `expo-sqlite`, the expo-notifications fake), synthetic data only, and what only a device can show.

## Phase 4 — Aesthetics `[UI only]`

Extract the current surface (tokens, typography, spacing, colour, components and states, depth, motion) from `src/ui/tokens.ts` and the screen's `StyleSheet`, or mark rows N/A with a reason. Then the direction questions (feel; pressed/focus/loading/empty/error; small and large font scale; reduced motion), then at least three structurally different directions in `docs/plans/<slug>/mockup.html` with synthetic data, each achievable with React Native + `react-native-svg` + Reanimated. `templates/mockup-template.html` is a starter only. If a grill or level-up already approved a direction, or the change extends an existing page grammar, reuse it and record that. Do not start Phase 5 until the user has a direction.

## Phase 5 — Recipe

Slice by usable owner outcomes. Each implementation slice completes a small journey through the screen, state, persistence and tests, and states its outcome and a concrete demo before listing files. Bring data-safety, upgrade handling and failure/recovery into the first slice that needs them; never schedule them as layer-only slices. For removal work, one retired behaviour end to end (its screen, logic and tests) is a slice. Size: at most about 8 files, at most 3 of them hotspots, within one builder's turn cap; when bigger, narrow it by behaviour, not by layer. Deletions of a retired behaviour's own files may exceed the count if they're mechanical; say so in the slice. A final audit/acceptance checkpoint may stand alone.

For C2+, copy `references/exec-template.md` to `docs/plans/<slug>/exec.md`. Per file: NEW/MODIFY/DELETE, stable symbol, the exact change and data flow, signatures or short pseudocode (never full bodies), matching tests, story IDs, risk and rollback. Define ordered commits, the branch (a sibling worktree for broad or multi-session work, per AGENTS.md), and a one-sentence rollback per slice. For queued plans, standing authority covers commit, push, PR, merge and tag once the plan is approved and queued (`AGENTS.md` → Orchestration); record only exceptions or unresolved product gates.

## Phase 6 — Verification

Tag every check `auto`, `in_use` or `you` in `docs/plans/<slug>/checks.json`: `id`, `kind`, `ask`, `expect`; `auto` adds a named `test`; `in_use` adds what real use shows; `you` adds `why`, `pass` and `fail`. `auto`: proved by a named test in the gate (`npm test` and `npm run typecheck`; focused `npx vitest run test/<file>.test.ts`). `you`: only human judgement on the dev app or an emulator. `you` items appear in `plan.html`'s Try it tab. Default to the fewest `you` items, at most 3 for ordinary work. Never hand the user a checklist in chat.

An itemised device checklist is mandatory only for the event-log schema or migrations, notification scheduling, or the backup crypto (AGENTS.md verification policy): put it in the last slice of `exec.md` with every action and observable result, including failure and retry. Device checks run on the dev app (`com.sngugi.thread.dev`) or an emulator, never the release app, with synthetic or restored-backup data. Visual `[UI only]`: compare against the approved mockup at one narrow phone and one tablet width, reduce motion on. C4: independent post-build audit against `plan.html` + `exec.md`.

## Grade confirmation

After Phase 5, re-check the grade against the evidenced files, layers, slices and protected mechanisms. C3-C4: read `references/complex-plans.md` and apply it.

## Phase 9 — Artifact and approval

1. Copy `templates/plan-template.html` to `docs/plans/<slug>/plan.html` and fill it. It's the owner's page, in plain language, with few words: Overview (a progress bar and one card per slice saying what it does and what you get), How it works, Why, plus Try it when the owner has something to check. Delete the blocks that don't apply. Don't add stories, recipes, stat rows or tabs that only point elsewhere.
2. **How it works** (every C2+ plan): the owner's picture of the feature. Each step from trigger to result, who does it (the app or you), the decisions and outcomes, a made-up example of each outcome, and what waits on later work. Mark it Planned. Plain language, synthetic data only. Draw it from `exec.md`; add no step the recipe lacks.
3. Design (UI work): no tab. The Overview links `mockup.html`, the owner's design decisions go in Why, and the current-surface table goes in the UI slice of `exec.md`.
4. **Try it**: a short count of `auto`, `in_use` and `you` checks, the `you` items themselves, and evidence and gaps. Never label pending or skipped checks as passed.
5. `PROGRESS.md`: the title plus the format `SNN status | files N | focused result | suite result | types result | gap …`.
6. One authority per concern: `plan.html` the owner's summary, how it works, why, and what to try; `exec.md` requirements and execution (and Smart Review for C4); `PROGRESS.md` the build log; `OUTCOME.md` C4 results. Cite, don't duplicate. Keep `grill-summary.md`/`level-up.md` until approval, then delete them once `plan.html` + `exec.md` hold every decision. After each slice, update only that card's `state` and `NOW` in `plan.html`.
7. After the last slice (and the C4 final audit's fixes), redraw How it works from the code as built. Mark it Built with the date, change every step that moved, and add real counts from `PROGRESS.md` (counts only).
8. Add or update the plan's row in `docs/plans/README.md` only after approval (`references/parking.md` if the owner parks it). Plan status lives there; never copy it into `STATUS.md`. A tag that changes anything a reader notices adds a What's new entry (AGENTS.md).
9. Present grade, scope, file and commit count, estimate, slices, gates, links and, for C3-C4, how it fits the build queue (overlaps and recommended position). For C3-C4 also show each slice's worker; only if the plan has parallel waves, ask once whether they may use worktrees (record the answer in `exec.md` § Standing decisions). Then ask for approval. Build only after explicit approval; C3-C4 follow the execution contract in `references/complex-plans.md`.

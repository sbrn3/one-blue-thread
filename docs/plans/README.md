# Plans

One folder per C2-C4 planned change: `docs/plans/<slug>/`. `plan.html` owns
approved intent/scope, `exec.md` owns execution recipes, `PROGRESS.md` owns live
status, and C4 adds `OUTCOME.md` after completion. Companion
`grill-summary.md` / `level-up.md` / `mockup.html` files remain evidence/scratch.
Created by `/plan`; retained by `/save-plan`.

| Slug | Intent | Status | Next action |
|------|--------|--------|-------------|
| [tapestry-art](tapestry-art/plan.html) | Weave reading history, undyed linen and optional verse details into book landscapes. | ✅ shipped v0.14.8 | C4, S01–S14, no schema change. Phone speed and TalkBack checks skipped by the owner; follow-ups in [OUTCOME.md](tapestry-art/OUTCOME.md). |
| [app-icon](app-icon/plan.html) | An ink swallow carrying a blue thread on linen for the launcher, splash and browser tabs | ✅ shipped v0.14.6 | C3, #94. S01–S03 built and checked on the emulator 2026-12-26. |
| tyndale-open-resources | Offline study context, dictionary cues/search, and passage remembering | ✅ shipped | Merged to `main`, tagged v0.3.0 then v0.3.1 (corpus-size fix). |
| aesthetic-thread-textile | Icon, palette, and the weave zone become woven cloth ("The Loom") | ✅ shipped | Merged as PRs #1–#7. Open: device checks for Psalms/Jude widths and the warp colour. |
| account-reset | Erase everything and return to first run, as an unravel of the current bolt | ✅ shipped | Implemented directly from the grill; no plan.html. Decision is in `JOURNAL.md`. |
| app-quality-foundations | Fonts, safe areas, race-safe startup, 44pt controls, operable seal, honest recovery, quiet knot/Support, searchable history, study hint | ✅ shipped | Merged to `main` as PRs #11–#17, tagged `v0.5.0`. Open: bundled font assets, TalkBack/VoiceOver/Switch Control matrix, real `expo-file-system` recovery-snapshot exercise, real launch timing — see plan.html's per-slice ledger for exact gaps. |
| one-blue-thread-rebrand | Rename the public product, centre the full Numbers 15:37–41 passage, and enforce a Scripture-first voice | ✅ shipped | Merged in `v0.6.0` (PR #18). Cultural review of the origin context line and NIV surface-complete permission remain open — see plan.html. |
| knot-declutter | Fix the knot's dead reading-history/chapter-viewer controls (nested modals), and split the flat six-section accordion into an everyday tier (weave, cue, reading history) over a grouped rare tier (Your data · Practice · About) | ✅ shipped | Merged 2026-09-07 (PR #24), all 3 slices landed (461 passed/1 todo, typecheck clean). Owner device check (reading history actually opens) deferred to release by decision — see plan.html's Dependencies and unresolved gates. |
| arrival-zone-progress-display | Add `E11`/`E12` reversal experiments (day-count and sitting-count line visibility in `ArrivalZone`) to the existing lab queue, using the same mechanism as `E3` STREAK VISIBILITY | ✅ shipped | Merged as PR #39. Both experiments are queued after `E3` and stay inert until an active phase. See plan.html and exec.md. |
| knot-opener-icon | Gear opener, a knot that orders itself the same every time, backup demoted, Start over and cue-save fixes, Report a problem link, and the translation switch (absorbs `knot-translation-switch`) | ✅ shipped | Merged as PR #42, released in v0.7.0. Open: owner device checks and live NIV/ESV key round-trips. See plan.html and exec.md. |
| recall-cloze-ladder | Recall passages become cloze cards on a ladder (a few key words hidden, then more, then the whole passage; letter stubs then plain gaps), and the next-day probe asks about specific verses you read instead of a whole chapter (#40, #41) | ✅ merged | C4. PR #45 (`d85f963`), released in v0.8.0; see OUTCOME.md. Owner device check outstanding. |
| recall-settings | A memory library in the knot: see, add (any passage), edit, start over, delete and review memory passages; a daily cap setting; book end becomes an optional multi-pick; the probe stops using marks | ✅ merged | C4. PR #48 (`7659fcd`), released in v0.9.0; Smart Review + final audit done; see OUTCOME.md. Owner device check outstanding. |
| whats-new | After an update, a quiet What's new card above the reading (study-hint style) and every note under Knot › More › About; notes bundled per release tag | ✅ shipped | Merged as PR #54, released in v0.10.0. Every user-facing release adds an entry to `src/whatsNew/index.ts`. |
| reading-screen-and-motion | Fix the animations the device audit found broken (white launch, seal hold, sheet jumps, verse sheet delay, italic). Direction A puts Scripture on the first screen under one "Before you read" list. Woven motion: the seal weaves the day, and the knot comes off the beam. Adds `scripts/device/` screen reviews. | ✅ built | C4. Waves 1–2 shipped in v0.12.0; waves 3–4 are on main, unreleased. Next: the blank-screen check and the device review (STATUS → Next actions 1 and 3). See OUTCOME.md. |
| knot-translation-switch | The Translation row and the switch between WEB and licensed translations | ✅ shipped | Absorbed into `knot-opener-icon` and shipped with it in v0.7.0. Its plan.html stays as the code-level recipe reference. |
| experiment-suite-review | The experiment engine becomes opt-in behind one Experiments switch (off by default) | ❄️ superseded | Replaced by match-the-mockup (2026-12-19): the experiments are removed, not made opt-in. Branch `docs/experiment-suite-review` kept as history. |
| match-the-mockup | Remove everything the mockup lacks (the experiments, cue, partner, hold/tap choice); reminder at a time you set; a sitting length setting for long chapters | ✅ shipped | C4, `v0.14.0`. All 10 slices, C4 audit, and 8/8 emulator reminder checks passed. See `OUTCOME.md`. |
| bibleproject-book-videos | BibleProject overview links at a book's start and end. Optional daily headnotes, read back as the book's contents. README and website refreshed for today's app | ✅ shipped | C4. `v0.11.0` (PRs #57–#64, #66 and the release PR). The device check passed; export and unravel passed on the device; restore is covered by unit tests. See OUTCOME.md. |

Status: 📋 planned · 🔨 in progress · ✅ shipped · ❄️ parked.
`knot-translation-switch` is absorbed into `knot-opener-icon` at the owner's request; its plan.html stays as the code-level recipe reference.
| seal-affordance | The seal becomes the fell line: a button-like pill on a thread across the page, and the rail locks onto it | ✅ shipped | Merged to `main` as PR #43 (rail fix + fell-line seal), in the next release after `v0.7.0`. Open: device check of rail/line alignment, hold feel, notched phone. |

Keep this table and `STATUS.md`'s Active Plans table in sync.
| agent-neutral-orchestration | Orchestration any coding agent can run: the build queue moves to pinned issue #84, the rules and standing authority to `AGENTS.md`, and the skills lose Claude-only wording | 🔨 building | C2, docs and scripts only. Approved 2026-12-20, first in the queue. Steps 0 and 4 (Codex and Antigravity checks) remain. See plan.md. |
| interface-audit | The illustrated edition: the whole interface redesigned to the mockup in 17 sessions | ✅ shipped | C4. `v0.13.0` (PR #80); the seal crash it shipped with was fixed in `v0.13.1` (PR #81). |
| edition-fidelity | Make the installed app match the mockup, checked screen by screen on an Android emulator | ✅ shipped | Stage A (F1–F5) shipped in `v0.13.2` (PR #83); Stage B (F6–F9) shipped in `v0.14.1` (PR #87). See `OUTCOME.md`. |
| edition-fidelity-complete | Close all remaining gaps across all 6 mockup scenes (full-screen Settings, clean Reading journal with BookCloth, subtle verse cues, Memory subpages, full audit) | ✅ shipped | S01–S05 shipped in `v0.14.2`. See `OUTCOME.md`. |
| [whats-new-popup](whats-new-popup/plan.html) | Show unseen release notes once after an update | ✅ shipped `v0.14.5` | C2, issue #93. |
| [library-contrast](library-contrast/plan.md) | Library chapters and introductions follow the reading light | ✅ shipped `v0.14.4` | C1, issue #91. |
| prayer-list | A Pray tab for prayer points, included in backups and the full reset | ✅ shipped `v0.14.3` | C4. Outcome in `OUTCOME.md`. |
| [prayer-repeat](prayer-repeat/plan.html) | Prayer points repeat on chosen days of the week (#110) | ✅ shipped v0.14.7 | C4, V17 migration. See OUTCOME.md. |

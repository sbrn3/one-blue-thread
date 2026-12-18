# One Blue Thread · Illustrated edition

[Review the plan](plan.html) · [Execution guide](exec.md) · [Interactive reference](edition/mockup.html)

17 December 2026. Draft C4 plan awaiting owner review. The chosen visual reference is the Letterpress reader and reviewer with the original two-column cloth covers. The owner selected FSRS with migration and requested that the planner conduct this review personally. No agent was used. The Android app is unchanged.

## Implementation

S00 planning | files 3 | focused documentation checks passed | suite not run | types not run | gap owner approval, native build, dependency and migration proof

Approved by the owner 2026-12-17 for orchestrated execution (see orchestration.md). Append one line per completed or blocked session using the format below.

S00 done | files orchestration.md, edition/index.cjs, edition/index/ | scheduler on Hermes 1.0.0 identical to Node | suite 662 pass | types pass | gap no device or visual checks (owner decision), Metro exports map unproven until S04
S01 done | files 7 | scheduler+boundaries+leitner 21/21 | suite 672 pass | types pass | gap srs-kit is BSD-3-Clause (recorded); Hermes via Metro unproven until S04
S02 done | files 8 + brand-voice inventory line (orchestrator) | focused 125 pass | suite 765 pass | types pass | gap added edge token (mockup border <3:1 at dawn/dusk); focus, TalkBack, 200% text not device-checked
S03 done | files 5 | focused 64 pass | suite 780 pass | types pass | gap lace, frontispiece, ornament not ported (S11/S16 to port if used); OpeningMark shuttle static; relief scene ~200 KB path data, 193 paths (bound 400), perf unmeasured
S04 done | files 8 | focused 72 pass | suite 788 pass | types pass | checkpoint: android export ok (20 MB hbc, harness folded out of release); Metro resolves ts-fsrs+srs-kit and repo hermesc compiles adapter bundle | Metro-built adapter ran on Hermes 1.0.0: preview==grade, learn→review, lapse→relearning 10 min, 0 random calls, final due identical to Node | gap Library tabs/search, night review ground not built
S05 done | files 6 | focused 67 pass | suite 804 pass | types pass | gap empty licensed chapter now falls through to labelled WEB; ranges complete if both ends present (NIV/ESV omit verses); Flow/ChapterViewer/MemoryModal still on getChapter until S09/S11/S13
S06 done | files 11 + headnote.test format-1 fix (orchestrator) | focused 143 pass | suite 866 pass | types pass | review: v1 restore imported before activation, pre-edition write not atomic, both fixed | gap nativeIo pre-edition slot not device-tested; full reset also clears pre-edition slot
S05b fix | files 4 + 30 s timeouts on 3 heavy tests (orchestrator) | suite 869 pass x3 | types pass | range ends skipped mid-chapter (Mt 17:21) now resolve in licensed text; FeedbackState announces errors once | gap a translation omitting a chapter's last verse still gets the WEB offer
S07 done | files 5 | focused 71 pass | suite 910 pass | types pass | gap DST fall-back day turns at 03:00 per existing logicalDate; full recall keeps hint level (interpretation); nextRungForRating tested in reviewPolicy.test
S08 done | files 8 + dump.ts/backup index fixes | focused 273 pass | suite 962 pass | types pass | checkpoint: android export ok (21 MB hbc) | review fixed: unrated card broke backup restore, format-1 restore erased notes/bookmarks, pre-activation v2 restore deactivated reviews, reset used a new-card slot | gap MemoryModal still grades via Leitner after activation (S09 replaces); undo one level deep
S09 done | files 12 + reviewStore/reviewPolicy (extended) | focused 209 pass | suite 994 pass | types pass | android export ok | activation writes pre-edition snapshot first, never activates without it; early review + unbury added; review fixed 9 findings | decision: no Leitner fallback while activation pending/failed, Memory and knot show waiting counts and retry on foreground | gap unbury logged as recall_resumed (no event type); gestures not device-checked
S10 done | files 9 | focused 186 pass | suite 1017 pass | types pass | checkpoint: android export ok | gap dirty-exit confirm UI not wired (S12 drafts), Read re-tap does not scroll to top, badge ticks every 15 s for time-based steps (commits refresh at once)
S11 done | files 15 | focused 127 pass | suite 1047 pass | types pass | Read re-tap scrolls to top (S10 gap closed) | gap Night palette not applied to ChapterOpening, Seal, Weave, Dismissal, Lapse, Probe, StudyHint, VerseContextSheet, status bar, review (S11b) ; Knot gear overlaps opening Aa row (S15)
S11b done | files 28 | focused 256 pass | suite 1135 pass | types pass | ReaderPalette context, reader-only; day look nearly unchanged (ink15 to rule, ink40/60 to muted) | gap HeadnoteSheet, ReportPrompt+PhaseChart, Translation sheet stay fixed light cards; Memory/review use reviewInk not reviewGround (readable); cloth dye and mark tints left as art
S12 done | files 11 | focused 230 pass | suite 1161 pass | types pass | dirty-exit confirm wired (S10 gap closed); no schema change | deviation Add to Memory previews in the verse sheet, then memory.add (same path as the Memory tab) | gap Library listing of bookmarks and notes (S13); held tab switch covered only by reducer tests
S13 done | files 12 | focused 165 pass | suite 1183 pass | types pass | ChapterViewer on resolveChapter attribution (carry-forward closed) | gap Knot settings still opens its own ChapterViewer over history (S15: pass text or retire); no discard prompt for headnote edits in a Library chapter page; Library rows open passages only, no edit or remove
S14 done | files 12 | focused 302 pass | suite 1230 pass | types pass | checkpoint: android export ok (21 MB hbc) | review medium: 3 important + 7 nits, 9 fixed, 1 declined (knot bolt on finishing day needs Knot.tsx to pass finishedBookWindow: S15) | gap staged choice can only be replaced, not cancelled; Knot ChapterViewer duplicate modal (S15)
S15 done | files 14 | focused 347 pass | suite 1251 pass | types pass | carry-forwards closed: knot history retired, finishing-day bolt, gear overlap, passphrase to Safekeeping, pre-edition slot listed + restore lock | found (pre-existing) reminder change does not reschedule today's nudge (syncWindow once a day) | gap Flow lapse handleSaveCue ignores firstSet; two controls named Settings; HistoryModal, ChapterStrip, DisclosureSection unused (S17); App foreground work still runs while restore-locked (no stale write found)
S16 done | files 18 | focused 282 pass | suite 1273 pass | types pass | review medium: 1 important + 4 nits, all fixed | decision: reminder turn-on does not plan nudges (planning stays at day-open); cancelling planned nudges would void bandit decision rows = experiment change, left for owner | gap (pre-existing) reminder off or hour change does not cancel nudges already planned
S17 done | files 24 (11 deleted) | focused 325 pass | suite 1280 pass | types pass | checkpoint: android export ok (21 MB hbc, no harness strings) | journey test found no bugs | gap unreachable src/flow/index.ts, src/knot/markGroups.ts, src/startup/begin.ts, src/lab/analysis/dose.ts left in place; src/review not scanned by brand-voice
Final audit (independent, read-only, 73d94cf) | no HIGH, no MEDIUM, 5 LOW recorded in OUTCOME.md | verdict SHIP | footers not rewritten (both forms permitted) | v0.13.0 tag held for an on-phone launch check (blank-screen report on 743eab4 never cleared)

`SNN status | files N | focused result | suite result | types result | gap …`

### Planning checks

- Local Chromium opened the plan offline at 320, 390, 768 and 1240 px. All six tabs, local links, embedded reference screens, section navigation and saved checkmarks passed. No horizontal overflow or script errors. Desktop and mobile layouts were visually inspected.
- The recipe covers all 22 stories across 17 sessions. Verified 123 distinct planned paths including 24 test files, each existing or explicitly introduced before use. All focused test filenames resolve, and each session is below the execution guide’s size limit.
- Compared the repository’s Android Node 22 jobs with the proposed scheduler package’s Node 24 requirement. Runtime and CI compatibility must be proven during the first checkpoint. No dependencies installed, product tests run, migrations applied, phone accessed or source files changed for this planning pass.

## Historical study evidence

The previous study entries below describe the earlier navigation prototypes. The later illustrated edition and the implementation plan supersede their open questions about direction and scheduler. See [the design notes](level-up.md) for the illustrated mockup verification. None of those checks establish native behaviour.

Owner request: 2026-12-17. Audit every interface and interaction; compare simpler and more ambitious structures before implementation. Reading and memorisation are equally central. Memory should reflect how Anki users review.

Baseline: local `main` at `5a9b199`. Clean before this study. Historical STATUS distinguishes v0.12.0 from unreleased reading/motion changes; the currently installed release is not verified.

Provisional implementation grade: C4, because a whole-app redesign and an Anki-style scheduler affect many screens, persisted scheduling, restore compatibility, and potentially protected mechanisms. This is a design study, not approval to implement.

- Study 0 source audit | files: App.tsx + all src TSX inventoried | source evidence in audit.md and source-inventory.json | product suite not run: no product changes | device evidence pending
- Study 1 interaction directions | three structural alternatives in mockup.html | common reading/memory/library/settings paths | direction not approved
- Study 2 memory contract | Anki-oriented front/reveal/grade/queue/undo demonstrated with synthetic state | interval examples illustrative | scheduler choice and migration unapproved

Current deliverables: audit.md, mockup.html, source-inventory.json, reproducible inventory.cjs.

## Verification completed

- `node docs/plans/interface-audit/inventory.cjs`: 67 TSX files, 318 labelled/interface JSX elements, 60 StyleSheets. The JSX count includes containers and wrappers, not only distinct actions.
- `node --check docs/plans/interface-audit/prototype.js`: passed.
- `node docs/plans/interface-audit/verify.cjs`: passed on installed headless Chromium, final run 2026-12-17. All 57 named views rendered at normal and enlarged text without app horizontal overflow or browser script errors. Local resources/fonts loaded.
- Interaction checks passed: no rating before reveal; Again returns via a learning wait; undo restores previous answer and queue; exit/resume and reload retain progress; unavailable answer has retry and no rating; headnote range changes preserve draft; unsaved Back protects it; passage edit/delete updates browse; invalid translation key and restore passphrase leave preferences/data unchanged; confirmation flows; no-result search; three structures at a narrow browser viewport; reduced-motion media.
- Browser screenshots visually inspected: desktop comparison, focused reviewer and narrow reading. Output is `.device/interface-study-*.png`, synthetic and gitignored. A follow-up corrected heading type and placed feedback above content so it cannot cover controls; final browser checks passed after these corrections.
- Only `docs/plans/interface-audit/` has been added. Product code, dependencies, data, plan ledgers and release state are unchanged. Product suite/typecheck were not run because this study changes no product code; the browser checks validate the prototype only.


Not yet verified: Android hardware back, screen-reader behavior, native gestures/haptics, font scaling on a device, current launch blank-screen report, performance, API-key/network transitions, OS share/file dialogs, notification delivery, real restore/reset. Prototype checks cannot certify these.

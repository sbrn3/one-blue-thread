# Roadmap

Future features and larger changes, beyond the plan's W1–W13 work-packages
(which are all landed). Near-term tactical items live in `STATUS.md` → Next
actions; this file is for things that need their own design pass.

Status key: 📋 planned · 🔨 in progress · ✅ shipped · ❄️ parked

## Planned

- ❄️ **Experiments become opt-in** — superseded 2026-12-20 by
  `match-the-mockup` (`v0.14.0`), which removes the experiments, probe and cue
  rather than putting them behind a switch. Branch `docs/experiment-suite-review`
  is kept as history.
- ✅ **End of a book** *(#96, shipped v0.14.16)* — finishing a book asks what to read next and waits, with quick picks and their reasons; the closing screen is simpler. Owner's final review: see `docs/plans/end-of-book/OUTCOME.md`.
- ✅ **Memory card reminders** *(#118, shipped v0.14.14)* — one quiet notification when cards on a short wait are ready, a "Tell me when it's ready" offer on the Learning break, and the daily reminder covers ready cards. See `docs/plans/memory-reminders/OUTCOME.md`.
- 📋 **Memory review hides preview errors** *(found 2026-12-26)*: `reviewStore` `refusal()` drops the error, so a failed grade preview never reaches error_log, and one failure leaves the grade row busy for good. Log the error and let a retry clear the busy state.
- 📋 **Headnote editor drops unsaved text on Back** *(found by the page-transitions checker, 2026-12-26)*: in a chapter page from Reading history, Back from the headnote editor discards typed text with no Keep editing / Discard prompt, unlike the Pray form. Pre-existing (ChapterViewer).
- 📋 **Change book follow-ups** *(found by the change-book checker, 2026-12-26)* —
  three small issues outside that plan, seen on the emulator:
  - At 2.0 text the Library sub-tabs run off the right edge ("Tapestr…") and
    the tab bar labels break ("Memo/ry", "Librar/y").
  - Resuming a book mid-way (1 Peter at chapter 3) shows "day 1 in 1 Peter":
    the day counter restarts instead of counting the book's earlier days.
  - Settings › Change book uses the same open-book icon as Bible translation.
  See `.device/change-book/results.md` items 8 and 3.

## Under consideration

Each of these needs a grill and a plan before any work. The owner picks the order.

- ✅ **Night beyond the reader** *(shipped in `v0.14.1`)* — Night light now colours every tab, the tab bar, Library, Memory, Settings and sheets through `ReaderTone`. Review keeps its own dark ground.
- ✅ **The shelf** *(landed in the illustrated edition, not yet on `main`)* — the
  Library opens on a shelf of illustrated cloth covers, one per book in its dye,
  each opening to its chapters, readings and contents (headnotes).
- ✅ **Sitting length** *(shipped in `v0.14.0`)* — Settings → Reading offers
  Short (~20), Standard (~40), Long (~60) and Whole chapter, re-splitting the
  unread rest of today's chapter immediately from `meta.current_verse`.
- **Memory-verse widget** *(owner, 2026-10-11)* — spaced repetition on the home
  screen. It shows a due memory passage as a cloze card, and the reader reveals and
  rates it without opening the app. It reuses the cloze ladder and the review
  store (`src/memory/reviewStore.ts`), the one writer of FSRS review cards.
  A rating from the widget must commit through that store, exactly as a
  rating in the app does.
  - Open questions: whether a widget rating counts as a presentation
    (`recall_shown`); how much of a passage fits; how undo works from a widget;
    and Android widget support in Expo, which probably needs a config plugin or
    a native module.
  - It replaces the earlier idea of a widget showing today's reference.
- **Probe answers in Anki's order** *(owner, 2026-10-11; narrowed 2026-12-18)* —
  the memory half of this item has landed in the illustrated edition
  (`feat/illustrated-edition`, not yet on `main`). Memory review now rates with
  Anki's four buttons, worst first: **Again · Hard · Good · Easy**, scheduled
  by FSRS. The old three-grade recall card is gone. Only the next-day probe
  still shows **Held it · Partly · Lost it**, best first
  (`src/flow/ProbeZone.tsx`).
  - The next-day probe was removed in `v0.14.0` (`match-the-mockup`).
- **Audio** — listen to the day's reading. This needs a licensed or public-domain
  audio source, and a decision on what counts as reading for the seal.

## Parked

- ❄️ **Apple support** *(distant — parked 2026-10-07, no Apple readers)* —
  iOS has no sideloading equivalent to the APK. A 2026-09-05 plan for an
  offline-first PWA built from the React Native source through
  `react-native-web` was never approved or committed and has been discarded.
  Its cost: no backup on web, calendar alarms instead of the cue, no way to move
  an Android history across, and no Apple hardware to verify any of it.
  Revisit only if real Apple readers appear, re-planning from current `main`.

## Shipped

- ✅ 2026-12-27 — **The reading tapestry** (`v0.14.8`). Each book weaves into a tapestry: a band per sealed chapter dyed by the hour, undyed linen with dates for days away, an optional verse picture after each seal, and Library › Tapestries with enlarged pieces and replay. Speed on the phone is a watch item. Plan: `docs/plans/tapestry-art/`.
- ✅ 2026-12-20 — **The Pray tab** (`v0.14.3`). A fourth tab, Read · Memory · Pray · Library, for one-line prayer points with four timings (every morning, for a while, leading up to a date, monthly), All and Past lists; in backups and snapshots, erased by the full reset. Also fixes encrypted restore on Android. Plan: `docs/plans/prayer-list/`.
- ✅ 2026-12-20 — **Edition fidelity complete** (`v0.14.2`). Full-screen Settings with back and row icons; clean Reading journal with the woven sky cloth, next-book picker only at a book's end; tinted dictionary words; Memory Browse cards, Card details and Saved for later; status-bar, chip, dictionary, Library list and rating-strip fixes. Plan: `docs/plans/edition-fidelity-complete/`.
- ✅ 2026-12-20 — **Edition fidelity, stage B** (`v0.14.1`). Night light across the whole shell; drop cap on chapter openings even when verse 1 starts with a dictionary term; left-edge thread rail and floating gear removed (Settings opens from each tab header); Memory home full-bleed blue due band with rosette and `+`/gear header; Suggested batch size moved to Settings; Reading journal serif headings and ruled action rows. Plan: `docs/plans/edition-fidelity/`.

- ✅ 2026-12-20 — **Match the mockup** (`v0.14.0`). Removes the experiments,
  check-ins, next-day probe, reading cue, partner hand-off and hold/tap choice;
  adds reader-set sitting length (Short/Standard/Long/Whole chapter) and a
  daily reminder at the reader's chosen hour. Plan:
  `docs/plans/match-the-mockup/`.

- ✅ 2026-10-10 — **Reading screen and motion, waves 1–2** (PRs #68, #69, `v0.12.0`).
  - Launch fell from 13 s to 2.5 s, on a linen splash.
  - The seal and unravel holds show progress from touch-down.
  - Sheets slide, verse taps are fast, and italics use the bundled fonts.
  - Waves 3–4 (Direction A and the woven motion, #72, #74) are on `main`, waiting for their device review.
- ✅ 2026-10-09 — **Book bookends** (`v0.11.0`): BibleProject overviews, daily
  headnotes, and the book's contents.
- ✅ 2026-10-07 — **What's new after an update** (PR #54, `v0.10.0`).

- ✅ 2026-10-07 — **Memory library in the knot** (PR #48, `v0.9.0`). See
  every memory passage; add any passage from the Bible, edit its verses, start
  over, delete, review now; a daily cap (1–10); the book end offers several
  marks; the next-day probe no longer looks at marks. Migration V13, additive.
- ✅ 2026-10-06 — **Recall cloze ladder + narrowed next-day probe** (#40, #41,
  PR #45, `v0.8.0`). Recall passages hide a few key words, then more, then the
  whole passage (letter stubs, then plain gaps); the E9 probe asks about up to 3
  verses you read instead of a whole chapter. Migration V12, additive.
- ✅ 2026-09-22 — **Start-over control as a circular seal-style button**
  (#31, PR #35, reclassified from issue then implemented same day). The
  hold-to-erase control read as a loom illustration, not a control; replaced
  the wide cloth-strip `Unravel` widget with `UnravelRing`, matching the
  seal's own circular tap-mode fallback (96×96, `SealZone.tsx`'s
  `ringFallback`). Progressive hold feedback was already there — this
  changed the shape, not the mechanic: the ring empties as you hold
  (deliberate inverse of the seal's ring, which fills), coloured with the
  current book's dye. `src/ui/Unravel.tsx` removed, no longer referenced.

- ✅ 2026-09-22 — **Knot opener clears safe-area insets** (#30, PR #37) so
  a right-edge display cutout or curved-edge screen can't clip the "Knot"
  label — reported as the pill rendering "kno". The IA half of #30
  ("should just be a settings icon") stays open under Under consideration.

- ✅ 2026-09-22 — **Edited cues actually persist** (#32, PR #36). `Flow.tsx`
  read `services.cue.current()` fresh on every render instead of from
  state, so a save via `CueEditor` never triggered a re-render and the
  edited sentence appeared to revert. Added `cueState`, mirroring the
  pattern `Knot.tsx` already used for its own copy of the cue.

- ✅ 2026-09-07 — **Knot declutter** (PR #24): nested-modal fix for the
  reading-history and chapter-row controls, plus the flat six-section
  accordion split into an everyday tier (weave, cue, reading history) over a
  grouped "More" tier (Your data · Practice · About).
  Plan: `docs/plans/knot-declutter/plan.html`.

- ✅ 2026-09-06 — **One Blue Thread rebrand** (PR #18, `2118227`, `v0.6.0`).
  Public identity, Numbers 15:37–41 in full from the bundled WEB text, the
  renamed repo and its canonical Pages URL. Package, slug, database and keys
  unchanged, so it upgrades in place. Cultural review of the origin context
  line is still open; NIV still needs surface-complete permission.

- ✅ 2026-09-06 — **The app opens again** (PR #19, `v0.6.0`). `cueTerms`
  re-normalised each verse once per dictionary candidate, freezing the JS
  thread during `Flow`'s render: 6222ms → 35ms. Every release from `v0.4.0`
  to `v0.5.1` was unusable on a device. Also bundles the three typefaces the
  tokens have always named, and guards two latent hangs.

- ✅ 2026-09-05 — **App quality foundations** (PRs #11–#17, tagged `v0.5.0`):
  packaged fonts, portrait-safe layouts, race-safe startup with visible
  loading/error/retry, a repository-wide 44pt interaction sweep, accessible
  sealing with a two-tap alternative, truly terminal post-seal dismissal,
  honest restorable recovery snapshots plus external backup confirmation, a
  quiet accordion knot with first-class local Support diagnostics,
  virtualized/searchable recorded reading history, and a study discovery
  hint. Device-verification pass (bundled fonts, screen-reader matrix, real
  launch timing, on-device recovery-snapshot exercise) remains open — see
  `docs/plans/app-quality-foundations/plan.html`.
  Plan: `docs/plans/app-quality-foundations/plan.html`.

- ✅ 2026-09-05 — **Account reset** ("the unravel"): press and hold to erase
  everything and return to first run. Design settled by `/grill`; see the
  decision entry in `JOURNAL.md`.

- ✅ 2026-09-05 — **"The Loom" aesthetic rollout** (PRs #1–#7): the demo page, a
  new app icon, the natural-dye palette, a tested cloth-geometry module, and the
  weave zone, thread rail and seal rebuilt as woven cloth. The weave zone now
  shows the current book as a bolt — warp = chapters, rows = calendar days, a
  missed day leaves bare warp — replacing the calendar-month grid.
  Plan: `docs/plans/aesthetic-thread-textile/plan.html`.

- ✅ 2026-09-04 — Tyndale Open study notes, Bible dictionary, and passage-range remembering
- ✅ 2026-07-21 — W13 adaptive layer (Thompson sampling nudge-hour bandit)
- ✅ 2026-07-21 — §19 operations, W10 completion, R6 year review
- ✅ 2026-07-15 — W12 lapse ladder + partner hand-off
- ✅ 2026-07-15 — W9 analysis engine + reports, W10 encrypted backup
- ✅ 2026-07-14 — W1–W8: foundation, text layer, five-zone flow, knot, recall,
  notifications, experiment engine

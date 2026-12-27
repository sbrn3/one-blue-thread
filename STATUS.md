# Status

_Last updated: 2026-12-20, at prayer-list (v0.14.3). Run `node scripts/catch-me-up.mjs` for live branch and worktree state; this page is the plan._

## Where things stand

- **Released:** `v0.12.0` (2026-10-10). It contains:
  - a 2.5 s launch on a linen splash;
  - seal and unravel holds that show progress from touch-down;
  - sliding sheets and fast verse taps;
  - bundled italics;
  - the device-sweep wording fixes.

  The owner's phone runs v0.11.0 in the real app (`com.sngugi.thread`).
- **On `main`, not released** (as of `60ed2e8`):
  - **reading-screen-and-motion waves 3–4:**
    - Direction A: a short arrival header and one "Before you read" list;
    - the arrival weft and stitched rows;
    - sealing weaves today's row;
    - the knot's selvedge.
  - **#77:** a backup fix. Every second recovery snapshot failed to rotate.
  - **The illustrated edition (interface-audit S01–S17):**
    - Read · Memory · Library tabs;
    - FSRS reviews, with a "Before the illustrated edition" recovery copy;
    - Night and the other lights;
    - the illustrated Library;
    - bookmarks and verse notes;
    - a reliable seal;
    - Settings pages;
    - a three-step first run.

    The evidence is in `docs/plans/interface-audit/OUTCOME.md`. Its What's new entry (`v0.13.0`) is already in `src/whatsNew/index.ts`.
- **Shipped (`v0.14.2`):** **edition-fidelity-complete** (`S01–S05`, `main`). Settings is a full-screen page with `<` back and row icons; after the seal, a clean Reading journal with the woven `BookCloth`, "Reading sealed" and three icon rows (the next-book picker only at a book's end); dictionary words are tinted instead of underlined; Memory's Browse cards, Card details and Saved for later match the mockup; status bars, chip rows, dictionary rows, the Library list and the review rating strip are fixed. Evidence is in `docs/plans/edition-fidelity-complete/OUTCOME.md`.
- **Shipped (`v0.14.1`):** **edition-fidelity (stage B)** (`F6–F9`, `main`). Night light covers every tab, the tab bar, Library, Memory, Settings and sheets; chapter openings keep the drop cap; the left-edge thread rail and floating bottom-right gear are gone (Settings opens from each tab header); Memory has the full-bleed blue due band with rosette and `+`/gear header, and Suggested batch size moved to Settings; the Reading journal uses serif headings and ruled action rows. Evidence is in `docs/plans/edition-fidelity/OUTCOME.md`.
- **Shipped (`v0.14.0`):** **match-the-mockup** (C4, `main`). The experiments, check-ins, next-day probe, reading cue, partner hand-off and hold/tap choice are removed; reminders fire at a time the reader sets, and Settings → Reading adds sitting length. Evidence is in `docs/plans/match-the-mockup/OUTCOME.md`. It supersedes the experiments opt-in plan.
- **Shipped (`v0.14.5`):** **whats-new-popup** (#93, C2). After an update, a centred card lists the unseen releases once, after the launch weave; Close, Back or a tap outside marks them seen. Checked in Day and Night on AVD `edition`.
- **Shipped (`v0.14.4`):** **library-contrast** (#91, C1). Library chapters and book introductions follow the reading light; in Night they had drawn Day ink on Night paper (1.04 : 1). A contrast test now holds every light's text colours to 4.5 : 1. Checked in Night on AVD `edition`.
- **Shipped (`v0.14.3`):** **prayer-list** (`S01–S05`, `main`). A Pray tab for one-line prayer points with four timings and All/Past lists, in backups and snapshots, erased by the full reset. Also fixes a pre-existing bug: encrypted restores (file and snapshot) failed on Android. Evidence is in `docs/plans/prayer-list/OUTCOME.md`.

## Next actions

In order. Each item says what blocks it and where the details live.

- [x] 1. **Find the blank white screen on `main`.** Found on the Android emulator, 2026-12-19, and fixed in `v0.13.1`.
      - **Cause:** every seal blanked the app white. Cloth's weave completion callback ran on the UI thread and called `easing()`, a plain JS function, so Worklets destroyed the React instance. The seal itself was saved. `easing()` is now a worklet, and `test/workletCallbacks.test.ts` guards every completion callback. This bug arrived with the S08 cloth weave (`a46a95f`), so it was also live in the waves 3–4 bundles.
      - **Launch:** a fresh install of v0.13.0 cold-started normally twice on the emulator (Android 14, x86_64 release build). The launch-time white frame below was not reproduced.
      - **Update, 2026-12-18:** the owner chose to tag `v0.13.0` without a device check; they can't connect the phone and are happy to reset the app.
      - **What was seen:** the dev app on a dev bundle of `743eab4` (waves 3–4) showed a full white frame. uiautomator found no nodes. Yet JS logged `launchDismissed` at 3634 ms with no errors. Metro also logged `[study] prewarm` three times; it should run once.
      - **Comparison:** `v0.12.0`, served by the same Metro ten minutes earlier, rendered normally.
      - **Confidence:** this was seen once and never reproduced.
      - **How to check:** cold-start the dev app on current `main` twice. If it's blank, bisect `v0.12.0..main` (waves 3 and 4 are four merges). Fix it before anything else ships.
      - **Not the cause:** the "SplashScreenManager not found" error in logcat comes from the old dev-client APK and appears on every launch.
      - **Needs:** the phone, plugged in and unlocked, with the owner's OK to take the screen.
- [ ] 2. **A patch release for the backup fix (owner's yes).** The real app has #77's bug, so every second recovery snapshot fails. `main` can't ship until item 1 is resolved.
      - **Option:** cut `v0.12.1` from `v0.12.0` with only #77 cherry-picked, on a release branch, with a What's new entry only if the owner wants one.
      - **Otherwise:** the fix waits for `v0.13.0`.
- [ ] 3. **The reading-screen-and-motion device review, then tag `v0.13.0` (owner's yes).**
      - The checklist is in `docs/plans/reading-screen-and-motion/OUTCOME.md` → "Remaining gaps".
      - It includes rechecking cb00f1a, Direction A on a busy and a quiet day, a one-verse seal with no scroll, TalkBack order, and reduce motion (ask before toggling it).
      - The What's new lines are drafted in that file.
- [x] 4. **Decided (2026-12-20):** the experiments are removed, not made opt-in. See match-the-mockup.
- [ ] 5. **Owner device checks still open from earlier releases.** These need the phone and the owner's hands. The sweep session's results are in each plan's PROGRESS.md (#70).
      - **recall-cloze-ladder:** cloze card wrapping, the narrowed probe, TalkBack.
      - **recall-settings:** the memory library actions, the daily cap, the book-end multi-pick.
      - **knot-opener-icon:** the Translation row and the Report a problem link. Live NIV/ESV keys are a separate item below.
      - **seal-affordance:** rail and line alignment on the punch-hole camera.
      - **app-quality-foundations:**
     - the TalkBack plus 200% text matrix;
     - real launch timing;
     - the on-device recovery snapshot (now with #77).
      - **API-key help** (`src/ui/KeyGuide.tsx`, 1dd4325): the links open the right pages, and onboarding step 4 fits a small phone.
      - **Licensed translations:** smoke-test `src/text/esv.ts` and `src/text/apiBible.ts` with real keys in the knot's Translation row.
      - **Ticket 6 matrix:** the launcher name and notification shade by eye, and the origin passage at 200% type with a screen reader.
      - **Loom:** Psalms and Jude widths, and the warp colour `#8F8779` on a real screen.
- [ ] 6. **Housekeeping.** Do these any time; none of them needs the phone.
      - Install the fresh dev-client APK built from `main` (Actions run 38034971708). The installed dev client predates `expo-splash-screen`, so it can't show the splash.
      - Delete the stale `origin/feat/reading-motion` (95b2873) and the merged remote branches. This needs the owner's yes; it can't be undone.
      - Bring the `thread/` checkout up to `main`. It sits at `f05cd0d`; its one uncommitted journal entry is now on `main`.
- [ ] 7. **Not yet planned.** These need a grill or plan first, and the owner picks the order. See `ROADMAP.md` → Under consideration.
      - night beyond the reader (the reader has it since the edition);
      - a memory-verse widget for spaced repetition on the home screen;
      - audio.
- [ ] 8. **Longer-running items:**
      - a cultural review of the origin context line, by someone competent in Jewish biblical practice;
      - a real component renderer for the test suite (it would add `react-native-web`, which is that item's own decision).

## Sessions and worktrees

- **One session drives the phone at a time** (AGENTS.md → "The owner's phone"). Check `adb reverse --list` first, ask the owner before taking the screen, and never open the release app.
- **Worktrees on 2026-10-11:**
  - `thread/`: the main checkout, behind `main` (see item 6).
  - `thread-reading-motion/`: on a docs branch; it can be removed once that branch is merged.
  - `thread-experiment-suite-review/`: holds the saved plan's branch, committed and pushed.
- Sessions open short-lived sibling worktrees (`thread-<topic>`) for their own branches. Leave any you didn't create alone, and commit before you stop. An uncommitted plan was nearly lost when its session closed (2026-10-11).
- **2026-09-07 lesson (kept):** `git fetch` updates remote-tracking refs, not local branches. Branch from `origin/main`, not from a local `main` that was never fast-forwarded.

## Active plans

Keep this list and `docs/plans/README.md` in sync. The live build order is the pinned Build queue issue #84 (AGENTS.md → Orchestration).

- [**seal-flow**](docs/plans/seal-flow/plan.html) — ✅ shipped v0.14.13 (C3). A single seal button, gesture preference and journal reveal. S01–S05 follow tapestry art and page transitions in #84.
- [**page-transitions**](docs/plans/page-transitions/plan.html) — ✅ shipped v0.14.12 (#104, C3). Slide, tap feedback and swallow loading progress. S01–S05 await their turn in #84.
- **save-merge**: ✅ shipped v0.14.9. Later is now Bookmark (S01–S06, `feat/save-merge`, stacked on `feat/tapestry`); ships in the tapestry release. See `docs/plans/save-merge/OUTCOME.md`.
- [**app-icon**](docs/plans/app-icon/plan.html) — ✅ shipped v0.14.6 (#94, C3). The swallow on linen for the launcher, splash and browser tabs.
- **agent-neutral-orchestration**: 🔨 building, first in the queue. The queue and the orchestration rules move out of Claude's memory into issue #84 and AGENTS.md, so Codex or Antigravity can take over. C2, docs and scripts only.
- **edition-fidelity**: stage A (F1–F5) ✅ shipped in `v0.13.2`. Stage B (F6–F9: Night everywhere, the reader, Memory, Settings) is 📋 queued after match-the-mockup. The gaps are in `docs/plans/edition-fidelity/differences.md`.
- **edition-fidelity-complete**: ✅ shipped `v0.14.2`. S01–S05, each checked Day and Night on AVD `edition`; see `docs/plans/edition-fidelity-complete/OUTCOME.md`.
- **match-the-mockup**: ✅ shipped `v0.14.0`. All 10 slices, C4 final audit (0 HIGH, 3 MEDIUM fixed), and 8/8 emulator reminder checks passed; see `docs/plans/match-the-mockup/OUTCOME.md`.
- **prayer-list**: ✅ shipped in `v0.14.3`. Outcome in `docs/plans/prayer-list/OUTCOME.md`.
- **change-book**: ✅ shipped v0.14.11 (#112). Switch books from a book's Library page or Settings › Change book. C2, S01–S02 on `feat/change-book` (stacked on `feat/save-merge`); gate 1,768 passed, emulator checks passed, TalkBack left for the owner's phone.
- [**tapestry-art**](docs/plans/tapestry-art/plan.html): ✅ shipped v0.14.8 (C4, S01–S14). Each book weaves into a tapestry with linen for days away, optional verse pictures and Library › Tapestries. Phone speed and TalkBack checks skipped by the owner; follow-ups in `docs/plans/tapestry-art/OUTCOME.md`.
- **prayer-repeat**: ✅ shipped v0.14.7 (#110). Prayer points repeat on chosen weekdays. C4 (V17 adds a `weekdays` column).
- [**memory-reminders**](docs/plans/memory-reminders/plan.html): ✅ shipped v0.14.14 (#118, C4). One quiet notification when waiting memory cards are ready, and the daily reminder covers ready cards. S01–S05 on `feat/memory-reminders` (stacked on `feat/seal-flow`); emulator checklist 13/13, item 13 after a fix. Owner phone checks and follow-ups #125, #126 in `docs/plans/memory-reminders/OUTCOME.md`.
- [**end-of-book**](docs/plans/end-of-book/plan.html): ✅ shipped v0.14.16 (#96, C3). Finishing a book asks what to read next and waits; quick picks with reasons; a simpler closing screen. See `docs/plans/end-of-book/OUTCOME.md`.
- [**study-notes**](docs/plans/study-notes/plan.html): 📋 queued after small-bugs (C3, approved 2026-12-28). A verse tap shows its study note, which follows your scrolling; note marks; one Reading options sheet; Library chapters too.
- **interface-audit**: ✅ shipped `v0.13.0`, with the seal crash fixed in `v0.13.1`.
- **reading-screen-and-motion** — ✅ built (C4). Waves 1–2 in `v0.12.0`; waves 3–4 on `main`, unreleased. Open: next actions 1 and 3.
- **experiment-suite-review** — ❄️ superseded by match-the-mockup.
- **bibleproject-book-videos** — ✅ shipped `v0.11.0`. Open: restore from file on a device (unit-tested).
- **whats-new** — ✅ shipped `v0.10.0`.
- **recall-settings** — ✅ shipped `v0.9.0`. Open: device checks (next action 5).
- **recall-cloze-ladder** — ✅ shipped `v0.8.0`. Open: device checks (next action 5).
- **seal-affordance** — ✅ shipped `v0.8.0`. Open: device checks (next action 5).
- **knot-opener-icon** — ✅ shipped `v0.7.0`. Open: device checks (next action 5).
- **arrival-zone-progress-display** — ✅ shipped `v0.7.0`. E11/E12 are queued behind the lab's existing phases.
- **knot-declutter** — ✅ shipped `v0.6.1`.
- **one-blue-thread-rebrand** — ✅ shipped `v0.6.0`. Open: cultural review (next action 8).
- **app-quality-foundations** — ✅ shipped `v0.5.0`. Open: device matrix (next action 5).

## History (kept for reference)

**The app opens again (2026-09-06).** `v0.4.0` through `v0.5.1` froze on the launch screen. `cueTerms` re-normalised each verse once per dictionary candidate inside `Flow`'s render. Fixed in `v0.6.0`: 6222 ms became 35 ms. The same function was again the cause of the 13 s launch fixed in `v0.12.0`, where it now uses pre-normalised aliases. See `JOURNAL.md`.

**Verification (Tyndale release).** `npm run check:tyndale` verifies 17,477 study resources and 6,010 dictionary articles. The compressed Android export is 10.4 MiB.

# Study notes while reading progress

Format: `SNN status | files N | focused result | suite result | types result | gap …`

Approved by the owner 2026-12-28, with one request: plenty of mockup pictures for the checker (`plates/`, 42).

## Queue check before S01 (2026-12-28, orchestrator, on main f1ad0f5)
- small-bugs shipped as the Queue fit assumed: `src/ui/SwitchRow.tsx` exists; SheetHost wraps its children in `PaneFocus.Provider value={outer && !covered}`; Flow's passage/journal providers read `hostFocusable`; `ScriptureZone` verse numbers have `numberOfLines={1}` + `adjustsFontSizeToFit`.
- Also landed since the plan: BookPicker reads `usePaneFocusable` and its search box gets `editable={focusable}` (Android ignores `focusable` on TextInput and ScrollView, small-bugs D10; #137 is the scroller's leftover Tab stop). A docked layer that isn't `covered` keeps all of these focusable, as S01 needs.
- crew-rulebook merged: rules now in `AGENTS.md` + `docs/agents/`; ROADMAP.md is gone and STATUS.md is "Needs the owner" only, so this plan's STATUS line was dropped at the merge (its row stays in docs/plans/README.md).
- 🟡 S01, S02 and S05 get a fresh read-only proofreader before their checker (docs/agents/orchestrator.md → Risky slices).

## S01 built (builder, 2026-12-28)
S01 built | files 8 | focused 236 pass | suite 2196 pass | types clean | gap: touch pass-through, docked layout, kept place, TalkBack and A01–A13 are device-only | departures: no verse quote in the sheet (plates show none); coveredBottom = full sheet height (safe upper bound) | turns used: 45 (approx)
S01 fix F1 (builder) | files 5 (+ src/flow/readingProgress.ts, test/readingProgress.test.ts) | spacer + coveredBottom kept while the sheet is open in any form; worklet decides via pure `readingEndReached`, null while `studyBlocked` (full page) | LOW fixed: end-in-view check re-runs when Read is active again | focused 356 pass | suite 2200 pass | types clean | gap: device only
S01 device fixes (builder) | files +Page.tsx, EditionRoot.tsx, readingProgress.ts | 1 `noteBody` drops leading own-range ref | 3 heading repeat dropped, Back accent via `backAccent` | 4 end check uses JS mirrors, re-runs on content size + next frame | 6 ribbon hidden while docked | 5 NOT fixed (D3) | focused 366, suite 2210, types clean
- D1: note type already 16/26 ink = mockup `.nt p`; the plate/app gap is 390 vs 411 dp width (pitch 26 dp both). Held in a contract.
- D2: A13 "PHARISEES" caption kept dropped: shared ArticleBody, pinned by edition-fidelity-complete S04. Plate conflict for final review.
- D3: Tab can't leave Read's scroller: RN ReactScrollView.focusSearch (enableCustomFocusSearchOnClippedElementsAndroid on) swaps any next focus outside the scroller for a clipped child inside it; imperative focus flag off. Likely pre-existing (tabs unreachable too). Needs an owner call: page unfocusable while docked (costs TalkBack, since controls tie accessible to focusable), or a native flag.
- Orchestrator: D1 accepted (16/26 ink matches the mockup; the gap I saw came from the plate's 390 dp width). D2 accepted for final review. D3: pre-existing app-wide, filed as https://github.com/sbrn3/one-blue-thread/issues/152; not held in S01. The recheck tries arrow keys too. A06 (dictionary "the"/"Jesus") deferred to S04.
S01 recheck (65816a1, emulator) | items 1–4, 6 PASS; 5 informational (#152) | S01 closed.
- Orchestrator viewed A01, A12 and A04 beside their plates. They match in layout, order, wording and colour. The article and note type look smaller only because the plate is 390 dp wide (D1). The article body is the shared ArticleBody, which S01 didn't change.
- LOW (logged): TalkBack can focus the seal and verses 51–54 behind the docked sheet; it scrolls them into view when focused, so the end then genuinely shows.
- Not tested: a tab switch while docked (the tabs are hidden behind the sheet now; only a notification tap could do it).

## S02 built (builder, 2026-12-28)
S02 built | files 8 (+ readingProgress.ts `sheetCover`, test/readingProgress.test.ts) | per frame UI-thread only; JS once per verse entered + the 180 ms rest | cover = real height low/raised, raised while moving; spacer keeps the tallest | focused 381+ pass | gap: smoothness, fling, TalkBack, B01–B08 device-only | departures: up chevron = `down` rotated; arrows keep focus and announce the reference; low hides arrows | turns used: 40 (approx)
S02 fix F1/F2 (builder) | files +src/flow/followPause.ts, test/followPause.test.ts | F1: pure followPause guards the report and the timer on `on` (set at render and in the effect) | F2: checkEndShown after the sheet settles low | renderHook not used (AGENTS.md: no Testing Library), pure fake-timer tests instead | focused 390, suite 2234, types clean | gap: device only
S02 device fixes (builder) | files +useVerseStudy.ts, test/verseStatus.test.ts | 2b: each verse scrolled to once per opening (`scrolledFor`); Back from a full page keeps the page and `follow.settle()` adopts the line's verse | B06: status keyed to its verse/range (`statusFor`), hidden on any change | 5: settle at drag/momentum end + pause resolves the line from the final offset | focused 399, suite 2243, types clean | gap: device recheck
S02 recheck (6933cbb, emulator) | all items PASS; B01–B08 PASS | S02 closed.
- Orchestrator viewed B01 and B06 beside their plates: they match (stitches and Aa come in S03/S04).
- Phone-check item (outcome): smoothness. On software rendering p90 was 85 ms closed, 121 ms following, 150 ms with drop/raise; only a phone can judge.
- Minor (logged): after Back from a full page, the old raised sheet shows for up to 0.8 s before the note follows.

## S03 built (builder, 2026-12-28)
S03 built | files 12 (+ src/ui/SwitchRow.tsx: optional `detail` caption + `leading` sample) | focused 388 pass | suite 2248 pass | types clean | gap: place hold, strip Aa, TalkBack, C01–C09 device-only | turns used: 35 (approx)
- D1: Reading options is docked (page live to touch/focus) but counts as blocked for the end and the seal (`endBlocked = studyOnFullPage || optionsOpen`); closing re-runs the end checks.
- D2: notes hide via `verse={pickerOpen ? null : contextVerse}`; the follow pauses meanwhile.
- D3: Note marks / Dictionary words rows left for S04 (README). Settings' Reading light row removed.
S03 check (017b42a, emulator) | C01–C03, C05–C09 PASS; C04 FAIL (place hold drifted on text-size changes); strip Aa a11y, Settings ×4 tabs, note hide/return, end/seal blocking, TalkBack PASS | Night SwitchRow contrast concern
S03 fix (b1b90b0) | pure `visibleStripOffset`/`offsetUnderStrip` (40 dp strip); hold original anchor across rapid taps; 1500 ms ceiling → 300 ms quiet; rAF-coalesced `applyHold`; `SwitchRow` `trackOff: p.edge` + Night `thumbOff: p.ink` | suite 2249 pass, types clean
S03 recheck (b1b90b0, emulator) | C04 PASS (v9 locked at y=241, 0 px drift across all 5 size transitions + Artwork ON→OFF→ON); Day switches OK | C07-night FAIL: `thumbOn: p.onAccent` (#142244) blended into navy sheet (#141F3A) | switched Night `thumbOn` to `p.accent` (10.8:1), visual recheck deferred to S04's Night sheet run (`D05` + `C07`).
S03 device fixes (builder) | files 5 (+readingPlace.ts, readingPlace.test.ts) | place hold anchors under RunningTitle (40 dp), keeps original anchor across rapid taps, rAF-coalesces applyHold, 1500 ms ceiling / 300 ms quiet; Night SwitchRow uses edge track + ink/onAccent thumb | focused 379 pass | suite 2249 pass | types clean | gap: device recheck | turns used: 14 (approx)

## S04 built (builder, 2026-12-28)
S04 built | files 9 (+ test/study-cue-cost.test.ts: 2 real cues without "the") | suite 2254 pass (heavy tests rerun solo; `every retired surface` 5.1s vs 5s default) | types clean | gap: D01–D05, C03, C07 Night thumbOn, 2/3-digit Psalm 119, largest text, restart persistence, deferred A06 device-only | turns used: 18 (approx)
S04 check (16e9e94, emulator) | 9/9 PASS (D01–D05, updated C03, deferred C07-night thumbOn, deferred A06 no "Beatitudes*, the"); 0 px shift on Note marks off; restart persistence, Psalm 119 2-/3-digit, font_scale 2.0 PASS | S04 closed.
- Orchestrator viewed D01–D05, C03, C07, A06, Psalm 119 101–107 and font_scale 2.0 beside plates: match. Minor observation: gesture pill sits ~2 px below `Reduce motion` caption when scrolled down in Reading options.

## S05 built (builder, 2026-12-28)
S05 built | files 5 | focused 384 pass | suite 2259 pass (101 files) | types clean | gap: browse/history demo, Back order, unsaved-note guard, diagnostics, narrow/tablet/largest, reduce-motion and A01/A03/A07/A12/B01/E01–E07 are device-only | turns used: 22 (approx)
S05 proofreader: CLEAR (0 HIGH/MEDIUM; 2 LOW test-strength gaps tightened in `test/ui-contracts.test.ts`: `log.write` ban + `useVerseStudy` check, full `s.tab === 'library' && !s.dirty` Back guard + `STUDY_VERSE_TOP` fallback).
S05 check Run A (7921d01, emulator) | 8/8 PASS: Romans 8 browse demo + saved note under YOUR NOTES, DraftGuard, Back order (article→note→closed→Library), reading-history (Genesis 2), SQLite events isolation (0 new reading_start/scroll_end; 8 rows unchanged, reading_place untouched), John 4 Library A01/A03/A07/A12/B01, Read regression.
- Minor observation: tapping current chapter ("Where you are reading") from Library search leaves soft keyboard visible over Read (Back closes it).
S05 check Run B (7921d01, emulator) | 7/7 PASS: narrow 360×740 (E01–E03), tablet 800×1100 (E04–E06), largest text 390×844 (E07), reduce motion snaps cleanly | `plate-verdicts.json`: 42/42 PASS | S05 closed.
- Orchestrator viewed Romans 8, DraftGuard, Library John 4 A01/B01, E01, E03, E04, E06, E07 beside plates: match. Phone-check item carried from S02: smoothness on real hardware (software rendering p90 85/121/150 ms).

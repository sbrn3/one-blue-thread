# Execute the seal in Read

Grade: C3. One new persisted preference crosses settings and reading. A held gesture, a retained page pair and a one-shot journal offer cross input, storage, rendering and navigation. Five serial commits, 19 distinct implementation, test and release paths plus routine plan tracking. Estimate 3–5 focused engineering days including emulator checks, excluding queue time and upstream fixes. Approved by the owner on 2026-12-22. Open decisions: none. Implementation pending.

[Open the picture guide](pictures.html#B02) · [Interactive target](mockup.html) · [See the motion](motion.mp4) · [Check definitions](checks.json)

## Requirements

1. As a first-time reader, I want one obvious action after the final verse, so that I know where to press without learning a hidden gesture.
2. As a reader, I want continuous progress, early release and drift cancellation, so that I can safely change my mind before committing.
3. As a reader who finds a hold difficult, I want a remembered two-tap choice under Reading, so that I can confirm deliberately without a daily settings prompt.
4. As a reader using TalkBack, reduced motion, large type or artwork off, I want an equivalent operable route, so that neither the animation nor a precise hold is required.
5. As a reader, I want to know whether my save succeeded and retry a refusal safely, so that one reading has at most one seal even across a double press, backgrounding or the 4 AM change.
6. As a reader, I want the journal to open on the reading I just sealed, so that I see only its new cloth grow in place, including after days away or a part sitting.
7. As a reader, I want to skip, choose, replace or remove a verse detail and recover from a failed choice, so that decoration remains optional and independent of the saved day.
8. As a reader, I want to revisit my passage, headnote and tapestry without restarting the ceremony, so that I can read again and keep existing book-end decisions.
9. As an offline reader, I want existing seals, the current translation and my reading place respected after upgrade, restore, tab changes or a translation switch, so that a stale callback cannot change a different reading.
10. As a reader, I want a quiet daily close with Memory shown only when cards are due, so that I can stop as soon as I see the saved reading.

### Testing decisions

Use Vitest in Node, real reducers, injected clocks and synthetic WEB readings. Use `test/util/testDb.ts` → `openTestDb` (better-sqlite3) with the setup in `test/session.test.ts` and `test/editionJourney.test.ts`. Test preference round trips through the existing meta table, including absent keys and replaced databases. Follow `test/backup.test.ts` for dump/restore. Keep `src/backup/dump.ts` (already includes meta), backup encryption, `src/text/provider.ts` and `src/notify/notifier.ts` unchanged. Retain the existing fake for notifications. No component rendering, personal history or external content.

Test pure input, pose, destination and offer decisions plus source contracts at the native boundary. The `test/ui-contracts.test.ts` assertions for the alternative link, hold target, pre-seal cloth, old journal order and unconditional Memory link are callers. Replace only superseded expectations. Keep `test/appearancePalette.test.ts`, `test/brand-voice.test.ts` and `docs/brand-voice-inventory.json`, `test/fonts.test.ts`, `test/boundaries.test.ts` and `test/workletCallbacks.test.ts` green. Keep new copy inside inventoried screens and the new SVG free of copy. Device-only evidence covers gesture arbitration, focus, live announcements, haptics, layering, type and cadence. Never infer those results from source text.

## Protocol

Use origin/main AGENTS.md, this protocol, one slice and its named files. Check status and last five commits. One fresh builder per S01–04. Inspect the named pictures before edits. The orchestrator owns integration, diff review, gate, commits and stop calls. Use a failing test per seam, minimum change, then repeat. Run the focused tests below, then `npm test` and `npm run typecheck` before every commit. Review from the slice base to a fixed point. Reject outside edits or silent visual departures.

After each visual commit a separate checker uses the queue-assigned emulator only, pinned serial and synthetic data. Match each named picture against its own scenario. Report PASS, FAIL or CANNOT-REPRODUCE per ID, plus at most three paths to contact sheets or captures for orchestrator review. Only PASS closes an item. Keep evidence local. See `pictures.html` for guides and tolerances. Do not substitute prior native screenshots. Log gaps in `PROGRESS.md` (≤80 tokens per entry), update only the card state and NOW in `plan.html`. Return ≤150 tokens. Stop once named callers and seams are covered. Escalate missing dependencies or unexpected owners.

## Standing decisions

- Plan in `docs/seal-flow`. At its turn in the build queue, the orchestrator uses `feat/seal-flow` in a separate `thread-seal-build` worktree from then-current main. Use the serial commit order below. Normal queue authority, CI and verified-head PR rules apply.
- Keep events append-only, writer-stamped times and local dates, additive-only schema and current privacy and import boundaries. No migrations, randomness, new packages, network, permissions, scheduler or backup changes. A protected change stops this plan for regrading.
- This plan supersedes only the old daily controls, pre-seal placement, daily journal hierarchy and handoff. Preserve end-of-book choices, reading floor, reminder behaviour and all art placement and save laws. The owner approved the revised filled button with the two-tap alternative in Settings, the 50 visual references and the overlap decisions below.
- Serial integration and final reconciliation belong to the orchestrator at S05. No parallel worktrees for slices. Record every unverified result as a gap.

## Baseline and dependencies

The planning baseline is `origin/main` at `d8eb59d`, plus an in-progress tapestry inspection at `8ce7587`. Re-read the merged sources before starting. These paths describe expected interfaces, not a request to merge another worker’s branch.

| Predecessor | Integration rule |
| --- | --- |
| Tapestry art, plan `78f22a7` | Build after the journal renderer, replay, choice, optional art and My tapestries are accepted. Its current `ReadyToSeal` and `openCloth` were added for `screen-open`. B02 replaces only that pre-seal presentation. Retain historical projection and all other tapestry tests and fixtures. |
| Page transitions, plan `bca9572` and icon `a469489` | Reuse the shipped swallow poses, seam and paired 570 ms page motion. There is no launch change. Check their final exports before S02. Do not import HTML, copy a second bird asset or add another navigator. |
| Save merge, plan `bff0849` and [end screens draft](https://github.com/sbrn3/one-blue-thread/issues/96) | Retain the landed bookmark and book-end promotion flow. Reconcile S04 with the current daily close. If the draft lands first, use the existing due-count plumbing. Otherwise implement only the daily rows described here. Do not bring across unrelated book-end work. |

### Picture contract

Open `pictures.html#B02` locally. Select a frame to see the highlighted bounds, logical measurements and full PNG. Use the slider for successive frames. The film has explanatory pauses. Implement the timing below, not the film’s lead-in. PNGs and film are reference material only. Native rendering uses the live palette, fonts and data. The study’s desktop desk, watch button, sample note form and reset never ship. The study’s nonfunctional ribbon represents the existing working tab bar.

Reproduce with bundled WEB, James 3 in one sitting, 15 Dec 2026 at 6:52 am local, two earlier full James chapters on the preceding two days at dawn, no intervening gap, no other marks or due cards. Force Day for the reading paper while preserving the woven light. Use the tapestry fixture pattern and synthetic DB, including a real current reading identity. Use that setting only in dev. At fresh success expect 3/5. Use the exact James 3:4, 3:5, 3:7 and 3:12 offers only when eligible. A crop is a placement preview. Never force four choices or invent verses to match a plate. Flag differing eligibility for reconciliation. D11 alone uses three due cards.

## Slices

Commit in order. Each S01–04 action is usable before the next. S05 is the final acceptance checkpoint.

## S01 — Choose how to seal once

Depends: merged baseline. Worker: slice-builder. Commit `feat(read): remember the seal gesture in Reading settings`.

**Outcome.** Set Hold or Two taps in Settings. The passage has one daily action. The existing drawing can remain until S02.

**Demo.** Reading → Seal gesture → Two taps → close → reopen the app → tap the action → Cancel → tap twice. Expect one seal. Return to Hold and verify a direct activation with reduction.

**Pictures.** [A01–A07](pictures.html#A01). Match the row, options, text, stable target and error. S02 owns the final flight and face. The settings illustration shows the relevant rows only. Keep the native sheet, surrounding groups and row icons.

### Files

- `src/ui/sealGesture.ts` — NEW. Define `SealGesture = 'hold' | 'two'`, `readSealGesture(db)`, `writeSealGesture(db,next)` and pure `sealAction(preference,direct,armed)`. Use `meta.get/set` with `reading_seal_gesture`. Missing or unknown → hold. Handle read failure safely. Report write failure without changing the active value. No new table or day event.
- `src/ui/Appearance.tsx` — MODIFY `AppearanceValue`, defaults and provider memo. Expose the preference and a success-returning setter. Save before publishing. Re-read on DB replacement or restore remount. Leave the appearance pickers and motion precedence intact.
- `src/state/navigation.ts` — MODIFY `SETTINGS_PAGES` with `sealGesture`. Use the existing open, Back and return-focus route.
- `src/knot/MoreSection.tsx` — MODIFY `SETTINGS_TITLE`, `SETTINGS_ICON` (check), `SettingsIndex` and `SettingsPageBody`. Insert the ruled row after length, showing Hold or Two taps. Use `ChoiceChip`, a wrapping hint, selected semantics and a live error inside this inventoried file. Save on choice. Do not trigger translation or sitting reload.
- `src/flow/SealZone.tsx` — MODIFY `SealZone`. Remove the daily alternative link. In explicit two-tap mode the first tap arms, the next calls the shared guarded submit. Reserve space under the button for Cancel, hidden and unfocusable when idle. Reset on refusal, identity, blur, settings, screen change and unmount. In default mode TalkBack, keyboard activation and reduced motion need no timed hold. Explicit Two taps retains confirmation. Never attach hold and tap submission to the same pointer sequence.
- `test/sealGesture.test.ts` — NEW. Exercise the real meta read/write and pure route matrix including restart, missing key, invalid value, throw, replacement DB, arming, cancellation and the settings reducer round-trip with focus restored to the new row.
- `src/flow/Flow.tsx` — MODIFY the SealZone call to pass the active reading identity and visibility. Clear the pending state on tab loss, settings entry, replacement DB, day or reading change. Reuse the shell’s actual settings visibility if supplied, or the opening callback to invalidate the pending action.
- `test/ui-contracts.test.ts` — MODIFY link and access checks. Assert no alternative link, selected choice, one labelled target, guarded confirmation and no retired `sealMode` experiment.

### Verify

`npx vitest run test/sealGesture.test.ts test/navigation.test.ts test/ui-contracts.test.ts test/backup.test.ts`. Force a failed preference write in a local fixture. Check that the prior option remains selected. Check explicit confirmation under reduction. Gate per protocol. Stories 3–5, 9. Stop if this needs schema work or reloading the reading. Gap until emulator focus and real restart are checked. Rollback by reverting S01, leaving an inert optional meta key.

## S02 — Hold the button and follow the swallow

Depends: S01 and the landed swallow drawing. Worker: slice-builder-hard. 🟡 Gesture arbitration and an animated SVG must share a clock without moving the target. Commit `feat(read): draw the thread above one seal action`.

**Outcome.** The reader sees one obvious action, can release safely and gets honest feedback if the save fails.

**Demo.** Reach James 3:18. Cancel at 600 ms, drag more than 20 pt, try a refused save, then hold for 1,200 ms. Expect one successful commit. Check a short sitting which fits without scrolling and repeat with artwork off.

**Pictures.** [B01–B11](pictures.html#B02), [E01–E04](pictures.html#E01), E06, E09, E12 and the finished controls in A04–06. Evaluate B01 with the eligibility flag forced off. B10 is observable only with a delayed save.

### Current surface and target

| Area | Current native source | Build target |
| --- | --- | --- |
| Text | `SealZone.styles.pillLabel`, Schibsted Grotesk 14/700. Scripture uses Newsreader 23/33. | Action 16/600, pressed scale .982. The final verse keeps its measure, credit and styling. |
| Space | 84 pt row, 48 pt outlined pill, 24 pt horizontal padding. | B02 at 390 pt, centred 196 × 51 face, radius 4. Use min height, grow or wrap at large type. Keep 44 pt minimum targets. Reserve feedback clearance above safe inset and ribbon. |
| Paper and ink | `tokens.light.palette` through `useAppearance`, `docs/index.html` editorial type. | Use accent/onAccent, ink, edge, rule, mark and focus. Preserve a visible blue strand on Night. Real palette tokens take priority over exact browser RGB. No shadow or gradient. |
| Drawing | `fellLinePath` across the label. Tapestry branch adds `ReadyToSeal` above. | One illustration above the action. 760 × 267 viewBox, guide (67,224) to (693,224), 2-unit stroke and 4.8-unit endpoints. Scale together to column width up to 560. |
| State and depth | `useHoldGesture`, six pulses, 1,200 ms, drift 20, unwind 220. Inline dismissal. | Preserve timing and disabled explanation. Contact → progress → pending → result. No extra confirmation sheet. Only success may move pages in S03. |

### Files

- `src/flow/Flow.tsx` — MODIFY. Remove pre-seal `openCloth` state, idle load, imports and `ReadyToSeal` mount. Keep `scriptureBottom`, `checkFitsOnScreen`, reading-place guards and dev rehearsal. Pass artwork, active identity and callbacks. A refusal leaves the reading and retry intact.
- `src/flow/DismissalZone.tsx` — MODIFY. Retire the unreferenced `ReadyToSeal` export, imports and exclusive styles. Keep shared art/history helpers, including `loadOpenCloth` for other consumers.
- `src/ui/SwallowFlight.tsx` — MODIFY. Expose the existing wing, tail and thread primitives to the seal. Keep launch and chapter dimensions and milestones unchanged.
- `src/flow/sealFlightMath.ts` — NEW. Pure worklet-safe `sealPose(progress)`. Port `mockup.html` functions `flight`, `track` and `thread`. Clamp t, use the study easing u, x = 253 + 325u, y = 121 − 25sin(πu) + 7sin(2πu). Keep the thread attached to the beak through all poses.
- `src/flow/SealFlight.tsx` — NEW. Presentational, inaccessible SVG driven by the existing shared value. No own timer, state writes per frame or animation with reduction. Remove the drawing slot entirely with artwork off.
- `src/flow/SealZone.tsx` — MODIFY. Use one labelled accessible action spanning art and face. Measure the actual guide for `onLineLayout`. Preserve `useHoldGesture`, `firing` guard, pulse cleanup and scroll unlock on cancellation, background or unmount. Submit only on completion. Disable while pending. Unwind and announce `sealError` on refusal. An interrupted or replaced input cannot submit. Dev rehearsal never writes. No duplicate haptic on a prop change.
- `test/sealFlight.test.ts` — NEW. Assert pose samples, finite endpoints, guide, clamping, dimensions, press scale and 220 ms return. Check centring, 20 pt drift budget and 560 cap.
- `test/ui-contracts.test.ts` — MODIFY. Replace the screen-open mount and old pill assertions with the one visible action and live feedback. Keep guards for a real hold, no early seal, scroll lock, rehearsal, palette and exactly one success signal.

### Verify

`npx vitest run test/sealFlight.test.ts test/ui-contracts.test.ts test/readingProgress.test.ts test/session.test.ts test/workletCallbacks.test.ts`. Preserve existing launch, fell-line utility and artwork tests. Check all named pictures and the real hold, failure, background and retry against a synthetic DB. Gate per protocol. Stories 1–5, 9. Stop if the landed drawing cannot be shared without changing launch or altering the gesture recognizer for reset. Gap until frame cadence and tactile feedback are observed. Rollback by reverting S02 with its contracts, retaining S01.

## S03 — Open the saved journal inside Read

Depends: S02 and the landed paired page slide and tapestry renderer. Worker: slice-builder-hard. 🟡 The save, two pages, replay and modal can finish out of order. Commit `feat(read): present the committed journal before revealing its cloth`.

**Outcome.** A fresh success opens the journal once. Only the new interval grows. Back returns to the sealed passage and Read again returns to its opening.

**Demo.** Hold through success. At the midpoint both pages share one edge. After arrival the third band grows. Skip, go Back, reopen, read again. Repeat with a tab switch during the slide, reduction mid-reveal, a restored sealed day and a stale save.

**Pictures.** [C01–C07](pictures.html#C01), [D07–D09](pictures.html#D07), E09 and E11. The ribbon remains at y 751 in the 390 × 810 study. Native insets belong outside that content viewport.

### Files

- `src/flow/sealPage.ts` — NEW. Pure transition model for passage, entering, journal and returning. Identify the live attempt by DB identity, logical day, readingId and monotonic visit token. Track a fresh seal id when known, reveal pending, offer pending and return intent. Invalidations bump the token even if the same tab reopens. Ignore stale events and repeated completion. Do not persist view state.
- `src/flow/Flow.tsx` — MODIFY `handleSeal` and the Read host. Keep the single `session.seal(db,log,text,today,{readingId})` call, writer-owned day and successful notifier cancellation. Capture identity before await. Only a matching active `result.ok` opens a fresh journal. Do not drive motion just from `sealedToday` or `justSealedOn`. Already-sealed results and restored days show the settled sealed row, no new success signal. Preserve the runtime error on refusal. Release locks in all branches.
- In the same `Flow`, retain the existing scripture ScrollView, heading, anchors and log guards. Move `DismissalZone` to a separate scroll page under the existing ribbon. Reuse `usePageSlide`, `SlideLayer` and `SlideEdge` with one 570 ms phase. Forward offsets are −Wu and W(1−u), reverse for Back. Freeze the outgoing row height until settle. Keep incoming art on the previous committed bands until visible. No flash of the final cloth. Reduced motion, invalid size or interruption settles without a timer. Disable hidden-page touches, focus and reading events. Clear the one-shot offer on loss of focus, DB, day, reading, competing modal or interruption.
- `src/flow/SealZone.tsx` — MODIFY. Freeze “Reading sealed” on departure. On return show one ruled journal link, never an enabled seal. Preserve taps and accessible route. Keep simulated rehearsal isolated.
- `src/flow/DismissalZone.tsx` — MODIFY. Add a journal header, Back and visible-state prop. Start the existing reveal only for the current committed snapshot once visible. Retain `revealedForRef` keyed to the actual seal. Use `SEAL_REVEAL_MS` 1,650 and the existing 240 ms pause for a real gap. Use a static prior-coverage frame while entering from the renderer’s existing timeline. A missing/error snapshot keeps the sealed fact. Do not show a sample BookCloth there. Retry through `onRetryJournal` only. Stop replay on exit without consuming an unrelated new seal.
- `src/ui/art/Tapestry.tsx` — MODIFY `Tapestry` to support a held incoming frame on the same `ClothCanvas`. Use `runStep`’s `prevSnap` rule before the newest seal interval, including its optional preceding open-gap step. Keep this picture until the reveal’s first active frame. Disable inspection against the final picture meanwhile. On reduction or stale identity settle to the current final snapshot. Preserve the single-surface invariant and non-seal replay.
- `src/ui/EditionRoot.tsx` — MODIFY the existing hardware Back handler. Pass a stable Read back ref like Memory’s. Consult only on the active clean Read tab after any overlay, review, draft or confirmation has priority. Close the top sheet first. Back returns to the sealed row. Read again and Read reselect return to the existing opening/top handlers after transition. No new tab or route stack.
- `test/sealPage.test.ts` — NEW. Feed actual session success/refusal into the pure page model using `openTestDb`. Assert one seal, stale token rejection, identity changes, already sealed, late callbacks, no repeated offer, reduced motion, Back and reopen. Test no drift of the old bands.
- `test/ui-contracts.test.ts` — MODIFY placement and success contracts. Pin a single retained Read tree, journal-ready gating, tab guards, inert hidden page, Back ownership, no second notifier call or write.

### Verify

`npx vitest run test/sealPage.test.ts test/session.test.ts test/tapestryReplay.test.ts test/readingPlace.test.ts test/ui-contracts.test.ts test/pageMotion.test.ts`. Gate per protocol. Stories 5–9. Check reversal, rotation, interruption, stale date and one newly revealed interval. Stop if prior coverage is unavailable from the landed timeline or the shell lacks the paired transition. Reconcile its real API before expanding scope. Gap until focus order and frame recording are checked. Rollback by reverting S03, restoring inline dismissal.

## S04 — Leave the reading sealed, with or without a verse

Depends: S03 and the merged tapestry picker and collection. Worker: slice-builder. Commit `feat(read): keep the verse optional and simplify the daily close`.

**Outcome.** The reader may stop, keep a verse in the cloth, change it later or return to the passage. No task blocks the end of the day.

**Demo.** Skip the first invitation, reopen from the caption, add the ship, replace it with the songbird, remove it and return. Force a choice failure and retry. Read again and replay. Confirm the seal count never changes. Repeat on a book-ending day.

**Pictures.** [D01–D06](pictures.html#D01), D09–D11, E05, E07–08, E10–11, E13–14. D01 is the one automatic offer, D04 a deliberate reopen. D11 illustrates a positive count only.

### Files

- `src/flow/sealPage.ts` — MODIFY. Add pure `offerDecision` (wait, consume, show) and ordinary-day action visibility. Require the same generation, active settled journal, ready pick state, artwork, legal choices, fresh unconsumed result and completed reveal or reduced motion. Consume on exit, conflict, no art, no match, stale or failed snapshot. Never let a replay completion satisfy a fresh offer.
- `src/flow/Flow.tsx` — MODIFY `FlowProps`, `handleSeal`, `pickGeneration` and journal props. Pass the existing badge as optional `dueCount`. Drop daily `handleLearn` and `onLearn` only when unused. Retain `handleSavePick` revalidation, the committed seal’s book and range, current translation, picker generation and collection route. Clear any pending invitation before opening another sheet or leaving Read.
- `src/ui/EditionRoot.tsx` — MODIFY `EditionShell`. Pass the same `badge` as the ribbon, via `dueCount={badge}`. Use the existing Memory selection callback, no new query. Retain Library return links.
- `src/flow/DismissalZone.tsx` — MODIFY the existing journal, offer effect and picker. Use the renderer completion callback for the current seal, never a second timeout. Header, saved date/time, heading, cloth, small confirmation/count and caption are in that order. Render one illustrated sheet with real, eligible crops and exact excerpts. First offer provides Skip, current selection provides Remove. Outside dismissal keeps any choice. Keep existing retry on write failure with the sheet open. Update the cloth and caption only on committed pick results. A failed journal read shows D09, never the seal action. Keep existing artwork inspection for details and repairs.
- In the same component keep pause, resume and stop controls accessible. No eligible art → no automatic sheet or dead invitation. Artwork off hides art-specific actions and leaves a working text confirmation. Daily rows are headnote when eligible, My tapestries when available, positive due count with singular/plural, then Read again. Retain partial-range and pending facts. Remove the daily Learn a passage row and unconditional Go to Memory. Preserve next-book selection, promotion, contents and terminal actions on book-ending days. No new dismissal requirement.
- `test/sealPage.test.ts` — MODIFY. Exercise one-shot offers, pause, completion from replay, skip and reopen, zero eligible choices, suppression by competing sheets, translated/partial readings, interrupted saves and stale callbacks. Verify memory counts undefined, 0, 1 and 3. Run a real `savePick` sequence with the test DB and assert no second seal.
- `test/ui-contracts.test.ts` — MODIFY daily row assertions and `onLearn` coverage, keeping separate book-end contracts. Pin one sheet host, heading, chooser order, due badge, retry target and Read again last on ordinary days.

### Verify

`npx vitest run test/sealPage.test.ts test/tapestryPick.test.ts test/tapestryReplay.test.ts test/dismissalReadiness.test.ts test/headnote.test.ts test/ui-contracts.test.ts`. Gate per protocol. Stories 4, 6–10. Stop for any conflict with subsequently approved end-screen decisions or a missing collection route. Gap until translations, modal focus and return behaviour are checked. Rollback by reverting S04 without clearing any saved detail.

## S05 — Verify the close and record the release

Depends: S04. Worker: inline, orchestrator with separate checker. Commit `docs(read): record the seal gesture and release notes`.

**Outcome.** The same seal works at the edges of the supported layout and the release describes how to find the setting. This is an acceptance checkpoint, not deferred implementation.

**Demo.** A first-time reader discovers the action at the last verse and sees one new interval. With large text on a narrow screen the last row remains reachable. The tablet stays centred. Settings, journal, reminder cancellation and the saved reading survive the return paths.

**Pictures.** [E01–E14](pictures.html#E01), plus B02, C03, C05, D01 and D03 as anchors. Reconcile the complete A01–E14 ledger from earlier checks. Each of the 50 IDs needs its own result. Compare the content viewport after platform insets. Use 390 × 810 for motion, 360 × 740 and 768 × 1,024 for reduced motion. Also inspect the largest native font scale. Match the fixed face and ribbon geometry within 2 logical points at the same text scale. Compare landmarks within one recorded frame after the actual save callback. Allow layout reflow, never clipping.

### Files

- `docs/CONTEXT.md` — MODIFY “The seal” definition. Replace the old outlined pill description with the button, retained progress line, preference and committed journal. Do not change the unravel.
- `src/whatsNew/index.ts` — MODIFY `RELEASES` for the actual assigned tag, newest first, 1–3 operational lines of ≤120 characters. Mention the hold, Settings → Reading → Seal gesture, and the optional verse. Do not reserve a version during planning.

### Verify

Run `npx vitest run test/whatsNew.test.ts test/editionJourney.test.ts test/brand-voice.test.ts test/appearancePalette.test.ts test/boundaries.test.ts`, the full gate and CI on the reviewed head. Reconcile `checks.json`, file counts, open risks, the owner judgement and deferred evidence. Include the zero-data upgrade, older backup, change of translation, busy double activation, one partial sitting, one gap, end of book and day turnover in the test review. No personal data. Check actual reduced motion in both the OS and app. A genuine accessibility or rendering failure returns to its owning slice. Record pass, fail or cannot reproduce with local evidence. Redraw How it works from the merged behaviour only once verified and mark Built with date. Stories 1–10. Never convert an unobserved behaviour to a pass. Rollback by reverting S05 and withholding release, or reverse S04 through S01 for a full product rollback. Leave existing events and picks intact.

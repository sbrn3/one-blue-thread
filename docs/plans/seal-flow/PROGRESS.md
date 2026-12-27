# The seal in Read

Approved by the owner on 2026-12-22. All five implementation slices await their turn in [the build queue](https://github.com/sbrn3/one-blue-thread/issues/84).

S01 planned | files 8 | focused pending | suite pending | types pending | gap settings and activation unverified

S02 planned | files 8 | focused pending | suite pending | types pending | gap flight and retry unverified

S03 planned | files 8 | focused pending | suite pending | types pending | gap page handoff unverified

S04 planned | files 6 | focused pending | suite pending | types pending | gap journal choices unverified

S05 planned | files 2 | focused pending | suite pending | types pending | gap visual comparison and owner judgement unverified

## Picture results

Native verification only. The browser renders are the comparison targets. Each named checker records PASS, FAIL or CANNOT-REPRODUCE and a local evidence reference. For two slices record both results in order. At S05 check the complete set again for regressions. No personal data or emulator images in Git.

| Picture | Slice | State | Result | Evidence |
| --- | --- | --- | --- | --- |
| [A01](pictures.html#A01) | undefined | Where the choice lives | Pending | — |
| [A02](pictures.html#A02) | undefined | Hold by default | Pending | — |
| [A03](pictures.html#A03) | undefined | Two taps selected | Pending | — |
| [A04](pictures.html#A04) | S01 / S02 | First tap available | Pending | — |
| [A05](pictures.html#A05) | S01 / S02 | Second tap pending | Pending | — |
| [A06](pictures.html#A06) | S01 / S02 | Direct activation | Pending | — |
| [A07](pictures.html#A07) | undefined | Preference write fails | Pending | — |
| [B01](pictures.html#B01) | undefined | Before the last verse | Pending | — |
| [B02](pictures.html#B02) | undefined | Ready to seal | Pending | — |
| [B03](pictures.html#B03) | undefined | Contact · 60 ms | Pending | — |
| [B04](pictures.html#B04) | undefined | Quarter hold · 300 ms | Pending | — |
| [B05](pictures.html#B05) | undefined | Half hold · 600 ms | Pending | — |
| [B06](pictures.html#B06) | undefined | Three quarters · 900 ms | Pending | — |
| [B07](pictures.html#B07) | undefined | Last instant · 1,199 ms | Pending | — |
| [B08](pictures.html#B08) | undefined | Release · 110 ms later | Pending | — |
| [B09](pictures.html#B09) | undefined | Ready to retry | Pending | — |
| [B10](pictures.html#B10) | undefined | Saving the reading | Pending | — |
| [B11](pictures.html#B11) | undefined | Save refused | Pending | — |
| [C01](pictures.html#C01) | undefined | Commit · 0 ms | Pending | — |
| [C02](pictures.html#C02) | undefined | Slide · 143 ms | Pending | — |
| [C03](pictures.html#C03) | undefined | Slide · 285 ms | Pending | — |
| [C04](pictures.html#C04) | undefined | Slide · 428 ms | Pending | — |
| [C05](pictures.html#C05) | undefined | Slide ends · 570 ms | Pending | — |
| [C06](pictures.html#C06) | undefined | New band · 825 ms | Pending | — |
| [C07](pictures.html#C07) | undefined | New band · 1,649 ms | Pending | — |
| [D01](pictures.html#D01) | undefined | One optional invitation | Pending | — |
| [D02](pictures.html#D02) | undefined | Skipped or removed | Pending | — |
| [D03](pictures.html#D03) | undefined | James 3:4 · Sailing ship | Pending | — |
| [D04](pictures.html#D04) | undefined | Changing a choice | Pending | — |
| [D05](pictures.html#D05) | undefined | James 3:7 · Songbird | Pending | — |
| [D06](pictures.html#D06) | undefined | Paused replay | Pending | — |
| [D07](pictures.html#D07) | S03 | Back to the passage | Pending | — |
| [D08](pictures.html#D08) | S03 | Read again | Pending | — |
| [D09](pictures.html#D09) | S03 / S04 | Journal read fails | Pending | — |
| [D10](pictures.html#D10) | undefined | Choice write fails | Pending | — |
| [D11](pictures.html#D11) | undefined | Three cards due | Pending | — |
| [E01](pictures.html#E01) | S02 | Dawn | Pending | — |
| [E02](pictures.html#E02) | S02 | Dusk | Pending | — |
| [E03](pictures.html#E03) | S02 | Night | Pending | — |
| [E04](pictures.html#E04) | S02 | Night · 820 ms | Pending | — |
| [E05](pictures.html#E05) | S04 | Night journal | Pending | — |
| [E06](pictures.html#E06) | S02 | Narrow · large type | Pending | — |
| [E07](pictures.html#E07) | S04 | Narrow · invitation | Pending | — |
| [E08](pictures.html#E08) | S04 | Narrow · chosen verse | Pending | — |
| [E09](pictures.html#E09) | S02 / S03 | Tablet · ready | Pending | — |
| [E10](pictures.html#E10) | S04 | Tablet · invitation | Pending | — |
| [E11](pictures.html#E11) | S03 / S04 | Tablet · saved | Pending | — |
| [E12](pictures.html#E12) | S02 | Artwork off · Read | Pending | — |
| [E13](pictures.html#E13) | S04 | Artwork off · journal | Pending | — |
| [E14](pictures.html#E14) | S04 | Narrow · lower actions | Pending | — |

## Build log
- 2026-12-26 (orchestrator): started in worktree `thread-seal-flow-build`, branch `feat/seal-flow`, stacked on `feat/page-transitions` a7c592a (which carries tapestry, save-merge and change-book), not on main: both predecessors are built but wait on the owner's tapestry review before merging. The plan docs were merged in at b851e8e. Seal-flow's PR merges after page-transitions. The Settings window now uses Android's own slide (page-transitions S03 decision); the swallow poses and seam are in src/ui/flight.ts, SwallowFlight.tsx and PageSlide.tsx (SeamCloth).

### S01 (builder)
- Recipe check vs tree: Settings host (src/knot/Knot.tsx) unchanged by S01; its PageSwap and Android slide already route pages from `reduceSettings`, so the new page needs only SETTINGS_PAGES + MoreSection. Index and page read the preference via `useAppearance()` (Knot untouched). The seal mounts inside DismissalZone's `seal` slot in Flow.
- src/ui/sealGesture.ts: done. Key `reading_seal_gesture`, Hold default.
- src/ui/Appearance.tsx: done. `sealGesture` + `setSealGesture` (save then publish, returns false on failure); re-read on db change.
- src/state/navigation.ts: done (`sealGesture` after `length`).
- src/knot/MoreSection.tsx: done. Row "Seal gesture" (check icon) after Sitting length, detail Hold / Two taps; page = question, two ChoiceChips, mono hint; failed save keeps the prior chip and shows a polite alert.
- src/flow/SealZone.tsx: done. Daily "Use two taps instead" link and its confirm row removed. Face via `sealFace`; tap/a11y-activate via `sealAction`. Two taps: first tap arms ("Confirm seal", accent 2pt edge), second submits; a 44pt Cancel slot is always reserved in Two taps, hidden/unfocusable/untouchable when idle. Disarm on refusal, submit, sealed, identity, visibility, preference change, app leaving the foreground, unmount.
- src/flow/Flow.tsx: done. Passes `identity` = dbId|day|readingId|Settings visit (bumped by the gear and Reminder links) and `visible={active}`.
- test/sealGesture.test.ts: done (18 pass).
- test/ui-contracts.test.ts: done. Replaced the "Use two taps instead" and two-submit-site expectations; added the S01 contract (one labelled target, guarded confirm, reserved Cancel, resets, row order, no sealMode).
- Decisions: Index row keeps the real Reading group (Change book first, Reminder after Seal gesture); A01's mock shows only the relevant rows. Armed face keeps S01's outlined pill with a 2pt accent edge; the filled 196×51 face is S02's. In Hold, a TalkBack/keyboard `activate` on the hold target seals directly (was: opened two taps). Reduced motion + Hold = "Tap to seal" (A06). node_modules is a local junction to thread-page-transitions-build (gitignored), for the gate only.
- Results: focused (sealGesture, navigation, ui-contracts, backup) + brand-voice, boundaries, appearancePalette, fonts, workletCallbacks: 505 pass, 1 todo. typecheck clean. Full suite not run (orchestrator). Gap: emulator focus, real restart, A01–A07 unverified.

### S01 fix round (builder, after a77a17a)
1. Sheets over Read disarm: SealZone `visible = active && !competingSheetOpen && !appearance.pickerOpen && !overlayOpen`. Appearance exposes `pickerOpen`; EditionRoot passes `overlayOpen` (What's new showing) to Flow.
2. Double-touch: `sealAction(..., sinceArmedMs)` returns `ignore` under CONFIRM_GUARD_MS 300; arm time in a ref from Date.now(). Pure tests incl. 3 taps at 0/80/160 ms → armed, no seal.
3. On arm, announceForAccessibility("Confirm seal. Cancel is below."); Cancel returns focus to the face (focusOn, next frame).
4. Idle Cancel slot is a plain 44pt spacer View; Cancel mounts only when armed.
5. GAP (device/platform): Hold + hardware keyboard has no clean route. RN 0.86 View onKeyDown on Android is gated by ReactNativeFeatureFlags.enableKeyEvents (off; native flag) and untyped in ViewPropTypes.d.ts; a Pressable onPress on the hold target would also take touch taps (same pointer sequence). Keyboard-only readers can choose Two taps; TalkBack+keyboard uses the activate action.
6. Save error: one always-mounted polite live region (height 0 when empty); each failure clears it, then sets it after 80 ms so a repeat is said again.
7. Chips: wrapper accessibilityRole="radiogroup", no label; ChoiceChip gains `role` (default button, other callers unchanged), radio → checked state.
8. SettingsIndex reads no context: Knot passes `sealGestureLabel` like lightLabel.
9. Back focus: PageSwap provides `useSwapSettled()` per page serial (slide finished, settled, or one frame after a landing); SettingsIndex moves focus to `settings:<page>` row only once settled. Pinned in ui-contracts. Device recheck needed.
- Skipped by decision (owner final review): an armed face does not expire after scrolling away.
- Results: 10 focused files (sealGesture, navigation, ui-contracts, backup, brand-voice, boundaries, appearancePalette, workletCallbacks, fonts, pageMotion) 582 pass, 1 todo; typecheck clean.

### S01 recheck fix (builder, after 0e7ca6c)
- Back focus: after the swap-settled focus, SettingsIndex says the same `settings:<page>` row once more after BACK_FOCUS_REASSERT_MS (500), only if the route is unchanged; the effect cleanup clears it on unmount (a page opened), close (focus null) or a new route. Pinned in ui-contracts.
- Final phone check (owner's phone, TalkBack on):
  - TalkBack focus after Back lands on the row (emulator: 6/9, header Back first for ~1 s).
  - "Confirm seal. Cancel is below." announcement, and focus on the face after Cancel (CANNOT-REPRODUCE on emulator: adb taps bypass TalkBack).
  - First system Back sometimes ignored on a settings page with TalkBack on (4/9; possibly adb-injection artefact).
  - One unexplained seal while TalkBack was starting (removed by the reset); watch for a seal without a deliberate confirm.

### S01 recheck (0e7ca6c, emulator, orchestrator-verified) — S01 CLOSED
- Double touch PASS (taps 87–164 ms apart stay armed, no seal; a later tap seals once). Sheets disarm PASS (Aa picker, light, translation sheet).
- TalkBack focus after Back: on the row 6 of 9 (recheck-focus.png viewed); TalkBack's window focus races ours. A 500 ms re-assert is committed with this entry, unverified on device — final phone check.
- Plates A01–A07 PASS at a77a17a (side-by-sides viewed). The fixed filled face and the pre-seal presentation without the cloth (A04 plates) belong to S02.

### S02 (builder)
- Recipe check vs tree: `ReadyToSeal` is no longer an export. Tapestry's fidelity pass folded it into DismissalZone's one stage (variant A): the `open` branch with `openCloth`/`readyToSeal`/`now` props, "Ready to seal" and the count, `ready`/`readyCloth` styles. Flow fed it from `openCloth` (idle `loadOpenClothSteps` via `onIdle`), `openNow`, and `sealedFrom` (the open cloth carried into the journal as its handoff ground, with `deferJournalLoad`). The swallow's bird is in src/ui/flight.ts (`swallowPaths`, `billOf`, `mapPoint`) drawn by SwallowFlight.tsx's eight bird nodes.
- src/flow/sealFlightMath.ts: done. `sealPose` (mockup `flight`: u = ease(t), x 253+325u, y 121−25 sin πu + 7 sin 2πu, scale 1.12), `sealTrack` (67–670 on y 224, r 15), `sealThreadPath` (mockup `thread`, revealed, starts at `billOf`), `SEAL_GUIDE` (67→693, stroke 2, ends 4.8), `sealLayout` (art = column ≤ 560, 760:267; face 196 × fontScale, ≤ column − 48, centred), `mixHex`, face/press constants.
- src/ui/SwallowFlight.tsx: done. The eight bird nodes moved into exported `SwallowBird` (same order, same props); SwallowFlight renders it. Launch and chapter sizes, clocks and milestones unchanged.
- src/flow/SealFlight.tsx: done. Inert, TalkBack-hidden SVG: guide, start dot, end ring, thread, `SwallowBird`, from one `useDerivedValue` over the hold's shared progress. No clock, timer or effect. Reading palette (ink/paper/rule/edge), thread `tokens.passage.thread` day/night. Dimmed 0.6 when disabled or saving.
- src/flow/SealZone.tsx: done. Fell line and outlined pill replaced by `{art}{face}` inside the one target (GestureDetector view for Hold, Pressable for tap faces). Face filled accent/onAccent 16/600, min 51, radius 4; pressed scale .982 and accent·84 % ink from a `pressed` shared value set at contact/release. Feedback line always mounted (polite live region, 28 pt room in Hold): session error in `mark`, "Released early…", or the floor note. Hold commit refused (unwind, no submit) if the app left the foreground, Read was covered, or the identity changed since contact. Release, background and unmount free the scroll and stop pulses. Guide Y reported to `onLineLayout`. Armed (Two taps) draws a 2 pt accent ring 5 pt outside the face.
- src/flow/Flow.tsx: done. Removed `openCloth`/`openNow` state, the idle open-cloth load, `onIdle`, `sealedFrom`, `openClothRef`, `journalRef`, the `deferJournalLoad` branch and their imports; no `openCloth`/`readyToSeal`/`now`/`sealedFrom` props passed. `scriptureBottom`, `checkFitsOnScreen`, place guards and rehearsal kept.
- src/flow/DismissalZone.tsx: done. Retired the pre-seal presentation (the tree's form of `ReadyToSeal`): `openCloth`/`readyToSeal`/`now` props, `open`, `openCount`, "Ready to seal", the open count, `ready`/`readyCloth` styles; the stage renders the journal only when sealed. `headingTime = sealedAt`. Kept `sealedFrom`/`handoff`/`before` (journal-side, now unfed by Flow, for S03), `loadOpenCloth(Steps)` in src/log/tapestry.ts, and every history helper.
- test/sealFlight.test.ts: done (15). Pose samples vs the study formula and plate B05's bill, clamping (NaN/∞), finite bird paths, thread starts at the bill and ends at (67, 224), loop 67→670, guide/ends/width, B02 390 → 390 × 137 art + 196 face at x 97, E09 768 → 560 × 197 at x 104, E06 360 @1.28 → 251 at x 55, artwork off collapse, 1200/20/220 timings, .982 press, 84 % mix.
- test/ui-contracts.test.ts: done. Superseded pins replaced (screen-open stage, readyCloth, open-cloth handoff in Flow, deferJournalLoad, live `{error}` → `{feedback}`, useAppearance line, disabled count). New S02 describe (6). tapestryReplay/tapestryReplayMemo: only their pre-seal-cloth lines replaced (replay control, Flow no longer reads the open cloth).
- Headless Edge render of sealPose/sealThreadPath + swallowPaths at 0/.05/.25/.5/.75/.999 matched B02/B03/B05/B07 (scratchpad seal.png, local).
- Decisions (for review): (1) the post-seal journal now loads at once with no open-cloth ground (its only source is gone); until S03 the cloth box may show the BookCloth fallback for the first frames. (2) After a seal the drawing leaves at once; the face fades into "Sealed · day N" as before (S03 owns the sealed row). (3) Disabled face .35 / drawing .6, saving face .62 / drawing .6: approximations of B01/B10's greys. (4) Face width follows the OS font scale, not the app's Aa scripture scale. (5) Armed ring 2 pt, 5 pt outside the face (A05). (6) The whole drawing is the press area (plan), so a touch on it locks the scroll until a 20 pt slip cancels: device check. (7) Thread colour is `passage.thread` day for dawn/day/dusk, night pale blue. (8) An interrupted hold (background, covered, new identity) at 1,200 ms unwinds without the "Released early" line. (9) Hold + hardware keyboard gap from S01 unchanged.
- Results: focused command 255 pass, 1 todo; brand-voice, boundaries, tapestryReplay, tapestryReplayMemo, flight, fellLine, tapestrySealHandoff, appearancePalette, fonts, sealGesture 286 pass; typecheck clean. Full suite not run (orchestrator).
- Gap: emulator unverified. Device items: B01–B11, E01–E04, E06, E09, E12, A04–A06; scroll arbitration on the drawing; frame cadence; pulses/success haptic once; one TalkBack target; scroll free after backgrounding mid-hold; B11 with a forced refusal; B10 with a delayed save; journal cloth box just after the seal.

### S02 fix round (builder, after 6dc8df8)
- B10: the face's dim moved into the worklet: `faceOpacity(sealFade, busy && !sealed, canSeal || sealed)` = (1 − fade) × .62 saving / .35 disabled / 1. Cause: the animated opacity overrode the static `busy`/`disabled` styles (now removed). Tested.
- B01: the disabled face reads "Hold to seal" (or Tap to seal); "Read to the end to seal" is gone. The floor line stays.
- E09: the drawing sits in a centred wrapper (`styles.art`, alignSelf center, column width ≤ 560). Logged, out of scope: on the tablet the passage itself still runs full width.
- Pressed look after the background: `pressed` resets in `unwind()` and whenever AppState returns to active.
- 1: the journal load waits one painted frame on a fresh seal: `deferJournalLoad({ handoff: justSealedOn === today, loaded: journalRef.current !== null })` → `afterFirstFrame(load)`. Pinned.
- 2: with nothing handed off, the cloth slot is empty while `journal === null` (never the sample BookCloth). Pinned.
- 3: `holdOutcome(elapsed, interrupted)`. Under HOLD_SLIP_MS 150 the hold unwinds silently with no hold_cancel. A drift after 150 ms still counts as a release (the recogniser doesn't say which, and it stays unchanged). Tested.
- 4: when Hold seals on one tap (reduced motion, TalkBack), the drawing is rendered outside the Pressable, with pointerEvents none. Pinned.
- 5: SealFlight takes only `progress` and `width`; its dim is SealZone's wrapper; `SwallowBird` is memoised. Pinned.
- 6: covered by B10.
- 7: an effect on `face`: if it leaves 'hold' with a finger down, it unwinds and releases, with no line and no log. Pinned.
- 8: `onLineLayout(zoneY + rowY + guide)`. rowY is measured, so it includes the 10 pt top padding. With artwork off, it uses the measured face height / 2. Pinned.
- 9: a refusal at 1.2 s, or a background during a hold, shows "Nothing was sealed." and logs no hold_cancel (`interrupted` ref). Tested.
- 10: the [identity, visible, sealGesture] effect also clears `cancelled`. Pinned.
- Results: focused command 259 pass, 1 todo; brand-voice, boundaries, tapestryReplay, tapestryReplayMemo, tapestrySealHandoff, flight, sealGesture, appearancePalette 250 pass; typecheck clean. Device recheck pending: B10, B01, E09, return from the background mid-hold, scroll over the drawing (silent), the journal's first frame after a seal.

### S02 recheck fix (builder, after 7a67594)
- A (background mid-hold, round 2). (1) The cancel path reads `AppState.currentState` when the cancel reaches JS. If the app is away, the hold counts as cut off: "Nothing was sealed." and no hold_cancel. Android's ACTION_CANCEL can arrive before the AppState event. (2) Every AppState change writes the idle frame directly: `cancelAnimation(progress)`, `progress = 0` (unless a seal is in flight or made) and `pressed = 0`, with no withTiming. Fallback applied together with (2), since neither is device-verified: on return to active after a cut-off hold, `paintKey` bumps once and the face and drawing remount, which also forces the repaint. Pinned in ui-contracts.
- B (scroll on the line): HOLD_SLIP_MS is now 300 (progress < 0.25). Any end of a hold before then is silent: no message, no hold_cancel. A release after that keeps the message. Pure tests updated.
- The seal-moment freeze is untouched.
- Results: focused command 259 pass, 1 todo; brand-voice and boundaries 7 pass; typecheck clean. Device recheck pending for A (2 runs) and B (fast swipes on the line).
- Seal-moment stall (orchestrator, bisected in thread-main-check/.device/seal-timing.md): release → journal median 1.00 s at 8398df1 (pre-S02) vs 1.15 s at 7a67594; longest static stretch 1.11 s vs 1.43 s. Not caused by the pick weave (skipping it changed nothing). It is session.seal's commit plus the sealed render, pre-existing; S02 adds ~0.3 s within the spread. Deferred to S03, which owns the seal → journal step: time the await vs the render there.

### S02 recheck 2 fix (builder, after f402506; smallest fallback)
- A1: the AppState listener sets `wentAway` and counts `awayCount` whenever the state leaves active. On every return to active it bumps `paintKey` without checking whether a hold was running, so the face and the drawing remount. The `cutOff` ref is removed.
- A2: onCancel takes its inputs at once (elapsed time, interrupted, awayCount) and decides HOLD_VERDICT_MS (400 ms) later. If the app left the foreground in that window, or is away when the timer fires, the outcome is 'interrupted': "Nothing was sealed.", no hold_cancel. Otherwise holdOutcome decides as before. The timer is cleared on a new press and on unmount. Consequence: a real early release shows its line and logs hold_cancel 400 ms after the finger lifts. The thread and label still come back at once.
- Pins and pure test (`holdVerdict`) updated. Focused command 260 pass, 1 todo; brand-voice and boundaries 7 pass; typecheck clean. If A still fails on the device, it ships as a logged gap.

### S02 recheck 3 (95e707e, emulator, orchestrator-verified) — S02 CLOSED
- Background mid-hold, then return PASS 3/3 (s02r3-A-background-return.png viewed): face and swallow idle within ~0.4 s of return, "Nothing was sealed.", no hold_cancel, no seal. Early release, full hold (one seal each, journal opens), background while idle: PASS.
- Plates: B01–B09, B11, E01–E04, E06, E12, A04–A06 PASS; B10 and E09 PASS at 7a67594. The passage running full width on a tablet (E09) predates S02 — logged, not fixed.
- Deferred to S03: the seal-moment stall (pre-existing; see above). Final phone check: B08's one-frame label lag; the "Released early" line surviving a background while idle; Hold with a hardware keyboard (S01 gap); SurfaceMountingManager bursts (~20) about 1 s after each seal as the journal opens.

### S03 (builder)
- Recipe check vs tree: Flow mounts SealZone inside DismissalZone's `seal` slot (variant A remount on seal); the journal renders inline below the passage on any sealed day. `usePageSlide`/`SlideLayer`/`SlidePane` (src/ui/PageSlide.tsx) are the shipped pair; a nested `SlideLayer ribbon={false}` draws the seam only. `session.seal` has no real await: one synchronous `db.tx`, then `set()`. Tapestry's seal reveal without `before` already uses `stepWeave(...).prev` at `sealStart`; that is the held prior frame. Back: EditionRoot's BackHandler consults Memory/Library refs; Read gets the same.
- Plates viewed: C01–C07, D07–D09, E11.
- src/ui/art/Tapestry.tsx: done. `holdBefore` prop: while set (and on the one render before a seal reveal's first step) the one ClothCanvas shows the held frame, `before` when given (built if not cached) else `stepWeave(timeline, sealStart(timeline)).prev`; recorded before the final picture; nothing inspectable and no onClothDrawn meanwhile. Reduced motion ignores it. Non-seal replay unchanged.
- src/flow/DismissalZone.tsx: done. `seal` slot removed (SealZone moved to Flow's passage page). New `onBack` (PageHeader "Reading journal", Back "Back to the reading", replay control at right), `titleRef`, `visible`, `prior`. The seal reveal starts only when visible, once per seal (`revealedForRef`); hidden mid-run it stops. `before` = handoff ?? prior (holdDetails + pickState.priorDetails). Missing/error snapshot: no BookCloth.
- src/flow/SealZone.tsx: done. `frozen` (sealed while its journal slides in): the finished drawing over an inert "Reading sealed" face, same row height (feedback line and Two-taps spacer kept), no fade, scroll freed. `onOpenJournal` (sealed, settled): one ruled link "✓ Reading sealed ›" (D07), role button, hint "Opens the reading journal", `linkRef` for return focus. Without it (rehearsal) the old fade to "Sealed · day N". `onSeal` may resolve 'already': no success haptic, no unwind.
- src/flow/sealPage.ts: done. `reduceSealPage` (live/begin/result/settled/open/back/interrupt/revealed/offerConsumed), `sealPageKey`, `sealRowFrozen`, `journalVisible`, `holdsPriorBands`, `priorCoverage` (the cloth before the day's seal: earlier seals, open tail of days away to that day).
- src/flow/Flow.tsx: done. Moved: SealZone out of DismissalZone's `seal` slot into the passage page's `sealStage`; DismissalZone into the journal page's own ScrollView; RunningTitle into the passage page (top 0). New: page model in a ref (live synced in render), nested `usePageSlide(pageKey, ['passage','journal'], active, entering, outer SlideMoving)` + `SlideLayer ribbon={false}`/`SlidePane`s (inert when hidden); settle from the slide's moving flag; interrupt on tab loss, sheets, What's new, background; `backRef`; Read again / reselect leave the journal then scroll once landed; focus to the journal title / sealed link. handleSeal: begin → one `session.seal` → result by token; 'already' → no haptic. Journal load on a fresh seal waits `afterDrawnFrame` (after the slide's start) and adds `priorCoverage`. `handlePickOfferConsumed` removed (consumeOffer).
- src/ui/EditionRoot.tsx: done. `readBack` ref, consulted on a clean Read tab (not locked/dirty/confirm/review/sheet) before Memory/Library; passed as Flow `backRef`.
- test/sealPage.test.ts: done (18). Real session seal/refusal/already-sealed through the model (openTestDb), double begin, stale day/reading/db result, repeated result, old slide completion, foreign reveal, interrupt, reduced-motion landing, Back/reopen (no second reveal or offer), Read again, new day; `priorCoverage` vs the reveal: plates' James 3 (bands 1–2 unchanged, only 3 rises), part sitting (first part's ids and light kept, line stays right of the cut), days away (open in prior, mended after), bare warp, no seal.
- test/ui-contracts.test.ts: superseded variant-A pins replaced (seal slot, one-path stage, before={handoff}, awaitingReveal, load body, helper text, cancel spacer, haptic, control in header, PageHeader not in the offer sheet, BookCloth on missing/error, visible={passageLive…}). New S03 describe (8). test/tapestryReplay.test.ts: header control pin. test/tapestrySealHandoff.test.ts: `finished` pin.
- Seal-moment stall (source reading; device timing pending): `session.seal` has no real await (one sync `db.tx`, then `set()`). The set() renders the sealed day before handleSeal's continuation, so in S02 that render saw `justSealedOn !== today` and ran the whole journal load (loadJournal + loadSealPickState's weave) synchronously in the seal's commit, then again when justSealedOn landed. Probably why skipping the pick weave by justSealedOn changed nothing. Cut: load keyed on the page model (attempt captured before the await), waits for the journal page and the slide's start (afterDrawnFrame); the `ok` page change waits one frame so the frozen row paints first; SealZone no longer remounts; sealed renders skip the daysBetween scan. Dev/EXPO_PUBLIC_DEBUG_STARTUP logs: `[seal] commit+sealed render N ms · to next frame M ms`, `[seal] journal load K ms`.
- Decisions (for review): (1) a sealed day opens on the passage with the D07 link; the journal only by the link or a fresh seal (was inline). (2) The journal page mounts on first show, kept for that reading. (3) On a fresh seal the journal data loads after the slide starts: on a slow device the cloth box is empty for part of the slide, then the prior bands; never the final (C02–C04 show the prior from 0 ms). (4) The slide starts ~3 frames after the commit (1 for the frozen row, 2 for the fresh mount). (5) Read again / reselect scroll once landed (animated unless reduced), as the recipe says; the reader sees the sealed row first. (6) PageHeader "Reading journal", Back "Back to the reading", replay control in its right slot (C05/E11); title row no longer carries it. (7) Rows, Learn a passage and Go to Memory unchanged (S04). (8) Leaving the journal mid-reveal stops it (cloth settles, no re-reveal); a tab switch during the slide keeps the reveal for the next visible moment. (9) Prior details = pickState.priorDetails via holdDetails; a failed pick read holds the prior without them. (10) Frozen row keeps its tree (no remount); no separate "Reading sealed" announcement beyond focus moving to the journal title. (11) Journal column is full width on tablet (E11 shows ~540 centred): unchanged, logged.
- Results: Verify command (sealPage, session, tapestryReplay, readingPlace, ui-contracts, pageMotion) 391 pass, 1 todo; workletCallbacks, brand-voice, boundaries, tapestrySealHandoff 24 pass; typecheck clean. Full suite not run (orchestrator).
- Device items: C01–C07 (frozen row, seam at the midpoint, prior bands held, band 3 grows after arrival), D07 (link after Back), D08 (Read again → opening), D09 (forced loadJournal failure), E09, E11; tab switch mid-slide; reduced motion mid-reveal (OS and app); hardware Back; TalkBack focus on arrival/return; part sitting; days away; logcat `[seal]` timings vs seal-timing.md.

### S03 fix (builder, orchestrator overturned decision 3)
- Held bands from the slide's first frame: Flow keeps a warm prior while Read is live and unsealed (`warmPriorRef`, idle stepped `loadOpenClothSteps` into a ref, never rendered on Read; then `prewarmTapestryPicture` records its picture in another idle moment). `handleSeal` captures it at `begin` before the await (cold: `coverageBefore(readWeaveEvents)` read then, no details; logged after the seal as `seal-flow: no warm prior at seal`). The model carries it on the attempt and hands it over as `page.prior` in the same `result ok` transition that starts the slide. DismissalZone shows it as the cloth while the journal is unloaded; Tapestry peeks the cached picture in the same render. Only the reveal waits for the settled journal. The post-seal `priorCoverage` stays as the last fallback.
- sealPage.ts: `HeldPrior`, `begin.prior`, `state.prior`, `coverageBefore`. Tapestry.tsx: `prewarmTapestryPicture`, sync cache peek for the held frame. Pins: two "no pre-seal cloth" pins now allow the warm read (still no openCloth/sealedFrom on Read); new sealPage test (prior on the page at the page change, equal to the post-seal projection; refusal hands nothing) and a ui-contracts pin (begin before the await, `prior={page.prior ?? prior}`).
- Results: Verify command 393 pass, 1 todo; workletCallbacks, brand-voice, boundaries, tapestrySealHandoff 24 pass; typecheck clean.
- Device item added: cold first seal right after launch (warm not ready) → logged case, cloth woven during the slide.

### S03 review round (builder, orchestrator findings 0–7)
- 0 (FAIL, S14 memory guard): the warm read moved to `src/flow/warmPrior.ts` (`warmPrior()`, its own `onIdle`, `runSteps(() => loadOpenClothSteps(db, canon, target), onIdle, …)`, then the picture prewarm on a later idle). Flow calls only `warmPrior(`; the guard in test/tapestryReplayMemo.test.ts is unchanged (Flow still has no `loadOpenCloth(`/`loadOpenClothSteps(`) and now also pins the helper: one stepped read, on idle callbacks only.
- 1: the post-seal `priorCoverage(readWeaveEvents(db), …)` runs only when `pageRef.current?.prior == null`.
- 2 (orchestrator decision): no full-log read inside handleSeal. Cold path: prior = null, the post-seal fallback weaves it, the log line `seal-flow: no warm prior at seal` stays. **Accepted departure from C02–C04, cold seal only**: on a seal before the warm read finished (e.g. right after launch), the journal's held bands appear when the journal loads, after the slide starts, not at 0 ms.
- 3: handleSeal keeps the page state before `begin` and goes on to `session.seal` only if `begin` produced a new state with an attempt; `setSealError`/`setSealedHere` moved after that check.
- 4: the warm key is `${dbId}|${today}|${readingId}|${warmEpoch}`; any pick change (savePick ok and not noop, or a failure that reloads) clears `warmPriorRef` and bumps `warmEpoch`, so the warm read reruns.
- 5: hardware Back is swallowed (returns true, no dispatch) while the view is 'returning'.
- 6: RN 0.86 on Android has no subtree-wide keyboard-focus block (`importantForAccessibility` hides from TalkBack only; `focusable`/`tabIndex` are per view). New `src/ui/paneFocus.ts` context (`PaneFocus`, default true); Flow wraps each pane in `<PaneFocus.Provider value={pageKey === id}>`, both pane ScrollViews take `focusable` from it, and every Pressable in the panes' trees reads it: controls.tsx (`useFocusRing` → `focusable={ring.focusable}` on ActionButton, ChoiceChip, IconButton, RuledRow), SealZone, DismissalZone (incl. ChoiceRow), ScriptureZone, StudyHint, OverviewLink. Elsewhere the default keeps them focusable.
- 7: ui-contracts pins the warm read: Flow returns early on `warmPriorRef.current?.key === warmFor` then `return warmPrior(`; the helper goes through `runSteps(… onIdle …)` with `requestIdleCallback`; plus pins for 1–6.
- Results: S03 Verify files + tapestryReplayMemo: 413 pass, 1 todo; workletCallbacks, brand-voice, boundaries, tapestrySealHandoff: 24 pass; typecheck clean.
- Device items added: hardware-keyboard Tab/D-pad never lands on the hidden page (passage while journal shows, and back); Back mashed during the return slide does nothing extra.

### S03 timing round + device FAILs (builder; orchestrator plan A + C + extras, GO 2026-12-26)
Checker evidence: .device/seal-flow/s03-results.md (release→slide 4.63 s median; artwork off ~0.55 s, so the stall is the art).
- A — `sealPage.ts mountsJournal(page, sealed, kept)`: the journal page is mounted from `begin` (under the frozen row, before the await), so its native views are made while the seal commits; DismissalZone renders its header whenever it has `onBack`. No canvas in it until the page is at rest.
- C — the held bands as one image: `src/ui/art/heldCloth.ts` (one slot: `holdClothImage`/`peekHeldCloth`/`releaseHeldCloth`); `Tapestry.tsx buildHeldClothImage()` rasterises the recorded picture (never rewoven) with the full crop at the cloth slot's size via `pictureToDataUri` (PNG, any reading light; pixel ratio capped as thumbnails). `warmPrior()` builds it on a third idle callback, keyed `heldClothKeyOf(...)@width`, carried as `HeldPrior.imageKey`. Released when Read goes inactive, when the warm key changes (it now includes the cloth width), and by the journal once the canvas has drawn the held frame.
- DismissalZone: while holding (`holdBefore && !reduced && artwork`) and not yet `visible && journal loaded`, the slot is the `HeldCloth` Image, or (no image) a paper box of the cloth's size (B). Then the one Tapestry mounts at `width={clothWidth}` with the image over it until `onHeldDrawn` (new Tapestry callback after the held frame's drawn frame, or at once if it can't be drawn); the reveal waits for that.
- Extras: Tapestry builds no replay timeline in render while `before` is given (`needsTimeline` drops `holdFrame` then; a snapshot replay is built in a post-commit timeout into state, and the playback effect waits for it). A fresh seal's journal load starts only once `page.view === 'journal'` (settled).
- DEBUG_TIMING (`src/flow/sealTiming.ts`, one clock from begin): `[seal] journal mount`, `[seal] first cloth drawn (held)` / `[seal] first cloth drawn`, and `[seal] cloth width` (laid out vs derived).
- Logs: `seal-flow: no warm prior at seal` (genuinely cold) and `seal-flow: held image not ready` (warm, image missing → B for that seal).
- Width (orchestrator change): `src/flow/journalLayout.ts journalClothWidth(windowWidth, rightInset)` = window − right inset (Flow's container pads only the right) − 2·ZONE_GUTTER + 2·CLOTH_BLEED, capped at CLOTH_MAX_WIDTH 540 (E11). DismissalZone's `zone.paddingHorizontal` and `cloth.marginHorizontal` now use these constants, and the cloth gets this width explicitly, so derived = laid out.
- FAIL 3 (E11 crop): cause in code: the cloth's Tapestry was `width: '100%'` inside an unstyled Pressable in an `alignItems: 'center'` row, sized from a stale `lastMeasured`; it now has the explicit capped width, height = width × H/W by Tapestry's own aspect box.
- FAIL 1 (reduced motion): nothing is held under reduced motion (`before` is null when `reduced`); while the journal loads the cloth's place is an empty box of its size, then the finished cloth once.
- FAIL 2 (D08): Read again from the journal sets the hidden passage to offset 0 before the return slide and again once landed (no opening offset).
- FAIL 4 (keyboard): RN Android's `setFocusable(false)` never clears focus and `accessible` sets `isFocusable` (ReactViewManager.kt:96–98, 378–396), so focusable=false alone did nothing; focus sat in the hidden passage, which uiautomator can't see (no-hide-descendants), hence "no focused node". Now every Pressable and `accessible` view in both panes' trees takes `accessible={paneFocusable…}` too (controls via `useFocusRing`, SealZone, DismissalZone incl. JournalHeading clock and HeldCloth, ScriptureZone, StudyHint, OverviewLink, Tapestry's cloth and cover views).
- FAIL 5 (offer after background): exec S03 "Clear the one-shot offer on loss of focus, DB, day, reading, competing modal or interruption" applies. The page model already dropped `offerPending` on interrupt; added: the AppState listener also clears Flow's `pickOfferArmed`, and DismissalZone's offer consumes itself unshown if the app isn't active when it fires. Root cause not proven from code (likely the offer timer firing on resume before the background event was handled) — device recheck needed.
- Tests: new test/heldCloth.test.ts (slot, width = column constants, E11 cap); sealPage `mountsJournal` test; ui-contracts pins for the timing round, offer clearing, accessible on hidden panes; updated element-path, cloth-bleed, Read again, warm key and load-gate pins. Results: S03 Verify + tapestryReplayMemo + heldCloth + tapestrySealHandoff + workletCallbacks + brand-voice + boundaries: 445 pass, 1 todo; typecheck clean.
- Device items: release→slide timing and the four `[seal]` lines; `cloth width` laid out = derived on phone and E11; E11 whole hanging at ~540 pt; reduced motion frames (box → final only); D08 lands at offset 0; TAB/DPAD on journal reaches its controls and never the passage (and vice versa); background mid-reveal shows no offer on return; TalkBack still reads the held image as "James tapestry" during the slide.

### S03 recheck fixes (last S03 round; .device/seal-flow/s03-recheck.md)
- 1 HIGH (hidden passage over the journal during the reveal): Read's two panes are now `SlideSection`s (PageSlide.tsx, extended to forward ViewProps and take a `restStyle`). At rest the page not shown takes `styles.paneAway` (`opacity: 0`), a plain committed style, so no recommit of the pane's base style during a stalled frame can show it. It stays mounted and laid out (scroll offset, state, native views kept; no remount on the way back, unlike `display: 'none'`, which would recreate the whole passage natively at the next slide's start). It is restored in the commit that starts the next slide (`shown`, then the pair via `moving.pair`, before paint), exactly as Library's sections. D08's scroll to 0 is applied to the hidden passage, which opacity doesn't affect.
- 2 C03/C04: `preloadImageKey` (Flow: `page.attempt?.prior?.imageKey`) mounts the held image unseen (absolute, opacity 0) in the journal page from `begin`, so it is decoded while the seal commits; the slot's image then hits the decoded cache. Whatever is still undecoded when the slide starts is accepted (orchestrator).
- 3 C05–C07: `endState = !holdBefore`; the header replay control, "3 of 5 chapters woven" and the "Weave a verse in?" invitation show only once this seal's reveal has begun, and at once when none runs (reopen, artwork off). During the reveal the caption and pause stay as before.
- 4: the cloth's Pressable is focusable only when it is the cloth's one target (`paneFocusable && enlargeOwnsFocus`); with linen patches Tapestry's own "Enlarge …" view is the stop.
- Left for the phone check (orchestrator): reveal-time frame skips under swiftshader; cold-boot first-seal timing.
- Results: S03 Verify + tapestryReplayMemo + heldCloth + tapestrySealHandoff + workletCallbacks + boundaries: 443 pass, 1 todo; typecheck clean.
- Phone-check items: no passage frame over the journal during load/reveal; prior bands from the slide's first frame (C03/C04); no ↻ / count / invitation before the reveal; TAB order with no unlabelled stop; passage scroll kept after Back; D08 at top.

### S03 closed (orchestrator, 2026-12-27) — at 6071e46, after 3 device rounds (the two-rounds rule applied)
- PASS on emulator: C01–C07 (prior bands from the first frames of the slide in warm runs; end-state labels only after the reveal), D07, D08, E11 (the whole hanging at 540 pt), reduced motion, the hidden pane (uiautomator, D-pad), no passage frame over the journal (4 runs, every frame scanned), background mid-reveal, S02 regressions.
- Timing, warm: release→slide 0.99–1.03 s, settled 1.74–2.16 s (S02 1.15 s; first S03 build 4.63 s). First seal after boot: 2.18 / 2.55 s.
- Carried into S04 as fix-ins (not new S03 rounds):
  1. First seal after boot: a fully blank Read page for ~4.0 s between the settled journal and the reveal (s03r2-1-t1-blank-journal.png). Check the pane restStyle/visibility logic for a journal-pane opacity-0 window; also, in that run the prior bands appeared 1.5 s into the slide.
  2. Journal reopened through the link: TAB stops on an unlabelled ViewGroup at the cloth bounds, "Enlarge James tapestry" is missing, and the clock stop loses its "Sealed at …" label.
- Phone-check list (owner): reveal-time frame skips (swiftshader exaggerates; Davey up to 4.5 s); cold seal straight after launch; D09 load failure (can't be forced without src edits); part sitting (no James chapter is long enough); "3 of 5" visible for 2 frames before "Weaving…"; cloth width 392 vs derived 391 (1 pt).

### S04 (builder)
- Plates viewed: D01–D06, D09–D11, E05, E07, E08, E10, E11, E13, E14; S03 carry-in evidence s03r2-1-t1-blank-journal.png and s03-recheck2.md §6.
- Recipe check vs tree: the offer lives in DismissalZone's auto-offer effect (sealHandoff.ts `offerDelay`/`revealOver`); Flow arms it (`pickOfferArmed`) and the page model holds `offerPending`. Read's panes are `SlideSection`s (src/ui/PageSlide.tsx) with `restStyle` paneAway; their poses come from `placeAt` (src/ui/pageMotion.ts). EditionRoot's `badge` feeds ThreadTabs only.
- Carry-in 1 (blank page, first seal after boot), root cause from source + the frames: a commit re-applies a pane's mount-time animated style (the S01 device finding usePageSlide's `repose` works around). The journal pane mounts with Read on the passage, so its mount-time pose is +W (off the viewport). A commit while the UI thread is stalled (cold Skia, swiftshader) put the shown journal back at +W until the next repose landed, and the passage under it is opacity 0 at rest since S03 → blank (before S03's opacity fix, the same fault showed the passage over the journal). Fix (src/ui/pageMotion.ts, src/ui/PageSlide.tsx, departure: files outside S04's list): a kept pair (`SlideSection` with `restStyle`) rests at the origin (`restingPlaceAt`), so any pose it was mounted with is right whenever it is the page shown; a page arriving from hidden is drawn only once its pair's frames begin (`paneDrawn`, `moving.started()` set in `go`), so it is never drawn at the origin over the page it replaces. Library's sections are unchanged.
- Carry-in 2 (reopened journal TAB stops), root cause: Fabric flattens a plain View whose only reason to exist is `accessible` (ViewShadowNode formsView; accessibilityLabel doesn't count). Hidden after Back (PaneFocus false), the clock and Tapestry's cloth view left the native tree; on the reopen they came back without their content-desc (the stop at the cloth bounds and the clock's "12:53 am" without "Sealed at …"). Fix: `collapsable={false}` on every pane-toggled plain View in DismissalZone (clock, cloth placeholder, cloth Pressable) and Tapestry (cloth view, detail covers).
- src/flow/sealPage.ts: done. `offerDecision` (wait / consume: stale, exit, conflict, no-art, failed, no-match / show), `journalRows`, `dueLine`.
- src/flow/DismissalZone.tsx: done. Offer effect through `offerDecision`; `sealRunEnded` now also set by the seal reveal's own completion (a replay never sets it); rows by `journalRows`; count hidden with artwork off (E13); props `pageView`, `offerActive`, `offerCompeting`, `dueCount`.
- src/flow/Flow.tsx: done. `dueCount` prop passed on; `pickOfferArmed` no longer folds visibility/competition (the decision does), plus `pageView`, `offerActive`, `offerCompeting`. `handleLearn`/`onLearn` kept: book-ending days still use Learn a passage.
- src/ui/EditionRoot.tsx: done. `dueCount={badge}`.
- test/sealPage.test.ts: done (+15). Pane visibility over the whole page-model sequence (seal, Back, reopen, Read again; sliding and landed): never no page, exactly the key's page at rest, an arriving page never before its frames; resting pose 0 live and as mounted. offerDecision matrix and model sequence (one offer per fresh seal, none on reopen/interrupt/refusal/already). journalRows/dueLine for undefined, 0, 1, 3, NaN, artwork off, book end. Real James 3 (plates' fixture): seal, eligible offers exactly 3:4, 3:5, 3:7, 3:12 (also under NIV, WEB-labelled), skip, ship, a failed write (tx throws) then retry to the songbird, remove, a second seal refused: seal count 3 throughout.
- test/ui-contracts.test.ts: done. Superseded pins replaced (Learn row key, laidOut, placeAt → restingPlaceAt, pickOfferArmed, Tapestry cloth view, count with artwork). New S04 describe (5): one sheet host and its order/retry, journal order, offerDecision and the one timer, ordinary-day rows + due badge + no unconditional Go to Memory, carry-in 2 collapsable pins. Also updated one pin each in test/tapestryS14Device.test.ts and test/tapestrySealHandoff.test.ts (offer now via offerDecision).
- Decisions (for review): (1) Book-ending days keep their close unchanged (My tapestries, headnote, Learn a passage, Read again, contents, next-book picker, Go to Memory when terminalReady), so `handleLearn`/`onLearn` stay. (2) Ordinary-day order follows D02/D11: headnote first, then My tapestries (was tapestries first). (3) Due row icon `next` (D11's chevron), title "N cards due"/"1 card due", opens Memory. (4) Artwork off: no My tapestries and no "3 of 5 chapters woven" (E13). (5) "Next reading: …, as you chose." stays after Read again (a fact, not an action). (6) Reduced motion keeps the existing 1,000 ms on the finished cloth before the offer (device pass 9); it's the only offer timer. (7) A loaded journal with no pick state counts as a failed pick read and spends the offer. (8) Carry-in 1 changes src/ui/pageMotion.ts and src/ui/PageSlide.tsx (outside S04's files); Library and the tabs are unchanged (opt-in through `restStyle`). (9) `offerDelay`/`revealOver` stay in sealHandoff.ts for their tests, now unused by src.
- Results: Verify command (sealPage, tapestryPick, tapestryReplay, dismissalReadiness, headnote, ui-contracts) 311 pass, 1 todo; heldCloth, tapestryReplayMemo, workletCallbacks, brand-voice, boundaries 35 pass; other suites reading the changed sources (pageMotion, tapestryS14Device, tapestrySealHandoff, tapestryJourney, …, 12 files) 457 pass, 1 todo; typecheck clean. Full suite not run (orchestrator).
- Device items: carry-in 1 (first seal after a cold boot: no blank frame from settle to reveal; no journal flash at the slide's start; passage→journal→passage still slides), carry-in 2 (TAB on the reopened journal: Back, replay, "Sealed at …" clock, "Enlarge James tapestry", patches, rows; same as fresh), D01 (one offer after the reveal), D02 (Skip → "+ Weave a verse in?"), D03/D05 (ship, then songbird, caption reopens), D04 (Remove + check), D06 (paused replay, no offer), D09, D10 (forced write failure), D11 (3 due; none at 0), E05, E07, E08, E10, E11, E13, E14; book-ending day close; translation switch.

### S04 review round (builder, orchestrator findings 1–4)
- 1 MEDIUM: a held incoming page's slide is timed only after it has committed drawn. `go()` begins the pair (`flag.start`); if a kept pane holds the incoming page (`moving.hold`, registered from SlideSection's layout effect), `withTiming` waits for that pane's layout-effect report (`moving.drawn`, once `paneDrawn` is true) and then one frame (`requestAnimationFrame(time)`). Fresh slides: one frame, begin, drawn, one frame, time. Non-held panes (tabs, Library) are unchanged. Settle/reduced motion/background/unmount drop the wait (`dropPending`), so reduced motion still lands at once. Pinned in ui-contracts.
- 2: `collapsable={false}` on every element taking `accessible` from page focus: DismissalZone caption and choice rows, SealZone (link, tap face, hold target), ScriptureZone (cancel, verses), StudyHint, OverviewLink, controls (ActionButton, ChoiceChip, IconButton, RuledRow). Images excluded (never flattened; ImageProps has no collapsable). The pin now walks every such element in those files (≥18).
- 3: `offerDecision` takes `replaying` (DismissalZone `isAnimating`) and waits while it is true; tapestryS14Device pin replaced by the equivalent (`sealRevealEnded: sealRunEnded, replaying: isAnimating` + the wait).
- 4 Accepted decision (orchestrator): on a book-ending day with artwork off, My tapestries stays (the book-end close is unchanged).

### S04 device round fixes (builder; .device/seal-flow/s04-results.md)
- Journal flash at the origin before the slide (3/4 warm), cause: making the arriving page drawn re-rendered SlideSection → SlidePane, re-sending the Animated.View's mount-time pose (the origin since carry-in 1), until Reanimated's next write. Fix (PageSlide.tsx): Read's kept pair is now `KeptSection` → memo'd `KeptPane` (constant props: slide, id, a slot; SlidePane style memoised) → `PaneGate`, the only subscriber to the pair; it carries the caller's style, rest style, touch/a11y props and children (through the slot, set in a layout effect), and calls `repose()` in a layout effect when it turns drawn. The outer pane is `box-none`. The drawn wait is gone: two frames again (pair begins in frame 1, timing in frame 2); other slides start at once. Library sections unchanged (`ShownSection`).
- D10: PickRetry on the paper in `palette.mark` (error ink), then Try again, then a 1.5 pt `mark` rule; copy "Couldn’t save your choice. Your reading is still sealed." (src/log/tapestry.ts; remove failure likewise "Couldn’t remove your choice. …"). Tests updated (pickRetry, tapestryPick, tapestryJourney).
- D04: the tick sits beside the motif title (`choiceTitleRow`).
- E08/E14: the status row no longer wraps; the lead keeps its width, the count shrinks and wraps inside its own space (right-aligned, never cropped).
- E10: sheet width `offerSheetWidth` = min(window, 540 + 2×10) = 560 on a 768 tablet, centred; thumbnails `offerThumbSize` grow with it (104×74 phone → 149 wide at 560).
- Reduced motion: `sealEndState` holds the replay control, count and invitation until the finished cloth is drawn (Tapestry onClothDrawn), as the reveal's start does.
- Accepted departures (orchestrator, no change): the "Stop replay" link while paused (exec requires stop controls); the thread flourish under the title with artwork off (E13); muted cloth colours under swiftshader (phone check). Phone-check list: the 17×9 px "Sailing ship" detail image focus box.
- Results: Verify command 318 pass, 1 todo; heldCloth, tapestryReplayMemo, workletCallbacks, brand-voice, boundaries, pageMotion + pickRetry, tapestryJourney, tapestryS14Device, tapestrySealHandoff, tapestryThumbnail, appearancePalette 281 pass, 1 todo; typecheck clean.
- Device recheck: warm seals ×4 (no origin flash, release→slide back to ~1.0 s), cold first seal (no blank), D04, D10, E08, E14, E10, reduced motion (labels with the cloth), Library section slides (unchanged path), TalkBack/TAB on both panes (props moved to the gate).

### S04 closed (orchestrator, 2026-12-27) — at 5959af2, 2 device rounds
- PASS on emulator: D01 (one offer per seal, 5/5), D02, D03, D04, D05, D06, D10 (forced via BEGIN IMMEDIATE), D11 (0/1/3 due), E05, E07, E10, E13, book-ending day (James 5), Library and tab slides, TAB/D-pad/uiautomator on both panes, seal count unchanged across picks (sqlite). Carry-ins: blank page 0/10 runs, journal-at-origin flash 0/5, passage over journal 0/10.
- Timing: release→slide 1.05–1.38 s warm, 1.15 s cold (S02 1.15 s).
- Accepted (owner phone check):
  - Warm seal 1/4: held cloth image arrives ~1.3 s after the slide starts (the late held image accepted at S03).
  - Reduced motion: "3 of 5" and the Weave row stand ~4.7 s over an empty slot before the cloth draws. The label hold failed on device in 2 rounds; per the two-rounds rule, shipped as is (cosmetic, text and actions work).
  - Animated runs: "3 of 5 · Weave a verse in?" show for 1–2 frames before "Weaving James 3…".
  - E08/E14: the count wraps to 2 right-aligned lines at narrow width plus font scale 1.28 (the plate shows one line).
  - Translation switch untested (NIV and ESV need the owner's key); muted cloth colours under swiftshader.
- Carried into S05 (integration): D-pad down past "Read again" on the journal moves focus into the off-screen Library tab's book list (likely pre-existing; check the tab pane's focusability when hidden).

### S05 fix (builder; .device/seal-flow/s05-results.md C5 and the fh1 origin flash)
- Every tab, Read included, rests as a `display: 'none'` SlideSection (EditionRoot `laidOut`). On RN 0.86 Android this makes the pane INVISIBLE: Fabric keeps its native views and scroll (`useTraitHiddenOnAndroid` is off), Tab and D-pad focus search skip it, and hidden children get no 0-size onLayout. Read has no `measure()` calls. The warm Library is laid out for 2 frames before it rests hidden (`primed`). This replaces d33c217, which covered only Memory, Pray and Library.
- `savePlace` writes `reading_place` only while Read is active, except the save made when leaving the tab (`leaving`). scrollY is still updated while hidden, so an app-driven restore stays tracked.
- Origin flash: `Flow` is `memo` and EditionShell passes it a stable `openMemory`, so a shell render doesn't reach Read's PaneGate. Flow's `busyRef` is true from the seal hold (scroll lock) through the attempt, entering/returning, the reveal and the page slide. The Library's offscreen mount and its priming wait while it is set.
- Not done (orchestrator call): starting `flag.start` from the UI thread in PageSlide; the device check decides whether it is needed.
- Device: fresh-process first seal at 390×810 several times (no journal at the origin); D-pad and TAB from Library, Memory and Pray don't reach Read; `reading_place` unchanged while away, and Read's place survives a Library round trip; tab-switch speed, returning to Read especially.

### S05 fix 2 (builder; .device/seal-flow/s05-recheck.md: the origin flash in 2 of 4 fresh first seals; last round on this symptom)
- `usePageSlide(…, heldStart)`: in a held pair (Read only, Flow passes `true`), `flag.start` now comes from the UI thread. `runOnUI` waits two UI frames after the run is written there, then `runOnJS(beginHeld)`, so PaneGate draws the incoming page only once its +W pose is on screen. `beginHeld` ignores a run that has been settled, reversed or replaced. The slide timing is unchanged: on a fresh visit it still starts on the second JS frame.
- Tabs and Library sections (no `heldStart`) and Pray's StackSlide start as before. Reduced motion and every settle still land at once (no run, no pair).
- Expected cost: the incoming journal appears about 2–3 frames into its 570 ms slide, while it is still near the edge.
- If it still flashes on device, it ships as a phone-check item (orchestrator deadline).

### S05 fix 3 (builder; s05r2-2 warm seal after Library→Read: empty cloth slot ~9.5 s)
- Cause (confirmed in code): leaving Read releases the one held image (`if (!active) releaseHeldCloth()`), but `warmPriorRef` keeps its key. On return, the warm effect returned early on `warmPriorRef.current?.key === warmFor`, so the image was never rebuilt (`noImage`: paper box, then the slow canvas).
- Fix: the warm effect reruns on `active`. With the same key and no held image (`peekHeldCloth`), it rebuilds only the image from the prior it already read (`holdPriorImage`, split out of warmPrior.ts: the picture, then the image, each on its own idle callback). No second log read. Memory stays bounded: one image while Read is shown, none while away.
- Device: a warm seal after Library→Read ×2 plus ≥15 s idle; the cloth shows from the slide's first frame.

### S05 closed: seal-flow BUILT (orchestrator, 2026-12-27) at 77a18b8
- Ledger (.device/seal-flow/s05-ledger.md): 45 PASS, 1 BLOCKED (A07, needs a src edit to force a failed write), 2 CANNOT-REPRODUCE (B10, D09), 2 FAIL accepted: C01 (see below) and E11 (decision 11, full-width rows).
- The journal drawn at the origin before the slide: 0 of 9 runs since 9c871f0 (S05 fix 2), including forced slow runs.
- Hidden Read focus and place: PASS (84 focus stops, none in Read; reading_place unchanged).
- Warm seal after a tab trip: the 9.5 s empty slot is fixed (77a18b8). 1 of 4 warm runs still shows the bands ~1.2 s into the slide, the late-image class accepted at S03/S04.
- checks.json: T01–T11 are auto (the gate passes, 2028 tests). T12 (What's new) waits on the release tag, written at release (rule: don't reserve a version). I01 PASS after the S05 fixes; I03 is a font-scale-2.0 mid-word break, app-wide, filed as #121. I02 haptics, I04 and Y01: owner phone check.
- Owner phone check (with tapestry's): reveal-time frame skips, a late held image now and then, reduced-motion labels before the cloth, the count wrapping at font 1.28, tab-switch stalls of ~0.5 s, one unrepeated Back-to-verse-1 after a D-pad walk, a future reminder after a seal (unconfirmed, the clock was changed), haptics, TalkBack, muted cloth colours, translation switch (needs the owner's key).
- Release: merges after tapestry → save-merge → change-book → page-transitions. Write the What's new entry (hold, Settings › Reading › Seal gesture, optional verse) with the assigned tag at release.

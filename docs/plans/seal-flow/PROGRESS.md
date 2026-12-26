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

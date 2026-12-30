# Progress — Native keyboard focus

Plan: `docs/plans/native-keyboard-focus/` (`C3 Sliced`, issues **#137**, **#152**).
Status: **Built 2026-12-30** — shipped in `v0.14.22` (fix-only, no `What's new`).

| Slice | Scope | Status | Notes |
| --- | --- | --- | --- |
| S01 | Gate covered Android scrollers behind `PaneFocus` via `scrollEnabled` (#137) | done | Pure JS, 7 files (`slice-builder`); emulator verified PASS |
| S02 | Disable `enableCustomFocusSearchOnClippedElementsAndroid` via Expo config plugin (#152) | done | Native config plugin, 5 files (`slice-builder`); prebuild dry-run clean; dev-client run `52634250487` succeeded; 5/5 emulator PASS |

## Build log

- S01 done | files 7 | focused 2/2 (276 passed, 1 todo) | suite 103/103 (2316 passed, 2 todo) | types clean | gap device-only hardware-keyboard Tab checks behind sheets pending Inspector | turns used: 11 (approx)
- S02 done | files 5 | focused 4/4 (286 passed, 1 todo) | suite 102/104 + 2/2 rerun (2322 passed, 2 todo; concurrent tsc contention) | types clean | prebuild dry-run clean (android/ deleted, package.json restored) | gap none (device verified below)

## Emulator check (`feat/native-keyboard-focus` @ `6740574`, `dev-client.yml` `abi=x86_64` run `52634250487`, AVD `edition`, synthetic data, 2026-12-30)

**5/5 PASS** (all 6 screenshots visually inspected; TalkBack OFF):
- T4-1 (`#152`) Clean native startup: **PASS** (0 hits for `ReactNativeFeatureFlags` / override error / `NoClassDefFoundError` / `FATAL EXCEPTION` in logcat; Fabric root mounted).
- T4-2 (`#152`) Read → `ThreadTabs` via `KEYCODE_TAB`: **PASS** (Verse 24→25→26→Read→Memory→Pray→Library; crisp gold focus ring).
- T4-3 (`#152` + `#137` guard) Docked study-note sheet: **PASS** (Read stayed `focusable=true scrollable=true`; Tab reached Raise notes→Close→dictionary articles→Look up a word→Book intro).
- T3-1 (`#137`) Covered scroller Tab skip on Read: **PASS** (in-tree covering dictionary sheet flipped Read `ScrollView` to `focusable=false scrollable=false` and omitted it from compressed tree; 0 silent stops. `Write-a-note` `WindowSheet` exposed 0 verses. Journal sub-check skipped: seal disabled until end-of-reading, same `PaneFocus` contract).
- T3-2 (`#137`) Covered scroller Tab skip on Library & Memory: **PASS** (Library Settings `WindowSheet` exposed 0 books; Memory `Add a passage` Tab walked Cancel→Read→Memory→Pray→Library with 0 silent stops).

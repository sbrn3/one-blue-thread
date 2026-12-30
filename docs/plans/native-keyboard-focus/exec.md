# Execute Native keyboard focus: covered scroller Tab skip & Android focusSearch fix

Grade: C3 Sliced — 12 files across 6 areas (Read, UI, Library, Memory, Study, Expo plugin + app.json + CI workflows + tests), 2 sequential vertical slices, 1 shared hotspot (`src/read/Read.tsx`), zero schema migrations, zero protected mechanisms; S02 adds a native Expo Android config plugin requiring a `dev-client.yml` (`abi=x86_64`) rebuild before emulator verification and a fresh release APK on merge.

## Requirements

GitHub issues covered: **#137** and **#152** (deferred from `accessibility` `5fcb6d7` so that plan stayed pure JS with zero APK rebuild).

1. As a hardware-keyboard user with an in-tree sheet open over Read's passage or journal (or over Library/Memory/Study), I want Tab to skip the covered page's `ScrollView`/`FlatList`, so there is zero silent Tab stop behind the sheet. (#137)
2. As a reader using a docked study-note sheet over Read, I want Read's `ScrollView` to stay scrollable and focusable while docked (since docked sheets do not cover the page), so reading and verse-following work unchanged. (#137 regression guard)
3. As a hardware-keyboard user on Read (with TalkBack off), I want pressing Tab past Read's content to leave the `ScrollView` and land on the bottom navigation tabs (`ThreadTabs`), so I can switch tabs with Tab alone. (#152)
4. As a hardware-keyboard user on Read with a study-note sheet docked, I want Tab to leave Read's `ScrollView` and reach the docked sheet's Close button, rows, and actions, so I can operate study notes with a keyboard. (#152)
5. As the app maintainer upgrading Expo or React Native in the future, I want the Android config plugin to be unit-tested, idempotent, and fail loudly if `MainApplication.kt`'s anchor changes, so the fix never silently disappears or crashes startup. (#152)

### Testing decisions

- Vitest runs in a Node environment (no React component rendering). Export pure `patchMainApplication(contents)` from `plugins/withAndroidKeyboardFocus.js` so `test/androidKeyboardFocusPlugin.test.ts` can verify SDK 57 `loadReactNative(this)` patching, legacy `DefaultNewArchitectureEntryPoint.load()` patching, idempotency, loud failure on missing anchors, and `app.json` plugin registration.
- Pin source-level `scrollEnabled` ↔ `usePaneFocusable()` / `hostFocusable` wiring in `test/uiContracts.test.ts` across `Read.tsx`, `Page.tsx`, `BookShelf.tsx`, `Library.tsx`, `MemoryModal.tsx`, and `DictionaryLibrary.tsx`.
- S02 builder Verify includes a local `npx expo prebuild --platform android --no-install` dry-run to prove the plugin patches real generated `android/app/src/main/java/com/sngugi/thread/MainApplication.kt`, followed by deleting the untracked `android/` folder.
- Real hardware-keyboard Tab traversal (`#137` and `#152`) and clean Android startup after `dangerouslyForceOverride` are **device-only**: the builder records them as gaps in `PROGRESS.md`, and the Inspector verifies them on the emulator after rebuilding and installing `dev-client.yml` (`abi=x86_64`). Never claim a pass from unit tests alone.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice,
`git status --short`, `git log --oneline -5`, and named files. Do not read
`plan.html` (except its Check tab when the slice runs it), other slices, project status/history, or `../thread-plan_3.html` unless the slice
names that dependency. Append one bounded `PROGRESS.md` entry, return at most
150 tokens, and stop.

Budgets: shared instructions <=500 estimated tokens; slice target <=1,200 and
hard limit 2,000; progress entry <=80; worker result <=150. Work budget: at most about 8 files per slice, at most 3 of them shared hotspots, within one builder's turn cap. Estimate tokens as
UTF-8 bytes divided by four until telemetry is available.

Inspect narrowly: list paths first, search bounded symbols, read line ranges,
inspect `git diff --stat` / `--name-only` before targeted diffs, and show quiet
test output unless a failure needs expansion. Never paste worker logs or diffs
into the Foreman context.

## Standing decisions

- Branch/worktree/PR policy: build on `feat/native-keyboard-focus` from `main` after `accessibility` merges; PR merged by Foreman after Inspector verifies both slices on a freshly built `dev-client.yml` (`abi=x86_64`) APK.
- APK rebuild gate: S02 changes native Android startup via an Expo config plugin. Dispatch `.github/workflows/dev-client.yml` with `abi=x86_64` on `feat/native-keyboard-focus`, install the resulting APK on the emulator, and verify `#152` and `#137` before merging. On merge to `main`, `android-apk.yml` automatically builds the updated `arm64-v8a` release APK.
- Hard rules: `events` append-only; migrations additive-only; no `Math.random()`; synthetic data only; never touch release app `com.sngugi.thread` or real user data; never commit generated `android/`. A slice that seems to need a migration stops and re-plans.
- Unverifiable steps: hardware-keyboard Tab order (`#137`, `#152`) and native startup check after `dangerouslyForceOverride` are device-only; builder records gaps, Inspector verifies on the emulator. Never claim a pass without device evidence.
- Cross-slice integration owner: Foreman.
- Release notes: Fix-only accessibility release; no `What's new` entry.
- Post-rename paths: All paths below use the canonical layout established by `canonical-names` (`cf2e009`). If running before `canonical-names`, stop and re-check the queue.

## Queue fit

Checked `2026-12-29` against the Build queue (#84). Recommended position: **after `accessibility` (`5fcb6d7`)**, because it follows the pure-JS accessibility pass and uses canonical paths throughout.

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| `canonical-names` (`cf2e009`) | Renames `src/flow/Flow.tsx` → `src/read/Read.tsx`, `src/knot/MemoryModal.tsx` → `src/memory/MemoryModal.tsx`, `test/ui-contracts.test.ts` → `test/uiContracts.test.ts`. | Queue after it and apply S01–S02 recipes to the canonical paths. |
| `deep-bugs` (`850cd47`) | Touches `src/read/Read.tsx` and `test/uiContracts.test.ts`. | Different lines (seal/session paths, not `ScrollView` `scrollEnabled`); re-read `Read.tsx` before S01. |
| `everyday-bugs` (`4c70ae3`) | Touches `src/read/Read.tsx`, `src/library/Library.tsx` (`Keyboard.dismiss`), `test/uiContracts.test.ts`. | Non-overlapping lines; re-read `Read.tsx` and `Library.tsx` before S01. |
| `bible-translations` (`59a941a`) | Touches `src/read/Read.tsx` (fallback notice + lookahead), `src/library/Library.tsx` (book page dots), `test/uiContracts.test.ts`. | Non-overlapping lines; re-read both files before S01. |
| `accessibility` (`5fcb6d7`) | Touches `src/read/Read.tsx` (`sealStage`), `src/library/Library.tsx` (`homeHead`/`tabs`), `src/library/BookShelf.tsx` (`columns`/`Volume`), `src/memory/MemoryModal.tsx` (`bigTitle`), `test/uiContracts.test.ts`. | Queue strictly after `accessibility`; S01 edits `ScrollView`/`FlatList` `scrollEnabled` props on separate lines and re-reads all shared files first. |

No overlap: `housekeeping` (`fd094cd`), `project-kit-sync` (`ee96526`).

## Slices

Run in order. `S01 → S02`

*(No parallel waves: run sequentially so S01's JS gate passes cleanly before S02 adds the native plugin and triggers the APK rebuild gate.)*

## S01 — Gate covered Android scrollers behind `PaneFocus` via `scrollEnabled` (#137)

Depends: none. Worker: `slice-builder`.

Verified RN 0.86.3 root cause: `ReactScrollViewManager.kt:84–90` implements `@ReactProp(name = "scrollEnabled", defaultBoolean = true)` as `view.setScrollEnabled(value); view.isFocusable = value;`. Android ignores JS `focusable={false}` on `ScrollView` because `scrollEnabled` (default `true`) overwrites `view.isFocusable = true`. Meanwhile `ReactScrollView.setScrollEnabled` only flips `mScrollEnabled` without resetting scroll position or remounting.

Outcome: Whenever an in-tree modal/partial sheet covers the screen (`SheetHost` sets `covered = true`, so `usePaneFocusable()` is `false`) or a pane is off-screen, vertical `ScrollView` / `FlatList` surfaces behind it receive `scrollEnabled={false}` — clearing native `view.isFocusable` so hardware Tab makes zero silent stops on covered scrollers. Docked study-note sheets keep `covers = false`, so Read stays scrollable and focusable while docked.
Demo: Open an in-tree sheet over Read's passage or journal, or over Library or Memory → press Tab with a hardware keyboard → focus moves directly inside the sheet with zero silent scroller stop. Open a docked study-note sheet over Read → Read remains scrollable as usual.
Safety/recovery: `scrollEnabled` only flips `mScrollEnabled` and `isFocusable` in RN; scroll offsets and component trees stay mounted untouched. Existing `holdLocked.current = locked; setScrollEnabled(!locked);` contract in `Read.tsx` stays intact.

### Files

- `src/read/Read.tsx` — MODIFY — On passage `<Animated.ScrollView>`, set `focusable={hostFocusable && pageKey === 'passage'}` and `scrollEnabled={scrollEnabled && hostFocusable && pageKey === 'passage'}` (keeping `const [scrollEnabled, setScrollEnabled] = useState(true);` and `holdLocked.current = locked; setScrollEnabled(!locked);` unchanged). On journal `<ScrollView ref={journalScrollRef} ...>`, set `focusable={hostFocusable && pageKey === 'journal'}` and `scrollEnabled={hostFocusable && pageKey === 'journal'}`.
- `src/ui/Page.tsx` — MODIFY — Import `usePaneFocusable` from `'./paneFocus'`. Inside `Page`, read `const paneFocusable = usePaneFocusable();`. On `<ScrollView>`, set `focusable={paneFocusable}` and `scrollEnabled={(scrollEnabled ?? true) && paneFocusable}`.
- `src/library/BookShelf.tsx` — MODIFY — Import `usePaneFocusable` from `'../ui/paneFocus'`. Inside `BookShelf`, read `const paneFocusable = usePaneFocusable();`. On `<FlatList>`, set `scrollEnabled={paneFocusable}`.
- `src/library/Library.tsx` — MODIFY — Import `usePaneFocusable` from `'../ui/paneFocus'`. Inside the list/zoom components holding vertical `FlatList` and `ScrollView` elements (`EntriesList`/`Bookmarks`, `Tapestries`, and the vertical `Zoom` scrollers), read `const paneFocusable = usePaneFocusable();` and pass `scrollEnabled={paneFocusable}`. (Leave the horizontal tapestry pan `ScrollView` untouched unless gating it is needed; `ReactHorizontalScrollViewManager` does not overwrite `isFocusable`.)
- `src/memory/MemoryModal.tsx` — MODIFY — Import `usePaneFocusable` from `'../ui/paneFocus'`. Inside `MemoryHome` and `MemoryTab`, read `const paneFocusable = usePaneFocusable();` and pass `scrollEnabled={paneFocusable}` to their 4 `<ScrollView contentContainerStyle={styles.scroll}>` elements.
- `src/study/DictionaryLibrary.tsx` — MODIFY — Import `usePaneFocusable` from `'../ui/paneFocus'`. Read `const paneFocusable = usePaneFocusable();` in `DictionarySearch`, `DictionaryArticle`, `BookIntroductions`, and `StudySources` and pass `scrollEnabled={paneFocusable}` to all 4 `<ScrollView>` elements.
- `test/uiContracts.test.ts` — MODIFY — Pin: (a) `Read.tsx` passage `scrollEnabled={scrollEnabled && hostFocusable && pageKey === 'passage'}` and journal `scrollEnabled={hostFocusable && pageKey === 'journal'}`; (b) `Page.tsx` `scrollEnabled={(scrollEnabled ?? true) && paneFocusable}`; (c) `BookShelf.tsx`, `Library.tsx`, `MemoryModal.tsx`, and `DictionaryLibrary.tsx` binding `scrollEnabled={paneFocusable}`.

### Tests

- `test/uiContracts.test.ts` — Source contract pins covering Stories #1 and #2.
- Record hardware-keyboard Tab verification behind open sheets as a device-only gap in `PROGRESS.md` for the Inspector.

### Stop inspecting when

- Named `ScrollView` / `FlatList` call sites in all 6 files and existing `PaneFocus` / `scrollEnabled` contract pins in `test/uiContracts.test.ts` are found.
- No unexpected caller disables `scrollEnabled` in conflict with `usePaneFocusable()`.

### Verify

- `npx vitest run test/uiContracts.test.ts`
- `npm test` and `npm run typecheck` (the gate)
- Inspector emulator check (can run together with S02's fresh `dev-client.yml` APK, or first for S01 alone): open an in-tree sheet over Read (passage & journal), Library, and Memory; press hardware Tab → zero silent stop on the covered scroller. Open a docked study-note sheet over Read → confirm Read still scrolls smoothly.

### Done when

- The gate is green and changes stay inside S01's 7 files.
- Acceptance stories #1 and #2 are satisfied in code/contracts; device-only check logged in `PROGRESS.md`.
- Existing `Read.tsx` seal hold lock and `Page.tsx` / `BookShelf.tsx` contracts remain green.
- Rollback: revert S01's single commit; no state, schema, or native code is affected.

## S02 — Disable `enableCustomFocusSearchOnClippedElementsAndroid` via Expo config plugin (#152)

Depends: S01. Worker: `slice-builder`.
🟡 high-effort: touches native Android startup (`MainApplication.kt`) via an Expo config plugin; verify exact anchor and `dangerouslyForceOverride` order against Expo SDK 57 prebuild output.

Verified RN 0.86.3 root cause: `ReactScrollView.java:488–505` overrides `focusSearch(focused, direction)`. When `ReactNativeFeatureFlags.enableCustomFocusSearchOnClippedElementsAndroid()` is `true` (the default in `ReactNativeFeatureFlagsDefaults.kt:56`) and `super.focusSearch` returns a view outside the scroller (such as `ThreadTabs` or a docked `VerseContextSheet`), `ReactScrollView` calls `ReactScrollViewHelper.findNextFocusableView` → `FabricUIManager.findNextFocusableElement`, swapping focus back to a clipped child inside the scroller so hardware Tab can never leave Read. Because `loadReactNative(this)` / `DefaultNewArchitectureEntryPoint.load()` calls `ReactNativeFeatureFlags.override(...)` once (a second `.override(...)` throws `std::runtime_error("Feature flags cannot be overridden more than once")`), startup must call `ReactNativeFeatureFlags.dangerouslyForceOverride(...)` immediately after `loadReactNative(this)` (before `ApplicationLifecycleDispatcher.onApplicationCreate(this)`), delegating every other flag to `ReactNativeFeatureFlagsOverrides_RNOSS_Stable_Android()`.

Outcome: Expo prebuild patches `MainApplication.kt` idempotently to disable `enableCustomFocusSearchOnClippedElementsAndroid`, allowing hardware Tab to leave Read's `ScrollView` and reach `ThreadTabs` and docked study-note sheet controls, with unit tests and CI Gradle cache invalidation covering `plugins/**`.
Demo: On the rebuilt `dev-client.yml` (`abi=x86_64`) APK with TalkBack off and a hardware keyboard attached: Tab through Read → focus leaves the `ScrollView` and reaches `ThreadTabs`; open a docked study-note sheet → Tab reaches the sheet's Close button, rows, and actions.
Safety/recovery: Plugin throws loudly if neither `loadReactNative(this)` nor `DefaultNewArchitectureEntryPoint.load()` exists in `MainApplication.kt`, so future Expo SDK upgrades never silently drop the fix. Delegates all other feature flags verbatim to `ReactNativeFeatureFlagsOverrides_RNOSS_Stable_Android()`.

### Files

- `plugins/withAndroidKeyboardFocus.js` — NEW — Pure CommonJS Expo config plugin using `withMainApplication` from `@expo/config-plugins`. Export both default `withAndroidKeyboardFocus` plugin and pure `patchMainApplication(contents)` helper:
  - Idempotently add imports if missing:
    - `import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags`
    - `import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsOverrides_RNOSS_Stable_Android`
    - `import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsProvider`
  - Idempotently inject immediately after `loadReactNative(this)` or `DefaultNewArchitectureEntryPoint.load()` inside `onCreate()` (marked with `// native-keyboard-focus (#152)`):
    ```kotlin
    // native-keyboard-focus (#152): let hardware Tab leave ReactScrollView.
    ReactNativeFeatureFlags.dangerouslyForceOverride(
      object : ReactNativeFeatureFlagsProvider by ReactNativeFeatureFlagsOverrides_RNOSS_Stable_Android() {
        override fun enableCustomFocusSearchOnClippedElementsAndroid(): Boolean = false
      }
    )
    ```
  - Throw an explicit `Error` if neither anchor line is present (and skip re-inserting if `// native-keyboard-focus (#152)` is already present).
- `app.json` — MODIFY — Append `"./plugins/withAndroidKeyboardFocus"` to `expo.plugins` (inherited by `app.config.js` for both dev-client and release builds; preserve `expo.name`, `expo.slug`, and `expo.android.package` pinned by `test/brand.test.ts`).
- `.github/workflows/dev-client.yml` — MODIFY — Add `'plugins/**'` to the Gradle cache `hashFiles(...)` key so future plugin edits invalidate the cache cleanly.
- `.github/workflows/android-apk.yml` — MODIFY — Add `'plugins/**'` to the Gradle cache `hashFiles(...)` key to match `dev-client.yml`.
- `test/androidKeyboardFocusPlugin.test.ts` — NEW — Pure Vitest unit tests exercising `patchMainApplication` directly on: (a) Expo SDK 57 `loadReactNative(this)` `MainApplication.kt` sample, (b) legacy `DefaultNewArchitectureEntryPoint.load()` sample, (c) idempotency (running twice yields identical output), (d) loud throw when neither anchor exists, and (e) asserting `app.json` lists `"./plugins/withAndroidKeyboardFocus"` in `expo.plugins`.

### Tests

- `test/androidKeyboardFocusPlugin.test.ts` — Covers Story #5 (both anchors, idempotency, loud error, `app.json` registration).
- `test/brand.test.ts` — Confirms `app.json` identity and Android package name remain untouched.

### Stop inspecting when

- `app.json` `expo.plugins`, both workflow `hashFiles(...)` lines, and `@expo/config-plugins` `withMainApplication` export are confirmed.
- Local `npx expo prebuild --platform android --no-install` confirms the exact anchor in SDK 57's real generated `MainApplication.kt`.

### Verify

- `npx vitest run test/androidKeyboardFocusPlugin.test.ts test/brand.test.ts`
- `npm test` and `npm run typecheck` (the gate)
- Local prebuild dry-run: run `npx expo prebuild --platform android --no-install`, inspect `android/app/src/main/java/com/sngugi/thread/MainApplication.kt` to verify imports and `dangerouslyForceOverride` block appear right after `loadReactNative(this)` / `DefaultNewArchitectureEntryPoint.load()` and before `ApplicationLifecycleDispatcher.onApplicationCreate(this)`, then remove the generated untracked `android/` directory so `git status` stays clean.
- Foreman / Inspector APK rebuild gate: dispatch `.github/workflows/dev-client.yml` with `abi=x86_64` on `feat/native-keyboard-focus`, install the new dev-client APK on the emulator, confirm clean launch (no `ReactNativeFeatureFlags` startup crash), then verify:
  1. On Read with TalkBack off and a hardware keyboard: Tab past Read's content leaves the `ScrollView` and lands on the bottom tabs (`ThreadTabs`).
  2. With a docked study-note sheet open on Read: Tab leaves Read's `ScrollView` and reaches the sheet's Close button, rows, and actions.
  3. Confirm S01 (`#137`): zero silent scroller Tab stops behind open in-tree sheets in Read (passage & journal), Library, and Memory.

### Done when

- The gate is green, changes stay inside S02's 5 files, and no generated `android/` directory is left in the repo.
- Prebuild dry-run patched `MainApplication.kt` cleanly and unit tests pass for Story #5.
- `dev-client.yml` (`abi=x86_64`) APK rebuild and Inspector emulator checks for Stories #3 and #4 (plus S01's `#137`) are logged in `PROGRESS.md` before merge.
- Rollback: revert S02's commit and rebuild the dev-client / release APK; no user data or schema is affected.

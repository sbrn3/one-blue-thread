# Execute Accessibility: TalkBack focus, docked seal guard & 2.0× large-text layout

Grade: C3 Sliced — 12 files across 5 areas (UI, Settings, Read, Library, Memory + tests), 2 sequential vertical slices, 1 shared hotspot (`src/read/Read.tsx`), zero schema migrations, zero native changes.

## Requirements

GitHub issues covered: **#149**, **#145**, **#159**. Deferred by owner decision to a separate follow-up native plan (`native-keyboard-focus`): **#137** and **#152** (both stem from Android `ReactScrollView` native focusability / RN 0.86's `enableCustomFocusSearchOnClippedElementsAndroid` and require an Expo Android config plugin plus a new dev-client and release APK build).

1. As a TalkBack user cancelling Backup encryption passphrase setup, I want focus to return to the "Encrypt backups" row instead of jumping to Back, so I keep my place in Settings. (#149)
2. As a Night-mode reader in Settings, I want off switches on Backup and Reminder rows to have clear contrast against the dark surface, so I can tell off from on at a glance. (#149 — already fixed in `b1b90b0`, verified on device and pinned in tests)
3. As a hardware-keyboard user opening a headnote sheet, I want Tab to skip the dimmed backdrop scrim, so I never land on an unlabelled focus stop. (#149)
4. As a TalkBack user reading with a docked study-note sheet open, I want to keep reading verses while the Seal is hidden from TalkBack until the sheet closes, so TalkBack never scrolls past the sheet and unlocks the seal unexpectedly. (#159)
5. As a large-text reader (font scale 2.0 on 320–360 dp screens), I want the "Memory" and "Library" headings to fit on one line without mid-word breaks, so page titles stay legible. (#145)
6. As a large-text reader in Library, I want the Covers shelf to switch to 1 column with shrink-to-fit book titles so "Leviticus", "Numbers", and "Deuteronomy" never split mid-word, while staying 2 columns at normal text scale. (#145)
7. As a large-text reader using wrapped Library sub-tabs, I want the active underline to sit directly beneath the selected tab's label (while normal single-row tabs keep the animated moving rule), so I always know which tab is active. (#145)

### Testing decisions

- Vitest runs in a Node environment (no React component rendering). Extract pure layout logic into `src/ui/pageMotion.ts` (`spansWrapped`, `ruleTarget`) and `src/library/shelfLayout.ts` (`shelfColumns`, `bookTitleLines`) so unit tests exercise the exact branching used by components.
- Pin source-level wiring in `test/uiContracts.test.ts` (matching existing repo conventions): `SwitchRow` `rowRef` & Night palette colours, `BackupSection` `focusOn` on Cancel, `HeadnoteSheet` `scrimTap` `focusable={false}`, `Read.tsx` `sealStage` TalkBack hiding when `studyDocked`, heading shrink-to-fit props, `measureTab` passing `y`, and `BookShelf` `shelfColumns` / `bookTitleLines` wiring.
- All TalkBack traversal, hardware-keyboard Tab scrim skip, Night switch contrast, and 320/360 dp font-scale 2.0 layout checks are **device-only**: the builder records them as gaps in `PROGRESS.md` and the Inspector verifies them on the emulator. Never claim a device pass from unit tests.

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

- Branch/worktree/PR policy: build on `feat/accessibility` from `main` after `bible-translations` merges; pure JS (no dev-client APK rebuild); PR merged by Foreman after Inspector device checks pass.
- Hard rules: `events` append-only; migrations additive-only; no `Math.random()`; synthetic data only; never touch release app `com.sngugi.thread` or real user data. A slice that seems to need a migration or native change stops and re-plans.
- Unverifiable steps: TalkBack focus traversal, hardware Tab scrim skip, Night switch contrast, and 320/360 dp font-scale 2.0 layout are device-only; builder records a gap, Inspector verifies on the emulator. Never claim a pass without device evidence.
- Cross-slice integration owner: Foreman.
- Release notes: Fix-only accessibility release (matching `small-bugs` v0.14.17); no `What's new` entry.
- Post-rename paths: All paths below use the canonical layout established by `canonical-names` (`cf2e009`). If running before `canonical-names`, stop and re-check the queue.

## Queue fit

Checked `2026-12-29` against the Build queue (#84). Recommended position: **after `bible-translations` (`59a941a`)**, because it adopts `canonical-names` paths and cleanly stacks after the queued `Read.tsx` and `Library.tsx` changes.

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| `canonical-names` (`cf2e009`) | Renames `src/knot/BackupSection.tsx` → `src/settings/BackupSection.tsx`, `src/flow/HeadnoteSheet.tsx` → `src/read/HeadnoteSheet.tsx`, `src/flow/Flow.tsx` → `src/read/Read.tsx`, `src/knot/MemoryModal.tsx` → `src/memory/MemoryModal.tsx`, `test/ui-contracts.test.ts` → `test/uiContracts.test.ts`. | Queue after it and apply S01–S02 recipes to the canonical paths. |
| `deep-bugs` (`850cd47`) | Touches `src/read/Read.tsx` and `test/uiContracts.test.ts` (seal/session paths, not `sealStage` TalkBack attributes). | Re-read `src/read/Read.tsx` before S01. |
| `everyday-bugs` (`4c70ae3`) | Touches `src/read/Read.tsx`, `src/library/Library.tsx` (`Keyboard.dismiss`), `src/ui/Sheet.tsx`, `test/uiContracts.test.ts`. | Non-overlapping lines; re-read `src/read/Read.tsx` and `src/library/Library.tsx` before S01/S02. |
| `bible-translations` (`59a941a`) | Touches `src/library/Library.tsx` (book page cached-chapter count/dots), `src/read/Read.tsx` (WEB fallback notice + lookahead), `test/uiContracts.test.ts`. | Non-overlapping with S01 (`sealStage`) and S02 (`homeHead`/`tabs`); queue after it and re-read both files. |

No overlap: `housekeeping` (`fd094cd`), `project-kit-sync` (`ee96526`).

## Slices

Run in order. `S01 → S02`

*(No parallel waves: both slices share `test/uiContracts.test.ts`.)*

## S01 — Fix TalkBack Cancel focus, headnote backdrop Tab stop, Night switch verification, and docked-sheet Seal TalkBack guard (#149, #159)

Depends: none. Worker: `slice-builder`.

Outcome: Cancelling backup passphrase setup returns TalkBack focus to "Encrypt backups" (and cancelling encrypted snapshot restore returns focus to the "Recovery on this phone" heading); opening a headnote sheet keeps hardware Tab off the dimmed backdrop; Night off-switch contrast from `b1b90b0` is pinned in tests; and while a study-note sheet is docked over Read, TalkBack keeps reading verses while the Seal is hidden until the docked sheet closes.
Demo: Settings › Backup › toggle "Encrypt backups" → Cancel (TalkBack returns to "Encrypt backups") · Settings › Backup & Reminder in Night mode (off switch clearly legible) · open a headnote sheet with hardware keyboard → Tab skips scrim · Read with docked study sheet + TalkBack → verses stay readable, Seal is unreachable until the sheet closes.
Safety/recovery: Pure focus/accessibility attributes; zero persistence, event-log, or layout changes. `SealZone.tsx` is untouched, keeping all existing pressable and `paneFocusable` contracts intact.

### Files

- `src/ui/SwitchRow.tsx` — MODIFY — Add optional `rowRef?: RefObject<View | null>` to `SwitchRowProps` (import `type RefObject` from `'react'`); pass `ref={rowRef}` to the outer `<Pressable>`. Keep `trackOff: p.edge`, Night `thumbOff: p.ink`, and Night `thumbOn: p.accent` unchanged (already fixed in `study-notes` S03 `b1b90b0`).
- `src/settings/BackupSection.tsx` — MODIFY — Import `useRef` from `'react'` and `focusOn` from `'../ui/Page'`. Create `encryptRowRef = useRef<View | null>(null)` and `recoveryHeadingRef = useRef<Text | null>(null)`. Attach `rowRef={encryptRowRef}` to `<SwitchRow label="Encrypt backups" ... />` and `ref={recoveryHeadingRef}` to the `"Recovery on this phone"` heading `<Text>`. On the `newPassphrase` form's `Cancel` button, call `setNewPassphrase(null); requestAnimationFrame(() => focusOn(encryptRowRef));`. On the `restoreSnapshot` form's `Cancel` button, call `setRestoreSnapshot(null); requestAnimationFrame(() => focusOn(recoveryHeadingRef));`.
- `src/read/HeadnoteSheet.tsx` — MODIFY — On `<Pressable style={styles.scrimTap} onPress={leave} accessible={false} importantForAccessibility="no" />`, add `focusable={false}` so hardware Tab skips the dimmed backdrop stop.
- `src/read/Read.tsx` — MODIFY — On the existing `<View style={styles.sealStage} ...>` wrapper around `<SealZone>` (and dev rehearsal cloth), add `collapsable={false}`, `importantForAccessibility={studyDocked ? 'no-hide-descendants' : 'auto'}`, and `accessibilityElementsHidden={studyDocked}`. Do NOT modify `src/read/SealZone.tsx`.
- `test/uiContracts.test.ts` — MODIFY — Pin: (a) `SwitchRow` exposes `rowRef` wired to `<Pressable ref={rowRef}>` and retains Night `thumbOff: night ? p.ink : p.paper`, `thumbOn: night ? p.accent : p.onAccent`, `trackOff: p.edge`; (b) `BackupSection` passes `rowRef={encryptRowRef}` and calls `focusOn(encryptRowRef)` / `focusOn(recoveryHeadingRef)` on Cancel; (c) `HeadnoteSheet` `scrimTap` sets `focusable={false}`; (d) `Read.tsx` `sealStage` sets `collapsable={false}`, `importantForAccessibility={studyDocked ? 'no-hide-descendants' : 'auto'}`, and `accessibilityElementsHidden={studyDocked}`.

### Tests

- `test/uiContracts.test.ts` — Source contract pins covering Stories #1–#4 using the existing `read(...)` helper.
- No new logic file required in S01. Record TalkBack, hardware Tab, and Night contrast checks as device-only gaps in `PROGRESS.md` for the Inspector.

### Stop inspecting when

- Named symbols (`SwitchRow`, `encryptRowRef`, `scrimTap`, `sealStage`, `studyDocked`) and closest `test/uiContracts.test.ts` pins are found.
- No unexpected caller of `SwitchRow` or `sealStage` crosses the ownership boundary.

### Verify

- `npx vitest run test/uiContracts.test.ts test/appearancePalette.test.ts`
- `npm test` and `npm run typecheck` (the gate)
- Inspector emulator checks:
  1. Settings › Backup: turn on TalkBack, toggle "Encrypt backups" to open the passphrase form, activate Cancel → TalkBack focus returns to "Encrypt backups" (not Back).
  2. Settings › Backup and Settings › Reminder in Night light: confirm an off switch is clearly distinguishable from on (track + thumb contrast).
  3. Open a headnote sheet (Library › book › chapter headnote, or Reading options › headnote) with hardware keyboard → pressing Tab skips the backdrop scrim and moves only between visible controls inside the sheet.
  4. In Read with a docked study-note sheet open and TalkBack on: swipe through verses (still readable behind/above the sheet), confirm focus does NOT land on the Seal and does not unlock the seal while docked; close the docked sheet and confirm the Seal is reachable by TalkBack again.

### Done when

- The gate is green and changes stay inside S01's 5 files.
- Acceptance stories #1–#4 are satisfied in code/contracts; device-only gaps logged clearly in `PROGRESS.md` for the Inspector.
- `SealZone.tsx` is unchanged and all existing `SealZone` contract pins pass.
- Rollback: revert S01's single commit; no state or schema is affected.

## S02 — Fix font scale 2.0 heading breaks, wrapped Library sub-tab underline, and 1-column Covers shelf (#145)

Depends: S01. Worker: `slice-builder`.

Outcome: At font scale 2.0 on 320–360 dp screens, the "Memory" and "Library" page headings stay on one line with zero mid-word breaks; Library's wrapped sub-tabs fall back cleanly to the selected tab's own underline directly beneath its label (keeping the animated `MovingRule` when all 4 tabs fit on one row at scale 1.0); and Library's Covers shelf switches to 1 column at `fontScale >= 1.7` on narrow screens (`width < 520`) with shrink-to-fit book titles so "Leviticus", "Numbers", and "Deuteronomy" never split mid-word.
Demo: Set emulator to 320 dp / 360 dp width and `font_scale 2.0` → open Memory ("Memory" intact) → open Library ("Library" intact, select each of the 4 wrapped sub-tabs and verify the underline sits beneath that exact label, scroll Covers shelf in 1 column and verify "Leviticus", "Numbers", "Deuteronomy", "1 Thessalonians" have no mid-word breaks) → reset `font_scale 1.0` → verify 2-column Covers and smooth `MovingRule` slide.
Safety/recovery: Pure responsive layout and pure geometry helpers; `FlatList` key includes `${layout}-${columns}` so React Native cleanly remounts when `numColumns` changes without crashing.

### Files

- `src/ui/pageMotion.ts` — MODIFY — Add optional `y?: number` to `Span`. Export pure `spansWrapped(spans: readonly (Span | undefined)[]): boolean` returning `true` if any two finite measured `y` values differ by more than `4`. Update `ruleTarget(spans, selected)` to return `null` when `spansWrapped(spans)` is `true` (leaving single-row behaviour identical when `y` is omitted or all on one row).
- `src/library/shelfLayout.ts` — NEW — Pure Node-testable helper (no React Native imports):
  - `export const SINGLE_COLUMN_FONT_SCALE = 1.7;`
  - `export const SINGLE_COLUMN_MAX_WIDTH = 520;`
  - `export function shelfColumns(layout: 'covers' | 'list', width: number, fontScale: number): 1 | 2` — returns `1` when `layout === 'list'` or `(fontScale >= SINGLE_COLUMN_FONT_SCALE && width < SINGLE_COLUMN_MAX_WIDTH)`, else `2`.
  - `export function bookTitleLines(name: string): 1 | 2` — returns `name.includes(' ') ? 2 : 1` (single-word titles stay 1 line with shrink-to-fit; multi-word titles may wrap at spaces up to 2 lines).
- `src/library/Library.tsx` — MODIFY —
  - On `<Text ref={top ? titleRef : undefined} style={[styles.pageTitle, t?.pageTitle]} accessibilityRole="header">Library</Text>`, add `numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}`.
  - Add `minWidth: 0` to `styles.pageTitle`.
  - In the sub-tab `onLayout`, pass `{ x: e.nativeEvent.layout.x, y: e.nativeEvent.layout.y, width: e.nativeEvent.layout.width }` to `measureTab`, and include `s[i]?.y === span.y` in `measureTab`'s equality check.
- `src/library/BookShelf.tsx` — MODIFY — Import `useWindowDimensions` from `'react-native'` and `{ bookTitleLines, shelfColumns }` from `'./shelfLayout'`. Inside `BookShelf`, read `const { width, fontScale } = useWindowDimensions();` and `const columns = shelfColumns(layout, width, fontScale);`. Update `<FlatList>` to `key={`${layout}-${columns}`}`, `numColumns={columns}`, `columnWrapperStyle={columns === 2 ? styles.shelfRow : undefined}`. Pass `singleColumn={columns === 1}` to `<Volume>`, applying `styles.singleVolume` (`marginBottom: tokens.space[6]`) when `singleColumn` is `true`. On `Volume`'s title `<Text>`, add `numberOfLines={bookTitleLines(book.name)} adjustsFontSizeToFit minimumFontScale={0.6}`.
- `src/memory/MemoryModal.tsx` — MODIFY — On `<Text ref={headingRef} style={[styles.bigTitle, t?.bigTitle]} accessibilityRole="header">Memory</Text>`, add `numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}`. Add `minWidth: 0` to `styles.bigTitle`.
- `test/pageMotion.test.ts` — MODIFY — Add unit tests for `spansWrapped` (single row, omitted `y`, 2-row wrap with `> 4` pt delta, partial/undefined spans, non-finite `y`) and `ruleTarget` returning `null` when wrapped while continuing to return the selected span when on one row.
- `test/shelfLayout.test.ts` — NEW — Unit tests for `shelfColumns` (list always 1, covers at 1.0/1.69 on 320–360 dp = 2, covers at 1.7/2.0 on 320–519 dp = 1, covers at 2.0 on tablet `width >= 520` = 2) and `bookTitleLines` (`'Leviticus'`, `'Numbers'`, `'Deuteronomy'` → 1; `'1 Thessalonians'`, `'Song of Solomon'` → 2).
- `test/uiContracts.test.ts` — MODIFY — Pin heading shrink-to-fit props in `MemoryModal.tsx` and `Library.tsx`, `measureTab` passing `y` in `Library.tsx`, and `BookShelf.tsx` using `shelfColumns`, `bookTitleLines`, `key={\`${layout}-${columns}\`}`, and `adjustsFontSizeToFit`.

### Tests

- `test/pageMotion.test.ts` — Extend existing pure geometry test file with `spansWrapped` and wrapped `ruleTarget` cases.
- `test/shelfLayout.test.ts` — New pure unit test file covering `shelfColumns` and `bookTitleLines` boundaries.
- `test/uiContracts.test.ts` — Contract pins covering Stories #5–#7.

### Stop inspecting when

- Named symbols (`ruleTarget`, `Span`, `measureTab`, `pageTitle`, `bigTitle`, `Volume`, `FlatList`) and `test/pageMotion.test.ts` / `test/uiContracts.test.ts` are found.
- No unexpected caller of `ruleTarget` assumes wrapped spans should still produce a `MovingRule` target.

### Verify

- `npx vitest run test/pageMotion.test.ts test/shelfLayout.test.ts test/uiContracts.test.ts`
- `npm test` and `npm run typecheck` (the gate)
- Inspector emulator checks:
  1. At 320 dp and 360 dp width with `font_scale 2.0`: open Memory → `"Memory"` sits on one line with zero mid-word break.
  2. At 320 dp and 360 dp width with `font_scale 2.0`: open Library → `"Library"` sits on one line with zero mid-word break.
  3. Same settings: tap each of the 4 wrapped Library sub-tabs (both rows) → the accent underline sits directly beneath the selected tab's label every time, never under the wrong label.
  4. Same settings: scroll Library › Covers → books display in 1 column, and `"Leviticus"`, `"Numbers"`, `"Deuteronomy"`, and `"1 Thessalonians"` show zero mid-word breaks.
  5. Reset `font_scale 1.0`: confirm Library › Covers returns to 2 columns and switching Library sub-tabs still animates the single `MovingRule`.

### Done when

- The gate is green and changes stay inside S02's 8 files.
- Acceptance stories #5–#7 are satisfied in code/tests/contracts; device-only checks logged in `PROGRESS.md` for the Inspector.
- Rollback: revert S02's single commit; no state or schema is affected.

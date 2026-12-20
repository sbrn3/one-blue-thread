# Edition fidelity — Stage B Outcome (`v0.14.1`)

Completed 2026-12-20 on `feat/edition-fidelity-b` (branched from `main` at `f6618f1`, `v0.14.0`).

## Slices shipped

- **F6 — Night everywhere (`42abcc1`):**
  - Wrapped `EditionShell` (`Flow`, `Knot`, `MemoryTab`, `Library`, `ThreadTabs`) inside `<ReaderTone>` in `src/ui/EditionRoot.tsx`.
  - Updated `src/ui/Page.tsx` so non-review pages follow the active palette; `tone="review"` keeps `reviewGround` and resets `ReaderPalette`.
  - Wired `ReaderStatusBar` to use light icons under Night across every tab as well as during review.
  - Expanded `test/appearancePalette.test.ts` to cover all 38 reader-only and shared files.
  - Verified on AVD `edition` (`emulator-5554`, CI run `50567787047`): `read-night`, `sheet-night`, `settings-night`, `memory-night`, `library-night` matched `*-h22.png`.

- **F7 — Reader and Memory home (`1e36855`):**
  - Drop cap renders on verse 1 even when a dictionary term starts at offset 0 (Psalm 23:1 `"Yahweh"`), keeping `"ahweh"` linked via `renderWords` offset clamping.
  - Removed `src/flow/ThreadRail.tsx`, `src/ui/rail.ts`, and `test/rail.test.ts`; kept the edge-to-edge seal line in `SealZone.tsx` with symmetric gutters.
  - Removed the floating bottom-right gear from `Knot.tsx` and unused `src/knot/KnotIcon.tsx`; added Settings gear + attention dot to Read, Memory, and Library headers.
  - Updated Memory home: `+` and gear header (no `"‹ Back"`), full-bleed blue `#162E76` hero with inner padding and gold `RecallRosette` (`src/ui/art/geometry.ts`, `Binding.tsx`), and moved Suggested batch size to Settings (`'memory'` page in `src/state/navigation.ts` and `src/knot/MoreSection.tsx`).
  - Reverted accidental `docs/plans/interface-audit/edition/index/manifest.json` reformat from `42abcc1`.

- **F7 bugfix + F8 — Journal, book page, Settings (`d71b866`):**
  - Fixed bug caught on emulator where `IconButton onPress={onOpenSettings}` passed `GestureResponderEvent` as `page`, opening a blank Settings subpage (`openSettings` and `reduceSettings` now guard `typeof page === 'string'`; callers wrap `() => onOpenSettings()`). Added regression test in `test/navigation.test.ts`.
  - Adjusted Memory hero rosette (`width={168}`, `top: -12`) so it sits neatly beside the headline.
  - Removed stale `"and counts as a change to your routine for the experiments."` copy from `src/knot/TranslationSection.tsx`.
  - Updated Reading journal headings (`WeaveZone.tsx`, `DismissalZone.tsx`) to Newsreader Display serif and replaced bare post-seal buttons with full-width `RuledRow` actions.
  - Verified on AVD `edition` (`emulator-5554`, CI run `50571361069`):
    - Settings opened cleanly from Memory and Library headers (`Suggested batch size` stepper works).
    - `memory-due-night`, `memory-due-day` match `scene2-memory-h22/h12.png`.
    - `journal-night`, `journal-day` match `scene3-journal-h22/h12.png`.
    - `book-night`, `book-day` match `scene3-journal-h22/h12.png`.

## Verification

- Local gate on `d71b866`: **65/65 test files, 1,134 passed | 1 todo**, `npm.cmd run typecheck` clean.
- Synthetic data only on `emulator-5554`; owner's phone (`ZY22KR4XFF`) untouched.

## Minor follow-ups (non-blocking)

- React Native Android renders dotted underlines on nested `<Text>` dictionary cues in `ScriptureZone` as solid white underlines matching ink.
- Post-seal `Read again` subtitle uses `bookName` (`Psalms 23`) instead of `chapterBookName` (`Psalm 23`).
- `docs/plans/edition-fidelity/exec.md` still mentions `v0.13.2` for stage B from before `match-the-mockup` shipped as `v0.14.0`; stage B ships as `v0.14.1`.

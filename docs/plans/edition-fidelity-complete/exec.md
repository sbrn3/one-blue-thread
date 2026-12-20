# Edition fidelity complete: exec

Goal: close every remaining visual and structural gap between the installed app (`v0.14.1`) and all 6 illustrated-edition mockup scenes (`scene0`–`scene5`, Day & Night), implementing the owner's 2026-12-20 decisions. Ships as **`v0.14.2`**.

Reference renders come from:
- `node docs/plans/interface-audit/edition/index.cjs --screens --hour=12`
- `node docs/plans/interface-audit/edition/index.cjs --screens --hour=22`

They land in `docs/plans/interface-audit/edition/index/screens/` (gitignored). The mockup's source is in `docs/plans/interface-audit/edition/index/` (`js/`, `styles.css`).

## Owner decisions (2026-12-20)

- **Settings:** full-screen `Settings` page with `<` back and leading row icons (matches `js/preferences.js`); drops the 85% bottom sheet, selvedge ticks, and mini loom cloth.
- **Seal & Reading journal:** keep hold-to-seal (with two-tap fallback); replace the inline loom bolt (`WeaveZone`) and mid-book next-book radio picker with the mockup's clean Reading journal (`BookCloth` woven sky cloth, date eyebrow, serif chapter title, `"Reading sealed"`, 3 icon `RuledRow`s, `"→ Go to Memory"`). The next-book picker and book-end promotion offer appear only when a book is finished (`justFinishedBook !== null`).
- **Dictionary words in Scripture:** keep inline dictionary taps in verses, styled with a subtle colour/tint instead of Android's solid underline (no `textDecorationLine: 'underline'`).
- **Queue order:** ahead of `prayer-list` on issue `#84`.
- **Carried forward from Stage B:** thread rail stays removed; Suggested batch size stays in Settings; outlines keep ≥3:1 contrast (`edge`); reading counts line (`"verses 1–6 · day 1 in Psalms"`) stays.

## Verification, every slice

1. `npm.cmd test -- --reporter=dot` and `npm.cmd run typecheck`, both green.
2. Build x86_64 APK via `gh workflow run android-apk.yml --ref <branch> -f abi=x86_64`, download `one-blue-thread-apk`, and install on AVD `edition` (`-s emulator-5554`).
3. Capture **both Day and Night** screenshots of every touched screen using synthetic data only (`meta.appearance_light = 'day'` / `'night'`).
4. Inspect every screenshot side-by-side against the matching mockup renders before committing or advancing. Never touch `ZY22KR4XFF` (`com.sngugi.thread` holds real data).

## Slices

| # | Slice | Focus |
|---|---|---|
| S01 | Full-screen Settings page | Full-screen `<Page>` Settings modal with `<` back and leading icons on every row |
| S02 | Clean Reading journal & subtle verse cues | Subtle tinted inline dictionary taps; `BookCloth` woven sky; clean Reading journal |
| S03 | Memory subpages & hero rosette | Rosette clearance; `Browse cards`, `Saved for later`, `Card details` matching mockup |
| S04 | Full-app visual audit & fixes | Screenshot & fix every remaining screen (First use, `Aa`/Light, Study, Review, Library) |
| S05 | Complete 6-scene sign-off & `v0.14.2` | Final Day/Night pass of all 6 scenes; What's new & docs; PR, merge, tag `v0.14.2` |

---

## S01 — Full-screen Settings page

Files: `src/knot/Knot.tsx`, `src/knot/MoreSection.tsx`, `src/ui/LineIcon.tsx`, `test/ui-contracts.test.ts` (plus any test touching `Knot.tsx` / `MoreSection.tsx`).

- Replace the 85% rounded bottom sheet (`styles.sheet`, `styles.backdrop`, `Selvedge`, `HeadingWeft`, compact `WeaveZone`, mono `Close`) with a full-screen `<Page>` inside the `<Modal>` (preserving `GestureHandlerRootView`, `onRequestClose={back}`, `accessibilityViewIsModal`, safe-area insets, and `ReaderTone`).
- Header uses `<PageHeader>`: `<` back icon closes Settings from the index and returns to the index from any subpage.
- Add missing mockup line icons to `src/ui/LineIcon.tsx` as needed (e.g. `sliders`, `sky`) and give every `RuledRow` on `SettingsIndex` a leading icon matching `js/preferences.js`.
- Keep all existing behaviours intact: Support-only attention dot, paused/resume reminder banner, dev seal rehearsal row, dirty-page `Keep editing` / `Discard` confirmation, single `knot_open` event per visit, hardware Back, and `useReaderPalette()` Night support.
- Update `test/ui-contracts.test.ts` for the full-screen Settings contract.
- Verify on emulator: Settings index + subpages (Reading light, Bible translation, Suggested batch size, Safekeeping) in Day & Night, opened from Read, Memory, and Library.

---

## S02 — Clean Reading journal & subtle verse dictionary cues

Files: `src/ui/art/Binding.tsx`, `src/flow/ScriptureZone.tsx`, `src/flow/Flow.tsx`, `src/flow/DismissalZone.tsx`, `src/ui/EditionRoot.tsx`, `test/ui-contracts.test.ts`, `test/appearancePalette.test.ts` (delete `src/flow/WeaveZone.tsx` if unreachable after the swap).

- **Subtle dictionary cues (`ScriptureZone.tsx`):** remove `textDecorationLine: 'underline'` / `textDecorationStyle: 'dotted'` / `textDecorationColor` on `styles.term`; apply a subtle colour tint from the active reading palette (`palette.accent` or blended tint that stays legible and distinguishable in Dawn, Day, Dusk, and Night without harsh underlines). Keep inline dictionary tap behaviour intact.
- **`BookCloth` component (`src/ui/art/Binding.tsx`):** port mockup `js/bookCloth.js` using the existing `<Engraving cloth={dye} />`, woven top/bottom bands & braid, gold closing seal strand, and fringe.
- **Clean Reading journal (`Flow.tsx`, `DismissalZone.tsx`, `EditionRoot.tsx`):**
  - Keep `SealZone` hold-to-seal (with two-tap fallback) and full-width seal line.
  - Replace the inline `WeaveZone` bolt, mid-book next-book radio picker, `"Psalms · 15% through"`, and `"Now close the app."` clutter with the mockup's Reading journal (`js/finish.js`, `scene3-journal`, `scene5-artwork`):
    - date eyebrow (formatted logical day);
    - serif chapter title using `chapterBookName` (singular `"Psalm 23"`, never `"Psalms 23"`);
    - `<BookCloth>` (or `<Ornament>` when artwork is off);
    - serif `"Reading sealed"` heading + supporting line;
    - 3 icon `RuledRow`s: `Write a headnote` (`"A thought to return to"`), `Learn a passage` (`"Choose the verses to remember"`), `Read again` (singular `"Psalm 23"`);
    - `"→ Go to Memory"` link action navigating to the Memory tab.
  - Keep the next-book `BookPicker` and book-end promotion offer **only** when `justFinishedBook !== null`.
  - Clean up `WeaveZone.tsx` if no longer reachable (satisfy `test/ui-contracts.test.ts` reachability check).
- Verify on emulator: Read verses (tinted dictionary words, no solid underlines) + sealed Reading journal (Day & Night, artwork on & off) against `scene0`, `scene3-journal`, and `scene5-artwork`.

---

## S03 — Memory subpages & hero rosette polish

Files: `src/knot/MemoryModal.tsx`, `test/ui-contracts.test.ts`.

- **Memory hero rosette:** reposition/resize `<RecallRosette>` in `MemoryHome` so it sits cleanly in the upper-right of the `#162E76` blue due band without overlapping behind the cream `"Review now →"` / `"Choose a passage →"` button.
- **`Browse cards` (`js/cards.js`, `scene2-memory`):** `<` back icon + `+` (`Add a passage`) header icon button; underlined `All · Due · Paused · Buried` tab bar (matching Library's tab bar style, not pill `ChoiceChip`s); `studySlip` rows with large Newsreader serif reference, muted state subtitle (`Review · Due now`), and trailing `FlowArrow`.
- **`Saved for later` & `Card details` (`js/cards.js`):** `<` back icon (plus `pen` edit icon on Card details); serif reference, quoted passage with source credit, recall mode label, and icon `RuledRow` actions (`Edit card`, `Pause/Resume card`, `Unbury now` when buried, `Delete card` danger).
- Verify on emulator: Memory home (empty + due), Browse cards (tabs + rows), Card details, and Saved for later in Day & Night.

---

## S04 — Full-app visual audit of remaining screens & fixes

Capture Day & Night screenshots on AVD `edition` of every screen not covered in S01–S03 and compare side-by-side against the mockup:

1. **First use** (fresh install): Welcome, Choose a book, Your first reading vs `scene4-first-use`.
2. **`Aa` (Reading appearance) & Reading light picker sheets** vs mockup.
3. **Study notes & Bible dictionary** (article + search pages) vs `scene1-verse-study`.
4. **Memory Review** (front cloze + revealed back + rating bar) vs `scene2-memory`.
5. **Library** (Books covers + list, Headnotes with real entry, Saved with real bookmark, Reading history, Book page) vs `scene0` & `scene3-journal`.

Fix every layout, typography, icon, contrast, or header mismatch found, then re-build x86_64 APK and re-verify fixed screens in Day & Night.

---

## S05 — Complete 6-scene Day & Night sign-off & `v0.14.2` release

- Final Day & Night screenshot pass across all 6 mockup scenes (`scene0`–`scene5`) on the final branch commit.
- Add `v0.14.2` entry to `src/whatsNew/index.ts` (1–3 lines, each ≤120 chars).
- Write `docs/plans/edition-fidelity-complete/OUTCOME.md`, update `STATUS.md`, `ROADMAP.md`, `JOURNAL.md`, and `docs/plans/README.md`.
- Run `npm.cmd test -- --reporter=dot` and `npm.cmd run typecheck` — both green.
- Open PR, verify issue `#84`, merge with `gh pr merge --merge --match-head-commit <sha>`, wait for `main` arm64 APK CI build, tag `v0.14.2`, verify GitHub Release asset `one-blue-thread.apk`, update issue `#84`.

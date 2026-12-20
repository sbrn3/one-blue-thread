# Edition fidelity complete: exec

Goal: close every remaining visual and structural gap between the installed app (`v0.14.1`) and all 6 illustrated-edition mockup scenes (`scene0`–`scene5`, Day & Night), implementing the owner's 2026-12-20 decisions. Full screen-by-screen evidence from the live emulator sweep is in [`differences.md`](differences.md). Ships as **`v0.14.2`**.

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

- **Local gate:** `npm.cmd test -- --reporter=dot` and `npm.cmd run typecheck`, both green.
- **Fast visual loop (S01–S04):** use the **x86_64 dev-client + local Metro loop** (`com.sngugi.thread.dev`, built once via `dev-client.yml -f abi=x86_64`, run `50579672727`):
  1. Start Metro with `APP_VARIANT=development npx.cmd expo start --dev-client --lan --port 8081`.
  2. `adb -s emulator-5554 reverse tcp:8081 tcp:8081` and open `exp+thread-dev://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081`.
  3. Capture **both Day and Night** screenshots of every touched screen via synthetic data only (`meta.appearance_light = 'day'` / `'night'` in `com.sngugi.thread.dev`'s DB). Changes reload in ~2 seconds with no 8-minute CI build.
- **Final release check (S05):** build one `x86_64` release APK via `android-apk.yml -f abi=x86_64`, install on `emulator-5554`, and confirm all 6 scenes pass in Day & Night before merge/tag.
- Never touch `ZY22KR4XFF` (`com.sngugi.thread` holds real data).

## Slices

| # | Slice | Focus |
|---|---|---|
| S01 | Full-screen Settings page | Full-screen `<Page>` Settings modal with `<` back and leading icons on every row |
| S02 | Clean Reading journal & subtle verse cues | Subtle tinted inline dictionary taps; `BookCloth` woven sky; clean Reading journal |
| S03 | Memory subpages & hero rosette | Rosette clearance; `Browse cards`, `Saved for later`, `Card details` matching mockup |
| S04 | Audit bugfixes & polish | Status bar bugs, `Aa`/Light chip wrap, Dictionary rows/title, Library list, Review bar |
| S05 | Complete 6-scene sign-off & `v0.14.2` | Final x86_64 release APK Day/Night pass of all 6 scenes; What's new & docs; PR, merge, tag `v0.14.2` |

---

## S01 — Full-screen Settings page

Files: `src/knot/Knot.tsx`, `src/knot/MoreSection.tsx`, `src/ui/LineIcon.tsx`, `test/ui-contracts.test.ts` (plus any test touching `Knot.tsx` / `MoreSection.tsx`).

- Replace the 85% rounded bottom sheet (`styles.sheet`, `styles.backdrop`, `Selvedge`, `HeadingWeft`, compact `WeaveZone`, mono `Close`) with a full-screen `<Page>` inside the `<Modal>` (preserving `GestureHandlerRootView`, `onRequestClose={back}`, `accessibilityViewIsModal`, safe-area insets, and `ReaderTone`).
- Header uses `<PageHeader>`: `<` back icon closes Settings from the index and returns to the index from any subpage.
- Add missing mockup line icons to `src/ui/LineIcon.tsx` as needed (e.g. `sliders`, `sky`) and give every `RuledRow` on `SettingsIndex` a leading icon matching `js/preferences.js`.
- Keep all existing behaviours intact: Support-only attention dot, paused/resume reminder banner, dev seal rehearsal row, dirty-page `Keep editing` / `Discard` confirmation, single `knot_open` event per visit, hardware Back, and `useReaderPalette()` Night support.
- Update `test/ui-contracts.test.ts` for the full-screen Settings contract.
- Verify on Metro/emulator: Settings index + subpages (`Reading light`, `Bible translation`, `Suggested batch size`, `Safekeeping`) in Day & Night, opened from Read, Memory, and Library.

---

## S02 — Clean Reading journal & subtle verse dictionary cues

Files: `src/ui/art/Binding.tsx`, `src/flow/ScriptureZone.tsx`, `src/flow/Flow.tsx`, `src/flow/DismissalZone.tsx`, `src/ui/EditionRoot.tsx`, `test/ui-contracts.test.ts`, `test/appearancePalette.test.ts` (delete `src/flow/WeaveZone.tsx` if unreachable after the swap).

- **Subtle dictionary cues (`ScriptureZone.tsx`):** remove `textDecorationLine: 'underline'` / `textDecorationStyle: 'dotted'` / `textDecorationColor` on `styles.term`; apply a subtle colour tint from the active reading palette (`palette.accent` or blended tint legible and distinguishable in Dawn, Day, Dusk, and Night without harsh underlines). Keep inline dictionary tap behaviour intact.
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
- Verify on Metro/emulator: Read verses (tinted dictionary words, no solid underlines) + sealed Reading journal (Day & Night, artwork on & off) against `scene0`, `scene3-journal`, and `scene5-artwork`.

---

## S03 — Memory subpages & hero rosette polish

Files: `src/knot/MemoryModal.tsx`, `test/ui-contracts.test.ts`.

- **Memory hero rosette:** reposition/resize `<RecallRosette>` in `MemoryHome` so it sits cleanly in the upper-right of the `#162E76` blue due band without overlapping behind the cream `"Review now →"` / `"Choose a passage →"` button.
- **`Browse cards` (`js/cards.js`, `scene2-memory`):** `<` back icon + `+` (`Add a passage`) header icon button; underlined `All · Due · Paused · Buried` tab bar (matching Library's tab bar style, not boxed `ChoiceChip`s); `studySlip` rows with large Newsreader serif reference, muted state subtitle (`Review · Due now`), and trailing `FlowArrow`.
- **`Saved for later` & `Card details` (`js/cards.js`):** `<` back icon (plus `pen` edit icon on Card details); serif reference, quoted passage with source credit, recall mode label, and icon `RuledRow` actions (`Edit card`, `Pause/Resume card`, `Unbury now` when buried, `Delete card` danger).
- Verify on Metro/emulator: Memory home (empty + due), Browse cards (tabs + rows), Card details, and Saved for later in Day & Night.

---

## S04 — Audit bugfixes & polish (from live 6-scene sweep)

Files: `src/ui/Sheet.tsx`, `src/ui/Appearance.tsx`, `src/onboarding/OnboardingFlow.tsx` (or `src/onboarding/screens/PremiseScreen.tsx`), `src/study/DictionaryLibrary.tsx`, `src/library/BookShelf.tsx`, `src/review/ReviewCard.tsx`.

1. **Modal/Sheet status bar bug (`Sheet.tsx`, `Appearance.tsx`):** render `<StatusBar style={resolved === 'night' ? 'light' : 'dark'} />` inside sheets/modals so Day-light `Reading settings` (`Aa`), `Reading light`, `Study notes`, and `Bible dictionary` show dark icons instead of invisible white icons on cream paper.
2. **Welcome status bar bug (`OnboardingFlow.tsx` / `PremiseScreen.tsx`):** set `<StatusBar style="light" />` on the dark royal blue Welcome screen (`#162E76`).
3. **`Aa` & `Reading light` chip wrapping (`Appearance.tsx`):** adjust chip padding/layout so all 4 text-size chips fit cleanly on one row without orphaning `Largest`, and the 5 light chips fit cleanly without orphaning `Night`; verify `Reading light` sheet height and top edge don't clip over `Psalm 23`.
4. **Dictionary search & article (`DictionaryLibrary.tsx`):** add trailing chevrons (`RuledRow`) to dictionary search results; remove redundant uppercase `SHEPHERD` subheading right beneath the serif `Shepherd` article title.
5. **Library list view (`BookShelf.tsx`):** clean up `"Resume Psalm 23"` floating between `Psalms` and `Genesis` (fold into `Psalms` row or add a proper separator/spacing).
6. **Memory Review rating bar (`ReviewCard.tsx`):** replace the 4 separate rounded bordered cards with the mockup's unified hairline-divided strip (`borderTop`/`borderBottom`, vertical dividers, peach `Again` text, cream `Good` highlight).

Verify all 6 items on Metro/emulator in Day & Night.

---

## S05 — Complete 6-scene sign-off & `v0.14.2` release

- Build one `x86_64` release APK (`android-apk.yml -f abi=x86_64`), install on `emulator-5554`, and confirm all 6 mockup scenes (`scene0`–`scene5`) pass in Day & Night with no regressions.
- Add `v0.14.2` entry to `src/whatsNew/index.ts` (1–3 lines, each ≤120 chars).
- Write `docs/plans/edition-fidelity-complete/OUTCOME.md`, update `STATUS.md`, `ROADMAP.md`, `JOURNAL.md`, and `docs/plans/README.md`.
- Run `npm.cmd test -- --reporter=dot` and `npm.cmd run typecheck` — both green.
- Open PR, verify issue `#84`, merge with `gh pr merge --merge --match-head-commit <sha>`, wait for `main` arm64 APK CI build, tag `v0.14.2`, verify GitHub Release asset `one-blue-thread.apk`, update issue `#84`.

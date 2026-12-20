# v0.14.1 against the illustrated-edition mockup (complete 6-scene sweep)

Captured 2026-12-20 on AVD `edition` (`emulator-5554`, Pixel 7, 1080×2400) using the live **x86_64 dev-client + Metro loop** (`com.sngugi.thread.dev`, CI run `50579672727`) plus `v0.14.1` release screenshots (F6–F8). Synthetic data only (fresh install → First use → Psalm 23 → 2 Memory cards + 1 bookmark). Compared against `docs/plans/interface-audit/edition/index/screens/scene0..scene5-*-h12.png` and `-h22.png`.

## Already matches mockup

- **First use — Choose a book:** `Book or reference` input (`Try Mark 4:39`), canonical list with leading book icons and chevrons.
- **First use — Your first reading:** book cover with emblem, serif title, `Starting chapter` dropdown, `Bible translation` row, blue underlined primary CTA (`Open Genesis 1`).
- **Reader — header, sky, title, drop cap:** date + light glyph, `Aa` + gear header, serif italic `Psalm 23`, `WEB` dropdown, sky engraving, rust/peach `Y` drop cap on Psalm 23:1, clean left edge (no rail), no floating gear, full-width seal line.
- **Verse sheet:** cream/night sheet with top rule, serif `Psalm 23:2`, verse quote, source line, `Add to Memory` primary button, icon rows (`Select a passage`, `Study notes`, `Write a note`, `Save bookmark`, plus app-specific `Later`).
- **Study notes page:** serif `Psalm 23:2`, quote, source, `Look up a word`, serif `Tyndale study notes` heading, clean body copy (status bar bug listed under S04).
- **Library — Books covers, Saved, Book page:** Newsreader Display `Library` title, unique book dyes/emblems with cream page edges, clean `Saved` bookmark rows, `BookPage` cover + `Continue Psalm 23` + Chapters grid (Day & Night).
- **Memory Review — header, rosette band, cloze front & back:** `✕ MEMORY REVIEW` mono header, full-width gold rosette + crossed threads band, italic gold `Psalm 23:2`, large Newsreader cloze/answer, `2 New  0 Learning  0 Review`, cream `Show answer →` CTA (rating bar polish listed under S04).

## Remaining gaps by slice

### S01 — Full-screen Settings page (owner decision, 2026-12-20)

- Current `Knot.tsx` opens as an 85% rounded bottom sheet with selvedge ticks, `HeadingWeft`, mini `WeaveZone` cloth, mono `Close`, and iconless rows.
- Mockup (`js/preferences.js`): full-screen `Settings` page with `<` back icon (closes from index, returns to index from subpages) and leading line icons on every row.

### S02 — Clean Reading journal & subtle verse dictionary cues (owner decisions, 2026-12-20)

- **Inline dictionary cues (`ScriptureZone.tsx`):** React Native Android renders dotted underlines on nested `<Text>` spans (`Yahweh`, `shepherd`, `soul`, `the`) as harsh solid underlines. Replace with a subtle palette colour/tint (no underline) while keeping inline dictionary taps.
- **Post-seal Reading journal (`Flow.tsx`, `DismissalZone.tsx`, `Binding.tsx`):** keep `SealZone` hold-to-seal (with two-tap fallback) and full-width seal line. Replace the inline `WeaveZone` loom bolt, mid-book `"WHAT'S NEXT, AFTER PSALMS?"` radio picker, `"Psalms · 15% through"`, `"Now close the app."`, and plural `"Psalms 23"` on `Read again` with the mockup's clean Reading journal (`js/finish.js`, `scene3-journal`, `scene5-artwork`): date eyebrow, singular serif `"Psalm 23"`, `BookCloth` woven sky cloth (or `Ornament` when artwork is off), `"Reading sealed"`, 3 icon `RuledRow`s, and `"→ Go to Memory"`. Keep next-book picker + book-end promotion offer only when `justFinishedBook !== null`.

### S03 — Memory home rosette & subpages (`src/knot/MemoryModal.tsx`)

- **Hero rosette:** on `MemoryHome`, `<RecallRosette>` still overlaps behind the right edge of the cream `"Review now →"` / `"Choose a passage →"` button. Move/resize so it sits cleanly in the upper-right beside the headline.
- **`Browse cards` (`scene2-memory`, `js/cards.js`):** currently uses right-aligned mono `"‹ Memory"`, 4 boxed `ChoiceChip`s with checkmarks (`All / Due / Paused / Buried`), and small sans rows with `>` chevrons. Replace with `<` back + `+` header icons, underlined tab bar, and large Newsreader serif `studySlip` rows + trailing `FlowArrow`.
- **`Card details` (`js/cards.js`):** currently uses right-aligned mono `"‹ Browse"` and 5 stacked big outlined buttons (`Preview`, `Edit verses`, `Pause card`, `Start over`, `Delete`). Replace with `<` back + `Card details` + `pen` edit icon header, serif reference + quote + source credit, recall mode label, and icon `RuledRow` actions (`Edit card`, `Pause/Resume card`, `Unbury now`, `Delete card` danger).
- **`Saved for later`:** replace mono `"‹ Memory"` header with `<` back icon header and clean rows.

### S04 — Bugs & polish caught by the live 6-scene sweep

1. **White status-bar icons on Day `<Sheet>` / `<Modal>` (`src/ui/Sheet.tsx` / `src/ui/Appearance.tsx`):** `Reading settings` (`Aa`), `Reading light`, `Study notes`, and `Bible dictionary` show nearly invisible white status-bar clock/icons on cream paper in Day light. Render `<StatusBar style={resolved === 'night' ? 'light' : 'dark'} />` inside sheets/modals so Android matches the modal ground.
2. **Dark status-bar icons on Welcome screen (`src/onboarding/OnboardingFlow.tsx` / `PremiseScreen.tsx`):** Welcome has a dark royal blue ground (`#162E76`) but renders dark status-bar icons. Set `<StatusBar style="light" />` on Welcome.
3. **`Aa` (`Reading settings`) & `Reading light` chip wrapping (`src/ui/Appearance.tsx`):** `Largest` wraps orphaned onto a second row on `Reading settings`, and `Night` wraps orphaned onto a second row on `Reading light`. Tighten chip layout/padding so all 4 text sizes fit on one row and the 5 lights fit cleanly; also verify `Reading light` sheet height and top edge don't clip/peek over `Psalm 23`.
4. **Dictionary search & article (`src/study/DictionaryLibrary.tsx`):** search result rows lack trailing chevrons (`RuledRow`); article shows a redundant uppercase `SHEPHERD` label right beneath the serif `Shepherd` title.
5. **Library list view (`src/library/BookShelf.tsx`):** `"Resume Psalm 23"` link floats awkwardly between `Psalms` and `Genesis` with no rule/polish. Fold cleanly into the `Psalms` row or add a proper separator.
6. **Memory Review rating bar (`src/review/ReviewCard.tsx`):** currently renders 4 separate rounded bordered cards; mockup (`scene2-memory`) uses one unified hairline-divided strip (`borderTop`/`borderBottom`, vertical separators, peach `Again` text, cream `Good` highlight).

## Non-blocking engineering notes (not mixed into visual slices)

- Live Metro logged two require-cycle warnings: `src/ui/Page.tsx -> src/ui/Appearance.tsx -> src/ui/Page.tsx` (and via `src/ui/Sheet.tsx`).
- In Expo dev client (`com.sngugi.thread.dev`), the floating `Tools` bubble parks at top-right over header buttons during automated taps; drag/hide it or use Android Back during automated sweeps.

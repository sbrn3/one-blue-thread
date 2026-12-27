# Execute Study notes while reading

Grade: C3 — 5 slices, about 23 files (top of the C3 range), four layers (study data, reader, shell, Library).
No protected mechanism: no event type, no migration, no notification, backup-crypto or dependency change.

## Requirements

1. As a reader, I want a verse tap to show that verse's note at once, so that context costs one press.
2. As a reader, I want the page to stay readable and scrollable behind the note.
3. As a reader, I want the note to follow the verse I scroll to once I pause, and previous/next arrows.
4. As a reader, I want background articles and the wider passage's notes labelled and below the verse's own note.
5. As a reader, I want Memorise, Passage, Write and Bookmark, my own notes, "In Memory" and Undo still in the sheet.
6. As a reader on a verse with no note, I want to be told so and offered the next verse that has one.
7. As a reader who selected a passage, I want the notes for all of it.
8. As a reader, I want a small mark under verses with their own note, and to turn it off.
9. As a reader, I want dictionary words that mean something (never "the"), and to turn them off.
10. As a reader, I want every reading option on one short sheet over the page, from anywhere in the chapter or
    from Settings, with changes shown at once and my place kept.
11. As a Library reader, I want the same notes in any chapter, without it counting as today's reading.
12. As a TalkBack, large-text or reduce-motion user, I want all of it to work: focus goes to the sheet's title on
    a tap, never moves on a scroll, and nothing animates under reduce motion.
13. As a reader, I want scrolling behind the sheet never to unlock the seal for text I could not see.

Testing decisions: node-only Vitest, no component rendering. Pure logic goes in `src/study/verseNotes.ts` and is
tested in `test/verseNotes.test.ts` (closest pattern `test/readingPlace.test.ts`). `cueTerms` in
`test/study.test.ts` and `test/cueTermsFastPath.test.ts`. Wiring in `test/ui-contracts.test.ts` and
`test/appearancePalette.test.ts`: rewrite the assertion that pins retired behaviour, never delete one that still
holds. Only a device shows touch pass-through, scroll-following, TalkBack focus and the kept place.
Synthetic data only.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, Standing decisions, the slice,
`git status --short`, `git log --oneline -5`, and named files. Do not read `plan.html`, other slices, project
status/history, or `../thread-plan_3.html`. Builders and checkers open their slice's pictures in `plates/` first
(`plates/README.md` says how to reach each and what must match), then `mockup.html` for movement.
Append one bounded `PROGRESS.md` entry, return at most 150 tokens, and stop.

Budgets: slice target <=1,200 tokens, hard limit 2,000; progress entry <=80; worker result <=150. At most about
8 files per slice, at most 3 shared hotspots. Inspect narrowly: search symbols, read line ranges, never paste logs.
Line numbers are from be3377e; find the symbol.

## Standing decisions

- Branch `feat/study-notes` from then-current `main`, own worktree, one PR. Standing authority (AGENTS.md →
  Orchestration) covers commit, push, PR, merge and tag. One commit per slice.
- `events` append-only and gains no type; no migration; no `Math.random()`. A slice that seems to need one stops.
- New `meta` keys only: `appearance_note_marks`, `appearance_dictionary_words` (`'0'` = off, absent = on), written
  like `appearance_artwork`.
- `mockup.html` is the standard. `mockup-directions.html` is evidence of the three directions; don't build from it.
- **One sheet component.** `VerseContextSheet` keeps its name and its page stack. The verse page is docked
  (page live behind it); article, theme, book and search pages fill the screen and block it.
- **Sizes (dp).** Raised: up to 60% of the window. Low: 248. Top border 3 accent, radius 7, title 32/38.
- **Follow line.** 94 below the scroll viewport's top; a tapped or stepped verse is scrolled to 54 below it.
  The note changes 180 ms after the line last entered a new verse.
- The current-verse tint has a 3 dp accent bar at its left edge, because a bookmarked verse already uses the same
  `soft` tint. Versification notes stay, though no picture shows one.
- The checker records every picture its slice names in `plate-verdicts.json`. The orchestrator looks at the app's
  screenshot beside the picture before accepting a pass.
- With a screen reader on, the note does not follow scrolling; taps and arrows change it.
- Unverifiable steps: record a gap; never claim a pass. Integration owner: the orchestrator, inline.

## Queue fit

Checked 2026-12-28 against the Build queue (#84). Recommended position: next after small-bugs, which edits the
same sheet host and verse numbers.

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| small-bugs S01 | `SwitchRow` moves to `src/ui/SwitchRow.tsx` | S03 reuses it |
| small-bugs S03 | `SheetHost` sets `PaneFocus` from `covered`; Flow's two `PaneFocus.Provider`s | S01 here: a docked layer is not `covered`, so the page keeps focus |
| small-bugs S04 | `ScriptureZone` `styles.number` stays on one line | S04 here places the mark absolutely under it, without changing its box |

No overlap: small-bugs S02 (`src/log/time.ts`). Every other row in the queue has shipped.
Issue #105 (verse tints) is open and not queued; this plan doesn't close it.

## Slices

Run in order: S01 → S02 → S03 → S04 → S05. No parallel waves: S01–S04 share `Flow.tsx`.

## S01 — Tap a verse and read its note over a live page

Depends: none. Worker: slice-builder-hard. 🟡 the seal and the reading place assume this sheet blocks the page.

Outcome: one tap on a verse in Read opens a docked sheet with its note first; the page scrolls behind it. The note
stays on the tapped verse (following is S02).
Demo: tap John 4:9 → its note shows → scroll the page → Memorise → Undo → open Background → Back → Close.
Safety/recovery: the end of the reading counts only when seen above the sheet; sealing closes the sheet.

### Files

- `src/study/verseNotes.ts` — NEW, pure — `sheetNotes(resources, verses: VerseLookup[])` →
  `{ own, background, passage, lead }`. `own`: StudyNote with a span-0 ref (`lookupRefs ?? refs`) on a target verse.
  `background`: ThemeNote and Profile. `passage`: other StudyNotes, narrowest first, then `sourceOrder`. `lead` is
  `own`, or the narrowest passage note when `own` is empty; a lead never repeats below. For a range, merge by id in
  verse order. `nextNoted(from, verses, hasNote)` → next `VerseId` in reading order or null.
- `src/flow/useVerseStudy.ts` — NEW — move out of Flow unchanged in behaviour: context verse, article id, range
  anchor/preview, resources, related, own notes, `inMemory`, `bookmarked`, status, and the open/dismiss/add/
  bookmark/select handlers (Flow ~608–660, ~901–1052). Inputs: `{ db, study, memory, today, verses, resetKey,
  onFocusVerse }`. For a range, collect resources for each of its verses. Flow keeps `writing`.
- `src/ui/Sheet.tsx` — MODIFY — `InTreeSheet` gains `docked?: boolean`: no scrim, root `pointerEvents="box-none"`,
  no `accessibilityViewIsModal`; hardware Back unchanged. The host records per layer whether it covers;
  `covered` is true only if a non-docked layer is up. A sheet may switch `docked` while open without remounting.
- `src/study/VerseContextSheet.tsx` — MODIFY — replace the RN `Modal` with `<Sheet inTree docked={onSheet}>`; drop
  page kind `study`. Verse page, in order: title row (reference, Close); status + Undo; lead note(s) under
  `This verse` or `This passage · 4:4–6`; `Background: <title>` rows (`Article on John 4:10–14`; its page is titled "Background"); remaining passage
  notes; Your notes; related dictionary rows; Look up a word; About <book>; attribution. No note: "No study note
  covers this verse." plus a "Next note: verse N" button when `nextNoted` finds one. Fixed action row: Memorise
  (reads "In Memory", disabled, when kept) / Passage (absent for a range) / Write / Bookmark (selected state), each
  at least 48 high, wrapping to 2×2 at large font scales. Initial focus: the title. `onHeight(h)` reports height.
- `src/flow/Flow.tsx` — MODIFY (hotspot) — use the hook. Split `competingSheetOpen`: it now means headnote,
  translation, or the verse sheet on a full page; docked notes don't compete. Add a spacer of the sheet's height
  after the seal stage while docked, excluded from `logScrollEnd`'s fraction. New shared value `coveredBottom`:
  `reachedBottom` uses `layoutHeight - coveredBottom`. `handleSeal`, the journal page and `!active` close the sheet.
  Opening scrolls the verse to 54 below the top.
- `docs/brand-voice-inventory.json` — MODIFY only if the inventory test asks.

### Tests

- `test/verseNotes.test.ts` — NEW — own/background/passage order; lead fallback with no repeat; range merge;
  versified `lookupRefs`; no note; `nextNoted` at the end of the reading and across a merged portion's chapters.
- `test/ui-contracts.test.ts` — the verse-action block (~1140–1215), ~1680, ~2029: read the handlers from
  `useVerseStudy.ts`; no `<Modal` in the sheet; docked is not covered; `reachedBottom` uses `coveredBottom`.
- `test/appearancePalette.test.ts` — every `ResourceText` still takes `palette={palette}`.

### Stop inspecting when

- Flow's handlers, `InTreeSheet` and its one other caller (`DismissalZone`) are read.

### Verify

- `npx vitest run test/verseNotes.test.ts test/ui-contracts.test.ts test/appearancePalette.test.ts`, then the gate.
- Checker (emulator): the demo; tabs return after Close; a verse tap behind the open sheet changes the note; the
  seal stays locked until the last verse is seen above the sheet; keyboard in Look up a word; TalkBack reaches
  both page and sheet; the seal's book picker still blocks the page. Pictures A01–A13.

### Done when

- Stories 1, 2, 4, 5, 6, 7, 13 pass and the gate is green. Rollback: revert the commit.

## S02 — Keep reading and the note keeps up

Depends: S01. Worker: slice-builder-hard. 🟡 per-frame scroll work on the reading page.

Outcome: with a note open, scrolling tints the verse at the follow line at once and changes the note after a pause;
the sheet drops low and an up arrow raises it. Raised, it has previous/next arrows.
Demo: tap verse 9 → scroll to 13 and pause → low sheet shows 13 → raise → Next → 14 → Close → scroll: nothing follows.
Safety/recovery: the scroll handler stays on the UI thread; no React render per frame; the place still saves only at rest.

### Files

- `src/study/verseNotes.ts` — MODIFY — `verseIndexAt(boxes, y)`: worklet, binary search as `anchorAt`, clamped to
  the first and last verse.
- `src/flow/useNotesFollow.ts` — NEW — inputs `{ open, paused, boxes, scrollTo, onVerse }`; returns an `onFrame(y)`
  worklet, the tint's animated style, and `goTo(id)`. `runOnJS` fires only when the index changes; a 180 ms JS timer
  then calls `onVerse` and sets low. Off while closed, on a full page, for a range, while restoring, or with a
  screen reader on. `goTo` scrolls to 54 below the top (no animation under reduce motion) and never drops the sheet.
- `src/flow/ScriptureZone.tsx` — MODIFY — optional `currentStyle`: one absolutely placed `Animated.View` behind the
  verses (`palette.soft`, 3 dp `palette.accent` left bar in the inset). Verse rows don't re-render for it.
- `src/study/VerseContextSheet.tsx` — MODIFY — `low` prop: height animates to 248 through `useMotion()`; low hides
  the action row and arrows and shows "Raise the notes". Arrows: "Previous verse", "Next verse", disabled at the ends.
  A followed change keeps focus, announces nothing and returns the note to its top.
- `src/flow/Flow.tsx` — MODIFY (hotspot) — call `onFrame` in `onScroll`; pass boxes from `contentBoxes()`; arrow
  scrolls count as the reader's own scrolling (don't set `restoring`).

### Tests

- `test/verseNotes.test.ts` — `verseIndexAt`: above the first, between, past the last, merged chapters, empty.
- `test/ui-contracts.test.ts` — the ~1064 place-saving contract still holds (`onScroll` has no `savePlace`); the
  follow hook uses `useMotion()` and the screen-reader check; `ScriptureZone` takes no current-verse id.

### Stop inspecting when

- `onScroll`, `contentBoxes` and `ScriptureZone`'s row are read.

### Verify

- Focused tests, then the gate.
- Checker: the demo in a long chapter and at the largest text; a fast fling lands on the right verse; the last verse can
  be followed; a bookmarked current verse is distinguishable; reduce motion; TalkBack doesn't jump. Pictures B01–B08.

### Done when

- Stories 3, 12 pass and the gate is green. Rollback: revert the commit; S01's sheet still works.

## S03 — Every reading option on one sheet over the page

Depends: S01. Worker: slice-builder.

Outcome: Aa opens "Reading options" over the lower page with live changes. Aa also sits on the title strip.
Demo: scroll mid-chapter → Aa on the strip → Largest → Night → the same verse is still on top → Close.
Safety/recovery: the four existing `meta` keys and values are unchanged, so an upgrade keeps every choice.

Current surface: two full-screen `Sheet`s in `Appearance.tsx` (`LightSheet`, `TypeSheet`), `ChoiceChip` rows, a Done
footer. Tokens stay: reader palette, Newsreader titles, Schibsted text, `tokens.control.minTarget`.

### Files

- `src/ui/ReadingOptions.tsx` — NEW — `<Sheet inTree docked>` in the active palette. Title "Reading options" + Close.
  Text size: four As (17/21/25/30), a radio group, the size named beside it. Reading light: Auto, Dawn, Day, Dusk,
  Night with the `LineIcon` sky icons; caption "Follows the time, day now" or "Stays until you change it". On the
  page: Artwork and Reduce motion (`SwitchRow` from `src/ui/SwitchRow.tsx`, with a leading sample). Scrolls at large
  font scales. No Done.
- `src/ui/Appearance.tsx` — MODIFY — delete `LightSheet`, `TypeSheet` and `PickerKind`; `openPicker()` takes no
  kind; add `closePicker`. `pickerOpen` stays.
- `src/ui/EditionRoot.tsx` — MODIFY — render `<ReadingOptions/>` inside `SheetHost`.
- `src/flow/ArrivalZone.tsx`, `src/flow/ChapterOpening.tsx` — MODIFY — date, sky tap and Aa call `openPicker()`; Aa's
  label is "Reading options"; the sky's drag preview is unchanged. `RunningTitle` gains the Aa button, touchable and
  in the accessibility tree only while shown (shown state via `useAnimatedReaction`).
- `src/flow/Flow.tsx` — MODIFY (hotspot) — notes hide while options are open and return after. Hold the place: on a
  text-size or artwork change take `anchorAt` first, re-apply `offsetFor` as boxes re-measure until 300 ms quiet or
  the reader drags, with `restoring` set.
- `src/knot/Knot.tsx`, `src/knot/MoreSection.tsx` — MODIFY (hotspots) — "Reading appearance" (detail "Text size, light,
  artwork and motion") opens it after Settings closes; remove the "Reading light" row and its props.
- `docs/brand-voice-inventory.json` — MODIFY — add `ReadingOptions.tsx`.

This is 8 source files with 3 hotspots; the two Knot edits are a few lines each.

### Tests

- `test/ui-contracts.test.ts` — ~989–1035, ~1687, ~2025–2040; `test/appearancePalette.test.ts` ~84–124: point at the
  new sheet: five lights, four sizes, radio and switch roles, palette-aware, no Done, meta keys unchanged.

### Stop inspecting when

- Every `openPicker` caller is found (ArrivalZone, Knot).

### Verify

- Focused tests, then the gate.
- Checker: the demo; the place holds for all four sizes and artwork off; the strip's Aa isn't touchable at the top;
  opening from Settings on each tab; Night contrast; TalkBack says selected and on/off. Pictures C01–C09.

### Done when

- Story 10 passes and the gate is green. Rollback: revert the commit; stored choices still read.

## S04 — See which verses have a note, and only useful dictionary words

Depends: S03. Worker: slice-builder.

Outcome: a blue stitch sits under the number of each verse with its own note; "the" is never a dictionary word; each
has a switch in Reading options, on by default.
Demo: open John 4 → stitches under 2, 3, 7, 9, 10 → verse 1 no longer links "the" → Aa → Note marks off → stitches go.
Safety/recovery: marks load after the reading is on screen, so a slow or missing study pack only means no marks.

Evidence: 27 dictionary entries carry the alias "the" ("Broad Wall, the"). It is in the first three verses of 1,117 of
1,189 WEB chapters, and only 4 words are linked per chapter.

### Files

- `src/study/provider.ts` — MODIFY — `cueCandidates` drops a normalised alias of exactly `the` (dictionary search is
  untouched). On an equal match, an entry whose normalised title is the matched word wins before `localeCompare`: today
  "Jesus" would link to "Ben Sirach*, Jesus". `ownNoteVerses(book, chapter)` → cached `ReadonlySet<number>` from span-0 StudyNote refs.
- `src/ui/Appearance.tsx` — MODIFY — `noteMarks`, `dictionaryWords`, their setters and the two new `meta` keys.
- `src/ui/ReadingOptions.tsx` — MODIFY — two rows above Artwork: "Note marks" (sample: a number with the stitch,
  "Under verses with their own note") and "Dictionary words" (sample: a coloured word, "Coloured words you can tap").
- `src/flow/ScriptureZone.tsx` — MODIFY — `noted?: ReadonlySet<string>` of verse keys: an accent bar 2.5 dp
  thick, as wide as the number, 2 dp below it, placed absolutely and hidden from accessibility; the verse's hint becomes "Has a study note. Opens it".
- `src/flow/Flow.tsx` — MODIFY (hotspot) — compute `noted` in the existing idle `study.prewarm` callback, for every chapter
  of the portion; pass no `terms` when the words are off.
- `src/knot/ChapterViewer.tsx` — MODIFY — pass no `terms` when the words are off.

### Tests

- `test/study.test.ts` — John 4:1 cues Lord, Pharisees, Jesus, and "John, Gospel of"; "the" is never cued, "Way, the" is still cued by "way", search for "the" still
  returns entries; `ownNoteVerses` ignores ranges and honours `lookupRefs`.
- `test/study-cue-cost.test.ts`, `test/render-path-cost.test.ts` — still pass unchanged.
- `test/ui-contracts.test.ts` — both keys stored; marks computed in the idle callback, never in render.

### Stop inspecting when

- `cueCandidates`, the prewarm effect and the verse number's style are read.

### Verify

- Focused tests, then the gate.
- Checker: the demo; no text shift when marks appear; two- and three-digit numbers (Psalm 119); Night; largest text;
  both switches survive a restart. Pictures D01–D05, and C03 again.

### Done when

- Stories 8, 9 pass and the gate is green. Rollback: revert the commit; the unused keys are harmless.

## S05 — The same notes in any Library chapter

Depends: S02, S04. Worker: slice-builder-hard. 🟡 a second host for the sheet, with drafts and Back.

Outcome: verses in Library and reading-history chapters open the same sheet, following, marks and actions.
Demo: Library → Romans 8 → tap verse 28 → scroll → Bookmark → Undo → Write a note, save → it shows under Your notes.
Safety/recovery: nothing here logs reading. An unsaved note asks before it is lost, through the existing `DraftGuard`.

### Files

- `src/knot/ChapterViewer.tsx` — MODIFY — `ChapterPage` uses `useVerseStudy` and `useNotesFollow` with its own
  `Animated.ScrollView` and verse boxes; renders `VerseContextSheet` and `HeadnoteSheet` (note kind). Passes `noted`,
  `remembered` and the selection props to `ScriptureZone`. The sheet closes when the page is covered, the tab changes,
  the chapter changes, or the headnote editor opens. A dictionary word opens in the sheet, with the verse beneath it.
- `src/library/Library.tsx` — MODIFY — pass `memory`, `day` and `draftGuard` to `ChapterFramePage`.
- `src/ui/EditionRoot.tsx` — MODIFY — pass the same three to `Library`.
- `src/flow/useVerseStudy.ts` — MODIFY — only what a second host needs. Any Flow-only assumption found here moves to Flow.

### Tests

- `test/ui-contracts.test.ts` — `ChapterPage` passes `onOpenVerse`; it calls no reading-log function
  (`logReadingStart`, `logScrollEnd`); the note editor gets the draft guard; Back closes the sheet before the page.
- `test/verseNotes.test.ts` — any new pure branch.

### Stop inspecting when

- `ChapterPage`, `ChapterFramePage` and the `Library` props are read.

### Verify

- Focused tests, then the gate.
- Checker: the demo in browse and history chapters; Back order (article → note → closed → Library); an unsaved note
  asks; copied diagnostics show no new reading event; Read's own sheet still works. Then the whole feature once at one
  narrow phone and one tablet width with reduce motion on. Pictures A01, A03, A07, A12, B01 in the Library; E01–E07 in Read.
- Add the What's new entry for the release tag in `src/whatsNew/index.ts`:
  "Tap a verse and its study note opens over the page, then follows you as you read." /
  "Small marks show which verses have a note. Aa now holds every reading option." /
  "Library chapters have the same notes."

### Done when

- Stories 11, 12 pass and the gate is green. Redraw `plan.html` How it works as Built.
- Rollback: revert the commit; Library chapters return to plain reading.

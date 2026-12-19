# v0.13.0 against the illustrated-edition mockup

Captured 2026-12-19 on an Android 14 emulator (Pixel 7, 1080×2400) running the
v0.13.0 code as an x86_64 release build, against
`docs/plans/interface-audit/edition/index/screens/scene*-h12.png` / `-h22.png`.
Synthetic data only: a fresh install, Psalms from 23.

## 0. Crash (fixed in 12cef19, ships as v0.13.1)

Sealing a day (hold or two taps) blanked the app white. Cloth's weave callback
ran on the UI thread and called `easing()`, a plain JS function; Worklets
destroyed the React instance. The seal itself was saved. `easing()` is now a
worklet, and `test/workletCallbacks.test.ts` guards every completion callback.

## 1. Type: the root cause of most of the "doesn't look like it"

- Every `fontWeight` above normal on a custom family renders in **Roboto**.
  expo-font registers each family at its normal style only, so Android falls
  back to the system face for bold. All buttons, titles, row labels, "Library",
  "Psalms 23:2", "Starting chapter" and so on are Roboto Bold.
- The fonts are variable files. Android draws only their default instance, so
  Newsreader never gets the mockup's 500–680 weights or its display optical
  size. Titles ("Psalm 23", "Memory", "Psalms") are thinner and wider than the
  mockup.
- Fix: static instances (Schibsted Grotesk 400/500/600/700, Newsreader text
  400/500 and display 500/600, plus italics), registered so `fontWeight` picks
  the right file (expo-font `fontDefinitions` or one family per weight in
  tokens). Then sweep `fontWeight` uses onto the defined weights.

## 2. Night everywhere

The mockup's Night colours the whole app (tab bar, Library, Memory, sheets).
v0.13.0 colours only the reader; the tab bar, Library and Memory stay paper.

## 3. Components

- **Buttons.** The mockup has small-radius rectangles: primary blue fill with
  a darker underline, or cream on blue with a left label and a → arrow. The
  app has fully rounded pills with centred Roboto Bold (black on "Open Psalm 1").
- **List rows.** The mockup has a leading line icon, title, subtitle and
  chevron. The app has no icons (Memory, Choose a book).
- **Header icons.** The mockup has `+` and gear on Memory, and gear on Library.
  The app has "‹ Back" on the Memory tab root, and an extra floating gear
  (bottom-right, with a red dot) on the reader, which overlaps the text.

## 4. Screen by screen

- **Welcome.** The frame should be a double rule. The subtitle is missing
  "Keep verses in memory." The "Try Psalm 23" link is missing.
- **Choose a book.** The app shows the old screen: radios, "a few common
  starting points" and Next. The mockup has a "Book or reference" field
  ("Try Mark 4:39") and the canonical list with book icons and chevrons, where
  a tap goes straight on.
- **Your first reading.** The mockup uses a chapter dropdown, not a 150-cell
  grid, and has a "Bible translation" row. The primary button should be blue.
- **Reader.** There is no drop cap: the mockup has a large rust initial on
  verse 1. The mono "verses 1–6 · day 1 in Psalms" line isn't in the mockup.
  The left-edge thread rail isn't in the mockup, and after a seal it becomes a
  noisy ladder. Otherwise this screen is close: the date row, title, WEB, art
  and verse numbers all match.
- **Verse sheet.** The mockup has a serif "Psalm 23:2", the verse quoted, the
  source line, one blue "Add to Memory" with an icon, then icon rows (Select a
  passage, Study notes, Write a headnote, Save bookmark). The app has five
  outlined pills, raw OSIS titles ("Ps.23.2", "Ps.20.1-24.10") and "Psalms
  23:2" (singular "Psalm" for a chapter).
- **Study notes / dictionary.** In the mockup these are full pages: a title,
  the verse quoted, "Look up a word", and a "Tyndale study notes" heading with
  the notes in sans. The app shows them inside the bottom sheet under a raw
  OSIS title.
- **Memory home.** The mockup has a full-bleed blue "3 cards due" block with a
  rosette, padded content, and "Review now →". The app's blue block is inset
  and has **no inner padding** (text touches the edge). "Suggested batch size"
  sits on the tab and isn't in the mockup.
- **Review.** The header should be "✕ MEMORY REVIEW" (mono caps). The band sits
  too low with a large gap above it, and it's clipped short of the right edge.
  The reference should be "Psalm 23:2". "Show answer →" should be a left label
  with an arrow.
- **Library.** The title should be a Newsreader display face, not Roboto Bold.
  Covers need distinct dyes and emblems per book: Exodus and Leviticus share a
  palm, and Genesis is a grey-blue generic sun. The mockup's covers are smaller
  with a cream page edge.
- **Journal / book page.** Not yet compared (needs a sealed history and a
  headnote).

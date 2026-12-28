# Reference pictures for the checker

42 pictures of `../mockup.html`, taken from the proposed phone at 2x (390×844 dp unless named). Book: John 4, WEB, bundled notes.
To see any state move, open `../mockup.html?only`.

**Judge** layout, order, wording, colour, spacing and which verse is tinted. **Ignore** the clock, status-bar icons, the
date and "day 4". Text may wrap differently by a word. Give each picture its slice names PASS, FAIL or
CANNOT-REPRODUCE in `plate-verdicts.json`; CANNOT-REPRODUCE never counts as a pass.

## Slice 1

| Picture | How to reach it | What must match |
|---|---|---|
| A01-own-note | Tap verse 9 | Own note first, then Background, then the passage; four actions; tabs covered; page not dimmed. The step arrows and the tint arrive in slice 2, the stitches in slice 4 |
| A02-own-note-end | Scroll the note to its end | Dictionary rows, Look up a word, About John, attribution, in that order |
| A03-background-row | Tap verse 10 | "Background: Living Water", "Article on John 4:10–14" |
| A04-background-article | Tap that row | A full page with Back and search |
| A05-passage-note-leads | Tap verse 5 | "This passage · 4:4–6" leads |
| A06-no-note | Tap verse 43 | The no-note line and "Next note: verse 44" |
| A07-added-undo | Verse 9, Memorise | Status with Undo; action reads In Memory, dimmed |
| A08-undone | Undo | "Removed from Memory."; same row height, no Undo |
| A09-bookmarked | Verse 9, Bookmark | Filled icon, "Bookmarked" |
| A10-your-note | Verse 9, Write, save | Your notes sits after the passage notes |
| A11-choose-passage-end | Verse 9, Passage | Sheet gone, tabs back, line under verse 9. The "tap the last verse" banner stays above verse 1, as today |
| A12-passage-notes | Then tap verse 11 | "John 4:9–11", each verse's note labelled, no Passage action, no arrows |
| A13-dictionary-word | Tap "Pharisees" in verse 1 | The article opens at once; Back shows verse 1's sheet |

## Slice 2

| Picture | How to reach it | What must match |
|---|---|---|
| B01-low-following | Tap 9, scroll until 13 is on top, pause | Low sheet, up arrow, no actions; 13 tinted with a bar |
| B02-raised-again | Up arrow | Full sheet on the same verse |
| B03-next-arrow | Next | Verse 14 at the top of the page, sheet still raised |
| B04-first-verse | Tap verse 1 | Previous is dimmed |
| B05-last-verse | Tap verse 54 | Verse 54 can reach the top; Next is dimmed |
| B06-current-beside-bookmark | Bookmark 12, scroll to 11 | Both tinted; only 11 has the bar |
| B07-closed-bookmark-only | Close | Only the bookmark's tint is left |
| B08-low-no-note | With a note open, scroll to 43 | The no-note line fits in the low sheet |

## Slice 3

The Note marks and Dictionary words rows arrive in slice 4; until then the list starts at Artwork.

| Picture | How to reach it | What must match |
|---|---|---|
| C01-top-of-chapter | Open Read | Aa in the header; no title strip |
| C02-title-strip-with-Aa | Scroll to verse 9 | Aa on the strip |
| C03-reading-options | Tap it | Order, captions, one sheet, no Done |
| C04-largest-same-verse | Largest | Verse 9 still on top |
| C05-dawn, C06-dusk, C07-night | Each light | Sheet and page change together |
| C08-options-at-top | Aa in the header | Same sheet over the artwork |
| C09-artwork-off | Artwork off | The engraving goes at once |

## Slice 4

| Picture | How to reach it | What must match |
|---|---|---|
| D01-note-marks | Scroll to verse 2 | Marks under 2 and 3, none under 1, 4, 5, 6. "Lord", "Pharisees", "Jesus" and "John" coloured, never "the" |
| D02-marks-off | Note marks off | Marks go; nothing shifts |
| D03-words-off | Dictionary words off | No coloured words |
| D04-marks-night, D05-sheet-night | Night | Gold marks, bar and actions stay clear |

## Slice 5 and the final pass

In the Library, use the A and B pictures for the sheet; the page behind is today's Library chapter page.

| Picture | Screen | What must match |
|---|---|---|
| E01-narrow-sheet, E02-narrow-low, E03-narrow-options | 360×740 | Nothing cut off; captions may take two lines |
| E04-tablet-sheet, E05-tablet-low, E06-tablet-options | 800×1100 | Full width, same order |
| E07-largest-text-sheet | 390×844, Largest | Scripture grows; the note keeps its size |

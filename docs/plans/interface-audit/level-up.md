# One Blue Thread · An illustrated reading edition

17 December 2026 · Proposed visual and interaction direction

[Open the illustrated edition](edition/mockup.html) · [Compare the three navigation structures](mockup.html) · [Read the source audit](audit.md)

## Recommendation

Keep reading and memorisation equally easy to enter. Give each the whole screen when it needs sustained attention. Cut the number of decisions between opening the app and starting either practice. Put the effort into the book, the review loop and the transitions between them.

The original app asks a reader to understand the organisation of the app before they can get to work. Memory is behind the knot, several activities share one reading surface, and a missed card can disappear for the day. The structural study makes those choices easier to evaluate. The illustrated edition gives the owner a version they can judge by using.

## Letterpress edition

The reader liked the illustrations but found the interface around them too neutral. The revised mockup uses the chapter heading, opening letter, ribbon and current verse to make the thread useful while reading. A new desktop control, **View earlier design**, compares both versions with the same passage, notes and review queue. On phones the comparison is in Settings. Neither design is an approved native build.

**Read.** A vermilion chapter number and drop cap start the page. Psalm 23 has a relief print with a wider river. A running title replaces the date as the chapter heading leaves the screen. The edge thread follows the scroll position. The active reading saves a verse and a fractional offset in the sample tab, so a reader can come back to the same line after switching tasks. The date and sky both open light controls. A horizontal drag across the picture lets the reader try the light directly. Vertical movement scrolls the passage.

**Memory.** A gold strand runs through a compact rosette. The left-aligned passage dominates. The reference, answer and grading area retain their places. Tap Show answer or slide it to the right, then make a separate rating. Only the new card changes after a grade. The ornament stays still. Reduced motion removes the transition.

**Library.** Keep the original two-column illustrated covers, smaller title, blue tabs and list alternative. That was the reader’s explicit preference after seeing both versions. Tap the cover to explore chapters. On the current book, tap the blue reference beneath it to return to the saved position. The shared bottom navigation places a ribbon over the active destination in all three tabs.

### What the comparisons changed

- A printed book’s running title helps when the chapter heading is far away. A fixed page number failed because the same text reflows across phones and type settings. The verse is a stable reference.
- A row of ornate book spines made more titles visible but hid the individual cover illustrations. The two-column Library won the comparison. Keep the book’s title and reference outside its artwork.
- A cropped gold wheel dominated the prompt. A sun above a threaded horizon could suggest an answer. A bare loop had little in common with the book ornament. The small rosette on two crossing strands keeps that connection without suggesting the content.
- No gesture is the sole way to perform an action. No decorative animation blocks reading, revealing or grading. The desktop preview and an emulated touch phone passed the bookmark, reload, cover, light, answer and comparison checks. The layout checks also covered all 66 book names in both text settings at six phone widths. These are browser results. Native accessibility and gesture handling remain unverified.

## Try it

Open the standalone HTML file in a recent browser. The fonts, art, WEB text and study resources are embedded. The six scene names above the phones are preview controls. The three phones share a sample session. Switching scenes resets the visible screens, so save a headnote before switching. On a narrow phone the regular preview opens directly in Read. The Art & motion preview keeps a compact control bar.

1. Select **Psalm 23, verse 2**. Open its study note. Look up “shepherd”, then go back to the same spot in the chapter.
2. Choose **Add to Memory** on a verse. Choose the missing words or full recall. **Start learning** adds the passage to the end of the queue. **Save for later** keeps it out of the queue. A bookmark goes to Library.
3. In Memory, reveal a card with Space. Rate with **1 Again**, **2 Hard**, **3 Good** or **4 Easy**. Space after reveal also chooses Good. **Z** restores the previous grading decision. **Esc** leaves review. Try Again, finish the other cards, then skip the wait in the preview. The original card returns.
4. Seal the reading, write a headnote and change the attached verses while drafting it. Find it again in Library. Try the settings gear for larger text and reduced motion.
5. Choose **First use** to see the title page, choose a book and open a starting chapter. On a phone, use Settings → Using the preview → Try first use. Use Reset to return to the original sample.

## One illustration across the app

[Open Art & motion](edition/mockup.html#artwork). Choose a passage, switch between Dawn, Day, Dusk and Night, then press **Replay**. The three screens show the opening bookmark, the reading and the finished cloth. Open the bookmark to read the sample and scroll to seal it. On a phone, the arrows below the preview also step through the three screens. The date at the top of Read opens the light controls. Settings also has an Art & motion entry.

**The book determines the world. The passage determines the scene. The time of day determines the light.** The artwork stays recognisable across visits to a passage. A calendar change alone never replaces it.

| Surface | Reused material | Interaction |
| --- | --- | --- |
| Opening and loading | The book’s cover emblem, its dye and a diamond border | Gold passes across the threads and the bookmark takes shape. Real loading hands off as soon as the text is ready. Replay shows the full gesture at preview speed. |
| Read | Sky, distant outlines, engraved ridges, field or water, and foreground details | A boat rocks, birds move or grain bends once. The movement settles. A thin woven edge tracks scrolling, including with reduced motion. |
| Seal and journal | The same landscape printed in gold against the book dye, overlaid with vertical and horizontal threads | A single new row crosses the bottom and the fringe settles. Returning to an already sealed day leaves the cloth still. |
| Library and first use | One emblem drawing shared between cover, book picker confirmation and opening bookmark | Illustration helps recognise the book. Controls and type keep the same positions. |
| Memory | Neutral rosette and a strand under hidden words | The strand draws on reveal. There is no picture of the answer, added wait, or motion that depends on the grade. |
| Study, preferences and forms | Paper, ink, active thread and focus colours | Text stays primary. Large scenery stays outside dense tasks. |

The offline edition uses a small set of composable SVG layers. All 66 books have a scene family, emblem and dye. Ten base landscape families and selected variations supply the 12 examples. Some references choose a specific scene, such as Psalm 1, Psalm 23, Psalm 119 and Psalm 121. Many chapters share their book’s illustration. The examples are illustrative, with no claim of historical reconstruction.

The scene registry and chapter choices live alongside `familyOf` in the standalone file. `landscape` caches the geometry, `plate` and `bookCloth` paint it with separate palettes, and `emblemFor` supplies both `jacket` and `wovenMark`. Light changes colours and celestial details independently of the land. Auto samples the device clock on opening and stays stable for that visit. The example cutoffs are 5 am, 8 am, 5 pm and 8 pm. A manual choice stays in the tab’s sample session. These controls do not change the sample date or the review clock.

Both the system preference and the preview switch can suppress movement. Every animation has a static final pose. The actual offline loader has no artificial minimum duration. Real history, personalised cloth, native rendering costs and launch timing remain separate app decisions. For a native pass, keep the existing loom’s day and chapter semantics and thread geometry. Share the dye, border and engraving around them.

## How the direction was chosen

The working assumptions were that a single entry point makes a product quiet, that memory belongs to the end of a reading, that more visible options make study easier to discover, that a decorative illustration helps every task, and that textile history should be visible all the time. Each can add friction in a different part of the day.

### Concept fan

The question widened from “How do we tidy the reading screen?” to “How does one reader move between two kinds of attention without losing their place?”

| Direction | Useful idea | Verdict |
| --- | --- | --- |
| A · Two practices at the top | Equal targets make the daily choices immediately legible. | Keep the equal weight. Hiding the archive behind a utility still makes study harder to find. |
| B · Read, Memory, Library | Three stable homes can each remember where a reader left off. | Chosen for the visual pass. Hide navigation during active recall to protect that task. |
| C · Today | A session can finish cleanly and release the reader. | Keep the ending. A compulsory daily hub adds a step and invites extra prompts. |
| Retune the palette | The old colours already fit the material. | Failed. A new palette does nothing for hidden reviews or the wait after a missed answer. |

### Analogy

| Source | Transfer | Verdict |
| --- | --- | --- |
| A kitchen pass | Finished work leaves one stable work surface. The next item arrives in the same position. | Use a single question, a fixed reveal and grading area, and an independently scrolling passage. |
| A change of watch | The next person needs both the current task and its exact state. | Preserve scroll position, the current card and which side is showing. An undo restores the revealed answer. |
| Coral growth | Small additions become legible together over time. | A reading adds one row to a cloth. Show the whole fabric at completion, away from the words. |
| An immune response | Highlight difficult items more aggressively. | Failed. Extra urgency competes with recall and can hint at a card’s history. Drop it. |

One pattern survived both exercises. **Keep position stable while the content changes.** A screen earns its ornament by helping a reader recognise the task. The artwork recedes wherever it could cue an answer.

## Visual direction

A small illustrated Bible with cloth bindings was the strongest fit. A plain reader with a conventional flashcard surface was quiet but lost the identity of the thread. A richly decorated daily dashboard made the textile compete with the passage. The selected direction reserves the most detail for the opening, the shelf and the moment of finishing.

- **Composition.** One main text column with hanging verse numbers. An engraved river opens Psalm 23. A book title and chapter split onto separate lines when the name is long. Books use a two-column shelf with a list alternative. Forms and secondary tasks use continuous pages and ruled rows.
- **Signature.** A knot on the title page, a neutral gold rosette for recall, gold-stamped covers and a woven record of reading. Blue marks the current reading, then fills the surface during review. The rosette carries no passage-specific clue.
- **Type.** Newsreader for Scripture and book titles, Schibsted Grotesk for actions and personal writing, JetBrains Mono for verse numbers. The reading sample uses about 23 px with a 1.43 line height. Short review passages use about 34 px. Longer passages step down and scroll.
- **Colour and space.** The original palette uses paper #F4F1E9, ink #1A1A17, thread #2E3A8C and foil #EDCF94. Letterpress adds warmer reading paper #FAF5E8, blue #162E76 for review and vermilion #B2321B for orientation. Library keeps its original daytime paper and blue. Use a 24-point ordinary gutter and allow a separate numeral rail. Reserve saturated colour for the current task, book dye and decisions.
- **Motion.** A short sheet entrance and a single row weaving into the cloth. Reveal keeps the words and answer controls in position. Reduced motion presents the completed state immediately.
- **Restraint.** Remove dashboard statistics, nested rounded panels, motivational filler, decorative labels over Scripture and per-verse toolbars. The preview header, device rims, simulated status bar and clock controls belong only to the study.

## Interaction and production gates

- One labelled task per page. Back moves one level. A contextual sheet returns to its opener. Protect edited drafts, confirm deletion, and announce successful changes and errors. Validate focus order, focus return, hardware Back, TalkBack and keyboard visibility on a real phone.
- Aim for 44-point or larger targets, readable line lengths, 4.5 to 1 body contrast and 3 to 1 large-text contrast against the actual background. Add a label, icon or position to convey state alongside colour. Check narrow widths, safe areas, largest OS text and a long answer.
- Keep card ratings unavailable until the answer is present. Store scheduling, queue position and undo together in a future implementation. A failed answer should have a real opportunity to return that session. Distinguish ready, waiting, paused, buried and finished.
- Use the app’s tokens, existing typefaces, SVG and reduced-motion-aware Reanimated transitions. No decorative dependency is needed. Keep the date boundary, event log and scheduling deterministic. Preserve local privacy and verify migration and restore before changing persisted data.
- The settling decision is whether the owner wants this arrangement during a real reading and a real review. The next design decision is the exact scheduler, followed by persistence, migration and native navigation. Implementation requires separate approval.

## Evidence and limits

The visual pass covers daily reading, verse study, Memory, Library, the journal and first use. The [earlier 57-view study](mockup.html) holds alternate structures, rare states and supporting tasks such as backup, partner, notification and translation setup. These supporting tasks have no new native implementation.

The sample session uses session storage when available. It has synthetic records, a fixed example day, sample cover artwork, an illustrative cloth and example intervals. The reviewer demonstrates interaction mechanics. It does not implement FSRS, Anki data import, sync, production scheduling or day rollover. The WEB is the only translation here. Study references are presented as text. Source and licence information is under Settings. The selected passage and the light can be changed from Art & motion.

Browser checks used local Chromium, including a disconnected reload. Checked 33 view configurations at standard and enlarged type across 320, 360, 390, 430, 768, 1024 and 1440 px widths. No horizontal overflow in the checked containers after adjusting long titles. Exercised reveal-before-rating, keyboard grading, undo, timed return, pause, bury, exit, resume, reload, bookmarks, range changes, headnote drafts, study lookup, editing, deletion, first use, reset, reduced motion and a 22-verse answer. The art pass also checked the preview controls at 12 widths from 320 to 1440 px, resolved the scene and emblem for all 66 books, compared the reader and cloth drawings for all 12 examples, checked the same landscape in four lights and exercised both ways to reduce motion. Native ergonomics and accessibility still need device testing.

App regression checks passed with 662 tests and one existing todo. TypeScript passed after restoring the already-locked expo-splash-screen 57.0.9 package from the offline npm cache. No app source, package manifest, lockfile, device data or release was changed.

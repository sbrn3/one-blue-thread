# End of a book progress

Format: `SNN status | files N | focused result | suite result | types result | gap …`

## Queue check before S01 (2026-12-27, HEAD 25d7690, stacked on memory-reminders · seal-flow · page-transitions · change-book · save-merge · tapestry)

Recipe updates for code that moved since the plan; nothing the owner approved changes.
- `resumeChapter` lives in `src/library/search.ts`; the Library's confirm is `src/knot/MakeReadingAction.tsx` → `previewReadingChange`/`makeReading`. Both work while choosing through `assess()`.
- seal-flow's journal rows come from `sealPage.ts journalRows`; the book end still shows "Learn a passage" + "Go to Memory" (story 9's removal is S03's, with save-merge S03's leftovers).
- Flow has two early returns (error, launch weave) before the main page; the 'choosing' page is the third, after both and after every hook.
- More readers of the cursor than the plan names: `src/knot/MoreSection.tsx` (Change book's "James 5" detail) and `src/flow/bolt.ts` (Reset's bolt) — both checked; MoreSection now shows no place while waiting, bolt only had its comment updated.
- Tests the plan names at fixed lines had moved; rewritten by name (see S01).

S01 done | files 7 src + 1 doc + 8 tests | focused session 67, editionJourney 8, ui-contracts 203, backup 124, tapestry 24 pass | suite 2107 pass | types pass | gap: device items below (S04)
- D1 `awaiting_next_book` counts only while it equals `current_book`; a stale key (an older build sealed past it) is ignored, so a rollback-and-forward never strands the reader on the question.
- D2 #116: NextBook excludes the finished book (as the old picker did), so it can't reopen it at chapter 1; a reread is still possible from the Library, starting afresh with its own book_start. Pinned: "with no choice, Read waits on the question for days, through app kills, and never reopens the finished book".
- D3 commitTarget clears any leftover `next_book` (plan), so every preview now says so: "X is no longer queued next." (or "…This takes it off the queue." for X itself). Replaces "X stays queued".
- D4 The finish no longer consumes `next_book`: it stays as S02's "You chose this earlier" pick until a choice opens.
- D5 On the sealed day the staged line gets "Change" only at a book's end; while re-choosing a "Keep my choice" link returns to the line.
- D6 The question page carries the Settings gear top-right (Read has no other way there while waiting), matching ChapterOpening's: `openSettingsFromRead` (a new Settings visit) and the attention dot. No title bar; the question is the page's header.
- D7 In 'choosing' the preview is always `when: 'today'` and says only "Today’s reading becomes Ruth 1."; the token includes status and the awaited book.
- D8 `requeuesOnStage`, `pickNextBook` and the onboarding-era canon fallback at a finish are gone; the last book of the Bible waits like any other (S02's quick picks do the wrap).
- Device-only for S04: the question page under Day/Night, largest text, TalkBack (header, rows' selected state, the live error line); the launch weave releasing onto it; a notification tap while choosing landing on it; Library "Read it today" answering it; "Change" on the sealed day.
- D9 (review LOW) Once a book is chosen, NextBook's list gives way in place to the book, its Start/Continue button and "Choose another book" (MakeReadingAction's idle → confirm pattern; the only other picker user, onboarding, has no confirm under a list), and TalkBack focus moves to the button. Device check for S04: in the journal the collapse shortens the scroll; confirm the action lands in view.
- Accepted (review LOW 1): choose() on the question clears an older queued `next_book` without showing the preview's "no longer queued" line. S02's "You chose this earlier" pick shows it first, and S01 never ships alone.
- Rollback (S01): revert the commit. A pre-S01 build ignores `awaiting_next_book` and reopens the finished book's last chapter (the cursor stays there), not chapter 1.

S02 done | files 5 src + 2 tests | focused nextBook 18, ui-contracts 206 pass + 1 fail (pre-existing, below) | suite 2128 pass, 1 fail (same) | types pass | gap: TalkBack/large text of pick rows (S04)
- D10 "Eligible" = not finished since its last seal (resumeChapter's rule), so a reread in progress is offered and can be the carry-on; the plan's "without a book_finish" would hide it.
- D11 Rule 1 offers a leftover `next_book` whatever its history, except the finished book or an id naming no book.
- D12 Rule 3 counts only books sealed since their last finish: the all-66 fallback has no "Carry on from chapter 1".
- D13 Rule 4's next match: the part's starter, then its eligible books in canon order, then the next part. Recency is by event id, not date.
- D14 Onboarding never renders BookPicker (it imports only chapterLabel), so `recommended` and its fixed list are removed.
- D15 Flow passes `quickPicksFor` (as resumeAt) to both NextBook places; NextBook memoises it per finished book.
- D16 (S01 device check) Focus after a choice landed on "Open settings": the effect's runAfterInteractions ran before the button existed, and Android moved focus off the unmounted row to the gear. Now focus fires from the button wrapper's onLayout, one frame later, once per choice. Re-check on device (S04).
- D17 The chosen block is set from the heading's left edge, text left and the button across the column, as MakeReadingAction's page confirm (`page`/`pageText`); it was centred under a left heading.
- Pre-existing failure, not S02's: ui-contracts "the cloth runs past the text by the plate amount" forbids `width=` on `<Tapestry>`, which seal-flow S03 (6f557c6) added. Both lines are in HEAD f96b1a6 (blame; not re-run there); left for the orchestrator.

S03 done | files 9 src (1 deleted) + README + 6 tests (1 deleted) | focused sealPage·memory·queue·navigation·ui-contracts·sealGesture 368 pass | suite 2119 pass | types pass | gap: the book end's new order on device (S04)
- D18 A book's end is story 9's list exactly: My tapestries leaves it (the cloth's enlarge still opens the piece), as do Learn a passage and Go to Memory (the S01 device note).
- D19 With Go to Memory gone, `terminalReady` had no reader: the prop, `isDismissalReady`, and so all of `dismissalReadiness.ts` and its test go, not only `openOffers`/`Offer`/`OfferInput`. Flow loses `handleLearn`.
- D20 The order lives in `journalRows` (rows `contents`, `next`, `overview`); Read again now renders from the rows on every day. Contents is the page, or without headnotes the "Contents of X" link (was after Read again). At a book's end the staged "Next reading … Change" line sits in the question's place; on ordinary days it stays after Read again.
- D21 README's Settings list drops Suggested batch size (names Seal gesture). What's new history keeps its old line.

### For the final review (plan changes)
- D2 departs from exec.md's edge case "choosing the book just finished starts it again at chapter 1": the question excludes the finished book (as the old picker did, and to keep #116 shut); a reread is possible only from the Library, where it starts afresh with its own book_start.
- Orchestrator: ui-contracts 'the cloth runs past the text by the plate amount' was vacuous under CRLF ('<Tapestry\n' never matched) and contradicted seal-flow's explicit width={clothWidth}; corrected to assert seal-flow's design, line-ending safe. D10 (a reread in progress is eligible, unlike the plan's 'without a book_finish') goes on the final-review list.

S04 done | emulator edition, dev app, synthetic data, 6527394 | all 8 items + extras a–d PASS, 0 FAIL | 3 LOW
- LOW 6 (accepted): an upgrade from a build whose "Read it next" said "X goes back in the queue" loses X when the staged book opens (commitTarget clears next_book, D3). One-time, upgrade-only; the new previews say "no longer queued".
- LOW 7 (fixed by the orchestrator): a finish with a reading staged earlier that day committed it at the seal, writing book_start before the book opened, and Change then left it orphaned. The finish now sets awaiting_next_book and leaves the staged reading staged; load's commitTarget opens it the next day with its book_start. test/session.test.ts updated.
- LOW 8 (fixed by the orchestrator): "Next reading: X, as you chose." is now a polite live region, so TalkBack announces a choice made in the journal. Not re-run on device (recheck folded into the owner's daily use).
- Orchestrator gate after the fixes: suite 2163 pass, 2 todo; types pass.

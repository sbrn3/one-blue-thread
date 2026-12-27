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

### For the final review (plan changes)
- D2 departs from exec.md's edge case "choosing the book just finished starts it again at chapter 1": the question excludes the finished book (as the old picker did, and to keep #116 shut); a reread is possible only from the Library, where it starts afresh with its own book_start.

# Progress — Bookmark and Later merge

Format: `SNN status | files N | focused result | suite result | types result | gap …`

Not started. Plan approved by the owner 2026-12-21 (issue #95).

Plan revised 2026-12-25 with the owner's approval, before any build: S03 removes the book-end learning offer instead of rebuilding it from bookmarks.

S01 built (uncommitted) | files 4 | focused 3 files 152 passed, 1 todo | suite 91 files 1775 passed, 2 todo | types clean | gap: the real upgrade on device is S05's check
- `src/memory/laterMove.ts` (new): `moveLaterToBookmarks(db, now)` runs in one `db.tx`. It reads unpromoted rows, checks each with `canonicalRef` (NULL fields are invalid), then `INSERT OR IGNORE` into bookmarks with `COALESCE(marked_at, now)`. A row is deleted only when its range is in bookmarks and no review card points at it. `later_marked_saves` is reset to `[]` only if the key exists. It writes no events and changes no schema.
- `App.tsx`: the move runs right after `services.memory.tidyMarks();` and before `activateReviews()`. It sits in a try/catch that calls `logError`, and logs `later move kept N invalid rows` when N > 0.
- `test/laterMove.test.ts` (new): 10 tests. They cover NULL and `'added'` rows, the marked_at date and now for NULL, a merge with an existing bookmark, learned rows, cards, history and events staying byte-identical, 5 kinds of invalid row being kept, a card-referenced row being kept, idempotence, rows from an older backup, the meta key, and full rollback on failure. `test/ui-contracts.test.ts`: tidyMarks → move → activation order.
- Decision: `kept` also counts a valid unpromoted row that a review card points at (it isn't deleted, so it's reported). That should never happen in practice. The log text stays as the plan wrote it.
- Orchestrator review of S01 (2026-12-26): read laterMove.ts and the App.tsx hook line by line. One db.tx; bookmarks has UNIQUE(book, chapter, verse_start, verse_end), so INSERT OR IGNORE merges; delete guarded by promoted_at IS NULL, no review card, and the range existing in bookmarks; invalid and card-referenced rows kept and counted. No events, no schema change. Decision: the branch is built on feat/tapestry, not main (S03 edits the same book-end code tapestry changed); its PR follows tapestry's merge. Gate re-run by the orchestrator: green.

S02 built (uncommitted) | files 7 | focused 2 files 155 passed, 1 todo | suite 91 files 1775 passed, 2 todo | types clean | gap: the tint on a real device is S05's check
- `src/library/entries.ts`: `bookmarksForChapter(db, book, chapter)`, ordered by verse_start, verse_end, id. Only this query was added; the per-book one the Testing decisions name was for the old S03 offer, which the owner removed.
- `src/study/VerseContextSheet.tsx`: no `remembered`, `onLater` or `onRemove` props, no Later row and no "Saved for later" block. Save/Remove bookmark is now the last row. The status box's style is renamed `statusRow`.
- `src/flow/Flow.tsx`: `handleLater`, `handleRemoveCandidate`, `chapterCandidates` and `refreshChapterCandidates` are gone. `portionBookmarks` is a useMemo over every portion chapter, keyed on `entriesEpoch` and `headnoteEpoch`, and it feeds `ScriptureZone`'s `remembered`. The tapestry code is untouched.
- `src/flow/ScriptureZone.tsx`: `remembered` is retyped to `{ chapter, verseStart, verseEnd }[]`. ChapterViewer still typechecks, since it passes only `highlight`.
- Tests: the `candidate_marked` suite in entries.test.ts is retired, and its unused Log and Memory imports are removed. One new bookmarksForChapter test. In ui-contracts, the sheet is checked for no Later, no "for later" and no `remembered`, and Flow is checked to feed the tint from `bookmarksForChapter`.

S03 built (uncommitted) | files 10 | focused 6 files 228 passed, 1 todo | suite 91 files 1773 passed, 2 todo | types clean | gap: the book end on a real device is S05's check
- `src/flow/DismissalZone.tsx`: the offer block, its state (`picked`, `plan`, `asking`, `finishAfter`, `togglePick`, `start`, `startPicked`, `done`, `bookEndOffer`), `promotionMessage`, the props (`candidates`, `onPromote`, `batchSize`, `learnedIds`, `promotionMessage`, `promotionResolved`, `onFinishPromotion`), `reference()` and their styles are gone. "Learn a passage" now always shows. Tapestry (pick offer, replay, sealHandoff) is untouched.
- `src/flow/Flow.tsx`: book-end `candidates`, `learnedIds`, `promotionKey`, `promotionResolved`, `promotionMessage`, `handlePromote`, `handleFinishPromotion` and the `book_end_offer_done` read/write are gone. Old meta rows stay, unread (backup.test still round-trips the key). The onLearn comment says Save bookmark.
- `dismissalReadiness.ts`: no `learning` offer and no `hasPromotionChoice`/`promotionResolved`. `planAdmission`/`AdmissionPlan` and `summarisePromotions` are deleted.
- Tests: their cases are dropped. editionJourney has a new Jude test: two bookmarks, seal → `finishedBook: 'jude'`, and bookmarks, passages and review_cards are byte-identical. In ui-contracts, the offer contracts are replaced by one that says the offer is gone. The end-of-reading label list drops 'Done', the offer's button. Decision: the picker's "Save for later" assertion is left for S04.

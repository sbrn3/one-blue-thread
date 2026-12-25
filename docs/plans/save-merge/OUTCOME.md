# Bookmark and Later merge: outcome

_Written 2026-12-26. Branch `feat/save-merge`, cut from `feat/tapestry` at `9295f5f` with the approved plan (issue #95). It is stacked on tapestry-art: it merges after tapestry-art and ships in the tapestry release._

## What landed

| Slice | Commit | What it did |
|---|---|---|
| — | `bff0849`, `adbc4b9`, `7188c29` | The approved plan; the 2026-12-25 revision (S03 removes the book-end offer); merged onto the branch. |
| S01 | `ab31b5b` | `src/memory/laterMove.ts`: on every launch, each valid Later row becomes a bookmark (original date kept, no duplicates) and is then removed from `passages`, in one transaction. No schema or event change. |
| S02 | `c1f6e47` | The verse menu has only Save/Remove bookmark. Read tints bookmarked verses (`bookmarksForChapter`). |
| S03 | `a8336de` | The book end no longer shows "Learn any of what you marked?". "Learn a passage" always shows. |
| S04 | `632afea` | Memory loses Saved for later, and the picker loses Save for later. The Later API in `memory.ts` is deleted. |
| S05 | `7506625`, `8bcee1f` | Glossary and journal (Later is now Bookmark); emulator checklist passed. |
| S06 | `1281b8a` | Fixes from the independent review (below). |
| S06 | this commit | This outcome; How it works marked Built; plans index and STATUS. |

Planned vs shipped: everything in the plan shipped, with one gap. The What's new line is not in `src/whatsNew/index.ts` yet. It goes in with the tapestry release (see Follow-ups).

## Decisions made during the build

- **The branch is built on `feat/tapestry`, not `main`.** S03 edits the same book-end code tapestry changed. The PR follows tapestry's merge.
- **The Library tab is "Saved", not "Bookmarks".** The plan says Library › Bookmarks; the tab has always been named Saved (`src/library/Library.tsx` TABS). The tab was not renamed (that's a product call). `docs/CONTEXT.md` says Library › Saved, and the What's new line must say Library › Saved too.
- **A row a review card points at gets no bookmark** and stays in place (review LOW 2). This should never happen in practice. Before the fix, it would have re-added a removed bookmark on every launch.
- **The move reports `{ moved, invalid, carded }`** in place of one `kept` count, and App.tsx logs each (LOW 3).
- **Review LOW 4 accepted: `tidyMarks` runs before the move.** After a restore, an old Later mark of a passage now being learned is dropped, not bookmarked. That is what happened before the merge, so the reader loses nothing they could see.
- **App.tsx bumps the headnote and memory epochs when `moved > 0`**, so Read's tint and Library refresh no matter the timing (LOW 7).
- **`editIn` refuses unpromoted rows**, since only learned passages are edited now. `marked()` and the `'learn'` picker mode had no callers left and were deleted.
- **Old `book_end_offer_done` and `later_marked_saves` meta rows stay, unread.** The `candidate_marked` event type stays, because events are append-only.
- **Jude 1 shows no tapestry offer at the book end.** This is expected: the stars scene has no site for its picture words.

## Verification

- **Gate** (orchestrator, after the S06 fixes): 91 files, 1,758 passed, 2 todo; `tsc --noEmit` clean. On the first two runs, one tapestry test (`tapestryS14Fix4` 'plain linen beside the almond blossom') failed while another worker was loading the CPU. It passes alone and on the third run, so we treat it as load-sensitive. Watch for it in CI.
- **Independent review** (`.device/save-merge/review.md`): 0 HIGH, 1 MEDIUM (copy: Library › Saved), 6 LOW. The MEDIUM and LOWs 2, 3, 5, 6 and 7 are fixed; LOW 4 is accepted.
- **Emulator checklist** (AVD `edition`, dev app, synthetic data; `.device/save-merge/device.md`). BEFORE was `main` `1988f2b`, AFTER was `7506625`.
  1. PASS. Before: 2 Later marks, 1 picker Save for later, 1 bookmark on a Later range, 1 learned passage. Backup exported.
  2. PASS. Upgrade: passages 4→1, bookmarks 1→3 (the shared range merged, dates kept), cards unchanged, Memory's due count unchanged, no Saved for later.
  3. PASS. A second launch changes nothing (same ids).
  4. PASS. The tint appears in Read, and Remove bookmark clears it at once.
  5. PASS. Restoring the BEFORE backup gives the same 3 bookmarks after the reload; the learned passage is intact.
  6. PASS. At the Jude book end there is no learning offer, and both bookmarks are kept.
  7. Not run on the device (by design). Rollback on failure is covered by `test/laterMove.test.ts`.

## Gaps and follow-ups

- **What's new:** add the entry at the tapestry release. Use Library › Saved: "Later is now part of Bookmarks: one Save bookmark in the verse menu, and everything you saved for later is in Library › Saved."
- **The owner's check** in plan.html's Try it tab still says Library › Bookmarks. On the phone, look in Library › Saved.
- **Forced failure on the device** (checklist item 7) is unit-tested only.
- **The flaky tapestry test** above: watch it in CI.
- **Renaming the Saved tab to Bookmarks** is open as a product question if the owner wants the names to match.
- TalkBack was checked by reading the code (review), not with a screen reader.

## Disposition

Built. Merge after tapestry-art; ship in the tapestry release. Rollback: revert the merge. Rows already moved stay as bookmarks, which is harmless.

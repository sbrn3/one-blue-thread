# Execute Bookmark and Later merge

Grade: **C4**. It moves user data (existing Later rows in `passages` become `bookmarks` at launch), which counts as a protected mechanism (a data migration). It also touches cross-layer persistent state, about 20 files and 6 slices. There is no schema change: migrations stay additive, `events` is untouched, and no new tables or columns are added.

Issue: #95. Approved by the owner 2026-12-21; open decisions: none. Owner decisions (2026-12-21):
- The one action is called **Bookmark**.
- Memory's picker loses "Save for later".
- No shelf ribbons. None exist today: the shelf's ribbon is the Resume marker, which stays.
- A verse can be bookmarked and memorised independently.

## Requirements

1. As a reader, the verse menu offers one way to keep a verse, **Save bookmark** / **Remove bookmark**. There is no Later row and no "Saved for later" block.
2. As a reader upgrading, everything I had in Later (marked while reading, or saved from the picker) appears in Library › Bookmarks after the first launch. Nothing is lost, and there are no duplicates of a range I'd already bookmarked.
3. As a reader, verses I've bookmarked are tinted in Read, as Later marks were, and the tint updates as soon as I add or remove a bookmark.
4. As a reader finishing a book, I'm not asked to learn verses. The book end has no learning offer, and my bookmarks stay as they are. (Changed by the owner 2026-12-25; it was an offer of that book's bookmarks.)
5. As a reader, Memory shows only what I'm learning: no "Saved for later" row or page, and the "Add a passage" picker has no "Save for later" button.
6. As a reader, learning a verse doesn't remove its bookmark, and removing a bookmark doesn't touch its learning.
7. As a reader restoring an older backup that holds Later rows, they become bookmarks on the launch after the restore's reload.
8. As a reader, my learned passages, review cards, review history and due counts are exactly the same before and after the move.
9. As a TalkBack user, the verse menu and the book end read correctly with the Later wording gone.

Edge cases:
- Rows that can't become a valid bookmark (NULL book or chapter, verse_start < 1, verse_end < verse_start, a book not in the canon) are left untouched in `passages`, never deleted. Their count goes to `logError` once per launch, but only when it's non-zero.
- A NULL `marked_at` becomes `now`.
- The move runs on every launch and is idempotent; no one-time flag.
- Restoring the format-1 "Before the illustrated edition" copy brings back its old Later rows, so bookmarks removed since then return as bookmarks. This is accepted and noted in JOURNAL.
- The E4 "marked while reading" research signal (`candidate_marked` events, `marksPerChapter`) ends. The experiments were already retired (match-the-mockup). Record this as a JOURNAL decision.

**Testing decisions:**
- The move: a new `test/laterMove.test.ts` using better-sqlite3, the pattern from `test/memory.test.ts`. Synthetic rows only.
- Entries: extend `test/entries.test.ts` for the new per-chapter and per-book bookmark queries.
- Book end without an offer: `test/editionJourney.test.ts`, around lines 259–264 and 333, and the source contracts in `test/ui-contracts.test.ts`.
- Memory: `test/memory.test.ts` and `test/reviewStore.test.ts`, removing the mark, unmark, tidy and later suites deliberately.
- Source contracts: `test/ui-contracts.test.ts`, at lines 576, 599–617, 920–943, 1132 and 1290.
- Only a device can show the real upgrade over existing data. See S05.

## Protocol

Use one fresh worker per slice. Read only `AGENTS.md`, this protocol, the slice, `git status --short`, `git log --oneline -5` and the files the slice names. Append one bounded `PROGRESS.md` entry, return at most 150 tokens, and stop.

Budgets: at most about 8 files per slice and at most 3 shared hotspots (`src/flow/Flow.tsx`, `App.tsx`). Inspect narrowly.

## Standing decisions

- Branch: `feat/save-merge` from `main`, in its own worktree. Slices run serially; no parallel waves. Standing authority (AGENTS.md → Orchestration) covers commit, push, PR, merge and tag once this plan is queued.
- Hard rules:
  - `events` is append-only and is never written or deleted by the move.
  - Migrations are additive-only; this plan changes no schema.
  - `Math.random()` is not allowed.
  - A slice that seems to need a schema change stops and re-plans.
- Unverifiable steps: record a gap; never claim a pass.
- `memory.add()` keeps its learn-in-place branch (`memory.ts`, around line 274) for any leftover unpromoted row with a valid range.
- `services.memory.tidyMarks();` keeps its name and place in `App.tsx`, since the contract at `ui-contracts.test.ts:599–601` checks it. The move runs immediately after it, before `activateReviews()`.
- Cross-slice integration owner: the coordinator (orchestrator).

## Smart Review

An independent read-only review of the draft intent ran on 2026-12-21. Its findings and their resolutions:

| # | Rating | Finding | Resolution |
|---|---|---|---|
| 1 | HIGH | The shelf has no bookmark ribbons. Its only ribbon is the Resume marker (`BookShelf.tsx:42–43,155,182`). | Ribbon removal dropped from scope; the Resume marker stays. Owner told. |
| 2 | HIGH | `INSERT OR IGNORE` also skips rows that fail a CHECK or NOT NULL, so invalid rows would be left behind unnoticed. | Copy only rows that pass `canonicalRef`, and use `COALESCE(marked_at, now)`. Invalid rows are left in place and their count logged. Delete only rows whose range now exists in `bookmarks`. Tested (S01). |
| 3 | HIGH | The book-end offer, Learning ✓ and `handlePromote` use passage ids, a different id space from bookmark ids. | Superseded 2026-12-25: S03 removes the offer, so no ids need mapping. |
| 4 | MEDIUM | The E4 `candidate_marked` signal ends; `marksPerChapter` is used only in tests. | Recorded as a JOURNAL decision (S05). Tests that pin it are removed in S04. No events are added to bookmarks. |
| 5 | MEDIUM | A one-time flag would miss rows from restored older backups. A format-1 restore brings back old Later rows. | The move runs on every launch, idempotently. The format-1 side effect is accepted and documented. |
| 6 | MEDIUM | Launch order and the `tidyMarks` contract string. | The move runs right after `tidyMarks()`, before `activateReviews()`. The contract is extended, not renamed (S01). |
| 7 | MEDIUM | Read's tint needs a per-chapter bookmark query. `remembered` is snake_case `Passage[]` and refreshes only on `memoryEpoch`. | S02 adds `bookmarksForChapter`, retypes `remembered` to a range shape, and refreshes on the headnote and entries epochs. |
| 8 | MEDIUM | Memory still has screens and helpers for unpromoted rows. | S04 removes the later page, passage-from-later, `learnRange`, unpromoted edit and `markedSaves`. |
| 9 | LOW | The listed tests break. | Each slice names its tests. |
| 10 | LOW | Leftover "Later" copy in DismissalZone, Flow and CONTEXT.md. | S03 handles the copy; S05 handles CONTEXT.md. |
| 11 | LOW | Passage id reuse after deletes. | Safe: only `review_cards.passage_id` references passage ids. |

## Slices

Run in order: S01 → S02 → S03 → S04 → S05 → S06.

## S01 — Later verses become bookmarks at launch

Depends: none. Worker: slice-builder-hard.
🟡 high-effort: this moves user data.

Outcome: on launch, every valid unpromoted `passages` row is a bookmark and is removed from `passages`. Learned passages, cards and events are untouched. Library › Bookmarks lists former Later verses.
Demo: on the dev app with synthetic data, mark two verses Later and save one from the picker → relaunch → Library › Bookmarks shows all three, and Memory's due count is unchanged.
Safety/recovery: everything runs in one `db.tx`. A failure rolls back fully and is logged; the app keeps working on the old data and retries on the next launch. Rows are deleted only after their range exists in `bookmarks`.

### Files

- `src/memory/laterMove.ts` — NEW. `export function moveLaterToBookmarks(db: SqlDb, now: () => number = Date.now): { moved: number; kept: number }`. In `db.tx`:
  1. Select `id, book, chapter, verse_start, verse_end, marked_at FROM passages WHERE promoted_at IS NULL`.
  2. For each row, `canonicalRef` (from `src/library/entries.ts`). If it's invalid, count it as `kept` and skip it.
  3. Otherwise run `INSERT OR IGNORE INTO bookmarks (book, chapter, verse_start, verse_end, created_at, updated_at) VALUES (?,?,?,?,COALESCE(?,now),COALESCE(?,now))` with marked_at.
  4. `DELETE FROM passages WHERE id = ? AND promoted_at IS NULL AND NOT EXISTS (SELECT 1 FROM review_cards WHERE passage_id = passages.id) AND EXISTS (SELECT 1 FROM bookmarks b WHERE b.book=? AND b.chapter=? AND b.verse_start=? AND b.verse_end=?)`.
  5. Then `meta.set(db, 'later_marked_saves', '[]')` only if the key exists.

  It returns the counts and writes no events. Check that `test/boundaries.test.ts` allows `src/memory` to import `src/library/entries`. If not, copy the canonical check locally, using `CANON` from `src/text/canon`.
- `App.tsx` — MODIFY (hotspot). Immediately after `services.memory.tidyMarks();`, call `moveLaterToBookmarks(db)` in a try/catch that `logError`s on failure. If `kept > 0`, `logError(db, \`later move kept ${kept} invalid rows\`)`. Leave the order before `activateReviews()` as it is.
- `test/laterMove.test.ts` — NEW. Cover:
  - moves both NULL and `'added'` rows;
  - keeps created_at as marked_at, and uses now for NULL marked_at;
  - merges with an existing bookmark of the same range without duplicating it;
  - leaves learned rows, `review_cards` and `review_history` byte-identical;
  - `events` count unchanged;
  - an invalid-range row is kept, not deleted, with `kept` = 1;
  - idempotent (a second run moves 0);
  - an older-backup simulation (insert Later rows after a first move, run again: moved).
- `test/ui-contracts.test.ts` — MODIFY. At lines 599–601, assert `moveLaterToBookmarks(` follows `services.memory.tidyMarks();` and precedes the review activation.

### Verify

- `npx vitest run test/laterMove.test.ts test/ui-contracts.test.ts test/boundaries.test.ts`, then the gate.

### Done when

- The gate is green, and stories 2, 7 and 8 are satisfied.
- Rollback: revert the commit. Rows already moved stay as bookmarks, which is harmless, and Later works again for new marks.

## S02 — One verse-menu action; Read tints bookmarks

Depends: S01. Worker: slice-builder.

Outcome: the verse menu has only Save/Remove bookmark (no Later row, no "Saved for later" block), and bookmarked verses are tinted in Read.
Demo: tap a verse → Save bookmark → the verse tints → Remove bookmark → the tint goes.

### Files

- `src/library/entries.ts` — MODIFY. Add `bookmarksForChapter(db, book, chapter): Bookmark[]`, ordered by verse_start, verse_end, id.
- `src/study/VerseContextSheet.tsx` — MODIFY. Remove the `onLater` and `onRemove` props, the `remembered` prop, the Later `RuledRow` (around line 198) and the remembered block (around lines 167 and 200–212).
- `src/flow/Flow.tsx` — MODIFY (hotspot).
  - Remove `handleLater` (around 675–682), `handleRemoveCandidate` (around 740–745), `chapterCandidates` and `refreshChapterCandidates`, and their props on `VerseContextSheet` (around 1017–1039).
  - Feed `ScriptureZone`'s `remembered` from `bookmarksForChapter` for each chapter in the portion, recomputed on `headnoteEpoch` and `entriesEpoch` (bookmark commits already bump these, around 696–719).
- `src/flow/ScriptureZone.tsx` — MODIFY. Retype `remembered` to `{ chapter: number; verseStart: number; verseEnd: number }[]` and update the match at around line 145. Check the ChapterPage caller (`src/knot/ChapterViewer.tsx`) still typechecks; its headnote highlight uses `highlight`, not `remembered`.
- `test/entries.test.ts` — MODIFY. Add tests for the two new queries. Retire the `candidate_marked` assertion at lines 255–268.
- `test/ui-contracts.test.ts` — MODIFY. Update lines 920–943 (the verse sheet has no "Later" and no `for later` label) and 1132.

### Verify

- `npx vitest run test/entries.test.ts test/ui-contracts.test.ts`, then the gate.

### Done when

- The gate is green, and stories 1, 3 and 6 are satisfied.
- Rollback: revert the commit.

## S03 — The book end stops offering verses

Depends: S02. Worker: slice-builder.

Owner decision, 2026-12-25: leave the learning offer out of the book end. This replaces the
slice approved on 2026-12-21, which rebuilt the offer from bookmarks.

Outcome: finishing a book shows no "Learn any of what you marked?" list. Bookmarks stay bookmarks.
Demo: with synthetic data, bookmark two verses in Jude, seal the last chapter → no offer → both are still in Library › Bookmarks.

### Files

- `src/flow/DismissalZone.tsx` — MODIFY. Remove the offer block (`bookEndOffer`, `picked`, `plan`, `asking`, `finishAfter`, `togglePick`, `start`, `startPicked`, `done`), `promotionMessage`, their props and styles. Leave `RuledRow` "Learn a passage" (seal-flow removes it), Contents and the next-book choice alone.
- `src/flow/Flow.tsx` — MODIFY (hotspot). Remove the book-end `candidates` and `learnedIds` state, `handlePromote`, `promotionKey`, `promotionResolved`, `promotionMessage` and the `book_end_offer_done` read and write. Old `book_end_offer_done` rows stay in `meta`, unread. Keep anything the verse sheet still uses. Update the onLearn copy (around 758) so it no longer mentions Later.
- `src/flow/dismissalReadiness.ts` — MODIFY. Remove the `learning` offer and its two inputs.
- `src/memory/queue.ts` — MODIFY. Delete `planAdmission` and `AdmissionPlan`, which have no other caller.
- `src/memory/memory.ts` — MODIFY. Delete `summarisePromotions`, which has no other caller.
- `test/dismissalReadiness.test.ts`, `test/queue.test.ts`, `test/reviewStore.test.ts` — MODIFY. Drop the cases for what's deleted.
- `test/editionJourney.test.ts` — MODIFY. Around 259–264 and 333: finishing a book leaves its bookmarks in place and adds nothing to Memory.
- `test/ui-contracts.test.ts` — MODIFY. Replace the offer contracts (`planAdmission`, `bookEndOffer`, the book-end copy) with one that the offer is gone.
- `docs/brand-voice-inventory.json` — only if its checks flag the change.

Mechanical deletions take this over eight files. Settings' "Suggested batch size" is left for the end-of-book plan (#96), which removes it.

### Verify

- `npx vitest run test/editionJourney.test.ts test/dismissalReadiness.test.ts test/queue.test.ts test/reviewStore.test.ts test/ui-contracts.test.ts test/brand-voice.test.ts`, then the gate.

### Done when

- The gate is green, and stories 4 and 6 are satisfied.
- Rollback: revert the commit.

## S04 — Memory without Later

Depends: S03. Worker: slice-builder.

Outcome: Memory shows no "Saved for later" row or page, the picker has no "Save for later" button, and the Memory-side Later API is gone.
Demo: open Memory: Review, Browse and Add only. In Add a passage, only the learn action remains.

### Files

- `src/knot/MemoryModal.tsx` — MODIFY. Remove the `later` screen, the Saved for later `RuledRow`, `laterCount`, `onLater`, `onSaveForLater`, the passage page's `from: 'later'` path and its back label, and the `memory.later()` memo. Line references (approximate): 83–84, 145–148, 181–184, 336, 376, 468, 488, 509, 520, 531–540, 599–602, 669–692, 725, 769, 812, 857.
- `src/knot/PassagePicker.tsx` — MODIFY. Remove `onSaveForLater` and the "Save for later" button (around 49, 80, 160–163 and 278–280).
- `src/memory/memory.ts` — MODIFY. Delete `markCandidate`, `unmarkCandidate`, `unmarkOne`, `unmarkCandidateById`, `markedSaves`, `setMarkedSaves`, `forgetMarkedSave`, `candidates`, `candidatesForChapter`, `later`, `saveForLater`, `learnRange`, unpromoted-range editing in `editIn`, and `marksPerChapter`, along with their callers. Keep `tidyMarks`, `promote` (if anything still uses it, otherwise delete it), `add` (with its learn-in-place branch documented as handling leftover rows only), `learned`, `isLearned` and review paths.
- `test/memory.test.ts` — MODIFY. Remove the mark, unmark, later, saveForLater and marksPerChapter suites. Keep add, learned, tidy and review tests.
- `test/reviewStore.test.ts` — MODIFY. Remove or rewrite lines 777–806 and 979–989.
- `test/ui-contracts.test.ts` — MODIFY. Update lines 576 and 609–617 (no "Saved for later" in Memory), and add a contract that `PassagePicker.tsx` has no `Save for later`.

### Verify

- `npx vitest run test/memory.test.ts test/reviewStore.test.ts test/ui-contracts.test.ts`, then the gate.

### Done when

- The gate is green, and story 5 is satisfied. A typecheck shows no dangling callers.
- Rollback: revert the commit.

## S05 — Words, release note and the device check

Depends: S04. Worker: inline (the orchestrator, which holds the emulator).

### Files

- `docs/CONTEXT.md` — MODIFY. Remove "Later" and "Saved verse". Bookmark becomes "a place kept in the text". Update lines around 80, 127–128, 140–150 and 179.
- `JOURNAL.md` — MODIFY. Add the decision: Later merged into Bookmark; the E4 signal ends; the format-1 restore side effect is accepted.
- `src/whatsNew/index.ts` — MODIFY. Add the release's entry. Draft: "Later is now part of Bookmarks: one Save bookmark in the verse menu, and everything you saved for later is in Library › Bookmarks."

### Device checklist (mandatory: data migration)

Use the emulator (AVD `edition`) and the dev app, with synthetic data only.

1. **Before.** On a bundle from `main`:
   - mark 2 verses Later while reading;
   - save 1 passage with the picker's "Save for later";
   - bookmark 1 verse, the same range as one of the Later marks;
   - start learning 1 passage, and note Memory's due count;
   - export a backup.
2. **Upgrade.** Switch Metro to `feat/save-merge` and cold-start. Expect: Library › Bookmarks lists 3 entries (2 marks + 1 picker save; the shared range is listed once, alongside the original bookmark). Memory shows no Saved for later, and its due count is unchanged. Fail: missing, duplicated or extra entries, or a changed due count.
3. **Idempotent.** Cold-start again. Expect the same 3 bookmarks. Fail: any change.
4. **Read.** Open the chapter with a bookmarked verse. Expect the verse tinted. Remove the bookmark from the verse menu; expect the tint to go at once. Fail: no tint, or a stale tint.
5. **Restore.** Restore the backup from step 1, which holds Later rows, then reload. Expect the same bookmarks as step 2 (the restored Later rows are moved again) and the learned passage intact. Fail: Later rows visible anywhere, or the learned passage lost.
6. **Book end.** Using a short book (for example Jude) with 2 bookmarks, seal its last chapter. Expect "You finished Jude", its Contents and the next-book choice, with no learning offer, and both bookmarks still in Library › Bookmarks. Fail: any offer, a gap where it was, or a missing bookmark.
7. **Failure and retry.** Not forced on the device. The rollback is covered by `test/laterMove.test.ts` (transaction). Record this as an automated-only gap.

Record each result in PROGRESS.md; anything not run is a gap.

### Done when

- The checklist is recorded and the gate is green.
- Rollback: revert the commit (docs and note only).

## S06 — Final audit and outcome

Depends: S05. Worker: inline.

Run an independent final diff audit against `plan.html` and this file, then fix any HIGH or MEDIUM gaps. Then:
- write `OUTCOME.md` (commits and PR, verification, gaps, disposition);
- redraw How it works in `plan.html` from the code as built, marked Built;
- update `docs/plans/README.md` and `STATUS.md`.

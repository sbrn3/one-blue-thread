# Execute End of a book

Grade: **C3** — new persistent state that crosses the session, Read and the end-of-book
screen. About 14 files, 4 slices, no migration, no new package, no notification change.

Issue: #96 (end-of-book half; seal-flow owns the daily half). Grill: owner, 2026-12-25.
Approved by the owner 2026-12-25; open decisions: none. Build queue position: last (owner).

## Requirements

1. As a reader who finishes a book, I want to choose what to read next, so that the app never
   chooses for me.
2. As a reader choosing on the day I finish, I want that book to open on my next reading day,
   and to be able to change my mind until then.
3. As a reader who closes the app without choosing, I want Read to open on "What will you read
   next?" the next day, and to stay there until I choose. No chapter opens and nothing is
   logged as read.
4. As a reader on that page, I want my choice to open straight away as today's reading.
5. As a reader, I want up to four quick picks, each with its reason, none selected for me, and
   search and all 66 books beneath them.
6. As a reader choosing a book I've partly read, I want to carry on after my last sealed
   chapter, and the button to say so ("Continue Genesis at chapter 12").
7. As a reader who chose my next reading in the Library before finishing, I want that choice
   kept and no question asked.
8. As a reader upgrading with a book already queued, I want to see it first, marked "You chose
   this earlier", so that it isn't lost.
9. As a reader finishing a book, I want a closing screen in this order: the cloth, "You
   finished James", Contents, headnote, "What will you read next?", BibleProject's overview,
   Read again. No verses to learn (owner, 2026-12-25; built by save-merge S03).
10. As a reader, I don't want a "Suggested batch size" setting that no longer does anything.
11. As a TalkBack or large-text reader, I want each pick read as one item with its reason and
    selected state, at least `tokens.control.minTarget`, and unclipped.

Edge cases: finishing Revelation wraps to the first unfinished book; all 66 finished makes
every book eligible again; choosing the book just finished starts it again at chapter 1 with
its own `book_start`; several days without choosing stay unread, as any missed day; the 4 AM
change with the picker open is refused by the existing token check; a chapter that won't load
leaves the question up and writes nothing; a restored older backup has no waiting state and
opens where it left off.

**Testing decisions.** `test/session.test.ts` with `openTestDb`, an injected clock and
synthetic text; quick picks as a pure function in a new `test/nextBook.test.ts`;
`test/editionJourney.test.ts` for the journey; UI wiring as source contracts in
`test/ui-contracts.test.ts`. Existing tests that pin the automatic next book are changed on
purpose: `test/session.test.ts` around 83–166 and 425–435, `test/tapestryHistory.test.ts:241`,
`test/tapestryPick.test.ts:376–379`. Only a device shows the page, TalkBack and large text: S04.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice,
`git status --short`, `git log --oneline -5` and named files. Append one `PROGRESS.md` entry
of at most 80 tokens, return at most 150 tokens, and stop. At most about 8 files per slice,
at most 3 of them hotspots. TDD per seam. The orchestrator owns diff review, gate, commits.

## Standing decisions

- Branch `feat/end-of-book` from then-current `main`, own worktree, one PR. Standing
  authority (AGENTS.md → Orchestration) covers commit, push, PR, merge and tag.
- `events` stays append-only and gains no type; no migration; no `Math.random()`.
- **State.** One new `meta` key, `awaiting_next_book`: the id of the finished book, or `''`.
  Set in the sealing transaction; cleared only by `commitTarget`. The cursor (`current_book`,
  `current_chapter`) stays on the finished book until a choice opens, so everything that reads
  it still finds a real book.
- **One door.** Every choice goes through `previewReadingChange` and `makeReading`. On the
  sealed day that stages `pending_reading`; on a later day it commits today. `pickNextBook`,
  `requeuesOnStage` and every write of `next_book` by the session go. A leftover `next_book`
  is read once, as story 8's pick, and cleared by `commitTarget`.
- `book_start` is written when the book opens, never at the finishing seal.
- Design: existing controls and the existing `BookPicker` rows; no new artwork, so no mockup.
  The owner is keeping visual work for Codex.
- Out of scope: the daily close (seal-flow), the overview card (#108), #116.

## Queue fit

Checked 2026-12-25 against the Build queue (#84). Position: last, after memory-reminders. Earliest
sensible: straight after seal-flow, once save-merge and change-book have also shipped.

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| tapestry-art | `DismissalZone.tsx`, `Flow.tsx`; shows the finished book's cloth | Keep its cloth and picker; only what follows it moves |
| save-merge | S03 (revised 2026-12-25) removes the learning offer | Must ship first; S03 here removes the leftover setting |
| change-book | `resumeChapter(db, book)`; "Read it today" and "Read it next" | Must ship first; reuse `resumeChapter`; its confirm must work while a choice is waiting |
| seal-flow | `DismissalZone` daily order, `handleSeal`, `journalReady` | Must ship first; keep its daily rows and "preserve next-book selection" contract |
| page-transitions | Motion between Read's pages | The question page changes with no motion of its own |
| memory-reminders | Syncs from `App.tsx`; "You haven't read today yet" | True while waiting. A tap on it opens Read, which shows the question |

No overlap: app-icon, memory-one-tap, prayer-repeat.

## Slices

Run in order: S01 → S02 → S03 → S04.

## S01 — Finish a book and choose the next one

Depends: none. Worker: slice-builder-hard. 🟡 high-effort: moves the reader's place, with no
existing pattern for a day without a reading.

Outcome: finishing a book asks for the next one, and Read waits until there's an answer.
Demo: seal Jude's chapter → choose Ruth → next day Ruth 1 opens. Repeat without choosing →
next day the question shows → choose → Ruth 1 opens at once.
Safety/recovery: the waiting state lands in the seal's own transaction, or not at all; a
failed chapter load keeps the question and writes nothing.

### Files

- `src/state/session.ts` — MODIFY (hotspot).
  - `SessionStatus` gains `'choosing'`.
  - `seal()`: a finish with a staged reading keeps its current path. Otherwise write
    `book_finish`, set `awaiting_next_book`, leave the cursor alone, write no `book_start`.
  - `load()`: today unsealed, nothing staged to apply and `awaiting_next_book` set → status
    `'choosing'`, `day` today, no sittings, no text load.
  - `commitTarget()`: clear `awaiting_next_book` and any leftover `next_book`. Write
    `book_start` when the book differs **or** a choice was awaited, so rereading the finished
    book starts afresh.
  - `assess()`: accept `'choosing'` as `when: 'today'`. Its lines say only what's true: no
    "instead of", no "stops where it is" for a finished book. On the sealed day, with no
    earlier choice, `nextAfterToday` has no replacement to mention.
  - `makeReading()`: works from `'choosing'` and ends in `'ready'`.
  - `nextBookNeeded` becomes: a choice is awaited and nothing is staged. Remove
    `pickNextBook` and `requeuesOnStage`.
- `src/flow/NextBook.tsx` — NEW. "What will you read next?", `BookPicker`, and one button once
  a book is selected: "Start Ruth" or "Continue Genesis at chapter 12" (`resumeChapter`).
  Shows the refusal or load error under the button, announced.
- `src/flow/Flow.tsx` — MODIFY (hotspot). After all hooks, `'choosing'` renders `NextBook` as
  Read's page. The launch weave's `done` and the once-a-day `notifier.sync` accept
  `'choosing'`. No `reading_start`, place, prewarm or seal runs in it.
- `src/flow/DismissalZone.tsx` — MODIFY. Replace the "What's next" block with `NextBook`. Once
  staged: "Next reading: Ruth, as you chose." with a "Change" link that reopens it.
- `src/ui/EditionRoot.tsx` — MODIFY (hotspot). While choosing, no book is marked as the
  current reading in the Library, and the What's new popup can still open.

### Tests

- `test/session.test.ts` — finish waits and writes no `book_start`; choice on the day opens
  next day; changed twice, last one wins; no choice → `'choosing'` for several days; choice
  then → ready today, one `book_start`; staged earlier → no question; leftover `next_book`;
  reread; last book of the Bible; load failure; 4 AM change; a rolled-back seal leaves nothing.
- `test/editionJourney.test.ts` — the whole demo, both ways.
- `test/tapestryHistory.test.ts`, `test/tapestryPick.test.ts` — updated expectations.
- `test/ui-contracts.test.ts` — `'choosing'` page, launch released, one write path.
- `test/backup.test.ts` — `awaiting_next_book` round-trips.

### Stop inspecting when

- Every reader of `session.status` and `current_book` in `src` has been checked for
  `'choosing'`. If one can't cope, stop and report it.

### Verify / Done when

- Focused tests, then the gate. Stories 1–4, 6–7. Rollback: revert the commit; the older code
  ignores the key and reopens the finished book's last chapter.

## S02 — Quick picks with reasons

Depends: S01. Worker: slice-builder.

Outcome: up to four picks from the reader's own history, each saying why.
Demo: synthetic history (James finished, Genesis sealed to 11) → 1 Peter, Genesis from chapter
12, Mark (no Gospel read yet), 2 Peter.
Safety/recovery: a pure read; an empty or odd history still gives at least one pick.

### Files

- `src/library/nextBook.ts` — NEW, pure over rows. `quickPicks(db, finishedBook): QuickPick[]`
  with `{ book, chapter, reason }`. Eligible = every book without a `book_finish`, never the
  one just finished; all 66 finished → every book but that one. "After" means canon order,
  wrapping once. In order, skipping a book already picked and taking the rule's next match:
  1. `next_book` left from an older version — "You chose this earlier".
  2. The next eligible book after the finished one — "Next in the Bible".
  3. The eligible book with the most recent seal — "Carry on from chapter N". Omit if none.
  4. The part of the Bible sealed least recently, never-read parts first, leaving out the
     finished book's own part — "Something different". Take its starter, else its first
     eligible book; a part with none left is passed over. Never-read parts tie in this order:
     Gospels and Acts, Poetry and wisdom, History, Law, Letters and Revelation, Prophets.
  5. The next eligible book of four chapters or fewer — "A short one".
  At most four, or five with rule 1.
- `src/text/canon.ts` — MODIFY. `PARTS`, the six parts below by book id, and `partOf(id)`. Every
  one of the 66 books is in exactly one part.

| Part | Books | Starter |
| --- | --- | --- |
| Law (5) | Genesis, Exodus, Leviticus, Numbers, Deuteronomy | Genesis |
| History (12) | Joshua, Judges, Ruth, 1 Samuel, 2 Samuel, 1 Kings, 2 Kings, 1 Chronicles, 2 Chronicles, Ezra, Nehemiah, Esther | Ruth |
| Poetry and wisdom (5) | Job, Psalms, Proverbs, Ecclesiastes, Song of Solomon | Psalms |
| Prophets (17) | Isaiah, Jeremiah, Lamentations, Ezekiel, Daniel, Hosea, Joel, Amos, Obadiah, Jonah, Micah, Nahum, Habakkuk, Zephaniah, Haggai, Zechariah, Malachi | Jonah |
| Gospels and Acts (5) | Matthew, Mark, Luke, John, Acts | Mark |
| Letters and Revelation (22) | Romans, 1 Corinthians, 2 Corinthians, Galatians, Ephesians, Philippians, Colossians, 1 Thessalonians, 2 Thessalonians, 1 Timothy, 2 Timothy, Titus, Philemon, Hebrews, James, 1 Peter, 2 Peter, 1 John, 2 John, 3 John, Jude, Revelation | Philippians |

- `src/ui/BookPicker.tsx` — MODIFY. Optional `picks` replaces `recommended`: name, chapters and
  reason in one row. Onboarding, if it still uses `recommended`, is unchanged.
- `src/flow/NextBook.tsx` — MODIFY. Pass the picks, heading "A few ideas".

### Tests

- `test/nextBook.test.ts` — NEW. `PARTS` holds every `CANON` book exactly once, in canon order,
  and each starter is in its own part; the demo; each rule alone; duplicates take the next match; new
  reader; wrap after Revelation; one book left; all 66 finished; a reread of a finished book;
  the same history always gives the same picks.
- `test/ui-contracts.test.ts` — reasons shown and spoken, none preselected.

### Verify / Done when

- Focused tests, then the gate. Stories 5, 6, 8, 11. Rollback: revert; the fixed list returns.

## S03 — A quieter closing screen

Depends: S01. Worker: slice-builder.

Outcome: the end of a book reads as one closing, and the leftover setting is gone.
Demo: finish Jude with a headnote → story 9's order; Settings has no batch size.
Safety/recovery: stored `recall_cap` values and `recall_cap_changed` events stay, unread.

### Files

- `src/flow/DismissalZone.tsx` — MODIFY. Story 9's order at a book's end; ordinary days keep
  seal-flow's. `OverviewLink` loses its "And now," lead.
- `src/flow/dismissalReadiness.ts` — MODIFY. Delete `openOffers`, `Offer` and `OfferInput`,
  which nothing calls.
- `src/knot/MoreSection.tsx` — MODIFY (hotspot). Remove the "Suggested batch size" row and page.
- `src/state/navigation.ts` — MODIFY. Remove `memory` from `SETTINGS_PAGES`.
- `src/memory/memory.ts`, `src/memory/queue.ts`, `src/memory/leitner.ts` — MODIFY. Remove
  `recallCap`, `suggestedBatchSize`, the setter, `recallBatchSize` and constants with no caller
  left. Keep the event type in `src/log/types.ts`.

### Tests

- `test/dismissalReadiness.test.ts`, `test/memory.test.ts`, `test/queue.test.ts`,
  `test/navigation.test.ts` — drop or update the retired cases.
- `test/ui-contracts.test.ts` — order at a book's end; no batch-size page.

### Verify / Done when

- Focused tests, then the gate. Stories 9, 10. Rollback: revert the commit.

## S04 — Device check and release

Depends: S01–S03. Worker: inline, with a checker.

AVD `edition`, pinned serial, dev app, synthetic data. PASS, FAIL or CANNOT-REPRODUCE each:

1. Finish Jude, choose Ruth, change to Jonah, move to the next day: Jonah 1 opens.
2. Finish Jude, close without choosing, open next day: the question, with the launch weave
   gone. Relaunch: still there. Move on another day: still there.
3. Choose from it: chapter 1 opens at once, and the seal works that day.
4. Choose a partly read book: it continues at the right chapter.
5. While the question waits: Library, Memory, Pray and Settings work; "Read it today" from the
   Library answers it.
6. Upgrade over a synthetic build of current `main` with a queued book: it shows first.
7. Finish a book after choosing the next in the Library: no question.
8. Day, Night, the largest text and TalkBack on both places the question appears.

Then: What's new entry and version; redraw How it works as Built; ledger, `STATUS.md`,
`ROADMAP.md`; close #96 with seal-flow credited for the daily half. Rollback: revert the PR.

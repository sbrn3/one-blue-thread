# Execute Change book

Grade: C2. A UI change in two places (the Library book page and Settings) over two
layers (UI and a read-only log query), about 11 files, in 2 slices. It extends an
existing page grammar, so one mockup, not three directions (`mockup.html`). No
protected mechanism: no event-log schema change, no migration, no notifications,
no backup crypto. The write path is the existing `makeReading` in
`src/state/session.ts`, unchanged; nothing new is stored.

Issue: #112. Approved by the owner 2026-12-22; open decisions: none. Grill: owner, 2026-12-22. The unexplained jump back to James 1 is #116,
out of scope.

## Requirements

1. As a reader on another book's page in the Library, I want a main button that makes
   that book my reading, so that I can switch books without opening a chapter and
   scrolling to its end.
2. As a reader switching to a book I've partly read, I want it to pick up at the
   chapter after my last sealed one, labelled "Continue 1 Peter at chapter 3", so that
   switching back and forth costs nothing.
3. As a reader switching to a book I've never read or have finished, I want it to start
   at chapter 1, labelled "Start 1 Peter".
4. As a reader, I want the same confirm step the chapter page uses (what changes, the
   queue included) before anything is written, with "Read it today" before today's
   reading starts and "Read it next" once it has started or been sealed.
5. As a reader on my current book's page (where tapping the book title on Read lands),
   I want "Read another book", so that I can reach the shelf of all 66 books from there.
6. As a reader in Settings, I want a "Change book" row at the top of Reading, showing
   where I am (e.g. "James 4"), that closes Settings and opens the Library's shelf.
7. As a TalkBack user, I want the new button, link and row announced by their labels,
   at the 48-point target floor, and focus to land on the confirm title when it opens.
8. As a reader at large text sizes, I want the button label to wrap, not clip.

Edge cases: a reading already staged for the next day shows the existing "already your
next reading" message; the queued book's handling is the existing preview's
(`assess` in `src/state/session.ts`); a 4 AM rollover while the confirm is open is
refused by the existing token check; a merge-forward day records only its first
chapter, so a resume after one may repeat a short merged chapter (accepted); a restored
older backup derives the resume point from its own log. Offline: bundled WEB always
loads. Translation switches don't apply.

**Testing decisions:**
- New pure query `resumeChapter(db, book)` in `src/library/search.ts`, tested in
  `test/library.test.ts` with the better-sqlite3 test db and synthetic events: never
  read → 1; last seal James 2 → 3; last seal on the last chapter with no finish → that
  chapter; a `book_finish` after the last seal → 1; a later seal after a finish → its
  chapter + 1.
- The write path is the existing `makeReading`, already covered by
  `test/session.test.ts`; add none there.
- Component behaviour is pinned with source contracts in `test/ui-contracts.test.ts`
  (the existing pattern): Library's book page renders `<MakeReadingAction` only when the
  book isn't `here`; Library still never uses `useSession`, `.load(` or `seal(`;
  ChapterViewer uses `<MakeReadingAction` and no longer calls `makeReading` itself;
  the Settings index has a "Change book" row wired to `onChangeBook`.
- Voice: the new `src/knot/MakeReadingAction.tsx` goes in
  `docs/brand-voice-inventory.json` as `operation-consent-error`. `test/appearancePalette.test.ts` doesn't list
  `ChapterViewer`, so the lifted file needs no entry there.
- Only a device shows the look against `mockup.html`, the confirm placement and large
  text. Checked on the emulator (AVD `edition`) with synthetic data.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice,
`git status --short`, `git log --oneline -5`, and named files. Do not read
`plan.html`, other slices, project status/history, or `../thread-plan_3.html`. Append
one bounded `PROGRESS.md` entry, return at most 150 tokens, and stop.

Budgets: slice target <=1,200 tokens, hard limit 2,000; progress entry <=80; worker
result <=150. At most about 8 files per slice, at most 3 shared hotspots.

Inspect narrowly: list paths first, search bounded symbols, read line ranges, show quiet
test output unless a failure needs expansion.

## Standing decisions

- Branch: `feat/change-book` from `main`, in its own worktree; one PR. Standing
  authority (AGENTS.md → Orchestration) covers commit, push, PR, merge and tag.
- Hard rules: `events` append-only; migrations additive-only; no `Math.random()`. A
  slice that seems to need a migration or a new `meta` key stops and re-plans.
- Unverifiable steps: record a gap; never claim a pass.
- Visual standard: `mockup.html` frames 1–4.
- Release: a reader-visible tag, so add a What's new entry, e.g. "Switch books from a
  book's page in the Library, or from Settings › Change book."

## Slices

Run in order. S01 → S02.

## S01 — Switch to another book from its page

Depends: none. Worker: slice-builder.

Outcome: on any book's page in the Library that isn't the current book, one main button
makes it the reading, resuming a partly read book, through the existing confirm step.
The current book's page gains "Read another book" to the shelf.
Demo: Library → 1 Peter (last sealed 1 Peter 2) → "Continue 1 Peter at chapter 3" →
confirm lists the effects → "Read it next" → "1 Peter 3 opens on your next reading
day." → next logical day Read opens 1 Peter 3.
Safety/recovery: the existing token-checked `makeReading`; nothing is written before
confirm; failures say "Nothing was changed".

### Files

- `src/library/search.ts` — MODIFY — add `resumeChapter(db: SqlDb, book: string): number`.
  One query over `events` for the book's latest `seal` and latest `book_finish` by `id`.
  No seal, or a finish after the last seal → 1. Else `min(seal.chapter + 1, count)`
  where count is `bundledChapterCount(book)`; the last chapter stays itself.
- `src/knot/MakeReadingAction.tsx` — NEW — `MakeReadingAction({ target, label, resetKey })`.
  Lift the idle → confirm → saving → done/failed state machine and its JSX out of
  `ChapterViewer` (`askToMakeReading`, `confirmMakeReading`, the `ReadingChange` type,
  the `styles.change*` styles) unchanged in wording. `label` is the idle button's
  text; idle uses the primary variant when a prop `primary` is set, else secondary.
  Focus moves to the confirm title when it opens (`focusOn`, as Settings uses).
  Reads `readerTone(useReaderPalette())` for colours.
- `src/knot/ChapterViewer.tsx` — MODIFY — replace the lifted block with
  `<MakeReadingAction target={{ book, chapter }} label="Make this my reading" resetKey={refKey} />`
  in the same place. Behaviour and wording unchanged.
- `src/library/Library.tsx` — MODIFY — `BookPage`: when `!here`, render
  `<MakeReadingAction primary target={{ book, chapter: c }} label={…} resetKey={book} />`
  where `c = resumeChapter(db, book)` (memoised on `db, book, refreshKey`); label
  `Continue ${bookName} at chapter ${c}` when `c > 1`, else `Start ${bookName}`.
  When `here`, keep `Continue …` and add `<ActionButton label="Read another book" variant="link" onPress={p.onShelf} />`
  under it. `onShelf` is a new `LibraryProps`/`PageProps` callback.
- `src/ui/EditionRoot.tsx` — MODIFY — add `openShelf`: select the Library tab and
  return it to its root (the same-tab `tab` action does this in
  `src/state/navigation.ts`), passed to `<Library onShelf>`.
- `docs/brand-voice-inventory.json` — MODIFY — add `src/knot/MakeReadingAction.tsx`:
  `["operation-consent-error"]`.
- `test/library.test.ts` — MODIFY — `resumeChapter` cases from Testing decisions.
- `test/ui-contracts.test.ts` — MODIFY — the contracts from Testing decisions; update the
  existing "a browsed chapter never loads the session" test to include the new file in
  its no-`useSession` loop.

### Tests

- `test/library.test.ts` — `resumeChapter`, five cases, synthetic events.
- `test/ui-contracts.test.ts` — Library book page and ChapterViewer contracts.

### Verify

- `npx vitest run test/library.test.ts test/ui-contracts.test.ts test/brand-voice.test.ts`
- `npm test` and `npm run typecheck`
- Checker (emulator, synthetic data): mockup frames 1–3, PASS/FAIL each; confirm then
  next day opens the resumed chapter; 200% text wraps the button.

### Done when

- The gate is green; stories 1–5, 7, 8 hold.
- Rollback: revert the slice commit; `makeReading` and the log are untouched.

## S02 — Change book from Settings

Depends: S01 (`openShelf`). Worker: slice-builder.

Outcome: Settings › Reading starts with "Change book", detail the current place, which
closes Settings and opens the Library's shelf.
Demo: Read → gear → "Change book · James 4" → Settings closes → Library shelf.
Safety/recovery: N/A, navigation only.

### Files

- `src/knot/MoreSection.tsx` — MODIFY — `SettingsIndex`: a new `onChangeBook` prop; first
  row of `Group label="Reading"`:
  `<RuledRow title="Change book" detail={place} icon="read" onPress={onChangeBook} />`,
  `place` from `meta` `current_book`/`current_chapter` via `referenceLabel`, omitted
  when unset.
- `src/knot/Knot.tsx` — MODIFY — a new `onChangeBook` prop; the handler closes the modal
  (`dispatch({ type: 'close' })`) then calls the prop; passed to `SettingsIndex`.
- `src/ui/EditionRoot.tsx` — MODIFY — `<Knot onChangeBook={openShelf} />`.
- `test/ui-contracts.test.ts` — MODIFY — contract: the Reading group's first row is
  "Change book", wired to `onChangeBook`; EditionRoot passes `openShelf`.

### Verify

- `npx vitest run test/ui-contracts.test.ts`
- `npm test` and `npm run typecheck`
- Checker (emulator): mockup frame 4 PASS/FAIL; the row closes Settings and shows the
  shelf; TalkBack reads "Change book, James 4".

### Done when

- The gate is green; stories 6 and 7 hold.
- Rollback: revert the slice commit.

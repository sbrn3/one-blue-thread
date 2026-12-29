# Execute Everyday bugs (#138, #139, #140, #156, #157, #162)

Grade: C3 Sliced — ~16 files across 4 layers (Memory review, Library/ChapterViewer, Session state, Study/ReadingOptions UI), 4 vertical slices, 2 shared hotspots (`src/state/session.ts`, `src/flow/Flow.tsx` → `src/read/Read.tsx`), zero protected mechanisms and zero schema migrations.

## Requirements

1. As a reader reviewing memory cards, if loading the grade intervals fails I want the error logged to `error_log` and the busy state cleared with a working "Try again" control so the review row never freezes (#138).
2. As a reader editing a headnote in a chapter opened from Reading history, when I press Back, Cancel, or Close with unsaved changes I want a "Discard what you wrote?" (Keep editing / Discard) prompt instead of silently losing my text (#139).
3. As a reader resuming an unfinished book partway (for example 1 Peter at chapter 3), I want the reading header's day counter to continue from when I started that reading of the book instead of restarting at day 1, while rereading a finished book still starts fresh at day 1 (#140).
4. As a reader tapping my current chapter ("Where you are reading") from Library search while the soft keyboard is visible, I want the keyboard to dismiss automatically as Read opens (#156).
5. As a reader opening Reading options on a narrow phone (360×740 dp) or scrolling to the bottom on Android gesture navigation, I want all four "On the page" rows to fit cleanly at font scale 1.0 and the bottom caption to clear the gesture pill (#157).
6. As a reader pressing Back from a full study page (Background or dictionary article) after the reading page moved, I want the docked study sheet to open directly on the current verse in its low state without flashing the old raised sheet for ~0.8 s (#162).

Testing decisions: Vitest (`node` environment) with `better-sqlite3` covering `reviewStore.preview` error logging and retry (`test/reviewStore.test.ts`), `commitTarget` unfinished-book resume vs reread (`test/session.test.ts`), immediate `followPause.catchUp` / `settle` (`test/followPause.test.ts`), and source-contract pins (`test/ui-contracts.test.ts` → `test/uiContracts.test.ts`, `test/brand-voice.test.ts` → `test/brandVoice.test.ts`, `test/appearancePalette.test.ts`, `test/boundaries.test.ts`). One focused emulator check at the end of S04 verifies the 5 visible UI fixes (`#139`, `#140`, `#156`, `#157`, `#162`) on AVD `edition` (`com.sngugi.thread.dev`, synthetic data only).

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice, `git status --short`, `git log --oneline -5`, and named files. Do not read `plan.html`, other slices, or `../thread-plan_3.html` unless named. Append one bounded `PROGRESS.md` entry (`SNN status | files N | focused result | suite result | types result | gap …`, ≤80 tokens), return at most 150 tokens, and stop.

Budgets: ≤8 files and ≤3 shared hotspots per slice; slice target ≤1,200 tokens (hard limit 2,000, bytes/4). Run the slice's focused tests, `npm test`, `npm run typecheck`, and `$code-review` per slice.

## Standing decisions

- Branch/worktree/PR policy: build on `fix/everyday-bugs` in a sibling build worktree (`thread-everyday-bugs-build`) branched from `main` after `deep-bugs` merges; 4 ordered commits (`S01`–`S04`), 1 PR closing `#138`, `#139`, `#140`, `#156`, `#157`, `#162`. Standing authority (owner, 2026-12-20) covers commit, push, PR, merge (`--match-head-commit`), and tag once approved and queued.
- What's new: owner approved (2026-12-29): fix-only bug release — no `RELEASES` entry in `src/whatsNew/index.ts`.
- Hard rules: `events` append-only; migrations additive-only (zero schema migrations); no `Math.random()`; synthetic data only on emulator; never touch release app `com.sngugi.thread`.
- Execution order: serial (`S01 → S02 → S03 → S04`), no parallel waves (S01–S04 all update `test/uiContracts.test.ts` / `test/ui-contracts.test.ts`).
- Cross-slice integration owner: Foreman / orchestrator (`inline`, S04 emulator verification & release).

## Queue fit

Checked 2026-12-29 against Build queue (`#84`, `Now: idle — queue empty`, rows 1–20 shipped/done) and 4 approved handoffs ahead of `everyday-bugs`: `1. housekeeping (fd094cd)` → `2. canonical-names (cf2e009)` → `3. project-kit-sync (ee96526)` → `4. deep-bugs (850cd47)`. **Recommended position: 5th — strictly after `deep-bugs`.**

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| `housekeeping` (`fd094cd`) | Zero app-code overlap; S03 prunes old worktrees and S01 reconciles rules/labels. | Queue after it. |
| `canonical-names` (`cf2e009`) | Mechanical renames: `src/flow/RecallZone.tsx` → `src/memory/ReviewSession.tsx` (`RecallZone` → `ReviewSession`), `src/review/ReviewCard.tsx` → `src/memory/ReviewCard.tsx`, `src/knot/ChapterViewer.tsx` → `src/library/ChapterViewer.tsx`, `src/flow/Flow.tsx` → `src/read/Read.tsx`, `src/flow/useNotesFollow.ts` → `src/read/useNotesFollow.ts`, `src/flow/followPause.ts` → `src/read/followPause.ts`, `test/ui-contracts.test.ts` → `test/uiContracts.test.ts`, `test/brand-voice.test.ts` → `test/brandVoice.test.ts`. | Queue after it and apply S01–S04 recipes to the canonical paths. |
| `project-kit-sync` (`ee96526`) | Zero One Blue Thread app-code overlap (`#147`). | Queue after it. |
| `deep-bugs` (`850cd47`) | Shares `src/state/session.ts` (`deep-bugs` touches `seal()`, `everyday-bugs` touches `commitTarget()`), `src/read/Read.tsx` (`deep-bugs` memoizes/stabilizes seal path, `everyday-bugs` wires `handleStudyDocked` / `follow.catchUp`), `test/session.test.ts`, and `test/uiContracts.test.ts`. | Zero behavioral conflict; queue strictly after `deep-bugs` so S02/S04 branch cleanly from its merged state. |

No overlap: rows 1–20 on `#84` are already shipped/done.

## Slices

Run in order: `S01 → S02 → S03 → S04`.

## S01 — Log failed memory preview and let retry clear busy state (#138)

Depends: none. Worker: `slice-builder` (5 files, 0 hotspots).

Outcome: when loading memory review grade intervals fails, the error is logged to `error_log` (without passage text), the row stops showing busy, and "Try again" reloads the preview cleanly.
Demo: trigger a throwing `scheduler()` during `preview()` → `{ ok: false, reason: 'error' }` + 1 `error_log` row → UI shows `"Couldn't load the intervals. Try again."` with active "Try again" button → tap retries and restores the grade strip.
Safety/recovery: `logErrorQuietly` never throws or logs passage text; retry clears stale error/busy flags cleanly.

### Files

- `src/memory/reviewStore.ts` — MODIFY — convert `refusal(e)` into a store-bound method `private refusal(op: string, e: unknown)` calling `logErrorQuietly(this.db, \`review ${op} failed\`, e)` whenever `!(e instanceof Refused)` (used by `preview`, `rate`, `reveal`, `commit`, etc., never throwing or logging passage text).
- `src/flow/RecallZone.tsx` (post-`canonical-names`: `src/memory/ReviewSession.tsx`) — MODIFY — in both `RecallZone`/`ReviewSession` and `EarlyReview`, add `previewFailed` + `previewAttempt` state (reset when `tokenKey`/card or `side` changes or on retry); on preview `'error'`, set `previewFailed(true)` and plain message `"Couldn't load the intervals. Try again."`; clear busy state when `previewFailed` (`pending={pending || (snap.side === 'back' && !shown && !previewFailed)}`); pass `onRetryPreview={previewFailed ? retryPreview : undefined}` where `retryPreview` resets `previewFailed`, clears `error`, and bumps `previewAttempt`.
- `src/review/ReviewCard.tsx` (post-`canonical-names`: `src/memory/ReviewCard.tsx`) — MODIFY — accept optional `onRetryPreview?: () => void`; on the back face when `onRetryPreview` is provided, render `<ActionButton label="Try again" variant="reversed" onPress={onRetryPreview} />` instead of the disabled grade strip (and hide `ActivityIndicator` since `pending` is false).
- `test/reviewStore.test.ts` — MODIFY — test throwing `scheduler()` in `preview()` (and `rate()`) returns `{ ok: false, reason: 'error' }`, writes one `error_log` row without passage text, and recovers cleanly on the next `preview()` once scheduler succeeds.
- `test/ui-contracts.test.ts` (post-`canonical-names`: `test/uiContracts.test.ts`) — MODIFY — pin `ReviewSession`/`RecallZone` clearing `pending` on preview failure and passing `onRetryPreview` to `ReviewCard`.

### Tests

- `test/reviewStore.test.ts` — `better-sqlite3` + throwing scheduler fake, confirming error logging and recovery.
- `test/uiContracts.test.ts` (or `test/ui-contracts.test.ts`) — source pin for `pending` clearing and `onRetryPreview`.

### Stop inspecting when

- `reviewStore.ts`, `RecallZone.tsx`/`ReviewSession.tsx`, `ReviewCard.tsx`, and matching tests are updated.

### Verify

- `npx vitest run test/reviewStore.test.ts test/uiContracts.test.ts test/brandVoice.test.ts test/boundaries.test.ts` (use pre-rename filenames if running before `canonical-names`)
- `npm test`, `npm run typecheck`, and `$code-review`.

### Done when

- Gate green, `$code-review` clean, edits stay inside owned files.
- Story #1 satisfied.
- Rollback: revert S01 commit.

## S02 — Keep book day counter on resume (#140) and guard dirty headnote Back (#139)

Depends: S01 (serial on `uiContracts.test.ts`). Worker: `slice-builder` (4 files, 1 hotspot: `src/state/session.ts`).

Outcome: resuming an unfinished book midway keeps its original reading start date and day counter without writing a duplicate `book_start`, and leaving a dirty inline headnote editor in Reading history asks "Discard what you wrote?" before discarding text.
Demo: resume 1 Peter at ch 3 after sealing ch 1–2 on earlier days → day count continues from original start; edit a Reading history headnote, type changes, press Back/Cancel/Close → "Keep editing / Discard" prompt appears.
Safety/recovery: `draftGuard` is owned by whichever editor is active (`editing` inline vs `<HeadnoteSheet>`), preventing one editor from clearing the other's dirty flag; standalone `ChapterViewer` falls back to `askedLocally`.

### Files

- `src/state/session.ts` — MODIFY — add `unfinishedBookStart(db: SqlDb, book: string): string | null`: find latest `book_finish` event `id` for `book` (or `0`); check for at least one `seal` event for `book` with `id > finishId`; if found, return the earliest `local_date` among `book_start`/`seal` events for `book` with `id > finishId`, else `null`. In `commitTarget(db, log, target, today)`: when `current !== target.book || awaited`, if `earlierStart = unfinishedBookStart(db, target.book)` is non-null, restore `meta.set(db, 'book_started_local_date', earlierStart)` without logging a duplicate `book_start`; otherwise keep existing `today` + `log.write({ type: 'book_start', ... })`.
- `src/knot/ChapterViewer.tsx` (post-`canonical-names`: `src/library/ChapterViewer.tsx`) — MODIFY — compute `editorDirty = editing && headnote !== null && ((draft !== null && draft.trim() !== headnote.text.trim()) || narrowed !== undefined)`. Sync `editorDirty` to `draftGuard?.setDirty` while `editing` (and pass `guard={editing ? undefined : draftGuard}` to `<HeadnoteSheet>` so the two editors never clobber `setDirty`). Track `askedLocally` for standalone `ChapterViewer`; `confirming = (draftGuard ? draftGuard.confirming : askedLocally) && editorDirty`. Route `stepOut` (Back), inline `"Cancel"`, and `ChapterViewer` `"Close"` (`onPress={back}`) through `requestLeaveEditor()` (closes if `!editorDirty`; calls `draftGuard.ask()` / `setAskedLocally(true)` if dirty; stays on prompt if already `confirming`). Render `"Discard what you wrote? It hasn't been saved."` with `"Keep editing"` (`draftGuard?.stay()`, `setAskedLocally(false)`) and `"Discard"` (`draftGuard?.discard()`, `setAskedLocally(false)`, close editor) matching `HeadnoteSheet.tsx`.
- `test/session.test.ts` — MODIFY — test resuming an unfinished book midway (e.g. 1 Peter started `2026-07-01`, ch 1–2 sealed, switched to Romans, resumed ch 3 on `2026-07-14`) keeps `book_started_local_date = '2026-07-01'`, `daysInBook = 14`, and writes no duplicate `book_start`; resuming an unfinished book after finishing another book (`awaited === true`) keeps its earlier start; rereading a finished book (`book_finish` after seals) starts fresh at `today` with a new `book_start`; switching to a book with a prior `book_start` but 0 seals starts fresh at `today`.
- `test/ui-contracts.test.ts` (post-`canonical-names`: `test/uiContracts.test.ts`) — MODIFY — pin `ChapterPage`'s discard prompt (`Discard what you wrote?`, `Keep editing`, `Discard`) and `ChapterViewer`'s `Close` routing through `back`, keeping `EditionRoot`'s `libraryBack` contract intact.

### Tests

- `test/session.test.ts` — `better-sqlite3` covering unfinished resume, awaited resume, finished reread, and zero-seal prior `book_start`.
- `test/uiContracts.test.ts` (or `test/ui-contracts.test.ts`) — source pin for discard prompt and `Close` → `back`.

### Stop inspecting when

- `commitTarget` and `ChapterViewer.tsx` match the recipe and existing `session.test.ts` / `bolt.test.ts` tests stay green.

### Verify

- `npx vitest run test/session.test.ts test/bolt.test.ts test/uiContracts.test.ts test/brandVoice.test.ts test/boundaries.test.ts`
- `npm test`, `npm run typecheck`, and `$code-review`.

### Done when

- Gate green, `$code-review` clean, edits stay inside owned files.
- Stories #2 and #3 satisfied.
- Rollback: revert S02 commit.

## S03 — Dismiss soft keyboard from Library search (#156) and fix Reading options height & clearance (#157)

Depends: S02 (serial on `uiContracts.test.ts`). Worker: `slice-builder` (4 files, 0 hotspots).

Outcome: tapping `"Where you are reading"` (or any result / leaving Library) dismisses the soft keyboard cleanly before Read appears, and Reading options fits all four "On the page" rows at `360×740 dp` (`font_scale 1.0`) with bottom clearance above Android's gesture pill.
Demo: search current chapter with keyboard up → tap → Read opens with keyboard gone; open Reading options on `360×740 dp` → all 4 switches visible and `Reduce motion` clears the gesture pill when scrolled.
Safety/recovery: `DOCKED_MAX = 0.6` stays unchanged for `VerseContextSheet`; only `ReadingOptions` opts into `OPTIONS_MAX = 0.76`.

### Files

- `src/library/Library.tsx` — MODIFY — import `Keyboard` from `'react-native'`; call `Keyboard.dismiss()` inside `openChapter` (before `p.onResume()` / `p.onPush` / `p.onReplace`), inside `openEntry`, and in a `useEffect` when `!active` (tab leave), so tapping `"Where you are reading"` or leaving Search never leaves the soft keyboard open over Read.
- `src/ui/Sheet.tsx` — MODIFY — add optional `maxHeightRatio?: number` to `SheetProps` (default `DOCKED_MAX` = `0.6` when `docked && !partial`); keep `export const DOCKED_MAX = 0.6;` unchanged and use `maxHeight: height * (maxHeightRatio ?? DOCKED_MAX)` in the docked branch so `VerseContextSheet` stays 60% untouched.
- `src/ui/ReadingOptions.tsx` — MODIFY — export/define `OPTIONS_MAX = 0.76`, pass `maxHeightRatio={OPTIONS_MAX}` to `<Sheet inTree docked ...>`, tighten vertical spacing (`content` `paddingTop: 12`, `section` `marginTop: 18`), and increase scroll `paddingBottom` to `Math.max(insets.bottom, 16) + 24` so all four "On the page" rows fit at `360×740 dp` (`font_scale 1.0`) and `Reduce motion`'s caption clears Android's gesture pill when scrolled.
- `test/ui-contracts.test.ts` (post-`canonical-names`: `test/uiContracts.test.ts`) — MODIFY — update the docked `maxHeight` regex (`maxHeight: height \* \(maxHeightRatio \?\? DOCKED_MAX\)`) while keeping `export const DOCKED_MAX = 0.6;` pinned; add pins for `Keyboard.dismiss()` in `Library.tsx` and `OPTIONS_MAX` + bottom clearance in `ReadingOptions.tsx`.

### Tests

- `test/uiContracts.test.ts` (or `test/ui-contracts.test.ts`) & `test/appearancePalette.test.ts`.

### Stop inspecting when

- `Library.tsx`, `Sheet.tsx`, `ReadingOptions.tsx`, and contract pins match the recipe.

### Verify

- `npx vitest run test/uiContracts.test.ts test/appearancePalette.test.ts test/brandVoice.test.ts test/boundaries.test.ts`
- `npm test`, `npm run typecheck`, and `$code-review`.

### Done when

- Gate green, `$code-review` clean, `DOCKED_MAX = 0.6` preserved.
- Stories #4 and #5 satisfied.
- Rollback: revert S03 commit.

## S04 — Eliminate stale raised sheet on Back from full study page (#162) and emulator check

Depends: S02, S03. Worker: `slice-builder` (then `Inspector` / `checker` emulator check across S02–S04). (7 files, 1 hotspot: `src/flow/Flow.tsx` → `src/read/Read.tsx`).

Outcome: pressing Back from a full study page (Background or dictionary article) after the reading page moved opens the docked sheet directly on the current verse in its low state with no ~0.8 s stale raised flash, while leaving normal scroll 180 ms pause and TalkBack suppression unchanged.
Demo: open verse → scroll away → open Background article → Back → docked sheet appears directly on current verse, low.
Safety/recovery: `screenReader`, `rangePreview`, `pickerOpen`, and `steering` guards stay intact; existing `useEffect` in `VerseContextSheet` stays as fallback for non-`pop()` transitions.

### Files

- `src/flow/followPause.ts` (post-`canonical-names`: `src/read/followPause.ts`) — MODIFY — add `catchUp(id: VerseId | undefined): void`: clears any pending pause timer; if `id` is defined and `!sameVerse(id, shown)`, calls `onVerse(id)` and `drop()` immediately (0 ms delay) without waiting `pauseMs`. Normal `lineMoved` and `settle(id)` keep the 180 ms pause unchanged.
- `src/flow/useNotesFollow.ts` (post-`canonical-names`: `src/read/useNotesFollow.ts`) — MODIFY — expose `catchUp(y?: number): void` that checks `open && !screenReader && verseRef.current !== null && !steering.value`, ensures boxes are loaded (`load()` if `ids.current.length === 0`), resolves `i = lineIndex(y ?? offsetRef.current())`, updates `current.value = i`, and if `ids.current[i]` exists and differs from `verseRef.current`, clears pending pause and invokes `onVerseRef.current(ids.current[i])` + `setLow(true)` synchronously in the same React event batch.
- `src/study/VerseContextSheet.tsx` — MODIFY — in `pop()`, when popping from `stack.length === 2` back to `{ kind: 'verse' }`, call `props.onDocked?.(true)` synchronously in the same handler (keeping the existing `useEffect` as fallback when `initialArticleId` changes or sheet opens on an article) so `setDocked(true)` and `catchUp()` batch in the exact same React render as `setStack`.
- `src/flow/Flow.tsx` (post-`canonical-names`: `src/read/Read.tsx`) — MODIFY — pass `handleStudyDocked(next: boolean)` to `VerseContextSheet`'s `onDocked`: when `next` flips from `false` → `true` (`!verseStudy.docked && !verseStudy.rangePreview && !pickerOpen`), call `verseStudy.setDocked(true)` and `follow.catchUp()` in the same event batch.
- `src/knot/ChapterViewer.tsx` (post-`canonical-names`: `src/library/ChapterViewer.tsx`) — MODIFY — same `handleStudyDocked(next: boolean)` callback as `Read.tsx` (respecting `studyEnabled`, `!verseStudy.docked`, `!verseStudy.rangePreview`, `!pickerOpen`).
- `test/followPause.test.ts` — MODIFY — verify `catchUp(id)` updates verse and drops with 0 ms delay, is a no-op when back on shown verse or `undefined`, clears any pending timer, and leaves normal 180 ms pause intact.
- `test/ui-contracts.test.ts` (post-`canonical-names`: `test/uiContracts.test.ts`) — MODIFY — pin `VerseContextSheet` calling `onDocked?.(true)` on pop to verse and `Read.tsx` / `ChapterViewer.tsx` calling `follow.catchUp()`.

### Tests

- `test/followPause.test.ts` — fake timers verifying 0 ms `catchUp` vs 180 ms normal `lineMoved`/`settle`.
- `test/uiContracts.test.ts` (or `test/ui-contracts.test.ts`) — source pins for synchronous `onDocked?.(true)` and `follow.catchUp()`.

### Stop inspecting when

- All 7 files match the recipe and existing `followPause.test.ts` cases remain green.

### Verify

- `npx vitest run test/followPause.test.ts test/uiContracts.test.ts test/brandVoice.test.ts test/boundaries.test.ts`
- `npm test`, `npm run typecheck`, and `$code-review`.
- Focused emulator check (AVD `edition`, `com.sngugi.thread.dev`, synthetic data only):
  1. `#139`: Library → Reading history → chapter → Edit headnote → type text → Back → `"Discard what you wrote?"` (`Keep editing` keeps text; `Discard` exits).
  2. `#140`: 1 Peter ch 1–2 sealed on earlier days, switch away, resume 1 Peter ch 3 → day counter continues from earlier start, not day 1.
  3. `#156`: Library → Search → type current chapter while soft keyboard is open → tap `"Where you are reading"` → Read opens with soft keyboard dismissed.
  4. `#157`: Reading options at `360×740 dp` (`font_scale 1.0`) → all 4 "On the page" rows fit with gesture-pill clearance; at `font_scale 2.0`, scrolls cleanly with bottom clearance.
  5. `#162`: Read → tap verse → scroll away → open Background/article → Back → docked sheet opens directly on current verse, low, with no ~0.8 s stale raised flash; TalkBack on does not follow.

### Done when

- Gate green, `$code-review` clean, 5/5 emulator checks PASS, `PROGRESS.md` and `plan.html` updated.
- Story #6 satisfied.
- Rollback: revert S04 commit.

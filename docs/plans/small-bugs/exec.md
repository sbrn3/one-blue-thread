# Execute Small bug fixes

Grade: **C3**, because of the slice count. Four independent fixes, about 15 files and 4 slices.
No migration, no new package, and no change to notification scheduling or backup crypto.
Hotspots touched: `src/flow/Flow.tsx` (S03 only).

Approved by the owner 2026-12-28; open decisions: none.

Issues: #126, #123, #128, #121. Scope and the #123 decision (the day starts at 04:00 on the
wall clock) were set by the owner on 2026-12-28. Left out: #125 (notification scheduling, needs
its own C4 plan) and #122 (crash on configuration change, needs investigation first).

## Requirements

1. As a reader in Settings › Backup, I want the "Encrypt backups" row to be one target at least
   `tokens.control.minTarget` tall, so that it's easy to hit (#126).
2. As a TalkBack reader, I want that row read as "Encrypt backups, switch, on/off", so that I
   know what it does (#126).
3. As a reader on a clock-change day, I want the new reading day to start at 04:00 on my clock,
   as on every other day (#123).
4. As a reader, I want everything saved in the hour after a clock change to pass the app's
   own consistency check, so that no false "invariant failed" note is recorded (#123).
5. As a keyboard user with TalkBack off, I want Tab to stay inside an open sheet, so that I can
   reach Skip and the choices (#128).
6. As a keyboard or TalkBack user, I want focus to go back to the control I opened the sheet
   from, or to the one now standing in its place, after Choose, Skip or Remove (#128).
7. As a reader at the largest font scale (2.0), I want tab labels, verse numbers and the journal
   count never to break mid-word (#121).
8. As a reader at the default font scale, I want these screens to look exactly as they do now.

Edge cases: a zone with a 30-minute DST shift (Lord Howe); a zone without DST (Brisbane); a
sheet opened when no keyboard is attached; three-digit verse numbers (Psalm 119:176); a cards-due
badge next to a long tab label at scale 2.0; Backup busy (the row is disabled, not hidden).

**Testing decisions.** `test/time.test.ts` gets fixed clock-change instants and an agreement
property against `logicalDateFromOffset`. `test/prayer.test.ts` flips its DST pins on purpose
(lines ~175–192). The closest reconcile test with `openTestDb` and an injected clock proves that
an event in the drift hour leaves `invariant_failed` unset. UI wiring is covered by source
contracts in `test/ui-contracts.test.ts`, and `test/appearancePalette.test.ts` gets its file
list updated. Only a device shows focus order, TalkBack and the large-font layout (S01, S03, S04
checks). Synthetic data only.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice,
`git status --short`, `git log --oneline -5` and the named files. Append one `PROGRESS.md`
entry of at most 80 tokens, return at most 150 tokens, and stop. At most about 8 files per
slice, at most 3 of them hotspots. TDD per seam. The orchestrator owns diff review, the gate
and commits.

## Standing decisions

- Branch `fix/small-bugs` from then-current `main` in its own worktree, one PR. Standing
  authority (AGENTS.md → Orchestration) covers commit, push, PR, merge and tag.
- `events` stays append-only, nothing gets a migration, and there is no `Math.random()`.
  Stored events are never rewritten.
- These are fix-only, so the tag adds no What's new entry (AGENTS.md → What's new).
- Unverifiable steps are recorded as gaps and never claimed as passes.

## Queue fit

Checked 2026-12-28 against the Build queue (#84). The queue is empty: every row has shipped
through v0.14.16, and no `Handoff:` is waiting. Recommended position: next. No overlap.

## Slices

Run in order: S01 → S02 → S03 → S04. S03 goes before S04 because both touch `ThreadTabs.tsx`
and `DismissalZone.tsx`.

## S01 — The Backup switch is one large, named target (#126)

Depends: none. Worker: slice-builder.

Outcome: Settings › Backup › "Encrypt backups" behaves like the Reminder switches: the whole
row toggles, is at least `minTarget` tall, and TalkBack reads its name and state.
Demo: open Settings › Backup → tap anywhere on the row → the passphrase form opens as before.
Safety/recovery: the toggle handler and backup crypto are unchanged; only the row's control changes.

### Files

- `src/ui/SwitchRow.tsx` — NEW — `SwitchRow` moved from `src/knot/ReminderSection.tsx`
  (memory-reminders D34), with its styles and reader-tone fields. Adds optional `disabled`,
  which sets the Pressable's `disabled` and `accessibilityState.disabled`.
- `src/knot/ReminderSection.tsx` — MODIFY — import `SwitchRow`, delete the local copy. No
  behaviour change.
- `src/knot/BackupSection.tsx` — MODIFY — the `row` View with Text and bare `<Switch>` becomes
  `<SwitchRow label="Encrypt backups" value={encryptionEnabled} onToggle={handleToggleEncryption} disabled={busy} />`.
- `test/ui-contracts.test.ts` — MODIFY — BackupSection has no bare `<Switch`, uses `SwitchRow`.
  The D34 contract now points at `src/ui/SwitchRow.tsx` (role switch, checked state, inner Switch
  hidden and touch-free). Add the new path to the minTarget file list (~line 51–57). The pattern
  at ~2097 still matches.
- `test/appearancePalette.test.ts` — MODIFY — add `src/ui/SwitchRow.tsx` to its file list if
  that list covers reader-tone files.

### Verify

- `npx vitest run test/ui-contracts.test.ts test/appearancePalette.test.ts`, then the gate.
- Checker (emulator, synthetic data): a uiautomator dump of Settings › Backup shows one checkable
  node named "Encrypt backups", ≥ 44 dp tall, with no `NAF` node. TalkBack reads
  "Encrypt backups, switch, off". Toggling opens the passphrase form. The Reminder rows are unchanged.

Done when stories 1–2 pass. Rollback: revert the commit; ReminderSection keeps working from its own copy.

## S02 — The day starts at 04:00 on the wall clock, every day (#123)

Depends: none. Worker: slice-builder-hard.
🟡 high-effort: it changes the date stamped on every new event in the hour after a clock change.

Outcome: on clock-change days the logical day turns at 04:00 local, like every other day, and
the reconcile check (`src/log/reconcile.ts`, check 4, which already re-derives by wall clock
through `logicalDateFromOffset`) agrees with what the writer stamped.
Demo: Europe/London, 2027-03-28 03:30 UTC (04:30 BST) → `logicalDate` returns `2027-03-28`
(today it returns `2027-03-27`). An event logged then leaves `invariant_failed` unset.
Safety/recovery: stored events are untouched. Check 4 reads only the current day's events, so
old rows from a drift hour are never re-flagged. A restored backup behaves the same.

### Files

- `src/log/time.ts` — MODIFY — `logicalDate(ts, timeZone)`: read the local wall date and hour
  of `ts` in `timeZone` (`formatInTimeZone(ts, tz, 'yyyy-MM-dd HH')`). If the hour is below
  `DAY_BOUNDARY_HOUR`, return the previous calendar day (`addDays(date, -1)`), else the date.
  Identical results at every instant that isn't within an hour of a clock change. Update the
  comment, citing #123. `msUntilNextDay` and `logicalDateFromOffset` are unchanged (both
  already wall-clock).
- `test/time.test.ts` — MODIFY — London 2027-03-28 and 2027-10-31, New York 2027-03-14 and
  2027-11-07: 03:59 local is the old day and 04:00 local the new one. Property: every 15 minutes
  through 2027 in Europe/London, America/New_York, Australia/Brisbane and Australia/Lord_Howe,
  `logicalDate(ts, tz) === logicalDateFromOffset(ts, getTimezoneOffset(tz, ts) / 60000)`.
- `test/prayer.test.ts` — MODIFY — the DST pins (~175–192) flip to 04:00 BST and 04:00 GMT;
  rewrite their comment.
- The closest reconcile test (find it with `grep -l checkInvariants test`) — MODIFY — an event
  written at 04:30 BST on 2027-03-28 through the real log writer, then `checkInvariants`, leaves
  `invariant_failed` unset.

### Stop inspecting when

`logicalDate`'s callers are listed (`grep -rn logicalDate src`). If any caller depends on the
elapsed-time result (a test pinning 05:00 or 03:00 beyond prayer.test), list it in PROGRESS.md
and update it to the wall-clock value.

### Verify

`npx vitest run test/time.test.ts test/prayer.test.ts` plus the reconcile test, then the gate.
No device check, because a device can't show this without a clock-change day.

Done when stories 3–4 pass. Rollback: revert the commit; behaviour returns to elapsed time.

## S03 — Tab stays inside an open sheet; focus comes home (#128)

Depends: S01. Worker: slice-builder.

Outcome: while an in-tree sheet is open (today only the verse picker after a seal,
`DismissalZone.tsx` ~1110), keyboard focus can't reach the page behind it, and after Choose,
Skip or Remove focus lands on the opener or its replacement.
Demo: seal with a choice offered → open the picker → Tab cycles header, Skip and the choices
only → Choose → focus on the control in the opener's place.
Safety/recovery: N/A, no data path. With no sheet open, focus behaves exactly as today.

Background: Android has no prop that blocks a subtree from keyboard focus (see
`src/ui/paneFocus.ts`). The app's pattern is the `PaneFocus` context, which Pressables read
through `usePaneFocusable()` for both `focusable` and `accessible`. Inactive tabs are already
`display: 'none'`, and window sheets (RN Modal) already trap focus, so only in-tree sheets need this.

### Files

- `src/ui/Sheet.tsx` — MODIFY — `SheetHost`: `const outer = usePaneFocusable()`. Wrap the
  `{children}` view in `<PaneFocus.Provider value={outer && !covered}>`. The layers keep `outer`.
- `src/flow/Flow.tsx` — MODIFY (hotspot) — the two `PaneFocus.Provider`s (~1356, ~1476) AND
  with the parent: `value={hostFocusable && pageKey === 'passage'}` and the same for
  `'journal'`, where `hostFocusable = usePaneFocusable()`.
- `src/ui/ThreadTabs.tsx` — MODIFY — `Tab`'s Pressable takes `focusable` and `accessible`
  from `usePaneFocusable()`.
- `src/flow/DismissalZone.tsx` — MODIFY — after Choose, Skip or Remove, `pickerOpenerRef` must
  point at the control rendered in the opener's place once the sheet closes (the chosen-detail
  row or the opener again). Focus it after it mounts, using the existing `focusOn` helper in
  Sheet. Keep the change local to the picker.
- Other always-visible Pressables in `EditionShell` (`src/ui/EditionRoot.tsx`) outside the pane
  providers: give them the hook too. If that needs more than 2 more files, stop and report.
- `test/ui-contracts.test.ts` — MODIFY — the Flow provider patterns (~3300–3301) take the new
  values. Add `src/ui/ThreadTabs.tsx` to the Pressable-has-`paneFocusable` count (~3307). Add a
  contract that `SheetHost` wraps children in a `PaneFocus.Provider` that includes `!covered`.

### Verify

- `npx vitest run test/ui-contracts.test.ts`, then the gate.
- Checker (emulator, TalkBack off, keys via `adb shell input keyevent KEYCODE_TAB`): with the
  picker open, 10 presses of Tab never focus the tabs or the journal. Choose, Skip and Remove
  each return focus as stated. With TalkBack on, the sheet still traps focus. With no sheet open,
  Tab reaches the tabs.

Done when stories 5–6 pass. Rollback: revert the commit.

## S04 — No words split at the largest font scale (#121)

Depends: S03. Worker: slice-builder.

Outcome: at font scale 2.0 on a 360×740 screen, ribbon labels, verse numbers and the journal
count stay whole. At 1.0 nothing moves.
Demo: font scale 2.0 → Read shows "Memory" and "Library" on one line each, verse "17" whole,
and "3 of 5 chapters woven" on its own line.
Safety/recovery: N/A, layout only.

### Files

- `src/ui/ThreadTabs.tsx` — MODIFY — the label `Text` gets `numberOfLines={1}`,
  `adjustsFontSizeToFit` and `minimumFontScale={0.5}`. The spoken label is unchanged.
- `src/flow/ScriptureZone.tsx` — MODIFY — the verse-number `Text` (`styles.number`) gets the
  same three props, so a number shrinks rather than splits. The gutter width is unchanged.
- `src/flow/DismissalZone.tsx` — MODIFY — `statusRow` gets `flexWrap: 'wrap'` and a `rowGap`,
  and `statusCount` gets `flexGrow: 1`, so at large text the count takes its own line,
  right-aligned. At 1.0 it stays beside "Reading sealed".
- `test/ui-contracts.test.ts` — MODIFY — contracts for the three changes.

### Verify

- `npx vitest run test/ui-contracts.test.ts`, then the gate.
- Checker (emulator, 360×740, font scale 2.0, largest display size): Read passage, sealed
  journal, Memory, Pray, Library and Settings, with any mid-word break listed. At scale 1.0,
  compare the tabs, verse numbers and journal row with the approved edition plates
  (`docs/plans/interface-audit/edition/mockup.html`) and mark each PASS, FAIL or CANNOT-REPRODUCE.
- Any further break of the same kind: fix it here if the same props fix it in at most 2 more
  files. Otherwise the orchestrator opens an issue and records the gap.

Done when stories 7–8 pass. Rollback: revert the commit.

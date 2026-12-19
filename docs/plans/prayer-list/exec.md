# Execute the Pray tab

Grade: C4. The triggers:
- an additive event-log database migration (V16);
- a change to the backup dump and restore validation (prayer points ride in the backup);
- a change to the destructive reset's table list;
- new cross-layer persistent state;
- a fourth tab in the navigation shell.

That comes to about 30 files in 5 slices.

Approved 2026-12-18 by the owner (sngugi). This plan is approved for the build queue. The orchestrator starts at S01 when it reaches the front of the queue.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice, `git status --short`, `git log --oneline -5`, and the files the slice names. Do not read `plan.html`, other slices, STATUS or JOURNAL, or the full product spec unless the slice names them. Append one bounded `PROGRESS.md` entry, return at most 150 tokens, and stop.

Budgets: shared instructions <=500 estimated tokens. A slice targets <=1,200, with a hard limit of 2,000. A progress entry is <=80 and a worker result <=150. Estimate tokens as UTF-8 bytes divided by four.

Inspect narrowly. List paths first, search for bounded symbols and read line ranges. Check `git diff --stat` before a targeted diff, and keep test output quiet unless a failure needs it. Windows: use `npm.cmd` / `npx.cmd`.

Write the failing behaviour test first, then the smallest change that turns it green, then refactor. Keep `test/ui-contracts.test.ts`, `test/boundaries.test.ts` and `test/brand-voice.test.ts` green. Use `src/log/time.ts` (`addDays`, `logicalDate`, `logicalToday`) for every date. No `Math.random()`. No new dependency. Fixtures use synthetic lines only (for example "A friend's exam", "Sam's family"), never the owner's people. No error, log or diagnostic ever quotes a prayer point's text.

## Standing decisions

- **Branch and worktree.** When this plan reaches the front of the queue, cut a sibling worktree `thread-pray` on `feat/pray-tab` from current `main`. Make one commit per slice in order, then open one PR. Follow the current repository orchestration rules for standing authority to commit, push, open and merge the PR, and tag the release.
- **Owner.** One inline owner. No delegation, because the slices run in sequence on shared files.
- **Owner decisions (2026-12-18):**
  - Q1, yes: a point can be deleted for good, behind a confirm, alongside Move to Past.
  - Q2, no: backups are not force-encrypted. They are encrypted only when the reader has set a passphrase, like headnotes and notes. The crypto is unchanged.
- **No events.** Prayer writes nothing to `events` or any lab table. `src/lab` and `src/partner` never import `src/prayer`.
- **Past is derived, never written at 4 AM.** A point is Past when `stopped_day` is set, or when `end_day < today`.
- **Saving restarts the timing only when the timing changed, or when the point is leaving Past.** Otherwise `start_day` and `end_day` are kept.
- **"A month" ends on the same day of the next month, clamped to that month's last day, minus one day.** So 1 Mar runs to 31 Mar, 18 Dec to 17 Jan, and 31 Jan 2027 to 27 Feb 2027 (28 Feb 2028 in a leap year).
- **Unverifiable steps** are recorded as a gap. Never claim a pass.
- **Cross-slice integration owner:** S05.

## Execution waves

30 distinct paths: 14 source, 8 test, 1 inventory, 7 docs. The work is all serial.

Ownership is **sequential**: a later slice may edit a file an earlier slice owned, but never at the same time.

| Task | Wave | Depends | Mode | Sequential ownership |
|---|---:|---|---|---|
| S01 | 1 | — | inline | `src/log/schema.ts`, `src/prayer/timing.ts`, `src/prayer/store.ts`, `test/prayer.test.ts`, `test/schema.test.ts`, `test/boundaries.test.ts`, `test/brand-voice.test.ts` |
| S02 | 2 | S01 | inline | `src/backup/dump.ts`, `src/reset/index.ts`, `src/knot/BackupSection.tsx`, `src/knot/ResetSection.tsx`, `test/backup.test.ts`, `test/reset.test.ts`, `test/ui-contracts.test.ts` |
| S03 | 3 | S02 | inline | `src/state/navigation.ts`, `src/ui/ThreadTabs.tsx`, `src/ui/EditionRoot.tsx`, `src/prayer/Pray.tsx`, `test/navigation.test.ts`, `test/ui-contracts.test.ts`, `test/brand-voice.test.ts`, `docs/brand-voice-inventory.json` |
| S04 | 4 | S03 | inline | `src/prayer/draft.ts`, `src/prayer/PrayerForm.tsx`, `src/prayer/Pray.tsx`, `src/ui/controls.tsx`, `test/prayer.test.ts`, `test/ui-contracts.test.ts`, `docs/brand-voice-inventory.json` |
| S05 | 5 | S04 | inline | `JOURNAL.md`, `ROADMAP.md`, `STATUS.md`, `docs/CONTEXT.md`, `docs/plans/README.md`, `docs/plans/prayer-list/OUTCOME.md`, `docs/plans/prayer-list/PROGRESS.md` |

## S01 — Storage and timing

Depends: the plan reaches the front of the Build queue (issue #84).
Mode: inline. **high-effort**, because it is an event-log database migration.
Budget: 7 files, 4 suites, <=10 turns. Stories: 1–4, 9–14, 22, 23, 25, 26, 27.

### Files

- `src/log/schema.ts` — MODIFY. Append `V16` after `V15` (~l.394) and add it to `MIGRATIONS` (~l.397). Write one comment block in the V14 style: the reader's own words, mutable, never in `events`, read by nothing in `/src/lab`. V16 is one statement:
  `CREATE TABLE IF NOT EXISTS prayer_points (id INTEGER PRIMARY KEY, text TEXT NOT NULL, timing TEXT NOT NULL CHECK (timing IN ('daily','length','date','monthly')), length TEXT CHECK (length IS NULL OR length IN ('week','fortnight','month')), start_day TEXT NOT NULL, end_day TEXT, event_day TEXT, lead_days INTEGER CHECK (lead_days IS NULL OR lead_days IN (0,3,7,14)), month_day INTEGER CHECK (month_day IS NULL OR month_day BETWEEN 1 AND 31), stopped_day TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`.
  It alters nothing else. Columns can't change after release, so the `length` kind is stored, which lets the form pre-fill it.
- `src/prayer/timing.ts` — NEW. Pure, imports only `../log/time`.
  - Types: `Timing = {kind:'daily'} | {kind:'length'; length:'week'|'fortnight'|'month'} | {kind:'date'; eventDay; lead:0|3|7|14} | {kind:'monthly'; day:1..31}`.
  - `endFor(t, startDay)`:
    - week = start+6;
    - fortnight = start+13;
    - month = the Standing decisions rule;
    - date = `eventDay`;
    - daily and monthly = null.
  - `sameTiming(a, b)`.
  - `dueOn(point, day)`. Never before `start_day`. Never when stopped or after `end_day`.
    - daily: every day;
    - length: through `end_day`;
    - date: from `eventDay − lead` through `eventDay`;
    - monthly: day-of-month == `min(month_day, daysInMonth)`.
  - `isPast(point, day)`.
  - `describe(point, day)`, for example "Every morning", "Until Thu 25 Dec", "Leading up to Mon 15 Mar", "On the 1st of each month", "Ended Thu 25 Dec" or "Stopped Fri 19 Dec". Dates come from UTC fields of the string, never the device clock.
- `src/prayer/store.ts` — NEW. Imports `../log/db` and `./timing` only.
  - `MAX_PRAYER_POINT = 200`.
  - `todayPoints(db, day)`, `currentPoints(db, day)` and `pastPoints(db, day)`. Today and current are in id order. Past is newest-ended first.
  - `getPoint(db, id)`.
  - `savePoint(db, {id?, text, timing}, day, now)`:
    - trims and caps the text;
    - refuses a blank line with `'blank'`;
    - refuses with `'invalid'` a `date` before `day`, or a month day, length or lead outside its set;
    - on a new point, sets `start_day = day` and `end_day = endFor`;
    - on an existing one, restarts (new `start_day`/`end_day`, `stopped_day` cleared) **only if** `!sameTiming` or `isPast`; otherwise it keeps them and updates only the text and `updated_at`.
  - `stopPoint(db, id, day)`.
  - `deletePoint(db, id)`: the owner decided yes (Q1).
  - Errors carry a reason code only, never the text. Nothing logs.
- `test/prayer.test.ts` — NEW. Use `openTestDb` and `migrate`, following `test/editionJourney.test.ts`. Cover:
  - every timing over runs of days;
  - the 4 AM boundary: days from `logicalDate(ts)` at 03:59 and 04:01, so today's list moves on at 4 AM (story 25);
  - a `date` save at 04:01 refusing the previous day's date, which a 03:59 save accepts;
  - 31 → 28/29 Feb and 30 Apr;
  - a run-up crossing a month end;
  - a point added inside its run-up;
  - "a month" from 1 Mar, 18 Dec, 31 Jan 2027 and 31 Jan 2028;
  - stopped vs ended;
  - `describe`;
  - the refusals and the 200-character cap;
  - a text-only edit keeping `start_day`/`end_day`;
  - a timing edit restarting;
  - again-from-Past restarting;
  - no error message containing the point's text.
- `test/schema.test.ts` — MODIFY.
  - The V15 test's `toBe(15)` and `toHaveLength(15)` (~l.165) become `MIGRATIONS.length`.
  - Add a `v16` block: a real v15 db; a failure injected on the CREATE rolls back to 15 with old bytes identical; two retries reach 16; the CHECKs reject a bad timing, length, lead and month day 32.
- `test/boundaries.test.ts` — MODIFY. Mirror the headnote case at ~l.53:
  - `/src/lab` and `/src/partner` never import `/src/prayer`;
  - `/src/prayer` imports no `/lab`, `/notify`, `/log/log`, `expo-notifications` or `fetch`, and has no `.write(` or `INSERT INTO events`.
- `test/brand-voice.test.ts` — MODIFY. The generated-prose scan (~l.48) also reads `src/prayer/*.ts`.

### Stop when

- Any existing migration statement would need editing.
- `src/log/time.ts` lacks a helper and the change would alter its existing behaviour.

### Verify

- `npx.cmd vitest run test/prayer.test.ts test/schema.test.ts test/boundaries.test.ts test/brand-voice.test.ts`
- `npm.cmd test -- --reporter=dot`
- `npm.cmd run typecheck`

### Gaps (unverifiable here)

- The migration on a real device database is not proven.

### Done when

- Tests and types pass inside Owns.
- Rollback: revert. A V16 table already created is an extra table that older code ignores.

## S02 — Backup and the unravel

Depends: S01.
Mode: inline. **high-effort**, because it touches the backup restore and the destructive reset.
Budget: 7 files, 4 suites, <=10 turns. Stories: 15–21, 28.

### Files

- `src/backup/dump.ts` — MODIFY.
  - Add `PRAYER_BACKUP_TABLES = ['prayer_points']`. `BACKUP_TABLES = [...LEGACY, ...REVIEW, ...PRAYER]` (~l.34). Format 2 writes it; format 1 never does.
  - Add `prayer_points` to `READER_OWNED_TABLES` (~l.37).
  - Format-1 refusal (~l.277): a format-1 file carrying `prayer_points` is refused.
  - Format 2 (~l.273): every table is required except `prayer_points`.
    - When the key is present it must be an array. `null` or a non-array is refused, never treated as `[]`.
    - Plan only the tables present.
  - `planTables` stops using `?? []` for optional tables. A missing table is skipped, never planned as empty. `prayer_points` is strict: unknown columns are refused.
  - `cleared` (~l.293) = `BACKUP_TABLES.filter(t => !READER_OWNED_TABLES.has(t) || t in tables)`. A file that can't carry prayer points never erases them.
  - New `checkPrayerPoints(rows)`, run before the transaction:
    - unique positive ids;
    - non-blank text of at most `MAX_PRAYER_POINT`;
    - ISO days.
  - Its per-kind rules:
    - `daily`: no `end_day`, `length`, `event_day`, `lead_days` or `month_day`;
    - `monthly`: `month_day` 1–31, no `end_day`;
    - `length`: `length` in its set, and `end_day >= start_day`;
    - `date`: `event_day` and `lead_days` in its set, and `end_day == event_day`.
  - Messages name the row number, never the text. The crypto is untouched.
- `src/reset/index.ts` — MODIFY. Add `'prayer_points'` to `RESET_TABLES` (~l.27).
- `src/knot/ResetSection.tsx` — MODIFY. The erase copy (~l.172) adds "your prayer points".
- `src/knot/BackupSection.tsx` — MODIFY.
  - `PRE_EDITION_WARNING` (~l.28) ends "Your bookmarks, verse notes and prayer points are kept." Update the comment above it.
  - The restore confirms (~l.131, ~l.159) become: "Restoring replaces your data on this phone with this backup's. A backup made before prayer points leaves yours in place. This cannot be undone." Use "recovery snapshot" in the ~l.159 version.
- `test/ui-contracts.test.ts` — MODIFY. The ~l.1134 assertion becomes `/Your bookmarks, verse notes and prayer points are kept\./`.
- `test/backup.test.ts` — MODIFY. Cover:
  - a format-2 round trip (helper ~l.555);
  - an encrypted export with no plaintext line in the ciphertext, then a restore;
  - a schema-15 format-2 dump keeping the phone's points;
  - format 1 keeping them, and a format-1 file carrying `prayer_points` refused;
  - `prayer_points: []` clearing them;
  - `null` and an object each refused, with nothing changed;
  - each per-kind violation, a blank line, a bad day, a duplicate id and an unknown column refused, with nothing changed and no message containing the text;
  - a v15-only db refusing a schema-16 file;
  - the order assertions (~l.160, ~l.696).
- `test/reset.test.ts` — MODIFY.
  - Seed a point, reset, and the table is empty.
  - Guard: every `sqlite_master` row with `type='table'` and a name not starting `sqlite_` is in `RESET_TABLES`.

### Stop when

- `crypto.ts`, `io.ts` or the snapshot rotation would need to change.
- An existing format-1 or format-2 test needs its expectation weakened, rather than extended.

### Verify

- `npx.cmd vitest run test/backup.test.ts test/reset.test.ts test/ui-contracts.test.ts test/brand-voice.test.ts`
- The full suite and typecheck.

### Gaps

- The on-device export, file restore and snapshot restore are not proven (S05 checklist).

### Done when

- Tests pass.
- Rollback: revert. On a device that already ran V16, the reverted build accepts schema-16 files, ignores `prayer_points` in them and keeps the phone's own points. Nothing is lost.

## S03 — The fourth tab and the Pray page

Depends: S02.
Mode: inline.
Budget: 8 files, 4 suites, <=10 turns. Stories: 5–8, 24, 25, 29–33, 36, 38.

### Files

- `src/state/navigation.ts` — MODIFY.
  - `Tab` gets `'pray'` (~l.11). `RouteKey` gets `'prayers'` (id `'all'|'past'`) and `'prayer'` (id `'new'` or a point id).
  - `initialNav` stacks and callers gain `pray`.
  - `'discard'` (~l.193): a non-overlay draft with `held` pops the draft's page first, then takes the held tab.
- `src/ui/ThreadTabs.tsx` — MODIFY. `ThreadTab` and `TABS` read Read · Memory · Pray · Library. The badge stays Memory-only. Update the comment. Leave the type sizes alone.
- `src/ui/EditionRoot.tsx` — MODIFY.
  - `seen` gains `pray: false`.
  - A `pray` pane sits between Memory and Library (`pane('library')` stays last), in `ErrorBoundary`, rendering `<Pray db={services.db} day={day} stack={nav.stacks.pray} active=… focus={nav.focus} onPush onReplace onBack onAnchor setDirty confirming stay discard titleRef={prayTitle} />`.
  - Rename the Library push, replace and anchor callbacks `routePush`, `routeReplace` and `routeAnchor`, and share them.
  - Pray's focus effect runs **only when `nav.focus === 'heading'` and `nav.tab === 'pray'`**, so it never overrides a row focus. Leave the Library effect (~l.175) as it is.
  - `setDirty` dispatches `{type:'dirty', dirty}`, non-overlay.
- `src/prayer/Pray.tsx` — NEW. It stacks frames like `Library` (~l.77–118), and only the top frame is accessible.
  - **Root:**
    - a `Page` on paper;
    - "Pray" in the Library `pageTitle` style (display 30/700), with `titleRef`;
    - an `Ornament kind="head"`;
    - the day in mono section caps;
    - today's points as plain `Text` (Newsreader 21/30, ink) on `ink15` hairlines, read-only;
    - then `RuledRow` "All prayer points" ("N current"), `RuledRow` "Past" ("N kept"), and `ActionButton variant="secondary"` "Add a prayer point".
  - **States:**
    - no points: `FeedbackState kind="empty"`, "No prayer points yet", "Write who or what you're praying for, and when.", with the action "Add a prayer point";
    - none today: "Nothing on the list today." with the rows still shown;
    - a throw: `FeedbackState kind="error"` with Retry.
  - **`prayers` page:** `PageHeader` with Back, and a `RuledRow` per point (the line, then `describe`) that pushes `prayer`. Empty: "Nothing here yet."
  - Re-read on `day`, stack depth, and a `version` bump after save.
  - Until S04, the `prayer` frame renders a `FeedbackState`. It never merges alone.
  - **Focus**, which Pray owns for every key except `'heading'`:
    - `prayer:<id>`: that row;
    - `prayer:new`: the Add button;
    - `prayers:all` / `prayers:past`: those rows;
    - an id that no longer exists (deleted): the page title.
- `test/navigation.test.ts` — MODIFY. The initial stacks and callers (~l.71, ~l.303) include `pray`. Cover:
  - Pray keeps its own stack;
  - re-select returns to root;
  - Back at root goes to the caller;
  - a dirty `prayer` page holds Back and tabs;
  - Discard on a held tab pops the form, then switches;
  - popping `prayer:new` yields focus `prayer:new`;
  - a `day` action keeps the Pray stack and bumps the generation (story 25).
- `test/ui-contracts.test.ts` — MODIFY.
  - Ribbon labels in order, including `'Pray'`.
  - `visited.pray &&`, with the pray pane before `pane('library')`.
  - Pray's focus effect is guarded by `nav.focus === 'heading'`.
  - `Pray.tsx` has no `<Modal|Sheet>`, raw `Pressable` or `TextInput`.
  - No badge for Pray.
- `test/brand-voice.test.ts` — MODIFY. Add `'src/prayer'` to `COPY_ROOTS`.
- `docs/brand-voice-inventory.json` — MODIFY. Add `"src/prayer/Pray.tsx": ["reader-owned", "operation-consent-error"]`.

### Stop when

- An existing EditionRoot or ThreadTabs contract would need deleting, rather than extending.
- The Library or Memory Back or focus behaviour would change.
- Pray needs a Modal or Sheet.

### Verify

- `npx.cmd vitest run test/navigation.test.ts test/ui-contracts.test.ts test/brand-voice.test.ts`
- The full suite and typecheck.

### Gaps

- Rendering, the ribbon width, TalkBack focus and 200% text are unproven without a renderer (S05 visual checks).

### Done when

- Tests pass.
- Rollback: revert. No data changes in this slice.

## S04 — Add, edit and keep a prayer point

Depends: S03.
Mode: inline.
Budget: 7 files, 3 suites, <=10 turns. Stories: 1–4, 9–14, 26, 27, 34, 35, 37, 39.

### Files

- `src/prayer/draft.ts` — NEW, and pure.
  - `Draft = {text; kind|null; length|null; month|null (YYYY-MM); day|null; lead|null; monthDay|null}`.
  - `draftFrom(point|null)`. It pre-fills every kind, including `length`. For a Past point the timing is empty.
  - `toTiming(draft, today)` returns a `Timing` or `{error}`.
  - `monthsFrom(today, 13)`, `daysIn(month)` and `dayDisabled(month, d, today)`.
  - `monthLabel(month)` gives the spoken month and year, for example "March 2027".
  - `previewLine(draft, today)`.
- `src/ui/controls.tsx` — MODIFY. `ChoiceChip` (~l.149) gains an optional `accessibilityLabel`, defaulting to `label`. That is the only change.
- `src/prayer/PrayerForm.tsx` — NEW. A `Page` with `PageHeader` ("New prayer point", or "Prayer point") and Back.
  - `LabelledField` "Prayer point", hint "One line, in your own words", `maxLength={MAX_PRAYER_POINT}`. Newlines are stripped.
  - Section "When" with four chips: Every morning · For a while · Leading up to a date · Monthly.
  - What each chip reveals:
    - For a while: 1 week / 2 weeks / A month;
    - Leading up to a date: month chips, a day grid (44 pt chips, past days disabled, each with `accessibilityLabel` "15 March 2027"), and run-up chips: The day only / 3 days before / A week before / 2 weeks before;
    - Monthly: a 1–31 grid, with "In shorter months, on the last day.";
    - Every morning: "Until you move it to Past."
  - `previewLine` sits under the choices.
  - The footer `ActionBar` holds Save, disabled until the draft is complete. Save calls `savePoint(..., logicalToday())` at press time. On success it calls `setDirty(false)`, then `onBack()`, and announces "Saved". A refusal writes the error under the field and keeps the draft.
  - A current point ends with `RuledRow` "Move to Past". A Past point's Save reads "Pray for this again".
  - Both carry `RuledRow tone="danger"` "Delete this prayer point". It confirms in the footer: "Delete this prayer point? It can't be undone. Copies stay in your recovery snapshots and any backups you exported, until those are replaced or deleted." Delete · Keep.
  - Dirty means a change from `draftFrom(point)`, and it calls `setDirty`. While `confirming`, the footer becomes "Discard your changes?" Keep editing · Discard (`Knot.tsx` ~l.302).
- `src/prayer/Pray.tsx` — MODIFY. The `prayer` frame renders `PrayerForm`. Add pushes `{key:'prayer', id:'new'}`. A delete pops to the list, where focus falls to the title.
- `test/prayer.test.ts` — MODIFY. Cover the `draft.ts` cases:
  - incomplete drafts refused;
  - months and days respect today, and February in a leap year;
  - previews;
  - `draftFrom` pre-filling each kind, `length` included, and clearing a Past point's timing;
  - `monthLabel`.
- `test/ui-contracts.test.ts` — MODIFY.
  - PrayerForm uses `LabelledField`, `ChoiceChip` and `ActionBar` only, with no raw inputs or Modal.
  - Delete and Discard each confirm.
  - The delete copy mentions recovery snapshots.
  - Day chips pass `accessibilityLabel`.
- `docs/brand-voice-inventory.json` — MODIFY. Add the PrayerForm entry.

### Stop when

- A date picker or any new dependency seems necessary.
- The `ChoiceChip` change would alter an existing caller's label or behaviour.
- The form needs a Modal.

### Verify

- `npx.cmd vitest run test/prayer.test.ts test/ui-contracts.test.ts test/brand-voice.test.ts`
- The full suite and typecheck.

### Gaps

- Chip wrapping at 200%, keyboard behaviour over the footer, and TalkBack labels are not proven (S05).

### Done when

- Tests pass, with `package.json` unchanged.
- Rollback: revert S04. S03's placeholder never merges alone.

## S05 — Integration, documents and outcome

Depends: S04.
Mode: inline.
Budget: 7 docs, the full gates, <=10 turns. Stories: all.

### Steps

1. `npm.cmd test`, then `npm.cmd run typecheck`.
2. `npx.cmd expo export --platform android --output-dir .device/pray-export`, then compile it with the repo's `hermesc`, as the edition did.
3. Run the independent final audit of the branch diff against `plan.html` and `exec.md` (standing authority covers it, `AGENTS.md` → Orchestration). Fix every HIGH and MEDIUM finding.
4. Run the device checklist below on the dev app restored from a **synthetic** backup. If the owner drops device checks, record each item as a gap.
5. Update the documents:
   - **JOURNAL.md:** in the 2026-12-17 decision, "they ride in the encrypted backup" becomes "they ride in the backup, encrypted when the reader has set a passphrase (owner, 2026-12-18)". Add the session entry.
   - **docs/CONTEXT.md:** check the Prayer section. It has no "encrypted backup" wording at planning time; change it only if a term changed.
   - **ROADMAP.md:** Shipped.
   - **STATUS.md** and **docs/plans/README.md:** keep them in sync.
   - **OUTCOME.md:** commits, verification, gaps (including the 200% ribbon wrap) and disposition.
6. The What's new lines go in the release PR. The orchestrator merges and tags under standing authority (`AGENTS.md` → Orchestration).

### Device checklist (mandatory: migration and backup)

- [ ] Open the dev app over a v0.13.0 (schema 15) database → it launches. Pray shows "No prayer points yet". Read, Memory and Library are unchanged.
- [ ] Add one synthetic point of each timing → today's list shows the ones due today, and All shows all four.
- [ ] Leave the form with unsaved text, by Back and then by a tab → "Discard your changes?" both times. Keep editing keeps the text.
- [ ] Edit only a point's text → its timing detail is unchanged. Change its timing → the detail restarts from today.
- [ ] Move a point to Past, then "Pray for this again" → it returns with the text kept.
- [ ] Delete a point → the confirm mentions snapshots and exports. The point is gone, and focus lands on the title.
- [ ] With a passphrase set, Export now → the synthetic line is not readable in the file. Restore it → the points come back.
- [ ] Restore a v0.13.0 backup file → it succeeds, and the existing prayer points are still there.
- [ ] Restore a file with a malformed `prayer_points` row (edited, unencrypted) → refused, and nothing changed.
- [ ] Retry the recovery snapshot, then restore it → the prayer points come back.
- [ ] Restore "Before the illustrated edition" (if present) → the warning names prayer points as kept, and they are.
- [ ] Leave Pray open across 4 AM (or change the clock) → today's list moves to the new day.
- [ ] Unravel → after the restart, Pray is empty.

### Visual checks

- [ ] Narrow phone and tablet, with the Memory badge showing (for example "Memory 12") → four labels unclipped at 1×, and the ribbon under Pray.
- [ ] Root, All, Past and the form at 200% with TalkBack → content wraps, focus moves to titles and returns to rows, the day chips read the full date, and no Pray badge is announced.
- [ ] Reduce motion on → nothing in Pray moves.

### Stop when

- A gate is red and the fix would cross into a protected mechanism the slices didn't plan.
- The audit raises a HIGH finding that needs a product decision. Ask the owner.

### Gaps

- Any device or visual item the owner drops.

### Done when

- The gates are green, the audit has no open HIGH or MEDIUM, and OUTCOME.md exists.
- Rollback: revert the merge on `main`. An existing V16 table is ignored by older code, and the reverted build keeps the phone's points through restores. Fix forward with a patch release.

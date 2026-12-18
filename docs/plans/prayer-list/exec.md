# Execute the Pray tab

Grade: C4. The triggers:
- an additive event-log database migration (V16);
- a change to the backup dump and restore validation (prayer points ride in the encrypted backup);
- a change to the destructive reset's table list;
- new cross-layer persistent state;
- a fourth tab in the navigation shell.

That comes to about 29 files in 5 slices.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice, `git status --short`, `git log --oneline -5`, and the files the slice names. Do not read `plan.html`, other slices, STATUS or JOURNAL, or the full product spec unless the slice names them. Append one bounded `PROGRESS.md` entry, return at most 150 tokens, and stop.

Budgets: shared instructions <=500 estimated tokens. A slice targets <=1,200, with a hard limit of 2,000. A progress entry is <=80 and a worker result <=150. Estimate tokens as UTF-8 bytes divided by four.

Inspect narrowly. List paths first, search for bounded symbols and read line ranges. Check `git diff --stat` before a targeted diff, and keep test output quiet unless a failure needs it. Windows: use `npm.cmd` / `npx.cmd`.

Write the failing behaviour test first, then the smallest change that turns it green, then refactor. Keep `test/ui-contracts.test.ts` and `test/boundaries.test.ts` green. Use `src/log/time.ts` (`addDays`, `logicalDate`) for every date. No `Math.random()`. No new dependency: the date chooser is built from `ChoiceChip`. Fixtures use synthetic lines only (for example "A friend's exam", "Sam's family"), never the owner's people.

## Standing decisions

- **Branch and worktree.** Work in a sibling worktree `thread-pray` on `feat/pray-tab`, cut from `main` once this plan is approved. One commit per slice, in order, then one PR to `main`. Plan approval does not authorise commit, push, PR, merge or tag. Those need the owner's yes, which can be given once, up front.
- **Owner.** One inline owner. No delegation, because the slices share `src/prayer/` and run in sequence.
- **No events.** Prayer writes nothing to `events` or any lab table. `src/lab` and `src/partner` never import `src/prayer`.
- **Past is derived, never written at 4 AM.** A point is Past when `stopped_day` is set, or when `end_day < today`. No background job, timer or notification.
- **Unverifiable steps** are recorded as a gap. Never claim a pass.
- **Cross-slice integration owner:** S05.

## Execution waves

29 distinct paths: 13 source, 8 test, 1 inventory, 7 docs. The work is all serial: every slice depends on the one before.

| Task | Wave | Depends | Mode | Exclusive ownership |
|---|---:|---|---|---|
| S01 | 1 | — | inline | `src/log/schema.ts`, `src/prayer/timing.ts`, `src/prayer/store.ts`, `test/prayer.test.ts`, `test/schema.test.ts`, `test/boundaries.test.ts` |
| S02 | 2 | S01 | inline | `src/backup/dump.ts`, `src/reset/index.ts`, `src/knot/BackupSection.tsx`, `src/knot/ResetSection.tsx`, `test/backup.test.ts`, `test/reset.test.ts` |
| S03 | 3 | S02 | inline | `src/state/navigation.ts`, `src/ui/ThreadTabs.tsx`, `src/ui/EditionRoot.tsx`, `src/prayer/Pray.tsx`, `test/navigation.test.ts`, `test/ui-contracts.test.ts`, `test/brand-voice.test.ts`, `docs/brand-voice-inventory.json` |
| S04 | 4 | S03 | inline | `src/prayer/draft.ts`, `src/prayer/PrayerForm.tsx`, `src/prayer/Pray.tsx`, `test/prayer.test.ts`, `test/ui-contracts.test.ts`, `docs/brand-voice-inventory.json` |
| S05 | 5 | S04 | inline | `docs/CONTEXT.md`, `ROADMAP.md`, `STATUS.md`, `JOURNAL.md`, `docs/plans/README.md`, `docs/plans/prayer-list/OUTCOME.md`, `docs/plans/prayer-list/PROGRESS.md` |

## S01 — Storage and timing

Depends: approval.
Mode: inline. **high-effort**, because it is an event-log database migration.
Budget: 6 files, 3 suites, <=10 turns. Stories: 1–4, 9–14, 22, 23, 26, 27.
Owns: see the table.

### Files

- `src/log/schema.ts` — MODIFY. Append `V16` after `V15` (~l.394) and add it to `MIGRATIONS` (~l.397). Write one comment block in the V14 style: the reader's own words, mutable, never in `events`, read by nothing in `/src/lab`. V16 is one statement:
  `CREATE TABLE IF NOT EXISTS prayer_points (id INTEGER PRIMARY KEY, text TEXT NOT NULL, timing TEXT NOT NULL CHECK (timing IN ('daily','length','date','monthly')), start_day TEXT NOT NULL, end_day TEXT, event_day TEXT, lead_days INTEGER, month_day INTEGER CHECK (month_day IS NULL OR month_day BETWEEN 1 AND 31), stopped_day TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`.
  It alters nothing else.
- `src/prayer/timing.ts` — NEW. Pure, imports only `../log/time`.
  - Types: `Timing = {kind:'daily'} | {kind:'length'; length:'week'|'fortnight'|'month'} | {kind:'date'; eventDay:string; lead:0|3|7|14} | {kind:'monthly'; day:number}`.
  - `endFor(t, startDay): string|null`:
    - week = start+6;
    - fortnight = start+13;
    - month = the same date next month −1 day, clamped to month end;
    - date = `eventDay`;
    - daily and monthly = null.
  - `dueOn(point, day): boolean`. Never before `start_day`. Never when stopped or after `end_day`.
    - daily: every day;
    - length: through `end_day`;
    - date: from `eventDay − lead` through `eventDay`;
    - monthly: day-of-month == `min(month_day, daysInMonth)`.
  - `isPast(point, day)`.
  - `describe(point, day): string` gives the quiet detail line, for example "Every morning", "Until Thu 25 Dec", "Leading up to Mon 15 Mar", "On the 1st of each month", "Ended Thu 25 Dec" or "Stopped Fri 19 Dec". Format dates from the string by UTC fields, never the device clock.
- `src/prayer/store.ts` — NEW. Imports `../log/db` and `./timing` only.
  - `MAX_PRAYER_POINT = 200`.
  - `PrayerPoint` row mapper.
  - `listPoints(db)` returns every row in `id` order.
  - `todayPoints(db, day)`, `currentPoints(db, day)` and `pastPoints(db, day)`. Past is sorted by the day it ended, newest first.
  - `savePoint(db, {id?, text, timing}, day, now)`. It trims and caps the text and refuses a blank line (`{ok:false, reason:'blank'}`). It refuses a `date` timing before `day`, a month day outside 1–31, or a length or lead outside its set (`'invalid'`). Saving sets `start_day = day` and `end_day = endFor(...)`, clears `stopped_day` and stamps `updated_at`. This means "pray for this again" and a timing edit both restart from today.
  - `stopPoint(db, id, day)` sets `stopped_day`.
  - `deletePoint(db, id)` removes the row (open question Q1: drop it if the owner says no).
  - Nothing logs.
- `test/prayer.test.ts` — NEW. Follow the headnote and entries style in `test/editionJourney.test.ts`, with `openTestDb` and `migrate`. Cover:
  - every timing shape over a run of days;
  - the 4 AM boundary, by computing the day with `logicalDate(ts)`;
  - 31 → Feb 28/29 and Apr 30;
  - a run-up that crosses a month end;
  - a point added inside its run-up;
  - a length starting on 31 Jan;
  - stopped vs ended;
  - `describe` strings;
  - blank and invalid refusals;
  - the 200-character cap;
  - again-after-Past restarting from today.
- `test/schema.test.ts` — MODIFY.
  - The V15 test's `toBe(15)` and `toHaveLength(15)` (~l.165) become `MIGRATIONS.length`.
  - Add a `v16` block: a real v15 db with seeded rows; a failure injected on the `prayer_points` CREATE rolls back to 15 with old bytes identical; two retries reach 16; the CHECK rejects a bad timing and month day 32.
- `test/boundaries.test.ts` — MODIFY. Add three cases:
  - `/src/lab` never imports `/src/prayer`;
  - `/src/partner` never imports `/src/prayer`;
  - `/src/prayer` imports no `/lab`, `/notify`, `/log/log`, `expo-notifications` or `fetch`, and contains no `.write(` or `INSERT INTO events`. This mirrors the headnote case at ~l.53.

### Stop inspecting when

- `MIGRATIONS`, `migrate`, `addDays` and the headnote boundary case are found.

### Verify

- `npx.cmd vitest run test/prayer.test.ts test/schema.test.ts test/boundaries.test.ts`
- `npm.cmd test -- --reporter=dot`
- `npm.cmd run typecheck`

### Done when

- The tests and types pass, and changes stay inside Owns.
- **Stop** if any existing migration statement would need editing.
- Rollback: revert the commit. An installed V16 table is an empty, unread extra table that older code ignores, because `migrate()` loops to `MIGRATIONS.length` only.

## S02 — Backup and the unravel

Depends: S01.
Mode: inline. **high-effort**, because it touches the backup restore and the destructive reset.
Budget: 6 files, 3 suites, <=10 turns. Stories: 15–21, 28.
Owns: see the table.

### Files

- `src/backup/dump.ts` — MODIFY.
  - Add `PRAYER_BACKUP_TABLES = ['prayer_points']`. `BACKUP_TABLES = [...LEGACY, ...REVIEW, ...PRAYER]` (~l.34). Format 2 writes it; format 1 (the pre-edition shape) never does.
  - Add `prayer_points` to `READER_OWNED_TABLES` (~l.37).
  - In `restoreDump` format 2 (~l.273), require every table except `prayer_points`, which is optional. Plan only the present tables.
  - `cleared` (~l.293) becomes `BACKUP_TABLES.filter(t => !READER_OWNED_TABLES.has(t) || t in tables)`. A file that cannot carry prayer points never erases them. That covers format 1, a v0.13.0 file, and a file written by a rolled-back build.
  - `prayer_points` is strict in `planTables`: unknown columns are rejected, as for the review tables.
  - New `checkPrayerPoints(rows)`, called before the transaction:
    - unique positive ids;
    - non-blank text of at most `MAX_PRAYER_POINT`;
    - a timing in the enum;
    - ISO `YYYY-MM-DD` days;
    - per-kind fields: `date` has `event_day` and `lead_days` ∈ {0,3,7,14}; `monthly` has `month_day` 1–31.
    Any failure rejects the whole restore before any write.
  - The crypto is untouched.
- `src/reset/index.ts` — MODIFY. Add `'prayer_points'` to `RESET_TABLES` (~l.27), before the caches.
- `src/knot/ResetSection.tsx` — MODIFY. The erase copy (~l.172) adds "your prayer points".
- `src/knot/BackupSection.tsx` — MODIFY. `PRE_EDITION_WARNING` (~l.28) ends "Your bookmarks, verse notes and prayer points are kept." Update the comment above it.
- `test/backup.test.ts` — MODIFY. Cover:
  - a format-2 round trip carries prayer points byte for byte (the existing helper at ~l.555 now includes the table);
  - an encrypted export's ciphertext does not contain the synthetic line, and decrypting restores it;
  - a schema-15 format-2 dump without `prayer_points` restores and keeps the current points;
  - a format-1 restore keeps them;
  - a file with an empty `prayer_points` clears them;
  - each malformed row (blank text, bad timing, bad day, month 32, duplicate id, unknown column) is refused with nothing changed;
  - a db migrated only to 15 refuses a schema-16 file ("newer version");
  - the table-order assertions at ~l.696 and ~l.160 include `PRAYER_BACKUP_TABLES`.
- `test/reset.test.ts` — MODIFY. Seed a prayer point, then reset, and the table is empty. Add a guard: every table in `sqlite_master` after `migrate()` is in `RESET_TABLES`, so a future table can't escape the unravel.

### Verify

- `npx.cmd vitest run test/backup.test.ts test/reset.test.ts test/brand-voice.test.ts`
- Run the full suite and typecheck.

### Done when

- The tests pass. **Stop** if `crypto.ts`, `io.ts` or the snapshot rotation would need to change.
- Rollback: revert. Files written by this build still restore in the reverted build. Their newer `schemaVersion` is refused cleanly, and nothing is half-applied.

## S03 — The fourth tab and the Pray page

Depends: S02.
Mode: inline.
Budget: 8 files, 4 suites, <=10 turns. Stories: 5–8, 24, 25, 29–33, 36, 38.
Owns: see the table.

### Files

- `src/state/navigation.ts` — MODIFY.
  - `Tab` gets `'pray'` (~l.11). `RouteKey` gets `'prayers'` (id `'all'|'past'`) and `'prayer'` (id `'new'` or a point id).
  - `initialNav` stacks and callers gain `pray`.
  - `'discard'` (~l.193): for a non-overlay draft with `held`, pop the draft's page first, then take the held tab. A discarded form must not wait under the Pray tab.
- `src/ui/ThreadTabs.tsx` — MODIFY.
  - `ThreadTab` and `TABS` (~l.12–18) read Read · Memory · Pray · Library.
  - Pray has no badge, so the badge stays Memory-only.
  - Update the header comment.
  - Leave the type sizes alone. At 1× a 74 pt tab (320 pt screen) fits each label. The 200% wrapping is the existing gap, recorded in S05.
- `src/ui/EditionRoot.tsx` — MODIFY.
  - `seen` gains `pray: false` (~l.61).
  - A `pray` pane sits between Memory and Library, so `{...pane('library')}` stays the last pane. It is wrapped in `ErrorBoundary`, with `<Pray db={services.db} day={day} stack={nav.stacks.pray} active=… onPush onReplace onBack onAnchor focus={nav.focus} titleRef={prayTitle} setDirty confirming stay discard />`.
  - Reuse the `libraryPush`, `libraryReplace` and `libraryAnchor` callbacks, renamed `routePush`, `routeReplace` and `routeAnchor`.
  - Add a focus effect for `pray` that mirrors the Library one (~l.175).
  - `setDirty` dispatches `{type:'dirty', dirty}`, non-overlay.
- `src/prayer/Pray.tsx` — NEW. It stacks frames like `Library` (~l.77–118): an absolute layer per frame, and only the top one is accessible.
  - **Root:**
    - a `Page` (tone paper);
    - a head row with the title "Pray" in the Library `pageTitle` style (display 30/700, ink), holding `titleRef`;
    - an `Ornament kind="head"`;
    - the day in the mono section style ("THURSDAY 18 DECEMBER", read from `day`);
    - today's points as plain `Text` lines in Newsreader 21/30 ink, each on an `ink15` hairline. They are read-only: no tap, no tick, no count.
  - Under the lines:
    - `RuledRow` "All prayer points" (detail "N current");
    - `RuledRow` "Past" (detail "N kept");
    - `ActionButton variant="secondary"` "Add a prayer point".
  - **States:**
    - no points at all: `FeedbackState kind="empty"`, "No prayer points yet", "Write who or what you're praying for, and when.", with the action "Add a prayer point";
    - none today: the line "Nothing on the list today." with the rows still shown;
    - a read that throws: `FeedbackState kind="error"` with Retry.
  - **`prayers` page:** a `PageHeader` with Back, then `RuledRow` per point (title = the line, detail = `describe`), which pushes `prayer`. Empty copy: "Nothing here yet."
  - The day re-reads on the `day` prop, the stack depth and a local `version` bump after a save.
  - S04 fills the `prayer` frame. Until then it renders a `FeedbackState`, and the form ships in the same PR.
  - Focus: when `focus` matches `prayer:<id>` or `prayers:<id>`, it focuses that row's ref.
- `test/navigation.test.ts` — MODIFY. The initial stacks and callers (~l.71, ~l.303) include `pray`. Cover:
  - Pray keeps its own stack across tab switches;
  - the selected Pray tab pressed again returns to its root;
  - Back at the Pray root returns to its caller;
  - a dirty `prayer` page holds Back and tab presses;
  - Discard on a held tab pops the form, then switches.
- `test/ui-contracts.test.ts` — MODIFY.
  - ThreadTabs labels include `'Pray'`, in this order.
  - EditionRoot has `visited.pray &&`, and the pray pane comes before `pane('library')`.
  - `src/prayer/Pray.tsx` opens no `<Modal|Sheet>` and uses no raw `Pressable` or `TextInput`.
  - Pray has no badge prop.
- `test/brand-voice.test.ts` — MODIFY. Add `'src/prayer'` to `COPY_ROOTS`.
- `docs/brand-voice-inventory.json` — MODIFY. Add `"src/prayer/Pray.tsx": ["reader-owned", "operation-consent-error"]`.

### Verify

- `npx.cmd vitest run test/navigation.test.ts test/ui-contracts.test.ts test/brand-voice.test.ts`
- Run the full suite and typecheck.

### Done when

- The tests pass, and EditionRoot's existing contracts hold unedited, except the additions.
- Rollback: revert. No data changes in this slice.

## S04 — Add, edit and keep a prayer point

Depends: S03.
Mode: inline.
Budget: 6 files, 3 suites, <=10 turns. Stories: 1–4, 9–14, 34, 35, 37, 39.
Owns: see the table.

### Files

- `src/prayer/draft.ts` — NEW, and pure.
  - `Draft = {text; kind|null; length|null; month|null (YYYY-MM); day|null; lead|null; monthDay|null}`.
  - `draftFrom(point|null)`.
  - `toTiming(draft, today): Timing | {error}`.
  - `monthsFrom(today, 13)` returns this month plus the next 12.
  - `daysIn(month)`, and `dayDisabled(month, d, today)` for days before today.
  - `previewLine(draft, today)`, for example "Shows from Sun 1 Mar through Mon 15 Mar" or "Until Thu 25 Dec".
- `src/prayer/PrayerForm.tsx` — NEW. A `Page` with `PageHeader` ("New prayer point", or "Prayer point" for an existing one) and Back.
  - `LabelledField` "Prayer point", hint "One line, in your own words", `maxLength={MAX_PRAYER_POINT}`. Newlines are stripped on change.
  - Section "When" with four `ChoiceChip`s: Every morning · For a while · Leading up to a date · Monthly.
  - What each chip reveals:
    - For a while: 1 week / 2 weeks / A month;
    - Leading up to a date: month chips, a day grid (wrapped 44 pt chips, past days disabled), and run-up chips: The day only / 3 days before / A week before / 2 weeks before;
    - Monthly: a 1–31 grid, with the note "In shorter months, on the last day.";
    - Every morning: "Until you move it to Past."
  - `previewLine` sits under the choices.
  - The footer `ActionBar` holds Save, disabled until the line is non-blank and the timing is complete.
  - For a current point, the body ends with `RuledRow` "Move to Past". For a Past point, Save reads "Pray for this again" and the timing starts empty.
  - Both carry `RuledRow tone="danger"` "Delete this prayer point". It confirms in the footer: "Delete it for good? This can't be undone." Delete · Keep.
  - Dirty is any change from `draftFrom(point)`, and it calls `setDirty`. While `confirming`, the footer becomes "Discard your changes?" Keep editing · Discard (the `Knot.tsx` ~l.302 pattern).
  - Save calls `savePoint`. On success it calls `setDirty(false)`, then `onBack()`, and announces "Saved". A refusal shows the error under the field, and the draft is kept.
- `src/prayer/Pray.tsx` — MODIFY. The `prayer` frame renders `PrayerForm`. "Add" pushes `{key:'prayer', id:'new'}`.
- `test/prayer.test.ts` — MODIFY. Cover the `draft.ts` cases: every incomplete draft is refused; month and day choices respect today; Feb in a leap year; the preview strings; `draftFrom` of a Past point clears the timing.
- `test/ui-contracts.test.ts` — MODIFY. PrayerForm uses `LabelledField`, `ChoiceChip` and `ActionBar` only, with no raw inputs or Modal. Delete and Discard both pass through a confirm.
- `docs/brand-voice-inventory.json` — MODIFY. Add the PrayerForm entry.

### Verify

- `npx.cmd vitest run test/prayer.test.ts test/ui-contracts.test.ts test/brand-voice.test.ts`
- Run the full suite and typecheck.

### Done when

- The tests pass, with no new dependency in `package.json`.
- Rollback: revert S04. S03's placeholder frame remains, but it never merges alone.

## S05 — Integration, documents and outcome

Depends: S04.
Mode: inline.
Budget: 7 docs, the full gates, <=10 turns. Stories: all (integration).

### Steps

- Run `npm.cmd test` and `npm.cmd run typecheck`.
- Run the Android export smoke: `npx.cmd expo export --platform android --output-dir .device/pray-export`, then compile it with the repo's `hermesc` as the edition did.
- The independent final audit of the branch diff against `plan.html` and `exec.md` needs the owner's authority. Fix every HIGH and MEDIUM finding.
- Run plan.html#verify's mandatory device checklist on a dev build restored from a synthetic backup. Or, if the owner again drops device checks, record each unrun item as a gap in OUTCOME.md.
- Update the documents:
  - `docs/CONTEXT.md`: only if a term changed;
  - `ROADMAP.md`: Shipped;
  - `STATUS.md`;
  - `JOURNAL.md`;
  - `docs/plans/README.md`;
  - `OUTCOME.md`: commits, verification, gaps (200% ribbon labels, device checks) and disposition.
- Draft the What's new lines in the release PR, not here. The tag is the owner's call.

### Done when

- The gates are green, the audit has no open HIGH or MEDIUM finding, and OUTCOME.md exists.
- Rollback: revert the merge commit on `main`. A V16 table already created stays, empty or filled, and older code ignores it. Fix forward with a patch release.

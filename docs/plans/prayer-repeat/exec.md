# Execute Repeat on chosen days

Grade: **C4** — protected mechanism: a schema migration (V17 adds one column to
`prayer_points`). Otherwise small: about 10 files, 2 layers (Pray UI, prayer store and
backup), 3 slices. `events` is untouched; the migration is a single additive
`ALTER TABLE … ADD COLUMN`.

Issue: #110. Approved by the owner 2026-12-23; open decisions: none. Grill: owner, 2026-12-23. Design delegated to the planner by the owner
("you figure out the best design decision"); one direction, `mockup.html`.

## Requirements

1. As a reader adding a prayer point, I want "Repeats" with seven day buttons, all on by
   default, so that a new point behaves as "every morning" does today unless I change it.
2. As a reader, I want to turn days off to pray for a point weekly (one day), on
   weekdays, at weekends or on any mix, so that I'm not limited to daily or monthly.
3. As a reader, I want the last day that's on to stay on, so that a point can't end up
   with no days.
4. As a reader, I want the form's preview and the point's detail line to say the days in
   words: "Every morning" (all seven), "Every Sunday", "Weekdays", "Weekends", or
   "Mon, Wed and Fri".
5. As a reader, I want Today on the Pray tab to list a repeating point only on its days,
   counted on the app's logical day (4 AM boundary).
6. As a reader editing a point, I want its days pre-filled, and changing them to count
   as a timing change (it restarts from today, as other timing changes do).
7. As a reader upgrading the app, I want every existing point unchanged: today's
   "every morning" points stay every day.
8. As a reader, I want a backup to carry each point's days, and an older backup
   (schema 16) to restore with every repeating point on every day.
9. As a reader restoring a damaged or edited backup, I want a bad days value refused
   before anything is replaced, with a message naming only the row number.
10. As a TalkBack user, I want each day button announced by its full name and its
    on/off state, at the 44-point target floor (`tokens.control.minTarget`), and the
    preview line announced when it changes.
11. As a reader at large text sizes, a larger Display size or on a narrow phone, I want
    the seven buttons on one row where they fit and never below 44 points: when seven
    don't fit they wrap 4 + 3, and no label clips.

Edge cases: the 4 AM day boundary (a point on Sunday shows from Sunday 4 AM to Monday
4 AM); a week with a missed day doesn't matter (nothing accrues); an older app can't
restore a newer backup (`dump.ts` refuses `schemaVersion` above its own), so a weekly
point never silently turns daily on an old install; a Past point reopened chooses its
timing afresh (`draftFrom`), days included; Reset deletes the table's rows as now.

**Testing decisions:**
- Pure rules in `test/prayer.test.ts` (no rendering): `dueOn` per weekday on synthetic
  logical days, `describe` for each label, `sameTiming` with and without days,
  `toTiming`/`previewLine`/`draftFrom`/`sameDraft` with days, `savePoint` writing NULL
  for all seven days and the mask otherwise, and a restart on a days change.
- Migration in `test/schema.test.ts`, the existing pattern: a v16 database with prayer
  rows migrates to v17 with every row's `weekdays` NULL and nothing else changed; the
  column's CHECK refuses 0, 127 and 128.
- Backup in `test/backup.test.ts`: round trip with days; a schema-16 file restores with
  NULL days; bad values refused, naming the row (the `set(row, column, value)` table at
  about line 1397).
- Only a device shows the form against `mockup.html`, TalkBack, large text, and the
  upgrade and restore on a real install: the S02 device checklist (mandatory: migration).

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice,
`git status --short`, `git log --oneline -5`, and named files. Do not read `plan.html`,
other slices, project status/history, or `../thread-plan_3.html`. Append one bounded
`PROGRESS.md` entry, return at most 150 tokens, and stop.

Budgets: slice target <=1,200 tokens, hard limit 2,000; progress entry <=80; worker
result <=150. At most about 8 files per slice, at most 3 shared hotspots.

Inspect narrowly: list paths first, search bounded symbols, read line ranges, show quiet
test output unless a failure needs expansion.

## Standing decisions

- Branch: `feat/prayer-repeat` from `main`, in its own worktree; one PR. Standing
  authority (AGENTS.md → Orchestration) covers commit, push, PR, merge and tag.
- Hard rules: `events` append-only; migrations additive-only; no `Math.random()`. The
  only schema change is V17 below. Anything more stops and re-plans.
- Migration number: V17 is the next free version (2026-12-23; save-merge changes no
  schema). If another plan has taken V17 by build time, use the next and say so in
  `PROGRESS.md`.
- Storage: `weekdays INTEGER`, a 7-bit mask, bit `n` = weekday `n` as
  `Date.getUTCDay()` gives it (0 = Sunday). NULL means every day; all seven is stored
  as NULL, never 127, so every existing row already means "every day" and equal timings
  compare equal. Only `timing = 'daily'` rows may carry it, enforced by the column's own CHECK
  (`weekdays IS NULL OR (timing = 'daily' AND weekdays BETWEEN 1 AND 126)`).
- Field name: `weekdays` everywhere (TS and SQL). `Draft.day` already means the event's
  day of the month, so never `days`.
- Display order is Monday first (the owner is in Australia); storage order is fixed by
  `getUTCDay`.
- No new `TimingKind`: "Repeats" is the existing `'daily'` kind with optional days, so
  the `timing` CHECK is untouched.
- Unverifiable steps: record a gap; never claim a pass.
- Visual standard: `mockup.html` frames 1–4.
- Release: reader-visible, so a What's new entry, e.g. "Prayer points can repeat on the
  days you choose, such as every Sunday or weekdays."

## Smart Review

Independent read-only review, 2026-12-23, before approval. Every finding was checked
against the code; all HIGH and MEDIUM are resolved in this file.

- HIGH — The floor is 44 points (`tokens.control.minTarget`), not 48, and seven chips
  barely fit in 312 points. Resolved: stories 10–11 use 44 with a 4 + 3 wrap allowed;
  S01 sizes chips `flex: 1, minWidth: 44`, gap 2; checklist step 9.
- HIGH — A required `days` field breaks `{ kind: 'daily' }` literals in
  `test/reset.test.ts` and `test/backup.test.ts` (tests are typechecked). Resolved:
  `weekdays?` is optional; absent = every day.
- MEDIUM — `pick()` drops the days, so Monthly-and-back silently widens a point to
  every day. Resolved: `weekdays` added to `pick()`, with a draft test.
- MEDIUM — Checklist step 6 had no schema-16 file. Resolved: step 1 exports file A.
- MEDIUM — Editing a backup needs an unencrypted export and adb. Resolved: step 7
  spells it out, with a recorded-gap fallback.
- MEDIUM — The day changes only on foreground. Resolved: auto time off; background and
  reopen after clock changes.
- MEDIUM — The mockup's round chips aren't ChoiceChip. Resolved: the mockup now draws
  ChoiceChip's rectangle with a check; S01 says ChoiceChip's look wins.
- LOW (adopted) — kind-bound column CHECK; the field named `weekdays`, not `days`;
  weekday from the string, never `new Date(day)`; a spoken announcement for the last
  day; What's new named in S03; the stale backup test name.
- LOW (confirmed) — mask values 62 and 65; per-version migration transaction; old
  files restore with NULL; newer files are refused by version and by the strict
  column check.

## Slices

Run in order. S01 → S02 → S03.

## S01 — Repeat a prayer point on chosen days

Depends: none. Worker: slice-builder-hard.
🟡 high-effort: a schema migration.

Outcome: in the prayer form, "Repeats" shows seven day buttons; the saved point appears
on Today only on its days, described in words, and edits keep its days.
Demo: Pray → New prayer point → "The church plant" → Repeats → turn off all but Sunday →
preview "Every Sunday, until you move it to Past." → Save → on a Sunday it's on Today
with "Every Sunday"; on Monday it's only under All prayer points.
Safety/recovery: the migration is additive and runs in `migrate`'s per-version
transaction; existing rows read as every day; the column's CHECK refuses bad values.

### Files

- `src/log/schema.ts` — MODIFY — append `V17`:
  `ALTER TABLE prayer_points ADD COLUMN weekdays INTEGER CHECK (weekdays IS NULL OR (timing = 'daily' AND weekdays BETWEEN 1 AND 126))`,
  with a comment in the file's style; add it to `MIGRATIONS`.
- `src/prayer/timing.ts` — MODIFY — `Timing`'s daily variant becomes
  `{ kind: 'daily'; weekdays?: number | null }`: optional, and absent or null means
  every day, so existing `{ kind: 'daily' }` literals (test/reset.test.ts:119,
  test/backup.test.ts:1287, prayer.test.ts:296) stay valid. Add `EVERY_DAY = 127`,
  `normaliseWeekdays(mask): number | null` (127 → null; 0 or out of range → invalid),
  `hasWeekday(weekdays, day)`, taking the weekday from the string with the `parts` +
  `Date.UTC(...).getUTCDay()` pattern `shortDay` uses (never `new Date(day)`, which
  follows the device clock). `dueOn`: daily is due when
  `(weekdays ?? null) === null || hasWeekday(weekdays, day)`. `sameTiming`: daily
  compares `(a.weekdays ?? null) === (b.weekdays ?? null)`. `weekdaysLabel(weekdays)`:
  null → "Every morning"; one day → "Every Sunday"; 62 → "Weekdays"; 65 → "Weekends";
  otherwise Monday-first short names joined "Mon, Wed and Fri". `describe` uses it
  for daily.
- `src/prayer/store.ts` — MODIFY — `Row.weekdays`; `timingOf` reads it into
  `weekdays` (omitted when NULL, so a plain daily point still equals `{ kind: 'daily' }`);
  `validTiming` accepts daily `weekdays` absent, null or 1–126; `timingColumns` returns a sixth
  column (`weekdays`), non-null only for daily; the INSERT and the restarting UPDATE
  write it.
- `src/prayer/draft.ts` — MODIFY — `Draft.weekdays: number` (a full mask, default
  127); `EMPTY_TIMING.weekdays = 127`; `draftFrom`, `sameDraft`, `toTiming` (daily →
  `weekdays: normaliseWeekdays(draft.weekdays)`, omitted when null), `previewLine`
  (daily → `${weekdaysLabel(weekdays)}, until you move it to Past.`). The typed `BLANK`
  literal in `test/prayer.test.ts` (about line 274) gains the field.
- `src/prayer/PrayerForm.tsx` — MODIFY — `KINDS`' daily label "Repeats"; when daily,
  replace the "Until you move it to Past." line with a row of seven `ChoiceChip`s
  (Monday first; labels M T W T F S S; `accessibilityLabel` the full day name;
  `selected` from the mask). The existing ChoiceChip look (radius-4 rectangle, a check
  when selected) wins over the mockup's drawing. Each chip `flex: 1, minWidth:
  tokens.control.minTarget`, a 2-point gap, wrapping 4 + 3 when seven don't fit (the
  page leaves 312 points on a 360-point phone: seven at 44 plus gaps only just fit);
  no label clips at 200% text. A press toggles its bit; pressing the only day that's
  on changes nothing and announces "At least one day stays on." (as a live-region
  line, since TalkBack still reads the chip as selected). Add `weekdays` to `pick()`
  (about line 328), so switching to Monthly and back keeps the chosen days.
- `test/prayer.test.ts` — MODIFY — the rules and store cases from Testing decisions,
  plus a draft case: days survive a kind switch and back (the `pick` rule, tested
  through the pure draft helpers).
- `test/schema.test.ts` — MODIFY — the V17 migration case (rows keep every value,
  `weekdays` NULL; the CHECK refuses 0, 127, 128 and days on a monthly row); update the
  test that pins version 16 (about line 291) to name V16's own step, not the latest.
- `test/backup.test.ts` — MODIFY — only `expect(dump.schemaVersion).toBe(16)` (about
  line 1383) → `MIGRATIONS.length`, and the name of the test at about line 1378; S02
  adds the rest.

### Tests

- `test/prayer.test.ts`, `test/schema.test.ts` as above (better-sqlite3 test db,
  synthetic points).

### Stop inspecting when

- `Timing`'s callers (`grep -rn "kind: 'daily'" src test`) are all found and none is
  outside the files above; any other caller is a stop and report. Known on
  2026-12-23: the files above, `src/backup/dump.ts` (S02) and `test/reset.test.ts`
  (calls `savePoint` with `{ kind: 'daily' }`, still valid because `weekdays` is
  optional).

### Verify

- `npx vitest run test/prayer.test.ts test/schema.test.ts test/backup.test.ts`
- `npm test` and `npm run typecheck`
- Checker (emulator, synthetic data): mockup frames 1–4 PASS/FAIL (layout and words;
  the chip shape is ChoiceChip's); 200% text with the largest Display size: chips ≥ 44
  points, no clipped label, a 4 + 3 wrap allowed; TalkBack reads "Sunday, selected".

### Done when

- The gate is green; stories 1–7, 10, 11 hold.
- Rollback: revert the slice commit before release. After a release, never remove V17:
  a later additive migration may ignore the column instead.

## S02 — Back up and restore the days safely

Depends: S01. Worker: slice-builder-hard.
🟡 high-effort: backup validation around a migrated column.

Outcome: a backup carries each point's days; a schema-16 backup restores as every day;
a bad days value is refused before anything is replaced.
Demo: add a Sunday-only point → Settings › Backup → export → Reset → restore → the
point is back with "Every Sunday".
Safety/recovery: `checkPrayerPoints` runs before any table is replaced, as now.

### Files

- `src/backup/dump.ts` — MODIFY — `checkPrayerPoints`: for `daily`, `weekdays` is unset
  or an integer 1–126, else fail `${row} has bad weekdays`; every other kind adds
  `weekdays` to its `unset(...)` list. No other change: `SELECT *` already dumps the
  column, and `planTables` already maps live columns.
- `test/backup.test.ts` — MODIFY — round trip with days; a schema-16 fixture restores
  with NULL days; refusals for `weekdays` 0, 127, 2.5, a string, and on a monthly,
  length and date row, each naming only the row.

### Verify

- `npx vitest run test/backup.test.ts`
- `npm test` and `npm run typecheck`

### Device checklist (mandatory: migration)

On the emulator (AVD `edition`, dev app, synthetic data only). Each item: action, then
the result that passes.

Before step 3, turn off automatic date and time in the emulator's settings. After any
clock change, send the app to the background and reopen it: the day moves on only at
foreground or a live day change (`EditionRoot.tsx`).

1. On a build of `main` (schema 16), add four points: "Every morning", "For a while"
   (1 week), "Leading up to a date" and "Monthly". Settings › Backup → export with no
   passphrase (file A). Load the branch build → the app opens without an error; all
   four points are unchanged; the daily one reads "Every morning".
2. Edit the daily point → Repeats is selected with all seven days on → turn off all but
   Sunday → Save → its line reads "Every Sunday".
3. Set the emulator's date to a Sunday after 4 AM → Today lists it. Set it to the next
   Monday after 4 AM → Today doesn't list it; All prayer points does, as "Every Sunday".
4. Set the time to Monday 3:30 AM (still Sunday's logical day) → Today lists it.
5. Settings › Backup → export with no passphrase (file B) → Settings › Reset → restore
   file B → all four points are back, the weekly one still "Every Sunday".
6. Restore file A (schema 16) → it succeeds; the daily point reads "Every morning".
7. `adb pull` file B, edit its unencrypted payload so the weekly row has
   `"weekdays": 0`, `adb push` it back where the restore picker can see it, and restore
   it → refused with a message naming only the row; the points on screen are
   unchanged. Restore file B → it succeeds. (If the picker can't reach the pushed file,
   record a gap; `test/backup.test.ts` covers the refusal.)
8. On the weekly point, tap its only day → nothing changes; TalkBack speaks "At least
   one day stays on."
9. At 200% font and the largest Display size, open the form → day chips ≥ 44 points,
   no clipped label.

Record each as PASS/FAIL in `PROGRESS.md`; a FAIL stops the release.

### Done when

- The gate is green; stories 8 and 9 hold; the checklist passes.
- Rollback: revert the slice commit (S01's column stays; restores just stop validating
  it, and the column CHECK still refuses bad values).

## S03 — Final audit

Depends: S02. Worker: inline.

Independent read-only diff audit of `main..feat/prayer-repeat` against `plan.html` and
this file; fix HIGH and MEDIUM findings; add the What's new entry to `RELEASES` in
`src/whatsNew/index.ts` for the release tag; write `OUTCOME.md`; redraw `plan.html`
How it works as Built.

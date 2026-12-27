# Progress — Repeat on chosen days

Format: `SNN status | files N | focused result | suite result | types result | gap …`

Plan approved by the owner 2026-12-23 (issue #110). Not started.

## S01

- Drift check (main d7f6f02): named files and symbols match the recipe; `kind: 'daily'` callers are only the known ones; V17 is still free (MIGRATIONS ends at V16). Prayer code schedules no notifications, so S01 touches none.
- Done: `src/log/schema.ts` (V17), `src/prayer/timing.ts`, `store.ts`, `draft.ts` (pick moved here as pure `withKind`, plus `toggleWeekday`), `PrayerForm.tsx`. Next: tests.
- S01 built (uncommitted) | files 9 | prayer+schema+backup+boundaries+brand-voice 181/181 | suite not run (orchestrator's call) | types pass | gap: checker items (frames 1–4, 200% text, TalkBack). Decisions: `sameTiming` normalises 127 = null (a test caught that an all-seven save would otherwise restart); day row measures its width and uses 7 or 4 + 3 (a 312-pt row can't take 7 × 44 + gaps, so 360-dp phones wrap); a reserved live-region line holds "At least one day stays on."
- S01 rework (orchestrator overturned the always-wrap): pure `weekdayLayout` in draft.ts keeps seven on one row whenever 7 × the needed width fits, shrinking the gap from 2 toward 0; wraps 4 + 3 only otherwise. Pinned at 312/330/412 × scale 1.0/2.0. Focused 175/175 | suite 1269 pass, 1 todo | types pass.

## S02

- S02 built (uncommitted) | files 5 | backup 132/132 | suite 1279 pass, 1 todo | types pass | gap: device checklist (orchestrator's). dump.ts: daily `weekdays` unset or integer 1–126 ("has bad weekdays"); other kinds add it to `unset`. Tests: round trip with days, schema-16 file → NULL, refusals 0/127/2.5/'1' and on length/date/monthly, each naming only the row.
- Folded-in S01 device FAIL (frame 4): `src/prayer/Pray.tsx` is outside S01's file list. Today rows now show `describe(point, day)` (which uses `weekdaysLabel` for daily) under the title, in RuledRow's detail type (display 13/18, muted, gap space[1]). Decision: "Every morning" points show their line, and non-daily points show theirs, because frame 4 draws "Every morning" and "Leading up to Fri 8 Jan". Pinned in ui-contracts.

## S02 device checklist (mandatory: migration), recorded by the orchestrator, 2026-12-27
Emulator `edition`, dev app, synthetic data. Branch 2053b7a, main 7a29e49. Evidence: .device/prayer-repeat/s02-checklist.md.
1. Upgrade from schema 16 (4 points, export A, branch build): PASS. Opens without error, DB at 17, rows unchanged, weekdays NULL, "Every morning".
2. Edit to Sunday only: PASS. All seven on at open; "Every Sunday" after Save.
3. Sunday 10:00 vs Monday 10:00 (auto time off): PASS. Listed on Sunday, not on Monday; All prayer points still "Every Sunday".
4. Monday 03:30: PASS. Header SUN 27 DEC, listed.
5. Export B → Reset → restore B: PASS. All four back, "Every Sunday" (the S02 demo).
6. Restore A: PASS. "Every morning".
7. Edited file, weekdays 0: PASS. Refused naming only the row, nothing changed; B restores afterwards. Copy slip (no full stop before "Nothing on this phone was changed.") fixed in S03.
8. The only day on, tapped: PASS. Stays on; TalkBack spoke "At least one day stays on."
9. 200% text and the largest Display size: PASS. 4 + 3 at 66×56 dp, no clipping.
- Mockup frame 4: PASS. Today shows each point's line.
- Outside this plan: a NativeDatabase NullPointerException on activity recreation (font or display size change, TalkBack permission screen), filed as #122.
- S03 audit round (uncommitted) | suite 1282 pass, 1 todo | types pass. draft.ts `weekdayLayout` leaves `WEEKDAY_SLACK` 0.5 pt per row (float32 wrap), and the wrapped branch drops below 4 a row when four can't each have their need; PrayerForm announces the last-day note on every press, and the note is no longer a live region; BackupSection `asSentence` adds the missing full stop at both restore alerts. Pins: Brisbane/London-DST due, chip a11y, note, full stop. Finding: on London change days the 4 AM boundary follows elapsed time (Sunday starts 05:00 BST in March, 03:00 GMT in October). That is app-wide `logicalDate` behaviour, so it is pinned as is.

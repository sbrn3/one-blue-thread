# prayer-repeat: outcome

Issue #110. Built 2026-12-27 on `feat/prayer-repeat` (from main 7a29e49), commits 0d823af → 90be33a.

## What shipped
- A daily prayer point can repeat on chosen weekdays: seven day chips, at least one stays on. All seven are stored as NULL ("Every morning"). Labels read "Every Sunday", "Weekdays", "Weekends" or "Mon, Wed and Fri".
- Migration V17: one additive nullable `weekdays` column with a CHECK (daily only, 1–126). Events untouched.
- Due logic follows the logical day (4 am boundary). No notifications exist for prayer points, so none were added.
- Backups carry the days. A schema-16 backup restores as every day. A bad value is refused before anything is replaced, naming only the row.
- Pray's Today rows now show each point's line under its title (mockup frame 4). Pray.tsx was outside S01's file list; this was the orchestrator's decision.

## Evidence
- Gate: `npm test` 1282 passed, `npm run typecheck` clean.
- Emulator: S01 check (frames 1–4, 200% text, TalkBack, saving, due days) in .device/prayer-repeat/s01-results.md. The mandatory S02 migration checklist passed 9/9 (PROGRESS.md, .device/prayer-repeat/s02-checklist.md).
- Independent S03 audit: no HIGH. Both MEDIUMs fixed (chip-row slack; checklist recorded), and the LOWs fixed or pinned.

## Decisions and departures
- The seven chips stay on one row whenever they fit (gap shrinks, 0.5 pt slack); 4 + 3, or fewer, at large text.
- A reserved 20 pt line holds "At least one day stays on.", announced on every press of the last day.
- `sameTiming` treats absent, null and 127 alike, so an unchanged edit doesn't restart a point.
- Backup refusal alerts now end their first sentence with a full stop (app-wide).

## Follow-ups (not in this plan)
- #122: NativeDatabase NullPointerException on activity recreation (font or display size change). Seen 3 times on the emulator; pre-existing on main.
- #123: the 4 am boundary drifts an hour on DST change days (app-wide, pinned as current behaviour).
- #121: mid-word breaks at font scale 2.0 ("Mem/ory").

## Release
What's new: "Prayer points can now repeat on the days you choose, like Sundays or weekdays." Add it to `RELEASES` with the tag assigned at release.

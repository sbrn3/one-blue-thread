# Match the mockup: outcome

_Written 2026-12-20, after the C4 final audit and 8/8 emulator verification. Branch `feat/match-the-mockup`, cut from `main` at `ebb37c0` (`v0.13.2` + PR #85)._

## What landed

All 10 slices in `exec.md`, plus the C4 final audit fixes and S09 device verification:

| Slice | Commit | What it did |
|---|---|---|
| S00 | `2b7d606` | Branched on `ebb37c0` (`v0.13.2` + PR #85); kept agent-neutral orchestration rules |
| S01 | `52773ac` | Settings → Reading → Sitting length (Short/Standard/Long/Whole chapter); `meta.current_verse` anchor; legacy resume rule; `readingId` seal-guard re-arm; no merging short chapters |
| S02 | `ac3e215` | Removed `BeforeYouRead`, `beforeList`, `LapseZone` and `ProbeZone` so arrival leads straight into Scripture |
| S03 | `0882aaa` | Added `ReminderService` (one-time seed from active `cue` row) and `ReminderSection`; rewrote `Notifier` (serialized chain, `reminder_v2` sweep, `reminder_scheduled_hour`, 4 AM boundary, today included when ahead); deleted `CueEditor` and `AnchorValidation` |
| S04 | `6d3c754` | Added pure `showReturnLink` helper and quiet reminder link on arrival after a missed day; removed cue echo and cue usage from Flow/Knot/MoreSection; restored 4 S03 `ui-contracts` entries |
| S05 | `5a0ee28` | Removed `SrbaiZone`, `YearReviewZone`, `ReportPrompt`, `PhaseChart` and `maybeGenerateReports` calls |
| S06 | `724afcf` | Removed `sealMode`, `floor`, `streak`, `arrivalVisibility` and `lab/profile` from `src/flow` (and `Knot`'s caller prop); seal opens at the end of the reading; tap fallback only for screen reader / reduce motion |
| S07 | `9393aba` | Removed Practice group (`seal`, `partner`, `adaptive`) and `PartnerService`; moved diagnostics to `src/support/diagnostics.ts` without amendments, keeping `trialStart` as install date for backup-elsewhere grace |
| S08 | `0377000` | Moved `reconcile()` (day closing + 4 structural invariants) to `src/log/reconcile.ts`; stopped writing `trial_seed`; deleted `src/lab/**`, `src/partner/**`, `src/cue/**` and 19 retired test files; annotated retired event types; updated `AGENTS.md`, `README.md`, skills and boundaries |
| S09 | `07dc653` + final docs | Fixed 3 MEDIUM C4 audit findings; added `v0.14.0` What's new; updated docs and `plan.html`; deleted `grill-summary.md`; passed 8/8 emulator reminder checklist |

The per-slice ledger is in `PROGRESS.md`.

## Verification

- **Tests:** 66 test files, 1,100 passed and 1 todo; `tsc --noEmit` clean.
- **CI x86_64 APK build:** run `50560492042` green (tests + typecheck + Android release APK).
- **Independent C4 final audit:** 0 HIGH, 3 MEDIUM (all fixed in `07dc653` before the APK build):
  1. Added non-prompting `Notifier.permissionStatus()` and used it inside `runSync()` step 4 so automatic syncs and first denials never trigger unsolicited or double OS permission prompts.
  2. Wired `Knot.tsx`'s paused banner to `services.reminder` (subscribes and calls `setPaused(false)` on Resume).
  3. Made `ReminderSection.tsx` check `notifier.permissionStatus()` on mount (denial message persists on revisit) and read `reminder.hour()` after `await` on toggle.
- **Mandatory 8-item reminder device checklist** on AVD `edition` (Android 14 x86_64, `07dc653`): **8/8 PASS**:
  1. Upgrade over synthetic v0.13.2 DB with active `cue.nudge_hour = 20` before 20:00 → seeded `reminder_hour=20`, `reminder_seeded_v1=1`, `reminder_v2=1`, `reminder_scheduled_hour=20`; Settings shows only Reading (Sitting length: Standard, Reminder: 8 PM), Your data, About; 31 unique alarms (`2026-12-20 20:00`..`2027-01-19 20:00`), 0 duplicates.
  2. Tap `− 1h` → UI shows `7 PM`; 31 unique alarms at `19:00`, 0 at `20:00`.
  3. Pause → 0 alarms; Resume → 31 unique alarms at `19:00`.
  4. Off → 0 alarms; On → no OS permission prompt (already granted), 31 unique alarms at `20:00`.
  5. Fresh install (`pm clear`): no unsolicited prompt on launch or Read; toggling Reminder On prompts once; tapping `Don’t allow` produces no double prompt, shows `"Reminders are off in your phone's settings."`, 0 alarms; revisiting Reminder keeps the denial message; `error_log` empty; Psalm 23 renders normally.
  6. Hold to seal Psalm 23 (2,100 ms) → `SEALED · DAY 1`, `days_sealed_today=1`, `decisions_rows=0`, no check-in/report/probe; alarms dropped 31 → 30 (`2026-12-20` cancelled, `2026-12-21` preserved).
  7. 6× rapid `+ 1h` taps → `2 AM`; 31 unique alarms starting `2026-12-21 02:00` (4 AM boundary), 0 duplicates.
  8. Unread at the hour: advancing emulator clock past Android 14's inexact `+1h` alarm window (`02:00`–`03:00`) to `2026-12-21 03:05` fired 1 notification: title `"One Blue Thread"`, body `"You haven't read today yet."`.

## Open owner checks (`checks.json`)

- `you-1`: on the dev app, partway through a long chapter, switch Standard → Short and confirm it resumes at the next unread verse with sensible `sitting N of M`.
- `you-2`: read one sitting through to the end and confirm only arrival, Scripture, hold to seal, weave and close appear.
- `S09-delivery`: over the first two weeks, count reminders seen on unread vs read days.

## Low findings, accepted

- `refreshDisplayName()` runs before the one-time `reminder_v2` sweep (matches `exec.md` step order; negligible risk).
- Minor leftover references remain in non-code comments/docs (e.g. `docs/CONTEXT.md:68`, comment mentions of `/src/lab` and `Math.random` in `src/ui/{loom,art/geometry}.ts`; 0 code uses).
- `src/support/diagnostics.ts` prints the raw `trial_start:` key label in shared diagnostics text, consistent with `watermark`/`schema_version`.
- Android 14 delivers `expo-notifications` alarms inexactly with `window=+1h0m0s0ms` when `SCHEDULE_EXACT_ALARM` is not granted (expected platform behavior; one notification delivered inside the window).
- Memory's "Suggested batch size" remains in Memory for `edition-fidelity` stage B (F8), and `ThreadRail.tsx`/`rail.ts` stay untouched for F7.

## Disposition

- No SQLite schema migration: `src/log/schema.ts`, `src/backup/dump.ts`, and `src/reset/index.ts` are untouched; retired tables remain so old backups still restore.
- Merged to `main` via single PR and tagged `v0.14.0` under standing authority (`AGENTS.md` → Orchestration).

# The Pray tab: outcome

_Written 2026-12-20 by orchestrator `claude-20261220-1625`. Branch `feat/pray-tab`, cut from `main` at `37d6f86` (`v0.14.2`) with the approved plan (`4a7acb5`). Ships as `v0.14.3`._

## What landed

| Slice | Commit | What it did |
|---|---|---|
| — | `09b9577` | Brought the approved plan onto the branch; three-way merge of `docs/CONTEXT.md` (Prayer section only). |
| S01 | `a144525` | Additive V16 `prayer_points` table; `src/prayer/timing.ts` (pure timing rules) and `src/prayer/store.ts`. Errors carry `'blank'`, `'invalid'` or `'missing'`, never the text. |
| S02 | `5f1d076` | Prayer points in exports and recovery snapshots with strict row checks; a backup without the table keeps the phone's points; the full reset erases them. Restore warnings and the reset copy name prayer points. |
| S03 | `25d2c2b` | Fourth tab (Read · Memory · Pray · Library) with today's list, All and Past; navigation routes and the held-tab discard rule. |
| S04 | `5eab93c` | Add/edit form: one line, four timings with day and date chips, Move to Past, Pray for this again, Delete with a snapshots-and-exports warning. |
| S05 audit | `65092ba` | Audit fixes (below). |
| S05 fix | `6ff2d6f` | Encrypted restore on Android (below). |
| S05 | this commit | `v0.14.3` What's new; this outcome; JOURNAL (the 2026-12-17 decision, with the owner's 2026-12-18 wording), ROADMAP, STATUS, the plans index. |

## Audit (independent, whole branch against plan and exec)

0 HIGH, 1 MEDIUM, 3 LOW.

- **M1, fixed:** a prayer form left open on a hidden tab across 4 AM re-derived its draft, flagged itself dirty and held every tab switch behind a discard prompt nobody could see. The form's initial draft is now fixed at mount, only the visible Pray tab can mark a page dirty, and Discard only pops the prayer form.
- **L1, fixed:** Move to Past dropped an unsaved text edit; it now saves the text first.
- **L3, fixed:** a form left open across 4 AM asked "Discard your changes?" with nothing edited.
- **L2, open (display-only):** restore doesn't cross-check a point's dates (a `length` point's `end_day` against its start, or a `date` point's `event_day` against `start_day`). A hand-edited backup could show an odd range; no data is at risk.

## Pre-existing bug found by the device checks

Every encrypted restore on Android, from a file or a recovery snapshot, failed with `[fromCombined] Cannot convert '…'`. expo-crypto's Android `SealedData.fromCombined` accepts a byte array only, and the JS wrapper passed our base64 string through unchanged. It dates from W10 (`c02cdfd`). `src/backup/expoAdapter.ts` now decodes with `base64-js` first; `test/ui-contracts.test.ts` guards it. Readers who set a passphrase on an earlier version could export but not restore on Android; their files restore from `v0.14.3`.

## Verification

- **Gate:** `npm test` 1,215 passed, 1 todo; `tsc --noEmit` clean.
- **Bundle:** `expo export --platform android` produced Hermes bytecode v98 (`.device/pray-export`).
- **Device checklist** (x86_64 dev client on AVD `edition`, local Metro, synthetic lines only), all 13 passed:
  - opens over the older database; Pray shows "No prayer points yet"; four labels fit with the Memory badge;
  - one point of each timing: today shows those due, All shows all four;
  - unsaved text by Back and by tab asks "Discard your changes?"; Keep editing keeps it;
  - a text-only edit keeps the timing detail; a timing change restarts it;
  - Move to Past, then Pray for this again (after choosing a timing) brings it back with its text;
  - Delete warns about snapshots and exports; the point is gone;
  - with a passphrase, the export is `encrypted: true` with no synthetic text readable; restoring it removes a point added since and brings the three back;
  - a schema-15 backup (no `prayer_points`) restores and keeps the phone's points;
  - a backup with an unknown timing is refused ("prayer point row 1 has an unknown timing"; no text quoted) and nothing changed;
  - Retry snapshot writes an encrypted snapshot; restoring it brings the points back;
  - the "Before the illustrated edition" warning names prayer points as kept;
  - with the clock moved to 03:58 on 21 Dec, today's list moved to Mon 21 Dec at 04:00 and the monthly (20th) point left it;
  - Erase and start over, then Pray after the restart is empty.
- **200% text:** the Pray root, All and the form wrap without clipping.

## Gaps

- **200% tab labels:** at 200% the four labels break mid-word ("Memo/ry", "Librar/y"). The plan expected the ribbon to wrap; a shorter label or a smaller cap is for the owner to decide.
- Focus landing on the title after Delete, and TalkBack generally, were not checked with a screen reader (unit-tested only).
- Tablet width and reduce motion were not checked on a device.
- Hidden pages under the open one stay in the accessibility tree (uiautomator sees the root list beneath the form). Not new to Pray.
- L2 above.

## Disposition

Ship as `v0.14.3`. Rollback: revert the merge on `main`. Older code ignores an existing V16 table and keeps the phone's points through restores; fix forward with a patch release.

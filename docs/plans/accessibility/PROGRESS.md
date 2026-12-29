# Progress — Accessibility

Plan: `docs/plans/accessibility/` (`C3 Sliced`, issues **#149**, **#145**, **#159**).
Deferred to follow-up native plan (`native-keyboard-focus`): **#137**, **#152**.
Status: **Built 2026-12-30** — shipped in `v0.14.21`, PR #179 (`0eb6646`; fix-only, no `What's new`).

| Slice | Scope | Status | Notes |
| --- | --- | --- | --- |
| S01 | TalkBack Cancel focus, headnote backdrop Tab stop, Night switch verification, docked-sheet Seal TalkBack guard (#149, #159) | done | Pure JS, 5 files (`666a683`); 4/4 emulator checks PASS |
| S02 | Font scale 2.0 headings, wrapped Library sub-tab underline, 1-column Covers shelf (#145) | done | Pure JS, 8 files (`32213b4`); 5/5 emulator checks PASS |

## Build log

- S01 done | files 5 | focused 3 files / 386 passed (1 todo) | suite 102 files / 2301 passed (2 todo) | types clean | gap device-only TalkBack/Tab/Night checks verified by Inspector
- S02 done | files 8 | focused 6 files / 474 passed (1 todo) | suite 101/103 + 2 CPU timeouts rerun 80/80 (2313 passed, 2 todo) | types clean | gap device-only 320/360 dp font_scale 2.0 & 1.0 checks verified by Inspector

## Emulator check (`feat/accessibility` @ `32213b4`, AVD `edition`, `com.sngugi.thread.dev`, synthetic data, 2026-12-30)

**9/9 PASS** (key screenshots visually inspected):
- S01-1 (`#149`) Backup Cancel TalkBack focus: PASS (live TalkBack green focus box returns to `Encrypt backups`, not `Back`).
- S01-2 (`#149`) Night switch contrast: PASS (Reminder & Safekeeping OFF switches clearly visible against navy ground).
- S01-3 (`#149`) Headnote backdrop Tab skip: PASS (`scrimTap` `focusable=false`, `clickable=false`; Tab/DPAD cycles only inside sheet).
- S01-4 (`#159`) Docked study-note Seal TalkBack guard: PASS (Seal absent from compressed UI tree while docked; restored on close).
- S02-1 (`#145`) Memory heading at 320 & 360 dp, `font_scale 2.0`: PASS (1 line, zero break).
- S02-2 (`#145`) Library heading at 320 & 360 dp, `font_scale 2.0`: PASS (1 line, zero break).
- S02-3 (`#145`) Wrapped Library sub-tab underline at 320 & 360 dp, `font_scale 2.0`: PASS (all 4 wrapped tabs underlined beneath exact selected label).
- S02-4 (`#145`) 1-column Covers shelf at 320 & 360 dp, `font_scale 2.0`: PASS (`Leviticus`, `Numbers`, `Deuteronomy`, `1 Thessalonians`, `2 Thessalonians` intact on 1 line).
- S02-5 (`#145`) Reset to `font_scale 1.0` / default density (`1080x2400`, `420`): PASS (2-column Covers grid, single-row tabs, `MovingRule` animates to `Tapestries`).

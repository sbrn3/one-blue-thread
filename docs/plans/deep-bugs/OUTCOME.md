# Deep bugs (`#122`, `#125`, `#148`) — Outcome

- **Grade:** C4 Programme
- **Release:** `v0.14.19` (closes `#122`, `#125`, `#148`)
- **Branch:** `fix/deep-bugs` (merged into `main` via PR #175, `9000008`)
- **Commits:**
  - `efab3c8` — merge `origin/docs/deep-bugs` (`850cd47`) into `fix/deep-bugs`
  - `caf0fae` — S01: keep one SQLite handle across Android activity recreation (`#122`)
  - `efbbead` — S02: re-register OS alarms once per process start (`#125`)
  - `bef8ccb` — S03: cut redundant renders and intermediate sealing emit (`#148`)
  - `52adf94` — S04: 10-item checklist, `OUTCOME.md`, Built `plan.html`, `README.md`, `PROGRESS.md`, `v0.14.19` `What's new`
- **Disposition:** Shipped in `v0.14.19`.

## What changed

1. **S01 — Single SQLite handle (`#122`):** Added pure `src/log/dbHandle.ts` (`createCachedDbOpener`, `runOncePerHandle`), cached `openAppDb` per database name in `src/log/expoDb.ts` (closing native handle on PRAGMA failure so retries never leak into SQLite's cache), and guarded `migrate(db)` with `runOncePerHandle` in `src/services/index.ts`. Zero schema changes.
2. **S02 — Cold-launch alarm re-arm (`#125`):** Added `rearm?: boolean` to `planSyncWindow` (`src/notify/schedule.ts`) and per-DB `rearmedNudges` / `rearmedCards` flags on `SharedChain` (`src/notify/notifier.ts`). On cold launch, active future daily reminders and any future `cards-waiting` alarm are overwrite-scheduled directly without cancel-first and without dismissing a delivered notification; `off/paused/denied` and `keep` set flags cleanly after work succeeds; `clearAll()` resets both flags upfront and inside its queued `finally` block. Repeat foregrounds and translation switches in the same process skip redundant reschedules.
3. **S03 — Seal-moment stall cuts (`#148`):** Replaced bare `useSession()` in `src/ui/EditionRoot.tsx` (`EditionRoot` and `EditionShell`) with narrow primitive selectors (`status`, `book`, `chapter`), wrapped `src/read/ScriptureZone.tsx` and `src/read/ArrivalZone.tsx` in `memo(...)`, stabilized callbacks and memoized `visibleTerms` in `src/read/Read.tsx`, and replaced `session.seal()`'s intermediate `set({ sealing: true })` emit with an internal `sealInFlight` guard in `src/state/session.ts` (`previewReadingChange` guarded too).
   - **`PRAGMA synchronous = NORMAL` intentionally skipped:** baseline `db.tx` measured `14 ms` warm median (`16 ms` cold), well below the `50 ms` gate, so `src/log/expoDb.ts` was left at default `FULL` durability.

## S03 before / after seal timing (AVD `edition`, James 3, Hold, `--no-dev --minify`)

| Metric | Baseline warm med | After warm med | Delta | Baseline cold1 | After cold1 | Cold delta |
|---|---:|---:|---:|---:|---:|---:|
| `onCommit → handleSeal` | 3 ms | 3.5 ms | +16.7% | 4 ms | 4 ms | 0.0% |
| `begin_render / journal mount` | 47.5 / 48 ms | 36.5 / 37 ms | -23.2% | 52 / 53 ms | 30 / 30 ms | -42.3% |
| `db.tx` (self) | 14 ms | 23.5 ms | +67.9% | 16 ms | 16 ms | 0.0% |
| `session_seal_done` | 146.5 ms | 122 ms | -16.7% | 155 ms | 141 ms | -9.0% |
| `post_seal_first_frame` (after await) | 176.5 ms | 144.5 ms | -18.1% | 231 ms | 197 ms | -14.7% |
| `result → pageSlide_time_firstFrame` | 139.5 ms | 101.5 ms | -27.2% | 237 ms | 184 ms | -22.4% |
| **`onCommit → firstFrame`** | **464 ms** | **375 ms** | **-19.2%** | **626 ms** | **526 ms** | **-16.0%** |
| **`onCommit → beginHeld`** | **489 ms** | **400.5 ms** | **-18.1%** | **670 ms** | **555 ms** | **-17.2%** |
| `Davey!` / `Choreographer Skipped` | 0 / 0 | 0 / 0 | — | 0 / 0 | 0 / 0 | — |
| Journal-at-origin flashes | 0 | 0 | — | 0 | 0 | — |

- Warm spread tightened from **132 ms** (`380–512 ms`) to **23 ms** (`364–387 ms`).
- Note on `exec.md` stretch target (`≤300 ms` or `≥60%` drop): **~246 ms** of the remaining `375 ms` on software-rendered AVD `edition` is the mandatory 4-`rAF` anti-flash handshake (`afterFirstFrame(settle)` = `144.5 ms` + `PageSlide` `fresh`/`heldStart` = `101.5 ms`), preserving zero journal-at-origin flashes and C01–C07 choreography. On real 60–120 Hz hardware those 4 frames take ~33–67 ms (verify on phone per `checks.json` C6).

## S04 mandatory 10-item emulator checklist (`bef8ccb`, AVD `edition`, `com.sngugi.thread.dev`, synthetic data)

**9 PASS · 1 FAIL (unrelated pre-existing RN Fabric abort) · 0 CANNOT-REPRODUCE**

| # | Item | Status | Result |
|---|---|---|---|
| 1 | `#122` Config-change stress | **PASS** | 3× `2.0/540 ↔ 1.0/420` across Read & Pray (`Running "main"` ×11): 0 `NativeDatabase` NPEs, 0 error boundary, `error_log=0`, Acts 15 intact. Separate RN `<Modal>` finding logged as **#174**. |
| 2 | `#122` TalkBack permission / overlay | **PASS** | 2× TalkBack toggle directly over app + 2× `ACCESSIBILITY_SETTINGS` overlay + browsed all 4 tabs: 0 SQLite errors/NPEs/crashes, `error_log=0`. |
| 3 | `#122` Reset & Restore reload sanity | **FAIL** *(non-SQLite)* | Export (23,948 B), DB erase (`days=0`), onboarding, Restore + `Restart now` (same PID `14030`, `days=26, sealed=14, error_log=0`, 0 SQLite errors) all clean. Erase's `Updates.reloadAsync()` hit pre-existing native RN Fabric `SIGABRT` (`Scheduler.cpp:224: outstanding Surfaces`, PID `11846`) — logged as **#173**. |
| 4 | `#125` Force stop w/ daily reminder | **PASS** | `store=31, alarm=31` → Force stop `31/0` → cold launch `31/31`, `dup_times=0` (`2026-12-29..2027-01-28 21:00`). |
| 5 | `#125` Force stop w/ future `cards-waiting` | **PASS** | Card rated Good (10 m): `32/32` → Force stop `32/0` → cold launch `32/32`, `dup_times=0`. Channel `cards-waiting-quiet-v1` silent (`mSound=null, mVibrationEnabled=false, mImportance=4`). Delivery not waited 10 min. |
| 6 | `#125` Normal foreground & translation switch | **PASS** | 2× Home→return: `32/32`, `dup_times=0`, `decisions=0`, `error_log=0`. No NIV/ESV API key on emulator, so `Use the WEB` was a no-op (sheet opened/closed cleanly). |
| 7 | `#125` Pause / revoke + Force stop + re-enable | **PASS** | Pause `0/0` → Force stop + launch `0/0` → Resume `32/32`. Revoke `POST_NOTIFICATIONS` + launch `0/0` → grant + foreground `32/32`, `dup_times=0`. |
| 8 | `#125` Seal cancellation after Force stop | **PASS** | `31/31` → Force stop `0` → cold launch `31/31` → seal James 3 → `30/30`, `nudge-2026-12-29` removed, remaining 30 intact. |
| 9 | `#148` Seal timing, choreography & verse offer | **PASS** | Verified `464→375 ms` (`-19.2%`), cold `626→526 ms`, 0 Davey, 0 origin flashes. Continuous James 1–3 fixture opened `Weave a verse in?` automatically with all 4 rendered thumbnails (`Sailing ship`, `Forest fire`, `Songbird`, `Olive sprig`). |
| 10 | `#148` Refusal & accessibility | **PASS** | Forced DB trigger abort showed `Couldn’t seal. Nothing was saved, so you can try again.`, scroll unlocked, retried cleanly after removing trigger. Zero leaked passage/journal nodes in UIAutomator dumps. |

## Reviews & final audit

- **S01 proofreader:** `VERDICT: CLEAR` (0 findings).
- **S02 proofreader:** `VERDICT: CLEAR` (0 HIGH / 0 MEDIUM; 1 LOW test-hardening note: assert `fake.channels` holds `CARDS_CHANNEL_ID` on cold-launch rearm).
- **S03 proofreader:** `VERDICT: CLEAR` (0 HIGH / 0 MEDIUM; 1 LOW test-pin note on `visibleTerms` dep array — fixed before committing `bef8ccb`).
- **S04 C4 final audit:** `VERDICT: CLEAR` (0 HIGH / 0 MEDIUM; 2 LOW notes tracked here: `fake.channels` assertion and transparent reporting of the 4-`rAF` software-AVD floor).

## Known gaps & follow-ups

- **#173** (`bug,group:deep-bug`): Erase and start over's `Updates.reloadAsync()` aborts natively (`Scheduler.cpp:224: outstanding Surfaces`) while Settings `<Modal>` is still mounted (Restore's `Restart now` unmounts via `RestoredLock` and reloads cleanly).
- **#174** (`bug,group:deep-bug`): `WhatsNewPopup` (`src/ui/WhatsNewPopup.tsx:40`, RN `<Modal>`) leaks its dialog window and crashes via `ReactModalHostView.dismiss` IAE → `Scheduler.cpp:224` on display/font config change while open.
- **S04 #5:** Real 10-minute delivery wait was skipped; quiet channel properties and exact `AlarmManager` trigger instant verified.
- **S04 #6:** No NIV/ESV API key on emulator, so translation switch was exercised as a WEB no-op (unit test covers second `Notifier` on same `db`).
- **S04 #10 minor note:** While `Weave a verse in?` offer sheet was open, bottom tabs hid cleanly, though 7 journal controls behind the offer sheet remained visible in the UIAutomator dump.
- **Test hardening (LOW):** Assert `fake.channels` contains `CARDS_CHANNEL_ID` on cold-launch rearm in `test/notify.test.ts`.
- **Owner phone check (C6):** Confirm on real hardware after installing `v0.14.19` that sealing feels prompt with no origin flash and intact cloth reveal.

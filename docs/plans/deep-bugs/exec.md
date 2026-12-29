# Execute Deep bugs (#122, #125, #148)

Grade: C4 Programme — protected mechanism (notification scheduling in #125), native SQLite handle lifetime (#122), and cross-layer UI/state hotspots (`src/services/index.ts`, `src/flow/Flow.tsx`, `src/state/session.ts`).

## Requirements

1. As a reader changing phone text size, display size, or accessibility permissions while the app is open, I want the app to stay live with my reading intact instead of showing "Something went wrong", so normal Android activity recreation never interrupts reading (#122).
2. As a reader who force-stops the app in Android Settings and reopens it later, I want my daily reading reminder and any pending future memory-card reminder to be re-registered with Android on that next launch without changing my hour or rebooting, so reminders resume quietly (#125).
3. As a reader whose launch sync fails transiently, or who foregrounds the app or switches translations normally, I want failed launch re-arming to retry on the next foreground without cancelling valid alarms first, and normal foregrounds/switches in the same process not to redundantly reschedule unchanged alarms (#125).
4. As a reader sealing today's reading, I want the screen to respond promptly and open the reading journal without freezing for ~1 s, while keeping seal-flow's choreography (frozen row, held prior cloth, reveal after slide, verse offer, refusal rollback, zero origin flash) and TalkBack/keyboard focus intact (#148).
5. As the owner verifying notification scheduling, DB handle lifetime, and seal timing, I want automated tests (`npm test` + `npm run typecheck`), a fresh `proofreader` on each risky slice, an itemised 10-point emulator checklist, and an independent C4 final audit to pass before release (#122, #125, #148).

Testing decisions: Vitest (`node` environment) with `better-sqlite3` for SQLite and the injectable fake `NotificationsLike` in `test/notify.test.ts`; pure caching helper (`src/log/dbHandle.ts`) testable without importing `expo-sqlite`; `test/ui-contracts.test.ts` pins kept accurate; mandatory itemised emulator checklist on AVD `edition` (`com.sngugi.thread.dev`, synthetic data only) covering config-change recreation, `am force-stop` + `dumpsys alarm`, and before/after `[seal]` timing.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice, `git status --short`, `git log --oneline -5`, and named files. Do not read `plan.html`, other slices, or `../thread-plan_3.html` unless named. Append one bounded `PROGRESS.md` entry (`SNN status | files N | focused result | suite result | types result | gap …`, ≤80 tokens), return at most 150 tokens, and stop.

Budgets: ≤8 files and ≤3 shared hotspots per slice; slice target ≤1,200 tokens (hard limit 2,000, bytes/4). Inspect narrowly and keep test output quiet unless a failure needs expansion. Risky slices (`S01`, `S02`, `S03` — all 🟡) use a fresh read-only `proofreader` instead of `$code-review`; fix HIGH/MEDIUM findings before device checks.

## Standing decisions

- Branch/worktree/PR policy: orchestrator builds on `fix/deep-bugs` in a sibling build worktree (`thread-deep-bugs-build`) branched from `main` after `housekeeping` and `canonical-names` merge; 1 commit per slice (`S01`–`S04`), 1 PR closing `#122`, `#125`, `#148`. Standing authority (owner, 2026-12-20) covers commit, push, PR, merge (`--match-head-commit`), and release tag (with a `What's new` entry) once approved and queued.
- What's new: owner approved (2026-12-29): include a newest-first `What's new` entry in `RELEASES` (`src/whatsNew/index.ts`) keyed by the assigned release tag at S04 — 1–3 plain operational lines, each ≤120 chars, verified by `test/whatsNew.test.ts` (do not reserve a version number before release).
- Hard rules: `events` append-only; migrations additive-only (zero schema migrations in this plan — stop and re-plan if one seems needed); no `Math.random()`; synthetic data only on emulator; never touch release app `com.sngugi.thread`.
- Execution order: serial (`S01 → S02 → S03 → S04`), no parallel waves (S02 depends on S01's singleton `db` for `WeakMap<SqlDb, SharedChain>`; S03 may touch `src/log/expoDb.ts`).
- Cross-slice integration owner: orchestrator (`inline`, S04).

## Evidence summary

Distilled so S01–S04 never depend on untracked `.device/` folders removed by `housekeeping` S03:

- **#122:** `thread-prayer-repeat/.device/prayer-repeat/s02-9-crash-execSync-logcat.txt` (L7376–7405): second font/display change (`2.0/540` → `1.0/420`) ran `Running "main"` in the same JS runtime (`[LeakChecker] Surface with id: 61`), then `NativeDatabase.execSync` rejected with `java.lang.NullPointerException` in `openAppDb → openDb → AppRuntime (useMemo)`. `crash-prepareSync-logcat.txt` (L3283–3364): TalkBack permission activity opened twice, then `NativeDatabase.prepareSync` threw `NullPointerException` in `Flow → current → meta.get`. Native cause: `SQLiteModule.kt:111-114` (`findCachedDatabase` returns same Kotlin `NativeDatabase`), `SharedObjectRegistry.kt:47-95` (second `SharedObjectId` registered; GC of unmounted surface's JS wrapper calls `delete(oldId)` → `NativeDatabase.sharedObjectDidRelease()` → `ref.close()` → `mHybridData.resetNative()` while `isClosed` remains `false`).
- **#125:** `thread-memory-reminders-build/.device/memory-reminders/s05-results.md` (L13–14): after `am force-stop com.sngugi.thread.dev` and cold launch, `SharedPreferencesNotificationsStore` still held 31 `nudge-*` requests while `dumpsys alarm` showed `0` OS alarms; `Notifier` saw all 31 matching and rescheduled none. Native check (`ExpoSchedulingDelegate.kt:60-121`, `NotificationsService.kt:412-436`): same-id `scheduleNotificationAsync` uses `PendingIntent.FLAG_UPDATE_CURRENT` on `expo-notifications://notifications/scheduled/<id>/trigger`, overwriting the store and re-registering `AlarmManager` directly without cancel-first and without duplicating alarms.
- **#148:** `thread-main-check/.device/seal-timing.md` (at `7a67594`, pre-S03–S05): release → journal median `1.00 s` at `8398df1` (Choreographer skipped 30–36 frames, Davey 716 ms) and `1.15 s` at `7a67594` (longest static `1.11–1.43 s`; skipping pick weave changed nothing). `docs/plans/seal-flow/PROGRESS.md` confirms warm `release→slide` stayed `0.99–1.38 s` after S03–S05. Code inspection (`38fdfe0`): unselected `useSession()` in `EditionRoot.tsx:417,624`, un-memoized `ScriptureZone` & `ArrivalZone` with inline callbacks, zero-`await` `set({ sealing: true })` in `session.ts:310`, and deliberate 3–5 frame anti-flash handshake (`Flow.tsx:761` `afterFirstFrame` + `PageSlide.tsx:274-301` `heldStart`).

## Queue fit

Checked 2026-12-29 (pre-handoff recheck) against Build queue (`#84`, `Now: idle — queue empty`, rows 1–20 all `✅ shipped` or `✅ done`) and three unqueued approved handoffs ahead of `deep-bugs`: `1. housekeeping` (`fd094cd`) → `2. canonical-names` (`cf2e009`) → `3. project-kit-sync` (`ee96526`). **Recommended position: after `housekeeping` and `canonical-names` (4th, after `project-kit-sync`, which touches zero One Blue Thread app code).**

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| `housekeeping` (`fd094cd`, unqueued handoff) | Zero app-code overlap (11 docs/rule files + GitHub labels + worktrees/branches; shared `docs/plans/README.md` at post-merge wrap-up). S03 deletes all sibling worktrees except `thread` and its own build worktree (worktree/verify collision + removes untracked `.device/` folders). S01 reconciles workflow rules and adds `group:deep-bug` to `#122/#125/#148`. | Queue after `housekeeping`; `.device/` evidence is distilled above; push `docs/deep-bugs` to `origin` so the plan survives S03 pruning; branch `thread-deep-bugs-build` from `main` after `housekeeping` and `canonical-names` merge. |
| `canonical-names` (`cf2e009`, queued after `housekeeping`) | Mechanical rename of `src/flow/*` → `src/read/*` (`Flow.tsx` → `Read.tsx`, `ScriptureZone.tsx` → `src/read/ScriptureZone.tsx`, `ArrivalZone.tsx` → `src/read/ArrivalZone.tsx`), `test/ui-contracts.test.ts` → `test/uiContracts.test.ts`, `test/brand-voice.test.ts` → `test/brandVoice.test.ts`, and `Orchestrator`/`Checker` → `Foreman`/`Inspector` (S06). | Queue after `canonical-names` merges and apply S01–S03 recipes to the moved `src/read/*` and camelCase test paths (zero behavior conflict). |
| `project-kit-sync` (`ee96526`, queued after `canonical-names`) | Zero One Blue Thread app-code overlap (`#147` only). | Queue cleanly after it (4th). |

No overlap: rows 1–20 on `#84` are already shipped/done.

## Smart Review

Independent read-only audit against `origin/main` (`38fdfe0`), `fd094cd:docs/plans/housekeeping/exec.md`, and native Android sources (2026-12-29):

- **HIGH 1 (#125):** `clearAll()` (`src/notify/notifier.ts:331-354`) must reset `rearmedNudges` and `rearmedCards` inside its queued `finally` block (not only upfront), or an in-flight `runSync`/`runCards` ahead of it on `shared.tail` flips them back to `true`. → Resolved in S02 recipe + race test.
- **HIGH 2 (#148):** Unselected `useSession()` in `src/ui/EditionRoot.tsx:417` and `:624` re-renders the entire app shell (including warm offscreen `LibraryTab`, `MemoryTab`, `PrayTab`, `ThreadTabs`, `SettingsSheet`) on every seal even though its fields (`status`, `book`, `chapter`) don't change. → Resolved in S03 by adding `src/ui/EditionRoot.tsx`, switching both to narrow selectors, and updating `test/ui-contracts.test.ts:1182`.
- **HIGH 3 (#148):** Uncited literal-JSX regex pin in `test/ui-contracts.test.ts:4233` (plus L674–675, L1161, L1182, L1690–1699, L2859, L3360–3393, L3636–3651) collides with memoizing `terms` in `Flow.tsx`. → Resolved in S03 by owning `test/ui-contracts.test.ts` and listing every pin explicitly so invariants remain enforced.
- **HIGH 4 (§ Queue fit):** `housekeeping` S03 removes all sibling worktrees except `thread` and its own build worktree, making "run anytime" unsafe (collision + `.device/` loss). → Resolved by queueing strictly after `housekeeping` and distilling evidence above.
- **MEDIUM 5 (#122):** PRAGMA failure after `SQLite.openDatabaseSync(name)` leaves `NativeDatabase` in `SQLiteModule.cachedDatabases`, re-triggering the duplicate-`SharedObject` NPE on retry. → Resolved in S01 by wrapping PRAGMAs in `try/catch` calling `try { raw.closeSync(); } catch {}` before rethrowing, and adding `db` to the `WeakSet` in `src/services/index.ts` only after `migrate(db)` succeeds.
- **MEDIUM 6 (#125):** `runSync()`'s `off/paused/denied` early return (`src/notify/notifier.ts:398-402`) must explicitly specify `shared.rearmedNudges = true` after clean `cancelAllNudges()`. → Resolved in S02 recipe + unit test.
- **MEDIUM 7 (#148):** `ArrivalZone` (`Flow.tsx:1513-1531`) is un-memoized with 5 inline callbacks, and `session.seal()` (`session.ts:294-379`) has zero `await`s making `set({ sealing: true })` a wasted synchronous Zustand emit. → Resolved in S03 by memoizing `ArrivalZone`, stabilizing callbacks, and replacing intermediate `set({ sealing: true })` with an internal `sealInFlight` guard while keeping `sealing` on `SessionState`.
- **MEDIUM 8 (#148):** `seal-timing.md` baseline is from `7a67594` (pre-S03–S05), and `origin/main` has a deliberate 3–5 frame anti-flash handshake (`Flow.tsx:761` `afterFirstFrame` + `PageSlide.tsx:274-301` `heldStart`). → Resolved in S03 Step 1 by taking a fresh phase-split baseline on current `main` and verifying 0 origin flashes in S03/S04.
- **LOW 9 (#122):** Remount effects (`registerErrorDb`, `bindReviewStore`, `reconcile`, `SharedChain` WeakMap), Reset/Restore (`Updates.reloadAsync()`), and `boundaries`/`ui-contracts` verified clean.
- **LOW 10 (#125):** Native `PendingIntent.FLAG_UPDATE_CURRENT` overwrite, `plan.kind === 'keep'` after Force stop, `onboarded` / `activateReviews` / `cancelToday` / D27 ordering, and existing `notify.test.ts` + `brand-voice.test.ts` verified clean.
- **LOW 11 (#148):** `PRAGMA synchronous = NORMAL` in WAL mode confirmed corruption-safe and durable across Force stop / app crashes (only risk: rollback of very last un-checkpointed commit on hard OS crash/power loss); gated strictly on baseline `db.tx > 50 ms`.

## Slices

Run in order: `S01 → S02 → S03 → S04`.

## S01 — Keep one SQLite handle alive across Android activity recreation (#122)

Depends: none. Worker: `slice-builder-hard`.
🟡 high-effort: native SQLite `SharedObject` lifetime and bootstrap hotspot (`src/services/index.ts`).

Outcome: Android activity recreation (font/display size change, TalkBack permission dialog) remounts `AppRuntime` without creating a second JS handle over the cached `NativeDatabase`, so `execSync`/`prepareSync` never throw `NullPointerException`.
Demo: change font size `2.0` / density `540` → back to `1.0` / `420` 3× → `openDb()` returns the same live `SqlDb` and reading continues without "Something went wrong".
Safety/recovery: failed `openDatabaseSync` or failed PRAGMAs close the native handle (`try { raw.closeSync(); } catch {}`) and never cache it; failed `migrate(db)` is not marked done so `ErrorBoundary.retry()` retries cleanly.

### Files

- `src/log/dbHandle.ts` — NEW — pure, `expo-sqlite`-free helpers: `createCachedDbOpener<T>(open: (name: string) => T): (name?: string) => T` (caches per-name only after `open` succeeds; defaults `name = 'thread.db'`), and `runOncePerHandle<T extends object>(handle: T, fn: (h: T) => void): void` (backed by `WeakSet<object>`, adds only after `fn` succeeds).
- `src/log/expoDb.ts` — MODIFY — wrap `SQLite.openDatabaseSync(name)` + `PRAGMA journal_mode = WAL` + `PRAGMA foreign_keys = ON` in `createCachedDbOpener`; wrap PRAGMAs in `try/catch` calling `try { raw.closeSync(); } catch {}` before rethrowing. Returned `SqlDb` closes over `raw` so the JS `SQLiteDatabase` `SharedObject` stays strongly referenced.
- `src/services/index.ts` — MODIFY — in `openDb()`, run `migrate(db)` via `runOncePerHandle(db, migrate)`.
- `test/dbHandle.test.ts` — NEW — same name returns identical instance and calls `open` once; distinct names open separately; throwing `open` is not cached and retries cleanly; `runOncePerHandle` runs once per handle, retries after throw, and runs again on a new handle.
- `test/ui-contracts.test.ts` — MODIFY — pin `src/log/expoDb.ts` using `createCachedDbOpener` with `closeSync()` on PRAGMA error, and `src/services/index.ts` `openDb()` using `runOncePerHandle`.

### Tests

- `test/dbHandle.test.ts` — pure unit tests covering caching, distinct names, error non-caching, and `runOncePerHandle` retry semantics.
- `test/ui-contracts.test.ts` — source contract pin for `expoDb.ts` and `services/index.ts`.

### Stop inspecting when

- `src/log/expoDb.ts`, `src/services/index.ts`, and the contract pin section of `test/ui-contracts.test.ts` are updated.

### Verify

- `npx vitest run test/dbHandle.test.ts test/ui-contracts.test.ts test/boundaries.test.ts`
- `npm test` and `npm run typecheck` (the gate)
- Fresh `proofreader` review (fix HIGH/MEDIUM).
- Emulator check on AVD `edition` (`com.sngugi.thread.dev`, synthetic data): 3× config-change cycle (`2.0/540` ↔ `1.0/420`) + TalkBack permission flow → zero `NativeDatabase` NPEs.

### Done when

- Gate green, `proofreader` clear, emulator stress clean, edits inside owned files.
- Story #1 satisfied.
- Rollback: revert S01 commit; DB file and schema are untouched.

## S02 — Re-register OS alarms once per process start (#125)

Depends: S01. Worker: `slice-builder-hard`.
🟡 high-effort: protected mechanism (notification scheduling).

Outcome: after Android Force stop + cold launch, all needed future `nudge-*` requests and any future `cards-waiting` request are re-registered with `AlarmManager` once per OS process start without cancelling first and without changing hour or rebooting; later foregrounds/translation switches in the same process skip redundant reschedules.
Demo: 31 `nudge-*` + 1 `cards-waiting` → `am force-stop` → `dumpsys alarm` shows `0` (store still 32) → cold launch → `dumpsys alarm` shows `32` with zero duplicates.
Safety/recovery: never cancel before scheduling; set `rearmedNudges` / `rearmedCards` only after clean completion so transient launch errors retry next foreground; reset both upfront and inside `clearAll()`'s queued `finally` block so races can't leave stale `true` flags.

### Files

- `src/notify/schedule.ts` — MODIFY — add optional `rearm?: boolean` to `SyncPlanInput` (default `false`). When `true`, non-past days with `copy !== null` are always pushed to `plan.schedule` even if `p && matches(p, copy, day.at)`. `day.past` and `copy === null` keep exact existing rules.
- `src/notify/notifier.ts` — MODIFY — add `rearmedNudges: boolean` and `rearmedCards: boolean` (default `false`) to `SharedChain` (`chainFor(db)` WeakMap):
  - `runSync(today)`: pass `rearm: !shared.rearmedNudges` to `planSyncWindow`; never cancel before scheduling; set `shared.rearmedNudges = true` on clean completion AND on the `off/paused/denied` early return after `cancelAllNudges()` + `meta.set(REMINDER_SCHEDULED_HOUR_KEY, '')`. Leave `false` if any schedule throws.
  - `runCards()`: on `off/paused/denied`, `none`, or `keep`, run existing logic and set `shared.rearmedCards = true` on clean completion. On `at`: if `shared.rearmedCards`, keep fast path (`if (pending && (at === plan.at || at === null)) return`); if `!shared.rearmedCards`, call `ensureCardsChannel()` + `scheduleNotificationAsync(...)`, calling `dismissNotificationAsync(CARDS_ID)` ONLY when `!(pending && (at === plan.at || at === null))`, then set `shared.rearmedCards = true` after success.
  - `clearAll()`: reset `shared.rearmedNudges = false; shared.rearmedCards = false;` both upfront and inside the queued `finally` block.
- `test/notify.test.ts` — MODIFY — add pure `planSyncWindow(..., rearm: true)` tests (re-schedules matching future days, skips `day.past`, still cancels `copy === null` and sealed past nudges) and `Notifier` tests: simulated Force stop (fresh `db`, 31 matching `nudge-*` + 1 future `cards-waiting` in `fake.scheduled`) reschedules all 32 without cancelling first or dismissing `cards-waiting`; second `sync()` and second `Notifier` on same `db` (translation switch) schedule 0 extra calls; mid-rearm error leaves alarms intact and retries next `sync()`; `off/paused/denied` launch sets `rearmedNudges = true` and re-enable schedules 31; `plan.kind === 'keep'` cold launch does not reschedule into the past; in-flight `sync()` racing with `clearAll()` resets both flags in `finally`.

### Tests

- `test/notify.test.ts` — fake `NotificationsLike` + `better-sqlite3`, covering every pure and `Notifier` branch above.
- `test/brand-voice.test.ts` — verify notification copy untouched.

### Stop inspecting when

- `schedule.ts`, `notifier.ts`, and `test/notify.test.ts` are updated and existing `notify.test.ts` assertions remain green.

### Verify

- `npx vitest run test/notify.test.ts test/brand-voice.test.ts test/boundaries.test.ts`
- `npm test` and `npm run typecheck` (the gate)
- Fresh `proofreader` review (fix HIGH/MEDIUM).
- Focused emulator smoke on AVD `edition`: `am force-stop` → `dumpsys alarm` 0 → cold launch → `dumpsys alarm` 31/32 (full 10-item checklist runs in S04).

### Done when

- Gate green, `proofreader` clear, smoke check passes, `decisions` table remains empty.
- Stories #2 and #3 satisfied.
- Rollback: revert S02 commit; existing sync and `meta` keys are unchanged.

## S03 — Measure and eliminate the ~1 s seal-moment freeze (#148)

Depends: S01. Worker: `slice-builder-hard`.
🟡 high-effort: performance diagnosis across hot UI/state files (`Flow.tsx`, `session.ts`, `EditionRoot.tsx`) requiring emulator before/after measurement while preserving seal-flow choreography.

Outcome: sealing today's reading feels prompt (target ≤300 ms median or ≥60% drop vs fresh baseline) with zero Davey warnings and zero journal-at-origin flashes, keeping all seal-flow choreography and accessibility contracts intact.
Demo: James 3 warm/cold seal on AVD `edition` → measure before → cut → measure after → record exact breakdown in `PROGRESS.md`.
Safety/recovery: `begin` before `session.seal`, `afterFirstFrame(settle)`, `PageSlide` `heldStart`, refusal rollback, single `notifier.cancelToday(today)`, and `warmPrior` invariants remain intact.

**Measure-first rule:** Before changing behavior, run a 4-run warm + 1 cold baseline on AVD `edition` (James 3, `com.sngugi.thread.dev`, synthetic DB, current `main`) with temporary `[seal]` timestamps separating: (a) `onCommit → handleSeal`, (b) `begin` render, (c) `db.tx`, (d) `session.seal` + post-await renders, (e) `afterFirstFrame` (`Flow.tsx:761`), (f) `result → PageSlide heldStart → first slide frame`, and total release → first slide frame. Record in `PROGRESS.md`. If the dominant bottleneck is outside the owned files below, STOP and re-plan.

### Files

- `src/ui/EditionRoot.tsx` — MODIFY — replace unselected `useSession()` at L417 (`EditionRoot`) and L624 (`EditionShell`) with narrow selectors (`status`, `book`, `chapter` / `status`) so `session.seal()` never re-renders the shell or warm offscreen tabs.
- `src/flow/ScriptureZone.tsx` — MODIFY — wrap in `memo(...)` (preserving `forwardRef`, `collapsable={false}`, `paneFocusable` props).
- `src/flow/ArrivalZone.tsx` — MODIFY — wrap in `memo(...)`.
- `src/flow/Flow.tsx` — MODIFY — stabilize callbacks to `ScriptureZone` (`onLayout`, `onVerseLayout`, `onCancelSelection`) and `ArrivalZone` (`onChapters`, `onSettings`, `onTranslation`, `onReminder`, `onHeadingLayout`) via `useCallback`/refs; memoize `visibleTerms` via `useMemo` gated on `appearance.dictionaryWords`; apply any further sync-work deferral in `Flow.tsx` proved necessary by the baseline. Remove temporary non-`DEBUG_TIMING` logs before committing.
- `src/state/session.ts` — MODIFY — in `seal()`, replace the synchronous intermediate `set({ sealing: true })` (zero-`await` function) with an internal `sealInFlight` re-entrancy guard (`if (s.sealing || sealInFlight) return refuse('busy')`), keeping `sealing: boolean` on `SessionState` for contracts/tests.
- `src/log/expoDb.ts` — MODIFY (conditional: **ONLY if baseline measures `db.tx > 50 ms`**) — add `PRAGMA synchronous = NORMAL` after `PRAGMA journal_mode = WAL`; document durability tradeoff in `PROGRESS.md` and `OUTCOME.md`.
- `test/ui-contracts.test.ts` — MODIFY — update pins at L1182 (`EditionRoot` narrow selector) and L4233 / L1161 (`Flow.tsx` memoized `terms` still gated by `appearance.dictionaryWords`); keep L674–675, L1690–1699, L2859, L3360–3393, L3636–3651 green; add pin for `EditionRoot` narrow `useSession(` selectors and `memo` on `ScriptureZone`/`ArrivalZone`.
- `test/session.test.ts` — MODIFY — assert `session.seal()` emits one state transition on commit (no intermediate `sealing: true` notification), refuses re-entrancy, and keeps `sealing: false` on success/failure.

### Tests

- `test/session.test.ts`, `test/sealPage.test.ts`, `test/ui-contracts.test.ts`, `test/tapestryReplayMemo.test.ts`, `test/heldCloth.test.ts`.

### Stop inspecting when

- Baseline is logged, owned cuts are applied, temporary logs removed, and pins match.

### Verify

- `npx vitest run test/session.test.ts test/sealPage.test.ts test/ui-contracts.test.ts test/tapestryReplayMemo.test.ts test/heldCloth.test.ts`
- `npm test` and `npm run typecheck` (the gate)
- Fresh `proofreader` review (fix HIGH/MEDIUM).
- Re-measure 4 warm + 1 cold seal on AVD `edition`: confirm clear reduction (target ≤300 ms median or ≥60% drop), 0 Davey warnings, 0 journal-at-origin flashes, C01–C07 intact.

### Done when

- Gate green, `proofreader` clear, before/after table recorded in `PROGRESS.md`, no leftover debug logs.
- Story #4 satisfied.
- Rollback: revert S03 commit; no persistence or schema changes.

## S04 — Mandatory device checklist, C4 final audit, and release prep

Depends: S01, S02, S03. Worker: `inline` (with `checker` and fresh read-only final auditor).

Outcome: all three fixes verified end-to-end on AVD `edition` and audited against `plan.html` + `exec.md`, ready to merge via PR and tag as a release with a `What's new` entry.
Demo: 10-item checklist ledger + final audit report + `OUTCOME.md` + `plan.html` redrawn as Built.
Safety/recovery: synthetic data only on `com.sngugi.thread.dev`; never touch release app `com.sngugi.thread`.

### Mandatory itemised device checklist (AVD `edition`, pinned serial, `com.sngugi.thread.dev`)

Record PASS, FAIL, or CANNOT-REPRODUCE for every item:

1. **#122 Config-change stress:** fresh launch → Read & Pray → `font_scale 2.0` + `wm density 540` → return → `1.0` + `420` → repeat 3 cycles total. Zero `NativeDatabase` NPEs, zero "Something went wrong", data/place intact.
2. **#122 System overlay / TalkBack permission flow:** toggle TalkBack on/off twice over the app and resume → browse all tabs → zero SQLite errors/crashes.
3. **#122 Reset & Restore reload sanity:** export synthetic backup → Erase and start over (`Updates.reloadAsync()`) → onboarding → restore backup → Restart now → data restored, zero SQLite errors.
4. **#125 Force stop with daily reminder on:** verify 31 `nudge-*` in expo store and 31 in `dumpsys alarm` → `am force-stop com.sngugi.thread.dev` → verify `dumpsys alarm` is 0 while store has 31 → cold launch (no hour change or reboot) → verify `dumpsys alarm` is back to 31 matching store, zero duplicates.
5. **#125 Force stop with future `cards-waiting`:** rate a card Good (10-min wait) → verify 32 alarms (`cards-waiting` + 31 nudges) → `am force-stop` → verify 0 alarms → cold launch → verify 32 alarms restored, and verify `cards-waiting` delivers silently on `cards-waiting-quiet-v1`.
6. **#125 Normal foreground & translation switch:** Home → return twice + simulated WEB translation switch → zero duplicate alarms, 31/32 intact, `decisions` empty.
7. **#125 Pause / Off / Revoked permission + Force stop + Re-enable:** Pause (0 alarms) → `am force-stop` → cold launch (still 0) → Resume (31/32 return); revoke `POST_NOTIFICATIONS` → launch (0) → grant → foreground (alarms return).
8. **#125 Seal cancellation after Force stop:** after cold launch re-arms 31 alarms, seal today's reading → `nudge-<today>` gone from store and `dumpsys alarm` (or replaced by cards-only if cards ready tonight), remaining 30 intact.
9. **#148 Before/after seal timing & choreography:** 4 warm seals + 1 cold seal on James 3 → record before/after medians, 0 journal-at-origin flashes, C01–C07 intact (frozen row, held prior cloth, reveal after slide, verse offer, Back).
10. **#148 Refusal & accessibility:** forced seal write failure (or error path) shows refusal, unlocks scroll, retryable; TalkBack focus and Tab order on passage and journal match `small-bugs` S03 / `seal-flow` S04 contracts.

### Files

- `src/whatsNew/index.ts` — MODIFY — add newest-first `RELEASES` entry for the assigned release tag (1–3 plain operational lines ≤120 chars covering config-change stability, Force-stop reminder recovery, and faster sealing).
- `docs/plans/deep-bugs/OUTCOME.md` — NEW — commits/PR, checklist results, before/after seal numbers, durability note if `PRAGMA synchronous = NORMAL` was applied, known gaps, disposition.
- `docs/plans/deep-bugs/plan.html` — MODIFY — update cards to `done`, redraw How it works as `Built <date>` with real counts from `PROGRESS.md`.
- `docs/plans/README.md` — MODIFY — mark `deep-bugs` shipped with PR/tag.
- `docs/plans/deep-bugs/PROGRESS.md` — MODIFY — append S04 checklist & audit result.

### Verify

- Independent read-only final auditor reviews full PR diff against `plan.html` + `exec.md`; fix HIGH/MEDIUM gaps before merging.
- `npx vitest run test/whatsNew.test.ts` plus `npm test` and `npm run typecheck` green on PR head commit.
- Merge with `gh pr merge --match-head-commit <sha>` and tag release with its `What's new` entry (never reserve a version number in advance).

### Done when

- 10/10 checklist items resolved (or owner-accepted gap), final audit clear, `OUTCOME.md` written, `plan.html` redrawn as Built, ledger updated.
- Story #5 satisfied.
- Rollback: revert the PR; previous release's DB open, notification sync, and seal render paths resume cleanly.

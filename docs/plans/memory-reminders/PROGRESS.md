# Memory card reminders progress

Format: `SNN status | files N | focused result | suite result | types result | gap …`

## S01

Drift (stack vs plan, read 2026-12-27 at 460aa99):
- `liveCards` lives in `src/memory/reviewStore.ts`; `reviewsInitialised` in `src/memory/importLegacy.ts`.
- `Notifier.chain` is per instance today; S01 moves it to the per-db WeakMap.
- `EditionRoot.restored` now also calls `clearPickReplayMemo()` (tapestry S14); clearAll joins it.
- Flow still owns `notifier.sync(today)` on session load and one `cancelToday` at seal; untouched.
- ReminderSection: Pause/Resume sits in the ±1h row, shown only when the hour is on.
- `NotificationsLike` has no dismiss/presented calls; fake in test/notify.test.ts needs both.
- App.tsx has no notifier work today; foreground listeners exist only for reviews retry and the day watch.
- notify/cards.ts, reminder/index.ts, notify/notifier.ts (WeakMap chain, syncCards, clearAll), services, nativeEnv done.
- test/notify.test.ts S01 cases green (+ two journey fakes gain the new methods).
- test/reminder.test.ts: cards default/round trip/emit green.
- App.tsx epoch+foreground sync effect; EditionRoot restored → clearAll done.
- ReminderSection: cards switch + hint, permission on enable, Pause/Resume when either is on.
- Drift: memory-one-tap is not in this stack, so its add/undo epoch tests are not written (Queue fit row).
Decisions (for review):
- D1 `NotificationsLike` also gains `getPresentedNotificationsAsync`, so `clearAll` dismisses only shown `nudge-*`/`cards-waiting` by id.
- D2 `sync()` coalesces queued, not-started runs per `today` (as `syncCards` does); runs read state when they execute.
- D3 In `sync()` a short-wait failure is held, the daily run still goes, then the error is rethrown.
- D4 App.tsx watches `epoch` by `useMemoryEpoch.subscribe`, not a selector, so a rating doesn't re-render the root.
- D5 `restored` logs a `clearAll` rejection (adds the `logError` import): two lines, not one.
- D6 Pause/Resume moves out of the ±1h row into its own row below both switches; "Reminders are paused." moves with it.
- D7 `at` dismisses `cards-waiting` whenever it reschedules; off/paused/denied only cancel (plan wording).
- D8 Two journey test fakes gained the two new no-op methods.
S01 built | files 15 | focused 241 pass | suite not run (brief) | types pass | boundaries+brand-voice pass | gap device S05
S01 review round 1 (orchestrator):
- R1 `clearAll` forgets the scheduled hour at once and in `finally`; RestoredLock's Restart is `busy` until it settles; failure logged. Test: restore + failed clear + reload → only new-hour nudges.
- R2 planCards paused/buried rows; graduated case named.
- R3 Flow.tsx and services catch `sync()` rejections; new `logErrorOncePerLaunch` (src/errors) used there and in App.tsx; pinned in test/errors.test.ts. Departure: Flow.tsx touched (plan said leave it alone) at the orchestrator's request.
- R4 An unreadable pending trigger is kept (at and keep); pinned.
- R5 `clearPickReplayMemo(); dispatch(restored)` adjacent again.
- Orchestrator: S01 touches Flow.tsx (one-line catch on notifier.sync) despite the plan's leave-alone note; accepted, behaviour unchanged.

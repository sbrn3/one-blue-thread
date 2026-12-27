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

## S02

Drift: no `setNotificationHandler` existed (in-app notifications never showed); Settings state lives inside Knot (EditionRoot only knew `settingsRequest`); the review's exit is Memory's own Back (`memoryBack`: `store.exit()` + overview); panes are SlideSections (display:none at rest), which changes nothing for routing.
Decisions (for review):
- D9 Pure `routeStep(nav, target, settingsShown)` in `navigation.ts` (drop · settings · review · done · tab); EditionRoot steps one `{tab, n}` target on every nav/Settings change. Tested as a reducer loop in `test/navigation.test.ts`.
- D10 Knot gains `closeRequest` (counter, refused while dirty, no prompt) and `onShownChange` (true on open, false in `closed()`, after the window has gone, as change-book's hand-off).
- D11 A focused review is left by calling `memoryBack` (the review's own exit); the route then switches once `review` clears. Memory during its own review = `done`.
- D12 Settings showing closes first even when the target is the selected tab, so the tab shows.
- D13 The hook clears at once only for a tap that routes nowhere; a routed tab is cleared by the root's `settle()` after drop/done/tab. Handled once per `identifier@date` (cold start can arrive by both paths).
- D14 "Memory visible" (handler) = Memory selected, unlocked, Settings gone, app active. `dismissCards()` runs when Memory is selected and on each return to active.
- D15 `shouldPlaySound: false` per plan, but expo's docs say Android then shows no heads-up (list only). S05 item 5: if no banner drops down, set it true.
Device-only for S05: cold-start tap (getLastNotificationResponse timing), tap in background, banner vs Memory on screen (item 5, D15), tap over Settings with an unsaved entry (waits until closed), tap during a review (review saved, Read shows), What's new popup still over the routed tab (unchanged).
S02 built | files 9 | focused 296 pass | suite 2061 pass | types pass | gap device S05 (cold start, banner sound D15)
S02 review round 1 (orchestrator):
- D16 OPEN, owner's call. No source-backed silent heads-up in the app. `ExpoNotificationBuilder.applySoundsAndVibrations` calls `setSilent(true)` only when the behaviour's `shouldPlaySound` is false (that flag also gates vibration), and setSilent stops the heads-up. With `shouldPlaySound: true`, content `sound: false` turns off only the pre-O sound calls; on Android O+ sound comes from the channel (`BaseNotificationBuilder`: the trigger's channel, else the fallback channel, created with sound and vibration). So the same notification can't be silent in the app and still sound outside it. The choices are: (a) a banner with the channel's sound in the app; (b) a new silent channel for `cards-waiting`, which makes it silent outside the app too; (c) keep the list only in the app (what the code does now, and it breaks story 5's banner). Code unchanged: `shouldPlaySound: false`.
- D17 (R2) The orchestrator suggested a date check against this run's start, but a JS run starting after the notification's `date` (delivery) would drop every tap from a closed app (story 6). Done instead: the handed-over `identifier@date` is kept in meta `notification_tap_handled` and checked by pure `tapDecision`, so an Android replay after `reloadAsync` is skipped and a real cold-start tap still routes. Pinned in notify and ui-contracts.
- D18 (R3) Knot's `onCloseRefused` fires when a close request meets a dirty page; EditionRoot drops the target and settles its key. Pinned.
- D19 (R4) `settle(key)` clears only when the last response is that key. `memoryVisible` left as it is (LOW 4, accepted).
- Orchestrator: D16 (silent in-app banner impossible via expo on Android O+) is open for the owner; committed with the list-only behaviour meanwhile.

## S03

Drift: MemoryTab/RecallZone had no notifier or reminder; RecallZone's IdleState and MemoryHome's hero each hold their own Learning break; Settings' denied check (S01) reads `permissionStatus()`, which on Android 13+ reports `denied` before any ask.
Decisions (for review):
- D20 `cardsOffer(permission, refused)` (pure, cards.ts) + `Notifier.permissionOffer()`: askable decides, not status, so a fresh Android 13 install shows the button, not the denied words. A refusal keeps the words for the visit (asks once).
- D21 One `cardsOffer` object flows EditionRoot → MemoryTab → MemoryHome / RecallZone (optional prop there); plus `onNotifyError` (logErrorOncePerLaunch) so a failed sync after a grant is logged and shows no confirmation.
- D22 Placement: after "Review it early" in the hero; after the note in the reviewer. Words take each host's note style; no new tokens.
- D23 The foreground re-check is skipped while the phone's dialog is up (its return is not a re-check); a confirmed "You'll get a notification." stays through later re-checks.
- D24 (fixes the S01 risk) ReminderSection's on-open check uses `permissionOffer()`: "Reminders are off in your phone's settings." shows only when the phone can no longer ask; a never-asked Android 13+ install shows nothing (as before S01) and the switch asks. After a refusal from a switch the words still show (unchanged). Pinned in ui-contracts; `cardsOffer` cases in notify. S05: fresh install, Settings → Reminder shows no denied words.
- D16 RESOLVED, owner 2026-12-27, option (b): `cards-waiting` posts on its own channel `cards-waiting-quiet-v1` (importance HIGH, `sound: null`, `enableVibrate: false`), created by the notifier before its first schedule (once per notifier, retried after a failure; a failure schedules nothing rather than fall back to the sounding channel). No channel existed before: the daily reminder used expo's fallback channel and still does. The in-app handler now returns `shouldPlaySound: true` for a shown short wait (`inAppBehavior`). Sources, expo-notifications 57.0.17: `ExpoNotificationBuilder.kt` 163-166 (`setSilent(true)` only when neither sound nor vibration is allowed), 167 (O+ sound/vibration come from the channel), 231-236 and 248-255 (`shouldPlaySound` gates both; content must allow sound); `ArgumentsNotificationContentBuilder.java` 78-85 (no `sound` key → default sound allowed, so no setSilent); `BaseNotificationBuilder.kt` 61-77 (the trigger's `channelId`, else the fallback); `AndroidXNotificationsChannelManager.java` 125-129, 136-137, 155-162 (`sound: null` → no sound; `enableVibrate`).
Device-only for S05: fresh Android 13+ install shows "Tell me when it's ready" (not the denied words) on both Learning breaks; the dialog asks once; allow → "You'll get a notification." and one alarm; deny → the plain words, reviewing unchanged; turning it on in the phone's settings and returning shows the confirmation; TalkBack reads the button and words; largest text unclipped. D16: heads-up banner, no sound, in and out of the app (and no vibration); daily reminder sound and behaviour unchanged.
S03 built | files 13 | focused 257 pass | suite 2071 pass | types pass | gap device S05
S03 review round 1 (orchestrator, after 39f611b):
- D25 (fixes D24's regression) `permission()` writes meta `notification_permission_asked = '1'` just before it shows the phone's dialog (Settings or CardsOffer). Pure `remindersOff(permission, asked)`: granted → no note; otherwise the note unless never asked and still askable. ReminderSection's on-open check uses `notifier.remindersOff()`. Pinned: never asked, asked-then-denied with canAskAgain true, no dialog → not recorded.
- D26 Before Android O the channel is ignored, so the cards content adds `sound: false, vibrate: [0, 0]` (`CARDS_QUIET`); the daily reminder's content is unchanged. `sound: false` alone isn't enough: with no vibration as well, expo calls setSilent(true) on every version, and that stops the heads-up on O+ too. Sources, expo-notifications 57.0.17: `ArgumentsNotificationContentBuilder.java` 50-60 (sound false → `setSound(getSound())` = null; vibrate list → `setVibrationPattern`), 78-85, 105-122; `MapArguments.java` 35-41, 62-68 (getBoolean/getString of other types → default); `NotificationContent.java` 333-349; `ExpoNotificationBuilder.kt` 159-166 (setSilent only when neither sound nor vibration), 167-190 (pre-O only: no setSound/defaults; `setVibrate([0,0])`), 231-256 (sound needs content sound → false; vibration needs a pattern → true). On O+ the content sound/vibrate calls are skipped (167) and the channel decides. Pinned in notify.
- LOWs left: CardsOffer's `refused` ref is per instance (a remount offers the button again; Android still allows a second ask); a dev-only `cards-waiting` pending from before the channel keeps the fallback channel until it is next rescheduled.
- S05 adds: API 24/25 image if available (heads-up in the app, no sound, no vibration); Android 13+ deny once → leave → reopen Settings: "Reminders are off…" shows.

## S04

Drift: copy in schedule.ts would escape the voice test (Smart Review #12), so the test and inventory now cover it; Flow's seal call was a bare `void`, and S04's re-plan can reject.
Decisions (for review):
- D27 (inverted in review round 1) Short wait vs daily: the plan is silent. The short wait always fires. A daily reminder due 0–10 min (`DAILY_COVERS_MS`) after the pending `cards-waiting` alarm is planned with cardsReady = false, so it says "You haven't read today yet." or nothing. Pure `cardsJustAnnounced(cardsAt, dailyAt)`. runSync takes `cardsAt` from its one pending read, after sync() has just planned the short wait: none if it failed to schedule, and the cards wording returns once it is cancelled. Compared by instant, so hour 4 matches a 3:55 AM card to that morning's reminder. Why inverted: the first rule had the short wait stand aside, but it is the only kind that shows a banner in the app (story 5), so a reader in the app got nothing.
- D28 Tap targets as plan.html: cards-only → `open: 'memory'`; both unread rows → `'read'`. No route change needed (S02's routeFor).
- D29 Flow's one `cancelToday(today)` gains `.catch(logErrorOncePerLaunch …'notification seal cancel failed')`; ui-contracts pins it.
- D30 A pending nudge whose time can't be read is judged on words and route only (as R4).
- D31 cancelToday runs the chain's re-plan even if a cancel failed (the re-plan replaces or cancels a wrong one), then rethrows.
- D32 MoreSection: Off (both off) · Paused (either on, paused) · Cards only · hour.
- D33 Past-hour today keeps a late "You haven't read…" while unread, even with older words.
Device-only for S05: item 9 rows with tap targets; seal with a ready card at the hour → "Your memory cards are ready." → Memory; upgrade replaces each pending nudge once (item 1); D27: card ready 5 min before the hour → the short wait (banner in the app) and, at the hour, "You haven't read today yet." or nothing; Settings sentence wraps at largest text; "Cards only" row.
Risk: new (unintroduced) cards are always `ready`, so a reader with unlearned passages gets the combined/cards-only text daily.
S04 built | files 13 | focused 302 pass | suite 2090 pass (round 1: notify 73, suite 2093) | types pass | gap device S05
S04 review round 1: D27 inverted (above). LOWs left as notes:
- Old `nudge-*` pending for dates outside today+30 (say, after a clock change) are not swept unless the hour changes.
- cancelToday's chain step calls runSync directly, not sync(today): it skips the short wait and the coalescing. The short wait is unchanged by a seal.
- A short wait already delivered (no longer pending) no longer counts: a sync between delivery and the hour gives the daily reminder its cards wording back, so two can arrive minutes apart. The daily reminder stays silent while the app is open.

## S05 device-check fixes

- D34 (item 13 FAIL) Both reminder switches were 46 × 27 dp; the row had minHeight 44 but took no touch. Now a local `SwitchRow` in ReminderSection: the whole row is one `Pressable` (role switch, label, `checked`, the existing hint on "When cards are ready"; pane-focusable like `RuledRow`), pressing anywhere toggles it, pressed tint is the palette's `soft`. The inner `Switch` only draws: wrapped `pointerEvents="none"` + hidden from accessibility, no handler or label of its own, so TalkBack hears one element and a tap can't toggle twice. `styles.switchRow` keeps `minHeight: tokens.control.minTarget` with no fixed height, so it grows with the label at any font scale. Settings had no switch-row pattern (BackupSection's encryption Switch is bare: same shortfall, outside this plan). Pinned in ui-contracts. The visible hint text under the cards row still repeats the hint TalkBack reads (unchanged, as asked). Device recheck: row bounds ≥ 44 dp at font 1.0 and 2.0; TalkBack reads "When cards are ready, switch, off/on" once.
- D35 (item 7 note, 1 of 3) CANNOT-REPRODUCE in code; no fix. The checker's guess (`{type:'dirty', dirty:false}` between the ask and Discard) can't produce what was seen: that action also sets `confirm: null`, and the sheet shows the prompt only while `guard.confirming && dirty`, so the prompt would have vanished and there'd have been no Discard to press. Nothing on a theme or clock change dispatches: Appearance's foreground `setHour` only re-renders; `draftGuard` is memoised on `nav.confirm` only; HeadnoteSheet's dirty effect depends on its own draft text, `visible` and `recordKey`, none of which a light change touches; the `day` action keeps `held` (and 11:05 → 21:00 on the 27th is the same logical day anyway); the route-target effect steps once and clears. The only reducer path that keeps the prompt up but loses the tab is a second ask while it shows: Close or a backdrop tap (`leave` → `guard.ask` → `back` while dirty) sets `held: null`, and Discard then just closes the sheet on Read. That is the designed meaning of Back (the reader's latest ask was "close the sheet"), so not a bug; a stray tap could hit the backdrop if the sheet moved between `ui.mjs find` and `tap` as the keyboard settled on return, but that is unverified. Left for S05 recheck: repeat run 1 (draft, background, +10 h jump, shade tap → Discard) with a screen recording to see whether a second tap lands.
- D36 (recheck LOW, keyboard), accepted, no change: after each switch row the inner native Switch is a silent keyboard Tab stop (hidden from accessibility, still focusable; Enter/Space do nothing there). RN 0.86's `focusable={false}` has no effect on the Android Switch, and replacing it with a hand-drawn switch was judged too large and visually unverified for a keyboard-only LOW; the builder's drawn version was reverted by the orchestrator. Follow-up with #126.

## S05 device results

Evidence: `.device/memory-reminders/s05-results.md` (at a88c605) and `s05-recheck.md` (at 6c84749), AVD `edition` API 34, dev app, synthetic data only.
- Checklist: 12/13 PASS on the first run. Item 13 FAILED on target size (both switches 46 × 27 dp); fixed by D34 and rechecked PASS (rows 44 dp at font 1.0 and 2.0, one toggle from anywhere on the row, TalkBack reads one element per row with label, state and hint). The recheck's keyboard dead stop is D36.
- Item 2 lateness (10-minute Good, three runs): 4 m 07 s · 7 m 32 s · 7 m 29 s; Android batches the inexact alarm to the end of its window. One notification each.
- Item 7: asks before leaving a headnote draft 3/3; the tab followed Discard 2/3 on the first run. D35: 3/3 on the recheck with screen recordings, no second tap seen; no code change.
- D16 / D26: the quiet channel (importance HIGH, no sound, no vibration) and the heads-up banner PASS on API 34. API 24/25 (pre-O, D26): CANNOT-REPRODUCE, no image installed.
- D27: a card due 5 minutes before the hour gives the short wait and a daily reminder without the cards wording. PASS.
- Left for the owner's phone: a real NIV/ESV switch (needs the key; item 12 simulated it), the TalkBack read-through by touch (the emulator doesn't take injected TalkBack gestures), vibration (not observable on the emulator), real alarm lateness on the Moto.
- Follow-ups filed: #125 (Settings → Force stop drops every alarm while expo's store keeps them, so nothing is re-registered until reboot or an hour change; also on main), #126 (BackupSection's "Encrypt backups" switch: 46.5 × 27 dp and no accessible name; outside this plan).

S05 built | files 9 | focused ui-contracts 200 pass | suite 2094 pass | types pass | gap owner phone (above)

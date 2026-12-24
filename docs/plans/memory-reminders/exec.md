# Execute Memory card reminders

Grade: **C4** — protected mechanism: notification scheduling. Otherwise moderate: about
17 files, 5 slices, no schema change, no new package, no new Android permission.

Issue: #118. Grill: owner, 2026-12-25. Approved by the owner 2026-12-25; open decisions: none. Build queue position: last (owner).

## Requirements

The problem, in the owner's words: "I do the memory cards but they are due again in a few
minutes and I forget about them."

1. As a reader who leaves Memory while cards are on a short wait (1 or 10 minutes), I want
   one notification when they're ready, so that I finish learning them.
2. As a reader with several cards waiting, I want one notification for the group, once the
   last is ready, so that I'm not pinged card by card.
3. As a reader who finishes, pauses, buries or deletes the waiting cards first, I want no
   notification, so that it's never wrong.
4. As a reader who ignores it, I want no repeat; the daily reminder picks the cards up.
5. As a reader with Memory on screen, I want no banner; elsewhere in the app I want it.
6. As a reader, I want a tap to open Memory when the notification is only about cards, and
   Read when it mentions reading, from a closed app too.
7. As a reader, I want my daily reminder to cover ready cards at the hour I already chose:

   | Day at that hour | Body |
   | --- | --- |
   | Unread, no cards ready | "You haven't read today yet." |
   | Unread, cards ready | "You haven't read today yet, and memory cards are ready." |
   | Read, cards ready | "Your memory cards are ready." |
   | Read, no cards ready | none |

8. As a private reader, I want no passage, reference or count on the lock screen.
9. As a reader, I want a "When cards are ready" switch in Settings → Reminder, on unless I
   turn it off; it governs the short waits only.
10. As a reader who hasn't allowed notifications, I want a "Tell me when it's ready" button
    on the Learning break screen that asks once, and plain words if the phone refuses.
11. As a reader, I want Pause to silence both kinds, and Resume to bring both back.
12. As a reader upgrading, restoring a backup or erasing everything, I want no stale or
    duplicate notification, and my existing hour kept.
13. As a TalkBack or large-text reader, I want the new switch and button labelled, at least
    `tokens.control.minTarget`, and unclipped.

Edge cases: the 4 AM day boundary (hours 0–3 belong to the day before); a card due on a
later day makes every later unread day's text the combined one until it's reviewed; Memory
not yet activated counts as no cards; offline changes nothing. Accepted: Android may deliver
late (owner, 2026-12-25: exact timing isn't important).

**Testing decisions.** `test/notify.test.ts` with its expo-notifications fake (extend with
`dismissNotificationAsync`), `test/reminder.test.ts`, better-sqlite3 through `openTestDb`,
injected clock, synthetic cards built like those in `test/reviewStore.test.ts`. UI wiring is
pinned as source contracts in `test/ui-contracts.test.ts`. `test/brand-voice.test.ts` with
`docs/brand-voice-inventory.json`, `test/appearancePalette.test.ts` and
`test/boundaries.test.ts` stay green. Only a device shows delivery, lateness, taps from a
closed app and the permission dialog: S05.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice,
`git status --short`, `git log --oneline -5` and named files. Append one `PROGRESS.md` entry
of at most 80 tokens, return at most 150 tokens, and stop. At most about 8 files per slice,
at most 3 of them hotspots. TDD per seam. The orchestrator owns diff review, gate, commits.

## Standing decisions

- Branch `feat/memory-reminders` from then-current `main`, own worktree, one PR. Standing
  authority (AGENTS.md → Orchestration) covers commit, push, PR, merge and tag.
- `events` untouched; no migration; no `Math.random()`. New state is one `meta` key,
  `cards_reminder` (`'0'` off; anything else, or absent, on).
- No `SCHEDULE_EXACT_ALARM` or `USE_EXACT_ALARM`; don't add one if S05 finds delivery late.
- Two notification kinds only: `nudge-<date>` (daily) and the single id `cards-waiting`.
- One owner of scheduling: every schedule, cancel and dismiss goes through `Notifier`'s
  serialized chain, except the seal's immediate cancel (S04) and erase (`nativeEnv.ts`).
  `createServices` builds a new `Notifier` on a translation switch, so the chain is shared
  per database (`WeakMap<SqlDb, …>` in `notifier.ts`), not per instance.
- One trigger for card changes: `useMemoryEpoch`'s `epoch`, watched in `App.tsx`. Review
  commits, Memory edits, passages added from Read and the 4 AM change all bump it.
  `reviews.subscribe` alone misses passages added from Read.
- Scheduling with an identifier already pending replaces it (expo-notifications 57.0.17,
  Android), so replace by scheduling; never cancel first, which loses it if scheduling fails.
- Every new notification carries `data: { open: 'read' | 'memory' }` and no card data.
- Design: extends the existing Settings and Learning break grammar with existing
  controls, so no new mockup.
- Neighbours: seal-flow, save-merge and page-transitions touch `Flow.tsx`,
  `MemoryModal.tsx` or `EditionRoot.tsx`. This plan leaves `Flow.tsx` alone and keeps
  `notifier.cancelToday(today)` as the seal's one call. Re-read merged sources first.

## Queue fit

Checked 2026-12-25 against the Build queue (#84). Recommended position: last (after
prayer-repeat), so the screens it shares have settled. Earliest sensible: after change-book.

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| tapestry-art | `EditionRoot.tsx`, `navigation.ts` | Ships first; re-read both |
| save-merge | `MemoryModal.tsx`, `App.tsx` boot order | Re-read; keep `moveLaterToBookmarks` before `activateReviews()` |
| page-transitions | `EditionRoot`, `Knot`, `MemoryModal` page motion | A tap uses the shipped tab motion and Settings close |
| change-book | `openShelf`: closes Settings, then selects a tab | S02 reuses that mechanism instead of a second one |
| seal-flow | `Flow.handleSeal`, `badge`, new settings row | Relies on its single `cancelToday` call staying; S04 changes only what that call does |
| memory-one-tap | New way to add, and undo, a card | S01 confirms both bump `memoryEpoch`; add them to its tests |

No overlap: app-icon, prayer-repeat (no notification or shared-screen change).

## Smart Review

Independent read-only review, 2026-12-25, against source and expo-notifications 57.0.17.

| # | Rating | Finding | Resolution |
| --- | --- | --- | --- |
| 1 | HIGH | Allowing notifications from Learning break scheduled nothing | S03 awaits `sync()` before confirming; S01 also syncs on foreground |
| 2 | HIGH | Restore kept old alarms, and could keep them at the wrong hour (an existing fault) | S01 `clearAll()` on restore; S04 also compares the trigger time |
| 3 | HIGH | Passages added from Read never reached the notifier | S01 watches `epoch` in `App.tsx` |
| 4 | HIGH | The seal's cancel could wait behind other work | S04 keeps the immediate cancel, then syncs; one pending read per run |
| 5 | MED | `keep` could preserve a wrong future alarm | S01 keeps only an alarm already due |
| 6 | MED | Taps lost during a review, or hidden under Settings | S02 defines both |
| 7 | MED | Erase left delivered notifications | S01 dismisses them |
| 8 | MED | Two chains after a translation switch | Chain shared per database |
| 9 | LOW | A delivered notification could go stale | S01 dismisses on `at` too |
| 10 | LOW | S02 too large | Split into S02 and S03 |
| 11 | LOW | A restart after the due time drops the alarm | Accepted; the daily reminder covers it. S05 item 11 |
| 12 | LOW | New copy escaped the voice test | Copy lives in `notifier.ts` |

## Slices

Run in order: S01 → S02 → S03 → S04 → S05.

## S01 — Be told when a short wait ends

Depends: none. Worker: slice-builder-hard. 🟡 high-effort: protected mechanism.

Outcome: a reader who has allowed notifications gets one when their waiting cards are
ready, and can turn it off. Demo: rate a synthetic card Good → leave the app → one
notification → turn the switch off → none.
Safety/recovery: a failed schedule never blocks a rating; the next sync repairs it.

### Files

- `src/notify/cards.ts` — NEW, pure. `CARDS_ID = 'cards-waiting'` and
  `planCards(rows, clock): { kind: 'at', at } | { kind: 'keep' } | { kind: 'none' }`, using
  `cardKind`/`eligibility` from `src/memory/queue.ts`:
  - any `waiting` → `at` the latest waiting `due_ms`;
  - none waiting but a learning card is `ready` → `keep`: an alarm Android is delivering late
    may still be pending;
  - otherwise → `none`.
- `src/reminder/index.ts` — MODIFY. `cards(): boolean`, `setCards(on)`, `cards` in
  `ReminderState`; same emit path.
- `src/notify/notifier.ts` — MODIFY. `CARDS_COPY` (title `DISPLAY_NAME`, body "Your memory
  cards are ready."). Constructor takes `cards: () => ReviewCardRow[]`, default `() => []`.
  `syncCards()` on the shared chain, overlapping calls coalesced to one trailing run:
  - off, paused or no permission → cancel;
  - `at` → schedule unless the pending `trigger.value` matches; dismiss a delivered one;
  - `keep` → leave a pending alarm whose `trigger.value <= now`; cancel a future one;
  - `none` → cancel and dismiss.
  `sync()` runs `syncCards` first. `clearAll()` cancels and dismisses both kinds and clears
  `REMINDER_SCHEDULED_HOUR_KEY`. `NotificationsLike` gains `dismissNotificationAsync`.
  Sweeps of `nudge-*` never touch `CARDS_ID`.
- `src/services/index.ts` — MODIFY (hotspot). Pass
  `() => (reviewsInitialised(db) ? liveCards(db) : [])`.
- `App.tsx` — MODIFY (hotspot). One effect: on `epoch` change and on foreground, once
  onboarded, `notifier.sync()` with rejections sent to `logError`.
- `src/ui/EditionRoot.tsx` — MODIFY (hotspot), one line: `restored` also calls
  `notifier.clearAll()`. The reload after a restore plans afresh.
- `src/reset/nativeEnv.ts` — MODIFY. `cancelAllNotifications` also calls
  `dismissAllNotificationsAsync()`.
- `src/knot/ReminderSection.tsx` — MODIFY. Second switch "When cards are ready"; hint "Once,
  when cards on a short wait are ready." Turning on asks permission as the first switch does.
  Pause/Resume shows when either switch is on.

### Tests

- `test/notify.test.ts` — one card; group at the latest; moved later by a new rating; `keep`
  leaves an overdue pending alarm but cancels a future one (card A ready, waiting B deleted);
  two `Notifier`s on one db stay serialized; `clearAll`; re-rating dismisses a delivered one; finished/paused/buried/deleted cancels; off, paused and
  denied cancel; `nudge-*` untouched; no card data in the request; rapid ratings leave one.
- `test/reminder.test.ts` — default on, round trip, emits.
- `test/ui-contracts.test.ts` — switch, label, permission path, the `App.tsx`
  trigger, restore and erase wiring.

### Verify / Done when

- `npx vitest run test/notify.test.ts test/reminder.test.ts test/ui-contracts.test.ts`, then
  the gate. Stories 1–4, 8, 9, 11, 12. Rollback: revert the commit; an orphaned
  `cards-waiting` fires at most once.

## S02 — Tap it and land in Memory

Depends: S01. Worker: slice-builder-hard. 🟡 high-effort: cold-start routing.

Outcome: a tap opens the right tab, and Memory on screen stays quiet.
Demo: close the app → tap the notification → Memory opens.
Safety/recovery: a response is held until it has been routed or refused, then cleared, so no
tap is lost and a later launch doesn't jump to Memory.

### Files

- `src/notify/cards.ts` — MODIFY. Pure `routeFor(data): Tab | null` (unknown or missing →
  null, which covers pending notifications from older versions) and
  `showInApp(id, memoryVisible)`: true only for `CARDS_ID` with Memory not visible, so the
  daily reminder stays silent in the app as it is now.
- `src/ui/useNotificationRoutes.ts` — NEW. `setNotificationHandler` using `showInApp`
  (banner and list, no sound or badge); `getLastNotificationResponse()` on mount plus
  `addNotificationResponseReceivedListener`; default action only; hands the tab to the root, then
  `clearLastNotificationResponse()`. Cleans up on unmount.
- `src/ui/EditionRoot.tsx` — MODIFY (hotspot). Use the hook and hold one pending target:
  - already the selected tab → nothing (a second `tab` press would reset it);
  - unsaved draft → the existing `tab` guard asks;
  - focused review and target Read → leave the review as its own exit does, then switch
    (the reducer ignores `tab` while a review is open);
  - Settings open → close it, then switch; if it holds an unsaved entry, wait until it closes;
  - `nav.locked` → drop it.
  Memory selected and the app active → `notifier.dismissCards()`.
- `src/knot/Knot.tsx` — MODIFY (hotspot). Accept a close request, refused while dirty.
- `src/notify/notifier.ts` — MODIFY. `dismissCards()` on the chain.

### Tests

- `test/notify.test.ts` — `routeFor`, `showInApp`, `dismissCards`.
- `test/navigation.test.ts` or the closest existing reducer test — a routed tab over a draft
  asks before leaving; Read from a focused review.
- `test/ui-contracts.test.ts` — hook wiring, handled once, no route while locked.

### Verify / Done when

- Focused tests, then the gate. Stories 5, 6. Rollback: revert; taps open the app as they do
  today.

## S03 — Say yes from the Learning break

Depends: S01. Worker: slice-builder.

Outcome: a reader who hasn't allowed notifications can do so at the moment it helps.
Demo: fresh data → rate a card Good → "Tell me when it's ready" → allow → leave → notified.
Safety/recovery: a refusal changes nothing about reviewing.

### Files

- `src/ui/CardsOffer.tsx` — NEW. Shown when `reminder.cards()` and not paused.
  - Not granted: "Tell me when it's ready" (`ActionButton`, reversed), which calls
    `notifier.permission()`.
  - Granted: await `notifier.sync()`, then show "You'll get a notification."
  - Denied: "Reminders are off in your phone's settings."
  Re-checks the permission on foreground.
- `src/knot/MemoryModal.tsx` — MODIFY. Show it in the Learning break hero.
- `src/flow/RecallZone.tsx` — MODIFY. Show it in `IdleState`'s Learning break.
- `src/ui/EditionRoot.tsx` — MODIFY (hotspot). Pass `notifier` and `reminder` to `MemoryTab`,
  which passes them on; neither screen receives them today.
- `docs/brand-voice-inventory.json` — MODIFY. Classify the new file.

### Tests

- `test/notify.test.ts` — undetermined, then granted, then `sync()` leaves one alarm.
- `test/ui-contracts.test.ts` — sync awaited before the confirmation; the denied words.

### Verify / Done when

- Focused tests, then the gate. Stories 10, 13. Rollback: revert; Settings still asks.

## S04 — The daily reminder covers cards

Depends: S01, S02. Worker: slice-builder-hard. 🟡 high-effort: protected mechanism.

Outcome: at the chosen hour, one notification tells the truth about reading and cards.
Demo: seal with a card due → at the hour, "Your memory cards are ready." → tap → Memory.
Safety/recovery: sealing cancels today's reminder at once, off the chain as now, and only then
plans the cards-only one, so a failure leaves silence, never a false "You haven't read".

### Files

- `src/notify/schedule.ts` — MODIFY. `planSyncWindow` takes, per day, `sealed` and
  `cardsReady`, plus the pending body, route and `trigger.value`, and returns what to cancel and schedule.
  `nudgeCopy(sealed, cardsReady)` returns the four outcomes of story 7. A matching pending
  request is left alone; a different body, route or time is replaced, which upgrades requests
  pending from older versions. Today past its hour: never schedule; cancel only when the
  outcome is none or `sealed` makes the pending text false.
- `src/notify/notifier.ts` — MODIFY. `cardsReady` for a day = any card `eligibility(row,
  { now: triggerFor(date, hour), day: date }) === 'ready'`. `cancelToday(today)` cancels
  `nudge-<today>` immediately, then on the chain cancels it again (a running sync may have
  just added it) and runs `sync(today)`. Read pending requests once per run, not once per day.
- `src/knot/ReminderSection.tsx` — MODIFY. Label "Daily reminder"; sentence "At 8 PM, remind
  me if I haven't read or cards are ready."
- `src/knot/MoreSection.tsx` — MODIFY (hotspot). Row detail with no hour but cards on:
  "Cards only".

### Tests

- `test/notify.test.ts` — the four outcomes; a card due on day 5 changes days 5–30 only; a
  review changes them back; seal with and without cards; seal during a
  running sync; same hour key but a wrong pending time is corrected; hour 2; late pending reminder after
  a seal; old-version pending replaced once; 31 at most, no duplicates; `decisions` empty.
- `test/ui-contracts.test.ts` — update the ReminderSection wording and the `NetScreen` proof
  (`/Remind me if I haven/`), and keep the seal contract.

### Verify / Done when

- Focused tests, then the gate. Stories 4, 6, 7, 11, 12. Rollback: revert; the next sync
  restores the old text.

## S05 — Device checklist, audit and release

Depends: S01–S04. Worker: inline, with a checker.

Mandatory (notification scheduling). AVD `edition`, pinned serial, `com.sngugi.thread.dev`,
synthetic data only. Record PASS, FAIL or CANNOT-REPRODUCE for each:

1. Upgrade over a synthetic build of current `main` with the reminder on: same hour, one
   alarm per day, text and route updated, no duplicates.
2. Rate a new card Good, press Home: one notification. Record how late it is, three runs.
3. Two cards on 1- and 10-minute waits: one notification, after the later.
4. Finish the cards first: none. Pause and delete a waiting card: none.
5. Memory open at the moment: no banner. Read open: banner.
6. Tap with the app closed, in the background and open: Memory. Relaunch normally: Read.
7. Tap over an unsaved headnote draft: asks before leaving. Tap a reading reminder during a
   review, and with Settings open: Read shows.
8. Fresh install: no prompt on launch. "Tell me when it's ready" prompts once; allow works;
   deny shows the plain words, and the cards still work.
9. Daily, clock advanced past the hour: all four rows of story 7, with the right tap target.
10. Pause: none pending. Resume: both kinds return. Each switch off: only its kind goes.
11. Restart the emulator with one pending and not yet due: it still arrives. (One already due
    is dropped by the library; accepted.)
12. Restore a synthetic backup with a different hour: only the new hour's alarms. Erase
    everything: nothing pending or showing. Add a passage from Read after sealing: tonight's
    cards-only reminder is planned. Switch translation: no duplicates.
13. TalkBack labels and the largest text size on both changed screens.

Then: independent final audit against `plan.html` and `exec.md`, fix HIGH and MEDIUM; add a
What's new entry and the version; `OUTCOME.md`; redraw How it works as Built; ledger, `STATUS.md`
and `ROADMAP.md`. Rollback: revert the PR; the previous version's sync takes over.

# memory-reminders: outcome

Issue #118. Built 2026-12-27 on `feat/memory-reminders`, stacked on `feat/seal-flow` (8bf28c2), commits a71ae8f → 6c84749 plus the S05 close. It merges after tapestry and the stack ahead of it (save-merge, change-book, page-transitions, seal-flow).

## What shipped
- **When cards are ready** (S01): rating a card onto a 1- or 10-minute learning step sets one `cards-waiting` notification for the last waiting card. Finishing, pausing, burying or deleting the cards cancels it; a new rating moves it. It says only "Your memory cards are ready.", never a passage. A new Settings → Reminder switch, on by default. Pause silences both kinds of reminder.
- **Tap to open** (S02): a cards notification opens Memory and a reading one opens Read, from a closed, background or open app, once per tap. An unsaved headnote draft still asks first; a review in progress or open Settings closes so the tab shows. While Memory is on screen there's no banner, and a shown one is dismissed.
- **Learning break** (S03): "Tell me when it's ready" on both Learning break screens, shown only while the phone can still ask. Allowing shows "You'll get a notification."; a denial shows plain words and the cards still work. The app never asks on launch.
- **Daily reminder** (S04): at the reader's hour it says one of four things (unread and no cards, unread and cards ready, read and cards ready, or nothing). Cards-only taps open Memory, the rest open Read. Settings → More shows Off, Paused, Cards only or the hour.
- **Also fixed**: restoring a backup or erasing everything clears every pending reminder and the scheduled hour, so a restored hour can't keep the old alarms.

## Decisions that differ from the plan
- **D16, the owner's choice (b)**: the plan wanted a silent banner in the app and a sounding one outside it. expo can't do both on Android 8+, so `cards-waiting` posts on its own quiet channel (`cards-waiting-quiet-v1`: importance high, no sound, no vibration) everywhere. The daily reminder keeps its sound. D26 adds `sound: false` and a zero vibration for Android 7 and older, where channels don't exist.
- **D20, D24, D25**: the offer and the Settings note follow whether the phone can still ask, not the raw permission status, which on Android 13+ reads "denied" before any ask. The app records the first ask (`notification_permission_asked`), so "Reminders are off in your phone's settings." shows only after a real refusal.
- **D27, inverted in review**: the plan didn't say what happens when the short wait and the daily reminder fall close together. The short wait always fires; a daily reminder due within 10 minutes after it leaves the cards wording out. The first version had the short wait stand aside, but it is the only kind that shows a banner in the app.
- **D34**: the two reminder switches were 46 × 27 dp. Each whole row is now the switch (one TalkBack element with label, state and hint), at least 44 dp tall at any text size. **D36**: the row draws its switch mark from plain Views, because RN 0.86's Android Switch can't be taken out of keyboard focus.
- Flow.tsx gained a one-line catch on `notifier.sync` and on the seal's `cancelToday` (R3, D29), though the plan said to leave it alone. Behaviour is unchanged.

## Evidence
- Gate: `npm test` 2094 passed (2 todo), `npm run typecheck` clean.
- Emulator (AVD `edition`, API 34, synthetic data): the 13-item checklist passed 12/13 first time. Item 13 failed on switch size, was fixed by D34 and passed on the recheck. D35 (a missed tab after Discard, 1 of 3) didn't come back in 3 recorded runs, so no code change. API 24/25: CANNOT-REPRODUCE, no image. Evidence: `.device/memory-reminders/s05-results.md`, `s05-recheck.md`.
- Lateness of a 10-minute wait on the emulator: 4 m 07 s, 7 m 32 s, 7 m 29 s (accepted: exact timing isn't needed and there's no extra permission).

## Left for the owner's phone
- A real NIV ↔ ESV translation switch (needs the key; the emulator simulated it): no duplicate reminders.
- TalkBack read-through by touch on Settings → Reminder and both Learning breaks (injected gestures don't drive TalkBack on the emulator; the keyboard path passed).
- No vibration from a cards notification (not observable on the emulator).
- Real alarm lateness on the Moto, and checks.json C6: do your cards as usual for a few days.
- Accepted LOW (D36): with a keyboard, Tab makes one silent extra stop on each reminder switch; follow-up with #126.

## Follow-ups (not in this plan)
- #125: Settings → Force stop drops every alarm while expo's store keeps the requests, so nothing is re-registered until a reboot or an hour change. Also on main.
- #126: BackupSection's "Encrypt backups" switch is 46.5 × 27 dp and has no accessible name.
- LOWs from the final audit, left as they are:
  - A notification tap handled before Erase or Restore can be replayed after it (the handled-tap mark lives in the erased or replaced data).
  - CardsOffer remembers a refusal per screen instance, so after a remount it offers the button again (Android still allows a second ask).
  - After the clock goes backwards, old `nudge-*` requests outside the 30-day window aren't swept until the hour changes.
  - Turning the daily reminder back on returns it to 8 PM, not the last hour chosen.

## Release
Not added yet: the What's new entry and the version are written at release, with the tag it is given (as seal-flow did). Proposed entry:
"When cards you're learning come back in a few minutes, you'll get one quiet notification. Tap it to open Memory. Your daily reminder now mentions memory cards that are ready."
Rollback: revert the PR; the previous version's sync takes over.

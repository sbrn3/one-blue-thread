# Execute Match the mockup (match-the-mockup)

Grade: C4. About 95 files: ~45 deleted, ~30 modified, 6 new, plus tests and docs. It
changes notification scheduling, retires the seeded PRNG/`trial_seed` rule and removes
the partner hand-off, all protected mechanisms. 10 slices, serial.

Approved by the owner 2026-12-20. Handed to the orchestrator session, which builds it after v0.13.2.

## Requirements

### Stories

1. As a reader, I want to pick a sitting length in Settings → Reading (Short ~20, Standard ~40, Long ~60, Whole chapter), so that a long chapter fits the time I have.
2. As a reader, I want long chapters split at my size into balanced sittings at paragraph breaks, and short chapters always read whole and never joined to the next, so that a day stays one chapter.
3. As a reader, I want a change of size partway through a long chapter to re-split the unread rest straight away from the first verse I haven't read, so that no verse is skipped or repeated.
4. As a reader, I want a day I've sealed to keep showing exactly the verses I sealed, whatever I change afterwards, so that my record stays true.
5. As a reader who picks Whole chapter, I want even Psalm 119 in one sitting, so that I control the length.
6. As a reader upgrading from v0.13.x, I want to resume exactly where I was, however the old app had sized my reading, so that I never miss or repeat Scripture.
7. As a reader, I want a reminder at an hour I choose that fires only if I haven't read that day, at most once a day, so that it's a safety net and not a nag.
8. As a reader, I want changing the hour, turning the reminder off, or pausing it to take effect immediately, with no stale reminder at an old hour, so that the setting means what it says.
9. As a reader, I want sealing to cancel that day's reminder, so that I'm not reminded after reading.
10. As a reader who denied notifications, I want the reminder page to say so plainly, and reading to work as normal, so that nothing breaks.
11. As a reader returning after missed days, I want my usual reading and at most a quiet link to my reminder, never coaching or a shorter reading, so that coming back is easy.
12. As a reader, I want nothing between the arrival and Scripture (no list, probe or lapse questions), so that I open the app and read.
13. As a reader, I want finishing a sitting to end with the weave, headnote and close only (no questionnaire, year review or experiment report), so that stopping is simple.
14. As a reader, I want the day count and "sitting N of M" always shown when relevant, so that I know where I am.
15. As a reader, I want to seal by holding, and with a screen reader or reduce motion, a single tap automatically, so that sealing is accessible without a setting.
16. As a reader offline, I want all of this to work on the bundled WEB with no network, so that the offline floor holds.
17. As a reader, I want Settings to be Reading (appearance, light, translation, sitting length, reminder), Your data and About, so that it matches the design.
18. As a reader asking for help, I want Support to still copy diagnostics (build, backup and snapshot health, recent errors) without experiment details, so that I can report a problem.
19. As a reader, I want the partner hand-off gone, with nothing in the app able to contact anyone, so that the app is only about my reading.
20. As a reader, I want my history, weave, memory cards, notes and bookmarks unchanged, and old backups to restore, so that removing features costs me nothing.
21. As a reader opening the app after days away, I want each missed day closed (day rows derived, integrity checked) exactly as before, so that the weave and history stay correct.
22. As a future maintainer, I want no lab, partner or cue code or trial rules left in the repo, AGENTS.md or the skills, so that the code matches the product.
23. As a reader, I want a length change never to unlock the seal for verses I haven't scrolled to, so that a seal always means I read it.
24. As a reader who turns the reminder on, or upgrades, before the hour, I want today's reminder too, so that "immediately" includes today.
25. As a reader on a new install, I want the "keep a backup off this phone" prompt to still come after its grace period, so that removing the lab doesn't remove a safety nudge.

### Testing decisions

- **Pure seams get exhaustive tests:** `splitSittings`, `layoutChapter` and `legacyPosition`
  in `test/sittings.test.ts`, the return-link rule in `test/returnLink.test.ts`, and the
  reminder planner in `test/notify.test.ts`.
- **Session behaviour** is tested through the better-sqlite3 fake in `test/session.test.ts`.
- **Notifier** is tested through the expo-notifications fake in `test/notify.test.ts`. The fake must
  return Android's *output* trigger shape for pending requests, so nothing passes by
  reading back the input shape (review M10).
- **Reconcile** is tested in `test/reconcile-steps.test.ts`. Idempotence and the watermark move there from `test/lab.test.ts`.
- **Structure:**
  - `test/boundaries.test.ts`: no `lab/`, `partner/` or `cue/` imports.
  - `test/ui-contracts.test.ts`, `test/appearancePalette.test.ts`, `test/brand-voice.test.ts`
    and `docs/brand-voice-inventory.json`: each slice updates the entries for the files it deletes or adds.
  - `test/workletCallbacks.test.ts` (from v0.13.1) stays green.
- **Not unit-tested** (no component rendering): layout and placement. These are covered by the S09 device checklist and the `you` checks.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice,
`git status --short`, `git log --oneline -5`, and the files the slice names. Don't read
`plan.html`, other slices, STATUS/JOURNAL or `../thread-plan_3.html` unless the slice names
them. Append one `PROGRESS.md` line, return at most 150 tokens, and stop.

Budgets: shared instructions ≤500 estimated tokens; slice target ≤1,200, hard limit
2,000; progress entry ≤80; worker result ≤150. Work budget: at most about 8 files, at
most 3 of them hotspots (`Flow.tsx`, `session.ts`, `Knot.tsx`, `MoreSection.tsx`,
`services/index.ts`, `App.tsx`), within one builder's turn cap. Deleting a retired
behaviour's own files is mechanical and may exceed the count where a slice says so.

Inspect narrowly. Line numbers are from `main` at `943b15d`; after the S00 rebase,
re-find by symbol.

## Standing decisions

- **Rebase first.** Done 2026-12-19: this branch is on `main` at `7c7d488` (v0.13.1, PR #81, the seal crash fix 12cef19,
  from the interface-audit session). It changed only `src/ui/motion.ts` in `src`, so the
  line numbers cited here still hold. The build base is now v0.13.2 (see S00): stage A moves lines in
  the files it restyled, so S00 re-finds every cited symbol. Every slice keeps `test/workletCallbacks.test.ts` green.
- **Branch.** `feat/match-the-mockup`, in the sibling worktree `../thread-match-mockup`.
  It gets one commit per slice and one PR at S09. `main` never holds a half-removed lab. The
  interface-audit session's font/token step may land on `main` in parallel; its only overlap
  is `App.tsx` (S05/S08). Whichever lands second rebases.
- **Authorization.** This plan is approved and queued, so the owner's standing authority in
  `AGENTS.md` → Orchestration covers commit, push, PR, merge and tag (2026-12-20). Merge with
  `gh pr merge --match-head-commit <verified sha>`.
- **Who builds (owner, 2026-12-20).** All Thread builds run from the orchestrator: the session on
  the `Orchestrator:` line of the Build queue issue (#84), not the planning session. The planning
  session commits and pushes the plan docs on `docs/match-the-mockup`, hands over the branch and
  commit, and stops. The orchestrator keeps the issue's `Now:` line on the current slice.
  - The orchestrator runs S00–S09: one fresh worker per slice from this file, using the
    `Worker` named for each slice. It also owns the PR, the merge and the v0.14.0 tag.
  - Merge order agreed: v0.13.2 (fidelity stage A) merges first, then this removal, then fidelity
    stage B (F6–F9), which restyles Memory, Settings and the reader zones.
  - Left alone for the restyle (owner, 2026-12-20). Fidelity F7 deletes the reader's thread rail, so no slice edits
    `src/flow/ThreadRail.tsx`, `src/ui/rail.ts` or the rail lock (Flow's `railHeight`, SealZone's line-position
    report). S06 changes only what its Files list names. Fidelity F8 moves "Suggested batch size" from the Memory
    tab into Settings after this merges, so S07 leaves it where it is.
  - A product question this plan doesn't settle goes to the owner.
  - Standing authority (`AGENTS.md` → Orchestration) covers commit, push, PR, merge and tag.
- **No migration.** Every retired table (`exp_phases`, `decisions`, `probes`, `srbai`,
  `reports`, `bandit`, `profile`, `cue`, `partner`, …) and every `days` column stays in
  `src/log/schema.ts`, `src/backup/dump.ts` and `src/reset/index.ts`, unchanged. If a slice seems to need a
  migration, stop and re-plan.
- **Event types stay** in `src/log/types.ts`. Annotate retired ones `// retired 2026-12; no longer written`.
- **Device work** happens on the dev app or the orchestrator session's emulator
  (AVD "edition", x86_64 dev-client needed). Book it through that session before using it.
  Never use the release app.
- **Unverifiable steps** are recorded as a gap. Never claim a pass you didn't see.
- **Integration owner:** the orchestrator session, at S09.

## Smart Review

One independent read-only reviewer ran on 2026-12-19 against `943b15d`. It found 4 HIGH, 7 MEDIUM and 3 LOW. All are resolved below.

| # | Sev | Finding | Resolution |
|---|---|---|---|
| H1 | HIGH | `LapseZone.tsx:67` renders `CueEditor`, so deleting it before LapseZone breaks typecheck. `AnchorValidation` also becomes unreachable (`ui-contracts` reachability check). | S02 removes LapseZone. S03 deletes `CueEditor` and `AnchorValidation` together. |
| H2 | HIGH | Tests read source by path: `appearancePalette.test.ts:18–42,110`; `ui-contracts.test.ts` 46/51/58 (allowlist), 704, 1011/1015, 1159–1170, 1181–1186, 1210, 1272–1280, 1318–1335; `year-review.test.ts:177`; `brand-voice.test.ts:34,52` + inventory `:37`. The new `SittingLengthSection` needs an inventory key. | Each slice's Tests list names its entries. |
| H3 | HIGH | The legacy rule ignored E10's 10/20/30/45 split (`dose.ts:63–70`), and `splitSittings(...,40)[done]` can be undefined. | The legacy position is the latest `seal` for the current book and chapter, at `verse_last + 1`. Restart the chapter only if there's no such seal. Bounds are guarded. A test covers the E10 case. |
| H4 | HIGH | The seal guards re-arm only on a day change (`Flow.tsx:503–514`), and `readingId` is `book:chapter:sitting`, so a re-split could unlock the seal for unread verses. | S01 adds the verse range to `readingId` (only compared for equality, `Flow.tsx:525`), and Flow re-arms the guards whenever `readingId` changes. Story 23. |
| M5 | MED | The reconcile idempotence and watermark tests live in `test/lab.test.ts:95–120`. | S08 moves them to `reconcile-steps.test.ts` before deleting. |
| M6 | MED | `trial_start` also times the backup-off-phone grace (`backup/index.ts:30,63`; `lab/diagnostics.ts:82`). | Keep writing `trial_start` as the install date. Stop only `trial_seed`. Support keeps the grace. Story 25. |
| M7 | MED | `Flow.tsx:1023–1025` reads `floor` and `streak` through `getProfile`. | S06: `canSeal = hasReachedEnd`. Drop the `floor` prop (`SealZone.tsx:46–49,83,117–121`) and the streak (`WeaveZone.tsx:25,60,92–94`). |
| M8 | MED | Flow can't open Settings; `EditionRoot.tsx:147,216` owns `settingsRequest`. | S04 gives Flow `onOpenSettings(page)` from EditionRoot. |
| M9 | MED | Overlapping `syncWindow` runs. | S03 serialises them on one promise chain, and each run reads the hour and paused state when it executes. |
| M10 | MED | Reading the trigger hour back from OS output is fragile. | `meta.reminder_scheduled_hour` records what was scheduled. When it differs from the setting, cancel every `nudge-*` and reschedule. The test fake uses the output shape. |
| M11 | MED | No reminder on upgrade day or turn-on day. | Include today when it's unsealed and the trigger is still ahead. Story 24. |
| L12 | LOW | Hours 0–3 fall before the 4 AM boundary. | For a logical date D and hour < 4, the trigger is calendar D+1 at that hour. Tested. |
| L13 | LOW | Leftover fixtures: `navigation.test.ts:330` ('partner'); `initialise.test.ts` (seed, `CueService`). | S07 and S08. |
| L14 | LOW | `App.tsx:9` imports `maybeGenerateReports`. | S05 removes it. |

## Shared facts

- **Sitting length.** `meta.sitting_length` is one of `short | standard | long | whole` (absent or invalid
  means `standard`). The sizes are 20, 40, 60 and never split. A chapter splits only when it's longer than 1.5 × size,
  balanced at paragraph breaks. Short chapters never merge forward.
- **Position.** `meta.current_sitting` (index) stays. `meta.current_verse` is the first unread
  verse of `current_chapter` (`''` means not yet recorded). It's written on a seal within a chapter, and cleared
  on a chapter or book change, `commitTarget`, and a translation change.
- **Reminder.** `meta.reminder_hour` is `'0'..'23'`, or `''` for off. On the first read it's seeded from the active
  `cue` row's `nudge_hour` and flagged `meta.reminder_seeded_v1`. `meta.paused = '1'` means
  paused. `meta.reminder_scheduled_hour` is what's actually scheduled. The copy is title `DISPLAY_NAME`,
  body "You haven't read today yet." The identifier stays `nudge-<YYYY-MM-DD>`.

## Slices

Run in order: S00 → S01 → … → S09, all from the orchestrator session. "inline" means the orchestrator itself.

| Slice | Worker | Outcome |
|---|---|---|
| S00 | inline | Branch on v0.13.2, plan committed |
| S01 | slice-builder-hard 🟡 | Reader picks a sitting length; position anchored to a verse |
| S02 | slice-builder | Nothing before the reading |
| S03 | slice-builder-hard 🟡 | Reminder at the reader's hour |
| S04 | slice-builder | The arrival without the cue; a way back after a missed day |
| S05 | slice-builder | A sitting ends with the weave |
| S06 | slice-builder | The same seal and counts for everyone |
| S07 | slice-builder | Settings holds only what the mockup has |
| S08 | slice-builder-hard 🟡 | The lab, partner and cue code are gone |
| S09 | inline | Verified, documented, released |

## S00 — Branch and plan

Depends: the plan docs pushed on `docs/match-the-mockup` by the planning session. Worker: inline (orchestrator).

Outcome: `feat/match-the-mockup` exists on top of v0.13.2, with the plan committed.
Demo: `git log --oneline -3` shows the plan commit on top of v0.13.2, and the gate is green.

- The planning session has already committed and pushed the plan docs: `docs/plans/match-the-mockup/`,
  `JOURNAL.md`, `docs/CONTEXT.md`, `.agents/skills/plan/` (v5.3.0-thread), `.agents/skills/README.md`
  and `.claude/agents/` (the slice workers).
- Base = `main` at or after v0.13.2 (edition-fidelity stage A: F1 fonts, F2 controls, F3–F5), which merges
  first. Cut the worktree from `main` there and bring the plan commit onto it. This plan's deletions win
  over stage A's edits to the files it deletes.
- `JOURNAL.md` and `docs/CONTEXT.md` conflicts are prepend-only, so keep both sides.
- Files touched by the F1 font sweep must keep `tokens.font.*` families with weights defined in `app.json`
  (`test/fonts.test.ts`). The new Settings pages use F2's controls (`src/ui/controls.tsx`, `LineIcon`).
- Re-find every symbol S01–S08 cite. If one moved, fix this file in the same commit.
- **Keep main's agent-neutral orchestration (PR #85).** When bringing the plan commit onto the branch:
  - Don't let it overwrite `.agents/skills/README.md` or `.agents/skills/plan/references/complex-plans.md`
    with Claude-only `.claude/agents/` wording. Name workers neutrally: a fresh context per slice,
    a subagent if the tool has one (Claude subagents, Codex subagents, Antigravity `invoke_subagent`).
    Keep main's Antigravity mentions.
  - In `.agents/skills/plan/SKILL.md` (line 51 of this plan's copy), replace "Plan approval does not
    authorize commit, push, PR, merge or tag; list each as a gate." with "For queued plans, standing
    authority covers commit, push, PR, merge and tag once the plan is approved and queued
    (`AGENTS.md` → Orchestration); record only exceptions or unresolved product gates."
  - The gate and `node scripts/catch-me-up.mjs` stay clean (no doc drift).
- Rollback: delete the branch.

## S01 — Reader picks a sitting length

Depends: S00. Worker: slice-builder-hard. 🟡 high-effort: it changes how the reading position is stored, and a mistake skips or repeats Scripture.

Outcome: Settings → Reading → Sitting length offers four sizes, and choosing one re-splits the
unread rest of today's chapter immediately. Every install, including legacy ones, resumes at the right verse.
Demo: Psalm 119 at Standard (5 sittings) → seal sitting 1 → switch to Short → today shows
"sitting 2 of 8" starting at verse 37, and the seal stays locked until the end is reached.
Safety: the legacy upgrade rule (below) and the seal re-arm guard ship here.

### Files (8, hotspots: Flow, session, MoreSection)

- `src/text/sittings.ts` — MODIFY.
  - Add `type SittingLength`, `SITTING_SIZES` (20/40/60/`Infinity`),
    `parseSittingLength(raw)`, and `SITTING_LENGTH_LABELS` (title and detail per option).
  - `splitSittings` (~18) returns `[verses]` for `Infinity`, checked before the `Number.isFinite` guard.
  - NEW `layoutChapter(verses, size, done, fromVerse, sealedTo?) → { sittings, index }`:
    - the prefix before `fromVerse` is partitioned into `min(done, prefixLength)` balanced, non-empty slices;
    - the current sitting runs `fromVerse..sealedTo` when `sealedTo` is given, else the first part of
      `splitSittings(rest, size)`;
    - `index` is the number of prefix slices.
    - `done = 0` with the first verse must equal `splitSittings`.
  - NEW `legacyPosition(lastSeal: { verse_last?: number } | null, verses): number | null`.
    It returns the verse after `verse_last` if that verse is inside `verses`, else null.
  - `buildDailyPortion` (~93) loses `target` and the merge path. It returns one chapter as one sitting.
- `src/state/session.ts` — MODIFY.
  - Drop `todaysTarget` (~2, ~94, ~315) and `target_verses` (~330).
  - In `load` (~206), after the portion loads, read `size` from meta.
    - **Sealed today:** `fromVerse = seal.verse_first`, `sealedTo = seal.verse_last`, `done = seal.sitting`.
    - **Otherwise:** `done = current_sitting`, and `fromVerse` comes from the first of these that applies:
      1. `current_verse`, if it's a verse in this chapter;
      2. the first verse, when `done === 0`;
      3. `legacyPosition(latest seal event with this book and chapter)`;
      4. failing all three, restart: the first verse, with `done = 0`. Re-reading is the safe failure.
    - When rule 3 or 4 applied, persist `current_verse` and `current_sitting`.
    - Then `layoutChapter(...)`. `portionChapters = [chapter]`.
  - `readingIdOf` (~105) becomes `book:chapter:sitting:first-last`.
  - In `seal` (~344–391): moving to the next sitting sets `current_verse` to that sitting's first verse. A new chapter or book sets `current_verse = ''`.
  - `commitTarget` (~161) clears `current_verse`.
  - NEW `setSittingLength(db, v)`.
- `src/text/translationService.ts` — MODIFY. `set` (~71) and `setOffline` (~77) also clear `current_verse`.
- `src/flow/Flow.tsx` — MODIFY. In the guards effect (~503–514), re-arm when `session.readingId` changes as well as on a day change.
- `src/knot/SittingLengthSection.tsx` — NEW.
  - A hint (mono 12/18 ink60): "Long chapters split into sittings of about this many verses. Short chapters are read whole. A change applies to the rest of today's chapter."
  - Four `ChoiceChip`s with the selected state.
  - Choosing one calls `setSittingLength`, then `onChanged()`.
- `src/knot/MoreSection.tsx` — MODIFY.
  - Add the title `length: 'Sitting length'`.
  - Add a row in the Reading group after translation, with the label as its detail.
  - `case 'length'` renders `SittingLengthSection` with `onChanged={onTranslationChanged}`, the existing reload path through `Knot.tsx:133`.
- `src/state/navigation.ts` — MODIFY. Add `'length'` to `SETTINGS_PAGES`.
- `docs/brand-voice-inventory.json` — MODIFY. Add the `src/knot/SittingLengthSection.tsx` key.

Current surface (Phase 4 extraction):

- **Tokens:** `space` 4–48, `radius` 10/12/20/999, and ink, ink60, ink15 and thread (`tokens.ts:34–89`).
- **Page body:** `gap: 10`, with hint text mono 12/18 ink60 (`SealModeSection.tsx:48–54`).
- **Controls:** `ChoiceChip` (`controls.tsx:149`) has the selected state, and Night follows through `readerTone`.
- **Depth and motion:** no new depth or motion.

### Tests

- `test/sittings.test.ts`:
  - `Infinity`;
  - `layoutChapter`: identity, a mid-chapter re-split (176 verses, done 1, from 37, size 20), `sealedTo`, the clamp, no verse lost or duplicated;
  - `legacyPosition`, including out of range;
  - `buildDailyPortion` never merges.
- `test/session.test.ts`:
  - `current_verse` is written and cleared;
  - a length change between loads;
  - a legacy install on E10 (`current_sitting = 3`, seal `verse_last = 60`) resumes at 61;
  - a legacy install with no seal restarts at 1;
  - a sealed day keeps its range;
  - a re-split changes `readingId`.
- `test/navigation.test.ts`: `'length'` is a valid page.
- `test/brand-voice.test.ts`: green with the new inventory key.

### Verify

- `npx vitest run test/sittings.test.ts test/session.test.ts test/navigation.test.ts test/brand-voice.test.ts`
- `npm test` and `npm run typecheck`

### Done when

- Stories 1–6, 16 and 23 hold, and `todaysTarget` has no caller outside `src/lab`.
- Rollback: revert the commit. The new meta keys are ignored by older code.

## S02 — Nothing before the reading

Depends: S01. Worker: slice-builder.

Outcome: the arrival leads straight into Scripture. There's no "Before you read" list, probe or lapse coaching.
Demo: open the app after two missed days → arrival → Scripture, with nothing in between.

### Files (5 + 4 deleted, hotspot: Flow)

- `src/flow/Flow.tsx` — MODIFY. Remove:
  - the imports of `lab/lapse` and `lab/probe` (~11–12) and of `LapseZone`, `BeforeYouRead` and `ProbeZone` (~43–45);
  - the lapse state and handlers (~224–295), including the `paused` write, `partner.get`, `openConversation` and the cue props;
  - the probe block (~905–1000);
  - the `<BeforeYouRead>` render (~1092–1160).

  Keep the `partner` destructure until S07 if anything else still uses it.
- DELETE `src/flow/BeforeYouRead.tsx`, `beforeList.ts`, `LapseZone.tsx` and `ProbeZone.tsx`. The lab files stay until S08.
- `docs/brand-voice-inventory.json` — remove the keys for those four files.
- `docs/CONTEXT.md` — retire "Before you read" and "The probe span", and the probe line under Memory.

### Tests

- DELETE `test/beforeList.test.ts` and `test/probe-span.test.ts`.
- `test/appearancePalette.test.ts:18,21,22` — drop the deleted files.
- `test/ui-contracts.test.ts` — drop the cases and allowlist entries for those files. Assert that `Flow.tsx` imports neither `lab/lapse` nor `lab/probe`.
- `test/lapse.test.ts` and `test/probe.test.ts` keep running against the lab until S08.

### Done when

- Stories 11 (reading side) and 12 hold.
- Rollback: revert the commit.

## S03 — Reminder at the reader's hour

Depends: S02. Worker: slice-builder-hard. 🟡 high-effort: notification scheduling is a protected mechanism.

Outcome: Settings → Reading → Reminder has an on/off switch, ±1h and Pause/Resume. A change reschedules every
pending reminder at once, today's included if the hour is still ahead. The Routine page and cue
editor are gone.
Demo: set 7 PM at 3 PM → one pending `nudge-<today>` at 19:00 plus 30 days. Press −1h → all of them move to 18:00. Pause → none.
Safety: upgrade sweep, serialised runs, at-most-once per day, the 4 AM boundary.

### Files (7 + 2 deleted, hotspots: MoreSection, services, Flow; the deletions are mechanical)

- `src/reminder/index.ts` — NEW. `ReminderService(db)`:
  - `hour()`, which seeds once from the active `cue` row's `nudge_hour` (`reminder_seeded_v1`);
  - `setHour(h | null)`;
  - `paused()` and `setPaused(p)` over `meta.paused`;
  - `subscribe(listener)`, the same pattern as `CueService.subscribe`.
- `src/notify/notifier.ts` — MODIFY. Keep `permission`, `refreshDisplayName` and `identifierFor`.
  - Remove the `lab/bandit`, `lab/mrt` and `lab/profile` imports, the arms, `e7ArmBActive`, `weeklyQuotaMet`, `copyFor`, and every `decisions` read and write.
  - The constructor takes `(db, notifications, reminder)`.
  - `sync(today = logicalToday())` enqueues on `private chain: Promise<void>`. Each run:
    1. runs `refreshDisplayName`;
    2. reads `hour` and `paused` now;
    3. runs a one-time `meta.reminder_v2` sweep: cancel all `nudge-*`, then set `reminder_scheduled_hour = ''`;
    4. if the hour is off, it's paused, or permission isn't granted: cancel all `nudge-*`, set `reminder_scheduled_hour = ''`, and stop;
    5. if `reminder_scheduled_hour !== String(hour)`: cancel all `nudge-*`, then set it;
    6. if today is unsealed and `triggerFor(today, hour)` is still ahead, plan today, plus the next 30 days (skip sealed days and identifiers already pending);
    7. schedule each with `REMINDER_COPY`.
  - `triggerFor(date, hour)`: calendar `date`, or `date + 1` when `hour < 4` (the 4 AM boundary).
  - `scheduleNudgeOnce` checks the OS pending identifiers.
  - `cancelToday` cancels only `nudge-<today>`.
- `src/notify/schedule.ts` — MODIFY. `planSyncWindow` takes `{ days, alreadyScheduled, sealedDays }`.
- `src/knot/ReminderSection.tsx` — NEW. It moves the controls from `CueEditor.tsx` ~105–140:
  - a switch, "Remind me if I haven't read";
  - "If I haven't read by 8 PM, remind me.";
  - −1h/+1h;
  - Pause/Resume;
  - turning it on calls `notifier.permission()`, and a denial shows "Reminders are off in your phone's settings."
- `src/knot/MoreSection.tsx` — MODIFY. Replace `routine` with `reminder` in the Reading group, with the detail `8 PM`, `Off` or `Paused`. Leave the `cue` prop optional and unused until S04.
- `src/state/navigation.ts` — MODIFY. `'routine'` → `'reminder'`.
- `src/services/index.ts` — MODIFY. Add `reminder`, pass it to `Notifier`, and subscribe it so each change runs `notifier.sync()`. `cue` stays until S08.
- `src/flow/Flow.tsx` — MODIFY. The ready effect (~300–307) calls `notifier.sync(today)`.
- DELETE `src/knot/CueEditor.tsx` and `src/onboarding/AnchorValidation.tsx`, and check `src/onboarding/index.ts`. (`docs/brand-voice-inventory.json`: swap the keys.)

### Tests

- `test/notify.test.ts` — rewrite. The fake returns the output trigger shape. Cover:
  - 31 requests when the hour is ahead, 30 when it has passed;
  - a change cancels and reschedules all;
  - pause or off leaves none;
  - a sealed day is skipped;
  - `cancelToday`;
  - a duplicate is refused;
  - the sweep runs once;
  - rapid ±1h ends at the last hour;
  - hour 2 triggers the next calendar day;
  - the `decisions` table stays empty.
- `test/reminder.test.ts` — NEW. Seeding happens once, and an explicit off isn't re-seeded.
- `test/navigation.test.ts` — `'reminder'`.
- `test/ui-contracts.test.ts:1159–1170,1272–1280,1318–1335` — the CueEditor and AnchorValidation proofs become ReminderSection proofs.
- `test/appearancePalette.test.ts:42` — `CueEditor` → `ReminderSection`.

### Done when

- Stories 7–10 and 24 hold.
- Rollback: revert the commit. Older code reschedules on its next open, and `scheduleNudgeOnce` refuses same-day duplicates.

## S04 — The arrival without the cue; a way back after a missed day

Depends: S03. Worker: slice-builder.

Outcome: the arrival no longer echoes "After my coffee…". After a missed day it shows one quiet link,
"Change reminder" (or "Set a reminder"), that opens Settings → Reminder.
Demo: skip yesterday → open → the link is under the verses line → tap it → the Reminder page opens.

### Files (6, hotspots: Flow, Knot, MoreSection)

- `src/flow/returnLink.ts` — NEW. A pure `showReturnLink({ sealedToday, yesterdaySealed, anyEarlierSeal }): boolean`.
- `src/flow/ArrivalZone.tsx` — MODIFY.
  - Remove the `cue` prop, the `Cue` import (~5) and the echo (~150).
  - Add `returnLink: 'set' | 'change' | null` and `onReminder`, rendered as `ActionButton variant="link"` under the verses subline.
- `src/flow/Flow.tsx` — MODIFY.
  - Remove `Cue`, `useCue`, `cueState` and `handleSaveCue` (~6–7, ~229–247).
  - Compute `returnLink` from `log.daysBetween`.
  - Add the prop `onOpenSettings(page: SettingsPage)`.
- `src/ui/EditionRoot.tsx` — MODIFY. Pass `onOpenSettings={(page) => setSettingsRequest(...)}` to `<Flow>` (~203), using the existing request shape (~147).
- `src/knot/Knot.tsx` — MODIFY. Remove `Cue`, `useCue`, `cueState`, `handleCueSave` and the `cue=` props (~18–19, ~72, ~106–110, ~237, ~269).
- `src/knot/MoreSection.tsx` — MODIFY. Remove the `cue` prop.
- (`docs/brand-voice-inventory.json` — update the `ArrivalZone.tsx` strings.)

### Tests

- `test/returnLink.test.ts` — NEW: the truth table.
- `test/ui-contracts.test.ts` — `ArrivalZone` and `Flow` don't import `cue`.

### Done when

- Story 11 (the link) holds, and no `src` file outside `src/cue` and `services` imports `src/cue`.
- Rollback: revert the commit.

## S05 — A sitting ends with the weave

Depends: S04. Worker: slice-builder.

Outcome: after sealing, the reader sees the weave, headnote and close only. Reports and the year review are no longer generated.
Demo: seal → dismissal → no questionnaire, report or year review, and close works.

### Files (3 + 4 deleted, hotspots: Flow, App)

- `src/flow/Flow.tsx` — MODIFY.
  - Remove the imports at ~9–10, ~14–15 and ~49–51.
  - Remove the report, SRBAI and year-review state and handlers (~168–222).
  - Remove the dismissal props and children (~1210–1241).
- `src/flow/DismissalZone.tsx` — MODIFY. Remove the `ReportPrompt` import (~16), the props (~40–44, ~94–97) and the block (~307). Check `isDismissalReady` (`src/flow/dismissalReadiness.ts`).
- `App.tsx` — MODIFY. Remove the `maybeGenerateReports` import (~9) and calls (~136, ~173).
- DELETE `src/flow/SrbaiZone.tsx`, `YearReviewZone.tsx`, `ReportPrompt.tsx` and `PhaseChart.tsx`. (Remove their inventory keys.)

### Tests

- `test/year-review.test.ts:177` — drop the `YearReviewZone.tsx` read.
- `test/appearancePalette.test.ts:24,25,110` — drop those files.
- `test/ui-contracts.test.ts:704,1011,1015` and the allowlist — drop them.
- `test/dismissalReadiness.test.ts` — adjust if its inputs changed.

### Done when

- Story 13 holds.
- Rollback: revert the commit.

## S06 — The same seal and counts for everyone

Depends: S05. Worker: slice-builder.

Outcome: sealing is press-and-hold, with a tap fallback only for a screen reader or reduce motion. The seal opens at the end of the reading. The day and sitting counts always show, and there's no streak line.
Demo: reach the end → hold → sealed. Turn on reduce motion → a single tap seals.

### Files (4 + 1 deleted, hotspot: Flow)

- `src/flow/Flow.tsx` — MODIFY.
  - Delete `sealMode`, `floor` and `streak` (~1022–1025). `canSeal = hasReachedEnd`.
  - Remove the `arrivalVisibility` import (~8) and the count flags (~1026–1027, ~1078–1079, ~1183).
  - Remove the `lab/profile` import (~13).
- `src/flow/SealZone.tsx` — MODIFY.
  - Remove `sealMode` and `floor` (~44–49, ~83, ~117–121). Keep the wording "The seal opens when you reach the last verse.".
  - `interactive = screenReaderEnabled || reducedMotion` (~108).
  - No completion-callback changes (`test/workletCallbacks.test.ts`).
- `src/flow/ArrivalZone.tsx` — MODIFY. Remove `showDayCount` and `showSittingCount` (~35–37), and always show the counts.
- `src/flow/WeaveZone.tsx` — MODIFY. Remove `streak` (~25, ~60, ~92–94, ~148).
- DELETE `test/arrivalVisibility.test.ts`. `src/lab/arrivalVisibility.ts` goes in S08.

### Tests

- `test/ui-contracts.test.ts` — `SealZone` has no `sealMode` or `floor`, and `Flow` doesn't import `lab/`.
- `test/workletCallbacks.test.ts` — green.

### Done when

- Stories 14 and 15 hold, and `src/flow` imports nothing from `src/lab`.
- Rollback: revert the commit.

## S07 — Settings holds only what the mockup has

Depends: S06. Worker: slice-builder.

Outcome: Settings shows Reading, Your data and About. Support still copies diagnostics, now from `src/support`, with the backup-elsewhere grace kept.
Demo: open Settings → there's no Practice group → Support → Copy diagnostics → the text has backup and snapshot health and no amendments.

### Files (6 + 3 deleted, hotspots: MoreSection, Knot, services; the deletions are mechanical)

- `src/knot/MoreSection.tsx` — MODIFY. Remove the Practice group (~85–90), the `seal`, `partner` and `adaptive` cases (~205–210), and the `getProfile` import.
- `src/state/navigation.ts` — MODIFY. Remove `'seal'`, `'partner'` and `'adaptive'`.
- `src/knot/Knot.tsx` — MODIFY. Remove `lab/profile` (~24) and the streak line (~260). Import `../support/diagnostics` (~23).
- `src/support/diagnostics.ts` — NEW. Move `getSupportSummary`, `needsAttention`, `hasSupportAttention`, `classifyError` and `formatDiagnosticsForSharing` here from `src/lab/diagnostics.ts`.
  - Drop `amendments`.
  - Keep `trialStart`, relabelled as the install date. It drives the backup-elsewhere grace (`:82–87`).
- `src/knot/DiagnosticsSection.tsx` — MODIFY. Import from `../support/diagnostics`, and stop rendering the amendments.
- `src/services/index.ts` — MODIFY. Remove `PartnerService` and `nativePartnerIo` (~18–19, ~44, ~76, ~93), along with Flow's leftover `partner` destructure if S02 left it.
- DELETE `src/knot/AdaptiveSection.tsx`, `PartnerSection.tsx` and `SealModeSection.tsx`. (Remove their inventory keys.)

### Tests

- `test/diagnostics.test.ts` — use the new path. Drop the amendment cases, and keep `classifyError` and the grace.
- `test/navigation.test.ts:330` — drop the `'partner'` fixture.
- `test/ui-contracts.test.ts:1181–1186,1210` — `PartnerSection` is gone, and the import becomes `../src/support/diagnostics`.
- DELETE `test/partner.test.ts`.

### Done when

- Stories 17–19 and 25 hold.
- Rollback: revert the commit.

## S08 — The lab, partner and cue code are gone

Depends: S07. Worker: slice-builder-hard. 🟡 high-effort: reconcile runs on every open, and the weave and history depend on its day rows.

Outcome: `src/lab`, `src/partner` and `src/cue` don't exist. Opening the app after missed days still closes each day and checks integrity.
Demo: with a fixture where the watermark is 3 days ago → open → 3 `days` rows are derived, there are no violations, and a second reconcile is a no-op.

### Files (5 + ~30 deleted; the deletions are mechanical, and the folders go whole)

- `src/log/reconcile.ts` — NEW. Move `reconcile()` here with two steps per date, in one transaction, writing the watermark last:
  - `closeDay` is `deriveDayRow` only. `disturbed` keeps its default.
  - `checkInvariants` keeps the checks for watermark regression, a sealed day without a seal event, seal count = sealed days, and `local_date` re-derivation, recorded as today (`steps.ts` ~243–end). Drop the `decisions` and `bandit` checks.
  - Export `RECONCILE_STEPS`.
- `App.tsx` — MODIFY. Import from `./src/log/reconcile` (~10–11).
- `src/onboarding/initialise.ts` — MODIFY. Stop writing `trial_seed`, and keep writing `trial_start` as the install date (~89–93). Update the comment at ~16.
- `src/services/index.ts` — MODIFY. Remove `CueService`, `cue` and its import.
- `src/log/types.ts` — MODIFY. Annotate the retired event types.
- DELETE `src/lab/**`, `src/partner/**` and `src/cue/**`.
- Docs:
  - `AGENTS.md`:
    - Layout: drop `lab`, `partner` and `cue`; add `reminder` and `support`.
    - Hard rules: drop the `trial_seed` reconstruction and the lab and partner import rules; keep "No `Math.random()`".
    - Verification policy: drop PRNG and partner. Fix the test count.
  - `README.md`: the same.
  - `.agents/skills/plan/SKILL.md`: drop PRNG/`trial_seed`, `reconcile()` replay and the partner hand-off from the protected list.
  - Other `.agents/skills/*` that name them.
  - `docs/brand-voice-inventory.json:37`: remove the `report.ts` key.

### Tests

- `test/reconcile-steps.test.ts`:
  - move in the idempotence and watermark cases from `test/lab.test.ts:95–120`;
  - keep the days-row and invariant cases;
  - drop the ladder, phase, bandit and reward cases.
- DELETE these test files: `amendments`, `bandit`, `confound`, `dose-analysis`, `dose`, `lab`, `lapse`,
  `mrt-analysis`, `mrt`, `nap`, `probe`, `profile`, `report-generation`, `report`, `reversal`,
  `signature`, `srbai`, `year-review` and `cue`.
- `test/boundaries.test.ts` — drop ~37–75. Keep the headnote rule without `lab`, and add "no import of `lab/`, `partner/` or `cue/`".
- `test/brand-voice.test.ts:34,52` — drop `report.ts`.
- `test/initialise.test.ts` — no seed; `trial_start` is still written. No `CueService`.
- `test/render-path-cost.test.ts`, `test/session.test.ts` and `test/memory.test.ts` — no lab imports. `memory.test.ts` may keep its `probes` insert.

### Done when

- `grep -rn "Math.random" src` is empty, and stories 20–22 hold.
- Rollback: revert the commit. No data is touched.

## S09 — Verified, documented, released

Depends: all. Worker: inline.

- Rebase on `main`, which may now carry the interface-audit font/token step.
- Docs:
  - `STATUS.md` and `ROADMAP.md` (Sitting length ✅, opt-in ❄️ superseded);
  - `docs/plans/README.md`, with `experiment-suite-review` marked superseded;
  - a `JOURNAL.md` entry;
  - delete `grill-summary.md`.
- `src/whatsNew/index.ts`, v0.14.0 unless the owner says otherwise. The draft:
  1. "Choose your sitting length in Settings → Reading: short, standard, long or the whole chapter."
  2. "Your reminder is now a time you set, and it fires only if you haven't read."
  3. "The research experiments, check-ins and the next-day probe are gone."
- **Mandatory device checklist** (notification scheduling), run on the emulator or the dev app with synthetic data.
  Book the emulator through the orchestrator session first. `adb shell dumpsys alarm | grep com.sngugi.thread.dev` shows the pending alarms.
  1. Upgrade over v0.13.x data with a cue hour of 20, before 20:00 → Reminder shows 8 PM, and the alarms are today 20:00 plus 30 days, with no duplicates.
  2. −1h → all move to 19:00, and none remain at 20:00.
  3. Pause → none. Resume → back.
  4. Off → none. On → the permission prompt only if it isn't granted already.
  5. Deny permission (fresh install) → the page shows the message, nothing crashes, and reading works.
  6. Seal → `nudge-<today>` is cancelled, and tomorrow's remains.
  7. Set 2 AM → the alarm is on the next calendar day at 02:00.
  8. Unread at the hour (set it a few minutes ahead) → one notification: "You haven't read today yet."
  Record each result in `PROGRESS.md`. A failed or unrunnable item stops the run before the tag.
- `checks.json`: the `auto` checks are green in the gate. The `you` items wait for the owner's answers in `plan.html` Try it.
- Final audit (C4): an independent read-only review of `git diff main...feat/match-the-mockup` against `plan.html` + this file. Fix HIGH and MEDIUM.
- Redraw `plan.html` How it works as built. Open the PR and wait for green CI. Merge it at the verified head and tag v0.14.0 under standing authority, then update the Build queue issue. Then write `OUTCOME.md`.

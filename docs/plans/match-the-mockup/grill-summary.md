# Grill summary: match the mockup

Temporary handoff for `/plan`. Delete once the plan absorbs it.

## Framing

The owner asked for a reader-set sitting length, then widened it (2026-12-19):

- "I don't want to do this experiment stuff anymore tbh. it really overcomplicated the app"
- "I don't think the mockup even touched on anything experiment related right"
- "I've noticed that the shipped version doesn't match the mockup because it has
  a mish mash of some functionality that wasn't in the mockup"

So the problem, in the owner's words, is that the shipped app is a **mish mash**: v0.13.0 has the
edition design, plus older functionality the mockup never had. The experiments make up
most of it. The owner wants them gone, not behind an opt-in switch. Reader-set
sitting length was the original request and fits inside this change.

This supersedes the unapproved opt-in plan on `docs/experiment-suite-review`.

## Facts established from the repo

- The edition plan put experiments out of scope on purpose
  (`docs/plans/interface-audit/plan.html:154`: "retain the current lapse and
  report logic"). The audit warned against removing the UI while hidden
  dose, notification and research behaviour stays active (`audit.md:173`).
- These still run in v0.13.0 and are not in the edition mockup:
  - `BeforeYouRead` task list (lapse, probe, memory, updates): `src/flow/Flow.tsx`
  - `LapseZone`: cue repair, pause, partner hand-off after missed days
  - `ProbeZone`: E9 next-day probe
  - `SrbaiZone`, `YearReviewZone`, `ReportPrompt` + `PhaseChart`: at the end of a sitting
  - `AdaptiveSection`: in Settings → More
  - The lapse dose ladder (`src/lab/dose.ts`, `steps.ts`): silently cuts the reading
    to 20, 10, then 1 verse
  - E10 random dose arms from trial day 190
  - Adaptive cue timing (`src/notify/notifier.ts` imports `lab/bandit`, `lab/mrt`)
  - `lab/arrivalVisibility`: hides or shows the day and sitting counts per experiment
- The mockup's reminder (prototype `reminders` page): "Remind me if I have not
  read", a reminder time, Pause reminders. Completing the reading cancels that
  day's reminder. The returning scenario offers "Change my routine" only.
- The mockup has no sitting-length setting. Today: one chapter a day, split
  only above 60 verses (target 40 × 1.5) into balanced sittings at paragraph
  breaks (`src/text/sittings.ts`).
- Hard rules still apply: `events` is append-only, migrations are additive-only, and there's no
  `Math.random()`. Logged experiment history stays in the log.
- Owner context from the opt-in grill: misses come from life (camping, roster
  changes), not from app mechanics.

- **Two mockups, not one.** The edition mockup (`interface-audit/edition/`)
  is the shipped visual design. It has no experiments, but its Settings lists
  only Reading, Memory, Accessibility and About. It has no reminder, routine,
  backup, erase, partner or support rows. The first interactive prototype
  (`interface-audit/prototype.js`) has those utility pages, plus an opt-in
  `experiments` page with the probe and a report. So the edition mockup is
  not a full feature list.
- Sittings are rebuilt from the chapter on every load (`session.ts:243`).
  Only the index `meta.current_sitting` is stored, and it's clamped to the
  new sitting count.

## Resolved

Round 1 (2026-12-19), all as recommended:

1. **Scope:** remove everything not in the mockup: the Before-you-read task list,
   lapse coaching, the probe, the SRBAI check-in, the year review, the experiment report
   and phase chart, and the Adaptive settings. Remove the hidden logic too:
   the dose ladder, E10 dose arms, adaptive cue timing, and the E11/E12 count
   reversals. The past log stays. Journaled 2026-12-19.
2. **After missed days:** the next reading is the usual reading. The only thing
   shown is a quiet "Change my routine" link, as in the prototype's returning scenario.
3. **Reminder:** fires at a time the reader sets. "Remind me if I have not read" is
   cancelled once the day is read, and there's a Pause option. This is the prototype's reminders page.
   There's no adaptive timing.
4. **Sitting length:** still one chapter a day. The reader chooses the size
   long chapters split into. Short chapters are never merged.

Round 2 (2026-12-19):

5. **Older pieces also go:** the reading cue (After… / I read…), the cue
   check quiz (`AnchorValidation`), the partner hand-off (`src/partner`,
   `PartnerSection`) and the hold/tap seal preference (`SealModeSection`,
   E1). In the owner's words, "none of these are useful or core". Backup, restore, erase, translation,
   support and What's new stay. The first run already asks only Premise → Book.
6. **Sitting length:** four presets in Settings → Reading: Short ~20 · Standard
   ~40 (default) · Long ~60 · Whole chapter. The no-split threshold stays at
   1.5× the size. Glossary: CONTEXT "Sitting", "Sitting length".
7. **A change takes effect right away:** the unread rest of today's chapter
   re-splits at the new size, starting from the current unsealed sitting.
   Sittings already sealed stay as they are. (Not the recommendation; the owner chose it.)
8. **Lab code is deleted,** along with its tests. Git history keeps it. Experiment tables and
   events stay in the database and backups (the rules allow only additive migrations and an append-only log),
   but nothing reads or writes them. The trial-only hard rules in AGENTS.md
   (seeded PRNG for trial reconstruction, the `/src/lab` and `/src/partner`
   import rules) are retired. The PRNG is only used by experiments
   (`notifier.ts` E5 fallback via `lab/mrt`).

Derived (stated for confirmation, not asked):

- **Seal:** press-and-hold only. The automatic tap fallback when a screen
  reader or reduce motion is on stays. It's the §04 accessibility floor, not a
  preference (`SealZone.tsx:108`).
- **The reminder** moves to Settings → Reading → Reminder: an on/off switch, a time and
  Pause. With the cue gone, the post-miss "Change my routine" link becomes a quiet
  link to that Reminder page.
- **Day and sitting counts** always show. The E11/E12 hiding goes with the lab.
- **Support** still copies diagnostics, built without `lab/diagnostics`.

**Confirmed by the owner 2026-12-19** ("ok looks good"), including the derived
items above. Ready for `/plan`.

## Open threads

- Handoff: send the design outcomes to the session that's checking
  the app against the mockup on an emulator (owner's request).

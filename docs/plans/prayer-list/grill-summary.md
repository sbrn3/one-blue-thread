# Grill summary: prayer list

Temporary handoff state for `/plan`. Delete once the plan absorbs it.

## Framing

The owner's opening words (2026-12-17), before any structured question:

- The app is ultimately **a spiritual morning routine**. It helps them read the
  Bible, memorise verses, and pray for things and people.
- They want a place to track who they're praying for: **prayer points**, each
  with a **timeline** for when to pray about it.
- Examples (synthetic in any fixture; these are the owner's real people):
  - for the next week: someone's graduation, someone's concussion, someone's
    court case, a family;
  - **every month**: a person, open-ended;
  - **in March**: a person with an exam then, so a future window that starts later.

So three timeline shapes emerged unprompted: a window starting now, a recurring
rhythm, and a future dated window.

Answer to the open question: when a prayer point's **time is up, it simply no
longer appears on the prayer reminder list**. No ceremony at expiry.
("Prayer reminder list" is their own phrase: glossary candidate.)

## Context from the repo

- Descriptor today: "A quiet place to read Scripture." A prayer feature widens
  the product past reading, which the owner's "morning routine" framing implies.
- Scripture-first voice (`docs/CONTEXT.md`, `docs/BRAND.md`): the app never
  generates prayers. Prayer points would be the reader's own words, like
  headnotes.
- AGENTS.md already names prayer contact as private data: synthetic data only in
  mockups, fixtures and tests.
- "Before you read" is the existing single list of what's due before the
  reading (lapse, probe, memory, what's new). It's the obvious candidate home
  for what's due in prayer today; the memory library in the knot is the obvious
  model for a full list.

## Resolved

Round 1 (2026-12-17):

- **Order of the morning:** the owner said "read → memory verse → prayer".
  Prayer comes last. Memory passages currently sit in Before you read, *before*
  Scripture, so this needs clarifying (round 2).
- **A prayer point is one line in the owner's own words** with its own timing.
  No people or contact records; "Adam's family" and causes fit the same shape.
- **Daily interaction: just a list to read.** No Prayed tap, no done state, no
  counts or history of praying.
- **After expiry: kept under Past** in a Prayer sheet, where it can be looked
  back on or prayed for again. Not deleted automatically.

Round 2 (2026-12-17):

- **Sequencing: prayer is designed for after the illustrated-edition redesign**
  (`docs/plans/interface-audit/`, executing on `feat/illustrated-edition` in
  `thread-edition`, S04 of S17 done at time of writing). After it lands the app
  has three tabs, Read · Memory · Library, plus Settings; memory leaves Before
  you read for its own tab; the post-seal page becomes completion plus offers.
  This grill plans against that shape, not today's five-zone flow.
- **Monthly rhythm:** one date each month (e.g. the 1st), shown that morning only.
- **A dated event:** you enter the event date (e.g. the exam day); the point
  shows in the run-up to it. How long a run-up is open (round 3).
- **Open-ended points are allowed:** the end is optional; such a point stays
  until the owner moves it to Past.

Round 3 (2026-12-17):

- **Home: a fourth tab, Pray.** The ribbon becomes Read · Memory · Pray ·
  Library, so the tab order spells out the morning. Pray holds today's points,
  adding and editing, and Past. Journal entry to follow, with round 4's
  descriptor answer.
- **Run-up to a dated event: chosen per point** when adding it (the day only,
  3 days, a week, 2 weeks before), through the day itself, then Past.
- **No date: a length from today** (1 week, 2 weeks, a month), every morning,
  then Past.

So the timing a point can carry, as settled so far:

| Shape | Owner's example | Shows on | Leaves the list |
|---|---|---|---|
| Every morning, until I stop it | (standing prayer) | every morning | when moved to Past by hand |
| For a length from today | concussion, "next week" | every morning for 1 wk / 2 wk / a month | at the end of the length |
| Leading up to a date | exam in March | chosen run-up through the date | after the date |
| Monthly | Tim | one chosen day of each month | when moved to Past by hand |

Round 4 (2026-12-17):

- **Descriptor: revise later.** "A quiet place to read Scripture." stays; a
  separate brand pass revisits it. Nothing public changes in this feature.
- **Pray tab contents: today only, plus All and Past** one step away. No Coming
  up section.
- **No badge** on the Pray tab.
- **No prayer notification.** The cue brings the reader in.

Defaults taken without asking (the plan may revisit):

- Days follow the app's logical day (4 AM boundary).
- A monthly day past a short month's end falls on that month's last day.
- Prayer points are in the encrypted backup and erased by the unravel; never
  shared through the partner hand-off.
- Out: a verse attached to a point (offered in round 1, not chosen); people
  records; answered marks; history of praying.

## Terms

In `docs/CONTEXT.md` under **Prayer**: Prayer point, Timing, Pray, Past.
"Prayer reminder list" (owner's phrase) is what the Pray tab shows; no separate
term.

## Journaled decisions

- `JOURNAL.md` → "Decision 2026-12-17 — Prayer gets its own tab, after the
  illustrated edition".

## Confirmed

The owner confirmed the shared understanding on 2026-12-17 and asked for
planning to wait until the illustrated-edition redesign has merged.

## Open threads

- **Parked until the edition merges.** Then run `/plan` from `main`, re-reading
  the merged navigation (tabs, `src/state/navigation.ts`, `EditionRoot`) rather
  than the edition's plan docs.
- For `/plan`: add a ROADMAP "Under consideration" entry (grill may not edit
  ROADMAP).

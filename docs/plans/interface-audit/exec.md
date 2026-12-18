# Execute the illustrated edition of One Blue Thread

Grade: C4 — 17 sessions, app-wide navigation, a scheduler dependency and additive storage changes

## Protocol

After approval, use one fresh session per slice. Read AGENTS.md, this protocol, the assigned section, named files, `git status --short` and `git log --oneline -5`. Inspect bounded symbols, callers and nearest tests. Stop on confirmed scope. Re-scope unexpected ownership, dependencies or protected changes. Check diff stats before targeted diffs. No broad spec reads.

Budget 500 shared tokens, 1,200 per slice (2,000 maximum), 80 per PROGRESS.md result and 150 per handoff. Estimate UTF-8 bytes divided by four. Report one bounded result and stop.

## Standing decisions

- Use sibling `thread-edition` on `feat/illustrated-edition` from verified current main. Carry over the study without changing the original. Rebase the recipe if plans overlap. Commit, push, PR, merge and deployment need separate authority.
- One inline owner, no delegates. One proposed commit per numbered session, each after the preceding one. Integrate on the feature branch at S04, S08, S10, S14 and S17, then one final PR to main. Never release a partial migration.
- Failing behaviour test first, smallest green change, refactor. Preserve test/ui-contracts.test.ts guards. Use src/log/time.ts. No new network, real records, unseeded randomness or cross-boundary imports.
- After each focused run require `npm.cmd test -- --reporter=dot`, `npm.cmd run typecheck`, story coverage and owned diff only. Compare against the mockup on an authorised synthetic dev build. Record gaps honestly. Apply plan.html#verify at integration.

## Execution waves

123 distinct paths including 24 test files. Counts below include repeated edits. Each row owns exactly its Files list for that session. Shared files and owner preference make all work serial. No agent usage or token savings assumed.

| Task | Wave | Depends | Mode | Exclusive ownership | Files |
|---|---:|---|---|---|---:|
| S01 | 1 | — | inline | Scheduler adapter | 7 |
| S02 | 1 | S01 | inline | Typography and controls | 8 |
| S03 | 1 | S02 | inline | Reusable native artwork | 5 |
| S04 | 1 | S03 | inline | Native design checkpoint | 7 |
| S05 | 2 | S04 | inline | Offline text and attribution | 6 |
| S06 | 2 | S05 | inline | Storage and backup | 8 |
| S07 | 2 | S06 | inline | Review rules | 5 |
| S08 | 2 | S07 | inline | Review transactions and reports | 8 |
| S09 | 3 | S08 | inline | Memory hub and focused review | 12 |
| S10 | 3 | S09 | inline | Routing and logical day | 9 |
| S11 | 4 | S10 | inline | Reader, light and launch | 13 |
| S12 | 4 | S11 | inline | Verse study, bookmarks and notes | 8 |
| S13 | 4 | S12 | inline | Books, history and search | 10 |
| S14 | 4 | S13 | inline | Seal, cloth and journal | 12 |
| S15 | 5 | S14 | inline | Settings and recovery | 10 |
| S16 | 5 | S15 | inline | First use and setup | 9 |
| S17 | 5 | S16 | inline | Integration and outcome | 18 |

## S01 — Isolate the FSRS adapter

Depends on the owner approving implementation. Inline. Budget of 7 files, 3 focused suites and up to 10 turns. Stories 6, 7, 13, 22.

**high-effort** · First scheduler dependency and toolchain change. A TypeScript pass cannot establish Hermes compatibility.

### Files

- `.github/workflows/android-apk.yml` — MODIFY — setup-node ~71 and cache key if pinned. Move the build to Node 24 and confirm clean install, native SQLite test binding and Android export.
- `.github/workflows/dev-client.yml` — MODIFY — setup-node ~37. Match the release job. Record current local Node 24.15.0 and original CI 22.
- `package.json` — MODIFY — dependencies ~14. Pin ts-fsrs 6.0.1 only after checking the release, licence and imports. No optimiser, service or training library.
- `package-lock.json` — MODIFY — root dependencies ~10. Regenerate with npm on Node 24. Inspect ts-fsrs and srs-kit closure for Node-only APIs, runtime randomness, network and unexpected churn.
- `THIRD_PARTY_NOTICES.md` — MODIFY — dependency notices ~1. Include exact shipped licence text and attribution for both packages.
- `src/memory/scheduler.ts` — NEW — createScheduler ~1. Wrap the async DefaultScheduler factory behind one lazy promise, clear on failure. Expose pure preview and grade with explicit now, no implicit time or trial seed. Pin FSRS-7, preset weights, desiredRetention 0.90, learningSteps 1m/10m, relearningSteps 10m, allowModelOverride and enableFuzz false. Translate four ReviewRating values explicitly. Convert library dates to lossless epoch ms at the persistence boundary. Retain complete card and revlog, config version and stable cardId. Verify API against the [DefaultScheduler guide](https://open-spaced-repetition.github.io/ts-fsrs/guide/scheduler/default-scheduler).
- `test/scheduler.test.ts` — NEW — adapter contract ~1. Freeze inputs and clock. Check preview versus actual output for each state and grade, lapse after graduation, different histories, serialise and resume, repeatability and failure recovery. Follow test/leitner.test.ts.

### Tests and verification

`npx.cmd vitest run test/scheduler.test.ts test/boundaries.test.ts test/leitner.test.ts`

Baseline on unchanged main first. Record two cold launches and study prewarm count on an authorised dev build or record the gap. Isolate a reproducible blank frame before comparing launches. Use npx.cmd expo export --platform android --output-dir .device/fsrs-export once the proof imports the adapter in S04. Exercise preview→review on Hermes there. No production writes. Read src/memory/leitner.ts for the old intervals only. Verify the pinned version against [the package release](https://github.com/open-spaced-repetition/ts-fsrs/releases/tag/v6.0.1).

### Stop and recovery

Block adapter adoption on incompatible Node, Metro or Hermes, unapproved native dependencies, random behaviour or a different public API. Keep design work independent.

**Rollback** · Remove the isolated adapter and lock delta, restore both CI pins. No schema touched.

## S02 — Build the shared page and controls

Depends on S01. Inline. Budget of 8 files, 4 focused suites and up to 10 turns. Stories 1, 2, 19, 20, 21.

### Files

- `src/ui/tokens.ts` — MODIFY — tokens ~14. Keep the current palette and font keys. Add semantic reader paper, initial, review ink, reversed text, foil, four lighting palettes, gutter, hanging number, reading scale and width roles from plan.html#design. No literals in screens.
- `src/ui/controls.tsx` — MODIFY — ActionButton, ChoiceChip, IconButton ~26/69/102. Normalise busy, disabled, selected, pressed and focus states. Supply a ruled row and labelled field. Enforce a 44 pt minimum, multi-line growth and no colour-only status.
- `src/ui/Page.tsx` — NEW — Page, PageHeader, ActionBar ~1. One safe-area owner, constrained column, Back target, keyboard avoidance and growing fixed controls. Allow scroll body above the footer. Expose header focus and return refs.
- `src/ui/Sheet.tsx` — MODIFY — Sheet ~29. One host per active context, hardware Back to topmost route, focus entry and return, prevent background access. Preserve Android gesture root.
- `src/ui/FeedbackState.tsx` — MODIFY — ErrorState ~15. Reuse for pending, empty and retry with announced outcome and retained context.
- `src/ui/motion.ts` — MODIFY — useMotion ~21. Expose a default-false local preference via a tiny React context. Combine OS preference and local reduction, keep static final poses on change. Use existing motionMs for transitions.
- `test/ui-contracts.test.ts` — MODIFY — INTERACTIVE_CALLER_ALLOWLIST ~43. Review actual raw callers and size tokens. Preserve modal ancestry and font guards.
- `test/editionTokens.test.ts` — NEW — contrast table ~1. Compute ratios for all text and meaningful lines on actual fills plus selected, error and focus states. Follow test/motionTokens.test.ts.

### Tests and verification

`npx.cmd vitest run test/editionTokens.test.ts test/ui-contracts.test.ts test/fonts.test.ts test/motionTokens.test.ts`

Compare wrapped actions and paragraph samples at 320 and 768 pt, default and 200% text. Check reduced motion and hardware Back during transition.

### Stop and recovery

Do not add a renderer, second typography stack or weaken the source guards to allow nested modals.

**Rollback** · Revert unused primitives and token additions together. Keep the original call signatures until consumers migrate.

## S03 — Port the engraving and bindings

Depends on S02. Inline. Budget of 5 files, 4 focused suites and up to 10 turns. Stories 2, 3, 15, 20, 21.

### Files

- `src/ui/art/registry.ts` — NEW — sceneFor, bindingFor, lightFor ~1. Transcribe familyOf, plates, bindings and Auto thresholds from edition/mockup.html. Validate all CANON ids. Explicit overrides for Psalms, Mark, Ruth, Philippians, John and Genesis. Key by reference, never date. Keep src/ui/dye.ts dyeFor stable for historical threads.
- `src/ui/art/geometry.ts` — NEW — landscapePaths, emblemPaths ~1. Port the mockup’s landscape, relief cut and emblemFor path maths into pure grouped path data. Merge like strokes by layer. Cache bounded geometry by scene and detail, independent of light. No XML parsing, CSS filters or writing generated Scripture assets.
- `src/ui/art/Engraving.tsx` — NEW — Engraving ~1. Compose sky, ridges, water or field and foreground via react-native-svg. Reuse paths on cloth in gold. Keep vector ids unique. One short movement in an isolated group, static if reduced or already played. Reserve aspect ratio even if drawing is slow.
- `src/ui/art/Binding.tsx` — NEW — BookCover, OpeningMark, RecallMark ~1. Reuse gold border and emblem for covers and loader. Rosette and crossed threads are invariant across all questions. Keep art outside focus and labels outside art.
- `test/artRegistry.test.ts` — NEW — scene table ~1. Assert canonical coverage, all twelve art samples, chapter overrides, four light boundaries, stable paths across dates, unique keyed layers and bounded path counts. Follow test/loom.test.ts.

### Tests and verification

`npx.cmd vitest run test/artRegistry.test.ts test/loom.test.ts test/motionTokens.test.ts test/boundaries.test.ts`

Compare the twelve samples with edition/mockup.html#artwork. Profile with a viewport of covers and the longest cloth using the existing loom node budget as a separate bound. Strip decorative hatching first if costly.

### Stop and recovery

Stop if a geometry key varies by date, art requires a network, or the paths interfere with reading or reveal.

**Rollback** · Remove the new components. Preserve existing cloth, rail and dyes.

## S04 — Try the three real screens together

Depends on S03. Inline. Budget of 7 files, 4 focused suites and up to 10 turns. Stories 1, 2, 3, 6, 7, 15, 20, 21.

### Files

- `src/ui/ThreadTabs.tsx` — NEW — ThreadTabs ~1. Label Read, Memory and Library, selected ribbon and accurate count or absent badge, with a passed selection handler. No tab bar in focused recall.
- `src/flow/ChapterOpening.tsx` — NEW — ChapterOpening ~1. Title, numeral, translation, date and light actions, optional full-bleed Engraving, no clipped long names. Pass all behaviour in.
- `src/review/ReviewCard.tsx` — NEW — ReviewCard ~1. One prompt body in indigo, gold rosette, reveal or ratings pinned below. Controlled front, back, pending and error props. Distinct press identities so release cannot grade. Reflow to two rows at large text.
- `src/library/BookShelf.tsx` — NEW — BookShelf ~1. Windowed two-column covers, titles below, current-book resume as its own target, list alternative and action callbacks. Preserve the screenshot order for this fixture.
- `src/dev/EditionProof.tsx` — NEW — EditionProof ~1. Synthetic prop-only harness for these production components. Use bundled Psalm 23 and Psalm 119:105, four preferred covers and in-memory scheduler. Simulate returning to position and a learning retry. Never open SQLite.
- `App.tsx` — MODIFY — App ~25. Select the harness before AppRuntime only under __DEV__ and an explicit development flag. Keep font, safe-area and gesture roots. Remove the harness and flag in S17.
- `test/ui-contracts.test.ts` — MODIFY — INTERACTIVE_CALLER_ALLOWLIST ~43. Use the same drag recogniser for proof and production. Check tab, cover and reviewer targets, front privacy and separate answer/grade actions. Update exact allowlist only if necessary.

### Tests and verification

`npx.cmd vitest run test/ui-contracts.test.ts test/scheduler.test.ts test/artRegistry.test.ts test/fonts.test.ts`

Run the S01 Android export with the adapter imported, compare all three surfaces against edition/mockup.html on the dev variant. Compare one real vertical scroll and tap vs drag. Record any gaps. This is the first useful evaluation point before moving data.

### Stop and recovery

No schema activation until the reviewer runs on Hermes, the controls fit and first readable text is not delayed by decoration. Isolate any baseline launch failure.

**Rollback** · Disable the dev flag and remove the fixture. The shipped path remains unchanged.

## S05 — Make chapter results self-contained

Depends on S04. Inline. Budget of 6 files, 5 focused suites and up to 10 turns. Stories 3, 4, 6, 14, 19.

### Files

- `src/text/provider.ts` — MODIFY — TextProvider, BundledProvider, ChainedProvider ~13/36/65. Add a result-returning chapter resolver yielding verses, actual source id and attribution together. Capture from the winning provider within the same request. Keep getChapter for compatibility. Never read mutable lastUsed after another request.
- `src/text/index.ts` — MODIFY — createTextProvider ~43. Pass explicit provider identifiers with the bundled fallback, re-export resolver. Resolve one complete range in a single translation. Reject holes and empty responses or visibly offer WEB for the entire range.
- `src/text/sittings.ts` — MODIFY — buildDailyPortion ~75. Carry source per chapter across joins and splits without changing cut boundaries or Verse identity. Retain compatibility for simple provider fakes.
- `src/state/session.ts` — MODIFY — loadPortion, useSession.load ~42/73. Thread through chapter metadata, preserve the generation guard and the original daily portion on rejected or stale requests. No new book events on retry.
- `test/text.test.ts` — MODIFY — ChainedProvider cases ~1. Race delayed licensed and offline calls in opposite orders. Check chapter source, notice, incomplete range and retry.
- `test/sittings.test.ts` — MODIFY — buildDailyPortion ~1. Assert repeated verse numbers across two chapters and mixed-source joins remain distinct and attributed.

### Tests and verification

`npx.cmd vitest run test/text.test.ts test/sittings.test.ts test/session.test.ts test/esv.test.ts test/translationService.test.ts`

Exercise WEB offline with interleaved Read, Library and reviewer requests. Ensure the existing licensed cache is the only store of fetched Scripture. Fakes cannot certify live keys.

### Stop and recovery

Do not infer a translation from the current preference, change provider permissions or mix fallback text into an answer.

**Rollback** · Revert the additive resolver with its consumers before activating the new views.

## S06 — Migrate data and prove recovery

Depends on S05. Inline. Budget of 8 files, 5 focused suites and up to 10 turns. Stories 5, 8, 9, 10, 11, 12, 13, 16, 18, 22.

**high-effort** · Schema, restore and reset must agree, including backups produced before the cloze ladder.

### Files

- `src/log/schema.ts` — MODIFY — MIGRATIONS ~298. Append V15 if still next. Add review_cards (non-reusable integer card_id allocated above both active and historical maxima, unique passage_id, revision, mode, state, raw model version and serialised card, due_ms, due_day, paused, buried_until, introduced_day), review_history (event_id, card_id, action, linked event, rating, clock, revlog, before/after, config), review_session (singleton version, day, ordered ids, current id/revision, side, source, undo snapshot, admissions), bookmarks and passage_notes (own ids and canonical ranges, timestamps, note text only on notes). Index eligibility and deduplicate bookmarks by exact range. No change to events, v14 headnotes or old columns. No cascades into history.
- `src/log/types.ts` — MODIFY — EventType ~4. Add recall_undone, recall_paused, recall_resumed and recall_buried. Keep Grade and probe payload untouched. Only Log.write stamps events. Record exact rating in review_history.
- `src/memory/importLegacy.ts` — NEW — importLegacy ~1. Idempotent insert of missing promoted ids as legacy-due placeholders, ordinary candidates remain unscheduled. Preserve due_date, rung or effectiveRung, box, source, marked_at, held_since and ids. If due_date is absent show the promoted row as due today. Pre-v12 rung follows effectiveRung. Use an import marker in meta. After activation import only on v1 restore. Treat a v2 snapshot made before activation as uninitialised if it lacks the marker and has no model rows. Cohort marker distinguishes imported from new. No inferred ratings, synthetic repetitions or changes to historical events. Caller owns transaction.
- `src/backup/dump.ts` — MODIFY — BackupDump, BACKUP_TABLES, buildDump, restoreDump ~7/25/32/49. Emit inner format 2, accept 1 and 2. Keep outer StoredFile and crypto unchanged. Include all five tables, reject incomplete v2, malformations and incompatible scheduler versions before replacement. Validate references and monotonic card ids against tombstones. Import v1 inside restore transaction after old rows. Reject unsafe downgrades. Validate v1 required tables too, allowing historically absent additions. Validate backup row keys against live columns before composing SQL. Explicitly exclude cached chapter bodies from new fields.
- `src/reset/index.ts` — MODIFY — RESET_TABLES ~7. Wipe all five on an explicit whole reset, retain schema. No new path for deleting log rows.
- `test/schema.test.ts` — MODIFY — migrate ~1. Build a real v14 db with two ranges in one chapter and mixed marks. Inject a failure, then retry twice with unchanged seeds, dates, event bytes and chapter cache.
- `test/backup.test.ts` — MODIFY — buildDump/restoreDump ~130. Explicit pre-v12 and v14 format-1 fixtures, v2 plain and encrypted round trips, resumed answer, undo, duplicate ids, dropped tables, corrupt JSON and failed rollback. Check next generated card id after restore of deleted highest id.
- `test/reset.test.ts` — MODIFY — RESET_TABLES ~1. Exercise all tables, orphan history, full wipe and retry. Follow test/util/testDb.ts openTestDb.

### Tests and verification

`npx.cmd vitest run test/schema.test.ts test/backup.test.ts test/reset.test.ts test/log.test.ts test/boundaries.test.ts`

Validate old file, recovery snapshot and v2 encrypted round trips before any live use. Ensure tombstones can never attach to a reused passage id. Activation of in-place import belongs to S09. No interim releases from here through cutover.

### Stop and recovery

On data loss, nested SQLite transactions, orphaned live cards, unsupported payload or non-additive SQL halt activation and keep the source copy.

**Rollback** · Before activation leave new tables unused. After v2 writes keep the compatible reader and fix forward, never install an old writer over the database.

## S07 — Define queue order, time and card actions

Depends on S06. Inline. Budget of 5 files, 6 focused suites and up to 10 turns. Stories 5, 6, 7, 8, 9, 10, 11, 12, 13.

### Files

- `src/memory/queue.ts` — NEW — deriveQueue, revalidate, nextWake ~1. Pure functions over cards, injected clock, logicalDate and session. Ready learning and relearning first, due reviews including imported placeholders second, admitted new last. Stable due then card_id sort. Preserve valid current and side across refresh. No repeat until due. Exact due_ms for steps, future review at logicalDate of FSRS dueAt, clamped to at least next logical day. Persist raw dueAt separately. Recompute eligibility at foreground, wake, clock jump and action.
- `src/memory/reviewPolicy.ts` — NEW — previewChoices, applyRating, suspend, bury, advanceHint ~1. Use the same scheduler and policy both sides. Uninitialised legacy or new cards start model history at first real rating via newCard. Use due_day to protect the first appointment. No fake elapsed history. Hard holds hint level, Again steps back, Good/Easy advance one on graduation or successful review. Full recall bypasses masks. Bury until next logical day without touching schedule, pause until resumed.
- `src/memory/ladder.ts` — MODIFY — effectiveRung, nextRung ~13/24. Keep existing cloze masks and bounds. Add four-rating presentation helper if required. Never send the old three grades into FSRS.
- `test/queue.test.ts` — NEW — ready, waiting, quota, paused, buried, empty, all done ~1. Cover overdue, tied instants, a 03:59 miss, travel, missed days, resume after process death, same-day retries, duplicates and cap. Use test/time.test.ts patterns.
- `test/reviewPolicy.test.ts` — NEW — choices ~1. Check all four previews, legacy first answer, full recall, mask progression, disabled actions and lapse. Compare exact timestamps at the same input instant.

### Tests and verification

`npx.cmd vitest run test/queue.test.ts test/reviewPolicy.test.ts test/scheduler.test.ts test/ladder.test.ts test/cloze.test.ts test/time.test.ts`

Use the old recall_cap (1–10, default 2) as the suggested number of new cards in a batch. Do not auto-admit candidates. Start learning admits a single card immediately. Book-end multi-picks over the suggestion offer Start all or keep the remainder in Later. Due and relearning cards are never capped. Label counts accordingly. Do not auto-promote saved passages.

### Stop and recovery

Reject a policy that hides a due card, postpones a ready retry to tomorrow or falsely marks an interrupted queue done.

**Rollback** · Revert the pure queue and grading policy. No stored review has yet changed.

## S08 — Commit and undo a review atomically

Depends on S07. Inline. Budget of 8 files, 7 focused suites and up to 10 turns. Stories 5, 6, 7, 8, 9, 10, 11, 12, 13, 22.

**high-effort** · Atomic schedule, history and session with the existing synchronous SQLite driver.

### Files

- `src/memory/reviewStore.ts` — NEW — ReviewStore ~1. Own open, reveal, preview, rate, undo, exit, resume, pause, bury and expiry. Persist minimal session ids, side, version, source and undo, no verse text. After async answer load validate id, revision, source, complete range and side. Inside one SqlDb.tx compare expected session version, card revision, eligibility and logical day. Recompute at actual click. Refresh stale interval labels if displayed choices changed. Write next card, rung, log event, linked review_history and next session together. Get the event id immediately after Log.write through last_insert_rowid() on this connection. Reject stale and double taps. Publish after commit.
- `src/memory/memory.ts` — MODIFY — Memory.add/promote/learnRange/editRange/reset/remove ~117–217. Add transaction-internal helpers so one outer owner changes passage, matching card, queue and history with no nested tx. Retain range uniqueness, E4 source and previous mark semantics. Convert an exact Later match in place, and avoid inserting a second mark. Edit keeps schedule, invalidates stale undo and closes reveal. Reset explicitly restarts, deletion unlinks this id only. Expose recallCap as a batch suggestion, with no enforcement on due reviews. After S09, block legacy grade/due for activated installs. Cases with no activation marker remain testable until the transition.
- `src/state/memoryEpoch.ts` — MODIFY — useMemoryEpoch ~1. Notify all consumers once per successful mutation. Error leaves the previous answer visible with retry.
- `src/lab/analysis/yearReview.ts` — MODIFY — buildYearReview, verdictFor ~69/46. Preserve historical Leitner results, label the metric legacy and suppress retention conclusions for mixed or FSRS data. Identify transition via meta, no importing UI. Do not change assignments or phase decisions.
- `src/flow/YearReviewZone.tsx` — MODIFY — YearReviewZone ~17. Clearly describe incomparable periods. Never present blank FSRS history as failed recall.
- `test/reviewStore.test.ts` — NEW — ReviewStore ~1. Inject errors at every write, reopen, retry, simultaneous taps, stale reveal, resume, undo after last card, id reuse and missing translation. Use test/util/testDb.ts, test/log.test.ts and test/memory.test.ts. Verify zero seal, dose, probe, seed or notification effects.
- `test/memory.test.ts` — MODIFY — promote/learnRange/retention ~1. Add edit, delete, reset, duplicate and orphan coverage.
- `test/year-review.test.ts` — MODIFY — buildYearReview ~71. Legacy, new, mixed, zero evidence and post-day-366 cases.

### Tests and verification

`npx.cmd vitest run test/reviewStore.test.ts test/memory.test.ts test/year-review.test.ts test/queue.test.ts test/log.test.ts test/reconcile-steps.test.ts test/boundaries.test.ts`

Undo last rating or pause/bury restores prior schedule, side, queue, admission count and rung with fresh revisions. Append compensating event and history link, never mutate prior records. Invalidate on a conflicting mutation, rollover or reset. Persist across ordinary exit and same-day restart. Log recall_shown once per real presentation, never an overview or resumed re-render.

### Stop and recovery

Fail closed on corrupt model payloads or clock mismatch. A failed transaction may not advance the visible card or alter evidence.

**Rollback** · Freeze new grading and retain compatible reads. Restore pre-action state through compensation or a tested forward repair.

## S09 — Replace both grading paths

Depends on S08. Inline. Budget of 12 files, 7 focused suites and up to 10 turns. Stories 1, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 20.

**high-effort** · Existing memory creation, legacy migration and both interactive graders must switch as one.

### Files

- `src/services/index.ts` — MODIFY — createServices ~46. Expose ReviewStore with lazy scheduler and one clock. Expose activateReviews for the caller in AppRuntime to run once after tidyMarks and before interactable review on a migrated database. Never reimport an already activated v2 store. Set transition marker once. Never block Read on the scheduler promise.
- `src/knot/MemoryModal.tsx` — MODIFY — MemoryModal ~77, startReview ~161, grade ~192. Extract named MemoryHome page for overview, counts, Browse, card detail, saved for later and creation. Temporarily keep a single host under Knot. Replace passage snapshots with ids. Rename the cap selector to suggested batch size, with no daily suppression. Include explicit early review with consequence text and non-writing Preview. Surface first use, waiting, quota, suspended and done states.
- `src/knot/PassagePicker.tsx` — MODIFY — PassagePicker ~43. Back through range, explicit mode, Edit, Save for later, Start learning, invalid/duplicate and retry preserving inputs. Picker saves must not count as E4 marks.
- `src/memory/memory.ts` — MODIFY — Memory.marked/add ~136/145. Distinguish unscheduled picker saves with source added from reading marks. Include both in Later, exclude picker saves from E4 and book-end offers. Route all new promotions through transactional card creation. Guard the old grade method once activation is marked.
- `src/flow/RecallZone.tsx` — MODIFY — RecallZone ~57. Replace array rendering with a focused controller over ReviewStore and ReviewCard. Load the exact attributed range via src/text/provider.ts. Use toCloze and hintStyle, preserve blank accessibility labels and hide answers from the tree. Guard request generations, pause or invalidate on provider change. Pass explicit early-review intent for eligibility exceptions. Render fixed actions and idle wait timer. When source or reference changes while an answer is revealed, return to the question before grading. Re-check on foreground, never auto-grade.
- `src/review/ReviewCard.tsx` — MODIFY — ReviewCard ~1. Rightward reveal at 28% width with tap equivalent, cancel vertical scroll or partial drag. Never let that touch reach ratings. Prevent key-repeat and double submit. Render difficulty controls in reading order and announce next reference. Expose native accessibility actions and normal focus activation.
- `src/flow/Flow.tsx` — MODIFY — Flow ~545–611/806. Remove recall_shown_today writes, inline grading, cap and duplicate due path. Remove the Memory input via an empty due list until S11. Leave ProbeZone completely separate.
- `test/ui-contracts.test.ts` — MODIFY — recall cloze ladder contracts ~217. Replace array/step widget assumptions with single focused question, hidden words, preserved fallback labels and distinct grade boundary. Audit raw control callers.
- `test/reviewStore.test.ts` — MODIFY — open ~1. Add explicit early review, preview purity, interrupted answer loading, pending-grade exit, one real presentation and post-activation legacy refusal.
- `App.tsx` — MODIFY — AppRuntime ~96. Activate reviews after tidyMarks in the existing boot path. Block mutation until ready and surface a scoped Memory retry on failure. No simulated grade.
- `src/flow/DismissalZone.tsx` — MODIFY — DismissalZone ~63. Apply the suggested batch size to book-end multi-picks via an explicit choice before calling promote. Leave any remainder in Later.
- `src/knot/Knot.tsx` — MODIFY — Knot ~140. During transition source the Memory opener count from the new queue and refresh it after commit. Never ask the old scheduler.

### Tests and verification

`npx.cmd vitest run test/reviewStore.test.ts test/ui-contracts.test.ts test/memory.test.ts test/passageRange.test.ts test/cloze.test.ts test/probe.test.ts test/probe-span.test.ts`

Compare review against edition/mockup.html for a short cloze, whole passage, 22 verses, delayed retry and last-card undo. Search all src callers of Memory.grade and Memory.due. Only ReviewStore may advance a card. Confirm mark vs picker filtering in the book-end and study surfaces. No hidden Skip wait. Keep the old Memory row linked until S10.

### Stop and recovery

Block any build with two live graders, inconsistent review counts, an answer in hidden accessibility text or timer-based auto-grading.

**Rollback** · Close grading and fix the compatible controller. Retain all v2 state and undo history. Never reactivate the old grader.

## S10 — Give each practice a stable home

Depends on S09. Inline. Budget of 9 files, 7 focused suites and up to 10 turns. Stories 1, 2, 4, 8, 9, 11, 12, 13, 15, 19, 20.

### Files

- `src/state/navigation.ts` — NEW — reduceRoute, onBack ~1. Typed Read, Memory, Library stacks plus focused review and one contextual sheet. Store ids, caller and scroll anchor keys. Protect dirty exits, pop child first, then close context, then return to caller. Never route from a stale generation.
- `src/ui/EditionRoot.tsx` — NEW — EditionRoot ~1. Own tab ribbon, routes, hardware Back, hidden pane accessibility, focus restoration, bottom inset, selected status bar and review overlay. MemoryHome comes from src/knot/MemoryModal.tsx. Wire BookShelf to CANON and existing BookPicker/ChapterViewer where valid until full Library routes arrive in S13. Keep Read mounted but inert offscreen.
- `App.tsx` — MODIFY — AppRuntime ~53/75/118. Compose EditionRoot around existing services. Preserve boot ordering and one app_open per real boot. On foreground and a live 4 AM transition, use logicalToday and run existing reconcile plus reports once for a changed day before refreshing the session. Do not duplicate backup, app_open or notifications on tab and translation changes. Clear stale sessions after restore.
- `src/flow/Flow.tsx` — MODIFY — Flow ~66/91/229. Accept active and logical day props. Suppress offscreen layout/scroll logging, repeated probe exposure, prewarms and seal. Refresh stale day with loadGeneration and reset day-specific guards. Preserve dirty drafts before any re-key.
- `src/knot/Knot.tsx` — MODIFY — Knot ~69. Receive the same logical day and settings opener. Retire embedded Memory host, strip and duplicated counts once the tab works. Preserve existing non-Memory pages until relocation.
- `src/knot/MemoryStrip.tsx` — DELETE — MemoryStrip ~15. Remove the redundant entry only after consumers point to Memory.
- `src/knot/MemoryModal.tsx` — MODIFY — MemoryHome ~77. Remove temporary modal wrapper, keep internal page stack and return action. Exit review saves side, focus and queue before returning.
- `test/ui-contracts.test.ts` — MODIFY — allowlist and modal invariants ~43/217. Replace the one-memory-modal assertion with no modal inside MemoryHome, one host above routes and no stale allowlist entries.
- `test/navigation.test.ts` — NEW — reduceRoute ~1. Include day change and foreground race, protected draft, focus target, stale responses, restored source and post-seal launch. Follow test/session.test.ts.

### Tests and verification

`npx.cmd vitest run test/navigation.test.ts test/ui-contracts.test.ts test/session.test.ts test/reconcile-steps.test.ts test/time.test.ts test/launch-hang.test.ts test/reviewStore.test.ts`

Return Read→Memory→Read without another app_open, reading_start, sync job or hidden focus node. A due badge must match the count in Memory. A Memory error must leave reading usable.

### Stop and recovery

Keep routing changes local to the shell. No replacement navigation package, nested modal, phantom reader activity or second boot.

**Rollback** · Revert the shell to the S09 entry while retaining the FSRS-backed reviewer and compatible reads.

## S11 — Restore the line the reader left

Depends on S10. Inline. Budget of 13 files, 8 focused suites and up to 10 turns. Stories 1, 2, 3, 4, 12, 13, 14, 20, 21.

### Files

- `src/flow/readingPlace.ts` — NEW — anchorAt, restoreAnchor ~1. Key the first visible verse by book, chapter, verse, sitting and within-verse fraction. Persist bounded reference-only meta on scroll end, tab exit and background, never per frame. Restore after measurement and fonts, clamp missing or stale ids to the nearest valid verse. Preserve same-day sealed reference separately from tomorrow’s cursor.
- `src/ui/Appearance.tsx` — NEW — Appearance, useAppearance ~1. Meta-backed Aa sizes, artwork visibility, reduction and Auto/Dawn/Day/Dusk/Night. Use local clock once per opening, independent of review or logical day. Apply palettes to reader and linked sheets and neutral dark variant to review. Honour OS reduction. Date and sky open picker. Horizontal preview commits on release, vertical cancels.
- `src/flow/Flow.tsx` — MODIFY — Flow ~70/229/707. Use the useMotion hook and measured tab viewport. Restore place without firing user progress, respect existing reading floor and one-verse fit, preserve same-session guards. Replace SCROLL_PAD_LEFT ~974 with single inset plus rail. Hide old mixed-list memory and update rows, expose updates in Settings. Keep pending lapse and experimental probe functional and clearly labelled when due.
- `src/flow/ArrivalZone.tsx` — MODIFY — ArrivalZone ~92. Adopt ChapterOpening, edition numeral and running title, cue when configured, translation selector, actual portion and day/sitting visibility. Compact only after heading leaves viewport.
- `src/flow/ScriptureZone.tsx` — MODIFY — ScriptureZone ~25/121. Hanging verse numbers, Newsreader and a safe first grapheme initial on opening. Preserve verbatim text, term offsets, accessible words and source notice for each chapter. Use chapter-qualified ids in keys, callbacks, focus map, markers, selection and layout. Group terms by chapter before visibleTermCues. Forward the complete reference through Flow to avoid ambiguous verse numbers.
- `src/flow/ThreadRail.tsx` — MODIFY — ThreadRail ~45. Bind woven edge to scroll and measured seal line, reserve no duplicate gutter. Preserve src/ui/rail.ts limits.
- `src/ui/LaunchWeave.tsx` — MODIFY — LaunchWeave ~72. Book emblem and threads while genuinely pending. Ready, retry and error release immediately, no minimum duration. Keep splash release, watchdog and static fallback.
- `src/flow/beforeList.ts` — MODIFY — BeforeKind, BEFORE_ORDER, buildBeforeYouRead ~10/50. Remove retired kinds. Retain original E9 and lapse order and open defaults.
- `test/beforeList.test.ts` — MODIFY — buildBeforeYouRead cases ~1. Assert just the two eligible activities. No empty wrapper.
- `test/readingPlace.test.ts` — NEW — anchorAt ~1. Include very long Psalm, merged chapters with repeated verse numbers, type reflow, stale anchor, active tab and one-verse fit. Follow test/readingProgress.test.ts.
- `src/flow/BeforeYouRead.tsx` — MODIFY — DOT and related colour map ~19, BeforeYouRead ~95. Remove retired memory and update keys. Preserve actual lapse and probe exposure and Back semantics.
- `test/ui-contracts.test.ts` — MODIFY — INTERACTIVE_CALLER_ALLOWLIST ~43. Check date, sky, typography and artwork controls. Delete stale raw callers.
- `src/ui/EditionRoot.tsx` — MODIFY — EditionRoot ~1. Provide appearance preferences and the local reduction context to every tab and overlay.

### Tests and verification

`npx.cmd vitest run test/readingPlace.test.ts test/readingProgress.test.ts test/beforeList.test.ts test/rail.test.ts test/arrivalVisibility.test.ts test/motionTokens.test.ts test/startupTiming.test.ts test/render-path-cost.test.ts`

Test the route stack with no activity due, with a lapse and with the separate E9 probe. Ensure changes to BeforeInput and renderBody compile through BeforeYouRead. Verify a scroll produces no provider calls, repeated full lexicon scans or repeated SVG generation.

### Stop and recovery

Hold if the initial changes words, a numeral collides, loading masks retry, or an automatic scroll can unlock an unread seal.

**Rollback** · Restore prior opening, spacing and rail without dropping anchors or changing the daily portion.

## S12 — Make every verse action reversible

Depends on S11. Inline. Budget of 8 files, 7 focused suites and up to 10 turns. Stories 4, 5, 6, 14, 15, 16, 20.

### Files

- `src/library/entries.ts` — NEW — saveBookmark, savePassageNote, listEntries ~1. Canonical references only for bookmarks. Idempotent unique range, undo removal. Store independent verse notes by id and keep them distinct from v14 daily headnotes. Merge by kind/id for Library, with stable pagination and editing through the correct repository. Never synthesise a seal or E4 mark.
- `src/study/VerseContextSheet.tsx` — MODIFY — VerseContextSheet ~35/104. One local drill-down stack for note, profile, theme, introduction, linked resources, term and article. Add bookmark, write, Add to Memory and Later as separate labelled actions. Preserve caller and range on dismissal. Use useMotion.
- `src/flow/Flow.tsx` — MODIFY — context actions ~470–534. Route selection by actual chapter. Keep focus and anchor when returning, enforce single-chapter ranges across merged portions. Hand reference to MemoryHome for explicit preview and save. Preserve genuine reading marks in markCandidate and bump epochs.
- `src/flow/HeadnoteSheet.tsx` — MODIFY — HeadnoteSheet ~43. Own draft by record key across range subpages. Guard Back, backdrop and Android dismissal. Route daily writes to saveHeadnote and independent notes to entries. Use useMotion.
- `src/ui/HeadnoteEditor.tsx` — MODIFY — HeadnoteEditor ~31. Retain MAX_HEADNOTE, no silent deletion on blank save, confirmed removal, clear save success and failure.
- `src/state/headnoteEpoch.ts` — MODIFY — useHeadnoteEpoch ~1. Refresh Library, historical chapters and editor after a committed change only.
- `test/entries.test.ts` — NEW — listEntries ~1. Distinguish same-day notes on two chapters and the seal record. Include identical references, no cross-chapter leakage, draft survival and destructive cancel. Use test/headnote.test.ts and test/study-selection.test.ts.
- `test/ui-contracts.test.ts` — MODIFY — INTERACTIVE_CALLER_ALLOWLIST ~43. Recheck VerseContextSheet, HeadnoteSheet and HeadnoteEditor after action and confirmation changes.

### Tests and verification

`npx.cmd vitest run test/entries.test.ts test/headnote.test.ts test/study-selection.test.ts test/study.test.ts test/cueTermsFastPath.test.ts test/memory.test.ts test/passageRange.test.ts`

Exercise study note→linked term→Back→same verse, interrupted range edit, duplicate bookmark, and passage promotion without a duplicated E4 event. Use only verbatim source material and existing attribution.

### Stop and recovery

Do not close an unsaved draft on error, fabricate a sealed day or move the active reading when returning from a study article.

**Rollback** · Hide the new entry actions while retaining all rows and their backup support.

## S13 — Restore the illustrated Library

Depends on S12. Inline. Budget of 10 files, 7 focused suites and up to 10 turns. Stories 1, 2, 4, 5, 14, 15, 16, 20.

### Files

- `src/library/Library.tsx` — NEW — Library ~1. Books, Headnotes and Saved, blue underline and icon actions. Current book first, recent books next, then remaining canon. Wire BookShelf, all 66 books, history, contents, overview, introductions and Dictionary. Persist layout preference and retain in-session query and offset per tab. Use listEntries and epoch updates, real empty states and search with no matches.
- `src/library/search.ts` — NEW — findReferences, orderBooks ~1. Resolve canonical and display names, numbered books and chapter/verse bounds via CANON and bundled indexes. Query personal notes and bookmark references locally. Avoid scanning all Bible text or fetching licensed chapters for search.
- `src/library/BookShelf.tsx` — MODIFY — BookShelf ~1. Cover opens chapters by tap or horizontal pull. Dedicated blue reference opens the saved anchor in either layout. Completion check requires actual book_finish. Keep vertical scrolling and list alternatives.
- `src/ui/EditionRoot.tsx` — MODIFY — EditionRoot ~1. Replace preliminary shelf with Library stack. Route current anchor to Read and ordinary chapter navigation to a separate browse context.
- `src/knot/HistoryModal.tsx` — MODIFY — HistoryModal ~55. Retain listHistoryPage cursor and query on return. Host contents and historical viewer in one page stack. No second modal above the first.
- `src/knot/ChapterViewer.tsx` — MODIFY — ChapterViewer ~33. Accept discriminated history or browse reference. Use per-result attribution, retry, next chapter and linked study actions. Only history mode edits a matching seal. Browse mode must not call session.load or seal. Keep change of reading hidden until the command is available.
- `src/knot/BookContents.tsx` — MODIFY — BookContents ~29. Preserve separate readings, gaps and overview, open the matching origin, refresh on return.
- `src/study/DictionaryLibrary.tsx` — MODIFY — DictionaryLibrary ~10. Move standalone search, article trail, introductions and licence details under Library with Back restoring search.
- `test/ui-contracts.test.ts` — MODIFY — modal guard ~160. Test actual host ancestry after converting pages, retain a non-vacuous modal discovery check and audit raw controls.
- `test/library.test.ts` — NEW — search and ordering ~1. Follow test/history.test.ts. Cover all book ids, long labels, Psalm aliases, ordinal names, bad bounds, first/last chapters, stale history, and separate resume vs browse intents.

### Tests and verification

`npx.cmd vitest run test/library.test.ts test/history.test.ts test/entries.test.ts test/headnote.test.ts test/overviews.test.ts test/ui-contracts.test.ts test/study.test.ts`

Compare the shelf to the owner's image and edition/mockup.html. Two illustrated columns by default on phone with four major covers visible at reference scale. Verify 320 pt, 200% text, empty personal collections and tablet. The current label must be a real second target.

### Stop and recovery

Prevent false seals, cross-book note editing, a forced one-column shelf at default size or a scroll hijacked by a cover pull.

**Rollback** · Point Library to the working shelf and preserve entries, query and cursor data.

## S14 — Make finishing a reading reliable

Depends on S13. Inline. Budget of 12 files, 8 focused suites and up to 10 turns. Stories 2, 3, 4, 5, 12, 13, 15, 16, 17, 18, 21, 22.

**high-effort** · The stored cursor already advances during seal while the visible passage does not.

### Files

- `src/state/session.ts` — MODIFY — useSession.load/seal/pickNextBook ~73/127/195. Validate expected day, reading id, in-flight and already sealed before writes. Commit seal, deriveDayRow, read reference and next cursor in one db.tx without nesting rebuildDays. Retain the sealed reference on relaunch and advance only for the next logical reading. Confirm Make this my reading with book, chapter and effect. Before any reading_start it may replace today after successful load. Once started or sealed, stage it in meta for next day. Preserve history and disclose any queued-book replacement.
- `src/knot/ChapterViewer.tsx` — MODIFY — ChapterViewer ~33. Send validated pending change to session command, label today vs next day accurately and show cancel, failure and success.
- `src/flow/Flow.tsx` — MODIFY — handleSeal ~295, dismissal ~878. Only animate and call cancelToday after commit. Report failure and unlock retry. Present completion immediately, offers separately. Preserve monthly questions, pending reports, book-end multi-pick and next-book choice without forcing a response. Never set dismissed flags on exit alone.
- `src/flow/SealZone.tsx` — MODIFY — SealZone ~66. Visible floor explanation, hold progress, cancellation, two-tap alternative, accessible target and repeated press guard. Preserve existing profile rules.
- `src/flow/bolt.ts` — MODIFY — deriveBolt ~17. Support a specific finished book window for the journal in addition to current-book lookup. Never count the previous book’s final seal on the next cloth.
- `src/flow/WeaveZone.tsx` — MODIFY — WeaveZone ~49. Reprint the sealed scene in gold with existing Cloth geometry and truthful gaps. One new row only on fresh completion. Never replay on ordinary return.
- `src/flow/DismissalZone.tsx` — MODIFY — DismissalZone ~63. Optional note, learning, read again, contents, next book and Done. Preserve pending options on re-entry. Use clear labelled links to reports.
- `src/flow/dismissalReadiness.ts` — MODIFY — isDismissalReady ~20. Treat pending tasks as offers. Derive readiness from committed completion and no in-flight mutation.
- `test/dismissalReadiness.test.ts` — MODIFY — readiness ~1. Replace prerequisite assumptions with immediate completion and unresolved offers.
- `test/session.test.ts` — MODIFY — seal ~1. Assert duplicate tap, 4 AM race, transaction rollback, latest seal, switch, deferred book pick, split/merged reading and relaunch.
- `test/bolt.test.ts` — MODIFY — deriveBolt ~1. Check final row, first row of next book, missed day, lapse and same-book reread.
- `test/ui-contracts.test.ts` — MODIFY — INTERACTIVE_CALLER_ALLOWLIST ~43. Audit adjusted end-of-reading controls and role and label coverage.

### Tests and verification

`npx.cmd vitest run test/session.test.ts test/bolt.test.ts test/dismissalReadiness.test.ts test/loom.test.ts test/weaveLayout.test.ts test/fellLine.test.ts test/headnote.test.ts test/notify.test.ts`

Compare against the journal scene after sealing a short, merged and final sitting. Exercise existing E1 tap and hold, accessible two-tap and cancelled holds. No automatic new reading on the sealed day.

### Stop and recovery

Stop on changed lab assignments, duplicate daily seals, lost next cursor or a dismissed survey that was never answered.

**Rollback** · Retain persisted seals and cursor. Revert the new completion view and disable pending switches while repairing replay forward.

## S15 — Flatten Settings and protect private actions

Depends on S14. Inline. Budget of 10 files, 10 focused suites and up to 10 turns. Stories 1, 3, 12, 13, 14, 18, 19, 20, 22.

### Files

- `src/knot/Knot.tsx` — MODIFY — Knot ~69. Keep the gear, Support-only attention, one modal root and gesture context. Replace nested disclosures with a short grouped index opening individual pages. Remove duplicate history and memory entries. Preserve dev rehearsal, paused/resume and knot_open once per visit. Use useMotion.
- `src/knot/MoreSection.tsx` — MODIFY — MoreSection ~66. Render one selected destination with Page and Back. Route appearance, routine, reminder, seal, translation, partner, adaptive, backup, reset, sources, origin, support and updates. Use existing DiagnosticsSection, BrandOrigin, WhatsNewHistory and issueLink. Preserve whole attributed Numbers passage. Use edition/mockup.html and the supporting states in mockup.html.
- `src/knot/CueEditor.tsx` — MODIFY — CueEditor ~33. Replace sample defaults with placeholders for a missing cue. Validate both fields before explicit first save via CueService.set with firstSet only when absent. No auto-save on cancel. Offer optional AnchorValidation and disabled reminder by default. Permission after deliberate opt-in. Keep single subscription and existing notifier contract.
- `src/knot/TranslationSection.tsx` — MODIFY — TranslationSection ~34. Keep verification before commit, cancel and failed-key retry without leaking input. Invalidate stale loads on change and return to the same anchor. Retain WEB escape and KeyGuide failures.
- `src/knot/BackupSection.tsx` — MODIFY — BackupSection ~27. Separate export, confirmation, recovery and restore. On successful replacement lock stale routes and require clean reload before further mutations. On cancellation, invalid file or wrong passphrase keep live state. Keep explicit external-save confirmation.
- `src/knot/ResetSection.tsx` — MODIFY — ResetSection ~59. Dedicated destructive page, visible 2500 ms progress and release-to-cancel. Preserve onWiped distinction, rehearsal and scroll lock. Use useMotion. No actual erase in a review or demonstration.
- `src/knot/PartnerSection.tsx` — MODIFY — PartnerSection ~18. Reuse original local preview, save, cancel and explicit OS hand-off. Never infer delivery or add analytics.
- `src/knot/WhatsNewHistory.tsx` — MODIFY — WhatsNewHistory ~10. Present unread releases here and let the reader acknowledge them explicitly using WHATS_NEW_SEEN_KEY.
- `test/ui-contracts.test.ts` — MODIFY — knot invariants ~170. Replace stale disclosure guards with reachability and Back checks, keep gesture root, backup attention and no silent promotions.
- `test/navigation.test.ts` — MODIFY — settings transitions ~1. Cover dirty Back, return after provider change and restore lockout.

### Tests and verification

`npx.cmd vitest run test/ui-contracts.test.ts test/navigation.test.ts test/backup.test.ts test/reset.test.ts test/partner.test.ts test/cue.test.ts test/notify.test.ts test/translationService.test.ts test/brand.test.ts test/whatsNew.test.ts`

Reconcile all utility rows against audit.md, including adaptive controls before and after day 366, external overview failures and support-copy failures. Verify no key, partner name or note in diagnostic output. Use approved dev-only checks in plan.html#verify.

### Stop and recovery

No changes to backup crypto, experiment policy, automatic contact, OS delivery promises or reset ordering. Surface scheduling inconsistencies separately.

**Rollback** · Restore the former utilities behind the same gear while retaining the new compatible backup format and restore lock.

## S16 — Shorten the first reading

Depends on S15. Inline. Budget of 9 files, 9 focused suites and up to 10 turns. Stories 1, 2, 3, 12, 13, 14, 18, 19, 20.

**high-effort** · Moving first-run steps must preserve trial initialisation and intentional reminder permission.

### Files

- `src/onboarding/OnboardingFlow.tsx` — MODIFY — OnboardingFlow, finish ~30/35. Title page → choose book → choose chapter → open WEB. Retain Back and draft. Commit only after a valid bundled load. Route optional routine, reminder, translation, partner and backup setup to Settings. Never trigger permission at launch.
- `src/onboarding/initialise.ts` — NEW — initialiseReading ~1. One db.tx, guard onboarding idempotently, write book_start, current book/chapter/sitting, start dates, watermark, unchanged one-time trial_seed rule, release marker and onboarded last. Preserve optional next book. No empty cue or default partner. Leave existing users and restored state alone.
- `src/onboarding/types.ts` — MODIFY — OnboardingDraft ~5. Track chapter, selected book and optional queue. Keep unused draft fields until obsolete screens are removed in S17.
- `src/onboarding/OnboardingScreen.tsx` — MODIFY — OnboardingScreen ~20. Shared title, body, Back, focus order, keyboard and safe-area footer.
- `src/onboarding/screens/PremiseScreen.tsx` — MODIFY — PremiseScreen ~8. Title knot and immediate book action. Link to the full BrandOrigin if needed. Avoid any unaccompanied origin excerpt.
- `src/onboarding/screens/BooksScreen.tsx` — MODIFY — BooksScreen ~14. Shared search, illustrated confirmation, chapter grid, back and unavailable input. No compulsory second book.
- `src/ui/BookPicker.tsx` — MODIFY — BookPicker ~43. Expose optional chapter selection with accessible numeric labels and current selection using CANON. Retain existing single-book callers and exclusions.
- `test/initialise.test.ts` — NEW — initialiseReading ~1. Use openTestDb and injected time. Test cancel, bad chapter, failure, duplicate submission, empty cue, pre-existing installation, seed stability and first successful reconcile.
- `test/ui-contracts.test.ts` — MODIFY — INTERACTIVE_CALLER_ALLOWLIST ~43. Audit setup controls and remove retired raw callers.

### Tests and verification

`npx.cmd vitest run test/initialise.test.ts test/session.test.ts test/lab.test.ts test/cue.test.ts test/notify.test.ts test/brand.test.ts test/brand-voice.test.ts test/whatsNew.test.ts test/boundaries.test.ts`

From an empty database reach a chosen chapter offline. With no cue the app reads normally and schedules no nudge. Confirm Settings still offers all former setup tasks and that no fake sample value was saved.

### Stop and recovery

No new seed on resume, no skipped trial initialisation and no external prompt without intent. Keep optional flows until replacements are verified.

**Rollback** · Revert first-use routing only. Respect completed onboarding and original trial metadata.

## S17 — Verify the edition and retire the trial

Depends on S16. Inline. Budget of 18 files, 9 focused suites and up to 10 turns. Stories 1–22.

### Files

- `App.tsx` — MODIFY — App ~25. Remove the S04 development switch and import, verify the real root is the only entry.
- `src/dev/EditionProof.tsx` — DELETE — EditionProof ~1. Remove temporary synthetic harness after equivalence evidence. Remove retired surface modules below only once their callers and replacement coverage are verified.
- `test/editionJourney.test.ts` — NEW — cross-service sequences ~1. Use openTestDb, real migrations and log, bundled text, injected clocks, fake IO and notifier. Cover v14 upgrade → resume → study → learn → Again → seal while waiting → return → undo → restore → correct card. Include day rollover, corrupt import, duplicate foreground, year change and two chapters with verse 1.
- `test/ui-contracts.test.ts` — MODIFY — allowlist ~43. Prove every remaining interactive caller is current and every removed destination has a tested replacement. No weakening token, modal or eligibility guards.
- `README.md` — MODIFY — First run, What's in it, hard rules and build ~25/37/80. Update real setup, tabs, offline FSRS transition and backup requirements. No claims about unverified hardware.
- `docs/CONTEXT.md` — MODIFY — arrival, memory, knot and headnotes ~56/79/100/115. Reconcile user terms and differences between a saved verse, learning, a bookmark and a dated entry.
- `ROADMAP.md` — MODIFY — Under consideration ~15. Reconcile grade-order item with what actually landed. Keep widget and experiments separate.
- `docs/plans/interface-audit/OUTCOME.md` — NEW — completion evidence ~1. Create only after audit and corrections. Record actual commits or none, PRs, verification, measured launch, rollback rehearsal, gaps and disposition.
- `src/flow/WhatsNewCard.tsx` — DELETE — WhatsNewCard ~17. Remove the obsolete wrapper after confirming zero references and the replacement in Settings or Library.
- `src/knot/ChapterStrip.tsx` — DELETE — ChapterStrip ~19. Remove the obsolete wrapper after confirming zero references and the replacement in Settings or Library.
- `src/knot/DisclosureSection.tsx` — DELETE — DisclosureSection ~29. Remove the obsolete wrapper after confirming zero references and the replacement in Settings or Library.
- `src/onboarding/screens/AnchorScreen.tsx` — DELETE — AnchorScreen ~21. Remove the obsolete wrapper after confirming zero references and the replacement in Settings or Library.
- `src/onboarding/screens/DoneScreen.tsx` — DELETE — DoneScreen ~22. Remove the obsolete wrapper after confirming zero references and the replacement in Settings or Library.
- `src/onboarding/screens/NetScreen.tsx` — DELETE — NetScreen ~20. Remove the obsolete wrapper after confirming zero references and the replacement in Settings or Library.
- `src/onboarding/screens/PlaceScreen.tsx` — DELETE — PlaceScreen ~14. Remove the obsolete wrapper after confirming zero references and the replacement in Settings or Library.
- `src/onboarding/screens/SafekeepingScreen.tsx` — DELETE — SafekeepingScreen ~17. Remove the obsolete wrapper after confirming zero references and the replacement in Settings or Library.
- `src/onboarding/screens/TranslationScreen.tsx` — DELETE — TranslationScreen ~11. Remove the obsolete wrapper after confirming zero references and the replacement in Settings or Library.
- `src/onboarding/types.ts` — MODIFY — OnboardingDraft ~5. Remove unused optional fields left behind after deleting the onboarding wrappers.

### Tests and verification

`npx.cmd vitest run test/editionJourney.test.ts test/ui-contracts.test.ts test/boundaries.test.ts test/schema.test.ts test/backup.test.ts test/reset.test.ts test/reviewStore.test.ts test/year-review.test.ts test/reconcile-steps.test.ts`

Run full gates and Android CI on authorised refs. Compare real UI to the edition and all supporting routes against audit.md. Review final name/status diff first, then require a separate final audit against plan.html and exec.md. Resolve HIGH and MEDIUM findings and repeat affected gates. Record author and scope honestly. Update active ledgers together only at their authorised milestones.

### Stop and recovery

No shipment with unresolved launch, migration, data integrity, a hidden old grader, or approval gaps. No release entry until an actual reader-visible tag is proposed.

**Rollback** · Keep current release installed. Retain v2 support and fix forward after persistent use. Revert unactivated slices in reverse order only.

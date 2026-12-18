# One Blue Thread — whole-interface source audit

Design study, 17 December 2026. Baseline: local `main`, `5a9b199`. **No app code changed. No design direction approved.**

## Conclusion

Keep the ambition in reading and memorisation. Simplify the surrounding product structure and the daily interaction burden. The existing theme has a coherent material vocabulary; the navigation and behavior contracts are less consistent. A palette change cannot fix a memory queue hidden behind settings, a failed card that cannot return in the same session, or several unrelated tasks sharing the reading page.

The owner's priorities supersede the old single-flow specification: **reading and memorisation are equally central**, and memory must feel familiar to an Anki user. “Deliberately not Anki” in `src/memory/leitner.ts` records an older decision, not the current requirement.

The recommended candidate is **B: Read / Memory / Library**, with Settings as a separate utility destination. A and C remain real alternatives in [the interactive mockups](mockup.html). Recommendation is provisional until tried.

## Evidence and limits

- Every React Native TSX file under `src`, plus `App.tsx`, is enumerated by the TypeScript AST in [source-inventory.json](source-inventory.json): **67 files, 318 interface/control elements, 60 StyleSheets**. The 318 elements include labelled containers and wrappers as well as actual controls; this is not a count of distinct user actions. It records component symbols, JSX controls and their source lines, labels, state declarations, imports, and complete local StyleSheets. Regenerate with `node docs/plans/interface-audit/inventory.cjs` from the repo root.
- Human tracing covers App → onboarding or Flow + Knot; reading → verse context → range selection; seal → dismissal/book end; Knot → memory/history/study/settings; memory → picker/detail/review; history → contents/chapter/headnote; backup/reset/translation/partner surfaces. Source-line evidence is in the inventory so it can be refreshed without stale line references here.
- This is comprehensive **source coverage**, not a completed device usability audit. Defects below are source-confirmed where stated. Composition and burden judgments are design findings, not measured user-test results. The installed release, actual performance, TalkBack, large system text, hardware back, notification delivery, and native file/share dialogs remain unverified.
- Existing design decisions consulted: `tokens.ts`, `docs/index.html`, `docs/CONTEXT.md`, recent `JOURNAL.md`, `STATUS.md`, `ROADMAP.md`, previous plans including reading-screen-and-motion, recall-settings, recall-cloze-ladder and experiment-suite-review. The saved experiments plan lives in a sibling worktree and has not shipped. It is an input to reconcile, not a behavior to assume exists.
- No personal reading history, notes, contacts, credentials, or phone screenshots were used. Mock Scripture excerpts are WEB, public domain; sample reading records and study descriptions are synthetic. The prototypes use bundled fonts and no network requests.

## Findings, ordered by user impact

| ID | Priority / confidence | Verified source evidence | Consequence | Proposed response |
|---|---|---|---|---|
| F01 | High / high | `RecallZone` maps every remaining passage into the same scroll view; `MemoryModal` embeds it in another review scroll view | Multiple questions and answers compete; reveal/grading controls move as cards disappear | One card and one fixed action area; long answers scroll above controls |
| F02 | High / high | `RecallZone`: Held it → Partly → Lost it; `Grade` has three values; `leitner.reschedule`: five daily boxes | Does not satisfy the owner's Anki review requirement | Four meaningful ratings in Again/Hard/Good/Easy order, reveal before rating, actual interval previews |
| F03 | High / high | `reschedule` sends lost → box 1 → tomorrow; `RecallZone.grade` immediately removes the card | A failed card cannot reappear during that session | Explicit learning/relearning queue and time-based due instants; scheduler design required |
| F04 | High / high | `AppRuntime` renders Flow + Knot; Memory is entered through Knot; `MoreSection` puts Study library under About | Daily work is accessed through a settings metaphor | Equal Read and Memory entrances; Library groups study/history/headnotes |
| F05 | High / high | `buildBeforeYouRead` order is lapse, probe, memory, updates; lapse/probe start open, memory closed | Habit research can receive more immediate attention than the reader's chosen practice | Reading and memory have independent entrances; research only inside an explicit opt-in area |
| F06 | High / high | `VerseContextSheet.onRememberVerse` → `Flow.handleRememberVerse` → `memory.markCandidate`; promotion is a later action | “Remember this verse” creates an unscheduled candidate, not a review card | Name the two outcomes: Save for later and Add to memory; confirm range and destination |
| F07 | High / high | `MemoryModal.startReview` snapshots passage objects; `RecallZone` reveal/done state is component-local; grade is persisted independently | Exiting/reopening loses the presentation session; reliable undo/resume is not defined | Persist queue/session state and implement one atomic review transition; restore question/answer state correctly |
| F08 | High / high | `RecallZone.load` returns null on error; reveal retries twice and silently returns if still null | A tap can appear to do nothing | Loading → answer/error; visible retry; never allow a rating without available answer text |
| F09 | High / medium | `Flow` controls lapse, dose, probe, recall, study, seal, reports, notes and dismissal; `terminalReady` includes several secondary choices | Daily ending can feel like a queue of obligations | Reading complete is an immediate stable state; note, memory, next book and experiments remain optional separate actions |
| F10 | High / high | `OnboardingFlow.Step` has eight named steps; Books has two phases; Anchor requires validation; no backward transition in the flow | Substantial setup before first reading; revising an earlier answer is not a supported path | Short setup with Back, choose book + bundled WEB first; cue/reminder/partner/key setup available later |
| F11 | High / high | `Flow.canSeal` depends on read-start/read-end and experimental floor; `SealZone` varies hold/tap by profile, reduce motion and screen reader | Completion rules can change without an obvious mental model | Visible completion action and explanation; keep hold as an optional ritual with an equally clear tap path |
| F12 | Medium / high | `controls.ActionButton`: ink pill; `VerseContextSheet.primary`: indigo radius 12; `FeedbackState.retry`: indigo radius 10 | Same primary-action meaning is expressed differently | One primary action specification; one secondary, one destructive, one navigation-row family |
| F13 | Medium / high | `tokens` defines spacing/radius but many StyleSheets use 10/14/18/20/22/30/32 literals and local type sizes | Repeated local decisions make global polish costly | Semantic text roles, page gutters and shared screen header/form/action layout; literal values are drift evidence, not automatically defects |
| F14 | Medium / high | `Flow.scroll` adds 30 left; most zones add 32 horizontal; history/memory use 24; dictionary mixes 14/20/24 | Text columns and controls have different geometries across destinations | 24-point ordinary page gutter, a shared readable text width; any reading rail must fit outside that column |
| F15 | Medium / high | `Sheet` uses shared Reanimated timing; verse context/headnote use native Modal slide; Knot has bespoke sheet geometry and motion | Opening similar destinations has different movement and back contracts | Full pages navigate within a stack; sheets only for a short contextual decision; shared sheet primitive |
| F16 | Medium / high | `VerseContextSheet.activeArticle` replaces the content, but header still shows the verse and Close, with no article-back action | Closing a dictionary article can discard the verse study context | Article title + Back to study; Close returns to the exact reading position |
| F17 | Medium / high | `ChapterViewer.back` traverses picker → editor → chapter, while visible Close directly calls `onClose` | Hardware back and visible close can discard different levels of work | Back for one level, Close for whole task, dirty-draft confirmation; preserve draft on range selection |
| F18 | Medium / high | `TranslationSection` explains that changing translation restarts today's reading at the first sitting | A preference change can unexpectedly move reading progress | Show consequence before confirmation; preserve current provider/key on verification failure; progress policy is a product decision |
| F19 | Medium / high | Backup has independent encryption, local snapshot, export, external-save confirmation and restore flows; results use native Alerts | Easily conflated notions of “backed up” | Separate “Recovery on this phone” from “Backup outside this phone”; one clear result for export/restore/cancel/failure |
| F20 | Medium / high | `ErrorBoundary` displays `error.message`; Flow/FeedbackState uses a plain-language error surface | Technical failures use inconsistent reader-facing wording | Plain operational error with Retry; diagnostic details behind explicit Copy details |
| F21 | Medium / high | `tokens.font` has display/scripture/mono; operational helper text often mono 11–12; `LapseZone.prompt`, recall revealed text and onboarding inputs use Scripture face | App instructions and sacred text do not always have distinct voices | Scripture face for Scripture; display face for instructions and personal notes; mono limited to compact numeric data |
| F22 | Low / preference | Arrival weft, rail, stitched disclosures, seal, Knot selvedge and cloth all express weaving | Strong theme can become several simultaneous visual effects | Concentrate the signature on the seal and book cloth; quiet ordinary navigation. Retaining the theme does not require animating every control |
| F23 | Release blocker to investigate / unverified | `STATUS.md` records a blank main-screen observation and repeated prewarm; no reproduction in this audit | Cannot claim visual readiness from code/tests | Reproduce separately on dev build before any release; do not label the current build broken from the historical report alone |

## Seven-layer extraction

| Layer | Measured current pattern / evidence | Keep | Change |
|---|---|---|---|
| Tokens | `tokens.color`: paper #F4F1E9, ink #1A1A17, thread #2E3A8C, warp #8F8779, madder #B5482F, dyeSoft #E7E9F4; ink60 #5B584F / ink40 #726D5C / ink15 #E0DACB | Exact palette; offline bundled fonts | Add semantic roles; use existing spacing and radius consistently |
| Typography | Schibsted Grotesk; Newsreader; JetBrains Mono; reading 19/30; arrival title 34/38; sheet titles 20–22; helpers 10–13 | Distinct Scripture voice | Working proposal: display title 30/34, section 20/26, body 16/24, helper 14/20, Scripture 21/32, metadata 12/18; verify native font metrics |
| Spacing/layout | Shared scale 4/8/12/16/24/32/48; Flow left inset 30 plus zone padding 32 | Generous space and simple column | Shared 24 gutter; bounded 560 text column on large screens; no fixed text heights |
| Color/semantics | Indigo progress/selection; madder mark and destructive; warp meaningful missed-day graphic | Existing semantics and contrast intent | Rating text labels remain intelligible without color; errors need words, not dots alone |
| Components/states | Shared buttons/chips/feedback coexist with bespoke CTAs, multiple sheet owners and nested disclosures | Accessible shared-control foundation | Stable header, navigation row, field, primary action, contextual sheet and reviewer action bar |
| Atmosphere | Flat linen, hairline rules, woven vectors, no content-card shadows | Material identity; cloth as reading history | Limit decoration to meaningful moments; remove competing line systems where they impair reading |
| Motion/interaction | Shared sheet 300/240 ms, stitch 360, arrival 600, seal hold 1200; `useMotion` honors reduce motion; mixed native/custom paths | Reduce-motion support and no spring/bounce | No compulsory opening performance; one motion per navigation event; no animation delay before actions work |

Contrast/readability comments in tokens are evidence of prior intent, not a fresh contrast certification. No new low-contrast text color is proposed. Full-screen gestures, large text, focus and actual hit regions need native checks. Existing 44-point primitives and many 48-point rows are positive findings; this audit did not establish a universal touch-target failure or a universal reduce-motion failure.

## Complete surface disposition

“Mock” identifies an interactive prototype destination or scenario; smaller components inherit that surface's contract. This covers all current destinations, including those proposed for relocation or retirement. It is not a claim of one-to-one pixel recreation.

| Current surface / owning symbols | Current interactions and important states | Proposed home / Mock |
|---|---|---|
| App, startup, LaunchWeave, ErrorBoundary, FeedbackState | Initial load, slow load/retry, bootstrap error/copy, reading error/retry | Loading, Error scenarios; no imposed intro delay |
| PremiseScreen / BrandOrigin | Origin passage, introduction, continue | Welcome; About retains full Numbers passage, attribution and context on the same surface |
| AnchorScreen / AnchorValidation | Input, examples, three validation questions, override | Routine form after setup; optional guidance, no correctness quiz before reading |
| PlaceScreen | Input, suggestions | Routine form |
| NetScreen / DoneScreen | Reminder choice, permission, cue summary | Reminder form; denied/cancelled feedback; completion goes to reading |
| TranslationScreen / KeyGuide | Provider choice, key, external signup and failed-link URL | Translation screen; keys optional, WEB always available |
| BooksScreen / BookPicker | Current + next choice, common/all books, search/empty | Book chooser; next book optional, back preserves selection |
| SafekeepingScreen | Backup explanation and partner name | Backup and Partner pages after first use |
| ArrivalZone / OverviewLink / Ornament | Date, portion, cue, first-sitting overview/external failure | Read; book introduction/overview through Library |
| BeforeYouRead / beforeList | Open/hide lapse/probe/memory/updates, done state | Retire the mixed task list; Memory has own entrance, updates in Settings |
| LapseZone | Cue repair, book change, pause, keep nudging, partner hand-off, dormant | Return scenario + Routine/Reminder pages; intrusive coaching proposed for removal |
| ProbeZone | Recall prior reading, reveal, rating, skip | Experiments page; explicitly separate from chosen memory cards; proposed opt-in |
| RecallZone | Cloze/ref-only, reveal, self-grade, skip, finish, silent load failure | Review front/back/done/error; one card |
| ScriptureZone / ThreadRail / StudyHint | Verse tap, term tap, range anchor/end/cancel, scroll floor, attribution | Read → Verse study → Range → Add/save; text position preserved |
| VerseContextSheet / ResourceText | Notes, themes, profiles, book intro, dictionary article, linked terms, remove mark | Verse study / Article with one-level Back; no article-navigation dead end |
| SealZone / holdGesture | Hold/cancel, tap fallback, progress, disabled floor, sealed | Mark reading complete; optional hold interaction; Complete scenario |
| WeaveZone / Cloth / loom / dye | Book cloth, gaps, day/chapter labels | Completion and Library book history; reduced motion static |
| DismissalZone / Contents | Headnote, marked-passage promotion, queued book, contents, close | Complete / Book finished / Headnote / Book chooser; no mandatory survey before stopping |
| HeadnoteSheet / HeadnoteEditor | Draft, choose range, keep/cancel, delete confirmation | Headnote / Range / Delete note; dirty-back preserves draft |
| SrbaiZone / YearReviewZone / ReportPrompt / PhaseChart | Surveys/reflection, optional dates, year report, accept/keep recommendation | Experiments → Report; retained as explicit optional area pending owner decision |
| Knot / KnotIcon / DisclosureSection | Open/close, paused/resume, practice disclosure, memory/history, More | Retire the all-purpose Knot sheet; Settings utility page plus direct primary destinations |
| CueEditor | Anchor/place/nudge, validation, save | Routine form |
| MemoryStrip / MemoryModal list | Cap, review all due, add, learning/marked lists, empty | Memory overview / Browse; existing due cards visible even when a new-card limit is reached |
| MemoryModal passage | Text loading/failure, practice, range edit, reset/delete confirmations | Card detail / Edit range / Preview / Reset / Delete |
| PassagePicker / passageRange | Search books, chapter grid, first/end verse, preview/confirm, duplicate/missing/error/retry | Add passage / Range; explicit Save for later versus Start learning |
| HistoryModal / history / ChapterStrip | Search, grouped history, pagination/empty, contents, open chapter | Library → History → Past chapter; search/filter context retained |
| BookContents / Contents | Per-reading contents, headnote links, no-headnote gaps, overview | Book contents and Past chapter |
| ChapterViewer | Load/retry, headnote edit/range/delete, Close/back | Past chapter / Headnote; browsing never seals today |
| DictionaryLibrary | Search/debounce/no results, book intro, article, source/license, external link | Library → Dictionary / Article / Sources |
| TranslationSection | Current provider, change/cancel, verify/save/busy, failure | Translation; provider consequence confirmed |
| SealModeSection | Hold/tap preference | Reading preferences |
| PartnerSection | Name, preview, save, explicit external hand-off | Partner; no automatic contact |
| AdaptiveSection | Freeze/unfreeze, disable/apply explanations | Experiments; optional explicit state, no hidden change to reading |
| BackupSection | Encryption/passphrase, export/share, external save confirmation, recovery snapshot retry, file/local restore confirmations and failure | Backup → Export / Restore; native dialogs represented with clear simulated outcomes |
| ResetSection / UnravelRing | Deliberate hold, cancel/unwind, success; dev rehearsal | Erase data page with unmistakable confirmation; never a reset hidden in routine preferences |
| DiagnosticsSection / issueLink | Summary, copy report, external issue and link failure | Support; diagnostics hidden until requested |
| MoreSection / WhatsNewHistory / WhatsNewCard | Grouped preferences/data/about, release dismiss, report issue | Flat Settings rows → subpages; Updates page |
| Sheet / controls / FeedbackState / tokens / motion | Focus, disabled/busy/pressed/selected, slide exit, reduced motion | One common screen and sheet grammar; accessibility contract below |

## Anki-oriented memory contract

Reference: [Anki's official Studying manual](https://docs.ankiweb.net/manual/studying), checked 17 December 2026. The interaction reference is the front/answer/rating loop, familiar rating semantics, interval previews, queue overview, and available session/card controls. It does **not** authorize copying every Anki feature or promise Anki compatibility.

1. Memory is a primary destination. Overview distinguishes New, Learning and Review when the future scheduler actually supports those states. Due counts must be honest; a daily introduction limit must not silently hide due reviews.
2. Start review → one question. Cloze or whole-passage recall is a card setting. The reference and translation stay visible. Hints do not appear or change spontaneously during recall.
3. Show answer → complete attributed Scripture, with hidden words visually identifiable. Grading is unavailable before reveal or while the answer failed to load.
4. Grade **Again / Hard / Good / Easy**, in that order. Again means not recalled; Hard means recalled with difficulty. Never collapse Hard and Again into one underlying outcome while presenting four meaningful choices.
5. Each rating previews the actual next interval from the chosen scheduling implementation, including learning/relearning steps. The mockups label their times as illustrative outside the product screen.
6. Again returns a card to learning/relearning; it may recur in the same session after a delay. If nothing else is ready, show a waiting state and next availability; never manufacture an “all done” state.
7. One grade is one atomic transition. Prevent double submissions. Undo restores the prior schedule, queue, prompt and reveal state. Because the existing log is append-only, undo must use compensating events/state transitions, never delete review events.
8. Exit saves progress; return resumes. OS background/resume and the app's 4 AM logical-day boundary must not duplicate, lose or incorrectly grade cards. Due instants and local day quotas are separate concepts.
9. Card actions: Edit, Suspend, Bury until tomorrow, and card information. Practice/preview is explicitly non-scheduling. Removing a passage, resetting its schedule and suspending it are different actions, with different explanations.
10. Saved passages are not learning cards. Add to memory starts a queue explicitly; Save for later does not. Duplicate/range validation is visible and non-destructive.
11. Long passages scroll without moving the answer controls off-screen. At large font scale ratings may form a 2×2 group while preserving reading/focus order. No rating relies on color alone.
12. Reading completion and recall grades remain independent. A lapse in either practice does not erase progress in the other.

**Scheduler decision still open:** retain and extend Leitner, introduce an established scheduler such as FSRS, or define a smaller algorithm with explicit learning steps. The owner requested familiar interaction; that alone does not select an algorithm. No FSRS integration, Anki import/sync, arbitrary deck hierarchy, audio, custom templates, or advanced statistics is assumed.

Existing schema only has date-level due dates and three-grade `last_grade`; it cannot truthfully implement the proposed four-grade/time-based loop unchanged. Before implementation: decide schema additions, deterministic scheduling/fuzz policy (no Math.random), per-review history/undo representation, session recovery, backups of new state, and mapping existing boxes/rungs/due dates. Preserve all existing records and append-only events. Import boundaries continue to protect reading from memory grades.

## Structural choices shown in the prototype

| Direction | Structure | Benefit | Cost / concern |
|---|---|---|---|
| A — Two practices | Read / Memory at top; archive and settings through utility menu | Smallest visible navigation, equal practices | Archive/study discoverability remains weaker; two practices still carry secondary utilities |
| B — A place for each task (recommended candidate) | Read / Memory / Library persistent navigation; Settings in header | Both core practices direct; study and history have a durable home; few global destinations | Reverses the historic single-control rule; needs an explicit navigation stack |
| C — A daily sitting | Today hub with equal Read and Review actions; full-screen focused sessions; archive/settings through hub | Very quiet sessions, clear entry and completion | Adds an entry screen and more return navigation; optional tasks can accumulate on hub |

All directions retain the same palette/type/material idea. They differ in navigation and journey structure, not color. Each uses the same high-quality reviewer. None removes memorisation to obtain simplicity.

## Proposed behavior by state

| State | Contract |
|---|---|
| First use | Welcome → choose book/translation → reading; Back available; memory can be added immediately; cue/reminder optional later |
| Busy day / return after absence | Same two practices remain accessible; one optional routine-change link; no mandatory questionnaire |
| Today already read | Stable completion with passage, cloth and optional headnote; still able to reread or review memory |
| Book finished | Finished-book contents, optional learn/save actions, optional next choice; completion does not depend on another decision |
| No memory cards / none due | Different messages: add first passage versus next due time; browse and unscheduled preview remain available |
| Overdue | Honest due count; pause/exit is safe; daily new-card limit separate from due backlog |
| All eligible cards graded | Completion only when no ready or waiting learning cards remain; otherwise waiting state |
| Offline | Bundled WEB and study resources available; licensed translation fallback explicitly names WEB; never silently label fallback text NIV/ESV |
| Loading/error | Short operational message and actionable retry; usable back/exit; no stalled decorative transition |
| Cancelled OS permission/share/file picker | Return to origin with draft/selection intact; do not claim success |
| Restore/erase | Destructive consequence explained before confirmation; failures keep current usable data; success has explicit restart/onboarding destination |
| Unsaved changes | Back/Close either preserves draft or asks Keep editing / Discard; range selection preserves draft |
| 4 AM / timezone change | Reconcile current day at a defined boundary without duplicating seal/grade; do not use midnight as a surrogate |
| Year report / experiment due | Notification within explicit experiments area only if opted in; no obstruction to reading or review |

## Accessibility and shared interface contract

- Visible tap targets at least 44×44 pt, preferably 48 high; thumb-reachable answer controls. No long-press-only action. Keyboard focus indicator and logical labels in HTML; native focus restoration and TalkBack separately verified.
- Heading hierarchy, plain labels, selected/expanded/busy states, result announcements, Back goes one level, Close exits a task. Modals trap focus and restore the opener; pages are not nested native modals.
- Readable text can reflow at 200% system scale without clipped actions. Prototype has a stress toggle; that is not proof of React Native behavior. Narrow-phone/tablet checks must include real safe-area insets.
- Reduced motion removes decorative transitions; meaning stays present statically. No required animation duration delays opening, saving, revealing or reading.
- Use display face for app language and personal notes; Scripture face for attributed Scripture. No generated commentary or simulated spiritual advice.
- Credentials stay local, masked, excluded from diagnostics and exports unless current crypto policy explicitly includes them. Partner messages require deliberate user action; preview alone never sends.

## Recommended decision and implementation order

1. Try the three structures with a reading task and a memory task; choose navigation before polishing individual screens.
2. Settle the review contract and scheduling/migration decision. This is the most consequential unfinished behavior and cannot be solved by cosmetic changes.
3. Build shared headers, text roles, navigation rows, fields, actions and result states. One ordinary page, one contextual sheet, one full-screen reviewer.
4. Build reading/study/selection/completion and memory queue against the chosen mockup; then move history/study/notes into Library; flatten Settings.
5. Reconcile experiment opt-in with the saved plan. Do not remove the UI while leaving hidden dose/notification/research behavior active.
6. Bring onboarding, backup/restore, translations, support and destructive flows onto the shared contract. Protected mechanisms require their own checks.
7. Compare native screens with approved mockups; run existing test/typecheck gate; add meaningful scheduler/session/migration tests; independently audit the finished implementation.

This is a C4 candidate implementation, not a build recipe. Direction confirmation comes first. Required before a C4 plan is sliced: an authorized independent read-only review, migration/rollback design, and exact tests. No implementation estimate or file/commit count is defensible until those decisions are resolved.

## Verification and non-findings

Relevant existing seams: `test/memory.test.ts`, `leitner.test.ts`, `ladder.test.ts`, `dismissalReadiness.test.ts`, `headnote.test.ts`, `translationService.test.ts`, `backup.test.ts`, `ui-contracts.test.ts`, `fonts.test.ts`, `motionTokens.test.ts`, boundary and event-log tests. Vitest's current source/logic checks cannot establish layout or usability. Native component-renderer adoption remains a separate repository decision.

No evidence here warrants replacing React Native, Zustand, SQLite, SVG, Reanimated, offline text/study assets or the whole app. Existing memory/read independence, range validation, duplicate prevention, headnote draft preservation, WEB fallback, safe-area handling on many screens, shared controls and reduce-motion support are foundations to preserve. Literal spacing alone is not a functional bug. The textile theme is not itself proven to be the problem.

Implementation ship gate remains `npm test` + `npm run typecheck` + CI APK build. Mandatory device checks apply if schema/migration, deterministic scheduling, notification, backup crypto or partner hand-off changes. The present study makes none of those changes. See [PROGRESS.md](PROGRESS.md) for actual validation and outstanding gaps.

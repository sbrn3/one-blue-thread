# Execute Slide and the swallow · #104

Grade: C3 — 21 distinct implementation and test files across five serial slices. Presentation and transient load state only. No new persistent state, native change, dependency or protected mechanism. Reserve a separate release entry in `src/whatsNew/index.ts` for the eventual tag. **Approved by the owner 2026-12-22.** No open decisions.

## Requirements

1. As a reader, I want a pressed response and a clear slide between tabs, so that I can follow my tap and return to the same verse.
2. As a reader, I want the same movement through Library and Pray, so that I can browse, go Back and keep my place even when a list is empty.
3. As a reader, I want Settings and the Memory pages to slide in and back, so that I know where I am and can still cancel a change.
4. As a reader, I want the swallow from the app icon to take flight carrying its thread, so that a slow launch feels connected to this edition.
5. As a reader, I want its loop to follow real loading steps on launch and in a chapter, so that I can tell when work advances or stalls and retry a failure.
6. As a reader who uses large text, TalkBack, reduced motion or hidden artwork, I want the same information, focus and controls, so that I can follow the journey without seeing animation.
7. As a returning reader, I want interruptions, quick taps, a missed day, a 4 am rollover, translation changes, upgrades and a restored backup to keep their existing outcomes, so that movement never changes a reading or a draft.

### Testing decisions

- Simulate accepted actions through `initialNav`, `reduceRoute`, `onBack` and `reduceSettings` in `src/state/navigation.ts`. Use `test/navigation.test.ts`, `test/readingPlace.test.ts`, `test/prayer.test.ts` and `test/motionTokens.test.ts` as patterns. Check keys, offsets and cancellation with pure functions. Use real session loading with `test/session.test.ts` setup, better-sqlite3, the real log and deferred synthetic text, plus the controlled providers from `test/text.test.ts`. No RN renderer or live service in Vitest.
- Source callers include `test/ui-contracts.test.ts` (pane transform, tabs, focus, controls, Settings, viewer, launch and What's new), `test/appearancePalette.test.ts`, `test/fonts.test.ts`, `test/brand-voice.test.ts` with `docs/brand-voice-inventory.json`, and `test/boundaries.test.ts`. Keep words in existing inventoried surfaces. Retain all unrelated assertions. Also run `test/editionTokens.test.ts`, `test/render-path-cost.test.ts`, `test/launch-hang.test.ts` and `test/startupTiming.test.ts`. Only the device shows frame pacing, gestures, keyboard focus, TalkBack and native splash continuity.
- No new data path. Keep `App.tsx` boot and day watch, Flow active guards, session generation, `buildDailyPortion` in `src/text/sittings.ts`, `resolveChapter` in `src/text/provider.ts`, notice and bundled WEB fallback. No edits to events, reconcile, schema, provider, notification scheduling, backup, restore, reset, seals or their holds. Never persist phases or animate a progress value from reading history.

## Protocol

Use the current `origin/main:AGENTS.md` and #84. Only the named orchestrator builds queued work. Give each fresh builder this path, its ID and the progress path. Read this protocol, that slice, named files, `git status --short` and `git log -5 --oneline`. Use only the relevant scene of adjacent `mockup.html` and checks in `checks.json`. Open your slice in [the reference gallery](references/index.html) or [GitHub image guide](references/README.md), plus Variants. S04 and S05 also use [the wing study](references/wing-cycle.png) and [motion clip](references/thread-progress.mp4). Search by symbol. No other slice required.

Write one failing test per seam, implement minimally, repeat, then review. Builders stay in the Files list, run focused tests, never commit or drive a device. Return ≤150 tokens. Stop after the named symbols and callers are found. Escalate changed ownership, uncovered product questions or a required safety change. Keep unverified items open.

The orchestrator checks ownership and reviews the diff against its starting commit, runs the focused command and `npm test` then `npm run typecheck` before each commit. Use the project review skill or equivalent fixed-point review. One separate checker per slice uses only the pinned emulator and dev app with synthetic data. Check each demo immediately against the preview at narrow phone and tablet widths, normal and reduced, day and night, large text and TalkBack. Record pass/fail and ≤3 local captures. Orchestrator inspects them, records ≤80 tokens in PROGRESS and updates only the card state and NOW. Finish only when stories, ownership, demo and gate pass.

## Standing decisions

- Approved plan on `docs/page-transitions` in `thread-page-transitions`. Build serially in a sibling `thread-page-transitions-build` on `feat/page-transitions` from current main after queue acceptance. Bring the approved plan forward. Recheck integration after tapestry-art and app-icon #94. Preserve their current art and mark. No parallel waves.
- Keep events append-only and migrations additive-only. No migration here. No `Math.random()`, restricted imports, new logging, captures of real data or external dependencies. Keep design values in tokens, animation in Reanimated, drawings in react-native-svg. All UI helpers called on the UI thread must be worklets.
- Slide is the selected page transition. The owner liked the flying swallow and requested visible progress. The approved loop shows loading milestones. Demo times and sample Library content illustrate motion only. Live availability controls what appears.
- For the queued build, normal standing authority applies. Orchestrator owns integration, final checks, owner judgement, release note and tag. Stop on a changed native requirement, an unsafe exit layer, lost draft, duplicate write or interrupted recovery. Each rollback below reverts its named concern in reverse dependency order.

## Slices

One implementation commit per slice in this order. S01 → S02 → S03 → S04 → S05. Plan bookkeeping and the release entry are separate.

## S01 — Switch tabs and keep the reading in place

Depends: none. Worker: slice-builder-hard. 🟡 Two live panes must agree during rapid changes.

Outcome: a press marks its target. The full outgoing and incoming pages move together under the fixed ribbon with a narrow woven edge. Demo: scroll Read → Library → Memory → Back → Read, including a switch during a slide. The correct destination owns taps, spoken selection and saved position throughout. No new writes.

### Current surfaces

| Surface | Existing treatment | Change |
| --- | --- | --- |
| Type, light and depth | `src/ui/tokens.ts` and `docs/index.html`. Newsreader for reading, Newsreader Display titles, Schibsted Grotesk controls, 4/8/12/16/24 spacing, min target 44. Flat reader palette paper and ink, blue accent by day and warm accent at night | Keep font scaling, palette and line breaks. Clip only the moving viewport. The thread uses a light blue from tokens at night |
| Edition and tabs | `EditionRoot` absolute panes snap to 0 or one width. ThreadTabs 19/24 serif, 16 high ribbon slot, pressed opacity .7 and two-point focus | Two horizontal transforms. Keep the ribbon, badge and focus. Add soft contact tint and short blue stroke |
| Library and Pray | Absolute frame stacks. Library has 15 point section labels, two-point underline, 44 high targets, .8 press, hidden lists | Slide and move the underline without reflow |
| Settings and Memory | One native Settings modal with a Page and 44 point icon targets. Memory swaps local screens. Rows already tint on press | Keep modal isolation, focus and error controls. Slide page changes |
| Loading | Linen launch loom with OpeningMark and 14 s Retry. ChapterPage has a centred spinner and local error | Ink swallow and blue thread, italic Newsreader Display 21 status, still pose under reduction |
| Motion | `useMotion` combines OS and local choices. Sheet uses 300/240 ms. No bounce or scripture fade | 570 ms eased Slide, 235 ms contact drawing, both interruptible. Keep existing sheet and hold timing |

### Files

- `src/ui/tokens.ts` — MODIFY `motion` with pageSlideMs 570, contactMs 235, flightCycleMs 5950 and threadAdvanceMs 1160. Add theme-safe blue thread colours for the mark and seam outside the existing light schema.
- `src/ui/motion.ts` — MODIFY `useMotion` to pick up live OS changes using a single shared AccessibilityInfo subscription, seeded by the existing reduced-motion hook. Preserve `MotionPreference`, local OR OS and direct final pose. Clean up last listener. No stale read may re-enable motion.
- `src/ui/pageMotion.ts` — NEW pure `slide(from,to,order,width,reduce)` and `offset(role,sign,width,t)`. Reject same key, first layout, invalid width and reduction. Outgoing = −sign × width × eased progress. Incoming = outgoing + sign × width. Direct jumps skip intermediate tabs.
- `src/ui/PageSlide.tsx` — NEW `usePageSlide(key, direction, enabled)`, `SlideLayer`, `SlideEdge`, `PressThread`. Drive both transforms and boundary from one shared value with cosine easing as in mockup geometry(0). Use measured width and one clipped viewport. The 14 pt peak border uses repeated SVG diamonds from the preview trim, shrinks at both ends and ignores touch and accessibility. No shuttle. Cancel on background, resize, reduction, unmount or new key. Settle the prior accepted pair before the next. Guard completions by generation. Keep offscreen panes laid out. PressThread draws at most 45 pt under an enabled target and clears on release or cancel. Hide ornament when artwork is off.
- `src/ui/EditionRoot.tsx` — MODIFY `EditionShell` inside Appearance. Replace the fixed pane transform with SlideLayer keyed by existing tab identity, based on committed nav.tab and Read/Memory/Pray/Library order. Keep `pane` pointer and accessibility flags, `visited`, active props, focused review, safe areas, Back and restored lock. Suppress nested slides on tab change. No navigation from animation callbacks.
- `src/ui/ThreadTabs.tsx` — MODIFY `Tab` pressed style and PressThread within existing Pressable. Keep onPress, reselect, spoken badge, outline and selected ribbon immediate. No release delay or extra responder.
- `test/pageMotion.test.ts` — NEW reducer journeys, forward/reverse offsets at endpoints and halfway, skipped tabs, rapid interruption, stale completion, refused action, resize and reduction.
- `test/ui-contracts.test.ts` — MODIFY only obsolete fixed-transform assertion to require the new animated position and inactive-pane isolation. Pin pressed cleanup and motion preference.

### Tests and verification

Run `npx vitest run test/pageMotion.test.ts test/navigation.test.ts test/motionTokens.test.ts test/ui-contracts.test.ts test/readingPlace.test.ts` then protocol gate. Verify stories 1, 6, 7 and the demo, reselect and a held seal on return. Stop on wrong focus, phantom reading, a blank frame or an old layer intercepting a tap. Pacing remains a device gap until recorded.

Rollback: revert tab presentation, contact and its isolated tests to restore immediate pane changes.

## S02 — Browse Library and Pray, then go Back

Depends: S01. Worker: slice-builder-hard. 🟡 A removed page must give up its controls while its image slides out.

Outcome: Library sections, books, chapters and the prayer list move in the direction of travel. Demo: Library → Saved (empty) → Books → James → chapter → Back twice. Open Pray → All prayer points → Back. Both lists keep their place. A dirty form still asks before leaving. This slice adds no storage operation.

### Files

- `src/ui/pageMotion.ts` — MODIFY with `frameMove(prev,next,active)`. Compare depth and stable top identity (index, key, id). Ignore anchor and data refresh changes. Push or replacement goes forward, pop or reselect-to-root goes back. Inactive, just activated or blocked means no child movement. For a tab switch combined with a push, animate only the outer switch.
- `src/ui/PageSlide.tsx` — MODIFY `SlideLayer` and add `StackSlide` for retained frames. Use the existing shared phase and 570 ms paired offsets. Only the current and previous tops are visible. Where React removes a frame, use a keyed Reanimated exit on the inert visual layer with matching direction and duration. Keep the non-collapsable container mounted and hide the old subtree from input and accessibility before exit. React must release ownership and refs immediately. Never retain a live editor, run a second copy or save an image. If a sensitive form, removal, interruption or reduced motion cannot support an inert exit, settle synchronously. On cancellation remove residual exits, including on lock. Add `MovingRule` using measured selected tab x and width, with the static selected line until measurements exist.
- `src/library/Library.tsx` — MODIFY `Library` around the existing stack.map and `LibraryHome` under the tabs. Preserve frame keys, titleRef, top-only backRef, lazy lists, query, offset and scroll. Swap styles.gone only for the duration of a section slide. Move the rule from the last section to the selected one, including any sections added by tapestry-art. Keep selected weight, immediate press tone and the 44 pt floor. Keep BookShelf's sideways pull and vertical scroll, chapter intent, next replacement and saved-anchor resume. Apply press feedback to chapter cells without changing selection.
- `src/prayer/Pray.tsx` — MODIFY `Pray` frame host for the same accepted stack changes. Keep active, top-only targets, version refresh, form dirty guard and row focus. Save, discard and delete never become animation effects. Avoid retaining private form content after exit.
- `test/pageMotion.test.ts` — MODIFY using `reduceRoute` and `onBack` from `src/state/navigation.ts`. Cover push, replace, pop, reselect, indirect open from Read, stale generation, hidden changes, dirty stay/discard and measured rule targets.
- `test/ui-contracts.test.ts` — MODIFY to pin selection, motion hosts, inert layers and top-only refs. Preserve Books, Headnotes, Saved, existing underline and BookShelf gesture checks.

### Tests and verification

Run `npx vitest run test/pageMotion.test.ts test/navigation.test.ts test/library.test.ts test/prayer.test.ts test/ui-contracts.test.ts` then protocol gate. Stories 1, 2, 6, 7. Verify demo, chapter editor Back, tapped and pulled cover, wrap at large scale, draft cancel and an empty list. Stop on a competing swipe, double slide, active stale form or lost offset. Gesture arbitration and focus remain device gaps until checked.

Rollback: revert the two stack hosts and their movement extensions together.

## S03 — Open Settings and Memory pages with clear tap feedback

Depends: S02. Worker: slice-builder-hard. 🟡 One Settings window owns unsaved work and the handoff to appearance.

Outcome: the gear leads to Settings. Select Sitting length and return to its row. Demo: repeat with hardware Back, then Memory → Browse cards → card details → Back. Keep editing cancels leaving. No settings write moves into animation code.

### Files

- `src/ui/pageMotion.ts` — MODIFY with `pageDirection(previous,next)` over presentation keys and depth. Settings index 0, destination 1. Memory home 0, browse/later 1, passage 2, preview 3. Ignore internal filter, timer, content and confirmation changes. Exclude picker, focused review, early review and their transitions.
- `src/ui/PageSlide.tsx` — MODIFY to support keyed page replacement in a stable viewport using the inert visual exit and paired 570 ms translation. Accept an explicit back sign. On immediate dismissal or a protected form bypass any retained visual. No stale child or callback after reopen. PressThread uses the local palette and stays inside the target.
- `src/knot/Knot.tsx` — MODIFY `Knot` inside its single transparent Modal. Use a right-edge Slide for showing the window over its stationary caller, no stacked native animation. Reverse on ordinary index close. Follow the closing and Back guard in `src/ui/Sheet.tsx` inside this window. Keep GestureHandlerRootView, status bar, one safe area and accessibilityViewIsModal. Run the existing handOff, attention refresh and focus return exactly once after the window closes. Bypass departure on restore, private actions or reduction. Slide between index and destination from accepted `reduceSettings` values only. Preserve scroll lock, single knot_open, direct backup request, title and row focus, dirty Back, Keep editing, Discard and translation return. Never retain the page body of a private setting after leaving.
- `src/knot/MemoryModal.tsx` — MODIFY `MemoryTab` around the normal page body. Derive direction from committed screen.kind. Preserve the single `go` transition, current entry, headingRef, backRef, review store, picker, reselect and error handling. Skip child slides while inactive or on first activation.
- `src/ui/controls.tsx` — MODIFY `RuledRow` and `IconButton` so navigation rows, Back and gear show immediate tone and a fine 235 ms stroke on contact. Keep Pressable, focus refs, labels, disabled and danger states, hit slop, cancellation and existing handler count. No stroke for disabled or destructive controls. Do not modify holds.
- `test/pageMotion.test.ts` — MODIFY with actual `reduceSettings` journeys, dirty confirmation, direct show, dismiss/reopen, filter changes, Memory return and excluded modes.
- `test/ui-contracts.test.ts` — MODIFY to pin the single modal, guarded close, slide host, no duplicate announcement or action, and intact Memory focus and review bypass.

### Tests and verification

Run `npx vitest run test/pageMotion.test.ts test/ui-contracts.test.ts test/navigation.test.ts test/appearancePalette.test.ts test/reviewStore.test.ts` then protocol gate. Stories 1, 3, 6, 7. Verify demo, light picker handoff, focus on return, interrupted Back, review isolation and cancelled scroll presses. Stop on stacked modals, delayed private action, revived form or doubled knot_open. Hardware Back, keyboard and TalkBack require the checker.

Rollback: revert the page replacements and shared contact styling, preserving tab and stack motion.

## S04 — Follow the swallow into today's reading

Depends: S03. Worker: slice-builder-hard. 🟡 The first frame, actual request and animated handoff have independent lifetimes.

Outcome: the ink swallow lifts from the #94 splash and draws the progress line. Demo: start a deferred reading, let the bird glide over a fixed checkpoint, resolve, then simulate a failed request and Retry. No new writes. The first usable reading wins over the animation.

### Files

- `src/state/session.ts` — MODIFY `load` with an optional fifth, read-only observer of finding, opening and preparing. Emit finding on entry, opening after resolving the actual cursor before `loadPortion`, preparing only after the current generation's nonempty portion resolves. Suppress stale emissions. Isolate observer failures. Keep ready and error authority in the existing guarded store update. No new await, result mutation, event or persistent field.
- `src/ui/flight.ts` — NEW pure worklet-safe `flightAt`, `poseAt`, `thread` and `flightStage`. Port the adjacent preview's seven wing poses, articulated tail, bill anchor, cubic loop and loose end. Keep flight time independent from stage. Map finding/opening/preparing/ready to 0/1/2/3 stops. Interpolate toward the latest confirmed stop only. No timer, elapsed fraction or demo clock sets a stage. Fast events coalesce. Retry resets the attempt. Error never completes the line.
- `src/ui/SwallowFlight.tsx` — NEW decoration-only Reanimated SVG driven by one flight clock and a progress value. Start on the ink swallow on linen from #94. Use token colours on night paper. Port mockup `loadDrawing`, guide and `finishDrawing` in a bounded 760 × 710 viewBox with smooth primary feathers, distinct wingbeats, glide, lagging cord and its loop on the line. The loose segment moves while a stop holds. Cancel clocks when hidden, backgrounded, reduced or removed. No JS frame updates. Use a still pose and discrete marks for reduction. No drawing when artwork is off. Supply a non-interactive outgoing drawing for an already visible long load. Ignore focus and gestures.
- `src/ui/LaunchWeave.tsx` — MODIFY `LaunchWeave`. Replace only the decorative loom, LaunchRow and OpeningMark with SwallowFlight. Retain releaseSplash and weaveFirstFrame on the first frame, immediate onDismissed on done, 14 s watchdog even when reduced, and Retry on the existing path. Use a polite status for finding your place, opening the chapter and preparing the page. Keep one announcement per changed stage and avoid announcing skipped ones. Keep errors with Flow.
- `src/flow/Flow.tsx` — MODIFY initial load and handleRetryLoad to supply a stable guarded observer during launch. Invalidate on supersession and cleanup. Remove the obsolete launchBook lookup. Keep showLaunch and dismissLaunch semantics, error splash release, timing marks and prewarm. On ready mount the reading immediately. Only for a visible long wait (≥1050 ms) finish the last segment during the incoming Slide with an inert drawing of the departing bird. Skip for fast loads, reduced motion, hidden Read or interruption. Keep the drawing inside Read below What’s new. Never hold onLaunched, a tap, focus, position restoration or an error for the art. Do not replay launch on translation or day refresh.
- `test/session.test.ts` — MODIFY around setup and fakeText. Use deferred real load, success, rejection, observer fault, late first result after retry and new-day change. Compare log and cursor with observer absent.
- `test/flight.test.ts` — NEW pure tests for held and skipped stops, supersession, quick readiness, finite geometry, loop monotonicity per attempt, bill contact, smooth cycle boundary, reduction and cleanup.
- `test/ui-contracts.test.ts` — MODIFY obsolete OpeningMark expectation to require SwallowFlight, reduction, static alternative and status. Preserve first-frame, watchdog, immediate dismissal and What's new checks.

### Tests and verification

Run `npx vitest run test/flight.test.ts test/session.test.ts test/ui-contracts.test.ts test/launch-hang.test.ts test/startupTiming.test.ts test/render-path-cost.test.ts` then protocol gate. Stories 4–7. Compare the demo and a fast cold boot in a local minified dev bundle. Stop on a splash flash, artificial wait, frozen worklet, hidden Retry, repeated event or delayed popup. Record startup evidence and remaining hardware uncertainty.

Rollback: restore the original launch drawing and four-argument loading path together.

## S05 — See real progress while a chapter opens

Depends: S04. Worker: slice-builder.

Outcome: the smaller swallow carries a thread under the chapter heading. Demo: open James 3, leave a slow request, open the next chapter and resolve the first request late. Retry a failed request. The right text, source and notice appear, with no change to today's reading.

### Files

- `src/knot/ChapterViewer.tsx` — MODIFY `ChapterPage` loading branch. Replace ActivityIndicator with the compact flight beneath the existing reference and headnote. Begin finding on reference change, opening when load invokes resolveChapter, preparing on a current validated result, ready at its existing commit. No extra render barrier. Derive the attempt from request.current, invalidate on cleanup and supersession. Preserve title, Back, editor, stale-result guard, local error and Retry, next action, attribution and ready-only controls. Hide the flight for the first 150 ms, bypass it for quick answers. For a longer wait use the same inert completion within the content area only, without replaying an outer page slide. Keep a single polite visible status, wrapping at large sizes, with no invented source or percent.
- `src/library/Library.tsx` — MODIFY `ChapterFramePage` to pass visibility (active and top) and child slide suppression. A covered page cannot animate or announce progress. Preserve its backRef, reference, editor and navigation ownership. Other visible ChapterPage callers retain sensible defaults.
- `src/ui/flight.ts` — MODIFY `flightStage` to accept current reference and attempt. Share skip, interrupt and ready semantics with launch. A stale result cannot change a new loop.
- `src/ui/SwallowFlight.tsx` — MODIFY for the smaller 760 × 458 crop in mockup Chapter load, preserving the entire arc, progress guide and legibility in every reading light.
- `test/flight.test.ts` — MODIFY with synthetic deferred `resolveChapter` and ChainedProvider as in `test/text.test.ts`. Simulate quick, slow, failed, stale, retry and licensed-to-bundled WEB. Assert matching attribution, unchanged place and absence of false completion.
- `test/ui-contracts.test.ts` — MODIFY to pin chapter visibility, current-only progress, loading label, error and Retry while retaining session isolation and notice tests.

### Tests and verification

Run `npx vitest run test/flight.test.ts test/text.test.ts test/library.test.ts test/ui-contracts.test.ts test/translationService.test.ts test/whatsNew.test.ts` then protocol gate. Stories 2, 5–7. Check the demo and hidden-artwork alternative. Stop on a stale announcement, text covered by motion, misattribution or any lost action. Rapid delivery may skip intermediate states. Record which were observable.

Rollback: revert the compact renderer and chapter integration to the existing pending state.

### Integration and release

Inline orchestrator closes `checks.json` across all five demos, obtains the single aesthetic judgement on the dev app before merge, records counts, evidence and gaps, then redraws How it works from the built behaviour. Keep a skipped check pending. Follow the current queue and verified PR process. The release preparer adds one newest-first entry under the real tag in `src/whatsNew/index.ts` covering slides and loading progress, then reruns the full gate. No new native build is required by this job itself.

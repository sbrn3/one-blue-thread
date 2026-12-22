# Execute · The reading tapestry

Grade: C4 programme. Approved by the owner on 21 December 2026 · docs/tapestry-art in thread-tapestry. No open decisions. Implementation, dependency installation and product verification are pending. The event vocabulary, cross-layer permanent history, proposed native drawing dependency and number of vertical slices each justify the grade. Rechecked after slicing.

## Requirements

1. As a reader, I want the journal to show the book I just sealed, so that a queued next book never replaces my finished work.
2. As a reader, I want the ink on Read to foreshadow the woven landscape, so that I recognise the coast or the valley as it grows.
3. As a reader anywhere in the canon, I want a legible picture for a short or long book, so that no chapter lacks a home.
4. As a reader with short sittings or a different starting place, I want only the portion I actually sealed to fill, so that changing length or order never fabricates progress.
5. As a reader, I want each seal’s local light to remain in its own thread, so that travel and later reading preferences preserve the work.
6. As a returning reader, I want time away to remain visible within the artwork, so that I can recognise the days without a score, streak or calendar.
7. As a returning reader, I want another pass over the same passage to deepen the existing cloth, so that rereading enriches one piece.
8. As a reader, I want a few illustrated verse choices after a successful seal, so that I can keep one detail, skip, revise or remove it without undoing the day.
9. As a reader, I want each offered detail tied to a real line in my sitting, so that an unavailable verse or translation change cannot invent a quotation.
10. As a reader, I want my current and past tapestries together in Library, so that I can enlarge them, replay them and go straight back.
11. As a reader who uses TalkBack, larger type, reduced motion or artwork off, I want the same reading progress and choices to stay accessible without relying on colour or animation.
12. As a reader upgrading, restoring or offline, I want the same history to make the same cloth, so that I never have to recreate my readings.
13. As a reader dealing with an interrupted save or render, I want a clear way to recover, so that a lost detail cannot cost me a seal or block the reading.
14. As a reader, I want the completed hanging to retain fine thread, balanced colour and distinct details on real screens, so that it feels worth returning to.

15. As a reader, I want to see only details that fit the cloth I have woven, so that a bird has a perch, water follows its banks and nothing spoils my earlier work.

16. As a reader, I want the layout to leave room for details in chapters I might read later, so that the picture can grow without disturbing choices I have already made.

### Testing decisions

- Use Vitest in Node. Copy the real migrated SQLite path from test/log.test.ts, test/session.test.ts and test/backup.test.ts with openTestDb in test/util/testDb.ts (better-sqlite3), the injected Log clock and real bundled WEB. Use the existing notifier fake only to prove existing seal side effects remain single. No real history, network, React rendering or emulator in the automated gate.
- Exercise public seams across calls. Replay synthetic logs into stable draw commands and compare ids, bounds, clipping, colour, masks and ordering. A command digest cannot attest to actual raster texture, performance, type, sheet focus or gesture feel. Capture those on the dev app at the final audit. Track checks in checks.json.
- Source callers include test/ui-contracts.test.ts (pressable inventory, modal ownership and gesture roots), test/brand-voice.test.ts and docs/brand-voice-inventory.json (classify new text), test/appearancePalette.test.ts, test/boundaries.test.ts, test/artRegistry.test.ts, test/editionTokens.test.ts, test/editionJourney.test.ts, test/navigation.test.ts and test/whatsNew.test.ts. Keep existing assertions meaningful. Never exempt a subtree to go green.

## Protocol

One fresh worker per slice, serially. Read origin/main:AGENTS.md after fetch, live queue, this protocol, just the assigned section, its named files and visual IDs, git status --short and git log -5. Resolve against the actual build base. Stop on a conflicting queue owner, unexpected caller or risk beyond the recipe. Do not read unrelated plans, real logs or user data. S02–S14 also read Placement rules below. Read only the indicated sections of plan.html when judging visuals. The owner dashboard, ledger, progress and outcome are coordinator-owned.

Use the local write-tests workflow or equivalent per seam. Red test, smallest green change, repeat, then refactor. Check git diff --name-only and --stat against ownership. Gate every slice with its named Vitest targets, npm test and npm run typecheck. Inspect quiet output first. One bounded PROGRESS.md result per slice (≤80 tokens), worker report ≤150. Each section targets 1,200 tokens, maximum 2,000. Shared protocol budget 500. The coordinator independently checks the diff, reruns both gates and uses code-review or equivalent from the slice start. Resolve standards issues and return product conflicts. Update only the card state and NOW after success. Never mark device gaps as passing.

Use /plates relative to this folder and atlas.json for checks. Designs are synthetic. Every art slice renders the same versioned scene commands on Read, journal, preview and thumbnail where applicable. Preserve the current four primary tabs, art-off preference, accessible labels, reduced motion and large text. Use app tokens, Sheet and shared controls. Project boundaries and append-only log apply throughout. No edits to backup crypto, scheduling or headnote storage. Stop if a migration, unstated dependency or destructive change appears necessary.

**Mockup fidelity, every art slice (owner, 2026-12-22).** The plates are the standard for whether the output is good enough, never earlier app screenshots.
- **Builder, before coding:** view each plate on the slice's **Compare.** line and read its atlas.json entry.
- **Builder, while coding:** where atlas.json or loom.js fixes a position, size, count or crop, add a test that holds the scene commands to it within the 2% registration rule.
- **Builder, report:** any deliberate departure from a plate (a moved, rescaled or omitted element) is a decision for the coordinator, with the plate id, the offset and the reason. Never make one silently.
- **Checker:** gives each Compare plate PASS, FAIL or CANNOT-REPRODUCE under the reference rules below, and records it in checks.json and PROGRESS.md. CANNOT-REPRODUCE never counts as a pass.
- **Done:** a slice is done only when every Compare plate has a verdict and each FAIL is fixed or the owner has accepted it.

## Standing decisions

- Execution baseline inspected at origin/main dcebd6e. This planning worktree predates the current journal and Pray. At build time the orchestrator brings approved documents onto a fresh sibling build branch based on updated main, reconciles any intervening file moves, then runs one outcome per ordered commit. Use one build worktree at a time. Preserve unrelated uncommitted edits. The planning session hands off the approved documents via issue #84. Apply the current queue and release rules in AGENTS.md.
- Hard rules from §13.6 and AGENTS.md. Events append-only. All migrations additive-only and none proposed. Log.write alone stamps ts, tz_offset, local_date and build_sha. No Math.random(). No imports from src/lab, src/partner or src/cue. Headnotes never log, notify or use the network. No new cloud service, generative service, user identifier, persistent bitmap, raw quotation or licensed-text cache.
- Approved scope. Use React Native Skia for the textile renderer only, contingent on the native build and performance gate in S02. Retain SVG engraving and existing Reanimated motion. Retain one editable detail per seal while it is the current reading that day. Older work is view-only. A later seal can add its own detail. No gold or wildflower gap controls in the product. Read light affects ink, never saved dyed bands.
- Scope of reference. plan.html contains the stable targets. plates/ is the frozen evidence, atlas.json the 17 chapter and 45 choice catalogue, loom.js the drawing study, tapestry.js and tapestry.css the interactions. Rebuild only the optional live study with node docs/plans/tapestry-art/build.cjs. It uses the tracked interface-audit/edition/mockup.html. Do not regenerate the approved references from the implementation under test. Keep original IDs and add a separate revision on an approved art change.
- The coordinator owns cross-slice integration, history replay, cache invalidation on restore, product navigation compatibility and final evidence. The owner confirms visual judgement once at the end. Later bespoke NT books in groups of roughly five are separately scoped releases.

## Smart Review

An independent read-only reviewer checked the intent and repo seams before slicing. Repowise serves an unrelated project here. Evidence came from origin/main and source tests. The following design changes address each finding. Implementation proof is pending.

| Risk | Evidence and resolution |
|---|---|
| HIGH · false chapter spans | src/text/sittings.ts buildDailyPortion and test/sittings.test.ts supersede old merge comments in session.ts. A current sitting belongs to one chapter. S01 reads existing ranges. No extra event in the seal transaction. No guessing historic merges. |
| HIGH · wrong parent or day | Log.eventsOn sorts by time. Log.write returns void. S09 serialises writes, checks the latest global seal, verifies the inserted row and rolls back the pick alone across 4 AM. Replay consumes the complete id stream before filtering. |
| HIGH · artwork changes on translation switch | src/text/provider.ts and assets/bible/web.json. S09–S12 freeze a versioned WEB reference map, intersect actual verse ids, disclose the WEB source, persist no wording. |
| MEDIUM · overlaps, travel and false absences | S01 unions range coverage. S06–S08 use offset-at-seal, distinct global logical dates and intersection with existing coverage. Never derive gaps from a book-only query. |
| MEDIUM · stale prompts and navigation | S09 separates the offer from success effects and cancels stale work. Rechecked current origin/main after the review. DismissalZone now renders BookCloth directly. S13 preserves Pray, dirty guards and existing Library stacks. |
| LOW · inaccurate type annotation | S09 documents use of verse_first on the new event in src/log/types.ts without repurposing unrelated fields. |

A second independent review examined the placement rules and the partial-reading cases.

| Risk | Resolution |
|---|---|
| HIGH · split bands expose a branch tip or half a waterline | Test the complete support and needed space against coverage through this seal. Limit the verse to this sitting. Omit any subject with no valid pose. |
| HIGH · later scenery shifts earlier choices | Freeze the v1 geometry, matching, masks, repairs, tie order and measurements. Protect earlier details through later passes, restore, resizing and replay. |
| MEDIUM · editing a verse leaves a stale preview or a phantom reservation | Compare alternatives against one pre-choice scene. Check the latest pick and seal inside the write. Rebuild only the final valid choice per seal and allow removal even when no new option fits. |
| MEDIUM · fixed examples overstate coverage | Treat atlas.json as a visual study. Test first, split, twenty-band, dry and crowded panels separately from the word scan. |
| MEDIUM · future knowledge changes the past | The follow-up review requires one fixed baseline, unread portions of split chapters and no invented certainty where motifs compete. Freeze the forecast inputs and tie order. Check the river example in both reading orders and after restoration. |

## Placement rules

**Inputs.** A word or curated reference proposes a subject. The scene decides whether it can be pictured. The live two-book demo and atlas.json use illustrative fixed coordinates. Use them as style and framing references only. The placement studies in plan.html#placement take precedence on contact, pose and eligibility. Never treat a reference crop as proof of a surface.

**Geometry.** The very function emitting a branch, bank, slope, doorway or border must also emit its support under the same transform. Use stable ids, path or polygon, connected component, depth, tangent, foreground mask, colour roles and local capacity. Keep negative space, sun and moon, skyline accents, architecture, counting diamonds, fringe and repair strips protected except for a named in-place change to that feature. A book family or colour sample alone is never a support. No object detection. Proposed v1 measurements for implementation and visual review follow. Use a fixed logical 760 × 504 grid, quantise geometry to 1/16 unit, and measure in logical space before device scaling.

| Subject ids | Allowed placement and hard rejection |
|---|---|
| songbird, birds | Seat both feet on one exposed branch segment connected to a visible limb. Fit the toes to the tangent within one unit. Keep head, feet and tail clear. Orient toward the open part of the scene. A bird may use an authored flight pose if the text permits and the full wingspan fits clear sky. Never add a freestanding twig to justify a perch. |
| moths | Use a clear pocket of air near a woven textile, lamp or doorway. Keep wings clear of architecture, flame, open warp and neighbouring motifs. |
| waves, current, fish, boat | Require a connected visible water polygon. Align current and crest with local flow, scale spacing with depth and clip foam and reflections to the banks. Fish stay underwater. The entire hull contact line needs one stretch of water. Mast and sails need unobstructed woven space above it. A narrow river can take ripples while rejecting a ship. |
| olive, almond, grapes, autumn | Attach at a compatible joint on a real olive, almond or vine, or recolour designated existing foliage. Preserve the parent branch and leaf depth. Blossom is a state of a branch. |
| flowers, wheat, stones, shadow, fire | Root stems and stones on a visible field, bank or slope, matching its incline. Require a casting object for shadow, a grounded hearth or designated woodland clearing for fire. |
| mist, rain, wind, stars, light, rays, gleam | Restrict atmosphere to its designated sky, air or water pass. Light follows a source. Reflections require water. Keep the luminous focal disc, foreground foliage and earlier ornaments readable. |
| village, door, flask, pen | A village requires a buildable terrace. Modify an existing compatible doorway, respecting its arch. Rest a vessel or writing set on a suitable foreground ledge or work surface. |
| crown, ring, cord, silver | Use only authored ornamental spaces, such as a clear section of the hem or the valley’s designated arc. Respect its curvature and existing knots. Never turn a rejected landscape subject into a border icon. |

**Decision order.** For a proposed verse, enumerate its permitted poses, compatible supports and finite authored scales. Solve all alternatives independently. Work against a snapshot of this panel immediately after this seal’s band and repair, including all previously woven intervals. Check the verse against the actual sitting only. A reread may use an earlier woven surface. Exclude the choice being replaced for this seal, keeping all other reservations. Remove open warp, undyed repairs and hidden areas from the eligible support. Only already woven ornament lanes may host ornamental details.

1. Reject disconnected contact, any critical part outside the woven mask, overlap with protected or occupied geometry, an incompatible depth, or a scale below the pose’s readable minimum. For a discrete subject require its whole silhouette on cloth and at least 85% visible after intentional foreground occlusion. Contact and recognition features must remain visible. For clipped textures require a connected authored minimum run. No stray detached fragments.
2. Allow one prominent subject per reserved region. Reserve the shape, supporting contact and breathing room of at least 6 logical units or 10% of its short side, whichever is larger. Do not encroach on earlier reservations, intentional quiet areas or linen. At most one accent effect of the same kind per region. A repeat of the same verse can deepen its own thread in place without consuming another slot. Treat that one reservation as its existing support. No arbitrary shrinking, random retries or automatic substitutes.
3. Prefer the authored primary pose. Within a pose, rank by authored quality bands for secure contact, clear space and inward orientation. Use Room for later chapters below to break ties within the best band. Finally use stable support id, pose id and sample index. Try an alternate only if explicitly allowed for that verse. Use existing local pigments and depth. Weave behind appropriate foreground leaves and before the common grain pass.
4. Return either no placement or an immutable result with support id, transform, clip, paint order, contact, reserved area, pose-specific label and measured preview bounds. Derive the thumbnail and final commands from this same result. With no result omit that verse. Filter before deduplicating or capping the list. Zero matches means no prompt. Skip, no match and dismissal add no event. A saved choice always retains its Remove action for the active day.
5. Hold prior reservations across later contributions, ornaments, repairs and replay. Future foreground growth and linen route around them. Reserve a separate quiet repair lane for crowded returns. Rebuild from the ordered seal prefix using the last valid choice of each seal. Version 1 of tapestry_pick permanently selects v1 geometry, catalogue, masks, lookahead and tie-breaks. Changing a future scene must retain that compatible rendering path. Store no coordinates, pixels or screenshots. Any incompatible event version needs a separate reviewed plan.

### Room for later chapters

**Purpose.** Use a little foresight only to choose between equally convincing placements for the same verse. Keep the subject, eligibility and ordering of today’s choices independent of this preference. Never displace earlier work, reveal future art, withhold the sole good site, promise a future offer or ask the reader to manage space.

1. **Possible subjects.** From the frozen v1 catalogue and bundled WEB index, group still-unwoven verse ids by chapter and distinct motif on this panel only. Use the prefix immediately through this seal. Include unread parts of split chapters and skipped earlier chapters, even for a reader who starts in the middle. Exclude this sitting, finished verses and other panels. Use each chapter–motif pair once, before the picker cap. Keep any pose restrictions of its source verses. No assumption about reading order, date, translation, future gaps or which verses the reader will choose.
2. **Possible space.** For this calculation alone, use all the panel’s landscape geometry as though the remaining bands were woven. Keep existing choices, their margins, the real undyed areas and protected spaces, including future landmarks. Never import later events. Check each remaining subject independently against this same baseline with the usual contact, size and occlusion rules. Ignore subjects with zero viable sites already. Do not recursively look ahead.
3. **Cost.** For each equally good placement today, tentatively add its occupied area to the baseline. Count how many distinct chapter–motif pairs lose their last viable site. Prefer the lowest count. A long passage repeating a word counts once in that chapter. Where multiple future subjects rely on the same site, these are alternatives. The count is a preference, never a promise. Equal costs use the usual stable id order. No remaining candidates gives zero cost.
4. **Limits and replay.** Index possible subjects and finite pose sites once per version and panel. Derive occupied areas from the seal prefix. Test conflicts by intersecting precomputed site sets, with exact geometry for contact and final clearance. Do not enumerate reading sequences, load other panels, measure pixels, start a network request or use elapsed time to decide the result. Key derived caches by version, book, panel and prefix identity including edits. Invalidate on restore. Reuse the same pure comparison for preview, write validation and replay. Freeze the v1 index, quality bands and tie order before the first release. A later catalogue revision cannot change an old placement.
5. **Commitment.** The comparison leaves no saved reservation or visible placeholder. Only the chosen detail occupies space. Apply the actual woven mask afresh when the later reading is sealed. If the reader skips it, changes course or never comes back, today’s composition is still complete.

**Reference fixture.** Use room-centre, room-pool and room-together in plan.html#room-ahead. In this illustrated river pose, Ecclesiastes 9:12 has two comparably good fish sites. The only continuous run supporting the long 11:1 wave pattern crosses the central site. Verify the actual stroke envelopes, bank clipping and margins in the fixture. The two costs attributable to this pattern are 1 and 0. Pick downstream in the initial preview. Later ripples must fit without changing either fish. The first frame is a rejected alternative, never a step that moves a saved choice. Also run with the central site as the only valid option today. Keep the fish there even if the later pattern would have to be omitted.

**Drawing evidence for the fixture.** The three studies share a 402-unit crop centred on (384, 344) in the valley. At 760 × 504, the fish centres are (323, 370) and (376, 383) in the bend, or (458, 397) and (513, 404) downstream. Both poses use scales 0.86 and 0.70 and angles 0.21 and 0.16 radians. Sample the river and individual stroke masks before grain. At 3 samples per unit the bend intersects the proposed wave pattern, while the downstream pair stays over 21 units clear of it. Neither fish crosses a bank. Require at least 12 units between these motifs for this fixture, allowing 6 on each side. These measurements describe the artwork for comparison only. Compute actual placements from supports during implementation.

**Evidence.** Report lexical candidates, suitable placements and actually offered verses separately. A whole-chapter word hit cannot certify an offer. Test split and out-of-order masks, both single- and twenty-band panels, crowded and empty surfaces and no-eligible cases. Log only synthetic test counts and fixture ids. For each visual diff include the seal prefix, pose, support id and crop in test evidence. These studies show expected outcomes. The live mockup does not yet perform this test.

## Slices

One ordered commit per section including the audit and release evidence. All changes below are proposals. “NEW” means create in the future build branch. The focused test named in each step is part of the full gate.

## S01 — A journal that remembers

Depends: none. Worker: slice-builder-hard. 🟡 High effort due to legacy range reconstruction.

**Outcome.** Rebuild each chapter from past seals. The journal opens on the book you finished, even if another book is queued.

**Demo.** Seal two non-overlapping parts of James 1, restart, then finish the book with another one queued. The journal count uses the sealed book and both parts. Keep the existing illustration until its scene lands.

**Safety and recovery.** Read-only projection. An empty result cannot rewind a seal. Retry reloads the facts on the same day.

**Compare.** screen-journal, j-half.

### Files

- `src/log/tapestry.ts` — NEW — readWeaveEvents(db) returns a narrow parameterised read of all seal facts in id order, with id, ts, tz_offset, local_date, book, chapter, sitting, verse_first and verse_last. Keep SQL in log. No writes or history backfill.
- `src/tapestry/history.ts` — NEW — project(events, canonicalVerseIds) returns book/panel/chapter coverage and ordered contributions. Use actual ordered WEB ids, checked inclusive ranges and disjoint union. Discard malformed references, clamp to existing ids, keep unknown ranges as an undyed edge mark labelled “Range unavailable”. Never infer a finish from verses_count, a later chapter or a historical merge. Repeated coverage is separate from new coverage.
- `src/text/index.ts` — MODIFY — Export bundledVerseIds(book,ch) over WEB.books for sparse canonical lists. Use bundledChapterCount for panel extents of at most 20.
- `src/flow/Flow.tsx` — MODIFY — Derive the committed journal snapshot for the loaded day from the actual seal id, session.book and session.chapter. Refresh on committed seal, logical day, DB replacement and reactivation. Never use the advanced meta cursor. Pass to DismissalZone.
- `src/flow/DismissalZone.tsx` — MODIFY — Add optional journal summary below the heading, keeping BookCloth initially. Preserve finishing prompts, offers, draft actions and settings. Missing events or failed projection leave Reading sealed and existing actions usable, with inline retry via ActionButton.
- `docs/brand-voice-inventory.json` — MODIFY — Review the journal’s behavioural facts, operational errors and Scripture excerpts with its current classifications. Add the scripture category for the sealed passage in DismissalZone and keep the inventory aligned with the text-bearing screens through S09.
- `test/tapestryHistory.test.ts` — NEW — Use the session and log fakes with real migration and canonical ids. Cover partial, overlap, unknown, malformed, out-of-order, queue handoff and interrupted read. Assert no writes during projection.

### Tests and verification

Run `npx vitest run test/tapestryHistory.test.ts test/session.test.ts test/sittings.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 1, 4, 12, 13 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Revert the summary and projection together. The log is untouched.

## S02 — James, from ink to cloth

Depends: S01. Worker: slice-builder-hard. 🟡 High effort due to native dependency and a new drawing pipeline.

**Outcome.** Give the coast, cottage and olive tree one shared drawing. The five engravings lead to a sunlit, richly woven coast.

**Demo.** Open James 1 through 5, including a split sitting. Compare the first line of coast on Read and the completed journal against j01–j05. Inspect at phone and tablet widths.

**Safety and recovery.** Confirm a dev-client rebuild and a release-like dev smoke render with the orchestrator. Stop if the dependency, performance or fidelity gate fails. A renderer change needs owner review. Preserve the read and seal fallbacks.

**Compare.** j01…j05, j-complete, j-start, j-half, screen-read, screen-journal.

### Visual baseline and comparison rules

| Surface | Current app at dcebd6e | Planned check |
|---|---|---|
| Read | ChapterOpening → Engraving. Reference-keyed sceneFor and role-based paths. Newsreader scripture and display, Schibsted Grotesk controls in src/ui/tokens.ts and docs/index.html. | Compare ink and day crops. Same cottage roof, shoreline, tree forks, river bends and sky centres. Cropping changes by chapter. Pick, seal and revisit never alter the ink drawing. |
| Journal | Flow.handleSeal → DismissalZone. Date 11/16, spaced 1.3. Title 34/40. BookCloth margin 12 above and 16 below. Reading sealed 26/32, note 14/20. | Preserve hierarchy, align cloth edge with art, keep date and reading above it. Use the small sealed/count row and verse caption from the study. Keep Memory, headnote, next book and promotion actions. |
| Material | SVG BookCloth and binding remain the book-cover language. Width determined by available reading column. | Distinct warp, over-under fibre, tapered hatch, warm gold and navy border, irregular fringe. Details obey occlusion and grain. No image overprint, crude vector marks, eye symbols or calendar. Preserve legibility at phone size. |
| Light | Reader paper #FAF5E8, ink #171C27, thread #2E3A8C. Night #141F3A, ink #F5EFD9, accent #F3D391. | Use useAppearance().palette and the real tokens. Separate colour of the room from recorded dye. Daytime and mixed dye samples are proposals beyond the prototype’s three lighting presets. |
| Controls | Existing Sheet, RuledRow, ActionButton, IconButton and 44pt floor. Read / Memory / Pray / Library. | Keep current navigation. Screen captures reflect the current ribbon with a synthetic empty Pray destination. Keep all app prayer actions and book-end choices intact. Reserve targets with padding, visible focus in palette.focus, pressed tone in palette.soft, tick and spoken selection, scrollable content and focus restoration. Avoid new raw controls. Keep new copy within existing inventoried screens. |
| Motion | Hold 1,200 ms, settle 300 ms, stitch 360 ms, shared useMotion. | Keep the hold and its existing alternatives. Prototype seal animation 1,650 ms, return pause 240 ms, replay pace max(490 ms, 4,500 ms / panel size) as references. Do not delay success. Show final frame immediately for reduced motion and never auto-replay on reopening. |

Reference rules for every visual demo. Use the filenames in plates/ as stable ids. Read the 760 × 504 drawing in loom.js logical coordinates. A swatch uses [name, centreX, centreY, width] from atlas.json at 216:156, clamped vertically to 41…420. Compare the same book, chapter, light, gap and choices. Verify silhouette registration within 2% of scene width, correct counts and crop focus, visible fibre at display scale, continuity at seams and zero unwanted clipping. Glyph rasterisation may vary by platform. Test semantics independently of raster similarity. A frozen picture is for judging the build, never an app asset.

### Files

- `package.json` — MODIFY — Resolve Expo-compatible @shopify/react-native-skia with the project package manager. Check the repo’s actual Expo and RN versions, native platforms and dev build before committing to the renderer.
- `package-lock.json` — MODIFY — Capture only the compatible install and required transitive changes. No image-processing library.
- `src/tapestry/scene.ts` — NEW — Declare immutable Scene, Path, BandMask, pigment roles, supports and protected areas per Placement rules. Implement a versioned fixed integer seed per book, panel, object and detail. Use loom.js W=760, H=504, Y=41…420, header ratio 760:292. Clip each canonical chapter index independently, bottom up. Reveal only the recorded horizontal verse intervals within its band. A fresh band never overwrites an earlier one.
- `src/tapestry/james.ts` — NEW — Port the shapes underlying hills, water, field, cottage, olive, harvest and the five views. Emit branch curves, connected water and banks, flow, field, ledge, doorway, open sky and protected shapes from the same paths as the ink and dyed passes. No history input in the ink pass.
- `src/ui/art/Tapestry.tsx` — NEW — Implement Tapestry(snapshot,width) with a Skia picture for the scene, border, warp, curved bands, grain and fringe using scene data. Render in logical units with a capped offscreen size. Group strokes by paint and cache a bounded number of pictures, no JS per thread on every frame. Reserve aspect ratio before drawing. Failure falls back to the existing drawing and a factual label.
- `src/ui/art/Engraving.tsx` — MODIFY — Use matching cropped ink paths for the five James Read openings with the existing light and motion props. Keep BookCloth, cover, compact and artwork-off paths unchanged. Expose an explicit reading variant if callers cannot otherwise be distinguished.
- `src/flow/DismissalZone.tsx` — MODIFY — Display Tapestry for a James snapshot at the existing journal art slot, honour artwork off. Preserve the metadata, completion actions and non-James fallback.
- `test/tapestryScene.test.ts` — NEW — Check deterministic same-seed commands, landmark registration, 5 ink windows, empty warp, partial masks and bounds, including fan-out/path cost. Test support registration after transforms, including reflected boughs. Use test/artRegistry.test.ts for the existing SVG budget.

### Tests and verification

Run `npx vitest run test/tapestryScene.test.ts test/artRegistry.test.ts test/appearancePalette.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 2, 4, 11, 14, 15 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Revert the dependency, lockfile and render changes together and rebuild the prior dev client.

## S03 — Ecclesiastes by moonlight

Depends: S02. Worker: slice-builder-hard. 🟡 High effort due to shared branching geometry in twelve crops.

**Outcome.** Draw the winding river, lunar arc and almond branches. Twelve different windows lead to one moonlit valley.

**Demo.** Read Ecclesiastes 1, 6 and 12. Compare all twelve compositions with the atlas. Sealing 12 reveals the full valley and both banks.

**Safety and recovery.** Rendering is read-only. A missing variant falls back locally and cannot block the journal.

**Compare.** e01…e12, e-complete, screen-valley, screen-read-e.

### Files

- `src/tapestry/valley.ts` — NEW — Translate loom.js valley, almond, bough and river geometry with the fixed 12 views. Preserve the moon phases, paired banks, fine water reflections and negative space. Separate base blossoms from the additional verse bloom. Emit almond branch joints and tangents, flow and bank masks, the ornamental arc and foreground occlusion from the paths themselves.
- `src/tapestry/scene.ts` — MODIFY — Resolve the Ecclesiastes scene with 12 masks and independent geometry seeds. Map Ink, warp and yarn roles to the same paths.
- `src/ui/art/Engraving.tsx` — MODIFY — Resolve Ecclesiastes Read crops and preserve neutral header geometry across history and viewing lights.
- `src/ui/art/Tapestry.tsx` — MODIFY — Register valley rendering alongside the coast. Keep thin light stitches and deep shadows at narrow widths.
- `src/flow/DismissalZone.tsx` — MODIFY — Enable the matching journal drawing for Ecclesiastes, preserving all unhandled paths.
- `test/tapestryScene.test.ts` — MODIFY — Test all 12 windows and masks, bank silhouettes, semantic foreground order, stable seed and unchanged James fixtures. Check branch continuity and that each water sample falls between the drawn banks.

### Tests and verification

Run `npx vitest run test/tapestryScene.test.ts test/artRegistry.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 2, 4, 14, 15 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Remove the valley dispatch and restore its former illustration.

## S04 — Landscapes for the wider canon

Depends: S03. Worker: slice-builder-hard. 🟡 High effort due to adapting existing SVG geometry to textile commands.

**Outcome.** Give river, sea, field, desert and mountain books a common drawing language. These chapters have recognisable scenery at every stage.

**Demo.** Compare a river bend, shore, cultivated field, desert palms and crags in Read and the same chapter’s woven band. Try one one-chapter book.

**Safety and recovery.** Use existing registry geometry as input. No new assets in the application bundle. A missing family must be reported in tests.

**Compare.** family-river, family-sea, family-fields, family-desert, family-peaks.

### Files

- `src/ui/art/registry.ts` — MODIFY — Expose the book’s base family from BY_BOOK separately from chapter overrides. Preserve familyOf, sceneFor, ARTWORK_SAMPLES and bindingFor. Dedicated James and Ecclesiastes take precedence.
- `src/tapestry/families.ts` — NEW — Map river, sea, fields, desert and peaks from geometry.landscapePaths into a panel-wide world. Align horizon, water, tree line and foreground. Export only actually drawn support paths and exclusion masks with each family. A dry desert exposes no water. Adapt paths as ranked dye layers, stitch contours, hatching and thread highlights at the same density as the two full studies. Match geometry to the ink crop. Avoid stretching a complete engraving into one thin band.
- `src/tapestry/scene.ts` — MODIFY — Bind a unique seed to book and panel, independent of appearance or reading time. Select chapter crops and a contiguous panel scene for supported families.
- `src/ui/art/Engraving.tsx` — MODIFY — Share the chosen family crop with the matching Read header. Preserve existing special scenes until S05.
- `src/ui/art/Tapestry.tsx` — MODIFY — Dispatch the five families through the same surface, clipping and finish as James.
- `src/flow/DismissalZone.tsx` — MODIFY — Show supported families through the journal with safe fallback for the remainder.
- `test/tapestryCanon.test.ts` — NEW — Enumerate CANON and bundled ids for covered families. Include one-chapter Obadiah, chapter bounds, distinct seeds and path budgets. Assert bindings are unchanged.

### Tests and verification

Run `npx vitest run test/tapestryCanon.test.ts test/artRegistry.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 2, 3, 14, 15 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Restore the previous supported-book filter and registry.

## S05 — Every book has a home

Depends: S04. Worker: slice-builder-hard. 🟡 High effort due to coverage of all reference exceptions and panel seams.

**Outcome.** Complete the remaining families and the longer hangings. All 1,189 chapters fit, including short books and the last ten Psalms.

**Demo.** Seal the last chapter of one panel, begin the next, then open Psalm 150. See separate panels 1–20, 21–40 and 141–150. Test a single-chapter letter.

**Safety and recovery.** Unknown ids render the operational fallback. Keep valid chapter-level exceptions distinct from base families.

**Compare.** family-stars, family-garden, family-vines, family-city, family-lamp, family-relief, family-first-waters, family-river-of-life, panel-twenty, panel-next, panel-fin.

### Files

- `src/tapestry/families.ts` — MODIFY — Add stars, garden, vines and city. Honour PLATES and named exceptions relief, first-waters and river-of-life plus lamp using the original distinctive landmark in a reserved local layer. Keep a continuous base landscape and a specific crop per chapter. Emit transformed supports for vines, terraces, built surfaces and ornamental lanes. Protect chapter landmarks even before they appear.
- `src/tapestry/scene.ts` — MODIFY — panel=floor((ch-1)/20), first=20*panel+1, last=min(first+19,total). Use actual length for masks, ornaments, crop and accessibility. Mark unvisited panels as empty and untouched chapters as warp. No nearest-book fallback for valid canon ids.
- `src/ui/art/Engraving.tsx` — MODIFY — Resolve family crops and characteristic exceptions. Keep all reference-only surfaces stable across history, including compact fallback.
- `src/ui/art/Tapestry.tsx` — MODIFY — Fit 1–20 bands, legible diamonds, consistent aspect and a complete frame per panel.
- `src/flow/DismissalZone.tsx` — MODIFY — Show the sealed panel range and per-panel count in long books. Retain the title and short-book format.
- `test/tapestryCanon.test.ts` — MODIFY — Resolve all 66 books, every chapter and exception. Verify 1,189 valid routes, panel joins, last short panel, no cross-panel paint and no blank drawing.

### Tests and verification

Run `npx vitest run test/tapestryCanon.test.ts test/artRegistry.test.ts test/editionJourney.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 2, 3, 4, 12, 15 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Restore the prior set of supported families without changing recorded progress.

## S06 — Light kept in each band

Depends: S05. Worker: slice-builder-hard. 🟡 High effort due to time zones and independent paint layers.

**Outcome.** Colour each new thread by the local hour it was sealed. A dawn reading stays warm when you return at night.

**Demo.** Seal synthetic portions across midnight, the 4 AM boundary and a timezone change. Switch Read paper and restart. The same contribution keeps its original colour.

**Safety and recovery.** No current clock lookup for the past. A malformed date never becomes a synthetic absence.

**Compare.** j-dawn…j-night, e-dawn…e-night, j-mixed.

### Files

- `src/tapestry/history.ts` — MODIFY — Derive hour with new Date(ts + tz_offset * 60000).getUTCHours() for valid timestamps and east-positive offsets. Reuse lightAt with boundaries 05, 08, 17 and 20. Date comes only from stored local_date. Mark corrupt time unknown with neutral dye.
- `src/tapestry/scene.ts` — MODIFY — Apply dawn, day, dusk or night palettes within each contributed interval. Render stable geometry with shared light/shadow roles. Keep transitions narrow at band seams. Never repaint a whole book using the newest hour.
- `src/ui/art/Tapestry.tsx` — MODIFY — Composite cached light layers with interval masks. Key caches by revision, panel, contributions, render scale and surface variant. Clear derived pictures on DB replacement or history changes.
- `src/flow/DismissalZone.tsx` — MODIFY — Show the sealed local time, using the date line’s logical day. Omit a clock when time is unknown.
- `test/tapestryLight.test.ts` — NEW — Exercise all threshold minutes, DST offset changes, travel, invalid times, mixed seals and altered current paper. Assert earlier pigment commands remain identical.

### Tests and verification

Run `npx vitest run test/tapestryLight.test.ts test/time.test.ts test/appearancePalette.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 4, 5, 12, 15 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Revert to neutral per-scene dye while keeping source facts.

## S07 — The days away

Depends: S06. Worker: slice-builder-hard. 🟡 High effort due to grouping global dates and weaving contour-following fibres.

**Outcome.** Leave the warp open, then weave in undyed linen. You can see a pause in the landscape and tap it for dates.

**Demo.** Return on 15 December after sealing on 11 December. Before returning see open warp. On return see three flax picks for 12–14 December. Inspect their dates. Compare one day and a week.

**Safety and recovery.** No day is penalised or synthesised as a log entry. Layout and touch geometry must agree at both sizes.

**Compare.** screen-open, screen-dates, j-return0…2, e-return0…2, j-gap0…7, e-gap0…7.

### Files

- `src/tapestry/history.ts` — MODIFY — Find complete days with no seal anywhere between adjacent distinct valid stored logical dates. Group before filtering by book. Use calendar arithmetic in src/log/time.ts, excluding both endpoints. No gap on switching books when another book was read. Never invent time before a first seal or count the open current day. Keep an open tail on the last active work until a real return. Attribute a closed interval once to the returning seal. Reject backwards or malformed dates.
- `src/tapestry/placement.ts` — NEW — Implement the pure placement rules above for any pose descriptor, including occupied areas and a separate linen path. Implement the bounded comparison of future site sets on tied verse placements. Accept a panel index as data. No dependence on the verse UI or on later events. Return a stable placement or none. Use this first for repair space, then for verse details in S09.
- `src/tapestry/linen.ts` — NEW — layLinen(gap, band, contour, reservations) returns the thread paths and the same hit region. Use loom.js terrace as the material study. Replace the dyed fibres locally, keep highlight, shadow, slubs and local slope, allow occlusion by nearer plants. One pick per missed day up to seven. Keep seven visible for longer gaps and disclose the full count and interval on tap. Never run a straight stroke across the picture. Reduce dye intensity on return, recover over the next two sealed days. Retain prior repairs.
- `src/tapestry/scene.ts` — MODIFY — Allocate a bounded area for each return within already woven coverage or the new band. Separate subsequent repairs from earlier ones and preserve all occupied supports. Return the exact undyed mask to the scene. Open warp transitions left to right into flax without changing existing motifs.
- `src/ui/art/Tapestry.tsx` — MODIFY — Use a shared accessible control to inspect each patch by its measured position, expanding the tap region to 44 or offering a single equivalent details list for crowded marks. Present the gap count and local dates as text. Restore the prior caption on dismissal.
- `src/flow/DismissalZone.tsx` — MODIFY — Switch between gap facts and verse caption in place. Keep the active journal title and links stable. Reading in another book must not create an accusation of absence.
- `test/tapestryGaps.test.ts` — NEW — Seed zero, one, three, seven, 35 and repeated gaps. Assert stored dates, leap/month/year boundaries, hit area, long cap, recovery, no false gap across books and unchanged seals.

### Tests and verification

Run `npx vitest run test/tapestryGaps.test.ts test/time.test.ts test/tapestryHistory.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 6, 11, 12, 15, 16 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Remove the linen and inspector together while preserving day counts.

## S08 — See the story again

Depends: S07. Worker: slice-builder-hard. 🟡 High effort due to intersection masks, animation and lifecycle cancellation.

**Outcome.** Deepen reread passages and replay the making of the cloth. You can follow the work from bare threads to the final detail.

**Demo.** Revisit half a chapter, then play, pause, resume and leave the journal. The partial ornament remains when reopened. Reduced motion shows the finished state immediately.

**Safety and recovery.** Never resubmit a seal or run pending completion handlers on replay or rehearsal. Old work stays visible if animation fails.

**Compare.** screen-replay, j-half, j-last, j-reread, e-reread.

### Files

- `src/tapestry/history.ts` — MODIFY — Classify only intersecting known verse coverage as repeat. Keep a bounded count and previous facts. Never mistake the second sitting of a split chapter for a second reading.
- `src/tapestry/scene.ts` — MODIFY — Darken only intersecting fibres with a capped wash. Add running embroidery along the actual seam with small gold ornaments, preserving linen dates, shape and existing details.
- `src/tapestry/replay.ts` — NEW — previewAt(history,t) yields a read-only prefix. Show each recorded interval in order including the open gap before its repair. The final frame exactly equals normal projection. Bound playback for long histories. Define stopped, paused, resumed and complete states.
- `src/ui/art/Tapestry.tsx` — MODIFY — Use Reanimated for masks over cached commands and useMotion to honour system and in-app reductions. A fresh seal reveals once. Pause freezes, resume continues, leaving resets to complete and releases work. Skip playback under reduced motion and offer static progress. No haptic, prompt, log or notification side effects.
- `src/flow/DismissalZone.tsx` — MODIFY — Expose labelled replay and pause/resume controls. Gate new-thread motion by the real fresh seal signal and report completion or cancellation to the parent.
- `test/tapestryReplay.test.ts` — NEW — Compare partial repeat vs adjacent sitting, exact prefix and final state, interrupted playback, reduced motion and stable event counts.

### Tests and verification

Run `npx vitest run test/tapestryReplay.test.ts test/motionTokens.test.ts test/tapestryHistory.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 4, 7, 11, 13, 15 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Turn off replay and repeat embroidery without changing the first coverage.

## S09 — Choose a verse after sealing

Depends: S08. Worker: slice-builder-hard. 🟡 High effort due to protected log vocabulary, day race and recovery.

**Outcome.** Check the five James 5 candidates against the cloth before offering them. Skip, add, replace or remove one detail while today’s reading is current.

**Demo.** Use a James 5 fixture with visible ledge and open sky. Seal the chapter. Choose 5:14, reopen and switch to 5:18. Remove it, dismiss and relaunch. Repeat across 4 AM and after a synthetic write failure. The original seal remains exactly once.

**Safety and recovery.** Keep choice validation and scene catalogue pure. The existing event row shape is sufficient. Stop for a separately reviewed design if it is not. On input inconsistency preserve seal, show an operational message and reload the latest state.

**Compare.** screen-choose, screen-flask, screen-change, screen-skip, proposal-retry, j05-v2…18.

### Files

- `src/log/types.ts` — MODIFY — Add EventType tapestry_pick. Document verse_first as a chosen WEB verse number on a pick, explicit null for removal. Keep verse_last null on picks. No schema or backup format change.
- `src/log/tapestry.ts` — MODIFY — Implement savePick(db, log, expectedSeal, expectedPickId, eligibleIds, v, previewKey) in a separate synchronous db.tx. Compare the most recent global seal ORDER BY id DESC to expected id, date, book, chapter, sitting and range, plus live session/DB generation. Check latest pick id including null. For a new choice rederive the legal placement in that transaction from actual sitting ids, range and current scene. Reject stale preview keys, including changes to pose, support or crop. Allow null removal even with no candidates. Suppress no-op duplicates. Log.write with type, book, chapter, sitting and verse_first only. Read back last_insert_rowid() on the same connection and verify type, identity and writer-stamped logical date. Throw on mismatch so only this pick rolls back. No transaction spanning an await. Read all seals and picks ordered by id. Every seal resets the parent even if invalid. Other events including book_finish do not. Accept only matching, same-day, in-range, known picks. Check v1 placement on each seal’s own history prefix. Last valid pick per seal wins. An explicit null clears. Ignore orphans and unknown types before panel selection.
- `src/tapestry/choices.ts` — NEW — Start frozen v1 WEB catalogue with j05 entries from atlas.json. Intersect canonical eligibility with real sitting ids, respect omitted verses and query bundledPassage one verse at a time. Retain WEB source label on previews and quotes whenever the active translation differs. Never store quotations. Filter through placement.ts before forming the list, using a common snapshot without this seal’s current choice. Pass the immutable remaining panel index to placement.ts. Never expose forecast subjects in the picker. Unknown/missing ranges offer nothing. No eligible verses means no unsolicited empty sheet.
- `src/tapestry/details.ts` — NEW — Emit the five j05 motif commands from loom.js, including carved doorway, woven oil flask, wing markings and rainfall. Use the same scene and crop for preview and applied result. Supply pose bounds, scale limits, contact paths, clip rules and protected recognition features. Derive commands and accessible labels from the resolved pose. Render only after successful commit.
- `src/flow/Flow.tsx` — MODIFY — Pass current sitting ids, committed snapshot, active/day/reading generation and separate save handler to DismissalZone. Arm the one-shot offer only after result.ok in handleSeal. Keep existing success, haptic and notifier handling outside it. Clear on blur, restore, day switch or competing sheet. No offer on launch, already-sealed refusal, retry of a seal, tour, replay or rehearsal.
- `src/flow/DismissalZone.tsx` — MODIFY — After reveal or immediately when reduced, use the existing Sheet host pattern with one surface. Display “Weave a verse in?”, exact excerpt, reference, actual thumbnail, selected mark and Skip. The caption reopens it. Back or dismiss keeps the selection. Keep Remove reachable for a saved choice even with no replacements. Remove appends the clear event. Failure shows inline retry with the last confirmed selection. Revalidate every attempt. Use shared controls and 44+ targets, return focus and wrap labels. While artwork is off suppress automatic art prompts and keep a text-only optional action.
- `src/ui/art/Tapestry.tsx` — MODIFY — Render committed scene details under the final grain and use that very drawing for thumbnails. Invalidate journal after save. Preserve original clipping, chronological order and finish actions.
- `test/tapestryPick.test.ts` — NEW — Run Log, migrated DB, actual session seal, eligibility, transaction, replay, buildDump and restoreDump v1/v2 end to end. Assert no extra seal or change in derived days. Cover writer day rollover, stale id, interrupted save, duplicate tap, malformed events, clock rollback, omissions, stale preview or pick, dismissal, removal with zero replacements, book_finish, old backup and idempotent retry.

### Tests and verification

Run `npx vitest run test/tapestryPick.test.ts test/backup.test.ts test/log.test.ts test/session.test.ts test/ui-contracts.test.ts test/brand-voice.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 8, 9, 11, 12, 13, 15, 16 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Disable offer and writes, retain tolerance for existing pick rows. Never delete or rewrite events.

## S10 — Keep details across James

Depends: S09. Worker: slice-builder-hard. 🟡 High effort due to contact geometry and prefix replay.

**Outcome.** Fit eleven James 1–4 motifs to their surroundings. A ship can stay offshore while a later reading lights the doorway.

**Demo.** Compare James 3:4 alone on a fresh panel with a full James 1–3 history. Only the latter can carry the illustrated boat. Also try waves, ring and mist in fitting scenes. Compare the full composition with switching just one verse. Check the five-chapter example with several ornaments.

**Safety and recovery.** Use canonical ids with a stable mapping. A missing detail suppresses only that offer.

**Compare.** j01…j05, j-many, screen-boat, screen-ship, fit-cut and j03-v4.

### Files

- `src/tapestry/choices.ts` — MODIFY — Register j01–j04 from atlas.json. Assert all 16 James choices against the actual bundled lines. Keep only the eligible subset after a split. Group unread WEB ids by chapter and motif for the panel comparison. Never use the live app’s future log.
- `src/tapestry/details.ts` — MODIFY — Port waves, flowers, crown, ring, wheat, boat, fire, songbird, olive, village and mist as pose descriptors for placement.ts. Check hull contact separately from sail clearance. Use local water flow for waves. Place before thread grain and use mask-aware bounds.
- `src/tapestry/scene.ts` — MODIFY — Rebuild occupied areas in seal order. Keep prior details, supports and lighting. Apply the in-place repeat rule. Never force a fallback into the hem.
- `test/tapestryPlacement.test.ts` — NEW — Exercise complete versus severed branch, partial hull, blocked mast, dry ground, water clipping, scale, depth, protected and crowded areas, spacing and stable ties. Compare preview and final commands. Cover a scarce future site, exhausted options, equal costs, a sole valid placement today, no future subjects, split chapters, repeated words and out-of-order reading. Check earlier placements across future seals, linen, edits, removal, rereads, resizing and restored logs.
- `test/tapestryDetails.test.ts` — NEW — For each of 16 James references verify the text and a suitable fixture against the plain scene, plus an ineligible fixture. Exercise accumulated variants and exclusions. Check a repeated draw leaves previous objects fixed.

### Tests and verification

Run `npx vitest run test/tapestryPlacement.test.ts test/tapestryDetails.test.ts test/tapestryPick.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 8, 9, 14, 15, 16 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Disable new James offers while preserving their stored ids for later replay.

## S11 — The valley’s verse details

Depends: S10. Worker: slice-builder-hard. 🟡 High effort due to dense artwork across twelve bands.

**Outcome.** Find a place for each of the twenty-nine Ecclesiastes motifs where the scene permits. Branches bloom, birds perch and the silver cord follows the sky.

**Demo.** Choose the fish in 9:12. Compare their placement before and after adding 11:1, then repeat without adding ripples. In chapter 12 compare stars, songbird, almond blossom and silver cord. Replay after earlier selections and verify full-scene positions and the illustrated picker agree.

**Safety and recovery.** Fallback to the bare band on an unavailable ornament. Keep the committed reference available.

**Compare.** e01…e12, e-many, screen-choose-e, screen-bird, fit-perch, fit-flight and fit-ripples with their respective -before studies, plus room-centre, room-pool and room-together.

### Files

- `src/tapestry/choices.ts` — MODIFY — Register e01–e12 from atlas.json, intersect actual sitting ids and expose the matching excerpt, label, id and crop. Index the remaining valley candidates for the same comparison used in James. Keep v1 mappings immutable.
- `src/tapestry/valleyDetails.ts` — NEW — Translate the Ecclesiastes-only strokes and placements in detail, accessory and landscapeDetail. Include the river glints and fish, grape clusters, fine cord, shadow, thorn fire, wing markings and blossom changes in the branches themselves.
- `src/tapestry/details.ts` — MODIFY — Reuse the shared motifs with valley-specific scale, depth and crop. For 12:4 try a two-foot perch, then the approved flying pose, then no offer. For 11:1 bend thread along the visible river and clip at the banks. Keep the scene frame and fixed lunar dial unchanged. Render 12:5 as a blossom-state change before foreground clipping.
- `test/tapestryDetails.test.ts` — MODIFY — Check all 29 references against suitable and blocked histories, paired crop and excerpt, full 45 catalogue, unique ids and containment. Test both feet, no extra twig, clear wings, no sky, river bend and dry bank. Preserve earlier detail on thin bands. Check both fish sites against the actual long ripple path and margins. Assert the lower cost wins. Verify identical fish commands after adding or skipping ripples. Reverse the reading order and repeat the replay check.

### Tests and verification

Run `npx vitest run test/tapestryDetails.test.ts test/tapestryPick.test.ts test/tapestryScene.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 8, 9, 14, 15, 16 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Stop offering the valley additions and leave existing rows intact.

## S12 — Verse pictures for the other books

Depends: S11. Worker: slice-builder-hard. 🟡 High effort due to canon-wide deterministic matching and translation fidelity.

**Outcome.** Match concrete words, then test the available scenery. Every chapter weaves. Only pictures that fit are offered.

**Demo.** With the network disabled, seal a non-bespoke sitting containing a literal image and then one without. Switch translations and restore. The existing picture and reference stay stable.

**Safety and recovery.** No network, interpretation, real reading samples or re-matching stored picks against current text. Leave the current seal usable if a verse lookup fails.

**Compare.** proposal-no-match, atlas.json, all 30 curated detail types and ink-pen.svg. Baseline node docs/plans/tapestry-art/check-coverage.cjs finds candidates in all 64 shared books, 1,046 of 1,172 chapters on whole WEB chapters. This is a lexical probe, before sitting filters, placement and human review.

### Files

- `src/tapestry/pictureWords.ts` — NEW — Start with word-map.json, the proposed 30 catalogue symbols plus a quill and inkwell for writing (pen). Use a v1 whole-word and phrase list. Build the same per-panel chapter and motif index for future placement, independent of translation. Review all associations before freezing. Examples include ships → boat, birds → birds, silver cord → silver, river → current. Resolve longest phrase, then fixed catalogue order. Include only reviewed literal inflections. No substring matches, inferred doctrine or automatic ranking of verses.
- `src/tapestry/choices.ts` — MODIFY — Bespoke chapters use their curated list exclusively. Else intersect actual WEB ids, apply placement to every candidate, then deduplicate pictures and take up to five in verse order. A failed candidate must never displace a later suitable one. Use explicit WEB source for quotations. Freeze released results per identity so a later bespoke batch cannot remap a saved verse. Keep the first v1 mapping for existing references. No matches means a complete plain seal and no interruption.
- `src/tapestry/details.ts` — MODIFY — Implement the additional feather, shaft and inkwell from plates/ink-pen.svg as scene paths with a stitch layer. Reuse pose descriptors and real scene supports on every panel. A pen needs a work surface. Use the existing full-detail command builders for the shared vocabulary. Omit unplaceable offers.
- `test/tapestryWords.test.ts` — NEW — Walk all 1,189 chapters offline with real WEB. Check every suggestion against text and valid draw bounds, negative examples, sparse or missing licensed verses, cap, deterministic tie breaks and a translation switch. Report word hits, placeable candidates, offers and empty outcomes separately on fresh, continuous, split, out-of-order, single- and twenty-band histories. Test a dry panel, full reservations, a blocked top-five candidate and stable decisions at a twenty-chapter boundary. Ensure eager and cold index results agree. No minimum match quota.

### Tests and verification

Run `npx vitest run test/tapestryWords.test.ts test/tapestryCanon.test.ts test/text.test.ts test/tapestryPick.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 3, 8, 9, 11, 12, 15, 16 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Disable the shared offer while keeping the frozen read path for historical selections.

## S13 — My tapestries in Library

Depends: S12. Worker: slice-builder-hard. 🟡 High effort due to multi-route focus, back behaviour and bounded rendering.

**Outcome.** Keep earlier pieces and the current book together. Open a panel at full size, see the dates and return to your place.

**Demo.** From the journal tap My tapestries. Enlarge a hanging, inspect dates, replay, then go back. Enter from Library too. Test a fresh collection, a long book and artwork off.

**Safety and recovery.** No writing on browse, no headnote reads for artwork. If a detail key expires, return to the refreshed collection with an accessible status.

**Compare.** screen-library, screen-day-library, screen-zoom, proposal-empty, proposal-loading, proposal-error, proposal-panels.

### Files

- `src/state/navigation.ts` — MODIFY — Add a tapestry detail Frame keyed by book and panel, plus a guarded intent to land on the Library tapestries section. Follow reduceRoute generation, caller, dirty and Back rules. No additional top-level tab.
- `src/ui/EditionRoot.tsx` — MODIFY — Deliver the guarded action from Read and one-shot section request to the existing Library pane. Preserve openBook, draft guard, focus return, Pray and review. Discard stale requests on generation change.
- `src/flow/Flow.tsx` — MODIFY — Pass onTapestries from FlowProps through the committed journal. Retain all onMemory, pending-reading and headnote props.
- `src/flow/DismissalZone.tsx` — MODIFY — Add a My tapestries RuledRow and accessible enlargement action. Preserve book-end choices and all other rows.
- `src/library/Library.tsx` — MODIFY — Extend TABS, TabIndex and LibraryHome with Tapestries. Keep Books, Headnotes, Saved and their prior selection and anchors. Use a virtualised list of visited panels ordered by latest seal, canonical tie-break, stable id and summary. Route to the enlarged Tapestry with Back, dates, verse descriptions and read-only replay. Show loading, empty, retry and text-only states. Invalidate when active or restored. Do not mount full-resolution artwork for every offscreen item. Reuse current components and avoid a nested Modal.
- `src/tapestry/collection.ts` — NEW — collection(projectedHistory) emits panel ids, ranges, last activity and summary. Filter unvisited panels and preserve historic unknowns. Bound thumbnail cache by visible items.
- `test/navigation.test.ts` — MODIFY — Cover direct and journal entry, held dirty action, Back, invalidated selection and preserved Pray state.
- `test/tapestryCollection.test.ts` — NEW — Walk log → projection → panel list → stable detail key after reload. Check empty, one-chapter, 20+ and archived books, stale rows and recovery.

### Tests and verification

Run `npx vitest run test/tapestryCollection.test.ts test/navigation.test.ts test/library.test.ts test/ui-contracts.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 1, 3, 10, 11, 13, 14 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Remove the new section and routes, retaining committed seal and verse history.

## S14 — Verify the whole hanging

Depends: S13. Worker: inline. 🟡 High effort due to independent C4 acceptance and release decision.

**Outcome.** Review restored data, accessibility, movement and visual fidelity. An independent comparison against every reference before release.

**Demo.** From a legacy synthetic backup, complete both sample journeys and a shared-family chapter offline. Compare the resulting screens, touch flows and art to the reference catalogue.

**Safety and recovery.** Fresh independent review of the whole build diff against this recipe, plan.html and checks.json. Resolve HIGH and MEDIUM findings before any completion claim. Use the dev client or emulator only.

**Compare.** all visual groups, especially proposal-large-text and proposal-art-off.

### Files

- `test/tapestryJourney.test.ts` — NEW — Tie session, real SQLite, time, projection, catalogue, save, restore, collection and replay together. Prove an identical draw plan before and after restore and no changes to seal side effects or to unrelated records.
- `src/whatsNew/index.ts` — MODIFY — At release preparation only, add a newest-first entry keyed to the actual orchestrator-assigned release tag, with concise operational copy.
- `docs/plans/tapestry-art/OUTCOME.md` — NEW — After the independent audit and fixes record base, commits, PRs, test results, visual reference ids and device evidence, count of reviewed cases, outstanding gaps and disposition. Keep synthetic screenshots separate from plates.
- `docs/plans/tapestry-art/PROGRESS.md` — MODIFY — Record verified outcomes and actual counts per slice. Never record a synthetic mockup check as a product pass.
- `docs/plans/tapestry-art/plan.html` — MODIFY — After completion update each card and NOW. Reconcile How it works with built behaviour, date it and include counts only from progress.

### Tests and verification

Run `npx vitest run test/tapestryJourney.test.ts test/whatsNew.test.ts test/editionJourney.test.ts test/backup.test.ts test/boundaries.test.ts`, then `npm test` and `npm run typecheck`.

Stop inspecting after the named seams and closest tests, or escalate a conflicting caller. Done when stories 1–16 pass for this scope, the demo works and the coordinator verifies the gate. Record unverified device behaviour and any deferred visual comparison in PROGRESS.md.

**Rollback.** Hold release on any unresolved safety or visual regression. Revert affected product commits in reverse dependency order without deleting history.

### Protected log and visual acceptance

The event vocabulary expands without changing the SQL schema. Use the stronger device check anyway. Only the assigned orchestrator uses the emulator or com.sngugi.thread.dev, with synthetic data and a compatible dev client. Protect any existing unrelated data. Do not open or alter the release app.

1. Upgrade a disposable prior build with a synthetic pre-feature book and no choices. Expect the known ranges and unknown marks, no invented detail and no upgrade writes to prior seals. Reopen with airplane mode. A bundled chapter still works.
2. Hold to seal a valid sitting. Confirm one committed seal and one reveal. Release the hold early, rehearse and replay separately. Confirm no new day, prompt or notification side effect in those three cases. Confirm existing headnotes, book end, next book and Memory links still work.
3. Choose, reopen, replace and clear one eligible verse. Confirm only new pick rows and unchanged original seal, existing notes and derived day. Simulate a failed pick on the dev fixture, then retry. Expect the sealed state, prior choice and retry to remain, followed by one committed change. Background and restart around each action. No pending repeat on resume.
4. Cross 4 AM with the sheet open or change the reading, tab or DB generation. Expect a stale offer to close and no pick assigned to the next day. Confirm this also with a writer clock that changes between guard and write in the automated test.
5. Export and restore synthetic versions 1 and 2 on an isolated fixture. Exercise a failed restore and a valid retry. Expect intact original state on failure and matching event ids, panel facts, light, prior choices and artwork after success. No migration, crypto or scheduling change.
6. Compare both books on a narrow phone and tablet with reduced motion enabled and both papers, then inspect reveal, return, replay and cancellation with motion on. Check all 17 ink pairs and 45 before/detail/after sets using reproducible fitting histories, plus the sample series and all family silhouettes. Check the seven placement studies and corresponding no-offer cases. Inspect contact, negative space, depth and texture at phone size and enlarged. Check the exact preview appears after saving, and later seals and returns leave every prior support intact. Record any unreachable candidate for review. Never force it into a scene. Compare the three room-ahead frames. Verify the two fish keep their original transforms, the waves clear both and a skipped future pick changes neither. Compare app captures with the corresponding plan plates. Check large type, TalkBack focus, artwork off, offline translation fallback, failure and retry. Collect cold and warm drawing time, peak memory and dropped frames for the most complex hanging and a long library scroll. Record device, build and sample size. Stop on repeated stalls, unbounded retention, missing frames, bad reading order or a mismatch of landmarks, colours, counts or dates.
7. Rerun the full gate and independent audit after fixes. Document actual pass/fail and untested cases. Obtain the two human judgements under Try it once before merge. The coordinator records the outcome and follows the then-current release contract.

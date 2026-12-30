# Execute The letters of Peter · Book editions, Wave 2

Grade C3 Sliced. Four serial slices, 16 distinct implementation and test paths, two new landscape drawings and two bindings. No shared hotspots, new stored state, matching rules, dependencies or protected mechanisms. Estimated 1–2 build days once Wave 1 is available, excluding queue time. Approved by the owner on 30 December 2026. Rechecked against `origin/main` at `dbe6b33`.

## Requirements

1. As a reader browsing Library, I want to recognise each letter from its own shape and colour on the shelf, contents page and opening bookmark, so that I can pick the right book at a glance.
2. As a reader of 1 Peter, I want five ink views and one lakeside hanging, so that the stones, hospitality and flock recur across the letter.
3. As a reader of 2 Peter, I want three ink views and one mountain hanging, so that the lamp and morning star are recognisable even before I choose any verse details.
4. As a reader sealing a sitting, I want only fitting pictures from the verses I read, so that I can choose one or skip it without losing the seal. With no eligible picture I go straight on. If a save fails I can retry the current choice. A stale choice after the 4 AM boundary cannot attach to a new seal.
5. As a returning reader, I want old and restored seals, chosen verses, missed days and rereads to be honoured on the new drawings, so that my reading history is intact in the journal, Library and replay.
6. As a reader offline or changing translations, I want the same art and bundled WEB-based choices, so that network and cache failures never hold up the picture. Keep WEB attribution for a different active translation.
7. As a reader using TalkBack, larger text, reduced motion or artwork off, I want to keep my reading settings and the same controls, so that decoration never becomes an obstacle.
8. As a reader updating the app, I want a short release note and a predictable return to my current book, so that the new illustrations are easy to find.

### Testing decisions

- Exercise actual pure seams under Node Vitest. Use `test/artRegistry.test.ts` for geometry, `test/tapestryCanon.test.ts` for all-book dispatch and limits, `test/tapestryLight.test.ts` for colour masks, `test/tapestryDetails.test.ts` and `test/tapestryWords.test.ts` for fit, and `test/tapestryJourney.test.ts` for `openTestDb` (better-sqlite3), fake IO and crypto. Use synthetic histories and the bundled text only. No component rendering, network, notifier or live secrets.
- Read path: `BookShelf` → `BookCover` / `bindingFor` and `markPaths`. `Engraving` uses `tapestryCovers` → `tapestryInk`, `tapestryView`, `tapestryFocal` and `printPalette`. The active reading light affects the ink. No seal, picked picture or history affects these frames.
- Write path stays as shipped. `src/log/tapestry.ts` reads seal prefixes and `tapestry_pick` rows. `choices.ts` gets WEB via `queryBundledVerse`, `wordEntriesFor` and `eligibleChoices`. `details.ts` resolves candidates against the visible geometry. `savePick` keeps its existing validation. `collection.ts` uses `picksFor` and `resolvePickStream` with `history.ts` projections. Replaying an older choice uses the originally available cloth, not a fully filled hanging. Preserve book, verse, symbol and seal identity. Positions and pixels can change with the landscape.
- No change to `TextProvider`, logging, scheduling, migrations, restore or reset. Source readers `test/uiContracts.test.ts`, `test/appearancePalette.test.ts`, `test/brandVoice.test.ts` with its inventory and `test/boundaries.test.ts` stay in the gate. No component, copy inventory, token or import-boundary edits. Release text is checked by `test/whatsNew.test.ts`.
- Browser plates specify composition, crops, dyes and hierarchy. Compare the same frames on the emulator for actual Skia texture, ink weight, text wrapping, motion and focus. The placement guides and sample mends are illustrative. The shipped placement and linen engines remain authoritative.

## Protocol

Read current `origin/main:AGENTS.md`, status, last five commits, this protocol, your slice and its named files. The planning folder is `docs/plans/book-editions-peter/`. Before implementation the Foreman confirms the first wave is merged, checks Queue fit and reconciles its named symbols. See `atlas.js` for exact data, `mockup.html` and the cited `plates/` for the design. Slices run serially in one build worktree.

Start each slice with one failing acceptance case. Implement the minimum, repeat per seam, then run the focused files and inspect the diff. Use one fresh worker for each builder slice. Write results as you go. Stop on unowned changes, an unavailable dependency, a data write outside the existing flow, lost valid picks or a change in approved intent. Append a bounded `PROGRESS.md` line, report within 150 tokens, never commit or use a device as Builder.

The Foreman verifies scope, runs `npm test` and `npm run typecheck` before each commit and applies code review from the slice base. A fresh read-only Proofreader replaces that review for each yellow slice. Resolve high and medium issues before a separate Inspector works. Follow `docs/agents/device.md` and `docs/agents/foreman.md`. Use synthetic data, the pinned emulator, one narrow phone and a tablet width with reduced motion. Compare against the plates, record omissions, update the slice card and NOW only. Unverified means pending.

## Standing decisions

- Approved 2026-12-30. When Wave 1 has landed and this plan reaches its turn, the Foreman builds `feat/book-editions-peter` in `thread-book-editions-peter-build` from then-current main plus the plan. Four ordered build commits below. One release after all checks. No parallel workers or order changes requested.
- Keep events append-only, migrations additive-only, no schema change, no new random source, no raster dependency. Seeded Skia paths and existing SVG geometry ship. No mockup script or plate ships inside the app.
- This extends the existing illustrated edition grammar specified by the supplied Ruth and Jonah study. Keep the same loom, crop ratio, lighting and interactions. Give each letter its own architecture, foreground, horizon, motif and palette. The composition is interpretive artwork, not a claim about a historical site. Issues [#101](https://github.com/sbrn3/one-blue-thread/issues/101) and [#168](https://github.com/sbrn3/one-blue-thread/issues/168) remain broader than this pair.
- The owner approved both bindings, landscapes, eight chapter windows, five optional details and all four slices. The 13 plates in `atlas.json` are the visual references. No open design decisions. S04 is the Foreman’s integration checkpoint.

## Queue fit

Checked [#84](https://github.com/sbrn3/one-blue-thread/issues/84) on 30 December 2026. Place this wave after the existing queue and **after Ruth and Jonah**. The approved Wave 1 planning branch `docs/book-editions-ruth-jonah` at `2b77d2d` describes the supporting code. That work is absent from the inspected main and outside the three queue rows at handoff. Recheck before S01. Do not duplicate Wave 1 or silently combine the two builds.

| Plan and evidence | Shared surface | Treatment |
| --- | --- | --- |
| accessibility · shipped in `0eb6646` | `BookShelf`, `shelfLayout`, Read and font scale 2 | Keep the new column count, title wrapping and accessible cover targets. Use the actual shelf sizing on device. |
| bible-translations · `da62d63` | Translation fallback and `RELEASES` | Keep the bundled WEB matcher and existing source labels. Prepend at tag time. No worker or key prerequisite for these drawings. |
| native-keyboard-focus · shipped in `e574933` | `BookShelf` and Read scroll focus | Keep pane guards. Do not add a focusable plate. |
| quiet-journal-close · `7d9dba2`, active branch through `9a24888` | Journal destination and release notes | Inspect via the cloth itself. Keep the shorter journal and existing notes. |
| bibleproject-overviews · `145c359` | Contents `BookEmblem` using `emblemPaths`, About chapter-one `Engraving`, shelf and release note | Verify both new stamps and both first views in those consumers. Reuse their artwork-off behaviour. |
| book-editions-ruth-jonah · `2b77d2d` | Edition registry, geometry, word placement, plate script and tests | Requires its merged `dedicated.ts`, `editions.ts`, word-fitted dispatch and plate exporter. Move its 1 Peter shared-sea fixtures in S02. Read the resulting playbook first. |

No remaining unshipped rows at this check. No competing migrations, meta keys or shared-screen edits. If the dependency changes, re-evaluate paths, scope and grade before building.

## Slices

S01 → S02 → S03 → S04. The four commit subjects follow the slice headings. All stages use `checks.json`.

## S01 — Bind the two letters on the shelf and at opening

Depends: Wave 1 merged. Worker: slice-builder. Estimated 1–2 hours.

Outcome: Pick out either letter with the title covered. Demo: Library → Books → Covers → 1 Peter and 2 Peter → open each. Inspect the narrow shelf, contents emblem and loading bookmark against `plates/shelf.png` and `plates/bindings.png`. Prove access before moving on. No new input or persistence.

### Current surface and decisions

| Surface | Existing contract to keep |
| --- | --- |
| Shelf and loading | `src/library/BookShelf.tsx` uses `BookCover` with page edges, external 22 pt Newsreader Display title, 12 pt Schibsted Grotesk detail and 44 pt minimum target. `src/ui/art/Binding.tsx` uses 156 × 200 covers, 178 × 313 bookmark, foil `#ffd489` and `MARK_GOLD`. Existing press, focus, pull and resume states remain. |
| Read | `src/ui/tokens.ts`, `docs/thread/site.css` and `src/ui/art/Engraving.tsx`. Preserve 24 pt reading gutter, 560 pt measure, 23/33 Scripture, palette per light, 292/760 header crop. No art changes to loading, no extra error surface. |
| Cloth | `src/tapestry/scene.ts` and `src/ui/art/Tapestry.tsx`. One 760 × 504 cloth with Y 41–420, woven from below, one braid and fringe. Existing overlaid choices, gaps, seals, replay and static reduced-motion result. No shadows or new chrome. |

### Files

- `src/ui/art/registry.ts` MODIFY. Add `peter-fold` and `peter-lamp` to `EmblemTheme` and as keys only in `STAND_INS`. No borrowing. Extend `FEATURED` with `1peter` → `#8a382e` / `peter-fold`, `2peter` → `#392f69` / `peter-lamp`. Use featured dye indices 1 and 0 respectively. Preserve original base families and historical thread dye. An in-memory run of the current binding algorithm with Wave 1 plus these entries changed those two IDs only.
- `src/ui/art/geometry.ts` MODIFY. Port the centred paths in `bindings.js` into `emblem` with existing drawing helpers. Keep crook, keystone and sprays separate from the city arch. Preserve the lamp bowl, flame, handle and eight-pointed star. Reuse `coverPaths`, `emblemPaths` and `markPaths` with the Wave 1 bookmark scale 0.90 for these two. Preserve every other scale.
- `test/artRegistry.test.ts` MODIFY. Assert both featured pairs, unique use across 66 books, distinct path sequences, bounds and lozenge clearance, adjacent choices, palette and three render paths.
- `test/tapestryCanon.test.ts` MODIFY. Diff the 66 ordered binding results against the post-Wave-1 baseline. Update the digest only after proving exactly those two changes.

### Verify and stop

Stories 1, 7. A1 and I2. `npx vitest run test/artRegistry.test.ts test/tapestryCanon.test.ts` then Protocol. Stop for collateral dye changes, clipping or a missing contents consumer. Actual foil at small size needs Inspector evidence. Rollback by reverting S01 to restore the previous bindings.

## S02 — Weave 1 Peter from the pasture to the lakeshore

Depends: S01. Worker: slice-builder-hard. Estimated 3–5 hours. 🟡 Five windows share a drawing with masked colour changes, legacy placements and a wide navigable lake.

Outcome: 1 Peter has its own ink and cloth. Demo: open 1 Peter 1–5 in Read, seal in order and compare with `plates/pair.png`, `ink-day.png`, `ink-night.png`, `partial.png`, `placement.png` and `details.png` in the same directory. Reopen from Library. The flock and stone arch are permanent features. Only the flowers, stones and sailing ship are choices.

### Files

- `src/tapestry/firstPeter.ts` NEW. Export `FIRST_PETER: BookArt` and `firstPeterCloth(snapshot: WeaveSnapshot): Scene` via `clothScene`. Use the post-Wave-1 `jonah.ts` pattern, `src/tapestry/scene.ts` and `james.ts` primitives. Port `fold.js` pasture into one deterministic geometry function for `plate` and `ink`. Use `atlas.js` 1peter entry verbatim for the five views, four 9-colour sets and protected features. Unknown = `COAST_DYES.unknown`, base day, same study wash as Jonah, no terrace. Use `ripple(x) = 5*sin(.017*x) + 2.4*sin(.029*x)`. Keep `sky/sun` as the focal layer. Inside the sky group swap the daylight disc for a crescent at night with `sky.of` and `sky.draw`. Unknown and ink keep the disc. Keep sky seeding independent from the land. Ink uses print roles only. Reuse the real braid, fringe, masks, repairs and details rather than baking them into the plate.
- In that drawing emit identical depth-ordered, closed supports in both passes. Record `sky/open`, ridges, `water/lake` from y=214 to the shore, bank and pasture fields using the same outlines that paint them. Keep a continuous water run ≥456 at the hull around y=270, with sail clearance near x=300. Use a level meadow strip near y=410 for five bloom roots 22 units apart. Allow six stones on a broad bank away from the flock. Protect the disc, flock, doorway, trees and path with tight shapes. `study.js` outlines are guides only. Use `details.ts` word placement with no exemption for this book. Keep a fitting place for each historically legal pick, including partial or out-of-order prefixes.
- `src/tapestry/dedicated.ts` MODIFY. Add `1peter` to `DEDICATED_BOOKS` only. Leave the curated set alone.
- `src/tapestry/editions.ts` MODIFY. Register `1peter` in `BOOK_EDITIONS` with its art and cloth function. Verify `editionInk` and `editionCloth` dispatch through `valley.ts`. Retain the family data in the UI registry.
- `test/tapestryFirstPeter.test.ts` NEW. Assert exact windows from the atlas, five bands, one scene with no frames, identical supports in ink and cloth, valid finite paths, independent seed order, mixed and unknown light, empty warp, split sitting, missed return, full weave, and deterministic command output. Prove the first three chapters in order can fit the pictured symbols. Replay pre-upgrade synthetic offers on their actual prefixes via `resolvePickStream` from `src/log/tapestry.ts` before leaving this slice.
- `test/tapestryCanon.test.ts` MODIFY. Wave 1 uses 1 Peter for `SAMPLES.sea`. Use Luke’s first panel, with no chapter overrides. Anchor both passes to chapter 1. Keep the panel limit for loops. Update the dedicated membership, 61 remaining shared books and aspect checks.
- `test/tapestryLight.test.ts` and `test/tapestryDetails.test.ts` MODIFY. Move any 1 Peter shared-coast dye and band-linen examples to Luke, taking its true `bundledChapterCount`. Preserve any dedicated Jonah assertions.
- `test/tapestryWords.test.ts` MODIFY. Use Luke panel 0 for shared-water assertions, omission cases, multiple boats and fit matrix, using chapter ≤20 consistently in scene and spec. Keep real Jonah offers. Prove 1 Peter 1:24 flowers, 2:4/5/7/8 stones (one offer per picture, first eligible, e.g. a sitting starting at verse 5 for the pictured 2:5) and 3:20 boat. No match in 4 or 5. Preserve all frozen word indexes and source labels.

### Verify and stop

Stories 2, 4–7. A2, A4–A6. `npx vitest run test/tapestry{FirstPeter,Canon,Light,Details,Words}.test.ts` in a brace-expanding shell or list the five paths explicitly. Follow Protocol. Stop on a lost prior pick, unsupported water, changed matcher or a crop outside Y 41–420. Use `plates/dawn.png`, `dusk.png`, `night.png` and `mixed.png` for colour. Gaps in Browser versus Skia remain device evidence. Rollback by reverting S02 including the sample moves, keeping S01.

## S03 — Weave 2 Peter from the lamp to the morning star

Depends: S02. Worker: slice-builder-hard. Estimated 3–5 hours. 🟡 The same star and lamp must register through three broad light bands, with room for a distinct optional star field and town.

Outcome: A second recognisable landscape with its own horizon and silhouette. Demo: read 2 Peter 1 close to the lamp, chapter 2 at the stormy summit, chapter 3 across the pass. Seal 1 then 2 and compare the bare sky with the complete hanging. Revisit chapter 1 after finishing. Use the right-hand studies in `plates/pair.png`, `partial.png`, `mixed.png`, `placement.png`, `details.png`, `ink-day.png` and `ink-night.png`.

### Files

- `src/tapestry/secondPeter.ts` NEW. Export `SECOND_PETER: BookArt` and `secondPeterCloth(snapshot: WeaveSnapshot): Scene` using `clothScene`. Follow `src/tapestry/jonah.ts` for the interface, `scene.ts` for paths, masks and print roles. Port `lamp.js` mountain with a shared ink and dyed pass. Use `atlas.js` 2peter’s 3 windows, four sets of 9 colours and protected features. `COAST_DYES.unknown` for missing hour, base day, study wash and band linen without terrace. `ripple(x) = 5*sin(.017*x) + 2.4*sin(.029*x)`. A constant sky shape across all lights needs no sky swap. Set `focal` to the real `sky/star` group. Print accents pick out the lamp and star. Render a single large eight-pointed star, layered peaks, rolled clouds, bright pass, river and lamp ledge. Batch same-paint rays, hatching and repeated stitches. No frames or independent miniatures.
- In that scene emit `sky/open`, closed mountain ridges, `ridge/town` near (180,277), river water and the nearer ledge in depth order. The left ridge must support all seven house feet and allow clearance above. Keep open sky near (140,104) for `valleyDetails.ts` star field. Protect the main star, summit, lamp with flame and major rock edges. Use tight contours common to ink and cloth. Word-matched details come through the existing `details.ts` placement path. Never draw them into the base art.
- `src/tapestry/dedicated.ts` MODIFY. Add `2peter` to `DEDICATED_BOOKS` only. Keep it word-matched.
- `src/tapestry/editions.ts` MODIFY. Add `2peter` with `SECOND_PETER` and `secondPeterCloth` to `BOOK_EDITIONS`. No new dispatch branch elsewhere.
- `test/tapestrySecondPeter.test.ts` NEW. Assert three views, frame-free band registration, no NaNs, ink roles, stable seed, count and light masks, missed return, replay and unchanged base with choices off. Exercise `choices.ts` / `eligibleChoices` on sealed prefixes. Only 1:19 stars and 2:6 village match. A first bottom band cannot place stars. With the requisite sky already woven, chapter 1 can add the 22 smaller stars. Prove the village on a two-band scene with no prior picks. No choice for chapter 3, blocked geometry or missing verse. Check replay of valid earlier offers using `src/log/tapestry.ts`. Test translation change without fetching licensed text.
- `test/tapestryCanon.test.ts` MODIFY. Update dedicated membership, 60 shared books, the final-view pullback and header aspect checks. Retain all-book counts and cross-check both Peter books have different scene and binding signatures.

### Verify and stop

Stories 3–7. A3–A6. `npx vitest run test/tapestrySecondPeter.test.ts test/tapestryCanon.test.ts test/tapestryWords.test.ts` then Protocol. Compare `plates/dawn.png`, `dusk.png` and `night.png`. Stop for a missing legal earlier pick, a sun or moon replacing the morning star, a clipped flame or a change to the picker. Actual device texture remains Inspector evidence. Rollback by reverting S03 including its membership assertion.

## S04 — Reopen earlier readings and compare both editions

Depends: S03. Worker: inline (Foreman with separate Inspector). Estimated 2–3 hours including verification. This is the final integration checkpoint.

Outcome: Old and new readings reopen on the right cloth in the journal, Library and replay. Demo: read synthetic examples across the two letters, keep a pictured verse, miss a day, return, switch books, restart and restore. A completed reading shows the same chosen subjects and colours on each reopening.

### Files

- `test/tapestryJourney.test.ts` MODIFY. Use its existing DB and backup fakes. Add a separate two-letter journey including pre-upgrade seal and pick sequences. Capture valid prefix fixtures from the post-Wave-1, pre-Peter build. Include a short sitting, out-of-order chapter, earlier repeated stone choices, unknown hour, missed day, failed then retried choice, an invalidated choice across 4 AM and an empty eligible set. Compare resolved references and symbol identities against that baseline, then exact new scene output after reload and a simulated failed and successful restore. Check projection adds zero rows. No assumption that old pixels remain in the same positions.
- `test/editionPlateScript.test.ts` MODIFY. Exercise Wave 1’s `scripts/lib/edition-plate-svg.mjs` with real `tapestryInk`, `tapestryCloth`, `coverPaths` and `markPaths` results for both books. Assert finite data, deterministic SVG and different stamps, crops and scenes. No browser in Vitest.
- `src/whatsNew/index.ts` MODIFY at release. Re-read `RELEASES`, prepend one entry for the actual tag. Suggested line “1 Peter and 2 Peter now have their own covers, chapter illustrations and tapestries.” Keep earlier notes.

### Verify and stop

Stories 1–8. Run every check in `checks.json`. A1, A2, A3, A4 and A6 carry forward. A5 covers restored readings and A7 covers release notes. I1 and I2 record observations. Y1 asks the owner to judge the artwork. Run `npx vitest run test/tapestryJourney.test.ts test/editionPlateScript.test.ts test/whatsNew.test.ts` and the full Protocol gate. Generate app plates via the merged `node scripts/render-edition-plates.mjs --book 1peter,2peter`. Compare against all entries in `atlas.json`. The browser helper `node docs/plans/book-editions-peter/render-plates.mjs` regenerates the study only, under `.device/peter-study/`. Keep production captures separate.

Inspector compares the Library covers, contents and bookmarks, Read, About with artwork enabled and disabled, sealed journal, enlarged cloth and replay at narrow and tablet widths. Use the synthetic prefixes in the atlas, TalkBack, font scale 2 and Reduce motion. Record per-plate results and in-use counts, and which screens were unreachable. Obtain Y1 once before merge. Stop for lost choice, unstable restore, failed gate, unreviewed visual difference or missing device evidence. Redraw How it works from the shipped behaviour and record real counts only after verification. Rollback by withholding the tag and reverting S04 through S01 in reverse order without rewriting events.

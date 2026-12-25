# Slide and the swallow · #104

Approved by the owner 2026-12-22 for #104. Build order follows #84. Browser prototype only. All implementation and device results remain pending.

S01 planned | files 8 | focused pending | suite pending | types pending | gap implementation and emulator
S02 planned | files 6 | focused pending | suite pending | types pending | gap implementation and emulator
S03 planned | files 7 | focused pending | suite pending | types pending | gap implementation and emulator
S04 planned | files 8 | focused pending | suite pending | types pending | gap implementation and emulator
S05 planned | files 6 | focused pending | suite pending | types pending | gap implementation and emulator

## S01 build log (builder, 2026-12-26, base 968052a)

- S01 queue fit: every named symbol still exists. `EditionShell` panes still use `translateX: shown ? 0 : width`; ThreadTabs `Tab` still `opacity .7`; tab order Read/Memory/Pray/Library unchanged; `useMotion` still reads Reanimated's one-shot `useReducedMotion`. Adaptation: change-book's `openShelf` dispatches `tab library` twice in one handler, so React commits one `nav.tab` change and the slide (keyed on committed `nav.tab`) runs once, Read → Library, landing on the root the second dispatch restores; from Library itself `nav.tab` is unchanged, so no tab slide (stack pop is S02's). tapestry-art's Tapestries section, save-merge's Saved tab and the Library BookPage sit inside the Library pane and are untouched by S01. No approved behaviour changes.
- S01 tokens + pageMotion: `motion` gains pageSlideMs 570 / contactMs 235 / flightCycleMs 5950 / threadAdvanceMs 1160; new `tokens.passage` (thread day/night, seam cloth) outside LightPalette. `src/ui/pageMotion.ts` adds pure `slide`, `offset`, seam/ribbon/contact geometry (worklets), `slideTracker` (generations, reversal) and `liveSetting` (shared OS flag). `test/pageMotion.test.ts` 25 tests green.
- S01 useMotion: one shared AccessibilityInfo `reduceMotionChanged` listener via `liveSetting` + `useSyncExternalStore`, seeded by Reanimated's launch value; `reduced = osReduced || localReduced` and final-pose `to` unchanged.
- S01 PageSlide + EditionRoot: `usePageSlide(nav.tab, TAB_ORDER, true)` drives all four `SlidePane`s from one phase in one clipped `SlideLayer`; pane touch/a11y flags still follow committed `nav.tab`. Seam (SVG diamonds, 14 pt peak, drifting weave) and ribbon thread are inert and hidden without artwork. Slide state lives in an external flag read by SlideLayer, so starting/ending a slide never re-renders the panes. Adaptation: `useWindowDimensions` left EditionRoot (window width is now only the pre-measure fallback inside the hook).
- S01 ThreadTabs: pressed `opacity .7` → reader `soft` tint + accent label; `PressThread` driven by Pressable's own `pressed` (no extra handler), 235 ms, ≤45 pt, cleared on release/cancel, none under reduction or hidden artwork.
- S01 tests: ui-contracts obsolete `translateX: shown ? 0 : width` replaced by SlidePane/usePageSlide pins + 3 new contracts. Focused S01 command 239 pass; with palette/boundaries/fonts/brand-voice/tokens/render-path/launch/startup/worklet 520 pass. typecheck clean. Full `npm test` not run: emulator (qemu) running.
- S01 orchestrator decision: accepted, reversing mid-slide straight back from the current position (mockup `reverse`); other interruptions settle first.
- S01 orchestrator decision: accepted, the pressed tab takes the soft tint and accent label, replacing opacity .7 (mockup `.touch`).
- S01 orchestrator decision, fixed: the binding lines (gold at the cloth edge, blue +1, bronze +3) now sit in their own side views at fixed offsets from the cloth's edge. Only the cloth is squeezed.
- S01 orchestrator decision, fixed: the tab-bar thread is a quadratic, control 3 pt above the ribbon, scaled along x (the exact mockup curve).
- S01 orchestrator decision, fixed: the trim. The mockup's `pics.trim` is a crop (y 3–41) of the James cloth, and that region is the top border band all tapestries share (`src/tapestry/scene.ts` `border`, top = true). It's ported as static SVG from the same geometry, importing PAPER/SHADOW/W from scene.ts, with band dyes in `tokens.passage.seam`. 230 pt repeats, 78 pt drift. No Skia, raster or saved image. It's built once per viewport height, and during a slide only transforms change, so there's no extra drawing work. The bronze stitch now travels 32 pt over a slide (mockup `lineDashOffset`). Focused tests 520 pass; typecheck clean; full suite left to the orchestrator (checker on the emulator).
- S01 review LOW 1, fixed: `RunShape` (now in pageMotion) carries `start`. `progressAt` reads a phase still on an older generation as the run's start, so a run seen a frame before its phase draws its own first frame and a reversal can't flash. Tested.
- S01 review LOW 2, fixed: `SlideLayer` takes `padLeft`/`padRight` (space[3] + insets.left / insets.right). `tabCentre(index, count, width, left, right)`. Uneven-inset test added.
- S01 review LOW 3: kept as the spec has it (orchestrator).
- S01 review LOW 4, fixed: seam peak, tile, drift, side, binding strokes, stitch dash/gap/travel, ribbon stroke/dip/alpha and contact max/inset/lift/stroke/alpha now live in `tokens.passage`. PageSlide copies them to module numbers so worklets capture numbers. Kept inline on purpose: the band's own shapes, which mirror `scene.ts` `border`, and the seam curve's maths (0.6 exponent, 0.006 cutoff).
- S01 review LOW 5, fixed: PressThread measures its target and draws `contactLength(width)`, so the tested function is the rendered one.
- S01 review LOW 6, fixed: pure `placeAt` now holds the pane placement used by SlidePane. A test pins Memory and Pray at x = w through Read → Library, and the at-rest layout.
- S01 review LOW 7, fixed: slideTracker uses lazy init (`made.current ??=`).
- S01 review LOW 8, fixed: `SeamCloth` wrapped in `React.memo`.
- S01 after review: focused files 522 pass (1 todo), typecheck clean. Full suite left to the orchestrator (emulator busy).
- Orchestrator 2026-12-26: S01 reviewed: independent review found 0 HIGH / 0 MEDIUM; LOW 1, 2, 4–8 fixed; 3 is as the spec has it. Full gate 1798 passed, 2 todo, typecheck clean. Device check next.

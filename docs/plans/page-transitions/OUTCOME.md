# Page transitions: outcome

Shipped in v0.14.12 (#104, C3, S01–S05). Written by the orchestrator at release, from PROGRESS.md.

## What shipped

- **S01:** the four tabs slide as one strip; the pressed tab takes the soft tint; reversing mid-slide goes straight back.
- **S02:** pages within a tab (Library book → chapter, sections) slide under a fixed header; the section rule follows the slide.
- **S03:** tap feedback on every control; Settings and the viewer open and close without a second Back reaching the screen beneath (`exitBackGuard`).
- **S04:** the launch swallow carries real loading progress and leaves with the woven seam; it never holds the reading.
- **S05:** a smaller swallow while a chapter loads, with the retry and error screens.

Every slice was checked on the emulator against the mockup's frames; see PROGRESS.md for each recheck.

## Decisions for the owner (all accepted by the orchestrator)

- Settings opens with Android's own window animation (rising from the bottom), not the plan's slide from the right: the slide made it about 1.1 s slower to open.
- Sections slide under a fixed header (the plan's recipe) rather than the mockup's whole-page slide; no ribbon thread on stack and section slides.
- Chapter loads have no departing image (the plan forbids covering text with motion).
- Leaving the headnote editor mid-load replays the drawing's intro; an error landing while the page is covered shows once uncovered.

## Skipped

- The owner's look-and-feel judgement on the phone was skipped by the owner (2026-12-27): "Skip to release". The motion is judged in daily use; anything that feels wrong becomes a follow-up.

## Follow-ups

- About 60 Reanimated "SurfaceMountingManager" warnings in the device log on about half of fast cold boots since S04 (invisible to the reader; bisect notes in thread-main-check/.device/bisect-warnings.md).
- The 1-second freeze when sealing predates this plan (seal-flow's measurements).

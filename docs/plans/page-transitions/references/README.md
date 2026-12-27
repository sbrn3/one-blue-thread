# Slide and the swallow · visual references for #104

[Open the interactive mockup](../mockup.html) · [Play the loading comparison](thread-progress.mp4) · [Browse the local gallery](index.html) · [Execution guide](../exec.md)

The owner approved this motion on 22 December 2026. All 32 screens come from the approved browser mockup with synthetic data. The PNGs show the design target for each slice. Compare the native build at the same stage. Keep the app's own labels, live lists, insets, controls and scroll positions. Never use a preview screenshot as the rendered UI.

The video shows launch on the left and a chapter on the right. The two examples deliberately take different amounts of time. Keep wingbeats and progress independent. The line advances only when the request does. Immediate answers may skip the illustrated wait entirely.

## Flight study

![Eight positions of the near and far wings across one beat](wing-cycle.png)

The percentages under the poses describe one wingbeat. They never appear in the product. The last pose closes the loop at the first pose. The sheet isolates both wings at a fixed body angle so the feather cuts can be compared. See `wingPoses`, `otherPoses`, `stages`, `poseAt` and `swallow` in the [drawing source](../mockup.html). Use the launch and chapter images for pitch, travel, forked tail, string and colour.

## S01

**Slide and press feedback**

Read to Library in 570 ms. Follow the seam, the two intact pages and the fixed tab bar. Use `geometry(0)`, `frame`, `down` and `release` in the mockup. The two pages use the same eased position. The drawings only decorate the boundary.

| [Read at rest](read.png) | [Press Library](contact.png) | [143 ms](first.png) |
| --- | --- | --- |
| <img src="read.png" width="236" alt="Read at rest"> | <img src="contact.png" width="236" alt="Press Library"> | <img src="first.png" width="236" alt="143 ms"> |
| The ribbon hangs over Read. | The tint appears at contact. A short line forms over 235 ms. Read stays selected until activation. | Both pages are in view. The border opens without moving the tab labels. |

| [285 ms](middle.png) | [428 ms](last.png) | [570 ms](library.png) |
| --- | --- | --- |
| <img src="middle.png" width="236" alt="285 ms"> | <img src="last.png" width="236" alt="428 ms"> | <img src="library.png" width="236" alt="570 ms"> |
| The seam crosses the centre. At its widest the woven strip is 14 pt. | The border narrows. The destination already owns focus and input. | Library is at rest. No decoration remains over the text. |

## S02

**Library and Pray**

Use `go`, `reverse` and `frame`. Look for the direction, clipping and return path. The sample lists illustrate the movement. Use the current app’s actual content, section order and selected rule.

| [Library sections](books.png) | [Open Mark](open-book.png) |
| --- | --- |
| <img src="books.png" width="236" alt="Library sections"> | <img src="open-book.png" width="236" alt="Open Mark"> |
| The destination is Books. Its underline and weight reinforce selection. | The shelf travels left as the book enters from the right. |

| [Back to Books](return-book.png) | [All prayer points](pray.png) |
| --- | --- |
| <img src="return-book.png" width="236" alt="Back to Books"> | <img src="pray.png" width="236" alt="All prayer points"> |
| The previous shelf returns from the left. Keep its scroll position. | The two pages slide above the fixed Pray ribbon. |

## S03

**Settings and Memory**

Use `go` and `frame` with the gear, `length`, Back and `cards`. The route examples are synthetic. Keep the live modal and its privacy and discard protections as described in the recipe.

| [Press Sitting length](row-contact.png) | [Settings to Sitting length](settings-in.png) |
| --- | --- |
| <img src="row-contact.png" width="236" alt="Press Sitting length"> | <img src="settings-in.png" width="236" alt="Settings to Sitting length"> |
| The pressed line stays inside the row. A cancelled press removes it. | The whole page moves inside the window. |

| [Back to Settings](settings-out.png) | [Browse cards](memory.png) |
| --- | --- |
| <img src="settings-out.png" width="236" alt="Back to Settings"> | <img src="memory.png" width="236" alt="Browse cards"> |
| The index returns and focus belongs to the original row. | The ribbon remains fixed. The selected card list slides into view. |

## S04

**Launch and the thread**

Use `flightAt`, `poseAt`, `swallow`, `guide`, `thread` and `finishDrawing`. Follow the blue loop along the fine line. The numbers below are simulated elapsed times that reproduce these drawings. In the app only real loading events can advance the loop.

| [Swallow on linen](linen.png) | [Find the reading](finding.png) | [Open the chapter](requested.png) |
| --- | --- | --- |
| <img src="linen.png" width="236" alt="Swallow on linen"> | <img src="finding.png" width="236" alt="Find the reading"> | <img src="requested.png" width="236" alt="Open the chapter"> |
| The opening pose continues the approved #94 mark. 0 ms. | The loop reaches the starting point as the wings return. 1,030 ms. | The loop settles at the first mark. 2,270 ms. |

| [Same request, later](held.png) | [Prepare the page](prepared.png) | [Ready and sliding](release.png) |
| --- | --- | --- |
| <img src="held.png" width="236" alt="Same request, later"> | <img src="prepared.png" width="236" alt="Prepare the page"> | <img src="release.png" width="236" alt="Ready and sliding"> |
| The wings rise while the loop holds at the same mark. 3,530 ms. | The current portion has resolved. Only the last segment remains. 5,940 ms. | The reading enters as the last thread is drawn. This is 51% of the Slide, independent of prior load duration. |

## S05

**Chapter loading**

Keep the title and Back available while the smaller swallow flies. Use the chapter view in `loadDrawing`. Reference frames include an example in which a request fails. No script time below is a minimum wait.

| [James 3](chapter.png) | [Waiting for the text](chapter-held.png) | [Prepare the verses](chapter-next.png) |
| --- | --- | --- |
| <img src="chapter.png" width="236" alt="James 3"> | <img src="chapter-held.png" width="236" alt="Waiting for the text"> | <img src="chapter-next.png" width="236" alt="Prepare the verses"> |
| The smaller swallow carries the same line beneath the chapter heading. 1,620 ms. | Flight continues above the first completed mark. 3,040 ms. | The loop reaches the next mark. 4,550 ms. |

| [Fast or finished](chapter-ready.png) | [Failed chapter](retry.png) | [Stalled startup](stall.png) |
| --- | --- | --- |
| <img src="chapter-ready.png" width="236" alt="Fast or finished"> | <img src="retry.png" width="236" alt="Failed chapter"> | <img src="stall.png" width="236" alt="Stalled startup"> |
| The verses and source are usable. A quick result bypasses the artwork. | The error and Retry replace the flight. The line never claims success. | After the existing 14-second watchdog, Retry is visible and the line remains unfinished. |

## Variants

**Reading light and accessibility**

These comparisons supplement the five slices. A still image alone cannot prove that motion was cancelled, focus returned or a screen reader announced a step. Check those behaviours on the dev app.

| [Night Slide](night-slide.png) | [Night flight](night-flight.png) | [Night chapter](night-chapter.png) |
| --- | --- | --- |
| <img src="night-slide.png" width="236" alt="Night Slide"> | <img src="night-flight.png" width="236" alt="Night flight"> | <img src="night-chapter.png" width="236" alt="Night chapter"> |
| Preserve contrast without a light flash between pages. | Light feathers and a pale blue thread stand out against dark paper. | Keep the line, progress marks and caption readable. |

| [Reduced motion](reduced.png) | [Artwork hidden](text-only.png) | [Narrow reading pane](narrow.png) |
| --- | --- | --- |
| <img src="reduced.png" width="236" alt="Reduced motion"> | <img src="text-only.png" width="236" alt="Artwork hidden"> | <img src="narrow.png" width="236" alt="Narrow reading pane"> |
| A static wing pose and discrete steps replace continuous flight. | A single status remains visible even without the bird or thread. | Keep the full loop and status inside the viewport at 320 CSS pixels. |

## Comparing a build

- Start from the [same routes](../mockup.html#pages). Use Reverse or the slider to inspect the seam in either direction. Compare at the same fraction of travel. Day and Night should never show an uncovered strip.
- Compare [launch](../mockup.html#launch) and [chapter](../mockup.html#chapter) with the clip. Follow the bill, then the loop. The thread should meet the beak continuously. A stall leaves the last reached step in place. The final stroke travels with the incoming page.
- In the reference screens the phone is 390 × 744 CSS pixels, except the narrow example at 320 × 744. Loading frames were captured at 2×. Treat the device corners and the sample date as preview details. Use the live safe areas. The wider app layout and assistive behaviour still need native checks.
- The [approval and scope](../plan.html), [slice recipes](../exec.md) and [verification list](../checks.json) remain authoritative. These captures are visual aids. No native result is recorded by this gallery.

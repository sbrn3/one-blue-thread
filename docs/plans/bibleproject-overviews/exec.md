# Execute About the book · #108

C4 programme. The first embedded player, native builds, UI lifecycle, offline resource rendering, several navigation hosts and coordination with five queued plans make this a high-uncertainty change. The combined design supersedes the drawn card in #108.

**Approved by the owner 2026-12-29 for the build queue after quiet-journal-close.** This includes the shelf, illustrated chapter page, shared landscape About page and one optional video choice during setup or upgrade. No open product decisions. Provider verification, device checks and the release audit remain build gates.

## Requirements

1. As a reader starting a book, I want a quiet About [book] row after the engraving in the first sitting so that I can read verse one immediately or choose context. Preserve the existing chapter-one and sitting-zero rule, title-to-chapters action, position, scroll tracking and light picker. No opening About automatically.
2. As a reader, I want one page with a noninteractive opening landscape, the short Tyndale summary, BibleProject's own player and the full Tyndale introduction so that I can read continuously without extra Watch or Read buttons. Use all four fields and the complete ordered blocks with attribution. No generated commentary. Hide the decorative engraving when artwork is off. Keep the text order even when the video begins below the fold.
3. As a reader finishing a book, I want a single About row after the next-book choice so that returning leaves the sealed day, handoff and unchosen or chosen next reading intact. No row on an ordinary sealed day.
4. As a Library reader, I want About beside the book title and a separate full-width current book at the top of Books, so that context is available before the chapter grid. Use the illustrated contents with a printed emblem, ruled rows of unboxed chapter numbers and a ribbon on the current chapter. Keep cover-to-book, pull, Resume, list mode, current-first order and all 66 books. No duplicate raw video in BookReadings. If no current place exists, use the ordinary shelf.
5. As a reader studying a verse in Read or Library, I want the same About content and Back to the exact verse, range and note position so that I can follow a reference and resume. The dictionary, history, headnotes, drafts and picker stay intact.
6. As a viewer, I want the verified film already paused on About when online videos are allowed. I choose Play. Keep the official controls, accurate joint titles and a chapter-labelled choice only for the ten two-part books. One live player on the visible screen. Changing part, navigating away, locking or backgrounding stops playback and never resumes it automatically.
7. As a reader offline or facing a host error, I want the local article immediately and an exact alternative for the selected film. Missing ID, blocked playback, no suitable browser, loss of network and a failed return must not block reading. No automatic browser launch. Retain the readable URL of the correct part on open failure.
8. As a reader who cares about privacy, I want to understand and control third-party loading. Neither chapter, journal, shelf, warmup nor the closed verse sheet contacts a video service. Never send notes, selections, local history, tokens or translation keys. No app-managed storage of video, poster, player history or remote script. Offer one optional, default-off choice during setup or the update notice. Explain pre-play contact there. Keep changes available in Settings. Never prompt on About.
9. As a reader using another light, font size, TalkBack, keyboard or reduced motion, I want legible text, labelled controls, accessible focus and reliable Back. Give a stable way out of fullscreen and WebView focus. Preserve active translation fallback notices, offline readiness, the 4 AM reading day, existing data, older backup compatibility and the bundled WEB.
10. As a returning reader, I want the same behaviour on upgrades and fresh installs. A changing passage or day must not expose another book through stale state. No extra reading, sealing, switching, tracking or notifications from browsing context.

### Testing decisions

Use real bundled resources in Node Vitest, pure data and lifecycle functions with injected callbacks and fake time, existing source contracts for wiring, and the existing better-sqlite3 fixtures only where storage is involved. No network or component renderer in unit tests. Remote verification is a separate read-only operator task. Only an Android build can demonstrate identity, controls, keyboard, offsets, offline fallback, app switching and sound stopping. Use synthetic data throughout.

### Design evidence

All 66 bundled study files contain BookIntroSummary and BookIntro. The summary spans 29–118 words and the full introduction 577–2,767 including headings. Keep long text in order, even if the player falls below the fold. The Library and About studies use the edition’s existing fonts, bindings, chapter engravings and WEB excerpts. Follow [the combined Library flow](../library-design/mockup.html?view=flow) and [B](landscape.html). The [earlier comparison](mockup.html) is historical. Its separate Watch and introduction steps are superseded. The approved journal follows the queued shorter version.

The [setup study](../library-design/mockup.html?view=setup) mirrors both checkboxes for comparison. Readers see only their applicable route. The preview remembers nothing. Local file previews show a browser fallback, while the HTTP preview can load the real paused player. Desktop checks confirmed both Genesis posters and the selected-part links. Android playback and browser return remain unverified.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice,
`git status --short`, `git log --oneline -5`, and named files. Do not read
`plan.html` (except its Check tab when the slice runs it), other slices, project status/history, or `../thread-plan_3.html` unless the slice
names that dependency. Append one bounded `PROGRESS.md` entry, return at most
150 tokens, and stop.

Budgets: shared instructions <=500 estimated tokens; slice target <=1,200 and
hard limit 2,000; progress entry <=80; worker result <=150. Work budget: at most about 8 files per slice, at most 3 of them shared hotspots, within one builder's turn cap. Estimate tokens as
UTF-8 bytes divided by four until telemetry is available.

Inspect narrowly: list paths first, search bounded symbols, read line ranges,
inspect `git diff --stat` / `--name-only` before targeted diffs, and show quiet
test output unless a failure needs expansion. Never paste worker logs or diffs
into the Foreman context.

Fetch origin and use origin/main:AGENTS.md and docs/agents/foreman.md. The named focused tests run under npx vitest run plus npm test and npm run typecheck for each slice. Foreman checks actual diff, runs gates, reviews and updates the card. Stop on an unexpected caller, ownership spill or unsafe regression. On the dev app only, prove the first route reachable in S01. Use the review criteria in the named slice for later builds. Carry gaps forward explicitly. Each slice is one ordered commit only in an approved build. No parallel worktrees.

## Standing decisions

- Planning branch `docs/bibleproject-overviews`. Use a separate `feat/bibleproject-overviews` worktree from merged main, one PR and serial workers. The planner hands over the approved docs only. The Foreman owns the queue table, build, integration and release.
- Events append-only, no Math.random(), no migration, no new event or schema, no change to log timestamps, backup cryptography or reminder schedules. Retain test/boundaries.test.ts, keep network imports out of headnote. No player or cookie data in diagnostics, backups, analytics, logs or navigation state.
- Base evidence is origin/main 453cab3. The planning checkout predates canonical-names. Use src/read, src/library, src/settings and test/uiContracts.test.ts. Refresh journal and glossary changes against current main during integration. The owner-facing design studies remain under docs/plans/bibleproject-overviews and docs/plans/library-design.

## Queue fit

Checked 29 December 2026. Read #84 and each exec.md at its queued tip. No active build at check time. Approved position immediately after quiet-journal-close. Recheck the queue and merged files before S01. No shared migration or competing storage key found.

| Plan and queued revision | Shared area | Preserve |
| --- | --- | --- |
| everyday-bugs · docs/everyday-bugs · 4c70ae3 | Library, Sheet, Read, ChapterViewer and VerseContextSheet | Keep keyboard dismissal, dirty guards, sheet height cap, synchronous pop to the docked verse and caller catch-up. |
| bible-translations · docs/bible-translations · 59a941a | ArrivalZone, Read, Library BookPage, setup and public disclosures | Retain servedSource, fallbackNotice, chapter readiness count, labelled dots, conditional WEB absence and chapter lookahead. No video prefetch. Retain FirstReadingScreen's translation selection and the one-tap Psalm 23 shortcut. Keep video access separate from translation access. |
| accessibility · docs/accessibility · 5fcb6d7 | Library tabs, shelfLayout and BookShelf | Compute columns and title handling with the queued helpers. Preserve header wrapping, measured underline and hidden seal-stage semantics. |
| native-keyboard-focus · docs/native-keyboard-focus · 33bd7aa | BookShelf, BookIntroductions, Read, Library, Page and Android build | Keep usePaneFocusable, tab/scroll locks and keyboard plugin. Rebuild compatible native binaries. Never restore the pre-fix FlatList configuration. |
| quiet-journal-close · docs/quiet-journal-close · 7d9dba2 | Read, DismissalZone, EditionRoot, sealPage and contracts | The remaining book-end overview slot follows next. Keep that order and cloth enlargement. Never reintroduce Read again, due, or My tapestries rows from the older mockup. |

These are all five unshipped rows. No separate Now branch.

## Smart Review

Independent read-only review of the intent, main and all five queued revisions. Resolutions are requirements for implementation, not evidence of device success.

| Severity | Evidence and risk | Required resolution |
| --- | --- | --- |
| High | InTreeSheet retains shown.current during exit. Its children are hoisted outside the caller's focus provider. A hidden player can keep playing. | Propagate a live eligibility signal from the rendered layer including visibility, topmost status and app foreground. Tear down on loss and ignore old events. Test closing during playback, including reduced motion. |
| High | VerseContextSheet remounts the docked scroll and keys full pages by depth. A retained verse identifier loses the offset. | Snapshot the docked offset per verse/range and About offset and part per stack entry. Restore after layout. Preserve synchronous re-docking and the existing follow guards. |
| High | Read logs the reading start before its end checks. A covering page can count progress behind it. | Join the competing sheet, pause/follow and end guards. Block the worklet before logging start. Preserve day, page and sealed-book identity. |
| Medium | Script regex and a title fragment can accept no matches or a wrong part. | Fail closed on count, set, part, shared-title, channel or identity mismatch. Map reviewed IDs by exact page, retain the browser URL independently. |
| Medium | A header can duplicate the active book or stretch a final singleton. Title focus overrides the opener. | Remove exactly the featured item from data, constrain the odd last cell and return physical focus to the originating control with a heading fallback. |
| Medium | Source tests enumerate view names, focus rules, copy, palettes and journal slots. | Update the paired contracts in each owning change and preserve their assertions. Rebase the build recipe on the merged queue, including native caches. |
| High | A slow grant can overtake a revoke or reset. A write failure can leave a previous yes on disk. | Cancel the in-memory grant immediately, serialize reads and writes, ignore stale completions and show a persistent retry if a change cannot be saved. State the restart risk explicitly. Test both races. |
| Medium | performReset can fail after deleting snapshots or preferences. ResetSection currently says nothing was erased. | Clear the choice before snapshots. Preserve passphrase order. On partial failure report only what is known about the reading database and offer retry. Test both sides of the deletion. |
| High | initialiseReading can succeed without creating a new reading. | Save setup draft only on ok and created. Isolate the translation draft, return immediately on Psalm 23 and serialize preference hydration. Keep videos off on error. |
| High | unseenReleases may omit the video release for a skipped upgrade or unknown marker. | Check ordered release history, prior marker and resolved local state, including failed reads, restores, skipped upgrades and choosing. No grant from dismissal. |
| Medium | PremiseScreen uses a dark review background outside ReaderTone. | Set the explicit review palette on the optional field and preserve keyboard row focus. Use the current reading light for the popup. |
| Medium | The BookPage test currently slices the grid up to its info row. A new ribbon could hide readiness marks. | Anchor at the actual component boundary, preserve PressThread, semantics and offline indications, then check Psalm 150 at high scale. |

## Slices

S01 → S02 → S03 → S04 → S05 → S06 → S07 → S08 → S09 → S10. Count 43 distinct expected paths and ten ordered commits, excluding plan records and any audit fixes. Estimate 7–10 engineering days, excluding review waits and any provider blockers. C4 confirmed by file count, ten slices, reset cleanup, a native player and lifecycle risks.

The owner chose to include the [dedicated shelf and illustrated contents](../library-design/mockup.html?view=flow) together with [B, landscape](landscape.html) and to ask once [during setup or upgrade](../library-design/mockup.html?view=setup). Use the unchecked option on the opening page and in What’s new. Confirm the privacy wording against provider requirements before enabling playback. Keep [#168](https://github.com/sbrn3/one-blue-thread/issues/168) separate throughout.

Foreman checks the approved scope before assignment. Follow the existing event-log rules in §13.6. Never change schema, schedule or backup format. Only S06 adds video preference cleanup to reset. Record gaps in PROGRESS.md without marking a failed journey done.

## S01 — Read the complete introduction in Library

Depends: none. Worker: slice-builder-hard. Stories 2, 4, 7, 8, 9.

🟡 High effort. First native browser integration and the shared article.

**Outcome**  Open About Genesis from an existing Library book. Scroll through local Tyndale text, choose either part in an in-app browser, then close it at the same spot. This is the lasting fallback and a usable checkpoint before embedding.

**Demo**  Library → Books → Genesis → About Genesis. Compare [B](landscape.html) in Unavailable and Offline. Verify Ruth has one video and 2 Kings names 1 & 2 Kings. Prove the existing route and screenshot it on the synthetic dev target before expanding scope.

**Safety and recovery**  Opening the page reads bundled data only at this stage. A deliberate press opens a validated HTTPS page using WebBrowser.openBrowserAsync. Latch while dispatching. Android launch success is not a completion signal. Handle rejection, locked browser and unsupported results with one copyable address. Never send app context or change reading state.

### Surface shared by the four hosts

| Element | Measured baseline and intended use |
| --- | --- |
| Typography | Use src/ui/tokens.ts, Library.tsx, DictionaryLibrary.tsx and the existing chapter opening. Newsreader Display 45/50 on Library, 33/36 book title, 26/30 section titles, Newsreader 23/33 on verses, 16/26 for ResourceText. Schibsted Grotesk 16/22 for actions. Respect font scaling and wrapping. |
| Colour and depth | Follow the resolved page in each of the four lights including Night. Reuse ink, rule and muted text on paper. No fixed light card, fabricated poster, shadows or overlay on the video. Meet body contrast 4.5 to 1 and large text 3 to 1. |
| Geometry | Keep 24 pt page gutters, date stamp, natural article length, safe-area bottom clearance and 44 pt minimum controls. Chapter-one landscape is decorative, static and separate from the video. Respect artwork off. |
| Actions and states | Use existing pressed feedback, focus indicator and disabled semantics. Loading reserves the player height, leaves text readable and never steals focus. Announce error once. Allow fallback and long titles to wrap. Preserve heading order and labelled Back. Reuse sheet motion, with no new motion and instant settling for reduced motion. |

Use [BibleProject's requested app attribution](https://help.bibleproject.com/hc/en-us/articles/22547623073687-I-m-building-an-app-Can-I-use-your-content-in-it) next to the video, with the site link. “BibleProject is the author and owner of this content. To find more BibleProject resources, visit [bibleproject.com](https://bibleproject.com/).” The source for the selected part links to its original BibleProject page. Supersedes the study's abbreviated credit. Check [their terms](https://bibleproject.com/terms/) for this distribution. Never copy, alter, host or sell their media. Use the [SDK 57 browser integration](https://docs.expo.dev/versions/v57.0.0/sdk/webbrowser/) appropriate to the merged client.

### Files

- `package.json` — MODIFY — Add Expo SDK-compatible expo-web-browser via npx expo install. Retain all existing plugins and variant identifiers. A new native client is required.
- `package-lock.json` — MODIFY — Commit the matching Expo resolution only. Stop if a general SDK upgrade is needed.
- `src/study/BookAbout.tsx` — NEW — Export BookAboutBody({book,resources,attribution,palette,onOpenArticle?,active,part,onPart}) without an outer scroller. Use Engraving(reference={book, chapter:1},light=resolved,animate=false) when useAppearance().artwork. Split BookIntroSummary and BookIntro by type and preserve sourceOrder. Show Purpose as lead, Author, Date, Setting as labelled lines after validating the real block structure. Keep ResourceText for rich blocks, omissions, references, notes and attribution. If structure varies, render the original ordered blocks. Missing one section must not hide the other. No HTML for study data. Render a credited, part-specific browser action until the player is available. Use overviewsFor(book) only, one selected part, exact covers and visible URL on failure.
- `src/study/DictionaryLibrary.tsx` — MODIFY — Keep BookIntroductions as one ScrollView with usePaneFocusable and existing styles. Supply study.bookResources(book), study.attribution(), palette and selected part to the body. Reset selection on book change. Default active to false in legacy or hidden hosts. Preserve existing search, dictionary and sources pages.
- `src/library/BookContents.tsx` — MODIFY — Remove only the direct OverviewLink and import in BookReadings. The Library already has an About route. Keep empty copy, Contents, editing refresh and links to recorded days. BookContents has no live caller on this base. Recheck before removing the duplicate.
- `docs/brand-voice-inventory.json` — MODIFY — Classify BookAbout as attributed-human-commentary and operation-consent-error. Retain existing entries still discovered by test/brandVoice.test.ts.
- `test/uiContracts.test.ts` — MODIFY — Keep the BookIntroductions palette check and follow its props into the shared body. Assert one scroll owner, block order and no duplicate video in BookReadings. Preserve source, focus, min-target and non-modal contracts. Run test/appearancePalette.test.ts and test/boundaries.test.ts too.

### Tests

Use study.test.ts and overviews.test.ts fixtures to prove both bundled article sections and part lookup. Exercise a rejected browser launch and position retention in the dev client.

### Stop inspecting when

The named symbols, callers and closest tests are accounted for and ownership is clear. Stop if grouped headings lose rich content, the route cannot be reached or the Android client lacks the new native module.

### Verify

- `npx vitest run test/uiContracts.test.ts test/study.test.ts test/overviews.test.ts test/appearancePalette.test.ts test/brandVoice.test.ts test/boundaries.test.ts`
- `npm test` and `npm run typecheck`
- Run the demo with synthetic data. Record any device or service gap.

### Done when

The stated journey works for this scope, recovery and the named stories are covered, the gate passes and only the listed files changed. Log unmet checks in PROGRESS.md.

**Rollback**  Revert this slice and return to the prior compatible binary and original introductions.

## S02 — Find the current book and About at the top

Depends: S01. Worker: slice-builder. Stories 4, 8, 9, 10.

**Outcome**  Reach About from the dedicated current row or the title of any Library book. Each path returns to the book or shelf that opened it.

**Demo**  Compare [shelves](../library-design/mockup.html?view=shelf) and the middle [book page](../library-design/mockup.html?view=contents). Tap Cover, Resume and About in both layouts. Open another book, scroll, go back. Repeat with 66 books, then with no reading chosen.

**Safety and recovery**  Reuse library_layout without adding a preference. Keep screen-reader order in sync with the visual order. No player may mount on the shelf. Opening About never stages a new reading.

### Shelf and book page

Keep the Library heading, section ribbon, book cloth and tool placement. Use the dedicated current row in [the Library study](../library-design/mockup.html?view=shelf). Keep the 21 pt gap, normal two columns or the merged one-column rule, grouped list actions and 44 pt targets. Preserve the current book page title, stamp, cover, light and action hierarchy when moving About. The 48 pt chapter cells with 9 pt spacing, readiness output and active chapter indication stay for this checkpoint. S03 gives the same actions their illustrated treatment. Verify keyboard and screen reader focus, wrapping, pressed and empty states with reduced motion.

### Files

- `src/library/BookShelf.tsx` — MODIFY — In BookShelf, derive current by resume. In covers mode compose the existing ListHeaderComponent with a nonsticky full-width current volume. Reuse Pullable, BookCover, labels, finished state and focus guards. Cover and title share one accessible action. Resume and About are independent. Exclude that id only once from FlatList data. Keep the footer, key, list layout and queued shelfColumns/bookTitleLines. Give the final odd cover the same width as a paired item without a fake accessible row. In list mode, leave the current Row in data with both links inside its closing rule. Offer optional onAbout(book, ref) only from Library.
- `src/library/Library.tsx` — MODIFY — Shelf passes the current action to p.onPush({key:"intro",id:book}) with a per-origin anchor. In BookPage move the sole About link up beside the title and metadata, above the action group. Keep the actual translation count, ready dots, resume target, Start, reading choice and all chapter handlers. Pass active={p.active && p.top} to BookIntroductions. No new route key. Update the paired BookPage source-test boundary in the same change.
- `src/ui/EditionRoot.tsx` — MODIFY — Supply a one-use Library return target for the explicit About opener, consumed after pop settles. Existing focusOn(libraryTitle) is the fallback only when the target disappeared. Do not steal focus on push, hidden panes or unrelated pops. Retain placement and current session as the only source of the current volume.
- `src/library/shelfLayout.ts` — MODIFY — Alongside the queued helpers add pure partitionShelf(ordered,layout,hasAbout) and last-cell measurement based on the measured width and 21 pt gap. Do not reorder the other books.
- `test/shelfLayout.test.ts` — MODIFY — Extend queued helper tests for a real ordered 66-id sample, singleton last row, current or null, changing book, list and narrow high scale. If merged helper tests were renamed, bind these cases to that existing file.
- `test/uiContracts.test.ts` — MODIFY — Pin distinct accessible targets and return owner, header composition, pull/resume contract, list grouping, one About affordance in each location, and preservation of the queued keyboard and title controls. Replace the old end marker based on the info row with the following component boundary.

### Tests

Use the shelf layout fixtures with the actual book IDs and an existing placement. Verify no duplicate or hidden actions in covers, list and narrow layout.

### Stop inspecting when

The named symbols, callers and closest tests are accounted for and ownership is clear. Stop if the queued shelf helpers are absent, a cover duplicates, or listeners lose their target. Inspect only Shelf, BookPage, the named controls and navigation focus path.

### Verify

- `npx vitest run test/shelfLayout.test.ts test/navigation.test.ts test/uiContracts.test.ts test/appearancePalette.test.ts test/brandVoice.test.ts`
- `npm test` and `npm run typecheck`
- Run the demo with synthetic data. Record any device or service gap.

### Done when

The stated journey works for this scope, recovery and the named stories are covered, the gate passes and only the listed files changed. Log unmet checks in PROGRESS.md.

**Rollback**  Revert the shelf and link placement while keeping the shared article behind the existing Library row.

## S03 — Choose a chapter on the illustrated contents page

Depends: S02. Worker: slice-builder. Stories 4, 9, 10.

**Outcome**  Tap the cover, find About by the title, and choose an unboxed chapter number. The ribbon identifies the current chapter and readiness marks remain understandable.

**Demo**  Compare [illustrated contents](../library-design/mockup.html?view=flow). Open Genesis, Ruth, 2 Kings and Psalm 150 from Books. Try a long title, a single chapter and a different book with earlier progress. Open a chapter and go Back, then try About. Repeat with offline chapters marked and high text scaling.

**Safety and recovery**  This changes presentation only. Reading place, choosing tomorrow, interrupt handling, saved day links, translation notices and fallback stay on the existing paths. No new preference. The current ribbon means current reading, never a saved bookmark.

### Current and approved chapter surface

Use BookPage's 24 pt gutters. Replace the repeated small jacket and 33/36 title with the book's ink emblem and italic Newsreader Display title (50/55 when space allows). Keep Schibsted Grotesk for actions. The existing 48 pt minimum chapter targets and focus behaviour remain. Replace the individual outlines and 9 pt gaps with full adjacent hit areas, 22 pt Newsreader numerals, fine horizontal rules and an accent ribbon on the selected chapter. Keep contact feedback and reduced-motion handling. Preserve reading lights, translated availability dots, chapter semantics and all choices. Current and available are separate states. Use [the third book-page study](../library-design/mockup.html?view=contents).

### Files

- `src/library/Library.tsx` — MODIFY — In BookPage use a simple Library Back action, one heading and the existing About opener. Pair the italic book name and actual count/source with a noninteractive emblem in current accent. Hide the emblem before truncating type, and when artwork is off. Keep Continue, MakeReadingAction, Read another book, focus after a switch and BookReadings. Replace outlined cells with rows separated by fine rules, Newsreader numerals and a small filled ribbon behind the current chapter. Use one Pressable per number. Preserve openChapter, PressThread, pressed and focus states, accessibilityRole, selected, current-reading announcements, queued offline status, ready count and dots. Make ribbon and readiness indicators distinct in every light. Keep header semantics and chapter position on pop.
- `src/ui/art/Binding.tsx` — MODIFY — Expose a decorative BookEmblem({book,ink,width}) that reuses Plate, emblemPaths(book) from geometry and the existing palette contract. No new art files, cache or duplicated per-book logic.
- `src/library/shelfLayout.ts` — MODIFY — Add chapterLayout(width,fontScale,count) alongside the shelf helpers. Fit the measured grid with minimum 48 pt targets, allow three numerals, focus, ribbon tail and offline mark without overlap. Reflow on width or text change, preserve left alignment of the incomplete row. Any row decoration ignores touches.
- `test/shelfLayout.test.ts` — MODIFY — Test chapters 1, 9, 10, 99, 100 and 150, scale 1–2, narrow and tablet widths, zero layout and partial last row. Assert all chapters once in numeric order and no overlap.
- `test/uiContracts.test.ts` — MODIFY — Retarget the BookPage source range from the moved info row to a stable component boundary. Keep tests for one accessible heading, return, PressThread, priority actions, offline badges, focus and chapter numbers. Pin selected ribbon and the absence of decorative tap targets.
- `test/appearancePalette.test.ts` — MODIFY — Cover the title ink, rule, ribbon, readiness and current-text roles in all four lights. Verify active and pressed contrasts.

### Tests

Check narrow and large-type fixtures and the full route from cover to chapter, back to the same number, then About. Include Psalm 150 and visually compare each availability state.

### Stop inspecting when

The named symbols, callers and closest tests are accounted for and ownership is clear. Stop for a clipped number, an ambiguous current/offline mark, lost Back behaviour or an extra book change. Revisit affordances if readers cannot find a requested chapter.

### Verify

- `npx vitest run test/shelfLayout.test.ts test/uiContracts.test.ts test/appearancePalette.test.ts test/navigation.test.ts test/brandVoice.test.ts`
- `npm test` and `npm run typecheck`
- Run the demo with synthetic data. Record any device or service gap.

### Done when

The stated journey works for this scope, recovery and the named stories are covered, the gate passes and only the listed files changed. Log unmet checks in PROGRESS.md.

**Rollback**  Revert only the illustrated contents commit. Retain the top About row and separate current volume.

## S04 — Return to the exact verse note

Depends: S03. Worker: slice-builder-hard. Stories 2, 5, 6, 8, 9, 10.

🟡 High effort. The current docked verse scroll unmounts during drill-down.

**Outcome**  Read the same introduction from either verse sheet, browse a dictionary link and return through the original verse and passage without losing the selected part or scroll position.

**Demo**  Try the same linked note in Read and a Library chapter. Scroll it, open About, select Part 2, open dictionary search, then Back three times. Try a selected range and changing the underlying verse. See [B](landscape.html) with the Notes entry.

**Safety and recovery**  Only the top book stack entry may request a player. Suppress stale callbacks without a replay. Re-enable follow only on the actual docked return.

### Files

- `src/study/VerseContextSheet.tsx` — MODIFY — Keep the existing book stack case, heading, search and attribution. Render BookAboutBody inside the existing full Page, no nested ScrollView. Pass verse.book, bookResources, openArticle, palette, attribution and current visibility. Keep the existing resource renderer for other pages. Label the entry Introduction and video overview. Preserve verse offset via ref on the keyed docked scroll and restore on content layout. Save About offset via Page.onScroll and initialScroll and selected part on the local stack entry. Stable keys include verse, range and entry. Clear for new verse or close. Keep pop/onDocked(true) synchronous, preserve the callers’ catchUp guards. Preserve the last docked offset when the caller only hides notes for another sheet. Distinguish suspension from final close with an explicit optional suspended flag.
- `src/study/studyReturn.ts` — NEW — Pure capture/restore for local page location, offset and selected part. Reject stale identity, clamp after layout and never save a draft, video time or verse content.
- `test/studyReturn.test.ts` — NEW — Round trip docked verse → book → article → book → verse. Exercise repeated pushes, range, new verse, shorter layout, stale frames and close.
- `test/uiContracts.test.ts` — MODIFY — Pin body reuse, active book page only, search, attribution and preserved re-dock path. Verify src/read/Read.tsx and src/library/ChapterViewer.tsx callers remain compatible.

### Tests

Pass real verse/range identifiers and nested entries through the return helper. Validate study links and contracted docked behaviour.

### Stop inspecting when

The named symbols, callers and closest tests are accounted for and ownership is clear. Stop if opening About changes selection, clears notes or adds an extra modal. No schema or service work.

### Verify

- `npx vitest run test/studyReturn.test.ts test/study.test.ts test/studySelection.test.ts test/followPause.test.ts test/uiContracts.test.ts test/appearancePalette.test.ts`
- `npm test` and `npm run typecheck`
- Run the demo with synthetic data. Record any device or service gap.

### Done when

The stated journey works for this scope, recovery and the named stories are covered, the gate passes and only the listed files changed. Log unmet checks in PROGRESS.md.

**Rollback**  Restore the old book resource branch and remove its temporary return helper.

## S05 — Return to the opening chapter or finished journal

Depends: S04. Worker: slice-builder-hard. Stories 1, 2, 3, 6, 9, 10.

🟡 High effort. A covering screen must not count as reading or disturb a sealed day.

**Outcome**  Open the shared page from Read or the book-end journal, then close it without switching tabs, logging progress or changing tomorrow's choice.

**Demo**  Start Genesis 1 and open About before reaching verse one. Return, read, then use a synthetic finished book with and without the next book chosen. Inspect which book opens. Verify Back, rapid taps and a day change. Test over docked notes and reopen the same note after Back. Use [B](landscape.html) for Read and only its About row in the shortened journal.

**Safety and recovery**  Stop playback and lose only transient About state when the identity changes. No new event, archive mutation or navigation-state write. No row changes to Chapters from the title.

### Files

- `src/ui/OverviewLink.tsx` — DELETE — Retire the raw external control once the last two readers below move to RuledRow. Confirm no remaining imports.
- `src/read/ArrivalZone.tsx` — MODIFY — Add an onAbout(book, openerRef) callback. Use one compact RuledRow under the chapter opening, only when firstSitting, in place of the link. Keep the ordinary subline, existing artwork switch, light gesture and translation notices.
- `src/read/DismissalZone.tsx` — MODIFY — Reuse the retained overview case and justFinishedBook, even if a different next book is staged. Add the same one-line row with its own opener ref. Keep the shortened journal and clickable cloth unchanged.
- `src/read/Read.tsx` — MODIFY — Own ephemeral {book,source,readingKey,opener} state. Guard source, guardsKey, justFinishedBook and active page. Show a full-height Sheet inTree with one Page scroll={false}, PageHeader, BookIntroductions and real returnFocusRef. Keep the caller mounted. If notes are docked, follow the Reading options suspension pattern. Keep the contextVerse model and range, set suspended, retain the docked height and restore the saved offset on return. Never stack two live sheets. Add About to competingSheetOpen, follow pause, studyBlocked, blockedRef, endBlocked and offer guards. Gate onScroll before followFrame and readingStartFired as well as JS visibility checks. On close restore the prior state and remeasure, without resetting reading guards or switching journal pages. On tab, reading or local-day replacement invalidate stale state. Route Back to About first.
- `test/uiContracts.test.ts` — MODIFY — Replace OverviewLink allowlist, token, focus and journal pins with exact new host and RuledRow checks. Assert one end row using justFinishedBook and no reader tracking while covered. Keep prior closed-journal and translation behaviour.
- `test/appearancePalette.test.ts` — MODIFY — Replace obsolete shared path with BookAbout and assert palette propagation across both entry rows and full content.
- `docs/brand-voice-inventory.json` — MODIFY — Remove only the deleted path. Check ArrivalZone, DismissalZone and Read classifications for the new labels.
- `test/sealPage.test.ts` — MODIFY — Confirm the overview slot is last after next on book ends with and without headnotes and absent otherwise. Preserve sealed landing, interrupt and handoff semantics.

### Tests

Check arrival eligibility, journal ordering, guard coverage and the day transition using sealPage, followPause and the UI contracts. Exercise the complete route on dev.

### Stop inspecting when

The named symbols, callers and closest tests are accounted for and ownership is clear. Stop if the journal redesign has not landed, a docked verse cannot be recovered, or a covering sheet triggers a new reading-start/end or seal.

### Verify

- `npx vitest run test/sealPage.test.ts test/uiContracts.test.ts test/appearancePalette.test.ts test/brandVoice.test.ts test/followPause.test.ts test/navigation.test.ts`
- `npm test` and `npm run typecheck`
- Run the demo with synthetic data. Record any device or service gap.

### Done when

The stated journey works for this scope, recovery and the named stories are covered, the gate passes and only the listed files changed. Log unmet checks in PROGRESS.md.

**Rollback**  Revert this complete route and restore both previous links together.

## S06 — Control online video in Settings and reset it safely

Depends: S05. Worker: slice-builder-hard. Stories 2, 7, 8, 10.

🟡 High effort. First saved video choice and reset cleanup.

**Outcome**  In Sources and licences a reader can allow or turn off YouTube videos, read the policy offline, and reset the device choice. A stored opt-in lets a later player load already paused. Opening or scrolling a page never grants permission.

**Demo**  Use Sources and licences to allow videos, restart, then switch them off. Check missing settings after upgrade, rejected writes, version change and reset with synthetic data. The browser fallback remains the only video action at this checkpoint.

**Safety and recovery**  Confirm applicability of the provider terms, policy wording and agreement path. Link YouTube Terms and Google Privacy Policy. Provide the in-app policy offline with identity, sharing, purposes, retention, controls and contact. No choice imported from a Bible backup. External storage failures cannot unlock playback.

### Provider and storage gate

Follow [YouTube developer policies, especially III.A](https://developers.google.com/youtube/terms/developer-policies) for the actual integration including pre-play contact, terms, policy links and how the user agrees. Check any audience-specific conditions before enabling the feature. Keep the disclosure short in setup, upgrade and Settings. Put the full explanation behind the local policy link. Confirm the product's copy and disclosure before distribution. Use separate native storage, distinct from the backup passphrase.

### Files

- `src/study/videoChoice.ts` — NEW — Versioned device setting and observable snapshot for undecided, allowed, disabled and unavailable. Inject storage for tests. Use the existing expo-secure-store in a device-only scope, distinct key thread.videoChoice.v1. No identifying payload, book or timestamps. Unknown, missing, invalid or unreadable values must stay off. Serialize changes, do not optimistically allow, invalidate live player before revoking, await persistence and tell the reader if saving failed. Never restore consent from an exported Bible backup. Invalidate older reads by generation. On failed revoke remain off here, warn that the previous choice may return on restart and offer persistent Retry. Write confirmation must precede any success message. Export the local policy text, applicable version and fixed link destinations from this module for both Settings and the setup control.
- `src/study/BookAbout.tsx` — MODIFY — For disabled, undecided and unavailable states render the introduction with a plain video-off line and the Settings location. No permission prompt, poster or part controls. Keep a user-initiated original link as a fallback for viewers who have enabled videos. Reading and credits remain available either way.
- `src/settings/SettingsPages.tsx` — MODIFY — Extend the existing Sources and licences page with a clearly named video section, accessible privacy text, YouTube Terms of Service and Google Privacy Policy links, and the same changeable choice. Keep all other source and translation disclosures. Honor focus, off states and errors.
- `src/reset/perform.ts` — MODIFY — Serialize ResetEnv.clearVideoChoice against pending changes after cancelAllNotifications and before clearRecoverySnapshots. Preserve snapshot → temporary share → passphrase → database → onWiped → reload ordering. Correct the pre-wipe comment. No change to cancellation, backup formats or database reset.
- `src/reset/nativeEnv.ts` — MODIFY — Clear only the new device preference through its own function. Keep backup key cleanup untouched.
- `test/reset.test.ts` — MODIFY — Update all ResetEnv fakes and ordering. Cover a grant in flight, failure deleting the choice and failure after deletion, retry, passphrase order and post-wipe reload. Use test fixtures only.
- `test/videoChoice.test.ts` — NEW — Version changes, no opt-in on read failure, revocation during setup, errors, race ordering, app reopen, restore without a choice and reset. Use a fresh in-memory adapter per test.
- `src/settings/ResetSection.tsx` — MODIFY — In the pre-wipe failure path say the reading database has not been cleared and some cleanup may already have run. Allow retry. Keep the rehearsal, early release and post-wipe recovery distinct. Do not expose native error contents or claim nothing was erased after a partial cleanup.

### Tests

Use the choice adapter with deferred writes and the reset fixture with simulated failures. Cover restart and policy version mismatch.

### Stop inspecting when

The named symbols, callers and closest tests are accounted for and ownership is clear. Do not enable automatic loading with unresolved policy scope, persistence failure or unsafe reset ordering. Check brand-voice discovery for every modified path.

### Verify

- `npx vitest run test/videoChoice.test.ts test/reset.test.ts test/backup.test.ts test/brandVoice.test.ts test/boundaries.test.ts`
- `npm test` and `npm run typecheck`
- Run the demo with synthetic data. Record any device or service gap.

### Done when

The stated journey works for this scope, recovery and the named stories are covered, the gate passes and only the listed files changed. Log unmet checks in PROGRESS.md.

**Rollback**  Disable online loading first, then remove only this setting, its UI, tests and cleanup addition. Preserve existing backup and reset operations.

## S07 — Offer video once during setup or upgrade

Depends: S06. Worker: slice-builder-hard. Stories 6, 8, 9, 10.

🟡 High effort. Two launch paths, restored data and a delayed device preference read.

**Outcome**  New readers can opt in during setup. Existing readers get one opportunity on upgrade. Neither group has a second question on About. Settings stays available for changes.

**Demo**  Compare [setup and upgrade](../library-design/mockup.html?view=setup). Start once via Choose a book and once via Try Psalm 23. Upgrade before and after the feature release, with a skipped tag, missing marker and unseen notices. Reopen after dismissing. Exercise an existing reader in the choosing state.

**Safety and recovery**  An offer on the existing launch surfaces keeps About free of prompts. The setting defaults off. Only intentional opt-in can persist permission. Close, Back, outside tap, dismissed history, incomplete setup, reading or simply seeing a notice cannot grant. Keep the feature release marker as a version boundary only. On a failed save stay off and explain how to retry in Settings.

### Setup and upgrade surfaces

Use the existing PremiseScreen review ground, gold rules and Frontispiece. Put the optional control outside the frame, above the action bar. Preserve access to both actions on small screens. Keep the centred, scrollable What's new card in the active paper tone with its existing 72% height limit. On both surfaces show the same option once, with a labelled policy link, accessible focus and no automatic Internet request. The mockup links both boxes for comparison only. The app shows just the applicable one.

### Files

- `src/ui/VideoChoiceRow.tsx` — NEW — One compact optional checkbox, unchecked by default, with a visible link to accessible offline policy and terms and explicit meaning for agreement. Use review colours on the title page, the resolved palette on paper. Keep the entire label tappable, 44 pt minimum, clear focus, no remote request on render and a distinct policy link. Use the approved copy, including pre-play contact. No extra page required to continue. Share the approved offline policy text and access path with Settings without importing the Settings screens.
- `src/onboarding/screens/PremiseScreen.tsx` — MODIFY — Place VideoChoiceRow beneath the framed title, inside scrollable content above the existing actions. Keep Choose a book and Try Psalm 23 directly available. Preserve the frontispiece, light icons, focus and readable review colours.
- `src/onboarding/OnboardingFlow.tsx` — MODIFY — Retain a local checkbox draft across Back, separate from draft.translation and SAMPLE. Commit via the serialized choice service only after initialiseReading returns ok && created. Do not change the database transaction. Never rewrite an existing or restored reader. Keep open idempotent and Psalm 23 instant. Playback stays off until confirmed. Surface failures with retry in Settings without blocking completion.
- `src/ui/WhatsNewPopup.tsx` — MODIFY — Render the optional row on the existing card only when eligible and choice state has resolved. Never open a second prompt. Hide on hydration failure. Only checking the box is affirmative. Persist an explicit change via the serialized service, never grant on closing the card. Unticking revokes immediately. Keep Close, outside tap and Back dismissal, scroll, focus, fault boundary and existing release acknowledgement. An unchecked dismissal stays off. Saving the grant and marking the notice seen are independent.
- `src/whatsNew/index.ts` — MODIFY — Add a pure eligibility helper given the newest-first release history, actual feature release id, prior marker and resolved device state. Use release order, include missed upgrades and null/unknown markers for returning users. Never infer permission from a marker. Keep unseenReleases intact. Until the release is identified use fixtures for a synthetic dev release, fail closed in distribution. No guessed tag.
- `src/ui/EditionRoot.tsx` — MODIFY — Pass upgrade eligibility to WhatsNewPopup after launched and ready or choosing, using the pre-dismissal marker and current choice. Do not delay Read. Preserve Settings release history behaviour. Suppress repeat offers when already answered, including after a device restore. No access from acknowledgement alone. Preserve the launched, ready and choosing predicates used by test/uiContracts.test.ts.
- `docs/brand-voice-inventory.json` — MODIFY — Classify the new choice as operation-consent-error. Keep existing copy-bearing screens classified and verify the inventory test.
- `test/whatsNew.test.ts` — MODIFY — Test first run, restored state, release skipping, known, unknown and absent markers, unreadable preference and opt-out. Cover draft persistence only on successful creation, rejected writes and affirmative-only consent with existing choice fakes and fixtures. Keep existing WhatsNew tests.

### Tests

Test explicit grant, ignored choice, retry, asynchronous results, back navigation and failed or repeated initialisation. Preserve the translation choice, one-tap sample and restored data.

### Stop inspecting when

The named symbols, callers and closest tests are accounted for and ownership is clear. Stop if the optional choice delays Scripture, adds a second modal, overwrites restoration, or obscures the queued translation picker. No opt-in may be silently assumed.

### Verify

- `npx vitest run test/initialise.test.ts test/whatsNew.test.ts test/videoChoice.test.ts test/brandVoice.test.ts test/uiContracts.test.ts test/appearancePalette.test.ts`
- `npm test` and `npm run typecheck`
- Run the demo with synthetic data. Record any device or service gap.

### Done when

The stated journey works for this scope, recovery and the named stories are covered, the gate passes and only the listed files changed. Log unmet checks in PROGRESS.md.

**Rollback**  Withdraw the setup and upgrade controls together. Keep the Settings choice and require an explicit opt-in there.

## S08 — Play the correct film and leave it safely

Depends: S07. Worker: slice-builder-hard. Stories 2, 5, 6, 7, 8, 9, 10.

🟡 High effort. First native player, multiple retained routes and official WebView identity.

**Outcome**  On an allowed visit, Genesis, Ruth and 2 Kings open with the official thumbnail and Play together. Other books keep the working original-page route until their film identity is verified.

**Demo**  On a newly built dev client try both Genesis parts, Ruth and the joint Kings film. Confirm no playback before Play, captions, keyboard exit, part switch, provider error, timeout, background, competing screen, fullscreen Back, lost network, app close and browser return. Compare [B](landscape.html). Verify one opt-in on both [launch paths](../library-design/mockup.html?view=setup).

**Safety and recovery**  Use the documented IFrame API events, including onReady and onError, not onLoadEnd alone. Accept only bounded status messages from the expected wrapper and current generation. Strictly constrain navigation and new windows. No file access, mixed content, arbitrary bridge commands, provider credential collection or untrusted URL dispatch. Allow required official controls and intentional external links without coercing unrelated destinations. A bounded ready timeout exposes Retry and the selected original. Leave playback on ordinary scrolling within About, tear down on exit, new part, revocation, app background, overlays or route change. Release timers and audio even during transitions. Back exits fullscreen before About. Preserve selected part on resume, always paused.

### Player references

Recheck [WebView for this Expo SDK](https://docs.expo.dev/versions/v57.0.0/sdk/webview/), [YouTube player requirements](https://developers.google.com/youtube/terms/required-minimum-functionality), [player events](https://developers.google.com/youtube/iframe_api_reference) and [privacy-enhanced mode](https://support.google.com/youtube/answer/171780?hl=en). Use the actual applicationId at runtime. Check dev com.sngugi.thread.dev and release com.sngugi.thread by fixture and configuration. Test playback on dev only. No spoofed domain. Privacy-enhanced mode still makes network requests before Play. Keep part-specific provider credit from BookAbout. No player in closed or offscreen hosts.

### Files

- `package.json` — MODIFY — Install react-native-webview with npx expo install on the merged SDK. Use expo-application for the runtime applicationId if not already direct. No hardcoded fake origin.
- `package-lock.json` — MODIFY — Exact native resolutions only. Invalidate stale dev and release native builds. Preserve keyboard plugin changes and all existing client identities.
- `src/study/overviewPlayer.ts` — NEW — Pure lookup by canonical page URL for reviewed identities and exact part ranges. Build the static wrapper from a validated ID and variant app identifier only. One player-generation reducer for eligibility, ready, provider error, timeout, lost network, teardown and stale callbacks. Never assemble HTML from text or URLs supplied by the reader or an incoming message. Reverify pilot candidates GQI72THyO5I and F4isSyennFo (Genesis 1–11 and 12–50), 0h1eoBeR4Jk (Ruth) and bVFW3wbi9pk (1 & 2 Kings) before use.
- `src/study/BookAbout.tsx` — MODIFY — In the credited media block, render one keyed WebView only after permission, foreground, live host and minimum measurements. Use a local HTML source with HTTPS baseUrl derived from the actual applicationId, strict-origin-when-cross-origin and a supported YouTube iframe, privacy-enhanced domain if verified. playsinline=1, autoplay=0, controls on, fullscreen supported. No displaced or covered controls. Prefer 16:9 and at least 200 by 200 CSS px. If too small, show the browser fallback. Keep the approved title and linked credit from S01 beside it. Leave all controls exposed.
- `src/ui/Sheet.tsx` — MODIFY — Signal actual, current playback eligibility to rendered children through a narrow context. InTreeSheet must pass live visible outside shown.current. SheetHost must determine topmost layer in render order, including exit, while normal children preserve the existing PaneFocus gates. Do not change sheet layout, animation or keyboard behaviour.
- `src/ui/EditionRoot.tsx` — MODIFY — Publish a live outer eligibility signal above the SheetHost. Account for Settings, launch overlays, foreground and switching tabs. Library active/top and Read owner guards stay authoritative. Do not use a stale caller context to infer sheet visibility.
- `test/overviewPlayer.test.ts` — NEW — Simulate eligible and hidden sequences, both app IDs, selected range mapping, no autoplay, rejected or malformed messages, readiness vs page load, cancelled timer and late part A after B, too small, provider 101/150/153, network failure, foreground and permission revocation. Never call a provider.
- `test/uiContracts.test.ts` — MODIFY — Pin unmount on closing and covered sheets, unknown hosts default off, active and top checks, single iframe and safe fallback. Assert no player import or creation in shelf, reader opening and journal controls.

### Tests

Drive the real wrapper generator and eligibility reducer with fake player callbacks. Verify late messages and audio teardown separately on dev.

### Stop inspecting when

The named symbols, callers and closest tests are accounted for and ownership is clear. Stop if identity, fullscreen/Back, embedded navigation, privacy, unmount, host support or caption controls cannot be verified. A browser screenshot cannot clear this gate. Do not install or launch the owner's release app.

### Verify

- `npx vitest run test/overviewPlayer.test.ts test/videoChoice.test.ts test/uiContracts.test.ts test/overviews.test.ts test/appearancePalette.test.ts test/boundaries.test.ts`
- `npm test` and `npm run typecheck`
- Run the demo with synthetic data. Record any device or service gap.

### Done when

The stated journey works for this scope, recovery and the named stories are covered, the gate passes and only the listed files changed. Log unmet checks in PROGRESS.md.

**Rollback**  Remove the player and new native dependencies together. Keep the original in-app browser action, local article and reader's choice intact.

## S09 — Match the whole Bible to verified films

Depends: S08. Worker: slice-builder. Stories 2, 6, 7, 8.

**Outcome**  Every supported book has the correct BibleProject film, title, range and exact original page. An unverified entry always fails safely to the canonical link.

**Demo**  Open Genesis 12–50, each of the three John letters and 2 Kings. Verify names, selected part and destination. Exercise a temporary missing-ID fixture. No catalogue request at app startup.

**Safety and recovery**  Only validated public identifiers and links enter the bundle. No thumbnail extraction, downloaded films, API keys or network unit tests. A mismatch is a release gap even though the fallback works. Retain the exact original address for each part.

### Files

- `src/study/overviewPlayer.ts` — MODIFY — Expand the pilot map to the reviewed catalogue. Keep canonical pages, host channel, reviewed title, video ID and ranges together. Reuse one video identity for each shared page. Never guess IDs or derive chapter ranges from URL digits. Use the existing overviewsFor record as source for order, part and covers.
- `scripts/check-overviews.mjs` — MODIFY — Separate read-only verification outside Vitest. Fail on empty extraction or incomplete sets. Compare full canonical pages and normalized titles, official BibleProject channel identity, reviewed per-part coverage and embed availability. A 202 response or surname fragment is insufficient. Emit actionable mismatches and no media files. Keep the one/two helper grammar or replace the parser and test it.
- `test/overviews.test.ts` — MODIFY — Assert all 66 canonical ids, 76 book-to-part references, 71 distinct page keys, ten ordered pairs and the four shared-title groups with exact equality to the URL set. Include one-part, unknown, malformed id, a wrong part fixture and fallback consistency. Keep official metadata fixtures local.
- `test/overviewPlayer.test.ts` — MODIFY — Prove one valid binding for each approved entry, no cross-book leakage, the four shared groups, all split chapter boundaries and exact fallback URLs.
- `src/study/overviews.ts` — MODIFY — Correct the obsolete browser-only comment. Preserve the one/two mappings and overviewsFor API. Update any verified changed URL and its tests together.

### Tests

Compare the actual overview table, reviewed map and recorded page identities. Check parser rejection of an empty or wrong set. Keep live requests outside the gate.

### Stop inspecting when

The named symbols, callers and closest tests are accounted for and ownership is clear. Run node scripts/check-overviews.mjs separately and record how disputed pages were verified. Escalate unresolved titles or host restrictions. Never claim the full catalogue from the few visual examples.

### Verify

- `npx vitest run test/overviews.test.ts test/overviewPlayer.test.ts test/studyAssets.test.ts`
- `npm test` and `npm run typecheck`
- Run the demo with synthetic data. Record any device or service gap.

### Done when

The stated journey works for this scope, recovery and the named stories are covered, the gate passes and only the listed files changed. Log unmet checks in PROGRESS.md.

**Rollback**  Revert only the expanded identities to the pilot and fallback URLs pending a corrected catalogue.

## S10 — Verify the release on Android

Depends: S09. Worker: inline. Stories 1–10.

**Outcome**  An independent review and a dev-device walkthrough prove the routes, old data, offline fallback, playback shutdown and visual fidelity before release.

**Demo**  Run the acceptance sequence below. Record the exact build, device dimensions, focus/reader observations, blockers, operator catalogue evidence and any owner decisions in OUTCOME.md.

**Safety and recovery**  Foreman commissions an independent final audit from the build diff under the current project rules, verifies any fixes, records outcomes and redraws How it works only when built. No automated upload, store change, account use or test install on the release package. Ensure the public policy is reviewed and accessible before distribution. Record the PR, count, results and disposition in OUTCOME.md.

### Files

- `README.md` — MODIFY — Replace the old browser-only FAQ. Scope offline claims to the bundled Bible and study text. Explain the choice, actual pre-play contact, network need, browser fallback and how to change the choice without a technical warning on each row.
- `docs/what-thread-asks-you.html` — MODIFY — Preserve the queued translation disclosure. Add stable, accessible video policy and terms matching the approved in-app version, with sharing, usage, retention, contact, controls and links. Verify published links and app wording before release. Publication is a separate release step.
- `src/whatsNew/index.ts` — MODIFY — At tag time add the actual release id in RELEASES with one to three plain lines no longer than 120 characters. Keep historical entries. Bind upgrade eligibility to that release in the same commit and test a jump over this version.
- `test/whatsNew.test.ts` — MODIFY — Adjust only any explicit newest-version fixture at release. Cover the actual tag and line limits, not a guessed version. Test a marker before and after this feature, including an absent marker.

### Tests

Run the full release rehearsal below after all nine implementation changes. Recheck the named tests and owner judgements against the reviewed build.

### Stop inspecting when

The named symbols, callers and closest tests are accounted for and ownership is clear. Hold release for incorrect book, duplicate actions, stale audio, unexpected contact, lost position or reading mutations. Stop if the reviewed build differs from the tested one. Account for any extra corrective commits in the log.

### Verify

- `npx vitest run test/whatsNew.test.ts test/brandVoice.test.ts test/appearancePalette.test.ts test/uiContracts.test.ts test/overviewPlayer.test.ts test/reset.test.ts test/navigation.test.ts`
- `npm test` and `npm run typecheck`
- Run the demo with synthetic data. Record any device or service gap.

### Device and release checklist

Use only a freshly built com.sngugi.thread.dev on an emulator or authorised dev target with synthetic fixtures. No personal or production data. Check a narrow phone and a tablet with reduced motion. For each item record the result, retries and remaining gaps.

1. Upgrade a synthetic prior version with a started book, draft, sealed day and chosen next book. Reopen after a missed day and across 04:00. The correct reading opens without advancing or changing the sealed day. For a fresh install try both setup routes with videos on and off. Verify a skipped-version upgrade, dismissal, lost marker, choosing state and second launch. No second prompt in About.
2. In Books try cover, pull, Resume, About and list mode. Count each book once. Verify the unboxed contents and current-chapter ribbon, one and two columns, long titles, offline readiness marks, 3-digit chapters and 1-chapter books. Confirm light, large text, contrast, labels, Back and keyboard return with TalkBack. Compare [flow](../library-design/mockup.html?view=flow) and [B](landscape.html), including artwork off.
3. On Read open About at the first sitting, then on a completed book. Scroll, return, change translation and repeat. No false start, finish or seal. Retain draft, next-book choice, prior scroll and focus. Try a range in both verse sheets, follow a dictionary link and back out. Range, part and scroll survive. Ordinary sealed days have no About row.
4. Inspect network destinations without retaining private payloads. On setup, upgrade, dismissal and opt-out there is no provider contact before permission or a deliberate outbound link. Test the policy links and both directions of the setting. Once allowed, open Genesis, switch parts, reopen and observe a paused player with its own controls. Check Ruth and shared titles. Verify fullscreen, Back, captions and audio stop on exit, lock, overlays, background, revocation and rapid switching.
5. Disable the network before opening, interrupt it mid-load, then restore and retry. Both Tyndale sections and WEB remain available. Simulate bad ID, embedding denied, timeout and browser launch failure. Check the exact selected link and selectable URL. Browser dismissal restores the page without replay.
6. In a disposable test profile restore an older synthetic backup onto a clean destination. The text and data return without importing a video choice. Test pending grant vs revoke, retry and restart. Simulate failed video deletion, then failure after deletion via the injected test adapter. Reading database survives, warnings are accurate and retry succeeds. Check cancelled hold, completed reset and relaunch on synthetic data only. Successful reset clears the choice and app returns to first run.
7. Verify the separate link report, full suite, types and the three owner judgements. Commission independent review against both plan documents. Resolve high and medium findings, confirm any scope choices and re-run affected checks before release. No release permission is conferred by this document.

### Done when

The stated journey works for this scope, recovery and the named stories are covered, the gate passes and only the listed files changed. Log unmet checks in PROGRESS.md.

**Rollback**  Withhold the tag and revert the affected build commits in reverse dependency order. Use a compatible prior binary without changing reader data.

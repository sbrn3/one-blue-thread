# Progress — Change book

Format: `SNN status | files N | focused result | suite result | types result | gap …`

Not started. Plan approved by the owner 2026-12-22 (issue #112).

S01 step 1 done | resumeChapter in src/library/search.ts (one query over events by id) + 5 cases in test/library.test.ts | focused 20/20 | queue fit: search.ts unchanged by tapestry-art/save-merge, no adaptation
S01 step 2 done | src/knot/MakeReadingAction.tsx lifted from ChapterViewer (wording unchanged; focusOn title on confirm; `primary` = page layout, ruled left-aligned confirm per frame 2) | ChapterViewer uses it
S01 step 3 done | Library BookPage: !here → primary MakeReadingAction at resumeChapter; here → Continue + "Read another book" link (sets Books tab, then onShelf) | EditionRoot openShelf (tab, then same-tab = root)
S01 adaptations | Library.tsx moved (Saved/Tapestries tabs) but BookPage/LibraryProps unchanged in shape; exec said appearancePalette doesn't list ChapterViewer — it does, so MakeReadingAction added to SHARED there; old "Make this my reading" contract retargeted to the new file
S01 built | files 9 | focused 271 pass | suite 1766 pass | types pass | gap device check (checker, emulator): frames 1–3, 200% text, next-day resume
S01 decisions | frame 1 draws "Read another book" on another book's page too; built per exec/plan prose (current book only) | switch button carries the read icon like Continue | a "Read it today" switch flips the page to the current-book layout (done line not seen)
S01 orchestrator decisions applied | (1) "Read another book" also on another book's page, under its main button while idle (frame 1) | (2) no read icon on the book page's switch or Continue buttons; chapter page unchanged | (3) after "Read it today" the page flips to Continue: success line announced (AccessibilityInfo; no app helper exists) and focus moves to Continue; "Read it next" unchanged
S02 step 1 done | Settings › Reading first row "Change book" (detail = referenceLabel of meta current_book/chapter, omitted unset); Knot hands off onChangeBook after close; EditionRoot passes openShelf | contract added | focused 139 pass | types pass
S02 built | files 5 | focused 139 pass | suite 1768 pass | types pass | gap device check (checker, emulator): frame 4, row closes Settings → shelf, TalkBack "Change book, James 4"
S02 decisions | row keeps the "read" line icon like its sibling rows (frame 4 draws no row icons) | frame 4's red inset bar read as the mockup's "new" marker, not built | shelf opens via Knot's existing hand-off, after the modal has closed
- Orchestrator 2026-12-26: S02 decisions accepted: read icon (exec asks for it; matches the group's rows), frame 4's red bar is the mockup's new-item marker, shelf opens after the modal closes. Device check for S01+S02 shared in one checker run after the app-icon check frees the emulator.

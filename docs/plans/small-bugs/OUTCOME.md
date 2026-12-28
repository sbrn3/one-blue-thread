# Small bug fixes: outcome

Shipped in v0.14.17 (C3, S01–S04), a fix-only tag with no What's new entry. Written by the orchestrator at release, from PROGRESS.md.

## What shipped

- **S01 (#126):** Settings › Backup › "Encrypt backups" is one full-row switch (the shared `src/ui/SwitchRow.tsx`), 44 dp tall, read by TalkBack as one stop with name and state. Device check 5/5 PASS.
- **S02 (#123):** the reading day starts at 04:00 on the wall clock, clock-change days included (`logicalDate` reads the local date and hour). Pinned for London, New York, Lord Howe and Brisbane; no device check by design.
- **S03 (#128):** while an in-tree sheet is open, nothing behind it takes keyboard focus (PaneFocus through SheetHost, the tabs, BookPicker; the search box is disabled behind a sheet, because Android ignores `focusable` on a TextInput). With TalkBack, focus comes home after Choose, Skip or Remove. Two rechecks, final 3/3 PASS.
- **S04 (#121):** at font scale 2.0 the tab labels and verse numbers shrink to fit instead of splitting, and the woven count takes its own line. The default scale is unchanged (bounds match to the pixel). Recheck 3/3 PASS.

## Accepted by the orchestrator (for the owner's final review)

- D8: with TalkBack off, keyboard focus doesn't come home after Choose, Skip or Remove; the next Tab starts at the top of the journal.
- D13: three-digit verse numbers may shrink slightly at scale 1.0 (no visible change on the emulator).
- S01: the inner drawing Switch is still listed as NAF in a full uiautomator dump, though it's hidden from accessibility and never a TalkBack stop.

## Follow-ups

- #137: one silent Tab stop on the page scroller behind an open sheet (Android ignores `focusable` on ScrollView).
- #145: other mid-word breaks at 2.0 (Memory and Library headings, long book titles) and the Library sub-tab underline.
- Logged LOWs: after Cancel on the passphrase form TalkBack focus goes to Back; the off switch is faint in Night; the headnote sheet's backdrop is an unlabelled keyboard stop.
- Still open from scope: #125 (notifications after Force stop) and #122 (crash on resume).

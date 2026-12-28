# Small bug fixes progress

Format: `SNN status | files N | focused result | suite result | types result | gap …`

S01 done | files 6 | focused 331 pass | suite 2166 pass | types pass | gap device: uiautomator node size/NAF, TalkBack "Encrypt backups, switch, off", toggle opens form, Reminder rows unchanged. Queue fit: named code where exec.md says, nothing moved.
D1 S01: docs/brand-voice-inventory.json gains src/ui/SwitchRow.tsx (operation-consent-error); brand-voice test requires it, not on Files list.
D2 S01: ReminderSection leaves the raw-interactive allowlist (no raw element left); comments say "issue 126", since "#126" trips the hex check.
D3 S01: Encrypt label now uses the shared row style (flex 1, lineHeight 21); inner Switch also gets disabled for a dimmed look while busy.

S01 device check | emulator edition, dev app, synthetic data, 98ccd49 | 5/5 PASS, 0 FAIL
- Accepted (orchestrator): the full uiautomator dump still lists the inner drawing Switch as NAF; it is hidden from accessibility, absent from the compressed dump and never a TalkBack stop (same as Reminder's D34 rows). The row is 44 dp in layout (43.8 dp rendered).
- LOW (logged): after Cancel on the passphrase form, TalkBack focus goes to Back, not the row.
- LOW (logged): in Night the off switch is faint (dark thumb on dark track), shared with Reminder rows.

S02 done | files 4 | focused 93 pass | suite 2177 pass | types pass | gap none (no device check by plan). Every day-boundary caller goes through logicalDate; no other test pinned 05:00/03:00.
D4 S02: the agreement property reads offsets from Intl wall-clock parts; date-fns-tz getTimezoneOffset stays +11:00 after Lord Howe's 30-minute fall back.
D5 S02: msUntilNextDay, notifier triggerFor and sealTime were already wall-clock and are unchanged; queue nextDayStart bisects logicalDate and follows it.

S03 done | files 6 | focused 243 pass | suite 2178 pass | types pass | gap device: Tab trap in picker, focus home after Choose/Skip/Remove, TalkBack trap, Tab reaches tabs with no sheet. EditionShell needed no extra files.
D6 S03: picker focus waits for the zone's PaneFocus to return (sheet gone) and, after Choose/Remove, for the reloaded row of the expected verse; a 'close' failure takes any opener.
D7 S03: test/pickRetry.test.ts close-branch regex allows the new return line (not on Files list).
D8 S03: focusOn moves accessibility focus only; with TalkBack off Android may not move keyboard focus (no RN API). Checker records it as observed.

S03 device check | emulator, 3c7af54 | items 2, 4, 5, 6 PASS; 1 and 3 FAIL at a book end and one silent stop on an ordinary day
- Fixed by the orchestrator (D9): BookPicker's rows, search box and Browse toggle, and both page scrollers in Flow.tsx, now read the pane's focus (hostFocusable), so nothing behind the sheet is a Tab stop. Contract added. Recheck on emulator.
- D8 confirmed: with TalkBack off, keyboard focus drops after Choose/Remove/Skip and the next Tab starts at "Back to the reading". Accepted (TalkBack focus comes home).
- Not from S03 (logged): the headnote sheet's backdrop is an unlabelled keyboard stop.

S03 recheck | 87a232e | book rows and Browse fixed; search box and page scroller still Tab stops; sheet closed PASS
- D10 (orchestrator): Android ignores focusable on TextInput and ScrollView. The search box gets editable={focusable} (RN sets EditText isEnabled), so it's neither a Tab stop nor raises the keyboard behind a sheet. The ignored scroller change is reverted.
- Accepted LOW (follow-up issue): one silent Tab stop on the journal/passage ScrollView behind an open sheet; predates S03, and the next Tab enters the sheet.
- S03 search recheck (436734c): 3/3 PASS. S03 closed.

S04 done | files 4 | focused 222 pass | suite 2181 pass | types pass | gap device: scale 2.0 breaks on Read, journal, Memory, Pray, Library, Settings; scale 1.0 tabs, verse numbers and journal row against the plates.
D11 S04: two older contracts flipped on purpose: interface-audit S04 (tabs had no numberOfLines) and seal-flow E08/E14 (one sealed row, no flexWrap). S04 supersedes both.
D12 S04: the tab label also gets flexShrink: 1, so at 2.0 the Memory due badge keeps its place beside the shrunk label. No effect at 1.0.
D13 S04: a three-digit verse number (119:176) is ~21.6 dp in JetBrains Mono 12 against a 20 dp gutter, so it may shrink slightly at 1.0 too, where it split before. One- and two-digit numbers are unchanged.

S04 device check | 2faa04e | 2, 3, 4 PASS; 1 FAIL: at 2.0 the woven count squeezed beside "Reading sealed" and split ("chap/ters wov/en")
- D14 (orchestrator): statusCount flexShrink 0 + maxWidth 100%, so it can't shrink beside the lead; it wraps onto its own line, right-aligned. Contract updated. Recheck the row.
- Outside the plan's targets (logged as an issue): mid-word breaks at 2.0 in the Memory and Library headings and long book titles in the Library, and the Library sub-tab underline under the wrong label.

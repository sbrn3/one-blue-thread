# End of a book: outcome

Shipped in v0.14.16 (C3, S01–S04). Written by the orchestrator at release, from PROGRESS.md.

## What shipped

- **S01:** finishing a book asks what to read next and waits. No chapter opens and nothing is logged until the reader chooses; the question survives relaunches and the launch weave.
- **S02:** up to four quick picks with their reasons: a book chosen earlier, the next book of the same part, a book in progress, the Bible's start after Revelation.
- **S03:** a simpler book end: cloth, "You finished X.", Contents, headnote, the question, the overview, Read again. Learn a passage, Go to Memory and the batch-size setting are gone.
- **S04:** the device check: 8 items and 4 extras PASS on the emulator, 0 FAIL, 3 LOW (one accepted, two fixed before release).

## Decisions for the owner's final review (accepted by the orchestrator)

- D2: the finished book isn't offered in the question (keeps #116 shut); reread it from the Library.
- D5/D6: "Keep my choice" while re-choosing; the question page carries the Settings gear.
- D10: a reread in progress counts as eligible and can be the carry-on.
- D18: no My tapestries link at a book's end (the cloth's enlarge still opens the piece).
- LOW 6: upgrading from v0.14.15 or earlier after "Read it next" drops the book that build said would go back in the queue.

## Follow-ups

- The daily half of #96 shipped with seal-flow (v0.14.13).
- The LOW 8 live-region fix has not been heard on a device yet.

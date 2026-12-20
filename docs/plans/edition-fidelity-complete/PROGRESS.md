# Edition fidelity complete — PROGRESS

Ledger for `docs/plans/edition-fidelity-complete/exec.md` (`v0.14.2`).

Format: `SNN status | files N | focused result | suite result | types result | emulator | commit`

- S01 built | files 5 (Knot, MoreSection, LineIcon, Page +scrollEnabled, ui-contracts) | ui-contracts 102 pass | 1135 pass | tsc green | emulator Day+Night pass (Read/Memory/Library, Reading light subpage; orchestrator added modal StatusBar) | this commit (gap: icons for reminder/length/memory/backup/updates/origin/support picked from glyph set, not mockup; turns used: ~20)
- S02 built | files 12 (DismissalZone, Flow, ScriptureZone, Binding +BookCloth, EditionRoot, 2 tests, inventory; deleted WeaveZone, Cloth, weaveLayout+test) | ui-contracts/appearancePalette pass | 1124 pass (weaveLayout tests retired) | tsc green | emulator Day+Night pass (tinted terms, journal art on/off, Go to Memory) | this commit (gap: Contents link now book-end only; turns used: ~30)
- S03 built | files 2 (MemoryModal, ui-contracts) | ui-contracts/appearancePalette pass | 1125 pass | tsc green | emulator emulator Day+Night pass (home rosette clear, Browse tabs+slips, Card details, Saved for later, back nav) | this commit (gap: Preview, Review early, Start over, Start learning kept as extra icon rows; no 'Open chapter' row; later page titled 'Saved passage'; turns used: ~20)
- S04 built | files 8 (Sheet +statusBar, Appearance, PremiseScreen, VerseContextSheet, DictionaryLibrary, BookShelf, ReviewCard, ui-contracts) | ui-contracts 106 pass | 1126 pass | tsc green | emulator pass (Day status bars on Aa, light, study, dictionary; 1-row chips; dict chevrons, no caps title; Library list resume; review strip; Night translation sheet ok; Welcome checked in S05) | this commit (gap: Flow translation Sheet and HeadnoteSheet modal not given explicit status bar; turns used: ~22)
- S05 done | files 7 (whatsNew, OUTCOME, STATUS, ROADMAP, JOURNAL, plans README, PROGRESS) | whatsNew pass | 1126 pass | tsc green | release APK run 50594551227 x86_64: 6 scenes Day+Night pass | this commit

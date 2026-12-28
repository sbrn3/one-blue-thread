# Study notes while reading progress

Format: `SNN status | files N | focused result | suite result | types result | gap …`

Approved by the owner 2026-12-28, with one request: plenty of mockup pictures for the checker (`plates/`, 42).

## Queue check before S01 (2026-12-28, orchestrator, on main f1ad0f5)
- small-bugs shipped as the Queue fit assumed: `src/ui/SwitchRow.tsx` exists; SheetHost wraps its children in `PaneFocus.Provider value={outer && !covered}`; Flow's passage/journal providers read `hostFocusable`; `ScriptureZone` verse numbers have `numberOfLines={1}` + `adjustsFontSizeToFit`.
- Also landed since the plan: BookPicker reads `usePaneFocusable` and its search box gets `editable={focusable}` (Android ignores `focusable` on TextInput and ScrollView, small-bugs D10; #137 is the scroller's leftover Tab stop). A docked layer that isn't `covered` keeps all of these focusable, as S01 needs.
- crew-rulebook merged: rules now in `AGENTS.md` + `docs/agents/`; ROADMAP.md is gone and STATUS.md is "Needs the owner" only, so this plan's STATUS line was dropped at the merge (its row stays in docs/plans/README.md).
- 🟡 S01, S02 and S05 get a fresh read-only proofreader before their checker (docs/agents/orchestrator.md → Risky slices).

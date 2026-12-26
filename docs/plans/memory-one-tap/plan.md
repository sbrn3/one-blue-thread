# Add to Memory in one tap

Issue #111. Grade **C1**: 4–5 files, one layer (the verse sheet and its handler), one
session, no protected mechanism. A C1 plan is this page only: no plan.html or exec.md.

**Build after save-merge (#95).** Save-merge removes Later from the verse sheet
(`onLater`, `remembered`, `handleLater`, `handleRemoveCandidate`) and edits the same two
files. Building this second avoids a conflict and makes Undo a clean delete.

## Problem

Tapping a verse, then **Add to Memory**, opens a second sheet page (`memoryPage` in
`src/study/VerseContextSheet.tsx`). It says only "It becomes a card to review, starting
today. You can remove it in Memory." under a second **Add to Memory** button and
Cancel. The second tap adds nothing: the owner reported it as needless friction.

## Change

1. `src/study/VerseContextSheet.tsx`:
   - the verse page's **Add to Memory** button calls `props.onAddToMemory()` directly
     instead of `push({ kind: 'memory' })`;
   - delete `memoryPage`, the `{ kind: 'memory' }` page type and its branches
     (`case 'memory'`, `onSheet`'s `|| page.kind === 'memory'`, the render switch);
   - the existing status line (`status.text` plus its Undo button) reports the result.
2. `src/flow/Flow.tsx`, `handleAddToMemory`: on success, set
   `{ text: 'Added to Memory.', undo }`, where `undo` calls `memory.remove(id)`, refreshes
   and bumps as now, and sets `{ text: 'Removed from Memory.' }`. Offer `undo` only when
   the add created a new passage. An add that learned an existing mark (the promote path
   in `Memory.add`) shows no Undo, so Undo can never delete something the reader saved
   earlier. Failures keep their current text ("Already in Memory.", "Not added. Try
   again.").
3. `src/memory/memory.ts`, `add`: return `{ ok: true, id, created: true }` from the
   insert path and `created: false` from the promote path (extend `PassageResult`'s ok
   variant with an optional `created`). If save-merge has already removed the promote
   path, skip this step and always offer Undo.
4. Tests:
   - `test/ui-contracts.test.ts`: update the two contracts that pin the preview
     (`push({ kind: 'memory' })`, and `onSheet` including `'memory'`). Add one that
     the sheet has no `memoryPage` and the verse page's Add to Memory calls
     `props.onAddToMemory`. Keep the `Add ${what} to Memory` label contract.
   - `test/entries.test.ts` (or the closest memory test): `add` reports `created: true`
     for a new passage and `false` when it learns an existing mark; `remove` after a
     fresh `add` leaves no passage and no review card.
   - `test/studyLabels.test.ts`: fix its comment if it names the retired confirm.

No schema, migrations, notifications or backup code are touched. Undo writes the
existing `passage_deleted` event: append-only, as Memory's own Delete does.

## Verification

- `npx vitest run test/ui-contracts.test.ts test/entries.test.ts`, then the gate:
  `npm test` and `npm run typecheck`.
- Emulator (orchestrator, synthetic data): tap a verse → Add to Memory once → the
  status reads "Added to Memory." with Undo, and the button becomes "In Memory"; Undo →
  "Removed from Memory." and the button returns; TalkBack announces the status.
- Owner, after release: add a verse to Memory. Pass: one tap, with Undo.

## Release

What's new draft: "Add to Memory now takes one tap, with Undo if you didn't mean it."

## Commit and rollback

- One commit on `fix/memory-one-tap` from `main` after save-merge has merged:
  `fix(study): Add to Memory in one tap, with Undo`.
- Rollback: revert that commit.

## Approval

Approved by the owner 2026-12-23. Open decisions: none.

# Execute Quiet post-seal journal: drop redundant navigation rows (#165)

Grade: C2 Structured — 6 files across 2 layers (`src/read/`, `src/ui/`, `test/`), 1 vertical slice (`S01`), 1 shared hotspot (`src/read/Read.tsx`), zero schema migrations, zero native APK rebuilds.

## Requirements

GitHub issue covered: **#165 — After sealing for the day**.

1. As a reader who just sealed today's reading, I want the closing journal screen to show only the cloth, seal status, verse detail choice, and `Write a headnote` (plus tomorrow's staged reading if set), without redundant `Read again`, `My tapestries`, or `N cards due` rows, so closing feels quiet and uncluttered. (#165)
2. As a reader who just finished a book, I want the book-end journal to show `Contents`, `Write a headnote`, `What will you read next?`, and the BibleProject overview without a redundant `Read again` row, so the closing stays focused on what's unique to finishing the book. (#165)
3. As a reader on the sealed journal, I want tapping the cloth itself to still enlarge it in `Library › My tapestries`, and the bottom tabs (`Memory` with its due badge, `Library`, `Read`) to remain my way to those places, so nothing is lost. (#165)
4. As a reader leaving the journal via `← Back` or hardware Back, I want to return to the sealed row at the bottom of the passage (while tapping the `Read` tab still returns to the top of the passage), so navigation stays consistent. (#165)

### Testing decisions

- Vitest runs in a Node environment (no React component rendering). Unit-test the simplified pure `journalRows` helper in `test/sealPage.test.ts` across ordinary day and book-end cases (with and without `canWriteHeadnote`), confirming `'tapestries'`, `'due'`, and `'readAgain'` are never returned.
- Update source-level contract pins in `test/uiContracts.test.ts` to replace removed row expectations (`Read again`, `My tapestries`, `dueLine`, `onMemory={openMemory}`, `dueCount={badge}` on `Read`) with negative pins confirming those rows stay removed, while keeping `onTapestries` cloth-enlarge, `ThreadTabs` `dueCount={badge}`, and `journalRows` ordering pinned.
- Visual layout and navigation feel on ordinary sealed days and book ends are **device-only**: the builder records them as a gap in `PROGRESS.md`, and the Inspector verifies them on the emulator.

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

## Standing decisions

- Branch/worktree/PR policy: build on `feat/quiet-journal-close` from `main` after `native-keyboard-focus` merges; pure JS (no dev-client APK rebuild); PR merged by Foreman after Inspector emulator check passes.
- Hard rules: `events` append-only; migrations additive-only; no `Math.random()`; synthetic data only; never touch release app `com.sngugi.thread` or real user data.
- Unverifiable steps: rendered ordinary-day and book-end journal screens, cloth tap-to-enlarge, Back vs Read-tab landing, and Memory tab badge are device-only; builder records a gap, Inspector verifies on the emulator.
- Cross-slice integration owner: Foreman.
- Release notes: Reader-visible change — add a 1-line `What's new` entry when tagging (e.g. `"A quieter screen after sealing your reading — the main tabs take you everywhere else."`).
- Post-rename paths: All paths below use the canonical layout established by `canonical-names` (`cf2e009`).

## Queue fit

Checked `2026-12-29` against the Build queue (#84). Recommended position: **after `native-keyboard-focus` (`33bd7aa`)**.

| Queued plan | Overlap | What this build does about it |
| --- | --- | --- |
| `canonical-names` (`cf2e009`) | Renames `src/flow/sealPage.ts` → `src/read/sealPage.ts`, `src/flow/DismissalZone.tsx` → `src/read/DismissalZone.tsx`, `src/flow/Flow.tsx` → `src/read/Read.tsx`, `test/ui-contracts.test.ts` → `test/uiContracts.test.ts`. | Queue after it and apply S01 to the canonical paths. |
| `deep-bugs` (`850cd47`), `everyday-bugs` (`4c70ae3`), `bible-translations` (`59a941a`), `accessibility` (`5fcb6d7`), `native-keyboard-focus` (`33bd7aa`) | Share `src/read/Read.tsx`, `src/ui/EditionRoot.tsx`, and/or `test/uiContracts.test.ts` on unrelated lines. | Queue after `native-keyboard-focus`; re-read `Read.tsx`, `EditionRoot.tsx`, and `uiContracts.test.ts` before editing. |

No overlap: `housekeeping` (`fd094cd`), `project-kit-sync` (`ee96526`).

## Slices

Single slice: `S01`.

## S01 — Remove redundant `Read again`, `My tapestries`, and Memory due rows from the post-seal journal (#165)

Depends: none. Worker: `slice-builder`.

Outcome: After sealing, the journal keeps only what belongs to sealing itself — cloth (still tappable to enlarge in `Library › My tapestries`), seal status, verse detail choice, `Write a headnote` (plus tomorrow's staged reading), and on book ends `Contents`, `NextBook`, and the BibleProject overview. `← Back` / hardware Back still returns to the sealed row; tapping the `Read` tab still jumps to the passage opening; the `Memory` tab keeps its due badge.
Demo: Seal an ordinary reading → see cloth, status, verse choice, `Write a headnote` (no `Read again`, `My tapestries`, or `N cards due` rows). Tap the cloth → opens enlarged in `Library › My tapestries`. Press Back → returns to the sealed row. Tap `Read` tab → jumps to the passage top. Seal a book's final chapter → see `Contents`, `Write a headnote`, `NextBook`, and `Overview` (no `Read again`).
Safety/recovery: Pure UI/navigation cleanup; zero changes to `events`, seal recording, `tapestry_pick`, headnotes, or Memory scheduling.

### Files

- `src/read/sealPage.ts` — MODIFY — Narrow `export type JournalRow = 'contents' | 'headnote' | 'next' | 'overview';`. Simplify `journalRows(o: { bookEnd: boolean; canWriteHeadnote: boolean }): JournalRow[]`:
  - When `o.bookEnd`: return `['contents', ...(o.canWriteHeadnote ? ['headnote'] : []), 'next', 'overview']`.
  - Otherwise (ordinary day): return `o.canWriteHeadnote ? ['headnote'] : []`.
  - Remove unused `export function dueLine(...)`.
  - Keep `ReturnIntent = 'sealed' | 'opening'` (still used by `topSignal` / Read tab re-tap).
- `src/read/DismissalZone.tsx` — MODIFY — Remove `dueLine` import; remove `onMemory`, `dueCount`, and `onReadAgain` from `DismissalZoneProps` and destructuring; update `journalRows({ bookEnd: justFinishedBook !== null, canWriteHeadnote })`; delete the `row === 'tapestries'`, `row === 'due'`, and `row === 'readAgain'` JSX branches inside `rows.map(...)`. **Keep `onTapestries` prop and `enlarge` handler** so tapping the cloth still enlarges it in `Library › My tapestries`. Update `readingLabel`'s JSDoc (still used by `<JournalHeading>`).
- `src/read/Read.tsx` — MODIFY — Remove `onMemory` and `dueCount` from `ReadProps` and destructuring; remove `handleReadAgain`; stop passing `onMemory`, `dueCount`, and `onReadAgain` to `<DismissalZone>`. **Keep `onTapestries={onTapestries}`** on `<DismissalZone>`, keep `onBack={() => leaveJournal('sealed')}`, and keep `topSignal` calling `leaveJournal('opening', 'top')`.
- `src/ui/EditionRoot.tsx` — MODIFY — Remove unused `openMemory` callback; remove `onMemory={openMemory}` and `dueCount={badge}` props from `<Read ... />`. **Keep `dueCount={badge}` on `<ThreadTabs>`** and **keep `onTapestries={openTapestries}` on `<Read />`**.
- `test/sealPage.test.ts` — MODIFY — Remove `dueLine` import. Update `describe('S04: the daily close (journalRows)')` to assert:
  - Ordinary day with `canWriteHeadnote: true` → `['headnote']`; `canWriteHeadnote: false` → `[]`.
  - Book's end with `canWriteHeadnote: true` → `['contents', 'headnote', 'next', 'overview']`; `canWriteHeadnote: false` → `['contents', 'next', 'overview']`.
  - Neither case ever contains `'tapestries'`, `'due'`, or `'readAgain'`.
- `test/uiContracts.test.ts` — MODIFY — Update the journal/close contract pins that previously checked for `'Read again'`, `'My tapestries'`, `dueLine`, `onMemory={openMemory}`, and `dueCount={badge}` on `Read`/`Flow`; replace with pins asserting `DismissalZone.tsx` has no `"Read again"`, `"My tapestries"`, or `dueLine` rows, while keeping `onTapestries` cloth-enlarge, `ThreadTabs` `dueCount={badge}`, and `journalRows` ordering pinned.

### Tests

- `test/sealPage.test.ts` — Unit tests for `journalRows` (ordinary day & book end, with/without headnote).
- `test/uiContracts.test.ts` — Contract pins confirming redundant rows are gone and cloth-enlarge / tab badge remain wired.
- `test/brandVoice.test.ts` — Sanity check for copy surface contracts.

### Stop inspecting when

- Named symbols (`JournalRow`, `journalRows`, `dueLine`, `handleReadAgain`, `openMemory`, `onTapestries`) and the affected `uiContracts.test.ts` pins are located.
- No unexpected caller passes `onMemory`, `dueCount`, or `onReadAgain` to `DismissalZone` or `Read`.

### Verify

- `npx vitest run test/sealPage.test.ts test/uiContracts.test.ts test/brandVoice.test.ts`
- `npm test` and `npm run typecheck` (the gate)
- Inspector emulator checks:
  1. Ordinary sealed day: cloth, `"Reading sealed"`, woven count, verse choice, and `Write a headnote` show; no `Read again`, `My tapestries`, or `N cards due` rows.
  2. Book-end sealed day: `Contents`, `Write a headnote`, `NextBook`, and `Overview` show; no `Read again` row.
  3. Tapping the cloth enlarges it in `Library › My tapestries`.
  4. `← Back` and hardware Back return to the sealed row at the bottom of the passage; tapping the `Read` tab jumps to the passage opening; `Memory` tab keeps its due badge.

### Done when

- The gate is green and changes stay inside S01's 6 files.
- Acceptance stories #1–#4 are satisfied in code/tests/contracts; device-only check logged in `PROGRESS.md` for the Inspector.
- Rollback: revert S01's single commit; no state, schema, or native build is affected.

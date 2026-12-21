# Library contrast in Night light

Issue #91. Grade **C1**: 4 files, one layer (UI colours), one session, no protected mechanism. A C1 plan is this page only: no plan.html or exec.md.

## Problem

In Night light, a chapter opened from the Library is nearly unreadable. The cause:

- `ScriptureZone` takes an optional `palette` and falls back to the **Day** palette (`src/flow/ScriptureZone.tsx`: `const DAY = tokens.light.palette.day`, `palette = DAY`).
- Read passes its palette (`src/flow/Flow.tsx`), but the Library's `ChapterPage` (`src/knot/ChapterViewer.tsx`) doesn't.
- So the verses are drawn in Day ink `#171C27` on the Night page `#141F3A`, a contrast of **1.04 : 1**. The verse numbers and drop cap use Day colours too.

**The same bug, also in the Library:** a book's **Introduction** page (`BookIntroductions` in `src/study/DictionaryLibrary.tsx`, opened at `src/library/Library.tsx`) draws its heading, body (`<ResourceText>` with no palette), notes and attribution in fixed light-theme colours on the themed page. The owner reported the chapter. This is the same class of bug on the next Library page, so it's in scope.

The palettes themselves are fine. Measured against each light's own page colour, every light's `ink`, `muted`, `accent`, `initial` and `mark` are at least 5.07 : 1 (WCAG AA is 4.5 : 1). The problem is only that these surfaces use the wrong palette.

## Change

1. `src/flow/ScriptureZone.tsx`: the `palette` default becomes the current reading light, `useReaderPalette() ?? DAY`, so any caller that omits it follows the light. Read keeps passing its own palette, so Read is unchanged.
2. `src/study/DictionaryLibrary.tsx`, `BookIntroductions`:
   - take `useReaderPalette()`;
   - pass `palette` to each `<ResourceText>`;
   - lay `readerTone` over the fixed `subhead`, `muted`, `attribution` and `resource` border colours (extending `readerTone` with `faint: { color: p.muted }` for the attribution).
   - This follows the existing pattern in `DictionaryArticle`, in the same file.
3. `test/appearancePalette.test.ts`: add a **contrast guard**. For every light in `tokens.light.palette`, `ink`, `muted`, `accent`, `initial` and `mark` must each reach at least 4.5 : 1 against that light's `paper`, using the WCAG relative-luminance formula, written inline as pure maths. This keeps any future palette change readable.
4. `test/ui-contracts.test.ts`: add contracts:
   - `ScriptureZone.tsx` matches `useReaderPalette()` in its palette default and no longer defaults to `DAY` alone;
   - `BookIntroductions` passes `palette=` to `<ResourceText`.

No data, events, migrations, notifications or backup code are touched.

## Verification

- `npx vitest run test/appearancePalette.test.ts test/ui-contracts.test.ts`, then the gate: `npm test` and `npm run typecheck`.
- Emulator (orchestrator): in Night light, open Library › a book › a chapter and the book's Introduction. The text, verse numbers and drop cap should be in Night colours. Record this in the PR and STATUS. No itemised walkthrough (AGENTS.md verification policy).
- Owner, after release: open a Library chapter in Night light. Pass: it reads as clearly as Read.

## Release

The release that ships this adds a What's new line. Draft: "Chapters and book introductions opened from the Library now follow Night and the other reading lights."

## Commit and rollback

- One commit on `fix/library-contrast` from `main`: `fix(library): chapters and introductions follow the reading light`.
- Rollback: revert that commit.

## Approval

Approved by the owner 2026-12-21. Open decisions: none.

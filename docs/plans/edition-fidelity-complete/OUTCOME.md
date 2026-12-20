# Edition fidelity complete: outcome

_Written 2026-12-20 by orchestrator `claude-20261220-1625`. Branch `feat/edition-fidelity-complete`, cut from the approved plan commit `53c3014` (on `main` at `92cc6bf`, `v0.14.1`). Ships as `v0.14.2`._

## What landed

| Slice | Commit | What it did |
|---|---|---|
| S01 | `bbd28af` | Settings is a full-screen `Page` inside its Modal, with `<` back (closes from the index, returns to it from subpages) and a leading line icon on every index row. The sheet, selvedge, heading weft, mini cloth and mono Close are gone. The modal sets its own status-bar style (added by the orchestrator after the emulator check showed white icons on cream). |
| S02 | `f637923` | Dictionary words in verses use the palette accent, with no underline. After the seal: date eyebrow, singular chapter title, woven `BookCloth` (`Ornament` with artwork off), "Reading sealed", three icon rows and "→ Go to Memory". The next-book picker and promotion offer only appear when a book is finished. Retired `WeaveZone`, `Cloth`, `weaveLayout` and its test. |
| S03 | `40f891b` | The Memory hero rosette sits clear of the button. Browse cards gets `<` back, a `+` button, an underlined tab bar and serif slip rows with `FlowArrow`. Card details shows the eyebrow, serif reference, quote, source and recall mode over icon action rows. Saved for later uses the same header. |
| S04 | `ca3dc5e` | Sheets and the verse-study modal set their own status-bar style; Welcome uses light icons. Text-size and reading-light chips fit one row. Dictionary results get chevrons; the article drops its duplicate capitals title. Library's list puts Resume inside the book row. Review ratings are one hairline-divided strip. |
| S05 | this commit | `v0.14.2` What's new; this outcome; STATUS, ROADMAP, JOURNAL and the plans index. |

## Verification

- **Gate:** `npm test` 1,126 passed, 1 todo; `tsc --noEmit` clean.
- **Per slice (S01–S04):** x86_64 dev client on AVD `edition` (`emulator-5554`) over local Metro, Day and Night, synthetic data only.
- **Release check (S05):** CI run `50594551227` (`android-apk.yml`, `abi=x86_64`, head `ca3dc5e`) green. Installed over the emulator's release app, cleared its data and walked all six scenes in Day and Night: Welcome (light icons) and Choose a book (scene 4); reader with tinted terms and drop cap (scene 0); verse sheet, Add to Memory and study notes (scene 1); Memory home and review front (scene 2); hold to seal and the Reading journal with BookCloth (scenes 3 and 5); Library covers. No regressions.

## Left open (not in the plan; for the owner to decide)

- The mockup has no icons for Reminder, Sitting length, Suggested batch size, Safekeeping, What's new, Sources or Support; the closest existing glyphs were used.
- Card details keeps Preview, Review early, Start over and Start learning as extra rows the mockup lacks; the mockup's "Open chapter" row is not built.
- Small spacing nits: the Browse cards tab underline is wider than "All", and "Go to Memory" is left-aligned where the mockup centres it.
- Done on a Settings subpage closes Settings rather than returning to the index (unchanged behaviour).
- The `Page.tsx ↔ Appearance.tsx` require cycle noted in `differences.md` is unchanged.

# Edition fidelity: exec

Goal: the installed app matches the illustrated-edition mockup screen by screen.
Evidence of each gap is in `differences.md`. Ships as v0.13.2.

Reference renders come from `node docs/plans/interface-audit/edition/index.cjs --screens --hour=12` and
`--hour=22`; they land in `docs/plans/interface-audit/edition/index/screens/` (gitignored). The mockup's code is in the
same index (`manifest.json`, `js/`, `styles.css`): read only the parts for the screen you are on.

## Verification, every session

1. `npm.cmd test -- --reporter=dot` and `npm.cmd run typecheck`, both green.
2. Build x86_64: `gh workflow run android-apk.yml --ref <branch> -f abi=x86_64`, then download the
   `one-blue-thread-apk` artifact.
3. On the emulator (AVD `edition`, emulator-5554), install the APK and drive it to the screen. Screenshot it with
   `adb exec-out screencap -p`, set the light to match (Settings › Text and light › Reading light), and compare it
   with the mockup render. Use synthetic data only.
4. The orchestrator compares the screenshots against the mockup before it commits.

## Order

Stage A can start now. Stage B waits for match-the-mockup (the removal of the experiment suite, cue and partner) to
merge, because it restyles screens that plan edits or deletes.

| # | Stage | Session | Covers (differences.md) |
|---|---|---|---|
| F1 | A | Fonts | §1: static instances, Android `fontDefinitions`, token roles, `fontWeight` sweep |
| F2 | A | Shared controls | §3: buttons (primary, cream-on-blue, arrow), list rows with leading icon, header icon buttons |
| F3 | A | First use | §4 Welcome, Choose a book, Your first reading |
| F4 | A | Verse sheet and study | §4 verse sheet, study notes and dictionary pages, reference naming ("Psalm 23:2") |
| F5 | A | Review and Library | §4 review header and band; Library title and cover dyes and emblems |
| F6 | B | Night everywhere | §2: palette across tabs, tab bar, Library, Memory, sheets |
| F7 | B | Reader and Memory home | §4 drop cap, rail, floating gear; Memory header, due block, padding |
| F8 | B | Journal, book page, Settings | the scenes not yet compared, plus Settings after the removal |
| F9 | B | Release | full pass of all scenes, day and night; What's new entry; PR, merge, tag v0.13.2 |

## F1 recipe: fonts

- Cut static instances from the variable TTFs in `assets/fonts/` with fontTools `varLib.instancer`. This is a dev
  tool only, never a project dependency. Save the script as `scripts/fonts/instance.py`, with a usage line.
  - Schibsted Grotesk: 400, 500, 600, 700, 800, plus italic 400 and 700.
  - Newsreader text, at opsz 18: 400, 500, 600, plus italic 400 and 500.
  - Newsreader display, at opsz 72: 400, 500, 600, plus italic 400 and 500.
  - JetBrains Mono: 400, 500, 700.
- Register them through the expo-font config plugin in `app.json`. On Android each family is a list of
  `fontDefinitions` (path, weight, style), so `fontWeight` and `fontStyle` resolve natively. Families:
  `Schibsted Grotesk`, `Newsreader`, `Newsreader Display`, `JetBrains Mono`. Remove those families from `useFonts` in
  `App.tsx`. Keep the italic tokens working: point them at the same family with `fontStyle: 'italic'`, or keep
  separate italic families if that's simpler; `test/fonts.test.ts` must still guard the rule.
- Tokens: add `font.scriptureDisplay` for large Newsreader titles (chapter title, Memory, Library, book names, review
  reference). Map the mockup's weights onto the nearest defined weight.
- Sweep every `fontWeight` in `src` onto a defined weight of its family. Change no layout.
- Done when: on the emulator, buttons and titles render in Schibsted or Newsreader (not Roboto), and the reader title
  and verse text match the mockup's weight.

## Owner decisions (2026-12-20)

There are no open decisions: the mockup is the spec, except where the owner has ruled otherwise.

- **Thread rail:** removed (F7). The seal line stays across the page.
- **Suggested batch size:** moves from the Memory tab to Settings (F7/F8).
- **Outlines:** stay at 3:1 contrast or more (`edge`), not the mockup's 2.3:1 faint blue.
- **Reading counts line** ("verses 1–6 · day 1 in Psalms"): stays, per match-the-mockup's decision that day and sitting counts always show.

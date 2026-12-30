# Status

This page holds one thing: what needs the owner. Every fact has one home, and everywhere else links to it.

- **What is released:** [GitHub releases](https://github.com/sbrn3/one-blue-thread/releases).
- **What is being built, and what's next:** the Build queue, [issue #84](https://github.com/sbrn3/one-blue-thread/issues/84).
- **Status of each plan:** [`docs/plans/README.md`](docs/plans/README.md).
- **Ideas and bugs:** [GitHub issues](https://github.com/sbrn3/one-blue-thread/issues).
- **Lasting decisions, and why:** [`JOURNAL.md`](JOURNAL.md), with details in each plan.

`node scripts/catch-me-up.mjs` prints live git, worktree, issue and CI state, then this list.

## Needs the owner

- **Cultural review:** find someone competent in Jewish biblical practice to review the origin context line. [plan](docs/plans/one-blue-thread-rebrand/plan.html)
- **Component renderer:** decide whether tests may add `react-native-web` for real render tests.
- **everyday-bugs phone check (C7):** on your phone, open Reading options and scroll to the bottom (the Reduce motion caption sits clearly above the gesture bar), and press Back from a Background article after scrolling to a later verse (the low note opens immediately with no brief raised flash). [checks.json](docs/plans/everyday-bugs/checks.json)
- **accessibility (`v0.14.21`, PR #179, `0eb6646`):** closes `#149, #145, #159` (fix-only release, 9/9 emulator PASS, APK run `52630626225` succeeded in 12m10s). Optional real-phone smoke test for TalkBack Cancel focus / docked Seal guard / 2.0× text ([checks.json](docs/plans/accessibility/checks.json)); native Tab focus `#137` and `#152` are no longer deferred (shipped in `v0.14.22`).
- **native-keyboard-focus (`v0.14.22`, PR #183, `e574933`):** closes `#137, #152` (fix-only release, no `What's new`, `dev-client.yml` `abi=x86_64` run `52634250487` succeeded, 5/5 emulator PASS, release APK run `52642489926` queued/in progress). Optional real-phone smoke test once the APK publishes ([checks.json](docs/plans/native-keyboard-focus/checks.json)).

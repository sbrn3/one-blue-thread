# Progress — The swallow

[Issue #94](https://github.com/sbrn3/one-blue-thread/issues/94) · [Plan](plan.html)

Approved by the owner 2026-12-21 for the [build queue](https://github.com/sbrn3/one-blue-thread/issues/84).
No open decisions. The build has not started. Browser checks cover the
mockup and plan only. No app tests or Android checks have run.

Format `SNN status | files N | focused result | suite result | types result | gap …`

- S01 planned | files 6 | focused pending | suite pending | types pending | gap release assets and splash
- S02 planned | files 5 | focused pending | suite pending | types pending | gap dev separation
- S03 planned | files 6 | focused pending | suite pending | types pending | gap tab icons, release note and integrated emulator comparison
- S01 built | files 6 | focused 40/40 (new test failed on old weave first) | suite 1250 pass | types clean | gap device check waits for S03; build-icons now renders every size at 512 CSS px (432 window was off-centre); favicon target dropped for S03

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
- S02 step 1 | failing tests added: dev mono shares release swallow, template points at ../android-icon-foreground.png (3 fail)
- S02 step 2 | loom-foreground.png + monochrome.png written from blobs a1c8207/a86f49e (hash-object matches); template + app.config.js updated; focused 15/15
- S02 built | files 5 | focused 15/15 (dev-variant tests failed on shared mono first) | suite 1254 pass (ran before the coordinator's stop) | types clean | DEV template = shipped dev icons (0 px diff ×3); 48 px tint lattice vs swallow, IoU 0.259 | gap themed launcher check on device in S03
- S03 step 1 | failing tests added: markSVG has no small variant, tab icon is still the pre-S03 lattice blob 9c62384 (2 fail, 11 pass)
- S03 step 2 | small variant + favicon target; page box fixed at 512 CSS px (100vw cropped the 48 px render); favicon vs mockup 16 px drawing at 48 px: mean diff 0.013, max 1; copied to assets/ and docs/
- S03 built | files 7 | focused 26/26 (appIcon, brand, whatsNew; new tests failed on old lattice first) | suite not run (emulator up; orchestrator's) | types clean | v0.14.6 note added; S01 colour layers byte-identical, mono re-render drifts 1–2 px to centre (asset left unchanged) | gap integrated emulator check
- Orchestrator 2026-12-26: S03 reviewed against mockup drawing('swallow','linen',16) at 16/48/×8 — PASS. Decision: adopted the re-centred monochrome layer from the fixed 512 px render box (cx 0.5012, matches the foreground), so a fresh build-icons run reproduces the committed assets. Focused tests 26/26; full gate waits for the emulator check to finish.
- Integration check 2026-12-26 (emulator `edition`, API 34 Pixel launcher, synthetic data; candidate e886a51, CI runs 51847301225 release and 51847304731 dev, x86_64; orchestrator viewed icons-x4, themed-x4 and the cold-start frame tile). Upgrade with `install -r` over an older synthetic release and the dev app; both stay side by side. 1 launcher PASS: swallow on linen, loop, tail and wing tips clear, not clipped, matches A. 2 themed PASS: tinted swallow (release) and lattice (dev); Android 14 tints home screen and hotseat only. 3 dev colour PASS: weave, stripes, DEV badge. 4 cold start PASS: linen swallow splash, crossfade to the reader, no flash; reduced motion hard cut, no flash. 5 upgrade PASS: What's new v0.14.6 line shown once, reading position unchanged (Psalm 24). 6 tablet 1600×2560 PASS. Gaps: the woven loading screen never showed (the reading was ready before the splash released), so the splash→weave handoff is unseen; splash #F4F1E9 vs page #FAF5E8 gives a slight warm shift in the crossfade (splash colour unchanged by this plan).

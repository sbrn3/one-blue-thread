# Execute the swallow icon update

[Job #94](https://github.com/sbrn3/one-blue-thread/issues/94) · [Owner plan](plan.html) · [Artwork](mockup.html)

**C3** for 13 changed files including generated images and tests,
three ordered slices and a native build. No shared hotspots, persistent state,
migration or protected mechanism. The owner selected A, an ink swallow and
blue thread on linen, with a matching splash. **Approved by the owner 2026-12-21.**
No open decisions. The code and config below were checked against `origin/main` at
`b3559bb`. Recheck the named inputs on the build base.

## Requirements

1. As a reader, I want to recognise the swallow and its loop on the home screen in colour or theme tint, so that I can find the app after an update.
2. As a returning reader, I want the matching bird on the first screen, so that I recognise the app while the same reading opens offline.
3. As someone with both apps installed, I want the striped development icon and a different themed silhouette, so that I can choose the right app.
4. As a reader using the web app or public site, I want the same bird at tab size, so that I recognise the tab.
5. As a reader upgrading the app, I want a short note about the new icon, so that I know what changed.

**Testing decisions.** Test real, checked-in PNGs and the resolved release and
development configs using Node in Vitest, like `test/brand.test.ts` and
`test/fonts.test.ts`. No runtime rendering, device data, network, DB or
notification fakes. Header checks establish size and colour type, never visual
fidelity. Render samples separately using the installed browser, then compare
a newly built app on the emulator. See [checks.json](checks.json) for definitions. Record results in
[PROGRESS.md](PROGRESS.md). Do not count a browser preview as device evidence.

The native image is static and bundled. A warm resume may skip it. The existing
`holdSplash` and `releaseSplash` in `src/startup/splash.ts`, `LaunchWeave` in
`src/ui/LaunchWeave.tsx`, onboarding, error fallback, timeout and Retry stay
intact. No new load, empty or error state. Reading history, restored backups,
missed days, 4 AM, translations, WEB offline use, text size, TalkBack names and
reduced motion do not select the artwork. No changes to the content, log,
notifier, backup or voice inventory.

## Protocol

Use one fresh worker per slice. Read `AGENTS.md`, this protocol, standing
decisions, the assigned slice, `git status --short`, `git log --oneline -5` and
only the files named there. Inspect small ranges. Start with a failing assertion
at each changed seam, make it pass, repeat. Stay within the named paths and
append a result of at most 80 tokens to `PROGRESS.md`. Return at most 150 tokens.

The orchestrator checks scoped diffs against the start commit, runs focused
tests and independently runs `npm test` and `npm run typecheck` per slice. Run
the repository code review from each slice base. Only mark done on green.
Update only that card and NOW in `plan.html` until final reconciliation. Record
unavailable evidence as a gap. Check the live queue before every protected
operation per `AGENTS.md`. CI must pass on the exact PR head before merge.

## Standing decisions

- After handoff to #84, the orchestrator brings the approved
  docs to `feat/app-icon` in sibling `thread-app-icon-build` from fresh main.
  One PR for #94. Orchestration authority covers queued commits, push, merge and
  tag. The three build commits exclude plan handoff and release bookkeeping.
- Preserve IDs, signing, names and settings. No uninstall, no device work on
  the owner's release app. Synthetic examples only. Append-only events,
  additive-only migrations, no `Math.random()`. Stop if any storage work appears.
- Reuse HTML/SVG and installed headless Edge/Chrome. No new dependencies.
  Stage renders under ignored `.local/` first. Validate before copying only the
  named targets. Failure leaves tracked files alone. No partial release.
- The orchestrator owns the integrated check and actual release tag. Refresh
  the plan’s How it works and check evidence after S03, with date and counts.

## Slices

Run S01 → S02 → S03. Each title is the intended commit subject.

## S01 — Put the swallow on the launcher and first screen

Depends: none. Worker: slice-builder-hard. 🟡 Transparent cuts must survive
both Android masking and the switch to a single tint.

**Outcome and demo.** Open the release build on an emulator. A cream tile
with the ink bird and blue loop opens onto the same bird on linen, then the
usual loading weave or reading. A themed home screen gets a tintable bird.
Only the artwork changes. Keep the two original layer blobs available for S02.

### Current surface

| Feature | Today | Target |
| --- | --- | --- |
| Standalone and launcher | Two indigo passes and three grey uprights on linen | A in [mockup.html](mockup.html), ink `#171C27`, thread `#203989`, linen `#F4F1E9` from `src/ui/tokens.ts` day ink, day accent and paper |
| Android themed | Solid lattice | Single tint with a cut between wings and an open loop |
| First screen | `app.json` uses the foreground, contain at width 200 on linen | Same config, new foreground. `assets/splash-icon.png` is unused |
| Type, spacing, controls | No type, labels inside the art or interactive states | No text, shadows, motion, press or focus state. Launcher owns the label and mask |

### Files

- `test/appIcon.test.ts` — NEW. Read the release `app.json` paths. Assert the
  four PNG signatures, IHDR sizes and colour types below, linen fallback,
  matching splash settings and foreground reuse. Pin the chosen mark through
  the generator’s colour and mono SVG outputs. Check the swallow paths,
  cord, tints, cutouts and distinct mask IDs. Start by proving the old weave fails. Do not run
  Chromium in Vitest.
- `scripts/lib/icon-mark.mjs` — MODIFY `markSVG({ variant, id })` and its sole
  caller. Port only `drawing` → `swallow()` and required helpers from the
  mockup. Keep its 200-unit coordinates, stacking order, one-unit offset,
  forked tail, round ends, 5.4-unit blue cord and engraved cuts. For mono
  use the themed paths, 6.7-unit cord and a single black silhouette. Convert
  ground-coloured cuts to real holes using scoped SVG masks with unique IDs.
  Derive coverage from paint order so an overlapping wing still covers the
  rear wing and eye glint survives. No baked-in icon crop or opaque rectangle.
- `scripts/build-icons.mjs` — MODIFY `VARIANTS`, `TARGETS` and SVG placement.
  Centre the 200-unit drawing in 512 units. Use full canvas for standalone
  and 63% of the canvas for the adaptive foreground and mono. Keep all ink
  within the central 61% diameter circle, adjusting padding only if needed.
  Preserve `--out`, `--browser`, transparent Chromium background and `probe`.
  For S01 render to scratch, copy only the four validated release images.
  S03 owns the final small tab export.
- `assets/icon.png` — MODIFY, 1024² opaque RGB on linen.
- `assets/android-icon-background.png` — READ ONLY. Verify the existing 512²
  opaque linen layer. Keep it unchanged.
- `assets/android-icon-foreground.png` — MODIFY, 512² RGBA, the shared full-colour
  drawing for both the launcher and the splash.
- `assets/android-icon-monochrome.png` — MODIFY, 432² RGBA, transparent surround
  and cuts. No coloured ground.

### Verify and finish

Stop inspecting once `app.json`, the single `markSVG` caller and the named
tests agree. Stop on an unexpected consumer or any unplanned config change.
Run `node scripts/build-icons.mjs --out .local/icon-s01` with the folder created
first. Use browser canvas to inspect alpha, solid background, the central
circle and 48 px circular and rounded-square composites. Compare with A in
colour and tint. Verify the unmasked foreground against the splash preview.
Run `npx vitest run test/appIcon.test.ts test/brand.test.ts test/fonts.test.ts`
and the full gate. Stories 1–2 require both asset and config checks. Device
comparison follows on the integrated native build in S03. Log the gap until then.

Rollback by reverting this commit as a unit after reverting dependants, restoring
the previous generator and images together.

## S02 — Keep the development app distinct in both icon modes

Depends: S01. Worker: slice-builder.

**Outcome and demo.** Compare the two installed apps on a test launcher. In
colour the development app retains the weave, hazard stripes and DEV badge.
In themed mode the silhouettes are a lattice and a swallow even if Android
gives them the same tint. Both keep their own package and storage.

### Files

- `test/appIcon.test.ts` — MODIFY. Use `vi.stubEnv` with cleanup and the real
  `app.config.js` function on independent copies of `app.json`’s expo object.
  Exercise release and `APP_VARIANT=development`. Pin the names, slugs,
  development scheme and packages `com.sngugi.thread` and
  `com.sngugi.thread.dev`. Check separate full, foreground, background and
  monochrome paths, PNG sizes, distinct mono bytes, and that the source HTML
  resolves its own template image. First show the shared mono reference fails.
- `assets/dev/loom-foreground.png` — NEW. Preserve the original 512² RGBA
  loom image used by the dev template. Source is the pre-S01 release
  `assets/android-icon-foreground.png`, blob `a1c8207daff319eea40d12347dfe486bfa107f2f`.
- `assets/dev/monochrome.png` — NEW. Preserve the corresponding 432² RGBA
  `assets/android-icon-monochrome.png`, blob `a86f49e40da35ddc1cfa8e7489054225f2673a9d`.
  Read both originals with Node `execFileSync('git',['show',ref+':'+path])`
  as buffers and write unchanged bytes. Check the pre-S01 IDs first. Avoid
  PowerShell text redirection for PNGs.
- `assets/dev/icon-src.html` — MODIFY the foreground template URL to
  `./loom-foreground.png`. Correct the stale render-script comment to describe
  the existing `?part=icon|background|foreground` browser exports. Retain size,
  linen, position, stripes and badge. Keep all three existing dev outputs.
- `app.config.js` — MODIFY the development branch’s `android.adaptiveIcon`
  override to include `monochromeImage: './assets/dev/monochrome.png'`.
  Keep the existing release return, dev full-colour paths and shared splash.

### Verify and finish

Stop inspecting when the two configs, source image and original blobs match.
If the originals changed, resolve the discrepancy before copying. Use the
browser to compare the DEV template against the shipped DEV icon and compare
48 px tinted silhouettes. Run
`npx vitest run test/appIcon.test.ts test/brand.test.ts` and the full gate.
Story 3 requires separate themed silhouettes and an unchanged DEV badge.
Record any launcher that cannot demonstrate themed icons in S03.

Rollback by reverting S02 to remove both private copies and their references.

## S03 — Show the swallow in browser tabs and tell readers about the change

Depends: S02. Worker: slice-builder.

**Outcome and demo.** Open the web app and the public site. Both tabs use the
same small swallow. An updated reader gets one new line in What's new. The
integrated build proves the app and browser surfaces work together.

### Files

- `test/appIcon.test.ts` — MODIFY. First demonstrate that the previous tab
  artwork fails the small-variant contract. Assert the compact thread path,
  48² opaque PNG header, byte equality of the two files, Expo favicon path
  and relative icon links in `docs/index.html` and `docs/what-thread-asks-you.html`.
- `scripts/lib/icon-mark.mjs` — MODIFY `markSVG` with the small variant from
  `drawing('swallow','linen',16)` in `mockup.html`. Keep the single 10-unit
  sweep, wider cuts and no eye. Use that drawing even though the source PNG
  is 48 px.
- `scripts/build-icons.mjs` — MODIFY `VARIANTS` and `TARGETS` to use that
  variant on opaque linen for the favicon. Keep 512 CSS px downsampling and
  the existing CLI. Document copying the validated Expo PNG to the website.
  A scratch `--out` run must never update the site implicitly.
- `assets/favicon.png` — MODIFY using the 48² opaque output.
- `docs/favicon.png` — MODIFY as a byte copy of the verified Expo favicon.
- `src/whatsNew/index.ts` — MODIFY `RELEASES` at integration using the actual
  next tag agreed with the orchestrator. Add one line such as “Look for the
  swallow carrying a blue thread on your home screen.” Merge into a shared
  release entry if needed. No placeholder tag.

### Verify and finish

Stop inspecting once the two favicon callers and newest release tag are known.
Use `node scripts/build-icons.mjs --out .local/icon-s03` with an empty existing
folder. Recheck every dimension and layer from S01. Confirm the first slice's
artwork is unchanged, compare both tab files at 16 and 48 px in Chromium and
verify the small tail and thread. Run
`npx vitest run test/appIcon.test.ts test/brand.test.ts test/whatsNew.test.ts`
and the full gate. Story 4 needs matching small artwork. Story 5 needs a
valid newest-first note. Roll back S03 as a unit including the release line
before publication. A shipped rollback requires a new forward release.

**Coordinator integration check for stories 1–5.** Rebuild native artifacts,
since Metro cannot replace icons. Use the existing APK workflows for the
candidate branch and a clean synthetic emulator, never the owner's release
installation. Compare the launchers, tint where supported, and a cold start
against A on linen at a narrow phone and tablet width with reduced motion.
The blue loop, tail and wing tips should remain clear, the first screen should
meet the existing weave without a flash, and the dev badge should stay visible
in colour. Use an emulator upgrade over synthetic data to check the note and
reading position. Record counts, supported modes and gaps in `PROGRESS.md`.
Reject a clipped or ambiguous icon. Verify CI and the reviewed PR head under
the live queue contract before shipping.

# Execute What's new popup

Grade: C2. It's a UI direction decision (the owner chose a centred card on 2026-12-21). It touches 7 files in two layers (the UI shell and the release notes), in 2 slices. There is no protected mechanism: no event-log schema change, no migration, no notifications, no backup crypto. The existing `meta` key `whats_new_seen` is reused, so nothing new is stored.

Issue: #93. Approved by the owner 2026-12-21; open decisions: none.

## Requirements

1. As a reader who has just updated, when I first open the app and today's reading has loaded, I want a centred card listing what changed, so that I learn about new things without going to Settings.
2. As a reader who skipped several updates, I want every release I haven't seen, newest first, so that I miss nothing.
3. As a reader, I want Close, hardware Back or a tap outside the card to dismiss it and mark it seen, so that it never comes back for those releases.
4. As a new reader, I want no card after first-run setup, so that my first reading isn't interrupted. Onboarding already sets the marker in `src/onboarding/initialise.ts`.
5. As a reader who already marked updates as read in Settings › What's new, I want no card for those releases, since one marker serves both places.
6. As a reader, I want the card to wait until the launch weave has finished and the reading is ready. It never shows over the launch weave, a load error or the restored-data lock (`RestoredLock`).
7. As a TalkBack user, I want focus to move to the card's title when it opens, and Back to close it, with the card announced as a modal.
8. As a reader with reduce motion on, I want the card to appear without animation. Otherwise it fades in using the app's motion settings.
9. As a reader at large text sizes or on a small phone, I want the card to scroll rather than clip.
10. As a Night light reader, I want the card in the current reading light's palette, with readable contrast.
11. As a reader restoring an older backup, I see the releases newer than the restored data's own marker after the restart. The marker travels in `meta`, so this is expected and harmless.

Edge cases: no unread releases means no card. A marker older than the bundled list, or an unknown one, shows the newest note only (`unseenReleases` already does this). The 4 AM day boundary doesn't matter: the card is decided once per launch. Translation switches and offline use don't apply, since the notes are bundled.

**Testing decisions:**
- The selection logic is `unseenReleases`, which `test/whatsNew.test.ts` already covers. Add no new pure logic beyond a tiny `launchReleases` wrapper, if one is needed.
- Behaviour that only exists in components is pinned with source contracts in `test/ui-contracts.test.ts`, the existing pattern: `<WhatsNewPopup` is in `EditionRoot`; Flow calls `onLaunched` from `dismissLaunch`; the popup's close writes `WHATS_NEW_SEEN_KEY` exactly once; `accessibilityViewIsModal`; `onRequestClose`.
- Palette: add the new file to `test/appearancePalette.test.ts`'s list so it has no fixed colour tokens except the scrim.
- Voice: add the file to `docs/brand-voice-inventory.json` as `operation-consent-error`.
- Only a device can show the look, the timing after the launch weave, TalkBack focus and large text. Check on the emulator (AVD `edition`) with synthetic data.

## Protocol

Use one fresh session per slice. Read only `AGENTS.md`, this protocol, the slice, `git status --short`, `git log --oneline -5` and the files the slice names. Append one bounded `PROGRESS.md` entry, return at most 150 tokens, and stop.

Budgets: at most about 8 files per slice and at most 3 shared hotspots. Inspect narrowly: search for symbols, read line ranges, and show quiet test output.

## Standing decisions

- Branch and PR policy: build on `feat/whats-new-popup` from `main`, in its own worktree. Standing authority (AGENTS.md → Orchestration) covers commit, push, PR, merge and tag once this plan is queued.
- Hard rules: `events` is append-only and migrations are additive-only; `Math.random()` is not allowed. This plan needs neither a migration nor new events. A slice that seems to need one stops and re-plans.
- Unverifiable steps: record a gap; never claim a pass.
- `MoreSection.tsx`'s Settings history is unchanged: its contract (`meta.set(db, WHATS_NEW_SEEN_KEY` exactly once in MoreSection) still holds.

## Slices

Run in order: S01 → S02.

## S01 — The popup after an update

Depends: none. Worker: slice-builder.

Outcome: after an update, the first launch shows the centred What's new card over Read once the reading has loaded. Any close marks it seen, and it never shows for a new reader.
Demo: set `meta.whats_new_seen` to an older release id on the emulator's dev app → cold start → the launch weave finishes → the card lists the newer releases → Back → cold start again → no card. Settings › What's new shows "You're up to date."
Safety/recovery: there are no user-data writes besides the existing marker. If the card throws, it must not take Read down: wrap it in the existing `ErrorBoundary` (`src/errors/ErrorBoundary.tsx`) so a fault hides the card.

Current surface (Phase 4 extract):

| Aspect | Value |
|---|---|
| Ground and text | `useAppearance().palette`: `paper`, `ink`, `muted`, `rule`, `accent`, `onAccent` |
| Backdrop | `tokens.color.scrim` (the only fixed token allowed by `appearancePalette.test.ts`) |
| Card | radius `tokens.radius.panel` (12), padding `tokens.space[6]` (24), maxWidth 420, maxHeight about 72% of the window |
| Title | `tokens.font.scriptureDisplay`, 26/32, `ink`, accessibilityRole header |
| Release id | `tokens.font.mono`, 12, `muted` (as in `WhatsNewHistory`) |
| Lines | `tokens.font.display`, 15/22, `ink`, a "·" or bullet prefix as in `ReleaseNote` |
| Button | `ActionButton` label "Close", variant primary, full width |
| Motion | `Modal animationType={reduced ? 'none' : 'fade'}`, with `reduced` from `useMotion()` (pattern: `src/knot/Knot.tsx:154`) |

### Files

- `src/ui/WhatsNewPopup.tsx` — NEW. `export function WhatsNewPopup({ releases, onClose }: { releases: readonly Release[]; onClose: () => void })`. It renders nothing when `releases.length === 0`. It renders a `<Modal visible transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose} onShow={focus title}>` holding:
  - a full-screen `Pressable` scrim (`accessibilityLabel="Close what's new"`, `onPress={onClose}`);
  - a centred card `View` with `accessibilityViewIsModal`;
  - a `ScrollView` holding the title "What's new", a rule, one block per release (id, then its lines), then `<ActionButton label="Close" onPress={onClose} />`.

  Colours come only from the appearance palette plus `tokens.color.scrim`. Reuse `focusOn` from `src/ui/Page.tsx` for the title focus.
- `src/ui/EditionRoot.tsx` — MODIFY.
  - In `EditionRoot`, add a snapshot: `const [whatsNew, setWhatsNew] = useState(() => unseenReleases(RELEASES, meta.get(db, WHATS_NEW_SEEN_KEY)))`, taken once per mount; and `const [launched, setLaunched] = useState(false)`.
  - Add `closeWhatsNew`: `const latest = latestReleaseId(RELEASES); if (latest) meta.set(db, WHATS_NEW_SEEN_KEY, latest); setWhatsNew([])`.
  - Pass `onLaunched={() => setLaunched(true)}` through `EditionShell` to `<Flow>`.
  - In `EditionShell`, after `<Knot …/>`, render `{launched && session.status === 'ready' && <ErrorBoundary><WhatsNewPopup releases={whatsNew} onClose={closeWhatsNew} /></ErrorBoundary>}`. Read `session.status` from `useSession()`, which EditionRoot already calls.
  - The `nav.locked` early return already keeps it off the restored-data lock.
  - Import `meta` from where Flow and MoreSection import it.
- `src/flow/Flow.tsx` — MODIFY (hotspot). Add the optional prop `onLaunched?: () => void` to `FlowProps`. In `dismissLaunch`, call `onLaunched?.()` after `setShowLaunch(false)`, using a ref so `dismissLaunch`'s identity stays stable. Nothing else changes, and Read still renders no update UI.
- `test/ui-contracts.test.ts` — MODIFY.
  - Rename the test "Read no longer shows updates" (around line 885) to say updates show as a popup, not inside Read's flow. Keep its `not.toMatch(/<WhatsNewCard…/)` on Flow.
  - Add a contract: `EditionRoot.tsx` matches `<WhatsNewPopup` and `unseenReleases(RELEASES, meta.get(db, WHATS_NEW_SEEN_KEY))`, and has exactly one `meta.set(db, WHATS_NEW_SEEN_KEY`.
  - Add a contract: `Flow.tsx` matches `onLaunched` inside `dismissLaunch`.
  - Add a contract: `WhatsNewPopup.tsx` matches `accessibilityViewIsModal`, `onRequestClose={onClose}` and `reduced ? 'none'`.
  - Leave the `RETIRED` entry for `WhatsNewCard` as it is.
- `test/appearancePalette.test.ts` — MODIFY. Add `'src/ui/WhatsNewPopup.tsx'` to the palette-following list, with a comment for whats-new-popup S01.
- `docs/brand-voice-inventory.json` — MODIFY. Add `"src/ui/WhatsNewPopup.tsx": ["operation-consent-error"]`.

### Tests

- `test/ui-contracts.test.ts`: the contracts above.
- `test/whatsNew.test.ts`: unchanged. It already proves selection, covering the skipped-updates, no-marker and unknown-marker cases.
- `test/initialise.test.ts`: unchanged. It proves a new reader starts with the marker at the latest release, so no card shows (story 4).

### Stop inspecting when

- `dismissLaunch`, `EditionShell`'s props and the `Knot` mount are found, along with the closest contracts (around `ui-contracts.test.ts` lines 885 and 1412).

### Verify

- `npx vitest run test/ui-contracts.test.ts test/appearancePalette.test.ts test/brand-voice.test.ts test/whatsNew.test.ts`
- `npm test` and `npm run typecheck` (the gate)

### Done when

- The gate is green, and stories 1–10 are satisfied in code. Stories 1, 6, 7, 8 and 9 still need the S02 device check.
- Rollback: revert the S01 commit. The marker key is unchanged, so no data needs undoing.

## S02 — Release note and emulator check

Depends: S01. Worker: inline (the orchestrator, which holds the emulator).

Outcome: the release that ships this has its own What's new entry, so the first popup announces itself. The look and the timing are checked on the emulator.
Demo: the emulator's dev app with synthetic data (as below).

### Files

- `src/whatsNew/index.ts` — MODIFY. Add the release's entry at the top, with 1–3 lines of at most 120 characters each (AGENTS.md). Draft: "After an update, what changed now appears once when you open the app; every note stays in Settings › What's new."
- `docs/plans/whats-new-popup/PROGRESS.md` and `plan.html` (card state); `docs/plans/README.md`, `STATUS.md` and `JOURNAL.md`, per AGENTS.md wrap-up.

### Emulator look

No protected mechanism is involved, so there's no itemised walkthrough (AGENTS.md verification policy). On the emulator (AVD `edition`, dev app, synthetic data, with `meta.whats_new_seen` set to an older release), compare the card against `mockup.html` in Day and in Night, at a narrow phone width with reduce motion on. Record what was seen, and any gap, in PROGRESS.md.

### Verify

- `npm test` and `npm run typecheck`. `test/whatsNew.test.ts` checks the new entry's format.

### Done when

- The emulator results are recorded and the gate is green.
- Rollback: revert the S02 commit (the note only).

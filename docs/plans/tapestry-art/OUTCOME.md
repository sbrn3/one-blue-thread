# tapestry-art: outcome

Approved 2026-12-21 (C4). Built 2026-12-21 → 2026-12-27 on `feat/tapestry`, S01–S14, from the approved plan (5215178) through d3673c0 (merge of main at a2a31bc, v0.14.7). Shipped in **v0.14.8**.

## What shipped
- Each book becomes a woven tapestry: one band per sealed chapter, rebuilt from past seals. Read shows a fixed engraving of the same landscape; the journal shows it in full woven colour after sealing.
- Two bespoke scenes (James, Ecclesiastes) with 45 curated verse details over 17 chapters; nine shared landscapes and a word map (`pictureWords.ts`) for the other 64 books.
- Long books split into panels of at most twenty chapters. The hour of the seal sets the dye (dawn, day, dusk, night). Rereading adds depth only over the part read again.
- Days away weave as undyed linen with exact dates, and colour recovers gradually on return.
- After a seal, an optional "Weave a verse in?" sheet offers the details that fit. A choice saves as its own `tapestry_pick` event (no schema change), can be replaced or cleared that reading day, and survives a failed save with retry. Placement keeps saved details fixed and, between equally good sites, leaves room for later chapters.
- Library › Tapestries ("My tapestries"): every finished piece, books by latest seal, a book's panels in order; an enlarged page with dates, verses and replay. Replay with pause and resume; reduce motion shows the finished cloth.
- Drawn with React Native Skia (new dev client). Nothing is persisted but events: thumbnails and placements live in bounded in-memory caches. Backups carry the picks.

## Evidence
- Gate at d3673c0 plus the release docs: `npm test` 1805 passed, 2 todo (91 files); `npm run typecheck` clean (2026-12-27).
- `test/tapestryJourney.test.ts`: legacy v14 history, 18–21 seals over James, Ecclesiastes and Jonah, 11 pick actions, failed save and retry, 4 AM writer-clock race, encrypted export and restore including a failed restore. One todo (early hold release; a device check that passed).
- Plate verdicts (`plate-verdicts.json`, S02–S13, judged at 5a7ee85): **209 plates, 201 PASS, 8 ACCEPTED**, none failing or pending (e09-v12, e11-v1, j-many, panel-fin, panel-next, panel-twenty, screen-open, proposal-panels). Comparisons were against the frozen plan plates only.
- Device checklist on the emulator (`.device/s14/device.md`, `recheck.md`, `memory*.md`): seal once, early release, rehearsal and replay write nothing; choose, replace, clear across background and relaunch; 4 AM refusal and stale-sheet close; airplane mode; legacy NULL ranges untouched; reduce motion; Skia thumbnail rows with bounded memory (lib-long NatAlloc plateau 541 → 558 MB over 16 cycles).
- Independent review and re-review (`.device/s14/review.md`, `re-review.md`): one HIGH (pick replay cost) and all MEDIUM/LOW findings fixed.
- Owner (2026-12-27): both plan judgements **yes** (landscape recognisable in the finished hanging; a quiet week away reads well and they still like the piece).

## Accepted departures (32, all accepted by the owner on the review page)
Long books: thin 1/20 next-panel band with the shared river; a full Psalms panel keeps its chapter pictures; a short last panel fills its frame; titles read "Psalms 21–40", panels in the plate's order.
Read and journal: no separate "Reading journal" bar; Hold to seal stays; headnote / Learn / Read again rows only after the seal; replay before sealing; long titles wrap.
Replay and accessibility: no replay with Reduce motion; "Pause / Resume the weaving" with Stop only while paused; the gold glint on every replay step; with linen patches TalkBack enlarges a piece from "My tapestries".
James: 3:7 songbird may sit before the small cypress (excludes 3:12); 4:13 city at the waterline with no second site; 1:11–12 flowers checked bloom by bloom, crown one unit high; 5:2 moths ~7% higher when the city is chosen.
Ecclesiastes: 12:5 opens only the blossom; 2:5, 3:5, 6:12 stand in the river as plated; 3:1 leaves drift with no branch; 5:9, 6:9, 7:6, 7:19, 8:16 lie over cypresses; 7:19 houses by the water on the ridge; 8:1 light placed as air; all seven e-many picks fit (four reservations relaxed); 9:12 fish downstream (room for 11:1); 11:1 long streamers in the lower bend; 12:4 bird on the real branch; the flight pose can't be reached yet (kept, tested); after 12:5 on a reread, 12:4 isn't offered.
Elsewhere: shared scenes never offer pen and flask, grapes on the vineyard, songbird/olive on round canopies, or ships off open water; the enlarged piece is a Library page with Back; an earlier pick can use up a later chapter's place.

## Skipped, and why
The owner skipped the 10 phone checks (speed, smoothness, TalkBack, large text) on 2026-12-27 and chose to release, using the app normally as the speed check. The emulator ran on a slow PC (0.5–1.6 GB free), so its timings are pessimistic but unconfirmed on a phone. The TalkBack reading order is to be checked on the emulator by the orchestrator instead (result added to PROGRESS.md).

## Follow-ups
Speed and smoothness (emulator, one sample each; skipped by owner, watch in use):
- First thumbnail in Library › Tapestries ≈ 6 s; enlarged Ecclesiastes cloth ≈ 2.5 s after the page; seal → verse sheet ≈ 6 s.
- Replay jerky (84–88% janky frames); 0.1–0.5 s blank rows on fast flings; a first-open pause while a panel's picks are replayed after launch; a 1–2 s freeze, taps ignored, as the launch Read engraving first draws.

Other open items:
- TalkBack reading order on the journal, verse sheet and My tapestries: emulator check pending (orchestrator). Large text not checked on a phone.
- Failed pick and retry checked only in `tapestryJourney` (no device fault injection); real-phone draw time and tablet width unmeasured.
- Offer-sheet thumbnails stay PNG data URIs (five, low churn); if the sheet shows memory growth in use, move them to Skia rows like Library.
- No shared scene has a level ledge, so pen and flask are never offered; Jude's book end offers nothing (expected; autumn is omitted). Both need new scene art to change.
- The flight pose is unreachable by any legal history today.
- Later editions: more bespoke New Testament landscapes, in batches of about five (plan.html).

## Release
What's new (v0.14.8):
- "Each book you read now becomes a woven tapestry: a band for each chapter, plain linen for days away."
- "After you seal, you can choose a verse picture to weave in, or skip it."
- "See your finished pieces in Library › Tapestries."

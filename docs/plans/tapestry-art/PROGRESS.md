# The reading tapestry · implementation log

Approved by the owner on 21 December 2026. Implementation has yet to start. File counts are estimates.

S01 done | files 7 | focused 87/87 | suite 1229 passed, 1 todo | types clean | gap device render, TalkBack, large text and screen-journal/j-half compare unverified (checked with S02 on the dev client) | Canon object instead of bare fn; field chapterTotal (ui-contracts bans chapterCount in DismissalZone)

S02 done | files 10 | focused 123/123 | suite 1277 passed after merging main | types clean | device: Skia 2.6.2 dev client (CI run 50699032030) on AVD edition; James 1 Read engraving registers with j01-ink in Day and Night; after sealing James 1 the journal tapestry draws band 1 (field, water, wheat) under bare warp with border and fringe, matching j-start and the base of j-complete; drawn within ~6 s of the seal on the x86 emulator, no ANR from the app (an earlier emulator-wide hang cleared after a reboot) | gap artwork-off and non-James journal not seen on device; tablet width and real-phone draw time unmeasured; S01 journal summary seen ('James 1:1–27', '1 of 5 chapters woven'); sealed/count row deferred; dawn dyes until S06

S03 done | files 7 | focused 59/59 | suite 1299 passed, 1 todo | types clean | device: AVD edition (software GPU after the host-GPU display froze twice); Ecclesiastes 1 Read ink registers with e01-ink in Night (crescent and rays, phase arc, mirrored almond boughs, cypresses, river); sealing it draws the journal cloth's first band (river water, meadow flowers) under bare warp with border and fringe, matching the base of e-complete, 'Ecclesiastes tapestry, 1 of 12 chapters woven'; an old dev client without Skia logged a dev-mode red box but the journal carried on without cloth, so the fallback holds | gap Day light, chapters 6 and 12, all-12 hanging, split sitting, artwork off, real-phone draw time and tablet width not seen on device; night dyes until S06; verse bloom S11; terrace and meadow S07; flow line has no samples where the study outline pinches near y 235–245
S04 done | files 9 | focused 81/81 | suite 1321 passed, 1 todo | types clean | device: AVD edition (software GPU), Night; Read windows show the family scenery: Amos 3 river bank and bend, Jonah 2 sea with sailboats, Ruth 2 fields with sun, temple and wheat, Obadiah 1 crags, sun, birds and pines; sealing Obadiah weaves the whole hanging in one chapter (peaks in dawn dyes, border, fringe, 'Obadiah tapestry, 1 of 1 chapter woven') | gap Amos 3's window crops the cypress tops with no sky, less composed than the valley windows — review at S14; panels over 20 chapters keep the old cloth until S05; dawn dyes until S06; real-phone draw time unmeasured | later: desert seen on device (Nahum 2: palms, dunes, sun)
S05 done | files 8 | focused 95/95 | suite 1330 passed, 1 todo (twice, after one unreproduced failure the builder saw; heavy canon tests now have 60 s limits) | types clean | device (checker, AVD edition): Genesis 20 journal 'Chapters 1–20: 1 of 20 woven'; Genesis 21 next day a fresh bare panel with its first band at the bottom, 'chapters 21–40', matching panel-next; Psalm 150 'Chapters 141–150: 1 of 10 woven', its band at the top of the panel; Philemon weaves a whole garden hanging, '1 of 1 chapter woven'; Psalm 23 and Revelation 22 landmarks framed; no crash or freeze | gap Jude 1, Proverbs 3, Galatians 2, Philippians 2 (new families), Psalm 119 and Amos 3's sky not reached; the 10-chapter panel is drawn at full panel height, not shorter (spec asks for a consistent aspect); after sealing Philemon, which finishes the book, 'Hold to seal' stayed visible instead of 'Sealed · day N' — the seal row is untouched by this branch, so check on main; seal-to-journal about 60 s on the software-GPU emulator; Revelation 21–22 panel 426 draws (two-landmark allowance)
S06 done | files 9 | focused 209/209 | suite 1349 passed, 1 todo (twice) | types clean | device (checker, AVD edition): James 2–5 sealed on successive days at 6:14 am, 12:14 pm, 6:33 pm and 10:03 pm weave distinct dawn, day, dusk and night bands whose colour layout matches j-mixed; date lines carry the sealed time; a 1:36 am seal names the previous logical day ('Saturday · 2 January · 1:36 am') and weaves night-dyed; a night band keeps its dye after switching Night to Day and restarting; seal-to-cloth 6–25 s, no freeze | gap crescent, butterflies and boat of j-mixed not drawn (night keeps the sun disc by design; verse details later); James hanging not re-checked after restart; cache is keyed by full per-verse coverage and light, so no explicit clear on restore; 'Hold to seal' stayed visible after the 1:36 am seal until a restart (second sighting after Philemon) — under investigation
S07 done | files 7 | focused 48/48 | suite 1375 passed, 1 todo | types clean | device (checker, AVD edition, Ecclesiastes Option A): book switch (1peter 1 2027-01-02 to Ecclesiastes 2 2027-01-03) leaves no gap; 3-day gap (Ecclesiastes 3 on 2027-01-07) weaves 3 contour-following flax picks in band 2 with right-side bough intact via ClipOp.Difference and pale returning band 3; tap opens '3 days away · 4–6 January' / 'UNDYED LINEN' / 'Hide the dates' with transparent outline, Hide restores caption; Ecclesiastes 4 (2027-01-17) merges 3- and 9-day targets and discloses both counts; no crash/redbox, >4 s render | gap James 10–15 Dec coast linen not checked on device; visual 7-pick cap for 9-day gap not screenshotted; open-warp live view, tablet width, TalkBack, 1-day/35-day gap and family books unverified

S04 planned | files 7 | focused pending | suite pending | types pending | gap awaiting implementation

S05 planned | files 6 | focused pending | suite pending | types pending | gap awaiting implementation

S06 planned | files 5 | focused pending | suite pending | types pending | gap awaiting implementation

S08 planned | files 6 | focused pending | suite pending | types pending | gap awaiting implementation

S09 planned | files 8 | focused pending | suite pending | types pending | gap awaiting implementation

S10 planned | files 5 | focused pending | suite pending | types pending | gap awaiting implementation

S11 planned | files 4 | focused pending | suite pending | types pending | gap awaiting implementation

S12 planned | files 4 | focused pending | suite pending | types pending | gap awaiting implementation

S13 planned | files 8 | focused pending | suite pending | types pending | gap awaiting implementation

S14 planned | files 5 | focused pending | suite pending | types pending | gap awaiting implementation

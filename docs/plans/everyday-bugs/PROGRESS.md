# Everyday bugs (#138, #139, #140, #156, #157, #162) progress

Format: `SNN status | files N | focused result | suite result | types result | gap …`

Queue fit (2026-12-29): re-checked against origin/main `453cab3` (`v0.14.19`); all 17 post-`canonical-names` target paths verified present.

S01 done | files 5 | focused 4/4 (307 passed, 1 todo) | suite 102/102 (2283 passed, 2 todo) | types clean | gap none (not yet device-tested) | turns used: 11 (approx)
S02 done | files 4 | focused 5/5 (351 passed, 1 todo) | suite 102/102 (2289 passed, 2 todo) | types clean | gap none (not yet device-tested) | turns used: 9 (approx)
S03 done | files 4 | focused 4/4 (381 passed, 1 todo) | suite 102/102 (2291 passed, 2 todo) | types clean | gap #157 raised from 0.76 to 0.85 (`b941855`) after 360×740 dp emulator check | turns used: 11 (approx)
S04 done | files 7 | focused 4/4 (282 passed, 1 todo) | suite 102/102 (2297 passed, 2 todo) | types clean | gap C7 owner phone check pending (emulator 5/5 PASS) | turns used: 11 (approx)

Emulator check (AVD `edition`, `com.sngugi.thread.dev`, synthetic data only, 2026-12-29):
- `#139` PASS: Reading history headnote Back/Cancel discard prompt (`Keep editing` keeps draft; `Discard` exits).
- `#140` PASS: Resuming unfinished `1peter` ch 3 showed `verses 1–22 · day 12 in 1 Peter` with no duplicate `book_start`.
- `#156` PASS: Library search dismissed soft keyboard (`mInputShown=false`) on tapping `"Where you are reading"`.
- `#157` PASS (recheck on `b941855`, `OPTIONS_MAX = 0.85`): on `360×740 dp` (`font_scale 1.0`, gesture nav), all 4 rows fit on initial open with no scroll (`Reduce motion` caption 118 px / ~39 dp above gesture pill); `font_scale 2.0` scrolled cleanly (~38 dp above pill).
- `#162` PASS: 10 fps Back recording opened directly on `Acts 15:2` low with zero stale raised frames (TalkBack on stayed on `Acts 15:1` raised).
- `C7` owner phone check: pending.

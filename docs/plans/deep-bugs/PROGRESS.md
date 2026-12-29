# Deep bugs (#122, #125, #148) progress

Format: `SNN status | files N | focused result | suite result | types result | gap …`

S01 done | files 5 | focused 261 passed / 1 todo | suite 102 files / 2268 passed / 2 todo | types clean | gap proofreader CLEAR; emulator config-change smoke deferred to shared S03/S04 boot (S04 checklist #1-#3)
S02 done | files 3 | focused 88 passed | suite 102 files / 2276 passed / 2 todo | types clean | gap proofreader CLEAR (1 LOW: assert fake.channels on cold-launch rearm); emulator Force-stop smoke deferred to shared S03/S04 boot (S04 checklist #4-#8)
S03 done | files 7 | focused 364 passed / 1 todo | suite 102 files / 2279 passed / 2 todo | types clean | gap warm med onCommit->firstFrame 464->375ms (-19.2%, spread 132->23ms; cold 626->526ms, -16.0%; beginHeld 489->400.5ms), 0 Davey / 0 skips / 0 origin flashes; db.tx 14-23.5ms < 50ms -> skipped PRAGMA synchronous=NORMAL; remaining ~246ms on software AVD is deliberate 4-rAF anti-flash handshake (afterFirstFrame 144.5ms + PageSlide fresh/heldStart 101.5ms); proofreader CLEAR (LOW pin tightened); S04 #9 to recheck verse offer on continuous fixture
S04 planned | files 0 | focused pending | suite pending | types pending | gap approved 2026-12-29; queued on #84 after housekeeping, canonical-names, project-kit-sync

Path mapping after `canonical-names` (PR #171): `src/flow/Flow.tsx` -> `src/read/Read.tsx`, `src/flow/ScriptureZone.tsx` -> `src/read/ScriptureZone.tsx`, `src/flow/ArrivalZone.tsx` -> `src/read/ArrivalZone.tsx`, `test/ui-contracts.test.ts` -> `test/uiContracts.test.ts`, `test/brand-voice.test.ts` -> `test/brandVoice.test.ts`.

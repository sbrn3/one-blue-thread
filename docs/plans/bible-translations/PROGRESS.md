# Bible Translations — Progress

Plan: `docs/plans/bible-translations/plan.html` · Recipe: `docs/plans/bible-translations/exec.md` · Branch: `feat/bible-translations`

Queue fit (2026-12-29): re-checked against `origin/main` `fbc5397` (post-`canonical-names`, post-`deep-bugs`, post-`everyday-bugs`); all target paths verified present.

- S01 done | files 4 | focused 17/17 pass (bibleProxy 12, boundaries 5) | suite deferred to Foreman | types clean | gap none | turns used: 4 (approx)
- S02 done | files 12 | focused 66/66 pass (text 29, translationService 13, lookahead 12, boundaries 5, dbHandle 7) | suite — | types clean (minimal nlt entries added in TranslationSection & KeyGuide) | gap none | turns used: 10 (approx)
- S03 done | files 7 | focused 388/388 pass+1todo (uiContracts 266+1todo, appearancePalette 116, brandVoice 2, boundaries 5) | suite — | types clean | gap none | turns used: 10 (approx)
- S04 done | files 9 | focused 403/403 pass+1todo (initialise 12, uiContracts 269+1todo, appearancePalette 116, brandVoice 2, boundaries 5) | suite 104/104 (2335 passed | 2 todo; flight+tapestryGaps 80/80 solo) | types clean | gap none | turns used: 14 (approx)
- S05 waiting on owner deploy (T6/T7) | files 3 | focused 391/391 pass+1todo (after 804addb Library refresh fix) | suite — | types clean | gap owner Worker deploy (proxy/api-bible-worker) + live smoke test + What's new entry

Emulator check (AVD `edition`, `com.sngugi.thread.dev`, synthetic data only, 2026-12-29):
- `#1` Onboarding (`FirstReadingScreen`): PASS (`Try Psalm 23` instant offline WEB; WEB/NIV/NLT sheet + ESV Settings note; opened Acts 1 cleanly).
- `#2` Settings › Bible translation (Day + Night): PASS (1-tap NIV/NLT/WEB/ESV cards, Offline availability box, honest proxy-unconfigured note, collapsible personal API.Bible key + ESV KeyGuide).
- `#3` Library › Book page (Day + Night, rechecked on `804addb`): PASS (`3 of 28 chapters ready offline in NIV` + dots on tiles 1–3; switching NIV→WEB in Read updated already-mounted `Library › Acts` immediately to `28 chapters · WEB` with no count or dots).
- `#4` Offline fallback (Day + Night): PASS (`WEB` badge + `"Showing WEB — NIV unavailable right now"` on uncached Acts 1 without blocking reading).

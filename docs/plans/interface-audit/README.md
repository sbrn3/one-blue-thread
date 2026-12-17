# Interface study

Open [mockup.html](mockup.html) in a browser. No server, installation, network or app connection is needed. Keep prototype.css, prototype.js and the repository's bundled assets/fonts alongside it in their current relative locations.

This is a reviewable design study with three alternative navigation structures and 57 named prototype views, not a replacement app or a final approved specification. Rare surfaces use synthetic or abbreviated content and simulated native dialogs. The full native feature set is mapped in [audit.md](audit.md), including proposed moves and removals.

## A useful first pass

1. Choose A, B or C at the top. Enter both reading and memory in each structure.
2. In Memory, start a review. Recall, Show answer, then Again. Review the other cards. The prototype shows a learning wait instead of claiming everything is done. Advance its clock with the control outside the phone; the failed card returns. Undo and exit/resume also work.
3. Try a verse → study → passage range → Start learning or Save for later. Finish reading, write a headnote, choose verses, and go back; the draft is retained.
4. Use “Test a state” for an empty library, no reviews due, a backlog, return after absence, book completion, unavailable answer text, reading error, offline fallback, or long passage. Turn on enlarged text to compare reflow.

The study uses sessionStorage only for its synthetic progress. Reset clears it. Prototype passphrase and API-key input values are excluded from saved session state; use fake values only. No clipboard, file/share dialog, real permission, publisher API, message or app data is accessed. Those actions show simulated outcomes.

## Decisions this study supports

- Which navigation structure feels clear for two equally central practices?
- Does the one-card review loop feel familiar enough for an Anki user?
- Which secondary features deserve a home, and which should be retired or optional?
- Where should the cloth and thread remain visually prominent?

An exact scheduler, persisted review/undo schema, migration and implementation slices remain to be designed after the direction is chosen. The four rating labels must correspond to four meaningful outcomes; the existing three-grade Leitner model cannot merely be relabelled. No Anki import, sync or scheduler compatibility is promised.

## Evidence and verification

[audit.md](audit.md) separates source-confirmed problems, design judgments and outstanding native checks. [source-inventory.json](source-inventory.json) inventories all 67 app TSX files, including complete local StyleSheets and labelled JSX elements. Regenerate from the repository root:

```powershell
node docs/plans/interface-audit/inventory.cjs
```

[verify.cjs](verify.cjs) runs browser checks using this workstation's already-installed Playwright runtime and Chromium. It does not add a repository dependency. See [PROGRESS.md](PROGRESS.md) for actual results. Browser screenshots in `.device/interface-study-*.png` contain synthetic data only and are gitignored.

The app itself has not been modified. Native gesture quality, safe areas, TalkBack, large OS text, notifications, scheduler behavior, real exports/restores, licensed keys and the historical launch issue are not certified by this study.

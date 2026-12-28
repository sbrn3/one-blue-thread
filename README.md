# One Blue Thread

_A quiet place to read Scripture._

One Blue Thread helps one reader arrive, read, remember, and return. Scripture
is the voice: the app writes no devotionals, summaries, or takeaways of its own;
one flow, no feed, and no streak to defend. See [`docs/BRAND.md`](docs/BRAND.md)
for the origin of the name and the product's editorial rule.

It is a free, open-source **Bible reading app for Android**. The World English
Bible is bundled, so it works fully offline; memory passages come back as cloze
cards, scheduled on the phone by FSRS; and there is no account, no feed, no ads, and no
telemetry. The network is used only for a licensed translation (NIV or ESV) you
add your own free key for, and for links you choose to open.

**[Try the demo →](https://sbrn3.github.io/one-blue-thread/)**
a browser preview of the daily flow — scripture with study notes, the seal, the
weave, headnotes, and the book end.
Nothing to install.

**[Get the app →](https://github.com/sbrn3/one-blue-thread/releases/latest)**
download `one-blue-thread.apk`, allow "install unknown apps," done. Android, free,
no account, no telemetry.

## First run

First run is three pages: a title page, a book, and a chapter to start from.
Choose them and the first reading opens. It asks for no permission and no
account. A reminder, a sitting length, a licensed translation and backups are
all optional, and all live in Settings.

After that it's the same each day: open Read, read, then hold to seal. Memory
reviews and prayer points wait in their own tabs. Miss a day and nothing happens: no streak, no
catch-up. The only irreversible thing in the app is a deliberate, held-down
reset that starts you over from scratch.

## What's in it

- **Four tabs: Read · Memory · Pray · Library.** Each keeps its place when you
  switch away and come back. Settings opens from the gear in each tab's header.
- **Read.** Today's sitting opens under an engraved opening, back at the line
  you left: the Scripture itself, then the seal, the weave, and the Reading
  journal. Choose how much to read each day in Settings → Sitting length:
  short, standard, long or the whole chapter.
- **Scripture as the voice.** One paragraph per verse. Tap a verse and its
  study note opens over the page, following you as you read (Library chapters
  have the same notes), with Add to Memory, a bookmark or a note of your own.
  Small marks show which verses have a note, and **Aa** opens **Reading
  options** (text size, light, note marks, dictionary words, artwork and reduce
  motion). A tinted word opens the Bible dictionary. Book introductions and the
  full dictionary, with search, are offline.
- **Memory.** Passages you choose to learn come back as cloze cards: a few key
  words hidden, then most, then all of it. Reveal the answer, then rate it
  **Again · Hard · Good · Easy**. FSRS schedules each card on the phone,
  offline. Learning steps come back within minutes. Due reviews are never
  capped. Undo takes back the last rating, and a card can be paused,
  buried until tomorrow or reviewed early.
- **Pray.** One-line prayer points, each with a timing: every morning, for a
  while, up to a date, or monthly. Today's points come first; All and Past
  lists hold the rest. Prayer points are in backups and erased by the full
  reset.
- **Library.** Every book as an illustrated cloth cover, its chapters and
  readings, search, your bookmarks, verse notes and headnotes, and the study
  library.
- **The seal.** Hold to seal the day along the fell line; two taps work too.
- **The weave.** Each book is a bolt of cloth: one warp thread per chapter,
  one weft pass per day read, and gaps that stay visible without counting
  against you.
- **Headnotes and contents.** After you seal, you may keep one line about
  the day in your own words — a headnote, optional and editable. Each book's
  headnotes read back as its contents page: at "You finished" and, for every
  reading of every book, in the Library, alongside its overview.
- **Book bookends.** A book's first sitting and its finish link to
  BibleProject's video overview of it (opened in the browser, never embedded).
- **The book end.** When you finish a book, Read asks what to read next, with
  up to four quick picks and their reasons, and waits until you choose.
- **Settings** (the gear). A full-screen index, each row a page with Back:
  reading appearance (text size, light, artwork and motion — also under **Aa**
  in Read), Bible
  translation (WEB bundled; NIV or ESV with your own key, with a short guide),
  Reminder (a time you set; it fires only if you haven't read), Sitting
  length, Seal gesture, Safekeeping (backups and on-device recovery
  snapshots), Erase and start over (hold to unravel), What's new, Sources and
  licences, Origin story, and Support.
- **What's new.** After an update, a card lists what changed, once. Every
  release note stays in Settings → What's new.
- **Moving to the illustrated edition.** The first launch of this version
  saves a recovery copy of everything as it was, called "Before the
  illustrated edition", before Memory changes. Only after that copy is safely
  written are your learned passages moved onto the FSRS schedule. Each keeps
  its due date, and is rescheduled from its first new rating. Until the move
  finishes, Memory says it is getting ready and Read works as usual. If the
  copy can't be written, nothing moves and Memory offers to try again. If
  your backups are encrypted, the passphrase must be on the phone, because
  the copy is never written unencrypted. The copy is listed in Safekeeping.
  Restoring it returns to the old data: memory reviews since then are
  replaced, and your bookmarks and verse notes are kept.
- **Backups.** A recovery snapshot is saved on the phone each week, and the
  previous one is kept. Snapshots stay on this phone, so export a backup
  somewhere else as well; Safekeeping marks it until you confirm one was saved
  outside the phone. Encryption is optional; an encrypted backup can't be restored without
  its passphrase. A backup from an older version restores into this one. A
  file from a newer version, or a damaged one, is refused and nothing is
  changed.

Curious how it's built, or want to run it yourself? Read on.

---

## Building it

The full v3.0 specification lives outside this repository. What is tracked here
is [`AGENTS.md`](AGENTS.md), the working contract, and
[`docs/plans/`](docs/plans/), one folder per planned change. This section covers
only what those don't: how to run this repo.

```sh
npm start          # Expo dev server
npm run android    # run on Android (dev build required for notifications)
npm test           # vitest — the simulation/invariant suite
npm run typecheck  # tsc --noEmit, strict
```

### Repository shape (plan §05)

```
/src
  /onboarding  First run: title page, book, chapter
  /flow      Read: opening · Scripture · Seal · Weave · Dismissal      (W3–W6a)
  /knot      Settings (one index of pages) and the Memory tab
  /prayer    The Pray tab: prayer points, timing rules, store
  /headnote  Optional one-line headnotes and each book's contents page
  /review    The review card: reveal, four ratings
  /library   The Library tab: shelf, book pages, search, entries
  /reminder  Optional daily reminder scheduling preference
  /notify    Daily reminder sync and cancel-on-seal
  /text      TextProvider (WEB/NIV/ESV), sitting splitter              (W2 ✓ / §08)
  /study     Offline Tyndale notes, dictionary, context + search
  /log       Event log: schema, driver, writer, time, reconcile        (W1 ✓)
  /memory    FSRS adapter, review store and queue, cloze ladder,
             legacy (Leitner) import                                   (W1 ✓ / W6a)
  /backup    On-device recovery snapshots + external export/restore    (W11 ✓)
  /support   Local diagnostics summary (zero telemetry)
  /startup   Launch sequence and splash
  /services  Wires stores and providers together for the app
  /reset     The unravel: erase everything, back to first run
  /whatsNew  Bundled release notes, keyed by tag
  /brand     Numbers 15:37–41 origin, shown in full
  /state     Zustand stores (session, seal rehearsal)
  /ui        Design tokens ("The Loom"), cloth renderer, shared controls (W1 ✓)
/test        vitest suite incl. §13.6 import-boundary invariants
/assets/bible  Bundled public-domain translation (W2 ✓)
/assets/tyndale  CC BY-SA study notes and dictionary (transformed)
```

### Hard rules (enforced by tests, §13.6)

- `events` is append-only; migrations are additive-only.
- `ts` / `local_date` (4 AM boundary) / `build_sha` are stamped by the writer.
- No `Math.random()` anywhere.
- No import of `/src/lab`, `/src/partner` or `/src/cue`; `/src/headnote` logs
  nothing and reaches no notification or network code.

### Cutting a release

Every push to `main` builds `one-blue-thread.apk` in GitHub Actions (Actions → latest
run → Artifacts). Tagging a version publishes it under **Releases** — the
link this README's "Get the app" points people to. Check
[GitHub releases](https://github.com/sbrn3/one-blue-thread/releases) for the
latest tag; bump the patch/minor number for the next one, and add its What's
new entry first (see `AGENTS.md`):

```sh
git tag vX.Y.Z && git push --tags
```

The signing key is stable across builds, so updates install over the old
version with no extra steps on the phone.

### Bible text (plan §08)

Bundled **WEB** (public domain) ships in `assets/bible/web.json` — the app
always works offline. Regenerate it with `node scripts/build-bible.mjs`.

**NIV or ESV (licensed):** chosen in-app, from the Translation page in
Settings — not at build time. The API key is entered on-device and stored in
SQLite (`meta` table), never compiled into the build or committed to the
repo. NIV needs only a free key from api.bible (the specific NIV bible id
is resolved automatically from the key via `/v1/bibles`); ESV needs a free
key from api.esv.org, which requires accepting Crossway's statement of
faith. Whichever is chosen is cached per chapter after first fetch and
falls back to WEB automatically with no network. Each provider's required
copyright notice renders under every chapter via `attribution()`, and
neither provider has a method capable of bulk-downloading the translation.

Neither the ESV integration (`src/text/esv.ts`) nor the NIV one
(`src/text/apiBible.ts`) has been exercised against a live key: both were built
from published API docs and are unit-tested against fakes. The Translation
page in Settings proves a pasted key with a live round-trip before saving it and
refuses the save on failure, so the first real key doubles as the smoke test.

### Study resources

Tyndale Open Study Notes and the Tyndale Open Bible Dictionary ship as
partitioned offline data. Reproducible JSON remains under `assets/tyndale`, while
the app loads checksum-verified gzip modules lazily to keep the APK compact.
While reading, a few exact dictionary matches are
tinted; tapping a verse opens its study note over the page (following your
scrolling) along with Add to Memory, bookmarking and personal notes, and note
marks sit under verses that have a note. Library chapters share the same notes,
and the Library contains full title/alias dictionary search.

Validate committed assets with `npm run check:tyndale`. To rebuild them, download
the two reviewed archives from <https://tyndaleopenresources.com/> and run:

```sh
npm run build:tyndale -- --notes path/to/tyndale_open-studynotes.zip --dictionary path/to/TyndaleOpenBibleDictionary.zip
```

The transformed resource data is CC BY-SA 4.0 and separately attributed in
`assets/tyndale/LICENSE.md` and `THIRD_PARTY_NOTICES.md`; One Blue Thread's application
code retains its existing licence.

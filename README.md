# One Blue Thread

**[Try a reading in your browser](https://sbrn3.github.io/one-blue-thread/)** · **[Get the Android app](https://github.com/sbrn3/one-blue-thread/releases/latest)** · [Watch the 30-second film](https://sbrn3.github.io/one-blue-thread/thread/film.mp4)

[![One Blue Thread. A simpler way to read the Bible every day. Free. Offline. No ads. No feed. No account.](docs/thread/morning.jpg)](https://sbrn3.github.io/one-blue-thread/)

One Blue Thread is a free, open-source Bible app for Android. Whether you
already read every day or want to start, choose a book and a pace. The app
divides longer chapters into daily readings. If you miss a day, there’s
nothing extra to catch up on.

## Make it your morning

1. **Read today’s passage.** Tap a verse to open its study note, or a tinted
   word to look it up in the Bible dictionary.
2. **Weave your own tapestry.** Pick an image from a verse that stayed with
   you. As you read through a book, your choices shape its landscape.
3. **Remember the words.** Save a passage and try recalling the missing
   words. Rate how it went. Spaced repetition brings harder verses back sooner.
4. **Make time to pray.** Keep the people you pray for every day alongside
   requests for a particular date.

### Try it with a friend

Read [James 3](https://sbrn3.github.io/one-blue-thread/#days) together.
Which image stayed with you — the ship, the fire, the bird or the olive?
Choose **Compare with a friend** under your tapestry in the browser demo.
Your friend picks a verse before seeing the two pictures side by side.
[Try a sample invitation](https://sbrn3.github.io/one-blue-thread/#together-12-dusk).

The invitation link contains just the picture and light you chose. Your
notes, prayer points and review ratings stay out of the link. The demo
clears when you refresh.

### Get started on Android

Download `one-blue-thread.apk` from the
[latest release](https://github.com/sbrn3/one-blue-thread/releases/latest)
under **Assets**. Choose a book and a starting chapter. In **Settings →
Sitting length**, choose short, standard, long or whole chapter. Reminders
and backups are optional.

**Free. Offline. No ads. No feed. No account.** The World English Bible,
Tyndale Open Study Notes, Bible dictionary, Memory and Pray work offline.
The app has no telemetry. Optional NIV and ESV access requires your own
key and a connection to fetch chapters. External videos open in your browser.

Scripture is central. The app offers attributed study resources and space
for your own notes. It generates no devotionals, summaries or prayers.
Read the [story behind the name and editorial principles](docs/BRAND.md).

<details>
<summary><strong>Explore the app’s features and settings</strong></summary>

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
- **The weave.** Your reading adds to the tapestry of each book. You can
  weave in a picture from a verse or leave that detail out.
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

</details>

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

### Website

GitHub Pages serves [`docs/index.html`](docs/index.html) and its
[local assets](docs/thread/) from `main`. Open the HTML file in a browser
to try the animated reading. On disk, **Compare with a friend** lets you
try both sides of an invitation on one device. On the hosted site, you can
copy the invitation link.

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

GitHub Actions builds `one-blue-thread.apk` on app changes pushed to `main`.
Documentation-only pushes are excluded. Tagging a version publishes it
under [Releases](https://github.com/sbrn3/one-blue-thread/releases).
Check the latest tag, bump the version and add its What’s new entry
according to [AGENTS.md](AGENTS.md) before tagging.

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

# One Blue Thread

<picture>
  <source media="(prefers-color-scheme: dark) and (max-width: 560px)" srcset="docs/readme/evening-compact.webp">
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/evening.webp">
  <source media="(max-width: 560px)" srcset="docs/readme/morning-compact.webp">
  <img src="docs/readme/morning.webp" alt="A sailboat crosses a lake between two hills." width="100%">
</picture>

## A simpler way to read the Bible every day.

Whether you read daily or want to start, choose a book and a pace.
One Blue Thread gives you a passage for today, brings back verses
you want to remember and keeps your prayer list close.

**Free. Offline. No ads. No feed. No account.**

**[Try a reading in your browser](https://sbrn3.github.io/one-blue-thread/)**

[Download for Android (APK)](https://github.com/sbrn3/one-blue-thread/releases/latest/download/one-blue-thread.apk)

## Make it your morning

**Read today’s passage.** Short on time? Split long chapters into
shorter daily readings. Tap a verse for a study note or a highlighted
word to look it up in the Bible dictionary.

**Weave your own tapestry.** Choose a picture from a verse that
stayed with you. Chapter by chapter, your choices shape a woven
landscape of your own.

**Remember the words.** Fill in the missing words of a verse you saved,
then rate how it went. Spaced repetition brings harder verses back sooner.

**Make time to pray.** Promised to pray for a friend’s interview on Tuesday?
Add it once. It appears on Tuesday alongside the people you pray for every day.

[Watch the 30-second demo](https://sbrn3.github.io/one-blue-thread/thread/film.mp4)

## One chapter. Two readers.

One reader remembers the ship steered by a small rudder in James 3.
Another pauses at the question about figs and olives. Here’s how
the same chapter looks in their tapestries.

![A sailing ship fills the first woven landscape. An olive sprig fills the second.](docs/readme/james.webp)

[Which image would you choose?](https://sbrn3.github.io/one-blue-thread/#together-12-dusk)
Pick a verse to see your tapestry beside another reader’s.

Reading with a friend or church group? [Make your tapestry](https://sbrn3.github.io/one-blue-thread/#days),
then choose **Compare with a friend** in the browser. The link shares only
your picture choice and its colours. Your notes and prayer list stay private.

## Getting started

<details>
<summary><strong>How do I install One Blue Thread on Android?</strong></summary>

1. [Download the Android installer](https://github.com/sbrn3/one-blue-thread/releases/latest/download/one-blue-thread.apk)
   on your phone. You can also find `one-blue-thread.apk` under **Assets**
   on the [latest release page](https://github.com/sbrn3/one-blue-thread/releases/latest).
2. Open the downloaded file and follow Android’s installation prompts.
3. Choose a book and a starting chapter. In **Settings → Sitting length**,
   pick short, standard, long or whole chapter.

You can [try the browser demo](https://sbrn3.github.io/one-blue-thread/) on any device
without installing the app. Its sample entries clear when you refresh.

</details>

<details>
<summary><strong>Can I set a reminder? What if I miss a day?</strong></summary>

Choose a time in **Settings → Reminder**. A reminder can tell you when
you have a reading or a verse review waiting. If you miss a day, there’s
no extra reading to make up and no streak to lose.

</details>

<details>
<summary><strong>How do I make the text larger or reduce motion?</strong></summary>

In **Read**, tap **Aa** to change text size, reading light, artwork and
motion. You can also turn dictionary highlighting and study note marks
on or off. If holding to finish a reading is difficult, choose two taps
in **Settings → Seal gesture**.

The website has a pause button and follows your device’s reduced motion setting.

</details>

<details>
<summary><strong>Which Bible and study resources work offline?</strong></summary>

The app includes the World English Bible, Tyndale Open Study Notes, the
Tyndale Open Bible Dictionary and book introductions. Memory and Pray
also work offline. The app doesn’t generate devotionals, summaries or
prayers.

Optional NIV and ESV access requires your own key and a connection to
fetch chapters. BibleProject videos open in your browser.

</details>

<details>
<summary><strong>Where are my notes and prayer requests kept?</strong></summary>

Your readings, notes, bookmarks, verse reviews and prayer points stay on
your phone. The app has no telemetry. Under **Settings → Safekeeping**,
you can export a backup and choose whether to encrypt it.

</details>

<details>
<summary><strong>Where can I find past readings, tapestries and saved verses?</strong></summary>

In **Library**, open a book to revisit its chapters, study notes and
reading journal. Your bookmarks are under **Saved** and your finished
pictures are under **Tapestries**.

To keep a passage for practice, tap a verse and choose **Add to Memory**.
In **Memory**, reveal the missing words and choose **Again**, **Hard**,
**Good** or **Easy**. The time beside each rating tells you when the verse
will return. You can undo the last rating, pause a card, put it aside until
tomorrow or practise early.

In **Pray**, you can set a request for a date, choose the weekdays it
repeats on or make it monthly. The **All prayer points** and **Past** lists keep earlier
requests available.

</details>

<details>
<summary><strong>How do I keep a backup or restore an older one?</strong></summary>

The app keeps a weekly recovery copy on your phone and retains the previous
one. Export a backup somewhere else as well, especially before changing phones.
An encrypted backup needs its passphrase. You can restore a backup from an
older app version. If the backup is damaged or comes from a newer version,
the app leaves your current data alone.

When upgrading to the illustrated edition, the app saves a copy called
**Before the illustrated edition** before changing the Memory schedule.
If your backups are encrypted, that copy needs the passphrase on your
phone. If the copy fails, Memory waits and lets you try again. Read stays
available. Restoring this copy replaces subsequent reviews and keeps your
bookmarks and verse notes.

</details>

One Blue Thread is a free, open-source Android app. [Read the story behind the name](https://sbrn3.github.io/one-blue-thread/#why-one-blue-thread).

---

<details>
<summary><strong>For developers · Build, test and contribute</strong></summary>

## Building it

See the [project guidelines](AGENTS.md), [editorial principles](docs/BRAND.md)
and [development plans](docs/plans/).
From the repository root, install dependencies and run the app or tests.

```sh
npm ci
npm start          # Expo development server
npm run android    # Android development build
npm test           # Vitest
npm run typecheck  # Strict TypeScript checks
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

</details>

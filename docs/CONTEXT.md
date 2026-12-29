# CONTEXT

Glossary of canonical project terms. Definitions only — no implementation
detail, no spec prose. If a term here conflicts with usage in code or docs, this
file is the one to fix or the usage is wrong.

## The product

**One Blue Thread** — the canonical public product name.

**A quiet place to read Scripture.** — the canonical descriptor.

**Scripture-first voice** — Scripture is quoted verbatim and attributed; the
reader's language comes next; necessary operational and factual prose stays
brief. The app does not generate devotionals, summaries, prayers,
interpretations, takeaways, spiritual diagnoses, or simulated spiritual
authority.

**The blue cord** — the source of the product name in Numbers 15:37–41. Any
product or marketing surface that cites that source or explains the name shows
the entire passage on the same surface with its translation and notice. See
`docs/BRAND.md` for the release-safe source and usage constraints.

## The cloth

**Bolt** — the current book of the Bible rendered as one piece of woven cloth.
Its width is the book's chapter count; its length is calendar days since the
book was started. One book, one bolt.

**Warp** — the vertical threads. They are the book's chapters, strung before
reading begins. Undyed.

**Weft** — a horizontal pass. One weft pass is one day that was read. Each book
takes its own natural dye.

**Bare warp** — a row with no weft: a day that was not read. Visible as an
opening you can see through. Bare warp is information, not an absence of it.

**Fell line** — the edge where bare warp becomes cloth. It is the app's only
progress indicator; there is no bar and no percentage.

**Set mark** — the permanent displacement left where weaving resumes after a
lapse. A weaver returning to a loom never beats the first pass flush against the
old cloth, and the line it leaves never comes out.

## The tapestry

**Tapestry** — a book's reading history woven as a picture: the book's
landscape, one band for each sealed chapter. The journal shows it after the
seal; Library › Tapestries keeps every piece.

**Engraving** — the fixed ink drawing of the same landscape at the top of
Read. It never changes with progress; the colour belongs to the woven cloth.

**Band** — one chapter's share of a tapestry, woven when that chapter is
sealed. The hour of the seal sets its dye (dawn, day, dusk or night).

**Panel** — one piece of a long book: at most twenty chapters, titled by its
range ("Psalms 21–40"). A book's panels join into one landscape.

**Hanging** — the finished tapestry of a whole book or panel.

**Undyed linen** — plain, pale weft woven where days were missed. Tapping it
shows the dates. Colour returns gradually after the reader comes back. It is
information, never a penalty.

**Verse picture** — an optional small detail from a verse of the sealed
chapter (a ship, a bird, a blossom), chosen after the seal from "Weave a verse
in?". Only details the landscape has room for are offered; a reading with none
still seals. Once saved, it never moves. The code calls the saved choice a
**pick** (`tapestry_pick`).

**Replay** — watching a tapestry weave again, chapter by chapter, with pause
and resume. It writes nothing. Reduce motion shows the finished cloth instead.

**My tapestries** — the Library's Tapestries section: every piece, books by
latest seal, each opening an enlarged page with dates, verses and replay.

**Book edition** — a book's unified bespoke visual upgrade: its own
gold-stamped cover and opening bookmark, a continuous woven tapestry with no
framed chapter thumbnails, cropped Read ink engravings from that same
landscape, and strictly additive reusable verse flourishes added to the shared
motif library.

## The text

**The World English Bible (WEB)** — the public-domain translation bundled in the
app binary. Both the offline floor that serves when a licensed provider fails,
and a translation the reader may choose outright: it is named, not hidden.

**Licensed translation** — a copyrighted translation (NIV via API.Bible, ESV via
api.esv.org) that the reader unlocks with their own free, non-commercial API key
from the publisher. Its source is the **licensed provider**.

**Sitting** — one day's part of a chapter. The daily reading is one chapter; a
chapter longer than one and a half sitting lengths is split into balanced
sittings at paragraph breaks ("Psalm 119 · sitting 2 of 4").

**Sitting length** — the reader's choice of how big a sitting is: Short (~20
verses), Standard (~40, the default), Long (~60) or Whole chapter (never split).
Short chapters are never joined. A change re-splits the unread rest of today's
chapter at once. It never shrinks on its own: a missed day doesn't change it.

## The reading screen

**The arrival** — the reading screen's short header: the date, the chapter, today's
verses, and the cue. A weft draws under it as the page opens. Kept short so the
first verse is on the first screen.

## Where things live

**The tabs** — Read · Memory · Library, the app's three homes. Each keeps its own
place when the reader switches away. Focused review has no tab bar.

**Read** — today's reading: the opening, Scripture, the seal, the weave and
dismissal.

**Memory** — the review queue and the memory library: every passage being
learned, and the counts of what is ready, waiting and paused.

**Library** — every book's cover, chapters and readings, search, the reader's
own entries (bookmarks, verse notes and headnotes) and the study library.

## Actions

**The seal** — the action that commits a day's reading, at the end of the
passage. A filled "Hold to seal" button: holding draws the swallow carrying the
thread along its progress line, and releasing early keeps the line and says
"Nothing was sealed." Settings › Reading › Seal gesture swaps the hold for two
taps (Seal, then Confirm seal). A committed seal slides Read to the reading
journal, where only the day's new part of the cloth grows. A verse can be
woven in, changed or removed later, and never seals again. Back returns to the
passage, which keeps a "✓ Reading sealed" link to the journal. The rail's fell
locks onto the seal, so the rail cannot weave past it until the day is sealed.

**The unravel** — the press-and-hold that erases the account and returns the app
to first run. The deliberate inverse of the seal: the cloth comes apart while
held, and re-weaves if released early.

**Settings (the knot)** — the settings sheet, opened by the gear. "Knot" is
the code's name for it; the reader sees "Settings", and it is the only
control with that name. One index of rows, each opening a page with
Back. There are no folded sections, and nothing is promoted or opened for the
reader: the index is the same every time. Only Support carries a "Needs
attention" marker (and lights the gear's dot); backup state never does.
History, memory and study are not in Settings; they live in their tabs.

**Routine** — the Settings page for the cue and its optional reminder. First
run never asks for it.

**The cue** — the one if-then sentence ("After X, I read in Y") that the whole
product is built to deliver.

## Your words

**Headnote** — one line, in the reader's own words, about a day's reading,
named after the one-line summary printed Bibles set before each chapter.
Optional; skipping it costs nothing. It belongs to the passage read that day,
or to the specific verses the reader narrows it to. Set in the app's voice,
never in the Scripture face. The app never writes one. (Planned as a
"takeaway"; the product word is headnote.)

**Dated headnote** — the same thing named for what tells it apart: a headnote
belongs to one sealed day (one per day), while a verse note belongs to verses
and has no day.

**Verse note** — the reader's own words on a verse or a same-chapter range,
written from the verse sheet on any day, sealed or not. Several may sit on
one passage. Listed in the Library with bookmarks and headnotes.

**Bookmark** — a place kept in the text, one per exact range, with no words
and no schedule. Saved and removed from the verse menu, tinted in Read and
listed in Library › Saved. Independent of learning: a bookmarked verse can
also be learned, and never becomes a review card. (Later, the old list of verses
kept for Memory, became bookmarks in save-merge, 2026-12.)

**Contents** — a book's headnotes read back as its contents page, one row per
chapter in the book's own order. A chapter with no headnote shows only its
number. Each reading of a book keeps its own contents.

**Overview** — BibleProject's video overview of a book, linked (never
embedded) before the first sitting and after finishing. External, attributed
human commentary.

## Memory

**Learning** — a passage with a review card: it is scheduled and comes back for
review. Starting a passage (Add to Memory, from the verse menu or the Add a
passage picker) makes its card.

**Review card** — the one schedule a learning passage has. FSRS sets it on the
phone; a card can be paused, buried until the next day, reviewed early, reset or
removed.

**Ratings** — Again · Hard · Good · Easy, worst first as in Anki, given after the
answer is revealed. Undo takes back the last one on the same day.

**Learning step** — a short wait (minutes) before a new or lapsed card comes back
the same day. While only steps remain, the queue is waiting, not done.

**Learning break** — what Memory shows (in the reviewer and on Memory's front
page) while only learning steps remain: "The next card returns in …". It is
where "Tell me when it's ready" is offered, while the phone can still ask for
notification permission.

**The pre-edition copy** — the recovery snapshot ("Before the illustrated
edition") written once before Memory first moves to review cards. Nothing moves
without it. Restoring it replaces review history since then; bookmarks and
verse notes stay.

**Cloze card** — how a review card is shown: the passage with some of its key
words hidden. You try to fill the gaps, reveal, and rate it.

**Key words** — the words of a passage that a cloze card may hide: every word
that is not a common English function word.

**The ladder** — how much a cloze card hides as a passage is reviewed more
times: a few key words first, then most of them, finally the whole passage.
Each amount is met twice, first with letter stubs and then with plain gaps.
Again steps the ladder back one rung; Hard holds it; Good and Easy move it up.

**The memory library** — the Memory tab's list: every passage being learned,
where each is on the ladder and when it is next due. Passages are
added, edited, reset, paused, reviewed early and deleted here.

**The batch size** — how many passages Memory suggests starting at once (1–10,
default 2; stored as the recall cap). Due reviews are never capped by it.

## Reminders

**Daily reminder** — the one notification at the hour the reader chose
(Settings → Reminder, default 8 PM). It says one of four things:
- "You haven't read today yet." Not read, no cards ready. Opens Read.
- "You haven't read today yet, and memory cards are ready." Not read, cards
  ready. Opens Read.
- "Your memory cards are ready." Read, cards ready. Opens Memory.
- Nothing. Read, no cards ready.

**When cards are ready** — the second reminder switch (on by default): one
quiet notification, "Your memory cards are ready.", when the last card on a
short wait (a learning step) comes back, unless they were finished first. It
never names a passage, makes no sound and opens Memory. Pause silences it along
with the daily reminder.

**Cards only** — Settings shows the Reminder row as "Cards only" when the
daily reminder is off and When cards are ready is on. (The daily reminder's
"Your memory cards are ready." is also called its cards-only wording.)

## Prayer

**Prayer point** — one line, in the reader's own words, naming who or what to
pray for (for example "a friend's exam"), with a timing that says which
mornings it is due. Not a contact or a person record. The app never writes or
suggests one. When its time is up it leaves the daily list and is kept under
Past.

**Timing** — when a prayer point is due. One of four: every morning, until
stopped; for a length from today (a week, two weeks, a month); leading up to a
date (a chosen run-up through the day itself); or monthly, on one chosen day of
each month, until stopped.

**Pray** — the tab for prayer, after Read and Memory, before Library. It
shows today's prayer points as a list to read, with All and Past one step away.
Nothing is ticked or counted, and it carries no badge.

**Past** — prayer points whose time is up or that the reader stopped. Kept to
look back on or to pray for again.

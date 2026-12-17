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

## The text

**The World English Bible (WEB)** — the public-domain translation bundled in the
app binary. Both the offline floor that serves when a licensed provider fails,
and a translation the reader may choose outright: it is named, not hidden.

**Licensed translation** — a copyrighted translation (NIV via API.Bible, ESV via
api.esv.org) that the reader unlocks with their own free, non-commercial API key
from the publisher. Its source is the **licensed provider**.

## The reading screen

**The arrival** — the reading screen's short header: the date, the chapter, today's
verses, and the cue. A weft draws under it as the page opens. Kept short so the
first verse is on the first screen.

**Before you read** — the one list between the arrival and Scripture holding
what comes before the reading: a lapse check-in and yesterday's probe
("Yesterday's reading"). Memory reviews live in the Memory tab and release notes
in Settings, never here. A finished item folds to a quiet done row for the rest
of the day. Nothing due, no list.

## Where things live

**The tabs** — Read · Memory · Library, the app's three homes. Each keeps its own
place when the reader switches away. Focused review has no tab bar.

**Read** — today's reading: the opening, Scripture, the seal, the weave and
dismissal.

**Memory** — the review queue and the memory library: every passage being
learned, Later, and the counts of what is ready, waiting and paused.

**Library** — every book's cover, chapters and readings, search, the reader's
own entries (bookmarks, verse notes and headnotes) and the study library.

## Actions

**The seal** — the press-and-hold that commits a day's reading. Drawn as the fell
line itself: a thread run across the page under an outlined "Hold to seal" pill;
holding pulls the weft taut along it. The rail's fell locks onto this line, so
the rail cannot weave past the seal until the day is sealed.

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
and no schedule. Not a saved verse in the Memory sense, and never a review card.

**Contents** — a book's headnotes read back as its contents page, one row per
chapter in the book's own order. A chapter with no headnote shows only its
number. Each reading of a book keeps its own contents.

**Overview** — BibleProject's video overview of a book, linked (never
embedded) before the first sitting and after finishing. External, attributed
human commentary.

## Memory

**Saved verse** — any verse the reader has kept for Memory: either learning
(it has a review card) or waiting in Later (it has none). A bookmark or a
verse note is not a saved verse.

**Learning** — a passage with a review card: it is scheduled and comes back for
review. Starting a passage (Add to Memory, or "Learn this" from Later) makes
its card.

**Later** — saved verses not being learned yet, including the verses marked
while reading. No card, no schedule, no due date. "Learn this" moves one into
learning. (The older name was the marked list.)

**Review card** — the one schedule a learning passage has. FSRS sets it on the
phone; a card can be paused, buried until the next day, reviewed early, reset or
removed.

**Ratings** — Again · Hard · Good · Easy, worst first as in Anki, given after the
answer is revealed. Undo takes back the last one on the same day. The next-day
probe keeps its own three answers (Held it · Partly · Lost it); it is not a
review.

**Learning step** — a short wait (minutes) before a new or lapsed card comes back
the same day. While only steps remain, the queue is waiting, not done.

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
where each is on the ladder and when it is next due, plus Later. Passages are
added, edited, reset, paused, reviewed early and deleted here.

**The batch size** — how many passages Memory suggests starting at once (1–10,
default 2; stored as the recall cap). Due reviews are never capped by it.

**The probe span** — the few verses the next-day probe asks about: a short run
chosen by the trial seed, always inside the verses you actually read. It never
looks at your marks; memory work and the probe run separately.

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

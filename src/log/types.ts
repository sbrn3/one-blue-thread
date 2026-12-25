// The event log is the app's source of truth (§06). Its types are
// non-negotiable: strict, no `any` in /src/log or /src/lab (§13.6).

export type EventType =
  | 'app_open' // launched, however briefly
  | 'reading_start' // scripture zone entered
  | 'scroll_end' // reached bottom of chapter
  | 'hold_start' // seal pressed
  | 'hold_cancel' // released early — the annoyance signal
  | 'seal' // day completed
  | 'nudge_fired' // retired 2026-12; no longer written
  | 'nudge_opened' // retired 2026-12; no longer written
  | 'cue_changed' // retired 2026-12; no longer written
  | 'translation_changed' // NIV/ESV/WEB switched from the knot — a confound marker, same class as cue_changed (§19)
  | 'book_start'
  | 'book_finish'
  | 'knot_open'
  | 'weave_view'
  | 'candidate_marked' // a verse/range struck you mid-read (§21) — the E4 signal
  | 'passage_promoted' // a mark chosen to learn — from the memory library or the book end
  | 'passage_added' // memory library: a passage picked from anywhere. Consequence-free.
  | 'passage_edited' // memory library: verse range changed. Consequence-free.
  | 'passage_reset' // memory library: started over (box 1, rung 1). Consequence-free.
  | 'passage_deleted' // memory library: removed. The row is gone; this event keeps the record.
  | 'recall_cap_changed' // memory library: daily cap changed; the value lives in meta.recall_cap
  | 'recall_shown'
  | 'recall_graded' // held | partial | lost. Consequence-free.
  | 'recall_skipped' // one tap. Never penalised, never blocks the seal.
  | 'recall_undone' // the last answer taken back; review_history keeps a compensating row linked to it
  | 'recall_paused' // a card held out of the queue until resumed
  | 'recall_resumed' // a paused card back in the queue
  | 'recall_buried' // a card set aside until the next logical day
  | 'tapestry_pick' // tapestry-art S09 — chosen WEB verse detail for the latest seal (verse_first = verse id, or null to remove; verse_last = null)
  | 'probe_fired' // retired 2026-12; no longer written
  | 'probe_graded' // retired 2026-12; no longer written
  | 'handoff_offered' // retired 2026-12; no longer written
  | 'handoff_tapped' // retired 2026-12; no longer written
  | 'build_changed'; // §19 — build_sha differs from the last app_open. Marks deploy boundaries on the phase chart.

export interface AppEvent {
  id: number;
  ts: number; // epoch ms, stamped by the writer
  tz_offset: number; // minutes, stamped by the writer
  local_date: string; // 'YYYY-MM-DD' with the 4 AM boundary, stamped by the writer
  type: EventType;
  book: string | null;
  chapter: number | null;
  sitting: number | null; // for split chapters
  duration_ms: number | null; // open→seal, or hold duration
  scroll_pct: number | null; // max scroll depth reached, 0–1
  before_nudge: number | null; // 1 = read before backup notif fired
  exp_id: string | null; // active experiment, e.g. 'E1'
  exp_arm: string | null; // 'A' | 'B'
  verses_count: number | null; // §07 — the physical dose of a seal event. Verses, never chapters.
  target_verses: number | null; // §07 — that day's target, if a fixed one was active (E10/ladder); null in seed mode
  verse_first: number | null; // seal: first verse of the session chapter actually read; tapestry_pick: chosen WEB verse number, explicit null for removal
  verse_last: number | null; // seal: last verse of the session chapter actually read; always null on tapestry_pick
  build_sha: string; // stamped by the writer
}

// What callers are allowed to provide. ts / tz_offset / local_date /
// build_sha are stamped by the writer, never by the caller (§13.3).
export type EventInput = { type: EventType } & Partial<
  Pick<
    AppEvent,
    | 'book'
    | 'chapter'
    | 'sitting'
    | 'duration_ms'
    | 'scroll_pct'
    | 'before_nudge'
    | 'exp_id'
    | 'exp_arm'
    | 'verses_count'
    | 'target_verses'
    | 'verse_first'
    | 'verse_last'
  >
>;

export type Dose = 'full_chapter' | 'half_sitting' | 'single_passage' | 'one_verse';

export interface Day {
  local_date: string;
  sealed: number;
  sealed_before_nudge: number | null;
  book: string | null;
  chapter: number | null;
  sitting: number | null;
  dose: Dose;
  verses_read: number | null;
  target_verses: number | null;
  first_verse: number | null; // first verse of the chapter actually read (NULL on legacy days)
  last_verse: number | null;
  exp_id: string | null;
  exp_arm: string | null;
  disturbed: number;
  build_sha: string | null;
}

export type Arm = 'A' | 'B';
export type Grade = 'held' | 'partial' | 'lost';

export interface Passage {
  id: number;
  book: string;
  chapter: number;
  verse_start: number;
  verse_end: number; // a RANGE — meaning rarely stops at a verse
  marked_at: number;
  promoted_at: number | null; // NULL = unpromoted leftover (old Later rows move to bookmarks at launch)
  box: number; // Leitner 1–5
  due_date: string | null;
  last_grade: Grade | null;
  held_since: string | null; // first entry to box 5 → drives the 60d metric
  rung: number | null; // cloze ladder step 1–7; NULL = derive from box
  source: 'added' | null; // NULL = marked while reading; 'added' = the library's picker
}

// v15 — the edition's review store (src/log/schema.ts V15). Not events: these
// rows are mutable state and their history, written by the memory module.

/** 'legacy' keeps the Leitner appointment until the first real rating; 'fsrs' carries a scheduler card. */
export type ReviewMode = 'legacy' | 'fsrs';
/** 'imported' came from a learned passage at activation or a format-1 restore; 'new' was introduced since. */
export type ReviewCohort = 'imported' | 'new';
/** 'deleted' is the tombstone: it outlives the card and keeps its id from being reused. */
export type ReviewAction = 'rated' | 'undone' | 'paused' | 'resumed' | 'buried' | 'edited' | 'reset' | 'deleted';

export interface ReviewCardRow {
  card_id: number;
  passage_id: number;
  revision: number;
  mode: ReviewMode;
  state: number | null; // FSRS state of card_json; NULL while legacy
  model_version: string | null; // SCHEDULER_CONFIG_VERSION the card was built under
  card_json: string | null; // a StoredCard
  due_ms: number | null;
  due_day: string; // logical date
  paused: number;
  buried_until: string | null; // logical date the card is eligible again
  introduced_day: string;
  cohort: ReviewCohort;
  rung: number | null;
  legacy_json: string | null;
  created_at: number;
  updated_at: number;
}

export interface ReviewHistoryRow {
  id: number;
  event_id: number | null;
  card_id: number;
  action: ReviewAction;
  linked_event_id: number | null;
  rating: 'again' | 'hard' | 'good' | 'easy' | null; // the exact rating given
  clock_ms: number;
  day: string;
  revlog_json: string | null; // a StoredRevlog
  before_json: string | null;
  after_json: string | null;
  config_version: string | null;
}

export interface ReviewSessionRow {
  id: 1;
  version: number;
  day: string;
  ordered_ids: string; // JSON number[] of card ids
  current_id: number | null;
  current_revision: number | null;
  side: string | null;
  source: string | null;
  undo_json: string | null;
  admissions_json: string | null;
  updated_at: number;
}

export interface BookmarkRow {
  id: number;
  book: string;
  chapter: number;
  verse_start: number;
  verse_end: number;
  created_at: number;
  updated_at: number;
}

export interface PassageNoteRow extends BookmarkRow {
  text: string;
}

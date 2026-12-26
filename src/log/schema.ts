import type { SqlDb } from './db';

// §13.2 — the complete schema, single source of truth.
// Migrations are ADDITIVE-ONLY; a migration that drops a column
// deletes evidence. Bump user_version per migration, never rewrite
// history.

const V1: string[] = [
  // append-only. Never UPDATE, never DELETE.
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    ts INTEGER NOT NULL,
    tz_offset INTEGER NOT NULL,
    local_date TEXT NOT NULL,
    type TEXT NOT NULL,
    book TEXT,
    chapter INTEGER,
    sitting INTEGER,
    duration_ms INTEGER,
    scroll_pct REAL,
    before_nudge INTEGER,
    exp_id TEXT,
    exp_arm TEXT,
    build_sha TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_events_date ON events(local_date)`,
  `CREATE INDEX IF NOT EXISTS idx_events_type ON events(type, local_date)`,

  // one row per day, written by closeDay(). Derived, rebuildable
  // from events at any time.
  `CREATE TABLE IF NOT EXISTS days (
    local_date TEXT PRIMARY KEY,
    sealed INTEGER NOT NULL,
    sealed_before_nudge INTEGER,
    book TEXT,
    chapter INTEGER,
    sitting INTEGER,
    dose TEXT NOT NULL,
    exp_id TEXT,
    exp_arm TEXT,
    disturbed INTEGER DEFAULT 0,
    build_sha TEXT
  )`,

  `CREATE TABLE IF NOT EXISTS exp_phases (
    exp_id TEXT,
    phase INTEGER,
    arm TEXT,
    start_date TEXT,
    end_date TEXT,
    status TEXT,
    disturbed INTEGER DEFAULT 0,
    PRIMARY KEY (exp_id, phase)
  )`,

  // MRT + bandit decision points (§16.3)
  `CREATE TABLE IF NOT EXISTS decisions (
    id INTEGER PRIMARY KEY,
    ts INTEGER,
    local_date TEXT,
    point TEXT,
    ctx TEXT,
    arm TEXT,
    explored INTEGER,
    delivered INTEGER DEFAULT 0,
    reward INTEGER
  )`,

  `CREATE TABLE IF NOT EXISTS bandit (
    arm TEXT,
    bucket TEXT,
    alpha REAL,
    beta REAL,
    n_obs INTEGER,
    last_cp TEXT,
    PRIMARY KEY (arm, bucket)
  )`,

  // current + history. Changes are confounds (§17).
  `CREATE TABLE IF NOT EXISTS cue (
    id INTEGER PRIMARY KEY,
    anchor TEXT,
    place TEXT,
    nudge_hour INTEGER,
    set_at INTEGER,
    active INTEGER
  )`,

  // §21. Candidates + the promoted one per book.
  // One promoted passage per book — enforced in code, not schema:
  // promote() rejects if a promoted row already exists for that book.
  `CREATE TABLE IF NOT EXISTS passages (
    id INTEGER PRIMARY KEY,
    book TEXT,
    chapter INTEGER,
    verse_start INTEGER,
    verse_end INTEGER,
    marked_at INTEGER,
    promoted_at INTEGER,
    box INTEGER DEFAULT 1,
    due_date TEXT,
    last_grade TEXT,
    held_since TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_passages_due
     ON passages(due_date) WHERE promoted_at IS NOT NULL`,

  // §15 hand-off. Local only. Never synced. There is no partner_state,
  // no last_contacted, no streak. The log is DELIBERATELY BLINDED here.
  `CREATE TABLE IF NOT EXISTS partner (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    name TEXT,
    contact_ref TEXT,
    convo_anchor TEXT,
    convo_day INTEGER
  )`,

  // monthly automaticity (§09)
  `CREATE TABLE IF NOT EXISTS srbai (
    local_date TEXT PRIMARY KEY,
    q1 INTEGER, q2 INTEGER, q3 INTEGER, q4 INTEGER
  )`,

  `CREATE TABLE IF NOT EXISTS reports (
    exp_id TEXT PRIMARY KEY,
    generated_at INTEGER,
    verdict TEXT,
    effect REAL,
    nap REAL,
    confidence TEXT,
    recommendation TEXT,
    applied INTEGER
  )`,

  // watermark · trial_seed · trial_start · dose · dormant_until
  // invariant_failed · last_export · build_sha
  `CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT
  )`,
];

// v2 — chapter cache for the API.Bible provider (§07 Path A).
// Cache-on-read only; a cache, not evidence — but still additive.
const V2: string[] = [
  `CREATE TABLE IF NOT EXISTS chapter_cache (
    translation TEXT NOT NULL,
    book TEXT NOT NULL,
    chapter INTEGER NOT NULL,
    verses_json TEXT NOT NULL,
    fetched_at INTEGER NOT NULL,
    PRIMARY KEY (translation, book, chapter)
  )`,
];

// v3 — onboarding's anchor-validation gate (§05 updated plan). A cue
// the user insists on despite failing the 3/3 recency check is still
// stored (validated=0), and is the first thing R1 points at if
// cue_strength is low.
const V3: string[] = [`ALTER TABLE cue ADD COLUMN validated INTEGER DEFAULT 0`];

// v4 — reconcile()'s diagnose() output (§11/§13.4 disengagement
// state). One row per logical day: lapse signature, current dose,
// how many days into a lapse, whether dormancy has kicked in.
const V4: string[] = [
  `CREATE TABLE IF NOT EXISTS state (
    local_date TEXT PRIMARY KEY,
    signature TEXT,
    dose TEXT,
    ladder_day INTEGER,
    dormant INTEGER DEFAULT 0
  )`,
];

// v5 — §15 report display: the exact rendered text, so the UI can
// show a report without recomputing analysis just to redisplay it.
const V5: string[] = [`ALTER TABLE reports ADD COLUMN report_text TEXT`];

// v6 — verse-normalized dose model (§07/§14/§16.5). `dose` (the
// full_chapter|half_sitting|single_passage|one_verse enum) is
// untouched — these are new, additive columns alongside it. Chapters
// vary 20x (Psalm 117 = 2 verses; Psalm 119 = 176), so "one chapter"
// is not a dose; verses are the physical unit everything internal
// measures against. `probes` backs E9 (the next-day recall probe).
const V6: string[] = [
  `ALTER TABLE events ADD COLUMN verses_count INTEGER`,
  `ALTER TABLE events ADD COLUMN target_verses INTEGER`,
  `ALTER TABLE days ADD COLUMN verses_read INTEGER`,
  `ALTER TABLE days ADD COLUMN target_verses INTEGER`,
  `CREATE TABLE IF NOT EXISTS probes (
    local_date TEXT PRIMARY KEY,
    fired INTEGER,
    book TEXT, chapter INTEGER,
    verses_read INTEGER,
    grade TEXT
  )`,
];

// v7 — §15 "the engine can be overruled," made concrete: a small
// applied-settings profile (seal mode, streak visibility, completion
// floor, ...), written the moment a report is Applied, read by the
// components each experiment actually governs. Separate from `meta`
// (free-form bookkeeping) because these are read on every relevant
// render and deserve a clear, dedicated name.
const V7: string[] = [
  `CREATE TABLE IF NOT EXISTS profile (
    key TEXT PRIMARY KEY,
    value TEXT
  )`,
];

// v8 — §11 the lapse ladder, made real: the actual LadderResponse for
// the day (action + its payload, e.g. which offramp options were
// available), so the UI can show it and know not to re-show it.
const V8: string[] = [
  `ALTER TABLE state ADD COLUMN ladder_action TEXT`,
  `ALTER TABLE state ADD COLUMN ladder_payload TEXT`,
  `ALTER TABLE state ADD COLUMN ladder_responded INTEGER DEFAULT 0`,
];

// v9 — §09/§19 monthly SRBAI + "formational line": one line of
// reflection alongside the four automaticity questions already in
// srbai (V1). Additive; q1-q4 untouched.
const V9: string[] = [`ALTER TABLE srbai ADD COLUMN reflection TEXT`];

// v10 — §19 error log + copy-diagnostics: "support with zero
// telemetry." Nothing leaves the phone; this is purely local, read
// only by the user's own "copy diagnostics" action.
const V10: string[] = [
  `CREATE TABLE IF NOT EXISTS error_log (
    id INTEGER PRIMARY KEY,
    ts INTEGER NOT NULL,
    message TEXT NOT NULL,
    stack TEXT,
    build_sha TEXT
  )`,
];

// v11 — §18 adaptive layer (dormant until day 366): which context
// bucket a decision belonged to, so change-point detection can later
// compare a bucket's recent vs. long-run reward rate. Additive;
// existing decision rows just have bucket=NULL (pre-adaptive era).
// bandit_updated tracks whether a decision's reward has already been
// folded into its posterior — reconcile() must stay idempotent, and
// without this a replay would double-count the same observation.
const V11: string[] = [
  `ALTER TABLE decisions ADD COLUMN bucket TEXT`,
  `ALTER TABLE decisions ADD COLUMN bandit_updated INTEGER DEFAULT 0`,
];

// v12 — recall-cloze-ladder (#40, #41; docs/plans/recall-cloze-ladder).
// passages.rung is the cloze ladder step; NULL means not yet on the
// ladder — the effective rung is derived from box, so there is no
// backfill UPDATE (a restored backup must behave like an upgrade).
// probes.verse_start/verse_end/marked record the span E9 asked about;
// days.first_verse/last_verse (from events.verse_first/verse_last at
// seal) record which verses were actually read. All additive.
const V12: string[] = [
  `ALTER TABLE passages ADD COLUMN rung INTEGER`,
  `ALTER TABLE probes ADD COLUMN verse_start INTEGER`,
  `ALTER TABLE probes ADD COLUMN verse_end INTEGER`,
  `ALTER TABLE probes ADD COLUMN marked INTEGER`,
  `ALTER TABLE days ADD COLUMN first_verse INTEGER`,
  `ALTER TABLE days ADD COLUMN last_verse INTEGER`,
  `ALTER TABLE events ADD COLUMN verse_first INTEGER`,
  `ALTER TABLE events ADD COLUMN verse_last INTEGER`,
];

// v13 — recall-settings (docs/plans/recall-settings): where a memory
// passage came from. NULL = marked while reading (every existing row);
// 'added' = the memory library's passage picker. Only NULL rows are E4
// marks. Additive.
const V13: string[] = [`ALTER TABLE passages ADD COLUMN source TEXT`];

// v14 — bibleproject-book-videos: headnotes, one optional line per day in
// the reader's own words. Deliberately NOT in the event log and deliberately
// mutable (edit, delete): they are the reader's words, not evidence (JOURNAL
// Decision 2026-10-07). Keyed to the seal they follow, so a reading of a book
// is reconstructible from events ids. Nothing in /src/lab reads them.
// Additive; `events` is untouched.
const V14: string[] = [
  `CREATE TABLE IF NOT EXISTS headnotes (
    local_date TEXT PRIMARY KEY,
    seal_event_id INTEGER NOT NULL,
    book TEXT NOT NULL,
    chapter INTEGER NOT NULL,
    chapter_end INTEGER,
    verse_start INTEGER,
    verse_end INTEGER,
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_headnotes_book ON headnotes(book, seal_event_id)`,
];

// v15 — the illustrated edition (docs/plans/interface-audit, S06). Five new
// tables; nothing old is altered. They stay empty until activation (S09) or a
// format-1 restore imports the learned passages (src/memory/importLegacy.ts).
//
// review_cards: one scheduled card per learned passage. card_id is allocated
// in code above every live AND historical id (nextReviewCardId), never by
// SQLite, so a deleted card's id is never reused and its history can't attach
// to a newer card. mode 'legacy' keeps the Leitner appointment until the first
// real rating; 'fsrs' carries the scheduler card (model_version + card_json,
// a StoredCard). state mirrors card_json's FSRS state, NULL while legacy.
// due_day / buried_until are logical (4 AM) dates; a buried card is eligible
// again from buried_until. cohort 'imported' | 'new'. legacy_json is the
// passage's Leitner fields as they were at import.
//
// review_history: one row per card action, keyed by card_id only — never by
// passage id, which SQLite can reuse. event_id is the events row Log.write
// stamped for it; linked_event_id the event an undo reverses. A 'deleted' row
// is the tombstone that outlives its card. No foreign keys, so no cascades.
//
// review_session: the single in-progress queue (id = 1) so a review resumes
// exactly where it stopped, revealed answer and undo snapshot included.
//
// bookmarks / passage_notes: their own ids and canonical ranges. One bookmark
// per exact range; only notes carry words. Neither stores chapter text.
const V15: string[] = [
  `CREATE TABLE IF NOT EXISTS review_cards (
    card_id INTEGER PRIMARY KEY,
    passage_id INTEGER NOT NULL UNIQUE,
    revision INTEGER NOT NULL DEFAULT 0,
    mode TEXT NOT NULL,
    state INTEGER,
    model_version TEXT,
    card_json TEXT,
    due_ms INTEGER,
    due_day TEXT NOT NULL,
    paused INTEGER NOT NULL DEFAULT 0,
    buried_until TEXT,
    introduced_day TEXT NOT NULL,
    cohort TEXT NOT NULL,
    rung INTEGER,
    legacy_json TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_review_cards_eligible ON review_cards(paused, due_day, due_ms, card_id)`,
  `CREATE TABLE IF NOT EXISTS review_history (
    id INTEGER PRIMARY KEY,
    event_id INTEGER,
    card_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    linked_event_id INTEGER,
    rating TEXT,
    clock_ms INTEGER NOT NULL,
    day TEXT NOT NULL,
    revlog_json TEXT,
    before_json TEXT,
    after_json TEXT,
    config_version TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_review_history_card ON review_history(card_id, id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_review_history_event ON review_history(event_id) WHERE event_id IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS review_session (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    version INTEGER NOT NULL,
    day TEXT NOT NULL,
    ordered_ids TEXT NOT NULL,
    current_id INTEGER,
    current_revision INTEGER,
    side TEXT,
    source TEXT,
    undo_json TEXT,
    admissions_json TEXT,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bookmarks (
    id INTEGER PRIMARY KEY,
    book TEXT NOT NULL,
    chapter INTEGER NOT NULL,
    verse_start INTEGER NOT NULL,
    verse_end INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    CHECK (verse_start >= 1 AND verse_end >= verse_start),
    UNIQUE (book, chapter, verse_start, verse_end)
  )`,
  `CREATE TABLE IF NOT EXISTS passage_notes (
    id INTEGER PRIMARY KEY,
    book TEXT NOT NULL,
    chapter INTEGER NOT NULL,
    verse_start INTEGER NOT NULL,
    verse_end INTEGER NOT NULL,
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    CHECK (verse_start >= 1 AND verse_end >= verse_start)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_passage_notes_range ON passage_notes(book, chapter, verse_start)`,
];

// v16 — prayer-list: prayer points, short lines in the reader's own words,
// each with a timing (daily, a set length, leading up to a date, or one day a
// month). Deliberately NOT in the event log and deliberately mutable (edit,
// stop, delete for good): they are the reader's words, not evidence. Past is
// derived from stopped_day / end_day, never written at 4 AM. The `length`
// kind is stored so the form can pre-fill it. Nothing in /src/lab reads them.
// Additive; `events` and every older table are untouched.
const V16: string[] = [
  `CREATE TABLE IF NOT EXISTS prayer_points (
    id INTEGER PRIMARY KEY,
    text TEXT NOT NULL,
    timing TEXT NOT NULL CHECK (timing IN ('daily','length','date','monthly')),
    length TEXT CHECK (length IS NULL OR length IN ('week','fortnight','month')),
    start_day TEXT NOT NULL,
    end_day TEXT,
    event_day TEXT,
    lead_days INTEGER CHECK (lead_days IS NULL OR lead_days IN (0,3,7,14)),
    month_day INTEGER CHECK (month_day IS NULL OR month_day BETWEEN 1 AND 31),
    stopped_day TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
];

// v17 — prayer-repeat: a daily ("Repeats") prayer point may pray on chosen
// days of the week. `weekdays` is a 7-bit mask, bit n = getUTCDay() n
// (0 = Sunday); NULL means every day, and all seven are stored as NULL, never
// 127, so every existing row already reads as every day. Only daily rows may
// carry it. Additive; `events` and every other column are untouched.
const V17: string[] = [
  `ALTER TABLE prayer_points ADD COLUMN weekdays INTEGER CHECK (weekdays IS NULL OR (timing = 'daily' AND weekdays BETWEEN 1 AND 126))`,
];

// Index = schema version - 1. New migrations append; nothing is edited.
export const MIGRATIONS: string[][] = [V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14, V15, V16, V17];

export function migrate(db: SqlDb): void {
  const row = db.get<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.tx(() => {
      for (const stmt of MIGRATIONS[v]) db.run(stmt);
      db.run(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

export function schemaVersion(db: SqlDb): number {
  return db.get<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
}

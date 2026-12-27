import type { SqlDb, SqlParam } from '../log/db';
import { schemaVersion } from '../log/schema';
import { logicalDate } from '../log/time';
import { CARD_ID_HIGH_KEY, IMPORT_MARKER_KEY, importLegacy, reviewsInitialised } from '../memory/importLegacy';
import { SCHEDULER_CONFIG_VERSION } from '../memory/scheduler';
import { MAX_PRAYER_POINT } from '../prayer/store';
import { isDay, LEADS, LENGTHS } from '../prayer/timing';

// §16.9 — the log is the irreplaceable asset; a cache isn't.
// chapter_cache is deliberately excluded: it's re-fetchable from the
// text provider, and there's no reason to duplicate licensed NIV/ESV
// text into another file on disk.

/** Format 1: everything the v14 release backs up, in its order. */
export const LEGACY_BACKUP_TABLES = [
  'events',
  'days',
  'exp_phases',
  'decisions',
  'bandit',
  'cue',
  'passages',
  'partner',
  'srbai',
  'reports',
  'state',
  'probes',
  'profile',
  'meta',
  'headnotes',
] as const;

/** Added by format 2 (schema v15): the edition's review store and the reader's bookmarks and notes. */
export const REVIEW_BACKUP_TABLES = ['review_cards', 'review_history', 'review_session', 'bookmarks', 'passage_notes'] as const;

/** Added to format 2 by schema v16: the reader's prayer points. A schema-15 file has none. */
export const PRAYER_BACKUP_TABLES = ['prayer_points'] as const;

export const BACKUP_TABLES = [...LEGACY_BACKUP_TABLES, ...REVIEW_BACKUP_TABLES, ...PRAYER_BACKUP_TABLES] as const;

/** Written by the reader, never derived: only a file that carries them may replace them. */
const READER_OWNED_TABLES: ReadonlySet<string> = new Set(['bookmarks', 'passage_notes', 'prayer_points']);

// Format 2 tables a file may lack: a schema-15 file was written before prayer points.
const FORMAT_2_OPTIONAL: ReadonlySet<string> = new Set(PRAYER_BACKUP_TABLES);

// Tables every format-1 file has carried since the first backup. probes (v6),
// profile (v7) and headnotes (v14) joined later, so an older file may lack them.
const FORMAT_1_REQUIRED = ['events', 'days', 'exp_phases', 'decisions', 'bandit', 'cue', 'passages', 'partner', 'srbai', 'reports', 'state', 'meta'];

// Cached chapter text never goes into a backup, whichever table it turns up in.
const CACHED_BODY_COLUMNS = new Set(['verses_json']);

type Row = Record<string, unknown>;

export interface BackupDumpV1 {
  formatVersion: 1;
  exportedAt: number;
  tables: Record<string, Row[]>;
}

export interface BackupDumpV2 {
  formatVersion: 2;
  exportedAt: number;
  /** PRAGMA user_version of the writer; a restore refuses a newer one. */
  schemaVersion: number;
  /** SCHEDULER_CONFIG_VERSION of the writer; a restore refuses another. */
  schedulerConfigVersion: string;
  tables: Record<string, Row[]>;
}

export type BackupDump = BackupDumpV1 | BackupDumpV2;

function readTable(db: SqlDb, table: string): Row[] {
  const rows = db.all<Row>(`SELECT * FROM ${table}`);
  for (const row of rows) for (const c of CACHED_BODY_COLUMNS) delete row[c];
  return rows;
}

/**
 * Every included table's rows, verbatim. No transformation — restore is the
 * only path back, so fidelity matters more than compactness. Format 2 by
 * default; `format: 1` writes exactly the legacy shape (no edition tables,
 * no version fields), which the v14 release can restore too.
 */
export function buildDump(db: SqlDb, now: () => number = Date.now, opts: { format?: 1 | 2 } = {}): BackupDump {
  const format = opts.format ?? 2;
  const tables: Record<string, Row[]> = {};
  if (format === 1) {
    for (const table of LEGACY_BACKUP_TABLES) tables[table] = readTable(db, table);
    return { formatVersion: 1, exportedAt: now(), tables };
  }
  for (const table of BACKUP_TABLES) tables[table] = readTable(db, table);
  return {
    formatVersion: 2,
    exportedAt: now(),
    schemaVersion: schemaVersion(db),
    schedulerConfigVersion: SCHEDULER_CONFIG_VERSION,
    tables,
  };
}

interface PlannedTable {
  table: string;
  columns: string[][];
  values: SqlParam[][];
}

function fail(msg: string): never {
  throw new Error(`Backup rejected: ${msg}`);
}

function isObject(v: unknown): v is Row {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parseJson(raw: unknown, what: string): unknown {
  if (typeof raw !== 'string') fail(`${what} is not text`);
  try {
    return JSON.parse(raw);
  } catch {
    return fail(`${what} is not valid JSON`);
  }
}

function positiveInt(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) fail(`${what} is not a positive integer`);
  return v;
}

/**
 * Checks every table against the live schema and turns it into column lists
 * and parameters. Only names that exist in PRAGMA table_info ever reach SQL.
 * Legacy tables drop unknown columns (an older or newer v14-era file); the
 * edition's tables reject them, since dropping one would lose review state.
 */
function planTables(db: SqlDb, tables: Record<string, unknown>, names: readonly string[]): PlannedTable[] {
  const strict = new Set<string>([...REVIEW_BACKUP_TABLES, ...PRAYER_BACKUP_TABLES]);
  // A table the file lacks is skipped, never planned as empty; one it carries must be a list.
  return names.filter((table) => tables[table] !== undefined).map((table) => {
    const rows = tables[table];
    if (!Array.isArray(rows)) fail(`${table} is not a list of rows`);
    const info = db.all<{ name: string; notnull: number; dflt_value: unknown; pk: number }>(`PRAGMA table_info(${table})`);
    const live = new Set(info.map((c) => c.name));
    const required = info.filter((c) => c.notnull === 1 && c.dflt_value === null && c.pk === 0).map((c) => c.name);
    const planned: PlannedTable = { table, columns: [], values: [] };
    for (const row of rows) {
      if (!isObject(row)) fail(`${table} has a row that is not an object`);
      const columns: string[] = [];
      const values: SqlParam[] = [];
      for (const key of Object.keys(row)) {
        if (!live.has(key)) {
          if (strict.has(table)) fail(`${table} has an unknown column`);
          continue;
        }
        const v = row[key];
        if (v !== null && typeof v !== 'string' && !(typeof v === 'number' && Number.isFinite(v))) {
          fail(`${table}.${key} holds an unsupported value`);
        }
        columns.push(key);
        values.push(v as SqlParam);
      }
      if (columns.length === 0) continue;
      for (const c of required) if (row[c] === undefined || row[c] === null) fail(`${table} is missing ${c}`);
      planned.columns.push(columns);
      planned.values.push(values);
    }
    return planned;
  });
}

/** Cross-table checks for format 2: references, card ids, scheduler versions and embedded JSON. */
function checkReviewStore(tables: Record<string, Row[]>): void {
  const passageIds = new Set(tables.passages.map((p) => p.id));
  const eventIds = new Set(tables.events.map((e) => e.id));

  const cardIds = new Set<number>();
  const cardPassages = new Set<unknown>();
  for (const c of tables.review_cards) {
    const id = positiveInt(c.card_id, 'a card id');
    if (cardIds.has(id)) fail(`card ${id} appears twice`);
    cardIds.add(id);
    if (cardPassages.has(c.passage_id)) fail(`passage ${String(c.passage_id)} has two cards`);
    cardPassages.add(c.passage_id);
    if (!passageIds.has(c.passage_id)) fail(`card ${id} belongs to a passage that is not in the backup`);
    if (c.mode !== 'legacy' && c.mode !== 'fsrs') fail(`card ${id} has an unsupported mode`);
    if (c.model_version !== null && c.model_version !== undefined && c.model_version !== SCHEDULER_CONFIG_VERSION) {
      fail(`card ${id} was scheduled under another configuration`);
    }
    // A New card (admitted or reset, never rated since) has no model yet: its
    // model starts at its first rating. Past New, the payload is required.
    const unratedNew =
      c.mode === 'fsrs' && c.state === 0 && (c.model_version ?? null) === null && (c.card_json ?? null) === null;
    if (c.mode === 'fsrs' && !unratedNew) {
      if (c.model_version !== SCHEDULER_CONFIG_VERSION) fail(`card ${id} has no scheduler version`);
      const body = parseJson(c.card_json, `card ${id}`);
      if (!isObject(body) || body.configVersion !== SCHEDULER_CONFIG_VERSION) fail(`card ${id} was scheduled under another configuration`);
    } else if (c.mode === 'legacy' && c.card_json !== null && c.card_json !== undefined) {
      fail(`legacy card ${id} carries a scheduler card`);
    }
    if (c.legacy_json !== null && c.legacy_json !== undefined) parseJson(c.legacy_json, `card ${id} legacy fields`);
  }

  const tombstones = new Set<number>();
  const historyEvents = new Set<unknown>();
  let highest = 0;
  for (const id of cardIds) if (id > highest) highest = id;
  for (const h of tables.review_history) {
    const cardId = positiveInt(h.card_id, 'a history card id');
    highest = Math.max(highest, cardId);
    if (h.action === 'deleted') tombstones.add(cardId);
    if (h.event_id !== null && h.event_id !== undefined) {
      if (!eventIds.has(h.event_id)) fail('history points at an event that is not in the backup');
      if (historyEvents.has(h.event_id)) fail('two history rows share one event');
      historyEvents.add(h.event_id);
    }
    if (h.linked_event_id !== null && h.linked_event_id !== undefined && !eventIds.has(h.linked_event_id)) {
      fail('history links an event that is not in the backup');
    }
    for (const k of ['revlog_json', 'before_json', 'after_json']) {
      if (h[k] !== null && h[k] !== undefined) parseJson(h[k], `history ${k}`);
    }
  }
  for (const id of cardIds) if (tombstones.has(id)) fail(`card ${id} reuses the id of a deleted card`);

  const high = tables.meta.find((m) => m.key === CARD_ID_HIGH_KEY);
  if (high) {
    const n = Number(high.value);
    if (!Number.isInteger(n) || n < highest) fail('card ids run past the recorded high-water mark');
  }

  const sessions = tables.review_session;
  if (sessions.length > 1) fail('more than one review session');
  for (const s of sessions) {
    if (s.id !== 1) fail('the review session is not the singleton');
    const ordered = parseJson(s.ordered_ids, 'the review queue');
    if (!Array.isArray(ordered)) fail('the review queue is not a list');
    for (const id of ordered) if (!cardIds.has(id as number)) fail('the review queue names a missing card');
    if (s.current_id !== null && s.current_id !== undefined && !cardIds.has(s.current_id as number)) {
      fail('the current review card is missing');
    }
    for (const k of ['undo_json', 'admissions_json']) {
      if (s[k] !== null && s[k] !== undefined) parseJson(s[k], `the review session ${k}`);
    }
  }
}

const PRAYER_KINDS = new Set(['daily', 'length', 'date', 'monthly']);

function isSet(v: unknown): boolean {
  return v !== null && v !== undefined;
}

/**
 * Prayer points, checked row by row before anything is replaced. A message
 * names the row number only: a point's words never reach an error.
 */
function checkPrayerPoints(rows: Row[]): void {
  const ids = new Set<number>();
  rows.forEach((p, i) => {
    const row = `prayer point row ${i + 1}`;
    const id = positiveInt(p.id, `the id of ${row}`);
    if (ids.has(id)) fail(`${row} repeats an id`);
    ids.add(id);
    if (typeof p.text !== 'string' || p.text.trim() === '') fail(`${row} has no words`);
    if (Array.from(p.text).length > MAX_PRAYER_POINT) fail(`${row} is too long`);
    if (!isDay(p.start_day)) fail(`${row} has a bad start day`);
    for (const k of ['end_day', 'event_day', 'stopped_day']) {
      if (isSet(p[k]) && !isDay(p[k])) fail(`${row} has a bad ${k}`);
    }
    if (typeof p.timing !== 'string' || !PRAYER_KINDS.has(p.timing)) fail(`${row} has an unknown timing`);
    const unset = (...keys: string[]) => {
      for (const k of keys) if (isSet(p[k])) fail(`${row} carries ${k} it cannot have`);
    };
    switch (p.timing) {
      case 'daily':
        unset('end_day', 'length', 'event_day', 'lead_days', 'month_day');
        if (isSet(p.weekdays) && (!Number.isInteger(p.weekdays) || (p.weekdays as number) < 1 || (p.weekdays as number) > 126)) {
          fail(`${row} has bad weekdays`);
        }
        break;
      case 'monthly':
        if (!Number.isInteger(p.month_day) || (p.month_day as number) < 1 || (p.month_day as number) > 31) {
          fail(`${row} has a bad month day`);
        }
        unset('end_day', 'length', 'event_day', 'lead_days', 'weekdays');
        break;
      case 'length':
        if (!(LENGTHS as readonly unknown[]).includes(p.length)) fail(`${row} has a bad length`);
        if (!isDay(p.end_day) || p.end_day < (p.start_day as string)) fail(`${row} ends before it starts`);
        unset('event_day', 'lead_days', 'month_day', 'weekdays');
        break;
      case 'date':
        if (!isDay(p.event_day)) fail(`${row} has no event day`);
        if (!(LEADS as readonly unknown[]).includes(p.lead_days)) fail(`${row} has a bad lead`);
        if (p.end_day !== p.event_day) fail(`${row} does not end on its event day`);
        unset('length', 'month_day', 'weekdays');
        break;
    }
  });
}

/**
 * Wipes and repopulates every included table from the dump, in one
 * transaction, after validating all of it first. Accepts format 1 (any
 * release, back to before the cloze ladder) and format 2.
 *
 * Column-intersection per row for the legacy tables: a dump from an older
 * schema (fewer columns) inserts cleanly (extra columns default to NULL); a
 * column the current schema doesn't have is dropped rather than failing the
 * restore. A format-1 restore also clears the review store (never the
 * reader's bookmarks and notes, which such a file cannot hold) and, only on a
 * device already activated before the restore, then imports in the same
 * transaction the learned passages (importLegacy). A format-2 dump made
 * before activation (no import marker, no cards) is imported the same way.
 * `migrate()` must already have run on this db; restoring never migrates.
 */
export function restoreDump(
  db: SqlDb,
  dump: BackupDump,
  opts: { now?: () => number; timeZone?: string } = {},
): void {
  if (!isObject(dump)) fail('not a backup');
  const format = (dump as { formatVersion: unknown }).formatVersion;
  if (format !== 1 && format !== 2) {
    throw new Error(`Unsupported backup format version: ${String(format)}`);
  }
  if (!isObject(dump.tables)) fail('no tables');
  const tables = dump.tables as Record<string, unknown>;

  let names: readonly string[];
  if (format === 2) {
    const v2 = dump as BackupDumpV2;
    if (!Number.isInteger(v2.schemaVersion)) fail('no schema version');
    if (v2.schemaVersion > schemaVersion(db)) fail('it was written by a newer version of the app');
    if (v2.schedulerConfigVersion !== SCHEDULER_CONFIG_VERSION) fail('it was written under another scheduler configuration');
    for (const t of BACKUP_TABLES) if (!FORMAT_2_OPTIONAL.has(t) && !(t in tables)) fail(`it is missing ${t}`);
    for (const t of FORMAT_2_OPTIONAL) if (t in tables && !Array.isArray(tables[t])) fail(`${t} is not a list of rows`);
    names = BACKUP_TABLES;
  } else {
    for (const t of FORMAT_1_REQUIRED) if (!(t in tables)) fail(`it is missing ${t}`);
    for (const t of [...REVIEW_BACKUP_TABLES, ...PRAYER_BACKUP_TABLES]) if (t in tables) fail(`a format-1 file cannot carry ${t}`);
    names = LEGACY_BACKUP_TABLES;
  }

  const plan = planTables(db, tables, names);
  if (format === 2) checkReviewStore(tables as Record<string, Row[]>);
  if (format === 2 && Array.isArray(tables.prayer_points)) checkPrayerPoints(tables.prayer_points as Row[]);

  // After activation an old file is imported in the same transaction. Before
  // it, the edition's tables stay empty and the marker unset, so activation
  // (S09) can still write its pre-edition snapshot and import then.
  const uninitialisedDump =
    format === 1 ||
    ((tables.review_cards as Row[]).length === 0 &&
      !(tables.meta as Row[]).some((m) => m.key === IMPORT_MARKER_KEY));
  const importAfter = uninitialisedDump && reviewsInitialised(db);
  // The reader's own tables are replaced only by a file that carries them: a
  // format-1 file (no bookmarks, notes or prayer points) or a schema-15 file
  // (no prayer points) keeps the reader's own.
  const cleared = BACKUP_TABLES.filter((t) => !READER_OWNED_TABLES.has(t) || t in tables);
  const now = (opts.now ?? Date.now)();
  const today = logicalDate(now, opts.timeZone);

  db.tx(() => {
    for (const table of cleared) db.run(`DELETE FROM ${table}`);
    for (const { table, columns, values } of plan) {
      for (let i = 0; i < columns.length; i++) {
        const cols = columns[i];
        db.run(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, values[i]);
      }
    }
    if (importAfter) importLegacy(db, { now, today });
  });
}

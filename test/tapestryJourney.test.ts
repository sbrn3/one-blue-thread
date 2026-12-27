import { createHash } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Backup } from '../src/backup';
import type { CryptoLike } from '../src/backup/crypto';
import { buildDump, restoreDump } from '../src/backup/dump';
import type { BackupIO, RecoverySnapshotHandle, RecoverySnapshotInfo } from '../src/backup/io';
import { getHeadnote, latestSeal, saveHeadnote } from '../src/headnote';
import { saveBookmark } from '../src/library/entries';
import type { SqlDb } from '../src/log/db';
import { Log, meta } from '../src/log/log';
import { MIGRATIONS, migrate } from '../src/log/schema';
import {
  loadOpenCloth,
  loadSealPickState,
  readWeaveEvents,
  readWeaveStream,
  resolvePickStream,
  savePick,
  type SavePickResult,
  type SealPickState,
} from '../src/log/tapestry';
import { logicalDate } from '../src/log/time';
import { Notifier, type NotificationsLike } from '../src/notify';
import { savePoint } from '../src/prayer/store';
import { ReminderService } from '../src/reminder';
import { useSealRehearsal } from '../src/state/sealRehearsal';
import { makeReading, previewReadingChange, setSessionClock, useSession } from '../src/state/session';
import { eligibleChoices, type VerseChoice } from '../src/tapestry/choices';
import { clearWovenCloths } from '../src/tapestry/clothCache';
import { loadCollection, pieceDetail } from '../src/tapestry/collection';
import { applyDetailsToScene } from '../src/tapestry/details';
import { loadJournal, project, type Canon } from '../src/tapestry/history';
import { previewAt, replayFromHistory } from '../src/tapestry/replay';
import { tapestryCloth } from '../src/tapestry/valley';
import { BundledProvider, bundledChapterCount, bundledVerseIds } from '../src/text';
import type { BundledBible } from '../src/text/provider';
import { openTestDb } from './util/testDb';

// tapestry-art S14 — the whole hanging, end to end. One synthetic reader,
// offline on bundled WEB: a legacy (v14, pre-tapestry) backup restored, James
// 1–5 and Ecclesiastes 1–12 sealed through the real session with verse
// choices made, replaced and cleared, then Jonah 1 (a shared-family chapter,
// the fish). Real migrations, Log, session, history projection, catalogue,
// savePick, collection, replay and the encrypted Backup path, on one injected
// clock that crosses 4 AM. The draw plan (every piece's scene commands, the
// journal and the replay) is hashed before an encrypted export and after a
// restore. Synthetic data only; nothing here can attest raster texture,
// gesture feel or speed (device checks, exec.md S14 item 6).

// eslint-disable-next-line @typescript-eslint/no-require-imports
const WEB: BundledBible = require('../assets/bible/web.json');
const CANON: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };
const PASSPHRASE = 'synthetic journey passphrase';
const BUILD = 'journey-sha';

/** A local wall-clock instant, so every logical date holds in any device zone. */
const at = (day: string, h: number, min = 0, s = 0) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, h, min, s).getTime();
};
const nextDay = (day: string, n = 1) => {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
};

// ── Fakes: deterministic crypto (no Math.random), file IO, notifications ──

function fakeCrypto(): CryptoLike {
  let n = 0;
  return {
    async digestSha256Hex(data) {
      return createHash('sha256').update(data).digest('hex');
    },
    async randomHex(byteCount) {
      n++;
      return createHash('sha256').update(`salt-${n}`).digest('hex').repeat(4).slice(0, byteCount * 2);
    },
    async importAesKey(hex64) {
      return hex64;
    },
    async encryptUtf8(plaintext, key) {
      return Buffer.from(JSON.stringify({ key, plaintext })).toString('base64');
    },
    async decryptUtf8(combined, key) {
      const { key: used, plaintext } = JSON.parse(Buffer.from(combined, 'base64').toString('utf8'));
      if (used !== key) throw new Error('auth tag mismatch');
      return plaintext;
    },
  };
}

function fakeIo() {
  const files = new Map<string, string>();
  const written = new Map<string, string>();
  const secrets = new Map<string, string>();
  const slots: Partial<Record<RecoverySnapshotHandle['slot'], { content: string; exportedAt: number; encrypted: boolean }>> = {};
  let seq = 0;
  const io: BackupIO = {
    async writeShareFile(name, content) {
      const uri = `file:///cache/${seq++}-${name}`;
      files.set(uri, content);
      written.set(uri, content);
      return uri;
    },
    async deleteShareFile(uri) {
      files.delete(uri);
    },
    async shareFile() {},
    async pickImportFile() {
      return null;
    },
    async readFile(uri) {
      const c = files.get(uri);
      if (c === undefined) throw new Error(`no such file: ${uri}`);
      return c;
    },
    async writeRecoverySnapshot(content, info) {
      slots.previous = slots.current;
      slots.current = { content, ...info };
    },
    async writePreEditionSnapshot(content, info) {
      if (slots['pre-edition']) throw new Error('A pre-edition snapshot already exists');
      slots['pre-edition'] = { content, ...info };
    },
    async listRecoverySnapshots() {
      const out: RecoverySnapshotInfo[] = [];
      for (const slot of ['current', 'previous', 'pre-edition'] as const) {
        const s = slots[slot];
        if (s) out.push({ handle: { slot }, exportedAt: s.exportedAt, encrypted: s.encrypted });
      }
      return out;
    },
    async readRecoverySnapshot(handle) {
      const s = slots[handle.slot];
      if (!s) throw new Error(`no such recovery snapshot: ${handle.slot}`);
      return s.content;
    },
    async deleteRecoverySnapshots() {
      delete slots.current;
      delete slots.previous;
      delete slots['pre-edition'];
    },
    async getSecret(k) {
      return secrets.get(k) ?? null;
    },
    async setSecret(k, v) {
      secrets.set(k, v);
    },
    async deleteSecret(k) {
      secrets.delete(k);
    },
  };
  return { io, files, written };
}

function fakeNotifications() {
  const scheduled = new Set<string>();
  const cancelled: string[] = [];
  const notifications: NotificationsLike = {
    async getPermissionsAsync() {
      return { status: 'granted', canAskAgain: true };
    },
    async requestPermissionsAsync() {
      return { status: 'granted' };
    },
    async getAllScheduledNotificationsAsync() {
      return [...scheduled].map((identifier) => ({ identifier })) as never;
    },
    async dismissNotificationAsync() {},
    async getPresentedNotificationsAsync() {
      return [];
    },
    async setNotificationChannelAsync() {
      return null;
    },
    async scheduleNotificationAsync(request) {
      const id = request.identifier ?? `id-${scheduled.size}`;
      scheduled.add(id);
      return id;
    },
    async cancelScheduledNotificationAsync(identifier) {
      cancelled.push(identifier);
      scheduled.delete(identifier);
    },
  };
  return { notifications, scheduled, cancelled };
}

// ── The device: one db, one clock, the app's services ──

interface Device {
  db: SqlDb;
  log: Log;
  text: BundledProvider;
  clock: { now: number; jumpOnWrite: number | null };
  today: () => string;
}

/**
 * The Log's clock is the writer's clock. `jumpOnWrite` moves it the moment
 * the writer reads it, i.e. after any guard in the same transaction has read
 * the old time: the guard/write race of exec.md S14 item 4.
 */
function device(db: SqlDb, clock: Device['clock']): Device {
  const log = new Log({
    db,
    buildSha: BUILD,
    now: () => {
      if (clock.jumpOnWrite !== null) {
        clock.now = clock.jumpOnWrite;
        clock.jumpOnWrite = null;
      }
      return clock.now;
    },
  });
  setSessionClock(() => clock.now);
  return { db, log, text: new BundledProvider(WEB), clock, today: () => logicalDate(clock.now) };
}

const rows = (db: SqlDb, table: string) => db.all<Record<string, unknown>>(`SELECT * FROM ${table} ORDER BY rowid`);
const count = (db: SqlDb, sql: string, params: (string | number)[] = []) => db.get<{ n: number }>(sql, params)?.n ?? 0;
const pickRows = (db: SqlDb) => db.all<Record<string, unknown>>(`SELECT * FROM events WHERE type = 'tapestry_pick' ORDER BY id`);
const nonPickEvents = (db: SqlDb) => db.all<Record<string, unknown>>(`SELECT * FROM events WHERE type != 'tapestry_pick' ORDER BY id`);
const UNRELATED = ['prayer_points', 'passages', 'headnotes', 'bookmarks', 'passage_notes', 'review_cards', 'review_history'];
const unrelated = (db: SqlDb) => Object.fromEntries(UNRELATED.map((t) => [t, rows(db, t)]));
const ALL_TABLES = ['events', 'days', 'meta', 'headnotes', 'passages', 'prayer_points', 'bookmarks', 'passage_notes', 'review_cards'];
const everything = (db: SqlDb) => JSON.stringify(Object.fromEntries(ALL_TABLES.map((t) => [t, rows(db, t)])));

/** Clone a device's database (the app's own dump/restore, unencrypted), for tests that go on writing. */
function cloneDb(db: SqlDb): SqlDb {
  const fresh = openTestDb();
  migrate(fresh);
  restoreDump(fresh, buildDump(db, () => 0), { now: () => 0 });
  return fresh;
}

async function sealNow(d: Device): Promise<{ book: string; chapter: number; day: string }> {
  const day = d.today();
  await useSession.getState().load(d.db, d.log, d.text, day);
  const s = useSession.getState();
  expect(s.status, `${day} ready`).toBe('ready');
  const res = await useSession.getState().seal(d.db, d.log, d.text, day, { readingId: s.readingId });
  expect(res.ok, `${day} ${s.book} ${s.chapter} sealed`).toBe(true);
  return { book: s.book, chapter: s.chapter, day };
}

/** The app's pick generation (Flow.tsx): db identity, the live logical day and the reading on screen. */
const generationOf = (d: Device) => `journey|${d.today()}|${useSession.getState().readingId}`;

function offersFor(d: Device, target: { day: string; book: string; chapter: number }): { state: SealPickState; offers: readonly VerseChoice[] } {
  const state = loadSealPickState(d.db, CANON, target)!;
  expect(state, `${target.book} ${target.chapter} pick state`).not.toBeNull();
  const range = state.expectedSeal.range;
  const sittingIds = range ? bundledVerseIds(target.book, target.chapter).filter((v) => v >= range.first && v <= range.last) : [];
  const offers = eligibleChoices({
    book: target.book,
    chapter: target.chapter,
    sittingIds,
    range,
    scene: state.preChoiceScene,
    reservations: state.preChoiceReservations,
    coveredInPanel: state.coveredInPanel,
    activeTranslation: 'web',
  });
  return { state, offers };
}

/** Choose (or clear, verse null) as the sheet does: offers read now, saved under the live generation. */
function choose(d: Device, target: { day: string; book: string; chapter: number }, verse: number | null, onDb: SqlDb = d.db, onLog: Log = d.log): SavePickResult {
  const { state, offers } = offersFor(d, target);
  const offer = verse === null ? null : offers.find((o) => o.verse === verse);
  if (verse !== null) expect(offer, `${target.book} ${target.chapter}:${verse} offered (offers ${offers.map((o) => o.verse)})`).toBeTruthy();
  return savePick(
    onDb,
    onLog,
    { ...state.expectedSeal, generation: generationOf(d) },
    state.latestPickId,
    offers.map((o) => o.verse),
    verse,
    offer?.previewKey ?? null,
    {
      canon: CANON,
      liveGeneration: () => generationOf(d),
    },
  );
}

// ── The draw plan: everything the screens draw, as stable digests ──

const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);

interface Plan {
  pieces: unknown[];
  /** Per piece key: the scene commands of the enlarged piece (cloth plus chosen details). */
  art: Record<string, string>;
  /** Per book: every replay step's weave, and the frames at quarter points. */
  replay: Record<string, string>;
  /** The journal of the latest seal: summary and weave. */
  journal: string;
  /** Each kept seal's light, by event id. */
  light: [number, string, unknown][];
  /** Each effective choice: seal id, pick event id, verse, the placement key. */
  choices: [number, number, number, string][];
  eventIds: number[];
}

function drawPlan(db: SqlDb): Plan {
  clearWovenCloths();
  const stream = readWeaveStream(db);
  const c = loadCollection(stream, CANON);
  const art: Record<string, string> = {};
  for (const p of c.pieces) {
    const detail = pieceDetail(c, p.key, CANON)!;
    const base = p.artwork ? tapestryCloth(detail.weave, detail.chapter) : null;
    art[p.key] = digest(base ? applyDetailsToScene(base, detail.details) : null);
  }
  const replay: Record<string, string> = {};
  for (const book of c.history.books.keys()) {
    const r = replayFromHistory(c.history, book, CANON);
    replay[book] = digest([r.steps.map((s) => [s.phase, s.throughEventId, s.chapter, s.label, s.weave]), [0, 0.25, 0.5, 0.75, 1].map((t) => previewAt(r, t)), r.finalWeave]);
  }
  const last = latestSeal(db)!;
  const journal = digest(loadJournal(db, { day: last.localDate, book: last.book, chapter: last.chapter }, CANON));
  return {
    pieces: c.pieces,
    art,
    replay,
    journal,
    light: c.history.contributions.map((k) => [k.eventId, k.dye, k.sealedAt]),
    choices: [...c.picks.picksBySeal].map(([sealId, p]) => [sealId, p.eventId, p.verse, p.resolved.previewKey]),
    eventIds: stream.map((e) => e.id),
  };
}

// ── The legacy device: a v14 database as the last pre-tapestry release left it ──

const LEGACY_RUTH: { day: string; chapter: number; range: [number, number] | null }[] = [
  { day: '2026-11-02', chapter: 1, range: [1, 22] },
  // An older seal written before verse ranges were stamped: unknown.
  { day: '2026-11-03', chapter: 2, range: null },
  { day: '2026-11-04', chapter: 3, range: [1, 10] },
];

function legacyDb(): SqlDb {
  const db = openTestDb();
  for (const stmt of MIGRATIONS.slice(0, 14).flat()) db.run(stmt);
  db.run('PRAGMA user_version = 14');
  let id = 1;
  for (const s of LEGACY_RUTH) {
    const ts = at(s.day, 7, 15);
    db.run(
      `INSERT INTO events (id, ts, tz_offset, local_date, type, book, chapter, sitting, verse_first, verse_last, build_sha)
       VALUES (?, ?, ?, ?, 'seal', 'ruth', ?, 0, ?, ?, 'v14')`,
      [id++, ts, -new Date(ts).getTimezoneOffset(), s.day, s.chapter, s.range?.[0] ?? null, s.range?.[1] ?? null],
    );
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES (?, 1, 'full_chapter')`, [s.day]);
  }
  db.run(
    `INSERT INTO headnotes (local_date, seal_event_id, book, chapter, chapter_end, verse_start, verse_end, text, created_at, updated_at)
     VALUES ('2026-11-02', 1, 'ruth', 1, NULL, 1, 22, 'Synthetic legacy headnote', 1, 1)`,
  );
  db.run(
    `INSERT INTO passages (id, book, chapter, verse_start, verse_end, marked_at, promoted_at, box, due_date, rung, source)
     VALUES (1, 'ruth', 1, 16, 17, 10, 20, 2, '2026-11-10', NULL, NULL)`,
  );
  for (const [k, v] of [
    ['onboarded', '1'],
    ['current_book', 'james'],
    ['current_chapter', '1'],
    ['current_sitting', '0'],
    ['book_started_local_date', '2026-12-01'],
    ['next_book', 'ecclesiastes'],
    ['trial_seed', '42'],
    ['trial_start', '2026-11-01'],
  ]) {
    db.run('INSERT INTO meta (key, value) VALUES (?, ?)', [k, v]);
  }
  return db;
}

// ── The journey ──

/** Seal hours, cycled, so the hanging holds every light: dawn, day, dusk, night, and 1:30 the next morning. */
const HOURS: [number, number, number][] = [
  [0, 6, 30],
  [0, 12, 0],
  [0, 18, 30],
  [0, 21, 30],
  [1, 1, 30],
];

/** The choices made right after each seal, in order: a verse to choose, or null to clear. */
const CHOICES: Record<string, (number | null)[]> = {
  'james:1': [6],
  'james:3': [4, 5], // choose, then replace
  'james:4': [13, null], // choose, then clear
  'james:5': [14], // after one failed save, retried
  'ecclesiastes:2': [4],
  'ecclesiastes:9': [12],
  'ecclesiastes:12': [4, 5], // the songbird, then the almond blossom in its place
  'jonah:1': [17], // the shared sea family's fish
};
/** What each sealed chapter keeps once the journey is over. */
const KEPT: Record<string, number> = { 'james:1': 6, 'james:3': 5, 'james:5': 14, 'ecclesiastes:2': 4, 'ecclesiastes:9': 12, 'ecclesiastes:12': 5, 'jonah:1': 17 };

interface PickStep {
  at: string;
  verse: number | null;
  result: SavePickResult;
  /** Rows the action added to events, all of them. */
  added: Record<string, unknown>[];
  sealsAndOthersSame: boolean;
  daysSame: boolean;
  metaSame: boolean;
  unrelatedSame: boolean;
  /** After a restart (the session reloaded from the db): the effective choice and the pick row count. */
  afterRestart: { verse: number | null; pickRows: number };
}

interface Journey {
  d: Device;
  days: string[];
  seals: { book: string; chapter: number; day: string }[];
  steps: PickStep[];
  failedSave: { result: SavePickResult; same: boolean; keptBefore: number; keptAfter: number; sealPick: number | null };
  notes: ReturnType<typeof fakeNotifications>;
  journalHeadnote: string;
}

let journey: Journey;

const sessionReset = () =>
  useSession.setState({ status: 'loading', error: null, day: null, sealing: false, changing: false, sealedToday: false, readingId: '', pendingReading: null, justFinishedBook: null });

/** One db whose INSERTs fail after `okInserts` of them: a save or restore interrupted part-way. */
function failingAfter(db: SqlDb, okInserts: number): SqlDb {
  let n = 0;
  return {
    run: (sql, params) => {
      if (/^\s*INSERT INTO/i.test(sql) && ++n > okInserts) throw new Error('disk full');
      db.run(sql, params);
    },
    all: (sql, params) => db.all(sql, params),
    get: (sql, params) => db.get(sql, params),
    tx: (fn) => db.tx(fn),
  };
}

async function runJourney(): Promise<Journey> {
  // A legacy backup: the v14 device's own file, restored onto this release.
  const db = openTestDb();
  migrate(db);
  restoreDump(db, buildDump(legacyDb(), () => at('2026-11-30', 9), { format: 1 }), { now: () => at('2026-11-30', 9) });
  const clock = { now: at('2026-11-30', 9), jumpOnWrite: null as number | null };
  const d = device(db, clock);
  const notes = fakeNotifications();
  const notifier = new Notifier(db, notes.notifications, new ReminderService(db), () => clock.now);
  const seals: Journey['seals'] = [];
  const steps: PickStep[] = [];
  let failedSave: Journey['failedSave'] | null = null;
  let journalHeadnote = '';

  // Unrelated records the hanging must never touch.
  savePoint(db, { text: 'Synthetic prayer point', timing: { kind: 'daily' } }, '2026-11-30', clock.now);
  saveBookmark(db, { book: 'james', chapter: 1, verseStart: 5, verseEnd: 5 }, () => clock.now);

  const days: string[] = [];
  for (let i = 0; i < 5; i++) days.push(nextDay('2026-12-01', i)); // James 1–5
  for (let i = 0; i < 4; i++) days.push(nextDay('2026-12-06', i)); // Ecclesiastes 1–4
  for (let i = 0; i < 8; i++) days.push(nextDay('2026-12-12', i)); // two days away, then Ecclesiastes 5–12
  days.push('2026-12-20'); // Jonah 1

  for (const [i, day] of days.entries()) {
    const [plus, h, m] = HOURS[i % HOURS.length];
    clock.now = at(nextDay(day, plus), h, m);
    expect(d.today()).toBe(day);
    notes.scheduled.add(`nudge-${day}`);
    sessionReset();
    // end-of-book S01: a finish waits for the reader; the next day's question opens the next book at once.
    await useSession.getState().load(db, d.log, d.text, day);
    if (useSession.getState().status === 'choosing') {
      const next = useSession.getState().book === 'james' ? 'ecclesiastes' : 'jonah';
      const preview = previewReadingChange({ book: next, chapter: 1 });
      expect(preview, `${day} choose ${next}`).toMatchObject({ ok: true, when: 'today' });
      expect(await makeReading({ book: next, chapter: 1 }, preview.ok ? preview.token : '')).toEqual({ ok: true, when: 'today' });
    }
    const s = await sealNow(d);
    seals.push(s);
    await notifier.cancelToday(day);
    if (s.book === 'james' && s.chapter === 2) {
      journalHeadnote = saveHeadnote(db, { seal: latestSeal(db)!, text: 'Synthetic journey headnote' }, () => clock.now)!.text;
    }

    const plan = CHOICES[`${s.book}:${s.chapter}`] ?? [];
    for (const verse of plan) {
      clock.now += 60_000;
      if (s.book === 'james' && s.chapter === 5 && !failedSave) {
        // Plate proposal-retry: the save fails part-way; the seal and every earlier choice stay.
        const before = everything(db);
        const keptBefore = resolvePickStream(readWeaveStream(db), CANON).picksBySeal.size;
        const flaky = failingAfter(db, 0);
        const result = choose(d, s, verse, flaky, new Log({ db: flaky, buildSha: BUILD, now: () => clock.now }));
        failedSave = {
          result,
          same: everything(db) === before,
          keptBefore,
          keptAfter: resolvePickStream(readWeaveStream(db), CANON).picksBySeal.size,
          sealPick: loadSealPickState(db, CANON, s)!.currentPick?.verse ?? null,
        };
      }
      const others = JSON.stringify(nonPickEvents(db));
      const daysRows = JSON.stringify(rows(db, 'days'));
      const metaRows = JSON.stringify(rows(db, 'meta'));
      const other = JSON.stringify(unrelated(db));
      const maxId = count(db, 'SELECT MAX(id) AS n FROM events');
      const result = choose(d, s, verse);
      const added = db.all<Record<string, unknown>>('SELECT * FROM events WHERE id > ? ORDER BY id', [maxId]);
      // Background and restart: the session reloads from the db; nothing repeats.
      sessionReset();
      await useSession.getState().load(db, d.log, d.text, d.today());
      const pickRows = pickRows_(db);
      steps.push({
        at: `${s.book} ${s.chapter}`,
        verse,
        result,
        added,
        sealsAndOthersSame: JSON.stringify(nonPickEvents(db)) === others,
        daysSame: JSON.stringify(rows(db, 'days')) === daysRows,
        metaSame: JSON.stringify(rows(db, 'meta')) === metaRows,
        unrelatedSame: JSON.stringify(unrelated(db)) === other,
        afterRestart: { verse: loadSealPickState(db, CANON, s)!.currentPick?.verse ?? null, pickRows },
      });
    }
  }
  return { d, days, seals, steps, failedSave: failedSave!, notes, journalHeadnote };
}
const pickRows_ = (db: SqlDb) => count(db, `SELECT COUNT(*) AS n FROM events WHERE type = 'tapestry_pick'`);

beforeEach(sessionReset);

describe('tapestry-art S14 — the whole hanging', { timeout: 240_000 }, () => {
  let planBefore: Plan;
  beforeAll(async () => {
    sessionReset();
    journey = await runJourney();
    planBefore = drawPlan(journey.d.db);
  }, 240_000);

  it('a legacy v14 history (pre-tapestry seals, no choices) projects known ranges and unknown marks, invents no detail and writes nothing', () => {
    const db = legacyDb();
    const events = rows(db, 'events');
    migrate(db); // the upgrade
    expect(rows(db, 'events')).toEqual(events);
    const upgraded = everything(db);

    const stream = readWeaveStream(db);
    const ruth = project(readWeaveEvents(db), CANON).books.get('ruth')!;
    expect(ruth.contributions.map((c) => [c.chapter, c.kind, c.range])).toEqual([
      [1, 'dyed', { first: 1, last: 22 }],
      [2, 'unavailable', null],
      [3, 'dyed', { first: 1, last: 10 }],
    ]);
    expect(ruth.chapters.get(1)).toMatchObject({ complete: true });
    expect(ruth.chapters.get(2)).toMatchObject({ covered: [], complete: false });
    expect(ruth.chapters.get(3)?.covered).toEqual(bundledVerseIds('ruth', 3).filter((v) => v <= 10));
    expect(ruth.chaptersComplete).toBe(1);

    // No choice exists, and none is invented.
    const picks = resolvePickStream(stream, CANON);
    expect(picks.picksBySeal.size).toBe(0);
    expect(picks.ignoredPicks).toBe(0);
    const c = loadCollection(stream, CANON);
    expect(c.pieces.map((p) => [p.key, p.woven, p.total, p.unknown, p.summary])).toEqual([['ruth:0', 1, 4, 1, '1 of 4 chapters']]);
    const piece = pieceDetail(c, 'ruth:0', CANON)!;
    expect(piece.details).toEqual([]);
    expect(piece.verses).toEqual([]);
    expect(c.pieces[0].artwork).toBe(true);
    const scene = tapestryCloth(piece.weave, piece.chapter)!;
    expect(JSON.stringify(scene.root)).not.toMatch(/"id":"details?\//);
    for (const ch of [1, 2, 3]) {
      const day = LEGACY_RUTH[ch - 1].day;
      expect(loadSealPickState(db, CANON, { day, book: 'ruth', chapter: ch })?.currentPick ?? null).toBeNull();
      expect(loadJournal(db, { day, book: 'ruth', chapter: ch }, CANON).status).toBe('ready');
    }
    expect(loadOpenCloth(db, CANON, { day: '2026-12-01', book: 'ruth', chapter: 4 })?.details).toEqual([]);
    replayFromHistory(c.history, 'ruth', CANON);
    expect(everything(db)).toBe(upgraded);

    // The same history, restored from the legacy backup, opens the journey unchanged.
    const restored = journey.d.db.all<Record<string, unknown>>('SELECT * FROM events WHERE id <= 3 ORDER BY id');
    expect(restored).toEqual(events);
    expect(planBefore.light.slice(0, 3).map(([id, dye]) => [id, dye])).toEqual(
      project(readWeaveEvents(db), CANON).contributions.map((k) => [k.eventId, k.dye]),
    );
  });

  it('both sample journeys and Jonah 1 seal once a day through the session, each light kept in its own thread', () => {
    expect(journey.seals.map((s) => `${s.book} ${s.chapter}`)).toEqual([
      ...[1, 2, 3, 4, 5].map((c) => `james ${c}`),
      ...Array.from({ length: 12 }, (_, i) => `ecclesiastes ${i + 1}`),
      'jonah 1',
    ]);
    expect(journey.seals.map((s) => s.day)).toEqual(journey.days);
    const lights = new Set(planBefore.light.slice(3).map(([, dye]) => dye));
    expect([...lights].sort()).toEqual(['dawn', 'day', 'dusk', 'night']);
    // The 1:30 seals belong to the day before, and their thread is night.
    const sealRows = readWeaveEvents(journey.d.db);
    const late = sealRows.filter((e) => new Date(e.ts).getHours() === 1);
    expect(late.length).toBeGreaterThan(0);
    for (const e of late) expect(planBefore.light.find(([id]) => id === e.id)?.[1]).toBe('night');
    // The two days away are in the cloth, never a seal.
    expect(sealRows.some((e) => e.local_date === '2026-12-10' || e.local_date === '2026-12-11')).toBe(false);
  });

  it('choose, replace and clear write only new tapestry_pick rows; seals, notes and the derived day never change; a restart repeats nothing', () => {
    const { steps } = journey;
    expect(steps.map((s) => `${s.at}:${s.verse}`)).toEqual(
      Object.entries(CHOICES).flatMap(([k, vs]) => vs.map((v) => `${k.replace(':', ' ')}:${v}`)),
    );
    let pickRows = 0;
    for (const s of steps) {
      expect(s.result, `${s.at} ${s.verse}`).toMatchObject({ ok: true, status: s.verse === null ? 'removed' : 'saved', verse: s.verse });
      expect(s.added).toHaveLength(1);
      const [row] = s.added;
      const [book, chapter] = s.at.split(' ');
      expect(row).toMatchObject({ type: 'tapestry_pick', book, chapter: Number(chapter), verse_first: s.verse, verse_last: null, build_sha: BUILD });
      expect(s.sealsAndOthersSame && s.daysSame && s.metaSame && s.unrelatedSame, s.at).toBe(true);
      pickRows++;
      expect(s.afterRestart).toEqual({ verse: s.verse, pickRows });
    }
    // Each sealed chapter keeps its last choice; a cleared one keeps none.
    const kept = Object.fromEntries(
      [...resolvePickStream(readWeaveStream(journey.d.db), CANON).picksBySeal.values()].map((p) => [`${p.book}:${p.chapter}`, p.verse]),
    );
    expect(kept).toEqual(KEPT);
  });

  it('a failed save rolls back alone (the seal and earlier choices stay); the retry commits exactly one change', () => {
    const f = journey.failedSave;
    expect(f.result).toEqual({ ok: false, reason: 'failed', message: 'Couldn’t save your choice. Your reading is still sealed.' });
    expect(f.same).toBe(true);
    expect(f.keptAfter).toBe(f.keptBefore);
    expect(f.sealPick).toBeNull();
    const retry = journey.steps.find((s) => s.at === 'james 5')!;
    expect(retry.result).toMatchObject({ ok: true, status: 'saved', verse: 14 });
    expect(retry.added).toHaveLength(1);
  });

  it('a stale offer across 4 AM, or after the reading changed, is refused and no choice lands on the next day', async () => {
    const db = cloneDb(journey.d.db);
    const clock = { now: at('2026-12-21', 23, 0), jumpOnWrite: null as number | null };
    const d = device(db, clock);
    const s = await sealNow(d);
    expect(s).toEqual({ book: 'jonah', chapter: 2, day: '2026-12-21' });
    const { state, offers } = offersFor(d, s);
    expect(offers.length).toBeGreaterThan(0);
    const offer = offers[0];
    const save = (generation: string, expected = state) =>
      savePick(db, d.log, { ...expected.expectedSeal, generation }, expected.latestPickId, offers.map((o) => o.verse), offer.verse, offer.previewKey, {
        canon: CANON,
        liveGeneration: () => generationOf(d),
      });
    const before = everything(db);

    // The guard reads 03:59:59 (still the 21st); the writer's clock reads 04:00:01 (the 22nd).
    clock.now = at('2026-12-22', 3, 59, 59);
    expect(d.today()).toBe('2026-12-21');
    clock.jumpOnWrite = at('2026-12-22', 4, 0, 1);
    expect(save(generationOf(d))).toMatchObject({ ok: false, reason: 'day-changed' });
    expect(d.today()).toBe('2026-12-22');
    expect(everything(db)).toBe(before);

    // The sheet left open past 4 AM: its offer carries the old day and is refused before any write.
    clock.now = at('2026-12-22', 3, 30);
    const sheetGeneration = generationOf(d);
    clock.now = at('2026-12-22', 4, 30);
    expect(save(sheetGeneration)).toMatchObject({ ok: false, reason: 'stale-generation' });
    expect(everything(db)).toBe(before);

    // The next day's reading is sealed: yesterday's offer is now for a reading that changed.
    sessionReset();
    clock.now = at('2026-12-22', 9);
    const next = await sealNow(d);
    expect(next).toEqual({ book: 'jonah', chapter: 3, day: '2026-12-22' });
    expect(save(generationOf(d))).toMatchObject({ ok: false, reason: 'stale-seal' });
    expect(count(db, `SELECT COUNT(*) AS n FROM events WHERE type = 'tapestry_pick' AND local_date IN ('2026-12-21', '2026-12-22')`)).toBe(0);
    const today = loadSealPickState(db, CANON, next)!;
    expect(today.latestPickId).toBeNull();
    expect(today.currentPick).toBeNull();
    expect(loadSealPickState(db, CANON, s)!.currentPick).toBeNull();
  });

  it('seal side effects stay single: one seal, one day, one cancelled nudge, one book end; reading the hanging writes nothing', () => {
    const db = journey.d.db;
    for (const day of journey.days) {
      expect(count(db, `SELECT COUNT(*) AS n FROM events WHERE type = 'seal' AND local_date = ?`, [day]), day).toBe(1);
      expect(count(db, `SELECT COUNT(*) AS n FROM days WHERE local_date = ? AND sealed = 1`, [day]), day).toBe(1);
    }
    expect(count(db, `SELECT COUNT(*) AS n FROM events WHERE type = 'seal'`)).toBe(LEGACY_RUTH.length + journey.days.length);
    // memory-reminders S04: each seal's one nudge, cancelled at once and again on the notifier's chain.
    expect(journey.notes.cancelled).toEqual(journey.days.flatMap((d) => [`nudge-${d}`, `nudge-${d}`]));
    expect(journey.notes.scheduled.size).toBe(0);
    const ends = db.all<{ type: string; book: string }>(`SELECT type, book FROM events WHERE type IN ('book_finish', 'book_start') ORDER BY id`);
    expect(ends).toEqual([
      { type: 'book_finish', book: 'james' },
      { type: 'book_start', book: 'ecclesiastes' },
      { type: 'book_finish', book: 'ecclesiastes' },
      { type: 'book_start', book: 'jonah' },
    ]);
    // Unrelated records: prayer, the learned passage, both headnotes, the bookmark.
    expect(rows(db, 'prayer_points').map((r) => r.text)).toEqual(['Synthetic prayer point']);
    expect(rows(db, 'passages').map((r) => [r.book, r.verse_start, r.verse_end])).toEqual([['ruth', 16, 17]]);
    expect(getHeadnote(db, '2026-11-02')?.text).toBe('Synthetic legacy headnote');
    expect(getHeadnote(db, '2026-12-02')?.text).toBe(journey.journalHeadnote);
    expect(rows(db, 'bookmarks')).toHaveLength(1);

    // Journal, collection, every enlarged piece, replay and a seal rehearsal: read-only.
    const before = everything(db);
    drawPlan(db);
    const rehearsal = useSealRehearsal.getState();
    rehearsal.start();
    rehearsal.finish();
    rehearsal.stop();
    expect(everything(db)).toBe(before);
  });

  it.todo('device only: releasing the hold early writes no seal, prompt or notification (a gesture; no logic seam outside SealZone)');

  it('an encrypted export, a failed restore and a valid retry: the same events, panels, light, choices, artwork and collection order', async () => {
    const src = cloneDb(journey.d.db);
    expect(drawPlan(src)).toEqual(planBefore);
    const crypto = fakeCrypto();
    const { io, files, written } = fakeIo();
    const source = new Backup(src, crypto, io);
    await source.enableEncryption(PASSPHRASE);
    const exportedAt = at('2026-12-21', 10);
    await source.exportNow(() => exportedAt);
    const [[uri, content]] = [...written];
    const stored = JSON.parse(content) as { encrypted: boolean; payload: unknown };
    expect(stored.encrypted).toBe(true);
    expect(JSON.stringify(stored.payload)).not.toContain('tapestry_pick');
    files.set(uri, content); // the file the reader kept off the phone

    // Another device with its own synthetic state.
    const target = openTestDb();
    migrate(target);
    savePoint(target, { text: 'Another phone', timing: { kind: 'daily' } }, '2026-12-21', exportedAt);
    new Log({ db: target, buildSha: 'other', now: () => exportedAt }).write({ type: 'seal', book: 'ruth', chapter: 1, sitting: 0, before_nudge: 1, verses_count: 22, verse_first: 1, verse_last: 22 });
    const targetBefore = everything(target);
    const restorer = new Backup(target, crypto, io);

    await expect(restorer.restoreFrom(uri, 'not the passphrase')).rejects.toThrow();
    expect(everything(target)).toBe(targetBefore);
    await expect(restorer.restoreFrom(uri)).rejects.toThrow(/passphrase/);
    expect(everything(target)).toBe(targetBefore);
    // Interrupted part-way through writing the rows: the whole restore rolls back.
    await expect(new Backup(failingAfter(target, 40), crypto, io).restoreFrom(uri, PASSPHRASE)).rejects.toThrow('disk full');
    expect(everything(target)).toBe(targetBefore);

    await restorer.restoreFrom(uri, PASSPHRASE, () => exportedAt);
    expect(rows(target, 'events')).toEqual(rows(src, 'events'));
    expect(rows(target, 'days')).toEqual(rows(src, 'days'));
    const after = drawPlan(target);
    expect(after.eventIds).toEqual(planBefore.eventIds);
    expect(after.pieces).toEqual(planBefore.pieces);
    expect(after.light).toEqual(planBefore.light);
    expect(after.choices).toEqual(planBefore.choices);
    expect(after.art).toEqual(planBefore.art);
    expect(after.replay).toEqual(planBefore.replay);
    expect(after.journal).toBe(planBefore.journal);
    expect(unrelated(target)).toEqual(unrelated(src));
  });

  it('a format-1 (v14-shape) encrypted snapshot restores the same artwork plan', async () => {
    const src = cloneDb(journey.d.db);
    const crypto = fakeCrypto();
    const { io } = fakeIo();
    const source = new Backup(src, crypto, io);
    await source.enableEncryption(PASSPHRASE);
    await source.writePreEditionSnapshot(() => at('2026-12-21', 10));
    const target = openTestDb();
    migrate(target);
    const restorer = new Backup(target, crypto, io);
    await expect(restorer.restoreRecoverySnapshot({ slot: 'pre-edition' }, 'wrong')).rejects.toThrow();
    expect(count(target, 'SELECT COUNT(*) AS n FROM events')).toBe(0);
    await restorer.restoreRecoverySnapshot({ slot: 'pre-edition' }, PASSPHRASE, () => at('2026-12-21', 10));
    expect(drawPlan(target)).toEqual(planBefore);
  });

  it('the draw plan holds both sample hangings and the shared-family chapter, in collection order', () => {
    expect(planBefore.pieces.map((p) => (p as { key: string }).key)).toEqual(['jonah:0', 'ecclesiastes:0', 'james:0', 'ruth:0']);
    expect(planBefore.pieces.map((p) => (p as { summary: string }).summary)).toEqual(['1 of 4 chapters', '12 of 12 chapters', '5 of 5 chapters', '1 of 4 chapters']);
    expect(planBefore.choices.map(([, , verse]) => verse)).toEqual([6, 5, 14, 4, 12, 5, 17]);
    // Every piece with a hanging draws commands, and the details change them.
    for (const key of ['james:0', 'ecclesiastes:0', 'jonah:0', 'ruth:0']) expect(planBefore.art[key]).toMatch(/^[0-9a-f]{16}$/);
    expect(new Set(Object.values(planBefore.art)).size).toBe(4);
    // Drawn twice from the same log, nothing differs (no hidden clock or randomness).
    expect(drawPlan(journey.d.db)).toEqual(planBefore);
    // The digest is sensitive: clearing the fish changes Jonah's art and choices, and nothing else's.
    const db = cloneDb(journey.d.db);
    const clock = { now: at('2026-12-20', 23), jumpOnWrite: null as number | null };
    const d = device(db, clock);
    useSession.setState({ readingId: 'after-restart' });
    expect(choose(d, { day: '2026-12-20', book: 'jonah', chapter: 1 }, null)).toMatchObject({ ok: true, status: 'removed' });
    const cleared = drawPlan(db);
    expect(cleared.art['jonah:0']).not.toBe(planBefore.art['jonah:0']);
    for (const key of ['james:0', 'ecclesiastes:0', 'ruth:0']) expect(cleared.art[key]).toBe(planBefore.art[key]);
    expect(cleared.choices).toEqual(planBefore.choices.slice(0, -1));
  });
});

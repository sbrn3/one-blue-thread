import { beforeEach, describe, expect, it } from 'vitest';
import { Backup } from '../src/backup';
import type { CryptoLike } from '../src/backup/crypto';
import type { BackupIO, RecoverySnapshotHandle, RecoverySnapshotInfo } from '../src/backup/io';
import { parsePlace, PLACE_KEY, placeFor, restoreAnchor, serializePlace, type VerseId } from '../src/read/readingPlace';
import { getHeadnote, latestSeal } from '../src/headnote';
import { listEntries, saveBookmark, saveDraft, savePassageNote } from '../src/library/entries';
import type { SqlDb } from '../src/log/db';
import { Log, meta } from '../src/log/log';
import { MIGRATIONS, migrate, schemaVersion } from '../src/log/schema';
import { logicalDate } from '../src/log/time';
import { IMPORT_MARKER_KEY, reviewsInitialised } from '../src/memory/importLegacy';
import { activateReviews, Memory } from '../src/memory/memory';
import { ReviewStore, type ReviewSnapshot } from '../src/memory/reviewStore';
import { getScheduler } from '../src/memory/scheduler';
import { Notifier, type NotificationsLike } from '../src/notify';
import { ReminderService } from '../src/reminder';
import { createDayWatch } from '../src/state/navigation';
import { AWAITING_NEXT_BOOK_KEY, makeReading, previewReadingChange, setSessionClock, useSession } from '../src/state/session';
import { createTextProvider, type TextProvider } from '../src/text';
import { openTestDb } from './util/testDb';

// interface-audit S17 — one reader's way through the edition, across the real
// services: a v14 database migrated and activated, the reader's place resumed,
// a verse studied and learned, a lapse, a seal while a step waits, the return,
// undo, a restore of the pre-edition snapshot and the right card after it.
// Real migrations, log, bundled WEB text, review store, backup and notifier;
// injected clocks, fake file IO and fake notifications. Synthetic data only.

const BUILD = 'journey-sha';
/** A local wall-clock instant, so every logical date here holds in any device zone. */
const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const MIN = 60_000;
const DAY = 86_400_000;
const WEB = 'WEB';
const FULL = { source: WEB, complete: true };
const LEGACY_TABLES = ['events', 'passages', 'headnotes', 'days', 'exp_phases', 'decisions', 'bandit'];

interface Stored {
  content: string;
  exportedAt: number;
  encrypted: boolean;
}

/** Fake persistent storage: current, previous and the write-once pre-edition slot. */
function fakeIo() {
  const files = new Map<string, string>();
  const slots: { current: Stored | null; previous: Stored | null; preEdition: Stored | null } = {
    current: null,
    previous: null,
    preEdition: null,
  };
  let preEditionWrites = 0;
  const io: BackupIO = {
    async writeShareFile(name, content) {
      const uri = `file:///cache/${name}`;
      files.set(uri, content);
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
      preEditionWrites++;
      if (slots.preEdition) throw new Error('A pre-edition snapshot already exists');
      slots.preEdition = { content, ...info };
    },
    async listRecoverySnapshots() {
      const out: RecoverySnapshotInfo[] = [];
      if (slots.current) out.push({ handle: { slot: 'current' }, exportedAt: slots.current.exportedAt, encrypted: false });
      if (slots.previous) out.push({ handle: { slot: 'previous' }, exportedAt: slots.previous.exportedAt, encrypted: false });
      if (slots.preEdition) out.push({ handle: { slot: 'pre-edition' }, exportedAt: slots.preEdition.exportedAt, encrypted: false });
      return out;
    },
    async readRecoverySnapshot(handle: RecoverySnapshotHandle) {
      const s = handle.slot === 'current' ? slots.current : handle.slot === 'previous' ? slots.previous : slots.preEdition;
      if (!s) throw new Error(`no such recovery snapshot: ${handle.slot}`);
      return s.content;
    },
    async deleteRecoverySnapshots() {
      slots.current = slots.previous = slots.preEdition = null;
    },
    async getSecret() {
      return null;
    },
    async setSecret() {},
    async deleteSecret() {},
  };
  return { io, files, slots, preEditionWrites: () => preEditionWrites };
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

/** A real v14 database as the last release left it: a learned passage, a mark, a sealed day and a kept place. */
function v14Db(day: string): SqlDb {
  const db = openTestDb();
  for (const stmt of MIGRATIONS.slice(0, 14).flat()) db.run(stmt);
  db.run('PRAGMA user_version = 14');
  const sealedTs = at(2026, 3, 9, 8);
  db.run(
    `INSERT INTO events (id, ts, tz_offset, local_date, type, book, chapter, sitting, build_sha)
     VALUES (1, ?, 0, '2026-03-02', 'book_start', 'psalms', 22, NULL, 'v14'),
            (2, ?, 0, ?, 'seal', 'psalms', 22, 0, 'v14')`,
    [sealedTs - 7 * 86_400_000, sealedTs, logicalDate(sealedTs)],
  );
  db.run(
    `INSERT INTO passages (id, book, chapter, verse_start, verse_end, marked_at, promoted_at, box, due_date, rung, source)
     VALUES (1, 'psalms', 22, 1, 2, 10, 20, 3, ?, NULL, NULL),
            (2, 'psalms', 22, 27, 28, 11, NULL, 1, NULL, NULL, NULL)`,
    [day],
  );
  for (const [k, v] of [
    ['onboarded', '1'],
    ['current_book', 'psalms'],
    ['current_chapter', '23'],
    ['current_sitting', '0'],
    ['book_started_local_date', '2026-03-02'],
    ['next_book', 'ruth'],
    ['trial_seed', '42'],
    ['trial_start', '2026-03-02'],
    [PLACE_KEY, serializePlace({ book: 'psalms', chapter: 23, verse: 4, sitting: 0, fraction: 0.25, sealedOn: null })],
  ]) {
    db.run('INSERT INTO meta (key, value) VALUES (?, ?)', [k, v]);
  }
  return db;
}

/** The app's services over one db, on one injected clock (App.tsx's createServices, minus native modules). */
function servicesFor(db: SqlDb, clock: { now: number }, io: BackupIO, notifications: NotificationsLike) {
  const log = new Log({ db, buildSha: BUILD, now: () => clock.now });
  setSessionClock(() => clock.now);
  const text: TextProvider = createTextProvider({ db, provider: null, apiKey: null });
  const memory = new Memory(db, log);
  const reviews = new ReviewStore({ db, log, scheduler: getScheduler, clock: () => ({ now: clock.now }) });
  const backup = new Backup(db, {} as CryptoLike, io);
  const reminder = new ReminderService(db);
  const notifier = new Notifier(db, notifications, reminder);
  const today = () => logicalDate(clock.now);
  const activate = () => activateReviews(db, backup, () => ({ now: clock.now, today: today() }));
  return { db, log, text, memory, reviews, backup, notifier, today, activate };
}

function opened(reviews: ReviewStore): ReviewSnapshot {
  const r = reviews.open({ source: WEB });
  if (!r.ok) throw new Error(`open refused: ${r.reason}`);
  return r.snapshot;
}

async function answer(reviews: ReviewStore, rating: 'again' | 'hard' | 'good' | 'easy'): Promise<{ cardId: number; snapshot: ReviewSnapshot }> {
  const s = opened(reviews);
  if (!s.token || !s.current) throw new Error(`no current card (status ${s.status})`);
  const shown = reviews.reveal(s.token, FULL);
  if (!shown.ok) throw new Error(`reveal refused: ${shown.reason}`);
  const r = await reviews.rate(shown.snapshot.token!, rating);
  if (!r.ok) throw new Error(`rate refused: ${r.reason}`);
  return { cardId: s.current.cardId, snapshot: r.snapshot };
}

const rows = (db: SqlDb, table: string) => JSON.stringify(db.all(`SELECT * FROM ${table} ORDER BY rowid`));
const count = (db: SqlDb, sql: string, params: (string | number)[] = []) => db.get<{ n: number }>(sql, params)?.n ?? 0;
const verseIds = (sittings: { book: string; chapter: number; verse: number }[][], i: number): VerseId[] =>
  (sittings[i] ?? []).map((v) => ({ book: v.book, chapter: v.chapter, verse: v.verse }));

beforeEach(() => {
  useSession.setState({
    status: 'loading',
    error: null,
    day: null,
    sealing: false,
    changing: false,
    sealedToday: false,
    readingId: '',
    pendingReading: null,
    justFinishedBook: null,
  });
});

describe('the edition journey (interface-audit S17)', () => {
  it('v14 upgrade → resume → study → learn → Again → seal while waiting → return → undo → restore → correct card', async () => {
    const clock = { now: at(2026, 3, 10, 9) };
    const TODAY = logicalDate(clock.now);
    const db = v14Db(TODAY);
    const legacyBefore = Object.fromEntries(LEGACY_TABLES.map((t) => [t, rows(db, t)]));

    // ── Upgrade: additive migration, old bytes untouched.
    migrate(db);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
    for (const t of LEGACY_TABLES) expect(rows(db, t), t).toBe(legacyBefore[t]);

    const { io, slots, preEditionWrites } = fakeIo();
    const note = fakeNotifications();
    const s = servicesFor(db, clock, io, note.notifications);

    // Before activation nothing is a review card, and the old grader still owns the schedule.
    expect(reviewsInitialised(db)).toBe(false);
    expect(s.memory.due(TODAY).map((p) => p.id)).toEqual([1]);

    // ── A duplicate foreground: two launches race activation. One snapshot, one import.
    const [a, b] = await Promise.all([s.activate(), s.activate()]);
    expect([a.ok, b.ok]).toEqual([true, true]);
    expect(preEditionWrites()).toBe(1);
    expect(count(db, 'SELECT COUNT(*) AS n FROM review_cards')).toBe(1);
    expect(await s.activate()).toMatchObject({ ok: true, already: true, imported: 0 });
    // The pre-edition snapshot is the legacy shape, taken before any card existed.
    const pre = JSON.parse(slots.preEdition!.content) as { payload: { formatVersion: number; tables: Record<string, unknown[]> } };
    expect(pre.payload.formatVersion).toBe(1);
    expect(pre.payload.tables).not.toHaveProperty('review_cards');
    expect(JSON.stringify(pre.payload.tables.meta)).not.toContain(IMPORT_MARKER_KEY);
    // No hidden Leitner grader after activation.
    expect(s.memory.due(TODAY)).toEqual([]);
    expect(() => s.memory.grade(1, 'held', TODAY)).toThrow(/retired/);
    // Activation never touched the trial.
    expect(meta.get(db, 'trial_seed')).toBe('42');

    // ── Resume: the reading the cursor names, at the line the reader left.
    await useSession.getState().load(db, s.log, s.text, TODAY);
    const session = useSession.getState();
    expect(session).toMatchObject({ status: 'ready', book: 'psalms', chapter: 23, sealedToday: false, day: TODAY });
    const place = parsePlace(meta.get(db, PLACE_KEY));
    const anchor = restoreAnchor(place, { book: session.book, sittingIndex: session.sittingIndex, verses: verseIds(session.sittings, session.sittingIndex) }, TODAY);
    expect(anchor).toEqual({ id: { book: 'psalms', chapter: 23, verse: 4 }, fraction: 0.25 });

    // ── Study: a bookmark and a verse note are not learning (save-merge S04: Later is gone).
    clock.now += 2 * MIN;
    expect(saveBookmark(db, { book: 'psalms', chapter: 23, verseStart: 4, verseEnd: 4 }, () => clock.now)).toMatchObject({ ok: true, created: true });
    expect(savePassageNote(db, { id: null, ref: { book: 'psalms', chapter: 23, verseStart: 4, verseEnd: 4 }, text: 'Synthetic note' }, () => clock.now)).toMatchObject({ ok: true });
    expect(count(db, 'SELECT COUNT(*) AS n FROM review_cards')).toBe(1); // neither a bookmark nor a note is learning

    // ── Learn: Add to Memory makes a review card at once (the edition is active).
    const learned = s.memory.add({ book: 'psalms', chapter: 23, verseStart: 1, verseEnd: 1 }, TODAY, () => clock.now);
    expect(learned).toMatchObject({ ok: true });
    expect(count(db, 'SELECT COUNT(*) AS n FROM review_cards')).toBe(2);

    // ── Review: the legacy card is first; Again sends it to a short step.
    clock.now += MIN;
    const lapse = await answer(s.reviews, 'again');
    const lapsedCard = lapse.cardId;
    expect(db.get<{ passage_id: number; mode: string }>('SELECT passage_id, mode FROM review_cards WHERE card_id = ?', [lapsedCard])).toMatchObject({ passage_id: 1, mode: 'fsrs' });
    // The new card next; once it is answered, both wait for a step.
    await answer(s.reviews, 'good');
    const waiting = s.reviews.peek();
    expect(waiting.status).toBe('waiting');
    expect(waiting.current).toBeNull();
    expect(waiting.waitingUntil).toBeGreaterThan(clock.now);

    // ── Seal while a step waits: the seal commits, the nudge is cancelled, the queue is untouched.
    const queueBefore = rows(db, 'review_cards');
    note.scheduled.add(`nudge-${TODAY}`);
    const sealed = await useSession.getState().seal(db, s.log, s.text, TODAY, { readingId: useSession.getState().readingId });
    expect(sealed).toEqual({ ok: true, finishedBook: null });
    await s.notifier.cancelToday(TODAY);
    // memory-reminders S04: the same nudge, cancelled at once and again on the notifier's chain.
    expect(note.cancelled).toEqual([`nudge-${TODAY}`, `nudge-${TODAY}`]);
    expect(rows(db, 'review_cards')).toBe(queueBefore);
    // A second seal (a double tap) is refused without a second row.
    expect(await useSession.getState().seal(db, s.log, s.text, TODAY)).toMatchObject({ ok: false, reason: 'already-sealed' });
    expect(count(db, "SELECT COUNT(*) AS n FROM events WHERE type = 'seal' AND local_date = ?", [TODAY])).toBe(1);
    // A dated headnote belongs to the sealed day.
    const seal = latestSeal(db)!;
    expect(saveDraft(db, { kind: 'headnote', seal }, 'Synthetic headnote', undefined, () => clock.now)).toMatchObject({ ok: true });
    expect(getHeadnote(db, TODAY)?.text).toBe('Synthetic headnote');
    expect(listEntries(db).entries.map((e) => e.kind).sort()).toEqual(['bookmark', 'headnote', 'note']);

    // ── Return after the step: the lapsed card is back, and it is the current one.
    clock.now = waiting.waitingUntil! + MIN;
    const back = s.reviews.refresh();
    if (!back.ok) throw new Error(back.reason);
    expect(back.snapshot.status).toBe('ready');
    expect(back.snapshot.current?.cardId).toBe(lapsedCard);

    // ── Undo the next rating: card, side and queue as they were.
    const beforeRating = db.get<{ revision: number; due_ms: number }>('SELECT revision, due_ms FROM review_cards WHERE card_id = ?', [lapsedCard])!;
    const rated = await answer(s.reviews, 'good');
    expect(rated.cardId).toBe(lapsedCard);
    const undone = s.reviews.undo();
    if (!undone.ok) throw new Error(undone.reason);
    expect(undone.snapshot.current?.cardId).toBe(lapsedCard);
    expect(undone.snapshot.undo).toBeNull();
    const afterUndo = db.get<{ revision: number; due_ms: number }>('SELECT revision, due_ms FROM review_cards WHERE card_id = ?', [lapsedCard])!;
    expect(afterUndo.due_ms).toBe(beforeRating.due_ms);
    expect(afterUndo.revision).toBe(beforeRating.revision + 2); // rated, then undone: never reused
    expect(count(db, "SELECT COUNT(*) AS n FROM review_history WHERE action = 'undone'")).toBe(1);
    expect(s.reviews.undo()).toMatchObject({ ok: false, reason: 'nothing' });

    // ── Restore the pre-edition snapshot: the legacy schedule comes back as the right card.
    clock.now += MIN;
    const listed = await s.backup.listRecoverySnapshots();
    expect(listed.map((l) => l.handle.slot)).toContain('pre-edition');
    await s.backup.restoreRecoverySnapshot({ slot: 'pre-edition' }, undefined, () => clock.now);
    s.reviews.announce();
    expect(reviewsInitialised(db)).toBe(true); // still the edition: imported again in the same transaction
    const cards = db.all<{ passage_id: number; mode: string; due_day: string }>('SELECT passage_id, mode, due_day FROM review_cards');
    expect(cards).toEqual([{ passage_id: 1, mode: 'legacy', due_day: TODAY }]);
    // The reader's own bookmarks and notes are never in an old file, so they stay.
    expect(count(db, 'SELECT COUNT(*) AS n FROM bookmarks')).toBe(1);
    expect(count(db, 'SELECT COUNT(*) AS n FROM passage_notes')).toBe(1);
    // Reading and settings go back with it: today's seal, headnote and the reading cursor are as they were.
    expect(getHeadnote(db, TODAY)).toBeNull();
    expect(count(db, "SELECT COUNT(*) AS n FROM events WHERE type = 'seal' AND local_date = ?", [TODAY])).toBe(0);
    expect(meta.get(db, 'current_chapter')).toBe('23');
    const restored = opened(s.reviews);
    expect(restored.status).toBe('ready');
    expect(restored.current).toMatchObject({ book: 'psalms', chapter: 22, verseStart: 1, verseEnd: 2 });
    expect(restored.undo).toBeNull();
    expect(s.memory.due(TODAY)).toEqual([]);
    expect(meta.get(db, 'trial_seed')).toBe('42');
  });

  it('day rollover: one day change however many foregrounds race it, and undo stays with its day', async () => {
    const clock = { now: at(2026, 5, 4, 21) };
    const DAY1 = logicalDate(clock.now);
    const db = v14Db(DAY1);
    migrate(db);
    const { io } = fakeIo();
    const s = servicesFor(db, clock, io, fakeNotifications().notifications);
    expect((await s.activate()).ok).toBe(true);
    await useSession.getState().load(db, s.log, s.text, DAY1);
    const { cardId } = await answer(s.reviews, 'good');
    expect(s.reviews.peek().undo).toMatchObject({ kind: 'rated', cardId });
    expect((await useSession.getState().seal(db, s.log, s.text, DAY1)).ok).toBe(true);

    // 03:59 is still the same logical day; 04:00 turns it.
    const changes: string[] = [];
    const watch = createDayWatch(DAY1, (d) => changes.push(d), () => logicalDate(clock.now));
    clock.now = at(2026, 5, 5, 3, 59);
    expect(watch.check()).toBeNull();
    expect(s.reviews.undo()).toMatchObject({ ok: true });
    clock.now = at(2026, 5, 5, 4, 0);
    const DAY2 = logicalDate(clock.now);
    expect(DAY2).not.toBe(DAY1);
    // Foreground, timer and wake all fire: the day changes once.
    expect([watch.check(), watch.check(), watch.check()]).toEqual([DAY2, null, null]);
    expect(changes).toEqual([DAY2]);

    // Yesterday's sealed reading stays yesterday's; today opens the next chapter.
    const stale = await useSession.getState().seal(db, s.log, s.text, DAY2);
    expect(stale).toMatchObject({ ok: false, reason: 'stale-day' });
    await useSession.getState().load(db, s.log, s.text, DAY2);
    expect(useSession.getState()).toMatchObject({ day: DAY2, chapter: 24, sealedToday: false });
    // The new day drops the review undo; a refresh twice writes once.
    const first = s.reviews.refresh();
    if (!first.ok) throw new Error(first.reason);
    expect(first.snapshot.day).toBe(DAY2);
    expect(first.snapshot.undo).toBeNull();
    const version = first.snapshot.version;
    const second = s.reviews.refresh();
    expect(second.ok && second.snapshot.version).toBe(version);
  });

  it('a corrupt import changes nothing and leaves the review in place', async () => {
    const clock = { now: at(2026, 7, 14, 10) };
    const TODAY = logicalDate(clock.now);
    const db = v14Db(TODAY);
    migrate(db);
    const fake = fakeIo();
    const s = servicesFor(db, clock, fake.io, fakeNotifications().notifications);
    expect((await s.activate()).ok).toBe(true);
    saveBookmark(db, { book: 'psalms', chapter: 23, verseStart: 1, verseEnd: 1 }, () => clock.now);
    const before = opened(s.reviews);
    const tables = ['events', 'passages', 'meta', 'review_cards', 'review_history', 'review_session', 'bookmarks', 'passage_notes', 'headnotes'];
    const snapshot = tables.map((t) => rows(db, t)).join('|');

    const good = JSON.stringify({ formatVersion: 1, encrypted: false, payload: { formatVersion: 2, exportedAt: 1, schemaVersion: schemaVersion(db), schedulerConfigVersion: 'x', tables: {} } });
    const corrupt: [string, string][] = [
      ['not-json.thread', '{"formatVersion": 1, "encr'],
      ['wrong-shape.thread', JSON.stringify({ hello: 'world' })],
      ['wrong-scheduler.thread', good],
      [
        'dangling-card.thread',
        JSON.stringify({
          formatVersion: 1,
          encrypted: false,
          payload: { formatVersion: 1, exportedAt: 1, tables: { events: [], review_cards: [{ card_id: 1 }] } },
        }),
      ],
    ];
    for (const [name, content] of corrupt) {
      const uri = await fake.io.writeShareFile(name, content);
      await expect(s.backup.restoreFrom(uri, undefined, () => clock.now), name).rejects.toThrow();
      expect(tables.map((t) => rows(db, t)).join('|'), name).toBe(snapshot);
    }
    const after = opened(s.reviews);
    expect(after.current?.cardId).toBe(before.current?.cardId);
    expect(after.version).toBe(before.version);
  });

  it('a year change: a seal after midnight on 31 December counts for the old year, and the queue turns with the new one', async () => {
    const clock = { now: at(2026, 12, 31, 20) };
    const DEC31 = logicalDate(clock.now);
    expect(DEC31).toBe('2026-12-31');
    const db = v14Db(DEC31);
    migrate(db);
    const { io } = fakeIo();
    const s = servicesFor(db, clock, io, fakeNotifications().notifications);
    expect((await s.activate()).ok).toBe(true);
    await useSession.getState().load(db, s.log, s.text, DEC31);
    // The next reading follows the chapter read today.
    const nextChapter = useSession.getState().portionChapters.at(-1)! + 1;
    const { cardId } = await answer(s.reviews, 'easy'); // a later day
    const due = db.get<{ due_day: string }>('SELECT due_day FROM review_cards WHERE card_id = ?', [cardId])!.due_day;
    expect(due > DEC31).toBe(true);

    // 00:30 on 1 January still belongs to 31 December.
    clock.now = at(2027, 1, 1, 0, 30);
    expect(logicalDate(clock.now)).toBe(DEC31);
    expect((await useSession.getState().seal(db, s.log, s.text, DEC31)).ok).toBe(true);
    expect(db.get<{ local_date: string }>("SELECT local_date FROM events WHERE type = 'seal' ORDER BY id DESC LIMIT 1")?.local_date).toBe(DEC31);

    // The new year opens the next chapter, and the card comes due on its own day.
    const changes: string[] = [];
    const watch = createDayWatch(DEC31, (d) => changes.push(d), () => logicalDate(clock.now));
    clock.now = at(2027, 1, 1, 9);
    expect(watch.check()).toBe('2027-01-01');
    await useSession.getState().load(db, s.log, s.text, '2027-01-01');
    expect(useSession.getState()).toMatchObject({ day: '2027-01-01', chapter: nextChapter, sealedToday: false });
    const [y, m, d] = due.split('-').map(Number);
    clock.now = at(y, m, d, 9);
    const r = s.reviews.refresh();
    if (!r.ok) throw new Error(r.reason);
    expect(r.snapshot.day).toBe(due);
    expect(r.snapshot.current?.cardId).toBe(cardId);
  });

  it('a short chapter is read alone: Psalm 117 never merges forward, and sealing moves to 118', async () => {
    const clock = { now: at(2026, 8, 20, 9) };
    const TODAY = logicalDate(clock.now);
    const db = v14Db(TODAY);
    migrate(db);
    // Psalm 117 has two verses. The old dose merged it into Psalm 118; a day is now one chapter.
    meta.set(db, 'current_chapter', '117');
    meta.set(db, 'dose', 'half_sitting');
    const { io } = fakeIo();
    const s = servicesFor(db, clock, io, fakeNotifications().notifications);
    expect((await s.activate()).ok).toBe(true);
    await useSession.getState().load(db, s.log, s.text, TODAY);
    const session = useSession.getState();
    expect(session.portionChapters).toEqual([117]);
    const verses = verseIds(session.sittings, 0);
    expect(verses.map((v) => v.chapter)).toEqual([117, 117]);

    expect((await useSession.getState().seal(db, s.log, s.text, TODAY)).ok).toBe(true);
    expect(meta.get(db, 'current_chapter')).toBe('118');
  });

  it('finishing a book offers nothing to learn: its bookmarks stay and Memory is untouched (save-merge S03)', async () => {
    const clock = { now: at(2026, 8, 21, 9) };
    const TODAY = logicalDate(clock.now);
    const db = v14Db(TODAY);
    migrate(db);
    meta.set(db, 'current_book', 'jude');
    meta.set(db, 'current_chapter', '1');
    const { io } = fakeIo();
    const s = servicesFor(db, clock, io, fakeNotifications().notifications);
    expect((await s.activate()).ok).toBe(true);
    await useSession.getState().load(db, s.log, s.text, TODAY);
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'jude', chapter: 1 });
    // Two synthetic bookmarks in Jude, then the last chapter is sealed.
    expect(saveBookmark(db, { book: 'jude', chapter: 1, verseStart: 3, verseEnd: 3 }, () => clock.now)).toMatchObject({ ok: true, created: true });
    expect(saveBookmark(db, { book: 'jude', chapter: 1, verseStart: 24, verseEnd: 25 }, () => clock.now)).toMatchObject({ ok: true, created: true });
    const bookmarksBefore = rows(db, 'bookmarks');
    const passagesBefore = rows(db, 'passages');
    const cardsBefore = rows(db, 'review_cards');
    clock.now += MIN;
    const sealed = await useSession.getState().seal(db, s.log, s.text, TODAY, { readingId: useSession.getState().readingId });
    expect(sealed).toEqual({ ok: true, finishedBook: 'jude' });
    // Both are still bookmarks; nothing was offered, started or moved into Memory.
    expect(rows(db, 'bookmarks')).toBe(bookmarksBefore);
    expect(rows(db, 'passages')).toBe(passagesBefore);
    expect(rows(db, 'review_cards')).toBe(cardsBefore);
    expect(listEntries(db).entries.filter((e) => e.kind === 'bookmark')).toHaveLength(2);
    expect(meta.get(db, 'book_end_offer_done')).toBeNull();
  });

  // end-of-book S01 — the demo, both ways.
  async function finishJude(clock: { now: number }) {
    const TODAY = logicalDate(clock.now);
    const db = v14Db(TODAY);
    migrate(db);
    meta.set(db, 'current_book', 'jude');
    meta.set(db, 'current_chapter', '1');
    const { io } = fakeIo();
    const s = servicesFor(db, clock, io, fakeNotifications().notifications);
    expect((await s.activate()).ok).toBe(true);
    await useSession.getState().load(db, s.log, s.text, TODAY);
    clock.now += MIN;
    expect(await useSession.getState().seal(db, s.log, s.text, TODAY, { readingId: useSession.getState().readingId })).toEqual({ ok: true, finishedBook: 'jude' });
    return { db, s, TODAY };
  }
  const relaunch = () => useSession.setState({ status: 'loading', day: null, sealedToday: false, sittings: [], justFinishedBook: null, pendingReading: null });
  const ruthStarts = (db: SqlDb) => db.all<{ local_date: string }>(`SELECT local_date FROM events WHERE type = 'book_start' AND book = 'ruth'`);

  it('end-of-book: seal Jude → choose Ruth → the next day Ruth 1 opens', async () => {
    const clock = { now: at(2026, 8, 22, 9) };
    const { db, s, TODAY } = await finishJude(clock);
    expect(useSession.getState()).toMatchObject({ justFinishedBook: 'jude', nextBookNeeded: true });
    const preview = previewReadingChange({ book: 'ruth', chapter: 1 });
    expect(preview).toMatchObject({ ok: true, when: 'next' });
    expect(await makeReading({ book: 'ruth', chapter: 1 }, preview.ok ? preview.token : '')).toEqual({ ok: true, when: 'next' });
    expect(ruthStarts(db)).toEqual([]);

    clock.now += DAY;
    relaunch();
    const tomorrow = logicalDate(clock.now);
    await useSession.getState().load(db, s.log, s.text, tomorrow);
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'ruth', chapter: 1, sealedToday: false });
    expect(ruthStarts(db)).toEqual([{ local_date: tomorrow }]);
    expect(meta.get(db, AWAITING_NEXT_BOOK_KEY)).toBe('');
    expect(tomorrow > TODAY).toBe(true);
  });

  it('end-of-book: seal Jude without choosing → the next day asks, and stays asking → choose → Ruth 1 opens at once', async () => {
    const clock = { now: at(2026, 8, 23, 9) };
    const { db, s } = await finishJude(clock);

    clock.now += DAY;
    const tomorrow = logicalDate(clock.now);
    for (let i = 0; i < 2; i++) {
      relaunch(); // an app kill while choosing
      await useSession.getState().load(db, s.log, s.text, tomorrow);
      expect(useSession.getState()).toMatchObject({ status: 'choosing', book: 'jude', sittings: [] });
    }
    // The once-a-day notification sync runs while it waits (Flow accepts 'choosing').
    await s.notifier.sync(tomorrow);
    expect(ruthStarts(db)).toEqual([]);

    const preview = previewReadingChange({ book: 'ruth', chapter: 1 });
    expect(preview).toMatchObject({ ok: true, when: 'today' });
    expect(await makeReading({ book: 'ruth', chapter: 1 }, preview.ok ? preview.token : '')).toEqual({ ok: true, when: 'today' });
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'ruth', chapter: 1, day: tomorrow });
    expect(ruthStarts(db)).toEqual([{ local_date: tomorrow }]);
    expect(meta.get(db, 'next_book')).toBe(''); // the v14 queue (Ruth) used up by the choice
    clock.now += MIN;
    expect((await useSession.getState().seal(db, s.log, s.text, tomorrow, { readingId: useSession.getState().readingId })).ok).toBe(true);
  });
});

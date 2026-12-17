import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SqlDb, SqlParam } from '../src/log/db';
import { Log, meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import type { ReviewCardRow, ReviewHistoryRow } from '../src/log/types';
import { importLegacy } from '../src/memory/importLegacy';
import { Memory } from '../src/memory/memory';
import { ReviewStore, type ReviewSnapshot, type ReviewToken } from '../src/memory/reviewStore';
import { createScheduler, getScheduler } from '../src/memory/scheduler';
import { useMemoryEpoch } from '../src/state/memoryEpoch';
import { openTestDb } from './util/testDb';

// The review store (docs/plans/interface-audit, S08): every rating, undo and
// card action changes card, event, history and session in one transaction.
const NY = 'America/New_York';
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const T = Date.UTC(2026, 6, 14, 13, 0); // 09:00 EDT, logical 2026-07-14
const TODAY = '2026-07-14';
const NEXT_DAY = Date.UTC(2026, 6, 15, 8, 0); // 04:00 EDT, logical 2026-07-15
const WEB = 'WEB';
const COMPLETE = { source: WEB, complete: true };

const OTHER_TABLES = ['days', 'probes', 'cue', 'bandit', 'decisions', 'exp_phases', 'srbai', 'reports', 'partner'];
const STORE_TABLES = ['review_cards', 'review_history', 'review_session', 'events', 'meta', 'passages'];

interface Fixture {
  raw: SqlDb;
  db: SqlDb;
  log: Log;
  memory: Memory;
  store: ReviewStore;
  fault: { match: RegExp | null };
  clock: { now: number };
  dump: (tables?: string[]) => string;
  reopen: () => ReviewStore;
}

/** A strict driver: a nested tx throws (expo-sqlite cannot nest), and writes can be made to fail. */
function setup(opts: { learned?: number; scheduler?: () => ReturnType<typeof getScheduler> } = {}): Fixture {
  const raw = openTestDb();
  migrate(raw);
  const fault = { match: null as RegExp | null };
  let depth = 0;
  const db: SqlDb = {
    run(sql: string, params?: SqlParam[]) {
      if (fault.match && fault.match.test(sql)) throw new Error(`injected fault: ${sql.slice(0, 40)}`);
      raw.run(sql, params);
    },
    all: (sql, params) => raw.all(sql, params),
    get: (sql, params) => raw.get(sql, params),
    tx(fn) {
      if (depth > 0) throw new Error('nested SqlDb.tx');
      depth++;
      try {
        raw.tx(fn);
      } finally {
        depth--;
      }
    },
  };
  const clock = { now: T };
  const log = new Log({ db, buildSha: 'test-sha', now: () => clock.now });
  const memory = new Memory(db, log);
  // Learned before activation: imported as legacy cards due today.
  for (let i = 0; i < (opts.learned ?? 2); i++) {
    memory.add({ book: 'psalms', chapter: 23, verseStart: i + 1, verseEnd: i + 1 }, TODAY, () => T - DAY + i);
  }
  db.tx(() => void importLegacy(db, { now: T - HOUR, today: TODAY }));
  const make = () =>
    new ReviewStore({
      db,
      log,
      scheduler: opts.scheduler ?? getScheduler,
      clock: () => ({ now: clock.now, timeZone: NY }),
    });
  const dump = (tables = STORE_TABLES) => JSON.stringify(tables.map((t) => raw.all(`SELECT * FROM ${t} ORDER BY rowid`)));
  return { raw, db, log, memory, store: make(), fault, clock, dump, reopen: make };
}

function opened(f: Fixture, source: string | null = WEB): ReviewSnapshot {
  const r = f.store.open({ source });
  if (!r.ok) throw new Error(`open refused: ${r.reason}`);
  return r.snapshot;
}

function tokenOf(s: ReviewSnapshot): ReviewToken {
  if (!s.token) throw new Error('no current card');
  return s.token;
}

function revealed(f: Fixture): ReviewSnapshot {
  const s = opened(f);
  const r = f.store.reveal(tokenOf(s), COMPLETE);
  if (!r.ok) throw new Error(`reveal refused: ${r.reason}`);
  return r.snapshot;
}

const card = (f: Fixture, id: number) => f.raw.get<ReviewCardRow>('SELECT * FROM review_cards WHERE card_id = ?', [id])!;
const history = (f: Fixture) => f.raw.all<ReviewHistoryRow>('SELECT * FROM review_history ORDER BY id');
const eventsOf = (f: Fixture, type: string) => f.raw.all<{ id: number }>('SELECT id FROM events WHERE type = ? ORDER BY id', [type]);

describe('open, resume and exit', () => {
  it('derives the queue, persists ids only, and resumes the same card and side after a restart', () => {
    const f = setup();
    const before = f.dump();
    const peeked = f.store.peek();
    expect(f.dump()).toBe(before); // peek never writes
    expect(peeked.version).toBe(0);
    const s = revealed(f);
    expect(s.side).toBe('back');
    expect(s.version).toBe(2);
    const row = f.raw.get<Record<string, unknown>>('SELECT * FROM review_session WHERE id = 1')!;
    expect(JSON.stringify(row)).not.toMatch(/LORD|shepherd|text/i);
    expect(row.source).toBe(WEB);

    const exited = f.store.exit();
    expect(exited.ok).toBe(true);
    const again = f.reopen().open({ source: WEB });
    if (!again.ok) throw new Error('reopen');
    expect(again.snapshot.current?.cardId).toBe(s.current?.cardId);
    expect(again.snapshot.side).toBe('back');
    expect(again.snapshot.version).toBe(s.version); // nothing changed, nothing written
  });

  it('a change of translation while the answer shows turns the card face down', () => {
    const f = setup();
    revealed(f);
    const s = f.store.open({ source: 'ESV' });
    if (!s.ok) throw new Error('open');
    expect(s.snapshot.side).toBe('front');
    expect(s.snapshot.source).toBe('ESV');
  });

  it('reveal needs the complete range in the session translation; a stale reveal is refused', () => {
    const f = setup();
    const s = opened(f);
    const before = f.dump();
    expect(f.store.reveal(tokenOf(s), { source: WEB, complete: false })).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(f.store.reveal(tokenOf(s), { source: 'NIV', complete: true })).toMatchObject({ ok: false, reason: 'stale' });
    expect(f.store.reveal({ ...tokenOf(s), version: s.version - 1 }, COMPLETE)).toMatchObject({ ok: false, reason: 'stale' });
    expect(f.store.reveal({ ...tokenOf(s), revision: 99 }, COMPLETE)).toMatchObject({ ok: false, reason: 'stale' });
    expect(f.dump()).toBe(before);
    // An edit while the question loads makes the token stale too.
    const passageId = s.current!.passageId;
    f.memory.editRange(passageId, s.current!.verseStart, s.current!.verseEnd + 1, () => f.clock.now);
    expect(f.store.reveal(tokenOf(s), COMPLETE)).toMatchObject({ ok: false, reason: 'stale' });
    expect(f.store.reveal(tokenOf(s), COMPLETE)).not.toMatchObject({ ok: true });
  });
});

describe('rate', () => {
  it('writes card, event, linked history and the next session together', async () => {
    const f = setup();
    const s = revealed(f);
    const id = s.current!.cardId;
    const r = await f.store.rate(tokenOf(s), 'good');
    if (!r.ok) throw new Error(r.reason);
    const row = card(f, id);
    expect(row).toMatchObject({ mode: 'fsrs', revision: 1 });
    const [h] = history(f);
    const [e] = eventsOf(f, 'recall_graded');
    expect(h).toMatchObject({ card_id: id, action: 'rated', rating: 'good', event_id: e.id, day: TODAY });
    expect(JSON.parse(h.before_json!).revision).toBe(0);
    expect(JSON.parse(h.after_json!).revision).toBe(1);
    expect(r.snapshot.version).toBe(s.version + 1);
    expect(r.snapshot.current?.cardId).not.toBe(id);
    expect(r.snapshot.side).toBe('front');
    expect(r.snapshot.undo).toMatchObject({ kind: 'rated', cardId: id });
  });

  it('refuses a rating before the answer is shown', async () => {
    const f = setup();
    const s = opened(f);
    const before = f.dump();
    expect(await f.store.rate(tokenOf(s), 'good')).toMatchObject({ ok: false, reason: 'not-revealed' });
    expect(f.dump()).toBe(before);
  });

  it('simultaneous taps and a repeated tap commit once', async () => {
    const f = setup();
    const s = revealed(f);
    const [a, b] = await Promise.all([f.store.rate(tokenOf(s), 'good'), f.store.rate(tokenOf(s), 'easy')]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(await f.store.rate(tokenOf(s), 'good')).toMatchObject({ ok: false, reason: 'stale' });
    expect(history(f)).toHaveLength(1);
    expect(eventsOf(f, 'recall_graded')).toHaveLength(1);
  });

  it('a second store on the same database is stopped by the session version', async () => {
    const f = setup();
    const s = revealed(f);
    const other = f.reopen();
    expect((await other.rate(tokenOf(s), 'good')).ok).toBe(true);
    expect(await f.store.rate(tokenOf(s), 'hard')).toMatchObject({ ok: false, reason: 'stale' });
    expect(history(f)).toHaveLength(1);
  });

  it('refreshes stale interval labels instead of committing them', async () => {
    const f = setup();
    const s = revealed(f);
    const p = await f.store.preview(tokenOf(s));
    if (!p.ok) throw new Error(p.reason);
    const before = f.dump();
    const shown = { ...p.choices, good: { ...p.choices.good, label: '99d' } };
    const r = await f.store.rate(tokenOf(s), 'good', { shown });
    expect(r).toMatchObject({ ok: false, reason: 'changed' });
    if (r.ok || r.reason !== 'changed') return;
    expect(r.choices?.good.label).toBe(p.choices.good.label);
    expect(f.dump()).toBe(before);
    expect((await f.store.rate(tokenOf(s), 'good', { shown: p.choices })).ok).toBe(true);
  });

  it('preview writes nothing', async () => {
    const f = setup();
    const s = revealed(f);
    const before = f.dump();
    const p = await f.store.preview(tokenOf(s));
    expect(p.ok).toBe(true);
    expect(f.dump()).toBe(before);
  });

  it('a rating after the logical day turned is refused until the queue is refreshed', async () => {
    const f = setup();
    const s = revealed(f);
    f.clock.now = NEXT_DAY + 2 * DAY;
    const before = f.dump();
    expect(await f.store.rate(tokenOf(s), 'good')).toMatchObject({ ok: false, reason: 'expired' });
    expect(f.dump()).toBe(before);
  });

  it('fails closed on a damaged model or a clock behind the last review', async () => {
    const f = setup();
    let s = revealed(f);
    const id = s.current!.cardId;
    f.raw.run("UPDATE review_cards SET mode = 'fsrs', state = 2, card_json = '{\"cardId\":\"999\"}' WHERE card_id = ?", [id]);
    let before = f.dump();
    expect(await f.store.rate(tokenOf(s), 'good')).toMatchObject({ ok: false, reason: 'error' });
    expect(f.dump()).toBe(before);

    const g = setup({ learned: 1 });
    s = revealed(g);
    const first = await g.store.rate(tokenOf(s), 'again');
    if (!first.ok) throw new Error(first.reason);
    g.clock.now = T + 11 * MIN;
    s = revealed(g);
    g.clock.now = T - MIN; // the device clock jumped behind the last review
    before = g.dump();
    expect(await g.store.rate(tokenOf(s), 'good')).toMatchObject({ ok: false, reason: 'clock' });
    expect(g.dump()).toBe(before);
  });

  it('a failed scheduler load writes nothing and the retry succeeds', async () => {
    let calls = 0;
    const load = createScheduler(async (config) => {
      calls++;
      if (calls === 1) throw new Error('model module failed to load');
      const { DefaultScheduler } = await import('ts-fsrs');
      return DefaultScheduler(config);
    });
    const f = setup({ scheduler: load });
    const s = revealed(f);
    const before = f.dump();
    expect(await f.store.rate(tokenOf(s), 'good')).toMatchObject({ ok: false, reason: 'error' });
    expect(f.dump()).toBe(before);
    expect((await f.store.rate(tokenOf(s), 'good')).ok).toBe(true);
  });
});

describe('a failure at any write changes nothing', () => {
  const WRITES = [/UPDATE review_cards/, /INSERT INTO events/, /INSERT INTO review_history/, /review_session/];

  for (const match of WRITES) {
    it(`rate, undo and bury roll back when ${match.source} fails, then retry`, async () => {
      const f = setup();
      const s = revealed(f);
      const snapshotBefore = f.store.peek();
      let before = f.dump();
      f.fault.match = match;
      expect(await f.store.rate(tokenOf(s), 'good')).toMatchObject({ ok: false, reason: 'error' });
      expect(f.dump()).toBe(before);
      expect(f.store.peek()).toEqual(snapshotBefore); // the visible card did not advance
      f.fault.match = null;
      expect((await f.store.rate(tokenOf(s), 'good')).ok).toBe(true);

      before = f.dump();
      f.fault.match = match;
      expect(f.store.undo()).toMatchObject({ ok: false, reason: 'error' });
      expect(f.dump()).toBe(before);
      f.fault.match = null;
      const undone = f.store.undo();
      expect(undone.ok).toBe(true);

      const now = opened(f);
      before = f.dump();
      f.fault.match = match;
      expect(f.store.bury(tokenOf(now))).toMatchObject({ ok: false, reason: 'error' });
      expect(f.dump()).toBe(before);
      f.fault.match = null;
      expect(f.store.bury(tokenOf(now)).ok).toBe(true);
    });
  }
});

describe('undo', () => {
  it('restores schedule, side, queue, admissions and rung with fresh revisions, and appends only', async () => {
    const f = setup({ learned: 1 });
    // A newly admitted card, so the admission count moves too.
    const added = f.memory.add({ book: 'john', chapter: 3, verseStart: 16, verseEnd: 16 }, TODAY, () => T);
    if (!added.ok) throw new Error('add');
    let s = revealed(f);
    const firstId = s.current!.cardId;
    const r1 = await f.store.rate(tokenOf(s), 'good');
    if (!r1.ok) throw new Error(r1.reason);
    s = f.store.reveal(tokenOf(r1.snapshot), COMPLETE).ok ? f.store.peek() : r1.snapshot;
    const newId = s.current!.cardId;
    expect(newId).not.toBe(firstId);
    const queueBefore = s.ids;
    const cardBefore = card(f, newId);
    const admissionsBefore = s.admitted;
    const r2 = await f.store.rate(tokenOf(s), 'again');
    if (!r2.ok) throw new Error(r2.reason);
    expect(r2.snapshot.admitted).toBe(admissionsBefore + 1);
    const historyBefore = JSON.stringify(history(f));
    const eventsBefore = JSON.stringify(f.raw.all('SELECT * FROM events ORDER BY id'));

    const u = f.store.undo();
    if (!u.ok) throw new Error(u.reason);
    const restored = card(f, newId);
    expect({ ...restored, revision: 0, updated_at: 0 }).toEqual({ ...cardBefore, revision: 0, updated_at: 0 });
    expect(restored.revision).toBe(cardBefore.revision + 2);
    expect(u.snapshot.current?.cardId).toBe(newId);
    expect(u.snapshot.current?.revision).toBe(restored.revision);
    expect(u.snapshot.side).toBe('back');
    expect(u.snapshot.ids).toEqual(queueBefore);
    expect(u.snapshot.admitted).toBe(admissionsBefore);
    expect(u.snapshot.undo).toBeNull();

    // Earlier rows are untouched; one compensating event and one linked row are appended.
    const all = history(f);
    expect(JSON.stringify(all.slice(0, -1))).toBe(historyBefore);
    const ev = f.raw.all('SELECT * FROM events ORDER BY id');
    expect(JSON.stringify(ev.slice(0, -1))).toBe(eventsBefore);
    const [undoneEvent] = eventsOf(f, 'recall_undone');
    const ratedEvent = eventsOf(f, 'recall_graded').at(-1)!;
    expect(all.at(-1)).toMatchObject({ action: 'undone', card_id: newId, event_id: undoneEvent.id, linked_event_id: ratedEvent.id });
    expect(f.store.undo()).toMatchObject({ ok: false, reason: 'nothing' }); // a double tap
  });

  it('takes back the rating of the last card', async () => {
    const f = setup({ learned: 1 });
    const s = revealed(f);
    const r = await f.store.rate(tokenOf(s), 'easy');
    if (!r.ok) throw new Error(r.reason);
    expect(r.snapshot.current).toBeNull();
    expect(r.snapshot.status).toBe('done');
    const u = f.store.undo();
    if (!u.ok) throw new Error(u.reason);
    expect(u.snapshot.current?.cardId).toBe(s.current!.cardId);
    expect(u.snapshot.status).toBe('ready');
    expect(card(f, s.current!.cardId).mode).toBe('legacy');
  });

  it('survives exit and a same-day restart', async () => {
    const f = setup();
    const s = revealed(f);
    await f.store.rate(tokenOf(s), 'good');
    f.store.exit();
    const restarted = f.reopen();
    expect(restarted.peek().undo).toMatchObject({ kind: 'rated' });
    expect(restarted.undo().ok).toBe(true);
  });

  it('is dropped by a rollover, a conflicting edit or a reset', async () => {
    const roll = setup();
    let s = revealed(roll);
    await roll.store.rate(tokenOf(s), 'good');
    roll.clock.now = NEXT_DAY + HOUR;
    const refreshed = roll.store.refresh();
    if (!refreshed.ok) throw new Error('refresh');
    expect(refreshed.snapshot.undo).toBeNull();
    expect(refreshed.snapshot.day).toBe('2026-07-15');
    expect(roll.store.undo()).toMatchObject({ ok: false, reason: 'nothing' });

    const late = setup();
    s = revealed(late);
    await late.store.rate(tokenOf(s), 'good');
    late.clock.now = NEXT_DAY + HOUR; // not yet refreshed
    expect(late.store.undo()).toMatchObject({ ok: false, reason: 'expired' });

    const edit = setup();
    s = revealed(edit);
    const r = await edit.store.rate(tokenOf(s), 'good');
    if (!r.ok) throw new Error(r.reason);
    edit.memory.editRange(s.current!.passageId, s.current!.verseStart, s.current!.verseEnd + 2, () => edit.clock.now);
    expect(edit.store.undo().ok).toBe(false);
    expect(edit.store.peek().undo).toBeNull();

    const reset = setup();
    s = revealed(reset);
    await reset.store.rate(tokenOf(s), 'good');
    reset.memory.reset(s.current!.passageId, TODAY, () => reset.clock.now);
    expect(reset.store.undo().ok).toBe(false);
  });

  it('never restores a deleted card, even when its passage id is reused', async () => {
    const f = setup({ learned: 1 });
    const s = revealed(f);
    const oldCard = s.current!.cardId;
    const oldPassage = s.current!.passageId;
    await f.store.rate(tokenOf(s), 'good');
    f.memory.remove(oldPassage, () => f.clock.now);
    const added = f.memory.add({ book: 'psalms', chapter: 23, verseStart: 1, verseEnd: 1 }, TODAY, () => f.clock.now);
    if (!added.ok) throw new Error('add');
    expect(added.id).toBe(oldPassage); // SQLite reused the rowid
    const fresh = f.raw.get<ReviewCardRow>('SELECT * FROM review_cards WHERE passage_id = ?', [added.id])!;
    expect(fresh.card_id).toBeGreaterThan(oldCard);
    expect(f.store.undo().ok).toBe(false);
    expect(history(f).filter((h) => h.card_id === fresh.card_id)).toEqual([]);
    expect(history(f).map((h) => h.action)).toEqual(['rated', 'deleted']);
  });
});

describe('pause, bury and resume', () => {
  it('pause and bury leave the queue without touching the schedule, and undo brings the card back', () => {
    const f = setup();
    const s = opened(f);
    const id = s.current!.cardId;
    const before = card(f, id);
    const b = f.store.bury(tokenOf(s));
    if (!b.ok) throw new Error(b.reason);
    expect(card(f, id)).toMatchObject({ buried_until: '2026-07-15', due_day: before.due_day, revision: 1 });
    expect(b.snapshot.ids).not.toContain(id);
    expect(eventsOf(f, 'recall_buried')).toHaveLength(1);
    const u = f.store.undo();
    if (!u.ok) throw new Error(u.reason);
    expect(card(f, id)).toMatchObject({ buried_until: null, revision: 2 });
    expect(u.snapshot.current?.cardId).toBe(id);

    const p = f.store.pause(tokenOf(u.snapshot));
    if (!p.ok) throw new Error(p.reason);
    expect(card(f, id).paused).toBe(1);
    expect(p.snapshot.counts.paused).toBe(1);
    expect(f.store.resumeCard({ cardId: id, revision: card(f, id).revision }).ok).toBe(true);
    expect(card(f, id).paused).toBe(0);
    expect(f.store.peek().undo).toBeNull();
    expect(history(f).map((h) => h.action)).toEqual(['buried', 'undone', 'paused', 'resumed']);
    expect(eventsOf(f, 'recall_paused')).toHaveLength(1);
    expect(eventsOf(f, 'recall_resumed')).toHaveLength(1);
  });

  it('a stale card action is refused', () => {
    const f = setup();
    const s = opened(f);
    expect(f.store.pause({ ...tokenOf(s), revision: 5 })).toMatchObject({ ok: false, reason: 'stale' });
    expect(f.store.resumeCard({ cardId: s.current!.cardId, revision: 0 })).toMatchObject({ ok: false, reason: 'not-ready' });
  });
});

describe('presentation', () => {
  it('logs recall_shown once per real presentation, not for overviews or resumed re-renders', async () => {
    const f = setup({ learned: 1 });
    f.store.peek();
    let s = opened(f);
    expect(eventsOf(f, 'recall_shown')).toHaveLength(0);
    expect(f.store.present(tokenOf(s)).ok).toBe(true);
    f.store.present(tokenOf(s));
    f.reopen().present(tokenOf(f.reopen().peek()));
    expect(eventsOf(f, 'recall_shown')).toHaveLength(1);

    s = revealed(f);
    await f.store.rate(tokenOf(s), 'again');
    f.clock.now = T + 11 * MIN;
    s = opened(f);
    f.store.present(tokenOf(s));
    expect(eventsOf(f, 'recall_shown')).toHaveLength(2);
  });
});

describe('isolation', () => {
  it('has zero seal, dose, probe, seed or notification effects', async () => {
    const f = setup();
    f.raw.run("INSERT INTO days (local_date, sealed, dose) VALUES ('2026-07-13', 1, 'full_chapter')");
    f.raw.run("INSERT INTO probes (local_date, fired) VALUES ('2026-07-14', 0)");
    meta.set(f.raw, 'trial_seed', '12345');
    meta.set(f.raw, 'dose', 'full_chapter');
    const others = f.dump(OTHER_TABLES);
    const metaBefore = f.raw.all<{ key: string; value: string }>('SELECT * FROM meta ORDER BY key');
    const eventsBefore = f.raw.all<{ id: number }>('SELECT id FROM events').length;

    let s = revealed(f);
    f.store.present(tokenOf(s));
    await f.store.rate(tokenOf(s), 'again');
    f.store.undo();
    s = opened(f);
    f.store.bury(tokenOf(s));
    s = opened(f);
    f.store.pause(tokenOf(s));
    f.store.refresh();

    expect(f.dump(OTHER_TABLES)).toBe(others);
    const metaAfter = f.raw.all<{ key: string; value: string }>('SELECT * FROM meta ORDER BY key');
    for (const m of metaBefore) {
      if (!m.key.startsWith('review_')) expect(metaAfter).toContainEqual(m);
    }
    expect(metaAfter.filter((m) => !metaBefore.some((b) => b.key === m.key)).every((m) => m.key.startsWith('review_'))).toBe(true);
    const types = f.raw.all<{ type: string }>('SELECT type FROM events ORDER BY id').slice(eventsBefore).map((e) => e.type);
    expect(types.length).toBeGreaterThan(0);
    for (const t of types) expect(t).toMatch(/^recall_(shown|graded|undone|paused|resumed|buried)$/);

    const src = readFileSync(join(__dirname, '..', 'src', 'memory', 'reviewStore.ts'), 'utf8');
    expect(src).not.toMatch(/from '\.\.\/(lab|notify|flow|state|ui|cue)\b|expo-notifications|seal|trial_seed/);
  });
});

describe('memory epoch', () => {
  it('notifies consumers once per committed mutation and keeps the last answer on error', async () => {
    const f = setup();
    const unbind = useMemoryEpoch.getState().bindReviewStore(f.store);
    try {
      const e0 = useMemoryEpoch.getState().epoch;
      const s = revealed(f); // open (writes) + reveal (writes)
      expect(useMemoryEpoch.getState().epoch).toBe(e0 + 2);
      f.store.open({ source: WEB }); // nothing changed: no notice
      f.store.peek();
      expect(useMemoryEpoch.getState().epoch).toBe(e0 + 2);
      await f.store.rate(tokenOf(s), 'good');
      expect(useMemoryEpoch.getState().epoch).toBe(e0 + 3);
      const shown = useMemoryEpoch.getState().review;
      expect(shown?.version).toBe(f.store.peek().version);

      let retried = 0;
      useMemoryEpoch.getState().fail('Could not save that answer.', () => retried++);
      expect(useMemoryEpoch.getState().review).toBe(shown);
      expect(useMemoryEpoch.getState().error?.message).toMatch(/save/);
      expect(useMemoryEpoch.getState().epoch).toBe(e0 + 3);
      useMemoryEpoch.getState().error?.retry();
      expect(retried).toBe(1);
      f.store.undo();
      expect(useMemoryEpoch.getState().error).toBeNull();
      const e1 = useMemoryEpoch.getState().epoch;
      f.memory.reset(f.store.peek().current!.passageId, TODAY, () => f.clock.now); // committed by Memory
      const before = f.dump();
      f.store.announce();
      expect(f.dump()).toBe(before);
      expect(useMemoryEpoch.getState().epoch).toBe(e1 + 1);
    } finally {
      unbind();
    }
  });
});

describe('the new-card batch', () => {
  it("counts only a passage's first introduction: never a reset card, and again after its first rating is undone", async () => {
    const f = setup({ learned: 0 });
    const added = f.memory.add({ book: 'john', chapter: 3, verseStart: 16, verseEnd: 16 }, TODAY, () => T);
    if (!added.ok) throw new Error('add');
    let s = revealed(f);
    let r = await f.store.rate(tokenOf(s), 'easy');
    if (!r.ok) throw new Error(r.reason);
    expect(r.snapshot.admitted).toBe(1);
    expect(f.store.undo().ok).toBe(true);
    expect(f.store.peek().admitted).toBe(0);
    s = f.store.peek(); // undo leaves the answer showing
    expect(s.side).toBe('back');
    r = await f.store.rate(tokenOf(s), 'easy'); // the first introduction again, after its undo
    if (!r.ok) throw new Error(r.reason);
    expect(r.snapshot.admitted).toBe(1);

    f.memory.reset(added.id, TODAY, () => f.clock.now); // a restart, not an introduction
    s = revealed(f);
    expect(s.current?.kind).toBe('new');
    r = await f.store.rate(tokenOf(s), 'good');
    if (!r.ok) throw new Error(r.reason);
    expect(r.snapshot.admitted).toBe(1);
  });

  it('a reset imported card never counts either', async () => {
    const f = setup({ learned: 1 });
    const s0 = opened(f);
    f.memory.reset(s0.current!.passageId, TODAY, () => f.clock.now);
    const s = revealed(f);
    expect(s.current?.kind).toBe('new');
    const r = await f.store.rate(tokenOf(s), 'good');
    if (!r.ok) throw new Error(r.reason);
    expect(r.snapshot.admitted).toBe(0);
  });
});

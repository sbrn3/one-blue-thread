import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildDump, restoreDump } from '../src/backup/dump';
import { Log, deriveDayRow } from '../src/log/log';
import { migrate } from '../src/log/schema';
import {
  clearPickReplayMemo,
  loadOpenCloth,
  loadSealPickState,
  pickReplayMemoSize,
  readWeaveStream,
  resolvePickStream,
  savePick,
  type PickStreamResult,
  type WeaveStreamEvent,
} from '../src/log/tapestry';
import type { SqlDb } from '../src/log/db';
import { eligibleChoices } from '../src/tapestry/choices';
import { drawnPieces, loadCollection, pieceDetail } from '../src/tapestry/collection';
import { wovenCloth } from '../src/tapestry/clothCache';
import type { Canon } from '../src/tapestry/history';
import { panelOf, type Scene, type WeaveSnapshot } from '../src/tapestry/scene';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import { openTestDb } from './util/testDb';
import { pickHistory } from './util/pickHistory';

// tapestry-art S14 review fix 1 — pick replay is incremental. A pick's verdict
// is remembered by its row and the fingerprint of every row before it, so a
// replay only weaves the cloths of picks it has not seen. These tests hold
// the memoised replay to the old algorithm's results, count cloth builds, and
// check that a restore can never be served a stale verdict.

const CANON: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };
const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const full = (r: PickStreamResult) => ({
  picks: [...r.picksBySeal].sort((a, b) => a[0] - b[0]),
  latest: [...r.latestPickIdBySeal].sort((a, b) => a[0] - b[0]),
  ignored: r.ignoredPicks,
});
/** The placement-bearing fields only (pose, support, transform), so drawing tweaks don't move the digest. */
const plan = (r: PickStreamResult) => {
  const f = full(r);
  return {
    picks: f.picks.map(([sid, p]) => [sid, p.eventId, p.verse, p.resolved.key, p.resolved.poseId, p.resolved.supportId, p.resolved.transform]),
    latest: f.latest,
    ignored: f.ignored,
  };
};
/** A cold run: no remembered verdicts, and a scene builder the memo has never seen. */
const cold = (stream: readonly WeaveStreamEvent[]) => {
  clearPickReplayMemo();
  return resolvePickStream(stream, CANON, { buildScene: (w, ch) => wovenCloth(w, ch) });
};
function counting() {
  let builds = 0;
  const buildScene = (w: WeaveSnapshot, ch: number): Scene | null => {
    builds++;
    return wovenCloth(w, ch);
  };
  return { buildScene, builds: () => builds, reset: () => (builds = 0) };
}

// Digests of the pre-S14 algorithm's output (a01ba08) on these histories, taken before the memo existed.
const OLD_PLANS: Record<string, { seed: number; seals: number; books?: string[]; digest: string }> = {
  '1-14': { seed: 1, seals: 14, digest: '4dfe286f491b3b420eab99449962ee5a7ffb27fe70f4409b9de618301c71e656' },
  '7-40': { seed: 7, seals: 40, digest: '8fe2192a603f0986e148ac2dbcdea6a98e0e50d58b8f84d8b1c5b24a9b07ac07' },
  '3-30je': { seed: 3, seals: 30, books: ['james', 'ecclesiastes'], digest: '58fbeeba35e34217a48fa93d358d358a978e50fc88df0f750be42692aeadd092' },
};
const history = (k: string) => {
  const h = OLD_PLANS[k];
  return pickHistory(h.seed, h.seals, h.books).stream;
};

beforeEach(() => clearPickReplayMemo());

describe('tapestry-art S14 — incremental pick replay', { timeout: 120_000 }, () => {
  it('gives the old algorithm’s placements, cold and warm, over histories past the cloth cache', () => {
    for (const k of Object.keys(OLD_PLANS)) {
      const stream = history(k);
      expect(stream.filter((e) => e.type === 'tapestry_pick').length, k).toBeGreaterThan(8);
      const first = cold(stream);
      expect(digest(plan(first)), `${k} cold`).toBe(OLD_PLANS[k].digest);
      const warm = resolvePickStream(stream, CANON);
      expect(digest(full(warm)), `${k} warm`).toBe(digest(full(first)));
      // The histories hold every kind of row the replay must sort out.
      expect(first.ignoredPicks, k).toBeGreaterThan(0);
      expect(first.picksBySeal.size, k).toBeGreaterThan(3);
    }
  });

  it('a log replayed as it grows, row by row, ends where one cold replay does (~40 picks, several books and panels)', () => {
    const stream = history('7-40');
    const books = new Set(stream.filter((e) => e.type === 'seal').map((e) => `${e.book}:${panelOf(e.chapter ?? 1)}`));
    expect(books.size).toBeGreaterThanOrEqual(4);
    const reference = full(cold(stream));
    clearPickReplayMemo();
    let last: PickStreamResult | null = null;
    for (let n = 1; n <= stream.length; n++) last = resolvePickStream(stream.slice(0, n), CANON);
    expect(digest(full(last!))).toBe(digest(reference));
    // Each prefix agrees with its own cold replay too (spot checks).
    for (const n of [5, 17, 31]) {
      const warm = full(resolvePickStream(stream.slice(0, n), CANON));
      expect(digest(warm), `prefix ${n}`).toBe(digest(full(cold(stream.slice(0, n)))));
    }
  });

  it('a replay scoped to one panel resolves exactly that panel’s picks of the full replay', () => {
    const stream = history('7-40');
    const all = cold(stream);
    const panels = new Map<string, { book: string; chapter: number }>();
    for (const p of all.picksBySeal.values()) panels.set(`${p.book}:${panelOf(p.chapter)}`, { book: p.book, chapter: p.chapter });
    expect(panels.size).toBeGreaterThanOrEqual(2);
    for (const [key, only] of panels) {
      clearPickReplayMemo();
      const scoped = resolvePickStream(stream, CANON, { only });
      const expected = [...all.picksBySeal].filter(([, p]) => `${p.book}:${panelOf(p.chapter)}` === key);
      expect(digest([...scoped.picksBySeal]), key).toBe(digest(expected));
      expect(digest([...scoped.latestPickIdBySeal]), key).toBe(digest([...all.latestPickIdBySeal]));
    }
  });

  it('after the first replay, one more seal and pick weaves O(1) cloths, not O(picks)', () => {
    const stream = history('7-40');
    const c = counting();
    resolvePickStream(stream, CANON, { buildScene: c.buildScene });
    expect(c.builds()).toBeGreaterThan(8);
    c.reset();
    resolvePickStream(stream, CANON, { buildScene: c.buildScene });
    expect(c.builds()).toBe(0);
    // A new day: James 5 again, with its oil flask chosen.
    const lastId = stream[stream.length - 1].id;
    const day = '2026-06-01';
    const ts = Date.parse(`${day}T07:00:00Z`);
    const grown: WeaveStreamEvent[] = [
      ...stream,
      { id: lastId + 1, type: 'seal', ts, tz_offset: 0, local_date: day, book: 'james', chapter: 5, sitting: 0, verse_first: 1, verse_last: 20 },
      { id: lastId + 2, type: 'tapestry_pick', ts: ts + 60_000, tz_offset: 0, local_date: day, book: 'james', chapter: 5, sitting: 0, verse_first: 14, verse_last: null },
    ];
    c.reset();
    const after = resolvePickStream(grown, CANON, { buildScene: c.buildScene });
    expect(c.builds()).toBeLessThanOrEqual(1);
    expect(digest(full(after))).toBe(digest(full(cold(grown))));
    // The memo holds one verdict per pick row resolved, nothing per call.
    expect(pickReplayMemoSize()).toBeLessThanOrEqual(grown.filter((e) => e.type === 'tapestry_pick').length);
  });

  it('the journal’s reads on a long log weave a bounded number of cloths per call', () => {
    const db = openTestDb();
    migrate(db);
    let now = 0;
    const log = new Log({ db, buildSha: 'test-sha', now: () => now });
    const { stream } = pickHistory(7, 40);
    for (const e of stream) {
      if (e.type !== 'seal' && e.type !== 'tapestry_pick') continue;
      if (e.type === 'seal' && (e.chapter ?? 0) > bundledChapterCount(e.book ?? '')) continue;
      now = e.ts;
      log.write({ type: e.type, book: e.book, chapter: e.chapter, sitting: e.sitting, verse_first: e.verse_first, verse_last: e.verse_last });
      if (e.type === 'seal') deriveDayRow(db, log, e.local_date);
    }
    const seals = readWeaveStream(db).filter((e) => e.type === 'seal');
    const lastSeal = seals[seals.length - 1];
    const target = { day: lastSeal.local_date, book: lastSeal.book!, chapter: lastSeal.chapter! };
    const c = counting();
    loadSealPickState(db, CANON, target, c.buildScene);
    loadOpenCloth(db, CANON, { day: '2026-12-31', book: 'james', chapter: 5 }, c.buildScene);
    c.reset();
    // Warm: the target's own pre-choice scene, and nothing for the replay.
    loadSealPickState(db, CANON, target, c.buildScene);
    expect(c.builds()).toBe(1);
    c.reset();
    loadOpenCloth(db, CANON, { day: '2026-12-31', book: 'james', chapter: 5 }, c.buildScene);
    expect(c.builds()).toBe(0);
  });

  it('a restore that rewrites rows under the same ids is never served a remembered verdict', () => {
    const a = pickHistory(3, 30, ['james', 'ecclesiastes']).stream;
    // The same ids, but every chosen verse moved to another catalogue verse or cleared.
    const b = a.map((e) => (e.type === 'tapestry_pick' && e.verse_first !== null ? { ...e, verse_first: e.verse_first === 14 ? 18 : null } : e));
    const coldB = full(cold(b));
    clearPickReplayMemo();
    resolvePickStream(a, CANON);
    const size = pickReplayMemoSize();
    expect(size).toBeGreaterThan(0);
    expect(digest(full(resolvePickStream(b, CANON)))).toBe(digest(coldB));
    // One entry per row id: the rewrite replaced A's verdicts, never added beside them.
    expect(pickReplayMemoSize()).toBeLessThanOrEqual(size);
    clearPickReplayMemo();
    expect(pickReplayMemoSize()).toBe(0);
  });

  it('restoreDump over a live database: the journal re-reads the restored picks, not the remembered ones', () => {
    const make = (verse: number) => {
      const db = openTestDb();
      migrate(db);
      let now = Date.UTC(2026, 11, 5, 8);
      const log = new Log({ db, buildSha: 'test-sha', now: () => now });
      for (let ch = 1; ch <= 5; ch++) {
        now = Date.UTC(2026, 11, ch, 8);
        const ids = bundledVerseIds('james', ch);
        log.write({ type: 'seal', book: 'james', chapter: ch, sitting: 0, before_nudge: 1, verses_count: ids.length, verse_first: ids[0], verse_last: ids[ids.length - 1] });
        deriveDayRow(db, log, `2026-12-0${ch}`);
      }
      now += 60_000;
      log.write({ type: 'tapestry_pick', book: 'james', chapter: 5, sitting: 0, verse_first: verse });
      return { db, now: () => now };
    };
    const live = make(14);
    const other = make(18);
    const target = { day: '2026-12-05', book: 'james', chapter: 5 };
    expect(loadSealPickState(live.db, CANON, target)!.currentPick?.verse).toBe(14);
    restoreDump(live.db, buildDump(other.db, other.now, { format: 2 }), { now: other.now });
    // Same row ids, other verse: read fresh, even before the app's own clear on restore.
    const after = loadSealPickState(live.db, CANON, target)!;
    expect(after.currentPick?.verse).toBe(18);
    clearPickReplayMemo();
    expect(digest(loadSealPickState(live.db, CANON, target))).toBe(digest(after));
  });

  it('the app clears the memo on a restore and on a replaced database', () => {
    const root = readFileSync(join(__dirname, '..', 'src/ui/EditionRoot.tsx'), 'utf8');
    expect(root).toMatch(/clearPickReplayMemo\(\);\s*dispatch\(\{ type: 'restored' \}\)/);
    const flow = readFileSync(join(__dirname, '..', 'src/flow/Flow.tsx'), 'utf8');
    expect(flow).toMatch(/useEffect\(\(\) => \{\s*clearTapestryPictures\(\);\s*clearPickReplayMemo\(\);/);
  });
});

describe('tapestry-art S14 — savePick keeps its transaction short', { timeout: 60_000 }, () => {
  function james() {
    const db = openTestDb();
    migrate(db);
    let now = 0;
    const log = new Log({ db, buildSha: 'test-sha', now: () => now });
    for (let ch = 1; ch <= 5; ch++) {
      now = Date.parse(`2026-12-0${ch}T08:00:00Z`);
      const ids = bundledVerseIds('james', ch);
      log.write({ type: 'seal', book: 'james', chapter: ch, sitting: 0, before_nudge: 1, verses_count: ids.length, verse_first: ids[0], verse_last: ids[ids.length - 1] });
      deriveDayRow(db, log, `2026-12-0${ch}`);
    }
    now += 60_000;
    const st = loadSealPickState(db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    const sittingIds = bundledVerseIds('james', 5);
    const offers = eligibleChoices({
      book: 'james',
      chapter: 5,
      sittingIds,
      range: st.expectedSeal.range,
      scene: st.preChoiceScene,
      reservations: st.preChoiceReservations,
      coveredInPanel: st.coveredInPanel,
    });
    const flask = offers.find((o) => o.verse === 14)!;
    expect(flask).toBeTruthy();
    return { db, log, st, offers, flask, sittingIds };
  }
  const picks = (db: SqlDb) => db.all(`SELECT id FROM events WHERE type = 'tapestry_pick'`).length;

  it('weaves nothing inside db.tx: the replay and the placement run before it', () => {
    const { db, st, offers, flask, sittingIds } = james();
    let inTx = false;
    const watched: SqlDb = {
      run: (sql, params) => db.run(sql, params),
      all: (sql, params) => db.all(sql, params),
      get: (sql, params) => db.get(sql, params),
      tx: (fn) => db.tx(() => {
        inTx = true;
        try {
          fn();
        } finally {
          inTx = false;
        }
      }),
    };
    let builds = 0;
    let buildsInTx = 0;
    const buildScene = (w: WeaveSnapshot, ch: number) => {
      builds++;
      if (inTx) buildsInTx++;
      return wovenCloth(w, ch);
    };
    const log = new Log({ db: watched, buildSha: 'test-sha', now: () => Date.parse('2026-12-05T08:05:00Z') });
    const res = savePick(watched, log, st.expectedSeal, st.latestPickId, offers.map((o) => o.verse), 14, flask.previewKey, { canon: CANON, sittingIds, buildScene });
    expect(res.ok).toBe(true);
    expect(builds).toBeGreaterThan(0);
    expect(buildsInTx).toBe(0);
  });

  it('rows that moved between the derivation and the write fail as stale, and nothing is written', () => {
    const { db, st, offers, flask, sittingIds } = james();
    // Something rewrites an earlier row under its id (as a restore would) just as the transaction opens.
    const moved: SqlDb = {
      run: (sql, params) => db.run(sql, params),
      all: (sql, params) => db.all(sql, params),
      get: (sql, params) => db.get(sql, params),
      tx: (fn) => {
        db.run(`UPDATE events SET ts = ts + 1 WHERE type = 'seal' AND chapter = 2`);
        db.tx(fn);
      },
    };
    const log = new Log({ db: moved, buildSha: 'test-sha', now: () => Date.parse('2026-12-05T08:05:00Z') });
    const res = savePick(moved, log, st.expectedSeal, st.latestPickId, offers.map((o) => o.verse), 14, flask.previewKey, { canon: CANON, sittingIds });
    expect(res).toMatchObject({ ok: false, reason: 'stale-pick' });
    expect(picks(db)).toBe(0);
    // A fresh read and save then goes through.
    const again = loadSealPickState(db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    const log2 = new Log({ db, buildSha: 'test-sha', now: () => Date.parse('2026-12-05T08:06:00Z') });
    expect(savePick(db, log2, again.expectedSeal, again.latestPickId, offers.map((o) => o.verse), 14, flask.previewKey, { canon: CANON, sittingIds }).ok).toBe(true);
    expect(picks(db)).toBe(1);
  });
});

// Coordinator follow-up: a year-long reader's first open stays bounded.
describe('tapestry-art S14 — first replay is bounded by the panels drawn', { timeout: 120_000 }, () => {
  const BOOKS = ['james', 'ruth', 'ecclesiastes', 'genesis', 'psalms', 'exodus', 'mark', 'john', 'proverbs', 'isaiah'];
  const long = () => pickHistory(11, 90, BOOKS).stream;
  /** Seals (by id) that own pick rows, per `book:panel`: the most cloths a scoped cold replay of that panel may weave. */
  function pickSealsByPanel(stream: readonly WeaveStreamEvent[]): Map<string, Set<number>> {
    const out = new Map<string, Set<number>>();
    let seal: WeaveStreamEvent | null = null;
    for (const e of stream) {
      if (e.type === 'seal') seal = e;
      else if (e.type === 'tapestry_pick' && seal && seal.book && typeof seal.chapter === 'number') {
        const k = `${seal.book}:${panelOf(seal.chapter)}`;
        (out.get(k) ?? out.set(k, new Set()).get(k)!).add(seal.id);
      }
    }
    return out;
  }

  it('a panel-scoped cold replay weaves only that panel’s own picks, never another’s', () => {
    const stream = long();
    expect(stream.filter((e) => e.type === 'tapestry_pick').length).toBeGreaterThanOrEqual(100);
    const owners = pickSealsByPanel(stream);
    expect(owners.size).toBeGreaterThanOrEqual(8);
    const c = counting();
    for (const [key, sealIds] of owners) {
      const [book, panel] = key.split(':');
      clearPickReplayMemo();
      c.reset();
      resolvePickStream(stream, CANON, { buildScene: c.buildScene, only: { book, chapter: Number(panel) * 20 + 1 } });
      expect(c.builds(), key).toBeLessThanOrEqual(sealIds.size);
    }
    // A panel with no picks weaves nothing, however long the rest of the log.
    clearPickReplayMemo();
    c.reset();
    resolvePickStream(stream, CANON, { buildScene: c.buildScene, only: { book: 'psalms', chapter: 141 } });
    expect(c.builds()).toBe(0);
  });

  it('My tapestries lists ≥10 panels from ~100+ picks weaving no cloth, then only the drawn panels’', () => {
    const stream = long();
    const owners = pickSealsByPanel(stream);
    clearPickReplayMemo();
    const c = counting();
    const col = loadCollection(stream, CANON, { buildScene: c.buildScene });
    expect(col.pieces.length).toBeGreaterThanOrEqual(10);
    // Titles, counts, dates and order: no pick resolved.
    expect(c.builds()).toBe(0);
    const drawn = [...drawnPieces(col.pieces.map((p) => p.key), [])];
    const details = drawn.map((k) => pieceDetail(col, k, CANON));
    const bound = drawn.reduce((n, k) => n + (owners.get(k)?.size ?? 0), 0);
    expect(c.builds()).toBeLessThanOrEqual(bound);
    // Drawing them again weaves nothing more.
    const before = c.builds();
    for (const k of drawn) pieceDetail(col, k, CANON);
    expect(c.builds()).toBe(before);
    // The same pieces and details as the whole replay gives (the pre-S14 path).
    const reference = loadCollection(stream, CANON, { picks: cold(stream) });
    expect(digest(col.pieces)).toBe(digest(reference.pieces));
    expect(digest(details)).toBe(digest(drawn.map((k) => pieceDetail(reference, k, CANON))));
    for (const p of col.pieces) expect(digest(pieceDetail(col, p.key, CANON)), p.key).toBe(digest(pieceDetail(reference, p.key, CANON)));
    // The whole replay stays readable on demand, and agrees.
    expect(digest(full(col.picks))).toBe(digest(full(reference.picks)));
  });
});

// S14 review fix 4 — the target seal's latest pick id counts only its own picks.
describe('tapestry-art S14 — loadSealPickState is bounded to its seal', () => {
  it('reports an earlier seal’s own latest pick, never a later seal’s', () => {
    const db = openTestDb();
    migrate(db);
    let now = 0;
    const log = new Log({ db, buildSha: 'test-sha', now: () => now });
    const seal = (ch: number, day: string) => {
      now = Date.parse(`${day}T08:00:00Z`);
      const ids = bundledVerseIds('james', ch);
      log.write({ type: 'seal', book: 'james', chapter: ch, sitting: 0, before_nudge: 1, verses_count: ids.length, verse_first: ids[0], verse_last: ids[ids.length - 1] });
      deriveDayRow(db, log, day);
    };
    const pick = (ch: number, verse: number | null) => {
      now += 60_000;
      log.write({ type: 'tapestry_pick', book: 'james', chapter: ch, sitting: 0, verse_first: verse });
      return readWeaveStream(db).at(-1)!.id;
    };
    seal(1, '2026-12-01');
    const own = pick(1, 12);
    seal(2, '2026-12-02');
    const later = pick(2, null);
    seal(3, '2026-12-03');
    const first = loadSealPickState(db, CANON, { day: '2026-12-01', book: 'james', chapter: 1 })!;
    expect(first.latestPickId).toBe(own);
    expect(first.latestPickId).not.toBe(later);
    expect(loadSealPickState(db, CANON, { day: '2026-12-02', book: 'james', chapter: 2 })!.latestPickId).toBe(later);
    expect(loadSealPickState(db, CANON, { day: '2026-12-03', book: 'james', chapter: 3 })!.latestPickId).toBeNull();
    // The source has no dead bounding loop left.
    const src = readFileSync(join(__dirname, '..', 'src/log/tapestry.ts'), 'utf8');
    expect(src).not.toMatch(/if \(e\.type === 'seal' && e\.id > seal\.id\) break;/);
  });
});

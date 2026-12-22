import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SqlDb } from '../src/log/db';
import { Log } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { readWeaveEvents, type WeaveEvent } from '../src/log/tapestry';
import {
  awayFor,
  daysAway,
  gapDates,
  gapFacts,
  isLogicalDay,
  journalSnapshot,
  project,
  weaveOf,
  type Canon,
} from '../src/tapestry/history';
import { JAMES, jamesCloth } from '../src/tapestry/james';
import { MAX_PICKS, coursesFor, inspectTargets, lanesFor, linenBounds, linenColumns, picksFor } from '../src/tapestry/linen';
import { breathing, choose, futureCost, grow, overlaps, roomOf, type Box, type Candidate } from '../src/tapestry/placement';
import { W, H, Y0, Y1, boundary, clothKey, drawsOf, groupsOf, pointsOf, repairSpan, type Group, type Scene, type SceneRepair, type WeaveSnapshot } from '../src/tapestry/scene';
import { VALLEY, valleyCloth } from '../src/tapestry/valley';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import { openTestDb } from './util/testDb';

// tapestry-art S07 — the days away. Whole days with no seal anywhere, from
// the stored logical dates of every seal; never a log entry, never a gap
// before the first seal, across books or for the open current day. A pause
// is laid as undyed linen in the cloth and told as text. Synthetic history only.

const canon: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };

let nextId = 1;
/** A seal on a logical day (noon UTC, offset 0, so ts and local_date agree). */
function ev(date: string, chapter: number, book = 'james', range: [number, number] | null = [1, 999]): WeaveEvent {
  return {
    id: nextId++,
    ts: Date.parse(`${date}T12:00:00Z`),
    tz_offset: 0,
    local_date: date,
    book,
    chapter,
    sitting: 0,
    verse_first: range ? range[0] : null,
    verse_last: range ? range[1] : null,
  };
}

const gapsOf = (dates: string[], today?: string) =>
  daysAway(
    dates.map((d, i) => ev(d, (i % 5) + 1)),
    today,
  ).gaps.map((g) => [g.from, g.to, g.days, g.returnEventId === null ? 'open' : 'closed']);

describe('days away: complete days with no seal anywhere (S07)', () => {
  it('counts zero, one, three, seven and 35 missed days, excluding both sealed days', () => {
    expect(gapsOf(['2026-12-11', '2026-12-12', '2026-12-13'])).toEqual([]);
    expect(gapsOf(['2026-12-11', '2026-12-13'])).toEqual([['2026-12-12', '2026-12-12', 1, 'closed']]);
    expect(gapsOf(['2026-12-11', '2026-12-15'])).toEqual([['2026-12-12', '2026-12-14', 3, 'closed']]);
    expect(gapsOf(['2026-12-01', '2026-12-09'])).toEqual([['2026-12-02', '2026-12-08', 7, 'closed']]);
    expect(gapsOf(['2026-10-01', '2026-11-06'])).toEqual([['2026-10-02', '2026-11-05', 35, 'closed']]);
  });

  it('keeps repeated gaps apart, each attributed once to the seal that ended it', () => {
    const events = ['2026-12-01', '2026-12-03', '2026-12-04', '2026-12-08'].map((d, i) => ev(d, i + 1));
    const { gaps, dates } = daysAway(events);
    expect(gaps.map((g) => [g.from, g.to, g.days, g.afterEventId, g.returnEventId])).toEqual([
      ['2026-12-02', '2026-12-02', 1, events[0].id, events[1].id],
      ['2026-12-05', '2026-12-07', 3, events[2].id, events[3].id],
    ]);
    expect(dates).toEqual(['2026-12-01', '2026-12-03', '2026-12-04', '2026-12-08']);
  });

  it('walks leap days, month ends and the new year on the calendar', () => {
    expect(gapsOf(['2028-02-28', '2028-03-01'])).toEqual([['2028-02-29', '2028-02-29', 1, 'closed']]);
    expect(gapsOf(['2027-02-28', '2027-03-01'])).toEqual([]);
    expect(gapsOf(['2026-01-30', '2026-02-02'])).toEqual([['2026-01-31', '2026-02-01', 2, 'closed']]);
    expect(gapsOf(['2026-12-30', '2027-01-02'])).toEqual([['2026-12-31', '2027-01-01', 2, 'closed']]);
  });

  it('never invents time before the first seal, and an open tail never counts the open current day', () => {
    expect(gapsOf([], '2026-12-20')).toEqual([]);
    expect(gapsOf(['2026-12-11'])).toEqual([]);
    expect(gapsOf(['2026-12-11'], '2026-12-11')).toEqual([]);
    expect(gapsOf(['2026-12-11'], '2026-12-12')).toEqual([]);
    expect(gapsOf(['2026-12-11'], '2026-12-15')).toEqual([['2026-12-12', '2026-12-14', 3, 'open']]);
    // A clock behind the last seal, or a malformed today, opens nothing.
    expect(gapsOf(['2026-12-11'], '2026-12-01')).toEqual([]);
    expect(gapsOf(['2026-12-11'], 'Invalid Date')).toEqual([]);
  });

  it('reading another book fills the day: no gap on a book switch', () => {
    const events = [ev('2026-12-11', 1), ev('2026-12-12', 1, 'ecclesiastes'), ev('2026-12-13', 2, 'ecclesiastes'), ev('2026-12-14', 2)];
    expect(daysAway(events).gaps).toEqual([]);
  });

  it('rejects malformed and backwards dates rather than trusting them', () => {
    expect(isLogicalDay('2026-02-30')).toBe(false);
    expect(isLogicalDay('2026-2-3')).toBe(false);
    expect(isLogicalDay(null)).toBe(false);
    expect(isLogicalDay('2028-02-29')).toBe(true);
    const events = [ev('2026-12-11', 1), ev('2026-13-01', 2), ev('2026-12-05', 2), ev('2026-12-12', 3)];
    expect(daysAway(events).gaps).toEqual([]);
    expect(daysAway(events).dates).toEqual(['2026-12-11', '2026-12-12']);
  });

  it('sorts by id, so the stream order of a restore never changes the result', () => {
    const events = [ev('2026-12-11', 1), ev('2026-12-15', 2)];
    expect(daysAway([...events].reverse())).toEqual(daysAway(events));
  });
});

describe('the facts, as text without blame (S07)', () => {
  it('gives the count, local dates and material', () => {
    expect(gapFacts({ from: '2026-12-12', to: '2026-12-14', days: 3, open: false })).toEqual({
      line: '3 days away · 12–14 December',
      material: 'Undyed linen',
    });
    expect(gapFacts({ from: '2026-12-12', to: '2026-12-12', days: 1, open: true })).toEqual({
      line: '1 day away · 12 December',
      material: 'Open warp',
    });
    expect(gapDates('2026-11-30', '2026-12-02')).toBe('30 November – 2 December');
    expect(gapDates('2026-12-31', '2027-01-01')).toBe('31 December 2026 – 1 January 2027');
    expect(gapFacts({ from: '2026-10-02', to: '2026-11-05', days: 35, open: false }).line).toBe('35 days away · 2 October – 5 November');
  });

  it('never scores or reproaches', () => {
    const { line, material } = gapFacts({ from: '2026-12-12', to: '2026-12-14', days: 3, open: false });
    expect(`${line} ${material}`).not.toMatch(/miss|streak|broke|late|behind|fail|skipp/i);
  });
});

// ---------------------------------------------------------------------------
// The real log path: migrated SQLite, the real writer, the bundled WEB.

const dayAt = (date: string) => Date.parse(`${date}T12:00:00Z`);

function setup() {
  const db = openTestDb();
  migrate(db);
  let now = dayAt('2026-12-01');
  const log = new Log({ db, buildSha: 'test-sha', now: () => now });
  const seal = (date: string, book: string, chapter: number) => {
    now = dayAt(date);
    log.write({ type: 'seal', book, chapter, sitting: 0, verse_first: 1, verse_last: bundledVerseIds(book, chapter).at(-1)! });
  };
  return { db, seal };
}

function tables(db: SqlDb): string {
  const names = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
  return JSON.stringify(names.map(({ name }) => [name, db.all(`SELECT * FROM "${name}"`)]));
}

describe('the journal shows the days away (S07, real SQLite)', () => {
  it('the demo: sealed 11 December, back on 15 December, three days of linen in James', () => {
    const { db, seal } = setup();
    seal('2026-12-10', 'james', 1);
    seal('2026-12-11', 'james', 2);
    seal('2026-12-15', 'james', 3);
    const before = tables(db);
    const events = readWeaveEvents(db);
    const day11 = journalSnapshot(events, { day: '2026-12-11', book: 'james', chapter: 2 }, canon);
    const day15 = journalSnapshot(events, { day: '2026-12-15', book: 'james', chapter: 3 }, canon);
    // Projection writes nothing: no event for a missed day, seals unchanged.
    expect(tables(db)).toBe(before);
    expect(db.all<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE type = 'seal'")[0].n).toBe(3);
    if (day11.status !== 'ready' || day15.status !== 'ready') throw new Error('journal');
    expect(day11.weave.repairs).toBeUndefined();
    expect(day15.weave.repairs).toEqual([
      {
        from: '2026-12-12',
        to: '2026-12-14',
        days: 3,
        open: false,
        sites: [
          { chapter: 2, verses: bundledVerseIds('james', 2) },
          { chapter: 3, verses: bundledVerseIds('james', 3) },
        ],
      },
    ]);
    // The returning band starts pale.
    expect(day15.weave.fades).toEqual([{ chapter: 3, verses: bundledVerseIds('james', 3), alpha: 20 / 64 }]);
    const scene = jamesCloth(day15.weave);
    expect(scene.repairs).toHaveLength(1);
    // On the coast's middle field (loom.js terrace), whose run is woven in James 1's band.
    expect(scene.repairs![0]).toMatchObject({ id: '2026-12-12', days: 3, picks: 3, chapter: 1, band: 1, open: false });
  });

  it('another book read in between leaves no linen; a return in another book takes it into that book', () => {
    const { db, seal } = setup();
    seal('2026-12-11', 'james', 1);
    seal('2026-12-12', 'ecclesiastes', 1);
    seal('2026-12-13', 'james', 2);
    seal('2026-12-17', 'ecclesiastes', 2);
    const events = readWeaveEvents(db);
    const james = journalSnapshot(events, { day: '2026-12-13', book: 'james', chapter: 2 }, canon);
    const ecc = journalSnapshot(events, { day: '2026-12-17', book: 'ecclesiastes', chapter: 2 }, canon);
    if (james.status !== 'ready' || ecc.status !== 'ready') throw new Error('journal');
    expect(james.weave.repairs).toBeUndefined();
    expect(james.weave.fades).toBeUndefined();
    // The pause 14–16 December followed James 2; the return was Ecclesiastes 2, so only its new band holds it.
    expect(ecc.weave.repairs).toEqual([
      { from: '2026-12-14', to: '2026-12-16', days: 3, open: false, sites: [{ chapter: 2, verses: bundledVerseIds('ecclesiastes', 2) }] },
    ]);
  });
});

// ---------------------------------------------------------------------------
// Recovery and the open tail

function jamesAway(events: WeaveEvent[], today?: string) {
  const history = project(events, canon);
  const book = history.books.get('james')!;
  return { away: awayFor(book, history, daysAway(events, today)), book, history };
}

describe('recovery and the open tail (S07)', () => {
  it('the returning band is palest and recovers over the next two sealed days', () => {
    const events = [ev('2026-12-01', 1), ev('2026-12-09', 2), ev('2026-12-10', 3), ev('2026-12-11', 4), ev('2026-12-12', 5)];
    const { away } = jamesAway(events);
    expect(away.fades.map((f) => [f.chapter, f.alpha])).toEqual([
      [2, Math.round(0.6 * 0.65 * 64) / 64],
      [3, Math.round(0.38 * 0.65 * 64) / 64],
      [4, Math.round(0.16 * 0.65 * 64) / 64],
    ]);
    const one = jamesAway([ev('2026-12-01', 1), ev('2026-12-03', 2), ev('2026-12-04', 3)]).away;
    expect(one.fades.map((f) => f.chapter)).toEqual([2, 3]);
  });

  it('the open tail sits where the linen will go, and the return closes it in place', () => {
    const before = [ev('2026-12-10', 1), ev('2026-12-11', 2)];
    const open = jamesAway(before, '2026-12-15');
    expect(open.away.repairs).toEqual([
      { from: '2026-12-12', to: '2026-12-14', days: 3, open: true, sites: [{ chapter: 2, verses: bundledVerseIds('james', 2) }] },
    ]);
    const after = [...before, ev('2026-12-15', 3)];
    const closed = jamesAway(after, '2026-12-15');
    expect(closed.away.repairs[0]).toMatchObject({ open: false, days: 3 });
    const openScene = jamesCloth(weaveOf(open.book, canon, open.away));
    const closedScene = jamesCloth(weaveOf(closed.book, canon, closed.away));
    expect(openScene.repairs![0].bounds).toEqual(closedScene.repairs![0].bounds);
    const paints = (s: Scene) => drawsOf(group(s, 'repair/2026-12-12')).map((d) => d.paint);
    expect(paints(openScene)).toContain('#10243d');
    expect(paints(closedScene)).toContain('#c1a883');
    expect(paints(closedScene)).not.toContain('#10243d');
  });
});

// ---------------------------------------------------------------------------
// The scene

function group(scene: Scene, id: string): Group {
  const g = groupsOf(scene.root).find((x) => x.id === id);
  if (!g) throw new Error(`no group ${id}`);
  return g;
}

function jamesSnapshot(chapters: number, extra: Partial<WeaveSnapshot> = {}): WeaveSnapshot {
  return {
    book: 'james',
    chapterTotal: 5,
    chapters: Array.from({ length: chapters }, (_, i) => {
      const ids = bundledVerseIds('james', i + 1);
      return { chapter: i + 1, verseIds: ids, covered: ids, light: ids.map(() => 'dawn' as const) };
    }),
    ...extra,
  };
}

/** Whether two laid repairs' columns overlap (or, with `room`, come within breathing room of each other). */
function columnsClash(p: SceneRepair, q: SceneRepair, room = true): boolean {
  const near = room ? roomOf(p.boxes) : p.boxes;
  return q.boxes.some((c) => near.some((o) => overlaps(o, c)));
}

/** The repair group's position in drawing order, and those of the named layers. */
function orderOf(scene: Scene, ids: string[]): number[] {
  const all = groupsOf(scene.root).map((g) => g.id);
  return ids.map((id) => all.findIndex((g) => g === id || g.startsWith(`${id}/`)));
}

const repair = (from: string, to: string, days: number, chapter: number, open = false) => ({
  from,
  to,
  days,
  open,
  sites: [{ chapter, verses: bundledVerseIds('james', chapter) }],
});

describe('linen in the scene (S07)', () => {
  it('a history with no pause draws exactly as before', () => {
    const plain = jamesCloth(jamesSnapshot(3));
    const empty = jamesCloth(jamesSnapshot(3, { repairs: [], fades: [] }));
    expect(JSON.stringify(empty)).toBe(JSON.stringify(plain));
    expect(plain.repairs).toBeUndefined();
    expect(clothKey(jamesSnapshot(3, { repairs: [], fades: [] }))).toBe(clothKey(jamesSnapshot(3)));
    expect(clothKey(jamesSnapshot(3, { repairs: [repair('2026-12-12', '2026-12-14', 3, 2)] }))).not.toBe(clothKey(jamesSnapshot(3)));
  });

  it('one pick per missed day up to seven; a longer pause keeps seven and its full count', () => {
    expect([1, 3, 7, 8, 35].map(picksFor)).toEqual([1, 3, 7, 7, 7]);
    expect(MAX_PICKS).toBe(7);
    for (const days of [1, 3, 7, 35]) {
      const scene = jamesCloth(jamesSnapshot(3, { repairs: [repair('2026-11-01', '2026-12-05', days, 2)] }));
      const r = scene.repairs![0];
      expect(r.days).toBe(days);
      expect(r.picks).toBe(Math.min(days, 7));
      // One sheen gradient per pick.
      const sheens = new Set(drawsOf(group(scene, 'repair/2026-11-01')).flatMap((d) => (typeof d.paint === 'string' ? [] : [d.paint.id])));
      expect(sheens.size).toBe(Math.min(days, 7));
    }
    expect(coursesFor(1)).toBeCloseTo(0.28);
    expect(coursesFor(3)).toBeCloseTo(0.73);
    expect(coursesFor(7)).toBeCloseTo(0.94);
  });

  it('follows the field terrace inside the woven cloth, never a straight stroke across the picture', () => {
    const scene = jamesCloth(jamesSnapshot(3, { repairs: [repair('2026-12-12', '2026-12-14', 3, 2)] }));
    const r = scene.repairs![0];
    // Woven into the plate (under the woven mask), not laid over it in a band's clip.
    expect(groupsOf(scene.root).some((g) => g.id === 'linen/2026-12-12')).toBe(false);
    const path = groupsOf(scene.root).map((g) => g.id);
    expect(path.indexOf('repair/2026-12-12')).toBeGreaterThan(path.indexOf('woven'));
    // The strip lies between the middle field's two edges at every x.
    const upper = JAMES.terrace!.surface(2);
    const lower = JAMES.terrace!.surface(3);
    for (const [x, y] of pointsOf(r.d)) {
      expect(y).toBeGreaterThanOrEqual(upper(x) - 0.5);
      expect(y).toBeLessThanOrEqual(lower(x) + 0.5);
    }
    for (const d of drawsOf(group(scene, 'repair/2026-12-12'))) {
      // Each subpath: either short, or traced along the weft (many points).
      for (const sub of d.d.split(/(?=M)/)) {
        const pts = pointsOf(sub);
        if (pts.length < 2) continue;
        const span = Math.abs(pts[pts.length - 1][0] - pts[0][0]);
        if (span > 30) expect(pts.length, 'a long stroke must follow the contour').toBeGreaterThan(span / 3);
      }
      for (const [x, y] of pointsOf(d.d)) {
        expect(x).toBeGreaterThanOrEqual(r.bounds.x0 - 6);
        expect(x).toBeLessThanOrEqual(r.bounds.x1 + 6);
        expect(y).toBeGreaterThanOrEqual(r.bounds.y0 - 6);
        // Below the hem the strip runs on unseen under the woven mask; its bounds stop at the hem.
        expect(Math.min(y, Y1)).toBeLessThanOrEqual(r.bounds.y1 + 6);
      }
    }
  });

  it('a later repair takes the next field, the earlier one never moves', () => {
    const first = repair('2026-12-02', '2026-12-02', 1, 2);
    const second = { ...repair('2026-12-05', '2026-12-06', 2, 2), sites: [...repair('', '', 2, 2).sites, ...repair('', '', 2, 3).sites] };
    const one = jamesCloth(jamesSnapshot(3, { repairs: [first] }));
    const two = jamesCloth(jamesSnapshot(3, { repairs: [first, second] }));
    expect(two.repairs![0].bounds).toEqual(one.repairs![0].bounds);
    expect(two.repairs![0].d).toBe(one.repairs![0].d);
    const [a, b] = two.repairs!;
    // The first lies on the study's middle field, the second on the field below; neither crosses the other.
    const strip = (r: SceneRepair, j: number) =>
      pointsOf(r.d).every(([x, y]) => y >= JAMES.terrace!.surface(j)(x) - 0.5 && y <= JAMES.terrace!.surface(j + 1)(x) + 0.5);
    expect(strip(a, 2)).toBe(true);
    expect(strip(b, 3)).toBe(true);
    expect(columnsClash(a, b, false)).toBe(false);
    // Repairs that find no field left are omitted, never squeezed in; those laid never overlap.
    const crowd = Array.from({ length: 6 }, (_, i) => repair(`2026-11-0${i + 1}`, `2026-11-0${i + 1}`, 7, 1));
    const many = jamesCloth(jamesSnapshot(5, { repairs: crowd }));
    expect(many.repairs!.length).toBeLessThan(crowd.length);
    // Each on a field of its own (the fields' shared edges part them), or clear of all the others.
    const fieldOf = (r: SceneRepair) => [0, 1, 2, 3, 4].find((j) => strip(r, j));
    const laid = many.repairs!.map(fieldOf);
    const onFields = laid.filter((j) => j !== undefined);
    expect(onFields.length).toBeGreaterThanOrEqual(3);
    expect(new Set(onFields).size).toBe(onFields.length);
    many.repairs!.forEach((r, i) => {
      if (laid[i] !== undefined) return;
      for (const q of many.repairs!) if (q !== r) expect(columnsClash(q, r)).toBe(false);
    });
  });

  it('a site off this panel or not yet woven holds nothing; fades wash only their own threads', () => {
    const offPanel = jamesCloth(jamesSnapshot(2, { repairs: [repair('2026-12-12', '2026-12-14', 3, 4)] }));
    expect(offPanel.repairs).toBeUndefined();
    const faded = jamesCloth(jamesSnapshot(2, { fades: [{ chapter: 2, verses: bundledVerseIds('james', 2), alpha: 0.25 }] }));
    const wash = group(faded, 'fade/0');
    expect(wash.clip).toBe(faded.bands.find((b) => b.chapter === 2)!.d);
    expect(drawsOf(wash).map((d) => [d.paint, d.alpha])).toEqual([['#ffebbc', 0.25]]);
  });

  it('keeps the valley’s river, groves, boughs and flowers in front of a repair', () => {
    const ids = (c: number) => bundledVerseIds('ecclesiastes', c);
    const snap: WeaveSnapshot = {
      book: 'ecclesiastes',
      chapterTotal: 12,
      chapters: [1, 2, 3, 4, 5, 6].map((c) => ({ chapter: c, verseIds: ids(c), covered: ids(c) })),
      repairs: [{ from: '2026-12-12', to: '2026-12-14', days: 3, open: false, sites: [{ chapter: 6, verses: ids(6) }] }],
    };
    const scene = valleyCloth(snap);
    expect(scene.repairs).toHaveLength(1);
    const [linen, ...nearer] = orderOf(scene, ['repair/2026-12-12', 'river', 'grove/west', 'bough/west', 'flowers']);
    expect(linen).toBeGreaterThan(0);
    for (const n of nearer) expect(n).toBeGreaterThan(linen);
    // Woven inside the fields themselves: after its own field, before the nearer ones.
    expect(groupsOf(group(scene, 'fields')).some((g) => g.id === 'repair/2026-12-12')).toBe(true);
  });

  it('keeps the coast’s cottage, olive and wheat in front of a repair', () => {
    const scene = jamesCloth(jamesSnapshot(5, { repairs: [repair('2026-12-12', '2026-12-14', 3, 4)] }));
    const [linen, ...nearer] = orderOf(scene, ['repair/2026-12-12', 'cottage', 'olive', 'harvest']);
    expect(linen).toBeGreaterThan(0);
    for (const n of nearer) expect(n).toBeGreaterThan(linen);
    expect(groupsOf(group(scene, 'field')).some((g) => g.id === 'repair/2026-12-12')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Touch geometry

describe('tap targets agree with the drawn linen (S07)', () => {
  const scene = jamesCloth(jamesSnapshot(3, { repairs: [repair('2026-12-12', '2026-12-14', 3, 2)] }));
  const bounds = scene.repairs!.map((r) => r.bounds);

  for (const width of [320, 360, 720]) {
    it(`covers the measured patch, at least 44 points, on the cloth at ${width} points`, () => {
      const k = width / W;
      const [t] = inspectTargets(bounds, width);
      expect(t.repairs).toEqual([0]);
      expect(t.width).toBeGreaterThanOrEqual(44);
      expect(t.height).toBeGreaterThanOrEqual(44);
      expect(t.left).toBeGreaterThanOrEqual(0);
      expect(t.top).toBeGreaterThanOrEqual(0);
      expect(t.left + t.width).toBeLessThanOrEqual(width + 1e-6);
      expect(t.top + t.height).toBeLessThanOrEqual(H * k + 1e-6);
      // The patch's centre is inside the target at this size.
      const cx = ((bounds[0].x0 + bounds[0].x1) / 2) * k;
      const cy = ((bounds[0].y0 + bounds[0].y1) / 2) * k;
      expect(cx).toBeGreaterThanOrEqual(t.left);
      expect(cx).toBeLessThanOrEqual(t.left + t.width);
      expect(cy).toBeGreaterThanOrEqual(t.top);
      expect(cy).toBeLessThanOrEqual(t.top + t.height);
    });
  }

  it('crowded marks share one target that opens them all', () => {
    const small: Box[] = [
      { x0: 100, y0: 300, x1: 110, y1: 306 },
      { x0: 112, y0: 300, x1: 122, y1: 306 },
      { x0: 600, y0: 100, x1: 700, y1: 160 },
    ];
    const targets = inspectTargets(small, 320);
    expect(targets.map((t) => t.repairs)).toEqual([[0, 1], [2]]);
    expect(inspectTargets(small, 0)).toEqual([]);
  });

  it('lanes stay inside the band', () => {
    for (const n of [1, 2, 3, 7]) for (const [a, b] of lanesFor(n)) {
      expect(a).toBeGreaterThan(0);
      expect(b).toBeLessThan(1);
      expect(b - a).toBeCloseTo(coursesFor(n));
    }
    expect(Y0).toBeLessThan(Y1);
  });
});

// ---------------------------------------------------------------------------
// The placement rules

describe('placement: one stable choice or none (S07)', () => {
  const at = (id: string, x0: number, quality = 0): Candidate<string> => ({ id, boxes: [{ x0, y0: 100, x1: x0 + 40, y1: 140 }], quality, data: id });

  it('rejects a site inside an earlier reservation, then prefers the best quality band and the stable id', () => {
    const taken = [{ id: 'old', boxes: [grow({ x0: 0, y0: 100, x1: 40, y1: 140 }, 6)] }];
    expect(choose([at('a', 10)], taken)).toBeNull();
    expect(choose([at('b', 200, 1), at('c', 300, 0)], taken)!.id).toBe('c');
    expect(choose([at('z', 300), at('y', 200)], [])!.id).toBe('y');
    const p = choose([at('y', 200)], [])!;
    expect(Object.isFrozen(p)).toBe(true);
    expect(p.reserved).toEqual([grow(p.box, breathing(p.box))]);
    expect(breathing({ x0: 0, y0: 0, x1: 200, y1: 100 })).toBe(10);
    expect(breathing({ x0: 0, y0: 0, x1: 20, y1: 20 })).toBe(6);
  });

  it('breaks a tie by the fewest later subjects left without a site, never against the only good site', () => {
    // Room for later chapters: a long wave pattern has one run, crossing the centre site.
    const centre = at('a-centre', 300);
    const downstream = at('b-downstream', 500);
    const wave = { id: '11:waves', sites: [{ x0: 280, y0: 90, x1: 380, y1: 150 }] };
    expect(futureCost(centre.boxes, [], [wave])).toBe(1);
    expect(futureCost(downstream.boxes, [], [wave])).toBe(0);
    expect(choose([centre, downstream], [], [wave])!.id).toBe('b-downstream');
    // The centre as the only valid site today keeps it.
    expect(choose([centre], [], [wave])!.id).toBe('a-centre');
    // A subject that already had no site costs nothing.
    const blocked = { id: 'gone', sites: [{ x0: 0, y0: 0, x1: 10, y1: 10 }] };
    expect(futureCost(centre.boxes, [{ id: 'x', boxes: [{ x0: 0, y0: 0, x1: 20, y1: 20 }] }], [blocked])).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Fidelity: the linen registered to the drawing study (loom.js), plates
// j-gap1/3/7, j-return0/2, e-gap1/3/7, e-return0/2. The reference geometry is
// read from loom.js itself: its seed, the coast's and the valley's field
// surfaces, the terrace's courses and the river it draws over the valley's.

describe('linen registered to the study (S07 fidelity)', () => {
  const LOOM = readFileSync(new URL('../docs/plans/tapestry-art/loom.js', import.meta.url), 'utf8');
  const grab = (re: RegExp) => {
    const m = LOOM.match(re);
    if (!m) throw new Error(`loom.js has no ${re}`);
    return m[1];
  };
  const { sin, cos, max, PI } = Math;
  const loomSeed = new Function(`${grab(/(function seed\(n\) \{[\s\S]*?\n  \})/)}; return seed;`)() as (n: number) => () => number;
  const coastExpr = grab(/function field\(r,y=273,coast=false,m,print\)\{\s*const phase=r\(\)\*3;\s*const surface=(j=>x=>[^;]+);/);
  const valleyExpr = grab(/const surface=(j=>x=>195\+43\*j[^;]+);/);
  const coursesExpr = grab(/const courses=([^;]+);/);
  const bend = (src: string, ...args: [string, unknown][]) =>
    new Function(...args.map(([k]) => k), 'sin', 'cos', 'max', 'PI', 'W', `return (${src});`)(...args.map(([, v]) => v), sin, cos, max, PI, W);
  const courses = (n: number) => bend(coursesExpr, ['n', n]) as number;
  // fabricFor: field(seed(410), 265, true); the terrace replaces field j = 2 on both panels.
  const coast = bend(coastExpr, ['y', 265], ['coast', true], ['phase', loomSeed(410)() * 3]) as (j: number) => (x: number) => number;
  const valley = bend(valleyExpr) as (j: number) => (x: number) => number;
  const river = (() => {
    const tok = grab(/const river=path\('([^']+)'/).match(/[MCHZ]|-?\d+(?:\.\d+)?/g)!;
    const pts: [number, number][] = [];
    let at: [number, number] = [0, 0];
    for (let i = 0; i < tok.length; ) {
      const c = tok[i++];
      if (c === 'M') at = [+tok[i++], +tok[i++]];
      else if (c === 'H') at = [+tok[i++], at[1]];
      else if (c === 'C') {
        while (i < tok.length && !/[MCHZ]/.test(tok[i])) {
          const [b, cc, d] = [0, 1, 2].map((): [number, number] => [+tok[i++], +tok[i++]]);
          for (let k = 1; k <= 24; k++) {
            const t = k / 24, u = 1 - t;
            pts.push([u * u * u * at[0] + 3 * t * u * u * b[0] + 3 * t * t * u * cc[0] + t * t * t * d[0], u * u * u * at[1] + 3 * t * u * u * b[1] + 3 * t * t * u * cc[1] + t * t * t * d[1]]);
          }
          at = d;
        }
        continue;
      }
      pts.push(at);
    }
    return pts;
  })();
  const inRiver = (x: number, y: number) => {
    let hit = false;
    for (let i = 0, j = river.length - 1; i < river.length; j = i++) {
      const [xi, yi] = river[i];
      const [xj, yj] = river[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const TOL = 0.02 * W;
  const STEP = 4;

  /** The study's visible linen: the j = 2 terrace's courses, under the woven frontier and the hem, outside the river. */
  function reference(book: 'james' | 'ecclesiastes', woven: number, days: number) {
    const surface = book === 'james' ? coast : valley;
    const art = book === 'james' ? JAMES : VALLEY;
    const c = courses(days);
    const a = 0.48 - c * 0.46;
    const b = a + c;
    const row = (x: number, v: number) => surface(2)(x) + (surface(3)(x) - surface(2)(x)) * v;
    const visible: number[] = [];
    for (let x = 0; x < W; x += STEP) {
      const xm = x + STEP / 2;
      const top = row(xm, a);
      if (!(top < Y1 - 2) || top < boundary(art, woven, xm)) continue;
      if (book === 'ecclesiastes' && inRiver(xm, row(xm, (a + b) / 2))) continue;
      visible.push(xm);
    }
    return { top: (x: number) => row(x, a), foot: (x: number) => row(x, b), visible };
  }

  const ecc = (n: number, extra: Partial<WeaveSnapshot> = {}): WeaveSnapshot => ({
    book: 'ecclesiastes',
    chapterTotal: 12,
    chapters: Array.from({ length: n }, (_, i) => {
      const ids = bundledVerseIds('ecclesiastes', i + 1);
      return { chapter: i + 1, verseIds: ids, covered: ids };
    }),
    ...extra,
  });
  const site = (book: string, chapter: number) => ({ chapter, verses: bundledVerseIds(book, chapter) });
  // tapestry.js: James returns at chapter 3, Ecclesiastes at 7; the panel's sealed count as plated.
  const cases = [
    ...[1, 3, 7].map((days) => ({ plate: `j-gap${days}`, book: 'james' as const, woven: 5, days, open: false })),
    { plate: 'j-return0', book: 'james' as const, woven: 2, days: 3, open: true },
    { plate: 'j-return2', book: 'james' as const, woven: 3, days: 3, open: false },
    ...[1, 3, 7].map((days) => ({ plate: `e-gap${days}`, book: 'ecclesiastes' as const, woven: 12, days, open: false })),
    { plate: 'e-return0', book: 'ecclesiastes' as const, woven: 6, days: 3, open: true },
    { plate: 'e-return2', book: 'ecclesiastes' as const, woven: 7, days: 3, open: false },
  ];

  for (const k of cases) {
    it(`${k.plate}: the terrace's picks, contour and extent within 2% of the study`, () => {
      const back = k.book === 'james' ? 3 : 7;
      const sites = k.open ? [site(k.book, back - 1)] : [site(k.book, back - 1), site(k.book, back)];
      const away = { repairs: [{ from: '2026-12-12', to: '2026-12-14', days: k.days, open: k.open, sites }] };
      const scene = k.book === 'james' ? jamesCloth(jamesSnapshot(k.woven, away)) : valleyCloth(ecc(k.woven, away));
      expect(scene.repairs).toHaveLength(1);
      const r = scene.repairs![0];
      const ref = reference(k.book, k.woven, k.days);
      expect(ref.visible.length).toBeGreaterThan(20);

      // Registration: every column of ours sits on the study's courses.
      for (const box of r.boxes) {
        let top = Infinity;
        let foot = -Infinity;
        for (let x = box.x0; x <= box.x1; x += 1) {
          top = Math.min(top, ref.top(x));
          foot = Math.max(foot, ref.foot(x));
        }
        expect(Math.abs(box.y0 - Math.max(Y0, top)), `top at ${box.x0}`).toBeLessThanOrEqual(TOL);
        expect(Math.abs(box.y1 - Math.min(Y1, foot)), `foot at ${box.x0}`).toBeLessThanOrEqual(TOL);
      }
      // Extent: the same visible run of the terrace, holes (the river) included.
      const ours = (x: number) => r.boxes.some((b) => b.x0 <= x && x <= b.x1);
      const covered = ref.visible.filter(ours).length / ref.visible.length;
      expect(covered, 'share of the study’s visible linen we lay').toBeGreaterThanOrEqual(0.95);
      const centres = r.boxes.map((b) => (b.x0 + b.x1) / 2);
      const inStudy = centres.filter((x) => ref.visible.some((v) => Math.abs(v - x) <= TOL)).length / centres.length;
      expect(inStudy, 'share of our linen the study also shows').toBeGreaterThanOrEqual(0.95);
      expect(Math.abs(r.bounds.x0 - (ref.visible[0] - STEP / 2))).toBeLessThanOrEqual(TOL);
      expect(Math.abs(r.bounds.x1 - (ref.visible[ref.visible.length - 1] + STEP / 2))).toBeLessThanOrEqual(TOL);

      // Shape: it follows the land, never a rectangle.
      const tops = r.boxes.map((b) => b.y0);
      expect(Math.max(...tops) - Math.min(...tops), 'the terrace rises and falls').toBeGreaterThan(20);
      const ys = new Set(pointsOf(r.d).map(([, y]) => Math.round(y)));
      expect(ys.size).toBeGreaterThan(30);

      // Count: one pick per day (open warp shows the picks to come as its sheds).
      const paints = drawsOf(group(scene, 'repair/2026-12-12')).map((d) => d.paint);
      if (k.open) expect(paints).toContain('#10243d');
      else expect(new Set(paints.flatMap((p) => (typeof p === 'string' ? [] : [p.id]))).size).toBe(k.days);
    });
  }

  it('the open warp before a return lies exactly where the linen closes it', () => {
    const open = jamesCloth(jamesSnapshot(2, { repairs: [{ from: '2026-12-12', to: '2026-12-14', days: 3, open: true, sites: [site('james', 2)] }] }));
    const shut = jamesCloth(jamesSnapshot(3, { repairs: [{ from: '2026-12-12', to: '2026-12-14', days: 3, open: false, sites: [site('james', 2), site('james', 3)] }] }));
    expect(shut.repairs![0].bounds).toEqual(open.repairs![0].bounds);
    expect(shut.repairs![0].d).toBe(open.repairs![0].d);
  });
});

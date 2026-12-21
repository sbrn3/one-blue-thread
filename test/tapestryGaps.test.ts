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
import { valleyCloth } from '../src/tapestry/valley';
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
    expect(scene.repairs![0]).toMatchObject({ id: '2026-12-12', days: 3, picks: 3, chapter: 2, band: 2, open: false });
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

/** Whether two laid repairs' strips (sampled as columns) come within breathing room of each other. */
function columnsClash(p: SceneRepair, q: SceneRepair): boolean {
  const cols = (r: SceneRepair) => {
    const band = r.band;
    const [a, b] = lanesFor(r.picks).find(([a, b]) => {
      const box = linenBounds({ top: (x) => boundary(JAMES, band, x), foot: (x) => (band === 1 ? Y1 : boundary(JAMES, band - 1, x)), x0: r.bounds.x0, x1: r.bounds.x1, a, b });
      return box.y0 === r.bounds.y0 && box.y1 === r.bounds.y1;
    })!;
    return linenColumns({ top: (x) => boundary(JAMES, band, x), foot: (x) => (band === 1 ? Y1 : boundary(JAMES, band - 1, x)), x0: r.bounds.x0, x1: r.bounds.x1, a, b });
  };
  const room = roomOf(cols(p));
  return cols(q).some((c) => room.some((o) => overlaps(o, c)));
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

  it('follows the band contour inside the woven chapter, never a straight stroke across the picture', () => {
    const scene = jamesCloth(jamesSnapshot(3, { repairs: [repair('2026-12-12', '2026-12-14', 3, 2)] }));
    const r = scene.repairs![0];
    const holder = group(scene, 'linen/2026-12-12');
    expect(holder.clip).toBe(scene.bands.find((b) => b.chapter === 2)!.d);
    expect(holder.exclude).toBeTruthy();
    // The strip lies inside band 2 at every x.
    for (const [x, y] of pointsOf(r.d)) {
      expect(y).toBeGreaterThanOrEqual(boundary(JAMES, 2, x) - 0.5);
      expect(y).toBeLessThanOrEqual(boundary(JAMES, 1, x) + 0.5);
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
        expect(y).toBeLessThanOrEqual(r.bounds.y1 + 6);
      }
    }
  });

  it('a later repair routes around an earlier one, which never moves', () => {
    const first = repair('2026-12-02', '2026-12-02', 1, 2);
    const second = { ...repair('2026-12-05', '2026-12-06', 2, 2), sites: [...repair('', '', 2, 2).sites, ...repair('', '', 2, 3).sites] };
    const one = jamesCloth(jamesSnapshot(3, { repairs: [first] }));
    const two = jamesCloth(jamesSnapshot(3, { repairs: [first, second] }));
    expect(two.repairs![0].bounds).toEqual(one.repairs![0].bounds);
    expect(two.repairs![0].d).toBe(one.repairs![0].d);
    const [a, b] = two.repairs!;
    // Bounded patches: the later one finds room beside the earlier one in its preferred band.
    expect(b.chapter).toBe(2);
    expect(a.bounds.x1 - a.bounds.x0).toBe(repairSpan(1));
    expect(b.bounds.x1 - b.bounds.x0).toBe(repairSpan(2));
    expect(columnsClash(a, b)).toBe(false);
    // A third that fits nowhere is omitted, never squeezed in.
    const crowd = Array.from({ length: 6 }, (_, i) => repair(`2026-11-0${i + 1}`, `2026-11-0${i + 1}`, 7, 1));
    const many = jamesCloth(jamesSnapshot(1, { repairs: crowd }));
    expect(many.repairs!.length).toBeLessThan(crowd.length);
    for (let i = 0; i < many.repairs!.length; i++)
      for (let j = i + 1; j < many.repairs!.length; j++) expect(columnsClash(many.repairs![i], many.repairs![j])).toBe(false);
  });

  it('a site off this panel or not yet woven holds nothing; fades wash only their own threads', () => {
    const offPanel = jamesCloth(jamesSnapshot(2, { repairs: [repair('2026-12-12', '2026-12-14', 3, 4)] }));
    expect(offPanel.repairs).toBeUndefined();
    const faded = jamesCloth(jamesSnapshot(2, { fades: [{ chapter: 2, verses: bundledVerseIds('james', 2), alpha: 0.25 }] }));
    const wash = group(faded, 'fade/0');
    expect(wash.clip).toBe(faded.bands.find((b) => b.chapter === 2)!.d);
    expect(drawsOf(wash).map((d) => [d.paint, d.alpha])).toEqual([['#ffebbc', 0.25]]);
  });

  it('keeps the valley’s boughs and protected shapes whole over a repair', () => {
    const ids = (c: number) => bundledVerseIds('ecclesiastes', c);
    const snap: WeaveSnapshot = {
      book: 'ecclesiastes',
      chapterTotal: 12,
      chapters: [1, 2, 3].map((c) => ({ chapter: c, verseIds: ids(c), covered: ids(c) })),
      repairs: [{ from: '2026-12-12', to: '2026-12-14', days: 3, open: false, sites: [{ chapter: 2, verses: ids(2) }] }],
    };
    const scene = valleyCloth(snap);
    expect(scene.repairs).toHaveLength(1);
    const exclude = group(scene, 'linen/2026-12-12').exclude!;
    for (const o of scene.occluders ?? []) expect(exclude).toContain(o.d);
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

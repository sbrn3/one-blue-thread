import { afterEach, describe, expect, it, vi } from 'vitest';
import { Log } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { readWeaveEvents, type WeaveEvent } from '../src/log/tapestry';
import { logicalDateFromOffset } from '../src/log/time';
import { journalSnapshot, loadJournal, project, sealedClock, sealTime, weaveOf, type Canon } from '../src/tapestry/history';
import { jamesCloth } from '../src/tapestry/james';
import {
  COAST_DYES,
  DYES,
  VALLEY_DYES,
  W,
  boundary,
  clothKey,
  drawsOf,
  dyeMap,
  dyeMasks,
  groupsOf,
  intervalsOf,
  type Draw,
  type Dye,
  type Group,
  type Node,
  type Scene,
  type WeaveSnapshot,
} from '../src/tapestry/scene';
import { JAMES } from '../src/tapestry/james';
import { flatten } from '../src/tapestry/pool';
import { VALLEY, tapestryArt, tapestryCloth } from '../src/tapestry/valley';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import { openTestDb } from './util/testDb';

// tapestry-art S06 — light kept in each band. Every thread is dyed by the
// local hour of its own seal, from that seal's stored ts and tz_offset only:
// never the current clock, the device's current zone, the reading light or
// a later seal. Synthetic history only.

const canon: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };
const MIN = 60_000;

let nextId = 1;
/** A seal stamped as Log.write would: `local` is the wall clock at an east-positive `tz` (minutes). */
function ev(local: string, tz: number, chapter: number, first: number, last: number, book = 'james'): WeaveEvent {
  const ts = Date.parse(`${local}Z`) - tz * MIN;
  return {
    id: nextId++,
    ts,
    tz_offset: tz,
    local_date: logicalDateFromOffset(ts, tz),
    book,
    chapter,
    sitting: 0,
    verse_first: first,
    verse_last: last,
  };
}
const weave = (events: WeaveEvent[], book = 'james'): WeaveSnapshot => weaveOf(project(events, canon).books.get(book)!, canon);

/** A draw without its id: geometry and pigment only. */
const look = (d: Draw) => ({ ...d, id: undefined, paint: typeof d.paint === 'string' ? d.paint : { ...d.paint, id: undefined } });
const geometry = (d: Draw) => ({ style: d.style, alpha: d.alpha, width: d.width, dash: d.dash, d: d.d });
const plateOf = (s: Scene, dye?: Dye): Group => {
  const g = groupsOf(s.root).find((x) => x.id === (dye ? `plate/${dye}` : 'plate'));
  if (!g) throw new Error(`no plate ${dye}`);
  return g;
};
const wovenOf = (s: Scene, dye?: Dye): Group => groupsOf(s.root).find((x) => x.id === (dye ? `woven/${dye}` : 'woven'))!;
const colours = (n: Node): Set<string> =>
  new Set(drawsOf(n).flatMap((d) => (typeof d.paint === 'string' ? [d.paint] : d.paint.stops.map((s) => s.color))));

/** The same history, every thread sealed in this one light. */
const allIn = (s: WeaveSnapshot, dye: Dye): WeaveSnapshot => ({ ...s, chapters: s.chapters.map((c) => ({ ...c, light: c.covered.map(() => dye) })) });

/**
 * One light's layer against the whole plate in that light: the same commands
 * in the same order, less some that this checks can't show. A left-out draw
 * never comes within its stroke and a hair of the light's own bands.
 */
function expectLayerOf(layer: Draw[], whole: Draw[], s: WeaveSnapshot, dye: Dye): number {
  const art = tapestryArt(s.book, s.chapters[0].chapter)!;
  const bands = s.chapters.flatMap((c) => {
    const n = c.chapter - (art.first ?? 1) + 1;
    return intervalsOf({ ...c, covered: c.covered.filter((_, i) => c.light![i] === dye) }).map(([x0, x1]) => ({ n, x0, x1 }));
  });
  const shows = (x: number, y: number, pad: number) =>
    bands.some((b) => x > b.x0 - pad && x < b.x1 + pad && y > boundary(art, b.n, x) - pad && y < boundary(art, b.n - 1, x) + pad);
  const keys = layer.map((d) => JSON.stringify(look(d)));
  let at = 0;
  let left = 0;
  for (const d of whole) {
    if (at < keys.length && JSON.stringify(look(d)) === keys[at]) {
      at++;
      continue;
    }
    left++;
    const pad = 0.5 + (d.style === 'stroke' ? d.width / 2 : 0);
    for (const run of flatten(d.d)) {
      for (let i = 0; i + 3 < run.length; i += 2) {
        const steps = Math.max(1, Math.ceil(Math.hypot(run[i + 2] - run[i], run[i + 3] - run[i + 1]) / 3));
        for (let k = 0; k <= steps; k++) {
          const [x, y] = [run[i] + ((run[i + 2] - run[i]) * k) / steps, run[i + 1] + ((run[i + 3] - run[i + 1]) * k) / steps];
          if (x >= 0 && x <= W && shows(x, y, pad)) throw new Error(`${dye} left out ${d.id}, which shows at ${x}, ${y}`);
        }
      }
    }
  }
  expect(at, `${dye}: every command is the plate's own, in its order`).toBe(keys.length);
  return left;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the hour of a seal (stored ts and east-positive tz_offset only)', () => {
  it('reads every threshold minute: dawn from 5, day 8, dusk 17, night 20', () => {
    const at = (hhmm: string) => sealTime(Date.parse(`2026-03-02T${hhmm}:00Z`), 0)!;
    const cases: [string, string][] = [
      ['00:00', 'night'],
      ['03:59', 'night'],
      ['04:00', 'night'],
      ['04:59', 'night'],
      ['05:00', 'dawn'],
      ['07:59', 'dawn'],
      ['08:00', 'day'],
      ['16:59', 'day'],
      ['17:00', 'dusk'],
      ['19:59', 'dusk'],
      ['20:00', 'night'],
      ['23:59', 'night'],
    ];
    for (const [hhmm, light] of cases) {
      const t = at(hhmm);
      expect(t.light, hhmm).toBe(light);
      expect(`${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`).toBe(hhmm);
    }
  });

  it('applies the offset east-positive, across midnight, the 4 AM boundary and DST', () => {
    const utc = Date.parse('2026-03-01T22:30:00Z');
    expect(sealTime(utc, 600)).toEqual({ hour: 8, minute: 30, light: 'day' }); // Sydney standard
    expect(sealTime(utc, 660)).toEqual({ hour: 9, minute: 30, light: 'day' }); // Sydney summer
    expect(sealTime(utc, -300)).toEqual({ hour: 17, minute: 30, light: 'dusk' }); // New York
    expect(sealTime(utc, 330)).toEqual({ hour: 4, minute: 0, light: 'night' }); // India, the boundary minute
    expect(sealTime(Date.parse('2026-03-01T04:59:00Z'), 60)).toEqual({ hour: 5, minute: 59, light: 'dawn' });
    // A DST change an hour apart turns the same UTC instant from night into dawn.
    const edge = Date.parse('2026-10-04T04:30:00Z');
    expect(sealTime(edge, 0)!.light).toBe('night');
    expect(sealTime(edge, 60)!.light).toBe('dawn');
  });

  it('trusts no malformed time: a non-integer, missing or impossible ts or offset is unknown', () => {
    const ok = Date.parse('2026-03-01T10:00:00Z');
    for (const [ts, tz] of [
      [Number.NaN, 0],
      [ok + 0.5, 0],
      [0, 0],
      [-5, 0],
      [9e15, 0],
      [ok, null],
      [ok, 60.5],
      [ok, 15 * 60],
      [ok, -15 * 60],
      ['1700000000000', 0],
    ] as [unknown, unknown][]) {
      expect(sealTime(ts, tz), `${ts} ${tz}`).toBeNull();
    }
    expect(sealTime(ok, 14 * 60)).not.toBeNull();
    expect(sealTime(ok, -12 * 60)).not.toBeNull();
  });

  it('formats the journal clock, and shows none when unknown', () => {
    expect(sealedClock({ hour: 0, minute: 5, light: 'night' })).toBe('12:05 am');
    expect(sealedClock({ hour: 6, minute: 40, light: 'dawn' })).toBe('6:40 am');
    expect(sealedClock({ hour: 12, minute: 0, light: 'day' })).toBe('12:00 pm');
    expect(sealedClock({ hour: 13, minute: 7, light: 'day' })).toBe('1:07 pm');
    expect(sealedClock({ hour: 23, minute: 59, light: 'night' })).toBe('11:59 pm');
    expect(sealedClock(null)).toBeNull();
  });
});

describe('each thread keeps its own seal’s light', () => {
  it('dyes each verse by the seal that first wove it; a reread later never repaints it', () => {
    const events = [ev('2026-03-02T06:10:00', 0, 1, 1, 12), ev('2026-03-03T21:00:00', 0, 1, 13, 27), ev('2026-03-04T13:00:00', 0, 1, 1, 27)];
    const s = weave(events);
    const light = s.chapters[0].light!;
    expect(light.slice(0, 12).every((l) => l === 'dawn')).toBe(true);
    expect(light.slice(12).every((l) => l === 'night')).toBe(true);
    expect(project(events, canon).contributions.map((c) => c.dye)).toEqual(['dawn', 'night', 'day']);
  });

  it('a seal with a corrupt time still weaves, in a neutral dye: never a synthetic absence', () => {
    const bad = { ...ev('2026-03-02T09:00:00', 0, 1, 1, 27), tz_offset: 9999 };
    const h = project([bad], canon);
    expect(h.contributions[0]).toMatchObject({ kind: 'dyed', sealedAt: null, dye: 'unknown' });
    const s = weave([bad]);
    expect(s.chapters[0].covered).toHaveLength(27);
    expect(new Set(s.chapters[0].light)).toEqual(new Set(['unknown']));
    const scene = jamesCloth(s);
    expect(scene.dyes!.map((d) => d.dye)).toEqual(['unknown']);
    expect([...colours(plateOf(scene))]).toEqual(expect.arrayContaining(['#4a5466', '#1e2430']));
  }, 60_000);

  it('travel: two seals at the same UTC instant in different zones keep their own local light', () => {
    const utc = '2026-03-05T19:30:00Z';
    const home = { ...ev('2026-03-05T19:30:00', 0, 1, 1, 27), ts: Date.parse(utc), tz_offset: 0 }; // dusk at home
    const away = { ...ev('2026-03-06T05:30:00', 600, 2, 1, 26), ts: Date.parse(utc), tz_offset: 600 }; // dawn away
    const s = weave([home, away]);
    expect(s.chapters.map((c) => [...new Set(c.light)])).toEqual([['dusk'], ['dawn']]);
  });

  it('never reads the current clock: the same history makes the same cloth at any hour, in any zone', () => {
    const events = [ev('2026-03-02T06:10:00', 0, 1, 1, 27), ev('2026-03-03T21:00:00', 120, 2, 1, 26)];
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse('2027-01-01T03:00:00Z'));
    const a = JSON.stringify([weave(events), project(events, canon).contributions.map((c) => [c.sealedAt, c.dye])]);
    vi.setSystemTime(Date.parse('2027-06-15T15:00:00Z'));
    const b = JSON.stringify([weave(events), project(events, canon).contributions.map((c) => [c.sealedAt, c.dye])]);
    expect(b).toBe(a);
  });

  it('the real log path: the journal reads the stored time of the day’s seal, under its logical day', () => {
    const db = openTestDb();
    migrate(db);
    // 1:30 AM local belongs to the day before (4 AM boundary); the clock still says 1:30.
    let now = Date.parse('2026-04-08T01:30:00Z');
    const log = new Log({ db, buildSha: 'test-sha', now: () => now });
    log.write({ type: 'seal', book: 'james', chapter: 1, sitting: 0, verse_first: 1, verse_last: 27 });
    const [row] = readWeaveEvents(db);
    const expected = sealTime(row.ts, row.tz_offset)!;
    const j = loadJournal(db, { day: row.local_date, book: 'james', chapter: 1 }, canon);
    expect(j.status).toBe('ready');
    if (j.status !== 'ready') return;
    expect(j.summary.sealedAt).toEqual(expected);
    expect(j.weave.chapters[0].light).toEqual(Array(27).fill(expected.light));
    // A later seal on another day, at another hour, leaves this journal and its threads alone.
    now = Date.parse('2026-04-09T15:00:00Z');
    log.write({ type: 'seal', book: 'james', chapter: 2, sitting: 0, verse_first: 1, verse_last: 26 });
    expect(loadJournal(db, { day: row.local_date, book: 'james', chapter: 1 }, canon)).toEqual(j);
  });

  it('the journal snapshot carries the seal’s clock, or null for a corrupt one', () => {
    const good = ev('2026-03-02T18:45:00', -300, 1, 1, 27);
    const snap = journalSnapshot([good], { day: good.local_date, book: 'james', chapter: 1 }, canon);
    expect(snap.status === 'ready' && snap.summary.sealedAt).toEqual({ hour: 18, minute: 45, light: 'dusk' });
    const bad = { ...good, ts: Number.NaN };
    const none = journalSnapshot([bad], { day: good.local_date, book: 'james', chapter: 1 }, canon);
    expect(none.status === 'ready' && none.summary.sealedAt).toBeNull();
  });
});

describe('the cloth: one plate, its geometry fixed, dyed per contribution', () => {
  // j-mixed: bottom to top, night, dawn, day, dusk and night.
  const mixed = [
    ev('2026-03-02T22:10:00', 0, 1, 1, 27),
    ev('2026-03-03T06:20:00', 0, 2, 1, 26),
    ev('2026-03-04T12:00:00', 0, 3, 1, 18),
    ev('2026-03-05T18:30:00', 0, 4, 1, 17),
    ev('2026-03-06T23:00:00', 0, 5, 1, 20),
  ];

  it('dyes James’s day as plate j-day, teal water under a warm low sky, and leaves the families’ day alone', () => {
    // Read off plates/j-day.webp by least squares over the whole cloth (corrected by the same fit on j-dawn and j-dusk).
    const plate = ['#407ca7', '#8cd0d6', '#feecbc', null, '#213e55', '#30808a', '#55969b', '#cf8032', '#f8c65f'];
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const day = JAMES.dyes!.day;
    plate.forEach((want, k) => want && rgb(want).forEach((v, i) => expect(Math.abs(v - rgb(day[k])[i]), `dye ${k}`).toBeLessThanOrEqual(6)));
    // Water no bluer than it is green by more than the plate's; the coast's shared day was 32 over.
    expect(rgb(day[5])[2] - rgb(day[5])[1]).toBeLessThanOrEqual(16);
    for (const dye of ['dawn', 'dusk', 'night', 'unknown'] as Dye[]) expect(JAMES.dyes![dye]).toBe(COAST_DYES[dye]);
    expect(COAST_DYES.day).toEqual(['#2f6fa3', '#8fc3dc', '#e9e6c4', '#f6cf8a', '#0b2f4e', '#1f6f8f', '#3fa3b0', '#c98a3a', '#f9cc63']);
    expect(tapestryArt('jonah')!.dyes ?? COAST_DYES).toBe(COAST_DYES);
  });

  it('weaves j-mixed in four light layers, in fixed order, each the same geometry in its own dyes', { timeout: 60_000 }, () => {
    const scene = jamesCloth(weave(mixed));
    expect(scene.dyes!.map((d) => d.dye)).toEqual(['dawn', 'day', 'dusk', 'night']);
    const legacy = jamesCloth({ ...weave(mixed), chapters: weave(mixed).chapters.map((c) => ({ ...c, light: undefined })) });
    for (const dye of ['dawn', 'day', 'dusk', 'night'] as Dye[]) {
      // Each layer is that light's own plate, pigment, geometry and sky, less only what its bands can't show.
      const whole = drawsOf(plateOf(jamesCloth(allIn(weave(mixed), dye))));
      expect(whole.length).toBeGreaterThan(900);
      expect(expectLayerOf(drawsOf(plateOf(scene, dye)), whole, weave(mixed), dye), dye).toBeGreaterThan(300);
    }
    expect(colours(plateOf(scene, 'night'))).toContain(COAST_DYES.night[0]);
    expect(colours(plateOf(scene, 'night'))).not.toContain(COAST_DYES.dawn[0]);
    expect(colours(plateOf(scene, 'dusk'))).toContain(COAST_DYES.dusk[0]);
    expect(colours(plateOf(scene, 'day'))).toContain(JAMES.dyes!.day[5]);
    // Stable unique ids; placement facts once, as for one plate.
    const all = [...groupsOf(scene.root).map((g) => g.id), ...drawsOf(scene.root).map((d) => d.id)];
    expect(new Set(all).size).toBe(all.length);
    expect(scene.supports).toEqual(legacy.supports);
    expect(scene.protected).toEqual(legacy.protected);
    expect(scene.occluders).toEqual(legacy.occluders);
    expect(scene.bands).toEqual(legacy.bands);
    // Every layer's mask lies within its own bands: night is bands 1 and 5.
    const night = dyeMasks(JAMES, weave(mixed))!.find((m) => m.dye === 'night')!;
    expect(wovenOf(scene, 'night').clip).toBe(night.d);
    expect(night.d).toBe(scene.bands[0].d + scene.bands[4].d);
  });

  it('a later seal at another hour leaves every earlier pigment command identical', { timeout: 60_000 }, () => {
    const before = jamesCloth(weave(mixed.slice(0, 2)));
    const after = jamesCloth(weave(mixed));
    for (const dye of ['dawn', 'night'] as Dye[]) {
      // A later band in the same light may bring more of the plate into view, never change what was there.
      const later = drawsOf(plateOf(after, dye)).map((d) => JSON.stringify(look(d)));
      let at = 0;
      for (const d of drawsOf(plateOf(before, dye))) {
        at = later.indexOf(JSON.stringify(look(d)), at) + 1;
        expect(at, d.id).toBeGreaterThan(0);
      }
    }
    // The first band's mask is unchanged by bands woven above it.
    expect(dyeMasks(JAMES, weave(mixed))!.find((m) => m.dye === 'night')!.d.startsWith(wovenOf(before, 'night').clip!)).toBe(true);
  });

  it('splits one band by the light of each part: a dawn half and a night half', { timeout: 60_000 }, () => {
    const s = weave([ev('2026-03-02T06:00:00', 0, 1, 1, 12), ev('2026-03-02T21:00:00', 0, 1, 13, 27)]);
    const masks = dyeMasks(JAMES, s)!;
    expect(masks.map((m) => m.dye)).toEqual(['dawn', 'night']);
    const scene = jamesCloth(s);
    expect(scene.bands).toHaveLength(1);
    expect(scene.bands[0].complete).toBe(true);
    // The seam between the two lights is a single shared x, never a blend across the band.
    const seam = (12 / 27) * 760;
    const xs = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number).filter((_, i) => i % 2 === 0);
    expect(Math.max(...xs(masks[0].d))).toBeCloseTo(seam, 1);
    expect(Math.min(...xs(masks[1].d))).toBeCloseTo(seam, 1);
  });

  // Emulator pass 8: j-mixed stood empty for 5–7 s on a cold start, its whole plate drawn once per light.
  it('several lights cost little more than one: each layer holds what its bands show, on shared paths', { timeout: 60_000 }, () => {
    const paths = (n: Node) => new Set(drawsOf(n).map((d) => d.d));
    const cost = (s: Scene) => ({ draws: drawsOf(s.root).length, parsed: [...paths(s.root)].reduce((n, d) => n + d.length, 0) });
    const one = cost(jamesCloth(allIn(weave(mixed), 'dawn')));
    const four = cost(jamesCloth(weave(mixed)));
    expect(four.draws).toBeLessThan(2 * one.draws); // was 3.7 times
    expect(four.parsed).toBeLessThan(1.15 * one.parsed); // the second sky and the bands' own washes
  });

  it('one light only draws one plate, with the legacy ids; the legacy cloth is unchanged without light', { timeout: 60_000 }, () => {
    const dawnOnly = weave([ev('2026-03-02T06:00:00', 0, 1, 1, 27)]);
    const one = jamesCloth(dawnOnly);
    const plain = jamesCloth({ ...dawnOnly, chapters: dawnOnly.chapters.map((c) => ({ ...c, light: undefined })) });
    expect(one.dyes).toEqual([{ dye: 'dawn', d: one.bands[0].d }]);
    const { dyes: _drop, ...rest } = one;
    expect(rest).toEqual(plain);
    expect(groupsOf(one.root).filter((g) => g.id.startsWith('plate'))).toHaveLength(1);
  });

  it('the valley is drawn by night and recoloured to each seal’s light', { timeout: 60_000 }, () => {
    const events = [ev('2026-03-02T23:30:00', 0, 1, 1, 18, 'ecclesiastes'), ev('2026-03-03T07:00:00', 0, 2, 1, 26, 'ecclesiastes')];
    const s = weave(events, 'ecclesiastes');
    const scene = tapestryCloth(s, 1)!;
    expect(scene.dyes!.map((d) => d.dye)).toEqual(['dawn', 'night']);
    expect(VALLEY.dye).toBe('night');
    expect(colours(plateOf(scene, 'night'))).toContain(VALLEY_DYES.night[0]);
    expect(colours(plateOf(scene, 'dawn'))).toContain(VALLEY_DYES.dawn[0]);
    expect(colours(plateOf(scene, 'dawn'))).not.toContain(VALLEY_DYES.night[0]);
    // One land across the cloth, whatever the lights; only the sky differs (tapestryValleyStudy.test.ts).
    // The land is that of the lowest woven verse, sealed by night.
    const whole = drawsOf(plateOf(tapestryCloth(allIn(s, 'night'), 1)!));
    expectLayerOf(drawsOf(plateOf(scene, 'night')), whole, s, 'night');
    const land = (g: Group) => g.items.flatMap((n) => (/(^|:)sky$/.test(n.id) ? [] : drawsOf(n))).map((d) => JSON.stringify(geometry(d)));
    const all = new Set(whole.map((d) => JSON.stringify(geometry(d))));
    const dawn = land(plateOf(scene, 'dawn'));
    expect(dawn.length).toBeGreaterThan(100);
    expect(dawn.filter((d) => !all.has(d))).toEqual([]);
  });

  it('a family landscape keeps its geometry across lights too (Amos, a river panel)', { timeout: 60_000 }, () => {
    const events = [ev('2026-03-02T10:00:00', 0, 1, 1, 15, 'amos'), ev('2026-03-03T18:00:00', 0, 2, 1, 16, 'amos')];
    const s = weave(events, 'amos');
    const scene = tapestryCloth(s, 1)!;
    expect(scene.dyes!.map((d) => d.dye)).toEqual(['day', 'dusk']);
    for (const dye of ['day', 'dusk'] as Dye[]) {
      expectLayerOf(drawsOf(plateOf(scene, dye)), drawsOf(plateOf(tapestryCloth(allIn(s, dye), 1)!)), s, dye);
    }
    expect(tapestryArt('amos')!.dye ?? 'dawn').toBe('dawn');
  });

  it('carries no reading-light paint: switching Read’s paper cannot touch a woven thread', { timeout: 60_000 }, () => {
    const scene = jamesCloth(weave(mixed));
    for (const d of drawsOf(scene.root)) {
      if (typeof d.paint === 'string') expect(d.paint, d.id).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('dyes and the picture cache key', () => {
  it('maps the nine dyes one to one, and nothing for the art’s own light', () => {
    for (const set of [COAST_DYES, VALLEY_DYES]) {
      for (const dye of DYES) {
        expect(set[dye]).toHaveLength(9);
        for (const c of set[dye]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
      }
      expect(new Set(set.dawn).size).toBe(9);
      expect(new Set(set.night).size).toBe(9);
    }
    expect(dyeMap(COAST_DYES, 'dawn', 'dawn')).toBeNull();
    expect(dyeMap(COAST_DYES, 'dawn', 'night')!.get(COAST_DYES.dawn[4])).toBe(COAST_DYES.night[4]);
  });

  it('keys by version, surface, book, panel, coverage and light', () => {
    const a = weave([ev('2026-03-02T06:00:00', 0, 1, 1, 27)]);
    const b = weave([ev('2026-03-02T21:00:00', 0, 1, 1, 27)]);
    expect(clothKey(a)).toBe(clothKey(weave([ev('2026-03-09T07:59:00', 0, 1, 1, 27)])));
    expect(clothKey(a)).not.toBe(clothKey(b));
    expect(clothKey(a)).not.toBe(clothKey({ ...a, chapters: a.chapters.map((c) => ({ ...c, light: undefined })) }));
    expect(JSON.parse(clothKey(a)).slice(0, 5)).toEqual([1, 'journal', 'james', 5, 0]);
  });
});

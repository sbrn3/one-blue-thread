import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildDump, restoreDump } from '../src/backup/dump';
import type { SqlDb } from '../src/log/db';
import { Log, deriveDayRow } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { loadSealPickState, readWeaveStream, resolvePickStream, savePick } from '../src/log/tapestry';
import { catalogueEntry, eligibleChoices, eligibleVerseIds, remainingPanelSubjects, type VerseChoice } from '../src/tapestry/choices';
import { applyDetailsToScene, cropScene, fitReport, resolveDetail, sceneSites, type ResolvedDetail } from '../src/tapestry/details';
import type { Canon } from '../src/tapestry/history';
import { JAMES, jamesCloth } from '../src/tapestry/james';
import { linenColumns } from '../src/tapestry/linen';
import { breathing, union, type Box, type FutureSubject, type Reservation } from '../src/tapestry/placement';
import { boundsOf, drawsOf, groupsOf, holdDetails, pointsOf, quietLanes, type Scene, type WeaveSnapshot } from '../src/tapestry/scene';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import { openTestDb } from './util/testDb';

// tapestry-art S10 — Keep details across James: the placement rules on the
// coast's real supports (branch, hull and mast, ground, water, terrace,
// ornament lanes), Room for later chapters, and the seal-order replay of
// earlier choices through later seals, linen, edits, rereads and restores.

const CANON: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };
const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const ids = (ch: number) => bundledVerseIds('james', ch);
const upTo = (ch: number, n: number) => ids(ch).filter((v) => v <= n);
function snap(chapters: readonly (number | readonly [number, readonly number[]])[]): WeaveSnapshot {
  return {
    book: 'james',
    chapterTotal: 5,
    chapters: chapters.map((c) => {
      const [chapter, covered] = typeof c === 'number' ? [c, ids(c)] : c;
      return { chapter, verseIds: ids(chapter), covered };
    }),
  };
}
const scenes = new Map<string, Scene>();
const cloth = (chapters: readonly (number | readonly [number, readonly number[]])[]) => {
  const key = JSON.stringify(chapters);
  return scenes.get(key) ?? scenes.set(key, jamesCloth(snap(chapters))).get(key)!;
};
const entry = (ch: number, v: number) => catalogueEntry('james', ch, v)!;
const report = (ch: number, v: number, s: Scene, held: Reservation[] = []) => fitReport(entry(ch, v), s, held);
const reasonsOf = (ch: number, v: number, s: Scene) => [...new Set(report(ch, v, s).flatMap((t) => t.reasons))];

// --- A synthetic reading log -------------------------------------------------

function utc(day: string, hour = 8, minute = 0): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, hour, minute, 0);
}
function world() {
  const db = openTestDb();
  migrate(db);
  let now = 0;
  const log = new Log({ db, buildSha: 'test-sha', now: () => now });
  return { db, log, at: (ms: number) => (now = ms), now: () => now };
}
type World = ReturnType<typeof world>;
function seal(w: World, day: string, chapter: number, verses = ids(chapter)) {
  w.at(utc(day));
  w.log.write({ type: 'seal', book: 'james', chapter, sitting: 0, before_nudge: 1, verses_count: verses.length, verse_first: verses[0], verse_last: verses[verses.length - 1] });
  deriveDayRow(w.db, w.log, day);
}
function offers(db: SqlDb, day: string, chapter: number) {
  const st = loadSealPickState(db, CANON, { day, book: 'james', chapter })!;
  const range = st.expectedSeal.range!;
  const list = eligibleChoices({
    book: 'james',
    chapter,
    sittingIds: ids(chapter).filter((v) => v >= range.first && v <= range.last),
    range,
    scene: st.preChoiceScene,
    reservations: st.preChoiceReservations,
    coveredInPanel: st.coveredInPanel,
  });
  return { st, list };
}
function pick(w: World, day: string, chapter: number, verse: number | null): VerseChoice | null {
  w.at(utc(day, 8, 5));
  const { st, list } = offers(w.db, day, chapter);
  const c = verse === null ? null : list.find((o) => o.verse === verse) ?? null;
  if (verse !== null) expect(c, `${chapter}:${verse} offered`).not.toBeNull();
  const r = savePick(w.db, w.log, st.expectedSeal, st.latestPickId, list.map((o) => o.verse), verse, c?.previewKey ?? null);
  expect(r.ok, `${chapter}:${verse} saved`).toBe(true);
  return c;
}
const placements = (db: SqlDb) => [...resolvePickStream(readWeaveStream(db), CANON).picksBySeal.values()].map((p) => p.resolved);
const keyOf = (d: ResolvedDetail) => `${d.key}|${d.previewKey.split('|w:')[0]}|${digest(d.nodes)}`;

describe('tapestry-art S10 — placement on the coast', { timeout: 90_000 }, () => {
  it('perches the songbird only on a whole branch, never on one severed at a band edge', () => {
    // James 2 woven up to 2:21 ends at x ≈ 614: the low limb from the trunk (x 618–677) is cut off.
    const cut = cloth([1, [2, upTo(2, 21)], 3]);
    const limb77 = report(3, 7, cut).filter((t) => t.supportId === 'olive/limb77');
    expect(limb77.length).toBeGreaterThan(0);
    for (const t of limb77) expect(t.reasons).toContain('severed');
    // The study's twig springs from the long left limb's base (x ≈ 595), still whole at 2:21; cut at 2:20 it is not.
    expect(resolveDetail(entry(3, 7), cut)!.poseId).toBe('twig');
    const shorter = cloth([1, [2, upTo(2, 20)], 3]);
    expect(report(3, 7, shorter).find((t) => t.poseId === 'twig')!.reasons).toContain('severed');
    expect(resolveDetail(entry(3, 7), shorter)).toBeNull();
    // With the twig's west end held, the bird perches on the low limb instead.
    const s = cloth([1, 2, 3]);
    const twig = resolveDetail(entry(3, 7), s)!;
    expect([twig.poseId, twig.supportId]).toEqual(['twig', 'olive/limb31']);
    const whole = resolveDetail(entry(3, 7), s, [{ id: 'west', boxes: [{ x0: 465, y0: 240, x1: 540, y1: 300 }] }])!;
    expect(whole.supportId).toBe('olive/limb77');
    // The toes sit on the branch's upper edge, within one unit, with no twig of their own.
    expect(boundsOf(whole.contact).y1 - boundsOf(whole.contact).y0).toBeLessThan(12);
    expect(report(3, 7, cloth([1, 2, 3])).some((t) => t.reasons.includes('loose-toes'))).toBe(true);
  });

  it('holds the crown, flowers, songbird, sprig and city to loom.js and their plates within 2%', () => {
    // plates/j01-v12, j01-v11, j03-v7, j03-v12, j04-v13: loom.js landscapeDetail/accessory, 760 × 504.
    // The registration rule: silhouettes within 2% of the scene's width, either way.
    const dx = 760 * 0.02;
    const dy = dx;
    const at = (ch: number, v: number, x: number, y: number) => {
      const d = resolveDetail(entry(ch, v), cloth(Array.from({ length: ch }, (_, i) => i + 1)))!;
      expect(d, `${ch}:${v}`).not.toBeNull();
      expect(Math.abs(d.transform.x - x), `${ch}:${v} x`).toBeLessThanOrEqual(dx);
      expect(Math.abs(d.transform.y - y), `${ch}:${v} y`).toBeLessThanOrEqual(dy);
      return d;
    };
    const crown = at(1, 12, 616, 380);
    expect(crown.bounds.y1).toBeLessThanOrEqual(420);
    // Eleven blooms at x 238 + 27i on y 416 + 6 sin i, at loom.js's scale: the tallest reach y ≈ 361.
    const flowers = at(1, 11, 373, 424);
    const roots = pointsOf(flowers.contact);
    expect(roots.map(([x]) => x)).toEqual(Array.from({ length: 11 }, (_, i) => 238 + 27 * i));
    roots.forEach(([, y], i) => expect(Math.abs(y - (416 + 6 * Math.sin(i))), `bloom ${i}`).toBeLessThanOrEqual(dy));
    expect(Math.abs(flowers.bounds.y0 - 361)).toBeLessThanOrEqual(dy);
    // The songbird on its own twig at (513, 267), facing west; the sprig hanging at (568, 361).
    expect(at(3, 7, 513, 267).poseId).toBe('twig');
    const sprig = at(3, 12, 568, 361);
    expect(sprig.poseId).toBe('hanging');
    expect(sprig.transform.scale).toBeCloseTo(0.98, 1);
    expect(sprig.transform.angle).toBeCloseTo(-0.12, 1);
    // The plate poses of 3:7 and 3:12 overlap: on one cloth (a reread) the second is not offered (as before).
    const s3 = cloth([1, 2, 3]);
    const bird = resolveDetail(entry(3, 7), s3)!;
    const after = resolveDetail(entry(3, 12), s3, [{ id: '3:7', boxes: [...bird.reserved] }]);
    expect(after).toBeNull();
    const birdAfter = resolveDetail(entry(3, 7), s3, [{ id: '3:12', boxes: [...sprig.reserved] }]);
    expect(birdAfter).toBeNull();
    // The city at (245, 215): seven houses, four behind and three in front.
    const city = at(4, 13, 245, 215);
    const feet = pointsOf(city.contact);
    expect(feet).toHaveLength(7);
    expect(feet.map(([x]) => x)).toEqual([197, 229, 261, 293, 210, 242, 274]);
  });

  it('checks the hull and the mast separately: partial hull, blocked mast, dry hull', () => {
    // A hull with only part of its waterline woven (2:1–3 reach x ≈ 88).
    expect(reasonsOf(3, 4, cloth([1, [2, upTo(2, 3)], 3]))).toContain('partial-hull');
    // Hull afloat, but no woven space above it for the sails (3:1 only).
    const mast = reasonsOf(3, 4, cloth([1, 2, [3, [1]]]));
    expect(mast).toContain('blocked-mast');
    expect(mast).not.toContain('partial-hull');
    // Sails into an earlier choice: refused, never shrunk to fit.
    const s = cloth([1, 2, 3]);
    const ship = resolveDetail(entry(3, 4), s)!;
    const sails: Reservation = { id: 'over-sails', boxes: [{ x0: 90, y0: 236, x1: 120, y1: 250 }] };
    expect(resolveDetail(entry(3, 4), s, [sails])).toBeNull();
    expect(report(3, 4, s, [sails])[0].reasons).toContain('occupied:over-sails');
    // Dry: the same scene with its sea moved off the bay.
    const dry: Scene = { ...s, supports: s.supports.map((p) => (p.kind === 'water' ? { ...p, d: 'M600 225L700 225L700 240L600 240Z' } : p)) };
    expect(reasonsOf(3, 4, dry)).toContain('dry-hull');
    expect(reasonsOf(1, 6, dry)).toContain('short-run');
    expect(reasonsOf(4, 14, dry)).toContain('short-run');
    expect(ship.transform).toEqual({ x: 108, y: 307, scale: 0.5, angle: 0 });
  });

  it('clips water textures to visible water and keeps fire, flowers and the city on real ground', () => {
    const s = cloth([1, 2, 3, 4]);
    const sea = s.supports.find((p) => p.kind === 'water')!;
    for (const [ch, v] of [
      [1, 6],
      [4, 14],
      [3, 4],
    ] as const) {
      const d = resolveDetail(entry(ch, v), s)!;
      const clips = groupsOf({ kind: 'group', id: 'x', items: [...d.nodes] }).filter((g) => g.clip === sea.d);
      expect(clips.length, `${ch}:${v}`).toBe(1);
      // Water hidden by the near slope is cut out too.
      expect(clips[0].exclude).toMatch(/Z$/);
    }
    const fire = resolveDetail(entry(3, 5), s)!;
    expect(s.supports.find((p) => p.id === fire.supportId)!.kind).toMatch(/field|bank/);
    const city = resolveDetail(entry(4, 13), s)!;
    // The city stands on the nearest ridge (the far shore's terrace), the deepest of the three.
    const ridges = s.supports.filter((p) => p.kind === 'ridge');
    expect(city.supportId).toBe(ridges.sort((a, b) => b.depth - a.depth)[0].id);
    expect(resolveDetail(entry(1, 11), s)!.supportId).toBe('harvest/slope');
    // Ornaments only in their authored lanes, never the hem.
    for (const [ch, v] of [
      [1, 12],
      [2, 2],
    ] as const) {
      const d = resolveDetail(entry(ch, v), s)!;
      expect(d.supportId.startsWith('ornament/')).toBe(true);
      expect(d.bounds.y1).toBeLessThanOrEqual(420);
    }
  });

  it('keeps every chosen silhouette off protected shapes, at its authored scale, with breathing room', () => {
    const s = cloth([1, 2, 3, 4, 5]);
    for (const [ch, v] of [
      [1, 6], [1, 11], [1, 12], [2, 2], [3, 4], [3, 5], [3, 7], [3, 12], [4, 13], [4, 14],
    ] as const) {
      const d = resolveDetail(entry(ch, v), s)!;
      expect(d, `${ch}:${v}`).not.toBeNull();
      expect(d.scaleLimits.min).toBe(d.scaleLimits.max);
      const room = breathing(d.bounds);
      expect(room).toBeGreaterThanOrEqual(6);
      expect(union([...d.reserved])).toEqual({ x0: d.bounds.x0 - room, y0: d.bounds.y0 - room, x1: d.bounds.x1 + room, y1: d.bounds.y1 + room });
      expect(report(ch, v, s).find((t) => t.box.x0 === d.bounds.x0 && t.box.y0 === d.bounds.y0)!.reasons).toEqual([]);
    }
    // A perch beside a cypress is refused by name.
    expect(report(3, 7, s).some((t) => t.reasons.some((r) => r.startsWith('protected:cypress')))).toBe(true);
  });

  it('breaks ties by quality band, then Room for later chapters, then stable id', () => {
    const s = cloth([1, 2, 3]);
    const fits = report(3, 12, s).filter((t) => t.reasons.length === 0);
    // The study's hanging sprig is the one best band; the joint sprigs are its fallbacks.
    const best = fits.filter((t) => t.quality === Math.min(...fits.map((f) => f.quality)));
    expect(best.map((t) => `${t.supportId}/${t.poseId}`)).toEqual(['olive/limb0/hanging']);
    expect(resolveDetail(entry(3, 12), s, [], [{ id: '9:any', sites: [best[0].box] }])!.poseId).toBe('hanging');
    // Hold only the hanging sprig's low corner: the joint sprigs tie in the next band.
    const low: Reservation[] = [{ id: 'low', boxes: [{ x0: 525, y0: 392, x1: 575, y1: 412 }] }];
    const next = fits.filter((t) => t.quality === 1);
    expect(next.map((t) => t.supportId)).toEqual(['olive/limb0', 'olive/limb77']);
    // No future subjects: the stable id order.
    const plain = resolveDetail(entry(3, 12), s, low)!;
    expect([plain.supportId, plain.poseId]).toEqual(['olive/limb0', 'sprig']);
    // A scarce future site inside only the first sprig's room: the second keeps it open.
    const scarce: FutureSubject = { id: '9:scarce', sites: [{ x0: 600, y0: 347, x1: 620, y1: 358 }] };
    expect(resolveDetail(entry(3, 12), s, low, [scarce])!.supportId).toBe('olive/limb77');
    // Equal costs (a site both rooms cover) fall back to the stable id order.
    const shared: FutureSubject = { id: '9:shared', sites: [{ x0: 640, y0: 280, x1: 660, y1: 300 }] };
    expect(resolveDetail(entry(3, 12), s, low, [shared])!.supportId).toBe('olive/limb0');
    // A future subject already without a site costs nothing.
    const gone: FutureSubject = { id: '9:gone', sites: [] };
    expect(resolveDetail(entry(3, 12), s, low, [gone])!.supportId).toBe('olive/limb0');
    // The sole valid placement today is kept, even if it takes a later subject's last site.
    const ship = resolveDetail(entry(3, 4), s)!;
    const behind: FutureSubject = { id: '9:behind', sites: [ship.bounds] };
    expect(resolveDetail(entry(3, 4), s, [], [behind])!.previewKey).toBe(ship.previewKey);
    // Exhausted: every fitting site already held.
    const all: Reservation[] = fits.map((t, i) => ({ id: `held${i}`, boxes: [t.box] }));
    expect(resolveDetail(entry(3, 12), s, all)).toBeNull();
  });

  it('measures later subjects on the scene as if the panel were woven, once per chapter and motif', () => {
    const s = cloth([3]);
    // Room ahead uses the whole panel's geometry: the ship has a site even though bands 1–2 are bare.
    expect(sceneSites(entry(3, 4), s)).toHaveLength(1);
    expect(resolveDetail(entry(3, 4), s)).toBeNull();
    // Each chapter–motif pair once; this sitting and woven chapters never forecast.
    const ahead = remainingPanelSubjects('james', 3, ids(3), new Map([[1, new Set(ids(1))]]));
    expect(ahead.map((f) => f.id)).toEqual(['2:ring', '2:wheat', '4:village', '4:mist', '5:moths', '5:wheat', '5:door', '5:flask', '5:rain']);
    expect(new Set(ahead.map((f) => f.id)).size).toBe(ahead.length);
    // A split chapter's unread verses still count; its read verses don't.
    const split = remainingPanelSubjects('james', 3, upTo(3, 6), new Map([[1, new Set(upTo(1, 8))]]));
    expect(split.map((f) => f.id)).toContain('1:flowers');
    expect(split.map((f) => f.id)).not.toContain('1:waves');
    expect(split.map((f) => f.id)).toContain('3:songbird');
    expect(split.map((f) => f.id)).not.toContain('3:boat');
    // Only the verses of the sitting are ever offered.
    expect(eligibleVerseIds('james', 3, upTo(3, 6), { first: 1, last: 6 })).toEqual([4, 5]);
  });

  it('offers exactly what it later draws: preview, thumbnail, save and replay share one result', () => {
    const w = world();
    seal(w, '2027-01-04', 1);
    seal(w, '2027-01-05', 2);
    seal(w, '2027-01-06', 3);
    const { st, list } = offers(w.db, '2027-01-06', 3);
    expect(list.map((c) => c.verse)).toEqual([4, 5, 7, 12]);
    const ship = pick(w, '2027-01-06', 3, 4)!;
    const [replayed] = placements(w.db);
    expect(replayed.previewKey).toBe(ship.previewKey);
    expect(digest(replayed.nodes)).toBe(digest(ship.placement.nodes));
    const drawn = applyDetailsToScene(st.preChoiceScene, [replayed]);
    const thumb = cropScene(applyDetailsToScene(st.preChoiceScene, [ship.placement]), ship.crop);
    expect(digest(groupsOf(drawn.root).find((g) => g.id === 'detail/j03-v4'))).toBe(digest(groupsOf(thumb.root).find((g) => g.id === 'detail/j03-v4')));
    expect(drawsOf(thumb.root).length).toBeLessThan(drawsOf(drawn.root).length);
  });

  it('holds earlier choices through later seals, linen, edits, removal, rereads and a restore', () => {
    const w = world();
    const held: string[] = [];
    const still = () => expect(placements(w.db).map(keyOf).slice(0, held.length)).toEqual(held);
    seal(w, '2027-01-04', 1);
    const waves = pick(w, '2027-01-04', 1, 6)!;
    held.push(keyOf(placements(w.db)[0]));
    seal(w, '2027-01-05', 2);
    pick(w, '2027-01-05', 2, 2);
    still();
    held.push(keyOf(placements(w.db)[1]));
    seal(w, '2027-01-06', 3);
    pick(w, '2027-01-06', 3, 4);
    still();
    held.push(keyOf(placements(w.db)[2]));
    // Three days away: the return lays linen, and every earlier detail keeps its pose and commands.
    seal(w, '2027-01-10', 4);
    const back = offers(w.db, '2027-01-10', 4);
    expect(back.st.preChoiceScene.repairs?.length).toBe(1);
    still();
    // The mist would cross the ship and the ring: filtered out before the list is formed.
    expect(back.list.map((c) => c.verse)).toEqual([13]);
    pick(w, '2027-01-10', 4, 13);
    // Edits on the active day: remove, then choose again; the earlier ones never move.
    pick(w, '2027-01-10', 4, null);
    expect(placements(w.db)).toHaveLength(3);
    still();
    pick(w, '2027-01-10', 4, 13);
    still();
    held.push(keyOf(placements(w.db)[3]));
    // A reread of James 1 choosing 1:6 again deepens it in place rather than taking a new slot.
    seal(w, '2027-01-11', 1);
    const again = pick(w, '2027-01-11', 1, 6)!;
    expect(again.placement.bounds).toEqual(waves.placement.bounds);
    expect(digest(again.placement.nodes)).toBe(digest(waves.placement.nodes));
    still();
    const all = placements(w.db);
    expect(all).toHaveLength(5);
    const drawn = applyDetailsToScene(offers(w.db, '2027-01-11', 1).st.preChoiceScene, all);
    expect(groupsOf(drawn.root).find((g) => g.id === 'details')!.items.map((g) => g.id)).toEqual([
      'detail/j01-v6', 'detail/j02-v2', 'detail/j03-v4', 'detail/j04-v13', 'detail/j01-v6#2',
    ]);
    // Placement is in the fixed logical grid: the crop is the same whatever the screen.
    expect(again.crop).toEqual(waves.crop);
    // A restored log rebuilds the very same placements.
    const restored = openTestDb();
    migrate(restored);
    restoreDump(restored, buildDump(w.db, w.now), { now: w.now });
    expect(placements(restored).map(keyOf)).toEqual(all.map(keyOf));
  });

  it('routes later linen around an earlier chosen detail, never clipping or moving it', () => {
    const hits = (a: readonly Box[], b: readonly Box[]) => a.some((p) => b.some((q) => p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1));
    const rest = (w: World) => {
      // A day away, then three, then the reader returns.
      seal(w, '2027-01-06', 2);
      seal(w, '2027-01-10', 3);
      seal(w, '2027-01-11', 4);
    };
    const w = world();
    seal(w, '2027-01-04', 1);
    pick(w, '2027-01-04', 1, 11);
    const before = placements(w.db)[0];
    rest(w);
    const plain = world();
    seal(plain, '2027-01-04', 1);
    rest(plain);
    const flowers = placements(w.db)[0];
    // Without the choice the first pause's linen would lie across the flowers' room: the test bites.
    const bare = loadSealPickState(plain.db, CANON, { day: '2027-01-11', book: 'james', chapter: 4 })!.preChoiceScene;
    expect(hits((bare.repairs ?? []).flatMap((r) => r.boxes ?? [r.bounds]), before.reserved)).toBe(true);
    const st = loadSealPickState(w.db, CANON, { day: '2027-01-11', book: 'james', chapter: 4 })!;
    expect(keyOf(flowers)).toBe(keyOf(before));
    expect(st.committedDetails.map(keyOf)).toEqual([keyOf(before)]);
    const repairs = st.preChoiceScene.repairs ?? [];
    expect(repairs.map((r) => r.days)).toEqual([1, 3]);
    for (const r of repairs) expect(hits(r.boxes ?? [r.bounds], before.reserved), `linen ${r.id}`).toBe(false);
    // The journal's own snapshot, held the same way, weaves the same cloth.
    const unheld = { ...st.preChoiceWeave, held: undefined };
    expect(jamesCloth(holdDetails(unheld, st.held)).repairs).toEqual(repairs);
    // The detail's commands are drawn exactly as chosen, under the linen's exclusion.
    const drawn = applyDetailsToScene(st.preChoiceScene, st.committedDetails);
    expect(digest(groupsOf(drawn.root).find((g) => g.id === 'detail/j01-v11')!.items)).toBe(digest(before.nodes));
    // A restored log lays the same linen around the same flowers.
    const restored = openTestDb();
    migrate(restored);
    restoreDump(restored, buildDump(w.db, w.now), { now: w.now });
    const again = loadSealPickState(restored, CANON, { day: '2027-01-11', book: 'james', chapter: 4 })!;
    expect(placements(restored).map(keyOf)).toEqual([keyOf(before)]);
    expect(digest(again.preChoiceScene.repairs)).toBe(digest(repairs));
  });

  it('lays a crowded return in a quiet lane of its field rather than across a held detail', () => {
    const terrace = JAMES.terrace!;
    const field = (j: number) => ({ top: terrace.surface(j), foot: terrace.surface(j + 1) });
    // A held detail filling the middle of every field from edge to edge: no ordinary strip clears it.
    const boxes = [0, 1, 2, 3].flatMap((j) => linenColumns({ ...field(j), x0: 0, x1: 760, a: 0.36, b: 0.64 }, 8));
    const base = {
      ...snap([1, 2, 3]),
      repairs: [{ from: '2027-01-05', to: '2027-01-07', days: 3, open: false, sites: [{ chapter: 2, verses: ids(2) }] }],
    };
    const free = jamesCloth(base).repairs!;
    expect(hits(free[0].boxes!, boxes)).toBe(true);
    const held = jamesCloth(holdDetails(base, [{ id: 'pick:1', day: '2027-01-04', boxes }])).repairs!;
    expect(held).toHaveLength(1);
    expect(held[0].picks).toBe(3);
    expect(hits(held[0].boxes!, boxes)).toBe(false);
    // All three picks in one quiet lane of the study's middle field, following its contour.
    const lane = quietLanes().find(([a, b]) =>
      pointsOf(held[0].d).every(([x, y]) => {
        const { top, foot } = field(2);
        const at = (v: number) => top(x) + (foot(x) - top(x)) * v;
        return y >= at(a - 0.02) - 0.5 && y <= at(b + 0.02) + 0.5;
      }),
    );
    expect(lane).toBeDefined();
    // A detail chosen on or after the pause's first day never bends it; nor does an absent one.
    expect(holdDetails(base, [{ id: 'pick:2', day: '2027-01-05', boxes }])).toBe(base);
    expect(holdDetails(base, [])).toBe(base);
    function hits(a: readonly Box[], b: readonly Box[]) {
      return a.some((p) => b.some((q) => p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1));
    }
  });

  it('places the ship the same whichever order James 1–3 were read in', () => {
    const inOrder = world();
    const outOfOrder = world();
    for (const [w, order] of [
      [inOrder, [1, 2, 3]],
      [outOfOrder, [2, 1, 3]],
    ] as const) {
      order.forEach((ch, i) => seal(w, `2027-01-0${4 + i}`, ch));
      pick(w, '2027-01-06', 3, 4);
    }
    const [a] = placements(inOrder.db);
    const [b] = placements(outOfOrder.db);
    expect(keyOf(b)).toBe(keyOf(a));
    expect(b.bounds).toEqual(a.bounds);
  });
});

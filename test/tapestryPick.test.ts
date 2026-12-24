import { describe, expect, it, vi } from 'vitest';
import { buildDump, restoreDump } from '../src/backup/dump';
import type { SqlDb } from '../src/log/db';
import { Log, deriveDayRow, meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import {
  loadOpenCloth,
  loadSealPickState,
  readWeaveEvents,
  readWeaveStream,
  resolvePickStream,
  savePick,
  type WeaveStreamEvent,
} from '../src/log/tapestry';
import { useSession } from '../src/state/session';
import {
  J05_CATALOGUE,
  V1_CATALOGUE,
  catalogueEntry,
  choiceExcerpt,
  verseExcerpt,
  eligibleChoices,
  eligibleVerseIds,
  remainingPanelSubjects,
} from '../src/tapestry/choices';
import {
  applyDetailsToScene,
  cropScene,
  detailCrop,
  pathContours,
  resolveDetail,
} from '../src/tapestry/details';
import { awayFor, daysAway, project, weaveOf, type Canon } from '../src/tapestry/history';
import { jamesCloth } from '../src/tapestry/james';
import { drawsOf, groupsOf, pointsOf, type Scene } from '../src/tapestry/scene';
import { overlaps } from '../src/tapestry/placement';
import { clothHit, coverTargets, inspectTargets } from '../src/tapestry/linen';
import { bundledChapterCount, bundledVerseIds, BundledProvider } from '../src/text';
import type { BundledBible } from '../src/text/provider';
import { openTestDb } from './util/testDb';
import { clearWovenCloths, wovenCloth, wovenWithDetails } from '../src/tapestry/clothCache';
import { loadJournal } from '../src/tapestry/history';
import { tapestryCloth } from '../src/tapestry/valley';

// S09 speed: count every cloth woven (the real tapestryCloth, passed through).
const weaves = vi.hoisted(() => ({ n: 0 }));
vi.mock('../src/tapestry/valley', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/tapestry/valley')>();
  return {
    ...real,
    tapestryCloth: (...args: Parameters<typeof real.tapestryCloth>) => {
      weaves.n++;
      return real.tapestryCloth(...args);
    },
  };
});

// tapestry-art S09 — Choose a verse after sealing.
// End-to-end tests over migrated SQLite, Log, actual session.seal,
// choices/eligibility, details/placement, synchronous savePick transactions,
// stream replay, and buildDump/restoreDump v1/v2.

// eslint-disable-next-line @typescript-eslint/no-require-imports
const WEB: BundledBible = require('../assets/bible/web.json');
const CANON: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };

function utc(day: string, hour = 9, minute = 0): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, hour, minute, 0);
}

function seedJames1to4(db: SqlDb, log: Log, setNow: (ms: number) => void) {
  const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
  days.forEach((day, i) => {
    const ch = i + 1;
    const ids = bundledVerseIds('james', ch);
    setNow(utc(day, 8, 0));
    log.write({
      type: 'seal',
      book: 'james',
      chapter: ch,
      sitting: 0,
      before_nudge: 1,
      verses_count: ids.length,
      verse_first: ids[0],
      verse_last: ids[ids.length - 1],
    });
    deriveDayRow(db, log, day);
  });
}

function makeFixture(opts: { withJames1to4?: boolean; day?: string; hour?: number } = {}) {
  const db = openTestDb();
  migrate(db);
  let nowMs = utc(opts.day ?? '2026-12-05', opts.hour ?? 9, 15);
  const setNow = (ms: number) => { nowMs = ms; };
  const log = new Log({ db, buildSha: 'test-sha', now: () => nowMs });
  const text = new BundledProvider(WEB);

  meta.set(db, 'current_book', 'james');
  meta.set(db, 'current_chapter', '5');
  meta.set(db, 'current_sitting', '0');
  meta.set(db, 'next_book', '1peter');
  meta.set(db, 'book_started_local_date', '2026-12-01');
  if (opts.withJames1to4 !== false) {
    seedJames1to4(db, log, setNow);
    setNow(utc(opts.day ?? '2026-12-05', opts.hour ?? 9, 15));
  }
  return { db, log, text, setNow, getNow: () => nowMs };
}

async function sealJames5ViaSession(f: ReturnType<typeof makeFixture>, day = '2026-12-05') {
  await useSession.getState().load(f.db, f.log, f.text, day);
  const s = useSession.getState();
  expect(s.status).toBe('ready');
  expect(s.book).toBe('james');
  expect(s.chapter).toBe(5);
  const res = await useSession.getState().seal(f.db, f.log, f.text, day, { readingId: s.readingId });
  expect(res.ok).toBe(true);
  expect(res.ok && res.finishedBook).toBe('james');
  return useSession.getState();
}

function sceneForJames(seals: ReturnType<typeof readWeaveEvents>): Scene {
  if (seals.length === 0) return jamesCloth({ book: 'james', chapterTotal: 5, chapters: [] });
  const h = project(seals, CANON);
  const b = h.books.get('james')!;
  return jamesCloth(weaveOf(b, CANON, awayFor(b, h, daysAway(seals))));
}

function sealCount(db: SqlDb): number {
  return db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE type = 'seal'`)?.n ?? 0;
}

function pickCount(db: SqlDb): number {
  return db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE type = 'tapestry_pick'`)?.n ?? 0;
}

describe('tapestry-art S09 — choices, details, savePick, replay & backup', { timeout: 60_000 }, () => {
  it('offers all five James 5 motifs on a full James 1–5 cloth with exact WEB excerpts and source labels', async () => {
    const f = makeFixture({ withJames1to4: true });
    await sealJames5ViaSession(f, '2026-12-05');

    const state = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    expect(state).not.toBeNull();
    expect(state.expectedSeal.book).toBe('james');
    expect(state.expectedSeal.chapter).toBe(5);
    expect(state.expectedSeal.range).toEqual({ first: 1, last: 20 });

    const sittingIds = bundledVerseIds('james', 5);
    const webChoices = eligibleChoices({
      book: 'james',
      chapter: 5,
      sittingIds,
      range: state.expectedSeal.range,
      scene: state.preChoiceScene,
      reservations: state.preChoiceReservations,
      coveredInPanel: state.coveredInPanel,
      activeTranslation: 'web',
    });
    expect(webChoices.map((c) => c.verse)).toEqual([2, 7, 9, 14, 18]);
    for (const c of webChoices) {
      expect(c.sourceLabel).toBe('WEB');
      expect(c.showSourceLabel).toBe(false);
      expect(c.excerpt.length).toBeGreaterThan(10);
      expect(c.placement.nodes.length).toBeGreaterThan(0);
      expect(c.crop).toEqual(c.placement.crop);
      expect(c.accessibilityLabel.length).toBeGreaterThan(0);
    }

    // Active translation differs → retains WEB source label on every quote/preview.
    const nivChoices = eligibleChoices({
      book: 'james',
      chapter: 5,
      sittingIds,
      range: state.expectedSeal.range,
      scene: state.preChoiceScene,
      reservations: state.preChoiceReservations,
      coveredInPanel: state.coveredInPanel,
      activeTranslation: 'niv',
    });
    expect(nivChoices.every((c) => c.showSourceLabel && c.sourceLabel === 'WEB')).toBe(true);

    // Omitted verses and unknown/missing ranges offer nothing or skip the omission.
    expect(
      eligibleChoices({
        book: 'james',
        chapter: 5,
        sittingIds,
        range: null,
        scene: state.preChoiceScene,
      }),
    ).toEqual([]);
    const omitted = eligibleChoices({
      book: 'james',
      chapter: 5,
      sittingIds,
      range: state.expectedSeal.range,
      scene: state.preChoiceScene,
      canonicalVerseIds: sittingIds.filter((v) => v !== 14),
    });
    expect(omitted.map((c) => c.verse)).not.toContain(14);
    expect(
      eligibleChoices({
        book: 'james',
        chapter: 5,
        sittingIds,
        range: state.expectedSeal.range,
        scene: state.preChoiceScene,
        quoteVerse: (_b, _c, v) => (v === 14 ? null : 'ok'),
      }).map((c) => c.verse),
    ).not.toContain(14);

    // On James 5 alone (no bands 1–4), door/flask/wheat are unplaceable and omitted.
    const solo = makeFixture({ withJames1to4: false });
    await sealJames5ViaSession(solo, '2026-12-05');
    const soloState = loadSealPickState(solo.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    const soloChoices = eligibleChoices({
      book: 'james',
      chapter: 5,
      sittingIds,
      range: soloState.expectedSeal.range,
      scene: soloState.preChoiceScene,
    });
    expect(soloChoices.map((c) => c.verse)).not.toContain(9); // doorway in band 2–3
    expect(soloChoices.map((c) => c.verse)).not.toContain(14); // flask in band 1–2
    expect(soloChoices.map((c) => c.verse)).not.toContain(7); // wheat in band 1
  });

  it('inserts committed motif commands strictly under seams/border/count/grain using the exact same preview crop', async () => {
    const f = makeFixture({ withJames1to4: true });
    await sealJames5ViaSession(f, '2026-12-05');
    const state = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    const entry14 = catalogueEntry('james', 5, 14)!;
    const resolved = resolveDetail(entry14, state.preChoiceScene)!;
    expect(resolved).not.toBeNull();
    expect(resolved.crop).toEqual(detailCrop(541, 328, 133));
    expect(resolved.protectedFeatures).toContain('woven-body');
    expect(resolved.contact.length).toBeGreaterThan(0);

    const applied = applyDetailsToScene(state.preChoiceScene, [resolved]);
    const ids = applied.root.items.map((n) => n.id);
    const detailsIdx = ids.indexOf('details');
    const seamsIdx = ids.indexOf('seams');
    const grainIdx = ids.indexOf('grain');
    expect(detailsIdx).toBeGreaterThan(-1);
    expect(detailsIdx).toBeLessThan(seamsIdx);
    expect(detailsIdx).toBeLessThan(grainIdx);

    const detailGroup = groupsOf(applied.root).find((g) => g.id === 'detail/j05-v14')!;
    expect(drawsOf(detailGroup).length).toBeGreaterThan(10);
    // J05 catalogue never stores Scripture quotations.
    for (const e of J05_CATALOGUE) {
      expect('excerpt' in e).toBe(false);
    }
  });

  it('thumbnails draw only the committed commands that reach their crop, unchanged and in order', async () => {
    const f = makeFixture({ withJames1to4: true });
    await sealJames5ViaSession(f, '2026-12-05');
    const state = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    const offers = eligibleChoices({
      book: 'james',
      chapter: 5,
      sittingIds: bundledVerseIds('james', 5),
      range: state.expectedSeal.range,
      scene: state.preChoiceScene,
      reservations: state.preChoiceReservations,
    });
    expect(offers.length).toBeGreaterThan(0);
    const contourCount = (s: Scene) => drawsOf(s.root).reduce((n, d) => n + (pathContours(d.d)?.length ?? 1), 0);
    const subsequence = (part: string[], whole: string[]) => {
      let i = 0;
      for (const w of whole) if (i < part.length && part[i] === w) i++;
      return i === part.length;
    };
    for (const offer of offers) {
      const full = applyDetailsToScene(state.preChoiceScene, [...state.priorDetails, offer.placement]);
      const thumb = cropScene(full, offer.crop);
      const fullDraws = drawsOf(full.root);
      const thumbDraws = drawsOf(thumb.root);
      // Cheap: a small fraction of the cloth's paths (5:14: 21,952 → 1,394; S09 device ANR).
      expect(contourCount(thumb)).toBeLessThan(contourCount(full) * 0.15);
      expect(thumbDraws.length).toBeLessThan(fullDraws.length);
      // Faithful: the same draws in the same order, each path the original's own contours.
      const byId = new Map(fullDraws.map((d) => [d.id, d]));
      const order = fullDraws.map((d) => d.id);
      expect(subsequence(thumbDraws.map((d) => d.id), order)).toBe(true);
      for (const d of thumbDraws) {
        const o = byId.get(d.id)!;
        expect({ ...d, d: '' }).toEqual({ ...o, d: '' });
        const kept = pathContours(d.d)!.map((p) => p.text);
        expect(subsequence(kept, pathContours(o.d)!.map((p) => p.text))).toBe(true);
      }
      // Complete: every contour of the full scene that reaches the crop is kept.
      const [cx, cy, cw, ch] = offer.crop;
      const keptText = new Set(thumbDraws.flatMap((d) => (pathContours(d.d) ?? []).map((p) => `${d.id}|${p.text}`)));
      for (const d of fullDraws) {
        for (const p of pathContours(d.d) ?? []) {
          const inside = p.box.x1 >= cx && p.box.x0 <= cx + cw && p.box.y1 >= cy && p.box.y0 <= cy + ch;
          if (inside) expect(keptText.has(`${d.id}|${p.text}`)).toBe(true);
        }
      }
      // The offer's own motif is in the thumbnail.
      expect(groupsOf(thumb.root).some((g) => g.id === `detail/${offer.placement.key}`)).toBe(true);
    }
  });

  it('weaves the cloth once across the journal, five thumbnails, a pick, a switch and a removal, drawing the same commands', async () => {
    const f = makeFixture({ withJames1to4: true });
    await sealJames5ViaSession(f, '2026-12-05');
    clearWovenCloths();
    weaves.n = 0;
    const target = { day: '2026-12-05', book: 'james', chapter: 5 };
    const sittingIds = bundledVerseIds('james', 5);
    const load = () => {
      const journal = loadJournal(f.db, target, CANON);
      if (journal.status !== 'ready') throw new Error(journal.status);
      const state = loadSealPickState(f.db, CANON, target)!;
      const offers = eligibleChoices({
        book: 'james',
        chapter: 5,
        sittingIds,
        range: state.expectedSeal.range,
        scene: state.preChoiceScene,
        reservations: state.preChoiceReservations,
        coveredInPanel: state.coveredInPanel,
      });
      // The journal's picture and every offer's thumbnail, as Tapestry.tsx builds them.
      wovenWithDetails(journal.weave, 5, state.committedDetails);
      for (const o of offers) cropScene(wovenWithDetails(state.preChoiceWeave, 5, [...state.priorDetails, o.placement])!, o.crop);
      return { journal, state, offers };
    };
    let { journal, state, offers } = load();
    for (const verse of [14, 18, null]) {
      const offer = offers.find((o) => o.verse === verse);
      const res = savePick(f.db, f.log, state.expectedSeal, state.latestPickId, offers.map((o) => o.verse), verse, offer?.previewKey ?? null, {
        canon: CANON,
        sittingIds,
      });
      expect(res.ok && res.status).toBe(verse === null ? 'removed' : 'saved');
      ({ journal, state, offers } = load());
    }
    expect(weaves.n).toBe(1);

    // Byte-identical to weaving afresh: the cache changes when, never what, is drawn.
    const fresh = tapestryCloth(journal.weave, 5)!;
    expect(JSON.stringify(wovenCloth(journal.weave, 5))).toBe(JSON.stringify(fresh));
    const details = [...state.priorDetails, offers.find((o) => o.verse === 18)!.placement];
    expect(JSON.stringify(wovenWithDetails(journal.weave, 5, details))).toBe(JSON.stringify(applyDetailsToScene(fresh, details)));
    // A second crop (contours reused) matches a crop of a freshly woven scene.
    const crop = offers[0].crop;
    expect(JSON.stringify(cropScene(wovenWithDetails(journal.weave, 5, details)!, crop))).toBe(
      JSON.stringify(cropScene(applyDetailsToScene(tapestryCloth(journal.weave, 5)!, details), crop)),
    );
  });

  it('splits paths into exact contours with conservative bounds', () => {
    const d = 'M0 0L10 0L10 10ZM20 20h5v5h-5ZM40 40A5 5 0 1 0 50 40A5 5 0 1 0 40 40Z';
    const parts = pathContours(d)!;
    expect(parts.map((p) => p.text).join('')).toBe(d);
    expect(parts).toHaveLength(3);
    expect(parts[1].box).toEqual({ x0: 20, y0: 20, x1: 25, y1: 25 });
    expect(parts[2].box.y0).toBeLessThanOrEqual(35);
    expect(parts[2].box.y1).toBeGreaterThanOrEqual(45);
    expect(pathContours('m0 0l1 1')).toBeNull();
    expect(pathContours('M0 0S1 1 2 2')).toBeNull();
  });

  it('saves, switches, removes, suppresses duplicate taps, and never adds an extra seal or alters derived days', async () => {
    const f = makeFixture({ withJames1to4: true });
    await sealJames5ViaSession(f, '2026-12-05');
    const sealsBefore = sealCount(f.db);
    const daysBefore = f.log.daysBetween('2026-12-01', '2026-12-05');

    // Note: session.seal writes book_finish and book_start AFTER the seal.
    // Picks must still attach to the latest seal across book_finish!
    const eventsAfterSeal = f.log.eventsOn('2026-12-05');
    expect(eventsAfterSeal.some((e) => e.type === 'book_finish')).toBe(true);

    const s1 = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    const sittingIds = bundledVerseIds('james', 5);
    const list1 = eligibleChoices({
      book: 'james',
      chapter: 5,
      sittingIds,
      range: s1.expectedSeal.range,
      scene: s1.preChoiceScene,
      reservations: s1.preChoiceReservations,
    });
    const c14 = list1.find((c) => c.verse === 14)!;
    const c18 = list1.find((c) => c.verse === 18)!;
    const eligibleIds = list1.map((c) => c.verse);

    // Choose 5:14.
    const r1 = savePick(f.db, f.log, s1.expectedSeal, s1.latestPickId, eligibleIds, 14, c14.previewKey, {
      canon: CANON,
      sittingIds,
    });
    expect(r1.ok && r1.status).toBe('saved');
    expect(pickCount(f.db)).toBe(1);

    // Verify stored row: only type/book/chapter/sitting/verse_first populated; verse_last is null.
    const row1 = f.db.get<WeaveStreamEvent>(`SELECT * FROM events WHERE type = 'tapestry_pick' ORDER BY id DESC LIMIT 1`)!;
    expect(row1.verse_first).toBe(14);
    expect(row1.verse_last).toBeNull();
    expect(row1.book).toBe('james');
    expect(row1.chapter).toBe(5);
    expect(row1.sitting).toBe(0);
    expect(row1.local_date).toBe('2026-12-05');

    // Duplicate tap on 5:14 is a no-op (no new row written).
    const s2 = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    expect(s2.currentPick?.verse).toBe(14);
    const rDup = savePick(f.db, f.log, s2.expectedSeal, s2.latestPickId, eligibleIds, 14, c14.previewKey, {
      canon: CANON,
      sittingIds,
    });
    expect(rDup).toMatchObject({ ok: true, status: 'noop', verse: 14 });
    expect(pickCount(f.db)).toBe(1);

    // Switch to 5:18 (reopening keeps full choice list independent of 5:14).
    const r2 = savePick(f.db, f.log, s2.expectedSeal, s2.latestPickId, eligibleIds, 18, c18.previewKey, {
      canon: CANON,
      sittingIds,
    });
    expect(r2.ok && r2.status).toBe('saved');
    expect(pickCount(f.db)).toBe(2);

    const s3 = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    expect(s3.currentPick?.verse).toBe(18);
    expect(s3.committedDetails.map((d) => d.verse)).toEqual([18]);

    // Removal works even when zero replacements/eligibleIds are provided.
    const rRem = savePick(f.db, f.log, s3.expectedSeal, s3.latestPickId, [], null, null, {
      canon: CANON,
      sittingIds: [],
    });
    expect(rRem.ok && rRem.status).toBe('removed');
    expect(pickCount(f.db)).toBe(3);

    const s4 = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    expect(s4.currentPick).toBeNull();
    expect(s4.committedDetails).toEqual([]);
    expect(s4.latestPickId).not.toBeNull(); // clear event counts as latest pick id!

    // Duplicate removal is also a no-op.
    const rRemDup = savePick(f.db, f.log, s4.expectedSeal, s4.latestPickId, [], null, null, {
      canon: CANON,
      sittingIds: [],
    });
    expect(rRemDup).toMatchObject({ ok: true, status: 'noop', verse: null });
    expect(pickCount(f.db)).toBe(3);

    // Stale pick id (from before removal) is refused.
    const rStalePick = savePick(f.db, f.log, s3.expectedSeal, s3.latestPickId, eligibleIds, 14, c14.previewKey, {
      canon: CANON,
      sittingIds,
    });
    expect(rStalePick).toMatchObject({ ok: false, reason: 'stale-pick' });

    // No extra seal and derived days rows are untouched.
    expect(sealCount(f.db)).toBe(sealsBefore);
    expect(f.log.daysBetween('2026-12-01', '2026-12-05')).toEqual(daysBefore);
  });

  it('rejects stale preview keys, stale seal id, stale generation, writer 4 AM rollover, and interrupted writes', async () => {
    const f = makeFixture({ withJames1to4: true, day: '2026-12-05', hour: 9 });
    await sealJames5ViaSession(f, '2026-12-05');
    const s = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    const sittingIds = bundledVerseIds('james', 5);
    const list = eligibleChoices({
      book: 'james',
      chapter: 5,
      sittingIds,
      range: s.expectedSeal.range,
      scene: s.preChoiceScene,
    });
    const c14 = list.find((c) => c.verse === 14)!;
    const eligibleIds = list.map((c) => c.verse);

    // Stale preview key (tampered pose/support/crop).
    for (const badKey of [
      null,
      c14.previewKey.replace('pose:resting', 'pose:other'),
      c14.previewKey.replace('sup:field/2', 'sup:field/0'),
      c14.previewKey.replace('c:', 'c:99'),
    ]) {
      const res = savePick(f.db, f.log, s.expectedSeal, s.latestPickId, eligibleIds, 14, badKey, {
        canon: CANON,
        sittingIds,
      });
      expect(res).toMatchObject({ ok: false, reason: 'stale-preview' });
    }
    expect(pickCount(f.db)).toBe(0);

    // Stale seal id / range.
    expect(
      savePick(f.db, f.log, { ...s.expectedSeal, id: s.expectedSeal.id - 1 }, null, eligibleIds, 14, c14.previewKey, {
        canon: CANON,
        sittingIds,
      }),
    ).toMatchObject({ ok: false, reason: 'stale-seal' });
    expect(
      savePick(f.db, f.log, { ...s.expectedSeal, range: { first: 1, last: 10 } }, null, eligibleIds, 14, c14.previewKey, {
        canon: CANON,
        sittingIds,
      }),
    ).toMatchObject({ ok: false, reason: 'stale-seal' });

    // Stale generation.
    expect(
      savePick(f.db, f.log, { ...s.expectedSeal, generation: 'gen-1' }, null, eligibleIds, 14, c14.previewKey, {
        canon: CANON,
        sittingIds,
        liveGeneration: () => 'gen-2',
      }),
    ).toMatchObject({ ok: false, reason: 'stale-generation' });

    // Writer day rollover across 4 AM: rolls back ONLY this pick; seal stays untouched.
    f.setNow(utc('2026-12-06', 4, 5)); // local_date flips to 2026-12-06
    const rRoll = savePick(f.db, f.log, s.expectedSeal, s.latestPickId, eligibleIds, 14, c14.previewKey, {
      canon: CANON,
      sittingIds,
    });
    expect(rRoll).toMatchObject({ ok: false, reason: 'day-changed' });
    expect(pickCount(f.db)).toBe(0);
    expect(sealCount(f.db)).toBe(5);

    // Clock rollback to previous day is also rejected and rolled back.
    f.setNow(utc('2026-12-04', 12, 0));
    const rBack = savePick(f.db, f.log, s.expectedSeal, s.latestPickId, eligibleIds, 14, c14.previewKey, {
      canon: CANON,
      sittingIds,
    });
    expect(rBack).toMatchObject({ ok: false, reason: 'day-changed' });
    expect(pickCount(f.db)).toBe(0);

    // Interrupted write (DB throws during write) rolls back cleanly; retry succeeds idempotently.
    f.setNow(utc('2026-12-05', 10, 0));
    let failNext = true;
    const flakyDb: SqlDb = {
      run: (sql, params) => {
        if (failNext && sql.includes('INSERT INTO events')) {
          failNext = false;
          throw new Error('disk full');
        }
        f.db.run(sql, params);
      },
      all: (sql, params) => f.db.all(sql, params),
      get: (sql, params) => f.db.get(sql, params),
      tx: (fn) => f.db.tx(fn),
    };
    const flakyLog = new Log({ db: flakyDb, buildSha: 'test-sha', now: f.getNow });
    const rFail = savePick(flakyDb, flakyLog, s.expectedSeal, s.latestPickId, eligibleIds, 14, c14.previewKey, {
      canon: CANON,
      sittingIds,
    });
    // Plate proposal-retry: the reading is safe, the verse was not saved.
    expect(rFail).toEqual({ ok: false, reason: 'failed', message: 'Your reading is sealed. We couldn’t save the verse.' });
    expect(pickCount(f.db)).toBe(0);
    expect(sealCount(f.db)).toBe(5);

    const rRetry = savePick(f.db, f.log, s.expectedSeal, s.latestPickId, eligibleIds, 14, c14.previewKey, {
      canon: CANON,
      sittingIds,
    });
    expect(rRetry.ok && rRetry.status).toBe('saved');
    expect(pickCount(f.db)).toBe(1);

    // A removal that fails says so too, and the saved verse stays.
    failNext = true;
    const rRemove = savePick(flakyDb, flakyLog, s.expectedSeal, rRetry.ok ? rRetry.pickId : null, eligibleIds, null, null, {
      canon: CANON,
      sittingIds,
    });
    expect(rRemove).toEqual({ ok: false, reason: 'failed', message: 'Your reading is sealed. We couldn’t remove the verse.' });
    expect(pickCount(f.db)).toBe(1);
  });

  it('replays stream with orphans, invalid seals resetting parent, book_finish, malformed picks, and last-valid-wins', async () => {
    const f = makeFixture({ withJames1to4: true });
    await sealJames5ViaSession(f, '2026-12-05');
    const seals = readWeaveEvents(f.db);
    const j5Seal = seals[seals.length - 1];

    const synth: WeaveStreamEvent[] = [
      // Orphan pick before any seal → ignored.
      { id: 0, ts: 1, tz_offset: 0, local_date: '2026-12-01', type: 'tapestry_pick', book: 'james', chapter: 5, sitting: 0, verse_first: 14, verse_last: null },
      ...seals.map((s) => ({ ...s, type: 'seal' as const })),
      // Unrelated event (book_finish) and unknown type do NOT reset the parent!
      { id: j5Seal.id + 1, ts: j5Seal.ts, tz_offset: 0, local_date: j5Seal.local_date, type: 'book_finish', book: 'james', chapter: 5, sitting: null, verse_first: null, verse_last: null },
      { id: j5Seal.id + 2, ts: j5Seal.ts, tz_offset: 0, local_date: j5Seal.local_date, type: 'future_unknown_event', book: 'james', chapter: 5, sitting: null, verse_first: null, verse_last: null },
      // Valid pick 5:14.
      { id: j5Seal.id + 3, ts: j5Seal.ts + 1000, tz_offset: 0, local_date: j5Seal.local_date, type: 'tapestry_pick', book: 'james', chapter: 5, sitting: 0, verse_first: 14, verse_last: null },
      // Malformed picks (wrong day, non-null verse_last, out of range, unknown verse) → ignored, 5:14 stays!
      { id: j5Seal.id + 4, ts: j5Seal.ts + 2000, tz_offset: 0, local_date: '2026-12-06', type: 'tapestry_pick', book: 'james', chapter: 5, sitting: 0, verse_first: 18, verse_last: null },
      { id: j5Seal.id + 5, ts: j5Seal.ts + 3000, tz_offset: 0, local_date: j5Seal.local_date, type: 'tapestry_pick', book: 'james', chapter: 5, sitting: 0, verse_first: 18, verse_last: 18 },
      { id: j5Seal.id + 6, ts: j5Seal.ts + 4000, tz_offset: 0, local_date: j5Seal.local_date, type: 'tapestry_pick', book: 'james', chapter: 5, sitting: 0, verse_first: 99, verse_last: null },
      // Invalid seal resets parent so later pick CANNOT leak back to j5Seal!
      { id: j5Seal.id + 7, ts: j5Seal.ts + 5000, tz_offset: 0, local_date: 'bad-date', type: 'seal', book: 'nonexistent', chapter: 99, sitting: 0, verse_first: null, verse_last: null },
      { id: j5Seal.id + 8, ts: j5Seal.ts + 6000, tz_offset: 0, local_date: j5Seal.local_date, type: 'tapestry_pick', book: 'james', chapter: 5, sitting: 0, verse_first: 18, verse_last: null },
    ];

    const replayed = resolvePickStream(synth, CANON);
    expect(replayed.picksBySeal.get(j5Seal.id)?.verse).toBe(14);
    expect(replayed.ignoredPicks).toBe(5);
    expect(replayed.latestPickIdBySeal.get(j5Seal.id)).toBe(j5Seal.id + 6);
  });

  it('round-trips tapestry_pick through buildDump and restoreDump for both format v1 and v2', async () => {
    const f = makeFixture({ withJames1to4: true });
    await sealJames5ViaSession(f, '2026-12-05');
    const s = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    const sittingIds = bundledVerseIds('james', 5);
    const list = eligibleChoices({
      book: 'james',
      chapter: 5,
      sittingIds,
      range: s.expectedSeal.range,
      scene: s.preChoiceScene,
    });
    const c14 = list.find((c) => c.verse === 14)!;
    const saved = savePick(f.db, f.log, s.expectedSeal, s.latestPickId, list.map((c) => c.verse), 14, c14.previewKey, {
      canon: CANON,
      sittingIds,
    });
    expect(saved.ok).toBe(true);

    const beforeStream = readWeaveStream(f.db);
    const beforeState = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;

    for (const format of [1, 2] as const) {
      const dump = buildDump(f.db, f.getNow, { format });
      const fresh = openTestDb();
      migrate(fresh);
      restoreDump(fresh, dump, { now: f.getNow });

      expect(readWeaveStream(fresh)).toEqual(beforeStream);
      const afterState = loadSealPickState(fresh, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
      expect(afterState.currentPick?.verse).toBe(14);
      expect(afterState.currentPick?.resolved.previewKey).toBe(beforeState.currentPick?.resolved.previewKey);
      expect(afterState.committedDetails).toHaveLength(1);
    }

    // Old backup without any tapestry_pick restores cleanly with zero choices.
    const oldDb = openTestDb();
    migrate(oldDb);
    const oldLog = new Log({ db: oldDb, buildSha: 'old', now: f.getNow });
    oldLog.write({ type: 'seal', book: 'james', chapter: 5, sitting: 0, before_nudge: 1, verses_count: 20, verse_first: 1, verse_last: 20 });
    deriveDayRow(oldDb, oldLog, '2026-12-05');
    const oldDump = buildDump(oldDb, f.getNow, { format: 1 });
    const restoredOld = openTestDb();
    migrate(restoredOld);
    restoreDump(restoredOld, oldDump, { now: f.getNow });
    expect(pickCount(restoredOld)).toBe(0);
    expect(loadSealPickState(restoredOld, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })?.currentPick).toBeNull();
  });

  it('builds hidden remaining panel subjects without exposing forecast items in picker choices', () => {
    const remaining = remainingPanelSubjects('james', 5, [1, 2, 3, 4, 5], new Map());
    // S10: unread James 1–4 subjects on this panel join the hidden index; a woven chapter leaves it.
    expect(remaining.map((r) => r.id)).toEqual([
      '1:waves', '1:flowers', '1:crown', '2:ring', '2:wheat', '3:boat', '3:fire', '3:songbird', '3:olive', '4:village', '4:mist',
      '5:wheat', '5:door', '5:flask', '5:rain',
    ]);
    const woven = new Map([1, 2, 3, 4].map((c) => [c, new Set(bundledVerseIds('james', c))] as const));
    expect(remainingPanelSubjects('james', 5, [1, 2, 3, 4, 5], woven).map((r) => r.id)).toEqual(['5:wheat', '5:door', '5:flask', '5:rain']);

    const ids = eligibleVerseIds('james', 5, [1, 2, 3, 4, 5], { first: 1, last: 5 });
    expect(ids).toEqual([2]);
    // Smoke check scene helper compiles with scene.ts
    expect(sceneForJames([]).width).toBe(760);
  });

  // Device regression: day gaps laid full-width linen across bands, so every
  // James 5 detail collided with a repair and no offer appeared. S07 fidelity:
  // the linen lies on the coast's fields as the plates show (j-gap*). Owner
  // decision 2026-12-22: the wheat (5:7) and the flask (5:14), whose sites stand
  // on that terrace, are still offered and stitched over the linen (loom.js
  // order: details after linen). No verse is lost for a missed day.
  const pauseDays = (gap: number) => {
    const back = new Date(Date.UTC(2026, 11, 4 + gap + 1)).toISOString().slice(0, 10);
    return ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', back];
  };
  for (const [name, days, laid] of [
    ['1-day pause', pauseDays(1), 1],
    ['3-day pause', pauseDays(3), 1],
    ['7-day pause', pauseDays(7), 1],
    ['two pauses', ['2026-12-01', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-09'], 2],
  ] as const) {
    it(`offers every James 5 detail after a ${name}, those on the field stitched over the linen`, () => {
      const db = openTestDb();
      migrate(db);
      let nowMs = 0;
      const log = new Log({ db, buildSha: 'test-sha', now: () => nowMs });
      days.forEach((day, i) => {
        const ids = bundledVerseIds('james', i + 1);
        nowMs = utc(day, 8, 0);
        log.write({ type: 'seal', book: 'james', chapter: i + 1, sitting: 0, before_nudge: 1, verses_count: ids.length, verse_first: ids[0], verse_last: ids[ids.length - 1] });
        deriveDayRow(db, log, day);
      });
      const target = { day: days[4], book: 'james', chapter: 5 };
      const state = loadSealPickState(db, CANON, target)!;
      const repairs = state.preChoiceScene.repairs ?? [];
      expect(repairs.length).toBe(laid);
      const sittingIds = bundledVerseIds('james', 5);
      const choices = eligibleChoices({
        book: 'james',
        chapter: 5,
        sittingIds,
        range: state.expectedSeal.range,
        scene: state.preChoiceScene,
        reservations: state.preChoiceReservations,
        coveredInPanel: state.coveredInPanel,
        activeTranslation: 'web',
      });
      expect(choices.map((c) => c.verse)).toEqual([2, 7, 9, 14, 18]);
      const at = (v: number) => choices.find((c) => c.verse === v)!;
      // Each still clear of every other detail held on the panel (the linen alone is no longer a reservation).
      for (const c of choices) for (const r of state.preChoiceReservations) for (const b of r.boxes) expect(overlaps(b, c.placement.bounds)).toBe(false);
      // Another detail still holds its place: the wheat never lands on a chosen flask.
      const wheatBesideFlask = resolveDetail(catalogueEntry('james', 5, 7)!, state.preChoiceScene, [{ id: 'detail:j05-v14', boxes: [at(14).placement.bounds] }]);
      if (wheatBesideFlask) expect(overlaps(wheatBesideFlask.bounds, at(14).placement.bounds)).toBe(false);
      // The flask's site lies on the linen's terrace: it is offered over the linen, not moved off it.
      expect(repairs.some((r) => r.boxes.some((b) => overlaps(b, at(14).placement.bounds)))).toBe(true);
      for (const v of [7, 14]) {
        const f = { db, log };
        const pick = savePick(f.db, f.log, state.expectedSeal, loadSealPickState(db, CANON, target)!.latestPickId, choices.map((c) => c.verse), v, at(v).previewKey, {
          canon: CANON,
          sittingIds,
        });
        expect(pick.ok, `pick ${v}`).toBe(true);
        const after = loadSealPickState(db, CANON, target)!;
        expect(after.currentPick?.verse).toBe(v);
        const applied = applyDetailsToScene(after.preChoiceScene, after.committedDetails);
        // Drawn after the linen, with no cut in it where the linen lies.
        const order = groupsOf(applied.root).map((g) => g.id);
        const detailAt = order.indexOf(`detail/j05-v${v}`);
        for (const r of repairs) expect(detailAt, `${v} after repair/${r.id}`).toBeGreaterThan(order.indexOf(`repair/${r.id}`));
        expect(groupsOf(applied.root).find((g) => g.id === 'details')!.exclude).toBeUndefined();

        // A tap where the detail covers the linen is the detail's; on bare linen it is the linen's.
        const linen = inspectTargets(repairs.map((r) => r.bounds), 760);
        const covers = coverTargets(repairs, after.committedDetails, 760);
        const b = after.currentPick!.resolved.bounds;
        const col = repairs.flatMap((r) => r.boxes).find((c) => overlaps(c, b));
        if (v === 14) expect(col, 'the flask covers linen').toBeDefined();
        if (col) {
          const x = (Math.max(b.x0, col.x0) + Math.min(b.x1, col.x1)) / 2;
          const y = (Math.max(b.y0, col.y0) + Math.min(b.y1, col.y1)) / 2;
          expect(clothHit(x, y, linen, covers)).toEqual({ kind: 'detail', key: after.currentPick!.resolved.key });
          expect(covers.find((c) => c.key === after.currentPick!.resolved.key)?.label).toBe(after.currentPick!.resolved.accessibilityLabel);
        }
        const bare = repairs.flatMap((r) => r.boxes).find((c) => !after.committedDetails.some((d) => overlaps(c, d.bounds)))!;
        expect(clothHit((bare.x0 + bare.x1) / 2, (bare.y0 + bare.y1) / 2, linen, covers)?.kind).toBe('linen');

        // Restore (and the stream replay it runs) give the same placement and the same drawn detail.
        const fresh = openTestDb();
        migrate(fresh);
        restoreDump(fresh, buildDump(db, () => nowMs, { format: 2 }), { now: () => nowMs });
        const back = loadSealPickState(fresh, CANON, target)!;
        expect(back.currentPick?.resolved.previewKey).toBe(after.currentPick!.resolved.previewKey);
        const again = applyDetailsToScene(back.preChoiceScene, back.committedDetails);
        const drawn = (sc: Scene) => JSON.stringify(groupsOf(sc.root).find((g) => g.id === `detail/j05-v${v}`));
        expect(drawn(again)).toBe(drawn(applied));
      }
    });
  }
});

// fidelity (plates screen-choose, screen-flask, screen-open).
describe('fidelity: excerpts, the cloth before the seal and the wheat behind the doorway', { timeout: 60_000 }, () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ATLAS: { book: string; ch: number; verses: { verse: number; excerpt: string }[] }[] = require('../docs/plans/tapestry-art/atlas.json');

  it('quotes exactly the atlas excerpt of every James verse detail, read live from bundled WEB', () => {
    let n = 0;
    for (const e of ATLAS.filter((x) => x.book === 'james')) {
      for (const v of e.verses) {
        expect(choiceExcerpt('james', e.ch, v.verse), `${e.ch}:${v.verse}`).toBe(v.excerpt);
        n++;
      }
    }
    expect(n).toBe(V1_CATALOGUE.filter((c) => c.book === 'james').length);
    // The plate's five James 5 lines.
    expect(J05_CATALOGUE.map((c) => choiceExcerpt('james', 5, c.verse))).toEqual([
      'Your riches are corrupted and your garments are moth-eaten.',
      'Behold, the farmer waits for the precious fruit of the earth',
      'Behold, the judge stands at the door.',
      'anointing him with oil in the name of the Lord',
      'He prayed again, and the sky gave rain, and the earth produced its fruit.',
    ]);
    // No wording is stored: only word positions, and a text they don't fit is quoted whole.
    for (const e of V1_CATALOGUE) expect('excerpt' in e).toBe(false);
    expect(verseExcerpt('Short verse.', [3, 9])).toBe('Short verse.');
    expect(verseExcerpt('“Today we go, and stay,” he said.', [0, 4])).toBe('Today we go, and stay');
    expect(choiceExcerpt('james', 5, 14, () => null)).toBeNull();
  });

  it('offers each choice with its excerpt, not the whole verse', async () => {
    const f = makeFixture({ withJames1to4: true });
    await sealJames5ViaSession(f, '2026-12-05');
    const state = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    const offers = eligibleChoices({
      book: 'james',
      chapter: 5,
      sittingIds: bundledVerseIds('james', 5),
      range: state.expectedSeal.range,
      scene: state.preChoiceScene,
      reservations: state.preChoiceReservations,
      coveredInPanel: state.coveredInPanel,
    });
    expect(offers.find((o) => o.verse === 14)?.excerpt).toBe('anointing him with oil in the name of the Lord');
  });

  it('before the seal: the cloth through every earlier seal, a pause still open warp, earlier details, no writes', () => {
    const f = makeFixture({ withJames1to4: false });
    // James 1 and 2 sealed, then away 12–14 December; James 3 is on the loom on the 15th.
    for (const [day, ch] of [['2026-12-10', 1], ['2026-12-11', 2]] as const) {
      const ids = bundledVerseIds('james', ch);
      f.setNow(utc(day, 8));
      f.log.write({ type: 'seal', book: 'james', chapter: ch, sitting: 0, verse_first: ids[0], verse_last: ids[ids.length - 1] });
    }
    const before = f.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const open = loadOpenCloth(f.db, CANON, { day: '2026-12-15', book: 'james', chapter: 3 })!;
    expect(open.chaptersWoven).toBe(2);
    expect(open.chapterTotal).toBe(5);
    expect(open.weave.chapters.map((c) => c.chapter)).toEqual([1, 2]);
    expect(open.weave.repairs).toEqual([expect.objectContaining({ from: '2026-12-12', to: '2026-12-14', days: 3, open: true })]);
    expect(open.details).toEqual([]);
    expect(f.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(before);
    // A book with no seal yet is bare warp, counted from nothing.
    const fresh = loadOpenCloth(f.db, CANON, { day: '2026-12-15', book: 'ecclesiastes', chapter: 1 })!;
    expect(fresh).toMatchObject({ chaptersWoven: 0, chapterTotal: 12, details: [] });
    expect(fresh.weave.chapters).toEqual([]);
    expect(loadOpenCloth(f.db, CANON, { day: '2026-12-15', book: 'nosuchbook', chapter: 1 })).toBeNull();
  });

  it('before a reseal: the details chosen on earlier seals are on the cloth', async () => {
    const f = makeFixture({ withJames1to4: true });
    await sealJames5ViaSession(f, '2026-12-05');
    const state = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    const offers = eligibleChoices({
      book: 'james',
      chapter: 5,
      sittingIds: bundledVerseIds('james', 5),
      range: state.expectedSeal.range,
      scene: state.preChoiceScene,
      reservations: state.preChoiceReservations,
      coveredInPanel: state.coveredInPanel,
    });
    const door = offers.find((o) => o.verse === 9)!;
    expect(savePick(f.db, f.log, state.expectedSeal, state.latestPickId, offers.map((o) => o.verse), 9, door.previewKey).ok).toBe(true);
    const open = loadOpenCloth(f.db, CANON, { day: '2026-12-06', book: 'james', chapter: 5 })!;
    expect(open.details.map((d) => d.key)).toEqual(['j05-v9']);
    expect(open.chaptersWoven).toBe(5);
  });

  // Audit finding (screen-choose): only 5:14 was offered on the device, where the
  // plate lists 5:2, 5:7, 5:9, 5:14 and 5:18. The plate has no earlier choices.
  // 5:7 is not a missing James 1 band there (5 of 5 chapters were woven): the
  // doorway (5:9) or flask (5:14) chosen on an earlier James 5 seal holds the
  // wheat's region (placement rule 2: no encroaching on earlier reservations).
  it('a doorway chosen on an earlier seal of James 5 holds the region the wheat (5:7) needs', async () => {
    const f = makeFixture({ withJames1to4: true });
    await sealJames5ViaSession(f, '2026-12-05');
    const s1 = loadSealPickState(f.db, CANON, { day: '2026-12-05', book: 'james', chapter: 5 })!;
    const input = (st: typeof s1) => ({
      book: 'james',
      chapter: 5,
      sittingIds: bundledVerseIds('james', 5),
      range: st.expectedSeal.range,
      scene: st.preChoiceScene,
      reservations: st.preChoiceReservations,
      coveredInPanel: st.coveredInPanel,
    });
    const first = eligibleChoices(input(s1));
    expect(first.map((c) => c.verse)).toEqual([2, 7, 9, 14, 18]);
    expect(savePick(f.db, f.log, s1.expectedSeal, s1.latestPickId, first.map((c) => c.verse), 9, first.find((c) => c.verse === 9)!.previewKey).ok).toBe(true);
    // Reseal James 5 the next day.
    const ids = bundledVerseIds('james', 5);
    f.setNow(utc('2026-12-06', 9));
    f.log.write({ type: 'seal', book: 'james', chapter: 5, sitting: 0, verse_first: ids[0], verse_last: ids[ids.length - 1] });
    const s2 = loadSealPickState(f.db, CANON, { day: '2026-12-06', book: 'james', chapter: 5 })!;
    expect(s2.preChoiceReservations.map((r) => r.id)).toEqual([`pick:${s1.expectedSeal.id}`]);
    const again = eligibleChoices(input(s2)).map((c) => c.verse);
    expect(again).not.toContain(7);
    expect(again).toContain(14);
    // The wheat itself still fits the cloth; only the earlier reservation keeps it out.
    expect(resolveDetail(catalogueEntry('james', 5, 7)!, s2.preChoiceScene)).not.toBeNull();
  });
});

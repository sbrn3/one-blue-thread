import { describe, expect, it } from 'vitest';
import { buildDump, restoreDump } from '../src/backup/dump';
import type { SqlDb } from '../src/log/db';
import { Log } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { readWeaveStream, type PickStreamResult, type ResolvedPick } from '../src/log/tapestry';
import {
  MAX_DRAWN_PIECES,
  collection,
  dateSpan,
  drawnPieces,
  loadCollection,
  parsePieceKey,
  pieceDetail,
  pieceKey,
  pieceLabel,
  pieceRowLayouts,
  zoomedCloth,
  zoomLayout,
} from '../src/tapestry/collection';
import type { ResolvedDetail } from '../src/tapestry/details';
import { project, type Canon } from '../src/tapestry/history';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import { openTestDb } from './util/testDb';

// tapestry-art S13 — My tapestries in Library. Log → projection → panel list
// → stable detail key, over the real migrated SQLite path and the bundled WEB.

const CANON: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };

function utc(day: string, hour = 9): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, hour, 0, 0);
}

function fixture() {
  const db = openTestDb();
  migrate(db);
  let now = utc('2026-12-01');
  const log = new Log({ db, buildSha: 'test-sha', now: () => now });
  const seal = (day: string, book: string, chapter: number, range: 'whole' | 'unknown' | [number, number] = 'whole') => {
    now = utc(day);
    const ids = bundledVerseIds(book, chapter);
    const [first, last] = range === 'whole' ? [ids[0] ?? 1, ids[ids.length - 1] ?? 1] : range === 'unknown' ? [null, null] : range;
    log.write({ type: 'seal', book, chapter, sitting: 0, before_nudge: 1, verses_count: ids.length, verse_first: first, verse_last: last });
  };
  return { db, log, seal, getNow: () => now };
}

const load = (db: SqlDb) => loadCollection(readWeaveStream(db), CANON);
const eventCount = (db: SqlDb) => db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;

describe('My tapestries — the collection from the log', () => {
  it('a fresh log lists nothing (the empty state), and reading it writes nothing', () => {
    const f = fixture();
    const before = eventCount(f.db);
    expect(load(f.db).pieces).toEqual([]);
    expect(eventCount(f.db)).toBe(before);
  });

  it('one sealed chapter is one piece: its panel, dates and count', () => {
    const f = fixture();
    f.seal('2026-12-12', 'james', 1);
    const [piece, ...rest] = load(f.db).pieces;
    expect(rest).toEqual([]);
    expect(piece).toMatchObject({
      key: 'james:0',
      book: 'james',
      panel: 0,
      first: 1,
      last: 5,
      woven: 1,
      total: 5,
      title: 'James',
      summary: '1 of 5 chapters',
      complete: false,
      artwork: true,
      firstDate: '2026-12-12',
      lastDate: '2026-12-12',
      lastChapter: 1,
    });
  });

  it('orders by latest seal, keeps an archived book, and marks a finished one (plate screen-library)', () => {
    const f = fixture();
    for (let c = 1; c <= 5; c++) f.seal(`2026-12-0${c}`, 'james', c);
    for (let c = 1; c <= 12; c++) f.seal(`2026-12-${String(5 + c).padStart(2, '0')}`, 'ecclesiastes', c);
    const pieces = load(f.db).pieces;
    expect(pieces.map((p) => p.key)).toEqual(['ecclesiastes:0', 'james:0']);
    expect(pieces.map((p) => p.summary)).toEqual(['12 of 12 chapters', '5 of 5 chapters']);
    expect(pieces.every((p) => p.complete)).toBe(true);
    // Reading James again brings it back to the top; nothing else moves.
    f.seal('2026-12-20', 'james', 3);
    expect(load(f.db).pieces.map((p) => p.key)).toEqual(['james:0', 'ecclesiastes:0']);
  });

  it('a book over twenty chapters lists each visited panel with its range (plate proposal-panels), and skips unvisited ones', () => {
    const f = fixture();
    for (let c = 1; c <= 20; c++) f.seal(`2026-11-${String(c).padStart(2, '0')}`, 'psalms', c);
    f.seal('2026-11-21', 'psalms', 21);
    f.seal('2026-11-22', 'psalms', 145);
    const pieces = load(f.db).pieces;
    // Plate proposal-panels: a book's panels stay together, Chapters 1–20 above 21–40.
    expect(pieces.map((p) => p.key)).toEqual(['psalms:0', 'psalms:1', 'psalms:7']);
    const byKey = new Map(pieces.map((p) => [p.key, p]));
    expect(byKey.get('psalms:0')).toMatchObject({ title: 'Psalms 1–20', summary: '20 of 20 chapters', complete: true, panels: 8 });
    expect(byKey.get('psalms:1')).toMatchObject({ title: 'Psalms 21–40', summary: '1 of 20 chapters', first: 21, last: 40 });
    expect(byKey.get('psalms:7')).toMatchObject({ title: 'Psalms 141–150', summary: '1 of 10 chapters', first: 141, last: 150 });
    expect(pieceLabel(byKey.get('psalms:1')!)).toBe('Psalms 21–40 tapestry, 1 of 20 chapters woven');
  });

  it('orders books by their latest seal and keeps each book\'s panels together in ascending order', () => {
    const f = fixture();
    f.seal('2026-11-01', 'psalms', 25);
    f.seal('2026-11-02', 'james', 1);
    f.seal('2026-11-03', 'psalms', 3);
    // Psalms' latest seal (Psalm 3) is the latest: both its panels come first, 1–20 above 21–40, then James.
    expect(load(f.db).pieces.map((p) => p.key)).toEqual(['psalms:0', 'psalms:1', 'james:0']);
    // Reading James again brings the book to the top; Psalms' panels move together.
    f.seal('2026-11-04', 'james', 2);
    expect(load(f.db).pieces.map((p) => p.key)).toEqual(['james:0', 'psalms:0', 'psalms:1']);
  });

  it('keeps a seal whose range is unknown (an undyed mark, never progress) and drops rows naming no real chapter', () => {
    const f = fixture();
    f.seal('2026-12-01', 'jude', 1, 'unknown');
    f.seal('2026-12-02', 'notabook', 1);
    f.seal('2026-12-03', 'james', 99);
    const pieces = load(f.db).pieces;
    expect(pieces.map((p) => p.key)).toEqual(['jude:0']);
    expect(pieces[0]).toMatchObject({ unknown: 1, woven: 0, summary: '0 of 1 chapter', complete: false });
  });

  it('the same history after a backup restore lists the same keys, order and words', () => {
    const f = fixture();
    f.seal('2026-12-01', 'james', 1);
    f.seal('2026-12-02', 'psalms', 30);
    f.seal('2026-12-04', 'james', 2, [1, 10]);
    const before = load(f.db).pieces;
    const fresh = openTestDb();
    migrate(fresh);
    restoreDump(fresh, buildDump(f.db, f.getNow, { format: 2 }), { now: f.getNow });
    expect(load(fresh).pieces).toEqual(before);
    expect(before.map((p) => p.key)).toEqual(['james:0', 'psalms:1']);
    // A detail key parses back to its book and panel.
    expect(parsePieceKey(pieceKey('psalms', 1))).toEqual({ book: 'psalms', panel: 1 });
    expect(parsePieceKey('psalms')).toBeNull();
    expect(parsePieceKey('psalms:-1')).toBeNull();
    expect(parsePieceKey(undefined)).toBeNull();
  });
});

describe('My tapestries — an enlarged piece', () => {
  it('weaves the whole book with its days away and lists the panel’s dates', () => {
    const f = fixture();
    f.seal('2026-12-12', 'james', 1);
    f.seal('2026-12-13', 'james', 2);
    f.seal('2026-12-17', 'james', 3);
    const c = load(f.db);
    const d = pieceDetail(c, 'james:0', CANON)!;
    expect(d.chapter).toBe(3);
    expect(d.dates).toBe('12–17 December');
    expect(d.weave.book).toBe('james');
    expect(d.weave.chapters.map((x) => x.chapter)).toEqual([1, 2, 3]);
    // The pause between the 13th and the 17th is in the cloth as linen; no open tail after the last seal.
    expect(d.weave.repairs?.length ?? 0).toBeGreaterThan(0);
    expect(d.details).toEqual([]);
  });

  it('shows only the details chosen on its own panel, in seal order', () => {
    const f = fixture();
    f.seal('2026-12-01', 'psalms', 1);
    f.seal('2026-12-02', 'psalms', 23);
    f.seal('2026-12-03', 'psalms', 2);
    const stream = readWeaveStream(f.db);
    const sealIds = stream.filter((e) => e.type === 'seal').map((e) => e.id);
    const fake = (sealId: number, chapter: number, verse: number, label: string): ResolvedPick => ({
      eventId: sealId + 100,
      sealId,
      localDate: '2026-12-01',
      book: 'psalms',
      chapter,
      sitting: 0,
      verse,
      resolved: { label, reserved: [] } as unknown as ResolvedDetail,
    });
    const picks: PickStreamResult = {
      picksBySeal: new Map([
        [sealIds[2], fake(sealIds[2], 2, 3, 'Stars')],
        [sealIds[1], fake(sealIds[1], 23, 2, 'Still water')],
        [sealIds[0], fake(sealIds[0], 1, 3, 'Tree')],
      ]),
      latestPickIdBySeal: new Map(),
      ignoredPicks: 0,
    };
    const c = loadCollection(stream, CANON, { picks });
    expect(pieceDetail(c, 'psalms:0', CANON)!.verses.map((v) => v.label)).toEqual(['Psalm 1:3 · Tree', 'Psalm 2:3 · Stars']);
    expect(pieceDetail(c, 'psalms:1', CANON)!.verses.map((v) => v.label)).toEqual(['Psalm 23:2 · Still water']);
  });

  it('an expired key (restored to another history) finds nothing; the refreshed collection recovers', () => {
    const f = fixture();
    f.seal('2026-12-01', 'james', 1);
    const old = load(f.db);
    expect(pieceDetail(old, 'ruth:0', CANON)).toBeNull();
    expect(pieceDetail(old, 'nonsense', CANON)).toBeNull();
    f.seal('2026-12-02', 'ruth', 1);
    // The old read never invents the new piece; a fresh read finds it.
    expect(pieceDetail(old, 'ruth:0', CANON)).toBeNull();
    expect(pieceDetail(load(f.db), 'ruth:0', CANON)?.piece.title).toBe('Ruth');
  });

  it('a history the bundled book disagrees with keeps its piece, in words only', () => {
    const shortCanon: Canon = { verseIds: bundledVerseIds, chapterTotal: (b) => (b === 'james' ? 4 : bundledChapterCount(b)) };
    const f = fixture();
    f.seal('2026-12-01', 'james', 1);
    const [piece] = collection(project(readWeaveStream(f.db).filter((e) => e.type === 'seal'), shortCanon));
    expect(piece).toMatchObject({ key: 'james:0', total: 4 });
    // James is one of the bespoke hangings, so it keeps its cloth; a family book whose length disagrees does not.
    const ruthCanon: Canon = { verseIds: bundledVerseIds, chapterTotal: (b) => (b === 'ruth' ? 3 : bundledChapterCount(b)) };
    f.seal('2026-12-02', 'ruth', 1);
    const ruth = collection(project(readWeaveStream(f.db).filter((e) => e.type === 'seal'), ruthCanon)).find((p) => p.book === 'ruth')!;
    expect(ruth.artwork).toBe(false);
  });
});

describe('My tapestries — bounded rendering and words', () => {
  it('draws only the pieces on screen and two either side, never more than the cap', () => {
    const keys = Array.from({ length: 30 }, (_, i) => `k${i}`);
    expect(MAX_DRAWN_PIECES).toBe(6);
    expect([...drawnPieces(keys, [])]).toEqual(['k0', 'k1', 'k2']);
    expect([...drawnPieces(keys, ['k0'])].sort()).toEqual(['k0', 'k1', 'k2']);
    // Visible first, then the nearest either side, started before they scroll in.
    expect([...drawnPieces(keys, ['k10', 'k11'])]).toEqual(['k10', 'k11', 'k9', 'k8', 'k12', 'k13']);
    const many = drawnPieces(keys, ['k3', 'k4', 'k5', 'k6', 'k7']);
    expect(many.size).toBe(MAX_DRAWN_PIECES);
    expect(many.has('k3')).toBe(true);
    expect([...drawnPieces(keys, ['gone'])]).toEqual(['k0', 'k1', 'k2']);
    // The old one-either-side window still works when asked for.
    expect([...drawnPieces(keys, ['k10', 'k11'], 1, 4)].sort()).toEqual(['k10', 'k11', 'k12', 'k9']);
  });

  it('fixes every row’s height up front, so the list never waits on a thumbnail to place a row (check2 item 5)', () => {
    const rows = pieceRowLayouts([true, true, false, true], 344, 1);
    const art = Math.round((344 * 504) / 760);
    expect(rows[0]).toEqual({ length: art + 8 + 26 + 24, offset: 0 });
    expect(rows[1].offset).toBe(rows[0].length);
    // A text-only row (artwork off, or a book with no hanging) keeps its rule and the same text line.
    expect(rows[2].length).toBe(13 + 8 + 26 + 24);
    expect(rows[3].offset).toBe(rows[0].length * 2 + rows[2].length);
    // Larger type gives the title line its room; the cloth keeps its aspect.
    expect(pieceRowLayouts([true], 344, 1.3)[0].length).toBe(art + 8 + Math.ceil(26 * 1.3) + 24);
    expect(pieceRowLayouts([], 344)).toEqual([]);
  });

  it('writes the days as the plate’s caption', () => {
    expect(dateSpan('2026-12-12', '2026-12-14')).toBe('12–14 December');
    expect(dateSpan('2026-12-12', '2026-12-12')).toBe('12 December');
    expect(dateSpan('2026-11-28', '2026-12-03')).toBe('28 November – 3 December');
    expect(dateSpan('2026-12-28', '2027-01-03')).toBe('28 December 2026 – 3 January 2027');
    expect(dateSpan('bad', '2026-12-03')).toBe('');
  });
});

describe('My tapestries — the enlarged cloth fills the height (plate screen-zoom)', () => {
  it('takes the height left under the title after the caption band, at the cloth’s aspect', () => {
    const z = zoomedCloth(392, 700, 96);
    expect(z.height).toBe(604);
    expect(z.width / z.height).toBeCloseTo(760 / 504, 2);
    expect(z.width).toBeGreaterThan(392); // wider than the screen: it pans sideways
  });

  it('never draws smaller than the width-fitted cloth when large type takes the height', () => {
    const z = zoomedCloth(392, 300, 260);
    expect(z.height).toBe(Math.round((392 * 504) / 760));
    expect(z.width).toBe(392);
    expect(zoomedCloth(0, 0, 0)).toEqual({ width: 0, height: 0 });
  });
});

describe('My tapestries — the enlarged cloth holds still while a caption opens', () => {
  it('reserves a fixed band for two caption lines and the verse line, so the cloth is the same height with or without a caption', () => {
    const closed = zoomLayout(392, 700, 1, 1);
    // Opening a patch's dates (one or two lines of caption) changes nothing the layout reads.
    const open = zoomLayout(392, 700, 1, 1);
    expect(open).toEqual(closed);
    // Padding, two caption lines (the dates line, or two linen-gap captions in its place), the gap and the verse line (screen z15).
    expect(closed.band).toBe(12 + 16 + 2 * 19 + 8 + 20);
    expect(closed.cloth.height).toBe(700 - closed.band);
    expect(closed.cloth.width / closed.cloth.height).toBeCloseTo(760 / 504, 2);
    // Larger type gives the band room for the same lines at their larger size; the cloth takes what is left.
    const large = zoomLayout(392, 700, 1.3, 1);
    expect(large.band).toBe(Math.ceil(28 + 8 + (2 * 19 + 20) * 1.3));
    expect(large.cloth.height).toBe(700 - large.band);
  });

  it('holds the whole content of two gap captions and a verse line at every font scale (nothing under the tab bar)', () => {
    for (const scale of [1, 1.15, 1.3, 1.6, 2]) {
      const { band, cloth } = zoomLayout(392, 760, scale, 1);
      const content = 12 + 16 + 2 * 19 * scale + 8 + 20 * scale;
      expect(band).toBeGreaterThanOrEqual(content);
      // The cloth and the band never take more than the page (unless the cloth is at its width-fitted floor, where the page scrolls).
      if (cloth.height > Math.round((392 * 504) / 760)) expect(cloth.height + band).toBeLessThanOrEqual(760);
    }
  });

  it('a piece with no chosen verse keeps only the caption lines; more verses scroll inside the band', () => {
    expect(zoomLayout(392, 700, 1, 0).band).toBe(12 + 16 + 2 * 19);
    expect(zoomLayout(392, 700, 1, 3)).toEqual(zoomLayout(392, 700, 1, 1));
  });
});

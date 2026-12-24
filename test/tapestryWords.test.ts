import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDump, restoreDump } from '../src/backup/dump';
import { Log, deriveDayRow } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { loadSealPickState, savePick } from '../src/log/tapestry';
import {
  CURATED_BOOKS,
  V1_CATALOGUE,
  WORD_OFFER_CAP,
  catalogueEntry,
  catalogueFor,
  choiceExcerpt,
  eligibleChoices,
  queryBundledVerse,
  remainingPanelSubjects,
  wordEntriesFor,
  type VerseChoice,
} from '../src/tapestry/choices';
import { FAMILY_OMITTED, fitReport, isFamilySpec, resolveDetail, type DetailSpec } from '../src/tapestry/details';
import { textileFamily } from '../src/tapestry/families';
import { type Canon } from '../src/tapestry/history';
import { STOP_PHRASES, WORD_DROPS, WORD_MAP_V1, WORD_MAP_VERSION, matchVerse } from '../src/tapestry/pictureWords';
import { PANEL_CHAPTERS, W, Y0, Y1, panelOf, type Scene, type WeaveSnapshot } from '../src/tapestry/scene';
import { tapestryCloth } from '../src/tapestry/valley';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import { CANON } from '../src/text/canon';
import { openTestDb } from './util/testDb';

// tapestry-art S12 — Verse pictures for the other books: the reviewed v1 word
// map, whole-word matching over the real bundled WEB, placement on each
// family scene, the five-picture cap and the frozen mapping. Synthetic
// histories only; evidence counts go to .device/s12/counts.json (local).

// eslint-disable-next-line @typescript-eslint/no-require-imports
const WORD_MAP: { detail: string; phrases: string[] }[] = require('../docs/plans/tapestry-art/word-map.json');
const BOOKS = CANON.map((b) => b.id);
const CANON_IO: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };
const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const ids = (book: string, ch: number) => bundledVerseIds(book, ch);

/** A panel woven as listed: chapter → covered verse ids (whole chapter when omitted). */
function weave(book: string, chapters: readonly (number | readonly [number, readonly number[]])[]): WeaveSnapshot {
  return {
    book,
    chapterTotal: bundledChapterCount(book),
    chapters: chapters.map((c) => {
      const [chapter, covered] = typeof c === 'number' ? [c, ids(book, c)] : c;
      return { chapter, verseIds: ids(book, chapter), covered };
    }),
  };
}
const panelRange = (book: string, ch: number) => {
  const first = panelOf(ch) * PANEL_CHAPTERS + 1;
  const last = Math.min(bundledChapterCount(book), first + PANEL_CHAPTERS - 1);
  return { first, last };
};
const offersOn = (book: string, ch: number, scene: Scene | null, sitting: readonly number[], translation: string | null = 'web') =>
  scene && sitting.length
    ? eligibleChoices({ book, chapter: ch, sittingIds: sitting, range: { first: sitting[0], last: sitting[sitting.length - 1] }, scene, activeTranslation: translation })
    : [];

describe('tapestry-art S12 — the reviewed word map', () => {
  it('freezes word-map.json less each reviewed drop, plus stop phrases; no association is lost silently', () => {
    expect(WORD_MAP_VERSION).toBe(1);
    expect(WORD_MAP_V1.map((e) => e.symbol)).toEqual(WORD_MAP.map((e) => e.detail));
    const dropped = new Set(WORD_DROPS.flatMap((d) => d.phrases.map((p) => `${d.symbol}:${p}`)));
    for (const { detail, phrases } of WORD_MAP) {
      const kept = WORD_MAP_V1.find((e) => e.symbol === detail)!.phrases;
      for (const p of phrases) expect(kept.includes(p) || dropped.has(`${detail}:${p}`), `${detail}:${p}`).toBe(true);
      // Nothing is added beyond the reviewed map.
      for (const p of kept) expect(phrases, `${detail}:${p}`).toContain(p);
    }
    for (const d of WORD_DROPS) expect(d.reason.length).toBeGreaterThan(10);
    expect(STOP_PHRASES).toEqual(['molten sea', 'bronze sea']);
    expect(WORD_MAP_V1.find((e) => e.symbol === 'pen')!.phrases).toEqual(['ink and pen', 'paper and ink', 'writing pen', 'inkhorn']);
  });

  it('matches whole words and reviewed phrases only: longest phrase, then catalogue order', () => {
    const m = (t: string) => matchVerse(t)?.symbol ?? null;
    expect(m('They went down to the sea in ships.')).toBe('boat'); // "ships" is longer than "sea"
    expect(m('The sea roared.')).toBe('waves');
    expect(m('He searched the seashore.')).toBeNull(); // no substring
    expect(m('a moth-eaten garment')).toBe('moths'); // a hyphenated word is one word
    expect(m('the fire-pans and the basins')).toBeNull();
    expect(m('the olive trees of the hills')).toBe('olive');
    expect(m('a signet ring of gold')).toBe('ring');
    expect(m('the fish and the bird')).toBe('fish'); // equal length: catalogue order
    expect(m('He made the molten sea of cast metal.')).toBeNull(); // stop phrase consumes "sea"
    expect(m('the molten sea, and the ships')).toBe('boat');
    expect(m("the sea's waves")).toBe('waves'); // a possessive is the same word
    for (const fig of ['You are the light of the world.', 'the house of Israel', 'The LORD is my rock.', 'the shadow of death', 'a crown of glory', 'fire from heaven', 'you reap what you sow', 'the harvest is plentiful'])
      expect(m(fig), fig).toBeNull();
    expect(m('ink, and pen')).toBeNull(); // a phrase never spans punctuation
    expect(m('I would not write them with ink and pen')).toBe('pen');
  });
});

describe('tapestry-art S12 — every chapter of the canon, offline', { timeout: 300_000 }, () => {
  const lexical = new Map<string, readonly DetailSpec[]>();
  for (const book of BOOKS) for (let ch = 1; ch <= bundledChapterCount(book); ch++) lexical.set(`${book} ${ch}`, catalogueFor(book, ch));

  it('walks all 1,189 chapters: each word candidate is a real line of bundled WEB; curated books keep their own lists', () => {
    expect(lexical.size).toBe(1189);
    let hits = 0;
    let chaptersWith = 0;
    for (const [id, entries] of lexical) {
      const [book, chs] = id.split(' ');
      const ch = Number(chs);
      if (CURATED_BOOKS.has(book)) {
        expect(entries).toEqual(V1_CATALOGUE.filter((e) => e.book === book && e.chapter === ch));
        continue;
      }
      hits += entries.length;
      if (entries.length) chaptersWith++;
      const canon = new Set(ids(book, ch));
      for (const e of entries) {
        expect(canon.has(e.verse), e.key).toBe(true);
        const line = queryBundledVerse(book, ch, e.verse)!;
        expect(matchVerse(line)?.symbol, e.key).toBe(e.symbol);
        expect(e.key).toBe(`w-${book}-${ch}-v${e.verse}`);
        expect(catalogueEntry(book, ch, e.verse)).toBe(e);
        // The quotation is the verse itself, read live; the entry stores no wording.
        expect(choiceExcerpt(book, ch, e.verse)).toBe(line.trim());
        expect('excerpt' in e).toBe(false);
      }
      expect(entries.map((e) => e.verse)).toEqual([...entries.map((e) => e.verse)].sort((a, b) => a - b));
    }
    expect(chaptersWith).toBeGreaterThan(800);
    expect(hits).toBeGreaterThan(3000);
  });

  it('freezes the v1 mapping: every saved verse keeps its picture (a pinned digest of the whole canon)', () => {
    const all = [...lexical.entries()].filter(([id]) => !CURATED_BOOKS.has(id.split(' ')[0])).map(([id, es]) => [id, es.map((e) => `${e.verse}:${e.symbol}`)]);
    expect(digest(all)).toBe(FROZEN_WORD_INDEX);
    // James and Ecclesiastes are untouched: the curated catalogue and its keys.
    expect(digest(V1_CATALOGUE)).toBe(FROZEN_CURATED);
  });

  it('eager and cold indexes agree: the cached entries equal a fresh match of every verse', () => {
    for (const [id, entries] of lexical) {
      const [book, chs] = id.split(' ');
      if (CURATED_BOOKS.has(book)) continue;
      const cold = ids(book, Number(chs)).flatMap((v) => {
        const m = matchVerse(queryBundledVerse(book, Number(chs), v) ?? '');
        return m ? [`${v}:${m.symbol}`] : [];
      });
      expect(entries.map((e) => `${e.verse}:${e.symbol}`), id).toEqual(cold);
      expect(wordEntriesFor(book, Number(chs))).toBe(entries);
    }
  });

  it('reports word hits, placeable candidates, offers and empty outcomes for each history (synthetic counts)', () => {
    type Tally = { sittings: number; hits: number; placeable: number; offered: number; empty: number };
    const tally: Record<string, Tally> = {};
    const add = (h: string, hitsN: number, placeableN: number, offers: readonly VerseChoice[], sitting: readonly number[], book: string, ch: number, scene: Scene) => {
      const t = (tally[h] ??= { sittings: 0, hits: 0, placeable: 0, offered: 0, empty: 0 });
      t.sittings++;
      t.hits += hitsN;
      t.placeable += placeableN;
      t.offered += offers.length;
      if (offers.length === 0) t.empty++;
      // Every offer: a word hit of this sitting, placed in the cloth's bounds, unique, in verse order, at most five.
      expect(offers.length).toBeLessThanOrEqual(WORD_OFFER_CAP);
      expect(new Set(offers.map((o) => o.symbol)).size).toBe(offers.length);
      expect(offers.map((o) => o.verse)).toEqual([...offers.map((o) => o.verse)].sort((a, b) => a - b));
      for (const o of offers) {
        expect(sitting).toContain(o.verse);
        expect(matchVerse(queryBundledVerse(book, ch, o.verse)!)?.symbol).toBe(o.symbol);
        const b = o.placement.bounds;
        expect(b.x0 >= -1 && b.x1 <= W + 1 && b.y0 >= Y0 - 1 && b.y1 <= Y1 + 4, `${o.key} ${JSON.stringify(b)}`).toBe(true);
        expect(o.placement.nodes.length).toBeGreaterThan(0);
      }
      void scene;
    };
    const placeable = (book: string, ch: number, sitting: readonly number[], scene: Scene) =>
      catalogueFor(book, ch).filter((e) => sitting.includes(e.verse) && resolveDetail(e, scene) !== null).length;
    const hitsIn = (book: string, ch: number, sitting: readonly number[]) => catalogueFor(book, ch).filter((e) => sitting.includes(e.verse)).length;

    // A deterministic sample: every non-curated book's first and last chapter and every tenth, all chapters of
    // one-chapter books (single band) and each chapter 20 (twenty bands).
    const sample: [string, number][] = [];
    for (const book of BOOKS) {
      if (CURATED_BOOKS.has(book)) continue;
      const n = bundledChapterCount(book);
      for (let ch = 1; ch <= n; ch++) if (ch === 1 || ch === n || ch % 10 === 0) sample.push([book, ch]);
    }
    for (const [book, ch] of sample) {
      const all = ids(book, ch);
      const { first, last } = panelRange(book, ch);
      const run = (h: string, s: WeaveSnapshot, sitting: readonly number[]) => {
        const scene = tapestryCloth(s, ch);
        if (!scene) return;
        add(h, hitsIn(book, ch, sitting), placeable(book, ch, sitting, scene), offersOn(book, ch, scene, sitting), sitting, book, ch, scene);
      };
      // fresh: a reader who starts here, this chapter alone on its panel.
      run('fresh', weave(book, [ch]), all);
      // continuous: the panel read in order through this chapter.
      const before = Array.from({ length: ch - first + 1 }, (_, i) => first + i);
      run('continuous', weave(book, before), all);
      // split: the panel through this chapter, this sitting its first half only.
      const half = all.slice(0, Math.max(1, Math.ceil(all.length / 2)));
      run('split', weave(book, [...before.slice(0, -1), [ch, half]]), half);
      // out of order: the panel's later chapters woven first, then this one.
      const after = Array.from({ length: last - ch }, (_, i) => ch + 1 + i);
      run('out-of-order', weave(book, [...after, ch]), all);
      if (last === first) run('single-band', weave(book, [ch]), all);
      if (ch - first + 1 === PANEL_CHAPTERS) run('twenty-band', weave(book, before), all);
    }
    for (const h of ['fresh', 'continuous', 'split', 'out-of-order', 'single-band', 'twenty-band']) {
      expect(tally[h], h).toBeDefined();
      const t = tally[h];
      expect(t.placeable).toBeLessThanOrEqual(t.hits);
      expect(t.offered).toBeLessThanOrEqual(t.placeable);
    }
    // A fuller panel can only offer more than a chapter alone at its foot.
    expect(tally['continuous'].placeable).toBeGreaterThanOrEqual(tally['fresh'].placeable);
    // Local evidence only (S12_COUNTS=1): the counts never leave the machine and never gate.
    if (process.env.S12_COUNTS) {
      mkdirSync('.device/s12', { recursive: true });
      writeFileSync('.device/s12/counts.json', JSON.stringify({ sampleChapters: sample.length, tally }, null, 1));
    }
  });
});

describe('tapestry-art S12 — offers on the family scenes', { timeout: 120_000 }, () => {
  const jonah = tapestryCloth(weave('jonah', [1, 2, 3, 4]), 4)!;

  it('dedupes pictures after filtering, keeps verse order and caps at five', () => {
    // Psalm 104 (river family, chapter 104 is the panel's 4th band): many literal images.
    const book = 'psalms';
    const ch = 104;
    const { first } = panelRange(book, ch);
    const scene = tapestryCloth(weave(book, Array.from({ length: ch - first + 1 }, (_, i) => first + i)), ch)!;
    const sitting = ids(book, ch);
    const offers = offersOn(book, ch, scene, sitting);
    const placeable = catalogueFor(book, ch).filter((e) => resolveDetail(e, scene));
    const symbols = [...new Set(placeable.map((e) => e.symbol))];
    expect(offers.map((o) => o.symbol)).toEqual(symbols.slice(0, WORD_OFFER_CAP));
    // Each offer is the first placeable verse of its picture.
    for (const o of offers) expect(o.verse).toBe(placeable.find((e) => e.symbol === o.symbol)!.verse);
    // Deterministic: the same input gives the same offers.
    expect(offersOn(book, ch, scene, sitting).map((o) => o.previewKey)).toEqual(offers.map((o) => o.previewKey));
  });

  it('a failed candidate never displaces a later suitable one; a blocked one gives way in verse order', () => {
    const ch = 1;
    const sitting = ids('jonah', ch);
    const base = offersOn('jonah', ch, jonah, sitting);
    expect(base.length).toBeGreaterThan(1);
    // Block the first offer's site (another seal's detail there, not a repeat of this verse): the rest are still offered.
    const first = base[0];
    const blocked = eligibleChoices({ book: 'jonah', chapter: ch, sittingIds: sitting, range: { first: sitting[0], last: sitting[sitting.length - 1] }, scene: jonah, reservations: [{ id: 'held', boxes: first.placement.reserved.map((b) => ({ x0: b.x0 - 1, y0: b.y0 - 1, x1: b.x1 + 1, y1: b.y1 + 1 })) }] });
    for (const o of base.slice(1)) expect(blocked.map((b) => b.symbol)).toContain(o.symbol);
    expect(blocked.map((b) => b.previewKey)).not.toContain(first.previewKey);
    // Full reservations: nothing fits, so no prompt at all.
    expect(eligibleChoices({ book: 'jonah', chapter: ch, sittingIds: sitting, range: { first: sitting[0], last: sitting[sitting.length - 1] }, scene: jonah, reservations: [{ id: 'all', boxes: [{ x0: -10, y0: 0, x1: W + 10, y1: 520 }] }] })).toEqual([]);
  });

  it('a dry panel never offers water pictures; a narrow river never takes a ship', () => {
    const exodus = tapestryCloth(weave('exodus', Array.from({ length: 20 }, (_, i) => i + 1)), 20)!;
    for (const symbol of ['fish', 'boat', 'waves', 'current', 'mist', 'gleam'] as const) {
      expect(resolveDetail({ key: `t-${symbol}`, book: 'exodus', chapter: 20, verse: 1, symbol, label: symbol, swatch: [380, 230, 120] }, exodus), symbol).toBeNull();
    }
    const amos = tapestryCloth(weave('amos', [1, 2, 3, 4, 5, 6, 7, 8, 9]), 9)!;
    const ship = { key: 't-ship', book: 'amos', chapter: 9, verse: 1, symbol: 'boat' as const, label: 'ship', swatch: [380, 230, 120] as const };
    expect(resolveDetail(ship, amos)).toBeNull();
    expect(fitReport(ship, amos).some((t) => t.reasons.includes('narrow-water'))).toBe(true);
    // The sea takes it, hull on the water.
    expect(resolveDetail({ ...ship, book: 'jonah', chapter: 4 }, jonah)?.supportId).toBe('water/sea');
  });

  it('omits every type a family scene has no valid support for, and never forces it', () => {
    for (const symbol of Object.keys(FAMILY_OMITTED) as DetailSpec['symbol'][]) {
      const spec: DetailSpec = { key: `t-${symbol}`, book: 'jonah', chapter: 4, verse: 1, symbol, label: symbol, swatch: [380, 230, 120] };
      expect(isFamilySpec(spec)).toBe(true);
      expect(resolveDetail(spec, jonah), symbol).toBeNull();
    }
    // No family scene has a level foreground ledge: the quill and inkwell and the flask wait for a work surface.
    for (const book of ['jonah', 'amos', 'ruth', 'nahum', 'obadiah', 'jude', 'titus', 'colossians', 'philippians']) {
      const n = bundledChapterCount(book);
      const s = tapestryCloth(weave(book, Array.from({ length: Math.min(n, 20) }, (_, i) => i + 1)), Math.min(n, 20))!;
      for (const symbol of ['pen', 'flask'] as const) {
        const spec: DetailSpec = { key: `t-${symbol}`, book, chapter: Math.min(n, 20), verse: 1, symbol, label: symbol, swatch: [380, 230, 120] };
        expect(resolveDetail(spec, s), `${book} ${symbol}`).toBeNull();
        expect(fitReport(spec, s).every((t) => t.reasons.length > 0)).toBe(true);
      }
      expect(textileFamily(book)).not.toBeNull();
    }
  });

  it('places each shared type that fits on its own family scene, within the woven cloth', () => {
    const fits: Record<string, string[]> = {
      jonah: ['boat', 'fish', 'gleam', 'current', 'waves', 'mist', 'birds', 'stars', 'rays', 'rain', 'wind', 'stones'],
      philippians: ['door', 'birds', 'stars', 'rays', 'stones'],
      nahum: ['flowers', 'stones', 'wheat', 'village', 'birds'],
      ruth: ['flowers', 'stones', 'village', 'stars', 'rays'],
    };
    for (const [book, symbols] of Object.entries(fits)) {
      const n = bundledChapterCount(book);
      const s = tapestryCloth(weave(book, Array.from({ length: n }, (_, i) => i + 1)), n)!;
      for (const symbol of symbols as DetailSpec['symbol'][]) {
        const d = resolveDetail({ key: `t-${symbol}`, book, chapter: n, verse: 1, symbol, label: symbol, swatch: [380, 230, 120] }, s);
        expect(d, `${book} ${symbol}`).not.toBeNull();
        expect(d!.bounds.y0).toBeGreaterThanOrEqual(Y0 - 1);
        expect(d!.bounds.y1).toBeLessThanOrEqual(Y1 + 4);
      }
    }
  });

  it("lights one of the city's own arched doorways in place, only once its band is woven", () => {
    const book = 'philippians';
    const door: DetailSpec = { key: 't-door', book, chapter: 4, verse: 1, symbol: 'door', label: 'Lit doorway', swatch: [380, 230, 120] };
    const whole = tapestryCloth(weave(book, [1, 2, 3, 4]), 4)!;
    const doors = whole.supports.filter((s) => s.kind === 'doorway');
    expect(doors.length).toBeGreaterThan(5);
    const d = resolveDetail(door, whole)!;
    expect(d).not.toBeNull();
    expect(d.poseId).toBe('in-place');
    const arch = doors.find((s) => s.id === d.supportId)!;
    // Drawn within the doorway's own outline: no new building, the arch kept.
    expect(d.clipRule).toBe(arch.d);
    const ab = d.bounds;
    const ob = tapestryCloth(weave(book, [1, 2, 3, 4]), 4)!.supports.find((s) => s.id === d.supportId)!;
    expect(ob.d).toBe(arch.d);
    expect(ab.x1 - ab.x0).toBeLessThan(40);
    // Only the bottom band woven: the city's doorways stand above it, unwoven, so no door is offered.
    const foot = tapestryCloth(weave(book, [1]), 1)!;
    expect(resolveDetail({ ...door, chapter: 1 }, foot)).toBeNull();
    expect(fitReport({ ...door, chapter: 1 }, foot).every((t) => t.reasons.includes('unwoven'))).toBe(true);
    // Other families have no doorway support: never offered there.
    expect(resolveDetail({ ...door, book: 'jonah' }, jonah)).toBeNull();
  });

  it("offers Jonah's great fish in real reading: chapter 1 alone, 1–2 in order, and chapter 2 after keeping 1:17", () => {
    const sea = (chs: number[]) => tapestryCloth(weave('jonah', chs), chs[chs.length - 1])!;
    const fishOf = (offers: readonly VerseChoice[]) => offers.find((o) => o.symbol === 'fish');
    // Jonah 1 sealed alone on a fresh panel: only the foot band is woven, and the fish swims there, under water.
    const one = sea([1]);
    const f1 = fishOf(offersOn('jonah', 1, one, ids('jonah', 1)));
    expect(f1?.verse).toBe(17);
    expect(f1!.placement.supportId).toBe('water/sea');
    // Jonah 1–2 read in order: 2:1 offers the fish.
    const two = sea([1, 2]);
    expect(fishOf(offersOn('jonah', 2, two, ids('jonah', 2)))?.verse).toBe(1);
    // Jonah 2 after keeping 1:17: the kept fish holds its place and 2:1 still finds open water clear of it and the boats.
    const sitting = ids('jonah', 2);
    const after = eligibleChoices({ book: 'jonah', chapter: 2, sittingIds: sitting, range: { first: sitting[0], last: sitting[sitting.length - 1] }, scene: two, reservations: [{ id: 'pick:1', boxes: f1!.placement.reserved, verse: 'jonah:1:17' }] });
    const f2 = fishOf(after);
    expect(f2?.verse).toBe(1);
    expect(f2!.placement.bounds).not.toEqual(f1!.placement.bounds);
    expect(f2!.placement.supportId).toBe('water/sea');
    expect(fitReport(catalogueEntry('jonah', 2, 1)!, two).filter((t) => t.reasons.length === 0).length).toBeGreaterThan(1);
  });

  it("never lays a detail over the sea's own boats, hull or sails", () => {
    const boats = jonah.protected.filter((p) => p.id === 'boat');
    expect(boats.length).toBe(3);
    const held: { id: string; boxes: readonly { x0: number; y0: number; x1: number; y1: number }[] }[] = [];
    for (const symbol of ['boat', 'fish', 'gleam', 'current', 'waves', 'mist', 'birds', 'stars', 'rain', 'wind', 'village', 'stones'] as const) {
      const d = resolveDetail({ key: `t-${symbol}`, book: 'jonah', chapter: 4, verse: held.length + 1, symbol, label: symbol, swatch: [380, 230, 120] }, jonah, held);
      if (!d) continue;
      held.push({ id: `pick:${held.length}`, boxes: d.reserved });
      const report = fitReport({ key: `t-${symbol}`, book: 'jonah', chapter: 4, verse: 1, symbol, label: symbol, swatch: [380, 230, 120] }, jonah);
      const chosen = report.find((t) => t.box.x0 === d.bounds.x0 && t.box.y0 === d.bounds.y0);
      if (chosen) expect(chosen.reasons.some((r) => r === 'protected:boat')).toBe(false);
    }
    // Any pose over a boat is refused by name.
    const ripples = fitReport({ key: 't-current', book: 'jonah', chapter: 4, verse: 1, symbol: 'current', label: 'current', swatch: [380, 230, 120] }, jonah);
    expect(ripples.some((t) => t.reasons.includes('protected:boat'))).toBe(true);
    expect(ripples.some((t) => t.reasons.length === 0)).toBe(true);
  });

  it('a one-band panel weaves its sitting only; a later chapter never changes an earlier panel (twenty-chapter boundary)', () => {
    // Obadiah: one chapter, half of it read.
    const all = ids('obadiah', 1);
    const half = all.slice(0, 10);
    const s = tapestryCloth(weave('obadiah', [[1, half]]), 1)!;
    for (const o of offersOn('obadiah', 1, s, half)) {
      expect(half).toContain(o.verse);
      expect(o.placement.bounds.x1).toBeLessThanOrEqual((half.length / all.length) * W + 1);
    }
    // Isaiah 20 and 21 lie on different panels: chapter 20's hidden index holds only its own panel.
    const fut = remainingPanelSubjects('isaiah', 20, ids('isaiah', 20), new Map());
    expect(fut.every((f) => Number(f.id.split(':')[0]) <= 20)).toBe(true);
    const fut21 = remainingPanelSubjects('isaiah', 21, ids('isaiah', 21), new Map());
    expect(fut21.every((f) => Number(f.id.split(':')[0]) >= 21 && Number(f.id.split(':')[0]) <= 40)).toBe(true);
    const p1 = tapestryCloth(weave('isaiah', Array.from({ length: 20 }, (_, i) => i + 1)), 20)!;
    const a = offersOn('isaiah', 20, p1, ids('isaiah', 20)).map((o) => o.previewKey);
    const p1again = tapestryCloth(weave('isaiah', [...Array.from({ length: 20 }, (_, i) => i + 1), 21, 22]), 20)!;
    expect(offersOn('isaiah', 20, p1again, ids('isaiah', 20)).map((o) => o.previewKey)).toEqual(a);
  });

  it('a missing or sparse verse suppresses only its own offer; a translation switch keeps the same pictures', () => {
    const sitting = ids('jonah', 1);
    const base = offersOn('jonah', 1, jonah, sitting);
    expect(base.length).toBeGreaterThan(1);
    const gone = base[0].verse;
    const sparse = eligibleChoices({ book: 'jonah', chapter: 1, sittingIds: sitting, range: { first: 1, last: sitting[sitting.length - 1] }, scene: jonah, quoteVerse: (b, c, v) => (v === gone ? null : queryBundledVerse(b, c, v)) });
    expect(sparse.map((o) => o.verse)).not.toContain(gone);
    for (const o of base.slice(1)) expect(sparse.map((x) => x.key)).toContain(o.key);
    const niv = offersOn('jonah', 1, jonah, sitting, 'niv');
    expect(niv.map((o) => [o.key, o.previewKey, o.excerpt])).toEqual(base.map((o) => [o.key, o.previewKey, o.excerpt]));
    expect(niv.every((o) => o.showSourceLabel && o.sourceLabel === 'WEB')).toBe(true);
    // A chapter without a literal image: no prompt.
    const plain = [...Array.from({ length: bundledChapterCount('genesis') }, (_, i) => i + 1)].find((c) => catalogueFor('genesis', c).length === 0)!;
    expect(offersOn('genesis', plain, tapestryCloth(weave('genesis', [plain]), plain), ids('genesis', plain))).toEqual([]);
  });

  it('a reread choosing the same verse deepens it in place; another verse of the same picture takes its own site', () => {
    const db = openTestDb();
    migrate(db);
    let now = 0;
    const log = new Log({ db, buildSha: 'test-sha', now: () => now });
    const seal = (day: number, ch: number) => {
      const v = ids('jonah', ch);
      now = Date.UTC(2026, 11, day, 8, 0, 0);
      log.write({ type: 'seal', book: 'jonah', chapter: ch, sitting: 0, before_nudge: 1, verses_count: v.length, verse_first: v[0], verse_last: v[v.length - 1] });
      deriveDayRow(db, log, `2026-12-${String(day).padStart(2, '0')}`);
      return { day: `2026-12-${String(day).padStart(2, '0')}`, book: 'jonah', chapter: ch };
    };
    const choose = (target: { day: string; book: string; chapter: number }, verse: number) => {
      const st = loadSealPickState(db, CANON_IO, target)!;
      const sitting = ids('jonah', target.chapter);
      const offers = eligibleChoices({ book: 'jonah', chapter: target.chapter, sittingIds: sitting, range: { first: sitting[0], last: sitting[sitting.length - 1] }, scene: st.preChoiceScene, reservations: st.preChoiceReservations, coveredInPanel: st.coveredInPanel });
      const o = offers.find((x) => x.verse === verse);
      expect(o, `${target.chapter}:${verse}`).toBeDefined();
      expect(savePick(db, log, st.expectedSeal, st.latestPickId, offers.map((x) => x.verse), verse, o!.previewKey, { canon: CANON_IO, sittingIds: sitting }).ok).toBe(true);
      return loadSealPickState(db, CANON_IO, target)!.currentPick!.resolved;
    };
    const a = choose(seal(1, 1), 17);
    // Another verse with the same picture: its own site, never stitched over 1:17.
    const b = choose(seal(2, 2), 1);
    expect(b.symbol).toBe('fish');
    expect(b.bounds).not.toEqual(a.bounds);
    // A reread of Jonah 1 choosing 1:17 again: the same commands, deepened where they lie.
    const c = choose(seal(3, 1), 17);
    expect(c.bounds).toEqual(a.bounds);
    expect(digest(c.nodes)).toBe(digest(a.nodes));
    expect(c.reserved).toEqual(a.reserved);
  });

  it('seals Jonah, keeps a sea picture, and restores the same picture and reference offline', () => {
    const db = openTestDb();
    migrate(db);
    let now = Date.UTC(2026, 11, 1, 8, 0, 0);
    const log = new Log({ db, buildSha: 'test-sha', now: () => now });
    ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].forEach((day, i) => {
      const v = ids('jonah', i + 1);
      now = Date.UTC(2026, 11, i + 1, 8, 0, 0);
      log.write({ type: 'seal', book: 'jonah', chapter: i + 1, sitting: 0, before_nudge: 1, verses_count: v.length, verse_first: v[0], verse_last: v[v.length - 1] });
      deriveDayRow(db, log, day);
    });
    const target = { day: '2026-12-04', book: 'jonah', chapter: 4 };
    const state = loadSealPickState(db, CANON_IO, target)!;
    const sitting = ids('jonah', 4);
    const offers = eligibleChoices({ book: 'jonah', chapter: 4, sittingIds: sitting, range: { first: sitting[0], last: sitting[sitting.length - 1] }, scene: state.preChoiceScene, reservations: state.preChoiceReservations, coveredInPanel: state.coveredInPanel });
    expect(offers.length).toBeGreaterThan(0);
    const pick = offers[0];
    const saved = savePick(db, log, state.expectedSeal, state.latestPickId, offers.map((o) => o.verse), pick.verse, pick.previewKey, { canon: CANON_IO, sittingIds: sitting });
    expect(saved.ok).toBe(true);
    const after = loadSealPickState(db, CANON_IO, target)!;
    expect(after.currentPick?.verse).toBe(pick.verse);
    expect(after.currentPick?.resolved.previewKey).toBe(pick.previewKey);
    const fresh = openTestDb();
    migrate(fresh);
    restoreDump(fresh, buildDump(db, () => now, { format: 2 }), { now: () => now });
    const restored = loadSealPickState(fresh, CANON_IO, target)!;
    expect(restored.currentPick?.resolved.previewKey).toBe(pick.previewKey);
    expect(restored.currentPick?.resolved.symbol).toBe(pick.symbol);
  });
});

const FROZEN_WORD_INDEX = 'a792dc05a9427b4d2a1872bf4b5fe7dc50aea27cdfaa35edd257f0c8b374c8e6';
const FROZEN_CURATED = '2f32258bc7e882883525c9903d0039833527a976d135640c82fe374a340be449';

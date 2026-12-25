import type { WeaveStreamEvent } from '../../src/log/tapestry';
import { catalogueFor } from '../../src/tapestry/choices';
import { bundledChapterCount, bundledVerseIds } from '../../src/text';

// tapestry-art S14 — deterministic seal and pick histories for the replay
// memo's equivalence and cost tests: several books and panels, replaced and
// cleared picks, and orphan, mismatched, out-of-range and unknown rows. A
// seeded LCG (never Math.random), so every run builds the same stream.

function lcg(seed: number) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 0x100000000;
  };
}

function dayOf(i: number): string {
  const d = new Date(Date.UTC(2026, 0, 1 + i));
  return d.toISOString().slice(0, 10);
}

export interface PickHistory {
  stream: WeaveStreamEvent[];
  /** Rows of type tapestry_pick in the stream. */
  pickRows: number;
}

/** A history of about `seals` seals over the given books, read in order, with picks after most of them. */
export function pickHistory(seed: number, seals: number, books: readonly string[] = ['james', 'genesis', 'psalms', 'ruth', 'ecclesiastes']): PickHistory {
  const rnd = lcg(seed);
  const out: WeaveStreamEvent[] = [];
  let id = 1;
  let pickRows = 0;
  const cursor = new Map<string, number>(books.map((b) => [b, 1]));
  const ev = (e: Omit<WeaveStreamEvent, 'id'>) => out.push({ id: id++, ...e });
  const pick = (seal: WeaveStreamEvent, verse: number | null, over: Partial<WeaveStreamEvent> = {}) => {
    pickRows++;
    ev({
      type: 'tapestry_pick',
      ts: seal.ts + 60_000 * pickRows,
      tz_offset: seal.tz_offset,
      local_date: seal.local_date,
      book: seal.book,
      chapter: seal.chapter,
      sitting: seal.sitting,
      verse_first: verse,
      verse_last: null,
      ...over,
    });
  };
  // An orphan pick before any seal.
  ev({ type: 'tapestry_pick', ts: Date.UTC(2025, 11, 31, 9), tz_offset: 0, local_date: '2025-12-31', book: 'james', chapter: 1, sitting: 0, verse_first: 12, verse_last: null });
  pickRows++;
  for (let n = 0; n < seals; n++) {
    const book = books[Math.floor(rnd() * books.length)];
    const total = bundledChapterCount(book);
    let chapter = cursor.get(book)!;
    if (chapter > total) chapter = 1 + Math.floor(rnd() * total); // a reread
    cursor.set(book, chapter + 1);
    const ids = bundledVerseIds(book, chapter);
    const partial = rnd() < 0.2 && ids.length > 4;
    const last = partial ? ids[Math.floor(ids.length / 2)] : ids[ids.length - 1];
    const local_date = dayOf(n);
    const ts = Date.parse(`${local_date}T07:00:00Z`) + Math.floor(rnd() * 12) * 3_600_000;
    if (rnd() < 0.04) {
      // An invalid seal (chapter past the book), then a pick it resets onto.
      ev({ type: 'seal', ts, tz_offset: 0, local_date, book, chapter: total + 3, sitting: 0, verse_first: 1, verse_last: 5 });
      pick(out[out.length - 1], 3);
      continue;
    }
    if (rnd() < 0.05) ev({ type: 'book_finish', ts, tz_offset: 0, local_date, book, chapter, sitting: null, verse_first: null, verse_last: null });
    ev({ type: 'seal', ts, tz_offset: 0, local_date, book, chapter, sitting: 0, verse_first: ids[0], verse_last: last });
    const seal = out[out.length - 1];
    const offered = catalogueFor(book, chapter).filter((e) => e.verse >= ids[0] && e.verse <= last);
    const r = rnd();
    if (offered.length === 0 || r < 0.1) {
      if (r < 0.05) pick(seal, ids[0] + 1); // not a catalogue verse
      continue;
    }
    const choose = () => offered[Math.floor(rnd() * offered.length)].verse;
    pick(seal, choose());
    const k = rnd();
    if (k < 0.15) pick(seal, choose()); // replaced
    else if (k < 0.25) pick(seal, null); // cleared
    else if (k < 0.3) pick(seal, null, { local_date: dayOf(n + 1) }); // the next day: ignored
    else if (k < 0.35) pick(seal, choose(), { sitting: 1 }); // another sitting: ignored
    else if (k < 0.4) pick(seal, choose(), { verse_last: 9 }); // malformed: ignored
    else if (k < 0.45) pick(seal, last + 1); // past the sitting: ignored
    else if (k < 0.55) {
      pick(seal, null);
      pick(seal, choose()); // cleared, then chosen again
    }
  }
  return { stream: out, pickRows };
}

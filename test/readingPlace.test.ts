import { describe, expect, it } from 'vitest';
import {
  anchorAt,
  canPersistPlace,
  offsetFor,
  offsetUnderStrip,
  openingInitial,
  parsePlace,
  placeFor,
  restoreAnchor,
  restoreOffset,
  sameVerse,
  serializePlace,
  verseKey,
  visibleStripOffset,
  type VerseBox,
  type VerseId,
} from '../src/read/readingPlace';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const WEB = require('../assets/bible/web.json') as {
  books: Record<string, Array<Array<{ v: number; t: string }>>>;
};

/** Boxes laid out top to bottom from `top`, each `line` tall per 40 characters. */
function layout(verses: Array<VerseId & { text: string }>, top: number, line: number): VerseBox[] {
  let y = top;
  return verses.map((v) => {
    const height = Math.max(1, Math.ceil(v.text.length / 40)) * line;
    const box = { book: v.book, chapter: v.chapter, verse: v.verse, y, height };
    y += height + 18;
    return box;
  });
}

const psalm119 = WEB.books.psalms[118].map(({ v, t }) => ({ book: 'psalms', chapter: 119, verse: v, text: t }));
// A merged portion: two short chapters whose verse numbers repeat.
const merged = [
  ...WEB.books.psalms[132].map(({ v, t }) => ({ book: 'psalms', chapter: 133, verse: v, text: t })),
  ...WEB.books.psalms[133].map(({ v, t }) => ({ book: 'psalms', chapter: 134, verse: v, text: t })),
];
const TODAY = '2026-12-17';

describe('verse ids are chapter-qualified', () => {
  it('keys by book, chapter and verse, so a merged portion never collides', () => {
    const keys = merged.map(verseKey);
    expect(new Set(keys).size).toBe(merged.length);
    expect(verseKey(merged[0])).toBe('psalms.133.1');
    expect(sameVerse(merged[0], { book: 'psalms', chapter: 134, verse: 1 })).toBe(false);
    expect(sameVerse(merged[0], { book: 'psalms', chapter: 133, verse: 1 })).toBe(true);
    expect(sameVerse(null, merged[0])).toBe(false);
  });
});

describe('anchorAt: the first visible verse and how far into it', () => {
  const boxes = layout(psalm119, 900, 33);

  it('is null while the opening is still on screen', () => {
    expect(anchorAt(boxes, 0)).toBeNull();
    expect(anchorAt(boxes, 899)).toBeNull();
    expect(anchorAt([], 500)).toBeNull();
  });

  it('finds the verse on a very long Psalm, with a fraction inside it', () => {
    const b = boxes[120];
    const a = anchorAt(boxes, b.y + b.height / 2);
    expect(a?.id).toEqual({ book: 'psalms', chapter: 119, verse: b.verse });
    expect(a?.fraction).toBeCloseTo(0.5, 2);
  });

  it('counts the gap after a verse as the start of the next one', () => {
    const a = anchorAt(boxes, boxes[10].y + boxes[10].height + 5);
    expect(a?.id.verse).toBe(boxes[11].verse);
    expect(a?.fraction).toBe(0);
  });

  it('holds the last verse past the end of the text', () => {
    const last = boxes[boxes.length - 1];
    expect(anchorAt(boxes, last.y + last.height + 4000)).toEqual({ id: { book: 'psalms', chapter: 119, verse: 176 }, fraction: 1 });
  });

  it('names the second chapter in a merged portion, not the first verse with that number', () => {
    const merge = layout(merged, 600, 33);
    const second = merge.findIndex((b) => b.chapter === 134 && b.verse === 2);
    const a = anchorAt(merge, merge[second].y + 3);
    expect(a?.id).toEqual({ book: 'psalms', chapter: 134, verse: 2 });
  });
});

describe('a place survives type reflow', () => {
  it('lands in the same verse at the same depth after the text size changes', () => {
    const small = layout(psalm119, 900, 29);
    const large = layout(psalm119, 960, 45);
    const at = anchorAt(small, small[87].y + small[87].height * 0.3)!;
    const y = offsetFor(at, large)!;
    const back = anchorAt(large, y)!;
    expect(back.id).toEqual(at.id);
    expect(back.fraction).toBeCloseTo(at.fraction, 5);
  });

  it('accounts for the pinned running title strip only once scrolled past the heading', () => {
    expect(visibleStripOffset(0, 400, 40)).toBe(0);
    expect(visibleStripOffset(400, 400, 40)).toBe(0);
    expect(visibleStripOffset(401, 400, 40)).toBe(40);
    expect(visibleStripOffset(600, 0, 40)).toBe(0);
    expect(visibleStripOffset(600, 400, -10)).toBe(0);

    const standard = layout(psalm119, 600, 33);
    const largest = layout(psalm119, 680, 45);
    const strip = 40;
    const scrollBefore = standard[8].y - strip;
    const at = anchorAt(standard, scrollBefore + strip)!;
    expect(at.id.verse).toBe(9);
    expect(at.fraction).toBe(0);
    const scrollAfter = offsetUnderStrip(at, largest, strip)!;
    expect(scrollAfter).toBe(largest[8].y - strip);
    expect(offsetUnderStrip({ id: { book: 'psalms', chapter: 1, verse: 1 }, fraction: 0 }, largest, strip)).toBeNull();
    expect(offsetUnderStrip({ id: largest[0], fraction: 0 }, largest, largest[0].y + 20)).toBe(0);
  });
});

describe('restoreAnchor: only into the reading it was taken from', () => {
  const portion = { book: 'psalms', sittingIndex: 2, verses: psalm119.slice(88, 132) };
  const place = placeFor({ id: { book: 'psalms', chapter: 119, verse: 100 }, fraction: 0.4 }, portion, null);

  it('returns the exact verse and fraction', () => {
    expect(restoreAnchor(place, portion, TODAY)).toEqual({ id: { book: 'psalms', chapter: 119, verse: 100 }, fraction: 0.4 });
  });

  it('clamps a stale verse to the nearest valid verse of the same chapter', () => {
    const missing = { ...place, verse: 140 }; // the sitting's boundaries moved
    expect(restoreAnchor(missing, portion, TODAY)).toEqual({ id: { book: 'psalms', chapter: 119, verse: 132 }, fraction: 0 });
    // A translation that omits a verse: the gap resolves to a neighbour.
    const gap = { book: 'matthew', sittingIndex: 0, verses: [1, 2, 4, 5].map((verse) => ({ book: 'matthew', chapter: 17, verse })) };
    const at = restoreAnchor({ ...place, book: 'matthew', chapter: 17, verse: 3, sitting: 0 }, gap, TODAY);
    expect(at?.id).toEqual({ book: 'matthew', chapter: 17, verse: 2 });
  });

  it('ignores a place from another book, chapter or sitting', () => {
    expect(restoreAnchor(null, portion, TODAY)).toBeNull();
    expect(restoreAnchor({ ...place, book: 'proverbs' }, portion, TODAY)).toBeNull();
    expect(restoreAnchor({ ...place, sitting: 1 }, portion, TODAY)).toBeNull();
    expect(restoreAnchor({ ...place, chapter: 120 }, portion, TODAY)).toBeNull();
  });

  it("keeps a sealed day's place apart from tomorrow's cursor", () => {
    const sealed = placeFor({ id: { book: 'psalms', chapter: 119, verse: 100 }, fraction: 0 }, portion, TODAY);
    expect(sealed.sealedOn).toBe(TODAY);
    expect(restoreAnchor(sealed, portion, TODAY)).not.toBeNull();
    expect(restoreAnchor(sealed, portion, '2026-12-18')).toBeNull();
  });

  it('restores into the second chapter of a merged portion', () => {
    const p = { book: 'psalms', sittingIndex: 0, verses: merged };
    const second = placeFor({ id: { book: 'psalms', chapter: 134, verse: 2 }, fraction: 0.5 }, p, null);
    expect(restoreAnchor(second, p, TODAY)?.id).toEqual({ book: 'psalms', chapter: 134, verse: 2 });
  });
});

describe('restoreOffset: one-verse fit and the measured tab viewport', () => {
  const short = layout(merged, 600, 33);
  const lastBottom = short[short.length - 1].y + short[short.length - 1].height;
  const anchor = { id: { book: 'psalms', chapter: 134, verse: 2 }, fraction: 0 };

  it('never scrolls a sitting that fits on screen: the layout check unlocks it instead', () => {
    expect(restoreOffset(anchor, short, lastBottom + 10)).toBeNull();
  });

  it('judges the fit against the tab viewport above the ribbon, not the window', () => {
    const window = lastBottom + 10;
    const tab = window - 80; // the ribbon takes the bottom
    expect(restoreOffset(anchor, short, tab)).toBe(offsetFor(anchor, short));
  });

  it('is null before layout or for a verse that is not laid out', () => {
    expect(restoreOffset(anchor, [], 600)).toBeNull();
    expect(restoreOffset(anchor, short, 0)).toBeNull();
    expect(restoreOffset({ id: { book: 'psalms', chapter: 1, verse: 1 }, fraction: 0 }, short, 300)).toBeNull();
  });
});

describe('the stored place is bounded and reference-only', () => {
  const place = placeFor({ id: { book: '1samuel', chapter: 17, verse: 45 }, fraction: 0.123456 }, { sittingIndex: 1 }, null);

  it('round-trips the reference, the sitting and a rounded fraction', () => {
    const raw = serializePlace(place);
    expect(raw.length).toBeLessThan(120);
    expect(parsePlace(raw)).toEqual({ ...place, fraction: 0.123 });
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(['book', 'chapter', 'fraction', 'sealedOn', 'sitting', 'verse']);
  });

  it('rejects anything malformed or out of bounds', () => {
    for (const raw of [null, '', 'nope', '[]', '{}', JSON.stringify({ ...place, chapter: 0 }), JSON.stringify({ ...place, fraction: 2 }), JSON.stringify({ ...place, book: 'x'.repeat(40) }), JSON.stringify({ ...place, sealedOn: 'today' })]) {
      expect(parsePlace(raw), String(raw)).toBeNull();
    }
  });

  it('is never written before the restore has run, or while nothing is loaded', () => {
    expect(canPersistPlace({ ready: true, restored: true })).toBe(true);
    expect(canPersistPlace({ ready: true, restored: false })).toBe(false);
    expect(canPersistPlace({ ready: false, restored: true })).toBe(false);
  });
});

describe('the opening initial never changes words', () => {
  it('splits off the first letter and keeps every character', () => {
    const text = psalm119[0].text;
    const split = openingInitial(text, [])!;
    expect(split.initial + split.rest).toBe(text);
    expect(split.initial).toHaveLength(1);
  });

  it('keeps a letter with its combining marks as one grapheme', () => {
    const text = 'Éden was planted.';
    const split = openingInitial(text, [])!;
    expect(split.initial).toBe('É');
    expect(split.initial + split.rest).toBe(text);
  });

  it('declines quotes, numerals or a lone letter, and keeps a drop initial even when a term starts the verse', () => {
    expect(openingInitial('“In the beginning', [])).toBeNull();
    expect(openingInitial('1 thing', [])).toBeNull();
    expect(openingInitial('O', [])).toBeNull();
    expect(openingInitial('', [])).toBeNull();
    expect(openingInitial('Jerusalem is built', [{ start: 0 }])).toEqual({ initial: 'J', rest: 'erusalem is built' });
    expect(openingInitial('Jerusalem is built', [{ start: 13 }])).not.toBeNull();
  });
});

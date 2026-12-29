import { describe, expect, it } from 'vitest';
import {
  bookTitleLines,
  shelfColumns,
  SINGLE_COLUMN_FONT_SCALE,
  SINGLE_COLUMN_MAX_WIDTH,
} from '../src/library/shelfLayout';

describe('shelfColumns (accessibility S02, #145)', () => {
  it('exposes the agreed thresholds', () => {
    expect(SINGLE_COLUMN_FONT_SCALE).toBe(1.7);
    expect(SINGLE_COLUMN_MAX_WIDTH).toBe(520);
  });

  it('always uses 1 column for list layout', () => {
    expect(shelfColumns('list', 320, 1.0)).toBe(1);
    expect(shelfColumns('list', 360, 2.0)).toBe(1);
    expect(shelfColumns('list', 768, 1.0)).toBe(1);
    expect(shelfColumns('list', 1024, 2.0)).toBe(1);
  });

  it('uses 2 columns for covers below 1.7 font scale on narrow phones', () => {
    expect(shelfColumns('covers', 320, 1.0)).toBe(2);
    expect(shelfColumns('covers', 360, 1.0)).toBe(2);
    expect(shelfColumns('covers', 320, 1.69)).toBe(2);
    expect(shelfColumns('covers', 360, 1.69)).toBe(2);
  });

  it('switches covers to 1 column at font scale >= 1.7 when width < 520', () => {
    expect(shelfColumns('covers', 320, 1.7)).toBe(1);
    expect(shelfColumns('covers', 360, 1.7)).toBe(1);
    expect(shelfColumns('covers', 320, 2.0)).toBe(1);
    expect(shelfColumns('covers', 519, 1.7)).toBe(1);
    expect(shelfColumns('covers', 519, 2.0)).toBe(1);
  });

  it('keeps 2 columns for covers on tablets (width >= 520) even at font scale 2.0', () => {
    expect(shelfColumns('covers', 520, 2.0)).toBe(2);
    expect(shelfColumns('covers', 768, 2.0)).toBe(2);
    expect(shelfColumns('covers', 1024, 2.0)).toBe(2);
  });
});

describe('bookTitleLines (accessibility S02, #145)', () => {
  it('keeps single-word book names on 1 line so they shrink instead of breaking mid-word', () => {
    expect(bookTitleLines('Leviticus')).toBe(1);
    expect(bookTitleLines('Numbers')).toBe(1);
    expect(bookTitleLines('Deuteronomy')).toBe(1);
  });

  it('allows multi-word book names up to 2 lines', () => {
    expect(bookTitleLines('1 Thessalonians')).toBe(2);
    expect(bookTitleLines('Song of Solomon')).toBe(2);
  });
});

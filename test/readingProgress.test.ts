import { describe, expect, it } from 'vitest';
import { readingEndReached, scriptureFitsOnScreen } from '../src/flow/readingProgress';

// A short sitting on a tall screen never scrolls; the seal must still unlock.
describe('scriptureFitsOnScreen', () => {
  it('is true when the Scripture ends inside the first viewport', () => {
    expect(scriptureFitsOnScreen(1400, 2480)).toBe(true);
    expect(scriptureFitsOnScreen(2480, 2480)).toBe(true);
  });

  it('is false when reading the Scripture needs a scroll', () => {
    expect(scriptureFitsOnScreen(5200, 2480)).toBe(false);
  });

  it('is false before layout (zero heights)', () => {
    expect(scriptureFitsOnScreen(0, 2480)).toBe(false);
    expect(scriptureFitsOnScreen(1400, 0)).toBe(false);
  });
});

// study-notes S01 (proofreader F1): the end counts only when seen above the docked
// sheet, never while a full page hides the reading, and the spacer is not reading.
describe('readingEndReached', () => {
  const base = { offset: 0, layoutHeight: 800, contentHeight: 3000, scriptureBottom: 2400, coveredBottom: 0, spacerHeight: 0, blocked: false };

  it('counts the end at the viewport foot with no sheet, with the share scrolled', () => {
    expect(readingEndReached({ ...base, offset: 1600 })).toBeCloseTo(1600 / 2200);
    expect(readingEndReached({ ...base, offset: 1599 })).toBeNull();
  });

  it('a docked sheet hides the foot: the end must rise above it', () => {
    const docked = { ...base, contentHeight: 3400, coveredBottom: 400, spacerHeight: 400 };
    expect(readingEndReached({ ...docked, offset: 1600 })).toBeNull();
    expect(readingEndReached({ ...docked, offset: 2000 })).toBeCloseTo(2000 / 2200);
    expect(readingEndReached({ ...docked, offset: 2300 })).toBe(1); // spacer left out of the share: clamped
  });

  it('F1: never while a full page blocks the reading, whatever the offset', () => {
    expect(readingEndReached({ ...base, offset: 2200, blocked: true })).toBeNull();
    expect(readingEndReached({ ...base, offset: 2200, coveredBottom: 400, spacerHeight: 400, blocked: true })).toBeNull();
  });

  it('device check item 4: once the sheet and its spacer are gone, the end in view counts at once', () => {
    // Sheet on 4:50, end behind it: not yet.
    const open = { ...base, offset: 1800, contentHeight: 3400, coveredBottom: 400, spacerHeight: 400 };
    expect(readingEndReached(open)).toBeNull();
    // Closed: the same offset, no sheet, the content back to its own height.
    expect(readingEndReached({ ...open, contentHeight: 3000, coveredBottom: 0, spacerHeight: 0 })).toBeCloseTo(1800 / 2200);
    // An offset still past the shrunk content counts at the new end, not beyond it.
    expect(readingEndReached({ ...base, offset: 2600, contentHeight: 3000 })).toBe(1);
    // An unknown content height (0) leaves the offset alone.
    expect(readingEndReached({ ...base, offset: 1600, contentHeight: 0 })).toBe(1);
  });

  it('nothing before the reading is laid out', () => {
    expect(readingEndReached({ ...base, scriptureBottom: 0, offset: 5000 })).toBeNull();
  });
});

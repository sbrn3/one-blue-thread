import { describe, expect, it } from 'vitest';
import { readingEndReached, scriptureFitsOnScreen, sheetCover } from '../src/flow/readingProgress';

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

// study-notes S02: the sheet covers its real height low (248) and raised, and counts
// as raised while it moves; the spacer keeps the raised height, so the share is the same.
describe('sheetCover with readingEndReached (study-notes S02)', () => {
  const RAISED = 506; // 60% of an 844 dp window
  const LOW = 248;
  const base = { offset: 0, layoutHeight: 800, contentHeight: 3000 + RAISED, scriptureBottom: 2400, spacerHeight: RAISED, blocked: false };
  const at = (offset: number, coveredBottom: number, blocked = false) => readingEndReached({ ...base, offset, coveredBottom, blocked });

  it('at rest each state covers its own laid-out height', () => {
    expect(sheetCover({ laidOut: LOW, raised: RAISED, moving: false })).toBe(LOW);
    expect(sheetCover({ laidOut: RAISED, raised: RAISED, moving: false })).toBe(RAISED);
  });

  it('moving either way counts as raised, never the smaller height it passes through', () => {
    expect(sheetCover({ laidOut: 300, raised: RAISED, moving: true })).toBe(RAISED); // falling
    expect(sheetCover({ laidOut: LOW, raised: RAISED, moving: true })).toBe(RAISED); // rising
  });

  it('low: an end above the low sheet counts, though the raised sheet would hide it', () => {
    // The end shows above the low sheet from 1848 (2400 - 800 + 248), above the raised one from 2106.
    const low = sheetCover({ laidOut: LOW, raised: RAISED, moving: false });
    expect(at(1847, low)).toBeNull();
    expect(at(1848, low)).toBeCloseTo(1848 / 2200);
    expect(at(1848, RAISED)).toBeNull();
    expect(at(2106, RAISED)).toBeCloseTo(2106 / 2200);
  });

  it('mid-move: the end that only the low height would show is not counted yet', () => {
    expect(at(1900, sheetCover({ laidOut: 300, raised: RAISED, moving: true }))).toBeNull();
  });

  it('F1: a full page over the reading logs nothing, low or raised', () => {
    expect(at(2200, LOW, true)).toBeNull();
    expect(at(2200, RAISED, true)).toBeNull();
    expect(at(2600, sheetCover({ laidOut: LOW, raised: RAISED, moving: false }), true)).toBeNull();
  });
});

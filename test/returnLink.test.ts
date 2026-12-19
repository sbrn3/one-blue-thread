import { describe, expect, it } from 'vitest';
import { showReturnLink } from '../src/flow/returnLink';

describe('showReturnLink', () => {
  it.each([
    [{ sealedToday: false, yesterdaySealed: false, anyEarlierSeal: true }, true],
    [{ sealedToday: false, yesterdaySealed: false, anyEarlierSeal: false }, false],
    [{ sealedToday: false, yesterdaySealed: true, anyEarlierSeal: true }, false],
    [{ sealedToday: false, yesterdaySealed: true, anyEarlierSeal: false }, false],
    [{ sealedToday: true, yesterdaySealed: false, anyEarlierSeal: true }, false],
    [{ sealedToday: true, yesterdaySealed: false, anyEarlierSeal: false }, false],
    [{ sealedToday: true, yesterdaySealed: true, anyEarlierSeal: true }, false],
    [{ sealedToday: true, yesterdaySealed: true, anyEarlierSeal: false }, false],
  ])('%o -> %s', (input, expected) => {
    expect(showReturnLink(input)).toBe(expected);
  });
});

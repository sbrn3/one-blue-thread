import { describe, expect, it } from 'vitest';
import { statusFor } from '../src/flow/useVerseStudy';

// study-notes S02 device check B06: "Bookmarked." on 4:12 never shows on a followed 4:11.
describe('statusFor (study-notes S02)', () => {
  const made = { key: '4:12-12', status: { text: 'Bookmarked.' } };
  it('shows the status on the verse it was made on', () => {
    expect(statusFor(made, '4:12-12')).toEqual({ text: 'Bookmarked.' });
  });
  it('hides it on any other verse or range, and when closed', () => {
    expect(statusFor(made, '4:11-11')).toBeNull();
    expect(statusFor(made, '4:11-12')).toBeNull();
    expect(statusFor(made, '')).toBeNull();
    expect(statusFor(null, '4:12-12')).toBeNull();
  });
});

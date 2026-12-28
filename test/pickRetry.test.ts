import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

// Plate proposal-retry. There is no renderer here, so the component is called
// as a function and the elements it returns are read.
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', StyleSheet: { create: (s: unknown) => s } }));
vi.mock('../src/ui/controls', () => ({ ActionButton: 'ActionButton' }));
vi.mock('../src/ui/Appearance', () => ({ useAppearance: () => ({ palette: { ink: 'ink', soft: 'soft', mark: 'mark' } }) }));

import { PickRetry } from '../src/flow/PickRetry';
import { pickFailureAction, pickFailureReloads } from '../src/flow/pickFailure';
import type { SavePickFailure } from '../src/log/tapestry';

type El = ReactElement<Record<string, unknown>>;
const parts = (message: string, onRetry: (() => void) | null) => {
  const box = PickRetry({ message, onRetry }) as El;
  const [text, button] = box.props.children as [El, El | null, El];
  return { box, text, button };
};
const flat = (style: unknown) => Object.assign({}, ...[style].flat()) as Record<string, unknown>;

describe('a verse that could not be saved (plate proposal-retry)', () => {
  it('says so in the error ink on the paper (D10), announces it, retries the same save, and rules it off', () => {
    const retry = vi.fn();
    const { box, text, button } = parts('Couldn’t save your choice. Your reading is still sealed.', retry);
    expect(flat(box.props.style)).not.toHaveProperty('backgroundColor');
    expect(flat(box.props.style)).not.toHaveProperty('borderLeftWidth');
    expect(text.props.children).toBe('Couldn’t save your choice. Your reading is still sealed.');
    expect(flat(text.props.style).color).toBe('mark');
    const rule = (box.props.children as El[])[2];
    expect(flat(rule.props.style)).toMatchObject({ backgroundColor: 'mark' });
    expect(text.props).toMatchObject({ accessibilityRole: 'alert', accessibilityLiveRegion: 'polite' });
    expect(button?.type).toBe('ActionButton');
    expect(button?.props).toMatchObject({ label: 'Try again', variant: 'link' });
    (button?.props.onPress as () => void)();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('offers no retry when there is nothing to save again', () => {
    expect(parts('x', null).button).toBeNull();
  });

  it('the sheet shows it over the choices, which still mark the last saved verse', () => {
    const z = readFileSync(join(__dirname, '..', 'src/flow/DismissalZone.tsx'), 'utf8');
    const box = z.indexOf('<PickRetry message={pickError} onRetry={retryTarget ? retrySave : null} />');
    expect(box).toBeGreaterThan(z.indexOf('styles.pickHeader'));
    expect(z.indexOf('selected={currentPick?.verse === c.verse}')).toBeGreaterThan(box);
    // A failed save keeps the sheet open and remembers what to retry, only when a retry can succeed (S14).
    expect(z).toMatch(/const action = pickFailureAction\(res\.reason\);\s*if \(action === 'close'\) \{\s*(?:pickerReturnRef\.current = \{ verse: 'any' \};\s*)?setPickError\(null\);\s*setRetryTarget\(null\);\s*setPickerOpen\(false\);\s*\} else \{\s*setPickError\(res\.message\);\s*setRetryTarget\(action === 'retry' \? \{ verse, previewKey \} : null\);/);
  });

  it('S14: offers "Try again" only for failures a retry can fix', () => {
    const all: SavePickFailure[] = ['stale-seal', 'stale-pick', 'stale-generation', 'stale-preview', 'ineligible', 'unplaceable', 'day-changed', 'write-mismatch', 'failed'];
    const by = Object.fromEntries(all.map((r) => [r, pickFailureAction(r)]));
    expect(by).toEqual({
      failed: 'retry',
      'write-mismatch': 'retry',
      'stale-pick': 'retry',
      'stale-preview': 'reload',
      'stale-seal': 'close',
      // S14 re-review L2: never a silent close; the existing message says why it wasn't saved.
      ineligible: 'reload',
      unplaceable: 'reload',
      'day-changed': 'note',
      'stale-generation': 'note',
    });
    // The journal re-reads its facts (and so the choices) for every failure a write retry can't fix by itself.
    expect(all.filter(pickFailureReloads).sort()).toEqual(['day-changed', 'ineligible', 'stale-pick', 'stale-preview', 'stale-seal', 'unplaceable']);
    const flow = readFileSync(join(__dirname, '..', 'src/flow/Flow.tsx'), 'utf8');
    // They are traced in error_log, as is a pick read that hides the picker.
    expect(flow).toMatch(/if \(!res\.ok && \(res\.reason === 'ineligible' \|\| res\.reason === 'unplaceable'\)\) logErrorQuietly\(db, `tapestry: savePick \$\{res\.reason\}`, null\);/);
    expect(flow).toMatch(/setPickState\(null\);\s*logErrorQuietly\(db, 'tapestry: loadSealPickState failed', e\);/);
    expect(flow).toMatch(/\} else if \(!res\.ok && pickFailureReloads\(res\.reason\)\) \{\s*setPickOfferArmed\(false\);\s*clearTapestryPictures\(\);\s*setJournalEpoch\(\(n\) => n \+ 1\);/);
  });
});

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

type El = ReactElement<Record<string, unknown>>;
const parts = (message: string, onRetry: (() => void) | null) => {
  const box = PickRetry({ message, onRetry }) as El;
  const [text, button] = box.props.children as [El, El | null];
  return { box, text, button };
};
const flat = (style: unknown) => Object.assign({}, ...[style].flat()) as Record<string, unknown>;

describe('a verse that could not be saved (plate proposal-retry)', () => {
  it('says so in a quiet panel, announces it, and retries the same save', () => {
    const retry = vi.fn();
    const { box, text, button } = parts('Your reading is sealed. We couldn’t save the verse.', retry);
    expect(flat(box.props.style)).toMatchObject({ backgroundColor: 'soft' });
    expect(flat(box.props.style)).not.toHaveProperty('borderLeftWidth');
    expect(text.props.children).toBe('Your reading is sealed. We couldn’t save the verse.');
    expect(flat(text.props.style).color).toBe('ink');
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
    // A failed save keeps the sheet open and remembers what to retry.
    expect(z).toMatch(/\} else \{\s*setPickError\(res\.message\);\s*setRetryTarget\(\{ verse, previewKey \}\);/);
  });
});

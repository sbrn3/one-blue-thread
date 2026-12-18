import { createContext, useContext } from 'react';
import type { LightPalette } from './tokens';

// The reader's tone (docs/plans/interface-audit S11b). The reading light
// recolours only the reader and what it opens; Settings, Library and Memory
// keep their own fixed paper. So shared components never read the global
// appearance: they read this context, which only the Read pane and the
// reader's own sheets provide. Null, the default, means "not on the reader":
// a component keeps its original fixed colours. A page on a fixed ground
// (Page tone paper or review) resets it to null for everything inside it.

export const ReaderPalette = createContext<LightPalette | null>(null);

/** The reading light's palette on the reader, or null anywhere else. */
export function useReaderPalette(): LightPalette | null {
  return useContext(ReaderPalette);
}

/**
 * Builds a component's palette overlay once per palette (the palettes are
 * fixed token objects). Off the reader it returns null, so the overlay drops
 * out of the style array and the original StyleSheet colours apply.
 */
export function byPalette<T>(make: (p: LightPalette) => T): (p: LightPalette | null) => T | null {
  const cache = new WeakMap<LightPalette, T>();
  return (p) => {
    if (!p) return null;
    let value = cache.get(p);
    if (value === undefined) {
      value = make(p);
      cache.set(p, value);
    }
    return value;
  };
}

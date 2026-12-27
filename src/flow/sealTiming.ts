/**
 * seal-flow S03 stall check (.device/seal-timing.md): one clock from a seal's
 * `begin`, read by the journal mount and the first cloth drawn. Dev builds and
 * EXPO_PUBLIC_DEBUG_STARTUP=1 only.
 */
export const DEBUG_SEAL_TIMING = __DEV__ || process.env.EXPO_PUBLIC_DEBUG_STARTUP === '1';

let began: number | null = null;

export function markSeal(): void {
  if (DEBUG_SEAL_TIMING) began = performance.now();
}

/** Milliseconds since the last seal's begin, or null. */
export function sinceSeal(): number | null {
  return began === null ? null : Math.round(performance.now() - began);
}

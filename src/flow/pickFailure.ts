import type { SavePickFailure } from '../log/tapestry';

// tapestry-art S14 review fix 5 — what a failed verse save leads to. "Try
// again" is offered only where the same save can succeed on a retry; a save
// the reading or the cloth has overtaken closes the offer quietly or reloads
// the choices instead of failing the same way again.

/**
 * - `retry`: the message and "Try again" (a write that failed, or another
 *   save got there first: the reload gives the retry the latest pick id).
 * - `reload`: the message stays and the choices reload (a stale preview:
 *   choose again from fresh previews; S14 re-review L2: a verse the sitting
 *   or the cloth doesn't allow, which the pre-checks make a fault, so the
 *   reader is told it wasn't saved instead of the sheet closing silently),
 *   no retry.
 * - `close`: the offer closes without a message (a newer seal: the caption
 *   reopens fresh choices).
 * - `note`: the message only (a new day, or the screen changed).
 */
export type PickFailureAction = 'retry' | 'reload' | 'close' | 'note';

export function pickFailureAction(reason: SavePickFailure): PickFailureAction {
  switch (reason) {
    case 'failed':
    case 'write-mismatch':
    case 'stale-pick':
      return 'retry';
    case 'stale-preview':
    case 'ineligible':
    case 'unplaceable':
      return 'reload';
    case 'stale-seal':
      return 'close';
    case 'day-changed':
    case 'stale-generation':
      return 'note';
  }
}

/** Failures after which the journal re-reads the seal, its pick and the choices (Flow's journal epoch). */
export function pickFailureReloads(reason: SavePickFailure): boolean {
  return reason !== 'failed' && reason !== 'write-mismatch' && reason !== 'stale-generation';
}

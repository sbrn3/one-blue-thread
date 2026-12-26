import type { SqlDb } from '../log/db';
import { meta } from '../log/log';

// seal-flow S01: how the reader seals a reading, chosen once in Settings →
// Reading → Seal gesture and kept in the meta table. Hold is the default and
// the answer to anything missing, unknown or unreadable. No table, no event.

export type SealGesture = 'hold' | 'two';

export const SEAL_GESTURE_KEY = 'reading_seal_gesture';
export const SEAL_GESTURES: readonly SealGesture[] = ['hold', 'two'];
export const DEFAULT_SEAL_GESTURE: SealGesture = 'hold';

export function parseSealGesture(raw: string | null | undefined): SealGesture {
  return raw === 'two' || raw === 'hold' ? raw : DEFAULT_SEAL_GESTURE;
}

/** The stored choice; Hold when the key is absent, unknown, or the read throws. */
export function readSealGesture(db: SqlDb): SealGesture {
  try {
    return parseSealGesture(meta.get(db, SEAL_GESTURE_KEY));
  } catch {
    return DEFAULT_SEAL_GESTURE;
  }
}

/** Saves the choice. False when the write failed: the caller keeps the value it had. */
export function writeSealGesture(db: SqlDb, next: SealGesture): boolean {
  if (!SEAL_GESTURES.includes(next)) return false;
  try {
    meta.set(db, SEAL_GESTURE_KEY, next);
    return true;
  } catch {
    return false;
  }
}

/**
 * What a tap (or an assistive activation) on the seal does.
 * - `hold`: nothing; only the held gesture submits.
 * - `arm`: the first of two taps; the face asks for confirmation.
 * - `submit`: the shared guarded submit.
 *
 * `direct` is a screen reader, keyboard or accessibility activation, or reduced
 * motion: with the default Hold, those need no timed hold. An explicit Two taps
 * keeps its confirmation everywhere.
 */
export type SealTap = 'hold' | 'arm' | 'submit' | 'ignore';

/**
 * A second tap sooner than this after arming is the same touch landing twice
 * (S01 device check: taps 60–100 ms apart sealed), not a deliberate confirm.
 */
export const CONFIRM_GUARD_MS = 300;

/**
 * `sinceArmedMs`: how long ago the face armed, by a plain clock; omitted when
 * not armed. A confirm inside CONFIRM_GUARD_MS is `ignore`: it stays armed.
 */
export function sealAction(preference: SealGesture, direct: boolean, armed: boolean, sinceArmedMs = Infinity): SealTap {
  if (preference === 'two') {
    if (!armed) return 'arm';
    return sinceArmedMs >= 0 && sinceArmedMs < CONFIRM_GUARD_MS ? 'ignore' : 'submit';
  }
  return direct ? 'submit' : 'hold';
}

/** Which face the seal shows: the hold, a single tap, or the second tap's confirmation. */
export type SealFace = 'hold' | 'tap' | 'confirm';

export function sealFace(preference: SealGesture, direct: boolean, armed: boolean): SealFace {
  if (preference === 'two') return armed ? 'confirm' : 'tap';
  return direct ? 'tap' : 'hold';
}

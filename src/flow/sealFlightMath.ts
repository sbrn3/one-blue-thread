// The seal's swallow and thread, pure (docs/plans/seal-flow S02).
// A port of the approved study's `flight`, `track` and `thread` (mockup.html,
// "Flight path shortened for the hold") onto the shipped bird of
// src/ui/flight.ts: the same 200-unit swallow, wing poses and bill, placed in
// the seal's own 760 × 267 view box above the action. One value drives it:
// the hold's progress, 0..1, which useHoldGesture runs on the UI thread. No
// clock of its own, no React Native imports, so the suite can load it. The
// geometry functions are worklets: SealFlight builds its paths every frame.
import { billOf, mapPoint, type Flight } from '../ui/flight';
import { ease, unit } from '../ui/pageMotion';

const PI = Math.PI;
const TAU = 2 * Math.PI;

/** The seal drawing's own coordinate box (mockup `#flight`, 1520 × 534 at 2×). */
export const SEAL_VIEW_W = 760;
export const SEAL_VIEW_H = 267;

/** The fine guide the thread is laid on: from the start dot to the end ring. */
export const SEAL_GUIDE = { x0: 67, x1: 693, y: 224, stroke: 2, endR: 4.8 } as const;

/** The loop's travel (mockup `track`): it stops short of the end ring, on the guide. */
export function sealTrack(): { left: number; right: number; y: number; r: number } {
  'worklet';
  return { left: 67, right: 670, y: 224, r: 15 };
}

/** The thread's width in the view box (mockup `thread`, small, fully revealed). */
export const SEAL_THREAD_W = 3.9;

/** The bird at `progress` (0..1) of the hold (mockup `flight`). Clamped: any input is a real pose. */
export function sealPose(progress: number): Flight {
  'worklet';
  const a = unit(Number.isFinite(progress) ? progress : 0);
  const u = ease(a);
  return {
    t: a * 1.35,
    phase: a,
    x: 253 + 325 * u,
    y: 121 - 25 * Math.sin(u * PI) + 7 * Math.sin(u * TAU),
    tail: Math.sin(a * TAU) * 0.78,
    pitch: -0.08 * Math.sin(a * TAU),
    scale: 1.12,
  };
}

function r2(v: number): string {
  'worklet';
  return String(Math.round(v * 100) / 100);
}

function lerp(a: number, b: number, t: number): number {
  'worklet';
  return a + (b - a) * t;
}

/**
 * The cord from the bill, down in a lagging curve, round its loop on the guide
 * at `progress`, then back along the guide to the start dot (mockup `thread`,
 * revealed). The first point is always the bill, so the thread stays in the
 * swallow's beak through every pose.
 */
export function sealThreadPath(p: Flight, progress: number): string {
  'worklet';
  const amount = unit(Number.isFinite(progress) ? progress : 0);
  const { left, right, y: Y, r: R } = sealTrack();
  const K = lerp(left, right, amount);
  const x = K + R * 0.64;
  const y = Y + R * 0.48;
  const wave = Math.sin(p.t * 1.73);
  const sag = ease((p.phase - 0.09) / 0.32) * ease((0.88 - p.phase) / 0.34);
  const [bill, by] = billOf(p);
  const dist = Y - by;
  const pt = (px: number, py: number) => {
    'worklet';
    return r2(px) + ' ' + r2(py);
  };
  return (
    'M' + pt(bill, by) +
    'C' + pt(bill + 24 + 16 * wave, by + dist * (0.76 + 0.09 * wave + 0.21 * sag)) + ' ' + pt(x - R * 0.9, y - R * 2) + ' ' + pt(x, y) +
    'C' + pt(x + R * 0.66, y + R * 1.47) + ' ' + pt(x + R * 2.8, Y) + ' ' + pt(x + R * 0.98, Y) +
    'C' + pt(x - R * 0.14, Y) + ' ' + pt(lerp(left, x, 0.42), Y) + ' ' + pt(left, Y)
  );
}

/** Where the loop sits on the guide at `progress`, in view-box x. */
export function sealKnot(progress: number): number {
  'worklet';
  const { left, right } = sealTrack();
  return lerp(left, right, unit(Number.isFinite(progress) ? progress : 0));
}

/** The bill's tip at `progress`, in the view box (re-exported for tests and the drawing). */
export function sealBill(progress: number): [number, number] {
  'worklet';
  return billOf(sealPose(progress));
}

/** A point of the bird's 200-unit frame at `progress`, in the view box. */
export function sealPoint(progress: number, u: number, v: number): [number, number] {
  'worklet';
  return mapPoint(sealPose(progress), u, v);
}

// ── Layout (mockup `#sealArea`, `#flight`, `#seal-label`, `#feedback`) ─────

/** The drawing scales with the column up to this width (E09: 560 on a tablet). */
export const SEAL_ART_MAX_W = 560;
/** The action's face at the default type size: centred, 196 × 51, radius 4 (B02). */
export const SEAL_FACE = { width: 196, minHeight: 51, radius: 4, padV: 11, padH: 12, fontSize: 16, lineHeight: 21.6, margin: 24 } as const;
/** The face shrinks a touch while pressed (mockup `.pressed`). */
export const SEAL_PRESSED_SCALE = 0.982;
/** The pressed face's fill: the accent mixed 84 % with ink (mockup `color-mix`). */
export const SEAL_PRESSED_MIX = 0.84;
/** Room kept under the face for the feedback line in Hold (mockup `#feedback` min-height 28). */
export const SEAL_FEEDBACK_H = 28;

export interface SealLayout {
  /** The drawing: centred in the column, at most SEAL_ART_MAX_W wide. 0 × 0 when artwork is off. */
  artWidth: number;
  artHeight: number;
  artLeft: number;
  /** The face: centred, never wider than the column less 24 pt a side, wider with large type. */
  faceWidth: number;
  faceLeft: number;
  /** The guide's y within the drawing, in points. */
  guideY: number;
}

/**
 * The seal's geometry in a column `width` points wide at OS `fontScale`. Only
 * finite, nonnegative values. Large type widens the face (E06) instead of
 * shrinking the words; the face's height grows with its text (min height 51).
 */
export function sealLayout(width: number, fontScale: number, artwork: boolean): SealLayout {
  const w = Number.isFinite(width) && width > 0 ? width : 0;
  const scale = Number.isFinite(fontScale) && fontScale > 1 ? fontScale : 1;
  const artWidth = artwork ? Math.min(w, SEAL_ART_MAX_W) : 0;
  const artHeight = (artWidth * SEAL_VIEW_H) / SEAL_VIEW_W;
  const faceWidth = Math.max(0, Math.min(w - 2 * SEAL_FACE.margin, SEAL_FACE.width * scale));
  return {
    artWidth,
    artHeight,
    artLeft: (w - artWidth) / 2,
    faceWidth,
    faceLeft: (w - faceWidth) / 2,
    guideY: (artHeight * SEAL_GUIDE.y) / SEAL_VIEW_H,
  };
}

/** `a` mixed with `b`, `t` of `a` (CSS color-mix in sRGB). Six-digit hex in and out. */
export function mixHex(a: string, b: string, t: number): string {
  const parse = (h: string) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(h);
    const n = m ? parseInt(m[1], 16) : 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const k = unit(t);
  const pa = parse(a);
  const pb = parse(b);
  return (
    '#' +
    pa
      .map((v, i) => Math.round(v * k + pb[i] * (1 - k)))
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

// ── The face's state (S02 fix round) ───────────────────────────────────────

/** The face stands back while saving (B10) and before the last verse (B01). */
export const SEAL_BUSY_OPACITY = 0.62;
export const SEAL_DISABLED_OPACITY = 0.35;
/** The drawing stands back with it. */
export const SEAL_ART_DIM_OPACITY = 0.6;

/**
 * The face's opacity: its crossfade to the sealed label times its state. One
 * value, computed in the worklet, so a static style can never be overridden by
 * the animated one (the B10 device FAIL).
 */
export function faceOpacity(sealFade: number, busy: boolean, canSeal: boolean): number {
  'worklet';
  const state = busy ? SEAL_BUSY_OPACITY : !canSeal ? SEAL_DISABLED_OPACITY : 1;
  return (1 - unit(sealFade)) * state;
}

/**
 * Any hold that ends this soon (a quarter of the 1,200 ms hold) is silent, whatever ended it: a
 * scroll begun on the drawing reaches the recogniser late on some devices (recheck B: 150 ms
 * was not enough on the emulator).
 */
export const HOLD_SLIP_MS = 300;

/** How a hold that did not seal ends. */
export type HoldOutcome = 'silent' | 'released' | 'interrupted';

/**
 * `interrupted`: the app left the foreground, Read was covered or the reading
 * changed: a neutral line, no hold_cancel. A failure inside HOLD_SLIP_MS: the
 * thread goes back silently and nothing is logged. Otherwise a real early
 * release: its line, and hold_cancel.
 */
export function holdOutcome(elapsedMs: number, interrupted: boolean): HoldOutcome {
  if (interrupted) return 'interrupted';
  return Number.isFinite(elapsedMs) && elapsedMs >= HOLD_SLIP_MS ? 'released' : 'silent';
}

/** Whether an outcome logs hold_cancel (the annoyance signal): only a real early release. */
export function logsHoldCancel(outcome: HoldOutcome): boolean {
  return outcome === 'released';
}

/** The feedback line for an outcome; null says nothing. */
export function holdNote(outcome: HoldOutcome | null): string | null {
  return outcome === 'released' ? 'Released early. Nothing was sealed.' : outcome === 'interrupted' ? 'Nothing was sealed.' : null;
}

/** onCancel's verdict waits this long, so an app leaving the foreground is seen first (recheck 2). */
export const HOLD_VERDICT_MS = 400;

/**
 * The deferred verdict: a hold whose app left the foreground (`left`) between the cancel and
 * HOLD_VERDICT_MS later is the app's cut-off ("Nothing was sealed.", no hold_cancel); else holdOutcome.
 */
export function holdVerdict(elapsedMs: number, interrupted: boolean, left: boolean): HoldOutcome {
  return holdOutcome(elapsedMs, interrupted || left);
}

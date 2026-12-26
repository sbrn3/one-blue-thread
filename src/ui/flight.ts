// The swallow's flight and its thread, pure (docs/plans/page-transitions S04).
// A port of the approved preview's drawing source (mockup.html `wingPoses`,
// `otherPoses`, `stages`, `poseAt`, `swallow`, `flightAt`, `track`, `guide`,
// `thread`, `loadDrawing` and `finishDrawing`), in the logo's 200-unit
// coordinates inside a 760 × 710 view box. No React Native imports, so the
// suite can load it. The geometry functions are worklets: SwallowFlight builds
// its paths from them on the UI thread every frame.
//
// Two clocks, never mixed. The flight clock moves the wings, the glide and the
// loose thread, and nothing else. The line advances only toward the latest stop
// a real loading step has confirmed (`flightStage`); no timer, elapsed fraction
// or demo clock ever sets a stage.
import { ease, easeOut, unit } from './pageMotion';

const PI = Math.PI;
const TAU = 2 * Math.PI;

/** The drawing's own coordinate box. */
export const VIEW_W = 760;
export const VIEW_H = 710;

// ── Wing poses (mockup `wingPoses`, `otherPoses`, `stages`) ────────────────

/** The near wing: leading edge (two controls, tip), primary tips and shoulder. Seven poses. */
export const WING_POSES: readonly (readonly number[])[] = [
  [96, 54, 83, 45, 34, 32, 29, 46, 32, 60, 39, 73, 56, 84, 90, 105],
  [103, 56, 71, 40, 7, 57, 7, 72, 16, 83, 31, 88, 49, 94, 86, 105],
  [97, 78, 39, 70, -7, 106, 1, 114, 15, 120, 34, 122, 51, 121, 91, 108],
  [120, 133, 98, 168, 57, 183, 50, 172, 48, 157, 50, 143, 57, 128, 88, 103],
  [104, 134, 78, 164, 34, 171, 33, 159, 37, 146, 49, 130, 60, 119, 89, 105],
  [92, 69, 69, 71, 3, 86, 9, 95, 21, 100, 31, 102, 49, 101, 90, 105],
  [92, 51, 76, 43, 19, 39, 18, 53, 24, 67, 35, 78, 52, 87, 90, 105],
];

/** The far wing, behind the body. Seven poses. */
export const OTHER_POSES: readonly (readonly number[])[] = [
  [113, 84, 103, 50, 137, 24, 134, 57, 134, 66, 131, 77, 107, 98],
  [112, 82, 126, 48, 165, 45, 144, 68, 138, 76, 130, 81, 107, 98],
  [119, 72, 133, 79, 149, 85, 137, 92, 130, 96, 123, 99, 107, 105],
  [150, 111, 147, 148, 117, 172, 113, 154, 106, 141, 99, 123, 103, 99],
  [128, 128, 115, 151, 76, 158, 88, 141, 91, 130, 96, 119, 101, 99],
  [124, 83, 131, 93, 157, 106, 138, 108, 127, 109, 121, 108, 106, 102],
  [110, 82, 114, 48, 144, 32, 137, 58, 135, 68, 130, 77, 107, 98],
];

/** Where each pose sits in one wingbeat; the last closes the loop on the first. */
export const STAGES: readonly number[] = [0, 0.125, 0.23, 0.45, 0.57, 0.765, 0.88, 1];

/**
 * One wingbeat position k (0..1) between the seven poses, with smooth joint
 * velocities through the passing poses and an eased glide in and out.
 */
export function poseAt(poses: readonly (readonly number[])[], k: number): number[] {
  'worklet';
  let i = 0;
  while (i < 6 && k > STAGES[i + 1]) i++;
  const s = (k - STAGES[i]) / (STAGES[i + 1] - STAGES[i]);
  const u = s * s;
  const v = u * s;
  const a = poses[(i + 6) % 7];
  const b = poses[i];
  const p = poses[(i + 1) % 7];
  const d = poses[(i + 2) % 7];
  const out: number[] = [];
  for (let j = 0; j < b.length; j++) {
    const val = b[j];
    out.push(
      val +
        (p[j] - val) * (3 * u - 2 * v) +
        (i > 0 ? 0.5 : 0) * (p[j] - a[j]) * (s - 2 * u + v) +
        (i < 6 ? 0.5 : 0) * (d[j] - val) * (v - u),
    );
  }
  return out;
}

// ── The flight clock (mockup `flightAt`) ───────────────────────────────────

export interface Flight {
  /** Seconds of flight. */
  t: number;
  /** Wingbeat position 0..1; 0 is the glide pose. */
  phase: number;
  x: number;
  y: number;
  /** The forked tail's swing. */
  tail: number;
  pitch: number;
  scale: number;
}

/** The flight loop: two different wingbeats, then a glide (tokens.motion.flightCycleMs). */
export const CYCLE_S = 5.95;

/** The wingbeat position at `time` seconds into one loop: beat, glide, beat, glide, beat, glide. */
export function phaseAt(time: number): number {
  'worklet';
  return time < 1.47 ? time / 1.47 : time < 1.8 ? 0 : time < 3.08 ? (time - 1.8) / 1.28 : time < 4.37 ? 0 : time < 5.6 ? (time - 4.37) / 1.23 : 0;
}

/** The bird's pose at `ms` of flight. `still` is the single reduced-motion pose. */
export function flightAt(ms: number, small: boolean, still: boolean): Flight {
  'worklet';
  const t = still ? 0 : Math.max(0, (ms - (small ? 160 : 185)) * 0.001);
  const intro = ease(t / 2.3);
  const lift = ease(t / 0.52);
  const time = t % CYCLE_S;
  const phase = phaseAt(time);
  const swell = Math.sin(t * 1.52);
  const arc = Math.sin(t * 1.19 - 0.3);
  const reach = 1 - Math.cos(t * 1.11);
  const beat = (1 - Math.cos(phase * TAU)) * 0.5;
  const x = small
    ? 300 + 169 * ease(t / 3.85) + 45 * Math.sin(1.32 * t - 0.8) + 39 * ease(t / 2)
    : 380 + 48 * intro + 39 * reach + 12 * Math.sin(2 * t) * lift;
  const y = (small ? 230 : 353) + lift * ((small ? 34 : 39) * arc + (small ? 15 : 11) * swell - 14 * beat) - intro * 29;
  const pitch = lift * (0.136 * Math.cos(t * 1.19 - 0.3) + 0.048 * Math.cos(t * 1.52) - 0.06 * beat);
  return {
    t,
    phase,
    x,
    y,
    tail: lift * (0.85 * Math.sin(2.4 * t - 0.9) - beat * 0.46),
    pitch,
    scale: small ? 0.81 : 1.5 - 0.16 * intro + 0.063 * lift * Math.sin(t * 1.23),
  };
}

// ── The line and its stops (mockup `track`, `guide`, `progressStops`) ──────

/** The four stops along the line: start, opened, prepared, ready. */
export const STOPS: readonly number[] = [0, 1 / 3, 2 / 3, 1];

export interface Track {
  left: number;
  right: number;
  y: number;
  /** The loop's radius. */
  r: number;
}

export function track(small: boolean): Track {
  'worklet';
  return small ? { left: 123, right: 637, y: 367, r: 17 } : { left: 90, right: 670, y: 548, r: 23 };
}

export interface GuideStop {
  x: number;
  y: number;
  r: number;
  /** The thread has reached it. */
  passed: boolean;
  /** The loop sits on it, so its mark is not drawn. */
  hidden: boolean;
}

/** The fine guide's stop marks at `amount` (0..1) of the line. */
export function guideStops(small: boolean, amount: number): GuideStop[] {
  'worklet';
  const { left, right, y } = track(small);
  const out: GuideStop[] = [];
  for (let i = 0; i < STOPS.length; i++) {
    const s = STOPS[i];
    out.push({
      x: left + (right - left) * s,
      y,
      r: small ? 4.5 : 5.2,
      passed: s <= amount,
      hidden: i > 0 && Math.abs(s - amount) < 0.044,
    });
  }
  return out;
}

// ── Placement (mockup `loadDrawing`) ───────────────────────────────────────

export interface Placed extends Flight {
  /** How far the line and its guide have been revealed, 0..1. */
  reveal: number;
}

/**
 * The bird placed over the line at `amount`: it lifts from the splash pose
 * (scale 1.5 at 380, 353, the #94 mark) and settles above the line as the
 * guide is revealed. `exit` (0..1) carries it off with the departing page.
 */
export function placeFlight(ms: number, amount: number, small: boolean, still: boolean, exit = 0): Placed {
  'worklet';
  const p = flightAt(ms, small, still);
  const k = still || small ? 1 : ease((ms - 300) / 850);
  const base = small ? 254 : 356;
  const target =
    base + Math.min(amount, 2 / 3) * (small ? 431 : 260) + exit * (small ? 72 : 46) + (still ? 0 : 26 * Math.sin(1.78 * p.t - 0.4));
  return {
    ...p,
    x: p.x + (target - p.x) * k,
    y: p.y - (k * (small ? 34 : 27) + 50 * exit),
    reveal: k,
  };
}

// ── Coordinates and path text ──────────────────────────────────────────────

function r2(v: number): string {
  'worklet';
  return String(Math.round(v * 100) / 100);
}

/** A point in the bird's 200-unit frame, carried to the view box. */
export function mapPoint(p: Flight, u: number, v: number): [number, number] {
  'worklet';
  const c = Math.cos(p.pitch);
  const s = Math.sin(p.pitch);
  return [p.x + ((u - 100) * c - (v - 100) * s) * p.scale, p.y + ((u - 100) * s + (v - 100) * c) * p.scale];
}

/** The bill's tip, where the thread is held. */
export function billOf(p: Flight): [number, number] {
  'worklet';
  return mapPoint(p, 168, 78);
}

function at(p: Flight, u: number, v: number): string {
  'worklet';
  const m = mapPoint(p, u, v);
  return r2(m[0]) + ' ' + r2(m[1]);
}

function lerp(a: number, b: number, t: number): number {
  'worklet';
  return a + (b - a) * t;
}

/** A path in the bird's frame: alternating commands and point pairs, e.g. ['M', 1, 2, 'Q', 3, 4, 5, 6]. */
function shape(p: Flight, parts: readonly (string | number)[]): string {
  'worklet';
  let d = '';
  let i = 0;
  while (i < parts.length) {
    const part = parts[i];
    if (typeof part === 'string') {
      d += part;
      i++;
    } else {
      d += at(p, part, parts[i + 1] as number) + ' ';
      i += 2;
    }
  }
  return d;
}

// ── The bird (mockup `farWing`, `swallow`, `nearWing`) ─────────────────────

export interface SwallowPaths {
  /** Ink, back to front: far wing, body, near wing. */
  far: string;
  body: string;
  near: string;
  /** Paper cuts over each, with their opacity. */
  farCuts: string;
  farCutAlpha: number;
  bodyCuts: string;
  nearCuts: string;
  nearCutAlpha: number;
  /** The eye: a paper ring and an ink pupil, in the view box. */
  eye: { x: number; y: number; r: number };
  pupil: { x: number; y: number; r: number };
}

export function swallowPaths(p: Flight): SwallowPaths {
  'worklet';
  const t = p.phase;
  const tail = p.tail;

  // Far wing.
  const o = poseAt(OTHER_POSES, t);
  const [a, b, g, h, x, y, fp, fq, fr, fs, fm, fn, fj, fk] = o;
  const dx = fp - x;
  const dy = fq - y;
  const far = shape(p, ['M', 98, 99, 'C', a, b, g, h, x, y, 'Q', x + dx * 0.83 - 3, y + dy * 0.47, fp, fq, 'L', fp - 3, fq - 2, 'L', fr, fs, 'L', fr - 3, fs - 1, 'L', fm, fn, 'L', fj, fk, 'Z']);
  let farCuts = '';
  for (let i = 0; i < 3; i++) {
    const u = 0.12 + i * 0.35;
    const xx = x + dx * u;
    const yy = y + dy * u;
    const X = 111 + i * 6;
    const Y = 85 - 2 * i + 38 * Math.sin(t * PI);
    farCuts += shape(p, ['M', X, Y, 'Q', lerp(X, xx, 0.58) - 2, lerp(Y, yy, 0.58), xx, yy, 'Q', lerp(X, xx, 0.53) + 2, lerp(Y, yy, 0.5), X + 3, Y, 'Z']);
  }
  const farCutAlpha = 0.86 * unit((Math.abs(y - 99) - 12) / 41);

  // Body and forked tail.
  const upper = 106 + tail * 6;
  const lower = 143 + tail * 8;
  const body = shape(p, [
    'M', 23, upper, 'Q', 44, 112 + tail * 4, 66, 104, 'C', 75, 101, 81, 96, 86, 91, 'C', 102, 80, 122, 83, 135, 73,
    'C', 145, 65, 157, 66, 164, 73, 'L', 179, 76, 'L', 162, 82, 'C', 150, 89, 152, 109, 123, 116, 'C', 109, 120, 89, 113, 75, 118,
    'Q', 56, 124 + tail * 3, 26, lower, 'Q', 45, 123 + tail * 6, 55, 116, 'Q', 38, 115 + tail * 4, 23, upper, 'Z',
  ]);
  const bodyCuts = shape(p, [
    'M', 33, 138 + tail * 7, 'L', 72, 111, 'L', 68, 116, 'Z',
    'M', 36, 110 + tail * 5, 'L', 73, 107, 'L', 62, 112, 'Z',
    'M', 65, 107, 'L', 89, 97, 'L', 76, 105, 'Z',
    'M', 74, 109, 'L', 88, 102, 'L', 83, 107, 'Z',
    'M', 86, 112, 'Q', 123, 121, 145, 93, 'Q', 126, 124, 86, 112, 'Z',
    'M', 89, 108, 'Q', 110, 112, 125, 105, 'Q', 112, 114, 89, 108, 'Z',
    'M', 142, 86, 'Q', 150, 80, 161, 80, 'Q', 149, 83, 142, 86, 'Z',
  ]);
  const e = mapPoint(p, 154, 76);
  const q = mapPoint(p, 154.7, 75.4);

  // Near wing.
  const arr = poseAt(WING_POSES, t);
  const pts: [number, number][] = [];
  for (let i = 0; i < 6; i++) pts.push([arr[4 + i * 2], arr[5 + i * 2]]);
  const [na, nb, ng, nh, nx, ny] = arr;
  const flat = Math.sin(t * PI) ** 2;
  const nearParts: (string | number)[] = ['M', 119, 88, 'C', na, nb, ng, nh, nx, ny];
  for (let i = 1; i < 5; i++) {
    const [l, m] = pts[i - 1];
    const [pp, qq] = pts[i];
    const u = 0.25 - i * 0.017;
    const cutX = lerp(l, 99, u);
    const cutY = lerp(m, 96, u);
    nearParts.push('Q', lerp(l, cutX, 0.55), lerp(m, cutY, 0.51), cutX, cutY, 'Q', lerp(pp, cutX, 0.43), lerp(qq, cutY, 0.22), pp, qq);
  }
  const [fx, fy] = pts[4];
  nearParts.push('C', lerp(fx, 88, 0.33), lerp(fy, 101, 0.34), 80 + flat * 3, 92 + flat * 19, 90, 105, 'Q', 105, 97, 119, 88, 'Z');
  const near = shape(p, nearParts);
  let nearCuts = '';
  for (let i = 0; i < 5; i++) {
    const [pp, qq] = pts[i];
    const U = lerp(pp, 99, 0.1);
    const V = lerp(qq, 96, 0.1);
    const X = 108 - i * 6;
    const Y = 82 + i * 3 + flat * (18 - i * 1.7);
    const C = lerp((na + ng) * 0.5, (fx + 91) * 0.5, i * 0.23);
    const D = lerp((nb + nh) * 0.5, (fy + 101) * 0.5, i * 0.23);
    const ddx = X - U;
    const ddy = Y - V;
    const L = Math.hypot(ddx, ddy) || 1;
    const G = lerp(C, (X + U) * 0.5, 0.39);
    const H = lerp(D, (Y + V) * 0.5, 0.39);
    nearCuts += shape(p, ['M', U, V, 'Q', G + (ddy / L) * 1.9, H - (ddx / L) * 1.9, X, Y, 'Q', G - (ddy / L) * 1.8, H + (ddx / L) * 1.8, U, V, 'Z']);
  }
  // Short engraved feather cuts on the shoulder.
  for (let i = 0; i < 9; i++) {
    const n = i / 8;
    const xx = 82 + n * 30;
    const yy = 84 + 4 * n + (i % 3) * 2 + flat * (18 - 13 * n);
    const ang = 0.1 + i * 0.055 + flat * 1.24;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const loc = (lx: number, ly: number): [number, number] => {
      'worklet';
      return [xx + lx * c - ly * s, yy + lx * s + ly * c];
    };
    const p0 = loc(-1, 0);
    const c1 = loc(2, 2);
    const p1 = loc(4, 7);
    const c2 = loc(1, 5);
    nearCuts += shape(p, ['M', p0[0], p0[1], 'Q', c1[0], c1[1], p1[0], p1[1], 'Q', c2[0], c2[1], p0[0], p0[1], 'Z']);
  }
  const nearCutAlpha = 0.21 + 0.79 * unit((Math.abs(ny - 99) - 8) / 30);

  return {
    far,
    body,
    near,
    farCuts,
    farCutAlpha,
    bodyCuts,
    nearCuts,
    nearCutAlpha,
    eye: { x: e[0], y: e[1], r: 2.45 * p.scale },
    pupil: { x: q[0], y: q[1], r: 0.78 * p.scale },
  };
}

// ── The thread (mockup `thread`) ───────────────────────────────────────────

export interface ThreadPath {
  d: string;
  width: number;
  /** Where the loop sits on the line. */
  knot: number;
}

/**
 * The cord from the bill, down in a lagging curve, round its loop on the line
 * at `amount`, then back along the line to its start. While a stop holds, the
 * free segment still moves with the flight clock (wave and sag).
 */
export function threadPath(p: Placed, small: boolean, amount: number): ThreadPath {
  'worklet';
  const { left, right, y: Y, r: R } = track(small);
  const reveal = p.reveal;
  const K = lerp(left, right, amount);
  const x = K + R * 0.64;
  const y = Y + R * 0.48;
  const wave = Math.sin(p.t * 1.73);
  const sag = ease((p.phase - 0.09) / 0.32) * ease((0.88 - p.phase) / 0.34);
  const point = (u: number, v: number, tx: number, ty: number): string => {
    'worklet';
    const m = mapPoint(p, u, v);
    return r2(lerp(m[0], tx, reveal)) + ' ' + r2(lerp(m[1], ty, reveal));
  };
  const [bill, by] = billOf(p);
  const dist = Y - by;
  const d =
    'M' + r2(bill) + ' ' + r2(by) +
    'C' + point(189, 134, bill + 24 + 16 * wave, by + dist * (0.76 + 0.09 * wave + 0.21 * sag)) + ' ' +
    point(100, 122, x - R * 0.9, y - R * 2) + ' ' + point(107, 150, x, y) +
    'C' + point(113, 174, x + R * 0.66, y + R * 1.47) + ' ' + point(152, 144, x + R * 2.8, Y) + ' ' + point(122, 138, x + R * 0.98, Y) +
    'C' + point(104, 134, x - R * 0.14, Y) + ' ' + point(83, 166, lerp(left, x, 0.42), Y) + ' ' + point(54, 160, left, Y);
  return { d, width: lerp(5.4 * p.scale, small ? 3.9 : 4.8, reveal), knot: K };
}

// ── Stages and stops ───────────────────────────────────────────────────────

/** A loading step as the swallow hears it. Ready and error come from the session's status. */
export type FlightEvent = 'finding' | 'opening' | 'preparing' | 'ready' | 'error';

/** finding / opening / preparing / ready → stops 0 / 1 / 2 / 3. */
export function stopOf(stage: Exclude<FlightEvent, 'error'>): number {
  return stage === 'finding' ? 0 : stage === 'opening' ? 1 : stage === 'preparing' ? 2 : 3;
}

export interface FlightState {
  /** The load attempt this line belongs to. A retry starts a new one. */
  attempt: number;
  /** The latest confirmed stop, 0..3. */
  stop: number;
  /** This attempt failed; its line never completes. */
  failed: boolean;
  /**
   * S05: the reference the attempt loads (a chapter page's book and chapter).
   * Absent at launch, where the session itself guards supersession.
   */
  ref?: string;
}

export const FLIGHT_START: FlightState = { attempt: 0, stop: 0, failed: false };

/** A new attempt: the line starts again at its first stop. */
export function beginAttempt(attempt: number, ref?: string): FlightState {
  return ref === undefined ? { attempt, stop: 0, failed: false } : { attempt, stop: 0, failed: false, ref };
}

/**
 * The line's next state after a real loading step. A step from an older attempt
 * changes nothing; a newer attempt starts its line afresh. Within an attempt the
 * stop only moves forward (fast steps coalesce on the latest), and a failed
 * attempt holds where it stopped. Never driven by a clock.
 *
 * S05: a step names the reference it loads. A step for the current attempt but
 * another reference is stale and changes nothing, so a late answer for an
 * earlier chapter can never move a new chapter's loop. Launch and chapter share
 * these skip, interrupt and ready rules.
 */
export function flightStage(prev: FlightState, attempt: number, event: FlightEvent, ref?: string): FlightState {
  if (attempt < prev.attempt) return prev;
  if (attempt === prev.attempt && (ref ?? '') !== (prev.ref ?? '')) return prev;
  const base = attempt > prev.attempt ? beginAttempt(attempt, ref) : prev;
  if (base.failed) return base;
  if (event === 'error') return { ...base, failed: true };
  const stop = Math.max(base.stop, stopOf(event));
  return stop === base.stop && base === prev ? prev : { ...base, stop };
}

/** The line's target amount for a state: never complete while failed. */
export function amountOf(state: FlightState): number {
  const stop = state.failed ? Math.min(state.stop, 2) : state.stop;
  return STOPS[stop] ?? 0;
}

// ── The launch hand-off (mockup `completeWait`, `finishDrawing`) ───────────

/** Only a wait this long, already on screen, finishes its line as the reading arrives. */
export const HANDOFF_AFTER_MS = 1050;

export interface HandOffConditions {
  /** The flight clock now, and when the attempt that resolved began: the wait is measured per attempt. */
  clockMs: number;
  attemptStartMs: number;
  reduced: boolean;
  artwork: boolean;
  /** Read is the visible tab. */
  active: boolean;
  /** The app is in the foreground. */
  foreground: boolean;
  /** The attempt whose load resolved, and the attempt the line was drawn for. They must match. */
  resolvedAttempt: number;
  drawnAttempt: number;
}

/** How long the current attempt's flight has been on screen (the clock runs only while it is shown). */
export function attemptVisibleMs(clockMs: number, attemptStartMs: number): number {
  return Math.max(0, clockMs - attemptStartMs);
}

/** Whether the departing drawing plays. Never a reason to wait: the reading is already mounted. */
export function handsOff(c: HandOffConditions): boolean {
  return (
    attemptVisibleMs(c.clockMs, c.attemptStartMs) >= HANDOFF_AFTER_MS &&
    !c.reduced &&
    c.artwork &&
    c.active &&
    c.foreground &&
    c.resolvedAttempt === c.drawnAttempt
  );
}

/**
 * The departing drawing at `t` (0..1) of the incoming Slide. The line runs on
 * from where it was to the end within the first 58 % of the Slide, and the
 * bird rises away with it. The page leaves on a cubic ease out (`shift`), so
 * the reading beneath, live from the start, is half shown within ~150 ms
 * (fix round 3b; the preview's page used the symmetric ease).
 */
export function departureAt(t: number, startAmount: number): { amount: number; exit: number; shift: number } {
  'worklet';
  const e = ease(t / 0.58);
  return { amount: lerp(startAmount, 1, e), exit: e, shift: easeOut(t) };
}

// ── Layout (mockup `#loadingArt`, `#loadStatus`) ───────────────────────────

/** The launch drawing's widest size in points (mockup `min(100%, 370px)`). */
export const LAUNCH_MAX_W = 370;
/** Where the status line starts under the drawing, as a share of its height (mockup margin-top −46 px on 345). */
export const STATUS_AT = 615 / VIEW_H;

export interface LaunchBox {
  width: number;
  height: number;
  /** The drawing's top: centred in the page, the same for the flight and its departing image. */
  top: number;
  left: number;
  /** The status line's top. */
  status: number;
}

/** Where the launch drawing sits in a page of this size. Only finite, nonnegative values. */
export function launchBox(pageWidth: number, pageHeight: number): LaunchBox {
  const pw = Number.isFinite(pageWidth) && pageWidth > 0 ? pageWidth : 0;
  const ph = Number.isFinite(pageHeight) && pageHeight > 0 ? pageHeight : 0;
  const width = Math.min(pw, LAUNCH_MAX_W);
  const height = (width * VIEW_H) / VIEW_W;
  const top = Math.max(0, (ph - height) / 2);
  return { width, height, top, left: (pw - width) / 2, status: top + height * STATUS_AT };
}

// ── A chapter load (S05, mockup Chapter load) ──────────────────────────────

/** The chapter drawing is the top 760 × 458 of the view box (mockup `.chapter #loadingArt`). */
export const CHAPTER_VIEW_H = 458;
/** Nothing is drawn or said for this long, so a quick answer bypasses the art (mockup `drawWait`). */
export const CHAPTER_SHOW_MS = 150;
/** With the drawing, the words wait this long; without it, or under reduced motion, CHAPTER_SHOW_MS. */
export const CHAPTER_SPEAK_MS = 400;
/** The chapter's own lines (mockup `stageLabels[1]`): finding, opening, preparing. */
export const CHAPTER_STATUS: readonly string[] = ['Finding the chapter…', 'Opening the text…', 'Preparing the page…'];

/** The chapter line for a state: the current stop only, so a skipped step is never shown or spoken. */
export function chapterStatus(state: FlightState): string {
  return CHAPTER_STATUS[Math.min(state.stop, CHAPTER_STATUS.length - 1)];
}

/**
 * The chapter drawing fades in over 310 ms once shown (mockup `loadDrawing`
 * `globalAlpha`); the clock starts at CHAPTER_SHOW_MS when it appears. Still: at once.
 */
export function chapterReveal(clockMs: number, still: boolean): number {
  'worklet';
  return still ? 1 : ease((clockMs - CHAPTER_SHOW_MS) / 310);
}

/** The chapter drawing's widest size in points, as the launch's (mockup `min(100%, 370px)`). */
export function chapterArt(pageWidth: number): { width: number; height: number; statusLift: number } {
  const pw = Number.isFinite(pageWidth) && pageWidth > 0 ? pageWidth : 0;
  const width = Math.min(pw, LAUNCH_MAX_W);
  // The status line tucks 14 px under the crop at 370 wide (mockup `.chapter #loadStatus`).
  return { width, height: (width * CHAPTER_VIEW_H) / VIEW_W, statusLift: (14 * width) / LAUNCH_MAX_W };
}

export interface ChapterAttempt<R> {
  /** This attempt's number (the page's request counter) and the reference it loads. */
  attempt: number;
  ref: string;
  /** Whether this attempt is still the page's current one (not superseded, not unmounted). */
  current: () => boolean;
  /** The page's existing request: resolveChapter for this book and chapter. */
  resolve: () => Promise<R>;
  /** The result really answers this reference (its chapter, with verses). */
  valid: (result: R) => boolean;
  /** One real step for the loop. Callers fold it with flightStage. */
  step: (attempt: number, ref: string, event: FlightEvent) => void;
  /** The page's existing commits. Called only while current. */
  ready: (result: R) => void;
  failed: (error: unknown) => void;
}

/**
 * One chapter request and its real steps: finding as the reference changes,
 * opening as the request is made, preparing for a current validated result,
 * then ready at the page's own commit. A superseded or unmounted attempt says
 * and commits nothing. No timer, no extra await and no wait: the result is
 * committed in the same turn it arrives.
 */
export function loadChapterAttempt<R>(a: ChapterAttempt<R>): Promise<void> {
  a.step(a.attempt, a.ref, 'finding');
  let pending: Promise<R>;
  try {
    a.step(a.attempt, a.ref, 'opening');
    pending = a.resolve();
  } catch (e) {
    pending = Promise.reject(e);
  }
  return pending.then(
    (result) => {
      if (!a.current()) return;
      if (a.valid(result)) a.step(a.attempt, a.ref, 'preparing');
      a.step(a.attempt, a.ref, 'ready');
      a.ready(result);
    },
    (e: unknown) => {
      if (!a.current()) return;
      a.step(a.attempt, a.ref, 'error');
      a.failed(e);
    },
  );
}

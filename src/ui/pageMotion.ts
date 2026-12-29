// Page motion, pure (docs/plans/page-transitions S01). No React Native imports,
// so the suite can load it. The geometry functions are worklets: the pane and
// seam styles in ./PageSlide.tsx call them on the UI thread every frame.
//
import type { SettingsNav, SettingsPage } from '../state/navigation';
import { tokens, type LightPalette } from './tokens';

// One Slide moves two whole pages together (mockup `geometry(0)`): the outgoing
// page leaves by one width while the incoming one arrives beside it, both on the
// same eased position, under a fixed ribbon. Only the pair moves; a direct jump
// from Read to Library never shows Memory or Pray on the way.

/** The ribbon's order, which decides a slide's direction. */
export const TAB_ORDER = ['read', 'memory', 'pray', 'library'] as const;

/** An accepted change of page: from one key to another, `sign` 1 forward and -1 back. */
export interface Slide {
  from: string;
  to: string;
  sign: 1 | -1;
  width: number;
}

/**
 * The slide for a committed change of key, or null when the change should
 * simply land: the same key (a reselect), the first layout (no previous key),
 * a width not yet measured or invalid, a key outside the order, or reduced motion.
 */
export function slide(
  from: string | null | undefined,
  to: string,
  order: readonly string[],
  width: number,
  reduce: boolean,
): Slide | null {
  if (reduce) return null;
  if (from === null || from === undefined || from === to) return null;
  if (!Number.isFinite(width) || width <= 0) return null;
  const a = order.indexOf(from);
  const b = order.indexOf(to);
  if (a < 0 || b < 0) return null;
  return { from, to, sign: b > a ? 1 : -1, width };
}

/** Clamped to 0..1. */
export function unit(t: number): number {
  'worklet';
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/** Cosine ease in and out, as the mockup's `ease`: no overshoot, symmetric, so ease(1 - t) = 1 - ease(t). */
export function ease(t: number): number {
  'worklet';
  return (1 - Math.cos(unit(t) * Math.PI)) / 2;
}

/** Cubic ease out, the mockup's `out`: the contact thread draws quickly, then settles. */
export function easeOut(t: number): number {
  'worklet';
  const r = 1 - unit(t);
  return 1 - r * r * r;
}

/**
 * A page's x at linear progress t. The outgoing page sits at -sign × width ×
 * eased progress; the incoming page is always one width beside it, on the side
 * it arrives from.
 */
export function offset(role: 'out' | 'in', sign: number, width: number, t: number): number {
  'worklet';
  const out = -sign * width * ease(t);
  return role === 'out' ? out : out + sign * width;
}

/** The x of the boundary between the two pages: the incoming page's leading edge. */
export function seamAt(sign: number, width: number, t: number): number {
  'worklet';
  return sign > 0 ? offset('in', sign, width, t) : offset('out', sign, width, t);
}

/** The woven border's peak width in points, reached halfway (mockup `14*a**.6`). */
export const SEAM_PEAK: number = tokens.passage.seamPeak;

/** The woven border's width at t: nothing at either end, 14 pt at the centre. */
export function seamWidth(t: number): number {
  'worklet';
  const a = Math.sin(ease(t) * Math.PI);
  return a < 0.006 ? 0 : SEAM_PEAK * Math.pow(a, 0.6);
}

/** The centre x of tab `index` of `count` across a ribbon `width` wide, padded `left` and `right`. */
export function tabCentre(index: number, count: number, width: number, left: number, right: number): number {
  'worklet';
  return left + ((width - left - right) * (index + 0.5)) / count;
}

const RIBBON_ALPHA: number = tokens.passage.ribbon.alpha;

/**
 * The thread drawn along the ribbon's top during a tab slide (mockup `frame`):
 * it leaves the old tab's centre and reaches the new one's, strongest halfway
 * and gone at both ends. `from` and `to` are x positions.
 */
export function ribbonThread(from: number, to: number, t: number): { start: number; end: number; alpha: number } {
  'worklet';
  const k = unit(t);
  return { start: from, end: from + (to - from) * ease(k), alpha: RIBBON_ALPHA * Math.sin(k * Math.PI) };
}

/**
 * The ribbon thread's curve in a box `base` wide: a quadratic whose ends sit
 * on the ribbon's top edge and whose middle rises `dip` points. A quadratic's
 * middle reaches only half its control point's offset, so the control sits at
 * twice the dip. `y` grows downward; the ends are at `edge`.
 */
export function ribbonCurve(base: number, dip: number, top = 1) {
  const edge = top + 2 * dip;
  return { d: `M0 ${edge}Q${base / 2} ${top} ${base} ${edge}`, edge, control: top, height: edge };
}

/** A quadratic's point at t, for one coordinate. */
export function quadAt(p0: number, p1: number, p2: number, t: number): number {
  const u = 1 - t;
  return u * u * p0 + 2 * u * t * p1 + t * t * p2;
}

/** Maximum length of the contact thread under a pressed target, in points. */
export const CONTACT_MAX: number = tokens.passage.contact.max;

/** The contact thread's length under a target `width` wide: inside it by 7 pt each side, at most 45 pt. */
export function contactLength(width: number): number {
  return Math.max(0, Math.min(width - 2 * tokens.passage.contact.inset, CONTACT_MAX));
}

/**
 * What the UI thread knows of a viewport's run: indexes into the order (-1
 * when nothing is sliding), the page at rest, the run's generation and the
 * progress it starts from. The phase value runs from gen + start to gen + 1.
 */
export interface RunShape {
  from: number;
  to: number;
  sign: number;
  settled: number;
  gen: number;
  start: number;
}

/**
 * A run's linear progress from the shared phase. A phase still on an older
 * generation reads as the run's own start, so a run written a frame before its
 * phase shows its first frame, never a jump (a reversal starts part-way).
 */
export function progressAt(phase: number, r: RunShape): number {
  'worklet';
  const t = unit(phase - r.gen);
  return t < r.start ? r.start : t;
}

/**
 * Page `me`'s x: the outgoing and incoming pages of a run on the shared
 * position, the page at rest at 0, and every other page one width away, laid
 * out but off the viewport (a skipped tab never shows).
 */
export function placeAt(me: number, r: RunShape, width: number, t: number): number {
  'worklet';
  if (r.from >= 0 && me === r.from) return offset('out', r.sign, width, t);
  if (r.from >= 0 && me === r.to) return offset('in', r.sign, width, t);
  if (me === r.settled) return 0;
  return width;
}

/**
 * seal-flow S04 carry-in 1 — a pair of pages kept mounted and hidden at rest by
 * a plain style (Read's passage and journal, `restStyle` opacity 0): every page
 * at rest sits at the origin, so the pose any page was mounted with is the
 * right one for it whenever it is the page shown. A commit that re-applies a
 * pane's mount-time animated style (seen on the device under a stalled UI
 * thread) can no longer move the shown page off the viewport; only a running
 * pair is placed by the shared position.
 */
export function restingPlaceAt(me: number, r: RunShape, width: number, t: number): number {
  'worklet';
  return r.from < 0 ? 0 : placeAt(me, r, width, t);
}

/**
 * seal-flow S04 carry-in 1 — whether pane `id` of a kept pair is drawn (not
 * hidden by its rest style). `key` is the committed page, `previous` the page
 * shown before this commit's layout effects (the outgoing page stays drawn in
 * the commit that changes the key, before its pair exists), `pair` the running
 * pair (`from>to`, '' at rest) and `started` the pair whose frames have begun.
 * With `holdIncoming` (pages resting at the origin), a page arriving from
 * hidden is drawn only once its pair's frames have begun, so it can never be
 * drawn at its resting origin over the page it replaces; the outgoing page
 * stays drawn meanwhile.
 */
export function paneDrawn(
  id: string,
  o: { key: string; previous: string | null; pair: string; started: string; holdIncoming: boolean },
): boolean {
  if (o.pair !== '') {
    const [from, to] = o.pair.split('>');
    if (id === from) return true;
    if (id === to) return !o.holdIncoming || o.started === o.pair;
  }
  return id === o.key || id === o.previous;
}

/**
 * The bookkeeping of one sliding viewport, apart from the animation itself
 * (PageSlide drives the frames). Each accepted key change gets a new
 * generation; a completion from an older one is ignored. A change back to the
 * page just left, mid-slide, reverses from where the pages are, so nothing
 * jumps; any other interruption first settles the running pair, then slides
 * from the page that was arriving.
 */
export interface SlideRun {
  slide: Slide;
  gen: number;
  /** Linear progress the run starts at: 0, or where a reversed run picks up. */
  start: number;
}

export interface SlideTracker {
  /** The key now owning the viewport. */
  readonly key: string;
  /** The running pair, if any. */
  readonly run: SlideRun | null;
  /**
   * A committed key change. `progress` is the running pair's linear progress
   * now (0..1). Returns the new run, or null when the change simply lands.
   */
  change(to: string, width: number, reduce: boolean, progress: number): SlideRun | null;
  /** A run's completion. True only for the current generation's run. */
  done(gen: number): boolean;
  /** Stop any running pair where it ends (background, resize, reduction, unmount). */
  settle(): void;
}

export function slideTracker(initial: string, order: readonly string[]): SlideTracker {
  let key = initial;
  let run: SlideRun | null = null;
  let gen = 0;
  return {
    get key() {
      return key;
    },
    get run() {
      return run;
    },
    change(to, width, reduce, progress) {
      if (to === key) return null;
      const prior = run;
      const from = key;
      key = to;
      const next = slide(from, to, order, width, reduce);
      gen += 1;
      if (!next) {
        run = null;
        return null;
      }
      const reversing = prior !== null && prior.slide.from === to && prior.slide.to === from;
      run = { slide: next, gen, start: reversing ? 1 - unit(progress) : 0 };
      return run;
    },
    done(g) {
      if (!run || run.gen !== g) return false;
      run = null;
      return true;
    },
    settle() {
      run = null;
      gen += 1;
    },
  };
}

/**
 * One live setting read from a platform source (the OS reduce-motion flag),
 * shared by every subscriber through a single listener. The first read is a
 * promise; an event that arrives before it resolves wins, so a late, stale
 * answer can never re-enable motion. The listener is removed with the last
 * subscriber; the last known value is kept and re-read on the next.
 */
export interface LiveSource {
  read(): Promise<boolean>;
  listen(fn: (value: boolean) => void): { remove(): void };
}

export interface LiveSetting {
  get(): boolean | null;
  subscribe(fn: () => void): () => void;
  /** Subscribers now attached (for tests). */
  readonly listeners: number;
}

export function liveSetting(source: LiveSource): LiveSetting {
  let value: boolean | null = null;
  let seq = 0;
  let sub: { remove(): void } | null = null;
  const fns = new Set<() => void>();
  const set = (v: boolean) => {
    if (value === v) return;
    value = v;
    for (const fn of [...fns]) fn();
  };
  return {
    get: () => value,
    get listeners() {
      return fns.size;
    },
    subscribe(fn) {
      fns.add(fn);
      if (!sub) {
        sub = source.listen((v) => {
          seq += 1;
          set(v);
        });
        const asked = ++seq;
        source.read().then(
          (v) => {
            if (asked === seq && sub) set(v);
          },
          () => undefined,
        );
      }
      return () => {
        fns.delete(fn);
        if (fns.size === 0 && sub) {
          sub.remove();
          sub = null;
          seq += 1;
        }
      };
    },
  };
}

/**
 * How long the Library's offscreen mount must still wait (S01 recheck D): 0
 * once `quiet` ms have passed since the last touch, else the remainder. Every
 * touch restarts the wait, so the mount never lands while the reader is tapping.
 */
export function warmWait(now: number, lastTouch: number, quiet: number): number {
  const since = now - lastTouch;
  return since >= quiet ? 0 : quiet - Math.max(0, since);
}

// ── S02: stacks of pages (Library and Pray) ─────────────────────────────
//
// A stack page moves with the same 570 ms pair as a tab: a push or a
// replacement goes forward (the new page arrives from the right), a pop or a
// reselect back to the root goes back. Only the identity and depth of the top
// page count: an anchor or a data refresh is never a move.

/** What a stack page is, for motion: its route key and id (navigation.ts Frame). */
export interface FrameLike {
  key: string;
  id?: string;
}

/** A page's stable identity: route key and id, never its anchor. */
export function frameIdentity(f: FrameLike): string {
  return `${f.key}:${f.id ?? ''}`;
}

/** The top of a stack: its depth and the top page's identity. */
export interface StackTop {
  depth: number;
  identity: string;
}

export function stackTop(frames: readonly FrameLike[]): StackTop | null {
  const top = frames[frames.length - 1];
  return top ? { depth: frames.length, identity: frameIdentity(top) } : null;
}

export interface FrameMove {
  kind: 'push' | 'replace' | 'pop';
  sign: 1 | -1;
}

/**
 * The move between two committed stacks, or null when the change simply lands:
 * not `active` (the stack's tab hidden, just shown, or an outer slide running),
 * no previous stack, or the same top page.
 */
export function frameMove(prev: StackTop | null, next: StackTop | null, active: boolean): FrameMove | null {
  if (!active || !prev || !next) return null;
  if (next.depth > prev.depth) return { kind: 'push', sign: 1 };
  if (next.depth < prev.depth) return { kind: 'pop', sign: -1 };
  if (next.identity !== prev.identity) return { kind: 'replace', sign: 1 };
  return null;
}

/**
 * Where each stack page lives. Every depth has two lanes; a new page at a
 * depth takes the other lane from the last page there, so a page leaving
 * (its image sliding out in its own lane, already untouchable and unspoken)
 * never shares a lane with the live page that replaced it. Each page gets a
 * serial, which is how the run names it. A depth emptied by a pop keeps its
 * lane until the next page arrives there. Pure: the same stack gives the same
 * places, so a repeated or dropped render changes nothing.
 */
export interface StackSlot {
  identity: string | null;
  serial: number;
  lane: 0 | 1;
}

export interface StackPlaces {
  slots: readonly StackSlot[];
  next: number;
}

export const NO_PLACES: StackPlaces = { slots: [], next: 1 };

export function stackPlaces(prev: StackPlaces, frames: readonly FrameLike[]): StackPlaces {
  const slots: StackSlot[] = [];
  let next = prev.next;
  let changed = false;
  const n = Math.max(prev.slots.length, frames.length);
  for (let i = 0; i < n; i++) {
    const old = prev.slots[i];
    const f = frames[i];
    const identity = f ? frameIdentity(f) : null;
    if (old && old.identity === identity) {
      slots.push(old);
      continue;
    }
    changed = true;
    if (identity === null) slots.push({ identity: null, serial: 0, lane: old ? old.lane : 0 });
    else slots.push({ identity, serial: next++, lane: old ? ((old.lane ^ 1) as 0 | 1) : 0 });
  }
  return changed ? { slots, next } : prev;
}

/** The serial of the page on top of `depth` pages, or -1. */
export function topSerial(places: StackPlaces, depth: number): number {
  const slot = places.slots[depth - 1];
  return slot && slot.identity !== null ? slot.serial : -1;
}

/**
 * Frames a leaving page's image may wait for its run to be written, at most
 * (S02 review L2: a busy JS thread on a replace). It waits only while the run
 * is exactly as it was when the image began; any write decides at once.
 */
export const GHOST_WAIT = 30;

/** Whether two runs are the same write (the image's wait ends on any other). */
export function sameRun(a: RunShape, b: RunShape): boolean {
  'worklet';
  return a.gen === b.gen && a.from === b.from && a.to === b.to && a.settled === b.settled && a.start === b.start;
}

/**
 * One frame of a leaving page's image (the inert exit layer). While the run
 * names it as the outgoing page it slides out on the shared position. Until
 * the run is written (`unchanged`: still the run it began under) it holds
 * where it was drawn, up to GHOST_WAIT frames. Any other run, a settle or a
 * cancel ends it at once, so no residual image stays over the live page.
 */
export function ghostAt(
  me: number,
  r: RunShape,
  width: number,
  t: number,
  seen: boolean,
  waited: number,
  unchanged = false,
): { x: number; done: boolean; seen: boolean } {
  'worklet';
  if (r.from === me) return { x: offset('out', r.sign, width, t), done: t >= 1, seen: true };
  if (!seen && unchanged && waited < GHOST_WAIT && (r.settled === me || r.to === me)) return { x: placeAt(me, r, width, t), done: false, seen };
  return { x: 2 * width, done: true, seen };
}

/**
 * Whether the reader is typing (S02 device X1 / review M1): the keyboard is
 * up, or a text field that is still mounted holds focus. A field that has
 * gone (its page closed) never counts, whatever RN's focus record still says.
 */
export function typingNow(keyboardUp: boolean, focused: { isConnected?: boolean } | null | undefined): boolean {
  return keyboardUp || (focused != null && focused.isConnected === true);
}

/** The keyboard's shown state from show/hide events, shared by every subscriber. */
export interface KeyboardSource {
  listen(event: 'keyboardDidShow' | 'keyboardDidHide', fn: () => void): { remove(): void };
}

export interface KeyboardState {
  get(): boolean;
  subscribe(fn: () => void): () => void;
}

export function keyboardState(source: KeyboardSource): KeyboardState {
  let up = false;
  const fns = new Set<() => void>();
  let subs: { remove(): void }[] = [];
  const set = (v: boolean) => {
    if (v === up) return;
    up = v;
    for (const fn of [...fns]) fn();
  };
  return {
    get: () => up,
    subscribe(fn) {
      fns.add(fn);
      if (subs.length === 0) subs = [source.listen('keyboardDidShow', () => set(true)), source.listen('keyboardDidHide', () => set(false))];
      return () => {
        fns.delete(fn);
        if (fns.size === 0) {
          for (const s of subs) s.remove();
          subs = [];
          up = false; // unknown until the next event; a mounted focused field still counts (typingNow)
        }
      };
    },
  };
}

// ── S02: the section rule ────────────────────────────────────────────────

/** A measured target along a row: its x, optional y, and width. */
export interface Span {
  x: number;
  y?: number;
  width: number;
}

/** Whether measured spans have wrapped onto more than one row (any two finite y values differ by > 4 pt). */
export function spansWrapped(spans: readonly (Span | undefined)[]): boolean {
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const s of spans) {
    if (s && s.y !== undefined && Number.isFinite(s.y)) {
      if (s.y < minY) minY = s.y;
      if (s.y > maxY) maxY = s.y;
    }
  }
  return minY <= maxY && maxY - minY > 4;
}

/** The selected target's span, or null until it has been measured or when the row has wrapped (the static line shows then). */
export function ruleTarget(spans: readonly (Span | undefined)[], selected: number): Span | null {
  if (spansWrapped(spans)) return null;
  const s = spans[selected];
  return s && Number.isFinite(s.x) && Number.isFinite(s.width) && s.width > 0 ? s : null;
}

/** The rule between two spans at linear progress t, on the page's own ease. */
export function ruleAt(from: Span, to: Span, t: number): Span {
  'worklet';
  const k = ease(t);
  return { x: from.x + (to.x - from.x) * k, width: from.width + (to.width - from.width) * k };
}

/** What a stack host knows at a committed change. */
export interface StackConditions {
  /** The stack's tab is on screen now, and was before this change (not just shown). */
  active: boolean;
  wasActive: boolean;
  /** An outer slide is running: one movement at a time. */
  blocked: boolean;
  /** Reduced motion, or the app in the background. */
  reduce: boolean;
  /** A text field is focused: its page never leaves as an image. */
  typing: boolean;
  /** The measured viewport width. */
  width: number;
}

/**
 * The slide for a committed stack change, by page serial, or null when it
 * lands at once. A page that leaves (a pop or a replacement) slides out only
 * as an inert image, so a page that may not leave as one (`exitable` false:
 * an editor) makes the whole change land.
 */
export function stackChange<F extends FrameLike>(
  prevPlaces: StackPlaces,
  prevFrames: readonly F[],
  places: StackPlaces,
  frames: readonly F[],
  c: StackConditions,
  exitable: (f: F) => boolean,
): { from: number; to: number; sign: 1 | -1; kind: FrameMove['kind'] } | null {
  const from = topSerial(prevPlaces, prevFrames.length);
  const to = topSerial(places, frames.length);
  if (from === to || from < 0 || to < 0) return null;
  if (c.reduce || c.blocked || !Number.isFinite(c.width) || c.width <= 0) return null;
  const move = frameMove(stackTop(prevFrames), stackTop(frames), c.active && c.wasActive);
  if (!move) return null;
  if (move.kind !== 'push') {
    const leaving = prevFrames[prevFrames.length - 1];
    if (c.typing || leaving === undefined || !exitable(leaving)) return null;
  }
  return { from, to, sign: move.sign, kind: move.kind };
}

// ── S03: pages replaced in one window (Settings and Memory) ─────────────────
//
// Settings and the Memory tab show one page at a time. A change of page is a
// keyed replacement in a stable viewport: the new page is live from the first
// frame, the old one is gone from React at once and only its image slides out,
// on the same 570 ms pair as a tab. Direction comes from the page's depth:
// Settings index 0, a destination 1; Memory home 0, Browse 1, a card 2, its
// preview 3. Anything inside a page (a filter, a timer, its content, a
// confirmation) keeps its key and never moves. The picker and the focused or
// early review are no page here: a change to or from them lands at once.

/** A page for motion: its presentation key and depth, or depth null when it takes no part (lands). */
export interface PageAt {
  key: string;
  depth: number | null;
}

/**
 * The direction of a committed change of page: 1 forward, -1 back, or null
 * when it simply lands (no previous page, the same key, or a page that takes
 * no part). `back` forces the back direction for a return the depth can't show.
 */
export function pageDirection(prev: PageAt | null | undefined, next: PageAt | null | undefined, back = false): 1 | -1 | null {
  if (!prev || !next || prev.key === next.key) return null;
  if (prev.depth === null || next.depth === null) return null;
  if (back) return -1;
  if (next.depth > prev.depth) return 1;
  if (next.depth < prev.depth) return -1;
  return 1;
}

/** What a page host knows at a committed change. */
export interface PageConditions {
  /** The host is on screen now, and was before this change (not just shown). */
  active: boolean;
  wasActive: boolean;
  /** An outer slide (a tab, or the Settings window) is running: one movement at a time. */
  blocked: boolean;
  /** Reduced motion, or the app in the background. */
  reduce: boolean;
  /** The keyboard is up or a mounted field is focused. */
  typing: boolean;
  /** The page being left may leave as an inert image (no private body, no draft). */
  leaves: boolean;
  /** The measured viewport width. */
  width: number;
}

/** The sign of the slide for a committed change of page, or null when it lands at once. */
export function pageChange(prev: PageAt | null | undefined, next: PageAt | null | undefined, c: PageConditions, back = false): 1 | -1 | null {
  const sign = pageDirection(prev, next, back);
  if (sign === null) return null;
  if (!c.active || !c.wasActive || c.blocked || c.reduce || c.typing || !c.leaves) return null;
  if (!Number.isFinite(c.width) || c.width <= 0) return null;
  return sign;
}

/**
 * A swapped page's x (S03 device fix 2). Until the UI thread has the run that
 * names this page (the layout effect's write can arrive a frame after the
 * native mount), the page sits where its change puts it: at rest when the
 * change lands (`born` 0), so the window is never empty for a frame, or one
 * width out on the side it arrives from (`born` ±1), behind the leaving image.
 */
export function swapPlaceAt(me: number, r: RunShape, width: number, t: number, born: number): number {
  'worklet';
  const known = r.settled === me || r.to === me || r.from === me;
  if (!known) return born === 0 ? 0 : born * width;
  return placeAt(me, r, width, t);
}

/** The lane a swapped page lives in: alternate lanes, so the leaving image never shares the live page's. */
export function swapLane(serial: number): 0 | 1 {
  return (serial % 2) as 0 | 1;
}

/**
 * The name of a reading light's palette, by its values (review L6: never by
 * object identity, so a copied or derived palette still reads as its light).
 */
export function paletteName(p: LightPalette): string | null {
  for (const [name, v] of Object.entries(tokens.light.palette)) {
    if (v.paper === p.paper && v.ink === p.ink && v.accent === p.accent) return name;
  }
  return null;
}

/** Settings: the index at depth 0, any destination at 1. */
export function settingsPageAt(nav: Pick<SettingsNav, 'page'>): PageAt {
  return nav.page ? { key: nav.page, depth: 1 } : { key: 'index', depth: 0 };
}

/**
 * Settings pages whose body is private: a key or passphrase field, the erase
 * hold, the reader's diagnostics. They never leave as an image: Back from one lands at once.
 */
export const PRIVATE_SETTINGS: readonly SettingsPage[] = ['translation', 'backup', 'reset', 'support'];

/** Whether the Settings page now showing may leave as an inert image: open, no draft or confirmation, and not private. */
export function settingsLeaves(nav: SettingsNav): boolean {
  return nav.open && !nav.dirty && nav.confirm === null && (nav.page === null || !PRIVATE_SETTINGS.includes(nav.page));
}

/**
 * Whether the Settings window slides away on close (the reverse of its
 * entrance): only an ordinary close from the index, the app in front, motion
 * on. A close from a page (a discarded draft), reduced motion or a restore
 * goes at once, so no private page is ever drawn after it is left.
 */
export function windowDeparts(last: SettingsNav, c: { reduce: boolean; background: boolean; restoring: boolean }): boolean {
  return last.page === null && !last.dirty && last.confirm === null && !c.reduce && !c.background && !c.restoring;
}

/** The part of React Native's BackHandler the exit guard uses (injected, so this stays pure). */
export interface BackSource {
  addEventListener(type: 'hardwareBackPress', handler: () => boolean): { remove(): void };
}

export interface ExitBackGuard {
  /** Swallow hardware Back from now on (one listener at most, re-added so it is the newest and runs first). */
  hold(): void;
  /** Stop swallowing. Safe to call when not held. */
  release(): void;
  readonly held: boolean;
}

/**
 * S03 device FAIL B4: while the Settings window leaves (Android's exit, from
 * the close until its bookkeeping runs), hardware Back does nothing; it must
 * not reach the screen beneath. Held only for that departure.
 */
export function exitBackGuard(source: BackSource): ExitBackGuard {
  let sub: { remove(): void } | null = null;
  const release = () => {
    sub?.remove();
    sub = null;
  };
  return {
    hold() {
      release();
      sub = source.addEventListener('hardwareBackPress', () => true);
    },
    release,
    get held() {
      return sub !== null;
    },
  };
}

/** Memory's screens: home 0, Browse 1 (any filter), a card 2, its preview 3; the picker and reviews take no part. */
export function memoryPageAt(screen: { kind: string; id?: number }): PageAt {
  switch (screen.kind) {
    case 'home':
      return { key: 'home', depth: 0 };
    case 'browse':
      return { key: 'browse', depth: 1 };
    case 'passage':
      return { key: `passage:${screen.id ?? ''}`, depth: 2 };
    case 'preview':
      return { key: `preview:${screen.id ?? ''}`, depth: 3 };
    default:
      return { key: screen.kind, depth: null };
  }
}

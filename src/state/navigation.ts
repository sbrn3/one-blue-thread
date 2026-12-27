import { logicalToday, msUntilNextDay } from '../log/time';

// interface-audit S10 — the edition's routes, as a pure reducer (mockup
// `pane`/`push`/`home`/`back`/`sheet`/`changeTab`). Read, Memory, Pray and
// Library each keep their own stack while another shows. Over them sit at most one
// contextual sheet and the focused review. Frames hold ids and keys only,
// never snapshots: each render re-reads its source. EditionRoot owns the
// state; Memory's own pages (Browse, a card, the picker) stay inside Memory
// and get hardware Back before this reducer does.

export type Tab = 'read' | 'memory' | 'pray' | 'library';
/**
 * The Library's pages (S13): a book, search, reading history, a chapter (a
 * sealed day or one browsed), the dictionary, an article, a book's
 * introductions and the study sources. They share the Library's one stack.
 * Pray's pages: `prayers` (id 'all' | 'past') and `prayer` (id 'new' or a
 * prayer point's id). tapestry-art S13: `tapestry` is one enlarged piece of
 * My tapestries, by its detail key (`book:panel`, src/tapestry/collection.ts).
 */
export type RouteKey =
  | Tab
  | 'book'
  | 'search'
  | 'history'
  | 'chapter'
  | 'dictionary'
  | 'article'
  | 'intro'
  | 'sources'
  | 'prayers'
  | 'prayer'
  | 'tapestry';

export interface Frame {
  key: RouteKey;
  /** What the page shows, by id (a book id). */
  id?: string;
  /** The scroll anchor key the page was left at, restored on return. */
  anchor?: string;
  /**
   * S13 fix: an enlarged piece opened from another tab (the Read journal).
   * Back from it returns to that tab as it was and gives the Library back
   * the stack and caller it had before; ids and keys only, like every frame.
   */
  from?: { tab: Tab; library: Frame[]; caller: Tab | null };
}

/** The one contextual sheet: a recorded chapter, by its seal's local_date. */
export interface ContextSheet {
  key: 'chapter';
  id: string;
  /** Focus key of the control that opened it. */
  caller: string;
}

/**
 * tapestry-art S13 — a one-shot request for the Library to show its
 * Tapestries section (and, with `piece`, the row of the piece enlarged over
 * it). `seq` moves on each request; one from an older generation is stale.
 */
export interface SectionRequest {
  section: 'tapestries';
  seq: number;
  generation: number;
  piece: string | null;
}

export interface NavState {
  tab: Tab;
  stacks: Record<Tab, Frame[]>;
  /** The tab each tab was entered from; Back at a root returns there. */
  callers: Record<Tab, Tab | null>;
  sheet: ContextSheet | null;
  /** The focused review over Memory: no ribbon, nothing behind it reachable. */
  review: { caller: Tab } | null;
  /** A draft that a route change would lose. */
  dirty: boolean;
  /** A dirty exit was asked for and is waiting on the reader. */
  confirm: 'discard' | null;
  /**
   * S12: the draft sits in a sheet its owner closes (the note sheet over
   * Read), so Discard closes only that sheet and pops no route.
   */
  overlay: boolean;
  /** The tab a dirty draft held back: Discard goes there. */
  held: Tab | null;
  /** S13: My tapestries asked for while a draft was dirty: Discard carries it out. */
  heldTapestries: { piece: string | null } | null;
  /** S13: the Library's pending section request, delivered once by EditionRoot. */
  section: SectionRequest | null;
  /**
   * Where screen-reader focus goes after this transition: 'heading' for a new
   * page, 'pane:<tab>' for a tab, or the focus key of the control to return to.
   */
  focus: string | null;
  /** The logical day (4 AM boundary) the routes belong to. */
  day: string;
  /** Bumped by a day change: work started before it never routes. */
  generation: number;
  /**
   * S15: a restore replaced the data under the live stores. Nothing routes, and
   * Back is held, until a clean reload rebuilds them.
   */
  locked: boolean;
}

export type NavAction =
  | { type: 'tab'; tab: Tab }
  | { type: 'push'; frame: Frame; generation: number }
  /** Swaps the top page, such as a chapter for the next one, so Back skips it. */
  | { type: 'replace'; frame: Frame; generation: number }
  | { type: 'sheet'; sheet: Omit<ContextSheet, 'caller'>; caller: string; generation: number }
  | { type: 'dismiss' }
  | { type: 'review'; open: boolean }
  | { type: 'anchor'; anchor: string }
  | { type: 'dirty'; dirty: boolean; overlay?: boolean }
  | { type: 'discard' }
  | { type: 'stay' }
  | { type: 'day'; day: string }
  | { type: 'restored' }
  | { type: 'back' }
  /** S13: My tapestries, from the journal or the Library: its section, or one piece enlarged. */
  | { type: 'tapestries'; piece?: string | null; generation: number };

const root = (tab: Tab): Frame[] => [{ key: tab }];

export function initialNav(day: string): NavState {
  return {
    tab: 'read',
    stacks: { read: root('read'), memory: root('memory'), pray: root('pray'), library: root('library') },
    callers: { read: null, memory: null, pray: null, library: null },
    sheet: null,
    review: null,
    dirty: false,
    confirm: null,
    overlay: false,
    held: null,
    heldTapestries: null,
    section: null,
    focus: null,
    day,
    generation: 0,
    locked: false,
  };
}

/**
 * S14 fix: a stack with every `from` marker dropped. An enlarged piece's way
 * back to the journal holds only while the reader stays in the Library: once
 * they leave it, Back follows the Library's own rules (and a saved stack never
 * nests another).
 */
function settled(stack: Frame[]): Frame[] {
  if (!stack.some((f) => f.from)) return stack;
  return stack.map((f) => {
    if (!f.from) return f;
    const { from: _from, ...rest } = f;
    return rest;
  });
}

/**
 * The Library's stack (and caller) once the reader leaves it by a tab: with
 * an enlarged piece from another tab on top, the stack it had before that
 * enlarge; otherwise its own stack with any `from` marker dropped.
 */
function leaveLibrary(s: NavState): { stack: Frame[]; caller: Tab | null } {
  const stack = s.stacks.library;
  const top = stack[stack.length - 1];
  if (top?.from && top.from.tab !== 'library') {
    const saved = settled(top.from.library);
    return { stack: saved.length > 0 ? saved : root('library'), caller: top.from.caller };
  }
  return { stack: settled(stack), caller: s.callers.library };
}

function withStack(s: NavState, stack: Frame[]): NavState {
  return { ...s, stacks: { ...s.stacks, [s.tab]: stack } };
}

/**
 * Hardware or on-screen Back. A dirty draft asks first. Then the review
 * closes, then the contextual sheet, then the top page pops, then the tab
 * returns to its caller. At Read's root with no caller it is not handled, and
 * the system takes it.
 */
export function onBack(s: NavState): { state: NavState; handled: boolean } {
  if (s.locked) return { state: s, handled: true };
  if (s.dirty) return { state: { ...s, confirm: 'discard', held: null, heldTapestries: null }, handled: true };
  return pop(s);
}

function pop(s: NavState): { state: NavState; handled: boolean } {
  if (s.review) return { state: { ...s, review: null, focus: `${s.review.caller}:review` }, handled: true };
  if (s.sheet) return { state: { ...s, sheet: null, focus: s.sheet.caller }, handled: true };
  const stack = s.stacks[s.tab];
  if (stack.length > 1) {
    const top = stack[stack.length - 1];
    const below = stack[stack.length - 2];
    if (top.from && s.tab === 'library' && top.from.tab !== 'library') {
      // A piece the journal enlarged: Back goes where the reader came from, not to the list.
      const from = top.from;
      return {
        state: {
          ...s,
          tab: from.tab,
          stacks: { ...s.stacks, library: from.library.length > 0 ? from.library : root('library') },
          callers: { ...s.callers, library: from.caller },
          focus: `pane:${from.tab}`,
        },
        handled: true,
      };
    }
    return {
      state: { ...withStack(s, stack.slice(0, -1)), focus: below.anchor ?? (top.id ? `${top.key}:${top.id}` : 'heading') },
      handled: true,
    };
  }
  const caller = s.callers[s.tab];
  if (caller && caller !== s.tab) {
    return {
      state: { ...s, callers: { ...s.callers, [s.tab]: null }, tab: caller, focus: `pane:${caller}` },
      handled: true,
    };
  }
  return { state: s, handled: false };
}

export function reduceRoute(s: NavState, a: NavAction): NavState {
  if (s.locked) return s;
  switch (a.type) {
    case 'tab': {
      if (s.review) return s; // the focused review has no ribbon
      if (a.tab === s.tab) {
        // The selected tab again: back to its root (mockup `home`).
        if (s.dirty) return { ...s, confirm: 'discard', held: a.tab };
        return { ...withStack(s, root(a.tab)), sheet: null, focus: `pane:${a.tab}` };
      }
      if (s.dirty) return { ...s, confirm: 'discard', held: a.tab };
      // Leaving the Library forgets an enlarged piece's way back to the journal.
      // S14 re-review L3: left from that very piece, the Library also gets back
      // the stack and caller it had before the journal asked (exec.md: enlarging
      // preserves the existing Library stacks), as Back from the piece does.
      const left = s.tab === 'library' ? leaveLibrary(s) : null;
      return {
        ...s,
        tab: a.tab,
        stacks: left ? { ...s.stacks, library: left.stack } : s.stacks,
        sheet: null,
        callers: { ...s.callers, ...(left ? { library: left.caller } : null), [a.tab]: s.tab },
        focus: `pane:${a.tab}`,
      };
    }
    case 'push':
      if (a.generation !== s.generation || s.dirty) return s;
      return { ...withStack(s, [...s.stacks[s.tab], a.frame]), sheet: null, focus: 'heading' };
    case 'replace': {
      const stack = s.stacks[s.tab];
      if (a.generation !== s.generation || s.dirty || stack.length < 2) return s;
      return { ...withStack(s, [...stack.slice(0, -1), a.frame]), sheet: null, focus: 'heading' };
    }
    case 'sheet':
      if (a.generation !== s.generation || s.dirty) return s;
      return { ...s, sheet: { ...a.sheet, caller: a.caller }, focus: 'heading' };
    case 'dismiss':
      if (!s.sheet || s.dirty) return s;
      return { ...s, sheet: null, focus: s.sheet.caller };
    case 'review':
      if (a.open) return s.review ? s : { ...s, review: { caller: s.tab }, focus: 'heading' };
      return s.review ? { ...s, review: null, focus: `${s.review.caller}:review` } : s;
    case 'anchor': {
      const stack = s.stacks[s.tab];
      const top = stack[stack.length - 1];
      if (top.anchor === a.anchor) return s;
      return withStack(s, [...stack.slice(0, -1), { ...top, anchor: a.anchor }]);
    }
    case 'dirty': {
      const overlay = a.dirty && a.overlay === true;
      if (s.dirty === a.dirty && s.overlay === overlay) return s;
      return a.dirty
        ? { ...s, dirty: true, overlay }
        : { ...s, dirty: false, overlay: false, confirm: null, held: null, heldTapestries: null };
    }
    case 'discard': {
      const clean: NavState = { ...s, dirty: false, confirm: null, overlay: false, held: null, heldTapestries: null };
      if (s.heldTapestries) {
        // As a held tab: Pray's form goes with its draft; the request then runs as asked.
        const stack = s.stacks[s.tab];
        const form = !s.overlay && s.tab === 'pray' && stack.length > 1 && stack[stack.length - 1].key === 'prayer';
        const base = form ? withStack(clean, stack.slice(0, -1)) : clean;
        return reduceRoute(base, { type: 'tapestries', piece: s.heldTapestries.piece, generation: s.generation });
      }
      if (s.held) {
        // A page's draft (Pray's form) goes with its page before the tab moves,
        // so the tab is never left showing a form whose draft was thrown away.
        // Only that form: no other tab's page is ever popped by a held discard.
        const stack = s.stacks[s.tab];
        const form = !s.overlay && s.tab === 'pray' && stack.length > 1 && stack[stack.length - 1].key === 'prayer';
        const base = form ? withStack(clean, stack.slice(0, -1)) : clean;
        return reduceRoute(base, { type: 'tab', tab: s.held });
      }
      return s.overlay ? clean : pop(clean).state;
    }
    case 'stay':
      return s.confirm === null ? s : { ...s, confirm: null, held: null, heldTapestries: null };
    case 'day':
      // Reported by the foreground and the 4 AM timer alike: the second is a no-op.
      if (a.day === s.day) return s;
      // A new generation, so nothing started on the old day can route. Pages,
      // the sheet and any dirty draft stay: they hold ids, not the day.
      // S13: a section request not yet delivered is discarded with the old day.
      return { ...s, day: a.day, generation: s.generation + 1, section: null };
    case 'restored':
      return { ...s, locked: true, sheet: null, review: null, dirty: false, confirm: null, overlay: false, held: null, heldTapestries: null, section: null, focus: null };
    case 'back':
      return onBack(s).state;
    case 'tapestries': {
      if (a.generation !== s.generation || s.review) return s;
      const piece = typeof a.piece === 'string' && a.piece.length > 0 ? a.piece : null;
      if (s.dirty) return { ...s, confirm: 'discard', held: null, heldTapestries: { piece } };
      // The Library's root keeps its frame (and anchor); pages over it give way
      // to the section, and an enlarged piece is a page of its own.
      const rootFrame = s.stacks.library[0] ?? { key: 'library' };
      // A piece asked for from another tab (the journal's cloth) remembers where Back returns.
      const from = s.tab !== 'library' ? { tab: s.tab, library: settled(s.stacks.library), caller: s.callers.library } : undefined;
      const pieceFrame: Frame = from ? { key: 'tapestry', id: piece ?? undefined, from } : { key: 'tapestry', id: piece ?? undefined };
      const stack: Frame[] = piece ? [rootFrame, pieceFrame] : [rootFrame];
      return {
        ...s,
        tab: 'library',
        stacks: { ...s.stacks, library: stack },
        sheet: null,
        callers: s.tab === 'library' ? s.callers : { ...s.callers, library: s.tab },
        section: { section: 'tapestries', seq: (s.section?.seq ?? 0) + 1, generation: s.generation, piece },
        focus: piece ? 'heading' : 'pane:library',
      };
    }
  }
}

/**
 * memory-reminders S02 — the next step toward a tab a tapped notification
 * asked for. EditionRoot holds that one target and asks again after each step:
 * - `drop`: a restore locked the routes; nothing routes.
 * - `settings`: Settings is showing; ask it to close and wait until it has gone
 *   (it refuses while a page holds an unsaved entry).
 * - `review`: the focused review is open over another tab; leave it as its own
 *   exit does (the reducer ignores `tab` while a review is open).
 * - `done`: already there. A second `tab` press would reset the tab, so none.
 * - `tab`: select it. A dirty draft makes the reducer ask before leaving.
 */
export type RouteStep = 'drop' | 'settings' | 'review' | 'done' | 'tab';

export function routeStep(s: NavState, target: Tab, settingsShown: boolean): RouteStep {
  if (s.locked) return 'drop';
  if (settingsShown) return 'settings';
  if (s.tab === target) return 'done';
  if (s.review) return 'review';
  return 'tab';
}

// interface-audit S15 — Settings: a short grouped index and one page at a
// time, inside the gear's one modal (src/knot/Knot.tsx). The index rows that
// hand off to the reader's appearance sheets are not pages.

export const SETTINGS_PAGES = [
  'reminder',
  'translation',
  'length',
  // seal-flow S01: Hold or Two taps, under Reading after Sitting length.
  'sealGesture',
  'memory',
  'backup',
  'reset',
  'updates',
  'sources',
  'origin',
  'support',
] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];

export interface SettingsNav {
  open: boolean;
  /** The page showing, or null for the index. */
  page: SettingsPage | null;
  /** The page holds a draft that leaving would lose. */
  dirty: boolean;
  /** A dirty Back or Close waiting on Keep editing or Discard. */
  confirm: 'back' | 'close' | null;
  /** 'heading' for a new page, or `settings:<page>`: the index row to return to. */
  focus: string | null;
}

export type SettingsAction =
  | { type: 'show'; page?: SettingsPage }
  | { type: 'open'; page: SettingsPage }
  | { type: 'back' }
  | { type: 'close' }
  | { type: 'dirty'; dirty: boolean }
  | { type: 'discard' }
  | { type: 'stay' }
  /** The page committed a change that rebuilds the services (a translation): back to its row. */
  | { type: 'changed' };

export const closedSettings: SettingsNav = { open: false, page: null, dirty: false, confirm: null, focus: null };

export function reduceSettings(s: SettingsNav, a: SettingsAction): SettingsNav {
  switch (a.type) {
    case 'show':
      return { open: true, page: typeof a.page === 'string' ? a.page : null, dirty: false, confirm: null, focus: 'heading' };
    case 'open':
      if (!s.open || s.dirty) return s;
      return { ...s, page: a.page, focus: 'heading' };
    case 'back':
      if (!s.open) return s;
      if (s.dirty) return { ...s, confirm: 'back' };
      if (s.page) return { ...s, page: null, focus: `settings:${s.page}` };
      return closedSettings;
    case 'close':
      if (!s.open) return s;
      if (s.dirty) return { ...s, confirm: 'close' };
      return closedSettings;
    case 'dirty':
      if (s.dirty === a.dirty) return s;
      return a.dirty ? { ...s, dirty: true } : { ...s, dirty: false, confirm: null };
    case 'discard': {
      if (!s.confirm) return s;
      if (s.confirm === 'close') return closedSettings;
      return reduceSettings({ ...s, dirty: false, confirm: null }, { type: 'back' });
    }
    case 'stay':
      return s.confirm ? { ...s, confirm: null } : s;
    case 'changed':
      if (!s.page) return s;
      return { ...s, page: null, dirty: false, confirm: null, focus: `settings:${s.page}` };
  }
}

/** Cards due now, exactly as Memory's overview counts them. */
export function dueTotal(counts: { new: number; learning: number; review: number }): number {
  return counts.new + counts.learning + counts.review;
}

/**
 * The Memory tab's badge: the due count once reviews are ready, else nothing.
 * Never a zero, and never a number Memory itself would not show.
 */
export function dueBadge(
  status: 'pending' | 'ready' | 'failed',
  counts: { new: number; learning: number; review: number },
): number | undefined {
  if (status !== 'ready') return undefined;
  const n = dueTotal(counts);
  return n > 0 ? n : undefined;
}

/**
 * Notices the logical day changing (foreground, a live 4 AM transition) and
 * runs `onChange` once per new day, however many callers check.
 */
export function createDayWatch(
  initial: string,
  onChange: (day: string, previous: string) => void,
  today: () => string = logicalToday,
) {
  let current = initial;
  return {
    get day() {
      return current;
    },
    check(): string | null {
      const next = today();
      if (next === current) return null;
      const previous = current;
      current = next;
      onChange(next, previous);
      return next;
    },
  };
}

/** The day watch's longest wait between looks (a clock or zone change shows within it). */
export const DAY_POLL_MS = 60_000;
/** How far past the 4 AM boundary the watch looks, so the clock has certainly crossed it. */
export const DAY_BOUNDARY_SLACK_MS = 250;

/** How long the day watch waits before it looks again: just past the next 4 AM boundary, never longer than `poll`. */
export function nextDayCheckMs(now: number, poll = DAY_POLL_MS, timeZone?: string): number {
  return Math.min(poll, msUntilNextDay(now, timeZone) + DAY_BOUNDARY_SLACK_MS);
}

export interface DayCheckTimers {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  timeZone?: string;
}

/**
 * S14 item 4: runs `check` at the 4 AM boundary itself (and at least every
 * DAY_POLL_MS), so whatever is keyed to the logical day (Read, a stale verse
 * offer) moves on when the day does, not up to a minute later. One timer at
 * a time; `rearm` restarts it from now (the app back in the foreground,
 * where a timer may have slept).
 */
export function scheduleDayChecks(
  check: () => void,
  timers: DayCheckTimers = {
    now: Date.now,
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  },
): { rearm: () => void; stop: () => void } {
  let handle: unknown = null;
  let stopped = false;
  const arm = () => {
    if (handle !== null) timers.clearTimeout(handle);
    handle = null;
    if (stopped) return;
    handle = timers.setTimeout(() => {
      handle = null;
      check();
      arm();
    }, nextDayCheckMs(timers.now(), DAY_POLL_MS, timers.timeZone));
  };
  arm();
  return {
    rearm: arm,
    stop: () => {
      stopped = true;
      if (handle !== null) timers.clearTimeout(handle);
      handle = null;
    },
  };
}

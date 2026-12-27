// seal-flow S03 — the seal's two pages inside Read (plates C01–C07, D07–D09).
//
// A fresh seal moves Read from its passage to the reading's journal with the
// shipped paired page slide; Back (or Read again) slides back. The save, the
// two pages, the cloth's reveal and the verse offer can finish out of order,
// so this pure model names the live attempt and ignores anything stale:
//
// - `live` is the reading on screen: database, logical day and readingId. A
//   change of any of them starts over on the passage (a new token).
// - `token` is the visit: every accepted page change and every invalidation
//   bumps it, even when the same tab comes back, so a slide's completion or a
//   seal's result from an earlier visit changes nothing.
// - `attempt` is a seal in flight, captured before its await. Only a matching
//   `ok` (same token, same reading) opens a fresh journal; an already-sealed
//   result or a refusal leaves the passage as it is.
//
// No view state is persisted: a restart opens on the passage, which shows the
// settled sealed row (D07) on a sealed day.

import type { WeaveEvent } from '../log/tapestry';
import { awayFor, daysAway, project, weaveOf, type Canon, type JournalTarget } from '../tapestry/history';
import type { ResolvedDetail } from '../tapestry/details';
import type { WeaveSnapshot } from '../tapestry/scene';

/**
 * The cloth as it stood before the seal, for the journal to hold while it
 * slides in (C02–C04). Captured at `begin`, before the seal's await, from the
 * warm pre-seal read: so it is there on the slide's first frame. `details`
 * are the earlier seals' chosen details on the panel (absent: not known yet).
 */
export interface HeldPrior {
  readonly weave: WeaveSnapshot;
  readonly details?: readonly ResolvedDetail[];
  /** The one held image of these bands at the journal's cloth slot (src/ui/art/heldCloth.ts), when built. */
  readonly imageKey?: string;
}

export type SealView = 'passage' | 'entering' | 'journal' | 'returning';
/** Where Back lands on the passage: its sealed row (D07) or its opening (D08, Read again). */
export type ReturnIntent = 'sealed' | 'opening';

export interface SealLive {
  readonly dbId: number;
  readonly day: string;
  readonly readingId: string;
}

export interface SealPageState {
  readonly view: SealView;
  readonly token: number;
  readonly live: SealLive;
  /** A seal in flight: the visit and reading captured before its await. */
  readonly attempt: { readonly token: number; readonly live: SealLive; readonly prior: HeldPrior | null } | null;
  /** The seal this journal visit was opened by, or null for a reopen from the sealed row. */
  readonly fresh: SealLive | null;
  /** The fresh seal's new band still has to grow, once the journal is visible. */
  readonly revealPending: boolean;
  /** The fresh seal's one-shot verse offer is still allowed (S04 decides when it shows). */
  readonly offerPending: boolean;
  readonly returnTo: ReturnIntent | null;
  /** The fresh seal's prior bands, captured before its await (null: none was warm). */
  readonly prior: HeldPrior | null;
}

export type SealOutcome = 'ok' | 'already' | 'refused';

export type SealPageEvent =
  /** The reading on screen, after any database, day or reading change. */
  | { readonly type: 'live'; readonly live: SealLive }
  /** A seal is about to be awaited, with the prior bands known before it (if warm). */
  | { readonly type: 'begin'; readonly prior?: HeldPrior | null }
  | { readonly type: 'result'; readonly token: number; readonly live: SealLive; readonly outcome: SealOutcome }
  /** The pages came to rest (the slide ended, or it landed at once) for this visit. */
  | { readonly type: 'settled'; readonly token: number }
  /** The sealed row's journal link (D07): the journal again, with no reveal. */
  | { readonly type: 'open' }
  /** The journal's Back, hardware Back, Read again or a Read reselect. */
  | { readonly type: 'back'; readonly to?: ReturnIntent }
  /** Tab loss, a competing sheet, the background or reduced motion: the slide lands, the offer goes. */
  | { readonly type: 'interrupt' }
  /** The fresh seal's reveal finished (or was settled) for this seal. */
  | { readonly type: 'revealed'; readonly seal: SealLive }
  | { readonly type: 'offerConsumed' };

export function sameLive(a: SealLive | null, b: SealLive | null): boolean {
  return a !== null && b !== null && a.dbId === b.dbId && a.day === b.day && a.readingId === b.readingId;
}

export function initialSealPage(live: SealLive, token = 0): SealPageState {
  return { view: 'passage', token, live, attempt: null, fresh: null, revealPending: false, offerPending: false, returnTo: null, prior: null };
}

export function reduceSealPage(s: SealPageState, e: SealPageEvent): SealPageState {
  switch (e.type) {
    case 'live':
      return sameLive(s.live, e.live) ? s : initialSealPage(e.live, s.token + 1);
    case 'begin':
      // One seal at a time, and only from the passage.
      if (s.attempt !== null || s.view !== 'passage') return s;
      return { ...s, token: s.token + 1, attempt: { token: s.token + 1, live: s.live, prior: e.prior ?? null } };
    case 'result': {
      if (s.attempt === null || s.attempt.token !== e.token) return s; // a late or repeated result
      const current = s.token === e.token && sameLive(s.attempt.live, e.live) && sameLive(s.live, e.live);
      if (!current || e.outcome !== 'ok' || s.view !== 'passage') return { ...s, attempt: null };
      return {
        ...s,
        view: 'entering',
        token: s.token + 1,
        attempt: null,
        fresh: e.live,
        revealPending: true,
        offerPending: true,
        returnTo: null,
        // The same transition that starts the slide hands the journal its held bands.
        prior: s.attempt.prior,
      };
    }
    case 'settled':
      if (e.token !== s.token) return s;
      if (s.view === 'entering') return { ...s, view: 'journal' };
      if (s.view === 'returning') return { ...s, view: 'passage' };
      return s;
    case 'open':
      if (s.view !== 'passage' || s.attempt !== null) return s;
      return { ...s, view: 'entering', token: s.token + 1, fresh: null, revealPending: false, offerPending: false, returnTo: null };
    case 'back':
      if (s.view !== 'journal' && s.view !== 'entering') return s;
      return { ...s, view: 'returning', token: s.token + 1, revealPending: false, offerPending: false, returnTo: e.to ?? 'sealed' };
    case 'interrupt': {
      const view = s.view === 'entering' ? 'journal' : s.view === 'returning' ? 'passage' : s.view;
      return { ...s, view, token: s.token + 1, offerPending: false };
    }
    case 'revealed':
      return s.revealPending && sameLive(s.fresh, e.seal) ? { ...s, revealPending: false } : s;
    case 'offerConsumed':
      return s.offerPending ? { ...s, offerPending: false } : s;
  }
}

/** The page the slide shows: the destination owns input and focus from the first frame. */
export function sealPageKey(s: SealPageState): 'passage' | 'journal' {
  return s.view === 'entering' || s.view === 'journal' ? 'journal' : 'passage';
}

export const SEAL_PAGES = ['passage', 'journal'] as const;

/**
 * The passage's seal row keeps the moment of the seal ("Reading sealed" under
 * the finished thread, C01) while a seal is in flight and while its journal
 * slides in, so the outgoing page never changes height under the slide.
 */
export function sealRowFrozen(s: SealPageState): boolean {
  return s.attempt !== null || (s.view === 'entering' && s.fresh !== null);
}

/** The journal is on screen and at rest. */
export function journalVisible(s: SealPageState, active: boolean): boolean {
  return active && s.view === 'journal';
}

/**
 * The fresh seal's cloth holds its previously committed bands: from the seal
 * until its reveal starts on a visible journal (C01–C05). Never for a reopen.
 */
/**
 * Whether Read keeps the journal page mounted: from a seal's `begin` (under the
 * frozen row, before the await, so its native views are made while the seal
 * commits), and once sealed while it shows, slides back, or was kept for this reading.
 */
export function mountsJournal(s: SealPageState, sealed: boolean, kept: boolean): boolean {
  if (s.attempt !== null) return true;
  return sealed && (sealPageKey(s) === 'journal' || s.view === 'returning' || kept);
}

export function holdsPriorBands(s: SealPageState): boolean {
  return s.fresh !== null && s.revealPending && (s.view === 'entering' || s.view === 'journal');
}

/**
 * The book's cloth as it stood just before the journal's seal (read-only):
 * every earlier seal, with the open tail of days away up to the seal's own
 * day, exactly as the open cloth showed it before S02. The journal holds these
 * bands while it slides in, and the reveal weaves only this seal's verses
 * over them (replay.ts stepWeave with `before`), so a part sitting's first
 * part and the linen of days away stay where they were. Null when the day has
 * no seal of this passage (the journal itself is then missing).
 */
/**
 * The book's cloth before a seal not made yet (read before `session.seal`):
 * every seal so far, with the open tail of days away up to `day`. The cold
 * fallback when no warm prior is ready; it has no details.
 */
export function coverageBefore(events: readonly WeaveEvent[], book: string, day: string, canon: Canon): WeaveSnapshot {
  const history = project(events, canon);
  const b = history.books.get(book);
  if (!b) return { book, chapterTotal: canon.chapterTotal(book), chapters: [] };
  return weaveOf(b, canon, awayFor(b, history, daysAway(events, day)));
}

export function priorCoverage(events: readonly WeaveEvent[], target: JournalTarget, canon: Canon): WeaveSnapshot | null {
  let seal: WeaveEvent | null = null;
  for (const e of events) {
    if (e.local_date === target.day && e.book === target.book && e.chapter === target.chapter && (!seal || e.id > seal.id)) seal = e;
  }
  if (!seal) return null;
  const sealId = seal.id;
  const before = events.filter((e) => e.id < sealId);
  const history = project(before, canon);
  const book = history.books.get(target.book);
  if (!book) return { book: target.book, chapterTotal: canon.chapterTotal(target.book), chapters: [] };
  return weaveOf(book, canon, awayFor(book, history, daysAway(before, target.day)));
}

// ── seal-flow S04: the one verse offer and the daily close ─────────────────

/**
 * What the fresh seal's one-shot verse offer (D01) does now: wait, consume it
 * unshown, or show it (after `delayMs`). Pure; DismissalZone feeds it each render.
 */
export type OfferDecision =
  | { readonly kind: 'wait' }
  | { readonly kind: 'consume'; readonly reason: 'stale' | 'exit' | 'conflict' | 'no-art' | 'failed' | 'no-match' }
  | { readonly kind: 'show'; readonly delayMs: number };

export interface OfferInputs {
  /** A fresh seal's offer, armed after its committed result and not consumed yet (page.offerPending). */
  readonly armed: boolean;
  /** The offer's generation is the live one (database, day, reading, Read on screen). */
  readonly sameGeneration: boolean;
  /** The page model's view; `active`: Read is the tab on screen. */
  readonly view: SealView;
  readonly active: boolean;
  /** Another sheet, What's new or a draft over Read. */
  readonly competing: boolean;
  readonly artwork: boolean;
  /** The journal snapshot and the seal's pick state: loading (null), ready, or failed. */
  readonly journal: 'loading' | 'ready' | 'failed';
  readonly pick: 'loading' | 'ready' | 'failed';
  /** Lawful, eligible choices for this sitting. */
  readonly choices: number;
  /** The book has a woven hanging (no reveal runs without one). */
  readonly woven: boolean;
  readonly reduced: boolean;
  /**
   * This seal's own reveal ended (finished, stopped or cancelled). Only the seal's
   * reveal sets it: a replay's completion never does.
   */
  readonly sealRevealEnded: boolean;
  /** The cloth is being woven now (the seal's reveal or a replay, running or paused): the offer never covers it. */
  readonly replaying: boolean;
  /** Under reduced motion: the finished cloth is on screen (true), can't be (false), not yet (null). */
  readonly drawn: boolean | null;
}

/** Under reduced motion, how long the finished cloth shows before the offer covers it (sealHandoff FINISHED_CLOTH_MS). */
export const OFFER_AFTER_DRAWN_MS = 1000;

export function offerDecision(o: OfferInputs): OfferDecision {
  if (!o.armed) return { kind: 'wait' };
  if (!o.sameGeneration) return { kind: 'consume', reason: 'stale' };
  // Leaving the journal (Back, another tab, the passage again) spends it.
  if (!o.active || o.view === 'returning' || o.view === 'passage') return { kind: 'consume', reason: 'exit' };
  if (o.competing) return { kind: 'consume', reason: 'conflict' };
  if (!o.artwork) return { kind: 'consume', reason: 'no-art' };
  if (o.journal === 'failed' || o.pick === 'failed') return { kind: 'consume', reason: 'failed' };
  // Still sliding in, or its facts still loading.
  if (o.view === 'entering' || o.journal === 'loading' || o.pick === 'loading') return { kind: 'wait' };
  // A replay (or a paused reveal) on the loom: wait until the cloth is at rest again.
  if (o.replaying) return { kind: 'wait' };
  if (o.choices === 0) return { kind: 'consume', reason: 'no-match' };
  if (!o.woven) return { kind: 'show', delayMs: 0 };
  if (o.reduced) {
    if (o.drawn === null) return { kind: 'wait' };
    return { kind: 'show', delayMs: o.drawn ? OFFER_AFTER_DRAWN_MS : 0 };
  }
  return o.sealRevealEnded ? { kind: 'show', delayMs: 0 } : { kind: 'wait' };
}

export type JournalRow = 'headnote' | 'tapestries' | 'learn' | 'due' | 'readAgain' | 'memory';

/**
 * The journal's rows under the cloth, in order (D02, D11, E13, E14). An ordinary
 * day: the headnote when it can be written, My tapestries when artwork is on,
 * the Memory link only for a positive due count, then Read again, last. A
 * book-ending day keeps its own close as it was (save-merge): the rows with
 * Learn a passage and the terminal Go to Memory.
 */
export function journalRows(o: {
  bookEnd: boolean;
  canWriteHeadnote: boolean;
  tapestries: boolean;
  artwork: boolean;
  dueCount: number | undefined;
  terminalReady: boolean;
  memory: boolean;
}): JournalRow[] {
  if (o.bookEnd) {
    const rows: JournalRow[] = [];
    if (o.tapestries) rows.push('tapestries');
    if (o.canWriteHeadnote) rows.push('headnote');
    rows.push('learn', 'readAgain');
    if (o.terminalReady && o.memory) rows.push('memory');
    return rows;
  }
  const rows: JournalRow[] = [];
  if (o.canWriteHeadnote) rows.push('headnote');
  if (o.tapestries && o.artwork) rows.push('tapestries');
  if (o.memory && o.dueCount !== undefined && Number.isFinite(o.dueCount) && o.dueCount > 0) rows.push('due');
  rows.push('readAgain');
  return rows;
}

/** "1 card due", "3 cards due" (D11). */
export function dueLine(count: number): string {
  return `${count} ${count === 1 ? 'card' : 'cards'} due`;
}

/**
 * Whether the journal shows its end state (the replay control, "3 of 5 chapters
 * woven", the verse invitation): once this seal's reveal has begun (C05–C07), and
 * at once when none will run. Under reduced motion a fresh seal has no reveal, so
 * it waits until its finished cloth has been drawn (artwork off or no hanging: at once).
 */
export function sealEndState(o: { revealBegun: boolean; reduced: boolean; fresh: boolean; woven: boolean; clothDrawn: boolean }): boolean {
  if (!o.revealBegun) return false;
  if (o.reduced && o.fresh && o.woven) return o.clothDrawn;
  return true;
}

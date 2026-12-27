import type { SqlDb } from './db';
import type { Log } from './log';
import type { EventType } from './types';
import { bundledChapterCount, bundledVerseIds } from '../text';
import {
  catalogueEntry,
  eligibleVerseIds,
  remainingPanelSubjects,
  resolveChoicePlacement,
} from '../tapestry/choices';
import type { ResolvedDetail } from '../tapestry/details';
import { awayFor, daysAway, isLogicalDay, project, weaveOf, type Canon } from '../tapestry/history';
import type { Reservation } from '../tapestry/placement';
import { holdDetails, panelOf, type HeldDetail, type Scene, type WeaveSnapshot } from '../tapestry/scene';
import { wovenCloth } from '../tapestry/clothCache';

/** The facts of one seal the tapestry is rebuilt from: nothing else from the row. */
export interface WeaveEvent {
  id: number;
  ts: number;
  tz_offset: number;
  local_date: string;
  book: string | null;
  chapter: number | null;
  sitting: number | null;
  verse_first: number | null;
  verse_last: number | null;
}

/** Either a seal or a tapestry_pick in global id order (tapestry-art S09). */
export interface WeaveStreamEvent extends WeaveEvent {
  type: EventType | string;
}

/** What the caller believed the latest global seal and generation were when picking. */
export interface ExpectedSeal {
  id: number;
  localDate: string;
  book: string;
  chapter: number;
  sitting: number | null;
  range: { first: number; last: number } | null;
  /** Optional session/DB generation token, compared synchronously inside db.tx. */
  generation?: string;
}

export type SavePickFailure =
  | 'stale-seal'
  | 'stale-pick'
  | 'stale-generation'
  | 'stale-preview'
  | 'ineligible'
  | 'unplaceable'
  | 'day-changed'
  | 'write-mismatch'
  | 'failed';

export type SavePickResult =
  | { ok: true; status: 'saved' | 'removed' | 'noop'; pickId: number | null; verse: number | null; previewKey: string | null }
  | { ok: false; reason: SavePickFailure; message: string };

export interface SavePickOptions {
  /** Authoritative canon (defaults to bundled WEB). */
  canon?: Canon;
  /** Live session/DB generation getter (called synchronously inside db.tx). */
  liveGeneration?: () => string;
  /** Pre-choice scene builder (defaults to the cached tapestryCloth, wovenCloth). */
  buildScene?: (weave: WeaveSnapshot, chapter: number) => Scene | null;
}

/** One accepted, placed verse pick belonging to a specific seal. */
export interface ResolvedPick {
  readonly eventId: number;
  readonly sealId: number;
  readonly localDate: string;
  readonly book: string;
  readonly chapter: number;
  readonly sitting: number | null;
  readonly verse: number;
  readonly resolved: ResolvedDetail;
}

/** Complete read model for the journal & picker at one target seal. */
export interface SealPickState {
  readonly expectedSeal: ExpectedSeal;
  /** Latest tapestry_pick row id after this seal (including explicit null removals), or null. */
  readonly latestPickId: number | null;
  /** Effective current choice on this seal, or null if none or cleared. */
  readonly currentPick: ResolvedPick | null;
  /** Valid picks from earlier seals on the same book/panel (never including this seal). */
  readonly priorDetails: readonly ResolvedDetail[];
  /** All valid picks on the same book/panel through this seal (for Tapestry rendering). */
  readonly committedDetails: readonly ResolvedDetail[];
  /** Reservations from earlier seals on this panel (excluding this seal's current choice). */
  readonly preChoiceReservations: readonly Reservation[];
  /** Earlier details on this panel as held areas: linen of a later pause routes around them (S10). */
  readonly held: readonly HeldDetail[];
  /** Pre-choice weave snapshot through this seal (earlier details held). */
  readonly preChoiceWeave: WeaveSnapshot;
  /** Pre-choice scene through this seal (with earlier picks' reservations, without this seal's choice). */
  readonly preChoiceScene: Scene;
  /** Covered verse ids per chapter on this panel, used only for the hidden remaining index. */
  readonly coveredInPanel: ReadonlyMap<number, ReadonlySet<number>>;
  /**
   * S14 re-review L4: the sitting's verse ids, derived from the seal row's own
   * range (the canon's ids inside it) exactly as replay and savePick derive
   * them, so the picker's preview, the save check and every later replay read
   * one source. Empty when the seal's range can't be read.
   */
  readonly sittingIds: readonly number[];
}

export interface PickStreamResult {
  /** Final effective pick per seal id (absent when never picked or cleared by explicit null). */
  readonly picksBySeal: ReadonlyMap<number, ResolvedPick>;
  /** Latest tapestry_pick row id seen after each seal id (including explicit null clears). */
  readonly latestPickIdBySeal: ReadonlyMap<number, number>;
  /** Number of orphan or rejected pick rows ignored. */
  readonly ignoredPicks: number;
}

const DEFAULT_CANON: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };

const PICK_MESSAGES: Record<SavePickFailure, string> = {
  'stale-seal': 'A newer reading is on the loom. Your reading is still sealed.',
  'stale-pick': 'This verse detail changed elsewhere. Reloaded the latest choice.',
  'stale-generation': 'The screen changed while saving. Your reading is still sealed.',
  'stale-preview': 'That preview no longer matches the cloth. Please choose again.',
  ineligible: 'That verse isn’t part of this sealed sitting.',
  unplaceable: 'That detail doesn’t fit the cloth as it stands.',
  'day-changed': 'It’s past 4 AM, so a new day has begun. Your choice wasn’t saved.',
  'write-mismatch': 'Couldn’t confirm that choice. Your reading is still sealed.',
  failed: 'Couldn’t save your choice. Your reading is still sealed.', // seal-flow plate D10
};

class PickRollbackError extends Error {
  constructor(readonly reason: SavePickFailure, message = PICK_MESSAGES[reason]) {
    super(message);
  }
}

const isWhole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

function rangeOf(e: Pick<WeaveEvent, 'verse_first' | 'verse_last'>): { first: number; last: number } | null {
  if (!isWhole(e.verse_first) || !isWhole(e.verse_last)) return null;
  if (e.verse_first > e.verse_last) return null;
  return { first: e.verse_first, last: e.verse_last };
}

function sameRange(a: { first: number; last: number } | null, b: { first: number; last: number } | null): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return a.first === b.first && a.last === b.last;
}

function isValidSeal(e: WeaveEvent, canon: Canon): { ok: true; book: string; chapter: number; range: { first: number; last: number } } | { ok: false } {
  if (!isLogicalDay(e.local_date)) return { ok: false };
  if (typeof e.book !== 'string' || !isWhole(e.chapter)) return { ok: false };
  const total = canon.chapterTotal(e.book);
  if (total <= 0 || e.chapter < 1 || e.chapter > total) return { ok: false };
  const range = rangeOf(e);
  if (!range) return { ok: false };
  const ids = canon.verseIds(e.book, e.chapter);
  if (ids.length === 0) return { ok: false };
  return { ok: true, book: e.book, chapter: e.chapter, range };
}

function coveredMapForPanel(weave: WeaveSnapshot, panelChapter: number): Map<number, Set<number>> {
  const panel = panelOf(panelChapter);
  const out = new Map<number, Set<number>>();
  for (const ch of weave.chapters) {
    if (panelOf(ch.chapter) !== panel) continue;
    out.set(ch.chapter, new Set(ch.covered));
  }
  return out;
}

function sittingIdsFromRange(
  book: string,
  chapter: number,
  range: { first: number; last: number },
  canon: Canon,
): number[] {
  return canon.verseIds(book, chapter).filter((v) => v >= range.first && v <= range.last);
}

/**
 * Every seal, oldest first by id (tapestry-art S01). A read only: the
 * tapestry is a projection of the log, so nothing here writes, backfills or
 * repairs history. SQL stays in /src/log.
 */
export function readWeaveEvents(db: SqlDb): WeaveEvent[] {
  return db.all<WeaveEvent>(
    `SELECT id, ts, tz_offset, local_date, book, chapter, sitting, verse_first, verse_last
       FROM events WHERE type = ? ORDER BY id`,
    ['seal'],
  );
}

/**
 * Read every seal and tapestry_pick ordered by id (tapestry-art S09).
 * Unrelated event types (including book_finish) and unknown types are excluded.
 */
export function readWeaveStream(db: SqlDb): WeaveStreamEvent[] {
  return db.all<WeaveStreamEvent>(
    `SELECT id, ts, tz_offset, local_date, type, book, chapter, sitting, verse_first, verse_last
       FROM events WHERE type IN ('seal', 'tapestry_pick') ORDER BY id`,
  );
}

function readLatestGlobalSeal(db: SqlDb): WeaveStreamEvent | undefined {
  return db.get<WeaveStreamEvent>(
    `SELECT id, ts, tz_offset, local_date, type, book, chapter, sitting, verse_first, verse_last
       FROM events WHERE type = 'seal' ORDER BY id DESC LIMIT 1`,
  );
}

function readLatestPickAfterSeal(db: SqlDb, sealId: number): WeaveStreamEvent | undefined {
  return db.get<WeaveStreamEvent>(
    `SELECT id, ts, tz_offset, local_date, type, book, chapter, sitting, verse_first, verse_last
       FROM events WHERE type = 'tapestry_pick' AND id > ? ORDER BY id DESC LIMIT 1`,
    [sealId],
  );
}

/**
 * Valid picks of seals before `sealId` on this book's panel, in seal order:
 * the reservations a new choice must respect and (S10) the details a later
 * pause's linen routes around.
 */
function earlierOnPanel(
  picksBySeal: ReadonlyMap<number, ResolvedPick>,
  sealId: number,
  book: string,
  chapter: number,
): { reservations: Reservation[]; held: HeldDetail[]; details: ResolvedDetail[] } {
  const panel = panelOf(chapter);
  const reservations: Reservation[] = [];
  const held: HeldDetail[] = [];
  const details: ResolvedDetail[] = [];
  for (const [id, prior] of picksBySeal) {
    if (id >= sealId) continue;
    if (prior.book !== book || panelOf(prior.chapter) !== panel) continue;
    // S12: keyed by the saved verse, so only a reread choosing that verse deepens it in place.
    reservations.push({ id: `pick:${prior.sealId}`, boxes: prior.resolved.reserved, verse: `${prior.book}:${prior.chapter}:${prior.verse}` });
    held.push({ id: `pick:${prior.sealId}`, day: prior.localDate, boxes: prior.resolved.reserved });
    details.push(prior.resolved);
  }
  return { reservations, held, details };
}

function buildPrefixScene(
  sealsThrough: readonly WeaveEvent[],
  book: string,
  chapter: number,
  canon: Canon,
  buildScene: (weave: WeaveSnapshot, ch: number) => Scene | null,
  held: readonly HeldDetail[],
): { weave: WeaveSnapshot; scene: Scene; coveredInPanel: Map<number, Set<number>> } | null {
  const history = project(sealsThrough, canon);
  const bookHist = history.books.get(book);
  if (!bookHist) return null;
  const weave = holdDetails(weaveOf(bookHist, canon, awayFor(bookHist, history, daysAway(sealsThrough))), held);
  const scene = buildScene(weave, chapter);
  if (!scene) return null;
  return { weave, scene, coveredInPanel: coveredMapForPanel(weave, chapter) };
}

// --- S14: the replay memo -----------------------------------------------------
//
// A pick's placement is a pure function of the seal and pick rows before it
// (its seal's history prefix, and the final picks of earlier seals on its
// panel), of the frozen v1 catalogue and geometry, of the canon and of the
// scene builder. The log is append-only, so once resolved it never changes:
// replay keeps each pick's verdict, keyed by the pick's row id and a
// fingerprint of every seal and pick row up to it, and only resolves rows it
// has not seen. A restore that rewrites rows under the same ids changes the
// fingerprint, so it can never be served a stale verdict; it also clears the
// memo outright (clearPickReplayMemo). In memory only, one entry per pick row
// (bounded by MAX_PICK_MEMO): the same derived ResolvedDetail replay already
// returns, never persisted, never pixels or screenshots.

/** Bump with any change that could move a v1 placement (catalogue, geometry, tie order). */
const PICK_MEMO_VERSION = 'v1';
/** The most pick verdicts kept: far above a reader's years of picks, a guard against unbounded test streams. */
export const MAX_PICK_MEMO = 20_000;
const pickMemo = new Map<number, { key: string; detail: ResolvedDetail | null }>();
let pickMemoGeneration = 0;
const identityIds = new WeakMap<object, number>();
let nextIdentity = 1;
function identityOf(o: object): number {
  let n = identityIds.get(o);
  if (n === undefined) identityIds.set(o, (n = nextIdentity++));
  return n;
}

/** Forget every remembered pick verdict: on restore, DB replacement or in tests. */
export function clearPickReplayMemo(): void {
  pickMemo.clear();
  pickMemoGeneration++;
}

/** How many pick verdicts are remembered (tests). */
export function pickReplayMemoSize(): number {
  return pickMemo.size;
}

/** A rolling 2 × 32-bit fingerprint of seal and pick rows in id order (no Math.random: fixed seeds). */
class RowFingerprint {
  private h1 = 0xdeadbeef;
  private h2 = 0x41c6ce57;
  private n = 0;
  add(e: WeaveStreamEvent): void {
    const row = `${e.id}|${e.type}|${e.ts}|${e.tz_offset}|${e.local_date}|${e.book}|${e.chapter}|${e.sitting}|${e.verse_first}|${e.verse_last};`;
    let h1 = this.h1;
    let h2 = this.h2;
    for (let i = 0; i < row.length; i++) {
      const c = row.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    this.h1 = h1;
    this.h2 = h2;
    this.n++;
  }
  value(): string {
    let h1 = Math.imul(this.h1 ^ (this.h1 >>> 16), 2246822507) ^ Math.imul(this.h2 ^ (this.h2 >>> 13), 3266489909);
    let h2 = Math.imul(this.h2 ^ (this.h2 >>> 16), 2246822507) ^ Math.imul(this.h1 ^ (this.h1 >>> 13), 3266489909);
    h1 >>>= 0;
    h2 >>>= 0;
    return `${this.n}.${h1.toString(36)}.${h2.toString(36)}`;
  }
}

/** The fingerprint of a whole seal and pick stream, in id order (savePick's in-transaction check). */
function streamFingerprint(stream: readonly WeaveStreamEvent[]): string {
  const fp = new RowFingerprint();
  for (const e of [...stream].sort((a, b) => a.id - b.id)) if (e.type === 'seal' || e.type === 'tapestry_pick') fp.add(e);
  return fp.value();
}

/** Which book's panel a replay needs: picks on other books and panels never touch it (earlierOnPanel). */
export interface PickScope {
  book: string;
  chapter: number;
}

/**
 * Replay all seals and tapestry_pick events strictly in id order (S09).
 *
 * Rules:
 * - Every `seal` resets the active parent, even if that seal itself is invalid.
 * - Other events (including `book_finish`) and unknown types are ignored before
 *   panel selection and never reset the parent.
 * - Only same-day, matching-identity (book, chapter, sitting), `verse_last = null`,
 *   in-range, known v1 picks are accepted.
 * - Placement is checked on each seal's own history prefix (with earlier valid
 *   picks' reservations held, excluding this seal's previous choice).
 * - Last valid pick per seal wins; an explicit `null` clears.
 */
export function resolvePickStream(
  stream: readonly WeaveStreamEvent[],
  canon: Canon = DEFAULT_CANON,
  options: PickReplayOptions = {},
): PickStreamResult {
  return drainSteps(resolvePickStreamSteps(stream, canon, options));
}

export interface PickReplayOptions {
  buildScene?: (weave: WeaveSnapshot, chapter: number) => Scene | null;
  /**
   * S14: resolve only picks on this book's panel (the rest are left out of
   * picksBySeal and ignoredPicks; latestPickIdBySeal stays whole). Exact for
   * that panel: a pick reads only earlier picks on its own panel.
   */
  only?: PickScope;
}

/**
 * S14 re-review M1: work that can be done a step at a time. Each `yield`
 * marks a point where the caller may hand the JS thread back (an idle
 * callback, an InteractionManager tick) before calling `next()` again; the
 * value returned at the end is the result. The steps share one snapshot of
 * the stream, read when the first step runs.
 */
export type Steps<T> = Generator<void, T, void>;

/** Run every step at once: the one-shot result, the same code path as the stepped one. */
export function drainSteps<T>(steps: Steps<T>): T {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/**
 * resolvePickStream, a step at a time: it yields after each pick it had to
 * place (a woven prefix scene, the costly part), never after one it found in
 * the memo, so a warm replay finishes in one step. Draining it is exactly
 * resolvePickStream; the result does not depend on how the steps are spaced.
 */
export function* resolvePickStreamSteps(
  stream: readonly WeaveStreamEvent[],
  canon: Canon = DEFAULT_CANON,
  options: PickReplayOptions = {},
): Steps<PickStreamResult> {
  const buildScene = options.buildScene ?? wovenCloth;
  const only = options.only ? { book: options.only.book, panel: panelOf(options.only.chapter) } : null;
  const memoScope = `${PICK_MEMO_VERSION}|${pickMemoGeneration}|${identityOf(buildScene)}|${identityOf(canon.verseIds)}|${identityOf(canon.chapterTotal)}|`;
  const fingerprint = new RowFingerprint();
  const ordered = [...stream].sort((a, b) => a.id - b.id);
  const sealsSeen: WeaveEvent[] = [];
  const picksBySeal = new Map<number, ResolvedPick>();
  const latestPickIdBySeal = new Map<number, number>();
  let ignoredPicks = 0;

  let currentSeal: WeaveStreamEvent | null = null;
  let currentSealInfo: { book: string; chapter: number; range: { first: number; last: number } } | null = null;
  let cachedPrefix: { sealId: number; weave: WeaveSnapshot; scene: Scene; coveredInPanel: Map<number, Set<number>> } | null = null;

  for (const ev of ordered) {
    if (ev.type === 'seal' || ev.type === 'tapestry_pick') fingerprint.add(ev);
    if (ev.type === 'seal') {
      // Every seal resets the parent even if invalid.
      currentSeal = ev;
      sealsSeen.push(ev);
      const valid = isValidSeal(ev, canon);
      currentSealInfo = valid.ok ? { book: valid.book, chapter: valid.chapter, range: valid.range } : null;
      cachedPrefix = null;
      continue;
    }
    if (ev.type !== 'tapestry_pick') continue;

    if (!currentSeal) {
      ignoredPicks++;
      continue;
    }

    latestPickIdBySeal.set(currentSeal.id, ev.id);

    if (!currentSealInfo) {
      ignoredPicks++;
      continue;
    }
    if (only && (currentSealInfo.book !== only.book || panelOf(currentSealInfo.chapter) !== only.panel)) continue;

    const matchesIdentity =
      ev.local_date === currentSeal.local_date &&
      ev.book === currentSealInfo.book &&
      ev.chapter === currentSealInfo.chapter &&
      (ev.sitting ?? null) === (currentSeal.sitting ?? null) &&
      ev.verse_last === null;

    if (!matchesIdentity) {
      ignoredPicks++;
      continue;
    }

    // Explicit null clears this seal's choice.
    if (ev.verse_first === null) {
      picksBySeal.delete(currentSeal.id);
      continue;
    }

    if (!isWhole(ev.verse_first)) {
      ignoredPicks++;
      continue;
    }

    const verse = ev.verse_first;
    const { book, chapter, range } = currentSealInfo;
    if (verse < range.first || verse > range.last) {
      ignoredPicks++;
      continue;
    }
    const canonIds = canon.verseIds(book, chapter);
    if (!canonIds.includes(verse)) {
      ignoredPicks++;
      continue;
    }
    if (!catalogueEntry(book, chapter, verse)) {
      ignoredPicks++;
      continue;
    }

    // S14: a verdict already reached on this very prefix is reused, never re-woven.
    const memoKey = memoScope + fingerprint.value();
    const remembered = pickMemo.get(ev.id);
    let resolved: ResolvedDetail | null;
    if (remembered && remembered.key === memoKey) {
      resolved = remembered.detail;
    } else {
      const { reservations, held } = earlierOnPanel(picksBySeal, currentSeal.id, book, chapter);
      if (!cachedPrefix || cachedPrefix.sealId !== currentSeal.id) {
        const built = buildPrefixScene(sealsSeen, book, chapter, canon, buildScene, held);
        if (built) cachedPrefix = { sealId: currentSeal.id, ...built };
      }
      if (!cachedPrefix || cachedPrefix.sealId !== currentSeal.id) {
        resolved = null;
      } else {
        const sittingIds = sittingIdsFromRange(book, chapter, range, canon);
        const future = remainingPanelSubjects(book, chapter, sittingIds, cachedPrefix.coveredInPanel);
        resolved = resolveChoicePlacement(book, chapter, verse, cachedPrefix.scene, reservations, future);
      }
      pickMemo.delete(ev.id);
      pickMemo.set(ev.id, { key: memoKey, detail: resolved });
      while (pickMemo.size > MAX_PICK_MEMO) pickMemo.delete(pickMemo.keys().next().value!);
      // M1: a placement was woven; the caller may give the thread back before the next.
      yield;
    }
    if (!resolved) {
      ignoredPicks++;
      continue;
    }

    picksBySeal.set(currentSeal.id, Object.freeze({
      eventId: ev.id,
      sealId: currentSeal.id,
      localDate: currentSeal.local_date,
      book,
      chapter,
      sitting: isWhole(currentSeal.sitting) ? currentSeal.sitting : null,
      verse,
      resolved,
    }));
  }

  return { picksBySeal, latestPickIdBySeal, ignoredPicks };
}

/**
 * Load the complete pick & pre-choice scene state for a target journal seal
 * (read-only). Returns null when the seal or scene doesn't exist.
 */
export function loadSealPickState(
  db: SqlDb,
  canon: Canon,
  target: { day: string; book: string; chapter: number },
  buildScene: (weave: WeaveSnapshot, chapter: number) => Scene | null = wovenCloth,
): SealPickState | null {
  const stream = readWeaveStream(db);
  const seal = [...stream]
    .filter((e) => e.type === 'seal' && e.local_date === target.day && e.book === target.book && e.chapter === target.chapter)
    .sort((a, b) => b.id - a.id)[0];
  if (!seal) return null;

  // Everything through this seal and the picks that belong to it: rows before the next seal (S14).
  const nextSeal = stream.find((e) => e.type === 'seal' && e.id > seal.id);
  const bounded = nextSeal ? stream.filter((e) => e.id < nextSeal.id) : stream;
  const sealsThrough = bounded.filter((e) => e.type === 'seal');
  const replayed = resolvePickStream(bounded, canon, { buildScene, only: target });
  const prior = earlierOnPanel(replayed.picksBySeal, seal.id, target.book, target.chapter);
  const priorDetails = prior.details;
  const preChoiceReservations = prior.reservations;
  const built = buildPrefixScene(sealsThrough, target.book, target.chapter, canon, buildScene, prior.held);
  if (!built) return null;
  const currentPick = replayed.picksBySeal.get(seal.id) ?? null;
  const sealInfo = isValidSeal(seal, canon);
  const sittingIds = sealInfo.ok ? sittingIdsFromRange(sealInfo.book, sealInfo.chapter, sealInfo.range, canon) : [];
  const committedDetails = currentPick ? [...priorDetails, currentPick.resolved] : [...priorDetails];

  return {
    expectedSeal: {
      id: seal.id,
      localDate: seal.local_date,
      book: target.book,
      chapter: target.chapter,
      sitting: isWhole(seal.sitting) ? seal.sitting : null,
      range: rangeOf(seal),
    },
    latestPickId: replayed.latestPickIdBySeal.get(seal.id) ?? null,
    currentPick,
    priorDetails: Object.freeze(priorDetails),
    committedDetails: Object.freeze(committedDetails),
    preChoiceReservations: Object.freeze(preChoiceReservations),
    held: Object.freeze(prior.held),
    preChoiceWeave: built.weave,
    preChoiceScene: built.scene,
    coveredInPanel: built.coveredInPanel,
    sittingIds: Object.freeze(sittingIds),
  };
}

/** fidelity (plate screen-open): the book's cloth as it stands before today's seal. */
export interface OpenClothState {
  /** Every seal so far, with the open tail of days away since the last one. */
  readonly weave: WeaveSnapshot;
  /** The verse details already chosen on the panel holding `chapter`. */
  readonly details: readonly ResolvedDetail[];
  readonly chaptersWoven: number;
  readonly chapterTotal: number;
}

/**
 * The cloth on the loom before the reader seals `chapter` today (read-only):
 * the book's coverage through every seal so far, a pause since the last seal
 * left as open warp until the return (daysAway with `day`), and the details
 * chosen on earlier seals of the same panel. A book with no seal yet is bare
 * warp. Null when the book is unknown.
 */
export function loadOpenCloth(
  db: SqlDb,
  canon: Canon,
  target: { day: string; book: string; chapter: number },
  buildScene: (weave: WeaveSnapshot, chapter: number) => Scene | null = wovenCloth,
): OpenClothState | null {
  return drainSteps(loadOpenClothSteps(db, canon, target, buildScene));
}

/**
 * loadOpenCloth a step at a time (S14 re-review M1): the log is read when the
 * first step runs, then each pick the panel's replay has to place is its own
 * step, so Read's idle path never weaves a whole dense panel in one task.
 * Draining it is exactly loadOpenCloth.
 */
export function* loadOpenClothSteps(
  db: SqlDb,
  canon: Canon,
  target: { day: string; book: string; chapter: number },
  buildScene: (weave: WeaveSnapshot, chapter: number) => Scene | null = wovenCloth,
): Steps<OpenClothState | null> {
  const chapterTotal = canon.chapterTotal(target.book);
  if (chapterTotal <= 0) return null;
  const stream = readWeaveStream(db);
  const seals = stream.filter((e) => e.type === 'seal');
  const history = project(seals, canon);
  const bookHist = history.books.get(target.book);
  if (!bookHist) {
    return { weave: { book: target.book, chapterTotal, chapters: [] }, details: [], chaptersWoven: 0, chapterTotal };
  }
  const picks = (yield* resolvePickStreamSteps(stream, canon, { buildScene, only: target })).picksBySeal;
  const prior = earlierOnPanel(picks, Number.MAX_SAFE_INTEGER, target.book, target.chapter);
  const weave = holdDetails(weaveOf(bookHist, canon, awayFor(bookHist, history, daysAway(seals, target.day))), prior.held);
  return { weave, details: Object.freeze(prior.details), chaptersWoven: bookHist.chaptersComplete, chapterTotal: bookHist.chapterTotal };
}

/**
 * Append a `tapestry_pick` event inside one synchronous `db.tx` (tapestry-art S09).
 *
 * Guarantees:
 * - No transaction ever spans an `await`.
 * - Compares the most recent global seal (`ORDER BY id DESC`) to expected id,
 *   date, book, chapter, sitting, range, and optional live session/DB generation.
 * - Compares the latest pick id after that seal (including explicit `null` clears).
 * - For a new choice, rederives the legal placement from the sitting ids the
 *   latest seal row's range gives (as replay does), range, and current scene; rejects stale preview keys (including changes to
 *   pose, support, or crop).
 * - S14: that rederivation (the replay and the scene) runs before the
 *   transaction, which stays short: inside it the live generation, the latest
 *   seal, the latest pick id and a fingerprint of every seal and pick row are
 *   checked against what the derivation read. Placement is a pure function of
 *   those rows, so equal rows mean the same placement key; if anything moved,
 *   the save fails as stale and the UI reloads.
 * - Allows `null` removal even with zero candidates.
 * - Suppresses no-op duplicates (same verse or clearing when already clear).
 * - Writes via `Log.write` with `type`, `book`, `chapter`, `sitting`, and
 *   `verse_first` only (`verse_last` remains `null`).
 * - Reads back `last_insert_rowid()` on the same connection and verifies type,
 *   identity, value, and writer-stamped logical date. Throws on mismatch so
 *   only this pick rolls back across 4 AM or write inconsistency.
 */
export function savePick(
  db: SqlDb,
  log: Log,
  expectedSeal: ExpectedSeal,
  expectedPickId: number | null,
  eligibleIds: readonly number[],
  v: number | null,
  previewKey: string | null,
  options: SavePickOptions = {},
): SavePickResult {
  const canon = options.canon ?? DEFAULT_CANON;
  const buildScene = options.buildScene ?? wovenCloth;
  const fail = (reason: SavePickFailure): SavePickResult => ({ ok: false, reason, message: PICK_MESSAGES[reason] });
  const generationHolds = () =>
    expectedSeal.generation === undefined || !options.liveGeneration || options.liveGeneration() === expectedSeal.generation;
  const sealMatches = (latestSeal: WeaveStreamEvent | undefined): latestSeal is WeaveStreamEvent =>
    !!latestSeal &&
    latestSeal.id === expectedSeal.id &&
    latestSeal.local_date === expectedSeal.localDate &&
    latestSeal.book === expectedSeal.book &&
    latestSeal.chapter === expectedSeal.chapter &&
    (latestSeal.sitting ?? null) === (expectedSeal.sitting ?? null) &&
    sameRange(rangeOf(latestSeal), expectedSeal.range);

  try {
    // --- Before the transaction: every read-heavy step (replay, scene, placement).
    if (!generationHolds()) return fail('stale-generation');
    const latestSeal = readLatestGlobalSeal(db);
    if (!sealMatches(latestSeal)) return fail('stale-seal');
    const latestPick = readLatestPickAfterSeal(db, latestSeal.id);
    const latestPickId = latestPick ? latestPick.id : null;
    if (latestPickId !== expectedPickId) return fail('stale-pick');

    const currentStream = readWeaveStream(db);
    const fingerprint = streamFingerprint(currentStream);
    const scope = typeof latestSeal.book === 'string' && isWhole(latestSeal.chapter) ? { book: latestSeal.book, chapter: latestSeal.chapter } : undefined;
    const replayed = resolvePickStream(currentStream, canon, { buildScene, only: scope });
    const currentEffective = replayed.picksBySeal.get(latestSeal.id)?.verse ?? null;

    // Suppress no-op duplicates.
    if (v === null && currentEffective === null) {
      return { ok: true, status: 'noop', pickId: latestPickId, verse: null, previewKey: null };
    }
    if (v !== null && currentEffective === v) {
      return { ok: true, status: 'noop', pickId: latestPickId, verse: v, previewKey: previewKey ?? null };
    }

    // New or changed choice: rederive eligibility & legal placement.
    let verifiedPreviewKey: string | null = null;
    if (v !== null) {
      if (!isWhole(v) || !eligibleIds.includes(v)) return fail('ineligible');
      const sealInfo = isValidSeal(latestSeal, canon);
      if (!sealInfo.ok) return fail('stale-seal');
      // L4: from the latest seal row itself, as replay does (never the session's own list).
      const sittingIds = sittingIdsFromRange(sealInfo.book, sealInfo.chapter, sealInfo.range, canon);
      const canonicalIds = canon.verseIds(sealInfo.book, sealInfo.chapter);
      const validIds = eligibleVerseIds(sealInfo.book, sealInfo.chapter, sittingIds, sealInfo.range, canonicalIds);
      if (!validIds.includes(v)) return fail('ineligible');

      const sealsThrough = currentStream.filter((e) => e.type === 'seal' && e.id <= latestSeal.id);
      const { reservations, held } = earlierOnPanel(replayed.picksBySeal, latestSeal.id, sealInfo.book, sealInfo.chapter);
      const built = buildPrefixScene(sealsThrough, sealInfo.book, sealInfo.chapter, canon, buildScene, held);
      if (!built) return fail('unplaceable');

      const future = remainingPanelSubjects(sealInfo.book, sealInfo.chapter, sittingIds, built.coveredInPanel);
      const resolved = resolveChoicePlacement(sealInfo.book, sealInfo.chapter, v, built.scene, reservations, future);
      if (!resolved) return fail('unplaceable');
      if (!previewKey || resolved.previewKey !== previewKey) return fail('stale-preview');
      verifiedPreviewKey = resolved.previewKey;
    }

    // --- The transaction: short re-checks, then the write.
    let outcome: SavePickResult | null = null;
    db.tx(() => {
      if (!generationHolds()) {
        outcome = fail('stale-generation');
        return;
      }
      const liveSeal = readLatestGlobalSeal(db);
      if (!sealMatches(liveSeal) || liveSeal.id !== latestSeal.id) {
        outcome = fail('stale-seal');
        return;
      }
      const livePick = readLatestPickAfterSeal(db, liveSeal.id);
      if ((livePick ? livePick.id : null) !== latestPickId || streamFingerprint(readWeaveStream(db)) !== fingerprint) {
        // Rows moved since the placement was derived: its key may no longer hold.
        outcome = fail('stale-pick');
        return;
      }

      // Write with ONLY type, book, chapter, sitting, and verse_first (verse_last stays null).
      log.write({
        type: 'tapestry_pick',
        book: liveSeal.book,
        chapter: liveSeal.chapter,
        sitting: liveSeal.sitting ?? null,
        verse_first: v,
      });

      // Read back last_insert_rowid() on the same connection and verify everything.
      const rowid = db.get<{ id: number }>('SELECT last_insert_rowid() AS id')?.id;
      if (!rowid || !Number.isInteger(rowid)) {
        throw new PickRollbackError('write-mismatch');
      }
      const written = db.get<WeaveStreamEvent>(
        `SELECT id, ts, tz_offset, local_date, type, book, chapter, sitting, verse_first, verse_last
           FROM events WHERE id = ?`,
        [rowid],
      );
      if (!written) {
        throw new PickRollbackError('write-mismatch');
      }
      if (written.local_date !== liveSeal.local_date) {
        throw new PickRollbackError('day-changed');
      }
      if (
        written.type !== 'tapestry_pick' ||
        written.book !== liveSeal.book ||
        written.chapter !== liveSeal.chapter ||
        (written.sitting ?? null) !== (liveSeal.sitting ?? null) ||
        written.verse_first !== v ||
        written.verse_last !== null
      ) {
        throw new PickRollbackError('write-mismatch');
      }
      if (!generationHolds()) {
        throw new PickRollbackError('stale-generation');
      }

      outcome = {
        ok: true,
        status: v === null ? 'removed' : 'saved',
        pickId: written.id,
        verse: v,
        previewKey: verifiedPreviewKey,
      };
    });

    return outcome ?? fail('failed');
  } catch (e) {
    if (e instanceof PickRollbackError) {
      return { ok: false, reason: e.reason, message: e.message };
    }
    const message = v === null ? 'Couldn’t remove your choice. Your reading is still sealed.' : PICK_MESSAGES.failed;
    return { ok: false, reason: 'failed', message };
  }
}

// tapestry-art S08 — see the story again: a pure, read-only replay engine
// over a projected reading history. Yields immutable prefix snapshots in seal
// order, including the open-warp gap before each linen repair, with bounded
// playback for long histories. The final frame (t >= 1) always equals the
// normal projection identically. Pure logic: no React, no Reanimated, no clock,
// no log writes, no haptics, no notifications.

import type { WeaveEvent } from '../log/tapestry';
import { awayFor, daysAway, gapFacts, project, weaveOf, type Canon, type History } from './history';
import type { WeaveSnapshot, WovenRepeat } from './scene';

/** Playback lifecycle states (stopped, paused, resumed, complete). */
export type ReplayStatus = 'stopped' | 'paused' | 'resumed' | 'complete';

/** Reference timings from exec.md (ms). */
export const SEAL_REVEAL_MS = 1650;
export const SEAL_GAP_PAUSE_MS = 240;
export const MIN_STEP_MS = 490;
export const TARGET_REPLAY_MS = 4500;
export const MAX_REPLAY_MS = 12_000;
export const REPLAY_GAP_PAUSE_MS = 600;
/** Hard cap on discrete frames sampled during replay for long histories. */
export const MAX_REPLAY_STEPS = 40;

export type ReplayPhase = 'warp' | 'weave' | 'open-gap' | 'repair' | 'repeat' | 'unavailable' | 'complete';

/** One ordered moment in a book's replay timeline. */
export interface ReplayStep {
  readonly index: number;
  readonly kind: 'open-gap' | 'contribution';
  readonly phase: ReplayPhase;
  /** Event id of the seal included up to this frame (for open-gap, the seal BEFORE the pause). */
  readonly throughEventId: number;
  /** For open-gap: the logical day the reader returned on (used to expose the open tail). */
  readonly openUntil?: string;
  readonly chapter: number;
  readonly label: string;
  readonly isRepeat: boolean;
  readonly hasGap: boolean;
  readonly weave: WeaveSnapshot;
}

/** A read-only replay timeline built from a book's history. */
export interface ReplayHistory {
  readonly book: string;
  readonly chapterTotal: number;
  readonly source: 'events' | 'snapshot';
  /** Raw steps before long-history downsampling (for diagnostics). */
  readonly rawStepCount: number;
  /** Ordered, bounded steps shown for 0 < t < 1 (at most MAX_REPLAY_STEPS). */
  readonly steps: readonly ReplayStep[];
  /** Empty warp snapshot for t === 0. */
  readonly startWeave: WeaveSnapshot;
  /** Exact normal projection for t >= 1. */
  readonly finalWeave: WeaveSnapshot;
  /** Total bounded duration (ms) for full replay playback. */
  readonly durationMs: number;
}

/** One read-only frame yielded by `previewAt(history, t)`. */
export interface ReplayFrame {
  /** Clamped progress in [0, 1]. */
  readonly t: number;
  /** Current 1-based step index (0 on bare warp). */
  readonly step: number;
  /** Total steps in the bounded replay. */
  readonly totalSteps: number;
  readonly phase: ReplayPhase;
  /** The chapter this frame weaves (0 on bare warp and at completion). */
  readonly chapter: number;
  readonly label: string;
  /** True only at t >= 1: a step still being revealed is never complete. */
  readonly isFinal: boolean;
  readonly isRepeat: boolean;
  readonly hasOpenGap: boolean;
  readonly weave: WeaveSnapshot;
}

/** Pure state machine state for replay controls. */
export interface ReplayState {
  readonly status: ReplayStatus;
  readonly progress: number;
  readonly mode: 'seal' | 'replay';
  readonly reduced: boolean;
}

export type ReplayAction =
  | { type: 'start'; mode?: 'seal' | 'replay'; reduced?: boolean; startProgress?: number }
  | { type: 'pause' }
  | { type: 'resume'; reduced?: boolean }
  | { type: 'stop' }
  | { type: 'complete' }
  | { type: 'tick'; deltaMs: number; durationMs: number };

const clamp01 = (t: number): number => (!Number.isFinite(t) || t <= 0 ? 0 : t >= 1 ? 1 : t);

/** Initial idle state showing the completed cloth. */
export function initialReplayState(reduced = false): ReplayState {
  return { status: 'stopped', progress: 1, mode: 'replay', reduced };
}

/**
 * Pure state transitions for stopped, paused, resumed and complete playback.
 * Reduced motion skips straight to complete and never advances mid-frame.
 */
export function reduceReplay(state: ReplayState, action: ReplayAction): ReplayState {
  switch (action.type) {
    case 'start': {
      const mode = action.mode ?? 'replay';
      const reduced = action.reduced ?? state.reduced;
      if (reduced) return { status: 'complete', progress: 1, mode, reduced: true };
      const startProgress = clamp01(action.startProgress ?? 0);
      if (startProgress >= 1) return { status: 'complete', progress: 1, mode, reduced: false };
      return { status: 'resumed', progress: startProgress, mode, reduced: false };
    }
    case 'pause':
      if (state.status !== 'resumed') return state;
      return { ...state, status: 'paused' };
    case 'resume': {
      const reduced = action.reduced ?? state.reduced;
      if (reduced) return { status: 'complete', progress: 1, mode: state.mode, reduced: true };
      if (state.status !== 'paused') return state;
      if (state.progress >= 1) return { ...state, status: 'complete', progress: 1, reduced: false };
      return { ...state, status: 'resumed', reduced: false };
    }
    case 'stop':
      return { status: 'stopped', progress: 1, mode: state.mode, reduced: state.reduced };
    case 'complete':
      return { status: 'complete', progress: 1, mode: state.mode, reduced: state.reduced };
    case 'tick': {
      if (state.status !== 'resumed') return state;
      if (state.reduced || !(action.durationMs > 0)) return { ...state, status: 'complete', progress: 1 };
      const next = clamp01(state.progress + Math.max(0, action.deltaMs) / action.durationMs);
      if (next >= 1) return { ...state, status: 'complete', progress: 1 };
      return { ...state, progress: next };
    }
  }
}

/**
 * Bounded playback duration for a replay or fresh seal.
 * Never exceeds MAX_REPLAY_MS even for a 150-chapter history.
 */
export function replayDurationMs(stepCount: number, gapCount = 0, mode: 'seal' | 'replay' = 'replay'): number {
  if (stepCount <= 0) return 0;
  if (mode === 'seal') {
    return Math.min(MAX_REPLAY_MS, SEAL_REVEAL_MS + (gapCount > 0 ? SEAL_GAP_PAUSE_MS : 0));
  }
  const effectiveSteps = Math.min(stepCount, MAX_REPLAY_STEPS);
  const perStep = Math.max(MIN_STEP_MS, TARGET_REPLAY_MS / Math.max(1, effectiveSteps));
  const total = Math.round(perStep * effectiveSteps + gapCount * REPLAY_GAP_PAUSE_MS);
  return Math.min(MAX_REPLAY_MS, total);
}

/**
 * Downsample long step lists to at most `maxSteps`, preserving the first and
 * last steps in strict chronological order.
 */
function boundSteps<T>(items: readonly T[], maxSteps = MAX_REPLAY_STEPS): T[] {
  if (items.length <= maxSteps) return [...items];
  const out: T[] = [];
  const last = items.length - 1;
  for (let i = 0; i < maxSteps; i++) {
    const idx = Math.round((i * last) / (maxSteps - 1));
    out.push(items[idx]);
  }
  return out;
}

function freezeWeave(w: WeaveSnapshot): WeaveSnapshot {
  const chapters = w.chapters.map((c) =>
    Object.freeze({
      chapter: c.chapter,
      verseIds: Object.freeze([...c.verseIds]),
      covered: Object.freeze([...c.covered]),
      ...(c.light ? { light: Object.freeze([...c.light]) } : {}),
    }),
  );
  return Object.freeze({
    book: w.book,
    chapterTotal: w.chapterTotal,
    chapters: Object.freeze(chapters),
    ...(w.repairs ? { repairs: Object.freeze(w.repairs.map((r) => Object.freeze({ ...r, sites: Object.freeze([...r.sites]) }))) } : {}),
    ...(w.fades ? { fades: Object.freeze(w.fades.map((f) => Object.freeze({ ...f, verses: Object.freeze([...f.verses]) }))) } : {}),
    ...(w.repeats
      ? {
          repeats: Object.freeze(
            w.repeats.map((r) =>
              Object.freeze({
                ...r,
                verses: Object.freeze([...r.verses]),
                counts: Object.freeze([...r.counts]),
                previous: Object.freeze(r.previous.map((p) => Object.freeze({ ...p }))),
              }),
            ),
          ),
        }
      : {}),
  });
}

function emptyWeave(book: string, chapterTotal: number): WeaveSnapshot {
  return freezeWeave({ book, chapterTotal, chapters: [] });
}

function eventsFromHistory(history: History): WeaveEvent[] {
  return history.contributions.map((c) => ({
    id: c.eventId,
    ts: c.ts,
    tz_offset: c.tzOffset,
    local_date: c.localDate,
    book: c.book,
    chapter: c.chapter,
    sitting: c.sitting,
    verse_first: c.range ? c.range.first : null,
    verse_last: c.range ? c.range.last : null,
  }));
}

/**
 * Build a pure, read-only replay timeline from raw weave events (preferred:
 * exact global gap detection across all books and any discarded rows).
 * Final frame always equals `weaveOf(book, canon, awayFor(...))`.
 */
export function createReplayHistory(
  events: readonly WeaveEvent[],
  book: string,
  canon: Canon,
): ReplayHistory {
  const ordered = [...events].sort((a, b) => a.id - b.id);
  const fullHistory = project(ordered, canon);
  const fullBook = fullHistory.books.get(book);
  const chapterTotal = fullBook?.chapterTotal ?? canon.chapterTotal(book);
  const startWeave = emptyWeave(book, chapterTotal);

  if (!fullBook || fullBook.contributions.length === 0) {
    return Object.freeze({
      book,
      chapterTotal,
      source: 'events' as const,
      rawStepCount: 0,
      steps: Object.freeze([]),
      startWeave,
      finalWeave: startWeave,
      durationMs: 0,
    });
  }

  const fullAway = daysAway(ordered);
  const finalWeave = freezeWeave(weaveOf(fullBook, canon, awayFor(fullBook, fullHistory, fullAway)));
  const gapByReturnId = new Map(
    fullAway.gaps.filter((g) => g.returnEventId !== null).map((g) => [g.returnEventId!, g]),
  );

  const raw: ReplayStep[] = [];
  for (const c of fullBook.contributions) {
    const closingGap = gapByReturnId.get(c.eventId);
    if (closingGap) {
      // Show the open-warp gap BEFORE its repair weaves in.
      const beforeEvents = ordered.filter((e) => e.id <= closingGap.afterEventId);
      const beforeHistory = project(beforeEvents, canon);
      const beforeBook = beforeHistory.books.get(book);
      if (beforeBook) {
        const openAway = daysAway(beforeEvents, c.localDate);
        const openWeave = freezeWeave(weaveOf(beforeBook, canon, awayFor(beforeBook, beforeHistory, openAway)));
        const hasOpen = openWeave.repairs?.some((r) => r.open && r.from === closingGap.from) ?? false;
        if (hasOpen) {
          const facts = gapFacts({ from: closingGap.from, to: closingGap.to, days: closingGap.days, open: true });
          raw.push(
            Object.freeze({
              index: raw.length,
              kind: 'open-gap' as const,
              phase: 'open-gap' as const,
              throughEventId: closingGap.afterEventId,
              openUntil: c.localDate,
              chapter: c.chapter,
              label: facts.line,
              isRepeat: false,
              hasGap: true,
              weave: openWeave,
            }),
          );
        }
      }
    }

    const prefixEvents = ordered.filter((e) => e.id <= c.eventId);
    const prefixHistory = project(prefixEvents, canon);
    const prefixBook = prefixHistory.books.get(book)!;
    const prefixAway = daysAway(prefixEvents);
    const weave = freezeWeave(weaveOf(prefixBook, canon, awayFor(prefixBook, prefixHistory, prefixAway)));

    const isRepeat = c.repeated.length > 0;
    const hasGap = closingGap !== undefined;
    const phase: ReplayPhase =
      c.kind === 'unavailable'
        ? 'unavailable'
        : hasGap
          ? 'repair'
          : isRepeat
            ? 'repeat'
            : 'weave';
    const label =
      c.kind === 'unavailable'
        ? 'Range unavailable'
        : hasGap
          ? `Returned · ${gapFacts({ from: closingGap.from, to: closingGap.to, days: closingGap.days, open: false }).line}`
          : isRepeat
            ? `Reread · Chapter ${c.chapter}`
            : `Chapter ${c.chapter}`;

    raw.push(
      Object.freeze({
        index: raw.length,
        kind: 'contribution' as const,
        phase,
        throughEventId: c.eventId,
        chapter: c.chapter,
        label,
        isRepeat,
        hasGap,
        weave,
      }),
    );
  }

  // Bound steps for long histories, ensuring the last step uses exact finalWeave.
  const sampled = boundSteps(raw, MAX_REPLAY_STEPS).map((step, i, arr) =>
    Object.freeze({
      ...step,
      index: i,
      weave: i === arr.length - 1 ? finalWeave : step.weave,
    }),
  );
  const gapCount = sampled.filter((s) => s.kind === 'open-gap').length;

  return Object.freeze({
    book,
    chapterTotal,
    source: 'events' as const,
    rawStepCount: raw.length,
    steps: Object.freeze(sampled),
    startWeave,
    finalWeave,
    durationMs: replayDurationMs(sampled.length, gapCount, 'replay'),
  });
}

/**
 * Convenience wrapper when the caller already has a projected `History`
 * (from `project(events, canon)`).
 */
export function replayFromHistory(history: History, book: string, canon: Canon): ReplayHistory {
  return createReplayHistory(eventsFromHistory(history), book, canon);
}

/**
 * Build a replay timeline from a `WeaveSnapshot` alone (used when the host
 * passes only the journal snapshot without raw events). Shows each woven
 * chapter in order, an open-gap frame before each closed repair, and repeat
 * deepening steps. Final frame (t >= 1) exactly equals `snapshot`.
 */
export function replayFromSnapshot(snapshot: WeaveSnapshot, panelChapter = 1): ReplayHistory {
  const startWeave = emptyWeave(snapshot.book, snapshot.chapterTotal);
  const finalWeave = freezeWeave(snapshot);
  const sortedChapters = [...snapshot.chapters].filter((c) => c.covered.length > 0).sort((a, b) => a.chapter - b.chapter);
  if (sortedChapters.length === 0) {
    return Object.freeze({
      book: snapshot.book,
      chapterTotal: snapshot.chapterTotal,
      source: 'snapshot' as const,
      rawStepCount: 0,
      steps: Object.freeze([]),
      startWeave,
      finalWeave,
      durationMs: 0,
    });
  }

  // Keep replay focused on the visible panel when a book spans multiple panels.
  const panelIndex = Math.floor((Math.max(1, panelChapter) - 1) / 20);
  const first = panelIndex * 20 + 1;
  const last = first + 19;
  const visible = sortedChapters.filter((c) => c.chapter >= first && c.chapter <= last);
  const chapters = visible.length > 0 ? visible : sortedChapters;

  const repairs = snapshot.repairs ?? [];
  const fades = snapshot.fades ?? [];
  const repeats = snapshot.repeats ?? [];
  const raw: ReplayStep[] = [];
  const built: WeaveSnapshot['chapters'][number][] = [];
  const shownChapters = new Set<number>();
  const emittedGaps = new Set<string>();

  for (const ch of chapters) {
    // Emit each closed repair's open-gap frame once, right before its returning chapter.
    const landingRepairs = repairs.filter((r) => {
      if (r.open || emittedGaps.has(r.from)) return false;
      const onPanelSites = r.sites.filter((s) => chapters.some((c) => c.chapter === s.chapter));
      if (onPanelSites.length === 0) return false;
      const targetChapter = onPanelSites[onPanelSites.length - 1].chapter;
      return targetChapter === ch.chapter;
    });
    for (const rep of landingRepairs) {
      emittedGaps.add(rep.from);
      const openSnap: WeaveSnapshot = freezeWeave({
        book: snapshot.book,
        chapterTotal: snapshot.chapterTotal,
        chapters: built.length > 0 ? [...built] : [ch],
        repairs: [{ ...rep, open: true }],
      });
      const facts = gapFacts(rep);
      raw.push(
        Object.freeze({
          index: raw.length,
          kind: 'open-gap' as const,
          phase: 'open-gap' as const,
          throughEventId: raw.length,
          chapter: ch.chapter,
          label: facts.line,
          isRepeat: false,
          hasGap: true,
          weave: openSnap,
        }),
      );
    }

    built.push(ch);
    shownChapters.add(ch.chapter);
    const activeRepairs = repairs.filter((r) => r.sites.some((s) => shownChapters.has(s.chapter)));
    const activeFades = fades.filter((f) => shownChapters.has(f.chapter));
    const snap = freezeWeave({
      book: snapshot.book,
      chapterTotal: snapshot.chapterTotal,
      chapters: [...built],
      ...(activeRepairs.length ? { repairs: activeRepairs } : {}),
      ...(activeFades.length ? { fades: activeFades } : {}),
    });
    const hasGap = landingRepairs.length > 0;
    raw.push(
      Object.freeze({
        index: raw.length,
        kind: 'contribution' as const,
        phase: hasGap ? 'repair' : 'weave',
        throughEventId: raw.length,
        chapter: ch.chapter,
        label: hasGap ? `Returned · Chapter ${ch.chapter}` : `Chapter ${ch.chapter}`,
        isRepeat: false,
        hasGap,
        weave: snap,
      }),
    );
  }

  // Append repeat steps after initial coverage so rereads deepen existing cloth.
  const activeRepeats: WovenRepeat[] = [];
  for (const rep of repeats.filter((r) => shownChapters.has(r.chapter))) {
    activeRepeats.push(rep);
    const snap = freezeWeave({
      book: snapshot.book,
      chapterTotal: snapshot.chapterTotal,
      chapters: [...built],
      ...(repairs.length ? { repairs } : {}),
      ...(fades.length ? { fades } : {}),
      repeats: [...activeRepeats],
    });
    raw.push(
      Object.freeze({
        index: raw.length,
        kind: 'contribution' as const,
        phase: 'repeat' as const,
        throughEventId: raw.length,
        chapter: rep.chapter,
        label: `Reread · Chapter ${rep.chapter}`,
        isRepeat: true,
        hasGap: false,
        weave: snap,
      }),
    );
  }

  const sampled = boundSteps(raw, MAX_REPLAY_STEPS).map((step, i, arr) =>
    Object.freeze({
      ...step,
      index: i,
      weave: i === arr.length - 1 ? finalWeave : step.weave,
    }),
  );
  const gapCount = sampled.filter((s) => s.kind === 'open-gap').length;

  return Object.freeze({
    book: snapshot.book,
    chapterTotal: snapshot.chapterTotal,
    source: 'snapshot' as const,
    rawStepCount: raw.length,
    steps: Object.freeze(sampled),
    startWeave,
    finalWeave,
    durationMs: replayDurationMs(sampled.length, gapCount, 'replay'),
  });
}

/**
 * Yield a read-only prefix frame for progress `t` in [0, 1].
 * - `t <= 0`: empty bare warp.
 * - `0 < t < 1`: the ordered recorded interval (or open gap before its repair).
 * - `t >= 1`: exact normal projection (`history.finalWeave`).
 */
export function previewAt(history: ReplayHistory, t: number): ReplayFrame {
  const progress = clamp01(t);
  const totalSteps = history.steps.length;

  if (totalSteps === 0 || progress >= 1) {
    return Object.freeze({
      t: totalSteps === 0 ? 1 : progress,
      step: totalSteps,
      totalSteps,
      phase: 'complete' as const,
      chapter: 0,
      label: totalSteps === 0 ? 'No readings yet' : 'Complete',
      isFinal: true,
      isRepeat: false,
      hasOpenGap: false,
      weave: history.finalWeave,
    });
  }

  if (progress <= 0) {
    return Object.freeze({
      t: 0,
      step: 0,
      totalSteps,
      phase: 'warp' as const,
      chapter: 0,
      label: 'Bare warp',
      isFinal: false,
      isRepeat: false,
      hasOpenGap: false,
      weave: history.startWeave,
    });
  }

  const idx = Math.min(totalSteps - 1, Math.floor(progress * totalSteps));
  const step = history.steps[idx];
  return Object.freeze({
    t: progress,
    step: idx + 1,
    totalSteps,
    phase: step.phase,
    chapter: step.chapter,
    label: step.label,
    // fidelity (screen-replay): the last step is still being woven until t reaches 1.
    isFinal: false,
    isRepeat: step.isRepeat,
    hasOpenGap: step.kind === 'open-gap',
    weave: step.weave,
  });
}

/** Format static progress text (used under reduced motion and accessible announcements). */
export function replayProgressText(frame: Pick<ReplayFrame, 'step' | 'totalSteps' | 'label' | 'isFinal'>): string {
  if (frame.totalSteps === 0) return 'Complete';
  if (frame.isFinal) return `${frame.totalSteps} of ${frame.totalSteps} · Complete`;
  return `${frame.step} of ${frame.totalSteps} · ${frame.label}`;
}

/**
 * The journal's line while the cloth is being woven again (plate screen-replay:
 * "Weaving James 1…"): the chapter on the loom, a reread deepening, or the
 * facts of a pause before its linen. Null once complete, so the journal's own
 * sealed row returns.
 */
export function replayCaption(frame: Pick<ReplayFrame, 'phase' | 'chapter' | 'label' | 'isFinal'>, bookTitle: string): string | null {
  if (frame.isFinal || frame.phase === 'complete') return null;
  if (frame.phase === 'open-gap') return frame.label;
  if (frame.phase === 'warp' || frame.chapter <= 0) return `Weaving ${bookTitle}…`;
  if (frame.phase === 'repeat') return `Deepening ${bookTitle} ${frame.chapter}…`;
  return `Weaving ${bookTitle} ${frame.chapter}…`;
}

/** The journal's one replay control: what a press does now, and its accessible name. */
export interface ReplayControl {
  readonly action: 'pause' | 'resume' | 'replay';
  readonly label: string;
}

/**
 * The replay control for a playback status. While the cloth is being woven
 * (a fresh seal's reveal or a replay) it pauses and says so; paused, it
 * resumes; stopped or complete, it replays. The name always says what a
 * press will do, never what the control was before.
 */
export function replayControl(status: ReplayStatus): ReplayControl {
  if (status === 'resumed') return { action: 'pause', label: 'Pause the weaving' };
  if (status === 'paused') return { action: 'resume', label: 'Resume the weaving' };
  return { action: 'replay', label: 'Replay the weaving' };
}

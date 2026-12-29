import { sameVerse, type VerseId } from './readingPlace';

// study-notes S02: the JS side of following, pure so the suite runs it under node
// (test/followPause.test.ts). The UI thread reports each verse the follow line
// enters; after it has rested `pauseMs` the note follows and the sheet drops low.
// Proofreader F1: the UI thread can still report a verse a frame or two after
// following stopped (Close mid-fling, a full page), so both the report and the
// timer check `on` again: a late report never reopens or pulls back the sheet.

export interface FollowPauseOptions {
  pauseMs: number;
  /** The line has rested on a new verse. */
  onVerse: (id: VerseId) => void;
  /** And the sheet drops low. */
  drop: () => void;
  /**
   * The verse at the line now, read when the pause ends (device check: a fast fling's
   * last frames can miss the UI thread's report, so the reported verse may be one behind).
   */
  resolve?: () => VerseId | undefined;
}

export interface FollowPause {
  /** Following is on: open, docked, a single verse, no screen reader. Off clears any pending change. */
  setOn: (on: boolean) => void;
  isOn: () => boolean;
  /** The verse the sheet shows now. */
  setShown: (id: VerseId | null) => void;
  /** The line entered this verse (undefined: no such verse). */
  lineMoved: (id: VerseId | undefined) => void;
  /**
   * The page has come to rest (a drag or a fling ended, a full page closed) with the line
   * on this verse: follow it after the pause unless it is the one shown or already pending.
   */
  settle: (id: VerseId | undefined) => void;
  /** Back from a full page: catch up with the line immediately (0 ms delay) unless already shown or undefined. */
  catchUp: (id: VerseId | undefined) => void;
  /** Drops a pending change. */
  clear: () => void;
}

export function followPause({ pauseMs, onVerse, drop, resolve }: FollowPauseOptions): FollowPause {
  let on = false;
  let shown: VerseId | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: VerseId | null = null;
  const clear = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    pending = null;
  };
  const lineMoved = (id: VerseId | undefined) => {
    clear();
    if (!on || !id || sameVerse(id, shown)) return; // stopped, or back on the verse shown
    pending = id;
    timer = setTimeout(() => {
      timer = null;
      pending = null;
      if (!on) return;
      const at = resolve?.() ?? id;
      if (sameVerse(at, shown)) return;
      onVerse(at);
      drop();
    }, pauseMs);
  };
  return {
    setOn: (next) => {
      on = next;
      if (!next) clear();
    },
    isOn: () => on,
    setShown: (id) => {
      shown = id;
    },
    lineMoved,
    settle: (id) => {
      if (!on || !id) return;
      if (sameVerse(id, shown)) {
        clear();
        return;
      }
      if (pending && sameVerse(pending, id)) return;
      lineMoved(id);
    },
    catchUp: (id) => {
      clear();
      if (!id || sameVerse(id, shown)) return;
      onVerse(id);
      drop();
    },
    clear,
  };
}

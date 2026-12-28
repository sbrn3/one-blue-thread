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
}

export interface FollowPause {
  /** Following is on: open, docked, a single verse, no screen reader. Off clears any pending change. */
  setOn: (on: boolean) => void;
  isOn: () => boolean;
  /** The verse the sheet shows now. */
  setShown: (id: VerseId | null) => void;
  /** The line entered this verse (undefined: no such verse). */
  lineMoved: (id: VerseId | undefined) => void;
  /** Drops a pending change. */
  clear: () => void;
}

export function followPause({ pauseMs, onVerse, drop }: FollowPauseOptions): FollowPause {
  let on = false;
  let shown: VerseId | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clear = () => {
    if (timer) clearTimeout(timer);
    timer = null;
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
    lineMoved: (id) => {
      clear();
      if (!on || !id || sameVerse(id, shown)) return; // stopped, or back on the verse shown
      timer = setTimeout(() => {
        timer = null;
        if (!on) return;
        onVerse(id);
        drop();
      }, pauseMs);
    },
    clear,
  };
}

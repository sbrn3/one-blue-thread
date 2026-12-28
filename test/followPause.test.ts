import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followPause } from '../src/flow/followPause';

// study-notes S02: the note follows after the line rests 180 ms, and never once
// following has stopped (proofreader F1: Close mid-fling, a full page).
const v = (verse: number) => ({ book: 'JHN', chapter: 4, verse });

describe('followPause (study-notes S02)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const make = () => {
    const onVerse = vi.fn();
    const drop = vi.fn();
    const p = followPause({ pauseMs: 180, onVerse, drop });
    p.setShown(v(9));
    p.setOn(true);
    return { p, onVerse, drop };
  };

  it('follows a new verse 180 ms after the line last entered it, and drops the sheet', () => {
    const { p, onVerse, drop } = make();
    p.lineMoved(v(10));
    vi.advanceTimersByTime(179);
    expect(onVerse).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onVerse).toHaveBeenCalledWith(v(10));
    expect(drop).toHaveBeenCalledTimes(1);
  });

  it('a new verse restarts the pause; only the last one is followed', () => {
    const { p, onVerse } = make();
    p.lineMoved(v(10));
    vi.advanceTimersByTime(100);
    p.lineMoved(v(11));
    vi.advanceTimersByTime(100);
    expect(onVerse).not.toHaveBeenCalled();
    vi.advanceTimersByTime(80);
    expect(onVerse).toHaveBeenCalledTimes(1);
    expect(onVerse).toHaveBeenCalledWith(v(11));
  });

  it('back on the verse shown: nothing changes', () => {
    const { p, onVerse, drop } = make();
    p.lineMoved(v(10));
    p.lineMoved(v(9));
    vi.advanceTimersByTime(500);
    expect(onVerse).not.toHaveBeenCalled();
    expect(drop).not.toHaveBeenCalled();
  });

  it('F1: a late report after Close starts nothing', () => {
    const { p, onVerse, drop } = make();
    p.setOn(false); // closed
    p.lineMoved(v(12));
    vi.advanceTimersByTime(200);
    expect(onVerse).not.toHaveBeenCalled();
    expect(drop).not.toHaveBeenCalled();
  });

  it('F1: a full page (paused) cancels a pending change and drops later reports', () => {
    const { p, onVerse } = make();
    p.lineMoved(v(12));
    vi.advanceTimersByTime(100);
    p.setOn(false); // a Background page fills the screen
    vi.advanceTimersByTime(200);
    p.lineMoved(v(13));
    vi.advanceTimersByTime(200);
    expect(onVerse).not.toHaveBeenCalled();
  });

  it('an unknown index starts nothing', () => {
    const { p, onVerse } = make();
    p.lineMoved(undefined);
    vi.advanceTimersByTime(200);
    expect(onVerse).not.toHaveBeenCalled();
  });
});

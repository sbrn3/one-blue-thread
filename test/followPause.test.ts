import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followPause } from '../src/read/followPause';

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

// study-notes S02 device check 5: a fast fling's last frames can miss the UI thread,
// so the rest re-reads the line from the final offset.
describe('followPause at rest (study-notes S02, device check 5)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('the pause ends on the verse at the line now, not the last one reported', () => {
    const onVerse = vi.fn();
    let line = v(17);
    const p = followPause({ pauseMs: 180, onVerse, drop: vi.fn(), resolve: () => line });
    p.setShown(v(9));
    p.setOn(true);
    p.lineMoved(v(17));
    line = v(18); // the fling's last frames went unreported
    vi.advanceTimersByTime(180);
    expect(onVerse).toHaveBeenCalledWith(v(18));
  });

  it('settle at rest starts the pause for an unreported verse', () => {
    const onVerse = vi.fn();
    const p = followPause({ pauseMs: 180, onVerse, drop: vi.fn() });
    p.setShown(v(17));
    p.setOn(true);
    p.settle(v(18));
    vi.advanceTimersByTime(180);
    expect(onVerse).toHaveBeenCalledWith(v(18));
  });

  it('settle keeps a pending change on the same verse, and cancels one when back on the shown verse', () => {
    const onVerse = vi.fn();
    const p = followPause({ pauseMs: 180, onVerse, drop: vi.fn() });
    p.setShown(v(9));
    p.setOn(true);
    p.lineMoved(v(10));
    vi.advanceTimersByTime(100);
    p.settle(v(10)); // same: the timer is not restarted
    vi.advanceTimersByTime(80);
    expect(onVerse).toHaveBeenCalledTimes(1);
    p.setShown(v(10));
    p.lineMoved(v(11));
    p.settle(v(10)); // the page came back to the verse shown
    vi.advanceTimersByTime(300);
    expect(onVerse).toHaveBeenCalledTimes(1);
  });

  it('device check 2b: back from a full page, the note catches up with the line, the page is not moved', () => {
    // A fling to 35 then a full page at once: the pause never ended on the sheet's 4:9.
    const onVerse = vi.fn();
    const p = followPause({ pauseMs: 180, onVerse, drop: vi.fn() });
    p.setShown(v(9));
    p.setOn(true);
    p.lineMoved(v(30));
    p.setOn(false); // Background opens: pending dropped
    vi.advanceTimersByTime(300);
    expect(onVerse).not.toHaveBeenCalled();
    p.setOn(true); // Back
    p.settle(v(35));
    vi.advanceTimersByTime(180);
    expect(onVerse).toHaveBeenCalledWith(v(35));
  });

  it('settle does nothing while following is off', () => {
    const onVerse = vi.fn();
    const p = followPause({ pauseMs: 180, onVerse, drop: vi.fn() });
    p.setShown(v(9));
    p.settle(v(20));
    vi.advanceTimersByTime(300);
    expect(onVerse).not.toHaveBeenCalled();
  });

  it('catchUp updates the verse and drops immediately with 0 ms delay', () => {
    const onVerse = vi.fn();
    const drop = vi.fn();
    const p = followPause({ pauseMs: 180, onVerse, drop });
    p.setShown(v(9));
    p.catchUp(v(35));
    expect(onVerse).toHaveBeenCalledTimes(1);
    expect(onVerse).toHaveBeenCalledWith(v(35));
    expect(drop).toHaveBeenCalledTimes(1);
  });

  it('catchUp clears any pending timer and is a no-op when back on shown verse or undefined', () => {
    const onVerse = vi.fn();
    const drop = vi.fn();
    const p = followPause({ pauseMs: 180, onVerse, drop });
    p.setShown(v(9));
    p.setOn(true);
    p.lineMoved(v(20));
    p.catchUp(v(9));
    vi.advanceTimersByTime(300);
    expect(onVerse).not.toHaveBeenCalled();
    expect(drop).not.toHaveBeenCalled();

    p.lineMoved(v(21));
    p.catchUp(undefined);
    vi.advanceTimersByTime(300);
    expect(onVerse).not.toHaveBeenCalled();
    expect(drop).not.toHaveBeenCalled();
  });

  it('catchUp cancels a pending timer and follows the new verse immediately without firing the timer again', () => {
    const onVerse = vi.fn();
    const drop = vi.fn();
    const p = followPause({ pauseMs: 180, onVerse, drop });
    p.setShown(v(9));
    p.setOn(true);
    p.lineMoved(v(20));
    p.catchUp(v(35));
    expect(onVerse).toHaveBeenCalledTimes(1);
    expect(onVerse).toHaveBeenCalledWith(v(35));
    expect(drop).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(300);
    expect(onVerse).toHaveBeenCalledTimes(1);
    expect(drop).toHaveBeenCalledTimes(1);
  });
});

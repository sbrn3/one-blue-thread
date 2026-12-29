import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { verseIndexAt } from '../study/verseNotes';
import { useMotion } from '../ui/motion';
import { followPause, type FollowPause } from './followPause';
import { sameVerse, type VerseBox, type VerseId } from './readingPlace';

/** study-notes Follow line: this far below the scroll viewport's top (dp). */
export const FOLLOW_LINE = 94;
/** A tapped or stepped verse is scrolled to this far below the top (dp). */
export const STEP_TOP = 54;
/** The note changes this long after the line last entered a new verse. */
export const FOLLOW_PAUSE_MS = 180;

export interface NotesFollowInputs {
  /** The docked verse sheet is up over the live page. */
  open: boolean;
  /** Not following: a full page, a selected range, or no measured boxes yet. */
  paused: boolean;
  /** The sheet's verse (null for a range): the one tinted. */
  verse: VerseId | null;
  /** The sitting's boxes in scroll-content coordinates, or null until all are measured. */
  boxes: () => VerseBox[] | null;
  /** Scripture's top in scroll-content coordinates (the tint sits inside ScriptureZone). */
  origin: () => number;
  scrollTo: (y: number, animated: boolean) => void;
  /** The page's scroll offset now (read on the JS thread at rest). */
  offset: () => number;
  /** The line has rested on a new verse: the note follows it. */
  onVerse: (id: VerseId) => void;
}

/** The screen reader's live state: with one on, the note never follows a scroll. */
function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled().then((v) => {
      if (live) setOn(v);
    });
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return on;
}

/**
 * study-notes S02: the note keeps up with the reading.
 *
 * Per scroll frame `onFrame` runs on the UI thread only: a binary search of the
 * verse tops (verseIndexAt) and a shared-value write that moves the tint. JS
 * runs only when the follow line enters a new verse (one runOnJS), and once
 * more when it has rested there FOLLOW_PAUSE_MS, to change the note and drop
 * the sheet low. No React render happens per frame.
 */
export function useNotesFollow({ open, paused, verse, boxes, origin, scrollTo, offset, onVerse }: NotesFollowInputs) {
  const { reduced } = useMotion();
  const screenReader = useScreenReader();
  const [low, setLow] = useState(false);

  const tops = useSharedValue<{ y: number; h: number }[]>([]);
  const originY = useSharedValue(0);
  const following = useSharedValue(false);
  // A tap or an arrow is moving the page: the line is not the reader's.
  const steering = useSharedValue(false);
  const current = useSharedValue(-1);

  const ids = useRef<VerseId[]>([]);
  // The tops again, on the JS thread, to find the verse at the line at rest.
  const topsJs = useRef<{ y: number }[]>([]);
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  const lineIndex = (y: number) => verseIndexAt(topsJs.current, y + FOLLOW_LINE);
  const verseRef = useRef(verse);
  verseRef.current = verse;
  const onVerseRef = useRef(onVerse);
  onVerseRef.current = onVerse;
  // The pause timer and its guards (src/read/followPause.ts): one per hook.
  const pauser = useRef<FollowPause | null>(null);
  if (!pauser.current) {
    pauser.current = followPause({
      pauseMs: FOLLOW_PAUSE_MS,
      onVerse: (id) => onVerseRef.current(id),
      drop: () => setLow(true),
      resolve: () => ids.current[lineIndex(offsetRef.current())],
    });
  }
  const pause = pauser.current;
  pause.setShown(verse);
  // Off at once on the render that closes or pauses, before any queued UI-thread report runs.
  if (!(open && !paused && verse !== null)) pause.setOn(false);
  const steer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearPause = () => pause.clear();

  const indexOf = (id: VerseId | null) => (id ? ids.current.findIndex((v) => sameVerse(v, id)) : -1);

  // The boxes, copied to the UI thread only while the sheet is open, at most once a frame.
  const boxesRef = useRef(boxes);
  boxesRef.current = boxes;
  const originRef = useRef(origin);
  originRef.current = origin;
  const frame = useRef<number | null>(null);
  const load = useCallback(() => {
    const b = boxesRef.current();
    if (!b) return false;
    ids.current = b.map((x) => ({ book: x.book, chapter: x.chapter, verse: x.verse }));
    tops.value = b.map((x) => ({ y: x.y, h: x.height }));
    topsJs.current = b.map((x) => ({ y: x.y }));
    originY.value = originRef.current();
    current.value = indexOf(verseRef.current);
    return true;
  }, [tops, originY, current]); // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = useCallback(() => {
    if (!open || frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      load();
    });
  }, [open, load]);
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    clearPause();
    if (steer.current) clearTimeout(steer.current);
  }, []);

  // Open, closed, paused, or a screen reader turned on: following starts or stops.
  useEffect(() => {
    if (open) load();
    const on = open && !paused && !screenReader && verse !== null;
    following.value = on;
    pause.setOn(on); // the JS guard: a late UI-thread report is dropped (proofreader F1)
    if (!open) {
      clearPause();
      setLow(false);
      current.value = -1;
    }
    if (paused || screenReader) clearPause();
  }, [open, paused, screenReader, verse, following, current, load]);
  // A new verse (tapped, stepped or followed) is the one tinted.
  const verseKey = verse ? `${verse.chapter}:${verse.verse}` : '';
  useEffect(() => {
    clearPause();
    current.value = open ? indexOf(verse) : -1;
  }, [verseKey, open]); // eslint-disable-line react-hooks/exhaustive-deps

  // JS, once per verse the line enters.
  const lineMoved = useCallback((i: number) => pause.lineMoved(ids.current[i]), [pause]);

  const onFrame = useCallback(
    (y: number) => {
      'worklet';
      if (!following.value || steering.value) return;
      const i = verseIndexAt(tops.value, y + FOLLOW_LINE);
      if (i < 0 || i === current.value) return;
      current.value = i;
      runOnJS(lineMoved)(i);
    },
    [following, steering, tops, current, lineMoved],
  );
  /** The reader's own hand: a tap's or an arrow's scroll gives way to it. */
  const onDrag = useCallback(() => {
    'worklet';
    steering.value = false;
  }, [steering]);

  /** Scrolls a verse to STEP_TOP below the top (no animation under reduce motion). Never drops the sheet. False until the boxes are measured. */
  const goTo = useCallback(
    (id: VerseId): boolean => {
      const b = boxesRef.current();
      if (!b) return false;
      if (ids.current.length !== b.length) load();
      const box = b.find((x) => sameVerse(x, id));
      if (!box) return false;
      clearPause();
      current.value = indexOf(id);
      steering.value = true;
      if (steer.current) clearTimeout(steer.current);
      steer.current = setTimeout(() => {
        steer.current = null;
        steering.value = false;
      }, reduced ? 80 : 700);
      scrollTo(Math.max(0, box.y - STEP_TOP), !reduced);
      return true;
    },
    [reduced, scrollTo, load, current, steering], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const tintStyle = useAnimatedStyle(() => {
    const b = current.value >= 0 ? tops.value[current.value] : undefined;
    if (!b) return { opacity: 0, top: 0, height: 0 };
    return { opacity: 1, top: b.y - originY.value, height: b.h };
  });

  /**
   * At rest (a drag or fling ended, a full page closed): the verse at the line from the
   * final offset, whatever frames the UI thread missed. Never during a tap's or an arrow's scroll.
   */
  const settle = useCallback(
    (y?: number) => {
      if (!pause.isOn() || steering.value) return;
      const i = lineIndex(y ?? offsetRef.current());
      if (i < 0) return;
      current.value = i;
      pause.settle(ids.current[i]);
    },
    [pause, steering, current], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const raise = useCallback(() => setLow(false), []);
  /** Back from a full study page: catch up with the line immediately in the same event batch. */
  const catchUp = useCallback(
    (y?: number) => {
      if (!open || screenReader || verseRef.current === null || steering.value) return;
      if (ids.current.length === 0) load();
      const i = lineIndex(y ?? offsetRef.current());
      if (i < 0) return;
      current.value = i;
      pause.catchUp(ids.current[i]);
    },
    [open, screenReader, load, current, steering, pause], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return { onFrame, onDrag, tintStyle, goTo, settle, catchUp, refresh, low, raise, screenReader };
}

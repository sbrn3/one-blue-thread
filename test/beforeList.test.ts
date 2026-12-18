import { describe, expect, it } from 'vitest';
import { BEFORE_ORDER, bodyMount, buildBeforeYouRead, withFinished, type BeforeInput } from '../src/flow/beforeList';

const NONE: BeforeInput = { lapse: null, probe: null };
const PROBE = { book: 'romans', chapter: 7, verseStart: 24, verseEnd: 25 };
const ALL: BeforeInput = { lapse: 'one_question', probe: PROBE };

describe('Before you read (S06, narrowed in interface-audit S11)', () => {
  it('holds just the two eligible activities: the lapse check-in and the E9 probe', () => {
    expect(BEFORE_ORDER).toEqual(['lapse', 'probe']);
    expect(buildBeforeYouRead(ALL).map((i) => i.kind)).toEqual(['lapse', 'probe']);
  });

  it('renders nothing on a quiet day: no empty wrapper', () => {
    expect(buildBeforeYouRead(NONE)).toEqual([]);
    expect(withFinished(buildBeforeYouRead(NONE), {})).toEqual([]);
  });

  it('shows a lapse alone, and the separate E9 probe alone', () => {
    expect(buildBeforeYouRead({ ...NONE, lapse: 'offramp' }).map((i) => i.kind)).toEqual(['lapse']);
    expect(buildBeforeYouRead({ ...NONE, probe: PROBE }).map((i) => i.kind)).toEqual(['probe']);
  });

  it('opens the lapse and the probe, as the lab measured them', () => {
    const open = Object.fromEntries(buildBeforeYouRead(ALL).map((i) => [i.kind, i.startsOpen]));
    expect(open).toEqual({ lapse: true, probe: true });
  });

  it('labels each clearly when due', () => {
    const [lapse, probe] = buildBeforeYouRead(ALL);
    expect(lapse).toMatchObject({ title: 'A check-in', detail: 'One question, asked once', action: 'Open' });
    expect(probe).toMatchObject({ title: "Yesterday's reading", detail: 'Romans 7:24–25', action: 'Open' });
  });

  it('never titles the probe "Recall": that word belongs to Memory', () => {
    expect(buildBeforeYouRead(ALL).some((i) => /recall/i.test(i.title))).toBe(false);
  });

  it('has no probe on day 1', () => {
    expect(buildBeforeYouRead({ ...ALL, probe: null }).map((i) => i.kind)).toEqual(['lapse']);
  });

  it('carries no memory or update rows, whatever else the day holds', () => {
    const kinds = buildBeforeYouRead(ALL).map((i) => i.kind as string);
    expect(kinds).not.toContain('memory');
    expect(kinds).not.toContain('whatsNew');
  });

  it('never unmounts a body that has been open, so a graded probe cannot be graded twice', () => {
    expect(bodyMount(false, false, false)).toBe('none'); // folded, never opened
    expect(bodyMount(true, false, false)).toBe('shown'); // starts open
    expect(bodyMount(false, true, true)).toBe('shown'); // unpicking its stitch
    expect(bodyMount(false, false, true)).toBe('hidden'); // folded after opening: still mounted
  });

  it('keeps finished items in place as done rows, even once they leave the input', () => {
    const items = buildBeforeYouRead(ALL);
    const lapse = items[0];
    const afterDismiss = buildBeforeYouRead({ ...ALL, lapse: null });
    const merged = withFinished(afterDismiss, { lapse });
    expect(merged.map((i) => i.kind)).toEqual(['lapse', 'probe']);
    expect(merged[0]).toMatchObject({ done: true, startsOpen: false, detail: 'Answered' });
    expect(merged[1].done).toBe(false);
  });
});

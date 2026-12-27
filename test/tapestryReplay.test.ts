import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Log } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { readWeaveEvents, type WeaveEvent } from '../src/log/tapestry';
import {
  MAX_PREVIOUS_FACTS,
  MAX_REPEAT_COUNT,
  awayFor,
  daysAway,
  journalSnapshot,
  project,
  weaveOf,
  type Canon,
} from '../src/tapestry/history';
import { jamesCloth } from '../src/tapestry/james';
import {
  MAX_REPLAY_MS,
  MAX_REPLAY_STEPS,
  SEAL_GAP_PAUSE_MS,
  SEAL_REVEAL_MS,
  createReplayHistory,
  initialReplayState,
  previewAt,
  reduceReplay,
  replayDurationMs,
  replayFromHistory,
  replayFromSnapshot,
  sealStart,
  stepWeave,
  replayCaption,
  replayControl,
  replayProgressText,
} from '../src/tapestry/replay';
import {
  MAX_REPEAT_WASH,
  clothKey,
  clothScene,
  drawsOf,
  groupsOf,
  repeatWashAlpha,
  type Scene,
} from '../src/tapestry/scene';
import { fellRuns, revealOf, revealShape, shuttleAt } from '../src/tapestry/reveal';
import { VALLEY, valleyCloth } from '../src/tapestry/valley';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import { openTestDb } from './util/testDb';

// tapestry-art S08 — see the story again.
// Verifies partial repeat vs adjacent split sitting, capped wash and running
// seam embroidery (preserving linen repairs), exact prefix & final replay
// state, open gap before repair, long-history bounds, state transitions
// (stopped/paused/resumed/complete), reduced motion, and zero event writes.

const canon: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };
const ROOT = join(__dirname, '..');

let nextId = 1;
function ev(
  date: string,
  chapter: number,
  range: [number, number] | null,
  book = 'james',
  sitting = 0,
  hour = 7,
): WeaveEvent {
  return {
    id: nextId++,
    ts: Date.parse(`${date}T${String(hour).padStart(2, '0')}:15:00Z`),
    tz_offset: 0,
    local_date: date,
    book,
    chapter,
    sitting,
    verse_first: range ? range[0] : null,
    verse_last: range ? range[1] : null,
  };
}

function makeScene(events: readonly WeaveEvent[], book = 'james', chapter = 1): Scene {
  const h = project(events, canon);
  const b = h.books.get(book)!;
  const w = weaveOf(b, canon, awayFor(b, h, daysAway(events)));
  const scene = book === 'ecclesiastes' ? valleyCloth(w) : jamesCloth(w);
  expect(scene).not.toBeNull();
  return scene!;
}

describe('repeat classification: intersecting coverage vs split sitting (S08)', () => {
  it('never mistakes the second sitting of a split chapter for a second reading', () => {
    const events = [
      ev('2026-12-01', 1, [1, 12], 'james', 0),
      ev('2026-12-02', 1, [13, 27], 'james', 1),
    ];
    const h = project(events, canon);
    const james = h.books.get('james')!;
    const [first, second] = james.contributions;

    expect(first.repeated).toEqual([]);
    expect(first.repeatCount).toBe(0);
    expect(first.previous).toEqual([]);

    expect(second.repeated).toEqual([]);
    expect(second.repeatCount).toBe(0);
    expect(second.previous).toEqual([]);
    expect(second.fresh).toHaveLength(15);

    const w = weaveOf(james, canon);
    expect(w.repeats).toBeUndefined();
    const scene = jamesCloth(w);
    expect(scene.repeats).toBeUndefined();
    expect(groupsOf(scene.root).some((g) => g.id === 'repeats')).toBe(false);
  });

  it('classifies only intersecting known verse coverage as repeat and keeps previous facts', () => {
    const events = [
      ev('2026-12-01', 1, [1, 15], 'james', 0, 6), // dawn
      ev('2026-12-02', 1, null, 'james', 0, 12), // unknown range: never a repeat
      ev('2026-12-03', 1, [10, 27], 'james', 1, 21), // partial overlap: 10..15 repeat, 16..27 fresh
    ];
    const h = project(events, canon);
    const james = h.books.get('james')!;
    const [a, unknown, b] = james.contributions;

    expect(unknown.kind).toBe('unavailable');
    expect(unknown.repeated).toEqual([]);
    expect(unknown.repeatCount).toBe(0);
    expect(unknown.previous).toEqual([]);

    expect(b.repeated).toEqual([10, 11, 12, 13, 14, 15]);
    expect(b.fresh).toEqual(Array.from({ length: 12 }, (_, i) => 16 + i));
    expect(b.repeatCount).toBe(1);
    expect(b.previous).toEqual([{ eventId: a.eventId, localDate: '2026-12-01', dye: 'dawn' }]);

    const w = weaveOf(james, canon);
    expect(w.repeats).toHaveLength(1);
    expect(w.repeats![0]).toEqual({
      chapter: 1,
      verses: [10, 11, 12, 13, 14, 15],
      counts: [1, 1, 1, 1, 1, 1],
      count: 1,
      previous: [{ eventId: a.eventId, localDate: '2026-12-01', dye: 'dawn' }],
    });
  });

  it('bounds repeat count and previous seal facts even after many rereads', () => {
    const events: WeaveEvent[] = [];
    for (let i = 0; i < 14; i++) {
      const day = String(1 + i).padStart(2, '0');
      events.push(ev(`2026-12-${day}`, 1, [1, 10], 'james', 0, 8));
    }
    const h = project(events, canon);
    const james = h.books.get('james')!;
    const last = james.contributions[james.contributions.length - 1];
    expect(last.repeatCount).toBe(MAX_REPEAT_COUNT);
    expect(last.previous.length).toBeLessThanOrEqual(MAX_PREVIOUS_FACTS);

    const w = weaveOf(james, canon);
    expect(w.repeats![0].count).toBe(MAX_REPEAT_COUNT);
    expect(w.repeats![0].counts.every((c) => c === MAX_REPEAT_COUNT)).toBe(true);
    expect(w.repeats![0].previous.length).toBeLessThanOrEqual(MAX_PREVIOUS_FACTS);
  });
});

describe('repeat darkening wash and seam embroidery (S08)', () => {
  it('darkens only intersecting fibres with a capped wash and adds dashed seam embroidery', () => {
    const partial = [
      ev('2026-12-01', 1, [1, 27]),
      ev('2026-12-02', 1, [1, 13]), // roughly left half only
    ];
    const scene = makeScene(partial, 'james');
    expect(scene.repeats).toHaveLength(1);
    const rep = scene.repeats![0];
    expect(rep.chapter).toBe(1);
    expect(rep.count).toBe(1);
    expect(rep.washAlpha).toBeCloseTo(repeatWashAlpha(1), 6);
    expect(rep.washAlpha).toBeLessThanOrEqual(MAX_REPEAT_WASH);

    // Horizontal interval stays strictly inside the repeated left half.
    expect(rep.intervals).toHaveLength(1);
    expect(rep.intervals[0][0]).toBe(0);
    expect(rep.intervals[0][1]).toBeLessThan(400);

    // Embroidery has running dashed stitches along the seam and gold ornaments.
    const groups = groupsOf(scene.root);
    const embroidery = groups.find((g) => g.id === 'repeat/embroidery/1');
    expect(embroidery).toBeDefined();
    const draws = drawsOf(embroidery!);
    expect(draws.some((d) => d.style === 'stroke' && d.dash && d.dash[0] === 5 && d.dash[1] === 3)).toBe(true);
    expect(draws.some((d) => d.style === 'stroke' && d.paint === '#ffcc6a')).toBe(true);
  });

  it('multiplies the study’s plum over a second reading, as loom.js fabricFor (plates j-reread, e-reread)', () => {
    for (const book of ['james', VALLEY.book]) {
      const whole: [number, number] = [1, book === 'james' ? 27 : 18];
      const scene = makeScene([ev('2026-12-01', 1, whole, book), ev('2026-12-02', 1, whole, book)], book);
      const wash = drawsOf(groupsOf(scene.root).find((g) => g.id === 'repeat/wash/1/1')!);
      expect(wash.map((d) => [d.paint, d.alpha, d.blend])).toEqual([['#542469', 0.24, 'multiply']]);
      // Nothing else on the cloth multiplies, and the renderer draws the blend.
      expect(drawsOf(scene.root).filter((d) => d.blend)).toHaveLength(1);
    }
    const renderer = readFileSync(join(__dirname, '../src/ui/art/Tapestry.tsx'), 'utf8');
    expect(renderer).toMatch(/node\.blend === 'multiply'\) paint\.setBlendMode\(BlendMode\.Multiply\)/);
  });

  it('caps the wash alpha across repeated passes', () => {
    expect(repeatWashAlpha(0)).toBe(0);
    expect(repeatWashAlpha(1)).toBeGreaterThan(0);
    expect(repeatWashAlpha(2)).toBeGreaterThan(repeatWashAlpha(1));
    expect(repeatWashAlpha(3)).toBe(MAX_REPEAT_WASH);
    expect(repeatWashAlpha(99)).toBe(MAX_REPEAT_WASH);
  });

  it('preserves linen repair shapes and dates by excluding repairs from repeat wash and embroidery', () => {
    const events = [
      ev('2026-12-01', 1, [1, 27]),
      // 3-day gap: 2026-12-02 .. 2026-12-04
      ev('2026-12-05', 2, [1, 26]),
      // Partial reread of chapter 1
      ev('2026-12-06', 1, [1, 20]),
    ];
    const scene = makeScene(events, 'james');
    expect(scene.repairs).toHaveLength(1);
    expect(scene.repeats).toHaveLength(1);

    const repair = scene.repairs![0];
    const groups = groupsOf(scene.root);
    const washGroup = groups.find((g) => g.id === 'repeat/wash/1/1');
    const embroideryGroup = groups.find((g) => g.id === 'repeat/embroidery/1');
    expect(washGroup?.exclude).toContain(repair.d);
    expect(embroideryGroup?.exclude).toContain(repair.d);
    // Repair facts remain untouched.
    expect(repair.from).toBe('2026-12-02');
    expect(repair.to).toBe('2026-12-04');
    expect(repair.days).toBe(3);
    expect(repair.open).toBe(false);
  });

  it('works identically for Ecclesiastes valley and changes clothKey when repeats appear', () => {
    const first = [ev('2026-12-01', 1, [1, 18], VALLEY.book)];
    const withRepeat = [...first, ev('2026-12-02', 1, [1, 9], VALLEY.book)];
    const s1 = makeScene(first, VALLEY.book);
    const s2 = makeScene(withRepeat, VALLEY.book);
    expect(s1.repeats).toBeUndefined();
    expect(s2.repeats).toHaveLength(1);

    const h1 = project(first, canon);
    const h2 = project(withRepeat, canon);
    const k1 = clothKey(weaveOf(h1.books.get(VALLEY.book)!, canon), 1);
    const k2 = clothKey(weaveOf(h2.books.get(VALLEY.book)!, canon), 1);
    expect(k2).not.toBe(k1);
  });
});

describe('replay timeline: previewAt, open gap before repair, exact final state (S08)', () => {
  it('shows recorded intervals in order including the open gap before its repair, and final equals normal projection', () => {
    const events = [
      ev('2026-12-01', 1, [1, 12], 'james', 0),
      ev('2026-12-02', 1, [13, 27], 'james', 1),
      // 3 missed days: 2026-12-03 .. 2026-12-05
      ev('2026-12-06', 2, [1, 26], 'james', 0),
      ev('2026-12-07', 1, [1, 12], 'james', 0), // reread half ch 1
    ];
    const replay = createReplayHistory(events, 'james', canon);
    expect(replay.steps.map((s) => s.phase)).toEqual(['weave', 'weave', 'open-gap', 'repair', 'repeat']);

    // Bare warp at t = 0
    const start = previewAt(replay, 0);
    expect(start.phase).toBe('warp');
    expect(start.weave.chapters).toEqual([]);
    expect(start.isFinal).toBe(false);
    expect(Object.isFrozen(start)).toBe(true);
    expect(Object.isFrozen(start.weave)).toBe(true);

    // Step 1: ch 1 verses 1..12 only
    const f1 = previewAt(replay, 0.05);
    expect(f1.phase).toBe('weave');
    expect(f1.weave.chapters[0].covered).toHaveLength(12);
    expect(f1.weave.repeats).toBeUndefined();

    // Step 2: ch 1 complete, still NO repeat (split sitting!)
    const f2 = previewAt(replay, 0.25);
    expect(f2.phase).toBe('weave');
    expect(f2.weave.chapters[0].covered).toHaveLength(27);
    expect(f2.weave.repeats).toBeUndefined();
    expect(f2.weave.repairs).toBeUndefined();

    // Step 3: open-gap BEFORE repair closes
    const f3 = previewAt(replay, 0.45);
    expect(f3.phase).toBe('open-gap');
    expect(f3.hasOpenGap).toBe(true);
    expect(f3.weave.repairs).toHaveLength(1);
    expect(f3.weave.repairs![0]).toMatchObject({ from: '2026-12-03', to: '2026-12-05', days: 3, open: true });
    expect(f3.weave.chapters).toHaveLength(1);

    // Step 4: returning seal closes the repair as undyed linen
    const f4 = previewAt(replay, 0.65);
    expect(f4.phase).toBe('repair');
    expect(f4.weave.repairs).toHaveLength(1);
    expect(f4.weave.repairs![0].open).toBe(false);
    expect(f4.weave.chapters).toHaveLength(2);

    // Step 5: reread deepens only ch 1 verses 1..12
    const f5 = previewAt(replay, 0.85);
    expect(f5.phase).toBe('repeat');
    expect(f5.isRepeat).toBe(true);
    expect(f5.weave.repeats![0].verses).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));

    // Final frame EXACTLY equals normal journal projection
    const normal = journalSnapshot(events, { day: '2026-12-07', book: 'james', chapter: 1 }, canon);
    expect(normal.status).toBe('ready');
    const final = previewAt(replay, 1);
    expect(final.isFinal).toBe(true);
    expect(final.weave).toEqual(normal.status === 'ready' ? normal.weave : null);

    // Clamping out-of-range inputs
    expect(previewAt(replay, -5).t).toBe(0);
    expect(previewAt(replay, Number.NaN).t).toBe(0);
    expect(previewAt(replay, 42).isFinal).toBe(true);
  });

  it('bounds step count and total playback duration for long histories (e.g. 150 chapters)', () => {
    const events: WeaveEvent[] = [];
    let d = Date.parse('2026-01-01T12:00:00Z');
    for (let ch = 1; ch <= 150; ch++) {
      const date = new Date(d).toISOString().slice(0, 10);
      events.push(ev(date, ch, [1, 999], 'psalms', 0, 9));
      d += 86_400_000;
    }
    const replay = createReplayHistory(events, 'psalms', canon);
    expect(replay.rawStepCount).toBe(150);
    expect(replay.steps.length).toBeLessThanOrEqual(MAX_REPLAY_STEPS);
    expect(replay.durationMs).toBeLessThanOrEqual(MAX_REPLAY_MS);

    const normal = project(events, canon);
    const psalms = normal.books.get('psalms')!;
    const expected = weaveOf(psalms, canon, awayFor(psalms, normal, daysAway(events)));
    expect(previewAt(replay, 1).weave).toEqual(expected);

    expect(replayDurationMs(1, 0, 'seal')).toBe(SEAL_REVEAL_MS);
    expect(replayDurationMs(1, 1, 'seal')).toBe(SEAL_REVEAL_MS + SEAL_GAP_PAUSE_MS);
    expect(replayDurationMs(500, 50, 'replay')).toBeLessThanOrEqual(MAX_REPLAY_MS);
  });

  it('builds a matching replay timeline from a History or WeaveSnapshot alone', () => {
    const events = [
      ev('2026-12-01', 1, [1, 27], 'james'),
      ev('2026-12-05', 2, [1, 26], 'james'),
      ev('2026-12-06', 1, [1, 10], 'james'),
    ];
    const h = project(events, canon);
    const fromHist = replayFromHistory(h, 'james', canon);
    expect(previewAt(fromHist, 1).weave).toEqual(
      weaveOf(h.books.get('james')!, canon, awayFor(h.books.get('james')!, h, daysAway(events))),
    );

    const snap = weaveOf(h.books.get('james')!, canon, awayFor(h.books.get('james')!, h, daysAway(events)));
    const fromSnap = replayFromSnapshot(snap, 2);
    expect(fromSnap.steps.some((s) => s.phase === 'open-gap')).toBe(true);
    expect(fromSnap.steps.some((s) => s.phase === 'repeat')).toBe(true);
    expect(previewAt(fromSnap, 1).weave).toEqual(snap);
  });

  it('does not create a false gap when another book was sealed on the intervening day', () => {
    const events = [
      ev('2026-12-01', 1, [1, 27], 'james'),
      ev('2026-12-02', 1, [1, 18], 'ecclesiastes'),
      ev('2026-12-03', 2, [1, 26], 'james'),
    ];
    const replay = createReplayHistory(events, 'james', canon);
    expect(replay.steps.some((s) => s.phase === 'open-gap')).toBe(false);
    expect(previewAt(replay, 1).weave.repairs).toBeUndefined();
  });
});

describe('replay state machine: stopped, paused, resumed, complete & reduced motion (S08)', () => {
  it('supports start → pause (freeze) → resume → complete, and stop cancels to rest', () => {
    let s = initialReplayState(false);
    expect(s).toEqual({ status: 'stopped', progress: 1, mode: 'replay', reduced: false });

    s = reduceReplay(s, { type: 'start', mode: 'replay' });
    expect(s.status).toBe('resumed');
    expect(s.progress).toBe(0);

    s = reduceReplay(s, { type: 'tick', deltaMs: 2500, durationMs: 5000 });
    expect(s.status).toBe('resumed');
    expect(s.progress).toBeCloseTo(0.5, 6);

    // Pause freezes progress.
    s = reduceReplay(s, { type: 'pause' });
    expect(s.status).toBe('paused');
    const frozenAt = s.progress;
    s = reduceReplay(s, { type: 'tick', deltaMs: 4000, durationMs: 5000 });
    expect(s.status).toBe('paused');
    expect(s.progress).toBe(frozenAt);

    // Resume continues from frozen progress.
    s = reduceReplay(s, { type: 'resume' });
    expect(s.status).toBe('resumed');
    expect(s.progress).toBe(frozenAt);

    // Interrupting with stop resets to complete/rest.
    const stopped = reduceReplay(s, { type: 'stop' });
    expect(stopped.status).toBe('stopped');
    expect(stopped.progress).toBe(1);

    // Completing from resumed finishes at 1.
    s = reduceReplay(s, { type: 'tick', deltaMs: 3000, durationMs: 5000 });
    expect(s.status).toBe('complete');
    expect(s.progress).toBe(1);
  });

  it('skips playback immediately under reduced motion and formats static progress', () => {
    const start = reduceReplay(initialReplayState(true), { type: 'start', mode: 'replay' });
    expect(start).toEqual({ status: 'complete', progress: 1, mode: 'replay', reduced: true });

    const resumed = reduceReplay({ status: 'paused', progress: 0.4, mode: 'replay', reduced: false }, { type: 'resume', reduced: true });
    expect(resumed.status).toBe('complete');
    expect(resumed.progress).toBe(1);

    const replay = createReplayHistory([ev('2026-12-01', 1, [1, 27], 'james')], 'james', canon);
    expect(replayProgressText(previewAt(replay, 1))).toBe('1 of 1 · Complete');
  });
});

describe('safety invariants: stable event counts and zero side effects (S08)', () => {
  it('replaying and projecting leave the SQLite event count unchanged', () => {
    const db = openTestDb();
    migrate(db);
    const log = new Log({ db, buildSha: 'test-sha', now: () => Date.parse('2026-12-01T12:00:00Z') });
    log.write({ type: 'seal', book: 'james', chapter: 1, sitting: 0, verse_first: 1, verse_last: 12 });
    log.write({ type: 'seal', book: 'james', chapter: 1, sitting: 1, verse_first: 13, verse_last: 27 });
    log.write({ type: 'seal', book: 'james', chapter: 1, sitting: 0, verse_first: 1, verse_last: 10 });

    const before = db.all<{ c: number }>('SELECT COUNT(*) AS c FROM events')[0].c;
    const events = readWeaveEvents(db);
    const replay = createReplayHistory(events, 'james', canon);
    for (const t of [0, 0.2, 0.5, 0.8, 1]) {
      const f = previewAt(replay, t);
      jamesCloth(f.weave);
    }
    const after = db.all<{ c: number }>('SELECT COUNT(*) AS c FROM events')[0].c;
    expect(after).toBe(before);
    expect(before).toBe(3);
  });

  it('Tapestry.tsx and DismissalZone.tsx wire useMotion, Reanimated and optional callbacks with no side effects', () => {
    const tapestrySrc = readFileSync(join(ROOT, 'src/ui/art/Tapestry.tsx'), 'utf8');
    expect(tapestrySrc).toMatch(/useMotion\(/);
    expect(tapestrySrc).toMatch(/react-native-reanimated/);
    expect(tapestrySrc).toMatch(/cancelAnimation\(/);
    expect(tapestrySrc).not.toMatch(/expo-haptics|expo-notifications|log\.write|\.seal\(/);

    const dismissalSrc = readFileSync(join(ROOT, 'src/flow/DismissalZone.tsx'), 'utf8');
    // The control's names come from replay.ts replayControl (tested below), never hard-coded here.
    expect(dismissalSrc).toMatch(/const control = replayControl\(replayStatus\);/);
    expect(dismissalSrc).not.toMatch(/'Replay the weaving'|'Pause replay'|'Resume replay'/);
    expect(dismissalSrc).toMatch(/Stop replay/);
    expect(dismissalSrc).toMatch(/onReplayComplete\?:/);
    expect(dismissalSrc).toMatch(/onReplayCancel\?:/);
    expect(dismissalSrc).toMatch(/animateCloth/);
    expect(dismissalSrc).not.toMatch(/expo-haptics|expo-notifications|log\.write|\.seal\(/);
  });
});

// fidelity (plate screen-replay): the journal said "1 of 1 · Complete" while the
// only band was still half revealed. A step being woven is never final, and the
// sealed row reads "Weaving James 1…" until the last step has finished.
describe('replay progress while weaving (fidelity, screen-replay)', () => {
  it('is never complete before t reaches 1, even on the last (or only) step', () => {
    const one = createReplayHistory([ev('2026-12-01', 1, [1, 27], 'james')], 'james', canon);
    const mid = previewAt(one, 0.5);
    expect(mid.isFinal).toBe(false);
    expect(mid.phase).toBe('weave');
    expect(mid.chapter).toBe(1);
    expect(replayProgressText(mid)).toBe('1 of 1 · Chapter 1');
    expect(replayCaption(mid, 'James')).toBe('Weaving James 1…');
    // At t = 1 the journal's own sealed row returns.
    const done = previewAt(one, 1);
    expect(done.isFinal).toBe(true);
    expect(replayCaption(done, 'James')).toBeNull();
  });

  it('names each phase: bare warp, a chapter, a pause, the return and a reread', () => {
    const replay = createReplayHistory(
      [
        ev('2026-12-01', 1, [1, 27], 'james'),
        ev('2026-12-05', 2, [1, 26], 'james'),
        ev('2026-12-06', 1, [1, 12], 'james'),
      ],
      'james',
      canon,
    );
    const total = replay.steps.length;
    const at = (i: number) => previewAt(replay, (i + 0.5) / total);
    expect(replay.steps.map((st) => st.phase)).toEqual(['weave', 'open-gap', 'repair', 'repeat']);
    expect(replayCaption(previewAt(replay, 0), 'James')).toBe('Weaving James…');
    expect(replayCaption(at(0), 'James')).toBe('Weaving James 1…');
    expect(replayCaption(at(1), 'James')).toBe('3 days away · 2–4 December');
    expect(replayCaption(at(2), 'James')).toBe('Weaving James 2…');
    expect(replayCaption(at(3), 'James')).toBe('Deepening James 1…');
    for (let i = 0; i < total; i++) expect(at(i).isFinal, `step ${i}`).toBe(false);
  });

  it('the journal shows the caption in place of the sealed row while weaving, and a header icon for replay', () => {
    const zone = readFileSync(join(ROOT, 'src/flow/DismissalZone.tsx'), 'utf8');
    expect(zone).toMatch(/const replayLine = isAnimating && replayFrame \? replayCaption\(replayFrame, chapterBookName\(book\)\) : null;/);
    expect(zone).toMatch(/\{replayLine \? \(\s*<Text[^>]*accessibilityLiveRegion="polite">\s*\{replayLine\}/);
    // Replay, pause and resume are one icon at the journal's top right; reduced motion offers none.
    expect(zone).toMatch(/const REPLAY_ICON: Record<'pause' \| 'resume' \| 'replay', LineIconName> = \{ pause: 'pause', resume: 'play', replay: 'reset' \};/);
    expect(zone).toMatch(/onPress: control\.action === 'pause' \? replay\.pause : control\.action === 'resume' \? replay\.resume : handleReplay,/);
    expect(zone).toMatch(/label: control\.label,/);
    // One control on the journal. seal-flow S03: in the page header's right (plates C05, E11); inline only without a header.
    expect(zone).toMatch(/control=\{!onBack && hasTapestry && !reduced \? replayIcon : null\}/);
    expect(zone).toMatch(/hasTapestry && !reduced && endState \? \(\s*<IconButton accessibilityLabel=\{replayIcon\.label\} onPress=\{replayIcon\.onPress\}>/);
    expect(zone).toMatch(/<PageHeader title="Reading journal" onBack=\{onBack\} backLabel="Back to the reading" right=\{headerControl\}/);
    expect(zone).toMatch(/<IconButton accessibilityLabel=\{control\.label\} onPress=\{control\.onPress\}/);
    expect(zone).not.toMatch(/replayProgressText/);
  });
});

// Plate audit (2026-12-23): while a replay or a seal's reveal played, the
// control still read "Replay the weaving". Its name now always says what a
// press does at that moment.
describe('the replay control names what a press will do (accessibility)', () => {
  it('pauses while weaving, resumes once paused, and replays when stopped or complete', () => {
    expect(replayControl('resumed')).toEqual({ action: 'pause', label: 'Pause the weaving' });
    expect(replayControl('paused')).toEqual({ action: 'resume', label: 'Resume the weaving' });
    expect(replayControl('stopped')).toEqual({ action: 'replay', label: 'Replay the weaving' });
    expect(replayControl('complete')).toEqual({ action: 'replay', label: 'Replay the weaving' });
  });

  it('walks replay → pause → resume → done with the label following each state', () => {
    let st = initialReplayState();
    expect(replayControl(st.status).label).toBe('Replay the weaving');
    st = reduceReplay(st, { type: 'start', mode: 'replay' });
    expect(replayControl(st.status).label).toBe('Pause the weaving');
    st = reduceReplay(st, { type: 'pause' });
    expect(replayControl(st.status).label).toBe('Resume the weaving');
    st = reduceReplay(st, { type: 'resume' });
    expect(replayControl(st.status).label).toBe('Pause the weaving');
    st = reduceReplay(st, { type: 'complete' });
    expect(replayControl(st.status).label).toBe('Replay the weaving');
    // A seal's reveal plays too: the control pauses it.
    st = reduceReplay(st, { type: 'start', mode: 'seal' });
    expect(replayControl(st.status).label).toBe('Pause the weaving');
  });

  it('the journal and the open cloth both take the label from the live status', () => {
    const zone = readFileSync(join(ROOT, 'src/flow/DismissalZone.tsx'), 'utf8');
    // One stage holds both (seal handoff variant A): one control, from the live status.
    expect(zone.match(/replayControl\((?:replay\.)?replayStatus\)/g)).toHaveLength(1);
    expect(zone).toMatch(/const replay = useClothReplay\(onReplayComplete, onReplayCancel, sealed \? 'sealed' : 'open'\);/);
    // The heading's control is the live one: its accessible name is the computed label.
    expect(zone).toMatch(/<IconButton accessibilityLabel=\{control\.label\}/);
  });
});

// Emulator pass 8 (v8-rj-m.png): the linen wove in with the chapter before the
// pause, came out as its warp opened, and wove in again with the return.
describe('a full replay lays each pause’s linen with the return, never before (journal snapshot)', () => {
  const snapOf = (events: WeaveEvent[], book: string) => {
    const h = project(events, canon);
    return weaveOf(h.books.get(book)!, canon, awayFor(h.books.get(book)!, h, daysAway(events)));
  };
  const all: [number, number] = [1, 999];
  type Plan = [day: string, chapter: number, range?: [number, number], book?: string][];
  const CASES: [string, string, number, Plan, string[]][] = [
    ['one pause (James 5 on the device)', 'james', 5, [['01', 1], ['02', 2], ['06', 3], ['07', 4], ['08', 5]],
      ['Chapter 1', 'Chapter 2', '3 away', 'Returned 3', 'Chapter 4', 'Chapter 5']],
    ['several pauses', 'james', 5, [['01', 1], ['03', 2], ['04', 3], ['08', 4], ['11', 5]],
      ['Chapter 1', '1 away', 'Returned 2', 'Chapter 3', '3 away', 'Returned 4', '2 away', 'Returned 5']],
    ['a pause within one chapter', 'james', 3, [['01', 1], ['02', 2], ['03', 3, [1, 8]], ['06', 3, [9, 18]]],
      ['Chapter 1', 'Chapter 2', 'Chapter 3', '2 away', 'Returned 3']],
    ['two pauses within one chapter', 'james', 1, [['01', 1, [1, 9]], ['03', 1, [10, 18]], ['06', 1, [19, 27]]],
      ['Chapter 1', '1 away', 'Returned 1', '2 away', 'Returned 1']],
    ['a return that only rereads', 'james', 2, [['01', 1], ['02', 2], ['05', 2]],
      ['Chapter 1', 'Chapter 2', '2 away', 'Returned 2', 'Reread 2']],
    ['a return to an earlier chapter', 'james', 5, [['01', 3], ['04', 1], ['05', 2]],
      ['Chapter 1', 'Chapter 2', 'Chapter 3', '2 away', 'Returned 1']],
    ['a pause across panels, on the panel before it', 'psalms', 20, [['01', 19], ['02', 20], ['05', 21], ['06', 22]],
      ['Chapter 19', 'Chapter 20', '2 away', 'Returned 21']],
    ['a pause across panels, on the panel after it', 'psalms', 22, [['01', 19], ['02', 20], ['05', 21], ['06', 22]],
      ['Returned 21', 'Chapter 22']],
    ['a pause after another book', 'james', 2, [['01', 1], ['02', 1, all, 'ruth'], ['05', 2]],
      ['Chapter 1', '2 away', 'Returned 2']],
  ];

  it.each(CASES)('%s', (_name, book, panelChapter, plan, story) => {
    const events = plan.map(([day, chapter, range = all, b = book], i) => ev(`2026-12-${day}`, chapter, range, b, i));
    const snap = snapOf(events, book);
    const r = replayFromSnapshot(snap, panelChapter);
    const told = r.steps.map((s) => (s.phase === 'open-gap' ? s.label.replace(/ days? away.*/, ' away') : `${{ repair: 'Returned', repeat: 'Reread' }[s.phase as string] ?? 'Chapter'} ${s.chapter}`));
    expect(told).toEqual(story);
    // The end is the finished cloth, exactly.
    expect(r.steps[r.steps.length - 1].weave).toEqual(snap);
    expect(previewAt(r, 1).weave).toEqual(snap);

    const linen = (i: number) => (i < 0 ? [] : (r.steps[i].weave.repairs ?? []).filter((x) => !x.open).map((x) => x.from));
    const open = (i: number) => (r.steps[i].weave.repairs ?? []).filter((x) => x.open).map((x) => x.from);
    const pale = (i: number) => (i < 0 ? [] : (r.steps[i].weave.fades ?? []).map((f) => JSON.stringify(f)));
    const threads = (i: number) => (i < 0 ? [] : r.steps[i].weave.chapters.flatMap((c) => c.covered.map((v) => `${c.chapter}:${v}`)));
    r.steps.forEach((s, i) => {
      // Nothing once woven ever comes out again: threads, linen or paleness.
      expect(linen(i)).toEqual(expect.arrayContaining(linen(i - 1)));
      expect(pale(i)).toEqual(expect.arrayContaining(pale(i - 1)));
      expect(threads(i)).toEqual(expect.arrayContaining(threads(i - 1)));
      const fresh = linen(i).filter((x) => !linen(i - 1).includes(x));
      if (s.phase === 'open-gap') {
        // The pause changes nothing but its own warp.
        expect(open(i)).toHaveLength(1);
        expect([linen(i), pale(i), threads(i)]).toEqual([linen(i - 1), pale(i - 1), threads(i - 1)]);
      } else {
        expect(open(i)).toEqual([]);
        // Linen arrives only on a return, right after its own open warp (when there was cloth to open).
        expect(s.phase === 'repair').toBe(fresh.length > 0);
        if (fresh.length && i > 0) expect(open(i - 1)).toEqual(fresh);
      }
      // No threads are paler than the light of day before their pause's linen is laid.
      if (linen(i).length === 0) expect(pale(i)).toEqual([]);
    });
  });

  it('keeps each verse’s own light in a chapter parted by a pause', () => {
    const events = [ev('2026-12-01', 1, [1, 9], 'james', 0), ev('2026-12-04', 1, [10, 27], 'james', 1)];
    const snap = snapOf(events, 'james');
    const lit = { ...snap, chapters: snap.chapters.map((c) => ({ ...c, light: c.covered.map((v) => (v <= 9 ? ('dawn' as const) : ('night' as const))) })) };
    const first = replayFromSnapshot(lit, 1).steps[0].weave.chapters[0];
    expect(first.covered).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(first.light).toEqual(first.covered.map(() => 'dawn'));
  });

  it('a pause with no return yet opens once everything has landed', () => {
    const events = [ev('2026-12-01', 1, all, 'james'), ev('2026-12-02', 2, all, 'james'), ev('2026-12-02', 1, all, 'james')];
    const h = project(events, canon);
    const b = h.books.get('james')!;
    const snap = weaveOf(b, canon, awayFor(b, h, daysAway(events, '2026-12-06')));
    expect(snap.repairs?.map((x) => x.open)).toEqual([true]);
    const r = replayFromSnapshot(snap, 1);
    expect(r.steps.map((s) => s.phase)).toEqual(['weave', 'weave', 'repeat', 'open-gap']);
    expect(r.steps.slice(0, -1).some((s) => s.weave.repairs)).toBe(false);
    expect(previewAt(r, 1).weave).toEqual(snap);
  });
});

// Emulator pass 8 (v8-rest-z.png): while the second half of a chapter wove in,
// the rising line and the glint crossed the finished first half. The journal's
// timeline holds whole chapters, so its one step rose across every verse.
describe('a fresh seal weaves over the cloth that was on screen', () => {
  const weaveAt = (events: WeaveEvent[], today?: string) => {
    const h = project(events, canon);
    const b = h.books.get('james')!;
    return weaveOf(b, canon, awayFor(b, h, daysAway(events, today)));
  };

  it('a second sitting’s line and glint stay over the verses it adds', () => {
    const events = [ev('2026-12-01', 1, [1, 13], 'james', 0), ev('2026-12-01', 1, [14, 27], 'james', 1)];
    const before = weaveAt(events.slice(0, 1));
    const history = replayFromSnapshot(weaveAt(events), 1);
    const cut = (13 / 27) * 760;
    const reveal = (sealed: Parameters<typeof stepWeave>[2]) => {
      const { prev, next, chapter } = stepWeave(history, sealStart(history, before), sealed);
      return revealOf(prev, next, 1, chapter)!;
    };
    // By the timeline alone the whole chapter rose: the fault on the device.
    expect(reveal(null).runs).toEqual([[0, 760]]);
    const r = reveal({ before, chapter: 1 });
    for (let p = 0.01; p < 1; p += 0.01) {
      for (const at of fellRuns(r, p).flat()) expect(at.x).toBeGreaterThan(cut - 1);
      expect(shuttleAt(r, p).x).toBeGreaterThan(cut - 1);
    }
    expect(revealShape(r, 1)).toEqual([[{ x: 0, y: 0 }, { x: 760, y: 0 }, { x: 760, y: 504 }, { x: 0, y: 504 }]]);
  });

  it('raises the sealed chapter’s band, even when later chapters are already woven', () => {
    const events = [ev('2026-12-01', 3, [1, 18], 'james'), ev('2026-12-02', 1, [1, 27], 'james')];
    const before = weaveAt(events.slice(0, 1));
    const history = replayFromSnapshot(weaveAt(events), 1);
    const { prev, next, chapter } = stepWeave(history, sealStart(history, before), { before, chapter: 1 });
    expect(revealOf(prev, next, 1, chapter)).toMatchObject({ band: 1, runs: [[0, 760]] });
  });

  it('tells the pause it returns from, not one already mended', () => {
    const events = [ev('2026-12-01', 3, [1, 18], 'james'), ev('2026-12-04', 1, [1, 27], 'james'), ev('2026-12-05', 2, [1, 26], 'james')];
    const returning = replayFromSnapshot(weaveAt(events.slice(0, 2)), 1);
    expect(returning.steps[sealStart(returning, weaveAt(events.slice(0, 1), '2026-12-04'))].phase).toBe('open-gap');
    const later = replayFromSnapshot(weaveAt(events), 1);
    expect(sealStart(later, weaveAt(events.slice(0, 2), '2026-12-05'))).toBe(later.steps.length - 1);
  });
});

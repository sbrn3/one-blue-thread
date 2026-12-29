import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { offerDelay, pickGenerationOf, revealOver } from '../src/read/sealHandoff';
import { logicalDate, msUntilNextDay } from '../src/log/time';
import { createDayWatch, DAY_BOUNDARY_SLACK_MS, DAY_POLL_MS, nextDayCheckMs, scheduleDayChecks } from '../src/state/navigation';
import { createOwnedPathCache } from '../src/ui/art/pictureCache';

// tapestry-art S14 device findings (.device/s14/device.md, fix3): the verse
// offer after a reveal that ended early, a stale offer closing at 4 AM, and
// the parsed paths a recording leaves behind. Pure logic only (AGENTS.md).

/** Fake timers on a fake clock: run() advances to each due timer in turn. */
function fakeTimers(start: number) {
  let now = start;
  let seq = 0;
  const due = new Map<number, { at: number; fn: () => void }>();
  return {
    timers: {
      now: () => now,
      setTimeout: (fn: () => void, ms: number) => {
        const id = ++seq;
        due.set(id, { at: now + ms, fn });
        return id;
      },
      clearTimeout: (h: unknown) => void due.delete(h as number),
      timeZone: 'UTC',
    },
    pending: () => due.size,
    /** Advance the clock to `to`, running every timer due on the way. */
    advance(to: number) {
      for (;;) {
        const next = [...due.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > to) break;
        due.delete(next[0]);
        now = next[1].at;
        next[1].fn();
      }
      now = to;
    },
    /** The clock jumps (a manual change, or time spent asleep) without any timer running. */
    jump(to: number) {
      now = to;
    },
    get now() {
      return now;
    },
  };
}

describe('S14 item 1: the verse offer after a reveal that ended early', () => {
  it('a finished reveal opens the offer, as before', () => {
    expect(revealOver({ status: 'complete', sealRunEnded: false })).toBe(true);
    expect(offerDelay({ woven: true, reduced: false, revealed: revealOver({ status: 'complete', sealRunEnded: false }), drawn: null })).toBe(0);
  });

  it('a reveal stopped or remounted part way still lets the offer open once the cloth is at rest', () => {
    const over = revealOver({ status: 'stopped', sealRunEnded: true });
    expect(over).toBe(true);
    expect(offerDelay({ woven: true, reduced: false, revealed: over, drawn: null })).toBe(0);
  });

  it('it never opens over a cloth still weaving, nor before any reveal has run', () => {
    for (const status of ['resumed', 'paused'] as const) expect(revealOver({ status, sealRunEnded: true })).toBe(false);
    // A fresh journal starts 'stopped' with no seal run ended: it waits for the reveal.
    expect(revealOver({ status: 'stopped', sealRunEnded: false })).toBe(false);
    expect(offerDelay({ woven: true, reduced: false, revealed: false, drawn: null })).toBeNull();
  });

  it('nothing at a book end holds the offer back: the journal arms it on any committed seal', () => {
    const flow = readFileSync(join(__dirname, '..', 'src', 'read', 'Read.tsx'), 'utf8');
    const zone = readFileSync(join(__dirname, '..', 'src', 'read', 'DismissalZone.tsx'), 'utf8');
    // seal-flow S04: the offer is decided by sealPage.ts offerDecision, whose inputs name no book end.
    const auto = zone.slice(zone.indexOf('const offer = offerDecision({'));
    const body = auto.slice(0, auto.indexOf('}, [offerKey'));
    expect(body).not.toMatch(/justFinishedBook|needsNextBookPick|bookEndOffer/);
    expect(flow).not.toMatch(/setPickOfferArmed\(false\)[^\n]*justFinishedBook/);
    // The old revealOver({ status, sealRunEnded }) guard: only this seal's reveal ending opens it,
    // and never while the cloth is still being woven (resumed or paused).
    expect(zone).toMatch(/sealRevealEnded: sealRunEnded,\s*replaying: isAnimating,/);
    expect(zone).toMatch(/const isAnimating = replayStatus === 'resumed' \|\| replayStatus === 'paused';/);
    expect(readFileSync(join(__dirname, '..', 'src', 'read', 'sealPage.ts'), 'utf8')).toMatch(/if \(o\.replaying\) return \{ kind: 'wait' \};/);
  });
});

describe('S14 item 4: an offer left open across 4 AM closes when the day changes', () => {
  const at = (iso: string) => Date.parse(iso);

  it('msUntilNextDay is the time to the next 4 AM, in the device zone', () => {
    expect(msUntilNextDay(at('2026-12-18T03:57:00Z'), 'UTC')).toBe(3 * 60_000);
    expect(msUntilNextDay(at('2026-12-18T04:00:00Z'), 'UTC')).toBe(24 * 3_600_000);
    expect(msUntilNextDay(at('2026-12-18T00:30:00Z'), 'UTC')).toBe(3.5 * 3_600_000);
    // 03:57 in Brisbane (UTC+10) is 17:57 UTC the evening before.
    expect(msUntilNextDay(at('2026-12-17T17:57:00Z'), 'Australia/Brisbane')).toBe(3 * 60_000);
  });

  it('the watch looks just past the boundary, and at least once a minute', () => {
    expect(nextDayCheckMs(at('2026-12-18T03:59:40Z'), DAY_POLL_MS, 'UTC')).toBe(20_000 + DAY_BOUNDARY_SLACK_MS);
    expect(nextDayCheckMs(at('2026-12-18T12:00:00Z'), DAY_POLL_MS, 'UTC')).toBe(DAY_POLL_MS);
  });

  it('with the sheet open from 03:57, the generation moves on at 04:00 itself, so the sheet closes (device: open past 04:00:16)', () => {
    const t = fakeTimers(at('2026-12-18T03:57:24Z'));
    const today = () => logicalDate(t.now, 'UTC');
    const days: string[] = [];
    const watch = createDayWatch(today(), (d) => days.push(d), today);
    const checks = scheduleDayChecks(() => watch.check(), t.timers);
    const generation = () => pickGenerationOf({ dbId: 1, day: watch.day, readingId: 'acts:14:0', active: true });
    const opened = generation();
    expect(watch.day).toBe('2026-12-17');

    t.advance(at('2026-12-18T03:59:59Z'));
    expect(generation()).toBe(opened); // still the 17th: the offer stays
    t.advance(at('2026-12-18T04:00:01Z'));
    expect(days).toEqual(['2026-12-18']);
    expect(generation()).not.toBe(opened); // DismissalZone closes the sheet on this change
    expect(t.pending()).toBe(1); // one timer at a time, re-armed
    checks.stop();
    expect(t.pending()).toBe(0);
  });

  it('back in the foreground after the boundary, the day moves at once and the timer is re-armed from now', () => {
    const t = fakeTimers(at('2026-12-18T03:58:00Z'));
    const today = () => logicalDate(t.now, 'UTC');
    const days: string[] = [];
    const watch = createDayWatch(today(), (d) => days.push(d), today);
    const checks = scheduleDayChecks(() => watch.check(), t.timers);
    // Asleep in the background: the clock passes 4 AM, no timer ran.
    t.jump(at('2026-12-18T06:10:00Z'));
    // App.tsx on 'active': dayWatch.check(), then checks.rearm().
    watch.check();
    checks.rearm();
    expect(days).toEqual(['2026-12-18']);
    expect(t.pending()).toBe(1);
    t.advance(at('2026-12-18T06:20:00Z'));
    expect(days).toEqual(['2026-12-18']); // the day changes once
    checks.stop();
  });

  it('App runs the watch on this scheduler and keeps the foreground check', () => {
    const app = readFileSync(join(__dirname, '..', 'App.tsx'), 'utf8');
    expect(app).toMatch(/scheduleDayChecks\(\(\) => dayWatch\.check\(\)\)/);
    expect(app).toMatch(/state === 'active'\) checks\.rearm\(\)/);
    expect(app).not.toMatch(/setInterval\(\(\) => dayWatch\.check\(\)/);
    const flow = readFileSync(join(__dirname, '..', 'src', 'read', 'Read.tsx'), 'utf8');
    expect(flow).toMatch(/pickGenerationOf\(\{ dbId, day: today, readingId: session\.readingId, active \}\)/);
  });
});

describe('S14 item 3: parsed paths are kept by their scene, for a bounded number of scenes', () => {
  const path = (id: string) => ({ id, disposed: false, dispose() { this.disposed = true; } });

  it('past the bound, the oldest scene disposes and forgets its paths', () => {
    const cache = createOwnedPathCache<ReturnType<typeof path>>(2);
    const [a, b, c] = [{}, {}, {}];
    const nodeA = {};
    const pa = path('a');
    cache.begin(a);
    cache.set(a, nodeA, 'M0 0', pa);
    cache.begin(b);
    cache.set(b, {}, 'M1 1', path('b'));
    expect(cache.get(nodeA, 'M0 0')).toBe(pa);
    cache.begin(c); // a was refreshed by the get above: b goes
    expect(cache.owners).toBe(2);
    expect(pa.disposed).toBe(false);
    cache.begin({});
    expect(pa.disposed).toBe(true);
    expect(cache.get(nodeA, 'M0 0')).toBeUndefined(); // met again: parsed again
  });

  it('a shared node taken over by a newer scene is not dropped when the older one goes', () => {
    const cache = createOwnedPathCache<ReturnType<typeof path>>(1);
    const node = {};
    const older = {};
    const newer = {};
    cache.begin(older);
    cache.set(older, node, 'M0 0', path('old'));
    cache.begin(newer); // older released: its path disposed and the node forgotten
    const fresh = path('new');
    cache.set(newer, node, 'M0 0', fresh);
    expect(cache.get(node, 'M0 0')).toBe(fresh);
    expect(fresh.disposed).toBe(false);
  });

  it('a path shared by two nodes of one recording is disposed once; clear disposes everything', () => {
    const cache = createOwnedPathCache<ReturnType<typeof path>>(4);
    const owner = {};
    const p = path('shared');
    let disposals = 0;
    p.dispose = () => void disposals++;
    cache.begin(owner);
    cache.set(owner, {}, 'M0 0', p);
    cache.set(owner, {}, 'M0 0', p);
    expect(cache.values).toBe(1);
    cache.clear();
    expect(disposals).toBe(1);
    expect(cache.owners).toBe(0);
    expect(cache.values).toBe(0);
  });

  it('a recording releases its paints, shaders and dashes once the picture is recorded', () => {
    const tapestry = readFileSync(join(__dirname, '..', 'src', 'ui', 'art', 'Tapestry.tsx'), 'utf8');
    expect(tapestry).toMatch(/const paint = keep\(Skia\.Paint\(\)\);/);
    expect(tapestry).toMatch(/keep\(Skia\.PathEffect\.MakeDash/);
    expect(tapestry).toMatch(/\} finally \{\s*for \(const o of made\) o\.dispose\?\.\(\);\s*\}/);
    expect(tapestry).toMatch(/parsed\.begin\(scene\.root\);/);
    expect(tapestry).toMatch(/parsed\.clear\(\);/);
  });
});

describe('S14 item 2: a cloth with linen patches still enlarges', () => {
  it('its picture says "Enlarge" and does it on activate; a detail over the linen keeps no responder of its own', () => {
    const tapestry = readFileSync(join(__dirname, '..', 'src', 'ui', 'art', 'Tapestry.tsx'), 'utf8');
    expect(tapestry).toMatch(/accessibilityLabel=\{!accessible \? undefined : onActivate \? `\$\{activateLabel\} \$\{accessibilityLabel\}` : accessibilityLabel\}/);
    expect(tapestry).toMatch(/onAccessibilityAction=\{onActivate \? \(e\) => e\.nativeEvent\.actionName === 'activate' && onActivate\(\) : undefined\}/);
    const covers = tapestry.slice(tapestry.indexOf('{covers.map((c) => ('));
    expect(covers.slice(0, covers.indexOf('))}'))).not.toMatch(/onStartShouldSetResponder/);
    const zone = readFileSync(join(__dirname, '..', 'src', 'read', 'DismissalZone.tsx'), 'utf8');
    expect(zone).toMatch(/onActivate=\{enlargeable && !enlargeOwnsFocus \? enlarge : undefined\}/);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { CueService, type Cue } from '../src/cue';
import type { SqlDb } from '../src/log/db';
import { Notifier, type NotificationsLike } from '../src/notify/notifier';
import { ReminderService } from '../src/reminder';
import { Log } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { openTestDb } from './util/testDb';

function setup() {
  const db = openTestDb();
  migrate(db);
  const log = new Log({ db, buildSha: 'test', now: () => 1_700_000_000_000 });
  return { db, cue: new CueService(db, log) };
}

const coffee: Cue = { anchor: 'coffee', place: 'the kitchen', nudgeHour: 7, validated: true };
const tea: Cue = { anchor: 'tea', place: 'the armchair', nudgeHour: 21, validated: false };

describe('CueService (docs/plans/knot-opener-icon, S06 — one source of truth for the cue)', () => {
  it('current() returns the cue just set', () => {
    const { cue } = setup();
    cue.set(coffee, { firstSet: true });
    cue.set(tea);
    expect(cue.current()).toEqual(tea);
  });

  it('notifies a subscriber once per set, with the new cue — including the first set', () => {
    const { cue } = setup();
    const seen: Cue[] = [];
    cue.subscribe((c) => c && seen.push(c));
    cue.set(coffee, { firstSet: true });
    cue.set(tea);
    expect(seen).toEqual([coffee, tea]);
  });

  it('every subscriber sees a save made through any one of them (knot and arrival screen stay in step)', () => {
    const { cue } = setup();
    const knot = vi.fn();
    const arrival = vi.fn();
    cue.subscribe(knot);
    cue.subscribe(arrival);
    cue.set(tea);
    expect(knot).toHaveBeenCalledWith(tea);
    expect(arrival).toHaveBeenCalledWith(tea);
  });

  it('stops notifying after unsubscribe', () => {
    const { cue } = setup();
    const listener = vi.fn();
    const off = cue.subscribe(listener);
    off();
    cue.set(tea);
    expect(listener).not.toHaveBeenCalled();
  });

  it('a throwing subscriber does not stop the save or the other subscribers', () => {
    const { cue } = setup();
    const ok = vi.fn();
    cue.subscribe(() => {
      throw new Error('boom');
    });
    cue.subscribe(ok);
    expect(() => cue.set(tea)).not.toThrow();
    expect(cue.current()).toEqual(tea);
    expect(ok).toHaveBeenCalledWith(tea);
  });
});

// interface-audit S16 — turning a reminder on in Settings (CueEditor's
// onReminderOn, wired in src/knot/MoreSection.tsx to notifier.permission())
// asks for permission once, only after the explicit opt-in, and plans nothing:
// nudges are planned at the next day's open, with the hour in effect then.
describe('a reminder turned on (interface-audit S16)', () => {
  function notifications(answer: 'granted' | 'denied') {
    let status = 'undetermined';
    const calls = { asked: 0, scheduled: 0 };
    const fake: NotificationsLike = {
      async getPermissionsAsync() {
        return { status, canAskAgain: status !== 'granted' };
      },
      async requestPermissionsAsync() {
        calls.asked += 1;
        status = answer;
        return { status };
      },
      async getAllScheduledNotificationsAsync() {
        return [];
      },
      async scheduleNotificationAsync() {
        calls.scheduled += 1;
        return 'id';
      },
      async cancelScheduledNotificationAsync() {},
    };
    return { fake, calls };
  }

  const nudged = (db: SqlDb) => db.all("SELECT local_date FROM decisions WHERE point = 'nudge_hour'").length;

  it.each(['granted', 'denied'] as const)('asks once (%s) and schedules no nudge', async (answer) => {
    const { db, cue } = setup();
    const { fake, calls } = notifications(answer);
    cue.set(coffee, { firstSet: true }); // the explicit save comes first
    expect(calls.asked).toBe(0);
    expect(await new Notifier(db, fake, new ReminderService(db)).permission()).toBe(answer);
    expect(calls.asked).toBe(1);
    expect(calls.scheduled).toBe(0);
    expect(nudged(db)).toBe(0);
  });

  it('a later ask after a grant raises no second prompt', async () => {
    const { db } = setup();
    const { fake, calls } = notifications('granted');
    const notifier = new Notifier(db, fake, new ReminderService(db));
    await notifier.permission();
    await notifier.permission();
    expect(calls.asked).toBe(1);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { formatReminderHour, ReminderService } from '../src/reminder';
import { openTestDb } from './util/testDb';

function setup() {
  const db = openTestDb();
  migrate(db);
  return { db, reminder: new ReminderService(db) };
}

describe('ReminderService', () => {
  it('seeds once from the active cue row nudge_hour and flags reminder_seeded_v1', () => {
    const { db, reminder } = setup();
    db.run(
      `INSERT INTO cue (anchor, place, nudge_hour, validated, set_at, active)
       VALUES ('coffee', 'chair', 19, 1, 1, 0),
              ('tea', 'desk', 21, 1, 2, 1)`,
    );

    expect(reminder.hour()).toBe(21);
    expect(meta.get(db, 'reminder_hour')).toBe('21');
    expect(meta.get(db, 'reminder_seeded_v1')).toBe('1');

    // A later cue change must never overwrite the reminder setting.
    db.run('UPDATE cue SET active = 0');
    db.run(
      `INSERT INTO cue (anchor, place, nudge_hour, validated, set_at, active)
       VALUES ('walk', 'park', 7, 1, 3, 1)`,
    );
    expect(reminder.hour()).toBe(21);
    expect(new ReminderService(db).hour()).toBe(21);
  });

  it('seeds off when there is no active cue or the active cue has no nudge_hour', () => {
    const { db, reminder } = setup();
    expect(reminder.hour()).toBeNull();
    expect(meta.get(db, 'reminder_hour')).toBe('');
    expect(meta.get(db, 'reminder_seeded_v1')).toBe('1');

    // Adding an active cue afterwards does not re-seed.
    db.run(
      `INSERT INTO cue (anchor, place, nudge_hour, validated, set_at, active)
       VALUES ('coffee', 'chair', 20, 1, 1, 1)`,
    );
    expect(reminder.hour()).toBeNull();
  });

  it('does not re-seed after an explicit off', () => {
    const { db, reminder } = setup();
    db.run(
      `INSERT INTO cue (anchor, place, nudge_hour, validated, set_at, active)
       VALUES ('coffee', 'chair', 20, 1, 1, 1)`,
    );

    reminder.setHour(null);
    expect(meta.get(db, 'reminder_hour')).toBe('');
    expect(meta.get(db, 'reminder_seeded_v1')).toBe('1');
    expect(reminder.hour()).toBeNull();
    expect(new ReminderService(db).hour()).toBeNull();
  });

  it('sets and reads valid hours 0..23 and rejects invalid values', () => {
    const { db, reminder } = setup();
    reminder.setHour(0);
    expect(reminder.hour()).toBe(0);
    reminder.setHour(23);
    expect(reminder.hour()).toBe(23);
    expect(() => reminder.setHour(24)).toThrow();
    expect(() => reminder.setHour(-1)).toThrow();
    expect(() => reminder.setHour(12.5)).toThrow();
    expect(meta.get(db, 'reminder_hour')).toBe('23');
  });

  it('treats corrupt reminder_hour meta as off without crashing', () => {
    const { db, reminder } = setup();
    meta.set(db, 'reminder_seeded_v1', '1');
    meta.set(db, 'reminder_hour', 'not-an-hour');
    expect(reminder.hour()).toBeNull();
    meta.set(db, 'reminder_hour', '99');
    expect(reminder.hour()).toBeNull();
  });

  it('manages paused state over meta.paused', () => {
    const { db, reminder } = setup();
    expect(reminder.paused()).toBe(false);
    reminder.setPaused(true);
    expect(meta.get(db, 'paused')).toBe('1');
    expect(reminder.paused()).toBe(true);
    reminder.setPaused(false);
    expect(meta.get(db, 'paused')).toBe('0');
    expect(reminder.paused()).toBe(false);
  });

  it('notifies subscribers on setHour and setPaused, isolates listener errors, and unsubscribes', () => {
    const { reminder } = setup();
    const calls: Array<{ hour: number | null; paused: boolean; cards: boolean }> = [];
    const bad = vi.fn(() => {
      throw new Error('boom');
    });
    const unsubBad = reminder.subscribe(bad);
    const unsub = reminder.subscribe((s) => calls.push(s));

    reminder.setHour(8);
    reminder.setPaused(true);
    reminder.setHour(null);
    unsub();
    unsubBad();
    reminder.setPaused(false);

    expect(calls).toEqual([
      { hour: 8, paused: false, cards: true },
      { hour: 8, paused: true, cards: true },
      { hour: null, paused: true, cards: true },
    ]);
    expect(bad).toHaveBeenCalledTimes(3);
  });

  it('the short-wait switch (memory-reminders S01) defaults on, round-trips over meta.cards_reminder and emits', () => {
    const { db, reminder } = setup();
    expect(reminder.cards()).toBe(true);
    expect(meta.get(db, 'cards_reminder')).toBeNull();
    const calls: boolean[] = [];
    const unsub = reminder.subscribe((s) => calls.push(s.cards));

    reminder.setCards(false);
    expect(meta.get(db, 'cards_reminder')).toBe('0');
    expect(reminder.cards()).toBe(false);
    expect(new ReminderService(db).cards()).toBe(false);
    reminder.setCards(true);
    expect(reminder.cards()).toBe(true);
    // Only '0' is off; anything else (a damaged value too) is on.
    meta.set(db, 'cards_reminder', 'junk');
    expect(reminder.cards()).toBe(true);
    // Independent of the daily hour and of pause.
    reminder.setHour(null);
    reminder.setPaused(true);
    expect(reminder.cards()).toBe(true);
    unsub();

    expect(calls).toEqual([false, true, true, true]);
  });

  it('formats hours as 12-hour clock labels', () => {
    expect(formatReminderHour(0)).toBe('12 AM');
    expect(formatReminderHour(8)).toBe('8 AM');
    expect(formatReminderHour(12)).toBe('12 PM');
    expect(formatReminderHour(20)).toBe('8 PM');
  });
});

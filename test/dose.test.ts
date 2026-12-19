import { describe, expect, it } from 'vitest';
import { activeE10Arm, activeE10Target, todaysTarget } from '../src/lab/dose';
import { setProfile } from '../src/lab/profile';
import { meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import type { TextProvider, Verse } from '../src/text/provider';
import { splitSittings } from '../src/text/sittings';
import { openTestDb } from './util/testDb';

function chapterOf(book: string, chapter: number, count: number): Verse[] {
  return Array.from({ length: count }, (_, i) => ({
    book,
    chapter,
    verse: i + 1,
    text: `${book} ${chapter}:${i + 1}`,
  }));
}

/** A book whose chapter lengths are given explicitly, keyed by chapter number. */
function fakeText(chapters: Record<number, number>): TextProvider {
  return {
    async getChapter(book, ch) {
      const count = chapters[ch];
      if (count === undefined) throw new Error(`no such chapter: ${book} ${ch}`);
      return chapterOf(book, ch, count);
    },
    attribution: () => null,
  };
}

describe('splitSittings threshold (§16.5)', () => {
  it('does not split a chapter up to target*1.5 — unlike a target-only threshold', () => {
    expect(splitSittings(chapterOf('x', 1, 60), 40)).toHaveLength(1);
  });

  it('still splits well beyond target*1.5', () => {
    expect(splitSittings(chapterOf('x', 1, 100), 40).length).toBeGreaterThan(1);
  });
});

describe('todaysTarget / E10 (§14, day 190+, never during E4)', () => {
  it('is null before day 190 of the trial', () => {
    const db = openTestDb();
    migrate(db);
    meta.set(db, 'trial_start', '2026-01-01');
    meta.set(db, 'trial_seed', 'fixed-seed');
    expect(todaysTarget(db, '2026-06-01')).toBeNull(); // well under 190 days in
  });

  it('picks a target from {10,20,30,45} once day 190 arrives', () => {
    const db = openTestDb();
    migrate(db);
    meta.set(db, 'trial_start', '2026-01-01');
    meta.set(db, 'trial_seed', 'fixed-seed');
    const date = '2026-07-10'; // > 190 days after 2026-01-01
    const arm = activeE10Arm(db, date);
    expect(arm).not.toBeNull();
    expect([10, 20, 30, 45]).toContain(activeE10Target(db, date));
  });

  it('never activates while E4 is active — a fixed target is meaningless against its "any verse counts" arm', () => {
    const db = openTestDb();
    migrate(db);
    meta.set(db, 'trial_start', '2026-01-01');
    meta.set(db, 'trial_seed', 'fixed-seed');
    const date = '2026-07-10';
    db.run(
      `INSERT INTO exp_phases (exp_id, phase, arm, start_date, end_date, status) VALUES ('E4', 1, 'B', ?, ?, 'active')`,
      [date, date],
    );
    expect(activeE10Target(db, date)).toBeNull();
    expect(todaysTarget(db, date)).toBeNull();
  });

  it('is deterministic — the same (trialSeed, date) always resolves to the same arm', () => {
    const db = openTestDb();
    migrate(db);
    meta.set(db, 'trial_start', '2026-01-01');
    meta.set(db, 'trial_seed', 'fixed-seed');
    const date = '2026-07-10';
    expect(activeE10Arm(db, date)).toBe(activeE10Arm(db, date));
  });

  it('an applied profile.doseTarget overrides the live E10 randomization entirely (§15)', () => {
    const db = openTestDb();
    migrate(db);
    meta.set(db, 'trial_start', '2026-01-01');
    meta.set(db, 'trial_seed', 'fixed-seed');
    setProfile(db, 'doseTarget', '28');

    expect(todaysTarget(db, '2026-01-05')).toBe(28); // well before day 190 — still applies
    expect(todaysTarget(db, '2026-07-10')).toBe(28); // and after, regardless of the E10 roll
  });
});

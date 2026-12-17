import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildYearReview, computeRecoveryRate, isYearReviewDue } from '../src/lab/analysis/yearReview';
import { saveSrbai } from '../src/lab/srbai';
import { migrate } from '../src/log/schema';
import { openTestDb } from './util/testDb';

describe('isYearReviewDue (§12 R6 — once, day 365+)', () => {
  it('is not due before day 365', () => {
    const db = openTestDb();
    migrate(db);
    expect(isYearReviewDue(db, '2027-01-01', '2026-06-01', false)).toBe(false); // ~214 days in
  });

  it('is due once day 365 arrives', () => {
    const db = openTestDb();
    migrate(db);
    expect(isYearReviewDue(db, '2027-07-01', '2026-06-01', false)).toBe(true); // ~395 days in
  });

  it('is never due again once shown', () => {
    const db = openTestDb();
    migrate(db);
    expect(isYearReviewDue(db, '2028-01-01', '2026-06-01', true)).toBe(false);
  });
});

describe('computeRecoveryRate (§12 R6)', () => {
  it('is 1 (perfect) when there are no lapse episodes at all', () => {
    const db = openTestDb();
    migrate(db);
    for (const d of ['2026-07-01', '2026-07-02', '2026-07-03']) {
      db.run(`INSERT INTO days (local_date, sealed, dose) VALUES (?, 1, 'full_chapter')`, [d]);
    }
    expect(computeRecoveryRate(db)).toEqual({ episodes: 0, recoveredWithin7: 0, recoveryRate: 1 });
  });

  it('back-to-back sealed days are no episode at all', () => {
    const db = openTestDb();
    migrate(db);
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES ('2026-07-01', 1, 'full_chapter')`);
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES ('2026-07-02', 1, 'full_chapter')`);
    expect(computeRecoveryRate(db).episodes).toBe(0);
  });

  it('counts gaps of 2+ days as episodes, and classifies recovery within 7 days', () => {
    const db = openTestDb();
    migrate(db);
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES ('2026-07-01', 1, 'full_chapter')`);
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES ('2026-07-05', 1, 'full_chapter')`); // 4-day gap — recovers within 7
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES ('2026-07-25', 1, 'full_chapter')`); // 20-day gap — does not

    const stats = computeRecoveryRate(db);
    expect(stats.episodes).toBe(2);
    expect(stats.recoveredWithin7).toBe(1);
    expect(stats.recoveryRate).toBeCloseTo(0.5);
  });
});

describe('buildYearReview', () => {
  it('produces a coherent report from a mostly-empty trial', () => {
    const db = openTestDb();
    migrate(db);
    const report = buildYearReview(db, '2027-07-01', '2026-07-01');

    expect(report.totalDays).toBeGreaterThan(360);
    expect(report.daysSealed).toBe(0);
    expect(report.hollowness).toEqual({ promoted: 0, held60: 0 });
    expect(report.verdict).toMatch(/did not take hold/);
  });

  it('reads SRBAI trend, promoted/retention, and cue strength from real data', () => {
    const db = openTestDb();
    migrate(db);
    const trialStart = '2026-01-01';
    const today = '2027-01-10'; // > 365 days later

    // A high, consistent seal rate, extending close enough to `today`
    // that the trailing-30-day cue-strength window has real data.
    for (let i = 0; i < 370; i++) {
      const d = new Date(Date.parse(`${trialStart}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
      db.run(`INSERT INTO days (local_date, sealed, sealed_before_nudge, dose) VALUES (?, 1, 1, 'full_chapter')`, [d]);
    }
    db.run(
      `INSERT INTO passages (book, chapter, verse_start, verse_end, marked_at, promoted_at, held_since)
       VALUES ('john', 3, 16, 16, 0, 0, '2026-02-01')`,
    );
    saveSrbai(db, '2026-02-01', { q1: 2, q2: 2, q3: 2, q4: 2, reflection: '' });
    saveSrbai(db, '2026-11-01', { q1: 5, q2: 5, q3: 5, q4: 5, reflection: '' });

    const report = buildYearReview(db, today, trialStart);

    expect(report.daysSealed).toBe(370);
    expect(report.hollowness.promoted).toBe(1);
    expect(report.hollowness.held60).toBe(1); // held since 2026-02-01, well past 60 days by 2027-01-10
    expect(report.srbaiTrend.map((p) => p.average)).toEqual([2, 5]);
    expect(report.cueStrengthRecent).toBe(1);
    expect(report.verdict).toMatch(/habit formed/i);
  });
});

// interface-audit S08: the held-60 count is a Leitner measure. It is kept for
// legacy years, labelled, and never turned into a retention conclusion once
// the review store has scheduled any part of the year.
describe('buildYearReview across the change of scheduler', () => {
  const trialStart = '2026-01-01';
  const today = '2027-01-10';

  function habitYear(opts: { transition?: string | null; passages?: boolean; held?: string | null } = {}) {
    const db = openTestDb();
    migrate(db);
    for (let i = 0; i < 370; i++) {
      const d = new Date(Date.parse(`${trialStart}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
      db.run(`INSERT INTO days (local_date, sealed, sealed_before_nudge, dose) VALUES (?, 1, 1, 'full_chapter')`, [d]);
    }
    if (opts.passages !== false) {
      db.run(
        `INSERT INTO passages (book, chapter, verse_start, verse_end, marked_at, promoted_at, held_since)
         VALUES ('john', 3, 16, 16, 0, 0, ?)`,
        [opts.held === undefined ? null : opts.held],
      );
    }
    if (opts.transition) {
      db.run(`INSERT INTO meta (key, value) VALUES ('review_import', ?)`, [JSON.stringify({ at: 0, day: opts.transition })]);
      if (opts.passages !== false) {
        db.run(
          `INSERT INTO review_cards (card_id, passage_id, revision, mode, due_day, paused, introduced_day, cohort, created_at, updated_at)
           VALUES (1, 1, 0, 'legacy', ?, 0, ?, 'imported', 0, 0)`,
          [opts.transition, opts.transition],
        );
      }
    }
    saveSrbai(db, '2026-02-01', { q1: 2, q2: 2, q3: 2, q4: 2, reflection: '' });
    saveSrbai(db, '2026-11-01', { q1: 5, q2: 5, q3: 5, q4: 5, reflection: '' });
    return db;
  }

  it('legacy: the Leitner count stands and can conclude near-zero retention', () => {
    const r = buildYearReview(habitYear({ held: null }), today, trialStart);
    expect(r.memory).toEqual({ evidence: 'legacy', transitionDay: null, legacyAsOf: today });
    expect(r.verdict).toMatch(/retention is near zero/);
  });

  it('new: a year scheduled entirely by the review store draws no retention conclusion', () => {
    const r = buildYearReview(habitYear({ transition: '2025-12-20', held: null }), today, trialStart);
    expect(r.memory.evidence).toBe('fsrs');
    expect(r.verdict).toMatch(/habit formed/i);
    expect(r.verdict).toMatch(/no retention conclusion/);
    expect(r.verdict).not.toMatch(/near zero|retention held/);
  });

  it('mixed: the Leitner count is read at the transition and never compared across it', () => {
    const r = buildYearReview(habitYear({ transition: '2026-03-15', held: '2026-02-01' }), today, trialStart);
    expect(r.memory).toEqual({ evidence: 'mixed', transitionDay: '2026-03-15', legacyAsOf: '2026-03-15' });
    expect(r.hollowness).toEqual({ promoted: 1, held60: 0 }); // 42 days by the transition, not 343 by today
    expect(r.verdict).not.toMatch(/near zero|retention held/);
  });

  it('zero evidence: nothing learned is not reported as retention held', () => {
    const r = buildYearReview(habitYear({ passages: false }), today, trialStart);
    expect(r.memory.evidence).toBe('none');
    expect(r.verdict).toMatch(/No passages were learned/);
    expect(r.verdict).not.toMatch(/retention held/);
  });

  it('after day 366: a transition after the trial year leaves the year legacy, read as of the transition', () => {
    const late = '2027-02-20';
    const r = buildYearReview(habitYear({ transition: '2027-01-05', held: '2026-12-01' }), late, trialStart);
    expect(isYearReviewDue(openTestDb(), late, trialStart, false)).toBe(true);
    expect(r.memory).toEqual({ evidence: 'legacy', transitionDay: '2027-01-05', legacyAsOf: '2027-01-05' });
    expect(r.hollowness.held60).toBe(0); // 35 days at the transition; today's 81 would overstate it
    expect(r.totalDays).toBeGreaterThan(366);
  });

  it('YearReviewZone labels the metric and never shows a blank new-schedule year as failed recall', () => {
    const src = readFileSync(join(__dirname, '..', 'src', 'flow', 'YearReviewZone.tsx'), 'utf8');
    expect(src).toContain('memoryLines(report)');
    expect(src).toMatch(/case 'fsrs':[\s\S]*?not shown/);
    expect(src).not.toMatch(/case 'fsrs':[^}]*held60[^}]*case/);
    expect(src).toMatch(/case 'mixed':[\s\S]*?not compared/);
    expect(src).toContain('(Leitner boxes)');
  });
});

describe('an unreadable transition marker', () => {
  const trialStart = '2026-01-01';
  const today = '2027-01-10';
  function year(withCard: boolean) {
    const db = openTestDb();
    migrate(db);
    db.run(
      `INSERT INTO passages (book, chapter, verse_start, verse_end, marked_at, promoted_at, held_since)
       VALUES ('john', 3, 16, 16, 0, 0, NULL)`,
    );
    db.run(`INSERT INTO meta (key, value) VALUES ('review_import', 'not json')`);
    if (withCard) {
      const created = Date.parse('2026-06-15T12:00:00Z');
      db.run(
        `INSERT INTO review_cards (card_id, passage_id, revision, mode, due_day, paused, introduced_day, cohort, created_at, updated_at)
         VALUES (1, 1, 0, 'legacy', '2026-06-15', 0, '2026-06-15', 'imported', ?, ?)`,
        [created, created],
      );
    }
    return db;
  }

  it('falls back to the earliest card, never to a whole year on the new schedule', () => {
    const r = buildYearReview(year(true), today, trialStart);
    expect(r.memory).toEqual({ evidence: 'mixed', transitionDay: '2026-06-15', legacyAsOf: '2026-06-15' });
  });

  it('with no cards to date it, the year is treated as legacy', () => {
    const r = buildYearReview(year(false), today, trialStart);
    expect(r.memory).toEqual({ evidence: 'legacy', transitionDay: null, legacyAsOf: today });
  });
});

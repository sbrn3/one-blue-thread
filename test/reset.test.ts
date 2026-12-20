import { describe, expect, it, vi } from 'vitest';
import { BACKUP_TABLES } from '../src/backup/dump';
import { Log, meta } from '../src/log/log';
import { migrate, schemaVersion } from '../src/log/schema';
import { nextReviewCardId } from '../src/memory/importLegacy';
import { savePoint } from '../src/prayer/store';
import type { ResetEnv } from '../src/reset/perform';
import { performReset } from '../src/reset/perform';
import { RESET_TABLES, resetToFirstRun } from '../src/reset/index';
import { isAppShareFilename } from '../src/reset/shareFiles';
import { openTestDb } from './util/testDb';

function seed(db: ReturnType<typeof openTestDb>) {
  const log = new Log({ db, buildSha: 'test-sha', now: () => 1_700_000_000_000 });
  log.write({ type: 'seal', book: 'JHN', chapter: 3 });
  log.rebuildDays('2000-01-01');
  meta.set(db, 'onboarded', '1');
  meta.set(db, 'trial_seed', '42');
  db.run(`INSERT INTO cue (anchor, place, nudge_hour, set_at, active) VALUES ('coffee', 'kitchen', 7, 1, 1)`);
  db.run(`INSERT INTO passages (book, chapter, verse_start, verse_end, marked_at) VALUES ('JHN', 3, 16, 16, 1)`);
  db.run(`INSERT INTO partner (id, name, contact_ref, convo_anchor, convo_day) VALUES (1, 'Sam', '+1', 'Sunday', 0)`);
  db.run(`INSERT INTO profile (key, value) VALUES ('streakVisible', '1')`);
  db.run(
    `INSERT INTO chapter_cache (translation, book, chapter, verses_json, fetched_at) VALUES ('niv', 'JHN', 3, '[]', 1)`,
  );
  db.run(`INSERT INTO error_log (ts, message) VALUES (1, 'boom')`);
}

const REVIEW_TABLES = ['review_cards', 'review_history', 'review_session', 'bookmarks', 'passage_notes'] as const;

function seedReview(db: ReturnType<typeof openTestDb>) {
  db.run(`INSERT INTO passages (id, book, chapter, verse_start, verse_end, marked_at, promoted_at, box) VALUES (90, 'JHN', 1, 1, 5, 1, 2, 1)`);
  db.run(
    `INSERT INTO review_cards (card_id, passage_id, mode, due_day, introduced_day, cohort, created_at, updated_at)
     VALUES (1, 90, 'legacy', '2026-01-01', '2026-01-01', 'imported', 1, 1)`,
  );
  db.run(`INSERT INTO review_history (card_id, action, rating, clock_ms, day) VALUES (1, 'rated', 'good', 2, '2026-01-01')`);
  // Orphaned history: the card it belonged to was deleted long ago.
  db.run(`INSERT INTO review_history (card_id, action, clock_ms, day) VALUES (44, 'deleted', 3, '2026-01-01')`);
  db.run(`INSERT INTO review_session (id, version, day, ordered_ids, updated_at) VALUES (1, 1, '2026-01-01', '[1]', 4)`);
  db.run(`INSERT INTO bookmarks (book, chapter, verse_start, verse_end, created_at, updated_at) VALUES ('JHN', 1, 1, 5, 5, 5)`);
  db.run(`INSERT INTO passage_notes (book, chapter, verse_start, verse_end, text, created_at, updated_at) VALUES ('JHN', 1, 1, 1, 'Word', 6, 6)`);
}

describe('resetToFirstRun', () => {
  it('deletes every row in every table', () => {
    const db = openTestDb();
    migrate(db);
    seed(db);

    resetToFirstRun(db);

    for (const table of RESET_TABLES) {
      expect(db.all(`SELECT * FROM ${table}`), `${table} should be empty`).toHaveLength(0);
    }
  });

  it('leaves the schema version intact — onboarding re-runs against the current schema', () => {
    const db = openTestDb();
    migrate(db);
    const before = schemaVersion(db);
    seed(db);

    resetToFirstRun(db);

    expect(schemaVersion(db)).toBe(before);
  });

  it('clears onboarding so the app returns to first-run', () => {
    const db = openTestDb();
    migrate(db);
    seed(db);
    expect(meta.get(db, 'onboarded')).toBe('1');

    resetToFirstRun(db);

    expect(meta.get(db, 'onboarded')).toBeNull();
  });

  it('wipes every review and library table, orphaned history included, and a retry is harmless', () => {
    const db = openTestDb();
    migrate(db);
    seed(db);
    seedReview(db);
    for (const t of REVIEW_TABLES) expect(db.all(`SELECT * FROM ${t}`).length, t).toBeGreaterThan(0);

    resetToFirstRun(db);
    for (const t of REVIEW_TABLES) expect(db.all(`SELECT * FROM ${t}`), `${t} should be empty`).toHaveLength(0);

    // Retry: a second wipe of an already-clean db succeeds and keeps the schema.
    const version = schemaVersion(db);
    resetToFirstRun(db);
    expect(schemaVersion(db)).toBe(version);
    for (const t of REVIEW_TABLES) {
      expect(RESET_TABLES).toContain(t);
      expect(db.all(`PRAGMA table_info(${t})`).length, `${t} keeps its schema`).toBeGreaterThan(0);
    }

    // A whole reset is a fresh start: card ids begin again from 1.
    expect(nextReviewCardId(db)).toBe(1);
  });

  it('before the wipe, card ids stay above orphaned history', () => {
    const db = openTestDb();
    migrate(db);
    seedReview(db);
    expect(nextReviewCardId(db)).toBe(45);
  });

  it('wipes at least everything a backup would carry, plus the caches a backup omits', () => {
    for (const t of BACKUP_TABLES) expect(RESET_TABLES).toContain(t);
    expect(RESET_TABLES).toContain('chapter_cache');
    expect(RESET_TABLES).toContain('error_log');
  });

  it('erases prayer points', () => {
    const db = openTestDb();
    migrate(db);
    savePoint(db, { text: "A friend's exam", timing: { kind: 'daily' } }, '2026-12-20', 1);
    expect(db.all('SELECT * FROM prayer_points')).toHaveLength(1);

    resetToFirstRun(db);
    expect(db.all('SELECT * FROM prayer_points')).toHaveLength(0);
  });

  it('names every table the schema has, so a new table cannot survive the unravel', () => {
    const db = openTestDb();
    migrate(db);
    const tables = db
      .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'")
      .map((r) => r.name);
    expect(tables.length).toBeGreaterThan(0);
    for (const t of tables) expect(RESET_TABLES as readonly string[], t).toContain(t);
  });
});

describe('isAppShareFilename', () => {
  it('accepts dated legacy and One Blue Thread backups only', () => {
    expect(isAppShareFilename('thread-backup-2026-09-05.json')).toBe(true);
    expect(isAppShareFilename('one-blue-thread-backup-2026-09-05.json')).toBe(true);
    expect(isAppShareFilename('thread-backup-anything.json')).toBe(false);
    expect(isAppShareFilename('one-blue-thread-backup-2026-9-5.json')).toBe(false);
    expect(isAppShareFilename('someone-else-backup-2026-09-05.json')).toBe(false);
    expect(isAppShareFilename('one-blue-thread-backup-2026-09-05.json.bak')).toBe(false);
  });
});

describe('performReset', () => {
  it('clears notifications and the keychain before touching the db, and reloads last', async () => {
    const db = openTestDb();
    migrate(db);
    seed(db);

    const calls: string[] = [];
    const env: ResetEnv = {
      cancelAllNotifications: vi.fn(async () => {
        calls.push('notifications');
      }),
      clearRecoverySnapshots: vi.fn(async () => {
        calls.push('recovery-snapshots');
      }),
      clearTemporaryShareFiles: vi.fn(async () => {
        calls.push('share-files');
      }),
      clearBackupPassphrase: vi.fn(async () => {
        calls.push('keychain');
      }),
      reloadApp: vi.fn(async () => {
        calls.push('reload');
        expect(db.all('SELECT * FROM events')).toHaveLength(0);
      }),
    };

    await performReset(db, env);

    expect(calls).toEqual(['notifications', 'recovery-snapshots', 'share-files', 'keychain', 'reload']);
    expect(db.all('SELECT * FROM meta')).toHaveLength(0);
  });

  it('propagates a snapshot/share cleanup failure rather than claiming a complete reset', async () => {
    const db = openTestDb();
    migrate(db);
    seed(db);

    const reloadApp = vi.fn(async () => {});
    const env: ResetEnv = {
      cancelAllNotifications: vi.fn(async () => {}),
      clearRecoverySnapshots: vi.fn(async () => {
        throw new Error('recovery directory busy');
      }),
      clearTemporaryShareFiles: vi.fn(async () => {}),
      clearBackupPassphrase: vi.fn(async () => {}),
      reloadApp,
    };

    await expect(performReset(db, env)).rejects.toThrow('recovery directory busy');
    // Nothing destroyed yet — the failure happened before the db wipe.
    expect(db.all('SELECT * FROM events').length).toBeGreaterThan(0);
    expect(reloadApp).not.toHaveBeenCalled();
  });
});

describe('performReset — the wipe boundary', () => {
  function env(overrides: Partial<ResetEnv> = {}): ResetEnv {
    return {
      cancelAllNotifications: vi.fn(async () => {}),
      clearRecoverySnapshots: vi.fn(async () => {}),
      clearTemporaryShareFiles: vi.fn(async () => {}),
      clearBackupPassphrase: vi.fn(async () => {}),
      reloadApp: vi.fn(async () => {}),
      ...overrides,
    };
  }

  // The caller has to tell two failures apart: one before the wipe leaves
  // everything intact, one after has already destroyed the data and must not
  // return the user to a working sheet.
  it('signals onWiped once, after the db is actually empty', async () => {
    const db = openTestDb();
    migrate(db);
    seed(db);

    const seen: number[] = [];
    await performReset(db, env(), () => seen.push(db.all('SELECT * FROM events').length));

    expect(seen).toEqual([0]);
  });

  it('does not signal onWiped when a native step fails first', async () => {
    const db = openTestDb();
    migrate(db);
    seed(db);

    const onWiped = vi.fn();
    const failing = env({
      cancelAllNotifications: vi.fn(async () => {
        throw new Error('no notification permission');
      }),
    });

    await expect(performReset(db, failing, onWiped)).rejects.toThrow();
    expect(onWiped).not.toHaveBeenCalled();
    // nothing destroyed — returning to the sheet is safe
    expect(db.all('SELECT * FROM events').length).toBeGreaterThan(0);
  });

  it('has already signalled onWiped when the reload fails', async () => {
    const db = openTestDb();
    migrate(db);
    seed(db);

    const onWiped = vi.fn();
    const failing = env({
      reloadApp: vi.fn(async () => {
        throw new Error('reload unavailable');
      }),
    });

    await expect(performReset(db, failing, onWiped)).rejects.toThrow();
    expect(onWiped).toHaveBeenCalledTimes(1);
    expect(db.all('SELECT * FROM events')).toHaveLength(0);
  });

  it('still works without an onWiped callback', async () => {
    const db = openTestDb();
    migrate(db);
    seed(db);
    await performReset(db, env());
    expect(db.all('SELECT * FROM meta')).toHaveLength(0);
  });
});

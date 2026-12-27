import { describe, expect, it } from 'vitest';
import { Backup } from '../src/backup';
import type { CryptoLike } from '../src/backup/crypto';
import { decryptPayload, deriveKey, encryptPayload } from '../src/backup/crypto';
import {
  BACKUP_TABLES,
  LEGACY_BACKUP_TABLES,
  PRAYER_BACKUP_TABLES,
  REVIEW_BACKUP_TABLES,
  buildDump,
  restoreDump,
  type BackupDump,
} from '../src/backup/dump';
import type { BackupIO, RecoverySnapshotHandle, RecoverySnapshotInfo } from '../src/backup/io';
import type { SqlDb } from '../src/log/db';
import { meta } from '../src/log/log';
import { migrate, schemaVersion } from '../src/log/schema';
import { logicalDate } from '../src/log/time';
import { CARD_ID_HIGH_KEY, IMPORT_MARKER_KEY, importLegacy, nextReviewCardId, reviewsInitialised } from '../src/memory/importLegacy';
import { SCHEDULER_CONFIG_VERSION } from '../src/memory/scheduler';
import { Log } from '../src/log/log';
import { Memory } from '../src/memory/memory';
import { MIGRATIONS } from '../src/log/schema';
import { savePoint, stopPoint } from '../src/prayer/store';
import { openTestDb } from './util/testDb';

// A deterministic stand-in for expo-crypto's AES-GCM: "encrypts" by
// tagging the plaintext with the key that produced it, so a decrypt
// with a different key can be told apart from the right one — same
// observable contract (wrong key/tampered data throws) without
// needing a real cipher in the test suite.
function fakeCrypto(): CryptoLike {
  return {
    async digestSha256Hex(data) {
      // Not a real hash — just needs to be deterministic and mix the input.
      let h = 0;
      for (let i = 0; i < data.length; i++) h = (h * 31 + data.charCodeAt(i)) >>> 0;
      return h.toString(16).padStart(64, '0');
    },
    async randomHex(byteCount) {
      return Array.from({ length: byteCount * 2 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    },
    async importAesKey(hex64) {
      return hex64;
    },
    async encryptUtf8(plaintext, key) {
      return Buffer.from(JSON.stringify({ key, plaintext })).toString('base64');
    },
    async decryptUtf8(combinedBase64, key) {
      const { key: usedKey, plaintext } = JSON.parse(Buffer.from(combinedBase64, 'base64').toString('utf8'));
      if (usedKey !== key) throw new Error('auth tag mismatch');
      return plaintext;
    },
  };
}

interface Snapshot {
  content: string;
  exportedAt: number;
  encrypted: boolean;
}

function fakeIo(): BackupIO & {
  files: Map<string, string>;
  /** Never pruned by deleteShareFile — records what every writeShareFile call actually wrote, so tests can inspect content after cleanup runs. */
  writtenShareFiles: Map<string, string>;
  deletedShareFiles: string[];
  secrets: Map<string, string>;
  nextPick: { uri: string; name: string } | null;
  shared: string[];
  current: Snapshot | null;
  previous: Snapshot | null;
  preEdition: Snapshot | null;
} {
  const files = new Map<string, string>();
  const writtenShareFiles = new Map<string, string>();
  const deletedShareFiles: string[] = [];
  const secrets = new Map<string, string>();
  const shared: string[] = [];
  let seq = 0;

  return {
    files,
    writtenShareFiles,
    deletedShareFiles,
    secrets,
    shared,
    nextPick: null,
    current: null,
    previous: null,
    preEdition: null,

    async writeShareFile(name, content) {
      const uri = `file:///cache/${seq++}-${name}`;
      files.set(uri, content);
      writtenShareFiles.set(uri, content);
      return uri;
    },
    async deleteShareFile(uri) {
      files.delete(uri);
      deletedShareFiles.push(uri);
    },
    async shareFile(uri) {
      shared.push(uri);
    },
    async pickImportFile() {
      return this.nextPick;
    },
    async readFile(uri) {
      const content = files.get(uri);
      if (content === undefined) throw new Error(`no such file: ${uri}`);
      return content;
    },

    async writeRecoverySnapshot(content, info) {
      this.previous = this.current;
      this.current = { content, exportedAt: info.exportedAt, encrypted: info.encrypted };
    },
    async writePreEditionSnapshot(content, info) {
      if (this.preEdition) throw new Error("A pre-edition snapshot already exists");
      this.preEdition = { content, exportedAt: info.exportedAt, encrypted: info.encrypted };
    },
    async listRecoverySnapshots(): Promise<RecoverySnapshotInfo[]> {
      const out: RecoverySnapshotInfo[] = [];
      if (this.current) out.push({ handle: { slot: 'current' }, exportedAt: this.current.exportedAt, encrypted: this.current.encrypted });
      if (this.previous) out.push({ handle: { slot: 'previous' }, exportedAt: this.previous.exportedAt, encrypted: this.previous.encrypted });
      if (this.preEdition) out.push({ handle: { slot: 'pre-edition' }, exportedAt: this.preEdition.exportedAt, encrypted: this.preEdition.encrypted });
      return out;
    },
    async readRecoverySnapshot(handle: RecoverySnapshotHandle) {
      const snap = handle.slot === 'current' ? this.current : handle.slot === 'previous' ? this.previous : this.preEdition;
      if (!snap) throw new Error(`no such recovery snapshot: ${handle.slot}`);
      return snap.content;
    },
    async deleteRecoverySnapshots() {
      this.current = null;
      this.previous = null;
      this.preEdition = null;
    },

    async getSecret(key) {
      return secrets.get(key) ?? null;
    },
    async setSecret(key, value) {
      secrets.set(key, value);
    },
    async deleteSecret(key) {
      secrets.delete(key);
    },
  };
}

describe('dump/restore (§16.9)', () => {
  it('round-trips every included table', () => {
    const db = openTestDb();
    migrate(db);
    db.run(`INSERT INTO events (ts, tz_offset, local_date, type, build_sha) VALUES (1, 0, '2026-01-01', 'app_open', 'abc')`);
    db.run(`INSERT INTO days (local_date, sealed, dose) VALUES ('2026-01-01', 1, 'full_chapter')`);
    db.run(`INSERT INTO meta (key, value) VALUES ('trial_seed', '42')`);

    const dump = buildDump(db);
    expect(Object.keys(dump.tables).sort()).toEqual([...BACKUP_TABLES].sort());
    expect(Object.keys(dump.tables)).toContain('prayer_points');
    expect(dump.tables.events).toHaveLength(1);

    const restoreDb = openTestDb();
    migrate(restoreDb);
    restoreDump(restoreDb, dump);

    expect(restoreDb.all('SELECT * FROM events')).toHaveLength(1);
    expect(restoreDb.get<{ value: string }>("SELECT value FROM meta WHERE key = 'trial_seed'")?.value).toBe('42');
  });

  it('restores a pre-v12 dump (no ladder/span columns) into the current schema', () => {
    const db = openTestDb();
    migrate(db);
    const dump = buildDump(db);
    dump.tables.passages.push({
      id: 1, book: 'John', chapter: 3, verse_start: 16, verse_end: 17,
      marked_at: 1, promoted_at: 2, box: 3, due_date: '2026-01-01', last_grade: null, held_since: null,
    });
    expect(() => restoreDump(db, dump)).not.toThrow();
    const row = db.get<{ box: number; rung: number | null }>('SELECT box, rung FROM passages')!;
    expect(row.box).toBe(3);
    expect(row.rung).toBeNull(); // effective rung is derived from box, not backfilled
    expect(db.get<{ source: string | null }>('SELECT source FROM passages')?.source).toBeNull();
  });

  it('wipes existing rows before restoring, not appending to them', () => {
    const db = openTestDb();
    migrate(db);
    db.run(`INSERT INTO meta (key, value) VALUES ('a', '1')`);
    const dump = buildDump(db); // captures just 'a'

    db.run(`INSERT INTO meta (key, value) VALUES ('b', '2')`); // added after the dump was taken
    restoreDump(db, dump);

    expect(db.all('SELECT key FROM meta')).toEqual([{ key: 'a' }]);
  });

  it('drops columns the current schema no longer has, without failing the restore', () => {
    const db = openTestDb();
    migrate(db);
    const dump = buildDump(db);
    dump.tables.meta.push({ key: 'x', value: '1', a_column_removed_since: 'ghost' });

    expect(() => restoreDump(db, dump)).not.toThrow();
    expect(db.get<{ value: string }>("SELECT value FROM meta WHERE key = 'x'")?.value).toBe('1');
  });

  it('never touches chapter_cache — a cache, not evidence', () => {
    expect(BACKUP_TABLES).not.toContain('chapter_cache');
  });
});

describe('crypto (§16.9 passphrase encryption)', () => {
  it('round-trips a payload with the right passphrase', async () => {
    const crypto = fakeCrypto();
    const encrypted = await encryptPayload(crypto, 'correct horse', '{"hello":"world"}');
    const decrypted = await decryptPayload(crypto, 'correct horse', encrypted);
    expect(decrypted).toBe('{"hello":"world"}');
  });

  it('throws on the wrong passphrase rather than returning garbage', async () => {
    const crypto = fakeCrypto();
    const encrypted = await encryptPayload(crypto, 'correct horse', '{"hello":"world"}');
    await expect(decryptPayload(crypto, 'wrong passphrase', encrypted)).rejects.toThrow();
  });

  it('derives the same key for the same passphrase+salt, deterministically', async () => {
    const crypto = fakeCrypto();
    const a = await deriveKey(crypto, 'p', 'deadbeef');
    const b = await deriveKey(crypto, 'p', 'deadbeef');
    expect(a).toBe(b);
  });
});

function db_seed(db: ReturnType<typeof openTestDb>, value: string) {
  db.run(`INSERT INTO meta (key, value) VALUES ('mark', ?)`, [value]);
}

describe('Backup (§16.9 export/restore orchestration)', () => {
  it('exports unencrypted by default, sharing then always cleaning up the temporary file', async () => {
    const db = openTestDb();
    migrate(db);
    const io = fakeIo();
    const backup = new Backup(db, fakeCrypto(), io);

    expect(backup.isEncryptionEnabled()).toBe(false);

    await backup.exportNow(() => 1_700_000_000_000);

    expect(io.shared).toHaveLength(1);
    const uri = io.shared[0];
    expect(uri).toContain('one-blue-thread-backup-2023-11-14.json');
    const stored = JSON.parse(io.writtenShareFiles.get(uri)!);
    expect(stored.encrypted).toBe(false);
    expect(io.deletedShareFiles).toContain(uri); // the finally-block cleanup
    expect(io.files.has(uri)).toBe(false); // actually gone from "disk"
  });

  it('cleans up the temporary share file even when the share sheet itself throws', async () => {
    const db = openTestDb();
    migrate(db);
    const io = fakeIo();
    io.shareFile = async () => {
      throw new Error('Sharing is not available on this device');
    };
    const backup = new Backup(db, fakeCrypto(), io);

    await expect(backup.exportNow()).rejects.toThrow('Sharing is not available');
    expect(io.deletedShareFiles).toHaveLength(1);
  });

  it('exportNow never claims external success on its own — confirmExternalBackupSaved is a separate, explicit step', async () => {
    const db = openTestDb();
    migrate(db);
    const io = fakeIo();
    const backup = new Backup(db, fakeCrypto(), io);

    await backup.exportNow(() => 1_700_000_000_000);
    expect(backup.status(() => 1_700_000_000_000).externalConfirmedAt).toBeNull();

    backup.confirmExternalBackupSaved(() => 1_700_000_000_000);
    expect(backup.status(() => 1_700_000_000_000).externalConfirmedAt).toBe(1_700_000_000_000);
  });

  it('encrypts once enabled, and a plain restore of it fails without the passphrase', async () => {
    const db = openTestDb();
    migrate(db);
    db.run(`INSERT INTO meta (key, value) VALUES ('trial_seed', '99')`);
    const io = fakeIo();
    const backup = new Backup(db, fakeCrypto(), io);

    await backup.enableEncryption('correct horse battery staple');
    expect(backup.isEncryptionEnabled()).toBe(true);

    await backup.exportNow();
    const content = io.writtenShareFiles.get(io.shared[0])!;
    expect(JSON.parse(content).encrypted).toBe(true);

    // The share file itself is already cleaned up by now — simulate the
    // reader having saved a copy elsewhere and picking it back up later.
    const pickedUri = 'file:///picked/thread-backup.json';
    io.files.set(pickedUri, content);
    io.nextPick = { uri: pickedUri, name: 'thread-backup.json' };

    const picked = await backup.pickRestoreFile();
    expect(picked?.requiresPassphrase).toBe(true);

    await expect(backup.restoreFrom(pickedUri)).rejects.toThrow(/passphrase/i);
    await expect(backup.restoreFrom(pickedUri, 'wrong')).rejects.toThrow();
  });

  it('a wrong-passphrase restore mutates nothing in the target db', async () => {
    const source = openTestDb();
    migrate(source);
    db_seed(source, 'original');
    const io = fakeIo();
    const sourceBackup = new Backup(source, fakeCrypto(), io);
    await sourceBackup.enableEncryption('right passphrase');
    await sourceBackup.retrySnapshot();

    const target = openTestDb();
    migrate(target);
    db_seed(target, 'untouched');
    const targetBackup = new Backup(target, fakeCrypto(), io);
    const [snap] = await targetBackup.listRecoverySnapshots();

    await expect(targetBackup.restoreRecoverySnapshot(snap.handle, 'wrong passphrase')).rejects.toThrow();
    expect(target.get<{ value: string }>("SELECT value FROM meta WHERE key = 'mark'")?.value).toBe('untouched');
  });

  it('restores a picked (previously exported, unencrypted) file into a fresh db', async () => {
    const source = openTestDb();
    migrate(source);
    db_seed(source, 'plain-value');
    const io = fakeIo();
    const sourceBackup = new Backup(source, fakeCrypto(), io);
    await sourceBackup.exportNow();
    const content = io.writtenShareFiles.get(io.shared[0])!;
    const pickedUri = 'file:///picked/thread-backup.json';
    io.files.set(pickedUri, content);

    const target = openTestDb();
    migrate(target);
    const targetBackup = new Backup(target, fakeCrypto(), io);
    await targetBackup.restoreFrom(pickedUri);

    expect(target.get<{ value: string }>("SELECT value FROM meta WHERE key = 'mark'")?.value).toBe('plain-value');
  });

  it('pickRestoreFile returns null when the user cancels the picker', async () => {
    const db = openTestDb();
    migrate(db);
    const io = fakeIo();
    io.nextPick = null;
    const backup = new Backup(db, fakeCrypto(), io);
    expect(await backup.pickRestoreFile()).toBeNull();
  });

  it('disableEncryption clears the stored passphrase', async () => {
    const db = openTestDb();
    migrate(db);
    const io = fakeIo();
    const backup = new Backup(db, fakeCrypto(), io);
    await backup.enableEncryption('temp');
    await backup.disableEncryption();

    expect(backup.isEncryptionEnabled()).toBe(false);
    expect(await io.getSecret('thread_backup_passphrase')).toBeNull();
  });

  describe('recovery snapshots — current/previous retention and restore (Slice 4)', () => {
    it('restores a recovery snapshot into a fresh db given the right passphrase', async () => {
      const source = openTestDb();
      migrate(source);
      db_seed(source, 'restored-value');
      const io = fakeIo();
      const sourceBackup = new Backup(source, fakeCrypto(), io);
      await sourceBackup.enableEncryption('the passphrase');
      await sourceBackup.retrySnapshot();

      const target = openTestDb();
      migrate(target);
      const targetBackup = new Backup(target, fakeCrypto(), io);
      const [snap] = await targetBackup.listRecoverySnapshots();
      expect(snap.encrypted).toBe(true); // encryption preserved through the snapshot
      await targetBackup.restoreRecoverySnapshot(snap.handle, 'the passphrase');

      expect(target.get<{ value: string }>("SELECT value FROM meta WHERE key = 'mark'")?.value).toBe('restored-value');
    });

    it('retains exactly current and previous — a third snapshot drops the oldest', async () => {
      const db = openTestDb();
      migrate(db);
      const io = fakeIo();
      const backup = new Backup(db, fakeCrypto(), io);

      db_seed(db, 'v1');
      await backup.retrySnapshot(() => 1);
      db.run(`UPDATE meta SET value = 'v2' WHERE key = 'mark'`);
      await backup.retrySnapshot(() => 2);
      db.run(`UPDATE meta SET value = 'v3' WHERE key = 'mark'`);
      await backup.retrySnapshot(() => 3);

      const snaps = await backup.listRecoverySnapshots();
      expect(snaps).toHaveLength(2);
      expect(snaps.map((s) => s.exportedAt).sort()).toEqual([2, 3]); // v1's snapshot (ts=1) is gone
    });

    it('a corrupt current snapshot does not prevent restoring from previous', async () => {
      const db = openTestDb();
      migrate(db);
      const io = fakeIo();
      const backup = new Backup(db, fakeCrypto(), io);

      db_seed(db, 'good-value');
      await backup.retrySnapshot(() => 1); // becomes "previous" after the next snapshot
      await backup.retrySnapshot(() => 2); // becomes "current"
      io.current!.content = '{not valid json'; // simulate corruption of current only

      const target = openTestDb();
      migrate(target);
      const targetBackup = new Backup(target, fakeCrypto(), io);
      const snaps = await targetBackup.listRecoverySnapshots();
      const currentHandle = snaps.find((s) => s.handle.slot === 'current')!.handle;
      const previousHandle = snaps.find((s) => s.handle.slot === 'previous')!.handle;

      await expect(targetBackup.restoreRecoverySnapshot(currentHandle)).rejects.toThrow();
      await targetBackup.restoreRecoverySnapshot(previousHandle);
      expect(target.get<{ value: string }>("SELECT value FROM meta WHERE key = 'mark'")?.value).toBe('good-value');
    });
  });

  describe('snapshotIfDue (§19 "weekly (auto): encrypted export. Silent unless it fails")', () => {
    const DAY = 24 * 60 * 60 * 1000;

    it('runs immediately when nothing has ever succeeded, without opening the share sheet', async () => {
      const db = openTestDb();
      migrate(db);
      const io = fakeIo();
      const backup = new Backup(db, fakeCrypto(), io);

      const ran = await backup.snapshotIfDue(() => 1_700_000_000_000);

      expect(ran).toBe(true);
      expect(io.shared).toEqual([]); // no share sheet — this is the silent path
      expect(backup.snapshotLastOkAt()).toBe(1_700_000_000_000);
    });

    it('skips (returns false) when less than a week has passed since the last success', async () => {
      const db = openTestDb();
      migrate(db);
      const io = fakeIo();
      const backup = new Backup(db, fakeCrypto(), io);
      const start = 1_700_000_000_000;
      await backup.snapshotIfDue(() => start);

      const result = await backup.snapshotIfDue(() => start + 3 * DAY);

      expect(result).toBe(false);
      expect(backup.snapshotLastOkAt()).toBe(start); // untouched
    });

    it('runs again once a full week has passed', async () => {
      const db = openTestDb();
      migrate(db);
      const io = fakeIo();
      const backup = new Backup(db, fakeCrypto(), io);
      const start = 1_700_000_000_000;
      await backup.snapshotIfDue(() => start);

      const result = await backup.snapshotIfDue(() => start + 7 * DAY);

      expect(result).toBe(true);
      expect(backup.snapshotLastOkAt()).toBe(start + 7 * DAY);
    });

    it('throws (rather than swallowing) on failure, recording an allowlisted code and leaving snapshotLastOkAt untouched', async () => {
      const db = openTestDb();
      migrate(db);
      const io = fakeIo();
      io.writeRecoverySnapshot = async () => {
        throw new Error('disk full');
      };
      const backup = new Backup(db, fakeCrypto(), io);

      await expect(backup.snapshotIfDue(() => 1_700_000_000_000)).rejects.toThrow('disk full');
      expect(backup.snapshotLastOkAt()).toBeNull();
      expect(backup.status(() => 1_700_000_000_000).snapshotLastError).toBe('storage_unavailable');
    });
  });

  describe('status() — attention boundaries (wall-clock, Slice 4)', () => {
    const DAY = 24 * 60 * 60 * 1000;

    it('snapshot attention: needed before any success, clears on success, reappears on a later failure', async () => {
      const db = openTestDb();
      migrate(db);
      const io = fakeIo();
      const backup = new Backup(db, fakeCrypto(), io);

      expect(backup.status(() => 1000).snapshotAttentionNeeded).toBe(true); // fresh install

      await backup.retrySnapshot(() => 1000);
      expect(backup.status(() => 1000).snapshotAttentionNeeded).toBe(false);

      io.writeRecoverySnapshot = async () => {
        throw new Error('boom');
      };
      await expect(backup.retrySnapshot(() => 2000)).rejects.toThrow();
      expect(backup.status(() => 2000).snapshotAttentionNeeded).toBe(true); // a later failure reopens it
    });

    it('external attention: not needed inside the 7-day grace period, needed exactly after it', () => {
      const db = openTestDb();
      migrate(db);
      // trial_start is a logical 'YYYY-MM-DD' date (OnboardingFlow.tsx), not epoch ms —
      // 1970-01-01 parses to epoch 0, keeping the offsets below easy to read.
      meta.set(db, 'trial_start', '1970-01-01');
      const backup = new Backup(db, fakeCrypto(), fakeIo());

      expect(backup.status(() => 7 * DAY - 1).externalAttentionNeeded).toBe(false);
      expect(backup.status(() => 7 * DAY + 1).externalAttentionNeeded).toBe(true);
    });

    it('external attention: clears on confirmation, needed again exactly after 90 days stale', () => {
      const db = openTestDb();
      migrate(db);
      meta.set(db, 'trial_start', '1970-01-01');
      const backup = new Backup(db, fakeCrypto(), fakeIo());

      backup.confirmExternalBackupSaved(() => 10_000);
      expect(backup.status(() => 10_000 + 90 * DAY - 1).externalAttentionNeeded).toBe(false);
      expect(backup.status(() => 10_000 + 90 * DAY + 1).externalAttentionNeeded).toBe(true);
    });
  });
});

// ---------------------------------------------------------------------------
// S06 — the edition's data: format 2 dumps, format 1 compatibility, the
// in-restore legacy import and the pre-edition recovery slot.
// ---------------------------------------------------------------------------

const NOW = 1_800_000_000_000;
const TODAY = logicalDate(NOW);
const at = () => NOW;

function fresh(): SqlDb {
  const db = openTestDb();
  migrate(db);
  return db;
}

/** Every row of every backed-up table, for "nothing changed" checks. */
function contents(db: SqlDb): string {
  return JSON.stringify(BACKUP_TABLES.map((t) => [t, db.all(`SELECT * FROM ${t} ORDER BY rowid`)]));
}

type Row = Record<string, unknown>;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** A file written by the v14 release (format 1): ladder and source columns, no edition tables. */
function v14FormatOne(): BackupDump {
  return {
    formatVersion: 1,
    exportedAt: 1_700_000_000_000,
    tables: {
      events: [
        {
          id: 1, ts: 1_700_000_000_000, tz_offset: 0, local_date: '2026-10-07', type: 'seal', book: 'JHN', chapter: 3,
          sitting: null, duration_ms: null, scroll_pct: null, before_nudge: null, exp_id: null, exp_arm: null,
          build_sha: 'old', verses_count: 36, target_verses: null, verse_first: 1, verse_last: 36,
        },
      ],
      days: [],
      exp_phases: [],
      decisions: [],
      bandit: [],
      cue: [],
      passages: [
        { id: 4, book: 'JHN', chapter: 3, verse_start: 16, verse_end: 17, marked_at: 10, promoted_at: 20, box: 3, due_date: '2026-10-09', last_grade: 'held', held_since: null, rung: null, source: null },
        { id: 7, book: 'JHN', chapter: 3, verse_start: 1, verse_end: 3, marked_at: 11, promoted_at: null, box: 1, due_date: null, last_grade: null, held_since: null, rung: null, source: null },
        { id: 9, book: 'PSA', chapter: 23, verse_start: 1, verse_end: 6, marked_at: 12, promoted_at: 22, box: 5, due_date: null, last_grade: 'held', held_since: '2026-09-01', rung: 6, source: 'added' },
      ],
      partner: [],
      srbai: [],
      reports: [],
      state: [],
      probes: [],
      profile: [],
      meta: [{ key: 'trial_seed', value: '42' }],
      headnotes: [],
    },
  };
}

/** A file written before the cloze ladder (pre-v12): no rung/source, no probes/profile/headnotes tables. */
function preV12FormatOne(): BackupDump {
  return {
    formatVersion: 1,
    exportedAt: 1_600_000_000_000,
    tables: {
      events: [{ id: 1, ts: 1_600_000_000_000, tz_offset: 0, local_date: '2026-03-01', type: 'seal', book: 'ROM', chapter: 8, sitting: null, duration_ms: null, scroll_pct: null, before_nudge: null, exp_id: null, exp_arm: null, build_sha: 'older' }],
      days: [],
      exp_phases: [],
      decisions: [],
      bandit: [],
      cue: [],
      passages: [
        { id: 2, book: 'ROM', chapter: 8, verse_start: 28, verse_end: 28, marked_at: 5, promoted_at: 6, box: 4, due_date: '2026-03-05', last_grade: 'held', held_since: null },
        { id: 3, book: 'ROM', chapter: 8, verse_start: 38, verse_end: 39, marked_at: 7, promoted_at: null, box: 1, due_date: null, last_grade: null, held_since: null },
      ],
      partner: [],
      srbai: [],
      reports: [],
      state: [],
      meta: [{ key: 'trial_seed', value: '7' }],
    },
  };
}

/** A db the edition has been using: graded and undone cards, a tombstone, a resumed answer, bookmarks and a note. */
function seedEdition(db: SqlDb) {
  db.run(
    `INSERT INTO events (id, ts, tz_offset, local_date, type, build_sha)
     VALUES (1, 1, 0, '2026-12-01', 'seal', 's'), (2, 2, 0, '2026-12-01', 'recall_graded', 's'), (3, 3, 0, '2026-12-01', 'recall_undone', 's')`,
  );
  db.run(
    `INSERT INTO passages (id, book, chapter, verse_start, verse_end, marked_at, promoted_at, box, due_date)
     VALUES (1, 'JHN', 3, 16, 17, 1, 2, 2, '2026-12-02'), (2, 'JHN', 3, 1, 3, 1, 2, 1, '2026-12-01'), (3, 'ROM', 8, 28, 28, 1, NULL, 1, NULL)`,
  );
  const card = JSON.stringify({ configVersion: SCHEDULER_CONFIG_VERSION, cardId: '1', dueAt: NOW, lastReviewAt: null, state: 1 });
  db.run(
    `INSERT INTO review_cards (card_id, passage_id, revision, mode, state, model_version, card_json, due_ms, due_day, paused,
       buried_until, introduced_day, cohort, rung, legacy_json, created_at, updated_at)
     VALUES (1, 1, 3, 'fsrs', 1, ?, ?, ?, '2026-12-02', 0, NULL, '2026-12-01', 'new', 2, NULL, 1, 2),
            (2, 2, 0, 'legacy', NULL, NULL, NULL, NULL, '2026-12-01', 1, '2026-12-03', '2026-12-01', 'imported', 1, '{"box":1}', 1, 1)`,
    [SCHEDULER_CONFIG_VERSION, card, NOW],
  );
  db.run(
    `INSERT INTO review_history (id, event_id, card_id, action, linked_event_id, rating, clock_ms, day, revlog_json, before_json, after_json, config_version)
     VALUES (1, 2, 1, 'rated', NULL, 'hard', 2, '2026-12-01', '{"rating":"hard"}', '{"revision":1}', '{"revision":2}', ?),
            (2, 3, 1, 'undone', 2, NULL, 3, '2026-12-01', NULL, '{"revision":2}', '{"revision":3}', ?),
            (3, NULL, 5, 'deleted', NULL, NULL, 4, '2026-12-01', NULL, NULL, NULL, NULL)`,
    [SCHEDULER_CONFIG_VERSION, SCHEDULER_CONFIG_VERSION],
  );
  db.run(
    `INSERT INTO review_session (id, version, day, ordered_ids, current_id, current_revision, side, source, undo_json, admissions_json, updated_at)
     VALUES (1, 4, '2026-12-01', '[2,1]', 2, 0, 'answer', 'due', '{"cardId":1,"revision":3}', '{"new":1}', 5)`,
  );
  db.run(
    `INSERT INTO bookmarks (id, book, chapter, verse_start, verse_end, created_at, updated_at)
     VALUES (1, 'JHN', 3, 16, 17, 6, 6), (2, 'JHN', 3, 1, 3, 7, 7)`,
  );
  db.run(
    `INSERT INTO passage_notes (id, book, chapter, verse_start, verse_end, text, created_at, updated_at)
     VALUES (1, 'JHN', 3, 16, 16, 'For God so loved', 8, 9)`,
  );
  meta.set(db, IMPORT_MARKER_KEY, '{"at":1,"day":"2026-12-01"}');
  meta.set(db, CARD_ID_HIGH_KEY, '5');
}

/** The v14 release's restoreDump, in behaviour: what an installed old build would do with a file. */
function releaseRestore(db: SqlDb, dump: { formatVersion: number; tables: Record<string, Row[]> }) {
  if (dump.formatVersion !== 1) throw new Error(`Unsupported backup format version: ${dump.formatVersion}`);
  db.tx(() => {
    for (const table of LEGACY_BACKUP_TABLES) {
      const rows = dump.tables[table] ?? [];
      db.run(`DELETE FROM ${table}`);
      const live = new Set(db.all<{ name: string }>(`PRAGMA table_info(${table})`).map((c) => c.name));
      for (const row of rows) {
        const cols = Object.keys(row).filter((c) => live.has(c));
        if (cols.length === 0) continue;
        db.run(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c] as never));
      }
    }
  });
}

function v14Db(): SqlDb {
  const db = openTestDb();
  for (const stmt of MIGRATIONS.slice(0, 14).flat()) db.run(stmt);
  db.run('PRAGMA user_version = 14');
  return db;
}

describe('format 2 dumps (the edition)', () => {
  it('emits format 2 with every table and the versions it was written under', () => {
    const db = fresh();
    seedEdition(db);
    const dump = buildDump(db, at);
    expect(dump.formatVersion).toBe(2);
    expect(dump.exportedAt).toBe(NOW);
    if (dump.formatVersion !== 2) throw new Error('unreachable');
    expect(dump.schemaVersion).toBe(schemaVersion(db));
    expect(dump.schedulerConfigVersion).toBe(SCHEDULER_CONFIG_VERSION);
    expect([...BACKUP_TABLES]).toEqual([...LEGACY_BACKUP_TABLES, ...REVIEW_BACKUP_TABLES, ...PRAYER_BACKUP_TABLES]);
    expect([...PRAYER_BACKUP_TABLES]).toEqual(['prayer_points']);
    expect(Object.keys(dump.tables)).toEqual([...BACKUP_TABLES]);
    expect(dump.tables.review_history).toHaveLength(3);
  });

  // interface-audit S15: S14's staged reading and resolved book-end offer travel with the dump.
  it('carries the staged reading and the resolved book-end offer, restored as they were', () => {
    const source = fresh();
    seedEdition(source);
    meta.set(source, 'pending_reading', '{"book":"ruth","chapter":1,"stagedOn":"2026-12-01"}');
    meta.set(source, 'book_end_offer_done', 'ruth:2026-12-01');
    const dump = buildDump(source, at);
    const keys = (dump.tables.meta as { key: string }[]).map((r) => r.key);
    expect(keys).toEqual(expect.arrayContaining(['pending_reading', 'book_end_offer_done']));
    const target = fresh();
    restoreDump(target, dump, { now: at });
    expect(meta.get(target, 'pending_reading')).toBe('{"book":"ruth","chapter":1,"stagedOn":"2026-12-01"}');
    expect(meta.get(target, 'book_end_offer_done')).toBe('ruth:2026-12-01');
  });

  it('carries a finished book still waiting for its next one (end-of-book S01); an older backup has none', () => {
    const source = fresh();
    seedEdition(source);
    meta.set(source, 'awaiting_next_book', meta.get(source, 'current_book') ?? 'jude');
    const dump = buildDump(source, at);
    const target = fresh();
    restoreDump(target, dump, { now: at });
    expect(meta.get(target, 'awaiting_next_book')).toBe(meta.get(source, 'awaiting_next_book'));
    const plain = fresh();
    seedEdition(plain);
    const older = fresh();
    restoreDump(older, buildDump(plain, at), { now: at });
    expect(meta.get(older, 'awaiting_next_book')).toBeNull();
  });

  it('never carries cached chapter bodies', () => {
    const db = fresh();
    seedEdition(db);
    db.run(`INSERT INTO chapter_cache (translation, book, chapter, verses_json, fetched_at) VALUES ('niv', 'JHN', 3, '["CACHED-BODY"]', 1)`);
    const json = JSON.stringify(buildDump(db, at));
    expect(json).not.toContain('CACHED-BODY');
    expect(json).not.toContain('verses_json');
  });

  it('round-trips a plain export, resuming the revealed answer, undo and queue', async () => {
    const source = fresh();
    seedEdition(source);
    const io = fakeIo();
    await new Backup(source, fakeCrypto(), io).exportNow(at);
    const uri = 'file:///picked/edition.json';
    io.files.set(uri, io.writtenShareFiles.get(io.shared[0])!);

    const target = fresh();
    await new Backup(target, fakeCrypto(), io).restoreFrom(uri, undefined, at);
    expect(contents(target)).toEqual(contents(source));
    expect(target.get('SELECT side, current_id, undo_json, ordered_ids FROM review_session')).toEqual({
      side: 'answer',
      current_id: 2,
      undo_json: '{"cardId":1,"revision":3}',
      ordered_ids: '[2,1]',
    });
    expect(target.get('SELECT rating FROM review_history WHERE id = 1')).toEqual({ rating: 'hard' });
    expect(nextReviewCardId(target)).toBe(6); // above the deleted card 5
  });

  it('round-trips an encrypted recovery snapshot', async () => {
    const source = fresh();
    seedEdition(source);
    const io = fakeIo();
    const backup = new Backup(source, fakeCrypto(), io);
    await backup.enableEncryption('pass');
    await backup.retrySnapshot(at);
    expect(JSON.parse(io.current!.content).encrypted).toBe(true);

    const target = fresh();
    const restoreTo = new Backup(target, fakeCrypto(), io);
    await expect(restoreTo.restoreRecoverySnapshot({ slot: 'current' }, undefined, at)).rejects.toThrow(/passphrase/);
    await restoreTo.restoreRecoverySnapshot({ slot: 'current' }, 'pass', at);
    // retrySnapshot records its own success after the dump was taken; that bookkeeping is not in the file.
    source.run("DELETE FROM meta WHERE key IN ('recovery_snapshot_last_ok', 'recovery_snapshot_last_error')");
    expect(contents(target)).toEqual(contents(source));
  });

  it('keeps card ids above a deleted highest card after restore', () => {
    const source = fresh();
    source.run(
      `INSERT INTO passages (id, book, chapter, verse_start, verse_end, marked_at, promoted_at, box)
       VALUES (1, 'JHN', 1, 1, 1, 1, 2, 1), (2, 'JHN', 1, 2, 2, 1, 2, 1), (3, 'JHN', 1, 3, 3, 1, 2, 1)`,
    );
    source.tx(() => void importLegacy(source, { now: NOW, today: TODAY }));
    expect(source.all('SELECT card_id FROM review_cards ORDER BY card_id')).toEqual([{ card_id: 1 }, { card_id: 2 }, { card_id: 3 }]);
    // Card 3 and its passage go, with no history row left behind at all.
    source.run('DELETE FROM review_cards WHERE card_id = 3');
    source.run('DELETE FROM passages WHERE id = 3');

    const target = fresh();
    restoreDump(target, buildDump(source, at), { now: at });
    expect(nextReviewCardId(target)).toBe(4);
  });

  it('validates row keys against live columns: an unknown key in a legacy table is dropped, never spliced into SQL', () => {
    const db = fresh();
    seedEdition(db);
    const dump = buildDump(db, at);
    dump.tables.meta.push({ key: 'x', value: '1', "value) VALUES ('y', 'z'); DROP TABLE events; --": 'evil' });
    const target = fresh();
    restoreDump(target, dump, { now: at });
    expect(meta.get(target, 'x')).toBe('1');
    expect(target.all('SELECT id FROM events')).toHaveLength(3);
  });

  type Tables = Record<string, Row[]>;
  type Mutation = [string, (d: { tables: Tables } & Record<string, unknown>) => void];
  const card = (d: { tables: Tables }, i = 0) => d.tables.review_cards[i];
  const mutations: Mutation[] = [
    ['a dropped edition table', (d) => void delete d.tables.review_session],
    ['a dropped legacy table', (d) => void delete d.tables.headnotes],
    ['a table that is not a list', (d) => void ((d.tables as Record<string, unknown>).bookmarks = 'x')],
    ['a row that is not an object', (d) => void (d.tables.bookmarks as unknown[]).push(7)],
    ['a nested value', (d) => void (card(d).card_json = { configVersion: SCHEDULER_CONFIG_VERSION })],
    ['a missing required column', (d) => void delete card(d).due_day],
    ['an unknown column in an edition table', (d) => void (card(d).evil = 1)],
    ['duplicate card ids', (d) => void d.tables.review_cards.push({ ...card(d), passage_id: 3 })],
    ['two cards for one passage', (d) => void d.tables.review_cards.push({ ...card(d), card_id: 4 })],
    ['an orphaned live card', (d) => void (card(d, 1).passage_id = 99)],
    ['a live card reusing a deleted card id', (d) => void d.tables.review_cards.push({ ...card(d), card_id: 5, passage_id: 3 })],
    ['a card id above the recorded high-water mark', (d) => void (d.tables.meta.find((r) => r.key === CARD_ID_HIGH_KEY)!.value = '1')],
    ['a session pointing at a missing card', (d) => void (d.tables.review_session[0].ordered_ids = '[2,1,8]')],
    ['a session whose current card is missing', (d) => void (d.tables.review_session[0].current_id = 8)],
    ['a corrupt session queue', (d) => void (d.tables.review_session[0].ordered_ids = '[2,')],
    ['a corrupt undo snapshot', (d) => void (d.tables.review_session[0].undo_json = '{nope')],
    ['two session rows', (d) => void d.tables.review_session.push({ ...d.tables.review_session[0], id: 2 })],
    ['history pointing at a missing event', (d) => void (d.tables.review_history[0].event_id = 99)],
    ['history linking a missing event', (d) => void (d.tables.review_history[1].linked_event_id = 99)],
    ['history sharing one event', (d) => void (d.tables.review_history[1].event_id = 2)],
    ['an incompatible card model version', (d) => void (card(d).model_version = 'fsrs-6/old')],
    ['a card body from another scheduler config', (d) => void (card(d).card_json = JSON.stringify({ configVersion: 'fsrs-6/old' }))],
    ['a corrupt card body', (d) => void (card(d).card_json = '{nope')],
    ['an incompatible scheduler config', (d) => void (d.schedulerConfigVersion = 'fsrs-6/old')],
    ['a newer schema (unsafe downgrade)', (d) => void (d.schemaVersion = 99)],
    ['an unknown format', (d) => void (d.formatVersion = 3)],
  ];

  it.each(mutations)('rejects %s before replacing anything', (_name, mutate) => {
    const source = fresh();
    seedEdition(source);
    const dump = clone(buildDump(source, at)) as unknown as { tables: Tables } & Record<string, unknown>;
    mutate(dump);

    const target = fresh();
    seedEdition(target);
    target.run(`INSERT INTO passage_notes (book, chapter, verse_start, verse_end, text, created_at, updated_at) VALUES ('PSA', 1, 1, 1, 'Mine', 1, 1)`);
    const before = contents(target);
    expect(() => restoreDump(target, dump as unknown as BackupDump, { now: at })).toThrow();
    expect(contents(target)).toEqual(before);
  });

  it('rejects corrupt JSON in a stored file, leaving the db alone', async () => {
    const target = fresh();
    seedEdition(target);
    const before = contents(target);
    const io = fakeIo();
    io.files.set('file:///bad.json', '{"formatVersion":1,"encrypted":false,"payload":{"formatVersion":2,');
    await expect(new Backup(target, fakeCrypto(), io).restoreFrom('file:///bad.json', undefined, at)).rejects.toThrow();
    expect(contents(target)).toEqual(before);
  });

  it('rolls the whole restore back when a write fails part-way', () => {
    const source = fresh();
    seedEdition(source);
    const dump = buildDump(source, at);
    const target = fresh();
    target.run(`INSERT INTO meta (key, value) VALUES ('mine', '1')`);
    const before = contents(target);
    const failing: SqlDb = {
      ...target,
      run(sql, params) {
        if (/INSERT INTO passage_notes/.test(sql)) throw new Error('injected write failure');
        target.run(sql, params);
      },
    };
    expect(() => restoreDump(failing, dump, { now: at })).toThrow('injected write failure');
    expect(contents(target)).toEqual(before);
  });
});

describe('format 1 dumps (old files, pre-ladder files and the pre-edition snapshot)', () => {
  /** A device that already runs the edition: only there does an old file get imported. */
  function activated(): SqlDb {
    const db = fresh();
    meta.set(db, IMPORT_MARKER_KEY, JSON.stringify({ at: 1, day: "2026-12-01" }));
    return db;
  }

  it("before activation, restores an old file without importing, so activation can still snapshot and import later", async () => {
    const db = fresh();
    db.run(`INSERT INTO bookmarks (book, chapter, verse_start, verse_end, created_at, updated_at) VALUES ('JHN', 1, 1, 1, 1, 1)`);
    expect(reviewsInitialised(db)).toBe(false);
    const file = v14FormatOne();
    restoreDump(db, clone(file), { now: at });
    expect(db.all("SELECT * FROM passages ORDER BY id")).toEqual(file.tables.passages);
    for (const t of ['review_cards', 'review_history', 'review_session', 'passage_notes']) expect(db.all(`SELECT * FROM ${t}`), t).toEqual([]);
    expect(db.all('SELECT book FROM bookmarks')).toEqual([{ book: 'JHN' }]); // a format-1 file never held bookmarks: kept
    expect(meta.get(db, IMPORT_MARKER_KEY)).toBeNull();
    expect(meta.get(db, CARD_ID_HIGH_KEY)).toBeNull();
    expect(reviewsInitialised(db)).toBe(false);

    const io = fakeIo();
    await new Backup(db, fakeCrypto(), io).writePreEditionSnapshot(at);
    expect(JSON.parse(io.preEdition!.content).payload.tables.passages).toEqual(file.tables.passages);
  });

  it("after activation, an old file is imported in the same restore", () => {
    const db = activated();
    restoreDump(db, clone(v14FormatOne()), { now: at });
    expect(db.all("SELECT passage_id FROM review_cards ORDER BY passage_id")).toEqual([{ passage_id: 4 }, { passage_id: 9 }]);
    expect(JSON.parse(meta.get(db, IMPORT_MARKER_KEY)!)).toEqual({ at: NOW, day: TODAY });
  });

  it('restores a v14 file, importing each learned passage once as a legacy-due card', () => {
    const db = fresh();
    seedEdition(db); // the review store is replaced by the deliberate restore; bookmarks and notes are kept
    const readerOwned = JSON.stringify([db.all('SELECT * FROM bookmarks'), db.all('SELECT * FROM passage_notes')]);
    const file = v14FormatOne();
    restoreDump(db, clone(file), { now: at });

    expect(db.all('SELECT * FROM passages ORDER BY id')).toEqual(file.tables.passages); // preserved verbatim
    expect(db.all('SELECT * FROM events')).toEqual(file.tables.events); // no event added or changed
    for (const t of ['review_history', 'review_session']) expect(db.all(`SELECT * FROM ${t}`), t).toEqual([]);
    expect(JSON.stringify([db.all('SELECT * FROM bookmarks'), db.all('SELECT * FROM passage_notes')])).toBe(readerOwned);

    const cards = db.all<Row>('SELECT * FROM review_cards ORDER BY passage_id');
    expect(cards.map((c) => c.passage_id)).toEqual([4, 9]); // the candidate stays unscheduled
    expect(cards[0]).toMatchObject({
      card_id: 1, revision: 0, mode: 'legacy', state: null, model_version: null, card_json: null, due_ms: null,
      due_day: '2026-10-09', paused: 0, buried_until: null, cohort: 'imported', rung: 5, introduced_day: TODAY, // box 3 → rung 5
      created_at: NOW, updated_at: NOW,
    });
    expect(cards[1]).toMatchObject({ card_id: 2, due_day: TODAY, rung: 6 }); // no due date → due today; stored rung wins
    expect(JSON.parse(cards[1].legacy_json as string)).toEqual({
      passage_id: 9, box: 5, due_date: null, rung: 6, effective_rung: 6, source: 'added', marked_at: 12,
      promoted_at: 22, held_since: '2026-09-01', last_grade: 'held',
    });
    expect(reviewsInitialised(db)).toBe(true);
    expect(nextReviewCardId(db)).toBe(3);
  });

  it('restores a pre-ladder file whose rung follows the effective rung of its box', () => {
    const db = activated();
    restoreDump(db, clone(preV12FormatOne()), { now: at });
    expect(db.all('SELECT * FROM probes')).toEqual([]);
    expect(db.get('SELECT rung, source FROM passages WHERE id = 2')).toEqual({ rung: null, source: null });
    expect(db.all('SELECT passage_id, due_day, rung FROM review_cards')).toEqual([{ passage_id: 2, due_day: '2026-03-05', rung: 7 }]); // box 4 → rung 7
  });

  it('restoring the same old file twice gives the same cards', () => {
    const db = activated();
    restoreDump(db, clone(v14FormatOne()), { now: at });
    const first = contents(db);
    restoreDump(db, clone(v14FormatOne()), { now: at });
    expect(contents(db)).toEqual(first);
  });

  it.each(['events', 'passages', 'meta', 'state'])('rejects an old file missing %s, which it always had', (table) => {
    const db = fresh();
    seedEdition(db);
    const before = contents(db);
    const file = clone(v14FormatOne());
    delete file.tables[table];
    expect(() => restoreDump(db, file, { now: at })).toThrow();
    expect(contents(db)).toEqual(before);
  });

  it('emits the legacy shape on request, readable by the v14 release and by this one', () => {
    const db = fresh();
    db.run(
      `INSERT INTO passages (id, book, chapter, verse_start, verse_end, marked_at, promoted_at, box, due_date, rung, source)
       VALUES (1, 'JHN', 3, 16, 17, 1, 2, 4, '2026-12-20', 5, NULL)`,
    );
    meta.set(db, 'trial_seed', '42');
    const dump = buildDump(db, at, { format: 1 });
    expect(Object.keys(dump)).toEqual(['formatVersion', 'exportedAt', 'tables']);
    expect(dump.formatVersion).toBe(1);
    expect(Object.keys(dump.tables)).toEqual([...LEGACY_BACKUP_TABLES]);

    const release = v14Db();
    releaseRestore(release, clone(dump));
    expect(release.all('SELECT * FROM passages')).toEqual(db.all('SELECT * FROM passages'));

    const edition = activated();
    restoreDump(edition, clone(dump), { now: at });
    expect(edition.all('SELECT passage_id, due_day, rung FROM review_cards')).toEqual([{ passage_id: 1, due_day: '2026-12-20', rung: 5 }]);
  });
});

describe('importLegacy (the caller owns the transaction)', () => {
  function promoted(db: SqlDb) {
    db.run(
      `INSERT INTO passages (id, book, chapter, verse_start, verse_end, marked_at, promoted_at, box, due_date)
       VALUES (1, 'JHN', 3, 16, 17, 1, 2, 2, '2026-12-02'), (2, 'JHN', 3, 1, 3, 1, NULL, 1, NULL), (8, 'ROM', 8, 1, 1, 1, 2, 1, NULL)`,
    );
  }

  it('is idempotent, keeps candidates unscheduled and writes its marker once', () => {
    const db = fresh();
    promoted(db);
    let first: ReturnType<typeof importLegacy> | undefined;
    db.tx(() => void (first = importLegacy(db, { now: NOW, today: TODAY })));
    expect(first).toEqual({ imported: [{ cardId: 1, passageId: 1 }, { cardId: 2, passageId: 8 }], existing: 0 });
    const marker = meta.get(db, IMPORT_MARKER_KEY);
    expect(JSON.parse(marker!)).toEqual({ at: NOW, day: TODAY });

    let second: ReturnType<typeof importLegacy> | undefined;
    db.tx(() => void (second = importLegacy(db, { now: NOW + 1, today: '2099-01-01' })));
    expect(second).toEqual({ imported: [], existing: 2 });
    expect(meta.get(db, IMPORT_MARKER_KEY)).toBe(marker);
    expect(db.all('SELECT passage_id FROM review_cards ORDER BY card_id')).toEqual([{ passage_id: 1 }, { passage_id: 8 }]);
  });

  it('infers no ratings, adds no repetitions and never touches events or passages', () => {
    const db = fresh();
    promoted(db);
    db.run(`INSERT INTO events (ts, tz_offset, local_date, type, build_sha) VALUES (1, 0, '2026-12-01', 'recall_graded', 's')`);
    const passages = JSON.stringify(db.all('SELECT * FROM passages'));
    const events = JSON.stringify(db.all('SELECT * FROM events'));
    db.tx(() => void importLegacy(db, { now: NOW, today: TODAY }));
    expect(db.all('SELECT * FROM review_history')).toEqual([]);
    expect(JSON.stringify(db.all('SELECT * FROM passages'))).toBe(passages);
    expect(JSON.stringify(db.all('SELECT * FROM events'))).toBe(events);
  });

  it('allocates above tombstones and skips passages that already have a card', () => {
    const db = fresh();
    promoted(db);
    db.run(`INSERT INTO review_history (card_id, action, clock_ms, day) VALUES (40, 'deleted', 1, '2026-12-01')`);
    db.run(
      `INSERT INTO review_cards (card_id, passage_id, mode, due_day, introduced_day, cohort, created_at, updated_at)
       VALUES (12, 1, 'fsrs', '2026-12-05', '2026-12-01', 'new', 1, 1)`,
    );
    db.tx(() => void importLegacy(db, { now: NOW, today: TODAY }));
    expect(db.all('SELECT card_id, passage_id, cohort FROM review_cards ORDER BY card_id')).toEqual([
      { card_id: 12, passage_id: 1, cohort: 'new' },
      { card_id: 41, passage_id: 8, cohort: 'imported' },
    ]);
    expect(meta.get(db, CARD_ID_HIGH_KEY)).toBe('41');
  });

  it('rejects an invalid clock rather than guessing a day', () => {
    const db = fresh();
    expect(() => importLegacy(db, { now: Number.NaN, today: TODAY })).toThrow();
    expect(() => importLegacy(db, { now: NOW, today: '12/01/2026' })).toThrow();
  });

  it('treats a v2 snapshot made before activation as uninitialised', () => {
    const source = fresh();
    promoted(source);
    const target = fresh();
    restoreDump(target, buildDump(source, at), { now: at });
    expect(target.all('SELECT * FROM review_cards')).toEqual([]);
    expect(reviewsInitialised(target)).toBe(false);
    target.tx(() => void importLegacy(target, { now: NOW, today: TODAY }));
    expect(reviewsInitialised(target)).toBe(true);
  });
});

describe('the pre-edition snapshot (release safety)', () => {
  function legacyDb(): SqlDb {
    const db = fresh();
    db.run(
      `INSERT INTO passages (id, book, chapter, verse_start, verse_end, marked_at, promoted_at, box, due_date, rung)
       VALUES (1, 'JHN', 3, 16, 17, 1, 2, 3, '2026-12-19', 4), (2, 'JHN', 3, 1, 3, 1, NULL, 1, NULL, NULL)`,
    );
    db.run(`INSERT INTO events (ts, tz_offset, local_date, type, build_sha) VALUES (1, 0, '2026-12-01', 'seal', 's')`);
    meta.set(db, 'trial_seed', '42');
    return db;
  }

  it('writes a format-1 dump to its own slot and resolves only once the write completes', async () => {
    const db = legacyDb();
    const io = fakeIo();
    let finish: () => void = () => {};
    const written: string[] = [];
    io.writePreEditionSnapshot = (content, info) =>
      new Promise<void>((resolve) => {
        finish = () => {
          io.preEdition = { content, ...info };
          written.push(content);
          resolve();
        };
      });
    let settled = false;
    const pending = new Backup(db, fakeCrypto(), io).writePreEditionSnapshot(at).then(() => {
      settled = true;
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(settled).toBe(false);
    finish();
    await pending;
    expect(settled).toBe(true);

    const stored = JSON.parse(written[0]);
    expect(stored).toMatchObject({ formatVersion: 1, encrypted: false });
    expect(stored.payload.formatVersion).toBe(1);
    expect(Object.keys(stored.payload.tables)).toEqual([...LEGACY_BACKUP_TABLES]);
    expect(io.preEdition!.exportedAt).toBe(NOW);
    expect(io.current).toBeNull(); // the weekly slots are not involved
  });

  it('honours the encryption setting exactly as recovery snapshots do', async () => {
    const db = legacyDb();
    const io = fakeIo();
    const backup = new Backup(db, fakeCrypto(), io);
    await backup.enableEncryption('pass');
    await backup.writePreEditionSnapshot(at);
    expect(io.preEdition!.encrypted).toBe(true);
    expect(JSON.parse(io.preEdition!.content).encrypted).toBe(true);

    io.secrets.clear(); // encryption on, passphrase gone: refuse rather than write plain text
    const before = io.preEdition;
    await expect(backup.writePreEditionSnapshot(at)).rejects.toThrow(/passphrase/);
    expect(io.preEdition).toBe(before);
  });

  it('is never touched by current→previous rotation', async () => {
    const db = legacyDb();
    const io = fakeIo();
    const backup = new Backup(db, fakeCrypto(), io);
    await backup.writePreEditionSnapshot(() => 1);
    const original = io.preEdition;
    for (const t of [2, 3, 4]) await backup.retrySnapshot(() => t);
    expect(io.preEdition).toBe(original);
    expect((await backup.listRecoverySnapshots()).map((s) => [s.handle.slot, s.exportedAt])).toEqual([
      ['current', 4],
      ['previous', 3],
      ['pre-edition', 1],
    ]);
  });

  it('round-trips through restore here and through the v14 release', async () => {
    const source = legacyDb();
    const io = fakeIo();
    const backup = new Backup(source, fakeCrypto(), io);
    await backup.enableEncryption('pass');
    await backup.writePreEditionSnapshot(at);

    const target = fresh();
    seedEdition(target);
    await new Backup(target, fakeCrypto(), io).restoreRecoverySnapshot({ slot: 'pre-edition' }, 'pass', at);
    expect(target.all('SELECT * FROM passages')).toEqual(source.all('SELECT * FROM passages'));
    expect(target.all('SELECT * FROM events')).toEqual(source.all('SELECT * FROM events'));
    expect(target.all('SELECT passage_id, due_day, rung, cohort FROM review_cards')).toEqual([
      { passage_id: 1, due_day: '2026-12-19', rung: 4, cohort: 'imported' },
    ]);
    expect(target.all('SELECT id FROM bookmarks ORDER BY id')).toEqual([{ id: 1 }, { id: 2 }]); // the reader's own: kept
    expect(target.all('SELECT id FROM passage_notes')).toEqual([{ id: 1 }]);

    const stored = JSON.parse(io.preEdition!.content);
    const plain = JSON.parse(await decryptPayload(fakeCrypto(), 'pass', stored.payload));
    const release = v14Db();
    releaseRestore(release, plain);
    expect(release.all('SELECT * FROM passages')).toEqual(source.all('SELECT * FROM passages'));
  });

  it('is write-once: a second write is refused and the first is kept', async () => {
    const db = legacyDb();
    const io = fakeIo();
    const backup = new Backup(db, fakeCrypto(), io);
    await backup.writePreEditionSnapshot(() => 1);
    const original = io.preEdition;
    await expect(backup.writePreEditionSnapshot(() => 2)).rejects.toThrow(/already exists/);
    expect(io.preEdition).toBe(original);
  });

  it('refuses once the edition is active, keeping the original snapshot', async () => {
    const db = legacyDb();
    const io = fakeIo();
    const backup = new Backup(db, fakeCrypto(), io);
    await backup.writePreEditionSnapshot(() => 1);
    const original = io.preEdition;
    db.tx(() => void importLegacy(db, { now: NOW, today: TODAY }));
    await expect(backup.writePreEditionSnapshot(at)).rejects.toThrow(/already active/);
    expect(io.preEdition).toBe(original);
  });

  it('a failed write rejects and is not counted as a weekly snapshot', async () => {
    const db = legacyDb();
    const io = fakeIo();
    io.writePreEditionSnapshot = async () => {
      throw new Error('disk full');
    };
    const backup = new Backup(db, fakeCrypto(), io);
    await expect(backup.writePreEditionSnapshot(at)).rejects.toThrow('disk full');
    expect(backup.snapshotLastOkAt()).toBeNull();
    expect(io.preEdition).toBeNull();
  });
});

// Review follow-up to S08: unrated cards, reader-owned tables and old snapshots.
describe('backups of an activated device (S08 follow-up)', () => {
  /** An activated device: one imported card reset to New, one card admitted and never rated, a bookmark and a note. */
  function activatedWithUnrated(): SqlDb {
    const db = fresh();
    const log = new Log({ db, buildSha: 'test-sha', now: at });
    const memory = new Memory(db, log);
    const first = memory.add({ book: 'JHN', chapter: 3, verseStart: 16, verseEnd: 16 }, TODAY, at);
    if (!first.ok) throw new Error('add');
    db.tx(() => void importLegacy(db, { now: NOW, today: TODAY }));
    const second = memory.add({ book: 'PSA', chapter: 23, verseStart: 1, verseEnd: 1 }, TODAY, at);
    if (!second.ok) throw new Error('add');
    memory.reset(first.id, TODAY, at);
    db.run(`INSERT INTO bookmarks (book, chapter, verse_start, verse_end, created_at, updated_at) VALUES ('JHN', 1, 1, 1, 1, 1)`);
    db.run(`INSERT INTO passage_notes (book, chapter, verse_start, verse_end, text, created_at, updated_at) VALUES ('JHN', 1, 1, 1, 'mine', 1, 1)`);
    return db;
  }

  it('accepts New cards with no scheduler payload, and round-trips them', async () => {
    const source = activatedWithUnrated();
    expect(source.all("SELECT state, model_version, card_json FROM review_cards WHERE mode = 'fsrs'")).toEqual([
      { state: 0, model_version: null, card_json: null },
      { state: 0, model_version: null, card_json: null },
    ]);
    const target = fresh();
    restoreDump(target, clone(buildDump(source, at)), { now: at });
    expect(contents(target)).toEqual(contents(source));

    const io = fakeIo();
    await new Backup(source, fakeCrypto(), io).exportNow(at);
    const uri = 'file:///picked/unrated.json';
    io.files.set(uri, io.writtenShareFiles.get(io.shared[0])!);
    const again = fresh();
    await new Backup(again, fakeCrypto(), io).restoreFrom(uri, undefined, at);
    expect(contents(again)).toEqual(contents(source));
  });

  it('still rejects a card past New that has no valid scheduler payload', () => {
    const source = activatedWithUnrated();
    const dump = clone(buildDump(source, at));
    (dump.tables.review_cards[0] as Row).state = 2;
    const target = fresh();
    const before = contents(target);
    expect(() => restoreDump(target, dump, { now: at })).toThrow(/scheduler version/);
    expect(contents(target)).toBe(before);
  });

  it('a format-1 restore leaves bookmarks and notes alone, and imports only on an activated device', () => {
    for (const activate of [false, true]) {
      const db = fresh();
      db.run(`INSERT INTO bookmarks (book, chapter, verse_start, verse_end, created_at, updated_at) VALUES ('JHN', 1, 1, 1, 1, 1)`);
      db.run(`INSERT INTO passage_notes (book, chapter, verse_start, verse_end, text, created_at, updated_at) VALUES ('JHN', 1, 1, 1, 'mine', 1, 1)`);
      if (activate) meta.set(db, IMPORT_MARKER_KEY, JSON.stringify({ at: 1, day: '2026-12-01' }));
      const readerOwned = JSON.stringify([db.all('SELECT * FROM bookmarks'), db.all('SELECT * FROM passage_notes')]);
      restoreDump(db, clone(v14FormatOne()), { now: at });
      expect(JSON.stringify([db.all('SELECT * FROM bookmarks'), db.all('SELECT * FROM passage_notes')])).toBe(readerOwned);
      expect(db.all('SELECT passage_id FROM review_cards ORDER BY passage_id')).toEqual(activate ? [{ passage_id: 4 }, { passage_id: 9 }] : []);
      expect(reviewsInitialised(db)).toBe(activate);
    }
  });

  it('an uninitialised format-2 dump is imported on an activated device, and left uninitialised elsewhere', () => {
    const source = fresh();
    source.run(
      `INSERT INTO passages (id, book, chapter, verse_start, verse_end, marked_at, promoted_at, box, due_date)
       VALUES (1, 'JHN', 3, 16, 17, 1, 2, 2, '2026-12-02'), (2, 'JHN', 3, 1, 3, 1, NULL, 1, NULL)`,
    );
    const dump = buildDump(source, at);

    const plain = fresh();
    restoreDump(plain, clone(dump), { now: at });
    expect(reviewsInitialised(plain)).toBe(false);
    expect(plain.all('SELECT * FROM review_cards')).toEqual([]);

    const active = activatedWithUnrated();
    restoreDump(active, clone(dump), { now: at });
    expect(reviewsInitialised(active)).toBe(true);
    expect(active.all("SELECT passage_id, mode, due_day FROM review_cards")).toEqual([{ passage_id: 1, mode: 'legacy', due_day: '2026-12-02' }]);
    expect(JSON.parse(meta.get(active, IMPORT_MARKER_KEY)!)).toEqual({ at: NOW, day: TODAY });
  });

  it('a snapshot and its sidecar carry the same export time', async () => {
    const db = fresh();
    let t = NOW;
    const ticking = () => (t += 1000);
    const io = fakeIo();
    const backup = new Backup(db, fakeCrypto(), io);
    await backup.retrySnapshot(ticking);
    expect(JSON.parse(io.current!.content).payload.exportedAt).toBe(io.current!.exportedAt);
    await backup.writePreEditionSnapshot(ticking);
    expect(JSON.parse(io.preEdition!.content).payload.exportedAt).toBe(io.preEdition!.exportedAt);
  });
});

// ---------------------------------------------------------------------------
// Prayer points (schema v16): carried by format 2, never by format 1. A file
// that cannot carry them never erases the reader's own. Synthetic lines only.
// ---------------------------------------------------------------------------

describe('prayer points in backups', () => {
  const DAY = '2026-12-20';
  const SOURCE_LINES = ["A friend's exam", "Sam's family", 'The new job', 'Rent each month'];
  const MINE = 'Rest for the week';

  function seedPrayer(db: SqlDb) {
    savePoint(db, { text: SOURCE_LINES[0], timing: { kind: 'daily' } }, DAY, 1);
    savePoint(db, { text: SOURCE_LINES[1], timing: { kind: 'length', length: 'fortnight' } }, DAY, 2);
    savePoint(db, { text: SOURCE_LINES[2], timing: { kind: 'date', eventDay: '2027-01-10', lead: 7 } }, DAY, 3);
    savePoint(db, { text: SOURCE_LINES[3], timing: { kind: 'monthly', day: 31 } }, DAY, 4);
    stopPoint(db, 4, '2026-12-21');
  }

  /** A phone with its own point, to see what a restore does to it. */
  function phone(): SqlDb {
    const db = fresh();
    seedEdition(db);
    savePoint(db, { text: MINE, timing: { kind: 'length', length: 'week' } }, DAY, 9);
    return db;
  }

  const points = (db: SqlDb) => db.all('SELECT * FROM prayer_points ORDER BY id');

  function sourceDump(): BackupDumpV2Like {
    const source = fresh();
    seedEdition(source);
    seedPrayer(source);
    return clone(buildDump(source, at)) as unknown as BackupDumpV2Like;
  }
  type BackupDumpV2Like = { formatVersion: number; schemaVersion: number; tables: Record<string, Row[]> } & Record<string, unknown>;

  it('round-trips a format-2 file, replacing the phone\'s points with the file\'s', () => {
    const source = fresh();
    seedEdition(source);
    seedPrayer(source);
    const target = phone();
    restoreDump(target, buildDump(source, at), { now: at });
    expect(points(target)).toEqual(points(source));
    expect(contents(target)).toEqual(contents(source));
    expect(target.get('SELECT stopped_day FROM prayer_points WHERE id = 4')).toEqual({ stopped_day: '2026-12-21' });
  });

  it('an encrypted export carries no line in the clear, and restores with the passphrase', async () => {
    const source = fresh();
    seedEdition(source);
    seedPrayer(source);
    const io = fakeIo();
    const backup = new Backup(source, fakeCrypto(), io);
    await backup.enableEncryption('pass');
    await backup.exportNow(at);
    const content = io.writtenShareFiles.get(io.shared[0])!;
    expect(JSON.parse(content).encrypted).toBe(true);
    for (const line of SOURCE_LINES) expect(content).not.toContain(line);

    const uri = 'file:///picked/prayer.json';
    io.files.set(uri, content);
    const target = phone();
    await new Backup(target, fakeCrypto(), io).restoreFrom(uri, 'pass', at);
    expect(points(target)).toEqual(points(source));
  });

  it('round-trips each point\'s days', () => {
    const source = fresh();
    seedEdition(source);
    seedPrayer(source);
    savePoint(source, { text: 'The church plant', timing: { kind: 'daily', weekdays: 1 } }, DAY, 5);
    savePoint(source, { text: 'Rest at the weekend', timing: { kind: 'daily', weekdays: 65 } }, DAY, 6);
    const target = phone();
    restoreDump(target, clone(buildDump(source, at)) as BackupDump, { now: at });
    expect(points(target)).toEqual(points(source));
    expect(target.all('SELECT id, weekdays FROM prayer_points ORDER BY id')).toEqual([
      { id: 1, weekdays: null },
      { id: 2, weekdays: null },
      { id: 3, weekdays: null },
      { id: 4, weekdays: null },
      { id: 5, weekdays: 1 },
      { id: 6, weekdays: 65 },
    ]);
  });

  it('a schema-16 file (no weekdays column) restores every daily point as every day', () => {
    const dump = sourceDump();
    dump.schemaVersion = 16;
    for (const p of dump.tables.prayer_points) delete p.weekdays;
    const target = phone();
    restoreDump(target, dump as unknown as BackupDump, { now: at });
    expect(target.all('SELECT id, timing, weekdays FROM prayer_points ORDER BY id')).toEqual([
      { id: 1, timing: 'daily', weekdays: null },
      { id: 2, timing: 'length', weekdays: null },
      { id: 3, timing: 'date', weekdays: null },
      { id: 4, timing: 'monthly', weekdays: null },
    ]);
    expect(target.get('SELECT text FROM prayer_points WHERE id = 1')).toEqual({ text: SOURCE_LINES[0] });
  });

  const badWeekdays: [string, number, unknown][] = [
    ['a daily point on no days (0)', 0, 0],
    ['a daily point stored as all seven (127)', 0, 127],
    ['a daily point with fractional days', 0, 2.5],
    ['a daily point with days as text', 0, '1'],
    ['a length point with days', 1, 1],
    ['a date point with days', 2, 1],
    ['a monthly point with days', 3, 1],
  ];

  it.each(badWeekdays)('refuses %s, naming only the row, with nothing changed', (_name, i, value) => {
    const dump = sourceDump();
    dump.tables.prayer_points[i].weekdays = value;
    const target = phone();
    const before = contents(target);
    let message = '';
    try {
      restoreDump(target, dump as unknown as BackupDump, { now: at });
    } catch (e) {
      message = (e as Error).message;
    }
    const why = i === 0 ? 'has bad weekdays' : 'carries weekdays it cannot have';
    expect(message).toMatch(new RegExp(`^Backup rejected.*prayer point row ${i + 1} ${why}`));
    expect(contents(target)).toEqual(before);
    for (const line of [...SOURCE_LINES, MINE]) expect(message).not.toContain(line);
  });

  it('a schema-15 format-2 file keeps the phone\'s points and replaces everything else', () => {
    const dump = sourceDump();
    delete dump.tables.prayer_points;
    dump.schemaVersion = 15;
    const target = phone();
    const mine = points(target);
    restoreDump(target, dump as unknown as BackupDump, { now: at });
    expect(points(target)).toEqual(mine);
    expect(target.all('SELECT id FROM events')).toHaveLength(3);
  });

  it('a format-1 file keeps the phone\'s points', () => {
    const target = phone();
    const mine = points(target);
    restoreDump(target, v14FormatOne(), { now: at });
    expect(points(target)).toEqual(mine);
    expect(target.all('SELECT id FROM passages ORDER BY id')).toEqual([{ id: 4 }, { id: 7 }, { id: 9 }]);
  });

  it('a format-1 file carrying prayer points is refused, with nothing changed', () => {
    const dump = clone(v14FormatOne()) as unknown as { tables: Record<string, Row[]> };
    dump.tables.prayer_points = [];
    const target = phone();
    const before = contents(target);
    expect(() => restoreDump(target, dump as unknown as BackupDump, { now: at })).toThrow(/format-1 file cannot carry prayer_points/);
    expect(contents(target)).toEqual(before);
  });

  it('an empty list clears the phone\'s points', () => {
    const dump = sourceDump();
    dump.tables.prayer_points = [];
    const target = phone();
    restoreDump(target, dump as unknown as BackupDump, { now: at });
    expect(points(target)).toEqual([]);
  });

  it('a db at schema 15 refuses a file from a newer schema', () => {
    const v15 = openTestDb();
    for (const stmt of MIGRATIONS.slice(0, 15).flat()) v15.run(stmt);
    v15.run('PRAGMA user_version = 15');
    const dump = sourceDump();
    expect(dump.schemaVersion).toBe(MIGRATIONS.length);
    expect(() => restoreDump(v15, dump as unknown as BackupDump, { now: at })).toThrow(/newer version/);
  });

  type PrayerMutation = [string, (d: BackupDumpV2Like) => void];
  const row = (d: BackupDumpV2Like, i: number) => d.tables.prayer_points[i];
  const set = (i: number, k: string, v: unknown) => (d: BackupDumpV2Like) => void (row(d, i)[k] = v);
  const prayerMutations: PrayerMutation[] = [
    ['null in place of the list', (d) => void ((d.tables as Record<string, unknown>).prayer_points = null)],
    ['an object in place of the list', (d) => void ((d.tables as Record<string, unknown>).prayer_points = {})],
    ['a daily point with an end day', set(0, 'end_day', '2026-12-30')],
    ['a daily point with a length', set(0, 'length', 'week')],
    ['a daily point with an event day', set(0, 'event_day', '2026-12-30')],
    ['a daily point with a lead', set(0, 'lead_days', 3)],
    ['a daily point with a month day', set(0, 'month_day', 3)],
    ['a length point with an unknown length', set(1, 'length', 'year')],
    ['a length point with no length', set(1, 'length', null)],
    ['a length point ending before it starts', set(1, 'end_day', '2026-12-19')],
    ['a length point with no end', set(1, 'end_day', null)],
    ['a date point with an unknown lead', set(2, 'lead_days', 5)],
    ['a date point with no event day', set(2, 'event_day', null)],
    ['a date point ending off its event day', set(2, 'end_day', '2027-01-11')],
    ['a monthly point on day 32', set(3, 'month_day', 32)],
    ['a monthly point on day 0', set(3, 'month_day', 0)],
    ['a monthly point with no month day', set(3, 'month_day', null)],
    ['a monthly point with an end day', set(3, 'end_day', '2027-01-10')],
    ['an unknown timing', set(0, 'timing', 'weekly')],
    ['a blank line', set(1, 'text', '   ')],
    ['a line over the limit', set(1, 'text', `${"Sam's family "}${'x'.repeat(200)}`)],
    ['a line that is not text', set(1, 'text', 7)],
    ['a bad start day', set(2, 'start_day', '2026-02-30')],
    ['a bad stopped day', set(3, 'stopped_day', 'yesterday')],
    ['a duplicate id', (d) => void (row(d, 1).id = row(d, 0).id)],
    ['an id that is not positive', set(0, 'id', 0)],
    ['an unknown column', set(0, 'colour', 'blue')],
    ['a missing required column', (d) => void delete row(d, 0).created_at],
  ];

  it.each(prayerMutations)('refuses %s with nothing changed and no line quoted', (_name, mutate) => {
    const dump = sourceDump();
    mutate(dump);
    const target = phone();
    const before = contents(target);
    let message = '';
    try {
      restoreDump(target, dump as unknown as BackupDump, { now: at });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/^Backup rejected/);
    expect(contents(target)).toEqual(before);
    const lines = [...SOURCE_LINES, MINE, ...(Array.isArray(dump.tables.prayer_points) ? dump.tables.prayer_points.map((p) => p?.text) : [])];
    for (const line of lines) if (typeof line === 'string' && line.trim() !== '') expect(message).not.toContain(line.trim());
  });
});

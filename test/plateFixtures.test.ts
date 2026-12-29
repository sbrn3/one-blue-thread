import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Backup } from '../src/backup';
import type { CryptoLike } from '../src/backup/crypto';
import type { BackupIO } from '../src/backup/io';
import type { SqlDb } from '../src/log/db';
import { meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { readWeaveEvents, readWeaveStream, resolvePickStream } from '../src/log/tapestry';
import { reviewsInitialised } from '../src/memory/importLegacy';
import { daysAway, loadJournal, project, type Canon } from '../src/tapestry/history';
import { bundledChapterCount, bundledVerseIds } from '../src/text';
import {
  PLATES,
  backupFile,
  buildFixtureDb,
  fileName,
  manifestEntry,
  plateFixture,
  type PlateFixture,
} from '../scripts/device/plate-fixtures-data';
import { openTestDb } from './util/testDb';

// tapestry-art plate fixtures: each plate's backup restores through the app's
// own "Restore from file" path (Backup.restoreFrom) into a fresh migrated db,
// and the restored log projects to exactly the plate's situation. Synthetic only.

const CANON: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };

let tz: string | undefined;
beforeAll(() => {
  tz = process.env.TZ;
  process.env.TZ = 'UTC';
});
afterAll(() => {
  if (tz === undefined) delete process.env.TZ;
  else process.env.TZ = tz;
});

const unused = (name: string) => () => Promise.reject(new Error(`${name} is not part of a restore`));

/** Only readFile is reached by restoreFrom; anything else is a test failure. */
function fileIo(content: string): BackupIO {
  return {
    writeShareFile: unused('writeShareFile'),
    deleteShareFile: unused('deleteShareFile'),
    shareFile: unused('shareFile'),
    pickImportFile: unused('pickImportFile'),
    readFile: async () => content,
    writeRecoverySnapshot: unused('writeRecoverySnapshot'),
    writePreEditionSnapshot: unused('writePreEditionSnapshot'),
    listRecoverySnapshots: unused('listRecoverySnapshots'),
    readRecoverySnapshot: unused('readRecoverySnapshot'),
    deleteRecoverySnapshots: unused('deleteRecoverySnapshots'),
    getSecret: unused('getSecret'),
    setSecret: unused('setSecret'),
    deleteSecret: unused('deleteSecret'),
  };
}

const noCrypto = new Proxy({}, { get: () => unused('crypto') }) as CryptoLike;

async function restored(p: PlateFixture): Promise<{ db: SqlDb; json: string; entry: ReturnType<typeof manifestEntry> }> {
  const built = buildFixtureDb(p, openTestDb);
  const json = JSON.stringify(backupFile(built));
  const db = openTestDb();
  migrate(db);
  await new Backup(db, noCrypto, fileIo(json)).restoreFrom('file:///sdcard/Download/' + fileName(p), undefined, () => built.exportedAt);
  return { db, json, entry: manifestEntry(p, built) };
}

interface Expect {
  sealed: [string, number, string][]; // book, chapter, local date
  gaps: number[];
  openTail?: number;
  lights: string[];
  picks: string[]; // chapter:verse woven
}

const JAMES_DATES = ['2026-12-10', '2026-12-11', '2026-12-15', '2026-12-16', '2026-12-17'];
const james = (n = 5) => JAMES_DATES.slice(0, n).map((d, i): [string, number, string] => ['james', i + 1, d]);
const DAILY_JAMES = ['13', '14', '15', '16', '17'].map((d, i): [string, number, string] => ['james', i + 1, `2026-12-${d}`]);

const CASES: Record<string, Expect> = {
  'j-gap3': { sealed: james(), gaps: [3], lights: Array(5).fill('dawn'), picks: ['5:18'] },
  'e-return1': {
    sealed: ['03', '04', '05', '06', '07', '08'].map((d, i): [string, number, string] => ['ecclesiastes', i + 1, `2026-12-${d}`]),
    gaps: [],
    openTail: 3,
    lights: Array(6).fill('night'),
    picks: [],
  },
  'j-many': { sealed: james(), gaps: [3], lights: Array(5).fill('dawn'), picks: ['1:11', '2:2', '3:4', '4:13', '5:2'] },
  'screen-choose': { sealed: james(4), gaps: [3], lights: Array(4).fill('dawn'), picks: [] },
  // Plate screen-flask shows the linen too: the same seals as j-many, chapter 5 sealed live.
  'screen-flask': { sealed: james(4), gaps: [3], lights: Array(4).fill('dawn'), picks: [] },
  // Plates j05-v2 and j05-v14 show no linen: read daily, no days away.
  'j05-v2': { sealed: DAILY_JAMES, gaps: [], lights: Array(5).fill('dawn'), picks: ['5:2'] },
  'j05-v14': { sealed: DAILY_JAMES, gaps: [], lights: Array(5).fill('dawn'), picks: ['5:14'] },
  // Unchanged: the other j05 plates keep the sample's three days away.
  'j05-v18': { sealed: james(), gaps: [3], lights: Array(5).fill('dawn'), picks: ['5:18'] },
  'panel-next': {
    sealed: Array.from({ length: 21 }, (_, i): [string, number, string] => ['psalms', i + 1, new Date(Date.UTC(2026, 10, 27 + i)).toISOString().slice(0, 10)]),
    gaps: [],
    lights: Array(21).fill('dawn'),
    picks: [],
  },
};

describe('plate fixtures restore to the plate situation', { timeout: 60_000 }, () => {
  for (const [id, want] of Object.entries(CASES)) {
    it(id, async () => {
      const p = plateFixture(id);
      const { db, entry } = await restored(p);

      const seals = readWeaveEvents(db);
      expect(seals.map((s) => [s.book, s.chapter, s.local_date])).toEqual(want.sealed);
      for (const s of seals) expect(s.tz_offset).toBe(0);

      const history = project(seals, CANON);
      expect(history.contributions.map((c) => c.dye)).toEqual(want.lights);

      expect(daysAway(seals).gaps.map((g) => g.days)).toEqual(want.gaps);
      if (want.openTail !== undefined) {
        const tail = daysAway(seals, p.today.date).gaps.filter((g) => g.returnEventId === null);
        expect(tail.map((g) => g.days)).toEqual([want.openTail]);
      }

      const picks = resolvePickStream(readWeaveStream(db), CANON);
      expect([...picks.picksBySeal.values()].map((x) => `${x.chapter}:${x.verse}`)).toEqual(want.picks);
      expect(picks.ignoredPicks).toBe(0);
      expect(entry.picksWoven).toEqual(want.picks);
      expect(entry.picksRejected).toEqual([]);

      // The app opens set up, with the edition active, on the plate's day.
      expect(meta.get(db, 'onboarded')).toBe('1');
      expect(reviewsInitialised(db)).toBe(true);
      const today = db.all<{ type: string }>('SELECT type FROM events WHERE local_date = ?', [p.today.date]);
      if (p.mode === 'journal') {
        const last = p.seals[p.seals.length - 1];
        expect(loadJournal(db, { day: p.today.date, book: last.book, chapter: last.chapter }, CANON).status).toBe('ready');
        expect(db.get<{ sealed: number }>('SELECT sealed FROM days WHERE local_date = ?', [p.today.date])?.sealed).toBe(1);
      } else {
        expect(today.some((e) => e.type === 'seal')).toBe(false);
        expect([meta.get(db, 'current_book'), meta.get(db, 'current_chapter')]).toEqual([p.cursor!.book, String(p.cursor!.chapter)]);
      }
      // Seal events and sealed days agree, as reconcile's invariant 3 checks after restore.
      const n = db.get<{ e: number; d: number }>(
        "SELECT (SELECT COUNT(*) FROM events WHERE type = 'seal') AS e, (SELECT COUNT(*) FROM days WHERE sealed = 1) AS d",
      )!;
      expect(n.e).toBe(n.d);
    });
  }

  it('is deterministic: the same plate builds the same bytes', () => {
    const p = plateFixture('j-gap3');
    const a = JSON.stringify(backupFile(buildFixtureDb(p, openTestDb)));
    const b = JSON.stringify(backupFile(buildFixtureDb(p, openTestDb)));
    expect(a).toBe(b);
    expect(JSON.parse(a)).toMatchObject({ formatVersion: 1, encrypted: false, payload: { formatVersion: 2 } });
  });

  it('covers every S04–S09 Compare plate, each with a .json file the Restore picker lists', () => {
    const ids = new Set(PLATES.map((p) => p.plate));
    const s07 = ['screen-open', 'screen-dates', 'j-return0', 'j-return1', 'j-return2', 'e-return0', 'e-return1', 'e-return2'];
    const gaps = ['j', 'e'].flatMap((b) => [0, 1, 3, 7].map((d) => `${b}-gap${d}`));
    const lights = ['j', 'e'].flatMap((b) => ['dawn', 'day', 'dusk', 'night'].map((l) => `${b}-${l}`));
    const compare = [
      ...['river', 'sea', 'fields', 'desert', 'peaks', 'stars', 'garden', 'vines', 'city', 'lamp', 'relief', 'first-waters', 'river-of-life'].map((f) => `family-${f}`),
      'panel-twenty', 'panel-next', 'panel-fin', ...lights, 'j-mixed', ...s07, ...gaps,
      'screen-replay', 'j-half', 'j-last', 'j-reread', 'e-reread',
      'screen-choose', 'screen-flask', 'screen-change', 'screen-skip', 'proposal-retry', ...[2, 7, 9, 14, 18].map((v) => `j05-v${v}`),
    ];
    expect(compare).toHaveLength(56);
    for (const id of compare) expect(ids.has(id), id).toBe(true);
    for (const p of PLATES) expect(fileName(p)).toMatch(/\.backup\.json$/);
  });
});

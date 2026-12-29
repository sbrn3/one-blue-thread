// expo-sqlite adapter for the SqlDb driver interface. App-only:
// the vitest suite uses a better-sqlite3 adapter instead (test/util).
import * as SQLite from 'expo-sqlite';
import type { SqlDb, SqlParam } from './db';
import { createCachedDbOpener } from './dbHandle';

/**
 * Opens and caches one SQLite handle per database name for the process lifetime.
 * The returned closures hold `raw` so Android activity recreation cannot finalize
 * the live SQLiteDatabase SharedObject while the app still uses it.
 */
export const openAppDb = createCachedDbOpener((name): SqlDb => {
  const raw = SQLite.openDatabaseSync(name);
  try {
    raw.execSync('PRAGMA journal_mode = WAL');
    raw.execSync('PRAGMA foreign_keys = ON');
  } catch (e) {
    try {
      raw.closeSync();
    } catch {
      // Preserve the original PRAGMA error.
    }
    throw e;
  }

  return {
    run(sql: string, params: SqlParam[] = []): void {
      // PRAGMA statements are not preparable with bound params.
      if (params.length === 0) raw.execSync(sql);
      else raw.runSync(sql, params);
    },
    all<T>(sql: string, params: SqlParam[] = []): T[] {
      return raw.getAllSync<T>(sql, params);
    },
    get<T>(sql: string, params: SqlParam[] = []): T | undefined {
      return raw.getFirstSync<T>(sql, params) ?? undefined;
    },
    tx(fn: () => void): void {
      raw.withTransactionSync(fn);
    },
  };
});

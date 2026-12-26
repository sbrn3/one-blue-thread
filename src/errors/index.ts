import type { SqlDb } from '../log/db';
import { BUILD_SHA } from '../log/buildSha';

export interface ErrorLogEntry {
  ts: number;
  message: string;
  stack: string | null;
}

export function logError(db: SqlDb, message: string, stack?: string | null): void {
  db.run('INSERT INTO error_log (ts, message, stack, build_sha) VALUES (?, ?, ?, ?)', [
    Date.now(),
    message,
    stack ?? null,
    BUILD_SHA,
  ]);
}

/**
 * logError for a failure the screen already absorbs (a hidden picker, a row
 * drawn without its art): best effort, never throws, so the trace can't
 * become a second failure. `error` may be anything thrown, or null.
 */
export function logErrorQuietly(db: SqlDb, message: string, error: unknown): void {
  try {
    const detail = error instanceof Error ? error.message : error == null ? '' : String(error);
    logError(db, detail ? `${message}: ${detail}` : message, error instanceof Error ? (error.stack ?? null) : null);
  } catch {
    // Logging must never itself fail the screen.
  }
}

// memory-reminders S01: a notification sync runs at every rating and foreground,
// so one failing cause would otherwise write a row each time. One row per
// distinct message per launch; never throws.
const loggedThisLaunch = new Set<string>();
export function logErrorOncePerLaunch(db: SqlDb, message: string, error: unknown): void {
  const detail = error instanceof Error ? error.message : error == null ? '' : String(error);
  const key = detail ? `${message}: ${detail}` : message;
  if (loggedThisLaunch.has(key)) return;
  loggedThisLaunch.add(key);
  logErrorQuietly(db, message, error);
}

export function getRecentErrors(db: SqlDb, limit = 20): ErrorLogEntry[] {
  // id DESC as a tiebreaker: several errors logged within the same
  // millisecond (a tight loop, or a crash cascading into more errors)
  // would otherwise have no defined order against a ts-only sort.
  return db.all<ErrorLogEntry>('SELECT ts, message, stack FROM error_log ORDER BY ts DESC, id DESC LIMIT ?', [limit]);
}

// A module-level ref, not a parameter, because the global JS-exception
// handler (below) is installed once at startup — before the db has
// necessarily opened — and has no other way to reach it.
let dbRef: SqlDb | null = null;

export function registerErrorDb(db: SqlDb): void {
  dbRef = db;
}

const BOOTSTRAP_LOG_CAP = 20;
const bootstrapLog: ErrorLogEntry[] = [];

/**
 * Bootstrap failures (openDb/createServices throwing before any database
 * exists to log into) go here first, always — then to the real error_log
 * table too, once/if a database happens to be registered. This is what the
 * root ErrorBoundary's "Copy startup details" reads, so a reader who never
 * got as far as a working database still has something bounded to copy.
 */
export function logBootstrapError(message: string, stack?: string | null): void {
  bootstrapLog.unshift({ ts: Date.now(), message, stack: stack ?? null });
  if (bootstrapLog.length > BOOTSTRAP_LOG_CAP) bootstrapLog.length = BOOTSTRAP_LOG_CAP;
  if (dbRef) {
    try {
      logError(dbRef, message, stack);
    } catch {
      // Logging the crash must never itself crash the crash handler.
    }
  }
}

export function getBootstrapDiagnostics(): ErrorLogEntry[] {
  return [...bootstrapLog];
}

interface ErrorUtilsLike {
  setGlobalHandler: (fn: (error: Error, isFatal?: boolean) => void) => void;
  getGlobalHandler?: () => (error: Error, isFatal?: boolean) => void;
}

/**
 * §19 error log — best-effort capture of JS exceptions outside React's
 * render tree (event handlers, async code), which ErrorBoundary can't
 * see. Chains to whatever handler React Native already installed
 * (its own redbox/dev handler) rather than replacing it.
 */
export function installGlobalErrorHandler(): void {
  const g = globalThis as unknown as { ErrorUtils?: ErrorUtilsLike };
  if (!g.ErrorUtils) return;

  const previous = g.ErrorUtils.getGlobalHandler?.();
  g.ErrorUtils.setGlobalHandler((error, isFatal) => {
    logBootstrapError(error.message, error.stack ?? null);
    previous?.(error, isFatal);
  });
}

import type { SqlDb } from '../log/db';
import { meta, type Log } from '../log/log';
import { logicalDate } from '../log/time';
import { bundledChapterCount, bundledPassage } from '../text';
import { CANON } from '../text/canon';
import { RELEASES, WHATS_NEW_SEEN_KEY, latestReleaseId } from '../whatsNew';

// interface-audit S16 — the first reading. A title page, a book and a chapter
// are all a new reader is asked; routine, reminder, translation, partner and
// backup wait in Settings. This writes that first reading in one transaction,
// with `onboarded` last, so a failure leaves nothing behind to clean up and a
// retry starts from an empty database.
//
// What it never does: save a cue, a reminder or a partner (nothing is invented
// for the reader), ask for any permission, or touch a reader who is already set
// up, including restored state. The trial seed keeps its one-time rule: it is
// written here, once, from the clock, and never rewritten (§13 "seeded PRNG
// only": the trial year is reconstructible from it).

export interface FirstReadingChoice {
  book: string | null;
  chapter: number | null;
  /** Optional: a book queued for after this one. */
  nextBook?: string | null;
}

export interface InitialiseDeps {
  db: SqlDb;
  log: Log;
  /** The clock: today's logical date and the one-time trial seed. */
  now?: () => number;
  /** Whether a chapter loads from the bundled text. Defaults to the bundled WEB. */
  loads?: (book: string, chapter: number) => boolean;
  /** How many chapters a book has in the bundled text. Defaults to the bundled WEB. */
  chapters?: (book: string) => number;
}

export type InitialiseFailure = 'invalid' | 'unavailable' | 'failed';

export type InitialiseResult =
  | { ok: true; created: boolean; today: string }
  | { ok: false; reason: InitialiseFailure; message: string };

const MESSAGES: Record<InitialiseFailure, string> = {
  invalid: 'Choose a book and a chapter first.',
  unavailable: 'That chapter isn’t available offline. Choose another.',
  failed: 'Couldn’t open your first reading. Nothing was saved, so you can try again.',
};

const fail = (reason: InitialiseFailure): InitialiseResult => ({ ok: false, reason, message: MESSAGES[reason] });

/** The chapter loads from the bundled public-domain text (its first verse is there). */
export function bundledChapterLoads(book: string, chapter: number): boolean {
  try {
    return bundledPassage(book, chapter, 1, 1).length === 1;
  } catch {
    return false;
  }
}

const isBook = (id: string | null | undefined): id is string => !!id && CANON.some((b) => b.id === id);

export function initialiseReading(deps: InitialiseDeps, choice: FirstReadingChoice): InitialiseResult {
  const { db, log, now = Date.now, loads = bundledChapterLoads, chapters = bundledChapterCount } = deps;
  const at = now();
  const today = logicalDate(at);
  // A duplicate submission, an existing reader or restored state: nothing to do.
  if (meta.get(db, 'onboarded') === '1') return { ok: true, created: false, today };

  const { book, chapter, nextBook = null } = choice;
  if (!isBook(book) || chapter === null || !Number.isInteger(chapter) || chapter < 1) return fail('invalid');
  if (nextBook !== null && (!isBook(nextBook) || nextBook === book)) return fail('invalid');
  // A book with no bundled text, or a chapter past its end, cannot open offline.
  if (chapter > chapters(book) || !loads(book, chapter)) return fail('unavailable');

  let created = false;
  try {
    db.tx(() => {
      if (meta.get(db, 'onboarded') === '1') return;
      meta.set(db, 'current_book', book);
      meta.set(db, 'current_chapter', String(chapter));
      meta.set(db, 'current_sitting', '0');
      meta.set(db, 'book_started_local_date', today);
      log.write({ type: 'book_start', book, chapter });
      if (nextBook) meta.set(db, 'next_book', nextBook);
      // reconcile() no-ops forever without a watermark. Nothing has happened
      // yet, so today is the right start: the first day it walks is tomorrow (§13.4).
      if (meta.get(db, 'watermark') === null) meta.set(db, 'watermark', today);
      // Once, ever. Date.now() (not Math.random()) is fine as a one-time seed
      // source; nothing downstream calls it again.
      if (meta.get(db, 'trial_seed') === null) {
        meta.set(db, 'trial_start', today);
        meta.set(db, 'trial_seed', String(at));
      }
      // A new reader starts with every release note already seen (What's new).
      const latestRelease = latestReleaseId(RELEASES);
      if (latestRelease !== null) meta.set(db, WHATS_NEW_SEEN_KEY, latestRelease);
      meta.set(db, 'onboarded', '1');
      created = true;
    });
  } catch {
    return fail('failed');
  }
  return { ok: true, created, today };
}

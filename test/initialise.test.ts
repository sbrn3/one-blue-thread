import { beforeEach, describe, expect, it } from 'vitest';
import { RECONCILE_STEPS, reconcile } from '../src/log/reconcile';
import type { SqlDb } from '../src/log/db';
import { Log, meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { logicalDate } from '../src/log/time';
import { initialiseReading } from '../src/onboarding/initialise';
import { setSessionClock, useSession } from '../src/state/session';
import type { TextProvider, Verse } from '../src/text/provider';
import { RELEASES, WHATS_NEW_SEEN_KEY, latestReleaseId } from '../src/whatsNew';
import { openTestDb } from './util/testDb';

// interface-audit S16 — the first reading is a title page, a book and a
// chapter. One transaction writes it, onboarded last; nothing optional (cue,
// reminder, partner, translation) is invented, trial_start is written once,
// and a reader who is already set up is never set up again.

const NOW = Date.parse('2026-07-14T12:00:00Z');
const TODAY = logicalDate(NOW);

function setup(now: () => number = () => NOW) {
  const db = openTestDb();
  migrate(db);
  const log = new Log({ db, buildSha: 'test-sha', now });
  return { db, log, now };
}

const metaRows = (db: SqlDb) => db.all<{ key: string; value: string }>('SELECT key, value FROM meta ORDER BY key');
const eventRows = (db: SqlDb) => db.all('SELECT * FROM events');

function fakeText(): TextProvider {
  return {
    async getChapter(book: string, ch: number): Promise<Verse[]> {
      return [{ book, chapter: ch, verse: 1, text: `${book} ${ch}:1` }];
    },
    attribution: () => null,
  };
}

beforeEach(() => {
  useSession.setState({ status: 'loading', error: null, day: null, book: 'genesis', chapter: 1 });
});

describe('initialiseReading (interface-audit S16)', () => {
  it('writes the chosen chapter, start dates, watermark and release marker (no trial_seed), onboarded last', () => {
    const { db, log, now } = setup();
    const result = initialiseReading({ db, log, now }, { book: 'mark', chapter: 4 });
    expect(result).toEqual({ ok: true, created: true, today: TODAY });

    expect(meta.get(db, 'current_book')).toBe('mark');
    expect(meta.get(db, 'current_chapter')).toBe('4');
    expect(meta.get(db, 'current_sitting')).toBe('0');
    expect(meta.get(db, 'book_started_local_date')).toBe(TODAY);
    expect(meta.get(db, 'watermark')).toBe(TODAY);
    expect(meta.get(db, 'trial_start')).toBe(TODAY);
    expect(meta.get(db, 'trial_seed')).toBeNull();
    expect(meta.get(db, WHATS_NEW_SEEN_KEY)).toBe(latestReleaseId(RELEASES));
    expect(meta.get(db, 'onboarded')).toBe('1');
    expect(meta.get(db, 'next_book')).toBeNull(); // no compulsory second book

    const starts = db.all<{ book: string; chapter: number }>("SELECT book, chapter FROM events WHERE type = 'book_start'");
    expect(starts).toEqual([{ book: 'mark', chapter: 4 }]);
  });

  it('keeps an optional next book when one was chosen', () => {
    const { db, log, now } = setup();
    initialiseReading({ db, log, now }, { book: 'mark', chapter: 1, nextBook: 'james' });
    expect(meta.get(db, 'next_book')).toBe('james');
  });

  it('saves no cue, no reminder, no partner and no translation: nothing invented', () => {
    const { db, log, now } = setup();
    initialiseReading({ db, log, now }, { book: 'ruth', chapter: 1 });
    expect(db.all('SELECT * FROM cue')).toEqual([]);
    expect(db.all('SELECT * FROM partner')).toEqual([]);
    expect(meta.get(db, 'text_provider')).toBeNull();
    expect(db.all("SELECT * FROM events WHERE type = 'cue_changed'")).toEqual([]);
  });

  it('saves text_provider inside the transaction when niv or nlt is chosen, and leaves it unset for WEB', () => {
    const niv = setup();
    expect(initialiseReading({ db: niv.db, log: niv.log, now: niv.now }, { book: 'john', chapter: 1, translation: 'niv' })).toMatchObject({ ok: true, created: true });
    expect(meta.get(niv.db, 'text_provider')).toBe('niv');
    expect(meta.get(niv.db, 'onboarded')).toBe('1');

    const nlt = setup();
    expect(initialiseReading({ db: nlt.db, log: nlt.log, now: nlt.now }, { book: 'john', chapter: 1, translation: 'nlt' })).toMatchObject({ ok: true, created: true });
    expect(meta.get(nlt.db, 'text_provider')).toBe('nlt');
    expect(meta.get(nlt.db, 'onboarded')).toBe('1');

    const web = setup();
    expect(initialiseReading({ db: web.db, log: web.log, now: web.now }, { book: 'psalms', chapter: 23, translation: null })).toMatchObject({ ok: true, created: true });
    expect(meta.get(web.db, 'text_provider')).toBeNull();
    expect(meta.get(web.db, 'onboarded')).toBe('1');
  });

  it('a cancelled or incomplete choice writes nothing', () => {
    const { db, log, now } = setup();
    for (const choice of [
      { book: null, chapter: null },
      { book: 'mark', chapter: null },
      { book: 'not-a-book', chapter: 1 },
      { book: 'mark', chapter: 0 },
      { book: 'mark', chapter: 1.5 },
      { book: 'mark', chapter: 1, nextBook: 'mark' },
      { book: 'mark', chapter: 1, nextBook: 'nowhere' },
      { book: 'mark', chapter: 1, translation: 'esv' as 'niv' },
    ]) {
      const result = initialiseReading({ db, log, now }, choice);
      expect(result.ok, JSON.stringify(choice)).toBe(false);
      if (!result.ok) expect(result.reason).toBe('invalid');
    }
    expect(metaRows(db)).toEqual([]);
    expect(eventRows(db)).toEqual([]);
  });

  it('commits only after the chapter loads from the bundled text', () => {
    const { db, log, now } = setup();
    const result = initialiseReading({ db, log, now, loads: () => false }, { book: 'mark', chapter: 1 });
    expect(result).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(metaRows(db)).toEqual([]);
    expect(eventRows(db)).toEqual([]);
  });

  it('a chapter past the book, or a book with no bundled text, is unavailable and writes nothing', () => {
    const { db, log, now } = setup();
    expect(initialiseReading({ db, log, now }, { book: 'mark', chapter: 17 })).toMatchObject({ ok: false, reason: 'unavailable' }); // Mark has 16
    const empty = initialiseReading({ db, log, now, chapters: () => 0 }, { book: 'mark', chapter: 1 });
    expect(empty).toMatchObject({ ok: false, reason: 'unavailable', message: 'That chapter isn’t available offline. Choose another.' });
    expect(metaRows(db)).toEqual([]);
    expect(eventRows(db)).toEqual([]);
  });

  it('a failure part-way rolls everything back, so a retry starts clean', () => {
    const { db, log, now } = setup();
    const failing: SqlDb = {
      ...db,
      run(sql, params) {
        if (/INSERT INTO meta/.test(sql) && params?.[0] === 'trial_start') throw new Error('disk full');
        db.run(sql, params);
      },
    };
    const result = initialiseReading({ db: failing, log, now }, { book: 'mark', chapter: 1 });
    expect(result).toMatchObject({ ok: false, reason: 'failed' });
    expect(metaRows(db)).toEqual([]);
    expect(eventRows(db)).toEqual([]);

    expect(initialiseReading({ db, log, now }, { book: 'mark', chapter: 1 })).toMatchObject({ ok: true, created: true });
    expect(meta.get(db, 'onboarded')).toBe('1');
  });

  it('a duplicate submission changes nothing: one book_start, the first trial_start', () => {
    const { db, log } = setup();
    let t = NOW;
    const now = () => t;
    initialiseReading({ db, log, now }, { book: 'mark', chapter: 1 });
    const before = { meta: metaRows(db), events: eventRows(db) };
    t = NOW + 60_000;
    expect(initialiseReading({ db, log, now }, { book: 'john', chapter: 3 })).toEqual({ ok: true, created: false, today: TODAY });
    expect(metaRows(db)).toEqual(before.meta);
    expect(eventRows(db)).toEqual(before.events);
    expect(meta.get(db, 'trial_start')).toBe(TODAY);
    expect(meta.get(db, 'trial_seed')).toBeNull();
  });

  it('leaves an existing installation, or restored state, alone', () => {
    const { db, log, now } = setup();
    meta.set(db, 'onboarded', '1');
    meta.set(db, 'trial_seed', '12345');
    meta.set(db, 'trial_start', '2025-01-01');
    meta.set(db, 'watermark', '2026-07-01');
    meta.set(db, 'current_book', 'psalms');
    meta.set(db, 'current_chapter', '23');
    const before = metaRows(db);
    expect(initialiseReading({ db, log, now }, { book: 'mark', chapter: 1 })).toMatchObject({ ok: true, created: false });
    expect(metaRows(db)).toEqual(before);
    expect(eventRows(db)).toEqual([]);
  });

  it('never overwrites an existing trial_start or trial_seed from an earlier install', () => {
    const { db, log, now } = setup();
    meta.set(db, 'trial_start', '2026-07-01');
    initialiseReading({ db, log, now }, { book: 'mark', chapter: 1 });
    expect(meta.get(db, 'trial_start')).toBe('2026-07-01');
    expect(meta.get(db, 'trial_seed')).toBeNull();
    expect(meta.get(db, 'onboarded')).toBe('1');
  });

  it('the first launch reconciles cleanly and opens the chosen chapter in WEB', async () => {
    const { db, log, now } = setup();
    initialiseReading({ db, log, now }, { book: 'mark', chapter: 4 });
    reconcile({ db, log }, RECONCILE_STEPS, TODAY); // nothing to walk: the first day it walks is tomorrow
    expect(meta.get(db, 'watermark')).toBe(TODAY);
    expect(db.all('SELECT * FROM days')).toEqual([]);

    setSessionClock(now);
    await useSession.getState().load(db, log, fakeText(), TODAY);
    expect(useSession.getState()).toMatchObject({ status: 'ready', book: 'mark', chapter: 4 });
    expect(db.all("SELECT * FROM events WHERE type = 'book_start'")).toHaveLength(1); // the session adds none
  });
});

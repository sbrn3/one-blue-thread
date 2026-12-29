import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildDump, restoreDump } from '../src/backup/dump';
import type { SqlDb } from '../src/log/db';
import { meta } from '../src/log/log';
import { migrate } from '../src/log/schema';
import { closedSettings, reduceSettings, SETTINGS_PAGES, type SettingsAction, type SettingsNav } from '../src/state/navigation';
import {
  CONFIRM_GUARD_MS,
  DEFAULT_SEAL_GESTURE,
  parseSealGesture,
  readSealGesture,
  SEAL_GESTURE_KEY,
  sealAction,
  sealFace,
  writeSealGesture,
  type SealGesture,
} from '../src/ui/sealGesture';
import { openTestDb } from './util/testDb';

// seal-flow S01 — Choose how to seal once. The preference is one meta key; the
// tap route is a pure decision; Settings reaches it through the existing reducer.

const freshDb = (): SqlDb => {
  const db = openTestDb();
  migrate(db);
  return db;
};

const eventCount = (db: SqlDb) => db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')?.n ?? 0;

/** A database whose meta reads or writes throw, as a locked or closed file would. */
function failingDb(base: SqlDb, fail: { read?: boolean; write?: boolean }): SqlDb {
  return {
    ...base,
    get: (sql, params) => {
      if (fail.read && /FROM meta/.test(sql)) throw new Error('read failed');
      return base.get(sql, params);
    },
    run: (sql, params) => {
      if (fail.write && /INTO meta/.test(sql)) throw new Error('write failed');
      base.run(sql, params);
    },
  };
}

describe('seal gesture preference (meta table)', () => {
  it('defaults to Hold when the key is absent', () => {
    const db = freshDb();
    expect(meta.get(db, SEAL_GESTURE_KEY)).toBeNull();
    expect(readSealGesture(db)).toBe('hold');
    expect(DEFAULT_SEAL_GESTURE).toBe('hold');
  });

  it('round-trips both choices and survives a restart (a new reader of the same file)', () => {
    const db = freshDb();
    expect(writeSealGesture(db, 'two')).toBe(true);
    expect(meta.get(db, 'reading_seal_gesture')).toBe('two');
    // A restart reads the same database afresh.
    expect(readSealGesture(db)).toBe('two');
    expect(writeSealGesture(db, 'hold')).toBe(true);
    expect(readSealGesture(db)).toBe('hold');
  });

  it('treats an unknown or empty value as Hold, and refuses to write one', () => {
    const db = freshDb();
    for (const raw of ['', 'TWO', 'tap', '2', 'null']) {
      meta.set(db, SEAL_GESTURE_KEY, raw);
      expect(readSealGesture(db), raw).toBe('hold');
    }
    expect(parseSealGesture(undefined)).toBe('hold');
    meta.set(db, SEAL_GESTURE_KEY, 'two');
    expect(writeSealGesture(db, 'tap' as SealGesture)).toBe(false);
    expect(readSealGesture(db)).toBe('two');
  });

  it('a read that throws resolves to Hold', () => {
    const db = failingDb(freshDb(), { read: true });
    expect(() => readSealGesture(db)).not.toThrow();
    expect(readSealGesture(db)).toBe('hold');
  });

  it('a write that throws reports failure and leaves the stored value as it was', () => {
    const base = freshDb();
    expect(writeSealGesture(base, 'hold')).toBe(true);
    const db = failingDb(base, { write: true });
    expect(writeSealGesture(db, 'two')).toBe(false);
    expect(readSealGesture(base)).toBe('hold');
  });

  it('writes no event and creates no table', () => {
    const db = freshDb();
    const tables = () => db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => r.name).sort();
    const before = tables();
    writeSealGesture(db, 'two');
    readSealGesture(db);
    expect(eventCount(db)).toBe(0);
    expect(tables()).toEqual(before);
  });

  it('a replacement database answers for itself: its own value, or Hold when it has none', () => {
    const first = freshDb();
    writeSealGesture(first, 'two');
    const replacement = freshDb();
    expect(readSealGesture(replacement)).toBe('hold');
    writeSealGesture(replacement, 'two');
    writeSealGesture(first, 'hold');
    expect(readSealGesture(replacement)).toBe('two');
    expect(readSealGesture(first)).toBe('hold');
  });

  it('travels with a backup through the existing meta dump, and an older backup restores to Hold', () => {
    const db = freshDb();
    writeSealGesture(db, 'two');
    const restored = freshDb();
    restoreDump(restored, buildDump(db));
    expect(readSealGesture(restored)).toBe('two');

    const older = freshDb();
    const dump = buildDump(older); // made before the key existed
    const target = freshDb();
    writeSealGesture(target, 'two');
    restoreDump(target, dump);
    // The restore replaces meta with the file's: no key there, so Hold.
    expect(meta.get(target, SEAL_GESTURE_KEY)).toBeNull();
    expect(readSealGesture(target)).toBe('hold');
  });
});

describe('seal tap route (sealAction / sealFace)', () => {
  it('Hold: a plain tap does nothing; a direct route (screen reader, keyboard, reduced motion) submits at once', () => {
    expect(sealAction('hold', false, false)).toBe('hold');
    expect(sealAction('hold', true, false)).toBe('submit');
    expect(sealFace('hold', false, false)).toBe('hold');
    expect(sealFace('hold', true, false)).toBe('tap');
  });

  it('Two taps: the first arms, the second submits, under reduction and assistive routes too', () => {
    for (const direct of [false, true]) {
      expect(sealAction('two', direct, false), `direct=${direct}`).toBe('arm');
      expect(sealAction('two', direct, true), `direct=${direct}`).toBe('submit');
      expect(sealFace('two', direct, false)).toBe('tap');
      expect(sealFace('two', direct, true)).toBe('confirm');
    }
  });

  it('a confirm landing within the guard after arming is the same touch twice: ignored, still armed', () => {
    expect(CONFIRM_GUARD_MS).toBe(300);
    for (const ms of [0, 60, 100, 299]) expect(sealAction('two', false, true, ms), `${ms} ms`).toBe('ignore');
    for (const ms of [300, 301, 1200]) expect(sealAction('two', false, true, ms), `${ms} ms`).toBe('submit');
    expect(sealAction('two', true, true, 80)).toBe('ignore');
    // No arm time (not armed, or unknown) and a clock that went backwards do not block a deliberate confirm.
    expect(sealAction('two', false, true)).toBe('submit');
    expect(sealAction('two', false, true, -5)).toBe('submit');
    // Arming itself and Hold are untouched by the guard.
    expect(sealAction('two', false, false, 10)).toBe('arm');
    expect(sealAction('hold', true, false, 10)).toBe('submit');
  });

  it('three taps 60–100 ms apart (the device double-touch) arm once and never seal', () => {
    let armed = false;
    let armedAt = 0;
    let submits = 0;
    for (const at of [0, 80, 160]) {
      const a = sealAction('two', false, armed, armed ? at - armedAt : undefined);
      if (a === 'arm') {
        armed = true;
        armedAt = at;
      } else if (a === 'submit') {
        armed = false;
        submits++;
      }
    }
    expect({ armed, submits }).toEqual({ armed: true, submits: 0 });
  });

  it('a stale armed flag never makes Hold submit from a plain tap', () => {
    expect(sealAction('hold', false, true)).toBe('hold');
    expect(sealFace('hold', false, true)).toBe('hold');
  });

  /** A tiny model of SealZone's armed state over a sequence of events. */
  function play(preference: SealGesture, events: ('tap' | 'cancel' | 'refused' | 'reset')[], direct = false) {
    let armed = false;
    let submits = 0;
    for (const e of events) {
      if (e === 'cancel' || e === 'reset') armed = false;
      else if (e === 'refused') armed = false;
      else {
        const a = sealAction(preference, direct, armed);
        if (a === 'arm') armed = true;
        else if (a === 'submit') {
          armed = false;
          submits++;
        }
      }
    }
    return { armed, submits };
  }

  it('arming and cancellation: tap → Cancel → tap → tap is exactly one submit', () => {
    expect(play('two', ['tap', 'cancel', 'tap', 'tap'])).toEqual({ armed: false, submits: 1 });
    expect(play('two', ['tap'])).toEqual({ armed: true, submits: 0 });
    expect(play('two', ['tap', 'cancel'])).toEqual({ armed: false, submits: 0 });
  });

  it('an identity, tab, Settings or background reset drops a pending second tap', () => {
    expect(play('two', ['tap', 'reset', 'tap'])).toEqual({ armed: true, submits: 0 });
    expect(play('two', ['tap', 'tap', 'refused', 'tap'])).toEqual({ armed: true, submits: 1 });
  });
});

describe('Settings → Reading → Seal gesture (reduceSettings)', () => {
  const run = (s: SettingsNav, ...actions: SettingsAction[]) => actions.reduce(reduceSettings, s);

  it('is a settings page right after Sitting length', () => {
    expect(SETTINGS_PAGES).toContain('sealGesture');
    expect(SETTINGS_PAGES.indexOf('sealGesture')).toBe(SETTINGS_PAGES.indexOf('length') + 1);
  });

  it('opens, and Back returns focus to its own row; Close leaves Settings', () => {
    const open = run(closedSettings, { type: 'show' }, { type: 'open', page: 'sealGesture' });
    expect(open).toMatchObject({ open: true, page: 'sealGesture', focus: 'heading', dirty: false });
    expect(run(open, { type: 'back' })).toMatchObject({ open: true, page: null, focus: 'settings:sealGesture' });
    expect(run(open, { type: 'close' })).toEqual(closedSettings);
  });

  it('a choice is saved on selection and is never a draft (no dirty prompt on Back)', () => {
    const db = freshDb();
    const open = run(closedSettings, { type: 'show' }, { type: 'open', page: 'sealGesture' });
    expect(writeSealGesture(db, 'two')).toBe(true);
    const back = run(open, { type: 'back' });
    expect(back.confirm).toBeNull();
    expect(back.focus).toBe('settings:sealGesture');
    expect(readSealGesture(db)).toBe('two');
  });
});

describe('seal gesture source contracts', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

  it('the provider saves before it publishes and re-reads on a replaced database', () => {
    const a = read('src/ui/Appearance.tsx');
    expect(a).toMatch(/if \(!writeSealGesture\(db, next\)\) return false;\s*setSealGestureState\(next\);\s*return true;/);
    expect(a).toMatch(/setSealGestureState\(readSealGesture\(db\)\);\s*\}, \[db\]\);/);
  });

  it('the Settings page saves on choice, keeps the prior choice on failure and triggers no reload', () => {
    const m = read('src/settings/SettingsPages.tsx');
    const section = m.slice(m.indexOf('function SealGestureSection'), m.indexOf('function MemoryBatchSection'));
    expect(section).toMatch(/if \(next === sealGesture \|\| setSealGesture\(next\)\) \{\s*setFailed\(false\);\s*return;\s*\}\s*setFailed\(true\);/);
    expect(section).toMatch(/role="radio" label=\{SEAL_GESTURE_LABEL\[g\]\} selected=\{g === sealGesture\}/);
    // One radiogroup, with no label of its own to stop on.
    expect(section).toMatch(/<View style=\{styles\.gestureChips\} accessibilityRole="radiogroup">/);
    // One always-mounted polite live region; a repeat failure clears it, then says it again.
    expect(section.match(/accessibilityLiveRegion="polite"/g)).toHaveLength(1);
    expect(section).toMatch(/\{failed \? null : <Text/);
    expect(section).toMatch(/setMessage\(''\);[\s\S]*setTimeout\(\(\) => \{\s*say\.current = null;\s*setMessage\(SEAL_GESTURE_ERROR\);/);
    expect(m).toContain("const SEAL_GESTURE_ERROR = 'Couldn’t save the setting. Try again.';");
    // ChoiceChip's other callers stay buttons.
    const c = read('src/ui/controls.tsx');
    expect(c).toMatch(/role = 'button' \}: ChoiceChipProps\)/);
    expect(c).toMatch(/accessibilityState=\{role === 'radio' \? \{ checked: selected, disabled \} : \{ selected, disabled \}\}/);
    expect(section).not.toMatch(/onTranslationChanged|onChanged|setSittingLength/);
    expect(m).toMatch(/case 'sealGesture':\s*\/\/[^\n]*\n\s*return <SealGestureSection \/>;/);
  });
});

import { describe, expect, it } from 'vitest';
import { createCachedDbOpener, runOncePerHandle } from '../src/log/dbHandle';

describe('createCachedDbOpener', () => {
  it('returns the identical instance for the same name and calls open once', () => {
    let calls = 0;
    const open = createCachedDbOpener((name) => {
      calls += 1;
      return { name, id: calls };
    });

    const first = open('custom.db');
    const second = open('custom.db');

    expect(second).toBe(first);
    expect(calls).toBe(1);
  });

  it("defaults omitted name to 'thread.db' and shares cache with explicit 'thread.db'", () => {
    const seen: string[] = [];
    const open = createCachedDbOpener((name) => {
      seen.push(name);
      return { name };
    });

    const omitted = open();
    const explicit = open('thread.db');

    expect(explicit).toBe(omitted);
    expect(seen).toEqual(['thread.db']);
  });

  it('opens distinct names separately', () => {
    let calls = 0;
    const open = createCachedDbOpener((name) => {
      calls += 1;
      return { name, id: calls };
    });

    const a = open('a.db');
    const b = open('b.db');

    expect(a).not.toBe(b);
    expect(a.name).toBe('a.db');
    expect(b.name).toBe('b.db');
    expect(calls).toBe(2);
  });

  it('does not cache a throwing open and retries cleanly', () => {
    let attempts = 0;
    const open = createCachedDbOpener((name) => {
      attempts += 1;
      if (attempts === 1) throw new Error('open failed');
      return { name, attempts };
    });

    expect(() => open('retry.db')).toThrow('open failed');
    const recovered = open('retry.db');
    const cached = open('retry.db');

    expect(recovered).toEqual({ name: 'retry.db', attempts: 2 });
    expect(cached).toBe(recovered);
    expect(attempts).toBe(2);
  });
});

describe('runOncePerHandle', () => {
  it('runs once per handle object', () => {
    const handle = { id: 1 };
    let runs = 0;

    runOncePerHandle(handle, (h) => {
      expect(h).toBe(handle);
      runs += 1;
    });
    runOncePerHandle(handle, () => {
      runs += 1;
    });

    expect(runs).toBe(1);
  });

  it('retries cleanly after a throw', () => {
    const handle = { id: 2 };
    let attempts = 0;

    expect(() =>
      runOncePerHandle(handle, () => {
        attempts += 1;
        if (attempts === 1) throw new Error('migrate failed');
      }),
    ).toThrow('migrate failed');

    runOncePerHandle(handle, () => {
      attempts += 1;
    });
    runOncePerHandle(handle, () => {
      attempts += 1;
    });

    expect(attempts).toBe(2);
  });

  it('runs again on a new handle object', () => {
    const seen: object[] = [];
    const first = { id: 1 };
    const second = { id: 2 };

    runOncePerHandle(first, (h) => seen.push(h));
    runOncePerHandle(second, (h) => seen.push(h));
    runOncePerHandle(first, (h) => seen.push(h));

    expect(seen).toEqual([first, second]);
  });
});

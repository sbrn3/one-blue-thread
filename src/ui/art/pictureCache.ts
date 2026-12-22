// tapestry-art S09 / S08 — the woven pictures kept in memory (never written
// anywhere): a bounded least-recently-used map, plus the one complete cloth
// last put on screen, held outside the bound.
//
// S08 seal handoff (plates e-return0…2): the journal shows the open cloth
// just sealed (`before`) until the sealed one is recorded, reading it only
// from here. A replay of the open cloth records a picture per step, and with
// the bound alone those evicted the cloth itself, so `before` missed and the
// journal's cloth box stood empty until the new cloth was woven. The cloth on
// screen is now pinned until another takes its place.

export interface PictureCache<T> {
  /** A kept picture (refreshed as most recent), or undefined. */
  get(key: string): T | undefined;
  /** Read without building or reordering: free while a new cloth is woven. */
  peek(key: string): T | undefined;
  set(key: string, value: T): void;
  /** This cloth's complete picture is now on screen: pin it. */
  show(key: string, value: T): void;
  clear(): void;
  readonly size: number;
}

export function createPictureCache<T>(max: number): PictureCache<T> {
  const lru = new Map<string, T>();
  let shown: { key: string; value: T } | null = null;
  const trim = () => {
    while (lru.size > max) lru.delete(lru.keys().next().value!);
  };
  const lookup = (key: string): T | undefined => lru.get(key) ?? (shown?.key === key ? shown.value : undefined);
  return {
    get(key) {
      const hit = lookup(key);
      if (hit === undefined) return undefined;
      lru.delete(key);
      lru.set(key, hit);
      trim();
      return hit;
    },
    peek: lookup,
    set(key, value) {
      lru.delete(key);
      lru.set(key, value);
      trim();
    },
    show(key, value) {
      shown = { key, value };
    },
    clear() {
      lru.clear();
      shown = null;
    },
    get size() {
      return lru.size;
    },
  };
}

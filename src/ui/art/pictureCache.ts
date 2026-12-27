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

// S14 memory (lib-long): the parsed Skia paths kept with the scene nodes they
// were parsed for. Before, a WeakMap held them, so a scene's native paths
// were freed only when the JS collector finalised its nodes; scrolling My
// tapestries re-wove and re-parsed evicted cloths on every pass and the app's
// memory climbed by tens of MB per pass. Now each recording's new paths belong
// to its scene (the owner); past `max` owners, the oldest owner's paths are
// disposed and forgotten. A picture keeps its own reference to every path it
// drew, so disposing one never touches a recorded picture: a node met again
// is simply parsed again.

/** Something with native memory to give back (a Skia host object). */
export interface Disposable {
  dispose?: () => void;
}

export interface OwnedPathCache<V extends Disposable> {
  /** A recording for `owner` starts: it becomes the newest, and owners past the bound give up their paths. */
  begin(owner: object): void;
  /** The value parsed for `node` from `d`, if one is held (its owner refreshed as recent). */
  get(node: object, d: string): V | undefined;
  /** Keep `value` for `node`, made while recording `owner`. */
  set(owner: object, node: object, d: string, value: V): void;
  /** Dispose and forget everything. */
  clear(): void;
  /** Owners held (tests). */
  readonly owners: number;
  /** Values held (tests). */
  readonly values: number;
}

export function createOwnedPathCache<V extends Disposable>(max: number): OwnedPathCache<V> {
  const byNode = new WeakMap<object, { d: string; value: V; owner: object }>();
  const owners = new Map<object, { nodes: object[]; values: Set<V> }>();
  let held = 0;
  const touch = (owner: object) => {
    const o = owners.get(owner);
    if (!o) return;
    owners.delete(owner);
    owners.set(owner, o);
  };
  const release = (owner: object) => {
    const o = owners.get(owner);
    if (!o) return;
    owners.delete(owner);
    for (const node of o.nodes) if (byNode.get(node)?.owner === owner) byNode.delete(node);
    for (const v of o.values) v.dispose?.();
    held -= o.values.size;
  };
  return {
    begin(owner) {
      if (owners.has(owner)) touch(owner);
      else owners.set(owner, { nodes: [], values: new Set() });
      while (owners.size > max) release(owners.keys().next().value!);
    },
    get(node, d) {
      const hit = byNode.get(node);
      if (!hit || hit.d !== d || !owners.has(hit.owner)) return undefined;
      touch(hit.owner);
      return hit.value;
    },
    set(owner, node, d, value) {
      const o = owners.get(owner);
      if (!o) return; // not recording for it: the value stays the recording's alone
      byNode.set(node, { d, value, owner });
      o.nodes.push(node);
      if (!o.values.has(value)) {
        o.values.add(value);
        held++;
      }
    },
    clear() {
      for (const owner of [...owners.keys()]) release(owner);
    },
    get owners() {
      return owners.size;
    },
    get values() {
      return held;
    },
  };
}

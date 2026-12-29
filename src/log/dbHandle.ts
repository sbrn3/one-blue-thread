// Pure handle-caching helpers so the app retains one live SQLite handle per
// database name and runs one-time setup per handle instance without pulling
// expo-sqlite into pure tests.

export function createCachedDbOpener<T>(open: (name: string) => T): (name?: string) => T {
  const handles = new Map<string, T>();
  return (name = 'thread.db'): T => {
    if (handles.has(name)) return handles.get(name) as T;
    const handle = open(name);
    handles.set(name, handle);
    return handle;
  };
}

const initializedHandles = new WeakSet<object>();

export function runOncePerHandle<T extends object>(handle: T, fn: (h: T) => void): void {
  if (initializedHandles.has(handle)) return;
  fn(handle);
  initializedHandles.add(handle);
}

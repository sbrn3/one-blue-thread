// Animation completion callbacks (withTiming(..., (done) => { ... })) run on the
// UI thread. Calling a plain JS function from there throws "[Worklets] Tried to
// synchronously call a Remote Function" and takes the React instance down: v0.13.0
// went blank white on every seal, because Cloth's callback called easing().
// This scan allows only worklets, Reanimated's own builders, and runOnJS.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

const files = sources(join(__dirname, '..', 'src')).map((path) => ({ path, text: readFileSync(path, 'utf8') }));

// Functions declared anywhere in src whose body opens with 'worklet'.
const worklets = new Set<string>();
for (const { text } of files) {
  for (const m of text.matchAll(/function\s+(\w+)\s*\([^)]*\)[^{]*\{\s*'worklet'/g)) worklets.add(m[1]);
  for (const m of text.matchAll(/const\s+(\w+)\s*=\s*\([^)]*\)[^{]*=>\s*\{\s*'worklet'/g)) worklets.add(m[1]);
}

const ALLOWED = new Set([
  'withTiming',
  'withDelay',
  'withSequence',
  'withSpring',
  'withRepeat',
  'cancelAnimation',
  'runOnJS',
  'scheduleOnRN',
  'if',
]);

/** The body of each completion callback: the arrow passed after an animation's config. */
function callbacks(text: string): string[] {
  const out: string[] = [];
  const re = /with(?:Timing|Spring|Decay)\([^;]*?,\s*\((\w*)\)\s*=>\s*\{/g;
  for (const m of text.matchAll(re)) {
    let depth = 1;
    let i = (m.index ?? 0) + m[0].length;
    const start = i;
    while (i < text.length && depth > 0) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') depth--;
      i++;
    }
    out.push(text.slice(start, i - 1));
  }
  return out;
}

describe('animation callbacks call only worklets', () => {
  it('finds the callbacks it checks', () => {
    expect(files.some(({ text }) => callbacks(text).length > 0)).toBe(true);
  });

  it('every call in a completion callback is a worklet, a builder or runOnJS', () => {
    const offenders: string[] = [];
    for (const { path, text } of files) {
      for (const body of callbacks(text)) {
        // Bare calls only: member calls (Math.min, Haptics.x) are not matched.
        for (const m of body.matchAll(/(?<![.\w])([A-Za-z_]\w*)\s*\(/g)) {
          const name = m[1];
          if (!ALLOWED.has(name) && !worklets.has(name)) offenders.push(`${path.split(/[\\/]src[\\/]/)[1]}: ${name}()`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('easing() is a worklet, so callbacks may call it', () => {
    expect(worklets.has('easing')).toBe(true);
  });
});

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// §13.6 — module boundaries are a compile-time guarantee, not a
// convention. This test walks the source and fails on the forbidden
// imports. (A lint rule can replace it later; the invariant is what
// matters, not the tool.)

const SRC = join(__dirname, '..', 'src');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

/** Source with // and /* *​/ comments removed — bans apply to code, not docs. */
function codeOf(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

function importsOf(file: string): string[] {
  const text = codeOf(file);
  return [...text.matchAll(/(?:import|export)[^'"]*from\s+['"]([^'"]+)['"]/g)]
    .map((m) => m[1])
    .concat([...text.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]));
}

describe('import boundaries (§13.6)', () => {
  it('nothing in /src or App.tsx imports from lab/, partner/ or cue/', () => {
    const retired = /(?:^|\/|\.\.?)(?:lab|partner|cue)(?:\/|$)/;
    for (const f of [...walk(SRC), join(SRC, '..', 'App.tsx')]) {
      for (const imp of importsOf(f)) {
        expect(imp, `${f} imports ${imp}`).not.toMatch(retired);
      }
    }
  });

  it('/src/headnote logs nothing and reaches no notification or network code', () => {
    for (const f of walk(join(SRC, 'headnote'))) {
      for (const imp of importsOf(f)) {
        expect(imp, `${f} imports ${imp}`).not.toMatch(/\/notify(\/|$)|\/log\/log$|expo-notifications|fetch/);
      }
      expect(codeOf(f)).not.toMatch(/\.write\(|INSERT INTO events/);
    }
  });

  it('/src/lab and /src/partner never import /src/prayer', () => {
    // Both folders are retired; the guard still holds if either returns.
    const readers = ['lab', 'partner'].map((d) => join(SRC, d)).filter((d) => existsSync(d));
    for (const f of readers.flatMap(walk)) {
      for (const imp of importsOf(f)) {
        expect(imp, `${f} imports ${imp}`).not.toMatch(/(?:^|\/)prayer(?:\/|$)/);
      }
    }
  });

  it('/src/prayer logs nothing and reaches no lab, notification or network code', () => {
    const files = walk(join(SRC, 'prayer'));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      for (const imp of importsOf(f)) {
        expect(imp, `${f} imports ${imp}`).not.toMatch(/(?:^|\/)lab(?:\/|$)|\/notify(\/|$)|\/log\/log$|expo-notifications|fetch/);
      }
      expect(codeOf(f)).not.toMatch(/\.write\(|INSERT INTO events|\bfetch\s*\(/);
    }
  });

  it('no Math.random() anywhere in /src', () => {
    for (const f of walk(SRC)) {
      expect(codeOf(f), f).not.toMatch(/Math\.random\s*\(/);
    }
  });
});

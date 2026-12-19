import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { tokens } from '../src/ui/tokens';

/**
 * Android draws a custom family only in the weights and styles registered for
 * it. Ask for anything else and it falls back to Roboto, silently: nothing
 * fails, the app is just in the wrong typeface (edition-fidelity F1). The
 * faces are static files, one per weight and style, registered through the
 * expo-font config plugin in app.json (scripts/fonts/instance.py cuts them).
 * This suite ties the tokens, app.json, the files and every font style in
 * src together, so a style can only ask for a face that exists.
 */

const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

type Style = 'normal' | 'italic';
type Definition = { path: string; weight: number; style?: Style };
type FontObject = { fontFamily: string; fontDefinitions: Definition[] };

const app = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')) as {
  expo: { plugins: (string | [string, unknown])[] };
};
const fontPlugin = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-font') as
  | [string, { android?: { fonts?: (string | FontObject)[] }; ios?: { fonts?: string[] } }]
  | undefined;
const androidFonts = (fontPlugin?.[1].android?.fonts ?? []).filter((f): f is FontObject => typeof f === 'object');
const iosFonts = fontPlugin?.[1].ios?.fonts ?? [];

/** family -> the "weight style" faces app.json registers for it. */
const FACES = new Map<string, Set<string>>(
  androidFonts.map((f) => [f.fontFamily, new Set(f.fontDefinitions.map((d) => `${d.weight} ${d.style ?? 'normal'}`))]),
);

const TOKEN_FAMILIES = tokens.font as Record<string, string>;

// --- just enough of the sfnt format to check what a file is ---------------

function tables(buf: Buffer): Map<string, { offset: number; length: number }> {
  const out = new Map<string, { offset: number; length: number }>();
  const count = buf.readUInt16BE(4);
  for (let i = 0; i < count; i++) {
    const rec = 12 + i * 16;
    out.set(buf.toString('latin1', rec, rec + 4), { offset: buf.readUInt32BE(rec + 8), length: buf.readUInt32BE(rec + 12) });
  }
  return out;
}

function nameRecord(buf: Buffer, nameTable: { offset: number }, nameID: number): string | undefined {
  const base = nameTable.offset;
  const count = buf.readUInt16BE(base + 2);
  const strings = base + buf.readUInt16BE(base + 4);
  for (let i = 0; i < count; i++) {
    const rec = base + 6 + i * 12;
    if (buf.readUInt16BE(rec) !== 3 || buf.readUInt16BE(rec + 6) !== nameID) continue;
    const start = strings + buf.readUInt16BE(rec + 10);
    const bytes = Buffer.from(buf.subarray(start, start + buf.readUInt16BE(rec + 8)));
    return bytes.swap16().toString('utf16le');
  }
  return undefined;
}

describe('the bundled faces (app.json expo-font plugin)', () => {
  it('registers exactly the families the tokens declare', () => {
    expect(fontPlugin, 'no expo-font plugin entry in app.json').toBeTruthy();
    expect([...FACES.keys()].sort()).toEqual(Object.values(TOKEN_FAMILIES).sort());
  });

  it.each(androidFonts.map((f) => [f.fontFamily, f] as const))('%s has a regular face, for styles that set no weight', (_, f) => {
    expect(f.fontDefinitions.some((d) => d.weight === 400 && (d.style ?? 'normal') === 'normal')).toBe(true);
  });

  const definitions = androidFonts.flatMap((f) => f.fontDefinitions.map((d) => [f.fontFamily, d] as const));
  it.each(definitions.map(([family, d]) => [`${family} ${d.weight} ${d.style ?? 'normal'}`, family, d] as const))(
    '%s is a static file with that weight, style and family name',
    (_, family, d) => {
      const path = join(ROOT, d.path);
      expect(existsSync(path), `${d.path} missing`).toBe(true);
      const buf = readFileSync(path);
      const t = tables(buf);
      // A variable file would draw only its default instance on Android.
      expect(t.has('fvar'), `${d.path} is still variable`).toBe(false);
      const os2 = t.get('OS/2')!;
      expect(buf.readUInt16BE(os2.offset + 4), 'OS/2 usWeightClass').toBe(d.weight);
      expect((buf.readUInt16BE(os2.offset + 62) & 1) === 1, 'OS/2 italic bit').toBe(d.style === 'italic');
      // iOS resolves fontFamily by the file's own family name.
      expect(nameRecord(buf, t.get('name')!, 16)).toBe(family);
    },
  );

  it('gives iOS the same files', () => {
    expect([...iosFonts].sort()).toEqual(definitions.map(([, d]) => d.path).sort());
  });

  it('loads no font at runtime, which would replace a family with a single face', () => {
    const offenders = [join(ROOT, 'App.tsx'), ...sourceFiles().map((f) => join(SRC, f))].filter((p) =>
      /\buseFonts\(|\bFont\.loadAsync\(|\bloadAsync\(\s*\{|assets\/fonts\//.test(readFileSync(p, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});

// --- every font style in src ------------------------------------------------

function sourceFiles(): string[] {
  return (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => /\.(ts|tsx)$/.test(f));
}

type Use = { at: string; family?: string; weight?: string; style?: string; problem?: string };

function literal(e: ts.Expression): string | undefined {
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isNumericLiteral(e)) return e.text;
  return undefined;
}

/** Every object literal in src that sets fontFamily, fontWeight or fontStyle. */
function fontUses(): Use[] {
  const uses: Use[] = [];
  for (const file of sourceFiles()) {
    const path = join(SRC, file);
    const sf = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node: ts.Node) => {
      if (ts.isObjectLiteralExpression(node)) {
        const props = new Map<string, ts.Expression>();
        for (const p of node.properties) {
          if (ts.isPropertyAssignment(p) && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) props.set(p.name.text, p.initializer);
        }
        const fam = props.get('fontFamily');
        const weight = props.get('fontWeight');
        const style = props.get('fontStyle');
        if (fam || weight || style) {
          const at = `src/${file.replace(/\\/g, '/')}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`;
          const use: Use = { at };
          if (fam) {
            const m = /^tokens\.font\.(\w+)$/.exec(fam.getText(sf));
            if (m && m[1] in TOKEN_FAMILIES) use.family = TOKEN_FAMILIES[m[1]];
            else use.problem = `fontFamily ${fam.getText(sf)} is not a tokens.font family`;
          } else {
            // A weight or style without a family inherits one, which a static
            // check can't follow. Name the family next to the weight.
            use.problem = 'fontWeight/fontStyle without a fontFamily in the same style';
          }
          if (weight) {
            use.weight = literal(weight);
            if (use.weight === undefined) use.problem ??= `fontWeight ${weight.getText(sf)} is not a literal`;
          }
          if (style) {
            use.style = literal(style);
            if (use.style === undefined) use.problem ??= `fontStyle ${style.getText(sf)} is not a literal`;
          }
          uses.push(use);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return uses;
}

describe('every font style in src asks for a face that exists', () => {
  const uses = fontUses();

  it('finds the styles it checks', () => {
    // Guards the scanner itself: if this drops to a handful, it stopped parsing.
    expect(uses.length).toBeGreaterThan(100);
  });

  it('pairs each family with a weight and style app.json defines for it', () => {
    const offenders = uses
      .map((u) => {
        if (u.problem) return `${u.at}: ${u.problem}`;
        const weight = u.weight === 'normal' || u.weight === undefined ? '400' : u.weight === 'bold' ? '700' : u.weight;
        const face = `${weight} ${u.style ?? 'normal'}`;
        return FACES.get(u.family!)?.has(face) ? null : `${u.at}: ${u.family} has no ${face} face`;
      })
      .filter(Boolean);
    expect(offenders).toEqual([]);
  });
});

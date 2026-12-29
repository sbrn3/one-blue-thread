#!/usr/bin/env node
// Plate fixtures (tapestry-art): one synthetic backup per plate, so an Inspector
// can put the emulator's dev app in exactly the situation a plate depicts.
//
//   node scripts/device/plate-fixtures.mjs all            # every S04–S09 plate
//   node scripts/device/plate-fixtures.mjs j-gap3 e-gap7  # some plates
//   node scripts/device/plate-fixtures.mjs --list         # ids, mode and file
//
// Writes .device/fixtures/<file>.backup.json (gitignored) and
// .device/fixtures/manifest.json: per plate the file, what to open, the clock
// to set, the seals and picks actually woven, steps and assumptions. Plates
// that share a situation share a file (j-return, e-return, j-choose).
// The files are unencrypted (no passphrase). They end in .json because the
// Restore picker only lists application/json files.
//
// Inspector, on the emulator ONLY (dev app com.sngugi.thread.dev, never the
// release app, never the owner's phone). Pin the serial:
//   1. Clock first (the app's "today"), as root, zone UTC, auto time off:
//        adb -s emulator-5554 root
//        adb -s emulator-5554 shell settings put global auto_time 0
//        adb -s emulator-5554 shell settings put global auto_time_zone 0
//        adb -s emulator-5554 shell service call alarm 3 s16 UTC
//        adb -s emulator-5554 shell date -u <manifest clock.adbDate>
//   2. adb -s emulator-5554 push .device/fixtures/<file>.backup.json /sdcard/Download/
//   3. In the dev app (on your Metro): any tab's gear "Open settings" ›
//      Safekeeping › "Restore from file" › pick the file in Downloads ›
//      "Restore" on "Replace all data on this phone?" › "Restart now".
//      (src/settings/BackupSection.tsx; the lock screen is EditionRoot RestoredLock.)
//   4. Follow the plate's manifest `open` and `steps`. A 'journal' plate opens
//      on today's sealed reading; a 'live-seal' plate opens unsealed on the
//      chapter to seal. Restore again to retry: it replaces everything.
// The clock commands are untested here (no device in the build); if `date -u`
// is refused, `adb shell su 0 date <adbDate>` is the usual fallback.
//
// The fixtures are built by scripts/device/plate-fixtures-data.ts with the app's own
// Log, savePick and buildDump, loaded through Vite's module runner (the same
// TypeScript path Vitest uses). Deterministic: fixed dates, UTC, no randomness.
process.env.TZ = 'UTC';

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { runnerImport } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { module: fx } = await runnerImport(join(root, 'scripts', 'device', 'plate-fixtures-data.ts'), {
  configFile: false,
  root,
  logLevel: 'error',
  plugins: [
    {
      // src loads bundled JSON with require(), as Metro and Vitest allow: give each such module its own.
      name: 'plate-fixtures-require',
      transform(code, id) {
        const file = id.split('?')[0];
        if (!/\/src\/.*\.tsx?$/.test(file.replace(/\\/g, '/')) || !/\brequire\(/.test(code)) return null;
        return `import { createRequire as __plateRequire } from 'node:module';\nconst require = __plateRequire(${JSON.stringify(file)});\n${code}`;
      },
    },
  ],
});

/** better-sqlite3 behind the app's SqlDb driver (same shape as test/util/testDb.ts). */
function openDb() {
  const db = new Database(':memory:');
  return {
    run(sql, params = []) {
      if (params.length === 0) db.exec(sql);
      else db.prepare(sql).run(...params);
    },
    all: (sql, params = []) => db.prepare(sql).all(...params),
    get(sql, params = []) {
      if (/^\s*PRAGMA\s/i.test(sql)) {
        const name = sql.replace(/^\s*PRAGMA\s+/i, '').trim();
        return { [name]: db.pragma(name, { simple: true }) };
      }
      return db.prepare(sql).get(...params);
    },
    tx: (fn) => db.transaction(fn)(),
  };
}

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('--help')) {
  console.log('usage: node scripts/device/plate-fixtures.mjs all | --list | <plate> [<plate> ...]');
  process.exit(args.length === 0 ? 1 : 0);
}
if (args.includes('--list')) {
  for (const p of fx.PLATES) console.log(`${p.plate.padEnd(22)} ${p.slice} ${p.mode.padEnd(9)} ${fx.fileName(p)}${p.limit ? '  (limit)' : ''}`);
  process.exit(0);
}

const plates = args.includes('all') ? fx.PLATES : args.map((id) => fx.plateFixture(id));
const out = join(root, '.device', 'fixtures');
mkdirSync(out, { recursive: true });
const manifest = {
  note: 'Synthetic plate fixtures. See scripts/device/plate-fixtures.mjs for the restore steps. Clock is UTC.',
  timeZone: fx.FIXTURE_TZ,
  restore: 'Open settings › Safekeeping › Restore from file › <file in Downloads> › Restore › Restart now',
  plates: {},
};
const written = new Map();
for (const p of plates) {
  const built = fx.buildFixtureDb(p, openDb);
  const file = fx.fileName(p);
  const json = JSON.stringify(fx.backupFile(built));
  if (written.has(file) && written.get(file) !== json) throw new Error(`${file} differs between plates sharing it`);
  if (!written.has(file)) writeFileSync(join(out, file), json);
  written.set(file, json);
  manifest.plates[p.plate] = fx.manifestEntry(p, built);
}
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
const rejected = Object.entries(manifest.plates).filter(([, e]) => e.picksRejected.length > 0);
console.log(`wrote ${written.size} file(s) for ${plates.length} plate(s) to ${out}`);
for (const [id, e] of rejected) console.log(`  ${id}: pick(s) not woven: ${e.picksRejected.join('; ')}`);

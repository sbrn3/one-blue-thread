// Renders frozen PNG reference plates from mockup.html using local headless Chromium/Edge.
// Modeled directly on scripts/build-icons.mjs (zero npm dependencies).
//
//   node docs/plans/book-editions-ruth-jonah/render-plates.mjs [--out plates] [--browser "..."]
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

function findBrowser(explicit) {
  for (const c of [explicit, ...CANDIDATES]) if (c && fs.existsSync(c)) return c;
  throw new Error(
    'No headless Chromium found. Pass --browser <path> or set CHROME_PATH.\nTried:\n  ' +
      CANDIDATES.filter(Boolean).join('\n  '),
  );
}

// [filename, hash plate name, viewport width, viewport height]
const PLATES = [
  ['covers-shelf.png', 'covers-shelf', 1180, 740],
  ['covers-zoom.png', 'covers-zoom', 1180, 620],
  ['ruth-complete.png', 'ruth-complete', 1180, 890],
  ['ruth-dawn.png', 'ruth-dawn', 1180, 890],
  ['ruth-dusk.png', 'ruth-dusk', 1180, 890],
  ['ruth-night.png', 'ruth-night', 1180, 890],
  ['ruth-mixed.png', 'ruth-mixed', 1180, 890],
  ['ruth-partial.png', 'ruth-partial', 1180, 890],
  ['ruth-engravings.png', 'ruth-engravings', 1180, 1340],
  ['ruth-flourishes-close.png', 'ruth-flourishes-close', 1180, 1140],
  ['jonah-complete.png', 'jonah-complete', 1180, 890],
  ['jonah-dawn.png', 'jonah-dawn', 1180, 890],
  ['jonah-dusk.png', 'jonah-dusk', 1180, 890],
  ['jonah-night.png', 'jonah-night', 1180, 890],
  ['jonah-mixed.png', 'jonah-mixed', 1180, 890],
  ['jonah-partial.png', 'jonah-partial', 1180, 890],
  ['jonah-engravings.png', 'jonah-engravings', 1180, 1340],
  ['jonah-flourishes-close.png', 'jonah-flourishes-close', 1180, 560],
  ['motifs-v2.png', 'motifs-v2', 1180, 860],
  ['supports-map.png', 'supports-map', 1180, 1680],
];

const args = process.argv.slice(2);
const argOf = (flag) => { const i = args.indexOf(flag); return i < 0 ? undefined : args[i + 1]; };
const outDir = path.resolve(here, argOf('--out') ?? 'plates');
const browser = findBrowser(argOf('--browser'));
const htmlPath = path.join(here, 'mockup.html');
const url = 'file:///' + htmlPath.replace(/\\/g, '/');

fs.mkdirSync(outDir, { recursive: true });
console.log(`browser: ${browser}\nout:     ${outDir}\n`);

let failed = 0;
for (const [name, plate, vw, vh] of PLATES) {
  const out = path.join(outDir, name);
  fs.rmSync(out, { force: true });
  const flags = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1.5',
    `--window-size=${vw},${vh}`,
    `--screenshot=${out}`,
    '--virtual-time-budget=5000',
    `${url}#plate=${plate}`,
  ];
  try {
    await run(browser, flags, { timeout: 60000 });
  } catch (err) {
    console.warn(`  note (${name}):`, err?.message?.split('\n')[0] ?? 'non-zero exit');
  }
  if (!fs.existsSync(out) || fs.statSync(out).size === 0) {
    console.log(`✗ ${name.padEnd(24)} not produced`);
    failed++;
    continue;
  }
  const kb = (fs.statSync(out).size / 1024).toFixed(0);
  console.log(`✓ ${name.padEnd(24)} ${kb.padStart(5)} KB`);
}

if (failed) {
  console.error(`\n${failed} plate(s) failed.`);
  process.exit(1);
}
console.log(`\nAll ${PLATES.length} reference plates rendered.`);

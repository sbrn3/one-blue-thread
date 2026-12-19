#!/usr/bin/env node
// Splits edition/mockup.html into a small, greppable index so each implementation
// session can read only the parts it needs (see ../orchestration.md).
//   node docs/plans/interface-audit/edition/index.cjs
// Writes edition/index/: styles.css (fonts stripped), js/<name>.js per top-level
// declaration, manifest.json (line ranges, call graph, sessions). The packed
// Scripture/study payload is deliberately skipped. Deterministic; no dependencies.
'use strict';
const fs = require('fs');
const path = require('path');

const here = __dirname;
const out = path.join(here, 'index');
const html = fs.readFileSync(path.join(here, 'mockup.html'), 'utf8');

// Initial session map from orchestration.md; callers/callees refine it below.
// Unassigned on purpose: preview-only scaffolding (studio*, sampleSelect, selectScene,
// comparison, pressNav, flowArrow, switchPrint, capture, single, stage, logo).
const w = (s) => s.split(' ');
const SESSIONS = {
  S02: w('_prelude tokens lightNames light lightIcons lightingOptions lightButtons status btn ib row small bar foot aa'),
  S03: w('seed star lace sprig bindings canon families plates familyOf motifs dyes bookDye layer details ink stroke points samples byBook starfield sky oilLamp palm wheat olive sail landscape range plate emblemFor jacket braid textile fringe bookSeal wovenMark ornament riverPrint painted letterpress threadPrint chapterLine weaveCut recallPrint studySlip frontispiece'),
  S04: w('changeTab nav tabs pane frame view render draw layout coverScreen library opening review rate'),
  S07: w('review rate counts holesFor masked pending memory cards createCard pauseCard stateText fresh loadCard grades waits waiting duration startCard newMemory refresh snapshot same key advance warned tell'),
  S10: w('nav changeTab tabs pane push back home sheet scroll cur el handle press'),
  S11: w('opening launch rail setRail lightButtons lightingOptions verses reading range storedPlace placeName syncPlace rememberPlace attachRail lightWindow visibleLight resumeReading hourAtOpen automatic boot frontispiece goChapter'),
  S12: w('study notePage studyControls studySlip sheet sheetContent save dismiss'),
  S13: w('library book findResults searchPage articleText coverScreen chapters ref label passage source check gallery'),
  S14: w('finish bookCloth textile fringe bookSeal hold releaseHold weaveCut threadPrint pressFeedback'),
  S15: w('preferences sheetContent settings resetPrompt controls guide'),
  S16: w('firstUse frontispiece'),
};
SESSIONS.S08 = SESSIONS.S07;
SESSIONS.S09 = [...SESSIONS.S07, ...w('handle press pressFeedback hold releaseHold')];

// --- styles: every <style> block, base64 fonts replaced by a marker.
const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
const css = styles
  .join('\n/* ---- next <style> block ---- */\n')
  .replace(/url\((["']?)data:font\/[a-z0-9+.-]+;base64,[A-Za-z0-9+/=]+\1\)/g, 'url(/* embedded font omitted */)');

// --- script: the first plain <script> (the second is the packed data payload).
const script = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].find((m) => !/id="packed"/.test(m[1]));
if (!script) throw new Error('main script not found');
const lines = script[2].split('\n');

const DECL = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/;
const chunks = [];
let current = { name: '_prelude', start: 1, body: [] };
lines.forEach((text, i) => {
  const m = DECL.exec(text);
  const isFn = m && /function/.test(text.slice(0, text.indexOf(m[1] || m[2])));
  // Group the leading helper constants into the prelude; split on functions and
  // on top-level constants that follow the first function.
  if (m && (isFn || chunks.length > 0 || current.name !== '_prelude')) {
    current.end = i;
    chunks.push(current);
    current = { name: m[1] || m[2], start: i + 1, body: [] };
  }
  current.body.push(text);
});
current.end = lines.length;
chunks.push(current);

// Merge duplicate names (e.g. a const later reassigned) by suffixing.
const seen = new Map();
for (const c of chunks) {
  const n = seen.get(c.name) || 0;
  seen.set(c.name, n + 1);
  if (n) c.name = `${c.name}__${n + 1}`;
}

const names = chunks.map((c) => c.name).filter((n) => n !== '_prelude');
const bare = (n) => n.replace(/__\d+$/, '');
const sessionsFor = (n) => Object.keys(SESSIONS).filter((s) => SESSIONS[s].includes(bare(n))).sort();

for (const c of chunks) {
  const src = c.body.join('\n');
  c.calls = [...new Set(names.filter((n) => n !== c.name && new RegExp(`\\b${bare(n).replace(/\$/g, '\\$')}\\b`).test(src)))].sort();
}
for (const c of chunks) c.calledBy = chunks.filter((o) => o.calls.includes(c.name)).map((o) => o.name).sort();

// selectScene(n) in the mockup → [n, slug, sessions that should look at it].
const SCENES = [
  [0, 'daily-practice', ['S02', 'S04', 'S09', 'S10', 'S11', 'S13']],
  [1, 'verse-study', ['S12', 'S13']],
  [2, 'memory', ['S07', 'S08', 'S09']],
  [3, 'journal', ['S13', 'S14']],
  [4, 'first-use', ['S16']],
  [5, 'artwork', ['S03', 'S11']],
];

// --- write (screens/ survives a rebuild; it is regenerated only with --screens)
for (const entry of fs.existsSync(out) ? fs.readdirSync(out) : []) {
  if (entry !== 'screens' && entry !== '.gitignore') fs.rmSync(path.join(out, entry), { recursive: true, force: true });
}
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, '.gitignore'), 'screens/\n');
fs.mkdirSync(path.join(out, 'js'), { recursive: true });
fs.writeFileSync(path.join(out, 'styles.css'), css);
const manifest = {
  source: 'edition/mockup.html',
  note: 'Generated by edition/index.cjs. Line numbers are 1-based within the main <script>. Read js/<name>.js plus the entries in "calls" you need; styles.css holds all CSS with fonts stripped.',
  styles: { file: 'styles.css', bytes: Buffer.byteLength(css) },
  screens: {
    note: 'PNG, 1440x1000, three phone panes each. Not committed; run index.cjs --screens to (re)create.',
    files: Object.fromEntries(SCENES.map(([n, slug, sessions]) => [`screens/scene${n}-${slug}.png`, sessions])),
  },
  sessions: Object.fromEntries(Object.keys(SESSIONS).sort().map((s) => [s, chunks.filter((c) => sessionsFor(c.name).includes(s)).map((c) => c.name)])),
  entries: chunks.map((c) => ({
    name: c.name,
    file: `js/${c.name}.js`,
    lines: [c.start, c.end],
    bytes: Buffer.byteLength(c.body.join('\n')),
    sessions: sessionsFor(c.name),
    calls: c.calls,
    calledBy: c.calledBy,
  })),
};
for (const c of chunks) fs.writeFileSync(path.join(out, 'js', `${c.name}.js`), `// ${c.name} — mockup.html main script lines ${c.start}-${c.end}\n${c.body.join('\n')}\n`);
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');

const missing = Object.values(SESSIONS).flat().filter((n) => n !== '_prelude' && !names.map(bare).includes(n));
console.log(`entries ${chunks.length} | css ${manifest.styles.bytes} B | js ${chunks.reduce((a, c) => a + Buffer.byteLength(c.body.join('\n')), 0)} B`);
if (missing.length) console.log('session names not found:', [...new Set(missing)].join(' '));

// --- optional screenshots via headless Edge/Chrome (no image toolchain dependency).
if (process.argv.includes('--screens')) {
  const { execFileSync } = require('child_process');
  const os = require('os');
  const browser = [
    process.env.EDITION_BROWSER,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ].find((p) => p && fs.existsSync(p));
  if (!browser) throw new Error('No Edge/Chrome found; set EDITION_BROWSER');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'edition-screens-'));
  const screens = path.join(out, 'screens');
  fs.mkdirSync(screens, { recursive: true });
  // --hour=N fixes the mockup's clock (its Auto light reads getHours() at open), suffixing -hN.
  const hourArg = process.argv.find((x) => x.startsWith('--hour='));
  const hour = hourArg ? Number(hourArg.slice(7)) : null;
  const clock = hour === null ? '' : `<script>Date.prototype.getHours=function(){return ${hour}}</script>`;
  for (const [n, slug] of SCENES) {
    const page = path.join(tmp, `scene${n}.html`);
    const inject = `<script>addEventListener('load',()=>setTimeout(()=>{selectScene(${n});render()},800))</script></body>`;
    fs.writeFileSync(page, html.replace('<head>', '<head>' + clock).replace('</body>', inject));
    const png = path.join(screens, `scene${n}-${slug}${hour === null ? '' : '-h' + hour}.png`);
    execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=1440,1000',
      '--virtual-time-budget=6000', `--user-data-dir=${path.join(tmp, 'profile')}`, `--screenshot=${png}`,
      'file:///' + page.replace(/\\/g, '/')], { stdio: 'ignore' });
    console.log('screen', path.relative(here, png));
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}

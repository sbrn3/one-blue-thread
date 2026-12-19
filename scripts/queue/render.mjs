// Renders the orchestrator's build queue page.
// Usage: node scripts/queue/render.mjs <memory file with a ```json queue block> <out.html>
// The queue data lives in the orchestrator's memory (central-orchestrator.md), not in the repo,
// because repo files are branch-bound. This script and template.html only draw it.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [src, out] = process.argv.slice(2);
if (!src || !out) {
  console.error('usage: node scripts/queue/render.mjs <memory.md> <out.html>');
  process.exit(2);
}
const md = readFileSync(src, 'utf8');
const m = md.match(/```json queue\s*\n([\s\S]*?)\n```/);
if (!m) {
  console.error('no ```json queue block in ' + src);
  process.exit(1);
}
const data = JSON.parse(m[1]);
for (const j of data.jobs)
  for (const s of j.s)
    if (!['done', 'run', ''].includes(s[3])) throw new Error(`bad state "${s[3]}" on ${j.name} ${s[0]}`);

const here = dirname(fileURLToPath(import.meta.url));
const tpl = readFileSync(join(here, 'template.html'), 'utf8');
// Escape "<" so a value can never close the script tag.
const json = JSON.stringify(data).replace(/</g, '\\u003c');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, tpl.replace('__DATA__', json));
const all = data.jobs.flatMap((j) => j.s);
console.log(`${out}: ${data.jobs.length} jobs, ${all.filter((s) => s[3] === 'done').length}/${all.length} sessions done`);

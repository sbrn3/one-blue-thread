#!/usr/bin/env node
// Builds docs/plans/tapestry-art/mockup.html: the edition mockup with tapestry.js injected,
// so the tapestry is shown inside the app's real screens. The output is ~12 MB and is not
// committed; rebuild it with:  node docs/plans/tapestry-art/build.cjs
'use strict';
const fs = require('fs');
const path = require('path');

const here = __dirname;
const edition = path.join(here, '..', 'interface-audit', 'edition', 'mockup.html');
const read = name => fs.readFileSync(path.join(here, name), 'utf8');
const html = fs.readFileSync(edition, 'utf8')
  .replace('</head>', () => '<style>\n' + read('tapestry.css') + '\n</style>\n</head>')
  .replace("const key='obt-illustrated-1'", "const key='obt-tapestry-preview'");
const layer = [read('loom.js'), read('tapestry.js')].join('\n');

const end = html.lastIndexOf('</body>');
if (end < 0) throw new Error('edition mockup has no </body>');
const out = (html.slice(0, end) + '<script>\n' + layer.replace(/<\/script/gi, '<\\/script') + '\n</script>\n' + html.slice(end))
  .replace(/<title>[^<]*<\/title>/, '<title>One Blue Thread · Tapestry preview</title>');

fs.writeFileSync(path.join(here, 'mockup.html'), out);
console.log('wrote mockup.html', (out.length / 1048576).toFixed(1), 'MB');

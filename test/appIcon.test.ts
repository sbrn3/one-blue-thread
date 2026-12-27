import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { markSVG } from '../scripts/lib/icon-mark.mjs';

/**
 * The launcher icon and the native splash are static PNGs rendered by
 * scripts/build-icons.mjs from markSVG. These checks tie the release app.json,
 * the checked-in files and the generator's drawing together. Headers prove
 * size and colour type only; visual fidelity is checked in a browser and on a
 * device, never here.
 */

const ROOT = join(__dirname, '..');
const LINEN = '#F4F1E9'; // tokens.color.paper
const INK = '#171C27'; // day ink
const THREAD = '#203989'; // day accent

type Splash = { image: string; imageWidth: number; resizeMode: string; backgroundColor: string };
const app = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')) as {
  expo: {
    icon: string;
    android: {
      adaptiveIcon: { backgroundColor: string; foregroundImage: string; backgroundImage: string; monochromeImage: string };
    };
    plugins: (string | [string, unknown])[];
  };
};
const adaptive = app.expo.android.adaptiveIcon;
const splash = (app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as [string, Splash])[1];

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Colour type 2 is opaque RGB, 6 is RGBA. */
function header(rel: string) {
  const b = readFileSync(join(ROOT, rel));
  return {
    signature: b.subarray(0, 8).equals(PNG_SIGNATURE),
    chunk: b.toString('latin1', 12, 16),
    width: b.readUInt32BE(16),
    height: b.readUInt32BE(20),
    depth: b[24],
    colourType: b[25],
  };
}

/** The drawing with every <mask> definition removed: what actually paints. */
const painted = (svg: string) => svg.replace(/<mask[\s\S]*?<\/mask>/g, '');
const maskIds = (svg: string) => [...svg.matchAll(/<mask id="([^"]+)"/g)].map((m) => m[1]);
const maskRefs = (svg: string) => [...svg.matchAll(/mask="url\(#([^)]+)\)"/g)].map((m) => m[1]);
const colours = (svg: string) => new Set([...svg.matchAll(/(?:fill|stroke)="(#[0-9A-Fa-f]{3,6})"/g)].map((m) => m[1].toUpperCase()));

// Paths ported from swallow() in docs/plans/app-icon/mockup.html (variant A).
const BODY = 'M23 106Q44 112 66 104';
const NEAR_WING = 'M90 105C77 85 55 92 39 73';
const FAR_WING = 'M99 99C113 84 103 50 137 24';
const CORD = 'M168 78C189 134 100 122 107 150C113 174 152 144 122 138C104 134 83 166 54 160';
const FINE_FAR_CUTS = 'M111 84Q126 45 134 29';
const FINE_CUTS = 'M39 36Q86 53 106 81';
const THEMED_CUTS = 'M41 41Q89 57 100 90Q79 62 41 41Z M97 61L115 81L127 77L119 63L114 57Z';
const OLD_WARP = 'M160 92 C 140 200, 178 314, 156 430';

describe('release launcher and splash assets', () => {
  it('ships the four launcher PNGs at the sizes and colour types Android composites', () => {
    const want: [string, number, number][] = [
      [app.expo.icon, 1024, 2],
      [adaptive.backgroundImage, 512, 2],
      [adaptive.foregroundImage, 512, 6],
      [adaptive.monochromeImage, 432, 6],
    ];
    expect(want.map(([p]) => p)).toEqual([
      './assets/icon.png',
      './assets/android-icon-background.png',
      './assets/android-icon-foreground.png',
      './assets/android-icon-monochrome.png',
    ]);
    for (const [rel, size, colourType] of want) {
      expect(header(rel), rel).toEqual({ signature: true, chunk: 'IHDR', width: size, height: size, depth: 8, colourType });
    }
  });

  it('falls back to linen and shows the full-colour foreground on the linen splash', () => {
    expect(adaptive.backgroundColor).toBe(LINEN);
    expect(splash).toEqual({
      image: adaptive.foregroundImage,
      imageWidth: 200,
      resizeMode: 'contain',
      backgroundColor: LINEN,
    });
  });
});

describe('the swallow mark', () => {
  const colour = markSVG({ variant: 'colour', id: 'c' });
  const mono = markSVG({ variant: 'mono', id: 'm' });

  it('no longer draws the old weave', () => {
    expect(colour).not.toContain(OLD_WARP);
    expect(mono).not.toContain(OLD_WARP);
  });

  it('draws the ink swallow with a 5.4-unit blue cord, one-unit offset and round ends in colour', () => {
    expect(colour).toContain('stroke-linecap="round"');
    expect(colour).toContain('stroke-linejoin="round"');
    expect(colour).toContain('transform="translate(0 1)"');
    for (const d of [BODY, NEAR_WING, FAR_WING]) expect(painted(colour)).toContain(`<path d="${d}`);
    expect(painted(colour)).toContain(`<path d="${CORD}" stroke="${THREAD}" stroke-width="5.4" fill="none"/>`);
    expect(painted(colour)).toContain(`fill="${INK}"`);
    // Stacking order: cord, far wing, body, near wing.
    const order = [CORD, FAR_WING, BODY, NEAR_WING].map((d) => colour.indexOf(d));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(colours(painted(colour))).toEqual(new Set([INK, THREAD]));
  });

  it('cuts the engraving, eye and wing gaps as real holes, keeping the eye glint', () => {
    // No linen ink anywhere and no opaque rectangle outside the cut masks.
    expect(colour.toUpperCase()).not.toContain(LINEN);
    expect(painted(colour)).not.toMatch(/<rect|clip-path/);
    const masks = colour.match(/<mask[\s\S]*?<\/mask>/g)!.join('');
    expect(masks).toContain(FINE_FAR_CUTS);
    expect(masks).toContain(FINE_CUTS);
    expect(masks).toMatch(/<circle cx="154" cy="76" r="2.45" fill="#000"\/>/);
    // The glint is painted after (above) the last cut.
    expect(painted(colour)).toContain(`<circle cx="154.7" cy="75.4" r="0.78" fill="${INK}"/>`);
    expect(colour.lastIndexOf('r="0.78"')).toBeGreaterThan(colour.lastIndexOf('</mask>'));
  });

  it('gives the themed icon a single black silhouette with a 6.7-unit cord and open cuts', () => {
    expect(colours(painted(mono))).toEqual(new Set(['#000']));
    expect(painted(mono)).toContain(`<path d="${CORD}" stroke="#000" stroke-width="6.7" fill="none"/>`);
    for (const d of [BODY, NEAR_WING, FAR_WING]) expect(painted(mono)).toContain(`<path d="${d}`);
    const masks = mono.match(/<mask[\s\S]*?<\/mask>/g)!.join('');
    expect(masks).toContain(THEMED_CUTS);
    expect(masks).toMatch(/<circle cx="154" cy="76" r="3.7" fill="#000"\/>/);
    expect(mono).not.toContain(FINE_CUTS);
    expect(mono).not.toContain(FINE_FAR_CUTS);
    expect(mono).not.toContain('r="0.78"');
    expect(painted(mono)).not.toMatch(/<rect|clip-path/);
  });

  it('scopes every mask ID so the icons can share one page', () => {
    for (const svg of [colour, mono]) {
      const ids = maskIds(svg);
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
      expect(new Set(maskRefs(svg))).toEqual(new Set(ids));
    }
    const all = [...maskIds(colour), ...maskIds(mono)];
    expect(new Set(all).size).toBe(all.length);
    expect(maskIds(colour).every((id) => id.startsWith('c-'))).toBe(true);
    expect(maskIds(mono).every((id) => id.startsWith('m-'))).toBe(true);
  });
});

// The real app.config.js, called the way Expo calls it.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const resolveConfig = require('../app.config.js') as (ctx: { config: Expo }) => Expo;
type Expo = {
  name: string;
  slug: string;
  scheme?: string;
  icon: string;
  android: { package: string; adaptiveIcon: Record<string, string> };
  plugins: unknown[];
};
const expoCopy = () => structuredClone(app.expo) as unknown as Expo;

/** Git's blob ID for a file, so preserved bytes are checked without needing history. */
const blobId = (rel: string) => {
  const b = readFileSync(join(ROOT, rel));
  return createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
};
// The pre-S01 release loom layers (b9693e9^), kept for the development icon.
const LOOM_FOREGROUND_BLOB = 'a1c8207daff319eea40d12347dfe486bfa107f2f';
const LOOM_MONO_BLOB = 'a86f49e40da35ddc1cfa8e7489054225f2673a9d';

describe('release and development variants', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const release = () => {
    vi.stubEnv('APP_VARIANT', '');
    return resolveConfig({ config: expoCopy() });
  };
  const dev = () => {
    vi.stubEnv('APP_VARIANT', 'development');
    return resolveConfig({ config: expoCopy() });
  };

  it('keeps each app its own name, slug, scheme and package', () => {
    const r = release();
    expect(r).toEqual(app.expo);
    expect([r.name, r.slug, r.scheme, r.android.package]).toEqual(['One Blue Thread', 'thread', undefined, 'com.sngugi.thread']);
    const d = dev();
    expect([d.name, d.slug, d.scheme, d.android.package]).toEqual([
      'One Blue Thread (dev)',
      'thread-dev',
      'thread-dev',
      'com.sngugi.thread.dev',
    ]);
    // Independent copies: resolving dev never edits the release object.
    expect(release().android.package).toBe('com.sngugi.thread');
  });

  it('gives the development app its own full, foreground, background and themed layers', () => {
    const r = release();
    const d = dev();
    const layers = (c: Expo) => [
      c.icon,
      c.android.adaptiveIcon.foregroundImage,
      c.android.adaptiveIcon.backgroundImage,
      c.android.adaptiveIcon.monochromeImage,
    ];
    expect(layers(d)).toEqual([
      './assets/dev/icon.png',
      './assets/dev/foreground.png',
      './assets/dev/background.png',
      './assets/dev/monochrome.png',
    ]);
    layers(d).forEach((p, i) => expect(p).not.toBe(layers(r)[i]));
    const want: [string, number, number][] = [
      [d.icon, 1024, 2],
      [d.android.adaptiveIcon.foregroundImage, 512, 6],
      [d.android.adaptiveIcon.backgroundImage, 512, 2],
      [d.android.adaptiveIcon.monochromeImage, 432, 6],
    ];
    for (const [rel, size, colourType] of want) {
      expect(header(rel), rel).toEqual({ signature: true, chunk: 'IHDR', width: size, height: size, depth: 8, colourType });
    }
    expect(d.android.adaptiveIcon.backgroundColor).toBe(LINEN);
    // Shared splash: only the launcher is re-badged.
    expect(d.plugins).toEqual(r.plugins);
  });

  it('keeps the old weave as the development themed silhouette, distinct from the swallow', () => {
    const d = dev().android.adaptiveIcon.monochromeImage;
    expect(blobId(d)).toBe(LOOM_MONO_BLOB);
    expect(readFileSync(join(ROOT, d)).equals(readFileSync(join(ROOT, adaptive.monochromeImage)))).toBe(false);
  });

  it('renders the development icon from its own private copy of the loom', () => {
    const src = 'assets/dev/icon-src.html';
    const html = readFileSync(join(ROOT, src), 'utf8');
    const imgs = [...html.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
    expect(imgs).toEqual(['./loom-foreground.png']);
    const target = resolve(ROOT, dirname(src), imgs[0]);
    expect(existsSync(target)).toBe(true);
    const rel = relative(ROOT, target).replace(/\\/g, '/');
    expect(rel).toBe('assets/dev/loom-foreground.png');
    expect(header(rel)).toEqual({ signature: true, chunk: 'IHDR', width: 512, height: 512, depth: 8, colourType: 6 });
    expect(blobId(rel)).toBe(LOOM_FOREGROUND_BLOB);
    expect(html).not.toContain('render-dev-icons');
  });
});

// The pre-S03 tab icon (b32b0e7), the woven lattice.
const OLD_FAVICON_BLOB = '9c62384294372e9a0891900587c718403f36fa9d';
// The small swallow from drawing('swallow','linen',16) in mockup.html: one
// 10-unit sweep instead of the looped cord, the wider themed cuts, no eye.
const SMALL_CORD = 'M168 78C193 144 104 120 63 154';

describe('the browser-tab swallow', () => {
  const web = app.expo as unknown as { web: { favicon: string } };

  it('draws the ink swallow with a single 10-unit blue sweep, wide cuts and no eye', () => {
    const small = markSVG({ variant: 'small', id: 't' });
    expect(small).not.toContain(OLD_WARP);
    expect(painted(small)).toContain(`<path d="${SMALL_CORD}" stroke="${THREAD}" stroke-width="10" fill="none"/>`);
    expect(small).not.toContain(CORD);
    for (const d of [BODY, NEAR_WING, FAR_WING]) expect(painted(small)).toContain(`<path d="${d}`);
    expect(colours(painted(small))).toEqual(new Set([INK, THREAD]));
    const masks = small.match(/<mask[\s\S]*?<\/mask>/g)!.join('');
    expect(masks).toContain(THEMED_CUTS);
    expect(small).not.toContain(FINE_CUTS);
    expect(small).not.toContain(FINE_FAR_CUTS);
    expect(small).not.toMatch(/<circle/);
    expect(painted(small)).not.toMatch(/<rect|clip-path/);
    expect(maskIds(small).every((id) => id.startsWith('t-'))).toBe(true);
    expect(new Set(maskRefs(small))).toEqual(new Set(maskIds(small)));
  });

  it('ships one 48 px opaque tab icon to the web app and the public site', () => {
    expect(web.web.favicon).toBe('./assets/favicon.png');
    const want = { signature: true, chunk: 'IHDR', width: 48, height: 48, depth: 8, colourType: 2 };
    expect(header('assets/favicon.png')).toEqual(want);
    expect(header('docs/favicon.png')).toEqual(want);
    expect(readFileSync(join(ROOT, 'docs/favicon.png')).equals(readFileSync(join(ROOT, 'assets/favicon.png')))).toBe(true);
    expect(blobId('assets/favicon.png')).not.toBe(OLD_FAVICON_BLOB);
    for (const page of ['docs/index.html', 'docs/what-thread-asks-you.html']) {
      const links = [...readFileSync(join(ROOT, page), 'utf8').matchAll(/<link rel="icon" href="([^"]+)"/g)].map((m) => m[1]);
      expect(links, page).toEqual(['favicon.png']);
    }
  });
});

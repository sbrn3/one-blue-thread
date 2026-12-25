import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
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

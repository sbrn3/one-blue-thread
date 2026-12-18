import { describe, expect, it } from 'vitest';
import { LIGHT_NAMES, lightAt, tokens } from '../src/ui/tokens';

// docs/plans/interface-audit S02: the illustrated edition's semantic roles and
// lighting palettes. Same pattern as test/motionTokens.test.ts: pure token
// data, no renderer. Ratios follow WCAG 2.x relative luminance.

function luminance(hex: string): number {
  const n = hex.replace('#', '');
  expect(n, `${hex} is not a 6-digit hex colour`).toMatch(/^[0-9a-f]{6}$/i);
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5; // body text
const LINE = 3; // large type, focus rings, field edges and other meaningful graphics

const c = tokens.color;

describe('edition tokens keep the original keys', () => {
  it('every original colour key is still present with its original value', () => {
    expect(c).toMatchObject({
      paper: '#F4F1E9',
      ink: '#1A1A17',
      thread: '#2E3A8C',
      warp: '#8F8779',
      madder: '#B5482F',
      dyeSoft: '#E7E9F4',
      ink60: '#5B584F',
      ink40: '#726D5C',
      ink15: '#E0DACB',
      scrim: 'rgba(26,26,23,.45)',
      markSoft: 'rgba(46,58,140,.08)',
    });
  });

  it('adds the semantic edition roles from plan.html#design', () => {
    expect(c.readerPaper).toBe('#FAF5E8');
    expect(c.initial).toBe('#B2321B');
    expect(c.reviewInk).toBe('#162E76');
    expect(c.reversed).toBe('#FFF8E8');
    expect(c.foil).toBe('#FFD489');
  });
});

describe('reading layout roles', () => {
  it('one 24 pt gutter on the shared spacing scale', () => {
    expect(tokens.reading.gutter).toBe(24);
    expect(tokens.reading.gutter).toBe(tokens.space[6]);
  });

  it('a 560 pt maximum prose width', () => {
    expect(tokens.reading.measure).toBe(560);
  });

  it('Scripture starts at 23/33 and short recall at 34', () => {
    expect(tokens.reading.scripture).toEqual({ fontSize: 23, lineHeight: 33 });
    expect(tokens.reading.recall.fontSize).toBe(34);
    expect(tokens.reading.recall.lineHeight).toBeGreaterThan(34);
  });

  it('the hanging number is mono numerals at 12 inside the gutter', () => {
    const n = tokens.reading.hangingNumber;
    expect(n.fontSize).toBe(12);
    expect(n.width + n.gap).toBeLessThanOrEqual(tokens.reading.gutter + n.gap);
  });

  it('the reading scale ascends and includes the default step', () => {
    const steps = tokens.reading.scale;
    expect(steps).toContain(tokens.reading.defaultScale);
    expect([...steps].sort((a, b) => a - b)).toEqual([...steps]);
    expect(steps[0]).toBeGreaterThan(0);
  });
});

describe('lighting', () => {
  it('names Auto then the four lights', () => {
    expect(LIGHT_NAMES).toEqual(['auto', 'dawn', 'day', 'dusk', 'night']);
    expect(Object.keys(tokens.light.palette).sort()).toEqual(['dawn', 'day', 'dusk', 'night']);
  });

  it('day is the reader paper and the original blue family', () => {
    expect(tokens.light.palette.day.paper).toBe(c.readerPaper);
    expect(tokens.light.palette.day.initial).toBe(c.initial);
  });

  it('auto maps local hours: dawn 5, day 8, dusk 17, night 20', () => {
    expect(lightAt(4)).toBe('night');
    expect(lightAt(5)).toBe('dawn');
    expect(lightAt(7)).toBe('dawn');
    expect(lightAt(8)).toBe('day');
    expect(lightAt(16)).toBe('day');
    expect(lightAt(17)).toBe('dusk');
    expect(lightAt(19)).toBe('dusk');
    expect(lightAt(20)).toBe('night');
    expect(lightAt(23)).toBe('night');
    expect(lightAt(0)).toBe('night');
  });

  it('every hour of the day resolves to a palette', () => {
    for (let h = 0; h < 24; h++) expect(tokens.light.palette[lightAt(h)], String(h)).toBeTruthy();
  });
});

// The contrast table: every text and meaningful line on the fill it actually
// sits on, including the selected, error and focus states.
type Pair = [label: string, fg: string, bg: string, min: number];

const basePairs: Pair[] = [
  ['ink on paper', c.ink, c.paper, TEXT],
  ['ink60 on paper', c.ink60, c.paper, TEXT],
  ['ink40 secondary text on paper', c.ink40, c.paper, TEXT],
  ['thread on paper', c.thread, c.paper, TEXT],
  ['madder error text on paper', c.madder, c.paper, TEXT],
  ['warp gap on paper', c.warp, c.paper, LINE],
  ['edge field border on paper', c.edge, c.paper, LINE],
  ['focus ring on paper', c.focus, c.paper, LINE],
  ['primary label on ink', c.paper, c.ink, TEXT],
  ['pressed primary label on thread', c.paper, c.thread, TEXT],
  ['selected chip label on thread', c.paper, c.thread, TEXT],
  ['selected chip edge on paper', c.thread, c.paper, LINE],
  ['chip label on ink15', c.ink, c.ink15, TEXT],
  ['thread on dyeSoft (selected row)', c.thread, c.dyeSoft, TEXT],
  ['ink on dyeSoft', c.ink, c.dyeSoft, TEXT],
  ['ink on reader paper', c.ink, c.readerPaper, TEXT],
  ['ink60 on reader paper', c.ink60, c.readerPaper, TEXT],
  ['initial (verse numbers) on reader paper', c.initial, c.readerPaper, TEXT],
  ['madder error on reader paper', c.madder, c.readerPaper, TEXT],
  ['edge on reader paper', c.edge, c.readerPaper, LINE],
  ['reversed text on review', c.reversed, c.reviewInk, TEXT],
  ['foil on review', c.foil, c.reviewInk, TEXT],
  ['review muted on review', c.reviewMuted, c.reviewInk, TEXT],
  ['foil focus ring on review', c.foil, c.reviewInk, LINE],
  ['review label on reversed button', c.reviewInk, c.reversed, TEXT],
  ['reversed text on night review', c.reversed, c.reviewNight, TEXT],
  ['foil on night review', c.foil, c.reviewNight, TEXT],
];

const lightPairs: Pair[] = Object.entries(tokens.light.palette).flatMap(([name, p]) => [
  [`${name}: ink on paper`, p.ink, p.paper, TEXT],
  [`${name}: muted on paper`, p.muted, p.paper, TEXT],
  [`${name}: accent on paper`, p.accent, p.paper, TEXT],
  [`${name}: initial on paper`, p.initial, p.paper, TEXT],
  [`${name}: mark (error, reader action) on paper`, p.mark, p.paper, TEXT],
  [`${name}: edge on paper`, p.edge, p.paper, LINE],
  [`${name}: focus on paper`, p.focus, p.paper, LINE],
  [`${name}: label on accent fill`, p.onAccent, p.accent, TEXT],
  [`${name}: accent on soft (selected)`, p.accent, p.soft, TEXT],
  [`${name}: ink on soft`, p.ink, p.soft, TEXT],
  [`${name}: muted on soft`, p.muted, p.soft, TEXT],
  // S11b: every reading-path surface now takes the palette, so each text role
  // also has to hold on the soft fill (hints, picked rows, remembered rows)
  // and a meaningful line has to hold on both grounds.
  [`${name}: initial on soft`, p.initial, p.soft, TEXT],
  [`${name}: mark on soft`, p.mark, p.soft, TEXT],
  [`${name}: edge on soft`, p.edge, p.soft, LINE],
  [`${name}: focus on soft`, p.focus, p.soft, LINE],
  [`${name}: ink on rule (an unpicked chip or quiet button)`, p.ink, p.rule, TEXT],
  [`${name}: paper label on ink (primary button)`, p.paper, p.ink, TEXT],
  [`${name}: paper label on accent (pressed primary)`, p.paper, p.accent, TEXT],
] as Pair[]);

describe('every reading light has a full palette', () => {
  // `rule` is the decorative divider (see LightPalette in tokens.ts) and is not
  // held to 3:1; anything that carries meaning draws in `edge`, tested above.
  it.each(LIGHT_NAMES.filter((n) => n !== 'auto'))('%s', (name) => {
    const p = tokens.light.palette[name as keyof typeof tokens.light.palette];
    expect(Object.keys(p).sort()).toEqual(
      ['accent', 'edge', 'focus', 'initial', 'ink', 'mark', 'muted', 'onAccent', 'paper', 'rule', 'soft'],
    );
    for (const v of Object.values(p)) expect(v).toMatch(/^#[0-9a-f]{6}$/i);
    expect(contrast(p.rule, p.paper)).toBeGreaterThan(1);
  });
});

describe('contrast table', () => {
  it.each([...basePairs, ...lightPairs])('%s', (_label, fg, bg, min) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min);
  });
});

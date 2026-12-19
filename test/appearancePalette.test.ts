import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { byPalette } from '../src/ui/readerPalette';
import { tokens } from '../src/ui/tokens';

// docs/plans/interface-audit S11b: the reading light recolours the reader and
// what it opens, and nothing else. Same walk-the-source pattern as
// test/ui-contracts.test.ts: a zone that draws text, a ground or a meaningful
// line in a fixed colour would leave dark ink on the Night page.

const ROOT = join(__dirname, '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

/** Drawn only on the reader: every colour comes from the palette. */
const READER_ONLY = [
  'src/flow/ChapterOpening.tsx',
  'src/flow/BeforeYouRead.tsx',
  'src/flow/SealZone.tsx',
  'src/flow/DismissalZone.tsx',
  'src/flow/LapseZone.tsx',
  'src/flow/ProbeZone.tsx',
  'src/flow/StudyHint.tsx',
  'src/flow/SrbaiZone.tsx',
  'src/flow/YearReviewZone.tsx',
  'src/study/VerseContextSheet.tsx',
];

/**
 * Drawn on the reader and elsewhere too (Settings, Library, onboarding): they
 * keep their fixed colours and lay the reader's palette over them only when
 * the reader provides one (src/ui/readerPalette.ts).
 */
const SHARED = [
  'src/ui/controls.tsx',
  'src/ui/Page.tsx',
  'src/ui/Contents.tsx',
  'src/ui/OverviewLink.tsx',
  'src/ui/Ornament.tsx',
  'src/ui/Cloth.tsx',
  'src/ui/BookPicker.tsx',
  'src/knot/CueEditor.tsx',
  'src/flow/WeaveZone.tsx',
  'src/study/DictionaryLibrary.tsx', // edition-fidelity F4: the search and the article open from the verse sheet too
];

const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/gi;
// Every fixed colour token except the backdrop scrim, which is no text, line or ground.
const FIXED_TOKEN =
  /tokens\.color\.(paper|readerPaper|ink|ink60|ink40|ink15|thread|warp|madder|dyeSoft|markSoft|edge|focus|initial|reviewInk|reviewNight|reviewMuted|reversed|foil)\b/g;

describe('reading-path surfaces follow the reading light', () => {
  it.each([...READER_ONLY, ...SHARED])('%s names no raw hex colour', (path) => {
    expect(read(path).match(HEX) ?? []).toEqual([]);
  });

  it.each(READER_ONLY)('%s names no fixed colour token', (path) => {
    expect(read(path).match(FIXED_TOKEN) ?? []).toEqual([]);
  });

  it.each(READER_ONLY)('%s reads the palette', (path) => {
    expect(read(path)).toMatch(/useAppearance\(\)|tokens\.light\.palette\[/);
  });

  it.each(SHARED)('%s lays the reader palette over its fixed colours', (path) => {
    expect(read(path)).toMatch(/useReaderPalette\(\)/);
  });

  it('the study sheet passes the palette to every resource it renders', () => {
    const code = read('src/study/VerseContextSheet.tsx');
    const uses = code.match(/<ResourceText\b[^>]*\/>/g) ?? [];
    expect(uses.length).toBeGreaterThan(0);
    for (const use of uses) expect(use).toContain('palette={palette}');
  });

  it('the status bar turns light for the reader under Night as well as for review', () => {
    const code = read('src/ui/EditionRoot.tsx');
    expect(code).not.toMatch(/<StatusBar style=\{nav\.review \? 'light' : 'dark'\}/);
    expect(code).toMatch(/<StatusBar style=\{review \|\| \(reading && resolved === 'night'\) \? 'light' : 'dark'\} \/>/);
    expect(code).toMatch(/<ReaderStatusBar review=\{nav\.review !== null\} reading=\{nav\.tab === 'read'\} \/>/);
  });
});

describe('only the reader provides its tone', () => {
  it('EditionRoot wraps the reader, and not the Knot beside it', () => {
    const code = read('src/ui/EditionRoot.tsx');
    const open = code.indexOf('<ReaderTone>');
    const close = code.indexOf('</ReaderTone>');
    expect(open).toBeGreaterThan(-1);
    expect(code.match(/<ReaderTone>/g)).toHaveLength(1);
    const inside = code.slice(open, close);
    expect(inside).toMatch(/<Flow\b/);
    expect(inside).not.toMatch(/<Knot\b|<MemoryTab\b|<BookShelf\b|<ChapterViewer\b/);
  });

  it('the light and type sheets, opened from the reader, stand in its tone', () => {
    const code = read('src/ui/Appearance.tsx');
    expect(code).toMatch(/export function ReaderTone/);
    for (const name of ['LightSheet', 'TypeSheet']) {
      const body = code.slice(code.indexOf(`function ${name}`));
      const sheet = body.slice(0, body.indexOf('</Sheet>'));
      expect(sheet, name).toMatch(/<Sheet[\s\S]*<ReaderTone>[\s\S]*<Page[\s\S]*tone="reader"/);
    }
  });

  it('a page on a fixed ground resets the tone for everything inside it', () => {
    const code = read('src/ui/Page.tsx');
    expect(code).toMatch(/tone === 'reader' \? page : <ReaderPalette\.Provider value=\{null\}>\{page\}<\/ReaderPalette\.Provider>/);
  });

  it.each(['src/flow/HeadnoteSheet.tsx', 'src/flow/ReportPrompt.tsx'])(
    '%s keeps its fixed paper, so it resets the tone',
    (path) => {
      expect(read(path)).toMatch(/<ReaderPalette\.Provider value=\{null\}>/);
    },
  );

  it('an overlay is built once per palette, and is absent off the reader', () => {
    let built = 0;
    const tone = byPalette((p) => {
      built += 1;
      return { color: p.ink };
    });
    expect(tone(null)).toBeNull();
    const night = tone(tokens.light.palette.night);
    expect(night).toEqual({ color: tokens.light.palette.night.ink });
    expect(tone(tokens.light.palette.night)).toBe(night);
    expect(tone(tokens.light.palette.day)).toEqual({ color: tokens.light.palette.day.ink });
    expect(built).toBe(2);
  });
});

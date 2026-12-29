import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { byPalette } from '../src/ui/readerPalette';
import { tokens } from '../src/ui/tokens';

// docs/plans/edition-fidelity F6 (Night everywhere): the reading light
// recolours the whole shell — Read, Memory, Library, Settings, tab bar and
// sheets — while review keeps its own reviewGround and onboarding (outside
// <Appearance>) keeps fixed paper. Same walk-the-source pattern as
// test/ui-contracts.test.ts: a zone that draws text, a ground or a meaningful
// line in a fixed colour would leave dark ink on the Night page.

const ROOT = join(__dirname, '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

/** Drawn only on the reader: every colour comes from the palette. */
const READER_ONLY = [
  'src/read/ChapterOpening.tsx',
  'src/read/SealZone.tsx',
  'src/read/DismissalZone.tsx',
  'src/read/StudyHint.tsx',
  'src/study/VerseContextSheet.tsx',
  'src/ui/ReadingOptions.tsx', // study-notes S03: Reading options, docked over the reader
  'src/ui/WhatsNewPopup.tsx', // whats-new-popup S01: the card after an update, in the reading light (scrim aside)
];

/**
 * Drawn under `<ReaderTone>` across tabs, Settings, Library, Memory and sheets
 * (and also safe outside `<Appearance>` such as onboarding): they keep their
 * fixed colours and lay the active light's palette over them when one is
 * provided (src/ui/readerPalette.ts).
 */
const SHARED = [
  'src/ui/controls.tsx',
  'src/ui/Page.tsx',
  'src/ui/ThreadTabs.tsx',
  'src/ui/Contents.tsx',
  'src/ui/OverviewLink.tsx',
  'src/ui/Ornament.tsx',
  'src/ui/BookPicker.tsx',
  'src/ui/FeedbackState.tsx',
  'src/ui/HeadnoteEditor.tsx',
  'src/ui/KeyGuide.tsx',
  'src/ui/UnravelRing.tsx',
  'src/ui/SwitchRow.tsx', // small-bugs S01: moved from ReminderSection; also the Backup encryption row
  'src/brand/BrandOrigin.tsx',
  'src/read/HeadnoteSheet.tsx',
  'src/library/Library.tsx',
  'src/library/BookShelf.tsx',
  'src/library/ReadingHistory.tsx',
  'src/settings/Settings.tsx',
  'src/settings/SettingsPages.tsx',
  'src/settings/BackupSection.tsx',
  'src/library/BookContents.tsx',
  'src/library/ChapterViewer.tsx',
  'src/library/MakeReadingAction.tsx', // change-book S01: lifted from ChapterViewer; also on a book's page
  'src/settings/DiagnosticsSection.tsx',
  'src/memory/MemoryModal.tsx',
  'src/memory/PassagePicker.tsx',
  'src/settings/ReminderSection.tsx',
  'src/settings/ResetSection.tsx',
  'src/settings/SittingLengthSection.tsx',
  'src/settings/TranslationSection.tsx',
  'src/settings/WhatsNewHistory.tsx',
  'src/prayer/Pray.tsx', // prayer-list S03: the Pray tab follows the reading light
  'src/prayer/PrayerForm.tsx', // prayer-list S04: the prayer point form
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

  it('the status bar turns light under Night across every tab as well as for review', () => {
    const code = read('src/ui/EditionRoot.tsx');
    expect(code).not.toMatch(/<StatusBar style=\{nav\.review \? 'light' : 'dark'\}/);
    expect(code).toMatch(/<StatusBar style=\{review \|\| resolved === 'night' \? 'light' : 'dark'\} \/>/);
    expect(code).toMatch(/<ReaderStatusBar review=\{nav\.review !== null\} reading=\{nav\.tab === 'read'\} \/>/);
  });
});

describe('the whole shell shares the reading light (edition-fidelity F6)', () => {
  it('EditionRoot wraps the entire shell (Read, Settings, MemoryTab, Library, ThreadTabs) in ReaderTone', () => {
    const code = read('src/ui/EditionRoot.tsx');
    const open = code.indexOf('<ReaderTone>');
    const close = code.indexOf('</ReaderTone>');
    expect(open).toBeGreaterThan(-1);
    expect(code.match(/<ReaderTone>/g)).toHaveLength(1);
    const shellIdx = code.indexOf('<EditionShell');
    expect(shellIdx).toBeGreaterThan(open);
    expect(shellIdx).toBeLessThan(close);
    for (const part of ['<Read ', '<Settings', '<MemoryTab', '<Library', '<ThreadTabs']) {
      expect(code, part).toContain(part);
    }
  });

  it('Reading options stands in the active tone (study-notes S03)', () => {
    expect(read('src/ui/Appearance.tsx')).toMatch(/export function ReaderTone/);
    const options = read('src/ui/ReadingOptions.tsx');
    expect(options).toMatch(/const a = useAppearance\(\);\r?\n\s*const p = a\.palette;/);
    expect(options).toMatch(/sheet: \{ backgroundColor: p\.paper, borderColor: p\.accent \}/);
    expect(options).toMatch(/selected: \{ backgroundColor: p\.accent \}/);
    expect(options).toMatch(/onAccent: \{ color: p\.onAccent \}/);
    // Drawn by the SheetHost inside the shell's one ReaderTone, so its SwitchRows take the light too.
    const root = read('src/ui/EditionRoot.tsx');
    expect(root.indexOf('<ReadingOptions />')).toBeGreaterThan(root.indexOf('<ReaderTone>'));
    expect(root.indexOf('<ReadingOptions />')).toBeLessThan(root.indexOf('</ReaderTone>'));
  });

  it('only the review ground resets the tone; paper and reader pages follow the active light', () => {
    const code = read('src/ui/Page.tsx');
    expect(code).toMatch(/tone === 'review' \? <ReaderPalette\.Provider value=\{null\}>\{page\}<\/ReaderPalette\.Provider> : page/);
  });

  it('HeadnoteSheet follows the active light instead of resetting the tone', () => {
    const code = read('src/read/HeadnoteSheet.tsx');
    expect(code).not.toMatch(/<ReaderPalette\.Provider value=\{null\}>/);
    expect(code).toMatch(/useReaderPalette\(\)/);
  });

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

describe('reading-light contrast (library-contrast, #91)', () => {
  // WCAG 2 relative luminance, written out so no colour library is needed.
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const luminance = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  for (const [light, p] of Object.entries(tokens.light.palette)) {
    for (const role of ['ink', 'muted', 'accent', 'initial', 'mark'] as const) {
      it(`${light}: ${role} reaches 4.5:1 on its own paper`, () => {
        expect(contrast(p[role], p.paper)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

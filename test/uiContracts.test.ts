import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SETTINGS_PAGES } from '../src/state/navigation';

// docs/plans/app-quality-foundations, Slice 7 — the cross-cutting
// accessibility/visual invariant gate. Same walk-the-source pattern as
// test/boundaries.test.ts: the invariant is what matters, not the tool.

const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

function codeOf(file: string): string {
  return readFileSync(file, 'utf8');
}

function toRepoPath(file: string): string {
  return relative(ROOT, file).split(sep).join('/');
}

/**
 * The independently produced interaction allowlist: every source file with
 * a raw `<Pressable>`, `<Switch>`, or `<TextInput>` as of the
 * app-quality-foundations accessibility sweep (Slices 2-7). Each one was
 * reviewed and either meets the 44pt floor directly (`tokens.control.
 * minTarget`, or an explicit 44/48 literal) or carries a documented
 * alternate-route exception in a code comment at the call site (see
 * ScriptureZone.tsx's inline term, ResourceText.tsx's inline link).
 *
 * A new raw interactive element in a file NOT on this list fails the test
 * below — that failure IS the accessibility review checkpoint. Add the
 * file here only after checking it meets the floor or documenting why not.
 */
const INTERACTIVE_CALLER_ALLOWLIST = new Set<string>([
  'src/errors/ErrorBoundary.tsx',
  'src/read/DismissalZone.tsx',
  'src/read/HeadnoteSheet.tsx', // Close and Discard at tokens.control.minTarget; the backdrop tap fills the scrim (S12)
  'src/read/ScriptureZone.tsx',
  'src/read/SealZone.tsx',
  'src/read/StudyHint.tsx',
  'src/settings/BackupSection.tsx',
  'src/library/BookContents.tsx', // Back sits at tokens.control.minTarget
  'src/library/ChapterViewer.tsx',
  'src/settings/Settings.tsx',
  'src/memory/MemoryModal.tsx',
  'src/memory/PassagePicker.tsx',
  'src/settings/TranslationSection.tsx',
  // interface-audit S04: each cover, and the separate resume link, sits at tokens.control.minTarget.
  'src/library/BookShelf.tsx',
  // interface-audit S13: each tab and chapter cell sits at tokens.control.minTarget.
  'src/library/Library.tsx',
  // interface-audit S17 (moved from the Settings history sheet): book headers at tokens.control.minTarget, rows 48pt tall.
  'src/library/ReadingHistory.tsx',
  // edition-fidelity F3: the starting-chapter select is 48pt tall and each chapter row 52pt.
  'src/onboarding/screens/BooksScreen.tsx',
  // interface-audit S04: the four grade buttons are two-line and sit at tokens.control.minTarget or more.
  'src/memory/ReviewCard.tsx',
  'src/study/DictionaryLibrary.tsx',
  'src/study/VerseContextSheet.tsx', // S12: actions and rows 48pt tall; Back, Close, Undo and Remove at tokens.control.minTarget
  'src/ui/BookPicker.tsx',
  'src/ui/Contents.tsx', // each row is 48pt tall (minHeight 48)
  'src/ui/HeadnoteEditor.tsx', // links and Delete at tokens.control.minTarget; the field is multi-line
  'src/ui/KeyGuide.tsx', // the signup link sits at tokens.control.minTarget
  'src/ui/OverviewLink.tsx', // each part link sits at tokens.control.minTarget
  'src/ui/ReadingOptions.tsx', // study-notes S03: each size and light segment is a radio, 52pt tall (minHeight 52)
  'src/ui/SwitchRow.tsx', // the whole row is the switch's press target, at least tokens.control.minTarget tall (memory-reminders D34; small-bugs S01)
  'src/ui/ThreadTabs.tsx', // interface-audit S04: each tab is taller than tokens.control.minTarget
  'src/ui/WhatsNewPopup.tsx', // whats-new-popup S01: the backdrop tap fills the scrim; Close is an ActionButton
  'src/ui/controls.tsx',
]);

const RAW_INTERACTIVE = /<Pressable[\s>]|<Switch[\s>]|<TextInput[\s>]/;

function filesWithRawInteractiveElements(): Set<string> {
  const found = new Set<string>();
  for (const f of walk(SRC)) {
    if (RAW_INTERACTIVE.test(codeOf(f))) found.add(toRepoPath(f));
  }
  return found;
}

describe('ui-contracts (docs/plans/app-quality-foundations, Slice 7)', () => {
  it('no legacy hard-coded #fff or the old electric-blue mark tint remain outside tokens.ts', () => {
    for (const f of walk(SRC)) {
      if (toRepoPath(f) === 'src/ui/tokens.ts') continue;
      const code = codeOf(f);
      expect(code, `${toRepoPath(f)} has a raw #fff/#ffffff literal — use tokens.color.paper`).not.toMatch(/#(fff|ffffff)\b/i);
      expect(
        code,
        `${toRepoPath(f)} has the legacy rgba(31,63,255,*) mark tint — use tokens.color.markSoft`,
      ).not.toMatch(/rgba\(\s*31\s*,\s*63\s*,\s*255\s*,/i);
    }
  });

  it('every raw Pressable/Switch/TextInput caller is on the reviewed allowlist', () => {
    for (const f of filesWithRawInteractiveElements()) {
      expect(
        INTERACTIVE_CALLER_ALLOWLIST.has(f),
        `${f} has a raw Pressable/Switch/TextInput not on the reviewed allowlist — audit it and add it deliberately`,
      ).toBe(true);
    }
  });

  it('the allowlist carries no stale entries — every listed file still exists and still has a raw interactive element', () => {
    const found = filesWithRawInteractiveElements();
    for (const f of INTERACTIVE_CALLER_ALLOWLIST) {
      expect(found.has(f), `${f} is allowlisted but no longer has a raw interactive element — remove it`).toBe(true);
    }
  });

  it('every allowlisted file sources its sizing from the shared design tokens, not disconnected magic numbers', () => {
    for (const f of INTERACTIVE_CALLER_ALLOWLIST) {
      const code = codeOf(join(ROOT, f));
      expect(code, `${f} does not import the shared tokens module`).toMatch(/from ['"][.\w/]*\/tokens['"]/);
    }
  });

  // Slice 1's gap, unresolved: no reviewed OTF font assets exist in this
  // environment, so there is nothing under assets/fonts to assert against
  // yet. Tracked here rather than faked as a passing (vacuous) check.
  it.todo('bundled OTF font assets exist for every tokens.font family (blocked on Slice 1s flagged font gap)');

  // docs/plans/knot-declutter — HistoryModal and ChapterViewer used to render
  // as siblings AFTER the knot's own </Modal>, i.e. a second <Modal> opened
  // from inside an already-open one. React Native never presents that second
  // modal, so "Reading history" and chapter rows silently did nothing. This
  // is a source-walking approximation of "no modal-opening child renders
  // outside its parent's own modal tree", not a render test — the suite has
  // no component renderer (AGENTS.md) to prove presentation directly.
  //
  // ui/Sheet.tsx is a <Modal> too (reading-screen-and-motion S04), so a <Sheet>
  // counts exactly as a <Modal> does here.
  const OPENS_A_MODAL = /<(Modal|Sheet)[\s>]/;
  const lastModalClose = (code: string) => Math.max(code.lastIndexOf('</Modal>'), code.lastIndexOf('</Sheet>'));

  /** Each exported function's own source, up to the next top-level declaration. */
  function exportedFunctions(code: string): { name: string; body: string }[] {
    const out: { name: string; body: string }[] = [];
    const starts = [...code.matchAll(/^export function (\w+)/gm)];
    for (const m of starts) {
      const rest = code.slice((m.index ?? 0) + 1);
      const end = rest.search(/\n(?:export |function |const |interface |type )/);
      out.push({ name: m[1], body: end === -1 ? rest : rest.slice(0, end) });
    }
    return out;
  }

  // interface-audit S13: a file can export a page and the sheet that hosts
  // it (ChapterPage and ChapterViewer), so a component counts only when its
  // own body opens the modal.
  function componentsThatRenderAModal(): Set<string> {
    const names = new Set<string>();
    for (const f of walk(SRC)) {
      for (const { name, body } of exportedFunctions(codeOf(f))) if (OPENS_A_MODAL.test(body)) names.add(name);
    }
    return names;
  }

  it('sanity: at least one component rendering a <Modal> is discoverable, ChapterViewer and DictionaryLibrary included', () => {
    // Guards the invariant below against silently matching nothing — a
    // regex that finds no modal-rendering components would make the next
    // test vacuously pass no matter what Settings.tsx does.
    const names = componentsThatRenderAModal();
    expect(names.has('Settings')).toBe(true);
    expect(names.has('ChapterViewer')).toBe(true);
    expect(names.has('DictionaryLibrary')).toBe(true);
    // The pages they host are not modals, so a page stack can hold them.
    for (const page of ['ChapterPage', 'ReadingHistory', 'BookReadings', 'BookContents', 'DictionarySearch', 'DictionaryArticle', 'Library']) {
      expect(names.has(page), page).toBe(false);
    }
  });

  it('pages sit inside their host: the study library keeps one stack in one Modal, and reading history is a Library page', () => {
    const inside = (code: string, open: string, close: string, child: string) => {
      const a = code.indexOf(open);
      const b = code.lastIndexOf(close);
      const c = code.indexOf(child, a);
      return a > -1 && c > a && c < b;
    };
    const dictionary = codeOf(join(SRC, 'study', 'DictionaryLibrary.tsx'));
    expect(dictionary.match(/<Sheet[\s>]/g)).toHaveLength(1);
    for (const child of ['<DictionarySearch', '<DictionaryArticle', '<BookIntroductions', '<StudySources']) {
      expect(inside(dictionary, '<Sheet', '</Sheet>', child), child).toBe(true);
    }
    const viewer = codeOf(join(SRC, 'library', 'ChapterViewer.tsx'));
    expect(inside(viewer, '<Sheet', '</Sheet>', '<ChapterPage')).toBe(true);
    // The Library opens no modal at all: every page is a frame in its stack.
    const library = codeOf(join(SRC, 'library', 'Library.tsx'));
    expect(library).not.toMatch(OPENS_A_MODAL);
    for (const page of ['<ReadingHistory', '<BookReadings', '<ChapterPage']) expect(library, page).toContain(page);
    expect(codeOf(join(SRC, 'library', 'ReadingHistory.tsx'))).not.toMatch(OPENS_A_MODAL);
  });

  // docs/plans/knot-opener-icon — source-walking guards (no component renderer).
  it('the knot promotes nothing and its opener has no "Knot" word label', () => {
    const knot = codeOf(join(SRC, 'settings', 'Settings.tsx'));
    const more = codeOf(join(SRC, 'settings', 'SettingsPages.tsx'));
    const promotion = /setPromoted|\bpromoted\s*(===|!==|=|:)/;
    expect(knot).not.toMatch(promotion);
    expect(more).not.toMatch(promotion);
    expect(knot).not.toMatch(/>\s*Knot\s*</);
    expect(codeOf(join(SRC, 'ui', 'LineIcon.tsx'))).toMatch(/react-native-svg/);
  });

  it('backup state never drives the knot attention signals', () => {
    const knot = codeOf(join(SRC, 'settings', 'Settings.tsx'));
    const more = codeOf(join(SRC, 'settings', 'SettingsPages.tsx'));
    expect(knot).not.toMatch(/snapshotAttentionNeeded|externalAttentionNeeded/);
    expect(more).not.toMatch(/snapshotAttentionNeeded|externalAttentionNeeded/);
  });

  it("the knot's modal contents sit in a GestureHandlerRootView (Android modals are a separate window; ResetSection's long-press needs it)", () => {
    const knot = codeOf(join(SRC, 'settings', 'Settings.tsx'));
    expect(knot).toMatch(/<GestureHandlerRootView/);
    expect(knot.indexOf('<GestureHandlerRootView')).toBeGreaterThan(knot.indexOf('<Modal'));
  });

  it('no component renders a modal-opening child after its own last </Modal>', () => {
    const modalComponents = componentsThatRenderAModal();
    for (const f of walk(SRC)) {
      const code = codeOf(f);
      const lastClose = lastModalClose(code);
      if (lastClose === -1) continue;
      const after = code.slice(lastClose + '</Modal>'.length);
      for (const name of modalComponents) {
        const opensAfter = new RegExp(`<${name}[\\s/>]`).test(after);
        expect(
          opensAfter,
          `${toRepoPath(f)} renders <${name}> (which opens its own <Modal>) after this file's own last </Modal> — ` +
            `that stacks a second modal on top of an already-open one and React Native will not present it. ` +
            `Move <${name}> inside the open modal's own tree.`,
        ).toBe(false);
      }
    }
  });
});

// docs/plans/interface-audit S02 — the shared page and controls. Source-walking
// approximations (the suite has no renderer, AGENTS.md); the device checks the
// plan names are recorded as gaps instead.
describe('edition primitives (interface-audit S02)', () => {
  const ui = (name: string) => codeOf(join(SRC, 'ui', name));
  const PRIMITIVES = ['Page.tsx', 'controls.tsx', 'Sheet.tsx', 'FeedbackState.tsx'];

  it('the shared primitives carry no colour literals; every colour comes from tokens', () => {
    for (const name of PRIMITIVES) {
      const code = ui(name);
      expect(code, `${name} has a hex colour literal`).not.toMatch(/['"]#[0-9a-f]{3,8}['"]/i);
      expect(code, `${name} has an rgba literal`).not.toMatch(/rgba?\(/i);
    }
  });

  it('Page exports Page, PageHeader and ActionBar and is the one safe-area owner', () => {
    const page = ui('Page.tsx');
    for (const name of ['Page', 'PageHeader', 'ActionBar']) expect(page).toMatch(new RegExp(`export function ${name}\\b`));
    expect(page.match(/useSafeAreaInsets\(\)/g)).toHaveLength(1);
  });

  it('Page avoids the keyboard and keeps its fixed controls outside the scrolling body', () => {
    const page = ui('Page.tsx');
    expect(page).toMatch(/<KeyboardAvoidingView/);
    expect(page).toMatch(/<ScrollView/);
    expect(page).toMatch(/maxWidth: tokens\.reading\.measure/);
    const scrollClose = page.indexOf('</ScrollView>');
    const footer = page.indexOf('{footer}');
    expect(scrollClose).toBeGreaterThan(-1);
    expect(footer, 'the footer renders after the scroll body closes').toBeGreaterThan(scrollClose);
  });

  it('the page header is an accessible header with a labelled Back target and a focus ref', () => {
    const page = ui('Page.tsx');
    expect(page).toMatch(/accessibilityRole="header"/);
    expect(page).toMatch(/backLabel = 'Back'/);
    expect(page).toMatch(/export function focusOn\b/);
    expect(page).toMatch(/export function useFocusReturn\b/);
  });

  it('controls grow with their text: no clipped labels and no fixed heights', () => {
    const controls = ui('controls.tsx');
    expect(controls).not.toMatch(/numberOfLines/);
    expect(controls).not.toMatch(/\bheight:\s*\d/);
  });

  it('buttons and chips are small-radius rectangles, not pills (edition-fidelity F2)', () => {
    const controls = ui('controls.tsx').split('StyleSheet.create(')[1] ?? '';
    const block = (name: string) => controls.match(new RegExp(`\\n  ${name}: \\{[^}]*\\}`))?.[0] ?? '';
    expect(block('actionBase')).toMatch(/borderRadius: tokens\.radius\.control/);
    expect(block('chip')).toMatch(/borderRadius: tokens\.radius\.control/);
    expect(ui('LineIcon.tsx')).toMatch(/LINE_STROKE = 1\.65/);
  });

  it('every pressable control keeps the 44 pt floor and shows focus', () => {
    const controls = ui('controls.tsx');
    const pressables = controls.match(/<Pressable[\s>]/g) ?? [];
    // ActionButton, ChoiceChip, IconButton, RuledRow.
    expect(pressables.length).toBeGreaterThanOrEqual(4);
    expect((controls.match(/minHeight: tokens\.control\.minTarget/g) ?? []).length).toBeGreaterThanOrEqual(pressables.length);
    expect((controls.match(/onFocus=\{ring\.onFocus\}/g) ?? []).length).toBe(pressables.length);
    expect(controls).toMatch(/outlineColor: tokens\.color\.focus/);
  });

  it('controls supply a ruled row and a labelled field, and selection or error is never colour alone', () => {
    const controls = ui('controls.tsx');
    expect(controls).toMatch(/export function RuledRow\b/);
    expect(controls).toMatch(/export function LabelledField\b/);
    // Selected chips draw a check mark, errors are written out, busy shows a spinner.
    expect(controls).toMatch(/selected && <Check/);
    expect(controls).toMatch(/\{error \? <Text/);
    expect(controls).toMatch(/busy \? <ActivityIndicator/);
  });

  it('Sheet ignores hardware Back while it is falling away, owns a gesture root and hides the background', () => {
    const sheet = ui('Sheet.tsx');
    expect(sheet).toMatch(/if \(!visible\) return;/);
    expect(sheet).toMatch(/<GestureHandlerRootView/);
    expect(sheet.indexOf('<GestureHandlerRootView')).toBeGreaterThan(sheet.indexOf('<Modal'));
    expect(sheet).toMatch(/accessibilityViewIsModal/);
    expect(sheet.match(/<Modal[\s>]/g)).toHaveLength(1);
  });

  it('Sheet moves focus in on show and back to the opener once it has gone', () => {
    const sheet = ui('Sheet.tsx');
    expect(sheet).toMatch(/initialFocusRef/);
    expect(sheet).toMatch(/returnFocusRef/);
    expect(sheet).toMatch(/focusOn\(/);
  });

  it('FeedbackState covers pending, empty and error, announces the outcome and keeps context', () => {
    const fb = ui('FeedbackState.tsx');
    expect(fb).toMatch(/export function FeedbackState\b/);
    expect(fb).toMatch(/export function ErrorState\b/);
    expect(fb).toMatch(/'pending' \| 'empty' \| 'error'/);
    expect(fb).toMatch(/announceForAccessibility/);
    // Announced once per new outcome, not again on every render.
    expect(fb).toMatch(/\[kind, title, message\]\)/);
    expect(fb).toMatch(/\{children\}/);
    expect(fb, 'retry reuses ActionButton, not a raw Pressable').not.toMatch(RAW_INTERACTIVE);
  });

  it('the local reduce-motion preference defaults to off and combines with the OS setting', () => {
    const motion = ui('motion.ts');
    expect(motion).toMatch(/createContext\(false\)/);
    expect(motion).toMatch(/export const MotionPreference\b/);
    expect(motion).toMatch(/const reduced = osReduced \|\| localReduced;/);
    // Under reduction an animation is replaced by its final pose, not a 0 ms tween.
    expect(motion).toMatch(/reduced \? target : withTiming/);
  });
});

// docs/plans/recall-cloze-ladder — the recall cards and the narrowed probe.
describe('recall cloze ladder contracts', () => {
  const flow = (name: string) => codeOf(join(SRC, 'read', name));
  const fnBodyOf = (code: string, name: string) => {
    const start = code.indexOf(`function ${name}(`);
    expect(start, `function ${name} not found`).toBeGreaterThan(-1);
    const rest = code.slice(start + 1);
    const end = rest.search(/\n(?:export |function |const |interface |type )/);
    return end === -1 ? rest : rest.slice(0, end);
  };

  // interface-audit S10: Memory is a tab, not a modal. MemoryHome and every
  // screen inside it open no modal; the edition's one contextual host sits in
  // EditionRoot, above the routes; and the retired entry leaves no allowlist trace.
  it('no modal inside MemoryHome, one host above the routes, and no stale allowlist entries', () => {
    expect(flow('../memory/MemoryModal.tsx')).not.toMatch(/<(Modal|Sheet)[\s>]/);
    const root = codeOf(join(SRC, 'ui', 'EditionRoot.tsx'));
    expect(root).not.toMatch(/<(Modal|Sheet)[\s>]/);
    // S13: a recorded chapter is a Library page now, never a sheet over the routes.
    expect(root).not.toMatch(/<ChapterViewer[\s>]/);
    const lastPane = root.lastIndexOf('{...themedPane(');
    expect(lastPane).toBeGreaterThan(-1);
    expect(root.indexOf("{...themedPane('library')}")).toBe(lastPane);
    expect(root.indexOf('<Library')).toBeGreaterThan(lastPane);
    expect(root.indexOf('<Library')).toBeLessThan(root.indexOf('<ThreadTabs'));
    expect(() => statSync(join(SRC, 'knot', 'MemoryStrip.tsx'))).toThrow();
    for (const f of INTERACTIVE_CALLER_ALLOWLIST) expect(() => statSync(join(ROOT, f)), `${f} is gone`).not.toThrow();
    const knot = codeOf(join(SRC, 'settings', 'Settings.tsx'));
    expect(knot).not.toMatch(/MemoryModal|MemoryStrip|MemoryTab|memoryOpen/);
  });

  it('PassagePicker is a screen inside the memory library, never its own Modal', () => {
    expect(flow('../memory/PassagePicker.tsx')).not.toMatch(/<(Modal|Sheet)\b/);
  });

  it('ReviewSession is one focused question over the review store, drawn by ReviewCard', () => {
    const src = flow('../memory/ReviewSession.tsx');
    expect(src).toMatch(/reviewFaces\(/);
    expect(src).toMatch(/<ReviewCard\b/);
    expect(src).toMatch(/resolveRange\(/);
    expect(src).not.toMatch(/passages\.map|remaining\.map|\bpassages\b/);
    expect(src).not.toMatch(RAW_INTERACTIVE);
  });

  it('the cloze faces keep the hint ladder and their fallback labels, and hide the answer', () => {
    const memory = codeOf(join(SRC, 'memory', 'memory.ts'));
    const card = codeOf(join(SRC, 'memory', 'ReviewCard.tsx'));
    expect(memory).toContain("from './cloze'");
    expect(memory).toMatch(/presentation\.hint === 'stub' \? \{ stub: t\.stub \} : \{ blank: true \}/);
    // A stub carries only its first letter; a blank nothing. The label says so.
    expect(card).toMatch(/\| \{ readonly stub: string \}/);
    expect(card).toContain('blank, starts with');
    expect(fnBodyOf(card, 'promptLabel')).toMatch(/'blank'/);
  });

  it('only the review store grades: each rate call comes from a press, and no timer ever reveals or grades', () => {
    const src = flow('../memory/ReviewSession.tsx');
    // The queue reviewer and the early review: one press handler each.
    expect(src.match(/store\.rate\(/g)).toHaveLength(2);
    expect(src.match(/const grade = useCallback\(\s*async \(rating: ReviewRating\) => \{[^}]*store\.rate\(/g)).toHaveLength(2);
    // Every early call carries the explicit intent.
    expect(src).toMatch(/store\.rate\(target\.token, rating, \{ early: true, shown \}\)/);
    expect(src).toMatch(/store\.preview\(target\.token, \{ early: true \}\)/);
    for (const m of src.matchAll(/set(?:Timeout|Interval)\(([^;]*)/g)) {
      expect(m[1], 'a timer touches a card').not.toMatch(/rate|reveal|grade|present/);
    }
  });

  it('there is one grader: no caller of Memory.grade or Memory.due remains in src', () => {
    for (const f of walk(SRC)) {
      const path = toRepoPath(f);
      if (path === 'src/memory/memory.ts') continue;
      expect(codeOf(f), path).not.toMatch(/\bmemory\.(grade|due)\(|\.due\(today\)|\.grade\(id, g/);
    }
    const flowSrc = flow('Read.tsx');
    expect(flowSrc).not.toMatch(/<ReviewSession|recall_shown_today|handleGradeRecall/);
    const memory = codeOf(join(SRC, 'memory', 'memory.ts'));
    expect(memory).toMatch(/if \(this\.activated\(\)\) throw new Error\('memory: the Leitner grader is retired/);
  });

  it('nothing in /src/memory uses Math.random (the hidden words are seeded)', () => {
    for (const f of walk(join(SRC, 'memory'))) {
      expect(codeOf(f), toRepoPath(f)).not.toContain('Math.random');
    }
  });
});

// docs/plans/interface-audit S04 — the three real screens, tried together in
// a synthetic dev harness. Source-walking approximations (no renderer,
// AGENTS.md); the device comparison is recorded as a gap instead.
describe('edition checkpoint (interface-audit S04)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));
  /** The source of one top-level function, up to the next top-level declaration. */
  const fnBody = (code: string, name: string) => {
    const start = code.indexOf(`function ${name}(`);
    expect(start, `function ${name} not found`).toBeGreaterThan(-1);
    const rest = code.slice(start + 1);
    const end = rest.search(/\n(?:export |function |const |interface |type )/);
    return end === -1 ? rest : rest.slice(0, end);
  };

  it('ThreadTabs labels Read, Memory, Pray and Library as tabs with a passed handler and an accurate or absent badge', () => {
    const tabs = read('src/ui/ThreadTabs.tsx');
    expect(tabs).toMatch(/export function ThreadTabs\b/);
    for (const label of ["'Read'", "'Memory'", "'Pray'", "'Library'"]) expect(tabs).toContain(label);
    expect(tabs).toMatch(/accessibilityRole="tablist"/);
    expect(tabs).toMatch(/accessibilityRole="tab"/);
    expect(tabs).toMatch(/accessibilityState=\{\{ selected/);
    expect(tabs).toMatch(/onSelect\(/);
    // The badge is drawn only for a real count, and the label says it in words.
    expect(tabs).toMatch(/dueCount > 0/);
    expect(tabs).toMatch(/cards? due/);
    expect(tabs).toMatch(/minHeight: tokens\.control\.minTarget/);
    // small-bugs S04: the label's one line shrinks to fit (adjustsFontSizeToFit), so nothing is clipped.
    expect(tabs.match(/numberOfLines/g)).toHaveLength(1);
    expect(tabs).toMatch(/numberOfLines=\{1\}\r?\n\s*adjustsFontSizeToFit/);
  });

  it('ChapterOpening takes all behaviour as props, never clips a long name and keeps its art optional', () => {
    const opening = read('src/read/ChapterOpening.tsx');
    expect(opening).toMatch(/export function ChapterOpening\b/);
    for (const prop of ['onLight', 'onTranslation', 'onChapters', 'onTextSize', 'onSettings']) expect(opening).toContain(prop);
    expect(opening).not.toMatch(/numberOfLines|adjustsFontSizeToFit/);
    expect(opening).toMatch(/reference \? <Engraving/);
    // Read's header box takes its book's own shape (James and Ecclesiastes 760:292), and no caller fixes its height.
    expect(read('src/ui/art/Engraving.tsx')).toMatch(/backgroundColor: ground, aspectRatio: headerAspect\(book\) \}, style\]/);
    for (const f of ['src/read/ChapterOpening.tsx', 'src/read/ArrivalZone.tsx']) expect(read(f), f).not.toMatch(/aspectRatio|LANDSCAPE_ASPECT/);
    expect(opening).toMatch(/accessibilityRole="header"/);
    // Its actions reuse the shared controls; no raw recogniser of its own.
    expect(opening).not.toMatch(RAW_INTERACTIVE);
  });

  it('ReviewCard: the front cannot carry the answer, not even in accessibility text', () => {
    const card = read('src/memory/ReviewCard.tsx');
    // A blank holds no text at all, so no caller can put the answer in it.
    expect(card).toMatch(/\| \{ readonly blank: true \}/);
    expect(card).toMatch(/side: 'front'; prompt: readonly PromptPart\[\]/);
    const front = fnBody(card, 'FrontText');
    expect(front).not.toMatch(/answer|waits|back/i);
    expect(front).toMatch(/accessibilityLabel=\{promptLabel\(/);
    expect(fnBody(card, 'promptLabel')).toMatch(/'blank'/);
  });

  it('ReviewCard: reveal and grading are distinct press identities that fire on release only', () => {
    const card = read('src/memory/ReviewCard.tsx');
    expect(card).toMatch(/key="reveal"/);
    expect(card).toMatch(/key=\{`grade-\$\{rating\}`\}/);
    // Nothing acts on touch-down or a hold, so the press that reveals cannot also grade.
    expect(card).not.toMatch(/onPressIn|onPressOut|onLongPress/);
    expect(card).toMatch(/variant="reversed"/);
    expect(card).toMatch(/<RecallMark/);
    // Ratings reflow to two rows at large text.
    expect(card).toMatch(/fontScale/);
    expect(card).not.toMatch(/ThreadTabs/);
    // Pending and error are controlled: grading is disabled while pending and an error is written out.
    expect(card).toMatch(/disabled=\{pending\}/);
    expect(card).toMatch(/accessibilityRole="alert"/);
  });

  it('BookShelf is a windowed responsive shelf with a list alternative and a separate resume target', () => {
    const shelf = read('src/library/BookShelf.tsx');
    expect(shelf).toMatch(/export function BookShelf\b/);
    expect(shelf).toMatch(/<FlatList/);
    expect(shelf).toMatch(/numColumns=\{columns\}/);
    expect(shelf).toMatch(/initialNumToRender/);
    expect(shelf).toMatch(/<BookCover/);
    expect(shelf).toMatch(/<RuledRow/);
    expect(shelf).toMatch(/onResume/);
    expect(shelf).toMatch(/accessibilityLabel=\{`Resume \$\{/);
    expect(shelf).toMatch(/`Open \$\{book\.name\}/);
    expect(shelf).toMatch(/numberOfLines=\{bookTitleLines\(book\.name\)\}/);
  });

  // interface-audit S17: the S04 harness and its development flag are gone.
  it('App has one root: the real runtime, with every provider and no development harness', () => {
    const app = read('App.tsx');
    expect(app).not.toMatch(/EDITION_PROOF|EditionProof|src\/dev|require\('\.\/src/);
    expect(app).toMatch(/<ErrorBoundary>\s*<AppRuntime \/>\s*<\/ErrorBoundary>/);
    expect(app).not.toMatch(/useFonts\(/); // the faces are native (app.json), test/fonts.test.ts
    expect(app).toMatch(/<GestureHandlerRootView/);
    expect(app).toMatch(/<SafeAreaProvider/);
    expect(app).toMatch(/<ErrorBoundary>/);
    expect(existsSync(join(SRC, 'dev'))).toBe(false);
  });
});

// interface-audit S09 — both grading paths replaced by the review store.
// Source-walking approximations (no renderer, AGENTS.md).
describe('review cutover (interface-audit S09)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('Show answer reveals on a tap or a rightward drag past 28%, and a vertical or short drag cancels', () => {
    const card = read('src/memory/ReviewCard.tsx');
    expect(card).toMatch(/export const REVEAL_SHARE = 0\.28;/);
    expect(card).toMatch(/Gesture\.Pan\(\)/);
    expect(card).toMatch(/\.activeOffsetX\(12\)/);
    expect(card).toMatch(/\.failOffsetY\(\[-10, 10\]\)/);
    expect(card).toMatch(/>= REVEAL_SHARE\) runOnJS\(fire\)\(\)/);
    // The drag lives on the reveal control only, never on the ratings.
    expect(card.match(/<GestureDetector/g)).toHaveLength(1);
    expect(card.indexOf('<GestureDetector')).toBeLessThan(card.indexOf('function Counts'));
  });

  it('one face takes one action: repeats and double taps are dropped, and native actions are exposed', () => {
    const card = read('src/memory/ReviewCard.tsx');
    expect(card).toMatch(/if \(pending \|\| acted\.current === faceKey\) return;/);
    expect(card).toMatch(/onGrade=\{grade\}/);
    expect(card).toMatch(/accessibilityActions=\{pending \? \[\] : actions\}/);
    expect(card).toMatch(/announceForAccessibility\(reference\)/);
  });

  it('early review is explicit and its consequence is said first; unbury and the passphrase way out are offered', () => {
    const modal = read('src/memory/MemoryModal.tsx');
    expect(modal).toMatch(/Reviewing early counts as a real review and may set a shorter next interval/);
    expect(modal).toMatch(/<EarlyConfirm[\s\S]*onStart=\{\(\) => go\(\{ kind: 'early'/);
    expect(modal).toMatch(/store\.unbury\(target\)/);
    expect(modal).toMatch(/status\.reason === 'passphrase'/);
    expect(modal).toMatch(/Set or confirm your backup\s+passphrase in Settings/);
  });

  it('review fixes: early undo is scoped, setup states count what waits and retry on foreground', () => {
    const recall = read('src/memory/ReviewSession.tsx');
    expect(recall).toMatch(/store\.undoEarly\(saved\.receipt\)/);
    expect(recall.match(/gen !== generation\.current/g)?.length).toBeGreaterThanOrEqual(4);
    const modal = read('src/memory/MemoryModal.tsx');
    expect(modal).not.toMatch(/Go to Settings/);
    expect(modal).toMatch(/waiting\. Reviews resume once setup finishes\./);
    // S10: the getting-ready and needs-attention states live on the Memory tab itself.
    expect(modal).toMatch(/Getting Memory ready/);
    expect(modal).toMatch(/Memory isn&apos;t ready/);
    const app = read('App.tsx');
    expect(app).toMatch(/reviewsStatus\.kind !== 'failed'\) return;[\s\S]*AppState\.addEventListener/);
  });

  it('the Memory badge counts from the review queue, never the old schedule, and agrees with Memory', () => {
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/services\.reviews\.peek\(\)/);
    expect(root).toMatch(/dueBadge\(reviews\.status\.kind, /);
    expect(root).not.toMatch(/due_date/);
    // Memory's own hero counts through the same function.
    expect(read('src/memory/MemoryModal.tsx')).toMatch(/const due = dueTotal\(snapshot\.counts\)/);
  });

  it('App activates reviews after tidyMarks, without waiting on it, and binds the store once', () => {
    const app = read('App.tsx');
    const tidy = app.indexOf('services.memory.tidyMarks();');
    const move = app.indexOf('moveLaterToBookmarks(', tidy);
    const activate = app.indexOf('activateReviews();', tidy);
    expect(tidy).toBeGreaterThan(-1);
    // save-merge S01: the Later move runs right after tidyMarks, before activation.
    expect(move).toBeGreaterThan(tidy);
    expect(activate).toBeGreaterThan(move);
    expect(app).not.toMatch(/await [\w.]*activateReviews\(/);
    expect(app).toMatch(/bindReviewStore\(services\.reviews\)/);
  });

  it('Memory and its picker have no Later, and the book end offers no verses to learn', () => {
    // save-merge S04: the picker only learns; Memory shows only what is being learned.
    const picker = read('src/memory/PassagePicker.tsx');
    expect(picker).not.toMatch(/Save for later|onSaveForLater/);
    const memoryModal = read('src/memory/MemoryModal.tsx');
    expect(memoryModal).not.toMatch(/Saved for later|saveForLater|memory\.later\(|laterCount|onLater|kind: 'later'|learnRange|markCandidate/);
    const memorySrc = read('src/memory/memory.ts');
    expect(memorySrc).not.toMatch(/markCandidate|unmarkCandidate|candidatesForChapter|saveForLater|learnRange|marksPerChapter|later_marked_saves|\blater\(\)/);
    expect(memorySrc).toMatch(/tidyMarks\(\): number/);
    // save-merge S03 (owner 2026-12-25): the book-end learning offer is gone; bookmarks stay bookmarks.
    const dismissal = read('src/read/DismissalZone.tsx');
    expect(dismissal).not.toMatch(/bookEndOffer|planAdmission|candidates|onPromote|promotionMessage|Learn any of what you marked/);
    // end-of-book S03 (story 9): nor does a book's end offer Learn a passage.
    expect(dismissal).not.toMatch(/Learn a passage|onLearn/);
    const flow = read('src/read/Read.tsx');
    expect(flow).not.toMatch(/book_end_offer_done|handlePromote|summarisePromotions|memory\.candidates\(/);
    expect(read('src/memory/queue.ts')).not.toMatch(/planAdmission|AdmissionPlan/);
  });
});

// interface-audit S10 — each practice has a stable home. Source-walking
// approximations (no renderer, AGENTS.md); test/navigation.test.ts covers the reducer.
describe('stable homes (interface-audit S10)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('EditionRoot keeps every visited pane mounted, and a hidden one is offscreen, untouchable and silent', () => {
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/export function EditionRoot\b/);
    expect(root).toMatch(/useReducer\(reduceRoute, /);
    expect(root).toMatch(/importantForAccessibility: shown \? 'auto' : 'no-hide-descendants'/);
    expect(root).toMatch(/accessibilityElementsHidden: !shown/);
    expect(root).toMatch(/pointerEvents: shown \? 'auto' : 'none'/);
    // page-transitions S01: the fixed 0-or-width transform gave way to the Slide.
    // Every pane is placed by one shared position keyed by the committed tab;
    // touch and the screen reader still follow the committed tab alone.
    expect(root).not.toMatch(/translateX: shown \? 0 : width/);
    expect(root).toMatch(/usePageSlide\(nav\.tab, TAB_ORDER, /);
    expect(root).toMatch(/<SlideLayer slide=\{slide\} style=\{styles\.panes\}/);
    // seal-flow S04 recheck §3 / S05 C5: D-pad focus left Read's journal for the off-screen
    // Library (and the other tabs reached and scrolled the hidden Read passage). Android's
    // focus search skips only an INVISIBLE subtree, which on Fabric is `display: 'none'`
    // (views and scroll kept), so every tab rests as a SlideSection: laid out only while
    // shown or named by the running pair.
    for (const tab of ['read', 'memory', 'pray', 'library']) {
      expect(root).toContain(`<SlideSection slide={slide} id="${tab}" shown={laidOut('${tab}')} {...themedPane('${tab}')}>`);
      expect(root).not.toContain(`<SlidePane slide={slide} id="${tab}"`);
    }
    expect(root).toMatch(/const laidOut = \(tab: Tab\) => nav\.tab === tab \|\| \(tab === 'library' && warm && !primed\);/);
    // The warm Library is laid out for two frames before it rests display:none.
    expect(root).toMatch(/if \(frames < 2\) \{\s*frame = requestAnimationFrame\(tick\);/);
    expect(root).not.toMatch(/import \{[^}]*\bSlidePane\b[^}]*\} from '\.\/PageSlide'/);
    // seal-flow S05 (2): the offscreen Library mount and its priming wait while Read seals, slides or reveals.
    expect(root).toMatch(/if \(seen\.current\.library\) return;[^\n]*\n\s*\/\/[^\n]*\n\s*if \(readBusy\.current\?\.\(\)\) \{\s*timer = setTimeout\(check, WARM_QUIET_MS\);/);
    expect(root).toMatch(/if \(seen\.current\.library \|\| readBusy\.current\?\.\(\) \|\| warmWait\(/);
    expect(root).toMatch(/if \(readBusy\.current\?\.\(\)\) \{\s*timer = setTimeout\(tick, PRIME_RETRY_MS\);\s*return;\s*\}\s*startTransition\(\(\) => setPrimed\(true\)\);/);
    expect(root).toMatch(/busyRef=\{readBusy\}/);
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/const fn = \(\) => holdLocked\.current \|\| busyNow\.current \|\| pages\.moving\.get\(\);/);
    expect(flow).toMatch(/busyNow\.current = session\.sealing \|\| page\.attempt !== null \|\| page\.view === 'entering' \|\| page\.view === 'returning' \|\| page\.revealPending;/);
    expect(flow).toMatch(/holdLocked\.current = locked;\s*setScrollEnabled\(!locked\);/);
    // A shell render never re-renders Read: Read is memoised and the shell hands it no inline arrow.
    expect(flow).toMatch(/export const Read = memo\(function Read\(/);
    const flowEl = root.slice(root.indexOf('<Read '), root.indexOf('/>', root.indexOf('<Read ')));
    expect(flowEl).not.toMatch(/=\{\s*\([^)]*\)\s*=>/);
    expect(root).toMatch(/const openMemory = useCallback\(\(\) => select\('memory'\), \[select\]\);/);
    // seal-flow S05 C5 (b): the reading place is never written while Read is hidden, save the leave itself.
    expect(flow).toMatch(/\(y\?: number, leaving = false\) => \{\s*\/\/[^\n]*\n\s*if \(!activeRef\.current && !leaving\) return;/);
    expect(flow).toMatch(/if \(!active\) savePlace\(undefined, true\);/);
    // SlideSection without a restStyle is the display:none section (ShownSection), not Read's kept pair.
    expect(root).not.toMatch(/<SlideSection slide=\{slide\}[^>]*restStyle/);
    expect(root).not.toMatch(/<View \{\.\.\.themedPane\(/);
    // The Library is mounted offscreen once the reading is up and the JS thread idle, so its first tap only slides.
    expect(root).toMatch(/InteractionManager\.runAfterInteractions\(/);
    expect(root).toMatch(/if \(!launched \|\| warm\) return;/);
    expect(root).toMatch(/if \(warm\) seen\.current\.library = true;/);
    // S01 recheck D: it yields to taps. It waits for a quiet with no touch, renders as a
    // transition, and a tap there first mounts it on that tap instead.
    expect(root).toMatch(/warmWait\(Date\.now\(\), lastTouch\.current, WARM_QUIET_MS\)/);
    expect(root).toMatch(/startTransition\(\(\) => setWarm\(true\)\)/);
    expect(root).toMatch(/if \(seen\.current\.library\) return;/);
    expect(root).toMatch(/onStartShouldSetResponderCapture=\{noteTouch\}/);
    expect(root).toMatch(/markTouch\(\);\s*return false;/);
    // A first visit's slide waits for the new pane's mount.
    expect(root).toMatch(/usePageSlide\(nav\.tab, TAB_ORDER, true, fresh\)/);
    // Read is always mounted; Memory and Library mount on first visit and then stay.
    expect(root).toMatch(/<Read services=\{services\} active=\{/);
    expect(root).toMatch(/visited\.memory &&/);
    expect(root).toMatch(/visited\.library &&/);
  });

  it('the Slide moves two whole panes from one shared value in one clipped viewport, and its decoration is inert (page-transitions S01)', () => {
    const slide = read('src/ui/PageSlide.tsx');
    // S02: a nested viewport also lands while an outer one slides (`blocked`).
    expect(slide).toMatch(/export function usePageSlide\(\s*key: string,\s*order: readonly string\[\],\s*enabled: boolean,\s*fresh = false,\s*blocked: \(\) => boolean = NEVER,\s*\/\*\*[^*]*\*\/\s*heldStart = false,\s*\)/);
    expect(slide).toMatch(/still\.current \|\| blocked\(\) \|\| AppState\.currentState === 'background'/);
    // Both panes read the same phase; the outgoing and incoming offsets come from pageMotion.
    // seal-flow S04 carry-in 1: a kept pair (Read) rests at the origin; every other pane as before.
    expect(slide).toMatch(/const t = progressAt\(phase\.value, r\);\s*const x = restAtOrigin \? restingPlaceAt\(me, r, w, t\) : placeAt\(me, r, w, t\);/);
    const pure = read('src/ui/pageMotion.ts');
    expect(pure).toMatch(/offset\('out', r\.sign, width, t\)/);
    expect(pure).toMatch(/offset\('in', r\.sign, width, t\)/);
    // The run carries its start, so a run seen before its phase draws its first frame.
    expect(slide).toMatch(/gen: g, start: next\.start \}/);
    expect(slide).toMatch(/viewport: \{ overflow: 'hidden' \}/);
    // An unplaced pane waits a width away, laid out and mounted (test/pageMotion.test.ts placeAt).
    expect(pure).toMatch(/if \(me === r\.settled\) return 0;\s*return width;/);
    // Completions are guarded by generation, and nothing navigates from one.
    expect(slide).toMatch(/if \(finished\) runOnJS\(finish\)\(g\)/);
    expect(slide).toMatch(/if \(!tracker\.done\(gen\)\) return;/);
    expect(slide).not.toMatch(/dispatch|onSelect|onPress=/);
    // Cancelled on background, resize, reduction and unmount.
    expect(slide).toMatch(/AppState\.addEventListener\('change', \(\) => settle\(\)\)/);
    // The OS setting settles straight from its event; settle always poses the committed key.
    expect(slide).toMatch(/if \(osMotion\.get\(\)\) settle\(\);/);
    expect(slide).toMatch(/run\.value = at\(tracker\.key\);\s*repose\(\);/);
    // Every commit of the panes at rest re-sends their poses (device check HIGH).
    expect(slide).toMatch(/if \(!moving\.get\(\)\) repose\(\);/);
    expect(slide).toMatch(/\+ pose\.value \* POSE_NUDGE/);
    // A fresh destination starts its full slide two frames later, from its start pose.
    expect(slide).toMatch(/if \(freshRef\.current && next\.start === 0\)/);
    expect(slide).toMatch(/if \(tracker\.run\?\.gen !== g\) return;/);
    expect(slide).toMatch(/dropPending\(\);\s*if \(tracker\.run\)/);
    expect(slide).toMatch(/if \(measured\.current > 0 && w !== measured\.current\) settle\(\)/);
    expect(slide).toMatch(/if \(reduced \|\| !enabled\) settle\(\)/);
    expect(slide).toMatch(/cancelAnimation\(phase\);\s*tracker\.settle\(\);/);
    expect(slide).toMatch(/ms\('pageSlideMs'\)/);
    // The seam and ribbon thread take no touch, say nothing and go with the artwork.
    expect(slide).toMatch(/\{artwork \? <SlideEdge /);
    expect(slide).toMatch(/pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"/);
    expect(slide).not.toMatch(/Math\.random/);
    // As the mockup draws it: the cloth is the tapestries' shared top band, the
    // bindings keep fixed offsets from its edges, the stitch travels and the
    // ribbon thread dips 3 pt. All static vectors moved only by transforms.
    expect(slide).toMatch(/from '\.\.\/tapestry\/scene'/);
    expect(slide).toMatch(/const TILE: number = P\.tile;/);
    expect(read('src/ui/tokens.ts')).toMatch(/tile: 230,/);
    expect(slide).toMatch(/x \+ l \/ 2 - 1 : x - l \/ 2 - SIDE \+ 1/);
    expect(read('src/ui/tokens.ts')).toMatch(/stitch: \{ dash: 2\.4, gap: 2, travel: 32 \}/);
    expect(read('src/ui/tokens.ts')).toMatch(/ribbon: \{ stroke: 1\.6, dip: 3, alpha: 0\.72 \}/);
    expect(slide).toMatch(/const RIBBON = ribbonCurve\(RIBBON_BASE, RIBBON_DIP\);/);
    expect(slide).toMatch(/const SeamCloth = memo\(/);
    expect(slide).not.toMatch(/useAnimatedProps/);
  });

  it('a drag on a page sliding under a still finger fails at touch-down, so the tap reaches what is drawn (S01 recheck E)', () => {
    const slide = read('src/ui/PageSlide.tsx');
    // S02: a nested viewport gives its gestures the outer run while that slides, else its own.
    expect(slide).toMatch(/<SlideRun\.Provider value=\{run\}>/);
    expect(slide).toMatch(/<SlideRun\.Provider value=\{nestedRun\}>/);
    expect(slide).toMatch(/useDerivedValue<RunShape>\(\(\) => \(outer !== null && outer\.value\.from >= 0 \? outer\.value : own\.value\)\)/);
    expect(slide).toMatch(/export function isSliding\(run: SharedValue<RunShape> \| null\): boolean \{\s*'worklet';/);
    for (const path of ['src/library/BookShelf.tsx', 'src/read/ArrivalZone.tsx']) {
      const code = read(path);
      expect(code, path).toMatch(/const sliding = useContext\(SlideRun\);/);
      expect(code, path).toMatch(/\.onTouchesDown\(\(_e, manager\) => \{\s*if \(isSliding\(sliding\)\) manager\.fail\(\);/);
    }
  });

  it('a pressed tab tints and draws its contact thread from its own pressed state, and selection stays immediate (page-transitions S01)', () => {
    const tabs = read('src/ui/ThreadTabs.tsx');
    const slide = read('src/ui/PageSlide.tsx');
    expect(tabs).toMatch(/<PressThread pressed=\{pressed\} \/>/);
    expect(tabs).not.toMatch(/opacity: 0\.7/);
    expect(tabs).toMatch(/pressed: \{ backgroundColor: p\.soft \}/);
    // One responder: onPress only, no press-in handler, delay or long press.
    expect(tabs).not.toMatch(/onPressIn|onPressOut|delayLongPress|unstable_pressDelay|onLongPress/);
    expect(tabs).toMatch(/onPress=\{onPress\}/);
    // The ribbon follows the committed selection, never the press.
    expect(tabs).toMatch(/\{selected \? <Ribbon /);
    // Release or cancel clears the thread at once; reduction and hidden artwork draw none.
    expect(slide).toMatch(/const on = pressed && artwork && !reduced;/);
    expect(slide).toMatch(/cancelAnimation\(drawn\);\s*drawn\.value = 0;/);
    // S03: the local palette decides its colour; a fixed ground (palette null) draws none.
    expect(slide).toMatch(/if \(!artwork \|\| reduced \|\| palette === null\) return null;/);
    expect(slide).toMatch(/ms\('contactMs'\)/);
    expect(slide).toMatch(/setLength\(contactLength\(e\.nativeEvent\.layout\.width\)\)/);
  });

  it('useMotion follows the OS setting live through one shared listener, seeded by the launch value (page-transitions S01)', () => {
    const motion = read('src/ui/motion.ts');
    expect(motion).toMatch(/addEventListener\('reduceMotionChanged', fn\)/);
    expect(motion).toMatch(/isReduceMotionEnabled\(\)/);
    expect(motion).toMatch(/const live = useSyncExternalStore\(osMotion\.subscribe, osMotion\.get\);/);
    expect(motion).toMatch(/const osReduced = live \?\? seed;/);
    expect(motion).toMatch(/const reduced = osReduced \|\| localReduced;/);
  });

  it('the ribbon reads Read · Memory · Pray · Library, with the badge for Memory only (prayer-list S03)', () => {
    const tabs = read('src/ui/ThreadTabs.tsx');
    const order = ["'Read'", "'Memory'", "'Pray'", "'Library'"].map((label) => tabs.indexOf(`label: ${label}`));
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(tabs).toMatch(/badge=\{key === 'memory' && dueCount > 0 \? dueCount : null\}/);
    expect(tabs).not.toMatch(/key === 'pray' &&/);
  });

  it('EditionRoot mounts Pray on first visit, between Memory and Library, in its own boundary (prayer-list S03)', () => {
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/visited\.pray &&/);
    const prayPane = root.indexOf("themedPane('pray')");
    expect(prayPane).toBeGreaterThan(root.indexOf("themedPane('memory')"));
    expect(prayPane).toBeLessThan(root.indexOf("themedPane('library')"));
    const boundary = root.lastIndexOf('<ErrorBoundary>', root.indexOf('<Pray'));
    expect(boundary).toBeGreaterThan(prayPane);
    const tag = root.slice(root.indexOf('<Pray'), root.indexOf('/>', root.indexOf('<Pray')));
    for (const prop of ['stack={nav.stacks.pray}', 'focus={nav.focus}', 'onPush={routePush}', 'setDirty={setPageDirty}', 'titleRef={prayTitle}', 'onOpenSettings={openSettings}']) {
      expect(tag, prop).toContain(prop);
    }
    // Pray's page dirt is not an overlay: Discard pops the form.
    expect(root).toMatch(/dispatch\(\{ type: 'dirty', dirty \}\)/);
  });

  it("Pray's title focus runs only for 'heading' on Pray, so it never overrides a row's focus (prayer-list S03)", () => {
    const root = read('src/ui/EditionRoot.tsx');
    const effect = root.slice(root.indexOf('const prayDepth'), root.indexOf('[nav.focus, nav.tab, prayDepth]'));
    expect(effect).toMatch(/if \(nav\.focus !== 'heading' \|\| nav\.tab !== 'pray'\) return;/);
    expect(effect).toMatch(/focusOn\(prayTitle\)/);
  });

  it('Pray stacks its pages without a modal, a sheet, a raw Pressable or a text field (prayer-list S03)', () => {
    const pray = read('src/prayer/Pray.tsx');
    expect(pray).not.toMatch(/<(?:Modal|Sheet)\b/);
    expect(pray).not.toMatch(/<Pressable\b|<TextInput\b/);
    // page-transitions S02: the stack host is StackSlide; its lanes keep touch and speech on the top page only.
    expect(pray).toMatch(/<StackSlide frames=\{stack\} active=\{active\} exitable=\{leavesAsImage\}/);
    expect(read('src/ui/PageSlide.tsx')).toMatch(/importantForAccessibility=\{top \? 'auto' : 'no-hide-descendants'\}/);
    expect(pray).toMatch(/useReaderPalette\(\)/);
    expect(pray).toMatch(/label="Add a prayer point"/);
    expect(pray).toMatch(/kind="error"[\s\S]*?label: 'Retry'/);
  });

  it('Pray\'s Today list says when each point is prayed, under its words (prayer-repeat S02, mockup frame 4)', () => {
    const pray = read('src/prayer/Pray.tsx');
    const today = pray.slice(pray.indexOf('today.map((point)'), pray.indexOf('styles.rows'));
    expect(today).toMatch(/const when = describe\(point, day\);/);
    expect(today).toMatch(/<Text style=\{\[styles\.point, t\?\.point\]\}>\{point\.text\}<\/Text>\s*<Text style=\{\[styles\.pointWhen, t\?\.pointWhen\]\}>\{when\}<\/Text>/);
    expect(today).toMatch(/accessibilityLabel=\{`\$\{point\.text\}, \$\{when\}`\}/);
    // The same detail type as RuledRow, which All prayer points uses.
    const detail = /rowDetail: \{\s*fontFamily: tokens\.font\.display,\s*fontSize: 13,\s*lineHeight: 18,/;
    expect(read('src/ui/controls.tsx')).toMatch(detail);
    expect(pray).toMatch(/pointWhen: \{\s*fontFamily: tokens\.font\.display,\s*fontSize: 13,\s*lineHeight: 18,/);
  });

  it('PrayerForm day buttons speak the full day and their state; the last day\'s note is spoken every press (prayer-repeat)', () => {
    const form = read('src/prayer/PrayerForm.tsx');
    const row = form.slice(form.indexOf('WEEK_ORDER.map((n)'), form.indexOf('LAST_DAY_NOTE : \'\''));
    expect(row).toMatch(/label=\{WEEKDAY_NAMES\[n\]\.slice\(0, 1\)\}/);
    expect(row).toMatch(/accessibilityLabel=\{WEEKDAY_NAMES\[n\]\}/);
    expect(row).toMatch(/selected=\{\(draft\.weekdays & \(1 << n\)\) !== 0\}/);
    // seal-flow made ChoiceChip a radio when asked; a plain chip (the weekday buttons) still says selected.
    expect(read('src/ui/controls.tsx')).toMatch(/accessibilityState=\{role === 'radio' \? \{ checked: selected, disabled \} : \{ selected, disabled \}\}/);
    expect(form.slice(form.indexOf('WEEK_ORDER.map((n)'), form.indexOf('LAST_DAY_NOTE : \'\''))).not.toMatch(/role="radio"/);
    expect(form).toContain("const LAST_DAY_NOTE = 'At least one day stays on.';");
    const press = form.slice(form.indexOf('const pressWeekday'), form.indexOf('const chooseMonth'));
    expect(press).toMatch(/if \(next === null\) \{\s*setLastDay\(true\);\s*AccessibilityInfo\.announceForAccessibility\(LAST_DAY_NOTE\);/);
    // Spoken once, by the announcement: the note itself is no live region.
    expect(form).toMatch(/<Text style=\{\[styles\.note, t\?\.quiet\]\}>\s*\{lastDay \? LAST_DAY_NOTE : ''\}/);
  });

  it('a refused restore ends its reason with a full stop before "Nothing on this phone was changed."', () => {
    const backup = read('src/settings/BackupSection.tsx');
    expect(backup).toMatch(/function asSentence\(text: string\): string \{\s*const t = text\.trim\(\);\s*return \/\[\.!\?\]\$\/\.test\(t\) \? t : `\$\{t\}\.`;/);
    expect(backup.match(/\$\{asSentence\(errorMessage\(e\)\)\} Nothing on this phone was changed\./g)).toHaveLength(2);
    expect(backup).not.toMatch(/\$\{errorMessage\(e\)\} Nothing/);
  });

  it('PrayerForm is built from LabelledField, ChoiceChip and ActionBar, with no raw input or Modal (prayer-list S04)', () => {
    const form = read('src/prayer/PrayerForm.tsx');
    for (const part of ['<LabelledField', '<ChoiceChip', '<ActionBar', '<Page', '<PageHeader']) expect(form, part).toContain(part);
    expect(form).not.toMatch(/<(?:Modal|Sheet|TextInput|Pressable)\b/);
    expect(form).toMatch(/maxLength=\{MAX_PRAYER_POINT\}/);
    expect(read('src/prayer/Pray.tsx')).toMatch(/<PrayerForm\b/);
  });

  it('PrayerForm confirms Delete and Discard in its footer, and says copies stay in recovery snapshots (prayer-list S04)', () => {
    const form = read('src/prayer/PrayerForm.tsx');
    expect(form).toMatch(/<RuledRow tone="danger" title="Delete this prayer point" onPress=\{\(\) => setAsking\(true\)\}/);
    expect(form).toMatch(/note=\{DELETE_NOTE\}>[\s\S]*?label="Delete" onPress=\{remove\}[\s\S]*?label="Keep"/);
    expect(form).toMatch(/Copies stay in your recovery snapshots and any backups you exported/);
    expect(form).toMatch(/note="Discard your changes\?">[\s\S]*?label="Keep editing"[\s\S]*?label="Discard" onPress=\{p\.discard\}/);
    expect(form).toMatch(/setDirty\(false\);\s*onBack\(\);/);
  });

  it('PrayerForm freezes its baseline, saves edited words before Move to Past, and dirties only while Pray shows (prayer-list S04)', () => {
    const form = read('src/prayer/PrayerForm.tsx');
    expect(form).toMatch(/const \[initial\] = useState<Draft>\(\(\) => draftFrom\(point, day\)\)/);
    expect(form).not.toMatch(/useMemo\(\(\) => draftFrom/);
    const move = form.slice(form.indexOf('const moveToPast'), form.indexOf('const remove'));
    expect(move.indexOf('savePoint(')).toBeGreaterThan(-1);
    expect(move.indexOf('savePoint(')).toBeLessThan(move.indexOf('stopPoint('));
    expect(move).toMatch(/timing: point\.timing/);
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/if \(prayActive\) dispatch\(\{ type: 'dirty', dirty \}\)/);
  });

  it('PrayerForm day chips speak the full date (prayer-list S04)', () => {
    const form = read('src/prayer/PrayerForm.tsx');
    expect(form).toMatch(/accessibilityLabel=\{`\$\{d\} \$\{monthLabel\(draft\.month as string\)\}`\}/);
    expect(read('src/ui/controls.tsx')).toMatch(/accessibilityLabel=\{accessibilityLabel \?\? label\}/);
  });

  it('EditionRoot owns hardware Back: the Memory child first, then the reducer, then the system', () => {
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/BackHandler\.addEventListener\('hardwareBackPress'/);
    const handler = root.slice(root.indexOf("'hardwareBackPress'"));
    expect(handler.indexOf('memoryBack.current')).toBeGreaterThan(-1);
    expect(handler.indexOf('memoryBack.current')).toBeLessThan(handler.indexOf('onBack('));
  });

  it('EditionRoot owns the ribbon, the bottom inset, the status bar and the review overlay', () => {
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/<ThreadTabs selected=\{nav\.tab\}/);
    expect(root).toMatch(/\{ribbon \? \(/);
    expect(root).toMatch(/const ribbon = nav\.review === null/);
    expect(root).toMatch(/SafeAreaInsetsContext\.Provider/);
    // F6: light icons for the review, and across every tab under Night (test/appearancePalette.test.ts).
    expect(root).toMatch(/<ReaderStatusBar review=\{nav\.review !== null\}/);
    expect(root).toMatch(/<StatusBar style=\{review \|\| resolved === 'night' \? 'light' : 'dark'\} \/>/);
    // S13: the Library owns the shelf, ordered over the whole canon.
    expect(root).toMatch(/<Library\b/);
    const library = read('src/library/Library.tsx');
    expect(library).toMatch(/<BookShelf[\s\S]*orderBooks\(|orderBooks\([\s\S]*<BookShelf/);
    expect(read('src/library/search.ts')).toMatch(/CANON\.map\(\(b\) => b\.id\)/);
  });

  it('a Memory error leaves reading usable: the Memory pane has its own boundary', () => {
    const root = read('src/ui/EditionRoot.tsx');
    const boundary = root.indexOf('<ErrorBoundary>');
    expect(boundary).toBeGreaterThan(-1);
    expect(root.indexOf('<MemoryTab', boundary)).toBeGreaterThan(boundary);
    expect(root.indexOf('<Read ')).toBeLessThan(boundary);
    // A Memory tab caught by its boundary hands Back and the ribbon back to the host.
    const memory = read('src/memory/MemoryModal.tsx');
    expect(memory).toMatch(/backRef\.current = null;\s*onFocusedChange\(false\);/);
    // The badge's own read is contained too.
    expect(root).toMatch(/catch \{\s*return undefined;/);
  });

  it('Flow and Knot read the logical day from their host, never a mount-time copy', () => {
    for (const f of ['src/read/Read.tsx', 'src/settings/Settings.tsx']) {
      expect(read(f), f).not.toMatch(/useRef\(logicalToday\(\)\)/);
      expect(read(f), f).toMatch(/\bday: string/);
    }
  });

  it('an offscreen Read logs no reading, prewarm or seal', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/active: boolean/);
    const guards = flow.match(/if \(!activeRef\.current\) return/g) ?? [];
    expect(guards.length).toBeGreaterThanOrEqual(4);
    expect(flow).toMatch(/if \(!onScreen\.value\) return;/); // the scroll worklet
    // The notification window is planned once per day, not again on a translation reload.
    expect(flow).toMatch(/syncedFor\.current === today/);
    // A dirty headnote draft holds the day's reload until it closes.
    expect(flow).toMatch(/if \(day !== today && !headnoteOpen\) setToday\(day\)/);
  });

  it('App runs the existing reconcile once per changed day, and logs app_open only at boot', () => {
    const app = read('App.tsx');
    expect(app).toMatch(/createDayWatch\(/);
    expect(app.match(/type: 'app_open'/g)).toHaveLength(1);
    const watch = app.slice(app.indexOf('createDayWatch('));
    expect(watch).toMatch(/reconcile\(\{ db, log: [\w.]+ \}, RECONCILE_STEPS, day\)/);
    expect(app).not.toMatch(/maybeGenerateReports/);
    expect(app).toMatch(/state === 'active'\) dayWatch\.check\(\)/);
    expect(app).toMatch(/<EditionRoot/);
    expect(app).not.toMatch(/<Read|<Settings/);
  });
});

// interface-audit S11 — the reader restores the line it left, in the reader's
// own light and size. Source-walking approximations (no renderer, AGENTS.md);
// test/readingPlace.test.ts covers the place itself.
describe('the reader (interface-audit S11)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('Appearance keeps the reader preferences in meta, reads the clock once per opening and supplies the local reduction', () => {
    const app = read('src/ui/Appearance.tsx');
    expect(app).toMatch(/export function Appearance\b/);
    expect(app).toMatch(/export function useAppearance\b/);
    expect(app).toMatch(/<MotionPreference\.Provider value=\{/);
    for (const key of ['appearance_text_scale', 'appearance_artwork', 'appearance_reduce_motion', 'appearance_light', 'appearance_note_marks', 'appearance_dictionary_words']) {
      expect(app).toContain(`'${key}'`);
    }
    // The local hour, once per opening: never the logical day, never per render.
    expect(app.match(/new Date\(\)\.getHours\(\)/g)).toHaveLength(1);
    expect(app).toMatch(/lightFor\(/);
    expect(app).not.toMatch(/logicalToday|Math\.random/);
    // Review gets a neutral dark variant, not the reader's paper.
    expect(app).toMatch(/reviewGround/);
    expect(app).not.toMatch(RAW_INTERACTIVE);
  });

  it('EditionRoot gives every tab and overlay the appearance and the reduction', () => {
    const root = read('src/ui/EditionRoot.tsx');
    const open = root.indexOf('<Appearance');
    const close = root.indexOf('</Appearance>');
    expect(open).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(open);
    const inside = root.slice(open, close);
    expect(inside).toContain('<EditionShell');
    const shell = root.slice(root.indexOf('function EditionShell'));
    for (const part of ['<Read ', '<Settings', '<MemoryTab', '<Library', '<ThreadTabs']) {
      expect(shell, part).toContain(part);
    }
  });

  it('the date, the sky, the type size and the artwork each have a labelled control from the shared set', () => {
    const arrival = read('src/read/ArrivalZone.tsx');
    const app = read('src/ui/Appearance.tsx');
    expect(arrival).toMatch(/<ChapterOpening/);
    expect(arrival).toMatch(/onLight=\{/);
    expect(arrival).toMatch(/onTextSize=\{/);
    // The sky opens the picker, and a horizontal drag previews: release commits, vertical cancels.
    expect(arrival).toMatch(/accessibilityLabel="Change reading light"/);
    expect(arrival).toMatch(/failOffsetY\(/);
    expect(arrival).toMatch(/\.onEnd\(/);
    expect(arrival).toMatch(/\.onFinalize\(/);
    expect(arrival).not.toMatch(RAW_INTERACTIVE);
    // study-notes S03: one Reading options sheet: five lights and four sizes, each a radio with
    // its state, then artwork and motion as switches. Appearance draws no sheet of its own.
    const options = read('src/ui/ReadingOptions.tsx');
    expect(app).not.toMatch(/<Sheet|function LightSheet|function TypeSheet|PickerKind|<ChoiceChip/);
    expect(options).toMatch(/LIGHT_NAMES\.map/);
    expect(options).toMatch(/tokens\.reading\.scale\.map/);
    expect(options).toMatch(/accessibilityRole="radiogroup" accessibilityLabel="Text size"/);
    expect(options).toMatch(/accessibilityRole="radiogroup" accessibilityLabel="Reading light"/);
    expect(options).toMatch(/accessibilityRole="radio"\s+accessibilityLabel=\{label\}\s+accessibilityState=\{\{ checked: selected \}\}/);
    expect(options).toMatch(/minHeight: 52,/);
    expect(options).toMatch(/<SwitchRow\s+label="Note marks"\s+detail="Under verses with their own note"\s+value=\{a\.noteMarks\}\s+onToggle=\{a\.setNoteMarks\}/);
    expect(options).toMatch(/<SwitchRow\s+label="Dictionary words"\s+detail="Coloured words you can tap"\s+value=\{a\.dictionaryWords\}\s+onToggle=\{a\.setDictionaryWords\}/);
    expect(options).toMatch(/<SwitchRow\s+label="Artwork"\s+detail="The engraving above each chapter"\s+value=\{a\.artwork\}\s+onToggle=\{a\.setArtwork\}/);
    expect(options).toMatch(/<SwitchRow\s+label="Reduce motion"\s+detail="Your phone’s setting counts too"\s+value=\{a\.reduceMotion\}\s+onToggle=\{a\.setReduceMotion\}/);
    expect(options.indexOf('label="Note marks"')).toBeLessThan(options.indexOf('label="Dictionary words"'));
    expect(options.indexOf('label="Dictionary words"')).toBeLessThan(options.indexOf('label="Artwork"'));
    expect(options).toMatch(/import \{ SwitchRow \} from '\.\/SwitchRow';/);
    expect(options).toMatch(/const SIZE_SAMPLE = \[17, 21, 25, 30\];/);
    expect(options).toContain("`Follows the time, ${LIGHT_LABEL[a.resolved].toLowerCase()} now`");
    expect(options).toContain("'Stays until you change it'");
    // No Done: a choice is kept at once; Close and Back only lower the sheet.
    expect(options).not.toMatch(/label="Done"|>Done<|ActionBar/);
    expect(options).toMatch(/onRequestClose=\{a\.closePicker\}/);
    expect(options).toMatch(/<IconButton accessibilityLabel="Close reading options" onPress=\{a\.closePicker\}>/);
    // Docked over the live page, in the reader's own palette, inside the screen's SheetHost.
    expect(options).toMatch(/<Sheet\s+inTree\s+docked\s+visible=\{a\.pickerOpen\}/);
    expect(options).toMatch(/<ScrollView/);
    const root = read('src/ui/EditionRoot.tsx');
    expect(root.indexOf('<ReadingOptions />')).toBeGreaterThan(root.indexOf('<SheetHost>'));
    expect(root.indexOf('<ReadingOptions />')).toBeLessThan(root.indexOf('</SheetHost>'));
    // The stored choices keep their keys and values: an upgrade keeps every one.
    expect(app).toMatch(/meta\.set\(db, KEY\.artwork, on \? '1' : '0'\)/);
    expect(app).toMatch(/meta\.set\(db, KEY\.noteMarks, on \? '1' : '0'\)/);
    expect(app).toMatch(/meta\.set\(db, KEY\.dictionaryWords, on \? '1' : '0'\)/);
    expect(app).toMatch(/meta\.set\(db, KEY\.reduce, on \? '1' : '0'\)/);
    expect(app).toMatch(/meta\.set\(db, KEY\.scale, String\(i\)\)/);
    expect(app).toMatch(/meta\.set\(db, KEY\.light, choice\)/);
  });

  it('study-notes S03: the date, the sky, both Aa and Settings open Reading options; the strip Aa only while shown', () => {
    const arrival = read('src/read/ArrivalZone.tsx');
    const opening = read('src/read/ChapterOpening.tsx');
    expect(arrival).toMatch(/onLight=\{openPicker\}\s+onTextSize=\{openPicker\}/);
    expect(arrival).toMatch(/accessibilityLabel="Change reading light"[\s\S]{0,160}onPress=\{openPicker\}/);
    expect(arrival).not.toMatch(/openPicker\(/);
    expect(opening).toMatch(/<IconButton accessibilityLabel="Reading options" onPress=\{onTextSize\}>/);
    // The strip's Aa: touchable, focusable and in the tree only while the strip shows.
    const strip = arrival.slice(arrival.indexOf('export function RunningTitle'));
    expect(strip).toMatch(/useAnimatedReaction\(\s*\(\) => headingBottom\.value > 0 && scrollY\.value > headingBottom\.value,/);
    expect(strip).toMatch(/if \(now !== before\) runOnJS\(setLive\)\(now\);/);
    expect(strip).toMatch(/pointerEvents=\{live \? 'box-none' : 'none'\}/);
    expect(strip).toMatch(/importantForAccessibility=\{live \? 'auto' : 'no-hide-descendants'\}/);
    expect(strip).toMatch(/<PaneFocus\.Provider value=\{outer && live\}>\s*<IconButton accessibilityLabel="Reading options" onPress=\{onOptions\}/);
    expect(read('src/read/Read.tsx')).toMatch(/<RunningTitle[\s\S]{0,600}onOptions=\{appearance\.openPicker\}/);
    const app = read('src/ui/Appearance.tsx');
    expect(app).toMatch(/const openPicker = useCallback\(\(\) => setPickerOpen\(true\), \[\]\);/);
    expect(app).toMatch(/const closePicker = useCallback\(\(\) => setPickerOpen\(false\), \[\]\);/);
  });

  it('study-notes S03: notes step aside under Reading options, the place holds through a size or artwork change', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/<VerseContextSheet[\s\S]{0,200}verse=\{appearance\.pickerOpen \? null : contextVerse\}/);
    expect(flow).toMatch(/paused: !verseStudy\.docked \|\| verseStudy\.rangePreview !== null \|\| appearance\.pickerOpen,/);
    // The anchor is taken in a layout effect on the change, before any re-measure.
    expect(flow).toMatch(/const holdKey = `\$\{appearance\.textScale\}\|\$\{appearance\.artwork\}`;/);
    const take = flow.slice(flow.indexOf('const lastHoldKey'), flow.indexOf('}, [holdKey]);'));
    expect(take).toMatch(/useLayoutEffect\(/);
    expect(take).toMatch(/if \(heldPlace\.current === null\)/);
    expect(take).toMatch(/const stripOffset = visibleStripOffset\(scrollY\.value, headingBottom\.value, RUNNING_TITLE_OFFSET\);/);
    expect(take).toMatch(/const anchor = boxes \? anchorAt\(boxes, scrollY\.value \+ stripOffset\) : null;/);
    expect(take).toMatch(/heldPlace\.current = anchor;\r?\n\s*heldStripOffset\.current = stripOffset;\r?\n\s*\}\r?\n\s*restoring\.value = true;\r?\n\s*armHoldTimer\(PLACE_HOLD_MAX_MS\);/);
    // Re-applied with offsetUnderStrip in a coalesced frame, until 300 ms quiet (1500 ms ceiling) or the reader drags.
    expect(flow).toMatch(/const y = boxes \? offsetUnderStrip\(heldPlace\.current, boxes, heldStripOffset\.current\) : null;/);
    expect(flow).toMatch(/const PLACE_HOLD_QUIET_MS = 300;/);
    expect(flow).toMatch(/const PLACE_HOLD_MAX_MS = 1500;/);
    expect(flow).toMatch(/holdTimer\.current = setTimeout\(releaseHold, ms\);/);
    expect(flow).toMatch(/armHoldTimer\(PLACE_HOLD_QUIET_MS\);/);
    expect(flow).toMatch(/holdFrame\.current = requestAnimationFrame\(/);
    expect(flow).toMatch(/if \(holdFrame\.current !== null\) cancelAnimationFrame\(holdFrame\.current\);/);
    expect(flow).toMatch(/heldPlace\.current = null;\r?\n\s*heldStripOffset\.current = 0;\r?\n\s*restoring\.value = false;/);
    expect(flow).toMatch(/restoring\.value = false; \/\/ the reader's own hand from here on\r?\n\s*runOnJS\(releaseHold\)\(\);/);
    expect(flow.match(/applyHold\(\);/g)).toHaveLength(3);
  });

  it('Flow restores the place without logging progress, and keeps it only at rest', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/restoreAnchor\(/);
    // S14: through openingOffset, which restores the anchor (restoreOffset) or opens a new portion at the top.
    expect(flow).toMatch(/openingOffset\(/);
    expect(flow).toMatch(/canPersistPlace\(/);
    // A programmatic restore never counts as reading.
    const handler = flow.slice(flow.indexOf('useAnimatedScrollHandler('));
    const restoring = handler.indexOf('if (restoring.value');
    expect(restoring).toBeGreaterThan(-1);
    expect(restoring).toBeLessThan(handler.indexOf('runOnJS(logReadingStart)'));
    // Written on scroll end, tab exit and background, never from onScroll itself.
    expect(handler).toMatch(/onMomentumEnd/);
    expect(handler).toMatch(/onEndDrag/);
    const onScroll = handler.slice(handler.indexOf('onScroll:'), handler.indexOf('onEndDrag'));
    expect(onScroll).not.toMatch(/savePlace/);
    expect(flow).toMatch(/AppState\.addEventListener\('change'/);
    expect(flow).toMatch(/if \(!active\) savePlace/);
    // The local reduction, the measured tab viewport and one inset.
    expect(flow).toMatch(/useMotion\(\)/);
    expect(flow).not.toMatch(/useReducedMotion/);
    expect(flow).not.toMatch(/SCROLL_PAD_LEFT/);
  });

  it('Scripture is keyed, focused, marked and selected by chapter-qualified ids', () => {
    const scripture = read('src/read/ScriptureZone.tsx');
    expect(scripture).toMatch(/key=\{verseKey\(/);
    expect(scripture).not.toMatch(/key=\{verse\.verse\}/);
    expect(scripture).toMatch(/new Map<string, View>\(\)/);
    expect(scripture).toMatch(/onOpenVerse\?: \(id: VerseId\) => void/);
    expect(scripture).toMatch(/onSelectEndpoint\?: \(id: VerseId\) => void/);
    expect(scripture).toMatch(/selectionAnchor\?: VerseId \| null/);
    expect(scripture).toMatch(/onVerseLayout\?: \(box: VerseBox\) => void/);
    // Terms match by chapter as well as verse; the initial is the safe split and the words stay whole.
    expect(scripture).toMatch(/term\.chapter === verse\.chapter && term\.verse === verse\.verse/);
    expect(scripture).toMatch(/openingInitial\(/);
    expect(scripture).toMatch(/accessibilityLabel=\{`Verse \$\{verse\.verse\}, \$\{verse\.text\}`\}/);
    const flow = read('src/read/Read.tsx');
    // study-notes S01: the sheet's verse lives in useVerseStudy, still chapter-qualified.
    expect(read('src/read/useVerseStudy.ts')).toMatch(/useState<VerseId \| null>/);
    expect(flow.indexOf('termsByChapter')).toBeGreaterThan(-1);
    expect(flow.indexOf('termsByChapter')).toBeLessThan(flow.indexOf('visibleTermCues('));
  });

  it('nothing sits between the arrival and Scripture; updates show as a popup, not inside Read\'s flow', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).not.toMatch(/from ['"]\.\.\/lab\/(lapse|probe)['"]/);
    expect(flow).not.toMatch(/<BeforeYouRead|<LapseZone|<ProbeZone/);
    expect(flow).not.toMatch(/<WhatsNewCard|case 'memory'|case 'whatsNew'/);
    // Updates stay reachable in Settings.
    expect(read('src/settings/SettingsPages.tsx')).toMatch(/<WhatsNewHistory/);
  });

  // whats-new-popup S01: the card after an update, once the launch weave is gone.
  it('EditionRoot shows the unread releases as a popup and marks them seen once', () => {
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/<WhatsNewPopup/);
    expect(root).toMatch(/unseenReleases\(RELEASES, meta\.get\(db, WHATS_NEW_SEEN_KEY\)\)/);
    expect(root.match(/meta\.set\(db, WHATS_NEW_SEEN_KEY/g)).toHaveLength(1);
    // end-of-book S01: the question page is launched too.
    expect(root).toMatch(/launched && \(sessionStatus === 'ready' \|\| sessionStatus === 'choosing'\) &&/);
  });

  it('Flow reports the launch weave gone through onLaunched', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/onLaunched\?: \(\) => void/);
    expect(flow).toMatch(/const dismissLaunch = useCallback\(\(\) => \{[\s\S]*?setShowLaunch\(false\);\s*onLaunchedRef\.current\?\.\(\);\s*\}, \[\]\)/);
  });

  it('the What\'s new popup is a modal that Back closes and reduce motion keeps still', () => {
    const popup = read('src/ui/WhatsNewPopup.tsx');
    expect(popup).toMatch(/accessibilityViewIsModal/);
    expect(popup).toMatch(/onRequestClose=\{onClose\}/);
    expect(popup).toMatch(/reduced \? 'none'/);
    expect(popup).toMatch(/if \(releases\.length === 0\) return null/);
  });

  it('LaunchWeave releases at once, and keeps the splash release, the watchdog and the static fallback', () => {
    const launch = read('src/ui/LaunchWeave.tsx');
    expect(launch).not.toMatch(/setTimeout\(onDismissed/);
    expect(launch).toMatch(/if \(done\) onDismissed\(\)/);
    expect(launch).toMatch(/releaseSplash\(\)/);
    expect(launch).toMatch(/STALL_MS/);
    // page-transitions S04: the swallow replaces the loom and the bookmark.
    expect(launch).not.toMatch(/<OpeningMark|<LaunchRow|from '\.\/loom'/);
    expect(launch).toMatch(/<SwallowFlight values=\{flight\} width=\{box\.width\} still=\{reducedMotion\} active=\{active\} \/>/);
    expect(launch).toMatch(/useMotion\(\)/);
    expect(launch).not.toMatch(RAW_INTERACTIVE);
  });

  it('the left-edge thread rail is removed and the seal line stays across the page (edition-fidelity F7)', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).not.toMatch(/<ThreadRail/);
    expect(flow).toMatch(/<SealZone/);
    const seal = read('src/read/SealZone.tsx');
    expect(seal).not.toMatch(/SCROLL_PAD_LEFT/);
  });
});

// interface-audit S12 — every verse action is its own labelled, reversible
// step, and an unsaved draft is never closed without asking.
describe('verse actions and protected drafts (interface-audit S12)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('the study sheet offers Add to Memory, Bookmark and Write as separate labelled actions, with no Later (save-merge S02)', () => {
    const sheet = read('src/study/VerseContextSheet.tsx');
    // study-notes S01: the fixed action row (Memorise / Passage / Write / Bookmark) keeps the spoken labels.
    for (const label of [/`Add \$\{what\} to Memory`/, /`Bookmark \$\{what\}`/, /`Remove the bookmark on \$\{what\}`/, /accessibilityLabel=\{`Write a note on \$\{what\}`\}/]) {
      expect(sheet).toMatch(label);
    }
    // One way to keep a verse: no Later row, no "Saved for later" block.
    expect(sheet).not.toMatch(/title="Later"|for later|Saved for later|onLater|remembered/i);
    // Read tints the portion's bookmarks, not Later marks.
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/bookmarksForChapter\(db, session\.book, ch\)/);
    expect(flow).toMatch(/remembered=\{portionBookmarks\}/);
    expect(flow).not.toMatch(/candidatesForChapter|markCandidate|unmarkCandidateById|handleLater/);
    // Add to Memory saves in one tap; the status line offers Undo (memory-one-tap).
    expect(sheet).not.toMatch(/push\(\{ kind: 'memory' \}\)/);
    expect(sheet).toMatch(/accessibilityLabel="Undo"/);
  });

  it('Add to Memory is one tap: no preview page, and the status offers Undo only for a new passage (memory-one-tap)', () => {
    const sheet = read('src/study/VerseContextSheet.tsx');
    expect(sheet).not.toMatch(/memoryPage|kind: 'memory'|page\.kind === 'memory'/);
    // study-notes S01: Memorise in the action row, reading "In Memory" (dimmed, disabled) once kept.
    expect(sheet).toMatch(/label=\{inMemory \? 'In Memory' : 'Memorise'\}[\s\S]{0,200}disabled=\{inMemory\}\s*onPress=\{onAddToMemory\}/);
    expect(sheet).toMatch(/onAddToMemory=\{props\.onAddToMemory\}/);
    // The handlers moved out of Flow unchanged (study-notes S01).
    const study = read('src/read/useVerseStudy.ts');
    expect(study).toMatch(/text: 'Added to Memory\.'[\s\S]{0,80}undo: result\.created/);
    expect(study).toMatch(/memory\.remove\(id\)[\s\S]{0,120}text: 'Removed from Memory\.'/);
    expect(read('src/read/Read.tsx')).toMatch(/onAddToMemory=\{verseStudy\.handleAddToMemory\}/);
  });

  it('the verse sheet announces each new status once, with no live region and no focus move (memory-one-tap)', () => {
    const sheet = read('src/study/VerseContextSheet.tsx');
    expect(sheet).toMatch(/if \(status\) AccessibilityInfo\.announceForAccessibility\(status\.text\)/);
    expect(sheet).not.toMatch(/accessibilityLiveRegion/);
    expect(sheet).not.toMatch(/statusRef/);
    // Undo stands off the edge, and the row keeps its height when Undo goes.
    expect(sheet).toMatch(/style=\{\[styles\.control, styles\.undo\]\}/);
    expect(sheet).toMatch(/undo: \{ paddingHorizontal: 12 \}/);
    expect(sheet).toMatch(/statusRow: \{[^}]*minHeight: tokens\.control\.minTarget/);
  });

  it('the study sheet drills down in one local stack, and Back pops it before closing', () => {
    const sheet = read('src/study/VerseContextSheet.tsx');
    expect(sheet).toMatch(/useState<StudyPage\[\]>/);
    expect(sheet).toMatch(/const back = \(\) => \(stack\.length > 1 \? pop\(\) : props\.onClose\(\)\)/);
    expect(sheet).toMatch(/onRequestClose=\{back\}/);
    // study-notes S01: the in-tree Sheet owns the slide and reduce motion.
    expect(sheet).toMatch(/<Sheet\s+inTree\s+docked=\{onSheet\}/);
    expect(sheet).not.toMatch(/useReducedMotion/);
  });

  it('the note leads the docked verse sheet; background and the dictionary are full pages in its own stack, and it names the verse as the reader does (edition-fidelity F4, study-notes S01)', () => {
    const sheet = read('src/study/VerseContextSheet.tsx');
    // study-notes S01: no Study notes page: the notes list on the verse page itself, lead first.
    expect(sheet).not.toMatch(/kind: 'study'|title="Study notes"/);
    expect(sheet).toMatch(/studyNotes\.lead\.map\(/);
    expect(sheet.indexOf('studyNotes.lead.map(')).toBeLessThan(sheet.indexOf('studyNotes.background.map('));
    expect(sheet.indexOf('studyNotes.background.map(')).toBeLessThan(sheet.indexOf('studyNotes.passage.map('));
    expect(sheet.indexOf('studyNotes.passage.map(')).toBeLessThan(sheet.indexOf('Your notes'));
    expect(sheet.indexOf('Your notes')).toBeLessThan(sheet.indexOf('title="Look up a word"'));
    expect(sheet).toMatch(/No study note covers \{what\}\./);
    expect(sheet).toMatch(/`Next note: verse \$\{props\.nextNote\.verse\}`/);
    expect(sheet).not.toMatch(/title="Later"/);
    expect(sheet).toMatch(/push\(\{ kind: 'search' \}\)/);
    // Every page but the verse fills the window, in the same in-tree sheet: no RN Modal.
    expect(sheet).not.toMatch(/<Modal[\s>]/);
    expect(sheet.match(/<Sheet[\s>]/g)).toHaveLength(1);
    expect(sheet).toMatch(/const onSheet = page\.kind === 'verse';/);
    expect(sheet).toMatch(/<Page\b[^>]*tone="reader"/);
    // "Psalm 23:2" comes from the canon helper, not from bookName.
    expect(sheet).toMatch(/const reference = verse \? verseReference\(/);
    expect(sheet).not.toMatch(/\$\{bookName\(verse\.book\)\} \$\{verse\.chapter\}/);
    expect(sheet).not.toMatch(/\{resource\.title\}\s*<\/Text>/);
  });

  it('the writing sheet asks before Close, the backdrop or Android Back loses a draft', () => {
    const sheet = read('src/read/HeadnoteSheet.tsx');
    expect(sheet).toMatch(/if \(!dirty\) return onClose\(\);/);
    expect(sheet).toMatch(/style=\{styles\.scrimTap\} onPress=\{leave\}/);
    expect(sheet).toMatch(/accessibilityLabel="Close" style=\{styles\.control\} onPress=\{leave\}/);
    expect(sheet).toMatch(/onRequestClose=\{picking \? \(\) => setPicking\(false\) : confirming \? keepEditing : leave\}/);
    expect(sheet).toMatch(/label="Keep editing"/);
    expect(sheet).toMatch(/useMotion\(\)/);
    expect(sheet).not.toMatch(/useReducedMotion/);
  });

  it('the editor keeps its limit, never saves blank words and says when a save failed', () => {
    const editor = read('src/ui/HeadnoteEditor.tsx');
    expect(editor).toMatch(/maxLength=\{MAX_HEADNOTE\}/);
    expect(editor).toMatch(/disabled=\{blank\}/);
    expect(editor).toMatch(/if \(blank\) return;/);
    expect(editor).toMatch(/Not saved\. Your words are still here/);
    expect(editor).toMatch(/This can&apos;t be undone\./);
  });

  it('Read writes drafts through saveDraft, closes only after a commit, and hands its hold to the routes', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).not.toMatch(/\bsaveHeadnote\(/);
    expect(flow).toMatch(/afterCommit\(saveDraft\(db, writing, words, narrowed\)\)/);
    expect(flow).toMatch(/if \(!result\.ok\) return false;/);
    expect(flow).toMatch(/guard=\{draftGuard\}/);
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/draftGuard=\{draftGuard\}/);
    expect(root).toMatch(/dispatch\(\{ type: 'dirty', dirty, overlay: true \}\)/);
  });
});

// interface-audit S13 — the illustrated Library: one stack of pages, the
// saved anchor on Read, and chapters browsed apart from the reading.
describe('the Library (interface-audit S13)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('the shelf is two illustrated columns by default, kept in meta, with the list as the alternative', () => {
    const library = read('src/library/Library.tsx');
    expect(library).toMatch(/meta\.get\(db, LAYOUT_KEY\) === 'list' \? 'list' : 'covers'/);
    expect(library).toMatch(/meta\.set\(db, LAYOUT_KEY, next\)/);
    expect(library).toMatch(/accessibilityLabel=\{p\.layout === 'covers' \? 'Show list' : 'Show covers'\}/);
    for (const tab of ['Books', 'Headnotes', 'Saved']) expect(library).toContain(`'${tab}'`);
    expect(library).toMatch(/accessibilityRole="tab"/);
    expect(library).toMatch(/underlineSelected: \{ backgroundColor: tokens\.color\.thread \}/);
    expect(library).toMatch(/useReaderPalette\(\)/);
  });

  it('a cover opens on a tap or a sideways pull, and a vertical move is left to the shelf', () => {
    const shelf = read('src/library/BookShelf.tsx');
    expect(shelf).toMatch(/\.activeOffsetX\(\[-16, 16\]\)/);
    expect(shelf).toMatch(/\.failOffsetY\(\[-10, 10\]\)/);
    expect(shelf).toMatch(/PULL_SHARE\) runOnJS\(fire\)\(\)/);
    expect(shelf).toMatch(/useMotion\(\)/);
    expect(shelf).toMatch(/numColumns=\{columns\}/);
    expect(shelf).toMatch(/const columns = shelfColumns\(layout, width, fontScale\);/);
    // The saved anchor is its own blue target in both layouts.
    expect(shelf).toMatch(/accessibilityLabel=\{`Resume \$\{book\.resume\}`\}/);
    expect(shelf.match(/accessibilityLabel=\{`Resume \$\{book\.resume\}`\}/g)).toHaveLength(2);
  });

  it('a finished book needs a book_finish, and search never scans or fetches Bible text', () => {
    const search = read('src/library/search.ts');
    expect(search).toMatch(/type = 'book_finish'/);
    expect(search).not.toMatch(/getChapter|resolveChapter|TextProvider/);
    expect(read('src/library/Library.tsx')).toMatch(/finished: finished\.has\(id\)/);
  });

  it('the saved anchor goes to Read; a browsed chapter never loads the session or seals', () => {
    const library = read('src/library/Library.tsx');
    expect(library).toMatch(/if \(intent\.kind === 'resume'\) return p\.onResume\(\)/);
    const viewer = read('src/library/ChapterViewer.tsx');
    // change-book S01: the shared "make it my reading" action is held to the same rule.
    const action = read('src/library/MakeReadingAction.tsx');
    for (const src of [library, viewer, action]) {
      expect(src).not.toMatch(/useSession|\.load\(|log\.append|logSeal|\bseal\(/);
    }
    // Only a history page reads the day's headnote, and only one about this chapter.
    expect(viewer).toMatch(/const day = reference\.mode === 'history' \? reference\.entry\.local_date : null/);
    expect(viewer).toMatch(/h && h\.book === book && h\.chapter === chapter \? h : null/);
    expect(viewer).toMatch(/attribution=\{state\.result\.attribution\}/);
    expect(viewer).not.toMatch(/text\.attribution\(\)/);
  });

  it('Back unwinds the top Library page first, and every page below it stays mounted', () => {
    const root = read('src/ui/EditionRoot.tsx');
    const handler = root.slice(root.indexOf("'hardwareBackPress'"));
    expect(handler.indexOf('libraryBack.current')).toBeGreaterThan(-1);
    expect(handler.indexOf('libraryBack.current')).toBeLessThan(handler.indexOf('onBack('));
    const library = read('src/library/Library.tsx');
    // page-transitions S02: the stack host is StackSlide; every page below the top stays mounted in its lane.
    expect(library).toMatch(/<StackSlide frames=\{stack\} active=\{props\.active\} exitable=\{leavesAsImage\}/);
    expect(read('src/ui/PageSlide.tsx')).toMatch(/importantForAccessibility=\{top \? 'auto' : 'no-hide-descendants'\}/);
    expect(library).toMatch(/backRef=\{p\.top \? p\.backRef : undefined\}/);
  });
});

// page-transitions S02 — Library and Pray slide their stacks and sections.
// Source-walking pins; test/pageMotion.test.ts drives the decisions through the real reducer.
describe('Library and Pray slides (page-transitions S02)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('a removed page leaves only as an inert image: its lane takes no touch and says nothing, in the commit that removes it', () => {
    const slide = read('src/ui/PageSlide.tsx');
    const host = slide.slice(slide.indexOf('export function StackSlide'), slide.indexOf('export function MovingRule'));
    // One non-collapsable viewport; each depth has two lanes, and only the top page's lane is live.
    expect(host).toMatch(/style=\{\[styles\.stack, styles\.viewport\]\} onLayout=\{onLayout\} collapsable=\{false\}/);
    expect(host).toMatch(/const top = here !== undefined && i === frames\.length - 1;/);
    expect(host).toMatch(/pointerEvents=\{top \? 'box-none' : 'none'\}\s*accessibilityElementsHidden=\{!top\}\s*importantForAccessibility=\{top \? 'auto' : 'no-hide-descendants'\}/);
    expect(host).toMatch(/collapsable=\{false\}\s*pointerEvents=/);
    // The image is a keyed Reanimated exit that reads the shared run, never a timer, snapshot or second copy.
    expect(host).toMatch(/<StackPage\s+key=\{slot\.serial\}/);
    // S03 recheck Q: the change is decided in render; the top is born where the change puts it.
    expect(host).toMatch(/born=\{top \? topBorn : 1\}/);
    expect(host).toMatch(/const topBorn = topBornFor\.current\.serial === top \? topBornFor\.current\.born : change === null \? 0 : change\.sign;/);
    expect(slide).toMatch(/exiting=\{exiting\}/);
    expect(slide).toMatch(/leaves \? leaveWithRun\(serial, run, phase, width\) : undefined/);
    // While the keyboard is up no page keeps an exit (review M1); a typing change blurs the field.
    expect(slide).toMatch(/const leaves = exit && !keyboardUp;/);
    expect(host).toMatch(/const typing = typingNow\(keyboard\.get\(\), focused\);/);
    expect(host).toMatch(/if \(typing && focused\?\.isConnected === true\) TextInput\.State\.blurTextInput/);
    // The image waits only until its run is rewritten (review L2); a mounted page's slide starts after its native mount.
    expect(slide).toMatch(/sameRun\(r, a\.began as RunShape\)/);
    expect(host).toMatch(/if \(change\.kind !== 'pop' && start === 0\) \{/);
    expect(host).toMatch(/if \(current\.current\?\.gen !== g\) return;\s*phase\.value = withTiming/);
    expect(slide).toMatch(/defineAnimation<AnimationObject<number>>/);
    expect(slide).not.toMatch(/captureRef|makeImageFromView|snapshot\(/);
    // Only the top page, on screen, with motion and an editor-free page, may leave as an image.
    expect(host).toMatch(/exit=\{top && active && !reduced && canExit\(here\)\}/);
    // A focused field, reduction, background, an outer slide, a hidden or just-shown stack: the change lands.
    expect(host).toMatch(/TextInput\.State\.currentlyFocusedInput\(\)/);
    expect(host).toMatch(/blocked: outerMoving\(\),/);
    expect(host).toMatch(/reduce: reduced \|\| AppState\.currentState === 'background',/);
    expect(host).toMatch(/if \(reduced \|\| !active\) settle\(\);/);
    expect(host).toMatch(/AppState\.addEventListener\('change', \(\) => settle\(\)\)/);
    expect(host).toMatch(/if \(osMotion\.get\(\)\) settle\(\);/);
    // Settle poses the committed top and re-sends the poses; completions are guarded by generation.
    expect(host).toMatch(/run\.value = rest\(settled\.current\);\s*repose\(\);/);
    expect(host).toMatch(/if \(current\.current\?\.gen !== g\) return;/);
    expect(host).toMatch(/if \(!flag\.get\(\)\) repose\(\);/);
    expect(host).not.toMatch(/dispatch|onPress=/);
    expect(slide).not.toMatch(/Math\.random/);
    // The stack's gestures fail under its own slide or an outer one.
    expect(host).toMatch(/<SlideRun\.Provider value=\{nestedRun\}>/);
  });

  it('Library and Pray use the stack host; editors never leave as an image', () => {
    const library = read('src/library/Library.tsx');
    const pray = read('src/prayer/Pray.tsx');
    expect(library).toMatch(/const leavesAsImage = \(frame: Frame\) => !\(frame\.key === 'chapter' && parseChapterFrame\(frame\.id \?\? ''\)\?\.mode === 'history'\);/);
    expect(pray).toMatch(/const leavesAsImage = \(frame: Frame\) => frame\.key !== 'prayer';/);
    for (const code of [library, pray]) expect(code).not.toMatch(/stack\.map\(/);
    // Top-only refs and targets, as before.
    expect(library).toMatch(/backRef=\{p\.top \? p\.backRef : undefined\}/);
    expect(library).toMatch(/const titled = top \? titleRef : undefined;/);
    expect(pray).toMatch(/targets=\{top \? targets\.current : null\}/);
    // Save, discard and delete stay the form's own handlers, never animation callbacks.
    const slide = read('src/ui/PageSlide.tsx');
    expect(slide).not.toMatch(/savePoint|stopPoint|discard\(|deletePoint/);
  });

  it('the sections slide under a fixed header and row; the rule travels between measured labels', () => {
    const library = read('src/library/Library.tsx');
    const home = library.slice(library.indexOf('function LibraryHome'), library.indexOf('/** A headnote opens the sealed day'));
    expect(home).toMatch(/const sections = usePageSlide\(String\(tab\), SECTION_KEYS, !still, !mountedSections\.current\.has\(tab\), blocked\);/);
    // A first visit mounts in the commit that selects it (review L1).
    expect(home).toMatch(/const shows = \(i: TabIndex\) => seen\[i\] \|\| tab === i;/);
    for (const i of ['1', '2', 'TAPESTRIES']) expect(home).toContain(`{shows(${i}) ? (`);
    expect(home).toMatch(/const still = !p\.active \|\| !wasActive\.current \|\| !top;/);
    expect(home).toMatch(/<SlideLayer slide=\{sections\} style=\{styles\.fill\} ribbon=\{false\}>/);
    for (const id of ['0', '1', '2', '3']) expect(home).toContain(`<SlideSection slide={sections} id="${id}"`);
    // Selection stays immediate on the Pressable; the static line shows until the labels are measured.
    expect(home).toMatch(/onPress=\{\(\) => select\(i as TabIndex\)\}/);
    expect(home).toMatch(/accessibilityState=\{\{ selected \}\}/);
    expect(home).toMatch(/selected && !rule && \[styles\.underlineSelected/);
    expect(home).toMatch(/<MovingRule slide=\{sections\} spans=\{spans\} selected=\{tab\}/);
    expect(library).toMatch(/tab: \{ minHeight: tokens\.control\.minTarget/);
    expect(library).toMatch(/tabSelected: \{ fontFamily: tokens\.font\.display, color: tokens\.color\.thread, fontWeight: '700' \}/);
    const slide = read('src/ui/PageSlide.tsx');
    // A section is laid out only while shown or named by the running pair.
    // The section being left stays laid out in the change commit (review M2).
    expect(slide).toMatch(/const laidOut = shown \|\| sliding \|\| wasShown\.current;/);
    expect(slide).toMatch(/style=\{\[style, !laidOut && \(restStyle \?\? styles\.gone\)\]\}/);
    // The rule rides the section slide's own progress, between the latest measures (device item 1).
    expect(slide).toMatch(/r\.from >= 0 \? ruleAt\(at\(r\.from\), at\(r\.to\), progressAt\(phase\.value, r\)\) : at\(r\.settled\)/);
    expect(slide).toMatch(/pointerEvents="none"\s*accessibilityElementsHidden\s*importantForAccessibility="no-hide-descendants"\s*\/>/);
  });

  it('chapter cells take the contact thread from their own pressed state, without changing selection', () => {
    const library = read('src/library/Library.tsx');
    const grid = library.slice(library.indexOf('<View style={styles.grid}'), library.indexOf('<RuledRow icon="info"'));
    expect(grid).toMatch(/onPress=\{\(\) => p\.openChapter\(\{ book, chapter: c \}\)\}/);
    expect(grid).toMatch(/accessibilityState=\{\{ selected: current \}\}/);
    expect(grid).toMatch(/\{current \? null : <PressThread pressed=\{pressed\} \/>\}/);
    expect(grid).not.toMatch(/onPressIn|onPressOut|onLongPress/);
  });
});

// page-transitions S03 — Settings and Memory replace one page with the next
// inside one window; navigation rows, Back and the gear draw a contact thread.
describe('Settings and Memory pages (page-transitions S03)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));
  const knot = () => read('src/settings/Settings.tsx');

  it('one transparent modal moved by Android\'s own animation; the window rests in place (the single native route)', () => {
    const k = knot();
    expect(k.match(/<Modal\s/g)).toHaveLength(1);
    expect(k).toMatch(/<Modal\s+visible=\{mounted\}\s+animationType=\{reduced \? 'none' : 'slide'\}\s+transparent\s+onRequestClose=\{requestBack\}\s+onShow=\{shown\}\s+onDismiss=\{dismissed\}\s*>/);
    // One route, no switch: the worklet window slide and its driver are gone.
    expect(k).not.toMatch(/WINDOW_SLIDE|NATIVE|WINDOW_ORDER|SHOW_FALLBACK_MS|windowSlide|useWindowSlide|SlideLayer|SlidePane/);
    expect(read('src/ui/PageSlide.tsx')).not.toMatch(/useWindowSlide|WindowSlide\b|knownHeight/);
    // Latency fix: the Modal mounts in the opening commit (no effect step).
    expect(k).toMatch(/const \[mounted, setMounted\] = useState\(open\);\s*if \(open && !mounted\) setMounted\(true\);/);
    expect(k).not.toMatch(/setWindowKey|usePageSlide\(/);
    expect(k).toMatch(/const MemoIndex = memo\(SettingsIndex\);/);
    expect(k).toMatch(/<MemoIndex\s/);
    // The gesture root, status bar, one safe-area owner (the Page) and the modal flag stay inside the window.
    const inWindow = k.slice(k.indexOf('<GestureHandlerRootView'), k.indexOf('</GestureHandlerRootView>'));
    expect(inWindow).toMatch(/<StatusBar /);
    expect(inWindow).toMatch(/pointerEvents=\{open \? 'auto' : 'none'\}/);
    expect(inWindow).toMatch(/importantForAccessibility=\{open \? 'auto' : 'no-hide-descendants'\}/);
    expect(inWindow).toMatch(/\{windowBody\}/);
    const body = k.slice(k.indexOf('const windowBody = ('), k.indexOf('return (\n    // One window'.replace('\n', k.includes('\r\n') ? '\r\n' : '\n')));
    expect(body).toMatch(/accessibilityViewIsModal/);
    expect(body).toMatch(/<Page[\s>]/);
    expect(body).toMatch(/<PageSwap /);
    expect(k).not.toMatch(/useSafeAreaInsets/);
    // onShow starts nothing: it only moves focus to the title.
    expect(k).toMatch(/const shown = useCallback\(\(\) => \{\s*focusOn\(titleRef\);\s*\}, \[\]\);/);
  });

  it('the close from the index hides the Modal at once; its bookkeeping runs once on dismiss or its fallback', () => {
    const k = knot();
    expect(k).toMatch(/const DISMISS_FALLBACK_MS = 400;/);
    expect(k).toMatch(/departing\.current = true;\s*exitBack\.hold\(\);\s*setMounted\(false\);\s*const late = setTimeout\(dismissed, DISMISS_FALLBACK_MS\);\s*return \(\) => clearTimeout\(late\);/);
    expect(k).toMatch(/const dismissed = useCallback\(\(\) => \{\s*if \(departing\.current && !settingsRef\.current\.open\) closed\(\);/);
    // A reopen during the exit drops the hand-off and gives Back back to Settings.
    expect(k).toMatch(/if \(departing\.current\) \{\s*\/\/[^\n]*\n\s*departing\.current = false;\s*handOff\.current = null;\s*exitBack\.release\(\);/);
    // closed() still runs the hand-off once (departing is cleared first).
    expect(k).toMatch(/const closed = useCallback\(\(\) => \{\s*departing\.current = false;\s*exitBack\.release\(\);/);
  });

  it('device FAIL B4: hardware Back during the exit is swallowed, by a listener held only for the exit', () => {
    const k = knot();
    expect(k).toMatch(/exitBackRef\.current \?\?= exitBackGuard\(BackHandler\);/);
    // Held at the departure only; released by closed(), a reopen and unmount.
    expect(k.match(/exitBack\.hold\(\)/g)).toHaveLength(1);
    expect(k.match(/exitBack\.release\(\)/g)).toHaveLength(3);
    expect(k).toMatch(/useEffect\(\(\) => \(\) => exitBack\.release\(\), \[exitBack\]\);/);
    const motion = read('src/ui/pageMotion.ts');
    expect(motion).toMatch(/sub = source\.addEventListener\('hardwareBackPress', \(\) => true\);/);
  });

  it('closing runs the hand-off, the attention refresh and the scroll unlock exactly once, after the window has gone', () => {
    const k = knot();
    const closed = k.slice(k.indexOf('const closed = useCallback('), k.indexOf('const wasOpen = useRef(false);'));
    expect(closed).toMatch(/setMounted\(false\);/);
    expect(closed).toMatch(/setScrollEnabled\(true\);/);
    expect(closed).toMatch(/refreshOpenerAttention\(\);/);
    expect(closed).toMatch(/const next = handOff\.current;\s*handOff\.current = null;[\s\S]*?if \(next\) requestAnimationFrame\(next\);/);
    expect(k.match(/requestAnimationFrame\(next\)/g)).toHaveLength(1);
    // Review L1: a restore's flag never outlives the visit.
    expect(closed).toMatch(/restoring\.current = false;/);
    // Only an ordinary close from the index departs; the departure ends on dismiss (or its fallback).
    expect(k).toMatch(/const departs = windowDeparts\(lastOpen\.current, \{/);
    expect(k).toMatch(/restoring: restoring\.current/);
    // A reopen during the departure drops the pending hand-off: no stale action after it.
    expect(k).toMatch(/if \(departing\.current\) \{[\s\S]{0,200}handOff\.current = null;/);
    // change-book and appearance still hand off through the same once-after-close path.
    expect(k).toMatch(/const toChangeBook = useCallback\(\(\) => \{\s*handOff\.current = onChangeBook;\s*close\(\);/);
    expect(k).toMatch(/onRestored=\{restored\}/);
    // Still one knot_open per visit, logged on show, never by motion.
    expect(k.match(/type: 'knot_open'/g)).toHaveLength(1);
  });

  it('device fixes: Back belongs to the opening window, every entrance slides, the index keeps its place, a tap clears before the page leaves', () => {
    const k = knot();
    // Fix 5: until Android shows the window, Back reaches the activity; Settings' listener takes it first.
    expect(k).toMatch(/if \(!open && !mounted\) return;\s*const sub = BackHandler\.addEventListener\('hardwareBackPress', \(\) => \{\s*requestBack\(\);\s*return true;/);
    // Fix 3: a fresh entrance resets `instant`, so onShow or the fallback, whichever is first, slides.
    expect(k).not.toMatch(/instant\.current/);
    // Fix 6: the index's scroll is kept across a page and back.
    expect(k).toMatch(/onScroll=\{settings\.page === null \? onIndexScroll : undefined\}/);
    expect(k).toMatch(/initialScroll=\{settings\.page === null \? indexScroll\.current : 0\}/);
    const page = read('src/ui/Page.tsx');
    expect(page).toMatch(/own\.current\?\.scrollTo\(\{ y: start\.current, animated: false \}\)/);
    // Fix 7 (recheck T): the row lets its press go, then acts two frames later; Settings' go is immediate.
    expect(k).toMatch(/const go = useCallback\(\(page: SettingsPage\) => dispatch\(\{ type: 'open', page \}\), \[\]\);/);
    const controls = read('src/ui/controls.tsx');
    expect(controls).toMatch(/setReleased\(true\);\s*requestAnimationFrame\(\(\) =>\s*requestAnimationFrame\(\(\) => \{\s*busy\.current = false;\s*setReleased\(false\);\s*latest\.current\(\);/);
    expect(controls).toMatch(/const pressed = held && !press\.released;/);
    // Review L2: no render-time writes of the last open state or summary.
    expect(k).toMatch(/useLayoutEffect\(\(\) => \{\s*if \(open\) lastOpen\.current = settings;/);
    expect(k).toMatch(/useLayoutEffect\(\(\) => \{\s*if \(openSummary\) lastSummary\.current = openSummary;/);
    // Review L6: the night thread by palette name.
    expect(read('src/ui/PageSlide.tsx')).toMatch(/paletteName\(palette\) === 'night'/);
  });

  it('index and destination replace each other from accepted reduceSettings values; private pages and drafts leave no image', () => {
    const k = knot();
    expect(k).toMatch(/const page = settingsPageAt\(settings\);/);
    expect(k).toMatch(/<PageSwap pageKey=\{page\.key\} depth=\{page\.depth\} active=\{open\} leaves=\{settingsLeaves\(settings\)\}>/);
    // Dirty Back, Keep editing and Discard stay in this window, as reducer actions.
    expect(k).toMatch(/dispatch\(\{ type: 'stay' \}\)/);
    expect(k).toMatch(/dispatch\(\{ type: 'discard' \}\)/);
    const motion = read('src/ui/pageMotion.ts');
    expect(motion).toMatch(/export const PRIVATE_SETTINGS: readonly SettingsPage\[\] = \['translation', 'backup', 'reset', 'support'\];/);
    expect(motion).toMatch(/return nav\.open && !nav\.dirty && nav\.confirm === null && \(nav\.page === null \|\| !PRIVATE_SETTINGS\.includes\(nav\.page\)\);/);
    // No settings write in motion code: the page host and window slide only read state.
    const slide = read('src/ui/PageSlide.tsx');
    const swap = slide.slice(slide.indexOf('export function PageSwap'), slide.indexOf('export function MovingRule'));
    expect(swap).toMatch(/^export function PageSwap/);
    for (const code of [swap, motion]) expect(code).not.toMatch(/meta\.set|log\.write|dispatch\(|setSittingLength/);
  });

  it('the page host keeps one live page; the page left goes from React at once and only its image leaves', () => {
    const slide = read('src/ui/PageSlide.tsx');
    const swap = slide.slice(slide.indexOf('export function PageSwap'), slide.indexOf('export function MovingRule'));
    expect(swap.match(/<StackPage /g)).toHaveLength(1);
    expect(swap).toMatch(/<StackPage key=\{serial\} serial=\{serial\} motion=\{motion\} pose=\{pose\} exit=\{exit\} born=\{born\}>/);
    // Review M1: two lanes; only the live page's takes touch and speech, the other holds only a leaving image.
    expect(swap).toMatch(/const lane = swapLane\(serial\);/);
    expect(swap).toMatch(/pointerEvents=\{l === lane \? 'box-none' : 'none'\}/);
    expect(swap).toMatch(/accessibilityElementsHidden=\{l !== lane\}/);
    expect(swap).toMatch(/importantForAccessibility=\{l === lane \? 'auto' : 'no-hide-descendants'\}/);
    expect(swap).toMatch(/\{l === lane \? \(\s*<StackPage /);
    // Device fix 2: the change is decided in the render that draws the new page, which sits at rest when it lands.
    expect(swap).toMatch(/const sign = changing\s*\? pageChange\(/);
    // Latency fix: the page host's seam mounts with its first sliding change, not with the window.
    expect(swap).toMatch(/const edgeOn = edgeShown\.current \|\| sign !== null;/);
    expect(swap).toMatch(/\{artwork && edgeOn \? <SlideEdge /);
    expect(slide).toMatch(/born === undefined \? placeAt\(serial, r, width\.value, t\) : swapPlaceAt\(serial, r, width\.value, t, born\)/);
    expect(swap).toMatch(/const exit = active && !reduced && leaves;/);
    // The serial is derived from the committed page (pure), committed in a layout effect.
    expect(swap).toMatch(/const serial = pageKey === committed\.current\.key \? committed\.current\.serial : committed\.current\.serial \+ 1;/);
    // Lands on: hidden, just shown, an outer slide, reduction or the background, typing, a page that may not leave, no width.
    expect(swap).toMatch(/blocked: outerMoving\(\),/);
    expect(swap).toMatch(/reduce: reduced \|\| AppState\.currentState === 'background',/);
    expect(swap).toMatch(/leaves: lastExit\.current,/);
    // New pages start two frames after their commit; settle on reduction, hiding, background and unmount.
    expect(swap).toMatch(/requestAnimationFrame\(\(\) => \{\s*pending\.current = requestAnimationFrame\(go\);/);
    expect(swap).toMatch(/if \(reduced \|\| !active\) settle\(\);/);
    expect(swap).toMatch(/AppState\.addEventListener\('change', \(\) => settle\(\)\)/);
    expect(swap).toMatch(/<SlideMoving\.Provider value=\{anyMoving\}>/);
  });

  it('Memory derives its page from the committed screen, keeps one go, its focus, Back and the review isolated', () => {
    const m = read('src/memory/MemoryModal.tsx');
    expect(m).toMatch(/const at = memoryPageAt\(/);
    expect(m.match(/<PageSwap /g)).toHaveLength(1);
    expect(m).toMatch(/<PageSwap pageKey=\{at\.key\} depth=\{at\.depth\} active=\{active\} leaves=\{at\.depth !== null\}>/);
    // The reviewers sit inside the same host, so leaving for one leaves no image over it.
    expect(m.indexOf('<PageSwap ')).toBeLessThan(m.indexOf("{screen.kind === 'review' || screen.kind === 'early' ? ("));
    expect(m.match(/const go = useCallback\(/g)).toHaveLength(1);
    expect(m).toMatch(/backRef\.current = back;/);
    expect(m).toMatch(/AccessibilityInfo\.setAccessibilityFocus\(handle\)/);
    expect(m).toMatch(/if \(fromReview\.current && screen\.kind === 'home'\)/);
    const motion = read('src/ui/pageMotion.ts');
    expect(motion).toMatch(/case 'browse':\s*return \{ key: 'browse', depth: 1 \};/);
  });

  it('navigation rows, Back and the gear tint at contact and draw the thread; disabled and danger controls draw none', () => {
    const controls = read('src/ui/controls.tsx');
    const row = controls.slice(controls.indexOf('export function RuledRow'), controls.indexOf('interface LabelledFieldProps'));
    const icon = controls.slice(controls.indexOf('export function IconButton'), controls.indexOf('interface RuledRowProps'));
    expect(row).toMatch(/\{pressed && !disabled && !danger \? <PressThread pressed \/> : null\}/);
    expect(icon).toMatch(/\{pressed && !disabled \? <PressThread pressed \/> : null\}/);
    expect(row).toMatch(/pressed && !press\.released && !disabled && \[styles\.rowPressed, t\?\.pressed\]/);
    expect(icon).toMatch(/pressed && !disabled && \(t \? t\.pressed : styles\.iconButtonPressed\)/);
    expect(controls).toMatch(/pressed: \{ backgroundColor: p\.soft \}/);
    // No new handler, delay or responder: the thread follows Pressable's own pressed state.
    for (const code of [row, icon]) {
      expect(code).not.toMatch(/onPressIn|onPressOut|delayLongPress|unstable_pressDelay|onLongPress/);
      expect(code.match(/onPress=\{/g)).toHaveLength(1);
    }
    // The row's one handler lets the press go, then calls the caller's (S03 recheck T).
    expect(row).toMatch(/onPress=\{press\.onPress\}/);
    expect(icon).toMatch(/onPress=\{onPress\}/);
    // The header Back is an IconButton, so it carries the same contact.
    expect(read('src/ui/Page.tsx')).toMatch(/<IconButton accessibilityLabel=\{backLabel\} onPress=\{onBack\}>/);
  });
});

// interface-audit S14 — finishing a reading. Source-walking approximations (no
// renderer, AGENTS.md); test/session.test.ts and test/dismissalReadiness.test.ts
// cover the behaviour itself.
describe('finishing a reading (interface-audit S14)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('Flow animates the new row and silences reminders only after the seal commits, and reports a failure', () => {
    const flow = read('src/read/Read.tsx');
    const handler = flow.slice(flow.indexOf('const handleSeal = useCallback'), flow.indexOf('const rehearsal = useSealRehearsal'));
    expect(handler).toMatch(/await session\.seal\(db, log, text, today, \{ readingId: session\.readingId \}\)/);
    const failed = handler.indexOf('if (!result.ok)');
    expect(failed).toBeGreaterThan(-1);
    expect(handler.indexOf('setSealError(result.message)')).toBeGreaterThan(failed);
    for (const after of ['setJustSealedOn(today)', 'notifier.cancelToday(today)']) {
      expect(handler.indexOf(after), after).toBeGreaterThan(failed);
    }
    // No new reading on the sealed day: the reading guards are not re-armed after a seal.
    expect(handler).not.toMatch(/readingStartLogged\.current = false/);
    expect(flow).toMatch(/<SealZone[\s\S]*busy=\{session\.sealing\}[\s\S]*error=\{sealError\}/);
  });

  it('completion shows from the committed seal; offers sit beside it and only the reader resolves them', () => {
    const flow = read('src/read/Read.tsx');
    // end-of-book S03: nothing waits on a terminal flag now that Go to Memory has gone; the journal's rows show once sealed.
    expect(flow).not.toMatch(/terminalReady|isDismissalReady/);
    expect(read('src/read/DismissalZone.tsx')).toMatch(/\{sealed \? \(\s*<>\s*\{justFinishedBook \? \(/);
    expect(flow).not.toMatch(/SrbaiZone|YearReviewZone|getPendingReport|isSrbaiDue|isYearReviewDue/);
    expect(flow).not.toMatch(/meta\.set\(db, 'year_review_shown'/);
    expect(flow).not.toMatch(/AppState[\s\S]{0,200}(year_review_shown|markApplied|saveSrbai|markLadderResponded)/);
    // The journal's cloth is the sealed chapter's own (on a finishing day, the finished book's).
    expect(flow).toMatch(/<DismissalZone\s+book=\{session\.book\}\s+chapter=\{session\.chapter\}/);
    expect(flow).not.toMatch(/deriveBolt|WeaveZone/);
  });

  it('the seal has a visible floor, hold feedback, a cancellation note, an accessible target and a press guard', () => {
    const seal = read('src/read/SealZone.tsx');
    expect(seal).toMatch(/The seal opens when you reach the last verse\./);
    expect(seal).toMatch(/Keep holding/);
    expect(read('src/read/sealFlightMath.ts')).toMatch(/Released early\. Nothing was sealed\./);
    // seal-flow S01: two taps is a remembered choice in Settings, not a daily link.
    expect(seal).not.toMatch(/Use two taps instead|Seal today"|twoTapConfirmRow|twoTapLink/);
    expect(seal).toMatch(/if \(firing\.current \|\| sealed \|\| busy \|\| !canSeal\) \{\s*if \(!sealed\) unwind\(\);\s*return;/);
    // Success is felt only once the seal resolves true (or a rehearsal finishes), never on a prop change.
    // seal-flow S03: already sealed by another route resolves 'already': the sealed row, no new success signal.
    expect(seal).toMatch(/if \(ok === false\) unwind\(\);\s*\/\/[^\n]*\n\s*else if \(ok !== 'already'\) void Haptics\.notificationAsync\(Haptics\.NotificationFeedbackType\.Success\)/);
    expect(seal.match(/Haptics\.notificationAsync/g)).toHaveLength(1);
    expect(seal).not.toMatch(/wasSealed/);
    // The hold pill is itself an accessible button, with a two-tap action.
    const hold = seal.slice(seal.indexOf('<GestureDetector'), seal.indexOf('</GestureDetector>'));
    expect(hold).toMatch(/accessibilityRole="button"/);
    expect(hold).toMatch(/accessibilityLabel="Seal today's reading"/);
    // seal-flow S01: an accessibility activation (TalkBack, a keyboard) takes the direct route, no timed hold.
    expect(hold).toMatch(/onAccessibilityAction=\{\(\) => tap\(true\)\}/);
    // A failure is announced and the line unwinds for a retry (seal-flow S02: one always-mounted feedback line).
    expect(seal).toMatch(/const feedback = sealed \? '' : error \? error : \(holdNote\(cancelled\) \?\? \(!canSeal \? floorNote : ''\)\);/);
    expect(seal).toMatch(/accessibilityLiveRegion="polite"[\s\S]{0,120}\{feedback\}/);
  });

  it('seal-flow S01: the remembered gesture picks one labelled target; two taps confirm through the guarded submit', () => {
    const seal = read('src/read/SealZone.tsx');
    const flow = read('src/read/Read.tsx');
    const more = read('src/settings/SettingsPages.tsx');
    // The preference comes from the provider; the face and the tap route are the pure decisions.
    expect(seal).toMatch(/const \{ palette, sealGesture, artwork \} = useAppearance\(\);/);
    expect(seal).toMatch(/const face = sealFace\(sealGesture, direct, armed\);/);
    // The confirm guard reads the arm time from a plain clock (no randomness), kept in a ref.
    expect(seal).toMatch(/const action = sealAction\(sealGesture, direct \|\| assistive, armed, armed \? Date\.now\(\) - armedAt\.current : undefined\);/);
    expect(seal).toMatch(/if \(canSeal && !busy && !sealed\) \{\s*armedAt\.current = Date\.now\(\);\s*setArmed\(true\);\s*AccessibilityInfo\.announceForAccessibility\('Confirm seal\. Cancel is below\.'\);\s*\}\s*\} else if \(action === 'submit'\) \{\s*triggerSuccess\(false\);/);
    expect(seal).toContain("'Confirm seal'");
    // One labelled target at a time: either the held gesture or a button, never both on one press.
    expect(seal).toMatch(/const interactive = face !== 'hold';/);
    expect(seal.match(/accessibilityLabel=\{face === 'confirm' \? 'Confirm seal' : "Seal today's reading"\}/g)).toHaveLength(1);
    const hold = seal.slice(seal.indexOf('<GestureDetector'), seal.indexOf('</GestureDetector>'));
    expect(hold).not.toMatch(/onPress=/);
    // Cancel's room is kept under the face; idle it is a plain spacer, never a hidden control (no keyboard stop).
    // seal-flow S03: the frozen row keeps the idle spacer, so its height holds while the journal slides in.
    expect(seal).toMatch(/\(!sealed \|\| frozen\) && sealGesture === 'two' \? \(\s*armed && !sealed \? \(\s*<View style=\{styles\.cancelSlot\}>\s*<ActionButton\s+label="Cancel"/);
    expect(seal).toMatch(/\) : \(\s*<View style=\{styles\.cancelSlot\} accessible=\{false\} importantForAccessibility="no-hide-descendants" \/>/);
    expect(seal.match(/label="Cancel"/g)).toHaveLength(1);
    // After Cancel, focus goes back to the face.
    expect(seal).toMatch(/setArmed\(false\);\s*\/\/[^\n]*\n\s*requestAnimationFrame\(\(\) => focusOn\(faceRef\)\);/);
    expect(seal).toMatch(/<Pressable\s+ref=\{faceRef\}/);
    // A pending second tap is dropped on refusal (the submit clears it), identity, tab, preference and background.
    expect(seal).toMatch(/setCancelled\(null\);\s*setArmed\(false\);\s*Promise\.resolve\(onSeal\(held\)\)/);
    // S02 fix 10: the last hold's line goes with them.
    expect(seal).toMatch(/useEffect\(\(\) => \{\s*setArmed\(false\);\s*setCancelled\(null\);\s*\}, \[identity, visible, sealGesture\]\);/);
    expect(seal).toMatch(/if \(state !== 'active'\) setArmed\(false\);/);
    expect(flow).toMatch(/const sealIdentity = `\$\{dbId\}\|\$\{today\}\|\$\{session\.readingId\}\|\$\{settingsVisit\}`;/);
    // Any sheet over Read (translation, verse, headnote, Aa/light, What's new) counts as hidden.
    // seal-flow S03: and the journal page over the passage counts as hidden too (passageLive).
    expect(flow).toMatch(/identity=\{sealIdentity\}[\s\S]{0,160}visible=\{passageLive && !competingSheetOpen && !appearance\.pickerOpen && !overlayOpen\}/);
    expect(flow).toMatch(/const passageLive = active && pageKey === 'passage';/);
    // study-notes S01: the verse sheet competes only on a full page; docked notes leave Read live.
    expect(flow).toMatch(/const studyFullPage = contextVerse !== null && !verseStudy\.docked;/);
    expect(flow).toMatch(/const competingSheetOpen = headnoteOpen \|\| studyFullPage \|\| translationOpen;/);
    // study-notes S03: Reading options is one boolean.
    expect(read('src/ui/Appearance.tsx')).toMatch(/const \[pickerOpen, setPickerOpen\] = useState\(false\);/);
    expect(read('src/ui/Appearance.tsx')).toMatch(/\s pickerOpen,\r?\n\s*openPicker,\r?\n\s*closePicker,/);
    expect(read('src/ui/EditionRoot.tsx')).toMatch(/overlayOpen=\{launched && \(sessionStatus === 'ready' \|\| sessionStatus === 'choosing'\) && whatsNew\.length > 0\}/);
    expect(flow).toMatch(/const handleSettings = useCallback\(\(\) => openSettingsFromRead\(\), \[openSettingsFromRead\]\);/);
    expect(flow).toMatch(/onSettings=\{handleSettings\}/);
    // The choice is a ruled Settings row after Sitting length, showing the current value.
    expect(more.indexOf('page="sealGesture"')).toBeGreaterThan(more.indexOf("rowRef={row('length')}"));
    expect(more.indexOf('page="sealGesture"')).toBeLessThan(more.indexOf('page="reminder"'));
    // The memoised index reads no context: Knot passes the label, as it does lightLabel.
    expect(more).toMatch(/page="sealGesture" detail=\{sealGestureLabel\}/);
    const index = more.slice(more.indexOf('export function SettingsIndex('), more.indexOf('function Group('));
    expect(index).not.toMatch(/useAppearance\(/);
    expect(read('src/settings/Settings.tsx')).toMatch(/sealGestureLabel=\{SEAL_GESTURE_LABEL\[appearance\.sealGesture\]\}/);
    expect(more).toMatch(/sealGesture: 'Seal gesture'/);
    expect(more).toMatch(/sealGesture: 'check'/);
    // No retired experiment returns with it.
    expect(seal).not.toMatch(/\bsealMode\b/);
    expect(read('src/ui/sealGesture.ts')).not.toMatch(/\bsealMode\b|lab\//);
  });

  it('once sealed, the hold pill leaves the tree on a JS timer, not only by an animated fade', () => {
    const seal = read('src/read/SealZone.tsx');
    // A day that loads sealed starts with the pill gone; a seal made just now (the
    // seal remounts over the journal, seal handoff variant A) fades it out first.
    expect(seal).toMatch(/const settled = sealed && \(!sealedJustNow \|\| reducedMotion\);/);
    expect(seal).toMatch(/const \[pillGone, setPillGone\] = useState\(settled\)/);
    expect(seal).toMatch(/const sealFade = useSharedValue\(settled \? 1 : 0\);/);
    // seal-flow S03: the journal link replaces the pill at once; only the rehearsal still fades.
    expect(seal).toMatch(/if \(linked \|\| reducedMotion\) \{\s*sealFade\.value = 1;\s*leave\(\);\s*return;\s*\}[\s\S]{0,120}afterFirstFrame\(\(\) => \{\s*sealFade\.value = withTiming\(1, \{ duration: FADE_MS \}\);\s*id = setTimeout\(leave, FADE_MS\);/);
    expect(seal).toMatch(/\{pillGone \? null : interactive \? \(/);
    // While frozen, the face stays and the scroll is freed (the gesture is gone).
    expect(seal).toMatch(/if \(frozen\) \{[\s\S]{0,260}sealFade\.value = 0;\s*setPillGone\(false\);\s*setHolding\(false\);\s*scrollLockRef\.current\(false\);\s*return;/);
    // An unsealed day brings it back.
    expect(seal).toMatch(/if \(!sealed\) \{\s*setPillGone\(false\);/);
  });

  it('the end of a reading offers a note, reading again, contents and the next book', () => {
    const zone = read('src/read/DismissalZone.tsx');
    // save-merge S03: the book-end offer's Done went with the offer.
    for (const label of ['Reading sealed', 'Write a headnote', 'Read again', 'Contents of', '<NextBook ']) {
      expect(zone, label).toContain(label);
    }
    expect(zone).not.toMatch(/ReportPrompt|pendingReport|Read the experiment report/);
  });

  // edition-fidelity-complete S02 — the mockup's clean Reading journal (js/finish.js).
  it('the reading journal is date, the singular chapter title, the cloth and its rows', () => {
    const zone = read('src/read/DismissalZone.tsx');
    const order = [
      '{journalDate(day)}',
      '{readingLabel}',
      '<BookCloth book={book} chapter={chapter} animate={animateCloth} /> : <Ornament kind="head" />',
      'Reading sealed',
      'title="Write a headnote" detail="A thought to return to"',
      'title="Read again" detail={readingLabel}',
    ];
    let at = -1;
    for (const part of order) {
      const next = zone.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
    expect(zone).toMatch(/const \{ palette, artwork \} = useAppearance\(\)/);
    // The clutter the mockup has none of.
    expect(zone).not.toMatch(/% through|Now close the app|chapterCount/);
    // The next book only when a book was finished; the book end offers no verses (save-merge S03).
    expect(zone).toMatch(/row === 'next' && justFinishedBook && \(pendingReading \|\| needsNextBookPick \|\| rechoosing\) \?/);
    expect(zone).not.toMatch(/bookEndOffer/);
    // Psalm, never Psalms, in the journal and Read again.
    const flow = read('src/read/Read.tsx');
    const label = flow.slice(flow.indexOf('const sealedLabel ='), flow.indexOf('return (', flow.indexOf('const sealedLabel =')));
    expect(label).not.toMatch(/\bbookName\(/);
    expect(label).toMatch(/readingTitle\(session\)/);
    expect(read('src/read/readingTitle.ts')).toMatch(/const name = chapterBookName\(r\.book\);/);
    // The due row's Memory link is the Memory tab, through the same select as the tab bar.
    expect(read('src/ui/EditionRoot.tsx')).toMatch(/<Read [\s\S]*?onMemory=\{openMemory\}/);
  });

  it('the cloth stitches its closing row only on a fresh seal and prints the seal strand in gold', () => {
    const binding = read('src/ui/art/Binding.tsx');
    expect(binding).toMatch(/export function BookCloth\b/);
    expect(binding).toMatch(/<Engraving reference=\{reference\} cloth=\{dye\}/);
    expect(binding).toMatch(/if \(played\.current \|\| !animate \|\| reduced\)/);
    expect(binding).not.toMatch(/Math\.random/);
    const flow = read('src/read/Read.tsx');
    // seal-flow S03: only a fresh seal's journal visit weaves its band, once (sealPage.ts holdsPriorBands).
    expect(flow).toMatch(/animateCloth=\{holdsPriorBands\(page\)\}/);
  });

  it('dictionary words in Scripture are tinted, never underlined (S02)', () => {
    const scripture = read('src/read/ScriptureZone.tsx');
    expect(scripture).not.toMatch(/textDecoration/);
    expect(scripture).toMatch(/accessibilityRole="link"[\s\S]{0,400}style=\{\{ color: palette\.accent \}\}/);
    expect(scripture).toMatch(/onOpenTerm\?\.\(term\.articleId, verse\)/);
  });

  it('Make this my reading goes through the validated command, says when, and has cancel, failure and success', () => {
    // change-book S01: the state machine lives in the shared action now.
    const viewer = read('src/library/MakeReadingAction.tsx');
    expect(viewer).toMatch(/previewReadingChange\(\{ book, chapter \}\)/);
    expect(viewer).toMatch(/makeReading\(\{ book, chapter \}, change\.preview\.token\)/);
    expect(viewer).toMatch(/when === 'today'/);
    expect(viewer).toMatch(/label="Cancel"/);
    expect(viewer).toMatch(/step: 'failed'/);
    expect(viewer).toMatch(/step: 'done'/);
    expect(viewer).not.toMatch(/meta\.set\(|current_book|current_chapter/);
    // A result belongs to the page that asked: a stale page ignores it, and a throw ends in failed.
    expect(viewer).toMatch(/if \(changeKey\.current !== key\) return;/);
    expect(viewer).toMatch(/\.catch\(\(\) =>/);
  });

  it('change-book S01: another book\'s page makes it the reading through the shared action; the current book\'s page offers the shelf', () => {
    const viewer = read('src/library/ChapterViewer.tsx');
    // The chapter page keeps its button, same wording, and no longer calls the command itself.
    expect(viewer).toMatch(/<MakeReadingAction target=\{\{ book, chapter \}\} label="Make this my reading" resetKey=\{refKey\} \/>/);
    expect(viewer).not.toMatch(/makeReading\(|previewReadingChange\(/);
    const library = read('src/library/Library.tsx');
    const page = library.slice(library.indexOf('function BookPage('), library.indexOf('// ── A chapter'));
    // MakeReadingAction renders only on the else branch of `here`: never on the current book's page.
    // Both pages offer "Read another book" (mockup frames 1 and 3); on another book's it shows while the action is idle.
    expect(page).toMatch(/const shelfLink = <ActionButton label="Read another book" variant="link" onPress=\{toShelf\} \/>/);
    expect(page).toMatch(/\{here \? \([\s\S]*?\{shelfLink\}[\s\S]*?\) : \(\s*<MakeReadingAction\s+primary[\s\S]*?target=\{\{ book, chapter: resume \}\}[\s\S]*?idleExtra=\{shelfLink\}/);
    expect(page.match(/<MakeReadingAction/g)).toHaveLength(1);
    // The mockup draws no icon on the book page's main buttons.
    expect(page).not.toMatch(/icon="read"/);
    // "Read it today" flips the page: the success line is announced and focus lands on Continue.
    expect(page).toMatch(/if \(when === 'today'\) setSwitched\(message\)/);
    // Deferred like OnboardingScreen, so the flipped page's Continue is mounted first.
    expect(page).toMatch(/AccessibilityInfo\.announceForAccessibility\(switched\);[\s\S]{0,240}InteractionManager\.runAfterInteractions\(\(\) => focusOn\(continueRef\)\)/);
    expect(page).toMatch(/<ActionButton ref=\{continueRef\} label=\{`Continue/);
    expect(page).toMatch(/resumeChapter\(db, book\)/);
    expect(page).toMatch(/resume > 1 \? `Continue \$\{bookName\(book\)\} at chapter \$\{resume\}` : `Start \$\{bookName\(book\)\}`/);
    // "Read another book" takes the same path as Settings › Change book: no sub-tab reset of its own.
    expect(page).toMatch(/const toShelf = \(\) => p\.onShelf\(\);/);
    expect(page).not.toMatch(/setTab\(0\)/);
    expect(library).not.toMatch(/makeReading\(|previewReadingChange\(/);
    // The shelf: the Library tab, back at its root.
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/const openShelf = useCallback\(\(\) => \{[\s\S]{0,200}dispatch\(\{ type: 'tab', tab: 'library' \}\);/);
    expect(root).toMatch(/onShelf=\{openShelf\}/);
    // Device check item 6: every shelf request lands on the Books sub-tab, whichever was left open.
    expect(root).toMatch(/const openShelf = useCallback\(\(\) => \{[\s\S]{0,240}setShelfHome\(\(n\) => n \+ 1\);/);
    expect(root).toMatch(/<Library[\s\S]*?onShelf=\{openShelf\}\s*shelfSignal=\{shelfHome\}/);
    // page-transitions S03: applied while rendering, in the same commit as the tab change.
    expect(library).toMatch(/if \(\(props\.shelfSignal \?\? 0\) !== shelfSeen\) \{\s*setShelfSeen\(props\.shelfSignal \?\? 0\);\s*setTab\(0\);/);
    // TalkBack lands on the confirm's question, deferred so the question is mounted first.
    const action = read('src/library/MakeReadingAction.tsx');
    expect(action).toMatch(/if \(change\.step !== 'confirm'\) return;\s*const task = InteractionManager\.runAfterInteractions\(\(\) => focusOn\(titleRef\)\);\s*return \(\) => task\.cancel\(\);/);
    expect(action).toMatch(/<Text ref=\{titleRef\}[^>]*accessibilityRole="header"/);
  });

  it('change-book S02: Settings › Reading starts with Change book, which closes Settings and opens the shelf', () => {
    const more = read('src/settings/SettingsPages.tsx');
    const index = more.slice(more.indexOf('export function SettingsIndex('));
    const reading = index.slice(index.indexOf('<Group label="Reading">'), index.indexOf('</Group>'));
    // The group's first row, showing where the reader is (mockup frame 4).
    expect(reading).toMatch(/^<Group label="Reading">\s*<RuledRow title="Change book" detail=\{place\} icon="read" onPress=\{onChangeBook\} \/>/);
    expect(index).toMatch(/meta\.get\(db, 'current_book'\)/);
    expect(index).toMatch(/meta\.get\(db, 'current_chapter'\)/);
    expect(index).toMatch(/referenceLabel\(\{ book: currentBook/);
    // The modal closes first; the shelf opens behind it through the hand-off.
    const knot = read('src/settings/Settings.tsx');
    expect(knot).toMatch(/const toChangeBook = useCallback\(\(\) => \{\s*handOff\.current = onChangeBook;\s*close\(\);/);
    expect(knot).toMatch(/onChangeBook=\{toChangeBook\}/);
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/<Settings[\s\S]*?onChangeBook=\{openShelf\}[\s\S]*?\/>/);
  });

  it('a sealed day logs no new reading', () => {
    const flow = read('src/read/Read.tsx');
    for (const fn of ['const logReadingStart', 'const logScrollEnd']) {
      const body = flow.slice(flow.indexOf(fn), flow.indexOf('}, [', flow.indexOf(fn)));
      expect(body, fn).toMatch(/if \(!readingLoggable\(useSession\.getState\(\), today\)\) return;/);
    }
  });
});

// interface-audit S15 — Settings is a short grouped index opening one page at a
// time, with Back, inside the gear's one modal. Source-walking approximations
// (no renderer, AGENTS.md); test/navigation.test.ts covers the transitions.
describe('Settings and private actions (interface-audit S15)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));
  const knot = () => read('src/settings/Settings.tsx');
  const more = () => read('src/settings/SettingsPages.tsx');

  it('every destination is a row on the index and a page with Back; no nested disclosures remain', () => {
    const k = knot();
    const m = more();
    expect(k).toMatch(/useReducer\(reduceSettings, closedSettings\)/);
    expect(k).toMatch(/<PageHeader[\s\S]*onBack=\{back\}/);
    for (const page of SETTINGS_PAGES) {
      expect(m, `${page} has no index row`).toContain(`page="${page}"`);
      expect(m, `${page} has no page`).toContain(`case '${page}':`);
    }
    expect(k).not.toMatch(/DisclosureSection/);
    expect(m).not.toMatch(/DisclosureSection/);
    // The Practice group is retired (match-the-mockup S07).
    expect(m).not.toMatch(/label="Practice"/);
    expect(m).not.toMatch(/AdaptiveSection|PartnerSection|SealModeSection|lab\/profile/);
    // The modal's hardware Back is the settings Back: a page first, then the index
    // (page-transitions S03: guarded, so Back while the window slides away is swallowed).
    expect(k).toMatch(/onRequestClose=\{requestBack\}/);
    expect(k).toMatch(/const requestBack = useCallback\(\(\) => \{\s*if \(settingsRef\.current\.open\) back\(\);/);
  });

  it('Back from a page returns screen-reader focus to its row only once the page swap has settled (seal-flow S01 fix)', () => {
    const m = more();
    const index = m.slice(m.indexOf('export function SettingsIndex('), m.indexOf('function Group('));
    expect(index).toMatch(/const settled = useSwapSettled\(\);\s*const focusNow = useRef\(focus\);\s*focusNow\.current = focus;\s*useEffect\(\(\) => \{\s*if \(!settled \|\| !focus\?\.startsWith\('settings:'\)\) return;\s*const page = focus\.slice\('settings:'\.length\) as SettingsPage;\s*focusOn\(\{ current: rows\.current\[page\] \?\? null \}\);/);
    // Re-asserted once ~500 ms later, only while still on the index with the same route; cleared on unmount, close or a new route.
    expect(m).toMatch(/export const BACK_FOCUS_REASSERT_MS = 500;/);
    expect(index).toMatch(/focusNow\.current = focus;/);
    expect(index).toMatch(/const again = setTimeout\(\(\) => \{\s*if \(focusNow\.current !== focus\) return;\s*focusOn\(\{ current: rows\.current\[page\] \?\? null \}\);\s*\}, BACK_FOCUS_REASSERT_MS\);\s*return \(\) => clearTimeout\(again\);\s*\}, \[focus, settled\]\);/);
    // Close resets focus to null and opening a page replaces it, so the effect's cleanup runs on both.
    expect(read('src/state/navigation.ts')).toMatch(/closedSettings: SettingsNav = \{ open: false, page: null, dirty: false, confirm: null, focus: null \}/);
    // Each row's ref is its RuledRow, the focusable control itself.
    expect(m).toMatch(/<RuledRow\s+ref=\{rowRef\}/);
    // PageSwap says a page settled at the end of its slide, on settle, or a frame after a landing; per page serial.
    const swap = read('src/ui/PageSlide.tsx');
    const body = swap.slice(swap.indexOf('export function PageSwap('), swap.indexOf("The selected section's rule"));
    expect(body.match(/setSettledSerial\(committed\.current\.serial\);/g)).toHaveLength(2);
    expect(body).toMatch(/landFrame\.current = requestAnimationFrame\(\(\) => \{\s*landFrame\.current = null;\s*setSettledSerial\(serial\);/);
    expect(body).toMatch(/<SwapSettled\.Provider value=\{settledSerial === serial\}>\{children\}<\/SwapSettled\.Provider>/);
    // The route is the reducer's own: Back from a page sets `settings:<page>`.
    expect(read('src/state/navigation.ts')).toMatch(/if \(s\.page\) return \{ \.\.\.s, page: null, focus: `settings:\$\{s\.page\}` \};/);
  });

  it('history, memory and study live in their own destinations: no second modal in Settings', () => {
    const k = knot();
    const m = more();
    for (const gone of ['HistoryModal', 'ChapterViewer', 'ChapterStrip', 'DictionaryLibrary', 'MemoryModal']) {
      expect(k, gone).not.toContain(gone);
      expect(m, gone).not.toContain(gone);
    }
    expect(k.match(/<Modal\s/g)).toHaveLength(1);
    expect(m).not.toMatch(/<(Modal|Sheet)[\s>]/);
  });

  it('the gear keeps Support-only attention, paused/resume, dev rehearsal, the motion choice and one knot_open per visit', () => {
    const k = knot();
    expect(k).toMatch(/hasSupportAttention\(db\)/);
    expect(k).toMatch(/const handleResume = /);
    expect(k).toMatch(/useSealRehearsal\.getState\(\)\.start\(\)/);
    expect(k).toMatch(/useMotion\(\)/);
    expect(k).not.toMatch(/useReducedMotion/);
    expect(k.match(/type: 'knot_open'/g)).toHaveLength(1);
    expect(k).toMatch(/if \(!settingsRef\.current\.open\) log\.write\(\{ type: 'knot_open' \}\)/);
    // Support is the only row that carries attention.
    expect(more().match(/attention=/g)).toHaveLength(1);
  });

  it('appearance hands off to the reader sheets after the gear closes, and Settings follows the reading light', () => {
    const k = knot();
    // study-notes S03: one Reading options sheet, after Settings closes; no Reading light row.
    expect(k).toMatch(/const toAppearance = useCallback\(\(\) => \{\r?\n\s*handOff\.current = openPicker;\r?\n\s*close\(\);/);
    expect(k).not.toMatch(/openPicker\(|toLight|lightLabel/);
    expect(more()).toMatch(/<RuledRow title="Reading appearance" detail="Text size, light, artwork and motion" icon="sliders" onPress=\{onAppearance\} \/>/);
    expect(more()).not.toMatch(/title="Reading light"|LIGHT_ICON|onLight/);
    for (const src of [k, more()]) expect(src).toMatch(/useReaderPalette\(\)/);
  });

  it('a dirty page asks Keep editing or Discard inside the same modal', () => {
    const k = knot();
    expect(k).toMatch(/settings\.confirm/);
    expect(k).toContain('Keep editing');
    expect(k).toContain('Discard');
    expect(more()).toMatch(/onDirty/);
  });

  it('Settings opens from each tab header (edition-fidelity F7)', () => {
    const k = knot();
    expect(k).not.toMatch(/styles\.button\b/);
    const root = read('src/ui/EditionRoot.tsx');
    for (const tag of ['<Read ', '<MemoryTab', '<Library']) {
      const start = root.indexOf(tag);
      expect(start, tag).toBeGreaterThan(-1);
      expect(root.slice(start, root.indexOf('/>', start)), tag).toContain('onOpenSettings={openSettings}');
    }
  });

  it('Settings is a full-screen page with Back and leading row icons, not a sheet (edition-fidelity-complete S01)', () => {
    const k = knot();
    const m = more();
    // A <Page> inside the one modal, which owns the insets and follows the reading light.
    expect(k).toMatch(/<Page[\s>]/);
    expect(k.indexOf('{windowBody}')).toBeGreaterThan(k.indexOf('<GestureHandlerRootView'));
    expect(k.indexOf('<Page')).toBeGreaterThan(k.indexOf('const windowBody = ('));
    expect(k).toMatch(/accessibilityViewIsModal/);
    expect(k).toMatch(/scrollEnabled=\{scrollEnabled\}/);
    // The sheet, its selvedge, heading weft, mini cloth and mono Close are retired.
    expect(k).not.toMatch(/Selvedge|HeadingWeft|WeaveZone|deriveBolt|maxHeight|borderTopLeftRadius|scrim/);
    expect(k).not.toMatch(/label="Close"|>Close</);
    expect(k).not.toMatch(/useSafeAreaInsets/);
    // One Back: it closes Settings from the index and returns to the index from a page.
    expect(k.match(/<PageHeader[\s>]/g)).toHaveLength(1);
    expect(k).toMatch(/onBack=\{back\}/);
    expect(k).toMatch(/backLabel=\{settings\.page \? 'Back' : 'Close settings'\}/);
    // Every index row leads with a line icon, the reading light's following the light.
    expect(m).toMatch(/icon="sliders"/);
    // study-notes S03: the Reading light row is gone; its sky icons lead the lights in Reading options.
    expect(read('src/ui/ReadingOptions.tsx')).toMatch(/<LineIcon name=\{LIGHT_ICON\[choice\]\}/);
    const iconTable = m.slice(m.indexOf('SETTINGS_ICON: Record<SettingsPage, LineIconName> = {'), m.indexOf('};', m.indexOf('SETTINGS_ICON:')));
    for (const page of SETTINGS_PAGES) expect(iconTable, page).toMatch(new RegExp(`\\b${page}: '\\w+'`));
    expect(m).toMatch(/SETTINGS_ICON\[page\]/);
    const icons = read('src/ui/LineIcon.tsx');
    for (const name of ['sliders', 'skyAuto', 'skyDawn', 'skyDay', 'skyDusk', 'skyNight']) expect(icons, name).toContain(`${name}:`);
  });

  it('Memory subpages match js/cards.js: Back headers, underlined tabs, study slips and icon action rows (edition-fidelity-complete S03)', () => {
    const m = read('src/memory/MemoryModal.tsx');
    // Every subpage uses the shared PageHeader's `<` Back; the mono "‹ Memory" text buttons are gone.
    expect(m).toMatch(/<PageHeader title=\{title\} onBack=\{onBack\} backLabel=\{backLabel\} titleRef=\{headingRef\}/);
    expect(m).not.toMatch(/‹ (Memory|Browse|Later|Card)/);
    expect(m).toMatch(/header\(\s*'Browse cards',/);
    expect(m).not.toMatch(/Saved for later/);
    expect(m).toMatch(/'Card details'/);
    expect(m).toMatch(/header\('Preview', back, 'Back to the card'\)/);
    // Browse: the + header action and Library's underlined tab bar, never boxed chips.
    expect(m).not.toMatch(/ChoiceChip/);
    expect(m).toMatch(/accessibilityRole="tab"\s/);
    expect(m).toMatch(/styles\.underline, selected && \[styles\.underlineSelected/);
    expect(m).toMatch(/<IconButton accessibilityLabel="Add a passage" onPress=\{\(\) => go\(\{ kind: 'picker', mode: 'add' \}\)\}/);
    // Study slips: a serif reference, its state, and a trailing flow arrow.
    expect(m).toMatch(/styles\.slipRef[\s\S]*styles\.slipState[\s\S]*<FlowArrow/);
    expect(m).toMatch(/slipRef: \{\s*fontFamily: tokens\.font\.scriptureDisplay/);
    // Card details: the pen edit icon, serif reference, quotation, credit, recall mode, then icon rows.
    expect(m).toMatch(/<IconButton accessibilityLabel="Edit card"[\s\S]*name="pen"/);
    expect(m).toMatch(/'Recite from reference' : 'Fill in the gaps'/);
    for (const row of ['icon="read"', 'icon="pen" title="Edit card"', 'icon="pause" title="Pause card"', 'icon="play" title="Resume card"', 'icon="time" title="Unbury now"', 'icon="reset" title="Start over"', 'icon="calendar" title="Review early"']) {
      expect(m, row).toContain(row);
    }
    expect(m).toMatch(/icon="trash"\s+tone="danger"/);
    // Every card action still goes through its store or confirmation.
    expect(m).toMatch(/onPress=\{\(\) => setConfirm\('delete'\)\}/);
    expect(m).toMatch(/onPress=\{\(\) => setConfirm\('reset'\)\}/);
    expect(m).toMatch(/cardAction\('pause'\)[\s\S]*cardAction\('unbury'\)/);
    expect(m).toMatch(/memory\.remove\(current\.id\)/);
    expect(m).not.toMatch(/<ActionButton label="(Preview|Edit verses|Pause card|Resume card|Unbury now|Start over|Review early)" variant="secondary"/);
    // The hero rosette sits upper right, small enough to end above the counts and the cream button.
    expect(m).toMatch(/const HERO_ROSETTE = (\d+);/);
    expect(Number(m.match(/const HERO_ROSETTE = (\d+);/)![1])).toBeLessThanOrEqual(112);
    expect(m).toMatch(/heroRosette: \{\s*position: 'absolute',\s*right: -?\d+,\s*top: \d+,/);
  });

  it('audit bugfixes: modal status bars, Welcome, one-row chips, dictionary rows, the list resume and the rating strip (edition-fidelity-complete S04)', () => {
    // 1. Every sheet and the verse study modal is its own Android window with its own status-bar style.
    const sheet = read('src/ui/Sheet.tsx');
    expect(sheet).toMatch(/import \{ StatusBar \} from 'expo-status-bar';/);
    expect(sheet).toMatch(/statusBar \?\? \(reader === tokens\.light\.palette\.night \? 'light' : 'dark'\)/);
    expect(sheet).toMatch(/<GestureHandlerRootView style=\{styles\.fill\}>\s*<StatusBar style=\{icons\} \/>/);
    expect(sheet).not.toMatch(/from '\.\/Appearance'/); // no new require cycle
    const app = read('src/ui/Appearance.tsx');
    // study-notes S03: Reading options replaces both appearance sheets and says its own status bar.
    const options = read('src/ui/ReadingOptions.tsx');
    expect(options).toMatch(/statusBar=\{a\.resolved === 'night' \? 'light' : 'dark'\}/);
    const verse = read('src/study/VerseContextSheet.tsx');
    // study-notes S01: the verse sheet is in-tree now; the Sheet draws the reading light's icons.
    expect(verse).toMatch(/<Sheet\s+inTree[\s\S]{0,200}statusBar=\{resolved === 'night' \? 'light' : 'dark'\}/);
    // 2. Welcome is on the dark blue: light icons.
    expect(read('src/onboarding/screens/PremiseScreen.tsx')).toMatch(/<StatusBar style="light" \/>\s*<Page\s+tone="review"/);
    // 3. The five lights and the four sizes each hold one row.
    // study-notes S03: each is one ruled row of equal segments, never wrapping.
    expect(options.match(/<View style=\{\[styles\.group, t\.group\]\} accessibilityRole="radiogroup"/g)).toHaveLength(2);
    expect(options).toMatch(/group: \{ flexDirection: 'row'/);
    expect(options).toMatch(/segment: \{\s*flex: 1,/);
    // 4. Dictionary results are ruled rows with a chevron; the article drops the capitals line under its title.
    const dictionary = read('src/study/DictionaryLibrary.tsx');
    expect(dictionary).toMatch(/<RuledRow\s+key=\{result\.id\}\s+title=\{result\.title\}\s+accessibilityLabel=\{`Open dictionary article \$\{result\.title\}`\}/);
    expect(dictionary).toMatch(/<ResourceText content=\{articleBody\(article\)\}/);
    expect(dictionary).toMatch(/line === article\.title\.trim\(\)\.toLowerCase\(\) \? rest : article\.content/);
    // 5. The list's resume line lives inside the reading book's ruled group, never a floating link.
    const shelf = read('src/library/BookShelf.tsx');
    expect(shelf).not.toMatch(/ActionButton/);
    expect(shelf).toMatch(/<View style=\{\[styles\.rowGroup, t\?\.rule\]\}>\s*<RuledRow[^\n]*style=\{styles\.rowOpen\} \/>\s*<Pressable/);
    expect(shelf).toMatch(/rowOpen: \{ borderBottomWidth: 0/);
    // 6. The ratings are one hairline strip: dividers, peach Again, Good on the cream; behaviour unchanged.
    const card = read('src/memory/ReviewCard.tsx');
    expect(card).toMatch(/grades: \{\s*flexDirection: 'row',\s*flexWrap: 'wrap',\s*borderTopWidth: 1,\s*borderBottomWidth: 1,/);
    expect(card).toMatch(/gradeDivided: \{ borderRightWidth: 1/);
    expect(card).toMatch(/const GRADE_AGAIN = '#FFBC90';/);
    expect(card).toMatch(/gradeGood: \{ backgroundColor: tokens\.color\.reversed \}/);
    expect(card).toMatch(/again && styles\.gradeTextAgain/);
    const grade = card.slice(card.indexOf('  grade: {'), card.indexOf('  gradeOneRow'));
    expect(grade).not.toMatch(/borderWidth|borderRadius/);
    expect(card).toMatch(/onPress=\{\(\) => onGrade\(rating\)\}/);
  });

  it('a restore locks every route behind a clean reload; cancel, a bad file or a wrong passphrase leave live state', () => {
    const backup = read('src/settings/BackupSection.tsx');
    expect(backup).not.toMatch(/Close and reopen/);
    expect(backup.match(/onRestored\(\)/g)?.length).toBeGreaterThanOrEqual(2);
    // The pre-edition slot is named and warned about; it restores through the same confirmation and passphrase path.
    expect(backup).toContain('Before the illustrated edition');
    // S17: worded from what restoreDump does with a format-1 file (test/editionJourney.test.ts):
    // reading, Memory and settings go back, and the reader's own bookmarks and verse notes stay.
    expect(backup).toMatch(/returns your reading, Memory and settings to how they were before the illustrated edition/);
    expect(backup).toMatch(/Your bookmarks, verse notes and prayer points are kept\./);
    expect(backup).not.toMatch(/Everything since then/);
    // Its confirmation does not claim to overwrite everything.
    expect(backup).toMatch(/handle\.slot === 'pre-edition'\s*\?\s*`\$\{PRE_EDITION_WARNING\} This cannot be undone\.`/);
    expect(backup).toMatch(/snap\.handle\.slot === 'pre-edition'/);
    expect(backup).toMatch(/Keep the passphrase field for a retry|setSnapshotPassphrase\(''\)/);
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/dispatch\(\{ type: 'restored' \}\)/);
    expect(root).toMatch(/if \(nav\.locked\)/);
    expect(root).toMatch(/reloadApp\(\)/);
    // The lock unmounts every pane: nothing on the old data can write.
    const lock = root.slice(root.indexOf('if (nav.locked)'), root.indexOf('return (', root.indexOf('if (nav.locked)') + 20));
    expect(lock).not.toMatch(/<Read|<Settings|<MemoryTab|<Library/);
  });

  it('the Memory passphrase guidance opens Safekeeping and never offers an unencrypted copy', () => {
    const memory = read('src/memory/MemoryModal.tsx');
    expect(memory).toMatch(/label="Open Safekeeping"/);
    expect(memory).not.toMatch(/unencrypted|without encryption/i);
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/onOpenSafekeeping=\{openSafekeeping\}/);
    expect(root).toMatch(/openSettings\('backup'\)/);
    expect(knot()).toMatch(/request\?\.n/);
  });

  it('the reminder page toggles on/off, adjusts by +/-1h, pauses and reports denial plainly', () => {
    const rem = read('src/settings/ReminderSection.tsx');
    // memory-reminders S04: the daily reminder covers ready cards too.
    expect(rem).toMatch(/<SwitchRow label="Daily reminder" value=\{hour !== null\} onToggle=\{\(next\) => void toggle\(next\)\} \/>/);
    expect(rem).toMatch(/At <Text style=\{\[styles\.hour, t\?\.hour\]\}>\{formatReminderHour\(hour\)\}<\/Text>, remind me if I haven&apos;t read or cards are ready\./);
    expect(rem).not.toMatch(/If I haven&apos;t read by/);
    expect(rem).toMatch(/notifier\.permission\(\)/);
    expect(rem).toMatch(/Reminders are off in your phone/);
    expect(rem).toMatch(/setPaused\(/);
  });

  it('translation verifies before committing, drops a stale verification, and never echoes the key', () => {
    const t = read('src/settings/TranslationSection.tsx');
    expect(t).toMatch(/await translation\.validate\(picked, key\)[\s\S]*if \(attempt\.current !== mine\) return;[\s\S]*translation\.set\(picked, key, validated\)/);
    expect(t).toMatch(/const cancel = \(\) => \{[\s\S]*setApiKey\(''\)/);
    expect(t).toMatch(/<KeyGuide/);
    expect(t).toMatch(/Use the WEB/);
  });

  it('unread releases are presented in Settings and acknowledged only by the reader', () => {
    const w = read('src/settings/WhatsNewHistory.tsx');
    expect(w).toMatch(/unseenReleases\(/);
    expect(w).toMatch(/onAcknowledge/);
    const m = more();
    expect(m.match(/meta\.set\(db, WHATS_NEW_SEEN_KEY/g)).toHaveLength(1);
  });

  it('reset is its own page: visible hold progress, release cancels, the wipe distinction and rehearsal kept', () => {
    const r = read('src/settings/ResetSection.tsx');
    expect(r).toMatch(/useMotion\(\)/);
    expect(r).not.toMatch(/useReducedMotion/);
    expect(r).toMatch(/Released early\. Nothing was erased\./);
    expect(r).toMatch(/if \(wiped\) setStranded\(true\)/);
    expect(r).toMatch(/rehearsal/);
  });

  it('the support payload carries no key, partner name or note', async () => {
    const { openTestDb } = await import('./util/testDb');
    const { migrate } = await import('../src/log/schema');
    const { meta } = await import('../src/log/log');
    const { formatDiagnosticsForSharing, getSupportSummary } = await import('../src/settings/diagnostics');
    const db = openTestDb();
    migrate(db);
    meta.set(db, 'text_provider', 'esv');
    meta.set(db, 'text_provider_key_esv', 'SENTINEL-KEY-0099');
    db.run(`INSERT INTO partner (id, name, contact_ref, convo_anchor, convo_day) VALUES (1, 'Sentinel Partner', '+15550100', 'after sentinel coffee', 0)`);
    db.run(`INSERT INTO passage_notes (book, chapter, verse_start, verse_end, text, created_at, updated_at) VALUES ('ruth', 1, 1, 2, 'Sentinel note text', 1, 1)`);
    const payload = formatDiagnosticsForSharing(getSupportSummary(db));
    for (const secret of ['SENTINEL-KEY-0099', 'Sentinel Partner', '+15550100', 'sentinel coffee', 'Sentinel note text']) {
      expect(payload).not.toContain(secret);
    }
  });
});

// interface-audit S16 — the first reading is a title page, a book and a
// chapter. Optional setup lives in Settings; first run asks no permission,
// saves no cue or partner, and writes only through initialiseReading.
describe('the first reading (interface-audit S16)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('first run is title, book, chapter, and writes only through initialiseReading', () => {
    const flow = read('src/onboarding/OnboardingFlow.tsx');
    expect(flow).toMatch(/type Step = 'title' \| 'book' \| 'chapter'/);
    expect(flow).toMatch(/initialiseReading\(/);
    for (const retired of ['AnchorScreen', 'PlaceScreen', 'NetScreen', 'TranslationScreen', 'SafekeepingScreen', 'DoneScreen']) {
      expect(flow, retired).not.toContain(retired);
    }
    // No permission, no cue, no partner and no raw meta writes at first run.
    expect(flow).not.toMatch(/\.permission\(|notifier\.|cue\.set|INTO partner|meta\.set|trial_seed|db\.run/);
    // Back keeps the draft, the hardware back included.
    expect(flow).toMatch(/hardwareBackPress/);
    expect(flow).toMatch(/onBack=\{back\}/);
  });

  it('the title page shows the frontispiece, Choose a book and Try Psalm 23, with no excerpt of the origin', () => {
    const premise = read('src/onboarding/screens/PremiseScreen.tsx');
    expect(premise).toMatch(/<Frontispiece\b/);
    expect(premise).toMatch(/label="Choose a book"/);
    expect(premise).toMatch(/label="Try Psalm 23"/);
    expect(premise).toMatch(/Keep verses in memory\./);
    expect(premise).not.toMatch(/BrandOrigin/);
    // The sample opens through the same one writer, at Psalm 23.
    const flow = read('src/onboarding/OnboardingFlow.tsx');
    expect(flow).toMatch(/book: 'psalms', chapter: 23/);
    expect(flow).toMatch(/onSample=\{\(\) => open\(SAMPLE\)\}/);
  });

  it('choosing a book is a reference field over ruled rows that lead straight on: no radios, no Next (edition-fidelity F3)', () => {
    const books = read('src/onboarding/screens/BooksScreen.tsx');
    expect(books).toMatch(/label="Book or reference"/);
    expect(books).toMatch(/placeholder="Try Mark 4:39"/);
    expect(books).toMatch(/<RuledRow key=\{p\.key\} icon="read"/);
    expect(books).toMatch(/onPress=\{\(\) => onPick\(p\.book, p\.chapter\)\}/);
    expect(books).not.toMatch(/<BookPicker\b|<ChapterGrid\b|"Next"/);
    expect(read('src/onboarding/startingPoints.ts')).toMatch(/findReferences\(query\)/);
  });

  it('the first reading confirms with the cover, a chapter select in a Sheet, and asks for no second book', () => {
    const books = read('src/onboarding/screens/BooksScreen.tsx');
    expect(books).toMatch(/<BookCover\b/);
    expect(books).toMatch(/<Sheet\b/);
    expect(books).toMatch(/accessibilityLabel=\{`Starting chapter, \$\{label\}`\}/);
    expect(books).toMatch(/accessibilityLabel=\{chapterLabel\(book, c\)\}/);
    expect(books).toMatch(/accessibilityState=\{\{ selected: on \}\}/);
    expect(books).toMatch(/Bible translation/);
    expect(books).not.toMatch(/And after that\?|nextBook/);
    expect(books).toMatch(/primaryDisabled=\{!chapter \|\| !available\}/);
  });

  it('every first-run screen shares the Page: Back, focus on the title, a footer above the keyboard', () => {
    const screen = read('src/onboarding/OnboardingScreen.tsx');
    expect(screen).toMatch(/<Page\b/);
    expect(screen).toMatch(/<PageHeader title=\{title\} onBack=\{onBack\} titleRef=\{titleRef\} \/>/);
    expect(screen).toMatch(/InteractionManager\.runAfterInteractions\(\(\) => focusOn\(titleRef\)\)/);
    expect(screen).toMatch(/<ActionBar\b/);
  });

  it('turning the reminder on asks permission in ReminderSection and services resyncs on change', () => {
    const rem = read('src/settings/ReminderSection.tsx');
    expect(rem).toMatch(/await notifier\.permission\(\)/);
    const svc = read('src/services/index.ts');
    expect(svc).toMatch(/reminder\.subscribe\([\s\S]*notifier\.sync\(/);
  });

  it('memory-reminders D34: each switch row is the whole target and one switch element (moved to src/ui/SwitchRow.tsx, small-bugs S01)', () => {
    const file = read('src/ui/SwitchRow.tsx');
    const start = file.indexOf('export function SwitchRow');
    expect(start).toBeGreaterThan(-1);
    const end = file.indexOf('const styles = StyleSheet.create', start);
    expect(end).toBeGreaterThan(start);
    const row = file.slice(start, end);
    // The row is the press target and the one accessible element.
    expect(row).toMatch(/<Pressable\s[\s\S]*onPress=\{\(\) => onToggle\(!value\)\}/);
    expect(row).toMatch(/disabled=\{disabled\}/);
    expect(row).toMatch(/accessibilityRole="switch"/);
    expect(row).toMatch(/accessibilityLabel=\{label\}/);
    expect(row).toMatch(/accessibilityHint=\{hint\}/);
    expect(row).toMatch(/accessibilityState=\{\{ checked: value, disabled \}\}/);
    expect(row).toMatch(/style=\{\(\{ pressed \}\) => \[styles\.switchRow,/);
    // The inner Switch only draws: no touches, hidden from TalkBack, no handler or label of its own.
    expect(row).toMatch(/<View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">\s*<Switch/);
    const swAt = row.indexOf('<Switch');
    expect(swAt).toBeGreaterThan(-1);
    const sw = row.slice(swAt, row.indexOf('/>', swAt));
    expect(sw).not.toMatch(/onValueChange|accessibilityLabel/);
    // Never under the floor; grows with the label at any font scale (minHeight, no fixed height).
    const styleAt = file.indexOf('switchRow: {');
    expect(styleAt).toBeGreaterThan(-1);
    const style = file.slice(styleAt, file.indexOf('},', styleAt));
    expect(style).toMatch(/minHeight: tokens\.control\.minTarget/);
    expect(style).not.toMatch(/\bheight:/);
    expect(file.match(/<Switch\b/g)).toHaveLength(1);
    // Both reminder switches use the shared row; no bare Switch or local copy left behind.
    const rem = read('src/settings/ReminderSection.tsx');
    expect(rem).toMatch(/import \{ SwitchRow \} from '\.\.\/ui\/SwitchRow';/);
    expect(rem).not.toMatch(/function SwitchRow/);
    expect(rem.match(/<SwitchRow\b/g)).toHaveLength(2);
    expect(rem).not.toMatch(/<Switch\b/);
    expect(rem).toMatch(/hint="Once, when cards on a short wait are ready\."/);
  });

  it('small-bugs S01 (#126): "Encrypt backups" is one SwitchRow, disabled while busy, with no bare Switch', () => {
    const backup = read('src/settings/BackupSection.tsx');
    expect(backup).toMatch(/import \{ SwitchRow \} from '\.\.\/ui\/SwitchRow';/);
    expect(backup).toMatch(/<SwitchRow label="Encrypt backups" value=\{encryptionEnabled\} onToggle=\{handleToggleEncryption\} disabled=\{busy\} rowRef=\{encryptRowRef\} \/>/);
    expect(backup).not.toMatch(/<Switch\b/);
    expect(backup.match(/<SwitchRow\b/g)).toHaveLength(1);
  });

  it('memory-reminders S01: the "When cards are ready" switch asks permission and Pause covers both kinds', () => {
    const rem = read('src/settings/ReminderSection.tsx');
    expect(rem).toMatch(/label="When cards are ready"/);
    expect(rem).toMatch(/Once, when cards on a short wait are ready\./);
    // Turning it on asks permission first, then records it; a stale toggle is dropped.
    const toggle = rem.slice(rem.indexOf('const toggleCards'), rem.indexOf('const adjustHour'));
    expect(toggle).toMatch(/reminder\.setCards\(false\);\s*return;/);
    expect(toggle).toMatch(/await notifier\.permission\(\);[\s\S]*cardsSeq\.current !== seq[\s\S]*reminder\.setCards\(true\)[\s\S]*setDenied\(status === 'denied'\)/);
    expect(rem).toMatch(/onToggle=\{\(next\) => void toggleCards\(next\)\}/);
    // Pause/Resume shows when either switch is on.
    expect(rem).toMatch(/\{\(hour !== null \|\| cards\) && \([\s\S]*label=\{paused \? 'Resume' : 'Pause'\}/);
    expect(rem).toMatch(/setCards\(state\.cards\)/);
    // D24/D25: on open, "off in your phone's settings" unless never asked and still askable (remindersOff).
    expect(rem).toMatch(/void notifier\.remindersOff\(\)\.then\(\(off\) => \{\s*if \(mounted\.current && off\) setDenied\(true\);/);
    expect(rem).not.toMatch(/permissionStatus\(/);
  });

  it('memory-reminders S01: the notifier reads live cards, re-plans on every memory epoch and foreground, and clears on restore and erase', () => {
    const svc = read('src/services/index.ts');
    expect(svc).toMatch(/new Notifier\(db, ExpoNotifications, reminder, Date\.now, \(\) =>\s*reviewsInitialised\(db\) \? liveCards\(db\) : \[\],?\s*\)/);
    const app = read('App.tsx');
    const effect = app.slice(app.indexOf('memory-reminders S01'), app.indexOf('// Activation runs once'));
    expect(effect).toMatch(/if \(!onboarded\) return;/);
    expect(effect).toMatch(/useMemoryEpoch\.subscribe\(\(s, prev\) => \{\s*if \(s\.epoch !== prev\.epoch\) syncNotifications\(\);/);
    expect(effect).toMatch(/if \(state === 'active'\) syncNotifications\(\);/);
    expect(effect).toMatch(/unsubscribe\(\);\s*sub\.remove\(\);/);
    // No selector in AppRuntime: a rating must not re-render the whole app.
    expect(app).not.toMatch(/useMemoryEpoch\(\(/);
    const root = read('src/ui/EditionRoot.tsx');
    const restored = root.slice(root.indexOf('const restored = useCallback'), root.indexOf("dispatch({ type: 'restored' })"));
    expect(restored).toMatch(/setClearingNotifications\(true\);\s*services\.notifier\s*\.clearAll\(\)\s*\.catch\([^\n]*logErrorQuietly[^\n]*\)\s*\.finally\(\(\) => setClearingNotifications\(false\)\)/);
    // Restart waits for the clear to settle.
    expect(root).toMatch(/<RestoredLock clearing=\{clearingNotifications\} \/>/);
    expect(root).toMatch(/<ActionButton label="Restart now" onPress=\{restart\} busy=\{clearing\} \/>/);
    // Every notifier.sync() rejection is caught and logged, once per message per launch.
    expect(read('src/read/Read.tsx')).toMatch(/notifier\.sync\(today\)\.catch\(\(e: unknown\) => logErrorOncePerLaunch\(/);
    expect(svc).toMatch(/reminder\.subscribe\(\(\) => \{\s*notifier\.sync\(\)\.catch\(\(e: unknown\) => logErrorOncePerLaunch\(/);
    expect(effect).toMatch(/logErrorOncePerLaunch\(db, 'notification sync failed', e\)/);
    const erase = read('src/reset/nativeEnv.ts');
    expect(erase).toMatch(/cancelAllScheduledNotificationsAsync\(\);\s*\/\/[^\n]*\n\s*await ExpoNotifications\.dismissAllNotificationsAsync\(\);/);
    // The seal's one immediate cancel is untouched; S04's re-plan behind it can fail, so it is logged.
    expect(read('src/read/Read.tsx').match(/notifier\.cancelToday\(/g)).toHaveLength(1);
    expect(read('src/read/Read.tsx')).toMatch(/notifier\.cancelToday\(today\)\.catch\(\(e: unknown\) => logErrorOncePerLaunch\(db, 'notification seal cancel failed', e\)\)/);
    // memory-reminders S04: Settings' Reminder row says "Cards only" with no hour but the cards switch on.
    const moreSrc = read('src/settings/SettingsPages.tsx');
    expect(moreSrc).toMatch(/const reminderOn = reminderHour !== null \|\| services\.reminder\.cards\(\);/);
    expect(moreSrc).toMatch(/!reminderOn\s*\?\s*'Off'\s*:\s*services\.reminder\.paused\(\)\s*\?\s*'Paused'\s*:\s*reminderHour === null\s*\?\s*'Cards only'\s*:\s*formatReminderHour\(reminderHour\)/);
  });

  it('memory-reminders S02: a tap routes once, by the default action, held until routed or refused', () => {
    const hook = read('src/ui/useNotificationRoutes.ts');
    // In the app: only the short wait, while Memory is off screen; banner and list, no badge.
    // D16 (owner, 2026-12-27): silent by its channel, so shouldPlaySound is true when shown (inAppBehavior, test/notify.test.ts).
    expect(hook).toMatch(/setNotificationHandler\(\{[\s\S]*handleNotification: async \(notification\) => inAppBehavior\(notification\.request\.identifier, visibleRef\.current\(\)\),/);
    expect(hook).not.toMatch(/shouldPlaySound: false/);
    // Cold start and a live tap, each handed over once.
    expect(hook).toMatch(/take\(Notifications\.getLastNotificationResponse\(\)\);\s*const sub = Notifications\.addNotificationResponseReceivedListener\(take\);/);
    // Once per tap, by the key kept across JS reloads; recorded before it is handed over.
    expect(hook).toMatch(/const decision = tapDecision\(response, Notifications\.DEFAULT_ACTION_IDENTIFIER, handledRef\.current\.get\(\)\);\s*if \(decision\.kind === 'skip'\) return;\s*handledRef\.current\.set\(decision\.key\);/);
    // Refused at once when it routes nowhere; otherwise the root settles it.
    expect(hook).toMatch(/if \(decision\.kind === 'refuse'\) \{\s*settle\(decision\.key\);[^\n]*\n\s*return;\s*\}\s*routeRef\.current\(decision\.tab, decision\.key\);/);
    // settle clears only the response it routed, never a newer tap.
    expect(hook).toMatch(/const last = Notifications\.getLastNotificationResponse\(\);\s*if \(last && tapKey\(last\) === key\) Notifications\.clearLastNotificationResponse\(\);/);
    expect(hook.match(/clearLastNotificationResponse\(/g)).toHaveLength(1);
    // Cleans up on unmount.
    expect(hook).toMatch(/sub\.remove\(\);\s*Notifications\.setNotificationHandler\(null\);/);

    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/const \{ settle \} = useNotificationRoutes\(\{ onRoute, memoryVisible, handled: handledTap \}\);/);
    expect(root).toMatch(/get: \(\) => meta\.get\(db, NOTIFICATION_TAP_KEY\), set: \(key: string\) => meta\.set\(db, NOTIFICATION_TAP_KEY, key\)/);
    // Settings refusing the close (an unsaved entry) drops the target and clears its response.
    expect(root).toMatch(/const onSettingsCloseRefused = useCallback\(\(\) => \{\s*const target = routeTargetRef\.current;\s*if \(!target\) return;\s*setRouteTarget\(null\);\s*settle\(target\.key\);/);
    const step = root.slice(root.indexOf('const closeAsked'), root.indexOf('const memorySelected'));
    expect(step).toMatch(/routeStep\(nav, routeTarget\.tab, settingsShown\)/);
    // Settings: asked to close once per target, then waited for.
    expect(step).toMatch(/if \(step === 'settings'\) \{[\s\S]*setSettingsClose\(\(n\) => n \+ 1\);[\s\S]*return;/);
    // The review is left by Memory's own Back.
    expect(step).toMatch(/if \(step === 'review'\) \{\s*[\s\S]*if \(!memoryBack\.current\?\.\(\)\) dispatch\(\{ type: 'review', open: false \}\);\s*return;/);
    // Only a 'tab' step selects; every settled outcome (drop, done, tab) clears the response once.
    expect(step).toMatch(/if \(step === 'tab'\) select\(routeTarget\.tab\);\s*setRouteTarget\(null\);\s*settle\(routeTarget\.key\);/);
    // Memory visible means selected, unlocked, Settings gone and the app in front.
    expect(root).toMatch(/return s\.tab === 'memory' && !s\.locked && !settingsShownRef\.current && AppState\.currentState === 'active';/);
    // The hook runs above the restore lock, so a locked root drops a tap instead of losing it unseen.
    expect(root.indexOf('useNotificationRoutes({')).toBeLessThan(root.indexOf('if (nav.locked) {'));
    // Memory selected with the app active: a delivered short wait is taken down.
    const dismiss = root.slice(root.indexOf('const memorySelected'), root.indexOf('const restored = useCallback'));
    expect(dismiss).toMatch(/if \(!memorySelected\) return;/);
    expect(dismiss).toMatch(/services\.notifier\.dismissCards\(\)\.catch\(/);
    expect(dismiss).toMatch(/if \(AppState\.currentState === 'active'\) dismiss\(\);/);
    expect(dismiss).toMatch(/if \(state === 'active'\) dismiss\(\);/);
    expect(root).toMatch(/<Settings[\s\S]*?closeRequest=\{settingsClose\}\s*onShownChange=\{onSettingsShown\}\s*onCloseRefused=\{onSettingsCloseRefused\}[\s\S]*?\/>/);

    const knot = read('src/settings/Settings.tsx');
    // A close request is answered once, and refused while a page holds an unsaved entry.
    expect(knot).toMatch(/if \(lastClose\.current === closeRequest\) return;\s*lastClose\.current = closeRequest;\s*const st = settingsRef\.current;\s*if \(!st\.open\) return;[^\n]*\n\s*if \(st\.dirty\) onCloseRefused\?\.\(\);\s*else close\(\);/);
    // Shown from the open, gone only once the window has (closed()).
    expect(knot).toMatch(/wasOpen\.current = true;\s*onShownChange\?\.\(true\);/);
    const closed = knot.slice(knot.indexOf('const closed = useCallback'), knot.indexOf('const dismissed = useCallback'));
    expect(closed).toMatch(/onShownChange\?\.\(false\);/);
  });

  it('memory-reminders S03: the Learning break offers "Tell me when it\'s ready", confirming only after the sync', () => {
    const offer = read('src/ui/CardsOffer.tsx');
    // Shown only while the short wait is on and reminders aren't paused.
    expect(offer).toMatch(/useState\(\(\) => reminder\.cards\(\) && !reminder\.paused\(\)\)/);
    expect(offer).toMatch(/reminder\.subscribe\(\(s\) => setShown\(s\.cards && !s\.paused\)\)/);
    // The button: reversed, and the only place the phone is asked.
    expect(offer).toMatch(/<ActionButton label="Tell me when it's ready" variant="reversed" busy=\{phase === 'asking'\} onPress=\{\(\) => void ask\(\)\} \/>/);
    expect(offer.match(/notifier\.permission\(\)/g)).toHaveLength(1);
    // The automatic check never prompts.
    expect(offer).toMatch(/await notifier\.permissionOffer\(refused\.current\)/);
    // Granted: the confirmation waits for the sync; a failed sync shows none.
    const confirm = offer.slice(offer.indexOf('const confirm = useCallback'), offer.indexOf('const check = useCallback'));
    expect(confirm).toMatch(/await notifier\.sync\(\);\s*if \(live\.current && seq\.current === n\) setPhase\('on'\);/);
    expect(confirm).toMatch(/catch \(e\) \{\s*onSyncError\?\.\(e\);/);
    expect(offer).toMatch(/phase === 'on'[\s\S]*You&apos;ll get a notification\./);
    // Refused: the plain words, kept for the visit.
    expect(offer).toMatch(/refused\.current = true;\s*if \(live\.current && seq\.current === n\) setPhase\('denied'\);/);
    expect(offer).toMatch(/phase === 'denied'[\s\S]*Reminders are off in your phone&apos;s settings\./);
    // Re-checked on each return to the app, but not by the phone's own dialog.
    expect(offer).toMatch(/AppState\.addEventListener\('change', \(state\) => \{\s*if \(state === 'active'\) void check\(\);/);
    expect(offer).toMatch(/const check = useCallback\(async \(\) => \{\s*if \(asking\.current\) return;/);

    // Both Learning breaks show it, and nothing else does.
    const modal = read('src/memory/MemoryModal.tsx');
    const brk = modal.slice(modal.indexOf('>Learning break</Text>'), modal.indexOf('>Caught up</Text>'));
    expect(brk).toMatch(/<CardsOffer \{\.\.\.cardsOffer\} noteStyle=\{styles\.heroNote\} \/>/);
    expect(modal.match(/<CardsOffer /g)).toHaveLength(1);
    expect(modal).toMatch(/<ReviewSession store=\{store\} text=\{text\} onExit=\{leaveReview\} cardsOffer=\{cardsOffer\} \/>/);
    const zone = read('src/memory/ReviewSession.tsx');
    expect(zone).toMatch(/title = 'Learning break';[\s\S]*?learningBreak = true;/);
    expect(zone).toMatch(/\{learningBreak && cardsOffer \? <CardsOffer \{\.\.\.cardsOffer\} noteStyle=\{styles\.idleNote\} \/> : null\}/);
    expect(zone.match(/<CardsOffer /g)).toHaveLength(1);
    // Passed down from the root's services.
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/<MemoryTab[\s\S]*?notifier=\{services\.notifier\}\s*reminder=\{services\.reminder\}\s*onNotifyError=\{onNotifyError\}[\s\S]*?\/>/);
    expect(root).toMatch(/const onNotifyError = useCallback\(\(e: unknown\) => logErrorOncePerLaunch\(db, 'notification sync failed', e\), \[db\]\);/);
  });

  it('the opening header gear opens Settings directly (edition-fidelity F7)', () => {
    const opening = read('src/read/ChapterOpening.tsx');
    expect(opening).toMatch(/accessibilityLabel=\{settingsAttention \? 'Open settings — needs attention' : 'Open settings'\}/);
    expect(opening).toMatch(/onPress=\{onSettings\}/);
  });
});

// interface-audit S17 — the edition is the only app. Every interactive file
// is live, every retired surface is gone, and each has a replacement that an
// earlier session's contract already tests.
describe('the edition is the only app (interface-audit S17)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  /** Repo paths of every source file App.tsx can reach through relative imports or requires. */
  function reachableFromApp(): Set<string> {
    const seen = new Set<string>();
    const resolve = (from: string, spec: string): string | null => {
      const base = join(from, '..', spec);
      for (const c of [`${base}.tsx`, `${base}.ts`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
        if (existsSync(c) && statSync(c).isFile()) return c;
      }
      return null;
    };
    const visit = (file: string) => {
      const path = toRepoPath(file);
      if (seen.has(path)) return;
      seen.add(path);
      for (const m of codeOf(file).matchAll(/(?:from\s+|require\(|import\()\s*['"](\.[^'"]+)['"]/g)) {
        const next = resolve(file, m[1]);
        if (next) visit(next);
      }
    };
    visit(join(ROOT, 'App.tsx'));
    return seen;
  }

  it('every screen module and every allowlisted interactive caller is reachable from App', () => {
    const live = reachableFromApp();
    expect(live.has('src/ui/EditionRoot.tsx')).toBe(true);
    for (const f of walk(SRC).map(toRepoPath)) {
      if (f.endsWith('.tsx')) expect(live.has(f), `${f} is not reachable from App.tsx — delete it or wire it`).toBe(true);
    }
    for (const f of INTERACTIVE_CALLER_ALLOWLIST) expect(live.has(f), `${f} is allowlisted but unreachable`).toBe(true);
  });

  // Retired surface → where its job lives now, and the contract that tests it.
  const RETIRED: { gone: string; name: string; home: string; proof: RegExp }[] = [
    { gone: 'src/flow/WhatsNewCard.tsx', name: 'WhatsNewCard', home: 'src/settings/SettingsPages.tsx', proof: /<WhatsNewHistory/ },
    { gone: 'src/knot/ChapterStrip.tsx', name: 'ChapterStrip', home: 'src/library/Library.tsx', proof: /<ReadingHistory/ },
    { gone: 'src/knot/DisclosureSection.tsx', name: 'DisclosureSection', home: 'src/settings/SettingsPages.tsx', proof: /case 'backup':/ },
    { gone: 'src/onboarding/screens/AnchorScreen.tsx', name: 'AnchorScreen', home: 'src/settings/SettingsPages.tsx', proof: /<ReminderSection/ },
    { gone: 'src/onboarding/screens/PlaceScreen.tsx', name: 'PlaceScreen', home: 'src/settings/SettingsPages.tsx', proof: /<ReminderSection/ },
    { gone: 'src/onboarding/screens/NetScreen.tsx', name: 'NetScreen', home: 'src/settings/ReminderSection.tsx', proof: /remind me if I haven&apos;t read or cards are ready/ },
    { gone: 'src/onboarding/screens/TranslationScreen.tsx', name: 'TranslationScreen', home: 'src/settings/SettingsPages.tsx', proof: /<TranslationSection/ },
    { gone: 'src/onboarding/screens/SafekeepingScreen.tsx', name: 'SafekeepingScreen', home: 'src/settings/SettingsPages.tsx', proof: /<BackupSection/ },
    { gone: 'src/onboarding/screens/DoneScreen.tsx', name: 'DoneScreen', home: 'src/onboarding/OnboardingFlow.tsx', proof: /initialiseReading\(/ },
    { gone: 'src/knot/HistoryModal.tsx', name: 'HistoryModal', home: 'src/library/Library.tsx', proof: /<ReadingHistory/ },
    { gone: 'src/dev/EditionProof.tsx', name: 'EditionProof', home: 'App.tsx', proof: /<AppRuntime \/>/ },
    { gone: 'src/read/WeaveZone.tsx', name: 'WeaveZone', home: 'src/read/DismissalZone.tsx', proof: /<BookCloth\b/ },
  ];

  it('every retired surface is deleted, imported or rendered by no source file, and replaced by a live, tested home', () => {
    const live = reachableFromApp();
    const sources = [...walk(SRC), join(ROOT, 'App.tsx')].map((f) => [toRepoPath(f), codeOf(f)] as const);
    for (const { gone, name, home, proof } of RETIRED) {
      expect(existsSync(join(ROOT, gone)), gone).toBe(false);
      // Code, not history: an old comment may still say where a page came from.
      const used = new RegExp(`<${name}\\b|import[^;]*\\b${name}\\b|/${name}['"]|\\b${name}\\(`);
      for (const [path, code] of sources) expect(code, `${path} still uses ${name}`).not.toMatch(used);
      expect(live.has(home), `${home} is not live`).toBe(true);
      expect(read(home), `${home} lost the replacement for ${name}`).toMatch(proof);
    }
  });

  it('the first-run draft carries only what first run asks for', () => {
    const types = read('src/onboarding/types.ts');
    expect(types).not.toMatch(/\b(anchor|anchorValidated|place|nudgeHour|provider|apiKey|partnerName)\s*:/);
    for (const field of ['book', 'chapter', 'nextBook']) expect(types).toMatch(new RegExp(`\\b${field}:`));
  });

  it('no source file outside src/memory calls the retired Leitner grader', () => {
    for (const f of walk(SRC)) {
      const path = toRepoPath(f);
      if (path.startsWith('src/memory/')) continue;
      expect(codeOf(f), path).not.toMatch(/memory\.grade\(|\.due\(\s*today|from ['"][./]*memory\/leitner['"][^\n]*reschedule/);
    }
  });

  it('ArrivalZone and Flow do not import cue (match-the-mockup S04)', () => {
    for (const path of ['src/read/ArrivalZone.tsx', 'src/read/Read.tsx']) {
      expect(read(path), path).not.toMatch(/from ['"][./]*cue(\/[^'"]*)?['"]/);
    }
  });

  it('SealZone has no sealMode or floor, and src/read imports nothing from src/lab (match-the-mockup S06)', () => {
    const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    const seal = stripComments(codeOf(join(SRC, 'read', 'SealZone.tsx')));
    expect(seal).not.toMatch(/\bsealMode\b|\bfloor\b/);
    for (const f of walk(join(SRC, 'read'))) {
      expect(stripComments(codeOf(f)), toRepoPath(f)).not.toMatch(/from ['"][./]*lab(\/[^'"]*)?['"]/);
    }
  });
});

describe('encrypted restore on Android (prayer-list S05 device check)', () => {
  it('decodes the base64 ciphertext to bytes before AESSealedData.fromCombined', () => {
    // expo-crypto's Android fromCombined accepts a ByteArray only; a base64
    // string fails there with "Cannot convert", so every encrypted restore broke.
    const code = codeOf(join(SRC, "backup", "expoAdapter.ts"));
    expect(code).toMatch(/fromCombined\(\s*toByteArray\(/);
    expect(code).toMatch(/from ['"]base64-js['"]/);
  });
});

describe('Library pages follow the reading light (library-contrast, #91)', () => {
  it('ScriptureZone falls back to the reading light, not to Day alone', () => {
    const code = codeOf(join(SRC, 'read', 'ScriptureZone.tsx'));
    expect(code).toMatch(/useReaderPalette\(\)/);
    expect(code).toMatch(/palette\s*=\s*paletteProp\s*\?\?\s*readerPalette\s*\?\?\s*DAY/);
    expect(code).not.toMatch(/palette\s*=\s*DAY\s*,/);
  });

  it('BookIntroductions passes the palette to ResourceText', () => {
    const code = codeOf(join(SRC, 'study', 'DictionaryLibrary.tsx'));
    const intro = code.slice(code.indexOf('export function BookIntroductions'), code.indexOf('export function StudySources'));
    expect(intro).toMatch(/useReaderPalette\(\)/);
    expect(intro).toMatch(/<ResourceText[^>]*palette=/);
  });
});

// tapestry-art fidelity (plates screen-choose, screen-change, screen-skip,
// screen-flask, screen-dates, screen-open). Source-walking structure contracts:
// no renderer (AGENTS.md), so the device checker compares the captures.
describe('the journal and its verse offer follow the plates (tapestry-art fidelity)', () => {
  const zone = () => codeOf(join(SRC, 'read', 'DismissalZone.tsx'));

  it('the offer is a partial in-tree sheet over the dimmed journal, never a page or a Modal', () => {
    const z = zone();
    expect(z).toMatch(/<Sheet\s+inTree\s+partial\s+visible=\{pickerOpen\}/);
    expect(z).not.toMatch(/<Modal[\s>]|<Page[\s>]/);
    // seal-flow S03: the journal page has its own header; the offer sheet itself has none.
    const offer = z.slice(z.indexOf('<Sheet\n'), z.indexOf('</Sheet>'));
    expect(offer).not.toMatch(/PageHeader/);
    const sheet = codeOf(join(SRC, 'ui', 'Sheet.tsx'));
    expect(sheet).toMatch(/export const PARTIAL_MAX = 0\.8;/);
    expect(sheet).toMatch(/partial \? \(/);
    expect(sheet).toMatch(/scrim: \{ backgroundColor: tokens\.color\.scrim \}/);
    // The dimmed part closes the sheet as Back does, and is hidden from screen readers.
    expect(sheet).toMatch(/importantForAccessibility="no-hide-descendants"\s+accessibilityElementsHidden\s+onStartShouldSetResponder/);
    expect(sheet).toMatch(/onResponderRelease=\{\(\) => \{\s*if \(visibleRef\.current\) closeRef\.current\(\);/);
    // The partial sheet keeps the risen/inPlace hold (S09 freeze 3).
    expect(sheet).toMatch(/style=\{\[styles\.partial, \{ maxHeight: height \* PARTIAL_MAX \}, style, risen \? styles\.inPlace : null\]\}/);
  });

  it('the sheet header is the serif title left, Skip at right, or Remove once a verse is chosen', () => {
    const z = zone();
    const sheet = z.slice(z.indexOf('<Sheet'), z.indexOf('</Sheet>'));
    const title = sheet.indexOf('Weave a verse in?');
    expect(title).toBeGreaterThan(-1);
    expect(sheet).toMatch(/<Text ref=\{pickerHeaderRef\} style=\{\[styles\.pickTitle[^\n]*accessibilityRole="header">/);
    expect(sheet).toMatch(/\{currentPick \? \(\s*<ActionButton\s+label="Remove"[\s\S]*?\) : \(\s*<ActionButton label="Skip" variant="link" onPress=\{closePicker\} \/>/);
    expect(sheet.indexOf('label="Remove"')).toBeGreaterThan(title);
    expect(z).toMatch(/pickTitle: \{ flex: 1, fontFamily: tokens\.font\.scriptureDisplay/);
  });

  it('each offer is one ruled row: thumbnail, accent motif, quoted excerpt, small-caps reference; tapping the row chooses', () => {
    const z = zone();
    const row = z.slice(z.indexOf('function ChoiceRow('), z.indexOf('export function DismissalZone('));
    expect(row).toMatch(/<Pressable\s+onPress=\{onPress\}/);
    expect(row).toMatch(/accessibilityState=\{\{ selected \}\}/);
    // seal-flow S04 (D04): the tick beside the title.
    const order = ['{thumbnail}', 'styles.choiceLabel', 'name="check"', '“{c.excerpt}”', 'styles.caps, styles.choiceRef'];
    let at = -1;
    for (const part of order) {
      const next = row.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
    // The chosen row: an accent frame round the picture and a tick, never a button.
    expect(row).toMatch(/borderColor: selected \? palette\.accent : 'transparent'/);
    expect(z).not.toMatch(/'Selected ✓'|label=\{selected \? |label="Choose"/);
    expect(z).toMatch(/choiceRow: \{[^}]*minHeight: 48,[^}]*borderBottomWidth: StyleSheet\.hairlineWidth/);
    expect(z).toMatch(/caps: \{[^}]*textTransform: 'uppercase'/);
  });

  it('under the cloth: one small sealed row, then a centred caption (verse, dates or + Weave a verse in?)', () => {
    const z = zone();
    const order = [
      '<View style={styles.statusRow}>',
      'name="check"',
      'Reading sealed',
      '{chaptersWovenLine(journal.summary)}',
      '{inspected ? (',
      '<RuledCaps text={facts.material} color={palette.accent} rule={palette.accent} />',
      '“{currentPickExcerpt}”',
      '<RuledCaps text={pickerActionLabel} color={palette.accent} rule={palette.accent} chevron />',
      "icon={currentPick ? undefined : 'plus'}",
    ];
    let at = z.indexOf('<View style={styles.cloth}>');
    expect(at).toBeGreaterThan(-1);
    for (const part of order) {
      const next = z.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
    // The plates have no heading, note, "Hide the dates" or mono counts here.
    expect(z).not.toMatch(/Hide the dates|One more row in your cloth|sealedHeading|font\.mono, fontSize: 12, lineHeight: 18/);
    expect(z).toMatch(/pickCaption: \{ alignSelf: 'center'/);
  });

  it('a tapped patch of linen draws nothing over the cloth; its dates show under it', () => {
    const tapestry = codeOf(join(SRC, 'ui', 'art', 'Tapestry.tsx'));
    expect(tapestry).toMatch(/const QUIET_TARGET = \{ backgroundColor: 'transparent', borderWidth: 0 \} as const;/);
    expect(tapestry).not.toMatch(/borderWidth: 2 \}/);
    expect(tapestry).toMatch(/selected=\{selected\}/);
  });

  // seal-flow S02 (plate B02) supersedes plate screen-open: Read shows no cloth
  // before the seal. The swallow shows the hold; the journal shows the cloth.
  it('seal-flow S02: before the seal, the stage holds only the seal (no open cloth, count or "Ready to seal")', () => {
    const flow = codeOf(join(SRC, 'read', 'Read.tsx'));
    // seal-flow S03: the journal is its own page; the seal stays on the passage, never in the zone.
    expect(flow).toMatch(/<DismissalZone\s+book=\{session\.book\}\s+chapter=\{session\.chapter\}\s+sealed=\{session\.sealedToday\}\s+onBack=/);
    // seal-flow S03: the pre-seal cloth is read warm only for the journal's held bands (warmPriorRef), never shown on Read.
    expect(flow).not.toMatch(/ReadyToSeal|openCloth|readyToSeal=|now=\{openNow\}|setOpenNow|sealedFrom/);
    const z = zone();
    expect(z).not.toMatch(/function ReadyToSeal\(|Ready to seal|openCount|readyToSeal|readyCloth|\bready: \{/);
    expect(z).not.toMatch(/const open = /);
    const stage = z.slice(z.indexOf('<View style={styles.stage} onLayout={onLayout}>'));
    // Unsealed: nothing; the journal waits for the committed seal. The zone has no seal slot (S03).
    expect(stage).toMatch(/\{sealed \? \(\s*<View style=\{\[styles\.zone, onBack \? styles\.zoneUnderHeader : null\]\}>/);
    expect(z).not.toMatch(/\{sealed \? null : seal\}|\{sealed \? seal : null\}|seal\?: ReactNode/);
    expect(z).toMatch(/const journal = sealed \? journalProp : null;/);
    expect(z).toMatch(/const pickState = sealed \? pickStateProp : null;/);
    // The stepped reader stays for its other callers (loadOpenCloth in the tapestry tests).
    expect(codeOf(join(SRC, 'log', 'tapestry.ts'))).toMatch(/export function\* loadOpenClothSteps\(/);
  });

  // Emulator pass 8: the cloth was 88% of the screen; the plates run it past the text to ~95%.
  it('the cloth runs past the text by the plate amount', () => {
    const z = zone();
    // seal-flow S03: the column's constants live in journalLayout.ts (the held image is built from them).
    expect(codeOf(join(ROOT, 'src/read/journalLayout.ts'))).toMatch(/export const CLOTH_BLEED = tokens\.reading\.gutter - 10;/);
    expect(codeOf(join(ROOT, 'src/read/journalLayout.ts'))).toMatch(/export const ZONE_GUTTER = tokens\.reading\.gutter;/);
    expect(z).toMatch(/\bcloth: \{[^}]*marginHorizontal: -CLOTH_BLEED/);
    // The journal stands in the reading gutter (seal-flow S02: no pre-seal cloth to match).
    expect(z).toMatch(/\bzone: \{[^}]*paddingHorizontal: ZONE_GUTTER/);
    // seal-flow S03 (orchestrator change, PROGRESS "Width"): the cloth gets journalClothWidth explicitly, so the
    // derived width is the laid-out width. Match either line ending: under CRLF a '\n' search found nothing.
    const start = z.search(/<Tapestry\r?\n/);
    expect(start).toBeGreaterThan(-1);
    const tapestry = z.slice(start, z.indexOf('/>', z.indexOf('onReplayCancel={replay.cancelled}')));
    expect(tapestry).toMatch(/\bwidth=\{clothWidth\}/);
    expect(z).toMatch(/const clothWidth = journalClothWidth\(windowWidth, insets\.right\);/);
    const phone = 411;
    const plate = 357 / 376; // screen-open and screen-journal
    expect(Math.abs((phone - 2 * 10) / phone - plate)).toBeLessThan(0.02);
  });

  it('"You finished James." lines up with the rows, and dates keep the verse caption\'s height', () => {
    const z = zone();
    const finished = z.match(/\bfinished: \{[^}]*\}/)?.[0] ?? '';
    expect(finished).toMatch(/fontSize: 15/);
    expect(finished).not.toMatch(/textAlign/);
    expect(z).toMatch(/\bcaption: \{[^}]*justifyContent: 'center'[^}]*minHeight: 90/);
  });

  // Plate audit 2026-12-23 (screen-open FAIL): the plate shows the journal's
  // heading over the open cloth before the seal; the app had none.
  it('the journal heading (date, light and time, title, replay) sits above the cloth', () => {
    const z = zone();
    const block = z.slice(z.indexOf('<View style={styles.stage} onLayout={onLayout}>'));
    const order = ['<JournalHeading', 'day={day}', 'title={readingLabel}', 'time={headingTime}', 'control={', '<Tapestry', 'Reading sealed'];
    let at = -1;
    for (const part of order) {
      const next = block.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
    // The same heading before and after the seal: one element, over the one cloth.
    expect(block.match(/<JournalHeading/g)).toHaveLength(1);
    expect(block.indexOf('<JournalHeading')).toBeLessThan(block.indexOf('<View style={styles.cloth}>'));
    expect(block).toMatch(/timeLabel=\{\(clock\) => \(sealedAt \? `Sealed at \$\{clock\}` : headingTime \? `\$\{clock\}, \$\{headingTime\.light\}` : clock\)\}/);
    // seal-flow S02: the clock is the seal's own (no pre-seal "now" any more).
    expect(z).toMatch(/const headingTime = sealedAt;/);
    // seal-flow S03: with the page header the control (and its kept place) is the header's.
    expect(block).toMatch(/controlComing=\{!onBack && keepsReplayPlace\(\{ sealed, journalLoaded: journal !== null, artwork, reduced \}\)\}/);
    expect(z).toMatch(/\) : controlComing \? \(\s*<View style=\{styles\.replayPlace\} \/>\s*\) : null\}/);
    expect(z).toMatch(/replayPlace: \{ flexShrink: 0, minWidth: tokens\.control\.minTarget, minHeight: tokens\.control\.minTarget \}/);
    expect(codeOf(join(SRC, 'ui', 'controls.tsx'))).toMatch(/iconButton: \{\s*minHeight: tokens\.control\.minTarget,\s*minWidth: tokens\.control\.minTarget,/);
    const heading = z.slice(z.indexOf('function JournalHeading('), z.indexOf('interface ChoiceRowProps'));
    const parts = ['{journalDate(day)}', 'SKY_ICON[time.light]', '{clock}', '{title}', '<IconButton accessibilityLabel={control.label}'];
    at = -1;
    for (const part of parts) {
      const next = heading.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
    // Flow passes the day and the reading's title.
    const flow = codeOf(join(SRC, 'read', 'Read.tsx'));
    expect(flow).not.toMatch(/now=\{openNow\}|setOpenNow/);
    expect(flow).toMatch(/day=\{today\}\s+readingLabel=\{sealedLabel\}/);
    // Under reduced motion there is no replay.
    expect(block).toMatch(/control=\{!onBack && hasTapestry && !reduced \? replayIcon : null\}/);
    expect(z).toMatch(/const headerControl =\s*hasTapestry && !reduced && endState \? \(/);
  });

  // Device check of f4d2efd (2026-12-23): after the hold the cloth box was
  // still empty ~0.35–0.5 s. ReadyToSeal's cloth unmounted and the journal
  // mounted a new Skia Canvas elsewhere, which cannot paint until Skia's first
  // draw has run. Variant A: the cloth's element is never remounted across the
  // seal; the seal moves over it instead.
  it('sealing keeps the one cloth Canvas: same element path before and after, only the seal moves', () => {
    const flow = codeOf(join(SRC, 'read', 'Read.tsx'));
    // seal-flow S03 supersedes variant A: the seal stays on the passage page and the
    // journal (one zone) is the journal page's, kept mounted once shown for the reading.
    expect(flow.match(/<DismissalZone\b/g)).toHaveLength(1);
    expect(flow.match(/<SealZone\b/g)).toHaveLength(1);
    const passage = flow.slice(flow.indexOf('<SlideSection slide={pages} id="passage"'), flow.indexOf('<SlideSection slide={pages} id="journal"'));
    const journalPage = flow.slice(flow.indexOf('<SlideSection slide={pages} id="journal"'), flow.indexOf('</SlideLayer>'));
    expect(passage).toMatch(/<SealZone\b/);
    expect(passage).not.toMatch(/<DismissalZone\b/);
    expect(journalPage).toMatch(/\{journalMounted \? \(\s*<ScrollView ref=\{journalScrollRef\}[^>]*>\s*<DismissalZone\b/);
    expect(flow).not.toMatch(/seal=\{/);

    const z = zone();
    const body = z.slice(z.indexOf('export function DismissalZone('));
    const stage = body.slice(body.indexOf('<View style={styles.stage} onLayout={onLayout}>'));
    expect(stage.length).toBeLessThan(body.length);
    // One Tapestry in the zone, at one path: stage › zone › completion › cloth › Tapestry.
    // The path's elements are the same type in both phases (only styles change), and
    // their slots are fixed: the seal takes the first slot after the seal, the last before.
    expect(body.match(/<Tapestry\b/g)).toHaveLength(1);
    const path = [
      '<View style={styles.stage} onLayout={onLayout}>',
      '{onBack ? (',
      '{sealed ? (',
      '<View style={[styles.zone, onBack ? styles.zoneUnderHeader : null]}>',
      '<View style={styles.completion}>',
      '<View style={styles.headingBlock}>',
      '<JournalHeading',
      '<View style={styles.cloth}>',
      // seal-flow S03: while the slide runs, the held image (or a paper box), no canvas; then the one Tapestry.
      '{artwork && holding && !canvasNow ? (',
      ') : artwork && clothShown ? (',
      'style={{ width: clothWidth }}',
      '<Tapestry',
    ];
    let at = -1;
    for (const part of path) {
      const next = stage.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
    // Nothing keys the cloth or its parents by phase (a changed key would remount it).
    const tapAt = stage.indexOf('<Tapestry');
    expect(stage.slice(0, tapAt)).not.toMatch(/\bkey=/);
    expect(stage.slice(tapAt, stage.indexOf('/>', tapAt))).not.toMatch(/\bkey=/);
    // seal-flow S02: no open cloth before the seal; a handed-off cloth (if a caller gives one) holds until the journal loads.
    expect(z).toMatch(/const clothShown = weave\s*\? \{ snapshot: weave\.snapshot/);
    expect(z).toMatch(/: journal === null && handoff\s*\? \{ snapshot: handoff\.snapshot, details: handoff\.details/);
    // A replay watched before the seal ends at it, in that render: the journal starts stopped.
    expect(z).toMatch(/if \(phaseShown !== phase\) \{\s*setPhaseShown\(phase\);\s*setReplayStatus\('stopped'\);/);

    // seal-flow S03: the seal stays mounted on the passage; its attempt is captured before the one await.
    expect(flow).toMatch(/dispatchPage\(\{ type: 'begin', prior \}\);[\s\S]{0,200}if \(!attempt\) return false;\s*setSealError\(null\);\s*setSealedHere\(\{ day: today, held \}\);[\s\S]{0,200}await session\.seal\(/);
    expect(flow.match(/await session\.seal\(/g)).toHaveLength(1);
    expect(flow).toMatch(/sealedJustNow=\{sealedHere\?\.day !== today \? null : sealedHere\.held \? 'held' : 'tapped'\}/);
    // Its line is placed in the scroll content through the stage's own Y.
    expect(flow).toMatch(/sealLineY\.value = sealStageY\.current \+ y;/);
    expect(flow).toMatch(/sealStageY\.current = e\.nativeEvent\.layout\.y;/);
    // ClothCanvas draws one Canvas, at rest and in motion.
    const tapestry = codeOf(join(SRC, 'ui', 'art', 'Tapestry.tsx'));
    expect(tapestry.match(/<Canvas\b/g)).toHaveLength(1);
  });

  // Plate audit 2026-12-23: "James 5 · sitting 1 of 2" pushed the replay icon half off screen.
  it('a long title wraps in its own column and the replay control keeps its whole 44-point target on screen', () => {
    const z = zone();
    expect(z).toMatch(/title: \{\s*flex: 1,\s*minWidth: 0,\s*flexShrink: 1,/);
    expect(z).toMatch(/titleRow: \{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: tokens\.space\[2\] \}/);
    expect(z).toMatch(/replayButton: \{ flexShrink: 0 \}/);
    expect(z).toMatch(/<IconButton accessibilityLabel=\{control\.label\} onPress=\{control\.onPress\} style=\{styles\.replayButton\}>/);
    // IconButton keeps the 44 pt floor itself (tokens.control.minTarget).
    const controls = codeOf(join(SRC, 'ui', 'controls.tsx'));
    const icon = controls.slice(controls.indexOf('iconButton: {'));
    expect(icon.slice(0, icon.indexOf('}'))).toMatch(/minWidth: tokens\.control\.minTarget|width: tokens\.control\.minTarget/);
    expect(icon.slice(0, icon.indexOf('}'))).toMatch(/minHeight: tokens\.control\.minTarget|height: tokens\.control\.minTarget/);
  });

  // Plate audit 2026-12-23 (e-return1 FAIL): on seal the cloth became a flat
  // BookCloth placeholder (journal not yet loaded), then a blank box for
  // ~0.8 s (the new picture being woven), before the woven cloth returned.
  it('on seal the open cloth stays on screen until the sealed cloth is woven, and the reveal weaves over it', () => {
    const flow = codeOf(join(SRC, 'read', 'Read.tsx'));
    // seal-flow S02: Read has no open cloth to hand off, so Flow passes none (S03 holds the prior bands).
    expect(flow).not.toMatch(/setSealedFrom|sealedFrom=/);
    const z = zone();
    // A handed-off cloth, when a caller gives one, still takes the cloth's place (not BookCloth), in the same Tapestry.
    expect(z).toMatch(/: journal === null && handoff\s*\? \{ snapshot: handoff\.snapshot, details: handoff\.details/);
    expect(z).toMatch(/\) : artwork && clothShown \? \(/);
    // seal-flow S03: or, on a fresh seal, the bands it had before (prior), held while the journal slides in.
    expect(z).toMatch(/snapshot=\{clothShown\.snapshot\}[\s\S]{0,200}before=\{before\}\s+holdBefore=\{holdBefore\}/);
    expect(z).toMatch(/handoff \?\?\s*\(animateCloth && !reduced && prior && prior\.weave\.book === book\s*\? prior\.details\s*\? \{ snapshot: prior\.weave, details: prior\.details \}\s*: \{ snapshot: held \? holdDetails\(prior\.weave, held\) : prior\.weave, details: priorDetails \}/);
    const tapestry = codeOf(join(SRC, 'ui', 'art', 'Tapestry.tsx'));
    // The earlier picture is only ever read from the cache, never woven for the handoff.
    const cached = tapestry.slice(tapestry.indexOf('function cachedPictureFor('), tapestry.indexOf('function safePictureFor('));
    expect(cached).toMatch(/return pictures\.peek\(snapshotKey\(snapshot, chapter, details\)\) \?\? null;/);
    expect(cached).not.toMatch(/record\(|wovenWithDetails|tapestryCloth/);
    expect(tapestry).toMatch(/const beforeShown = beforeDrawn && w > 0 \? beforeDrawn : null;/);
    // seal-flow S03: held, the earlier bands or nothing yet; never the finished cloth first.
    expect(tapestry).toMatch(/const shown = holdFrame \? \(heldDrawn \?\? beforeShown\) : \(finalDrawn \?\? held \?\? beforeShown\);/);
  });

  // Plate re-audit 2026-12-23 (e-return1 FAIL again): after the hold the cloth
  // box was still empty for ~0.6–0.75 s, then the old cloth came back still.
  // The journal's Canvas is new; its first picture is sent by Skia's own task,
  // which ran only after the sealed commit's effects, and the journal effect
  // wove the sealed cloth (loadSealPickState) right there.
  it('on seal the open cloth paints on the first frame: nothing heavy runs before it, and it cannot be evicted', () => {
    const flow = codeOf(join(SRC, 'read', 'Read.tsx'));
    const effect = flow.slice(flow.indexOf('const target = { day: today, book: session.book, chapter: session.chapter };'));
    const body = effect.slice(0, effect.indexOf('}, [journalReady, active, db, today'));
    // S14 review fix 2: a failed pick read hides the picker (null), never throws from the frame timer.
    expect(body).toMatch(/const load = \(\) => \{\s*const t0 = DEBUG_TIMING \? performance\.now\(\) : 0;\s*setJournal\(loadJournal\(db, target, JOURNAL_CANON\)\);[\s\S]{0,700}try \{\s*setPickState\(loadSealPickState\(db, JOURNAL_CANON, target\)\);\s*\} catch \(e\) \{\s*setPickState\(null\);\s*logErrorQuietly\(db, 'tapestry: loadSealPickState failed', e\);\s*\}\s*if \(DEBUG_TIMING && fresh\)[^\n]*\n\s*\};/);
    // seal-flow S03: only a fresh seal reads its prior bands; a failure falls back quietly.
    expect(body).toMatch(/if \(fresh && pageRef\.current\?\.prior == null\) \{\s*try \{\s*const weave = priorCoverage\(readWeaveEvents\(db\), target, JOURNAL_CANON\);\s*setPrior\(weave \? \{ weave \} : null\);/);
    // seal-flow S02 fix 1, S03: keyed on the fresh seal, the load waits until the page slide has started.
    expect(body).toMatch(/const fresh = sealingHere \|\| justSealedOn === today;/);
    // seal-flow S03 timing: only once the page is at rest (the held image covers the wait).
    expect(body).toMatch(/if \(fresh && journalRef\.current === null && pageView !== 'journal'\) return;/);
    expect(body).toMatch(/if \(deferJournalLoad\(\{ handoff: fresh, loaded: journalRef\.current !== null \}\)\) \{\s*return afterDrawnFrame\(load\);\s*\}\s*load\(\);/);
    // Loaded nowhere else synchronously.
    expect(flow.match(/loadSealPickState\(/g)).toHaveLength(1);
    const tapestry = codeOf(join(SRC, 'ui', 'art', 'Tapestry.tsx'));
    // The cloth on screen is pinned outside the bound (a pre-seal replay records a picture per step).
    expect(tapestry).toMatch(/const pictures = createPictureCache<Drawn>\(MAX_PICTURES\);/);
    expect(tapestry).toMatch(/if \(drawn\) pictures\.show\(key, drawn\);\s*setState\(\{ key, cloth, drawn \}\);/);
    // Until the seal's first step is set, the earlier cloth stays (no frame of the whole new cloth).
    expect(tapestry).toMatch(/const waitingSeal = replayMode === 'seal' && replayStatus === 'resumed' && active === null && !reduced;/);
    expect(tapestry).toMatch(/const holdFrame = \(holdBefore && !reduced\) \|\| waitingSeal;/);
    // Its first frame is drawn at the last measured width, not an empty box awaiting layout.
    expect(tapestry).toMatch(/const \[measured, setMeasured\] = useState\(lastMeasured\);/);
    // A fresh seal's steps weave over that same picture; a resumed step is the same step, pictures and all.
    expect(tapestry).toMatch(/const ground = replayMode === 'seal' && before \? \(beforeRef\.current \?\? safePictureFor\(before\.snapshot, chapter, before\.details\)\) : null;/);
    expect(tapestry).toMatch(/const prevDrawn = ground \? ground\.drawn : safePictureFor\(prev, chapter\);/);
    expect(tapestry).toMatch(/startStep\(\{ \.\.\.cur \}, true\)/);
  });

  // Device check of variant A (2026-12-23): the remounted seal showed "Hold to
  // seal" for a frame, then "Sealed · day N" snapped in.
  it('a seal made just now keeps its last words and starts its crossfade after the first sealed frame', () => {
    const seal = codeOf(join(SRC, 'read', 'SealZone.tsx'));
    expect(seal).toMatch(/const lastWords = sealed && sealedJustNow \? \(sealedJustNow === 'held' \? 'Keep holding…' : 'Sealing…'\) : null;/);
    // seal-flow S03: frozen while the journal slides in, the face says "Reading sealed" (C01).
    expect(seal).toMatch(/const helperText = frozen \? 'Reading sealed' : \(lastWords \?\? restingText\);/);
    // Only the hold is "held"; a tap (screen reader, reduced motion) and the two-tap confirm are not.
    expect(seal.match(/triggerSuccess\(true\)/g)).toHaveLength(1);
    // seal-flow S01: every tap face and the second tap share one guarded submit through `tap`.
    expect(seal.match(/triggerSuccess\(false\)/g)).toHaveLength(1);
    expect(seal).not.toMatch(/onPress=\{triggerSuccess\}/);
    // The fade starts in one place, after the frame, and unmounting cancels it.
    expect(seal.match(/sealFade\.value = withTiming\(/g)).toHaveLength(1);
    expect(seal).toMatch(/return \(\) => \{\s*cancel\(\);\s*if \(id !== null\) clearTimeout\(id\);/);
    // The fading pill is no longer a seal to press for a screen reader, in either form, nor dimmed.
    expect(seal.match(/importantForAccessibility=\{sealed \? 'no-hide-descendants' : 'auto'\}/g)).toHaveLength(2);
    expect(seal.match(/accessibilityElementsHidden=\{sealed\}/g)).toHaveLength(2);
    // seal-flow S02 fix B10: the state's dim is inside the animated opacity, only while unsealed.
    expect(seal).toMatch(/opacity: faceOpacity\(sealFade\.value, faceBusy, faceEnabled\),/);
    expect(seal).toMatch(/const faceBusy = busy && !sealed;\s*const faceEnabled = canSeal \|\| sealed;/);
    expect(seal).not.toMatch(/styles\.busy|styles\.disabled/);
  });

  it("a fresh seal's reveal clock starts after the step is drawn, and a pause before that spends nothing", () => {
    const tapestry = codeOf(join(SRC, 'ui', 'art', 'Tapestry.tsx'));
    const run = tapestry.slice(tapestry.indexOf('const startStep = '), tapestry.indexOf("if (replayStatus === 'stopped'"));
    // The clip's clock and the step timer start together, in run() only.
    const begin = run.slice(run.indexOf('const run = () => {'), run.indexOf('beginRef.current = { run'));
    expect(begin).toMatch(/clockRef\.current = Date\.now\(\);\s*clock\.value = withTiming\(step\.start \+ 1,/);
    expect(begin).toMatch(/timerRef\.current = setTimeout\(/);
    expect(tapestry.match(/clock\.value = withTiming\(/g)).toHaveLength(1);
    expect(run).toMatch(/beginRef\.current = \{ run, drawn: modeRef\.current === 'seal' && step\.remainingMs >= step\.stepMs \};/);
    // Begun from an effect on the step's own commit, not from the task that set it; a replay's at once.
    expect(run).toMatch(/if \(!begin\.drawn\) return begin\.run\(\);\s*cancelWaitRef\.current = afterDrawnFrame\(\(\) => \{\s*cancelWaitRef\.current = null;\s*begin\.run\(\);\s*\}\);\s*\}, \[active\]\);/);
    expect(tapestry).toMatch(/const clearTimer = \(\) => \{\s*clockRef\.current = null;\s*beginRef\.current = null;\s*cancelWaitRef\.current\?\.\(\);/);
    expect(tapestry).toMatch(/const elapsed = clockRef\.current === null \? 0 : Math\.max\(0, Date\.now\(\) - clockRef\.current\);\s*clearTimer\(\);/);
  });

  // Plates e-return1 and j-return1: the fell line rises across the whole width
  // with the glint on it (geometry: test/tapestryReveal.test.ts).
  it('a reveal clips the next picture to the rising band and draws the fell line and glint, on the same Canvas', () => {
    const tapestry = codeOf(join(SRC, 'ui', 'art', 'Tapestry.tsx'));
    const canvas = tapestry.slice(tapestry.indexOf('const ClothCanvas = memo('), tapestry.indexOf('const STAR_PATH'));
    // Per frame: two small paths and the glint's place, as worklets. Never a picture.
    expect(canvas).toMatch(/const clip = useDerivedValue\(\(\) => \{\s*const path = Skia\.PathBuilder\.Make\(\);\s*for \(const polygon of clothShape\(weaving, stepProgress\(clock\.value, start\)\)\) path\.addPoly\(polygon, true\);\s*return path\.build\(\);\s*\}\);/);
    expect(canvas).toMatch(/const fell = useDerivedValue\(\(\) => \{\s*const path = Skia\.PathBuilder\.Make\(\);\s*for \(const run of fellRuns\(weaving, stepProgress\(clock\.value, start\)\)\) path\.addPoly\(run, false\);\s*return path\.build\(\);\s*\}\);/);
    // All of them derived values: Reanimated runs those before Skia's draw. usePathValue's paths came a frame late.
    expect(canvas).not.toMatch(/usePathValue\(/);
    expect(canvas).toMatch(/shuttleAt\(weaving, stepProgress\(clock\.value, start\)\)/);
    expect(canvas).toMatch(/const glintOpacity = useDerivedValue\(\(\) => \(shuttleLit\(weaving, stepProgress\(clock\.value, start\)\) \? 1 : 0\)\);/);
    expect(canvas).not.toMatch(/record\(|pictureFor|createPicture/);
    // Two recorded pictures at most while weaving, the earlier cloth and the next; one at rest.
    expect(canvas.match(/<Picture\b/g)).toHaveLength(3);
    // The earlier picture whole, waiting on no progress, so no late frame can leave a hole (device pass 9);
    // then the woven part of the next, then line and glint inside the border.
    expect(canvas).toMatch(/<>\s*<Group clip=\{rect\(0, BODY\[0\], W, BODY\[1\] - BODY\[0\]\)\}>\s*<Picture picture=\{prev\} \/>\s*<\/Group>\s*<Group clip=\{clip\}>\s*<Picture picture=\{picture\} \/>\s*<\/Group>\s*\{weaving \? \(\s*<Group clip=\{rect\(0, Y0, W, Y1 - Y0\)\}>/);
    // With no earlier picture, or a pause that changes nothing on screen, the picture is whole: no wipe.
    expect(canvas).toMatch(/\{revealing && prev \? \(/);
    expect(tapestry).toMatch(/const still = active !== null && active\.prevDrawn === active\.nextDrawn;/);
    expect(tapestry).toMatch(/revealing=\{animating && !still\}/);
    expect(canvas).toMatch(/<Path path=\{fell\}[^>]*strokeWidth=\{4\.5\}[^>]*color=\{SHADOW\} \/>\s*<Path path=\{fell\}[^>]*strokeWidth=\{2\}[^>]*color=\{PAPER\} \/>/);
    expect(canvas).toMatch(/<Group transform=\{shuttle\} opacity=\{glintOpacity\}>/);
    expect(canvas).toMatch(/<Circle cx=\{0\} cy=\{0\} r=\{GLINT_GLOW_R\}>/);
    expect(canvas).toMatch(/<Path path=\{STAR_PATH\} color=\{GLINT_STAR\} \/>/);
    expect(canvas.match(/<Canvas\b/g)).toHaveLength(1);
    expect(canvas).toMatch(/a\.weaving === b\.weaving/);
    expect(tapestry).toMatch(/const weaving = pause \? null : revealOf\(prev, next, chapter, rising\);/);
    expect(tapestry).toMatch(/weaving=\{animating \? active\.weaving : null\}/);
  });

});

// page-transitions S04 — the swallow follows the real launch steps. The
// reading always wins: nothing here may hold onLaunched, a tap, focus, the
// saved place or an error for the art.
describe('the launch swallow (page-transitions S04)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('session.load takes an optional read-only observer, told only for the current generation and isolated from faults', () => {
    const session = read('src/state/session.ts');
    expect(session).toMatch(/load\(db: SqlDb, log: Log, text: TextProvider, today: string, observe\?: LoadObserver\): Promise<void>;/);
    expect(session).toMatch(/if \(!observe \|\| generation !== loadGeneration\) return;\s*try \{\s*observe\(stage\);\s*\} catch/);
    expect(session).toMatch(/tell\(observe, generation, 'opening'\);\s*try \{\s*const portion = await loadPortion/);
    expect(session).toMatch(/if \(generation !== loadGeneration\) return; \/\/ superseded[^\n]*\n\s*if \(verses\.length > 0\) tell\(observe, generation, 'preparing'\);/);
    expect(session.match(/tell\(observe, generation/g)).toHaveLength(3);
  });

  it('Flow gives each launch load its own guarded observer and retires it on supersession and cleanup', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).not.toMatch(/launchBook/);
    expect(flow).toMatch(/if \(attempt !== loadAttempt\.current \|\| !launching\.current\) return;/);
    expect(flow).toMatch(/void session\.load\(db, log, text, today, observe\);/);
    expect(flow).toMatch(/return \(\) => \{\s*loadAttempt\.current\+\+;/);
    expect(flow).toMatch(/const handleRetryLoad = useCallback\(\(\) => \{\s*startLoad\(\);/);
    expect(flow.match(/session\.load\(/g)).toHaveLength(1);
    // The error screen still replaces the launch and releases the splash.
    expect(flow).toMatch(/if \(session\.status === 'error'\) releaseSplash\(\)/);
  });

  it('the departing swallow is decided at dismissal and never delays the reading', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/mark\('launchDismissed'\);\s*handOff\.current\(\);/);
    // Per attempt: the clock at the attempt's start, and the attempt the line was drawn for.
    expect(flow).toMatch(/attemptStartMs\.current = flight\.clock\.value;\s*setFlightState\(beginAttempt\(attempt\)\);/);
    expect(flow).toMatch(/clockMs: flight\.clock\.value,\s*attemptStartMs: attemptStartMs\.current,/);
    expect(flow).toMatch(/resolvedAttempt: loadAttempt\.current,[^\n]*\n?\s*drawnAttempt: flightState\.attempt,/);
    expect(flow).toMatch(/if \(plays\) setDeparture\(\{ from: flight\.progress\.value \}\);/);
    expect(flow).toMatch(/if \(!active \|\| reducedMotion \|\| !appearance\.artwork\) setDeparture\(null\);/);
    expect(flow).toMatch(/\{departure \? \(\s*<SwallowDeparture /);
    const flight = read('src/ui/flight.ts');
    expect(flight).toMatch(/export const HANDOFF_AFTER_MS = 1050;/);
    expect(flight).toMatch(/attemptVisibleMs\(c\.clockMs, c\.attemptStartMs\) >= HANDOFF_AFTER_MS/);
    expect(flight).toMatch(/c\.resolvedAttempt === c\.drawnAttempt/);
    // The departing page carries S01's woven seam on its trailing edge, from the same shift.
    const art = read('src/ui/SwallowFlight.tsx');
    expect(art).toMatch(/<SeamCloth height=\{height\} \/>/);
    expect(art).toMatch(/translateX: width \* \(1 - shift\) - SEAM_PEAK \/ 2/);
    expect(art).toMatch(/translateX: -width \* departureAt\(t\.value, 0\)\.shift/);
  });

  it('SwallowFlight is decoration only: no words, no touch, hidden from TalkBack, nothing without artwork', () => {
    const art = read('src/ui/SwallowFlight.tsx');
    expect(art).not.toMatch(/<Text\b|<Pressable|onPress|accessibilityLabel/);
    expect(art).toMatch(/if \(!artwork \|\| width <= 0\) return null;/);
    expect(art.match(/pointerEvents="none"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(art.match(/importantForAccessibility="no-hide-descendants"/g)?.length).toBeGreaterThanOrEqual(2);
    // S05: the chapter drawing is the top 760 × 458 of the same box.
    expect(art).toMatch(/const viewH = small \? CHAPTER_VIEW_H : VIEW_H;/);
    expect(art).toMatch(/viewBox=\{`0 0 \$\{VIEW_W\} \$\{viewH\}`\}/);
  });

  it('the flight runs on the UI thread: no JS frame loop, clocks cancelled when hidden, reduced, backgrounded or removed', () => {
    const art = read('src/ui/SwallowFlight.tsx');
    expect(art).not.toMatch(/requestAnimationFrame|setInterval|setTimeout|Math\.random/);
    expect(art).toMatch(/useFlightClock\(values\.clock, artwork && !still && active, startAt\);/);
    // Resumes from where it stopped: the run starts from the clock's current value.
    expect(art).toMatch(/const from = clock\.value;\s*clock\.value = withTiming\(CLOCK_SPAN_MS, \{ duration: Math\.max\(0, CLOCK_SPAN_MS - from\)/);
    // Hidden Read stops the launch clock.
    expect(read('src/ui/LaunchWeave.tsx')).toMatch(/still=\{reducedMotion\} active=\{active\} \/>/);
    expect(read('src/read/Read.tsx')).toMatch(/stage=\{flightState\}\s*active=\{active\}/);
    expect(art).toMatch(/if \(state === 'active'\) go\(\);\s*else cancelAnimation\(clock\);/);
    expect(art).toMatch(/if \(still\) \{\s*cancelAnimation\(progress\);\s*progress\.value = target;/);
    expect(art).toMatch(/if \(state !== 'active'\) end\(\);/);
    expect(art).toMatch(/const frame = useDerivedValue\(/);
    // Recheck: every run on the drawing's shared values is cancelled in the commit that
    // unmounts it (layout-effect cleanups), and nothing can start a run after cleanup.
    expect(art).not.toMatch(/\buseEffect\(/);
    expect(art).toMatch(/function useFlightClock[\s\S]*?useLayoutEffect\(\(\) => \{[\s\S]*?const go = \(\) => \{\s*if \(!alive\) return;[\s\S]*?return \(\) => \{\s*alive = false;\s*sub\.remove\(\);\s*cancelAnimation\(clock\);/);
    expect(art).toMatch(/progress\.value = withTiming\(target[^\n]*\n\s*return \(\) => cancelAnimation\(progress\);/);
    expect(art).toMatch(/return \(\) => \{\s*ended = true;[^\n]*\n\s*sub\.remove\(\);\s*cancelAnimation\(t\);/);
    expect(art.match(/withTiming\(/g)).toHaveLength(3); // clock, line, departure: each cancelled above
    expect(art).not.toMatch(/withRepeat/);
  });

  it('LaunchWeave keeps one polite status per real step, the static alternative and the stall Retry', () => {
    const launch = read('src/ui/LaunchWeave.tsx');
    expect(launch).toMatch(/'Finding your place…', 'Opening the chapter…', 'Preparing the page…'/);
    expect(launch.match(/accessibilityLiveRegion="polite"/g)).toHaveLength(1);
    expect(launch).toMatch(/STATUS\[Math\.min\(stage\.stop, STATUS\.length - 1\)\]/);
    expect(launch).toMatch(/\{artwork \? \(/); // hidden artwork keeps the words alone
    expect(launch).toMatch(/useThreadProgress\(flight\.progress, amountOf\(stage\), reducedMotion, stage\.attempt\);/);
    expect(launch).toMatch(/\{stalled && !done \? <ActionButton label="Retry" onPress=\{onRetry\} \/> : null\}/);
    expect(launch).toMatch(/mark\('weaveFirstFrame'\);\s*releaseSplash\(\);/);
    // Each attempt arms its own watchdog and clears the last stall, so a Retry's steps show again.
    expect(launch).toMatch(/useEffect\(\(\) => \{\s*setStalled\(false\);\s*const stall = setTimeout\(\(\) => setStalled\(true\), STALL_MS\);\s*return \(\) => clearTimeout\(stall\);\s*\}, \[stage\.attempt\]\);/);
  });
});

// page-transitions S05 — the smaller swallow follows a chapter's real request.
// The text, its source and every action win over the art; a covered page
// neither animates nor announces.
describe('the chapter swallow (page-transitions S05)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('the Library passes visibility (active and top) to its chapter page; the sheet keeps the default', () => {
    const library = read('src/library/Library.tsx');
    const page = library.slice(library.indexOf('function ChapterFramePage('), library.indexOf('// ── Search'));
    expect(page).toMatch(/backRef=\{p\.top \? p\.backRef : undefined\}\s*visible=\{p\.active && p\.top\}\s*\/>/);
    const viewer = read('src/library/ChapterViewer.tsx');
    expect(viewer).toMatch(/backRef, visible = true \}: ChapterPageProps\)/);
    expect(viewer).toMatch(/<ChapterPage reference=\{\{ mode: 'history', entry \}\} text=\{text\} db=\{db\} backRef=\{inner\} \/>/);
  });

  it('the loop takes the current attempt\'s real steps only, and the request keeps its stale-result guard', () => {
    const viewer = read('src/library/ChapterViewer.tsx');
    expect(viewer).not.toMatch(/ActivityIndicator/);
    expect(viewer).toMatch(/const mine = \+\+request\.current;/);
    expect(viewer).toMatch(/current: \(\) => mine === request\.current,/);
    expect(viewer).toMatch(/resolve: \(\) => resolveChapter\(text, book, chapter\),/);
    expect(viewer).toMatch(/setFlight\(\(s\) => flightStage\(s, attempt, event, ref\)\)/);
    expect(viewer).toMatch(/return \(\) => \{\s*request\.current\+\+;\s*\};\s*\}, \[load\]\);/);
    expect(viewer.match(/resolveChapter\(/g)).toHaveLength(1);
    // Preparing only for a result that really is this chapter.
    expect(viewer).toMatch(/valid: \(r\) => r\.book === book && r\.chapter === chapter && r\.verses\.length > 0 && r\.verses\.every\(\(v\) => v\.book === book && v\.chapter === chapter\),/);
    // The verses and their own notice, from the result: never the provider's current notice.
    expect(viewer).toMatch(/attribution=\{state\.result\.attribution\}/);
    expect(viewer).not.toMatch(/text\.attribution\(\)/);
    const flight = read('src/ui/flight.ts');
    expect(flight).toMatch(/if \(attempt === prev\.attempt && \(ref \?\? ''\) !== \(prev\.ref \?\? ''\)\) return prev;/);
    expect(flight).toMatch(/if \(!a\.current\(\)\) return;\s*if \(a\.valid\(result\)\) a\.step\(a\.attempt, a\.ref, 'preparing'\);/);
  });

  it('hides the drawing for 150 ms, says one current line politely only while seen, and keeps the error and Retry', () => {
    const viewer = read('src/library/ChapterViewer.tsx');
    expect(viewer).toMatch(/setTimeout\(\(\) => setShownFor\(attempt\), CHAPTER_SHOW_MS\)/);
    expect(viewer).toMatch(/artwork && !reduced \? CHAPTER_SPEAK_MS : CHAPTER_SHOW_MS/);
    expect(viewer).toMatch(/const said = speaking && visible \? chapterStatus\(flight\) : '';/);
    // M1: nothing shows or speaks before a real attempt's own timer (first render is attempt 0).
    expect(viewer).toMatch(/const \[shownFor, setShownFor\] = useState\(-1\);\s*const \[speakingFor, setSpeakingFor\] = useState\(-1\);/);
    expect(viewer).toMatch(/if \(!loading \|\| flight\.attempt <= 0\) return;/);
    expect(viewer).toMatch(/const real = loading && flight\.attempt > 0;\s*const shown = real && shownFor === flight\.attempt;\s*const speaking = real && speakingFor === flight\.attempt;/);
    // L4: the empty status keeps its height but is hidden from TalkBack.
    expect(viewer).toMatch(/importantForAccessibility=\{said \? 'auto' : 'no-hide-descendants'\}\s*accessibilityElementsHidden=\{!said\}/);
    // L5: the request's callback depends only on what it loads.
    expect(viewer).toMatch(/\}, \[text, book, chapter\]\);/);
    expect(viewer.match(/accessibilityLiveRegion=\{visible \? 'polite' : 'none'\}/g)).toHaveLength(3);
    expect(viewer).not.toMatch(/accessibilityLiveRegion="polite"/);
    expect(viewer).toMatch(/Couldn&apos;t load this chapter\.[\s\S]{0,80}<ActionButton label="Retry" onPress=\{load\}/);
    // A covered page's clock stops and its line jumps: nothing animates under the top.
    expect(viewer).toMatch(/still=\{reduced\}\s*active=\{visible\}\s*small\s*startAt=\{CHAPTER_SHOW_MS\}/);
    expect(viewer).toMatch(/useThreadProgress\(flightValues\.progress, amountOf\(flight\), reduced \|\| !visible \|\| !loading, flight\.attempt\);/);
    // Ready-only controls, unchanged.
    expect(viewer).toMatch(/\{state\.status === 'ready' && \(\s*<MakeReadingAction/);
    expect(viewer).toMatch(/\{state\.status === 'ready' && next && onNext \? \(/);
    expect(read('src/ui/flight.ts')).toMatch(/'Finding the chapter…', 'Opening the text…', 'Preparing the page…'/);
  });

  it('no departure for chapter loads: the drawing leaves in the ready commit and the verses appear in one cut', () => {
    const viewer = read('src/library/ChapterViewer.tsx');
    expect(viewer).not.toMatch(/SwallowDeparture|setDeparture|handsOff|drawnAttempt/);
    // Ready commits the verses at once; the drawing renders only while loading.
    expect(viewer).toMatch(/ready: \(result\) => setState\(\{ status: 'ready', result \}\),/);
    expect(viewer).toMatch(/const shown = real && shownFor === flight\.attempt;/);
    expect(viewer).toMatch(/\{loading && \(/);
    // The launch keeps S04's departure.
    expect(read('src/read/Read.tsx')).toMatch(/<SwallowDeparture /);
    expect(read('src/ui/SwallowFlight.tsx')).toMatch(/const at = launchBox\(width, height\);/);
    // L1: only the chapter drawing mounts the fade mapper; the launch's is a plain View.
    const art = read('src/ui/SwallowFlight.tsx');
    expect(art).toMatch(/return small \? \(\s*<ChapterFade clock=\{clock\} still=\{still\}>/);
    expect(art.match(/useAnimatedStyle\(\(\) => \(\{ opacity: chapterReveal/g)).toHaveLength(1);
    expect(art).toMatch(/function ChapterFade\(/);
  });
});

// seal-flow S02 — one filled action under the ink swallow (plates B01–B11, E01–E04, E06, E09, E12).
describe('seal-flow S02: hold the button and follow the swallow', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('one press area and one accessible target span the drawing and the face, in both routes', () => {
    const seal = read('src/read/SealZone.tsx');
    const hold = seal.slice(seal.indexOf('<GestureDetector'), seal.indexOf('</GestureDetector>'));
    expect(hold).toMatch(/\{artInTarget \? art : null\}\s*\{face_\}/);
    const afterTap = seal.indexOf('pillGone ? null : interactive');
    const tapped = seal.slice(seal.indexOf('<Pressable', afterTap), seal.indexOf('</Pressable>', afterTap));
    expect(tapped).toMatch(/\{artInTarget \? art : null\}\s*\{face_\}/);
    // S02 fix 4: reduced motion or TalkBack with Hold: only the face takes the tap; the drawing is inert, outside it.
    expect(seal).toMatch(/const artInTarget = !\(sealGesture === 'hold' && direct\);/);
    expect(seal).toMatch(/\{pillGone \|\| artInTarget \? null : art\}/);
    expect(seal).toMatch(/pointerEvents=\{artInTarget \? 'box-none' : 'none'\}/);
    // Exactly one of them is mounted: the hold face never also takes a tap. Frozen (S03) keeps the same tree, inert.
    expect(seal).toMatch(/\{pillGone \? null : interactive \? \(/);
    expect(hold).not.toMatch(/onPress=/);
    // The drawing says nothing and takes no touch: the target around it carries the label.
    const art = read('src/read/SealFlight.tsx');
    expect(art).not.toMatch(/<Text\b|<Pressable|onPress|accessibilityLabel/);
    expect(art).toMatch(/pointerEvents="none"\s+accessible=\{false\}\s+importantForAccessibility="no-hide-descendants"\s+accessibilityElementsHidden/);
    // No fell line, outlined pill or alternative link is left.
    expect(seal).not.toMatch(/fellLine|ROW_H|borderColor: holding|Use two taps instead/);
  });

  it('the face is the plan’s: filled accent with its own ink, 16/600, min 51, radius 4, centred, wider with large type', () => {
    const seal = read('src/read/SealZone.tsx');
    expect(seal).toMatch(/backgroundColor: down \? pressedFill : accent,/);
    expect(seal).toMatch(/transform: \[\{ scale: down \? SEAL_PRESSED_SCALE : 1 \}\]/);
    expect(seal).toMatch(/<Text style=\{\[styles\.pillLabel, \{ color: onAccent \}\]\}>\{helperText\}<\/Text>/);
    expect(seal).toMatch(/pill: \{\s*minHeight: SEAL_FACE\.minHeight,[\s\S]{0,140}borderRadius: SEAL_FACE\.radius,/);
    expect(seal).toMatch(/pillLabel: \{[^}]*fontWeight: '600',\s*fontSize: SEAL_FACE\.fontSize,/);
    expect(seal).toMatch(/const layout = sealLayout\(zoneWidth, fontScale, showArt\);/);
    expect(seal).toMatch(/const faceBox = \{ width: layout\.faceWidth, alignSelf: 'center' as const \};/);
    // No shadow or gradient on the face.
    expect(seal).not.toMatch(/shadow|elevation|Gradient/);
    // The armed (two taps) ring sits outside the face, so the face keeps its centre and width (A05).
    expect(seal).toMatch(/\{confirming \? <View pointerEvents="none" style=\{\[styles\.armedRing, \{ borderColor: accent \}\]\} \/> : null\}/);
  });

  it('the drawing follows the hold’s own progress on the UI thread: no clock, timer, effect or state per frame', () => {
    const art = read('src/read/SealFlight.tsx');
    expect(art).toMatch(/const p = sealPose\(progress\.value\);\s*return \{ s: swallowPaths\(p\), th: sealThreadPath\(p, progress\.value\) \};/);
    expect(art).not.toMatch(/withTiming|withRepeat|setTimeout|setInterval|requestAnimationFrame|useEffect|useLayoutEffect|useState|Math\.random/);
    // The shipped bird, never a second asset or imported HTML.
    expect(art).toMatch(/<SwallowBird frame=\{frame\} ink=\{palette\.ink\} ground=\{palette\.paper\} \/>/);
    // S02 fix 5: the bird is memoised and SealFlight takes only the shared value and its width; the dim is a wrapper's.
    expect(read('src/ui/SwallowFlight.tsx')).toMatch(/export const SwallowBird = memo\(function SwallowBird\(/);
    expect(art).toMatch(/export const SealFlight = memo\(function SealFlight\(\{ progress, width \}: SealFlightProps\)/);
    expect(read('src/ui/SwallowFlight.tsx')).toMatch(/<SwallowBird frame=\{frame\} ink=\{colours\.ink\} ground=\{colours\.ground\} \/>/);
    expect(art).not.toMatch(/\.png|\.html|require\(/);
    // The seal passes its one shared value; artwork off mounts nothing.
    const seal = read('src/read/SealZone.tsx');
    expect(seal).toMatch(/const showArt = artwork && \(!sealed \|\| frozen\);/);
    expect(seal).toMatch(/style=\{\[styles\.art, \{ width: layout\.artWidth \}, dim && styles\.artDim\]\}/);
    expect(seal).toMatch(/<SealFlight progress=\{ringProgress\} width=\{layout\.artWidth\} \/>/);
    // E09: the drawing is centred on the column, like the face.
    expect(seal).toMatch(/art: \{\s*alignSelf: 'center',/);
    // Guide, start dot and end ring in the reading palette; a blue strand day and night.
    expect(art).toMatch(/stroke=\{palette\.rule\} strokeWidth=\{stroke\}/);
    expect(art).toMatch(/fill=\{palette\.paper\} stroke=\{palette\.edge\}/);
    expect(art).toMatch(/resolved === 'night' \? tokens\.passage\.thread\.night : tokens\.passage\.thread\.day/);
  });

  it('a real hold commits only at 1,200 ms; release or a 20 pt slip unwinds over 220 ms; scroll is locked only for the gesture', () => {
    const seal = read('src/read/SealZone.tsx');
    expect(seal).toMatch(/useHoldGesture\(\s*ringProgress,\s*\{ holdMs: tokens\.seal\.holdMs, maxDriftPx: tokens\.seal\.maxDriftPx, releaseMs: UNWIND_MS, enabled: canSeal && !busy \}/);
    // Submit only from the native completion, and only for the same live reading in the foreground.
    expect(seal).toMatch(/onCommit: \(\) => \{\s*stopPulses\(\);\s*if \(!holdStillValid\(\)\) \{[\s\S]{0,200}setCancelled\('interrupted'\);\s*unwind\(\);\s*releaseHold\(\);\s*return;\s*\}\s*triggerSuccess\(true\);/);
    // S02 fix 3, 9: a slip at once is silent, an app-cut hold is neutral; only a real release logs hold_cancel.
    // Recheck 2 (A): the cancel's verdict waits HOLD_VERDICT_MS; leaving the foreground in that window makes it the app's.
    expect(seal).toMatch(/verdict\.current = setTimeout\(\(\) => \{\s*verdict\.current = null;\s*const left = awayCount\.current !== awayAt \|\| AppState\.currentState !== 'active';\s*const outcome = holdVerdict\(elapsed, cut, left\);\s*if \(outcome !== 'silent'\) setCancelled\(outcome\);\s*if \(logsHoldCancel\(outcome\)\) onHoldCancel\(\);[^\n]*\n\s*\}, HOLD_VERDICT_MS\);/);
    // The timer is cleared on a new press and on unmount.
    expect(seal).toMatch(/interrupted\.current = false;\s*clearVerdict\(\);/);
    expect(seal).toMatch(/stopPulses\(\);\s*clearVerdict\(\);\s*if \(holdingRef\.current\) scrollLockRef\.current\(false\);/);
    // S02 fix 7: the face leaving the hold with a finger down unwinds and releases.
    expect(seal).toMatch(/useEffect\(\(\) => \{\s*if \(face === 'hold' \|\| !holdingRef\.current\) return;\s*interrupted\.current = true;\s*unwind\(\);\s*releaseHold\(\);[\s\S]{0,80}\}, \[face\]\);/);
    // Device fix: back from the background, the face drops its pressed look; an unwind does too.
    // Recheck A: every AppState change writes the idle frame directly (no withTiming); a cut-off hold remounts the face and drawing on return.
    // Recheck 2 (A): every return to the foreground remounts the face and drawing, unconditionally.
    expect(seal).toMatch(/if \(state !== 'active'\) \{\s*wentAway\.current = true;\s*awayCount\.current \+= 1;\s*\}/);
    expect(seal).toMatch(/if \(!firing\.current && !sealedRef\.current\) \{\s*cancelAnimation\(ringProgress\);\s*ringProgress\.value = 0;\s*\}\s*pressed\.value = 0;\s*if \(state === 'active' && wentAway\.current\) \{\s*wentAway\.current = false;\s*setPaintKey\(\(n\) => n \+ 1\);/);
    expect(seal).not.toMatch(/cutOff/);
    expect(seal).toMatch(/key=\{`art-\$\{paintKey\}`\}/);
    expect(seal).toMatch(/<View key=\{`face-\$\{paintKey\}`\} style=\{faceBox\}>/);
    expect(seal).toMatch(/const unwind = \(\) => \{\s*pressed\.value = 0;/);
    // S02 fix 8: the line is placed from the measured row and face.
    expect(seal).toMatch(/onLineLayout\?\.\(zoneY\.current \+ rowY\.current \+ guideRef\.current\)/);
    expect(seal).toMatch(/const guideY = showArt \? layout\.guideY : faceH \/ 2;/);
    expect(seal).toMatch(/AppState\.currentState === 'active' && live\.current\.visible && pressIdentity\.current === live\.current\.identity/);
    // Release, background and unmount free the scroll at once and stop the pulses.
    expect(seal).toMatch(/const releaseHold = \(\) => \{\s*stopPulses\(\);\s*pressed\.value = 0;\s*pressIdentity\.current = null;\s*setHolding\(false\);\s*scrollLockRef\.current\(false\);/);
    expect(seal).toMatch(/if \(state !== 'active' && holdingRef\.current\) \{\s*interrupted\.current = true;\s*setCancelled\('interrupted'\);\s*releaseHold\(\);/);
    expect(seal).toMatch(/\(\) => \(\) => \{\s*stopPulses\(\);\s*clearVerdict\(\);\s*if \(holdingRef\.current\) scrollLockRef\.current\(false\);/);
    expect(seal).toMatch(/onPressIn: \(\) => \{\s*pressIdentity\.current = live\.current\.identity;\s*pressStartedAt\.current = Date\.now\(\);\s*interrupted\.current = false;\s*clearVerdict\(\);\s*pressed\.value = 1;[\s\S]{0,80}onScrollLock\(true\);/);
    // The recogniser itself is unchanged (shared with the reset hold).
    const gesture = read('src/ui/holdGesture.ts');
    expect(gesture).toMatch(/\.onStart\(\(\) => \{\s*committed\.value = true;/);
    expect(gesture).toMatch(/progress\.value = withTiming\(0, \{ duration: releaseMs \}\);/);
  });

  it('feedback: the floor, an early release and the session’s own refusal (mark), in one live line that never moves the face', () => {
    const seal = read('src/read/SealZone.tsx');
    expect(seal).toMatch(/color: error \? palette\.mark : palette\.muted/);
    // B01: before the last verse the face keeps "Hold to seal"; the line under it explains.
    expect(seal).not.toMatch(/Read to the end to seal/);
    expect(seal).toMatch(/const feedback = sealed \? '' : error \? error : \(holdNote\(cancelled\) \?\? \(!canSeal \? floorNote : ''\)\);/);
    expect(seal).toMatch(/accessibilityRole=\{error \? 'alert' : undefined\}/);
    expect(seal).toMatch(/sealGesture !== 'two' && styles\.noteRoom/);
    expect(seal).toMatch(/noteRoom: \{\s*minHeight: SEAL_FEEDBACK_H,/);
    // Saving holds the drawn thread, disables every route and stands the face back (B10).
    expect(seal).toMatch(/const dim = !canSeal \|\| busy;/);
    expect(seal).toMatch(/pointerEvents=\{sealed \|\| busy \? 'none' : 'auto'\}/);
    expect(seal).toMatch(/disabled=\{sealed \|\| !canSeal \|\| busy\}/);
    // Exactly one success signal, after a resolved seal.
    expect(seal.match(/NotificationFeedbackType\.Success/g)).toHaveLength(1);
  });

  it('Read keeps no pre-seal cloth: Flow passes none and keeps its reading guards and rehearsal', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).not.toMatch(/openCloth|openNow|sealedFrom|readyToSeal/);
    // seal-flow S03: read warm, idle and stepped (src/read/warmPrior.ts), into a ref the passage never renders.
    expect(flow).not.toMatch(/loadOpenClothSteps\(|runSteps\(/);
    expect(flow.match(/\bwarmPrior\(/g)).toHaveLength(1);
    expect(flow).toMatch(/if \(!warmReady \|\| !active\) return;/);
    // seal-flow S05 (s05r2-2 empty cloth): Read's leave releases the held image but keeps the prior;
    // coming back with the same key rebuilds only the image (one image, no second log read).
    expect(flow).toMatch(/const warmed = warmPriorRef\.current;\s*if \(warmed\?\.key === warmFor\) \{\s*if \(peekHeldCloth\(warmed\.prior\.imageKey\) !== null\) return;\s*return holdPriorImage\(warmed\.prior, session\.chapter, clothWidth, /);
    expect(flow).toMatch(/\}\s*\/\/ S14 re-review M1[^\n]*\n\s*return warmPrior\(/);
    expect(flow).toMatch(/warmPriorRef\.current = \{ key: warmFor, prior \};/);
    const warm = read('src/read/warmPrior.ts');
    expect(warm.match(/loadOpenClothSteps\(/g)).toHaveLength(1);
    expect(warm).toMatch(/runSteps\(\s*\(\) => loadOpenClothSteps\(db, canon, target\),\s*onIdle,/);
    expect(warm).toMatch(/const id = requestIdleCallback\(fn\);/);
    // A pick change makes the warm prior stale: it is dropped and re-woven under a new key.
    expect(flow).toMatch(/const warmFor = `\$\{dbId\}\|\$\{today\}\|\$\{session\.readingId\}\|\$\{warmEpoch\}\|\$\{Math\.round\(clothWidth\)\}`;/);
    expect(flow).toMatch(/if \(res\.ok \? res\.status !== 'noop' : pickFailureReloads\(res\.reason\)\) \{\s*warmPriorRef\.current = null;\s*setWarmEpoch\(\(n\) => n \+ 1\);/);
    expect(flow).not.toMatch(/warmPriorRef\.current[^;\n]*\}\s*\/>/);
    expect(flow).toMatch(/scriptureBottom\.value = y \+ height;/);
    expect(flow).toMatch(/const checkFitsOnScreen = useCallback\(/);
    expect(flow).toMatch(/onSeal=\{rehearsing \? useSealRehearsal\.getState\(\)\.finish : handleSeal\}/);
    expect(flow).toMatch(/onHoldCancel=\{rehearsing \? \(\) => undefined : handleHoldCancel\}/);
    // S02 fix 2, S03: before the journal loads, or when it is missing or failed, the cloth slot is empty, never the sample BookCloth.
    expect(codeOf(join(SRC, 'read', 'DismissalZone.tsx'))).toMatch(/\) : journal\?\.status !== 'ready' \? null : artwork \? <BookCloth /);
  });
});

// seal-flow S03 — the committed journal opens inside Read (plates C01–C07, D07–D09, E09, E11).
describe('seal-flow S03: open the saved journal inside Read', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('one retained Read tree: the passage and the journal are two panes of the shipped paired slide', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/const pages = usePageSlide\(pageKey, SEAL_PAGES, active, page\.view === 'entering', outerMoving, true\);/);
    expect(flow).toMatch(/<SlideLayer slide=\{pages\} style=\{styles\.pages\} ribbon=\{false\}>/);
    expect(flow.match(/<SlideSection slide=\{pages\} id="(passage|journal)"/g)).toEqual(['<SlideSection slide={pages} id="passage"', '<SlideSection slide={pages} id="journal"']);
    // seal-flow S03 recheck: at rest the page not shown is out of view by a plain style (kept mounted), restored for the next slide.
    expect(flow).toMatch(/<SlideSection slide=\{pages\} id="passage" shown=\{pageKey === 'passage'\} restStyle=\{styles\.paneAway\}/);
    expect(flow).toMatch(/<SlideSection slide=\{pages\} id="journal" shown=\{pageKey === 'journal'\} restStyle=\{styles\.paneAway\}/);
    expect(flow).toMatch(/paneAway: \{ opacity: 0 \},/);
    // No new navigator, route stack or bird asset.
    expect(flow).not.toMatch(/createStackNavigator|NavigationContainer|swallow\.png/);
    expect(read('src/read/sealPage.ts')).toMatch(/export const SEAL_PAGES = \['passage', 'journal'\] as const;/);
    // The scripture scroll, its anchors and its log guards stay on the passage.
    const passage = flow.slice(flow.indexOf('id="passage"'), flow.indexOf('id="journal"'));
    for (const part of ['<Animated.ScrollView', 'onScroll={onScroll}', '<ScriptureZone', '<SealZone', '<RunningTitle']) expect(passage, part).toContain(part);
  });

  it('the page off screen is inert, and reading events and the seal belong to the passage only', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/pointerEvents: shown \? \('auto' as const\) : \('none' as const\),\s*accessibilityElementsHidden: !shown,\s*importantForAccessibility: shown \? \('auto' as const\) : \('no-hide-descendants' as const\),/);
    expect(flow).toMatch(/activeRef\.current = passageLive;/);
    expect(flow).toMatch(/onScreen\.value = activeRef\.current;/);
    expect(flow).toMatch(/const handleSeal = useCallback\(async \(held: boolean\): Promise<boolean \| 'already'> => \{\s*if \(!activeRef\.current\) return false;/);
  });

  it('only a matching committed result opens the journal; one seal call, one notifier cancel', () => {
    const flow = read('src/read/Read.tsx');
    const seal = flow.slice(flow.indexOf('const handleSeal = useCallback('), flow.indexOf('// Dev builds only'));
    expect(seal.match(/session\.seal\(/g)).toHaveLength(1);
    expect(seal).toMatch(/session\.seal\(db, log, text, today, \{ readingId: session\.readingId \}\)/);
    expect(seal.match(/notifier\.cancelToday\(today\)/g)).toHaveLength(1);
    expect(flow.match(/notifier\.cancelToday\(/g)).toHaveLength(1);
    expect(seal).toMatch(/dispatchPage\(\{ type: 'result', token: attempt\.token, live: attempt\.live, outcome \}\)/);
    expect(seal).toMatch(/if \(result\.reason === 'already-sealed'\) return 'already';/);
    // Motion is never driven from sealedToday or justSealedOn: the page model decides.
    expect(flow).not.toMatch(/animateCloth=\{justSealedOn/);
    expect(flow).toMatch(/frozen=\{sealRowFrozen\(page\)\}/);
    // The journal is kept on its page only for this reading, and only on a sealed day.
    // A: mounted from the seal's begin (sealPage.ts mountsJournal), the canvas only once at rest.
    expect(flow).toMatch(/const journalMounted = !rehearsing && mountsJournal\(page, session\.sealedToday, journalKept === journalFor\);/);
    expect(flow).toMatch(/if \(DEBUG_TIMING && journalMounted\) console\.log\('\[seal\] journal mount', sinceSeal\(\)/);
  });

  it('the reveal waits for the visible journal; the offer for the visible journal and its own seal', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/visible=\{journalVisible\(page, active\)\}/);
    // seal-flow S04: the offer's waits and suppressions are DismissalZone's offerDecision (sealPage.ts).
    expect(flow).toMatch(/pickOfferArmed=\{pickOfferArmed && page\.offerPending && !rehearsing\}/);
    expect(flow).toMatch(/pageView=\{page\.view\}\s*offerActive=\{active\}\s*offerCompeting=\{competingSheetOpen \|\| overlayOpen\}/);
    expect(flow).toMatch(/if \(!active \|\| competingSheetOpen \|\| overlayOpen\) dispatchPage\(\{ type: 'interrupt' \}\);/);
    const zone = read('src/read/DismissalZone.tsx');
    expect(zone).toMatch(/if \(!hasTapestry \|\| !animateCloth \|\| !visible \|\| revealedForRef\.current === sealKey\) return;/);
    expect(zone).toMatch(/if \(!visible && isAnimating\) stopReplay\(\);/);
    expect(zone).toMatch(/const holdBefore = animateCloth && revealedFor !== sealKey;/);
    // SEAL_REVEAL_MS and the pause are the renderer's own.
    expect(read('src/tapestry/replay.ts')).toMatch(/export const SEAL_REVEAL_MS = 1650;\s*export const SEAL_GAP_PAUSE_MS = 240;/);
    const tapestry = read('src/ui/art/Tapestry.tsx');
    // The held frame is on the one Canvas; nothing is inspectable or reported drawn meanwhile.
    expect(tapestry.match(/<Canvas\b/g)).toHaveLength(1);
    expect(tapestry).toMatch(/\? \(before \?\? \(timeline && timeline\.steps\.length > 0 \? \{ snapshot: stepWeave\(timeline, sealStart\(timeline\)\)\.prev, details: undefined \} : null\)\)/);
    expect(tapestry).toMatch(/const repairs = !animating && !holdFrame \?/);
    expect(tapestry).toMatch(/const finished = holdFrame \? null :/);
  });

  it('Back is Read’s on a clean tab, after every overlay; the journal has its own header Back', () => {
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/if \(s\.tab === 'read' && !s\.locked && !s\.dirty && !s\.confirm && !s\.review && !s\.sheet && readBack\.current\?\.\(\)\) return true;/);
    expect(root).toMatch(/backRef=\{readBack\}/);
    const flow = read('src/read/Read.tsx');
    // Swallowed while the journal slides back; otherwise the journal's Back.
    expect(flow).toMatch(/const fn = \(\) => \{\s*if \(!active\) return false;\s*if \(pageRef\.current\?\.view === 'returning'\) return true;\s*return leaveJournal\('sealed'\);\s*\};/);
    // The page off screen takes no keyboard focus either (Android has no subtree-wide block).
    // small-bugs S03 (issue 128): and only while no in-tree sheet covers the screen.
    expect(flow).toMatch(/const hostFocusable = usePaneFocusable\(\);/);
    expect(flow).toMatch(/<PaneFocus\.Provider value=\{hostFocusable && pageKey === 'passage'\}>/);
    expect(flow).toMatch(/<PaneFocus\.Provider value=\{hostFocusable && pageKey === 'journal'\}>/);
    expect(read('src/ui/controls.tsx').match(/focusable=\{ring\.focusable\}/g)).toHaveLength(4);
    expect(read('src/ui/controls.tsx').match(/accessible=\{ring\.focusable\}/g)).toHaveLength(4);
    expect(read('src/ui/art/Tapestry.tsx')).toMatch(/style=\{\{ width: '100%', height: '100%' \}\}[\s\S]{0,400}?collapsable=\{false\}\s*accessible=\{paneFocusable && accessible\}/);
    for (const f of ['src/read/SealZone.tsx', 'src/read/DismissalZone.tsx', 'src/read/ScriptureZone.tsx', 'src/read/StudyHint.tsx', 'src/ui/OverviewLink.tsx', 'src/ui/ThreadTabs.tsx']) {
      const src = read(f);
      expect(src.match(/<Pressable\b/g)?.length, f).toBe(src.match(/focusable=\{paneFocusable(?: && [^}]+)?\}/g)?.length);
      // On Android `accessible` makes a view keyboard-focusable and focusable=false never clears it:
      // the hidden page's views say accessible false too.
      expect(src.match(/accessible=\{paneFocusable(?: && [^}]+)?\}/g)?.length ?? 0, f).toBeGreaterThanOrEqual(src.match(/<Pressable\b/g)?.length ?? 0);
      expect(src, f).not.toMatch(/^\s+accessible$|\saccessible (?=accessibility|style)/m);
    }
    expect(flow).toMatch(/onBack=\{\(\) => leaveJournal\('sealed'\)\}/);
    // Read again and a reselect go back first, then to the opening or the top once landed.
    // D08: Read again lands at the page's top (offset 0), set while the passage is still hidden.
    expect(flow).toMatch(/scrollRef\.current\?\.scrollTo\(\{ y: 0, animated: false \}\);\s*leaveJournal\('opening', 'readAgain'\);/);
    expect(flow).toMatch(/if \(!leaveJournal\('opening', 'top'\)\) scrollToTop\(\);/);
    expect(flow).toMatch(/if \(after === 'readAgain'\) scrollRef\.current\?\.scrollTo\(\{ y: 0, animated: false \}\);\s*else if \(after === 'top'\) scrollToTop\(\);/);
    // No new tab or route.
    expect(read('src/state/navigation.ts')).not.toMatch(/'journal'|readJournal/);
  });

  it('small-bugs S03 (issue 128): Tab stays inside an open in-tree sheet and focus comes home after it', () => {
    const sheet = read('src/ui/Sheet.tsx');
    const host = sheet.indexOf('export function SheetHost(');
    expect(host).toBeGreaterThan(-1);
    const hostBody = sheet.slice(host, sheet.indexOf('function InTreeSheet(', host));
    // What is behind a sheet takes no keyboard focus; the sheet layers keep the outer value.
    expect(hostBody).toMatch(/const outer = usePaneFocusable\(\);/);
    expect(hostBody).toMatch(/<PaneFocus\.Provider value=\{outer && !covered\}>\s*\{children\}\s*<\/PaneFocus\.Provider>/);
    expect(hostBody).not.toMatch(/<PaneFocus\.Provider[^>]*>\s*\{node\}/);
    const tabs = read('src/ui/ThreadTabs.tsx');
    expect(tabs).toMatch(/const paneFocusable = usePaneFocusable\(\);/);
    const zone = read('src/read/DismissalZone.tsx');
    // Choose, Skip and Remove each ask for focus to come home, to the control now in the opener's place.
    expect(zone).toMatch(/const closePicker = useCallback\(\(\) => \{\r?\n\s+pickerReturnRef\.current = \{ verse: currentPickVerse \};/);
    expect(zone).toMatch(/if \(res\.ok\) \{\r?\n\s+pickerReturnRef\.current = \{ verse \};/);
    expect(zone).toMatch(/if \(action === 'close'\) \{\r?\n\s+pickerReturnRef\.current = \{ verse: 'any' \};/);
    // Once the sheet has gone (the zone may take focus again) and the opener in place is the expected one.
    expect(zone).toMatch(/if \(!want \|\| pickerOpen \|\| !paneFocusable \|\| !pickerOpener\) return;/);
    expect(zone).toMatch(/if \(want\.verse !== 'any' && want\.verse !== currentPickVerse\) return;/);
    expect(zone).toMatch(/focusOn\(pickerOpenerRef\)/);
    expect(zone.match(/ref=\{attachPickerOpener\}/g)).toHaveLength(2);
    expect(zone).not.toMatch(/ref=\{pickerOpenerRef\}/);
    // S03 device check: the book-end question behind the sheet (BookPicker) and both page
    // scrollers were still Tab stops. Every control there reads the pane's focus too.
    const picker = read('src/ui/BookPicker.tsx');
    expect(picker.match(/const focusable = usePaneFocusable\(\);/g)).toHaveLength(2);
    for (const el of ['<Pressable', '<TextInput']) {
      const opens = picker.split(el).slice(1);
      expect(opens.length).toBeGreaterThan(0);
      for (const o of opens) expect(o).toMatch(/^\s+focusable=\{focusable\}\s+accessible=\{focusable\}/);
    }
    // Android ignores focusable on an EditText: the search box is disabled behind a sheet.
    expect(picker).toMatch(/<TextInput\s+focusable=\{focusable\}\s+accessible=\{focusable\}[\s\S]*?editable=\{focusable\}/);
  });

  it('back on the passage, the sealed row is one ruled journal link, never an enabled seal', () => {
    const seal = read('src/read/SealZone.tsx');
    expect(seal).toMatch(/const linked = sealed && !frozen && onOpenJournal !== undefined;/);
    const link = seal.slice(seal.indexOf('if (linked) {'), seal.indexOf('</Pressable>', seal.indexOf('if (linked) {')));
    expect(link).toMatch(/accessibilityRole="button"\s+accessibilityLabel="Reading sealed"/);
    expect(link).not.toMatch(/onSeal|GestureDetector|tap\(/);
    expect(read('src/read/Read.tsx')).toMatch(/onOpenJournal=\{rehearsing \? undefined : openJournal\}/);
  });

  it('a missing or failed journal keeps the sealed fact and a retry, with no sample cloth', () => {
    const zone = read('src/read/DismissalZone.tsx');
    expect(zone).toMatch(/Couldn&apos;t load what you&apos;ve woven\. Your reading is still sealed\./);
    expect(zone).toMatch(/onRetry=\{onRetryJournal\}/);
    expect(zone).toMatch(/\) : journal\?\.status !== 'ready' \? null : artwork \? <BookCloth /);
  });

  it('the held bands reach the journal with the page change: captured before the await, drawn from the cache', () => {
    const flow = read('src/read/Read.tsx');
    const seal = flow.slice(flow.indexOf('const handleSeal = useCallback('), flow.indexOf('// Dev builds only'));
    expect(seal.indexOf("dispatchPage({ type: 'begin', prior });")).toBeGreaterThan(-1);
    expect(seal.indexOf("dispatchPage({ type: 'begin', prior });")).toBeLessThan(seal.indexOf('await session.seal('));
    // Cold (no warm read yet): no full-log read in the seal; the journal reads its prior after it.
    expect(seal).toMatch(/const prior: HeldPrior \| null = warmPriorRef\.current\?\.key === warmFor \? warmPriorRef\.current\.prior : null;/);
    expect(seal).not.toMatch(/readWeaveEvents|coverageBefore|loadOpenCloth/);
    expect(seal).toMatch(/logErrorQuietly\(db, 'seal-flow: no warm prior at seal', null\)/);
    expect(flow).toMatch(/if \(fresh && pageRef\.current\?\.prior == null\) \{\s*try \{\s*const weave = priorCoverage\(readWeaveEvents\(db\), target, JOURNAL_CANON\);/);
    // Only a begin the model accepts goes on to the commit.
    expect(seal).toMatch(/const before = pageRef\.current;\s*dispatchPage\(\{ type: 'begin', prior \}\);\s*const began = pageRef\.current;\s*const attempt = began !== before \? \(began\?\.attempt \?\? null\) : null;\s*if \(!attempt\) return false;/);
    expect(flow).toMatch(/prior=\{page\.prior \?\? prior\}/);
    const zone = read('src/read/DismissalZone.tsx');
    expect(zone).toMatch(/: journal === null && before && artwork\s*\?[^\n]*\n\s*\{ snapshot: before\.snapshot, details: before\.details/);
    expect(read('src/ui/art/Tapestry.tsx')).toMatch(/heldSource \? cachedPictureFor\(heldSource\.snapshot, chapter, heldSource\.details\) : null;/);
  });

  it('the seal moment (timing round): the journal mounts at begin, the slide shows one image, the canvas waits for rest', () => {
    const flow = read('src/read/Read.tsx');
    const zone = read('src/read/DismissalZone.tsx');
    const tapestry = read('src/ui/art/Tapestry.tsx');
    // C: the warm prior is rasterised once, at the journal cloth's own size, into the one held image.
    const warm = read('src/read/warmPrior.ts');
    expect(warm).toMatch(/holdClothImage\(imageKey, \(\) => buildHeldClothImage\(prior\.weave, chapter, prior\.details, clothWidth\)\)/);
    expect(warm).toMatch(/cancelIdle = holdPriorImage\(prior, target\.chapter, clothWidth, onError\);/);
    expect(warm.match(/holdClothImage\(/g)).toHaveLength(1);
    expect(tapestry).toMatch(/pictureToDataUri\(S, drawn\.picture, \[0, 0, W, H\], width, height, PixelRatio\.get\(\), null\)/);
    // Released when Read is left, or the warm key changes, or once the canvas has the held frame.
    expect(flow).toMatch(/if \(!active\) releaseHeldCloth\(\);/);
    expect(flow).toMatch(/useEffect\(\(\) => \(\) => releaseHeldCloth\(\), \[warmFor\]\);/);
    expect(zone).toMatch(/if \(heldDrawnFor === sealKey && prior\?\.imageKey\) releaseHeldCloth\(prior\.imageKey\);/);
    // During the slide: the image, or (no image) a paper box of the cloth's size; the canvas once at rest and loaded.
    expect(zone).toMatch(/const holding = holdBefore && !reduced && artwork;/);
    expect(zone).toMatch(/const canvasNow = !holding \|\| \(visible && journal !== null\);/);
    expect(zone).toMatch(/\{artwork && holding && !canvasNow \? \(\s*heldImage \? \(\s*<HeldCloth image=\{heldImage\}/);
    // The image stays over the canvas until it has drawn the held frame; only then may the reveal start.
    expect(zone).toMatch(/const imageOver = holding && heldImage !== null && heldDrawnFor !== sealKey;/);
    expect(zone).toMatch(/if \(!reduced && heldDrawnFor !== sealKey\) return;/);
    expect(tapestry).toMatch(/return afterDrawnFrame\(\(\) => callbacksRef\.current\.onHeldDrawn\?\.\(\)\);/);
    // No replay timeline built in render while `before` is given.
    expect(tapestry).toMatch(/const needsTimeline = replayHistory !== null \|\| replayStatus !== 'stopped' \|\| replayRunId > 0 \|\| \(holdFrame && !before\);/);
    expect(tapestry).toMatch(/needsTimeline && !lateTimeline \? \(replayHistory \?\? replayFromSnapshot\(snapshot, chapter\)\) : null/);
    expect(tapestry).toMatch(/const id = setTimeout\(\(\) => \{\s*let t: ReplayHistory \| null = null;\s*try \{\s*t = replayFromSnapshot\(snapshot, chapter\);/);
    // Logs: the genuinely cold case, and a warm prior whose image was not ready (B for that seal).
    expect(flow).toMatch(/logErrorQuietly\(db, 'seal-flow: no warm prior at seal', null\);\s*else if \(outcome === 'ok' && noImage\) logErrorQuietly\(db, 'seal-flow: held image not ready', null\);/);
    expect(flow).toMatch(/markSeal\(\);/);
    expect(zone).toMatch(/console\.log\('\[seal\] first cloth drawn', sinceSeal\(\)/);
    // Reduced motion: nothing held, the finished cloth once.
    expect(zone).toMatch(/\(animateCloth && !reduced && prior && prior\.weave\.book === book/);
    // Recheck: the held image is mounted unseen from begin (decoded before the slide shows it).
    expect(flow).toMatch(/preloadImageKey=\{page\.attempt\?\.prior\?\.imageKey \?\? null\}/);
    expect(zone).toMatch(/const preloadImage = artwork && !reduced \? peekHeldCloth\(preloadImageKey\) : null;/);
    expect(zone).toMatch(/preload: \{ position: 'absolute', top: 0, left: 0, opacity: 0 \},/);
    // Recheck (C05–C07): the end state only once the reveal has begun, or at once when none runs.
    // seal-flow S04: under reduced motion it also waits for the finished cloth (sealPage.ts sealEndState).
    expect(zone).toMatch(/const revealBegun = !holdBefore;/);
    expect(zone).toMatch(/const endState = sealEndState\(\{\s*revealBegun,\s*reduced,\s*fresh: animateCloth,\s*woven: hasTapestry,\s*clothDrawn: clothDrawn !== null && clothDrawn\.cloth === finishedCloth,\s*\}\);/);
    // seal-flow S04 (E13): the woven count is art-specific.
    expect(zone).toMatch(/!replayLine && endState && artwork && journal\?\.status === 'ready' \?/);
    expect(zone).toMatch(/\) : canOpenPicker && endState \? \(/);
    // Recheck: the cloth's Pressable is a focus stop only when it is the cloth's one target.
    expect(zone).toMatch(/focusable=\{paneFocusable && enlargeOwnsFocus\}\s*disabled=\{!enlargeable\}\s*accessible=\{paneFocusable && enlargeOwnsFocus\}/);
  });

  it('an interruption clears the one-shot offer (exec S03), the background included', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/if \(state === 'active'\) return;\s*\/\/[^\n]*\n\s*setPickOfferArmed\(false\);\s*dispatchPage\(\{ type: 'interrupt' \}\);/);
    expect(read('src/read/DismissalZone.tsx')).toMatch(/if \(AppState\.currentState !== 'active'\) \{\s*onPickOfferConsumed\?\.\(\);\s*return;\s*\}/);
  });

  it('the seal moment: nothing heavy runs in the seal’s commit', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/if \(outcome === 'ok'\) afterFirstFrame\(settle\);\s*else settle\(\);/);
    expect(flow).toMatch(/session\.sealedToday \? \[\] : log\.daysBetween\('0000-01-01', yesterday\)/);
    expect(flow).toMatch(/const sealingHere = page\.attempt !== null \|\| page\.fresh !== null;/);
  });
});

describe('seal-flow S04: leave the reading sealed, with or without a verse', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('one sheet host: the illustrated chooser with its heading, Skip on the first offer, Remove once chosen, and its retry', () => {
    const zone = read('src/read/DismissalZone.tsx');
    expect(zone.match(/<Sheet\b/g)).toHaveLength(1);
    const sheet = zone.slice(zone.indexOf('<Sheet'), zone.indexOf('</Sheet>'));
    const order = ['Weave a verse in?', '{currentPick ? (', 'label="Remove"', 'label="Skip" variant="link" onPress={closePicker}', '<PickRetry message={pickError} onRetry={retryTarget ? retrySave : null} />', '<ChoiceRow', '<TapestryThumbnail'];
    let at = -1;
    for (const part of order) {
      const next = sheet.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
    // Outside dismissal (and Skip) only closes: no save.
    expect(zone).toMatch(/onRequestClose=\{closePicker\}/);
    expect(zone.slice(zone.indexOf('const closePicker'), zone.indexOf('const attemptSave'))).not.toMatch(/onSavePick|attemptSave/);
    // A failed write keeps the sheet open with its retry against current eligibility.
    expect(zone).toMatch(/setPickError\(res\.message\);\s*setRetryTarget\(action === 'retry' \? \{ verse, previewKey \} : null\);/);
    expect(zone).toMatch(/const fresh = choices\.find\(\(c\) => c\.verse === retryTarget\.verse\);/);
  });

  it('the journal reads header, date and time, heading, cloth, confirmation and count, then the caption', () => {
    const zone = read('src/read/DismissalZone.tsx');
    const stage = zone.slice(zone.indexOf('<View style={styles.stage} onLayout={onLayout}>'));
    const order = ['<PageHeader title="Reading journal"', '<JournalHeading', '<View style={styles.cloth}>', 'Reading sealed', '{chaptersWovenLine(journal.summary)}', '<JournalSummaryBlock', 'Woven detail: ', "'Weave a verse in? Optional verse detail choices.'", '{rows.map((row) =>', 'title="Read again" detail={readingLabel}'];
    let at = -1;
    for (const part of order) {
      const next = stage.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
  });

  it('the offer is decided once, by offerDecision, from the renderer\'s own completion', () => {
    const zone = read('src/read/DismissalZone.tsx');
    expect(zone).toMatch(/const offer = offerDecision\(\{/);
    expect(zone).not.toMatch(/offerDelay\(|revealOver\(/);
    // One timer only, for reduced motion's moment on the finished cloth (no timer standing in for the reveal).
    expect(zone.match(/setTimeout\(/g)).toHaveLength(1);
    expect(zone).toMatch(/const id = setTimeout\(openOffer, offer\.delayMs\);/);
  });

  it('ordinary days: headnote, My tapestries, a positive due count, Read again last; no Learn a passage or Go to Memory', () => {
    const zone = read('src/read/DismissalZone.tsx');
    expect(zone).toMatch(/const rows = journalRows\(\{\s*bookEnd: justFinishedBook !== null,/);
    expect(zone).toMatch(/row === 'due' && dueCount !== undefined && onMemory \? \(\s*<RuledRow key=\{row\} icon="next" title=\{dueLine\(dueCount\)\} onPress=\{onMemory\} \/>/);
    expect(zone).not.toMatch(/Go to Memory|rows\.includes\('memory'\)/);
    expect(zone).not.toMatch(/\{terminalReady && onMemory \? \(/);
    // The due count is the ribbon badge's own: no new query.
    expect(read('src/ui/EditionRoot.tsx')).toMatch(/dueCount=\{badge\}\s*onTapestries=\{openTapestries\}/);
    expect(read('src/read/Read.tsx')).toMatch(/dueCount=\{dueCount\}/);
    const rows = read('src/read/sealPage.ts');
    expect(rows).toMatch(/rows\.push\('readAgain'\);\s*return rows;\s*\}/);
  });

  it('carry-in 2: every element whose focus follows its page is never flattened, so a reopened journal keeps its labels', () => {
    const files = ['src/read/DismissalZone.tsx', 'src/ui/art/Tapestry.tsx', 'src/read/SealZone.tsx', 'src/read/ScriptureZone.tsx', 'src/read/StudyHint.tsx', 'src/ui/OverviewLink.tsx', 'src/ui/controls.tsx'];
    let checked = 0;
    for (const f of files) {
      const src = read(f);
      // Each element (View, Pressable, Animated.View …) that takes `accessible` from its page's focus,
      // from its opening tag to that prop, also says collapsable={false}. Images are never flattened.
      const re = /accessible=\{(?:paneFocusable|ring\.focusable)/g;
      for (let m = re.exec(src); m; m = re.exec(src)) {
        const tag = src.slice(src.lastIndexOf('<', m.index), m.index);
        if (/^<Image\b/.test(tag)) continue;
        expect(tag, `${f}: ${tag.slice(0, 60)}`).toMatch(/collapsable=\{false\}/);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(18);
    const zone = read('src/read/DismissalZone.tsx');
    expect(zone).toMatch(/onPress=\{enlargeable \? enlarge : undefined\}\s*collapsable=\{false\}/);
    expect(zone).toMatch(/collapsable=\{false\}\s*accessible=\{paneFocusable\}\s*accessibilityLabel=\{timeLabel\(clock\)\}/);
  });

  it('review: Read\'s placing view never re-renders; only its gate follows the pair, and the slide keeps two frames', () => {
    const slide = read('src/ui/PageSlide.tsx');
    const kept = slide.slice(slide.indexOf('function KeptSection('), slide.indexOf('const PaneGate = memo('));
    const gate = slide.slice(slide.indexOf('const PaneGate = memo('), slide.indexOf('// ── S02: a stack of pages'));
    const pane = slide.slice(slide.indexOf('export function SlidePane('), slide.indexOf('export function SlideSection('));
    // Only the gate subscribes to the slide's pair (no subscription in the section, the pane or the placing view).
    expect(gate).toMatch(/useSyncExternalStore\(moving\.subscribe, moving\.pair\)/);
    expect(gate).toMatch(/useSyncExternalStore\(moving\.subscribe, moving\.started\)/);
    for (const part of [kept, pane]) expect(part).not.toMatch(/moving\.subscribe|useSyncExternalStore\(moving/);
    // The placing view's props never change: memoised pane, constant style, the slot passed through.
    expect(kept).toMatch(/const KeptPane = memo\(function KeptPane\(\{ slide, id, slot \}/);
    expect(kept).toMatch(/return <KeptPane slide=\{slide\} id=\{id\} slot=\{box\} \/>;/);
    expect(pane).toMatch(/const merged = useMemo\(\(\) => \[style, placed\], \[style, placed\]\);/);
    // The gate carries what changes (style, rest style, touch and a11y props, children).
    expect(gate).toMatch(/<View \{\.\.\.rest\} collapsable=\{false\} style=\{\[styles\.keptPane, style, !drawn && restStyle\]\}>/);
    // Turning drawn, it sends the pose again after its commit.
    expect(gate).toMatch(/if \(drawn && !before\) repose\(\);/);
    // Two frames on a first visit: the pair begins in the first, the timing in the second.
    const hook = slide.slice(slide.indexOf('export function usePageSlide('), slide.indexOf('export function SlideLayer('));
    expect(hook).toMatch(/pending\.current = requestAnimationFrame\(\(\) => \{\s*pending\.current = null;\s*if \(tracker\.run\?\.gen !== g\) return;\s*begin\(\);\s*pending\.current = requestAnimationFrame\(time\);/);
    expect(hook).toMatch(/\} else \{\s*begin\(\);\s*time\(\);\s*\}/);
    // seal-flow S05: only a held pair (Read, heldStart) waits for the UI thread: two of its
    // frames after the run was written there, so the incoming pose is on screen before
    // PaneGate draws the page. Every other slide (tabs, Library, Pray) starts at once, as before.
    expect(hook).toMatch(/if \(!heldStartRef\.current\) \{\s*flag\.start\(pairName\);\s*return;\s*\}/);
    expect(hook).toMatch(/runOnUI\(\(\) => \{\s*'worklet';\s*requestAnimationFrame\(\(\) => \{\s*requestAnimationFrame\(\(\) => \{\s*runOnJS\(beginHeld\)\(pairName, g\);/);
    expect(hook).toMatch(/const beginHeld = useCallback\(\s*\(pair: string, gen: number\) => \{\s*if \(tracker\.run\?\.gen !== gen\) return;[^\n]*\n\s*flag\.start\(pair\);/);
    expect(hook.match(/flag\.start\(/g)).toHaveLength(2);
    expect(read('src/ui/EditionRoot.tsx')).toMatch(/usePageSlide\(nav\.tab, TAB_ORDER, true, fresh\);/);
    expect(read('src/library/Library.tsx')).toMatch(/usePageSlide\(String\(tab\), SECTION_KEYS, !still, !mountedSections\.current\.has\(tab\), blocked\);/);
    expect(hook.match(/phase\.value = withTiming\(/g)).toHaveLength(1);
    expect(hook).not.toMatch(/onDrawn|drawnWait|holds\(/);
    // Reduced motion and every other settle still land at once.
    expect(hook).toMatch(/if \(reduced \|\| !enabled\) settle\(\);/);
  });
});

describe('seal-flow S04 device round: D04, D10, E08/E14, E10', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('D04: the current choice\'s tick sits beside its title', () => {
    const zone = read('src/read/DismissalZone.tsx');
    const row = zone.slice(zone.indexOf('function ChoiceRow('), zone.indexOf('// §04 zone 5'));
    expect(row).toMatch(/<View style=\{styles\.choiceTitleRow\}>\s*<Text style=\{\[styles\.choiceLabel, \{ color: palette\.accent \}\]\}>\{c\.label\}<\/Text>\s*\{selected \? <LineIcon name="check" size=\{16\} color=\{palette\.accent\} \/> : null\}\s*<\/View>/);
    expect(row.match(/name="check"/g)).toHaveLength(1);
  });

  it('D10: the failure in the error ink on the paper, Try again, then a rule in that ink', () => {
    const retry = read('src/read/PickRetry.tsx');
    expect(retry).toMatch(/<View style=\{styles\.box\}>/);
    expect(retry).not.toMatch(/palette\.soft/);
    expect(retry).toMatch(/color: palette\.mark \}\]\} accessibilityRole="alert"/);
    expect(retry).toMatch(/label="Try again"[\s\S]*<View style=\{\[styles\.rule, \{ backgroundColor: palette\.mark \}\]\} \/>/);
    expect(read('src/log/tapestry.ts')).toMatch(/failed: 'Couldn’t save your choice\. Your reading is still sealed\.'/);
  });

  // small-bugs S04 (issue 121) supersedes the one-row rule: a count that cannot fit takes its own line.
  it('E08/E14: "Reading sealed" keeps its words; a count that cannot fit beside it wraps to its own line, never cropped', () => {
    const zone = read('src/read/DismissalZone.tsx');
    const row = zone.slice(zone.indexOf('  statusRow: {'), zone.indexOf('  journal: {'));
    expect(row).toMatch(/flexWrap: 'wrap'/);
    expect(row).toMatch(/statusLeadRow: \{[^}]*flexShrink: 0/);
    expect(row).toMatch(/statusCount: \{ flexGrow: 1, flexShrink: 0, maxWidth: '100%', textAlign: 'right'/);
    expect(zone.slice(zone.indexOf("{chaptersWovenLine(journal.summary)}") - 200, zone.indexOf("{chaptersWovenLine(journal.summary)}"))).not.toMatch(/numberOfLines/);
  });

  it('E10: the offer sheet is centred on the journal column, its thumbnails grown with it', () => {
    const zone = read('src/read/DismissalZone.tsx');
    expect(zone).toMatch(/\{ width: sheetWidth, alignSelf: 'center' \},/);
    expect(zone).toMatch(/const sheetWidth = offerSheetWidth\(windowWidth\);\s*const thumb = offerThumbSize\(sheetWidth\);/);
    expect(zone).toMatch(/width=\{thumb\.width\}\s*height=\{thumb\.height\}/);
  });
});

describe('end-of-book S01 — finish a book and choose the next one', () => {
  const read = (path: string) => codeOf(join(ROOT, path)).replace(/\r\n/g, '\n');

  it('Read’s page while a choice waits is the question, after every hook, with the launch released', () => {
    const flow = read('src/read/Read.tsx');
    const branch = flow.indexOf("if (session.status === 'choosing') {");
    expect(branch).toBeGreaterThan(flow.indexOf('if (showLaunch) {'));
    // No hook runs after the early return.
    expect(flow.slice(branch)).not.toMatch(/\buse[A-Z]\w*\(/);
    expect(flow.slice(branch, flow.indexOf('const canSeal', branch))).toMatch(/<NextBook asPage finishedBook=\{session\.book\} resumeAt=\{resumeAt\} quickPicksFor=\{quickPicksFor\} \/>/);
    expect(flow).toMatch(/done=\{session\.status === 'ready' \|\| session\.status === 'choosing'\}/);
    expect(flow).toMatch(/session\.status !== 'ready' && session\.status !== 'choosing'\) \|\| syncedFor\.current === today/);
    // Reading, place, prewarm, journal and warm-up stay 'ready'-only.
    expect(flow).toMatch(/ready: session\.status === 'ready'/);
    expect(flow).toMatch(/if \(!active \|\| showLaunch \|\| session\.status !== 'ready'\) return;/);
    expect(flow).toMatch(/const journalReady = session\.status === 'ready' &&/);
    const gear = flow.slice(branch, flow.indexOf('const canSeal', branch));
    expect(gear).toMatch(/onPress=\{\(\) => openSettingsFromRead\(\)\}/);
    expect(gear).toMatch(/\{settingsAttention \? <View style=\{\[styles\.attentionDot, \{ backgroundColor: palette\.mark \}\]\} \/> : null\}/);
    expect(flow).toMatch(/const resumeAt = useCallback\(\(book: string\) => resumeChapter\(db, book\), \[db\]\);/);
  });

  it('one write path: the question goes through previewReadingChange and makeReading, and nothing writes next_book', () => {
    const next = read('src/read/NextBook.tsx');
    expect(next).toMatch(/const preview = previewReadingChange\(target\);/);
    expect(next).toMatch(/makeReading\(target, preview\.token\)/);
    expect(next).toMatch(/excludeId=\{finishedBook\}/);
    // Chosen, the list gives way to the action in place, which takes TalkBack focus.
    expect(next).toMatch(/\{selected \? \([\s\S]*?<ActionButton ref=\{actionRef\} label=\{nextBookLabel\(selected, chapter\)\}[\s\S]*?\) : \([\s\S]*?<BookPicker/);
    expect(next).toMatch(/focusOn\(actionRef\)/);
    expect(next).toMatch(/accessibilityLiveRegion="polite"/);
    expect(next).toMatch(/announceForAccessibility/);
    expect(next).toMatch(/`Continue \$\{bookName\(book\)\} at chapter \$\{chapter\}` : `Start \$\{bookName\(book\)\}`/);
    for (const file of ['src/read/Read.tsx', 'src/read/DismissalZone.tsx', 'src/read/NextBook.tsx', 'src/state/session.ts']) {
      const src = read(file);
      expect(src, file).not.toMatch(/pickNextBook|requeuesOnStage/);
      expect(src, file).not.toMatch(/meta\.set\(db, 'next_book', (?!'')/);
    }
    const zone = read('src/read/DismissalZone.tsx');
    expect(zone).toMatch(/Next reading: \{pendingReading\}, as you chose\./);
    expect(zone).toMatch(/label="Change"/);
    expect(zone).toMatch(/<NextBook finishedBook=\{justFinishedBook\} resumeAt=\{resumeAt\} quickPicksFor=\{quickPicksFor\}/);
  });

  it('while choosing, no book is the current reading in the Library or Settings, and What’s new can open', () => {
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/!choosing && sessionBook && sessionChapter \?/);
    expect(root).toMatch(/\{launched && \(sessionStatus === 'ready' \|\| sessionStatus === 'choosing'\) && <WhatsNewPopup/);
    expect(read('src/settings/SettingsPages.tsx')).toMatch(/meta\.get\(db, AWAITING_NEXT_BOOK_KEY\) === meta\.get\(db, 'current_book'\) \? null/);
  });
});

describe('end-of-book S02 — quick picks with reasons', () => {
  const read = (path: string) => codeOf(join(ROOT, path)).replace(/\r\n/g, '\n');

  it('NextBook shows the picks under "A few ideas", with none selected for the reader', () => {
    const next = read('src/read/NextBook.tsx');
    expect(next).toMatch(/const \[selected, setSelected\] = useState<string \| null>\(null\);/);
    expect(next).toMatch(/const picks = useMemo\(\(\) => quickPicksFor\(finishedBook\), \[quickPicksFor, finishedBook\]\);/);
    expect(next).toMatch(/<BookPicker\s+excludeId=\{finishedBook\}\s+picks=\{picks\}\s+picksHeading="A few ideas"/);
    // Nothing calls onSelect but a tap.
    expect(next).not.toMatch(/setSelected\(picks/);
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/const quickPicksFor = useCallback\(\(book: string\) => quickPicks\(db, book\), \[db\]\);/);
    expect(flow).toMatch(/resumeAt=\{resumeAt\}\s+quickPicksFor=\{quickPicksFor\}/);
  });

  it('each pick is one row with its name, chapters and reason, all shown and spoken with its selected state', () => {
    const picker = read('src/ui/BookPicker.tsx');
    expect(picker).not.toMatch(/recommended|DEFAULT_RECOMMENDED|A few common starting points/);
    expect(picker).toMatch(/accessibilityLabel=\{reason \? `\$\{book\.name\}, \$\{count\}, \$\{reason\}` : `\$\{book\.name\}, \$\{count\}`\}/);
    expect(picker).toMatch(/accessibilityState=\{\{ selected \}\}/);
    expect(picker).toMatch(/\{reason \? `\$\{count\} · \$\{reason\}` : count\}/);
    expect(picker).toMatch(/<BookRow key=\{book\.id\} book=\{book\} reason=\{reason\} selected=\{selected === book\.id\}/);
    expect(picker).toMatch(/accessibilityRole="header">\s*\{picksHeading\}/);
    // The row text wraps beside the circle at large text instead of clipping.
    expect(picker).toMatch(/rowText: \{ flex: 1/);
    expect(picker).toMatch(/minHeight: 48/);
    // Onboarding never used the picker's list: it only names chapters with it.
    expect(read('src/onboarding/screens/BooksScreen.tsx')).not.toMatch(/<BookPicker\b/);
  });

  // S01 device check: after a choice TalkBack landed on "Open settings", not the button D9 promises.
  it('a choice moves TalkBack focus to Start/Continue from the button’s own layout, once per choice', () => {
    const next = read('src/read/NextBook.tsx');
    // Not from an effect, which ran before the button's native view existed.
    expect(next).not.toMatch(/runAfterInteractions/);
    expect(next).toMatch(/<View onLayout=\{focusAction\}>\s*<ActionButton ref=\{actionRef\} label=\{nextBookLabel\(selected, chapter\)\}/);
    expect(next).toMatch(/onSelect=\{\(id\) => \{\s*focusPending\.current = true;\s*setSelected\(id\);/);
    expect(next).toMatch(
      /const focusAction = \(\) => \{\s*if \(!focusPending\.current\) return;\s*focusPending\.current = false;\s*requestAnimationFrame\(\(\) => \{\s*if \(alive\.current\) focusOn\(actionRef\);/,
    );
  });

  it('the chosen book is set from the heading’s left edge, as MakeReadingAction’s page confirm', () => {
    const next = read('src/read/NextBook.tsx');
    expect(next).toMatch(/chosenBlock: \{ gap: tokens\.space\[1\], paddingTop: tokens\.space\[2\] \}/);
    expect(next).toMatch(/button: \{ marginTop: tokens\.space\[2\] \}/);
    expect(next).not.toMatch(/textAlign: 'center'|alignItems: 'center'|alignSelf: 'center'/);
    expect(read('src/library/MakeReadingAction.tsx')).toMatch(/pageText: \{ textAlign: 'left' \}/);
  });
});

describe('end-of-book S03 — a quieter closing screen', () => {
  // Line-ending safe: every source is read with LF line ends, and the patterns use \s, never a literal newline.
  const read = (path: string) => codeOf(join(ROOT, path)).replace(/\r\n/g, '\n');

  it("a book's end reads in story 9's order: the cloth, You finished, Contents, headnote, the question, the overview, Read again", () => {
    const zone = read('src/read/DismissalZone.tsx');
    const stage = zone.slice(zone.indexOf('<View style={styles.stage} onLayout={onLayout}>'));
    const order = [
      '<View style={styles.cloth}>',
      'You finished {bookName(justFinishedBook)}.',
      '{rows.map((row) =>',
      "row === 'contents' && justFinishedBook ?",
      '<Contents rows={finishedContents} />',
      'label={`Contents of ${bookName(justFinishedBook)}`}',
      "row === 'headnote' ?",
      "row === 'next' && justFinishedBook",
      '<NextBook finishedBook={justFinishedBook}',
      "row === 'overview' && justFinishedBook ?",
      '<OverviewLink key={row} book={justFinishedBook} lead="" />',
      "row === 'readAgain' ?",
      'title="Read again" detail={readingLabel}',
    ];
    let at = -1;
    for (const part of order) {
      const next = stage.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
    // Read again is drawn once, from the rows, on every day.
    expect(zone.match(/title="Read again"/g)).toHaveLength(1);
    // The order itself is sealPage.ts's, pure (test/sealPage.test.ts).
    expect(read('src/read/sealPage.ts')).toMatch(/const rows: JournalRow\[\] = \['contents'\];\s*if \(o\.canWriteHeadnote\) rows\.push\('headnote'\);\s*rows\.push\('next', 'overview', 'readAgain'\);/);
  });

  it('the overview has no "And now," lead, and the book end has no Learn a passage or Go to Memory', () => {
    const zone = read('src/read/DismissalZone.tsx');
    expect(zone).not.toMatch(/And now,/);
    expect(zone).not.toMatch(/Learn a passage|Go to Memory|onLearn|terminalReady/);
    const flow = read('src/read/Read.tsx');
    expect(flow).not.toMatch(/handleLearn|onLearn=|terminalReady=/);
    // An ordinary day keeps seal-flow's order, with the staged reading after Read again.
    expect(zone).toMatch(/\{justFinishedBook === null && pendingReading \? \(\s*<View style=\{styles\.pendingRow\}>/);
  });

  it('Settings has no Suggested batch size, and nothing reads the stored cap', () => {
    const more = read('src/settings/SettingsPages.tsx');
    expect(SETTINGS_PAGES as readonly string[]).not.toContain('memory');
    expect(more).not.toMatch(/Suggested batch size|MemoryBatchSection|label="Memory"|suggestedBatchSize|setRecallCap|MAX_RECALL_CAP/);
    for (const file of walk(join(ROOT, 'src'))) {
      const src = codeOf(file);
      const at = toRepoPath(file);
      expect(src, at).not.toMatch(/\brecallCap\b|suggestedBatchSize|setRecallCap|recallBatchSize|DAILY_RECALL_CAP|MAX_RECALL_CAP|openOffers|OfferInput\b|\bOffer\b/);
      expect(src, at).not.toMatch(/'recall_cap'/);
    }
    // The event type stays, so the stored log still parses.
    expect(read('src/log/types.ts')).toMatch(/\| 'recall_cap_changed'/);
  });
});

describe('tapestry-art pre-release accessibility fixes (S14 TalkBack items 1 and 4)', () => {
  /** Source with CRLF normalised, so the pins hold on either line ending. */
  const src = (path: string) => codeOf(join(ROOT, path)).replace(/\r\n/g, '\n');
  const slice = (code: string, from: string, to: string) => {
    const start = code.indexOf(from);
    expect(start, `${from} not found`).toBeGreaterThan(-1);
    const end = code.indexOf(to, start + from.length);
    expect(end, `${to} not found after ${from}`).toBeGreaterThan(-1);
    return code.slice(start, end);
  };

  it('a cloth whose surrounding control owns focus is one stop: the inner picture is not a second accessible node', () => {
    const tapestry = src('src/ui/art/Tapestry.tsx');
    const fn = slice(tapestry, 'export function Tapestry({', '\n}\n');
    expect(fn).toMatch(/accessible = true,\n\}: TapestryProps\)/);
    // Default (no outer owner): the picture is an image, or a button when it has its own action.
    expect(fn).toMatch(/accessible=\{paneFocusable && accessible\}\n\s*accessibilityRole=\{!accessible \? undefined : onActivate \? 'button' : 'image'\}/);
    expect(fn).toMatch(/accessibilityLabel=\{!accessible \? undefined : onActivate \? `\$\{activateLabel\} \$\{accessibilityLabel\}` : accessibilityLabel\}/);
    // The journal: when the Enlarge Pressable owns focus, the cloth inside it is silent.
    const zone = src('src/read/DismissalZone.tsx');
    expect(zone).toMatch(/accessible=\{paneFocusable && enlargeOwnsFocus\}\n\s*accessibilityRole=\{enlargeOwnsFocus \? 'button' : undefined\}\n\s*accessibilityLabel=\{enlargeOwnsFocus && weave \? `Enlarge \$\{weave\.label\}` : undefined\}/);
    expect(zone).toMatch(/onActivate=\{enlargeable && !enlargeOwnsFocus \? enlarge : undefined\}\n\s*accessible=\{!enlargeOwnsFocus\}/);
    // My tapestries: the row button speaks for its thumbnail; the thumbnail has no label of its own.
    const library = src('src/library/Library.tsx');
    const row = slice(library, '<TapestryPieceThumbnail', '/>');
    expect(row).not.toMatch(/accessibilityLabel/);
    const thumb = src('src/ui/art/PieceThumbnail.tsx');
    expect(thumb).toMatch(/accessible=\{accessibilityLabel !== undefined\}\n\s*accessibilityRole=\{accessibilityLabel !== undefined \? 'image' : undefined\}/);
  });

  it('the Library tab strip wraps at large text instead of running off the edge, keeping 44 dp tabs', () => {
    const library = src('src/library/Library.tsx');
    const tabs = slice(library, '  tabs: {\n', '\n  },');
    expect(tabs).toMatch(/flexDirection: 'row',\n\s*flexWrap: 'wrap',\n\s*columnGap: tokens\.space\[4\],\n\s*justifyContent: 'space-between',/);
    expect(library).toMatch(/ {2}tab: \{ minHeight: tokens\.control\.minTarget,/);
  });
});

// small-bugs S04 (issue 121): at font scale 2.0 no tab label, verse number or journal count breaks mid-word.
describe('No words split at the largest font scale (small-bugs S04)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));
  // The Text element holding the given style marker, up to its closing tag.
  const textAt = (code: string, marker: string) => {
    const at = code.indexOf(marker);
    expect(at).toBeGreaterThan(-1);
    const open = code.lastIndexOf('<Text', at);
    expect(open).toBeGreaterThan(-1);
    const close = code.indexOf('</Text>', at);
    expect(close).toBeGreaterThan(-1);
    return code.slice(open, close);
  };
  const styleOf = (code: string, name: string) => {
    // Only the StyleSheet: a palette table above it may use the same key.
    const sheet = code.indexOf('StyleSheet.create(');
    expect(sheet).toBeGreaterThan(-1);
    const m = code.slice(sheet).match(new RegExp(String.raw`\r?\n  ${name}: \{[\s\S]*?\}(?:,|\r?\n)`));
    expect(m).not.toBeNull();
    return m![0];
  };
  const shrinksOnOneLine = /numberOfLines=\{1\}[\s\S]*adjustsFontSizeToFit[\s\S]*minimumFontScale=\{0\.5\}/;

  it('a tab label shrinks on one line and gives way to the badge; the spoken label is unchanged', () => {
    const tabs = read('src/ui/ThreadTabs.tsx');
    expect(textAt(tabs, 'style={[styles.label,')).toMatch(shrinksOnOneLine);
    expect(styleOf(tabs, 'label')).toMatch(/flexShrink: 1/);
    expect(tabs).toMatch(/accessibilityLabel=\{spoken\}/);
  });

  it('a verse number shrinks on one line; the gutter width is unchanged', () => {
    const zone = read('src/read/ScriptureZone.tsx');
    expect(textAt(zone, 'style={[styles.number,')).toMatch(shrinksOnOneLine);
    expect(styleOf(zone, 'number')).toMatch(/width: NUM\.width,/);
  });

  it('the sealed row wraps: the woven count takes its own line, right-aligned, only when it cannot fit', () => {
    const zone = read('src/read/DismissalZone.tsx');
    const row = styleOf(zone, 'statusRow');
    expect(row).toMatch(/flexDirection: 'row',/);
    expect(row).toMatch(/flexWrap: 'wrap',/);
    expect(row).toMatch(/rowGap: tokens\.space\[1\],/);
    const count = styleOf(zone, 'statusCount');
    expect(count).toMatch(/flexGrow: 1/);
    // S04 device check: with flexShrink 1 the count squeezed beside the lead and split its words.
    expect(count).toMatch(/flexShrink: 0/);
    expect(count).toMatch(/textAlign: 'right'/);
  });
});


// study-notes S01 — the verse note docked over a live page. Source-walking (no renderer);
// touch pass-through, TalkBack on both and the kept place are the checker's (device) steps.
describe('the docked verse sheet (study-notes S01)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('a docked in-tree sheet has no scrim, passes touches through and is not counted as covering', () => {
    const sheet = read('src/ui/Sheet.tsx');
    const host = sheet.slice(sheet.indexOf('export function SheetHost('), sheet.indexOf('function InTreeSheet('));
    expect(host.length).toBeGreaterThan(0);
    expect(host).toMatch(/const covered = \[\.\.\.layers\.values\(\)\]\.some\(\(layer\) => layer\.covers\);/);
    expect(host).toMatch(/pointerEvents=\{layer\.covers \? 'auto' : 'box-none'\}/);
    const tree = sheet.slice(sheet.indexOf('function InTreeSheet('));
    expect(tree).toMatch(/docked = false \}: SheetProps\)/);
    // The docked branch: box-none root, no scrim and no accessibilityViewIsModal before the partial branch.
    const docked = tree.slice(tree.indexOf('docked && !partial ? ('), tree.indexOf(') : partial ? ('));
    expect(docked).toMatch(/pointerEvents="box-none"/);
    expect(docked).toMatch(/maxHeight: height \* \(maxHeightRatio \?\? DOCKED_MAX\)/);
    expect(docked).not.toMatch(/accessibilityViewIsModal|styles\.scrim|onResponderRelease/);
    expect(tree).toMatch(/host\?\.set\(id, layer, !\(docked && !partial\)\);/);
    expect(sheet).toMatch(/export const DOCKED_MAX = 0\.6;/);
  });

  it('the verse sheet is that docked sheet on its verse page, with no RN Modal and its note first', () => {
    const sheet = read('src/study/VerseContextSheet.tsx');
    expect(sheet).not.toMatch(/<Modal[\s>]/);
    expect(sheet).not.toMatch(/\bModal\b[^\n]*from 'react-native'/);
    expect(sheet).toMatch(/<Sheet\s+inTree\s+docked=\{onSheet\}\s+visible=\{verse !== null\}\s+onRequestClose=\{back\}\s+initialFocusRef=\{titleRef\}/);
    // study-notes S02: the laid-out height goes through sheetCover (low and raised, raised while moving).
    expect(sheet).toMatch(/onLayout=\{\(e\) => onSheetLayout\(e\.nativeEvent\.layout\.height\)\}/);
    expect(sheet).toMatch(/const h = sheetCover\(\{ laidOut: m\.laidOut, raised: m\.raised, moving: m\.moving \}\);/);
    expect(sheet).toMatch(/title=\{`Background: \$\{r\.title\}`\}/);
    expect(sheet).toMatch(/`Article on \$\{studyReferenceLabel\(r\.refs\[0\]\)\}`/);
    expect(sheet).toMatch(/return 'Background';/);
    // The action row: no Passage for a range, each action at least 48 tall, 2×2 at large text.
    expect(sheet).toMatch(/\{range \? null : \(\r?\n\s*<SheetAction[^\n]*label="Passage"/);
    expect(sheet).toMatch(/action: \{ minHeight: 48,/);
    expect(sheet).toMatch(/const cell = fontScale >= 1\.3 \? styles\.half : styles\.quarter;/);
  });

  it('the end of the reading counts only when seen above the sheet; the spacer never counts as reading', () => {
    const flow = read('src/read/Read.tsx');
    // The scroll worklet decides through the pure readingEndReached (test/readingProgress.test.ts).
    const worklet = flow.slice(flow.indexOf('const onScroll = useAnimatedScrollHandler('), flow.indexOf('onBeginDrag:'));
    expect(worklet).toMatch(/readingEndReached\(\{\s*offset: event\.contentOffset\.y,[\s\S]{0,260}coveredBottom: coveredBottom\.value,\s*spacerHeight: spacerHeight\.value,\s*blocked: studyBlocked\.value,\s*\}\)/);
    expect(worklet).not.toMatch(/scrollable|reachedBottom/);
    expect(read('src/read/readingProgress.ts')).toMatch(/export function readingEndReached\(i: ReadingEndInput\): number \| null \{\r?\n\s*'worklet';/);
    expect(flow).toMatch(/if \(studyBlocked\.value\) return;\r?\n\s*if \(!scriptureFitsOnScreen\(scriptureBottomRef\.current, viewportHeightRef\.current - coveredRef\.current\)\)/);
    // proofreader F1: the spacer and the covered foot stay while the sheet is open in any form.
    expect(flow).toMatch(/const covered = contextVerse !== null \? studyHeight : 0;/);
    // study-notes S02: the spacer keeps the sheet's tallest while open; the cover is its real height.
    expect(flow).toMatch(/const spacer = contextVerse !== null \? Math\.max\(spacerMax\.current, covered\) : 0;/);
    expect(flow).toMatch(/\{spacer > 0 \? <View style=\{\{ height: spacer \}\}/);
    expect(flow).toMatch(/coveredBottom\.value = covered;\r?\n\s*spacerHeight\.value = spacer;/);
    // A full page over the page counts nothing behind it; nor does Reading options (study-notes S03).
    expect(flow).toMatch(/const optionsOpen = appearance\.pickerOpen;/);
    expect(flow).toMatch(/const endBlocked = studyOnFullPage \|\| optionsOpen;\r?\n\s*studyBlocked\.value = endBlocked;\r?\n\s*blockedRef\.current = endBlocked;\r?\n\s*if \(endBlocked\) return;/);
    // An end already in view counts when the sheet goes, and when Read shows again.
    expect(flow).toMatch(/if \(studyGone\) \{\r?\n\s*checkEndShown\(\);\r?\n\s*const frame = requestAnimationFrame\(checkEndShown\);/);
    // Device check item 4: the check reads plain mirrors, and runs again on the content's new size.
    const check = flow.slice(flow.indexOf('const checkEndShown = useCallback('), flow.indexOf('// Layout that happened offscreen'));
    expect(check).toMatch(/coveredBottom: coveredRef\.current,\s*spacerHeight: spacerRef\.current,\s*blocked: blockedRef\.current,/);
    expect(check).toMatch(/contentHeight: contentHeightRef\.current,/);
    expect(check).not.toMatch(/coveredBottom\.value|spacerHeight\.value|studyBlocked\.value|onScreen\.value/);
    expect(flow).toMatch(/contentHeightRef\.current = h;\r?\n\s*checkEndShown\(\);/);
    expect(flow).toMatch(/if \(active\) \{\r?\n\s*checkFitsOnScreen\(\);\r?\n\s*checkEndShown\(\);/);
  });

  it('sealing, the journal page and leaving Read close the sheet; a tapped verse goes to 54 below the top', () => {
    const flow = read('src/read/Read.tsx');
    const seal = flow.slice(flow.indexOf('const handleSeal = useCallback('), flow.indexOf('// Dev builds only'));
    expect(seal.indexOf('dismissContext(null);')).toBeGreaterThan(-1);
    expect(seal.indexOf('dismissContext(null);')).toBeLessThan(seal.indexOf('await session.seal('));
    expect(flow).toMatch(/if \(contextVerse !== null && \(!active \|\| pageKey !== 'passage'\)\) dismissContext\(null\);/);
    expect(flow).toMatch(/const STUDY_VERSE_TOP = 54;/);
    expect(flow).toMatch(/scriptureTopRef\.current \+ box\.y - STUDY_VERSE_TOP/);
    expect(flow).toMatch(/onHeight=\{setStudyHeight\}\s*onDocked=\{handleStudyDocked\}/);
    // For a range, the hook looks up each of its verses.
    expect(read('src/read/useVerseStudy.ts')).toMatch(/targets\.flatMap\(\(v\) => study\.resourcesForVerse\(v\)\)/);
  });
});

// study-notes S02: the note keeps up with the reading, on the UI thread.
describe('the note follows the reading (study-notes S02)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));
  const section = (src: string, from: string, to: string) => {
    const a = src.indexOf(from);
    const b = src.indexOf(to, a + from.length);
    expect(a, `missing ${from}`).toBeGreaterThan(-1);
    expect(b, `missing ${to}`).toBeGreaterThan(a);
    return src.slice(a, b);
  };

  it('the scroll worklet follows after the restore guard and still never keeps the place', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/const \{ onFrame: followFrame, onDrag: followDrag, settle: followSettle \} = follow;/);
    const handler = section(flow, 'const onScroll = useAnimatedScrollHandler(', 'onMomentumEnd:');
    expect(handler).not.toMatch(/\bfollow\./);
    const guard = handler.indexOf('if (restoring.value) return;');
    const frame = handler.indexOf('followFrame(event.contentOffset.y);');
    expect(guard).toBeGreaterThan(-1);
    expect(frame).toBeGreaterThan(guard);
    const onScroll = section(handler, 'onScroll:', 'onBeginDrag:');
    expect(onScroll).not.toMatch(/savePlace|setState|set[A-Z]\w*\(/);
    expect(section(handler, 'onBeginDrag:', 'onEndDrag')).toMatch(/followDrag\(\);/);
    // Arrow and tap scrolls go through goTo, never through `restoring`.
    expect(flow).toMatch(/if \(followVerse && follow\.goTo\(followVerse\)\) return;/);
    expect(section(read('src/read/useNotesFollow.ts'), 'const goTo = useCallback(', 'const tintStyle')).not.toMatch(/restoring/);
  });

  it('the follow hook runs per frame on the UI thread and reaches JS only on a new verse', () => {
    const hook = read('src/read/useNotesFollow.ts');
    const onFrame = section(hook, 'const onFrame = useCallback(', 'const onDrag');
    expect(onFrame).toMatch(/'worklet';/);
    expect(onFrame).toMatch(/if \(!following\.value \|\| steering\.value\) return;/);
    expect(onFrame).toMatch(/if \(i < 0 \|\| i === current\.value\) return;\r?\n\s*current\.value = i;\r?\n\s*runOnJS\(lineMoved\)\(i\);/);
    expect(onFrame.match(/runOnJS/g)).toHaveLength(1);
    expect(hook).toMatch(/export const FOLLOW_LINE = 94;/);
    expect(hook).toMatch(/export const STEP_TOP = 54;/);
    expect(hook).toMatch(/export const FOLLOW_PAUSE_MS = 180;/);
    expect(hook).toMatch(/pauseMs: FOLLOW_PAUSE_MS,\r?\n\s*onVerse: \(id\) => onVerseRef\.current\(id\),\r?\n\s*drop: \(\) => setLow\(true\),/);
    // Reduce motion and the screen reader.
    expect(hook).toMatch(/const \{ reduced \} = useMotion\(\);/);
    expect(hook).toMatch(/AccessibilityInfo\.isScreenReaderEnabled\(\)/);
    expect(hook).toMatch(/addEventListener\('screenReaderChanged'/);
    expect(hook).toMatch(/const on = open && !paused && !screenReader && verse !== null;\r?\n\s*following\.value = on;/);
    expect(hook).toMatch(/scrollTo\(Math\.max\(0, box\.y - STEP_TOP\), !reduced\);/);
    expect(read('src/study/verseNotes.ts')).toMatch(/export function verseIndexAt\(boxes: readonly \{ y: number \}\[\], y: number\): number \{\r?\n\s*'worklet';/);
  });

  it('proofreader F1: following stopped drops late UI-thread reports (test/followPause.test.ts)', () => {
    const hook = read('src/read/useNotesFollow.ts');
    expect(hook).toMatch(/const lineMoved = useCallback\(\(i: number\) => pause\.lineMoved\(ids\.current\[i\]\), \[pause\]\);/);
    expect(hook).toMatch(/following\.value = on;\r?\n\s*pause\.setOn\(on\);/);
    expect(hook).toMatch(/if \(!\(open && !paused && verse !== null\)\) pause\.setOn\(false\);/);
    const pause = read('src/read/followPause.ts');
    expect(pause).toMatch(/if \(!on \|\| !id \|\| sameVerse\(id, shown\)\) return;/);
    expect(pause).toMatch(/timer = null;\r?\n\s*pending = null;\r?\n\s*if \(!on\) return;/);
    expect(pause).toMatch(/if \(!on \|\| !id\) return;/);
  });

  it('proofreader F2: a sheet settled low re-checks the end above it', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/checkFitsOnScreen\(\);[\s\S]{0,300}if \(!studyGone\) checkEndShown\(\);/);
    expect(flow).toMatch(/\}, \[covered, spacer, studyGone, studyOnFullPage, optionsOpen\]\);/);
  });

  it('the sheet reports its cover at rest, low or raised, and raised while it moves', () => {
    const sheet = read('src/study/VerseContextSheet.tsx');
    const layout = sheet.slice(sheet.indexOf('const onSheetLayout = (h: number) => {'));
    expect(layout).toMatch(/m\.laidOut = h;\r?\n\s*if \(m\.moving\) return;/);
    expect(sheet).toMatch(/m\.raised = low \? Math\.max\(m\.laidOut, m\.raised\) : raisedTo;/);
    expect(sheet).toMatch(/m\.moving = true;\r?\n\s*report\(\);/);
    expect(sheet).toMatch(/const settled = \(lowNow: boolean\) => \{\r?\n\s*sizes\.current\.moving = false;/);
  });

  it('device check: at rest the line re-reads the final offset; Back from a full page never moves the page', () => {
    const flow = read('src/read/Read.tsx');
    const start = flow.indexOf('const onScroll = useAnimatedScrollHandler(');
    expect(start).toBeGreaterThan(-1);
    const handler = flow.slice(start, flow.indexOf('onMomentumEnd:', start) + 300);
    expect(section(handler, 'onEndDrag:', 'onMomentumEnd:')).toMatch(/runOnJS\(followSettle\)\(event\.contentOffset\.y\);/);
    expect(handler.slice(handler.indexOf('onMomentumEnd:'))).toMatch(/runOnJS\(followSettle\)\(event\.contentOffset\.y\);/);
    expect(flow).toMatch(/const scrollFor = `\$\{studyScrollKey\}\|\$\{spacerReady\}`;\r?\n\s*if \(scrolledFor\.current === scrollFor\) return;/);
    expect(flow).toMatch(/if \(studyDocked && wasFullPage\.current\) follow\.settle\(\);/);
    expect(flow).toMatch(/offset: \(\) => scrollY\.value,/);
    const hook = read('src/read/useNotesFollow.ts');
    expect(hook).toMatch(/resolve: \(\) => ids\.current\[lineIndex\(offsetRef\.current\(\)\)\],/);
    expect(section(hook, 'const settle = useCallback(', 'const raise')).toMatch(/if \(!pause\.isOn\(\) \|\| steering\.value\) return;/);
  });

  it('device check B06: a status shows only on the verse it was made on', () => {
    const study = read('src/read/useVerseStudy.ts');
    expect(study).toMatch(/statusKey\.current = refKey;\r?\n\s*const verseStatus = statusFor\(statusState, refKey\);/);
    expect(study).toMatch(/setStatusState\(status \? \{ key: statusKey\.current, status \} : null\);/);
  });

  it('ScriptureZone takes the tint as a style, never a current-verse id', () => {
    const zone = read('src/read/ScriptureZone.tsx');
    expect(zone).toMatch(/currentStyle\?: AnimatedStyle<ViewStyle>;/);
    expect(zone).not.toMatch(/current(Verse|Id)\??:/);
    expect(zone).toMatch(/<Animated\.View\s+pointerEvents="none"/);
    expect(zone).toMatch(/backgroundColor: palette\.soft, borderLeftColor: palette\.accent \}, currentStyle\]/);
    expect(read('src/read/Read.tsx')).toMatch(/currentStyle=\{follow\.tintStyle\}/);
  });

  it('the sheet drops low through useMotion, with its arrows and "Raise the notes"', () => {
    const sheet = read('src/study/VerseContextSheet.tsx');
    expect(sheet).toMatch(/export const LOW_HEIGHT = 248;/);
    expect(sheet).toMatch(/const motion = useMotion\(\);/);
    expect(sheet).toMatch(/motion\.ms\(low \? 'sheetOutMs' : 'sheetInMs'\)/);
    expect(sheet).toMatch(/accessibilityLabel="Raise the notes"/);
    expect(sheet).toMatch(/accessibilityLabel="Previous verse" disabled=\{!!props\.atFirst\}/);
    expect(sheet).toMatch(/accessibilityLabel="Next verse" disabled=\{!!props\.atLast\}/);
    expect(sheet).toMatch(/\{low \? null : \(\r?\n\s*<ActionRow/);
    // A followed change keeps focus and says nothing.
    expect(sheet).toMatch(/if \(first \|\| props\.moved === 'follow'\) return;/);
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/low=\{follow\.low\}\s*onRaise=\{follow\.raise\}\s*onStep=\{stepVerse\}/);
  });
});

// study-notes S01 device check (.device/study-notes/s01-results.md): note bodies, headers and the covered ribbon.
describe('the docked verse sheet after its device check (study-notes S01)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('notes and background pages drop their echo: the leading range and the repeated title (A01, A04)', () => {
    const sheet = read('src/study/VerseContextSheet.tsx');
    expect(sheet).not.toMatch(/<ResourceText content=\{(r|resource)\.content\}/);
    expect(sheet.match(/<ResourceText content=\{noteBody\((r|resource)\)\}/g)).toHaveLength(2);
  });

  it('a note body is the mockup’s .nt p: 16/26 in the reading ink (A01, A12)', () => {
    const mockup = read('docs/plans/study-notes/mockup.html');
    expect(mockup).toMatch(/\.nt p\{margin:0;font-size:16px;line-height:26px\}/);
    const text = read('src/study/ResourceText.tsx');
    expect(text).toMatch(/body:\{ fontFamily:tokens\.font\.display, fontSize:16, lineHeight:26, color:tokens\.color\.ink \}/);
    expect(text).toMatch(/const ink=palette && \{ color:palette\.ink \};/);
    expect(text).toMatch(/style=\{\[styles\.body,block\.t==='h'&&styles\.heading,ink\]\}/);
  });

  it('the sheet’s full pages draw Back in the accent (A04, A13); other pages keep ink', () => {
    const page = read('src/ui/Page.tsx');
    expect(page).toMatch(/const backInk = backAccent && tone !== 'review' && palette \? palette\.accent : ink;/);
    expect(page).toMatch(/<LineIcon name="back" color=\{backInk\} \/>/);
    expect(page).toMatch(/backAccent = false \}: PageHeaderProps\)/);
    expect(read('src/study/VerseContextSheet.tsx')).toMatch(/<PageHeader\s+tone="reader"\s+backAccent/);
  });

  it('the tab ribbon a docked sheet covers is hidden from TalkBack and keyboard; the page is not', () => {
    const sheet = read('src/ui/Sheet.tsx');
    expect(sheet).toMatch(/const docked = \[\.\.\.layers\.values\(\)\]\.some\(\(layer\) => !layer\.covers\);/);
    expect(sheet).toMatch(/<DockedSheetOpen\.Provider value=\{docked\}>/);
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).toMatch(/const ribbonCovered = useDockedSheetOpen\(\);/);
    expect(root).toMatch(/importantForAccessibility=\{ribbonCovered \? 'no-hide-descendants' : 'auto'\}\s*accessibilityElementsHidden=\{ribbonCovered\}/);
    expect(root).toMatch(/<PaneFocus\.Provider value=\{ribbonFocusable && !ribbonCovered\}>\s*<ThreadTabs /);
    // The page behind keeps both: the host hides it only for a covering layer.
    expect(sheet).toMatch(/importantForAccessibility=\{covered \? 'no-hide-descendants' : 'auto'\}/);
  });

  it('study-notes S04: note marks load in idle prewarm, sit absolutely under the number, and dictionary words gate cues', () => {
    const scripture = read('src/read/ScriptureZone.tsx');
    expect(scripture).toMatch(/noted\?: ReadonlySet<string>;/);
    expect(scripture).toMatch(/hasNote \? 'Has a study note\. Opens it' : 'Open study context'/);
    expect(scripture).toMatch(/noteMark:\s*\{\s*position: 'absolute',[\s\S]*?height: NOTE_MARK_HEIGHT,/);
    expect(scripture).toMatch(/const NOTE_MARK_HEIGHT = 2\.5;/);
    expect(scripture).toMatch(/const NOTE_MARK_GAP = 2;/);

    const flow = read('src/read/Read.tsx');
    const prewarmBlock = flow.slice(flow.indexOf('study.prewarm(book)'), flow.indexOf('return () => cancelIdleCallback(id);'));
    expect(prewarmBlock).toMatch(/study\.ownNoteVerses\(book, chapter\)/);
    expect(prewarmBlock).toMatch(/setNotedState\(\{ key, keys \}\)/);
    expect(flow).toMatch(/const noted = appearance\.noteMarks && notedState\?\.key === portionKey \? notedState\.keys : undefined;/);
    expect(flow).toMatch(/const visibleTerms = useMemo\(\s*\(\) =>\s*appearance\.dictionaryWords\s*\?\s*\(visibleTermCues\(termsByChapter, anchorVerse\) as ChapterTermCue\[\]\)\s*:\s*\[\],\s*\[appearance\.dictionaryWords, termsByChapter, anchorVerse\],?\s*\);/);
    expect(flow).toMatch(/terms=\{visibleTerms\}/);
    expect(flow).toMatch(/noted=\{noted\}/);

    const viewer = read('src/library/ChapterViewer.tsx');
    expect(viewer).toMatch(/if \(!dictionaryWords\) return \[\];/);
  });
});

// study-notes S05: the same docked verse sheet, following, marks and actions in any Library chapter.
describe('study notes in Library chapters (study-notes S05)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('ChapterPage wires useVerseStudy, useNotesFollow, VerseContextSheet and HeadnoteSheet with draftGuard', () => {
    const viewer = read('src/library/ChapterViewer.tsx');
    expect(viewer).toMatch(/useVerseStudy\(/);
    expect(viewer).toMatch(/useNotesFollow\(/);
    expect(viewer).toMatch(/<VerseContextSheet\b/);
    expect(viewer).toMatch(/<HeadnoteSheet\b/);
    expect(viewer).toMatch(/guard=\{editing \? undefined : draftGuard\}/);
    expect(viewer).toMatch(/noun="note"/);
    expect(viewer).toMatch(/onOpenVerse=\{studyEnabled \? openVerse : undefined\}/);
    expect(viewer).toMatch(/onOpenTerm=\{studyEnabled \? openTerm :/);
    expect(viewer).toMatch(/remembered=\{chapterBookmarks\}/);
    expect(viewer).toMatch(/noted=\{noted\}/);
    expect(viewer).toMatch(/selectionAnchor=\{studyEnabled \? rangeAnchor : undefined\}/);
    expect(viewer).toMatch(/onSelectEndpoint=\{studyEnabled \? verseStudy\.handleSelectEndpoint : undefined\}/);
    expect(viewer).toMatch(/onCancelSelection=\{studyEnabled \? \(\) => verseStudy\.setRangeAnchor\(null\) : undefined\}/);
    expect(viewer).toMatch(/currentStyle=\{studyEnabled \? follow\.tintStyle : undefined\}/);
  });

  it('ChapterPage logs no reading events and never writes reading_place', () => {
    const viewer = read('src/library/ChapterViewer.tsx');
    const hook = read('src/read/useVerseStudy.ts');
    const banned = /logReadingStart|logScrollEnd|savePlace|PLACE_KEY|reading_place|useSession|\.load\(|log\.append|log\.write\b|logSeal|\bseal\(/;
    expect(viewer).not.toMatch(banned);
    expect(hook).not.toMatch(banned);
    // Note marks load in requestIdleCallback, never in render.
    expect(viewer).toMatch(/requestIdleCallback\(\(\) => \{[\s\S]{0,200}study\.ownNoteVerses\(book, chapter\)/);
  });

  it('ChapterPage closes the sheet on cover, tab change, chapter change and inline headnote editing, and hides under pickerOpen', () => {
    const viewer = read('src/library/ChapterViewer.tsx');
    expect(viewer).toMatch(/if \(contextVerse !== null && \(!visible \|\| editing\)\) dismissContext\(null\);/);
    expect(viewer).toMatch(/resetKey: refKey/);
    expect(viewer).toMatch(/verse=\{pickerOpen \|\| !visible \? null : contextVerse\}/);
    expect(viewer).toMatch(/paused: !studyEnabled \|\| !verseStudy\.docked \|\| verseStudy\.rangePreview !== null \|\| pickerOpen \|\| !visible/);
  });

  it('EditionRoot passes memory, day and draftGuard through Library to ChapterPage', () => {
    const root = read('src/ui/EditionRoot.tsx');
    const libraryBlock = root.slice(root.indexOf('<Library'), root.indexOf('/>', root.indexOf('<Library')));
    expect(libraryBlock).toMatch(/memory=\{services\.memory\}/);
    expect(libraryBlock).toMatch(/day=\{day\}/);
    expect(libraryBlock).toMatch(/draftGuard=\{draftGuard\}/);

    const library = read('src/library/Library.tsx');
    const framePage = library.slice(library.indexOf('function ChapterFramePage('), library.indexOf('// ── Search'));
    expect(framePage).toMatch(/memory=\{p\.memory\}/);
    expect(framePage).toMatch(/today=\{p\.day\}/);
    expect(framePage).toMatch(/draftGuard=\{p\.draftGuard\}/);
  });

  it('Back unwinds article → note page → closed → Library page', () => {
    // VerseContextSheet's in-tree Sheet pops its stack before calling onClose (and registers
    // its BackHandler after EditionRoot's, so it runs first).
    const sheet = read('src/study/VerseContextSheet.tsx');
    expect(sheet).toMatch(/const back = \(\) => \(stack\.length > 1 \? pop\(\) : props\.onClose\(\)\);/);
    expect(sheet).toMatch(/<Sheet\s+inTree\s+docked=\{onSheet\}/);
    const root = read('src/ui/EditionRoot.tsx');
    const handler = root.slice(root.indexOf("'hardwareBackPress'"));
    expect(handler).toMatch(/if \(s\.tab === 'library' && !s\.dirty && libraryBack\.current\?\.\(\)\)/);
    expect(handler.indexOf('libraryBack.current')).toBeLessThan(handler.indexOf('onBack('));
    // useNotesFollow invariants still hold in ChapterPage: UI-thread onFrame, onDrag, followSettle, STEP_TOP.
    const viewer = read('src/library/ChapterViewer.tsx');
    const scrollHandler = viewer.slice(viewer.indexOf('const onScroll = useAnimatedScrollHandler('), viewer.indexOf('onMomentumEnd:') + 120);
    expect(scrollHandler).toMatch(/followFrame\(event\.contentOffset\.y\);/);
    expect(scrollHandler).toMatch(/followDrag\(\);/);
    expect(scrollHandler).toMatch(/runOnJS\(followSettle\)\(event\.contentOffset\.y\);/);
    expect(viewer).toMatch(/const STUDY_VERSE_TOP = 54;/);
    expect(viewer).toMatch(/box\.y - STUDY_VERSE_TOP/);
  });
});

// deep-bugs S01 (#122): one SQLite handle alive across Android activity recreation.
describe('sqlite handle lifetime (deep-bugs S01)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('expoDb caches one handle per name via createCachedDbOpener and closes on PRAGMA error', () => {
    const expoDb = read('src/log/expoDb.ts');
    expect(expoDb).toMatch(/import \{ createCachedDbOpener \} from '\.\/dbHandle';/);
    expect(expoDb).toMatch(/export const openAppDb = createCachedDbOpener\(/);
    expect(expoDb).toMatch(/try \{\s*raw\.execSync\('PRAGMA journal_mode = WAL'\);\s*raw\.execSync\('PRAGMA foreign_keys = ON'\);\s*\} catch \(e\) \{\s*try \{\s*raw\.closeSync\(\);\s*\} catch \{\s*(?:\/\/[^\n]*\n\s*)?\}\s*throw e;\s*\}/);
  });

  it('services openDb runs migrate via runOncePerHandle(db, migrate)', () => {
    const services = read('src/services/index.ts');
    expect(services).toMatch(/import \{ runOncePerHandle \} from '\.\.\/log\/dbHandle';/);
    const openDbBody = services.slice(services.indexOf('export function openDb()'), services.indexOf('export function createServices('));
    expect(openDbBody).toMatch(/const db = openAppDb\(\);\s*runOncePerHandle\(db, migrate\);\s*return db;/);
  });
});

// deep-bugs S03 (#148): avoid re-rendering shell and untouched reading zones during seal.
describe('seal-moment render isolation (deep-bugs S03)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('EditionRoot uses narrow useSession selectors only (zero bare useSession() calls)', () => {
    const root = read('src/ui/EditionRoot.tsx');
    expect(root).not.toMatch(/\buseSession\(\s*\)/);
    expect(root).toMatch(/useSession\(\(s\) => s\.status\)/);
    expect(root).toMatch(/useSession\(\(s\) => s\.book\)/);
    expect(root).toMatch(/useSession\(\(s\) => s\.chapter\)/);
  });

  it('ScriptureZone and ArrivalZone are wrapped in memo()', () => {
    expect(read('src/read/ScriptureZone.tsx')).toMatch(/export const ScriptureZone = memo\(\s*forwardRef</);
    expect(read('src/read/ArrivalZone.tsx')).toMatch(/export const ArrivalZone = memo\(\s*function ArrivalZone\(/);
  });
});

// everyday-bugs S01 (#138): log failed preview and clear busy state with retry.
describe('memory preview error recovery (everyday-bugs S01)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('ReviewStore logs unexpected errors via logErrorQuietly and skips Refused', () => {
    const store = read('src/memory/reviewStore.ts');
    expect(store).toMatch(/import \{ logErrorQuietly \} from '\.\.\/errors';/);
    expect(store).toMatch(/private refusal\(op: string, e: unknown\)/);
    expect(store).toMatch(/if \(e instanceof Refused\) return \{ ok: false, reason: e\.reason \};\s*logErrorQuietly\(this\.db, `review \$\{op\} failed`, e\);/);
    expect(store).not.toMatch(/\nfunction refusal\(/);
  });

  it('ReviewSession and EarlyReview clear pending on preview failure and pass onRetryPreview to ReviewCard', () => {
    const session = read('src/memory/ReviewSession.tsx');
    expect(session).toContain("Couldn't load the intervals. Try again.");
    expect(session).toMatch(/pending=\{pending \|\| \(snap\.side === 'back' && !shown && !previewFailed\)\}/);
    expect(session).toMatch(/pending=\{pending \|\| \(side === 'back' && !shown && !previewFailed\)\}/);
    expect(session.match(/onRetryPreview=\{previewFailed \? retryPreview : undefined\}/g)).toHaveLength(2);
    expect(session.match(/setPreviewFailed\(true\)/g)).toHaveLength(2);
    expect(session.match(/setPreviewAttempt\(\(a\) => a \+ 1\)/g)).toHaveLength(2);
  });

  it('ReviewCard offers Try again on the back face when onRetryPreview is provided', () => {
    const card = read('src/memory/ReviewCard.tsx');
    expect(card).toMatch(/onRetryPreview\?: \(\) => void;/);
    expect(card).toMatch(/onRetryPreview \? \(\s*<ActionButton label="Try again" variant="reversed" onPress=\{onRetryPreview\} \/>\s*\) : \(/);
  });
});

// everyday-bugs S02 (#139): guard dirty inline headnote editor Back/Cancel/Close.
describe('dirty headnote discard guard in Reading history (everyday-bugs S02)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('ChapterPage asks before discarding a dirty inline headnote edit and hands draftGuard to one editor at a time', () => {
    const viewer = read('src/library/ChapterViewer.tsx');
    expect(viewer).toMatch(/const editorDirty =/);
    expect(viewer).toMatch(/guard=\{editing \? undefined : draftGuard\}/);
    expect(viewer).toContain("Discard what you wrote? It hasn&apos;t been saved.");
    expect(viewer).toMatch(/label="Keep editing" onPress=\{keepEditing\}/);
    expect(viewer).toMatch(/accessibilityLabel="Discard what you wrote" onPress=\{discardEdit\}/);
    expect(viewer).toMatch(/label="Cancel" variant="link" onPress=\{requestLeaveEditor\}/);
    expect(viewer).toMatch(/else if \(editing\) requestLeaveEditor\(\);/);
  });

  it('ChapterViewer Close routes through back so dirty edits are guarded', () => {
    const viewer = read('src/library/ChapterViewer.tsx');
    expect(viewer).toMatch(/<Pressable ref=\{closeRef\} style=\{styles\.closeRow\} onPress=\{back\} accessibilityRole="button" accessibilityLabel="Close">/);
  });
});

// everyday-bugs S03 (#156, #157): dismiss soft keyboard from Library search and give Reading options room + clearance.
describe('Library keyboard dismissal and Reading options height (everyday-bugs S03)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('Library dismisses the soft keyboard on openChapter, openEntry, and tab leave', () => {
    const library = read('src/library/Library.tsx');
    expect(library).toMatch(/import \{[^}]*\bKeyboard\b[^}]*\} from 'react-native';/);
    const openChapterIdx = library.indexOf('const openChapter =');
    const dismissInOpenChapter = library.indexOf('Keyboard.dismiss();', openChapterIdx);
    expect(openChapterIdx).toBeGreaterThan(-1);
    expect(dismissInOpenChapter).toBeGreaterThan(openChapterIdx);
    expect(dismissInOpenChapter).toBeLessThan(library.indexOf('p.onResume()', openChapterIdx));

    const openEntryIdx = library.indexOf('function openEntry(');
    const dismissInOpenEntry = library.indexOf('Keyboard.dismiss();', openEntryIdx);
    expect(openEntryIdx).toBeGreaterThan(-1);
    expect(dismissInOpenEntry).toBeGreaterThan(openEntryIdx);
    expect(dismissInOpenEntry).toBeLessThan(library.indexOf('p.onPush(', openEntryIdx));

    expect(library).toMatch(/wasActive\.current && !props\.active\) Keyboard\.dismiss\(\);/);
  });

  it('ReadingOptions uses OPTIONS_MAX (0.85) with tightened spacing and gesture-pill bottom clearance while Sheet keeps DOCKED_MAX = 0.6', () => {
    const sheet = read('src/ui/Sheet.tsx');
    expect(sheet).toMatch(/maxHeightRatio\?: number;/);
    expect(sheet).toMatch(/export const DOCKED_MAX = 0\.6;/);

    const options = read('src/ui/ReadingOptions.tsx');
    expect(options).toMatch(/export const OPTIONS_MAX = 0\.85;/);
    expect(options).toMatch(/maxHeightRatio=\{OPTIONS_MAX\}/);
    expect(options).toMatch(/content: \{ paddingHorizontal: 24, paddingTop: 12 \}/);
    expect(options).toMatch(/section: \{ marginTop: 18 \}/);
    expect(options).toMatch(/paddingBottom: Math\.max\(insets\.bottom, 16\) \+ 24/);
  });
});

// everyday-bugs S04 (#162): eliminate stale raised sheet flash on Back from a full study page.
describe('immediate follow catch-up on Back from full study page (everyday-bugs S04)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('VerseContextSheet notifies onDocked(true) synchronously when popping back to the verse page', () => {
    const sheet = read('src/study/VerseContextSheet.tsx');
    expect(sheet).toMatch(/if \(stack\.length === 2 && stack\[0\]\?\.kind === 'verse'\) props\.onDocked\?\.\(true\);/);
  });

  it('useNotesFollow exposes catchUp with open, screenReader, verseRef, and steering guards', () => {
    const hook = read('src/read/useNotesFollow.ts');
    expect(hook).toMatch(/const catchUp = useCallback\(/);
    expect(hook).toMatch(/if \(!open \|\| screenReader \|\| verseRef\.current === null \|\| steering\.value\) return;/);
    expect(hook).toMatch(/if \(ids\.current\.length === 0\) load\(\);/);
    expect(hook).toMatch(/pause\.catchUp\(ids\.current\[i\]\);/);
    expect(hook).toMatch(/return \{ onFrame, onDrag, tintStyle, goTo, settle, catchUp, refresh, low, raise, screenReader \};/);
  });

  it('Read and ChapterPage catch up synchronously inside handleStudyDocked when returning to docked', () => {
    const flow = read('src/read/Read.tsx');
    expect(flow).toMatch(/const handleStudyDocked = useCallback\(/);
    expect(flow).toMatch(/if \(next && !verseStudy\.docked && !verseStudy\.rangePreview && !appearance\.pickerOpen\)/);
    expect(flow).toMatch(/verseStudy\.setDocked\(true\);\s*follow\.catchUp\(\);/);
    expect(flow).toMatch(/onDocked=\{handleStudyDocked\}/);

    const viewer = read('src/library/ChapterViewer.tsx');
    expect(viewer).toMatch(/const handleStudyDocked = useCallback\(/);
    expect(viewer).toMatch(/if \(next && studyEnabled && !verseStudy\.docked && !verseStudy\.rangePreview && !pickerOpen\)/);
    expect(viewer).toMatch(/verseStudy\.setDocked\(true\);\s*follow\.catchUp\(\);/);
    expect(viewer).toMatch(/onDocked=\{handleStudyDocked\}/);
  });
});

// docs/plans/accessibility S01 (#149, #159) — TalkBack Cancel focus, headnote backdrop Tab stop,
// Night switch contrast pin, and docked-sheet Seal TalkBack guard.
describe('accessibility S01 (#149, #159)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('SwitchRow exposes rowRef wired to Pressable and retains Night switch palette colours', () => {
    const sw = read('src/ui/SwitchRow.tsx');
    expect(sw).toMatch(/import type \{ ReactNode, RefObject \} from 'react';/);
    expect(sw).toMatch(/rowRef\?: RefObject<View \| null>;/);
    expect(sw).toMatch(/export function SwitchRow\(\{[^}]*\browRef\b[^}]*\}: SwitchRowProps\)/);
    expect(sw).toMatch(/<Pressable\s+ref=\{rowRef\}/);
    expect(sw).toMatch(/trackOff: p\.edge,/);
    expect(sw).toMatch(/thumbOn: night \? p\.accent : p\.onAccent,/);
    expect(sw).toMatch(/thumbOff: night \? p\.ink : p\.paper,/);
  });

  it('BackupSection returns TalkBack focus on Cancel for passphrase setup and snapshot restore', () => {
    const backup = read('src/settings/BackupSection.tsx');
    expect(backup).toMatch(/import \{ useEffect, useRef, useState \} from 'react';/);
    expect(backup).toMatch(/import \{ focusOn \} from '\.\.\/ui\/Page';/);
    expect(backup).toMatch(/const encryptRowRef = useRef<View \| null>\(null\);/);
    expect(backup).toMatch(/const recoveryHeadingRef = useRef<Text \| null>\(null\);/);
    expect(backup).toMatch(/<SwitchRow[^>]*label="Encrypt backups"[^>]*rowRef=\{encryptRowRef\}/);
    expect(backup).toMatch(/<Text ref=\{recoveryHeadingRef\}[^>]*>Recovery on this phone<\/Text>/);
    expect(backup).toMatch(/setNewPassphrase\(null\);\s*requestAnimationFrame\(\(\) => focusOn\(encryptRowRef\)\);/);
    expect(backup).toMatch(/setRestoreSnapshot\(null\);\s*requestAnimationFrame\(\(\) => focusOn\(recoveryHeadingRef\)\);/);
  });

  it('HeadnoteSheet scrimTap sets focusable={false} so hardware Tab skips the backdrop', () => {
    const sheet = read('src/read/HeadnoteSheet.tsx');
    expect(sheet).toMatch(/<Pressable[^>]*style=\{styles\.scrimTap\}[^>]*focusable=\{false\}[^>]*\/>/);
  });

  it('Read sealStage hides the Seal from TalkBack while a study sheet is docked', () => {
    const flow = read('src/read/Read.tsx');
    const stageAt = flow.indexOf('style={styles.sealStage}');
    expect(stageAt).toBeGreaterThan(-1);
    const stageTag = flow.slice(stageAt, flow.indexOf('onLayout=', stageAt));
    expect(stageTag).toMatch(/collapsable=\{false\}/);
    expect(stageTag).toMatch(/importantForAccessibility=\{studyDocked \? 'no-hide-descendants' : 'auto'\}/);
    expect(stageTag).toMatch(/accessibilityElementsHidden=\{studyDocked\}/);
  });
});

// docs/plans/accessibility S02 (#145) — font scale 2.0 headings, wrapped Library sub-tab underline,
// and 1-column Covers shelf.
describe('accessibility S02 (#145)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('Memory and Library headings stay on one line with shrink-to-fit and minWidth 0', () => {
    const memory = read('src/memory/MemoryModal.tsx');
    expect(memory).toMatch(
      /<Text\s+ref=\{headingRef\}\s+style=\{\[styles\.bigTitle, t\?\.bigTitle\]\}\s+accessibilityRole="header"\s+numberOfLines=\{1\}\s+adjustsFontSizeToFit\s+minimumFontScale=\{0\.5\}\s*>\s*Memory\s*<\/Text>/,
    );
    expect(memory).toMatch(/bigTitle: \{[^}]*\bminWidth: 0\b/);

    const library = read('src/library/Library.tsx');
    expect(library).toMatch(
      /<Text\s+ref=\{top \? titleRef : undefined\}\s+style=\{\[styles\.pageTitle, t\?\.pageTitle\]\}\s+accessibilityRole="header"\s+numberOfLines=\{1\}\s+adjustsFontSizeToFit\s+minimumFontScale=\{0\.5\}\s*>\s*Library\s*<\/Text>/,
    );
    expect(library).toMatch(/pageTitle: \{[^}]*\bminWidth: 0\b/);
  });

  it('Library sub-tabs measure y and compare y so wrapped rows fall back to the static selected underline', () => {
    const library = read('src/library/Library.tsx');
    expect(library).toMatch(
      /measureTab\(i, \{ x: e\.nativeEvent\.layout\.x, y: e\.nativeEvent\.layout\.y, width: e\.nativeEvent\.layout\.width \}\)/,
    );
    expect(library).toMatch(/s\[i\]\?\.x === span\.x && s\[i\]\?\.y === span\.y && s\[i\]\?\.width === span\.width/);
    expect(library).toMatch(/const rule = ruleTarget\(spans, tab\);/);
    expect(library).toMatch(/selected && !rule && \[styles\.underlineSelected, t\?\.underlineSelected\]/);
  });

  it('BookShelf switches columns via shelfColumns, remounts per layout-columns key, and shrinks titles via bookTitleLines', () => {
    const shelf = read('src/library/BookShelf.tsx');
    expect(shelf).toMatch(/import \{[^}]*\buseWindowDimensions\b[^}]*\} from 'react-native';/);
    expect(shelf).toMatch(/import \{ bookTitleLines, shelfColumns \} from '\.\/shelfLayout';/);
    expect(shelf).toMatch(/const \{ width, fontScale \} = useWindowDimensions\(\);/);
    expect(shelf).toMatch(/const columns = shelfColumns\(layout, width, fontScale\);/);
    expect(shelf).toMatch(/key=\{`\$\{layout\}-\$\{columns\}`\}/);
    expect(shelf).toMatch(/numColumns=\{columns\}/);
    expect(shelf).toMatch(/columnWrapperStyle=\{columns === 2 \? styles\.shelfRow : undefined\}/);
    expect(shelf).toMatch(/singleColumn=\{columns === 1\}/);
    expect(shelf).toMatch(/numberOfLines=\{bookTitleLines\(book\.name\)\}\s+adjustsFontSizeToFit\s+minimumFontScale=\{0\.6\}/);
  });
});

// docs/plans/native-keyboard-focus S01 (#137) — covered Android scrollers clear native focusability
// via scrollEnabled tied to PaneFocus, without disturbing Read's seal hold lock or docked reading.
describe('native-keyboard-focus S01 (#137)', () => {
  const read = (path: string) => codeOf(join(ROOT, path));

  it('Read gates passage and journal scrollers on hostFocusable and pageKey while keeping the seal hold lock', () => {
    const src = read('src/read/Read.tsx');
    expect(src).toMatch(/const \[scrollEnabled, setScrollEnabled\] = useState\(true\);/);
    expect(src).toMatch(/holdLocked\.current = locked;\s*setScrollEnabled\(!locked\);/);

    const passageStart = src.indexOf('<Animated.ScrollView');
    const passageTag = src.slice(passageStart, src.indexOf('onContentSizeChange=', passageStart));
    expect(passageStart).toBeGreaterThan(-1);
    expect(passageTag).toContain("focusable={hostFocusable && pageKey === 'passage'}");
    expect(passageTag).toContain("scrollEnabled={scrollEnabled && hostFocusable && pageKey === 'passage'}");

    const journalStart = src.indexOf('<ScrollView ref={journalScrollRef}');
    const journalTag = src.slice(journalStart, src.indexOf('>', journalStart) + 1);
    expect(journalStart).toBeGreaterThan(-1);
    expect(journalTag).toContain("focusable={hostFocusable && pageKey === 'journal'}");
    expect(journalTag).toContain("scrollEnabled={hostFocusable && pageKey === 'journal'}");
  });

  it('Page gates its ScrollView focusable and scrollEnabled on usePaneFocusable()', () => {
    const page = read('src/ui/Page.tsx');
    expect(page).toMatch(/import \{ usePaneFocusable \} from '\.\/paneFocus';/);
    expect(page).toMatch(/const paneFocusable = usePaneFocusable\(\);/);
    expect(page).toMatch(/<ScrollView\b[\s\S]*?focusable=\{paneFocusable\}[\s\S]*?scrollEnabled=\{\(scrollEnabled \?\? true\) && paneFocusable\}/);
  });

  it('BookShelf, Library, MemoryModal, and DictionaryLibrary bind vertical scrollers to usePaneFocusable()', () => {
    const shelf = read('src/library/BookShelf.tsx');
    expect(shelf).toMatch(/import \{ usePaneFocusable \} from '\.\.\/ui\/paneFocus';/);
    expect(shelf.match(/const paneFocusable = usePaneFocusable\(\);/g)).toHaveLength(1);
    expect(shelf.match(/scrollEnabled=\{paneFocusable\}/g)).toHaveLength(1);

    const library = read('src/library/Library.tsx');
    expect(library).toMatch(/import \{ usePaneFocusable \} from '\.\.\/ui\/paneFocus';/);
    expect(library.match(/const paneFocusable = usePaneFocusable\(\);/g)).toHaveLength(3);
    expect(library.match(/scrollEnabled=\{paneFocusable\}/g)).toHaveLength(4);
    expect(library).toMatch(/<ScrollView\s+horizontal\b[^>]*>/);
    expect(library.match(/<ScrollView\s+horizontal\b[^>]*>/)?.[0]).not.toContain('scrollEnabled');

    const memory = read('src/memory/MemoryModal.tsx');
    expect(memory).toMatch(/import \{ usePaneFocusable \} from '\.\.\/ui\/paneFocus';/);
    expect(memory.match(/const paneFocusable = usePaneFocusable\(\);/g)).toHaveLength(2);
    expect(memory.match(/<ScrollView\s+[^>]*scrollEnabled=\{paneFocusable\}[^>]*contentContainerStyle=\{styles\.scroll\}>/g)).toHaveLength(4);

    const dictionary = read('src/study/DictionaryLibrary.tsx');
    expect(dictionary).toMatch(/import \{ usePaneFocusable \} from '\.\.\/ui\/paneFocus';/);
    expect(dictionary.match(/const paneFocusable = usePaneFocusable\(\);/g)).toHaveLength(4);
    expect(dictionary.match(/<ScrollView\b[^>]*scrollEnabled=\{paneFocusable\}[^>]*>/g)).toHaveLength(4);
  });
});

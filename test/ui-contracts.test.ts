import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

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
  'src/flow/BeforeYouRead.tsx', // each row is 48pt tall (minHeight 48), hitSlop 8
  'src/flow/DismissalZone.tsx',
  'src/flow/HeadnoteSheet.tsx', // Close sits at tokens.control.minTarget
  'src/flow/ScriptureZone.tsx',
  'src/flow/SealZone.tsx',
  'src/flow/SrbaiZone.tsx',
  'src/flow/StudyHint.tsx',
  'src/flow/WhatsNewCard.tsx',
  'src/knot/BackupSection.tsx',
  'src/knot/BookContents.tsx', // Back sits at tokens.control.minTarget
  'src/knot/ChapterStrip.tsx',
  'src/knot/ChapterViewer.tsx',
  'src/knot/CueEditor.tsx',
  'src/knot/DisclosureSection.tsx',
  'src/knot/HistoryModal.tsx',
  'src/knot/Knot.tsx',
  'src/knot/MemoryModal.tsx',
  'src/knot/MemoryStrip.tsx',
  'src/knot/PartnerSection.tsx',
  'src/knot/PassagePicker.tsx',
  'src/knot/TranslationSection.tsx',
  'src/onboarding/screens/AnchorScreen.tsx',
  'src/onboarding/screens/PlaceScreen.tsx',
  'src/onboarding/screens/SafekeepingScreen.tsx',
  // Translation copy/state/provider/key/fallback logic is untouched (parked
  // knot-translation-switch plan) — but its existing Pressables/TextInputs
  // are still in scope for target-size auditing, per the plan's own carve-out.
  'src/onboarding/screens/TranslationScreen.tsx',
  'src/study/DictionaryLibrary.tsx',
  'src/study/VerseContextSheet.tsx',
  'src/ui/BookPicker.tsx',
  'src/ui/Contents.tsx', // each row is 48pt tall (minHeight 48)
  'src/ui/HeadnoteEditor.tsx', // links and Delete at tokens.control.minTarget; the field is multi-line
  'src/ui/KeyGuide.tsx', // the signup link sits at tokens.control.minTarget
  'src/ui/LaunchWeave.tsx',
  'src/ui/OverviewLink.tsx', // each part link sits at tokens.control.minTarget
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

  function componentsThatRenderAModal(): Set<string> {
    const names = new Set<string>();
    for (const f of walk(SRC)) {
      const code = codeOf(f);
      if (!OPENS_A_MODAL.test(code)) continue;
      const match = code.match(/export function (\w+)/);
      if (match) names.add(match[1]);
    }
    return names;
  }

  it('sanity: at least one component rendering a <Modal> is discoverable, HistoryModal and ChapterViewer included', () => {
    // Guards the invariant below against silently matching nothing — a
    // regex that finds no modal-rendering components would make the next
    // test vacuously pass no matter what Knot.tsx does.
    const names = componentsThatRenderAModal();
    expect(names.has('HistoryModal')).toBe(true);
    expect(names.has('ChapterViewer')).toBe(true);
  });

  // docs/plans/knot-opener-icon — source-walking guards (no component renderer).
  it('the knot promotes nothing and its opener has no "Knot" word label', () => {
    const knot = codeOf(join(SRC, 'knot', 'Knot.tsx'));
    const more = codeOf(join(SRC, 'knot', 'MoreSection.tsx'));
    const promotion = /setPromoted|\bpromoted\s*(===|!==|=|:)/;
    expect(knot).not.toMatch(promotion);
    expect(more).not.toMatch(promotion);
    expect(knot).not.toMatch(/>\s*Knot\s*</);
    expect(codeOf(join(SRC, 'knot', 'KnotIcon.tsx'))).toMatch(/react-native-svg/);
  });

  it('backup state never drives the knot attention signals', () => {
    const knot = codeOf(join(SRC, 'knot', 'Knot.tsx'));
    const more = codeOf(join(SRC, 'knot', 'MoreSection.tsx'));
    expect(knot).not.toMatch(/snapshotAttentionNeeded|externalAttentionNeeded/);
    expect(more).not.toMatch(/snapshotAttentionNeeded|externalAttentionNeeded/);
  });

  it("the knot's modal contents sit in a GestureHandlerRootView (Android modals are a separate window; ResetSection's long-press needs it)", () => {
    const knot = codeOf(join(SRC, 'knot', 'Knot.tsx'));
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
  const flow = (name: string) => codeOf(join(SRC, 'flow', name));

  it('the memory library is exactly one Modal; its screens never open another', () => {
    expect(flow('../knot/MemoryModal.tsx').match(/<(Modal|Sheet)[\s>]/g)).toHaveLength(1);
  });

  it('PassagePicker is a screen inside the memory library, never its own Modal', () => {
    expect(flow('../knot/PassagePicker.tsx')).not.toMatch(/<(Modal|Sheet)\b/);
  });

  it('ProbeZone shows the whole span, never truncated', () => {
    expect(flow('ProbeZone.tsx')).not.toContain('numberOfLines');
  });

  it('RecallZone draws cloze cards with an accessible paragraph label and step bars', () => {
    const src = flow('RecallZone.tsx');
    expect(src).toContain("from '../memory/cloze'");
    expect(src).toContain('hintStyle');
    expect(src).toContain('Step ${step} of 4');
    expect(src).toContain('blank, starts with');
  });

  it('nothing in /src/memory uses Math.random (the hidden words are seeded)', () => {
    for (const f of walk(join(SRC, 'memory'))) {
      expect(codeOf(f), toRepoPath(f)).not.toContain('Math.random');
    }
  });
});

import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { bookName, verseReference } from '../text/canon';
import { useAppearance } from '../ui/Appearance';
import { ActionButton, IconButton, RuledRow } from '../ui/controls';
import { LINE_ICONS, LINE_STROKE, LineIcon, type LineIconName } from '../ui/LineIcon';
import { Page, PageHeader, focusOn } from '../ui/Page';
import { usePaneFocusable } from '../ui/paneFocus';
import { easing, useMotion } from '../ui/motion';
import { DOCKED_MAX, Sheet } from '../ui/Sheet';
import { sheetCover } from '../read/readingProgress';
import { tokens, type LightPalette } from '../ui/tokens';
import type { StudyProvider } from '.';
import { ArticleBody, DictionarySearch } from './DictionaryLibrary';
import { resourceTitle, studyReferenceLabel } from './labels';
import { ResourceText } from './ResourceText';
import { STUDY_ATTRIBUTION } from './provider';
import type { DictionaryArticle, StudyResource, VerseLookup } from './types';
import { labelRef, noteBody, ownVerse, passageLabel, type SheetNotes } from './verseNotes';

/** A note the reader kept on these verses, by its own id. */
export interface VerseNote {
  id: number;
  /** "4:6–7" */
  range: string;
  text: string;
}

interface Props {
  verse: VerseLookup | null;
  /** Every resource found for the verse or range (a Background row opens one by id). */
  resources: StudyResource[];
  /** The same, ordered for the sheet (src/study/verseNotes.ts). */
  studyNotes: SheetNotes;
  bookResources: StudyResource[];
  related: DictionaryArticle[];
  /** Opened from a term in the text: the sheet starts on that article, with the verse beneath it. */
  initialArticleId?: string | null;
  /** Looks up a linked article, for the sheet's own drill-down. */
  articleFor: (articleId: string) => DictionaryArticle | null;
  /** The dictionary, for "Look up a word". */
  study: StudyProvider;
  preview?: { start: number; end: number } | null;
  /** With no note on the verse: the next verse in the reading that has one. */
  nextNote?: VerseLookup | null;
  onOpenVerse?: (verse: VerseLookup) => void;
  /** The verse or selected range is bookmarked. */
  bookmarked: boolean;
  /** That exact range is already in Memory. */
  inMemory: boolean;
  notes: VerseNote[];
  /** The last action's outcome, with its undo when it has one. */
  status?: { text: string; undo?: () => void } | null;
  onClose: () => void;
  onSelectPassage: () => void;
  /** Add to Memory in one tap; the status line reports it, with Undo. */
  onAddToMemory: () => void;
  onToggleBookmark: () => void;
  /** Write a new note (null) or open one by id. */
  onWriteNote: (id: number | null) => void;
  /** The docked sheet's height as laid out, so the page can leave room for it. */
  onHeight?: (height: number) => void;
  /** True on the verse page (docked over the live page), false on a full page that blocks it. */
  onDocked?: (docked: boolean) => void;
  /** study-notes S02: low while the note follows the reading (248 tall, no actions, no arrows). */
  low?: boolean;
  /** "Raise the notes". */
  onRaise?: () => void;
  /** Previous (-1) or next (1) verse in the reading; omitted, no arrows. */
  onStep?: (direction: -1 | 1) => void;
  /** The verse is the reading's first or last: that arrow is disabled. */
  atFirst?: boolean;
  atLast?: boolean;
  /**
   * What brought the current verse: a tap moves focus to the title; an arrow keeps
   * focus on the arrow and says the new reference; following keeps focus and says nothing.
   */
  moved?: 'tap' | 'step' | 'follow';
}

/** study-notes Sizes: the low sheet's height (dp). */
export const LOW_HEIGHT = 248;

// interface-audit S12: one local drill-down stack. The verse is the root;
// a background article, the book's introduction, the dictionary search and an
// article each push a page. Back pops one; Close leaves.
//
// study-notes S01: the verse page is docked over the live page (no scrim, the
// page scrolls and takes taps behind it) with its note first; every other page
// fills the window and blocks it, in the same in-tree sheet and the same stack,
// so Back from any of them walks back to this verse.
type StudyPage =
  | { kind: 'verse' }
  | { kind: 'resource'; id: string }
  | { kind: 'book' }
  | { kind: 'search' }
  | { kind: 'article'; id: string };

/** The sheet's colours in the reading light (S11b): it rises over the reader, so it stands on the same page. */
function toneFor(p: LightPalette) {
  return {
    sheet: { backgroundColor: p.paper, borderColor: p.accent },
    handle: { backgroundColor: p.rule },
    rule: { borderColor: p.rule },
    ink: { color: p.ink },
    muted: { color: p.muted },
    accent: { color: p.accent },
    soft: { backgroundColor: p.soft },
  };
}

export function VerseContextSheet(props: Props) {
  const { palette, resolved } = useAppearance();
  const t = useMemo(() => toneFor(palette), [palette]);
  const titleRef = useRef<Text>(null);
  const { verse, resources, studyNotes, bookResources, related, preview, initialArticleId, notes, status } = props;
  const rootPages = (): StudyPage[] => (initialArticleId ? [{ kind: 'verse' }, { kind: 'article', id: initialArticleId }] : [{ kind: 'verse' }]);
  const [stack, setStack] = useState<StudyPage[]>(rootPages);
  const [query, setQuery] = useState('');
  const verseKey = verse ? `${verse.book}.${verse.chapter}.${verse.verse}` : '';
  // A new verse, or a new term tapped in the text, starts a new stack.
  useEffect(() => {
    setStack(rootPages());
    setQuery('');
  }, [verse?.book, verse?.chapter, verse?.verse, initialArticleId]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = stack[stack.length - 1] ?? { kind: 'verse' };
  const push = (next: StudyPage) => setStack((s) => [...s, next]);
  const pop = () => {
    if (stack.length <= 1) return;
    if (stack.length === 2 && stack[0]?.kind === 'verse') props.onDocked?.(true);
    setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  };
  const back = () => (stack.length > 1 ? pop() : props.onClose());
  const onSheet = page.kind === 'verse';

  // The owner hears whether the page behind is live (docked) or blocked (a full page).
  const onDocked = props.onDocked;
  useEffect(() => {
    if (verse) onDocked?.(onSheet);
  }, [onSheet, verseKey, onDocked]); // eslint-disable-line react-hooks/exhaustive-deps

  // memory-one-tap: each new status is announced once. No live region (it
  // would speak it twice) and no focus move.
  useEffect(() => {
    if (status) AccessibilityInfo.announceForAccessibility(status.text);
  }, [status]);

  // A tap on another verse behind the open sheet moves screen-reader focus to the new title.
  // The first opening is the sheet's own (initialFocusRef).
  const shownKey = useRef<string | null>(null);
  useEffect(() => {
    if (!verseKey) {
      shownKey.current = null;
      return;
    }
    const first = shownKey.current === null;
    shownKey.current = verseKey;
    if (first || props.moved === 'follow') return;
    if (props.moved === 'step') {
      AccessibilityInfo.announceForAccessibility(reference);
      return;
    }
    const frame = requestAnimationFrame(() => focusOn(titleRef));
    return () => cancelAnimationFrame(frame);
  }, [verseKey]);

  // "Psalm 23:2": one chapter names a psalm in the singular (text/canon).
  const reference = verse ? verseReference(verse.book, verse.chapter, preview ? preview.start : verse.verse, preview ? preview.end : verse.verse) : '';
  const what = preview ? 'these verses' : 'this verse';
  const targets = useMemo<VerseLookup[]>(() => {
    if (!verse) return [];
    if (!preview) return [verse];
    const out: VerseLookup[] = [];
    for (let n = preview.start; n <= preview.end; n++) out.push({ book: verse.book, chapter: verse.chapter, verse: n });
    return out;
  }, [verse, preview]);
  const openArticle = (id: string) => push({ kind: 'article', id });

  const titleOf = (p: StudyPage): string => {
    switch (p.kind) {
      case 'verse':
        return reference;
      case 'resource':
        return 'Background';
      case 'book':
        return verse ? `About ${bookName(verse.book)}` : 'About this book';
      case 'search':
      case 'article':
        return 'Bible dictionary';
    }
  };
  const backTo = (p: StudyPage): string => (p.kind === 'article' ? (props.articleFor(p.id)?.title ?? 'Bible dictionary') : titleOf(p));

  const attribution = <Text style={[styles.attribution, t.muted]}>{STUDY_ATTRIBUTION}</Text>;

  // A note under its kicker: "This verse", "Verse 10", "This passage · 4:4–6".
  const passageKicker = (r: StudyResource) => {
    const ref = labelRef(r, targets);
    return ref ? `This passage · ${passageLabel(ref)}` : 'This passage';
  };
  const ownKicker = (r: StudyResource) => {
    if (!preview) return 'This verse';
    const at = ownVerse(r, targets);
    return at ? `Verse ${at.verse}` : 'This verse';
  };
  const noteBlock = (r: StudyResource, kicker: string) => (
    <View key={r.id} style={styles.noteBlock}>
      <Text style={[styles.section, t.muted]}>{kicker}</Text>
      {r.versificationNote ? <Text style={[styles.muted, t.muted]}>{r.versificationNote}</Text> : null}
      <ResourceText content={noteBody(r)} onOpenArticle={openArticle} palette={palette} />
    </View>
  );
  const leadIsOwn = studyNotes.own.length > 0;

  // ── the verse: docked over the live page ──────────────────────────────────
  const versePage = () => (
    <>
      {status ? (
        <View style={[styles.statusRow, t.soft]}>
          <Text style={[styles.muted, t.ink, styles.grow]}>{status.text}</Text>
          {status.undo ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Undo" style={[styles.control, styles.undo]} onPress={status.undo}>
              <Text style={[styles.controlText, t.accent]}>Undo</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {studyNotes.lead.length ? (
        <View style={styles.notes}>{studyNotes.lead.map((r) => noteBlock(r, leadIsOwn ? ownKicker(r) : passageKicker(r)))}</View>
      ) : (
        <View style={styles.notes}>
          <Text style={[styles.body, t.muted]}>No study note covers {what}.</Text>
          {props.nextNote && props.onOpenVerse ? (
            <ActionButton
              label={`Next note: verse ${props.nextNote.verse}`}
              variant="secondary"
              onPress={() => props.nextNote && props.onOpenVerse?.(props.nextNote)}
            />
          ) : null}
        </View>
      )}
      {studyNotes.background.length ? (
        <View style={[styles.ruledTop, t.rule]}>
          {studyNotes.background.map((r) => (
            <RuledRow
              key={r.id}
              icon="info"
              title={`Background: ${r.title}`}
              detail={r.refs[0] ? `Article on ${studyReferenceLabel(r.refs[0])}` : undefined}
              accessibilityLabel={`Open background article: ${r.title}`}
              onPress={() => push({ kind: 'resource', id: r.id })}
            />
          ))}
        </View>
      ) : null}
      {studyNotes.passage.length ? <View style={styles.notes}>{studyNotes.passage.map((r) => noteBlock(r, passageKicker(r)))}</View> : null}
      {notes.length ? <Text style={[styles.section, t.muted]}>Your notes</Text> : null}
      {notes.map((note) => (
        <Pressable
          key={note.id}
          accessibilityRole="button"
          accessibilityLabel={`Edit your note on ${note.range}`}
          style={[styles.note, t.rule]}
          onPress={() => props.onWriteNote(note.id)}
        >
          <Text style={[styles.kicker, t.accent]}>{note.range}</Text>
          <Text style={[styles.muted, t.ink]}>{note.text}</Text>
        </Pressable>
      ))}
      <View>
        {related.map((article) => (
          <RuledRow
            key={article.id}
            icon="search"
            title={article.title}
            detail="Bible dictionary"
            accessibilityLabel={`Open dictionary article ${article.title}`}
            onPress={() => openArticle(article.id)}
          />
        ))}
        <RuledRow icon="search" title="Look up a word" onPress={() => push({ kind: 'search' })} />
        <RuledRow
          icon="library"
          title={verse ? `About ${bookName(verse.book)}` : 'About this book'}
          detail="Introductions from the Tyndale study notes"
          accessibilityLabel="Open the book introduction"
          onPress={() => push({ kind: 'book' })}
          style={styles.lastRow}
        />
      </View>
      {attribution}
    </>
  );

  // ── the full pages ────────────────────────────────────────────────────────
  const resourceBlock = (resource: StudyResource) => (
    <View key={resource.id} style={styles.block}>
      <Text accessibilityRole="header" style={[styles.display, t.ink]}>
        {resourceTitle(resource)}
      </Text>
      {resource.versificationNote ? <Text style={[styles.muted, t.muted]}>{resource.versificationNote}</Text> : null}
      <ResourceText content={noteBody(resource)} onOpenArticle={openArticle} palette={palette} />
    </View>
  );

  const fullPage = () => {
    if (page.kind === 'article') return <ArticleBody article={props.articleFor(page.id)} onOpenArticle={openArticle} attribution={STUDY_ATTRIBUTION} />;
    if (page.kind === 'resource') {
      const resource = resources.find((r) => r.id === page.id);
      return (
        <>
          {resource ? resourceBlock(resource) : <Text style={[styles.muted, t.muted]}>This study note isn&apos;t linked here.</Text>}
          {attribution}
        </>
      );
    }
    // The book's introduction.
    return (
      <>
        {bookResources.length ? bookResources.map(resourceBlock) : <Text style={[styles.muted, t.muted]}>No book introduction is available.</Text>}
        {attribution}
      </>
    );
  };

  const previous = stack.length > 1 ? stack[stack.length - 2] : null;
  const header = (
    <PageHeader
      tone="reader"
      backAccent
      title={titleOf(page)}
      titleRef={onSheet ? undefined : titleRef}
      onBack={pop}
      backLabel={previous ? `Back to ${backTo(previous)}` : 'Back'}
      right={
        page.kind === 'search' ? undefined : (
          <IconButton accessibilityLabel="Look up a word" onPress={() => push({ kind: 'search' })}>
            <LineIcon name="search" color={palette.ink} />
          </IconButton>
        )
      }
    />
  );

  // ── study-notes S02: low and raised ───────────────────────────────────────
  // The sheet's cap animates between its raised height (up to 60% of the window)
  // and LOW_HEIGHT through useMotion (none under reduce motion). It reports what it
  // covers at rest in each state, and its raised height while it moves either way
  // (sheetCover), so the page never counts an end the sheet still hides.
  const motion = useMotion();
  const { height: windowHeight } = useWindowDimensions();
  const ceiling = windowHeight * DOCKED_MAX;
  const low = !!props.low && !preview && verse !== null;
  const cap = useSharedValue(ceiling);
  const capStyle = useAnimatedStyle(() => ({ maxHeight: cap.value }));
  const sizes = useRef({ head: 0, content: 0, actions: 0, laidOut: 0, raised: 0, moving: false, reported: -1 });
  const onHeight = props.onHeight;
  const report = () => {
    const m = sizes.current;
    const h = sheetCover({ laidOut: m.laidOut, raised: m.raised, moving: m.moving });
    if (h === m.reported) return;
    m.reported = h;
    onHeight?.(h);
  };
  const reportRef = useRef(report);
  reportRef.current = report;
  const settled = (lowNow: boolean) => {
    sizes.current.moving = false;
    if (!lowNow) cap.value = ceiling;
    reportRef.current();
  };
  const lowSeen = useRef(false);
  useEffect(() => {
    const m = sizes.current;
    if (!lowSeen.current && !low) {
      cap.value = ceiling; // raised at rest: the content decides, up to the ceiling
      return;
    }
    lowSeen.current = true;
    const from = low ? m.laidOut || ceiling : Math.min(LOW_HEIGHT, m.laidOut || LOW_HEIGHT);
    // Raised: the head, the note and the action row as last measured.
    const raisedTo = Math.min(ceiling, m.head + m.content + m.actions) || ceiling;
    m.raised = low ? Math.max(m.laidOut, m.raised) : raisedTo;
    const ms = motion.ms(low ? 'sheetOutMs' : 'sheetInMs');
    if (ms === 0 || verse === null) {
      m.moving = false;
      cap.value = low ? LOW_HEIGHT : ceiling;
      report();
      return;
    }
    m.moving = true;
    report();
    cap.value = from;
    cap.value = withTiming(low ? LOW_HEIGHT : raisedTo, { duration: ms, easing: easing('inOutCubic') }, (finished) => {
      if (finished) runOnJS(settled)(low);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [low]);
  useEffect(() => {
    if (!low && !sizes.current.moving) cap.value = ceiling;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ceiling]);
  const onSheetLayout = (h: number) => {
    const m = sizes.current;
    m.laidOut = h;
    if (m.moving) return; // reported as raised until it settles
    if (!low) m.raised = h;
    report();
  };
  // Closed: the next opening reports afresh.
  useEffect(() => {
    if (verse === null) sizes.current.reported = -1;
  }, [verse]);

  const steps = !preview && props.onStep;
  const headButtons = low ? (
    <IconButton accessibilityLabel="Raise the notes" onPress={() => props.onRaise?.()}>
      <View style={styles.up}>
        <LineIcon name="down" color={palette.ink} />
      </View>
    </IconButton>
  ) : steps ? (
    <>
      <IconButton accessibilityLabel="Previous verse" disabled={!!props.atFirst} onPress={() => props.onStep?.(-1)}>
        <LineIcon name="back" color={palette.ink} />
      </IconButton>
      <IconButton accessibilityLabel="Next verse" disabled={!!props.atLast} onPress={() => props.onStep?.(1)}>
        <LineIcon name="next" color={palette.ink} />
      </IconButton>
    </>
  ) : null;

  return (
    <Sheet
      inTree
      docked={onSheet}
      visible={verse !== null}
      onRequestClose={back}
      initialFocusRef={titleRef}
      statusBar={resolved === 'night' ? 'light' : 'dark'}
    >
      {onSheet ? (
        <Animated.View
          style={[styles.sheet, t.sheet, capStyle]}
          onLayout={(e) => onSheetLayout(e.nativeEvent.layout.height)}
        >
          <View onLayout={(e) => (sizes.current.head = e.nativeEvent.layout.height)}>
          <View style={[styles.handle, t.handle]} importantForAccessibility="no" accessibilityElementsHidden />
          <View style={styles.head}>
            <Text ref={titleRef} accessibilityRole="header" style={[styles.title, t.ink, styles.grow]}>
              {reference}
            </Text>
            {headButtons}
            <IconButton accessibilityLabel="Close study context" onPress={props.onClose}>
              <LineIcon name="close" color={palette.ink} />
            </IconButton>
          </View>
          </View>
          <ScrollView
            key={`${verseKey}|${stack.length}`}
            style={styles.scroller}
            contentContainerStyle={styles.content}
            onContentSizeChange={(_, h) => (sizes.current.content = h)}
          >
            {versePage()}
          </ScrollView>
          {low ? null : (
          <ActionRow
            onLayout={(h) => (sizes.current.actions = h)}
            palette={palette}
            what={what}
            range={!!preview}
            inMemory={props.inMemory}
            bookmarked={props.bookmarked}
            onAddToMemory={props.onAddToMemory}
            onSelectPassage={props.onSelectPassage}
            onWriteNote={() => props.onWriteNote(null)}
            onToggleBookmark={props.onToggleBookmark}
          />
          )}
        </Animated.View>
      ) : (
        <View style={styles.fill}>
          {page.kind === 'search' ? (
            <Page tone="reader" header={header} scroll={false}>
              <DictionarySearch study={props.study} query={query} onQueryChange={setQuery} onOpenArticle={openArticle} />
            </Page>
          ) : (
            <Page key={stack.length} tone="reader" header={header} contentStyle={styles.page}>
              {fullPage()}
            </Page>
          )}
        </View>
      )}
    </Sheet>
  );
}

interface ActionRowProps {
  palette: LightPalette;
  what: string;
  /** A selected range: no Passage action. */
  range: boolean;
  inMemory: boolean;
  bookmarked: boolean;
  onAddToMemory: () => void;
  onSelectPassage: () => void;
  onWriteNote: () => void;
  onToggleBookmark: () => void;
  onLayout?: (height: number) => void;
}

/**
 * The sheet's fixed actions (plates A01, A07, A09, A12). Its own component, so the
 * bottom inset it reads is the sheet layer's (the screen's), never the pane's.
 */
function ActionRow({ palette, what, range, inMemory, bookmarked, onAddToMemory, onSelectPassage, onWriteNote, onToggleBookmark, onLayout }: ActionRowProps) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  // Large text: two by two, so no label is cut.
  const cell = fontScale >= 1.3 ? styles.half : styles.quarter;
  return (
    <View
      style={[styles.actions, { borderTopColor: palette.rule, paddingBottom: Math.max(insets.bottom, 8) }]}
      onLayout={(e) => onLayout?.(e.nativeEvent.layout.height)}
    >
      <SheetAction
        palette={palette}
        style={cell}
        icon="memory"
        label={inMemory ? 'In Memory' : 'Memorise'}
        accessibilityLabel={inMemory ? `${what === 'this verse' ? 'This verse is' : 'These verses are'} in Memory` : `Add ${what} to Memory`}
        disabled={inMemory}
        onPress={onAddToMemory}
      />
      {range ? null : (
        <SheetAction palette={palette} style={cell} icon="range" label="Passage" accessibilityLabel="Select a passage range" onPress={onSelectPassage} />
      )}
      <SheetAction palette={palette} style={cell} icon="pen" label="Write" accessibilityLabel={`Write a note on ${what}`} onPress={onWriteNote} />
      <SheetAction
        palette={palette}
        style={cell}
        icon="save"
        filled={bookmarked}
        label={bookmarked ? 'Bookmarked' : 'Bookmark'}
        accessibilityLabel={bookmarked ? `Remove the bookmark on ${what}` : `Bookmark ${what}`}
        selected={bookmarked}
        onPress={onToggleBookmark}
      />
    </View>
  );
}

interface SheetActionProps {
  palette: LightPalette;
  style: object;
  icon: LineIconName;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  filled?: boolean;
}

/** One action: an icon over its word, at least 48 tall. */
function SheetAction({ palette, style, icon, label, accessibilityLabel, onPress, disabled = false, selected, filled = false }: SheetActionProps) {
  const focusable = usePaneFocusable();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected === undefined ? { disabled } : { disabled, selected }}
      disabled={disabled}
      focusable={focusable}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        style,
        pressed && !disabled ? { backgroundColor: palette.soft } : null,
        disabled ? styles.dimmed : null,
        focused ? [styles.focused, { outlineColor: palette.focus }] : null,
      ]}
    >
      {filled ? (
        <Svg width={24} height={24} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Path d={LINE_ICONS[icon]} fill={palette.accent} stroke={palette.accent} strokeWidth={LINE_STROKE} strokeLinejoin="round" />
        </Svg>
      ) : (
        <LineIcon name={icon} size={24} color={palette.accent} />
      )}
      <Text style={[styles.actionLabel, { color: palette.ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The mockup's sheet: a small radius under a weft-blue top edge, and a grab handle.
  sheet: {
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderTopWidth: 3,
    flexShrink: 1,
  },
  scroller: { flexShrink: 1 },
  handle: { alignSelf: 'center', width: 38, height: 3, borderRadius: 2, marginTop: 10 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 24,
    paddingRight: 14,
    paddingTop: 6,
  },
  grow: { flex: 1 },
  // "Raise the notes": the down chevron turned up (plate B01).
  up: { transform: [{ rotate: '180deg' }] },
  // "John 4:9": Newsreader at its display size, as the mockup's sheet title (32/38).
  title: { fontFamily: tokens.font.scriptureDisplay, fontSize: 32, lineHeight: 38, fontWeight: '500', letterSpacing: -1 },
  // The page title on a background article and the introduction.
  display: { fontFamily: tokens.font.scriptureDisplay, fontSize: 40, lineHeight: 44, fontWeight: '500', letterSpacing: -1.2 },
  control: { minHeight: tokens.control.minTarget, minWidth: tokens.control.minTarget, justifyContent: 'center', alignItems: 'center' },
  controlText: { fontFamily: tokens.font.display, fontWeight: '700' },
  content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 20, gap: 16 },
  page: { paddingTop: 12, paddingBottom: 32, gap: 18 },
  notes: { gap: 18 },
  noteBlock: { gap: 8 },
  ruledTop: { borderTopWidth: 1 },
  lastRow: { borderBottomWidth: 0 },
  block: { gap: 16 },
  note: { minHeight: 48, justifyContent: 'center', gap: 4, borderTopWidth: 1, paddingTop: 10 },
  section: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginTop: 6,
  },
  body: { fontFamily: tokens.font.display, fontSize: 16, lineHeight: 24 },
  muted: { fontFamily: tokens.font.display, fontSize: 14, lineHeight: 20 },
  kicker: { fontFamily: tokens.font.mono, fontSize: 10, textTransform: 'uppercase' },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 12,
    paddingLeft: 12,
    // Holds its height when Undo goes, so the sheet does not shift.
    minHeight: tokens.control.minTarget,
  },
  undo: { paddingHorizontal: 12 },
  attribution: { fontFamily: tokens.font.mono, fontSize: 10, lineHeight: 16, marginTop: 12 },
  // The fixed action row under the note, ruled off from it.
  actions: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, paddingTop: 6, paddingHorizontal: 8 },
  action: { minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 6, borderRadius: tokens.radius.control },
  quarter: { flexGrow: 1, flexBasis: '25%' },
  half: { flexGrow: 1, flexBasis: '50%' },
  actionLabel: { fontFamily: tokens.font.display, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  dimmed: { opacity: 0.45 },
  focused: { outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 },
});

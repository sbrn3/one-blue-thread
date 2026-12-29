import { memo, type MutableRefObject, type ReactNode, type RefObject, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, FlatList, InteractionManager, Keyboard, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ViewToken } from 'react-native';
import type { DraftGuard } from '../read/HeadnoteSheet';
import { BookReadings } from './BookContents';
import { ChapterPage, type ChapterReference } from './ChapterViewer';
import { MakeReadingAction } from './MakeReadingAction';
import { ReadingHistory } from './ReadingHistory';
import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import type { Memory } from '../memory/memory';
import type { Frame, SectionRequest } from '../state/navigation';
import { readWeaveStream } from '../log/tapestry';
import { logErrorQuietly } from '../errors';
import { runSteps, type StepScheduler } from '../tapestry/steps';
import { drawnPieces, loadCollection, pieceDetailSteps, pieceLabel, pieceRowLayouts, PIECE_TEXT_TOP, PIECE_TITLE_LINE, zoomLayout, ZOOM_BAND_GAP, ZOOM_CAPTION_LINE, ZOOM_VERSE_LINE, type Collection, type CollectionPiece, type PieceDetail } from '../tapestry/collection';
import { gapFacts, type Canon } from '../tapestry/history';
import { replayControl, type ReplayStatus } from '../tapestry/replay';
import type { SceneRepair } from '../tapestry/scene';
import { useAppearance } from '../ui/Appearance';
import { TapestryPieceThumbnail } from '../ui/art/PieceThumbnail';
import { Tapestry, skiaAvailable } from '../ui/art/Tapestry';
import { useMotion } from '../ui/motion';
import { MovingRule, PressThread, SlideLayer, SlideMoving, SlideSection, StackSlide, usePageSlide } from '../ui/PageSlide';
import { ruleTarget, type Span } from '../ui/pageMotion';
import type { StudyProvider } from '../study';
import { BookIntroductions, DictionaryArticle, DictionarySearch, StudySources } from '../study/DictionaryLibrary';
import { API_BIBLE_CACHE_MAX_AGE_MS, bundledChapterCount, bundledPassage, bundledVerseIds, listValidCachedChapters, UNLABELLED_SOURCE } from '../text';
import { bookName } from '../text/canon';
import type { TextProvider } from '../text/provider';
import { BookCloth, BookCover } from '../ui/art/Binding';
import { ActionButton, IconButton, LabelledField, RuledRow } from '../ui/controls';
import { FeedbackState } from '../ui/FeedbackState';
import { LineIcon } from '../ui/LineIcon';
import { focusOn, Page, PageHeader, usePageGround } from '../ui/Page';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  layer: { backgroundColor: p.paper },
  pageTitle: { color: p.ink },
  icon: p.ink,
  attentionDot: { backgroundColor: p.mark },
  tabs: { borderBottomColor: p.rule },
  tabLabel: { color: p.muted },
  tabSelected: { color: p.accent },
  underlineSelected: { backgroundColor: p.accent },
  bookName: { color: p.ink },
  bookMeta: { color: p.muted },
  chaptersHeading: { color: p.ink },
  section: { color: p.muted },
  cell: { borderColor: p.edge },
  cellCurrent: { borderColor: p.accent, backgroundColor: p.accent },
  cellText: { color: p.ink },
  cellTextCurrent: { color: p.onAccent },
  offlineCount: { color: p.muted },
  cachedDot: { backgroundColor: p.accent },
  cachedDotCurrent: { backgroundColor: p.onAccent },
}));
import { BookShelf, type ShelfBook } from './BookShelf';
import { listEntries, type EntryCursor, type EntryKind, type LibraryEntry } from './entries';
import {
  chapterFrameId,
  chapterIntent,
  entryLabel,
  findEntries,
  findReferences,
  finishedBooks,
  historyEntry,
  orderBooks,
  parseChapterFrame,
  recentBooks,
  referenceLabel,
  resumeChapter,
  type Place,
} from './search';

// interface-audit S13 — the Library (mockup `library`, `book`, `searchPage`,
// `findResults`). Books, Headnotes and Saved under a blue underline, with
// search and the layout as icon actions. Every Library page is a frame in the
// Library's one stack (src/state/navigation.ts): a book, search, reading
// history, a chapter, the dictionary and its articles, a book's introductions
// and the study sources. Frames below the top stay mounted under it, so a
// return finds each one as it was left: its scroll, its search and its
// loaded pages. The Library follows the reading light (edition-fidelity F6),
// and opening the saved anchor always goes to Read: a chapter opened here only browses.

const LAYOUT_KEY = 'library_layout';
// page-transitions S02: the sections slide in their own order, the direction of travel along the row.
const SECTION_KEYS = ['0', '1', '2', '3'] as const;
// A reading's own page can hold its headnote editor: it never leaves as an image (exec S02 inert exit rule).
const leavesAsImage = (frame: Frame) => !(frame.key === 'chapter' && parseChapterFrame(frame.id ?? '')?.mode === 'history');
// tapestry-art S13: Tapestries is the fourth section (plate screen-library), never a fifth tab.
const TABS = ['Books', 'Headnotes', 'Saved', 'Tapestries'] as const;
type TabIndex = 0 | 1 | 2 | 3;
const TAPESTRIES: TabIndex = 3;

export interface LibraryProps {
  db: SqlDb;
  text: TextProvider;
  study: StudyProvider;
  /** study-notes S05: verse sheet Memory, logical day and unsaved-note guard for chapter pages. */
  memory: Memory;
  day: string;
  draftGuard: DraftGuard;
  /** The Library's stack, root first. */
  stack: readonly Frame[];
  /** The Library is the tab on screen: the shelf re-reads its order. */
  active: boolean;
  /** S13: a one-shot request (from the journal) to show the Tapestries section; null when none is pending. */
  section?: SectionRequest | null;
  /** The reader's saved anchor on Read, or null before a reading exists. */
  place: Place | null;
  /** Moves after every committed headnote, note or bookmark (useHeadnoteEpoch). */
  refreshKey: number;
  onPush: (frame: Frame) => void;
  onReplace: (frame: Frame) => void;
  onBack: () => void;
  /** Opens the saved anchor on Read. */
  onResume: () => void;
  /** change-book S01: the Library's shelf, its stack back at the root (from the current book's "Read another book"). */
  onShelf: () => void;
  /** change-book: moves on each shelf request (EditionRoot openShelf); the sub-tab returns to Books. */
  shelfSignal?: number;
  /** Records the row the top page was left at, restored on return. */
  onAnchor: (anchor: string) => void;
  /** Opens the Settings modal (edition-fidelity F7). */
  onOpenSettings?: () => void;
  /** Support needs attention (lights the Settings gear dot). */
  settingsAttention?: boolean;
  /** The top page's title, for focus after a route change. */
  titleRef: RefObject<Text | null>;
  /** Set by the top page to step out of its own inner screen (a chapter's editor); false when there is none. */
  backRef: MutableRefObject<(() => boolean) | null>;
}

export function Library(props: LibraryProps) {
  const { db, stack } = props;
  const t = readerTone(useReaderPalette());
  // In-session state the pages keep across visits: the tab, the search
  // queries and the shelf layout (persisted, covers by default).
  const [tab, setTab] = useState<TabIndex>(0);
  const [query, setQuery] = useState('');
  const [dictQuery, setDictQuery] = useState('');
  const [layout, setLayoutState] = useState<'covers' | 'list'>(() => (meta.get(db, LAYOUT_KEY) === 'list' ? 'list' : 'covers'));
  // S13: the journal's My tapestries lands here once per request; a stale one never does (EditionRoot drops it).
  const sectionSeen = useRef<string | null>(null);
  const sectionKey = props.section ? `${props.section.generation}:${props.section.seq}` : null;
  // An enlarged piece from the journal returns to Read on Back (navigation.ts Frame.from), so the section the reader left stays chosen under it.
  const sectionPiece = props.section?.piece ?? null;
  useEffect(() => {
    if (!sectionKey || sectionSeen.current === sectionKey) return;
    sectionSeen.current = sectionKey;
    if (sectionPiece === null) setTab(TAPESTRIES);
  }, [sectionKey, sectionPiece]);
  // change-book: Settings › Change book and "Read another book" both land on the Books shelf,
  // whichever sub-tab was left open. The value at mount is already Books (tab starts at 0).
  // page-transitions S03 device fix 4: applied while rendering, so Books is
  // chosen in the same commit as the tab change that shows the Library (an
  // effect made it one commit later: the tab slide carried a blank Library
  // with the rule still under the old section).
  const [shelfSeen, setShelfSeen] = useState(props.shelfSignal ?? 0);
  if ((props.shelfSignal ?? 0) !== shelfSeen) {
    setShelfSeen(props.shelfSignal ?? 0);
    setTab(0);
  }
  // My tapestries is read on each visit and shared by the list and an enlarged piece.
  const wantsTapestries = tab === TAPESTRIES || stack.some((f) => f.key === 'tapestry');
  const tapestries = useTapestries(db, props.active && wantsTapestries);
  const [notice, setNotice] = useState<string | null>(null);
  const toggleLayout = useCallback(() => {
    setLayoutState((l) => {
      const next = l === 'covers' ? 'list' : 'covers';
      meta.set(db, LAYOUT_KEY, next);
      return next;
    });
  }, [db]);
  const wasActive = useRef(props.active);
  useEffect(() => {
    if (wasActive.current && !props.active) Keyboard.dismiss();
    wasActive.current = props.active;
  }, [props.active]);

  return (
    // page-transitions S02: the stack slides (StackSlide): only the top page owns touch and speech.
    <StackSlide frames={stack} active={props.active} exitable={leavesAsImage} pageStyle={[styles.layer, t?.layer]}>
      {(frame, i, top) => (
            <LibraryPage
              {...props}
              frame={frame}
              top={top}
              tab={tab}
              setTab={setTab}
              query={query}
              setQuery={setQuery}
              dictQuery={dictQuery}
              setDictQuery={setDictQuery}
              layout={layout}
              toggleLayout={toggleLayout}
              tapestries={tapestries}
              notice={notice}
              setNotice={setNotice}
            />
      )}
    </StackSlide>
  );
}

interface PageProps extends LibraryProps {
  frame: Frame;
  top: boolean;
  tab: TabIndex;
  setTab: (tab: TabIndex) => void;
  query: string;
  setQuery: (q: string) => void;
  dictQuery: string;
  setDictQuery: (q: string) => void;
  layout: 'covers' | 'list';
  toggleLayout: () => void;
  tapestries: TapestriesState;
  /** S13: an accessible status over My tapestries (an enlarged piece that has gone). */
  notice: string | null;
  setNotice: (n: string | null) => void;
}

function LibraryPage(p: PageProps) {
  const t = readerTone(useReaderPalette());
  const { frame, top, titleRef } = p;
  const titled = top ? titleRef : undefined;
  const header = (title: string, right?: ReactNode) => <PageHeader title={title} onBack={p.onBack} titleRef={titled} right={right} />;
  const openChapter = (target: Place & { verse?: number | null }, replace = false) => {
    Keyboard.dismiss();
    const intent = chapterIntent(target, p.place);
    if (intent.kind === 'resume') return p.onResume();
    const f: Frame = { key: 'chapter', id: chapterFrameId({ mode: 'browse', book: intent.book, chapter: intent.chapter, verse: intent.verse }) };
    if (replace) p.onReplace(f);
    else p.onPush(f);
  };
  const openArticle = (id: string) => p.onPush({ key: 'article', id });

  switch (frame.key) {
    case 'book':
      return frame.id ? (
        <Page header={header(bookName(frame.id))}>
          <BookPage {...p} book={frame.id} openChapter={openChapter} />
        </Page>
      ) : null;
    case 'chapter':
      return (
        <Page header={header(chapterTitle(frame.id ?? ''))} scroll={false} contentStyle={styles.flush}>
          <ChapterFramePage {...p} id={frame.id ?? ''} openChapter={openChapter} openArticle={openArticle} />
        </Page>
      );
    case 'search':
      return (
        <Page header={header('Search library')}>
          <SearchPage {...p} openChapter={openChapter} />
        </Page>
      );
    case 'history':
      return (
        <Page header={header('Reading history')} scroll={false}>
          <ReadingHistory
            db={p.db}
            active
            onOpenEntry={(e) => p.onPush({ key: 'chapter', id: chapterFrameId({ mode: 'history', localDate: e.local_date }) })}
            onOpenBook={(book) => p.onPush({ key: 'book', id: book })}
          />
        </Page>
      );
    case 'dictionary':
      return (
        <Page header={header('Bible dictionary')} scroll={false}>
          <DictionarySearch
            study={p.study}
            query={p.dictQuery}
            onQueryChange={p.setDictQuery}
            onOpenArticle={openArticle}
            onSources={() => p.onPush({ key: 'sources' })}
          />
        </Page>
      );
    case 'article':
      return (
        <Page
          header={header(
            'Bible dictionary',
            <IconButton accessibilityLabel="Search the dictionary" onPress={() => p.onPush({ key: 'dictionary' })}>
              <LineIcon name="search" color={t?.icon ?? tokens.color.ink} />
            </IconButton>,
          )}
          scroll={false}
        >
          <DictionaryArticle study={p.study} id={frame.id ?? ''} onOpenArticle={openArticle} />
        </Page>
      );
    case 'intro':
      return (
        <Page header={header(`About ${bookName(frame.id ?? '')}`)} scroll={false}>
          <BookIntroductions study={p.study} book={frame.id ?? ''} />
        </Page>
      );
    case 'tapestry':
      return <TapestryPage {...p} id={frame.id ?? ''} />;
    case 'sources':
      return (
        <Page header={header('Sources and licence')} scroll={false}>
          <StudySources />
        </Page>
      );
    default:
      return <LibraryHome {...p} />;
  }
}

/** A chapter page's bar: the book browsed, or the reading it came from. */
function chapterTitle(id: string): string {
  const f = parseChapterFrame(id);
  return !f ? 'Library' : f.mode === 'history' ? 'Your reading' : bookName(f.book);
}

// ── The Library's home: Books, Headnotes and Saved ───────────────────────

function LibraryHome(p: PageProps) {
  const t = readerTone(useReaderPalette());
  const { db, tab, setTab, top, titleRef } = p;
  // Lists mount on their first visit and then stay, each keeping its own offset.
  const [seen, setSeen] = useState<Record<TabIndex, boolean>>({ 0: true, 1: false, 2: false, 3: false });
  const select = (t: TabIndex) => {
    setSeen((s) => (s[t] ? s : { ...s, [t]: true }));
    setTab(t);
  };
  useEffect(() => {
    if (!seen[tab]) setSeen((s) => ({ ...s, [tab]: true }));
  }, [tab, seen]);
  // page-transitions S02: a section change slides the lists below the row, in its direction,
  // only while this page is the Library's top and on screen; under an outer slide it lands.
  const blocked = useContext(SlideMoving);
  // Just shown (S03 device fix 4): a section changed in the commit that shows
  // the Library lands under the tab slide, which starts after this layer's own effects.
  const wasActive = useRef(p.active);
  const still = !p.active || !wasActive.current || !top;
  // A section's first visit mounts in the commit that selects it (review L1), and its
  // slide then starts two frames later, after the native mount, as S01's first-visit tabs.
  const mountedSections = useRef<Set<number>>(new Set([tab]));
  const sections = usePageSlide(String(tab), SECTION_KEYS, !still, !mountedSections.current.has(tab), blocked);
  useLayoutEffect(() => {
    mountedSections.current.add(tab);
    wasActive.current = p.active;
  });
  const shows = (i: TabIndex) => seen[i] || tab === i;
  // The rule travels between the measured labels; the static selected line stays until they are measured.
  const [spans, setSpans] = useState<(Span | undefined)[]>([]);
  const measureTab = (i: number, span: Span) =>
    setSpans((s) => (s[i]?.x === span.x && s[i]?.width === span.width ? s : Object.assign([...s], { [i]: span })));
  const rule = ruleTarget(spans, tab);

  return (
    <Page scroll={false} contentStyle={styles.flush}>
      <View style={styles.homeHead}>
        <Text ref={top ? titleRef : undefined} style={[styles.pageTitle, t?.pageTitle]} accessibilityRole="header">
          Library
        </Text>
        <View style={styles.icons}>
          {/* Plates screen-library, proposal-*: Tapestries' head carries only Settings. */}
          {tab !== TAPESTRIES ? (
            <IconButton accessibilityLabel="Search library" onPress={() => p.onPush({ key: 'search' })}>
              <LineIcon name="search" color={t?.icon ?? tokens.color.ink} />
            </IconButton>
          ) : null}
          {tab === 0 ? (
            <IconButton accessibilityLabel={p.layout === 'covers' ? 'Show list' : 'Show covers'} onPress={p.toggleLayout}>
              <LineIcon name={p.layout === 'covers' ? 'list' : 'grid'} color={t?.icon ?? tokens.color.ink} />
            </IconButton>
          ) : null}
          {p.onOpenSettings ? (
            <IconButton
              accessibilityLabel={p.settingsAttention ? 'Open settings — needs attention' : 'Open settings'}
              onPress={() => p.onOpenSettings?.()}
            >
              <LineIcon name="gear" color={t?.icon ?? tokens.color.ink} />
              {p.settingsAttention ? <View style={[styles.attentionDot, t?.attentionDot]} /> : null}
            </IconButton>
          ) : null}
        </View>
      </View>
      <View style={[styles.tabs, t?.tabs]} accessibilityRole="tablist">
        {TABS.map((label, i) => {
          const selected = tab === i;
          return (
            <Pressable
              key={label}
              onPress={() => select(i as TabIndex)}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onLayout={(e) => measureTab(i, { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width })}
              style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
            >
              <Text style={[styles.tabLabel, t?.tabLabel, selected && [styles.tabSelected, t?.tabSelected]]}>{label}</Text>
              <View style={[styles.underline, selected && !rule && [styles.underlineSelected, t?.underlineSelected]]} />
            </Pressable>
          );
        })}
        <MovingRule slide={sections} spans={spans} selected={tab} color={t?.underlineSelected.backgroundColor ?? tokens.color.thread} />
      </View>
      <SlideLayer slide={sections} style={styles.fill} ribbon={false}>
        <SlideSection slide={sections} id="0" shown={tab === 0} style={styles.sectionPane}>
          <Shelf {...p} />
        </SlideSection>
        {shows(1) ? (
          <SlideSection slide={sections} id="1" shown={tab === 1} style={styles.sectionPane}>
            <EntryList
              db={db}
              kinds={['headnote', 'note']}
              refreshKey={p.refreshKey}
              empty="Write a headnote from a verse or a sealed reading."
              onOpen={(e) => openEntry(p, e)}
            />
          </SlideSection>
        ) : null}
        {shows(2) ? (
          <SlideSection slide={sections} id="2" shown={tab === 2} style={styles.sectionPane}>
            <EntryList
              db={db}
              kinds={['bookmark']}
              refreshKey={p.refreshKey}
              empty="Select a verse in Read and tap Save bookmark."
              onOpen={(e) => openEntry(p, e)}
            />
          </SlideSection>
        ) : null}
        {shows(TAPESTRIES) ? (
          <SlideSection slide={sections} id="3" shown={tab === TAPESTRIES} style={styles.sectionPane}>
            <TapestryList {...p} />
          </SlideSection>
        ) : null}
      </SlideLayer>
    </Page>
  );
}

/** A headnote opens the sealed day it came from; a note or bookmark browses its passage. */
function openEntry(p: PageProps, e: LibraryEntry) {
  Keyboard.dismiss();
  if (e.kind === 'headnote') {
    p.onPush({ key: 'chapter', id: chapterFrameId({ mode: 'history', localDate: e.id }) });
    return;
  }
  p.onPush({ key: 'chapter', id: chapterFrameId({ mode: 'browse', book: e.book, chapter: e.chapter, verse: e.verseStart }) });
}

function Shelf(p: PageProps) {
  const { db, place, refreshKey, active } = p;
  const books = useMemo<ShelfBook[]>(() => {
    const finished = finishedBooks(db);
    return orderBooks(place?.book ?? null, recentBooks(db)).map((id) => {
      const n = bundledChapterCount(id);
      return {
        id,
        name: bookName(id),
        detail: `${n} ${n === 1 ? 'chapter' : 'chapters'}`,
        finished: finished.has(id),
        resume: place && id === place.book ? referenceLabel(place) : undefined,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, place?.book, place?.chapter, refreshKey, active]);
  return (
    <View style={[styles.fill, styles.gutter]}>
      <BookShelf
        books={books}
        layout={p.layout}
        onOpenBook={(id) => {
          p.onAnchor(`book:${id}`);
          p.onPush({ key: 'book', id });
        }}
        onResume={p.onResume}
        footer={
          <View style={styles.footer}>
            <RuledRow icon="search" title="Find a book or passage" detail="By name or a reference like Mark 4:39" onPress={() => p.onPush({ key: 'search' })} />
            <RuledRow icon="calendar" title="Reading history" detail="Every sealed reading" onPress={() => p.onPush({ key: 'history' })} />
            <RuledRow icon="read" title="Bible dictionary" detail="Tyndale Open Bible Dictionary" onPress={() => p.onPush({ key: 'dictionary' })} />
          </View>
        }
      />
    </View>
  );
}

const PAGE = 30;

/** The reader's entries of some kinds, newest first, paged through listEntries and re-read on every commit. */
function EntryList({
  db,
  kinds,
  refreshKey,
  empty,
  onOpen,
}: {
  db: SqlDb;
  kinds: EntryKind[];
  refreshKey: number;
  empty: string;
  onOpen: (e: LibraryEntry) => void;
}) {
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [next, setNext] = useState<EntryCursor | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Keyed by the kinds' names: a fresh array from the parent never re-reads.
  const kindKey = kinds.join(',');
  const wanted = useMemo(() => new Set(kindKey.split(',')), [kindKey]);

  /** At least `want` more of the wanted kinds after `after`, or to the end. */
  const read = useCallback(
    (after: EntryCursor | undefined, want: number) => {
      const found: LibraryEntry[] = [];
      let cursor = after;
      for (;;) {
        const page = listEntries(db, { limit: 100, after: cursor });
        found.push(...page.entries.filter((e) => wanted.has(e.kind)));
        if (!page.next || found.length >= want) return { found, next: page.next };
        cursor = page.next;
      }
    },
    [db, wanted],
  );

  // A commit anywhere re-reads as far as was already shown, so the offset holds.
  const shown = entries.length;
  useEffect(() => {
    try {
      const r = read(undefined, Math.max(PAGE, shown));
      setEntries(r.found);
      setNext(r.next);
      setError(false);
    } catch {
      setError(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [read, refreshKey, attempt]);

  const more = () => {
    if (!next) return;
    try {
      const r = read(next, PAGE);
      setEntries((prev) => [...prev, ...r.found]);
      setNext(r.next);
    } catch {
      setError(true);
    }
  };

  if (error) {
    return (
      <FeedbackState
        kind="error"
        title="Couldn’t load your entries"
        message="Nothing was changed."
        action={{ label: 'Retry', onPress: () => setAttempt((n) => n + 1) }}
        style={styles.gutter}
      />
    );
  }
  if (entries.length === 0) {
    return <FeedbackState kind="empty" title="Nothing here yet" message={empty} style={styles.gutter} />;
  }
  return (
    <FlatList
      data={entries}
      keyExtractor={(e) => `${e.kind}:${e.id}`}
      renderItem={({ item }) => <EntryRow entry={item} onOpen={onOpen} />}
      onEndReached={more}
      onEndReachedThreshold={0.5}
      initialNumToRender={12}
      contentContainerStyle={[styles.gutter, styles.listEnd]}
      style={styles.fill}
    />
  );
}

function snippet(e: LibraryEntry): string {
  try {
    const words = bundledPassage(e.book, e.chapter, e.verseStart ?? 1, e.verseEnd ?? e.verseStart ?? 1)
      .map((v) => v.text)
      .join(' ');
    return words.length > 85 ? `${words.slice(0, 85).trimEnd()}… (WEB)` : `${words} (WEB)`;
  } catch {
    return 'Bookmark';
  }
}

function EntryRow({ entry, onOpen }: { entry: LibraryEntry; onOpen: (e: LibraryEntry) => void }) {
  const label = entryLabel(entry);
  if (entry.kind === 'bookmark') return <RuledRow icon="save" title={label} detail={snippet(entry)} onPress={() => onOpen(entry)} />;
  const words = entry.text ?? '';
  const title = words.length > 89 ? `${words.slice(0, 89).trimEnd()}…` : words;
  return <RuledRow icon="pen" title={title} detail={entry.kind === 'note' ? `${label} · note` : label} onPress={() => onOpen(entry)} />;
}

// ── A book ───────────────────────────────────────────────────────────────

/** A chapter cell's least side, and the gap between cells (the mockup's grid). */
const CELL = 48;
const CELL_GAP = 9;

function BookPage(p: PageProps & { book: string; openChapter: (target: Place) => void }) {
  const t = readerTone(useReaderPalette());
  const { book, place, db, refreshKey } = p;
  const n = bundledChapterCount(book);
  const here = place?.book === book ? place : null;
  // change-book S01: another book's main action makes it the reading, picking up after its last sealed chapter.
  const resume = useMemo(() => resumeChapter(db, book), [db, book, refreshKey, place?.book, place?.chapter]);
  const switchLabel = resume > 1 ? `Continue ${bookName(book)} at chapter ${resume}` : `Start ${bookName(book)}`;
  // The same path as Settings › Change book: EditionRoot's openShelf, which also resets the sub-tab.
  const toShelf = () => p.onShelf();
  const shelfLink = <ActionButton label="Read another book" variant="link" onPress={toShelf} />;
  // Orchestrator decision (S01): "Read it today" makes this the current book, so the page
  // flips to "Continue …" — the success line is announced and focus moves to that button.
  const continueRef = useRef<View>(null);
  const [switched, setSwitched] = useState<string | null>(null);
  useEffect(() => {
    if (!here || switched === null) return;
    AccessibilityInfo.announceForAccessibility(switched);
    // Deferred like OnboardingScreen: the flipped page's Continue must be mounted before it takes focus.
    // Not cancelled on re-run (setSwitched(null) re-runs this at once); focusOn skips an unmounted ref.
    InteractionManager.runAfterInteractions(() => focusOn(continueRef));
    setSwitched(null);
  }, [here, switched]);
  const activeProvider = useMemo(() => {
    const raw = meta.get(db, 'text_provider');
    return raw === 'niv' || raw === 'nlt' || raw === 'esv' ? raw : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, p.text, p.active, refreshKey]);
  const source = activeProvider
    ? activeProvider.toUpperCase()
    : p.text.sourceId && p.text.sourceId !== UNLABELLED_SOURCE
      ? p.text.sourceId
      : 'WEB';
  const isLicensed = source === 'NIV' || source === 'NLT' || source === 'ESV';
  const cachedSet = useMemo(() => {
    if (!isLicensed) return null;
    return new Set(listValidCachedChapters(db, source, book, { maxAgeMs: API_BIBLE_CACHE_MAX_AGE_MS }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, source, book, isLicensed, p.text, p.active, refreshKey]);
  // Square cells that fill the row, as many across as fit at 48 pt or more (six on a phone).
  const { fontScale } = useWindowDimensions();
  const [gridWidth, setGridWidth] = useState(0);
  const minCell = CELL * Math.max(1, fontScale);
  const columns = Math.max(1, Math.floor((gridWidth + CELL_GAP) / (minCell + CELL_GAP)));
  const cellWidth = gridWidth > 0 ? Math.floor((gridWidth - CELL_GAP * (columns - 1)) / columns) : minCell;
  return (
    <View style={styles.bookPage}>
      <View style={styles.viewTop}>
        <View style={styles.viewCover}>
          <BookCover book={book} pageEdge />
        </View>
        <View style={styles.viewTitle}>
          <Text style={[styles.bookName, t?.bookName]}>{bookName(book)}</Text>
          <Text style={[styles.bookMeta, t?.bookMeta]}>
            {n} {n === 1 ? 'chapter' : 'chapters'} · {source}
          </Text>
        </View>
      </View>
      {here ? (
        <View style={styles.bookActions}>
          <ActionButton ref={continueRef} label={`Continue ${referenceLabel(here)}`} onPress={p.onResume} />
          {shelfLink}
        </View>
      ) : (
        <MakeReadingAction
          primary
          target={{ book, chapter: resume }}
          label={switchLabel}
          resetKey={book}
          idleExtra={shelfLink}
          onDone={(when, message) => {
            if (when === 'today') setSwitched(message);
          }}
        />
      )}
      <Text style={[styles.chaptersHeading, t?.chaptersHeading]} accessibilityRole="header">
        Chapters
      </Text>
      {cachedSet !== null && (
        <Text style={[styles.offlineCount, t?.offlineCount]}>
          {cachedSet.size} of {n} chapters ready offline in {source}
        </Text>
      )}
      <View style={styles.grid} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
        {Array.from({ length: n }, (_, i) => i + 1).map((c) => {
          const current = here?.chapter === c;
          const cached = cachedSet?.has(c) ?? false;
          const label = [
            referenceLabel({ book, chapter: c }),
            current ? 'where you are reading' : null,
            cached ? 'ready offline' : null,
          ]
            .filter(Boolean)
            .join(', ');
          return (
            <Pressable
              key={c}
              onPress={() => p.openChapter({ book, chapter: c })}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: current }}
              style={({ pressed }) => [styles.cell, t?.cell, { width: cellWidth, height: Math.max(CELL, Math.min(cellWidth, CELL * 1.25)) }, current && [styles.cellCurrent, t?.cellCurrent], pressed && styles.pressed]}
            >
              {({ pressed }) => (
                <>
                  <Text style={[styles.cellText, t?.cellText, current && [styles.cellTextCurrent, t?.cellTextCurrent]]}>{c}</Text>
                  {cached && (
                    <View
                      pointerEvents="none"
                      style={[styles.cachedDot, t?.cachedDot, current && [styles.cachedDotCurrent, t?.cachedDotCurrent]]}
                    />
                  )}
                  {/* page-transitions S02: the contact thread under a pressed cell; selection is unchanged. */}
                  {current ? null : <PressThread pressed={pressed} />}
                </>
              )}
            </Pressable>
          );
        })}
      </View>
      <RuledRow icon="info" title={`About ${bookName(book)}`} detail="Introductions from the Tyndale study notes" onPress={() => p.onPush({ key: 'intro', id: book })} />
      <BookReadings
        db={db}
        book={book}
        refreshKey={refreshKey}
        onOpen={(h) => p.onPush({ key: 'chapter', id: chapterFrameId({ mode: 'history', localDate: h.localDate }) })}
      />
    </View>
  );
}

// ── A chapter ────────────────────────────────────────────────────────────

function ChapterFramePage(
  p: PageProps & { id: string; openChapter: (target: Place, replace?: boolean) => void; openArticle: (id: string) => void },
) {
  const { id, db, refreshKey } = p;
  // page-transitions S05: the chapter's loading is seen only while the Library is
  // on screen and this page is its top.
  const frame = parseChapterFrame(id);
  const reference = useMemo<ChapterReference | null>(() => {
    if (!frame) return null;
    if (frame.mode === 'browse') return frame;
    const entry = historyEntry(db, frame.localDate);
    return entry ? { mode: 'history', entry } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, id, refreshKey]);
  if (!reference) {
    return (
      <FeedbackState
        kind="empty"
        title="This reading is no longer here"
        message="It may have been removed or restored from a backup."
        action={{ label: 'Back', onPress: p.onBack }}
        style={styles.gutter}
      />
    );
  }
  return (
    <ChapterPage
      reference={reference}
      text={p.text}
      db={db}
      study={p.study}
      memory={p.memory}
      today={p.day}
      draftGuard={p.draftGuard}
      onOpenArticle={p.openArticle}
      onNext={(next) => p.openChapter(next, true)}
      backRef={p.top ? p.backRef : undefined}
      visible={p.active && p.top}
    />
  );
}

// ── Search ───────────────────────────────────────────────────────────────

function SearchPage(p: PageProps & { openChapter: (target: Place & { verse?: number | null }) => void }) {
  const t = readerTone(useReaderPalette());
  const { query, db, refreshKey } = p;
  const refs = useMemo(() => findReferences(query).slice(0, 40), [query]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mine = useMemo(() => findEntries(db, query, 25), [db, query, refreshKey]);
  const blank = query.trim().length === 0;
  return (
    <View style={styles.search}>
      <LabelledField
        label="Book, phrase or reference"
        value={query}
        onChangeText={p.setQuery}
        placeholder="Try Mark 4:39"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      <RuledRow icon="read" title="Bible dictionary" detail="Tyndale Open Bible Dictionary" onPress={() => p.onPush({ key: 'dictionary' })} />
      {refs.map((r) =>
        r.kind === 'book' ? (
          <RuledRow
            key={`book:${r.book}`}
            icon="read"
            title={bookName(r.book)}
            detail={`${bundledChapterCount(r.book)} ${bundledChapterCount(r.book) === 1 ? 'chapter' : 'chapters'}`}
            onPress={() => p.onPush({ key: 'book', id: r.book })}
          />
        ) : (
          <RuledRow
            key={`ref:${r.book}:${r.chapter}:${r.verse ?? ''}`}
            icon="read"
            title={referenceLabel(r)}
            detail={p.place && chapterIntent(r, p.place).kind === 'resume' ? 'Where you are reading' : 'Open the chapter'}
            onPress={() => p.openChapter(r)}
          />
        ),
      )}
      {mine.length > 0 ? <Text style={[styles.section, t?.section]}>Your headnotes, notes and bookmarks</Text> : null}
      {mine.map((e) => (
        <EntryRow key={`${e.kind}:${e.id}`} entry={e} onOpen={(x) => openEntry(p, x)} />
      ))}
      {!blank && refs.length === 0 && mine.length === 0 ? (
        <FeedbackState kind="empty" title="No matches" message="Try a book name or a reference like Mark 4:39." />
      ) : null}
    </View>
  );
}

// ── My tapestries (tapestry-art S13) ─────────────────────────────────────
// Every visited panel, books by latest seal, a book's panels together in
// ascending order (src/tapestry/collection.ts). The
// list draws a thumbnail only for the pieces on screen and one either side,
// each an in-memory Skia image on one small Canvas (S14 fix 5,
// TapestryPieceThumbnail: never a data URI through RN Image, never a picture
// replay); rows outside the drawn set mount no Canvas. An enlarged piece is a Library page with the one Canvas of its cloth. Browsing
// reads the log and writes nothing; headnotes are never read for artwork.

const TAPESTRY_CANON: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };
const VIEWABILITY = { itemVisiblePercentThreshold: 10 };
/** The whole hanging, border and fringe included, in logical units. */
const WHOLE: readonly [number, number, number, number] = [0, 0, 760, 504];

/**
 * S14 re-review M1/L1: one piece's detail as the Library resolved it, off
 * render. `missing`: the key no longer names a piece (a restore brought
 * another history). `failed`: its replay or cloth threw.
 */
type PieceResolution = { status: 'ready'; detail: PieceDetail } | { status: 'missing' } | { status: 'failed' };

interface TapestriesState {
  status: 'loading' | 'ready' | 'error';
  /** The last collection read; kept on screen while a fresh read runs, so a return never blanks the list. */
  data: Collection | null;
  retry: () => void;
  /**
   * Each asked-for piece, by key, with the read it was resolved on. An entry
   * from an earlier read stays shown until the fresh read's replaces it.
   */
  resolved: ReadonlyMap<string, { data: Collection; res: PieceResolution }>;
  /**
   * Ask for these pieces (an enlarged page's or the list's drawn rows), by who
   * asks. They resolve after interactions, one piece at a time and one pick
   * placement per tick (pieceDetailSteps), pages before the list; render only
   * reads `resolved`.
   */
  want: (who: string, keys: readonly string[]) => void;
}

/** One step per tick, only once interactions (a scroll, a transition) are over, and back through the event loop between steps. */
const afterInteractions: StepScheduler = (fn) => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const task = InteractionManager.runAfterInteractions(() => {
    timer = setTimeout(fn, 0);
  });
  return () => {
    task.cancel?.();
    if (timer !== null) clearTimeout(timer);
  };
};

const NO_RESOLVED: ReadonlyMap<string, { data: Collection; res: PieceResolution }> = new Map();
const sameKeys = (a: readonly string[] | undefined, b: readonly string[]) => (a?.length ?? 0) === b.length && b.every((k, i) => a?.[i] === k);

/** Reads My tapestries whenever it comes into view (the Library shown again, the section chosen, Try again). */
function useTapestries(db: SqlDb, wanted: boolean): TapestriesState {
  const [state, setState] = useState<{ status: TapestriesState['status']; data: Collection | null }>({ status: 'loading', data: null });
  const [attempt, setAttempt] = useState(0);
  const [resolved, setResolved] = useState(NO_RESOLVED);
  const [wants, setWants] = useState<Readonly<Record<string, readonly string[]>>>({});
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    // After the section has drawn its "Gathering your readings…", never in the tap that opened it.
    const task = InteractionManager.runAfterInteractions(() => {
      if (!live) return;
      try {
        const data = loadCollection(readWeaveStream(db), TAPESTRY_CANON);
        if (live) setState({ status: 'ready', data });
      } catch {
        if (live) setState((s) => ({ status: 'error', data: s.data }));
      }
    });
    return () => {
      live = false;
      task.cancel?.();
    };
  }, [db, wanted, attempt]);
  // Another database: nothing resolved on the old one is shown.
  useEffect(() => setResolved(NO_RESOLVED), [db]);
  // M1: the asked-for pieces resolve here, never in render: the next one not yet
  // resolved on this read, a pick placement per tick; each settled piece re-runs this.
  const { status, data } = state;
  useEffect(() => {
    if (!wanted || status !== 'ready' || !data) return;
    const whos = Object.keys(wants).sort((a, b) => Number(b.startsWith('page')) - Number(a.startsWith('page')));
    const next = whos.flatMap((w) => wants[w]).find((k) => resolved.get(k)?.data !== data);
    if (next === undefined) return;
    const settle = (res: PieceResolution) => setResolved((m) => new Map(m).set(next, { data, res }));
    return runSteps(
      () => pieceDetailSteps(data, next, TAPESTRY_CANON),
      afterInteractions,
      (detail) => settle(detail ? { status: 'ready', detail } : { status: 'missing' }),
      (e) => {
        // L1: a failed piece is told apart from a missing one, and traced.
        logErrorQuietly(db, `tapestry: piece ${next} failed`, e);
        settle({ status: 'failed' });
      },
    );
  }, [db, wanted, status, data, wants, resolved]);
  const want = useCallback((who: string, keys: readonly string[]) => {
    setWants((w) => {
      if (keys.length === 0) {
        if (!(who in w)) return w;
        const { [who]: _gone, ...rest } = w;
        return rest;
      }
      return sameKeys(w[who], keys) ? w : { ...w, [who]: keys };
    });
  }, []);
  const retry = useCallback(() => {
    setState({ status: 'loading', data: null });
    setResolved(NO_RESOLVED);
    setAttempt((n) => n + 1);
  }, []);
  return { ...state, retry, resolved, want };
}

/** The section's quiet states (plates proposal-empty, proposal-loading, proposal-error). */
function TapestryState({ title, line, action }: { title: string; line?: string; action?: { label: string; onPress: () => void } }) {
  const { palette } = useAppearance();
  return (
    <View style={styles.tpState} accessibilityLiveRegion="polite">
      <Text style={[styles.tpStateTitle, { color: palette.ink }]} accessibilityRole="header">
        {title}
      </Text>
      {line ? <Text style={[styles.tpStateLine, { color: palette.muted }]}>{line}</Text> : null}
      {action ? <ActionButton label={action.label} variant="link" onPress={action.onPress} /> : null}
    </View>
  );
}

const loadingState = <TapestryState title="Gathering your readings…" />;

function TapestryList(p: PageProps) {
  const { palette, artwork: artSetting } = useAppearance();
  // S14 fix 5: a row's thumbnail is a Skia image on a small Canvas; a build without Skia lists words only.
  const artwork = artSetting && skiaAvailable();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const { status, data, retry, resolved, want } = p.tapestries;
  const pieces = useMemo(() => data?.pieces ?? [], [data]);
  const keys = useMemo(() => pieces.map((x) => x.key), [pieces]);
  const [visible, setVisible] = useState<string[]>([]);
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    setVisible(viewableItems.map((v) => String(v.key)));
  }).current;
  const drawn = useMemo(() => drawnPieces(keys, visible), [keys, visible]);
  // Only the drawn pieces' cloths are woven (each a projection, never the picture itself).
  // S14 re-review M1: they resolve in useTapestries after interactions, a pick per tick;
  // render only reads what is ready, and a row shows its quiet placeholder until then.
  const drawnArt = useMemo(() => (artwork ? pieces.filter((x) => x.artwork && drawn.has(x.key)).map((x) => x.key) : []), [pieces, drawn, artwork]);
  useEffect(() => want('list', drawnArt), [want, drawnArt]);
  useEffect(() => () => want('list', []), [want]);
  const details = useMemo(() => {
    const out = new Map<string, PieceResolution>();
    for (const k of drawnArt) {
      const r = resolved.get(k);
      if (r) out.set(k, r.res);
    }
    return out;
  }, [drawnArt, resolved]);
  // L1: a row whose resolution failed is drawn in its words-only form, never a placeholder for good.
  // (Keyed by its contents, so the row heights change only when a row fails, not on every piece resolved.)
  const failedKeys = useMemo(() => [...resolved].filter(([, r]) => r.data === data && r.res.status === 'failed').map(([k]) => k).sort().join('|'), [resolved, data]);
  const failed = useMemo(() => new Set(failedKeys ? failedKeys.split('|') : []), [failedKeys]);
  // The row width is known from the first frame (the window less the gutters), so every row has its height at once.
  const [measured, setMeasured] = useState(0);
  const width = measured > 0 ? measured : Math.max(0, windowWidth - 2 * tokens.reading.gutter);
  // check2 item 5: each row's height is fixed up front (getItemLayout), so a fast scroll back never
  // blanks the list while rows are measured; rows are cheap without artwork, so a wider window renders them early.
  const rows = useMemo(
    () => pieceRowLayouts(pieces.map((x) => artwork && x.artwork && !failed.has(x.key)), width, fontScale),
    [pieces, artwork, failed, width, fontScale],
  );
  const getItemLayout = useCallback(
    (_: ArrayLike<CollectionPiece> | null | undefined, index: number) => ({ length: rows[index]?.length ?? 0, offset: rows[index]?.offset ?? 0, index }),
    [rows],
  );
  // S14 memory: one press handler for every row, so a row whose own props are
  // unchanged skips its re-render (PieceRow is memoised) when the drawn set moves.
  const live = useRef(p);
  live.current = p;
  const openPiece = useCallback((key: string) => {
    live.current.setNotice(null);
    live.current.onPush({ key: 'tapestry', id: key });
  }, []);

  if (status === 'error') {
    return <TapestryState title="Tapestries unavailable" line="Your readings are safe." action={{ label: 'Try again', onPress: retry }} />;
  }
  if (!data) return loadingState;
  if (pieces.length === 0) return <TapestryState title="My tapestries" line="Seal a reading to begin your first tapestry." />;
  return (
    <View style={styles.fill} onLayout={(e) => setMeasured(Math.max(0, e.nativeEvent.layout.width - 2 * tokens.reading.gutter))}>
      {p.notice ? (
        <Text style={[styles.notice, { color: palette.muted }]} accessibilityLiveRegion="polite">
          {p.notice}
        </Text>
      ) : null}
      <FlatList
        data={pieces}
        keyExtractor={(x) => x.key}
        renderItem={({ item, index }) => (
          <PieceRow
            piece={item}
            artwork={artwork && !failed.has(item.key)}
            detail={(() => {
              const r = details.get(item.key);
              return r?.status === 'ready' ? r.detail : null;
            })()}
            width={width}
            height={rows[index]?.length ?? 0}
            onOpen={openPiece}
          />
        )}
        extraData={details}
        getItemLayout={getItemLayout}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={VIEWABILITY}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        updateCellsBatchingPeriod={30}
        windowSize={9}
        removeClippedSubviews={false}
        contentContainerStyle={styles.gallery}
        style={styles.fill}
      />
    </View>
  );
}

/**
 * One piece: the hanging, then its title and "✓ 5 of 5 chapters" (plate
 * screen-library); words only with artwork off. The row's height is fixed
 * (pieceRowLayouts), and while its thumbnail is pending or not drawn the
 * frame holds a quiet tint with the title and count beside it: a row never
 * disappears. Under the fringe it is the page colour (plate screen-day-library).
 *
 * S14 memory: memoised, with one shared onOpen, so scrolling (the drawn set
 * moving) re-renders only the rows whose piece or detail changed. The
 * thumbnail is filled with the page's exact ground; the ground is in its
 * key, so a change of light builds the matching one. S14 fix 5: it is an
 * in-memory Skia image drawn on the row's own Canvas, never a data URI.
 */
const PieceRow = memo(function PieceRow({
  piece,
  artwork,
  detail,
  width,
  height,
  onOpen,
}: {
  piece: CollectionPiece;
  artwork: boolean;
  detail: PieceDetail | null;
  width: number;
  height: number;
  onOpen: (key: string) => void;
}) {
  const { palette } = useAppearance();
  const ground = usePageGround('paper');
  const showArt = artwork && piece.artwork;
  const artHeight = Math.round((width * WHOLE[3]) / WHOLE[2]);
  const placeholder = <View style={[styles.piecePending, { backgroundColor: palette.soft }]} />;
  return (
    <View style={{ height }}>
      <Pressable
        onPress={() => onOpen(piece.key)}
        accessibilityRole="button"
        accessibilityLabel={pieceLabel(piece)}
        accessibilityHint="Opens it enlarged"
        style={({ pressed }) => [!showArt && [styles.pieceText, { borderBottomColor: palette.rule }], pressed && styles.pressed]}
      >
        {showArt ? (
          <View style={[styles.pieceArt, { height: artHeight }]}>
            {detail && width > 0 ? (
              <TapestryPieceThumbnail
                snapshot={detail.weave}
                chapter={detail.chapter}
                details={detail.details}
                crop={WHOLE}
                width={width}
                height={artHeight}
                pending={placeholder}
                fallback={placeholder}
                style={styles.thumb}
                ground={ground}
              />
            ) : (
              placeholder
            )}
          </View>
        ) : null}
        <View style={styles.pieceRow}>
          <Text style={[styles.pieceTitle, { color: palette.ink }]} numberOfLines={1}>
            {piece.title}
          </Text>
          <View style={styles.pieceCountRow}>
            {piece.complete ? <LineIcon name="check" size={14} color={palette.accent} /> : null}
            <Text style={[styles.pieceCount, { color: palette.muted }]} numberOfLines={1}>
              {piece.summary}
            </Text>
          </View>
        </View>
      </Pressable>
    </View>
  );
});

const ZOOM_ICON = { pause: 'pause', resume: 'play', replay: 'reset' } as const;

/**
 * An enlarged piece (plate screen-zoom): the whole cloth, its dates and its
 * chosen verses, with a read-only replay. A key that no longer names a piece
 * (a restore brought another history) returns to the refreshed collection
 * with a status line.
 */
function TapestryPage(p: PageProps & { id: string }) {
  const { palette, artwork } = useAppearance();
  const { reduced } = useMotion();
  const { status, data, retry, resolved, want } = p.tapestries;
  // S14 re-review M1: resolved after interactions (useTapestries), never in render.
  useEffect(() => {
    const who = `page:${p.id}`;
    want(who, [p.id]);
    return () => want(who, []);
  }, [want, p.id]);
  const entry = resolved.get(p.id);
  // Until this read's own resolution lands, the last one stays (a return to the page never blanks it).
  const detail = entry?.res.status === 'ready' ? entry.res.detail : null;
  const current = entry !== undefined && entry.data === data;
  // L1: only a key this read no longer holds is "no longer in your collection"; a failure offers Try again.
  const expired = status === 'ready' && data !== null && current && entry?.res.status === 'missing';
  const failedHere = current && entry?.res.status === 'failed';
  const { top, onBack, setNotice } = p;
  useEffect(() => {
    if (!expired || !top) return;
    setNotice('That tapestry is no longer in your collection.');
    onBack();
  }, [expired, top, onBack, setNotice]);

  const [replayStatus, setReplayStatus] = useState<ReplayStatus>('stopped');
  const [runId, setRunId] = useState(0);
  const [inspected, setInspected] = useState<SceneRepair[] | null>(null);
  useEffect(() => setInspected(null), [detail]);
  const [view, setView] = useState<{ width: number; height: number } | null>(null);
  const { fontScale } = useWindowDimensions();
  const control = replayControl(replayStatus);
  const onControl = () => {
    if (control.action === 'pause') setReplayStatus('paused');
    else if (control.action === 'resume') setReplayStatus('resumed');
    else {
      setInspected(null);
      setRunId((n) => n + 1);
      setReplayStatus('resumed');
    }
  };
  const showArt = artwork && detail !== null && detail.piece.artwork;
  const right =
    showArt && !reduced ? (
      <IconButton accessibilityLabel={control.label} onPress={onControl}>
        <LineIcon name={ZOOM_ICON[control.action]} color={palette.ink} />
      </IconButton>
    ) : null;
  const caption = !detail
    ? ''
    : inspected && inspected.length > 0
      ? inspected.map((r) => {
          const f = gapFacts(r);
          return `${f.line} · ${f.material}`;
        }).join('\n')
      : [detail.dates, `${detail.piece.summary} woven`].filter(Boolean).join(' · ');

  const header = <PageHeader title={detail?.piece.title ?? 'My tapestries'} onBack={p.onBack} titleRef={p.top ? p.titleRef : undefined} right={right} />;
  const band = detail ? (
    <View style={styles.zoomBand}>
      <Text style={[styles.zoomCaption, { color: palette.muted }]} accessibilityLiveRegion="polite">
        {caption}
      </Text>
      {detail.verses.map((v) => (
        <Text key={v.key} style={[styles.zoomVerse, { color: palette.ink }]}>
          {v.label}
        </Text>
      ))}
    </View>
  ) : null;

  if (!detail || !showArt) {
    // Loading, unavailable, or artwork off: the same words, in the ordinary scrolling page.
    return (
      <Page header={header}>
        {!detail ? (
          status === 'error' || failedHere ? (
            <TapestryState title="Tapestries unavailable" line="Your readings are safe." action={{ label: 'Try again', onPress: retry }} />
          ) : (
            loadingState
          )
        ) : (
          <View style={styles.zoom}>{band}</View>
        )}
      </Page>
    );
  }

  // Plate screen-zoom: the cloth at the full height under the title, panned
  // sideways from its left edge, with the dates and verses in a band below.
  // One Tapestry (one Canvas), mounted once both sizes are known, never keyed:
  // scrolling and replay only move or redraw it.
  // The band's height is fixed from the first frame (zoomLayout): a caption opening never resizes the cloth.
  const layout = view ? zoomLayout(view.width, view.height, fontScale, detail.verses.length) : null;
  const size = layout?.cloth ?? null;
  return (
    <Page header={header} scroll={false} contentStyle={styles.flush}>
      <View style={styles.fill} onLayout={(e) => setView({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        <ScrollView style={styles.fill} contentContainerStyle={styles.zoomBody}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityLabel={`${detail.piece.title} tapestry, enlarged. Scroll sideways to see all of it.`}
            style={size ? { height: size.height } : undefined}
          >
            {size ? (
              <Tapestry
                snapshot={detail.weave}
                chapter={detail.chapter}
                details={detail.details}
                width={size.width}
                accessibilityLabel={pieceLabel(detail.piece)}
                fallback={<BookCloth book={detail.piece.book} chapter={detail.chapter} />}
                onInspect={setInspected}
                inspecting={inspected?.[0]?.id ?? null}
                replayStatus={replayStatus}
                replayMode="replay"
                replayRunId={runId}
                onReplayComplete={() => setReplayStatus('complete')}
                onReplayCancel={() => setReplayStatus('stopped')}
              />
            ) : null}
          </ScrollView>
          {layout ? (
            <ScrollView style={{ height: layout.band }} nestedScrollEnabled>
              {band}
            </ScrollView>
          ) : null}
        </ScrollView>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: tokens.color.paper },
  gone: { display: 'none' },
  // page-transitions S02: each section fills the viewport, so two can slide side by side.
  sectionPane: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  flush: { paddingHorizontal: 0 },
  gutter: { paddingHorizontal: tokens.reading.gutter },
  pressed: { opacity: 0.8 },
  homeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: tokens.reading.gutter,
    paddingRight: tokens.space[3],
    paddingTop: tokens.space[4],
  },
  pageTitle: {
    flexShrink: 1,
    fontFamily: tokens.font.scriptureDisplay,
    fontSize: 45,
    lineHeight: 50,
    letterSpacing: -2,
    fontWeight: '500',
    color: tokens.color.ink,
  },
  icons: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[1] },
  attentionDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: tokens.color.madder,
  },
  // S14 large text (font_scale 2.0): the four tabs wrap onto a second line rather than
  // run off the edge, as Memory's tab row does; at 1.0 they fit one line, laid out as before.
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: tokens.space[4],
    justifyContent: 'space-between',
    paddingHorizontal: tokens.reading.gutter,
    marginBottom: tokens.space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: tokens.color.ink15,
  },
  tab: { minHeight: tokens.control.minTarget, justifyContent: 'flex-end' },
  tabLabel: {
    fontFamily: tokens.font.display,
    fontSize: 15,
    color: tokens.color.ink60,
    paddingBottom: tokens.space[2],
  },
  tabSelected: { fontFamily: tokens.font.display, color: tokens.color.thread, fontWeight: '700' },
  underline: { height: 2, backgroundColor: 'transparent' },
  underlineSelected: { backgroundColor: tokens.color.thread },
  footer: { marginTop: tokens.space[2] },
  listEnd: { paddingBottom: tokens.space[6] },
  bookPage: { gap: tokens.space[4], paddingBottom: tokens.space[8] },
  bookActions: { gap: tokens.space[2] },
  viewTop: { flexDirection: 'row', gap: tokens.space[4], alignItems: 'center', paddingTop: 10, marginBottom: tokens.space[2] },
  viewCover: { width: '30%', maxWidth: 140 },
  viewTitle: { flex: 1, gap: tokens.space[2] },
  bookName: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 33,
    lineHeight: 36,
    letterSpacing: -1.4,
    color: tokens.color.ink,
  },
  bookMeta: { fontFamily: tokens.font.display, fontSize: 14, color: tokens.color.ink60 },
  chaptersHeading: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 25,
    lineHeight: 28,
    letterSpacing: -0.6,
    color: tokens.color.ink,
    marginTop: tokens.space[4],
  },
  section: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: tokens.color.ink40,
    marginTop: tokens.space[2],
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: CELL_GAP, paddingTop: tokens.space[2], paddingBottom: tokens.space[4] },
  cell: {
    minWidth: tokens.control.minTarget,
    minHeight: tokens.control.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: tokens.color.edge,
  },
  cellCurrent: { borderColor: tokens.color.thread, backgroundColor: tokens.color.thread },
  cellText: { fontFamily: tokens.font.display, fontSize: 15, fontVariant: ['tabular-nums'], color: tokens.color.ink },
  cellTextCurrent: { fontFamily: tokens.font.display, color: tokens.color.paper, fontWeight: '700' },
  offlineCount: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    color: tokens.color.ink40,
    marginTop: -tokens.space[2],
  },
  cachedDot: {
    position: 'absolute',
    bottom: 6,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: tokens.color.thread,
  },
  cachedDotCurrent: {
    backgroundColor: tokens.color.paper,
  },
  search: { gap: tokens.space[2], paddingBottom: tokens.space[8] },
  // S13 — My tapestries (plates screen-library, screen-day-library, proposal-*, screen-zoom).
  gallery: { paddingHorizontal: tokens.reading.gutter, paddingTop: tokens.space[2], paddingBottom: tokens.space[8] },
  // Row heights match collection.ts pieceRowLayouts: PIECE_TEXT_TOP, PIECE_TITLE_LINE, PIECE_TEXT_RULE and PIECE_ROW_GAP below each row.
  pieceArt: { width: '100%', overflow: 'hidden' },
  // The pending frame covers the cloth's body; under the fringe the row is the page colour.
  piecePending: { position: 'absolute', top: 0, left: 0, right: 0, bottom: '8%' },
  thumb: { borderRadius: 0 },
  pieceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space[2], marginTop: PIECE_TEXT_TOP },
  pieceTitle: { flexShrink: 1, fontFamily: tokens.font.scriptureDisplay, fontWeight: '500', fontSize: 21, lineHeight: PIECE_TITLE_LINE, letterSpacing: -0.4 },
  pieceCountRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pieceCount: { fontFamily: tokens.font.display, fontSize: 12 },
  pieceText: { paddingBottom: tokens.space[3], borderBottomWidth: StyleSheet.hairlineWidth },
  tpState: { alignItems: 'center', paddingTop: tokens.space[8], paddingHorizontal: tokens.reading.gutter, gap: tokens.space[2] },
  tpStateTitle: { fontFamily: tokens.font.scriptureDisplay, fontWeight: '600', fontSize: 19, lineHeight: 24, textAlign: 'center' },
  tpStateLine: { fontFamily: tokens.font.display, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  notice: { fontFamily: tokens.font.display, fontSize: 13, lineHeight: 18, paddingHorizontal: tokens.reading.gutter, paddingBottom: tokens.space[2] },
  zoom: { gap: tokens.space[3], paddingBottom: tokens.space[8] },
  zoomBody: { flexGrow: 1 },
  // Matches collection.ts zoomLayout: ZOOM_BAND_PADDING (12 + 16), ZOOM_BAND_GAP, ZOOM_CAPTION_LINE, ZOOM_VERSE_LINE.
  zoomBand: { gap: ZOOM_BAND_GAP, paddingHorizontal: tokens.reading.gutter, paddingTop: 12, paddingBottom: 16 },
  zoomCaption: { fontFamily: tokens.font.display, fontSize: 13, lineHeight: ZOOM_CAPTION_LINE, textAlign: 'center' },
  zoomVerse: { fontFamily: tokens.font.display, fontSize: 14, lineHeight: ZOOM_VERSE_LINE },
});

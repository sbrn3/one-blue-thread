import { StatusBar } from 'expo-status-bar';
import { type RefObject, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, Text, View, useWindowDimensions, type ViewProps } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorBoundary } from '../errors/ErrorBoundary';
import { Flow } from '../flow/Flow';
import type { DraftGuard } from '../flow/HeadnoteSheet';
import { contentsFor, getHeadnote, type Headnote } from '../headnote';
import { Knot } from '../knot';
import { ChapterViewer } from '../knot/ChapterViewer';
import type { HistoryEntry } from '../knot/history';
import { MemoryTab } from '../knot/MemoryModal';
import { BookShelf, type ShelfBook } from '../library/BookShelf';
import type { SqlDb } from '../log/db';
import type { ReviewsGate, Services } from '../services';
import { useHeadnoteEpoch } from '../state/headnoteEpoch';
import { useMemoryEpoch } from '../state/memoryEpoch';
import { dueBadge, initialNav, onBack, reduceRoute, type Tab } from '../state/navigation';
import { useSession } from '../state/session';
import { bundledChapterCount } from '../text';
import { bookName, CANON } from '../text/canon';
import { Appearance, ReaderTone, useAppearance } from './Appearance';
import { Contents } from './Contents';
import { OverviewLink } from './OverviewLink';
import { Page, PageHeader, focusOn } from './Page';
import { ThreadTabs } from './ThreadTabs';
import { tokens } from './tokens';

interface EditionRootProps {
  services: Services;
  /** Where review activation stands, and its retry (interface-audit S09). */
  reviews: ReviewsGate;
  /** The logical day (4 AM boundary). App moves it on at foreground or a live day change. */
  day: string;
  /** The reader switched translation: App rebuilds services so it takes effect. */
  onTranslationChanged: () => void;
}

/**
 * The edition's shell (interface-audit S10; mockup `nav`, `changeTab`, `back`).
 * Read, Memory and Library each keep a stable home along one ribbon. Read is
 * always mounted; Memory and Library mount on their first visit. A hidden pane
 * stays mounted and laid out, so it keeps its place, but it sits offscreen,
 * takes no touch and is hidden from screen readers. Over the panes sit the
 * focused review (no ribbon) and one contextual sheet, a recorded chapter.
 * Hardware Back goes to Memory's own pages first, then to the route reducer
 * (src/state/navigation.ts), then to the system. The reader's appearance
 * (light, size, artwork and the local reduce-motion choice) wraps every tab
 * and overlay (S11).
 */
export function EditionRoot({ services, reviews, day, onTranslationChanged }: EditionRootProps) {
  const { db, text } = services;
  const [nav, dispatch] = useReducer(reduceRoute, day, initialNav);
  const navRef = useRef(nav);
  navRef.current = nav;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // A new logical day: work started on the old one can no longer route.
  useEffect(() => {
    dispatch({ type: 'day', day });
  }, [day]);

  // Memory and Library mount on their first visit and then stay.
  const seen = useRef<Record<Tab, boolean>>({ read: true, memory: false, library: false });
  seen.current[nav.tab] = true;
  const visited = seen.current;

  const ribbon = nav.review === null;
  // The ribbon carries the bottom inset, so the panes above it take none.
  const paneInsets = useMemo(() => ({ ...insets, bottom: 0 }), [insets]);

  const pane = (tab: Tab): ViewProps => {
    const shown = nav.tab === tab;
    return {
      style: [StyleSheet.absoluteFill, styles.pane, { transform: [{ translateX: shown ? 0 : width }] }],
      pointerEvents: shown ? 'auto' : 'none',
      accessibilityElementsHidden: !shown,
      importantForAccessibility: shown ? 'auto' : 'no-hide-descendants',
    };
  };

  // The Memory badge: the review queue's due count, exactly as Memory counts it,
  // re-read after every commit, on each tab change, at foreground and as time
  // passes. Until setup is ready there is no badge, never a zero.
  const epoch = useMemoryEpoch((s) => s.epoch);
  const [clock, setClock] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setClock((c) => c + 1), 15_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setClock((c) => c + 1);
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, []);
  const badge = useMemo(() => {
    if (reviews.status.kind !== 'ready') return undefined;
    try {
      return dueBadge(reviews.status.kind, services.reviews.peek().counts);
    } catch {
      return undefined; // a Memory fault never reaches the ribbon or Read
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [services.reviews, reviews.status.kind, epoch, clock, nav.tab]);

  // The selected Memory tab pressed again returns Memory to its overview, and
  // the selected Read tab returns the reading to its top.
  const [memoryHome, setMemoryHome] = useState(0);
  const [readTop, setReadTop] = useState(0);
  const select = useCallback((tab: Tab) => {
    if (tab === navRef.current.tab && tab === 'memory') setMemoryHome((n) => n + 1);
    if (tab === navRef.current.tab && tab === 'read') setReadTop((n) => n + 1);
    dispatch({ type: 'tab', tab });
  }, []);
  const back = useCallback(() => dispatch({ type: 'back' }), []);
  // The chapter title on Read: the book's page in the Library, where its chapters live.
  const openBook = useCallback((book: string) => {
    dispatch({ type: 'tab', tab: 'library' });
    dispatch({ type: 'anchor', anchor: `book:${book}` });
    dispatch({ type: 'push', frame: { key: 'book', id: book }, generation: navRef.current.generation });
  }, []);
  const onFocusedChange = useCallback((focused: boolean) => dispatch({ type: 'review', open: focused }), []);
  // S12: an unsaved headnote or note draft over Read holds Back, a tab switch
  // and its own dismissal until the reader chooses Keep editing or Discard.
  const setDraftDirty = useCallback((dirty: boolean) => dispatch({ type: 'dirty', dirty, overlay: true }), []);
  const draftGuard = useMemo<DraftGuard>(
    () => ({
      confirming: nav.confirm === 'discard',
      setDirty: setDraftDirty,
      // Marked dirty first, so the ask can never fall through to popping a route.
      ask: () => {
        setDraftDirty(true);
        dispatch({ type: 'back' });
      },
      stay: () => dispatch({ type: 'stay' }),
      discard: () => dispatch({ type: 'discard' }),
    }),
    [nav.confirm, setDraftDirty],
  );

  // Hardware Back. Open sheets and the settings sheet are their own windows
  // and take it first; this sees only what is left.
  const memoryBack = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const s = navRef.current;
      if (s.tab === 'memory' && !s.dirty && memoryBack.current?.()) return true;
      const r = onBack(s);
      if (r.handled) dispatch({ type: 'back' });
      return r.handled;
    });
    return () => sub.remove();
  }, []);

  // Focus after a route change. A tab press leaves focus on the tab; Memory
  // moves its own; a Library page takes it on its title.
  const libraryTitle = useRef<Text>(null);
  const bookTitle = useRef<Text>(null);
  const libraryTop = nav.stacks.library[nav.stacks.library.length - 1];
  useEffect(() => {
    if (!nav.focus || nav.focus.startsWith('pane:') || nav.tab !== 'library' || nav.sheet) return;
    focusOn(libraryTop.key === 'book' ? bookTitle : libraryTitle);
  }, [nav.focus, nav.tab, nav.sheet, libraryTop.key]);

  // The contextual sheet holds a headnote's day; the chapter is re-read from it.
  const [contentsEpoch, setContentsEpoch] = useState(0);
  // A headnote or note committed on Read refreshes the Library too (S12).
  const headnoteEpoch = useHeadnoteEpoch((s) => s.epoch);
  const viewing = useMemo<HistoryEntry | null>(() => {
    if (!nav.sheet) return null;
    const h = getHeadnote(db, nav.sheet.id);
    return h ? entryFor(h) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, nav.sheet, contentsEpoch]);
  useEffect(() => {
    if (nav.sheet && viewing === null) dispatch({ type: 'dismiss' }); // its headnote is gone
  }, [nav.sheet, viewing]);

  const session = useSession();
  const books = useMemo<ShelfBook[]>(
    () =>
      CANON.map((b) => {
        const n = bundledChapterCount(b.id);
        return {
          id: b.id,
          name: b.name,
          detail: `${n} ${n === 1 ? 'chapter' : 'chapters'}`,
          resume: b.id === session.book ? `${bookName(b.id)} ${session.chapter}` : undefined,
        };
      }),
    [session.book, session.chapter],
  );

  return (
    <Appearance db={db}>
      <View style={styles.root}>
        <ReaderStatusBar review={nav.review !== null} reading={nav.tab === 'read'} />
        <View style={styles.panes}>
          <View {...pane('read')}>
            <SafeAreaInsetsContext.Provider value={paneInsets}>
              {/* The reader and its sheets take the reading light; the Knot beside it keeps its paper. */}
              <ReaderTone>
                <Flow services={services} active={nav.tab === 'read'} day={day}
                  topSignal={readTop}
                  onChapters={openBook}
                  onTranslationChanged={onTranslationChanged}
                  draftGuard={draftGuard}
                />
              </ReaderTone>
            </SafeAreaInsetsContext.Provider>
            <Knot services={services} day={day} onTranslationChanged={onTranslationChanged} />
          </View>

          {visited.memory && (
            <View {...pane('memory')}>
              <SafeAreaInsetsContext.Provider value={ribbon ? paneInsets : insets}>
                {/* A Memory fault stays in Memory: reading keeps working. */}
                <ErrorBoundary>
                  <MemoryTab
                    active={nav.tab === 'memory'}
                    memory={services.memory}
                    store={services.reviews}
                    reviews={reviews}
                    text={text}
                    onClose={back}
                    backRef={memoryBack}
                    onFocusedChange={onFocusedChange}
                    homeSignal={memoryHome}
                  />
                </ErrorBoundary>
              </SafeAreaInsetsContext.Provider>
            </View>
          )}

          {visited.library && (
            <View {...pane('library')}>
              <SafeAreaInsetsContext.Provider value={paneInsets}>
                {libraryTop.key === 'book' && libraryTop.id ? (
                  <LibraryBook
                    db={db}
                    book={libraryTop.id}
                    refreshKey={contentsEpoch + headnoteEpoch}
                    titleRef={bookTitle}
                    onBack={back}
                    onOpen={(h) =>
                      dispatch({
                        type: 'sheet',
                        sheet: { key: 'chapter', id: h.localDate },
                        caller: `headnote:${h.localDate}`,
                        generation: nav.generation,
                      })
                    }
                  />
                ) : (
                  <Page scroll={false}>
                    <BookShelf
                      books={books}
                      layout="covers"
                      onOpenBook={(id) => {
                        dispatch({ type: 'anchor', anchor: `book:${id}` });
                        dispatch({ type: 'push', frame: { key: 'book', id }, generation: nav.generation });
                      }}
                      onResume={() => select('read')}
                      header={
                        <Text ref={libraryTitle} style={styles.pageTitle} accessibilityRole="header">
                          Library
                        </Text>
                      }
                    />
                  </Page>
                )}
              </SafeAreaInsetsContext.Provider>
            </View>
          )}
        </View>

        {/* The one contextual sheet, above every route. */}
        <ChapterViewer
          entry={viewing}
          text={text}
          db={db}
          onClose={() => {
            dispatch({ type: 'dismiss' });
            setContentsEpoch((n) => n + 1); // a headnote may have been edited there
          }}
        />

        {ribbon ? (
          <View style={[styles.ribbon, { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
            <ThreadTabs selected={nav.tab} onSelect={select} dueCount={badge} />
          </View>
        ) : null}
      </View>
    </Appearance>
  );
}

/**
 * Light status-bar icons over a dark ground: the focused review, and the reader
 * under Night light (S11b). It sits inside <Appearance> to read the resolved light.
 */
function ReaderStatusBar({ review, reading }: { review: boolean; reading: boolean }) {
  const { resolved } = useAppearance();
  return <StatusBar style={review || (reading && resolved === 'night') ? 'light' : 'dark'} />;
}

function entryFor(h: Headnote): HistoryEntry {
  return {
    local_date: h.localDate,
    book: h.book,
    chapter: h.chapter,
    sitting: null,
    highlight: h.verseStart != null && h.verseEnd != null ? { start: h.verseStart, end: h.verseEnd } : undefined,
  };
}

function monthYear(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

/**
 * A book in the Library: its overview and, per reading, its headnotes as
 * contents. Each opens the recorded chapter. Full book pages arrive in S13.
 */
function LibraryBook({
  db,
  book,
  refreshKey,
  titleRef,
  onBack,
  onOpen,
}: {
  db: SqlDb;
  book: string;
  refreshKey: number;
  titleRef: RefObject<Text | null>;
  onBack: () => void;
  onOpen: (h: Headnote) => void;
}) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const readings = useMemo(() => contentsFor(db, book).filter((r) => r.hasHeadnotes), [db, book, refreshKey]);
  return (
    <Page header={<PageHeader title={bookName(book)} onBack={onBack} backLabel="Back to Library" titleRef={titleRef} />}>
      <OverviewLink book={book} lead="" />
      {readings.length === 0 ? (
        <Text style={styles.empty}>No headnotes in {bookName(book)} yet.</Text>
      ) : (
        readings.map((r, i) => (
          <View key={`${r.startedOn}-${i}`} style={styles.reading}>
            <Text style={styles.label}>
              Contents · {monthYear(r.startedOn)}
              {i > 0 ? ' · earlier reading' : r.finished ? '' : ' · reading now'}
            </Text>
            <Contents rows={r.rows} onOpen={onOpen} />
          </View>
        ))
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: tokens.color.paper },
  panes: { flex: 1 },
  pane: { backgroundColor: tokens.color.paper },
  ribbon: { backgroundColor: tokens.color.paper },
  pageTitle: {
    fontFamily: tokens.font.display,
    fontSize: 34,
    fontWeight: '700',
    color: tokens.color.ink,
    paddingTop: tokens.space[4],
    paddingBottom: tokens.space[4],
  },
  reading: { gap: tokens.space[2], marginTop: tokens.space[6] },
  label: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: tokens.color.ink40,
  },
  empty: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    color: tokens.color.ink60,
    marginTop: tokens.space[6],
  },
});

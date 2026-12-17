import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Sheet } from '../ui/Sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SqlDb } from '../log/db';
import type { TextProvider } from '../text/provider';
import { bookName } from '../text/canon';
import { ActionButton } from '../ui/controls';
import { tokens } from '../ui/tokens';
import type { Headnote } from '../headnote';
import { BookContents } from './BookContents';
import { ChapterPage } from './ChapterViewer';
import { listHistoryPage, matchingBookIds, type HistoryEntry } from './history';

const PAGE_SIZE = 40;

interface Section {
  title: string;
  data: HistoryEntry[];
}

function toSections(entries: HistoryEntry[]): Section[] {
  const out: Section[] = [];
  for (const e of entries) {
    const last = out[out.length - 1];
    if (last && last.title === e.book) last.data.push(e);
    else out.push({ title: e.book, data: [e] });
  }
  return out;
}

/** The sealed day a headnote came from, as history lists it. */
export function entryForHeadnote(h: Headnote): HistoryEntry {
  return {
    local_date: h.localDate,
    book: h.book,
    chapter: h.chapter,
    sitting: null,
    highlight: h.verseStart != null && h.verseEnd != null ? { start: h.verseStart, end: h.verseEnd } : undefined,
  };
}

interface ReadingHistoryProps {
  db: SqlDb;
  /** Fetches from the top when this turns true, and on each new search. */
  active: boolean;
  onOpenEntry: (entry: HistoryEntry) => void;
  onOpenBook: (book: string) => void;
}

/**
 * "Reading history" — a virtualized, searchable browse of every recorded
 * sealed portion (§04/§21). A day records its STARTING portion; a
 * merge-forward day (§21.2) may have folded in more than one chapter, so this
 * never claims "every chapter read". Its search, its loaded pages and its
 * cursor live here, so a host that keeps it mounted under the page it opened
 * (S13: the Library stack, or HistoryModal's own) finds them as they were on
 * return.
 */
export function ReadingHistory({ db, active, onOpenEntry, onOpenBook }: ReadingHistoryProps) {
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPage = useCallback(
    (reset: boolean) => {
      try {
        const trimmed = query.trim();
        const bookIds = trimmed ? matchingBookIds(trimmed) : undefined;
        const page = listHistoryPage(db, {
          limit: PAGE_SIZE,
          cursor: reset ? undefined : cursor,
          bookIds,
        });
        setEntries((prev) => (reset ? page.entries : [...prev, ...page.entries]));
        setHasMore(page.hasMore);
        setCursor(page.nextCursor);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [db, query, cursor],
  );

  // Re-fetch from the top whenever it becomes active or the search changes —
  // never on every keystroke's re-render of an unrelated dependency, and
  // never on a return from a page above it.
  useEffect(() => {
    if (!active) return;
    setEntries([]);
    setCursor(undefined);
    fetchPage(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, query]);

  const sections = useMemo(() => toSections(entries), [entries]);
  const trimmedQuery = query.trim();
  const showNoResult = trimmedQuery.length > 0 && entries.length === 0 && !error;
  const showEmpty = trimmedQuery.length === 0 && entries.length === 0 && !error;

  return (
    <View style={styles.fill}>
      <TextInput
        style={styles.search}
        placeholder="Search by book…"
        placeholderTextColor={tokens.color.ink40}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        accessibilityLabel="Search reading history by book"
      />

      {error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>Couldn&apos;t load reading history.</Text>
          <ActionButton label="Retry" onPress={() => fetchPage(true)} />
        </View>
      ) : showEmpty ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>Nothing sealed yet.</Text>
        </View>
      ) : showNoResult ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>No book matches &quot;{trimmedQuery}&quot;.</Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.local_date}
          renderSectionHeader={({ section }) => (
            <Pressable
              style={styles.sectionHeaderRow}
              onPress={() => onOpenBook(section.title)}
              accessibilityRole="button"
              accessibilityLabel={`${bookName(section.title)}, open its contents and overview`}
            >
              <Text style={styles.sectionHeader}>{bookName(section.title)}</Text>
              <Text style={styles.sectionHeaderAction}>Contents ›</Text>
            </Pressable>
          )}
          renderItem={({ item }) => (
            <Pressable
              style={styles.row}
              onPress={() => onOpenEntry(item)}
              accessibilityRole="button"
              accessibilityLabel={`${bookName(item.book)} ${item.chapter}, sealed ${item.local_date}`}
            >
              <Text style={styles.rowTitle}>
                {bookName(item.book)} {item.chapter}
                {item.sitting != null && item.sitting > 0 ? ` · sitting ${item.sitting + 1}` : ''}
              </Text>
              <Text style={styles.rowDate}>{item.local_date}</Text>
            </Pressable>
          )}
          ListFooterComponent={
            hasMore ? (
              <ActionButton label="Load earlier" variant="secondary" onPress={() => fetchPage(false)} style={styles.loadMore} />
            ) : null
          }
        />
      )}
    </View>
  );
}

interface HistoryModalProps {
  visible: boolean;
  db: SqlDb;
  onClose: () => void;
  /**
   * With text, a chosen day opens as a page in this sheet's own stack. A host
   * that passes none gets the entry here instead (the settings sheet, until
   * S15 retires its history entry).
   */
  text?: TextProvider;
  onSelectEntry?: (entry: HistoryEntry) => void;
  /** Bumped by the host after a chapter it showed closes, so a book's contents re-read edited headnotes. */
  refreshKey?: number;
}

type HistoryScreen = { kind: 'book'; book: string } | { kind: 'chapter'; entry: HistoryEntry };

/**
 * Reading history as a sheet. Its list, a book's contents and a sealed day's
 * chapter share one page stack inside this one Modal — never a second modal
 * above the first. The list stays mounted under the pages, so its search and
 * cursor are as they were on return.
 */
export function HistoryModal({ visible, db, onClose, text, onSelectEntry, refreshKey = 0 }: HistoryModalProps) {
  const insets = useSafeAreaInsets();
  const [stack, setStack] = useState<HistoryScreen[]>([]);
  const [returned, setReturned] = useState(0);
  const inner = useRef<(() => boolean) | null>(null);
  const closeRef = useRef<View>(null);
  useEffect(() => {
    if (!visible) setStack([]);
  }, [visible]);
  const push = (screen: HistoryScreen) => setStack((s) => [...s, screen]);
  const pop = () => {
    setStack((s) => s.slice(0, -1));
    setReturned((n) => n + 1);
  };
  const openEntry = (entry: HistoryEntry) => (text ? push({ kind: 'chapter', entry }) : onSelectEntry?.(entry));
  const back = () => {
    if (inner.current?.()) return;
    if (stack.length > 0) pop();
    else onClose();
  };
  const top = stack[stack.length - 1];

  const focusClose = useCallback(() => {
    const handle = findNodeHandle(closeRef.current);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  }, []);

  return (
    <Sheet visible={visible} onRequestClose={back} onShow={focusClose}>
      <View style={[styles.wrap, { paddingTop: insets.top, paddingBottom: insets.bottom }]} accessibilityViewIsModal>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Reading history</Text>
          <Pressable ref={closeRef} style={styles.closeRow} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={styles.close}>Close</Text>
          </Pressable>
        </View>
        <View style={styles.fill}>
          <View
            style={[styles.fill, top ? styles.hidden : null]}
            pointerEvents={top ? 'none' : 'auto'}
            importantForAccessibility={top ? 'no-hide-descendants' : 'auto'}
            accessibilityElementsHidden={!!top}
          >
            <ReadingHistory db={db} active={visible} onOpenEntry={openEntry} onOpenBook={(book) => push({ kind: 'book', book })} />
          </View>
          {top?.kind === 'book' ? (
            <View style={styles.layer}>
              <BookContents
                db={db}
                book={top.book}
                refreshKey={refreshKey + returned}
                onBack={pop}
                onOpen={(h) => openEntry(entryForHeadnote(h))}
              />
            </View>
          ) : top?.kind === 'chapter' && text ? (
            <View style={styles.layer}>
              <ActionButton label="Back" variant="link" onPress={back} style={styles.backLink} />
              <ChapterPage reference={{ mode: 'history', entry: top.entry }} text={text} db={db} backRef={inner} />
            </View>
          ) : null}
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: tokens.color.paper,
    paddingHorizontal: 24,
  },
  fill: { flex: 1 },
  hidden: { opacity: 0 },
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: tokens.color.paper },
  backLink: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontFamily: tokens.font.display,
    fontWeight: '900',
    fontSize: 22,
    color: tokens.color.ink,
  },
  closeRow: {
    minHeight: 44,
    justifyContent: 'center',
  },
  close: {
    fontFamily: tokens.font.mono,
    fontSize: 13,
    color: tokens.color.ink40,
  },
  search: {
    borderWidth: 1.5,
    borderColor: tokens.color.ink15,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontFamily: tokens.font.display,
    fontSize: 14,
    color: tokens.color.ink,
    marginVertical: 12,
  },
  sectionHeaderRow: {
    minHeight: tokens.control.minTarget,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: tokens.color.paper,
  },
  sectionHeader: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: tokens.color.ink40,
    paddingVertical: 8,
  },
  sectionHeaderAction: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    color: tokens.color.thread,
  },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: tokens.color.ink15,
  },
  rowTitle: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    color: tokens.color.ink,
    flexShrink: 1,
  },
  rowDate: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    color: tokens.color.ink40,
  },
  loadMore: {
    alignSelf: 'center',
    marginVertical: 16,
  },
  center: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 40,
  },
  emptyText: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    color: tokens.color.ink40,
  },
  errorText: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    color: tokens.color.ink60,
  },
});

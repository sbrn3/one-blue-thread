import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Headnote } from '../headnote';
import { listHistoryPage, matchingBookIds, type HistoryEntry } from '../knot/history';
import type { SqlDb } from '../log/db';
import { bookName } from '../text/canon';
import { ActionButton } from '../ui/controls';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  search: { borderColor: p.edge, backgroundColor: p.soft, color: p.ink },
  placeholder: p.muted,
  sectionHeaderRow: { backgroundColor: p.paper },
  sectionHeader: { color: p.muted },
  sectionHeaderAction: { color: p.accent },
  row: { borderBottomColor: p.rule },
  rowTitle: { color: p.ink },
  rowDate: { color: p.muted },
  emptyText: { color: p.muted },
  errorText: { color: p.muted },
}));

// Reading history, a page in the Library's one stack (interface-audit S13).
// Moved here in S17, when the Settings history sheet that also hosted it retired.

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
 * (the Library stack) finds them as they were on
 * return.
 */
export function ReadingHistory({ db, active, onOpenEntry, onOpenBook }: ReadingHistoryProps) {
  const t = readerTone(useReaderPalette());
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
        style={[styles.search, t?.search]}
        placeholder="Search by book…"
        placeholderTextColor={t?.placeholder ?? tokens.color.ink40}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        accessibilityLabel="Search reading history by book"
      />

      {error ? (
        <View style={styles.center}>
          <Text style={[styles.errorText, t?.errorText]}>Couldn&apos;t load reading history.</Text>
          <ActionButton label="Retry" onPress={() => fetchPage(true)} />
        </View>
      ) : showEmpty ? (
        <View style={styles.center}>
          <Text style={[styles.emptyText, t?.emptyText]}>Nothing sealed yet.</Text>
        </View>
      ) : showNoResult ? (
        <View style={styles.center}>
          <Text style={[styles.emptyText, t?.emptyText]}>No book matches &quot;{trimmedQuery}&quot;.</Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.local_date}
          renderSectionHeader={({ section }) => (
            <Pressable
              style={[styles.sectionHeaderRow, t?.sectionHeaderRow]}
              onPress={() => onOpenBook(section.title)}
              accessibilityRole="button"
              accessibilityLabel={`${bookName(section.title)}, open its contents and overview`}
            >
              <Text style={[styles.sectionHeader, t?.sectionHeader]}>{bookName(section.title)}</Text>
              <Text style={[styles.sectionHeaderAction, t?.sectionHeaderAction]}>Contents ›</Text>
            </Pressable>
          )}
          renderItem={({ item }) => (
            <Pressable
              style={[styles.row, t?.row]}
              onPress={() => onOpenEntry(item)}
              accessibilityRole="button"
              accessibilityLabel={`${bookName(item.book)} ${item.chapter}, sealed ${item.local_date}`}
            >
              <Text style={[styles.rowTitle, t?.rowTitle]}>
                {bookName(item.book)} {item.chapter}
                {item.sitting != null && item.sitting > 0 ? ` · sitting ${item.sitting + 1}` : ''}
              </Text>
              <Text style={[styles.rowDate, t?.rowDate]}>{item.local_date}</Text>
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

const styles = StyleSheet.create({
  fill: { flex: 1 },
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

import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { bundledChapterCount } from '../text';
import { CANON, type Book } from '../text/canon';
import { usePaneFocusable } from './paneFocus';
import { byPalette, useReaderPalette } from './readerPalette';
import { tokens } from './tokens';

interface BookPickerProps {
  /** Excluded from every list — e.g. the book already picked as current, so it can't be queued twice. */
  excludeId?: string | null;
  selected: string | null;
  onSelect: (id: string) => void;
  /** end-of-book S02: a few ideas above the search results, each with its reason. None is selected for the reader. */
  picks?: { book: string; reason: string }[];
  /** The heading over the picks ("A few ideas"). */
  picksHeading?: string;
}

// On the reader (book end, the lapse row: S11b) it takes the reading light; in
// onboarding it keeps its fixed colours. The field and the pick circle are
// meaningful edges, so they draw in `edge`.
const readerTone = byPalette((p) => ({
  row: { borderBottomColor: p.rule },
  ink: { color: p.ink },
  muted: { color: p.muted },
  accent: { color: p.accent },
  pick: { borderColor: p.edge },
  pickSelected: { borderColor: p.accent, backgroundColor: p.accent },
  search: { borderColor: p.edge, color: p.ink },
  placeholder: p.muted,
}));

function BookRow({ book, selected, onPress, reason }: { book: Book; selected: boolean; onPress: () => void; reason?: string }) {
  const chapters = bundledChapterCount(book.id);
  const t = readerTone(useReaderPalette());
  const count = `${chapters} ${chapters === 1 ? 'chapter' : 'chapters'}`;
  // small-bugs S03 (issue 128): no keyboard stop while a sheet covers the journal.
  const focusable = usePaneFocusable();
  return (
    <Pressable
      focusable={focusable}
      accessible={focusable}
      style={[styles.row, t?.row]}
      onPress={onPress}
      accessibilityRole="button"
      // One item for TalkBack: the name, its length and, for a pick, its reason.
      accessibilityLabel={reason ? `${book.name}, ${count}, ${reason}` : `${book.name}, ${count}`}
      accessibilityState={{ selected }}
    >
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, t?.ink]}>{book.name}</Text>
        <Text style={[styles.rowSub, t?.muted]}>{reason ? `${count} · ${reason}` : count}</Text>
      </View>
      <View style={[styles.pick, t?.pick, selected && [styles.pickSelected, t?.pickSelected]]} />
    </Pressable>
  );
}

/**
 * Book selection (§04 the next-book choice at book end): a few ideas from
 * the reader's own history, each with its reason, plus search across all 66.
 * Self-selection matters (§02): the picks are a shortcut, never the only path.
 */
export function BookPicker({ excludeId, selected, onSelect, picks = [], picksHeading = 'A few ideas' }: BookPickerProps) {
  const [query, setQuery] = useState('');
  const [browseOpen, setBrowseOpen] = useState(false);
  const t = readerTone(useReaderPalette());
  const focusable = usePaneFocusable();

  const pool = CANON.filter((b) => b.id !== excludeId);
  const filtered = query ? pool.filter((b) => b.name.toLowerCase().includes(query.toLowerCase())) : pool;
  const pickRows = picks
    .map((p) => ({ book: CANON.find((b) => b.id === p.book), reason: p.reason }))
    .filter((p): p is { book: Book; reason: string } => !!p.book && p.book.id !== excludeId);

  return (
    <View>
      <TextInput
        focusable={focusable}
        accessible={focusable}
        // Android ignores focusable on a TextInput; editable={false} disables the EditText,
        // which is what keeps Tab (and the soft keyboard) off it behind a sheet (S03 recheck).
        editable={focusable}
        style={[styles.search, t?.search]}
        placeholder="Search any of the 66 books…"
        placeholderTextColor={t?.placeholder ?? tokens.color.ink40}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
      />

      {!query && pickRows.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, t?.muted]} accessibilityRole="header">
            {picksHeading}
          </Text>
          {pickRows.map(({ book, reason }) => (
            <BookRow key={book.id} book={book} reason={reason} selected={selected === book.id} onPress={() => onSelect(book.id)} />
          ))}
        </>
      )}

      <Pressable
        focusable={focusable}
        accessible={focusable}
        style={[styles.browseToggle, t?.row]}
        onPress={() => setBrowseOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: browseOpen || !!query }}
      >
        <Text style={[styles.browseLabel, t?.accent]}>Browse all 66 books</Text>
        <Text style={[styles.browseArrow, t?.accent]}>{browseOpen || query ? '↑' : '↓'}</Text>
      </Pressable>

      {(browseOpen || query) &&
        (filtered.length === 0 ? (
          <Text style={[styles.noResults, t?.muted]}>No book matches &quot;{query}&quot;.</Text>
        ) : (
          filtered.map((b) => <BookRow key={b.id} book={b} selected={selected === b.id} onPress={() => onSelect(b.id)} />)
        ))}
    </View>
  );
}

/** How a chapter is named: a single psalm in the singular ("Psalm 23"). */
export function chapterLabel(book: string, chapter: number): string {
  const name = book === 'psalms' ? 'Psalm' : (CANON.find((b) => b.id === book)?.name ?? book);
  return `${name} ${chapter}`;
}

const styles = StyleSheet.create({
  search: {
    borderWidth: 1.5,
    borderColor: tokens.color.ink15,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontFamily: tokens.font.display,
    fontSize: 14,
    color: tokens.color.ink,
    marginBottom: 8,
  },
  sectionLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 10.5,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: tokens.color.ink40,
    marginTop: 14,
    marginBottom: 2,
  },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: tokens.color.ink15,
  },
  rowText: { flex: 1, paddingRight: 12 },
  rowTitle: { fontFamily: tokens.font.display, fontWeight: '700', fontSize: 15, color: tokens.color.ink },
  rowSub: { fontFamily: tokens.font.display, fontSize: 11.5, color: tokens.color.ink40, marginTop: 2 },
  pick: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: tokens.color.ink15,
  },
  pickSelected: { borderColor: tokens.color.thread, backgroundColor: tokens.color.thread },
  browseToggle: {
    minHeight: 44,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: tokens.color.ink15,
    marginTop: 4,
  },
  browseLabel: { fontFamily: tokens.font.display, fontWeight: '700', fontSize: 13.5, color: tokens.color.thread },
  browseArrow: { fontFamily: tokens.font.display, fontSize: 13.5, color: tokens.color.thread },
  noResults: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    color: tokens.color.ink40,
    paddingVertical: 16,
  },
});

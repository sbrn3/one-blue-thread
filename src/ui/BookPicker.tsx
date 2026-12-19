import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { bundledChapterCount } from '../text';
import { CANON, type Book } from '../text/canon';
import { byPalette, useReaderPalette } from './readerPalette';
import { tokens } from './tokens';

interface BookPickerProps {
  /** Excluded from every list — e.g. the book already picked as current, so it can't be queued twice. */
  excludeId?: string | null;
  selected: string | null;
  onSelect: (id: string) => void;
  recommended?: string[];
}

const DEFAULT_RECOMMENDED = ['philippians', 'mark', 'james', 'psalms'];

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
  cell: { borderColor: p.edge },
  cellSelected: { borderColor: p.accent, backgroundColor: p.accent },
  cellTextSelected: { color: p.onAccent },
  placeholder: p.muted,
}));

function BookRow({ book, selected, onPress }: { book: Book; selected: boolean; onPress: () => void }) {
  const chapters = bundledChapterCount(book.id);
  const t = readerTone(useReaderPalette());
  return (
    <Pressable
      style={[styles.row, t?.row]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <View>
        <Text style={[styles.rowTitle, t?.ink]}>{book.name}</Text>
        <Text style={[styles.rowSub, t?.muted]}>
          {chapters} {chapters === 1 ? 'chapter' : 'chapters'}
        </Text>
      </View>
      <View style={[styles.pick, t?.pick, selected && [styles.pickSelected, t?.pickSelected]]} />
    </Pressable>
  );
}

/**
 * Shared book-selection UI (§05 onboarding screen 6, §04 the next-book
 * choice at book end) — a handful of common starting points plus
 * search across all 66. Self-selection matters (§02): recommendations
 * are a shortcut, never the only path.
 */
export function BookPicker({ excludeId, selected, onSelect, recommended = DEFAULT_RECOMMENDED }: BookPickerProps) {
  const [query, setQuery] = useState('');
  const [browseOpen, setBrowseOpen] = useState(false);
  const t = readerTone(useReaderPalette());

  const pool = CANON.filter((b) => b.id !== excludeId);
  const filtered = query ? pool.filter((b) => b.name.toLowerCase().includes(query.toLowerCase())) : pool;
  const recommendedBooks = recommended
    .map((id) => CANON.find((b) => b.id === id))
    .filter((b): b is Book => !!b && b.id !== excludeId);

  return (
    <View>
      <TextInput
        style={[styles.search, t?.search]}
        placeholder="Search any of the 66 books…"
        placeholderTextColor={t?.placeholder ?? tokens.color.ink40}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
      />

      {!query && recommendedBooks.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, t?.muted]}>A few common starting points</Text>
          {recommendedBooks.map((b) => (
            <BookRow key={b.id} book={b} selected={selected === b.id} onPress={() => onSelect(b.id)} />
          ))}
        </>
      )}

      <Pressable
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

interface ChapterGridProps {
  book: string;
  selected: number | null;
  onSelect: (chapter: number) => void;
}

/**
 * The optional second half of choosing where to start (interface-audit S16):
 * the chapters of the chosen book, counted from the bundled text, each named
 * for a screen reader ("Mark 4") with the choice announced as selected. A book
 * with no bundled text says so rather than offering cells that would not open.
 */
export function ChapterGrid({ book, selected, onSelect }: ChapterGridProps) {
  const count = bundledChapterCount(book);
  const t = readerTone(useReaderPalette());
  if (count === 0) {
    return <Text style={[styles.noResults, t?.muted]}>This book isn’t available offline. Choose another.</Text>;
  }
  return (
    <View style={styles.grid}>
      {Array.from({ length: count }, (_, i) => i + 1).map((c) => {
        const on = selected === c;
        return (
          <Pressable
            key={c}
            onPress={() => onSelect(c)}
            accessibilityRole="button"
            accessibilityLabel={chapterLabel(book, c)}
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [styles.cell, t?.cell, on && [styles.cellSelected, t?.cellSelected], pressed && styles.pressed]}
          >
            <Text style={[styles.cellText, t?.ink, on && [styles.cellTextSelected, t?.cellTextSelected]]}>{c}</Text>
          </Pressable>
        );
      })}
    </View>
  );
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space[2], marginTop: tokens.space[2] },
  cell: {
    minWidth: tokens.control.minTarget,
    minHeight: tokens.control.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.input,
    borderWidth: 1,
    borderColor: tokens.color.edge,
  },
  cellSelected: { borderColor: tokens.color.thread, backgroundColor: tokens.color.thread },
  cellText: { fontFamily: tokens.font.display, fontSize: 15, color: tokens.color.ink },
  cellTextSelected: { fontFamily: tokens.font.display, color: tokens.color.paper, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});

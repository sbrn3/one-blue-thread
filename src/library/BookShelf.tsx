import { type ReactElement, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BookCover } from '../ui/art/Binding';
import { ActionButton, RuledRow } from '../ui/controls';
import { tokens } from '../ui/tokens';

// The Library shelf (docs/plans/interface-audit S04): bound covers two to a
// row with their titles below, or a plain list. The shelf keeps the order it
// is given. The book being read has two targets: its cover opens the book,
// and the line under it resumes the reading. Every action is passed in. It is
// a windowed list, so it is the page's scroller: put it in a Page with
// scroll={false} and pass the page title as `header`.

export interface ShelfBook {
  id: string;
  name: string;
  /** A short line under the title, such as "16 chapters". */
  detail: string;
  /** Every chapter read: a check mark goes with the detail. */
  finished?: boolean;
  /** Set on the book being read: the place to resume, such as "Psalm 23". */
  resume?: string;
}

export interface BookShelfProps {
  books: readonly ShelfBook[];
  layout: 'covers' | 'list';
  onOpenBook: (id: string) => void;
  onResume: () => void;
  /** Scrolls with the shelf, above it. */
  header?: ReactElement;
  /** Scrolls with the shelf, below it, such as an "All 66 books" row. */
  footer?: ReactElement;
}

const BOOKMARK = 'M7 3h10v18l-5-4-5 4z';
const CHECK = 'm4 12 5 5L20 6';

function Mark({ d, color, filled = false }: { d: string; color: string; filled?: boolean }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={d} fill={filled ? color : 'none'} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function useFocus() {
  const [focused, setFocused] = useState(false);
  return { focused, onFocus: () => setFocused(true), onBlur: () => setFocused(false) };
}

function Volume({ book, onOpenBook, onResume }: { book: ShelfBook; onOpenBook: (id: string) => void; onResume: () => void }) {
  const open = useFocus();
  const resume = useFocus();
  const finished = book.finished ? ', finished' : '';
  if (book.resume) {
    // The book being read: the cover opens it, the line under it resumes.
    return (
      <View style={styles.volume}>
        <Pressable
          onPress={() => onOpenBook(book.id)}
          onFocus={open.onFocus}
          onBlur={open.onBlur}
          accessibilityRole="button"
          accessibilityLabel={`Open ${book.name} chapters`}
          style={({ pressed }) => [styles.coverTarget, pressed && styles.pressed, open.focused && styles.focused]}
        >
          <BookCover book={book.id} />
          <Text style={styles.title}>{book.name}</Text>
        </Pressable>
        <Pressable
          onPress={onResume}
          onFocus={resume.onFocus}
          onBlur={resume.onBlur}
          accessibilityRole="button"
          accessibilityLabel={`Resume ${book.resume}`}
          style={({ pressed }) => [styles.resume, pressed && styles.pressed, resume.focused && styles.focused]}
        >
          <Mark d={BOOKMARK} color={tokens.color.thread} filled />
          <Text style={[styles.detail, styles.current]}>{book.resume}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => onOpenBook(book.id)}
      onFocus={open.onFocus}
      onBlur={open.onBlur}
      accessibilityRole="button"
      accessibilityLabel={`Open ${book.name}, ${book.detail}${finished}`}
      style={({ pressed }) => [styles.volume, styles.coverTarget, pressed && styles.pressed, open.focused && styles.focused]}
    >
      <BookCover book={book.id} />
      <Text style={styles.title}>{book.name}</Text>
      <View style={styles.info}>
        {book.finished ? <Mark d={CHECK} color={tokens.color.ink60} /> : null}
        <Text style={styles.detail}>{book.detail}</Text>
      </View>
    </Pressable>
  );
}

function Row({ book, onOpenBook, onResume }: { book: ShelfBook; onOpenBook: (id: string) => void; onResume: () => void }) {
  return (
    <View>
      <RuledRow
        title={book.name}
        detail={book.resume ?? (book.finished ? `${book.detail}, finished` : book.detail)}
        onPress={() => onOpenBook(book.id)}
      />
      {book.resume ? (
        <ActionButton variant="link" label={`Resume ${book.resume}`} onPress={onResume} style={styles.resumeLink} />
      ) : null}
    </View>
  );
}

export function BookShelf({ books, layout, onOpenBook, onResume, header, footer }: BookShelfProps) {
  return (
    <FlatList
      // Columns can't change on a mounted list, so each layout is its own list.
      key={layout}
      data={books}
      keyExtractor={(book) => book.id}
      numColumns={layout === 'list' ? 1 : 2}
      columnWrapperStyle={layout === 'list' ? undefined : styles.shelfRow}
      renderItem={({ item }) =>
        layout === 'list' ? (
          <Row book={item} onOpenBook={onOpenBook} onResume={onResume} />
        ) : (
          <Volume book={item} onOpenBook={onOpenBook} onResume={onResume} />
        )
      }
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      initialNumToRender={6}
      windowSize={5}
      contentContainerStyle={styles.content}
      style={styles.fill}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingBottom: tokens.space[6] },
  shelfRow: { gap: tokens.space[6], marginBottom: tokens.space[6] },
  volume: { flex: 1, minWidth: 0 },
  coverTarget: { minHeight: tokens.control.minTarget, borderRadius: tokens.radius.input },
  pressed: { opacity: 0.8 },
  focused: {
    outlineWidth: 2,
    outlineStyle: 'solid',
    outlineColor: tokens.color.focus,
    outlineOffset: 2,
  },
  title: {
    fontFamily: tokens.font.scripture,
    fontWeight: '500',
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: tokens.color.ink,
    marginTop: tokens.space[4],
    marginBottom: tokens.space[1],
  },
  info: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space[1] },
  resume: {
    minHeight: tokens.control.minTarget,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.space[1],
    alignSelf: 'flex-start',
  },
  detail: { fontFamily: tokens.font.display, fontSize: 13, color: tokens.color.ink60 },
  current: { color: tokens.color.thread, fontWeight: '600' },
  resumeLink: { alignSelf: 'flex-start' },
});

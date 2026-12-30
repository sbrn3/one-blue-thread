import { type ReactElement, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { BookCover } from '../ui/art/Binding';
import { RuledRow } from '../ui/controls';
import { useMotion } from '../ui/motion';
import { isSliding, SlideRun } from '../ui/PageSlide';
import { usePaneFocusable } from '../ui/paneFocus';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';
import { bookTitleLines, shelfColumns } from './shelfLayout';

const readerTone = byPalette((p) => ({
  title: { color: p.ink },
  detail: { color: p.muted },
  current: { color: p.accent },
  focused: { outlineColor: p.focus },
  check: p.muted,
  bookmark: p.accent,
  rule: { borderBottomColor: p.rule },
}));

// The Library shelf (docs/plans/interface-audit S04): bound covers two to a
// row with their titles below, or a plain list. The shelf keeps the order it
// is given. The book being read has two targets: its cover opens the book,
// and the line under it resumes the reading. Every action is passed in. It is
// a windowed list, so it is the page's scroller: put it in a Page with
// scroll={false} and pass the page title as `header`.
//
// interface-audit S13: a cover also opens its book when pulled sideways past
// PULL_SHARE of its width. The pull is horizontal only: a vertical move fails
// it at once, so the shelf keeps scrolling. The resume line stays its own
// blue target in both layouts, and `finished` is the caller's to prove from
// an actual book_finish, never a count of chapters.

export interface ShelfBook {
  id: string;
  name: string;
  /** A short line under the title, such as "16 chapters". */
  detail: string;
  /** The log holds a book_finish for it: a check mark goes with the detail. */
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

/** The share of a cover's width a sideways pull must travel to open the book. */
export const PULL_SHARE = 0.25;

/** A cover that opens on a tap or a sideways pull; a vertical move is left to the shelf. */
function Pullable({ onOpen, children }: { onOpen: () => void; children: ReactNode }) {
  const { reduced } = useMotion();
  const width = useSharedValue(1);
  const travel = useSharedValue(0);
  const latest = useRef(onOpen);
  latest.current = onOpen;
  const fire = useCallback(() => latest.current(), []);
  const sliding = useContext(SlideRun);
  const pull = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-16, 16])
        .failOffsetY([-10, 10])
        // A shelf sliding in under a still finger is no pull: let the tap open what is drawn there (page-transitions S01).
        .onTouchesDown((_e, manager) => {
          if (isSliding(sliding)) manager.fail();
        })
        .onUpdate((e) => {
          travel.value = e.translationX / width.value;
        })
        .onEnd((e) => {
          if (Math.abs(e.translationX) / width.value >= PULL_SHARE) runOnJS(fire)();
        })
        .onFinalize(() => {
          travel.value = 0;
        }),
    [fire, travel, width, sliding],
  );
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: reduced ? 0 : Math.max(-1, Math.min(1, travel.value / PULL_SHARE)) * 10 }],
  }));
  return (
    <GestureDetector gesture={pull}>
      <Animated.View
        style={moved}
        onLayout={(e) => {
          width.value = Math.max(1, e.nativeEvent.layout.width);
        }}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

function useFocus() {
  const [focused, setFocused] = useState(false);
  return { focused, onFocus: () => setFocused(true), onBlur: () => setFocused(false) };
}

function Volume({
  book,
  singleColumn,
  onOpenBook,
  onResume,
}: {
  book: ShelfBook;
  singleColumn: boolean;
  onOpenBook: (id: string) => void;
  onResume: () => void;
}) {
  const t = readerTone(useReaderPalette());
  const open = useFocus();
  const resume = useFocus();
  const finished = book.finished ? ', finished' : '';
  // The cover opens the book. On the book being read it carries only the
  // title; the blue line under it is a second, separate target that resumes.
  return (
    <View style={[styles.volume, singleColumn && styles.singleVolume]}>
      <Pullable onOpen={() => onOpenBook(book.id)}>
        <Pressable
          onPress={() => onOpenBook(book.id)}
          onFocus={open.onFocus}
          onBlur={open.onBlur}
          accessibilityRole="button"
          accessibilityLabel={book.resume ? `Open ${book.name} chapters` : `Open ${book.name}, ${book.detail}${finished}`}
          accessibilityHint="Or pull the cover sideways"
          style={({ pressed }) => [styles.coverTarget, pressed && styles.pressed, open.focused && [styles.focused, t?.focused]]}
        >
          <BookCover book={book.id} pageEdge />
          <Text style={[styles.title, t?.title]} numberOfLines={bookTitleLines(book.name)} adjustsFontSizeToFit minimumFontScale={0.6}>
            {book.name}
          </Text>
          {book.resume ? null : (
            <View style={styles.info}>
              {book.finished ? <Mark d={CHECK} color={t?.check ?? tokens.color.ink60} /> : null}
              <Text style={[styles.detail, t?.detail]}>{book.detail}</Text>
            </View>
          )}
        </Pressable>
      </Pullable>
      {book.resume ? (
        <Pressable
          onPress={onResume}
          onFocus={resume.onFocus}
          onBlur={resume.onBlur}
          accessibilityRole="button"
          accessibilityLabel={`Resume ${book.resume}`}
          style={({ pressed }) => [styles.resume, pressed && styles.pressed, resume.focused && [styles.focused, t?.focused]]}
        >
          <Mark d={BOOKMARK} color={t?.bookmark ?? tokens.color.thread} filled />
          <Text style={[styles.detail, styles.current, t?.current]}>{book.resume}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Row({ book, onOpenBook, onResume }: { book: ShelfBook; onOpenBook: (id: string) => void; onResume: () => void }) {
  const t = readerTone(useReaderPalette());
  const resume = useFocus();
  const detail = book.finished ? `${book.detail}, finished` : book.detail;
  if (!book.resume) return <RuledRow icon="read" title={book.name} detail={detail} onPress={() => onOpenBook(book.id)} />;
  // edition-fidelity-complete S04: the book being read keeps its resume line
  // inside its own ruled row, under the title, as its own blue target; the
  // hairline closes the pair, so nothing floats between two books.
  return (
    <View style={[styles.rowGroup, t?.rule]}>
      <RuledRow icon="read" title={book.name} detail={detail} onPress={() => onOpenBook(book.id)} style={styles.rowOpen} />
      <Pressable
        onPress={onResume}
        onFocus={resume.onFocus}
        onBlur={resume.onBlur}
        accessibilityRole="button"
        accessibilityLabel={`Resume ${book.resume}`}
        style={({ pressed }) => [styles.resume, styles.rowResume, pressed && styles.pressed, resume.focused && [styles.focused, t?.focused]]}
      >
        <Mark d={BOOKMARK} color={t?.bookmark ?? tokens.color.thread} filled />
        <Text style={[styles.resumeLabel, t?.current]}>{`Resume ${book.resume}`}</Text>
      </Pressable>
    </View>
  );
}

export function BookShelf({ books, layout, onOpenBook, onResume, header, footer }: BookShelfProps) {
  const { width, fontScale } = useWindowDimensions();
  const paneFocusable = usePaneFocusable();
  const columns = shelfColumns(layout, width, fontScale);
  return (
    <FlatList
      // Columns can't change on a mounted list, so each layout and column count is its own list.
      key={`${layout}-${columns}`}
      data={books}
      keyExtractor={(book) => book.id}
      numColumns={columns}
      columnWrapperStyle={columns === 2 ? styles.shelfRow : undefined}
      renderItem={({ item }) =>
        layout === 'list' ? (
          <Row book={item} onOpenBook={onOpenBook} onResume={onResume} />
        ) : (
          <Volume book={item} singleColumn={columns === 1} onOpenBook={onOpenBook} onResume={onResume} />
        )
      }
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      initialNumToRender={6}
      windowSize={5}
      scrollEnabled={paneFocusable}
      contentContainerStyle={styles.content}
      style={styles.fill}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingTop: tokens.space[4], paddingBottom: tokens.space[6] },
  // The mockup's shelf: two columns with a 21 pt gutter and 24 pt between rows.
  shelfRow: { columnGap: 21, marginBottom: tokens.space[6] },
  volume: { flex: 1, minWidth: 0 },
  singleVolume: { marginBottom: tokens.space[6] },
  coverTarget: { minHeight: tokens.control.minTarget, borderRadius: tokens.radius.input },
  pressed: { opacity: 0.8 },
  focused: {
    outlineWidth: 2,
    outlineStyle: 'solid',
    outlineColor: tokens.color.focus,
    outlineOffset: 2,
  },
  title: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 22,
    lineHeight: 24,
    letterSpacing: -0.65,
    color: tokens.color.ink,
    marginTop: 14,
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
  detail: { fontFamily: tokens.font.display, fontSize: 12, color: tokens.color.ink60 },
  current: { fontFamily: tokens.font.display, color: tokens.color.thread, fontWeight: '600' },
  // The list's resume line sits under the row's title (past its 21 pt icon and gap) and takes the row's closing rule.
  rowGroup: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tokens.color.ink15, paddingBottom: tokens.space[2] },
  rowOpen: { borderBottomWidth: 0, paddingBottom: tokens.space[1] },
  rowResume: { marginLeft: 21 + tokens.space[3] + 1 },
  resumeLabel: { fontFamily: tokens.font.display, fontSize: 14, fontWeight: '600', color: tokens.color.thread },
});

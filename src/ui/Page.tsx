import { type ReactNode, type Ref, type RefObject, useRef } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppearance } from './Appearance';
import { IconButton } from './controls';
import { LineIcon } from './LineIcon';
import { usePaneFocusable } from './paneFocus';
import { ReaderPalette, useReaderPalette } from './readerPalette';
import { tokens } from './tokens';

// The shared page (docs/plans/interface-audit S02). One owner of the safe
// area, a column no wider than the reading measure, a header with a Back
// target, a scrolling body, and fixed controls that sit above the keyboard and
// the bottom inset and grow when their labels wrap.

/**
 * The grounds a page can stand on. The reader ground takes the reading light's
 * palette where the reader provides one (S11b, ./readerPalette); the others are fixed.
 */
export type PageTone = 'paper' | 'reader' | 'review';

const GROUND: Record<PageTone, string> = {
  paper: tokens.color.paper,
  reader: tokens.color.readerPaper,
  review: tokens.color.reviewInk,
};

const INK: Record<PageTone, string> = {
  paper: tokens.color.ink,
  reader: tokens.color.ink,
  review: tokens.color.reversed,
};

type FocusTarget = View | Text;

/** Move screen-reader focus to a node, if it is mounted. */
export function focusOn(ref: RefObject<FocusTarget | null> | null | undefined) {
  const node = ref?.current;
  if (!node) return;
  const handle = findNodeHandle(node);
  if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
}

/**
 * The opener of a layer keeps this ref; when the layer closes, `returnFocus()`
 * puts focus back on it. Pass `opener` as the control's `ref` and as a Sheet's
 * `returnFocusRef`.
 */
export function useFocusReturn() {
  const opener = useRef<View>(null);
  return { opener, returnFocus: () => focusOn(opener) };
}

interface PageHeaderProps {
  title: string;
  /** Shows a Back target that closes the current layer. */
  onBack?: () => void;
  backLabel?: string;
  /** Trailing actions, each its own 44 pt control. */
  right?: ReactNode;
  /** The title node, so an opener can move focus here on show. */
  titleRef?: Ref<Text>;
  tone?: PageTone;
  /** study-notes S01 (plates A04, A13): the Back chevron in the reading light's accent, not ink. */
  backAccent?: boolean;
}

/** A page's top bar: Back, a wrapping title, and its own actions. */
export function PageHeader({ title, onBack, backLabel = 'Back', right, titleRef, tone = 'paper', backAccent = false }: PageHeaderProps) {
  const palette = useReaderPalette();
  const ink = tone !== 'review' && palette ? palette.ink : INK[tone];
  const backInk = backAccent && tone !== 'review' && palette ? palette.accent : ink;
  return (
    <View style={styles.header}>
      {onBack ? (
        <IconButton accessibilityLabel={backLabel} onPress={onBack}>
          <LineIcon name="back" color={backInk} />
        </IconButton>
      ) : (
        <View style={styles.headerSpacer} />
      )}
      <Text ref={titleRef} style={[styles.headerTitle, { color: ink }]} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.headerRight}>{right ?? <View style={styles.headerSpacer} />}</View>
    </View>
  );
}

interface ActionBarProps {
  children: ReactNode;
  /** A short line above the actions: what they do, or why one is unavailable. */
  note?: ReactNode;
  tone?: PageTone;
}

/** The fixed controls under a page body. Its actions stack and grow; the Page adds the bottom inset. */
export function ActionBar({ children, note, tone = 'paper' }: ActionBarProps) {
  const reader = useReaderPalette();
  const palette = tone !== 'review' ? reader : null;
  return (
    <View style={[styles.bar, tone === 'review' ? styles.barReview : null, palette && { borderTopColor: palette.rule }]}>
      {note ? (
        <Text style={[styles.barNote, tone === 'review' ? styles.barNoteReview : null, palette && { color: palette.muted }]}>{note}</Text>
      ) : null}
      {children}
    </View>
  );
}

interface PageProps {
  children: ReactNode;
  /** Usually a <PageHeader>. Sits under the top inset and never scrolls away. */
  header?: ReactNode;
  /** Usually an <ActionBar>. Stays above the keyboard and the bottom inset. */
  footer?: ReactNode;
  tone?: PageTone;
  /** False for a body that lays itself out, such as a review card. */
  scroll?: boolean;
  scrollRef?: Ref<ScrollView>;
  /** False while a press-and-hold in the body needs the touch (Settings' reset hold). */
  scrollEnabled?: boolean;
  /** The body's own padding; the column width and gutter are the Page's. */
  contentStyle?: StyleProp<ViewStyle>;
  /** The body's scroll offset as it moves (page-transitions S03: Settings keeps its index's place). */
  onScroll?: (y: number) => void;
  /** Where a newly mounted body starts scrolled to, set once its content is laid out. */
  initialScroll?: number;
}

/**
 * The colour a Page of this tone paints its ground: what shows behind
 * anything on it (S14 memory: a thumbnail is filled with exactly this).
 */
export function usePageGround(tone: PageTone = 'paper'): string {
  const palette = useReaderPalette();
  const { reviewGround } = useAppearance();
  return tone === 'review' ? reviewGround : palette ? palette.paper : GROUND[tone];
}

/** A full page: the one owner of safe-area insets for whatever it holds. */
export function Page({ children, header, footer, tone = 'paper', scroll = true, scrollRef, scrollEnabled, contentStyle, onScroll, initialScroll = 0 }: PageProps) {
  const insets = useSafeAreaInsets();
  const paneFocusable = usePaneFocusable();
  // The start offset is applied once, on the first content layout (contentOffset alone is unreliable on Android).
  const own = useRef<ScrollView | null>(null);
  const placed = useRef(initialScroll <= 0);
  const start = useRef(initialScroll);
  const setScroll = (node: ScrollView | null) => {
    own.current = node;
    if (typeof scrollRef === 'function') scrollRef(node);
    else if (scrollRef) (scrollRef as { current: ScrollView | null }).current = node;
  };
  const ground = usePageGround(tone);
  const sides = { paddingLeft: insets.left, paddingRight: insets.right };
  const body = (
    <View style={[styles.column, styles.body, contentStyle]}>{children}</View>
  );
  const page = (
    <KeyboardAvoidingView
      style={[styles.page, sides, { backgroundColor: ground, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {header ? <View style={styles.column}>{header}</View> : null}
      {scroll ? (
        <ScrollView
          ref={setScroll}
          style={styles.fill}
          contentOffset={start.current > 0 ? { x: 0, y: start.current } : undefined}
          onContentSizeChange={() => {
            if (placed.current) return;
            placed.current = true;
            own.current?.scrollTo({ y: start.current, animated: false });
          }}
          onScroll={onScroll ? (e) => onScroll(e.nativeEvent.contentOffset.y) : undefined}
          scrollEventThrottle={onScroll ? 32 : undefined}
          contentContainerStyle={[styles.scrollContent, footer ? null : { paddingBottom: insets.bottom }]}
          keyboardShouldPersistTaps="handled"
          focusable={paneFocusable}
          scrollEnabled={(scrollEnabled ?? true) && paneFocusable}
        >
          {body}
        </ScrollView>
      ) : (
        <View style={[styles.fill, footer ? null : { paddingBottom: insets.bottom }]}>{body}</View>
      )}
      {footer ? (
        <View style={[styles.column, { paddingBottom: insets.bottom }]}>
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
  // Review keeps its own reversed ink/ground; paper and reader pages follow the reading light (edition-fidelity F6).
  return tone === 'review' ? <ReaderPalette.Provider value={null}>{page}</ReaderPalette.Provider> : page;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  fill: { flex: 1 },
  column: {
    width: '100%',
    maxWidth: tokens.reading.measure + tokens.reading.gutter * 2,
    alignSelf: 'center',
  },
  body: {
    flexGrow: 1,
    paddingHorizontal: tokens.reading.gutter,
  },
  scrollContent: { flexGrow: 1 },
  header: {
    minHeight: tokens.control.minTarget + tokens.space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[1],
    paddingHorizontal: tokens.space[3],
  },
  headerSpacer: { width: tokens.control.minTarget },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 19,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    minWidth: tokens.control.minTarget,
  },
  bar: {
    gap: tokens.space[2],
    paddingTop: tokens.space[3],
    paddingBottom: tokens.space[4],
    paddingHorizontal: tokens.reading.gutter,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: tokens.color.ink15,
  },
  barReview: {
    borderTopWidth: 0,
  },
  barNote: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    color: tokens.color.ink60,
  },
  barNoteReview: {
    color: tokens.color.reviewMuted,
  },
});

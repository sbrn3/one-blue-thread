import { useMemo, useRef, useState } from 'react';
import { Pressable, type ScrollView, StyleSheet, Text, View } from 'react-native';
import { bookName } from '../../text/canon';
import { bundledChapterCount } from '../../text';
import { BookCover } from '../../ui/art/Binding';
import { chapterLabel } from '../../ui/BookPicker';
import { LabelledField, RuledRow } from '../../ui/controls';
import { LineIcon } from '../../ui/LineIcon';
import { Page, PageHeader } from '../../ui/Page';
import { Sheet } from '../../ui/Sheet';
import { tokens } from '../../ui/tokens';
import { OnboardingScreen } from '../OnboardingScreen';
import { startingPoints } from '../startingPoints';

interface BookListProps {
  query: string;
  onQuery: (query: string) => void;
  /** A book (chapter 1) or a reference (its chapter): straight on to the first reading. */
  onPick: (book: string, chapter: number) => void;
  onBack: () => void;
}

// edition-fidelity F3 — "Choose a book": a book-or-reference field over the
// canon. Each row leads straight on to the first reading; there is no
// selection to confirm, so no Next. One book: a second is never asked for
// here, and when this book ends the reader chooses the next.
export function BookListScreen({ query, onQuery, onPick, onBack }: BookListProps) {
  const points = useMemo(() => startingPoints(query), [query]);
  const submit = () => {
    if (points.length === 1) onPick(points[0].book, points[0].chapter);
  };
  return (
    <OnboardingScreen title="Choose a book" onBack={onBack}>
      <LabelledField
        label="Book or reference"
        placeholder="Try Mark 4:39"
        value={query}
        onChangeText={onQuery}
        onSubmitEditing={submit}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="go"
        style={styles.field}
      />
      {query.trim() ? null : <Text style={styles.intro}>Choose where to start. You can change books at any time.</Text>}
      {points.length === 0 ? (
        <Text style={styles.none} accessibilityLiveRegion="polite">
          No book or reference matches. Try a book name or a reference like Mark 4:39.
        </Text>
      ) : (
        <View style={styles.list}>
          {points.map((p) => (
            <RuledRow key={p.key} icon="read" title={p.title} detail={p.detail} onPress={() => onPick(p.book, p.chapter)} />
          ))}
        </View>
      )}
    </OnboardingScreen>
  );
}

interface FirstReadingProps {
  book: string;
  chapter: number | null;
  translation: 'niv' | 'nlt' | null;
  onChapter: (chapter: number) => void;
  onTranslation: (translation: 'niv' | 'nlt' | null) => void;
  onOpen: () => void;
  onBack: () => void;
  /** Why the reading did not open, if it did not. */
  error?: string | null;
}

const TRANSLATIONS: ReadonlyArray<{
  value: 'niv' | 'nlt' | null;
  title: string;
  detail: string;
  summary: string;
}> = [
  { value: null, title: 'World English Bible (WEB)', detail: 'Public domain · Always offline', summary: 'World English Bible · Offline' },
  { value: 'niv', title: 'NIV', detail: 'New International Version', summary: 'NIV · Fetches online' },
  { value: 'nlt', title: 'NLT', detail: 'New Living Translation', summary: 'NLT · Fetches online' },
];

/** Rows in the chapter and translation lists are this tall at the default text size, so the list can open at the chosen one. */
const CHAPTER_ROW = 52;

// edition-fidelity F3 — "Your first reading": the cover, the starting chapter
// as one select that opens the chapter list, the translation selector (WEB,
// NIV, or NLT — zero network required during onboarding), and the blue Open.
// Nothing is written until Open.
export function FirstReadingScreen({
  book,
  chapter,
  translation,
  onChapter,
  onTranslation,
  onOpen,
  onBack,
  error,
}: FirstReadingProps) {
  const count = bundledChapterCount(book);
  // A book with no bundled text offers no chapter, so it cannot be opened.
  const available = count > 0;
  const [listOpen, setListOpen] = useState(false);
  const [translationOpen, setTranslationOpen] = useState(false);
  const selectRef = useRef<View>(null);
  const titleRef = useRef<Text>(null);
  const translationRef = useRef<View>(null);
  const translationTitleRef = useRef<Text>(null);
  const scrollRef = useRef<ScrollView>(null);
  const chosenTranslation = TRANSLATIONS.find((item) => item.value === translation) ?? TRANSLATIONS[0];
  const label = chapter ? chapterLabel(book, chapter) : 'Choose a chapter';
  const choose = (c: number) => {
    onChapter(c);
    setListOpen(false);
  };
  const chooseTranslation = (next: 'niv' | 'nlt' | null) => {
    onTranslation(next);
    setTranslationOpen(false);
  };
  const showList = () => {
    // Open at the chosen chapter, a row or two from the top.
    if (chapter && chapter > 3) scrollRef.current?.scrollTo({ y: (chapter - 3) * CHAPTER_ROW, animated: false });
  };
  return (
    <OnboardingScreen
      title="Your first reading"
      primaryLabel={chapter ? `Open ${chapterLabel(book, chapter)}` : 'Choose a chapter'}
      primaryDisabled={!chapter || !available}
      onPrimary={onOpen}
      onBack={onBack}
      note={error}
    >
      <View style={styles.confirm}>
        <BookCover book={book} width={150} />
        <Text style={styles.name}>{bookName(book)}</Text>
        <Text style={styles.small}>{chosenTranslation.summary}</Text>
      </View>
      {available ? (
        <>
          <Text style={styles.label} importantForAccessibility="no" accessibilityElementsHidden>
            Starting chapter
          </Text>
          {/* A select: one row at tokens.control.minTarget or more that opens the chapter list. */}
          <Pressable
            ref={selectRef}
            onPress={() => setListOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Starting chapter, ${label}`}
            accessibilityHint="Opens the list of chapters"
            style={({ pressed }) => [styles.select, pressed && styles.pressed]}
          >
            <Text style={styles.selectText}>{label}</Text>
            <LineIcon name="down" size={17} color={tokens.color.ink} />
          </Pressable>
        </>
      ) : (
        <Text style={styles.none}>This book isn’t available offline. Choose another.</Text>
      )}
      <Pressable
        ref={translationRef}
        onPress={() => setTranslationOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Bible translation, ${chosenTranslation.title}`}
        accessibilityHint="Opens the list of translations"
        style={({ pressed }) => [styles.info, pressed && styles.pressed]}
      >
        <LineIcon name="read" size={21} color={tokens.color.thread} />
        <View style={styles.infoCopy}>
          <Text style={styles.infoTitle}>Bible translation</Text>
          <Text style={styles.infoDetail}>{chosenTranslation.title}</Text>
        </View>
        <LineIcon name="next" size={17} color={tokens.color.ink60} />
      </Pressable>

      <Sheet
        visible={listOpen}
        onRequestClose={() => setListOpen(false)}
        onShow={showList}
        initialFocusRef={titleRef}
        returnFocusRef={selectRef}
      >
        <Page
          scrollRef={scrollRef}
          header={<PageHeader title="Starting chapter" onBack={() => setListOpen(false)} backLabel="Close" titleRef={titleRef} />}
        >
          {Array.from({ length: count }, (_, i) => i + 1).map((c) => {
            const on = chapter === c;
            return (
              <Pressable
                key={c}
                onPress={() => choose(c)}
                accessibilityRole="button"
                accessibilityLabel={chapterLabel(book, c)}
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [styles.chapterRow, pressed && styles.rowPressed]}
              >
                <Text style={[styles.chapterText, on && styles.chapterTextOn]}>{chapterLabel(book, c)}</Text>
                {on ? <LineIcon name="check" size={19} color={tokens.color.thread} /> : null}
              </Pressable>
            );
          })}
        </Page>
      </Sheet>

      <Sheet
        visible={translationOpen}
        onRequestClose={() => setTranslationOpen(false)}
        initialFocusRef={translationTitleRef}
        returnFocusRef={translationRef}
      >
        <Page
          header={
            <PageHeader
              title="Bible translation"
              onBack={() => setTranslationOpen(false)}
              backLabel="Close"
              titleRef={translationTitleRef}
            />
          }
        >
          {TRANSLATIONS.map((item) => {
            const on = translation === item.value;
            return (
              <Pressable
                key={item.value ?? 'web'}
                onPress={() => chooseTranslation(item.value)}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}, ${item.detail}`}
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [styles.translationRow, pressed && styles.rowPressed]}
              >
                <View style={styles.infoCopy}>
                  <Text style={[styles.chapterText, on && styles.chapterTextOn]}>{item.title}</Text>
                  <Text style={styles.infoDetail}>{item.detail}</Text>
                </View>
                {on ? <LineIcon name="check" size={19} color={tokens.color.thread} /> : null}
              </Pressable>
            );
          })}
          <Text style={styles.translationNote}>ESV is available later in Settings with a free key.</Text>
        </Page>
      </Sheet>
    </OnboardingScreen>
  );
}

const styles = StyleSheet.create({
  field: { marginTop: tokens.space[2] },
  intro: {
    fontFamily: tokens.font.display,
    fontSize: 15,
    lineHeight: 22,
    color: tokens.color.ink60,
    marginTop: tokens.space[4],
    marginBottom: tokens.space[2],
  },
  list: { marginTop: tokens.space[2], marginBottom: tokens.space[6] },
  none: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    lineHeight: 20,
    color: tokens.color.ink60,
    paddingVertical: tokens.space[4],
  },
  confirm: { alignItems: 'center', marginTop: tokens.space[3], marginBottom: tokens.space[6] },
  name: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1.4,
    color: tokens.color.ink,
    marginTop: tokens.space[6],
    marginBottom: tokens.space[2],
    textAlign: 'center',
  },
  small: { fontFamily: tokens.font.display, fontSize: 13, color: tokens.color.ink60 },
  label: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 15,
    color: tokens.color.ink,
    marginBottom: tokens.space[2],
  },
  select: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space[3],
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[3],
    borderWidth: 1,
    borderColor: tokens.color.edge,
    borderRadius: tokens.radius.control,
    marginBottom: tokens.space[3],
  },
  selectText: { flexShrink: 1, fontFamily: tokens.font.display, fontWeight: '500', fontSize: 16, color: tokens.color.ink },
  pressed: { opacity: 0.7 },
  // RuledRow's measure, with no chevron: first run has only the bundled WEB to choose.
  info: {
    minHeight: tokens.control.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3] + 1,
    paddingTop: tokens.space[4],
    paddingBottom: tokens.space[4] - 1,
  },
  infoCopy: { flex: 1, minWidth: 0, gap: tokens.space[1] },
  infoTitle: {
    fontFamily: tokens.font.display,
    fontWeight: '500',
    fontSize: 16,
    letterSpacing: -0.25,
    lineHeight: 22,
    color: tokens.color.ink,
  },
  infoDetail: { fontFamily: tokens.font.display, fontSize: 13, lineHeight: 18, color: tokens.color.ink60 },
  chapterRow: {
    minHeight: CHAPTER_ROW,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: tokens.color.ink15,
  },
  rowPressed: { backgroundColor: tokens.color.markSoft },
  chapterText: { flexShrink: 1, fontFamily: tokens.font.display, fontSize: 16, color: tokens.color.ink },
  chapterTextOn: { fontFamily: tokens.font.display, fontWeight: '600', color: tokens.color.thread },
  translationRow: {
    minHeight: CHAPTER_ROW,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space[3],
    paddingVertical: tokens.space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: tokens.color.ink15,
  },
  translationNote: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    lineHeight: 19,
    color: tokens.color.ink60,
    marginTop: tokens.space[4],
  },
});

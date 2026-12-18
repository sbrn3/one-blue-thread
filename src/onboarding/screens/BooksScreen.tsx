import { StyleSheet, Text, View } from 'react-native';
import { bookName } from '../../text/canon';
import { bundledChapterCount } from '../../text';
import { BookCover } from '../../ui/art/Binding';
import { BookPicker, ChapterGrid, chapterLabel } from '../../ui/BookPicker';
import { tokens } from '../../ui/tokens';
import { OnboardingScreen } from '../OnboardingScreen';

interface BooksScreenProps {
  /** Choosing the book, then its starting chapter. */
  phase: 'book' | 'chapter';
  book: string | null;
  chapter: number | null;
  onBook: (book: string) => void;
  onChapter: (chapter: number) => void;
  /** From the book list: on to the chapter. From the chapter: open the reading. */
  onNext: () => void;
  onBack: () => void;
  /** Why the reading did not open, if it did not. */
  error?: string | null;
}

// interface-audit S16 — the shared book search, then an illustrated
// confirmation of the chosen book with its chapters. One book; a second is
// never asked for here: when this book ends, the reader chooses the next.
export function BooksScreen({ phase, book, chapter, onBook, onChapter, onNext, onBack, error }: BooksScreenProps) {
  if (phase === 'book' || !book) {
    return (
      <OnboardingScreen
        title="Choose a book"
        sub="Choose where to start. You can change books at any time."
        primaryLabel="Next"
        primaryDisabled={!book}
        onPrimary={onNext}
        onBack={onBack}
      >
        <BookPicker selected={book} onSelect={onBook} />
      </OnboardingScreen>
    );
  }

  // A book with no bundled text offers no chapter, so it cannot be opened.
  const available = bundledChapterCount(book) > 0;
  return (
    <OnboardingScreen
      title="Your first reading"
      primaryLabel={chapter ? `Open ${chapterLabel(book, chapter)}` : 'Choose a chapter'}
      primaryDisabled={!chapter || !available}
      onPrimary={onNext}
      onBack={onBack}
      note={error}
    >
      <View style={styles.confirm}>
        <BookCover book={book} width={150} />
        <Text style={styles.name}>{bookName(book)}</Text>
        <Text style={styles.small}>World English Bible · Offline</Text>
      </View>
      <Text style={styles.label}>Starting chapter</Text>
      <ChapterGrid book={book} selected={chapter} onSelect={onChapter} />
    </OnboardingScreen>
  );
}

const styles = StyleSheet.create({
  confirm: { alignItems: 'center', marginTop: tokens.space[2], marginBottom: tokens.space[6] },
  name: {
    fontFamily: tokens.font.scripture,
    fontSize: 32,
    lineHeight: 38,
    color: tokens.color.ink,
    marginTop: tokens.space[6],
    marginBottom: tokens.space[1],
    textAlign: 'center',
  },
  small: { fontFamily: tokens.font.display, fontSize: 13, color: tokens.color.ink60 },
  label: { fontFamily: tokens.font.display, fontWeight: '700', fontSize: 14, color: tokens.color.ink },
});

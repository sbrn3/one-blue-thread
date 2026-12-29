import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { contentsFor, type Headnote } from '../headnote';
import type { SqlDb } from '../log/db';
import { bookName } from '../text/canon';
import { Contents } from '../ui/Contents';
import { Ornament } from '../ui/Ornament';
import { OverviewLink } from '../ui/OverviewLink';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  backText: { color: p.muted },
  book: { color: p.accent },
  label: { color: p.muted },
  empty: { color: p.muted },
}));

interface BookReadingsProps {
  db: SqlDb;
  book: string;
  /** Bumped when a headnote may have changed (a chapter above it closed, or the headnote epoch moved). */
  refreshKey: number;
  /** Opens the sealed day a headnote came from. */
  onOpen: (headnote: Headnote) => void;
}

interface BookContentsProps extends BookReadingsProps {
  onBack: () => void;
}

function monthYear(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

/**
 * A book's readings (docs/plans/bibleproject-book-videos, interface-audit
 * S13): its overview, then its contents, one per reading, newest first. Each
 * reading stays separate and keeps its gaps; a headnote opens the sealed day
 * it came from. It re-reads whenever `refreshKey` moves, so a page returned to
 * shows what was edited above it. No frame of its own: the Library's book
 * page and reading history's book screen each host it.
 */
export function BookReadings({ db, book, refreshKey, onOpen }: BookReadingsProps) {
  const t = readerTone(useReaderPalette());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const readings = useMemo(() => contentsFor(db, book), [db, book, refreshKey]);
  const withHeadnotes = readings.filter((r) => r.hasHeadnotes);
  return (
    <View style={styles.readings}>
      <OverviewLink book={book} lead="" />
      {withHeadnotes.length === 0 ? (
        <Text style={[styles.empty, t?.empty]}>No headnotes in {bookName(book)} yet.</Text>
      ) : (
        withHeadnotes.map((r, i) => (
          <View key={`${r.startedOn}-${i}`} style={styles.reading}>
            <Text style={[styles.label, t?.label]}>
              Contents · {monthYear(r.startedOn)}
              {i > 0 ? ' · earlier reading' : r.finished ? '' : ' · reading now'}
            </Text>
            <Contents rows={r.rows} onOpen={onOpen} />
          </View>
        ))
      )}
    </View>
  );
}

/**
 * Reading history → a book: its readings under the book's name, with Back to
 * the list. A screen inside HistoryModal's one stack, never a Modal of its own
 * (test/ui-contracts.test.ts).
 */
export function BookContents({ db, book, refreshKey, onBack, onOpen }: BookContentsProps) {
  const t = readerTone(useReaderPalette());
  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to reading history" style={styles.back}>
          <Text style={[styles.backText, t?.backText]}>‹ History</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Ornament kind="head" />
        <Text style={[styles.book, t?.book]} accessibilityRole="header">
          {bookName(book)}
        </Text>
        <BookReadings db={db} book={book} refreshKey={refreshKey} onOpen={onOpen} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingBottom: tokens.space[2] },
  back: { minHeight: tokens.control.minTarget, justifyContent: 'center' },
  backText: { fontFamily: tokens.font.mono, fontSize: 13, color: tokens.color.ink40 },
  scroll: { paddingBottom: tokens.space[12], gap: tokens.space[2] },
  readings: { gap: tokens.space[2] },
  book: {
    fontFamily: tokens.font.display,
    fontWeight: '800',
    fontSize: 34,
    lineHeight: 38,
    color: tokens.color.thread,
  },
  reading: { marginTop: tokens.space[4], gap: tokens.space[2] },
  label: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
    color: tokens.color.ink40,
  },
  empty: { fontFamily: tokens.font.display, fontSize: 14, color: tokens.color.ink40, paddingVertical: tokens.space[4] },
});

import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import type { QuickPick } from '../library/nextBook';
import { makeReading, previewReadingChange, type ReadingChangeResult } from '../state/session';
import { bundledChapterCount } from '../text';
import { bookName } from '../text/canon';
import { BookPicker } from '../ui/BookPicker';
import { ActionButton } from '../ui/controls';
import { focusOn } from '../ui/Page';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  title: { color: p.ink },
  chosen: { color: p.ink },
  muted: { color: p.muted },
  message: { color: p.accent },
}));

/** The one button's text: "Start Ruth", or "Continue Genesis at chapter 12" for a book partly read. */
export function nextBookLabel(book: string, chapter: number): string {
  return chapter > 1 ? `Continue ${bookName(book)} at chapter ${chapter}` : `Start ${bookName(book)}`;
}

interface NextBookProps {
  /** The book just finished: never offered here (#116, never reopened at chapter 1 by this page). */
  finishedBook: string;
  /** The chapter a book continues at (change-book's resumeChapter, read from the log). */
  resumeAt: (book: string) => number;
  /** end-of-book S02: a few ideas for after `finishedBook`, each with its reason (quickPicks, read from the log). */
  quickPicksFor: (finishedBook: string) => QuickPick[];
  /** After the choice is made: staged for the next day on the sealed day, else today's reading. */
  onChosen?: (result: Extract<ReadingChangeResult, { ok: true }>) => void;
  /** The page's own question is its header (Read's 'choosing' page); in the journal it is a section label. */
  asPage?: boolean;
}

/**
 * end-of-book S01 — "What will you read next?". Nothing is selected for the
 * reader. The choice goes through the one door (previewReadingChange →
 * makeReading): on the sealed day it is staged for the next reading day; on a
 * later day it opens at once. A refusal or a chapter that won't load leaves the
 * question up, says why under the button, and writes nothing.
 */
export function NextBook({ finishedBook, resumeAt, quickPicksFor, onChosen, asPage = false }: NextBookProps) {
  const t = readerTone(useReaderPalette());
  // Nothing is selected for the reader: the picks are ideas, and selection starts empty.
  const [selected, setSelected] = useState<string | null>(null);
  const picks = useMemo(() => quickPicksFor(finishedBook), [quickPicksFor, finishedBook]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  const chapter = selected ? resumeAt(selected) : 1;
  // Once a book is chosen the list gives way to its action, in place (as MakeReadingAction's
  // idle → confirm does), so the button is never 66 rows below the tap. TalkBack lands on it.
  // Focus waits for the button's own first layout: an effect ran before the native view
  // existed, and Android then moved focus off the unmounted row to the page's first control
  // (the settings gear). Once per choice, a frame after layout, so it lands after that move.
  const actionRef = useRef<View>(null);
  const focusPending = useRef(false);
  const focusAction = () => {
    if (!focusPending.current) return;
    focusPending.current = false;
    requestAnimationFrame(() => {
      if (alive.current) focusOn(actionRef);
    });
  };

  const fail = (text: string) => {
    setMessage(text);
    AccessibilityInfo.announceForAccessibility(text);
  };
  const choose = () => {
    if (!selected || saving) return;
    const target = { book: selected, chapter };
    const preview = previewReadingChange(target);
    if (!preview.ok) {
      fail(preview.message);
      return;
    }
    setSaving(true);
    setMessage(null);
    void makeReading(target, preview.token)
      .then((result) => {
        if (!alive.current) return;
        setSaving(false);
        if (!result.ok) fail(result.message);
        else onChosen?.(result);
      })
      .catch(() => {
        if (!alive.current) return;
        setSaving(false);
        fail(`Couldn’t open ${bookName(selected)}. Nothing was changed.`);
      });
  };

  return (
    <View style={styles.block}>
      <Text style={[asPage ? styles.pageTitle : styles.title, t?.title]} accessibilityRole="header">
        What will you read next?
      </Text>
      {selected ? (
        <View style={styles.chosenBlock}>
          <Text style={[styles.chosen, t?.chosen]}>{bookName(selected)}</Text>
          <Text style={[styles.chosenSub, t?.muted]}>
            {bundledChapterCount(selected)} {bundledChapterCount(selected) === 1 ? 'chapter' : 'chapters'}
          </Text>
          <View onLayout={focusAction}>
            <ActionButton ref={actionRef} label={nextBookLabel(selected, chapter)} onPress={choose} busy={saving} style={styles.button} />
          </View>
          <ActionButton
            label="Choose another book"
            variant="link"
            disabled={saving}
            onPress={() => {
              setSelected(null);
              setMessage(null);
            }}
          />
        </View>
      ) : (
        <BookPicker
          excludeId={finishedBook}
          picks={picks}
          picksHeading="A few ideas"
          selected={selected}
          onSelect={(id) => {
            focusPending.current = true;
            setSelected(id);
            setMessage(null);
          }}
        />
      )}
      {message ? (
        <Text style={[styles.message, t?.message]} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { width: '100%', gap: tokens.space[2] },
  title: { fontFamily: tokens.font.display, fontWeight: '700', fontSize: 17, lineHeight: 23, color: tokens.color.ink },
  pageTitle: { fontFamily: tokens.font.display, fontWeight: '800', fontSize: 26, lineHeight: 32, color: tokens.color.ink },
  // Set from the heading's left edge, as MakeReadingAction's confirm on a book's page: text left, the action across the column.
  button: { marginTop: tokens.space[2] },
  chosenBlock: { gap: tokens.space[1], paddingTop: tokens.space[2] },
  chosen: { fontFamily: tokens.font.display, fontWeight: '700', fontSize: 20, lineHeight: 26, color: tokens.color.ink, textAlign: 'left' },
  chosenSub: { fontFamily: tokens.font.display, fontSize: 13, lineHeight: 18, color: tokens.color.ink, textAlign: 'left' },
  message: { fontFamily: tokens.font.display, fontSize: 14, lineHeight: 20, textAlign: 'left', color: tokens.color.ink },
});

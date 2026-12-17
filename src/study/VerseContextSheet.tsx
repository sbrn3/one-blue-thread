import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Passage } from '../log/types';
import { bookName } from '../text/canon';
import { useAppearance } from '../ui/Appearance';
import { useMotion } from '../ui/motion';
import { tokens, type LightPalette } from '../ui/tokens';
import { ResourceText } from './ResourceText';
import { STUDY_ATTRIBUTION } from './provider';
import type { DictionaryArticle, StudyResource, VerseLookup } from './types';

/** A note the reader kept on these verses, by its own id. */
export interface VerseNote {
  id: number;
  /** "4:6–7" */
  range: string;
  text: string;
}

interface Props {
  verse: VerseLookup | null;
  resources: StudyResource[];
  bookResources: StudyResource[];
  related: DictionaryArticle[];
  /** Opened from a term in the text: the sheet starts on that article, with the verse beneath it. */
  initialArticleId?: string | null;
  /** Looks up a linked article, for the sheet's own drill-down. */
  articleFor: (articleId: string) => DictionaryArticle | null;
  remembered: Passage[];
  preview?: { start: number; end: number } | null;
  /** The verse or selected range is bookmarked. */
  bookmarked: boolean;
  /** That exact range is already in Memory. */
  inMemory: boolean;
  notes: VerseNote[];
  /** The last action's outcome, with its undo when it has one. */
  status?: { text: string; undo?: () => void } | null;
  onClose: () => void;
  /** Later: keep it as a reading mark for the end of the book (and Memory's Later). */
  onLater: () => void;
  onSelectPassage: () => void;
  /** Add to Memory, after the sheet's own preview. */
  onAddToMemory: () => void;
  onToggleBookmark: () => void;
  /** Write a new note (null) or open one by id. */
  onWriteNote: (id: number | null) => void;
  onRemove: (passage: Passage) => void;
}

const labels: Record<StudyResource['type'], string> = {
  StudyNote: 'Study note',
  ThemeNote: 'Theme',
  Profile: 'Profile',
  BookIntroSummary: 'Book summary',
  BookIntro: 'Book introduction',
};

// interface-audit S12: one local drill-down stack. The verse is the root;
// a study note, theme, profile, the book's introduction, a dictionary article
// and the Add to Memory preview each push a page. Back pops one; Close leaves.
type StudyPage =
  | { kind: 'verse' }
  | { kind: 'resource'; id: string }
  | { kind: 'book' }
  | { kind: 'article'; id: string }
  | { kind: 'memory' };

/** The sheet's colours in the reading light (S11b): it rises over the reader, so it stands on the same page. */
function toneFor(p: LightPalette) {
  return {
    sheet: { backgroundColor: p.paper, borderColor: p.rule },
    rule: { borderColor: p.rule },
    ink: { color: p.ink },
    muted: { color: p.muted },
    accent: { color: p.accent },
    fill: { backgroundColor: p.accent },
    onAccent: { color: p.onAccent },
    outline: { borderColor: p.accent },
    soft: { backgroundColor: p.soft },
  };
}

export function VerseContextSheet(props: Props) {
  const { reduced } = useMotion();
  const { palette } = useAppearance();
  const t = useMemo(() => toneFor(palette), [palette]);
  const closeRef = useRef<View>(null);
  const { verse, resources, bookResources, related, remembered, preview, initialArticleId, notes, status } = props;
  const rootPages = (): StudyPage[] => (initialArticleId ? [{ kind: 'verse' }, { kind: 'article', id: initialArticleId }] : [{ kind: 'verse' }]);
  const [stack, setStack] = useState<StudyPage[]>(rootPages);
  // A new verse, or a new term tapped in the text, starts a new stack.
  useEffect(() => setStack(rootPages()), [verse?.book, verse?.chapter, verse?.verse, initialArticleId]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = stack[stack.length - 1] ?? { kind: 'verse' };
  const push = (next: StudyPage) => setStack((s) => [...s, next]);
  const pop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  const back = () => (stack.length > 1 ? pop() : props.onClose());

  const focusClose = () => {
    const handle = findNodeHandle(closeRef.current);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  };

  const reference = verse ? `${bookName(verse.book)} ${verse.chapter}:${preview ? `${preview.start}–${preview.end}` : verse.verse}` : '';
  const what = preview ? 'these verses' : 'this verse';
  const openArticle = (id: string) => push({ kind: 'article', id });

  const resourceBlock = (resource: StudyResource) => (
    <View key={resource.id} style={[styles.resource, t.rule]}>
      <Text style={[styles.kicker, t.accent]}>{labels[resource.type]}</Text>
      <Text accessibilityRole="header" style={[styles.resourceTitle, t.ink]}>
        {resource.title}
      </Text>
      {resource.versificationNote ? <Text style={[styles.muted, t.muted]}>{resource.versificationNote}</Text> : null}
      <ResourceText content={resource.content} onOpenArticle={openArticle} palette={palette} />
    </View>
  );

  const row = (label: string, a11y: string, onPress: () => void, kicker?: string) => (
    <Pressable key={a11y} accessibilityRole="button" accessibilityLabel={a11y} style={[styles.row, t.rule]} onPress={onPress}>
      {kicker ? <Text style={[styles.kicker, t.accent]}>{kicker}</Text> : null}
      <Text style={[styles.secondaryText, t.ink]}>{label}</Text>
    </Pressable>
  );

  const body = () => {
    if (page.kind === 'article') {
      const article = props.articleFor(page.id);
      return article ? (
        <View style={[styles.resource, t.rule]}>
          <Text style={[styles.kicker, t.accent]}>Bible dictionary</Text>
          <Text accessibilityRole="header" style={[styles.resourceTitle, t.ink]}>
            {article.title}
          </Text>
          <ResourceText content={article.content} onOpenArticle={openArticle} palette={palette} />
        </View>
      ) : (
        <Text style={[styles.muted, t.muted]}>This dictionary article isn&apos;t in this edition.</Text>
      );
    }
    if (page.kind === 'resource') {
      const resource = resources.find((r) => r.id === page.id);
      return resource ? resourceBlock(resource) : <Text style={[styles.muted, t.muted]}>This study note isn&apos;t linked here.</Text>;
    }
    if (page.kind === 'book') {
      return bookResources.length ? (
        <>{bookResources.map(resourceBlock)}</>
      ) : (
        <Text style={[styles.muted, t.muted]}>No book introduction is available.</Text>
      );
    }
    if (page.kind === 'memory') {
      return (
        <View style={styles.actions}>
          <Text style={[styles.section, t.muted]}>Add to Memory</Text>
          <Text style={[styles.resourceTitle, t.ink]}>{reference}</Text>
          <Text style={[styles.muted, t.muted]}>It becomes a card to review, starting today. You can remove it in Memory.</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add ${reference} to Memory`}
            style={[styles.primary, t.fill]}
            onPress={() => {
              props.onAddToMemory();
              pop();
            }}
          >
            <Text style={[styles.primaryText, t.onAccent]}>Add to Memory</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel adding to Memory" style={[styles.secondary, t.rule]} onPress={pop}>
            <Text style={[styles.secondaryText, t.ink]}>Cancel</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <>
        {status ? (
          <View style={[styles.remembered, t.soft]} accessibilityLiveRegion="polite">
            <Text style={[styles.muted, t.ink, styles.grow]}>{status.text}</Text>
            {status.undo ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Undo" style={styles.control} onPress={status.undo}>
                <Text style={[styles.controlText, t.accent]}>Undo</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <View style={styles.actions}>
          {props.inMemory ? (
            <Text style={[styles.muted, t.muted]}>In Memory</Text>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Add ${what} to Memory`}
              style={[styles.primary, t.fill]}
              onPress={() => push({ kind: 'memory' })}
            >
              <Text style={[styles.primaryText, t.onAccent]}>Add to Memory</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={`Save ${what} for later`} style={[styles.secondary, t.rule]} onPress={props.onLater}>
            <Text style={[styles.secondaryText, t.ink]}>Later</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={props.bookmarked ? `Remove the bookmark on ${what}` : `Bookmark ${what}`}
            style={[styles.secondary, t.rule]}
            onPress={props.onToggleBookmark}
          >
            <Text style={[styles.secondaryText, t.ink]}>{props.bookmarked ? 'Remove bookmark' : 'Bookmark'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Write a note on ${what}`} style={[styles.secondary, t.rule]} onPress={() => props.onWriteNote(null)}>
            <Text style={[styles.secondaryText, t.ink]}>Write a note</Text>
          </Pressable>
          {preview ? null : (
            <Pressable accessibilityRole="button" accessibilityLabel="Select a passage range" style={[styles.secondary, t.rule]} onPress={props.onSelectPassage}>
              <Text style={[styles.secondaryText, t.ink]}>Select a passage</Text>
            </Pressable>
          )}
        </View>
        {remembered.map((passage) => (
          <View key={passage.id} style={[styles.remembered, t.soft]}>
            <Text style={[styles.muted, t.muted]}>
              Saved for later: verses {passage.verse_start}–{passage.verse_end}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove this passage from Later"
              style={styles.control}
              onPress={() => props.onRemove(passage)}
            >
              <Text style={[styles.controlText, t.accent]}>Remove</Text>
            </Pressable>
          </View>
        ))}
        {notes.length ? <Text style={[styles.section, t.muted]}>Your notes</Text> : null}
        {notes.map((note) => (
          <Pressable
            key={note.id}
            accessibilityRole="button"
            accessibilityLabel={`Edit your note on ${note.range}`}
            style={[styles.row, t.rule]}
            onPress={() => props.onWriteNote(note.id)}
          >
            <Text style={[styles.kicker, t.accent]}>{note.range}</Text>
            <Text style={[styles.muted, t.ink]}>{note.text}</Text>
          </Pressable>
        ))}
        {preview ? null : (
          <>
            <Text style={[styles.section, t.muted]}>Study</Text>
            {resources.length ? (
              resources.map((resource) => row(resource.title, `Open ${labels[resource.type].toLowerCase()}: ${resource.title}`, () => push({ kind: 'resource', id: resource.id }), labels[resource.type]))
            ) : (
              <Text style={[styles.muted, t.muted]}>No Tyndale study resource is linked to this verse.</Text>
            )}
            {row('About this book', 'Open the book introduction', () => push({ kind: 'book' }))}
            <Text style={[styles.section, t.muted]}>Dictionary</Text>
            {related.length ? (
              <View style={styles.chips}>
                {related.map((article) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Open dictionary article ${article.title}`}
                    key={article.id}
                    style={[styles.chip, t.outline]}
                    onPress={() => openArticle(article.id)}
                  >
                    <Text style={[styles.chipText, t.accent]}>{article.title}</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text style={[styles.muted, t.muted]}>No exact dictionary term is linked to this verse.</Text>
            )}
          </>
        )}
      </>
    );
  };

  return (
    <Modal visible={verse !== null} transparent animationType={reduced ? 'none' : 'slide'} onShow={focusClose} onRequestClose={back}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, t.sheet]} accessibilityViewIsModal>
          <View style={[styles.head, t.rule]}>
            {stack.length > 1 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${reference}`} style={styles.control} onPress={pop}>
                <Text style={[styles.controlText, t.accent]}>Back</Text>
              </Pressable>
            ) : null}
            <Text accessibilityRole="header" style={[styles.title, t.ink, styles.grow]}>
              {reference}
            </Text>
            <Pressable ref={closeRef} accessibilityRole="button" accessibilityLabel="Close study context" style={styles.control} onPress={props.onClose}>
              <Text style={[styles.controlText, t.accent]}>Close</Text>
            </Pressable>
          </View>
          <ScrollView key={stack.length} contentContainerStyle={styles.content}>
            {body()}
            <Text style={[styles.attribution, t.muted]}>{STUDY_ATTRIBUTION}</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: tokens.color.scrim, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '88%',
    borderTopWidth: 1,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  grow: { flex: 1 },
  title: { fontFamily: tokens.font.display, fontSize: 20, fontWeight: '800' },
  control: { minHeight: tokens.control.minTarget, minWidth: tokens.control.minTarget, justifyContent: 'center', alignItems: 'center' },
  controlText: { fontFamily: tokens.font.display, fontWeight: '700' },
  content: { padding: 24, gap: 16 },
  actions: { gap: 10 },
  primary: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryText: { fontFamily: tokens.font.display, fontWeight: '800' },
  secondary: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontFamily: tokens.font.display, fontWeight: '700' },
  row: { minHeight: 48, justifyContent: 'center', gap: 4, borderTopWidth: 1, paddingTop: 10 },
  section: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginTop: 6,
  },
  muted: { fontFamily: tokens.font.display, fontSize: 14, lineHeight: 20 },
  resource: { gap: 8, borderTopWidth: 1, paddingTop: 14 },
  kicker: { fontFamily: tokens.font.mono, fontSize: 10, textTransform: 'uppercase' },
  resourceTitle: { fontFamily: tokens.font.display, fontSize: 18, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: tokens.control.minTarget,
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dotted',
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  chipText: { fontFamily: tokens.font.display, fontWeight: '700' },
  remembered: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 12,
    paddingLeft: 12,
  },
  attribution: { fontFamily: tokens.font.mono, fontSize: 10, lineHeight: 16, marginTop: 12 },
});

import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Passage } from '../log/types';
import { bookName, verseReference } from '../text/canon';
import { useAppearance } from '../ui/Appearance';
import { ActionButton, IconButton, RuledRow } from '../ui/controls';
import { LineIcon } from '../ui/LineIcon';
import { useMotion } from '../ui/motion';
import { Page, PageHeader } from '../ui/Page';
import { tokens, type LightPalette } from '../ui/tokens';
import type { StudyProvider } from '.';
import { ArticleBody, DictionarySearch } from './DictionaryLibrary';
import { resourceTitle, studyReferenceLabel } from './labels';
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
  /** The words of the verse, or of the selected range, quoted under the title. */
  verseText: string | null;
  /** "World English Bible · Public domain": the quoted text's source line. */
  source: string | null;
  resources: StudyResource[];
  bookResources: StudyResource[];
  related: DictionaryArticle[];
  /** Opened from a term in the text: the sheet starts on that article, with the verse beneath it. */
  initialArticleId?: string | null;
  /** Looks up a linked article, for the sheet's own drill-down. */
  articleFor: (articleId: string) => DictionaryArticle | null;
  /** The dictionary, for "Look up a word". */
  study: StudyProvider;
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
// the study notes, a theme or profile, the book's introduction, the
// dictionary search, an article and the Add to Memory preview each push a
// page. Back pops one; Close leaves.
//
// edition-fidelity F4: the verse and the Add to Memory preview stand as a
// bottom sheet over the reader; every other page fills the window, as the
// mockup's Study notes and Bible dictionary pages do, inside the same Modal and
// the same stack, so Back from any of them walks back to this verse.
type StudyPage =
  | { kind: 'verse' }
  | { kind: 'study' }
  | { kind: 'resource'; id: string }
  | { kind: 'book' }
  | { kind: 'search' }
  | { kind: 'article'; id: string }
  | { kind: 'memory' };

/** The sheet's colours in the reading light (S11b): it rises over the reader, so it stands on the same page. */
function toneFor(p: LightPalette) {
  return {
    sheet: { backgroundColor: p.paper, borderColor: p.accent },
    handle: { backgroundColor: p.rule },
    rule: { borderColor: p.rule },
    ink: { color: p.ink },
    muted: { color: p.muted },
    accent: { color: p.accent },
    soft: { backgroundColor: p.soft },
  };
}

export function VerseContextSheet(props: Props) {
  const { reduced } = useMotion();
  const { palette, resolved } = useAppearance();
  const t = useMemo(() => toneFor(palette), [palette]);
  const closeRef = useRef<View>(null);
  const { verse, verseText, source, resources, bookResources, related, remembered, preview, initialArticleId, notes, status } = props;
  const rootPages = (): StudyPage[] => (initialArticleId ? [{ kind: 'verse' }, { kind: 'article', id: initialArticleId }] : [{ kind: 'verse' }]);
  const [stack, setStack] = useState<StudyPage[]>(rootPages);
  const [query, setQuery] = useState('');
  // A new verse, or a new term tapped in the text, starts a new stack.
  useEffect(() => {
    setStack(rootPages());
    setQuery('');
  }, [verse?.book, verse?.chapter, verse?.verse, initialArticleId]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = stack[stack.length - 1] ?? { kind: 'verse' };
  const push = (next: StudyPage) => setStack((s) => [...s, next]);
  const pop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  const back = () => (stack.length > 1 ? pop() : props.onClose());

  const focusClose = () => {
    const handle = findNodeHandle(closeRef.current);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  };

  // "Psalm 23:2": one chapter names a psalm in the singular (text/canon).
  const reference = verse ? verseReference(verse.book, verse.chapter, preview ? preview.start : verse.verse, preview ? preview.end : verse.verse) : '';
  const what = preview ? 'these verses' : 'this verse';
  const openArticle = (id: string) => push({ kind: 'article', id });
  const notesHere = resources.filter((r) => r.type === 'StudyNote');
  const themesHere = resources.filter((r) => r.type !== 'StudyNote');

  const titleOf = (p: StudyPage): string => {
    switch (p.kind) {
      case 'verse':
      case 'memory':
        return reference;
      case 'study':
        return 'Study notes';
      case 'resource': {
        const r = resources.find((x) => x.id === p.id);
        return r ? labels[r.type] : 'Study note';
      }
      case 'book':
        return verse ? `About ${bookName(verse.book)}` : 'About this book';
      case 'search':
      case 'article':
        return 'Bible dictionary';
    }
  };
  const backTo = (p: StudyPage): string => (p.kind === 'article' ? (props.articleFor(p.id)?.title ?? 'Bible dictionary') : titleOf(p));

  const quoted = (
    <>
      {verseText ? <Text style={[styles.quotation, t.ink]}>{verseText}</Text> : null}
      {source ? <Text style={[styles.source, t.muted]}>{source}</Text> : null}
    </>
  );

  const attribution = <Text style={[styles.attribution, t.muted]}>{STUDY_ATTRIBUTION}</Text>;

  // ── the verse: a bottom sheet over the reader ─────────────────────────────
  const versePage = () => (
    <>
      {quoted}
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
      {props.inMemory ? (
        <Text style={[styles.muted, t.muted]}>In Memory</Text>
      ) : (
        <ActionButton
          label="Add to Memory"
          accessibilityLabel={`Add ${what} to Memory`}
          icon="memory"
          onPress={() => push({ kind: 'memory' })}
        />
      )}
      <View>
        {preview ? null : (
          <RuledRow icon="range" title="Select a passage" accessibilityLabel="Select a passage range" onPress={props.onSelectPassage} />
        )}
        {preview ? null : <RuledRow icon="read" title="Study notes" accessibilityLabel="Open study notes" onPress={() => push({ kind: 'study' })} />}
        <RuledRow icon="pen" title="Write a note" accessibilityLabel={`Write a note on ${what}`} onPress={() => props.onWriteNote(null)} />
        <RuledRow
          icon="save"
          title={props.bookmarked ? 'Remove bookmark' : 'Save bookmark'}
          accessibilityLabel={props.bookmarked ? `Remove the bookmark on ${what}` : `Bookmark ${what}`}
          onPress={props.onToggleBookmark}
        />
        <RuledRow icon="time" title="Later" accessibilityLabel={`Save ${what} for later`} onPress={props.onLater} style={styles.lastRow} />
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
          style={[styles.note, t.rule]}
          onPress={() => props.onWriteNote(note.id)}
        >
          <Text style={[styles.kicker, t.accent]}>{note.range}</Text>
          <Text style={[styles.muted, t.ink]}>{note.text}</Text>
        </Pressable>
      ))}
    </>
  );

  // ── Add to Memory: its preview, still on the sheet ────────────────────────
  const memoryPage = () => (
    <>
      <Text style={[styles.section, t.muted]}>Add to Memory</Text>
      <Text style={[styles.muted, t.muted]}>It becomes a card to review, starting today. You can remove it in Memory.</Text>
      <ActionButton
        label="Add to Memory"
        accessibilityLabel={`Add ${reference} to Memory`}
        icon="memory"
        onPress={() => {
          props.onAddToMemory();
          pop();
        }}
      />
      <ActionButton label="Cancel" accessibilityLabel="Cancel adding to Memory" variant="quiet" onPress={pop} />
    </>
  );

  // ── the full pages ────────────────────────────────────────────────────────
  const studyPage = () => (
    <>
      <Text accessibilityRole="header" style={[styles.display, t.ink]}>
        {reference}
      </Text>
      {quoted}
      <ActionButton label="Look up a word" variant="secondary" icon="search" onPress={() => push({ kind: 'search' })} style={styles.lookUp} />
      <Text accessibilityRole="header" style={[styles.subhead, t.ink]}>
        Tyndale study notes
      </Text>
      {notesHere.length ? (
        notesHere.map((resource) => (
          <View key={resource.id}>
            {resource.versificationNote ? <Text style={[styles.muted, t.muted]}>{resource.versificationNote}</Text> : null}
            <ResourceText content={resource.content} onOpenArticle={openArticle} palette={palette} />
          </View>
        ))
      ) : (
        <Text style={[styles.muted, t.muted]}>No study note covers {what}.</Text>
      )}
      <View style={styles.more}>
        {themesHere.map((resource) => (
          <RuledRow
            key={resource.id}
            icon="info"
            title={resource.title}
            detail={`${labels[resource.type]} · ${resource.refs[0] ? studyReferenceLabel(resource.refs[0]) : ''}`}
            accessibilityLabel={`Open ${labels[resource.type].toLowerCase()}: ${resource.title}`}
            onPress={() => push({ kind: 'resource', id: resource.id })}
          />
        ))}
        {related.map((article) => (
          <RuledRow
            key={article.id}
            icon="search"
            title={article.title}
            detail="Bible dictionary"
            accessibilityLabel={`Open dictionary article ${article.title}`}
            onPress={() => openArticle(article.id)}
          />
        ))}
        <RuledRow
          icon="library"
          title={verse ? `About ${bookName(verse.book)}` : 'About this book'}
          detail="Introductions from the Tyndale study notes"
          accessibilityLabel="Open the book introduction"
          onPress={() => push({ kind: 'book' })}
          style={styles.lastRow}
        />
      </View>
      {attribution}
    </>
  );

  const resourceBlock = (resource: StudyResource) => (
    <View key={resource.id} style={styles.block}>
      <Text accessibilityRole="header" style={[styles.display, t.ink]}>
        {resourceTitle(resource)}
      </Text>
      {resource.versificationNote ? <Text style={[styles.muted, t.muted]}>{resource.versificationNote}</Text> : null}
      <ResourceText content={resource.content} onOpenArticle={openArticle} palette={palette} />
    </View>
  );

  const fullPage = () => {
    if (page.kind === 'study') return studyPage();
    if (page.kind === 'article') return <ArticleBody article={props.articleFor(page.id)} onOpenArticle={openArticle} attribution={STUDY_ATTRIBUTION} />;
    if (page.kind === 'resource') {
      const resource = resources.find((r) => r.id === page.id);
      return (
        <>
          {resource ? resourceBlock(resource) : <Text style={[styles.muted, t.muted]}>This study note isn&apos;t linked here.</Text>}
          {attribution}
        </>
      );
    }
    // The book's introduction.
    return (
      <>
        {bookResources.length ? bookResources.map(resourceBlock) : <Text style={[styles.muted, t.muted]}>No book introduction is available.</Text>}
        {attribution}
      </>
    );
  };

  const onSheet = page.kind === 'verse' || page.kind === 'memory';
  const previous = stack.length > 1 ? stack[stack.length - 2] : null;
  const header = (
    <PageHeader
      tone="reader"
      title={titleOf(page)}
      onBack={pop}
      backLabel={previous ? `Back to ${backTo(previous)}` : 'Back'}
      right={
        page.kind === 'search' ? undefined : (
          <IconButton accessibilityLabel="Look up a word" onPress={() => push({ kind: 'search' })}>
            <LineIcon name="search" color={palette.ink} />
          </IconButton>
        )
      }
    />
  );

  return (
    <Modal visible={verse !== null} transparent animationType={reduced ? 'none' : 'slide'} onShow={focusClose} onRequestClose={back}>
      {/* Its own Android window: the status-bar icons read on the reading light's ground (edition-fidelity-complete S04). */}
      <StatusBar style={resolved === 'night' ? 'light' : 'dark'} />
      {onSheet ? (
        <View style={styles.backdrop}>
          <View style={[styles.sheet, t.sheet]} accessibilityViewIsModal>
            <View style={[styles.handle, t.handle]} importantForAccessibility="no" accessibilityElementsHidden />
            <View style={styles.head}>
              <Text accessibilityRole="header" style={[styles.title, t.ink, styles.grow]}>
                {reference}
              </Text>
              {page.kind === 'memory' ? (
                <IconButton accessibilityLabel={`Back to ${reference}`} onPress={pop}>
                  <LineIcon name="back" color={palette.ink} />
                </IconButton>
              ) : null}
              <IconButton ref={closeRef} accessibilityLabel="Close study context" onPress={props.onClose}>
                <LineIcon name="close" color={palette.ink} />
              </IconButton>
            </View>
            <ScrollView key={stack.length} contentContainerStyle={styles.content}>
              {page.kind === 'memory' ? memoryPage() : versePage()}
            </ScrollView>
          </View>
        </View>
      ) : (
        <View style={styles.fill} accessibilityViewIsModal>
          {page.kind === 'search' ? (
            <Page tone="reader" header={header} scroll={false}>
              <DictionarySearch study={props.study} query={query} onQueryChange={setQuery} onOpenArticle={openArticle} />
            </Page>
          ) : (
            <Page key={stack.length} tone="reader" header={header} contentStyle={styles.page}>
              {fullPage()}
            </Page>
          )}
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: tokens.color.scrim, justifyContent: 'flex-end' },
  fill: { flex: 1 },
  // The mockup's sheet: a small radius under a weft-blue top edge, and a grab handle.
  sheet: {
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    maxHeight: '90%',
    borderTopWidth: 3,
  },
  handle: { alignSelf: 'center', width: 38, height: 3, borderRadius: 2, marginTop: 10 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 24,
    paddingRight: 14,
    paddingTop: 6,
  },
  grow: { flex: 1 },
  // "Psalm 23:2": Newsreader at its display size, as the mockup's sheet title.
  title: { fontFamily: tokens.font.scriptureDisplay, fontSize: 32, lineHeight: 38, fontWeight: '500', letterSpacing: -1 },
  // The page title on Study notes, a theme and the introduction.
  display: { fontFamily: tokens.font.scriptureDisplay, fontSize: 40, lineHeight: 44, fontWeight: '500', letterSpacing: -1.2 },
  subhead: { fontFamily: tokens.font.scriptureDisplay, fontSize: 26, lineHeight: 30, fontWeight: '500', letterSpacing: -0.5, marginTop: 8 },
  quotation: { fontFamily: tokens.font.scripture, fontSize: 23, lineHeight: 33, fontWeight: '400', letterSpacing: -0.3 },
  source: { fontFamily: tokens.font.display, fontSize: 13, lineHeight: 20, marginTop: -8 },
  control: { minHeight: tokens.control.minTarget, minWidth: tokens.control.minTarget, justifyContent: 'center', alignItems: 'center' },
  controlText: { fontFamily: tokens.font.display, fontWeight: '700' },
  content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 28, gap: 16 },
  page: { paddingTop: 12, paddingBottom: 32, gap: 18 },
  lookUp: { marginVertical: 4 },
  lastRow: { borderBottomWidth: 0 },
  more: { marginTop: 8 },
  block: { gap: 16 },
  note: { minHeight: 48, justifyContent: 'center', gap: 4, borderTopWidth: 1, paddingTop: 10 },
  section: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginTop: 6,
  },
  muted: { fontFamily: tokens.font.display, fontSize: 14, lineHeight: 20 },
  kicker: { fontFamily: tokens.font.mono, fontSize: 10, textTransform: 'uppercase' },
  remembered: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 12,
    paddingLeft: 12,
  },
  attribution: { fontFamily: tokens.font.mono, fontSize: 10, lineHeight: 16, marginTop: 12 },
});

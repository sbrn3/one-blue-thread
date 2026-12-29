import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Sheet } from '../ui/Sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StudyProvider } from '.';
import { bookName } from '../text/canon';
import { RuledRow } from '../ui/controls';
import { usePaneFocusable } from '../ui/paneFocus';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';
import { ResourceText } from './ResourceText';
import type { DictionaryArticle as Article } from './types';

// The Tyndale dictionary, introductions and their licence (interface-audit
// S13). Each part is a page body with no frame of its own: the Library hosts
// them as pages in its one stack, so an article trail unwinds article by
// article and Back lands on the search as it was left. DictionaryLibrary
// below keeps the same pages in one sheet for the settings sheet, until S15
// retires that entry.
//
// edition-fidelity F4: the article is the mockup's page, a Newsreader display
// title over Schibsted body. The search and the article also open from the
// verse sheet on the reader, so they lay the reading light over their fixed
// colours there (./readerPalette); in the Library they keep their paper.

const readerTone = byPalette((p) => ({
  ink: { color: p.ink },
  muted: { color: p.muted },
  faint: { color: p.muted },
  rule: { borderColor: p.rule },
  input: { borderColor: p.edge, color: p.ink },
  placeholder: p.muted,
}));

interface DictionarySearchProps {
  study: StudyProvider;
  query: string;
  onQueryChange: (query: string) => void;
  onOpenArticle: (articleId: string) => void;
  /** Opens the source and licence page. */
  onSources?: () => void;
}

/** Search the dictionary. The host keeps the query, so a return finds it as it was. */
export function DictionarySearch({ study, query, onQueryChange, onOpenArticle, onSources }: DictionarySearchProps) {
  const paneFocusable = usePaneFocusable();
  const [debounced, setDebounced] = useState(query);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 200);
    return () => clearTimeout(timer);
  }, [query]);
  const results = useMemo(() => study.search(debounced), [debounced, study]);
  const t = readerTone(useReaderPalette());
  return (
    <View style={styles.flex}>
      <Text style={[styles.fieldLabel, t?.muted]} importantForAccessibility="no" accessibilityElementsHidden>
        Dictionary entry
      </Text>
      <TextInput
        accessibilityLabel="Search the Tyndale Bible Dictionary"
        value={query}
        onChangeText={onQueryChange}
        placeholder="Try shepherd"
        placeholderTextColor={t?.placeholder ?? tokens.color.ink40}
        style={[styles.input, t?.input]}
      />
      <ScrollView scrollEnabled={paneFocusable} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.results}>
        {query.trim().length === 0 ? (
          <Text style={[styles.muted, t?.muted]}>Try “shepherd”, “water” or “Jerusalem”.</Text>
        ) : debounced === query && results.length === 0 ? (
          <Text style={[styles.muted, t?.muted]}>No entries found. Try a shorter term.</Text>
        ) : (
          results.map((result) => (
            <RuledRow
              key={result.id}
              title={result.title}
              accessibilityLabel={`Open dictionary article ${result.title}`}
              onPress={() => onOpenArticle(result.id)}
            />
          ))
        )}
        {onSources ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Show source and licence" style={[styles.result, t?.rule]} onPress={onSources}>
            <Text style={[styles.fine, t?.muted]}>Adapted from Tyndale Open Study Notes and Tyndale Open Bible Dictionary. CC BY-SA 4.0.</Text>
            <Text style={styles.link}>Sources and licence</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

/**
 * The entry without its opening line when that line only repeats the title in
 * capitals ("SHEPHERD" under "Shepherd"): the display title already says it
 * (edition-fidelity-complete S04).
 */
export function articleBody(article: Article): Article['content'] {
  const [first, ...rest] = article.content;
  if (!first || first.t === 'li' || first.c.some((part) => typeof part !== 'string')) return article.content;
  const line = first.c.join('').trim().toLowerCase();
  return line === article.title.trim().toLowerCase() ? rest : article.content;
}

/** An article's page body: its display title ("Shepherd"), then the entry. For a host that scrolls it. */
export function ArticleBody({ article, onOpenArticle, attribution }: { article: Article | null; onOpenArticle: (articleId: string) => void; attribution?: string }) {
  const palette = useReaderPalette();
  const t = readerTone(palette);
  if (!article) return <Text style={[styles.muted, t?.muted]}>This entry isn&apos;t in the bundled dictionary.</Text>;
  return (
    <View style={styles.article}>
      <Text accessibilityRole="header" style={[styles.display, t?.ink]}>
        {article.title}
      </Text>
      <ResourceText content={articleBody(article)} onOpenArticle={onOpenArticle} palette={palette ?? undefined} />
      {attribution ? <Text style={[styles.attribution, t?.muted]}>{attribution}</Text> : null}
    </View>
  );
}

/** One article. A cross-reference inside it opens the next article on top. */
export function DictionaryArticle({ study, id, onOpenArticle }: { study: StudyProvider; id: string; onOpenArticle: (articleId: string) => void }) {
  const paneFocusable = usePaneFocusable();
  return (
    <ScrollView scrollEnabled={paneFocusable} contentContainerStyle={styles.content}>
      <ArticleBody article={study.article(id)} onOpenArticle={onOpenArticle} attribution={study.attribution()} />
    </ScrollView>
  );
}

/** A book's introductions from the study notes. */
export function BookIntroductions({ study, book }: { study: StudyProvider; book: string }) {
  const paneFocusable = usePaneFocusable();
  const resources = useMemo(() => study.bookResources(book), [book, study]);
  // library-contrast (#91): the introduction follows the reading light too.
  const palette = useReaderPalette();
  const t = readerTone(palette);
  return (
    <ScrollView scrollEnabled={paneFocusable} contentContainerStyle={styles.content}>
      {resources.length === 0 ? (
        <Text style={[styles.muted, t?.muted]}>No introduction to {bookName(book)} in the study notes.</Text>
      ) : (
        resources.map((resource) => (
          <View key={resource.id} style={[styles.resource, t?.rule]}>
            <Text accessibilityRole="header" style={[styles.subhead, t?.ink]}>
              {resource.title}
            </Text>
            <ResourceText content={resource.content} palette={palette ?? undefined} />
          </View>
        ))
      )}
      <Text style={[styles.attribution, t?.faint]}>{study.attribution()}</Text>
    </ScrollView>
  );
}

/** Where the study resources come from, and their licence. */
export function StudySources() {
  const paneFocusable = usePaneFocusable();
  return (
    <ScrollView scrollEnabled={paneFocusable} contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.subhead}>
        Tyndale Open Resources
      </Text>
      <Text style={styles.body}>
        Adapted from Tyndale Open Study Notes. The original work by Tyndale House Publishers is available for
        free at http://www.tyndaleopenresources.com.
      </Text>
      <Text style={styles.body}>
        Adapted from Tyndale Open Bible Dictionary. The original work by Tyndale House Publishers is available
        for free at http://www.tyndaleopenresources.com.
      </Text>
      <Text style={styles.body}>
        Copyright © 2022–2023 Tyndale House Publishers. Resource data is licensed under Creative Commons
        Attribution-ShareAlike 4.0. XML was converted to structured JSON; search keys and references were
        normalized; maps, pictures, charts, and supplemental textboxes were omitted.
      </Text>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Open Tyndale Open Resources website"
        style={styles.open}
        onPress={() => void Linking.openURL('https://tyndaleopenresources.com/')}
      >
        <Text style={styles.openTitle}>Open the original resources</Text>
      </Pressable>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Read Creative Commons Attribution ShareAlike 4.0 licence"
        style={styles.open}
        onPress={() => void Linking.openURL('https://creativecommons.org/licenses/by-sa/4.0/')}
      >
        <Text style={styles.openTitle}>Read the CC BY-SA 4.0 licence</Text>
      </Pressable>
    </ScrollView>
  );
}

type StudyPage = { kind: 'search' } | { kind: 'article'; id: string } | { kind: 'intro' } | { kind: 'sources' };

/** The study library as one sheet with one trail of pages, for a host with no page stack. */
export function DictionaryLibrary({ study, book }: { study: StudyProvider; book: string }) {
  const insets = useSafeAreaInsets();
  const openerRef = useRef<View>(null);
  const modalRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [trail, setTrail] = useState<StudyPage[]>([{ kind: 'search' }]);
  const page = trail[trail.length - 1];
  const push = (next: StudyPage) => setTrail((t) => [...t, next]);

  const close = () => {
    setOpen(false);
    setTrail([{ kind: 'search' }]);
    setTimeout(() => {
      const handle = findNodeHandle(openerRef.current);
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    }, 100);
  };
  // Back walks the trail, article by article, to the search as it was left.
  const back = () => (trail.length > 1 ? setTrail((t) => t.slice(0, -1)) : close());

  const focusModalHeader = () => {
    const handle = findNodeHandle(modalRef.current);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  };

  const title =
    page.kind === 'article' ? (study.article(page.id)?.title ?? 'Study library') : page.kind === 'intro' ? `About ${bookName(book)}` : page.kind === 'sources' ? 'Sources' : 'Study library';

  return (
    <>
      <Pressable
        ref={openerRef}
        accessibilityRole="button"
        accessibilityLabel="Open study library"
        style={styles.open}
        onPress={() => setOpen(true)}
      >
        <Text style={styles.openTitle}>Open study library</Text>
        <Text style={styles.muted}>Search 6,000+ Tyndale dictionary articles offline</Text>
      </Pressable>

      <Sheet visible={open} onShow={focusModalHeader} onRequestClose={back}>
        <View style={[styles.modal, { paddingTop: insets.top, paddingBottom: insets.bottom }]} accessibilityViewIsModal>
          <View ref={modalRef} accessible accessibilityRole="header" accessibilityLabel="Study library" />
          <View style={styles.head}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={trail.length > 1 ? 'Back' : 'Close study library'}
              style={styles.control}
              onPress={back}
            >
              <Text style={styles.link}>{trail.length > 1 ? 'Back' : 'Close'}</Text>
            </Pressable>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`About ${bookName(book)}`} style={styles.control} onPress={() => push({ kind: 'intro' })}>
              <Text style={styles.link}>About</Text>
            </Pressable>
          </View>
          <View style={styles.sheetBody}>
          {page.kind === 'article' ? (
            <DictionaryArticle study={study} id={page.id} onOpenArticle={(id) => push({ kind: 'article', id })} />
          ) : page.kind === 'intro' ? (
            <BookIntroductions study={study} book={book} />
          ) : page.kind === 'sources' ? (
            <StudySources />
          ) : (
            <DictionarySearch
              study={study}
              query={query}
              onQueryChange={setQuery}
              onOpenArticle={(id) => push({ kind: 'article', id })}
              onSources={() => push({ kind: 'sources' })}
            />
          )}
          </View>
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  open: { minHeight: 44, borderWidth: 1, borderColor: tokens.color.ink15, borderRadius: 12, padding: 16, gap: 4 },
  openTitle: { fontFamily: tokens.font.display, fontSize: 16, fontWeight: '800', color: tokens.color.ink },
  muted: { fontFamily: tokens.font.display, fontSize: 13, color: tokens.color.ink60, paddingVertical: tokens.space[3] },
  fine: { fontFamily: tokens.font.display, fontSize: 12, lineHeight: 17, color: tokens.color.ink60 },
  modal: { flex: 1, backgroundColor: tokens.color.paper },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderColor: tokens.color.ink15,
    paddingHorizontal: 14,
  },
  control: { minWidth: 56, minHeight: 48, justifyContent: 'center' },
  link: { fontFamily: tokens.font.display, color: tokens.color.thread, fontWeight: '700' },
  title: { flex: 1, textAlign: 'center', fontFamily: tokens.font.display, fontWeight: '800', fontSize: 19, color: tokens.color.ink },
  flex: { flex: 1 },
  sheetBody: { flex: 1, paddingHorizontal: 20 },
  fieldLabel: { fontFamily: tokens.font.display, fontSize: 13, color: tokens.color.ink60, marginTop: 8 },
  input: {
    marginTop: 6,
    marginBottom: 16,
    minHeight: 48,
    borderWidth: 1,
    borderColor: tokens.color.edge,
    borderRadius: tokens.radius.control,
    paddingHorizontal: 14,
    fontFamily: tokens.font.display,
    fontSize: 16,
    color: tokens.color.ink,
  },
  results: { paddingBottom: 40 },
  result: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderColor: tokens.color.ink15, paddingVertical: 8, gap: 4 },
  content: { paddingVertical: 24, gap: 16 },
  resource: { gap: 10, borderBottomWidth: 1, borderColor: tokens.color.ink15, paddingBottom: 18 },
  article: { gap: 18 },
  // The mockup's page title: Newsreader at its display size, set tight.
  display: { fontFamily: tokens.font.scriptureDisplay, fontSize: 40, lineHeight: 44, fontWeight: '500', letterSpacing: -1.2, color: tokens.color.ink },
  subhead: { fontFamily: tokens.font.scriptureDisplay, fontSize: 26, lineHeight: 30, fontWeight: '500', letterSpacing: -0.5, color: tokens.color.ink },
  body: { fontFamily: tokens.font.display, fontSize: 15, lineHeight: 23, color: tokens.color.ink },
  attribution: { fontFamily: tokens.font.mono, fontSize: 10, lineHeight: 16, color: tokens.color.ink40, marginTop: 16 },
});

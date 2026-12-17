import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { Passage } from '../log/types';
import { bookName } from '../text/canon';
import { useAppearance } from '../ui/Appearance';
import { tokens, type LightPalette } from '../ui/tokens';
import { ResourceText } from './ResourceText';
import { STUDY_ATTRIBUTION } from './provider';
import type { DictionaryArticle, StudyResource, VerseLookup } from './types';

interface Props {
  verse: VerseLookup | null;
  resources: StudyResource[];
  bookResources: StudyResource[];
  related: DictionaryArticle[];
  activeArticle?: DictionaryArticle | null;
  remembered: Passage[];
  preview?: { start: number; end: number } | null;
  onClose: () => void;
  onRememberVerse: () => void;
  onSelectPassage: () => void;
  onConfirmRange: () => void;
  onRemove: (passage: Passage) => void;
  onOpenArticle: (articleId: string) => void;
}

const labels: Record<StudyResource['type'], string> = {
  StudyNote: 'Study note',
  ThemeNote: 'Theme',
  Profile: 'Profile',
  BookIntroSummary: 'Book summary',
  BookIntro: 'Book introduction',
};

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
  const reducedMotion = useReducedMotion();
  const { palette } = useAppearance();
  const t = useMemo(() => toneFor(palette), [palette]);
  const closeRef = useRef<View>(null);
  const { verse, resources, related, remembered, preview, activeArticle } = props;
  const [showBook, setShowBook] = useState(false);
  useEffect(() => setShowBook(false), [verse?.book, verse?.chapter, verse?.verse]);

  const focusClose = () => {
    const handle = findNodeHandle(closeRef.current);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  };

  return (
    <Modal
      visible={verse !== null}
      transparent
      animationType={reducedMotion ? 'none' : 'slide'}
      onShow={focusClose}
      onRequestClose={props.onClose}
    >
      <View style={styles.backdrop}>
        <View style={[styles.sheet, t.sheet]} accessibilityViewIsModal>
          <View style={[styles.head, t.rule]}>
            <Text accessibilityRole="header" style={[styles.title, t.ink]}>
              {verse
                ? `${bookName(verse.book)} ${verse.chapter}:${preview ? `${preview.start}–${preview.end}` : verse.verse}`
                : ''}
            </Text>
            <Pressable
              ref={closeRef}
              accessibilityRole="button"
              accessibilityLabel="Close study context"
              style={styles.control}
              onPress={props.onClose}
            >
              <Text style={[styles.controlText, t.accent]}>Close</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content}>
            {activeArticle ? (
              <View style={[styles.resource, t.rule]}>
                <Text style={[styles.kicker, t.accent]}>Bible dictionary</Text>
                <Text accessibilityRole="header" style={[styles.resourceTitle, t.ink]}>
                  {activeArticle.title}
                </Text>
                <ResourceText content={activeArticle.content} onOpenArticle={props.onOpenArticle} palette={palette} />
              </View>
            ) : preview ? (
              <View style={styles.preview}>
                <Text style={[styles.section, t.muted]}>Remember this passage?</Text>
                <Text style={[styles.muted, t.muted]}>The range is saved only after confirmation.</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remember selected passage"
                  style={[styles.primary, t.fill]}
                  onPress={props.onConfirmRange}
                >
                  <Text style={[styles.primaryText, t.onAccent]}>
                    Remember verses {preview.start}–{preview.end}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.actions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remember this verse"
                    style={[styles.primary, t.fill]}
                    onPress={props.onRememberVerse}
                  >
                    <Text style={[styles.primaryText, t.onAccent]}>Remember this verse</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Select a passage range"
                    style={[styles.secondary, t.rule]}
                    onPress={props.onSelectPassage}
                  >
                    <Text style={[styles.secondaryText, t.ink]}>Select a passage</Text>
                  </Pressable>
                </View>
                {remembered.map((passage) => (
                  <View key={passage.id} style={[styles.remembered, t.soft]}>
                    <Text style={[styles.muted, t.muted]}>
                      Remembered: verses {passage.verse_start}–{passage.verse_end}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Remove this remembered passage"
                      style={styles.control}
                      onPress={() => props.onRemove(passage)}
                    >
                      <Text style={[styles.controlText, t.accent]}>Remove</Text>
                    </Pressable>
                  </View>
                ))}
                <Text style={[styles.section, t.muted]}>Study</Text>
                {resources.length ? (
                  resources.map((resource) => (
                    <View key={resource.id} style={[styles.resource, t.rule]}>
                      <Text style={[styles.kicker, t.accent]}>{labels[resource.type]}</Text>
                      <Text accessibilityRole="header" style={[styles.resourceTitle, t.ink]}>
                        {resource.title}
                      </Text>
                      {resource.versificationNote ? <Text style={[styles.muted, t.muted]}>{resource.versificationNote}</Text> : null}
                      <ResourceText content={resource.content} palette={palette} />
                    </View>
                  ))
                ) : (
                  <Text style={[styles.muted, t.muted]}>No Tyndale study resource is linked to this verse.</Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showBook ? 'Hide book introduction' : 'Show book introduction'}
                  style={[styles.secondary, t.rule]}
                  onPress={() => setShowBook((value) => !value)}
                >
                  <Text style={[styles.secondaryText, t.ink]}>{showBook ? 'Hide book introduction' : 'About this book'}</Text>
                </Pressable>
                {showBook
                  ? props.bookResources.map((resource) => (
                      <View key={resource.id} style={[styles.resource, t.rule]}>
                        <Text style={[styles.kicker, t.accent]}>{labels[resource.type]}</Text>
                        <Text accessibilityRole="header" style={[styles.resourceTitle, t.ink]}>
                          {resource.title}
                        </Text>
                        <ResourceText content={resource.content} palette={palette} />
                      </View>
                    ))
                  : null}
                <Text style={[styles.section, t.muted]}>Dictionary</Text>
                {related.length ? (
                  <View style={styles.chips}>
                    {related.map((article) => (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Open dictionary article ${article.title}`}
                        key={article.id}
                        style={[styles.chip, t.outline]}
                        onPress={() => props.onOpenArticle(article.id)}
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
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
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
  preview: { gap: 12 },
  attribution: { fontFamily: tokens.font.mono, fontSize: 10, lineHeight: 16, marginTop: 12 },
});

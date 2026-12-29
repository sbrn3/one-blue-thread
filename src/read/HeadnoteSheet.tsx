import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { headnoteRange } from '../headnote';
import { PassagePicker } from '../memory/PassagePicker';
import type { TextProvider } from '../text/provider';
import { ActionButton } from '../ui/controls';
import { HeadnoteEditor } from '../ui/HeadnoteEditor';
import { useMotion } from '../ui/motion';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  sheet: { backgroundColor: p.paper, borderColor: p.rule },
  head: { borderColor: p.rule },
  title: { color: p.ink },
  controlText: { color: p.accent },
  ask: { color: p.ink },
  danger: { borderColor: p.mark },
  dangerText: { color: p.mark },
}));

export interface NarrowedRange {
  chapter: number;
  start: number;
  end: number;
}

/**
 * The route reducer's hold on an unsaved draft (src/state/navigation.ts,
 * interface-audit S12). The sheet reports its dirtiness; a leave it asks for
 * becomes "Keep editing / Discard" while `confirming`.
 */
export interface DraftGuard {
  confirming: boolean;
  setDirty: (dirty: boolean) => void;
  ask: () => void;
  stay: () => void;
  discard: () => void;
}

interface HeadnoteSheetProps {
  visible: boolean;
  /** The record the draft belongs to (src/library/entries.ts draftKey): a new key starts a new draft. */
  recordKey: string;
  /** The day's headnote, or a note on verses. */
  noun?: 'headnote' | 'note';
  /** "Philippians 4" — the sheet's title and the field's label. */
  heading: string;
  passageLabel: string;
  initialText: string;
  text: TextProvider;
  /** The chapter a headnote may be narrowed within, and where the picker starts; null hides "choose verses". */
  narrowable: { book: string; chapter: number; start: number; end: number } | null;
  /** True when today's kept headnote is already narrowed — offers "the whole passage" again. */
  narrowedAtOpen: boolean;
  /**
   * `narrowed`: a range, null for back to the whole passage, or undefined to
   * keep the passage. Returns false when the write failed: the sheet stays
   * open with the words.
   */
  onSave: (words: string, narrowed?: NarrowedRange | null) => boolean;
  /** Present only when the record already exists. Confirmed in the editor first. */
  onDelete?: () => void;
  onClose: () => void;
  /** The route reducer's hold; without one the sheet asks on its own. */
  guard?: DraftGuard;
}

/**
 * Writing today's headnote after the seal, or a note on verses (S12). Its own
 * bottom-sheet Modal, styled as VerseContextSheet, so the field sits outside
 * the reading flow's ScrollView: the keyboard can't cover it and the seal's
 * scroll lock can't trap it. Choosing verses swaps the field for the passage
 * picker, a subpage whose Back returns to the field. The draft belongs to
 * one record and survives that swap. Close, the backdrop and Android Back
 * with unsaved words ask "Keep editing / Discard" first; a failed save keeps
 * the sheet open with the words.
 */
export function HeadnoteSheet({ visible, recordKey, noun = 'headnote', heading, passageLabel, initialText, text, narrowable, narrowedAtOpen, onSave, onDelete, onClose, guard }: HeadnoteSheetProps) {
  const t = readerTone(useReaderPalette());
  const { reduced } = useMotion();
  const closeRef = useRef<View>(null);
  // undefined (in `narrowed`): keep the passage · a range: narrowed · null: back to the whole passage.
  const [draft, setDraft] = useState<{ key: string; text: string; narrowed: NarrowedRange | null | undefined }>({
    key: '',
    text: '',
    narrowed: undefined,
  });
  const [picking, setPicking] = useState(false);
  const [askedLocally, setAskedLocally] = useState(false);
  // Each opening of a record is a fresh editor: the key remounts it with that
  // record's words, so words typed and discarded, or a record just deleted, never return.
  const [openKey, setOpenKey] = useState(0);
  useEffect(() => {
    if (visible && draft.key !== recordKey) {
      setDraft({ key: recordKey, text: initialText, narrowed: undefined });
      setOpenKey((k) => k + 1);
    }
    if (!visible) {
      setDraft({ key: '', text: '', narrowed: undefined });
      setPicking(false);
      setAskedLocally(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, recordKey]);

  const current = draft.key === recordKey;
  const dirty = visible && current && (draft.text.trim() !== initialText.trim() || draft.narrowed !== undefined);
  const setDirty = guard?.setDirty;
  useEffect(() => {
    setDirty?.(dirty);
  }, [dirty, setDirty]);
  useEffect(() => () => setDirty?.(false), [setDirty]);

  const confirming = (guard ? guard.confirming : askedLocally) && dirty;
  const narrowed = current ? draft.narrowed : undefined;
  const showWhole = narrowed === undefined ? narrowedAtOpen : narrowed !== null;

  /** Close, the backdrop and Android Back: unsaved words ask first. */
  const leave = () => {
    if (!dirty) return onClose();
    if (guard) guard.ask();
    else setAskedLocally(true);
  };
  const keepEditing = () => {
    if (guard) guard.stay();
    setAskedLocally(false);
  };
  const discard = () => {
    if (guard) guard.discard();
    setAskedLocally(false);
    onClose();
  };
  const save = (words: string) => {
    const ok = onSave(words, narrowed);
    // A failed write keeps the sheet and its words; the editor says it wasn't saved.
    return ok;
  };

  const focusClose = () => {
    const handle = findNodeHandle(closeRef.current);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  };

  const label = narrowed === null
    ? 'About: the whole passage'
    : narrowed
    ? `About: ${headnoteRange({ chapter: narrowed.chapter, chapterEnd: null, verseStart: narrowed.start, verseEnd: narrowed.end })}`
    : passageLabel;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduced ? 'none' : tokens.motion.sheet}
      onShow={focusClose}
      onRequestClose={picking ? () => setPicking(false) : confirming ? keepEditing : leave}
    >
      {/* edition-fidelity F6: follows the reading light with its editor and picker. */}
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={styles.scrimTap} onPress={leave} accessible={false} importantForAccessibility="no" focusable={false} />
        <View style={[styles.sheet, t?.sheet, picking && styles.sheetTall]} accessibilityViewIsModal>
          <View style={[styles.head, t?.head]}>
            <Text accessibilityRole="header" style={[styles.title, t?.title]}>
              {heading}
            </Text>
            <Pressable ref={closeRef} accessibilityRole="button" accessibilityLabel="Close" style={styles.control} onPress={leave}>
              <Text style={[styles.controlText, t?.controlText]}>Close</Text>
            </Pressable>
          </View>
          {confirming ? (
            <View style={styles.content} accessibilityLiveRegion="polite">
              <Text style={[styles.ask, t?.ask]}>Discard what you wrote? It hasn&apos;t been saved.</Text>
              <View style={styles.askActions}>
                <ActionButton label="Keep editing" onPress={keepEditing} />
                <Pressable accessibilityRole="button" accessibilityLabel="Discard what you wrote" onPress={discard} style={[styles.danger, t?.danger]}>
                  <Text style={[styles.dangerText, t?.dangerText]}>Discard</Text>
                </Pressable>
              </View>
            </View>
            ) : visible && picking && narrowable ? (
              <View style={styles.picker}>
                <PassagePicker
                  mode="headnote"
                  text={text}
                  initial={narrowed ? { book: narrowable.book, chapter: narrowed.chapter, start: narrowed.start, end: narrowed.end } : narrowable}
                  onConfirm={(ref) => {
                    setDraft((d) => ({ ...d, narrowed: { chapter: ref.chapter, start: ref.verseStart, end: ref.verseEnd } }));
                    setPicking(false);
                  }}
                  onCancel={() => setPicking(false)}
                />
              </View>
            ) : (
              <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                {visible && current && (
                  <HeadnoteEditor
                    key={openKey}
                    noun={noun}
                    heading={heading}
                    passageLabel={label}
                    initialText={draft.text}
                    onTextChange={(t) => setDraft((d) => ({ ...d, text: t }))}
                    onSave={save}
                    onDelete={onDelete}
                    onChooseVerses={narrowable ? () => setPicking(true) : undefined}
                    onWholePassage={showWhole ? () => setDraft((d) => ({ ...d, narrowed: null })) : undefined}
                  />
                )}
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: tokens.color.scrim, justifyContent: 'flex-end' },
  scrimTap: { flex: 1 },
  sheet: {
    backgroundColor: tokens.color.paper,
    borderTopLeftRadius: tokens.radius.sheet,
    borderTopRightRadius: tokens.radius.sheet,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: tokens.color.ink15,
  },
  // The picker's lists need a bounded height of their own.
  sheetTall: { height: '88%' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: tokens.space[6],
    paddingVertical: tokens.space[3],
    borderBottomWidth: 1,
    borderColor: tokens.color.ink15,
  },
  title: { fontFamily: tokens.font.display, fontSize: 20, fontWeight: '800', color: tokens.color.ink },
  control: { minHeight: tokens.control.minTarget, minWidth: tokens.control.minTarget, justifyContent: 'center', alignItems: 'center' },
  controlText: { fontFamily: tokens.font.display, color: tokens.color.thread, fontWeight: '700' },
  content: { padding: tokens.space[6], paddingBottom: tokens.space[8] },
  picker: { flex: 1, padding: tokens.space[6] },
  ask: { fontFamily: tokens.font.display, fontSize: 15, lineHeight: 22, color: tokens.color.ink, marginBottom: tokens.space[4] },
  askActions: { gap: tokens.space[3] },
  danger: {
    minHeight: tokens.control.minTarget,
    borderRadius: tokens.radius.input,
    borderWidth: 1,
    borderColor: tokens.color.madder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { fontFamily: tokens.font.display, fontSize: 15, color: tokens.color.madder },
});

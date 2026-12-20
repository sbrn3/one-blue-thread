import { type MutableRefObject, type ReactNode, type Ref, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EarlyReview, RecallZone } from '../flow/RecallZone';
import { logicalToday } from '../log/time';
import type { Passage } from '../log/types';
import { reviewFaces, type BrowseEntry, type Memory, type PassageRef, type PassageResult } from '../memory/memory';
import { intervalLabel, presentation } from '../memory/reviewPolicy';
import type { ReviewOutcome, ReviewSnapshot, ReviewStore } from '../memory/reviewStore';
import type { ReviewsGate, ReviewsStatus } from '../services';
import { useMemoryEpoch } from '../state/memoryEpoch';
import { dueTotal } from '../state/navigation';
import { chapterBookName, verseReference } from '../text/canon';
import type { TextProvider, Verse } from '../text/provider';
import { useAppearance } from '../ui/Appearance';
import { RecallRosette } from '../ui/art/Binding';
import { ActionButton, IconButton, RuledRow } from '../ui/controls';
import { FlowArrow, LineIcon } from '../ui/LineIcon';
import { focusOn, PageHeader } from '../ui/Page';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';
import { PassagePicker, type PickerMode } from './PassagePicker';

const readerTone = byPalette((p) => ({
  wrap: { backgroundColor: p.paper },
  bigTitle: { color: p.ink },
  tabs: { borderBottomColor: p.rule },
  tabLabel: { color: p.muted },
  tabSelected: { color: p.accent },
  underlineSelected: { backgroundColor: p.accent },
  slip: { borderBottomColor: p.rule },
  slipRef: { color: p.ink },
  slipState: { color: p.muted },
  arrow: p.accent,
  detailRef: { color: p.ink },
  section: { color: p.ink },
  empty: { color: p.muted },
  attentionDot: { backgroundColor: p.mark },
  icon: p.ink,
  eyebrow: { color: p.muted },
  passageText: { color: p.ink },
  filled: { color: p.accent, textDecorationColor: p.accent },
  previewRef: { color: p.accent },
  attribution: { color: p.muted },
  fact: { color: p.muted },
  danger: { borderColor: p.mark },
  dangerText: { color: p.mark },
  confirmTitle: { color: p.ink },
  confirmText: { color: p.ink },
  dangerCopy: { color: p.mark },
  message: { color: p.mark },
}));

interface MemoryTabProps {
  /** The Memory tab is showing. It stays mounted while another tab shows, and keeps its place. */
  active: boolean;
  memory: Memory;
  /** The one writer of review cards (interface-audit S09). */
  store: ReviewStore;
  /** Activation state and its retry: nothing here writes until it is ready. */
  reviews: ReviewsGate;
  text: TextProvider;
  /** Back at the overview: return to the tab that opened Memory. */
  onClose: () => void;
  /** Filled with this tab's Back: true when it stepped back a page, false at the overview. */
  backRef: MutableRefObject<(() => boolean) | null>;
  /** The focused review (or an early review) opened or closed: its host hides the ribbon. */
  onFocusedChange: (focused: boolean) => void;
  /** Bumped when the selected Memory tab is pressed again: return to the overview. */
  homeSignal: number;
  /** Opens Settings at Safekeeping, where the backup passphrase is set (interface-audit S15). */
  onOpenSafekeeping?: () => void;
  /** Opens the Settings modal from Memory's header gear (edition-fidelity F7). */
  onOpenSettings?: () => void;
  /** Support needs attention (lights the Settings gear dot). */
  settingsAttention?: boolean;
}

// Screens hold ids only, never passage snapshots: each render re-reads.
type Screen =
  | { kind: 'home' }
  | { kind: 'browse'; tab: BrowseTab }
  | { kind: 'later' }
  | { kind: 'passage'; id: number; from: 'browse' | 'later' }
  | { kind: 'preview'; id: number }
  | { kind: 'picker'; mode: PickerMode; id?: number; initial?: { book: string; chapter: number; start: number; end: number } }
  | { kind: 'review' }
  | { kind: 'early'; cardId: number };

type BrowseTab = 'all' | 'due' | 'paused' | 'buried';
const TABS: { key: BrowseTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'due', label: 'Due' },
  { key: 'paused', label: 'Paused' },
  { key: 'buried', label: 'Buried' },
];

const KIND_LABEL = { new: 'New', learning: 'Learning', review: 'Review' } as const;

/** The hero rosette's width: it ends above the counts, so the cream button never runs under it. */
const HERO_ROSETTE = 100;

function reference(p: Pick<Passage, 'book' | 'chapter' | 'verse_start' | 'verse_end'>): string {
  return verseReference(p.book, p.chapter, p.verse_start, p.verse_end);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Where a card stands, in words: the mockup's stateText. */
export function stateText(entry: BrowseEntry, now: number, today: string): string {
  const { card, kind, eligibility } = entry;
  if (!card || !kind || !eligibility) return 'Getting ready';
  if (eligibility === 'paused') return 'Paused';
  if (eligibility === 'buried') return 'Buried until tomorrow';
  const label = KIND_LABEL[kind];
  if (eligibility === 'ready') return `${label} · Due now`;
  if (eligibility === 'waiting' && card.due_ms !== null) return `${label} · Due in ${intervalLabel(card.due_ms - now)}`;
  const days = Math.max(1, daysBetween(today, card.due_day));
  return `${label} · Due in ${days}d`;
}

function refusal(r: PassageResult, label: string): string | null {
  if (r.ok) return null;
  if (r.reason === 'duplicate') return `${label} is already in Memory.`;
  if (r.reason === 'invalid') return 'Pick a first and last verse.';
  return 'That passage is gone.';
}

function outcomeMessage(r: ReviewOutcome): string | null {
  if (r.ok) return null;
  if (r.reason === 'stale' || r.reason === 'expired') return 'That card changed. Check it and try again.';
  if (r.reason === 'not-ready') return "That isn't available for this card now.";
  return "That wasn't saved. Try again.";
}

export interface MemoryHomeProps {
  snapshot: ReviewSnapshot;
  status: ReviewsStatus;
  onRetry: () => void;
  cardCount: number;
  /** Passages being learned; until setup finishes they wait without a card. */
  learningCount: number;
  laterCount: number;
  onReview: () => void;
  onBrowse: () => void;
  onLater: () => void;
  onAdd: () => void;
  onClose: () => void;
  onOpenSettings?: () => void;
  settingsAttention?: boolean;
  /** A waiting learning step, offered early (after the consequence is shown). */
  onReviewEarly?: () => void;
  /** Opens Browse on the Buried tab. */
  onBuried?: () => void;
  /** Opens Settings at Safekeeping, for the passphrase guidance. */
  onSafekeeping?: () => void;
  now: number;
  headingRef?: Ref<Text>;
  /** Review now, so leaving the reviewer returns focus to it. */
  reviewRef?: Ref<View>;
}

/** Shown before any early review starts. */
export const EARLY_CONSEQUENCE =
  'Reviewing early counts as a real review and may set a shorter next interval than waiting would. Your due cards keep their order.';

/**
 * The Memory overview (interface-audit S09; mockup `memory`): what is due,
 * by kind, with Review now, then Browse, Saved for later and Add. First use,
 * a learning break, caught up, all paused, getting ready and a failed setup
 * each say so in words. The root of the Memory tab (interface-audit S10).
 */
export function MemoryHome({
  snapshot,
  status,
  onRetry,
  cardCount,
  learningCount,
  laterCount,
  onReview,
  onBrowse,
  onLater,
  onAdd,
  onClose,
  onOpenSettings,
  settingsAttention = false,
  onReviewEarly,
  onBuried,
  onSafekeeping,
  now,
  headingRef,
  reviewRef,
}: MemoryHomeProps) {
  const t = readerTone(useReaderPalette());
  const ready = status.kind === 'ready';
  const due = dueTotal(snapshot.counts);
  // Nothing is reviewed until setup finishes; say how much is waiting for it.
  const waiting =
    learningCount === 0
      ? 'Reviews start once setup finishes.'
      : `${learningCount} ${learningCount === 1 ? 'passage is' : 'passages are'} waiting. Reviews resume once setup finishes.`;
  const resume = snapshot.version > 0 && snapshot.current !== null && snapshot.side === 'back';

  let hero: ReactNode;
  if (status.kind === 'pending') {
    hero = (
      <>
        <Text style={styles.heroTitle}>Getting Memory ready</Text>
        <Text style={styles.heroNote} accessibilityLiveRegion="polite">
          Keeping a copy of your data first. Reading is not affected. {waiting}
        </Text>
      </>
    );
  } else if (status.kind === 'failed' && status.reason === 'passphrase') {
    hero = (
      <>
        <Text style={styles.heroTitle}>Memory needs your backup passphrase</Text>
        <Text style={styles.heroNote} accessibilityRole="alert">
          Before this update changes anything, Memory keeps an encrypted copy of your data. Your backups are encrypted,
          but the passphrase isn&apos;t available on this device, so nothing has changed yet. Set or confirm your backup
          passphrase in Settings, under Safekeeping, then try again. Reading works as before. {waiting}
        </Text>
        {/* Safekeeping sets or confirms the passphrase. Memory never keeps an unprotected copy instead. */}
        {onSafekeeping ? (
          <ActionButton label="Open Safekeeping" variant="reversed" onPress={onSafekeeping} />
        ) : (
          <ActionButton label="Back" variant="reversed" onPress={onClose} />
        )}
        <ActionButton label="Try again" variant="reversed" onPress={onRetry} />
      </>
    );
  } else if (status.kind === 'failed') {
    hero = (
      <>
        <Text style={styles.heroTitle}>Memory isn&apos;t ready</Text>
        <Text style={styles.heroNote} accessibilityRole="alert">
          The copy of your data made before this update couldn&apos;t be saved, so nothing has changed. Reading works as
          before. {waiting} Memory tries again the next time you open the app.
        </Text>
        <ActionButton label="Try again" variant="reversed" onPress={onRetry} />
      </>
    );
  } else if (due > 0) {
    hero = (
      <>
        <Text style={styles.heroTitle}>
          <Text style={styles.heroCount}>{due}</Text> {due === 1 ? 'card' : 'cards'} due
        </Text>
        <View style={styles.counts} accessible accessibilityLabel={`${snapshot.counts.new} New, ${snapshot.counts.learning} Learning, ${snapshot.counts.review} Review`}>
          <Text style={styles.count}>
            <Text style={styles.countNumber}>{snapshot.counts.new}</Text> New
          </Text>
          <Text style={styles.count}>
            <Text style={styles.countNumber}>{snapshot.counts.learning}</Text> Learning
          </Text>
          <Text style={styles.count}>
            <Text style={styles.countNumber}>{snapshot.counts.review}</Text> Review
          </Text>
        </View>
        <ActionButton ref={reviewRef} label={resume ? 'Resume review' : 'Review now'} variant="reversed" arrow onPress={onReview} />
      </>
    );
  } else if (snapshot.status === 'empty') {
    hero = (
      <>
        <Text style={styles.heroTitle}>Your first card</Text>
        <Text style={styles.heroNote}>Choose a verse in Read, or add a passage here.</Text>
        <ActionButton label="Choose a passage" variant="reversed" arrow onPress={onAdd} />
      </>
    );
  } else if (snapshot.status === 'waiting' && snapshot.waitingUntil !== null) {
    hero = (
      <>
        <Text style={styles.heroTitle}>Learning break</Text>
        <Text style={styles.heroNote} accessibilityLiveRegion="polite">
          The next card returns in {intervalLabel(snapshot.waitingUntil - now)}.
        </Text>
        {onReviewEarly ? <ActionButton label="Review it early" variant="reversed" arrow onPress={onReviewEarly} /> : null}
      </>
    );
  } else {
    hero = (
      <>
        <Text style={styles.heroTitle}>Caught up</Text>
        <Text style={styles.heroNote}>
          {snapshot.status === 'paused' ? 'All your cards are paused.' : 'Nothing else is due today.'}
        </Text>
        {snapshot.counts.buried > 0 && onBuried ? (
          <ActionButton
            label={`See ${snapshot.counts.buried} buried until tomorrow`}
            variant="reversed"
            arrow
            onPress={onBuried}
          />
        ) : null}
      </>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.homeHeaderRow}>
        <Text ref={headingRef} style={[styles.bigTitle, t?.bigTitle]} accessibilityRole="header">
          Memory
        </Text>
        <View style={styles.headerActions}>
          <IconButton accessibilityLabel="Add a passage" onPress={onAdd} disabled={!ready}>
            <LineIcon name="plus" color={t?.icon ?? tokens.color.ink} />
          </IconButton>
          {onOpenSettings ? (
            <IconButton
              accessibilityLabel={settingsAttention ? 'Open settings — needs attention' : 'Open settings'}
              onPress={() => onOpenSettings()}
            >
              <LineIcon name="gear" color={t?.icon ?? tokens.color.ink} />
              {settingsAttention ? <View style={[styles.attentionDot, t?.attentionDot]} /> : null}
            </IconButton>
          ) : null}
        </View>
      </View>

      <View style={styles.hero}>
        <View style={styles.heroRosette} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
          <RecallRosette ground={tokens.color.reviewInk} width={HERO_ROSETTE} />
        </View>
        <View style={styles.heroContent}>{hero}</View>
      </View>

      <View style={styles.homeBody}>
        <Text style={[styles.section, t?.section]} accessibilityRole="header">
          Your passages
        </Text>
        <RuledRow icon="memory" title="Browse cards" detail={`${cardCount} ${cardCount === 1 ? 'card' : 'cards'}`} onPress={onBrowse} disabled={!ready} />
        <RuledRow icon="save" title="Saved for later" detail={`${laterCount} waiting`} onPress={onLater} disabled={!ready} />
        <RuledRow icon="plus" title="Add a passage" detail="Choose a book and verses" onPress={onAdd} disabled={!ready} />
      </View>
    </ScrollView>
  );
}

/**
 * The memory library (docs/plans/recall-settings, reworked in interface-audit
 * S09): the Memory overview, Browse, Saved for later, a page per passage, the
 * picker and the focused reviewer. Since interface-audit S10 it is the Memory
 * tab: a page, never a modal, and every screen lives inside it
 * (test/ui-contracts.test.ts). EditionRoot hands it hardware Back first. Review goes only through the review store:
 * nothing here grades, and every library change is announced once.
 */
export function MemoryTab({ active, memory, store, reviews, text, onClose, backRef, onFocusedChange, homeSignal, onOpenSafekeeping, onOpenSettings, settingsAttention }: MemoryTabProps) {
  const t = readerTone(useReaderPalette());
  const { reviewGround } = useAppearance();
  const insets = useSafeAreaInsets();
  const epoch = useMemoryEpoch((s) => s.epoch);
  const bump = useMemoryEpoch((s) => s.bump);
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  const [tick, setTick] = useState(0);
  const [confirm, setConfirm] = useState<'reset' | 'delete' | 'early' | null>(null);
  const [earlyFor, setEarlyFor] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [pageText, setPageText] = useState<{ key: string; text: string | null; failed: boolean } | null>(null);
  const chapters = useRef(new Map<string, Verse[]>());
  const headingRef = useRef<Text>(null);
  const reviewRef = useRef<View>(null);
  // Leaving the reviewer puts focus back on Review now, not the heading.
  const fromReview = useRef(false);
  const pickerBack = useRef<(() => void) | null>(null);
  const ready = reviews.status.kind === 'ready';

  // Re-read on each return to the tab, after every commit and as time passes.
  const snapshot = useMemo(() => store.peek(), [store, active, tick, epoch, reviews.status, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const entries = useMemo(() => memory.browse({ now }), [active, memory, tick, epoch, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const later = useMemo(() => memory.later(), [active, memory, tick, epoch]); // eslint-disable-line react-hooks/exhaustive-deps

  // The learning step that returns soonest, for the waiting state's early offer.
  const waitingCard = useMemo(() => {
    const waiting = entries
      .filter((e) => e.eligibility === 'waiting' && e.card?.due_ms != null)
      .sort((a, b) => (a.card!.due_ms ?? 0) - (b.card!.due_ms ?? 0));
    return waiting[0]?.card?.card_id ?? null;
  }, [entries]);

  /** A library change, committed: tell every surface once. */
  const changed = useCallback(() => {
    setTick((t) => t + 1);
    if (ready) store.announce();
    else bump();
  }, [ready, store, bump]);

  const go = useCallback((next: Screen) => {
    setConfirm(null);
    setEarlyFor(null);
    setMessage(null);
    setRevealed(false);
    setNow(Date.now());
    setScreen(next);
  }, []);

  // Leaving the reviewer: the store keeps the card, side and queue (RecallZone
  // calls exit), and focus returns to Review now.
  const leaveReview = useCallback(() => {
    fromReview.current = true;
    go({ kind: 'home' });
  }, [go]);

  // The selected Memory tab pressed again returns to the overview, saving a review first.
  const lastHome = useRef(homeSignal);
  useEffect(() => {
    if (lastHome.current === homeSignal) return;
    lastHome.current = homeSignal;
    if (screen.kind === 'review') store.exit();
    go({ kind: 'home' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeSignal]);

  // The host hides the ribbon over the focused reviewer.
  const focused = screen.kind === 'review' || screen.kind === 'early';
  useEffect(() => {
    onFocusedChange(focused);
  }, [focused, onFocusedChange]);

  // A learning break counts down; nothing here touches a card.
  useEffect(() => {
    if (!active || screen.kind === 'review') return;
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, [active, screen.kind]);

  // Move screen-reader focus to the new screen's heading, or back to Review now.
  useEffect(() => {
    if (!active) return;
    if (fromReview.current && screen.kind === 'home') {
      fromReview.current = false;
      if (reviewRef.current) {
        focusOn(reviewRef);
        return;
      }
    }
    const handle = headingRef.current ? findNodeHandle(headingRef.current) : null;
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  }, [screen.kind, active]);

  // One fetch per chapter for the session; the lists never load text.
  const chapterText = useCallback(
    async (p: Pick<Passage, 'book' | 'chapter' | 'verse_start' | 'verse_end'>): Promise<string> => {
      const key = `${p.book}:${p.chapter}`;
      let verses = chapters.current.get(key);
      if (!verses) {
        verses = await text.getChapter(p.book, p.chapter);
        chapters.current.set(key, verses);
      }
      return verses
        .filter((v) => v.verse >= p.verse_start && v.verse <= p.verse_end)
        .map((v) => v.text)
        .join(' ');
    },
    [text],
  );
  useEffect(() => {
    chapters.current.clear();
  }, [text]);

  const pageId = screen.kind === 'passage' || screen.kind === 'preview' ? screen.id : null;
  const entry = pageId === null ? null : entries.find((e) => e.passage.id === pageId) ?? null;
  const current: Passage | null = pageId === null ? null : entry?.passage ?? later.find((p) => p.id === pageId) ?? null;
  const currentKey = current ? `${current.id}:${current.verse_start}-${current.verse_end}` : null;
  useEffect(() => {
    if (!current || !currentKey) return;
    let live = true;
    setPageText({ key: currentKey, text: null, failed: false });
    chapterText(current)
      .then((t) => live && setPageText({ key: currentKey, text: t, failed: false }))
      .catch(() => live && setPageText({ key: currentKey, text: null, failed: true }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey, chapterText]);

  // One step back inside Memory. False at the overview: the host returns to the caller.
  const back = useCallback((): boolean => {
    if (screen.kind === 'home' && earlyFor !== null) setEarlyFor(null);
    else if (screen.kind === 'home') return false;
    else if (screen.kind === 'picker' && pickerBack.current) pickerBack.current();
    else if (screen.kind === 'passage') go(screen.from === 'browse' ? { kind: 'browse', tab: 'all' } : { kind: 'later' });
    else if (screen.kind === 'preview') go({ kind: 'passage', id: screen.id, from: 'browse' });
    else if (screen.kind === 'early') go({ kind: 'home' });
    else if (screen.kind === 'review') {
      store.exit();
      leaveReview();
    } else go({ kind: 'home' });
    return true;
  }, [screen, earlyFor, go, store, leaveReview]);
  backRef.current = back;
  // Gone (a fault caught by the host's boundary): Back and the ribbon return to the host.
  useEffect(
    () => () => {
      backRef.current = null;
      onFocusedChange(false);
    },
    [backRef, onFocusedChange],
  );

  const pickerDone = (mode: PickerMode, id?: number) => {
    if (mode === 'edit' && id !== undefined) go({ kind: 'passage', id, from: 'browse' });
    else if (mode === 'learn') go({ kind: 'later' });
    else go({ kind: 'home' });
  };

  const onConfirmPicker = (ref: PassageRef) => {
    if (screen.kind !== 'picker' || !ready) return;
    const label = reference({ book: ref.book, chapter: ref.chapter, verse_start: ref.verseStart, verse_end: ref.verseEnd });
    const today = logicalToday();
    let result: PassageResult;
    if (screen.mode === 'add') result = memory.add(ref, today);
    else if (screen.mode === 'edit' && screen.id !== undefined) result = memory.editRange(screen.id, ref.verseStart, ref.verseEnd);
    else if (screen.mode === 'learn' && screen.id !== undefined) result = memory.learnRange(screen.id, ref.verseStart, ref.verseEnd, today);
    else return;
    const why = refusal(result, label);
    if (why) {
      setMessage(why); // the picker keeps its book, chapter and range for a retry
      return;
    }
    changed();
    pickerDone(screen.mode, screen.id);
  };

  const onSaveForLater = (ref: PassageRef) => {
    if (!ready) return;
    const label = reference({ book: ref.book, chapter: ref.chapter, verse_start: ref.verseStart, verse_end: ref.verseEnd });
    const why = refusal(memory.saveForLater(ref), label);
    if (why) {
      setMessage(why);
      return;
    }
    changed();
    go({ kind: 'later' });
  };

  const cardAction = (kind: 'pause' | 'resume' | 'unbury') => {
    const card = entry?.card;
    if (!card) return;
    const target = { cardId: card.card_id, revision: card.revision };
    const r = kind === 'pause' ? store.pause(target) : kind === 'unbury' ? store.unbury(target) : store.resumeCard(target);
    const why = outcomeMessage(r);
    setMessage(why);
    setTick((t) => t + 1);
  };

  // Every subpage's top bar: the shared `<` Back, a centred title and its own icon actions (S03, js/cards.js).
  const header = (title: string, onBack: () => void, backLabel: string, right?: ReactNode) => (
    <View style={styles.pageHeader}>
      <PageHeader title={title} onBack={onBack} backLabel={backLabel} titleRef={headingRef} right={right} />
    </View>
  );
  const icon = t?.icon ?? tokens.color.ink;
  const editVerses = (p: Passage) =>
    go({ kind: 'picker', mode: 'edit', id: p.id, initial: { book: p.book, chapter: p.chapter, start: p.verse_start, end: p.verse_end } });

  const browseTab = screen.kind === 'browse' ? screen.tab : 'all';
  const listed = entries.filter((e) =>
    browseTab === 'all'
      ? true
      : browseTab === 'due'
        ? e.eligibility === 'ready'
        : browseTab === 'paused'
          ? e.eligibility === 'paused'
          : e.eligibility === 'buried',
  );
  const today = logicalToday();
  const words = current && pageText?.key === currentKey ? pageText.text : null;

  return (
    <View style={styles.fill}>
      {screen.kind === 'review' || screen.kind === 'early' ? (
        // The reviewer is a full Page, the one safe-area owner, so it skips the library's padding.
        <View style={[styles.full, { backgroundColor: reviewGround }]} accessibilityViewIsModal>
          {screen.kind === 'review' ? (
            <RecallZone store={store} text={text} onExit={leaveReview} />
          ) : (
            <EarlyReview store={store} text={text} cardId={screen.cardId} onDone={() => go({ kind: 'home' })} />
          )}
        </View>
      ) : (
      <View style={[screen.kind === 'home' && earlyFor === null ? styles.wrapHome : styles.wrap, t?.wrap, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
        {screen.kind === 'home' && earlyFor !== null && (
          <EarlyConfirm onStart={() => go({ kind: 'early', cardId: earlyFor })} onCancel={() => setEarlyFor(null)} />
        )}
        {screen.kind === 'home' && earlyFor === null && (
          <MemoryHome
            snapshot={snapshot}
            status={reviews.status}
            onRetry={reviews.retry}
            cardCount={entries.length}
            learningCount={entries.length}
            laterCount={later.length}
            onReview={() => go({ kind: 'review' })}
            onBrowse={() => go({ kind: 'browse', tab: 'all' })}
            onLater={() => go({ kind: 'later' })}
            onAdd={() => go({ kind: 'picker', mode: 'add' })}
            onClose={onClose}
            onOpenSettings={onOpenSettings}
            settingsAttention={settingsAttention}
            onReviewEarly={waitingCard ? () => setEarlyFor(waitingCard) : undefined}
            onBuried={() => go({ kind: 'browse', tab: 'buried' })}
            onSafekeeping={onOpenSafekeeping}
            now={now}
            headingRef={headingRef}
            reviewRef={reviewRef}
          />
        )}

        {screen.kind === 'browse' && (
          <ScrollView contentContainerStyle={styles.scroll}>
            {header(
              'Browse cards',
              () => go({ kind: 'home' }),
              'Back to Memory',
              <IconButton accessibilityLabel="Add a passage" onPress={() => go({ kind: 'picker', mode: 'add' })} disabled={!ready}>
                <LineIcon name="plus" color={icon} />
              </IconButton>,
            )}
            {/* Library's underlined tab bar, not boxed chips (S03). */}
            <View style={[styles.tabs, t?.tabs]} accessibilityRole="tablist">
              {TABS.map((tab) => {
                const selected = browseTab === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => go({ kind: 'browse', tab: tab.key })}
                    accessibilityRole="tab"
                    accessibilityLabel={tab.label}
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
                  >
                    <Text style={[styles.tabLabel, t?.tabLabel, selected && [styles.tabSelected, t?.tabSelected]]}>{tab.label}</Text>
                    <View style={[styles.underline, selected && [styles.underlineSelected, t?.underlineSelected]]} />
                  </Pressable>
                );
              })}
            </View>
            {listed.length === 0 ? <Text style={[styles.empty, t?.empty]}>No cards here.</Text> : null}
            {listed.map((e) => {
              const ref = reference(e.passage);
              const state = stateText(e, now, today);
              // The mockup's studySlip: a large serif reference, its state, and a trailing flow arrow.
              return (
                <Pressable
                  key={e.passage.id}
                  onPress={() => go({ kind: 'passage', id: e.passage.id, from: 'browse' })}
                  accessibilityRole="button"
                  accessibilityLabel={`${ref}, ${state}`}
                  style={({ pressed }) => [styles.slip, t?.slip, pressed && styles.pressed]}
                >
                  <View style={styles.slipCopy}>
                    <Text style={[styles.slipRef, t?.slipRef]}>{ref}</Text>
                    <Text style={[styles.slipState, t?.slipState]}>{state}</Text>
                  </View>
                  <FlowArrow color={t?.arrow ?? tokens.color.thread} />
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {screen.kind === 'later' && (
          <ScrollView contentContainerStyle={styles.scroll}>
            {header('Saved for later', () => go({ kind: 'home' }), 'Back to Memory')}
            {later.length === 0 ? (
              <Text style={[styles.empty, t?.empty]}>Mark a verse while reading, or add a passage and choose Save for later.</Text>
            ) : null}
            {later.map((p) => (
              <RuledRow
                key={p.id}
                icon="memory"
                title={reference(p)}
                detail={p.source === 'added' ? 'Saved from the picker' : `Marked while reading ${chapterBookName(p.book)} ${p.chapter}`}
                onPress={() => go({ kind: 'passage', id: p.id, from: 'later' })}
              />
            ))}
          </ScrollView>
        )}

        {screen.kind === 'passage' && (
          <ScrollView contentContainerStyle={styles.scroll}>
            {header(
              screen.from === 'browse' ? 'Card details' : 'Saved passage',
              back,
              screen.from === 'browse' ? 'Back to Browse cards' : 'Back to Saved for later',
              current ? (
                <IconButton accessibilityLabel="Edit card" onPress={() => editVerses(current)} disabled={!ready}>
                  <LineIcon name="pen" color={icon} />
                </IconButton>
              ) : undefined,
            )}
            {!current ? (
              <Text style={[styles.empty, t?.empty]}>This passage was removed.</Text>
            ) : (
              <>
                {/* The mockup's detail: state eyebrow, serif reference, the quotation, its credit and the recall mode. */}
                <View style={styles.detail}>
                  {entry ? <Text style={[styles.eyebrow, t?.eyebrow]}>{stateText(entry, now, today).toUpperCase()}</Text> : null}
                  <Text style={[styles.detailRef, t?.detailRef]}>{reference(current)}</Text>
                  {pageText?.key === currentKey && pageText.failed ? (
                    <Text style={[styles.message, t?.message]}>Couldn&apos;t load the text. It shows again when it can be loaded.</Text>
                  ) : (
                    <Text style={[styles.quotation, t?.passageText]}>{words || 'Loading…'}</Text>
                  )}
                  {text.attribution() ? <Text style={[styles.attribution, t?.attribution]}>{text.attribution()}</Text> : null}
                  {entry?.card ? (
                    <Text style={[styles.mode, t?.fact]}>{presentation(entry.card).fullRecall ? 'Recite from reference' : 'Fill in the gaps'}</Text>
                  ) : null}
                  <Text style={[styles.mode, t?.fact]}>
                    {current.source === 'added' ? 'Added from the picker' : `Marked while reading ${chapterBookName(current.book)} ${current.chapter}`}
                  </Text>
                </View>
                {message ? <Text style={[styles.message, t?.message]} accessibilityRole="alert">{message}</Text> : null}

                {/* Every card action is an icon RuledRow (S03, js/cards.js). Preview, Review early and Start over are the app's own. */}
                {confirm === null && (
                  <View>
                    {current.promoted_at === null ? (
                      <RuledRow
                        icon="memory"
                        title="Start learning"
                        detail="Choose the verses to learn"
                        disabled={!ready}
                        onPress={() =>
                          go({
                            kind: 'picker',
                            mode: 'learn',
                            id: current.id,
                            initial: { book: current.book, chapter: current.chapter, start: current.verse_start, end: current.verse_end },
                          })
                        }
                      />
                    ) : (
                      <RuledRow
                        icon="read"
                        title="Preview"
                        detail="Nothing is graded or saved"
                        accessibilityHint="Shows the card without grading it. Nothing is saved."
                        onPress={() => go({ kind: 'preview', id: current.id })}
                      />
                    )}
                    <RuledRow icon="pen" title="Edit card" detail="Change its verses" disabled={!ready} onPress={() => editVerses(current)} />
                    {entry?.card && (entry.eligibility === 'scheduled' || entry.eligibility === 'waiting') ? (
                      <RuledRow icon="calendar" title="Review early" onPress={() => setConfirm('early')} />
                    ) : null}
                    {entry?.card ? (
                      entry.eligibility === 'paused' ? (
                        <RuledRow icon="play" title="Resume card" onPress={() => cardAction('resume')} />
                      ) : (
                        <RuledRow icon="pause" title="Pause card" onPress={() => cardAction('pause')} />
                      )
                    ) : null}
                    {entry?.card && entry.eligibility === 'buried' ? (
                      <RuledRow icon="time" title="Unbury now" onPress={() => cardAction('unbury')} />
                    ) : null}
                    {current.promoted_at !== null && (
                      <RuledRow icon="reset" title="Start over" detail="Its schedule begins again" disabled={!ready} onPress={() => setConfirm('reset')} />
                    )}
                    <RuledRow
                      icon="trash"
                      tone="danger"
                      title={current.promoted_at === null ? 'Delete passage' : 'Delete card'}
                      disabled={!ready}
                      onPress={() => setConfirm('delete')}
                    />
                  </View>
                )}

                {confirm === 'early' && entry?.card && (
                  <EarlyConfirm
                    onStart={() => go({ kind: 'early', cardId: entry.card!.card_id })}
                    onCancel={() => setConfirm(null)}
                  />
                )}

                {confirm === 'reset' && (
                  <View style={styles.confirm}>
                    <Text style={[styles.confirmText, t?.confirmText]}>Start over? Its schedule goes back to the beginning, as a new card.</Text>
                    <View style={styles.toolbar}>
                      <ActionButton
                        label="Start over"
                        onPress={() => {
                          memory.reset(current.id, logicalToday());
                          setConfirm(null);
                          changed();
                        }}
                      />
                      <ActionButton label="Cancel" variant="link" onPress={() => setConfirm(null)} />
                    </View>
                  </View>
                )}

                {confirm === 'delete' && (
                  <View style={styles.confirm}>
                    <Text style={[styles.confirmText, styles.dangerCopy, t?.dangerCopy]}>
                      Delete {reference(current)}? Its card and schedule go too. This can&apos;t be undone.
                    </Text>
                    <View style={styles.toolbar}>
                      <Pressable
                        style={[styles.danger, t?.danger]}
                        onPress={() => {
                          const from = screen.from;
                          memory.remove(current.id);
                          changed();
                          go(from === 'browse' ? { kind: 'browse', tab: 'all' } : { kind: 'later' });
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${reference(current)}`}
                      >
                        <Text style={[styles.dangerText, t?.dangerText]}>Delete</Text>
                      </Pressable>
                      <ActionButton label="Cancel" variant="link" onPress={() => setConfirm(null)} />
                    </View>
                  </View>
                )}
              </>
            )}
          </ScrollView>
        )}

        {screen.kind === 'preview' && (
          <ScrollView contentContainerStyle={styles.scroll}>
            {header('Preview', back, 'Back to the card')}
            <Text style={[styles.fact, t?.fact]}>A look at the card. Nothing is graded or saved, and its schedule is unchanged.</Text>
            {!current || !entry?.card ? (
              <Text style={[styles.empty, t?.empty]}>This card was removed.</Text>
            ) : !words ? (
              <Text style={[styles.empty, t?.empty]}>{pageText?.key === currentKey && pageText.failed ? "Couldn't load the text." : 'Loading…'}</Text>
            ) : (
              <PreviewFace
                reference={reference(current)}
                faces={reviewFaces(words, presentation(entry.card), current.id)}
                revealed={revealed}
                onReveal={() => setRevealed(true)}
              />
            )}
          </ScrollView>
        )}

        {screen.kind === 'picker' && (
          <View style={styles.pickerWrap}>
            <PassagePicker
              mode={screen.mode}
              text={text}
              initial={screen.initial}
              message={message}
              onSelectionChange={() => setMessage(null)}
              backRef={pickerBack}
              onConfirm={onConfirmPicker}
              onSaveForLater={screen.mode === 'add' ? onSaveForLater : undefined}
              onCancel={() => pickerDone(screen.mode === 'add' ? 'add' : screen.mode, screen.id)}
            />
          </View>
        )}
      </View>
      )}
    </View>
  );
}

/** The consequence of reviewing early, said before it starts. */
function EarlyConfirm({ onStart, onCancel }: { onStart: () => void; onCancel: () => void }) {
  const t = readerTone(useReaderPalette());
  return (
    <View style={styles.confirm}>
      <Text style={[styles.confirmTitle, t?.confirmTitle]} accessibilityRole="header">
        Review early?
      </Text>
      <Text style={[styles.confirmText, t?.confirmText]}>{EARLY_CONSEQUENCE}</Text>
      <View style={styles.toolbar}>
        <ActionButton label="Review early" onPress={onStart} />
        <ActionButton label="Cancel" variant="link" onPress={onCancel} />
      </View>
    </View>
  );
}

/** Preview's two faces, on paper: the question, then the answer. No ratings. */
function PreviewFace({
  reference: ref,
  faces,
  revealed,
  onReveal,
}: {
  reference: string;
  faces: ReturnType<typeof reviewFaces>;
  revealed: boolean;
  onReveal: () => void;
}) {
  const t = readerTone(useReaderPalette());
  return (
    <View style={styles.preview}>
      <Text style={[styles.previewRef, t?.previewRef]}>{ref}</Text>
      {revealed ? (
        <Text style={[styles.passageText, t?.passageText]}>
          {faces.answer.map((p, i) => (
            <Text key={i} style={p.filled ? [styles.filled, t?.filled] : undefined}>
              {p.text}
            </Text>
          ))}
        </Text>
      ) : (
        <Text
          style={[styles.passageText, t?.passageText]}
          accessibilityLabel={faces.prompt
            .map((p) => ('blank' in p ? ' blank ' : 'stub' in p ? ` blank, starts with ${p.stub} ` : p.text))
            .join('')
            .replace(/\s+/g, ' ')
            .trim()}
        >
          {faces.prompt.map((p, i) =>
            'blank' in p ? (
              <Text key={i} style={[styles.filled, t?.filled]}>
                {'      '}
              </Text>
            ) : 'stub' in p ? (
              <Text key={i} style={[styles.filled, t?.filled]}>
                {`${p.stub}    `}
              </Text>
            ) : (
              <Text key={i}>{p.text}</Text>
            ),
          )}
        </Text>
      )}
      {!revealed ? <ActionButton label="Show the words" variant="secondary" onPress={onReveal} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  wrap: {
    flex: 1,
    backgroundColor: tokens.color.paper,
    paddingHorizontal: 24,
  },
  wrapHome: {
    flex: 1,
    backgroundColor: tokens.color.paper,
  },
  full: { flex: 1, backgroundColor: tokens.color.reviewInk },
  scroll: {
    paddingBottom: 40,
    gap: 4,
  },
  pickerWrap: {
    flex: 1,
  },
  // The shared PageHeader keeps its own gutter; pull it out to the page edge's 24.
  pageHeader: { marginHorizontal: -tokens.space[3] },
  homeHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: tokens.space[2],
    paddingBottom: 8,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  attentionDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: tokens.color.madder,
  },
  bigTitle: {
    flex: 1,
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 44,
    lineHeight: 50,
    color: tokens.color.ink,
  },
  hero: {
    backgroundColor: tokens.color.reviewInk,
    marginTop: tokens.space[2],
    paddingHorizontal: 24,
    paddingTop: 36,
    paddingBottom: 26,
    overflow: 'hidden',
    position: 'relative',
  },
  // Upper right, beside the headline and clear of the counts and the cream button below (S03).
  heroRosette: {
    position: 'absolute',
    right: -14,
    top: 12,
  },
  heroContent: {
    gap: tokens.space[3],
  },
  heroTitle: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 34,
    lineHeight: 40,
    maxWidth: '78%',
    color: tokens.color.reversed,
  },
  heroCount: {
    fontFamily: tokens.font.scriptureDisplay,
    fontStyle: 'italic',
    fontSize: 46,
    color: tokens.color.foil,
  },
  heroNote: { fontFamily: tokens.font.display, fontSize: 15, lineHeight: 22, maxWidth: '80%', color: tokens.color.reversed },
  counts: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space[4] },
  count: { fontFamily: tokens.font.display, fontSize: 13, color: tokens.color.reviewMuted },
  countNumber: { fontFamily: tokens.font.display, fontWeight: '700', color: tokens.color.reversed },
  homeBody: {
    paddingHorizontal: 24,
  },
  section: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 22,
    color: tokens.color.ink,
    paddingTop: tokens.space[6],
    paddingBottom: tokens.space[2],
  },
  // Library's tab bar (src/library/Library.tsx): muted labels, the selected one bold over a 2 pt rule.
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: tokens.space[6],
    marginBottom: tokens.space[1],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: tokens.color.ink15,
  },
  tab: { minHeight: tokens.control.minTarget, minWidth: tokens.control.minTarget, justifyContent: 'flex-end' },
  tabLabel: {
    fontFamily: tokens.font.display,
    fontSize: 15,
    color: tokens.color.ink60,
    paddingBottom: tokens.space[2],
  },
  tabSelected: { fontFamily: tokens.font.display, color: tokens.color.thread, fontWeight: '700' },
  underline: { height: 2, backgroundColor: 'transparent' },
  underlineSelected: { backgroundColor: tokens.color.thread },
  pressed: { opacity: 0.7 },
  // The mockup's studySlip (styles.css .slip).
  slip: {
    minHeight: tokens.control.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: tokens.color.ink15,
  },
  slipCopy: { flex: 1, gap: 6 },
  slipRef: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 27,
    lineHeight: 31,
    letterSpacing: -0.6,
    color: tokens.color.ink,
  },
  slipState: { fontFamily: tokens.font.display, fontSize: 13, lineHeight: 18, color: tokens.color.ink60 },
  detail: { gap: 6, paddingTop: tokens.space[3], paddingBottom: tokens.space[4] },
  detailRef: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -0.6,
    color: tokens.color.ink,
  },
  quotation: {
    fontFamily: tokens.font.scripture,
    fontSize: 22,
    lineHeight: 31,
    color: tokens.color.ink,
    paddingTop: tokens.space[2],
  },
  mode: { fontFamily: tokens.font.display, fontSize: 13, lineHeight: 20, color: tokens.color.ink60 },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
    paddingVertical: 4,
  },
  empty: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    color: tokens.color.ink40,
    paddingVertical: 8,
  },
  eyebrow: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 11,
    letterSpacing: 1.3,
    color: tokens.color.ink60,
  },
  passageText: {
    fontFamily: tokens.font.scripture,
    fontStyle: 'italic',
    fontSize: 18,
    lineHeight: 27,
    color: tokens.color.ink,
    paddingVertical: 8,
  },
  filled: {
    color: tokens.color.thread,
    textDecorationLine: 'underline',
    textDecorationColor: tokens.color.thread,
  },
  preview: { gap: tokens.space[3], paddingTop: tokens.space[3] },
  previewRef: { fontFamily: tokens.font.scripture, fontStyle: 'italic', fontSize: 22, color: tokens.color.thread },
  attribution: {
    fontFamily: tokens.font.mono,
    fontSize: 10,
    color: tokens.color.ink40,
  },
  fact: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    color: tokens.color.ink40,
    paddingVertical: 6,
  },
  danger: {
    minHeight: tokens.control.minTarget,
    paddingHorizontal: 18,
    borderRadius: tokens.radius.input,
    borderWidth: 1,
    borderColor: tokens.color.madder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: {
    fontFamily: tokens.font.display,
    fontSize: 15,
    color: tokens.color.madder,
  },
  confirm: {
    gap: 8,
    paddingTop: 4,
  },
  confirmTitle: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 18,
    color: tokens.color.ink,
  },
  confirmText: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    color: tokens.color.ink,
  },
  dangerCopy: {
    color: tokens.color.madder,
  },
  message: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    color: tokens.color.madder,
  },
});

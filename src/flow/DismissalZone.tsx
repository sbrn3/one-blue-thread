import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { AppState, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { headnoteReference, type ContentsRow, type Headnote } from '../headnote';
import type { ExpectedSeal, OpenClothState, SavePickResult, SealPickState } from '../log/tapestry';
import { choiceExcerpt, eligibleChoices, type VerseChoice } from '../tapestry/choices';
import { gapFacts, sealedClock, type JournalSnapshot, type JournalSummary, type SealTime } from '../tapestry/history';
import {
  replayCaption,
  replayControl,
  type ReplayFrame,
  type ReplayHistory,
  type ReplayStatus,
} from '../tapestry/replay';
import { bookName, chapterBookName, verseReference } from '../text/canon';
import { useAppearance } from '../ui/Appearance';
import { BookCloth } from '../ui/art/Binding';
import { Tapestry, TapestryThumbnail } from '../ui/art/Tapestry';
import { peekHeldCloth, releaseHeldCloth, type HeldClothImage } from '../ui/art/heldCloth';
import { H as CLOTH_H, W as CLOTH_W } from '../tapestry/scene';
import { DEBUG_SEAL_TIMING, sinceSeal } from './sealTiming';
import { CLOTH_BLEED, ZONE_GUTTER, journalClothWidth, offerSheetWidth, offerThumbSize } from './journalLayout';
import { hasCloth, panelProgress } from '../tapestry/valley';
import { PANEL_CHAPTERS, clothKey, holdDetails, panelOf, type SceneRepair, type WeaveSnapshot } from '../tapestry/scene';
import { pieceKey } from '../tapestry/collection';
import { NextBook } from './NextBook';
import type { QuickPick } from '../library/nextBook';
import { Contents } from '../ui/Contents';
import { ActionButton, IconButton, RuledRow } from '../ui/controls';
import { PageHeader, focusOn } from '../ui/Page';
import { LineIcon, type LineIconName } from '../ui/LineIcon';
import { useMotion } from '../ui/motion';
import { Ornament } from '../ui/Ornament';
import { OverviewLink } from '../ui/OverviewLink';
import { usePaneFocusable } from '../ui/paneFocus';
import { PARTIAL_MAX, Sheet } from '../ui/Sheet';
import { tokens, type Light } from '../ui/tokens';
import { PickRetry } from './PickRetry';
import { pickFailureAction } from './pickFailure';
import { keepsReplayPlace } from './sealHandoff';
import { dueLine, journalRows, offerDecision, sealEndState, type HeldPrior, type SealView } from './sealPage';

interface DismissalZoneProps {
  book: string;
  chapter: number;
  /**
   * Today's reading is sealed: the journal. Unsealed (false) it shows nothing:
   * seal-flow S03 keeps the seal on the passage page and the journal on its own
   * page. Defaults to sealed.
   */
  sealed?: boolean;
  /** The zone's own layout. */
  onLayout?: (e: LayoutChangeEvent) => void;
  /**
   * seal-flow S03 (plates C05, D09): the journal's own page header, Back on the
   * left ("Back to the reading"), the replay control on the right. Omitted, no header.
   */
  onBack?: () => void;
  /** The header title, for focus on arrival. */
  titleRef?: Ref<Text>;
  /**
   * The journal page is on screen and at rest. A fresh seal's reveal starts
   * only then; hidden mid-reveal, the reveal stops and the cloth settles.
   */
  visible?: boolean;
  /**
   * seal-flow S03: the book's cloth as it stood before this seal (its open
   * tail of days away included), held while the journal slides in and woven
   * over by the reveal. Null: the replay timeline's own earlier frame.
   */
  prior?: HeldPrior | null;
  /** The logical day the reading was sealed on, for the journal's date line. */
  day: string;
  /** The sealed reading's title ("Psalm 23", "Genesis 1–20"): the journal's heading and Read again's detail. */
  readingLabel: string;
  /** Weave the closing row in: only for a seal made just now. */
  animateCloth?: boolean;
  /** The due-count row's Memory tab (seal-flow S04, D11). */
  onMemory?: () => void;
  /**
   * tapestry-art S13: My tapestries, the Library's section (no argument), or
   * this cloth enlarged there by its detail key (`book:panel`).
   */
  onTapestries?: (piece?: string) => void;
  justFinishedBook: string | null;
  /** end-of-book S01: the finished book waits for its next one and nothing is staged. Asked only at a book's end. */
  needsNextBookPick: boolean;
  /** The chapter a chosen book continues at (resumeChapter). */
  resumeAt: (book: string) => number;
  /** end-of-book S02: the question's few ideas (quickPicks). */
  quickPicksFor: (finishedBook: string) => QuickPick[];
  /** Today's seal exists, so a headnote can be offered (docs/plans/bibleproject-book-videos). */
  canWriteHeadnote: boolean;
  /** Today's headnote, once kept. */
  headnote: Headnote | null;
  onWriteHeadnote: () => void;
  /** The just-finished reading's contents, when it has any headnotes; null shows none (no empty list, no nudge). */
  finishedContents: ContentsRow[] | null;
  /** Back to the top of the sealed reading. */
  onReadAgain: () => void;
  /** The book's contents page in the Library. */
  onContents?: () => void;
  /** The reading chosen for the next day ("Mark 4"), or null. */
  pendingReading: string | null;
  /** tapestry-art S01 — the sealed book's coverage from the log; null shows nothing. */
  journal?: JournalSnapshot | null;
  /** Reload the journal's facts after a failed read, on the same day. */
  onRetryJournal?: () => void;
  /** tapestry-art S08 — optional event-accurate replay history for the sealed book. */
  replayHistory?: ReplayHistory | null;
  /** tapestry-art S08 — called when a fresh-seal reveal or replay reaches its final frame. */
  onReplayComplete?: (mode: 'seal' | 'replay') => void;
  /** tapestry-art S08 — called when a fresh-seal reveal or replay is stopped or cancelled. */
  onReplayCancel?: (mode: 'seal' | 'replay') => void;
  /**
   * S08 seal handoff (plates e-return0…2): the open cloth that stood over the
   * seal. It stays on screen while the journal loads and the sealed cloth is
   * woven, and the fresh seal's band is revealed over it: never a placeholder
   * or a blank box between the two.
   */
  sealedFrom?: OpenClothState | null;
  /** tapestry-art S09 — committed pick state and pre-choice scene for this seal. */
  pickState?: SealPickState | null;
  /** tapestry-art S09 — live db/day/reading/active generation; changes close stale prompts. */
  pickGeneration?: string;
  /** tapestry-art S09 — one-shot offer armed only after a committed fresh seal. */
  pickOfferArmed?: boolean;
  /** tapestry-art S09 — called when the one-shot offer is consumed or suppressed. */
  onPickOfferConsumed?: () => void;
  /** seal-flow S04: the page model's view, for the offer (sealPage.ts offerDecision). Default: the settled journal. */
  pageView?: SealView;
  /** seal-flow S04: Read is the tab on screen (the offer is spent when it is not). */
  offerActive?: boolean;
  /** seal-flow S04: another sheet or overlay is over Read: the offer is spent unshown. */
  offerCompeting?: boolean;
  /** seal-flow S04 (D11): Memory's due count, the tab badge's own; undefined while unknown. */
  dueCount?: number;
  /**
   * seal-flow S03 recheck: the held image of a seal still being committed, mounted
   * (unseen) from `begin` so it is decoded before the slide shows it.
   */
  preloadImageKey?: string | null;
  /** tapestry-art S09 — synchronous save/remove handler backed by savePick(). */
  onSavePick?: (
    expectedSeal: ExpectedSeal,
    expectedPickId: number | null,
    eligibleIds: readonly number[],
    verse: number | null,
    previewKey: string | null,
  ) => SavePickResult;
  /** tapestry-art S09 — active translation id so WEB source stays visible when it differs. */
  activeTranslation?: string | null;
  /** What else the seal opened (the monthly questions, the year review): offers beside completion, never before it. */
  children?: ReactNode;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The journal's date line, as the mockup's: "Thursday · 17 December". */
export function journalDate(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return '';
  const date = new Date(Date.UTC(y, m - 1, d));
  return `${WEEKDAYS[date.getUTCDay()]} · ${d} ${MONTHS[m - 1]}`;
}

/** The day's sealed passage, as recorded: "James 1:13–27". */
export function sealedPassage(s: JournalSummary): string | null {
  if (!s.sealedRange) return null;
  const { first, last } = s.sealedRange;
  return `${chapterBookName(s.book)} ${s.chapter}:${first === last ? first : `${first}–${last}`}`;
}

/** "3 of 5 chapters woven" from the two counts. */
export function wovenCount(woven: number, total: number): string {
  return `${woven} of ${total} ${total === 1 ? 'chapter' : 'chapters'} woven`;
}

/** "3 of 5 chapters woven" — whole chapters only, every sealed part counted together. */
export function chaptersWovenLine(s: JournalSummary): string {
  return wovenCount(s.chaptersWoven, s.chapterTotal);
}

/**
 * tapestry-art S05 — a long book hangs in panels of twenty chapters: the
 * sealed chapter's panel and its own count ("Chapters 141–150: 3 of 10
 * woven"). Null for a book that fits one panel, which keeps the short format.
 */
export function panelWovenLine(weave: WeaveSnapshot, chapter: number): string | null {
  if (weave.chapterTotal <= PANEL_CHAPTERS) return null;
  const p = panelProgress(weave, chapter);
  const range = p.first === p.last ? `Chapter ${p.first}` : `Chapters ${p.first}–${p.last}`;
  return `${range}: ${p.woven} of ${p.total} woven`;
}

/** The sealed chapter's own progress while it is still partial, else null. */
export function versesWovenLine(s: JournalSummary): string | null {
  if (s.versesWoven >= s.verseTotal) return null;
  return `Chapter ${s.chapter}: ${s.versesWoven} of ${s.verseTotal} verses woven`;
}

// fidelity (plates screen-flask, screen-dates): the sealed reading's facts sit
// on one small row under the cloth ("✓ Reading sealed · 5 of 5 chapters
// woven"); a long book's panel, a part-read chapter and a part sitting add a
// quiet line each, so no fact the reader had is lost.
function JournalSummaryBlock({ journal, onRetry }: { journal: JournalSnapshot; onRetry?: () => void }) {
  const { palette } = useAppearance();
  if (journal.status === 'missing') return null;
  if (journal.status === 'error') {
    return (
      <View style={styles.journal}>
        <Text style={[styles.journalLine, { color: palette.muted }]} accessibilityLiveRegion="polite">
          Couldn&apos;t load what you&apos;ve woven. Your reading is still sealed.
        </Text>
        {onRetry ? <ActionButton label="Try again" variant="link" onPress={onRetry} style={styles.journalRetry} /> : null}
      </View>
    );
  }
  const { summary } = journal;
  const verses = versesWovenLine(summary);
  const passage = verses || !coversChapter(summary) ? sealedPassage(summary) : null;
  const panel = panelWovenLine(journal.weave, summary.chapter);
  if (!passage && !panel && !verses) return null;
  return (
    <View style={styles.journal}>
      {passage ? <Text style={[styles.journalLine, { color: palette.muted }]}>{passage}</Text> : null}
      {panel ? <Text style={[styles.journalLine, { color: palette.muted }]}>{panel}</Text> : null}
      {verses ? <Text style={[styles.journalLine, { color: palette.muted }]}>{verses}</Text> : null}
    </View>
  );
}

/** The sitting covered its whole chapter (or its range is unknown). */
function coversChapter(s: JournalSummary): boolean {
  return !s.sealedRange || (s.sealedRange.first <= 1 && s.sealedRange.last >= s.verseTotal);
}

/** A small capitals line between two short rules, as the plates' "— UNDYED LINEN —". */
function RuledCaps({ text, color, rule, chevron = false }: { text: string; color: string; rule: string; chevron?: boolean }) {
  return (
    <View style={styles.ruled}>
      <View style={[styles.ruledLine, { backgroundColor: rule }]} />
      <Text style={[styles.caps, { color }]}>{text}</Text>
      {chevron ? <LineIcon name="down" size={12} color={color} /> : null}
      <View style={[styles.ruledLine, { backgroundColor: rule }]} />
    </View>
  );
}

/** The sealed time's light, by the sky icons Settings uses for the reading light. */
const SKY_ICON: Record<Light, LineIconName> = { dawn: 'skyDawn', day: 'skyDay', dusk: 'skyDusk', night: 'skyNight' };

/** What the journal's one replay control shows and does, by playback status (replay.ts replayControl). */
const REPLAY_ICON: Record<'pause' | 'resume' | 'replay', LineIconName> = { pause: 'pause', resume: 'play', replay: 'reset' };

/**
 * S08: the cloth's replay state, shared by the journal and the open cloth over
 * the seal. Replay, pause, resume and stop never resubmit a seal or fire any
 * haptic, prompt, log or notification side effect.
 *
 * `phase` is the seal: one hook spans the open cloth and the journal (the
 * cloth is one element across the seal), and a replay watched before the
 * seal ends at the seal, in the same render: the journal starts from
 * 'stopped', as a fresh journal did, so a finished pre-seal replay never
 * reads as a finished reveal (the verse offer waits for the reveal).
 */
function useClothReplay(
  onReplayComplete?: (mode: 'seal' | 'replay') => void,
  onReplayCancel?: (mode: 'seal' | 'replay') => void,
  phase: 'open' | 'sealed' = 'sealed',
) {
  const { reduced } = useMotion();
  const [replayStatus, setReplayStatus] = useState<ReplayStatus>('stopped');
  const [replayMode, setReplayMode] = useState<'seal' | 'replay'>('replay');
  const [replayRunId, setReplayRunId] = useState(0);
  const [replayFrame, setReplayFrame] = useState<ReplayFrame | null>(null);
  // S14 (j-last): a seal's reveal that ended early (stopped, or its cloth remounted) still lets the offer open.
  const [sealRunEnded, setSealRunEnded] = useState(false);
  const [phaseShown, setPhaseShown] = useState(phase);
  if (phaseShown !== phase) {
    setPhaseShown(phase);
    setReplayStatus('stopped');
    setReplayMode('replay');
    setReplayFrame(null);
    setSealRunEnded(false);
  }

  const start = useCallback(
    (mode: 'seal' | 'replay') => {
      setReplayMode(mode);
      setReplayRunId((n) => n + 1);
      if (mode === 'seal') setSealRunEnded(false);
      if (reduced) {
        setReplayStatus('complete');
        if (mode === 'seal') setSealRunEnded(true);
        onReplayComplete?.(mode);
        return;
      }
      setReplayStatus('resumed');
    },
    [reduced, onReplayComplete],
  );

  const pause = useCallback(() => {
    setReplayStatus((prev) => (prev === 'resumed' ? 'paused' : prev));
  }, []);

  const resume = useCallback(() => {
    if (reduced) {
      setReplayStatus('complete');
      onReplayComplete?.('replay');
      return;
    }
    setReplayStatus((prev) => (prev === 'paused' ? 'resumed' : prev));
  }, [reduced, onReplayComplete]);

  const stop = useCallback(() => {
    if (replayStatus === 'resumed' || replayStatus === 'paused') {
      onReplayCancel?.(replayMode);
      if (replayMode === 'seal') setSealRunEnded(true);
    }
    setReplayStatus('stopped');
    setReplayFrame(null);
  }, [replayStatus, onReplayCancel, replayMode]);

  const done = useCallback(
    (mode: 'seal' | 'replay') => {
      setReplayStatus('complete');
      // seal-flow S04: only the seal's own reveal ends it (a replay's completion never satisfies the offer).
      if (mode === 'seal') setSealRunEnded(true);
      onReplayComplete?.(mode);
    },
    [onReplayComplete],
  );

  const cancelled = useCallback(
    (mode: 'seal' | 'replay') => {
      setReplayStatus('stopped');
      setReplayFrame(null);
      if (mode === 'seal') setSealRunEnded(true);
      onReplayCancel?.(mode);
    },
    [onReplayCancel],
  );

  const isAnimating = replayStatus === 'resumed' || replayStatus === 'paused';
  return { reduced, replayStatus, replayMode, replayRunId, replayFrame, setReplayFrame, start, pause, resume, stop, done, cancelled, isAnimating, sealRunEnded };
}

/**
 * fidelity (plates screen-open, screen-flask): the journal's heading, the same
 * before and after the seal: the date line with the light and time at right,
 * then the reading's serif title with the replay control at its right. A long
 * title ("James 5 · sitting 1 of 2") wraps in its own column; the control keeps
 * its whole 44-point target on screen beside it.
 */
function JournalHeading({
  day,
  title,
  time,
  timeLabel,
  control,
  controlComing = false,
}: {
  day: string;
  title: string;
  time: SealTime | null;
  /** The clock's accessible name ("Sealed at 6:52 am"). */
  timeLabel: (clock: string) => string;
  /** The replay control, or null (no woven cloth, or reduced motion). */
  control: { label: string; icon: LineIconName; onPress: () => void } | null;
  /** The control is on its way: its place is kept, so the title never re-wraps when it comes. */
  controlComing?: boolean;
}) {
  const { palette } = useAppearance();
  const paneFocusable = usePaneFocusable();
  const clock = sealedClock(time);
  return (
    <>
      <View style={styles.eyebrowRow}>
        <Text style={[styles.eyebrow, { color: palette.muted }]}>{journalDate(day)}</Text>
        {clock && time ? (
          <View
            style={styles.clock}
            // seal-flow S04 carry-in 2: never flattened, so turning its focus off (journal hidden) and
            // on again (reopened) keeps the same native view and its "Sealed at …" label.
            collapsable={false}
            accessible={paneFocusable}
            accessibilityLabel={timeLabel(clock)}
          >
            <LineIcon name={SKY_ICON[time.light]} size={15} color={palette.accent} />
            <Text style={[styles.clockText, { color: palette.accent }]}>{clock}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
          {title}
        </Text>
        {/* S08: replay, pause and resume at the journal's top right (plate screen-replay's
            header icon). Under reduced motion the finished cloth is the progress: no replay. */}
        {control ? (
          <IconButton accessibilityLabel={control.label} onPress={control.onPress} style={styles.replayButton}>
            <LineIcon name={control.icon} size={20} color={palette.muted} />
          </IconButton>
        ) : controlComing ? (
          <View style={styles.replayPlace} />
        ) : null}
      </View>
    </>
  );
}

interface ChoiceRowProps {
  choice: VerseChoice;
  selected: boolean;
  thumbnail: ReactNode;
  onPress: () => void;
}

/**
 * fidelity (plates screen-choose, screen-change): one offered verse as a ruled
 * row, the whole row the target: its picture, the motif in the accent, the
 * pictured words in quotation marks and the reference in small capitals. The
 * chosen row's picture is framed in the accent with a tick at the right.
 */
function ChoiceRow({ choice: c, selected, thumbnail, onPress }: ChoiceRowProps) {
  const paneFocusable = usePaneFocusable();
  const { palette } = useAppearance();
  const [focused, setFocused] = useState(false);
  const ref = `${c.reference}${c.showSourceLabel ? ` · ${c.sourceLabel}` : ''}`;
  return (
    <Pressable
      onPress={onPress}
      focusable={paneFocusable}
      collapsable={false} accessible={paneFocusable}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${c.label}, “${c.excerpt}”, ${ref}${selected ? ', chosen' : ''}`}
      accessibilityHint={selected ? undefined : 'Weaves this detail into the cloth'}
      style={({ pressed }) => [
        styles.choiceRow,
        { borderBottomColor: palette.rule },
        pressed && { backgroundColor: palette.soft },
        focused && { outlineWidth: 2, outlineStyle: 'solid', outlineColor: palette.focus, outlineOffset: -2 },
      ]}
    >
      <View style={[styles.choiceThumb, { borderColor: selected ? palette.accent : 'transparent' }]}>{thumbnail}</View>
      <View style={styles.choiceCopy}>
        {/* seal-flow S04 (D04): the current choice's tick sits beside its title. */}
        <View style={styles.choiceTitleRow}>
          <Text style={[styles.choiceLabel, { color: palette.accent }]}>{c.label}</Text>
          {selected ? <LineIcon name="check" size={16} color={palette.accent} /> : null}
        </View>
        <Text style={[styles.choiceExcerpt, { color: palette.ink }]}>“{c.excerpt}”</Text>
        <Text style={[styles.caps, styles.choiceRef, { color: palette.muted }]}>{ref}</Text>
      </View>
    </Pressable>
  );
}

// §04 zone 5 — deliberately terminal. The reading journal (edition-fidelity-
// complete S02, the mockup's finish): date, the sealed chapter, its cloth,
// "Reading sealed" and its ruled rows. The book-end question (the next book)
// appears only on the day a book is finished; the book end offers no verses
// to learn and no way on to Memory (story 9, owner 2026-12-25), and
// bookmarks stay as they are. Engagement is not the goal;
// the reading is, and it happens off-screen. The
// next-book queue (§04) is refilled by the user here, never
// auto-picked — a finished book must not become a decision point,
// but it also must not become the app's decision instead of yours.
/** The held bands as one image (heldCloth.ts), at the cloth's size; memoised on its image. */
const HeldCloth = memo(function HeldCloth({ image, width, label }: { image: HeldClothImage; width: number; label: string | null }) {
  const paneFocusable = usePaneFocusable();
  return (
    <Image
      source={image}
      style={{ width, aspectRatio: CLOTH_W / CLOTH_H }}
      resizeMode="stretch"
      fadeDuration={0}
      accessible={paneFocusable && label !== null}
      accessibilityRole={label !== null ? 'image' : undefined}
      accessibilityLabel={label ?? undefined}
      importantForAccessibility={label !== null ? 'yes' : 'no-hide-descendants'}
    />
  );
});

export function DismissalZone({
  book,
  chapter,
  sealed = true,
  onLayout,
  onBack,
  titleRef,
  visible = true,
  prior = null,
  preloadImageKey = null,
  day,
  readingLabel,
  animateCloth = false,
  onMemory,
  onTapestries,
  justFinishedBook,
  needsNextBookPick,
  resumeAt,
  quickPicksFor,
  canWriteHeadnote,
  headnote,
  onWriteHeadnote,
  finishedContents,
  onReadAgain,
  onContents,
  pendingReading,
  journal: journalProp = null,
  onRetryJournal,
  replayHistory = null,
  onReplayComplete,
  onReplayCancel,
  sealedFrom = null,
  pickState: pickStateProp = null,
  pickGeneration = '',
  pickOfferArmed = false,
  onPickOfferConsumed,
  pageView = 'journal',
  offerActive = true,
  offerCompeting = false,
  dueCount,
  onSavePick,
  activeTranslation = null,
  children,
}: DismissalZoneProps) {
  const paneFocusable = usePaneFocusable();
  const { palette, artwork } = useAppearance(); // the reading light (S11b)
  // Before the seal there is no journal yet: only the seal.
  const journal = sealed ? journalProp : null;
  const pickState = sealed ? pickStateProp : null;
  const label = [styles.promoteLabel, { color: palette.muted }];
  // end-of-book S01: "Change" reopens the question once a next reading is staged.
  const [rechoosing, setRechoosing] = useState(false);
  // The sealed book's own coverage, through the day's seal (S01), when it has a
  // woven hanging: James, Ecclesiastes and (S04, S05) every family book, a long
  // one by the panel of twenty that holds the sealed chapter. A history the
  // bundled book disagrees with keeps its cloth.
  // S10: the details chosen before a later pause hold their place; its linen routes around them.
  const journalWeave = journal?.status === 'ready' ? journal.weave : null;
  const held = pickState?.held;
  const heldWeave = useMemo(() => (journalWeave && held ? holdDetails(journalWeave, held) : journalWeave), [journalWeave, held]);
  const weave =
    journal?.status === 'ready' && heldWeave && journal.weave.book === book && hasCloth(journal.weave)
      ? {
          snapshot: heldWeave,
          label: [`${bookName(book)} tapestry`, panelWovenLine(journal.weave, chapter)?.replace(/^C/, 'c'), chaptersWovenLine(journal.summary)]
            .filter(Boolean)
            .join(', '),
        }
      : null;

  // S07: the days away. Tapping a patch of linen switches the caption under
  // the sealed line to its facts, in place; tapping it again (or Hide the
  // dates) restores the caption. A new journal starts on the caption.
  const [inspected, setInspected] = useState<SceneRepair[] | null>(null);
  useEffect(() => setInspected(null), [journal]);

  // S08: reveal once on a real fresh seal (animateCloth), and let the reader
  // replay, pause, resume or stop without resubmitting a seal or firing any
  // haptic/prompt/log/notification side effect.
  const replay = useClothReplay(onReplayComplete, onReplayCancel, sealed ? 'sealed' : 'open');
  const { reduced, replayStatus, replayMode, replayRunId, replayFrame, isAnimating, sealRunEnded, start: startReplay } = replay;
  const revealedForRef = useRef<string | null>(null);
  const sealKey = `${day}|${book}|${chapter}`;
  const hasTapestry = artwork && weave !== null;

  // seal-flow S03: a fresh seal's band grows only once its journal is on screen
  // and at rest (C05 → C06), and once per seal. Until then the cloth holds the
  // bands it had before this seal (Tapestry holdBefore).
  const [revealedFor, setRevealedFor] = useState<string | null>(null);
  // The held frame is on the canvas (Tapestry onHeldDrawn): its image is lifted and the reveal may start.
  const [heldDrawnFor, setHeldDrawnFor] = useState<string | null>(null);
  useEffect(() => {
    if (!hasTapestry || !animateCloth || !visible || revealedForRef.current === sealKey) return;
    if (!reduced && heldDrawnFor !== sealKey) return;
    revealedForRef.current = sealKey;
    setRevealedFor(sealKey);
    startReplay('seal');
  }, [hasTapestry, animateCloth, visible, sealKey, startReplay, reduced, heldDrawnFor]);
  // Leaving the journal (Back, another tab) stops a running reveal or replay: the cloth settles.
  const stopReplay = replay.stop;
  useEffect(() => {
    if (!visible && isAnimating) stopReplay();
  }, [visible, isAnimating, stopReplay]);
  const holdBefore = animateCloth && revealedFor !== sealKey;
  // seal-flow S03 recheck (C05–C07): the end state (replay control, "3 of 5 chapters
  // woven", the verse invitation) only once this seal's reveal has begun; at once when none will run.
  const revealBegun = !holdBefore;

  const handleReplay = useCallback(() => {
    setInspected(null);
    startReplay('replay');
  }, [startReplay]);

  // S08 seal handoff: the open cloth just sealed, while the journal loads and as the reveal's ground.
  const handoff =
    sealed && artwork && sealedFrom && sealedFrom.weave.book === book && hasCloth(sealedFrom.weave)
      ? { snapshot: sealedFrom.weave, details: sealedFrom.details }
      : null;
  // seal-flow S03: the bands before this seal, with the details already chosen on
  // earlier seals of the panel, held while the journal slides in and woven over.
  const priorDetails = pickState?.priorDetails;
  // Captured before the seal (warm: details and held places already applied), or read
  // after it (cold fallback: the pick state's earlier details, laid as the journal lays them).
  // Under reduced motion (OS or app) nothing is held: the finished cloth, once (no prior bands first).
  const before = useMemo(
    () =>
      handoff ??
      (animateCloth && !reduced && prior && prior.weave.book === book
        ? prior.details
          ? { snapshot: prior.weave, details: prior.details }
          : { snapshot: held ? holdDetails(prior.weave, held) : prior.weave, details: priorDetails }
        : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [handoff?.snapshot, handoff?.details, animateCloth, reduced, prior, book, held, priorDetails],
  );
  // The journal's cloth. Until the journal has loaded, a handed-off cloth (when
  // a caller supplies one) is kept as it is, in the same Canvas.
  const clothShown = weave
    ? { snapshot: weave.snapshot, details: pickState?.committedDetails, label: weave.label }
    : journal === null && handoff
      ? { snapshot: handoff.snapshot, details: handoff.details, label: `${bookName(book)} tapestry` }
      : journal === null && before && artwork
        ? // seal-flow S03: the prior bands from the slide's first frame (C02–C04), until the journal loads.
          { snapshot: before.snapshot, details: before.details, label: `${bookName(book)} tapestry` }
        : null;

  // fidelity (plate screen-replay): while the cloth is woven again, the sealed
  // row says what is on the loom ("Weaving James 1…"); it is never "Complete"
  // until the last step has finished (replay.ts previewAt).
  const replayLine = isAnimating && replayFrame ? replayCaption(replayFrame, chapterBookName(book)) : null;

  // S06: the sealed time, only for the day's own seal of this passage.
  const sealedAt = journal?.status === 'ready' && journal.summary.book === book ? journal.summary.sealedAt : null;
  const headingTime = sealedAt;

  // S09: verse choice sheet — filtered through eligibility and placement.ts
  // against the pre-choice scene (without this seal's current choice).
  // S14 re-review L4: the sitting's verses come from the seal row (pickState.sittingIds), as savePick and replay read them.
  const choices = useMemo(() => {
    if (!pickState || !onSavePick || pickState.sittingIds.length === 0) return [];
    return eligibleChoices({
      book,
      chapter,
      sittingIds: pickState.sittingIds,
      range: pickState.expectedSeal.range,
      scene: pickState.preChoiceScene,
      reservations: pickState.preChoiceReservations,
      coveredInPanel: pickState.coveredInPanel,
      activeTranslation,
    });
  }, [pickState, onSavePick, book, chapter, activeTranslation]);

  const currentPick = pickState?.currentPick ?? null;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const [retryTarget, setRetryTarget] = useState<{ verse: number | null; previewKey: string | null } | null>(null);
  const pickerHeaderRef = useRef<Text | null>(null);
  const pickerOpenerRef = useRef<View | null>(null);
  // small-bugs S03 (issue 128): after Choose, Skip or Remove focus comes home to the control
  // now in the opener's place (the chosen-detail row, or the opener again), once it is mounted.
  const currentPickVerse = pickState?.currentPick?.verse ?? null;
  const pickerReturnRef = useRef<{ verse: number | null | 'any' } | null>(null);
  const [pickerOpener, setPickerOpener] = useState<View | null>(null);
  const attachPickerOpener = useCallback((node: View | null) => {
    pickerOpenerRef.current = node;
    setPickerOpener(node);
  }, []);

  // Generation change (tab blur, restore, day switch, reading change) closes any open sheet.
  const lastPickGenRef = useRef(pickGeneration);
  useEffect(() => {
    if (lastPickGenRef.current === pickGeneration) return;
    lastPickGenRef.current = pickGeneration;
    pickerReturnRef.current = null;
    setPickerOpen(false);
    setPickError(null);
    setRetryTarget(null);
  }, [pickGeneration]);

  // The cloth last on screen whole (Tapestry onClothDrawn), and whether that is this seal's.
  const [clothDrawn, setClothDrawn] = useState<{ cloth: string; drawn: boolean } | null>(null);
  const finishedCloth = useMemo(() => (heldWeave ? clothKey(heldWeave, chapter) : null), [heldWeave, chapter]);
  // seal-flow S04 (reduced motion): no reveal runs, so the end state waits for the finished
  // cloth itself to be on screen (Tapestry onClothDrawn), the same rule as a reveal's start:
  // never "3 of 5" or the invitation beside an empty cloth slot.
  const endState = sealEndState({
    revealBegun,
    reduced,
    fresh: animateCloth,
    woven: hasTapestry,
    clothDrawn: clothDrawn !== null && clothDrawn.cloth === finishedCloth,
  });
  // seal-flow S04: the one automatic verse offer (D01), decided by sealPage.ts offerDecision:
  // the same generation, the settled journal, its facts loaded, artwork, lawful choices, and
  // this seal's own reveal ended (renderer completion) or, reduced, its finished cloth drawn.
  const offer = offerDecision({
    armed: pickOfferArmed,
    sameGeneration: lastPickGenRef.current === pickGeneration,
    view: pageView,
    active: offerActive,
    competing: offerCompeting,
    artwork,
    journal: journal === null ? 'loading' : journal.status === 'ready' ? 'ready' : 'failed',
    // Flow sets both from one load: a loaded journal without a pick state is a failed pick read.
    pick: pickState !== null ? 'ready' : journal !== null ? 'failed' : 'loading',
    choices: choices.length,
    woven: hasTapestry,
    reduced,
    sealRevealEnded: sealRunEnded,
    replaying: isAnimating,
    drawn: clothDrawn !== null && clothDrawn.cloth === finishedCloth ? clothDrawn.drawn : null,
  });
  const offerKey = offer.kind === 'show' ? `show:${offer.delayMs}` : offer.kind;
  useEffect(() => {
    if (offer.kind === 'wait') return;
    if (offer.kind === 'consume') {
      onPickOfferConsumed?.();
      return;
    }
    const openOffer = () => {
      // seal-flow S03 (exec: an interruption clears the one-shot offer): away from the app, it goes unshown.
      if (AppState.currentState !== 'active') {
        onPickOfferConsumed?.();
        return;
      }
      setPickError(null);
      setRetryTarget(null);
      pickerReturnRef.current = null;
      setPickerOpen(true);
      onPickOfferConsumed?.();
    };
    if (offer.delayMs === 0) {
      openOffer();
      return;
    }
    const id = setTimeout(openOffer, offer.delayMs);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerKey, onPickOfferConsumed]);

  const openPicker = useCallback(() => {
    pickerReturnRef.current = null;
    setPickError(null);
    setRetryTarget(null);
    setPickerOpen(true);
  }, []);

  const closePicker = useCallback(() => {
    pickerReturnRef.current = { verse: currentPickVerse };
    setPickerOpen(false);
    setPickError(null);
    setRetryTarget(null);
  }, [currentPickVerse]);

  // The sheet has gone once this zone may take focus again (SheetHost's PaneFocus); a saved
  // pick shows its row only after the journal reloads, so wait for the expected one.
  useEffect(() => {
    const want = pickerReturnRef.current;
    if (!want || pickerOpen || !paneFocusable || !pickerOpener) return;
    if (want.verse !== 'any' && want.verse !== currentPickVerse) return;
    const frame = requestAnimationFrame(() => {
      pickerReturnRef.current = null;
      focusOn(pickerOpenerRef);
    });
    return () => cancelAnimationFrame(frame);
  }, [pickerOpen, paneFocusable, pickerOpener, currentPickVerse]);

  const attemptSave = useCallback(
    (verse: number | null, previewKey: string | null) => {
      if (!pickState || !onSavePick) return;
      const eligibleIds = choices.map((c) => c.verse);
      const expectedSeal: ExpectedSeal = { ...pickState.expectedSeal, generation: pickGeneration };
      const res = onSavePick(expectedSeal, pickState.latestPickId, eligibleIds, verse, previewKey);
      if (res.ok) {
        pickerReturnRef.current = { verse };
        setPickError(null);
        setRetryTarget(null);
        setPickerOpen(false);
      } else {
        // S14: "Try again" only where a retry can succeed (pickFailure.ts).
        const action = pickFailureAction(res.reason);
        if (action === 'close') {
          pickerReturnRef.current = { verse: 'any' };
          setPickError(null);
          setRetryTarget(null);
          setPickerOpen(false);
        } else {
          setPickError(res.message);
          setRetryTarget(action === 'retry' ? { verse, previewKey } : null);
        }
      }
    },
    [pickState, onSavePick, choices, pickGeneration],
  );

  const retrySave = useCallback(() => {
    if (!retryTarget) return;
    if (retryTarget.verse === null) {
      attemptSave(null, null);
      return;
    }
    const fresh = choices.find((c) => c.verse === retryTarget.verse);
    attemptSave(retryTarget.verse, fresh ? fresh.previewKey : retryTarget.previewKey);
  }, [retryTarget, choices, attemptSave]);

  const canOpenPicker = Boolean(pickState && onSavePick && (choices.length > 0 || currentPick !== null));
  const currentPickRef = currentPick ? verseReference(currentPick.book, currentPick.chapter, currentPick.verse) : null;
  const currentPickWebTag =
    currentPick && activeTranslation && activeTranslation.trim().toLowerCase() !== 'web' ? ' · WEB' : '';
  const pickerActionLabel = currentPick
    ? `${currentPickRef} · ${currentPick.resolved.label}${currentPickWebTag}`
    : 'Weave a verse in?';
  // fidelity (plate screen-flask): the chosen detail's words, quoted under the cloth.
  const currentPickExcerpt = useMemo(
    () => (currentPick ? choiceExcerpt(currentPick.book, currentPick.chapter, currentPick.verse) : null),
    [currentPick],
  );
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // seal-flow S03: the cloth's own width, from the journal column's layout (and
  // capped on a wide window), so its height is always width × H/W: the whole
  // hanging, never cropped (E11). The held image is built at this same size.
  const clothWidth = journalClothWidth(windowWidth, insets.right);
  const sheetWidth = offerSheetWidth(windowWidth);
  const thumb = offerThumbSize(sheetWidth);
  // While a fresh seal holds its prior bands, the slide shows them as one image
  // (or, cold, a paper box of the cloth's size): no canvas until the page is at
  // rest and the journal has loaded; then the canvas draws the same bands under
  // the image, and only once it has (onHeldDrawn) is the image lifted.
  const holding = holdBefore && !reduced && artwork;
  const heldImage = holding ? peekHeldCloth(prior?.imageKey) : null;
  const preloadImage = artwork && !reduced ? peekHeldCloth(preloadImageKey) : null;
  const canvasNow = !holding || (visible && journal !== null);
  const imageOver = holding && heldImage !== null && heldDrawnFor !== sealKey;
  const onHeldDrawn = useCallback(() => {
    if (DEBUG_SEAL_TIMING) console.log('[seal] first cloth drawn (held)', sinceSeal(), 'ms since begin');
    setHeldDrawnFor(sealKey);
  }, [sealKey]);
  useEffect(() => {
    if (heldDrawnFor === sealKey && prior?.imageKey) releaseHeldCloth(prior.imageKey);
  }, [heldDrawnFor, sealKey, prior?.imageKey]);
  const loggedDrawn = useRef(false);
  const onClothDrawn = useCallback((e: { cloth: string; drawn: boolean }) => {
    if (DEBUG_SEAL_TIMING && !loggedDrawn.current) {
      loggedDrawn.current = true;
      console.log('[seal] first cloth drawn', sinceSeal(), 'ms since begin');
    }
    setClothDrawn(e);
  }, []);
  // S13 (plate screen-zoom): the sealed cloth enlarges as its piece in My
  // tapestries. A tap on the cloth opens it; with no linen patches to inspect
  // the cloth itself is the accessible "Enlarge" button. With patches, each
  // patch keeps its own target, so the cloth's picture says "Enlarge …" and
  // enlarges on a screen reader's activate (Tapestry onActivate), and a tap
  // anywhere but a patch, a detail over the linen included, enlarges (S14 e-many).
  const enlargeable = sealed && hasTapestry && onTapestries !== undefined && !isAnimating;
  const enlargeOwnsFocus = enlargeable && (weave?.snapshot.repairs?.length ?? 0) === 0;
  const enlarge = useCallback(() => onTapestries?.(pieceKey(book, panelOf(chapter))), [onTapestries, book, chapter]);
  // The control says what a press will do now: pause while the cloth is being
  // woven (the seal's reveal or a replay), resume once paused, else replay.
  const control = replayControl(replayStatus);
  const replayIcon = {
    icon: REPLAY_ICON[control.action],
    label: control.label,
    onPress: control.action === 'pause' ? replay.pause : control.action === 'resume' ? replay.resume : handleReplay,
  };

  const rows = journalRows({
    bookEnd: justFinishedBook !== null,
    canWriteHeadnote,
    tapestries: onTapestries !== undefined,
    artwork,
    dueCount,
    memory: onMemory !== undefined,
  });

  // seal-flow S03: the replay control moves to the page header's right (plates C05, E11).
  const headerControl =
    hasTapestry && !reduced && endState ? (
      <IconButton accessibilityLabel={replayIcon.label} onPress={replayIcon.onPress}>
        <LineIcon name={replayIcon.icon} size={20} color={palette.muted} />
      </IconButton>
    ) : undefined;

  return (
    // seal-flow S03: the journal's own page (stage › header, zone › completion ›
    // cloth › Tapestry). The seal stays on the passage page; unsealed, nothing.
    <View style={styles.stage} onLayout={onLayout}>
      {preloadImage ? (
        <View style={[styles.preload, { width: clothWidth }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <HeldCloth image={preloadImage} width={clothWidth} label={null} />
        </View>
      ) : null}
      {/* seal-flow S03: mounted from the seal's begin (A), so the header is made before the slide. */}
      {onBack ? (
        <View style={styles.header}>
          <PageHeader title="Reading journal" onBack={onBack} backLabel="Back to the reading" right={headerControl} titleRef={titleRef} />
        </View>
      ) : null}
      {sealed ? (
        <View style={[styles.zone, onBack ? styles.zoneUnderHeader : null]}>
          {/* interface-audit S14: completion first, the moment the seal commits. */}
          <View style={styles.completion}>
            <View style={styles.headingBlock}>
              <JournalHeading
                day={day}
                title={readingLabel}
                time={headingTime}
                timeLabel={(clock) => (sealedAt ? `Sealed at ${clock}` : headingTime ? `${clock}, ${headingTime.light}` : clock)}
                // With a page header the control is the header's (S03); inline only without one.
                control={!onBack && hasTapestry && !reduced ? replayIcon : null}
                controlComing={!onBack && keepsReplayPlace({ sealed, journalLoaded: journal !== null, artwork, reduced })}
              />
            </View>
            <View style={styles.cloth}>
              {/* S13: the cloth enlarges as its piece in My tapestries. Always this Pressable, in both
                  phases (disabled before the seal), so the cloth's Canvas keeps one element path. */}
              <Pressable
                onPress={enlargeable ? enlarge : undefined}
                collapsable={false}
                // Only a focus stop when it is the cloth's one target (else Tapestry's own "Enlarge" view is).
                focusable={paneFocusable && enlargeOwnsFocus}
                disabled={!enlargeable}
                accessible={paneFocusable && enlargeOwnsFocus}
                accessibilityRole={enlargeOwnsFocus ? 'button' : undefined}
                accessibilityLabel={enlargeOwnsFocus && weave ? `Enlarge ${weave.label}` : undefined}
              >
              {artwork && holding && !canvasNow ? (
                heldImage ? (
                  <HeldCloth image={heldImage} width={clothWidth} label={`${bookName(book)} tapestry`} />
                ) : (
                  <View style={{ width: clothWidth, aspectRatio: CLOTH_W / CLOTH_H }} collapsable={false} accessible={paneFocusable} accessibilityRole="image" accessibilityLabel={`${bookName(book)} tapestry`} />
                )
              ) : artwork && clothShown ? (
                <View
                  style={{ width: clothWidth }}
                  onLayout={DEBUG_SEAL_TIMING ? (e) => console.log('[seal] cloth width', Math.round(e.nativeEvent.layout.width), 'derived', Math.round(clothWidth)) : undefined}
                >
                // tapestry-art S02–S08: a book with a woven hanging shows it (a long book, the
                // sealed chapter's panel); the cloth stays its fallback. Until the journal
                // has loaded, the open cloth just sealed holds its place (S08 seal handoff).
                // seal-flow S02 fix 2: with nothing handed off, the slot stays empty until the
                // journal loads: never the sample BookCloth for the reading just sealed.
                // Before the seal, nothing on the cloth is pressable: no linen targets.
                <Tapestry
                  snapshot={clothShown.snapshot}
                  chapter={chapter}
                  details={clothShown.details}
                  accessibilityLabel={clothShown.label}
                  before={before}
                  holdBefore={holdBefore}
                  fallback={<BookCloth book={book} chapter={chapter} />}
                  onInspect={sealed ? setInspected : undefined}
                  inspecting={sealed ? (inspected?.[0]?.id ?? null) : null}
                  replayHistory={sealed ? replayHistory : null}
                  replayStatus={replayStatus}
                  replayMode={replayMode}
                  replayRunId={replayRunId}
                  onReplayProgress={replay.setReplayFrame}
                  onReplayComplete={replay.done}
                  onReplayCancel={replay.cancelled}
                  onClothDrawn={onClothDrawn}
                  onHeldDrawn={onHeldDrawn}
                  width={clothWidth}
                  onActivate={enlargeable && !enlargeOwnsFocus ? enlarge : undefined}
                  accessible={!enlargeOwnsFocus}
                />
                {imageOver && heldImage ? (
                  <View style={StyleSheet.absoluteFill} pointerEvents="none">
                    <HeldCloth image={heldImage} width={clothWidth} label={null} />
                  </View>
                ) : null}
                </View>
              ) : artwork && animateCloth && sealed && journal === null ? (
                // Reduced motion: the cloth's place, empty until the finished cloth is drawn once.
                <View style={{ width: clothWidth, aspectRatio: CLOTH_W / CLOTH_H }} />
              ) : journal?.status !== 'ready' ? null : artwork ? <BookCloth book={book} chapter={chapter} animate={animateCloth} /> : <Ornament kind="head" />}
              </Pressable>
            </View>
            <View style={styles.statusRow}>
              {replayLine ? (
                <Text style={[styles.statusLead, { color: palette.accent }]} accessibilityLiveRegion="polite">
                  {replayLine}
                </Text>
              ) : (
                <View style={styles.statusLeadRow}>
                  <LineIcon name="check" size={14} color={palette.accent} />
                  <Text style={[styles.statusLead, { color: palette.accent }]} accessibilityRole="header">
                    Reading sealed
                  </Text>
                </View>
              )}
              {replayStatus === 'paused' ? (
                <ActionButton label="Stop replay" variant="link" onPress={replay.stop} />
              ) : !replayLine && endState && artwork && journal?.status === 'ready' ? (
                <Text style={[styles.statusCount, { color: palette.muted }]}>{chaptersWovenLine(journal.summary)}</Text>
              ) : null}
            </View>
            {journal ? <JournalSummaryBlock journal={journal} onRetry={onRetryJournal} /> : null}
            {/* S07: a tapped patch's dates take the caption's place; the same patch again restores it. */}
            {inspected ? (
              <View style={styles.caption} accessibilityLiveRegion="polite">
                {inspected.map((r) => {
                  const facts = gapFacts(r);
                  return (
                    <View key={r.id} style={styles.captionPart}>
                      <Text style={[styles.captionLine, { color: palette.ink }]}>{facts.line}</Text>
                      <RuledCaps text={facts.material} color={palette.accent} rule={palette.accent} />
                    </View>
                  );
                })}
              </View>
            ) : currentPick && currentPickExcerpt && canOpenPicker ? (
              <Pressable
                ref={attachPickerOpener}
                focusable={paneFocusable}
                collapsable={false} accessible={paneFocusable}
                onPress={openPicker}
                accessibilityRole="button"
                accessibilityLabel={`Woven detail: ${pickerActionLabel}, “${currentPickExcerpt}”. Open to change or remove.`}
                style={({ pressed }) => [styles.caption, pressed && { backgroundColor: palette.soft }]}
              >
                <Text style={[styles.captionLine, { color: palette.ink }]}>“{currentPickExcerpt}”</Text>
                <RuledCaps text={pickerActionLabel} color={palette.accent} rule={palette.accent} chevron />
              </Pressable>
            ) : canOpenPicker && endState ? (
              <ActionButton
                ref={attachPickerOpener}
                label={pickerActionLabel}
                icon={currentPick ? undefined : 'plus'}
                variant="link"
                onPress={openPicker}
                accessibilityLabel={
                  currentPick
                    ? `Woven detail: ${pickerActionLabel}. Open to change or remove.`
                    : 'Weave a verse in? Optional verse detail choices.'
                }
                style={styles.pickCaption}
              />
            ) : null}
          </View>
          {sealed ? (
            <>
              {justFinishedBook ? (
                <Text style={[styles.finished, { color: palette.accent }]}>You finished {bookName(justFinishedBook)}.</Text>
              ) : null}

              {/* The rows by sealPage.ts journalRows. An ordinary day (seal-flow S04: D02, D11, E13):
                  the headnote, My tapestries, a positive due count, then Read again last. A book's end
                  (end-of-book S03, story 9): Contents, the headnote, "What will you read next?",
                  BibleProject's overview, then Read again. No verses to learn, no link on to Memory. */}
              {rows.map((row) =>
                row === 'contents' && justFinishedBook ? (
                  finishedContents ? (
                    <View key={row} style={styles.contentsBlock}>
                      <Text style={[styles.bookName, { color: palette.accent }]} accessibilityRole="header">
                        {bookName(justFinishedBook)}
                      </Text>
                      <Text style={label}>Contents</Text>
                      <Contents rows={finishedContents} />
                      <View style={styles.tailpiece}>
                        <Ornament kind="tail" />
                      </View>
                    </View>
                  ) : onContents ? (
                    <ActionButton key={row} label={`Contents of ${bookName(justFinishedBook)}`} variant="link" onPress={onContents} style={styles.centerLink} />
                  ) : null
                ) : row === 'headnote' ? (
                  headnote ? (
                    <View key={row} style={[styles.headnoteBlock, { borderLeftColor: palette.mark }]}>
                      <Text style={[styles.headnote, { color: palette.ink }]}>{headnote.text}</Text>
                      <View style={styles.headnoteMeta}>
                        <Text style={[styles.headnoteRef, { color: palette.muted }]}>{headnoteReference(headnote)}</Text>
                        <ActionButton label="Edit" variant="link" onPress={onWriteHeadnote} />
                      </View>
                    </View>
                  ) : (
                    <RuledRow key={row} icon="pen" title="Write a headnote" detail="A thought to return to" onPress={onWriteHeadnote} />
                  )
                ) : row === 'tapestries' && onTapestries ? (
                  // S13 (journal → plate screen-library): every piece, the current book's and earlier ones.
                  <RuledRow key={row} icon="grid" title="My tapestries" onPress={() => onTapestries()} />
                ) : row === 'due' && dueCount !== undefined && onMemory ? (
                  <RuledRow key={row} icon="next" title={dueLine(dueCount)} onPress={onMemory} />
                ) : row === 'next' && justFinishedBook && (pendingReading || needsNextBookPick || rechoosing) ? (
                  // end-of-book S01: the finish asks; the app never chooses. Staged, it says so and can change.
                  <View key={row} style={styles.queueBlock}>
                    {pendingReading && !rechoosing ? (
                      <View style={styles.pendingRow}>
                        <Text accessibilityLiveRegion="polite" style={[styles.progress, { color: palette.muted }]}>Next reading: {pendingReading}, as you chose.</Text>
                        <ActionButton
                          label="Change"
                          variant="link"
                          accessibilityLabel={`Change your next reading, ${pendingReading}`}
                          onPress={() => setRechoosing(true)}
                        />
                      </View>
                    ) : null}
                    {needsNextBookPick || rechoosing ? (
                      <NextBook finishedBook={justFinishedBook} resumeAt={resumeAt} quickPicksFor={quickPicksFor} onChosen={() => setRechoosing(false)} />
                    ) : null}
                    {rechoosing && pendingReading ? (
                      <ActionButton label="Keep my choice" variant="link" onPress={() => setRechoosing(false)} style={styles.queueBtn} />
                    ) : null}
                  </View>
                ) : row === 'overview' && justFinishedBook ? (
                  <OverviewLink key={row} book={justFinishedBook} lead="" />
                ) : row === 'readAgain' ? (
                  <RuledRow key={row} icon="read" title="Read again" detail={readingLabel} onPress={onReadAgain} />
                ) : null,
              )}

              {/* An ordinary day: the reading chosen for tomorrow, after Read again. */}
              {justFinishedBook === null && pendingReading ? (
                <View style={styles.pendingRow}>
                  <Text accessibilityLiveRegion="polite" style={[styles.progress, { color: palette.muted }]}>Next reading: {pendingReading}, as you chose.</Text>
                </View>
              ) : null}

              {children ? <View style={styles.offers}>{children}</View> : null}

              {/* S09 freeze 2: drawn in the app's own window (no RN Modal), so the offer
                  never opens a separate Android window over the journal's Skia surface.
                  fidelity (plates screen-choose, screen-change): a partial sheet over the
                  dimmed journal, its title left and Skip (or Remove, once chosen) right. */}
              <Sheet
                inTree
                partial
                visible={pickerOpen}
                onRequestClose={closePicker}
                initialFocusRef={pickerHeaderRef}
                returnFocusRef={pickerOpenerRef}
              >
                <View
                  style={[
                    styles.pickSheet,
                    { backgroundColor: palette.paper, borderTopColor: palette.accent, paddingBottom: insets.bottom, maxHeight: windowHeight * PARTIAL_MAX },
                    // seal-flow S04 (E10): centred on the journal column on a wide window.
                    { width: sheetWidth, alignSelf: 'center' },
                  ]}
                >
                  <View style={styles.pickHeader}>
                    <Text ref={pickerHeaderRef} style={[styles.pickTitle, { color: palette.ink }]} accessibilityRole="header">
                      Weave a verse in?
                    </Text>
                    {currentPick ? (
                      <ActionButton
                        label="Remove"
                        variant="link"
                        accessibilityLabel="Remove chosen verse detail"
                        onPress={() => attemptSave(null, null)}
                      />
                    ) : (
                      <ActionButton label="Skip" variant="link" onPress={closePicker} />
                    )}
                  </View>
                  <View style={[styles.pickRule, { backgroundColor: palette.rule }]} />
                  {pickError ? (
                    <PickRetry message={pickError} onRetry={retryTarget ? retrySave : null} />
                  ) : null}
                  <ScrollView style={styles.pickList} contentContainerStyle={styles.pickListContent}>
                    {choices.map((c) => (
                      <ChoiceRow
                        key={c.key}
                        choice={c}
                        selected={currentPick?.verse === c.verse}
                        onPress={() => attemptSave(c.verse, c.previewKey)}
                        thumbnail={
                          artwork && pickState ? (
                            <TapestryThumbnail
                              snapshot={pickState.preChoiceWeave}
                              chapter={chapter}
                              details={[...pickState.priorDetails, c.placement]}
                              crop={c.crop}
                              width={thumb.width}
                              height={thumb.height}
                              accessibilityLabel={c.accessibilityLabel}
                              // S14 memory: a JPEG on the sheet's own paper. An offer's crop lies inside the
                              // opaque woven field (detailCrop), so the fill never shows, even on a pressed row.
                              ground={palette.paper}
                            />
                          ) : null
                        }
                      />
                    ))}
                  </ScrollView>
                </View>
              </Sheet>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** The offer's thumbnails, as the plate's (about 104 × 74 at phone width). */

/**
 * The cloth runs past the text on both sides (plates screen-open, screen-journal;
 * tapestry.css .tp-piece), to 10 points from the screen's edges: about 95% of a
 * phone's width. The same before and after the seal, so the cloth never moves.
 */

const styles = StyleSheet.create({
  // The journal page (seal-flow S03): its header, then the journal.
  stage: { alignSelf: 'stretch' },
  // The held image, decoding unseen while the seal commits (no pixels shown, no layout taken).
  preload: { position: 'absolute', top: 0, left: 0, opacity: 0 },
  header: { alignSelf: 'stretch' },
  zoneUnderHeader: { paddingTop: tokens.space[2], justifyContent: 'flex-start' },
  zone: {
    minHeight: 300,
    justifyContent: 'center',
    alignItems: 'stretch',
    paddingHorizontal: ZONE_GUTTER,
    paddingVertical: 40,
    gap: 12,
  },
  // The mockup's .detail: eyebrow, serif title, the cloth, then "Reading sealed".
  completion: { alignSelf: 'stretch', gap: tokens.space[1], marginBottom: tokens.space[2] },
  eyebrow: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
  },
  title: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 34,
    lineHeight: 40,
    marginTop: tokens.space[1],
  },
  cloth: { alignSelf: 'stretch', alignItems: 'center', marginHorizontal: -CLOTH_BLEED, marginTop: tokens.space[3], marginBottom: tokens.space[4] },
  eyebrowRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space[2] },
  clock: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[1] },
  clockText: { fontFamily: tokens.font.display, fontWeight: '600', fontSize: 13, lineHeight: 18 },
  // A long title wraps in its own column; the replay control never shrinks or leaves the screen.
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: tokens.space[2] },
  replayButton: { flexShrink: 0 },
  // As large as the IconButton it stands in for (controls.tsx iconButton).
  replayPlace: { flexShrink: 0, minWidth: tokens.control.minTarget, minHeight: tokens.control.minTarget },
  // The plates' small sealed row: "✓ Reading sealed" left, the woven count right.
  // seal-flow S04 (E08, E14): the lead keeps its words. small-bugs S04 (issue 121): when the
  // count cannot fit beside it, the count takes its own line, right-aligned, instead of
  // splitting its words; at the default scale it stays beside "Reading sealed".
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: tokens.space[2],
    rowGap: tokens.space[1],
    minHeight: 24,
  },
  statusLeadRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[1] + 2, flexShrink: 0 },
  statusLead: { flexShrink: 1, fontFamily: tokens.font.display, fontWeight: '600', fontSize: 13, lineHeight: 18 },
  statusCount: { flexGrow: 1, flexShrink: 0, maxWidth: '100%', textAlign: 'right', fontFamily: tokens.font.display, fontSize: 13, lineHeight: 18 },
  journal: { alignSelf: 'stretch', gap: tokens.space[1] },
  journalLine: { fontFamily: tokens.font.display, fontSize: 12, lineHeight: 17 },
  // The caption under the row: a verse's words or a pause's dates, centred over short rules.
  caption: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space[2],
    marginTop: tokens.space[4],
    paddingVertical: tokens.space[1],
    // The plates' caption box: a verse and a pause's one line of dates stand in the
    // same height, so tapping the linen never moves the rows under it.
    minHeight: 90,
    borderRadius: tokens.radius.control,
  },
  captionPart: { alignItems: 'center', gap: tokens.space[2] },
  captionLine: {
    fontFamily: tokens.font.scriptureDisplay,
    fontStyle: 'italic',
    fontSize: 20,
    lineHeight: 26,
    textAlign: 'center',
    paddingHorizontal: tokens.space[3],
  },
  ruled: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: tokens.space[2], flexWrap: 'wrap' },
  ruledLine: { width: 28, height: StyleSheet.hairlineWidth * 2, opacity: 0.55 },
  caps: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 10.5,
    lineHeight: 15,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  pickCaption: { alignSelf: 'center', marginTop: tokens.space[3] },
  // The heading's date line over its title, the same gap before and after the seal.
  headingBlock: { gap: tokens.space[1] },
  // The offer: a partial sheet with a gold top edge, title left, Skip/Remove right, ruled rows.
  pickSheet: {
    borderTopWidth: 1.5,
    borderTopLeftRadius: tokens.radius.control,
    borderTopRightRadius: tokens.radius.control,
    paddingHorizontal: tokens.reading.gutter,
    paddingTop: tokens.space[4],
  },
  pickHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space[2] },
  pickTitle: { flex: 1, fontFamily: tokens.font.scriptureDisplay, fontWeight: '500', fontSize: 24, lineHeight: 30 },
  pickRule: { height: StyleSheet.hairlineWidth, marginTop: tokens.space[2] },
  // Large text: the rows scroll inside the sheet, the header stays.
  pickList: { flexGrow: 0, flexShrink: 1 },
  pickListContent: { paddingBottom: tokens.space[3] },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space[3],
    minHeight: 48,
    paddingVertical: tokens.space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  choiceThumb: { borderWidth: 1.5, borderRadius: 5, padding: 1 },
  choiceCopy: { flex: 1, minWidth: 0, gap: 3 },
  choiceTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: tokens.space[2] },
  choiceLabel: { fontFamily: tokens.font.display, fontWeight: '700', fontSize: 14, lineHeight: 19 },
  choiceExcerpt: { fontFamily: tokens.font.scriptureDisplay, fontStyle: 'italic', fontSize: 16, lineHeight: 21 },
  choiceRef: { marginTop: 2 },
  offers: { alignSelf: 'stretch', gap: tokens.space[4] },
  journalRetry: { alignSelf: 'flex-start' },
  progress: {
    fontFamily: tokens.font.mono,
    fontSize: 13,
    textAlign: 'center',
  },
  centerLink: {
    alignSelf: 'center',
  },
  finished: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 20,
  },
  promoteLabel: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  // The finished reading's contents page — the book returned in the reader's words.
  contentsBlock: { alignSelf: 'stretch', gap: tokens.space[2] },
  bookName: {
    fontFamily: tokens.font.display,
    fontWeight: '800',
    fontSize: 34,
    lineHeight: 38,
  },
  tailpiece: { alignItems: 'center', paddingTop: tokens.space[2] },
  // Today's headnote: the reader's words in the app's voice (never the
  // Scripture face), with a madder rule — a mark you made.
  headnoteBlock: {
    alignSelf: 'stretch',
    gap: tokens.space[1],
    borderLeftWidth: 2,
    paddingLeft: tokens.space[3],
  },
  headnote: {
    fontFamily: tokens.font.display,
    fontSize: 15,
    lineHeight: 22,
  },
  headnoteMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headnoteRef: { fontFamily: tokens.font.mono, fontSize: 12, flexShrink: 1 },
  queueBlock: {
    width: '100%',
    gap: 8,
  },
  pendingRow: { alignItems: 'center', gap: tokens.space[1] },
  queueBtn: {
    marginTop: 8,
    alignSelf: 'center',
  },
});

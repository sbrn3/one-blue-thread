import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { headnoteReference, type ContentsRow, type Headnote } from '../headnote';
import type { ExpectedSeal, OpenClothState, SavePickResult, SealPickState } from '../log/tapestry';
import type { Passage } from '../log/types';
import { choiceExcerpt, eligibleChoices, type VerseChoice } from '../tapestry/choices';
import { gapFacts, sealedClock, type JournalSnapshot, type JournalSummary, type SealTime } from '../tapestry/history';
import {
  replayCaption,
  replayControl,
  type ReplayFrame,
  type ReplayHistory,
  type ReplayStatus,
} from '../tapestry/replay';
import { planAdmission, type AdmissionPlan } from '../memory/queue';
import { bookName, chapterBookName, verseReference } from '../text/canon';
import { useAppearance } from '../ui/Appearance';
import { BookCloth } from '../ui/art/Binding';
import { Tapestry, TapestryThumbnail } from '../ui/art/Tapestry';
import { hasCloth, panelProgress } from '../tapestry/valley';
import { PANEL_CHAPTERS, clothKey, holdDetails, panelOf, type SceneRepair, type WeaveSnapshot } from '../tapestry/scene';
import { pieceKey } from '../tapestry/collection';
import { BookPicker } from '../ui/BookPicker';
import { Contents } from '../ui/Contents';
import { ActionButton, IconButton, RuledRow } from '../ui/controls';
import { LineIcon, type LineIconName } from '../ui/LineIcon';
import { useMotion } from '../ui/motion';
import { Ornament } from '../ui/Ornament';
import { OverviewLink } from '../ui/OverviewLink';
import { PARTIAL_MAX, Sheet } from '../ui/Sheet';
import { tokens, type Light } from '../ui/tokens';
import { PickRetry } from './PickRetry';
import { pickFailureAction } from './pickFailure';
import { keepsReplayPlace, offerDelay, revealOver } from './sealHandoff';

interface DismissalZoneProps {
  book: string;
  chapter: number;
  /**
   * Today's reading is sealed: the journal. Before the seal (false) the same
   * zone is the cloth as it stands over the seal (plate screen-open), so the
   * cloth's Tapestry and its Skia Canvas are one element across the seal
   * (seal handoff variant A): the picture swaps, no new Canvas is mounted.
   * Defaults to sealed.
   */
  sealed?: boolean;
  /** Before the seal: the cloth on the loom as it stands; null (or artwork off) shows none. */
  openCloth?: OpenClothState | null;
  /** Before the seal: the reader has reached the seal ("Ready to seal"). */
  readyToSeal?: boolean;
  /** Before the seal: the local time and light now, read once with the cloth; null hides the clock. */
  now?: SealTime | null;
  /**
   * The seal itself (Flow's SealZone): under the open cloth before the seal,
   * over the journal after it. The seal moves across the cloth, never the cloth.
   */
  seal?: ReactNode;
  /** The zone's own layout, so Flow can place the seal line in the scroll content. */
  onLayout?: (e: LayoutChangeEvent) => void;
  /** The logical day the reading was sealed on, for the journal's date line. */
  day: string;
  /** The sealed reading's title ("Psalm 23", "Genesis 1–20"): the journal's heading and Read again's detail. */
  readingLabel: string;
  /** Weave the closing row in: only for a seal made just now. */
  animateCloth?: boolean;
  /** "→ Go to Memory": the Memory tab. */
  onMemory?: () => void;
  /**
   * tapestry-art S13: My tapestries, the Library's section (no argument), or
   * this cloth enlarged there by its detail key (`book:panel`).
   */
  onTapestries?: (piece?: string) => void;
  justFinishedBook: string | null;
  /** Unpromoted candidates from the just-finished book (§21) — offered once, at book end. */
  candidates: Passage[];
  /** Starts these picks together; the caller shows one combined outcome as promotionMessage. */
  onPromote: (ids: readonly number[]) => void;
  /** The suggested batch size for starting new cards (interface-audit S09). A suggestion: the reader may start all. */
  batchSize: number;
  /** Offered marks already being learned — shown "Learning ✓" (docs/plans/recall-settings: pick none, one or several). */
  learnedIds: Set<number>;
  /** A refused "Learn this" (already learning that range, or the mark is gone). */
  promotionMessage: string | null;
  /** True once the reader tapped Done — hides the prompt. */
  promotionResolved: boolean;
  onFinishPromotion: () => void;
  /** The next-book queue is empty (§04). Offered only at a book's end (justFinishedBook), never mid-book. */
  needsNextBookPick: boolean;
  onPickNextBook: (bookId: string) => void;
  /** §04 zone 5 — see dismissalReadiness.ts. Only once true does the journal lead on to Memory. */
  terminalReady: boolean;
  /** Today's seal exists, so a headnote can be offered (docs/plans/bibleproject-book-videos). Optional: it never gates terminalReady. */
  canWriteHeadnote: boolean;
  /** Today's headnote, once kept. */
  headnote: Headnote | null;
  onWriteHeadnote: () => void;
  /** The just-finished reading's contents, when it has any headnotes; null shows none (no empty list, no nudge). */
  finishedContents: ContentsRow[] | null;
  /** Back to the top of the sealed reading. */
  onReadAgain: () => void;
  /** Learn a passage: the verse sheet on the sealed reading, whose Add to Memory and Later are the S09 picks. */
  onLearn: () => void;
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
  const clock = sealedClock(time);
  return (
    <>
      <View style={styles.eyebrowRow}>
        <Text style={[styles.eyebrow, { color: palette.muted }]}>{journalDate(day)}</Text>
        {clock && time ? (
          <View style={styles.clock} accessible accessibilityLabel={timeLabel(clock)}>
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
  const { palette } = useAppearance();
  const [focused, setFocused] = useState(false);
  const ref = `${c.reference}${c.showSourceLabel ? ` · ${c.sourceLabel}` : ''}`;
  return (
    <Pressable
      onPress={onPress}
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
        <Text style={[styles.choiceLabel, { color: palette.accent }]}>{c.label}</Text>
        <Text style={[styles.choiceExcerpt, { color: palette.ink }]}>“{c.excerpt}”</Text>
        <Text style={[styles.caps, styles.choiceRef, { color: palette.muted }]}>{ref}</Text>
      </View>
      {selected ? <LineIcon name="check" size={16} color={palette.accent} /> : null}
    </Pressable>
  );
}

function reference(book: string, p: Passage): string {
  const range = p.verse_start === p.verse_end ? `${p.verse_start}` : `${p.verse_start}-${p.verse_end}`;
  return `${chapterBookName(book)} ${p.chapter}:${range}`;
}

// §04 zone 5 — deliberately terminal. The reading journal (edition-fidelity-
// complete S02, the mockup's finish): date, the sealed chapter, its cloth,
// "Reading sealed", three ruled rows and the way on to Memory. The book-end
// offers (learning what you marked, the next book) appear only on the day a
// book is finished. Engagement is not the goal;
// the reading is, and it happens off-screen. Book-end promotion
// (§21, W5): of everything marked while reading this book, choose
// exactly one to carry forward into the Leitner schedule. The
// next-book queue (§04) is refilled by the user here, never
// auto-picked — a finished book must not become a decision point,
// but it also must not become the app's decision instead of yours.
export function DismissalZone({
  book,
  chapter,
  sealed = true,
  openCloth = null,
  readyToSeal = false,
  now = null,
  seal = null,
  onLayout,
  day,
  readingLabel,
  animateCloth = false,
  onMemory,
  onTapestries,
  justFinishedBook,
  candidates,
  onPromote,
  batchSize,
  learnedIds,
  promotionMessage,
  promotionResolved,
  onFinishPromotion,
  needsNextBookPick,
  onPickNextBook,
  terminalReady,
  canWriteHeadnote,
  headnote,
  onWriteHeadnote,
  finishedContents,
  onReadAgain,
  onLearn,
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
  onSavePick,
  activeTranslation = null,
  children,
}: DismissalZoneProps) {
  const { palette, artwork } = useAppearance(); // the reading light (S11b)
  // Before the seal there is no journal yet: only the open cloth and the seal.
  const journal = sealed ? journalProp : null;
  const pickState = sealed ? pickStateProp : null;
  const label = [styles.promoteLabel, { color: palette.muted }];
  const [pending, setPending] = useState<string | null>(null);
  // interface-audit S09: pick any number, then start them. Over the suggested
  // batch size the reader chooses: start them all, or start the batch and
  // keep the rest waiting in Later. Nothing is started before that choice.
  const [picked, setPicked] = useState<number[]>([]);
  const [plan, setPlan] = useState<AdmissionPlan | null>(null);
  // Done with picks still pending asks first: picks are never lost silently.
  const [asking, setAsking] = useState(false);
  const [finishAfter, setFinishAfter] = useState(false);
  const togglePick = (id: number) => {
    setPlan(null);
    setAsking(false);
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const start = (ids: readonly number[], finish = finishAfter) => {
    if (ids.length > 0) onPromote(ids);
    setPicked([]);
    setPlan(null);
    setAsking(false);
    setFinishAfter(false);
    if (finish) onFinishPromotion();
  };
  const startPicked = (finish = false) => {
    const next = planAdmission(picked.filter((id) => !learnedIds.has(id)), batchSize);
    setAsking(false);
    if (next.overSuggestion) {
      setFinishAfter(finish);
      setPlan(next);
    } else start(next.batch, finish);
  };
  const pickedNow = picked.filter((id) => !learnedIds.has(id));
  const done = () => {
    if (pickedNow.length > 0) setAsking(true);
    else onFinishPromotion();
  };
  const bookEndOffer = justFinishedBook !== null && candidates.length > 0 && !promotionResolved;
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

  useEffect(() => {
    if (!hasTapestry || !animateCloth || revealedForRef.current === sealKey) return;
    revealedForRef.current = sealKey;
    startReplay('seal');
  }, [hasTapestry, animateCloth, sealKey, startReplay]);

  const handleReplay = useCallback(() => {
    setInspected(null);
    startReplay('replay');
  }, [startReplay]);

  // fidelity (plate screen-open): before the seal, the cloth on the loom as it
  // stands (every earlier seal, open warp above, a pause since the last seal
  // still open warp) and how much of the book is woven.
  const open = !sealed && artwork && openCloth && hasCloth(openCloth.weave) ? openCloth : null;
  const openCount = open ? wovenCount(open.chaptersWoven, open.chapterTotal) : null;
  // S08 seal handoff: the open cloth just sealed, while the journal loads and as the reveal's ground.
  const handoff =
    sealed && artwork && sealedFrom && sealedFrom.weave.book === book && hasCloth(sealedFrom.weave)
      ? { snapshot: sealedFrom.weave, details: sealedFrom.details }
      : null;
  // Seal handoff variant A: one Tapestry, before and after the seal. Until the
  // journal has loaded, the sealed open cloth is the same snapshot the open
  // cloth was, so the picture on screen is kept as it is, in the same Canvas.
  const clothShown = open
    ? { snapshot: open.weave, details: open.details, label: `${bookName(book)} tapestry, ${openCount}` }
    : weave
      ? { snapshot: weave.snapshot, details: pickState?.committedDetails, label: weave.label }
      : journal === null && handoff
        ? { snapshot: handoff.snapshot, details: handoff.details, label: `${bookName(book)} tapestry` }
        : null;

  // fidelity (plate screen-replay): while the cloth is woven again, the sealed
  // row says what is on the loom ("Weaving James 1…"); it is never "Complete"
  // until the last step has finished (replay.ts previewAt).
  const replayLine = isAnimating && replayFrame ? replayCaption(replayFrame, chapterBookName(book)) : null;

  // S06: the sealed time, only for the day's own seal of this passage.
  const sealedAt = journal?.status === 'ready' && journal.summary.book === book ? journal.summary.sealedAt : null;
  // While the open cloth stands in for the journal, so does its clock: the date line keeps its height.
  const headingTime = !sealed || (journal === null && handoff) ? now : sealedAt;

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

  // Generation change (tab blur, restore, day switch, reading change) closes any open sheet.
  const lastPickGenRef = useRef(pickGeneration);
  useEffect(() => {
    if (lastPickGenRef.current === pickGeneration) return;
    lastPickGenRef.current = pickGeneration;
    setPickerOpen(false);
    setPickError(null);
    setRetryTarget(null);
  }, [pickGeneration]);

  // The cloth last on screen whole (Tapestry onClothDrawn), and whether that is this seal's.
  const [clothDrawn, setClothDrawn] = useState<{ cloth: string; drawn: boolean } | null>(null);
  const finishedCloth = useMemo(() => (heldWeave ? clothKey(heldWeave, chapter) : null), [heldWeave, chapter]);
  const offerIn = offerDelay({
    woven: hasTapestry,
    reduced,
    revealed: revealOver({ status: replayStatus, sealRunEnded }),
    drawn: clothDrawn !== null && clothDrawn.cloth === finishedCloth ? clothDrawn.drawn : null,
  });

  // Auto-open the one-shot picker after reveal completes (under reduced motion,
  // once the finished cloth has been seen: sealHandoff.ts offerDelay).
  // Suppresses automatic prompts when artwork is off or when no verses are eligible.
  useEffect(() => {
    if (!pickOfferArmed) return;
    if (!artwork || choices.length === 0) {
      if (!artwork || pickState !== null) onPickOfferConsumed?.();
      return;
    }
    if (offerIn === null) return;
    const offer = () => {
      setPickError(null);
      setRetryTarget(null);
      setPickerOpen(true);
      onPickOfferConsumed?.();
    };
    if (offerIn === 0) {
      offer();
      return;
    }
    const id = setTimeout(offer, offerIn);
    return () => clearTimeout(id);
  }, [pickOfferArmed, artwork, choices.length, pickState, offerIn, onPickOfferConsumed]);

  const openPicker = useCallback(() => {
    setPickError(null);
    setRetryTarget(null);
    setPickerOpen(true);
  }, []);

  const closePicker = useCallback(() => {
    setPickerOpen(false);
    setPickError(null);
    setRetryTarget(null);
  }, []);

  const attemptSave = useCallback(
    (verse: number | null, previewKey: string | null) => {
      if (!pickState || !onSavePick) return;
      const eligibleIds = choices.map((c) => c.verse);
      const expectedSeal: ExpectedSeal = { ...pickState.expectedSeal, generation: pickGeneration };
      const res = onSavePick(expectedSeal, pickState.latestPickId, eligibleIds, verse, previewKey);
      if (res.ok) {
        setPickError(null);
        setRetryTarget(null);
        setPickerOpen(false);
      } else {
        // S14: "Try again" only where a retry can succeed (pickFailure.ts).
        const action = pickFailureAction(res.reason);
        if (action === 'close') {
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
  const { height: windowHeight } = useWindowDimensions();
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

  return (
    // Seal handoff variant A (plates e-return0…2, screen-open): one stage before
    // and after the seal. The cloth keeps its place in the tree (stage › zone ›
    // completion › cloth › Tapestry) and so its Skia Canvas: sealing swaps the
    // picture and never mounts a new Canvas, which could not paint until
    // Skia's first draw had run (the cloth box stood empty ~0.35–0.5 s). The
    // seal moves across the cloth instead: under it before, over the journal
    // after (it is plain views and SVG, drawn in the commit that moves it).
    <View style={styles.stage} onLayout={onLayout}>
      {sealed ? seal : null}
      {sealed || open ? (
        <View style={sealed ? styles.zone : undefined}>
          {/* interface-audit S14: completion first, the moment the seal commits. */}
          <View style={sealed ? styles.completion : styles.ready}>
            <View style={styles.headingBlock}>
              <JournalHeading
                day={day}
                title={readingLabel}
                time={headingTime}
                timeLabel={(clock) => (sealedAt ? `Sealed at ${clock}` : headingTime ? `${clock}, ${headingTime.light}` : clock)}
                control={(sealed ? hasTapestry : open !== null) && !reduced ? replayIcon : null}
                controlComing={keepsReplayPlace({ sealed, journalLoaded: journal !== null, artwork, reduced })}
              />
            </View>
            <View style={sealed ? styles.cloth : styles.readyCloth}>
              {/* S13: the cloth enlarges as its piece in My tapestries. Always this Pressable, in both
                  phases (disabled before the seal), so the cloth's Canvas keeps one element path. */}
              <Pressable
                onPress={enlargeable ? enlarge : undefined}
                disabled={!enlargeable}
                accessible={enlargeOwnsFocus}
                accessibilityRole={enlargeOwnsFocus ? 'button' : undefined}
                accessibilityLabel={enlargeOwnsFocus && weave ? `Enlarge ${weave.label}` : undefined}
              >
              {artwork && clothShown ? (
                // tapestry-art S02–S08: a book with a woven hanging shows it (a long book, the
                // sealed chapter's panel); the cloth stays its fallback. Until the journal
                // has loaded, the open cloth just sealed holds its place (S08 seal handoff).
                // Before the seal, nothing on the cloth is pressable: no linen targets.
                <Tapestry
                  snapshot={clothShown.snapshot}
                  chapter={chapter}
                  details={clothShown.details}
                  accessibilityLabel={clothShown.label}
                  before={handoff}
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
                  onClothDrawn={setClothDrawn}
                  onActivate={enlargeable && !enlargeOwnsFocus ? enlarge : undefined}
                  accessible={!enlargeOwnsFocus}
                />
              ) : artwork ? <BookCloth book={book} chapter={chapter} animate={animateCloth} /> : <Ornament kind="head" />}
              </Pressable>
            </View>
            <View style={styles.statusRow}>
              {replayLine ? (
                <Text style={[styles.statusLead, { color: palette.accent }]} accessibilityLiveRegion="polite">
                  {replayLine}
                </Text>
              ) : !sealed ? (
                readyToSeal ? (
                  <Text style={[styles.statusLead, { color: palette.accent }]}>Ready to seal</Text>
                ) : (
                  <View />
                )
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
              ) : !sealed ? (
                <Text style={[styles.statusCount, { color: palette.muted }]}>{openCount}</Text>
              ) : !replayLine && journal?.status === 'ready' ? (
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
                ref={pickerOpenerRef}
                onPress={openPicker}
                accessibilityRole="button"
                accessibilityLabel={`Woven detail: ${pickerActionLabel}, “${currentPickExcerpt}”. Open to change or remove.`}
                style={({ pressed }) => [styles.caption, pressed && { backgroundColor: palette.soft }]}
              >
                <Text style={[styles.captionLine, { color: palette.ink }]}>“{currentPickExcerpt}”</Text>
                <RuledCaps text={pickerActionLabel} color={palette.accent} rule={palette.accent} chevron />
              </Pressable>
            ) : canOpenPicker ? (
              <ActionButton
                ref={pickerOpenerRef}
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
                <>
                  <Text style={[styles.finished, { color: palette.accent }]}>You finished {bookName(justFinishedBook)}.</Text>
                  {finishedContents && (
                    <View style={styles.contentsBlock}>
                      <Text style={[styles.bookName, { color: palette.accent }]} accessibilityRole="header">
                        {bookName(justFinishedBook)}
                      </Text>
                      <Text style={label}>Contents</Text>
                      <Contents rows={finishedContents} />
                      <View style={styles.tailpiece}>
                        <Ornament kind="tail" />
                      </View>
                    </View>
                  )}
                  <OverviewLink book={justFinishedBook} lead="And now," />
                </>
              ) : null}

              {/* S13 (journal → plate screen-library): every piece, the current book's and earlier ones. */}
              {onTapestries ? (
                <RuledRow icon="grid" title="My tapestries" onPress={() => onTapestries()} />
              ) : null}

              {canWriteHeadnote && !headnote && (
                <RuledRow icon="pen" title="Write a headnote" detail="A thought to return to" onPress={onWriteHeadnote} />
              )}
              {canWriteHeadnote && headnote && (
                <View style={[styles.headnoteBlock, { borderLeftColor: palette.mark }]}>
                  <Text style={[styles.headnote, { color: palette.ink }]}>{headnote.text}</Text>
                  <View style={styles.headnoteMeta}>
                    <Text style={[styles.headnoteRef, { color: palette.muted }]}>{headnoteReference(headnote)}</Text>
                    <ActionButton label="Edit" variant="link" onPress={onWriteHeadnote} />
                  </View>
                </View>
              )}

              {!bookEndOffer && (
                <RuledRow icon="memory" title="Learn a passage" detail="Choose the verses to remember" onPress={onLearn} />
              )}
              {bookEndOffer && justFinishedBook && (
                <View style={styles.promoteBlock}>
                  <Text style={label}>Learn any of what you marked?</Text>
                  {candidates.map((p) => {
                    const learning = learnedIds.has(p.id);
                    const on = !learning && picked.includes(p.id);
                    const ref = reference(justFinishedBook, p);
                    return (
                      <Pressable
                        key={p.id}
                        style={[
                          styles.candidateRow,
                          { borderColor: palette.rule },
                          (learning || on) && { backgroundColor: palette.soft, borderColor: palette.accent },
                        ]}
                        onPress={() => togglePick(p.id)}
                        disabled={learning}
                        accessibilityRole="checkbox"
                        accessibilityState={{ disabled: learning, checked: on }}
                        accessibilityLabel={learning ? `${ref}, learning` : ref}
                      >
                        <Text style={[styles.candidateText, { color: palette.ink }]}>
                          {ref}
                          {learning ? '  · Learning ✓' : on ? '  · Picked ✓' : '  · Pick'}
                        </Text>
                      </Pressable>
                    );
                  })}
                  {pickedNow.length > 0 && !plan && !asking ? (
                    <ActionButton label={`Start learning ${pickedNow.length}`} onPress={() => startPicked()} />
                  ) : null}
                  {asking && !plan ? (
                    <View style={styles.planBlock}>
                      <Text style={[styles.planText, { color: palette.ink }]}>
                        {`You picked ${pickedNow.length} but haven't started ${pickedNow.length === 1 ? 'it' : 'them'}. Marks you don't start stay in Later.`}
                      </Text>
                      <ActionButton
                        label={`Start learning ${pickedNow.length} picked ${pickedNow.length === 1 ? 'passage' : 'passages'}`}
                        onPress={() => startPicked(true)}
                      />
                      <ActionButton label="Keep in Later" variant="secondary" onPress={() => start([], true)} />
                      <ActionButton label="Back to my picks" variant="link" onPress={() => setAsking(false)} />
                    </View>
                  ) : null}
                  {plan ? (
                    <View style={styles.planBlock}>
                      <Text style={[styles.planText, { color: palette.ink }]}>
                        {`You picked ${plan.batch.length + plan.remainder.length}. The suggested batch is ${plan.batch.length}; the rest can wait in Later.`}
                      </Text>
                      <ActionButton
                        label={`Start ${plan.batch.length}, keep ${plan.remainder.length} in Later`}
                        onPress={() => start(plan.batch)}
                      />
                      <ActionButton
                        label={`Start all ${plan.batch.length + plan.remainder.length}`}
                        variant="secondary"
                        onPress={() => start([...plan.batch, ...plan.remainder])}
                      />
                      <ActionButton
                        label="Cancel"
                        variant="link"
                        onPress={() => {
                          setPlan(null);
                          setFinishAfter(false);
                        }}
                      />
                    </View>
                  ) : null}
                  {!asking && !plan ? <ActionButton label="Done" variant="secondary" onPress={done} /> : null}
                </View>
              )}
              {/* The combined outcome stays visible after Done, too. */}
              {justFinishedBook && promotionMessage ? (
                <Text style={[styles.promotionMessage, { color: palette.mark }]} accessibilityLiveRegion="polite">
                  {promotionMessage}
                </Text>
              ) : null}

              <RuledRow icon="read" title="Read again" detail={readingLabel} onPress={onReadAgain} />
              {justFinishedBook && !finishedContents && onContents ? (
                <ActionButton label={`Contents of ${bookName(justFinishedBook)}`} variant="link" onPress={onContents} style={styles.centerLink} />
              ) : null}
              {pendingReading ? (
                <Text style={[styles.progress, { color: palette.muted }]}>Next reading: {pendingReading}, as you chose.</Text>
              ) : null}

              {justFinishedBook !== null && needsNextBookPick && (
                <View style={styles.queueBlock}>
                  <Text style={label}>What&apos;s next, after {bookName(justFinishedBook)}?</Text>
                  <BookPicker excludeId={justFinishedBook} selected={pending} onSelect={setPending} />
                  {pending && (
                    <ActionButton
                      label={`Queue ${bookName(pending)}`}
                      onPress={() => onPickNextBook(pending)}
                      style={styles.queueBtn}
                    />
                  )}
                </View>
              )}

              {children ? <View style={styles.offers}>{children}</View> : null}

              {terminalReady && onMemory ? (
                <ActionButton label="Go to Memory" icon="arrow" variant="quiet" onPress={onMemory} style={styles.memoryLink} />
              ) : null}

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
                              width={THUMB_W}
                              height={THUMB_H}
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
      {sealed ? null : seal}
    </View>
  );
}

/** The offer's thumbnails, as the plate's (about 104 × 74 at phone width). */
const THUMB_W = 104;
const THUMB_H = 74;

/**
 * The cloth runs past the text on both sides (plates screen-open, screen-journal;
 * tapestry.css .tp-piece), to 10 points from the screen's edges: about 95% of a
 * phone's width. The same before and after the seal, so the cloth never moves.
 */
const CLOTH_BLEED = tokens.reading.gutter - 10;

const styles = StyleSheet.create({
  // The open cloth or the journal, with the seal under or over it (seal handoff variant A).
  stage: { alignSelf: 'stretch' },
  zone: {
    minHeight: 300,
    justifyContent: 'center',
    alignItems: 'stretch',
    paddingHorizontal: tokens.reading.gutter,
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
  memoryLink: { alignSelf: 'flex-start' },
  eyebrowRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space[2] },
  clock: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[1] },
  clockText: { fontFamily: tokens.font.display, fontWeight: '600', fontSize: 13, lineHeight: 18 },
  // A long title wraps in its own column; the replay control never shrinks or leaves the screen.
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: tokens.space[2] },
  replayButton: { flexShrink: 0 },
  // As large as the IconButton it stands in for (controls.tsx iconButton).
  replayPlace: { flexShrink: 0, minWidth: tokens.control.minTarget, minHeight: tokens.control.minTarget },
  // The plates' small sealed row: "✓ Reading sealed" left, the woven count right.
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: tokens.space[3],
    rowGap: tokens.space[1],
    minHeight: 24,
  },
  statusLeadRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[1] + 2 },
  statusLead: { fontFamily: tokens.font.display, fontWeight: '600', fontSize: 13, lineHeight: 18 },
  statusCount: { fontFamily: tokens.font.display, fontSize: 13, lineHeight: 18 },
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
  // fidelity (plate screen-open): the cloth before the seal, then its small row.
  ready: {
    alignSelf: 'stretch',
    paddingHorizontal: tokens.reading.gutter,
    paddingTop: tokens.space[6],
    gap: tokens.space[3],
  },
  // The heading's date line over its title, the same gap before and after the seal.
  headingBlock: { gap: tokens.space[1] },
  readyCloth: { alignSelf: 'stretch', marginHorizontal: -CLOTH_BLEED },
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
  promoteBlock: {
    width: '100%',
    gap: 8,
    alignItems: 'center',
  },
  promoteLabel: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  candidateRow: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 999,
    borderWidth: 1,
  },
  candidateText: {
    fontFamily: tokens.font.display,
    fontSize: 14,
  },
  planBlock: { alignSelf: 'stretch', alignItems: 'center', gap: tokens.space[2] },
  planText: { fontFamily: tokens.font.display, fontSize: 14, textAlign: 'center' },
  promotionMessage: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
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
  queueBtn: {
    marginTop: 8,
    alignSelf: 'center',
  },
});

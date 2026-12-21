import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { headnoteReference, type ContentsRow, type Headnote } from '../headnote';
import type { Passage } from '../log/types';
import { gapFacts, sealedClock, type JournalSnapshot, type JournalSummary } from '../tapestry/history';
import {
  replayProgressText,
  type ReplayFrame,
  type ReplayHistory,
  type ReplayStatus,
} from '../tapestry/replay';
import { planAdmission, type AdmissionPlan } from '../memory/queue';
import { bookName, chapterBookName } from '../text/canon';
import { useAppearance } from '../ui/Appearance';
import { BookCloth } from '../ui/art/Binding';
import { Tapestry } from '../ui/art/Tapestry';
import { hasCloth, panelProgress } from '../tapestry/valley';
import { PANEL_CHAPTERS, type SceneRepair, type WeaveSnapshot } from '../tapestry/scene';
import { BookPicker } from '../ui/BookPicker';
import { Contents } from '../ui/Contents';
import { ActionButton, RuledRow } from '../ui/controls';
import { useMotion } from '../ui/motion';
import { Ornament } from '../ui/Ornament';
import { OverviewLink } from '../ui/OverviewLink';
import { tokens } from '../ui/tokens';

interface DismissalZoneProps {
  book: string;
  chapter: number;
  /** The logical day the reading was sealed on, for the journal's date line. */
  day: string;
  /** The sealed reading's title ("Psalm 23", "Genesis 1–20"): the journal's heading and Read again's detail. */
  readingLabel: string;
  /** Weave the closing row in: only for a seal made just now. */
  animateCloth?: boolean;
  /** "→ Go to Memory": the Memory tab. */
  onMemory?: () => void;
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

/** "3 of 5 chapters woven" — whole chapters only, every sealed part counted together. */
export function chaptersWovenLine(s: JournalSummary): string {
  return `${s.chaptersWoven} of ${s.chapterTotal} ${s.chapterTotal === 1 ? 'chapter' : 'chapters'} woven`;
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
  const passage = sealedPassage(summary);
  const verses = versesWovenLine(summary);
  const panel = panelWovenLine(journal.weave, summary.chapter);
  return (
    <View style={styles.journal}>
      {passage ? <Text style={[styles.journalPassage, { color: palette.ink }]}>{passage}</Text> : null}
      <Text style={[styles.journalLine, { color: palette.muted }]}>{chaptersWovenLine(summary)}</Text>
      {panel ? <Text style={[styles.journalLine, { color: palette.muted }]}>{panel}</Text> : null}
      {verses ? <Text style={[styles.journalLine, { color: palette.muted }]}>{verses}</Text> : null}
    </View>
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
  day,
  readingLabel,
  animateCloth = false,
  onMemory,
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
  journal = null,
  onRetryJournal,
  replayHistory = null,
  onReplayComplete,
  onReplayCancel,
  children,
}: DismissalZoneProps) {
  const { palette, artwork } = useAppearance(); // the reading light (S11b)
  const { reduced } = useMotion();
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
  const weave =
    journal?.status === 'ready' && journal.weave.book === book && hasCloth(journal.weave)
      ? {
          snapshot: journal.weave,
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
  const [replayStatus, setReplayStatus] = useState<ReplayStatus>('stopped');
  const [replayMode, setReplayMode] = useState<'seal' | 'replay'>('replay');
  const [replayRunId, setReplayRunId] = useState(0);
  const [replayFrame, setReplayFrame] = useState<ReplayFrame | null>(null);
  const revealedForRef = useRef<string | null>(null);
  const sealKey = `${day}|${book}|${chapter}`;
  const hasTapestry = artwork && weave !== null;

  useEffect(() => {
    if (!hasTapestry || !animateCloth || revealedForRef.current === sealKey) return;
    revealedForRef.current = sealKey;
    if (reduced) {
      setReplayMode('seal');
      setReplayStatus('complete');
      onReplayComplete?.('seal');
      return;
    }
    setReplayMode('seal');
    setReplayRunId((n) => n + 1);
    setReplayStatus('resumed');
  }, [hasTapestry, animateCloth, sealKey, reduced, onReplayComplete]);

  const handleReplay = useCallback(() => {
    setInspected(null);
    setReplayMode('replay');
    setReplayRunId((n) => n + 1);
    if (reduced) {
      setReplayStatus('complete');
      onReplayComplete?.('replay');
      return;
    }
    setReplayStatus('resumed');
  }, [reduced, onReplayComplete]);

  const handlePause = useCallback(() => {
    setReplayStatus((prev) => (prev === 'resumed' ? 'paused' : prev));
  }, []);

  const handleResume = useCallback(() => {
    if (reduced) {
      setReplayStatus('complete');
      onReplayComplete?.('replay');
      return;
    }
    setReplayStatus((prev) => (prev === 'paused' ? 'resumed' : prev));
  }, [reduced, onReplayComplete]);

  const handleStop = useCallback(() => {
    if (replayStatus === 'resumed' || replayStatus === 'paused') {
      onReplayCancel?.(replayMode);
    }
    setReplayStatus('stopped');
    setReplayFrame(null);
  }, [replayStatus, onReplayCancel, replayMode]);

  const handleReplayDone = useCallback(
    (mode: 'seal' | 'replay') => {
      setReplayStatus('complete');
      onReplayComplete?.(mode);
    },
    [onReplayComplete],
  );

  const handleReplayCancelled = useCallback(
    (mode: 'seal' | 'replay') => {
      setReplayStatus('stopped');
      setReplayFrame(null);
      onReplayCancel?.(mode);
    },
    [onReplayCancel],
  );

  const isAnimating = replayStatus === 'resumed' || replayStatus === 'paused';
  const progressLine = replayFrame
    ? replayProgressText(replayFrame)
    : reduced && replayStatus === 'complete' && journal?.status === 'ready'
      ? chaptersWovenLine(journal.summary)
      : null;

  // S06: the sealed time, only for the day's own seal of this passage.
  const clock = journal?.status === 'ready' && journal.summary.book === book ? sealedClock(journal.summary.sealedAt) : null;

  return (
    <View style={styles.zone}>
      {/* interface-audit S14: completion first, the moment the seal commits. */}
      <View style={styles.completion}>
        <Text style={[styles.eyebrow, { color: palette.muted }]}>
          {journalDate(day)}
          {clock ? ` · ${clock}` : null}
        </Text>
        <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
          {readingLabel}
        </Text>
        <View style={styles.cloth}>
          {artwork && weave ? (
            // tapestry-art S02–S08: a book with a woven hanging shows it (a long book, the
            // sealed chapter's panel); the cloth stays its fallback.
            <Tapestry
              snapshot={weave.snapshot}
              chapter={chapter}
              accessibilityLabel={weave.label}
              fallback={<BookCloth book={book} chapter={chapter} />}
              onInspect={setInspected}
              inspecting={inspected?.[0]?.id ?? null}
              replayHistory={replayHistory}
              replayStatus={replayStatus}
              replayMode={replayMode}
              replayRunId={replayRunId}
              onReplayProgress={setReplayFrame}
              onReplayComplete={handleReplayDone}
              onReplayCancel={handleReplayCancelled}
            />
          ) : artwork ? <BookCloth book={book} chapter={chapter} animate={animateCloth} /> : <Ornament kind="head" />}
        </View>
        {hasTapestry ? (
          <View style={styles.replayControls}>
            {isAnimating ? (
              <>
                {replayStatus === 'resumed' ? (
                  <ActionButton label="Pause replay" variant="link" onPress={handlePause} />
                ) : (
                  <ActionButton label="Resume replay" variant="link" onPress={handleResume} />
                )}
                <ActionButton label="Stop replay" variant="link" onPress={handleStop} />
              </>
            ) : (
              <ActionButton label="Replay the weaving" variant="link" onPress={handleReplay} />
            )}
            {progressLine && (isAnimating || (reduced && replayStatus === 'complete')) ? (
              <Text style={[styles.replayProgress, { color: palette.muted }]} accessibilityLiveRegion="polite">
                {progressLine}
              </Text>
            ) : null}
          </View>
        ) : null}
        <Text style={[styles.sealedHeading, { color: palette.ink }]} accessibilityRole="header">
          Reading sealed
        </Text>
        {inspected ? (
          <View style={styles.gapFacts} accessibilityLiveRegion="polite">
            {inspected.map((r) => {
              const facts = gapFacts(r);
              return (
                <View key={r.id} style={styles.gapFact}>
                  <Text style={[styles.gapLine, { color: palette.ink }]}>{facts.line}</Text>
                  <Text style={[styles.gapMaterial, { color: palette.muted }]}>{facts.material}</Text>
                </View>
              );
            })}
            <ActionButton label="Hide the dates" variant="link" onPress={() => setInspected(null)} style={styles.gapHide} />
          </View>
        ) : (
          <Text style={[styles.sealedNote, { color: palette.muted }]}>
            One more row in your cloth. You can come back to this passage at any time.
          </Text>
        )}
        {journal ? <JournalSummaryBlock journal={journal} onRetry={onRetryJournal} /> : null}
      </View>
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
    </View>
  );
}

const styles = StyleSheet.create({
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
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 34,
    lineHeight: 40,
    marginTop: tokens.space[1],
  },
  cloth: { alignSelf: 'stretch', alignItems: 'center', marginTop: tokens.space[3], marginBottom: tokens.space[4] },
  replayControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.space[2],
    marginBottom: tokens.space[1],
  },
  replayProgress: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    lineHeight: 18,
  },
  memoryLink: { alignSelf: 'flex-start' },
  sealedHeading: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 26,
    lineHeight: 32,
    textAlign: 'left',
  },
  sealedNote: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'left',
  },
  offers: { alignSelf: 'stretch', gap: tokens.space[4] },
  // S07: the facts of a pause, as the mockup's: an italic line, then the material in small capitals.
  gapFacts: { alignSelf: 'stretch', alignItems: 'center', gap: tokens.space[2] },
  gapFact: { alignItems: 'center', gap: tokens.space[1] },
  gapLine: { fontFamily: tokens.font.scriptureDisplay, fontStyle: 'italic', fontSize: 20, lineHeight: 26, textAlign: 'center' },
  gapMaterial: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
  },
  gapHide: { alignSelf: 'center' },
  journal: { alignSelf: 'stretch', gap: tokens.space[1], marginTop: tokens.space[2] },
  journalPassage: { fontFamily: tokens.font.scriptureDisplay, fontSize: 16, lineHeight: 22 },
  journalLine: { fontFamily: tokens.font.mono, fontSize: 12, lineHeight: 18 },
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
    fontWeight: '700',
    fontSize: 18,
    textAlign: 'center',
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

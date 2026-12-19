import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { headnoteReference, type ContentsRow, type Headnote } from '../headnote';
import type { PendingReport } from '../lab/analysis/report';
import type { PhaseMetric } from '../lab/analysis/reversal';
import type { Passage } from '../log/types';
import { planAdmission, type AdmissionPlan } from '../memory/queue';
import { bookName, chapterBookName } from '../text/canon';
import { useAppearance } from '../ui/Appearance';
import { BookPicker } from '../ui/BookPicker';
import { Contents } from '../ui/Contents';
import { ActionButton } from '../ui/controls';
import { Ornament } from '../ui/Ornament';
import { OverviewLink } from '../ui/OverviewLink';
import { tokens } from '../ui/tokens';
import { ReportPrompt } from './ReportPrompt';

interface DismissalZoneProps {
  book: string;
  chapter: number;
  chapterCount: number;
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
  /** True whenever the next-book queue is empty (§04) — persists across days until picked, not gated by justFinishedBook. */
  needsNextBookPick: boolean;
  onPickNextBook: (bookId: string) => void;
  /** §15 — a completed experiment's report, not yet responded to. */
  pendingReport: PendingReport | null;
  /** §10 W10 — the phase-by-phase chart alongside the pending report, if any. */
  reportPhases: PhaseMetric[];
  onApplyReport: (expId: string) => void;
  onKeepReport: (expId: string) => void;
  /** §04 zone 5 — see dismissalReadiness.ts. Only once true may "Now close the app" render. */
  terminalReady: boolean;
  /** Today's seal exists, so a headnote can be offered (docs/plans/bibleproject-book-videos). Optional: it never gates terminalReady. */
  canWriteHeadnote: boolean;
  /** Today's headnote, once kept. */
  headnote: Headnote | null;
  onWriteHeadnote: () => void;
  /** The just-finished reading's contents, when it has any headnotes; null shows none (no empty list, no nudge). */
  finishedContents: ContentsRow[] | null;
  /** The sealed reading's title ("John 3", "Genesis 1–20"), for Read again. */
  readingLabel: string;
  /** Back to the top of the sealed reading. */
  onReadAgain: () => void;
  /** Learn a passage: the verse sheet on the sealed reading, whose Add to Memory and Later are the S09 picks. */
  onLearn: () => void;
  /** The book's contents page in the Library. */
  onContents?: () => void;
  /** The reading chosen for the next day ("Mark 4"), or null. */
  pendingReading: string | null;
  /** What else the seal opened (the monthly questions, the year review): offers beside completion, never before it. */
  children?: ReactNode;
}

function reference(book: string, p: Passage): string {
  const range = p.verse_start === p.verse_end ? `${p.verse_start}` : `${p.verse_start}-${p.verse_end}`;
  return `${chapterBookName(book)} ${p.chapter}:${range}`;
}

// §04 zone 5 — deliberately terminal. Engagement is not the goal;
// the reading is, and it happens off-screen. Book-end promotion
// (§21, W5): of everything marked while reading this book, choose
// exactly one to carry forward into the Leitner schedule. The
// next-book queue (§04) is refilled by the user here, never
// auto-picked — a finished book must not become a decision point,
// but it also must not become the app's decision instead of yours.
export function DismissalZone({
  book,
  chapter,
  chapterCount,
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
  pendingReport,
  reportPhases,
  onApplyReport,
  onKeepReport,
  terminalReady,
  canWriteHeadnote,
  headnote,
  onWriteHeadnote,
  finishedContents,
  readingLabel,
  onReadAgain,
  onLearn,
  onContents,
  pendingReading,
  children,
}: DismissalZoneProps) {
  const { palette } = useAppearance(); // the reading light (S11b)
  const label = [styles.promoteLabel, { color: palette.muted }];
  const [pending, setPending] = useState<string | null>(null);
  // A pending report opens from its own labelled link; passing it by resolves nothing (S14).
  const [reportOpen, setReportOpen] = useState(false);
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
  const pct = chapterCount > 0 ? Math.round((chapter / chapterCount) * 100) : 0;
  const bookEndOffer = justFinishedBook !== null && candidates.length > 0 && !promotionResolved;

  return (
    <View style={styles.zone}>
      {/* interface-audit S14: completion first, the moment the seal commits. */}
      <View style={styles.completion}>
        <Text style={[styles.sealedHeading, { color: palette.ink }]} accessibilityRole="header">
          Reading sealed
        </Text>
        <Text style={[styles.sealedNote, { color: palette.muted }]}>
          One more row in your cloth. You can come back to this passage at any time.
        </Text>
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
      ) : (
        <Text style={[styles.progress, { color: palette.muted }]}>
          {bookName(book)} · {pct}% through
        </Text>
      )}

      {canWriteHeadnote && !headnote && (
        <View style={styles.promoteBlock}>
          <Text style={label}>A line for today?</Text>
          <ActionButton label="Write a headnote" variant="secondary" onPress={onWriteHeadnote} />
        </View>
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
        <ActionButton label="Learn a passage" variant="link" accessibilityHint="Choose the verses to remember" onPress={onLearn} />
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

      <ActionButton label={`Read again · ${readingLabel}`} variant="link" onPress={onReadAgain} />
      {!finishedContents && onContents ? (
        <ActionButton label={`Contents of ${bookName(justFinishedBook ?? book)}`} variant="link" onPress={onContents} />
      ) : null}
      {pendingReading ? (
        <Text style={[styles.progress, { color: palette.muted }]}>Next reading: {pendingReading}, as you chose.</Text>
      ) : null}

      {needsNextBookPick && (
        <View style={styles.queueBlock}>
          <Text style={label}>What&apos;s next, after {bookName(book)}?</Text>
          <BookPicker excludeId={book} selected={pending} onSelect={setPending} />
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

      {pendingReport && !reportOpen && (
        <ActionButton
          label="Read the experiment report"
          variant="link"
          accessibilityHint="A finished experiment's result, with Apply or Keep"
          onPress={() => setReportOpen(true)}
        />
      )}
      {pendingReport && reportOpen && (
        <ReportPrompt
          recommendation={pendingReport.recommendation}
          reportText={pendingReport.reportText}
          phases={reportPhases}
          onApply={() => onApplyReport(pendingReport.expId)}
          onKeep={() => onKeepReport(pendingReport.expId)}
        />
      )}

      {terminalReady && <Text style={[styles.close, { color: palette.muted }]}>Now close the app.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  zone: {
    minHeight: 300,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 48,
    gap: 16,
  },
  completion: { alignSelf: 'stretch', gap: tokens.space[1] },
  sealedHeading: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 20,
    textAlign: 'center',
  },
  sealedNote: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  offers: { alignSelf: 'stretch', gap: tokens.space[4] },
  progress: {
    fontFamily: tokens.font.mono,
    fontSize: 13,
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
  close: {
    fontFamily: tokens.font.scripture,
    fontStyle: 'italic',
    fontSize: 20,
  },
});

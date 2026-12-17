import { type ReactNode, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ChapterOpening } from '../flow/ChapterOpening';
import { BookShelf, type ShelfBook } from '../library/BookShelf';
import { CardState, getScheduler, type ReviewRating, type Scheduler, type StoredCard } from '../memory/scheduler';
import { ReviewCard, type AnswerPart, type PromptPart, type ReviewCounts } from '../review/ReviewCard';
import { bookName } from '../text/canon';
import { bundledChapterCount, bundledPassage } from '../text';
import { lightFor } from '../ui/art/registry';
import { ActionButton, IconButton, RuledRow } from '../ui/controls';
import { Page, PageHeader } from '../ui/Page';
import { ThreadTabs, type ThreadTab } from '../ui/ThreadTabs';
import { LIGHT_NAMES, tokens, type LightChoice } from '../ui/tokens';

// A synthetic, prop-only harness for the edition's three real screens
// (docs/plans/interface-audit S04): Read, Memory review and Library, as the
// mockup's daily-practice scene shows them. Development only: App.tsx mounts
// it in place of the app when __DEV__ and EXPO_PUBLIC_EDITION_PROOF=1. It
// reads the bundled WEB text, schedules in memory on a simulated clock, and
// never opens the database or reads the device clock. Removed in S17.
//
// It simulates two things the production screens must survive:
// - Returning to position: every tab stays mounted, so Read comes back at the
//   line it was left on; pressing the selected tab again returns it to the top.
// - A learning retry: a card graded Again comes back after its learning
//   step, reached by moving the simulated clock forward.

/** The simulated clock starts here (Thu 17 Dec 2026, 07:00 UTC) and only moves when the harness moves it. */
const START = 1_797_490_800_000;
const DATE_LABEL = 'Thu, 17 December';
/** The hour Auto light reads at opening, fixed for the fixture. */
const HOUR_AT_OPEN = 9;
/** Simulated time a reader spends on one card. */
const CARD_TIME = 15_000;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const PSALM_23 = bundledPassage('psalms', 23, 1, 6);

interface ProofCard {
  id: string;
  reference: string;
  text: string;
  hidden: ReadonlySet<string>;
}

const PROOF_CARDS: readonly ProofCard[] = [
  { id: 'psalms.119.105', reference: 'Psalm 119:105', text: bundledPassage('psalms', 119, 105, 105)[0].text, hidden: new Set(['lamp', 'light']) },
  { id: 'psalms.23.1', reference: 'Psalm 23:1', text: PSALM_23[0].text, hidden: new Set(['shepherd', 'nothing']) },
];

/** The four preferred covers, in the screenshot's order. */
const SHELF_ORDER = ['psalms', 'mark', 'ruth', 'philippians'] as const;

const SHELF: readonly ShelfBook[] = SHELF_ORDER.map((id) => {
  const n = bundledChapterCount(id);
  return {
    id,
    name: bookName(id),
    detail: `${n} ${n === 1 ? 'chapter' : 'chapters'}`,
    finished: id !== 'psalms',
    resume: id === 'psalms' ? 'Psalm 23' : undefined,
  };
});

/** Split a verse into the front's prompt and the back's answer, blanking the hidden words. */
function faces(text: string, hidden: ReadonlySet<string>): { prompt: PromptPart[]; answer: AnswerPart[] } {
  const prompt: PromptPart[] = [];
  const answer: AnswerPart[] = [];
  for (const token of text.split(/(\s+)/)) {
    const m = /^([^\p{L}]*)([\p{L}’']+)(.*)$/u.exec(token);
    if (m && hidden.has(m[2].toLowerCase())) {
      prompt.push({ text: m[1] }, { blank: true }, { text: m[3] });
      answer.push({ text: m[1] }, { text: m[2], filled: true }, { text: m[3] });
    } else {
      prompt.push({ text: token });
      answer.push({ text: token });
    }
  }
  return { prompt, answer };
}

function waitLabel(ms: number): string {
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / MINUTE))}m`;
  if (ms < DAY) return `${Math.round(ms / HOUR)}h`;
  return `${Math.round(ms / DAY)}d`;
}

type Kind = NonNullable<ReviewCounts['active']>;

function kindOf(card: StoredCard): Kind {
  if (card.state === CardState.New) return 'new';
  if (card.state === CardState.Review) return 'review';
  return 'learning';
}

/** The in-memory review: the scheduler, the cards, the simulated clock. */
function useProofReview() {
  const [scheduler, setScheduler] = useState<Scheduler | null>(null);
  const [cards, setCards] = useState<Record<string, StoredCard>>({});
  const [now, setNow] = useState(START);
  const [revealed, setRevealed] = useState(false);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getScheduler().then(
      (s) => {
        if (!live) return;
        setScheduler(s);
        setCards(Object.fromEntries(PROOF_CARDS.map((c) => [c.id, s.newCard(c.id, START)])));
        setPending(false);
      },
      (e: unknown) => {
        if (!live) return;
        setPending(false);
        setError(`The scheduler did not load: ${e instanceof Error ? e.message : String(e)}`);
      },
    );
    return () => {
      live = false;
    };
  }, []);

  const due = useMemo(
    () =>
      Object.values(cards)
        .filter((c) => c.dueAt <= now)
        .sort((a, b) => a.dueAt - b.dueAt || a.cardId.localeCompare(b.cardId)),
    [cards, now],
  );
  const active = due[0] ?? null;
  const nextDue = useMemo(() => Math.min(...Object.values(cards).map((c) => c.dueAt)), [cards]);

  const counts: ReviewCounts = {
    new: due.filter((c) => kindOf(c) === 'new').length,
    learning: due.filter((c) => kindOf(c) === 'learning').length,
    review: due.filter((c) => kindOf(c) === 'review').length,
    active: active ? kindOf(active) : undefined,
  };

  const waits = useMemo(() => {
    if (!scheduler || !active) return null;
    const preview = scheduler.preview(active, now);
    const out = {} as Record<ReviewRating, string>;
    for (const rating of Object.keys(preview) as ReviewRating[]) out[rating] = waitLabel(preview[rating].card.dueAt - now);
    return out;
  }, [scheduler, active, now]);

  const grade = useCallback(
    (rating: ReviewRating) => {
      if (!scheduler || !active || pending) return;
      setPending(true);
      try {
        const result = scheduler.grade(active, rating, now);
        setCards((all) => ({ ...all, [active.cardId]: result.card }));
        setNow((t) => t + CARD_TIME);
        setRevealed(false);
        setError(null);
      } catch (e) {
        setError(`That grade was not saved: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        setPending(false);
      }
    },
    [scheduler, active, pending, now],
  );

  return {
    loaded: scheduler !== null,
    active,
    proof: active ? PROOF_CARDS.find((c) => c.id === active.cardId) ?? null : null,
    dueCount: due.length,
    counts,
    waits,
    now,
    nextDue,
    revealed,
    pending,
    error,
    reveal: () => setRevealed(true),
    grade,
    /** Move the simulated clock to the next card's due time. */
    skipAhead: () => setNow((t) => Math.max(t, nextDue)),
  };
}

type ProofReview = ReturnType<typeof useProofReview>;

function ReviewScreen({ review, onExit }: { review: ProofReview; onExit: () => void }) {
  const header = <PageHeader title="Memory review" onBack={onExit} backLabel="Exit review" tone="review" />;
  const { active, proof, waits } = review;
  if (!active || !proof || !waits) {
    // Nothing due. A learning card coming back within the day is the learning retry.
    const retry = Number.isFinite(review.nextDue) && review.nextDue - review.now < DAY;
    return (
      <Page tone="review" header={header} contentStyle={styles.reviewDone}>
        <Text style={styles.reviewNote} accessibilityLiveRegion="polite">
          {retry ? `A card comes back in ${waitLabel(review.nextDue - review.now)}.` : 'Nothing else is due today.'}
        </Text>
        {retry ? <ActionButton label="Move the clock forward" variant="reversed" onPress={review.skipAhead} /> : null}
        <ActionButton label="Back to Memory" variant="reversed" onPress={onExit} />
      </Page>
    );
  }
  const { prompt, answer } = faces(proof.text, proof.hidden);
  return (
    <ReviewCard
      // A new card is a new review card, so nothing carries over from the last one.
      key={`${active.cardId}:${active.reps}`}
      header={header}
      reference={proof.reference}
      credit="World English Bible"
      face={review.revealed ? { side: 'back', answer, waits } : { side: 'front', prompt }}
      onReveal={review.reveal}
      onGrade={review.grade}
      pending={review.pending}
      error={review.error}
      counts={review.counts}
    />
  );
}

function ReadScreen({ tabs, scrollRef }: { tabs: ReactNode; scrollRef: RefObject<ScrollView | null> }) {
  const [choice, setChoice] = useState<LightChoice>('auto');
  const [scaleStep, setScaleStep] = useState<number>(tokens.reading.scale.indexOf(tokens.reading.defaultScale));
  const light = lightFor(choice, HOUR_AT_OPEN);
  const scale = tokens.reading.scale[scaleStep];
  const size = { fontSize: tokens.reading.scripture.fontSize * scale, lineHeight: tokens.reading.scripture.lineHeight * scale };
  const nextLight = () => setChoice((c) => LIGHT_NAMES[(LIGHT_NAMES.indexOf(c) + 1) % LIGHT_NAMES.length]);
  const nextSize = () => setScaleStep((s) => (s + 1) % tokens.reading.scale.length);
  const ignore = () => undefined;
  const [first, ...rest] = PSALM_23;
  return (
    <Page tone="reader" footer={tabs} scrollRef={scrollRef}>
      <ChapterOpening
        title="Psalm"
        numeral={23}
        translation="WEB"
        translationName="World English Bible"
        dateLabel={DATE_LABEL}
        light={light}
        reference={{ book: 'psalms', chapter: 23 }}
        animate
        onLight={nextLight}
        onTextSize={nextSize}
        onSettings={ignore}
        onChapters={ignore}
        onTranslation={ignore}
      >
        <View style={styles.verse}>
          <Text style={styles.verseNumber}>{first.verse}</Text>
          <Text style={[styles.dropInitial, { fontSize: size.lineHeight * 2, lineHeight: size.lineHeight * 2 }]}>{first.text[0]}</Text>
          <Text style={[styles.verseText, size]}>{first.text.slice(1)}</Text>
        </View>
        {rest.map((v) => (
          <View key={v.verse} style={styles.verse}>
            <Text style={styles.verseNumber}>{v.verse}</Text>
            <Text style={[styles.verseText, size]}>{v.text}</Text>
          </View>
        ))}
      </ChapterOpening>
    </Page>
  );
}

function MemoryScreen({ tabs, review, onReview }: { tabs: ReactNode; review: ProofReview; onReview: () => void }) {
  const n = review.dueCount;
  return (
    <Page footer={tabs}>
      <Text style={styles.pageTitle} accessibilityRole="header">
        Memory
      </Text>
      <Text style={styles.memoryDue}>{n === 1 ? '1 card due' : `${n} cards due`}</Text>
      <ActionButton label="Review now" onPress={onReview} disabled={!review.loaded} busy={!review.loaded && !review.error} />
      {review.error ? <Text style={styles.memoryNote}>{review.error}</Text> : null}
      <Text style={styles.memoryNote}>Synthetic proof: two cards from the bundled text, on a simulated clock.</Text>
    </Page>
  );
}

const LIST = 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01';
const GRID = 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z';

function LibraryScreen({ tabs, onResume }: { tabs: ReactNode; onResume: () => void }) {
  const [layout, setLayout] = useState<'covers' | 'list'>('covers');
  const header = (
    <View style={styles.libraryHead}>
      <Text style={styles.pageTitle} accessibilityRole="header">
        Library
      </Text>
      <IconButton
        accessibilityLabel={layout === 'list' ? 'Show covers' : 'Show list'}
        onPress={() => setLayout((l) => (l === 'list' ? 'covers' : 'list'))}
      >
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no">
          <Path d={layout === 'list' ? GRID : LIST} stroke={tokens.color.ink} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </IconButton>
    </View>
  );
  const footer = <RuledRow title="All 66 books" detail="World English Bible" onPress={() => undefined} />;
  return (
    <Page footer={tabs} scroll={false}>
      <BookShelf books={SHELF} layout={layout} onOpenBook={() => undefined} onResume={onResume} header={header} footer={footer} />
    </Page>
  );
}

export function EditionProof() {
  const [tab, setTab] = useState<ThreadTab>('read');
  const [reviewing, setReviewing] = useState(false);
  const review = useProofReview();
  const readScroll = useRef<ScrollView>(null);

  const select = (next: ThreadTab) => {
    // The selected tab pressed again goes home: Read returns to the top.
    if (next === tab && next === 'read') readScroll.current?.scrollTo({ y: 0, animated: false });
    setTab(next);
  };
  const tabsFor = (here: ThreadTab) => <ThreadTabs selected={here} onSelect={select} dueCount={review.dueCount} />;
  // A hidden tab is see-through, untouchable and silent, but stays laid out, so its scroll offset holds.
  const layer = (here: ThreadTab) => {
    const shown = !reviewing && tab === here;
    return {
      style: [StyleSheet.absoluteFill, shown ? null : styles.hidden],
      accessibilityElementsHidden: !shown,
      importantForAccessibility: shown ? ('auto' as const) : ('no-hide-descendants' as const),
    };
  };

  return (
    <View style={styles.root}>
      {/* Every tab stays mounted, so each keeps its place while another shows. */}
      <View {...layer('read')}>
        <ReadScreen tabs={tabsFor('read')} scrollRef={readScroll} />
      </View>
      <View {...layer('memory')}>
        <MemoryScreen tabs={tabsFor('memory')} review={review} onReview={() => setReviewing(true)} />
      </View>
      <View {...layer('library')}>
        <LibraryScreen tabs={tabsFor('library')} onResume={() => setTab('read')} />
      </View>
      {reviewing ? (
        <View style={StyleSheet.absoluteFill}>
          <ReviewScreen review={review} onExit={() => setReviewing(false)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: tokens.color.paper },
  hidden: { opacity: 0, pointerEvents: 'none' },
  verse: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: tokens.space[4] },
  verseNumber: {
    width: tokens.reading.hangingNumber.width,
    marginLeft: -tokens.reading.hangingNumber.width - tokens.reading.hangingNumber.gap,
    marginRight: tokens.reading.hangingNumber.gap,
    fontFamily: tokens.font.display,
    fontSize: tokens.reading.hangingNumber.fontSize,
    lineHeight: tokens.reading.hangingNumber.lineHeight,
    paddingTop: 6,
    textAlign: 'right',
    color: tokens.color.initial,
  },
  dropInitial: { fontFamily: tokens.font.scripture, color: tokens.color.initial, marginRight: tokens.space[1] },
  verseText: { flex: 1, fontFamily: tokens.font.scripture, color: tokens.color.ink },
  pageTitle: {
    flexShrink: 1,
    fontFamily: tokens.font.scripture,
    fontSize: 52,
    lineHeight: 60,
    letterSpacing: -1.5,
    color: tokens.color.ink,
    marginTop: tokens.space[4],
  },
  memoryDue: {
    fontFamily: tokens.font.scripture,
    fontSize: 30,
    lineHeight: 38,
    color: tokens.color.thread,
    marginVertical: tokens.space[6],
  },
  memoryNote: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    color: tokens.color.ink60,
    marginTop: tokens.space[4],
  },
  libraryHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: tokens.space[6],
  },
  reviewDone: { justifyContent: 'center', gap: tokens.space[4] },
  reviewNote: {
    fontFamily: tokens.font.scripture,
    fontSize: 26,
    lineHeight: 34,
    color: tokens.color.reversed,
    textAlign: 'center',
  },
});

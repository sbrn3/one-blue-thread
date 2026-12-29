import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { reviewFaces } from './memory';
import { intervalLabel, type ReviewChoices } from './reviewPolicy';
import type { EarlyReceipt, ReviewOutcome, ReviewSnapshot, ReviewStore } from './reviewStore';
import { REVIEW_RATINGS, type ReviewRating } from './scheduler';
import { ReviewCard, ReviewHeader, type ReviewFace } from './ReviewCard';
import { resolveRange, UNLABELLED_SOURCE, type TextProvider } from '../text';
import { verseReference } from '../text/canon';
import { CardsOffer, type CardsOfferProps } from '../ui/CardsOffer';
import { ActionButton, IconButton } from '../ui/controls';
import { LineIcon } from '../ui/LineIcon';
import { Page } from '../ui/Page';
import { tokens } from '../ui/tokens';

// interface-audit S09: the focused reviewer. One card at a time, driven only
// by the review store: it opens the session, loads the exact range in the
// session's translation, turns the card over once the answer is complete,
// and hands the store the rating the reader pressed. It never advances a card
// itself, and nothing here grades on a timer: the only timers re-check the
// queue (a learning step falling due, or the foreground returning).

interface ReviewSessionProps {
  store: ReviewStore;
  text: TextProvider;
  /** Called once the session has been left (exit keeps card, side and undo). */
  onExit: () => void;
  /** memory-reminders S03: offered on the Learning break (CardsOffer). */
  cardsOffer?: Omit<CardsOfferProps, 'noteStyle'>;
}

const CREDIT: Record<string, string> = { WEB: 'World English Bible', NIV: 'New International Version', ESV: 'English Standard Version' };
const PREVIEW_ERROR = "Couldn't load the intervals. Try again.";

type Loaded =
  | { key: string; status: 'loading' }
  | { key: string; status: 'ok'; text: string; source: string; credit: string; note: string | null }
  | { key: string; status: 'failed'; message: string };

function reference(c: NonNullable<ReviewSnapshot['current']>): string {
  return verseReference(c.book, c.chapter, c.verseStart, c.verseEnd);
}

/** Plain words for a refusal; null when the screen simply re-reads the queue. */
function refusalText(r: Extract<ReviewOutcome, { ok: false }>): string | null {
  switch (r.reason) {
    case 'unavailable':
      return "The whole passage couldn't load, so it can't be shown yet.";
    case 'changed':
      return 'The next intervals changed. Check them, then choose again.';
    case 'clock':
      return "Your device's clock is behind your last review. Check the date and time, then try again.";
    case 'error':
      return "That wasn't saved. Try again.";
    default:
      return null;
  }
}

let textIds = 0;

export function ReviewSession({ store, text, onExit, cardsOffer }: ReviewSessionProps) {
  const [snap, setSnap] = useState<ReviewSnapshot>(() => store.peek());
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [choices, setChoices] = useState<{ key: string; choices: ReviewChoices } | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [more, setMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const live = useRef(true);
  const generation = useRef(0);
  const presented = useRef(new Set<string>());
  // Each provider gets its own id, so a switch reloads the text even for the same card.
  const textId = useMemo(() => ++textIds, [text]);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const snapRef = useRef(snap);
  snapRef.current = snap;

  const apply = useCallback(
    (r: ReviewOutcome) => {
      if (!live.current) return;
      if (r.ok) {
        setSnap(r.snapshot);
        setError(null);
        return;
      }
      if (r.reason === 'busy') return;
      if (r.reason === 'changed' && r.choices && snapRef.current.token) {
        const t = snapRef.current.token;
        setChoices({ key: `${t.version}:${t.cardId}:${t.revision}`, choices: r.choices });
      }
      const words = refusalText(r);
      if (words) {
        setError(words);
        return;
      }
      // stale, expired, not-ready, not-revealed, nothing: re-read the queue as it now stands.
      const fresh = store.refresh();
      if (fresh.ok) setSnap(fresh.snapshot);
      else setError("Memory couldn't be read. Try again.");
    },
    [store],
  );
  // Open (or resume) at mount and on every provider change: a new source
  // turns a shown answer face down before it can be graded.
  useEffect(() => {
    apply(store.open({ source: text.sourceId ?? UNLABELLED_SOURCE }));
  }, [store, text, apply]);

  // Commits made elsewhere (the library, another surface) reach this screen.
  useEffect(() => store.subscribe((s) => live.current && setSnap(s)), [store]);

  // Back in the foreground: re-check. A day may have turned, a step fallen due.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') apply(store.refresh());
    });
    return () => sub.remove();
  }, [store, apply]);

  // While nothing is ready, wake when the queue next changes on its own, and
  // keep the waiting clock current. Neither timer touches a card.
  const idle = !snap.current;
  useEffect(() => {
    if (!idle) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const wake = snap.nextWake;
    const timer =
      wake === null ? null : setTimeout(() => apply(store.refresh()), Math.min(2 ** 31 - 1, Math.max(0, wake - Date.now()) + 50));
    return () => {
      clearInterval(tick);
      if (timer) clearTimeout(timer);
    };
  }, [idle, snap.nextWake, store, apply]);

  const current = snap.current;
  const tokenKey = snap.token ? `${snap.token.version}:${snap.token.cardId}:${snap.token.revision}` : null;
  const textKey = current
    ? `${current.cardId}:${current.revision}:${current.book}:${current.chapter}:${current.verseStart}-${current.verseEnd}:${textId}:${attempt}`
    : null;

  // The exact range, in one translation. A request answered after the card or
  // provider moved on is dropped.
  useEffect(() => {
    if (!current || !textKey) return;
    const gen = ++generation.current;
    setLoaded({ key: textKey, status: 'loading' });
    resolveRange(text, current.book, current.chapter, current.verseStart, current.verseEnd).then(
      (r) => {
        if (!live.current || gen !== generation.current) return;
        const ok = r.status === 'ok' ? r : r.offer;
        if (!ok) {
          setLoaded({ key: textKey, status: 'failed', message: r.status === 'ok' ? '' : r.message });
          return;
        }
        const source = ok.chapter.source;
        setLoaded({
          key: textKey,
          status: 'ok',
          text: ok.verses.map((v) => v.text).join(' '),
          source,
          credit: ok.chapter.attribution ?? CREDIT[source] ?? source,
          note: r.status === 'ok' ? null : `Shown in the ${CREDIT[source] ?? source}: ${r.message}`,
        });
      },
      (e: unknown) => {
        if (!live.current || gen !== generation.current) return;
        setLoaded({ key: textKey, status: 'failed', message: e instanceof Error ? e.message : String(e) });
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textKey]);

  const ready = loaded && loaded.key === textKey && loaded.status === 'ok' ? loaded : null;

  // The text arrived in another translation than the session's: move the
  // session to it first (the store turns a shown answer face down).
  useEffect(() => {
    if (ready && ready.source !== snap.source) apply(store.open({ source: ready.source }));
  }, [ready, snap.source, store, apply]);

  const inSource = ready !== null && ready.source === snap.source;

  // One real presentation per card revision; the store ignores repeats.
  useEffect(() => {
    if (!inSource || !snap.token || !tokenKey || presented.current.has(tokenKey)) return;
    presented.current.add(tokenKey);
    const r = store.present(snap.token);
    if (!r.ok) apply(r);
  }, [inSource, snap.token, tokenKey, store, apply]);

  useEffect(() => {
    setPreviewFailed(false);
  }, [tokenKey, snap.side]);

  // The waits on the four buttons, read without writing.
  useEffect(() => {
    if (snap.side !== 'back' || !snap.token || !tokenKey) return;
    if (choices?.key === tokenKey || previewFailed) return;
    let on = true;
    void store.preview(snap.token).then((r) => {
      if (!on || !live.current) return;
      if (r.ok) {
        setPreviewFailed(false);
        setChoices({ key: tokenKey, choices: r.choices });
        setError((e) => (e === PREVIEW_ERROR ? null : e));
      } else if (r.reason === 'error') {
        setPreviewFailed(true);
        setError(PREVIEW_ERROR);
      } else {
        apply(r);
      }
    });
    return () => {
      on = false;
    };
  }, [snap.side, snap.token, tokenKey, choices?.key, previewFailed, previewAttempt, store, apply]);

  const retryPreview = useCallback(() => {
    setPreviewFailed(false);
    setError(null);
    setPreviewAttempt((a) => a + 1);
  }, []);

  const shown = choices && choices.key === tokenKey ? choices.choices : null;

  const reveal = useCallback(() => {
    if (!snap.token || !ready) return;
    apply(store.reveal(snap.token, { source: ready.source, complete: true }));
  }, [snap.token, ready, store, apply]);

  const grade = useCallback(
    async (rating: ReviewRating) => {
      if (!snap.token || !shown) return;
      setPending(true);
      const r = await store.rate(snap.token, rating, { shown });
      if (!live.current) return;
      setPending(false);
      apply(r);
    },
    [snap.token, shown, store, apply],
  );

  const exit = useCallback(() => {
    store.exit();
    onExit();
  }, [store, onExit]);

  const undo = useCallback(() => {
    setMore(false);
    apply(store.undo({ version: snap.version }));
  }, [store, snap.version, apply]);

  const setAside = useCallback(
    (kind: 'bury' | 'pause') => {
      setMore(false);
      if (!snap.token) return;
      apply(kind === 'bury' ? store.bury(snap.token) : store.pause(snap.token));
    },
    [store, snap.token, apply],
  );

  const header = (
    <View>
      <ReviewHeader
        title="Memory review"
        onClose={exit}
        closeLabel="Exit review"
        right={
          <View style={styles.headerActions}>
            <IconButton accessibilityLabel="Undo last action" onPress={undo} disabled={!snap.undo || pending}>
              <LineIcon name="undo" color={tokens.color.reversed} />
            </IconButton>
            {current ? (
              <IconButton accessibilityLabel="More card actions" onPress={() => setMore((m) => !m)} selected={more}>
                <LineIcon name="more" color={tokens.color.reversed} />
              </IconButton>
            ) : null}
          </View>
        }
      />
      {more && current ? (
        <View style={styles.moreRow}>
          <ActionButton label="Bury until tomorrow" variant="reversed" onPress={() => setAside('bury')} disabled={pending} />
          <ActionButton label="Pause card" variant="reversed" onPress={() => setAside('pause')} disabled={pending} />
        </View>
      ) : null}
    </View>
  );

  if (!current) {
    return (
      <Page tone="review" header={header} footer={<View style={styles.footer}><ActionButton label="Back to Memory" variant="reversed" onPress={exit} /></View>} contentStyle={styles.idle}>
        <IdleState snap={snap} now={now} cardsOffer={cardsOffer} />
        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      </Page>
    );
  }

  const ref = reference(current);
  if (!ready || !inSource) {
    const failed = loaded && loaded.key === textKey && loaded.status === 'failed' ? loaded : null;
    return (
      <Page
        tone="review"
        header={header}
        footer={
          failed ? (
            <View style={styles.footer}>
              <ActionButton label="Try again" variant="reversed" onPress={() => setAttempt((a) => a + 1)} />
            </View>
          ) : null
        }
        contentStyle={styles.idle}
      >
        <Text style={styles.idleTitle} accessibilityRole="header">
          {ref}
        </Text>
        {failed ? (
          <Text style={styles.idleNote} accessibilityRole="alert">
            {`The passage couldn't load, so this card can't be shown or graded yet.${failed.message ? ` ${failed.message}` : ''}`}
          </Text>
        ) : (
          <Text style={styles.idleNote} accessibilityLiveRegion="polite">
            Loading the passage…
          </Text>
        )}
      </Page>
    );
  }

  const faces = reviewFaces(ready.text, current.presentation, current.passageId);
  const face: ReviewFace =
    snap.side === 'front'
      ? { side: 'front', prompt: faces.prompt }
      : {
          side: 'back',
          answer: faces.answer,
          waits: Object.fromEntries(REVIEW_RATINGS.map((r) => [r, shown ? shown[r].label : '…'])) as Record<ReviewRating, string>,
        };

  return (
    <ReviewCard
      reference={ref}
      face={face}
      credit={ready.note ? `${ready.credit}. ${ready.note}` : ready.credit}
      onReveal={reveal}
      onGrade={(r) => void grade(r)}
      onRetryPreview={previewFailed ? retryPreview : undefined}
      pending={pending || (snap.side === 'back' && !shown && !previewFailed)}
      error={error}
      counts={{ new: snap.counts.new, learning: snap.counts.learning, review: snap.counts.review, active: current.kind }}
      header={header}
    />
  );
}

/** Nothing ready: first use, a learning break, caught up, or everything paused. */
function IdleState({ snap, now, cardsOffer }: { snap: ReviewSnapshot; now: number; cardsOffer?: Omit<CardsOfferProps, 'noteStyle'> }) {
  let title: string;
  let note: string;
  let learningBreak = false;
  if (snap.status === 'empty') {
    title = 'Your first card';
    note = 'Choose a verse in Read, or add a passage in Memory.';
  } else if (snap.status === 'waiting' && snap.waitingUntil !== null) {
    title = 'Learning break';
    note = `The next card returns in ${intervalLabel(snap.waitingUntil - now)}.`;
    learningBreak = true;
  } else if (snap.status === 'paused') {
    title = 'Caught up';
    note = 'All your cards are paused.';
  } else {
    title = 'Caught up';
    note =
      snap.nextWake !== null && snap.nextWake > now
        ? `Your next review is in ${intervalLabel(snap.nextWake - now)}.`
        : 'Nothing else is due today.';
  }
  return (
    <>
      <Text style={styles.idleTitle} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.idleNote} accessibilityLiveRegion="polite">
        {note}
      </Text>
      {learningBreak && cardsOffer ? <CardsOffer {...cardsOffer} noteStyle={styles.idleNote} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  moreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space[2],
    paddingHorizontal: tokens.space[4],
    paddingBottom: tokens.space[2],
  },
  idle: { justifyContent: 'center', gap: tokens.space[3], paddingVertical: tokens.space[6] },
  idleTitle: {
    fontFamily: tokens.font.scripture,
    fontStyle: 'italic',
    fontSize: 28,
    lineHeight: 34,
    color: tokens.color.foil,
  },
  idleNote: { fontFamily: tokens.font.display, fontSize: 16, lineHeight: 23, color: tokens.color.reversed },
  error: { fontFamily: tokens.font.display, fontWeight: '600', fontSize: 14, color: tokens.color.reversed },
  footer: { paddingHorizontal: tokens.space[4], paddingTop: tokens.space[2], paddingBottom: tokens.space[4] },
  doneActions: { gap: tokens.space[2] },
});

/**
 * interface-audit S09, story 10: one card reviewed early, by the reader's
 * explicit choice (the consequence was shown before this opens). Every store
 * call carries the early intent; the due queue keeps its order and its
 * current card. Turning the card over writes nothing; the rating commits
 * through the same atomic path and can be undone.
 */
export function EarlyReview({
  store,
  text,
  cardId,
  onDone,
}: {
  store: ReviewStore;
  text: TextProvider;
  cardId: number;
  onDone: () => void;
}) {
  const [target] = useState(() => store.peekEarly(cardId));
  const [side, setSide] = useState<'front' | 'back' | 'done'>('front');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [shown, setShown] = useState<ReviewChoices | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ label: string; receipt: EarlyReceipt | null; undone: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const live = useRef(true);
  const generation = useRef(0);
  // As in ReviewSession: a provider switch reloads, and a late answer is dropped.
  const textId = useMemo(() => ++textIds, [text]);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const key = target ? `${target.token.cardId}:${target.token.revision}:${textId}:${attempt}` : null;
  useEffect(() => {
    if (!target || !key) return;
    const c = target.current;
    const gen = ++generation.current;
    setLoaded({ key, status: 'loading' });
    // A new translation turns the card back to its question before grading.
    setSide((s) => (s === 'back' ? 'front' : s));
    setShown(null);
    resolveRange(text, c.book, c.chapter, c.verseStart, c.verseEnd).then(
      (r) => {
        if (!live.current || gen !== generation.current) return;
        const ok = r.status === 'ok' ? r : r.offer;
        if (!ok) {
          setLoaded({ key, status: 'failed', message: r.status === 'ok' ? '' : r.message });
          return;
        }
        const source = ok.chapter.source;
        setLoaded({
          key,
          status: 'ok',
          text: ok.verses.map((v) => v.text).join(' '),
          source,
          credit: ok.chapter.attribution ?? CREDIT[source] ?? source,
          note: r.status === 'ok' ? null : `Shown in the ${CREDIT[source] ?? source}: ${r.message}`,
        });
      },
      (e: unknown) => {
        if (!live.current || gen !== generation.current) return;
        setLoaded({ key, status: 'failed', message: e instanceof Error ? e.message : String(e) });
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    setPreviewFailed(false);
  }, [key, side]);

  useEffect(() => {
    if (side !== 'back' || !target || shown || previewFailed) return;
    let on = true;
    void store.preview(target.token, { early: true }).then((r) => {
      if (!on || !live.current) return;
      if (r.ok) {
        setPreviewFailed(false);
        setShown(r.choices);
        setError((e) => (e === PREVIEW_ERROR ? null : e));
      } else if (r.reason === 'error') {
        setPreviewFailed(true);
        setError(PREVIEW_ERROR);
      } else {
        setError("This card changed. Go back and open it again.");
      }
    });
    return () => {
      on = false;
    };
  }, [side, target, shown, previewFailed, previewAttempt, store]);

  const retryPreview = useCallback(() => {
    setPreviewFailed(false);
    setError(null);
    setPreviewAttempt((a) => a + 1);
  }, []);

  const ready = loaded && loaded.key === key && loaded.status === 'ok' ? loaded : null;

  const reveal = useCallback(() => {
    if (!target || !ready) return;
    const r = store.reveal(target.token, { source: ready.source, complete: true }, { early: true });
    if (r.ok) setSide('back');
    else setError(refusalText(r) ?? 'This card changed. Go back and open it again.');
  }, [target, ready, store]);

  const grade = useCallback(
    async (rating: ReviewRating) => {
      if (!target || !shown) return;
      setPending(true);
      const r = await store.rate(target.token, rating, { early: true, shown });
      if (!live.current) return;
      setPending(false);
      if (r.ok) {
        setSaved({ label: shown[rating].label, receipt: r.early ?? null, undone: false });
        setSide('done');
      } else {
        if (r.reason === 'changed' && r.choices) setShown(r.choices);
        setError(refusalText(r) ?? 'This card changed. Go back and open it again.');
      }
    },
    [target, shown, store],
  );

  const header = <ReviewHeader title="Early review" onClose={onDone} closeLabel="Back to Memory" />;
  const idle = (title: string, note: string, footer: ReactNode = null) => (
    <Page
      tone="review"
      header={header}
      footer={<View style={styles.footer}>{footer ?? <ActionButton label="Back to Memory" variant="reversed" onPress={onDone} />}</View>}
      contentStyle={styles.idle}
    >
      <Text style={styles.idleTitle} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.idleNote} accessibilityLiveRegion="polite">
        {note}
      </Text>
    </Page>
  );

  if (!target) return idle('Not available early', 'This card is due now, paused, buried or gone. Due cards are reviewed in the queue.');
  const ref = reference(target.current);
  if (side === 'done' && saved) {
    return idle(
      saved.undone ? 'Taken back' : 'Saved',
      saved.undone ? 'The early review was undone. The card keeps its earlier schedule.' : `Reviewed early. Next review in ${saved.label}.`,
      <View style={styles.doneActions}>
        {!saved.undone && saved.receipt ? (
          <ActionButton
            label="Undo"
            variant="reversed"
            onPress={() => {
              if (!saved.receipt) return;
              // Only this early review: the queue's own Undo is left alone.
              const u = store.undoEarly(saved.receipt);
              if (u.ok) setSaved({ ...saved, undone: true });
              else setError("That couldn't be undone.");
            }}
          />
        ) : null}
        <ActionButton label="Back to Memory" variant="reversed" onPress={onDone} />
      </View>,
    );
  }
  if (!ready) {
    const failed = loaded && loaded.key === key && loaded.status === 'failed' ? loaded : null;
    return failed
      ? idle(ref, `The passage couldn't load, so this card can't be reviewed yet.${failed.message ? ` ${failed.message}` : ''}`, (
          <ActionButton label="Try again" variant="reversed" onPress={() => setAttempt((a) => a + 1)} />
        ))
      : idle(ref, 'Loading the passage…');
  }
  const faces = reviewFaces(ready.text, target.current.presentation, target.current.passageId);
  const face: ReviewFace =
    side === 'front'
      ? { side: 'front', prompt: faces.prompt }
      : {
          side: 'back',
          answer: faces.answer,
          waits: Object.fromEntries(REVIEW_RATINGS.map((r) => [r, shown ? shown[r].label : '…'])) as Record<ReviewRating, string>,
        };
  return (
    <ReviewCard
      reference={ref}
      face={face}
      credit={ready.note ? `${ready.credit}. ${ready.note}` : ready.credit}
      onReveal={reveal}
      onGrade={(r) => void grade(r)}
      onRetryPreview={previewFailed ? retryPreview : undefined}
      pending={pending || (side === 'back' && !shown && !previewFailed)}
      error={error}
      header={header}
    />
  );
}

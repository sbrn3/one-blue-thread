import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { installGlobalErrorHandler, logError, logErrorOncePerLaunch, registerErrorDb } from './src/errors';
import { ErrorBoundary } from './src/errors/ErrorBoundary';
import { RECONCILE_STEPS, reconcile } from './src/log/reconcile';
import { BUILD_SHA } from './src/log/buildSha';
import { meta } from './src/log/log';
import { logicalToday } from './src/log/time';
import { moveLaterToBookmarks } from './src/memory/laterMove';
import { OnboardingFlow } from './src/onboarding';
import { createServices, openDb, type ReviewsStatus } from './src/services';
import { useHeadnoteEpoch } from './src/state/headnoteEpoch';
import { useMemoryEpoch } from './src/state/memoryEpoch';
import { createDayWatch, scheduleDayChecks } from './src/state/navigation';
import { mark } from './src/startup/timing';
import { EditionRoot } from './src/ui/EditionRoot';
import { tokens } from './src/ui/tokens';

// Once, at module load — before any db exists, so it's armed for
// whatever happens during openDb() itself.
installGlobalErrorHandler();
mark('modulesLoaded');

export default function App() {
  // No font loading here: the faces are built into the app by the expo-font
  // config plugin (app.json), one static file per weight and style, and
  // registered natively before the first render. Nothing to wait for, and
  // fontWeight / fontStyle pick the right file (test/fonts.test.ts).
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: tokens.color.paper }}>
      {/* First, so a screen's own status bar (EditionRoot's, over the review) wins. */}
      <StatusBar style="dark" />
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        {/* Mounted outside AppRuntime so it also catches openDb()/createServices()
            throwing synchronously during AppRuntime's own render, not just
            failures deeper in the tree (docs/plans/app-quality-foundations). */}
        <ErrorBoundary>
          <AppRuntime />
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppRuntime() {
  const db = useMemo(() => {
    mark('openDb');
    const opened = openDb();
    mark('dbOpen');
    return opened;
  }, []);
  useEffect(() => registerErrorDb(db), [db]);

  const [onboarded, setOnboarded] = useState(() => meta.get(db, 'onboarded') === '1');
  // Rebuilt whenever onboarding completes (so the text provider picks up what
  // onboarding just wrote to meta) and whenever the knot switches translation.
  // Flow's session-load effect keys on `text`'s identity, so a new services
  // object is enough to reload today's portion in the new translation.
  const [serviceEpoch, setServiceEpoch] = useState(0);
  const services = useMemo(() => {
    const created = createServices(db);
    mark('servicesReady');
    return created;
  }, [db, onboarded, serviceEpoch]);
  const handleTranslationChanged = useCallback(() => setServiceEpoch((e) => e + 1), []);

  // The boot effect below must fire once per real launch / onboarding-complete
  // transition — never on a translation switch, which also yields a new
  // `services`. Reading it through a ref keeps the effect off `services`, so a
  // switch does not re-run reconcile() or write a spurious app_open row to the
  // append-only event log.
  const servicesRef = useRef(services);
  useEffect(() => {
    servicesRef.current = services;
  }, [services]);

  // interface-audit S09: every committed review reaches Memory's surfaces once.
  useEffect(() => useMemoryEpoch.getState().bindReviewStore(services.reviews), [services]);

  // memory-reminders S01: one trigger for card changes. Review commits, Memory
  // edits, passages added from Read and the 4 AM change all bump the memory
  // epoch; with each, and at every foreground, the notifier re-plans the short
  // wait (and the daily reminder). Watched by subscription, not a selector, so
  // a rating does not re-render the whole app. A failure is logged, never thrown.
  useEffect(() => {
    if (!onboarded) return;
    const syncNotifications = () => {
      servicesRef.current.notifier.sync().catch((e: unknown) => logErrorOncePerLaunch(db, 'notification sync failed', e));
    };
    syncNotifications();
    const unsubscribe = useMemoryEpoch.subscribe((s, prev) => {
      if (s.epoch !== prev.epoch) syncNotifications();
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncNotifications();
    });
    return () => {
      unsubscribe();
      sub.remove();
    };
  }, [onboarded, db]);

  // Activation runs once, after tidyMarks, and never holds Read: until it is
  // ready Memory shows that it is getting ready, and on failure a scoped retry.
  const [reviewsStatus, setReviewsStatus] = useState<ReviewsStatus>(() =>
    services.reviewsActive() ? { kind: 'ready' } : { kind: 'pending' },
  );
  const activateReviews = useCallback(() => {
    const current = servicesRef.current;
    setReviewsStatus((s) => (s.kind === 'ready' ? s : { kind: 'pending' }));
    current.activateReviews().then(
      (r) => {
        if (r.ok) {
          setReviewsStatus({ kind: 'ready' });
          current.reviews.announce();
          return;
        }
        logError(db, `review activation failed: ${r.message}`);
        setReviewsStatus({ kind: 'failed', reason: r.reason, message: r.message });
      },
      (e: unknown) => {
        const message = e instanceof Error ? e.message : String(e);
        logError(db, `review activation failed: ${message}`);
        setReviewsStatus({ kind: 'failed', reason: 'failed', message });
      },
    );
  }, [db]);
  const reviewsGate = useMemo(() => ({ status: reviewsStatus, retry: activateReviews }), [reviewsStatus, activateReviews]);
  // A failure may be passing (storage busy, a passphrase set meanwhile):
  // try again each time the app comes back to the foreground, as well as on tap.
  useEffect(() => {
    if (!onboarded || reviewsStatus.kind !== 'failed') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') activateReviews();
    });
    return () => sub.remove();
  }, [onboarded, reviewsStatus.kind, activateReviews]);

  useEffect(() => {
    if (!onboarded) return;
    const services = servicesRef.current;
    // §13.4 — everything the app "does at 4 AM" happens here instead,
    // lazily, on foreground. Runs before app_open is logged so the
    // reconciled state reflects days up to (not including) today.
    mark('bootWork');
    reconcile({ db, log: services.log }, RECONCILE_STEPS);
    // fix/marked-list — drop repeated marks (the July re-tap bug) and marks of
    // passages already being learned. Idempotent; cheap on every launch.
    services.memory.tidyMarks();
    // save-merge S01 — Later verses become bookmarks. Every launch, idempotent,
    // one transaction: a failure rolls back and retries next launch.
    try {
      const { moved, invalid, carded } = moveLaterToBookmarks(db);
      if (invalid + carded > 0) {
        logError(db, `later move kept ${invalid} invalid rows and ${carded} rows a review card points at`);
      }
      // Read's tint and the Library re-read the new bookmarks whatever the
      // order of boot and the session load.
      if (moved > 0) {
        useHeadnoteEpoch.getState().bump();
        useMemoryEpoch.getState().bump();
      }
    } catch (e) {
      logError(db, `later move failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    // interface-audit S09: hand scheduling to the review store (snapshot
    // first). Not awaited: Read never waits on it.
    activateReviews();

    // §19 — marks deploy boundaries on the phase chart / amendment log.
    // Never fires on the very first-ever open (nothing to compare against).
    const lastSeenBuild = meta.get(db, 'last_seen_build_sha');
    if (lastSeenBuild !== null && lastSeenBuild !== BUILD_SHA) {
      services.log.write({ type: 'build_changed' });
    }
    meta.set(db, 'last_seen_build_sha', BUILD_SHA);

    services.log.write({ type: 'app_open' });
    mark('bootWorkDone');

    // §19 "Weekly (auto): encrypted export. Silent unless it fails" —
    // fire-and-forget, never blocks app open.
    void services.backup.snapshotIfDue().catch((e: unknown) => {
      logError(db, `weekly recovery snapshot failed: ${e instanceof Error ? e.message : String(e)}`);
    });
  }, [onboarded, db, activateReviews]); // NOT `services` — see servicesRef above

  // interface-audit S10 — the logical day the screens show. At foreground and
  // at a live 4 AM transition, a changed day runs the existing reconcile once
  // (however many triggers race), then the screens reload for it.
  // No app_open, backup or notification work here: those belong to a real boot
  // (above) and to the session reload. A tab switch reaches none of this.
  const [day, setDay] = useState(() => logicalToday());
  useEffect(() => {
    if (!onboarded) return;
    const dayWatch = createDayWatch(logicalToday(), (day) => {
      try {
        reconcile({ db, log: servicesRef.current.log }, RECONCILE_STEPS, day);
      } catch (e) {
        // Logged, never thrown from a timer: the new day's reading still loads.
        logError(db, `day change work failed: ${e instanceof Error ? e.message : String(e)}`);
      }
      useMemoryEpoch.getState().bump(); // Memory and its badge re-read the queue for the new day
      setDay(day);
    });
    setDay(dayWatch.day);
    // S14 item 4: looked at just past each 4 AM boundary (and at least every
    // minute), so a stale verse offer closes with the day, not a minute late.
    const checks = scheduleDayChecks(() => dayWatch.check());
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') dayWatch.check();
      if (state === 'active') checks.rearm(); // a timer may have slept in the background
    });
    return () => {
      sub.remove();
      checks.stop();
    };
  }, [onboarded, db]);

  return onboarded ? (
    <EditionRoot services={services} reviews={reviewsGate} day={day} onTranslationChanged={handleTranslationChanged} />
  ) : (
    <OnboardingFlow services={services} onDone={() => setOnboarded(true)} />
  );
}

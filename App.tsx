import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { installGlobalErrorHandler, logError, registerErrorDb } from './src/errors';
import { ErrorBoundary } from './src/errors/ErrorBoundary';
import { maybeGenerateReports } from './src/lab/analysis/report';
import { reconcile } from './src/lab/reconcile';
import { RECONCILE_STEPS } from './src/lab/steps';
import { BUILD_SHA } from './src/log/buildSha';
import { meta } from './src/log/log';
import { logicalToday } from './src/log/time';
import { OnboardingFlow } from './src/onboarding';
import { createServices, openDb, type ReviewsStatus } from './src/services';
import { useMemoryEpoch } from './src/state/memoryEpoch';
import { createDayWatch } from './src/state/navigation';
import { mark } from './src/startup/timing';
import { EditionRoot } from './src/ui/EditionRoot';
import { tokens } from './src/ui/tokens';

// Once, at module load — before any db exists, so it's armed for
// whatever happens during openDb() itself.
installGlobalErrorHandler();
mark('modulesLoaded');

// docs/plans/interface-audit S04: a synthetic harness for the edition's
// screens, in place of the app, for development only. Off unless Metro starts
// with EXPO_PUBLIC_EDITION_PROOF=1; release builds fold this to false and never
// evaluate the harness module. Removed in S17.
const EDITION_PROOF = __DEV__ && process.env.EXPO_PUBLIC_EDITION_PROOF === '1';

export default function App() {
  // Bundled, so this resolves in milliseconds — but it is deliberately NOT a
  // render gate. Blocking the tree on an async load is how the launch screen
  // froze once already; a few frames in the system fallback is the cheaper
  // failure. tokens.font.* names must match these keys exactly.
  useFonts({
    'Schibsted Grotesk': require('./assets/fonts/SchibstedGrotesk.ttf'),
    Newsreader: require('./assets/fonts/Newsreader.ttf'),
    'JetBrains Mono': require('./assets/fonts/JetBrainsMono.ttf'),
    'SchibstedGrotesk-Italic': require('./assets/fonts/SchibstedGrotesk-Italic.ttf'),
    'Newsreader-Italic': require('./assets/fonts/Newsreader-Italic.ttf'),
  });

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: tokens.color.paper }}>
      {/* First, so a screen's own status bar (EditionRoot's, over the review) wins. */}
      <StatusBar style="dark" />
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        {/* Mounted outside AppRuntime so it also catches openDb()/createServices()
            throwing synchronously during AppRuntime's own render, not just
            failures deeper in the tree (docs/plans/app-quality-foundations). */}
        <ErrorBoundary>
          {EDITION_PROOF ? <EditionProofRoot /> : <AppRuntime />}
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Required only inside the flagged branch, so the harness is never loaded otherwise. */
function EditionProofRoot() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { EditionProof } = require('./src/dev/EditionProof') as typeof import('./src/dev/EditionProof');
  return <EditionProof />;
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
    maybeGenerateReports(db);
    // fix/marked-list — drop repeated marks (the July re-tap bug) and marks of
    // passages already being learned. Idempotent; cheap on every launch.
    services.memory.tidyMarks();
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
  // at a live 4 AM transition, a changed day runs the existing reconcile and
  // reports once (however many triggers race), then the screens reload for it.
  // No app_open, backup or notification work here: those belong to a real boot
  // (above) and to the session reload. A tab switch reaches none of this.
  const [day, setDay] = useState(() => logicalToday());
  useEffect(() => {
    if (!onboarded) return;
    const dayWatch = createDayWatch(logicalToday(), (day) => {
      try {
        reconcile({ db, log: servicesRef.current.log }, RECONCILE_STEPS, day);
        maybeGenerateReports(db);
      } catch (e) {
        // Logged, never thrown from a timer: the new day's reading still loads.
        logError(db, `day change work failed: ${e instanceof Error ? e.message : String(e)}`);
      }
      useMemoryEpoch.getState().bump(); // Memory and its badge re-read the queue for the new day
      setDay(day);
    });
    setDay(dayWatch.day);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') dayWatch.check();
    });
    const timer = setInterval(() => dayWatch.check(), 60_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [onboarded, db]);

  return onboarded ? (
    <EditionRoot services={services} reviews={reviewsGate} day={day} onTranslationChanged={handleTranslationChanged} />
  ) : (
    <OnboardingFlow services={services} onDone={() => setOnboarded(true)} />
  );
}

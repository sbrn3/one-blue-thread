import * as ExpoNotifications from 'expo-notifications';
import { Backup } from '../backup';
import { expoCrypto } from '../backup/expoAdapter';
import { nativeBackupIo } from '../backup/nativeIo';
import { logErrorOncePerLaunch } from '../errors';
import { BUILD_SHA } from '../log/buildSha';
import type { SqlDb } from '../log/db';
import { runOncePerHandle } from '../log/dbHandle';
import { openAppDb } from '../log/expoDb';
import { Log, meta } from '../log/log';
import { migrate } from '../log/schema';
import { logicalToday } from '../log/time';
import { reviewsInitialised } from '../memory/importLegacy';
import { activateReviews, Memory, type ActivationFailure, type ActivationResult } from '../memory/memory';
import type { ReviewClock } from '../memory/queue';
import { liveCards, ReviewStore } from '../memory/reviewStore';
import { getScheduler } from '../memory/scheduler';
import { Notifier } from '../notify';
import { ReminderService } from '../reminder';
import {
  API_BIBLE_CACHE_MAX_AGE_MS,
  chainWithBundledWeb,
  countCachedForWindow,
  createPrimaryLicensedProvider,
  DEFAULT_BIBLE_PROXY_URL,
  prefetchLookahead,
  type ChapterTarget,
  type LookaheadOptions,
  type LookaheadResult,
  type TextProvider,
} from '../text';
import { createStudyProvider, type StudyProvider } from '../study';
import { migrateLegacyProviderKey, TranslationService } from '../text/translationService';

export interface LookaheadService {
  translation: 'NIV' | 'NLT' | 'ESV';
  countCached: (targets: ChapterTarget[]) => { cached: number; total: number; missing: ChapterTarget[] };
  prefetch: (opts: LookaheadOptions) => Promise<LookaheadResult>;
}

export interface Services {
  db: SqlDb;
  log: Log;
  text: TextProvider;
  /** Non-null when a licensed provider (key or built-in proxy) is active; used by Settings & Read. */
  lookahead: LookaheadService | null;
  translation: TranslationService;
  study: StudyProvider;
  memory: Memory;
  /** The one writer of review cards. Its scheduler loads lazily, at the first preview or rating. */
  reviews: ReviewStore;
  /** True once this device's reviews are activated (the review store owns scheduling). */
  reviewsActive: () => boolean;
  /**
   * Activates reviews once per device: the pre-edition snapshot first, then
   * the legacy import and its marker in one transaction. Never blocks Read;
   * an activated store returns at once and is never imported again.
   */
  activateReviews: () => Promise<ActivationResult>;
  notifier: Notifier;
  reminder: ReminderService;
  backup: Backup;
}

/** Opens the one SQLite connection the app uses for its whole lifetime, migrated to latest. */
export function openDb(): SqlDb {
  const db = openAppDb();
  runOncePerHandle(db, migrate);
  return db;
}

/**
 * The rest of the app-lifetime instances, built from an already-open
 * db. Split from openDb() because the text provider depends on
 * meta['text_provider'] and the per-provider keys — written by onboarding or the knot
 * — so this can't run until onboarding has had a chance to set them
 * (App.tsx calls this only once onboarding is confirmed complete).
 */
export function createServices(db: SqlDb): Services {
  const log = new Log({ db, buildSha: BUILD_SHA });
  migrateLegacyProviderKey(db); // carries an existing install's key forward, once
  const translation = new TranslationService(db, log);
  const activeProvider = translation.current();
  const primaryLicensed = createPrimaryLicensedProvider({
    db,
    provider: activeProvider,
    apiKey: activeProvider ? translation.keyFor(activeProvider) : null,
    proxyBaseUrl: DEFAULT_BIBLE_PROXY_URL,
  });
  const text = chainWithBundledWeb(primaryLicensed);
  const lookahead: LookaheadService | null = primaryLicensed
    ? {
        translation: primaryLicensed.id,
        countCached: (targets) =>
          countCachedForWindow(db, primaryLicensed.id, targets, { maxAgeMs: API_BIBLE_CACHE_MAX_AGE_MS }),
        prefetch: (opts) =>
          prefetchLookahead({ db, provider: primaryLicensed.provider, translation: primaryLicensed.id }, opts),
      }
    : null;
  const study = createStudyProvider();
  const memory = new Memory(db, log);
  const reminder = new ReminderService(db);
  // memory-reminders S01: the short wait reads the live cards; before Memory is activated, none.
  const notifier = new Notifier(db, ExpoNotifications, reminder, Date.now, () =>
    reviewsInitialised(db) ? liveCards(db) : [],
  );
  reminder.subscribe(() => {
    notifier.sync().catch((e: unknown) => logErrorOncePerLaunch(db, 'notification sync failed', e));
  });
  const backup = new Backup(db, expoCrypto, nativeBackupIo);
  // One clock for every review action: the device's instant and zone.
  const clock = (): ReviewClock => ({ now: Date.now() });
  const reviews = new ReviewStore({ db, log, scheduler: getScheduler, clock });
  return {
    db,
    log,
    text,
    lookahead,
    translation,
    study,
    memory,
    reviews,
    reviewsActive: () => reviewsInitialised(db),
    activateReviews: () => activateReviews(db, backup, () => ({ now: Date.now(), today: logicalToday() })),
    notifier,
    reminder,
    backup,
  };
}

/**
 * Where activation stands, for Memory's surfaces. Read never waits on it:
 * 'pending' and 'failed' only hold back review, and 'failed' offers a retry.
 */
export type ReviewsStatus =
  | { kind: 'pending' }
  | { kind: 'ready' }
  | { kind: 'failed'; reason: ActivationFailure; message: string };

export interface ReviewsGate {
  status: ReviewsStatus;
  retry: () => void;
}

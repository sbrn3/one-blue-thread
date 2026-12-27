import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { BrandOrigin } from '../brand/BrandOrigin';
import { needsAttention, type SupportSummary } from '../support/diagnostics';
import { BUILD_SHA } from '../log/buildSha';
import type { SqlDb } from '../log/db';
import type { Log } from '../log/log';
import { meta } from '../log/log';
import { AWAITING_NEXT_BOOK_KEY } from '../state/session';
import { referenceLabel } from '../library/search';
import { MAX_RECALL_CAP } from '../memory/leitner';
import type { Services } from '../services';
import { useMemoryEpoch } from '../state/memoryEpoch';
import type { SettingsPage } from '../state/navigation';
import { useAppearance } from '../ui/Appearance';
import { ActionButton, ChoiceChip, IconButton, RuledRow } from '../ui/controls';
import { LineIcon, type LineIconName } from '../ui/LineIcon';
import { focusOn } from '../ui/Page';
import { useSwapSettled } from '../ui/PageSlide';
import { parseSittingLength, SITTING_LENGTH_LABELS } from '../text/sittings';
import { formatReminderHour } from '../reminder';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { SEAL_GESTURES, type SealGesture } from '../ui/sealGesture';
import { tokens, type LightChoice } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  groupLabel: { color: p.muted },
  dot: { backgroundColor: p.mark, borderColor: p.paper },
  rowIcon: p.accent,
  subhead: { color: p.ink },
  body: { color: p.muted },
  question: { color: p.ink },
  hint: { color: p.muted },
  error: { color: p.mark },
  stepper: { borderColor: p.edge },
  stepGlyph: { color: p.accent },
  dim: { color: p.rule },
  stepValue: { color: p.ink },
}));
import { latestReleaseId, RELEASES, unseenReleases, WHATS_NEW_SEEN_KEY } from '../whatsNew';
import { BackupSection } from './BackupSection';
import { DiagnosticsSection } from './DiagnosticsSection';
import { issueUrl } from './issueLink';
import { ReminderSection } from './ReminderSection';
import { ResetSection } from './ResetSection';
import { SittingLengthSection } from './SittingLengthSection';
import { TranslationSection, translationName } from './TranslationSection';
import { WhatsNewHistory } from './WhatsNewHistory';

/** seal-flow S01 recheck: how long after the settled Back focus it is said once more. */
export const BACK_FOCUS_REASSERT_MS = 500;

/** Each page's title, as its header and its index row say it. */
export const SETTINGS_TITLE: Record<SettingsPage, string> = {
  reminder: 'Reminder',
  translation: 'Bible translation',
  length: 'Sitting length',
  sealGesture: 'Seal gesture',
  memory: 'Suggested batch size',
  backup: 'Safekeeping',
  reset: 'Erase and start over',
  updates: "What's new",
  sources: 'Sources and licences',
  origin: 'Origin story',
  support: 'Support',
};

/**
 * Each row's leading line icon (edition-fidelity-complete S01), from the mockup's
 * `preferences` rows where it has one (appearance `sliders`, light `sky`,
 * translation `read`, sources `info`, reset `reset`) and the nearest glyph of
 * its set for the rest.
 */
export const SETTINGS_ICON: Record<SettingsPage, LineIconName> = {
  reminder: 'time',
  translation: 'read',
  length: 'range',
  sealGesture: 'check',
  memory: 'memory',
  backup: 'save',
  reset: 'reset',
  updates: 'calendar',
  sources: 'info',
  origin: 'library',
  support: 'phone',
};

/** The Reading light row's icon follows the light, as the mockup's `'sky' + light()`. */
export const LIGHT_ICON: Record<LightChoice, LineIconName> = {
  auto: 'skyAuto',
  dawn: 'skyDawn',
  day: 'skyDay',
  dusk: 'skyDusk',
  night: 'skyNight',
};

interface SettingsIndexProps {
  services: Services;
  db: SqlDb;
  supportSummary: SupportSummary | null;
  /** `settings:<page>` after Back from that page: its row takes focus again. */
  focus: string | null;
  go: (page: SettingsPage) => void;
  /** The reader's appearance sheets (src/ui/Appearance.tsx), opened once the gear has closed. */
  onAppearance: () => void;
  onLight: () => void;
  light: LightChoice;
  lightLabel: string;
  /** seal-flow S01: Hold or Two taps, passed in (as lightLabel) so the memoised index reads no context. */
  sealGestureLabel: string;
  /** change-book S02: closes Settings and opens the Library's shelf. */
  onChangeBook: () => void;
}

/**
 * interface-audit S15 (mockup `preferences`): Settings is a short grouped index,
 * each row opening one page. The order is the same every time: nothing is
 * promoted or opened for the reader. Only Support carries attention, and
 * backup state never does (the owner does not treat backup as a priority).
 * History, memory and study live in their own destinations, not here.
 */
export function SettingsIndex({ services, db, supportSummary, focus, go, onAppearance, onLight, light, lightLabel, sealGestureLabel, onChangeBook }: SettingsIndexProps) {
  const rows = useRef<Partial<Record<SettingsPage, View | null>>>({});
  // seal-flow S01 fix (device item 9): Back from a page returns focus to its row
  // once the page swap has settled, so the slide and its leaving image cannot
  // take it to the header, the title or a group label afterwards.
  const settled = useSwapSettled();
  const focusNow = useRef(focus);
  focusNow.current = focus;
  useEffect(() => {
    if (!settled || !focus?.startsWith('settings:')) return;
    const page = focus.slice('settings:'.length) as SettingsPage;
    focusOn({ current: rows.current[page] ?? null });
    // TalkBack's own window-change focus can land on header Back after ours:
    // say it once more, only while the window is still open on this index with
    // the same row to return to. Unmount (a page opened), a close (focus null)
    // or a new route clears it.
    const again = setTimeout(() => {
      if (focusNow.current !== focus) return;
      focusOn({ current: rows.current[page] ?? null });
    }, BACK_FOCUS_REASSERT_MS);
    return () => clearTimeout(again);
  }, [focus, settled]);
  const row = (page: SettingsPage) => (node: View | null) => {
    rows.current[page] = node;
  };
  const unread = unseenReleases(RELEASES, meta.get(db, WHATS_NEW_SEEN_KEY)).length;
  const supportAttention = supportSummary ? needsAttention(supportSummary) : false;
  const reminderHour = services.reminder.hour();
  // memory-reminders S04: with no hour, the short-wait switch alone is "Cards only".
  const reminderOn = reminderHour !== null || services.reminder.cards();
  const reminderDetail = !reminderOn
    ? 'Off'
    : services.reminder.paused()
      ? 'Paused'
      : reminderHour === null
        ? 'Cards only'
        : formatReminderHour(reminderHour);
  // change-book S02 (mockup frame 4): where the reader is, e.g. "James 4"; no detail before a first reading.
  // end-of-book S01: a finished book waiting for the next one is nobody's place.
  const currentBook = meta.get(db, AWAITING_NEXT_BOOK_KEY) === meta.get(db, 'current_book') ? null : meta.get(db, 'current_book');
  const currentChapter = Number(meta.get(db, 'current_chapter'));
  const place = currentBook
    ? referenceLabel({ book: currentBook, chapter: Number.isInteger(currentChapter) && currentChapter > 0 ? currentChapter : null })
    : undefined;

  return (
    <>
      <Group label="Reading">
        <RuledRow title="Change book" detail={place} icon="read" onPress={onChangeBook} />
        <RuledRow title="Reading appearance" detail="Text size, artwork and motion" icon="sliders" onPress={onAppearance} />
        <RuledRow title="Reading light" detail={lightLabel} icon={LIGHT_ICON[light]} onPress={onLight} />
        <Row page="translation" detail={translationName(services.translation.current())} go={go} rowRef={row('translation')} />
        <Row
          page="length"
          detail={SITTING_LENGTH_LABELS[parseSittingLength(meta.get(db, 'sitting_length'))].title}
          go={go}
          rowRef={row('length')}
        />
        <Row page="sealGesture" detail={sealGestureLabel} go={go} rowRef={row('sealGesture')} />
        <Row page="reminder" detail={reminderDetail} go={go} rowRef={row('reminder')} />
      </Group>
      <Group label="Memory">
        <Row page="memory" detail={`${services.memory.suggestedBatchSize()} new at a time`} go={go} rowRef={row('memory')} />
      </Group>
      <Group label="Your data">
        <Row page="backup" detail="Recovery on this phone and backups outside it" go={go} rowRef={row('backup')} />
        <Row page="reset" tone="danger" go={go} rowRef={row('reset')} />
      </Group>
      <Group label="About">
        <Row page="updates" detail={unread > 0 ? `${unread} new` : undefined} go={go} rowRef={row('updates')} />
        <Row page="sources" go={go} rowRef={row('sources')} />
        <Row page="origin" go={go} rowRef={row('origin')} />
        <Row
          page="support"
          detail={supportAttention ? 'Needs attention' : undefined}
          attention={supportAttention}
          go={go}
          rowRef={row('support')}
        />
      </Group>
    </>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  const t = readerTone(useReaderPalette());
  return (
    <View style={styles.group}>
      <Text style={[styles.groupLabel, t?.groupLabel]} accessibilityRole="header">
        {label}
      </Text>
      {children}
    </View>
  );
}

function Row({
  page,
  detail,
  tone,
  go,
  rowRef,
  ...rest
}: {
  page: SettingsPage;
  detail?: string;
  tone?: 'danger';
  /** A restrained dot beside the title; the detail says the same in words. */
  attention?: boolean;
  go: (page: SettingsPage) => void;
  rowRef: (node: View | null) => void;
}) {
  const t = readerTone(useReaderPalette());
  return (
    <RuledRow
      ref={rowRef}
      title={SETTINGS_TITLE[page]}
      detail={detail}
      tone={tone}
      icon={
        rest.attention ? (
          // The row's own icon, with a restrained dot on its corner.
          <View style={styles.iconWithDot} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <LineIcon name={SETTINGS_ICON[page]} size={21} color={t?.rowIcon ?? tokens.color.thread} />
            <View style={[styles.dot, t?.dot]} />
          </View>
        ) : (
          SETTINGS_ICON[page]
        )
      }
      onPress={() => go(page)}
    />
  );
}

interface SettingsPageProps {
  page: SettingsPage;
  services: Services;
  db: SqlDb;
  log: Log;
  supportSummary: SupportSummary | null;
  /** After a translation switch: the app rebuilds its services and Settings returns to the row (App.tsx). */
  onTranslationChanged: () => void;
  /** Passed straight through to ResetSection — see SealZone's onScrollLock. */
  onScrollLock: (locked: boolean) => void;
  /** A page holds an unsaved draft. */
  onDirty: (dirty: boolean) => void;
  /** A restore replaced the data: the host locks every route. */
  onRestored: () => void;
}

/** One Settings page: the destination's own section, unchanged in what it does. */
export function SettingsPageBody({
  page,
  services,
  db,
  log,
  supportSummary,
  onTranslationChanged,
  onScrollLock,
  onDirty,
  onRestored,
}: SettingsPageProps) {
  const t = readerTone(useReaderPalette());
  const [seen, setSeen] = useState(() => meta.get(db, WHATS_NEW_SEEN_KEY));
  const [linkFailed, setLinkFailed] = useState(false);
  const openLink = (url: string) => {
    setLinkFailed(false);
    Linking.openURL(url).catch(() => setLinkFailed(true));
  };
  const linkFailure = linkFailed ? <Text style={[styles.error, t?.error]}>Couldn&apos;t open the browser.</Text> : null;

  switch (page) {
    case 'reminder':
      return <ReminderSection reminder={services.reminder} notifier={services.notifier} />;
    case 'translation':
      return <TranslationSection translation={services.translation} onChanged={onTranslationChanged} onDirty={onDirty} />;
    case 'length':
      // The same reload path as a translation switch, so the unread rest re-splits at once.
      return <SittingLengthSection db={db} onChanged={onTranslationChanged} />;
    case 'sealGesture':
      // Saved on choice; no translation or sitting reload.
      return <SealGestureSection />;
    case 'memory':
      return <MemoryBatchSection services={services} />;
    case 'backup':
      return <BackupSection backup={services.backup} onRestored={onRestored} />;
    case 'reset':
      return (
        <View style={styles.stack}>
          <ResetSection db={db} log={log} onScrollLock={onScrollLock} />
          {/* Dev builds only: the same hold and ring with the erase swapped for a
              no-op, so the unravel can be checked on a phone without losing data. */}
          {__DEV__ && <ResetSection db={db} log={log} onScrollLock={onScrollLock} rehearsal />}
        </View>
      );
    case 'updates':
      return (
        <WhatsNewHistory
          releases={RELEASES}
          seenId={seen}
          onAcknowledge={() => {
            const latest = latestReleaseId(RELEASES);
            if (latest === null) return;
            meta.set(db, WHATS_NEW_SEEN_KEY, latest);
            setSeen(latest);
          }}
        />
      );
    case 'sources':
      return (
        <View style={styles.stack}>
          <Text style={[styles.subhead, t?.subhead]}>The Bible text</Text>
          <Text style={[styles.body, t?.body]}>
            {services.text.attribution() ??
              'World English Bible. Public domain. It is bundled with the app, so it is always available offline.'}
          </Text>
          <Text style={[styles.subhead, t?.subhead]}>Study resources</Text>
          <Text style={[styles.body, t?.body]}>
            Adapted from the Tyndale Open Study Notes and Tyndale Open Bible Dictionary. Study Notes © 2022 and Bible
            Dictionary © 2023 by Tyndale House Publishers, available free at tyndaleopenresources.com. These adapted
            resources are under the Creative Commons Attribution-ShareAlike 4.0 licence. The original XML was converted
            for offline reading and search; maps, pictures, charts and supplemental textboxes were omitted.
          </Text>
          <ActionButton label="Open the original resources" variant="quiet" onPress={() => openLink('https://tyndaleopenresources.com/')} style={styles.start} />
          <ActionButton label="Read the CC BY-SA 4.0 licence" variant="quiet" onPress={() => openLink('https://creativecommons.org/licenses/by-sa/4.0/')} style={styles.start} />
          <Text style={[styles.subhead, t?.subhead]}>Type</Text>
          <Text style={[styles.body, t?.body]}>
            Newsreader, Schibsted Grotesk and JetBrains Mono, © their respective project authors, under the SIL Open
            Font License 1.1.
          </Text>
          {linkFailure}
        </View>
      );
    case 'origin':
      return <BrandOrigin />;
    case 'support':
      return (
        <View style={styles.stack}>
          {supportSummary && <DiagnosticsSection summary={supportSummary} />}
          <ActionButton label="Report a problem" variant="quiet" onPress={() => openLink(issueUrl(BUILD_SHA))} style={styles.start} />
          {linkFailure}
        </View>
      );
  }
}

const SEAL_GESTURE_ERROR = 'Couldn’t save the setting. Try again.';
/** Long enough for the cleared line to be committed before the message returns. */
const SEAL_GESTURE_ERROR_GAP_MS = 80;
export const SEAL_GESTURE_LABEL: Record<SealGesture, string> = { hold: 'Hold', two: 'Two taps' };
const SEAL_GESTURE_HINT: Record<SealGesture, string> = {
  hold: 'Hold until the thread reaches the end. Lift your finger early to cancel.',
  two: 'Tap once, then tap Confirm seal. You can cancel before the second tap.',
};

/**
 * seal-flow S01 (plates A02, A03, A07): Hold or Two taps, saved on choice. A
 * failed save keeps the previous choice selected, both chips operable, and says so.
 */
function SealGestureSection() {
  const t = readerTone(useReaderPalette());
  const { sealGesture, setSealGesture } = useAppearance();
  // The error line is always mounted, so its live region exists before it speaks.
  // A repeated failure clears it, then sets it a moment later, so it is said again.
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState('');
  const say = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (say.current !== null) clearTimeout(say.current);
  }, []);
  const choose = (next: SealGesture) => {
    if (say.current !== null) clearTimeout(say.current);
    say.current = null;
    setMessage('');
    if (next === sealGesture || setSealGesture(next)) {
      setFailed(false);
      return;
    }
    setFailed(true);
    say.current = setTimeout(() => {
      say.current = null;
      setMessage(SEAL_GESTURE_ERROR);
    }, SEAL_GESTURE_ERROR_GAP_MS);
  };
  return (
    <View style={styles.gestureWrap}>
      <Text style={[styles.question, t?.question]}>How would you like to seal a reading?</Text>
      <View style={styles.gestureChips} accessibilityRole="radiogroup">
        {SEAL_GESTURES.map((g) => (
          <ChoiceChip key={g} role="radio" label={SEAL_GESTURE_LABEL[g]} selected={g === sealGesture} onPress={() => choose(g)} />
        ))}
      </View>
      <View>
        {failed ? null : <Text style={[styles.hint, t?.hint]}>{SEAL_GESTURE_HINT[sealGesture]}</Text>}
        <Text style={[styles.hint, styles.hintError, t?.error, !message && styles.silent]} accessibilityLiveRegion="polite">
          {message}
        </Text>
      </View>
    </View>
  );
}

function MemoryBatchSection({ services }: { services: Services }) {
  const t = readerTone(useReaderPalette());
  const bumpMemory = useMemoryEpoch((s) => s.bump);
  const [batchSize, setBatchSize] = useState(() => services.memory.suggestedBatchSize());
  const set = (next: number) => {
    const clamped = Math.max(1, Math.min(MAX_RECALL_CAP, next));
    services.memory.setRecallCap(clamped);
    setBatchSize(clamped);
    bumpMemory();
  };
  return (
    <View style={styles.capRow}>
      <View style={styles.capCopy}>
        <Text style={[styles.subhead, t?.subhead]}>Suggested batch size</Text>
        <Text style={[styles.body, t?.body]}>
          How many new passages to start at once. Only a suggestion: due cards are never held back.
        </Text>
      </View>
      <View
        style={[styles.stepper, t?.stepper]}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Suggested batch size"
        accessibilityValue={{ min: 1, max: MAX_RECALL_CAP, now: batchSize, text: String(batchSize) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => set(batchSize + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
      >
        <IconButton
          accessibilityLabel="Decrease suggested batch size"
          style={styles.stepBtn}
          onPress={() => set(batchSize - 1)}
          disabled={batchSize <= 1}
        >
          <Text style={[styles.stepGlyph, t?.stepGlyph, batchSize <= 1 && [styles.dim, t?.dim]]}>−</Text>
        </IconButton>
        <Text style={[styles.stepValue, t?.stepValue]}>{batchSize}</Text>
        <IconButton
          accessibilityLabel="Increase suggested batch size"
          style={styles.stepBtn}
          onPress={() => set(batchSize + 1)}
          disabled={batchSize >= MAX_RECALL_CAP}
        >
          <Text style={[styles.stepGlyph, t?.stepGlyph, batchSize >= MAX_RECALL_CAP && [styles.dim, t?.dim]]}>+</Text>
        </IconButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { marginTop: tokens.space[3] },
  groupLabel: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: tokens.color.ink40,
    marginBottom: 4,
  },
  iconWithDot: { width: 21, height: 21 },
  dot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: tokens.color.paper,
    backgroundColor: tokens.color.madder,
  },
  stack: { gap: tokens.space[3] },
  subhead: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 14,
    color: tokens.color.ink,
    marginTop: tokens.space[2],
  },
  body: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    lineHeight: 21,
    color: tokens.color.ink60,
  },
  start: { alignSelf: 'flex-start' },
  gestureWrap: { gap: 12, paddingTop: tokens.space[2] },
  question: {
    fontFamily: tokens.font.display,
    fontSize: 16,
    lineHeight: 23,
    color: tokens.color.ink,
  },
  gestureChips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space[2] },
  // Wraps at any text size, as Sitting length's hint.
  hint: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    lineHeight: 18,
    color: tokens.color.ink60,
  },
  hintError: { color: tokens.color.madder },
  // Mounted but empty: no line of its own until it has something to say.
  silent: { height: 0 },
  error: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    color: tokens.color.madder,
  },
  capRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: tokens.space[2],
  },
  capCopy: { flex: 1, gap: 4 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: tokens.color.ink15,
    borderRadius: tokens.radius.input,
  },
  stepBtn: {
    minWidth: tokens.control.minTarget,
    minHeight: tokens.control.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepGlyph: {
    fontFamily: tokens.font.display,
    fontSize: 18,
    color: tokens.color.thread,
  },
  dim: {
    color: tokens.color.ink15,
  },
  stepValue: {
    minWidth: 28,
    textAlign: 'center',
    fontFamily: tokens.font.mono,
    fontSize: 14,
    color: tokens.color.ink,
  },
});

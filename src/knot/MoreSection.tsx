import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { BrandOrigin } from '../brand/BrandOrigin';
import type { Cue } from '../cue';
import type { SupportSummary } from '../lab/diagnostics';
import { needsAttention } from '../lab/diagnostics';
import { getProfile } from '../lab/profile';
import { BUILD_SHA } from '../log/buildSha';
import type { SqlDb } from '../log/db';
import type { Log } from '../log/log';
import { meta } from '../log/log';
import type { Services } from '../services';
import type { SettingsPage } from '../state/navigation';
import { ActionButton, RuledRow } from '../ui/controls';
import { focusOn } from '../ui/Page';
import { parseSittingLength, SITTING_LENGTH_LABELS } from '../text/sittings';
import { tokens } from '../ui/tokens';
import { latestReleaseId, RELEASES, unseenReleases, WHATS_NEW_SEEN_KEY } from '../whatsNew';
import { AdaptiveSection } from './AdaptiveSection';
import { BackupSection } from './BackupSection';
import { CueEditor } from './CueEditor';
import { DiagnosticsSection } from './DiagnosticsSection';
import { issueUrl } from './issueLink';
import { PartnerSection } from './PartnerSection';
import { ResetSection } from './ResetSection';
import { SealModeSection } from './SealModeSection';
import { SittingLengthSection } from './SittingLengthSection';
import { TranslationSection, translationName } from './TranslationSection';
import { WhatsNewHistory } from './WhatsNewHistory';

/** Each page's title, as its header and its index row say it. */
export const SETTINGS_TITLE: Record<SettingsPage, string> = {
  routine: 'Routine and reminder',
  translation: 'Bible translation',
  length: 'Sitting length',
  seal: 'Sealing',
  partner: 'Partner',
  adaptive: 'Adaptive reminders',
  backup: 'Safekeeping',
  reset: 'Erase and start over',
  updates: "What's new",
  sources: 'Sources and licences',
  origin: 'Origin story',
  support: 'Support',
};

interface SettingsIndexProps {
  services: Services;
  db: SqlDb;
  cue: Cue | null;
  supportSummary: SupportSummary | null;
  /** `settings:<page>` after Back from that page: its row takes focus again. */
  focus: string | null;
  go: (page: SettingsPage) => void;
  /** The reader's appearance sheets (src/ui/Appearance.tsx), opened once the gear has closed. */
  onAppearance: () => void;
  onLight: () => void;
  lightLabel: string;
}

/**
 * interface-audit S15 (mockup `preferences`): Settings is a short grouped index,
 * each row opening one page. The order is the same every time: nothing is
 * promoted or opened for the reader. Only Support carries attention, and
 * backup state never does (the owner does not treat backup as a priority).
 * History, memory and study live in their own destinations, not here.
 */
export function SettingsIndex({ services, db, cue, supportSummary, focus, go, onAppearance, onLight, lightLabel }: SettingsIndexProps) {
  const rows = useRef<Partial<Record<SettingsPage, View | null>>>({});
  useEffect(() => {
    if (!focus?.startsWith('settings:')) return;
    const page = focus.slice('settings:'.length) as SettingsPage;
    focusOn({ current: rows.current[page] ?? null });
  }, [focus]);
  const row = (page: SettingsPage) => (node: View | null) => {
    rows.current[page] = node;
  };
  const unread = unseenReleases(RELEASES, meta.get(db, WHATS_NEW_SEEN_KEY)).length;
  const supportAttention = supportSummary ? needsAttention(supportSummary) : false;

  return (
    <>
      <Group label="Reading">
        <RuledRow title="Reading appearance" detail="Text size, artwork and motion" onPress={onAppearance} />
        <RuledRow title="Reading light" detail={lightLabel} onPress={onLight} />
        <Row page="translation" detail={translationName(services.translation.current())} go={go} rowRef={row('translation')} />
        <Row
          page="length"
          detail={SITTING_LENGTH_LABELS[parseSittingLength(meta.get(db, 'sitting_length'))].title}
          go={go}
          rowRef={row('length')}
        />
      </Group>
      <Group label="Practice">
        <Row page="routine" detail={cue ? `After ${cue.anchor}` : 'Not set yet'} go={go} rowRef={row('routine')} />
        <Row page="seal" detail={getProfile(db, 'seal') === 'tap' ? 'Two taps' : 'Hold'} go={go} rowRef={row('seal')} />
        <Row page="partner" go={go} rowRef={row('partner')} />
        <Row page="adaptive" go={go} rowRef={row('adaptive')} />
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
  return (
    <View style={styles.group}>
      <Text style={styles.groupLabel} accessibilityRole="header">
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
  return (
    <RuledRow
      ref={rowRef}
      title={SETTINGS_TITLE[page]}
      detail={detail}
      tone={tone}
      icon={rest.attention ? <View style={styles.dot} accessibilityElementsHidden importantForAccessibility="no" /> : undefined}
      onPress={() => go(page)}
    />
  );
}

interface SettingsPageProps {
  page: SettingsPage;
  services: Services;
  db: SqlDb;
  log: Log;
  today: string;
  cue: Cue | null;
  onSaveCue: (cue: Cue, opts?: { firstSet?: boolean }) => void;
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
  today,
  cue,
  onSaveCue,
  supportSummary,
  onTranslationChanged,
  onScrollLock,
  onDirty,
  onRestored,
}: SettingsPageProps) {
  const [seen, setSeen] = useState(() => meta.get(db, WHATS_NEW_SEEN_KEY));
  const [linkFailed, setLinkFailed] = useState(false);
  const openLink = (url: string) => {
    setLinkFailed(false);
    Linking.openURL(url).catch(() => setLinkFailed(true));
  };
  const linkFailure = linkFailed ? <Text style={styles.error}>Couldn&apos;t open the browser.</Text> : null;

  switch (page) {
    case 'routine':
      return (
        <CueEditor
          cue={cue}
          onSave={onSaveCue}
          onDirty={onDirty}
          // Asked only once the reader has saved a reminder on; the notifier's contract is unchanged.
          onReminderOn={() => void services.notifier.permission()}
        />
      );
    case 'translation':
      return <TranslationSection translation={services.translation} onChanged={onTranslationChanged} onDirty={onDirty} />;
    case 'length':
      // The same reload path as a translation switch, so the unread rest re-splits at once.
      return <SittingLengthSection db={db} onChanged={onTranslationChanged} />;
    case 'seal':
      return <SealModeSection db={db} />;
    case 'partner':
      return <PartnerSection partner={services.partner} onDirty={onDirty} />;
    case 'adaptive':
      return <AdaptiveSection db={db} today={today} />;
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
          <Text style={styles.subhead}>The Bible text</Text>
          <Text style={styles.body}>
            {services.text.attribution() ??
              'World English Bible. Public domain. It is bundled with the app, so it is always available offline.'}
          </Text>
          <Text style={styles.subhead}>Study resources</Text>
          <Text style={styles.body}>
            Adapted from the Tyndale Open Study Notes and Tyndale Open Bible Dictionary. Study Notes © 2022 and Bible
            Dictionary © 2023 by Tyndale House Publishers, available free at tyndaleopenresources.com. These adapted
            resources are under the Creative Commons Attribution-ShareAlike 4.0 licence. The original XML was converted
            for offline reading and search; maps, pictures, charts and supplemental textboxes were omitted.
          </Text>
          <ActionButton label="Open the original resources" variant="quiet" onPress={() => openLink('https://tyndaleopenresources.com/')} style={styles.start} />
          <ActionButton label="Read the CC BY-SA 4.0 licence" variant="quiet" onPress={() => openLink('https://creativecommons.org/licenses/by-sa/4.0/')} style={styles.start} />
          <Text style={styles.subhead}>Type</Text>
          <Text style={styles.body}>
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
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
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
  error: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    color: tokens.color.madder,
  },
});

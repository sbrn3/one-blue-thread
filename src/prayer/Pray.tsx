import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SqlDb } from '../log/db';
import type { Frame } from '../state/navigation';
import { ActionButton, IconButton, RuledRow } from '../ui/controls';
import { FeedbackState } from '../ui/FeedbackState';
import { LineIcon } from '../ui/LineIcon';
import { Ornament } from '../ui/Ornament';
import { focusOn, Page, PageHeader } from '../ui/Page';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';
import { PrayerForm } from './PrayerForm';
import { currentPoints, pastPoints, todayPoints } from './store';
import { describe, shortDay, type PrayerPoint } from './timing';

const readerTone = byPalette((p) => ({
  layer: { backgroundColor: p.paper },
  pageTitle: { color: p.ink },
  icon: p.ink,
  attentionDot: { backgroundColor: p.mark },
  day: { color: p.muted },
  pointRow: { borderBottomColor: p.rule },
  point: { color: p.ink },
  pointWhen: { color: p.muted },
  quiet: { color: p.muted },
}));

// prayer-list S03 — the Pray tab (Read · Memory · Pray · Library). Its pages
// are frames in Pray's own stack (src/state/navigation.ts), stacked like the
// Library's: frames below the top stay mounted and hidden from screen readers.
// The root lists today's points, read-only, then the way to all of them, to
// the Past, and to a new one. Every read is fresh on the day, the stack depth
// and a save; nothing here quotes a point's text in an error.

export interface PrayProps {
  db: SqlDb;
  /** The logical day (4 AM boundary). */
  day: string;
  /** Pray's stack, root first. */
  stack: readonly Frame[];
  /** Pray is the tab on screen. */
  active: boolean;
  /** Where the routes asked screen-reader focus to go. Pray owns every key but 'heading'. */
  focus: string | null;
  onPush: (frame: Frame) => void;
  onReplace: (frame: Frame) => void;
  onBack: () => void;
  onAnchor: (anchor: string) => void;
  /** The form holds a draft a route change would lose (S04 PrayerForm). */
  setDirty: (dirty: boolean) => void;
  /** A dirty exit is waiting on Keep editing or Discard. */
  confirming: boolean;
  stay: () => void;
  discard: () => void;
  /** Opens Settings from the header gear. */
  onOpenSettings?: () => void;
  settingsAttention?: boolean;
  /** The top page's title, for focus after a route change. */
  titleRef: RefObject<Text | null>;
}

interface Lists {
  today: PrayerPoint[];
  current: PrayerPoint[];
  past: PrayerPoint[];
}

type Loaded = { ok: true; lists: Lists } | { ok: false };

function load(db: SqlDb, day: string): Loaded {
  try {
    return { ok: true, lists: { today: todayPoints(db, day), current: currentPoints(db, day), past: pastPoints(db, day) } };
  } catch {
    return { ok: false };
  }
}

type Targets = Map<string, View | null>;

export function Pray(props: PrayProps) {
  const { db, day, stack, active, focus, titleRef } = props;
  const t = readerTone(useReaderPalette());
  // Bumped after a save, and by Retry.
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const depth = stack.length;
  const loaded = useMemo(
    () => load(db, day),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, day, depth, version, active],
  );

  // Focus on return: the row or button a page was opened from. 'heading' is
  // EditionRoot's; an id that no longer exists falls back to the title.
  const targets = useRef<Targets>(new Map());
  useEffect(() => {
    if (!active || !focus || focus === 'heading' || focus.startsWith('pane:')) return;
    const node = targets.current.get(focus);
    if (node) focusOn({ current: node });
    else focusOn(titleRef);
  }, [active, focus, depth, titleRef]);

  return (
    <View style={styles.fill}>
      {stack.map((frame, i) => {
        const top = i === stack.length - 1;
        return (
          <View
            key={`${i}:${frame.key}:${frame.id ?? ''}`}
            style={[styles.layer, t?.layer]}
            pointerEvents={top ? 'auto' : 'none'}
            accessibilityElementsHidden={!top}
            importantForAccessibility={top ? 'auto' : 'no-hide-descendants'}
          >
            <PrayPage {...props} frame={frame} top={top} loaded={loaded} retry={bump} targets={top ? targets.current : null} />
          </View>
        );
      })}
    </View>
  );
}

interface PageProps extends PrayProps {
  frame: Frame;
  top: boolean;
  loaded: Loaded;
  retry: () => void;
  /** Focus targets, registered by the top page only. */
  targets: Targets | null;
}

function target(targets: Targets | null, key: string) {
  return (node: View | null) => {
    if (!targets) return;
    if (node) targets.set(key, node);
    else targets.delete(key);
  };
}

function PrayPage(p: PageProps) {
  const { frame, top, titleRef } = p;
  const titled = top ? titleRef : undefined;
  switch (frame.key) {
    case 'prayers': {
      const past = frame.id === 'past';
      return (
        <Page header={<PageHeader title={past ? 'Past' : 'All prayer points'} onBack={p.onBack} titleRef={titled} />}>
          <PointList {...p} points={p.loaded.ok ? (past ? p.loaded.lists.past : p.loaded.lists.current) : null} />
        </Page>
      );
    }
    case 'prayer':
      return (
        <PrayerForm
          db={p.db}
          id={frame.id ?? 'new'}
          day={p.day}
          top={top}
          titleRef={titled}
          onBack={p.onBack}
          setDirty={p.setDirty}
          confirming={p.confirming}
          stay={p.stay}
          discard={p.discard}
        />
      );
    default:
      return <PrayHome {...p} />;
  }
}

function PointList(p: PageProps & { points: PrayerPoint[] | null }) {
  const { points, day, targets } = p;
  if (!points) {
    return <FeedbackState kind="error" title="Couldn’t open your prayer points" action={{ label: 'Retry', onPress: p.retry }} />;
  }
  if (points.length === 0) return <FeedbackState kind="empty" title="Nothing here yet." />;
  return (
    <View>
      {points.map((point) => (
        <RuledRow
          key={point.id}
          ref={target(targets, `prayer:${point.id}`)}
          title={point.text}
          detail={describe(point, day)}
          onPress={() => p.onPush({ key: 'prayer', id: String(point.id) })}
        />
      ))}
    </View>
  );
}

function PrayHome(p: PageProps) {
  const t = readerTone(useReaderPalette());
  const { loaded, top, titleRef, targets, day } = p;
  const add = () => p.onPush({ key: 'prayer', id: 'new' });

  let body;
  if (!loaded.ok) {
    body = <FeedbackState kind="error" title="Couldn’t open your prayer points" action={{ label: 'Retry', onPress: p.retry }} />;
  } else if (loaded.lists.current.length === 0 && loaded.lists.past.length === 0) {
    body = (
      <FeedbackState
        kind="empty"
        title="No prayer points yet"
        message="Write who or what you’re praying for, and when."
        action={{ label: 'Add a prayer point', onPress: add }}
      />
    );
  } else {
    const { today, current, past } = loaded.lists;
    body = (
      <>
        <View style={styles.today}>
          {today.length === 0 ? (
            <Text style={[styles.quiet, t?.quiet]}>Nothing on the list today.</Text>
          ) : (
            // Each point says when it's prayed, as All prayer points does
            // (mockup frame 4): "Every Sunday", "Weekends", "Every morning".
            today.map((point) => {
              const when = describe(point, day);
              return (
                <View key={point.id} style={[styles.pointRow, t?.pointRow]} accessible accessibilityLabel={`${point.text}, ${when}`}>
                  <Text style={[styles.point, t?.point]}>{point.text}</Text>
                  <Text style={[styles.pointWhen, t?.pointWhen]}>{when}</Text>
                </View>
              );
            })
          )}
        </View>
        <View style={styles.rows}>
          <RuledRow
            ref={target(targets, 'prayers:all')}
            title="All prayer points"
            detail={`${current.length} current`}
            onPress={() => p.onPush({ key: 'prayers', id: 'all' })}
          />
          <RuledRow
            ref={target(targets, 'prayers:past')}
            title="Past"
            detail={`${past.length} kept`}
            onPress={() => p.onPush({ key: 'prayers', id: 'past' })}
          />
        </View>
        <ActionButton ref={target(targets, 'prayer:new')} label="Add a prayer point" variant="secondary" onPress={add} />
      </>
    );
  }

  return (
    <Page>
      <View style={styles.homeHead}>
        <Text ref={top ? titleRef : undefined} style={[styles.pageTitle, t?.pageTitle]} accessibilityRole="header">
          Pray
        </Text>
        {p.onOpenSettings ? (
          <IconButton
            accessibilityLabel={p.settingsAttention ? 'Open settings — needs attention' : 'Open settings'}
            onPress={() => p.onOpenSettings?.()}
          >
            <LineIcon name="gear" color={t?.icon ?? tokens.color.ink} />
            {p.settingsAttention ? <View style={[styles.attentionDot, t?.attentionDot]} /> : null}
          </IconButton>
        ) : null}
      </View>
      <View style={styles.ornament}>
        <Ornament kind="head" />
      </View>
      <Text style={[styles.day, t?.day]}>{shortDay(day).toUpperCase()}</Text>
      {body}
    </Page>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: tokens.color.paper },
  homeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: tokens.space[4],
  },
  pageTitle: {
    flexShrink: 1,
    fontFamily: tokens.font.scriptureDisplay,
    fontSize: 45,
    lineHeight: 50,
    letterSpacing: -2,
    fontWeight: '500',
    color: tokens.color.ink,
  },
  attentionDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: tokens.color.madder,
  },
  ornament: { alignItems: 'center', marginVertical: tokens.space[2] },
  day: {
    fontFamily: tokens.font.mono,
    fontWeight: '500',
    fontSize: 12,
    letterSpacing: 1.5,
    color: tokens.color.ink60,
    marginBottom: tokens.space[2],
  },
  today: { marginBottom: tokens.space[6] },
  pointRow: {
    gap: tokens.space[1],
    paddingVertical: tokens.space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: tokens.color.ink15,
  },
  point: {
    fontFamily: tokens.font.scripture,
    fontSize: 21,
    lineHeight: 30,
    color: tokens.color.ink,
  },
  // RuledRow's detail type (src/ui/controls.tsx rowDetail), as All prayer points shows it.
  pointWhen: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    lineHeight: 18,
    color: tokens.color.ink60,
  },
  quiet: {
    fontFamily: tokens.font.scripture,
    fontStyle: 'italic',
    fontSize: 18,
    lineHeight: 26,
    color: tokens.color.ink60,
    paddingVertical: tokens.space[3],
  },
  rows: { marginBottom: tokens.space[6] },
});

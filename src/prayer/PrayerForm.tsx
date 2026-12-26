import { type ReactNode, type RefObject, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, type LayoutChangeEvent, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { SqlDb } from '../log/db';
import { logicalToday } from '../log/time';
import { ActionButton, ChoiceChip, LabelledField, RuledRow } from '../ui/controls';
import { FeedbackState } from '../ui/FeedbackState';
import { ActionBar, Page, PageHeader } from '../ui/Page';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';
import {
  dayDisabled,
  daysIn,
  draftFrom,
  isComplete,
  isTiming,
  monthChip,
  monthLabel,
  monthsFrom,
  oneLine,
  previewLine,
  sameDraft,
  toggleWeekday,
  toTiming,
  weekdayLayout,
  withKind,
  type Draft,
  type DraftKind,
} from './draft';
import { deletePoint, getPoint, MAX_PRAYER_POINT, PrayerError, savePoint, stopPoint } from './store';
import { isPast, WEEK_ORDER, WEEKDAY_NAMES, type PrayerLead, type PrayerLength, type PrayerPoint } from './timing';

const readerTone = byPalette((p) => ({
  section: { color: p.ink },
  quiet: { color: p.muted },
  preview: { color: p.ink, borderTopColor: p.rule },
  error: { color: p.mark },
}));

// prayer-list S04 — add, edit and keep a prayer point. One full page in Pray's
// stack: the line, when it is prayed, a preview, then Save in the footer. A
// draft that differs from what opened marks the route dirty, so Back and a
// tab switch ask Keep editing / Discard here in the footer, never in a Modal.
// No error, announcement or log ever quotes the point's words.

const KINDS: readonly { kind: DraftKind; label: string }[] = [
  { kind: 'daily', label: 'Repeats' },
  { kind: 'length', label: 'For a while' },
  { kind: 'date', label: 'Leading up to a date' },
  { kind: 'monthly', label: 'Monthly' },
];

const LENGTH_CHOICES: readonly { length: PrayerLength; label: string }[] = [
  { length: 'week', label: '1 week' },
  { length: 'fortnight', label: '2 weeks' },
  { length: 'month', label: 'A month' },
];

const LEAD_CHOICES: readonly { lead: PrayerLead; label: string }[] = [
  { lead: 0, label: 'The day only' },
  { lead: 3, label: '3 days before' },
  { lead: 7, label: 'A week before' },
  { lead: 14, label: '2 weeks before' },
];

const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

const LAST_DAY_NOTE = 'At least one day stays on.';

const DELETE_NOTE =
  "Delete this prayer point? It can't be undone. Copies stay in your recovery snapshots and any backups you exported, until those are replaced or deleted.";

function refusal(e: unknown): string {
  if (e instanceof PrayerError) {
    if (e.reason === 'blank') return 'Write a line first.';
    if (e.reason === 'missing') return 'This prayer point is no longer here.';
    return 'Choose a date from today on.';
  }
  return 'Couldn’t save. Your words are still here.';
}

export interface PrayerFormProps {
  db: SqlDb;
  /** 'new', or a point's id. */
  id: string;
  /** The logical day (4 AM boundary), for the choices on screen. */
  day: string;
  /**
   * The top page: it alone holds the title ref and the draft's dirt. Its
   * setDirty is heard only while Pray is the selected tab (EditionRoot).
   */
  top: boolean;
  titleRef?: RefObject<Text | null>;
  onBack: () => void;
  setDirty: (dirty: boolean) => void;
  confirming: boolean;
  stay: () => void;
  discard: () => void;
}

type Opened = { ok: true; point: PrayerPoint | null } | { ok: false };

function open(db: SqlDb, id: string): Opened {
  if (id === 'new') return { ok: true, point: null };
  try {
    const point = getPoint(db, Number(id));
    return point ? { ok: true, point } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export function PrayerForm(props: PrayerFormProps) {
  const { db, id, day, onBack, titleRef } = props;
  const opened = useMemo(() => open(db, id), [db, id]);
  const isNew = id === 'new';
  const header = <PageHeader title={isNew ? 'New prayer point' : 'Prayer point'} onBack={onBack} titleRef={titleRef} />;
  if (!opened.ok) {
    return (
      <Page header={header}>
        <FeedbackState kind="error" title="This prayer point is no longer here." action={{ label: 'Back', onPress: onBack }} />
      </Page>
    );
  }
  return <Form {...props} point={opened.point} header={header} />;
}

function Form(p: PrayerFormProps & { point: PrayerPoint | null; header: ReactNode }) {
  const { db, day, point, top, setDirty, confirming, onBack } = p;
  const t = readerTone(useReaderPalette());
  // The baseline is what opened, frozen: a 4 AM passing never turns an
  // untouched form dirty, nor asks to discard changes no one made.
  const [initial] = useState<Draft>(() => draftFrom(point, day));
  const [draft, setDraft] = useState<Draft>(initial);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [lastDay, setLastDay] = useState(false);
  const [dayRowWidth, setDayRowWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const dayLayout = weekdayLayout(dayRowWidth, fontScale, tokens.control.minTarget);

  const past = point !== null && isPast(point, day);
  const dirty = !sameDraft(draft, initial);
  useEffect(() => {
    if (top) setDirty(dirty);
  }, [top, dirty, setDirty]);
  // Leaving clears the dirt this page set.
  useEffect(() => () => setDirty(false), [setDirty]);

  const change = (next: Partial<Draft>) => {
    setError(null);
    setLastDay(false);
    setDraft((d) => ({ ...d, ...next }));
  };
  // Picking a kind starts its choices afresh, or as the point had them.
  const chooseKind = (kind: DraftKind) => {
    if (kind !== draft.kind) change(withKind(draft, initial, kind));
  };
  // The last day that's on stays on; the press says so instead, spoken on
  // every press (a live region repeats nothing when its text hasn't changed).
  const pressWeekday = (n: number) => {
    const next = toggleWeekday(draft.weekdays, n);
    if (next === null) {
      setLastDay(true);
      AccessibilityInfo.announceForAccessibility(LAST_DAY_NOTE);
    } else change({ weekdays: next });
  };
  const chooseMonth = (month: string) => {
    const d = draft.day;
    const keep = d !== null && d <= daysIn(month) && !dayDisabled(month, d, day);
    change({ month, day: keep ? d : null });
  };

  const leave = (announce: string) => {
    setDirty(false);
    onBack();
    AccessibilityInfo.announceForAccessibility(announce);
  };

  const save = () => {
    const today = logicalToday();
    const timing = toTiming(draft, today);
    if (!isTiming(timing)) {
      setError(timing.error);
      return;
    }
    try {
      savePoint(db, { id: point?.id, text: draft.text, timing }, today, Date.now());
    } catch (e) {
      setError(refusal(e));
      return;
    }
    leave('Saved');
  };

  const moveToPast = () => {
    if (!point) return;
    const today = logicalToday();
    try {
      // Edited words go first: a text-only save keeps the point's timing.
      if (draft.text !== initial.text) savePoint(db, { id: point.id, text: draft.text, timing: point.timing }, today, Date.now());
      stopPoint(db, point.id, today);
    } catch (e) {
      setError(refusal(e));
      return;
    }
    leave('Moved to Past');
  };

  const remove = () => {
    if (!point) return;
    try {
      deletePoint(db, point.id);
    } catch {
      setAsking(false);
      setError('Couldn’t delete this prayer point.');
      return;
    }
    leave('Deleted');
  };

  const preview = previewLine(draft, day, point);

  let footer;
  if (confirming) {
    footer = (
      <ActionBar note="Discard your changes?">
        <ActionButton label="Keep editing" variant="secondary" onPress={p.stay} />
        <ActionButton label="Discard" onPress={p.discard} />
      </ActionBar>
    );
  } else if (asking) {
    footer = (
      <ActionBar note={DELETE_NOTE}>
        <ActionButton label="Delete" onPress={remove} />
        <ActionButton label="Keep" variant="secondary" onPress={() => setAsking(false)} />
      </ActionBar>
    );
  } else {
    footer = (
      <ActionBar>
        <ActionButton label={past ? 'Pray for this again' : 'Save'} disabled={!isComplete(draft, day)} onPress={save} />
      </ActionBar>
    );
  }

  return (
    <Page header={p.header} footer={footer}>
      <LabelledField
        label="Prayer point"
        hint="One line, in your own words"
        error={error ?? undefined}
        value={draft.text}
        onChangeText={(text) => change({ text: oneLine(text) })}
        maxLength={MAX_PRAYER_POINT}
        returnKeyType="done"
        blurOnSubmit
      />

      <Text style={[styles.section, t?.section]} accessibilityRole="header">
        When
      </Text>
      <View style={styles.chips}>
        {KINDS.map((k) => (
          <ChoiceChip key={k.kind} label={k.label} selected={draft.kind === k.kind} onPress={() => chooseKind(k.kind)} />
        ))}
      </View>

      {draft.kind === 'daily' ? (
        <>
          <View style={[styles.weekdays, dayLayout ? { gap: dayLayout.gap } : null]} onLayout={(e: LayoutChangeEvent) => setDayRowWidth(e.nativeEvent.layout.width)}>
            {WEEK_ORDER.map((n) => (
              <ChoiceChip
                key={n}
                label={WEEKDAY_NAMES[n].slice(0, 1)}
                accessibilityLabel={WEEKDAY_NAMES[n]}
                selected={(draft.weekdays & (1 << n)) !== 0}
                onPress={() => pressWeekday(n)}
                style={[styles.weekdayChip, dayLayout ? { width: dayLayout.width, flexGrow: 0, flexBasis: 'auto' } : null]}
              />
            ))}
          </View>
          <Text style={[styles.note, t?.quiet]}>
            {lastDay ? LAST_DAY_NOTE : ''}
          </Text>
        </>
      ) : null}

      {draft.kind === 'length' ? (
        <View style={styles.chips}>
          {LENGTH_CHOICES.map((c) => (
            <ChoiceChip key={c.length} label={c.label} selected={draft.length === c.length} onPress={() => change({ length: c.length })} />
          ))}
        </View>
      ) : null}

      {draft.kind === 'date' ? (
        <>
          <View style={styles.chips}>
            {monthsFrom(day, 13).map((month) => (
              <ChoiceChip
                key={month}
                label={monthChip(month)}
                accessibilityLabel={monthLabel(month)}
                selected={draft.month === month}
                onPress={() => chooseMonth(month)}
              />
            ))}
          </View>
          {draft.month ? (
            <View style={styles.grid}>
              {Array.from({ length: daysIn(draft.month) }, (_, i) => i + 1).map((d) => (
                <ChoiceChip
                  key={d}
                  label={String(d)}
                  accessibilityLabel={`${d} ${monthLabel(draft.month as string)}`}
                  selected={draft.day === d}
                  disabled={dayDisabled(draft.month as string, d, day)}
                  onPress={() => change({ day: d })}
                  style={styles.dayChip}
                />
              ))}
            </View>
          ) : null}
          <View style={styles.chips}>
            {LEAD_CHOICES.map((c) => (
              <ChoiceChip key={c.lead} label={c.label} selected={draft.lead === c.lead} onPress={() => change({ lead: c.lead })} />
            ))}
          </View>
        </>
      ) : null}

      {draft.kind === 'monthly' ? (
        <>
          <View style={styles.grid}>
            {MONTH_DAYS.map((d) => (
              <ChoiceChip
                key={d}
                label={String(d)}
                selected={draft.monthDay === d}
                onPress={() => change({ monthDay: d })}
                style={styles.dayChip}
              />
            ))}
          </View>
          <Text style={[styles.quiet, t?.quiet]}>In shorter months, on the last day.</Text>
        </>
      ) : null}

      {preview ? (
        <Text style={[styles.preview, t?.preview]} accessibilityLiveRegion="polite">
          {preview}
        </Text>
      ) : null}

      <View style={styles.rows}>
        {point && !past ? <RuledRow title="Move to Past" onPress={moveToPast} /> : null}
        {point ? <RuledRow tone="danger" title="Delete this prayer point" onPress={() => setAsking(true)} /> : null}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  section: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 15,
    color: tokens.color.ink,
    marginTop: tokens.space[6],
    marginBottom: tokens.space[2],
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space[2],
    marginBottom: tokens.space[3],
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space[1],
    marginBottom: tokens.space[3],
  },
  dayChip: {
    width: tokens.control.minTarget,
    paddingHorizontal: 0,
  },
  weekdays: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
  },
  weekdayChip: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: tokens.control.minTarget,
    paddingHorizontal: 0,
  },
  note: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    lineHeight: 20,
    minHeight: 20,
    marginTop: tokens.space[1],
    marginBottom: tokens.space[1],
    color: tokens.color.ink60,
  },
  quiet: {
    fontFamily: tokens.font.scripture,
    fontStyle: 'italic',
    fontSize: 16,
    lineHeight: 24,
    color: tokens.color.ink60,
    marginBottom: tokens.space[3],
  },
  preview: {
    fontFamily: tokens.font.scripture,
    fontSize: 18,
    lineHeight: 26,
    color: tokens.color.ink,
    paddingTop: tokens.space[3],
    marginTop: tokens.space[2],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: tokens.color.ink15,
  },
  rows: { marginTop: tokens.space[6] },
});

import { StyleSheet, Text, View } from 'react-native';
import type { YearReviewReport } from '../lab/analysis/yearReview';
import { useAppearance } from '../ui/Appearance';
import { ActionButton } from '../ui/controls';
import { tokens } from '../ui/tokens';

interface YearReviewZoneProps {
  report: YearReviewReport;
  onDismiss: () => void;
}

/**
 * §12 R6 "the year" (day 365) — did a habit form? Everything at
 * once, including that the app may no longer be needed. Shown
 * exactly once; the plain-language verdict is the point, the numbers
 * beneath it are how to check it against your own memory.
 */
export function YearReviewZone({ report, onDismiss }: YearReviewZoneProps) {
  const { palette } = useAppearance(); // the reading light (S11b)
  const stat = [styles.statLine, { color: palette.muted }];
  return (
    <View style={[styles.zone, { backgroundColor: palette.soft }]}>
      <Text style={[styles.label, { color: palette.accent }]}>One year</Text>
      <Text style={[styles.verdict, { color: palette.ink }]}>{report.verdict}</Text>

      <View style={styles.stats}>
        <Text style={stat}>
          Sealed {report.daysSealed} of {report.totalDays} days ({Math.round((report.daysSealed / Math.max(1, report.totalDays)) * 100)}%)
        </Text>
        {memoryLines(report).map((line) => (
          <Text key={line} style={stat}>
            {line}
          </Text>
        ))}
        <Text style={stat}>
          Cue strength: {report.cueStrengthEarly !== null ? `${Math.round(report.cueStrengthEarly * 100)}%` : '—'} early
          {' → '}
          {report.cueStrengthRecent !== null ? `${Math.round(report.cueStrengthRecent * 100)}%` : '—'} recent
        </Text>
        <Text style={stat}>
          Recovered from {report.recovery.recoveredWithin7} of {report.recovery.episodes} lapse
          {report.recovery.episodes === 1 ? '' : 's'} within a week
        </Text>
      </View>

      {report.srbaiTrend.length > 0 && (
        <View style={styles.trend}>
          {report.srbaiTrend.map((p) => (
            <Text key={p.month} style={[styles.trendLine, { color: palette.muted }]}>
              {p.month}: {p.average.toFixed(1)}/5
            </Text>
          ))}
        </View>
      )}

      <ActionButton label="Got it" onPress={onDismiss} style={styles.dismissBtn} />
    </View>
  );
}

/**
 * The memory lines, honest about which scheduler produced them (interface-audit
 * S08). The held-60 count is a Leitner measure: it is labelled as such, read up
 * to the change of scheduler, and never shown for a year the new schedule ran,
 * where an empty count would look like failed recall.
 */
export function memoryLines(report: YearReviewReport): string[] {
  const { promoted, held60 } = report.hollowness;
  const passages = `${promoted} passage${promoted === 1 ? '' : 's'}`;
  const since = report.memory.transitionDay;
  switch (report.memory.evidence) {
    case 'none':
      return ['No passages learned this year'];
    case 'legacy':
      return [`${passages} promoted · ${held60} held 60+ days (Leitner boxes)`];
    case 'mixed':
      return [
        `${passages} promoted · ${held60} held 60+ days under the Leitner boxes, up to ${since ?? 'the change'}`,
        'Reviews then moved to the new schedule. The two periods measure recall differently, so they are not compared.',
      ];
    case 'fsrs':
      return [
        `${passages} learned · reviewed on the new schedule all year`,
        'The Leitner 60-day count does not apply to this schedule, so it is not shown.',
      ];
  }
}

const styles = StyleSheet.create({
  zone: {
    paddingHorizontal: 32,
    paddingVertical: 24,
    gap: 14,
  },
  label: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  verdict: {
    fontFamily: tokens.font.scripture,
    fontSize: 18,
    lineHeight: 27,
  },
  stats: { gap: 4 },
  statLine: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    lineHeight: 18,
  },
  trend: { gap: 2 },
  trendLine: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
  },
  dismissBtn: {
    alignSelf: 'flex-start',
  },
});

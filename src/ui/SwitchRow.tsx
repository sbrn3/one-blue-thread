import type { ReactNode, RefObject } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { usePaneFocusable } from './paneFocus';
import { byPalette, useReaderPalette } from './readerPalette';
import { tokens } from './tokens';

const readerTone = byPalette((p) => {
  const night = p === tokens.light.palette.night;
  return {
    label: { color: p.ink },
    detail: { color: p.muted },
    trackOn: p.accent,
    trackOff: p.edge,
    // Android SwitchCompat extends the thumb past the track edge, so on Night a dark
    // onAccent thumb blends into the navy sheet and leaves the left track reading as OFF.
    thumbOn: night ? p.accent : p.onAccent,
    thumbOff: night ? p.ink : p.paper,
    pressed: { backgroundColor: p.soft },
  };
});

interface SwitchRowProps {
  label: string;
  value: boolean;
  onToggle: (next: boolean) => void;
  hint?: string;
  /** study-notes S03: a visible caption under the label; also the hint when none is given. */
  detail?: string;
  /** study-notes S03: a small sample before the label (drawn only, hidden from screen readers). */
  leading?: ReactNode;
  /** The row stays visible but takes no presses (e.g. while Backup is busy). */
  disabled?: boolean;
  /** Optional ref to the outer Pressable row for returning TalkBack focus (accessibility S01). */
  rowRef?: RefObject<View | null>;
}

/**
 * memory-reminders D34 (S05 item 13): the whole row is the switch's target, so it is
 * never smaller than tokens.control.minTarget (the bare Switch measured 46 x 27 dp).
 * One accessible element per row: role switch, its label, checked state and hint.
 * The inner Switch only draws: it takes no touches and is hidden from TalkBack.
 * Moved from src/knot/ReminderSection.tsx so Backup's encryption row shares it (small-bugs S01, issue 126).
 */
export function SwitchRow({ label, value, onToggle, detail, hint = detail, leading, disabled, rowRef }: SwitchRowProps) {
  const t = readerTone(useReaderPalette());
  const focusable = usePaneFocusable();
  return (
    <Pressable
      ref={rowRef}
      onPress={() => onToggle(!value)}
      disabled={disabled}
      focusable={focusable}
      accessible={focusable}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled }}
      style={({ pressed }) => [styles.switchRow, pressed && [styles.switchRowPressed, t?.pressed]]}
    >
      {leading ? (
        <View style={styles.leading} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {leading}
        </View>
      ) : null}
      {detail ? (
        <View style={styles.text}>
          <Text style={[styles.label, styles.stacked, t?.label]}>{label}</Text>
          <Text style={[styles.detail, t?.detail]}>{detail}</Text>
        </View>
      ) : (
        <Text style={[styles.label, t?.label]}>{label}</Text>
      )}
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Switch
          value={value}
          disabled={disabled}
          trackColor={{
            false: t?.trackOff ?? tokens.color.ink15,
            true: t?.trackOn ?? tokens.color.thread,
          }}
          thumbColor={t ? (value ? t.thumbOn : t.thumbOff) : tokens.color.paper}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    minHeight: tokens.control.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space[3],
  },
  switchRowPressed: {
    backgroundColor: tokens.color.markSoft,
  },
  leading: { width: 44, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  // In the column under `text`, the label sizes to its lines (no flex basis of 0).
  stacked: { flex: 0 },
  detail: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    lineHeight: 18,
    color: tokens.color.ink60,
  },
  label: {
    flex: 1,
    fontFamily: tokens.font.display,
    fontSize: 15,
    lineHeight: 21,
    color: tokens.color.ink,
  },
});

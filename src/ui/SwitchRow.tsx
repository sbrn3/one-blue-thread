import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { usePaneFocusable } from './paneFocus';
import { byPalette, useReaderPalette } from './readerPalette';
import { tokens } from './tokens';

const readerTone = byPalette((p) => ({
  label: { color: p.ink },
  trackOn: p.accent,
  trackOff: p.rule,
  thumb: p.paper,
  pressed: { backgroundColor: p.soft },
}));

interface SwitchRowProps {
  label: string;
  value: boolean;
  onToggle: (next: boolean) => void;
  hint?: string;
  /** The row stays visible but takes no presses (e.g. while Backup is busy). */
  disabled?: boolean;
}

/**
 * memory-reminders D34 (S05 item 13): the whole row is the switch's target, so it is
 * never smaller than tokens.control.minTarget (the bare Switch measured 46 x 27 dp).
 * One accessible element per row: role switch, its label, checked state and hint.
 * The inner Switch only draws: it takes no touches and is hidden from TalkBack.
 * Moved from src/knot/ReminderSection.tsx so Backup's encryption row shares it (small-bugs S01, issue 126).
 */
export function SwitchRow({ label, value, onToggle, hint, disabled }: SwitchRowProps) {
  const t = readerTone(useReaderPalette());
  const focusable = usePaneFocusable();
  return (
    <Pressable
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
      <Text style={[styles.label, t?.label]}>{label}</Text>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Switch
          value={value}
          disabled={disabled}
          trackColor={{
            false: t?.trackOff ?? tokens.color.ink15,
            true: t?.trackOn ?? tokens.color.thread,
          }}
          thumbColor={t?.thumb ?? tokens.color.paper}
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
  label: {
    flex: 1,
    fontFamily: tokens.font.display,
    fontSize: 15,
    lineHeight: 21,
    color: tokens.color.ink,
  },
});

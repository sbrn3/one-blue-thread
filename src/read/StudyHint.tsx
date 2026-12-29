import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppearance } from '../ui/Appearance';
import { tokens } from '../ui/tokens';
import { usePaneFocusable } from '../ui/paneFocus';

interface StudyHintProps {
  onDismiss: () => void;
}

/**
 * §04 — a one-time, restrained hint that verse taps do something. No
 * animation, no event, no analytics signal, and no dependency on the study
 * feature itself beyond the copy — it exists purely so a first-time reader
 * doesn't have to guess.
 */
export function StudyHint({ onDismiss }: StudyHintProps) {
  const paneFocusable = usePaneFocusable();
  const { palette } = useAppearance(); // the reading light (S11b)
  return (
    <View style={[styles.wrap, { backgroundColor: palette.soft }]} accessibilityLiveRegion="polite">
      <Text style={[styles.text, { color: palette.muted }]}>Tap a verse for study notes or to remember it.</Text>
      <Pressable
        onPress={onDismiss}
        focusable={paneFocusable}
        collapsable={false} accessible={paneFocusable}
        accessibilityRole="button"
        accessibilityLabel="Dismiss this hint"
        style={({ pressed }) => [styles.dismiss, pressed && styles.dismissPressed]}
        hitSlop={8}
      >
        <Text style={[styles.dismissLabel, { color: palette.accent }]}>Got it</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginHorizontal: 32,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  text: {
    flexShrink: 1,
    fontFamily: tokens.font.display,
    fontSize: 13,
  },
  dismiss: {
    minHeight: tokens.control.minTarget,
    minWidth: tokens.control.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissPressed: {
    opacity: 0.7,
  },
  dismissLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 13,
  },
});

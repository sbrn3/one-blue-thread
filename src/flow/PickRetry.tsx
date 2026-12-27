import { StyleSheet, Text, View } from 'react-native';
import { useAppearance } from '../ui/Appearance';
import { ActionButton } from '../ui/controls';
import { tokens } from '../ui/tokens';

/**
 * seal-flow plate D10 (was tapestry-art proposal-retry): a chosen verse that couldn't
 * be saved. On the sheet's own paper, in the error ink (`mark`): the message, then the
 * same save again, then a rule in that ink over the choices, which keep the last saved
 * one marked.
 */
export function PickRetry({ message, onRetry }: { message: string; onRetry: (() => void) | null }) {
  const { palette } = useAppearance();
  return (
    <View style={styles.box}>
      <Text style={[styles.message, { color: palette.mark }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
        {message}
      </Text>
      {onRetry ? <ActionButton label="Try again" variant="link" onPress={onRetry} style={styles.retry} /> : null}
      <View style={[styles.rule, { backgroundColor: palette.mark }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    paddingTop: tokens.space[3],
    gap: tokens.space[1],
  },
  message: { fontFamily: tokens.font.display, fontSize: 16, lineHeight: 24 },
  retry: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  rule: { height: 1.5, marginTop: tokens.space[1] },
});

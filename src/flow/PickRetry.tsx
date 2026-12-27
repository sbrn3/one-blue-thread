import { StyleSheet, Text, View } from 'react-native';
import { useAppearance } from '../ui/Appearance';
import { ActionButton } from '../ui/controls';
import { tokens } from '../ui/tokens';

/**
 * tapestry-art plate proposal-retry: a chosen verse that couldn't be saved. A
 * quiet panel over the choices says the reading is safe, then offers the same
 * save again. The choices under it keep the last saved one marked.
 */
export function PickRetry({ message, onRetry }: { message: string; onRetry: (() => void) | null }) {
  const { palette } = useAppearance();
  return (
    <View style={[styles.box, { backgroundColor: palette.soft }]}>
      <Text style={[styles.message, { color: palette.ink }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
        {message}
      </Text>
      {onRetry ? <ActionButton label="Try again" variant="link" onPress={onRetry} style={styles.retry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginTop: tokens.space[2],
    paddingHorizontal: tokens.space[3],
    paddingTop: tokens.space[3],
    paddingBottom: tokens.space[2],
    gap: tokens.space[1],
  },
  message: { fontFamily: tokens.font.display, fontSize: 14, lineHeight: 20 },
  retry: { alignSelf: 'flex-start', paddingHorizontal: 0 },
});

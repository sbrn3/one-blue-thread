import { StyleSheet, Text, View } from 'react-native';
import { Frontispiece } from '../../ui/art/Binding';
import { ActionButton } from '../../ui/controls';
import { ActionBar, Page } from '../../ui/Page';
import { tokens } from '../../ui/tokens';

interface PremiseScreenProps {
  onNext: () => void;
}

// interface-audit S16 — the title page: the frontispiece, the name, one line
// on what the app is for, and the one action that starts the first reading.
// The full origin of the name lives in Settings (Origin story), never excerpted here.
export function PremiseScreen({ onNext }: PremiseScreenProps) {
  return (
    <Page
      tone="review"
      footer={
        <ActionBar tone="review">
          <ActionButton label="Choose a book" variant="reversed" onPress={onNext} />
        </ActionBar>
      }
    >
      <View style={styles.front}>
        <Frontispiece ground={tokens.color.reviewInk} width={200} style={styles.plate} />
        <Text style={styles.title} accessibilityRole="header">
          One Blue{'\n'}Thread
        </Text>
        <Text style={styles.lead}>Read Scripture at your own pace.{'\n'}Keep verses in memory.</Text>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  front: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: tokens.space[8],
    paddingHorizontal: tokens.space[2],
    marginTop: tokens.space[4],
    borderWidth: 1,
    borderColor: tokens.color.foil,
  },
  plate: { maxWidth: '78%' },
  title: {
    fontFamily: tokens.font.scripture,
    fontSize: 52,
    lineHeight: 52,
    letterSpacing: -1.5,
    textAlign: 'center',
    color: tokens.color.reversed,
    marginTop: tokens.space[6],
    marginBottom: tokens.space[4],
  },
  lead: {
    fontFamily: tokens.font.display,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    color: tokens.color.reviewMuted,
  },
});

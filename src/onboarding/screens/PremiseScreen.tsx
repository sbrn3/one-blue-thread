import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { Frontispiece } from '../../ui/art/Binding';
import { ActionButton } from '../../ui/controls';
import { ActionBar, Page } from '../../ui/Page';
import { tokens } from '../../ui/tokens';

interface PremiseScreenProps {
  onNext: () => void;
  /** Starts at Psalm 23 at once, with no book or chapter to choose. */
  onSample: () => void;
  /** Why the sample reading did not open, if it did not. */
  error?: string | null;
}

// interface-audit S16, edition-fidelity F3 — the title page: the frontispiece,
// the name and one line on what the app is for, inside a double gold rule that
// ends above the actions. "Choose a book" starts the first reading; "Try Psalm
// 23" opens Psalm 23 straight away. The full origin of the name lives in
// Settings (Origin story), never excerpted here. The page is on the review's
// dark blue, so the status-bar icons are light while it shows; App's dark
// style returns once it goes (edition-fidelity-complete S04).
export function PremiseScreen({ onNext, onSample, error }: PremiseScreenProps) {
  return (
    <>
      <StatusBar style="light" />
      <Page
        tone="review"
        footer={
          <ActionBar tone="review" note={error ?? undefined}>
            <ActionButton label="Choose a book" variant="reversed" onPress={onNext} />
            <ActionButton
              label="Try Psalm 23"
              variant="reversedLink"
              onPress={onSample}
              accessibilityHint="Opens Psalm 23 now. You can choose another book later."
            />
          </ActionBar>
        }
      >
        <View style={styles.frame}>
          {/* The mockup's border and its outline 5 pt outside it, in half-strength gold. */}
          <View pointerEvents="none" style={[styles.rule, styles.outer]} />
          <View pointerEvents="none" style={[styles.rule, styles.inner]} />
          <View style={styles.front}>
            <Frontispiece ground={tokens.color.reviewInk} width={200} style={styles.plate} />
            <Text style={styles.title} accessibilityRole="header">
              One Blue{'\n'}Thread
            </Text>
            <Text style={styles.lead}>Read Scripture at your own pace.{'\n'}Keep verses in memory.</Text>
          </View>
        </View>
      </Page>
    </>
  );
}

const INSET = 5;

const styles = StyleSheet.create({
  frame: {
    flexGrow: 1,
    padding: INSET + 1,
    marginTop: tokens.space[4],
    marginBottom: tokens.space[2],
  },
  rule: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: tokens.color.foil,
    opacity: 0.5,
  },
  outer: { top: 0, right: 0, bottom: 0, left: 0 },
  inner: { top: INSET, right: INSET, bottom: INSET, left: INSET },
  front: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: tokens.space[6] + 6,
    paddingBottom: tokens.space[6],
    paddingHorizontal: tokens.space[2],
  },
  plate: { maxWidth: '78%' },
  title: {
    fontFamily: tokens.font.scriptureDisplay,
    fontWeight: '500',
    fontSize: 58,
    lineHeight: 56,
    letterSpacing: -2.6,
    textAlign: 'center',
    color: tokens.color.reversed,
    marginTop: tokens.space[6],
    marginBottom: tokens.space[4] + 4,
    paddingTop: 4,
  },
  lead: {
    fontFamily: tokens.font.display,
    fontWeight: '500',
    fontSize: 15.5,
    lineHeight: 24,
    textAlign: 'center',
    color: tokens.color.reviewMuted,
  },
});

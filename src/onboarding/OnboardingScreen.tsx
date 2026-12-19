import { type ReactNode, useEffect, useRef } from 'react';
import { InteractionManager, StyleSheet, Text } from 'react-native';
import { ActionButton } from '../ui/controls';
import { ActionBar, Page, PageHeader, focusOn } from '../ui/Page';
import { tokens } from '../ui/tokens';

interface OnboardingScreenProps {
  title: string;
  sub?: string;
  children?: ReactNode;
  /** The footer action. A screen whose rows lead on by themselves (Choose a book) has none. */
  primaryLabel?: string;
  onPrimary?: () => void;
  primaryDisabled?: boolean;
  /** Shows Back in the header (and the flow takes the hardware back too). */
  onBack?: () => void;
  /** A line over the footer action: why it is unavailable, or what went wrong. */
  note?: string | null;
}

/**
 * Shared layout for every first-run screen (§05, interface-audit S16): the
 * shared Page, so the header (Back, then the title) comes first in focus
 * order, the body scrolls above the keyboard, and the footer action sits above
 * the keyboard and the bottom inset. Focus moves to the title when a screen opens.
 */
export function OnboardingScreen({ title, sub, children, primaryLabel, onPrimary, primaryDisabled, onBack, note }: OnboardingScreenProps) {
  const titleRef = useRef<Text>(null);
  // After layout and any transition, so the title exists to take focus.
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => focusOn(titleRef));
    return () => task.cancel();
  }, [title]);
  return (
    <Page
      header={<PageHeader title={title} onBack={onBack} titleRef={titleRef} />}
      footer={
        primaryLabel && onPrimary ? (
          <ActionBar note={note ?? undefined}>
            <ActionButton label={primaryLabel} onPress={onPrimary} disabled={primaryDisabled} />
          </ActionBar>
        ) : undefined
      }
    >
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      {children}
    </Page>
  );
}

const styles = StyleSheet.create({
  sub: {
    fontFamily: tokens.font.display,
    fontSize: 15,
    lineHeight: 22,
    color: tokens.color.ink60,
    marginBottom: tokens.space[4],
  },
});

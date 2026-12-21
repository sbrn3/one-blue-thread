import { Component, useCallback, useRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { logBootstrapError } from '../errors';
import type { Release } from '../whatsNew';
import { useAppearance } from './Appearance';
import { ActionButton } from './controls';
import { useMotion } from './motion';
import { focusOn } from './Page';
import { tokens } from './tokens';

interface WhatsNewPopupProps {
  /** The releases the reader hasn't seen, newest first. None: no card. */
  releases: readonly Release[];
  /** Close, hardware Back or a tap outside the card: the host marks them seen. */
  onClose: () => void;
}

/**
 * What's new after an update (whats-new-popup S01; mockup.html): a centred
 * card over the dimmed reading screen, in the current reading light. It is its
 * own window, so hardware Back reaches `onRequestClose` first. A fault inside
 * hides the card and leaves Read as it was.
 */
export function WhatsNewPopup({ releases, onClose }: WhatsNewPopupProps) {
  if (releases.length === 0) return null;
  return (
    <HideOnFault>
      <PopupCard releases={releases} onClose={onClose} />
    </HideOnFault>
  );
}

function PopupCard({ releases, onClose }: WhatsNewPopupProps) {
  const { palette } = useAppearance();
  const { reduced } = useMotion();
  const { height } = useWindowDimensions();
  const titleRef = useRef<Text>(null);
  const focusTitle = useCallback(() => focusOn(titleRef), []);
  return (
    <Modal visible transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose} onShow={focusTitle}>
      <View style={styles.centre}>
        <Pressable
          style={[StyleSheet.absoluteFill, styles.scrim]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close what's new"
        />
        <View
          accessibilityViewIsModal
          style={[styles.card, { maxHeight: height * 0.72, backgroundColor: palette.paper, borderColor: palette.rule }]}
        >
          <ScrollView contentContainerStyle={styles.content}>
            <Text ref={titleRef} accessibilityRole="header" style={[styles.title, { color: palette.ink }]}>
              What&apos;s new
            </Text>
            <View style={[styles.rule, { backgroundColor: palette.rule }]} />
            {releases.map((release) => (
              <View key={release.id} style={styles.release}>
                <Text style={[styles.id, { color: palette.muted }]}>{release.id}</Text>
                {release.lines.map((line, i) => (
                  <Text key={i} style={[styles.line, { color: palette.ink }]}>
                    · {line}
                  </Text>
                ))}
              </View>
            ))}
            <ActionButton label="Close" onPress={onClose} style={styles.close} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** A fault in the card hides it for this launch; the marker stays, so it returns next time. */
class HideOnFault extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    logBootstrapError(`What's new: ${error.message}`, info.componentStack ?? error.stack ?? null);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: tokens.space[6] },
  scrim: { backgroundColor: tokens.color.scrim },
  card: {
    width: '100%',
    maxWidth: 420,
    borderWidth: 1,
    borderRadius: tokens.radius.panel,
    overflow: 'hidden',
  },
  content: { padding: tokens.space[6], gap: tokens.space[4] },
  title: { fontFamily: tokens.font.scriptureDisplay, fontSize: 26, lineHeight: 32 },
  rule: { height: 1 },
  release: { gap: tokens.space[2] },
  id: { fontFamily: tokens.font.mono, fontSize: 12 },
  line: { fontFamily: tokens.font.display, fontSize: 15, lineHeight: 22 },
  close: { alignSelf: 'stretch' },
});

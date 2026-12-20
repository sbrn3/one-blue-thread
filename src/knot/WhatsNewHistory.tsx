import { StyleSheet, Text, View } from 'react-native';
import { unseenReleases, type Release } from '../whatsNew';
import { ActionButton } from '../ui/controls';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  unread: { borderBottomColor: p.rule },
  heading: { color: p.ink },
  id: { color: p.muted },
  line: { color: p.muted },
}));

interface WhatsNewHistoryProps {
  releases: readonly Release[];
  /** The newest release the reader has acknowledged (WHATS_NEW_SEEN_KEY), or null. */
  seenId: string | null;
  /** The reader's own "Mark as read". Nothing is acknowledged by opening or scrolling. */
  onAcknowledge: () => void;
}

/**
 * Updates (interface-audit S15): the releases the reader hasn't acknowledged
 * first, with an explicit Mark as read, then every note, newest first, so a
 * release is never lost.
 */
export function WhatsNewHistory({ releases, seenId, onAcknowledge }: WhatsNewHistoryProps) {
  const t = readerTone(useReaderPalette());
  const unread = unseenReleases(releases, seenId);
  const unreadIds = new Set(unread.map((r) => r.id));
  return (
    <View style={styles.wrap}>
      {unread.length > 0 ? (
        <View style={[styles.unread, t?.unread]}>
          <Text style={[styles.heading, t?.heading]}>New since you last looked</Text>
          {unread.map((release) => (
            <ReleaseNote key={release.id} release={release} />
          ))}
          <ActionButton label="Mark as read" variant="secondary" onPress={onAcknowledge} style={styles.ack} />
        </View>
      ) : (
        <Text style={[styles.line, t?.line]}>You&apos;re up to date.</Text>
      )}
      {releases
        .filter((r) => !unreadIds.has(r.id))
        .map((release) => (
          <ReleaseNote key={release.id} release={release} />
        ))}
    </View>
  );
}

function ReleaseNote({ release }: { release: Release }) {
  const t = readerTone(useReaderPalette());
  return (
    <View style={styles.release}>
      <Text style={[styles.id, t?.id]}>{release.id}</Text>
      {release.lines.map((line, i) => (
        <Text key={i} style={[styles.line, t?.line]}>
          · {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: tokens.space[3] },
  unread: {
    gap: tokens.space[2],
    paddingBottom: tokens.space[3],
    borderBottomWidth: 1,
    borderBottomColor: tokens.color.ink15,
  },
  heading: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 14,
    color: tokens.color.ink,
  },
  ack: { alignSelf: 'flex-start' },
  release: { gap: tokens.space[1] },
  id: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    letterSpacing: 1.5,
    color: tokens.color.ink40,
  },
  line: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    lineHeight: 18,
    color: tokens.color.ink60,
  },
});

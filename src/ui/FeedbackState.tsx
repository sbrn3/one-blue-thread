import { type ReactNode, useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { ActionButton } from './controls';
import { byPalette, useReaderPalette } from './readerPalette';
import { tokens } from './tokens';

const readerTone = byPalette((p) => ({
  fill: { backgroundColor: p.paper },
  title: { color: p.ink },
  message: { color: p.muted },
  spinner: p.accent,
}));

export type FeedbackKind = 'pending' | 'empty' | 'error';

interface FeedbackStateProps {
  kind: FeedbackKind;
  /** What is happening or what happened, in plain words. */
  title: string;
  /** Calm, already-allowlisted copy — never raw error text/stack traces. */
  message?: string;
  /** The way forward: Retry for an error, the next step for an empty state. */
  action?: { label: string; onPress: () => void; busy?: boolean };
  /**
   * The context the state belongs to (the search query, the unsaved form) stays
   * on screen above it, so a retry never costs the reader what they typed.
   */
  children?: ReactNode;
  /** Fill the page (the root fallback) or sit inline among other content. */
  fill?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Pending, empty and failed states, one primitive (docs/plans/interface-audit
 * S02). Each is told apart by its words and a mark (spinner, or none), never
 * by colour alone. The outcome is announced once when the kind or title
 * changes. Presentational only — no database/service import, so it can render
 * even when the thing that failed was constructing those services.
 */
export function FeedbackState({ kind, title, message, action, children, fill = false, style }: FeedbackStateProps) {
  const t = readerTone(useReaderPalette());
  useEffect(() => {
    // Pending is transient and stays silent; empty and error are announced
    // here and only here (no alert role as well, which would say it twice).
    if (kind === 'pending') return;
    AccessibilityInfo.announceForAccessibility(message ? `${title}. ${message}` : title);
  }, [kind, title, message]);

  return (
    <View style={[fill ? [styles.fill, t?.fill] : styles.inline, style]}>
      {children}
      <View style={styles.state} accessibilityRole="summary">
        {kind === 'pending' ? <ActivityIndicator size="small" color={t?.spinner ?? tokens.color.thread} /> : null}
        <Text style={[styles.title, t?.title]}>{title}</Text>
        {message ? <Text style={[styles.message, t?.message]}>{message}</Text> : null}
        {action ? (
          <ActionButton
            label={action.label}
            onPress={action.onPress}
            busy={action.busy}
            variant={kind === 'error' ? 'primary' : 'secondary'}
            style={styles.action}
          />
        ) : null}
      </View>
    </View>
  );
}

interface ErrorStateProps {
  /** Calm, already-allowlisted copy — never raw error text/stack traces. */
  message: string;
  onRetry: () => void;
  title?: string;
}

/** The root-level "no route is blank" fallback (docs/plans/app-quality-foundations). */
export function ErrorState({ message, onRetry, title = 'Couldn’t load today’s reading' }: ErrorStateProps) {
  return <FeedbackState kind="error" fill title={title} message={message} action={{ label: 'Retry', onPress: onRetry }} />;
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    justifyContent: 'center',
    padding: tokens.space[8],
    backgroundColor: tokens.color.paper,
  },
  inline: {
    paddingVertical: tokens.space[6],
  },
  state: {
    alignItems: 'center',
    gap: tokens.space[3],
  },
  title: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 19,
    color: tokens.color.ink,
    textAlign: 'center',
  },
  message: {
    fontFamily: tokens.font.display,
    fontSize: 15,
    color: tokens.color.ink60,
    textAlign: 'center',
  },
  action: {
    marginTop: tokens.space[2],
  },
});

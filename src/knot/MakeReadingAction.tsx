import { type ReactNode, useEffect, useRef, useState } from 'react';
import { InteractionManager, StyleSheet, Text, View } from 'react-native';
import type { Place } from '../library/search';
import { makeReading, previewReadingChange, type ReadingChangePreview } from '../state/session';
import { ActionButton } from '../ui/controls';
import type { LineIconName } from '../ui/LineIcon';
import { focusOn } from '../ui/Page';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  changeTitle: { color: p.ink },
  changeText: { color: p.muted },
  confirm: { borderColor: p.rule },
}));

type ReadingChange =
  | { step: 'idle' }
  | { step: 'confirm'; preview: Extract<ReadingChangePreview, { ok: true }> }
  | { step: 'saving' }
  | { step: 'done'; message: string }
  | { step: 'failed'; message: string };

interface MakeReadingActionProps {
  /** The chapter that becomes the reading. */
  target: Place;
  /** The idle button's text ("Make this my reading", "Continue 1 Peter at chapter 3"). */
  label: string;
  /** A change of key returns the action to idle and drops a result still on its way. */
  resetKey: string;
  /** The page's main action (a book's page): a primary button, and the confirm set across the page. Else a secondary button, centred. */
  primary?: boolean;
  icon?: LineIconName;
  /** Shown under the idle button only (a book's page: "Read another book"). */
  idleExtra?: ReactNode;
  /** After a successful change, with its success line, so a page that changes shape can still say it. */
  onDone?: (when: 'today' | 'next', message: string) => void;
}

/**
 * Making a chapter the reading (interface-audit S14, lifted from the chapter
 * page in change-book S01): idle → confirm (with what it does, the queue
 * included) → saving → done or failed. It goes through the session's
 * validated command, so nothing is written before "Read it today" or "Read it
 * next", and a stale preview is refused by its token.
 */
export function MakeReadingAction({ target, label, resetKey, primary = false, icon, idleExtra, onDone }: MakeReadingActionProps) {
  const t = readerTone(useReaderPalette());
  const { book, chapter } = target;
  const [change, setChange] = useState<ReadingChange>({ step: 'idle' });
  // A result belongs to the page that asked for it: one arriving after the page moved on is dropped.
  const changeKey = useRef(resetKey);
  changeKey.current = resetKey;
  const titleRef = useRef<Text>(null);
  useEffect(() => {
    setChange({ step: 'idle' });
  }, [resetKey]);
  // TalkBack lands on the question when the confirm opens: deferred like OnboardingScreen, so the
  // question is mounted first (the device logged "Unable to find viewState" on an immediate call).
  useEffect(() => {
    if (change.step !== 'confirm') return;
    const task = InteractionManager.runAfterInteractions(() => focusOn(titleRef));
    return () => task.cancel();
  }, [change.step]);
  const askToMakeReading = () => {
    const preview = previewReadingChange({ book, chapter });
    setChange(preview.ok ? { step: 'confirm', preview } : { step: 'failed', message: preview.message });
  };
  const confirmMakeReading = () => {
    if (change.step !== 'confirm') return;
    const { label: place, when } = change.preview;
    const key = resetKey;
    setChange({ step: 'saving' });
    void makeReading({ book, chapter }, change.preview.token)
      .then((result) => {
        if (changeKey.current !== key) return;
        if (!result.ok) {
          setChange({ step: 'failed', message: result.message });
          return;
        }
        const message = when === 'today' ? `${place} is now today’s reading. It’s waiting on Read.` : `${place} opens on your next reading day.`;
        setChange({ step: 'done', message });
        onDone?.(when, message);
      })
      .catch(() => {
        if (changeKey.current !== key) return;
        setChange({ step: 'failed', message: `Couldn’t make ${place} your reading. Nothing was changed.` });
      });
  };
  const textStyle = [styles.changeText, primary && styles.pageText, t?.changeText];
  return (
    <View style={primary ? styles.page : styles.change}>
      {change.step === 'idle' && (
        <>
          <ActionButton label={label} variant={primary ? 'primary' : 'secondary'} icon={icon} onPress={askToMakeReading} />
          {idleExtra}
        </>
      )}
      {change.step === 'confirm' && (
        <>
          <View style={primary ? [styles.confirm, t?.confirm] : styles.confirmPlain}>
            <Text ref={titleRef} style={[styles.changeTitle, primary && styles.pageText, t?.changeTitle]} accessibilityRole="header">
              {change.preview.when === 'today'
                ? `Make ${change.preview.label} today’s reading?`
                : `Make ${change.preview.label} your next reading?`}
            </Text>
            {change.preview.effects.map((line) => (
              <Text key={line} style={textStyle}>
                {line}
              </Text>
            ))}
          </View>
          <ActionButton
            label={change.preview.when === 'today' ? 'Read it today' : 'Read it next'}
            onPress={confirmMakeReading}
          />
          <ActionButton label="Cancel" variant="link" onPress={() => setChange({ step: 'idle' })} />
        </>
      )}
      {change.step === 'saving' && <ActionButton label="Changing the reading" onPress={() => undefined} busy disabled />}
      {(change.step === 'done' || change.step === 'failed') && (
        <>
          <Text style={textStyle} accessibilityLiveRegion="polite">
            {change.message}
          </Text>
          {change.step === 'failed' ? <ActionButton label="Try again" variant="link" onPress={askToMakeReading} /> : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  change: { alignItems: 'center', gap: tokens.space[2], marginTop: tokens.space[6], paddingHorizontal: 32 },
  /** On a book's page: the action spans the page, as "Continue" does, and the confirm sits between rules (mockup frame 2). */
  page: { gap: tokens.space[2] },
  confirmPlain: { alignItems: 'center', gap: tokens.space[2] },
  confirm: {
    gap: tokens.space[2],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: tokens.color.ink15,
    paddingVertical: tokens.space[3],
  },
  changeTitle: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 16,
    color: tokens.color.ink,
    textAlign: 'center',
  },
  changeText: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    lineHeight: 20,
    color: tokens.color.ink60,
    textAlign: 'center',
  },
  pageText: { textAlign: 'left' },
});

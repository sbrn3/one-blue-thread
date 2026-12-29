import { useRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppearance } from './Appearance';
import { IconButton } from './controls';
import { LineIcon, type LineIconName } from './LineIcon';
import { usePaneFocusable } from './paneFocus';
import { Sheet } from './Sheet';
import { SwitchRow } from './SwitchRow';
import { LIGHT_NAMES, tokens, type LightChoice, type LightPalette } from './tokens';

// study-notes S03 (plates C03–C09): every reading option on one short sheet,
// docked over the lower page, so each change shows on the page at once. The
// text size, the reading light, then what is drawn on the page. No Done: a
// choice is kept the moment it is made, and Close (or Back) only lowers it.

const LIGHT_LABEL: Record<LightChoice, string> = { auto: 'Auto', dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Night' };
/** The reading lights' sky icons (the mockup's `lightIcons`). */
const LIGHT_ICON: Record<LightChoice, LineIconName> = {
  auto: 'skyAuto',
  dawn: 'skyDawn',
  day: 'skyDay',
  dusk: 'skyDusk',
  night: 'skyNight',
};
/** One name per entry of tokens.reading.scale. */
const SIZE_LABEL = ['Small', 'Standard', 'Large', 'Largest'];
/** The four As, drawn at the mockup's sizes. */
const SIZE_SAMPLE = [17, 21, 25, 30];

function toneFor(p: LightPalette) {
  return {
    sheet: { backgroundColor: p.paper, borderColor: p.accent },
    handle: { backgroundColor: p.rule },
    ink: { color: p.ink },
    muted: { color: p.muted },
    group: { borderColor: p.edge },
    cell: { borderColor: p.rule },
    selected: { backgroundColor: p.accent },
    onAccent: { color: p.onAccent },
  };
}

/** Maximum height of Reading options as a share of window height. */
export const OPTIONS_MAX = 0.85;

export function ReadingOptions() {
  const a = useAppearance();
  const p = a.palette;
  const t = toneFor(p);
  const titleRef = useRef<Text>(null);
  const insets = useSafeAreaInsets();
  const sizeName = SIZE_LABEL[a.scaleIndex] ?? String(a.scaleIndex + 1);
  const lightCaption = a.light === 'auto' ? `Follows the time, ${LIGHT_LABEL[a.resolved].toLowerCase()} now` : 'Stays until you change it';

  return (
    <Sheet
      inTree
      docked
      visible={a.pickerOpen}
      maxHeightRatio={OPTIONS_MAX}
      onRequestClose={a.closePicker}
      initialFocusRef={titleRef}
      statusBar={a.resolved === 'night' ? 'light' : 'dark'}
    >
      <View style={[styles.sheet, t.sheet]}>
        <View style={[styles.handle, t.handle]} importantForAccessibility="no" accessibilityElementsHidden />
        <View style={styles.head}>
          <Text ref={titleRef} accessibilityRole="header" style={[styles.title, t.ink]}>
            Reading options
          </Text>
          <IconButton accessibilityLabel="Close reading options" onPress={a.closePicker}>
            <LineIcon name="close" color={p.ink} />
          </IconButton>
        </View>
        {/* Scrolls when the system font scale makes it taller than the sheet's cap. */}
        <ScrollView style={styles.scroller} contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}>
          <View style={styles.labelRow}>
            <Text style={[styles.label, t.ink]}>Text size</Text>
            <Text style={[styles.caption, t.muted]}>{sizeName}</Text>
          </View>
          <View style={[styles.group, t.group]} accessibilityRole="radiogroup" accessibilityLabel="Text size">
            {tokens.reading.scale.map((_, i) => (
              <Segment
                key={i}
                label={SIZE_LABEL[i] ?? String(i + 1)}
                selected={a.scaleIndex === i}
                first={i === 0}
                onPress={() => a.setScale(i)}
                tone={t}
              >
                <Text style={[styles.sample, { fontSize: SIZE_SAMPLE[i], lineHeight: SIZE_SAMPLE[i] + 6 }, a.scaleIndex === i ? t.onAccent : t.ink]}>A</Text>
              </Segment>
            ))}
          </View>

          <View style={[styles.labelRow, styles.section]}>
            <Text style={[styles.label, t.ink]}>Reading light</Text>
            <Text style={[styles.caption, styles.shrink, t.muted]}>{lightCaption}</Text>
          </View>
          <View style={[styles.group, t.group]} accessibilityRole="radiogroup" accessibilityLabel="Reading light">
            {LIGHT_NAMES.map((choice, i) => {
              const selected = a.light === choice;
              return (
                <Segment key={choice} label={LIGHT_LABEL[choice]} selected={selected} first={i === 0} onPress={() => a.setLight(choice)} tone={t}>
                  <LineIcon name={LIGHT_ICON[choice]} color={selected ? p.onAccent : p.ink} />
                  <Text style={[styles.lightName, selected ? [styles.bold, t.onAccent] : t.ink]} numberOfLines={1}>
                    {LIGHT_LABEL[choice]}
                  </Text>
                </Segment>
              );
            })}
          </View>

          <Text style={[styles.label, styles.section, styles.pageLabel, t.ink]}>On the page</Text>
          <View style={[styles.ruled, t.cell]}>
            <SwitchRow
              label="Note marks"
              detail="Under verses with their own note"
              value={a.noteMarks}
              onToggle={a.setNoteMarks}
              leading={
                <View style={styles.markSample}>
                  <Text style={[styles.markNum, { color: p.initial }]} numberOfLines={1} adjustsFontSizeToFit>
                    9
                  </Text>
                  <View style={[styles.markBar, { backgroundColor: p.accent }]} />
                </View>
              }
            />
          </View>
          <View style={[styles.ruled, t.cell]}>
            <SwitchRow
              label="Dictionary words"
              detail="Coloured words you can tap"
              value={a.dictionaryWords}
              onToggle={a.setDictionaryWords}
              leading={
                <Text style={[styles.wordSample, { color: p.accent }]} numberOfLines={1} adjustsFontSizeToFit>
                  word
                </Text>
              }
            />
          </View>
          <View style={[styles.ruled, t.cell]}>
            <SwitchRow
              label="Artwork"
              detail="The engraving above each chapter"
              value={a.artwork}
              onToggle={a.setArtwork}
              leading={<LineIcon name="read" color={p.accent} />}
            />
          </View>
          <View style={[styles.ruled, t.cell]}>
            <SwitchRow
              label="Reduce motion"
              detail="Your phone’s setting counts too"
              value={a.reduceMotion}
              onToggle={a.setReduceMotion}
              leading={<LineIcon name="pause" color={p.accent} />}
            />
          </View>
        </ScrollView>
      </View>
    </Sheet>
  );
}

/** One choice in a ruled row of choices: a radio, at least tokens.control.minTarget tall. */
function Segment({
  label,
  selected,
  first,
  onPress,
  tone,
  children,
}: {
  label: string;
  selected: boolean;
  first: boolean;
  onPress: () => void;
  tone: ReturnType<typeof toneFor>;
  children: ReactNode;
}) {
  const focusable = usePaneFocusable();
  return (
    <Pressable
      onPress={onPress}
      focusable={focusable}
      accessible={focusable}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [
        styles.segment,
        !first && [styles.divided, tone.cell],
        selected && tone.selected,
        pressed && !selected && styles.pressed,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The verse sheet's frame (VerseContextSheet): a small radius under a 3 dp accent top edge, and a grab handle.
  sheet: {
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderTopWidth: 3,
    flexShrink: 1,
  },
  handle: { alignSelf: 'center', width: 38, height: 3, borderRadius: 2, marginTop: 10 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 24,
    paddingRight: 14,
    paddingTop: 6,
  },
  title: { flex: 1, fontFamily: tokens.font.scriptureDisplay, fontSize: 32, lineHeight: 38, fontWeight: '500', letterSpacing: -1 },
  scroller: { flexShrink: 1 },
  content: { paddingHorizontal: 24, paddingTop: 12 },
  section: { marginTop: 18 },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 10 },
  label: { fontFamily: tokens.font.display, fontWeight: '600', fontSize: 15, lineHeight: 21 },
  pageLabel: { marginBottom: 10 },
  caption: { fontFamily: tokens.font.display, fontSize: 14, lineHeight: 20, textAlign: 'right' },
  shrink: { flexShrink: 1 },
  group: { flexDirection: 'row', borderWidth: 1, borderRadius: 4, overflow: 'hidden' },
  segment: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  divided: { borderLeftWidth: 1 },
  pressed: { opacity: 0.7 },
  sample: { fontFamily: tokens.font.scripture },
  lightName: { fontFamily: tokens.font.display, fontSize: 13, lineHeight: 18 },
  bold: { fontFamily: tokens.font.display, fontWeight: '700' },
  ruled: { borderTopWidth: 1, paddingVertical: 4 },
  markSample: { alignItems: 'center' },
  markNum: {
    fontFamily: tokens.font.mono,
    fontSize: tokens.reading.hangingNumber.fontSize,
    lineHeight: tokens.reading.hangingNumber.lineHeight,
  },
  markBar: { width: 8, height: 2.5, marginTop: 1 },
  wordSample: { fontFamily: tokens.font.scripture, fontSize: 16, lineHeight: 20 },
});

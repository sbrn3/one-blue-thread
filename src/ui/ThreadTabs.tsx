import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { usePaneFocusable } from './paneFocus';
import { PressThread } from './PageSlide';
import { byPalette, useReaderPalette } from './readerPalette';
import { tokens } from './tokens';

const readerTone = byPalette((p) => ({
  bar: { borderTopColor: p.rule },
  label: { color: p.muted },
  labelSelected: { color: p.accent },
  badge: { color: p.mark },
  focused: { outlineColor: p.focus },
  pressed: { backgroundColor: p.soft },
  ribbon: p.mark,
}));

// The edition's four places (docs/plans/interface-audit S04; prayer-list S03):
// Read, Memory, Pray and Library, along the foot of a page. The selected tab hangs a bookmark
// ribbon from the rule and is set in the weft's blue and a heavier weight, so
// selection is never colour alone. The Memory badge shows a real due count or
// nothing; Pray, Read and Library carry none. Focused recall draws no tab
// bar: its caller leaves this out.

export type ThreadTab = 'read' | 'memory' | 'pray' | 'library';

const TABS: readonly { key: ThreadTab; label: string }[] = [
  { key: 'read', label: 'Read' },
  { key: 'memory', label: 'Memory' },
  { key: 'pray', label: 'Pray' },
  { key: 'library', label: 'Library' },
];

export interface ThreadTabsProps {
  selected: ThreadTab;
  /** Called with the pressed tab, including the selected one (its caller may return it to the top). */
  onSelect: (tab: ThreadTab) => void;
  /** Cards due now. Zero or absent draws no badge. */
  dueCount?: number;
}

export function ThreadTabs({ selected, onSelect, dueCount = 0 }: ThreadTabsProps) {
  const t = readerTone(useReaderPalette());
  return (
    <View style={[styles.bar, t?.bar]} accessibilityRole="tablist">
      {TABS.map(({ key, label }) => (
        <Tab
          key={key}
          label={label}
          selected={key === selected}
          badge={key === 'memory' && dueCount > 0 ? dueCount : null}
          onPress={() => onSelect(key)}
        />
      ))}
    </View>
  );
}

interface TabProps {
  label: string;
  selected: boolean;
  badge: number | null;
  onPress: () => void;
}

function Tab({ label, selected, badge, onPress }: TabProps) {
  const [focused, setFocused] = useState(false);
  const t = readerTone(useReaderPalette());
  // small-bugs S03 (issue 128): no keyboard focus while an in-tree sheet covers the screen.
  const paneFocusable = usePaneFocusable();
  const spoken = badge === null ? label : badge === 1 ? `${label}, 1 card due` : `${label}, ${badge} cards due`;
  return (
    <Pressable
      onPress={onPress}
      focusable={paneFocusable}
      collapsable={false} accessible={paneFocusable}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityRole="tab"
      accessibilityLabel={spoken}
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.tab, pressed && [styles.pressed, t?.pressed], focused && [styles.focused, t?.focused]]}
    >
      {({ pressed }) => (
        <>
          {/* Selection stays with the committed tab: a press only tints its target and draws the contact thread. */}
          <View style={styles.ribbonSlot}>{selected ? <Ribbon color={t?.ribbon ?? tokens.color.madder} /> : null}</View>
          <View style={styles.labelRow}>
            {/* small-bugs S04 (issue 121): at large font scale a label shrinks to fit its tab, never splits. */}
            <Text
              style={[styles.label, t?.label, selected && styles.labelSelected, (selected || pressed) && [styles.labelPressed, t?.labelSelected]]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
            >
              {label}
            </Text>
            {badge !== null ? <Text style={[styles.badge, t?.badge]}>{badge}</Text> : null}
          </View>
          <PressThread pressed={pressed} />
        </>
      )}
    </Pressable>
  );
}

function Ribbon({ color }: { color: string }) {
  return (
    <Svg width={12} height={16} viewBox="0 0 12 16" accessibilityElementsHidden importantForAccessibility="no">
      <Path d="M0 0h12v16l-6-4.5L0 16z" fill={color} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: tokens.color.edge,
    paddingHorizontal: tokens.space[3],
    paddingBottom: tokens.space[2],
  },
  tab: {
    flex: 1,
    minHeight: tokens.control.minTarget + tokens.space[3],
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  // Contact (page-transitions S01, mockup `.touch`): the weft's soft tint at once, no fade.
  pressed: { backgroundColor: tokens.color.dyeSoft },
  focused: {
    outlineWidth: 2,
    outlineStyle: 'solid',
    outlineColor: tokens.color.focus,
    outlineOffset: -2,
  },
  // The ribbon hangs from the rule; unselected tabs keep the same space, so labels never jump.
  ribbonSlot: { height: 16 },
  labelRow: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: tokens.space[1] },
  // flexShrink lets a large label give way to the due badge; at the default scale it never shrinks.
  label: {
    flexShrink: 1,
    fontFamily: tokens.font.scripture,
    fontSize: 19,
    lineHeight: 24,
    color: tokens.color.ink60,
    textAlign: 'center',
  },
  labelSelected: {
    fontFamily: tokens.font.scripture,
    color: tokens.color.thread,
    fontWeight: '600',
  },
  labelPressed: { color: tokens.color.thread },
  badge: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 10,
    lineHeight: 12,
    marginLeft: 2,
    color: tokens.color.madder,
  },
});

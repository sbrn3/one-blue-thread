import { type ReactNode, type Ref, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { byPalette, useReaderPalette } from './readerPalette';
import { tokens } from './tokens';

// Shared accessible primitives (docs/plans/app-quality-foundations). Each
// owns accessibilityRole/State, a 44pt floor, pressed/disabled/busy styling,
// and label wrapping — no business logic. Call sites keep their own copy and
// callbacks; only the Pressable/Text plumbing moves here.
//
// interface-audit S02 normalises the states across every control: pressed,
// selected, disabled, busy and focus all look different, and none is shown by
// colour alone (a check, a spinner, a written error or a weight change goes
// with it). Labels never clip: controls grow taller as their text wraps.

const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

// On the reader (S11b) every control takes the reading light's palette; the
// overlay sits after the fixed style, and off the reader it is null.
const readerTone = byPalette((p) => ({
  focus: { outlineColor: p.focus },
  action: {
    primary: { base: { backgroundColor: p.ink }, pressed: { backgroundColor: p.accent }, label: { color: p.paper } },
    secondary: { base: { borderColor: p.ink }, pressed: { borderColor: p.accent }, label: { color: p.ink } },
    quiet: { base: { backgroundColor: p.rule }, pressed: { backgroundColor: p.rule }, label: { color: p.ink } },
    link: { base: {}, pressed: {}, label: { color: p.muted } },
  } as Partial<Record<ActionVariant, { base: ViewStyle; pressed: ViewStyle; label: TextStyle }>>,
  // An unpicked chip and a quiet button sit on the rule tone, as they sat on ink15.
  chip: { backgroundColor: p.rule },
  chipSelected: { backgroundColor: p.accent },
  chipLabel: { color: p.ink },
  onAccent: { color: p.onAccent },
  check: p.onAccent,
  iconSelected: { backgroundColor: p.soft, borderColor: p.accent },
  row: { borderBottomColor: p.rule },
  ink: { color: p.ink },
  mark: { color: p.mark },
  muted: { color: p.muted },
  glyph: p.muted,
  glyphDanger: p.mark,
  input: { borderColor: p.edge, color: p.ink },
  inputError: { borderColor: p.mark },
  placeholder: p.muted,
}));

/** Keyboard and switch-access focus, drawn as an outline ring. */
function useFocusRing() {
  const [focused, setFocused] = useState(false);
  return { focused, onFocus: () => setFocused(true), onBlur: () => setFocused(false) };
}

function Glyph({ d, color, size = 16 }: { d: string; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={d} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const CHECK = 'm4 12 5 5L20 6';
const NEXT = 'm9 5 7 7-7 7';

function Check({ color }: { color: string }) {
  return <Glyph d={CHECK} color={color} size={15} />;
}

type ActionVariant = 'primary' | 'secondary' | 'quiet' | 'link' | 'reversed';

interface ActionButtonProps {
  label: string;
  onPress: () => void;
  variant?: ActionVariant;
  disabled?: boolean;
  busy?: boolean;
  accessibilityHint?: string;
  /** Opt in only where the larger tap area can't overlap a neighbouring target. */
  hitSlop?: boolean;
  style?: StyleProp<ViewStyle>;
  /** The opener ref a layer returns focus to (see useFocusReturn in ./Page). */
  ref?: Ref<View>;
}

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  busy = false,
  accessibilityHint,
  hitSlop = false,
  style,
  ref,
}: ActionButtonProps) {
  const ring = useFocusRing();
  const isDisabled = disabled || busy;
  const v = variantStyles[variant];
  const t = readerTone(useReaderPalette());
  const tv = t?.action[variant];
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      disabled={isDisabled}
      hitSlop={hitSlop ? HIT_SLOP : undefined}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy }}
      style={({ pressed }) => [
        styles.actionBase,
        v.base,
        tv?.base,
        pressed && !isDisabled && [v.pressed, tv?.pressed],
        isDisabled && styles.disabled,
        ring.focused && (variant === 'reversed' ? styles.focusedOnReview : [styles.focused, t?.focus]),
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={(tv?.label.color ?? v.label.color) as string} /> : null}
      <Text style={[styles.actionLabel, v.label, tv?.label]}>{label}</Text>
    </Pressable>
  );
}

interface ChoiceChipProps {
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/** A single choice in a row of mutually exclusive options — grade/Likert/weekday rows. */
export function ChoiceChip({ label, onPress, selected = false, disabled = false, accessibilityHint, style }: ChoiceChipProps) {
  const ring = useFocusRing();
  const t = readerTone(useReaderPalette());
  return (
    <Pressable
      onPress={onPress}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.chip,
        t?.chip,
        selected && [styles.chipSelected, t?.chipSelected],
        pressed && !disabled && styles.chipPressed,
        disabled && styles.disabled,
        ring.focused && [styles.focused, t?.focus],
        style,
      ]}
    >
      {selected && <Check color={t?.check ?? tokens.color.paper} />}
      <Text style={[styles.chipLabel, t?.chipLabel, selected && [styles.chipLabelSelected, t?.onAccent]]}>{label}</Text>
    </Pressable>
  );
}

interface IconButtonProps {
  /** Required — this control has no visible label, so the accessible name comes from here. */
  accessibilityLabel: string;
  onPress: () => void;
  children: ReactNode;
  disabled?: boolean;
  /** A toggle that is on: drawn with a soft fill and an edge, never the tint alone. */
  selected?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  /** The opener ref a layer returns focus to (see useFocusReturn in ./Page). */
  ref?: Ref<View>;
}

/** An icon/glyph-only control — close, dismiss, disclosure toggles. */
export function IconButton({
  accessibilityLabel,
  onPress,
  children,
  disabled = false,
  selected,
  accessibilityHint,
  style,
  ref,
}: IconButtonProps) {
  const ring = useFocusRing();
  const t = readerTone(useReaderPalette());
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      disabled={disabled}
      hitSlop={HIT_SLOP}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected === undefined ? { disabled } : { disabled, selected }}
      style={({ pressed }) => [
        styles.iconButton,
        selected && [styles.iconSelected, t?.iconSelected],
        pressed && !disabled && styles.iconButtonPressed,
        disabled && styles.disabled,
        ring.focused && [styles.focused, t?.focus],
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

interface RuledRowProps {
  title: string;
  /** A second, quieter line. Wraps; never truncated. */
  detail?: string;
  onPress: () => void;
  /** A leading glyph; decorative, so it is hidden from screen readers by the caller. */
  icon?: ReactNode;
  /** Danger rows are coloured, so their title must also say what they do. */
  tone?: 'default' | 'danger';
  disabled?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  /** The opener ref a layer returns focus to (see useFocusReturn in ./Page). */
  ref?: Ref<View>;
}

/** A full-width row on a hairline rule with a trailing chevron — Settings, lists, menus. */
export function RuledRow({ title, detail, onPress, icon, tone = 'default', disabled = false, accessibilityHint, style, ref }: RuledRowProps) {
  const ring = useFocusRing();
  const danger = tone === 'danger';
  const t = readerTone(useReaderPalette());
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.row,
        t?.row,
        pressed && !disabled && styles.rowPressed,
        disabled && styles.disabled,
        ring.focused && [styles.focused, t?.focus],
        style,
      ]}
    >
      {icon}
      <View style={styles.rowCopy}>
        <Text style={[styles.rowTitle, t?.ink, danger && [styles.rowDanger, t?.mark]]}>{title}</Text>
        {detail ? <Text style={[styles.rowDetail, t?.muted]}>{detail}</Text> : null}
      </View>
      <Glyph d={NEXT} color={danger ? (t?.glyphDanger ?? tokens.color.madder) : (t?.glyph ?? tokens.color.ink60)} />
    </Pressable>
  );
}

interface LabelledFieldProps extends Omit<TextInputProps, 'style' | 'accessibilityLabel' | 'accessibilityHint'> {
  /** Visible label, and the field's accessible name. */
  label: string;
  hint?: string;
  /** Written out under the field; the input keeps its value. */
  error?: string;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

/** A text field with its label above and its hint or error below. */
export function LabelledField({ label, hint, error, style, inputStyle, multiline, onFocus, onBlur, ...input }: LabelledFieldProps) {
  const ring = useFocusRing();
  const t = readerTone(useReaderPalette());
  return (
    <View style={[styles.field, style]}>
      <Text style={[styles.fieldLabel, t?.ink]} importantForAccessibility="no" accessibilityElementsHidden>
        {label}
      </Text>
      <TextInput
        {...input}
        multiline={multiline}
        onFocus={(e) => {
          ring.onFocus();
          onFocus?.(e);
        }}
        onBlur={(e) => {
          ring.onBlur();
          onBlur?.(e);
        }}
        accessibilityLabel={label}
        accessibilityHint={error ? `Error: ${error}` : hint}
        placeholderTextColor={t?.placeholder ?? tokens.color.ink40}
        style={[
          styles.input,
          t?.input,
          multiline && styles.inputMultiline,
          error ? [styles.inputError, t?.inputError] : null,
          ring.focused && [styles.focused, t?.focus],
          inputStyle,
        ]}
      />
      {error ? <Text style={[styles.fieldError, t?.mark]} accessibilityLiveRegion="polite">{error}</Text> : hint ? <Text style={[styles.fieldHint, t?.muted]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  actionBase: {
    minHeight: tokens.control.minTarget,
    minWidth: tokens.control.minTarget,
    paddingHorizontal: tokens.space[6],
    paddingVertical: tokens.space[3],
    flexDirection: 'row',
    gap: tokens.space[2],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.pill,
    flexShrink: 1,
  },
  actionLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 14,
    textAlign: 'center',
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  disabled: {
    opacity: 0.4,
  },
  focused: {
    outlineWidth: 2,
    outlineStyle: 'solid',
    outlineColor: tokens.color.focus,
    outlineOffset: 2,
  },
  focusedOnReview: {
    outlineWidth: 2,
    outlineStyle: 'solid',
    outlineColor: tokens.color.foil,
    outlineOffset: 2,
  },
  chip: {
    minHeight: tokens.control.minTarget,
    minWidth: tokens.control.minTarget,
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[2],
    flexDirection: 'row',
    gap: tokens.space[1],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.color.ink15,
  },
  chipSelected: {
    backgroundColor: tokens.color.thread,
  },
  chipPressed: {
    opacity: 0.8,
  },
  chipLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 13,
    color: tokens.color.ink,
    textAlign: 'center',
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  chipLabelSelected: {
    fontFamily: tokens.font.display,
    color: tokens.color.paper,
    fontWeight: '700',
  },
  iconButton: {
    minHeight: tokens.control.minTarget,
    minWidth: tokens.control.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.pill,
  },
  iconSelected: {
    backgroundColor: tokens.color.dyeSoft,
    borderWidth: 1,
    borderColor: tokens.color.thread,
  },
  iconButtonPressed: {
    opacity: 0.7,
  },
  row: {
    minHeight: tokens.control.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    paddingVertical: tokens.space[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: tokens.color.ink15,
  },
  rowPressed: {
    backgroundColor: tokens.color.markSoft,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: tokens.space[1],
  },
  rowTitle: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 15,
    color: tokens.color.ink,
  },
  rowDanger: {
    color: tokens.color.madder,
  },
  rowDetail: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    color: tokens.color.ink60,
  },
  field: {
    gap: tokens.space[2],
  },
  fieldLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 15,
    color: tokens.color.ink,
  },
  input: {
    minHeight: tokens.control.minTarget,
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[3],
    borderWidth: 1,
    borderColor: tokens.color.edge,
    borderRadius: tokens.radius.input,
    fontFamily: tokens.font.display,
    fontSize: 16,
    color: tokens.color.ink,
  },
  inputMultiline: {
    minHeight: tokens.control.minTarget * 2,
    textAlignVertical: 'top',
  },
  inputError: {
    borderWidth: 2,
    borderColor: tokens.color.madder,
  },
  fieldHint: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    color: tokens.color.ink60,
  },
  fieldError: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 13,
    color: tokens.color.madder,
  },
});

const variantStyles: Record<ActionVariant, { base: ViewStyle; pressed: ViewStyle; label: TextStyle }> = {
  primary: {
    base: { backgroundColor: tokens.color.ink },
    pressed: { backgroundColor: tokens.color.thread },
    label: { color: tokens.color.paper },
  },
  secondary: {
    base: { backgroundColor: 'transparent', borderWidth: 1, borderColor: tokens.color.ink },
    pressed: { borderColor: tokens.color.thread },
    label: { color: tokens.color.ink },
  },
  quiet: {
    base: { backgroundColor: tokens.color.ink15 },
    pressed: { backgroundColor: tokens.color.ink15, opacity: 0.8 },
    label: { color: tokens.color.ink },
  },
  link: {
    base: { backgroundColor: 'transparent', paddingHorizontal: tokens.space[2] },
    pressed: { opacity: 0.7 },
    label: { fontFamily: tokens.font.display, color: tokens.color.ink40, textDecorationLine: 'underline', fontWeight: '600' },
  },
  // The memory review's call to action: a cream fill on the review ground.
  reversed: {
    base: { backgroundColor: tokens.color.reversed, borderRadius: tokens.radius.panel },
    pressed: { opacity: 0.85 },
    label: { color: tokens.color.reviewInk },
  },
};

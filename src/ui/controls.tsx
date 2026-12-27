import { type ReactElement, type ReactNode, type Ref, useCallback, useRef, useState } from 'react';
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
import { FlowArrow, LineIcon, type LineIconName } from './LineIcon';
import { PressThread } from './PageSlide';
import { usePaneFocusable } from './paneFocus';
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
  // The reading light's accent stands in for the weft: blue by day, gold at night.
  action: {
    primary: { base: { backgroundColor: p.accent }, pressed: { opacity: 0.85 }, label: { color: p.onAccent } },
    secondary: { base: { borderColor: p.edge }, pressed: { backgroundColor: p.soft }, label: { color: p.accent } },
    quiet: { base: {}, pressed: { backgroundColor: p.soft }, label: { color: p.accent } },
    link: { base: {}, pressed: {}, label: { color: p.accent } },
  } as Partial<Record<ActionVariant, { base: ViewStyle; pressed: ViewStyle; label: TextStyle }>>,
  underline: { borderBottomColor: p.accent },
  chip: { borderColor: p.edge },
  chipSelected: { backgroundColor: p.accent, borderColor: p.accent },
  chipLabel: { color: p.accent },
  onAccent: { color: p.onAccent },
  check: p.onAccent,
  iconSelected: { backgroundColor: p.soft, borderColor: p.accent },
  row: { borderBottomColor: p.rule },
  // page-transitions S03 (mockup `.touch`): a pressed row or icon takes the soft tint, its title the accent.
  pressed: { backgroundColor: p.soft },
  accent: { color: p.accent },
  rowIcon: p.accent,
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
  const focusable = usePaneFocusable();
  return { focused, focusable, onFocus: () => setFocused(true), onBlur: () => setFocused(false) };
}

function Glyph({ d, color, size = 16 }: { d: string; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={d} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const CHECK = 'm4 12 5 5L20 6';

function Check({ color }: { color: string }) {
  return <Glyph d={CHECK} color={color} size={15} />;
}

type ActionVariant = 'primary' | 'secondary' | 'quiet' | 'link' | 'reversed' | 'reversedLink';

interface ActionButtonProps {
  label: string;
  onPress: () => void;
  variant?: ActionVariant;
  disabled?: boolean;
  busy?: boolean;
  /** The accessible name, where it must say more than the label ("Add this verse to Memory"). Defaults to the label. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Opt in only where the larger tap area can't overlap a neighbouring target. */
  hitSlop?: boolean;
  /** A leading line icon, drawn in the label's colour ("Add to Memory", "→ Go to Memory"). */
  icon?: LineIconName;
  /**
   * A call to action that leads on: the label sits left and a thin arrow
   * closes the row ("Review now →", "Show answer →"). Mostly for `reversed`.
   */
  arrow?: boolean;
  style?: StyleProp<ViewStyle>;
  /** The opener ref a layer returns focus to (see useFocusReturn in ./Page). */
  ref?: Ref<View>;
}

/**
 * The edition's button (edition-fidelity F2): a small-radius rectangle. The
 * primary is the weft's blue with a hairline underline set just below it; the
 * reversed is cream on the review ground; quiet and link are blue text.
 */
export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  busy = false,
  accessibilityLabel,
  accessibilityHint,
  hitSlop = false,
  icon,
  arrow = false,
  style,
  ref,
}: ActionButtonProps) {
  const ring = useFocusRing();
  const isDisabled = disabled || busy;
  const v = variantStyles[variant];
  const t = readerTone(useReaderPalette());
  const tv = t?.action[variant];
  const ink = (tv?.label.color ?? v.label.color) as string;
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      onFocus={ring.onFocus}
      focusable={ring.focusable}
      collapsable={false} accessible={ring.focusable}
      onBlur={ring.onBlur}
      disabled={isDisabled}
      hitSlop={hitSlop ? HIT_SLOP : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy }}
      style={({ pressed }) => [
        styles.actionBase,
        arrow && styles.actionLead,
        v.base,
        tv?.base,
        pressed && !isDisabled && [v.pressed, tv?.pressed],
        isDisabled && styles.disabled,
        ring.focused && (variant === 'reversed' || variant === 'reversedLink' ? styles.focusedOnReview : [styles.focused, t?.focus]),
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={ink} /> : icon ? <LineIcon name={icon} color={ink} size={19} /> : null}
      <Text style={[styles.actionLabel, arrow && styles.actionLabelLead, v.label, tv?.label]}>{label}</Text>
      {arrow ? <FlowArrow color={ink} /> : null}
      {variant === 'primary' ? <View pointerEvents="none" style={[styles.underline, t?.underline]} /> : null}
    </Pressable>
  );
}

interface ChoiceChipProps {
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  /** The accessible name, where it must say more than the label ("15 March 2027"). Defaults to the label. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  /** `radio` inside a radiogroup: said as checked rather than selected. Defaults to a button, as every other caller. */
  role?: 'button' | 'radio';
}

/** A single choice in a row of mutually exclusive options — grade/Likert/weekday rows. */
export function ChoiceChip({ label, onPress, selected = false, disabled = false, accessibilityLabel, accessibilityHint, style, role = 'button' }: ChoiceChipProps) {
  const ring = useFocusRing();
  const t = readerTone(useReaderPalette());
  return (
    <Pressable
      onPress={onPress}
      onFocus={ring.onFocus}
      focusable={ring.focusable}
      collapsable={false} accessible={ring.focusable}
      onBlur={ring.onBlur}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={role === 'radio' ? { checked: selected, disabled } : { selected, disabled }}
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
      focusable={ring.focusable}
      collapsable={false} accessible={ring.focusable}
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
        // On the reading light: the soft tint at contact. On a fixed ground (the review page): the old fade.
        pressed && !disabled && (t ? t.pressed : styles.iconButtonPressed),
        disabled && styles.disabled,
        ring.focused && [styles.focused, t?.focus],
        style,
      ]}
    >
      {({ pressed }) => (
        <>
          {children}
          {/* page-transitions S03: the contact thread, mounted only while pressed (release or cancel removes it). */}
          {pressed && !disabled ? <PressThread pressed /> : null}
        </>
      )}
    </Pressable>
  );
}

interface RuledRowProps {
  title: string;
  /** A second, quieter line. Wraps; never truncated. */
  detail?: string;
  onPress: () => void;
  /**
   * A leading line icon by name, drawn in the weft's blue as the mockup's rows
   * are; or any decorative node, which the caller hides from screen readers.
   */
  icon?: LineIconName | ReactElement;
  /** Danger rows are coloured, so their title must also say what they do. */
  tone?: 'default' | 'danger';
  disabled?: boolean;
  /** The accessible name, where it must say more than the title. Defaults to the title and detail. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  /** The opener ref a layer returns focus to (see useFocusReturn in ./Page). */
  ref?: Ref<View>;
}

/**
 * page-transitions S03 recheck T: a row's action runs once its unpressed look
 * has been drawn. Pressable holds `pressed` for its minimum press duration
 * (about 130 ms) after a quick tap, so a page change made from onPress took
 * the leaving image with the tint and thread still on the row. Here the press
 * is let go first (`released`), and the action runs two frames later. A second
 * tap in between is ignored. The same one handler; nothing is added to the Pressable.
 */
function useReleasedPress(onPress: () => void) {
  const [released, setReleased] = useState(false);
  const busy = useRef(false);
  const latest = useRef(onPress);
  latest.current = onPress;
  const handle = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setReleased(true);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        busy.current = false;
        setReleased(false);
        latest.current();
      }),
    );
  }, []);
  return { released, onPress: handle };
}

/** A full-width row on a hairline rule with a trailing chevron — Settings, lists, menus. */
export function RuledRow({ title, detail, onPress, icon, tone = 'default', disabled = false, accessibilityLabel, accessibilityHint, style, ref }: RuledRowProps) {
  const ring = useFocusRing();
  const danger = tone === 'danger';
  const t = readerTone(useReaderPalette());
  const press = useReleasedPress(onPress);
  return (
    <Pressable
      ref={ref}
      onPress={press.onPress}
      onFocus={ring.onFocus}
      focusable={ring.focusable}
      collapsable={false} accessible={ring.focusable}
      onBlur={ring.onBlur}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (detail ? `${title}, ${detail}` : title)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.row,
        t?.row,
        pressed && !press.released && !disabled && [styles.rowPressed, t?.pressed],
        disabled && styles.disabled,
        ring.focused && [styles.focused, t?.focus],
        style,
      ]}
    >
      {({ pressed: held }) => {
        const pressed = held && !press.released;
        return (
          <>
            {typeof icon === 'string' ? (
              <LineIcon
                name={icon}
                size={21}
                color={danger ? (t?.mark.color ?? tokens.color.madder) : (t?.rowIcon ?? tokens.color.thread)}
              />
            ) : (
              icon
            )}
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, t?.ink, danger && [styles.rowDanger, t?.mark], pressed && !disabled && !danger && t?.accent]}>{title}</Text>
              {detail ? <Text style={[styles.rowDetail, t?.muted]}>{detail}</Text> : null}
            </View>
            <LineIcon
              name="next"
              size={17}
              opacity={danger ? undefined : 0.68}
              color={danger ? (t?.glyphDanger ?? tokens.color.madder) : (t?.glyph ?? tokens.color.ink60)}
            />
            {/* page-transitions S03 (mockup `down`): a navigation row draws its contact thread; a danger row never does. */}
            {pressed && !disabled && !danger ? <PressThread pressed /> : null}
          </>
        );
      }}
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
    paddingHorizontal: tokens.space[4] + 2,
    paddingVertical: tokens.space[3] + 2,
    flexDirection: 'row',
    gap: tokens.space[3],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.control,
    flexShrink: 1,
  },
  // Label left, arrow right, as the mockup's review-go and reveal-now.
  actionLead: {
    justifyContent: 'space-between',
    paddingHorizontal: tokens.space[6] - 1,
  },
  actionLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '600',
    fontSize: 16,
    letterSpacing: -0.24,
    lineHeight: 22,
    textAlign: 'center',
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  actionLabelLead: {
    flex: 1,
    textAlign: 'left',
  },
  // The primary's underline: a hairline of paper, then one of the weft, under
  // the fill and inset a point each side (the mockup's two offset shadows).
  underline: {
    position: 'absolute',
    left: 1,
    right: 1,
    bottom: -2,
    borderBottomWidth: 1,
    borderBottomColor: tokens.color.thread,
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
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: tokens.color.edge,
    backgroundColor: 'transparent',
  },
  chipSelected: {
    backgroundColor: tokens.color.thread,
    borderColor: tokens.color.thread,
  },
  chipPressed: {
    opacity: 0.8,
  },
  chipLabel: {
    fontFamily: tokens.font.display,
    fontWeight: '500',
    fontSize: 14,
    color: tokens.color.thread,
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
    gap: tokens.space[3] + 1,
    paddingTop: tokens.space[4],
    paddingBottom: tokens.space[4] - 1,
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
    fontWeight: '500',
    fontSize: 16,
    letterSpacing: -0.25,
    lineHeight: 22,
    color: tokens.color.ink,
  },
  rowDanger: {
    color: tokens.color.madder,
  },
  rowDetail: {
    fontFamily: tokens.font.display,
    fontSize: 13,
    lineHeight: 18,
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
    base: { backgroundColor: tokens.color.thread },
    pressed: { backgroundColor: tokens.color.threadDeep },
    label: { color: tokens.color.paper },
  },
  // The outline keeps the 3:1 `edge` line rather than the mockup's fainter
  // blue, so the control's boundary still reads.
  secondary: {
    base: { backgroundColor: 'transparent', borderWidth: 1, borderColor: tokens.color.edge },
    pressed: { backgroundColor: tokens.color.markSoft },
    label: { color: tokens.color.thread },
  },
  // Blue text with no fill: the mockup's .btn.quiet ("Cancel", "Next chapter").
  quiet: {
    base: { backgroundColor: 'transparent' },
    pressed: { backgroundColor: tokens.color.markSoft },
    label: { color: tokens.color.thread },
  },
  // A compact text action in the weft's blue ("→ Go to Memory").
  link: {
    base: { backgroundColor: 'transparent', paddingHorizontal: tokens.space[2] },
    pressed: { opacity: 0.7 },
    label: { color: tokens.color.thread },
  },
  // The memory review's call to action: a cream fill on the review ground.
  reversed: {
    base: { backgroundColor: tokens.color.reversed, borderRadius: tokens.radius.cta },
    pressed: { opacity: 0.85 },
    label: { color: tokens.color.reviewInk },
  },
  // Cream text with no fill on the review ground: the welcome's "Try Psalm 23".
  reversedLink: {
    base: { backgroundColor: 'transparent' },
    pressed: { opacity: 0.7 },
    label: { color: tokens.color.reversed },
  },
};

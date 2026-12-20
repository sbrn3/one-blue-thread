import Svg, { Path } from 'react-native-svg';

// The edition's line icons (edition-fidelity F2). Paths and stroke are the
// illustrated-edition mockup's own (docs/plans/interface-audit/edition, the
// `glyphs` table and `icon()`): a 24-unit box, a 1.65 stroke, round caps and
// joins, no fill. Every icon is decorative: the control that holds it carries
// the accessible name, so the drawing is hidden from screen readers.

export const LINE_ICONS = {
  read: 'M12 6C8.8 3.8 5.4 3.7 2 4.7v14C5.6 17.8 8.8 18 12 20c3.3-2.1 6.7-2.2 10-1.3v-14C18.7 3.7 15.2 3.8 12 6Zm0 0v14',
  memory:
    'M5 6.5h13.5a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2ZM6 3.3h11.5M12 10.2c.4 2.3 1 3 3.4 3.4-2.4.4-3 1-3.4 3.4-.4-2.4-1-3-3.4-3.4 2.4-.4 3-1.1 3.4-3.4Z',
  library: 'M3 3h4v18H3zM11 4v17M15 5l3.7-1L23 20l-3.8 1zM3 7h4M3 17h4',
  gear:
    'M9.9 2.25h4.2l.57 2.14 1.72.81 2.05-.95 2.93 3.09-1.08 2.13.54 1.46 1.92 1.08-.57 4.12-2.17.39-1.13 1.48.42 2.19-3.69 1.83-1.65-1.69-1.96.08-1.51 1.66-3.88-1.77.46-2.28-1.27-1.49-2.18-.32-.55-4.16 1.94-1.13.52-1.54-1-2.01 2.95-3.02 2.01.92 1.64-.84zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  search: 'M18.4 10.5a7.9 7.9 0 1 1-15.8 0 7.9 7.9 0 1 1 15.8 0ZM16.2 16.2l5.2 5.2',
  more: 'M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  undo: 'M8 4 2.5 9.5 8 15M3 9.5h11a7 7 0 0 1 7 7v2',
  close: 'M5 5l14 14M19 5 5 19',
  next: 'm9 5 7 7-7 7',
  down: 'm6 9 6 6 6-6',
  back: 'm15 5-7 7 7 7',
  plus: 'M12 4v16M4 12h16',
  arrow: 'M3 12h18m-7-7 7 7-7 7',
  check: 'm4 12 5 5L20 6',
  save: 'M6 3.5Q6 2 7.5 2h9Q18 2 18 3.5V22l-6-4.8L6 22z',
  pen: 'M4.1 15 17 2.2l4.8 4.7L8.9 19.6 2 22Zm10-10 4.8 4.6M3.6 15.6l4.8 4.1',
  time: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2.4',
  pause: 'M9 5v14M15 5v14',
  play: 'M7 4v16l13-8Z',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1.5 15h11L19 6m-9 4v7m4-7v7',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.8M3 12h.8M3 19h.8',
  info: 'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 11v6M12 7v.6',
  calendar: 'M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M8 14h2m4 0h2m-8 3h2',
  range: 'M8 3H4v18h4M16 3h4v18h-4M8 12h8',
  sliders:
    'M3 6h7m4 0h7M3 12h12m4 0h2M3 18h3m4 0h11M14 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM19 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM10 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  phone: 'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM10 19h4',
  // The reading lights (the mockup's `lightIcons`, its `sky0`–`sky4`): Auto, Dawn, Day, Dusk, Night.
  skyAuto: 'M3 12A9 9 0 1 0 21 12 9 9 0 1 0 3 12M12 6v6l4 2',
  skyDawn: 'M2 17h20M5 21h14M6 17a6 6 0 0 1 12 0M12 8V3m-7 9-3-3m17 3 3-3',
  skyDay: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.6 1.6M17.4 17.4 19 19M5 19l1.6-1.6M17.4 6.6 19 5',
  skyDusk: 'M2 17h20M5 21h14M6 17a6 6 0 0 1 12 0M12 2v6M9 5l3 3 3-3M2 12l2 1m18-1-2 1',
  skyNight: 'M21 14A9 9 0 0 1 10 3a9.4 9.4 0 1 0 11 11ZM18 2v6m-3-3h6',
} as const;

export type LineIconName = keyof typeof LINE_ICONS;

/** The mockup's stroke, in 24-unit box units. */
export const LINE_STROKE = 1.65;

interface LineIconProps {
  name: LineIconName;
  color: string;
  /** Drawn size in points: 22 in a header, 21 leading a row, 19 in a button, 17 for a chevron. */
  size?: number;
  opacity?: number;
}

/** One of the edition's line icons. Decorative: hidden from screen readers. */
export function LineIcon({ name, color, size = 22, opacity }: LineIconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      opacity={opacity}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={LINE_ICONS[name]} stroke={color} strokeWidth={LINE_STROKE} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The long, thin arrow after a left-aligned call to action ("Review now →"), as the mockup's flowArrow. */
export function FlowArrow({ color }: { color: string }) {
  return (
    <Svg width={28} height={16} viewBox="0 0 32 16" fill="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M1 8H30M23 2l7 6 -7 6" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

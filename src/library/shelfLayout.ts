// Pure shelf layout helpers (docs/plans/accessibility S02). No React Native
// imports, so Vitest can test them directly in Node.

export const SINGLE_COLUMN_FONT_SCALE = 1.7;
export const SINGLE_COLUMN_MAX_WIDTH = 520;

/** One column in list mode or at large text on narrow screens; two columns otherwise. */
export function shelfColumns(layout: 'covers' | 'list', width: number, fontScale: number): 1 | 2 {
  if (layout === 'list') return 1;
  return fontScale >= SINGLE_COLUMN_FONT_SCALE && width < SINGLE_COLUMN_MAX_WIDTH ? 1 : 2;
}

/** Single-word titles stay on one line (shrink-to-fit); multi-word titles may wrap at spaces up to two lines. */
export function bookTitleLines(name: string): 1 | 2 {
  return name.includes(' ') ? 2 : 1;
}

// Design tokens — "The Loom" (docs/plans/aesthetic-thread-textile/level-up.md).
// One dyed weft at a time, two voices, no gradients, no shadows beyond a
// hairline. Depth in the cloth comes from genuine over/under occlusion, never
// from a shadow.
//
// Contrast against `paper`: ink 15.5:1 · thread 8.9:1 · madder 4.7:1 ·
// warp 3.15:1. `warp` must clear 3:1 because bare warp carries meaning — it is
// how a missed day is shown — so it is a meaningful graphic, not decoration.
//
// `ink40` is 4.59:1. It was #9C9BA3 at 2.64:1 against the old paper, which fails
// the 4.5:1 floor for body text, and it is used for secondary TEXT at ~56 sites
// (day labels, captions, notes) — not just for rules. Darkened here rather than
// carried forward.
/**
 * One reading light. `rule` is a decorative divider; `edge` is a line that
 * carries meaning (3:1). `mark` is the reader's own action and error text.
 */
export interface LightPalette {
  paper: string;
  ink: string;
  muted: string;
  rule: string;
  edge: string;
  accent: string;
  onAccent: string;
  soft: string;
  initial: string;
  mark: string;
  focus: string;
}

export const tokens = {
  color: {
    paper: '#F4F1E9', // linen ground
    ink: '#1A1A17', // text, seal core
    thread: '#2E3A8C', // the dyed weft: progress, cloth, sealed state
    threadDeep: '#233072', // a pressed primary button: the weft a shade deeper
    warp: '#8F8779', // the undyed warp; bare warp is a gap
    madder: '#B5482F', // a mark *you* made: focus, destructive confirm, kept verse
    dyeSoft: '#E7E9F4', // the weft's tint — selected rows, soft fills
    ink60: '#5B584F',
    ink40: '#726D5C', // secondary text — 4.59:1, see note below
    ink15: '#E0DACB', // rules and gaps
    scrim: 'rgba(26,26,23,.45)', // modal/sheet backdrop — replaces ad hoc rgba literals
    markSoft: 'rgba(46,58,140,.08)', // the weft tint at low opacity — remembered-verse highlight, soft fills
    // The illustrated edition's semantic roles (docs/plans/interface-audit,
    // plan.html#design). Ratios live in test/editionTokens.test.ts.
    edge: '#857D6F', // a meaningful line: field borders, outlines (3.3:1 on every light paper)
    focus: '#2E3A8C', // the focus ring on paper; on the review ground it is `foil`
    readerPaper: '#FAF5E8', // the reading page, warmer than the Library linen
    initial: '#B2321B', // the drop initial and the hanging verse numbers
    reviewInk: '#162E76', // the memory review ground
    reviewNight: '#101E42', // the review ground under night light
    reviewMuted: '#D7DEF2', // secondary text on the review ground
    reversed: '#FFF8E8', // text and fills on the review ground
    foil: '#FFD489', // gold stamping: the review title, focus on the review ground
  },
  // One natural dye per book, assigned by canonical index (see src/ui/dye.ts).
  // Only ever one on screen at a time; a year of reading is a polychrome shelf.
  dye: [
    '#2E3A8C', // indigo
    '#B5482F', // madder root
    '#6B4E37', // walnut hull
    '#A8761E', // weld
    '#3E6B5A', // woad
    '#8E2F4A', // cochineal
  ],
  font: {
    // Static instances registered per weight and style by the expo-font
    // plugin in app.json (cut by scripts/fonts/instance.py). Android picks the
    // file from fontWeight / fontStyle, and anything not defined there falls
    // back to Roboto, so pair each family only with these
    // (test/fonts.test.ts checks every style in src):
    display: 'Schibsted Grotesk', // the app's voice: 400 500 600 700 800; italic 400 700
    scripture: 'Newsreader', // the text's voice, text optical size: 400 500 600; italic 400 500
    scriptureDisplay: 'Newsreader Display', // large titles, display optical size: 400 500 600; italic 400 500
    mono: 'JetBrains Mono', // data, timestamps, reports: 400 500 700
  },
  // Erasing everything is a hold too, but a longer one: the seal is a daily
  // gesture, and muscle memory from it must not carry into an irreversible
  // action. See docs/CONTEXT.md, 'the unravel'.
  reset: { holdMs: 2500 },
  seal: {
    holdMs: 1200, // ~1.2s hold — E1 arm B replaces this with a tap
    maxDriftPx: 20, // below this the hold cancels constantly (§05 risk)
  },
  // App-quality foundations (docs/plans/app-quality-foundations) — a shared
  // spacing/radius/target scale so common values stop being re-guessed at
  // each call site.
  space: { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32, 12: 48 },
  // `control` is the edition's button and chip corner (edition-fidelity F2):
  // a small-radius rectangle, never a pill. `cta` is the cream call to action
  // on the review ground, a shade squarer still.
  radius: { cta: 3, control: 4, input: 10, panel: 12, sheet: 20, pill: 999 },
  control: { minTarget: 44 },
  // The reading column (plan.html#design): one gutter with hanging numerals,
  // a 560 pt measure, and the reader's text-size steps (multiplied into the
  // Scripture size; the system font scale applies on top).
  reading: {
    gutter: 24,
    measure: 560,
    scale: [0.88, 1, 1.15, 1.35],
    defaultScale: 1,
    scripture: { fontSize: 23, lineHeight: 33 },
    recall: { fontSize: 34, lineHeight: 47 }, // short recall; long answers scroll
    hangingNumber: { width: 20, gap: 9, fontSize: 12, lineHeight: 17 },
  },
  // Reading light. Auto reads the local hour once on opening (`lightAt`).
  // Day is the reader paper; dawn, dusk and night recolour the page around it.
  light: {
    startHour: { dawn: 5, day: 8, dusk: 17, night: 20 },
    palette: {
      dawn: {
        paper: '#FCF1E1', ink: '#171C27', muted: '#575347', rule: '#CDC5B1', edge: '#857D6F',
        accent: '#203989', onAccent: '#FCF1E1', soft: '#E7E9F4', initial: '#AC391D', mark: '#B33118', focus: '#203989',
      },
      day: {
        paper: '#FAF5E8', ink: '#171C27', muted: '#575347', rule: '#CDC5B1', edge: '#857D6F',
        accent: '#203989', onAccent: '#FAF5E8', soft: '#E7E9F4', initial: '#B2321B', mark: '#B33118', focus: '#203989',
      },
      dusk: {
        paper: '#F3E6D3', ink: '#261E29', muted: '#575347', rule: '#CBB99F', edge: '#857D6F',
        accent: '#423779', onAccent: '#F3E6D3', soft: '#E7E9F4', initial: '#962615', mark: '#B33118', focus: '#423779',
      },
      night: {
        paper: '#141F3A', ink: '#F5EFD9', muted: '#C1C8D9', rule: '#414B63', edge: '#989DAD',
        accent: '#F3D391', onAccent: '#142345', soft: '#293959', initial: '#FFAE79', mark: '#FFAD89', focus: '#F3D391',
      },
    } satisfies Record<string, LightPalette>,
  },
  // Motion is "tension and passage" (docs/plans/reading-screen-and-motion):
  // threads draw, pull taut, pass and settle. No spring, no bounce, and text
  // never fades in. Durations in ms; under reduce motion every one is 0 (see
  // src/ui/motionTiming.ts). Values here are the ones the app already used.
  motion: {
    sheet: 'slide' as const,
    sheetInMs: 300, // a full-screen sheet rises (ui/Sheet.tsx)
    sheetOutMs: 240, // and falls away
    railSweepMs: 600, // the rail's sweep down to the seal line once sealed
    weftStartMs: 400, // launch: the first weft leaves after this
    weftRowMs: 600, // launch: a new row starts this often
    weftPassMs: 520, // one shuttle pass across the cloth
    tensionMs: 240, // slack pulls taut; the fell line advances
    accelerateMs: 180, // launch: finish quickly once the reading is ready
    unwindMs: 220, // a seal hold released early unwinds
    settleMs: 300, // the seal line pulled taut by any route
    fadeMs: 200, // the seal pill gives way to the day label
    restoreMs: 320, // an unravel released early re-weaves
    stitchMs: 360, // a row opening in place
    arrivalWeftMs: 600, // the weft drawn under the arrival header
    // page-transitions (docs/plans/page-transitions, approved 2026-12-22).
    pageSlideMs: 570, // two whole pages slide together under the fixed ribbon
    contactMs: 235, // the short blue thread drawn under a pressed target
    flightCycleMs: 5950, // the swallow's flight loop (S04)
    threadAdvanceMs: 1160, // the thread drawn on to the next confirmed loading step (S04)
  },
  // The Slide's decoration (page-transitions S01, mockup `geometry(0)` and
  // `down`). Outside the light palettes: the woven border is the same cloth by
  // day and night, and the contact thread only lightens under Night.
  passage: {
    thread: { day: '#203989', night: '#9DBDF3' }, // the contact and ribbon threads
    // Geometry in points, from the mockup's `geometry(0)`, `frame` and `down`.
    seamPeak: 14, // the woven border at its widest, halfway through a Slide
    tile: 230, // one repeat of the trim along the seam
    drift: 78, // how far the weave travels along the seam over one Slide
    side: 6, // each side's strip of binding lines, with room for their strokes
    binding: { gold: 1.25, blue: 1, bronze: 1 }, // stroke widths at +0, +1 and +3 pt from the cloth's edge
    stitch: { dash: 2.4, gap: 2, travel: 32 }, // the bronze stitch and how far it travels over one Slide
    ribbon: { stroke: 1.6, dip: 3, alpha: 0.72 }, // the thread along the ribbon's top, at its strongest
    contact: { max: 45, inset: 7, lift: 4, stroke: 1.8, alpha: 0.78 }, // under a pressed target
    // The swallow's fine guide line and its unreached stops (S04, mockup `guide`).
    guide: { day: '#B2A993', night: '#7484A8' },
    seam: {
      ground: '#0C1E40', // under the cloth (mockup `deep`)
      gold: '#FFDC98', // the binding line at each edge of the cloth
      blue: '#193667', // the thin line just outside each binding
      bronze: '#B1753C', // the travelling dashed stitch
      // The cloth is the tapestries' shared top band (src/tapestry/scene.ts
      // `border`), the mockup's trim; these are that band's own dyes.
      band: '#10224B', // its ground
      rule: '#FFDA94', // its outer gold rules
      pale: '#F2D08F', // its fine inner rules
      weft: '#7EA1CB', // its blue rules
      tan: '#BD945B', // its inner diamonds
    },
  },
} as const;

export type Light = keyof typeof tokens.light.palette;
export type LightChoice = 'auto' | Light;
/** The reader's light choices, in the order the light picker shows them. */
export const LIGHT_NAMES: readonly LightChoice[] = ['auto', 'dawn', 'day', 'dusk', 'night'];

/** The light Auto picks for a local hour (0–23): dawn from 5, day 8, dusk 17, night 20. */
export function lightAt(hour: number): Light {
  const start = tokens.light.startHour;
  if (hour >= start.night || hour < start.dawn) return 'night';
  if (hour >= start.dusk) return 'dusk';
  if (hour >= start.day) return 'day';
  return 'dawn';
}

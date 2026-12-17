import { CANON } from '../../text/canon';
import { lightAt, tokens, type Light, type LightChoice } from '../tokens';

// Which engraving and which binding a reference gets (docs/plans/interface-
// audit, S03), transcribed from the edition mockup's familyOf, plates,
// bindings and Auto light. Art is keyed by reference (book and chapter) and
// never by date, so a chapter always opens on the same picture. Pure data: the
// suite loads it under node (test/artRegistry.test.ts).
//
// The binding dyes here colour covers and the bookmark only. The thread's
// dyes stay in src/ui/dye.ts, unchanged, so historical cloth keeps its colour.

export type Family = 'river' | 'sea' | 'fields' | 'desert' | 'peaks' | 'stars' | 'garden' | 'vines' | 'city';
/** A landscape plate. `lamp` exists only as a chapter override (Psalm 119). */
export type Plate = Family | 'lamp';
/**
 * A drawable scene: a plate, or one of the three chapters with their own
 * picture (the letterpress river of Psalm 23, the first waters of Genesis 1
 * and the river of life in Revelation 22).
 */
export type SceneId = Plate | 'relief' | 'first-waters' | 'river-of-life';
export type EmblemTheme = 'harp' | 'boat' | 'wheat' | 'arch' | 'vine' | 'star' | 'summit' | 'olive' | 'palm';

export interface ArtRef {
  book: string;
  chapter: number;
}

export interface Binding {
  /** The cloth of the cover and the bookmark. */
  dye: string;
  emblem: EmblemTheme;
}

export const SCENES: readonly SceneId[] = [
  'relief', 'river', 'sea', 'fields', 'desert', 'peaks', 'stars', 'garden', 'vines', 'city', 'lamp',
  'first-waters', 'river-of-life',
];

const FAMILIES: Record<Family, string> = {
  river: 'psalms isaiah jeremiah ezekiel amos micah joel zechariah matthew',
  sea: 'mark luke jonah acts 1peter 2peter',
  fields: 'ruth deuteronomy judges hosea habakkuk james',
  desert: 'exodus leviticus numbers job nahum zephaniah malachi',
  peaks: 'joshua 1samuel 2samuel 1kings 2kings obadiah haggai hebrews',
  stars: 'genesis daniel revelation jude',
  garden: 'proverbs ecclesiastes songofsolomon 1timothy 2timothy titus philemon',
  vines: 'john 1john 2john 3john galatians colossians',
  city:
    '1chronicles 2chronicles ezra nehemiah esther lamentations romans 1corinthians 2corinthians ephesians philippians 1thessalonians 2thessalonians',
};

const BY_BOOK: Readonly<Record<string, Family>> = Object.fromEntries(
  (Object.entries(FAMILIES) as [Family, string][]).flatMap(([family, books]) =>
    books.split(' ').map((b) => [b, family] as const),
  ),
);

/** Chapters drawn with a plate other than their book's ("book.chapter"). */
export const PLATES: Readonly<Record<string, Plate>> = {
  'psalms.1': 'garden', 'psalms.19': 'stars', 'psalms.23': 'river', 'psalms.46': 'peaks',
  'psalms.107': 'sea', 'psalms.119': 'lamp', 'psalms.121': 'peaks', 'psalms.137': 'garden',
  'genesis.2': 'garden', 'genesis.12': 'desert', 'exodus.14': 'sea', 'exodus.19': 'peaks',
  'john.6': 'sea', 'john.21': 'sea', 'revelation.21': 'city', 'revelation.22': 'river', 'mark.11': 'city',
};

const MOTIFS: Record<Plate, EmblemTheme> = {
  fields: 'wheat', sea: 'boat', vines: 'vine', peaks: 'summit', garden: 'olive', desert: 'palm',
  city: 'arch', river: 'olive', stars: 'star', lamp: 'star',
};

/** The six featured books are bound by hand; every other book by its place in the canon. */
const FEATURED: Readonly<Record<string, Binding>> = {
  psalms: { dye: '#263982', emblem: 'harp' },
  mark: { dye: '#9e402a', emblem: 'boat' },
  ruth: { dye: '#315747', emblem: 'wheat' },
  philippians: { dye: '#724630', emblem: 'arch' },
  john: { dye: '#603147', emblem: 'vine' },
  genesis: { dye: '#405879', emblem: 'star' },
};

const COVER_DYES = ['#263982', '#97432d', '#335948', '#704731', '#5e344b', '#405879', '#38555b', '#744f2d'];

/** The twelve art samples of the mockup's Art & motion scene, in its order. */
export const ARTWORK_SAMPLES: readonly ArtRef[] = (
  [
    ['psalms', 23], ['mark', 4], ['ruth', 2], ['psalms', 1], ['genesis', 1], ['psalms', 121],
    ['exodus', 16], ['philippians', 1], ['john', 15], ['psalms', 119], ['psalms', 19], ['revelation', 22],
  ] as const
).map(([book, chapter]) => ({ book, chapter }));

/** The plate a chapter is drawn with: its override, else its book's family, else peaks. */
export function familyOf(ref: ArtRef): Plate {
  return PLATES[`${ref.book}.${ref.chapter}`] ?? BY_BOOK[ref.book] ?? 'peaks';
}

/** The scene for a reference. Depends on the reference alone, never on the date. */
export function sceneFor(ref: ArtRef): SceneId {
  if (ref.book === 'psalms' && ref.chapter === 23) return 'relief';
  if (ref.book === 'genesis' && ref.chapter === 1) return 'first-waters';
  if (ref.book === 'revelation' && ref.chapter === 22) return 'river-of-life';
  return familyOf(ref);
}

/** The plate a scene is built on: its sky, ridges and foreground follow this. */
export function plateOf(scene: SceneId): Plate {
  if (scene === 'relief' || scene === 'river-of-life') return 'river';
  if (scene === 'first-waters') return 'stars';
  return scene;
}

export function bindingFor(book: string): Binding {
  const featured = FEATURED[book];
  if (featured) return featured;
  const i = Math.max(0, CANON.findIndex((b) => b.id === book));
  const family = BY_BOOK[book];
  return { dye: COVER_DYES[(i * 5 + 3) % COVER_DYES.length], emblem: (family && MOTIFS[family]) || 'star' };
}

/**
 * The light the page is drawn in. Auto uses the hour the app was opened at
 * (read once by the caller, so the page never relights while reading):
 * night before 5 and from 20, dawn from 5, day from 8, dusk from 17.
 */
export function lightFor(choice: LightChoice, hourAtOpen: number): Light {
  return choice === 'auto' ? lightAt(hourAtOpen) : choice;
}

/** The engraving's inks under each light (the mockup's --etch and --horizon). */
export const ENGRAVING_INK: Readonly<Record<Light, { ink: string; sun: string }>> = {
  dawn: { ink: '#373575', sun: '#db5530' },
  day: { ink: '#1b3884', sun: '#e0502a' },
  dusk: { ink: '#47254e', sun: '#c03d22' },
  night: { ink: '#becde6', sun: '#f9d391' },
};

export interface Treatment {
  /** Layer names not drawn. */
  hidden: string[];
  /** Layer opacity, by name. */
  opacity: Record<string, number>;
  /** Layer offset in art units, by name. */
  offset: Record<string, [number, number]>;
}

/**
 * What a light changes in an engraving: which sky layers show, how strongly,
 * and where the sun sits. The geometry itself never changes with the light.
 * `cloth` is the engraving woven in gold on a bound reading.
 */
export function engravingTreatment(scene: SceneId, mode: Light | 'cloth'): Treatment {
  const starry = plateOf(scene) === 'stars';
  if (mode === 'cloth') {
    return { hidden: ['moon', 'swallows'], opacity: { constellation: 0.94 }, offset: { sun: [0, -8] } };
  }
  if (mode === 'night') {
    return { hidden: ['sun', 'swallows'], opacity: starry ? { constellation: 0.77 } : {}, offset: {} };
  }
  const hidden = ['moon'];
  const opacity: Record<string, number> = {};
  if (mode === 'dusk') opacity.constellation = 0.53;
  else if (starry) opacity.constellation = 0.77;
  else hidden.push('constellation');
  if (mode === 'dawn') opacity.air = 0.56;
  const offset: Record<string, [number, number]> = {
    sun: mode === 'dawn' ? [26, 5] : mode === 'dusk' ? [-16, 7] : [0, -5],
  };
  return { hidden, opacity, offset };
}

/** The ground the engraving is printed on under a light. */
export function engravingGround(light: Light): string {
  return tokens.light.palette[light].paper;
}

/** Every problem with the tables, against the canon. Empty when sound. */
export function validateRegistry(): string[] {
  const ids = new Set(CANON.map((b) => b.id));
  const problems: string[] = [];
  for (const b of CANON) if (!BY_BOOK[b.id]) problems.push(`${b.id} has no family`);
  for (const b of Object.keys(BY_BOOK)) if (!ids.has(b)) problems.push(`family names unknown book ${b}`);
  for (const key of Object.keys(PLATES)) {
    const [b, c] = key.split('.');
    if (!ids.has(b) || !(Number(c) >= 1)) problems.push(`plate override ${key} is not a chapter`);
  }
  for (const b of Object.keys(FEATURED)) if (!ids.has(b)) problems.push(`binding names unknown book ${b}`);
  return problems;
}

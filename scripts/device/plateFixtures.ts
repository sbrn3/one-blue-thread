// tapestry-art plate fixtures: the exact synthetic history each S04–S09 plate
// depicts, built with the app's own writer (Log.write, deriveDayRow, savePick,
// initialiseReading) and packed by buildDump into the unencrypted backup file
// the app's Settings › Safekeeping › "Restore from file" accepts. Synthetic
// only: no real reading history ever enters a fixture.
//
// Usage and the checker's steps are in plate-fixtures.mjs (the CLI) and in
// each manifest entry. Imported by test/plateFixtures.test.ts.
//
// Situations come from docs/plans/tapestry-art: plan.html captions and the
// live demo model in tapestry.js (sample(): James 5 chapters at dawn, three
// days away before chapter 3, rain from 5:18; Ecclesiastes 12 chapters at
// night, one day away before chapter 7, blossom from 12:5; the last chapter
// sealed on 17 December 2026). atlas.json holds only the verse catalogue, so
// every other choice is an ASSUMPTIONS row below.
import { buildDump, type BackupDump } from '../../src/backup/dump';
import type { SqlDb } from '../../src/log/db';
import { Log, deriveDayRow, meta } from '../../src/log/log';
import { migrate } from '../../src/log/schema';
import { loadSealPickState, savePick } from '../../src/log/tapestry';
import { addDays } from '../../src/log/time';
import { importLegacy } from '../../src/memory/importLegacy';
import { initialiseReading } from '../../src/onboarding/initialise';
import { eligibleChoices } from '../../src/tapestry/choices';
import { sealTime, type Canon } from '../../src/tapestry/history';
import { bundledChapterCount, bundledVerseIds } from '../../src/text';
import type { SittingLength } from '../../src/text/sittings';

export type Light = 'dawn' | 'day' | 'dusk' | 'night';

/** Local minutes after midnight per light: tapestry.js times (dawn 6:24, dusk 5:46 pm, night 8:14 pm); day is proposed there, so noon. */
export const LIGHT_MINUTES: Readonly<Record<Light, number>> = { dawn: 384, day: 720, dusk: 1066, night: 1214 };
/** Each light's local window in minutes [from, to), per lightAt (5, 8, 17, 20). */
const WINDOW: Readonly<Record<Light, [number, number]>> = { dawn: [300, 480], day: [480, 1020], dusk: [1020, 1200], night: [1200, 1440] };

/** The demo's last seal day (tapestry.js: end = Date.UTC(2026, 11, 17)). */
export const DEMO_END = '2026-12-17';
export const BUILD_SHA = 'plate-fixture';
/** Fixtures are written and read in UTC: the emulator's zone must be UTC too (see the manifest). */
export const FIXTURE_TZ = 'UTC';

export interface SealSpec {
  book: string;
  chapter: number;
  date: string;
  /** Local minutes after midnight (UTC). */
  minutes: number;
  /** Inclusive verse range; defaults to the whole chapter. */
  range?: [number, number];
  sitting?: number;
  /** A tapestry_pick written right after this seal through savePick, as the sheet would. */
  pick?: number;
}

export type Mode = 'journal' | 'live-seal';

export interface PlateFixture {
  plate: string;
  slice: string;
  mode: Mode;
  /** The file this plate restores; plates that share a situation share a file. */
  file: string;
  seals: SealSpec[];
  /** The emulator's "today": date and local minutes (UTC). */
  today: { date: string; minutes: number };
  /** live-seal: the chapter Read must open on for the checker to seal. */
  cursor?: { book: string; chapter: number };
  nextBook: string;
  sittingLength?: SittingLength;
  open: string;
  steps: string[];
  assumptions: string[];
  /** Set when a fixture cannot fully stage the plate. */
  limit?: string;
}

const NEXT: Record<string, string> = { james: '1peter', ecclesiastes: 'songofsolomon', psalms: 'proverbs' };
const nextOf = (book: string) => NEXT[book] ?? (book === 'jude' ? 'proverbs' : 'jude');

/** tapestry.js minutes jitter, kept inside the light's window so the app's lightAt agrees with the plate. */
function demoMinutes(light: Light, i: number, n: number): number {
  const raw = LIGHT_MINUTES[light] + (i === n - 1 ? 0 : Math.round(Math.sin(i * 7.7 + n) * 28));
  const [lo, hi] = WINDOW[light];
  return Math.min(hi - 5, Math.max(lo + 5, raw));
}

interface SampleOpts {
  light?: Light | Light[];
  /** Missed days before chapter `back`. */
  days?: number;
  back?: number;
  /** Chapters sealed: 1..upto (default all). */
  upto?: number;
  picks?: Record<number, number>;
}

/** The demo model's seals (tapestry.js model()): date(c) = end − (n − c) − (c < back ? days : 0). */
export function demoSeals(book: string, o: SampleOpts = {}): SealSpec[] {
  const n = bundledChapterCount(book);
  const upto = o.upto ?? n;
  const days = o.days ?? 0;
  const back = o.back ?? 1;
  const out: SealSpec[] = [];
  for (let c = 1; c <= upto; c++) {
    const light = Array.isArray(o.light) ? o.light[c - 1] : (o.light ?? 'dawn');
    out.push({
      book,
      chapter: c,
      date: addDays(DEMO_END, -(n - c) - (c < back ? days : 0)),
      minutes: demoMinutes(light, c - 1, n),
      ...(o.picks?.[c] !== undefined ? { pick: o.picks[c] } : {}),
    });
  }
  return out;
}

/** Consecutive daily seals of chapters [from..to], ending on `end`. */
function daily(book: string, from: number, to: number, light: Light, end = DEMO_END): SealSpec[] {
  const out: SealSpec[] = [];
  for (let c = from; c <= to; c++) out.push({ book, chapter: c, date: addDays(end, -(to - c)), minutes: demoMinutes(light, c - from, to - from + 1) });
  return out;
}

/** The plate's file under docs/plans/tapestry-art/plates. */
export const plateRef = (id: string) => `plates/${id}${/^(screen|proposal|family)-/.test(id) ? '.png' : '.webp'}`;

const after = (s: SealSpec, by = 3) => ({ date: s.date, minutes: s.minutes + by });
const last = <T,>(xs: T[]) => xs[xs.length - 1];

function journal(
  plate: string,
  slice: string,
  seals: SealSpec[],
  open: string,
  extra: Partial<PlateFixture> = {},
): PlateFixture {
  const s = last(seals);
  return {
    plate,
    slice,
    mode: 'journal',
    file: plate,
    seals,
    today: after(s, s.pick !== undefined ? 4 : 3),
    nextBook: nextOf(s.book),
    open,
    steps: [`After the restart Read opens on the sealed ${s.book} ${s.chapter} journal. Compare its cloth with ${plateRef(plate)}.`],
    assumptions: [],
    ...extra,
  };
}

/** History up to the plate's moment; the checker seals the cursor chapter live. */
function live(plate: string, slice: string, seals: SealSpec[], cursor: { book: string; chapter: number }, today: { date: string; minutes: number }, open: string, steps: string[], extra: Partial<PlateFixture> = {}): PlateFixture {
  return { plate, slice, mode: 'live-seal', file: plate, seals, today, cursor, nextBook: nextOf(cursor.book), open, steps, assumptions: [], ...extra };
}

// ---------------------------------------------------------------------------
// The James and Ecclesiastes demo samples

const J = (o: SampleOpts = {}) => demoSeals('james', { light: 'dawn', days: 3, back: 3, picks: { 5: 18 }, ...o });
const E = (o: SampleOpts = {}) => demoSeals('ecclesiastes', { light: 'night', days: 1, back: 7, picks: { 12: 5 }, ...o });
/** The demo's seal moment for chapter `c` of a sample (its date and light minutes). */
const momentOf = (seals: SealSpec[], c: number, light: Light, n: number) => ({ date: seals[c - 1].date, minutes: demoMinutes(light, c - 1, n) });

const J_SAMPLE = 'James sample: 5 chapters at dawn, 3 days away before chapter 3 (12–14 Dec), 5:18 rain (tapestry.js sample()).';
const E_SAMPLE = 'Ecclesiastes sample: 12 chapters at night, 1 day away before chapter 7 (11 Dec), 12:5 blossom (tapestry.js sample()).';
const E_PICKS = 'Ecclesiastes picks need the S11 catalogue: until then savePick refuses them and the manifest lists them under rejected.';

function familyBook(slice: string, plate: string, book: string, family: string): PlateFixture {
  const n = bundledChapterCount(book);
  return journal(plate, slice, daily(book, 1, n, 'dawn'), `Read › ${book} ${n} journal; then Read again for the ink header`, {
    assumptions: [`${family} family shown by ${book} (${n} ch, registry BY_BOOK), every chapter sealed daily at dawn ending ${DEMO_END}; plate is an engraving, so compare Read again's ink and the woven panel.`],
  });
}

function oneChapter(plate: string, book: string, chapter: number, why: string): PlateFixture {
  return journal(plate, 'S05', [{ book, chapter, date: DEMO_END, minutes: LIGHT_MINUTES.dawn }], `Read › ${book} ${chapter} journal; Read again for the ink`, {
    sittingLength: 'whole',
    assumptions: [`${why}: only ${book} ${chapter} sealed (whole chapter, sitting length Whole), dawn ${DEMO_END}.`],
  });
}

function buildPlates(): PlateFixture[] {
  const plates: PlateFixture[] = [];
  const add = (p: PlateFixture) => plates.push(p);

  // S04 / S05 — families and panels
  add(familyBook('S04', 'family-river', 'amos', 'river'));
  add(familyBook('S04', 'family-sea', 'jonah', 'sea'));
  add(familyBook('S04', 'family-fields', 'ruth', 'fields'));
  add(familyBook('S04', 'family-desert', 'nahum', 'desert'));
  add(familyBook('S04', 'family-peaks', 'obadiah', 'peaks (one-chapter book, S04 demo)'));
  add(familyBook('S05', 'family-stars', 'jude', 'stars'));
  add(familyBook('S05', 'family-garden', 'titus', 'garden'));
  add(familyBook('S05', 'family-vines', 'colossians', 'vines'));
  add(familyBook('S05', 'family-city', 'philippians', 'city'));
  add(oneChapter('family-lamp', 'psalms', 119, 'Lamp is the Psalm 119 exception'));
  add(oneChapter('family-relief', 'psalms', 23, 'Relief is the Psalm 23 exception'));
  add(oneChapter('family-first-waters', 'genesis', 1, 'First waters is the Genesis 1 exception'));
  add(oneChapter('family-river-of-life', 'revelation', 22, 'River of life is the Revelation 22 exception'));
  const ps = (from: number, to: number) => daily('psalms', from, to, 'dawn');
  add(journal('panel-twenty', 'S05', ps(1, 20), 'Read › Psalm 20 journal (panel 1–20)', { sittingLength: 'whole', assumptions: ['Psalms 1–20 sealed daily at dawn, no gaps or picks; sitting length Whole.'] }));
  add(journal('panel-next', 'S05', ps(1, 21), 'Read › Psalm 21 journal (panel 21–40, one band)', { sittingLength: 'whole', assumptions: ['Psalms 1–21 sealed daily at dawn; the journal shows panel 21–40 with one band.'] }));
  add(journal('panel-fin', 'S05', ps(141, 150), 'Read › Psalm 150 journal (panel 141–150)', { sittingLength: 'whole', assumptions: ['Only Psalms 141–150 sealed daily at dawn (the final ten-chapter panel complete).'] }));

  // S06 — light
  for (const light of ['dawn', 'day', 'dusk', 'night'] as Light[]) {
    add(journal(`j-${light}`, 'S06', J({ light }), 'Read › James 5 journal', { assumptions: [`${J_SAMPLE} Every seal at ${light}${light === 'day' ? ' (noon; the demo has no day preset)' : ''}.`] }));
    add(journal(`e-${light}`, 'S06', E({ light }), 'Read › Ecclesiastes 12 journal', { assumptions: [`${E_SAMPLE} Every seal at ${light}${light === 'day' ? ' (noon)' : ''}. ${E_PICKS}`] }));
  }
  add(journal('j-mixed', 'S06', J({ light: ['night', 'dawn', 'day', 'dusk', 'night'], days: 0, picks: { 3: 4, 5: 2 } }), 'Read › James 5 journal', {
    assumptions: ['James 1–5 bottom to top night, dawn, day, dusk, night (caption); no gap and picks 3:4 ship + 5:2 moths, as seen on the plate.'],
  }));

  // S07 — days away
  for (const days of [0, 1, 3, 7]) {
    add(journal(`j-gap${days}`, 'S07', J({ days }), 'Read › James 5 journal; tap the linen for its dates', { assumptions: [`${J_SAMPLE} With ${days} day(s) away before chapter 3.`] }));
    add(journal(`e-gap${days}`, 'S07', E({ days }), 'Read › Ecclesiastes 12 journal; tap the linen', { assumptions: [`${E_SAMPLE} With ${days} day(s) away before chapter 7. ${E_PICKS}`] }));
  }
  add(journal('screen-dates', 'S07', J(), 'Read › James 5 journal; tap the linen patch', {
    steps: ['Read opens on the James 5 journal. Tap the linen patch: the caption should read "3 days away · 12–14 December" and "Undyed linen". Compare with plates/screen-dates.png.'],
    assumptions: [J_SAMPLE],
  }));
  const jBefore = J({ upto: 2 });
  const jReturn = momentOf(J(), 3, 'dawn', 5);
  const jSteps = (plate: string) => [
    'Read opens on James 3, unsealed; today is 15 Dec, the first day back after 12–14 Dec.',
    plate === 'j-return0' || plate === 'screen-open'
      ? `Compare the open warp before sealing with plates/${plate}${plate === 'screen-open' ? '.png' : '.webp'} (the journal only shows after a seal; Replay also passes through the open-warp step).`
      : plate === 'j-return1'
        ? 'Read to the end and hold to seal. Record the reveal (rec.mjs) and compare the returning thread with plates/j-return1.webp.'
        : 'Read to the end and hold to seal; skip any verse offer. Compare the settled James 3 journal with plates/j-return2.webp.',
  ];
  for (const plate of ['screen-open', 'j-return0', 'j-return1', 'j-return2']) {
    add(live(plate, 'S07', jBefore, { book: 'james', chapter: 3 }, jReturn, 'Read › James 3 (unsealed)', jSteps(plate), {
      file: 'j-return',
      assumptions: ['James 1–2 sealed 10–11 Dec at dawn; 3 days away; clock 15 Dec at dawn with James 3 to seal (tapestry.js returning state).'],
    }));
  }
  const eAll = E({ days: 3 });
  const eBefore = eAll.slice(0, 6);
  for (const plate of ['e-return0', 'e-return1', 'e-return2']) {
    add(live(plate, 'S07', eBefore, { book: 'ecclesiastes', chapter: 7 }, momentOf(eAll, 7, 'night', 12), 'Read › Ecclesiastes 7 (unsealed)', [
      `Read opens on Ecclesiastes 7, unsealed; today is ${eAll[6].date}, the first day back after three days away.`,
      plate === 'e-return0' ? 'Compare the open warp (Replay passes through it) with plates/e-return0.webp.' : plate === 'e-return1' ? 'Hold to seal and record the reveal; compare with plates/e-return1.webp.' : 'Hold to seal; compare the settled journal with plates/e-return2.webp.',
    ], {
      file: 'e-return',
      assumptions: ['Ecclesiastes 1–6 sealed at night; 3 days away (caption "After three days away", not the sample\'s one); clock on the return day at night with chapter 7 to seal.'],
    }));
  }

  // S08 — replay and rereading
  add(journal('screen-replay', 'S08', J(), 'Read › James 5 journal; tap Replay', {
    steps: ['Read opens on the James 5 journal. Tap Replay, pause and resume; compare with plates/screen-replay.png.'],
    assumptions: [J_SAMPLE],
  }));
  add(journal('j-half', 'S08', [{ book: 'james', chapter: 1, date: DEMO_END, minutes: LIGHT_MINUTES.dawn, range: [1, 13], sitting: 0 }], 'Read › James 1 journal (verses 1–13)', {
    assumptions: ['Only James 1:1–13 sealed (sitting 0) at dawn, as the plate shows one thin first band. The current split never cuts James 1 (27 verses), so this range is synthetic.'],
  }));
  add(live('j-last', 'S08', J({ upto: 4 }), { book: 'james', chapter: 5 }, momentOf(J(), 5, 'dawn', 5), 'Read › James 5 (unsealed)', [
    'Read opens on James 5, unsealed. Hold to seal and record the reveal; skip the verse offer. Compare the last band and final cloth with plates/j-last.webp.',
  ], { assumptions: [`${J_SAMPLE} Chapters 1–4 sealed; James 5 is sealed live.`] }));
  const reread = (book: string, light: Light): SealSpec[] => {
    const n = bundledChapterCount(book);
    return [...daily(book, 1, n, light, addDays(DEMO_END, -n)), ...daily(book, 1, n, light)];
  };
  add(journal('j-reread', 'S08', reread('james', 'dawn'), 'Read › James 5 journal (second reading)', { assumptions: ['James 1–5 read daily at dawn, then read again daily ending 17 Dec ("Second reading": every day, no picks).'] }));
  add(journal('e-reread', 'S08', reread('ecclesiastes', 'night'), 'Read › Ecclesiastes 12 journal (second reading)', { assumptions: ['Ecclesiastes 1–12 read daily at night, then again ending 17 Dec; no picks.'] }));

  // S10 / S11 — several choices (outside S04–S09, staged for the same checker)
  add(journal('j-many', 'S10', J({ picks: { 1: 11, 2: 2, 3: 4, 4: 13, 5: 2 } }), 'Read › James 5 journal', {
    assumptions: [`${J_SAMPLE} With flowers 1:11, ring 2:2, boat 3:4, city 4:13 and moths 5:2 (caption), each chosen on its own seal day.`],
  }));
  add(journal('e-many', 'S11', E({ picks: { 2: 4, 3: 5, 5: 9, 7: 19, 9: 12, 10: 20, 12: 5 } }), 'Read › Ecclesiastes 12 journal', {
    assumptions: [`${E_SAMPLE} With vine 2:4, stones 3:5, wheat 5:9 (assumed over 11:6), city 7:19, fish 9:12, birds 10:20, blossom 12:5. ${E_PICKS}`],
  }));

  // S09 — choosing a verse
  const j14 = J({ upto: 4 });
  const j5 = momentOf(J(), 5, 'dawn', 5);
  const choose: [string, string][] = [
    ['screen-choose', 'Hold to seal. The sheet "Weave a verse in?" should offer 5:2, 5:7, 5:9, 5:14, 5:18; compare with plates/screen-choose.png.'],
    ['screen-flask', 'Hold to seal, choose James 5:14 in the sheet; compare the journal with plates/screen-flask.png.'],
    ['screen-change', 'Hold to seal, choose 5:14, then tap the caption to reopen it; compare with plates/screen-change.png.'],
    ['screen-skip', 'Hold to seal, tap Skip; compare the journal and its invitation with plates/screen-skip.png.'],
    ['proposal-retry', 'Hold to seal and choose a verse. The interrupted-save state needs a write failure that no backup can stage.'],
  ];
  for (const [plate, step] of choose) {
    add(live(plate, 'S09', j14, { book: 'james', chapter: 5 }, j5, 'Read › James 5 (unsealed)', ['Read opens on James 5, unsealed.', step], {
      file: 'j-choose',
      assumptions: [`${J_SAMPLE} Chapters 1–4 sealed; James 5 sealed live so the one-shot offer appears.`],
      ...(plate === 'proposal-retry' ? { limit: 'Needs an injected savePick failure (dev-only fault); the fixture only stages the seal before it.' } : {}),
    }));
  }
  // S11 — choosing a valley verse (mirrors the James block)
  const eDaily = E({ days: 0 });
  const e12 = momentOf(eDaily, 12, 'night', 12);
  const chooseE: [string, string][] = [
    ['screen-choose-e', 'Hold to seal. The sheet "Weave a verse in?" should offer 12:2, 12:4, 12:5, 12:6; compare with plates/screen-choose-e.png.'],
    ['screen-bird', 'Hold to seal, choose Ecclesiastes 12:4 in the sheet; compare the journal with plates/screen-bird.png.'],
  ];
  for (const [plate, step] of chooseE) {
    add(live(plate, 'S11', E({ days: 0, upto: 11, picks: {} }), { book: 'ecclesiastes', chapter: 12 }, e12, 'Read › Ecclesiastes 12 (unsealed)', ['Read opens on Ecclesiastes 12, unsealed.', step], {
      file: 'e-choose',
      assumptions: ['Ecclesiastes 1–11 sealed daily at night, no picks; Ecclesiastes 12 sealed live so the one-shot offer appears.'],
    }));
  }
  add(live('e-choose9', 'S11', E({ days: 0, upto: 8, picks: {} }), { book: 'ecclesiastes', chapter: 9 }, momentOf(eDaily, 9, 'night', 12), 'Read › Ecclesiastes 9 (unsealed)', [
    'Read opens on Ecclesiastes 9, unsealed. Hold to seal, choose 9:12; the fish sit downstream. Remove it via the caption.',
  ], { assumptions: ['Ecclesiastes 1–8 sealed daily at night, no picks; chapter 9 sealed live.'] }));
  add(journal('screen-valley', 'S11', E(), 'Read › Ecclesiastes 12 journal', {
    assumptions: [`${E_SAMPLE} The completed valley with 12:5 blossom; same history as e-night.`],
  }));
  // S13 — My tapestries in Library
  const shift = (xs: SealSpec[], d: number) => xs.map((s) => ({ ...s, date: addDays(s.date, d) }));
  const libToday = { date: addDays(DEMO_END, 1), minutes: LIGHT_MINUTES.night };
  add({
    ...journal('screen-library', 'S13', [...shift(E(), -20), ...J()], 'Library › Tapestries'),
    today: libToday,
    steps: ['Open Library › Tapestries: James (latest seal) then Ecclesiastes. Compare with plates/screen-library.png; tap James for plates/screen-zoom.png.'],
    assumptions: [`${E_SAMPLE} sealed 20 days earlier; then ${J_SAMPLE} James sealed last so it lists first.`],
  });
  add({
    ...journal('screen-day-library', 'S13', [...shift(E({ picks: { 12: 4 } }), -20), ...J()], 'Library › Tapestries (reading light Day)'),
    today: { date: libToday.date, minutes: LIGHT_MINUTES.day },
    steps: ['Set Aa › Reading light › Day, open Library › Tapestries; compare with plates/screen-day-library.png.'],
    assumptions: ['As screen-library, but Ecclesiastes 12 carries the 12:4 songbird (the plate shows the bird, no blossom).'],
  });
  const many = ['genesis', 'ruth', 'jonah', 'mark', 'john', 'acts', 'romans', 'philippians', 'jude', 'proverbs', 'isaiah', 'revelation'];
  add({
    ...journal('lib-long', 'S13', [...shift(E(), -40), ...shift(J(), -30), ...many.map((book, i) => ({ book, chapter: 1, date: addDays(DEMO_END, -(many.length - 1 - i)), minutes: LIGHT_MINUTES.dusk }))], 'Library › Tapestries'),
    today: libToday,
    steps: ['Library › Tapestries lists 14 pieces; scroll the whole list and back, watching for blank thumbnails and stutter.'],
    assumptions: ['James and Ecclesiastes samples, then chapter 1 of twelve more books, one a day ending 17 Dec.'],
  });
  add(live('proposal-empty', 'S13', [], { book: 'jonah', chapter: 1 }, libToday, 'Library › Tapestries', ['Nothing sealed yet. Library › Tapestries shows the empty state; compare with plates/proposal-empty.png. Read › Jonah 1 is the S12 fish offer (hold to seal).'], {
    file: 'fresh-jonah',
    assumptions: ['A fresh start on Jonah 1, nothing sealed.'],
  }));
  add({
    ...journal('proposal-panels', 'S13', daily('psalms', 1, 21, 'night'), 'Library › Tapestries'),
    today: libToday,
    steps: ['Library › Tapestries shows Psalms 1–20 (20 of 20) and 21–40 (1 of 20); compare with plates/proposal-panels.png.'],
    assumptions: ['Psalms 1–21 read daily at night ending 17 Dec.'],
  });
  add(live('acts-offer', 'S12', daily('acts', 1, 13, 'day', addDays(DEMO_END, -1)), { book: 'acts', chapter: 14 }, { date: DEMO_END, minutes: LIGHT_MINUTES.day }, 'Read › Acts 14 (unsealed)', [
    'Hold to seal Acts 14: the sheet offers 14:5 and 14:15. Then seal Acts 15: no word matches, so no prompt.',
  ], { assumptions: ['Acts 1–13 read daily by day ending 16 Dec; today 17 Dec at noon.'] }));
  add(live('neh-door', 'S12', daily('nehemiah', 1, 2, 'day', addDays(DEMO_END, -1)), { book: 'nehemiah', chapter: 3 }, { date: DEMO_END, minutes: LIGHT_MINUTES.day }, 'Read › Nehemiah 3 (unsealed)', [
    'Hold to seal Nehemiah 3 (city family; "doors" in 3:1, 3:3, 3:6…): the sheet should offer a door (lit doorway).',
  ], { assumptions: ['Nehemiah 1–2 read daily by day ending 16 Dec; today 17 Dec at noon.'] }));
  add(live('cor-door', 'S12', daily('2corinthians', 1, 1, 'day', addDays(DEMO_END, -1)), { book: '2corinthians', chapter: 2 }, { date: DEMO_END, minutes: LIGHT_MINUTES.day }, 'Read › 2 Corinthians 2 (unsealed)', [
    'Hold to seal 2 Corinthians 2 (city family; "a door was opened" 2:12): the sheet should offer a door.',
  ], { assumptions: ['2 Corinthians 1 read 16 Dec by day; today 17 Dec at noon.'] }));
  // Plates j05-v2 and j05-v14 show no linen (plain teal where chapter 3's
  // patch would be), unlike j-many and screen-flask: those two read daily.
  const unbroken = new Set([2, 14]);
  for (const v of [2, 7, 9, 14, 18]) {
    const away = unbroken.has(v);
    add(journal(`j05-v${v}`, 'S09', J({ picks: { 5: v }, ...(away ? { days: 0 } : {}) }), `Read › James 5 journal with 5:${v} woven`, {
      assumptions: [
        away
          ? `James 1–5 read daily at dawn 13–17 Dec, no days away (the plate shows no linen), 5:${v} chosen. The detail is still editable today.`
          : `${J_SAMPLE} With 5:${v} chosen instead of 5:18. The detail is still editable today.`,
      ],
      steps: [`Read opens on the James 5 journal with 5:${v} woven. Compare with plates/j05-v${v}.webp and the caption crop with plates/j05-v${v}-detail.webp.`],
    }));
  }
  return plates;
}

export const PLATES: readonly PlateFixture[] = Object.freeze(buildPlates());

export function plateFixture(id: string): PlateFixture {
  const p = PLATES.find((x) => x.plate === id);
  if (!p) throw new Error(`Unknown plate ${id}. Known: ${PLATES.map((x) => x.plate).join(', ')}`);
  return p;
}

// ---------------------------------------------------------------------------
// Building

/** Epoch ms of a local (UTC) date and minutes after midnight. */
export function instant(date: string, minutes: number): number {
  return Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
}

const CANON: Canon = { verseIds: bundledVerseIds, chapterTotal: bundledChapterCount };

export interface PickOutcome {
  chapter: number;
  date: string;
  verse: number;
  ok: boolean;
  reason?: string;
}

export interface BuiltFixture {
  db: SqlDb;
  picks: PickOutcome[];
  exportedAt: number;
}

function assertUtc(): void {
  if (new Date(Date.UTC(2026, 6, 1)).getTimezoneOffset() !== 0 || new Date(Date.UTC(2026, 0, 1)).getTimezoneOffset() !== 0) {
    throw new Error('Plate fixtures must be built with TZ=UTC (plate-fixtures.mjs sets it; tests set process.env.TZ).');
  }
}

/** Builds the plate's history into a fresh migrated in-memory db through the app's own writers. */
export function buildFixtureDb(p: PlateFixture, openDb: () => SqlDb): BuiltFixture {
  assertUtc();
  const db = openDb();
  migrate(db);
  let now = instant(p.seals[0]?.date ?? p.today.date, Math.max(0, (p.seals[0]?.minutes ?? p.today.minutes) - 30));
  const log = new Log({ db, buildSha: BUILD_SHA, now: () => now });
  const first = p.seals[0] ?? { book: p.cursor!.book, chapter: p.cursor!.chapter };
  const init = initialiseReading({ db, log, now: () => now }, { book: first.book, chapter: first.chapter, nextBook: p.nextBook });
  if (!init.ok) throw new Error(`initialiseReading failed: ${init.message}`);
  if (p.sittingLength) meta.set(db, 'sitting_length', p.sittingLength);

  const picks: PickOutcome[] = [];
  let cursor = { book: first.book, chapter: first.chapter, sitting: 0, verse: '' };
  for (const s of p.seals) {
    now = instant(s.date, s.minutes);
    const ids = bundledVerseIds(s.book, s.chapter);
    const [f, l] = s.range ?? [ids[0], ids[ids.length - 1]];
    const sittingIds = ids.filter((v) => v >= f && v <= l);
    log.write({ type: 'seal', book: s.book, chapter: s.chapter, sitting: s.sitting ?? 0, before_nudge: 1, verses_count: sittingIds.length, verse_first: f, verse_last: l });
    deriveDayRow(db, log, s.date);
    if (s.pick !== undefined) {
      now += 60_000;
      picks.push(writePick(db, log, s, sittingIds));
    }
    // The cursor moves on as session.seal would; finishing a book starts the queued one.
    const total = bundledChapterCount(s.book);
    if (l < ids[ids.length - 1]) cursor = { book: s.book, chapter: s.chapter, sitting: (s.sitting ?? 0) + 1, verse: String(l + 1) };
    else if (s.chapter < total) cursor = { book: s.book, chapter: s.chapter + 1, sitting: 0, verse: '' };
    else {
      log.write({ type: 'book_finish', book: s.book, chapter: s.chapter });
      log.write({ type: 'book_start', book: p.nextBook, chapter: 1 });
      cursor = { book: p.nextBook, chapter: 1, sitting: 0, verse: '' };
      meta.set(db, 'book_started_local_date', s.date);
    }
  }
  if (p.cursor) cursor = { book: p.cursor.book, chapter: p.cursor.chapter, sitting: 0, verse: '' };
  meta.set(db, 'current_book', cursor.book);
  meta.set(db, 'current_chapter', String(cursor.chapter));
  meta.set(db, 'current_sitting', String(cursor.sitting));
  meta.set(db, 'current_verse', cursor.verse);
  // A queued next book, so a finished book's journal shows no "choose next" prompt the plate lacks.
  const readBook = p.seals.length > 0 ? last(p.seals).book : first.book;
  meta.set(db, 'next_book', [p.nextBook, 'jude', 'proverbs'].find((b) => b !== cursor.book && b !== readBook)!);
  meta.set(db, 'watermark', addDays(p.today.date, -1));

  const exportedAt = instant(p.today.date, p.today.minutes);
  // The edition's review store is active (no passages, so no cards): no activation runs after restore.
  importLegacy(db, { now: exportedAt, today: p.today.date });
  return { db, picks, exportedAt };
}

function writePick(db: SqlDb, log: Log, s: SealSpec, sittingIds: number[]): PickOutcome {
  const base = { chapter: s.chapter, date: s.date, verse: s.pick! };
  const state = loadSealPickState(db, CANON, { day: s.date, book: s.book, chapter: s.chapter });
  if (!state) return { ...base, ok: false, reason: 'no pick state' };
  const offers = eligibleChoices({
    book: s.book,
    chapter: s.chapter,
    sittingIds,
    range: state.expectedSeal.range,
    scene: state.preChoiceScene,
    reservations: state.preChoiceReservations,
    coveredInPanel: state.coveredInPanel,
  });
  const offer = offers.find((o) => o.verse === s.pick);
  if (!offer) return { ...base, ok: false, reason: `not offered (offers: ${offers.map((o) => o.verse).join(', ') || 'none'})` };
  const res = savePick(db, log, state.expectedSeal, state.latestPickId, offers.map((o) => o.verse), s.pick!, offer.previewKey, { canon: CANON, sittingIds });
  return res.ok ? { ...base, ok: true } : { ...base, ok: false, reason: res.reason };
}

/** The file Backup.restoreFrom reads: an unencrypted StoredFile wrapping a format-2 dump. */
export interface FixtureFile {
  formatVersion: 1;
  encrypted: false;
  payload: BackupDump;
}

export function backupFile(built: BuiltFixture): FixtureFile {
  return { formatVersion: 1, encrypted: false, payload: buildDump(built.db, () => built.exportedAt, { format: 2 }) };
}

/** `toybox date` set format, MMDDhhmmYYYY.ss, UTC. */
function adbDate(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${d.getUTCFullYear()}.00`;
}

export function fileName(p: PlateFixture): string {
  return `${p.file}.backup.json`;
}

export function manifestEntry(p: PlateFixture, built: BuiltFixture) {
  const clock = instant(p.today.date, p.today.minutes);
  const seals = p.seals.map((s) => {
    const t = sealTime(instant(s.date, s.minutes), 0);
    return `${s.book} ${s.chapter}${s.range ? `:${s.range[0]}–${s.range[1]}` : ''} · ${s.date} ${String(Math.floor(s.minutes / 60)).padStart(2, '0')}:${String(s.minutes % 60).padStart(2, '0')} · ${t?.light}`;
  });
  return {
    file: fileName(p),
    slice: p.slice,
    mode: p.mode,
    open: p.open,
    clock: { utc: new Date(clock).toISOString(), timeZone: FIXTURE_TZ, adbDate: adbDate(clock) },
    seals,
    picksWoven: built.picks.filter((x) => x.ok).map((x) => `${x.chapter}:${x.verse}`),
    picksRejected: built.picks.filter((x) => !x.ok).map((x) => `${x.chapter}:${x.verse} (${x.reason})`),
    steps: p.steps,
    assumptions: p.assumptions,
    ...(p.limit ? { limit: p.limit } : {}),
  };
}

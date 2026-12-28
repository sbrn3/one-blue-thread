import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import { lightFor } from './art/registry';
import { MotionPreference } from './motion';
import { ReaderPalette } from './readerPalette';
import { DEFAULT_SEAL_GESTURE, readSealGesture, writeSealGesture, type SealGesture } from './sealGesture';
import { LIGHT_NAMES, tokens, type Light, type LightChoice, type LightPalette } from './tokens';

// The reader's appearance (docs/plans/interface-audit S11; mockup
// lightingOptions, lightButtons, hourAtOpen, automatic). One provider above
// every tab and overlay holds the reader's text size, artwork, reduce-motion
// choice and reading light, kept in SQLite meta. Auto reads the local clock
// once per opening (a cold start, or a return from the background), never the
// logical day and never the review's own clock, so the page never relights
// while it is being read. The local reduce-motion choice reaches every
// animation through MotionPreference, combined there with the OS setting.

export interface AppearanceValue {
  /** The reader's choice. */
  light: LightChoice;
  /** The light the page is drawn in: a sky-drag preview while one is held, else the choice. */
  resolved: Light;
  palette: LightPalette;
  /** The neutral dark ground for the memory review under this light. */
  reviewGround: string;
  /** Index into tokens.reading.scale. */
  scaleIndex: number;
  /** The multiplier for Scripture's size and leading. */
  textScale: number;
  artwork: boolean;
  reduceMotion: boolean;
  /** study-notes S04: accent stitch under verses with their own study note. */
  noteMarks: boolean;
  /** study-notes S04: inline coloured dictionary links in Scripture. */
  dictionaryWords: boolean;
  /** seal-flow S01: how the reader seals, chosen in Settings → Reading → Seal gesture. */
  sealGesture: SealGesture;
  setLight: (choice: LightChoice) => void;
  /** A held preview, or null to drop it. Never stored. */
  previewLight: (choice: LightChoice | null) => void;
  setScale: (index: number) => void;
  setArtwork: (on: boolean) => void;
  setReduceMotion: (on: boolean) => void;
  setNoteMarks: (on: boolean) => void;
  setDictionaryWords: (on: boolean) => void;
  /** Saves first, then publishes. False when the save failed: the active value is unchanged. */
  setSealGesture: (next: SealGesture) => boolean;
  /** seal-flow S01 fix: the reading options are over the page (study-notes S03: one sheet). */
  pickerOpen: boolean;
  /** study-notes S03: Reading options (src/ui/ReadingOptions.tsx), from the date, the sky, either Aa or Settings. */
  openPicker: () => void;
  closePicker: () => void;
}

const KEY = {
  scale: 'appearance_text_scale',
  artwork: 'appearance_artwork',
  reduce: 'appearance_reduce_motion',
  light: 'appearance_light',
  noteMarks: 'appearance_note_marks',
  dictionaryWords: 'appearance_dictionary_words',
} as const;

const DEFAULT_SCALE = Math.max(0, tokens.reading.scale.indexOf(tokens.reading.defaultScale));
const noop = () => undefined;

function valueFor(
  light: LightChoice,
  preview: LightChoice | null,
  hour: number,
  scaleIndex: number,
  artwork: boolean,
  reduceMotion: boolean,
  noteMarks: boolean,
  dictionaryWords: boolean,
) {
  const resolved = lightFor(preview ?? light, hour);
  return {
    light,
    resolved,
    palette: tokens.light.palette[resolved],
    reviewGround: resolved === 'night' ? tokens.color.reviewNight : tokens.color.reviewInk,
    scaleIndex,
    textScale: tokens.reading.scale[scaleIndex] ?? tokens.reading.defaultScale,
    artwork,
    reduceMotion,
    noteMarks,
    dictionaryWords,
  };
}

/** Outside a provider (the dev proof, a test harness): Day light, standard size, art on, nothing stored. */
const Context = createContext<AppearanceValue>({
  ...valueFor('day', null, 12, DEFAULT_SCALE, true, false, true, true),
  setLight: noop,
  previewLight: noop,
  setScale: noop,
  setArtwork: noop,
  setReduceMotion: noop,
  setNoteMarks: noop,
  setDictionaryWords: noop,
  sealGesture: DEFAULT_SEAL_GESTURE,
  setSealGesture: () => false,
  pickerOpen: false,
  openPicker: noop,
  closePicker: noop,
});

export function useAppearance(): AppearanceValue {
  return useContext(Context);
}

/**
 * Gives what it holds the reader's tone (./readerPalette): the resolved light's
 * palette. Only the Read pane and the reader's own sheets are wrapped in it.
 */
export function ReaderTone({ children }: { children: ReactNode }) {
  const { palette } = useAppearance();
  return <ReaderPalette.Provider value={palette}>{children}</ReaderPalette.Provider>;
}

const readHour = () => new Date().getHours();

function storedLight(raw: string | null): LightChoice {
  return LIGHT_NAMES.includes(raw as LightChoice) ? (raw as LightChoice) : 'auto';
}

function storedScale(raw: string | null): number {
  const n = Number(raw);
  return raw !== null && Number.isInteger(n) && n >= 0 && n < tokens.reading.scale.length ? n : DEFAULT_SCALE;
}

export function Appearance({ db, children }: { db: SqlDb; children: ReactNode }) {
  const [light, setLightState] = useState(() => storedLight(meta.get(db, KEY.light)));
  const [scaleIndex, setScaleState] = useState(() => storedScale(meta.get(db, KEY.scale)));
  const [artwork, setArtworkState] = useState(() => meta.get(db, KEY.artwork) !== '0');
  const [reduceMotion, setReduceState] = useState(() => meta.get(db, KEY.reduce) === '1');
  const [noteMarks, setNoteMarksState] = useState(() => meta.get(db, KEY.noteMarks) !== '0');
  const [dictionaryWords, setDictionaryWordsState] = useState(() => meta.get(db, KEY.dictionaryWords) !== '0');
  const [preview, setPreview] = useState<LightChoice | null>(null);
  // seal-flow S01: read with the provider, and again when the database is replaced.
  const [sealGesture, setSealGestureState] = useState<SealGesture>(() => readSealGesture(db));
  const gestureDb = useRef(db);
  useEffect(() => {
    if (gestureDb.current === db) return;
    gestureDb.current = db;
    setSealGestureState(readSealGesture(db));
  }, [db]);

  // The hour Auto uses: read at opening, and again only when the app comes back from the background.
  const [hour, setHour] = useState(readHour);
  const wasAway = useRef(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') wasAway.current = true;
      else if (state === 'active' && wasAway.current) {
        wasAway.current = false;
        setHour(readHour());
      }
    });
    return () => sub.remove();
  }, []);

  const [pickerOpen, setPickerOpen] = useState(false);

  const setLight = useCallback(
    (choice: LightChoice) => {
      meta.set(db, KEY.light, choice);
      setLightState(choice);
    },
    [db],
  );
  const setScale = useCallback(
    (index: number) => {
      const i = storedScale(String(index));
      meta.set(db, KEY.scale, String(i));
      setScaleState(i);
    },
    [db],
  );
  const setArtwork = useCallback(
    (on: boolean) => {
      meta.set(db, KEY.artwork, on ? '1' : '0');
      setArtworkState(on);
    },
    [db],
  );
  const setReduceMotion = useCallback(
    (on: boolean) => {
      meta.set(db, KEY.reduce, on ? '1' : '0');
      setReduceState(on);
    },
    [db],
  );
  const setNoteMarks = useCallback(
    (on: boolean) => {
      meta.set(db, KEY.noteMarks, on ? '1' : '0');
      setNoteMarksState(on);
    },
    [db],
  );
  const setDictionaryWords = useCallback(
    (on: boolean) => {
      meta.set(db, KEY.dictionaryWords, on ? '1' : '0');
      setDictionaryWordsState(on);
    },
    [db],
  );
  const setSealGesture = useCallback(
    (next: SealGesture) => {
      if (!writeSealGesture(db, next)) return false;
      setSealGestureState(next);
      return true;
    },
    [db],
  );
  const openPicker = useCallback(() => setPickerOpen(true), []);
  const closePicker = useCallback(() => setPickerOpen(false), []);

  const value = useMemo<AppearanceValue>(
    () => ({
      ...valueFor(light, preview, hour, scaleIndex, artwork, reduceMotion, noteMarks, dictionaryWords),
      setLight,
      previewLight: setPreview,
      setScale,
      setArtwork,
      setReduceMotion,
      setNoteMarks,
      setDictionaryWords,
      sealGesture,
      setSealGesture,
      pickerOpen,
      openPicker,
      closePicker,
    }),
    [light, preview, hour, scaleIndex, artwork, reduceMotion, noteMarks, dictionaryWords, sealGesture, pickerOpen, setLight, setScale, setArtwork, setReduceMotion, setNoteMarks, setDictionaryWords, setSealGesture, openPicker, closePicker],
  );

  return (
    <MotionPreference.Provider value={reduceMotion}>
      <Context.Provider value={value}>
        {children}
      </Context.Provider>
    </MotionPreference.Provider>
  );
}

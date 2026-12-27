import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import { Engraving } from './art/Engraving';
import { lightFor, type ArtRef } from './art/registry';
import { ActionButton, ChoiceChip } from './controls';
import { MotionPreference } from './motion';
import { ActionBar, Page, PageHeader } from './Page';
import { ReaderPalette } from './readerPalette';
import { DEFAULT_SEAL_GESTURE, readSealGesture, writeSealGesture, type SealGesture } from './sealGesture';
import { Sheet } from './Sheet';
import { LIGHT_NAMES, tokens, type Light, type LightChoice, type LightPalette } from './tokens';

// The reader's appearance (docs/plans/interface-audit S11; mockup
// lightingOptions, lightButtons, hourAtOpen, automatic). One provider above
// every tab and overlay holds the reader's text size, artwork, reduce-motion
// choice and reading light, kept in SQLite meta. Auto reads the local clock
// once per opening (a cold start, or a return from the background), never the
// logical day and never the review's own clock, so the page never relights
// while it is being read. The local reduce-motion choice reaches every
// animation through MotionPreference, combined there with the OS setting.

export type PickerKind = 'light' | 'type';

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
  /** seal-flow S01: how the reader seals, chosen in Settings → Reading → Seal gesture. */
  sealGesture: SealGesture;
  setLight: (choice: LightChoice) => void;
  /** A held preview, or null to drop it. Never stored. */
  previewLight: (choice: LightChoice | null) => void;
  setScale: (index: number) => void;
  setArtwork: (on: boolean) => void;
  setReduceMotion: (on: boolean) => void;
  /** Saves first, then publishes. False when the save failed: the active value is unchanged. */
  setSealGesture: (next: SealGesture) => boolean;
  /** seal-flow S01 fix: the light picker or Aa sheet is over the page. */
  pickerOpen: boolean;
  /** The light picker (from the date or the sky) or the reading settings (from Aa). */
  openPicker: (kind: PickerKind, reference?: ArtRef) => void;
}

const KEY = {
  scale: 'appearance_text_scale',
  artwork: 'appearance_artwork',
  reduce: 'appearance_reduce_motion',
  light: 'appearance_light',
} as const;

const DEFAULT_SCALE = Math.max(0, tokens.reading.scale.indexOf(tokens.reading.defaultScale));
const noop = () => undefined;

function valueFor(light: LightChoice, preview: LightChoice | null, hour: number, scaleIndex: number, artwork: boolean, reduceMotion: boolean) {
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
  };
}

/** Outside a provider (the dev proof, a test harness): Day light, standard size, art on, nothing stored. */
const Context = createContext<AppearanceValue>({
  ...valueFor('day', null, 12, DEFAULT_SCALE, true, false),
  setLight: noop,
  previewLight: noop,
  setScale: noop,
  setArtwork: noop,
  setReduceMotion: noop,
  sealGesture: DEFAULT_SEAL_GESTURE,
  setSealGesture: () => false,
  pickerOpen: false,
  openPicker: noop,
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

  const [picker, setPicker] = useState<{ kind: PickerKind; reference?: ArtRef } | null>(null);
  const close = useCallback(() => setPicker(null), []);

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
  const setSealGesture = useCallback(
    (next: SealGesture) => {
      if (!writeSealGesture(db, next)) return false;
      setSealGestureState(next);
      return true;
    },
    [db],
  );
  const openPicker = useCallback((kind: PickerKind, reference?: ArtRef) => setPicker({ kind, reference }), []);

  const value = useMemo<AppearanceValue>(
    () => ({
      ...valueFor(light, preview, hour, scaleIndex, artwork, reduceMotion),
      setLight,
      previewLight: setPreview,
      setScale,
      setArtwork,
      setReduceMotion,
      sealGesture,
      setSealGesture,
      pickerOpen: picker !== null,
      openPicker,
    }),
    [light, preview, hour, scaleIndex, artwork, reduceMotion, sealGesture, picker, setLight, setScale, setArtwork, setReduceMotion, setSealGesture, openPicker],
  );

  return (
    <MotionPreference.Provider value={reduceMotion}>
      <Context.Provider value={value}>
        {children}
        <LightSheet visible={picker?.kind === 'light'} reference={picker?.reference} onClose={close} />
        <TypeSheet
          visible={picker?.kind === 'type'}
          onClose={close}
          onLight={() => setPicker((p) => ({ kind: 'light', reference: p?.reference }))}
        />
      </Context.Provider>
    </MotionPreference.Provider>
  );
}

const LIGHT_LABEL: Record<LightChoice, string> = { auto: 'Auto', dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Night' };
const SIZE_LABEL = ['Small', 'Standard', 'Large', 'Largest'];

/** The reader's sheets sit outside the reader's tone, so they say their own ground: light icons only under Night. */
const statusBarFor = (light: Light) => (light === 'night' ? 'light' : 'dark');

/** The reading light: the chapter's sky in each light, five choices and what Auto means. */
function LightSheet({ visible, reference, onClose }: { visible: boolean; reference?: ArtRef; onClose: () => void }) {
  const a = useAppearance();
  return (
    <Sheet visible={visible} onRequestClose={onClose} statusBar={statusBarFor(a.resolved)}>
      <ReaderTone>
        <Page
          tone="reader"
          header={<PageHeader title="Reading light" onBack={onClose} backLabel="Close" tone="reader" />}
          footer={
            <ActionBar tone="reader">
              <ActionButton label="Done" onPress={onClose} />
            </ActionBar>
          }
        >
          {reference && a.artwork ? <Engraving reference={reference} light={a.resolved} style={styles.plate} /> : null}
          <View style={[styles.chips, styles.oneRow]} accessibilityLabel="Reading light">
            {LIGHT_NAMES.map((choice) => (
              <ChoiceChip key={choice} label={LIGHT_LABEL[choice]} selected={a.light === choice} onPress={() => a.setLight(choice)} style={styles.fit} />
            ))}
          </View>
          <Text style={[styles.note, { color: a.palette.muted }]}>
            {a.light === 'auto'
              ? `Auto follows the local time when the app opens: ${LIGHT_LABEL[a.resolved].toLowerCase()} now.`
              : 'This light stays until you change it.'}
          </Text>
        </Page>
      </ReaderTone>
    </Sheet>
  );
}

/** Aa: the text size, the artwork and motion, with a way on to the light. */
function TypeSheet({ visible, onClose, onLight }: { visible: boolean; onClose: () => void; onLight: () => void }) {
  const a = useAppearance();
  const sample = tokens.reading.scripture;
  const label = [styles.label, { color: a.palette.muted }];
  return (
    <Sheet visible={visible} onRequestClose={onClose} statusBar={statusBarFor(a.resolved)}>
      <ReaderTone>
        <Page
          tone="reader"
          header={<PageHeader title="Reading settings" onBack={onClose} backLabel="Close" tone="reader" />}
          footer={
            <ActionBar tone="reader">
              <ActionButton label="Done" onPress={onClose} />
            </ActionBar>
          }
        >
          <Text style={label}>Text size</Text>
          <Text
            style={[styles.sample, { color: a.palette.ink, fontSize: sample.fontSize * a.textScale, lineHeight: sample.lineHeight * a.textScale }]}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            Aa
          </Text>
          <View style={[styles.chips, styles.oneRow]}>
            {tokens.reading.scale.map((_, i) => (
              <ChoiceChip key={i} label={SIZE_LABEL[i] ?? String(i + 1)} selected={a.scaleIndex === i} onPress={() => a.setScale(i)} style={styles.fit} />
            ))}
          </View>
          <Text style={label}>Page</Text>
          <View style={styles.chips}>
            <ChoiceChip label="Show artwork" selected={a.artwork} onPress={() => a.setArtwork(!a.artwork)} />
            <ChoiceChip label="Reduce motion" selected={a.reduceMotion} onPress={() => a.setReduceMotion(!a.reduceMotion)} />
          </View>
          <Text style={[styles.note, { color: a.palette.muted }]}>Your phone’s own reduce-motion setting always applies as well.</Text>
          <ActionButton label={`Reading light: ${LIGHT_LABEL[a.light]}`} variant="secondary" onPress={onLight} style={styles.lightRow} />
        </Page>
      </ReaderTone>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  plate: { marginBottom: tokens.space[4], borderRadius: tokens.radius.panel },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space[2], marginBottom: tokens.space[3] },
  // edition-fidelity-complete S04: the five lights and the four sizes share one row,
  // never orphaning Night or Largest. Each chip grows from its label and may shrink.
  oneRow: { flexWrap: 'nowrap', gap: tokens.space[1] + 2 },
  fit: { flexGrow: 1, flexShrink: 1, paddingHorizontal: tokens.space[2] },
  label: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 13,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: tokens.space[4],
    marginBottom: tokens.space[2],
  },
  sample: { fontFamily: tokens.font.scripture, marginBottom: tokens.space[2] },
  note: { fontFamily: tokens.font.display, fontSize: 14, lineHeight: 20 },
  lightRow: { marginTop: tokens.space[6] },
});

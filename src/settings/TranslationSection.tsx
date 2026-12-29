import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { SqlDb } from '../log/db';
import { meta } from '../log/log';
import type { LookaheadService } from '../services';
import { API_BIBLE_CACHE_MAX_AGE_MS, computeLookaheadTargets, countCachedForWindow, DEFAULT_BIBLE_PROXY_URL } from '../text';
import { bookName } from '../text/canon';
import type { Provider, TranslationService } from '../text/translationService';
import { ActionButton } from '../ui/controls';
import { KeyGuide } from '../ui/KeyGuide';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { tokens } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  body: { color: p.muted },
  strong: { color: p.ink },
  btn: { borderColor: p.edge },
  card: { borderColor: p.edge },
  cardSelected: { borderColor: p.accent, backgroundColor: p.soft },
  cardTitle: { color: p.ink },
  cardNote: { color: p.muted },
  input: { borderColor: p.edge, backgroundColor: p.soft, color: p.ink },
  placeholder: p.muted,
  offlineBox: { borderColor: p.edge, backgroundColor: p.soft },
  offlineTitle: { color: p.ink },
  disclosure: { borderColor: p.edge },
  disclosureText: { color: p.accent },
}));

interface TranslationSectionProps {
  translation: TranslationService;
  /** Optional lookahead service for offline cache counts and travel top-up. */
  lookahead?: LookaheadService | null;
  /** Optional DB handle used to read the current reading cursor for lookahead targets. */
  db?: SqlDb;
  /** Called after a successful switch — the caller (Knot → App.tsx) rebuilds services so it takes effect. */
  onChanged: () => void;
  /** A key typed or a provider picked but not yet saved: Settings asks before Back or Close would lose it. */
  onDirty?: (dirty: boolean) => void;
}

export const WEB_NAME = 'World English Bible (WEB)';
const LABEL: Record<Provider, string> = { niv: 'NIV', nlt: 'NLT', esv: 'ESV' };
const CARD_NOTE: Record<Provider, string> = {
  niv: 'New International Version — free, fetches chapters online',
  nlt: 'New Living Translation — free, fetches chapters online',
  esv: 'English Standard Version — requires free api.esv.org key',
};

export function translationName(current: Provider | null): string {
  return current ? LABEL[current] : WEB_NAME;
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function formatRange(targets: Array<{ book: string; chapter: number }>): string {
  if (targets.length === 0) return '';
  const first = `${bookName(targets[0].book)} ${targets[0].chapter}`;
  if (targets.length === 1) return first;
  const lastTarget = targets[targets.length - 1];
  return `${first} – ${bookName(lastTarget.book)} ${lastTarget.chapter}`;
}

/**
 * §04/§19 — translation is a confound (logged inside TranslationService), so
 * this mirrors BackupSection's shape (inline form, busy state, Alert on
 * failure) rather than inventing new knot chrome. NIV and NLT work immediately
 * via the built-in stateless proxy; a personal API key is still proved with a
 * live round-trip before it is ever saved (docs/plans/knot-translation-switch).
 */
export function TranslationSection({ translation, lookahead, db, onChanged, onDirty }: TranslationSectionProps) {
  const t = readerTone(useReaderPalette());
  const [current, setCurrent] = useState(() => translation.current());
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<Provider | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [showOwnKey, setShowOwnKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [progress, setProgress] = useState<{ cached: number; total: number } | null>(null);
  const [prepareNote, setPrepareNote] = useState<string | null>(null);
  const [cacheTick, setCacheTick] = useState(0);
  // interface-audit S15: each verification is numbered. Cancel, another pick or
  // leaving the page moves the number on, so a late answer commits nothing.
  const attempt = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      attempt.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      onDirty?.(false);
    },
    [onDirty],
  );
  const dirty =
    editing &&
    (picked !== current ||
      (picked === 'esv' && apiKey.trim() !== (translation.keyFor('esv') ?? '')) ||
      ((picked === 'niv' || picked === 'nlt') && showOwnKey && apiKey.trim() !== (translation.keyFor(picked) ?? '')));
  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty, onDirty]);

  const targets = useMemo(() => {
    if (!current || !db) return [];
    const book = meta.get(db, 'current_book');
    if (!book) return [];
    const chapter = Math.max(1, parseInt(meta.get(db, 'current_chapter') ?? '', 10) || 1);
    const nextBook = meta.get(db, 'next_book') || null;
    return computeLookaheadTargets({ book, chapter }, nextBook, current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, db, cacheTick]);

  const windowStatus = useMemo(() => {
    if (!current || targets.length === 0) return null;
    if (lookahead) return lookahead.countCached(targets);
    if (db) return countCachedForWindow(db, LABEL[current], targets, { maxAgeMs: API_BIBLE_CACHE_MAX_AGE_MS });
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, targets, lookahead, db, cacheTick]);

  const startEdit = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPreparing(false);
    setProgress(null);
    setPrepareNote(null);
    setPicked(current);
    setApiKey(current ? (translation.keyFor(current) ?? '') : '');
    setShowOwnKey(false);
    setEditing(true);
  };

  const pick = (provider: Provider | null) => {
    if (provider === picked) return; // re-tapping the selected card must not clobber typing
    attempt.current += 1;
    setBusy(false);
    setPicked(provider);
    setShowOwnKey(false);
    setApiKey(provider ? (translation.keyFor(provider) ?? '') : ''); // a key used before is kept per provider
  };

  const saveLicensed = async () => {
    const key = apiKey.trim();
    if (!picked || !key) return;
    const mine = ++attempt.current;
    setBusy(true);
    let validated;
    try {
      validated = await translation.validate(picked, key);
    } catch (e) {
      if (attempt.current !== mine) return;
      setBusy(false);
      // The key stays in the field for a retry; the message never repeats it.
      Alert.alert('Could not verify that key', errorMessage(e).split(key).join('…'));
      return;
    }
    if (attempt.current !== mine) return;
    translation.set(picked, key, validated);
    setBusy(false);
    setCurrent(picked);
    setApiKey('');
    setShowOwnKey(false);
    setEditing(false);
    setPrepareNote(null);
    onChanged();
  };

  const useBuiltIn = () => {
    if (picked !== 'niv' && picked !== 'nlt') return;
    attempt.current += 1;
    setBusy(false);
    translation.setBuiltIn(picked);
    setCurrent(picked);
    setApiKey('');
    setShowOwnKey(false);
    setEditing(false);
    setPrepareNote(null);
    onChanged();
  };

  const useBuiltInInstead = () => {
    if (picked !== 'niv' && picked !== 'nlt') return;
    attempt.current += 1;
    setBusy(false);
    translation.clearKey(picked);
    translation.setBuiltIn(picked);
    setCurrent(picked);
    setApiKey('');
    setShowOwnKey(false);
    setEditing(false);
    setPrepareNote(null);
    onChanged();
  };

  const cancel = () => {
    attempt.current += 1;
    setBusy(false);
    setApiKey('');
    setShowOwnKey(false);
    setPicked(current);
    setEditing(false);
  };

  const useWeb = () => {
    attempt.current += 1;
    translation.setOffline();
    setCurrent(null);
    setShowOwnKey(false);
    setEditing(false);
    setPrepareNote(null);
    onChanged();
  };

  const prepareUpcoming = async () => {
    if (!lookahead || targets.length === 0 || preparing) return;
    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;
    setPreparing(true);
    setPrepareNote(null);
    setProgress({ cached: windowStatus?.cached ?? 0, total: targets.length });
    try {
      const result = await lookahead.prefetch({
        targets,
        signal: controller.signal,
        onProgress: (p) => {
          if (abortRef.current !== controller) return;
          setProgress(p);
        },
      });
      if (abortRef.current !== controller) return;
      setCacheTick((n) => n + 1);
      if (result.stoppedOnError) {
        setPrepareNote('Could not reach the translation right now. Existing offline chapters are kept.');
      } else if (result.fetched === 0 && result.skipped > 0) {
        setPrepareNote('All upcoming chapters are already ready offline.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setPreparing(false);
        setProgress(null);
      }
    }
  };

  if (!editing) {
    const activeBuiltIn = (current === 'niv' || current === 'nlt') && !translation.usesOwnKey(current);
    const proxyUnconfigured = activeBuiltIn && !DEFAULT_BIBLE_PROXY_URL;
    const rangeLabel = formatRange(targets);
    const prepareLabel = current === 'esv' ? 'Prepare upcoming chapters' : 'Prepare next 14 chapters';

    return (
      <View style={styles.wrap}>
        <Text style={[styles.body, t?.body]}>
          Reading in <Text style={[styles.strong, t?.strong]}>{translationName(current)}</Text>.
          {current ? '' : ' Public domain, always available offline.'}
        </Text>

        {current !== null && (
          <View style={[styles.offlineBox, t?.offlineBox]}>
            <Text style={[styles.offlineTitle, t?.offlineTitle]}>Offline availability</Text>
            {windowStatus && rangeLabel ? (
              <Text style={[styles.body, t?.body]}>
                Ready offline: <Text style={[styles.strong, t?.strong]}>{windowStatus.cached} of {windowStatus.total}</Text> upcoming chapters ({rangeLabel})
              </Text>
            ) : null}
            <Text style={[styles.note, t?.cardNote]}>Entire Bible always offline in WEB.</Text>
            {proxyUnconfigured ? (
              <Text style={[styles.note, t?.cardNote]}>
                Built-in access is not configured in this build yet. Reading falls back to WEB unless you add your own API.Bible key.
              </Text>
            ) : null}
            {lookahead && targets.length > 0 ? (
              <View style={styles.prepareWrap}>
                <ActionButton
                  label={prepareLabel}
                  variant="secondary"
                  busy={preparing}
                  onPress={() => void prepareUpcoming()}
                  style={[styles.btn, t?.btn]}
                />
                {preparing && progress ? (
                  <Text style={[styles.note, t?.cardNote]} accessibilityLiveRegion="polite">
                    Caching {progress.cached} of {progress.total}…
                  </Text>
                ) : null}
                {!preparing && prepareNote ? (
                  <Text style={[styles.note, t?.cardNote]} accessibilityLiveRegion="polite">
                    {prepareNote}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
        )}

        <ActionButton label="Change translation" variant="secondary" onPress={startEdit} style={[styles.btn, t?.btn]} />
      </View>
    );
  }

  const cards: Array<{ id: Provider | null; title: string; note: string }> = [
    { id: 'niv', title: LABEL.niv, note: CARD_NOTE.niv },
    { id: 'nlt', title: LABEL.nlt, note: CARD_NOTE.nlt },
    { id: null, title: WEB_NAME, note: 'Public domain — always offline' },
    { id: 'esv', title: LABEL.esv, note: CARD_NOTE.esv },
  ];

  const isBuiltInPick = picked === 'niv' || picked === 'nlt';
  const pickedUsesOwnKey = picked !== null && translation.usesOwnKey(picked);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.body, t?.body]}>
        Changing translation restarts today&apos;s reading at the first sitting.
      </Text>

      {cards.map((card) => {
        const selected = picked === card.id;
        return (
          <Pressable
            key={card.title}
            style={[styles.card, t?.card, selected && [styles.cardSelected, t?.cardSelected]]}
            onPress={() => pick(card.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${card.title}, ${card.note}`}
          >
            <Text style={[styles.cardTitle, t?.cardTitle]}>{card.title}</Text>
            <Text style={[styles.cardNote, t?.cardNote]}>{card.note}</Text>
          </Pressable>
        );
      })}

      {isBuiltInPick && (
        <View style={styles.wrap}>
          <Text style={[styles.note, t?.cardNote]}>
            Fetches one chapter at a time; your reading history and notes stay on your device.
          </Text>
          {!DEFAULT_BIBLE_PROXY_URL && !pickedUsesOwnKey ? (
            <Text style={[styles.note, t?.cardNote]}>
              Built-in access isn&apos;t set up in this build yet — reading falls back to WEB unless you add a personal key.
            </Text>
          ) : null}
          <Pressable
            style={[styles.disclosure, t?.disclosure]}
            onPress={() => setShowOwnKey((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showOwnKey }}
            accessibilityLabel="Use my own API.Bible key"
          >
            <Text style={[styles.disclosureText, t?.disclosureText]}>
              Use my own API.Bible key{pickedUsesOwnKey ? ' (active)' : ''}
            </Text>
          </Pressable>
          {showOwnKey && (
            <View style={styles.wrap}>
              <KeyGuide key={picked} provider={picked} />
              <TextInput
                style={[styles.input, t?.input]}
                value={apiKey}
                onChangeText={setApiKey}
                placeholder="Paste your API key"
                placeholderTextColor={t?.placeholder ?? tokens.color.ink40}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel={`${LABEL[picked]} API key`}
              />
              {pickedUsesOwnKey && (
                <ActionButton
                  label="Use built-in access instead"
                  variant="secondary"
                  onPress={useBuiltInInstead}
                  style={[styles.btn, t?.btn]}
                />
              )}
            </View>
          )}
        </View>
      )}

      {picked === 'esv' && <KeyGuide key={picked} provider={picked} />}

      {picked === 'esv' && (
        <TextInput
          style={[styles.input, t?.input]}
          value={apiKey}
          onChangeText={setApiKey}
          placeholder="Paste your API key"
          placeholderTextColor={t?.placeholder ?? tokens.color.ink40}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={`${LABEL[picked]} API key`}
        />
      )}

      <View style={styles.row}>
        <ActionButton label="Cancel" variant="secondary" onPress={cancel} />
        {picked === null ? (
          <ActionButton label="Use the WEB" onPress={useWeb} disabled={current === null} />
        ) : isBuiltInPick && !showOwnKey ? (
          <ActionButton label={`Use ${LABEL[picked]}`} onPress={useBuiltIn} disabled={picked === current} />
        ) : (
          <ActionButton label="Verify and save" onPress={saveLicensed} busy={busy} disabled={!apiKey.trim()} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  body: {
    fontFamily: tokens.font.mono,
    fontSize: 12,
    lineHeight: 18,
    color: tokens.color.ink60,
  },
  note: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    lineHeight: 16,
    color: tokens.color.ink40,
  },
  strong: { color: tokens.color.ink },
  btn: { alignSelf: 'flex-start', borderColor: tokens.color.ink15 },
  offlineBox: {
    borderWidth: 1,
    borderColor: tokens.color.ink15,
    borderRadius: tokens.radius.input,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 6,
  },
  offlineTitle: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 13,
    color: tokens.color.ink,
  },
  prepareWrap: { gap: 6, paddingTop: 2 },
  card: {
    minHeight: tokens.control.minTarget,
    borderWidth: 1,
    borderColor: tokens.color.ink15,
    borderRadius: tokens.radius.input,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 2,
    justifyContent: 'center',
  },
  cardSelected: {
    borderColor: tokens.color.thread,
    backgroundColor: tokens.color.dyeSoft,
  },
  cardTitle: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 14,
    color: tokens.color.ink,
  },
  cardNote: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    color: tokens.color.ink40,
  },
  disclosure: {
    minHeight: tokens.control.minTarget,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    borderColor: tokens.color.ink15,
  },
  disclosureText: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 13,
    color: tokens.color.thread,
  },
  input: {
    minHeight: tokens.control.minTarget,
    borderWidth: 1,
    borderColor: tokens.color.ink15,
    borderRadius: tokens.radius.input,
    paddingHorizontal: 14,
    fontFamily: tokens.font.mono,
    fontSize: 13,
    color: tokens.color.ink,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
});

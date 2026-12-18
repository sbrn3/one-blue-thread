import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { Partner, PartnerRef } from '../partner';
import { ActionButton, ChoiceChip } from '../ui/controls';
import { tokens } from '../ui/tokens';

interface PartnerSectionProps {
  partner: Partner;
  /** An unsaved edit: Settings asks before Back or Close would lose it. */
  onDirty?: (dirty: boolean) => void;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const EMPTY: PartnerRef = { name: '', contactRef: '', convoAnchor: '', convoDay: 0 };

function same(a: PartnerRef, b: PartnerRef): boolean {
  return a.name === b.name && a.contactRef === b.contactRef && a.convoAnchor === b.convoAnchor && a.convoDay === b.convoDay;
}

/**
 * §12 "the partner practice" — one person, not a group; content
 * shared, never compliance. This is the only place any of this is
 * entered; the app never suggests who, never prompts to add one.
 *
 * interface-audit S15: the saved partner shows as a local preview. Editing
 * is a draft with Save and Cancel. Opening messages is the reader's own tap,
 * and the app never learns what happens next.
 */
export function PartnerSection({ partner, onDirty }: PartnerSectionProps) {
  const [saved, setSaved] = useState<PartnerRef | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PartnerRef>(EMPTY);

  useEffect(() => {
    let live = true;
    void partner.get().then((p) => {
      if (!live) return;
      setSaved(p);
      setLoaded(true);
    });
    return () => {
      live = false;
    };
  }, [partner]);

  const dirty = editing && !same(draft, saved ?? EMPTY);
  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty, onDirty]);
  useEffect(() => () => onDirty?.(false), [onDirty]);

  const startEdit = () => {
    setDraft(saved ?? EMPTY);
    setEditing(true);
  };

  const cancel = () => {
    setDraft(saved ?? EMPTY);
    setEditing(false);
  };

  const handleSave = () => {
    const next = { name: draft.name.trim(), contactRef: draft.contactRef.trim(), convoAnchor: draft.convoAnchor.trim(), convoDay: draft.convoDay };
    if (!next.name || !next.contactRef) return;
    void partner.set(next).then(() => {
      setSaved(next);
      setEditing(false);
    });
  };

  const handleClear = () => {
    void partner.clear().then(() => {
      setSaved(null);
      setDraft(EMPTY);
      setEditing(false);
    });
  };

  const intro = (
    <Text style={styles.hint}>
      One person. Same book, not same pace. A weekly conversation, anchored to something that already
      happens — never &quot;did you read?&quot;
    </Text>
  );

  if (!loaded) return <View style={styles.wrap}>{intro}</View>;

  if (!editing) {
    return (
      <View style={styles.wrap}>
        {intro}
        {saved ? (
          <>
            <View style={styles.preview} accessible accessibilityLabel={`${saved.name}. ${DAY_NAMES[saved.convoDay] ?? ''}${saved.convoAnchor ? `, ${saved.convoAnchor}` : ''}`}>
              <Text style={styles.previewName}>{saved.name}</Text>
              <Text style={styles.previewLine}>
                {DAY_NAMES[saved.convoDay]}
                {saved.convoAnchor ? `, ${saved.convoAnchor}` : ''}
              </Text>
            </View>
            <ActionButton label="Open messages" onPress={() => void partner.openConversation()} style={styles.btn} />
            <Text style={styles.hint}>
              Opens your messages app with nothing written. One Blue Thread never sends anything and never learns what
              happens next.
            </Text>
            <View style={styles.formRow}>
              <ActionButton label="Edit" variant="secondary" onPress={startEdit} />
              <ActionButton label="Remove" variant="secondary" onPress={handleClear} />
            </View>
          </>
        ) : (
          <ActionButton label="Add a partner" variant="secondary" onPress={startEdit} style={styles.btn} />
        )}
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {intro}
      <TextInput
        style={styles.input}
        value={draft.name}
        onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
        placeholder="Their name"
        placeholderTextColor={tokens.color.ink40}
        accessibilityLabel="Their name"
      />
      <TextInput
        style={styles.input}
        value={draft.contactRef}
        onChangeText={(contactRef) => setDraft((d) => ({ ...d, contactRef }))}
        placeholder="Phone number"
        placeholderTextColor={tokens.color.ink40}
        keyboardType="phone-pad"
        accessibilityLabel="Phone number"
      />
      <TextInput
        style={styles.input}
        value={draft.convoAnchor}
        onChangeText={(convoAnchor) => setDraft((d) => ({ ...d, convoAnchor }))}
        placeholder="Anchored to... (e.g. after Sunday coffee)"
        placeholderTextColor={tokens.color.ink40}
        accessibilityLabel="What the conversation follows"
      />
      <View style={styles.dayRow}>
        {DAY_LABELS.map((label, i) => (
          <ChoiceChip key={label} label={label} selected={draft.convoDay === i} onPress={() => setDraft((d) => ({ ...d, convoDay: i }))} />
        ))}
      </View>
      <Text style={styles.hint}>Kept on this phone only. Saving shares nothing.</Text>
      <View style={styles.formRow}>
        <ActionButton label="Cancel" variant="secondary" onPress={cancel} />
        <ActionButton label="Save" onPress={handleSave} disabled={!draft.name.trim() || !draft.contactRef.trim()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  hint: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    lineHeight: 16,
    color: tokens.color.ink40,
  },
  preview: {
    borderWidth: 1,
    borderColor: tokens.color.ink15,
    borderRadius: tokens.radius.panel,
    padding: tokens.space[3],
    gap: tokens.space[1],
  },
  previewName: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 16,
    color: tokens.color.ink,
  },
  previewLine: {
    fontFamily: tokens.font.display,
    fontSize: 14,
    color: tokens.color.ink60,
  },
  btn: { alignSelf: 'flex-start' },
  input: {
    fontFamily: tokens.font.display,
    fontSize: 15,
    color: tokens.color.ink,
    borderBottomWidth: 1,
    borderBottomColor: tokens.color.ink15,
    paddingVertical: 8,
  },
  dayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  formRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 4,
  },
});

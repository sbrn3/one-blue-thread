import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Backup, BackupStatus } from '../backup';
import type { RecoverySnapshotHandle, RecoverySnapshotInfo } from '../backup/io';
import { ActionButton } from '../ui/controls';
import { focusOn } from '../ui/Page';
import { byPalette, useReaderPalette } from '../ui/readerPalette';
import { SwitchRow } from '../ui/SwitchRow';
import { tokens } from '../ui/tokens';

const readerTone = byPalette((p) => ({
  hint: { color: p.muted },
  form: { borderTopColor: p.rule },
  input: { color: p.ink, borderBottomColor: p.accent, backgroundColor: p.soft },
  placeholder: p.muted,
  divider: { backgroundColor: p.rule },
  sectionTitle: { color: p.ink },
  attentionDot: { backgroundColor: p.mark },
}));

interface BackupSectionProps {
  backup: Backup;
  /**
   * A restore replaced every table under the live stores. The host locks every
   * route until a clean reload (interface-audit S15); nothing here runs after it.
   */
  onRestored: () => void;
}

/** Readable names for the on-device recovery slots (src/backup/io.ts). */
const SLOT_LABEL: Record<RecoverySnapshotHandle['slot'], string> = {
  current: 'Latest snapshot',
  previous: 'Previous snapshot',
  'pre-edition': 'Before the illustrated edition',
};

// What restoring the pre-edition (format-1) copy does: every table it holds is
// replaced and Memory is rebuilt from the passages it held (src/backup/dump.ts).
// It never held bookmarks, verse notes or prayer points, so those stay.
const PRE_EDITION_WARNING =
  'Restoring this returns your reading, Memory and settings to how they were before the illustrated edition. Reviews and headnotes since then are replaced. Your bookmarks, verse notes and prayer points are kept.';

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Ends a message with a full stop, so another sentence can follow it. */
function asSentence(text: string): string {
  const t = text.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

function formatWhen(ts: number | null): string {
  return ts ? new Date(ts).toLocaleString() : 'never';
}

/**
 * §16.9 layer 2 — two distinct rows, on purpose: an automatic on-device
 * recovery snapshot (weekly, silent unless it fails) is not the same
 * promise as a backup the reader has actually saved outside this phone.
 * Encryption is opt-in: the passphrase lives in the OS keychain
 * (expo-secure-store), never in the app's own database.
 */
export function BackupSection({ backup, onRestored }: BackupSectionProps) {
  const t = readerTone(useReaderPalette());
  const [encryptionEnabled, setEncryptionEnabled] = useState(backup.isEncryptionEnabled());
  const [status, setStatus] = useState<BackupStatus>(() => backup.status());
  const [snapshots, setSnapshots] = useState<RecoverySnapshotInfo[]>([]);
  const [busy, setBusy] = useState(false);

  // Non-null while the "choose a passphrase" form is open (enabling encryption).
  const [newPassphrase, setNewPassphrase] = useState<string | null>(null);
  // Non-null while awaiting a passphrase to restore a picked (imported) file.
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
  const [restorePassphrase, setRestorePassphrase] = useState('');
  // Non-null while awaiting a passphrase to restore an on-device snapshot.
  const [restoreSnapshot, setRestoreSnapshot] = useState<RecoverySnapshotHandle | null>(null);
  const [snapshotPassphrase, setSnapshotPassphrase] = useState('');
  // True right after a manual export, while asking whether it was actually saved anywhere.
  const [confirmingExternal, setConfirmingExternal] = useState(false);
  const encryptRowRef = useRef<View | null>(null);
  const recoveryHeadingRef = useRef<Text | null>(null);

  const refresh = () => {
    setStatus(backup.status());
    void backup.listRecoverySnapshots().then(setSnapshots);
  };

  // Refreshed on every mount — i.e. every time the knot opens this section.
  useEffect(refresh, [backup]);

  const handleToggleEncryption = (next: boolean) => {
    if (next) {
      setNewPassphrase('');
      return;
    }
    setBusy(true);
    backup
      .disableEncryption()
      .then(() => setEncryptionEnabled(false))
      .finally(() => setBusy(false));
  };

  const handleSavePassphrase = async () => {
    if (!newPassphrase) return;
    setBusy(true);
    try {
      await backup.enableEncryption(newPassphrase);
      setEncryptionEnabled(true);
      setNewPassphrase(null);
    } catch (e) {
      Alert.alert('Could not enable encryption', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    setBusy(true);
    try {
      await backup.exportNow();
      setConfirmingExternal(true);
    } catch (e) {
      Alert.alert('Export failed', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmExternal = (saved: boolean) => {
    if (saved) {
      backup.confirmExternalBackupSaved();
      refresh();
    }
    setConfirmingExternal(false);
  };

  const handleRetrySnapshot = async () => {
    setBusy(true);
    try {
      await backup.retrySnapshot();
    } catch (e) {
      Alert.alert('Recovery snapshot failed', errorMessage(e));
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const confirmAndRestoreFile = (uri: string, passphrase?: string) => {
    Alert.alert(
      'Replace all data on this phone?',
      "Restoring replaces your data on this phone with this backup's. A backup made before prayer points leaves yours in place. This cannot be undone.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await backup.restoreFrom(uri, passphrase);
            } catch (e) {
              // Cancelled, unreadable or a wrong passphrase: nothing was replaced, and the passphrase form stays for a retry.
              setBusy(false);
              Alert.alert('Restore failed', `${asSentence(errorMessage(e))} Nothing on this phone was changed.`);
              return;
            }
            onRestored();
          },
        },
      ],
    );
  };

  const confirmAndRestoreSnapshot = (handle: RecoverySnapshotHandle, passphrase?: string) => {
    Alert.alert(
      handle.slot === 'pre-edition' ? 'Return to before the illustrated edition?' : 'Replace all data on this phone?',
      handle.slot === 'pre-edition'
        ? `${PRE_EDITION_WARNING} This cannot be undone.`
        : "Restoring replaces your data on this phone with this recovery snapshot's. A recovery snapshot made before prayer points leaves yours in place. This cannot be undone.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await backup.restoreRecoverySnapshot(handle, passphrase);
            } catch (e) {
              // Nothing was replaced; the passphrase form stays for a retry.
              setBusy(false);
              refresh();
              Alert.alert('Restore failed', `${asSentence(errorMessage(e))} Nothing on this phone was changed.`);
              return;
            }
            onRestored();
          },
        },
      ],
    );
  };

  const handleSelectSnapshot = (snap: RecoverySnapshotInfo) => {
    if (snap.encrypted) {
      setSnapshotPassphrase('');
      setRestoreSnapshot(snap.handle);
      return;
    }
    confirmAndRestoreSnapshot(snap.handle);
  };

  const handleRestoreFromFile = async () => {
    setBusy(true);
    try {
      const picked = await backup.pickRestoreFile();
      setBusy(false);
      if (!picked) return;
      if (picked.requiresPassphrase) {
        setRestorePassphrase('');
        setRestoreTarget(picked.uri);
        return;
      }
      confirmAndRestoreFile(picked.uri);
    } catch (e) {
      setBusy(false);
      Alert.alert('Restore failed', errorMessage(e));
    }
  };

  return (
    <View style={styles.wrap}>
      {/* small-bugs S01 (issue 126): the whole row is one named switch, at least tokens.control.minTarget tall. */}
      <SwitchRow label="Encrypt backups" value={encryptionEnabled} onToggle={handleToggleEncryption} disabled={busy} rowRef={encryptRowRef} />

      {newPassphrase !== null && (
        <View style={[styles.form, t?.form]}>
          <Text style={[styles.hint, t?.hint]}>
            Choose a passphrase. You&apos;ll need it to restore an encrypted backup — One Blue Thread cannot recover it if you
            lose it.
          </Text>
          <TextInput
            style={[styles.input, t?.input]}
            value={newPassphrase}
            onChangeText={setNewPassphrase}
            placeholder="Passphrase"
            placeholderTextColor={t?.placeholder ?? tokens.color.ink40}
            secureTextEntry
            autoCapitalize="none"
            autoFocus
          />
          <View style={styles.formRow}>
            <ActionButton
              label="Cancel"
              variant="secondary"
              onPress={() => {
                setNewPassphrase(null);
                requestAnimationFrame(() => focusOn(encryptRowRef));
              }}
            />
            <ActionButton label="Save" onPress={handleSavePassphrase} disabled={!newPassphrase} busy={busy} />
          </View>
        </View>
      )}

      <View style={[styles.divider, t?.divider]} />

      <View style={styles.sectionHead}>
        <Text ref={recoveryHeadingRef} style={[styles.sectionTitle, t?.sectionTitle]}>Recovery on this phone</Text>
        {status.snapshotAttentionNeeded && <View style={[styles.attentionDot, t?.attentionDot]} accessibilityLabel="Needs attention" />}
      </View>
      <Text style={[styles.hint, t?.hint]}>
        {status.snapshotLastOk
          ? `Last successful snapshot: ${formatWhen(status.snapshotLastOk)}`
          : 'No successful snapshot yet.'}
        {status.snapshotLastError ? ` Last attempt failed (${status.snapshotLastError}).` : ''}
      </Text>

      {snapshots.length > 0 && (
        <View style={styles.snapshotList}>
          {snapshots.map((snap) => (
            <View key={snap.handle.slot} style={styles.snapshot}>
              <ActionButton
                label={`Restore ${SLOT_LABEL[snap.handle.slot]} — ${formatWhen(snap.exportedAt)}${snap.encrypted ? ' (encrypted)' : ''}`}
                variant="secondary"
                onPress={() => handleSelectSnapshot(snap)}
                disabled={busy}
              />
              {snap.handle.slot === 'pre-edition' ? <Text style={[styles.hint, t?.hint]}>{PRE_EDITION_WARNING}</Text> : null}
            </View>
          ))}
        </View>
      )}

      {restoreSnapshot !== null && (
        <View style={[styles.form, t?.form]}>
          <Text style={[styles.hint, t?.hint]}>This snapshot is encrypted. Enter its passphrase to restore.</Text>
          <TextInput
            style={[styles.input, t?.input]}
            value={snapshotPassphrase}
            onChangeText={setSnapshotPassphrase}
            placeholder="Passphrase"
            placeholderTextColor={t?.placeholder ?? tokens.color.ink40}
            secureTextEntry
            autoCapitalize="none"
            autoFocus
          />
          <View style={styles.formRow}>
            <ActionButton
              label="Cancel"
              variant="secondary"
              onPress={() => {
                setRestoreSnapshot(null);
                requestAnimationFrame(() => focusOn(recoveryHeadingRef));
              }}
            />
            <ActionButton
              label="Restore"
              onPress={() => confirmAndRestoreSnapshot(restoreSnapshot, snapshotPassphrase)}
              disabled={!snapshotPassphrase}
              busy={busy}
            />
          </View>
        </View>
      )}

      <View style={styles.formRow}>
        <ActionButton label="Retry snapshot" variant="secondary" onPress={handleRetrySnapshot} busy={busy} />
      </View>

      <View style={[styles.divider, t?.divider]} />

      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, t?.sectionTitle]}>Backup outside this phone</Text>
        {status.externalAttentionNeeded && <View style={[styles.attentionDot, t?.attentionDot]} accessibilityLabel="Needs attention" />}
      </View>
      <Text style={[styles.hint, t?.hint]}>
        {status.externalConfirmedAt
          ? `Last confirmed: ${formatWhen(status.externalConfirmedAt)}`
          : 'Not confirmed saved outside this phone yet.'}
      </Text>

      {confirmingExternal && (
        <View style={[styles.form, t?.form]}>
          <Text style={[styles.hint, t?.hint]}>Did you save it outside this phone?</Text>
          <View style={styles.formRow}>
            <ActionButton label="Not yet" variant="secondary" onPress={() => handleConfirmExternal(false)} />
            <ActionButton label="Yes, saved" onPress={() => handleConfirmExternal(true)} />
          </View>
        </View>
      )}

      {restoreTarget !== null && (
        <View style={[styles.form, t?.form]}>
          <Text style={[styles.hint, t?.hint]}>This backup is encrypted. Enter its passphrase to restore.</Text>
          <TextInput
            style={[styles.input, t?.input]}
            value={restorePassphrase}
            onChangeText={setRestorePassphrase}
            placeholder="Passphrase"
            placeholderTextColor={t?.placeholder ?? tokens.color.ink40}
            secureTextEntry
            autoCapitalize="none"
            autoFocus
          />
          <View style={styles.formRow}>
            <ActionButton label="Cancel" variant="secondary" onPress={() => setRestoreTarget(null)} />
            <ActionButton
              label="Restore"
              onPress={() => confirmAndRestoreFile(restoreTarget, restorePassphrase)}
              disabled={!restorePassphrase}
              busy={busy}
            />
          </View>
        </View>
      )}

      <View style={styles.formRow}>
        <ActionButton label="Export now" onPress={handleExport} busy={busy} />
        <ActionButton label="Restore from file" variant="secondary" onPress={handleRestoreFromFile} disabled={busy} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  hint: {
    fontFamily: tokens.font.mono,
    fontSize: 11,
    lineHeight: 16,
    color: tokens.color.ink40,
  },
  form: {
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: tokens.color.ink15,
  },
  input: {
    fontFamily: tokens.font.mono,
    fontSize: 15,
    color: tokens.color.ink,
    borderBottomWidth: 1,
    borderBottomColor: tokens.color.thread,
    paddingVertical: 6,
  },
  formRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  divider: { height: 1, backgroundColor: tokens.color.ink15, marginVertical: 4 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: tokens.font.display,
    fontWeight: '700',
    fontSize: 13,
    color: tokens.color.ink,
  },
  attentionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: tokens.color.madder,
  },
  snapshotList: {
    gap: 8,
  },
  snapshot: { gap: 4 },
});

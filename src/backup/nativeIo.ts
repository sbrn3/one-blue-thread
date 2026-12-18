// Real wiring for BackupIO (see io.ts): expo-file-system for writing
// the export file and reading a picked one, expo-sharing for the
// share sheet, expo-document-picker for the restore-side file picker,
// expo-secure-store (OS keychain) for the passphrase — a deliberate
// improvement over the plan's literal pseudocode of storing the raw
// passphrase in the app's own `meta` table.
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import type { BackupIO, RecoverySnapshotHandle } from './io';

// One directory under persistent document storage — never Paths.cache, which
// the OS can purge at any time. "current"/"previous" are the two rotating
// weekly snapshots; "pre-edition" is written once before the edition activates
// and rotation never touches it. A metadata sidecar per slot carries
// exportedAt/encrypted so discovery never has to parse (or expose) the payload.
const RECOVERY_DIR_NAME = 'recovery';
const SLOT_FILE: Record<RecoverySnapshotHandle['slot'], string> = {
  current: 'current.json',
  previous: 'previous.json',
  'pre-edition': 'pre-edition.json',
};
const SLOT_META_FILE: Record<RecoverySnapshotHandle['slot'], string> = {
  current: 'current.meta.json',
  previous: 'previous.meta.json',
  'pre-edition': 'pre-edition.meta.json',
};
const SLOTS: readonly RecoverySnapshotHandle['slot'][] = ['current', 'previous', 'pre-edition'];

interface SnapshotMeta {
  exportedAt: number;
  encrypted: boolean;
}

function recoveryDirectory(): Directory {
  const dir = new Directory(Paths.document, RECOVERY_DIR_NAME);
  if (!dir.exists) dir.create({ idempotent: true, intermediates: true });
  return dir;
}

export const nativeBackupIo: BackupIO = {
  async writeShareFile(name, content) {
    const file = new File(Paths.cache, name);
    if (file.exists) file.delete();
    file.create();
    file.write(content);
    return file.uri;
  },

  async deleteShareFile(uri) {
    const file = new File(uri);
    if (file.exists) file.delete();
  },

  async shareFile(uri) {
    if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device');
    await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Export One Blue Thread backup' });
  },

  async pickImportFile() {
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
    if (result.canceled) return null;
    const asset = result.assets[0];
    return { uri: asset.uri, name: asset.name };
  },

  async readFile(uri) {
    return new File(uri).text();
  },

  async writeRecoverySnapshot(content, info) {
    const dir = recoveryDirectory();

    // Write-new-then-move: the new snapshot is fully written to a temp file
    // before anything existing is touched, so an interrupted write can never
    // leave "current" corrupt or missing.
    const tmp = new File(dir, 'current.tmp.json');
    if (tmp.exists) tmp.delete();
    tmp.create();
    tmp.write(content);

    // moveSync re-points the File it's called on at the destination, so each
    // step builds fresh Files by name. Reusing `current` after moving it to
    // "previous" made every second snapshot throw, leaving no current slot.
    const at = (name: string) => new File(dir, name);

    if (at(SLOT_FILE.current).exists) {
      if (at(SLOT_FILE.previous).exists) at(SLOT_FILE.previous).delete();
      at(SLOT_FILE.current).moveSync(at(SLOT_FILE.previous));
      if (at(SLOT_META_FILE.current).exists) {
        if (at(SLOT_META_FILE.previous).exists) at(SLOT_META_FILE.previous).delete();
        at(SLOT_META_FILE.current).moveSync(at(SLOT_META_FILE.previous));
      }
    }

    tmp.moveSync(at(SLOT_FILE.current));
    const currentMeta = at(SLOT_META_FILE.current);
    if (currentMeta.exists) currentMeta.delete();
    currentMeta.create();
    currentMeta.write(JSON.stringify({ exportedAt: info.exportedAt, encrypted: info.encrypted } satisfies SnapshotMeta));
  },

  async writePreEditionSnapshot(content, info) {
    const dir = recoveryDirectory();
    const at = (name: string) => new File(dir, name);

    // Write-once, in its own slot only: the current/previous files are never
    // named here, and rotation never names this one. A complete pair is never
    // replaced. Both new files are fully written to temp names first; only
    // then is any leftover half of an interrupted earlier write cleared, and
    // the data moved into place before its meta, so the slot lists only once
    // both are there.
    const data = SLOT_FILE['pre-edition'];
    const sidecar = SLOT_META_FILE['pre-edition'];
    if (at(data).exists && at(sidecar).exists) throw new Error('A pre-edition snapshot already exists');

    const writeTemp = (name: string, body: string) => {
      if (at(name).exists) at(name).delete();
      at(name).create();
      at(name).write(body);
    };
    writeTemp('pre-edition.tmp.json', content);
    writeTemp(
      'pre-edition.meta.tmp.json',
      JSON.stringify({ exportedAt: info.exportedAt, encrypted: info.encrypted } satisfies SnapshotMeta),
    );

    if (at(data).exists) at(data).delete(); // a lone half: never listed, never restorable
    if (at(sidecar).exists) at(sidecar).delete();
    at('pre-edition.tmp.json').moveSync(at(data));
    at('pre-edition.meta.tmp.json').moveSync(at(sidecar));
  },

  async listRecoverySnapshots() {
    const dir = recoveryDirectory();
    const out: Array<{ handle: RecoverySnapshotHandle; exportedAt: number; encrypted: boolean }> = [];
    for (const slot of SLOTS) {
      // Only complete pairs are listed; a lone temp file or half a pair from an
      // interrupted write, or an unreadable sidecar, is skipped.
      const file = new File(dir, SLOT_FILE[slot]);
      const metaFile = new File(dir, SLOT_META_FILE[slot]);
      if (!file.exists || !metaFile.exists) continue;
      let parsed: SnapshotMeta;
      try {
        parsed = JSON.parse(await metaFile.text()) as SnapshotMeta;
      } catch {
        continue;
      }
      if (typeof parsed?.exportedAt !== 'number' || typeof parsed.encrypted !== 'boolean') continue;
      out.push({ handle: { slot }, exportedAt: parsed.exportedAt, encrypted: parsed.encrypted });
    }
    return out;
  },

  async readRecoverySnapshot(handle) {
    const dir = recoveryDirectory();
    const file = new File(dir, SLOT_FILE[handle.slot]);
    if (!file.exists) throw new Error(`No ${handle.slot} recovery snapshot exists`);
    return file.text();
  },

  async deleteRecoverySnapshots() {
    // Every recovery artifact lives under this one resolved directory —
    // there is no path parameter anywhere in this API, so a caller has no
    // way to point this at anything else.
    const dir = new Directory(Paths.document, RECOVERY_DIR_NAME);
    if (dir.exists) dir.delete();
  },

  async getSecret(key) {
    return SecureStore.getItemAsync(key);
  },

  async setSecret(key, value) {
    await SecureStore.setItemAsync(key, value);
  },

  async deleteSecret(key) {
    await SecureStore.deleteItemAsync(key);
  },
};

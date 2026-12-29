import type { SqlDb } from '../log/db';
import type { Log } from '../log/log';
import { meta } from '../log/log';
import { resolveApiBibleId } from './apiBible';
import { probeEsvKey } from './esv';

export type Provider = 'niv' | 'nlt' | 'esv';

export interface ValidatedKey {
  /** Only set for NIV — the resolved bible id, ready to cache immediately. */
  nivBibleId?: string;
  /** Only set for NLT — the resolved bible id, ready to cache immediately. */
  nltBibleId?: string;
}

/**
 * §04/§19 settings control — owns the reader's translation choice:
 * reads/writes meta, and is the one place that decides when a
 * translation_changed confound (§13) is logged. validate() never touches
 * chapter_cache — a cached chapter would let a revoked/rotated key "pass"
 * with no live network call at all.
 */
export class TranslationService {
  constructor(
    private readonly db: SqlDb,
    private readonly log: Log,
  ) {}

  /** Normalizes meta's raw string (absent key, or '' meaning "cleared") to null — null means the bundled WEB. */
  current(): Provider | null {
    const raw = meta.get(this.db, 'text_provider');
    return raw === 'niv' || raw === 'nlt' || raw === 'esv' ? raw : null;
  }

  /** The stored personal key for a provider, if the reader chose to supply one. */
  keyFor(provider: Provider): string | null {
    return meta.get(this.db, `text_provider_key_${provider}`) || null;
  }

  /** True when the reader saved a personal API key for `provider` (BYOK mode). */
  usesOwnKey(provider: Provider): boolean {
    return this.keyFor(provider) !== null;
  }

  /**
   * Live round-trip proving the key actually authenticates, before
   * anything is saved. Throws with a message fit to show the reader.
   */
  async validate(provider: Provider, apiKey: string, fetchFn: typeof fetch = fetch): Promise<ValidatedKey> {
    if (provider === 'niv') return { nivBibleId: await resolveApiBibleId(apiKey, 'niv', fetchFn) };
    if (provider === 'nlt') return { nltBibleId: await resolveApiBibleId(apiKey, 'nlt', fetchFn) };
    await probeEsvKey(apiKey, fetchFn);
    return {};
  }

  /**
   * Persists an already-validated provider + key as the active
   * translation. Never call this without a preceding validate().
   */
  set(provider: Provider, apiKey: string, validated: ValidatedKey): void {
    const previous = this.current();
    meta.set(this.db, `text_provider_key_${provider}`, apiKey);
    meta.set(this.db, 'text_provider', provider);
    // A replaced key can resolve to a different bible id — cache the id
    // validate() just resolved so ApiBibleProvider never reads a stale one.
    if (provider === 'niv') meta.set(this.db, 'niv_bible_id', validated.nivBibleId ?? '');
    if (provider === 'nlt') meta.set(this.db, 'nlt_bible_id', validated.nltBibleId ?? '');
    // Restart today's portion at sitting 1 rather than clamping into it.
    meta.set(this.db, 'current_sitting', '0');
    meta.set(this.db, 'current_verse', '');
    if (previous !== provider) this.log.write({ type: 'translation_changed' });
  }

  /**
   * Switches to built-in proxy-backed NIV or NLT with zero API key required.
   * Stored personal keys are left intact (use clearKey to remove one).
   */
  setBuiltIn(provider: 'niv' | 'nlt'): void {
    const previous = this.current();
    meta.set(this.db, 'text_provider', provider);
    meta.set(this.db, 'current_sitting', '0');
    meta.set(this.db, 'current_verse', '');
    if (previous !== provider) this.log.write({ type: 'translation_changed' });
  }

  /** Removes a stored personal API key (and cached API.Bible id for NIV/NLT). */
  clearKey(provider: Provider): void {
    meta.set(this.db, `text_provider_key_${provider}`, '');
    if (provider === 'niv') meta.set(this.db, 'niv_bible_id', '');
    if (provider === 'nlt') meta.set(this.db, 'nlt_bible_id', '');
  }

  /** No key, no round-trip — the bundled WEB is always present, offline, by construction. Stored keys are kept. */
  setOffline(): void {
    const previous = this.current();
    meta.set(this.db, 'text_provider', '');
    meta.set(this.db, 'current_sitting', '0');
    meta.set(this.db, 'current_verse', '');
    if (previous !== null) this.log.write({ type: 'translation_changed' });
  }
}

/**
 * One-time carry-forward for an install that chose a translation
 * before per-provider keys existed: the single legacy `text_provider_key`
 * meta row becomes `text_provider_key_<provider>`. Additive and idempotent.
 *
 * Always clears the legacy row once it has been read, whether or not
 * a copy actually happened.
 */
export function migrateLegacyProviderKey(db: SqlDb): void {
  const provider = meta.get(db, 'text_provider');
  const legacy = meta.get(db, 'text_provider_key');
  if (!legacy) return;
  if (provider === 'niv' || provider === 'nlt' || provider === 'esv') {
    const perProviderKey = `text_provider_key_${provider}`;
    if (!meta.get(db, perProviderKey)) meta.set(db, perProviderKey, legacy);
  }
  meta.set(db, 'text_provider_key', '');
}

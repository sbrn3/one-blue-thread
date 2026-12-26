import type { SqlDb } from '../log/db';
import { meta } from '../log/log';

export const REMINDER_HOUR_KEY = 'reminder_hour';
export const REMINDER_SEEDED_KEY = 'reminder_seeded_v1';
export const REMINDER_PAUSED_KEY = 'paused';
export const DEFAULT_REMINDER_HOUR = 20;
/** memory-reminders S01: `'0'` turns the short-wait notification off; anything else, or absent, is on. */
export const CARDS_REMINDER_KEY = 'cards_reminder';

export interface ReminderState {
  hour: number | null;
  paused: boolean;
  /** The short-wait ("When cards are ready") notification. */
  cards: boolean;
}

export type ReminderListener = (state: ReminderState) => void;

export function formatReminderHour(h: number): string {
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${period}`;
}

function parseHour(raw: string | null): number | null {
  if (raw === null || raw === '') return null;
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 23 ? n : null;
}

/**
 * Owns the reader's daily reminder hour (`meta.reminder_hour`, `'0'..'23'` or
 * `''` for off) and pause flag (`meta.paused = '1'`). On first read, seeds the
 * hour once from the active `cue` row's `nudge_hour`, flagged by
 * `meta.reminder_seeded_v1`.
 */
export class ReminderService {
  private readonly listeners = new Set<ReminderListener>();

  constructor(private readonly db: SqlDb) {}

  private seedOnce(): void {
    if (meta.get(this.db, REMINDER_SEEDED_KEY) === '1') return;
    this.db.tx(() => {
      if (meta.get(this.db, REMINDER_SEEDED_KEY) === '1') return;
      const row = this.db.get<{ nudge_hour: number | null }>(
        'SELECT nudge_hour FROM cue WHERE active = 1 ORDER BY id DESC LIMIT 1',
      );
      const seeded = row?.nudge_hour;
      const valid = typeof seeded === 'number' && Number.isInteger(seeded) && seeded >= 0 && seeded <= 23;
      meta.set(this.db, REMINDER_HOUR_KEY, valid ? String(seeded) : '');
      meta.set(this.db, REMINDER_SEEDED_KEY, '1');
    });
  }

  hour(): number | null {
    this.seedOnce();
    return parseHour(meta.get(this.db, REMINDER_HOUR_KEY));
  }

  setHour(h: number | null): void {
    if (h !== null && (!Number.isInteger(h) || h < 0 || h > 23)) {
      throw new RangeError(`reminder hour must be an integer 0..23 or null, got ${String(h)}`);
    }
    this.db.tx(() => {
      meta.set(this.db, REMINDER_HOUR_KEY, h === null ? '' : String(h));
      meta.set(this.db, REMINDER_SEEDED_KEY, '1');
    });
    this.emit();
  }

  paused(): boolean {
    return meta.get(this.db, REMINDER_PAUSED_KEY) === '1';
  }

  setPaused(p: boolean): void {
    meta.set(this.db, REMINDER_PAUSED_KEY, p ? '1' : '0');
    this.emit();
  }

  cards(): boolean {
    return meta.get(this.db, CARDS_REMINDER_KEY) !== '0';
  }

  setCards(on: boolean): void {
    meta.set(this.db, CARDS_REMINDER_KEY, on ? '1' : '0');
    this.emit();
  }

  subscribe(listener: ReminderListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const state: ReminderState = { hour: this.hour(), paused: this.paused(), cards: this.cards() };
    for (const listener of this.listeners) {
      // A misbehaving subscriber must not undo or hide a change that already landed.
      try {
        listener(state);
      } catch {
        // ignored
      }
    }
  }
}

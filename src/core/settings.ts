import type { SavedFilter } from './saved-filters';
import type { ActionKind } from './types';

/** Daily caps are counted per bucket: accept and ignore share one. */
export type CapBucket = 'acceptIgnore' | 'withdraw';

export function bucketOf(action: ActionKind): CapBucket {
  return action === 'withdraw' ? 'withdraw' : 'acceptIgnore';
}

export interface Settings {
  dailyCaps: Record<CapBucket, number>;
  /** Custom keyword chips shown in the UI. */
  keywords: string[];
  /** Member URNs that bulk actions never touch. */
  protectedUrns: string[];
  /** Named filter sets, shared by the Received and Sent tabs. */
  savedFilters: SavedFilter[];
}

export const DEFAULT_CAPS: Record<CapBucket, number> = { acceptIgnore: 300, withdraw: 100 };
export const MAX_CAPS: Record<CapBucket, number> = { acceptIgnore: 1000, withdraw: 300 };

/** Human pacing. All ranges are inclusive and picked uniformly at random. */
export const PACING = {
  gapMs: [3_000, 8_000] as const,
  breakEvery: [25, 40] as const,
  breakMs: [60_000, 180_000] as const,
  listPageGapMs: [1_000, 2_000] as const,
  transientBackoffMs: [60_000, 120_000, 240_000] as const,
  /** After a 429 or 999 the extension refuses to run for at least this long. */
  cooldownMs: 24 * 60 * 60 * 1000,
  /** Jobs above this size need a second confirmation in the UI. */
  confirmAbove: 100,
} as const;

export function clampCap(bucket: CapBucket, value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CAPS[bucket];
  return Math.min(MAX_CAPS[bucket], Math.max(1, Math.round(value)));
}

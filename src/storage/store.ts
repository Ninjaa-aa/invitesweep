import { browser } from 'wxt/browser';
import type { Diagnostics } from '../core/diagnostics';
import type { Job, Usage } from '../core/job';
import type { HistoryEntry, RunnerPhase } from '../core/runner';
import { DEFAULT_CAPS, clampCap, type Settings } from '../core/settings';
import { DEFAULT_KEYWORDS } from '../core/filters';
import { sanitizeSaved } from '../core/saved-filters';
import type { WithdrawMethod } from '../linkedin/withdraw';

/**
 * Everything InviteSweep keeps lives in chrome.storage.local, which
 * linkedin.com cannot read. Never use the page's localStorage.
 */
export interface StoredPhase {
  jobId: string;
  phase: RunnerPhase;
  at: number;
}

export interface Schema {
  job: Job | null;
  usage: Usage | null;
  cooldownUntil: number;
  history: HistoryEntry[];
  settings: Settings;
  withdrawMethod: { method: WithdrawMethod; verified: boolean } | null;
  phase: StoredPhase | null;
  lastDiagnostics: Diagnostics | null;
  firstRunAccepted: boolean;
}

export const HISTORY_LIMIT = 5000;

export const DEFAULT_SETTINGS: Settings = {
  dailyCaps: { ...DEFAULT_CAPS },
  keywords: [...DEFAULT_KEYWORDS],
  protectedUrns: [],
  savedFilters: [],
};

const DEFAULTS: Schema = {
  job: null,
  usage: null,
  cooldownUntil: 0,
  history: [],
  settings: DEFAULT_SETTINGS,
  withdrawMethod: null,
  phase: null,
  lastDiagnostics: null,
  firstRunAccepted: false,
};

export type StoreKey = keyof Schema;

export async function get<K extends StoreKey>(key: K): Promise<Schema[K]> {
  const stored = await browser.storage.local.get(key);
  return (stored[key] as Schema[K] | undefined) ?? DEFAULTS[key];
}

export async function set<K extends StoreKey>(key: K, value: Schema[K]): Promise<void> {
  await browser.storage.local.set({ [key]: value });
}

export async function getSettings(): Promise<Settings> {
  const s = await get('settings');
  return {
    dailyCaps: {
      acceptIgnore: clampCap('acceptIgnore', s.dailyCaps?.acceptIgnore),
      withdraw: clampCap('withdraw', s.dailyCaps?.withdraw),
    },
    keywords: Array.isArray(s.keywords) ? s.keywords : [...DEFAULT_KEYWORDS],
    protectedUrns: Array.isArray(s.protectedUrns) ? s.protectedUrns : [],
    savedFilters: sanitizeSaved(s.savedFilters),
  };
}

/** Reads the latest settings, applies `change`, and saves the result. */
export async function updateSettings(change: (current: Settings) => Settings): Promise<void> {
  await set('settings', change(await getSettings()));
}

export async function appendHistory(entry: HistoryEntry): Promise<void> {
  const history = await get('history');
  history.push(entry);
  await set('history', history.slice(-HISTORY_LIMIT));
}

export async function clearHistory(): Promise<void> {
  await set('history', []);
}

/** Subscribes to changes of one key; returns an unsubscribe function. */
export function watch<K extends StoreKey>(
  key: K,
  onChange: (value: Schema[K]) => void,
): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area === 'local' && key in changes) {
      onChange((changes[key]!.newValue as Schema[K] | undefined) ?? DEFAULTS[key]);
    }
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

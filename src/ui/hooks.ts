import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { isLinkedIn } from '../core/pages';
import type { PingReply } from '../messaging/protocol';
import * as store from '../storage/store';
import { activeTab, sendToTab } from './api';

/** Live value of one chrome.storage.local key. */
export function useStored<K extends store.StoreKey>(key: K) {
  const [value, setValue] = useState<{ v: store.Schema[K] } | undefined>();
  useEffect(() => {
    let alive = true;
    void store.get(key).then((v) => alive && setValue({ v }));
    const off = store.watch(key, (v) => setValue({ v }));
    return () => {
      alive = false;
      off();
    };
  }, [key]);
  return value?.v;
}

export type TabStatus =
  | { kind: 'loading' }
  | { kind: 'not-linkedin' }
  | { kind: 'no-script'; tabId: number }
  | { kind: 'ready'; tabId: number; ping: PingReply };

/**
 * `sidepanel.html?tab=<id>` pins the panel to one tab. Used by the end-to-end
 * test, which opens the panel as a normal page; harmless otherwise because no
 * website can open extension pages (there are no web-accessible resources).
 */
async function pinnedTab(): Promise<{ id: number; url: string | undefined } | null> {
  const id = Number(new URLSearchParams(location.search).get('tab'));
  if (!Number.isInteger(id) || id <= 0) return null;
  try {
    const tab = await browser.tabs.get(id);
    return { id, url: tab.url };
  } catch {
    return null;
  }
}

/** Tracks the active tab and whether InviteSweep's content script answers there. */
export function useTabStatus(): TabStatus {
  const [status, setStatus] = useState<TabStatus>({ kind: 'loading' });

  useEffect(() => {
    let alive = true;
    const check = async () => {
      const tab = (await pinnedTab()) ?? (await activeTab());
      if (!alive) return;
      if (!tab || !isLinkedIn(tab.url)) return setStatus({ kind: 'not-linkedin' });
      const ping = await sendToTab<PingReply>(tab.id, { type: 'ping' });
      if (!alive) return;
      setStatus(
        ping?.ok ? { kind: 'ready', tabId: tab.id, ping } : { kind: 'no-script', tabId: tab.id },
      );
    };
    void check();
    const timer = setInterval(check, 2000);
    const onActivated = () => void check();
    browser.tabs.onActivated.addListener(onActivated);
    return () => {
      alive = false;
      clearInterval(timer);
      browser.tabs.onActivated.removeListener(onActivated);
    };
  }, []);

  return status;
}

/** Re-renders every `ms` so relative times stay fresh. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

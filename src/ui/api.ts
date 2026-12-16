import { browser } from 'wxt/browser';
import type { Direction } from '../core/types';
import type { CommandReply, ListReply, PanelRequest, PingReply } from '../messaging/protocol';
import { RECEIVED_URL, SENT_URL } from '../core/pages';

/** The side panel never calls linkedin.com itself; everything goes via the tab. */
export async function sendToTab<T extends PingReply | ListReply | CommandReply>(
  tabId: number,
  message: PanelRequest,
): Promise<T | null> {
  try {
    return ((await browser.tabs.sendMessage(tabId, message)) as T | undefined) ?? null;
  } catch {
    return null; // no content script in that tab (yet)
  }
}

export async function activeTab(): Promise<{ id: number; url: string | undefined } | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab?.id === undefined ? null : { id: tab.id, url: tab.url };
}

export function openTab(tabId: number, dir: Direction) {
  return browser.tabs.update(tabId, { url: dir === 'received' ? RECEIVED_URL : SENT_URL });
}

export function reloadTab(tabId: number) {
  return browser.tabs.reload(tabId);
}

import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { interrupt } from '../core/job';
import { acquire, release, type Lease } from '../core/lease';
import { isLinkedIn } from '../core/pages';
import type { LeaseReply, LeaseRequest, WhoAmIReply } from '../messaging/protocol';
import * as store from '../storage/store';

const LEASE_KEY = 'lease';

/** The panel is only offered on linkedin.com tabs; it guides users to the invitations pages. */
async function scopePanel(tabId: number, url: string | undefined) {
  await browser.sidePanel.setOptions({
    tabId,
    path: 'sidepanel.html',
    enabled: isLinkedIn(url),
  });
}

async function readLease(): Promise<Lease | null> {
  const stored = await browser.storage.session.get(LEASE_KEY);
  return (stored[LEASE_KEY] as Lease | undefined) ?? null;
}

async function writeLease(lease: Lease | null) {
  if (lease) await browser.storage.session.set({ [LEASE_KEY]: lease });
  else await browser.storage.session.remove(LEASE_KEY);
}

// Serialise lease changes: storage has no compare-and-set of its own.
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => undefined);
  return next;
}

/** A job whose tab closed, or that was running when Chrome quit, can be resumed. */
async function interruptJob(tabId?: number) {
  const job = interrupt(await store.get('job'), tabId);
  if (job) await store.set('job', job);
}

export default defineBackground(() => {
  browser.runtime.onStartup.addListener(() => void interruptJob());

  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  // Disabled by default; enabled per LinkedIn tab below.
  void browser.sidePanel.setOptions({ enabled: false });
  // LinkedIn tabs that were already open when the worker started.
  void browser.tabs
    .query({ url: 'https://www.linkedin.com/*' })
    .then((tabs) => tabs.forEach((t) => t.id !== undefined && void scopePanel(t.id, t.url)));

  browser.tabs.onUpdated.addListener((tabId, info, tab) => {
    if (info.url !== undefined || info.status === 'loading') void scopePanel(tabId, tab.url);
  });

  browser.runtime.onMessage.addListener((message: LeaseRequest, sender, sendResponse) => {
    const tabId = sender.tab?.id;
    if (tabId === undefined) return false;
    if (message?.type === 'tab/whoami') {
      sendResponse({ tabId } satisfies WhoAmIReply);
      return false;
    }
    if (!message?.type?.startsWith('lease/')) return false;
    void serial(async () => {
      const current = await readLease();
      if (message.type === 'lease/acquire') {
        const { granted, lease } = acquire(current, { tabId, jobId: message.jobId }, Date.now());
        if (granted) await writeLease(lease);
        sendResponse({ granted } satisfies LeaseReply);
      } else if (message.type === 'lease/release') {
        await writeLease(release(current, { tabId, jobId: message.jobId }));
        sendResponse({ granted: true } satisfies LeaseReply);
      }
    });
    return true; // async response
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    void serial(async () => {
      const current = await readLease();
      if (current?.tabId === tabId) await writeLease(null);
    });
    void interruptJob(tabId);
  });
});

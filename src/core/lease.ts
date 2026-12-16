/**
 * Only one job may run at a time across all tabs. The background worker is
 * the single owner of this lease; content scripts must renew it by heartbeat.
 */
export interface Lease {
  tabId: number;
  jobId: string;
  expiresAt: number;
}

// Chrome runs timers in a tab hidden for 5+ minutes about once a minute, so
// the lease must outlive several missed heartbeats.
export const LEASE_MS = 180_000;
export const HEARTBEAT_MS = 10_000;

export function isLive(lease: Lease | null, now: number): lease is Lease {
  return lease !== null && lease.expiresAt > now;
}

/** Grants or renews the lease. Another tab is refused while the lease is live. */
export function acquire(
  current: Lease | null,
  request: { tabId: number; jobId: string },
  now: number,
): { granted: boolean; lease: Lease | null } {
  if (
    isLive(current, now) &&
    (current.tabId !== request.tabId || current.jobId !== request.jobId)
  ) {
    return { granted: false, lease: current };
  }
  return { granted: true, lease: { ...request, expiresAt: now + LEASE_MS } };
}

export function release(
  current: Lease | null,
  request: { tabId: number; jobId: string },
): Lease | null {
  return current && current.tabId === request.tabId && current.jobId === request.jobId
    ? null
    : current;
}

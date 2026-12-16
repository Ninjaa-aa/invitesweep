import { acquire, LEASE_MS, release } from '../../src/core/lease';
import { invitationTab, isLinkedIn } from '../../src/core/pages';

describe('lease', () => {
  const now = 1_000_000;

  it('grants a free lease and renews it for the same tab and job', () => {
    const first = acquire(null, { tabId: 1, jobId: 'a' }, now);
    expect(first).toEqual({
      granted: true,
      lease: { tabId: 1, jobId: 'a', expiresAt: now + LEASE_MS },
    });
    const renewed = acquire(first.lease, { tabId: 1, jobId: 'a' }, now + 5000);
    expect(renewed.lease?.expiresAt).toBe(now + 5000 + LEASE_MS);
  });

  it('refuses a second tab while the lease is live, and allows it after expiry', () => {
    const { lease } = acquire(null, { tabId: 1, jobId: 'a' }, now);
    expect(acquire(lease, { tabId: 2, jobId: 'b' }, now + 1000).granted).toBe(false);
    expect(acquire(lease, { tabId: 2, jobId: 'b' }, now + LEASE_MS + 1).granted).toBe(true);
  });

  it('only the owner can release', () => {
    const { lease } = acquire(null, { tabId: 1, jobId: 'a' }, now);
    expect(release(lease, { tabId: 2, jobId: 'a' })).toBe(lease);
    expect(release(lease, { tabId: 1, jobId: 'a' })).toBeNull();
  });
});

describe('pages', () => {
  it.each([
    ['/mynetwork/invitation-manager/', 'received'],
    ['/mynetwork/invitation-manager/received/', 'received'],
    ['/mynetwork/invitation-manager/sent/', 'sent'],
    ['/mynetwork/invitation-manager/sent/ORGANIZATION/', 'sent'],
    ['/mynetwork/grow/', null],
    ['/feed/', null],
  ])('%s is %s', (path, tab) => {
    expect(invitationTab(path)).toBe(tab);
  });

  it('recognises linkedin.com tabs only', () => {
    expect(isLinkedIn('https://www.linkedin.com/feed/')).toBe(true);
    expect(isLinkedIn('https://evil.example/www.linkedin.com')).toBe(false);
    expect(isLinkedIn(undefined)).toBe(false);
  });
});

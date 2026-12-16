import type { ReceivedConnection, ReceivedOther, SentConnection } from '../../src/core/types';

// Synthetic data only. See test/fixtures/README.md.
let seq = 1000;
const nextId = () => String(++seq);

export function received(over: Partial<ReceivedConnection> = {}): ReceivedConnection {
  const id = over.id ?? nextId();
  return {
    dir: 'received',
    kind: 'connection',
    id,
    entityUrn: `urn:li:fs_relInvitation:${id}`,
    sharedSecret: `secret-${id}`,
    sentAt: Date.UTC(2026, 11, 1),
    name: 'Test Person',
    headline: 'Software Engineer',
    memberUrn: `urn:li:fs_miniProfile:test-member-${id}`,
    profileSlug: `test-person-${id}`,
    hasNote: false,
    mutualCount: 3,
    ...over,
  };
}

export function sent(over: Partial<SentConnection> = {}): SentConnection {
  const id = over.id ?? nextId();
  return { ...received({ id }), dir: 'sent', mutualCount: null, ...over };
}

export function page(over: Partial<ReceivedOther> = {}): ReceivedOther {
  const id = over.id ?? nextId();
  return {
    dir: 'received',
    kind: 'page',
    id,
    entityUrn: `urn:li:fs_relInvitation:${id}`,
    sharedSecret: `secret-${id}`,
    sentAt: null,
    title: 'Test Person invited you to follow Example Co',
    subtitle: 'Software company',
    ...over,
  };
}

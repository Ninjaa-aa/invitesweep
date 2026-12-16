import { LinkedInChangedError } from '../../src/linkedin/errors';
import { parseReceived, parseSent, urnId } from '../../src/linkedin/parse';
import { person, receivedPage, sentPage } from '../fixtures/voyager';

describe('parseReceived', () => {
  it('maps connection invitations with name, headline, note and mutual count', () => {
    const { items, size } = parseReceived(
      receivedPage([person(1, { first: 'Ana', headline: 'HR Lead', note: true, mutual: 12 })]),
    );
    expect(size).toBe(1);
    expect(items[0]).toEqual({
      dir: 'received',
      kind: 'connection',
      id: '1',
      entityUrn: 'urn:li:fs_relInvitation:1',
      sharedSecret: 's1',
      sentAt: 1_700_000_000_000,
      hasNote: true,
      mutualCount: 12,
      name: 'Ana Person',
      headline: 'HR Lead',
      memberUrn: 'urn:li:fs_miniProfile:test-member-1',
      profileSlug: 'test-ana-1',
    });
  });

  it('keeps page invitations as read-only "page" items', () => {
    const { items } = parseReceived(receivedPage([person(1)], [{ id: 2, company: 'Example Co' }]));
    expect(items.map((i) => i.kind)).toEqual(['connection', 'page']);
    expect(items[1]).toMatchObject({
      title: expect.stringContaining('Example Co'),
      sentAt: 1.7e12,
    });
  });

  it('treats a missing headline as empty and missing insights as unknown', () => {
    const { items } = parseReceived(receivedPage([person(1, { headline: undefined })]));
    expect(items[0]).toMatchObject({ headline: '', mutualCount: null });
  });

  it('throws LinkedInChangedError without leaking values when the shape changes', () => {
    const page = receivedPage([person(1, { first: 'Secretname' })]);
    const profile = page.included.find((i) => (i as { firstName?: string }).firstName) as Record<
      string,
      unknown
    >;
    delete profile.publicIdentifier;
    try {
      parseReceived(page);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(LinkedInChangedError);
      const report = JSON.stringify((e as LinkedInChangedError).diagnostics);
      expect(report).toContain('publicIdentifier');
      expect(report).not.toContain('Secretname');
      expect(report).not.toContain('test-member');
    }
  });

  it('throws when the envelope is wrong', () => {
    expect(() => parseReceived({ elements: [] })).toThrow(LinkedInChangedError);
  });
});

describe('parseSent', () => {
  it('maps sent invitations to the member they were sent to', () => {
    const { items } = parseSent(sentPage([person(5, { first: 'Bo', headline: 'CEO' })]));
    expect(items[0]).toMatchObject({
      dir: 'sent',
      kind: 'connection',
      id: '5',
      name: 'Bo Person',
      headline: 'CEO',
      profileSlug: 'test-bo-5',
      mutualCount: null,
    });
  });
});

describe('urnId', () => {
  it('returns the last URN segment', () => {
    expect(urnId('urn:li:fs_relInvitation:1001')).toBe('1001');
  });
});

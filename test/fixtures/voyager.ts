// Synthetic Voyager responses with the minimum shape the parsers read.
// Ids are small numbers and slugs start with "test-" (see README.md here).

const T = {
  profile: 'com.linkedin.voyager.identity.shared.MiniProfile',
  invitation: 'com.linkedin.voyager.relationships.invitation.Invitation',
  view: 'com.linkedin.voyager.relationships.invitation.InvitationView',
  generic: 'com.linkedin.voyager.relationships.invitation.GenericInvitationView',
  sentView: 'com.linkedin.voyager.relationships.invitation.SentInvitationViewV2',
};

export interface FakePerson {
  id: number;
  first: string;
  last: string;
  headline?: string;
  note?: boolean;
  mutual?: number;
  sentTime?: number;
}

const profile = (p: FakePerson) => ({
  $type: T.profile,
  entityUrn: `urn:li:fs_miniProfile:test-member-${p.id}`,
  firstName: p.first,
  lastName: p.last,
  occupation: p.headline ?? null,
  publicIdentifier: `test-${p.first.toLowerCase()}-${p.id}`,
});

export function receivedPage(people: FakePerson[], pages: { id: number; company: string }[] = []) {
  const included: unknown[] = [];
  const elements: string[] = [];
  for (const p of people) {
    const viewUrn = `urn:li:fs_relInvitationView:${p.id}`;
    elements.push(viewUrn);
    included.push(
      {
        $type: T.view,
        entityUrn: viewUrn,
        '*invitation': `urn:li:fs_relInvitation:${p.id}`,
        insights: p.mutual === undefined ? null : [{ sharedInsight: { totalCount: p.mutual } }],
      },
      {
        $type: T.invitation,
        entityUrn: `urn:li:fs_relInvitation:${p.id}`,
        sharedSecret: `s${p.id}`,
        sentTime: p.sentTime ?? 1_700_000_000_000,
        customMessage: p.note ?? false,
        '*fromMember': `urn:li:fs_miniProfile:test-member-${p.id}`,
      },
      profile(p),
    );
  }
  for (const pg of pages) {
    const viewUrn = `urn:li:fs_relInvitationView:${pg.id}`;
    elements.push(viewUrn);
    included.push({
      $type: T.generic,
      entityUrn: viewUrn,
      invitationType: 'ORGANIZATION',
      typeLabel: 'Page',
      sharedSecret: `s${pg.id}`,
      sentTime: '1700000000000',
      title: { text: `Someone invited you to follow ${pg.company}` },
      subtitle: { text: `${pg.company} page` },
    });
  }
  return { data: { '*elements': elements, paging: { start: 0, count: 50 } }, included };
}

export function sentPage(people: FakePerson[]) {
  const included: unknown[] = [];
  const elements: string[] = [];
  for (const p of people) {
    const viewUrn = `urn:li:fs_relSentInvitationView:urn:li:invitation:${p.id}`;
    elements.push(viewUrn);
    included.push(
      { $type: T.sentView, entityUrn: viewUrn, '*invitation': `urn:li:fs_relInvitation:${p.id}` },
      {
        $type: T.invitation,
        entityUrn: `urn:li:fs_relInvitation:${p.id}`,
        invitationType: 'SENT',
        sharedSecret: `s${p.id}`,
        sentTime: p.sentTime ?? 1_700_000_000_000,
        customMessage: p.note ?? false,
        '*toMember': `urn:li:fs_miniProfile:test-member-${p.id}`,
      },
      profile(p),
    );
  }
  return { data: { '*elements': elements, paging: { start: 0, count: 50 } }, included };
}

export const person = (id: number, over: Partial<FakePerson> = {}): FakePerson => ({
  id,
  first: `Test${id}`,
  last: 'Person',
  headline: 'Engineer',
  ...over,
});

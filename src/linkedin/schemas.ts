import { z } from 'zod';

// Shapes observed on 2026-12-17 (see GOAL.md §5.5). Only the fields InviteSweep
// reads are required; anything else LinkedIn sends is ignored.

const urn = z.string().startsWith('urn:li:');

/** Envelope of `application/vnd.linkedin.normalized+json+2.1` responses. */
export const NormalizedResponse = z.object({
  data: z.object({ '*elements': z.array(urn) }),
  included: z.array(z.looseObject({ $type: z.string() })),
});

export const MiniProfile = z.object({
  entityUrn: urn,
  firstName: z.string(),
  lastName: z.string(),
  occupation: z.string().nullish(),
  publicIdentifier: z.string(),
});

export const Invitation = z.object({
  entityUrn: urn,
  sharedSecret: z.string().min(1),
  sentTime: z.number().nullish(),
  customMessage: z.boolean().nullish(),
  message: z.string().nullish(),
  '*fromMember': urn.nullish(),
  '*toMember': urn.nullish(),
  invitee: z.object({ '*miniProfile': urn.nullish() }).nullish(),
});

export const InvitationView = z.object({
  entityUrn: urn,
  '*invitation': urn,
  insights: z
    .array(z.object({ sharedInsight: z.object({ totalCount: z.number() }).nullish() }))
    .nullish(),
});

export const GenericInvitationView = z.object({
  entityUrn: urn,
  invitationType: z.string(),
  sharedSecret: z.string().min(1),
  sentTime: z.union([z.string(), z.number()]).nullish(),
  title: z.object({ text: z.string() }).nullish(),
  subtitle: z.object({ text: z.string() }).nullish(),
});

export const SentInvitationView = z.object({
  entityUrn: urn,
  '*invitation': urn,
});

export const TYPES = {
  miniProfile: 'com.linkedin.voyager.identity.shared.MiniProfile',
  invitation: 'com.linkedin.voyager.relationships.invitation.Invitation',
  invitationView: 'com.linkedin.voyager.relationships.invitation.InvitationView',
  genericInvitationView: 'com.linkedin.voyager.relationships.invitation.GenericInvitationView',
  sentInvitationView: 'com.linkedin.voyager.relationships.invitation.SentInvitationViewV2',
} as const;

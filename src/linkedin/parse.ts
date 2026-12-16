import type { z } from 'zod';
import { sanitizeIssues } from '../core/diagnostics';
import type { ReceivedConnection, ReceivedOther, SentConnection } from '../core/types';
import { LinkedInChangedError } from './errors';
import {
  GenericInvitationView,
  Invitation,
  InvitationView,
  MiniProfile,
  NormalizedResponse,
  SentInvitationView,
  TYPES,
} from './schemas';

type Included = { $type: string; entityUrn?: unknown } & Record<string, unknown>;

/** Last segment of a URN: `urn:li:fs_relInvitation:1001` → `1001`. */
export function urnId(urn: string): string {
  return urn.slice(urn.lastIndexOf(':') + 1);
}

function strict<S extends z.ZodType>(endpoint: string, schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new LinkedInChangedError({
      endpoint,
      status: 200,
      issues: sanitizeIssues(result.error.issues),
    });
  }
  return result.data;
}

/**
 * Compares $type by class name only: LinkedIn has moved classes between
 * namespaces (GenericInvitationView did), and the name is what matters here.
 */
function isType(actual: string | undefined, expected: string): boolean {
  return actual?.split('.').pop() === expected.split('.').pop();
}

class Index {
  private readonly byUrn = new Map<string, Included>();

  constructor(
    private readonly endpoint: string,
    included: Included[],
  ) {
    for (const item of included) {
      if (typeof item.entityUrn === 'string') this.byUrn.set(item.entityUrn, item);
    }
  }

  get<S extends z.ZodType>(urn: string, schema: S): z.output<S> {
    const item = this.byUrn.get(urn);
    if (!item) {
      throw new LinkedInChangedError({
        endpoint: this.endpoint,
        status: 200,
        issues: [{ code: 'missing_reference', path: 'included' }],
      });
    }
    return strict(this.endpoint, schema, item);
  }

  typeOf(urn: string): string | undefined {
    return this.byUrn.get(urn)?.$type;
  }
}

function person(p: z.output<typeof MiniProfile>) {
  return {
    name: `${p.firstName} ${p.lastName}`.trim(),
    headline: p.occupation ?? '',
    memberUrn: p.entityUrn,
    profileSlug: p.publicIdentifier,
  };
}

function hasNote(inv: z.output<typeof Invitation>): boolean {
  return inv.customMessage === true || Boolean(inv.message?.trim());
}

function sentAtOf(value: string | number | null | undefined): number | null {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;
}

/** Fields every item has, taken from the object that is acted on. */
function base(
  target: { entityUrn: string; sharedSecret: string },
  sentTime: string | number | null | undefined,
) {
  return {
    id: urnId(target.entityUrn),
    entityUrn: target.entityUrn,
    sharedSecret: target.sharedSecret,
    sentAt: sentAtOf(sentTime),
  };
}

export interface ParsedPage<T> {
  items: T[];
  /** Number of elements LinkedIn returned, used to detect the last page. */
  size: number;
}

/** Parses one page of `invitationViews?q=receivedInvitation`. */
export function parseReceived(json: unknown): ParsedPage<ReceivedConnection | ReceivedOther> {
  const endpoint = 'invitationViews';
  const body = strict(endpoint, NormalizedResponse, json);
  const index = new Index(endpoint, body.included);
  const items: (ReceivedConnection | ReceivedOther)[] = [];

  const generic = (urn: string, inv?: { entityUrn: string; sharedSecret: string }) => {
    const view = index.get(urn, GenericInvitationView);
    items.push({
      dir: 'received',
      kind: view.invitationType === 'ORGANIZATION' ? 'page' : 'other',
      ...base(inv ?? view, view.sentTime),
      title: view.title?.text ?? '',
      subtitle: view.subtitle?.text ?? '',
    });
  };

  for (const viewUrn of body.data['*elements']) {
    // Page invitations arrive as an InvitationView pointing to a
    // GenericInvitationView; a bare GenericInvitationView element is also accepted.
    if (isType(index.typeOf(viewUrn), TYPES.genericInvitationView)) {
      generic(viewUrn);
      continue;
    }

    const view = index.get(viewUrn, InvitationView);
    const inv = index.get(view['*invitation'], Invitation);
    const genericUrn = view['*genericInvitationView'];
    if (genericUrn) {
      generic(genericUrn, inv);
      continue;
    }
    const fromMember = inv['*fromMember'];
    if (!fromMember) {
      items.push({
        dir: 'received',
        kind: 'other',
        ...base(inv, inv.sentTime),
        title: '',
        subtitle: '',
      });
      continue;
    }
    const profile = index.get(fromMember, MiniProfile);
    items.push({
      dir: 'received',
      kind: 'connection',
      ...base(inv, inv.sentTime),
      hasNote: hasNote(inv),
      mutualCount: view.insights?.[0]?.sharedInsight?.totalCount ?? null,
      ...person(profile),
    });
  }

  return { items, size: body.data['*elements'].length };
}

/** Parses one page of `sentInvitationViewsV2`. */
export function parseSent(json: unknown): ParsedPage<SentConnection> {
  const endpoint = 'sentInvitationViewsV2';
  const body = strict(endpoint, NormalizedResponse, json);
  const index = new Index(endpoint, body.included);
  const items: SentConnection[] = [];

  for (const viewUrn of body.data['*elements']) {
    const view = index.get(viewUrn, SentInvitationView);
    const inv = index.get(view['*invitation'], Invitation);
    const memberUrn = inv['*toMember'] ?? inv.invitee?.['*miniProfile'];
    if (!memberUrn) continue; // not a person (should not happen with invitationType=CONNECTION)
    const profile = index.get(memberUrn, MiniProfile);
    items.push({
      dir: 'sent',
      kind: 'connection',
      ...base(inv, inv.sentTime),
      hasNote: hasNote(inv),
      mutualCount: null,
      ...person(profile),
    });
  }

  return { items, size: body.data['*elements'].length };
}

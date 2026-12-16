/** Which tab an invitation belongs to. */
export type Direction = 'received' | 'sent';

/** What the user can do to an invitation. */
export type ActionKind = 'accept' | 'ignore' | 'withdraw';

interface InvitationBase {
  /** Numeric invitation id as a string, taken from the entity URN. */
  id: string;
  /** Raw entity URN, e.g. `urn:li:fs_relInvitation:1001`. */
  entityUrn: string;
  /** Needed by LinkedIn to act on the invitation. */
  sharedSecret: string;
  /** Epoch milliseconds, or null when LinkedIn does not say. */
  sentAt: number | null;
}

/** An invitation between two members (the only kind InviteSweep acts on). */
interface PersonInvitation extends InvitationBase {
  kind: 'connection';
  name: string;
  headline: string;
  /** Stable member URN; the protect list is keyed on this, never on names. */
  memberUrn: string;
  /** Public profile slug (the part after /in/). */
  profileSlug: string;
  hasNote: boolean;
  /** Mutual connections, when LinkedIn includes the number. */
  mutualCount: number | null;
}

export interface ReceivedConnection extends PersonInvitation {
  dir: 'received';
}

export interface SentConnection extends PersonInvitation {
  dir: 'sent';
}

/** Page, event and other non-person invitations: listed read-only, never acted on. */
export interface ReceivedOther extends InvitationBase {
  dir: 'received';
  kind: 'page' | 'other';
  title: string;
  subtitle: string;
}

export type Invitation = ReceivedConnection | SentConnection | ReceivedOther;
export type ActionableInvitation = ReceivedConnection | SentConnection;

export function isActionable(inv: Invitation): inv is ActionableInvitation {
  return inv.kind === 'connection';
}

/** Which actions make sense for which tab. */
export function actionsFor(dir: Direction): ActionKind[] {
  return dir === 'received' ? ['accept', 'ignore'] : ['withdraw'];
}

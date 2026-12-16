import type { Direction } from './types';

export const LINKEDIN_ORIGIN = 'https://www.linkedin.com';
export const RECEIVED_URL = `${LINKEDIN_ORIGIN}/mynetwork/invitation-manager/received/`;
export const SENT_URL = `${LINKEDIN_ORIGIN}/mynetwork/invitation-manager/sent/`;

/** Which invitations tab a path belongs to, or null for any other page. */
export function invitationTab(pathname: string): Direction | null {
  if (/^\/mynetwork\/invitation-manager\/sent(\/|$)/.test(pathname)) return 'sent';
  if (/^\/mynetwork\/invitation-manager(\/received)?(\/|$)/.test(pathname)) return 'received';
  return null;
}

export function isLinkedIn(url: string | undefined): boolean {
  if (!url) return false;
  try {
    return new URL(url).origin === LINKEDIN_ORIGIN;
  } catch {
    return false;
  }
}

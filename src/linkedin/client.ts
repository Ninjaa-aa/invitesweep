import { PACING } from '../core/settings';
import { randomBetween } from '../core/time';
import type { JobTarget } from '../core/job';
import type {
  Direction,
  Invitation,
  ReceivedConnection,
  ReceivedOther,
  SentConnection,
} from '../core/types';
import { HttpError } from './errors';
import { parseReceived, parseSent, type ParsedPage } from './parse';

export const PAGE_SIZE = 50;
const MAX_PAGES = 200; // 10,000 invitations; a guard against endless paging

export type FetchFn = (path: string, init: RequestInit) => Promise<Response>;

export interface ClientDeps {
  fetch: FetchFn;
  /** Returns the current CSRF token; read fresh on every request. */
  csrf(): string | null;
  sleep(ms: number): Promise<void>;
  random(): number;
}

/**
 * `POST invitations/{id}?action=accept|ignore|withdraw`. All three take the
 * same body; withdraw was confirmed on a real account on 2026-12-17.
 */
export function invitationAction(
  action: 'accept' | 'ignore' | 'withdraw',
  target: Pick<JobTarget, 'id' | 'sharedSecret'>,
): { path: string; body: unknown } {
  return {
    path: `/voyager/api/relationships/invitations/${encodeURIComponent(target.id)}?action=${action}`,
    body: {
      invitationId: target.id,
      invitationSharedSecret: target.sharedSecret,
      isGenericInvitation: false,
    },
  };
}

/** LinkedIn sends the JSESSIONID cookie value (without quotes) as its CSRF token. */
export function csrfFromCookie(cookie: string): string | null {
  const match = /(?:^|;\s*)JSESSIONID="?([^";]+)"?/.exec(cookie);
  return match?.[1] ?? null;
}

/**
 * Thin client for the Voyager endpoints InviteSweep uses. It sends only the
 * headers LinkedIn needs; see GOAL.md §5.5 for why nothing more is mirrored.
 */
export class VoyagerClient {
  constructor(private readonly deps: ClientDeps) {}

  private headers(json = false): Record<string, string> {
    const csrf = this.deps.csrf();
    return {
      accept: 'application/vnd.linkedin.normalized+json+2.1',
      'x-restli-protocol-version': '2.0.0',
      ...(csrf ? { 'csrf-token': csrf } : {}),
      ...(json ? { 'content-type': 'application/json' } : {}),
    };
  }

  private async getJson(endpoint: string, path: string): Promise<unknown> {
    const res = await this.deps.fetch(path, {
      method: 'GET',
      headers: this.headers(),
      credentials: 'include',
    });
    if (!res.ok) throw new HttpError(endpoint, res.status);
    return res.json();
  }

  /** POSTs JSON and returns the HTTP status (0 when there was no answer). */
  async post(path: string, body: unknown): Promise<number> {
    try {
      const res = await this.deps.fetch(path, {
        method: 'POST',
        headers: this.headers(true),
        credentials: 'include',
        body: JSON.stringify(body),
      });
      return res.status;
    } catch {
      return 0; // no HTTP answer: network failure
    }
  }

  private async listAll<T extends { id: string }>(
    endpoint: string,
    pathFor: (start: number) => string,
    parse: (json: unknown) => ParsedPage<T>,
    onPage?: (soFar: number) => void,
  ): Promise<T[]> {
    const all: T[] = [];
    const ids = new Set<string>();
    for (let page = 0; page < MAX_PAGES; page++) {
      if (page > 0) await this.deps.sleep(randomBetween(PACING.listPageGapMs, this.deps.random));
      const { items, size } = parse(await this.getJson(endpoint, pathFor(page * PAGE_SIZE)));
      let added = 0;
      for (const item of items) {
        if (!ids.has(item.id)) {
          ids.add(item.id);
          all.push(item);
          added++;
        }
      }
      onPage?.(all.length);
      if (size < PAGE_SIZE || added === 0) break;
    }
    return all;
  }

  listReceived(onPage?: (n: number) => void): Promise<(ReceivedConnection | ReceivedOther)[]> {
    return this.listAll(
      'invitationViews',
      (start) =>
        `/voyager/api/relationships/invitationViews?q=receivedInvitation&start=${start}&count=${PAGE_SIZE}`,
      parseReceived,
      onPage,
    );
  }

  listSent(onPage?: (n: number) => void): Promise<SentConnection[]> {
    return this.listAll(
      'sentInvitationViewsV2',
      (start) =>
        `/voyager/api/relationships/sentInvitationViewsV2?invitationType=CONNECTION&q=invitationType&start=${start}&count=${PAGE_SIZE}`,
      parseSent,
      onPage,
    );
  }

  /** Lists one direction in full. */
  list(dir: Direction): Promise<Invitation[]> {
    return dir === 'received' ? this.listReceived() : this.listSent();
  }

  /** Accepts or ignores one received connection invitation. Returns the HTTP status. */
  respond(action: 'accept' | 'ignore', target: JobTarget): Promise<number> {
    const { path, body } = invitationAction(action, target);
    return this.post(path, body);
  }
}

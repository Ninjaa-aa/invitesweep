import { invitationAction } from './client';
import { classify } from '../core/classify';
import type { JobTarget } from '../core/job';

/**
 * `?action=withdraw` worked on a real account (2026-12-17), but LinkedIn can
 * change it, so InviteSweep still verifies the first success by re-listing,
 * remembers what worked, and falls back to closeInvitations and then to
 * clicking the page.
 */
export type WithdrawMethod = 'api-action' | 'api-close' | 'click';
export const METHOD_ORDER: WithdrawMethod[] = ['api-action', 'api-close', 'click'];

export interface WithdrawDeps {
  post(path: string, body: unknown): Promise<number>;
  click(target: JobTarget): Promise<number>;
  /** Whether the click driver can run now (Sent tab open and visible). */
  canClick(): boolean;
  /** Ids LinkedIn still lists as sent and pending. */
  listSentIds(): Promise<Set<string>>;
  /** Short pause before verifying, so LinkedIn's list has caught up. */
  settle(): Promise<void>;
  getMethod(): Promise<{ method: WithdrawMethod; verified: boolean } | null>;
  setMethod(value: { method: WithdrawMethod; verified: boolean } | null): Promise<void>;
}

function viaApi(deps: WithdrawDeps, method: WithdrawMethod, t: JobTarget): Promise<number> {
  if (method === 'api-action') {
    const { path, body } = invitationAction('withdraw', t);
    return deps.post(path, body);
  }
  return deps.post('/voyager/api/relationships/invitations?action=closeInvitations', {
    inviteActionType: 'ACTOR_WITHDRAW',
    inviteActionData: [
      {
        entityUrn: `urn:li:fs_relInvitation:${t.id}`,
        genericInvitation: false,
        genericInvitationType: 'CONNECTION',
      },
    ],
  });
}

/** A status that says "this method is wrong", not "LinkedIn wants us to stop". */
function methodFailed(status: number): boolean {
  const type = classify(status).type;
  return type === 'rejected' || type === 'gone';
}

export class Withdrawer {
  constructor(private readonly deps: WithdrawDeps) {}

  private async attempt(method: WithdrawMethod, t: JobTarget): Promise<number> {
    if (method === 'click') return this.deps.canClick() ? this.deps.click(t) : 409;
    return viaApi(this.deps, method, t);
  }

  /** Withdraws one invitation and returns an HTTP-like status for the runner. */
  async withdraw(t: JobTarget): Promise<number> {
    const known = await this.deps.getMethod();
    if (known?.verified) return this.attempt(known.method, t);

    // Probe only on an invitation that is still pending: on one that is
    // already gone, a no-op 2xx would "verify" a method that does nothing.
    if (!(await this.deps.listSentIds()).has(t.id)) return 404;

    const start = known ? METHOD_ORDER.indexOf(known.method) : 0;
    let last = 404;
    for (const method of METHOD_ORDER.slice(start)) {
      const status = await this.attempt(method, t);
      if (status >= 200 && status < 300) {
        // A 2xx is not proof: make sure LinkedIn really dropped the invitation.
        await this.deps.settle();
        const stillThere = (await this.deps.listSentIds()).has(t.id);
        if (!stillThere) {
          await this.deps.setMethod({ method, verified: true });
          return status;
        }
        last = 422;
        continue;
      }
      if (!methodFailed(status)) return status; // rate limit, auth, network: stop trying
      last = status;
    }
    await this.deps.setMethod(null);
    return last;
  }
}

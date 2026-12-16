import { toTarget } from '../../src/core/job';
import { Withdrawer, type WithdrawDeps, type WithdrawMethod } from '../../src/linkedin/withdraw';
import { sent } from '../core/factories';

function setup(opts: {
  works?: WithdrawMethod | null;
  fakeSuccess?: WithdrawMethod;
  status?: number;
  canClick?: boolean;
  known?: { method: WithdrawMethod; verified: boolean } | null;
}) {
  const pendingIds = new Set(['1', '2']);
  const tried: WithdrawMethod[] = [];
  let stored = opts.known ?? null;
  let settles = 0;
  const result = (m: WithdrawMethod, id: string) => {
    tried.push(m);
    if (opts.status) return opts.status;
    if (m === opts.works) {
      pendingIds.delete(id);
      return 200;
    }
    if (m === opts.fakeSuccess) return 200; // says OK but nothing changes
    return 400;
  };
  const deps: WithdrawDeps = {
    post: async (path, body) => {
      const m: WithdrawMethod = path.includes('closeInvitations') ? 'api-close' : 'api-action';
      const id = path.includes('closeInvitations')
        ? (
            body as { inviteActionData: { entityUrn: string }[] }
          ).inviteActionData[0]!.entityUrn.split(':').pop()!
        : path.split('/').pop()!.split('?')[0]!;
      return result(m, id);
    },
    click: async (t) => result('click', t.id),
    canClick: () => opts.canClick ?? true,
    listSentIds: async () => new Set(pendingIds),
    settle: async () => {
      settles++;
    },
    getMethod: async () => stored,
    setMethod: async (v) => {
      stored = v;
    },
  };
  return {
    w: new Withdrawer(deps),
    tried,
    stored: () => stored,
    settles: () => settles,
    drop: (id: string) => pendingIds.delete(id),
  };
}

const t1 = toTarget(sent({ id: '1' }));
const t2 = toTarget(sent({ id: '2' }));

describe('Withdrawer', () => {
  it('uses the first candidate that works and remembers it once verified', async () => {
    const s = setup({ works: 'api-close' });
    expect(await s.w.withdraw(t1)).toBe(200);
    expect(s.tried).toEqual(['api-action', 'api-close']);
    expect(s.stored()).toEqual({ method: 'api-close', verified: true });

    expect(await s.w.withdraw(t2)).toBe(200);
    expect(s.tried).toEqual(['api-action', 'api-close', 'api-close']);
  });

  it('does not trust a 2xx until the invitation is gone from the list', async () => {
    const s = setup({ fakeSuccess: 'api-action', works: 'click' });
    expect(await s.w.withdraw(t1)).toBe(200);
    expect(s.tried).toEqual(['api-action', 'api-close', 'click']);
    expect(s.stored()).toEqual({ method: 'click', verified: true });
  });

  it('stops trying other methods on a rate limit', async () => {
    const s = setup({ status: 999 });
    expect(await s.w.withdraw(t1)).toBe(999);
    expect(s.tried).toEqual(['api-action']);
  });

  it('skips the click driver when the Sent tab is not open and visible', async () => {
    const s = setup({ works: 'click', canClick: false });
    expect(await s.w.withdraw(t1)).toBe(409);
    expect(s.tried).toEqual(['api-action', 'api-close']);
    expect(s.stored()).toBeNull();
  });

  it('uses a verified method directly', async () => {
    const s = setup({ works: 'click', known: { method: 'click', verified: true } });
    expect(await s.w.withdraw(t1)).toBe(200);
    expect(s.tried).toEqual(['click']);
  });

  it('waits for LinkedIn to catch up before verifying a 2xx', async () => {
    const s = setup({ works: 'api-action' });
    await s.w.withdraw(t1);
    expect(s.settles()).toBe(1);
  });

  it('does not probe, or verify a method, on an invitation that is already gone', async () => {
    const s = setup({ fakeSuccess: 'api-close' });
    s.drop('1'); // withdrawn by hand after the list loaded
    expect(await s.w.withdraw(t1)).toBe(404);
    expect(s.tried).toEqual([]);
    expect(s.stored()).toBeNull();
  });
});

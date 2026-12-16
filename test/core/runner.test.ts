import { createJob, emptyUsage, targetsFrom, toTarget } from '../../src/core/job';
import { JobRunner } from '../../src/core/runner';
import { PACING } from '../../src/core/settings';
import { page, received } from './factories';
import { createSim } from './sim';

const people = (n: number) => Array.from({ length: n }, (_, i) => received({ id: String(i + 1) }));

function setup(n: number, respond?: Parameters<typeof createSim>[0]['respond'], over = {}) {
  const invitations = people(n);
  const sim = createSim({ pendingIds: invitations.map((i) => i.id), respond });
  const job = createJob({
    id: 'job',
    action: 'accept',
    dir: 'received',
    tabId: 1,
    dryRun: false,
    targets: invitations.map(toTarget),
    now: sim.clock,
    random: () => 0.5,
    ...over,
  });
  return { sim, job, runner: new JobRunner(sim.deps) };
}

describe('JobRunner', () => {
  it('acts on every target once, in preview order, and finishes', async () => {
    const { sim, job, runner } = setup(5);
    const end = await runner.run(job);
    expect(end.state).toBe('finished');
    expect(sim.calls).toEqual(['1', '2', '3', '4', '5']);
    expect(end.done).toEqual(['1', '2', '3', '4', '5']);
    expect(sim.usage?.counts.acceptIgnore).toBe(5);
  });

  it('waits a random 3-8 s gap between actions and takes breaks', async () => {
    const { sim, job, runner } = setup(70);
    await runner.run(job);
    const gaps = sim.sleeps;
    const shortGaps = gaps.filter((ms) => ms < 60_000);
    const breaks = gaps.filter((ms) => ms >= 60_000);
    expect(shortGaps.every((ms) => ms >= PACING.gapMs[0] && ms <= PACING.gapMs[1])).toBe(true);
    expect(breaks.every((ms) => ms >= PACING.breakMs[0] && ms <= PACING.breakMs[1])).toBe(true);
    // random() = 0.5 → a break after every 32 or 33 actions
    expect(breaks.length).toBe(2);
  });

  it('stops at the daily cap and continues the next local day', async () => {
    const { sim, job, runner } = setup(5);
    sim.usage = { ...emptyUsage(sim.clock), counts: { acceptIgnore: 298, withdraw: 0 } };
    const first = await runner.run(job);
    expect(first.stopReason).toBe('daily-cap');
    expect(first.done).toHaveLength(2);

    sim.clock = new Date(2026, 11, 18, 9, 0).getTime();
    const second = await runner.run(first, { resume: true });
    expect(second.state).toBe('finished');
    expect(sim.calls).toEqual(['1', '2', '3', '4', '5']);
  });

  it.each([429, 999])('stops on %i and enforces a 24 h cool-down', async (status) => {
    const { sim, job, runner } = setup(5, (_t, call) => (call === 3 ? status : 200));
    const end = await runner.run(job);
    expect(end.stopReason).toBe('rate-limited');
    expect(sim.calls).toEqual(['1', '2', '3']);
    expect(sim.cooldownUntil - sim.clock).toBe(PACING.cooldownMs);

    const again = await runner.run(end, { resume: true });
    expect(again.stopReason).toBe('cooldown');
    expect(sim.calls).toHaveLength(3);
  });

  it('retries a 503 on the same item up to three times, then stops', async () => {
    const { sim, job, runner } = setup(3, (t) => (t.id === '2' ? 503 : 200));
    const end = await runner.run(job);
    expect(end.stopReason).toBe('transient');
    expect(sim.calls).toEqual(['1', '2', '2', '2', '2']);
    expect(sim.sleeps.filter((ms) => ms >= 60_000)).toEqual([...PACING.transientBackoffMs]);
  });

  it('recovers from a single 503', async () => {
    const { sim, job, runner } = setup(2, (_t, call) => (call === 2 ? 503 : 200));
    const end = await runner.run(job);
    expect(end.state).toBe('finished');
    expect(sim.calls).toEqual(['1', '2', '2']);
  });

  it('retries a 403 once with a fresh token, then stops as an auth problem', async () => {
    const once = setup(2, (_t, call) => (call === 1 ? 403 : 200));
    expect((await once.runner.run(once.job)).state).toBe('finished');

    const always = setup(2, () => 403);
    const end = await always.runner.run(always.job);
    expect(end.stopReason).toBe('auth');
    expect(always.sim.calls).toEqual(['1', '1']);
  });

  it('stops when signed out without marking the item', async () => {
    const { job, runner } = setup(2, () => 401);
    const end = await runner.run(job);
    expect(end.stopReason).toBe('signed-out');
    expect(end.done).toEqual([]);
    expect(end.failed).toEqual([]);
  });

  it('skips rejected items for good and stops after five in a row', async () => {
    const some = setup(3, (t) => (t.id === '2' ? 400 : 200));
    const end = await some.runner.run(some.job);
    expect(end.failed).toEqual(['2']);
    expect(end.state).toBe('finished');

    const all = setup(8, () => 400);
    expect((await all.runner.run(all.job)).stopReason).toBe('failing');
    expect(all.sim.calls).toHaveLength(5);
  });

  it('treats many "gone" answers in a row as LinkedIn having changed', async () => {
    const { job, runner } = setup(8, () => 404);
    const end = await runner.run(job);
    expect(end.stopReason).toBe('linkedin-changed');
    expect(end.gone).toHaveLength(5);
  });

  it('gives every person a fresh retry budget, even after a gone or refused answer', async () => {
    // Person 1: two 503s, then 404. Person 2: three 503s, then 200.
    const script: Record<string, number[]> = { '1': [503, 503, 404], '2': [503, 503, 503, 200] };
    const { sim, job, runner } = setup(2, (t) => script[t.id]!.shift()!);
    const end = await runner.run(job);
    expect(end.state).toBe('finished');
    expect(end.gone).toEqual(['1']);
    expect(end.done).toEqual(['2']);
    expect(sim.calls).toHaveLength(7);
  });

  it('counts "in a row" only for answers that really are in a row', async () => {
    // gone, refused, gone, refused, ... never five of one kind in a row.
    const { job, runner } = setup(10, (t) => (Number(t.id) % 2 ? 404 : 400));
    const end = await runner.run(job);
    expect(end.state).toBe('finished');
    expect(end.gone).toHaveLength(5);
    expect(end.failed).toHaveLength(5);
  });

  it('never acts twice on someone when the tab dies between the request and the save', async () => {
    const { sim, job, runner } = setup(3);
    sim.crashOnNextSettle();
    await expect(runner.run(job)).rejects.toThrow('tab closed');
    const stored = sim.lastSaved();
    expect(stored.inFlight).toBe('1');

    const end = await new JobRunner(sim.deps).run(stored, { resume: true });
    expect(end.state).toBe('finished');
    expect(sim.calls).toEqual(['1', '2', '3']);
    expect(end.done).toEqual(['1', '2', '3']);
  });

  it('on resume, counts people handled elsewhere as done without calling LinkedIn', async () => {
    const { sim, job, runner } = setup(4);
    sim.pendingOnServer.delete('2');
    const end = await runner.run({ ...job, done: ['1'] }, { resume: true });
    expect(sim.calls).toEqual(['3', '4']);
    expect(end.done).toEqual(['1', '2', '3', '4']);
  });

  it('pauses when the tab leaves the invitations pages', async () => {
    const { sim, job, runner } = setup(3);
    sim.setPage('wrong-page');
    const end = await runner.run(job);
    expect(end).toMatchObject({ state: 'paused', stopReason: 'wrong-page' });
    expect(sim.calls).toEqual([]);
  });

  it('honours stop and pause requests between actions', async () => {
    const { sim, job, runner } = setup(5);
    sim.deps.onUpdate = (_j, phase) => {
      if (phase.type === 'acting' && phase.target.id === '2') runner.stop();
    };
    const end = await runner.run(job);
    expect(end.stopReason).toBe('user');
    expect(sim.calls).toEqual(['1', '2']);
  });

  it('dry run calls LinkedIn zero times and uses no daily quota', async () => {
    const { sim, job, runner } = setup(4, undefined, { dryRun: true });
    const end = await runner.run(job);
    expect(end.state).toBe('finished');
    expect(sim.calls).toEqual([]);
    expect(sim.usage).toBeNull();
    expect(sim.history.map((h) => h.result)).toEqual(['dry-run', 'dry-run', 'dry-run', 'dry-run']);
  });

  it('never processes more people than the preview contained', async () => {
    const { sim, job, runner } = setup(6);
    const end = await runner.run(job);
    expect(end.done.length + end.gone.length + end.failed.length).toBe(job.targets.length);
    expect(new Set(sim.calls).size).toBe(sim.calls.length);
  });

  it('refuses to build targets from non-connection invitations', () => {
    expect(() => targetsFrom([received(), page()])).toThrow(/Refusing to act on a page/);
  });
});

import {
  createJob,
  currentUsage,
  emptyUsage,
  pending,
  reconcile,
  remainingToday,
  toTarget,
} from '../../src/core/job';
import { clampCap, DEFAULT_CAPS, MAX_CAPS } from '../../src/core/settings';
import { localDay } from '../../src/core/time';
import { received } from './factories';

const NOW = new Date(2026, 11, 17, 12, 0).getTime();
const targets = [received({ id: '1' }), received({ id: '2' }), received({ id: '3' })].map(toTarget);
const job = (over = {}) =>
  createJob({
    id: 'j1',
    action: 'accept',
    dir: 'received',
    tabId: 7,
    dryRun: false,
    targets,
    now: NOW,
    random: () => 0,
    ...over,
  });

describe('createJob', () => {
  it('freezes targets, drops duplicates and starts running', () => {
    const j = job({ targets: [...targets, targets[0]!] });
    expect(j.targets.map((t) => t.id)).toEqual(['1', '2', '3']);
    expect(j.state).toBe('running');
    expect(j.nextBreakAfter).toBe(25);
  });

  it('finishes immediately when there is nothing to do', () => {
    expect(job({ targets: [] }).state).toBe('finished');
  });
});

describe('reconcile', () => {
  it('counts targets that are no longer pending as done and clears inFlight', () => {
    const j = { ...job(), done: ['1'], inFlight: '2' };
    const r = reconcile(j, new Set(['3']));
    expect(r.done).toEqual(['1', '2']);
    expect(r.inFlight).toBeNull();
    expect(pending(r).map((t) => t.id)).toEqual(['3']);
  });

  it('never re-adds settled ids', () => {
    const j = { ...job(), failed: ['1'] };
    expect(reconcile(j, new Set()).done).toEqual(['2', '3']);
  });
});

describe('daily usage', () => {
  it('rolls over at local midnight', () => {
    const lateNight = new Date(2026, 11, 17, 23, 59).getTime();
    const nextMorning = new Date(2026, 11, 18, 0, 1).getTime();
    const used = { ...emptyUsage(lateNight), counts: { acceptIgnore: 300, withdraw: 5 } };
    expect(currentUsage(used, lateNight)).toBe(used);
    expect(currentUsage(used, nextMorning).counts).toEqual({ acceptIgnore: 0, withdraw: 0 });
    expect(localDay(nextMorning)).toBe('2026-12-18');
  });

  it('shares one cap between accept and ignore', () => {
    const used = { ...emptyUsage(NOW), counts: { acceptIgnore: 290, withdraw: 0 } };
    expect(remainingToday(used, 'accept', DEFAULT_CAPS)).toBe(10);
    expect(remainingToday(used, 'ignore', DEFAULT_CAPS)).toBe(10);
    expect(remainingToday(used, 'withdraw', DEFAULT_CAPS)).toBe(100);
  });

  it('clamps caps to the allowed range', () => {
    expect(clampCap('withdraw', 5000)).toBe(MAX_CAPS.withdraw);
    expect(clampCap('acceptIgnore', 0)).toBe(1);
    expect(clampCap('acceptIgnore', Number.NaN)).toBe(DEFAULT_CAPS.acceptIgnore);
  });
});

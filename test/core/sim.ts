import type { Job, JobTarget, Usage } from '../../src/core/job';
import type { HistoryEntry, RunnerDeps } from '../../src/core/runner';
import { DEFAULT_CAPS } from '../../src/core/settings';

/**
 * A simulated LinkedIn plus in-memory storage and a fake clock. `respond`
 * decides the HTTP status for each request; by default everything succeeds.
 */
export function createSim(opts: {
  start?: number;
  pendingIds: string[];
  respond?: (target: JobTarget, call: number) => number;
}) {
  let clock = opts.start ?? new Date(2026, 11, 17, 9, 0).getTime();
  const pendingOnServer = new Set(opts.pendingIds);
  const calls: string[] = [];
  const sleeps: number[] = [];
  const saved: Job[] = [];
  const history: HistoryEntry[] = [];
  let usage: Usage | null = null;
  let cooldownUntil = 0;
  let page: 'ok' | 'wrong-page' | 'tab-hidden' = 'ok';
  let failNextSave = false;

  const deps: RunnerDeps = {
    now: () => clock,
    random: () => 0.5,
    sleepUntil: async (until) => {
      sleeps.push(until - clock);
      clock = Math.max(clock, until);
    },
    act: async (target) => {
      calls.push(target.id);
      const status = opts.respond?.(target, calls.length) ?? 200;
      if (status >= 200 && status < 300) pendingOnServer.delete(target.id);
      return status;
    },
    listPendingIds: async () => new Set(pendingOnServer),
    checkContext: () => page,
    caps: () => DEFAULT_CAPS,
    store: {
      saveJob: async (job) => {
        if (failNextSave && job.inFlight === null) {
          failNextSave = false;
          throw new Error('tab closed');
        }
        saved.push(structuredClone(job));
      },
      loadUsage: async () => usage,
      saveUsage: async (u) => {
        usage = u;
      },
      getCooldownUntil: async () => cooldownUntil,
      setCooldownUntil: async (t) => {
        cooldownUntil = t;
      },
      appendHistory: async (e) => {
        history.push(e);
      },
    },
  };

  return {
    deps,
    calls,
    sleeps,
    saved,
    history,
    pendingOnServer,
    get clock() {
      return clock;
    },
    set clock(t: number) {
      clock = t;
    },
    get usage() {
      return usage;
    },
    set usage(u: Usage | null) {
      usage = u;
    },
    get cooldownUntil() {
      return cooldownUntil;
    },
    setPage(p: 'ok' | 'wrong-page' | 'tab-hidden') {
      page = p;
    },
    crashOnNextSettle() {
      failNextSave = true;
    },
    lastSaved: () => saved.at(-1)!,
  };
}

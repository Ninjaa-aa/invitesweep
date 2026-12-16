import { classify, type Outcome } from './classify';
import {
  currentUsage,
  pending,
  processedCount,
  reconcile,
  remainingToday,
  type Job,
  type JobTarget,
  type StopReason,
  type Usage,
} from './job';
import { PACING, bucketOf, type CapBucket } from './settings';
import { randomBetween } from './time';

/** One line in the local action history. */
export interface HistoryEntry {
  at: number;
  jobId: string;
  action: Job['action'];
  id: string;
  name: string;
  result: Outcome['type'] | 'dry-run';
}

/** Everything the runner touches is injected, so tests can fake time and LinkedIn. */
export interface RunnerDeps {
  now(): number;
  random(): number;
  /** Resolves at `until` (wall clock) or as soon as `interrupted()` is true. */
  sleepUntil(until: number, interrupted: () => boolean): Promise<void>;
  /** Performs one action on LinkedIn and returns the HTTP status (0 = no answer). */
  act(target: JobTarget, job: Job): Promise<number>;
  /** Ids LinkedIn still lists as pending for this job's direction. */
  listPendingIds(job: Job): Promise<Set<string>>;
  /** Pauses the job when the tab left the invitations pages, or is hidden while clicking. */
  checkContext(job: Job): 'ok' | 'wrong-page' | 'tab-hidden';
  caps(): Record<CapBucket, number>;
  store: {
    saveJob(job: Job): Promise<void>;
    loadUsage(): Promise<Usage | null>;
    saveUsage(usage: Usage): Promise<void>;
    getCooldownUntil(): Promise<number>;
    setCooldownUntil(until: number): Promise<void>;
    appendHistory(entry: HistoryEntry): Promise<void>;
  };
  /** Progress for the UI. */
  onUpdate?(job: Job, phase: RunnerPhase): void;
}

export type RunnerPhase =
  | { type: 'waiting'; until: number; isBreak: boolean }
  | { type: 'acting'; target: JobTarget }
  | { type: 'backoff'; until: number; attempt: number }
  | { type: 'ended' };

type Control = 'run' | 'pause' | 'stop';

const MAX_TRANSIENT_RETRIES = PACING.transientBackoffMs.length;
const MAX_REJECTED_STREAK = 5;
const MAX_GONE_STREAK = 5;

/**
 * Runs one job, one action at a time, at a human pace. It saves the job before
 * and after every request, so it can be resumed from storage at any point.
 */
export class JobRunner {
  private control: Control = 'run';

  constructor(private readonly deps: RunnerDeps) {}

  pause(): void {
    this.control = 'pause';
  }

  stop(): void {
    this.control = 'stop';
  }

  /** Read through a method so TypeScript does not narrow it inside run(). */
  private requested(): Control {
    return this.control;
  }

  private interrupted = () => this.requested() !== 'run';

  async run(initial: Job, { resume = false } = {}): Promise<Job> {
    const d = this.deps;
    this.control = 'run';
    let job: Job = { ...initial, state: 'running', stopReason: null };

    const end = async (state: Job['state'], reason: StopReason | null) => {
      job = { ...job, state, stopReason: reason, inFlight: null };
      await d.store.saveJob(job);
      d.onUpdate?.(job, { type: 'ended' });
      return job;
    };

    if ((await d.store.getCooldownUntil()) > d.now()) return end('stopped', 'cooldown');

    if (resume || job.inFlight !== null || processedCount(job) > 0) {
      job = reconcile(job, await d.listPendingIds(job));
      await d.store.saveJob(job);
    }

    let forbiddenRetried = false;

    while (true) {
      if (this.requested() === 'stop') return end('stopped', 'user');
      if (this.requested() === 'pause') return end('paused', 'user');

      const target = pending(job)[0];
      if (!target) return end('finished', null);
      const context = d.checkContext(job);
      if (context !== 'ok') return end('paused', context);

      let usage = currentUsage(await d.store.loadUsage(), d.now());
      if (!job.dryRun && remainingToday(usage, job.action, d.caps()) === 0) {
        return end('stopped', 'daily-cap');
      }

      if (!job.dryRun && job.nextDueAt > d.now()) {
        const isBreak = job.actionsSinceBreak === 0 && processedCount(job) > 0;
        d.onUpdate?.(job, { type: 'waiting', until: job.nextDueAt, isBreak });
        await d.sleepUntil(job.nextDueAt, this.interrupted);
        continue; // re-check controls, context and caps after every wait
      }

      job = { ...job, inFlight: target.id };
      await d.store.saveJob(job);
      d.onUpdate?.(job, { type: 'acting', target });

      const status = job.dryRun ? 200 : await d.act(target, job);
      const outcome = classify(status);

      if (outcome.type === 'forbidden' && !forbiddenRetried) {
        forbiddenRetried = true; // the client reads a fresh CSRF token on every call
        job = { ...job, inFlight: null };
        continue;
      }
      forbiddenRetried = false;

      const record = (result: HistoryEntry['result']) =>
        d.store.appendHistory({
          at: d.now(),
          jobId: job.id,
          action: job.action,
          id: target.id,
          name: target.name,
          result,
        });

      switch (outcome.type) {
        case 'done':
          job = {
            ...job,
            done: [...job.done, target.id],
            goneStreak: 0,
            rejectedStreak: 0,
            transientRetries: 0,
          };
          if (!job.dryRun) {
            const bucket = bucketOf(job.action);
            usage = { ...usage, counts: { ...usage.counts, [bucket]: usage.counts[bucket] + 1 } };
            await d.store.saveUsage(usage);
          }
          await record(job.dryRun ? 'dry-run' : 'done');
          break;
        case 'gone':
          job = {
            ...job,
            gone: [...job.gone, target.id],
            goneStreak: job.goneStreak + 1,
            rejectedStreak: 0,
            transientRetries: 0,
          };
          await record('gone');
          if (job.goneStreak >= MAX_GONE_STREAK) return end('stopped', 'linkedin-changed');
          break;
        case 'signed-out':
          return end('stopped', 'signed-out');
        case 'forbidden':
          return end('stopped', 'auth');
        case 'rate-limited':
          await d.store.setCooldownUntil(d.now() + PACING.cooldownMs);
          await record('rate-limited');
          return end('stopped', 'rate-limited');
        case 'transient': {
          if (job.transientRetries >= MAX_TRANSIENT_RETRIES) return end('stopped', 'transient');
          const wait = PACING.transientBackoffMs[job.transientRetries]!;
          job = { ...job, inFlight: null, transientRetries: job.transientRetries + 1 };
          await d.store.saveJob(job);
          const until = d.now() + wait;
          d.onUpdate?.(job, { type: 'backoff', until, attempt: job.transientRetries });
          await d.sleepUntil(until, this.interrupted);
          continue; // same item again: the only retry the runner ever makes
        }
        case 'rejected':
          job = {
            ...job,
            failed: [...job.failed, target.id],
            rejectedStreak: job.rejectedStreak + 1,
            goneStreak: 0,
            transientRetries: 0,
          };
          await record('rejected');
          if (job.rejectedStreak >= MAX_REJECTED_STREAK) return end('stopped', 'failing');
          break;
      }

      if (processedCount(job) > job.targets.length) {
        throw new Error('Invariant broken: processed more people than the preview showed.');
      }

      job = { ...job, inFlight: null, ...this.schedule(job) };
      await d.store.saveJob(job);
    }
  }

  /** Picks when the next action is due: a short random gap, or a longer break. */
  private schedule(job: Job): Pick<Job, 'nextDueAt' | 'actionsSinceBreak' | 'nextBreakAfter'> {
    const { now, random } = this.deps;
    const count = job.actionsSinceBreak + 1;
    if (count >= job.nextBreakAfter) {
      return {
        nextDueAt: now() + randomBetween(PACING.breakMs, random),
        actionsSinceBreak: 0,
        nextBreakAfter: randomBetween(PACING.breakEvery, random),
      };
    }
    return {
      nextDueAt: now() + randomBetween(PACING.gapMs, random),
      actionsSinceBreak: count,
      nextBreakAfter: job.nextBreakAfter,
    };
  }
}

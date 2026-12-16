import { PACING, bucketOf, type CapBucket } from './settings';
import { localDay, randomBetween } from './time';
import type { ActionKind, ActionableInvitation, Direction, Invitation } from './types';

/** The part of an invitation the runner needs, frozen when the user confirms. */
export interface JobTarget {
  id: string;
  entityUrn: string;
  sharedSecret: string;
  memberUrn: string;
  profileSlug: string;
  name: string;
}

export type JobState = 'running' | 'paused' | 'stopped' | 'finished';

export type StopReason =
  | 'user'
  | 'daily-cap'
  | 'rate-limited'
  | 'signed-out'
  | 'auth'
  | 'failing'
  | 'transient'
  | 'linkedin-changed'
  | 'wrong-page'
  | 'tab-hidden'
  | 'interrupted'
  | 'cooldown';

export interface Job {
  id: string;
  action: ActionKind;
  dir: Direction;
  /** Tab the job runs in; the side panel binds to this tab. */
  tabId: number;
  dryRun: boolean;
  /** Exactly the people the user saw in the preview. Never re-filtered. */
  targets: JobTarget[];
  done: string[];
  gone: string[];
  failed: string[];
  /** Set before a request is sent and cleared after its outcome is saved. */
  inFlight: string | null;
  state: JobState;
  stopReason: StopReason | null;
  createdAt: number;
  /** Wall-clock time the next action is due; survives throttling and reloads. */
  nextDueAt: number;
  actionsSinceBreak: number;
  nextBreakAfter: number;
  transientRetries: number;
  /** Consecutive 'gone' answers; many in a row means the endpoint moved. */
  goneStreak: number;
  rejectedStreak: number;
}

/** Actions per bucket per local day, shared by every job. */
export interface Usage {
  day: string;
  counts: Record<CapBucket, number>;
}

export function emptyUsage(now: number): Usage {
  return { day: localDay(now), counts: { acceptIgnore: 0, withdraw: 0 } };
}

/** Rolls the usage counter over at local midnight. */
export function currentUsage(usage: Usage | null, now: number): Usage {
  return usage && usage.day === localDay(now) ? usage : emptyUsage(now);
}

export function remainingToday(
  usage: Usage,
  action: ActionKind,
  caps: Record<CapBucket, number>,
): number {
  const bucket = bucketOf(action);
  return Math.max(0, caps[bucket] - usage.counts[bucket]);
}

export function toTarget(inv: ActionableInvitation): JobTarget {
  return {
    id: inv.id,
    entityUrn: inv.entityUrn,
    sharedSecret: inv.sharedSecret,
    memberUrn: inv.memberUrn,
    profileSlug: inv.profileSlug,
    name: inv.name,
  };
}

export interface NewJob {
  id: string;
  action: ActionKind;
  dir: Direction;
  tabId: number;
  dryRun: boolean;
  targets: JobTarget[];
  now: number;
  random?: () => number;
}

export function createJob({ random = Math.random, ...p }: NewJob): Job {
  const ids = new Set<string>();
  const targets = p.targets.filter((t) => !ids.has(t.id) && ids.add(t.id));
  return {
    id: p.id,
    action: p.action,
    dir: p.dir,
    tabId: p.tabId,
    dryRun: p.dryRun,
    targets,
    done: [],
    gone: [],
    failed: [],
    inFlight: null,
    state: targets.length ? 'running' : 'finished',
    stopReason: null,
    createdAt: p.now,
    nextDueAt: p.now,
    actionsSinceBreak: 0,
    nextBreakAfter: randomBetween(PACING.breakEvery, random),
    transientRetries: 0,
    goneStreak: 0,
    rejectedStreak: 0,
  };
}

/** Ids already settled one way or another. */
export function settledIds(job: Job): Set<string> {
  return new Set([...job.done, ...job.gone, ...job.failed]);
}

/** Targets still to do, in preview order. */
export function pending(job: Job): JobTarget[] {
  const settled = settledIds(job);
  return job.targets.filter((t) => !settled.has(t.id));
}

export function processedCount(job: Job): number {
  return job.done.length + job.gone.length + job.failed.length;
}

/**
 * After a reload or crash: anything in the frozen list that LinkedIn no longer
 * lists as pending was handled (possibly by the request that was in flight),
 * so it counts as done. This is what prevents acting twice on one person.
 */
export function reconcile(job: Job, stillPendingIds: ReadonlySet<string>): Job {
  const settled = settledIds(job);
  const resolved = job.targets
    .filter((t) => !settled.has(t.id) && !stillPendingIds.has(t.id))
    .map((t) => t.id);
  return { ...job, done: [...job.done, ...resolved], inFlight: null };
}

/**
 * A job marked running whose runner is gone (tab reloaded or closed, Chrome
 * quit) becomes paused and resumable. With a tab id, only that tab's job is
 * affected. Returns null when nothing changes.
 */
export function interrupt(job: Job | null, tabId?: number | null): Job | null {
  if (job?.state !== 'running') return null;
  if (tabId !== undefined && job.tabId !== tabId) return null;
  return { ...job, state: 'paused', stopReason: 'interrupted', inFlight: null };
}

/**
 * The hard block from GOAL §8.1: only person-to-person connection
 * invitations ever become job targets, whatever the UI filter says.
 */
export function targetsFrom(invitations: readonly Invitation[]): JobTarget[] {
  return invitations.map((inv) => {
    if (inv.kind !== 'connection') {
      throw new Error(`Refusing to act on a ${inv.kind} invitation (${inv.id}).`);
    }
    return toTarget(inv);
  });
}

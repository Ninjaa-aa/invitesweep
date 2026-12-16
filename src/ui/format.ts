import type { Job, StopReason } from '../core/job';
import { PACING } from '../core/settings';
import type { ActionKind } from '../core/types';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** "3 days ago", "2 months ago"; null dates read "date unknown". */
export function timeAgo(at: number | null, now: number): string {
  if (at === null) return 'date unknown';
  const diff = Math.max(0, now - at);
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  if (diff < HOUR) return plural(Math.max(1, Math.round(diff / MIN)), 'minute');
  if (diff < DAY) return plural(Math.round(diff / HOUR), 'hour');
  if (diff < 30 * DAY) return plural(Math.round(diff / DAY), 'day');
  if (diff < 365 * DAY) return plural(Math.round(diff / (30 * DAY)), 'month');
  return plural(Math.round(diff / (365 * DAY)), 'year');
}

/** "45 s", "12 min", "2 h 5 min". */
export function duration(ms: number): string {
  if (ms < MIN) return `${Math.max(1, Math.round(ms / 1000))} s`;
  if (ms < HOUR) return `${Math.round(ms / MIN)} min`;
  const h = Math.floor(ms / HOUR);
  const m = Math.round((ms % HOUR) / MIN);
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Rough time left for `count` actions at the runner's average pace. */
export function estimate(count: number): number {
  const gap = (PACING.gapMs[0] + PACING.gapMs[1]) / 2;
  const breakEvery = (PACING.breakEvery[0] + PACING.breakEvery[1]) / 2;
  const breakMs = (PACING.breakMs[0] + PACING.breakMs[1]) / 2;
  return count * gap + Math.floor(count / breakEvery) * breakMs;
}

export const ACTION_LABEL: Record<ActionKind, { verb: string; past: string; ing: string }> = {
  accept: { verb: 'Accept', past: 'accepted', ing: 'Accepting' },
  ignore: { verb: 'Ignore', past: 'ignored', ing: 'Ignoring' },
  withdraw: { verb: 'Withdraw', past: 'withdrawn', ing: 'Withdrawing' },
};

/** Plain-language explanation for every way a job can end. */
export function stopMessage(reason: StopReason | null, job?: Pick<Job, 'action'>): string {
  switch (reason) {
    case null:
      return '';
    case 'user':
      return 'Stopped by you.';
    case 'daily-cap':
      return `Today's limit for ${job?.action === 'withdraw' ? 'withdrawals' : 'accepting and ignoring'} is used up. Resume tomorrow, or raise the limit in Settings.`;
    case 'rate-limited':
      return 'LinkedIn asked to slow down. InviteSweep stopped and will not run for 24 hours, to protect your account.';
    case 'cooldown':
      return 'InviteSweep is cooling down after LinkedIn asked it to slow down. Try again later.';
    case 'signed-out':
      return 'You seem to be signed out of LinkedIn. Sign in, then press Resume.';
    case 'auth':
      return 'LinkedIn refused the request twice. Reload the page, then press Resume.';
    case 'failing':
      return 'LinkedIn refused five in a row, so InviteSweep stopped. You may have reached the 30,000 connection limit.';
    case 'transient':
      return 'LinkedIn or your connection kept failing. Check your network, then press Resume.';
    case 'linkedin-changed':
      return 'LinkedIn changed something InviteSweep relies on. Please open an issue and paste the diagnostics below.';
    case 'wrong-page':
      return 'Paused because the tab left Manage invitations. Go back to it, then press Resume.';
    case 'tab-hidden':
      return 'Paused because the LinkedIn tab is in the background. Switch to it, then press Resume.';
    case 'interrupted':
      return 'The page was reloaded or closed during a run.';
  }
}

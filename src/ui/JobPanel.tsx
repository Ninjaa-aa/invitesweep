import { useState } from 'react';
import { pending, processedCount, type Job } from '../core/job';
import type { Diagnostics } from '../core/diagnostics';
import type { CommandReply } from '../messaging/protocol';
import * as store from '../storage/store';
import { sendToTab } from './api';
import { ACTION_LABEL, duration, estimate, stopMessage } from './format';

export function JobPanel(props: {
  job: Job;
  phase: store.StoredPhase | null;
  activeTabId: number | null;
  cooldownUntil: number;
  diagnostics: Diagnostics | null;
  now: number;
}) {
  const { job, now } = props;
  const [error, setError] = useState<string | null>(null);
  const label = ACTION_LABEL[job.action];
  const total = job.targets.length;
  const processed = processedCount(job);
  const left = pending(job).length;
  const phase = props.phase?.jobId === job.id ? props.phase.phase : null;
  const running = job.state === 'running';
  const cooling = props.cooldownUntil > now;

  /** Commands go to the job's tab; Resume falls back to the active tab. */
  const command = async (type: 'pause' | 'stop' | 'resume') => {
    setError(null);
    let reply = await sendToTab<CommandReply>(job.tabId, { type });
    if (!reply && type === 'resume' && props.activeTabId !== null) {
      reply = await sendToTab<CommandReply>(props.activeTabId, { type });
    }
    if (!reply && type === 'stop') {
      await store.set('job', { ...job, state: 'stopped', stopReason: 'user', inFlight: null });
      return;
    }
    if (!reply) setError('Open Manage invitations on LinkedIn in this tab, then try again.');
    else if (!reply.ok) setError(reply.error);
  };

  const status = running
    ? phase?.type === 'waiting'
      ? phase.isBreak
        ? `Short break, ${duration(Math.max(0, phase.until - now))} left`
        : `Next in ${duration(Math.max(0, phase.until - now))}`
      : phase?.type === 'backoff'
        ? `LinkedIn did not answer. Trying again in ${duration(Math.max(0, phase.until - now))}`
        : `${label.ing}…`
    : job.state === 'finished'
      ? `Finished. ${job.done.length} ${label.past}.`
      : job.state === 'paused'
        ? 'Paused.'
        : 'Stopped.';

  return (
    <section className="card" aria-live="polite">
      <strong>
        {job.dryRun ? 'Dry run: ' : ''}
        {label.verb} {total}
      </strong>
      <div
        className="progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={processed}
      >
        <span style={{ width: `${total ? (processed / total) * 100 : 100}%` }} />
      </div>
      <div className="stats">
        <span>{job.done.length} done</span>
        {job.gone.length > 0 && <span>{job.gone.length} already gone</span>}
        {job.failed.length > 0 && <span>{job.failed.length} refused</span>}
        <span>{left} left</span>
        {running && left > 0 && <span>about {duration(estimate(left))}</span>}
      </div>
      <p>{status}</p>
      {job.stopReason && <p className="muted">{stopMessage(job.stopReason, job)}</p>}
      {running && (
        <p className="muted">
          Keep the LinkedIn tab open. It runs slower while the tab is in the background.
        </p>
      )}
      {cooling && !running && (
        <p className="notice bad">
          Cooling down until {new Date(props.cooldownUntil).toLocaleString()}.
        </p>
      )}
      {job.stopReason === 'linkedin-changed' && props.diagnostics && (
        <pre className="diagnostics">{JSON.stringify(props.diagnostics, null, 2)}</pre>
      )}
      {error && <p className="error">{error}</p>}
      <div className="job-controls">
        {running && (
          <button type="button" className="secondary" onClick={() => command('pause')}>
            Pause
          </button>
        )}
        {!running && job.state !== 'finished' && left > 0 && (
          <button
            type="button"
            className="primary"
            disabled={cooling}
            onClick={() => command('resume')}
          >
            Resume ({left} left)
          </button>
        )}
        {job.state !== 'finished' && job.state !== 'stopped' && (
          <button type="button" className="secondary" onClick={() => command('stop')}>
            Stop
          </button>
        )}
        {!running && (
          <button type="button" className="link" onClick={() => store.set('job', null)}>
            Dismiss
          </button>
        )}
      </div>
    </section>
  );
}

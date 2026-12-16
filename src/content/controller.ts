import { browser } from 'wxt/browser';
import type { Diagnostics } from '../core/diagnostics';
import { createJob, targetsFrom, type Job, type StopReason } from '../core/job';
import { HEARTBEAT_MS } from '../core/lease';
import { invitationTab } from '../core/pages';
import { JobRunner, type RunnerDeps } from '../core/runner';
import { PACING } from '../core/settings';
import type { Direction, Invitation } from '../core/types';
import { csrfFromCookie, VoyagerClient } from '../linkedin/client';
import { HttpError, LinkedInChangedError } from '../linkedin/errors';
import { Withdrawer } from '../linkedin/withdraw';
import { clickWithdraw } from '../linkedin/withdraw-dom';
import type {
  CommandReply,
  LeaseReply,
  ListReply,
  PanelRequest,
  PingReply,
  WhoAmIReply,
} from '../messaging/protocol';
import * as store from '../storage/store';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Waits until a wall-clock time. Background tabs throttle timers (to once a
 * minute after five minutes hidden), so we re-check the clock instead of
 * trusting a single long timeout.
 */
async function sleepUntil(until: number, interrupted: () => boolean) {
  while (Date.now() < until && !interrupted()) {
    await sleep(Math.min(until - Date.now(), 1000));
  }
}

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Extension plumbing the controller needs; injectable for tests. */
export interface ControllerEnv {
  whoAmI(): Promise<number | null>;
  lease(type: 'lease/acquire' | 'lease/release', jobId: string): Promise<boolean>;
  version(): string;
}

export const browserEnv: ControllerEnv = {
  async whoAmI() {
    try {
      const reply = (await browser.runtime.sendMessage({ type: 'tab/whoami' })) as WhoAmIReply;
      return reply?.tabId ?? null;
    } catch {
      return null;
    }
  },
  async lease(type, jobId) {
    try {
      const reply = (await browser.runtime.sendMessage({ type, jobId })) as LeaseReply;
      return reply?.granted === true;
    } catch {
      return false;
    }
  },
  version: () => browser.runtime.getManifest().version,
};

/** Runs inside the LinkedIn tab, in the content script's isolated world. */
export class Controller {
  constructor(private readonly env: ControllerEnv = browserEnv) {}

  private readonly client = new VoyagerClient({
    fetch: (path, init) => fetch(path, init),
    csrf: () => csrfFromCookie(document.cookie),
    sleep,
    random: Math.random,
  });

  private readonly withdrawer = new Withdrawer({
    post: (path, body) => this.client.post(path, body),
    click: (t) => clickWithdraw({ doc: document, sleep, now: Date.now }, t.profileSlug),
    canClick: () => !document.hidden && invitationTab(location.pathname) === 'sent',
    listSentIds: async () => new Set((await this.client.listSent()).map((i) => i.id)),
    getMethod: () => store.get('withdrawMethod'),
    setMethod: async (v) => {
      this.clickMode = v?.method === 'click';
      await store.set('withdrawMethod', v);
    },
  });

  /** Latest lists the panel saw; a job may only target ids from these. */
  private readonly lists = new Map<Direction, Invitation[]>();
  private runner: JobRunner | null = null;
  private clickMode = false;
  private tabId: number | null = null;

  /** Restores state after a reload. Call `listen()` afterwards to accept panel messages. */
  async init(): Promise<void> {
    this.tabId = await this.env.whoAmI();
    this.clickMode = (await store.get('withdrawMethod'))?.method === 'click';

    // A job left "running" by a closed or reloaded tab is not running any more.
    const job = await store.get('job');
    if (job && job.state === 'running' && job.tabId === this.tabId) {
      await store.set('job', { ...job, state: 'paused', stopReason: 'interrupted' });
    }
  }

  /** Accepts messages from the side panel. */
  listen(): void {
    browser.runtime.onMessage.addListener((message: PanelRequest, _sender, sendResponse) => {
      // Lease and whoami messages are for the background worker.
      if (!message || typeof message.type !== 'string' || message.type.includes('/')) return false;
      void this.handle(message).then(sendResponse);
      return true; // keeps the channel open for the async reply
    });
  }

  async handle(message: PanelRequest): Promise<PingReply | ListReply | CommandReply> {
    switch (message.type) {
      case 'ping':
        return {
          ok: true,
          version: this.env.version(),
          tab: invitationTab(location.pathname),
          running: this.runner !== null,
        };
      case 'list':
        return this.list(message.dir);
      case 'start':
        return this.start(message);
      case 'resume':
        return this.resume();
      case 'pause':
        this.runner?.pause();
        return { ok: true };
      case 'stop':
        return this.stop();
    }
  }

  private async list(dir: Direction): Promise<ListReply> {
    if ((await store.get('cooldownUntil')) > Date.now())
      return { ok: false, error: 'rate-limited' };
    try {
      const items =
        dir === 'received' ? await this.client.listReceived() : await this.client.listSent();
      this.lists.set(dir, items);
      return { ok: true, items };
    } catch (error) {
      return this.listFailure(error);
    }
  }

  private async listFailure(error: unknown): Promise<ListReply> {
    if (error instanceof LinkedInChangedError) {
      const diagnostics = this.diagnostics(error.diagnostics);
      await store.set('lastDiagnostics', diagnostics);
      return { ok: false, error: 'linkedin-changed', diagnostics };
    }
    if (error instanceof HttpError) {
      if (error.status === 401) return { ok: false, error: 'signed-out' };
      if (error.status === 429 || error.status === 999) {
        await store.set('cooldownUntil', Date.now() + PACING.cooldownMs);
        return { ok: false, error: 'rate-limited' };
      }
    }
    return { ok: false, error: 'http' };
  }

  private diagnostics(d: Omit<Diagnostics, 'extensionVersion' | 'userAgent'>): Diagnostics {
    return {
      extensionVersion: this.env.version(),
      userAgent: navigator.userAgent,
      ...d,
    };
  }

  private async start(message: Extract<PanelRequest, { type: 'start' }>): Promise<CommandReply> {
    if (this.runner) return { ok: false, error: 'A job is already running in this tab.' };
    if (this.tabId === null) return { ok: false, error: 'Could not identify this tab.' };
    const list = this.lists.get(message.dir);
    if (!list) return { ok: false, error: 'Load the list first.' };

    const byId = new Map(list.map((i) => [i.id, i]));
    const chosen = message.ids.map((id) => byId.get(id));
    if (chosen.some((i) => i === undefined)) {
      return { ok: false, error: 'The list changed. Refresh and check the preview again.' };
    }

    let targets;
    try {
      targets = targetsFrom(chosen as Invitation[]);
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }

    const job = createJob({
      id: newId(),
      action: message.action,
      dir: message.dir,
      tabId: this.tabId,
      dryRun: message.dryRun,
      targets,
      now: Date.now(),
    });
    await store.set('job', job);
    return this.launch(job, false);
  }

  private async resume(): Promise<CommandReply> {
    if (this.runner) return { ok: true };
    const job = await store.get('job');
    if (!job || job.state === 'finished') return { ok: false, error: 'Nothing to resume.' };
    if (this.tabId === null) return { ok: false, error: 'Could not identify this tab.' };
    return this.launch({ ...job, tabId: this.tabId }, true);
  }

  private async stop(): Promise<CommandReply> {
    if (this.runner) {
      this.runner.stop();
      return { ok: true };
    }
    const job = await store.get('job');
    if (job && job.state !== 'finished') {
      await store.set('job', { ...job, state: 'stopped', stopReason: 'user', inFlight: null });
    }
    return { ok: true };
  }

  private async launch(job: Job, resume: boolean): Promise<CommandReply> {
    if (!(await this.env.lease('lease/acquire', job.id))) {
      return { ok: false, error: 'Another LinkedIn tab is already running a job.' };
    }

    const runner = new JobRunner(this.runnerDeps());
    this.runner = runner;
    const heartbeat = setInterval(() => {
      void this.env.lease('lease/acquire', job.id).then((granted) => granted || runner.pause());
    }, HEARTBEAT_MS);

    void runner
      .run(job, { resume })
      .catch((error: unknown) => this.endWithError(job.id, error))
      .finally(() => {
        clearInterval(heartbeat);
        this.runner = null;
        void this.env.lease('lease/release', job.id);
      });

    return { ok: true };
  }

  /** Errors thrown while reconciling (listing) end the job with a clear reason. */
  private async endWithError(jobId: string, error: unknown): Promise<void> {
    let reason: StopReason = 'transient';
    if (error instanceof LinkedInChangedError) {
      reason = 'linkedin-changed';
      await store.set('lastDiagnostics', this.diagnostics(error.diagnostics));
    } else if (error instanceof HttpError) {
      if (error.status === 401) reason = 'signed-out';
      if (error.status === 429 || error.status === 999) {
        reason = 'rate-limited';
        await store.set('cooldownUntil', Date.now() + PACING.cooldownMs);
      }
    }
    const job = await store.get('job');
    if (job?.id === jobId) await store.set('job', { ...job, state: 'stopped', stopReason: reason });
  }

  private runnerDeps(): RunnerDeps {
    return {
      now: Date.now,
      random: Math.random,
      sleepUntil,
      act: (target, job) =>
        job.action === 'withdraw'
          ? this.withdrawer.withdraw(target)
          : this.client.respond(job.action, target),
      listPendingIds: async (job) => {
        const items =
          job.dir === 'received' ? await this.client.listReceived() : await this.client.listSent();
        return new Set(items.map((i) => i.id));
      },
      checkContext: (job) => {
        if (invitationTab(location.pathname) !== job.dir) return 'wrong-page';
        if (job.action === 'withdraw' && this.clickMode && document.hidden) return 'tab-hidden';
        return 'ok';
      },
      caps: () => this.caps,
      store: {
        saveJob: (job) => store.set('job', job),
        loadUsage: () => store.get('usage'),
        saveUsage: (u) => store.set('usage', u),
        getCooldownUntil: () => store.get('cooldownUntil'),
        setCooldownUntil: (t) => store.set('cooldownUntil', t),
        appendHistory: store.appendHistory,
      },
      onUpdate: (job, phase) => {
        void store.set('phase', { jobId: job.id, phase, at: Date.now() });
      },
    };
  }

  private caps = store.DEFAULT_SETTINGS.dailyCaps;

  /** Settings can change while a job runs; caps are re-read regularly. */
  async refreshSettings(): Promise<void> {
    this.caps = (await store.getSettings()).dailyCaps;
  }
}

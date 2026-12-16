// @vitest-environment jsdom
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createJob, toTarget } from '../../src/core/job';
import { Controller, type ControllerEnv } from '../../src/content/controller';
import type {
  CommandReply,
  ListReply,
  PanelRequest,
  PingReply,
} from '../../src/messaging/protocol';
import * as store from '../../src/storage/store';
import { received } from '../core/factories';
import { person, receivedPage } from '../fixtures/voyager';

const TAB_ID = 7;

const env: ControllerEnv = {
  whoAmI: async () => TAB_ID,
  lease: async () => true,
  version: () => '0.0.0-test',
};

let controller: Controller;
async function start() {
  controller = new Controller(env);
  await controller.refreshSettings();
  await controller.init();
  return controller;
}
const send = async <T>(message: PanelRequest) => (await controller.handle(message)) as T;

beforeEach(() => {
  fakeBrowser.reset();
  window.history.replaceState({}, '', '/mynetwork/invitation-manager/received/');
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify(
            receivedPage([person(1, { headline: 'HR' })], [{ id: 2, company: 'Example Co' }]),
          ),
          { status: 200 },
        ),
    ),
  );
});

afterEach(() => vi.unstubAllGlobals());

describe('Controller', () => {
  it('marks a job left running by a reloaded tab as interrupted', async () => {
    const job = createJob({
      id: 'old',
      action: 'accept',
      dir: 'received',
      tabId: TAB_ID,
      dryRun: false,
      targets: [toTarget(received({ id: '1' }))],
      now: Date.now(),
    });
    await store.set('job', job);
    await start();
    expect(await store.get('job')).toMatchObject({ state: 'paused', stopReason: 'interrupted' });
  });

  it('answers pings with the current invitations tab', async () => {
    await start();
    const reply = await send<PingReply>({ type: 'ping' });
    expect(reply).toMatchObject({ ok: true, tab: 'received', running: false });
  });

  it('lists received invitations and only starts jobs on ids from that list', async () => {
    await start();
    const list = await send<ListReply>({ type: 'list', dir: 'received' });
    expect(list.ok && list.items.map((i) => i.kind)).toEqual(['connection', 'page']);

    const unknown = await send<CommandReply>({
      type: 'start',
      action: 'accept',
      dir: 'received',
      dryRun: true,
      ids: ['1', '999'],
    });
    expect(unknown).toMatchObject({ ok: false, error: expect.stringContaining('Refresh') });

    const pageInvite = await send<CommandReply>({
      type: 'start',
      action: 'accept',
      dir: 'received',
      dryRun: true,
      ids: ['2'],
    });
    expect(pageInvite).toMatchObject({ ok: false, error: expect.stringContaining('page') });
  });

  it('refuses to list during a cool-down', async () => {
    await store.set('cooldownUntil', Date.now() + 60_000);
    await start();
    expect(await send<ListReply>({ type: 'list', dir: 'sent' })).toEqual({
      ok: false,
      error: 'rate-limited',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('runs a dry-run job to the end without calling LinkedIn for actions', async () => {
    await start();
    await send<ListReply>({ type: 'list', dir: 'received' });
    vi.mocked(fetch).mockClear();
    const reply = await send<CommandReply>({
      type: 'start',
      action: 'accept',
      dir: 'received',
      dryRun: true,
      ids: ['1'],
    });
    expect(reply).toEqual({ ok: true });
    await vi.waitFor(async () => expect((await store.get('job'))?.state).toBe('finished'));
    expect(fetch).not.toHaveBeenCalled();
    expect((await store.get('history')).map((h) => h.result)).toEqual(['dry-run']);
  });

  it('refuses a start without touching the stored job when another tab holds the lease', async () => {
    const other = createJob({
      id: 'other',
      action: 'accept',
      dir: 'received',
      tabId: 99,
      dryRun: false,
      targets: [toTarget(received({ id: '5' }))],
      now: Date.now(),
    });
    await store.set('job', { ...other, state: 'paused', stopReason: 'user' });
    controller = new Controller({ ...env, lease: async () => false });
    await controller.init();
    await send<ListReply>({ type: 'list', dir: 'received' });
    const reply = await send<CommandReply>({
      type: 'start',
      action: 'accept',
      dir: 'received',
      dryRun: true,
      ids: ['1'],
    });
    expect(reply).toEqual({ ok: false, error: 'Another LinkedIn tab is already running a job.' });
    expect((await store.get('job'))?.id).toBe('other');
  });

  it('refuses to list while a job is running in this tab', async () => {
    await start();
    await send<ListReply>({ type: 'list', dir: 'received' });
    await send<CommandReply>({
      type: 'start',
      action: 'accept',
      dir: 'received',
      dryRun: false,
      ids: ['1'],
    });
    expect(await send<ListReply>({ type: 'list', dir: 'received' })).toEqual({
      ok: false,
      error: 'busy',
    });
    await send<CommandReply>({ type: 'stop' });
  });
});

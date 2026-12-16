import { toTarget } from '../../src/core/job';
import { csrfFromCookie, PAGE_SIZE, VoyagerClient } from '../../src/linkedin/client';
import { HttpError } from '../../src/linkedin/errors';
import { received } from '../core/factories';
import { person, receivedPage, sentPage } from '../fixtures/voyager';

type Call = { path: string; init: RequestInit };

function fakeLinkedIn(handler: (path: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const sleeps: number[] = [];
  let token = 'ajax:111';
  const client = new VoyagerClient({
    fetch: async (path, init) => {
      calls.push({ path, init });
      return handler(path, init);
    },
    csrf: () => token,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    random: () => 0.5,
  });
  return {
    client,
    calls,
    sleeps,
    setToken: (t: string) => {
      token = t;
    },
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('csrfFromCookie', () => {
  it('reads JSESSIONID with or without quotes', () => {
    expect(csrfFromCookie('lang=v=2; JSESSIONID="ajax:123"; li_at=x')).toBe('ajax:123');
    expect(csrfFromCookie('JSESSIONID=ajax:9')).toBe('ajax:9');
    expect(csrfFromCookie('lang=en')).toBeNull();
  });
});

describe('VoyagerClient', () => {
  it('pages through received invitations with a human gap between pages', async () => {
    const full = Array.from({ length: PAGE_SIZE }, (_, i) => person(i + 1));
    const { client, calls, sleeps } = fakeLinkedIn((path) =>
      json(receivedPage(path.includes('start=0') ? full : [person(999)])),
    );
    const items = await client.listReceived();
    expect(items).toHaveLength(PAGE_SIZE + 1);
    expect(calls.map((c) => new URL(c.path, 'https://x').searchParams.get('start'))).toEqual([
      '0',
      '50',
    ]);
    expect(sleeps).toEqual([1500]);
    expect(calls[0]!.init).toMatchObject({ method: 'GET', credentials: 'include' });
    expect(calls[0]!.init.headers).toMatchObject({
      'csrf-token': 'ajax:111',
      accept: 'application/vnd.linkedin.normalized+json+2.1',
      'x-restli-protocol-version': '2.0.0',
    });
  });

  it('stops paging when a page brings nothing new', async () => {
    const full = Array.from({ length: PAGE_SIZE }, (_, i) => person(i + 1));
    const { client, calls } = fakeLinkedIn(() => json(sentPage(full)));
    expect(await client.listSent()).toHaveLength(PAGE_SIZE);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.path).toContain('sentInvitationViewsV2?invitationType=CONNECTION');
  });

  it('lists exactly 50 sent invitations when the next page has the empty past-the-end shape', async () => {
    const full = Array.from({ length: PAGE_SIZE }, (_, i) => person(i + 1));
    const { client, calls } = fakeLinkedIn((path) =>
      path.includes('start=0')
        ? json(sentPage(full))
        : json({ data: { elements: [], paging: { start: 50, count: 50, links: [] } } }),
    );
    expect(await client.listSent()).toHaveLength(PAGE_SIZE);
    expect(calls).toHaveLength(2);
  });

  it('throws HttpError with the status when listing fails', async () => {
    // Response() refuses 999, LinkedIn's bot-wall status, so fake the object.
    const botWall = { ok: false, status: 999, json: async () => ({}) } as Response;
    const { client } = fakeLinkedIn(() => botWall);
    await expect(client.listReceived()).rejects.toEqual(new HttpError('invitationViews', 999));
  });

  it('accepts and ignores with the shared secret and a fresh CSRF token each time', async () => {
    const { client, calls, setToken } = fakeLinkedIn(() => new Response(null, { status: 200 }));
    const target = toTarget(received({ id: '42', sharedSecret: 'abc' }));
    expect(await client.respond('accept', target)).toBe(200);
    setToken('ajax:222');
    expect(await client.respond('ignore', target)).toBe(200);

    expect(calls[0]!.path).toBe('/voyager/api/relationships/invitations/42?action=accept');
    expect(calls[1]!.path).toBe('/voyager/api/relationships/invitations/42?action=ignore');
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({
      invitationId: '42',
      invitationSharedSecret: 'abc',
      isGenericInvitation: false,
    });
    expect(calls[0]!.init.headers).toMatchObject({ 'csrf-token': 'ajax:111' });
    expect(calls[1]!.init.headers).toMatchObject({ 'csrf-token': 'ajax:222' });
  });

  it('returns status 0 when the request never gets an answer', async () => {
    const { client } = fakeLinkedIn(() => Promise.reject(new TypeError('offline')));
    expect(await client.respond('accept', toTarget(received()))).toBe(0);
  });
});

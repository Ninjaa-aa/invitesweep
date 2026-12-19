import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { person, receivedPage } from '../test/fixtures/voyager';

// Minimal typing for the one chrome.* call made inside the service worker.
declare const chrome: { tabs: { query(q: { url: string }): Promise<{ id?: number }[]> } };

// Optional: SCREENSHOTS=1 saves synthetic-data screenshots for the README and store listing.
const shoot = (page: Page, name: string) =>
  process.env.SCREENSHOTS
    ? page.screenshot({ path: `docs/images/${name}.png` })
    : Promise.resolve();

// Loads the real production build and talks to a mocked "www.linkedin.com":
// every request to that host is answered by Playwright, never by LinkedIn.
const EXTENSION = resolve('.output/chrome-mv3');
const RECEIVED = 'https://www.linkedin.com/mynetwork/invitation-manager/received/';

const people = [
  person(1, { first: 'Ana', headline: 'HR Manager at Example', mutual: 4 }),
  person(2, { first: 'Bo', headline: 'Co-Founder & CEO @ Startup' }),
  person(3, { first: 'Cy', headline: 'Chrome extension developer', note: true }),
];

let context: BrowserContext;
const posts: { url: string; body: unknown }[] = [];

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
    headless: false,
    args: [
      process.env.HEADED ? '' : '--headless=new',
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
    ].filter(Boolean),
  });
  await context.addCookies([
    { name: 'JSESSIONID', value: '"ajax:e2e"', domain: 'www.linkedin.com', path: '/' },
  ]);
  await context.route('https://www.linkedin.com/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname.startsWith('/voyager/api/relationships/invitationViews')) {
      expect(req.headers()['csrf-token']).toBe('ajax:e2e');
      const start = Number(url.searchParams.get('start'));
      return route.fulfill({
        json:
          start === 0 ? receivedPage(people, [{ id: 9, company: 'Example Co' }]) : receivedPage([]),
      });
    }
    if (
      url.pathname.startsWith('/voyager/api/relationships/invitations/') &&
      req.method() === 'POST'
    ) {
      posts.push({ url: url.pathname + url.search, body: req.postDataJSON() });
      return route.fulfill({ status: 200, body: '' });
    }
    return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Invitation Manager</title><main><h1>Manage invitations (mock)</h1></main>',
    });
  });
});

test.afterAll(async () => {
  await context?.close();
});

async function extensionId(): Promise<string> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  return new URL(worker.url()).host;
}

async function linkedInTabId(): Promise<number> {
  const worker = context.serviceWorkers()[0]!;
  return worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://www.linkedin.com/*' });
    return tab!.id!;
  });
}

test('lists, filters, dry-runs and accepts received invitations', async () => {
  const linkedin = await context.newPage();
  await linkedin.goto(RECEIVED);

  const id = await extensionId();
  const tabId = await linkedInTabId();
  const panel: Page = await context.newPage();
  await panel.setViewportSize({ width: 400, height: 760 });
  await panel.goto(`chrome-extension://${id}/sidepanel.html?tab=${tabId}`);

  await shoot(panel, 'first-run');
  await panel.getByRole('button', { name: 'I understand' }).click();
  await panel.getByRole('button', { name: 'Load invitations' }).click();
  await expect(panel.getByText('3 of 3 match')).toBeVisible();
  await expect(panel.getByText('1 page and other invitations')).toBeVisible();

  // "HR" must not match "Chrome"; "Founder" matches "Co-Founder".
  await panel.getByRole('button', { name: 'HR', exact: true }).click();
  await expect(panel.getByText('1 of 3 match')).toBeVisible();
  await shoot(panel, 'filter');

  // Save the HR filter under a name.
  const savedList = panel.getByRole('combobox', { name: 'Saved filters' });
  await panel.getByRole('button', { name: 'Save filter' }).click();
  await panel.getByLabel('Name for this filter').fill('People in HR');
  await panel.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(savedList).toHaveValue('People in HR');
  await shoot(panel, 'saved-filters');

  await panel.getByRole('button', { name: 'HR', exact: true }).click(); // → exclude
  await expect(panel.getByText('2 of 3 match')).toBeVisible();
  await expect(savedList).toHaveValue('');
  await panel.getByRole('button', { name: 'not HR' }).click(); // → off

  // Bring the saved filter back, then delete it.
  await savedList.selectOption('People in HR');
  await expect(panel.getByText('1 of 3 match')).toBeVisible();
  await panel.getByRole('button', { name: 'Delete' }).click();
  await expect(savedList).toBeDisabled();
  await panel.getByRole('button', { name: 'HR', exact: true }).click(); // → exclude
  await panel.getByRole('button', { name: 'not HR' }).click(); // → off
  await panel.getByPlaceholder('Search by name').fill('bo');
  await expect(panel.getByText('1 of 3 match')).toBeVisible();
  await panel.getByPlaceholder('Search by name').fill('');

  // Dry run on everyone: nothing is sent.
  await panel.getByText('3 of 3 match').click();
  await panel.getByRole('button', { name: 'Accept 3' }).click();
  await expect(panel.getByRole('dialog')).toContainText('Ana Person');
  await shoot(panel, 'preview');
  await panel.getByLabel('Dry run').check();
  await panel.getByRole('button', { name: 'Start dry run' }).click();
  await expect(panel.getByText('Finished. 3 accepted.')).toBeVisible();
  await shoot(panel, 'finished');
  expect(posts).toHaveLength(0);

  // Real run on one person.
  await panel.getByRole('button', { name: 'Dismiss' }).click();
  await panel.getByRole('listitem').filter({ hasText: 'Bo Person' }).getByRole('checkbox').check();
  await panel.getByRole('button', { name: 'Accept 1' }).click();
  await panel.getByRole('dialog').getByRole('button', { name: 'Accept 1' }).click();
  await expect(panel.getByText('Finished. 1 accepted.')).toBeVisible();
  expect(posts).toEqual([
    {
      url: '/voyager/api/relationships/invitations/2?action=accept',
      body: { invitationId: '2', invitationSharedSecret: 's2', isGenericInvitation: false },
    },
  ]);

  // Bo is hidden until the next refresh.
  await expect(panel.getByText('2 of 2 match')).toBeVisible();

  await panel.getByRole('tab', { name: 'History' }).click();
  await expect(panel.getByText('4 actions kept on this device', { exact: false })).toBeVisible();
});

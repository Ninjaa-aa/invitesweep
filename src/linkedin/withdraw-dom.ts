/**
 * Fallback withdraw driver: clicks LinkedIn's own Withdraw link and the
 * confirmation dialog on the Sent tab. Used only when neither Voyager
 * withdraw call works. It needs the tab visible (hidden tabs stall rendering).
 */

export interface DomDeps {
  doc: Document;
  sleep(ms: number): Promise<void>;
  now(): number;
}

/** Visible labels by language. English first; contributions welcome. */
export const LABELS = {
  withdrawAria: [/^withdraw invitation sent to /i],
  confirmText: [/^withdraw$/i],
};

const ROW = '[role="listitem"]';
const DIALOG = '[role="dialog"], [role="alertdialog"], dialog[open]';
export const SENT_PATH = '/mynetwork/invitation-manager/sent/';

async function waitFor<T>(
  deps: DomDeps,
  find: () => T | null | undefined,
  timeoutMs: number,
): Promise<T | null> {
  const end = deps.now() + timeoutMs;
  while (deps.now() <= end) {
    const found = find();
    if (found) return found;
    await deps.sleep(250);
  }
  return find() ?? null;
}

function rowFor(doc: Document, slug: string): Element | null {
  const link = doc.querySelector(`${ROW} a[href*="/in/${CSS.escape(slug)}/"]`);
  return link?.closest(ROW) ?? null;
}

function labelOf(el: Element): string {
  return (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();
}

/** Scrolls the list to make LinkedIn load more rows until the person shows up. */
async function findRow(deps: DomDeps, slug: string, timeoutMs: number): Promise<Element | null> {
  const end = deps.now() + timeoutMs;
  while (deps.now() <= end) {
    const row = rowFor(deps.doc, slug);
    if (row) return row;
    const rows = deps.doc.querySelectorAll(ROW);
    rows[rows.length - 1]?.scrollIntoView({ block: 'end' });
    await deps.sleep(1500);
  }
  return rowFor(deps.doc, slug);
}

/** Returns an HTTP-like status so the runner can treat it like an API call. */
export async function clickWithdraw(deps: DomDeps, profileSlug: string): Promise<number> {
  const { doc } = deps;
  if (!doc.location.pathname.startsWith(SENT_PATH)) return 409;

  const row = await findRow(deps, profileSlug, 30_000);
  if (!row) return 404;

  const withdraw = [...row.querySelectorAll('a, button')].find((el) =>
    LABELS.withdrawAria.some((re) => re.test(labelOf(el))),
  ) as HTMLElement | undefined;
  if (!withdraw) return 422;

  row.scrollIntoView({ block: 'center' });
  withdraw.click();

  const confirm = await waitFor(
    deps,
    () =>
      [...doc.querySelectorAll(DIALOG)]
        .flatMap((d) => [...d.querySelectorAll('button')])
        .find((b) => LABELS.confirmText.some((re) => re.test((b.textContent ?? '').trim()))),
    5_000,
  );
  if (!confirm) return 422;
  confirm.click();

  const removed = await waitFor(deps, () => (row.isConnected ? null : true), 8_000);
  return removed ? 200 : 0;
}

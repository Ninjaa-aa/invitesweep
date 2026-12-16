// @vitest-environment jsdom
import { clickWithdraw, type DomDeps } from '../../src/linkedin/withdraw-dom';

// Synthetic markup reduced to the attributes the driver relies on.
function renderSent(slugs: string[], path = '/mynetwork/invitation-manager/sent/') {
  window.history.replaceState({}, '', path);
  document.body.innerHTML = `<main>${slugs
    .map(
      (s) => `<div role="listitem">
        <a href="https://www.linkedin.com/in/${s}/">Name</a>
        <p>Headline</p>
        <a href="https://www.linkedin.com/" aria-label="Withdraw invitation sent to Name">Withdraw</a>
      </div>`,
    )
    .join('')}</main>`;
}

function deps(): DomDeps {
  let t = 0;
  return { doc: document, now: () => t, sleep: async (ms) => void (t += ms) };
}

Element.prototype.scrollIntoView = function () {};

describe('clickWithdraw', () => {
  beforeEach(() => {
    document.body.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      if (el.getAttribute('aria-label')?.startsWith('Withdraw invitation')) {
        const row = el.closest('[role="listitem"]')!;
        const dialog = document.createElement('div');
        dialog.setAttribute('role', 'dialog');
        dialog.innerHTML = '<button>Cancel</button><button> Withdraw </button>';
        dialog.querySelectorAll('button')[1]!.addEventListener('click', () => {
          row.remove();
          dialog.remove();
        });
        document.body.append(dialog);
      }
    });
  });

  it('clicks Withdraw, confirms the dialog and waits for the row to go', async () => {
    renderSent(['test-a-1', 'test-b-2']);
    expect(await clickWithdraw(deps(), 'test-b-2')).toBe(200);
    expect(document.querySelector('a[href*="/in/test-b-2/"]')).toBeNull();
    expect(document.querySelector('a[href*="/in/test-a-1/"]')).not.toBeNull();
  });

  it('works on the Sent page without a trailing slash', async () => {
    renderSent(['test-a-1'], '/mynetwork/invitation-manager/sent');
    expect(await clickWithdraw(deps(), 'test-a-1')).toBe(200);
  });

  it('reports 404 when the person never shows up', async () => {
    renderSent(['test-a-1']);
    expect(await clickWithdraw(deps(), 'test-zz-9')).toBe(404);
  });

  it('refuses to run outside the Sent tab', async () => {
    renderSent(['test-a-1']);
    window.history.replaceState({}, '', '/feed/');
    expect(await clickWithdraw(deps(), 'test-a-1')).toBe(409);
  });
});

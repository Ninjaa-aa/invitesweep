# InviteSweep

A Chrome extension for clearing a backlog of LinkedIn invitations. It adds a side panel where you can search your received and sent invitations by name or by words in a headline (HR, Recruiter, CEO, Co-Founder, or your own), then accept, ignore or withdraw the ones you pick. It works one invitation at a time with pauses in between, the way a person would.

<p>
  <img src="docs/images/filter.png" alt="Received invitations filtered by the HR keyword" width="300">
  <img src="docs/images/preview.png" alt="Preview listing every person before accepting" width="300">
</p>

> LinkedIn's User Agreement does not allow browser extensions that automate activity on its site. Using InviteSweep may lead LinkedIn to restrict your account. It works slowly, with daily limits, and stops at the first sign of rate limiting, but it cannot remove that risk. Use it at your own discretion. InviteSweep is not affiliated with or endorsed by LinkedIn.

## What it does

On the Received tab you can accept or ignore invitations. On the Sent tab you can withdraw the ones you sent. Both tabs offer the same filters:

- search by name, ignoring case and accents
- headline keywords you can include or exclude. "HR" matches "HR Manager" and "Human Resources" but not "Chrome", and "Co-Founder" also finds "cofounder"
- age, such as older than two weeks or older than three months
- whether the invitation came with a note
- a protect list of people bulk actions never touch
- saved filters: give the current keywords, age and note filter a name, such as Recruiters, and pick it from the list next time. Saved filters work on both tabs and stay in your browser

Company page invitations ("invited you to follow ...") are listed separately and left alone.

Every run starts with a preview that names each person. You can do a dry run first, which writes each step to History without contacting LinkedIn.

## Install

Install InviteSweep from the [Chrome Web Store](https://chromewebstore.google.com/detail/invitesweep/eflkampcnfhhnpbgpjbhiabnpgbbmjel).

To build it from source instead:

1. Install Node.js 22.19 or newer.
2. Clone this repository and run `npm ci` and then `npm run build`.
3. Open `chrome://extensions`, turn on Developer mode, choose Load unpacked and select the `.output/chrome-mv3` folder.

## How to use it

1. Open LinkedIn and click the InviteSweep icon in the toolbar. The side panel opens.
2. Go to My Network, then Manage invitations. The panel can take you there.
3. Press Load invitations, then narrow the list with the search box and keyword chips. Clicking a chip once keeps only matching people, a second click hides them, and a third click turns the chip off.
4. Tick the people you want, or tick the box above the list to select everyone who matches.
5. Press Accept, Ignore or Withdraw, read the preview and confirm.

Keep the LinkedIn tab open while a run is going. It keeps working in a background tab, only more slowly. The one exception is withdrawing by clicking LinkedIn's Withdraw button (the fallback described below), which pauses while the tab is hidden. You can pause, resume and stop at any time, and a run that was cut short by a reload or a closed browser can be resumed from where it stopped.

The first time you withdraw, InviteSweep checks that the invitation really disappeared before it trusts the way it withdrew, and falls back to other ways if LinkedIn has changed something. Start with a single person.

## How it keeps the risk low

- One action at a time, 3 to 8 seconds apart, with a break of 1 to 3 minutes every 25 to 40 actions.
- Daily limits of 300 accepts or ignores and 100 withdrawals by default, adjustable in Settings up to 1,000 and 300.
- If LinkedIn answers with a rate limit (HTTP 429 or 999), the run stops and InviteSweep refuses to run for 24 hours.
- A run only ever touches the people listed in the preview you confirmed, and the same person is never acted on twice, even after a crash.
- The extension exposes no files to web pages and adds nothing to LinkedIn's pages. LinkedIn is known to scan visitors' browsers for extensions through exposed files, and this one has none to find.
- Requests go from your own LinkedIn tab with your own session. LinkedIn can still tell these requests apart from its own website's, because its current web app loads invitations a different way. That is the reason for the slow pace and the limits.

## Privacy

InviteSweep has no server and no analytics. It talks only to linkedin.com, as you. It stores its settings, the current run and a history of up to 5,000 actions (names and results) in your browser's extension storage. You can clear the history in the History tab, and uninstalling removes everything. See [PRIVACY.md](PRIVACY.md).

## Known differences from LinkedIn's counts

LinkedIn's Sent tab count can be slightly higher than the list InviteSweep loads (7 out of 475 in one test). LinkedIn's sent-invitations list does not return those few, so InviteSweep cannot show or withdraw them; withdraw them on LinkedIn directly. On the Received tab the counts match, with company page invitations listed separately.

## When LinkedIn changes something

LinkedIn changes its site often. When a response no longer looks the way InviteSweep expects, it stops and shows a short problem report. The report holds error codes and field names only, no names or ids, so it is safe to paste into a [GitHub issue](../../issues/new/choose).

## Development

```sh
npm ci
npm run dev          # Chrome with the extension loaded and hot reload
npm test             # unit tests (Vitest)
npm run typecheck
npm run lint
npm run build        # production build in .output/chrome-mv3
npm run check:manifest   # fails if the manifest asks for more than it should
npm run check:fixtures   # fails if test data looks like real LinkedIn data
npm run test:e2e     # Playwright test of the built extension against a mocked linkedin.com
```

The end-to-end test needs Playwright's Chromium (`npx playwright install chromium`), or set `PW_CHROMIUM_PATH` to a Chromium binary. Branded Google Chrome no longer loads unpacked extensions from the command line.

The code is split by what it depends on:

| Folder            | Contents                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/core`        | Plain TypeScript with no browser APIs: the invitation model, filters, job state, the runner and its pacing rules |
| `src/linkedin`    | The Voyager client, response schemas, the withdraw logic and the fallback that clicks the Withdraw button        |
| `src/content`     | The controller that runs inside the LinkedIn tab                                                                 |
| `src/entrypoints` | WXT entry points: background worker, content script and side panel                                               |
| `src/ui`          | The side panel (React)                                                                                           |
| `src/storage`     | A typed wrapper around `chrome.storage.local`                                                                    |

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the pieces talk to each other and which LinkedIn endpoints are used. Contributions are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. LinkedIn is a trademark of LinkedIn Corporation. This project is independent and is not affiliated with, sponsored or endorsed by LinkedIn.

# Chrome Web Store listing

Text and answers for the Chrome Web Store developer dashboard.

## Name

InviteSweep

## Summary (132 characters max)

Search, filter and bulk accept, ignore or withdraw your LinkedIn invitations, one at a time at a human pace.

## Description

InviteSweep adds a side panel to LinkedIn's Manage invitations page so you can clear a backlog of invitations without clicking through them one by one.

Received invitations: search by name, filter by words in the headline (for example HR, Recruiter, CEO or Co-Founder, or your own keywords), by age or by whether there is a note, then accept or ignore the people you pick.

Sent invitations: the same search and filters, then withdraw the ones you pick, for example everything older than a month.

Before anything happens you see every name and confirm. You can do a dry run first. A protect list keeps chosen people out of every bulk action.

InviteSweep works one invitation at a time, 3 to 8 seconds apart with regular breaks, within daily limits you control (300 accepts or ignores and 100 withdrawals by default). If LinkedIn signals a rate limit, it stops and waits 24 hours.

Privacy: no server, no analytics and no account. InviteSweep talks only to linkedin.com from your own tab, and keeps its settings and history in your browser.

Open source under the MIT license: https://github.com/Ninjaa-aa/invitesweep

Important: LinkedIn's User Agreement does not allow browser extensions that automate activity on its site. Using InviteSweep may lead LinkedIn to restrict your account. It works slowly, with daily limits, and stops at the first sign of rate limiting, but it cannot remove that risk. Use it at your own discretion. InviteSweep is not affiliated with or endorsed by LinkedIn.

## Category

Productivity (Workflow and planning)

## Single purpose

Bulk-manage your own LinkedIn invitations (accept, ignore and withdraw) with search and filters.

## Permission justifications

- storage: Saves your settings, the progress of the current run so it can resume after a reload, daily action counts and a local history of actions.
- sidePanel: The extension's whole interface is a side panel next to LinkedIn.
- Host permission for https://www.linkedin.com/*: Needed to read your pending invitations and to accept, ignore or withdraw the ones you select, from your own LinkedIn tab. The content script must run on all LinkedIn pages because LinkedIn changes pages without reloading.
- Remote code: No. All code is in the package.

## Privacy practices

Data collected (stored on the device only, never transmitted to the developer or third parties):

- Personally identifiable information: names of the people in your invitations, kept in the local action history and the current run.
- Website content: headlines and invitation details read from LinkedIn to show and filter the list.

Certifications (tick all three):

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

Privacy policy URL: https://github.com/Ninjaa-aa/invitesweep/blob/main/PRIVACY.md

## Images

Ready to upload, all with made-up data:

- `docs/store/screenshot-1.png`, `screenshot-2.png`, `screenshot-3.png` (1280×800)
- `docs/store/promo-small.png` (440×280 small promo tile)
- `public/icon/128.png` (store icon)

To rebuild them after a UI change: `npm run build && SCREENSHOTS=1 npm run test:e2e && python3 scripts/store-images.py` (needs Pillow and the Noto Sans font).

## Submitting

1. Register a Chrome Web Store developer account (one-time US$5 fee).
2. Run `npm run zip` and upload `.output/invitesweep-<version>-chrome.zip`.
3. Paste the text above, upload the screenshots and an icon, and submit for review.

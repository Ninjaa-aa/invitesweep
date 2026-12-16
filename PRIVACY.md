# InviteSweep privacy policy

Last updated: 2026-12-17

InviteSweep is a browser extension that helps you manage your own LinkedIn invitations. It has no server, no account and no analytics.

## What it reads

While you use it on linkedin.com, InviteSweep reads your pending received and sent invitations from LinkedIn, using your existing LinkedIn session in that tab. For each invitation that includes the person's name, headline, public profile id, when the invitation was sent, whether it has a note and, for received invitations, the number of mutual connections. It uses this to show the list and apply your filters.

## What it stores, and where

Everything is kept in your browser's extension storage (`chrome.storage.local`) on your own device:

- your settings: daily limits, keyword chips, and the protect list (LinkedIn member ids of people you protected)
- the current or last run: the people in it (name, profile id, invitation id) and its progress
- a history of up to 5,000 actions, each with the person's name, the action, the result and the time
- daily action counts, a cool-down time after LinkedIn rate limiting, and which withdraw method worked

The invitation lists themselves are only kept in memory while the panel is open.

## What it sends

InviteSweep sends requests only to `www.linkedin.com`, from your LinkedIn tab, to list your invitations and to accept, ignore or withdraw the ones you chose. Nothing is sent to the developer or to anyone else. There is no tracking, advertising or sale of data.

## How long it is kept, and how to delete it

Data stays until you remove it. Use Clear history in the History tab to delete the history, Clear protect list in Settings to delete the protect list, or uninstall the extension to delete everything.

## Contact

Questions about privacy can be asked in a GitHub issue at https://github.com/Ninjaa-aa/invitesweep/issues. Please do not include personal data in public issues.

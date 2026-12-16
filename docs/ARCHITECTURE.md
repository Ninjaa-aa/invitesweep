# How InviteSweep works

## Parts

```
Side panel (React, extension page)
   |  chrome.tabs.sendMessage(tabId, ...)          storage.onChanged
   v                                                      ^
Content script in the LinkedIn tab (isolated world)  --> chrome.storage.local
   |  Controller: list, start, pause, resume, stop
   |  JobRunner: pacing, limits, cool-down, resume
   |  VoyagerClient / Withdrawer / click fallback
   v
www.linkedin.com/voyager/api/...   (same origin, the user's own session)

Background service worker
   - opens the side panel from the toolbar icon, only on linkedin.com tabs
   - owns the single-job lease (one run at a time across all tabs)
   - tells a content script its tab id
```

The side panel never calls linkedin.com itself. It sends commands to the content script in the LinkedIn tab, and reads progress from `chrome.storage.local`, which the content script updates after every step.

## Why a side panel and an isolated content script

LinkedIn's pages run their own scripts, which can see anything added to the page and anything stored in the page's origin. InviteSweep therefore injects no elements, styles or scripts into linkedin.com, declares no `web_accessible_resources` (the files LinkedIn probes to detect extensions), and keeps all state in extension storage. The UI lives in Chrome's side panel, which the page cannot see. `scripts/manifest-guard.mjs` and ESLint rules keep it that way.

The content script is registered for all of `https://www.linkedin.com/*`. LinkedIn is a single-page app, so a script limited to the invitations URL would never load when you click your way there. Outside the invitations pages it only answers pings, and the runner re-checks the page before every action.

## Endpoints

These are LinkedIn's internal (Voyager) endpoints, as observed in December 2026. They are not a public API and can change.

| Purpose            | Request                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List received      | `GET /voyager/api/relationships/invitationViews?q=receivedInvitation&start=&count=50`                                                                   |
| List sent          | `GET /voyager/api/relationships/sentInvitationViewsV2?invitationType=CONNECTION&q=invitationType&start=&count=50`                                       |
| Accept or ignore   | `POST /voyager/api/relationships/invitations/{id}?action=accept` or `ignore`, body `{invitationId, invitationSharedSecret, isGenericInvitation: false}` |
| Withdraw, method 1 | `POST /voyager/api/relationships/invitations/{id}?action=withdraw`                                                                                      |
| Withdraw, method 2 | `POST /voyager/api/relationships/invitations?action=closeInvitations` with `inviteActionType: "ACTOR_WITHDRAW"`                                         |
| Withdraw, method 3 | Click the Withdraw link on the Sent page and confirm the dialog                                                                                         |

Every request carries `csrf-token` (the `JSESSIONID` cookie value, read fresh each time), `accept: application/vnd.linkedin.normalized+json+2.1` and `x-restli-protocol-version: 2.0.0`.

Responses are normalized: `data["*elements"]` holds URNs of view objects, and `included` holds the entities they point to. Received connection invitations are `InvitationView` → `Invitation` → `MiniProfile` (`*fromMember`). Company page invitations are `GenericInvitationView` with `invitationType: "ORGANIZATION"`. Sent invitations are `SentInvitationViewV2` → `Invitation` → `MiniProfile` (`*toMember`). The schemas in `src/linkedin/schemas.ts` require only the fields InviteSweep reads.

## Withdraw method detection

Method 1 worked on a real account in December 2026, two out of two times, with the same body as accept (`invitationId`, `invitationSharedSecret`, `isGenericInvitation: false`). Methods 2 and 3 stay as fallbacks in case LinkedIn changes it, so `Withdrawer` still tries the methods above in order. A 2xx answer is only trusted after re-listing the sent invitations shows the person is gone. The verified method is remembered and used directly from then on. Rate limits, sign-out and network errors end the attempt immediately without trying the next method.

## A run, step by step

1. The panel sends `start` with the ids from the confirmed preview. The controller accepts only ids from the list it loaded and refuses anything that is not a person-to-person connection invitation.
2. The controller takes the lease from the background worker and renews it every 10 seconds.
3. For each person the runner checks: stop or pause requested, right page, daily limit, cool-down. It then waits until the stored due time, using wall-clock time so that Chrome's throttling of background tabs only slows it down.
4. It saves `inFlight = id`, makes the request, records the outcome, clears `inFlight` and saves again.
5. On resume, the runner re-lists the invitations. Anyone in the run who is no longer pending counts as done, which covers a request that succeeded just before the tab closed.

| LinkedIn answer  | What the runner does                                               |
| ---------------- | ------------------------------------------------------------------ |
| 2xx              | Done                                                               |
| 404 or 410       | Already gone; five in a row stops the run as "LinkedIn changed"    |
| 401              | Stops: signed out                                                  |
| 403              | Retries once with a fresh CSRF token, then stops                   |
| 429 or 999       | Stops and starts a 24-hour cool-down                               |
| 5xx or no answer | Waits 1, 2, then 4 minutes and retries the same person, then stops |
| Other 4xx        | Skips the person for good; five in a row stops the run             |

# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-12-23

### Added

- Saved filters. The current keyword, age and note filters can be saved under a name and picked from a list on either tab. Up to 20 are kept in the browser's extension storage. Suggested by a user after the launch.

## [0.1.0] - 2026-12-17

First release on the Chrome Web Store.

### Added

- Side panel with Received and Sent tabs, name search, headline keyword chips (include or exclude), age and note filters, and a protect list.
- Accept and ignore received invitations, and withdraw sent ones, one at a time with random 3 to 8 second gaps and regular breaks.
- Daily limits (300 accept or ignore, 100 withdraw by default), a 24-hour cool-down after LinkedIn rate limiting, and resume after a reload or crash without acting on anyone twice.
- Preview of every name before a run, dry-run mode, history with Clear, and privacy-safe problem reports.
- Withdraw method detection that verifies the first success before trusting it, with a fallback that clicks LinkedIn's own Withdraw button.
- CI with type checks, lint, unit tests, a manifest guard, a fixture leak check and a Playwright test against a mocked linkedin.com.

# Contributing to InviteSweep

Thanks for helping. Bug reports, fixes for LinkedIn changes, translations of the button labels and tests are all welcome.

## Ground rules

1. Never commit real LinkedIn data. Test data must be made up: short numeric ids, profile slugs that start with `test-`, and invented names. `npm run check:fixtures` enforces this, and pull requests with real names, photos, member ids or copied LinkedIn HTML will be closed.
2. Keep the extension invisible to the page. No `web_accessible_resources`, no elements or styles injected into linkedin.com, no scripts in the page's main world, and no page storage (`localStorage`, `sessionStorage`, `indexedDB`, `BroadcastChannel`). ESLint and `npm run check:manifest` check most of this.
3. Do not make it faster or more aggressive. The pacing, daily limits and the 24-hour cool-down exist to protect users' accounts. Features that send invitations or messages are out of scope.

## Setup

```sh
npm ci
npm run dev
```

Before opening a pull request, run:

```sh
npm run typecheck && npm run lint && npm test && npm run build && npm run check:manifest && npm run check:fixtures
```

Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages, for example `fix(linkedin): handle missing occupation`.

## When LinkedIn changes something

Most breakages come from a changed response shape. The problem report in Settings names the endpoint and the fields that no longer match. Update the zod schema in `src/linkedin/schemas.ts`, extend the synthetic fixture in `test/fixtures/voyager.ts` with the new shape, and add a test.

## Releasing

1. Update the version in `package.json` and move the Unreleased notes in `CHANGELOG.md` under that version.
2. Commit, then tag and push: `git tag v0.1.0 && git push origin v0.1.0`.
3. The Release workflow checks that the tag matches `package.json`, runs every check, builds the zip and attaches it to a GitHub release. Upload that zip to the Chrome Web Store.

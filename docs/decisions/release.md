# Release tooling: release-it

**Status:** accepted 2026-10-18 (`TODO/build-013`). Pages no longer deploys on every merge to
`main`; a manually started **Release** workflow bumps the version, writes the changelog and GitHub
release notes, pushes the `vX.Y.Z` tag, then deploys Pages from that tag.

## What the app needs

- A deliberate act: one chosen commit, one version, one tag, one set of notes, one deployment.
- Notes derived from history. Recent commits use Conventional Commits (`feat(ai): …`); 29 of 453
  subjects don't (`chat:`, `todo:`, `wip:`) and are dropped from the notes, which is the right outcome
  for them.
- Runs under `GITHUB_TOKEN` with no personal access token. A tag or release made with that token
  triggers no other workflow, so Pages is chained with `workflow_call`, not a `release:` trigger.
- No npm publish (the package is `private`). No new licence outside the allow-list.

## Options compared

Figures from the GitHub and npm APIs on 2026-10-18.

| Option | Version / licence | Stars | Open issues | Last push | Contributors | Fit |
|---|---|---|---|---|---|---|
| **release-it** + `@release-it/conventional-changelog` | 21.1.1 / MIT; plugin 12.0.2 / MIT | 9.1k | 9 | 2026-10-07 | 30+ | Bump, changelog, tag, push and GitHub release in one config file; `--ci`; `--dry-run`; works without publishing to npm. The maintainer has used it before and found it reliable |
| semantic-release | 25.0.9 / MIT | 24.1k | 407 | 2026-10-16 | 30+ | Fully automatic on every push: the opposite of a deliberate, manually started release. Its plugin chain is built around npm publishing |
| changesets | 3.0.3 / MIT | 12.5k | 276 | 2026-10-16 | 30+ | Per-PR changeset files; built for multi-package monorepos and npm publishing. Adds a step to every PR for a single private app |
| Hand-rolled script (`npm version` + `gh release create`) | none | n/a | n/a | n/a | us | No dependency, but we would own changelog generation, tag and rollback handling |

## Decision

**release-it**, with `@release-it/conventional-changelog` (preset `conventionalcommits`). It is the
smallest tool that does the whole job on a manual trigger. Both are devDependencies, so they are
outside the production licence check; `yaml` (ISC) joins them for the workflow guard spec.

## Rejection table

| Option | Why it lost |
|---|---|
| semantic-release | Releases on every push by design; we want a human to decide. Largest open-issue count of the four, and npm-publish-shaped plugins we don't use |
| changesets | A per-PR file workflow for monorepos; more ceremony than one private app needs |
| Hand-rolled script | Reimplements changelog generation and release creation for no saving; revisit only if release-it stops being maintained |

## How it fits together

- `release.yml` (`workflow_dispatch`, `bump` input): checks out `main` and runs no
  tests: they run locally and `.githooks/pre-push` refuses a push of `main` without a stored full run,
  so no Actions minutes are spent on them (`ci.yml` stays as a manual `workflow_dispatch`). It runs `release-it --ci --increment <bump>`, then calls
  `pages.yml` with the new tag. The release job has `contents: write` and nothing else.
- `pages.yml` accepts `workflow_call` and `workflow_dispatch`, each with a `ref`; it builds that ref.
  It has no `workflow_run` trigger, so a merge deploys nothing.
- **The home page is a separate repository and is not rebuilt by a release.** Its `pages` workflow
  (`warpcad.github.io`, manual only since `b3c72b6`) reads the app's live `help/index.json` when it
  builds, so a release that adds a Help page leaves `warpcad.com` without a link to it until
  someone runs that workflow (Actions → pages → Run workflow, from `main`). It is the last step of
  the release checklist (`TODO/build-039`).
- **A release stops when a Help page has no group on the home page.** release-it runs
  `scripts/check-home-help.mjs` at `before:init`, before any bump or tag. It compares the slugs of
  `docs/` with `docs-groups.json` on the home repository's `main`, read over public HTTPS, and fails
  if one is missing or the file cannot be read. So a new page is grouped and pushed there before the
  release, and the home page's workflow is run after it (warpcad.github.io `TODO/build-045`). A home
  build between the two leaves the unreleased page off its list (`TODO/docs-054` there). The
  check cannot tell whether that workflow was run. It was chosen over a daily `schedule` while Q95 in
  `TODO/OWNER.md` is unanswered.
- The ref is always the head of `main`: release-it commits the version bump onto `main`, so it cannot
  release an older commit. (`TODO/build-013` sketched an optional `ref` input; it was dropped for
  this reason. Rebuilding an old release is `pages.yml`'s own `ref` input.)
- `.release-it.json` sets `npm.publish: false`, `git.requireBranch: main` and
  `git.requireCleanWorkingDir: true`; `scripts/release-workflow.spec.js` fails if any of these, or
  the workflow shape above, drifts.

## The What's new page

`docs/whats-new.md` is filled by a script and then edited by hand (warpcad.github.io `TODO/docs-063`).
`scripts/whats-new.mjs` adds a section for each release in `CHANGELOG.md` that the page lacks and never
rewrites one, so a reworded section stays. release-it runs it after writing the changelog and before
git stages the release commit, so the page ships with its own release. The **Release** run takes an
optional `summary` in plain words; without one the new section lists the changelog's features. The
script only warns on failure, and `scripts/whats-new.spec.js` names any release the page lacks. A page
built from the changelog alone would have needed no script, but would show commit wording to users.

## Sentry key stays the commit SHA

Sentry unminifies an error only when the app's `VITE_SENTRY_RELEASE` equals the `SENTRY_RELEASE` the
source maps were uploaded under. Both are still the commit SHA, now read with `git rev-parse HEAD`
after checkout. In a called workflow `github.sha` is the *caller's* commit, which is one before
release-it's bump commit that the tag points at, so using it would make every error miss its maps.
Moving the key to the tag name is a separate decision.

## Licence check and the version bump

The `licenses` scripts used `--excludePackages "warpcad@0.0.0"` to skip the app itself. A version
bump would have made that pattern stale and failed CI on the release commit, so both scripts now use
`--excludePrivatePackages` (the app and `mcp/` are `private`).

## One version for the shell

The native shell (`warpcad-native`) has the web app's version, not one of its own.
`scripts/sync-version.mjs` reads `version` from this repository's `package.json` and writes it
into the shell's `package.json`, `src-tauri/Cargo.toml` and `Cargo.lock`, `tauri.conf.json`, and the
iOS `project.yml` and `Info.plist` (`TODO/build-034`). The shell's build scripts (`npm run mac:build`,
`android:build`, `win:build`, `ios:build`) run it first, `scripts/build-web.mjs` runs it again, and
`ios-release.sh` refuses to validate or upload while the committed files are behind. A test in
`src-tauri/src/lib.rs` fails if any of them disagrees, and, where this repository sits beside the
shell, if the shell's version is not this one. The Help version line, the MCP server's reported
version and the store listing therefore all read the same number. Android takes its `versionName`
and `versionCode` from `tauri.properties`, which the Tauri CLI writes from `tauri.conf.json`;
`versionCode` gets its own monotonic counter when the first Play Store upload is prepared.

The minimum OS version follows the same rule of one place: `bundle.iOS.minimumSystemVersion` and
`bundle.macOS.minimumSystemVersion` in `tauri.conf.json`, which `build.rs` reads for the Keychain
library's Swift target. The owner's rule (2026-11-13) is the current major release and the one
before it, so the minimum is 26.0 while iOS 27 is current, and it moves when iOS 28 ships (a line in
the shell's `TODO/RELEASE-CHECKLIST.md` says to re-check it).

## The iOS build number

`CFBundleShortVersionString` is this repository's `package.json` version. `CFBundleVersion` is a
separate counter kept in `warpcad-native/ios-build-number`, one integer, raised by one only after
`xcrun altool --upload-app` succeeds. App Store Connect refuses a build number it has seen, and
needs it to rise for each upload of the same version; tying it to the web version would force a
version bump to retry a failed upload, and tying it to the commit count would make it huge and
uneven. The release-it version bump therefore never touches the build number, and a release that
needs a second upload of the same version just uses the next integer.

Two details of the Tauri CLI that decide how the number is set (`TROUBLESHOOTING.md`, 2026-11-12):
the `--build-number` flag writes `CFBundleVersion` as `<version>.<n>` (`1.17.0.1`), which has four
numbers where App Store Connect allows three, so the script sets `bundle.iOS.bundleVersion` through
`--config` instead; and the team ID is read from `APPLE_DEVELOPMENT_TEAM`, so it is in no tracked
file.

## Revisit when

- release-it loses its maintainer (last push is 2026-10-07 at the time of writing; re-check before a
  major upgrade).
- Branch protection on `main` blocks the bot's push and a PAT is the only way round.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

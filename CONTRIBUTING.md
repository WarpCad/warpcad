# Contributing

Thanks for helping. Before you open a pull request:

1. Read [`LICENSING.md`](LICENSING.md). Code is AGPL-3.0-or-later; prompts, specs and docs
   are CC BY-SA 4.0. Your contribution is accepted under the license that covers the files
   you touch.
2. **Sign off every commit** with the [Developer Certificate of Origin](https://developercertificate.org/):

   ```
   git commit -s -m "feat(viewport): ..."
   ```

   That adds a `Signed-off-by: Your Name <you@example.com>` line, certifying you wrote the
   change (or have the right to submit it) and agree it is released under the project's
   license. Pull requests with unsigned commits will not be merged. If an AI agent helped
   write the change, the human submitting it is the one who signs off.
3. **Sign the Contributor Licence Agreement** ([`CLA.md`](CLA.md)) once, by commenting on your pull
   request: `I have read the CLA Document and I hereby sign the CLA`. The `cla` check turns green
   after that. Why a CLA as well as the DCO: the DCO certifies you may submit the change under the
   project's licence, but it does not let the owner also distribute the app through the Apple App
   Store, which needs a grant to relicense. The CLA is that grant; you keep your copyright, and the
   public repository stays AGPL-3.0-or-later (see [`LICENSING.md`](LICENSING.md#distribution-under-other-terms)).
4. New source and prose files need an SPDX marker — run `node scripts/spdx.mjs --fix` after
   `git add`ing them. No workflow runs them on release, so run `npm run spdx` and `npm run licenses` before you push.
5. Do not add code, assets or prompts copied from a source whose license is incompatible with
   AGPL-3.0 or CC BY-SA 4.0 (proprietary, "non-commercial", SSPL, and similar).
6. No third-party logo or brand image goes into the repository without a licence check, and a new
   third-party product name needs its owner added to
   [Trademarks and names](LICENSING.md#trademarks-and-names).

Project workflow (specs under `TODO/`, `/fix-todo`, acceptance scenarios) is described in
[`CLAUDE.md`](CLAUDE.md) and [`TODO/README.md`](TODO/README.md).

## Pushing

CI does not run on push or pull request, because hosted minutes cost money. A pre-push hook
(`.githooks/pre-push`, installed by `npm install` through the `prepare` script) is the gate instead.
It does not run the tests; it checks they ran on the commit you are pushing.

1. `npm run test:unit`
2. `npm run test:e2e:headless` (every spec on a rotating pair of two projects; a clean run is green.
   `npm run test:e2e:full` runs all nine, about 25 minutes)
   Then `npm run test:e2e:dev` (about 40 s): the specs that skip on the preview build, run on the same pair.
   `stamp check` and the push report it but do not block on it.
3. `node scripts/todo-progress.mjs stamp attest`. If it prints `Known-failures:` lines, paste them
   into a commit message in the range you are pushing. It prints nothing when everything passed.
4. `git push`

Both reporters store each finished run in `.todo-progress/_runs.json` (`node scripts/todo-progress.mjs
stamp results` shows it). Only an unfiltered run counts (a rotation pair run is unfiltered; it passes its own two projects). An explicit `--project`, `--grep`, `--last-failed`,
`--shard`, a file path, a unit name filter or watch mode all store a *partial* result, and so does
editing the tree while a run is in progress. If a suite is missing, partial, or ran on different code,
the push is refused and the message names the command to run:

```
push refused: the tests have not run on 1bcfd6e4a.
  e2e: no result stored. Run: npm run test:e2e:headless
```

The fingerprint covers the tracked and untracked (not ignored) files under `src/`, and nothing else.
A commit that edits only `docs/`, `TODO/`, `chat/`, `CLAUDE.md` or other `*.md`, config or lockfiles keeps
the stored results valid. A change under `src/`, including a unit spec beside its source, invalidates them.
Editing an `e2e/` spec does not invalidate them either, so re-run `npm run test:e2e:headless` after
changing one. Each run uses the next pair of projects, so over five runs every engine and viewport is covered (`npm run test:e2e:next` shows the next pair) before pushing.
`git push --no-verify` skips the hook; the Git LFS upload of the docs GIFs is part of the same hook,
so `--no-verify` skips that too.

## Running several agents

Two or three `/run-todos` sessions can work at once, each in its own **lane**, and take turns to land on
your local `main`. The design is in [`docs/decisions/parallel-agents.md`](docs/decisions/parallel-agents.md).
Everything goes through one command, `node scripts/agents/lane.mjs <subcommand>`.

**Create lanes.** From the `warpcad` main checkout, with the other WarpCad repositories cloned beside it:

```
git config --local user.email <your noreply address>   # once; lanes commit with it
mkdir -p ../.agents                                    # once
node scripts/agents/lane.mjs create 2                  # lanes a1 and a2 (1 to 4)
```

Each lane is `../.agents/a<n>`, with a clone of every repository. Run `create` again to bring lanes up to
date: a lane in use, or a clone with work in it, is reported and left alone. In the main checkout, after a
full test run, `lane.mjs baseline` records the failures `main` already has, so that a landing does not
count them.

**Start a session in each.** One session per lane, opened in the repository whose backlog it runs, then
`/loop /run-todos`. Three backlogs have a lane queue:

| Session folder | Queue | Task keys |
|---|---|---|
| `../.agents/a<n>/warpcad` | the app's `TODO/ROADMAP.md` **Next up** rows, native tasks included | `app-<id>` |
| `../.agents/a<n>/warpcad.github.io` | the website's **Findings queue** rows | `site-<id>` |
| `../.agents/a<n>/step23mf` | the first table of step23mf's `TODO/ROADMAP.md` (nothing runs while every row needs you) | `step-<id>` |

```
cd ../.agents/a1/warpcad && claude               # the app's backlog in lane a1
cd ../.agents/a2/warpcad.github.io && claude     # the website's in lane a2
```

Outside the app, a session runs the lane command as `node ../warpcad/scripts/agents/lane.mjs`, the lane's own app
clone. A website task may change the app's `docs/` too: both land, the app first, and the website's
`.test-record.json` is copied to its main checkout, so its pre-push gate accepts the landed `main`. In a website or
step23mf session `land check` runs every check itself: the website's build, link check, licence markers and
`npm run test:record`, or step23mf's typecheck and tests, plus the app's suites when the task changed the app. In a
lane, the website's tests use port 4170 inside the heavy-work slot, and `npm run serve` uses the lane's port.

**After `main` moves `package-lock.json`,** run `npm ci` and `npx playwright install` in each checkout, the
main one first: nothing checks what is installed, and a lane refresh copies the main checkout's `node_modules`.

**Read the status** from any checkout with `lane.mjs status`. It lists each lane's clones (branch,
uncommitted files, unlanded commits), who holds the heavy-work slot and the landing turn, every claim, and
`running` or `stopped: <why>`. A claim that is `waiting on` files needs you to commit or drop your own
uncommitted edits to them in the main checkout.

**Shared files.** `/owner`, `/whats-next` and the audits, run in a main checkout, commit each write with
`lane.mjs ledger`, so they do not hold up a landing. In a lane, `ledger` lands bookkeeping with no task (such as
a batch's Runner Log row) straight into the main checkout, so a lane leaves nothing owed when it stops.

**Lanes keep up with `main`.** Each landing brings its own lane's clean clones, and those of every lane holding no
task, up to the main checkout's `main`; `npm run lanes -- create <n>` does the same for every lane on demand.

**Stop and resume.** `lane.mjs stop --why="<reason>"` stops every lane from taking tasks. Two failures in a
row stop them too. `lane.mjs resume` starts them again.

**Remove a lane** by hand. First end its session, then check that `lane.mjs status` shows `0 uncommitted,
0 unlanded` for each of its clones and no claim of its own. A failed task's branch counts as unlanded: to
keep it, run `git fetch <lane clone> <branch>:<branch>` in the main checkout. `status` does not show
stashes, so check `git stash list` in each clone. Then delete the folder, for example `rm -rf ../.agents/a2`.

`npm run lanes -- create` also writes `lane.sh` beside the repositories. It starts a session in a lane with
`/loop /run-todos`, for example `./lane.sh a3 website`. The second word is `app` (the default), `website`
or `step23mf`. The session starts in auto permission mode with Remote Control on; `--permission-mode <mode>`
changes the mode and `--no-remote-control` turns Remote Control off. Other options are passed to `claude`.

## Cutting a release (maintainers)

A push to `main` runs no workflow and deploys nothing. Pages is built only by a release
(`docs/decisions/release.md`):

1. Push `main` first (see Pushing above). The release runs no tests of its own; the pre-push gate is the check.
2. **Actions → Release → Run workflow**, pick `patch`, `minor` or `major`. The first release is
   `major` (`0.0.0` to `1.0.0`).
3. The run bumps `package.json`, adds a section to `CHANGELOG.md` from the Conventional Commit
   history, pushes the `vX.Y.Z` tag, creates the GitHub release with those notes, then builds and
   deploys Pages from that tag. Read the release notes on the Releases page afterwards.

Only `feat`, `fix`, `perf` and `revert` commits (and `!` breaking changes) appear in the notes, so
keep using Conventional Commit subjects. To rebuild an old release, run **Actions → Pages → Run
workflow** with `ref` set to its tag. Preview a release without writing anything with
`npx release-it --dry-run --increment patch`.

## Docs media

Pictures in `docs/` and `README.md` are test by-products, so they cannot go stale silently.

- **Add a shot:** write `e2e/docs/<topic>.docs.js`, using `openApp`, `loadScene` (a fixture in
  `e2e/docs/fixtures/`, loaded through File ▸ Open) and `shot(page, '<name>.png')` from
  `e2e/docs/support.js`. The image lands at `docs/screenshots/<name>.png`; link to that path.
  Put the viewport in the name for phone/tablet shots (`…-phone.png`).
- **Check:** `npm run docs:screenshots` fails when the UI has drifted from a documented picture.
  It compares every still, because none is taken inside a movie (see below). It is not part of
  `npm test` or the rotating e2e pair, so run it after a change to anything a docs page pictures.
  The tolerance is a count of pixels (`STILL_TOLERANCE` in `e2e/docs/support.js`). A still that
  varies between runs of the same build gets its own measured `maxDiffPixels`. First look for
  text that changes, such as a time, and pin it in `pinVolatile`.
- **Refresh:** `npm run docs:screenshots:update` rewrites the images; commit the changed PNGs.
- **Canonical platform:** baselines are generated on the maintainer's Mac (Chromium, software
  GL via SwiftShader, `deviceScaleFactor: 2`). Font hinting differs on Linux, so the check is a
  local/nightly gate, not a blocking PR check, until a Linux generation path exists.

### Movies (GIFs)

Dynamic actions (a drag, a gizmo pull) are recorded as video and converted to a looping GIF.

- **Add a movie:** write a `*.docs.js` test tagged `{ tag: '@movie' }` (see
  `e2e/docs/primitive-drag-cube.docs.js`). Call `openApp`, then `startMovie(page, '<name>')`, drive
  with `humanDrag` (real mouse, eased, with a visible cursor dot), assert the end state, then
  `endMovie(page, '<name>')`. The GIF lands at `docs/media/<name>.gif`.
- **No stills in a movie.** `npm run docs:screenshots` skips `@movie` tests, so a picture of the
  end state is a second test without the tag that repeats the steps and calls `shot` (see
  `primitive-drag-cube.docs.js`). `e2e/docs-media.spec.js` fails on a `shot` inside a `@movie` test.
- **Record and convert:** `npm run docs:movies` records to `.docs-movies/` (git-ignored),
  `npm run docs:gifs` converts with ffmpeg, and `npm run docs:media` does stills, movies and GIFs.
  Each spec is recorded twice (`docs-<size>` light, `docs-<size>-dark` dark, `x.dark.gif`); a movie's `name` never carries `.dark`.
- **Budget:** each GIF is at most 12 s and 1.5 MB; the converter fails and says which knob to turn.
  `docs/media/manifest.json` records the source spec's hash so a stale GIF can be detected.
- **Repo size:** GIFs are stored in Git LFS (`.gitattributes` routes `docs/media/**/*.gif` to
  it), so install Git LFS and run `git lfs install` before cloning or committing a regenerated
  GIF. Regenerate them at milestone ends rather than on every change, to limit LFS storage.
- **A movie is not an acceptance check.** It replays the sequence its author scripted.
  `TODO/ACCEPTANCE.md` scenarios still have to be driven by hand.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

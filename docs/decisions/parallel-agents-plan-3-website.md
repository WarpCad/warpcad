# Website and Every WarpCad Repository Implementation Plan (3 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A lane session in `warpcad.github.io` claims, builds and lands website tasks (including their app `docs/` half) on local `main`, and `step23mf` is in the repository list so a lane can work it once it has a ready task.

**Architecture:** The website calls the app's scripts through `../warpcad`, behind a small shim that runs commands directly when there is no app checkout (the `pages` workflow checks out the website alone). `lane.mjs` learns the website's and step23mf's roadmap formats and their landing checks. For a website session, `land check` runs every check itself, so the website needs no new permission grants.

**Tech Stack:** Node 24 ESM, `node:test` in the website, Vitest in the app, Playwright 1.63, VitePress 1.6.4.

**Spec:** [`parallel-agents.md`](parallel-agents.md), sections 1 to 5 and rollout step 5. Requires [plan 1](parallel-agents-plan-1-slot.md) and [plan 2](parallel-agents-plan-2-lanes.md); names below are plan 2's.

## Changes to plan 2

Without these, a website lane would collide with app lanes or never find its queue. If plan 2 is not built yet, fold each change into the plan 2 task named, and skip Task 2 here. Task 2's tests apply either way.

1. **`lane.mjs` must find the caller from `process.cwd()`, as `slot.mjs` does.** The website runs `node ../warpcad/scripts/agents/lane.mjs`. Plan 2's default `findWorkspace()` resolves to the app clone, so `next` would read the app's queue. (Tasks 1, 3)
2. **One session per lane, and claims are owned per lane and repository.** An app session in `a1/warpcad` and a website session in `a1/warpcad.github.io` share `a1/warpcad`, and plan 2's `resume` would hand one the other's claim. In a main checkout the lane is `main`, so the app's and the website's main checkouts would resume each other's claims too. (Task 3)
3. **`files` are qualified by repository** (`warpcad/docs/mcp.md`) and compared across repositories, because a website task that writes the app's `docs/` must conflict with an app task on the same page. A path ending in `/` or holding `*` covers what it prefixes. (Task 2)
4. **`Claim.sha` becomes `shas: { [repo]: string }`.** App plus native and website plus app tasks have one commit per repository, and adopting must fetch them all. (Tasks 3, 5)
5. **Grants depend on the repository.** In the website and step23mf, the lane-command grant is `Bash(node ../warpcad/scripts/agents/lane.mjs *)`. (Task 1)
6. **`REPOS` gains `{ dir: 'step23mf', prefix: 'step' }`.** Copy `mcp/node_modules` only where it exists. (Global Constraints, Task 1)
7. **The `TODO/` and `chat/` exemption is for the app only.** The website's stored result covers every file, so any website change after `land check` must refuse `land finish`. A website main checkout also receives `.test-record.json`. (Global Constraints, Task 5)
8. **Question numbers are one sequence across the app and the website.** The app's `TODO/` stops at Q226 while the website's holds Q227 to Q260, so an app lane numbering from its own files would reuse Q227. Plan 2's Task 6 prompts must take numbers from `lane.mjs numbers` (Task 3 here). (Task 6)
9. **`readQueue` takes the repository, and the set of done ids is per repository.** (Task 2)

## Global Constraints

- Plans 1 and 2's Global Constraints apply.
- Build in `~/src/@WarpCad/parallel-agents-build/`. Clone `warpcad.github.io` and `step23mf` there beside the existing clones, on a branch named `parallel-agents`, with `user.email` taken from the app checkout's local config. Commit with `git commit -s` in every repository.
- With no `../warpcad`, no `.agents` folder, or `CI` set, every website command behaves exactly as it does today. `step23mf/package.json` does not change: the package is MIT, published on its own, and must not depend on a sibling AGPL checkout.
- Ports: website tests inside the slot use **4170**, with `--strictPort` and never reusing a server. `npm run serve` uses `WARPCAD_LANE_PORT` (4183, 4193 or 4203 in a lane) and falls back to 4173.
- Repository keys: `site-<id>` for `warpcad.github.io`, `step-<id>` for `step23mf`. Website ids are the website's own; question numbers are shared with the app.
- The website's push gate accepts only a fully passing `npm test`, so a website landing needs a full pass. There is no known-failures list for it.
- Nothing is pushed. The website's `pages` workflow is manual, so a landing deploys nothing.

## Review Focus

1. **A website task also changes the app's `docs/`, and the owner has an uncommitted edit there.** Neither `main` moves. The website waits with the app, then both land, app first. (Task 4)
2. **Something already listens on 4173**: the app's `npm run preview`, or a server left over from another session. Website tests in the slot must use their own server or fail loudly, and never test another tree. (Task 1)
3. **Anything in the website lane changes after `land check`**, even `TODO/` or an untracked file the commit leaves out. `land finish` refuses, because the copied record would not match `main`. (Task 4)
4. **A roadmap row whose task file is retired, deferred or missing, or a `depends` id nobody has.** The row is passed over with a reason, and the queue does not crash. (Task 3)
5. **Two sessions open in one lane**, one per repository. The second is refused and told which folder to open. (Task 2)

## Files

| Repository | File | Responsibility |
|---|---|---|
| website | `scripts/slot.mjs` (new) | Forward to `../warpcad/scripts/agents/slot.mjs`, or run directly without it |
| website | `scripts/test-server.mjs` (new) | Test server port and reuse; refuse unslotted Playwright in a lane |
| website | `package.json`, `playwright.config.js` | Slot, ports, test list |
| app | `scripts/agents/queue-site.mjs`, `queue-step.mjs` (new) | Read the website's and step23mf's roadmaps at `main` |
| app | `scripts/agents/{lane,lanes,claims,queue,landing}.mjs`, `testRepos.js` | Plan 2 changes; site and step23mf checks and landing |
| website, step23mf | `.claude/commands/run-todos.md`, `fix-todo.md`; website `CLAUDE.md` | An **In a lane** section |

---

### Task 1: Put the website's tests and builds through the slot

**Files:** In the website clone, create `scripts/slot.mjs`, `scripts/slot.test.mjs`, `scripts/test-server.mjs` and `scripts/test-server.test.mjs`. Modify `package.json` and `playwright.config.js`.

**Interfaces produced:**
- CLI `node scripts/slot.mjs [--label=<name>] -- <command> [args…]`. It exits with the command's code and forwards SIGINT and SIGTERM.
- `appSlot(siteDir?: string): string | null`, the path of `<siteDir>/../warpcad/scripts/agents/slot.mjs` if that file exists. `siteDir` defaults to this repository.
- `testServer(env): { port: number, reuse: boolean }`
- `laneProblem(env, argv: string[]): string | null`

- [ ] **Step 1: Write the failing tests** (`node:test`).

| Test | Assertion |
|---|---|
| `runs directly with no app beside it` | `scripts/slot.mjs` copied to `<tmp>/site/scripts/`; `-- sh -c 'exit 7'` exits 7 |
| `hands over to the app's slot` | A stub `<tmp>/warpcad/scripts/agents/slot.mjs` that writes its argv to a file receives `--label=site-test -- echo hi` |
| `the scripts that take the slot` | `build` is `node scripts/slot.mjs --label=site-build -- vitepress build`; `test` is `node scripts/slot.mjs --label=site-test -- npm run --silent test:run --`; `test:run` is today's `test` command, plus the two new test files |
| `the scripts that do not` | `check`, `check:offline`, `spdx`, `test:record`, `prebuild` and `postbuild` do not contain `slot.mjs` |
| `serve uses the lane port` | `serve` is `vitepress preview --port ${WARPCAD_LANE_PORT:-4173} --strictPort` |
| `testServer` | `{}` gives `{ port: 4173, reuse: true }`; `{ CI: 'true' }` gives `{ port: 4173, reuse: false }`; `{ WARPCAD_SLOT: '1' }` gives `{ port: 4170, reuse: false }` |
| `laneProblem` | `({ WARPCAD_LANE_PORT: '4183' }, ['test'])` contains `npm test`. It is null with `WARPCAD_SLOT` set, with `TEST_WORKER_INDEX` set, with `--list` in argv, and with no `WARPCAD_LANE_PORT` |

- [ ] **Step 2:** Run `node --test scripts/slot.test.mjs scripts/test-server.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** `playwright.config.js` throws `laneProblem(process.env, process.argv)` when it is not null. It takes `port` and `reuse` from `testServer(process.env)`, and its `webServer.command` becomes `WARPCAD_HELP_FIXTURE=e2e/fixtures npm run build && vitepress preview --port <port> --strictPort`. The trailing `--` in `test` lets `npm test -- e2e/docs.e2e.js --project=chromium-laptop` reach Playwright. If Playwright cannot import `scripts/test-server.mjs` from the CommonJS-typed config, move the two functions into the config and test them through `npx playwright test --list`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS, 774 Playwright tests as before. Create `~/src/@WarpCad/parallel-agents-build/.agents/{locks,state}` and leave it there. Start `python3 -m http.server 4173` in the background. Then run `npm test -- e2e/home.e2e.js --project=chromium-laptop`. Expected: `slot: acquired`, a server on 4170, PASS. Stop the Python server.
- [ ] **Step 5:** Commit in the website clone: `build(site): queue tests and builds for the shared slot`.

### Task 2: Plan 2 changes 1, 2, 3, 5, 6 and 9

**Files:** In the app clone, modify `scripts/agents/lane.mjs`, `lanes.mjs`, `queue.mjs`, `claims.mjs`, `testRepos.js` (adds a `step23mf` main checkout) and their specs.

**Interfaces produced:**
- `callerWorkspace(cwd = process.cwd()): Workspace | null` in `lane.mjs`. Every subcommand takes its lane and repository from it.
- `REPOS` adds `{ dir: 'step23mf', prefix: 'step' }`. `laneGrants(repo: string): string[]` is `LANE_GRANTS` for `warpcad`. For any other repository the last entry is `Bash(node ../warpcad/scripts/agents/lane.mjs *)`.
- `Task.files` and `Claim.files` hold `<repoDir>/<path>`. `filesOverlap(a: string, b: string): boolean`.
- `readQueue({ root, repo = 'warpcad' })` and `doneIds({ root, repo }): Set<string>`. Both dispatch on `repo`: `warpcad` and `warpcad-native` use plan 2's code, and the others are added in Task 3.
- In a numbered lane, `next` exits 1 while a claim of that lane in another repository has a live owner: `lane a1 is in use by a live session in warpcad`. A dead one gives `lane a1 has unfinished warpcad work: open the session in .agents/a1/warpcad`. A session's own claim matches on lane **and** repository, so the main checkouts of different repositories are separate.

- [ ] **Step 1: Write the failing tests.**

| Test | Assertion |
|---|---|
| `status from the website folder` | Run in `a1/warpcad.github.io`, `lane.mjs status` names lane `a1` and repo `warpcad.github.io` |
| `clones step23mf too` | `a1/step23mf` exists at `main`, with hooks on and the app checkout's address |
| `website lanes get the website spelling` | `a1/warpcad.github.io/.claude/settings.local.json` allows exactly `laneGrants('warpcad.github.io')`, which contains `Bash(node ../warpcad/scripts/agents/lane.mjs *)` |
| `a task writing the app's docs conflicts across repositories` | With `site-build-901` claimed on `warpcad/docs/mcp.md`, `pickNext` passes over `app-docs-500` on the same file, naming the file and the key |
| `filesOverlap` | `warpcad.github.io/.vitepress/` covers `warpcad.github.io/.vitepress/config.mjs`; `warpcad.github.io/scripts/check*.mjs` covers `warpcad.github.io/scripts/check.mjs`; `warpcad/docs/a.md` does not overlap `warpcad.github.io/docs/a.md` |
| `one session per lane` | Live `a1` claim in `warpcad`; `next` from `a1/warpcad.github.io` exits 1 with the message above, and claims nothing |
| `does not resume another repository's work` | Dead owner, `working` claim of `a1` in `warpcad`; `next` from `a1/warpcad.github.io` exits 1 naming `.agents/a1/warpcad` |
| `main checkouts are separate` | Live `main` claim in `warpcad`; `next` in the website main checkout gives `new`, not `resume` |

- [ ] **Step 2:** Run `npx vitest run scripts/agents`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. App task files keep plan 2's `affectedFiles`, prefixed with the task's own repository.
- [ ] **Step 4:** Run `npx vitest run scripts/agents`. Expected: all PASS, including plan 2's own tests.
- [ ] **Step 5:** Commit: `fix(build): lanes and claims for every WarpCad repository`.

### Task 3: The website's and step23mf's queues, and shared numbers

**Files:** Create `scripts/agents/queue-site.mjs` and `queue-step.mjs`, with specs. Modify `queue.mjs` (dispatch), `claims.mjs` (`shas`), `lane.mjs` (`numbers`) and `testRepos.js` (one roadmap and tasks in each format).

**Interfaces produced:**
- `readSiteQueue({ root }): Task[]`, `siteFiles(markdown: string): string[]`, `readStepQueue({ root }): Task[]`
- `nextNumbers({ root, repo }): { question: string, ids: { [category: string]: string } }`. CLI `numbers` prints it as JSON.
- `Claim.shas: { [repo: string]: string }` replaces `sha`. `finished` records each changed repository's branch head, and `adopt` fetches each one.

- [ ] **Step 1: Write the failing tests.**

```js
expect(siteFiles([
  '## Affected files', '',
  '- `~/src/@WarpCad/warpcad.github.io/.vitepress/config.mjs` (sidebar)',
  '- `~/src/@WarpCad/warpcad.github.io/` (a `docs/` route)',
  '- `docs/decisions/home-page.md:12-30` (the decision)',
  "- the app's `help/` contract", '', '## Proposed fix', '- `index.md`',
].join('\n'))).toEqual(['warpcad.github.io/.vitepress/config.mjs', 'warpcad.github.io/', 'warpcad/docs/decisions/home-page.md'])
expect(siteFiles('## Affected files\n\nApp repository: `src/ai/mcpPrompts.js` and its specs')).toEqual([])
```

  Take the first backticked token of each list item that starts with one, after an optional `New: `. A bare path is the app's, as the website's `fix-todo.md` says.
  For `readSiteQueue`:
  - The queue is the `▶ Ready` rows of the `## Findings queue` table, in order, with `model` from its column (default `sonnet`). The key is `site-<id>`, and the repo is `warpcad.github.io`.
  - Rows marked `⚠` or `⏳` are left out, and so is an id named under `## Held`.
  - `depends` comes from the front matter. A task file with `status: done` or `status: deferred` is left out.
  - A row linking to a missing file gets `problem`, and so does a `depends` id that is neither an open nor a done website task.
  - An uncommitted roadmap edit in the main checkout is ignored.
  For `readStepQueue`:
  - The queue is the rows of the first table in `TODO/ROADMAP.md` (`Order | Id | Milestone | Depends on | Task`), in order. The task file is `TODO/<id>-*.md`. The key is `step-<id>` and `model` is `sonnet`.
  - A task whose `**Status:**` line matches `/needs user|blocked|closed|deferred|done/i` gets `problem: 'needs the owner: <status>'`. With the real two rows, both are passed over and `next` exits 5.
  For `doneIds`: the website counts only its own `TODO/done/`, and step23mf only its own.
  For `nextNumbers`, with Q226 in the app's `TODO/`, Q260 in the website's and `build-049` open in the website:
  - `question` is `Q261` from any repository.
  - The website's `ids.build` is `build-050`.
  - App ids count the app and native repositories together.
  For `shas`: a `finished` claim with commits in `warpcad` and `warpcad.github.io` records both, and `adopt` restores both branches in the new lane.
- [ ] **Step 2:** Run the specs. Expected: FAIL.
- [ ] **Step 3:** Implement, reading through `git show main:<path>` and `git ls-tree main`, as plan 2's `queue.mjs` does.
- [ ] **Step 4:** Run `node -e` against the real checkouts, read-only. Expected: `readSiteQueue` gives `build-048`, then `build-049`. `readStepQueue` gives `3mf-002` and `build-002`, both with `problem`. `nextNumbers` gives Q261.
- [ ] **Step 5:** Commit: `feat(build): read the website's and step23mf's backlogs`.

### Task 4: Land website and step23mf tasks

**Files:** Modify `scripts/agents/landing.mjs`, `landing.spec.js` and `testRepos.js`. In `testRepos.js` the website fixture gets stub `build`, `check`, `spdx` and `test:record` scripts. Its `test:record` stores `{ tree, passed, at, command }` for the working tree the way the website's `scripts/test-stamp.mjs` does: a temporary index, `git add -A`, then `write-tree`. Create `scripts/agents/landing-site.spec.js`.

**Interfaces produced:**
- `CHECKS = { 'warpcad.github.io': ['build', 'check', 'spdx', 'test:record'], step23mf: ['typecheck', 'test'], warpcad: ['typecheck', 'test:unit', 'test:e2e:headless', 'test:e2e:dev'] }`. These are the fixed npm scripts `land check` runs itself, in order, in a website or step23mf session.
  - The `warpcad` list runs only when the task changed the app. Its result then goes through plan 2's `judge`.
  - step23mf's `test` runs as `node <app>/scripts/agents/slot.mjs --label=step -- npm test`.
  - A failing website `check` is run once more, because it reads the network.
- Website `land check` requires `.test-record.json` with `passed: true` and `at` after the turn's `since`, and stores its `tree` with the check.
- Website `land finish` refuses unless `git rev-parse HEAD^{tree}` in the website lane equals that tree. After the fast-forward, it copies `.test-record.json` to the website's main checkout.
- A website landing that only changes `TODO/` runs no checks. It prints `site: main has no passing test record now; run npm run test:record there before pushing`.
- `land finish` fast-forwards in the order `warpcad`, `warpcad-native`, `warpcad.github.io`, `step23mf`, skipping those in `landed`.

- [ ] **Step 1: Write the failing tests** in `landing-site.spec.js`.

| Test | Assertion |
|---|---|
| `a website lane claims and lands a task` | **The proof.** Run `create 1`, then `next` from `a1/warpcad.github.io` gives `new` with `site-build-901`. Then edit `index.md`, commit `wip`, run `finished` and `land begin`, retire the task file and its roadmap row, run `land check`, commit with `-s`, and run `land finish`. The website's main moved one commit by fast-forward, with the noreply address. Its `.test-record.json` tree equals `git rev-parse main^{tree}` there. The claim is gone and the turn is free |
| `lands the app half first` | A task that changes `warpcad/docs/a.md` and the website's `index.md`, while the app checkout has an uncommitted edit to `docs/a.md`. Exit 3: neither `main` moves and the edit is byte for byte the same. With the edit gone, the retry gives `landed` `['warpcad', 'warpcad.github.io']`, in that order |
| `refuses a website change after the check` | An edit to `TODO/ROADMAP.md` after `land check` makes `land finish` refuse with a message naming `land check`. `main` is unchanged |
| `refuses a tree the commit left out` | An untracked `notes.txt` present at `land check` and left out of the commit makes `land finish` refuse |
| `a failing website run does not land` | A stub `test:record` that exits 1 gives `land check` exit 6, and the main checkout's record is untouched |
| `retries the link check once` | A stub `check` that fails once, then passes, lets `land check` succeed |
| `step23mf lands after its checks` | A step23mf task lands; `slot-log.ndjson` has a line with label `step` |
| `bookkeeping alone lands without checks` | A website change only under `TODO/` lands, runs no stub, and prints the line above |

  Also add a website task to plan 2's crash-at-every-step test. A crash between the fast-forward and the record copy is completed by running it again.
- [ ] **Step 2:** Run `npx vitest run scripts/agents/landing-site.spec.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. Every command goes through `execFileSync` with a fixed argument array and `cwd` set to the lane's repository.
- [ ] **Step 4:** Run `npx vitest run scripts`, then `npm run typecheck`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(build): land website and step23mf tasks`.

### Task 5: Teach the website's and step23mf's prompts

**Files:** In the website, modify `.claude/commands/run-todos.md`, `fix-todo.md` and `CLAUDE.md`. In step23mf, modify `.claude/commands/run-todos.md` and `fix-todo.md`. Each gets an **In a lane** section. The existing text stays for main checkouts.

- [ ] **Step 1: The website's `fix-todo.md`.**
  - **Paths.** In a lane, `~/src/@WarpCad/warpcad.github.io/` in a task means the current folder, and `~/src/@WarpCad/warpcad` means `../warpcad`, the lane's own app clone. Never write to a main checkout.
  - **Order:**
    1. Steps 1 and 3, with no baseline. The tests are targeted: `npm test -- <spec> --project=chromium-laptop`, and the app's targeted specs as its `test.md` says.
    2. Step 5 with `npm run serve`, at `http://localhost:$WARPCAD_LANE_PORT/`.
    3. `git commit -s -m "wip: <id>"` in each changed repository, then `lane.mjs finished`.
    4. `lane.mjs land begin --wait`, in the background.
    5. `lane.mjs numbers`, then replace every `Q-NEW-n` and `<category>-NEW-n`.
    6. Step 6, the retire, plus the `OWNER.md` entries and the `BUDGET.md` row if this is the batch's last task.
    7. `lane.mjs land check`, in the background. It runs the website's and the app's checks.
    8. Commit the app first with `(warpcad.github.io TODO/<id>)`, then the website. Change nothing after that.
    9. `lane.mjs land finish`.
  - **Failures.** Exit 2 or 6: one attempt while holding the turn, then `land abort`. Exit 3: report it, so that `/run-todos` goes on to another task.
- [ ] **Step 2: The website's `run-todos.md`.**
  - Step 0 is `node ../warpcad/scripts/agents/lane.mjs status`. Every question starts with `Lane <name>:`.
  - `lane.mjs next` replaces step 3. Handle `resume`, `adopt`, `none` (exit 5) and `stopped` (exit 4).
  - The batch is 5 per lane, kept in `.agents/state/batch-<lane>.json`.
  - A failure is not stashed: run `lane.mjs fail --why=…`, then mark the row `⚠` through a landing that changes only the roadmap.
  - In a main checkout, take the claim with `next`, run `land begin` before step 4, and run `land finish` after the commit.
- [ ] **Step 3: The website's `CLAUDE.md`.**
  - Correct the commit rule: a push no longer deploys, because the `pages` workflow is run by hand.
  - Add one line on lanes: tests in the slot use port 4170, `npm run serve` uses the lane port, and a link goes to the app's `CONTRIBUTING.md`, "Running several agents".
- [ ] **Step 4: step23mf.** The same **In a lane** order, with `node ../warpcad/scripts/agents/lane.mjs`.
  - `land check` replaces `run-todos` Step 4's fresh `/test` and `fix-todo` Step 5. Step 8's retire comes after `land begin`.
  - A task in a milestone marked `⏸` ends with `lane.mjs stop --why="five-minute pass due for <milestone>"`.
- [ ] **Step 5: Check by reading.** Give a fresh agent only the changed website prompts. Ask it to list every command it would run for `build-049` in lane `a3`, and for a landing that exits 3. Both lists must match this task. Fix the prompt, not the list.
- [ ] **Step 6:** Run `npm run spdx` in the website. Commit in each repository: `docs(build): run the backlog from lanes`.

### Task 6: Land it and prove it on the website

- [ ] **Step 1:** In the build clones, run `npx vitest run scripts` and `npm run typecheck` (app), `npm test` and `npm run spdx` (website), and `npm test` (step23mf). Expected: PASS.
- [ ] **Step 2:** Fast-forward `main` in the app, website and step23mf main checkouts. If git refuses, stop and tell the owner which files.
- [ ] **Step 3:** Run `npm run lanes -- create <N+1>`, where N is the number of lanes that exist now. Existing lanes gain step23mf clones; the new lane is the website's. Check `status`, then the new lane's website grants and its commit address.
- [ ] **Step 4:** From the new lane's `step23mf` folder, run `lane.mjs next`. Expected: exit 5, with both rows passed over as needing the owner.
- [ ] **Step 5:** The owner starts a session in `.agents/a<N+1>/warpcad.github.io`, chooses the permission mode, and runs `/loop /run-todos`. `build-048` comes first: its work is on `main` since 3028ae6, so the lane finishes and retires it. Then `build-049`, which changes only the app.
- [ ] **Step 6: Report:**
  - the tasks landed;
  - whether the website's `.test-record.json` tree equals `git rev-parse main^{tree}` in its main checkout;
  - whether the app's `build-049` commit landed before the website's retire commit;
  - the slot waits recorded in `slot-log.ndjson`;
  - any permission prompt. List each one for the owner; do not add a grant.
- [ ] **Step 7:** Update `parallel-agents.md` with `lane.mjs ledger`:
  - **Status**: the website and step23mf are supported.
  - The repository-list sentence: step23mf is in it, and `next` finds nothing there until a row is ready.
  - The 4173 row of the facts table: what was done about it.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

# Lanes, Claims and Landing Implementation Plan (2 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two or three `/run-todos` sessions each claim, build and land app and native tasks from their own clones, without colliding.

**Architecture:** One command, `node scripts/agents/lane.mjs <subcommand>`, backed by small modules for lanes, the queue, claims, known failures and landing. State is JSON files under `.agents`, changed only while holding a short `lockf` lock. The prompts call the command; the rules live in the code. Lanes, claims and file lists already cover every WarpCad repository, so [plan 3](parallel-agents-plan-3-website.md) only adds the website's and step23mf's queues, checks and prompts.

**Tech Stack:** Node 24 ESM with no new dependencies, git and Git LFS, `/usr/bin/lockf`, Vitest.

**Spec:** [`parallel-agents.md`](parallel-agents.md), sections 1, 2, 4 and 5, and rollout steps 2 to 4. Requires [plan 1](parallel-agents-plan-1-slot.md), which has landed on `main`. The nine changes plan 3 lists under "Changes to plan 2" are written into the tasks below.

## Global Constraints

- All of plan 1's Global Constraints apply.
- **`lane.mjs` is pre-approved in every lane, so it must never run a command, or a shell string, supplied by its caller.** It calls git, `lockf` and a fixed list of npm scripts through `execFileSync` or `spawn` with argument arrays.
- Nothing pushes to GitHub, deletes a clone or a branch, stashes, or uses `--force`, `--no-verify` or `reset --hard`.
- `main` in a main checkout moves only by `git merge --ff-only`.
- The only files `lane.mjs` writes in a main checkout besides that merge are the app's `.todo-progress/_runs.json`, the website's `.test-record.json` (plan 3), and, through `lane.mjs ledger`, commits of named paths.
- Repository folders, in this order (`REPOS`): `warpcad` (key prefix `app`), `warpcad-native` (key prefix `app`, because it shares the app's numbering), `warpcad.github.io` (key prefix `site`), `step23mf` (key prefix `step`). All four are cloned into every lane now; the website's and step23mf's queues come in plan 3. `step23mf/package.json` never changes: it is MIT, published on its own, and must not depend on the AGPL app.
- A claim left by a dead session is held for 90 minutes. Lane `a<n>` gets port `4173 + 10 × n`: 4183, 4193, 4203, 4213.
- **Specs never touch the real workspace.** `~/src/@WarpCad/.agents` exists since plan 1, so the owner's main checkouts now find a workspace (lane `null`, which `lane.mjs` calls `main`), and `npm run test:unit` there runs inside the slot with `WARPCAD_SLOT=1`. Every spec builds its own `<tmp>/.agents` and passes the workspace, root or `cwd` explicitly; a module that would default to `findWorkspace()` takes it as a parameter. A child process a spec starts gets an environment with `CI`, `WARPCAD_SLOT`, `WARPCAD_LANE_PORT` and `CLAUDE_PID` removed or set by the test, as `slot.spec.js`'s `run` does. Inherited, `CI` hides the workspace (GitHub Actions sets it), `WARPCAD_SLOT` skips the lock, and `CLAUDE_PID` makes the real session own the test's claims. The specs must pass with `CI=true`, with `WARPCAD_SLOT=1`, and with neither.

## What plan 1 built

Use these; do not rewrite them.

- `workspace.mjs`: `findWorkspace(repoDir?, env?): { agentsDir, root, lane, repo } | null`. It expects a repository's top folder, not a subfolder, resolves symlinks, and returns null with `CI` set or no `.agents` beside the repository.
- `process.mjs`: `processStart(pid)`, `processExists(pid)`, `isAlive({ pid, start, since? })` (a null `start` counts as stale when the pid started more than 2 s after `since`), `isGroupAlive(who)`, `groupMembers(pgid)`, `claudeProcess(env?)` (from `CLAUDE_PID`, null when unset or gone).
- `slot.mjs`: the CLI, plus `readHolder(agentsDir)` and `spawnPlan(cmd, platform, env, found?)`, which starts `.cmd` shims on Windows. It queues on `lockf -k <agentsDir>/locks/slot.lock /bin/cat` with piped stdio: held once `cat` echoes a line, released by closing its stdin, freed if the wrapper dies. `WARPCAD_LOCKF` overrides the `lockf` path. The holder in `locks/slot.json` is `{ label, lane, repo, pid, start, since }`, where `pid` leads the job's process group, and `lane` is null in a main checkout. Each release appends `{ label, lane, repo, waitedMs, heldMs, at }` to `state/slot-log.ndjson`.
- `guard.mjs`: `slotProblem({ workspace, env, argv })`, used by `playwright.config.js`. `vitest.config.js` drops to 3 workers in a lane without the slot.
- `scripts.spec.js` lists which npm scripts take the slot and which do not. Native's `check` and Rust builds take it through `../warpcad/scripts/agents/slot.mjs`.

## Review Focus

1. **The owner has uncommitted edits in a file being landed.** The edit must survive byte for byte, and the task must wait, not fail. (Task 5)
2. **A task changes only `e2e/` or `docs/`.** The stored test result covers only `src/`, so an old green run would look valid. Landing must require a run that started during this landing turn. (Tasks 4, 6)
3. **The app lands, then the native repository cannot.** Retrying must not land the app twice or lose the native half. (Task 5)
4. **A task file has no readable file list, or its row links to a missing file.** It must not crash the queue or block every lane. (Task 2)
5. **The Mac restarts and a new process gets the old pid.** The old claim must count as dead. (Plan 1's `isAlive`, used in Task 3)
6. **Two sessions open in one lane, one per repository** (`a1/warpcad` and `a1/warpcad.github.io`). The second is refused and told which folder to open, and neither resumes the other's claim. (Task 3)

## Files

All new files are in `scripts/agents/`, each with a `.spec.js` beside it.

| File | Responsibility |
|---|---|
| `lane.mjs` | Command line: find the caller, parse, take the lock, call a module, print, set the exit code |
| `state.mjs` | Read and write JSON under `.agents`; `withLock` |
| `lanes.mjs` | Create lanes and report on them; the grants for each repository |
| `queue.mjs` | Read the roadmap and task files at `main`; pick the next task; next free numbers |
| `claims.mjs` | Claims, the failure streak and the stop switch |
| `verdict.mjs` | Known failures; whether a test result may land |
| `landing.mjs` | The landing turn, rebase, check, fast-forward, ledger commits |
| `testRepos.js` | Test helper: temporary main checkouts of all four repositories, with an LFS picture, a roadmap and tasks |

**Exit codes of `lane.mjs`:** 0 done; 1 error; 2 rebase conflict, files listed; 3 waiting on the owner's uncommitted edits; 4 stopped by the stop switch; 5 nothing eligible; 6 new test failures, listed.

---

### Task 1: Create lanes

**Files:** Create `state.mjs`, `lanes.mjs`, `lane.mjs`, `testRepos.js` and specs. Modify `package.json` (`"lanes": "node scripts/agents/lane.mjs"`) and `scripts/agents/scripts.spec.js` (`lanes` joins the scripts that do not take the slot).

**Interfaces produced:**
- `readState(agentsDir, name, fallback)`, `writeState(agentsDir, name, value)` (write to a temporary name, then rename), `withLock(agentsDir, fn): Promise<T>` (an exclusive lock on `locks/state.lock`, held for the length of `fn`)
- `REPOS: { dir: string, prefix: 'app' | 'site' | 'step' }[]`, in the order of the Global Constraints
- `callerWorkspace(cwd = process.cwd()): Workspace | null` in `lane.mjs`: `git rev-parse --show-toplevel` in `cwd`, then plan 1's `findWorkspace` on that folder. Every subcommand takes its lane and repository from it, so `node ../warpcad/scripts/agents/lane.mjs` run in the website acts for the website. With no workspace, every subcommand exits 1 saying so.
- `createLanes({ root: string, count: number }): { lane: string, created: string[], skipped: { repo: string, why: string }[] }[]`, which makes or refreshes `a1` to `a<count>`
- `laneStatus({ root }): object[]`, which also names the slot holder through `readHolder` and `isGroupAlive`
- CLI `create <1-4>` and `status`
- `LANE_GRANTS: string[]`, the 12 grants the owner approved plus the lane command, and `laneGrants(repo: string): string[]`. For `warpcad` it is `LANE_GRANTS`. For any other repository the last entry becomes `Bash(node ../warpcad/scripts/agents/lane.mjs *)`.

```js
export const LANE_GRANTS = [
  'Bash(git diff *)', 'Bash(git log *)', 'Bash(git show *)', 'Bash(git status)',
  'Bash(node scripts/todo-progress.mjs *)', 'Bash(npm run *)', 'Bash(npx playwright *)', 'Bash(npx storybook *)',
  'Bash(npx vitest *)', 'Bash(printf * >> TODO/BUDGET.md)', 'Bash(wc -l *)', 'Edit(TODO/BUDGET.md)',
  'Bash(node scripts/agents/lane.mjs *)',
]
```

- [ ] **Step 1: Write the failing tests** against `testRepos.js`:

| Test name | Assertion |
|---|---|
| `clones every repository beside the others` | `a1/warpcad`, `a1/warpcad-native`, `a1/warpcad.github.io` and `a1/step23mf` exist at their main checkouts' commits |
| `origin is the main checkout` | `git remote get-url origin` in the lane is the local path |
| `commits with the main checkout's address` | Local `user.email` equals the app checkout's local `user.email`, in all four, even when the website has none |
| `refuses without a local address in the app checkout` | Error names `user.email`; nothing is cloned |
| `shares LFS contents` | `lfs.storage` is `<main>/.git/lfs`, and the picture in the lane is the real file |
| `keeps hooks on` | `core.hooksPath` is `.githooks` in all four |
| `writes only the approved grants` | `permissions.allow` in each repository's `.claude/settings.local.json` equals `laneGrants(repo)`; the file is ignored by git in all four |
| `website lanes get the website spelling` | `a1/warpcad.github.io`'s grants contain `Bash(node ../warpcad/scripts/agents/lane.mjs *)` and not `Bash(node scripts/agents/lane.mjs *)` |
| `copies mcp/node_modules only where it exists` | The app lane has it; the others have none, and nothing fails |
| `never copies secrets` | `.env.sentry.local` in the main checkout does not appear in the lane |
| `leaves unlanded work alone` | Running it again with an uncommitted file or an unlanded commit in `a1` reports `skipped` and changes nothing |
| `refreshes a clean lane` | Running it again after `main` moved puts the lane at the new commit |
| `status from the website folder` | Run with `cwd` `a1/warpcad.github.io/scripts`, `lane.mjs status` names lane `a1` and repo `warpcad.github.io` |

- [ ] **Step 2:** Run `npx vitest run scripts/agents/lanes.spec.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Copy each repository's `node_modules`, and `mcp/node_modules` where it exists, with `cp -Rc`. Then, if the lane's lockfile differs from the one beside the copied folder, run `npm ci`. A repository missing from `root` is skipped with a reason.
  - Write `settings.local.json` with `laneGrants(repo)`, `permissions.additionalDirectories` for the lane's other repositories, and `env`: `WARPCAD_LANE_PORT` (4173 + 10 × lane number) and `CARGO_TARGET_DIR` (`<agentsDir>/cargo-target`). Ignore it through `.git/info/exclude`.
  - `withLock` must not be held while tests run.
  - **Ruling:** the plan said `withLock` "re-runs the command line under `lockf`, as `slot.mjs` does", but plan 1 built `slot.mjs` differently. `withLock` queues the way `slot.mjs` does: `lockf -k <agentsDir>/locks/state.lock /bin/cat`, held once `cat` echoes, released by closing its stdin, `WARPCAD_LOCKF` honoured. Without `lockf` it prints one warning line and runs `fn` unlocked, as the slot does (lanes are only made on the Mac).
  - **Ruling:** `create` allowed 4 lanes but only three ports were named. Ports follow `4173 + 10 × n`, so `a4` uses 4213.
- [ ] **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(build): create isolated lanes for backlog agents`.

### Task 2: Read the queue

**Files:** Create `queue.mjs` and its spec. Modify `lane.mjs` (`numbers`).

**Interfaces produced:**
- `readQueue({ root, repo = 'warpcad' }): Task[]`, where `Task = { key, id, repo, title, file, model, depends: string[], files: string[], problem?: string }`. It dispatches on `repo`: `warpcad` and `warpcad-native` read the app's roadmap, which lists both; `warpcad.github.io` and `step23mf` return `[]` until plan 3 adds their readers.
- `doneIds({ root, repo }): Set<string>`. App and native count their two `TODO/done/` folders together; the website and step23mf count only their own.
- `pickNext({ tasks, doneIds: Set<string>, claims: Claim[], skip: string[] }): { task: Task | null, passed: { id: string, why: string }[] }`
- `affectedFiles(markdown: string): string[]`, bare paths as the task file writes them
- `filesOverlap(a: string, b: string): boolean`. `Task.files` and `Claim.files` hold `<repoDir>/<path>` (`warpcad/docs/mcp.md`), compared across repositories. A path ending in `/` or holding `*` covers what it matches.
- `nextNumbers({ root, repo }): { question: string, ids: { [category: string]: string } }`, and the CLI `numbers`, which prints it as JSON for the caller's repository. Questions are one sequence: one more than the highest whole-word `Q<nnn>` in any file under `TODO/` at `main` in any repository of `REPOS`. Ids are per category: one more than the highest `<category>-<nnn>` among task file names in `TODO/` and `TODO/done/` (after an optional upper-case prefix such as `FIND-`, `DEFER-` or `M19-`), counting app and native together, and the website and step23mf each alone.

- [ ] **Step 1: Write the failing tests.**

```js
expect(affectedFiles('## Affected files\n\n- `src/a/b.js:42-97` (x)\n- The client files above\n- New: `e2e/x.e2e.js`\n\n## Proposed fix\n`src/no.js`'))
  .toEqual(['src/a/b.js', 'e2e/x.e2e.js'])
expect(affectedFiles('## Problem\nnone')).toEqual([])
expect(filesOverlap('warpcad.github.io/.vitepress/', 'warpcad.github.io/.vitepress/config.mjs')).toBe(true)
expect(filesOverlap('warpcad.github.io/scripts/check*.mjs', 'warpcad.github.io/scripts/check.mjs')).toBe(true)
expect(filesOverlap('warpcad/docs/a.md', 'warpcad.github.io/docs/a.md')).toBe(false)
```

  For `readQueue`: rows come back in Next up order; `⏳` and `⚠` rows are left out; a native row resolves to `repo: 'warpcad-native'`, key `app-io-060`, and files starting `warpcad-native/`; an uncommitted roadmap edit in the main checkout is ignored; a row linking to a missing file has `problem` set and does not throw; `model` defaults to `sonnet`.
  For `pickNext`: it skips a claimed key, a task whose files overlap a claimed task's files in any repository, an unmet dependency, an id in `skip`, and a task with a `problem`, each with a reason in `passed`. A task with no file list can be picked. **Across repositories:** with a hand-made claim `site-build-901` on `warpcad/docs/mcp.md`, `app-docs-500` on the same file is passed over, and the reason names the file and the key.
  For `doneIds`: an id done only in `warpcad-native` counts for `warpcad`; a website id never does.
  For `nextNumbers`, with Q226 in the app's `TODO/`, Q260 in the website's and `build-049` open in the website: `question` is `Q261` from every repository; the website's `ids.build` is `build-050`; an app id counts the native repository's files too.
- [ ] **Step 2:** Run the spec. Expected: FAIL.
- [ ] **Step 3: Implement.** Read through `git show main:<path>` and `git ls-tree main`, never the working tree. The queue is the `▶ Ready` rows of **Next up** in `TODO/ROADMAP.md`: they carry the file link and model, and `npm run roadmap:check` already keeps them matched to the Findings table. Prefix each task's `affectedFiles` with the task's own repository. Ignore `status: deferred`.
- [ ] **Step 4:** Run it against the real checkouts, read-only, with `root` set to `~/src/@WarpCad`. Compare the first five ids with the Findings table by eye. `numbers` gives one more than the highest question in the three repositories (Q261 on 2026-12-19).
- [ ] **Step 5:** Commit: `feat(build): pick the next unclaimed backlog task`.

### Task 3: Claim, release and stop

**Files:** Create `claims.mjs` and its spec. Modify `lane.mjs`, `scripts/todo-progress.mjs` (`step` refreshes the caller's claim) and `scripts/todo-progress.spec.js`.

**Interfaces produced:**
- `Claim = { key, id, repo, title, model, file, files, lane, branch, owner: { pid, start }, claimedAt, seenAt, state: 'working' | 'finished' | 'waiting', shas: { [repo: string]: string }, landed: string[], blockedBy?: string[] }`, stored as `claims/<key>.json`. `owner` is plan 1's `claudeProcess()`; with no `CLAUDE_PID`, `next` exits 1 saying so.
- `claimNext({ workspace, owner, skip, now }): { kind: 'resume' | 'adopt' | 'new' | 'none' | 'stopped', claim?: Claim, passed?: object[], why?: string }`
- A session's own claim matches on lane **and** repository. The lane of a main checkout is `main`, so the app's and the website's main checkouts never share claims.
- **One session per lane.** In a numbered lane, `next` exits 1 while a claim of that lane in another repository has a live owner: `lane a1 is in use by a live session in warpcad`. A dead owner gives `lane a1 has unfinished warpcad work: open the session in .agents/a1/warpcad`. Nothing is claimed either way.
- CLI `next [--skip=id,id]`, `finished` (records each changed repository's branch head in `shas`), `fail --why=<text>`, `stop --why=<text>`, `resume`

- [ ] **Step 1: Write the failing tests.**

| Test name | Assertion |
|---|---|
| `never gives one task to two sessions` | 8 real `lane.mjs next` processes started together in 8 lanes return 8 different keys |
| `returns a lane's own claim first` | A second `next` in the same lane and repository gives `resume` with the same key and a new `owner` |
| `keeps a live session's claim for ever` | Owner alive, `seenAt` 10 hours ago: not offered |
| `holds a dead session's claim for 90 minutes` | Owner dead: not offered at 89 minutes, offered at 91 |
| `adopts finished work` | A dead lane's `finished` claim returns `adopt` with its lane, branch and `shas`, before any new task. With commits in `warpcad` and `warpcad.github.io`, both are recorded and the adopting lane gets both branches |
| `restarts unfinished work on a new branch` | A dead lane's `working` claim returns `new`; the branch name differs from the old one |
| `allows one waiting task` | A lane with one `waiting` claim can claim a new task; with two it gets `none` and the blocking files |
| `two failures in a row stop every lane` | `fail` in `a1`, then `fail` in `a2`: `next` in `a3` gives `stopped` (exit 4) until `resume` |
| `a landing between failures resets the count` | `fail`, a landing, `fail`: `next` still works |
| `one session per lane` | Live `a1` claim in `warpcad`: `next` from `a1/warpcad.github.io` exits 1 with the live-session message and claims nothing |
| `does not resume another repository's work` | Dead owner, `working` claim of `a1` in `warpcad`: `next` from `a1/warpcad.github.io` exits 1 naming `.agents/a1/warpcad` |
| `main checkouts are separate` | Live `main` claim in `warpcad`: `next` in the website's main checkout gives `new` or `none`, never `resume` |

- [ ] **Step 2:** Run the spec. Expected: FAIL.
- [ ] **Step 3: Implement.** Branches are `lane/<key>-<n>`, created from freshly fetched `origin/main` in every repository of the lane. Adopting fetches each branch in `shas` from the dead lane's folder. `next` refuses to switch branches when any repository of the lane has uncommitted changes, and lists them. No branch is made in a main checkout. Tests set `CLAUDE_PID` to a process they start, and kill it for a dead owner.
  - **Ruling:** the race test needs 8 lanes, but `create` stops at 4. The limit is the CLI's; the test makes its 8 lanes with `createLanes` directly.
- [ ] **Step 4:** Run the spec. Expected: PASS. Run the 8-process test 10 times. It is skipped without `/usr/bin/lockf`.
- [ ] **Step 5:** Commit: `feat(build): claim backlog tasks through files`.

### Task 4: Decide whether a result may land

**Files:** Create `verdict.mjs` and its spec. Modify `scripts/test-progress/playwright.mjs`, `scripts/test-progress/record.mjs`, `scripts/todo-progress-lib.mjs` (typedef) and `scripts/todo-progress.spec.js`.

**Interfaces produced:**
- The e2e run record gains `failureIds: string[]`, in the same order as `failures`. Playwright's `test.id` is the id that `_e2e-rerun.json` already uses.
- Every run record gains `startedAt`, set by `createRunRecorder` when the run begins. `at` stays the finish time.
- `judge({ runs, fingerprint, since, known, passedAlone, only? }): { ok: boolean, why: string[], newFailures: string[], flakes: string[], known: string[], fixed: string[] }`
- `state/known-failures.json`: `{ unit: string[], e2e: string[], 'e2e-dev': string[] }`
- CLI `baseline`, which records the failures of the stored runs on `main`. It refuses if either stored run is partial or ran on different code.

- [ ] **Step 1: Write the failing tests** for `judge`:
  - all suites clean: ok;
  - one failure on the known list: ok, listed in `known`;
  - one failure whose id is in `passedAlone`: ok, listed in `flakes`;
  - any other failure: not ok, listed in `newFailures`;
  - a missing, partial or moved run, or one on another fingerprint: not ok, and `why` names the command to run;
  - **a run that started before `since` (when the turn was taken): not ok**, even if it is green on the same fingerprint and finished after `since`; so is a record with no `startedAt`;
  - a known failure whose project ran in this pair and did not fail: listed in `fixed`. One whose project did not run: not listed.
  - **Ruling:** Review Focus 2 said a run must start during the turn, this test said finish. Start wins: only a run started after `land begin`'s rebase tested the rebased `e2e/` and `docs/`.
- [ ] **Step 2:** Run the spec. Expected: FAIL.
- [ ] **Step 3:** Implement. Dev-only failures count like the others. The agent may re-run `test:unit` or `test:e2e:dev` once in full to clear a flake; only the pair has an automatic re-run of failed tests.
- [ ] **Step 4:** Run `npx vitest run scripts`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(testing): tell new failures from known ones`.

### Task 5: Land

**Files:** Create `landing.mjs` and its spec. Modify `lane.mjs`, `scripts/e2e-rotate.mjs` and `scripts/e2e-rotate.spec.js`.

**Interfaces produced (CLI):**
- `land begin [--wait]`: takes `locks/turn.json` (`{ lane, repo, owner, key, since }`), rebases each changed repository on `origin/main`, then squashes the branch to staged changes. With `--wait` it polls every 15 seconds until the turn is free.
- `land check`: applies the spec's table and prints the `Known-failures:` trailer lines from the existing `attestLines`.
- `land finish`: fast-forwards and releases. `land abort`: gives up the turn and keeps the work.
- `ledger --message-file=<path> -- <paths…>`: for main checkouts. Takes the turn, commits only those paths with `git commit -s -F`, and releases. If the same session already holds the turn, it keeps it.
- In a main checkout, `land begin` only takes the turn. `land finish` only checks the result, updates the rotation and the known list, and releases the claim and the turn. Neither rebases, squashes or merges there.
- `land finish` fast-forwards in `REPOS` order (`warpcad`, `warpcad-native`, `warpcad.github.io`, `step23mf`), skipping repositories the task did not change and those in `landed`.

- [ ] **Step 1: Write the failing tests.**

| Test name | Assertion |
|---|---|
| `lands a task as one commit` | `main` moves one commit, by fast-forward, with the lane's noreply address |
| `brings pictures across` | A new LFS picture has the same bytes in the main checkout |
| `keeps the owner's uncommitted edit` | An edited `ledger.md` that the task also changes: exit 3, the file's bytes and `main` unchanged, claim `waiting` with `blockedBy: ['warpcad/ledger.md']`, turn free |
| `lands beside an unrelated uncommitted edit` | The landing succeeds and the edit is still there |
| `reports a conflict and keeps the turn` | Exit 2 with the file names; `land abort` restores the branch to its commit before the rebase |
| `one landing at a time` | A second `land begin` says who holds the turn; with `--wait` it gets it after the first finishes |
| `frees a dead session's turn at once` | Owner dead: the next `land begin` succeeds, and `main` is unchanged |
| `refuses without the claim` | If another lane adopted the task, `land begin` and `land finish` both refuse |
| `refuses to finish unchecked work` | A change made after `land check` makes `land finish` refuse: any file in `warpcad-native`, `warpcad.github.io` or `step23mf`, or an app file outside `TODO/` and `chat/`. The `TODO/` and `chat/` exemption is the app's only |
| `finishes a half-landed task` | App landed, native blocked: `landed` is `['warpcad']`; the retry lands only native |
| `refuses when the main checkout is on another branch` | Error names the branch; nothing moves |
| `moves the rotation and the known list on` | After success the rotation index is one higher and `fixed` entries are gone |
| `copies the test record` | `stamp check`'s fingerprint for the main checkout matches the copied run |
| `needs no test run for bookkeeping` | A change only under `TODO/` and `chat/` needs `roadmap:check` and nothing else |
| `never rewrites a main checkout` | `land begin` and `land finish` run in a main checkout with uncommitted edits leave `git status` and the branch exactly as they were |
| `commits only the named paths` | `ledger` with one path leaves other modified and staged files as they were |

- [ ] **Step 2:** Run the spec. Expected: FAIL.
- [ ] **Step 3: Implement**, in this order inside `land finish`: confirm the turn and the claim; confirm the check still matches; for each changed repository not in `landed`, in `REPOS` order, run `git fetch <lane path> <branch>` then `git merge --ff-only FETCH_HEAD` in the main checkout and record it in `landed`; copy the run record; advance the rotation; prune the known list; reset the failure streak; delete the claim; free the turn.
  - `land check` verifies the app's stored runs through `judge`. For native it runs the fixed command `npm run check` itself, which queues for the slot.
  - Before squashing, `land begin` records each repository's branch head in the claim's `shas`, so a crash loses nothing.
  - **Ruling:** the plan moved the rotation to `.agents/state/e2e-rotation.json` "when a workspace exists", which since plan 1 includes the owner's main checkouts. When that file is missing, start from `.todo-progress/_e2e-rotation.json`'s index, so the rotation does not restart. `e2e-rotate.spec.js` passes its paths and never reads the real workspace.
- [ ] **Step 4: Test a crash at every step.** Run `land finish` in a child process that exits after step *n*, for each *n*, set by the test-only variable `WARPCAD_LAND_CRASH_AFTER`. Each time, `main` is either unchanged or exactly the landed commit, and running it again completes.
- [ ] **Step 5:** Run `npx vitest run scripts`, then `CI=true npx vitest run scripts/agents` and `WARPCAD_SLOT=1 npx vitest run scripts/agents`. Expected: PASS. Commit: `feat(build): land lane work on main one task at a time`.

### Task 6: Teach the backlog prompts

**Files:** Modify `.claude/commands/run-todos.md`, `fix-todo.md`, `test.md`, `commit.md` and `.claude/skills/run-warpcad/SKILL.md`. Each gets an **In a lane** section instead of rules scattered through the file. The existing text stays for main checkouts, except where noted.

- [ ] **Step 1: `run-todos.md`.**
  - Step 0: run `lane.mjs status`. Every later question starts with the lane's name, for example "Lane a2: …".
  - Step 2: `lane.mjs next --skip=<ids TODO/BUDGET.md says to skip>` replaces the table scan. Handle `resume`, `adopt`, `none` and `stopped`, and an exit 1 that names another folder (tell the owner to open the session there).
  - Step 4: remove the second full test run in a lane. Check the stored result with `land check` instead, and keep the diff, acceptance and VERIFY checks.
  - Failure: no stash. Commit `wip: <id>`, run `lane.mjs fail --why=…`, then mark the row `⚠` through a bookkeeping-only landing.
  - Batch: kept per lane in `.agents/state/batch-<lane>.json`. Write its row in `BUDGET.md` during the batch's last landing.
  - Milestone end: `lane.mjs stop --why="five-minute pass due for <milestone>"`, and `resume` once the owner confirms.
  - Copy in the three rules lane sessions cannot see: run `todo-progress.mjs done <id>` right after landing; use the rotating pair, not all nine projects; never run `docs:gifs` or `docs:media` to add one movie (link `scripts/docs-gifs.mjs` and say to use a separate `moviesDir`).
- [ ] **Step 2: `fix-todo.md`.** In a lane the order becomes: steps 1 to 4 and 6 with targeted specs; `git commit -m "wip: <id>"`; `lane.mjs finished`; `land begin --wait` in the background; once it reports the turn, start Step 5's full run (a run started before the turn does not count); do steps 7, 8 and the VERIFY and OWNER entries while it runs; `land check`; `/commit` with the trailer lines; `land finish`.
  - New questions and tasks are written as `Q-NEW-1` and `<category>-NEW-1`. After `land begin`, `lane.mjs numbers` gives the next free numbers, shared with the native repository and the website; replace every placeholder with them. Never number from the repository's own files.
  - One attempt at a conflict or a red test while holding the turn. After that, `land abort`, fix it, and begin again.
  - In a main checkout: run `land begin` before Step 5, so no landing changes the tree mid-run, and commit through `ledger` or `/commit` before `land finish`.
  - **Ruling:** the old order started Step 5 while `land begin --wait` might still be waiting, so the run could predate the turn and Task 4 would refuse it. The run starts once the turn is held.
- [ ] **Step 3: the others.** `test.md`: `changed` scope before landing, the pair at landing, and "passing alone is not green" does not apply to `land check`. `commit.md`: in a landing turn, `land check` replaces Step 8's gate. `run-warpcad`: in a lane, use the current folder and `npm run preview -- --port "$WARPCAD_LANE_PORT"`.
- [ ] **Step 4: Check by reading.** Give a fresh agent only the changed prompts and ask it to list, in order, every command it would run for one `sonnet` task in lane `a1`, and for a task whose landing exits 3. Both lists must match this plan. Fix the prompt, not the list.
- [ ] **Step 5:** Commit: `docs(build): run the backlog from lanes`.

### Task 7: Keep other sessions from blocking landings, and document it

**Files:** Modify `.claude/commands/owner.md`, `.claude/commands/whats-next.md`, `.claude/prompts/project-audit.md`, `.claude/prompts/architecture-audit.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `TODO/README.md`.

- [ ] **Step 1:** In `owner.md`, commit after every write with `lane.mjs ledger`, not once at the end. The closing question becomes **Start the runner (Recommended)** · **Don't start it** · **Explain more** · **Pause**. With no `.agents` folder, keep today's behaviour.
- [ ] **Step 2:** Make the same change where `whats-next.md` and the two audit prompts write to `TODO/`. The architecture audit also commits in `warpcad-native`. Any new question number comes from `lane.mjs numbers`.
- [ ] **Step 3:** Add a "Running several agents" section to `CONTRIBUTING.md`: create lanes, start a session in each (one per lane, in the repository whose backlog it runs), read `status`, clear a stop, and remove a lane by hand once `status` shows nothing unlanded. Link it from `CLAUDE.md` (Working Files) and `TODO/README.md`.
- [ ] **Step 4:** Run `npm run spdx`, `npm run roadmap:check` and `npx vitest run scripts`. Expected: PASS.
- [ ] **Step 5:** Commit: `docs(build): commit owner answers as they are written`.

### Task 8: Try it with two lanes

- [ ] **Step 1:** Land plan 2 on `main`, the same way as plan 1's Task 6.
- [ ] **Step 2:** Ask the owner about anything uncommitted in the app's `TODO/`. Commit it with `ledger` only if they say so.
- [ ] **Step 3:** With no other session testing, run `npm run test:unit`, `npm run test:e2e:full` and `npm run test:e2e:dev` on `main`, then `lane.mjs baseline`. Show the owner the list.
- [ ] **Step 4:** `npm run lanes -- create 2`. Check `status`, and one lane's commit address and grants in each of its four repositories.
- [ ] **Step 5:** Put `testing-069` and `testing-070` at the top of Next up and Findings. The owner starts a session in `.agents/a1/warpcad` and one in `.agents/a2/warpcad`, choosing the permission mode, and runs `/loop /run-todos` in each.
- [ ] **Step 6: After one batch each, report:** tasks landed; new failures on `main` (must be 0); landings that waited, and on which files; time each lane waited for the slot (`slot-log.ndjson`) against time worked; and any permission prompt that appeared. Do not add a grant to fix a prompt; list it for the owner.
- [ ] **Step 7:** Recommend a third lane only if the slot was free for at least a third of the batch. Update **Status** and **How much faster** in `parallel-agents.md` with the measured numbers.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

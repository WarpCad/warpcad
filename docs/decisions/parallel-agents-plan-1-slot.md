# Heavy-Work Slot Implementation Plan (1 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Only one heavy job (e2e, full unit suite, build, Rust compile) runs at a time on this Mac, and it runs with full workers.

**Architecture:** A wrapper, `scripts/agents/slot.mjs`, runs a command under macOS `lockf -k`, which queues waiters in order and frees the lock when its process ends. The npm scripts call the wrapper. It does nothing unless a `.agents` folder sits beside the repositories, so CI and other contributors are unaffected.

**Tech Stack:** Node 24 ESM scripts with no new dependencies, `/usr/bin/lockf`, Vitest.

**Spec:** [`parallel-agents.md`](parallel-agents.md), section 3 and rollout step 1. Plan 2 is [`parallel-agents-plan-2-lanes.md`](parallel-agents-plan-2-lanes.md). Plan 3 (the website) is written once the unfinished work in its checkout is settled.

## Global Constraints

- Build on a branch named `parallel-agents` in a separate local clone with `warpcad-native` cloned beside it, not in the owner's checkouts. Set `user.name` and `user.email` there from the main checkout's local config (the GitHub noreply address). Land by fast-forward.
- Never push. Commit with `git commit -s`. End messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Every new file carries its SPDX marker (`node scripts/spdx.mjs --fix` after `git add`). Every exported function has a JSDoc signature.
- No new dependencies. Never raise a test timeout, and never pass a bare `--reporter` to Vitest or Playwright.
- With no `.agents` folder, or with `CI` set, every command behaves exactly as it does today.
- Never kill a process the script did not start.

## Review Focus

1. **The lock holder is killed with `kill -9`.** Tested 2026-12-19: the lock frees at once but the job keeps running. The next holder must wait for that job to end. (Task 2)
2. **A command that needs the slot starts another one** (`npm run docs:media`, a native build that builds the web app). It must not wait for itself. (Task 2)
3. **The wrapped command fails or is interrupted.** The exit code must reach the caller, and Ctrl-C must stop the job, not just the wrapper. (Task 2)
4. **`.agents` exists but `lockf` does not** (Linux). The command runs, with one warning line. (Task 2)
5. **Extra arguments after `--`** (`npm run test:unit -- src/core/x.spec.js`, `npm run test:unit -- --run` in CI) must still reach the tool unchanged. (Task 4)

## Files

| File | Responsibility |
|---|---|
| `scripts/agents/workspace.mjs` (new) | Find `.agents`, the current lane and the main checkouts |
| `scripts/agents/process.mjs` (new) | Identify a process by pid and start time, and tell whether it is alive |
| `scripts/agents/slot.mjs` (new) | Run a command while holding the slot |
| `scripts/e2e-load.mjs` | Sample CPU use instead of reading the load average |
| `package.json`, `playwright.config.js`, `vitest.config.js` | Use the slot; refuse or slow down without it in a lane |
| `../warpcad-native/package.json` | Use the slot for Rust |

---

### Task 1: Find the workspace and identify processes

**Files:** Create `scripts/agents/workspace.mjs`, `scripts/agents/process.mjs`. Test: a `.spec.js` beside each.

**Interfaces produced:**
- `findWorkspace(repoDir?: string, env?: object): Workspace | null`, where `Workspace = { agentsDir: string, root: string, lane: string | null, repo: string }`. `root` holds the main checkouts, `lane` is `'a1'` or null in a main checkout, `repo` is the repository's folder name. `repoDir` defaults to this repository.
- `processStart(pid: number): string | null` (trimmed `ps -o lstart= -p <pid>`)
- `isAlive(who: { pid: number, start: string } | null): boolean`, true only when that pid is running and started at that time
- `claudeProcess(env?: object): { pid: number, start: string } | null`, from `CLAUDE_PID`

- [ ] **Step 1: Write the failing tests**, using a temporary folder tree:

```js
// layout: <tmp>/warpcad, <tmp>/.agents/a1/warpcad
expect(findWorkspace(join(tmp, 'warpcad'), {})).toEqual({ agentsDir: join(tmp, '.agents'), root: tmp, lane: null, repo: 'warpcad' })
expect(findWorkspace(join(tmp, '.agents/a1/warpcad'), {})).toEqual({ agentsDir: join(tmp, '.agents'), root: tmp, lane: 'a1', repo: 'warpcad' })
expect(findWorkspace(join(tmp, 'warpcad'), { CI: 'true' })).toBeNull()
expect(findWorkspace(join(tmpWithoutAgents, 'warpcad'), {})).toBeNull()

const me = { pid: process.pid, start: processStart(process.pid) }
expect(isAlive(me)).toBe(true)
expect(isAlive({ ...me, start: 'Mon Jan  1 00:00:00 2001' })).toBe(false) // pid reused after a reboot
expect(isAlive(null)).toBe(false)
expect(claudeProcess({})).toBeNull()
expect(claudeProcess({ CLAUDE_PID: String(process.pid) })).toEqual(me)
```

- [ ] **Step 2:** Run `npx vitest run scripts/agents`. Expected: FAIL, modules not found.
- [ ] **Step 3:** Implement both modules. A lane folder is `.agents/a<digits>`. Resolve symlinks first (`realpathSync`), because macOS temporary folders are symlinked.
- [ ] **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(build): find the agents workspace and identify processes`.

### Task 2: Run a command while holding the slot

**Files:** Create `scripts/agents/slot.mjs` and `scripts/agents/slot.spec.js`.

**Interfaces:**
- Consumes: Task 1.
- Produces the CLI `node scripts/agents/slot.mjs [--label=<name>] -- <command> [args…]`, which exits with the command's code.
- Sets `WARPCAD_SLOT=1` for the command. If that is already set, it runs the command directly.
- Writes `.agents/locks/slot.json` while held: `{ label, lane, repo, pid, start, since }`, where `pid` and `start` identify the command itself.
- Appends `{ label, lane, repo, waitedMs, heldMs, at }` to `.agents/state/slot-log.ndjson` on release.
- Exports `readHolder(agentsDir: string): Holder | null`.

- [ ] **Step 1: Write the failing tests.** Spawn the real CLI against a temporary workspace by copying `scripts/agents/` into `<tmp>/warpcad/scripts/agents/`. Skip the lock tests when `/usr/bin/lockf` is missing.

| Test name | Assertion |
|---|---|
| `runs one command at a time, in the order they asked` | Three commands that append `start`/`end` lines, started 200 ms apart, never interleave and finish in order |
| `passes the exit code through` | `sh -c 'exit 7'` gives 7 |
| `does not wait for itself` | A slot command inside a slot command finishes within 5 s |
| `waits for a job whose holder was killed` | `kill -9` the `lockf` process while its job sleeps 3 s; the next command starts only after the job ends, and prints a line naming the job's pid |
| `stops the job on SIGTERM` | After SIGTERM to the wrapper, the job's pid is gone within 2 s |
| `runs directly without a workspace` | No `.agents` folder: the command runs and no file is created |
| `runs with a warning when lockf is missing` | With the `lockf` path overridden by `WARPCAD_LOCKF=/nonexistent`: exit code passes through and stderr has one line containing `lockf` |
| `says who it is waiting for` | A waiter prints `slot: waiting for a1 (e2e, held 0 min)` |

- [ ] **Step 2:** Run `npx vitest run scripts/agents/slot.spec.js`. Expected: FAIL.
- [ ] **Step 3: Implement.** The outer process prints the waiting line if a live holder is recorded, then spawns `lockf -k <agentsDir>/locks/slot.lock node slot.mjs --inner …`. The inner process:
  1. reads `slot.json`; while it names a live process (`isAlive`), polls every second;
  2. spawns the command with inherited stdio and `node_modules/.bin` at the front of `PATH`;
  3. writes the holder file, prints `slot: acquired after <n> s`, forwards SIGINT and SIGTERM, and waits;
  4. logs, removes the holder file and exits with the command's code (128 plus the signal number if it was killed).
- [ ] **Step 4:** Run it again. Expected: PASS. Run it 5 times in a row to show that the timing is stable.
- [ ] **Step 5:** Commit: `feat(build): run one heavy job at a time`.

### Task 3: Sample CPU use instead of the load average

**Files:** Modify `scripts/e2e-load.mjs`, `scripts/e2e-load.spec.js`.

**Interfaces produced:** `sampleBusyCpus({ ms = 3000, read = cpus, sleep = sleepSync } = {}): number`, the number of CPUs busy on average during the sample. `planWorkers` uses it as its default `readLoad`. `chooseWorkers` and `waitForQuiet` do not change.

- [ ] **Step 1: Write the failing tests.**

```js
const cpu = (busy, idle) => ({ times: { user: busy, nice: 0, sys: 0, irq: 0, idle } })
const reads = [[cpu(100, 100), cpu(0, 200)], [cpu(200, 100), cpu(0, 300)]] // first CPU fully busy, second idle
expect(sampleBusyCpus({ read: () => reads.shift(), sleep: () => {} })).toBeCloseTo(1, 6)
const still = [cpu(1, 1)]
expect(sampleBusyCpus({ read: () => still, sleep: () => {} })).toBeNaN() // no time passed: unknown, so default workers
```

- [ ] **Step 2:** Run `npx vitest run scripts/e2e-load.spec.js`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. Change the printed line to `e2e load: 1.4 of 14 CPUs busy (idle), workers 7 of 7`, and update the expectations and the header comment that describe the 1-minute average.
- [ ] **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5:** Commit: `fix(testing): measure CPU use now, not over the last minute`.

### Task 4: Put the app's scripts through the slot

**Files:** Modify `package.json`, `playwright.config.js`, `vitest.config.js`, `.claude/commands/test.md`. Create `scripts/agents/guard.mjs`, `scripts/agents/guard.spec.js`, `scripts/agents/scripts.spec.js`.

**Interfaces produced:** `slotProblem({ workspace, env, argv }): string | null` in `guard.mjs`. It returns a message when the workspace is a lane, `WARPCAD_SLOT` is unset, this is not a Playwright worker (`TEST_WORKER_INDEX`), and `argv` has no `--list`.

- [ ] **Step 1: Write the failing tests.** In `scripts.spec.js`:

```js
const SLOT = /^(E2E_DEV=1 )?node scripts\/agents\/slot\.mjs --label=[a-z0-9-]+ -- /
for (const name of ['build', 'build:native', 'build-storybook', 'test:unit', 'test:e2e:headless', 'test:e2e:full', 'test:e2e:dev',
  'test:e2e:smoke', 'docs:screenshots', 'docs:screenshots:dev', 'docs:screenshots:update', 'docs:movies']) {
  it(`${name} takes the slot`, () => expect(pkg.scripts[name]).toMatch(SLOT))
}
for (const name of ['dev', 'start', 'preview', 'typecheck', 'test:e2e:next', 'test:unit:watch']) {
  it(`${name} does not`, () => expect(pkg.scripts[name]).not.toContain('slot.mjs'))
}
```

  In `guard.spec.js`: a lane without the slot gives a message containing `npm run test:e2e:headless`. A lane with it, a main checkout, a worker and `--list` each give null.
- [ ] **Step 2:** Run `npx vitest run scripts/agents`. Expected: FAIL.
- [ ] **Step 3:** Implement.
  - Prefix the listed scripts. `build:native` has two commands joined by `&&`: only its `vite build` takes the slot.
  - `playwright.config.js` throws `slotProblem(…)` when it is not null.
  - `vitest.config.js` sets `maxWorkers: 3` in a lane without the slot, so a few named specs can run beside another lane's e2e.
- [ ] **Step 4:** Run `npx vitest run scripts`, then `npm run typecheck`. Expected: PASS. Run `npm run test:unit -- scripts/agents/guard.spec.js` and confirm that only that file runs.
- [ ] **Step 5:** Update `.claude/commands/test.md`:
  - heavy commands queue, and print `slot: waiting for …` then `slot: acquired …`;
  - run them with `run_in_background`, because waiting plus running can exceed the 10-minute command limit;
  - the abort timeouts in the stage table count from `slot: acquired`;
  - the load rule now reads CPU use over 3 seconds.
- [ ] **Step 6:** Commit: `feat(build): queue heavy npm scripts for the slot`.

### Task 5: Put native builds through the slot

**Files:** Modify `package.json` and `README.md` in `warpcad-native`. Create `scripts/slot-scripts.test.mjs` there and add it to the `node --test` list in `check`.

- [ ] **Step 1: Write the failing test** (`node:test`): `check`, `ios:build`, `ios:release`, `ios:install`, `mac:build`, `android:build` and `win:build` contain `node ../warpcad/scripts/agents/slot.mjs --label=native -- `. `ios:dev`, `mac:dev` and `android:dev` do not, because they run until stopped.
- [ ] **Step 2:** Run `node --test scripts/slot-scripts.test.mjs`. Expected: FAIL.
- [ ] **Step 3:** Implement. Move the long `check` command to `check:run`, so `check` is `node ../warpcad/scripts/agents/slot.mjs --label=native -- npm run --silent check:run`. Do the same for any other script that joins commands with `&&`. Keep the pre-push hook on `npm run --silent check`. Add one README line saying why.
- [ ] **Step 4:** Run `npm run check`. Expected: the same Rust and Node results as before, plus the new test.
- [ ] **Step 5:** Commit in `warpcad-native`: `build: queue Rust builds for the shared slot`. Never push it.

### Task 6: Land it and turn it on

- [ ] **Step 1:** In the clone, run `npm run typecheck`, `npm run test:unit` and `npm run test:e2e:headless` while no other session is testing. Compare the failures with the same run on `main`. There must be no new ones.
- [ ] **Step 2:** Fast-forward `main` in both main checkouts. If git refuses because of uncommitted edits, stop and tell the owner which files.
- [ ] **Step 3:** Create `~/src/@WarpCad/.agents/{locks,state}`. From here on, sessions in the main checkouts queue.
- [ ] **Step 4: Prove it.** Start `npm run test:unit` in two terminals at once. Expected: the second prints `slot: waiting for main (unit, …)`, both pass, and `slot-log.ndjson` has two lines whose times do not overlap.
- [ ] **Step 5:** Tell the owner that it is on, and that deleting `~/src/@WarpCad/.agents` turns it off.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

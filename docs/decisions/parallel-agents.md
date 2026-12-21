# Running two or three backlog agents at once

Status: **accepted** (owner, 2026-12-19), including claim files as the coordination method and the lane
permissions below. Built 2026-12-19, for the app, native, website and step23mf. The supervised trial runs
(plan 2 Task 8, plan 3 Task 6) have not been done.

## Intent

Clear the ready backlog faster by running 2 or 3 `/run-todos` sessions at the same time, each in its own
clone, without two of them taking the same task, overloading the Mac, or putting `main` at risk.

**Asked for by the owner (2026-12-19):** 2 or 3 agents to start with; `/run-todos` updated to support it;
each agent isolated in a clone, for the backlog of each project in `~/src/@WarpCad`; a mechanism that stops
two agents swamping the machine, for example with e2e runs; GitHub issues compared but not preferred.

**Goals**

- Two or three sessions each finish tasks and land them on local `main`, with no hand-merging by the owner.
- A task is worked by one session at a time, including sessions in the ordinary checkouts.
- Heavy work runs one job at a time across the whole Mac, at full speed.
- A crashed session loses at most its own task's progress and blocks nobody for long.

**Not goals:** more than one computer, cloud sessions, more than about four sessions, pushing to GitHub,
changing how tasks are written or ordered.

**It has failed if** `main` ends up red or rewritten, the owner's uncommitted edits are lost, or the owner
spends more time untangling agents than they save.

## What is true today

Measured or read on 2026-12-19, on the owner's Mac (14 CPUs, 24 GB).

| Fact | Consequence |
|---|---|
| A local clone takes 1.1 s; a copy-on-write `node_modules` takes 4 s | Clones are cheap enough to keep one set per session |
| `warpcad-native` and the website find the app as `../warpcad` | A session needs a folder holding all the repositories side by side |
| 16 of 561 pairs of open app tasks name a file in common (6 of 34 tasks list none that could be read) | Source conflicts are rare and can be avoided when a task is picked |
| `TODO/ROADMAP.md` changed in 71 of the last 100 commits, `ROADMAP-DONE.md` in 66, the `chat/` drafts in about 60, `ACCEPTANCE.md` in 41, `OWNER.md` in 28 | These files must be edited by one session at a time |
| Question numbers (`Q226`) and task numbers (`core-131`) are the next free integer | Two sessions would pick the same one |
| App e2e uses fixed ports 5183, 5184, 5185 and 6006; the native app also starts at 5184 | Two runs cannot overlap |
| `npm run preview` and the website's server both use 4173, and the website's tests reuse a server already there | Website tests could silently test another session's app |
| One run got 1 worker of 7 because the 1-minute load average read 12.4, under a minute after its own unit tests. Its pace implied 48 minutes; recent pair runs took 6 to 7 | Load averages are too slow a signal |
| `warpcad` and `warpcad-native` set a GitHub noreply commit address in their local git config; the global address is a personal one | A plain clone would commit under the personal address |
| `build-046` exists in both the app and the website | A claim must name its repository |
| A clean pair run is rare: `main` has known failures, and the pair rotation moves on only after a clean run, so 10 of the last 17 pairs named in the runner log are the same one | Landing needs a rule for known failures, and must move the rotation itself |
| The website checkout holds 44 uncommitted paths that look like a half-built `build-048`, its first ready task | A website lane would rebuild it, then could not land |
| `warpcad-native` has no remote | Anything that relies on GitHub cannot cover it |

## Approaches

| Method | For | Against | |
|---|---|---|---|
| **Claim files on this Mac**, one session per clone | Atomic, offline, easy to read and delete; covers any session that uses the scripts | One Mac; each session checks in separately | **Chosen by the owner** |
| One coordinator session with sub-agents | One check-in, no claim races | Cannot see other sessions; one crash stops everything; a sub-agent's shell returns to the main checkout between commands | Rejected |
| Claims as git refs | Atomic; could span computers | Harder to inspect and to clear after a crash; more than one computer is not needed | Rejected |
| GitHub issues | Visible on a phone; spans computers | Assigning is not a lock, and every agent signs in as the owner; a second copy of `TODO/`; no native repository there; needs the network | Rejected |

None of these limits machine load, so the heavy-work slot below is separate from claiming.

## Design

### Words

- **Lane**: one numbered workspace (`a1`, `a2`, `a3`) and the session running in it.
- **Claim**: the record that a lane owns a task.
- **Slot**: the machine-wide permission to do heavy work. One holder.
- **Landing turn**: the permission to edit the shared files and move local `main`. One holder.

### 1. Lanes

```
~/src/@WarpCad/
  warpcad/  warpcad-native/  warpcad.github.io/     the ordinary checkouts ("main checkouts")
  .agents/
    claims/   locks/   state/                       shared by every session
    a1/  warpcad/  warpcad-native/  warpcad.github.io/
    a2/  ...
```

One command in the app repository creates or refreshes N lanes, and another prints their status. Creating a
lane:

- clones each repository from its main checkout, so `origin` is a local folder and a stray push cannot reach
  GitHub;
- copies `node_modules` (and `mcp/node_modules`) copy-on-write, and runs `npm ci` only when the lockfile differs;
- sets the commit name and the noreply address, `core.hooksPath`, and Git LFS storage;
- gives the session the permissions described under **Permissions** below;
- never copies `.env*` files or tokens.

Refreshing never discards work: a lane with uncommitted or unlanded commits is reported and left alone.

**Keeping up to date** (2026-12-21). Lanes used to stop with bookkeeping still owed to a landing that never came
(two Runner Log rows never reached the main checkout), and their clones sat on an old `main` (one lane was 49
commits behind) because only `next` fetched, and only into a task branch. Now:

- every landing, ledger commit and failure mark fast-forwards each clean clone on `main` of the landing lane and of
  every lane with no claim to the main checkout's `main` (`catchUp` and `catchUpIdleLanes` in
  `scripts/agents/claims.mjs`); a lane with a claim, or a clone with uncommitted files or commits of its own, is
  left alone;
- `lane.mjs batch end` does the same for its own lane and names the owed edits that are not on `main` yet;
- `lane.mjs ledger` works in a lane too: it commits named bookkeeping paths on the clone's `main`, rebases that one
  commit onto the main checkout's `main` if it moved, and fast-forwards the main checkout under the landing turn,
  undoing the commit if anything stops it. `/run-todos` pays every owed edit this way when a batch ends, so the
  main checkouts hold everything a lane did by the time it stops.

The owner starts a session in the repository whose backlog it should work, for example
`.agents/a1/warpcad`, and runs `/loop /run-todos`. The app's queue covers app and native tasks. The
website's queue covers website tasks, which may also change the app's `docs/`.

**Permissions** (approved by the owner, 2026-12-19). A clone does not contain the git-ignored
`.claude/settings.local.json`, so an unattended lane would stop at prompts the main checkout no longer shows.
Each lane gets the 12 grants that file holds today (read-only git, `npm run`, `npx playwright`, `npx vitest`,
`npx storybook`, the progress script, editing `BUDGET.md`) plus one for the lane command itself. That command
is the only way a lane changes anything outside its own folder. No grant covers pushing, deleting, or editing
a main checkout directly. The owner chooses the permission mode when starting each session.

The repository list is data. `step23mf` is left out for now: both of its open rows need the owner.

### 2. Claims

- `next` picks and claims in one step, under a short lock. It reads the roadmap and task files from the
  committed local `main` of the main checkout, never from a working tree or a stale clone.
- It keeps the existing order and skip rules, and also skips a task that is claimed, or whose **Affected
  files** include a file in a claimed task. A task with no readable file list can be claimed; its conflicts
  are dealt with at landing.
- A claim is keyed by repository and id (`app-build-046`, `site-build-048`) and records the lane, branch,
  files, start time and last sign of life. Native tasks share the app's numbering and its queue.
- A claim records the Claude process that made it. **While that process is alive the claim never expires**,
  however long it waits for the slot, a usage limit or the owner. Once the process is gone, the claim is held
  for 90 minutes so the lane can be reopened and carry on. Then another lane may take it.
- A finished branch whose lane has gone is landed by the next lane, not redone. An unfinished one is started
  again from `main`, and the old branch is kept.
- Landing checks that the lane still owns the claim, so a wrongly expired claim can cost duplicate work but
  cannot land twice.
- A lane that restarts finishes or releases its own claim before taking another.
- A lane has one claim in progress, plus at most one finished task waiting to land (see 4).

### 3. The heavy-work slot

- One slot for the whole Mac, held through `lockf -k`, which queues waiters in order and releases the lock
  when the holding process ends.
- **Needs the slot:** every Playwright run, the full unit suite, production and Storybook builds, docs media,
  website tests and builds, Rust compiles, simulators, and the native app.
- **Does not:** typecheck, a few named unit specs (with reduced workers), editing, and driving an already
  built app.
- It is built into the npm scripts, so sessions in the main checkouts queue too. In a lane, a direct
  `npx playwright test` without the slot stops with a message naming the right command.
- A nested command inside a holder does not queue again. Waiting prints who holds the slot and for how long.
  Test timeouts count from when the slot is obtained, not from when the wait starts.
- Where there is no `.agents` folder (CI, other contributors), commands run exactly as they do now.
- `scripts/e2e-load.mjs` keeps its worker rule but samples how busy the CPUs are over a few seconds, instead
  of reading the 1-minute load average.
- With one holder, the fixed test ports stay as they are. A lane that serves the app to look at it uses its
  own port (4183, 4193, 4203), never 4173.
- Lanes share one Cargo target folder under `.agents`, separate from the main checkout's 72 GB one, so a lane
  never overwrites a build the owner is using.
- The e2e pair rotation is shared, so lanes do not all repeat the same pair.

### 4. Landing

A task is built and tested with its targeted specs on a branch in the lane. Then, holding the landing turn:

1. Confirm the claim, and rebase the branch on local `main`.
2. Run the checks for each repository the task changed (table below), through the slot.
3. Do the shared bookkeeping: retire the task file, the roadmap files, `OWNER.md`,
   `VERIFY.md`, `ACCEPTANCE.md`, the `chat/` drafts, the native roadmap mirror and the runner log. New question
   and task numbers are assigned here; until then a lane uses a placeholder. For the app this happens
   while the tests run, because its stored result covers only `src/`. For the website it happens first, because
   its stored result covers every file.
4. Commit, then fast-forward `main` in the main checkout. A task that spans repositories lands the app first.
5. Copy the stored test result to the main checkout, so the pre-push gate recognises it. Release the turn and
   the claim.

| Repository changed | Checks at landing |
|---|---|
| App, including `docs/` only (the pages are built into Help, which e2e covers) | typecheck, full unit suite, rotating pair, dev-only specs |
| Native | `npm run check`. Checks on a built app are done in the lane, and repeated only if the rebase brought in changes to files the task touches |
| Website | `npm run build`, `npm run check`, `npm run spdx`, then `npm run test:record` |

**What may land.** A task lands when it adds no new failure. A failure is not new if it is on the list of known
failures for `main`, or if it passes when run again alone (a flake by the rule in `TODO/BUDGET.md`, and logged).
Known failures go in the commit's `Known-failures:` trailer, which the pre-push gate already accepts. The list
starts from a full run before the first lane and shrinks as tasks fix its entries; a landing never adds to it.
"Green" in this document means no new failures. The rotation moves on after every successful landing. This
changes the app's rotation and the "passing alone is not green" rule in `test.md` for landings only. The
website's gate accepts only a fully passing run, so its landings need one.

Rules:

- **`main` only ever moves by fast-forward**, as the last action. A crash before that leaves it untouched.
  Landing can be repeated safely after a crash between repositories.
- **The owner's uncommitted edits are never stashed, committed or overwritten.** If they touch a file being
  landed, git refuses the fast-forward and the task waits. The lane goes on to one more task and retries
  later. If that one cannot land either, the lane asks, naming the files.
- `/owner`, the audits and a `/run-todos` in a main checkout edit the same shared files. **They commit each time
  they write**, by path, holding the landing turn for that moment. Today `/owner` writes every few answers but
  commits once at the end, after asking, which would block landings for the whole sitting. Its closing question
  becomes only whether to start the runner. Nothing is pushed.
- **Red tests or a conflict that one attempt does not settle:** give up the turn, fix it in the lane, and queue
  again.
- The turn spans many commands, so it is a lease tied to the Claude process that holds it. It is free again as
  soon as that process is gone. A session may
  wait for the slot while holding the turn, but never for the turn while holding the slot, so the two cannot
  deadlock.
- Pictures in `docs/` are in Git LFS. Landing must bring their contents across, not only their pointers.
- Nothing is pushed.

**This replaces one check.** `/run-todos` now runs the suite twice per task: once by the agent, then again by
the loop. In a lane the landing run is the only full one. The test reporters store its result, not the agent,
and it tests the code merged with everything landed so far, which the old second run did not.

### 5. `/run-todos` in a lane

- **Batch:** the size and cap in `TODO/BUDGET.md`, counted per lane (app: 3 tasks or 3 hours; website: 5 tasks).
  Every question starts with the lane's name.
- **Failure:** the branch stays in the clone and the claim is released, so there is no stash. The row is marked
  `⚠` through a landing turn that changes only the roadmap. Two failures in a row **across all lanes** stop
  every lane, because that points to a broken `main`.
- **Milestone end:** no lane starts a task in the next milestone until the owner's five-minute pass is done.
- **Runner log:** one row per lane per batch, written during a landing turn.
- **Saved rules:** Claude's memory is stored per folder, so lane sessions do not see it. The rules they need go
  into the prompt: mark the task done after the commit, use the rotating pair only, and never run
  `docs:gifs` or `docs:media` to add one movie.
- **Progress display:** lanes write their progress where the existing mod reads it.
- **In a main checkout** `/run-todos` still works one task at a time as today, and takes claims, the slot and
  the landing turn like any other session.

The website's `/run-todos` and `/fix-todo` get the same changes. The scripts live in the app repository only;
the others call them through `../warpcad`.

## How much faster

An estimate, not a measurement. A full check takes about 10 minutes of the slot (unit 77 s, pair 6 to 7 min,
dev-only specs about 40 s, builds). Recent tasks took 25 to 70 minutes. At 45 minutes a task, three lanes need
the slot for about 30 of every 45 minutes. At two full checks per task they would need 60, so a third lane
would add nothing. Three lanes also use the Claude usage limit about three times as fast.

## Rollout

1. The slot and the CPU sampling, which help every session even without lanes.
2. Lanes, claims and landing, tested on throwaway repositories.
3. The app's prompts. Commit what is uncommitted in the app's `TODO/`, do the full run that starts the list of
   known failures, then run two app lanes for one batch each. `testing-069` and `testing-070` (specs that fail
   under load) go first.
4. A third lane, if the slot was free often enough. The scripts record how long each lane waited for it.
5. The website's prompts and lanes, once the unfinished work in its checkout is committed or dropped by the
   session or person that owns it. Lanes never touch it. Only two website tasks are ready today, so one lane is
   enough.

## How it is checked

- Many processes calling `next` at once never get the same task.
- Two heavy commands started together run one after the other. Killing the holder frees the slot.
- A claim held by a live session that has been silent for hours is not taken.
- A session killed at each landing step leaves `main` either unchanged or fully landed.
- A landing that adds a docs picture leaves the real image in the main checkout.
- A landing that meets an overlapping uncommitted edit leaves that edit byte for byte as it was.
- A lane's commits carry the noreply address.
- CI and a checkout with no `.agents` folder behave as they do now.
- A landing with a new failure is refused; one with only known failures lands and names them.
- The two-lane trial lands six tasks with no new failures on `main` and no hand-merging.

## Left to the builder

Script names and file formats, lock file layout, how a long wait fits the Bash tool's 10-minute limit, how LFS
contents are shared, the length of the CPU sample, and the wording of the prompts. The 90 minutes above
is a starting value.

## Revisit when

- Lanes spend more time waiting for the slot than working.
- A second computer or cloud sessions are wanted: use claims as git refs.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

# Run the TODO Backlog (Fixed Batch + Go/No-Go)

Works through `TODO/ROADMAP.md` in dependency order, one finding/feature at a time via
`/fix-todo`, paced by a **fixed task-count batch with an explicit check-in** —
see `TODO/BUDGET.md`'s own header for why this replaced the previous attempt's
token-window-estimation scheme (it never tracked real usage and needed its own
calibration constant raised twice in three days while still being wrong).

**Intended invocation: `/loop /run-todos`** (no interval — self-pacing dynamic mode).
Each firing is one tick: check whether the current batch has room, run at most one
TODO if it does, either continue the batch or stop for a check-in. Do not batch
multiple TODOs into one tick — that's `/fix-todo`'s own rule (never batch ids into one
invocation) and it applies here too.

Running `/run-todos` once, outside a loop, does exactly one tick and stops.

**Every tick starts with `node scripts/agents/lane.mjs status`.** When it says `You are in lane a<n>`, the
**In a lane** section below replaces the parts of Steps 0 to 6 it names. Read it before Step 0.

**Every run starts by printing the planned order of everything it expects to do** (Step
0.5) and then goes straight on — the user reads it and interrupts if they disagree.

---

## Standing authorization note — read this before the first run

Starting `/loop /run-todos` is the "scheduled routine the user created specifically to
run `/fix-todo` end-to-end" that `/fix-todo` Step 9 requires before it will skip the
live commit confirmation. Once a batch is running, every task it completes within that
batch gets committed automatically — you will not be asked to confirm each one. But the
batch itself is bounded (see `TODO/BUDGET.md`'s Config) and **always stops for an
explicit human go/no-go at the end of every batch** — this is not an unbounded
autonomous loop the way the previous attempt's was. `/fix-todo` Step 9 still prints the
full commit message, social-post drafts, and the `TODO/VERIFY.md` entry it wrote — but
since Step 4 below runs `/fix-todo` inside a per-tick isolated agent, that printed
output lands in the agent's own transcript, which isn't otherwise visible to the user.
Step 4 requires the agent to report the commit message, social drafts, verification
notes, and the Step 6 acceptance-scenario PASS/FAIL report back, and requires this loop
to print them itself before moving on — so the transcript stays the record, same
guarantee as before, just relayed through one more hop. If you want to review before
every commit, don't run this as a loop — invoke `/fix-todo <id>` by hand instead.

---

## Progress files (a mod reads these)

A Claude Code mod shows live progress from `.todo-progress/*.json`, written by
`scripts/todo-progress.mjs`. The loop owns two writes; the `/fix-todo` agent owns the
per-step ones (its own "Progress reporting" section):

- Whenever the batch count changes (Step 1, Step 5): `node scripts/todo-progress.mjs
  batch <done>/<size>`.
- Immediately before spawning an agent (Step 4): `node scripts/todo-progress.mjs step
  <id> 1 --model=<tier> --note="starting"`, so the mod shows the TODO the moment it's
  picked, not once the agent gets around to it.
- If a tick stops on a failure: `node scripts/todo-progress.mjs step <id> <n>
  --state=failed --note="<why>"` so the mod shows red instead of a stale "running".

---

## In a lane

Lanes are the folders `~/src/@WarpCad/.agents/a1` to `a4`, each holding a clone of every WarpCad repository, so two
or three `/run-todos` sessions can work at once (`docs/decisions/parallel-agents.md`). `lane.mjs` below means
`node scripts/agents/lane.mjs`, run from this folder. Its exit codes: **0** done, **1** error (the message is on
standard error), **2** rebase conflict, **3** waiting on the owner's uncommitted edits, **4** every lane is stopped,
**5** nothing eligible, **6** new test failures.

### Step 0: where this session is

`lane.mjs status` prints `You are in lane <lane>, repository <repo>.`, then each lane's clones, the slot, the
landing turn, every claim, and `running` or `stopped: <why>`.

- **`lane a<n>`**: this section applies. **Every question this loop asks starts with the lane's name**, for example
  "Lane a2: two tasks are waiting on your edits…", because the owner answers several lanes at once.
- **`lane main`**: the owner's main checkout, with `.agents` beside it. The steps stand as written, with three
  changes, so that no lane takes the same task and no landing moves `main` under a test run: Step 2 takes its task
  with `lane.mjs next` (the table below; there is no branch), `/fix-todo` takes the landing turn (its **In a lane**
  section, last part), and a failure runs `lane.mjs fail --why="<one line>"` (in the background, as below) after the
  stash, instead of BUDGET.md's own `⚠` edit and commit. `fail` marks the rows itself and commits only
  `TODO/ROADMAP.md`. If it prints that the mark is owed, make it by hand once the roadmap is free, all four parts at
  once: the Next up row's state becomes `⚠ Failed …`; the task's **All open work** row and its **Findings (open rows)**
  row (`` | `<id>` | ``) each get a leading `⚠`; and the `[Findings](#findings-open-rows)` summary row's "N queued"
  count drops by one, so that `npm run roadmap:check` still passes. Run `npm run roadmap:check`, then commit with
  `lane.mjs ledger --message-file=<file> -- TODO/ROADMAP.md`.
- **Exit 1, `lane: no agents workspace here`**: no `.agents` folder. Skip this whole section.

### The batch (replaces Step 1's reading of the Runner Log)

The batch is counted per lane, by `lane.mjs batch`, which keeps it under `.agents/state/` (outside the lane, where
this session may not write files). Size and cap come from `TODO/BUDGET.md` Config as before (the app: 3 tasks or 3
hours per lane). `lane.mjs batch` alone prints it, or `null`:

```json
{ "lane": "a2", "startedAt": "2026-12-19T10:00:00.000Z", "size": 3, "capHours": 3,
  "done": ["ui-201"], "waiting": ["io-063"], "failed": [{ "id": "ui-199", "why": "…", "branch": "lane/app-ui-199-1" }],
  "owed": ["Runner Log row for lane a2's batch from 2026-12-18T09:00:00.000Z"], "endedBecause": null }
```

Each change is one command, which prints the batch after it:

| When | Command |
|---|---|
| No batch, or `endedBecause` is set: a new batch | `lane.mjs batch start --size=<n> --cap-hours=<h>` (what is `owed` carries over) |
| A task landed | `lane.mjs batch done --id=<id>` (also takes it off `waiting`) |
| A landing waited (exit 3) | `lane.mjs batch waiting --id=<id>` |
| A task failed | `lane.mjs batch failed --id=<id> --why="<one line>" --branch=<branch>` |
| Bookkeeping is owed to the next landing | `lane.mjs batch owe --what="<what to edit>"` |
| The landing that carried the `owed` entries landed | `lane.mjs batch paid` |
| The batch ends | `lane.mjs batch end --because="<why>"` |

Otherwise apply Step 1's limits to `done` and `startedAt`.

**The Runner Log row** in `TODO/BUDGET.md` is written during the batch's last landing, since a lane changes shared
files only while holding the landing turn. When the task about to start would be the batch's `size`-th, tell its
agent to add this batch's row (start, end, ids, how it ended, "lane a2") in its Step 8 diff. A batch that ends any
other way (the cap, `none`, `stopped`, a failure) runs `lane.mjs batch owe --what="Runner Log row for lane a2's
batch from <startedAt>"` before `lane.mjs batch end`.

**Owed bookkeeping** rides on this lane's next landing within the batch: pass every `owed` entry to the next
task's agent, which makes those edits in its Step 8 diff, then run `lane.mjs batch paid` once that task lands.

**When the batch ends, nothing stays owed.** The owner's main checkouts must hold everything a lane did by the time
it stops, so straight after `lane.mjs batch end` (which prints `not on main yet: <n> owed edit(s)` when there are
any), pay them yourself with no task to carry them:

1. This clone is on `main` with nothing uncommitted (`batch end` brought it up to the main checkout's `main`).
2. Make every `owed` edit here, such as the Runner Log row in `TODO/BUDGET.md`; for a roadmap mark, run `npm run
   roadmap:check` after it.
3. Write the commit message to a file outside the clone, then `lane.mjs ledger --message-file=<file> --
   <paths>`. It takes the landing turn for a moment, commits the paths on this clone's `main`, moves the commit onto
   the main checkout's `main` if that has moved, and fast-forwards the main checkout, which then holds the edits.
4. `lane.mjs batch paid`.

If `ledger` exits 1, nothing was committed and the edits are left uncommitted here. When it names the owner's
uncommitted edits to the same file, drop yours (`git checkout -- <paths>`), keep them owed, and name them in the
check-in; when it names a conflict, drop yours, run `git merge --ff-only origin/main`, and redo them once. An
uncommitted file left in the lane stops `next`, so never leave one behind. List what is still owed at every
check-in.

### Step 2: take a task with `lane.mjs next` (replaces the table scan)

Run `lane.mjs next --skip=<ids>`, where `<ids>` are the ids `TODO/BUDGET.md` says to skip (such as `testing-045`) and
the ids this batch failed, comma-separated. Leave out `--skip` when there are none. It fetches, picks the first
eligible `▶ Ready` row of **Next up** on the owner's `main`, claims it, and puts every clone of the lane on its
branch. It prints JSON: `kind`, and for a task `claim` (`id`, `key`, `title`, `model`, `file`, `files`, `branch`,
`state`, `shas`, `landed`), `passed` (each id passed over and why), `why`, `from`, `blockedBy`, `retry`.

| Exit and `kind` | What it means | What to do |
|---|---|---|
| 0, `new` | A new task; `claim.branch` was made from `main` in every clone | Step 3, then Step 4: "build and land" |
| 0, `resume`, `claim.state` is `working` | This lane's task from an earlier session; its work is on the branch and in the tree | Step 4: "resume, then build and land" |
| 0, `resume`, `claim.state` is `finished` | Built and committed; only the landing is left. With `retry: true` it waited on the owner's edits, which are now gone | Step 4: "land a finished task" |
| 0, `adopt` | A dead lane's finished task (`from` names the lane), now on this lane's branch | Step 4: "land a finished task" |
| 5, `none`, no `blockedBy` | Nothing is eligible now; `passed` says why for each row | Close the batch (`blocked on open dependencies`), then Step 6 |
| 5, `none`, with `blockedBy` | Two of this lane's tasks wait to land on the owner's uncommitted edits to those files | Ask (below) |
| 4, `stopped` | Every lane is stopped; `why` says why | Step 6, "Stopped" (below) |
| 1, `lane a2 has unfinished <repo> work: open the session in .agents/a2/<repo>` or `lane a2 is in use by a live session in <repo>` | This lane belongs to a session in another repository's folder | Stop. Ask: "Lane a2 has work in `<repo>`. Open the session in `.agents/a2/<repo>` instead", options **Pause**, **Explain more** |
| 1, `… needs every repository of the lane committed; uncommitted: <files>` | Files are left in the lane with no task to hold them | Change nothing. Ask with the files named, options **Pause**, **Explain more** |
| 1, anything else | An error | Report the message; ask with **Pause**, **Explain more** |

**`none` with `blockedBy`**: ask "Lane a2: <keys> are finished but cannot land, because you have uncommitted edits to
<files>, which they also change. Commit or drop those edits, and this lane lands them." Options **Done, retry
(Recommended)**, **Explain more**, **Pause**. On **Done, retry**, go back to Step 2: `next` offers each as `resume`
with `retry: true`.

Step 0.5's preview follows the same order as `next`: the `▶ Ready` rows of **Next up**, top to bottom (in a lane and
in `lane main` alike). Other lanes take rows from the same queue, so it is this lane's best case. Step 0.1's pair
comes from one rotation that every lane shares.

### Step 4 in a lane

Brief the agent as Step 4 says, and add:

- "You are in lane a2, in `<this folder>`. Run `/fix-todo <id>` by its **In a lane** section." Paste the `next`
  JSON, and say which of the three it is: **build and land**, **resume, then build and land**, or **land a finished
  task**. Add any `owed` entries, and the Runner Log row when this is the batch's last task.
- The `model` is `claim.model`. A `model: opus` task splits as before: the Opus half does sub-steps (1) and (2) and
  leaves its work uncommitted; the Sonnet half does the rest, landing included.
- "`main`'s known failures (`.agents/state/known-failures.json`, named by `land check` in its `Known-failures:`
  lines) are not red: not a red baseline, and not a failure of this task." 
- Ask it to report the output of `lane.mjs land check` and of `lane.mjs land finish` word for word, with what Step
  4 already asks for.

**Verify without a second full run.** In a lane the landing run is the only full one, and `land check` has already
judged it: a full unit, pair and dev-only run that started inside the landing turn, on the code that landed. A second
run would test the same code and hold the slot every lane waits on. So, instead of the `force` re-run:

- **The check**: the report must show `land check` passing (a line per repository, such as `warpcad: tests count
  for this landing…` or `warpcad-native: npm run check passed`, then the `Known-failures:` lines or `no
  Known-failures: trailer is needed`) and `land finish` printing `<key> landed in <repositories>; the turn is free`.
  A task whose code changed must show `tests count`, not `only TODO/ and chat/ changed`. Without both, the task has not landed: run `lane.mjs status` and read the claim.
- **The diff**: after landing the lane is back on `main`, and the task's branch head is the landed commit. Run
  `git show --stat <claim.branch>`, and `git -C ../warpcad-native show --stat <claim.branch>` when native changed.
  Compare with **Affected files** as before.
- The acceptance-scenario report and the `TODO/VERIFY.md` entry are checked as before, and printed as before.

**The landing waited (`land finish` exited 3).** Not a failure: the owner has uncommitted edits to a file the task
changes, and nothing of theirs was touched. Run `lane.mjs batch waiting --id=<id>`, not `done`, and go on to Step 2.
`next` offers it again once those files are committed or dropped.

### A failure in a lane (replaces `TODO/BUDGET.md`'s stash and skip)

When the agent stops without landing, on a failure it could not settle or on a question:

1. If `lane.mjs status` shows the landing turn held by this lane, run `lane.mjs land abort`. It undoes a stopped
   rebase, puts squashed work back as commits, and frees the turn for the other lanes.
2. **No stash.** In each clone with changes (`git status`, and `git -C ../warpcad-native status`), run `git add -A`
   and `git commit -s -m "wip: <id>"`, so the branch keeps the work.
3. `lane.mjs fail --why="<one line>"`, **with `run_in_background`**, then wait for it to end: it may wait up to five
   minutes for the landing turn. It releases the claim, keeps the branch, puts the lane back on `main`, and marks the
   task on the owner's `main` itself, holding the landing turn for that moment: the Next up row's state becomes `⚠ Failed …`; the task's **All open work** row and its **Findings (open rows)**
   row (`` | `<id>` | ``) each get a leading `⚠`; and the `[Findings](#findings-open-rows)` summary row's "N queued"
   count drops by one, so that `npm run roadmap:check` still passes. It
   prints `<id> is marked ⚠ in TODO/ROADMAP.md on main`. If it prints `the ⚠ mark for <id> was not made (<why>):
   it is owed to the next landing` instead (the owner was editing the roadmap, or the turn stayed busy), nothing
   was changed, and `lane.mjs next` passes over the task in every lane until its row is no longer `▶ Ready`
   (`lane.mjs status` lists it as `failed: …`): run `lane.mjs batch owe --what="<id>: mark it failed (Next up ⚠ Failed <date>, branch <branch> in
   lane a2; ⚠ on its All open work and Findings rows; summary queued count minus one), then npm run
   roadmap:check"`. If it prints `two failures in a row: every lane is stopped until lane.mjs resume`, the failure
   question in Step 6 is this lane's to ask.

   **A task already partly on `main`** (`fail` exits 1 with `<key> is already on main in <repositories>, so it
   cannot be given up`): its other half must land, and `next` will keep offering it. Run `lane.mjs stop
   --why="<key> is on main in <landed> but the rest cannot land: <one line>"`, which stops every lane, since `main`
   holds half a task. Then ask: "Lane a2: <key> landed in <landed>, but its <other repositories> half cannot land:
   <why>. Every lane is stopped. Land or revert that half by hand, then answer." Options **Done (Recommended)**:
   run `lane.mjs resume`, then Step 2 (`next` resumes the task and lands the rest, or offers new work if you
   finished it), **Explain more**, **Pause**. Skip steps 4 and 5 for it.
4. `lane.mjs batch failed --id=<id> --why="<one line>" --branch=<branch>`, and add the id to `--skip` for the rest
   of the batch.
5. `node scripts/todo-progress.mjs step <id> <n> --state=failed --note="<why>"`, and copy the agent's report or
   question into the check-in.

### Step 5 in a lane

Run `lane.mjs batch done --id=<id>` (and `lane.mjs batch paid` if this landing carried the `owed` entries) instead of
writing `TODO/BUDGET.md`, then `node scripts/todo-progress.mjs batch <done>/<size>`.

### Step 6 in a lane

Every question starts with "Lane a2:". The check-in also names `waiting`, `failed` and what is still `owed`.

- **The Runner Log row reaches main before a wakeup, by `ledger`, never as a loose edit.** The rule at the end of
  Step 6 ("never schedule a wakeup without first appending the Runner Log row") holds in a lane through **When the
  batch ends, nothing stays owed** above: the row lands with the batch's last task, or by `lane.mjs ledger` right
  after `batch end`. Never leave `TODO/BUDGET.md` edited and uncommitted in the lane, since that stops `next`.
- **Before any check-in or wakeup, confirm the main checkouts are current.** `lane.mjs status` shows each of this
  lane's clones on `main` with no unlanded commits, and `lane.mjs batch` shows `owed` empty (or says why each entry
  could not land). Anything else goes into the check-in as the first line.

- **Milestone end.** When the task that closes a milestone has landed, run `lane.mjs stop --why="five-minute pass
  due for <milestone>"` before asking, so no lane starts the next milestone's work. Ask Step 6's question. On
  **Done, continue** or **Continue without it**, run `lane.mjs resume`. On **Defer**, leave it stopped.
- **Stopped** (`next` exited 4). The lane that stopped every lane asks: the milestone question above, or, after
  `two failures in a row`, Step 6's failure question. On an answer that carries on, run `lane.mjs resume`. Any other
  lane only reports `stopped: <why>` from `lane.mjs status` and schedules a check-back (`delaySeconds: 1800`,
  `noop: true`), so the owner is not asked the same thing once per lane.

### Rules a lane session cannot see

Claude's saved memory is kept per folder, so a session in a lane does not have the owner's rules from the main
checkout. These four go into every agent brief:

1. **Mark the task done right after it lands**: `node scripts/todo-progress.mjs done <id>`, straight after `land
   finish` prints `landed`, before reporting. Otherwise the progress mod shows it running for hours.
2. **E2E uses the rotating pair**: `npm run test:e2e:headless`, two projects, and the report names the pair. Never
   ask for the touched specs on all nine projects. `npm run test:e2e:full` is for a milestone's last task only.
3. **Never run `npm run docs:gifs` or `npm run docs:media` to add one movie.** `convertMovies` in
   [`scripts/docs-gifs.mjs`](../../scripts/docs-gifs.mjs) re-encodes every recording in `.docs-movies/`, which
   rewrites tracked GIFs and deletes any that run over the size budget. Record with `npm run docs:movies --
   e2e/docs/<spec>.docs.js`, copy only the wanted `<name>.webm` and `<name>.json` into a separate folder, and
   convert that folder alone, as its own `moviesDir`:
   `node --input-type=module -e "import { convertMovies } from './scripts/docs-gifs.mjs'; console.log(convertMovies({ moviesDir: '<folder>', outDir: 'docs/media', root: process.cwd() }))"`.
   Editing a `*.docs.js` makes all of that spec's movies stale, so re-record those, and only those.
4. **File a new task only over the filing bar** (`TODO/README.md`, "The filing bar"; owner, 2026-12-27). A
   leftover of the task's own fix, a rate from random shapes, a size nobody types, a window smaller than the test
   sizes, wording, or a test that failed once is one line in `TODO/NOTICED.md`, not a task. If the report names more
   than one new task, read each against the bar before the landing and have the agent move what falls short.

---

## Step 0 — Start cold

Same discipline as `/fix-todo`'s Notes section: treat this tick as a fresh invocation
even if it's the same conversation as a previous tick minutes or hours ago. Re-read
`TODO/BUDGET.md`, `TODO/ROADMAP.md`, `TODO/ACCEPTANCE.md`, and the `TODO/` directory
listing fresh — never reuse a "next id" or batch-progress conclusion computed on an
earlier tick. Repo state can have moved (a manual commit, another session) even when
nothing in this conversation looks like it changed.

`/loop`'s self-pacing keeps this session's conversation alive across ticks (so context
and prompt caching persist) — "start cold" here means *re-verify facts from files*, not
*discard the process*. If the loop has been running long enough that context has been
auto-compacted more than once or twice, that's fine and expected; don't try to prevent
it.

### Step 0.1 — Rotation check (first tick of a run only)

The e2e stage rotates through pairs of engine-viewport projects (see `.claude/commands/test.md`,
"Scope"). Run `npm run test:e2e:next` once and quote the pair in the first Runner Log line. There
is nothing to ask: a clean pair run is a green run. Tell each fix-todo agent to use `/test`'s
default scope (`changed` when the task stays in one area, else the rotating pair) and to report
the scope and pair that ran. Use `test:e2e:full` for a
milestone's last task, and for any `force` verification that needs all nine.

If a stale `.test-fast` marker file exists from the retired fast mode, delete it; the config no
longer reads it.

---

## Step 0.5 — Print the planned order (never stops the run)

The user wants to know what to expect before the loop starts working, and will interrupt
if they see something they don't like. So **print the plan, then carry straight on to
Step 1 in the same tick — no question, no pause, no go/no-go on the plan itself.** (The
end-of-batch check-in in Step 6 is unchanged; this is only a preview.)

Print it on the **first tick of a session** (nothing in this conversation has printed a
plan yet) and on **the first tick of every new batch** (Step 1's "no in-progress batch"
case). On any other tick, print nothing here beyond the usual one-line "next up".

How to build it — a dry run of Step 2, writing nothing:

1. Read `TODO/ROADMAP.md`'s milestone tables in file order and each open id's
   `TODO/*-<id>-*.md` frontmatter (`depends`, `model`). **Where `.agents` exists** (Step 0 of **In a lane** printed
   `You are in lane …`, `main` included), read the `▶ Ready` rows of **Next up** top to bottom instead, the order
   `lane.mjs next` takes them in.
2. Simulate the scan: repeatedly take the earliest not-`✅` id whose `depends` are all
   done *or already placed earlier in this plan*, append it, and treat it as done. Keep
   going until nothing more is eligible. This is exactly the order Step 2 will produce
   if every task succeeds.
3. Print a numbered list, one line per id: `n. <id> — <title, shortened> (<model>,
   <milestone>)`. Then mark, inline, where the run will **pause or change character**:
   - a `── batch check-in ──` line after every **Batch size** tasks (from
     `TODO/BUDGET.md` Config), counting from the current batch's progress;
   - a `── milestone ends: free-form human pass owed ──` line after the last open row
     of each milestone (Step 3's rule), since the loop pauses there;
   - a `⚠` suffix on any id that is `model: opus` (it splits into two agents), touches a
     subsystem a closed finding was filed against, or is flagged as needing a human.
4. After the list, print **Blocked** (ids with a dependency that nothing in the plan
   satisfies, and what they wait on) and **Skipped** (anything unscheduled / reserved
   with no file), so nothing open is missing from the output unexplained.

Keep it to one screen's worth: if the plan is longer than ~40 ids, print the first ~25
in full and then a compressed tail (`… 18 more: M9 ×3, M10 ×2, Findings ×1, M11 gears
×12`) grouped by milestone. Never ask whether to proceed.

---

## Step 1 — Check whether the current batch has room

Read `TODO/BUDGET.md`'s **Config** (batch size, wall-clock cap) and the most recent
**Runner Log** row that doesn't show `ended because` filled in yet (an in-progress
batch), if any.

- **No in-progress batch** (last row is complete, or the log is empty): this tick
  starts a new batch. Record the current UTC time as the new batch's start. Go to
  Step 2.
- **An in-progress batch exists**: count how many ids it's completed so far and check
  the elapsed wall-clock time since its start.
  - If it's already at or past **Batch size** tasks, or past the **Hard wall-clock cap**:
    close the batch (fill in `ended because` and the end time) and go to Step 6 for the
    check-in — don't start another task this tick.
  - Otherwise, continue the in-progress batch. Go to Step 2.

---

## Step 2 — Pick the next candidate TODO

Find the earliest not-`✅` id in `TODO/ROADMAP.md`'s milestone tables whose `depends`
(from the corresponding `TODO/*-<id>-*.md` file's frontmatter) are all `status: done`.
Skip and continue past any id that's blocked on an open dependency — don't stop the
scan at the first blocked one. Only rows of a milestone table count: the summary tables
(Next up, All open work, Status summary) are never scanned, and held or deferred work
is written as list items so it is never a candidate. Skip any row marked `⚠` (parked
after a failed run) and any id whose file has `status: deferred`.

- **If an eligible id is found**, continue to Step 3.
- **If every remaining id is blocked** (backlog non-empty but nothing is currently
  runnable): close the current batch (`ended because: blocked on open dependencies`)
  and go to Step 6 with a 1-hour check-back rather than stopping indefinitely — deps
  may resolve from outside this loop.
- **If there are no remaining ids at all** (`TODO/ROADMAP.md` has no open rows left; closed rows live in `TODO/ROADMAP-DONE.md`):
  close the batch (`ended because: backlog empty`), go to Step 6, then call
  `ScheduleWakeup` with `stop: true` after reporting — the backlog is finished, don't
  keep ticking.

---

## Step 3 — Check the milestone-boundary rule before running

If the candidate id from Step 2 is the **last remaining task in its milestone** (every
other row in that milestone's block is already `✅`), running it will complete the
milestone. That's fine to do — but per `CLAUDE.md`'s Verification section, completing
a milestone requires a five-minute human free-form pass at the reference viewports
before the *next* milestone's work starts. Note this now (you'll act on it in Step 6)
rather than discovering it after the fact.

---

## Step 4 — Run exactly one TODO, in an isolated agent

Every id runs in fresh `Agent` tool call(s), never inline in this loop's own
conversation — regardless of the TODO's `model` field. This is what keeps this
conversation's context from accumulating tick over tick across a long `/loop
/run-todos` run. It's a `/run-todos`-specific concern: `/fix-todo` invoked directly by
a user still runs in that user's own conversation, unchanged — see `/fix-todo` Step 4's
own note on why its opus-delegation sub-step doesn't also fire here.

Before spawning, read the chosen TODO file's frontmatter `model` field (default
`sonnet` if absent, same default `/fix-todo` Step 2 uses). "Isolated context" and
"model tier" are two independent choices: every tick is isolated; the `model` field
says who writes the code (see `TODO/README.md`'s Model field section).

- **`model: sonnet`** — one agent at `sonnet` runs all of `/fix-todo`.
- **`model: opus`** — **split the run; Opus only writes code.** Everything else in
  `/fix-todo` (preflight, test runs, docs page, retirement, roadmap, commit, social
  drafts) is bookkeeping that Sonnet does as well for a fraction of the price, and an
  Opus agent that does all of it pays Opus rates to read test logs.
  1. **Opus half** — agent at `opus`, briefed to do `/fix-todo` Steps 1-2 and Step 4
     sub-steps (1)-(2) *only*: write the failing tests, confirm they fail for the right
     reason, implement the minimum fix. **Leave everything uncommitted in the working
     tree**, run only the targeted specs, report files touched + the targeted test
     output, and stop.
  2. **Sonnet half** — a second agent at `sonnet`, briefed to resume at `/fix-todo`
     Step 4 sub-step 3 (it can see the Opus half's work with `git diff`/`git status`),
     through Step 9. Paste the TODO's sections into both briefs. If the Sonnet half
     finds the implementation itself is wrong (not just a test needing a tweak), that's
     the `/test` escalation ladder's Opus-once hop — spawn a fresh Opus agent for just
     that fix rather than editing a geometry/numerics change at Sonnet.

Spawn one `Agent` tool call, foreground (its result gates Step 5 — the Runner Log entry
needs its outcome):

- `subagent_type: "claude"`
- `model`: per the split above (`"sonnet"`, or `"opus"` for the Opus half only)
- prompt — brief it like a handoff, not a summary, matching how `/fix-todo`'s own
  Step 4 opus-delegation already briefs its agent:
  - Tell it to run `/fix-todo <id>` end to end, through its own Step 9 commit (per
    the standing-authorization note above) — don't shortcut its preflight, RED/GREEN,
    Step 6 acceptance-scenario re-drive, or verification steps just because this is
    automated. The acceptance-scenario re-drive is not optional here just because the
    loop is unattended — it's the check that most needs to survive automation intact.
  - Paste the TODO's full **Problem**/**Goal**/**Affected files**/**Proposed
    fix**/**Testing** sections verbatim so the agent isn't re-deriving them from a
    filename.
  - State the RED/GREEN order: write the failing test(s) the Testing section
    describes first, confirm they fail for the right reason, then implement the
    minimum fix, then re-run the full suite, then drive the relevant
    `TODO/ACCEPTANCE.md` scenarios via the `run` skill per `/fix-todo` Step 6.
  - Tell it explicitly that it *is* the `/run-todos` Step 4 isolated agent, so when it
    reaches `/fix-todo`'s own Step 4, it should skip that step's opus-delegation
    sub-check entirely and just do its assigned half directly at this agent's own model
    tier — that sub-check exists only for a user invoking `/fix-todo` directly.
  - Tell it that all test runs go through `/test` (Haiku does the running; the agent only
    reads the compact report), and to follow `/test`'s escalation ladder on red.
  - Tell it that **nobody is there to answer**. It must not stop to ask anything it can drive or decide
    reversibly (`/fix-todo`, "Finish the task" at the top). It finishes the task, puts what truly needs the owner
    into `TODO/OWNER.md` as items in that file's format, and reports how many items it added and their codes.
  - Tell it the **filing bar** (`TODO/README.md`): a new task only for what the owner asked for, a serious fault a
    person would meet in ordinary use, or a test that failed in three landings. The rest is a line in
    `TODO/NOTICED.md`. It reports how many tasks it filed and how many lines it noted.
  - Tell it to report back: which files it touched, the final test output (all
    stages, not just the targeted tests), the Step 6 acceptance-scenario PASS/FAIL
    report in full, and — since Step 9's commit happens inside this agent and its own
    transcript isn't otherwise visible — the full commit message, both social-post
    drafts, and the complete `TODO/VERIFY.md` entry it wrote (if any), all as printed
    in its own Step 9.

When it finishes (whether it completed normally, already turned out to be done, or hit
a preflight failure and stopped per its own Step 3 rules), **verify independently
before trusting its summary** — delegation doesn't relax this, but verifying is cheap if
done in the right order, because this loop's context is the one that accumulates:
- `git show --stat HEAD`. Compare the touched files with the TODO's **Affected files**.
  Read the actual diff (`git show HEAD -- <file>`) **only for files outside that list or
  that look disproportionate** — not the whole commit every tick.
- **Scope.** The default is `/test`'s `changed` scope (all engines, only the specs for the
  area the task touched; `full` when it touched shared infrastructure). The agent's own
  Step 5 run uses it, so run the same scope when re-verifying with `force`.
  If the user started the loop with `--one-suite` (or the runner is in the
  Claude app / Claude Code on the web, `CLAUDE_CODE_REMOTE=true`), tell the agent and
  Haiku to use `/test`'s `one` scope for the e2e stage, and **never include Firefox
  projects in the cloud**. Pass the flag to each `/fix-todo` brief too. Log the scope in
  the Runner Log line so a skipped engine is visible, and still run one `full` local
  suite at each milestone boundary.
- Re-run the suite through `/test` with `force` in the brief (skips the `stamp check`
  shortcut — the stored result was written by the agent's own run, so it can't be the
  independent check). Haiku runs it; you read the compact report. Don't take the agent's
  reported output as sufficient on its own.
- **Read its Step 6 acceptance-scenario report.** If it reports a FAIL, or if it skipped
  Step 6 entirely without a stated reason (e.g. `TODO/ACCEPTANCE.md` genuinely not
  existing yet), do not treat this task as complete — this is exactly the gate that
  distinguishes this attempt's process from the one that shipped a passing-tests app
  that didn't work.
- Check the `TODO/VERIFY.md` entry the agent wrote (if any) is actually specific to
  this task, not generic boilerplate. If it's thin or generic, fix it up yourself
  before moving on.
- Print the agent's reported commit message, social-post drafts, `TODO/VERIFY.md`
  entry, and Step 6 PASS/FAIL report as plain output in *this* conversation. The
  standing-authorization note above relies on "the transcript is the record" for
  skipping live commit confirmation — that guarantee only holds if this loop relays
  what the agent did back into its own visible output.

Note the outcome — this feeds the Runner Log row in Step 5. If `/fix-todo` stopped on
a pre-existing test failure, or on a Step 6 acceptance-scenario FAIL it couldn't
resolve, **do not** try to fix that yourself in this tick. What happens next is set by
`TODO/BUDGET.md` Config, **On failure**: when it says *stash and skip*, follow its steps
and carry on (it stops the loop only on a second failure in a row). Without that
setting, do not treat a failure as license to skip ahead to the next id automatically
— report it to the user and stop the loop (`ScheduleWakeup stop: true`) rather than
ticking forward on a broken baseline.

---

## Step 5 — Log the tick

Append (or update, if continuing an in-progress batch) the current batch's Runner Log
row in `TODO/BUDGET.md`: start time, the id just completed (append to the `ids`
column), and leave `ended because` blank if the batch continues.

Then run `node scripts/todo-progress.mjs batch <done>/<size>` and loop back to Step 1 to check whether the batch has room for another task — don't
call `ScheduleWakeup` yet unless Step 1 or Step 2 already routed you to Step 6.

---

## Step 6 — Check in and schedule (or stop)

This is the explicit go/no-go the previous attempt's estimation scheme never had.
Report to the user, in plain output (not just the Runner Log):

- Which ids completed this batch, and how the batch ended (task-count reached,
  wall-clock reached, blocked, backlog empty, or stopped on a failure).
- **If Step 3 flagged a milestone boundary**, say so explicitly and ask for the
  five-minute free-form human pass at phone/tablet/laptop viewports before continuing
  — per `CLAUDE.md`'s Verification section, this is the one check with no scripted
  expectations, and it only works if a human actually does it. Ask with
  `AskUserQuestion`: **Done — continue**, **Continue without it**, **Explain more**,
  **Defer** (schedule the longer check-in below and ask again on that tick). Don't
  schedule the next batch until that's confirmed done (or the user explicitly says to
  proceed without it).
- Any acceptance-scenario or regression-surface concerns surfaced during the batch,
  even if ultimately resolved before commit.
- **What the batch added for the owner**: the `TODO/OWNER.md` item codes the agents reported, the queue's open
  total, and its **Next for you** item with its minutes.
- **Next up**: the id and title the next batch starts with.

At a plain batch end (no milestone boundary, no failure), don't make the user steer. Schedule the next batch as
below and ask once, with the next batch already scheduled: **Continue (Recommended)** · **Answer owner items now
(`/owner`)** · **Explain more** · **Pause**. No answer means the scheduled batch runs. On **Answer owner items
now**, run `/owner`; its closing prompt restarts the loop.

Every question in this loop goes through `AskUserQuestion`, per `CLAUDE.md` "Asking the
user". That is what reaches the user overnight, and a check-in nobody saw is what makes a
stuck batch expensive.

Then call `ScheduleWakeup`:

- **Backlog empty** — report completion, `stop: true`, no further fields.
- **Blocked on dependencies** — `delaySeconds: 3600`, `noop: true`, reason: "backlog
  blocked on open dependencies, re-check hourly."
- **Stopped on a pre-existing failure or an unresolved acceptance-scenario FAIL** —
  don't call `ScheduleWakeup` at all; this needs the user's attention before any
  further automated ticking, same as `/fix-todo`'s own rule for a pre-existing failure.
  Name the failure and ask with `AskUserQuestion`: **Fix it now**, **It's expected —
  carry on**, **Explain more**, **Pause**.
- **Batch complete, no milestone boundary** — schedule a check-in at a delay the user
  is comfortable with (default `1200`-`1800`, i.e. 20-30 minutes, per
  `ScheduleWakeup`'s own guidance for an idle tick with no specific external signal to
  watch), `noop: false`, reason: summarize what the batch completed.
- **Batch complete, milestone boundary pending human review** — schedule a longer
  check-in (`1800`-`3600`) rather than immediately starting the next batch, `noop:
  false`, reason: "waiting on milestone free-form review before continuing."

`prompt` is the literal `/run-todos` (the same `/loop` input the user gave to start
this loop) — echo it back verbatim each tick per `ScheduleWakeup`'s own instructions.

**Never schedule a wakeup without first appending the Runner Log row** (Step 5) — the
log is what makes a batch's history auditable later without replaying the whole
transcript.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

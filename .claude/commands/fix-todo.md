# Fix a TODO Audit Finding

Implement one `TODO/*<category>-<NNN>-*.md` finding end to end: verify the baseline is
green, implement the fix with TDD, verify again — including the acceptance-scenario
and regression-surface checks below, which is what this project's second attempt
skipped — retire the file, and commit.

Every question or confirmation below goes through `AskUserQuestion`, with the options
`CLAUDE.md` "Asking the user" requires. Quoted wording is the question's text, not
something to print and wait on.

**Finish the task. Don't stop for what you can drive or decide yourself** (owner, 2026-11-17: "I want it to
finish tasks and be ready for the next one, not do a little bit, ask a question that it could have driven
itself, then go a little more"):

- **Drive before asking.** A check that needs the app running, a click, a keyboard path, a phone-width
  layout, another engine, a model run (`claude -p` on the subscription), or a simulator is yours. Use the `run`
  skill, Playwright, Claude in Chrome or `xcrun simctl`. Only a device in the owner's hand, their sign-in or
  secret, a printer, a wait of hours or days, or a product decision is theirs.
- **Decide what is reversible.** If the TODO file or the code gives a recommendation, or one reading is
  clearly the smaller and more reversible change, take it and carry on. Add the assumption to
  `TODO/OWNER.md` §2 as a question ("Assumed X; keep it?", recommendation first) so the owner can overturn it
  later. Stop and ask mid-task only for something irreversible or outward-facing (deleting data, publishing,
  pushing, spending money or API tokens).
- **Park the owner's part; finish the rest.** Anything that truly needs the owner goes to `TODO/OWNER.md` in
  its item format (Step 9), and the task still finishes: tests, docs, retirement, commit.
- **File a new task only over the filing bar** (owner, 2026-12-27; `TODO/README.md`, "The filing bar"). The owner
  asked for it; or a person would meet it in ordinary use, it was reproduced in the built app at a test size, and it
  gives a wrong result with no message, loses work or blocks them (`medium` or `high`); or the same test has failed
  in three landings. Anything else you notice is **one line in `TODO/NOTICED.md`**: what is left of the fault you
  just fixed, a rate from random shapes, a size nobody types, a window smaller than the test sizes, wording, a test
  that failed once. Write the limit of your own fix in the docs page or decision record, never as a sequel task. A
  fault you caused is fixed before landing. Report how many tasks you filed and how many lines you noted.
- **End by naming what's next** (Step 9, last paragraph).

Trigger on requests like "fix the todo core-013", "do core-013", "implement
ui-007", or `/fix-todo core-013`. The user will give a category-number id
(e.g. `core-013`), not the full filename.

**First run `node scripts/agents/lane.mjs status`.** When it says `You are in lane a<n>` or `You are in lane main`,
the **In a lane** section after Step 9 sets the order of the steps and adds the landing. When it exits 1 with `no
agents workspace here`, the steps stand as written.

---

## Progress reporting and token discipline (applies to every step below)

**Progress.** A mod shows the user which TODO is on which step, by reading files this
command writes. At the *start* of each step N below, run (one cheap Bash call):

```
node scripts/todo-progress.mjs step <id> <N> --model=<tier doing the work> [--note="short"]
```

`--model` is whoever is actually working right now (`sonnet`, `opus`, or `haiku` while
tests run). On a stop-and-ask or an unrecoverable failure add `--state=failed --note="why"`.
Step 9 ends with `node scripts/todo-progress.mjs done <id>`. This is bookkeeping, not
narration — don't print anything about it.

**Tokens.** Tests always run through `/test`, which hands them to Haiku and returns a
compact report; never run `npm run test:*` yourself and read the raw output. Red tests
follow `/test`'s escalation ladder (task tier x2, then Opus once, then stop). Don't
re-read files you just wrote, and read only the part of a big file you need.

---

## Step 1 — Locate the TODO

Resolve the id to a file:
- Match `TODO/*-<id>-*.md`: open files carry `FIND-` or `DEFER-` (a milestone prefix such as `M19-`
  marks a `warpcad-native/TODO/` file), so `core-013` → `TODO/FIND-core-013-cache-tessellation-results.md`. Closed files in
  `TODO/done/` have no prefix.
- If it's not in `TODO/`, check `TODO/done/`. If found there, tell the user it's
  already marked `done` and ask whether they want it redone or if they meant a
  different id — do not silently reopen it.
- If no file matches, list the closest ids you can find (same category, nearby
  numbers) and ask the user to confirm which one they meant.

---

## Step 2 — Read and confirm scope

Read the TODO file in full and the files it lists under **Affected files**.

Post a short summary back to the user: one sentence on the problem, one on the
proposed fix, the effort estimate. TODO files are written to be self-contained
specs (see `TODO/README.md`), so this is a confirmation, not a discovery
interview — skip re-asking questions the file already answers. Only ask the
user something if the proposed fix is ambiguous, conflicts with code you're
now seeing, or looks stale (files moved/renamed since the finding was written).

**If this is a `ui`-category or otherwise UI-touching task, check the file's
Testing section names a real `*.e2e.js` spec against the running app (`/`), not
only a `.spec.js` or `.story.e2e.js`.** If it doesn't, and the capability being
added has no other task that already owns wiring it into a view, **write that
part of the Testing section yourself** (the app-level `*.e2e.js` spec that
navigates to `/` and exercises the flow, following `TODO/README.md`'s template),
say so in the Step 2 summary and the commit, and build to it. Don't skip the gate:
implementing without it is how a capability ends up shipped but unreachable (see
`PREVIOUS-ATTEMPT.md`). But filling in a plan section is your job, not the owner's.
If the file explicitly and correctly defers assembly to a named later task, that's
fine — just don't let it default to unstated.

**Same check for the Documentation section**: if this task has an Interaction
model section, it must also have a filled-in Documentation section naming a
`docs/<page>.md` and a concrete usage example — not "n/a" by omission. If it's
missing or empty, write it yourself the same way (pick the page, write the
step-by-step example) and say so; a control nobody can find instructions for is
the same class of gap as one that isn't mounted (`CLAUDE.md`'s Interaction Model
section).

**Same check for the Testing section's `TODO/ACCEPTANCE.md` bullet**: it must
say which acceptance scenarios (or "none") this change could plausibly break,
and — if this task extends a subsystem a previously closed finding touched —
which finding's original repro steps get re-run. If this bullet is missing
entirely (an older file written before this convention existed), don't block
on it — just do the analysis yourself in Step 6 below rather than skipping it.

Note the frontmatter's `model` field (default `sonnet` if the file predates
this field) — it determines who does Step 4, below.

---

## Step 3 — Preflight: confirm the baseline is green

Before changing anything, confirm the baseline is green — **fast stages only**
(typecheck + unit, via `/test`, so Haiku runs them). The full e2e matrix is Step 5's job;
paying for it twice per TODO buys nothing, since a baseline e2e failure unrelated to
your change shows up in Step 5 either way and is cheaper to diagnose there.
Skip this step entirely if `node scripts/todo-progress.mjs stamp check` exits 0 (the
tree already passed everything — e.g. the previous tick of `/run-todos` just committed).
The table below says which suites *cover* each category; for the preflight, run only the
typecheck + unit part of it:

| category | suite |
|---|---|
| `core` | `npm run test:unit` (the kernel's tests are plain Node — fast, run them all) |
| `data` | `npm run test:unit`, plus any persistence/round-trip fixture tests |
| `render` | `npm run test:unit` plus browser/e2e-headless suites if the change is visible on canvas |
| `ui` | `npm run test:unit` (add browser/component-workshop/e2e suites if the affected files touch components, stories, or flows those suites cover) |
| `io` | `npm run test:unit`, plus any fixture-file round-trip tests |
| `perf` | run the relevant benchmark from `.claude/prompts/perf-benchmark.md` to capture a **before** number, then the unit suite |
| `testing` | run whatever suite(s) the finding is trying to add coverage to |
| `docs` | no test suite; skip straight to Step 4 |

If a suite is ambiguous or the finding spans categories, run all that apply. Use the
`test` skill (`/test`) rather than hand-rolling commands, and if any command name above
doesn't match what `package.json` actually defines yet (this project may not have all
stages scaffolded), use whatever `/test` reports instead of inventing one.

**If everything passes:** proceed to Step 4.

**If anything fails:** stop. Do not start on the TODO. Report exactly which
test(s) are failing and the error output, then ask: *"Tests were already
failing before I touched anything — want me to fix those first, or is this
expected?"* Only continue once the user answers. Don't fold an unrelated
pre-existing failure into this TODO's commit unless the user asks for that.

---

## Step 4 — RED/GREEN: implement the fix

Follow the TODO's **Testing** section as the spec for what to write first:

1. Write or update the test(s) it describes. Run them — they must fail for
   the reason the TODO describes (missing behavior, not a typo). If a test
   passes immediately, stop and ask the user before proceeding — either the
   fix already landed or the test isn't exercising the right thing.
2. Implement the **Proposed fix** — the minimum change to make those tests
   pass. Stay inside the **Affected files** unless the fix genuinely requires
   touching more; if scope grows, tell the user what expanded and why before
   continuing.
3. Re-run only the **targeted** specs (the files you wrote or touched, via `/test` with a
   file filter — Haiku runs them). The full suite is Step 5's job, once. All of those must
   be green.
   For a `perf` finding, capture the **after** number with the same benchmark,
   on the same machine, and report both.
4. **If this task adds or changes a user-visible control**, confirm it is
   actually mounted somewhere the app's root view renders — not only
   registered in a list/registry — and that the real-app `*.e2e.js` spec from
   Step 2 exercises it. This is a condition of Step 4 being done, not
   something Step 5's broader run merely happens to catch.
5. **If this task's Documentation section applies**, write or update the
   `docs/<page>.md` page it names now, with the concrete example it
   specifies — not deferred to a later `/docs` pass. This is a condition of
   Step 4 being done, exactly like sub-step 4 above.

**If this invocation is itself running inside an agent spawned by `/run-todos`
Step 4,** skip this whole sub-step and do Step 4 directly. `/run-todos` Step 4 already
handles `model: opus` itself by splitting the run — an Opus agent for sub-steps (1)-(2)
only, then a Sonnet agent for everything else — so you are either the Opus half (do
(1)-(2), leave the changes uncommitted in the working tree, report, and stop) or the
Sonnet half (resume at sub-step 3 against the diff already in the tree). Delegating again
here would nest an agent inside an agent for no benefit.

**Otherwise** (a user invoked `/fix-todo <id>` directly, not via
`/run-todos`): the TODO's `model` field names the tier that must write the code
(default `sonnet` when absent; `opus` for geometry/numerics, a rendering
algorithm, large multi-module orchestration, or real architectural ambiguity —
see `TODO/README.md`'s Model field section). The session you are running in may
be a different tier, so compare the two exactly, not just "is it Opus-tier":

- **Session tier matches the `model` field** (`sonnet` on a `sonnet` TODO, or
  `opus` on an `opus` TODO): do Step 4 directly. Spawning a same-tier agent would
  only lose context for no benefit.
- **Session tier differs** — in either direction: an `opus` session on a
  `sonnet` TODO (pays Opus rates for work Sonnet does as well), a `sonnet` or
  `haiku` session on an `opus` TODO (under-powered for the geometry), or a
  `haiku` session on any TODO (Haiku runs tests; it does not write code): do
  sub-steps (1) and (2) as a single `Agent` tool call with
  `model: "<the TODO's model field>"` (`subagent_type: "claude"`, foreground —
  the result gates Step 5) instead of writing the code yourself. Brief that agent
  like a handoff, not a summary: paste the TODO's full
  **Problem**/**Affected files**/**Proposed fix**/**Testing** sections verbatim,
  state the RED/GREEN order above, and tell it to report back which files it
  touched and the final test output. When it returns, read its diff yourself
  (`git diff`) before trusting the summary — you still own steps 5-9. Report the
  model switch in the Step 9 report, and pass the tier that actually wrote the
  code to `--model` in Step 4's progress call.

---

## Step 5 — Full verification

Run the complete suite set (not just the targeted tests) to catch regressions
elsewhere: run the `test` skill (`/test`) — **once**. Haiku runs it; the reporters record
the result in `.todo-progress/_runs.json` on their own, and everything downstream (the
`/commit` gate, `stamp check`) reads that record instead of re-running an identical tree.

**Default scope is `changed`.** When the diff stays inside one area, ask `/test` for the
`changed` scope: the specs that cover what you touched (the TODO's Testing section plus
related unit specs and matching `*.e2e.js`), on **all** engines. Fall back to `full` for
shared infrastructure, unmappable changes, or a milestone's last task.

**Scope.** The default e2e run is the **rotating pair**: every spec on two engine-viewport
projects (plus `guards`), a different pair each run. A clean pair run is a green run and stores
a full result. `/fix-todo <id> --one-suite` (or "one suite" in the request) tells `/test` to
run a single randomly-chosen project instead, which stores a partial result. Use `npm run
test:e2e:full` only when the user asks for all nine, at a milestone's last task, or when a
failure reproduces only on an engine the pair skipped. Typecheck and unit still run in full.
**In the Claude app / Claude Code on the web (`CLAUDE_CODE_REMOTE=true`)** the rotation skips the
Firefox projects on its own (Firefox runs only in VS Code or a local terminal). Pass the scope
through in Haiku's brief and quote the pair it ran in the Step 9 report. See `/test` "Scope".

All stages must be green before moving on. Fix any regression before continuing,
following `/test`'s escalation ladder (this task's tier x2 → Opus once → stop) —
don't hand back a partially-passing state.

**If the change touches UI that a docs page pictures**, also run
`npm run docs:screenshots`. A drift failure means one of two things — either the UI
change was intended (run `npm run docs:screenshots:update`, look at the new image, commit
it) or it is a regression (fix it). Never ignore it or delete the spec to make it pass.
If this task's Documentation section lists new shots or movies, run `npm run docs:media`
so they exist before `e2e/docs-media.spec.js` checks they are embedded.

---

## Step 6 — Drive the acceptance scenarios and check the regression surface

**This step is the one the second attempt's process didn't have, and its absence is
the single biggest reason that attempt shipped a passing-tests app that didn't
actually work — read `CLAUDE.md`'s Verification section before treating this as
optional or as a formality Step 5 already covers.** A green test suite proves the
code does what its own author's assertions say. It does not prove a human driving the
app by hand gets the same result, and it does not by itself catch a new feature
silently reintroducing a bug a past finding already fixed.

1. **Read `TODO/ACCEPTANCE.md`.** If it doesn't exist yet (pre-kickoff, or a very early
   task before it's been written), skip this step and note that in Step 8's retirement
   note — don't block on a file that hasn't been created yet. Otherwise, identify which
   named scenarios this task's change could plausibly affect — reuse the Testing
   section's own bullet on this if the TODO file has one (Step 2 above), otherwise
   judge it fresh from what actually changed.
2. **Actually launch the app and drive each plausibly-affected scenario yourself** —
   use the `run` skill ("launch and drive this project's app") rather than a scripted
   Playwright run. Follow the scenario's own **Steps** as a human would perform them,
   not as a fixed selector sequence; the point is to notice what a fixed script
   wouldn't, so don't shortcut this into re-running the same e2e spec Step 5 already
   ran.
3. **Report PASS/FAIL for each scenario driven**, explicitly, even if everything
   passed. Update that scenario's **Last run** line in `TODO/ACCEPTANCE.md` with the
   timestamp and result.
4. **If this task extends a subsystem a previously closed finding (in `TODO/done/`)
   was filed against**, re-run that finding's own original reproduction steps against
   the new code now, not just its new spec — a new feature kind added to a pipeline a
   past bug was fixed in is exactly the class of change that silently reintroduces the
   old symptom (see `CLAUDE.md`'s Verification section for the second attempt's own
   two examples of this happening).
5. **Any FAIL here stops the task.** Do not proceed to retirement or commit with a
   failing acceptance scenario or a reintroduced regression — fix it and re-drive
   before continuing, the same discipline as a failing automated test in Step 5.

---

## Step 7 — Retire the TODO file

- Set `status: done` in the file's frontmatter.
- Move it into `TODO/done/` with `git mv` (`TODO/` is tracked, so the move
  itself is part of the commit). **Drop the milestone prefix** — `TODO/done/` names are
  `<id>-<slug>.md`, and every link into it assumes that:
  ```
  git mv TODO/<PREFIX>-<id>-<slug>.md TODO/done/<id>-<slug>.md
  ```
- If the fix was smaller or different from what the file proposed, add a
  one-paragraph note at the top explaining what actually shipped.

---

## Step 8 — Mark the roadmap entry done

Find this id's row in `TODO/ROADMAP.md` (the milestone tables, or the
`## Findings` table) and close it in the same diff that will be committed —
don't leave this for a later pass. `TODO/ROADMAP.md` holds only open work, so the
closed row moves out of it:

1. Remove the row from its open table in `TODO/ROADMAP.md`, and from **All open
   work** and **Next up** if it is listed there.
   Row numbers in **Next up** are the ids other rows' `⏳ Waits on N` cells point at, so
   deleting row N leaves those cells stale. In the same diff, search both tables for
   `Waits on` and drop N from every cell that names it (a range like `11–19` becomes
   `14–19`). A cell left with no number becomes `▶ Ready`. Do this for the Findings
   table's `(Next up row …)` copies too. Confirm with `npm run roadmap:check`, which
   fails on any `Waits on` cell naming a row that is no longer in Next up.
2. Add the row to the matching milestone section in `TODO/ROADMAP-DONE.md`
   (create the section, with the table header, if the milestone has none yet),
   with the id cell prefixed `✅ `, e.g. `| ✅ `core-005` | Extrude | M |`. If the
   milestone's last open row has just closed, move its heading to
   `TODO/ROADMAP-DONE.md` and note the free-form human pass due, per `CLAUDE.md`'s
   Verification section.
3. Append one row to the `## Completion Log` table at the bottom of
   `TODO/ROADMAP-DONE.md` (create the section, with a header row, if this is the
   first entry):

   ```
   | id | completed | duration |
   |---|---|---|
   | `core-005` | 2026-08-28 16:42 | 1h42m |
   ```

   - **completed** — today's date and time, UTC, `YYYY-MM-DD HH:MM`.
   - **duration** — wall-clock elapsed from the start of Step 3 (preflight) to
     now. Note the time at the start of Step 3 so this is measured, not
     estimated. `TODO/BUDGET.md`'s wall-clock-per-batch cap reads this column,
     so keep it real rather than rounding generously.

   This project's `/run-todos` paces itself with a fixed task-count-per-batch
   cadence rather than estimating token spend (see `TODO/BUDGET.md`'s own header for
   why), so there is no `tokens` column to maintain here — don't add one back in.

This entry becomes part of Step 9's commit, not a separate one.

---

## Step 9 — Commit

Hand off to the `/commit` skill for message formatting, the pre-commit test
gate (already satisfied by Step 5 — `/commit` Step 8 runs `stamp check`, which reads the stored
result and does not re-run an identical tree), and the social-post drafts. Make sure the commit message body references the TODO id
and mentions the file move, e.g.:

```
perf(core): cache tessellation results per shape revision (TODO/core-013)

<why, 2-4 sentences>

Resolves TODO/FIND-core-013-cache-tessellation-results.md (moved to TODO/done/core-013-cache-tessellation-results.md).
```

**Before committing, write manual verification notes to `TODO/VERIFY.md`** — but
keep this narrow, per `CLAUDE.md`'s Verification section: this file is not the
per-task checklist it was in the previous attempt (that grew to ~2,000 lines and
nobody could keep up with it). Only add an entry for something genuinely one-off and
not already covered by Step 6's acceptance-scenario re-drive — a visual/feel judgment
call, a device-specific quirk, something this task's Testing section explicitly
deferred. If Step 6 already exercised everything worth checking for this task, write
nothing here rather than padding the file with a restated pass.

**Drive it before you write it down.** For each check you are about to log, first try to settle it yourself
(see "Finish the task" at the top): the `run` skill, Playwright on the other engines and viewports, Claude in
Chrome, `claude -p`, the simulator. A row you settled is written `OK` with what you saw. Only what
needs the owner (a device in hand, their account or secret, a printer, a wait, a product decision) is
written as `Owner`, **and gets an item in `TODO/OWNER.md`** in the right section (§3 quick Mac check, §4
account, §5 device session, §6 timed, §7 printer, §2 question), in that file's item format, with numbered steps
and a "Pass if" line, never "check this". The row's Notes name the item code. Never write a row as `Open`.
A row that another task should drive is `Moved` with that task's id.

Create the file (with the header below) if it somehow doesn't exist yet:

```markdown
# TODO/VERIFY.md — Manual Verification Queue (kept small, on purpose)

Appended by `/fix-todo` Step 9, but narrower in scope than the previous attempt's file
of the same name — see `CLAUDE.md`'s Verification section. Only what's genuinely
one-off and not already covered by a standing `TODO/ACCEPTANCE.md` scenario belongs
here. Newest entry at the top. Each entry is a short prose note followed by a table —
one row per thing to check by hand. Fill in Status and Notes as you actually verify;
leave the entry and its filled-in rows in place afterward as a record.

Status values: `Open` (not yet checked), `OK` (checked, fine as-is), `Issue` (checked,
found a real problem — file it as its own TODO and put the id in Notes), or `N/A` (no
longer checkable as written — say why in Notes). Notes is free text: what you actually
saw, on what device.

## Queue
```

Then **prepend** (not append — newest first, per the header above) one entry
per completed task that has something worth logging. A one-row entry looks like:

```markdown
### <id> — <title> (<UTC timestamp, same format as the Completion Log>)

<one or two sentences: why this is here, what was already measured or ruled out>

| # | Check | Status | Notes |
|---|---|---|---|
| 1 | <specific thing not covered by an acceptance scenario: visual/UX feel, cross-device behavior, a case this task explicitly deferred> | Owner | → `TODO/OWNER.md` <code>. |
```

Add one row per thing worth checking, not one entry per thing — a task that surfaces
several related checks is one heading with a multi-row table, not several headings.
Status is `OK` (you drove it), `Owner` (with its OWNER.md item code) or `Moved` (with a task id). `/owner`
fills in the owner's rows later.

After the commit lands: `node scripts/todo-progress.mjs done <id>`.

**Last, name what's next, in two lines, and ask nothing.** `Next up: <id> — <title>` (the first ▶ row of
`TODO/ROADMAP.md` Next up after this one), and `Owner queue: <n> items open, <m> added by this task; next for
you: <code> (<minutes> min)`. Inside `/run-todos`, report these to the loop instead of printing them.

Only commit once the user confirms, per `/commit` Step 9 — unless this
invocation is running from a scheduled/unattended context that was set up with
standing authorization to commit without a live confirmation (a `/loop` or a
scheduled routine the user created specifically to run `/fix-todo`
end-to-end). In that case, skip the wait but never skip the *showing*: print
the full commit message, both social-media drafts, and the `TODO/VERIFY.md`
entry just written (if any), plus the Step 6 PASS/FAIL report, as plain output
in this session before committing, exactly as Step 9 of `/commit` would show
the first two to an interactive user. That output is the only record the user
gets when they read back the scheduled session's transcript later.

**If this invocation is part of an automated queue**, that's `/run-todos`
(`.claude/commands/run-todos.md`, normally driven by `/loop /run-todos`) — it
paces itself by a fixed task-count-per-batch cadence against `TODO/BUDGET.md` rather
than an estimated token budget, and calls this skill for exactly one id at a time,
never batched. See the Notes section below.

---

## In a lane

A lane is a folder `~/src/@WarpCad/.agents/a<n>` with a clone of every WarpCad repository: this one, and
`../warpcad-native` beside it for native work. Several lanes build at once and take turns to land on the owner's
`main`. `lane.mjs` below means `node scripts/agents/lane.mjs`, run from this folder. Its exit codes: **0** done,
**1** error (message on standard error), **2** rebase conflict, **3** waiting on the owner's uncommitted edits,
**5** nothing eligible, **6** new test failures.

A lane works only on the task `lane.mjs next` gave it, which `/run-todos` takes. If `lane.mjs status` lists no claim
of this lane for `<id>`, stop and say so: a lane cannot choose its task.

Placeholders: a new question is written `Q-NEW-1`, `Q-NEW-2`, and a new task `<category>-NEW-1` (in its file name,
links and rows), in `TODO/` and `chat/` only. Never take a number from this repository's own files: other lanes are
numbering at the same time. Item 7 of "Build and land" replaces the placeholders, only once `land check` has passed,
so a landing that is aborted or waits does not hold numbers another lane may also take.

**Known failures are not red.** `main`'s known failures are listed in `.agents/state/known-failures.json` (in
`../../state/` from this folder); `land check` names them in its `Known-failures:` lines. A test on that list that
fails is not a red baseline in Step 3 and not a failure of this task: say it is known and carry on.

### Build and land

1. **Steps 1 to 4 and 6, with targeted specs.** Step 3's baseline and Step 4's runs are the specs for the area you
   change (`/test` with a file filter, or its `changed` scope), never the full suite: `main`'s existing failures
   are on a known list that `land check` reads, and a full run now would not count at landing. Step 4's docs page,
   its pictures and Step 6's `TODO/ACCEPTANCE.md` **Last run** lines are made now, before the landing run: from
   `land begin` on, `land check` refuses any change outside `TODO/` and `chat/`. Update screenshots with
   `npm run docs:screenshots:update`; record a movie by `/run-todos` rule 3 (its own `moviesDir`), **never
   `npm run docs:media` or `docs:gifs` for one movie**.
2. **Commit the work** in each clone it changed: `git add -A`, then `git commit -s -m "wip: <id>"` (here, and in
   `../warpcad-native` when native changed).
3. **`lane.mjs finished`**. It prints `<key> finished: warpcad <sha>, …`. `nothing is committed on <branch>` means
   step 2 was missed.
4. **`lane.mjs land begin --wait`, with `run_in_background`.** It queues for the landing turn (printing `land:
   waiting for the landing turn, held by …`), then rebases each changed clone on `main` and squashes it to staged
   changes, and prints `landing turn taken for <key>, since <time>` and `start the full test run now`. **Change
   nothing in the lane's clones while it waits**: it refuses uncommitted work. When it ends:
   - exit 0: go on to step 5;
   - exit 2: a rebase conflict, files named `<repository>/<path>`. See "One attempt" below;
   - exit 1: read the message. `a rebase is stopped part way` and `commit the work first` say what to do.
5. **Start Step 5's full run, now and not before**: `land check` refuses a run that started before the turn. Ask
   `/test`, with `force` (its stored-result check would skip a suite when only `e2e/` or `docs/` changed), for
   exactly `npm run test:unit`, then `npm run test:e2e:headless` (the rotating pair, no filter;
   `npm run test:e2e:full` for a milestone's last task), then `npm run test:e2e:dev`, each in the background. A
   `changed`, `one` or filtered run is partial and never counts. Add Step 5's docs-picture checks when they apply.
   Skip the run only when `git diff --staged --stat` here lists nothing outside `TODO/` and `chat/`.
6. **While it runs**, do Step 7, Step 8, the `TODO/VERIFY.md` entry and the `TODO/OWNER.md` items (Step 9's first
   half), and any bookkeeping the loop passed on (the `owed` entries, the Runner Log row), keeping the
   placeholders. **Change nothing under `src/`, `e2e/` or `docs/` now**: the run would no longer be of the code
   that lands, and `land check` refuses it (`changed since land begin`).
7. **`lane.mjs land check`**, once every stage has finished. It runs `npm run roadmap:check` when `TODO/` changed,
   `npm run typecheck` and the judgement of the stored runs for the app, and `npm run check` for native.
   - exit 0: it prints what passed, then `add these lines to the commit message:` and the `Known-failures:` lines,
     or `no Known-failures: trailer is needed`. A line `passed alone (a flake, log it)` goes into the report.
     **Now replace the placeholders**: run `lane.mjs numbers`. It prints `{ "question": "Q190", "ids": { "ui":
     "ui-210", … } }`: the next free question number and task id of each category, shared with the native
     repository and the website. `Q-NEW-1` becomes `question`, `Q-NEW-2` the number after it, `<category>-NEW-1`
     becomes `ids.<category>` (a category not listed starts at `001`), and so on. Rename files with `git mv` and
     fix every link and row, in `TODO/` and `chat/` only, then run `npm run roadmap:check` once more. The turn is
     yours, so no other lane takes these numbers before you land;
   - exit 1, `changed since land begin: <files>`: something outside `TODO/` and `chat/` changed after `land begin`.
     If it was meant (the one fix below), run `lane.mjs land begin` again (it keeps the turn and records the tree),
     then step 5's full run again, then `land check`;
   - exit 6: new failures, named. See "One attempt" below;
   - exit 1, `the stored test runs do not count for this landing:`: each suite says why and the command to run.
     Run those, then `land check` again;
   - exit 1, `<repository> has no landing checks yet`: the task changed the website or step23mf, which cannot
     land from a lane yet. Treat it as a failure: `lane.mjs land abort`, and report it.
8. **`/commit`**, with standing authorization. Stage everything first (`git add -A`). Tell it this run holds the
   landing turn, so `land check` replaces its Step 8 gate, and paste the trailer lines `land check` printed. When
   native changed, commit there too with the same message: `git log -1 --format=%B > <scratch>/msg.txt`, then
   `git -C ../warpcad-native add -A` and `git -C ../warpcad-native commit -s -F <scratch>/msg.txt`. After the
   check, only `TODO/` and `chat/` may still change. Anything else (a fix, or a licensing marker `/commit` added to a
   new file) needs `land begin` again: save the commit message first if the commit was made (`git log -1
   --format=%B > <scratch>/msg.txt`), then `lane.mjs land begin`, step 5's full run, `land check`, and the commit
   again with that message.
9. **`lane.mjs land finish`.** It fast-forwards `main` in each main checkout, app first, then frees the claim and
   the turn and puts the lane back on `main`.
   - exit 0: `<key> landed in <repositories>; the turn is free`. Run `node scripts/todo-progress.mjs done <id>`
     at once, then Step 9's last paragraph;
   - exit 3: `<key> waits: the owner has uncommitted edits to <files>…`. Not a failure, and nothing of theirs was
     touched; any repository named after `Landed:` is already on `main`. Report "waiting on the owner's edits to
     <files>" and stop without marking it done. `lane.mjs next` offers it again once they are committed or dropped;
   - exit 1, `changed since land check`: run `land check` again, then `land finish`;
   - exit 1, `main in <repository> has moved since land begin`: `land begin` squashes the commit away, so first
     save its message: `git log -1 --format=%B > <scratch>/msg.txt` (and the same in `../warpcad-native` when it
     changed). Then run `lane.mjs land begin` again (the turn stays yours), then steps 5 and 7: a new full run and
     `land check`. Commit again with the saved message, its `Known-failures:` lines replaced by the ones `land
     check` printed (`git commit -s -F <scratch>/msg.txt` in each clone with staged changes), then step 9;
   - exit 1, anything else (such as a main checkout not on `main`): `lane.mjs land abort`, and report the message
     as a failure.

**One attempt while holding the turn.** Every other lane waits while this one holds the turn. A rebase conflict
(exit 2) or red tests (a red stage, or `land check` exit 6) get one attempt: for a conflict, settle the files, `git
add` them, `git rebase --continue`, then `lane.mjs land begin`; for red tests, one fix, then `lane.mjs land begin`
again (it keeps the turn and records the fixed tree), the full run again, and `land check` again. A failure on
`main`'s known list is not red (see "Known failures are not red" above). If that attempt does not settle it, run
`lane.mjs land abort`: a stopped rebase is undone, squashed work goes back to the rebased commits, the turn is free,
and the lane stays on the branch. Then fix it in the lane with targeted specs (`git rebase origin/main` for a
conflict), commit `wip: <id>`, run `lane.mjs finished`, and start again at step 4.

**At most one restart after `land abort`.** If the second landing also ends in `land abort`, the task has failed:
commit `wip: <id>` in each changed clone and stop, reporting the failure, so that `/run-todos` runs `lane.mjs fail`
(which marks the row `⚠` itself). Never start a third landing of the same task in one session.

### Land a finished task

`/run-todos` says so when `next` gave `resume` with `claim.state` `finished` (with or without `retry: true`) or
`adopt`. The code was built, driven and committed in an earlier session or another lane. Follow "Build and land"
from step 4 to the end, with these differences:

- In step 6, do whatever Step 7, Step 8 and the VERIFY and OWNER entries the staged diff still lacks: if the task's file is
  still in `TODO/` rather than `TODO/done/`, none were done.
- In step 7, after `land check` passes, replace any placeholders left (`git grep -n NEW- -- TODO chat`). An earlier
  attempt may have committed real numbers that another lane has taken since: for each question or task number this
  task introduced, `git grep -n -w <number> refs/remotes/origin/main -- TODO chat` (and in `../warpcad-native`). Any
  that `main` already has is renumbered from `lane.mjs numbers`, with every link and row fixed. **Except a half-landed
  task's own numbers:** when `claim.landed` is not empty, the numbers that landed with it are already final on
  `main`, so `main` having them is no clash. Keep them, and make the half still to land use the same ones.
- In step 8, if the newest commit the claim recorded is a real message, not `wip:`, reuse it: `git log -1
  --format=%B <claim.shas.warpcad>` (or another repository's sha in `claim.shas`, run in that clone) into a file, its `Known-failures:` lines replaced by the ones `land check`
  prints, then `git commit -s -F <file>` in each clone with staged changes. Otherwise use `/commit`.
- A clone listed in `claim.landed` is already on `main` and has nothing staged; commit only where something is.

### In a main checkout

When `lane.mjs status` says `You are in lane main`, lanes land on this checkout's `main` while you work.

- **Run by `/run-todos`**, the session holds a claim from `lane.mjs next`. Run `lane.mjs land begin --wait` (in the
  background) before Step 5, and start Step 5 once it prints the turn, so no landing changes the tree mid-run. The
  run must be the full set of step 5 above, since `land check` judges it the same way. After Step 9's notes, run
  `lane.mjs land check`, then commit through `/commit` (its Step 8 gate is `land check`) or, for shared files
  alone, `lane.mjs ledger --message-file=<file> -- <paths>`. Then `lane.mjs land finish`, which checks the committed
  `src/` is what was tested and frees the claim and the turn.
- **Typed by hand** (`/fix-todo <id>` with no claim), `land begin` refuses with `lane main holds no task to land`.
  The steps stand as written; commit shared files with `lane.mjs ledger --message-file=<file> -- <paths>`, which
  waits for the turn and holds it only for the commit.

---

## Notes

- Never batch multiple TODO ids into one invocation of this skill — one
  finding, one focused diff, one commit, matching `TODO/README.md`'s "one
  suggestion per file" rule.
- If `/refactor-ui` or `/tdd` already cover the mechanics of a given fix (e.g.
  a `ui-*` finding that's really a view decomposition), use that skill for
  Step 4 instead of reinventing it, then return here for Steps 5-9.
- **Running back-to-back or from a recurring loop:** treat every invocation as
  starting cold, even if it's the same conversation as a prior run minutes or
  hours ago. Re-resolve the id in Step 1, re-read the TODO file in Step 2, and
  re-run the Step 3 baseline check against the *current* working tree — never
  reuse a file listing, test result, or "next id" conclusion from earlier in
  this transcript. Repo state can have moved (another session, a manual
  commit) even when nothing in this conversation looks like it changed.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

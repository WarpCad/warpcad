# TODO/ROADMAP.md — Remaining Work

Only what is still open. Everything finished is in [TODO/ROADMAP-DONE.md](ROADMAP-DONE.md). This file is the source
`/run-todos` reads for order, and the table `/fix-todo` edits when a task opens, closes or changes priority.

**Snapshot:** 2026-11-20. Counts are in the [Status summary](#status-summary) at the foot of this file.

> **What do I run next?** `/run-todos` runs **two tables, top to bottom: [M19](#m19--native-ios-app-tauri), then
> [Findings](#findings-open-rows)**. Together they are in the same order as [Next up](#next-up--recommended-todos). M19 rows
> work in `../warpcad-native` and are never pushed (owner, 2026-11-15). Everything else here is held, deferred or reserved, and
> held or deferred work is written as a list, not a table, so the runner cannot pick it up. `⏳ Waits on N` means row N
> has to land first. Run `/fix-todo <id>` for one task, or `/loop /run-todos` to work down the table.
> **Filenames name the milestone, not the order.** `ls TODO` groups the backlog as `FIND-…` (the Findings table) and
> `DEFER-…` (parked); the native `M19-…` files are in `warpcad-native/TODO/`. The ranked order lives only in Next up.

> **What needs you is in [`TODO/OWNER.md`](OWNER.md)**, sorted quickest first, and `/owner` walks it. Nothing that
> needs the owner is tracked anywhere else. Rows below that wait on one of its items say which.

## Contents

- [Next up — recommended TODOs](#next-up--recommended-todos)
- [Held — not run by /run-todos](#held--not-run-by-run-todos)
- [Decided 2026-10-24 and still waiting on you](#decided-2026-10-24-and-still-waiting-on-you)
- [All open work](#all-open-work)
- [Open milestones](#open-milestones)
  - [M19 — Native iOS app (Tauri)](#m19--native-ios-app-tauri)
  - [M18 — Launch (owner steps only)](#m18--launch-owner-steps-only)
  - [M15 — A mergeable project file (reserved rows)](#m15--a-mergeable-project-file-reserved-rows)
  - [Findings (open rows)](#findings-open-rows)
- [Open work outside any milestone](#open-work-outside-any-milestone)
- [Keeping this file up to date](#keeping-this-file-up-to-date)
- [Status summary](#status-summary)
- [How to read this file](#how-to-read-this-file)

---

## Next up — recommended TODOs

*Reordered 2026-11-13 for one unattended `/loop /run-todos` run of 34 tasks, with the owner's answers given beforehand (below).
Before that 2026-11-12 (signing setup cleared), 2026-11-11 (renumbered as one queue), 2026-11-10 (architecture-audit rows added);
the full history is in git.*

**Decided 2026-11-13 (owner, asked before the run):**

1. **One batch for the whole run.** `TODO/BUDGET.md` Config: batch size 40, 24 h cap. The loop stops only on a failure.
2. **A failed task is stashed and skipped**, not a stop: its work goes to a named `git stash`, its row here gets ⚠, and the run
   continues with tasks that don't depend on it. Two failures in a row stop the loop. Rule in `TODO/BUDGET.md` Config.
3. **Screws, threads and gears stay deferred**: `core-065`, `core-074`, `ui-080` and the seven M11 rows are renamed `DEFER-…`
   and listed under [Deferred](#open-work-outside-any-milestone), out of every table the runner reads.
4. **`testing-032` runs in the loop**, with `claude -p` on the owner's subscription (`testing-022` ran the same way and is closed).
5. **`testing-026` (closed 2026-11-17) and `testing-027` are held** (setup still missing; see [Held](#held--not-run-by-run-todos)).
6. **`testing-033` is held** and run by hand, because its job is to ask questions. *(Superseded 2026-11-17: split. Its drafting half runs in the loop as row 80, and the asking is `/owner`.)*
7. **Nothing native is pushed**, to GitHub or the App Store. Every M19 row is held. *(Relaxed 2026-11-15, below.)*

**Decided 2026-11-15 (owner):** "Continue adding things, but do not push the native repo yet. Test on this mac or iPad (it
should work now)." The 11 local M19 rows (67–77) are back in the queue and run first; every row that uploads, publishes or
waits on one stays held. Rows that collide with another session's uncommitted edits in this repository (`ui-108`, `ui-122`,
`ui-123`, `testing-038`, `ui-126`, and `ai-038`, since closed) were parked ⚠ until those edits were committed. They were
(`87398c2f`, the six styles), so the rows were unparked the same day. The stash-on-failure rule in `TODO/BUDGET.md` now
stashes only the failed task's own paths.

**Decided 2026-11-17 (owner, in `/whats-next`):** commit the 7 uncommitted files (`TODO/BUDGET.md`, `TODO/OWNER.md`, `TODO/VERIFY.md`, `docs/user-library.md`, `docs/webmcp.md`, `chat/bluesky-posts.md`, `chat/linkedin-posts.md`) as bookkeeping with `/commit`, before the runner resumes. Nothing is pushed. Committed the same day (`testing-044` step 0). No reason beyond the recommendation was given.

**Decided 2026-11-19 (owner):** "I want a way to select one of the themes in the ui." Filed as `ui-151` and run first in the Findings queue (closed 2026-11-19: `File ▾ → Appearance…`). The picker already existed at the bottom of the Help sheet, but only once a Help page had loaded, and no e2e spec chose a style.

**Decided 2026-11-20 (owner):** a WebMCP agent reported "WarpCad has no delete" and merged its discarded attempts into a scratch body for the owner to clean up. The app has deleted bodies since `ui-051`, but no AI tool wraps `deleteBodies`. Filed as `ai-051` and run first in the Findings queue; closed 2026-11-20 (`delete_bodies`).

**Decided 2026-11-20 (owner):** an agent-made project's Variables panel shows labels like "Wall thickness (4 × 0.4 mm passes = 1.6)" broken one syllable per line. "Variables need a description as well as a name, so that the names can be smaller." Filed as `ui-157` and run first in the Findings queue; closed 2026-11-20 (`description` field, `describe_variable`, short labels, a row that no longer squeezes its title).

**Decided 2026-11-21 (owner):** "Is there a way for the agent to set the project description when it's done? If not, make a todo so that as soon as an agent is done creating something, the project is ready to be saved as a gist with any additional files or info already to go." The description already has a tool (`set_description`, all three paths). The rest was filed as `io-040` and shipped 2026-11-21.

**Decided 2026-11-22 (owner):** "In the previous attempt at warpcad, I really like the position cube that one made… Write a to do to switch to that one." The cube is the second attempt's (`~/src/WarpCad1`, `render-003`/`render-008`); the first attempt had none. Filed as `ui-158`, moved to the head of Next up by the owner the same day ("make the new todos the next ones"), and shipped 2026-11-22. Built as CSS 3D faces rather than a second WebGL canvas; that choice and its alternative are in the task file.

**Decided 2026-11-23 (owner, from an iPad screenshot):** "the new view cube gizmo looks good. Two issues, it's plain. Can you add the axis text and colors to the cube? Also on my ipad, the cube takes up a LOT of room… make it smaller (especially now that it has the views popup). And the orbit controls at the bottom left take up a lot of room too, so making it possible to open/close it would be nice." Filed as `ui-161` (smaller tablet cube), `ui-162` (face labels and axis colours, sized after `ui-161`) and `ui-163` (fold the navigation pad at every width, remembered), and put first in the Findings queue like the earlier owner requests.

**Decided 2026-11-28 (owner):** `io-025` (read STEP directly) stays parked, with no new dependency. The STEP refusal and `docs/import.md` will point to `npx @warpcad/step23mf` instead, filed as `io-042`.

**Decided 2026-12-02 (owner):** several projects saved as gists all appear as `README.md`; the README's file name should be a slug of the project's title. Filed as `io-043`, closed 2026-12-02.

**Decided 2026-12-02 (owner):** a person viewing a shared gist should be able to export an STL at print resolution, and choose individual parts, without making a copy. Filed as `ui-166`, closed 2026-12-02.

**Decided 2026-12-05 (owner):** "when opening a model from a gist, a link (next to About) should be provided to go back to the gist." Filed as `ui-171` and put first in the Findings queue as the next task to run; closed 2026-12-05.

**Decided 2026-12-05 (owner):** "I'd also like to support gitlab snippets (if they will work). Also research other similar storage methods", then "Make a todo to do this, then schedule it to run". Research is in `docs/decisions/snippet-storage.md`; filed as `io-044` and `io-045`, queued after `ui-171`. Both closed 2026-12-05.

**Decided 2026-12-05 (owner):** "It seems that the intent of the subtract should not leave the sliver." Faces within 0.01 mm are treated as flush (`core-111`); thicker skins are kept, and a note will say so (`ui-172`). Both at the bottom of the Findings queue. *(`core-111` closed 2026-12-13; `ui-172` took its place in the queue and closed 2026-12-13.)*

**Decided 2026-12-05 (owner, from a screenshot of the `picam-touch` project):** "I know there is an issue with the picase hitting the ethernet port on the rpi5, but I want to be able to visualize this and see it hitting… 1) have the picase be translucent 2) Have a cutting plane slice the model so I can see the insides. It seems that I can't set the alpha channel on a part color. I'd like some tools to look at issues like the case hitting the ethernet port… Write the needed todo's to add these features and schedule them next." Filed as `ui-174` (Opacity in the Color control; the document and renderer already carry `colorAlpha`, only the control is missing), `render-010` and `ui-175` (a section plane in the live viewport, reusing `capture_view`'s offscreen cut and the Split sheet's plane handle), `core-113` and `ui-176` (overlaps between selected bodies drawn in red and named part by part, including hidden `clearance-*` parts), and `ai-056` (the agent gets the same three). Put first in the Findings queue (rows 137, 138 and 140; 139, 141 and 142 are held until their dependency closes, then go next), like the earlier owner requests.

**Decided 2026-12-05 (owner, follow-up):** "The overlap issue is when the pi case is installed over the pi, you have to rotate it in (the case extends below the board) and the mount for the screw on the case hits the Ethernet jack. Unless your overlap shows that kind of hit, it's not helpful right now." A check at the seated pose cannot see a hit that happens on the way in. Filed the install-path chain: `core-114` (sample the motion so no feature is skipped, bisect each hit to 0.01°, return the contact region on the case), `data-015` (save the path in the project), `ui-177` (steps, edge-picked pivot, scrubber and red contact areas in the Overlap panel) and `ai-057` (the agent's `check_install_path`). `core-113` gained temporary poses and moved to the front of the queue so the chain starts first. Open question, logged in `core-114`: steps entered in removal order (recommended) or install order.

**Decided 2026-12-05 (owner, second follow-up):** "this sounds like a complex tool. It may be good for an agent, or an advanced user, but I'd like something easier to use." Offered four simpler ideas; the owner chose **Tilt test only**. The install-path chain is withdrawn before it ran: `data-015` (saved paths) is dropped, `core-114` is now one tilt about one edge (fast per-angle checks and a sweep for slider tick marks), `ui-177` is the Tilt test (select the part, tap the edge it rocks on, drag one slider, hits turn red with the part's name, nothing in the project changes), `ai-057` is a `tilt` option on `check_clearance` and `capture_view`, and `ui-178` (red while you move a body with the gizmo) is added as a small follow-up. The removal-or-install-order question is gone with the steps list.

**Decided 2026-12-05 (owner):** "Make core-112, ui-174, render-010, ui-175, ui-170, core-107, core-108, core-109, core-110, docs-046 the next ones to run, then loop over them overnight." Run in that order; `ui-175` is promoted to directly before `ui-170` when `render-010` closes. The fit-checking chain (`core-113` onward) follows. Batch settings for the night are in `TODO/BUDGET.md` Config.

**Filed 2026-12-17 from the architecture audit** (`.claude/prompts/architecture-audit.md`, second run): 24 findings, 20 here and 4 in `warpcad-native`.
Rows 166–184 are ready, highest priority first; five wait on one of them. **Decided the same day (owner):** the four high-priority rows
(166–169) run first; `ai-073` takes the full fix (opacity saved without a colour); `core-123` builds shared
projects in the worker with Cancel.

**Filed 2026-12-18 from the architecture audit** (`.claude/prompts/architecture-audit.md`, third run, main repository only): 28 findings.
Rows 195–221 were filed ready, highest priority first; `ui-201` was released when `ui-197` closed. Four carried a decision for the owner, answered
the same day (below). The native-side problems it noticed are rows 223–228 (files in `warpcad-native`; row 222, `io-060`, closed 2026-12-21), with two more added to
`build-030` and `build-036`.

**Decided 2026-12-18 (owner, the audit's seven questions, all as recommended):** `io-056` asks once, naming the remote gist's
title and date, before first writing to a gist a received file claims; `build-046` sends the page view with our own `fetch` and
drops `gtag.js`; `ui-191` adds File ▾ → Open link… everywhere; `testing-072` moves five header buttons onto `BaseButton` and
allow-lists the Library rail button and tiles; the native-only problems are filed in `warpcad-native`; `io-055` and `io-056`
run first; the audit's files are committed locally, nothing pushed.

**Decided 2026-12-22 (owner):** "go through the defered advanced analysis todo's and add them to the roadmap". The 28 analysis tasks for 3D-printed parts,
parked 2026-12-18, are queued as rows 241–268 in dependency order: the library check and Phase 1, hand formulas and frames (241–252); Phase 2, whole-body
stress (253–263); Phase 3, wings and hulls (264–268). Research and estimates: [`3d-print-analysis.md`](../docs/decisions/3d-print-analysis.md). No library
is adopted by this. `core-141` (closed 2026-12-23) measured on a phone proxy first; `testing-076` (closed; its printing is OWNER.md X19).

**Decided 2026-12-23 (owner):** "add a TODO for a tipping analysis tool: an MCP tool that finds the angle at which a solid part standing on a surface tips over, from its centre of mass and its base." `measure` gives the centre of mass but not the base, and `analyse_hull` covers only floating hulls. Filed as `ai-085` (`analyse_tipping`), row 273, at the bottom of the Findings queue by the rule below.

**Decided 2026-12-23 (owner):** "look at all the new mcp tools and create ui for them." Every 3D-print analysis tool (`ai-077` to `ai-085`) is reachable only through the Assistant, so a person with no API key can run none of them. Filed `ui-206` to `ui-211`, rows 274–279: an **Analyse** section in the Inspector and one analysis panel over the viewport (`ui-206`, with tipping), then floating (`ui-207`), strength (`ui-208`), stress and vibration (`ui-209`), lighten (`ui-210`) and wing loads (`ui-211`). Each panel runs the tool's own `run()`, so a person sees what the Assistant is told. No hand UI for `analyse_frame` (its input is a node-and-member graph an agent derives; a frame editor is OWNER.md Q298), `list_print_materials` (its figures appear in every panel's margins) or `capture_view`'s marker (for agents with no viewport). Open choices: OWNER.md Q296 to Q298.

**Decided 2026-12-24 (owner, /owner):** all 27 open questions of the 3D-print analysis tools (Q274 to Q301, without Q292). 25 took the recommendation. Two did not: a lightened part should become editable features (Q291, research task `core-152`), and TetGen is not built even to measure it (Q275, narrows the parked `core-150`). Vibration's speed is filed as `perf-011` (Q301, as recommended; closed 2026-12-24). Rows 280 and 281.

**Decided 2026-12-24 (owner):** "add 3mf export so that I can export an object and maintain its colors to print in a multicolor 3d printer." Filed as `io-066`, row 294, at the bottom of the Findings queue by the rule below.

**Decided 2026-12-26 (owner):** asked whether `core-169` should land, knowing that browsers would then agree but the documented example block (60 × 20 × 30 mm, held at −X) would get a mesh in every browser instead of 8 to 10 pockets: **Land it**. The docs example moves to a part that reliably gets pockets, and the remaining sensitivity is its own task (`core-182`).

**Filed 2026-12-25 from `TODO/NEW-TODO.md`** (its eight requests, one task each): `ui-217`, `ai-087`, `ui-218`, `ai-088`, `ui-219`, `ui-220`, `render-013` and `core-168`, rows 307 to 314, at the bottom of the Findings queue by the rule below. `ui-218` has the same cause as `ui-217`, so it runs after it. The main part of `ui-219`'s request was already fixed by `ai-086`; the task holds what is left.

**Order, and why.** The 2026-11-13 run closed every row from 1 to 35 except `perf-004` (parked on an owner question) and
`ui-108`; the numbers of the rows that closed are gone. What is left is the three
follow-ups the closed theme chain filed (36–38), then the findings the VERIFY.md drives filed, in the order they were filed
(43–66). Row numbers are stable ids, not positions: a gap means a row closed.
**Opus tasks** (each splits into an Opus half and a Sonnet half): none open.
**New findings a task files** get a Findings row at the bottom of the table and the next free Next up number, unless the owner re-ranks them.

| # | State | Milestone | Task | Model |
|---|---|---|---|---|
| [M19](#m19--native-ios-app-tauri) | 0 queued + 9 held | The local native rows are done: `build-018` (agent half) closed 2026-11-23, and its iPad half is OWNER.md I13. Everything left is held behind a Run gate. Never push `warpcad-native`; nothing to App Store Connect. |
| [Findings](#findings-open-rows) | 33 queued + 9 held + 1 waiting | The runner's queue: `core-191` (row 364) closed 2026-12-27 (a Loft between irregular outlines is the same solid whichever way both outlines face; some saved Lofts change shape; it filed `core-212`, row 396); `core-188` (row 361) closed 2026-12-27 (a Fillet or Chamfer that reaches past a step or floor says how far in it is, in place of kernel text; it filed `core-210` and `core-211`, rows 394 and 395); `core-189` (row 363) closed 2026-12-27 (a wing cut at 555 mm or 71 mm no longer writes an STL side shared by four faces; it filed `core-207`, `core-208` and `core-209`, rows 391 to 393); `core-187` (row 360) closed 2026-12-27 (a Fillet or Chamfer on leaning, twisted or bulging walls is refused instead of building the wrong shape; saved projects with such a step no longer open; it filed `core-204`, `core-205` and `core-206`, rows 388 to 390); `ui-236` (row 359) closed 2026-12-27 (from 481 to 1099 px in a window under 700 px tall, the Assistant's message box and **Send** stay inside the sheet; it filed `ui-240`, row 387); `perf-017` (row 356) closed 2026-12-27 (Lighten's two-axis pocket layout waits about 45 s in Chromium on the docs' bracket instead of 75, with the same results to the last bit); `testing-084` (row 386) filed 2026-12-27 by `ui-234`'s landing; `ui-234` (row 357) closed 2026-12-27 (Strength check and Stress analysis no longer open scrolled down to the load field, and typing brings a field under the fold into view); `core-186` (row 355) closed 2026-12-27 (a lightened mesh whose peak is at a held or loaded face now says so and gives the highest stress 5 mm or more away; it filed `core-203`, row 385); `testing-083` (row 384) filed 2026-12-27 by `ui-235`'s landing; `ui-235` (row 358) closed 2026-12-27 (on a phone narrower than 390 px the title block gives way so no header button is under another; it was also painted over at 360 px and, while the Assistant worked, at 390); `core-185` (row 354) closed 2026-12-27 (Lighten's checks keep a load on its line of action, so a pulled bar moves 0.27 mm on fine cells where they said 0.75; it filed `core-201`, `core-202` and `ai-097`, rows 381 to 383); `core-184` (row 353) closed 2026-12-27 (a lightened part whose margin is below 1 now says at this load it would break, and what to do; it filed `core-200`, row 380); `testing-080` (row 349) closed 2026-12-27 (in a Section view a cut face is drawn over any surface in the same plane, so a part standing on another no longer shows it through its floor; the checking-fit pictures match again); `ui-233` (row 352) closed 2026-12-27 (on a short phone the Assistant's message box and **Send** stay on screen; it filed `ui-239`, row 379); `ai-095` (row 350) closed 2026-12-27 (the Claude desktop extension, 1.0.6, passes the app's progress on as it arrives; whether Claude desktop needs it is still unknown, OWNER.md M51); `ui-231` (row 348) closed 2026-12-27 (the Tilt test's degrees field reads to one decimal, and a numeric field nobody has typed in writes nothing back when left; it filed `testing-082`, row 378); `core-182` (row 344) measured 2026-12-27 and held for the owner (OWNER.md Q329; nothing in the app changed); `ui-230` (row 345) closed 2026-12-27 (the Slices card now says when a Twist is too large to follow and what Twist a slice in between needs; it filed `ai-096`, row 377); `ai-094` (row 347) closed 2026-12-27 (the local web MCP host listens once for a kept-alive socket closing, not once for each request, so Node's MaxListenersExceededWarning is gone); `core-181` (row 343) closed 2026-12-27 (a point on a straight side of a rounded rectangle or slot no longer pinches a Loft next to matching rounding; it filed `core-199`, row 376); `core-174` (row 332) closed 2026-12-27 (Lighten's refusal of a bed the part cannot be printed on now says so and names the beds that work; it filed `core-197`, `core-198` and `testing-081`, rows 373 to 375); `core-180` (row 342) closed 2026-12-27 (a Loft looks past side points when both slices have the same number of points; it filed `core-195` and `core-196`, rows 371 and 372); `ai-093` (row 346) closed 2026-12-27 (the create tool's Twist description now says a Loft's middle narrows, to add a slice every 30 to 45 degrees, and that past about 130 degrees between two slices the twist may not be followed); `ui-229` (row 341) closed 2026-12-27 (on the smallest phone the Analyse panel stays under the Operations toolbar with the offline strip up; it filed `ui-237` and `ui-238`, rows 369 and 370). `core-179` (row 340) closed 2026-12-27 (a twist to the left and to the right give the same size; it filed `core-193` and `core-194`, rows 367 and 368). `core-178` (row 339) closed 2026-12-27 (a mirrored Loft is built as the mirror image; it filed `core-191` and `core-192`, rows 364 and 365). `core-177` (row 338) closed 2026-12-27 (Split and Bisect no longer leave a lofted wing's piece open; it filed `core-190` and `core-189`, rows 362 and 363). `core-176` (row 337) closed 2026-12-27 (sloped or curved walls are refused in plain words; it filed `core-187` and `core-188`, rows 360 and 361). `perf-016` (row 331) closed 2026-12-27 (WebKit's gigabyte swings on the docs' bracket were garbage from the surface decimation; its worst run now peaks at 265 to 350 MB, with the same results; it filed `perf-018`, row 366); `perf-018` (row 366), `core-174`, and `ui-229` (rows 314 to 366) are ready, with `core-181` and `core-182`, and `ui-230` and `ai-093` (rows 345 and 346), `ui-231` and `testing-080` (rows 348 and 349), and `ai-095` (row 350), `ui-233` (row 352), and `core-184`, `core-185` and `core-186` (rows 353 to 355), and `perf-017` (row 356) and `ui-234` (row 357) and `ui-235` (row 358), and `ui-236` (row 359); `ui-228` (row 336) closed 2026-12-27 (from 641 to 1099 px the Assistant's sheet stands on the offline or update strip instead of over its buttons; it filed `ui-236`, row 359); `ui-227` (row 335) closed 2026-12-26 (on a phone the Analyse panel steps aside while the Library's sheet is open; it filed `ui-235`, row 358); `ui-232` (row 351) closed 2026-12-26 (a new answer in the Analyse panel comes into view; it filed `ui-234`, row 357); `perf-015` (row 330) closed 2026-12-26 (the factor in Lighten's pocket layout and in Vibration takes blocks of rows and columns, about 3 times as fast with the same results to the last bit; it filed `perf-017`, row 356); `core-175` (row 333) closed 2026-12-26 (a lightened mesh shows the stress of the stored mesh on fine cells, not the optimiser's coarse ones; it filed `core-184`, `core-185` and `core-186`, rows 353 to 355); `ui-226` (row 334) closed 2026-12-26 (on a phone the Analyse panel steps aside for the Assistant's sheet too; it filed `ui-233`); `ui-225` (row 328) closed 2026-12-26 (the Analyse panel holds its buttons at its foot at every width; it filed `ui-232`); `ai-092` (row 329) closed 2026-12-26 (**Undo AI turn** stays on after a stopped, failed or question-only turn and takes back the last turn that changed the model); `ai-091` (row 326) closed 2026-12-26 (both live MCP hosts send progress every 30 s on a queued or running call, so Claude Code no longer drops it at 60 s or 5 minutes; it filed `ai-095`); `ui-224` (row 327) closed 2026-12-26 (the Tilt test panel and the Overlap list stop above the navigation pad; it filed `ui-231` and `testing-080`); `ai-090` (row 325) closed 2026-12-26 (the local web MCP host keeps a session while its call runs or waits; it filed `ai-094`); `core-173` (row 324) closed 2026-12-26 (a Loft turns by the Twist typed instead of slipping to the next corner); `core-170` (row 321) closed 2026-12-26 (Lighten's pocket fit no longer refuses a part because a new pocket arrives all at once; the final answer rarely changes); `core-169` (row 320) closed 2026-12-26 (every browser engine gives the same Lighten result; it filed `core-182`); `core-172` (row 323) closed 2026-12-26 (points in the middle of a straight side no longer stop a Loft matching corners when the point counts differ); `core-171` (row 322) closed 2026-12-26 (curved Loft walls are built with the smooth surface's volume, the same whichever way they twist; it filed `core-176`, `core-177`, `core-178`, and `ui-229`); `ui-223` (row 317) closed 2026-12-26 (on a phone the sheets at the foot stand on the offline or update strip instead of over the tabs; it filed `ui-227` and `ui-228`); `ui-222` (row 316) closed 2026-12-26 (on a phone History's sheet is seen over an open Analyse panel, which comes back when it closes; it filed `ui-226`); `render-013` (row 313) closed 2026-12-26 (a large model stays drawn as far out as the camera goes); `core-156` (row 290) closed 2026-12-26 (Lighten cuts a bracket along two axes; it filed `perf-016` and `core-174`); `perf-014` (row 319) closed 2026-12-26 (multigrid preconditions the mesh optimisation's inner solves; it filed `perf-015` and made `core-156`, row 290, ready); `ai-088` (row 310) closed 2026-12-25 (**Stop** or a failed turn marks only its own rows **not kept**; it filed `ai-092`); `ui-221` (row 315) closed 2026-12-25 (from tablet width up the Analyse panel stops above the navigation controls; it filed `ui-224` and `ui-225`); `ai-087` (row 308) closed 2026-12-25 (`capture_view`'s `marker` takes `pathsMm`, so an agent without a viewport sees the hull's waterline; it also fixed a live-bridge limit that stopped most pictures and a solver crash on a weight near one end); `ai-089` (row 318) closed 2026-12-25 (the Mac app and its Claude desktop extension wait long enough for `lighten_part`; it filed `ai-090` and `ai-091`); `core-168` (row 314) closed 2026-12-25 (Loft joins matching corners to corners; it filed `core-171` to `core-173`); `core-167` (row 306) closed 2026-12-25 (Lighten's pockets and verdict no longer change with the size of the load; it filed `core-169` and `core-170`); `ui-220` (row 312) closed 2026-12-25 (a History row with many operands counts the rest and lists them all when selected); `ui-219` (row 311) closed 2026-12-25 (the Inspector's note on a combined shape sends you to History and **Edit**, and a sketch's row has a **Position** button); `ui-216` (row 305) closed 2026-12-25 (**Use the mesh now** ends Lighten's search for pockets and shows the mesh); `perf-013` (row 304) closed 2026-12-25 (multigrid preconditions every static solve: a block's Lighten went from about 130 s to about 45 s, still above the 23 to 36 s before `ai-086`; it filed `ai-089` and `perf-014`); `ui-217` (row 307) and `ui-218` (row 309) closed 2026-12-25 (**Show on part** frames the body above the Assistant sheet at phone and tablet width, which also clears the waterline's ring); `ui-215` (row 291) closed 2026-12-25 (on a phone the navigation toggle sits above the Analyse panel and its popup stays off the marker; it filed `ui-221`, `ui-222` and `ui-223`); `ai-086` (row 289) closed 2026-12-25 (**Lighten** lands a sketch of pockets and a Subtract when they pass a stress check against the mesh, and the mesh with the reason when they do not; it filed `perf-013`, `ui-216` and `core-167`); `core-166` (row 303) closed 2026-12-25 (a union, subtract, intersect, bisect or split after an Offset of a turned part no longer returns a broken solid); `core-158` (row 293) is marked failed; `ui-214` (row 286) closed 2026-12-25 (**Prints on** in the Lighten form: the side on the print bed, sent as the build direction and named in the assumptions; it filed and closed `testing-079`, a 180 s limit for the lightened bracket's unit case on a busy Mac); `core-164` (row 302) closed 2026-12-25 (the measure tool's surface area is right after an Offset of a turned part; it filed `core-166`); `core-163` (row 301) closed 2026-12-25 (the last filed overlap group, and one like it in a colour shell, export closed; it filed `core-165`, parked); `core-162` (row 300) closed 2026-12-25 (Print pieces no longer lays a turned, holed part on the wrong face; it filed `core-164`); `core-161` (row 298) closed 2026-12-25 (the two leftover groups and a third export closed, and the printability check reads the written triangles; it filed `core-163`); `testing-078` (row 299) closed 2026-12-25 (the lane tests that start child processes have 30 s limits, and the slowest solver test is a tenth of its time); `core-160` (row 297) closed 2026-12-25 (the cap face the serializer dropped is written; rare small open edges remain, `core-161`; it filed `core-162`); `io-068` (row 296) closed 2026-12-25 (a 3MF is compressed: the dense scan's went from 16.27 MB to 3.14 MB); `core-159` (row 295) closed 2026-12-25 (overlapping parts export closed in the six filed cases; rare gaps remain, and `docs/export.md` says so); `io-066` (row 294) closed 2026-12-25 (3MF export with each part's colour; not yet opened in a slicer, OWNER.md M50; it filed `io-067`, held on M50, `core-159` and `io-068`); `core-156` (row 290) is ready since `perf-014` closed. `core-155` (row 288) closed 2026-12-25 (a cut layout is traced into one sketch of pockets and one Subtract; nothing in the app calls it yet). The owner released the three on 2026-12-25 (OWNER.md Q307: go ahead, each part stress-checked, the mesh as the fallback). `core-154` (row 287) closed 2026-12-25 (the topology optimiser can be held to straight cuts along one axis; its 10 % gate is met on the seven agreed rows, and fragile: a fresh block fails it). `core-157` (row 292) closed 2026-12-25 (the lightening bench's `mesh` case now matches what `lighten_part` lands, and the decision's table is run again against it). `core-153` (row 285) closed 2026-12-24 (a lightened mesh's flat, axis-square held, loaded and kept faces now lie in the original's planes; it filed `core-157` and `core-158`). `ui-213` (row 284) closed 2026-12-24 (the Analyse panel folds to its title row and buttons while a marker or colours are on the part, so it no longer covers them; it filed `ui-215`). `ui-212` (row 283) closed 2026-12-24 (the Analyse panel's Stress analysis and Lighten refusals name the panel's own controls, not `cellCount` or a tool). `core-152` (row 281) closed 2026-12-24 (research: go in stages for a lightened part as editable pockets, the mesh kept as the fallback; printing as it sits still fails and the bracket is borderline). `ui-211` (row 279) closed 2026-12-24 (**Wing loads** in the Inspector's Analyse section, the spar picked from the project, no Assistant; it filed `ui-213`). `perf-012` (row 282) closed 2026-12-24 (the modal factor keeps each shared row list once, so a thin-walled box open at both ends now fits and answers in under 45 s). `ui-210` (row 278) closed 2026-12-24 (**Lighten** in the Inspector's Analyse section: a previewed, lighter part that Apply lands as one step Undo takes back, no Assistant). `perf-011` (row 280) closed 2026-12-24 (**Vibration** answers in seconds instead of running out of time: the stiffness is factored once; it filed `perf-012` for a thin open box). Before that, `ui-209` (row 277) closed 2026-12-23 (the Inspector's Analyse section gained Stress analysis: Stress or Vibration, the held face, the loaded face, the force and its direction, and the material in; a progress bar with Stop while the worker solves, the Assistant card's peak, where and margins out, and Show on part colouring the body with the legend, no Assistant) and `ui-208` (row 276) closed 2026-12-23 (the Inspector's Analyse section gained Strength check: how the bar is held, which end, the load and its direction in, the peak stress, where, and the margin in PLA and PETG out, no Assistant; the six-way side chooser `ui-209` and `ui-210` reuse) and `ui-207` (row 275) closed 2026-12-23 (the Inspector's Analyse section gained Where does it float?: weight, fresh or salt water and a speed in, the draught, trim, GM and hull speed out, no Assistant) and `ui-206` (row 274, filed 2026-12-23 by the owner) closed 2026-12-23 (the Inspector's Analyse section and the analysis panel, with Will it tip?); Before them, `ai-085` (row 273, filed 2026-12-23 by the owner) closed 2026-12-23 (`analyse_tipping`: the angle a standing part tips over at, the edge it goes first, and the way; scenario 40 added). Earlier, the 3D-print analysis tools (rows 241–268, 269) and (closed 2026-12-23) the Twist-sign finding `sketch-010`, starting with `ai-081`; `core-135` closed 2026-12-22 and made `core-140`, `core-146` and `core-147` ready; `core-136` closed 2026-12-22 and made `core-137`, `ai-077`, `testing-076` and `core-138` ready; `testing-076` closed 2026-12-22 (agent half; the printing waits on OWNER.md X19 and K10); `core-137` closed 2026-12-22 and made `testing-075` and `core-144` ready; `testing-075` closed 2026-12-22 (Phase 1; its Phase 2 cases are added by `core-141` and `core-142`); `ai-077` closed 2026-12-22 and made `ai-078` ready; `ai-078` closed 2026-12-22 and made `ui-205` ready; `ui-205` closed 2026-12-22 and made `testing-077` and `render-012` ready, and filed `ai-084`; `core-139` closed 2026-12-22 and made `build-049` ready; `core-140` closed 2026-12-23 and made `core-141` ready; `core-141` closed 2026-12-23 and made `core-142`, `core-143` and `core-145` ready; `testing-077` closed 2026-12-22 (scenarios 34 to 36; the live-model half is owed). `render-012` closed 2026-12-22 (the field view and legend, on a fixture field; the phone hand check is OWNER.md H14), which leaves `ai-080` waiting on `core-141` and `core-142` only. `core-147` closed 2026-12-23 (hydrostatics, righting arm and a rough resistance estimate; nothing calls it yet; Q287) and made `ai-083` ready. A waiting row joins the Findings table when the rows it waits on close. `testing-028` is not running (claim cleared 2026-12-17) and is held. Held: `io-061` (waits on the iPad check, OWNER.md I23), `data-016` (waits on the Mac quit check, OWNER.md M44), `testing-059` (waits for Playwright 1.66.0), `testing-027` (unblocks itself if `testing-028` finds the iOS 26.0 switch: `build-034` #1, handed over from `testing-044`). `core-138` closed 2026-12-22 and made `ai-079` ready; `ai-079` closed 2026-12-22 (`analyse_frame`; nothing waited on it). `core-144` closed 2026-12-22 (creep allowable and fatigue-life band; no caller yet, so two export-use allow-list entries). `build-049` closed 2026-12-23 (direct solver spike: PCG wins on solid bodies, a JavaScript LDLᵀ fixes thin parts, WASM size not measured; OWNER.md M49). `core-142` closed 2026-12-23 (natural frequencies and mode shapes by subspace iteration; nothing calls it yet, so `solveModalBlock` has its caller in `bench/analysis-solve.mjs`, no allow-list entry) and made `ai-080` ready. `ai-080` closed 2026-12-23 (`analyse_stress`: static and modal; thermal not wired although `core-145` has since closed; the tool contract gained async reads) and made `ai-081` ready. `core-148` closed 2026-12-23 in its narrow form (licences, health, CSP and input meshes; nothing built, so no size, time or failure rate, by the owner's choice after auto mode blocked the build): it filed `core-149` (the export's repair halves a thin skin; closed 2026-12-23, its follow-up `core-151` closed 2026-12-23: the repair's budget is capped at 0.1 mm³, so a thin skin survives in a body of 140 mm or more) and `core-150` (the measured build, held on OWNER.md Q290). `ai-084` closed 2026-12-23 (`capture_view` takes a `marker` with a point and a label and draws the ring and label into the picture; it stays a browser-only tool). `ai-081` closed 2026-12-23 (`lighten_part`: a topology-optimised mesh asset replaces the body, the original hidden; it fixed a NaN in `core-143`'s overhang filter; nothing waited on it). `ai-082` closed 2026-12-23 (`analyse_wing`: lift, root shear and moment, a stall-speed estimate and the spar's stress through `check_strength`'s section check; the real span is asked for or stated, Q286; scenario 38 added; filed the Show on part marker hiding behind the Assistant sheet on a phone, now `ui-217`). `ai-083` closed 2026-12-23 (`analyse_hull`: draught, freeboard, trim, GM with a verdict, hull speed and power for a model boat, and the waterline drawn on the hull by an extended Show on part marker; scenario 39 added; Q294). |
| ⚠ [`core-158`](FIND-core-158-lighten-peak-is-solved-on-the-unmoved-cubes.md) A lightened part's peak stress is solved on cubes the stored mesh has moved from | finding | low | sonnet | ▶ Ready (Next up row 293) |
| [`core-182`](FIND-core-182-pocket-layout-still-turns-on-tiny-differences.md) Lighten's pocket layout still turns on tiny differences in the load or the part | finding | low | opus | Held (owner question, OWNER.md Q329) |
| [`ai-096`](FIND-ai-096-assistant-is-not-told-a-loft-twist-was-not-followed.md) The assistant is not told when a Loft could not follow a Twist | finding | low | sonnet | ▶ Ready (Next up row 377) |
| [`testing-082`](FIND-testing-082-strength-side-grid-check-reads-three-rows.md) The strength panel's 3 × 2 side grid check sometimes reads three rows on chromium-phone | finding | low | sonnet | ▶ Ready (Next up row 378) |
| [`testing-083`](FIND-testing-083-heavy-share-link-copy-stays-incomplete-on-firefox-phone.md) The heavy share link's copy test sometimes reads an incomplete shared view on firefox-phone | finding | low | sonnet | ▶ Ready (Next up row 384) |
| [`testing-084`](FIND-testing-084-two-axis-lighten-test-runs-out-of-time-under-load.md) The two-axis Lighten test sometimes runs out of Lighten's 5 minutes under load | finding | low | sonnet | ▶ Ready (Next up row 386) |
| [`ui-240`](FIND-ui-240-connect-card-half-sheet-on-a-tablet-from-700-px.md) On a tablet in landscape the Assistant's Half sheet still cuts off Send while Connect an agent shows | finding | low | sonnet | ▶ Ready (Next up row 387) |
| [`core-203`](FIND-core-203-lightened-mesh-peak-still-moves-with-cell-size.md) A lightened mesh's peak and margin still move by up to 30 % with the cell size | finding | low | opus | ▶ Ready (Next up row 385) |
| [`core-207`](FIND-core-207-written-stl-open-where-the-kernel-counts-none.md) A written STL can have open sides that the kernel counts as none | finding | medium | opus | ▶ Ready (Next up row 391) |
| [`core-208`](FIND-core-208-wing-split-open-at-some-heights.md) Splitting the 64-slice wing at 14 heights leaves its lower piece open | finding | low | opus | ▶ Ready (Next up row 392) |
| [`core-209`](FIND-core-209-tilted-unions-and-subtractions-write-bad-sides.md) A few unions and subtractions of slightly tilted shapes write bad sides | finding | low | opus | ▶ Ready (Next up row 393) |
| [`core-210`](FIND-core-210-fillet-under-8-microns-is-refused.md) A Fillet with a radius under 0.008 mm is refused with "slices do not correspond" | finding | low | opus | ▶ Ready (Next up row 394) |
| [`core-211`](FIND-core-211-rim-too-wide-for-the-face-shows-kernel-text.md) A Fillet or Chamfer too wide for a narrow face still shows the kernel's own text | finding | low | sonnet | ▶ Ready (Next up row 395) |
| [`core-212`](FIND-core-212-loft-still-depends-on-facing-for-regular-bottoms.md) A Loft over a circle, a regular polygon, a rounded outline or a gear still depends on which way it faces | finding | low | opus | ▶ Ready (Next up row 396) |
| [`ui-239`](FIND-ui-239-scale-readout-under-home-and-views-at-320-with-the-offline-strip.md) On a 320 x 568 phone the scale readout sits under Home and Views when the Assistant and the offline strip are up | finding | low | sonnet | ▶ Ready (Next up row 379) |
| [`core-200`](FIND-core-200-strength-and-stress-show-a-margin-below-one-with-no-line.md) Strength check and Stress analysis show a margin below 1 with no line saying the part would break | finding | low | sonnet | ▶ Ready (Next up row 380) |
| [`core-201`](FIND-core-201-lightened-mesh-bevels-are-lopsided.md) A lightened mesh of a symmetric part has two bevelled edges and two square ones | finding | low | opus | ▶ Ready (Next up row 381) |
| [`core-202`](FIND-core-202-stress-analysis-bends-a-pulled-lightened-mesh.md) Stress analysis bends a lightened part that is pulled straight: 2.6 times the movement Lighten worked out | finding | medium | opus | ▶ Ready (Next up row 382) |
| [`ai-097`](FIND-ai-097-extension-retry-that-breaks-says-not-reachable.md) The desktop extension says WarpCad is not reachable when a retried call may have landed | finding | low | sonnet | ▶ Ready (Next up row 383) |
| [`core-190`](FIND-core-190-other-booleans-still-use-the-faulty-merge.md) Union, Subtract and Fillet still merge flat faces with JSCAD's faulty sweep | finding | medium | opus | ▶ Ready (Next up row 362) |
| [`core-192`](FIND-core-192-loft-between-symmetric-outlines-can-lean.md) A Loft between two symmetric outlines can lean to one side | finding | low | opus | ▶ Ready (Next up row 365) |
| [`perf-018`](FIND-perf-018-lighten-pocket-layout-garbage-in-webkit.md) Lighten's pocket layout can leave hundreds of MB uncollected in WebKit | finding | low | sonnet | ▶ Ready (Next up row 366) |
| [`core-193`](FIND-core-193-a-right-hand-worm-is-lighter-and-cuts-are-sensitive-to-its-walls.md) A right-hand worm is lighter than a left-hand one | finding | low | opus | ▶ Ready (Next up row 367) |
| [`core-194`](FIND-core-194-cuts-through-twisted-sketches-leave-more-near-coincident-points.md) Cuts through twisted sketches leave more near-coincident points | finding | low | opus | ▶ Ready (Next up row 368) |
| [`core-195`](FIND-core-195-one-loft-plan-for-every-slice.md) One Loft plan serves every slice | finding | low | opus | ▶ Ready (Next up row 371) |
| [`core-196`](FIND-core-196-a-wrong-corner-still-joined-with-side-points.md) A few Lofts with side points still join a wrong corner | finding | low | opus | ▶ Ready (Next up row 372) |
| 293 | ⚠ Failed 2026-12-25, branch lane/app-core-158-1 in lane a3 | `FIND` | [`core-158`](FIND-core-158-lighten-peak-is-solved-on-the-unmoved-cubes.md) A lightened part's peak stress is solved on cubes the stored mesh has moved from | sonnet |
| 362 | ▶ Ready | `FIND` | [`core-190`](FIND-core-190-other-booleans-still-use-the-faulty-merge.md) Union, Subtract and Fillet still merge flat faces with JSCAD's faulty sweep | opus |
| 365 | ▶ Ready | `FIND` | [`core-192`](FIND-core-192-loft-between-symmetric-outlines-can-lean.md) A Loft between two symmetric outlines can lean to one side | opus |
| 366 | ▶ Ready | `FIND` | [`perf-018`](FIND-perf-018-lighten-pocket-layout-garbage-in-webkit.md) Lighten's pocket layout can leave hundreds of MB uncollected in WebKit | sonnet |
| 367 | ▶ Ready | `FIND` | [`core-193`](FIND-core-193-a-right-hand-worm-is-lighter-and-cuts-are-sensitive-to-its-walls.md) A right-hand worm is lighter than a left-hand one, and cuts through a bored worm are sensitive to its walls | opus |
| 368 | ▶ Ready | `FIND` | [`core-194`](FIND-core-194-cuts-through-twisted-sketches-leave-more-near-coincident-points.md) A hole cut through a twisted sketch leaves more nearly coincident points than before | opus |
| 369 | ▶ Ready | `FIND` | [`ui-237`](FIND-ui-237-short-phone-windows-navigation-and-analyse-panel-over-the-toolbar.md) In a short phone window the navigation controls and the Analyse panel reach over the Operations toolbar | sonnet |
| 370 | ▶ Ready | `FIND` | [`ui-238`](FIND-ui-238-stray-list-bullet-beside-the-held-analyse-buttons.md) A list bullet shows beside the buttons held at the Analyse panel's foot | sonnet |
| 371 | ▶ Ready | `FIND` | [`core-195`](FIND-core-195-one-loft-plan-for-every-slice.md) One Loft plan serves every slice, so a slice with another number of corners can cancel a mend | opus |
| 372 | ▶ Ready | `FIND` | [`core-196`](FIND-core-196-a-wrong-corner-still-joined-with-side-points.md) A few Lofts with side points still join a wrong corner | opus |
| [`core-197`](FIND-core-197-lighten-accepts-a-face-over-air.md) Lighten accepts beds where a held, loaded or kept face hangs over air | finding | medium | opus | ▶ Ready (Next up row 373) |
| [`core-198`](FIND-core-198-lighten-over-the-overhang-limit-is-not-told.md) Lighten can land a shape over its overhang limit and the panel is not told | finding | medium | opus | ▶ Ready (Next up row 374) |
| [`core-199`](FIND-core-199-rounded-outlines-the-loft-still-pinches.md) Some rounded outlines with a side point still pinch a Loft | finding | low | opus | ▶ Ready (Next up row 376) |
| [`testing-081`](FIND-testing-081-webkit-tablet-drops-presses-after-arming-line.md) webkit-tablet drops presses made at once after arming Line on a second slice | finding | low | sonnet | ▶ Ready (Next up row 375) |
| 373 | ▶ Ready | `FIND` | [`core-197`](FIND-core-197-lighten-accepts-a-face-over-air.md) Lighten accepts beds where a held, loaded or kept face hangs over air | opus |
| 374 | ▶ Ready | `FIND` | [`core-198`](FIND-core-198-lighten-over-the-overhang-limit-is-not-told.md) Lighten can land a shape over its overhang limit and the panel is not told | opus |
| 375 | ▶ Ready | `FIND` | [`testing-081`](FIND-testing-081-webkit-tablet-drops-presses-after-arming-line.md) webkit-tablet drops presses made at once after arming Line on a second slice | sonnet |
| 376 | ▶ Ready | `FIND` | [`core-199`](FIND-core-199-rounded-outlines-the-loft-still-pinches.md) Some rounded outlines with a side point still pinch a Loft | opus |
| 377 | ▶ Ready | `FIND` | [`ai-096`](FIND-ai-096-assistant-is-not-told-a-loft-twist-was-not-followed.md) The assistant is not told when a Loft could not follow a Twist | sonnet |
| 378 | ▶ Ready | `FIND` | [`testing-082`](FIND-testing-082-strength-side-grid-check-reads-three-rows.md) The strength panel's 3 × 2 side grid check sometimes reads three rows on chromium-phone | sonnet |
| 379 | ▶ Ready | `FIND` | [`ui-239`](FIND-ui-239-scale-readout-under-home-and-views-at-320-with-the-offline-strip.md) On a 320 x 568 phone the scale readout sits under Home and Views when the Assistant and the offline strip are up | sonnet |
| 380 | ▶ Ready | `FIND` | [`core-200`](FIND-core-200-strength-and-stress-show-a-margin-below-one-with-no-line.md) Strength check and Stress analysis show a margin below 1 with no line saying the part would break | sonnet |
| 381 | ▶ Ready | `FIND` | [`core-201`](FIND-core-201-lightened-mesh-bevels-are-lopsided.md) A lightened mesh of a symmetric part has two bevelled edges and two square ones | opus |
| 382 | ▶ Ready | `FIND` | [`core-202`](FIND-core-202-stress-analysis-bends-a-pulled-lightened-mesh.md) Stress analysis bends a lightened part that is pulled straight: 2.6 times the movement Lighten worked out | opus |
| 383 | ▶ Ready | `FIND` | [`ai-097`](FIND-ai-097-extension-retry-that-breaks-says-not-reachable.md) The desktop extension says WarpCad is not reachable when a retried call may have landed | sonnet |
| 384 | ▶ Ready | `FIND` | [`testing-083`](FIND-testing-083-heavy-share-link-copy-stays-incomplete-on-firefox-phone.md) The heavy share link's copy test sometimes reads an incomplete shared view on firefox-phone | sonnet |
| 385 | ▶ Ready | `FIND` | [`core-203`](FIND-core-203-lightened-mesh-peak-still-moves-with-cell-size.md) A lightened mesh's peak and margin still move by up to 30 % with the cell size | opus |
| 386 | ▶ Ready | `FIND` | [`testing-084`](FIND-testing-084-two-axis-lighten-test-runs-out-of-time-under-load.md) The two-axis Lighten test sometimes runs out of Lighten's 5 minutes under load | sonnet |
| 387 | ▶ Ready | `FIND` | [`ui-240`](FIND-ui-240-connect-card-half-sheet-on-a-tablet-from-700-px.md) On a tablet in landscape the Assistant's Half sheet still cuts off Send while Connect an agent shows | sonnet |
| 388 | ▶ Ready | `FIND` | [`core-204`](FIND-core-204-open-keeps-the-good-steps.md) Open and restore refuse a whole project when one step can't be built | opus |
| 389 | ▶ Ready | `FIND` | [`core-205`](FIND-core-205-rim-fills-a-small-step.md) A Fillet or Chamfer silently removes or fills a small upright step inside its radius | opus |
| 390 | ▶ Ready | `FIND` | [`core-206`](FIND-core-206-rim-refused-on-a-turned-and-moved-holed-body.md) A Fillet or Chamfer is refused on some upright bodies with a hole that were turned and moved | opus |
| 391 | ▶ Ready | `FIND` | [`core-207`](FIND-core-207-written-stl-open-where-the-kernel-counts-none.md) A written STL can have open sides that the kernel counts as none | opus |
| 392 | ▶ Ready | `FIND` | [`core-208`](FIND-core-208-wing-split-open-at-some-heights.md) Splitting the 64-slice wing at 14 heights leaves its lower piece open | opus |
| 393 | ▶ Ready | `FIND` | [`core-209`](FIND-core-209-tilted-unions-and-subtractions-write-bad-sides.md) A few unions and subtractions of slightly tilted shapes write bad sides | opus |
| 394 | ▶ Ready | `FIND` | [`core-210`](FIND-core-210-fillet-under-8-microns-is-refused.md) A Fillet with a radius under 0.008 mm is refused with "slices do not correspond" | opus |
| 395 | ▶ Ready | `FIND` | [`core-211`](FIND-core-211-rim-too-wide-for-the-face-shows-kernel-text.md) A Fillet or Chamfer too wide for a narrow face still shows the kernel's own text | sonnet |
| 396 | ▶ Ready | `FIND` | [`core-212`](FIND-core-212-loft-still-depends-on-facing-for-regular-bottoms.md) A Loft over a circle, a regular polygon, a rounded outline or a gear still depends on which way it faces | opus |

---

## Held — not run by /run-todos

**Native app (M19), the rows that leave this Mac.** Owner rule 2026-11-13, kept 2026-11-15: nothing for the native app is pushed
yet, to GitHub or to the App Store. The local rows run (owner, 2026-11-15); the held ones are listed under "Still held" in
[M19](#m19--native-ios-app-tauri).

**Findings that wait on one owner item** (each is in [`TODO/OWNER.md`](OWNER.md); `/owner` moves the row into the Findings table when the item is answered):

- [`testing-028`](FIND-testing-028-verify-native-dialog-checks-with-computer-use.md) Native dialogs, the Mac app and the iOS Simulator's own screens, with computer use (5 + 19 rows). **Held, not running** (started 2026-11-17 in the Claude desktop app, never finished; the claim was cleared 2026-12-17) (OWNER.md U2 done); not in the runner's queue
- [`testing-058`](FIND-testing-058-drive-owner-checks-that-need-computer-use.md) Owner checks that need computer use or the Simulator. Runs in the Claude desktop app, with or after `testing-028`; not in the runner's queue
- [`testing-027`](FIND-testing-027-verify-ios-safari-checks-in-the-simulator.md) iOS Safari checks in the Simulator (34 rows). iOS 27.2 simulators have no Remote Automation switch; `testing-044` installed the iOS 26.0 runtime; `testing-028` (`build-034` #1) opens its Settings › Safari › Advanced and un-holds this row itself if the switch is there

- [`io-061`](../../warpcad-native/TODO/M19-io-061-an-icloud-drive-project-may-not-read-on-ios.md) A project opened in place from iCloud Drive may not be readable on iOS. A hypothesis; no device has shown it. Held until the iPad check (OWNER.md I23) passes (close the file as verified, no code change) or fails (then the fix in its Proposed fix runs). Local only, never pushed

- [`data-016`](../../warpcad-native/TODO/M19-data-016-quitting-within-half-a-second-of-an-edit-may-lose-it.md) Quitting the desktop app within half a second of an edit may lose it. A hypothesis; nobody has driven Cmd+Q on the built app. Held until the Mac quit check (OWNER.md M44) passes (close the file as verified, no code change) or fails (then the bounded-wait fix in its Proposed fix runs). Local only, never pushed

- [`core-150`](FIND-core-150-measured-tetrahedral-mesher-build.md) Measured tetrahedral-mesher build: a GMP-free fTetWild to WASM, timed on the spike's inputs. The measured half of `core-148`, which closed in its narrow form on 2026-12-23 because auto mode blocked the build. **Decided 2026-12-24 (owner):** not yet; ask again when a stress error at a curved surface matters. TetGen and Gmsh stay off the list, only the GMP-free fTetWild would be measured, and the CSP is decided at adoption (Q275, Q276, Q288 to Q290); not in the runner's queue

- [`io-067`](FIND-io-067-3mf-preassign-filaments-and-part-names-in-orcaslicer.md) Preassign filaments in OrcaSlicer and keep part names, through slicer metadata. Held on OWNER.md M50: open a two-colour 3MF in the slicer first.

- [`core-182`](FIND-core-182-pocket-layout-still-turns-on-tiny-differences.md) Lighten's pocket layout still turns on tiny differences in the load or the part. Measured 2026-12-27, nothing kept: the steadier candidate broke one clause of its rule. Held on OWNER.md Q329; not in the runner's queue

**Findings that wait on an upstream release:**

- [`testing-059`](FIND-testing-059-playwright-165-firefox-fires-cancel-when-a-file-chooser-opens.md) Take Playwright 1.66. 1.65's Firefox fires `cancel` when a file chooser opens (Playwright's bug, not the app's); the fix is in prereleases only. Held until `npm view @playwright/test version` prints 1.66.0 or later (OWNER.md W9), or Q187 picks the nightly

**Device checks:**

- None. `testing-043` closed 2026-11-23 (its desktop half ran; its iPad half is OWNER.md I1-I4, now pointing at that id).

---

## Decided 2026-10-24 and still waiting on you

**Decided 2026-10-24**

1. **Threads:** `core-074` no longer depends on `core-073`, so the M5 threads pair is ready. The JSCAD V3 family
   (`core-066`–`core-073`) stays deferred.
2. **Push:** `testing-007` is closed (2026-10-26); push `9d0b5de` and `dedfbc0` once a full e2e run is green. Nothing is pushed yet.
3. **Rows:** `ui-079`, `testing-009`, `testing-005` and `testing-010` now have rows in the Findings table, so `/run-todos` reaches them.
4. **Order:** `ui-079` is second in Next up. (Superseded the same day by item 5: M19 now runs first.)
5. **Native iOS app (M19):** built with **Tauri 2, not Capacitor**, overriding the decision record's
   recommendation (`docs/decisions/native-mobile-shell.md`, "Owner decision"); in the sibling repository
   `~/src/@WarpCad/warpcad-native`; bundles the full build; includes local file access and an MCP server inside the
   app. Scheduled first.

**Still waiting on you**

- **For M19 to start `build-019`:** membership and bundle identifier `com.warpcad.app` were cleared 2026-10-31, but **as of 2026-11-08 the owner cannot sign anything yet**. Next up row 7 lists the signing setup. Every device install waits on it; Next up rows 1–7 do not.
  - **Decided 2026-11-12:** the signing setup is done except the Apple Distribution certificate. Done: paid team signed in under Xcode's Apple Accounts, App ID `com.warpcad.app` registered, App Store Connect app record created, iPhone "Socrates" visible to Xcode, Developer Mode on for the iPad (the iPhone's was not confirmed), App Store Connect API key (App Manager) in `~/.private_keys/` (mode 600; key ID kept out of the repo). Not done: the distribution certificate, because Xcode 27's Apple Accounts pane has no Manage Certificates button; `build-019` lets automatic signing create it on the first build and stops with the error if it can't. Row 7 is cleared, so `build-019` is ready.
  - **Superseded 2026-11-13:** `build-019` is held with the rest of M19. Nothing for the native app is pushed yet, to GitHub or the App Store.
- **For M19 to finish `build-020`:** the price amount and countries, and the Part 6 review in `docs/decisions/app-store-licensing.md`. **Decided 2026-11-07:** the owner will not contact a lawyer, so Part 6 has no outside reviewer and stays not done in substance; the store submission is still gated on it as written. Help-content and prose licence are decided (see below). iPad scope and Sentry were decided 2026-11-07 (see `build-020`). The
  submission itself is yours.
  - **Decided 2026-11-07 (in `build-020`):** paid app at one price, age rating 4+. Help GIFs fetched from the web, not bundled. **Decided 2026-11-07:** the app loads all Help from the web and ships none of it (prose licence option (b)). Still open: the price amount and countries, and the Part 6 legal review.

**Decided 2026-11-12:** no workflows run on GitHub. `warpcad-native` gets no remote for now (the question of where to push it is closed by this), and `build-027` keeps only its local half: the `npm run check` script and the `deny.toml` fix. Owner reason: "I don't want any workflows running on github." ~~Not decided: whether to delete the existing `warpcad-native/.github/workflows/windows.yml`, which cannot run without a remote~~ Moot 2026-11-16: `warpcad-native` has no `.github/` directory on any branch, so there is nothing to delete. Still not decided: whether a local `pre-push` hook should stand in for CI.

**Decided 2026-11-12:** push the 20 unpushed commits on `main` after a full unit run and a full e2e run are green on the current HEAD and the three uncommitted doc edits (`TROUBLESHOOTING.md`, `docs/decisions/release.md`, `docs/native-apps.md`) are committed. Pushing still needs the owner's go-ahead at the moment of the push. No reason beyond the recommendation was given.

**Decided 2026-11-13:** push `main` (55 unpushed commits) after the current loop's check-in: commit `ui-113`, run the full unit and full e2e matrix once on the final HEAD, then push, still with the owner's go-ahead at the moment of the push. Supersedes the 2026-11-12 push count of 20. No reason beyond the recommendation was given.

**Decided 2026-12-18:** push `main` (47 unpushed commits at the time) after a clean run: wait for the runner to finish, run the full tests on the final commit, then push, still with the owner's go-ahead at the moment of the push. No reason beyond the recommendation was given.

**Deferred 2026-10-27:** start `build-017` (the Tauri scaffold) next? — parked, no decision yet.

**Deferred 2026-10-29:** start `build-017` (the Tauri scaffold) next? — parked, no decision yet.

**Decided 2026-10-31:** start `build-017` now. Run order unchanged (it is already row 1 of Next up).

**Decided 2026-10-31:** bundle identifier `com.warpcad.app` confirmed. The Apple Developer Program membership is not active yet, so `build-019` stays blocked on it.

**Decided 2026-10-31:** the Apple Developer Program membership is now active. The owner step for `build-019` is cleared; `build-019` still waits on `build-017`.

**Deferred 2026-11-02:** where the native app repository (`warpcad-native`) lives. `build-017` assumes `~/src/@WarpCad/warpcad-native`, which is not on this machine — parked, no decision yet.

**Decided 2026-11-07:** create the native repository at `~/src/@WarpCad/warpcad-native`, as `build-017` specifies. The task creates it and stops before any GitHub remote.

- **Owner steps on `build-016`** (dual licence): Part 4 (repository settings) and Part 6 (review) are still open in
  `TODO/VERIFY.md`. The row is marked done, so these are tracked only there.

---

## All open work

Every open task, with where it stands. Only the rows marked ▶ or ⏳ are in the runner's queue (the Findings table).

| Task | Kind | Priority | Model | State |
|---|---|---|---|---|
| [`core-150`](FIND-core-150-measured-tetrahedral-mesher-build.md) Measured tetrahedral-mesher build: a GMP-free fTetWild to WASM, timed on the spike's inputs | feature | low | opus | Held (owner, 2026-12-24: not yet) |
| [`testing-045`](FIND-testing-045-drive-github-gist-and-repo-checks.md) Gist and hosted-save checks against real GitHub (7 of 9 rows settled; `io-011`, `io-035` #4 left) | finding | medium | sonnet | Deferred 2026-12-18 (owner runs it by hand) |
| [`testing-059`](FIND-testing-059-playwright-165-firefox-fires-cancel-when-a-file-chooser-opens.md) Take Playwright 1.66 | finding | medium | sonnet | Held (upstream release) |
| [`testing-058`](FIND-testing-058-drive-owner-checks-that-need-computer-use.md) Owner checks that need computer use or the Simulator | finding | medium | sonnet | Held (desktop app) |
| [`testing-027`](FIND-testing-027-verify-ios-safari-checks-in-the-simulator.md) Drive the VERIFY.md iOS Safari behaviour checks in the iOS Simulator | finding | high | sonnet | Held (owner first) |
| [`testing-028`](FIND-testing-028-verify-native-dialog-checks-with-computer-use.md) Drive the VERIFY.md checks blocked on native OS dialogs and private windows, with computer use | finding | medium | sonnet | Held (not running; claim cleared 2026-12-17) |
| [`build-019`](../../warpcad-native/TODO/M19-build-019-ios-signing-and-testflight.md) Signing and a TestFlight build (M19) | feature | high | sonnet | Held (native) |
| [`testing-011`](../../warpcad-native/TODO/M19-testing-011-acceptance-scenario-28-ios-app.md) Scenario 28 on the device, then the free-form pass (M19) | feature | high | sonnet | Held (native) |
| [`build-020`](../../warpcad-native/TODO/M19-build-020-app-store-submission-readiness.md) Listing, privacy, licence audits; stops before Submit (M19) | feature | high | sonnet | Held (native) |
| [`io-026`](../../warpcad-native/TODO/M19-io-026-lidar-scan-to-mesh-part.md) Scan an object with the iPad Pro's LiDAR into My parts (1.1) (M19) | feature | medium | opus | Held (native) |
| [`testing-035`](../../warpcad-native/TODO/M19-testing-035-device-checks-from-architecture-audit.md) Check the architecture audit's nine browser assumptions on real web views (M19) | finding | medium | sonnet | Held (desktop app, computer use) |
| [`build-030`](../../warpcad-native/TODO/M19-build-030-universal-links-open-share-links-in-the-app.md) Share links open in the installed app (universal links; 1.1) (M19) | feature | medium | sonnet | Held (native) |
| [`build-036`](../../warpcad-native/TODO/M19-build-036-macos-distribution.md) Mac app: entitlements, hardened runtime, signing, notarized or Mac App Store build (M19) | feature | medium | sonnet | Held (native) |
| [`build-037`](../../warpcad-native/TODO/M19-build-037-android-play-store-readiness.md) Android app: manifest, backups, credentials, signing, Play internal testing (M19) | feature | low | sonnet | Held (native) |
| [`build-038`](../../warpcad-native/TODO/M19-build-038-windows-distribution.md) Windows app: build, sign, test, choose a store (M19) | feature | low | sonnet | Held (native) |
| [`core-065`](DEFER-core-065-wood-screw-holes-cite-asme-not-albany.md) Wood-screw hole table cites ASME B18.6.1 instead of Albany County Fasteners' chart (was M18) | finding | high | sonnet | Deferred 2026-11-07 |
| [`testing-002`](DEFER-testing-002-acceptance-scenario-19-gear-train.md) Acceptance scenario 19, the gear train (was M11) | feature | medium | sonnet | Deferred 2026-11-07 |
| [`docs-021`](DEFER-docs-021-media-gears-and-porting-guide.md) Gear docs media and a "porting a jscad-gears script" guide (was M11) | feature | low | sonnet | Deferred 2026-11-07 |
| [`perf-010`](DEFER-perf-010-quick-tilt-check-over-30-ms-with-every-body-shown.md) The quick tilt check is over its 30 ms target with every body shown | finding | low | opus | Deferred 2026-12-14 (Q207) |
| [`core-165`](DEFER-core-165-two-small-gaps-on-seed-77120263.md) Close the two small gaps left on seed 77120263 | finding | low | opus | Deferred 2026-12-25 (Q311) |
| `core-092` Threaded spigot split joint: screw two pieces together (`core-075`'s follow-up, after `core-091`) | reserved | — | — | 📝 no file yet |
| `data-012` Tombstone and position-key compaction (`data-011` measured the section at 34-43% of an edited file) | reserved | — | — | 📝 no file yet |
| `io-013` Import another project's bodies into this one (id remap) | reserved | — | — | 📝 no file yet |
| `ai-019` Standalone live-bridge host: `mcp/server.js --live` over a loopback WebSocket | reserved | — | — | 📝 no file yet |
| `ai-018` Relax `ai-012`'s one-writer refusals now that a merge exists | reserved | — | — | 📝 no file yet |
| [`io-061`](../../warpcad-native/TODO/M19-io-061-an-icloud-drive-project-may-not-read-on-ios.md) A project opened in place from iCloud Drive may not be readable on iOS (hypothesis, device check) (local only, never pushed) | finding | medium | sonnet | Held (owner device check, OWNER.md I23) |
| [`data-016`](../../warpcad-native/TODO/M19-data-016-quitting-within-half-a-second-of-an-edit-may-lose-it.md) Quitting the desktop app within half a second of an edit may lose it (hypothesis) (local only, never pushed) | finding | medium | sonnet | Held (owner Mac check, OWNER.md M44) |
| [`ui-237`](FIND-ui-237-short-phone-windows-navigation-and-analyse-panel-over-the-toolbar.md) In a short phone window the navigation controls and the Analyse panel reach over the Operations toolbar | finding | low | sonnet | ▶ Ready (Next up row 369) |
| [`ui-238`](FIND-ui-238-stray-list-bullet-beside-the-held-analyse-buttons.md) A list bullet shows beside the buttons held at the Analyse panel's foot | finding | low | sonnet | ▶ Ready (Next up row 370) |
| [`core-204`](FIND-core-204-open-keeps-the-good-steps.md) Open and restore refuse a whole project when one step can't be built | finding | medium | opus | ▶ Ready (Next up row 388) |
| [`core-205`](FIND-core-205-rim-fills-a-small-step.md) A Fillet or Chamfer silently removes or fills a small upright step inside its radius | finding | low | opus | ▶ Ready (Next up row 389) |
| [`core-206`](FIND-core-206-rim-refused-on-a-turned-and-moved-holed-body.md) A Fillet or Chamfer is refused on some upright bodies with a hole that were turned and moved | finding | medium | opus | ▶ Ready (Next up row 390) |

---

## Open milestones

[↑ Contents](#contents)

M18 has only owner steps and M15 has only reserved ids, so `/run-todos` works from one table: Findings (M19's local rows are all done).
M20 is done ([ROADMAP-DONE.md](ROADMAP-DONE.md#m20--home-page-at-warpcadcom)). The open rows of M5, M11 and M18 were deferred on 2026-11-07 and are listed
under [Deferred](#open-work-outside-any-milestone).

### M19 — Native iOS app (Tauri)

[↑ Contents](#contents)

> **Widened 2026-10-26: targets are iOS, iPadOS, macOS, Android and Windows.** `build-017` scaffolds all five
> and ends by **moving every native-app TODO (`build-018`–`build-020`, `render-006`, `io-014`, `io-015`, `ai-025`,
> `ai-026`, `testing-011`) into `warpcad-native/TODO/`**; this section then shrinks to a pointer to
> `~/src/@WarpCad/warpcad-native/TODO/ROADMAP.md`. The rows below keep their iOS wording until that move; the
> per-platform follow-ups are filed there, since 2026-11-13: `build-036` (macOS), `build-037` (Android, Play) and `build-038` (Windows).

Added 2026-10-24 at the owner's request, scheduled first. The owner's goal is a native iOS app, working and ready to
publish, this weekend. It is built with **Tauri 2**, overriding the Capacitor recommendation in
`docs/decisions/native-mobile-shell.md` (see its "Owner decision" section for what changes). It lives in the
**sibling repository `~/src/@WarpCad/warpcad-native`**, which bundles this repository's `npm run build:native`
output. So most rows change **both repositories**: commit each one separately, and retire the row in this repository's
commit. The new repository has no pre-push gate of its own; its gates are `cargo fmt`, `clippy` and `cargo deny`
(`build-017`).

Playwright cannot drive a WKWebView inside an app. Each row's `*.e2e.js` runs at `/` with a fake Tauri boundary
(`e2e/fixtures/nativeShell.js`, `build-017`), and each row is checked on the macOS shell and the iOS simulator, which need no signing. **The device checks for
`render-006`, `io-014`, `io-015`, `ai-025` and `ai-026` are all in scenario 28** (`testing-011`, steps 3–9), so those
rows close without a device.
Scenario 28 (`testing-011`) is the one acceptance check only the device can pass.

**Filed 2026-11-13 from the native audit** (code, TODO files and release path, read on `probe/io-026` and `main`). The
order to run them, and the gates for the iPad test, the GitHub push and each store, are in
[`RELEASE-CHECKLIST.md`](../../warpcad-native/TODO/RELEASE-CHECKLIST.md). **The owner reordered M19 the same day:** the first device install is a
local build over the cable (`testing-037`), then GitHub, then App Store Connect. That supersedes the "Order" list below.

> **Decided 2026-11-16 (owner):** "I'm at the ipad now." `testing-037` (the local iPad pass) is unparked and ready. Its install and
> checklist run are for a `/fix-todo testing-037` session with the owner present; the pass ran that day (22 of 33 checks passed; 3 failed, filed as `build-040`, `io-034` and `ai-043`; 8 not run).
> **Decided 2026-11-16 (owner):** close now, file the rest. `testing-037` is out of the runner's queue. Its `status:` field closes through `/fix-todo testing-037`. The 8 unrun checks (D4, E6, F2 to F5, G, H) are to be filed as their own rows, not yet filed.
>
> **Decided 2026-11-17 (owner, in `/whats-next`):** commit the three filed rows (`build-040`, `io-034`, `ai-043`) and the `testing-037` status edit in `warpcad-native`. Leave `scripts/ios-release.sh`, the Xcode project, `Info.plist` and `src-tauri/plugins/` uncommitted: their origin is not yet known. Committed in `warpcad-native` as `725aad7`; those four paths are still uncommitted.
>
> **Decided 2026-11-23 (owner):** clean all three. The origins were traced: the `ios-release.sh` `--debug` edit is `testing-037` step 1 (commit it); the `DEVELOPMENT_TEAM` line in `project.pbxproj` and the two `Info.plist` keys were written by a build whose restore trap did not run (restore them, never commit the team ID); `src-tauri/plugins/lidar/.tauri/` is a `probe/io-026` build cache (delete it). `testing-037` (row 117) does it.
>
> **Decided 2026-11-17 (owner, in `/whats-next`):** file the eight unrun iPad checks (D4, E6, F2 to F5, G, H) now as held rows in `warpcad-native`. Superseded by the owner-queue triage below: no row files were written.
>
> **2026-11-17 (owner-queue triage):** the eight checks are items in `TODO/OWNER.md` instead of separate row files: H → I5, F2-F5 → I9-I12 (wait on I20, the F1 re-check, since `ai-043` closed 2026-11-23), G → I13 (waits on the probe build), D4 → W1 (overnight), E6 → Z1 (parked, API key). The bookkeeping commit above is `testing-044` step 0.
>
> **Decided 2026-11-15 (owner):** "Continue adding things, but do not push the native repo yet. Test on this mac or
> iPad (it should work now)." So the local rows below are back in the runner's queue: Gate 0 of
> [`RELEASE-CHECKLIST.md`](../../warpcad-native/TODO/RELEASE-CHECKLIST.md), the local iPad pass (`testing-037`) and three
> local follow-ups. **Never push `warpcad-native`**, and nothing goes to App Store Connect (the checklist puts every store
> build after the GitHub push, Gate 2). Supersedes the 2026-11-13 hold for these rows only. The runner reads this table before
> Findings, so these run first. A `/fix-todo` agent works in `warpcad-native` for these and commits there; it never pushes.

**Local rows, in run order** (re-queued 2026-11-23). Each runs on this Mac and the iOS simulator. Its device check is an
`OWNER.md` §5a item, so the row finishes without the iPad, and the iPad session is done once, later, for all of them.
`testing-037` goes first because the rows after it need a clean `warpcad-native` tree.

*None left (2026-11-23): `build-018`, the last one, closed. The runner's queue is the Findings table.*

The gated rows below carry a **Run gate** banner in their file: what has to be true before they are queued, and the
decisions already taken so they do not stop part-way.

**Still held** (a list, so the runner cannot pick them up). Each contacts something outside this Mac, or waits on a row that does:

- [`build-019`](../../warpcad-native/TODO/M19-build-019-ios-signing-and-testflight.md) Signing and a TestFlight build. **Held:** uploads to App Store Connect.
- [`testing-011`](../../warpcad-native/TODO/M19-testing-011-acceptance-scenario-28-ios-app.md) Scenario 28 on the device, then the free-form pass. **Held:** needs the device and a human.
- [`build-020`](../../warpcad-native/TODO/M19-build-020-app-store-submission-readiness.md) Listing, privacy, licence audits; stops before Submit. **Held:** App Store work; waits on `build-019`, `testing-011` and the Part 6 legal gate.
- [`io-026`](../../warpcad-native/TODO/M19-io-026-lidar-scan-to-mesh-part.md) Scan an object with the iPad Pro's LiDAR into My parts (1.1). **Held:** needs the device (probe branch `probe/io-026`, runbook `PROBE-io-026.md`).
- [`testing-035`](../../warpcad-native/TODO/M19-testing-035-device-checks-from-architecture-audit.md) Check the architecture audit's nine browser assumptions on real web views. **Held:** runs in the Claude desktop app with computer use after `testing-028` (Playwright cannot reach the web view); no person needed.
- [`build-030`](../../warpcad-native/TODO/M19-build-030-universal-links-open-share-links-in-the-app.md) Share links open in the installed app (universal links; 1.1). **Held:** waits on `build-019` and publishes a hosted file with the team ID.
- [`build-036`](../../warpcad-native/TODO/M19-build-036-macos-distribution.md) Mac app: sandbox entitlements, hardened runtime, signing, Mac App Store build. **Held:** Decided 2026-11-13: Mac App Store; after the iOS submission.
- [`build-037`](../../warpcad-native/TODO/M19-build-037-android-play-store-readiness.md) Android app: manifest, backups, credentials, signing, Play internal testing. **Held:** After the iOS submission; needs a Play account.
- [`build-038`](../../warpcad-native/TODO/M19-build-038-windows-distribution.md) Windows app: build, sign, test, choose a store. **Held:** After the iOS submission; needs a Windows machine.

**Gated order (2026-11-23).** After the local table above: the owner's iPad session (OWNER.md §5a, all the parked
device checks in one sitting) → Gate 2, the push (owner says go) → `build-019` → `testing-011` (owner with the iPad and
iPhone) → `build-020` (ends at Ready to Submit) → 1.1: `build-030`, `io-026` → `build-036`, `build-037`, `build-038`.
`testing-035` runs whenever the desktop app is free after `testing-028`. Each row's Run gate banner lists what must be
true before it is queued; the order list below is the 2026-11-08 history.

**Order (reordered 2026-11-08: the owner cannot sign yet, so no device install is possible until the signing gate).**

1. **On this Mac, no signing:** `build-017` → `render-006` → `io-015` → `ai-025` → `ai-026` (and `build-024`, done 2026-11-12). Each is checked on the macOS shell and the
   iOS simulator. `render-006` and `ai-025` do not depend on each other.
2. **The signing gate (owner):** the setup listed in `build-019` and in Next up row 7.
3. **On the iPad, then the iPhone (reordered 2026-11-13):** the first install is the local build over the
   cable, `testing-037` (**stop for the owner at the iPad**), before any push or upload. The GitHub push follows,
   then `build-019` (the upload, from TestFlight) → `build-018` (measure it; a contradicting
   answer files a finding against rows 2–6) → `testing-011` (**stop for the five-minute free-form pass**) →
   `build-020` (**stop for the owner's legal review and Submit**). `io-026` comes after that, as a 1.1 feature.
   The order of the gates is in `warpcad-native/TODO/RELEASE-CHECKLIST.md`.

**If time runs short**, the cut line that still gives a publishable app is: `build-017`, `render-006`,
then the signing gate, `testing-037` (the local install on the iPad), `build-019`, `build-018`, `testing-011` (with steps 7 and 8 marked not driven) and
`build-020`. `io-015`, `ai-025` and `ai-026` can follow in a 1.1 update.

### M18 — Launch (owner steps only)

[↑ Contents](#contents)

The launch is live at `app.warpcad.com`. Seven of the eight rows are done (see
[ROADMAP-DONE.md](ROADMAP-DONE.md#m18--launch-publish-appwarpcadcom-sentry-and-ga)). Its last task row, `core-065`, was deferred with the other screw work on 2026-11-07 (see [Deferred](#open-work-outside-any-milestone)).
What remains is yours:

**Owner steps still open**

- **GA** (`TODO/VERIFY.md`, `build-007` rows 3–6): `GA_MEASUREMENT_ID` is set (`G-JFYXCZJ1HN`). Turn **Enhanced
  measurement OFF**, then check Realtime and DebugView show one page view with no `#` in the path, and the
  console is clean.
- **Close** (step 11): open `https://app.warpcad.com`, check the Help version line shows the deployed commit, and
  check the console has no CSP error naming a Sentry or Google host. Then M18 is complete.

No free-form pass is owed for M18: the 2026-10-17 decision records the owed passes as done.

### M15 — A mergeable project file (reserved rows)

[↑ Contents](#contents)

Seven rows are done (see [ROADMAP-DONE.md](ROADMAP-DONE.md#m15--a-mergeable-project-file-the-ai-as-a-second-writer)).
The four reserved rows below have no task file yet. Each becomes its own `/fix-todo`-sized task when it is worked.

| id | Task | Kind | Depends | Acceptance |
|---|---|---|---|---|
| `data-012` | *(reserved)* Tombstone and position-key compaction, once `data-011` has measured real file growth | Core | `data-011` | 10 |
| `io-013` | *(reserved; was `io-012` until 2026-10-17)* Import another project's bodies into this one (id remap), the case `ui-062` refuses as "a different project" | Creation | `ui-062` | new |
| `ai-019` | *(reserved)* Standalone live-bridge host: `mcp/server.js --live` with a loopback WebSocket (`ws` 8.x, health check re-run) for a built or hosted app, Chromium/Firefox only (WebKit measured blocked) | Control | `ai-012` | live-bridge scenario |
| `ai-018` | *(reserved)* Relax `ai-012`'s one-writer refusals ("the user is editing; try again") now that a merge exists | Control | `ai-012`, `ai-017` | live-bridge scenario |

### Findings (open rows)

[↑ Contents](#contents)

**This is the runner's queue.** Rows are in run order, the same order as Next up. Open findings that belong to no single milestone. Closed findings are in
[ROADMAP-DONE.md](ROADMAP-DONE.md#findings). `/fix-todo` Step 8 marks rows here the same way as a milestone table.

| id | Task | Kind | Depends | Acceptance |
|---|---|---|---|---|
| ⚠ `core-158` | A lightened part's peak stress is solved on cubes the stored mesh has moved from | Finding | `core-153` ✅ | none |
| `core-190` | Union, Subtract and Fillet still merge flat faces with JSCAD's faulty sweep | Finding | `core-177` ✅ | 4, 5, 9, 11, 17 |
| `core-192` | A Loft between two symmetric outlines can lean to one side | Finding | `core-178` ✅ | 9, 17, 38 |
| `perf-018` | Lighten's pocket layout can leave hundreds of MB uncollected in WebKit | Finding | `perf-016` ✅ | none |
| `core-193` | A right-hand worm is lighter than a left-hand one | Finding | `core-179` ✅ | 11 |
| `core-194` | Cuts through twisted sketches leave more near-coincident points | Finding | `core-179` ✅ | 9, 11 |
| `ui-237` | In a short phone window the navigation controls and the Analyse panel reach over the Operations toolbar | Finding | `ui-229` ✅ | 7, 40 |
| `ui-238` | A list bullet shows beside the buttons held at the Analyse panel's foot | Finding | — | 38, 40 |
| `core-195` | One Loft plan serves every slice | Finding | `core-180` ✅ | 9, 17, 38 |
| `core-196` | A few Lofts with side points still join a wrong corner | Finding | `core-180` ✅ | 9, 17, 38 |
| `core-197` | Lighten accepts beds where a held, loaded or kept face hangs over air | Finding | `core-174` ✅ | none |
| `core-198` | Lighten can land a shape over its overhang limit and the panel is not told | Finding | `core-174` ✅ | none |
| `core-199` | Some rounded outlines with a side point still pinch a Loft | Finding | `core-181` ✅ | 9, 17, 38 |
| `ai-096` | The assistant is not told when a Loft could not follow a Twist | Finding | `ui-230` ✅ | 25 |
| `testing-081` | webkit-tablet drops presses made at once after arming Line on a second slice | Finding | `core-180` ✅ | none |
| `testing-082` | The strength panel's 3 × 2 side grid check sometimes reads three rows on chromium-phone | Finding | — | none |
| `testing-083` | The heavy share link's copy test sometimes reads an incomplete shared view on firefox-phone | Finding | — | none |
| `testing-084` | The two-axis Lighten test sometimes runs out of Lighten's 5 minutes under load | Finding | — | none |
| `ui-239` | On a 320 x 568 phone the scale readout sits under Home and Views when the Assistant and the offline strip are up | Finding | — | 25 |
| `core-200` | Strength check and Stress analysis show a margin below 1 with no line saying the part would break | Finding | `core-184` ✅ | none |
| `core-201` | A lightened mesh of a symmetric part has two bevelled edges and two square ones | Finding | — | none |
| `core-202` | Stress analysis bends a lightened part that is pulled straight: 2.6 times the movement Lighten worked out | Finding | `core-185` ✅ | none |
| `core-203` | A lightened mesh's peak and margin still move by up to 30 % with the cell size | Finding | `core-186` ✅ | none |
| `ui-240` | On a tablet in landscape the Assistant's Half sheet still cuts off Send while Connect an agent shows | Finding | `ui-236` ✅ | 25 |
| `core-207` | A written STL can have open sides that the kernel counts as none | Finding | — | 11, 17 |
| `core-208` | Splitting the 64-slice wing at 14 heights leaves its lower piece open | Finding | — | 11, 17 |
| `core-209` | A few unions and subtractions of slightly tilted shapes write bad sides | Finding | — | 4, 11 |
| `core-210` | A Fillet with a radius under 0.008 mm is refused with "slices do not correspond" | Finding | `core-188` ✅ | 9 |
| `core-211` | A Fillet or Chamfer too wide for a narrow face still shows the kernel's own text | Finding | `core-188` ✅ | 9 |
| `core-212` | A Loft over a regular or rounded bottom still depends on which way it faces | Finding | `core-191` ✅ | 9, 17, 38 |
| `ai-097` | The desktop extension says WarpCad is not reachable when a retried call may have landed | Finding | `ai-095` ✅ | none |
| `core-204` | Open and restore refuse a whole project when one step can't be built | Finding | `core-187` ✅ | 8, 10 |
| `core-205` | A Fillet or Chamfer silently removes or fills a small upright step inside its radius | Finding | `core-187` ✅ | 9 |
| `core-206` | A Fillet or Chamfer is refused on some upright bodies with a hole that were turned and moved | Finding | — | 9 |

---

## Open work outside any milestone

Items that are open but have no row in a milestone table, or are not live work yet. `/run-todos` does not reach the
first group, so each one needs a row before it can be scheduled.

**Open files with no roadmap row:** none. (`core-075` and `io-016` got their Findings rows on 2026-10-26.)

The four that lacked a row on 2026-10-24 (`ui-079`, `testing-009`, `testing-005`, `testing-010`) now have Findings rows.

**Deferred, not scheduled**

- **Screws, threads and gears** (deferred 2026-11-07, confirmed 2026-11-13). Parked, no decision yet on when they resume. Gear
  work was the M11 milestone; `core-065` was M18's last row. `core-065` stops to ask if ASME B18.6.1 lacks a column, so answer that
  first when it is unparked.
  - [`core-065`](DEFER-core-065-wood-screw-holes-cite-asme-not-albany.md) Wood-screw hole table cites ASME B18.6.1 instead of Albany County Fasteners' chart (was M18)
  - [`testing-002`](DEFER-testing-002-acceptance-scenario-19-gear-train.md) Acceptance scenario 19, the gear train (was M11)
  - [`docs-021`](DEFER-docs-021-media-gears-and-porting-guide.md) Gear docs media and a "porting a jscad-gears script" guide (was M11)

- **Quick tilt check** (deferred 2026-12-14): [`perf-010`](DEFER-perf-010-quick-tilt-check-over-30-ms-with-every-body-shown.md), from `perf-009`. It needs work inside `@jscad/modeling`'s boolean; OWNER.md Q207 asks whether it is worth doing.

- **Two small export gaps** (deferred 2026-12-25): [`core-165`](DEFER-core-165-two-small-gaps-on-seed-77120263.md), from `core-163`. Parked until a real model hits one; OWNER.md Q311 asks whether to chase them.

- **Real-GitHub checks** (deferred 2026-12-18): [`testing-045`](FIND-testing-045-drive-github-gist-and-repo-checks.md), the gist and hosted-save checks. The owner runs it by hand, not through the unattended runner.

- The JSCAD V3 family: [`core-066`](DEFER-core-066-switch-kernel-to-jscad-v3.md) through
  [`core-073`](DEFER-core-073-jscad-v3-land-the-switch.md). Each file says deferred until the owner chooses the switch.
  See decision 2 above.
- [`io-025`](DEFER-io-025-read-step-directly.md) Read STEP files directly, after `io-024`. Parked 2026-11-02 at the owner's
  choice: every ready-made reader is LGPL, so it starts with an owner decision on the licence. Looked at again and kept
  parked 2026-11-28: `step23mf` keeps names, and `io-042` points people to it.
- [`testing-006`](DEFER-testing-006-redrive-connected-scenarios-with-phone-header-entry.md) Hand-drive scenarios 24, 25 and the `ui-071` repro on the phone header entry. Parked 2026-11-07 due to cost: scenario 24 needs a real Anthropic API key, which bills against purchased tokens.

**Owed**

- Owner steps for `build-016` (Parts 4 and 6), in `TODO/VERIFY.md`.
- Owner checks for `build-007` (GA) and the M18 close, above.
- Held rows: the 16 held M19 rows and three findings (`testing-027`, `testing-028`, `testing-058`), in [Held](#held--not-run-by-run-todos) and [M19](#m19--native-ios-app-tauri).
- **iPad checks left over from `testing-037`** (closed 2026-11-16, partly run): the eight unrun checks are `TODO/OWNER.md` items I5, I9–I13, W1 and Z1.
- **Free-form passes:** none owed. The 2026-10-17 decision records the M5–M10, M12, M16 and M17 passes as done.
  The next one falls due when the next milestone completes. M19's is `testing-011` on the iPad and the iPhone.

---

## Keeping this file up to date

This file holds only open work, so a row moves out of it when it closes:

**When a task finishes** (`/fix-todo` Step 8 does all of this in the same commit)

0. `git mv` the file out of `TODO/` into `TODO/done/` **and drop its milestone prefix**
   (`TODO/M19-build-017-x.md` → `TODO/done/build-017-x.md`). Links into `done/` never carry a prefix.
1. Move the task's row from its milestone table here to [ROADMAP-DONE.md](ROADMAP-DONE.md), in that file's
   milestone section, with the ✅ prefix.
2. Append the Completion Log row to the bottom of [ROADMAP-DONE.md](ROADMAP-DONE.md).
3. Delete the row from **All open work** and from **Next up**, if it was listed there.
   Then drop its row number from every `⏳ Waits on …` cell in Next up and in Findings (a cell left empty becomes
   `▶ Ready`). Row numbers are what those cells point at, so a deleted row leaves them stale.
4. Find what it unblocked: any open file whose `depends:` ids all have a file in `TODO/done/` is now ready. Change
   its State cell to `▶ ready`, and give it a row in Next up if it outranks what is there.
5. Bump the milestone's count in the Status summary. When the last open row of a milestone closes, move the
   milestone's heading and its remaining prose to ROADMAP-DONE.md, and note any owed human pass under
   [Owed](#open-work-outside-any-milestone).

**When a task is added or re-prioritised**

1. Write `TODO/<MILESTONE>-<id>-<slug>.md` with the usual front matter (`priority`, `milestone`, `depends`, `status`,
   `model`). `<MILESTONE>` is `M19` (in `warpcad-native`), `FIND` (Findings table) or `DEFER`; older prefixes (`M05`, `M11`, `M18`, `M20`) apply if those milestones reopen
   (see [TODO/README.md](README.md#naming-convention)). If a task changes milestone, `git mv` it to the new prefix and fix
   every link to it in the same commit.
2. Add a row to its milestone table here, or to **Findings** if it has none. A file with no row is invisible to
   `/run-todos`. A held or deferred task is written as a list item, never a table row, so the runner cannot reach it.
3. Add or edit its row in **All open work**, and re-rank Next up if the priority changed.

**Rules for the summary rows**

- One line, under ~200 characters. Counts and what is left, never the story of how it was built. That belongs in
  the task's retirement note and its Completion Log row.
- Counts come from the tables, not from memory: count the open rows here. `npm run roadmap:check` enforces the Findings
  counts and that Next up and the Findings table list the same ready ids; it runs in `.githooks/pre-push` too.
- Bump the **Last reviewed** date in Next up whenever you re-rank it.

**Spot check** (finds open files with no row in either roadmap file; expect only `core-067`–`core-072`, which the deferred JSCAD V3 range above names without listing each)

```sh
for f in TODO/*-[a-z]*-[0-9]*.md; do id=$(basename "$f" | grep -oE '^[A-Z0-9]+-[a-z]+-[0-9]+[a-z]?' | sed -E 's/^[A-Z0-9]+-//'); \
  grep -q "\`$id\`" TODO/ROADMAP.md TODO/ROADMAP-DONE.md || echo "missing from ROADMAP: $id"; done
```

---

## Status summary

One line per milestone. Closed milestones are listed in [ROADMAP-DONE.md](ROADMAP-DONE.md).

| Milestone | Open rows | What is left |
|---|---|---|
| [Findings](#findings-open-rows) | 33 queued + 9 held + 1 waiting | 33 ready for `/run-todos` (`core-211`, `core-210`, `core-209`, `core-208`, `core-207`, `testing-084`, `testing-083`, `testing-082`, `testing-081`, `core-197`, `core-198`, `perf-018`, `core-190`, `core-192`, `core-193`, `core-194`, `ui-237`, `ui-238`, `core-195`, `core-196`, `core-199`, `ui-239`, `core-200`, `core-201`, `core-202`, `ai-097`, `core-203`, `ui-240`, `core-204`, `core-205`, `core-206` and `core-212`, rows 314 to 396; `core-191` (row 364) closed 2026-12-27 (a Loft between irregular outlines is the same solid whichever way both outlines face; some saved Lofts change shape; it filed `core-212`, row 396); `core-188` (row 361) closed 2026-12-27 (a Fillet or Chamfer that reaches past a step or floor says how far in it is, in place of kernel text; it filed `core-210` and `core-211`, rows 394 and 395); `core-189` (row 363) closed 2026-12-27 (a wing cut at 555 mm or 71 mm no longer writes an STL side shared by four faces; it filed `core-207`, `core-208` and `core-209`, rows 391 to 393);  `core-187` (row 360) closed 2026-12-27 (a Fillet or Chamfer on leaning, twisted or bulging walls is refused instead of building the wrong shape; saved projects with such a step no longer open; it filed `core-204`, `core-205` and `core-206`, rows 388 to 390); `ui-236` (row 359) closed 2026-12-27 (from 481 to 1099 px in a window under 700 px tall, the Assistant's message box and **Send** stay inside the sheet; it filed `ui-240`, row 387); `perf-017` (row 356) closed 2026-12-27 (Lighten's two-axis pocket layout waits about 45 s in Chromium on the docs' bracket instead of 75, with the same results to the last bit); `ui-234` (row 357) closed 2026-12-27 (Strength check and Stress analysis no longer open scrolled down to the load field, and typing brings a field under the fold into view); `core-186` (row 355) closed 2026-12-27 (a lightened mesh whose peak is at a held or loaded face now says so and gives the highest stress 5 mm or more away; it filed `core-203`, row 385); `ui-235` (row 358) closed 2026-12-27 (on a phone narrower than 390 px the title block gives way so no header button is under another; it was also painted over at 360 px and, while the Assistant worked, at 390); `core-185` (row 354) closed 2026-12-27 (Lighten's checks keep a load on its line of action, so a pulled bar moves 0.27 mm on fine cells where they said 0.75; it filed `core-201`, `core-202` and `ai-097`, rows 381 to 383); `core-184` (row 353) closed 2026-12-27 (a lightened part whose margin is below 1 now says at this load it would break; it filed `core-200`, row 380); `ui-233` (row 352) closed 2026-12-27 (on a short phone the Assistant's message box and **Send** stay on screen; it filed `ui-239`, row 379); `ai-095` (row 350) closed 2026-12-27 (the Claude desktop extension, 1.0.6, passes the app's progress on as it arrives; whether Claude desktop needs it is still unknown, OWNER.md M51); `ai-094` (row 347, `ai-096`) closed 2026-12-27 (the local web MCP host listens once for a kept-alive socket closing, not once for each request, so Node's MaxListenersExceededWarning is gone); `core-181` (row 343) closed 2026-12-27 (a point on a straight side of a rounded rectangle or slot no longer pinches a Loft next to matching rounding; it filed `core-199`, row 376); `core-174` (row 332) closed 2026-12-27 (Lighten's refusal of a bed the part cannot be printed on now says so and names the beds that work; it filed `core-197`, `core-198` and `testing-081`, rows 373 to 375); `core-180` (row 342) closed 2026-12-27 (a Loft looks past side points when both slices have the same number of points; it filed `core-195` and `core-196`, rows 371 and 372); `ai-093` (row 346) closed 2026-12-27 (the create tool's Twist description now says a Loft's middle narrows, to add a slice every 30 to 45 degrees, and that past about 130 degrees between two slices the twist may not be followed); `ui-229` (row 341) closed 2026-12-27 (on the smallest phone the Analyse panel stays under the Operations toolbar with the offline strip up; it filed `ui-237` and `ui-238`, rows 369 and 370); `core-179` (row 340) closed 2026-12-27 (a twist to the left and to the right give the same size; it filed `core-193` and `core-194`, rows 367 and 368); `perf-016` (row 331) closed 2026-12-27 (WebKit's gigabyte swings on the docs' bracket were garbage from the surface decimation; its worst run now peaks at 265 to 350 MB, with the same results; it filed `perf-018`, row 366); `core-178` (row 339) closed 2026-12-27 (a mirrored Loft is built as the mirror image; it filed `core-191` and `core-192`, rows 364 and 365); `core-177` (row 338) closed 2026-12-27 (Split and Bisect no longer leave a lofted wing's piece open; it filed `core-190` and `core-189`, rows 362 and 363); `core-176` (row 337) closed 2026-12-27 (a Fillet or Chamfer on sloped or curved walls is refused in plain words that name a way out; it filed `core-187` and `core-188`, rows 360 and 361); `ui-228` (row 336) closed 2026-12-27 (from 641 to 1099 px the Assistant's sheet stands on the offline or update strip instead of over its buttons; it filed `ui-236`, row 359); `ui-227` (row 335) closed 2026-12-26 (on a phone the Analyse panel steps aside while the Library's sheet is open; it filed `ui-235`, row 358); `ui-232` (row 351) closed 2026-12-26 (a new answer in the Analyse panel comes into view; it filed `ui-234`, row 357); `perf-015` (row 330) closed 2026-12-26 (the factor in Lighten's pocket layout and in Vibration takes blocks of rows and columns, about 3 times as fast with the same results to the last bit; it filed `perf-017`, row 356); `core-175` (row 333) closed 2026-12-26 (a lightened mesh shows the stress of the stored mesh on fine cells, not the optimiser's coarse ones; it filed `core-184`, `core-185` and `core-186`, rows 353 to 355); `ui-226` (row 334) closed 2026-12-26 (on a phone the Analyse panel steps aside for the Assistant's sheet too; it filed `ui-233`); `ui-225` (row 328) closed 2026-12-26 (the Analyse panel holds its buttons at its foot at every width; it filed `ui-232`); `ai-092` (row 329) closed 2026-12-26 (**Undo AI turn** stays on after a stopped, failed or question-only turn and takes back the last turn that changed the model); `ai-091` (row 326) closed 2026-12-26 (both live MCP hosts send progress every 30 s on a queued or running call, so Claude Code no longer drops it at 60 s or 5 minutes; it filed `ai-095`); `ui-224` (row 327) closed 2026-12-26 (the Tilt test panel and the Overlap list stop above the navigation pad; it filed `ui-231` and `testing-080`); `ai-090` (row 325) closed 2026-12-26 (the local web MCP host keeps a session while its call runs or waits; it filed `ai-094`); `core-173` (row 324) closed 2026-12-26; `core-170` (row 321) closed 2026-12-26 (Lighten's pocket fit no longer refuses a part because a new pocket arrives all at once; the final answer rarely changes); `core-169` (row 320) closed 2026-12-26 (every browser engine gives the same Lighten result; it filed `core-182`); `core-172` (row 323) closed 2026-12-26; `core-171` (row 322) closed 2026-12-26 (curved Loft walls are built with the smooth surface's volume, the same whichever way they twist; it filed `core-176`, `core-177`, `core-178`, `core-179` and `ui-229`); `ui-223` (row 317) closed 2026-12-26; `ui-222` (row 316) closed 2026-12-26 (on a phone History's sheet is seen over an open Analyse panel, which comes back when it closes; it filed `ui-226`); `render-013` (row 313) closed 2026-12-26 (a large model stays drawn as far out as the camera goes); `core-156` (row 290) closed 2026-12-26 (Lighten cuts a bracket along two axes); `ai-088` (row 310) closed 2026-12-25 (**Stop** or a failed turn marks only its own rows **not kept**; it filed `ai-092`); `ai-087` (row 308) closed 2026-12-25 (`capture_view`'s `marker` takes `pathsMm`, so an agent without a viewport sees the hull's waterline; it also fixed a live-bridge limit that stopped most pictures and a solver crash on a weight near one end); `ai-089` (row 318) closed 2026-12-25 (the Mac app and its Claude desktop extension wait long enough for `lighten_part`; it filed `ai-090` and `ai-091`); `core-168` (row 314) closed 2026-12-25; `ui-221` (row 315) closed 2026-12-25; `core-167` (row 306) closed 2026-12-25; `ui-220` (row 312) closed 2026-12-25; `ui-219` (row 311) closed 2026-12-25; `ui-216` closed 2026-12-25; `perf-013` (row 304) closed 2026-12-25 (multigrid preconditions every static solve: a block's Lighten went from about 130 s to about 45 s, still above the 23 to 36 s before `ai-086`; it filed `ai-089` and `perf-014`); `ui-215` closed 2026-12-25; `ai-086` closed 2026-12-25; `perf-014` (row 319) closed 2026-12-26 (multigrid preconditions the mesh optimisation's inner solves; it filed `perf-015` and made `core-156`, row 290, ready); `core-166` closed 2026-12-25; `core-158` failed 2026-12-25; `ui-214` closed 2026-12-25; `testing-079` closed 2026-12-25; `core-164` closed 2026-12-25; `core-163` closed 2026-12-25; `core-162` closed 2026-12-25; `core-161` closed 2026-12-25; `testing-078` closed 2026-12-25; `core-160` closed 2026-12-25; `io-068` closed 2026-12-25; `core-159` closed 2026-12-25; `io-066` closed 2026-12-25; `core-155` closed 2026-12-25; `core-154` closed 2026-12-25; `core-157` closed 2026-12-25; `core-153` closed 2026-12-24; `core-156`, row 290, waits on `ai-086` (both released by OWNER.md Q307, 2026-12-25); `ui-213` closed 2026-12-24; `ui-212` closed 2026-12-24; `core-152` closed 2026-12-24; `ui-211` closed 2026-12-24; `perf-012` closed 2026-12-24; `ui-210` closed 2026-12-24; `perf-011` closed 2026-12-24; `ui-209`, `ui-208`, `ui-207` and `ui-206` closed 2026-12-23; `ai-085` closed 2026-12-23; `sketch-010` closed 2026-12-23; `core-147` and `core-146` closed 2026-12-23; `core-143` closed 2026-12-22 (SIMP optimiser; `ai-081` now waits on `ai-080` only), `core-145` closed 2026-12-23, `core-141`, `core-142`,  `core-135`, `core-136`, `core-137`, `testing-075`, `ai-077`, `ai-078`, `ui-205`, `core-138`, `ai-079`, `testing-076`, `testing-077`, `render-012`, `ai-080`, `ai-081`, `ai-082`, `ai-083` and `core-139`, `core-144` closed 2026-12-22 and `build-049` closed 2026-12-23); 3 more analysis-tool rows wait on them (`docs-051`, row 241, closed 2026-12-22); `io-061`, `data-016`, `testing-059`, `testing-027`, `testing-058`, `testing-028` and `io-067` held (`testing-028` is not running). `core-149` closed 2026-12-23 (its follow-up `core-151` closed 2026-12-23);  `core-150` is held. |
| [M19 — Native iOS app](#m19--native-ios-app-tauri) | 0 queued + 9 held | The queued local rows are finished: `build-018` (agent half), `testing-043`, `ai-043` and `ai-042` closed 2026-11-23. Held behind a Run gate (push, upload, publish, or a store account or machine): `build-019`, `testing-011`, `build-020`, `build-030`, `io-026`, `build-036`–`build-038`; `testing-035` waits for the desktop app. |
| [M18 — Launch](#m18--launch-owner-steps-only) | owner steps | GA checks and the close check. `core-065` deferred. |
| [M15 — Mergeable project file](#m15--a-mergeable-project-file-reserved-rows) | 4 reserved | `data-012`, `io-013`, `ai-018`, `ai-019`. No task files yet. |
| Deferred | 4 + JSCAD V3 + 4 | Screws, threads and gears (`core-065` and three ex-M11 rows); the JSCAD V3 family; `io-025`; `testing-006`; `testing-045`; `core-165`. |
| Outside milestones | owed only | `build-016` owner steps. |

---

## How to read this file

- **A file's name starts with its milestone** (`M19-build-017-…`, `FIND-ui-090-…`), so `ls TODO` groups the backlog.
  That is grouping only: the order to work in is **Next up** at the top of this file.
- Each milestone is a table. A row is either an **open task** (a link to a written `TODO/<id>.md`) or a **reserved
  id** (no file yet, named here so dependency order and numbering are fixed). Closed rows are in
  [ROADMAP-DONE.md](ROADMAP-DONE.md).
- **Kind** marks Creation vs. Operation per `CLAUDE.md`'s non-negotiable split. Never mixed in one control, never
  one dropdown.
- **Acceptance** names which `Initial design.md` §9 / `TODO/ACCEPTANCE.md` scenario the row plausibly affects, so
  every `/fix-todo` run knows what to re-drive.
- Milestones were grouped by distinct interaction pattern, not by literal catalog row. See the granularity decision
  in [ROADMAP-DONE.md](ROADMAP-DONE.md#a-granularity-decision-this-file-had-to-make-stated-explicitly).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

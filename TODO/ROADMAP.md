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
Rows 195–221 are ready, highest priority first; `ui-201` waits on `ui-197`. Four carried a decision for the owner, answered
the same day (below). The native-side problems it noticed are rows 222–228 (files in `warpcad-native`), with two more added to
`build-030` and `build-036`.

**Decided 2026-12-18 (owner, the audit's seven questions, all as recommended):** `io-056` asks once, naming the remote gist's
title and date, before first writing to a gist a received file claims; `build-046` sends the page view with our own `fetch` and
drops `gtag.js`; `ui-191` adds File ▾ → Open link… everywhere; `testing-072` moves five header buttons onto `BaseButton` and
allow-lists the Library rail button and tiles; the native-only problems are filed in `warpcad-native`; `io-055` and `io-056`
run first; the audit's files are committed locally, nothing pushed.

**Order, and why.** The 2026-11-13 run closed every row from 1 to 35 except `perf-004` (parked on an owner question) and
`ui-108`; the numbers of the rows that closed are gone. What is left is the three
follow-ups the closed theme chain filed (36–38), then the findings the VERIFY.md drives filed, in the order they were filed
(43–66). Row numbers are stable ids, not positions: a gap means a row closed.
**Opus tasks** (each splits into an Opus half and a Sonnet half): 204.
**New findings a task files** get a Findings row at the bottom of the table and the next free Next up number, unless the owner re-ranks them.

| # | State | Milestone | Task | Model |
|---|---|---|---|---|
| [M19](#m19--native-ios-app-tauri) | 0 queued + 9 held | The local native rows are done: `build-018` (agent half) closed 2026-11-23, and its iPad half is OWNER.md I13. Everything left is held behind a Run gate. Never push `warpcad-native`; nothing to App Store Connect. |
| [Findings](#findings-open-rows) | 38 queued (ready) + 4 held + 1 waiting | The runner's queue: `io-055` and `io-056` first (decided 2026-12-18), then `testing-045`, `ai-058`, then the rest of the 2026-12-17 audit's: `core-127`, then the overnight run's `testing-069`, `testing-070`, then the rest of the 2026-12-18 audit's (rows 197–228, the last seven in `warpcad-native`); `ui-201` waits on `ui-197`. `testing-028` is not running (claim cleared 2026-12-17) and is held. Held: `testing-059` (waits for Playwright 1.66.0), `testing-027` (unblocks itself if `testing-028` finds the iOS 26.0 switch: `build-034` #1, handed over from `testing-044`). |
| 195 | ▶ Ready | `FIND` | [`io-055`](FIND-io-055-opening-another-project-keeps-the-old-save-targets.md) Opening another project keeps the previous project's Save file and repository auto-push | sonnet |
| 196 | ▶ Ready | `FIND` | [`io-056`](FIND-io-056-a-received-file-can-name-your-own-gist-as-its-target.md) A received project file can name one of your own gists or snippets as its Save target | sonnet |
| 81 | ▶ Ready | `FIND` | [`testing-045`](FIND-testing-045-drive-github-gist-and-repo-checks.md) Gist and hosted-save checks against real GitHub, with the owner's `gh` login (OWNER.md U1) | sonnet |
| 192 | ▶ Ready | `FIND` | [`core-127`](FIND-core-127-failed-batch-keeps-the-part-definition-it-adopted.md) A failed batch that placed a user part keeps the part definition it adopted | sonnet |
| 193 | ▶ Ready | `FIND` | [`testing-069`](FIND-testing-069-mcp-merge-reload-refusal-races-the-opening-chip.md) The mcp-merge "file broken on disk is refused by name on Reload" spec fails under load | sonnet |
| 194 | ▶ Ready | `FIND` | [`testing-070`](FIND-testing-070-fast-drag-specs-fail-under-heavy-load.md) The fast-drag specs (rotate dial, translate ruler) fail on assertions under heavy load | sonnet |
| 197 | ▶ Ready | `FIND` | [`ui-196`](FIND-ui-196-key-shortcuts-act-on-the-scene-behind-an-open-dialog.md) Delete, Undo, H, Shift+S and F2 act on the scene behind an open modal dialog | sonnet |
| 198 | ▶ Ready | `FIND` | [`core-128`](FIND-core-128-a-records-own-segments-has-no-upper-bound.md) A record's own `segments` has no upper bound, so a 110-byte project exhausts memory | sonnet |
| 199 | ▶ Ready | `FIND` | [`ui-189`](FIND-ui-189-fixed-overlays-ignore-the-top-safe-area.md) Help, toasts, dialogs and operation popovers ignore the top safe area in the iOS app | sonnet |
| 200 | ▶ Ready | `FIND` | [`ui-192`](FIND-ui-192-forced-light-or-dark-leaves-color-scheme-on-the-device-setting.md) Choosing Light or Dark leaves `color-scheme` on the device's setting | sonnet |
| 201 | ▶ Ready | `FIND` | [`testing-072`](FIND-testing-072-raw-button-guard-misses-buttons-sized-with-height.md) The raw-button guard misses `height: var(--tap)`, so the header's buttons keep the stock shape in all six styles | sonnet |
| 202 | ▶ Ready | `FIND` | [`testing-073`](FIND-testing-073-contrast-spec-checks-no-focus-ring-or-non-text-pair.md) The contrast spec checks no focus ring; the Kids ring is about 1.4 to 1 | sonnet |
| 203 | ▶ Ready | `FIND` | [`ui-197`](FIND-ui-197-inline-error-lines-are-hand-written-and-four-are-silent.md) Inline error lines are hand-written about 45 times; four are silent to a screen reader | sonnet |
| 204 | ▶ Ready | `FIND` | [`core-129`](FIND-core-129-make-my-own-copy-rebuilds-the-shared-project-on-the-main-thread.md) "Make my own copy to edit" rebuilds the shared project on the main thread | opus |
| 205 | ▶ Ready | `FIND` | [`ai-075`](FIND-ai-075-desktop-extension-has-no-timeout-on-a-probe-or-a-call.md) The Claude desktop extension has no timeout on a probe or a call | sonnet |
| 206 | ▶ Ready | `FIND` | [`build-046`](FIND-build-046-the-analytics-build-ships-a-wider-policy-than-the-page-says.md) The analytics build ships a wider Content Security Policy than the page and the decision record describe | sonnet |
| 207 | ▶ Ready | `FIND` | [`ui-190`](FIND-ui-190-native-app-still-shows-browser-wording-and-a-dead-update-button.md) The native app still says "this browser" and "Download", and shows a dead Check for updates button | sonnet |
| 208 | ▶ Ready | `FIND` | [`ui-191`](FIND-ui-191-a-shared-link-cannot-be-opened-inside-the-native-app.md) A shared link cannot be opened inside the native app | sonnet |
| 209 | ▶ Ready | `FIND` | [`io-057`](FIND-io-057-a-file-opened-from-outside-is-copied-before-it-is-checked.md) In the native app a file opened from outside is copied into the projects folder before it is checked | sonnet |
| 210 | ▶ Ready | `FIND` | [`io-058`](FIND-io-058-three-native-platforms-get-neither-the-mirror-nor-the-cleared-notice.md) The Android, Windows and Mac apps get neither the app-data mirror nor the "storage was cleared" notice | sonnet |
| 211 | ▶ Ready | `FIND` | [`testing-071`](FIND-testing-071-the-load-re-run-overwrites-the-first-runs-failure-evidence.md) The e2e load re-run overwrites the first run's failure report and traces | sonnet |
| 212 | ▶ Ready | `FIND` | [`ui-193`](FIND-ui-193-seven-focus-rules-drop-the-outline-without-the-ring-token.md) Seven focus rules drop the outline without drawing the focus-ring token | sonnet |
| 213 | ▶ Ready | `FIND` | [`ui-194`](FIND-ui-194-installed-app-title-bar-stays-dark-whatever-theme-is-chosen.md) The installed app's title bar and Android status colour stay dark whatever theme is chosen | sonnet |
| 214 | ▶ Ready | `FIND` | [`ui-195`](FIND-ui-195-tokens-a-restyler-edits-to-no-effect.md) Some tokens change nothing when a style sets them, and some looks have no token | sonnet |
| 215 | ▶ Ready | `FIND` | [`ui-198`](FIND-ui-198-only-number-fields-have-an-invalid-state-and-styles-override-it.md) Only NumberField has an invalid state, and every style overrides it | sonnet |
| 216 | ▶ Ready | `FIND` | [`ui-199`](FIND-ui-199-row-hover-input-rules-exist-twice-and-one-dialog-skips-them.md) The row-hover input rules exist twice, and the repair dialog uses neither copy | sonnet |
| 217 | ▶ Ready | `FIND` | [`ui-200`](FIND-ui-200-key-sheet-is-a-fourth-copy-of-the-secret-field.md) The Anthropic key sheet is a fourth hand copy of the uncontrolled secret field | sonnet |
| 218 | ▶ Ready | `FIND` | [`docs-048`](FIND-docs-048-theming-record-is-wrong-in-three-places-and-has-no-add-a-style-list.md) The theming decision record is wrong in three places; adding a style has seven hand-kept steps | sonnet |
| 219 | ▶ Ready | `FIND` | [`core-130`](FIND-core-130-byte-sizes-are-worded-in-six-places-with-two-unit-bases.md) Byte sizes are worded in six places with two unit bases, beside other formatter copies | sonnet |
| 220 | ▶ Ready | `FIND` | [`io-059`](FIND-io-059-four-worker-clients-and-the-hardening-reached-one.md) Four worker request/reply clients, and the crashed-worker hardening reached one | sonnet |
| 221 | ▶ Ready | `FIND` | [`core-131`](FIND-core-131-more-exports-that-only-their-own-specs-call.md) Three exports nothing references, and fourteen more that only their own specs call | sonnet |
| 222 | ▶ Ready | `M19` | [`io-060`](../../warpcad-native/TODO/M19-io-060-a-file-drop-does-nothing-in-the-mac-and-windows-apps.md) Dropping a file does nothing in the Mac and Windows apps (local only, never pushed) | sonnet |
| 223 | ▶ Ready | `M19` | [`ai-076`](../../warpcad-native/TODO/M19-ai-076-a-sessionless-clients-first-tool-call-is-refused.md) The native MCP host refuses a session-less client's first tool call, and again after five idle minutes (local only, never pushed) | sonnet |
| 224 | ▶ Ready | `M19` | [`io-061`](../../warpcad-native/TODO/M19-io-061-an-icloud-drive-project-may-not-read-on-ios.md) A project opened in place from iCloud Drive may not be readable on iOS (hypothesis, device check) (local only, never pushed) | sonnet |
| 225 | ▶ Ready | `M19` | [`data-016`](../../warpcad-native/TODO/M19-data-016-quitting-within-half-a-second-of-an-edit-may-lose-it.md) Quitting the desktop app within half a second of an edit may lose it (hypothesis) (local only, never pushed) | sonnet |
| 226 | ▶ Ready | `M19` | [`io-062`](../../warpcad-native/TODO/M19-io-062-open-with-warpcad-is-not-wired-on-mac-windows-or-android.md) "Open with WarpCad" is not wired on macOS, Windows or Android (local only, never pushed) | sonnet |
| 227 | ▶ Ready | `M19` | [`io-063`](../../warpcad-native/TODO/M19-io-063-a-file-opened-while-the-app-is-in-front-waits-in-the-queue.md) A file opened while the app is already in front may sit in the queue (hypothesis) (local only, never pushed) | sonnet |
| 228 | ▶ Ready | `M19` | [`build-047`](../../warpcad-native/TODO/M19-build-047-the-shell-grants-two-permissions-nothing-uses.md) The shell grants a file-read permission and a desktop folder scope that nothing uses (local only, never pushed) | sonnet |

---

## Held — not run by /run-todos

**Native app (M19), the rows that leave this Mac.** Owner rule 2026-11-13, kept 2026-11-15: nothing for the native app is pushed
yet, to GitHub or to the App Store. The local rows run (owner, 2026-11-15); the held ones are listed under "Still held" in
[M19](#m19--native-ios-app-tauri).

**Findings that wait on one owner item** (each is in [`TODO/OWNER.md`](OWNER.md); `/owner` moves the row into the Findings table when the item is answered):

- [`testing-028`](FIND-testing-028-verify-native-dialog-checks-with-computer-use.md) Native dialogs, the Mac app and the iOS Simulator's own screens, with computer use (5 + 19 rows). **Held, not running** (started 2026-11-17 in the Claude desktop app, never finished; the claim was cleared 2026-12-17) (OWNER.md U2 done); not in the runner's queue
- [`testing-058`](FIND-testing-058-drive-owner-checks-that-need-computer-use.md) Owner checks that need computer use or the Simulator. Runs in the Claude desktop app, with or after `testing-028`; not in the runner's queue
- [`testing-027`](FIND-testing-027-verify-ios-safari-checks-in-the-simulator.md) iOS Safari checks in the Simulator (34 rows). iOS 27.2 simulators have no Remote Automation switch; `testing-044` installed the iOS 26.0 runtime; `testing-028` (`build-034` #1) opens its Settings › Safari › Advanced and un-holds this row itself if the switch is there

**Findings that wait on an upstream release:**

- [`testing-059`](FIND-testing-059-playwright-165-firefox-fires-cancel-when-a-file-chooser-opens.md) Take Playwright 1.66. 1.65's Firefox fires `cancel` when a file chooser opens (Playwright's bug, not the app's); the fix is in prereleases only. Held until `npm view @playwright/test version` prints 1.66.0 or later (OWNER.md W9), or Q187 picks the nightly

**Findings that wait on another task** (moved into the Findings table when that task closes):

- [`ui-201`](FIND-ui-201-operations-toolbar-holds-three-popovers-its-siblings-extracted.md) OperationsToolbar.vue is 3,200 lines and still holds three operation popovers that its siblings have extracted. Waits on `ui-197`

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
| [`testing-045`](FIND-testing-045-drive-github-gist-and-repo-checks.md) Gist and hosted-save checks against real GitHub (7 of 9 rows settled; `io-011`, `io-035` #4 left) | finding | medium | sonnet | ▶ Ready (Next up row 81) |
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
| `core-092` Threaded spigot split joint: screw two pieces together (`core-075`'s follow-up, after `core-091`) | reserved | — | — | 📝 no file yet |
| `data-012` Tombstone and position-key compaction (`data-011` measured the section at 34-43% of an edited file) | reserved | — | — | 📝 no file yet |
| `io-013` Import another project's bodies into this one (id remap) | reserved | — | — | 📝 no file yet |
| `ai-019` Standalone live-bridge host: `mcp/server.js --live` over a loopback WebSocket | reserved | — | — | 📝 no file yet |
| `ai-018` Relax `ai-012`'s one-writer refusals now that a merge exists | reserved | — | — | 📝 no file yet |
| [`core-127`](FIND-core-127-failed-batch-keeps-the-part-definition-it-adopted.md) A failed batch that placed a user part keeps the part definition it adopted | finding | low | sonnet | ▶ Ready (Next up row 192) |
| [`testing-069`](FIND-testing-069-mcp-merge-reload-refusal-races-the-opening-chip.md) The mcp-merge "file broken on disk is refused by name on Reload" spec fails under load | finding | low | sonnet | ▶ Ready (Next up row 193) |
| [`testing-070`](FIND-testing-070-fast-drag-specs-fail-under-heavy-load.md) The fast-drag specs (rotate dial, translate ruler) fail on assertions under heavy load | finding | low | sonnet | ▶ Ready (Next up row 194) |
| [`io-055`](FIND-io-055-opening-another-project-keeps-the-old-save-targets.md) Opening another project keeps the previous project's Save file and repository auto-push | finding | high | sonnet | ▶ Ready (Next up row 195) |
| [`io-056`](FIND-io-056-a-received-file-can-name-your-own-gist-as-its-target.md) A received project file can name one of your own gists or snippets as its Save target | finding | medium | sonnet | ▶ Ready (Next up row 196) |
| [`ui-196`](FIND-ui-196-key-shortcuts-act-on-the-scene-behind-an-open-dialog.md) Delete, Undo, H, Shift+S and F2 act on the scene behind an open modal dialog | finding | medium | sonnet | ▶ Ready (Next up row 197) |
| [`core-128`](FIND-core-128-a-records-own-segments-has-no-upper-bound.md) A record's own `segments` has no upper bound, so a 110-byte project exhausts memory | finding | medium | sonnet | ▶ Ready (Next up row 198) |
| [`ui-189`](FIND-ui-189-fixed-overlays-ignore-the-top-safe-area.md) Help, toasts, dialogs and operation popovers ignore the top safe area in the iOS app | finding | medium | sonnet | ▶ Ready (Next up row 199) |
| [`ui-192`](FIND-ui-192-forced-light-or-dark-leaves-color-scheme-on-the-device-setting.md) Choosing Light or Dark leaves `color-scheme` on the device's setting | finding | medium | sonnet | ▶ Ready (Next up row 200) |
| [`testing-072`](FIND-testing-072-raw-button-guard-misses-buttons-sized-with-height.md) The raw-button guard misses `height: var(--tap)`, so the header's buttons keep the stock shape in all six styles | finding | medium | sonnet | ▶ Ready (Next up row 201) |
| [`testing-073`](FIND-testing-073-contrast-spec-checks-no-focus-ring-or-non-text-pair.md) The contrast spec checks no focus ring; the Kids ring is about 1.4 to 1 | finding | medium | sonnet | ▶ Ready (Next up row 202) |
| [`ui-197`](FIND-ui-197-inline-error-lines-are-hand-written-and-four-are-silent.md) Inline error lines are hand-written about 45 times; four are silent to a screen reader | finding | medium | sonnet | ▶ Ready (Next up row 203) |
| [`core-129`](FIND-core-129-make-my-own-copy-rebuilds-the-shared-project-on-the-main-thread.md) "Make my own copy to edit" rebuilds the shared project on the main thread | finding | low | opus | ▶ Ready (Next up row 204) |
| [`ai-075`](FIND-ai-075-desktop-extension-has-no-timeout-on-a-probe-or-a-call.md) The Claude desktop extension has no timeout on a probe or a call | finding | low | sonnet | ▶ Ready (Next up row 205) |
| [`build-046`](FIND-build-046-the-analytics-build-ships-a-wider-policy-than-the-page-says.md) The analytics build ships a wider Content Security Policy than the page and the decision record describe | finding | low | sonnet | ▶ Ready (Next up row 206) |
| [`ui-190`](FIND-ui-190-native-app-still-shows-browser-wording-and-a-dead-update-button.md) The native app still says "this browser" and "Download", and shows a dead Check for updates button | finding | low | sonnet | ▶ Ready (Next up row 207) |
| [`ui-191`](FIND-ui-191-a-shared-link-cannot-be-opened-inside-the-native-app.md) A shared link cannot be opened inside the native app | finding | low | sonnet | ▶ Ready (Next up row 208) |
| [`io-057`](FIND-io-057-a-file-opened-from-outside-is-copied-before-it-is-checked.md) In the native app a file opened from outside is copied into the projects folder before it is checked | finding | low | sonnet | ▶ Ready (Next up row 209) |
| [`io-058`](FIND-io-058-three-native-platforms-get-neither-the-mirror-nor-the-cleared-notice.md) The Android, Windows and Mac apps get neither the app-data mirror nor the "storage was cleared" notice | finding | low | sonnet | ▶ Ready (Next up row 210) |
| [`testing-071`](FIND-testing-071-the-load-re-run-overwrites-the-first-runs-failure-evidence.md) The e2e load re-run overwrites the first run's failure report and traces | finding | low | sonnet | ▶ Ready (Next up row 211) |
| [`ui-193`](FIND-ui-193-seven-focus-rules-drop-the-outline-without-the-ring-token.md) Seven focus rules drop the outline without drawing the focus-ring token | finding | low | sonnet | ▶ Ready (Next up row 212) |
| [`ui-194`](FIND-ui-194-installed-app-title-bar-stays-dark-whatever-theme-is-chosen.md) The installed app's title bar and Android status colour stay dark whatever theme is chosen | finding | low | sonnet | ▶ Ready (Next up row 213) |
| [`ui-195`](FIND-ui-195-tokens-a-restyler-edits-to-no-effect.md) Some tokens change nothing when a style sets them, and some looks have no token | finding | low | sonnet | ▶ Ready (Next up row 214) |
| [`ui-198`](FIND-ui-198-only-number-fields-have-an-invalid-state-and-styles-override-it.md) Only NumberField has an invalid state, and every style overrides it | finding | low | sonnet | ▶ Ready (Next up row 215) |
| [`ui-199`](FIND-ui-199-row-hover-input-rules-exist-twice-and-one-dialog-skips-them.md) The row-hover input rules exist twice, and the repair dialog uses neither copy | finding | low | sonnet | ▶ Ready (Next up row 216) |
| [`ui-200`](FIND-ui-200-key-sheet-is-a-fourth-copy-of-the-secret-field.md) The Anthropic key sheet is a fourth hand copy of the uncontrolled secret field | finding | low | sonnet | ▶ Ready (Next up row 217) |
| [`docs-048`](FIND-docs-048-theming-record-is-wrong-in-three-places-and-has-no-add-a-style-list.md) The theming decision record is wrong in three places; adding a style has seven hand-kept steps | finding | low | sonnet | ▶ Ready (Next up row 218) |
| [`core-130`](FIND-core-130-byte-sizes-are-worded-in-six-places-with-two-unit-bases.md) Byte sizes are worded in six places with two unit bases, beside other formatter copies | finding | low | sonnet | ▶ Ready (Next up row 219) |
| [`io-059`](FIND-io-059-four-worker-clients-and-the-hardening-reached-one.md) Four worker request/reply clients, and the crashed-worker hardening reached one | finding | low | sonnet | ▶ Ready (Next up row 220) |
| [`core-131`](FIND-core-131-more-exports-that-only-their-own-specs-call.md) Three exports nothing references, and fourteen more that only their own specs call | finding | low | sonnet | ▶ Ready (Next up row 221) |
| [`io-060`](../../warpcad-native/TODO/M19-io-060-a-file-drop-does-nothing-in-the-mac-and-windows-apps.md) Dropping a file does nothing in the Mac and Windows apps (local only, never pushed) | finding | medium | sonnet | ▶ Ready (Next up row 222) |
| [`ai-076`](../../warpcad-native/TODO/M19-ai-076-a-sessionless-clients-first-tool-call-is-refused.md) The native MCP host refuses a session-less client's first tool call, and again after five idle minutes (local only, never pushed) | finding | medium | sonnet | ▶ Ready (Next up row 223) |
| [`io-061`](../../warpcad-native/TODO/M19-io-061-an-icloud-drive-project-may-not-read-on-ios.md) A project opened in place from iCloud Drive may not be readable on iOS (hypothesis, device check) (local only, never pushed) | finding | medium | sonnet | ▶ Ready (Next up row 224) |
| [`data-016`](../../warpcad-native/TODO/M19-data-016-quitting-within-half-a-second-of-an-edit-may-lose-it.md) Quitting the desktop app within half a second of an edit may lose it (hypothesis) (local only, never pushed) | finding | medium | sonnet | ▶ Ready (Next up row 225) |
| [`io-062`](../../warpcad-native/TODO/M19-io-062-open-with-warpcad-is-not-wired-on-mac-windows-or-android.md) "Open with WarpCad" is not wired on macOS, Windows or Android (local only, never pushed) | finding | medium | sonnet | ▶ Ready (Next up row 226) |
| [`io-063`](../../warpcad-native/TODO/M19-io-063-a-file-opened-while-the-app-is-in-front-waits-in-the-queue.md) A file opened while the app is already in front may sit in the queue (hypothesis) (local only, never pushed) | finding | low | sonnet | ▶ Ready (Next up row 227) |
| [`build-047`](../../warpcad-native/TODO/M19-build-047-the-shell-grants-two-permissions-nothing-uses.md) The shell grants a file-read permission and a desktop folder scope that nothing uses (local only, never pushed) | finding | low | sonnet | ▶ Ready (Next up row 228) |
| [`ui-201`](FIND-ui-201-operations-toolbar-holds-three-popovers-its-siblings-extracted.md) OperationsToolbar.vue is 3,200 lines and still holds three operation popovers that its siblings have extracted | finding | low | sonnet | ⏳ Waits on `ui-197` |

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
| `io-055` | Opening another project keeps the previous project's Save file and repository auto-push | Finding | — | 8, 10, 29, 30 |
| `io-056` | A received project file can name one of your own gists or snippets as its Save target (decided 2026-12-18) | Finding | — | 30 |
| `testing-045` | Gist and hosted-save checks against real GitHub (9 VERIFY.md rows), with the owner's `gh` login: secret gists and a private `warpcad-scratch` repo, all deleted after. Un-held 2026-11-17 by OWNER.md U1 | Finding | — | none |
| `core-127` | A failed batch that placed a user part keeps the part definition it adopted | Finding | — | 10, 25 |
| `testing-069` | The mcp-merge "file broken on disk is refused by name on Reload" spec fails under load | Finding | — | none |
| `testing-070` | The fast-drag specs (rotate dial, translate ruler) fail on assertions under heavy load | Finding | — | none |
| `ui-196` | Delete, Undo, H, Shift+S and F2 act on the scene behind an open modal dialog | Finding | — | 12, 14 |
| `core-128` | A record's own `segments` has no upper bound, so a 110-byte project exhausts memory | Finding | — | 8, 10 |
| `ui-189` | Help, toasts, dialogs and operation popovers ignore the top safe area in the iOS app (device check in the file) | Finding | — | 7, 28 |
| `ui-192` | Choosing Light or Dark leaves `color-scheme` on the device's setting | Finding | — | none |
| `testing-072` | The raw-button guard misses `height: var(--tap)`, so the header's buttons keep the stock shape in all six styles (decided 2026-12-18) | Finding | — | 7, 10, 24 |
| `testing-073` | The contrast spec checks no focus ring; the Kids ring is about 1.4 to 1 | Finding | — | none |
| `ui-197` | Inline error lines are hand-written about 45 times; four are silent to a screen reader | Finding | — | 4, 32 |
| `core-129` | "Make my own copy to edit" rebuilds the shared project on the main thread | Finding | — | 29, 30 |
| `ai-075` | The Claude desktop extension has no timeout on a probe or a call | Finding | — | 25 |
| `build-046` | The analytics build ships a wider Content Security Policy than the page and the decision record describe (decided 2026-12-18) | Finding | — | none |
| `ui-190` | The native app still says "this browser" and "Download", and shows a dead Check for updates button | Finding | — | 28 |
| `ui-191` | A shared link cannot be opened inside the native app (decided 2026-12-18) | Finding | — | 29, 30 |
| `io-057` | In the native app a file opened from outside is copied into the projects folder before it is checked | Finding | — | 28 |
| `io-058` | The Android, Windows and Mac apps get neither the app-data mirror nor the "storage was cleared" notice | Finding | — | 10, 28 |
| `testing-071` | The e2e load re-run overwrites the first run's failure report and traces | Finding | — | none |
| `ui-193` | Seven focus rules drop the outline without drawing the focus-ring token | Finding | — | none |
| `ui-194` | The installed app's title bar and Android status colour stay dark whatever theme is chosen | Finding | — | none |
| `ui-195` | Some tokens change nothing when a style sets them, and some looks have no token | Finding | — | none |
| `ui-198` | Only NumberField has an invalid state, and every style overrides it | Finding | — | 21 |
| `ui-199` | The row-hover input rules exist twice, and the repair dialog uses neither copy | Finding | — | 6, 15 |
| `ui-200` | The Anthropic key sheet is a fourth hand copy of the uncontrolled secret field | Finding | — | 24 |
| `docs-048` | The theming decision record is wrong in three places; adding a style has seven hand-kept steps | Finding | — | none |
| `core-130` | Byte sizes are worded in six places with two unit bases, beside other formatter copies | Finding | — | 11, 30 |
| `io-059` | Four worker request/reply clients, and the crashed-worker hardening reached one | Finding | — | 11, 20, 26, 31 |
| `core-131` | Three exports nothing references, and fourteen more that only their own specs call | Finding | — | none |
| `io-060` | Dropping a file does nothing in the Mac and Windows apps; works in `../warpcad-native`, never pushed | Finding | — | 28 |
| `ai-076` | The native MCP host refuses a session-less client's first tool call, and again after five idle minutes; works in `../warpcad-native`, never pushed | Finding | — | 25 |
| `io-061` | A project opened in place from iCloud Drive may not be readable on iOS (hypothesis, device check); works in `../warpcad-native`, never pushed | Finding | — | 28 |
| `data-016` | Quitting the desktop app within half a second of an edit may lose it (hypothesis); works in `../warpcad-native`, never pushed | Finding | — | 10 |
| `io-062` | "Open with WarpCad" is not wired on macOS, Windows or Android; works in `../warpcad-native`, never pushed | Finding | — | 28 |
| `io-063` | A file opened while the app is already in front may sit in the queue (hypothesis); works in `../warpcad-native`, never pushed | Finding | — | 28 |
| `build-047` | The shell grants a file-read permission and a desktop folder scope that nothing uses; works in `../warpcad-native`, never pushed | Finding | — | 28 |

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
| [Findings](#findings-open-rows) | 38 queued + 4 held + 1 waiting | 38 ready for `/run-todos` (`testing-045`, 2 from the overnight run, 1 from the 2026-12-17 architecture audit, and 34 from the 2026-12-18 audit, rows 195–228); `ui-201` waits on `ui-197`; `testing-059`, `testing-027`, `testing-058` and `testing-028` held (`testing-028` is not running). |
| [M19 — Native iOS app](#m19--native-ios-app-tauri) | 0 queued + 9 held | The queued local rows are finished: `build-018` (agent half), `testing-043`, `ai-043` and `ai-042` closed 2026-11-23. Held behind a Run gate (push, upload, publish, or a store account or machine): `build-019`, `testing-011`, `build-020`, `build-030`, `io-026`, `build-036`–`build-038`; `testing-035` waits for the desktop app. |
| [M18 — Launch](#m18--launch-owner-steps-only) | owner steps | GA checks and the close check. `core-065` deferred. |
| [M15 — Mergeable project file](#m15--a-mergeable-project-file-reserved-rows) | 4 reserved | `data-012`, `io-013`, `ai-018`, `ai-019`. No task files yet. |
| Deferred | 4 + JSCAD V3 + 2 | Screws, threads and gears (`core-065` and three ex-M11 rows); the JSCAD V3 family; `io-025`; `testing-006`. |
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

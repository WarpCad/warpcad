# TODO/OWNER.md — Everything Waiting on the Owner

The one queue of things only the owner can do: answer a question, check something on a device, sign in
somewhere, or wait a week and look. Everything an agent can drive itself has been taken out and given to the
runner (section 0). **Built 2026-11-17** from all 275 `Open` rows in `TODO/VERIFY.md`, the 79 parked
decisions in `testing-033`, and the owner notes in `TODO/ROADMAP.md`.

**Walk it with `/owner`.** It asks one item after another through `AskUserQuestion`, records each answer,
and goes straight to the next. It never waits for you to say "next". Type `stop` in **Other** to end a sitting.
`/owner ipad`, `/owner iphone`, `/owner mac`, `/owner questions` or `/owner <item>` start at that section or item.

## At a glance

| § | What | Items | Your time | What it unlocks |
|---|---|---|---|---|
| [0](#0-the-runner-does-these--nothing-for-you) | The runner does these | 79 rows | none | runs first in `/run-todos` |
| [1](#1-unblockers--a-minute-each-then-the-runner-takes-over) | Unblockers | 0 | done 2026-11-17 | 39 more rows the runner can then drive |
| [2](#2-questions--answer-from-anywhere) | Questions | 235 (numbers between Q16 and Q338, with gaps; 95 sit above the 7 groups) | ~1 min each | the follow-up work each answer files |
| [3](#3-quick-checks-at-the-mac) | Quick checks at the Mac | 44 | 189 min total | closes rows |
| [4](#4-accounts-and-settings) | Accounts and settings | 11 | 68 min total | closes rows |
| [5](#5-device-sessions) | Device sessions: iPad, iPhone, either | 24 + 22 + 15 | ~65 + 54 + 53 min | Gate 1 follow-ups, file types, Live MCP |
| [6](#6-start-now-check-later) | Start now, check later | 7 | a few minutes, days apart | closes rows |
| [7](#7-at-the-printer-or-bench) | At the printer or bench | 20 | print time | closes rows |
| [8](#8-older-device-feel-checks) | Older device feel checks | closed (Q1) | none | — |
| [9](#9-parked--not-asked) | Parked | 20 | none until reopened | — |

**Next for you:** M7 (2 min, Chrome's local-network prompt wording). M2, M4 and M5 were skipped 2026-11-17.

## How answers work

Three kinds of prompt. Each has four buttons and the automatic **Other** for typed text, and each passes the
`ask-guard` hook (`~/.claude/hooks/ask-guard.mjs`).

| Kind | Buttons | What each one does |
|---|---|---|
| **validation** (a check) | **Pass** · **Fail** · **Explain more** · **Skip (defer)** | Pass: the VERIFY row becomes `OK`, dated, with the device. Fail: the row becomes `Issue`; one follow-up asks what you saw (type it in Other), and a finding is filed at the end of the sitting. Explain more: the agent explains what to look for, shows the evidence, and asks again. Skip: stays here, marked `Skipped <date>`. Other: your words go in Notes and the agent acts on them. |
| **question** (a decision) | **<recommended> (Recommended)** · **<alternative>** · **Explain more** · **Defer** | The answer is recorded as `**Decided YYYY-MM-DD:**` in the file that owns it, and any follow-up row is filed. Defer: stays here, marked `Deferred <date>`. |
| **action** (something to do) | **Done** · **Hit a problem** · **Explain more** · **Not now (defer)** | Done: the agent checks the result where it can (a file, a command) and starts the work it unblocks. Hit a problem: one follow-up asks what happened. |

A device session starts with one **action** prompt for its setup, then asks its checks in order.

**For agents adding to this file.** Never stop a task to ask what you could drive yourself (`run` skill,
Playwright on every engine, Claude in Chrome, `xcrun simctl`, `claude -p` on the subscription, a scratch
project). Finish the task, then add only what truly needs the owner here, in the right section, in the item
format below, and set its VERIFY.md row's Status to `Owner` with the item code in Notes. One item per check.
Put the steps in the item. Never write "check this". Item format:

```markdown
#### <code> · <short title>

`<task-id>` #<VERIFY row> · <device> · <minutes> min · filed <date> [· **waits on:** <id or event>]

**Steps:** 1. … 2. …            (or **Check:** for a row whose text already reads as steps)

**Pass if:** <what you should see>

**Answer:** validation | question | action
```

---

## 0. The runner does these — nothing for you

These were sitting in VERIFY.md as `Open` but need no owner. `/run-todos` runs them first.

| Task | What it does | Rows |
|---|---|---|
| [`testing-044`](FIND-testing-044-drive-agent-drivable-verify-rows.md) | Drives the rows an agent can settle: app checks by mouse and keyboard, emulated phone widths, `claude -p` on the subscription, docs fixes, closed-by-evidence rows. Also checks 11 cold-read rows against the queued wording findings (`ui-127`, `ui-128`, `ui-129`, `docs-036`) and moves them or turns them into questions here. Step 0: download the iOS 26.0 simulator runtime (`build-034` #1), and if its Safari has the Remote Automation switch, put `testing-027` (23 iOS Simulator rows) back in the queue | 40 + 11 |
| [`testing-033`](FIND-testing-033-owner-decisions-from-verify.md), part 1 | Done 2026-11-17: 76 decisions drafted as Q18-Q93 in §2 (three more were settled by evidence). Only your answers are left for you | 76 decisions |
| [`testing-045`](FIND-testing-045-drive-github-gist-and-repo-checks.md) | Gist and hosted-repo checks against real GitHub, with your `gh` login (U1 answered) | 9 |
| [`testing-028`](FIND-testing-028-verify-native-dialog-checks-with-computer-use.md) | Native dialogs, the Mac app and the iOS Simulator's own UI, driven with computer use. **Running** in the Claude desktop app (U2 done) | 5 + 19 |
| [`testing-026`](FIND-testing-026-verify-desktop-safari-checks-with-safaridriver.md) | Desktop Safari through safaridriver. U3 done; in the runner's queue | 6 |
| Bookkeeping, decided 2026-11-17 | Commit the three filed native rows (`build-040`, `io-034`, `ai-043`) and the `testing-037` status edit in `warpcad-native`, leaving the files of unknown origin alone (`TODO/ROADMAP.md`, M19 notes) | — |

---

## 1. Unblockers — a minute each, then the runner takes over

All five answered 2026-11-17 (see **Answered**). New ones go here.

---

## 2. Questions — answer from anywhere

The 76 decisions from `testing-033` were drafted 2026-11-17 and sit below Q17 in 7 groups (`### Q-group:`), each with the recommendation first. Each group offers **Accept all recommendations**.

On 2026-12-05 `testing-056` read every question against the closed tasks and the source, and drove several in a production build. Eleven that later or earlier work had settled are in **Answered**; others were narrowed or corrected, dated in place.

All fifteen written questions were answered 2026-11-17 (see **Answered**).

#### Q336 · Before the next release: keep the good steps when Open meets a now-refused Fillet or Chamfer (core-187)?

**Question:** Answer this before the next release. `core-187` makes some projects saved by the current release stop
opening. Ship it as is, or first make Open and restore keep the good steps and mark the failing one broken?

**Background:** A Fillet or Chamfer is now refused on a wall that leans, twists, bulges or widens towards the face, on a
leaning hole, cross hole or round hollow inside the radius, on a cone pocket (Fillet), and for a Fillet beside a
Chamfer. These used to build, wrongly. A saved project holding one is refused whole: **Open** says `Couldn't open
<name>: Step 2 (Chamfer Loft) can't be built: …` and leaves the screen alone. A last session starts **empty** with
`Couldn't restore your last session (…) — the unreadable copy was kept`; nothing in the app can read that copy. On a
phone both show only a red dot until File is opened. The file on disk is not changed, but getting the project back
means editing it by hand. Driven 2026-12-27.

**Options:**
- **Fix Open first (Recommended):** run `core-204` before releasing. An M-to-L task.
- **Ship as is:** say so in the release notes. No work.
- **Explain more**

**If deferred:** hold the release until it is answered.

**Answer:** question

---

#### Q334 · Keep the cursor in a load field that is out of sight when its form opens (ui-234)?

**Question:** Strength check and Stress analysis now open at their title, not scrolled down to the load field. Assumed the field should still get the cursor even where it is below what you can see (a short window, or a phone), so that typing scrolls to it. Keep that?

**Background:** At 1280 x 720 and on a 390 x 844 phone the load field opens out of sight. Typing a number brings it up above the **Done** button, and Enter runs the check. Nothing on screen shows the cursor is there until you type.

**Options:**
- **Keep it (Recommended):** no work.
- **No cursor while the field is out of sight:** you scroll and tap it. A few lines.
- **Explain more**

**If deferred:** it stays as shipped.

**Answer:** question

---

#### Q332 · Keep the title and version out of the header on the narrowest phones (ui-235)?

**Question:** Assumed that on a phone narrower than 375 px the **WarpCad** name and version leave the header, and Help shows the version instead. Also: between 375 and 389 px the version wraps onto two lines under the name, and while the Assistant is working the name and version step out up to 429 px. Keep it?

**Background:** File was painted over by the Assistant button. The five header buttons and the save dot need about 296 of 320 px, so tighter gaps could not fix it, and every button stays at full tap size. At 360 px this leaves a blank space at the left of the header. At 390 px and wider nothing looks different while the Assistant is idle.

**Options:**
- **Keep it (Recommended):** no work.
- **Show something there:** for example the version alone at 360 to 374 px, which fits. Say what in Other. An S-size task.
- **Explain more**

**If deferred:** it stays as shipped.

**Answer:** question

---

#### Q333 · Keep Lighten's sentence about the two peaks, on meshes only (core-186)?

**Question:** Assumed these words are right under a lightened mesh's card, when its peak is at a held or loaded face: "The 44.7 MPa peak is within 5 mm of where the part is held or loaded; farther away the highest is 29.1 MPa. The margin uses 44.7, as a part can break there." Editable pockets' cards were left as they were. Keep that?

**Background:** The margin and the warning stay on the higher figure. The lower one is not much steadier with the cell size, so nothing says it is. It stands below the red warning so the warning stays whole on a phone.

**Options:**
- **Keep it (Recommended):** no work.
- **Also say it for pockets, or change the words:** say what in Other. An S-size task.
- **Explain more**

**If deferred:** it stays as shipped.

**Answer:** question

---

#### Q331 · Keep Lighten's two warning lines for a margin below 1 (core-184)?

**Question:** Assumed these words are right when a lightened part's margin is below 1. If the part as it is may hold: "At this load the part would break (PLA margin 0.93, below 1). Keep more of the volume, or keep the part as it is and check it with Stress analysis." If the part as it is breaks too: "At this load the part would break (PLA margin 0.0932, below 1), and so would the part as it is, so keeping more of the volume is not enough. Lower the load or make the part bigger." Keep them?

**Background:** To choose between the two, Lighten solves the solid part once on coarse cells, only when the margin is below 1; that adds a short wait to a run that has already failed the load. Those cells read stress low, so the second line is said only when it is safe to. Apply is left on in both cases.

**Options:**
- **Keep them (Recommended):** no work.
- **Change the words or turn Apply off:** say what in Other. An S-size task.
- **Explain more**

**If deferred:** they stay as shipped.

**Answer:** question

---

#### Q329 · Let a steadier Lighten raise one part's stress, if it stays well under the mesh (core-182)?

**Question:** Lighten's pockets can change completely when the load changes by a billionth. A fix made them much steadier, but it was not kept: the rule fixed beforehand says no test part's stress may rise more than 2 points, and one rose 4. That part's pockets went from 29 % under the mesh's peak stress to 25 % under; pockets are only refused at 10 % over. Should the rule stop binding parts that stay well under the mesh?

**Background:** Measured in Node, not in a browser. On five new parts the run-to-run spread fell from 14.5 to 1.0 points on average and 35 of 35 runs got pockets instead of 34. The price is waiting: about a fifth longer to lay out pockets, and about 37 % longer for the one test part cut along two axes (162 to 223 s). This is your call because relaxing a rule after seeing the result is how a test stops meaning anything. Nothing in the app has changed.

**Options:**
- **Relax it, then retest (Recommended):** the new clause is written down first, the fix runs on new test parts, and it lands only if it passes. A follow-up run for an agent.
- **Keep the rule and close it:** no more work. Pockets stay as sensitive as they are today.
- **Explain more**

**Follow-up:** Relax: move `core-182` back into the Findings table and Next up, ▶ Ready. Keep: retire the finding to `TODO/done/` as not fixed, with its ledger rows.

**If deferred:** the finding stays held and nothing changes.

#### Q338 · Some saved Lofts change shape so that symmetric outlines get even walls. Keep this (core-192)?

**Question:** Assumed that even walls between two symmetric outlines are worth some saved Lofts changing shape when opened. A 5 mm radius circle under a centred 6 x 16 mm rectangle, 6 mm up, goes from about 424 to 532 mm3, and under a 16 x 6 mm one from about 515 to 532. Keep this?

**Background:** Before, the walls leaned one way, and which way changed the volume. To rebuild the example: Sketch, a circle of radius 5 at 0, 0; a second slice at Z 6 with a centred rectangle; Loft. Median and largest change in 300 random Lofts of each kind: circle under rectangle 10.3 % and 26.9 %; regular polygon under rectangle 3.95 % and 27.8 %; rounded rectangle under rectangle 1.10 % and 15 %; rectangle under circle 0.03 % and 1.2 %; irregular pairs and L, rhombus and wing pairings tried, and both tugboat hulls, unchanged. With a Twist, a rectangle under a regular polygon changed by -48 to +34 %: a 20 x 10 mm rectangle under a 6 mm hexagon was 871 mm3 at Twist +30 and 729 at -30, and is now 835 both ways. That pair also now steps from about 444 to 586 mm3 near Twist 120, a step it did not have (the one near -120 got smaller). It is not released. It goes with Q326 and Q337: reverting either of those reverts this too. The new figures were driven in the app; the old ones and the rest were measured by script.

**Options:**
- **Keep it (Recommended):** no work. The release note says saved Lofts can change.
- **Put the old walls back before the release:** saved Lofts keep their old shape, and the walls lean again.
- **Explain more**

**If deferred:** it stays.

**Answer:** question

#### Q337 · Keep saved Lofts changing so they no longer depend on which way they face (core-191)?

**Question:** Assumed that building the same solid whichever way both outlines face is worth some saved Lofts changing shape when opened. A 16 x 8 mm rhombus under a 15 x 20 mm L with 4 mm arms, 6 mm tall, goes from 484 to 603 mm3. A plus sign, 20 x 20 mm with 4 mm arms, under an 8 x 16 mm rectangle goes from 712 to 831 mm3. Keep that?

**Background:** Before, those two gave either volume depending on which way they faced. Rectangles, circles, ellipses, regular polygons, rounded rectangles and wings are unchanged in the pairings tried; so are L to L and the tugboat example. Random irregular pairs change by about 1 % at the median and 20 % at most (4 % and 128 % with a Twist). Some Ls drawn turned over a smaller copy no longer run through themselves. It is not released, and it can be reverted without undoing Q326; if Q326 is answered "revert", this goes too. (`core-192` has since changed Lofts between symmetric outlines, some of the unchanged kinds above among them: see Q338.) The two examples were driven in the app (turned, after the change); the earlier 484 and 712 mm3 and the rest were measured by script.

**Options:**
- **Keep it (Recommended):** no work. The release note says saved Lofts can change.
- **Revert before the release:** saved Lofts keep the shape `core-178` gives them, and turning both outlines can change the solid again.
- **Explain more**

**If deferred:** it stays as it is.

#### Q328 · Keep saved Lofts with points along straight sides changing shape (core-180, core-181)?

**Question:** Assumed that fixing a Loft that cuts corners is worth some saved Lofts changing size when opened: the ones between outlines with the same number of points where a point sits partway along a straight side. A 20 x 10 to 16 x 6 mm block, 6 mm tall, with one such point on each outline goes from 869.576 to 872 mm3, its true volume. Keep that?

**Background:** This is the bug being fixed, and it belongs with Q318, Q319 and Q326 (other Loft shape changes, none released yet). On random shapes with such points the change in volume was about 1 % at the median (4 % with a typed Twist), 11 % at the 95th percentile and 62 % at most without Twist (216 % with a typed Twist, one thin L). 18 of 2,800 twisted Lofts end farther from the right volume than before. Lofts without such points are unchanged in practice. No drawn point is lost. The block was driven in the app; the rest was measured by script. `core-181` does the same for rounded rectangles and slots with a point on a straight side (20 x 10 to 16 x 6 mm, r2: 847.766 to 850.915 mm3; in 1,000 random shapes per case the change was 0.7 % or less at the median and 25 % at most, 1.8 % and 37 % with a Twist), and this answer covers both.

**Options:**
- **Keep it (Recommended):** no work. The release note says saved Lofts can change.
- **Revert before the release:** saved Lofts stay as they were, and corners are cut again.
- **Explain more**

**If deferred:** it stays as it is.

#### Q327 · Keep the new shape of saved helical gears (core-179)?

**Question:** Assumed that the fix that makes a left and a right twist the same size should cover helical and herringbone gears as well as sketches. A saved gear changes a little when reopened: right-hand and herringbone teeth get fuller, by up to 0.10 mm at their worst point at Normal (0.02 mm at Print), which takes a little of the backlash. Keep that?

**Background:** The corners of the gear do not move; the surface between them moves outward. The average change is 0.006 to 0.028 mm at Normal, against the 0.2 mm per side printing tolerance. A left-hand helical gear's teeth are unchanged and its bore opens by up to 0.03 mm; a left-hand ring gear's flanks move up to 0.022 mm the other way. A 20 and a 30 tooth pair still did not overlap, checked at one position. Nothing was printed. Worm gears are not changed.

**Options:**
- **Keep it (Recommended):** no work. Both hands are now built alike and closer to the true shape.
- **Leave gears as they were:** fix twisted sketches only. A small change in `twistedExtrude` and `groove.js`; right-hand helical gears keep their old, slightly thinner teeth.
- **Explain more**

**If deferred:** the new shape stays, and it ships in the next release.

#### Q326 · Keep saved Lofts between irregular outlines changing shape (core-178)?

**Question:** Assumed that building a mirrored Loft as the mirror image is worth some saved Lofts between irregular outlines changing shape when opened. An L of 15 x 20 mm with 4 mm arms under a 16 x 6 mm rectangle, 6 mm tall, goes from 450 mm3 (pinched in the middle) to 703 mm3. Keep that?

**Background:** Before, that L made 450 to 703 mm3 depending on which way it faced; now always 703. Unchanged in every case tried: rectangle and circle Lofts in any order, regular polygons, circle to ellipse, L to L, trapezoids, rectangle to rhombus, sharp-edged wings and the test fixtures' Lofts. Random irregular pairs change by a median of 1.4 to 7.4 % of volume, the worst over 100 % with Twist. Blunt-edged wings change by under 1 % (2.2 % drawn facing the other way). It is not released yet, so it can be reverted. Measured by script; the L was driven in the app.

**Options:**
- **Keep it (Recommended):** no work. The release note says saved Lofts can change.
- **Revert before the release:** saved Lofts stay as they were, and mirrored ones differ again.
- **Explain more**

**If deferred:** it stays as it is.

**Answer:** question

#### Q325 · Keep our own corrected copy of one part of the geometry library (core-177)?

**Question:** Assumed that the fix for wings splitting into open pieces should be a corrected copy, inside WarpCad, of one routine from the geometry library we use (JSCAD, MIT licence, about 300 lines, notice kept), rather than editing the installed library or adding a patching tool. Keep that?

**Background:** The library's tidy-up of flat faces after a cut loses parts of them. The copy is used by Split, Bisect and joints only. When the library is upgraded someone has to check whether it was fixed there, and then the copy can go. Reversible: it is one file. Recorded in `docs/decisions/geometry-kernel.md` and `LICENSING.md`.

**Options:**
- **Keep it (Recommended):** no work.
- **Patch the installed library instead:** add `patch-package`, a new dependency, and change every boolean at once.
- **Explain more**

**If deferred:** it stays as it is.

**Answer:** question

#### Q323 · Keep **Use the mesh now** waiting a few seconds for the mesh's own stress (core-175)?

**Question:** Assumed that Lighten's **Use the mesh now** button should appear only once the mesh's stress has been worked out on fine cells, about 2 to 6 s later than before on a laptop, so pressing it shows the same figure as waiting would. Keep that?

**Background:** The optimiser's coarse cells read the peak stress 1.5 to 3 times low on ten test parts, so the margin looked too good (10.5 MPa shown on the docs' bracket, 17.1 on fine cells). Nothing was timed on a phone, where the wait may be longer. A figure that could not be worked out finely is shown with a caution that it reads low.

**Options:**
- **Keep it (Recommended):** no work. The button answers at once, with the right number.
- **Offer the button at once and solve after the press:** the button comes sooner, and pressing it then waits a few seconds.
- **Explain more**

**If deferred:** it stays as it is.

**Answer:** question

#### Q324 · Leave the Analyse panel where it is when a run answers inputs you have since changed (ui-232)?

**Question:** Assumed that when you change the force or a face while Stress analysis or Lighten is still running, its answer arrives greyed below the form and the panel does not jump to it. A Lighten that gives a shape still comes into view, because its preview replaces the form. Keep that?

**Background:** Otherwise a new answer is scrolled to the top of the panel. Here the answer is already out of date when it arrives, and you are partway through the form. The same applies while a typed value in the panel has not yet been taken by Enter or by leaving the field.

**Options:**
- **Stay put (Recommended):** no work. Scroll down, or press Run again, to see figures.
- **Always show a run's answer:** a few lines; it pulls the form out of view while you edit it.
- **Explain more**

**If deferred:** it stays put.

**Answer:** question

#### Q322 · Keep the Analyse panel hidden under a folded Assistant sheet on a phone (ui-226)?

**Question:** Assumed that on a phone the Analyse panel stays hidden for as long as the Assistant is open, at **Fold** as well as Half and Tall, and comes back when you close the Assistant. Keep that?

**Background:** At Fold the whole panel used to show above the folded sheet, and it worked there: you could read a result while the Assistant waited. Now Fold leaves the view and the one-row sheet, and the panel needs the sheet's close button. History already behaves this way. At Half the old panel showed only its title and a row of cut-off buttons. Seen in emulated Chromium, WebKit and Firefox, not on a real phone.

**Options:**
- **Keep it hidden at Fold (Recommended):** no work. One rule for every sheet at the foot.
- **Show the panel above the folded sheet:** a small change; Half and Tall still hide it.
- **Explain more**

**If deferred:** it stays hidden at Fold.

**Answer:** question

#### Q321 · Keep the Analyse panel's buttons held at its foot on a phone too (ui-225)?

**Question:** Assumed that on a phone, as on a tablet and laptop, the Analyse panel's buttons (Show on part, Done, Apply, Discard) stay at the bottom of the sheet while the form and figures scroll above them. Keep that?

**Background:** The task said to leave the phone unchanged unless it showed the same fault. At 390 x 844 it did: Done was out of sight for Strength check, Stress analysis, Where does it float?, Wing loads and Lighten. The held row takes about 56 px of the 422 px sheet, so a little less of the form shows at once. Seen in emulated Chromium and WebKit, not on a real phone, and not with the on-screen keyboard up.

**Options:**
- **Keep it on the phone (Recommended):** no work.
- **Tablet and laptop only:** a small change; on a phone you scroll to the end of the sheet for Done, as before.
- **Explain more**

**If deferred:** it stays as it is.

**Answer:** question

#### Q320 · Keep a 176 px minimum on the Tilt test and Overlap panels in a short window (ui-224)?

**Question:** Assumed that the Tilt test panel and the Overlap list stop above the navigation buttons, but never get shorter than 176 px (four buttons' height), so in a window under about 645 px tall they cover some of them again. Keep that?

**Background:** At 1440 x 900, 1280 x 720 and 1280 x 660 every navigation button is clear. At 1280 x 600 the top row (Orbit, Pan, Select, Section, gear) is covered. At 1280 x 720 with the gear's list open, one of its three rows is still under the panel. In the shorter panel the clearance checkbox, and below about 660 px the line naming what is hit, take a scroll. Measured in emulated Chromium and WebKit.

**Options:**
- **Keep 176 px (Recommended):** no work. The slider and Done stay in sight at any height.
- **Always stop above the buttons:** a small change; in a window 600 px tall the panel would be about 130 px and the slider or the buttons would scroll.
- **Explain more**

**If deferred:** it stays as it is.

**Answer:** question

#### Q319 · Keep a twisted Loft that narrows in the middle (core-173)?

**Question:** A two-slice Loft twisted 90 degrees now really turns, so its middle narrows: a 20 mm square on an equal one, 6 mm tall, goes from 2,400 to 1,600 mm3, and saved projects change when opened. Past roughly 130 to 170 degrees the walls would cross, so corners are joined as before with no message. Keep that?

**Background:** Before, past about 30 to 65 degrees the solid slipped to the next corner instead of turning. Extra slices give a fuller twist (2,166 mm3 with one in between, 2,339 with three). Irregular outlines can fall back sooner, the worst of 200 random pairs at 46.5 degrees. To look at it: drag in **Sketch**, draw a 20 mm square, **Slices**, **+ Slice**, Z `6`, Twist `90`, draw the same square, **Extrude**, **Loft**, **Done**.

**Options:**
- **Keep it (Recommended):** no work. The docs say to add a slice every 30 to 45 degrees.
- **Refuse such a twist:** a message asks for more slices; saved projects with one would need handling.
- **Build in-between sections automatically:** the solid keeps its width, as Linear's Twist does (`core-183`); heavier solids.
- **Explain more**

**If deferred:** it stays as it is.

**Answer:** question

#### Q318 · Keep four flat facets on each curved Loft wall (core-171)?

**Question:** Assumed that a curved Loft wall drawn as four flat triangles is good enough, and that saved Lofts may change size when next opened. Keep that?

**Background:** A rectangle lofted to a rhombus now has the smooth shape's volume (800 mm3, was 600), and left and right twists come out the same size. On screen each curved wall shows four flat shades meeting at its middle, a low-poly X; no edge lines are drawn. A rim Fillet on such a Loft may now be refused. Looked at in Chromium and in WebKit at phone size, not on a real device or a printed part.

**Options:**
- **Keep it (Recommended):** no work. Points per slice already gives a finer wall.
- **Make curved walls smoother by default:** a follow-up; finer walls make cuts and unions slower (the plain four facets already take a 40-slice twisted vase's cut from 127 to 319 ms).
- **Explain more**

**If deferred:** it stays as it is.

**Answer:** question

#### Q317 · Keep the Inspector folded when History or the Library closes over an analysis (ui-222)?

**Question:** Assumed that on a phone, closing History or the Library while an Analyse panel is open brings the panel back and leaves the Inspector as a tab. Keep that?

**Background:** With a shape selected, closing History used to open the Inspector's sheet again. With an analysis open that sheet would hide the panel you had just been using, so it now stays folded; its tab is still there. With no analysis open nothing has changed. Checked in emulated phones on three browser engines.

**Options:**
- **Keep it (Recommended):** no work. The panel is back as soon as History closes.
- **Open the Inspector as before:** a small change; the panel returns only once you fold the Inspector.
- **Explain more**

**If deferred:** it stays as it is.

**Answer:** question

#### Q316 · Keep a 240 px minimum on the Analyse panel in a short window (ui-221)?

**Question:** Assumed that the Analyse panel stops above the navigation buttons, but never gets shorter than 240 px, so in a short window it covers some of them again. Keep that?

**Background:** With an 1440 x 900 or 1280 x 720 window every button is clear. At 1280 x 600, or 1280 x 720 with History open, there is less than 240 px between the toolbar and the buttons, and the panel covers some of them; the ⌄ button folds them to one icon, which stays clear. Measured in emulated Chromium, Firefox and WebKit.

**Options:**
- **Keep 240 px (Recommended):** no work. The form stays usable.
- **Always stop above the buttons:** a small change; in a window 600 px tall the form would be about 130 px tall.
- **Explain more**

**If deferred:** it stays as it is.

**Answer:** question

#### Q315 · Keep three names, then a count, on a History row with many shapes (ui-220)?

**Question:** Assumed that a History row with more than three names shows the first three and counts the rest (`Subtract Plate + Plate hole 1 + Plate hole 2 + 58 more`), and lists them all under the row while it is selected. Keep that?

**Background:** The same limit covers Union, Intersect, Group, Merge, Repeat, a refused step's message and the Repeat panel's list. The Assistant is still told every name. The open list is four lines tall (three on a phone) and scrolls. At 820 px wide the History panel is small enough that, with the list open, the second row of buttons (**Roll back to here**) needs a scroll; before this change the row alone was taller than the panel there.

**Options:**
- **Keep it (Recommended):** no work.
- **A shorter open list on a tablet (two lines):** a small task; the last button would still need a short scroll.
- **Explain more**

**If deferred:** it stays as it is.

**Answer:** question

#### Q314 · Keep orbiting about a point below the part after Show on part (ui-217)?

**Question:** Assumed that on a phone or tablet, after **Show on part**, orbiting may turn about a point a little below the part's centre, not the centre itself. Keep that?

**Background:** The Assistant sheet covers the foot of the view, so the camera now aims below the part to lift it above the sheet. The aim point is also what orbit turns about, so the part swings a little as you orbit until you press the home button. Seen in emulated Chromium, Firefox and WebKit; not felt on a real phone. Laptop is unchanged.

**Options:**
- **Keep it (Recommended):** no work. The whole part and its marker are above the sheet.
- **Keep orbit on the part's centre and shift the picture instead:** a medium task, because the pointer picking and the overlays would have to follow the shift.
- **Explain more**

**If deferred:** it stays as it is.

**Answer:** question

#### Q313 · Keep the navigation popup over the Analyse panel's foot on a phone (ui-215)?

**Question:** Assumed that on a phone, while an Analyse panel is open, the navigation popup should open at the bottom of the screen, on top of the panel, not just above its button. The button itself sits just above the panel. Keep that?

**Background:** Opening upward, the popup (about 330 x 206 px) covered the marker that **Show on part** draws. At the bottom it covers the panel's buttons until you close it, and the 3D view stays clear. Tried in Chromium, Firefox and WebKit at phone size, not on a real phone.

**Options:**
- **Keep it over the panel's foot (Recommended):** no work.
- **Open it above the button as everywhere else:** a small change; it then covers the marker while open.
- **Explain more**

**If deferred:** it stays over the panel's foot.

**Answer:** question

#### Q312 · Wait up to about 1¼ minutes on a small block for editable pockets (ai-086)?

**Question:** Assumed that **Lighten** should always look for editable pockets before it shows a result, which now takes about 25 seconds to 1¼ minutes on a small block (5 minutes at worst). The block took 23 to 36 seconds before. Keep that?

**Background:** The mesh is worked out first, then the app looks for straight pockets and stress-checks them against it. `perf-013` made the checks faster and `perf-014` the mesh stage: a small block held at its back takes about 23 to 24 s, a longer block about 71 s, a slab loaded at its edge about 2 minutes. A block held at one end (222 N, ten pockets) takes about 74 to 78 s, against 177 s before `perf-013`. Pockets now land in 8 of 10 test cases (not a sample of real use; the block held at one end changed with `core-167`, not with the speed-up); the other two get the mesh. One laptop, Chromium; no phone was timed.

**Since `core-156` (2026-12-26):** a bracket is also tried with cuts along two axes, and waits longer. Whole run on one
laptop, mostly one run each: the docs bracket as it sits 78 s in Chrome, 145 s in Firefox, about 77 s in WebKit; other
bracket-like parts 63 to 185 s. One that was answered with a mesh in 14 s now takes 142 s (so 45 to 165 s longer than
before). **Use the mesh now** still ends the search. Blocks and slabs wait no longer.

**Options:**
- **Yes for now, always look (Recommended):** no work now. `ui-216` adds a "Use the mesh now" button.
- **Show the mesh at once and look for pockets only when asked:** a new button and a small-to-medium task.
- **Explain more**

**If deferred:** it always looks.

**Answer:** question

#### Q311 · Chase the last small gaps in overlapping-part exports (core-163)?

**Question:** Is it worth chasing the remaining gaps in exports of overlapping parts, or should they stay parked until a real model hits one?

**Background:** 2 of 12,500 random groups still write a small gap, and the printability check reports both. Each fresh seed so far has tended to turn up a new cause. The two cases are filed as `core-165`, parked so the runner does not pick it up.

**Options:**
- **Leave them parked until a real model hits one (Recommended):** no work.
- **Release the finding and fix both:** `core-165` joins the runner's queue.
- **Explain more**

**If deferred:** they stay parked.

**Answer:** question

#### Q308 · Let the later part keep the space where two colours overlap (io-066)?

**Question:** Assumed that in a 3MF, where two parts of different colours overlap, the part listed **lower** under the group keeps the shared space and it is cut out of the other. Keep that?

**Background:** No space can be printed twice. Lettering or an inlay added after its base then cuts into the base. A cylinder sunk 20 mm into a cube stayed whole and the cube was hollowed to fit.

**Options:**
- **The later part keeps it (Recommended):** no work.
- **The earlier part keeps it:** a small change.
- **Explain more**

**If deferred:** nothing changes.

**Answer:** question

#### Q309 · Write a part with no colour as one fixed grey in a 3MF (io-066)?

**Question:** Assumed that a part you never coloured is written as grey `#B0B0B0`, whatever theme the app is in. Keep that?

**Background:** The 3D view paints such a part in the theme's colour, which differs between light and dark. A fixed grey makes the same model give the same file.

**Options:**
- **Fixed grey (Recommended):** no work.
- **A different fixed colour:** say which in Other; a small change.
- **Explain more**

**If deferred:** grey.

**Answer:** question

#### Q310 · Leave opacity out of a 3MF (io-066)?

**Question:** Assumed that a see-through part is written solid: the 3MF carries its colour and no opacity. Keep that?

**Background:** See-through is a way of looking inside a model on screen. In a print it is a choice of filament.

**Options:**
- **Write every colour solid (Recommended):** no work.
- **Write the opacity too:** a small change; a slicer may ignore it or show the part see-through.
- **Explain more**

**If deferred:** solid.

**Answer:** question

#### Q306 · Keep the Analyse panel folding at every width while it marks the part (ui-213)?

**Question:** Assumed that **Show on part** should fold the Analyse panel to its title and buttons on tablet and laptop as well as on a phone, so it never covers the marker. Keep that?

**Background:** Before, the panel drew over the ring on a tablet and laptop (the Strength check picture in the docs had it hidden). Now the figures go until you tap **See the figures**; **Hide marker** and **Done** stay on the folded panel, and the camera does not move. The other way was to keep the figures and frame the part into the rest of the view, which needs new camera math and leaves a small space on a tablet.

**Options:**
- **Keep the fold (Recommended):** no work.
- **Fold on a phone only, frame the part beside the panel elsewhere:** an M-size task; figures and marker are seen together.

**If deferred:** nothing changes.

**Answer:** question

#### Q304 · Change the original in place when a lightened part is editable (core-152)?

**Question:** When the lightened part comes back as editable pockets (`ai-086`, not built yet), should it change your part in place, or land as a second body beside a hidden original, as the mesh does today?

**Background:** The research (`core-152`) re-expresses the lighter part as one sketch of pockets and one Subtract on your own part. In place, the part keeps its history and one Undo takes the whole change back. Today's mesh is a new body and the original is hidden. A mesh fallback would still land that way.

**Options:**
- **In place, as a Subtract in its history (Recommended):** nothing extra to tidy; to see the solid original again, Undo or suppress the Subtract.
- **A second body beside a hidden original:** both stay in the project, matching the mesh, but the new one carries a copy of the history.
- **Explain more**

**If deferred:** in place.

**Answer:** question

#### Q305 · Accept editable pockets only within 10 % of the mesh's peak stress (core-152)?

**Question:** Should `lighten_part` land editable pockets only when their peak stress, 5 mm clear of the held and loaded faces, is within 10 % of the mesh's at equal mass, and otherwise land the mesh and say why?

**Background:** In the research (`core-152`) the pockets beat the mesh on a block in five of seven runs. Printing as it sits failed (26 % and 155 % over) and the L-shaped bracket came out 7 to 11 % over, depending on the lattice, so this rule decides what you get for such parts. It was tried on two shapes and one plastic, and nothing was timed in a browser.

**Options:**
- **10 %, otherwise the mesh with the reason (Recommended):** you always get a result, and it says whether it is editable.
- **Another percentage** (type it in Other): higher lands more editable parts that are weaker than the mesh.
- **Refuse instead of landing a mesh:** you only ever get editable results, and some parts get none.
- **Explain more**

**If deferred:** 10 %, with the mesh as the fallback.

**Answer:** question

#### Q302 · Keep Vibration's factored stiffness limit at 512 MiB (perf-011)?

**Question:** Assumed the analysis worker may hold up to 512 MiB for the factored stiffness that makes **Vibration** fast. Keep that limit?

**Background:** The factor now keeps each shared row list once (`perf-012`). The docs' L-shaped bracket uses 199 MiB (was 293) and answers in 10 to 21 s in the three browser engines on the Mac. A thin-walled 60 x 40 x 30 mm box open at both ends uses 398 MiB (was 585, over the limit) and answers in 23 to 44 s. No phone or tablet was measured, and a browser tab there may be closed for using that much memory. If the memory cannot be allocated, the solve falls back to the slow method; a tab the system kills cannot. Storing the factor in 32-bit would about halve it again (tried: 204 and 102 MiB) for about 10 to 75 % more time.

**Options:**
- **Keep 512 MiB (Recommended):** no work. If a phone tab dies during Vibration, that becomes a finding.
- **Lower it to 256 MiB:** a one-number change; safer on a phone. The bracket still fits, but the thin box open at both ends takes the slow path again and runs out of time.
- **Explain more**

**If deferred:** 512 MiB stays.

**Answer:** question

#### Q273 · Hide Section while sketching, and leave the design reference pictures as they are (ui-203)?

**Question:** Assumed two things the finding left open: the Section button goes with the navigation controls' mode row while the sketch editor is open (hidden, as it already was on a phone, instead of shown disabled as it was at laptop width), and `design/app-sections/` (labelled reference pictures, pictured A14/P11 for Section) was not regenerated, only its capture script was edited.

**Background:** The mode row is hidden while sketching because a drag draws then, so the button went with it. Shift+S still does nothing while sketching. Regenerating `design/app-sections/` rewrites most of its roughly 200 pictures and renumbers every region after Section, so it is left for a deliberate pass: run `npx vite --port 5391 --strictPort --host 127.0.0.1`, then `node design/app-sections/capture.mjs "$PWD" design/app-sections`, and delete the old A14 and P11 files.

**Options:**
- **Keep both (Recommended):** nothing to do now; the pictures are regenerated next time the set is refreshed.
- **Show the button disabled while sketching:** a small follow-up that keeps the row's Section button visible with a reason.
- **Regenerate the design pictures now:** a small follow-up task.
- **Explain more**

#### Q272 · Keep the launchers for every pane under the labelled row, and the unused icons tier (ui-204)?

**Question:** Assumed three things the finding left open: any pane under the labelled row's 772 px (the tablet at 820 px, and a laptop window with the chat panel open) shows the four launchers, because the icon row needs 938 px to sit on one line; the icons tier stays in the code though no width reaches it now; and an open group list on a phone sits above the bottom sheets. Keep them?

**Background:** Measured in Chromium and Firefox, the 15 icon buttons are 716 px on one line, so the smallest pane that holds them is 938 px (`OPS_ICONS_MIN_PANE_PX`). The labelled row already takes every pane from 772 px on two lines, so no width is left for icons: panes under 772 go straight to the launchers. At 390 px the toolbar is now about 175 x 60 px (181 x 78 with the operand line), where it was 216 x 190. Without the lift, the Combine list ended under the Inspector sheet and hid "Hinge between".

**Options:**
- **Keep them (Recommended):** no work.
- **Delete the unused icons tier:** a small follow-up that removes its markup, rules and tests.
- **Let a laptop with the chat open keep the labelled row on two lines a little lower than 772 px:** a one-number follow-up; the launchers then start at a narrower pane.
- **Explain more**

#### Q271 · Keep the navigation popup's two small departures from the task file (ui-202)?

**Question:** Assumed two things the finding did not spell out: the new tier is a separate `navTier` field (the gizmo's `chromeTier` stays as it was), and an open popup on a phone may sit over the Operations toolbar while it is open, because it is a transient overlay that closes on any outside press. Keep both?

**Background:** With a tall sheet open on a 390 px phone the icon is lifted high, and its 253 x 206 px popup then covers part of the toolbar until it is closed (`docs/screenshots/nav-chrome-open-phone.png`). Only the closed icon is kept clear of the toolbar (`phone-toolbar-chrome-fit.e2e.js`). Folding the cluster at laptop width now also adds a **⌃** button inside the popup to bring the pad back inline.

**Options:**
- **Keep them (Recommended):** nothing to do.
- **Keep the toolbar clear of the open popup too:** a small follow-up that places the popup beside the icon or shortens it when the toolbar is above it.
- **Explain more**

#### Q270 · Keep the two `formatMm` helpers with their own rounding (core-134)?

**Question:** Assumed the curve description (`curves.js`) and the resolution hint (`tessellation.js`) keep their private `formatMm` instead of the shared `trimMm`. Keep them?

**Background:** The finding said all six helpers differ by decimal count only. These two do not: the curve one breaks ties the other way (`-0.125 mm` reads `-0.12`, the shared one `-0.13`), and the hint keeps a zero (`1.0`, `0.00`) where the shared one writes `1` and `0`. Merging them would change text the app shows.

**Options:**
- **Keep them (Recommended):** no work, nothing on screen changes.
- **Merge them too:** a small follow-up; some curve descriptions and resolution hints change by a hundredth or a zero.
- **Explain more**

#### Q269 · Keep the 100 MB limit on a file opened from outside the app (io-057)?

**Question:** Assumed a file sent to WarpCad from elsewhere ("Open in WarpCad", a share sheet) is refused above 100 MB with *That file is larger than 100 MB*. Keep it?

**Background:** The task asked for "the same size cap Open uses", but Open has none, so a number had to be chosen. The file is read whole into the app. Projects with several imported meshes can reach tens of megabytes. Open… and Browse… are unchanged.

**Options:**
- **Keep 100 MB (Recommended):** no work.
- **Another number:** a one-line follow-up.
- **No limit:** remove the check; a huge file can stall the app.
- **Explain more**

#### Q268 · Keep e2e tracing off (testing-071)?

**Question:** Assumed Playwright's trace recording stays off, so a red e2e run keeps each failed test's error text and pictures but no trace to replay. Keep it off?

**Background:** The task asked for the first run's traces, but none are recorded: the config sets no `trace` option. Recording costs time on every test, and the failures this helps with are the ones that appear under load.

**Options:**
- **Keep it off (Recommended):** no work, runs stay as fast as now. A trace is one flag away (`-- --trace=retain-on-failure`).
- **Record and keep on failure:** a one-line config follow-up; every test is traced and the traces of passing ones deleted.
- **Explain more**

#### Q266 · Keep "Back to my project" on a link opened inside the app (ui-191)?

**Question:** Assumed a link opened with **File ▾ → Open link…** shows **Back to my project** under its name, which the finding did not ask for. Keep it?

**Background:** Before this, the only ways out of the Shared view were to copy the project or reload the page, and the native apps have neither an address bar nor a reload. A link tapped in a browser is unchanged.

**Options:**
- **Keep it (Recommended):** no work.
- **Remove it:** looking at a link in an app ends with a copy of it, or closing the app.
- **Explain more**

#### Q267 · Keep "Open link…" greyed out while a sketch is open (ui-191)?

**Question:** Assumed **File ▾ → Open link…** is dimmed with *Finish or cancel the sketch first* while a sketch is open, because opening a link threw the unfinished sketch away. Keep it?

**Background:** Found while driving: the Shared view unmounts the editor, and **Back to my project** could not bring the drawing back.

**Options:**
- **Keep it (Recommended):** no work, nothing can be lost.
- **Keep the sketch through the visit instead:** a follow-up that holds the draft while the Shared view shows.
- **Explain more**

#### Q265 · Keep counting every page load as a new visitor (build-046)?

**Question:** Assumed the page view sends a random visitor number made new on each load and stored nowhere, so Google Analytics counts page loads, not people: a returning visitor is counted again. Keep that?

**Background:** `build-046` replaced Google's script with one request from the app, which sets no cookie. Telling a returning visitor apart needs a number kept in the browser. The privacy page now says two visits cannot be linked.

**Options:**
- **Keep it (Recommended):** no work, nothing stored.
- **Keep a random number in this browser's storage:** reports can count returning visitors; an XS task, with the privacy page changed to say so.

**If deferred:** it stays as shipped.

**Answer:** question

---

#### Q264 · Keep the header buttons at the header's size in every style?

**Question:** Assumed each style paints the header buttons (border, fill, shadow, typeface) but does not set their padding or spacing, which stay the header's so the row fits a phone. Keep that?

**Background:** `testing-072` moved History, Share, File, Help, Assistant and the AI menu onto the shared button, so every style now reaches them. A style's own side padding (20 to 24 px) would push the header past a 390 px screen. For the same reason Blueprint's corner strokes cross by 5 px there instead of 7, and Pixel leaves 2 px between buttons. To see it: File ▾ → Appearance…, then tap each style and look at the top row, on a phone and on a laptop.

**Options:**
- **Keep it (Recommended):** no work.
- **Change one style's header look:** say which and what in Other. An XS or S task.

**If deferred:** it stays as shipped.

**Answer:** question

---

#### Q263 · Keep the two-tone Kids focus ring (testing-073)?

**Question:** Assumed the Kids focus ring is now an ink outline with the yellow as a halo around it, and Glass's blue ring is stronger (alpha 0.55 to 0.8). Keep that?

**Background:** Yellow on Kids' cream and white was 1.3 to 1, under the 3 to 1 a focus indicator needs; ink passes and the halo keeps the style's colour. To see it: File ▾ → Appearance… → Kids, then Tab through the Inspector.

**Options:**
- **Keep it (Recommended):** no work.
- **Ink only, no halo:** an XS follow-up.
- **Explain more**

**Answer:** question

---

#### Q261 · Keep how a project with too many segments opens (core-128)?

**Question:** Assumed a project asking for more than 256 segments (or fewer than 4) opens with that step, and the steps built on it, marked **broken**, and everything else built. It does not refuse the whole file. Keep that?

**Background:** `core-128` closes a hole where a tiny received file could run the tab out of memory. Other unbuildable steps still refuse the whole load. The floor of 4 also refuses a 3-segment circle and a 1 to 3 slice fillet, which built before; nothing in the app writes either.

**Options:**
- **Keep it (Recommended):** no work.
- **Refuse the whole file instead:** an S-size follow-up.
- **Explain more**

#### Q226 · Is it right that Stop sharing will not delete a gist whose project it cannot read or match (io-056)?

**Question:** Assumed **Stop sharing** (and **Delete snippet**) first reads the remote copy and deletes nothing when it holds a different project, or none that WarpCad can read. You then delete it on github.com or gitlab.com. Keep that?

**Background:** `io-056` closes a hole where a received file could make WarpCad overwrite or delete one of your own gists. You decided "ask once"; the refusal on delete for an unreadable copy is the stricter reading of "compare before every delete", because a delete cannot be recovered. The written-ids list also stays after **Disconnect** (ids only, no token).

**Options:**
- **Keep it (Recommended):** no work.
- **Ask instead of refusing for an unreadable copy:** an S-size follow-up.
- **Explain more**

**Answer:** question

---

#### Q225 · Should Undo merge also take back the gist and snippet link a merge brought in (core-126)?

**Question:** Assumed: when you merge a copy that carries "this project is published as that gist (or GitLab snippet)", **Undo merge** and **Undo AI turn** leave that link in place and put back everything else. Keep that?

**Background:** The link records a fact outside the app (the gist or snippet exists on GitHub or GitLab), which an undo cannot take back. Taking it back would make the project forget a gist that still exists, so the next save could publish a duplicate. `core-126` wrote the answer into one column of the settings table (`undoneByMergeUndo: false` for the gist and snippet), so changing it later is one value.

**Options:**
- **Keep it (Recommended):** no work; the link stays.
- **Undo them too:** one value per row in `src/core/documentSettings.js`.
- **Explain more**

**Answer:** question

#### Q224 · Should the other near-copy pairs (Save-as dialogs, messages, Share groups) also be merged (ui-187)?

**Question:** Assumed `ui-187` stops at the token dialog and the credential store, and leaves `SaveAsGistDialog`/`SaveAsSnippetDialog`, `gistMessages`/`snippetMessages` and the two Share groups as separate near-copies. Keep that, or file a follow-up that merges them too?

**Background:** The finding's fix named only the connect dialog and the credential store (the part that holds a secret, so a credential fix is now made once). The Save-as dialogs hold no token; the messages differ in wording per service on purpose; `io-045` decided the Share groups stay separate because gists have revisions and snippets do not. Merging them is a bigger, lower-value change with more risk to wording and layout.

**Options:**
- **Keep it (Recommended):** no work.
- **Merge the Save-as dialogs next:** a follow-up task, the same provider-description approach; the Share groups and messages stay apart.
- **Explain more**

#### Q222 · Is "this device's Keychain" the right wording on an iPhone or iPad (ui-188)?

**Question:** Assumed the secret-pasting screens say *in this device's Keychain* in the iOS app (an iPhone and an iPad read the same, because the shell only reports `ios`) and *in this Mac's Keychain* in the Mac app, *in this app* in the Android and Windows apps, and *in this browser* on the web. Keep it?

**Background:** `ui-188` found the sheets saying "stored only in this browser" in the native app, and the key store naming an iPhone on an iPad. The shell's `shell_info` gives only `ios`, `macos`, `android` or `windows`, so naming the exact device would need a new device-class field in `warpcad-native`. The gist and snippet tokens stay in web storage, so they say *in this app* there. Documented in `docs/privacy.md`.

**Options:**
- **Keep it (Recommended):** no work.
- **Name the device (iPhone or iPad):** a follow-up task that adds a device class to the shell's `shell_info` and reads it here.
- **Explain more**

#### Q218 · Is the fake in-page agent enough for the opacity end-to-end test (ai-073)?

**Question:** Assumed the end-to-end test for "an opacity-only change keeps following the theme" drives the app through the in-page WebMCP stand-in, not the dev-only live bridge that the finding's Testing section names. Is that enough, or should it also run through the live bridge (`npm run test:e2e:dev`)?

**Background:** Both reach the same `set_color` tool and the same document call, so the record and the drawing are identical; the live bridge only adds the HTTP hop, which `ai-058` already tests. The dev-only run is reported but never blocks a push (Q212).

**Options:**
- **Enough as it is (Recommended):** no work.
- **Add a live-bridge copy:** a follow-up task; it can only run where the dev server on port 5183 is free.
- **Explain more**

#### Q221 · Should BaseButton get an accent-outline variant, so Edit sketch and the curve sheet's actions can move onto it (ui-186)?

**Question:** Assumed that two hand-drawn buttons stay as they are for now: "Edit sketch" in the Inspector and the three Place / Cancel / Preview actions in the sketch Curve sheet. Both are an accent-coloured outline on a plain fill, a look `BaseButton` has no variant for (its choices are default, primary, danger, quiet and link), so moving them would change how they look. They are the only two left in the style guard's new button rule (`raw-button`) that are real text buttons. Add the variant and move them?

**Background:** In any of the six styles these two keep the stock button shape next to restyled neighbours, which is the problem `ui-186` fixed for the dialogs. The variant is a few lines in `BaseButton.vue` (a transparent fill, the accent for text and border). Their allow-list entries (`src/styles/guard-allowlist.json`) and reasons (`BUTTON_WHY` in `src/styles/guardScan.js`) are deleted when they move.

**Options:**
- **Add an `accent` variant and move them (Recommended):** a small follow-up task; the guard then has two fewer entries.
- **Keep them hand-drawn:** the entries and reasons stay.
- **Explain more**

#### Q220 · Lift the text-3 and danger pairs that miss AA but no component is confirmed to use (testing-067)?

**Question:** Assumed that only pairs a component is confirmed to use change colour. Four pairs still miss 4.5:1 and are held at a floor so they cannot get worse: Pixel `--text-3` on `--surface-2` (3.13), Pixel `--danger` on `--surface-2` (3.10), Light `--text-3` on `--surface-0` (4.01), plus any `--text-3` hint that sits straight on the viewport ground in Light. Should they be lifted to 4.5:1 too, which would darken Light's hint text a little further and lighten Pixel's?

**Background:** `--text-3` is used in 59 files, and the ground behind a hint is usually an ancestor's, so a static check cannot say which pairs occur on screen. The change is one token each in `base.css` and `pixel.css`, and the floors sit in `TRACKED` in `src/styles/themeContrast.spec.js`.

**Options:**
- **Keep as is (Recommended):** hints keep their current look; the spec stops them getting worse.
- **Lift them to 4.5:1:** raise the tokens and delete the entries from `TRACKED`.
- **Explain more**

#### Q223 · Should dropdowns draw their own chevron so a style's corner radius reaches them on iPhone and iPad (ui-185)?

**Question:** Assumed that dropdowns keep the system's own look on WebKit (every iPhone and iPad). `SelectInput` now carries the chosen style's border, background, text and tap size on all three engines, but WebKit draws a native select with its own 5 px corner and ignores `border-radius`, so in Kids (16 px corners) a dropdown has a squarer corner than the text fields beside it. Keep it?

**Background:** The old Key sheet worked around this by turning the native chrome off and drawing a chevron from two gradients, but every style's `background:` shorthand would wipe that chevron, and the iOS wheel picker (which the Split sheet's grouped joint list relies on) is kept either way. Drawing it needs a wrapper element around the `<select>`, which changes how a caller's `class` and `flex` reach it. Checked by `e2e/appearance.e2e.js`: the border and sizes follow the style on WebKit, the corner is compared on Chromium and Firefox only.

**Options:**
- **Keep the system dropdown (Recommended):** no work; only a radius-heavy style (Kids) shows the difference.
- **Draw our own chevron:** a follow-up task: a wrapper in `SelectInput`, `appearance: none`, and a chevron each style can colour.
- **Explain more**

#### Q219 · Should Pixel panels really have no blur behind them (testing-066)?

**Question:** Assumed that the Pixel style has no backdrop blur, because its own design says "no blur" and the task asked for it: the 21 panel blurs (toolbars, sheets, the Library's popouts) now use `--blur-panel`, which is `none` in Pixel and still 6 px or 8 px in the other five styles. Before, Pixel panels were blurred like the rest. Keep it?

**Background:** Pixel panels are filled (`--surface-glass` over a checker ground), so the visible change is that the checkered ground no longer smears behind a toolbar. Reverting is one line each in `src/styles/skins/pixel.css`.

**Options:**
- **Keep it (Recommended):** no work.
- **Blur Pixel panels like the others:** delete the two `--blur-panel` lines in `pixel.css`.
- **Explain more**

#### Q217 · Should Group keep a see-through look on a body with no colour (ai-073)?

**Question:** Assumed that when a see-through body (an opacity with no colour of its own, and parts with no recipe colour) is merged into a group, the group is drawn opaque, because a group's recipe colour must carry a colour. Keep it?

**Background:** A part with a recipe colour (a Pi, a bolt) bakes that colour at the override's opacity, and a part with a user colour bakes that colour, so only the plain theme-coloured body loses its opacity. The alternative is one extra `style.recolor` record per part after Group, which `core-076` rejected because each adds a History row.

**Options:**
- **Keep it (Recommended):** no work; set the opacity again after Group.
- **Write the extra records after Group:** a follow-up task; one History row per part.
- **Explain more**

#### Q216 · Keep the file format version when an opacity can be saved with no colour (ai-073)?

**Question:** Assumed the saved file's format version does not change for the new colour-less opacity record. A build from before this change opens the file, keeps and re-saves the record, and draws that body opaque in the theme colour; only the see-through look is lost. Keep it?

**Background:** A version bump would make every older build refuse the whole file, which is worse than one body losing its see-through look. `io-017` and `data-013` made the same choice. Files saved before this change are untouched, and a colour saved by the old slider stays as saved. Written up in `docs/decisions/document-sync.md`, "Compatibility plan: ai-073".

**Options:**
- **Keep it, no version change (Recommended):** no work.
- **Bump the version:** a follow-up task; older builds then refuse any file that carries the record.
- **Explain more**

#### Q215 · Should the shared-project worker send back every record's value (core-123)?

**Question:** Assumed the worker that builds a shared project answers with every record's built geometry (about 100 MB of typed arrays for a 60-sphere-union link, transferred between threads, not copied), so the main thread folds from seeds and runs no kernel work. Keep it?

**Background:** `core-123` builds a link's project in a worker of its own so the tab never freezes. The alternative is to return only the final bodies, which cuts the transfer but leaves the main thread rebuilding every step it needs for History, so a heavy link would freeze it again. Documented in `docs/decisions/kernel-evaluation-worker.md`, "Slice 5".

**Options:**
- **Keep it (Recommended):** no work.
- **Return final bodies only:** a follow-up task; smaller transfer, but the freeze comes back for heavy links.
- **Explain more**

#### Q214 · Should a shared file that uses a part only your own library has still open (core-123)?

**Question:** Assumed a shared project that uses a part only the recipient has in their library, without carrying the part's definition, is now refused ("This link looks incomplete"), where it used to open from the library. Keep it?

**Background:** The build worker has no library of its own, so it folds only with what the file carries. Files WarpCad saves carry their parts, so only a hand-edited or truncated file is affected. Opening from the library is possible by sending the library to the worker, at the cost of coupling it to the editor's state. Documented in `docs/decisions/share-link.md`.

**Options:**
- **Keep it (Recommended):** no work.
- **Send the recipient's library to the worker:** a follow-up task.
- **Explain more**

#### Q213 · Is 20 seconds the right time limit for opening a shared project (core-123)?

**Question:** Assumed a shared link that is still building after 20 seconds stops with "This project took too long to open", with **Cancel** available the whole time. Keep 20 s?

**Background:** The largest honest fixture builds in about 0.2 s in Node and an estimated 1 s on a phone four times slower, so 20 s is about twenty times that. The 60-union attack link builds in about 7 s here and so opens; a longer chain stops. The limit is `SHARED_BUILD_TIME_LIMIT_MS` in `src/core/sharedBuildClient.js`.

**Options:**
- **Keep 20 s (Recommended):** no work.
- **Shorter (10 s) or longer (60 s):** a one-line change; say which in Other.
- **Explain more**

#### Q212 · Should a failing dev-only run block a push (testing-065)?

**Question:** Assumed `npm run test:e2e:dev` (the specs that skip on the production preview, run with `E2E_DEV=1` on the pair the rotation just ran, about 40 s) is recorded and reported by `stamp check` and the pre-push hook but never blocks a push. Keep it?

**Background:** `testing-062` found 27 failing dev-server tests that no gate had run. The standing run now exists and is stored as `e2e-dev`. Blocking would mean every push needs a second run, and the dev server on port 5183 makes it the one run that cannot share a machine with `npm run dev`.

**Options:**
- **Report only (Recommended):** no work; a red line shows in `stamp check` and at push.
- **Block the push:** a small follow-up task that adds `e2e-dev` to `SUITE_COMMANDS` so a stale or failed run refuses the push.
- **Explain more**

#### Q211 · Should Undo AI turn group by request text, or by which MCP client sent it (ai-067)?

**Question:** Assumed groups stay keyed on the request text, as on the web hosts, not on the client: with Claude desktop and Claude Code both connected, writes that alternate between them with different requests make one **Undo AI turn** each (A, B, A is three steps), and the same request text close together shares one. Keep it?

**Background:** `ai-067` let the native host serve several clients. Neither host tells the page which client a call came from (it sees origin `mcp`, the request text and a prompt id), so grouping by client would need a new field through both hosts and the protocol. Documented in `docs/mcp.md`, "Several clients at once".

**Options:**
- **Keep it (Recommended):** no work.
- **Group by client:** a follow-up task that passes the client name through both hosts to the page.
- **Explain more**

#### Q210 · Should a saved project with a one-axis Align and a non-zero offset be migrated (core-117)?

**Question:** Assumed no migration or version flag for `group.align`: its offset now lands on the named axes only, so a saved project that had an Align on one axis with a non-zero offset moves its body back to where the offset says. Keep it?

**Background:** `core-117` fixed `calcCenterWith`, which added a scalar offset to all three axes. Every align step in the repo's fixtures has offset `0`, so no test or doc example changes. The only known affected project is the PiCam Touch one, which worked around the bug with compensating offsets. Those would now over-correct on the other axes. A migration would need a document version field the format does not have for kernel behaviour.

**Options:**
- **Keep it, no migration (Recommended):** no work. Edit the compensating offsets in the PiCam Touch project.
- **Add a per-step legacy flag:** a follow-up task that keeps the old arithmetic for steps saved before this change.
- **Explain more**

#### Q201 · Should Union keep a hairline gap under 0.01 mm between facing faces (core-111)?

**Decided 2026-12-17:** keep the hairline gap; no follow-up task. The owner chose this in `/whats-next`. No reason beyond the recommendation was given.

**Question:** Assumed Union keeps a hairline gap (under 0.01 mm) between facing faces; keep it?

**Background:** `core-111` treats faces that miss flush by under 0.01 mm as flush. Subtract and Intersect cut through or drop the sliver, and Union lays a near-flush step level. Union does not close a gap between two faces that face each other: closing gaps broke the print-in-place hinge, whose captive pin sits 4.3 µm clear of a flush body (`core-097`, `core-102`).

**Options:**
- **Keep the gap (Recommended):** no work.
- **Close it:** a follow-up task that closes the gap without touching a recipe's own clearances.
- **Explain more**

#### Q200 · With every part hidden, should Save to gist still save the project (io-050)?

**Question:** Keep it: **File ▾ → Save to gist** with **Include STL files** remembered and every part hidden or unticked saves the project and README, removes the STLs an earlier save wrote, and names the hidden parts in the note? Assumed yes for now.

**Background:** `io-050` greys out **Save** and **Update gist** in the dialog and the Share sheet with *Tick a part to include*. **Save to gist** opens no dialog, so refusing there would stop the project itself being saved.

**Options:**
- **Keep it (Recommended):** no work.
- **Refuse and open the dialog:** a small follow-up task.
- **Explain more**

#### Q199 · Is the gist STL option's behaviour right (io-048)?

**Question:** Keep what `io-048` assumed: STLs only for bodies not hidden with the eye (since `io-050` a **Parts** list lets you tick a hidden one, and names it when left out), one STL per body, the chosen level applied to agent-staged STLs while the option is ticked, the choice remembered per project on this device only, a gist limit of 10 MB a file and 300 files, and a GitLab snippet limit of 10 files and 50 MB in all? Assumed yes for now.

**Background:** The task file left some choices open. The 50 MB snippet total is a guess about GitLab.com's limit, not read from its documentation, and the snippet publisher has no Save-as-snippet screen yet, so only the code path honours it. Library shapes are named `Cube 1`, so the docs example publishes `cube-1.stl`, not `box.stl`.

**Options:**
- **Keep all of it (Recommended):** no work.
- **Change one:** say which in Other; a small follow-up task changes it.
- **Explain more**

#### Q198 · Do you want a movie of the Section handle being dragged for the docs (ui-175)?

**Question:** Add `docs/media/checking-fit-section.webm`, a short movie of dragging the Section handle? Assumed no for now: the docs page has a still and numbered steps.

**Background:** `ui-175` shipped the still `docs/screenshots/checking-fit-section.png`; the TODO also asked for a movie, encoded through a scoped `moviesDir` (never `docs:gifs`, which rewrites every GIF).

**Options:**
- **No, the still is enough (Recommended):** no work.
- **Yes, make it:** a small follow-up task records and encodes it.
- **Explain more**

#### Q197 · Should app.warpcad.com join Chrome's WebMCP origin trial (ai-064)?

**Question:** Register `https://app.warpcad.com` for the WebMCP origin trial (Chrome 149+), so WebMCP reaches every Chrome visitor without `chrome://flags/#enable-webmcp-testing`? Assumed no for now.

**Background:** The hosted app carries no `Origin-Trial` token, so only flag-enabled testers see WebMCP (`docs/webmcp.md` says so). Registering needs a Google account, the token expires with the trial and needs renewing, and GitHub Pages can't set a header, so it would go in a meta tag added at build time from an env var.

**Options:**
- **No, until another agent besides Gemini in Chrome uses WebMCP tools (Recommended):** the flag path serves testers.
- **Yes, register:** you register on Chrome's WebMCP page; a small follow-up task adds the env-driven meta tag.
- **Explain more**
- **Defer:** it stays as is.

**If deferred:** it stays as is.

**Answer:** question

#### Q196 · Is a one-hour cache lifetime right for the MCP server's lists, and is it fine that `server/discover` names only 2026-07-28 (ai-061)?

**Question:** `npm run mcp` now tells a 2026-07-28 client it may keep the tool, prompt and resource lists, the guide and the skill files for one hour, and must not keep `warpcad://scene` or the op catalogue at all. Assumed that. `server/discover` lists only `2026-07-28`, because that field names the versions a client may put in its request `_meta`; 2025-11-25 is still served to any client that opens with `initialize`. Keep both?

**Background:** The lists change only with a new build of the server, so an hour means a client sees an upgrade within the hour. Real Claude Code still falls back to 2025-11-25 until it speaks the new revision, so scenario 23's browser steps have not been driven over 2026-07-28 with it.

**Options:**
- **Keep both (Recommended):** one hour for fixed text, none for project data; discover as the spec defines it.
- **Shorter lifetime:** say how long; a one-line change to `CACHE_TTL_MS` in `mcp/server.js`.
- **Explain more**
- **Defer:** it stays as is.

**If deferred:** it stays as is.

**Answer:** question

#### Q195 · Should a new turn follow its body, saved as `pivot: 'body'` in the project file (core-118)?

**Question:** Rotations made in the app or by the Assistant now turn about the body's own centre even after an earlier step or a variable moves it. Assumed that is the default, which adds a `pivot: 'body'` field to saved rotate steps. Keep it?

**Background:** Older projects are unchanged. The old centre is still written, so an older WarpCad build opens the file and turns about the point where the body was when it was turned.

**Options:**
- **Keep it as the default (Recommended):** a turned body stays put when you edit earlier steps.
- **Only on request:** stop writing the field; a small follow-up task.
- **Explain more**
- **Defer:** it stays as is.

**If deferred:** it stays as is.

**Answer:** question

#### Q194 · Is one set_condition tool enough, without a condition argument on create and operate (ai-060)?

**Question:** Agents now set conditions with one tool, `set_condition`, after building the steps. Assumed no `when` argument on `create`, `operate` or `apply_records`. Keep it?

**Background:** One tool also conditions steps that already exist, and adds one definition to the agent's tool list instead of a field on three. The cost is one extra call per condition.

**Options:**
- **Keep the one tool (Recommended):** nothing to do.
- **Also add `when` to create and operate:** a small follow-up task.
- **Explain more**
- **Defer:** it stays as is.

**If deferred:** it stays as is.

**Answer:** question

#### Q193 · Should the Connect an agent card reach a user with no API key without a detour (ai-058)?

**Question:** Assumed no: the card sits at the top of the Assistant's chat, which a user with a key (or an enabled lease) lands in. With no key the Assistant opens the key sheet, whose **Live MCP access…** button reaches the sheet with the same steps plus the new **Copy setup command** row. Sending a no-key user straight to the chat on a local copy broke 17 native-app specs that expect the key sheet. Keep it?

**Background:** The finding said the panel opens once on discovery. Doing that for a no-key user means changing which sheet the Assistant button opens when a host is found, which the native specs (`native-mcp`, `native-keychain`) pin to the key sheet. A small task that updates those specs.

**Options:**
- **Keep it: key sheet first, then Live MCP access (Recommended):** no spec churn.
- **Open the chat on a local copy:** a small follow-up task.
- **Explain more**
- **Defer:** it stays as is.

**If deferred:** it stays as is.

**Answer:** question

#### Q192 · Is the Opacity control switched off for a part that is Hidden by default (ui-174)?

**Question:** A part ticked **Hidden by default** is drawn at one fixed faint opacity (`ui-047`). Assumed its Opacity slider and See-through chip are greyed, with a line saying why, because a slider that moves and changes nothing on screen looks broken. Keep it?

**Background:** The alternative is to let a hidden part wear its own opacity when it has one. Then 100 % could not be told from "not set", and the faint look that marks a clearance cutter would be gone as soon as someone set a value. Setting a shown part to 50 %, ticking Hidden by default and unticking it again brings the 50 % back (driven 2026-12-06 on the cutter project).

**Options:**
- **Keep it off for a hidden part (Recommended):** the faint clearance look stays, and nothing looks live that is not.
- **Let a hidden part take its own opacity:** a recipe change in the paint rule, a small task.
- **Explain more**
- **Defer:** it stays off.

**If deferred:** it stays off.

**Answer:** question

#### Q191 · Does an opacity change on a multi-coloured part use a new `keepPartColors` flag (ui-174)?

**Question:** Making a whole Raspberry Pi, a bolt or a group of coloured shapes see-through would paint every piece one colour, because a `style.recolor` record carries one colour beside its alpha. Assumed the record gets an optional `keepPartColors: true`, so each piece keeps its own colour at that opacity. It stays one record, one Undo step, and Reset clears it. Keep it?

**Background:** An older build opening such a file ignores the flag and paints the pieces in the stored colour at that opacity; nothing else breaks, but a saved **part** (My parts) carrying the record is refused by an older build's checker. The alternative is one record per piece, which writes dozens of History rows and leaves Reset on the whole body with nothing to clear.

**Options:**
- **Keep the flag (Recommended):** the case you wanted to see through keeps its colours.
- **Refuse whole-body opacity on a multi-coloured part:** the owner's case from `picam-touch` may be exactly that.
- **Explain more**
- **Defer:** the flag stays.

**If deferred:** the flag stays.

**Answer:** question

#### Q190 · Does the Objects list mark only the rows you made see-through (ui-174)?

**Question:** The task said a row's swatch is drawn over a checkerboard below 100 %, but the Objects list has no swatch today. Assumed a small colour swatch over a checkerboard appears only on a row (or part row) whose own opacity you set below 100 %, with its percentage as a tooltip. Keep it?

**Background:** A swatch on every row would crowd a 220 px column and say nothing for most rows. Rows whose opacity comes from a ready-made part's own colour (a Pi's PCB at 75 %) are not marked.

**Options:**
- **Only on rows you set (Recommended):** it answers "which of these did I make see-through?".
- **A swatch on every row:** shows every colour, costs width.
- **Explain more**
- **Defer:** it stays as it is.

**If deferred:** it stays as it is.

**Answer:** question

#### Q189 · Layout of the Opacity row checked by geometry, not by a baseline picture per project (ui-174)?

**Question:** The task asked for a snapshot of the new row at each viewport. A new baseline fails every rotating pair that has not recorded it, so `e2e/color-opacity.e2e.js` asserts tap size, full width and no sideways scroll instead, and the docs still shows the row on the laptop. Assumed that is enough. Keep it?

**Background:** Every Inspector picture in `docs/screenshots/` was refreshed (35 pictures, light and dark) because the row is in all of them. One e2e baseline moved too: `number-entry-inspector` on firefox-phone was re-recorded; chromium-laptop still matched. The seven other projects' copies may need the same (see M32).

**Options:**
- **Geometry only (Recommended):** no new per-project files to keep current.
- **Add a snapshot per project:** nine new files, refreshed whenever the Inspector changes.
- **Explain more**
- **Defer:** it stays as it is.

**If deferred:** it stays as it is.

**Answer:** question

#### Q188 · Keep History and Assistant as icons only between 641 and 819 px (ui-169)?

**Question:** In a window 641 to 819 px wide (an iPad in Split View) the header now shows **History** and **Assistant** as icons only, with the version under the title. Keep it?

**Background:** With the words, the header was about 131 px short at 641 px and 52 px short at 720 px: History spilled out of its button and the Assistant button covered the end of the save status. Hiding History's word alone freed nothing, because the button had already been squeezed to its minimum. Both words are back from 820 px, and screen readers still hear both. Below 1100 px the **Assistant working** chip is now a dot as well, because its words covered the save status up to about 950 px.

**Options:**
- **Keep it (Recommended):** every control keeps a 44 px target and the saved time reads in full.
- **Keep the word Assistant instead:** another control has to leave the row at these widths (Help or Share, reached through **File ▾**). An S task.
- **Explain more**
- **Defer:** it stays as it is.

**If deferred:** it stays as it is.

**Answer:** question

#### Q187 · Wait for Playwright 1.66.0, or pin its nightly now (testing-059)?

**Decided 2026-12-17:** wait for the stable 1.66.0 release; no nightly pin. No reason beyond the recommendation was given.

**Question:** Playwright stays at 1.64.1, because 1.65 makes every Firefox file pick in the tests look cancelled. The fix is only in prerelease builds. Assumed waiting for the stable 1.66.0 rather than pinning a nightly. Keep it?

**Background:** WarpCad itself is not affected (desktop Firefox 158 opens a project correctly). The 1.66.0 nightly of 2026-12-05 cleared the failures: on the Firefox projects 2093 passed, 455 skipped, 10 failed, all picture comparisons. A nightly would mean re-recording snapshots now and again at 1.66.0.

**Options:**
- **Wait for 1.66.0 (Recommended): one re-recording, on a released browser build.**
- **Pin the nightly now: newer browser builds sooner; the runner takes it as `testing-059`.**
- **Explain more**
- **Defer:** it stays on 1.64.1.

**If deferred:** it stays on 1.64.1.

**Answer:** question

#### Q186 · Should the GitLab group get an Also include list (io-045)?

**Question:** The Share sheet's GitHub group lists files an agent staged, each with a tick box. The GitLab group has no list, so every staged file is saved to the snippet. Assumed that is enough. Keep it?

**Background:** At most 5 files can be staged. The docs say the GitLab group saves them all.

**Options:**
- **Keep it without a list (Recommended): fewer controls in a second provider.**
- **Add the same Also include list to the GitLab group.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built.

**Answer:** question

#### Q185 · Show GitHub and GitLab as separate rows, with Share one row lower (io-045)?

**Question:** File ▾ now has Save as snippet… under Save as gist…, a second Connect row under Short links, and the Share sheet has a GitLab group under the GitHub one. Share… moved from the 4th row of File ▾ to the 5th. Assumed separate rows rather than one entry with a provider choice. Keep it?

**Background:** The task allowed one grouped entry only if both would not fit at 390 px without sideways scrolling. They fit (checked on all three engines at phone width).

**Options:**
- **Keep separate rows (Recommended): each is one tap, and the gist rows are unchanged.**
- **Group them: one row, then choose GitHub or GitLab in a dialog.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built.

**Answer:** question

#### Q184 · Read snippet links only anonymously (io-045)?

**Question:** A #/snippet/ link is read without any token, even when GitLab is connected in that browser, so a private snippet link shows "This shared project can't be found", also to its owner. Assumed that is right, since private snippets are given no link. Keep it?

**Background:** Reading with the token would let the owner open a private snippet by a hand-typed link, but it would send the token because of a link someone else may have sent.

**Options:**
- **Keep anonymous reads (Recommended): a link never causes the token to be sent.**
- **When the link is the open project's own snippet, read it with the token.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built.

**Answer:** question

#### Q183 · Should Share-sheet Save to snippet keep the snippet's title (io-045)?

**Question:** After the first save, Save to snippet keeps the snippet's title even if the Share sheet's Name was changed, so WarpCad cannot rename a snippet. Update gist does rename a gist from that field. Assumed the title is kept. Keep it?

**Background:** Renaming would also move the project file inside the snippet to a new name. The publisher supports it; the sheet does not pass the Name on.

**Options:**
- **Keep the title (Recommended): rename on gitlab.com if wanted.**
- **Pass the Name on, so Save to snippet renames like Update gist.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built.

**Answer:** question

#### Q182 · Store an unknown GitLab account name as no owner (io-045)?

**Question:** A token that may not read its account name saves the project with no owner name. Any later connection that also has no name is then treated as the same owner. Assumed that is acceptable. Keep it?

**Background:** Such an account opening someone else's project file sees Save to snippet; GitLab refuses the write, so nothing of theirs changes, but the message says the snippet can't be found. Not tried against real GitLab (K8).

**Options:**
- **Keep it (Recommended) until K8 shows what a real token can read.**
- **Ask for User: Read in the connect step so every save records an owner.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built.

**Answer:** question

#### Q181 · Fix snippet visibility at the first save (io-045)?

**Question:** Private or Public is chosen at the first save and WarpCad never changes it, although GitLab can. To share a private one a person deletes it and saves a new public one. Assumed fixed, as for gists. Keep it?

**Background:** Changing it later would need a new control and a confirm, since making a snippet public lists it for anyone.

**Options:**
- **Keep it fixed (Recommended): nothing becomes public without a new save.**
- **Add Make public, with a confirm.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built.

**Answer:** question

#### Q180 · Never delete files from a snippet (io-045)?

**Question:** A file that was staged earlier and no longer is stays in the snippet. Only a renamed project file is removed (not reachable from the screens today). Assumed WarpCad should never delete other files. Keep it?

**Background:** A gist's README lets WarpCad tell its own files from a person's; a snippet has no such record. GitLab allows 10 files, and past that a save is refused (io-046).

**Options:**
- **Keep never deleting (Recommended): no file a person added can be lost.**
- **Record the written file names in the project, and delete the ones no longer staged.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built.

**Answer:** question

#### Q179 · A snippet with no README, titled with the project name (io-045)?

**Question:** A gist gets a README with the description, an Open in WarpCad link and the variables. A snippet gets only the project file and staged files, titled with the project's name, with no description. Assumed that is enough. Keep it?

**Background:** GitLab serves raw snippet files without the browser permission header, so the README's link could not work the same way, and a README would count toward the 10-file limit.

**Options:**
- **Keep no README (Recommended).**
- **Write the project description into the snippet description.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built.

**Answer:** question

#### Q178 · When another device changed the snippet, hand it back or raise an error (io-044)?

**Question:** If a GitLab snippet changed since this device last saw it, `updateSnippet` writes nothing and returns `{ stale: true, current }` so the screen (`io-045`) can merge and retry. Assumed: a returned result, not a thrown error. Keep it?

**Background:** A change by another device is an expected outcome with data the caller needs, not a failure. Nothing on screen uses it yet.

**Options:**
- **Keep the returned result (Recommended): `io-045` merges from it.**
- **Throw a `conflict` error carrying the current read.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built (`io-045` merges from the returned result).

**Answer:** question

#### Q177 · Accept a GitLab token that may not read your account name (io-044)?

**Question:** A fine-grained GitLab token with only the Snippet permission is expected to be refused when the app asks whose it is, and when it asks for its expiry. Assumed: accept it anyway, with no username and no expiry date shown. Keep that?

**Background:** GitLab's permission table puts these behind **User: Read** and **Personal Access Token: Read**. Not yet tried with a real token (K8).

**Options:**
- **Keep accepting it (Recommended): one permission is enough to connect.**
- **Require User: Read, so the app can always show whose account it is.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built (the app shows the account name only when there is one).

**Answer:** question

#### Q176 · Refuse every legacy GitLab token, whatever its scopes (io-044)?

**Question:** The task said to refuse legacy `api` tokens and accept only fine-grained ones. Assumed: any legacy token is refused, including one with only `read_api` or `read_user`. Keep that?

**Background:** Only a legacy `api` token could write snippets, and it gives full access to the account. The other legacy scopes cannot publish, so refusing them early gives one clear message.

**Options:**
- **Keep refusing every legacy token (Recommended): only fine-grained tokens are accepted.**
- **Refuse only `api`, and let other legacy tokens fail at the permission probe.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built.

**Answer:** question

#### Q175 · May an agent cause one test error in the released app (testing-055)?

**Question:** Sentry holds no error from any release, so nobody knows whether its stack traces show source file names. May an agent open app.warpcad.com, force one harmless error from the app's own code, and read the result? Recommended: yes.

**Background:** Read 2026-12-05: Sentry has the release for v1.30.0 (`f19df027`), the release run logged `Uploaded 16 source maps`, and a 90-day search of the project found no issue and no error event. The upload uses Sentry's older release-files API, which `docs/decisions/error-reporting.md` records as never exercised against a live project when it was written. The test sends one event to your Sentry project and nothing else.

**Options:**
- **Yes, one test event (Recommended): a broken upload is found now, and M13 closes or becomes a finding.**
- **No, wait for a real error: M13 stays until one arrives.**
- **Explain more**
- **Defer:** nothing is sent.

**If deferred:** M13 waits for a real error.

**Answer:** question

#### Q174 · Should Camera Module 3 follow the drawing's depth, or your V1 measurement (core-108)?

**Question:** WarpCad's Camera Module 3 is 12.675 mm from the lens front to the back of the display ribbon. Raspberry Pi's drawing says 11.3. V1 made the sensor block 5.7 mm tall and noted that a sticky pad under the sensor adds to the drawn 3.875. Keep your V1 height?

**Background:** Read 2026-12-05 from `camera-module-3-standard-mechanical-drawing.pdf`. The lens diameter also differed (8.1 against 5.75); `core-108` made it 5.75 on 2026-12-13 and left the heights alone. If you have the camera, measure from the lens front to the back of the display ribbon and type it in Other.

**Options:**
- **Keep the V1 height (Recommended): it looks like a measurement of a real part, and it errs on the roomy side.**
- **Follow the drawing: the model's depth becomes 11.3.**
- **Explain more**
- **Defer:** the V1 height stays.

**If deferred:** nothing more changes: `core-108` changed the lens diameter only. Choosing the drawing files a new finding.

**Answer:** question

#### Q173 · Keep the Pi boards' 3.25 mm mounting holes (testing-055)?

**Question:** The Raspberry Pi boards in WarpCad have 3.25 mm mounting holes. Raspberry Pi draws 2.75 ± 0.05 mm (B+, 3B) and ⌀2.7 (4, 5). V1 set 3.25 on purpose. Keep it?

**Background:** Subtract the hole parts from a case or plate and you get 3.25 mm holes (the size `docs/hardware-library.md` gives), a loose fit for an M2.5 screw. The hole positions (58 x 49 mm, 3.5 mm in) match the drawings. The Pi 5's two fan holes are also 3.25, against a drawn ⌀3.

**Options:**
- **Keep 3.25 (Recommended): existing projects stay as they are, and a screw passes freely.**
- **Use the drawn size: a small task; holes cut from the boards shrink.**
- **Explain more**
- **Defer:** the holes stay 3.25.

**If deferred:** the holes stay 3.25.

**Answer:** question

#### Q172 · Load times are sent with no consent banner (perf-007). Keep it?

**Question:** The hosted app now sends load timings to Sentry with no consent banner, as page views are sent. Assumed yes; keep it?

**Background:** No project data, address or visitor ID is sent. Do Not Track and Global Privacy Control stop it, and `docs/privacy.md` lists every field. It is deployed: loads from v1.29.0 and v1.30.0 have arrived (W7 and W8, 2026-12-03; corrected 2026-12-05).

**Options:**
- **Keep it (Recommended): same rule as page views.**
- **Ask first: add a consent control, and send nothing until it is accepted.**
- **Explain more**
- **Defer:** it stays as built.

**If deferred:** it stays as built.

**Answer:** question

#### Q171 · Keep the much stricter docs-screenshot check (docs-043)?

**Question:** The docs stills check used to allow 1% of the pixels to change, which let about 260 pictures go stale. It now allows 50 pixels, each counted from a smaller colour change. Assumed yes; keep it?

**Background:** Two runs in a row passed on this Mac. Any visible UI change now fails the check until the picture is re-recorded. A macOS or Chromium update that changes how text is drawn would likely fail many stills at once. It happened on 2026-12-05: Playwright's move from Chromium 153 to 156 changed how a `<select>` is drawn, 40 tests failed, and `docs-044` re-recorded the stills after looking at each, keeping the 50-pixel limit.

**Options:**
- **Keep it (Recommended): a new button fails the check, and the picture gets re-recorded with the change.**
- **Loosen it: fewer re-recordings, and small changes such as a dark disabled button can go unseen again.**
- **Explain more**
- **Defer:** it stays strict.

**If deferred:** it stays strict.

**Answer:** question

#### Q170 · Keep the rounder right-hand threads, with more near-touching edges in some cut files (core-103)?

**Question:** `core-103` made right-hand thread crests as round as left-hand ones (M4: 80 µm off round to 20). Assumed it ships, although in the 80-setting test of threads cut from blocks, more right-hand cuts now have edges that fold if corners are merged within 1 µm (16 edges in 8 settings, now 28 in 13) or 10 µm (1,707 in 24, now 1,770 in 36). Keep it?

**Background:** At exact corners every file is closed, and CuraEngine 5.13.0, which merges within 30 µm, warns on the same 1 of 83 cuts as before. The three thread cuts from the app's own parts read 0 at all three distances. No other slicer was tried.

**Options:**
- **Keep it (Recommended): rounder crests, and the slicer we test is unchanged.**
- **File a cleanup task for the extra folds on the flat faces.**
- **Explain more**
- **Defer:** it stays as shipped.

**If deferred:** it stays as shipped.

**Answer:** question

#### Q169 · May the dense-cut test stop counting the click 250 ms after its job reaches the worker (testing-048)?

**Question:** The timing test that failed most pair runs counted every main-thread pause in the first 1.5 s as the click's. Under load, WebKit pauses 70 to 170 ms about a second in, while it runs none of the app's code, and only when the background worker is busy. The click now ends 250 ms after its job is handed to the worker, and its limit is a flat 50 ms. Assumed yes; keep it?

**Background:** Ten pair runs read 9 to 10 ms and passed. The old slow click, put back for one run, read 242 to 312 ms and failed on all three engines. On your own machine, idle, no pause of that size shows. The landing reading, which also failed under load, was fixed by `testing-050` on 2026-12-04 (Q108; corrected 2026-12-05).

**Options:**
- **Keep it (Recommended): the test measures the click, and the limit is stricter under load than before.**
- **Run this test alone instead, with the old 1.5 s window: needs a second e2e pass.**
- **Explain more**
- **Defer:** it stays as shipped.

**If deferred:** it stays as shipped.

**Answer:** question

#### Q167 · Keep these Hinge between choices (core-098)?

**Question:** `core-098` added **Hinge between**. Assumed: the button sits after Group (not beside Union); it leaves the two shapes where they are and does not open a gap, and the docs ask for 0.4 mm before a print-in-place hinge, because faces that touch print fused; an edge is any crease over 40°, straight only; the hinge starts with the Library row's defaults, not your last-used settings; changing the selection or the project cancels the tool. Keep that?

**Background:** All four hinge kinds fold to two closed halves, touching and 0.4 mm apart. Driven on laptop and phone layouts.

**Options:**
- **Keep it all (Recommended).**
- **Open a gap automatically for print-in-place kinds** (a follow-up task that trims the bodies' faces).
- **Explain more**
- **Defer:** it stays as assumed.

**If deferred:** it stays as assumed.

**Answer:** question

#### Q164 · Keep how the shared view's Export STL sheet names and remembers things (ui-166)?

**Question:** Assumed three things. (1) **All in one file** downloads as `warpcad-scene.stl`, the name **File ▾ → Export…** uses, while the zip of separate parts is named after the project (`phone-stand-stl.zip`). (2) The sheet starts afresh each time it opens: every part the author shows is ticked and **Resolution** is back on **Print**. (3) With only one ticked part that was split, **Files** offers **One file** or **Print pieces**. Keep all three?

**Background:** Nothing is stored either way ("opening never writes"). Each is a few lines in `src/stores/sharedExport.js`.

**Options:**
- **Keep all three (Recommended).**
- **Name the one-file STL after the project too** (`phone-stand.stl`).
- **Explain more**
- **Defer:** it stays as assumed.

**If deferred:** it stays as assumed.

**Answer:** question

#### Q163 · Leave a `README.md` an older WarpCad adds back to a gist (io-043)?

**Question:** A gist's README is now named after its project, such as `phone-stand.md`. If a device still running an older WarpCad updates such a gist, it adds `README.md` again, and the gist is titled `README.md` again. A newer Update does not remove it, because it has already found `phone-stand.md`. Assumed that is fine: no data is lost, and it stops once every device has the new version. Keep it?

**Background:** `readGist` returns the first README WarpCad generated, not every one. Removing all of them is a small change in `src/storage/gistBackend.js` and `src/stores/gistPublish.js`. Until then, delete the stray `README.md` on github.com by hand.

**Options:**
- **Keep it (Recommended).**
- **Remove every generated README on Update** (a small follow-up task).
- **Explain more**
- **Defer:** it stays as assumed.

**If deferred:** it stays as assumed.

**Answer:** question

#### Q162 · Keep two Library rows with a Pin choice for hinges, and a Union that takes a group's part first in either order (ui-165)?

**Question:** Assumed two things. (1) **Hinges** has two Library rows, **Hinge** and **Clevis pivot**, each with a **Pin** list picked before the drag (Print-in-place or Bolted), instead of four rows. The Library keys every row by its op, so four rows over two ops would have needed a new row id across the panel, the drag and the remembered settings. (2) **Union and Intersect now take a group's part as the base whichever you pick first**, so the group's other parts stay (a hinge's tang and bolt survive a Union with its clevis). Before, picking the housing first retired the whole hinge. Subtract is unchanged: its first pick is still what gets cut. Keep both?

**Background:** (2) is not hinge-specific: any Union of a plain body with one part of a group now keeps the group, and the AI `operate` tool does the same, because both write the record through `booleanRecord`. A ui-040 e2e test that expected the old result (the group's other cube gone) now expects the new one. `docs/booleans.md` and `docs/hinges.md` say either order works.

**Options:**
- **Keep both (Recommended).**
- **Four separate Library rows** (needs a row id apart from the op; a follow-up task).
- **Explain more**
- **Defer:** it stays as assumed.

**If deferred:** it stays as assumed.

**Answer:** question

#### Q161 · Keep the hinge defaults and the places hinges differ from their plan (core-095)?

**Question:** Assumed these, because the plan's fixed numbers conflict for a bolted hinge (an M5 counterbore with the head, a split washer and a plain washer is 7.2 mm deep, more than a 5 mm lug): a bolted hinge's knuckle Ø and lug thickness are worked out from the bolt and its washers (M5 clevis: 15 mm knuckles, 9.5 mm lugs, an M5 × 20 bolt). A butt hinge's bolt head and nut stand proud by default. Radial clearance 0.4 mm, knuckle gap 0.4 mm (butt) and 0.3 mm (clevis). The captive pin is the print-in-place default, with a teardrop bore. The split washer is the default spring washer and goes under the head, with a nut trap. Bolts are metric only, the fit is close or loose, and the keep-outs are hidden parts. Keep all of that?

**Background:** Every combination of op, pin, pin style and nut style builds closed, and the two halves never touch across the range of motion. The PiPiece flow (a box unioned with the clevis, then less `keepOutB`) is closed too. Nothing has been printed yet (item X18); `ui-165` has since added the Library rows, so a hinge can be placed from the app (corrected 2026-12-05). The full list is in `TODO/done/core-095-hinges-print-in-place-and-bolted.md`'s retirement note.

**Options:**
- **Keep (Recommended): the derived sizes and the defaults as listed.**
- **Use the plan's fixed 12 mm knuckles and 5 mm lugs, and stand the head and nut proud by default instead.**
- **Explain more**
- **Defer:** it stays as assumed.

**If deferred:** it stays as assumed.

**Answer:** question

#### Q160 · Treat edges where faces meet at 39° or more as corners, not thin walls (core-093)?

**Question:** The printability check no longer reports the corner where a helical gear's sloping teeth meet its top and bottom (it reported five 0.01 mm walls on every helical gear). Assumed the cutoff is 2·asin(1/3) ≈ 38.9°: at that angle a nozzle line fills the corner to within one line width of its tip. Sharper edges, like a wing's trailing edge, are still reported. Thread rods still read about 0 mm at their pointed crests (about 32°) and run-outs (about 13°); assumed those are real knife edges and filed nothing. Keep that?

**Background:** Measured on a 24-tooth, module 2, 10 mm gear: helical, herringbone, herringbone with a 2 mm groove, 45° helical and a helical ring all now report no thin wall (thinnest 2.0 to 2.9 mm). A straight gear's thinnest reading also moved, from 2.13 to 2.91 mm, because its tooth tips are corners too. A 0.2 mm wall on a twisted solid, a 20° knife edge and a 0.1 mm ceiling over a diamond hole are all still found. A thread's crest is a real sharp edge in the mesh, but a 3D-printed thread is often fine at its crest, so the thread readings may be the next false alarm.

**Options:**
- **Keep (Recommended): 38.9°, and thread crests stay reported until someone prints one.**
- **File a finding to stop thread crests and run-outs reading as 0 mm walls.**
- **Explain more**
- **Defer:** it stays as assumed.

#### Q159 · Should the docs say that a few small thread cuts can still draw a slicer warning (core-091)?

**Question:** `docs/threads.md` says nothing about slicer warnings on thread cuts. Leave it that way?

**Background:** Narrowed 2026-12-05: `core-091` stays closed and its follow-ups ran, `core-096` (2026-12-02) and `core-100` (2026-12-03). CuraEngine 5.13.0 now logs "overlapping faces" on 1 of 83 test cuts, down from 16; M1 and the M3 to M5 fine pitches can still fold on their own corners (`TODO/done/core-100-small-threads-fold-at-a-slicers-weld.md`). What Cura's window shows is item M29.

**Options:**
- **Leave the docs as they are (Recommended): the warning is now rare, and the open edges are fixed.**
- **Add a docs note that some small thread cuts can still draw a slicer warning.**
- **Explain more**
- **Defer:** it stays as assumed.

**If deferred:** the docs stay as they are.

**Answer:** question

#### Q158 · Should the Assistant be able to change every listed setting, not only a gear's (ai-054)?

**Question:** The Assistant and MCP clients could not change settings a shape was placed without. The task asked for gears only. Assumed the same fix should cover every shape: a thread's pitch or hand, a cube's corner radius, a Raspberry Pi's clearance. Keep that?

**Background:** These are settings the Inspector already offers. An edit goes through the Inspector's own checks, so a value it would refuse is refused. A new Assistant turn can still be undone with **Undo AI turn**.

**Options:**
- **Keep every shape (Recommended): the Assistant can change what you can change in the Inspector.**
- **Gears only: threads, cubes and the rest refuse again.**
- **Explain more**
- **Defer:** it stays on every shape.

**If deferred:** it stays on every shape.

**Answer:** question

#### Q157 · Keep strict tool schemas off for the Assistant (ai-052)?

**Question:** The in-app Assistant asked Anthropic's API to enforce every tool's input shape ("strict"). The API documents limits of 20 strict tools and 24 optional fields per request; WarpCad sends 37 tools with 542, so a real turn would likely have been refused. Assumed no tool is sent strict, and WarpCad's own check validates every input. Keep that?

**Background:** Not confirmed with a real key (Z18). Only the small tools could fit the limits; the three tools that build geometry never could.

**Options:**
- **Keep strict off (Recommended): no request can be refused for schema complexity.**
- **Strict on the small tools that fit: a guarantee where it matters least, and an unpublished size limit that only a billed key can test.**
- **Explain more**
- **Defer:** strict stays off.

**If deferred:** strict stays off.

**Answer:** question

#### Q156 · Keep the places the Threads feature differs from its plan (ui-080)?

**Question:** Four choices were made while building the Library's Threads section. Size lists every standard size (M1 to M64 and #0 to 1 in), not only M3 to M24, with Series as a second field. Clearance shows on the nut as well as the cutter and pair. History shows the thread's size beside its name. The Assistant can now place all four thread parts. Keep them?

**Background:** Each is a small change to undo. The size list is the table the geometry reads, so a project can never hold a size the list lacks.

**Options:**
- **Keep all four (Recommended).**
- **Trim the size list to M3-M24 and the common imperial sizes.**
- **Explain more**
- **Defer:** they stay.

**If deferred:** they stay.

**Answer:** question

#### Q155 · May the Mesh panel cover the gears on a phone (ui-058)?

**Question:** At phone width the Mesh panel covers the upper half of the 3D view, so the gear that moves is partly hidden until you close it. It uses the same frame as Align and can be dragged aside. Keep it?

**Background:** Driven at 390x844 WebKit: every button is reachable and nothing covers them.

**Options:**
- **Keep it open (Recommended): same behaviour as Align, with the result readout still on screen.**
- **Close it after Mesh on a phone: a small change, so the move is seen at once.**
- **Explain more**
- **Defer:** the panel stays open.

**If deferred:** the panel stays open.

**Answer:** question

#### Q154 · What should Mesh do with Keep direction unticked (ui-058)?

**Question:** The plan described "off" in words that mean the same as "on". Assumed that unticked puts the moving gear on the +X side of the gear that stays put (the ready-made pair’s layout). Keep that?

**Background:** Ticked, the default, slides the gear along the line between the two centres.

**Options:**
- **Keep the +X side (Recommended): a predictable place, already documented.**
- **Remove the checkbox: Mesh always keeps the direction you pushed the gear.**
- **Explain more**
- **Defer:** unticked keeps moving to the +X side.

**If deferred:** unticked keeps moving to the +X side.

**Answer:** question

#### Q153 · Is refusing bevel and worm gears in Mesh enough for now (ui-058)?

**Question:** Mesh places spur, helical, ring and rack gears. Assumed it refuses bevels, worms, crossed or tilted shafts, and a gear that has since been aligned to another shape, mirrored or enlarged, saying why. Leave it there?

**Background:** The Library’s Bevel pair and Worm pair already come meshed. Placing separate ones needs work in all three directions at once.

**Options:**
- **Leave it (Recommended): use the ready-made pairs.**
- **File a task: Mesh two separately placed bevel gears or a worm and wheel.**
- **Explain more**
- **Defer:** Mesh keeps refusing them.

**If deferred:** Mesh keeps refusing them.

**Answer:** question

#### Q152 · Should Mesh be hidden until the project has a gear (ui-058)?

**Question:** The plan asked for a dimmed Mesh button whenever the selection is not two gears. Assumed it is hidden while the project has no gear at all, and dimmed once one exists. Keep that?

**Background:** Most projects have no gear, and the phone toolbar has little room.

**Options:**
- **Keep it hidden (Recommended): no extra button for projects without gears.**
- **Always show it dimmed: easier to discover.**
- **Explain more**
- **Defer:** it stays hidden until there is a gear.

**If deferred:** it stays hidden until there is a gear.

**Answer:** question

#### Q150 · Are the thread defaults right (core-074)?

**Question:** `core-074` had to choose: clearance 0.15 mm between rod and hole (measured square to the flank, applied to the hole and nut only), no end chamfer unless asked, and its own proportions for the square and buttress forms. Assumed these are acceptable until a print says otherwise.

**Background:** The ISO and ACME angles are the usual ones. Nothing has been printed; item X17 prints an M10 rod and nut to test the clearance. The pitch tables are no longer part of this question: checked 2026-12-05 (`testing-055`) with no mismatch, all 34 metric sizes (34 coarse and 40 fine pitch values) against ISO 261:1998 Table 2 (https://cdn.standards.iteh.ai/samples/4165/ec50482690954e82931c52fdce3bc8bb/ISO-261-1998.pdf) and all 20 Unified sizes (39 threads-per-inch values) against NBS Handbook H28 (1969) Part I, Table 2.7 (https://nvlpubs.nist.gov/nistpubs/Legacy/hb/nbshandbook28-1969p1.pdf). ASME B1.1 itself is a paid document and was not read.

**Options:**
- **Keep them (Recommended): change the clearance after X17 if the fit is wrong.**
- **Use published square and buttress forms: a small task finds a standard and cites it.**
- **Explain more**
- **Defer:** the defaults stay.

**If deferred:** the defaults stay.

**Answer:** question

#### Q149 · Should the Inspector offer the new bevel gear hub, set screw and nut trap (core-087)?

**Question:** `core-087` taught bevel gears a sized hub, a set screw and a nut trap. The task said kernel only, written before gears were in the Library. Assumed the Inspector should offer all three under Shaft & hub, as it does for spur gears, with switching Hub on replacing the older Hub length field; keep it?

**Background:** The browser test passes on all three engines and screen sizes. The three have no face choice, since a bevel only takes them on its wide end. Nothing has been printed.

**Options:**
- **Keep them in the Inspector (Recommended): spur and bevel gears work the same way.**
- **File and Assistant only: a small task removes the three switches.**
- **Explain more**
- **Defer:** they stay in the Inspector.

**If deferred:** they stay in the Inspector.

**Answer:** question

#### Q148 · Should a herringbone gear get a Groove width field you can switch on (core-062)?

**Question:** A herringbone spur gear can now have a relief groove, a gap round the middle where the two sets of teeth meet. No button adds one: you add `grooveMm` to the gear's line in the saved project file, and the Inspector then shows **Groove width**. Assumed that is enough for now; keep it?

**Background:** The task was written as kernel only. `docs/gears.md` gives the file steps. Since `ai-054` (2026-11-28) the Assistant and MCP clients can add a groove to a placed gear. A field that is always there on a herringbone would need a "none" value, since a groove of 0 is refused today.

**Options:**
- **Keep it as it is (Recommended): the project file, the Assistant or MCP.**
- **Add an Inspector field: a small task, shown on every herringbone spur gear.**
- **Explain more**
- **Defer:** it stays file-only.

**If deferred:** it stays file-only.

**Answer:** question

#### Q147 · Should parts that only touch a gear set stay separate pieces (core-089)?

**Question:** After you group a gear set with a base plate under it, the exported file keeps the plate and each gear as separate closed pieces that touch. A slicer prints them stuck together, but they are not one solid in the file. Assumed that is right; keep it?

**Background:** Parts that overlap, plain parts that touch each other, and parts whose edges match are still joined. Joining a touching plate and gear also reads closed in some cases (the planetary set on a plate) and leaves open edges at a coarse weld in others (a block cut to a gear's footprint). CuraEngine 5.13.0 sliced the planetary set on a plate with no mesh warning.

**Options:**
- **Keep separate (Recommended): the gears can still be split off in the slicer.**
- **Join anything that touches: one solid per contact group.**
- **Explain more**
- **Defer:** they stay separate.

**If deferred:** they stay separate.

**Answer:** question

#### Q146 · Which tooth counts should a new planetary set start with (core-049)?

**Question:** A planetary set dragged from the Library starts with a 12-tooth sun, 18-tooth planets and 3 planets, the classic 5 : 1 set. Both counts are under 22 teeth, so the Inspector shows two undercut warnings (thin tooth roots) on a fresh drop. Assumed that is fine; keep it?

**Background:** The gear pair's 18-tooth pinion shows the same warning today. A 24 / 24 set with 3 planets has no warning, a 72-tooth ring, and a 4 : 1 ratio on a part about half as wide again.

**Options:**
- **Keep 12 / 18 (Recommended): small enough for any printer, and the ratios in the docs example.**
- **Start at 24 / 24: no warnings, a bigger part.**
- **Explain more**
- **Defer:** 12 / 18 stays.

**If deferred:** 12 / 18 stays.

**Answer:** question

#### Q145 · Should the planetary sun get Shaft and hub controls (core-049)?

**Question:** A spur gear's Inspector offers a D-flat, keyway, hub, set screw and more. The sun of a planetary set can be built with them, but I left it with only a bore in the Inspector and in the AI tools. Keep it that way?

**Background:** Without a D-flat or set screw a printed sun has to be glued or press-fitted to its shaft. Adding the controls means teaching the Shaft & hub group the sun's prefixed names.

**Options:**
- **Add them to the Inspector (Recommended): a small task, so a planetary sun can drive a real shaft.**
- **Keep a plain bore: nothing more to build.**
- **Explain more**
- **Defer:** plain bore only.

**If deferred:** plain bore only.

**Answer:** question

#### Q144 · Should every gear get a Backlash field in the Inspector (ui-057)?

**Question:** A gear dropped from the Library, a pair included, has zero backlash (no play between the teeth), and the Inspector offers no field to add any unless an agent set one. Printed gears usually need some play to turn. Add a Backlash field to every gear?

**Background:** Narrowed 2026-12-05: **Mesh** (`ui-058`) now has a **Backlash (mm)** box that moves two separately placed gears' shafts apart (`docs/gears.md`, meshing two gears), and the Assistant and MCP clients can set `backlashMm` (`ai-054`). The Inspector still shows the field only on a record that already carries it (`CARRIED`, `src/core/gear/catalogue.js`). Printing the pair in X15 shows whether zero play binds. Since `core-088` a set exports as separate pieces, but at zero play the teeth touch, and a slicer may join two small gears (module 1 or less) at a point.

**Options:**
- **Add a Backlash field, default 0 (Recommended): one small task; nothing placed today changes.**
- **Wait for the X15 print: decide after seeing whether a zero-play pair turns.**
- **Explain more**
- **Defer:** no Backlash field.

**If deferred:** no Backlash field.

**Answer:** question

#### Q143 · Should the Library remember shaft features for the next gear (ui-057)?

**Question:** After you set up a gear with a hub, keyway and set screw, the next gear dragged from that row starts with the same teeth, module and bore but with those shaft features off. Assumed that is fine; keep it?

**Background:** The Library remembers every plain field. The shaft features are nested settings whose sizes depend on the gear, so a remembered set could fail to build on a drag.

**Options:**
- **Keep: only plain fields carry over (Recommended): a drag can never fail on a remembered feature.**
- **Remember the features too: file a task that checks each remembered set builds before offering it.**
- **Explain more**
- **Defer:** features start off.

**If deferred:** features start off.

**Answer:** question

#### Q142 · Should a gear rename itself when its tooth count changes (ui-057)?

**Question:** A gear dropped from the Library is named for its teeth, for example Spur gear 24T 1. Changing Teeth to 36 leaves the name saying 24T. Assumed names stay as dropped, like every other part; keep it?

**Background:** A bolt behaves the same way after its length changes. You can rename a gear at the top of the Inspector.

**Options:**
- **Keep the dropped name (Recommended): one naming rule for every part.**
- **Update the generated name: until the person renames it, the count in the name follows the field.**
- **Explain more**
- **Defer:** names stay as dropped.

**If deferred:** names stay as dropped.

**Answer:** question

#### Q141 · Is a Tooth style choice enough for helical gears (ui-057)?

**Question:** The plan listed a separate Helical gear row in the Library. Assumed instead one Spur gear row with a Tooth style dropdown (Straight, Helical 20°, Helical 30°); any angle can be set after placing. Keep it?

**Background:** There is no separate helical gear operation, so a second row would place the same thing with a different starting angle.

**Options:**
- **Keep the dropdown (Recommended): nine rows, no duplicate.**
- **Add a Helical gear row: a small task so the Library can list one operation twice.**
- **Explain more**
- **Defer:** the dropdown stays.

**If deferred:** the dropdown stays.

**Answer:** question

#### Q140 · Should the two remaining parked gear rows stay parked (docs-021, testing-002)?

**Question:** The gear docs pictures and porting guide (`docs-021`) and the gear train scenario (`testing-002`) are the gear work still deferred. Keep them parked?

**Background:** Narrowed 2026-12-05: `ui-058`, `core-062`, `core-087` and `core-049`, which the earlier wording also covered, are built and closed (`TODO/done/`). Screws, threads and gears were deferred on 2026-11-07; the two remaining files are `TODO/DEFER-docs-021-…` and `TODO/DEFER-testing-002-…`.

**Options:**
- **Keep them parked (Recommended): run one by id when you want it.**
- **Un-park them: the runner picks them up after its queue.**
- **Explain more**
- **Defer:** they stay parked.

**If deferred:** they stay parked.

**Answer:** question

#### Q138 · May a gear without a hub have a set screw (core-048)?

**Question:** A set screw is a radial screw that clamps a gear to its shaft. The `core-048` plan allowed one on a gear with no hub if the gear is thick enough. Assumed it is refused instead, with an error asking for a hub; keep that?

**Background:** Without a hub the hole would be drilled from between the teeth through the whole gear body, so the screw would have to go in through the teeth. It would also need a 3D cut into the toothed solid, which leaves gaps in the exported mesh on large gears.

**Options:**
- **Keep requiring a hub (Recommended):** the usual grub-screw arrangement, and the mesh stays closed.
- **Allow it on thick gears:** file a task to build the hole through the toothed body without leaving gaps.
- **Explain more**
- **Defer:** a hub stays required.

**If deferred:** a hub stays required.

**Answer:** question

#### Q137 · Which agents is Live MCP access for on an iPhone or iPad, now that the Claude iPhone app cannot reach it (build-018)?

**Question:** Anthropic's own help page says the Claude iOS app calls a custom connector from Anthropic's servers, so a server on the phone, or on a LAN address, cannot be reached from it. Assumed we keep the shipped design and say so plainly: Live MCP access is for Claude Code and Claude Desktop on a Mac or PC on the same Wi-Fi, and for the macOS build of the same shell. Keep that, or add a way for the Claude iPhone app to reach WarpCad?

**Background:** Read 2026-11-23 at <https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp>: the connection "originates from Anthropic's servers, not from your machine's network interface", "true across every Claude client, including ... the mobile apps", the server must be "reachable over the public internet from Anthropic's IP ranges", and URLs on a port other than 443 are not supported. Nothing in `ai-026` or `io-014` changes: `ai-026` was built for the Mac clients and `docs/mcp.md` does not claim the iPhone app works. The only route for the Claude iPhone app would be an outbound relay that WarpCad connects to and Claude calls over HTTPS, which means a hosted service (the reserved row `ai-019` is a local WebSocket host, not that). `build-018`'s Question 8 table, item 10, holds the record.

**Options:**
- **Keep LAN agents on a Mac and the macOS build; do not build a relay (Recommended):** nothing new to host, secure or pay for, and the docs already say which agents work. A "Claude app" user on a Mac can use the macOS build of the shell.
- **Plan an outbound relay for the Claude iPhone app:** a hosted service with accounts and a security review; a new decision record and several rows.
- **Explain more**
- **Defer:** the shipped design stays.

**If deferred:** the shipped design stays and the docs keep saying no agent is known to run on a phone.

**Answer:** question

#### Q136 · Keep requiring the MCP token from apps on the phone or tablet itself (ai-042)?

**Question:** Assumed no legitimate loopback client on a phone or tablet, so the token is required there; keep it? On iOS and Android, `ai-042` makes the in-app MCP server refuse a request to `127.0.0.1:5184` that does not carry the token (401), and the sheet shows the token and a **Copy Claude Code command** beside that address. On a Mac or PC nothing changed: loopback still needs no token.

**Background:** Any other app on the device can reach `127.0.0.1:5184` while Live MCP access is on, and nobody has found an agent that legitimately connects over loopback on a phone or tablet (`build-018` item 10 would have recorded one; it has not been answered). Requiring the token is reversible: a legitimate client, if one turns up, connects by sending the token the sheet shows. The Wi-Fi token was already required.

**Options:**
- **Keep the token required (Recommended):** closes the hole for other apps on the device, and costs a legitimate client one header.
- **Trust loopback on mobile again:** simpler for an on-device agent, but any app on the device could edit the open project while access is on.
- **Explain more**
- **Defer:** the token stays required.

**If deferred:** the token stays required.

**Answer:** question

#### Q135 · Accept `libc` as a direct dependency of warpcad-native (ai-043)?

**Question:** `ai-043` calls `getifaddrs` to name the network interface behind the iPad's default route, so a VPN or cellular route is refused with its name and the sheet can list every address the device has. That needs `libc` as a direct dependency in `warpcad-native/src-tauri/Cargo.toml` (unix targets only). Accept it?

**Background:** `libc` 0.2.191 was already in `Cargo.lock` through `tokio` and others, so no new code ships; it only becomes a direct dependency. Licence MIT OR Apache-2.0, which the deny list allows. It is maintained by the Rust project. The alternative is the `if-addrs` or `network-interface` crates, which wrap the same call and add a new maintainer and a new licence check.

**Options:**
- **Accept `libc` (Recommended):** no new code in the build, the Rust project maintains it, and the call is about 20 lines.
- **Use a wrapper crate:** a new dependency to vet for nothing `libc` does not already give.
- **Explain more**
- **Defer:** the code stays as shipped; this only records the decision.

**If deferred:** nothing changes; `libc` stays a direct dependency.

**Answer:** question

#### Q134 · Should a Wi-Fi address be offered when a VPN holds the default route (ai-043)?

**Question:** When a VPN (`utun`) or cellular route carries the iPad's default route and the iPad also has a private 10.x or 192.168.x address, `ai-043` refuses **Allow devices on this Wi-Fi**, says why, and lists every address it saw, but never picks another interface's address. Keep refusing, or offer the Wi-Fi address anyway?

**Background:** `ai-036` promised that the port opens on the Wi-Fi address only, never on a VPN or cellular. Before `ai-043` a VPN route with a 10.x address was accepted as Wi-Fi, which broke that promise. Choosing the Wi-Fi interface's address while a VPN holds the default route would work for a home network, but WarpCad cannot tell a real Wi-Fi (`en0`) from a tethered or bridged interface by name alone on every device, and the token crosses the network unencrypted.

**Options:**
- **Keep refusing (Recommended):** the sheet names the VPN and lists the addresses; turn the VPN off and turn the switch on again. Safest, matches `ai-036`.
- **Offer the `en0` address when it is private:** convenient with a VPN on; filed as a row, and the unencrypted-token warning gets stronger.
- **Explain more**
- **Defer:** the strict rule stays.

**If deferred:** the strict rule stays.

**Answer:** question

#### Q133 · Keep the Gate 1 A2 wording "scroll to the bottom of Help", and the version line showing even when Help cannot load (build-040)?

**Question:** `build-040`: on Socrates the Help popup showed no version line. Two things could hide it, and I fixed both the smaller way. (1) The line sat below the fold at the bottom of a long page, so I reworded Gate 1 check A2 to "Help → scroll to the bottom → read the version line". (2) Help in the app is fetched from the network, and the line only rendered once the page had loaded, so a failed fetch left the iPad with none. It now shows in every Help state (loading, offline, moved page). I did not move the line into Help ▾ → About or the sheet header. Keep this?

**Background:** Found 2026-11-23 by `build-040`. Driven in Chromium and WebKit at phone, tablet and laptop widths: online the line is below the fold at all three; offline it is on screen. The iPad simulator ran the build and opened Help, but my synthetic scrolling would not reach the bottom there, so the on-device read is `I19`.

**Options:**
- **Keep it (Recommended):** smallest change, nothing to relearn.
- **Pin the version line in the Help sheet header:** readable without scrolling; a layout change on every width, filed as a row.
- **Explain more**
- **Defer:** the fix stays as shipped.

#### Q132 · Accept the unmaintained `chrono` advisory so `cargo deny check` passes in warpcad-native?

**Question:** `cargo deny check advisories` fails on RUSTSEC-2026-0543 ("chrono is unmaintained", no safe upgrade exists). Add it to `[advisories] ignore` in `warpcad-native/src-tauri/deny.toml` with a reason, so `npm run check` and the pre-push hook go green again?

**Background:** Found 2026-11-23 by `testing-037`. The advisory database moved since the last green run. Two real vulnerabilities in the same run (`cookie` RUSTSEC-2026-0594, `url` RUSTSEC-2026-0592) were fixed by `cargo update -p cookie -p url` (committed). `chrono` is the only one left: it is a "no maintainer" notice, not a vulnerability, and it comes only through `rmcp` (the in-app MCP server), so WarpCad cannot drop it without replacing `rmcp`. Ignoring an advisory is a security-gate decision, so the agent did not make it. Re-checked 2026-12-05: `cargo deny --offline check advisories` still fails on RUSTSEC-2026-0543, and `deny.toml` ignores no advisory.

**Options:**
- **Ignore it with a dated reason and revisit when `rmcp` drops chrono (Recommended):** the gate keeps catching real vulnerabilities.
- **Replace or patch `rmcp`'s chrono use:** a larger task, filed as a row.
- **Explain more**
- **Defer:** `npm run check` stays red on `cargo deny` only; the pre-push hook is unaffected while nothing is pushed.

**Answer:** question

#### Q131 · Re-record the docs GIF sets that show the navigation pad so they show the fold button (ui-163)?

**Question:** `ui-163` added a **⌄** fold button to the open navigation pad (and moved the pad's zoom column 6 px lower to keep it clear of Select). Every docs GIF is a 960x600 whole-window recording, so the pad is in frame in most of the 35 movie specs, and they still show the old pad without the button. I refreshed the 12 stills that frame the pad (plus the new `nav-chrome-folded-tablet` pair) and left every GIF. Re-record them?

**Background:** The button is about 38 px in a 960 px frame, a small mismatch beside the new stills, the same trade as Q129. `docs:gifs` must not be used: it rewrites every tracked GIF. The scoped recipe is in memory `docs:gifs rewrites every GIF`. This can be folded into the same follow-up task as Q129 so the 31 sets are re-recorded once. Update 2026-12-05: still not done. Only 6 of the 162 tracked GIFs have been written since `ui-163`.

**Options:**
- **Re-record them in the same follow-up docs task as Q129 (Recommended):** one pass for both the labelled cube and the fold button.
- **Leave them until each spec is next edited:** the old pad lingers in those GIFs.
- **Explain more**
- **Defer**

#### Q130 · Keep the fold button at the bottom of the pad's zoom column, with the pad open on a first visit (ui-163)?

**Question:** `ui-163` asked for the fold button at the pad's top-right. I built it in the zoom column's bottom slot instead (under **+** and **−**, on the same row as the folded **✥ View** button), at the pad button's size (38 px compact, 44 px full) rather than a separate 44 px on a coarse pointer, and the pad is open the first time you visit. At the top-right the button sat directly under Select and the gear and caught 7 of 400 scattered taps aimed at Select, which took Select to 3.25 % against `ui-149`'s 2 % bound; the zoom button that took the slot next still caught 4. So the zoom column now starts 8 px lower and its **+** and **−** are 2 px shorter (36 px, the touch floor `viewport-scaffold` asserts), which keeps the pad no taller (`ui-084`'s 179 px budget). Keep this placement and the open-by-default?

**Background:** The folded button is a 48 px square at 820 px wide and 52 px at 1180 (limit 60), measured in the scenario 7 drive. Folding by default on touch devices is the alternative the finding names: the pad is then one tap away on first use and the corner is clear from the start, at the cost of discoverability. A mis-tap on **−** can fold the pad, which costs one tap to undo.

**Options:**
- **Keep the bottom slot, open on first visit (Recommended):** nothing changes.
- **Fold by default on a coarse pointer:** a small follow-up that seeds `navFolded` from `(pointer: coarse)` when nothing is stored.
- **Explain more**
- **Defer**

#### Q129 · Re-record the other 31 docs GIF sets so the labelled cube shows in them (ui-162)?

**Question:** `ui-162` put names and axis colours on the view cube. Every docs GIF is a 960x600 whole-window recording, so the cube is in frame in all 35 movie specs. I re-recorded the three sets that show or exercise the cube (viewport-navigation incl. `orientation-gizmo-snap`, mobile, print-prep), one spec at a time through a scoped moviesDir. The other 31 specs still show the old plain grey cube, and the automatic permission check refused my attempt to re-record them in one batch, so I left them. Re-record them?

**Background:** The cube is about 55 px in a 960 px frame, so the old cube is a small, harmless mismatch beside the new stills. Each spec takes about 20 to 60 seconds to record and encode. `docs:gifs` must not be used: it rewrites every tracked GIF. The scoped script is the recipe in memory `docs:gifs rewrites every GIF` (record with `--grep @movie` on the six docs projects, copy that spec's fresh `.webm`/`.json` into a scratch folder, call `convertMovies({ moviesDir, outDir: 'docs/media', root })`). Update 2026-12-05: still not done. 136 of the 162 tracked GIFs have not been written since before `ui-162`; later tasks recorded only their own sets (hinges, threads, box select), and `docs-044` re-recorded stills only.

**Options:**
- **Re-record them in a follow-up docs task (Recommended):** file a docs task that runs the scoped recipe spec by spec and commits the GIFs in batches.
- **Leave them until each spec is next edited:** the old cube lingers in those GIFs.
- **Explain more**
- **Defer**

#### Q128 · Keep the cube's face tint at 30 %, the dark label ink and the full face name on a phone (ui-162)?

**Question:** I chose: each face is its lit-from-above grey mixed 30 % toward its axis colour (red X, green Y, blue Z; `--axis-z` is new, a cobalt), the label is near-black ink on every face and white on the dark bottom face, and the phone keeps the full face name above the signed axis (the name measured 8.8 px and fits inside the 55 px face with at least 4 px to spare, asserted at every viewport, so the signed-axis-only fallback was not needed). Three skins (blueprint, deco, pixel) use a deeper blue for Z than their palette's lightest blue, so the white label on the bottom face keeps 4.5:1. Keep these?

**Background:** Contrast is checked in `src/styles/viewCubeContrast.spec.js` for both themes and all six skins (every face at least 4.5:1). A higher tint reads more clearly as colour but pushes the bottom face below 4.5:1 with white ink.

**Options:**
- **Keep as built (Recommended):** nothing changes.
- **Stronger tint (40 %):** needs darker bottom-face ink or lighter shades; an S follow-up.
- **Explain more**
- **Defer**

#### Q127 · Keep the tablet view cube's Home and Views row under the cube, rather than tucked into the box's corners (ui-161)?

**Question:** `ui-161` shrank the touch-tablet cube to a 64 px side in a 111 px box, so the whole block (cube, Home, Views, caption) is about 111 x 159 px portrait and 111 x 175 px landscape. I assumed the Home and Views buttons stay in a row under the box at the 44 px tap height, because corner placement could overlap a face at some orientation and I did not build it. Keep that?

**Background:** The box is √3 x the side so the cube's silhouette fits at any angle; its empty corners are small beside two 44 px buttons. Moving the row into the corners would save roughly 50 px of height and risk a face under a button. Measured at 1180x820 the block does not meet the Operations toolbar.

**Options:**
- **Keep the row under the box (Recommended):** nothing changes.
- **File a task to try the corners:** an S task, with a face-overlap check at every orientation.
- **Explain more**
- **Defer**

#### Q126 · Keep 20 % as the tablet's allowed wrong-face share for a scattered fingertip tap (ui-161)?

**Question:** `ui-161` relaxed the tablet scattered-tap bound in `e2e/orientation-tap.e2e.js` from 3 % to the phone's 20 %, because Views is the exact path. Measured on the 64 px cube: 11.3 % on chromium-tablet and 9.3 % on webkit-tablet. Keep the 20 % bound, or set a tighter one such as 15 %?

**Background:** The phone's 55 px cube misfires about 12 % and is accepted. A tighter bound leaves less noise margin on a loaded run and flags a regression sooner.

**Options:**
- **Keep 20 % (Recommended):** matches the phone and the finding's proposal.
- **Tighten to 15 %:** closer to the measurement, less headroom.
- **Explain more**
- **Defer**

#### Q125 · Accept `resize-fit.gif` and `timeline-relink.gif` as good enough, after three cold-read passes (docs-039, -040, -041)?

**Question:** `docs-041`'s cold read, shown frames once a second, rated `resize-fit.gif` CLEAR and `timeline-relink.gif` PARTIAL. What is left in the relink movie is mostly presses that fall between one-second samples (the chamfer Apply, the Enter on the typed 60, the Roll forward press), the dimmed grey row after Re-link, a four-frame hold on *Select step 3*, and a static closing hold. Per the stop rule I filed no `docs-042`. Accept both movies as they are?

**Background:** Every press now has its caption and a hovered pointer, and the History panel is enlarged for the reason text; the movie is at its 24 s budget (21.5 s light), so more captions would need other beats cut.

**Options:**
- **Accept both as they are (Recommended):** nothing changes.
- **File a new docs finding for the relink remainders:** a caption on the Re-link outcome and visible Enter and Apply presses, at the cost of cutting other beats. An S task.
- **Explain more**
- **Defer**

#### Q124 · Keep the green save dot and the green "fits" chip as they are beside a broken step, and keep a broken step chipped `broken` only (not also `inactive`)?

**Question:** `ui-160`'s cold read, shown only the phone screenshots, still rated two items partial: the green dot (the save status, top right) and the green **fits** chip (build volume) sit near the broken warning and read as "all fine", and the strip's "2 later steps inactive" sits beside a step 3 that is chipped `broken` but not `inactive`. I changed neither: the dot says *Saved* and the chip says the part fits, both true, and the row drops its grey `inactive` chip on purpose (`ui-146`: one treatment for one problem). Keep both?

**Background:** The dot has a distinct shape per state for colour-blind users and is the app's one status surface; recolouring it while a step is broken would make it lie about whether the file is saved. The alternative for the row is showing `inactive` beside `broken`, which brings back the two-chip look `ui-146` removed.

**Options:**
- **Keep both as they are (Recommended):** nothing changes.
- **Show `inactive` beside `broken` on a rolled-back broken row:** a TimelineRow change and e2e update. An S task.
- **Explain more**
- **Defer**

**If deferred:** nothing changes.

**Answer:** question

#### Q123 · Keep the view cube's testids as `view-cube` and `gizmo-views`, with `orientation-dial` and `data-touch-picker` gone?

**Question:** `ui-158` renamed the gizmo's handles: the cube container is `view-cube`, the new Views button is `gizmo-views`, `orientation-dial` and the `data-touch-picker` attribute are removed, and the picker ids (`gizmo-picker*`) are unchanged. Keep it?

**Background:** Specs and docs media were moved to the new ids in the same commit. Keeping the old `orientation-dial` id on the cube would have been a lie about what it is.

**Options:**
- **Keep the new ids (Recommended):** nothing changes.
- **Restore `orientation-dial` on the cube:** a rename across the specs and docs media. An S task.
- **Explain more**
- **Defer**

**If deferred:** nothing changes.

**Answer:** question

#### Q122 · Keep the cube bare, with no card behind it and a glass background on the caption alone?

**Question:** `ui-158` draws the cube bare in the corner, as WarpCad1 did, and gives the `az · el` caption its own glass background so it stays readable over the grid. Keep it?

**Background:** The triad sat in a glass card. The owner's description of the cube was "bare in the viewport's top-right corner with no card around it", so I followed it.

**Options:**
- **Keep it bare (Recommended):** nothing changes.
- **Put the cube back in a glass card:** a CSS change. An S task.
- **Explain more**
- **Defer**

**If deferred:** nothing changes.

**Answer:** question

#### Q121 · Keep the view cube's colours as `--view-cube-*` tokens in the theme files, over six `--pebble-*` greys in `base.css`?

**Question:** The task said the face shades go in `src/styles/tokens.css`, which does not exist. `ui-158` put six `--pebble-*` greys in `src/styles/base.css` and the `--view-cube-top/front/right/back/left/bottom/edge` tokens in `themes/dark.css` and `light.css`, pinned by `tokens.spec.js`. Keep it?

**Background:** That is where this repo's other colour tokens live, so no new file was invented.

**Options:**
- **Keep it (Recommended):** nothing changes.
- **Create `src/styles/tokens.css` and move them:** a file move plus the spec. An S task.
- **Explain more**
- **Defer**

**If deferred:** nothing changes.

**Answer:** question

#### Q120 · Keep the phone cube taking taps on its faces directly, at about 12 % landing on a neighbour, with Views as the precise path?

**Question:** On a phone the cube is 55 px a side beside the Operations toolbar. The rewritten `e2e/orientation-tap.e2e.js` measured the scattered-tap wrong-face rate at 12.0 % on chromium-phone and 12.7 % on webkit-phone, so its phone bound is 20 %, not the task's 3 %, which is geometrically out of reach at that size. Keep it?

**Background:** `ui-148` instead opened the Views grid on a touch tap of the phone cube, which never misfires but costs a second tap. On a touch tablet the cube is now 64 px a side (`ui-161`), measured at 9.3 to 11.3 % (Q126; corrected 2026-12-05).

**Options:**
- **Keep direct taps (Recommended):** nothing changes.
- **Touch tap on the phone cube opens Views:** ui-148's behaviour; an S task.
- **Explain more**
- **Defer**

**If deferred:** nothing changes.

**Answer:** question

#### Q119 · Keep the view cube at 55 px a side in a 96 px box on a phone and laptop?

**Question:** The phone and laptop view cube is 55 px a side in a 96 px box. The gizmo block stays inside the 184 px (full) and 150 px (compact) reserves the Operations toolbar leaves it. Keep that size?

**Background:** Narrowed 2026-12-05: this also asked about a 96 px cube on a touch tablet. You asked for a smaller one on 2026-11-23, and `ui-161` made it 64 px a side in a 111 px box (`src/components/viewport/OrientationGizmo.vue`); Q126 and Q127 ask what follows from that. 96 px was WarpCad1's cube.

**Options:**
- **Keep the size (Recommended):** nothing changes.
- **Make the phone cube bigger:** it would crowd the Operations toolbar at 390 px; an M task.
- **Explain more**
- **Defer**

**If deferred:** nothing changes.

**Answer:** question

#### Q118 · Keep each cube face a flat 2D `matrix()` button, with an edge-on or turned-away face hidden, instead of a `preserve-3d` solid?

**Question:** `ui-158` places the six faces with `matrix()` from `src/render/viewCube.js` rather than a `preserve-3d` context, and a face with depth at or below 1e-9 gets `visibility: hidden`, `pointer-events: none`, `aria-hidden` and `tabindex=-1`. Keep it?

**Background:** Engines disagree on hit-testing back-facing `preserve-3d` children; the flat form is the same on Chromium, Firefox and WebKit. The look is the same (orthographic, flat shades).

**Options:**
- **Keep the flat faces (Recommended):** nothing changes.
- **Rebuild as `preserve-3d`:** engine-specific hit-test work; an M task.
- **Explain more**
- **Defer**

**If deferred:** nothing changes.

**Answer:** question

#### Q117 · Keep the clearance tag as a fixed line in the upper view, not anchored to the red body?

**Question:** `ui-153` labels a shown clearance (the translucent red body around a bolt's tap hole) with a small tag over the 3D view reading *Red ghost: room kept clear around Bolt / screw 1, not a part*. Keep it as a fixed line near the top of the view, or anchor it to the red body so it follows the body as the camera moves?

**Background:** I assumed the fixed line: it needs no projection maths in the render path and survives a body that is off screen. A cold read said it floats with no tie to the red object (`ui-159`). Anchoring means projecting the hidden parts' centre each frame into the DOM overlay, the same way the dimension lines do, and hiding the tag when the body is out of view. `ui-159` (2026-11-23) took the recommended default again: the wording is now *Red area: space kept free around Bolt / screw 1, not a real part* and the tag is still a fixed line. A fresh cold read rated it PARTIAL: the words are plain but nothing ties the tag to the red shape, and "space kept free" is still a little loose.

**Options:**
- **Keep the fixed line for now (Recommended):** the smaller, reversible change; the wording is done (`ui-159`).
- **Anchor it to the body:** an M task with a render-path check.

**If deferred:** nothing changes.

**Answer:** question

#### Q116 · Keep the three io-040 assumptions: ASCII STL only, the document's name before the file name, notes published as literal Markdown?

**Question:** `io-040` lets an agent stage a gist's name and extra files. Keep how I resolved the open points?

**Background:** The Gist API takes file content as a JSON string, so a 3MF, a binary STL or a PNG cannot be published (`docs/decisions/gist-storage.md`). I assumed: (1) a staged STL is **ASCII STL** (about 5× the binary size) and there is no 3MF or picture kind; (2) the Name the Share sheet starts from is the typed name, then the gist's own title on Update, then the agent's `set_project_name`, then the saved file name, and it never renames a file; (3) a staged note is published as Markdown with HTML made literal and every `@` broken, so it cannot ping anyone.

**Options:**
- **Keep them (Recommended):** the smaller, reversible reading, and the same escaping the README uses.
- **File a follow-up for a picture or 3MF:** needs a git push path or a base64 sidecar; an M-size task.

**If deferred:** nothing changes.

**Answer:** question

#### Q115 · Is it acceptable that an older WarpCad build refuses a variable that has a description?

**Question:** `ui-157` added an optional `description` to `var.define` and `var.derive` records. A build from before it checks each variable record's keys against a fixed list, so it flags a record carrying `description` as malformed and does not define that variable (anything bound to it then shows as broken). Files only carry `description` once someone writes one with the new build, and the installed app updates itself, but a file shared with someone on an old cached build would open with those variables missing. Keep the addition as it is, or bump the project-file version (`data-011`) so an old build refuses the whole file by name instead?

**Background:** Assumed keep as is. A version bump would make every new build's files unreadable by older builds even when no variable has a description, which costs more than the narrow case it protects. The behaviour is recorded in `docs/decisions/project-variables.md`.

**Options:**
1. **Keep as is (Recommended)**: description is opt-in; an old build shows the affected variables as missing.
2. **Bump the project-file version**: an old build refuses the file clearly, for every file.
3. **Explain more**
4. **Defer**

**If deferred:** it stays as is.

**Answer:** question

#### Q114 · Is the amber "is empty" note plus the existing refusal enough for an emptied Subtract in Export?

**Question:** `io-039` could not reproduce a silent Export on a Subtract the cutter swallowed whole (a 32k scan or a box, imported as mm, nine projects): the red refusal *Cannot export "Subtract 1": it has no triangles* already shows and nothing downloads. So it added an amber line when the panel opens, *"Subtract 1" is empty — nothing is left of it, so it cannot be exported*, and left Export enabled so pressing it gives the red line. Keep that?

**Background:** Assumed yes. The finding's expected result was either a note or a refusal, and both now exist. If you still see a silent press, send the exact steps and file: the path this drive did not hit is then the real bug. Q91 asks the related question of a toast at Subtract time.

**Options:**
1. **Keep note plus refusal (Recommended)**: it says so before and after the press.
2. **Also dim Export when a body is empty**: stricter, but then the reason has to be the dimmed button's.
3. **Explain more**
4. **Defer**

**If deferred:** both lines stay.

**Answer:** question

#### Q113 · Should both Re-link buttons (History row and Inspector box) be the solid blue primary button?

**Question:** `ui-154` made the Inspector's amber "1 step is broken" box use the same solid blue **Re-link…** button as the History row's **Re-link**, because a fresh reader had rated the solid-against-outlined difference as two names for one repair. Every other Inspector banner button is the plain outlined style, so the broken-step box is now the one place in the Inspector with a solid blue button.

**Background:** Assumed yes. The finding asked for one variant in both places and named primary; the repair is the one action the amber box exists to offer. It is a one-word change (`variant="primary"` in `DependentsBanner.vue`) to undo.

**Options:**
1. **Keep both primary (Recommended)**: one repair, one look.
2. **Make both outlined**: quieter, but the row's button was made primary on purpose so a phone user finds it.
3. **Explain more**
4. **Defer**

**If deferred:** both stay primary.

**Answer:** question

#### Q112 · May the navigation chrome's mode buttons be 44 px tall with 12 px gaps, and the phone's Operations toolbar one column wider?

**Question:** `ui-149` makes Orbit, Pan, Select and the gear a real 44 px tall with 12 px between them, so a fingertip scattered around one fires a different control on 0.5 to 1.5 % of taps (it was 1.5 to 7 %; the aim is 2 %). The chrome is 14 px taller and about 20 px wider at 390 px (178 by 211, was 164 by 189 to 196). To keep the Operations toolbar clear of it (`ui-043`), the toolbar at phone width now reserves 150 px for the gizmo instead of 184 px, so it is 216 px wide with five buttons to a row and three rows instead of four. The `ui-084` pad limits moved from 166 by 196 to 179 by 212. Keep that?

**Background:** Assumed yes. The finding authorised moving the `ui-084` limits and asked for the height to be found elsewhere; the toolbar's extra width still ends about 50 px short of the gizmo. A 6 px gap left the middle buttons at 3.75 to 4.75 % wrong, so 12 px was needed. Re-measured 2026-12-05 (390x844 WebKit): Orbit, Pan and Select are 40x44 px and the gear 44x44; the Operations toolbar is 216 px wide, five buttons to a row in three rows. The gizmo beside it is now the 96 px box of the view cube (`ui-158`), not the 106 px triad this first described.

**Options:**
1. **Keep the 44 px row and the wider toolbar (Recommended)**: meets the 2 % aim with every budget green.
2. **Go back to 30 px buttons with the invisible hit area**: shorter cluster, 4 to 8 % wrong taps.
3. **Explain more**
4. **Defer**

**If deferred:** the 44 px row stands.

**Answer:** question

#### Q110 · May a dimension label step off its line so a gizmo ring does not cross its digits?

**Question:** `ui-147` keeps each dimension number ("50 mm", "40 mm") clear of the gizmo's rotate rings and arrows. When a ring would run through the digits, the number moves to the other side of its dimension line, slides along it, or (if nothing along the line is clear) sits up to about 84 px from the line, while the line and arrowheads stay put. A label already clear never moves. Keep a number that can sit a little away from its line, over a number that sits on its line with a ring through it?

**Background:** Assumed yes. The finding offered two routes, moving the label or drawing it above the gizmo layer; moving was taken because a ring drawn under a halo still reads as a cut number. A body that fills the phone screen has rings larger than the viewport, and then the label takes the least-crossed spot and may still be crossed. The number jumps between spots as you orbit, since each spot is chosen fresh per frame.

**Options:**
1. **Move the number off the ring (Recommended)**: the digits stay readable.
2. **Keep the number on its line**: a ring may cross it.
3. **Explain more**
4. **Defer**

**If deferred:** the number moves off the ring.

**Answer:** question

#### Q109 · Is the dense-model cut done when its 50 ms landing target is met on a real GPU but not headless?

**Question:** `core-085` asked that a whole-model Subtract of two copies of the `5036 RGB Matrix 2.5mm` 3MF never block the main thread for more than 16 ms at the click or 50 ms when the result lands. After the fix, in Chromium with the Mac's GPU, the click reads 14 ms (worst 17) and the landing 47 ms (worst 48), with no Long Tasks at either moment. In headless Chromium, which draws with a software rasteriser, the landing still reads about 110 ms. Most of that is the rasteriser drawing the 220,000-triangle result: a bare WebGL test of the same size takes 79 to 113 ms per frame there. Count the GPU numbers as meeting the target, and file the headless draw cost as its own finding?

**Background:** Assumed yes. Before the fix the same pair read 208 ms at the click and 119 ms at landing on the GPU, and 210 and 244 ms headless. The app's own work at landing is now about 30 ms (fold, mesh build, normals). Getting the headless number under 50 ms would mean drawing fewer vertices, for example an indexed mesh with flat shading in the material. That is a rendering change with a visual risk, so it is out of this task's scope. Update 2026-12-05: `core-085` was closed on 2026-11-19. `testing-050` (2026-12-04) then traced the headless frame cost to the software GPU's pixel read-back, with about no main-thread CPU, and took drawing out of the test's landing window (Q108). No separate headless-draw finding was ever filed.

**Options:**
1. **Count the GPU numbers, file the headless draw separately (Recommended)**: the TODO itself calls software-rasteriser numbers pessimistic.
2. **Keep core-085 open until headless is under 50 ms too**: this needs the rendering change above.
3. **Explain more**
4. **Defer**

**If deferred:** the GPU numbers count, and the headless draw is a separate finding.

**Answer:** question

#### Q108 · Should the dense-cut e2e test cut a Cube with the dense model, and time the landing without drawing it?

**Question:** `e2e/import-3mf.e2e.js` imports a generated dense 3MF (25 parts, 217,800 triangles), drops a Cube on it and subtracts the whole model from the Cube, on the laptop project of all three engines. It asserts under 50 ms of main-thread blocking at the click and under 90 ms when the result lands. Since `testing-050` the landing is timed with WebGL drawing switched off from the moment the result appears, because a software rasteriser's frame alone took 55 to 150 ms depending on load. So the test covers the app's own work and not the cost of drawing the frame. Keep it that way?

**Background:** Assumed yes. App's share at landing: about 30 ms alone, up to 60 ms with seven copies at once; a synchronous clone of the operands put there reads 270 to 337 ms and fails on all three engines. The drawing frame on a real GPU is measured by hand with `bench/evaluation-mainthread.mjs --only whole-model-cut --headed` (47 ms landing on 2026-11-19), and no automated test bounds it. The `core-085` TODO asked for the model to be imported twice and cut from itself; that 220,000-triangle case is in the same bench.

**Options:**
1. **Keep: Cube target, landing timed without drawing (Recommended)**: it still fails a blocking landing and no longer fails on the rasteriser under load.
2. **Time the frame too, with this one test run with no parallel neighbours**: needs a separate test pass, and the rasteriser still takes about 55 ms of the 90.
3. **Explain more**
4. **Defer**

**If deferred:** the test stays as written.

**Answer:** question

#### Q107 · Should the "another device" refusal say to update again, rather than to wait a minute?

**Question:** `io-038` proposed *Another device updated this gist a moment ago. Try again in a minute.* for an **Update gist** that could not take in another device's change in one tap. WarpCad remembers that change, and the very next **Update gist** merges it, so there is no need to wait. Use *Another device updated this gist a moment ago. Update gist again to merge its changes.*?

**Background:** Assumed yes (`src/core/gistMessages.js`, kind `missed-revision`). It reads like the existing GitHub-409 sentence, *This gist changed while it was being updated. Update again to merge those changes.* The refusal shows only when a third revision lands during the recovery, or when the recovery's read or merge fails (those show their own sentences).

**Options:**
1. **Say to update again (Recommended)**: accurate, since a retry works at once.
2. **Say to wait a minute**: the finding's wording. A retry works either way.
3. **Explain more**
4. **Defer**

**If deferred:** the "update again" wording stays.

**Answer:** question

#### Q106 · When Update gist finds it replaced another device's change, should it merge and write again by itself?

**Question:** If GitHub's read is stale even with the token, an **Update gist** write can land on top of a revision another device wrote a few seconds earlier. The write's reply shows this. `io-038` merges that revision in, read by its exact revision id, and writes again in the same tap: the person sees *Merged 1 step from the gist*, then *Gist updated*, and the gist's history gains two revisions instead of one. Keep that, rather than only refusing?

**Background:** Assumed yes. Refusing alone cannot recover the change: the gist would already hold this device's write, so a later Update reads it as this device's own revision and never merges the lost one. The missed revision is also remembered for this session, so if the recovery fails (offline, History previewing, a conflict), the next Update merges it first. After a reload that memory is gone, though the revision stays in the gist's history on GitHub. Whether the safety net ever fires depends on K7: if GitHub's authenticated read is fresh, it never does.

**Options:**
1. **Merge and write again by itself (Recommended)**: no lost edit and no extra tap. The cost is one extra revision in the gist's history.
2. **Refuse only, and merge on the next tap**: one revision per tap, but the person has to tap twice.
3. **Explain more**
4. **Defer**

**If deferred:** it merges and writes again by itself.

**Answer:** question

#### Q105 · Should the offset leave grown corners sharp?

**Question:** `ai-049`'s `modify.offset` moves every face by one distance and keeps each corner sharp, where a true constant-distance offset would round every convex edge of a grown part. Keep corners sharp?

**Background:** Assumed yes: a clearance cutter for a printed part wants the same corner the part has, and `@jscad/modeling`'s `expand` (which rounds) was rejected for this reason (`docs/decisions/geometry-kernel.md`, "Offsetting a solid"). On a sphere or a cone tip the corner is approximate.

**Options:**
1. **Keep corners sharp (Recommended)**: matches the part's own corners.
2. **Round grown corners**: a true offset, but a clearance cutter no longer has the part's corners.
3. **Explain more**
4. **Defer**

**If deferred:** corners stay sharp.

**Answer:** question

#### Q104 · Should a group be offset part by part, with holes going the other way?

**Question:** `modify.offset` on a group moves every face of every part by the distance, so a hole through a part gets smaller when the offset is positive (its faces point into the hole). Keep this?

**Background:** Assumed yes: it is what "every face moves outward from the material" means, and a positive offset on a plate with a bore makes a cutter that fits a bigger plate. The other reading (grow the outline only) needs a way to tell a hole from a pocket.

**Options:**
1. **Part by part, holes the other way (Recommended)**: the geometric offset.
2. **Outline only**: holes keep their size.
3. **Explain more**
4. **Defer**

**If deferred:** parts offset one by one, holes shrink on growth.

**Answer:** question

#### Q103 · Should offset refuse two opposed faces in one plane rather than handle them?

**Question:** `modify.offset` refuses a corner where two faces in one plane face opposite ways (a part flush with another's face and running past it, like the Pi's AV jack barrel under its block). Keep refusing, or build handling for it?

**Background:** Assumed refuse: any distance would have to move that corner both ways, so there is no single right answer, and `add-clearances` falls back to `modify.enlarge`, which still works for boxes and cylinders. Handling it needs a rule for which face wins.

**Options:**
1. **Keep refusing (Recommended)**: honest, with a fallback.
2. **File a task to handle it**: needs a rule for which face wins.
3. **Explain more**
4. **Defer**

**If deferred:** it stays refused.

**Answer:** question

#### Q102 · Is a 0.53 mm lid tongue on a 2 mm enclosure wall acceptable?

**Question:** `ai-048` lets `splitWithJoint` put a tongue in a 2 mm shell wall by sizing it from the wall: a 0.53 mm rib with 0.53 mm walls either side, one printed line. It only locates the lid. Keep this, or require a thicker wall for a tongue?

**Background:** Assumed yes: the other readings (refusing under 3.8 mm) leave the default enclosure with no joint, which Q3 asked to fix. Not test-printed. A wall under 1.9 mm is still refused. The `create-enclosure` skill was not re-run with `claude -p` (the warpcad MCP server was down); the kernel was driven directly on a Pi-sized shell with ports.

**Options:**
1. **Keep it (Recommended)**: thin lip, lid locates itself.
2. **Require 3.8 mm walls**: sturdier ribs, but the 2 mm default has no joint.
3. **Explain more**
4. **Defer**

#### Q101 · Keep a Raspberry Pi in the scene after you cut a port opening with its keep-out?

**Question:** `ai-047` made a Subtract with only a Pi's `clearance-*` keep-outs leave the Pi in the scene, like its mounting holes (before, it was used up). Keep this?

**Background:** Assumed yes, because the owner asked for keep-out cuts in Q3 and one Pi then cuts every port. It changes the Operations toolbar too: `ui-040`'s case cut no longer removes the Pi. Saved projects are unaffected. The `create-enclosure` skill was not re-driven with `claude -p --model haiku` (the warpcad MCP server was down).

**Options:**
1. **Keep it (Recommended)**: the Pi stays, one Pi cuts every port.
2. **Revert**: restore the Pi being used up and keep cutter bodies.
3. **Explain more**
4. **Defer**

#### Q100 · Should the camera zoom in on a small part you just dropped?

**Question:** `ui-130` fixed the dimension labels and the ring cue but not item 1: an M4 Nut drops 18 px wide at the default camera. Keep the camera where it is, or zoom to frame a small dropped part?

**Background:** The docs promise the camera stays where it was after a drop (`docs/viewport-navigation.md`, `docs/mobile.md`), and a zoom would move every later drop's frame too. A part under about 24 px across is below WCAG 2.5.8's target size and well under the 44 px touch size, so a finger cannot easily select it.

**Options:**
- **Keep the camera (Recommended):** nothing moves unasked; the user can zoom with the pad or pinch.
- **Zoom only when the dropped part projects under 24 px:** a small, bounded reframe. An M-size task with a phone check and a docs change.
- **Always frame the dropped part:** the camera follows every drop; changes a documented promise.

**If deferred:** the camera stays where it is.

#### Q99 · Rename the History chip `via mcp` to a plain phrase?

**Question:** `ai-039` kept `via mcp`, `via ai` and `via webmcp` as they are. The cold readers called `via mcp` a developer term; rename it to *via an external tool (MCP)*?

**Background:** Done: an unrecognised origin reads *via unknown source* and a merge reads *via a merge*. Renaming `via mcp` touches about 30 quoted copies (`docs/mcp.md`, `docs/README.md`, `docs/design-intent.md`, `docs/merging.md`, five docs specs, four e2e specs) and widens a chip that already wraps at 390 px. The docs define MCP on first use.

**Options:**
- **Keep `via mcp` (Recommended):** the docs explain it, and the chip is the same word the Assistant header's *MCP agent* uses.
- **Rename it:** an S-M task: one string, 30 quoted copies and a phone-width check.

**If deferred:** nothing changes.

#### Q95 · Keep the home page on manual deploys, with a release-checklist step?

**Question:** `build-039` assumed you want to keep manual-only deploys of `warpcad.com` (your `b3c72b6` choice); keep that?

**Background:** The home page's Help links come from the app's live `help/index.json` when its `pages` workflow runs, and nothing runs it after a release. `native-apps` and `import` were missing for that reason. I took the option that respects your choice: file those two pages into `docs-groups.json`, fix the README, and add "run the home page's `pages` workflow" to `docs/decisions/release.md`.

**Options:**
- **Keep manual deploys (Recommended):** no token, no cost; the step can be forgotten, so the gap can come back after a release.
- **Restore a daily `schedule`:** the page never goes stale; one cheap build a day (the workflow runs no tests now).
- **Dispatch it from the app's Release workflow:** automatic, but needs a token with access to the other repository.

**If deferred:** manual deploys stay. They did on 2026-12-18: warpcad.github.io `build-045` added a release check instead of a `schedule` (that repository's `TODO/OWNER.md` Q226).

#### Q94 · Keep the spacing snap I chose when `ui-123` put padding and gap on tokens?

**Question:** Padding and gap values off the `--space-1…8` scale were snapped; keep that?

**Background:** 10px (117 uses) and 14px (20 uses) got two new half steps, `--space-4h` and `--space-5h`, so they did not move. Rarer values snapped to the nearest step: 1px to 2px, 3px to 4px, 5/7px to 6px, 9px to 8px, 13px to 12px, 18px to 16px, 20/22/28px to 24px, 34px to 32px (44 declarations, 1 to 4px each). 83 screenshots were regenerated: 54 docs pictures and 29 layout baselines (`git show --stat` on the `ui-123` commit lists them). Margin is not guarded.

**Options:**
- **Keep the snap (Recommended):** a 1 to 4px shift in 44 places, and every picture was regenerated and re-checked on all engines.
- **Restore exact pixels:** add tokens for each odd value. About ten more tokens, which defeats the scale.

**If deferred:** nothing changes.

**Answer:** question

#### Q16 · Does a `capture_view` picture read well enough, and is the Bolt's single colour misleading? (`ai-007` #1 and #2)

**Question:** Keep `capture_view` as it is (faint grid, one colour per body), or change it?

**Background:** Look at `TODO/owner-media/testing-044-ai-007.png`, a real `capture_view` (iso, 768 x 576) of an M10 hex bolt, 40 mm long, and a 30 x 30 x 20 mm block, made 2026-11-17 over the live bridge. Row #1: the grid shows only as faint lines toward the far edge of the frame and nothing under the bodies; the bodies read plainly, with shaded faces, so the model can tell what it built and roughly where. Row #2: the Bolt is drawn in one blue, while on screen its head and thread are two greys; a picture of a composite loses the recipe's per-part colours. The model uses the picture to judge shape and placement, and measures with `measure` and `describe_body` for sizes, so neither looks harmful.

**Fresh reader, 2026-12-05 (`testing-057`):** one new Sonnet agent was shown only the picture, told to judge from the pixels and not told what was expected. It named both bodies and where they sit (a bolt-like cylinder on a hexagon, left; a box, front right) and judged the picture good enough to check which shapes exist and their rough arrangement, not sizes, exact placement or contact with the ground. On the grid: it shows only in the top strip, "reads like a distant ceiling or horizon", and the reader could not tell whether the bodies rest on it. On the Bolt: it could not tell whether the cylinder and the hexagon are one solid or two bodies, since both are one colour with no edge lines. No commit has touched the capture, scene or grid code since the picture was made. One model reader, not a person.

**Options:**
- **Keep it, change nothing (Recommended):** both are cosmetic for the model's job; the cost of drawing the grid heavier is a busier picture, and per-part colours need the capture path to read recipe colours.
- **File a follow-up:** draw the grid a little heavier, and draw a composite's per-part colours. An S-size task each.

**If deferred:** nothing changes; `ai-007` #1 and #2 stay `Owner`.

**Answer:** question

#### Q17 · Does the History note icon read as "why this step exists"? (`ai-003` #3)

**Question:** Is the small document icon at the end of a History row clear enough without its tooltip?

**Background:** Look at `TODO/owner-media/testing-044-ai-003.png`: History with two steps, *Cube 1 — placed* (made by hand) and *Sphere 1 — placed* (made over MCP). Only the second has the icon, a small page with lines, after the `via mcp` chip. That the hand-made row has none is by design: the icon is drawn only when a step carries design intent (the request and the model's reason). The tooltip, and the screen-reader label, read *Why this step exists*, but touch has no hover. The `via mcp` chip beside it already says the step came from an agent.

**Fresh reader, 2026-12-05 (`testing-057`):** one new Sonnet agent was shown only the picture, told to assume touch with no tooltips and not told what the icon is. First guess for the page icon: it opens a note attached to the step, "most likely the prompt, instruction or description the agent gave", at low to medium confidence, leaning on the `via mcp` chip beside it. It was not sure the icon is a button rather than a "has notes" mark, and said `via mcp` would mean nothing to someone who does not know the term. The icon's drawing is unchanged since `ai-003`; `ui-167` has since added an open-state look, which this closed row does not show. One model reader, not a person, and one that may have had the project instructions (which mention design intent) in its context.

**Options:**
- **Keep the icon (Recommended):** the glyph is a conventional "note" and sits next to the `via mcp` chip, which gives it its context; the row expands on tap and shows the words.
- **Add a visible word:** *Why* next to the icon, on touch widths at least. An S-size task.

**If deferred:** nothing changes; `ai-003` #3 stays `Owner`.

**Answer:** question

#### Q202 · Keep the Tilt test's own choices (ui-177)?

**Question:** Keep what `ui-177` assumed: a positive angle always lifts the part; the marks under the slider are one red bar for each stretch of angles where anything is hit (the line above names the parts); **Include plug clearance** adds only the `clearance-*` zones, not other hidden parts such as mounting holes; and a tap between a thin wall's two edges takes the outside one? Assumed yes for now.

**Background:** With one bar per part, tilting the wrong way (which pushes a case down into the board) stacked about twenty bars on top of each other.

**Options:**
- **Keep all of it (Recommended):** no work.
- **Change one:** say which in Other; a small follow-up task changes it.
- **Explain more**

#### Q203 · Should the Tilt slider stop at 0° on the side that pushes the part into what is under it (ui-177)?

**Question:** The slider runs from -45° to 45°, as the task asked. One side lifts the part; the other pushes it into whatever is below, so that side is mostly red. Keep both sides?

**Background:** The test does not know which way is "off the board": it picks the positive direction as the one that lifts. A part tilted about a top edge has no impossible side.

**Options:**
- **Keep -45° to 45° (Recommended):** no work.
- **0° to 45° only:** a small follow-up task; a "Flip" button covers the other way.
- **Explain more**

#### Q204 · Should Overlap stay open while you pick one of the checked parts to move it (ui-176)?

**Question:** Keep it: the Overlap list stays open when the selection narrows to one of the parts being checked, so you can pick the case alone, move it, and watch the red change. Selecting anything else, or nothing, closes it. Assumed yes for now.

**Background:** The task said a selection change clears the red. Taken literally, the live update could never happen, because the move arrows and the position fields need a single selection.

**Options:**
- **Keep it (Recommended):** no work.
- **Close on any selection change:** a small follow-up task; you would tap **Overlap** again after each move.
- **Explain more**

#### Q205 · Is it right that Overlap takes Mirror's place on the phone toolbar once two are selected (ui-176)?

**Question:** On a phone and tablet the toolbar shows icons only, and a sixteenth button would add a row under the view controls. So **⧉ Overlap** appears where **Mirror** was once two parts are selected (Mirror needs exactly one, so it cannot be used then). Keep it? Assumed yes for now.

**Background:** Tilt test and Hinge between already share one place the same way. On a laptop both buttons are always shown.

**Options:**
- **Keep it (Recommended):** no work.
- **Put it in an overflow menu:** a follow-up task that adds one to the phone toolbar.
- **Explain more**

#### Q206 · Should Show collisions ignore the hidden space a plug needs (ui-178)?

**Question:** **Show collisions** turns red only where solid parts meet. Moving a case wall into the space in front of a Pi's Ethernet jack, where the cable goes, shows nothing; **Overlap** with **Include clearance zones** does report it. Keep it that way? Assumed yes for now.

**Background:** The hidden `clearance-*` zones are large keep-out boxes around every socket. Counting them would turn a board red for shapes that are only near it.

**Options:**
- **Solid parts only (Recommended):** no work.
- **Count clearance zones too:** a small follow-up task, with the zone drawn see-through red and named "plug clearance".
- **Explain more**

#### Q207 · Is it worth making the quick tilt check faster with every body shown (perf-010)?

**Question:** While you drag the Tilt test's slider on your Pi case project with all eight other bodies shown, each quick answer takes about 30 ms, and 35 to 40 ms one time in twenty; the target was under 30 ms. With only the Pi shown it is under 15 ms. Leave it as it is? Assumed yes for now.

**Background:** `perf-009` fixed the answer shown when the slider is let go (now 36 to 39 ms, was 125 to 138). The rest needs changes inside or around the geometry library's boolean. The tick marks under the slider also stay slow with everything shown (27 to 30 s), for the same reason.

**Options:**
- **Leave it (Recommended):** no work. Hide the bodies you are not testing if the slider lags.
- **Do it:** `perf-010` joins the queue, an Opus task inside the geometry code.
- **Explain more**

**Answer:** question

#### Q262 · Should the phone Help sheet keep covering the header (ui-189)?

**Question:** Assumed yes: on a phone the Help sheet still covers the app's header, and now starts 8 px below the status bar and Dynamic Island instead of 8 px from the top of the screen. Keep that?

**Background:** `ui-189` moved the other overlays (toasts, dialogs, operation popovers, the tablet and laptop Help sheet) below the header. The phone Help sheet has always been full screen over the header for reading room; moving it below would cost about 52 px of text. Its close button is clear of the status bar either way.

**Options:**
- **Keep it (Recommended):** no work.
- **Put it below the header too:** an XS follow-up in `HelpSheet.vue`.
- **Explain more**

**Answer:** question

#### Q335 · Keep how much of the view Half covers in a short window (ui-236)?

**Question:** So that the message box and **Send** fit, **Half** is now at least 256 px tall in a tablet-width window under 700 px high. Assumed that is right even on a phone held sideways, where it leaves 81 px of 3D view. Keep that?

**Background:** At 844 x 390, Half used to be 140 px with **Send** off the screen, leaving 197 px of view; it is now 256 px, leaving 81 px (20 px with the offline strip up, until **OK**). **Fold** leaves 276 px. At 820 x 600 Half leaves 291 px, or 235 px with the **Connect an agent** row. Half also leaves **Key and model…** to **Tall** there.

**Options:**
- **Keep it (Recommended):** no work.
- **A smaller Half on a sideways phone:** more view; **Undo AI turn** and the conversation are reached by scrolling the sheet.
- **Explain more**

**If deferred:** it stays as built.

**Answer:** question

### Q-group: Sketch editor

17 decisions from `testing-033`, each with the recommendation first. `/owner` offers **Accept all recommendations** for this group.

#### Q18 · Should Cancel ask before discarding a traced draft on a phone?

**Question:** After Finish on a phone, should Cancel ask first when the draft holds traced outlines?

**Background:** At 390 x 844 the Sketch toolbar returns over the top of the canvas (to y 223) after Finish, and a finger aimed at a top point of the traced Solid pressed Cancel and discarded the whole traced draft in one tap (`sketch-004` #3).

**Options:**
- **Ask before discarding traced outlines (Recommended):** a confirm on Cancel only when the draft holds a traced outline protects the user's work and touches nothing else. An S-size task.
- **Frame the traced outline clear of the toolbar:** fixes the cause but changes the camera after every Finish.

**If deferred:** nothing changes; `sketch-004` #3 stay `Owner`.

**Answer:** question

#### Q19 · Should arming Auto-trace or Set scale fold an already-open Inspector sheet on a phone?

**Question:** Leave the Inspector sheet alone, or fold it when an image tool is armed?

**Background:** At phone width the Slices sheet steps aside while Auto-trace or Set scale is armed (77 % reachable canvas), but an Inspector sheet that was already expanded stays up and cuts reachable canvas to 56 %, under the 69 % floor. The drive got there by a stray gesture (`sketch-004` #4).

**Options:**
- **Leave it (Recommended):** nothing shows people land in this state, and the user opened that sheet on purpose.
- **Fold the Inspector sheet when an image tool is armed:** matches how the Slices sheet behaves. An S-size task.

**If deferred:** nothing changes; `sketch-004` #4 stay `Owner`.

**Answer:** question

#### Q20 · Is the Slices sheet disappearing while Set scale is armed clear enough?

**Question:** Keep the Slices sheet hidden while Set scale is armed, with the length field in the top banner?

**Background:** The spec said the sheet "collapses to its header". The header alone measured 67 % reachable canvas against the 69 % floor, 77 % without it. The length field sits in the top banner at every size (`sketch-003` #2).

**Options:**
- **Keep it hidden (Recommended):** it is the only layout that clears the 69 % floor; the banner states what is armed.
- **Collapse to the header as the spec said:** follows the spec but fails the floor by 2 points.

**If deferred:** nothing changes; `sketch-003` #2 stay `Owner`.

**Answer:** question

#### Q21 · Should a reference photo have its own History row?

**Question:** Keep the photo as its own History row (not editable there, suppress hides it)?

**Background:** The photo shows in History as *Reference image 1400 x 1000 px*; suppressing it hides the photo and its slice says *switched off in History* (`sketch-003` #3).

**Options:**
- **Keep the row (Recommended):** it is a real document step, so hiding it would break the rule that History shows everything that changes the project.
- **Hide photo rows from History:** less clutter, but a suppressed photo would have no way back.

**If deferred:** nothing changes; `sketch-003` #3 stay `Owner`.

**Answer:** question

#### Q22 · Should the Sketch toolbar stop covering the top of the canvas once a Line chain is live?

**Question:** Keep the growing toolbar at laptop size, or change it?

**Background:** Pre-existing, found by the drive: once a Line chain is live, the Finish / Undo-point row covers the top ~50 px of the canvas, so a photo's top edge cannot be clicked until you zoom or pan (`sketch-003` #4). Re-measured 2026-12-05 (Chromium 1440x900, production build): at rest the Sketch toolbar already wraps **Cancel** to a second row and is 127 px tall; with a chain live it is 194 px and covers about the top 205 px of the 3D view.

**Options:**
- **Leave it for now (Recommended):** zoom and pan clear it, and `sketch-004` #3 above may change the toolbar anyway; decide both together later.
- **File a follow-up:** grow the toolbar sideways, or open the editor with the origin lower. An S-size task.

**If deferred:** nothing changes; `sketch-003` #4 stay `Owner`.

**Answer:** question

#### Q23 · Should a Circle's rim stop snapping to a circle it shares a centre with?

**Question:** Keep the 12 px snap pull, or stop concentric circles snapping to each other's rim?

**Background:** At the opening zoom 12 px is about 5 mm. Drawing the docs' tube without Shift (an r20 circle, then an r15 one from the same centre), the second circle's rim jumps onto the first until you release about 1 mm further in or turn Snap off (`sketch-007` #1).

**Options:**
- **Stop a Circle's rim snapping to a concentric circle (Recommended):** it removes the case that actually misleads and leaves the pull as is. An S-size task.
- **Keep 12 px as it is:** no change; Shift or Snap off already works around it.

**If deferred:** nothing changes; `sketch-007` #1 stay `Owner`.

**Answer:** question

#### Q24 · Should cancelling a Line with Esc-twice show a toast?

**Question:** Add a "Line discarded" cue when the second Esc cancels a line?

**Background:** A second Esc within 0.9 s of the one that finished a line cancels it, and nothing on screen says so (`sketch-006` #3). Undo point does not bring back a discarded line.

**Options:**
- **Add a short "Line discarded" toast (Recommended):** cheap, and a silent discard is the surprising kind. An XS task.
- **Leave it:** the 0.9 s window makes an accidental double Esc unlikely.

**If deferred:** nothing changes; `sketch-006` #3 stay `Owner`.

**Answer:** question

#### Q25 · Should Offset X/Y and Twist share one compact row in the Slices card?

**Question:** Put Offset X/Y and Twist on one row so Add image and Set scale stay above the fold at laptop height?

**Background:** On a 900 px tall laptop the Slices card is taller, so **Add image…** and **Set scale** sit below its fold and need a scroll inside the card (`sketch-008` #2). Re-checked 2026-12-05 at 1440x900: with two slices and a photo, **Add image…** is still below the visible part of the card.

**Options:**
- **Put them on one compact row (Recommended):** it recovers the height with no feature lost. An S-size task.
- **Leave the card as it is:** the scroll inside the card works, just less discoverable.

**If deferred:** nothing changes; `sketch-008` #2 stay `Owner`.

**Answer:** question

#### Q26 · Should the point-grab targets shrink on dense outlines?

**Question:** Keep the nearest-dot grab on a 32-dot circle, or shrink the targets when dots are close?

**Background:** On a ~20 mm circle at normal zoom (32 dots ~10 px apart), a near-miss inside the ring pulled a neighbouring point inward and briefly made the outline cross itself (WebKit drive). The status line said so and Simplify fixed it (`sketch-002` #2).

**Options:**
- **Leave it (Recommended):** the app says what happened and offers the fix; Undo is one tap. Revisit if a user reports it.
- **Shrink grab targets when dots are closer than about 12 px:** prevents the near-miss. An S-size task.

**If deferred:** nothing changes; `sketch-002` #2 stay `Owner`.

**Answer:** question

#### Q27 · Should the phone status line for a picked point be shortened?

**Question:** Shorten "… 3 points · point 1 selected" so it fits on one line at 390 px?

**Background:** At 390 px the status line wraps to two lines with a point picked; the toolbar is 178 px tall and reachable canvas measures exactly 69 %, the floor, with no slack (`sketch-002` #3).

**Options:**
- **Shorten the text, for example "· pt 1" (Recommended):** it gives back a line of height before the next toolbar addition. An XS task.
- **Leave it:** it passes the floor today.

**If deferred:** nothing changes; `sketch-002` #3 stay `Owner`.

**Answer:** question

#### Q28 · Is the Sketch row after Tube in Primitives, opening the editor on drop, right?

**Question:** Keep the Sketch row after Tube, with a drop opening the editor and Cancel leaving no body?

**Background:** Observed 2026-11-07 in headless Chromium at 1440 x 900: the row sits after Tube and the drop opens the editor with Done and Cancel; Cancel leaves no sketch (`sketch-001` #1).

**Options:**
- **Keep it (Recommended):** it works as described and matches the rule that geometry is placed in the 3D view.
- **Move or rename the row:** file a follow-up with the place you want.

**If deferred:** nothing changes; `sketch-001` #1 stay `Owner`.

**Answer:** question

#### Q29 · Do you want double-click on a sketch body to edit it?

**Question:** Build double-click or double-tap as an Edit sketch shortcut?

**Background:** Not built. Only the Inspector's Edit sketch exists (`sketch-001` #2).

**Options:**
- **Do not build it now (Recommended):** the Inspector control works; add the shortcut when someone asks.
- **Build it:** a double-tap on touch collides with zoom gestures, so it needs care. An M-size task.

**If deferred:** nothing changes; `sketch-001` #2 stay `Owner`.

**Answer:** question

#### Q30 · Is "Loft needs exactly one Solid and no Holes per slice" acceptable for v1?

**Question:** Keep the v1 Loft limit (one Solid outline, no Holes per slice; cut holes afterwards with Subtract)?

**Background:** This is the implementer's default from `sketch-001` (#3).

**Options:**
- **Keep it (Recommended):** a refusal is clear and Subtract covers the need.
- **Allow Holes in a Loft:** larger kernel work; file it when a model needs it.

**If deferred:** nothing changes; `sketch-001` #3 stay `Owner`.

**Answer:** question

#### Q31 · Should the nav chrome fold to the ✥ toggle while editing on a narrow viewport?

**Question:** Keep the nav chrome folded to ✥ at narrow widths while a sketch is open, even with no sheet open?

**Background:** It extends `ui-046` and is what keeps the resting editor's reachable canvas at or above 69 % (67 % to 76 % at 390 px) (`sketch-001` #4).

**Options:**
- **Keep it (Recommended):** it is the measured way to stay above the floor.
- **Show the full chrome:** the editor would drop below the floor at 390 px.

**If deferred:** nothing changes; `sketch-001` #4 stay `Owner`.

**Answer:** question

#### Q32 · Is the phone sheet's whole-canvas reachability of 47-57 % acceptable?

**Question:** Accept the literal shortfall against 69 % with the Slices/Extrude sheet open, since the area round the origin stays 100 % reachable?

**Background:** With the sheet open the phone's whole-canvas reachability is 47-57 % (tablet 64-74 %). The test asserts the area round the origin instead (`sketch-001` #5).

**Options:**
- **Accept it (Recommended):** the sheet is open on purpose and the drawing area stays reachable.
- **Make the sheet smaller or collapsible:** a layout task for each width.

**If deferred:** nothing changes; `sketch-001` #5 stay `Owner`.

**Answer:** question

#### Q33 · Are the sketch editor's starting defaults right?

**Question:** Keep the starting defaults: Polygon 6 sides, new slice 50 mm above the highest, Linear 10 mm, Revolve 360 degrees / 32 segments, Helical pitch 10 mm x 2 turns, Outline wall 2 mm x 10 mm?

**Background:** These are the implementer's defaults (`sketch-001` #6); the user changes any of them in the sheet.

**Options:**
- **Keep them (Recommended):** each is a one-line change later and none loses work.
- **Change a default:** say which in Other.

**If deferred:** nothing changes; `sketch-001` #6 stay `Owner`.

**Answer:** question

#### Q34 · Is it right that Undo/Redo and Delete are off while the sketch editor is open?

**Question:** Keep Undo, Redo and Delete off while a sketch is open, and drop old `sketch.line` records on load with a warning?

**Background:** The draft is not in the document until Done. Observed 2026-11-07: Undo and Redo are disabled while the editor is open and after Cancel. Migration on load was not tested (`sketch-001` #7).

**Options:**
- **Keep it (Recommended):** the spec said no migration, and Cancel leaves the document untouched.
- **Migrate old sketch.line records:** a data task with no known project that needs it.

**If deferred:** nothing changes; `sketch-001` #7 stay `Owner`.

**Answer:** question

### Q-group: Repeat, groups and parts

6 of 7 decisions from `testing-033` still open, each with the recommendation first. `/owner` offers **Accept all recommendations** for this group.

#### Q36 · Should Repeat on a Group's sub-part need a numbered name family?

**Question:** Leave Repeat enabled on a Group's sub-part, which has no name family like `hole1`?

**Background:** Repeat is enabled there and seeds on a member with no name family. Harmless so far (`ui-069` #4).

**Options:**
- **Leave it (Recommended):** nothing breaks and no one has asked for the rule.
- **Require a numbered family:** refuses a case that works today.

**If deferred:** nothing changes; `ui-069` #4 stay `Owner`.

**Answer:** question

#### Q37 · Should copies carry the Assistant's step, or only the original?

**Question:** Keep "Bolt 1 keeps the Assistant's step, the copies do not"?

**Background:** The spec's Problem says "let Apply copy it"; its Proposed fix and Testing say the step is left out of every copy. The second shipped (`core-063` #1).

**Options:**
- **Keep what shipped (Recommended):** it is built, tested and the safer reading.
- **Make the copies carry it:** a behaviour change in Repeat.

**If deferred:** nothing changes; `core-063` #1 stay `Owner`.

**Answer:** question

#### Q38 · Should the HAT's, Camera Module's and touch screens' mounting holes keep their part on Subtract, as the Pi's do?

**Question:** Extend `DRILL_PARTS` to those ops?

**Background:** Of the boards, only the Pi keeps its part when used to Subtract: its holes and, since `ai-047`, its `clearance-*` keep-outs. Thread cutters and hinges keep theirs too (`core-074`, `core-095`). The HAT, Camera Module and touch screens use their part up, as do the Ethernet jack and a bolt's `tap` (text corrected 2026-12-05). One line per op in `src/core/kernel/registry.js` switches one on (`core-064` #1).

**Options:**
- **Extend it to the HAT, camera and touch-screen mounting holes (Recommended):** it makes mounting holes behave the same across boards. An S-size task.
- **Leave it as is:** only the Pi behaves this way, which is inconsistent.

**If deferred:** nothing changes; `core-064` #1 stay `Owner`.

**Answer:** question

#### Q39 · Keep Repeat refusing a source whose steps include a Subtract?

**Question:** Keep the refusal ("a repeat would copy the whole of <body> once per target")?

**Background:** It is not reachable from the UI today. It exists so a kept Pi cannot make Repeat add one whole extra plate per hole (`core-064` #3).

**Options:**
- **Keep it (Recommended):** it prevents a wrong result and costs nothing.
- **Drop it:** accepts the extra-plate case.

**If deferred:** nothing changes; `core-064` #3 stay `Owner`.

**Answer:** question

#### Q40 · Should Enlarge and Fit carry snapped parts like the Inspector's Size field does?

**Question:** File a follow-up so Enlarge and Fit move snapped parts, or keep the page note?

**Background:** With a lug snapped to a plate's top, Enlarge Z +16 (and Fit Z 24) left the lug at Z 8, buried in the plate; typing the same size in the Inspector's Size field moves the lug with it (`data-007`). `docs/resize-bisect.md` now says so (`docs-013` #1).

**Options:**
- **File a follow-up (Recommended):** two ways to do one action should give one result. An M-size task.
- **Keep the page note:** cheapest; the Inspector route works.

**If deferred:** nothing changes; `docs-013` #1 stay `Owner`.

**Answer:** question

#### Q41 · Is the popover hint enough when Mirror's plane position is blank on a symmetric shape?

**Question:** Keep only the hint, or warn on commit when Mirror would add an invisible copy on top of the original?

**Background:** A blank plane position on a symmetric shape adds a copy sitting exactly on the original (`ui-039` #2).

**Options:**
- **Keep the hint (Recommended):** Undo removes the copy and the result is visible in Objects.
- **Warn on commit:** an extra step for a rare case.

**If deferred:** nothing changes; `ui-039` #2 stay `Owner`.

**Answer:** question

### Q-group: Share, merge and the project file

10 decisions from `testing-033`, each with the recommendation first. `/owner` offers **Accept all recommendations** for this group.

#### Q42 · Does a phone need a persistent "Published" indicator?

**Question:** Add a dot on **File ▾** at 390 px when the project is published, or leave Share under File ▾ with no indicator?

**Background:** At 390 px Share is under File ▾ and the chip is hidden, so nothing shows that a project is published (`io-017` #3).

**Options:**
- **Leave it (Recommended):** publishing is a deliberate one-off and the Share sheet shows the state when opened.
- **Add a dot on File ▾:** a small badge; an S-size task.

**If deferred:** nothing changes; `io-017` #3 stay `Owner`.

**Answer:** question

#### Q43 · Is the "Published. Link copied" toast covering the Share title acceptable?

**Question:** Leave the toast over the sheet's Share title for about 4 s at tablet and laptop width?

**Background:** The toast covers the title while it is up (`io-017` #4).

**Options:**
- **Leave it (Recommended):** it is brief and the sheet's content is untouched.
- **Move the toast:** an S-size layout task.

**If deferred:** nothing changes; `io-017` #4 stay `Owner`.

**Answer:** question

#### Q44 · Is the "Saved to gist" toast covering the Operations toolbar acceptable?

**Question:** Leave the toast over part of the Operations toolbar (Chamfer, Enlarge) for a few seconds at 1440 px?

**Background:** It sits over the toolbar for a few seconds after Save as gist (`io-021` #1).

**Options:**
- **Leave it (Recommended):** transient, and the same toast position as the other toasts.
- **Move toasts elsewhere:** a layout change for every toast.

**If deferred:** nothing changes; `io-021` #1 stay `Owner`.

**Answer:** question

#### Q45 · Is a banner naming whichever step lost a move-versus-fillet conflict clear enough?

**Question:** Keep the banner, with the flagged step chosen by replica id when clocks tie?

**Background:** When both clocks tie the flagged row is chosen by replica ids, so it can be either step on different runs (`io-010` #4).

**Options:**
- **Keep the banner (Recommended):** the banner names the step that lost, so nothing is lost silently.
- **Prefer the local step:** deterministic, but it overrides a collaborator's edit.

**If deferred:** nothing changes; `io-010` #4 stay `Owner`.

**Answer:** question

#### Q46 · Is the merge strip pushing the workspace down 49-70 px acceptable on a phone?

**Question:** Keep the strip in the layout, or overlay it?

**Background:** The strip moves the workspace down when it appears and back up when it goes (`ui-062` #1).

**Options:**
- **Keep it in the layout (Recommended):** an overlay would cover the very toolbar the user may need next, and the jump is one-off per merge.
- **Overlay it:** no jump, but it covers content.

**If deferred:** nothing changes; `ui-062` #1 stay `Owner`.

**Answer:** question

#### Q47 · Is the History action bar roomy enough for fixing a conflicted row?

**Question:** Leave the History panel's selected-row buttons as they are at laptop height 900?

**Background:** Narrowed 2026-12-05. A broken row now carries **Re-link** on the row itself where it can (`ui-146`), and a merge banner's **Show** scrolls the conflicted row, its reason and **Suppress** into the window (`ui-164`, `e2e/merge-file.e2e.js`). The old phone complaint no longer holds: at 390x844 WebKit every selected-row button, **Roll back to here** included, sits above the peek bars and takes a tap. Still true: the laptop dock is 220 px with 178 px of rows, so a longer list scrolls (Q75 asks about its height) (`ui-062` #2).

**Options:**
- **Leave it (Recommended):** every control is reachable and the cramped case needs a long list.
- **Rework the action bar:** a layout task.

**If deferred:** nothing changes; `ui-062` #2 stay `Owner`.

**Answer:** question

#### Q48 · Should the clean-merge strip dismiss itself?

**Question:** Keep the strip until dismissed, or let a clean merge auto-dismiss after a few seconds?

**Background:** The strip never times out (`ui-062` #3). Re-checked 2026-12-05: neither the clean-merge strip nor the conflict strip times out, and the clean one stays on purpose, because it is where **Undo merge** lives (`src/components/display/MergeToast.vue`). Auto-dismissing it would need another place for that button.

**Options:**
- **Auto-dismiss clean merges after about 8 s; keep conflicts until dismissed (Recommended):** a lingering success message reads as stale. An XS task.
- **Keep it until dismissed:** no timer to get wrong.

**If deferred:** nothing changes; `ui-062` #3 stay `Owner`.

**Answer:** question

#### Q49 · Should the tighter merge encoding (`data-012`) be built at all?

**Question:** Skip `data-012` (the tighter merge encoding), still a reserved row with no task file?

**Background:** Narrowed 2026-12-05: the question first asked whether to skip it *before* `ui-062`, and `ui-062` shipped without it on 2026-10-12. Measured 2026-11-14 on your own files, saved as version 2: the merge section is 14.2 % of `fan-duct` and 15.0 % of `warpcad-project` (the two largest real projects), 18-23 % of the small ones, and 2-3 % of the three files dominated by user part definitions (`data-011` #2).

**Re-measured 2026-12-05 (`testing-057`), merge bytes over file bytes, read-only, sizes only:** your 12 project files in `~/Documents` (the nine of 2026-11-14, sizes unchanged, and three more): 1.8 to 26.4 %, and 11.5 % of all their bytes together (556 KB of 4.86 MB). The largest, 1.27 MB with 908 records, is 10.5 %; the highest, 562 KB with 547 records, is 26.4 % (149 KB); the third new one, 133 KB, is 20.4 %. The three lowest (1.8 to 2.6 %) are mostly user part definitions. Small files run higher: the repository's `dovetail-phone-holder` example (7 KB) is 27.6 %, eight saved MCP sessions under `bench/results/ai/` (0.9 to 17 KB) are 30.0 to 46.8 %, and `node bench/merge-section-overhead.mjs` on today's code gives 35.9, 42.5 and 44.1 % on its three small documents and 41.9 % on 200 placements (39 KB), against `data-011`'s 34 to 43 %. The share is the most `data-012` could ever save; what its proposed encoding would save on these files was not measured.

**Options:**
- **Skip it (Recommended):** about 15 % of the file does not justify a format change.
- **Build it:** worth it only if file size becomes a problem.

**If deferred:** nothing changes; `data-011` #2 stay `Owner`.

**Answer:** question

#### Q50 · Should the Shared view's pan pad and zoom buttons get full 44 px size?

**Question:** Give the Shared view 44 px pan, zoom and fold buttons, and 44 px **Home** and **Views** on a phone?

**Background:** Narrowed 2026-12-05 by measuring a share link on a production build (WebKit, 390x844 and 820x1180): Orbit, Pan, the gear and the Shared view's own Copy, Export and Save buttons are now at least 44 px tall (`ui-149`), and the old view box is the view cube (`ui-158`). Still small: the pan pad 38x38, zoom 38x36, fold 38x38, and on a phone **Home** and **Views** 46x32. A first-time visitor with a thumb gets those (`io-016` #6). `CLAUDE.md` says tap targets stay at tap size.

**Options:**
- **File a follow-up (Recommended):** the Shared view is the first thing a recipient sees. An S-size task.
- **Leave it:** the editor's compact controls already ship.

**If deferred:** nothing changes; `io-016` #6 stay `Owner`.

**Answer:** question

#### Q51 · Is a ~26 MB Help precache acceptable on a first phone install?

**Question:** Keep the Help precache, or narrow `HELP_PRECACHE_GLOBS` in `scripts/vite-plugin-help.mjs`?

**Background:** The first install downloads the Help pages and still pictures so Help works offline (`ui-061` #3). The question first said about 15 MB. **Measured 2026-12-05 (`testing-057`)** on a production build of v1.30.0 (`39efca53`): the service worker precaches 258 files, 31.85 MB. The app itself is 26 of them, 5.57 MB (about 2.05 MB gzipped). Help is 232 files, 26.28 MB: 192 pictures, 25.19 MB, which do not compress further; 39 pages, 1.06 MB (about 0.32 MB gzipped); and the index, 0.03 MB. So about 27.6 MB crosses the network, nine tenths of it Help pictures (gzip sizes computed locally; GitHub Pages' own were not measured). A fresh headless Chromium installed exactly those 258 files and 31,847,985 bytes. The GIFs and dark pictures are already left out. **Narrowing** `HELP_PRECACHE_GLOBS` to the index alone drops the pictures and saves 25.19 MB: the precache becomes about 6.66 MB (about 2.4 MB on the wire). Help's text stays offline, because the default glob already precaches its pages. For a picture seen once to stay available offline, `helpRuntimeCaching` would also have to match light PNGs and its 100-entry cap be raised; today it matches only GIFs and dark PNGs.

**Options:**
- **Keep it (Recommended):** it is one time and offline Help with its pictures is the point.
- **Narrow the precache and cache pictures as they are seen:** about 25 MB less on install; a picture not yet seen needs a connection. An S-size task.

**If deferred:** nothing changes; `ui-061` #3 stay `Owner`.

**Answer:** question

### Q-group: AI and MCP

14 decisions from `testing-033`, each with the recommendation first. `/owner` offers **Accept all recommendations** for this group.

#### Q52 · Should the History row also show the prompt?

**Question:** Show the prompt in the History row, as the finding's Feedback line says, or keep the note icon only?

**Background:** History rows made over MCP carry a note icon with the reason (`ai-003`, Q17 above); the finding's Feedback line also mentioned the prompt itself (`ai-031` #3).

**Options:**
- **Keep the icon only (Recommended):** a prompt in every row would crowd the list; the row expands to show it.
- **Show the prompt in the row:** an S-size task.

**If deferred:** nothing changes; `ai-031` #3 stay `Owner`.

**Answer:** question

#### Q53 · Does Undo AI turn looking greyed for about 1.5 s feel right?

**Question:** Leave the short grey-out while the "Claude Code working" chip lingers?

**Background:** It is greyed for about 1.5 s after a call (`ai-012` #4).

**Options:**
- **Leave it (Recommended):** it matches the chip, which says work is still landing.
- **Enable it sooner:** risks undoing a half-landed turn.

**If deferred:** nothing changes; `ai-012` #4 stay `Owner`.

**Answer:** question

#### Q54 · Is a browser-driven runner for scenario 18 worth building?

**Question:** Build the runner, or rely on the live scenario?

**Background:** An image needs a canvas and `capture_view` needs a GPU, so the scripted runner is not built (`ai-011` #4).

**Options:**
- **Rely on the live scenario (Recommended):** it already covers the path and the runner would need a GPU in CI.
- **Build the runner:** an L-size task.

**If deferred:** nothing changes; `ai-011` #4 stay `Owner`.

**Answer:** question

#### Q55 · Is the `askedOrAssumed` check good enough?

**Question:** Keep the crude text check (a question mark, or the word "assume")?

**Background:** It is the test used for the ambiguous and under-specified cases (`ai-011` #5).

**Options:**
- **Keep it (Recommended):** it has not misjudged a recorded case; tighten it when one fails.
- **Write a stricter check:** a judge call per case, costing tokens.

**If deferred:** nothing changes; `ai-011` #5 stay `Owner`.

**Answer:** question

#### Q56 · Should there be a recorder that saves a live run as a transcript?

**Question:** Add a transcript recorder once a live run exists?

**Background:** Transcripts are hand-written (`ai-010` #4).

**Options:**
- **Not yet (Recommended):** hand-written ones are small and reviewed; revisit when there are many.
- **Build the recorder:** an M-size task.

**If deferred:** nothing changes; `ai-010` #4 stay `Owner`.

**Answer:** question

#### Q57 · Should hosted references (`github:owner/repo/path`) be built?

**Question:** Build read-only hosted references with `WARPCAD_GITHUB_TOKEN` for writes, or keep them deferred?

**Background:** They are deferred (`ai-009` #2).

**Options:**
- **Keep them deferred (Recommended):** no current use, and a token path is outward-facing.
- **Build them:** an L-size task.

**If deferred:** nothing changes; `ai-009` #2 stay `Owner`.

**Answer:** question

#### Q58 · Are per-call limits over MCP acceptable, or should there be a session cap?

**Question:** Keep limits per tool call rather than per user turn?

**Background:** MCP limits apply per call (`ai-009` #4).

**Options:**
- **Keep per-call limits (Recommended):** the app's own AI turn already caps the turn; MCP clients drive their own loop.
- **Add a session-level cap:** an S-size task.

**If deferred:** nothing changes; `ai-009` #4 stay `Owner`.

**Answer:** question

#### Q59 · Is the optional `request` field the right way for intent to travel over MCP?

**Question:** Keep the optional `request` field on write tools?

**Background:** It is how design intent is saved with each step over MCP (`ai-009` #5).

**Options:**
- **Keep it (Recommended):** it is optional and already in use across the tools.
- **Make it required:** would break clients that omit it.

**If deferred:** nothing changes; `ai-009` #5 stay `Owner`.

**Answer:** question

#### Q60 · Is the reference overlay at 0.55 opacity with the grid hidden the right look?

**Question:** Keep 0.55 opacity with the grid hidden for judging a match?

**Background:** The overlay draws the model at 0.55 with the grid hidden (`ai-008` #3).

**Options:**
- **Keep it (Recommended):** it is legible against the model in both themes.
- **Change the look:** say what you want in Other.

**If deferred:** nothing changes; `ai-008` #3 stay `Owner`.

**Answer:** question

#### Q61 · Should a cancelled turn forget the scale it set?

**Question:** Keep the scale for the rest of the session after a cancelled turn (the project is untouched)?

**Background:** A cancelled turn keeps its scale (`ai-008` #4).

**Options:**
- **Keep it (Recommended):** the user can still see and reset it; forgetting would repeat the work.
- **Forget on cancel:** a cancel then fully rewinds the session.

**If deferred:** nothing changes; `ai-008` #4 stay `Owner`.

**Answer:** question

#### Q62 · Should a new message dismiss a pinned Save proposal?

**Question:** Keep a pinned Save proposal until Confirm or Not now, even if you send a new message?

**Background:** The proposal stays pinned (`ai-008` #5).

**Options:**
- **Keep it pinned (Recommended):** dismissing it silently could lose the proposed save.
- **Dismiss it on a new message:** less clutter.

**If deferred:** nothing changes; `ai-008` #5 stay `Owner`.

**Answer:** question

#### Q63 · Should the app test the saved key once on open?

**Question:** Keep the hollow-ring dot ("saved, not yet checked"), or test the key when the Assistant opens?

**Background:** The dot is a hollow ring until a test this visit (`ai-004` #4). A test is a real API call, and a key bills tokens.

**Options:**
- **Keep the dot, no automatic test (Recommended):** an automatic test spends the owner's tokens on every visit.
- **Test once on open:** a clearer dot at a small token cost per visit.

**If deferred:** nothing changes; `ai-004` #4 stay `Owner`.

**Answer:** question

#### Q64 · Do you want a Settings toggle for the always-on Library memory?

**Question:** Keep the memory always on, or add a "remember" toggle?

**Background:** The spec said to add a toggle only if the always-on memory surprises someone (`ui-068` #3).

**Options:**
- **Keep it always on, no toggle (Recommended):** no one has been surprised; add the toggle if someone is.
- **Add the toggle:** an S-size task.

**If deferred:** nothing changes; `ui-068` #3 stay `Owner`.

**Answer:** question

#### Q65 · Is the empty space under Undo AI turn in the connected column acceptable?

**Question:** Leave the connected column filling its grid cell at laptop width?

**Background:** The column keeps its width with empty space under Undo AI turn (`ui-071` #2).

**Options:**
- **Leave it (Recommended):** cosmetic, and narrowing it moves the chat when connecting.
- **Narrow the column while connected:** an S-size layout task.

**If deferred:** nothing changes; `ui-071` #2 stay `Owner`.

**Answer:** question

### Q-group: Layout, toasts and small controls

12 of 14 decisions from `testing-033` still open, each with the recommendation first. `/owner` offers **Accept all recommendations** for this group.

#### Q66 · Should a row drag from a section pop-out suppress text selection?

**Question:** Stop the pop-out text from highlighting during a row drag?

**Background:** Dragging a row from the Raspberry Pi pop-out's text can highlight that text, on all three engines, during a mouse drag (`ui-081` #1). Re-checked 2026-12-05 (820 px wide, Chromium, WebKit and Firefox): a mouse drag starting on the pop-out's heading or **Model** label still selects page text; a drag on the row itself does not.

**Options:**
- **Suppress selection during a row drag (Recommended):** the highlight is noise during a drag and the change is local. An XS task.
- **Leave it:** cosmetic.

**If deferred:** nothing changes; `ui-081` #1 stay `Owner`.

**Answer:** question

#### Q67 · Is dropping a model file onto the icon rail doing nothing acceptable?

**Question:** Keep the rail refusing a dropped model file (the ⋯ menu is the way in)?

**Background:** The labelled column accepts a dropped file; the rail does nothing (`ui-084` #6).

**Options:**
- **Keep it (Recommended):** the rail is narrow and the ⋯ menu works.
- **Accept the drop on the rail:** an S-size task.

**If deferred:** nothing changes; `ui-084` #6 stay `Owner`.

**Answer:** question

#### Q68 · Do you want a "face the cut" button in the Split sheet?

**Question:** Add a button that turns the view square-on to the cut?

**Background:** On an iPad at 820 px the Split sheet covers the orientation cube, so the face can only be turned before opening Split or by dragging (`ui-067` #1). Re-measured 2026-12-05 after the smaller tablet cube (`ui-161`; 820x1180, Chromium and WebKit): the Split sheet still covers the cube's centre and **Views**.

**Options:**
- **Not yet (Recommended):** dragging works and no one has asked.
- **Add the button:** an S-size task.

**If deferred:** nothing changes; `ui-067` #1 stay `Owner`.

**Answer:** question

#### Q69 · Should the offset handle hide or shrink while Place connectors is on?

**Question:** Leave the 44 px offset handle at the centre of a small cut face?

**Background:** It covers much of a small face until you zoom in (`ui-067` #2).

**Options:**
- **Leave it (Recommended):** 44 px is the tap size and zooming clears it.
- **Hide or shrink it:** shrinking breaks the tap size rule.

**If deferred:** nothing changes; `ui-067` #2 stay `Owner`.

**Answer:** question

#### Q70 · Is mouse and touch only acceptable for connector markers in v1?

**Question:** Leave connector markers without a keyboard path to move or remove them?

**Background:** Markers are SVG only (`ui-067` #4).

**Options:**
- **Accept it for v1 (Recommended):** the marker is placed and removed with its own button; a keyboard path can follow.
- **Add a keyboard path now:** an S-size task.

**If deferred:** nothing changes; `ui-067` #4 stay `Owner`.

**Answer:** question

#### Q71 · Should the sheet tab stay on a phone with an empty scene?

**Question:** Keep the **+** tab visible when the scene is empty?

**Background:** With an empty scene at phone width there is no Inspector sheet tab, so **+** (add a variable) is unreachable until something is placed (`ui-059` #5). Re-checked 2026-12-05 at 390x844 WebKit: only the **Library** tab is shown.

**Options:**
- **Keep the tab on an empty scene (Recommended):** a new user on a phone would otherwise have nothing to tap. An S-size task.
- **Leave it:** the Library is reachable another way.

**If deferred:** nothing changes; `ui-059` #5 stay `Owner`.

**Answer:** question

#### Q72 · Is committing a typed value on blur before Delete surprising?

**Question:** Keep committing a typed variable value when focus leaves it, even if the next tap is Delete?

**Background:** The typed value commits on blur first (`ui-059` #6).

**Options:**
- **Keep it (Recommended):** it is how every field in the app behaves, and Undo reverses it.
- **Discard on Delete:** inconsistent with other fields.

**If deferred:** nothing changes; `ui-059` #6 stay `Owner`.

**Answer:** question

#### Q74 · Should the Fillet refusal read as user wording?

**Question:** Replace the engineering message (`modify.filletRim: the solid is not prismatic over the rim band … see the core-003 addendum`) with plain wording, and rewrite scenario 12 step 12?

**Background:** Fillet Top (+Z) 4 on a cube that already has a 5 mm top chamfer is refused with the kernel's message. Scenario 12 step 12 cannot be driven as written (`docs-015` #2). Re-driven 2026-12-05 (Chromium 1440x900): the popover still shows the whole kernel message, ending `see the core-003 addendum in docs/decisions/geometry-kernel.md`. `ui-129` reworded other kernel messages, not this one.

**Options:**
- **Reword the refusal and fix the step (Recommended):** a user sees this text. An S-size task.
- **Leave the wording:** only the step is rewritten.

**If deferred:** nothing changes; `docs-015` #2 stay `Owner`.

**Answer:** question

#### Q75 · Should the History dock be taller or resizable at laptop width?

**Question:** Leave the fixed ~220 px History dock?

**Background:** A five-step model needs scrolling and an open Edit form is cramped (`docs-015` #3). Re-measured 2026-12-05: still 220 px at 1440x900.

**Options:**
- **Leave it (Recommended):** the dock scrolls and has not blocked a task.
- **Make it taller or resizable:** a layout task.

**If deferred:** nothing changes; `docs-015` #3 stay `Owner`.

**Answer:** question

#### Q76 · Does the cut plane need to be larger or brighter on a long thin bar?

**Question:** Leave the cut plane as the body's cross-section?

**Background:** On a long thin bar it is a small slot behind the gizmo (docs `split-sheet.png`) (`io-007` #4).

**Options:**
- **Leave it (Recommended):** it shows exactly where the cut falls.
- **Draw a larger or brighter plane:** an S-size task.

**If deferred:** nothing changes; `io-007` #4 stay `Owner`.

**Answer:** question

#### Q77 · Should the longest bolt Size list be grouped on a phone?

**Question:** Split the **Socket cap** bolt's **Size** list into `<optgroup>`s?

**Background:** Narrowed 2026-12-05: `core-060` replaced the flat 45-entry Spec list with **Type** (6 entries) and **Size**. The longest Size list, **Socket cap**, still has 30 entries, metric then inch, with no groups; **Hex head** has 15 and the rest 12 or fewer (read from the running app) (`core-052` #2).

**Options:**
- **Group it with `<optgroup>`s (Recommended):** a native picker shows the groups and the list is easier to scan. An S-size task.
- **Leave it flat:** it works today.

**If deferred:** nothing changes; `core-052` #2 stay `Owner`.

**Answer:** question

#### Q79 · Does the Pi warning banner need to appear near Parameters too?

**Question:** Leave the banner at the top of the Inspector detail view after Leave broken?

**Background:** It is scrolled out of sight if you were down at Parameters when you changed the Model; the cube stays visible and History badges the row (`ui-052` #3).

**Options:**
- **Leave it (Recommended):** History also badges the row, so the problem is findable.
- **Also show it near Parameters:** an S-size task.

**If deferred:** nothing changes; `ui-052` #3 stay `Owner`.

**Answer:** question

#### Q330 · Keep the short phone's Half sheet without the model line, token count and step limit?

**Question:** On a phone up to 480 x 720 px (an iPhone SE, or 320 x 568) the Assistant's **Half** sheet no longer shows **Model / Key and model…**, the token count, or (once a body is selected) **Limit**. **Tall** shows all three. Keep it that way?

**Background:** `ui-233` assumed yes. With them in, Send was below the foot of the screen; with them out, **Undo AI turn** and **Ask about** share one row and Half keeps its old height at 375 x 667 and 360 x 640. **Key and model…** stays at Half when there is no key or the connection failed, and **Limit** stays when the project has raised it.

**Options:**
- **Keep it (Recommended):** they are read or set once in a while, and the model keeps more of the screen.
- **Show them at Half:** they scroll above the composer, and the conversation gets less room. An S-size task.

**If deferred:** Half stays as shipped.

**Answer:** question

---

### Q-group: Hardware and Pi recipes

8 of 10 decisions from `testing-033` still open, each with the recommendation first. `/owner` offers **Accept all recommendations** for this group.

#### Q80 · Is a legacy bolt's old Spec form in the History Edit acceptable?

**Question:** Leave the History Edit form showing a legacy `hardware.bolt`'s old Spec (`m10 hex`)?

**Background:** Submitting writes the new Type + Size shape (`core-060` #3).

**Options:**
- **Leave it (Recommended):** it converts itself on the first edit.
- **Convert on load:** a migration task.

**If deferred:** nothing changes; `core-060` #3 stay `Owner`.

**Answer:** question

#### Q81 · Should the BOM show the resolved size when a bolt's Size or Fit is bound to a variable?

**Question:** Show the resolved value in the BOM line?

**Background:** The line reads `Bolt / screw hex × 20 mm` and drops the size because the bound value is not a string. This predates `core-060` (`core-060` #4).

**Options:**
- **Show the resolved value (Recommended):** a BOM that drops the size is not useful. An S-size task.
- **Leave it:** the bolt is still listed.

**If deferred:** nothing changes; `core-060` #4 stay `Owner`.

**Answer:** question

#### Q83 · Is the `hatStandoff`'s peg-through-pad the intended solid?

**Question:** Keep V1's shape, a 2.8 mm peg straddling z=0 through a 6.2 mm pad (so a spigot shows on the underside)?

**Background:** It is faithfully ported and fixture-confirmed; whether a real standoff should print that way needs someone who has handled one (`core-018` #3).

**Checked 2026-12-05 (`testing-055`):** V1 (`hat-standoff.js` at `62a8e3b`) builds a 6.2 mm pad, 10 tall by default, and a 2.8 mm peg 3 mm longer, both centred, so the peg stands 1.5 mm proud at each end; its example and test show the part on its own. Raspberry Pi's HAT board drawing (https://raw.githubusercontent.com/raspberrypi/hats/master/hat-board-mechanical.pdf) has four M2.5 holes drilled 2.75 ± 0.05 mm with a land of at least 6.2 mm: the pad matches the land, and the 2.8 peg is as wide as the largest hole that tolerance allows. The HAT+ specification, chapter 7 (https://datasheets.raspberrypi.com/hat/hat-plus-specification.pdf), asks for at least 15 mm spacers (16 ideal) to leave room for the Active Cooler. Neither draws a standoff. An inference, not from a source: with a peg at each end it could locate in the Pi below and the HAT above. Still yours: the shape, and whether the peg should be thinner (type a size in Other).

**Options:**
- **Keep V1's shape (Recommended):** it is the original design and changing it needs the hardware in hand.
- **Stand the peg on the pad:** a shape change from V1.

**If deferred:** nothing changes; `core-018` #3 stay `Owner`.

**Answer:** question

#### Q84 · Which side moves for a second Fillet/Chamfer on a perpendicular face?

**Question:** Narrow the wording ("a different face, provided the band is still prismatic") or teach the guard to accept it?

**Background:** Fillet a cube's Top at r=3, then Chamfer Right (+X) at r=2: the popover refuses with "the solid is not prismatic over the rim band". The guard is correct and fails loudly, but `ui-027`'s promise is wrong as written (`core-017` #1).

**Options:**
- **Narrow the wording in `docs/fillet-chamfer.md` and `ui-027` (Recommended):** it is the smaller, reversible change and the refusal is already safe. An XS task.
- **Teach the guard:** an L-size kernel task.

**If deferred:** nothing changes; `core-017` #1 stay `Owner`.

**Answer:** question

#### Q85 · Is `miniPiTFT`'s outward-flared clearance the right clearance?

**Question:** Keep V1's 5 mm-per-side flare over the top 5 mm until something consumes it?

**Background:** It is hidden geometry that nothing renders yet (`core-017` #2).

**Checked 2026-12-05 (`testing-055`):** Adafruit's fab print (https://cdn-learn.adafruit.com/assets/assets/000/082/880/original/adafruit_products_fabprint.png, inches) gives the board 1.50 x 0.96, the display 0.98 x 0.58 at 0.34 from the left and 0.32 from the top, and button centres 0.53 and 0.18 up: the recipe matches all of these. It gives no height and no clearance figure. Measured on the kernel's output, the clearance volume is 34.89 x 24.73 mm at its top (display 24.89 x 14.73) and reaches 3.48 mm past one long edge of the board. Still yours: whether that is the room a case needs.

**Options:**
- **Keep V1's number (Recommended):** nothing consumes it yet; check it against a real Mini PiTFT when an enclosure generator does.
- **Change it now:** needs the hardware in hand.

**If deferred:** nothing changes; `core-017` #2 stay `Owner`.

**Answer:** question

#### Q86 · Is the frozen `noGoPower` marker on `touchScreen2` a real problem on a non-stock board?

**Question:** Keep the marker frozen at the stock-board offset?

**Background:** It does not track the header on a non-stock board; a fix would reopen recipe nesting (`docs/decisions/composite-recipe-geometry.md` condition #2) (`core-016` #2).

**Checked 2026-12-05 (`testing-055`):** `touchScreen2` has the dimensions of Raspberry Pi's 5-inch Touch Display 2 (https://pip-assets.raspberrypi.com/categories/1083-raspberry-pi-touch-display-2/documents/RP-010430-MM-3-touch-display-2-5-inch-product-brief.pdf: lens 143.4 x 91.46 x 0.7, back plate 122.74 x 72.96, Pi posts 58 x 49 mm at 33.91 and 11.98, all as the recipe), which that brief says fits every Raspberry Pi from the 1 B+ on except the Zero series. The B+, 3B, 3B+, 4 and 5 mechanical drawings (under https://datasheets.raspberrypi.com/) put the GPIO header's centre 29 mm along from the first mounting hole, and the app's models 2 to 5 have an identical header, so for each of them the frozen marker is where V1's tracking one would be. Still yours: only a carrier board the app does not model.

**Options:**
- **Keep it frozen (Recommended):** no one has hit the problem and a fix is architectural.
- **Reopen recipe nesting:** a large task.

**If deferred:** nothing changes; `core-016` #2 stay `Owner`.

**Answer:** question

#### Q87 · Is `DEFAULT_MODEL = 'v3'` the right camera default?

**Question:** Keep `v3` as the Camera Module default?

**Background:** It was chosen as the current standard camera and so the op works with no params (`core-015` #2).

**Options:**
- **Keep v3 (Recommended):** matches how every sibling composite works with no params.
- **Another default, or require `model`:** a one-line change in `raspberrypi.cameraModule.js`.

**If deferred:** nothing changes; `core-015` #2 stay `Owner`.

**Answer:** question

#### Q88 · Which way should `flipTripodMount` default for the HQ camera?

**Question:** Keep `flipTripodMount = false`, as in V1?

**Background:** V1 gives the name but not the intent; `true` raises the tripod post relative to the mount block. Which matches a real HQ camera needs the hardware in hand (`core-015` #3).

**Options:**
- **Keep false (Recommended):** it is V1's default and a flag flips it.
- **Default to true:** only if the hardware says so.

**If deferred:** nothing changes; `core-015` #3 stay `Owner`.

**Answer:** question

### Q-group: Snap, booleans and tests

2 decisions from `testing-033` and 1 from `ui-172`, each with the recommendation first. `/owner` offers **Accept all recommendations** for this group.

#### Q90 · Should an overlapping drop snap to a face rather than centre-on-centre?

**Question:** Keep the snap as it is when both solids already sit within each other's bounds?

**Background:** This is a feel question about what a user means by dropping a part on top of another (`core-020` #1).

**Options:**
- **Keep it (Recommended):** no one has reported a bad snap, and the ghost shows where it lands before release.
- **Snap to a face when overlapping:** a placement rule change.

**If deferred:** nothing changes; `core-020` #1 stay `Owner`.

**Answer:** question

#### Q91 · Should an empty Subtract result say so?

**Question:** Show a message (a toast or a refusal) when a boolean leaves a 0 x 0 x 0 body, instead of leaving it silently?

**Background:** Two coincident operands, or a small solid wholly inside the one it is subtracted from, leave a zero-size body in the scene list with no error (`core-020` #2, `ui-042` #2). Since `io-039` (2026-11-20), opening **Export** on such a body says *"Subtract 1" is empty*. Nothing is said at the Subtract itself, which is what this asks (note added 2026-12-05).

**Options:**
- **Say so with a toast (Recommended):** a silent empty body is confusing and the fix is small. An S-size task.
- **Leave it:** Undo removes the result.

**If deferred:** nothing changes; `core-020` #2, `ui-042` #2 stay `Owner`.

**Answer:** question

---

#### Q303 · Should Wing loads drop a spar that you hide?

**Question:** In **Analyse → Wing loads**, when the chosen spar is hidden in the object list, the **Spar** select goes back to **None** and the loads are worked again without it. Keep that?

**Background:** `ui-211`'s spec says the Spar list leaves out hidden bodies, and does not say what happens to a spar hidden after it was chosen. A deleted spar is treated the same way.

**Options:**
- **Keep it (Recommended):** the panel never shows a figure for a part that is not in the view or in its own list.
- **Keep the hidden spar chosen:** the figures stay until you pick another. An S-size task.

**If deferred:** it stays as shipped.

**Answer:** question

---

#### Q208 · Is 0.4 mm the right limit for the thin-skin note, and is its wording right?

**Question:** Keep the note for a Subtract's skin from 0.01 mm up to under 0.4 mm, worded "This cut leaves a skin 0.2 mm thick."?

**Background:** `ui-172` shipped the limit and wording the task file proposed for you to correct (0.4 mm is one common nozzle width). The limit is `THIN_SKIN_LIMIT_MM` in `src/core/kernel/skin.js`; the wording is `thinSkinText` in `src/core/thinSkin.js`.

**Options:**
- **Keep both (Recommended):** a skin of 0.4 mm or more prints as a wall with a common nozzle, so it needs no warning.
- **Change the limit or the wording:** say which in Other. An S-size task.

**If deferred:** the note stays as shipped.

**Answer:** question

---

#### Q209 · Keep the Section button hidden on a phone while sketching?

**Decided 2026-12-17:** keep the Section button hidden on a phone while sketching. The owner chose this in `/whats-next`. No reason beyond the recommendation was given.

**Question:** At phone width the **Section** button now disappears while the Sketch editor is open (it was shown disabled). Keep it that way?

**Background:** `testing-062` assumed yes. Section cannot be used while sketching, and the disabled button took 3 of the 100 canvas sample points at 390 px, which put the drawing area under its 69 % floor. Tablet and laptop widths still show it disabled.

**Options:**
- **Keep it hidden on phones (Recommended):** the drawing area gets the space back; the Operations toolbar already hides while sketching.
- **Show it again:** it then has to move elsewhere in sketch mode. An S-size task.

**If deferred:** it stays hidden on phones.

**Answer:** question

---

#### Q292 · Accept that the thin-skin guard now also refuses short-side collapses on threads, hinges and gears?

**Question:** `core-149` stops the export repair from halving a deliberate thin skin by refusing any short-side collapse that moves more than 1e-6 of the solid's volume. It also refuses collapses on the dense-scan cutter faces, the M6/M8 thread cutters, the hinge-leaf near-flush rows and a merged gear pair (1.3e-5 to 2.5e-4 of their solids). All their specs pass and the repair output is byte-identical on the ten benchmark shapes, but no slicer was run on those parts. Accept?

**Background:** Three smaller points go with it. The budget is judged per collapse, not summed, so many small refused collapses are each fine on their own. A kept skin under 35 µm will be melded unevenly by a slicer (CuraEngine melds at 30 µm). The budget is relative to the solid, so the same skin wedges again in a cube of 140 mm or more (filed as `core-151`).

**Options:**
- **Accept (Recommended):** the guard is the smaller change, and a slice of a thread, hinge or gear that looks wrong becomes a finding.
- **Slice them first:** slice an M6 thread, a hinge leaf and a gear pair in a slicer and compare; say what you see in Other. Needs a printer or slicer session.

**If deferred:** the guard stays as shipped.

**Answer:** question

---

## 3. Quick checks at the Mac

Each takes 1-5 minutes at this Mac or in a desktop browser. Any order.

#### M1 · macOS Dock tile: the cube fills the icon

`build-023` #3 · Mac · 3 min · filed 2026-11-17 · re-opened 2026-11-23 for `build-041`

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad-native && open src-tauri/target/release/bundle/macos/WarpCad.app` (built 2026-11-23 from the new icon; if the folder is gone, run `cargo tauri build --bundles app` first). 2. Look at the Dock tile beside Finder, Chrome and Xcode, then press Cmd-Tab and look at the app switcher. 3. Compare with the failing shot `TODO/owner-media/build-023-3-dock.png` and the agent's new one `TODO/owner-media/build-041-dock-after.png`. If the Dock still shows the old icon, run `killall Dock`.

**Pass if:** The cube fills most of the tile (about three quarters of its height) and reads at the same weight as the neighbours' marks, with a calm glow and no busy starburst. In Other, say what is off if not (cube too big or too small, glow too dim, streaks).

**Answer:** validation

#### M2 · Claude Code attaches the WarpCad guide

`ai-028` #2 · 1 min · filed 2026-10-29 · **Skipped 2026-11-17**

**Steps:** 1. In a terminal run `claude` interactively with the `warpcad` MCP server connected (`npm run mcp:add -- <scratch file>` once). 2. Type `@warpcad:warpcad://guide`, then a question such as "quote the first line of the guide", and send.

**Pass if:** The guide is attached (it shows as an attachment and the model can quote it).

**Seen 2026-12-05 (`testing-054`):** headless mode cannot show this. In 3 `claude -p --model haiku` runs (Claude Code 2.1.322; a plain prompt, and stream-json input sent after the server connected) the `@` mention reached the model as plain text: no attachment in the session transcript, and the model answered NOT ATTACHED. The guide does arrive embedded in the `/mcp__warpcad__start` prompt. Only an interactive session can settle the `@` mention.

**Answer:** validation

#### M4 · My parts: project-only esp8266 row on your profile

`ui-096` #1 · 2 min · filed 2026-11-06 · **Skipped 2026-11-17**

**Steps:** 1. In the browser profile you normally use for WarpCad, open Library → My parts. 2. Open ⋯ on **esp8266 feather**. 3. Read the note, then tap **Delete…**.

**Pass if:** The note says why it is listed, and Delete… explains with Cancel only. In Other, say which case: (a) placed, (b) nested, (c) stale.

**Answer:** validation

#### M5 · My parts: the broken nested part on your profile

`ui-095` #1 · 2 min · filed 2026-11-06 · **Skipped 2026-11-17**

**Steps:** 1. Same browser profile. 2. Open Library → My parts. 3. Find the row with ⚠. 4. ⋯ → Delete… → Delete.

**Pass if:** The banner names the broken part, the row shows ⚠ and the reason, and Delete removes it.

**Answer:** validation

#### M7 · Chrome local-network prompt wording

`ai-012` #2 · 2 min · filed 2026-10-14

**Steps:** 1. `npm run dev`. 2. In Chrome open the Live access sheet and connect for the first time.

**Pass if:** Chrome's local-network prompt appears and the sheet's wording had prepared you to choose Allow.

**Answer:** validation

#### M8 · Safari Connect sheet: WebKit note

`ai-012` #3 · 2 min · filed 2026-10-14

**Steps:** 1. `npm run dev`. 2. Open http://localhost:5183 in desktop Safari, open the Connect sheet.

**Pass if:** The WebKit note is the right amount of warning (not alarming, not missing).

**Seen 2026-12-05 (`testing-054`):** not driven. `safaridriver` (Safari 27.2) answered ready but `POST /session` failed again with "timed out while connecting to a Safari instance", with your Safari left running. The note is still in `src/components/ai/ConnectClaudeCode.vue`.

**Answer:** validation

#### M10 · Desktop Firefox: storage prompt on first save

`io-028` #2 · 3 min · filed 2026-11-13

**Steps:** 1. Open https://app.warpcad.com in desktop Firefox (a fresh private window is fine). 2. Drag a Cube in. 3. File ▾ → Save.

**Pass if:** Either Firefox asks to store data or it does not, and WarpCad saves either way (chip reads Saved). Say which in Other if you like.

**Answer:** validation

#### M11 · Import your own RV-8803 3MF

`ui-107` #2 · 3 min · filed 2026-11-10

**Steps:** 1. Open the app. 2. File ▾ → Import model… and pick your `6538 RV-8803…` 3MF (the file from the original report). 3. Drop it in the view.

**Pass if:** It appears in the view and in Objects, and My parts is unchanged.

**Answer:** validation

#### M13 · Sentry unminifies a real stack trace

`build-013` #3 · 3 min · filed 2026-10-18 · **waits on:** a first error event, or Q175

**Seen 2026-12-05 (`testing-055`, Sentry read only):** the release half passed. The latest tag, v1.30.0, is `f19df0275278d82d8057a5ca9acefcf430824c76`; Sentry has a release of that name (created 2026-12-04 03:27:31 UTC), and release run 47259203787 logged `Uploaded 16 source maps` for it. The stack-trace half could not be read: the project had no issue and no error event in 90 days.

**Steps:** 1. Open sentry.io → the WarpCad project → Issues. 2. Open any issue from a released build.

**Pass if:** The stack trace shows source file names, not minified `index-*.js` only.

**Answer:** validation

#### M14 · GA4 Realtime shows a page view

`build-007` #4, `build-046` #1 · 3 min · filed 2026-10-17 · **waits on:** `build-046` pushed and deployed

**Steps:** 1. Open analytics.google.com → WarpCad property → Reports → Realtime. 2. In another tab, with Do Not Track off and no content blocker, open https://app.warpcad.com.

**Pass if:** Realtime shows 1 active user and a page path without a `#` part. Since `build-046` the app builds this request itself, so **Fail** here means GA4 is not counting it.

**Answer:** validation

#### M15 · Repeat panel over the drop area (laptop)

`ui-069` #3 · 3 min · filed 2026-10-17

**Steps:** 1. Laptop width. 2. Drop a Bolt, open ⟳ **Repeat**. 3. Try to drop the first copy in the lower middle of the view.

**Pass if:** The floating panel does not get in your way in real use (you naturally drop higher). Fail if it does.

**Answer:** validation

#### M16 · Retry the Mac DMG build with Finder free

`build-034` #5 · 5 min · filed 2026-11-16

**Steps:** 1. Close any Finder dialogs. 2. In Terminal: `cd ~/src/@WarpCad/warpcad-native && npm run mac:build`. 3. If macOS asks whether Terminal may control Finder, click **Allow**.

**Pass if:** A `.dmg` appears under `src-tauri/target/release/bundle/dmg/` with no `-1712` error.

**Seen 2026-12-05 (`testing-054`):** run again from an agent shell: the `.app` (1.30.0) built, then `bundle_dmg.sh` failed with `Finder got an error: AppleEvent timed out. (-1712)` after the AppleScript sat about 2 minutes. An unanswered "control Finder" prompt would look the same; the agent cannot see the screen and granted nothing. If a prompt is still open, this item is where to answer it. `npm run mac:build` also re-stamps six version files in `warpcad-native` (1.25.0 to 1.30.0); the agent restored them.

**Answer:** validation

#### M17 · Hold a drag while Claude Code changes the file

`io-010` #3 · 5 min · filed 2026-10-15

**Steps:** 1. Open a project file in the app (laptop). 2. Start dragging a Library part and keep holding. 3. Have Claude Code (or `claude -p`) add a step to the same file. 4. Switch back and release.

**Pass if:** The chip says `Changes waiting to merge`, the view does not jump, and the merge lands on release. Judge whether the wait felt right.

**Answer:** validation

#### M18 · WebMCP with two tabs

`ai-021` #3 · 5 min · filed 2026-10-14

**Steps:** 1. Chrome with the WebMCP flag on. 2. Open two WarpCad tabs, look at the second. 3. Ask a WebMCP client to add a cube.

**Pass if:** The cube lands in the tab you are looking at.

**Answer:** validation

#### M19 · WebMCP: big results come back whole in real Chrome

`ai-021` #5 · 5 min · filed 2026-10-14

**Steps:** 1. Chrome with WebMCP. 2. Open a project with ~50 bodies (the runner can make one). 3. Ask the client to `measure` and `check_printability` over all of them.

**Pass if:** Both results come back whole, each with an `oversize` note.

**Answer:** validation

#### M20 · The Pi camera v1 model against a real camera

`core-015` #1 · 3 min · filed 2026-09-13

**Narrowed 2026-12-05 (`testing-055`):** cameras v2, 3 and HQ were compared with Raspberry Pi's drawings, which settles them here: v2 agrees within 0.1 mm on the plan dimensions its drawing gives (the drawing has no heights, and WarpCad’s lens ribbon is one block running from the drawn connector to the sensor); 3's lens diameter is fixed (`core-108`) and its depth still differs from the drawing (Q174); HQ's mounting holes differ (`core-107`). No official v1 drawing was found: `datasheets.raspberrypi.com/camera/camera-module-1-mechanical-drawing.pdf` is a 404 and the product portal's Camera Module 1 page lists none.

**Steps:** 1. Open `TODO/owner-media/testing-044-core-015-pi-cameras.png` and look at the camera v1 row (V1's own snapshot left, the WarpCad render right; WarpCad hides V1's red keep-out blocks). 2. Compare against a real v1 camera or what you know of it.

**Pass if:** Sensor, lens block, ribbon and mount read as the right parts in the right places.

**Answer:** validation

#### M22 · Desktop Safari: a sideways swipe over the Library does not scroll the page

`ui-085` #1 · 3 min · filed 2026-11-07

**Steps:** 1. Open https://app.warpcad.com in desktop Safari at laptop width, open the Library. 2. Swipe two fingers sideways over the Library list. 3. System Settings → Appearance → Show scroll bars: **Automatically**, repeat; then **Always**, repeat. Put your setting back.

**Pass if:** The page never moves sideways, with either setting.

**Answer:** validation

#### M23 · Desktop Safari: Combine pop-out at about 720 px

`ui-082` #1 · 3 min · filed 2026-11-07

**Steps:** 1. In desktop Safari drag the window to about 720 px wide. 2. Place two Cubes, select both, press **Combine ▾**. 3. Click outside the pop-out.

**Pass if:** The pop-out opens under the launcher without covering the view cube, Union is easy to hit, and the outside click closes it.

**Seen 2026-12-05 (`testing-054`):** the text said "orientation triad", which `ui-158` replaced with the view cube; corrected. Real Safari was not driven (same `safaridriver` failure as M8). Playwright WebKit, Chromium and Firefox at 720x900 and 720x600, mouse: the pop-out (168 x 267 px at 83,134) does not overlap the view cube or its Home/Views row (they start at x 396), Union is a 154 x 44 px target on top of its own centre, and a click outside closes it (that click on empty canvas in Select mode also clears the selection). At the same width the header's History label spills out of its button: filed `ui-169`.

**Answer:** validation

#### M25 · Claude in Chrome: the copied setup works first time

`ui-156` · 5 min · filed 2026-11-20

**Steps:** 1. Chrome with the WebMCP flag on, WarpCad open, Assistant open. 2. Tap **Copy setup for a browser agent**. 3. In the Claude in Chrome pane, paste, Shift+Enter, type "add a 40 mm cube and put a 20 mm sphere on top of it", send.

**Pass if:** Both bodies land with no correction from you, and History marks both **via webmcp**.

**Answer:** validation

#### M26 · Claude in Chrome: a discarded attempt is deleted, not hidden

`ai-051` · 5 min · filed 2026-11-20

**Steps:** 1. Chrome with the WebMCP flag on, WarpCad open. 2. In the Claude in Chrome pane ask: "make a 40 mm cube, then change your mind and make a 30 mm cylinder instead, and leave only the cylinder". 3. Look at the viewport and open History.

**Pass if:** One body is left, no scratch body or extra boolean row exists, and the cube's Delete row is marked **via webmcp**. **Undo AI turn** brings it back.

**Answer:** validation

#### M27 · The view cube is the one you liked (laptop and phone)

`ui-158` #1 · Mac · 3 min · filed 2026-11-22

**Steps:** 1. Run `npm run build && npm run preview` (or use the deployed app) and open it in Chrome at about 1440 px wide. 2. Look at the top-right corner of the 3D view, then open `~/src/WarpCad1/e2e/app-shell.e2e.js-snapshots/app-shell-laptop-laptop-darwin.png` beside it. 3. Narrow the window to about 390 px (or use the phone preset in dev tools) and look again. 4. Click the white top face, then **Home**, then **Views** → **Bottom**.

**Pass if:** It is the cube you liked: solid, unlabelled, about 96 px, lit white on top and darker below with dark edges, bare in the corner, and it turns as you orbit. In Other, say what is off if not (size, shades, edges, the Home and Views buttons under it).

**Answer:** validation

#### M28 · GitHub titles a gist with the project's README name

`io-043` #1 · Mac · 3 min · filed 2026-12-02

**Steps:** 1. Run `npm run build && npm run preview` in this repo (or use the deployed app once it is released) and connect your GitHub account. 2. Make a project named *Phone stand* with one cube, and **Share → Publish to a gist** (leave **Make it public** unticked). 3. Tap **Open on GitHub**. 4. Back in WarpCad, tap **Stop sharing** to delete the gist.

**Pass if:** GitHub titles the gist `phone-stand.md`, not `README.md`; it holds `phone-stand.md` and `phone-stand.warpcad`; and `phone-stand.md` shows as a formatted page, not plain text.

**Answer:** validation

#### M29 · Does Cura's window warn about a small thread cut?

`core-096` #1 · Mac · 3 min · filed 2026-12-02

**Steps:** 1. Run WarpCad. Drag in a **Cube** and set its Size to 12, 12, 6 and its Position to 0, 0, 3. 2. Drag in a **Thread hole (cutter)**; set Size **M4**, Profile **Acme**, right hand, Length 8, Position 0, 0, 3. 3. Select the Cube, then the hole, and press **Subtract**. 4. **File ▾ → Export…** as STL. 5. Open the file in UltiMaker Cura, press **Slice**, and look for any warning on the model or in the message area; open **Preview** and scroll the layers through the thread.

**Pass if:** Cura shows no warning and the layers through the thread look whole. In Other, quote any warning or describe any missing or odd layer.

Since `core-100` (2026-12-03) the app’s export of this cut logs nothing in CuraEngine, so a warning here would be new.

**Answer:** validation

#### M30 · Firefox on screen: no grey band beside the blue move arrow

`testing-053` #2 · Mac · 2 min · filed 2026-12-05

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad && npm run build && npm run preview`. 2. Open the printed address in Firefox Developer Edition. 3. Drag a **Cube** from the Library into the view and leave it selected. 4. Look closely (zoom the page to 200% if needed) beside the blue up arrow, above the cube. 5. For comparison do steps 3 and 4 at `https://app.warpcad.com`, if its release is older than this fix.

**Pass if:** In the local build there is only a thin soft shadow, no flat grey band with hard edges about 10 px wide. In Other, say whether the released app showed the band.

**Answer:** validation

#### M31 · A current Firefox release opens a project file

`testing-059` #2 · Mac · 2 min · filed 2026-12-05 · needs Firefox 159 or later

**Steps:** 1. In a desktop Firefox whose About box shows 159 or later (update one first if you like), open `https://app.warpcad.com`. 2. Add a **Cube**, then **File ▾ → Download copy**. 3. Delete the cube, then **File ▾ → Open…** (confirm the replace question if asked). 4. Leave the file dialog open for about five seconds, then pick the downloaded file.

**Pass if:** The dialog stays open until you choose, and the cube comes back with "Opened … " in the save status. Fail if nothing loads.

**Answer:** validation

---

#### M33 · Clone, `npm install`, `npm start`, and a first cube from a real agent (ai-058)

`ai-058` · Mac · 10 min · filed 2026-12-06

**Steps:** 1. In a scratch folder: `git clone https://github.com/WarpCad/warpcad.git && cd warpcad && npm install && npm start`. 2. Open the address it prints in Safari, then in Firefox. 3. Open **Assistant**, choose **15 minutes**, **Enable access**, then **Copy setup command**, paste it in a terminal. 4. Start Claude Code, **Copy for Claude Code**, paste it, ask *add a 40 mm cube*.

**Pass if:** Every step works with no flags, in both browsers, the card reads **Waiting for an agent…** then the chip says **MCP agent · connected**, and the cube appears. In Other, say the minutes taken and where it stuck.

**Answer:** validation

#### M32 · Refresh the Inspector baselines the Opacity row moved on the seven projects the runner did not reach (ui-174)

`ui-174` · Mac · 5 min · filed 2026-12-06

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad && npm run test:e2e:full`. 2. Every failure should be a picture of the Inspector (for example `number-entry-inspector`) that now has an **Opacity** row under the swatch. Open one `-diff.png` under `test-results/` and check it is only that row. 3. If so, refresh them: `npx playwright test e2e/number-entry.e2e.js --update-snapshots` for that spec, or the failing spec's name for another.

**Runner note 2026-12-18 (`ui-185`):** the Inspector, Split sheet and Fillet fields moved onto the base parts, which moved six `number-entry` pictures too, so the runner refreshed them rather than leave them red: `number-entry-inspector` on chromium-phone, firefox-phone and firefox-tablet, `number-entry-split` on webkit-laptop and webkit-tablet, and `number-entry-fillet` on webkit-phone (this one also clears the second stale baseline filed with this item). It read the firefox-tablet and webkit-laptop ones: they show the Opacity row and the current header and view cube as well as the new field look. If you still run this item, the diffs to expect are now those six files in `git log`; step 1 should come out green apart from any project they did not cover.

**Runner note 2026-12-18 (overnight wrap-up):** nothing is left to refresh. `npm run test:e2e:full` ran all nine projects (7699 passed, 15 failed, 2332 skipped, HEAD `744fefa1`) and none of the failures was in `number-entry`, so every Inspector, Split and Fillet baseline is current. You do not need to run the steps above; answer **Done**.

**Pass if:** The only differences are the new Opacity row and the lines that moved down with it, and a second `npm run test:e2e:full` is green. In Other, name any picture that changed in some other way.

**Answer:** validation

#### M34 · Claude desktop installs WarpCad from the Mac app's button (ui-180)

`ui-180` · Mac · 4 min · filed 2026-12-10

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad-native && npm run mac:build` (builds the app with `warpcad.mcpb` inside), then `open src-tauri/target/release/bundle/macos/WarpCad.app`. 2. In WarpCad choose **Assistant → Live MCP access…**, then **Enable access**. 3. Click **Install for Claude desktop**. Claude should show its install sheet for **WarpCad**; choose **Install** and leave both settings empty. 4. In a new Claude chat ask *add a 40 mm cube*.

**Pass if:** Claude's install sheet opens after step 3, and the cube appears in WarpCad with the History row marked "via mcp". In Other, say where it stopped (no sheet, Claude opened but would not install, WarpCad said it could not open the extension, no cube).

**Answer:** validation

#### M35 · Claude desktop records the request and the reply (ai-065)

`ai-065` · Mac · 4 min · filed 2026-12-10

**Steps:** 1. With Claude desktop connected to the open WarpCad project (see M34), start a new chat and ask *build a toy tugboat, 6 inches long*. 2. When Claude finishes, in WarpCad open **Share**. 3. Read the note above **Publish to a gist**. 4. If it says the reply isn't recorded, tell Claude *record your final message in WarpCad*, then reopen **Share**.

**Pass if:** After step 1 the Share sheet has no "request isn't recorded" note, because the request was saved from the build calls. Either there is no note at all (Claude called `record_response` itself), or the note says the latest request has no reply, and step 4 clears it. In Other, say which, and whether Claude mentioned `record_response` unprompted.

**Answer:** validation

#### M36 · Five free minutes with the Tilt test on the Pi case (ui-177)

`ui-177` · Mac · 5 min · filed 2026-12-13

**Steps:** 1. In `~/src/@WarpCad/warpcad` run `npm start`, open the app, then **File ▾ → Open** `~/src/jscad/picam-touch/picam-touch.warpcad`. 2. In **Objects**, close the eye on everything except **Pi** and **Pi case**. 3. Select **Pi case**, tap **Tilt test**, and tap the bottom edge you really rock it on (the far one, away from the jacks). 4. Drag **Tilt** and try other edges; then whatever you like for the rest of the five minutes.

**Pass if:** The screw mount's hit on `ethernet` shows about where you feel it on the bench (the agent measured the `ethernet` hit from 0.9° to 10.8° about the outer far bottom edge, and `usb1`, `usb2` and `usbc` already overlap where the case sits). In Other, say anything that was awkward or wrong.

**Answer:** validation

#### M37 · Do Overlap's three hits on the Pi case match the printed case (ui-176)?

`ui-176` · Mac · 3 min · filed 2026-12-14

**Steps:** 1. In `~/src/@WarpCad/warpcad` run `npm start`, open the app, then **File ▾ → Open** `~/src/jscad/picam-touch/picam-touch.warpcad`. 2. In **Objects**, tick **Pi case** and **Pi** so both are selected, and close the eye on the rest. 3. Tap **Overlap**, then tap each line of the list to go to it.

**Pass if:** It lists `usb2` and `usb1` (6.9 mm³ each, 0.4 mm deep) and `usbc` (a 0.05 mm sliver), and the case in your hand really is that tight at those three places. In Other, say what did not match.

**Answer:** validation

#### M38 · A 15-minute lease that ended while the Mac slept leaves nothing listening (ai-068)

`ai-068` · Mac · 6 min hands-on, plus 20 min asleep · filed 2026-12-18

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad-native && npm run mac:build`, then `open src-tauri/target/release/bundle/macos/WarpCad.app`. 2. In WarpCad choose **Assistant → Live MCP access…**, pick **15 minutes**, and **Enable access**. Connect an agent (Claude Code or Claude desktop) so it can make a call. 3. In Terminal run `lsof -iTCP:5184 -sTCP:LISTEN` and see WarpCad listed. 4. Sleep the Mac: `pmset sleepnow`. Leave it 20 minutes, then wake it. 5. At once, ask the agent for one call (*what is in the scene?*). It should be refused as expired. 6. Run `lsof -iTCP:5184 -sTCP:LISTEN` again.

**Pass if:** The step 5 call is refused (the lease has expired) and the step 6 command prints nothing, so nothing is listening on 5184 (or the next free port the sheet showed). The sheet reads **expired**. In Other, say what you saw if WarpCad still showed in the list.

**Answer:** validation

#### M39 · Safari: Backspace behind a dialog stays on the page

`ui-196` #1 · Mac · 1 min · filed 2026-12-19

**Steps:** 1. In Safari open `https://example.com`, then in the same tab go to the WarpCad build you normally use (one that includes `ui-196`), so there is a page to go back to. 2. Choose **File ▾ → Project settings…**. 3. Press Tab until **Cancel** is outlined (or click an empty part of the dialog). 4. Press Backspace (the Mac's Delete key) once.

**Pass if:** Nothing happens: the dialog stays open and Safari does not go back to the previous page. In Other, say what happened if it did.

**Answer:** validation

#### M40 · Rebuild the Mac app and reinstall the Claude desktop extension (1.0.4)

`ai-075` #1 · Mac · 5 min · filed 2026-12-20

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad-native && npm run mac:build`. 2. Quit WarpCad and Claude. In a Terminal window run `nc -lk 127.0.0.1 5184` and leave it running (it takes the port and never answers). 3. `open src-tauri/target/release/bundle/macos/WarpCad.app`, choose **Assistant → Live MCP access…**, **Enable access**, then **Install for Claude desktop**, and choose **Install** in Claude with both settings empty. 4. In a new Claude chat ask *add a 40 mm cube*. 5. Stop `nc` with Ctrl+C.

**Pass if:** Claude's extension settings show WarpCad **1.0.4**, and the cube appears in WarpCad within a few seconds of step 4.

**Answer:** validation

#### M41 · Revoke and replace the GitHub token in `WARPCAD_GIST_TOKEN`

`ai-075` · Mac · 2 min · filed 2026-12-20

Lane a3's `ai-075` agent printed the token into its session transcript on 2026-12-20. If you have already replaced it, answer **Done**.

**Steps:** 1. github.com → Settings → Developer settings → Personal access tokens. 2. Delete (revoke) the token used for `WARPCAD_GIST_TOKEN`. 3. Create a new one with the same access (gists). 4. Put it where `WARPCAD_GIST_TOKEN` is set on your Mac, then open a new terminal. Never paste the token into a chat or a file in a repository.

**Pass if:** The old token is gone from the GitHub list and the new one is set.

**Answer:** action

#### M42 · Drop files onto the Mac app: STL, image and header

`io-060` #1 · Mac · 5 min · filed 2026-12-21

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad-native && npm run mac:build`, then open the built `WarpCad.app` (no API key needed). 2. Drag an `.stl` from Finder onto the middle of the 3D viewport and let go. 3. Open the Assistant, then drag a `.png` from Finder onto the viewport. 4. Drag any file from Finder onto the header (the top bar) and let go.

**Pass if:** The STL appears as a body at the point where you dropped it. The PNG shows as an attachment in the Assistant's composer and nothing is sent. Dropping on the header changes nothing and the app stays on the same screen (it does not navigate to the file). In Other, say which of the three failed.

**Answer:** validation

#### M43 · A session-less MCP client's first call, and its first after five quiet minutes, reach the page (ai-076)

`ai-076` #1 · Mac · 5 min, plus 6 min waiting · filed 2026-12-21

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad-native && npm run mac:build`, then open the built `WarpCad.app`. 2. Choose **Assistant → Live MCP access…**, pick **15 minutes**, and **Enable access**. Open a project. Nothing else connects. 3. In Terminal, run this as the very first request (port 5184, or the port the sheet shows): `curl -s -X POST http://127.0.0.1:5184/mcp -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' -H 'Mcp-Protocol-Version: 2026-07-28' -H 'Mcp-Method: tools/call' -H 'Mcp-Name: get_timeline' -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_timeline","arguments":{},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{},"io.modelcontextprotocol/clientInfo":{"name":"curl","version":"0"}}}}'`. 4. Wait 6 minutes without any other request, then run the same command again.

**Pass if:** Both runs answer with the timeline (not "This MCP session is not known to the WarpCad bridge"), and the sheet reads **connected** after each. In Other, paste the reply if either was refused.

**Answer:** validation

#### M44 · Quit the Mac app right after an edit: is the edit still there (data-016)?

`data-016` · Mac · 10 min · filed 2026-12-21

**Why:** The page's autosave waits 500 ms, and the synchronous safety copy is written only on `pagehide`, `visibilitychange` or the shell's pause event. The shell sends that event only when the window loses focus; it does not handle `CloseRequested` or `ExitRequested`. So an edit made in the last half second before Cmd+Q or the close button may be lost. Not confirmed: nothing in a lane can drive a Cmd+Q on the built app, and a change to the shell's exit path written without that result could harm shutdown.

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad-native && npm run mac:build`, then open the built `WarpCad.app`. 2. Place a box in the 3D view (Add cube, then drag in the viewport), and press **Cmd+Q** at once (within a second). 3. Reopen `WarpCad.app` and note whether the box is there. 4. Repeat 2 and 3 with the window's red close button instead of Cmd+Q (then reopen the app from the Dock or Finder). Do each of the two ways five times.

**Pass if:** the box is back every time, ten of ten. Close `data-016` as verified with no code change. **Fail if** it is missing even once: say which way (Cmd+Q or the close button) and how many of five. A fail runs the task's fix: on `CloseRequested` and `ExitRequested` run `pause_script()` and give the page a short, bounded wait to flush before the exit goes on (a `cargo test` for the bounded wait first), then re-run this item and acceptance scenarios 10 and 28. Windows stays `not driven` until a machine exists (`build-038`).

**Answer:** validation

#### M45 · Double-click a `.warpcad` file in Finder: does the Mac app open it (io-062)?

`io-062` · Mac · 5 min · filed 2026-12-21

**Why:** The Mac bundle now declares `.warpcad` as WarpCad's own file type and `.ndjson` as an alternate (read back from a real build's `Info.plist`), and the app's open-file handler is the one iOS already uses. A lane cannot double-click in Finder, and registering a test build with Launch Services would change your Mac's file associations, so nothing has opened a file by Finder yet. Windows and Android are not driven.

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad-native && npm run mac:build`, then drag the built `WarpCad.app` into Applications and open it once. 2. Choose **File ▾ → Save**, name the project `bracket`, then **File ▾ → Save** again after placing another cube under the name `plate` (two files in `~/Documents/WarpCad`). Quit WarpCad (Cmd+Q). 3. In Finder, open **Documents → WarpCad**. The two files should read **WarpCad project** in the Kind column. Double-click `bracket.warpcad` with WarpCad closed. 4. With WarpCad now open, go back to Finder and double-click `plate.warpcad`. 5. Right-click an old `.ndjson` project (or `bracket.warpcad` renamed to `old.ndjson` in a scratch folder) and open the **Open With** submenu.

**Pass if:** step 3 starts WarpCad and the chip reads `Opened bracket.warpcad` followed by its step count; step 4 brings the same window forward and the chip reads `Opened plate.warpcad` (no second copy in the Dock); step 5 lists **WarpCad** under Open With, without becoming the default for `.ndjson`. **Fail if** Finder names another app for `.warpcad`, the app opens empty, or a second copy starts. Say which step. A fail reads `Info.plist` first (`plutil -p WarpCad.app/Contents/Info.plist`, look for `CFBundleDocumentTypes`). If the file is waiting and does not show while the app is in front, that is `io-063`, not this item.

**Answer:** validation

#### M46 · Open a file while WarpCad is already in front: does it open at once (io-063)?

`io-063` · Mac · 5 min · filed 2026-12-21

**Why:** A file the shell queues while the app is already in front fires no window focus and no visibility change, which are the two things the page used to wait for. Whether the Mac does this is not confirmed. The shell now tells the page when it queues a file (a `warpcad-native-opened` event), and the page asks for it then; the fix is defensive and has not been seen on a device. A lane cannot run `open -a` against the built app.

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad-native && npm run mac:build`, drag the built `WarpCad.app` into Applications and open it. Make sure `~/Documents/WarpCad/bracket.warpcad` exists (File ▾ → Save as `bracket`, then File ▾ → New). 2. Click the WarpCad window so it is frontmost. 3. Click once in Terminal (it takes focus), type `open -a WarpCad ~/Documents/WarpCad/bracket.warpcad` and press Return, then at once click WarpCad's title bar (not Terminal) to look. Note whether the project opened without WarpCad ever leaving the front. 4. Run the same `open -a` command ten times with different files if you have them, or the same one, and note that each press opens a project and none waits.

**Pass if:** the chip reads `Opened bracket.warpcad` followed by its step count within a second of step 3, without you leaving and re-entering WarpCad. A pass closes `io-063` as verified for the Mac. **Fail if** the file only opens after you click another app and come back: say so. A fail means the event does not reach the page on the Mac: read the Safari Web Inspector console for errors, then open a task.

**Answer:** validation

#### M47 · Mac app after the permission trim: save, reopen, export STL, Browse… (build-047)

`build-047` #1 · Mac · 5 min · filed 2026-12-21

**Why:** The Mac and Windows apps lost two permissions that nothing should be calling (reading a file as bytes, and the app's own data folder). The Rust tests and the web specs against the fake shell pass, but the fake shell does not enforce permissions and a lane cannot drive the built app.

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad-native && npm run mac:build`, then open the built `WarpCad.app`. 2. Add a cube (drag it into the viewport). Choose **File ▾ → Save** and name it `trim`. 3. Quit (Cmd+Q), open the app again, then **File ▾ → Open…** and pick `trim`. 4. Select the cube and choose **File ▾ → Export** → **STL**. Look in **Documents → WarpCad → Exports**. 5. In Finder, copy `~/Documents/WarpCad/trim.warpcad` to the Desktop. In the app choose **File ▾ → Open…**, then **Browse…**, and pick the Desktop copy.

**Pass if:** step 2 saves with no error, step 3 shows the cube again, step 4 leaves an `.stl` file in Exports, and step 5 opens the Desktop copy. **Fail if** any step shows an error that says `not allowed` or `forbidden path`: say which step and copy the message.

**Answer:** validation

#### M48 · Mac app: clear the web storage, is the cleared-data message there (io-064)?

`io-064` #1 · Mac · 5 min · filed 2026-12-21

**Why:** The app now also notes in its own data folder that a project was saved, through two new commands in the shell. The Rust tests and the web specs against a faked shell pass, but nothing has run them in a built app, and a lane cannot drive one.

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad-native && npm run mac:build`, then open the built `WarpCad.app`. 2. Add a cube (drag it into the viewport), wait for **Saved** in the top bar, choose **File ▾ → Save** (name it `flag`), then quit (Cmd+Q). 3. In Terminal: `ls ~/Library/Application\ Support/com.warpcad.app/saved-before`. 4. Move the app's web storage aside (this keeps it, nothing is deleted): `mv ~/Library/WebKit/com.warpcad.app ~/Desktop/warpcad-webkit-aside`. 5. Open `WarpCad.app` again and read the top bar. 6. Quit it. To get your old web storage back: `mv ~/Library/WebKit/com.warpcad.app ~/Desktop/warpcad-webkit-empty && mv ~/Desktop/warpcad-webkit-aside ~/Library/WebKit/com.warpcad.app`.

**Pass if:** step 3 lists the file, and step 5 shows *WarpCad's saved data in this app was cleared. Open a project file to carry on.* over an empty view. **Fail if** the file is missing or the app opens saying nothing: say which. If the folder in step 4 does not exist, say so.

**Answer:** validation

#### M49 · Is the WASM direct-solver route still wanted? If so, get Emscripten or Docker working (build-049)

`build-049` #1 · Mac · 20 min · filed 2026-12-23

**Question for you:** `build-049` measured a JavaScript direct solver (LDLᵀ) against `core-139`'s conjugate gradient. For solid bodies conjugate gradient is faster and leaner, and for thin parts a JavaScript LDLᵀ already fixes the stall, so the case for an Eigen `SimplicialLDLT` built to WASM rests on speed alone, and that figure was not measured (`docs/decisions/3d-print-analysis.md`, "Direct solver"). Since 2026-12-24 (`perf-011`) the JavaScript LDLᵀ ships for **Vibration**, so a WASM build would still be only about speed. Since 2026-12-26 (`perf-015`) that JavaScript factor is about 3 times as fast again on captured steps, which weakens the speed case further. If you do not want the WASM route, type "not wanted" in Other and the item closes with nothing built.

**Steps:** 1. Check what the Mac has: `which emcc docker` and `docker info`. 2. Install Emscripten: `git clone https://github.com/emscripten-core/emsdk.git ~/emsdk && cd ~/emsdk && ./emsdk install latest && ./emsdk activate latest && source ./emsdk_env.sh`, then `emcc --version`. Or, instead, start Docker Desktop and confirm `docker info` prints a server section. 3. Type "ready" in Other. The runner then builds Eigen 5.0.1's `SimplicialLDLT` wrap and fills in the WASM size (gzipped) and speed in the "Direct solver" section.

**Pass if:** `emcc --version` prints a version, or `docker info` shows a running server, and you have said "ready" (or "not wanted").

**Answer:** action

#### M50 · Open a two-colour 3MF from WarpCad in your slicer

`io-066` #1, `io-068` #1 · Mac · 10 min · filed 2026-12-25

**Steps:** 1. In WarpCad, drag in a **Cube**, then a **Cylinder** beside it. 2. Click both (Shift-click the second) and press **Group**. 3. In **Objects**, open **Group 1**; click **Cylinder 1** and set its **Color** to red, then click **Cube 1** and set it to white. 4. **File ▾ → Export…**, pick **3MF**, press **Export**. 5. Open `group-1.3mf` in Bambu Studio or OrcaSlicer.

**Pass if:** the file opens with no error (since `io-068` it is compressed), the two shapes load as separate parts of one object, in place, and you can give each its own filament (Bambu Studio should offer to match the colours). In Other, say which slicer and version you use, which printer, and whether the colours showed.

**Answer:** validation

#### M51 · Lighten a part through the installed Mac app

`ai-089` #1, `ai-091`, `ai-095` · Mac · 15 min · filed 2026-12-25

**Steps:** 1. `cd ~/src/@WarpCad/warpcad-native && npm run mac:install` (it quits a running WarpCad and replaces it). 2. In the app, drag in a **Cube**, then **Assistant → Live MCP access…**, pick 1 hour and enable it. 3. In Claude Code, connected to the address the sheet shows (usually `http://127.0.0.1:5184/mcp`), ask: *lighten the cube: hold its bottom face, 100 N down on the top face*. Keep the WarpCad window behind other windows while it works. 4. In the sheet choose **Install for Claude desktop**. It installs extension **1.0.6** (check the version in Claude, Settings → Extensions → WarpCad; 1.0.5 means the app was built before `ai-095`). 5. Ask Claude desktop the same on a fresh cube, adding *use 50,000 cells* so that it takes minutes (204 s in headless Chromium on this Mac; if WarpCad refuses it as too slow, ask for 30,000).

**Pass if:** both clients get the tool's result, not *did not answer*, and History shows the lightened part once. A lighten over a minute also shows that a client which asks for the app's progress notices is not cut off (`ai-091`; extension 1.0.6 passes them on as they arrive, `ai-095`). Whether Claude desktop asks for them, or drops a silent call, is not known: a pass here does not say which. In Other, say how long each took, which client failed if one did, after how long, and whether Claude desktop showed anything while it waited.

**Answer:** validation

## 4. Accounts and settings

Things only your signed-in accounts can do.

#### K0 · Push the home page fix and run its `pages` workflow

`build-039` · 3 min · filed 2026-11-18

**Narrowed 2026-12-18 (warpcad.github.io `build-045`):** the local commits now group all 40 Help pages, and the next app release stops until they are pushed (`scripts/check-home-help.mjs` names 8 pages missing from the remote `main`).

**Steps:** 1. In `~/src/@WarpCad/warpcad.github.io`, review the local commits and `git push origin main` (if the hook refuses, `npm run test:record` first). 2. github.com → warpcad.github.io → Actions → pages → Run workflow, from `main`. 3. When it finishes, open `https://warpcad.com/` and look for **Gears**, **Import** and **Native apps** under the Help links, and no **More** heading.

**Pass if:** Every slug in `https://app.warpcad.com/help/index.json` has an `app.warpcad.com/#/help/<slug>` link on the home page (the runner re-compares it if you type "done" in Other).

**Answer:** action

#### K1 · Is Git LFS overage blocked on the WarpCad organization?

`build-012` #4 · 2 min · filed 2026-10-17

**Narrowed 2026-12-05 (`testing-055`):** the figures are settled. GitHub's billing page (https://docs.github.com/en/billing/concepts/product-billing/git-lfs) gives GitHub Free for organizations 10 GiB of storage and 10 GiB of bandwidth a month, and `gh api orgs/WarpCad` reports the plan `free`. The same page says what happens past the quota: with no valid payment method, use is blocked; with one, a $0 budget blocks it, and a deleted budget bills all of it. `hosting.md` had said that no budget meant blocked; it is corrected.

**Steps:** 1. github.com → the WarpCad organization's billing settings. 2. See whether a payment method is on file. 3. If one is, open the budgets and look for Git LFS.

**Pass if:** No payment method is on file, or a Git LFS budget of $0 is set. If neither, type what you see in Other.

**Answer:** action

#### K2 · GA4 data-stream settings

`build-007` #3 · 5 min · filed 2026-10-17

**Narrowed 2026-12-20 (`build-046`):** the app no longer loads `gtag.js`, so enhanced measurement (the old step 2) cannot run in it. Only the two server-side settings are left.

**Steps:** 1. analytics.google.com → Admin → Data retention: 2 months. 2. Admin → Data collection: Google signals OFF.

**Pass if:** Both set.

**Answer:** action

#### K3 · Unsigned PR from a second account is blocked

`build-016` #1 · 10 min · filed 2026-10-21

**Steps:** 1. From a second GitHub account, fork WarpCad/warpcad and open a PR with one commit, no `Signed-off-by`, no CLA comment.

**Pass if:** `cla` and `dco` both fail and the merge button is blocked.

**Answer:** action

#### K4 · Apply the GitHub repository settings (Part 4)

`build-016` #4 · 10 min · filed 2026-10-21

**Steps:** Follow the Part 4 checklist in `docs/decisions/app-store-licensing.md`: a ruleset requiring `cla` and `dco`, code-owner review, contributor approval for first-time contributors, squash-merge only.

**Pass if:** Settings applied.

**Answer:** action

#### K5 · Sign the CLA from that account

`build-016` #2 · 11 min · filed 2026-10-21 · **waits on:** the unsigned-PR check just above

**Steps:** 1. On that PR, from the second account, comment the CLA sentence. 2. Amend the commit with `git commit -s --amend` and force-push.

**Pass if:** `cla` turns green, then `dco` passes.

**Answer:** action

#### K6 · A read-only token gets the "does not have permission" message

`io-002` #2 · 4 min · filed 2026-11-17

**Steps:** 1. github.com → Settings → Developer settings → Fine-grained tokens → Generate. Repository access: only one scratch repository you own; Permissions: Contents **Read-only**, nothing else. Copy it. 2. In WarpCad: File ▾ → Save to a repository…, connect that repository with this token, then Save.

**Pass if:** the sheet says the token does not have permission to write to that repository and needs Contents: read and write (a 403), not "Repository not found". Say what it showed in Other. Delete the token afterwards.

**Answer:** validation

#### K7 · Two devices updating one gist 3 s apart keep both edits (real GitHub)

`io-038` (Testing: Real GitHub) · Mac, two browser windows · 10 min · filed 2026-11-19

**Steps:** 1. Say `/owner K7`: the runner builds and serves the production bundle locally (the `run-warpcad` skill) and gives you the URL. Agents may not touch real GitHub, so the rest is yours. 2. Open the URL in a normal Chrome window (**A**) and in a Chrome Incognito window (**B**), so the two have separate storage. 3. In A: File ▾ → connect GitHub for short links with a fine-grained token that has only **Gists: read and write**. Place a cuboid and a sphere. Share → **Publish to a gist** (secret). Then File ▾ → **Download copy**. 4. In B: File ▾ → **Open…** the downloaded file, and connect the same token. 5. In B: place a cylinder, Share → **Update gist**, and wait for *Gist updated*. 6. Within 3 seconds, in A: place a cuboid, Share → **Update gist**. 7. Open the gist on github.com: count the bodies in its project file, and look at its Revisions tab.

**Pass if:** A shows *Merged 1 step from the gist* and then *Gist updated* (or the sentence *Another device updated this gist a moment ago. Update gist again to merge its changes.*, and a second **Update gist** then merges), never *Gist updated* with no merge. The gist's project file holds four bodies, B's cylinder among them. In Other, say how many revisions A's Update added after B's: **one** means GitHub's authenticated read was fresh (fix 1 alone works); **two** means the read was stale and the write-then-merge safety net fired. Afterwards: Share → **Stop sharing** in A (deletes the gist), and delete the token.

**Answer:** validation

#### K8 · A throwaway GitLab.com token, to check what the snippet client assumes

`io-044` #1 · Mac, your GitLab.com account · 10 min · filed 2026-12-05

**Steps:** 1. gitlab.com → your avatar → **Edit profile** → **Access** → **Personal access tokens** → **Generate token** → **Fine-grained token**. 2. Name it `warpcad-test`, set **Expiration date** to 7 days from today. 3. Under **Add resource permissions**, open the **User** tab, select **Snippet** and tick **Create**, **Read**, **Update** and **Delete**. Add nothing else: no group or project access. 4. **Generate token** and copy it. 5. In Terminal (not in a chat with an agent) run `security add-generic-password -s warpcad-gitlab-test -a gitlab -w` and paste the token at its hidden prompts. Never paste it into a chat, a file or a command line. 6. Optional, and needed to see what a token may read about itself (A1, A3): make a second 7-day token with the same Snippet ticks plus **User: Read** and **Personal Access Token: Read**, and save it with `security add-generic-password -s warpcad-gitlab-test -a gitlab-read -w`. 7. Answer **Done**.

**Done lets an agent** read the token from the Keychain without printing it, and run the checks in `docs/decisions/snippet-storage.md` "Not yet measured" and assumptions A1-A8 against your account: create, update, read and delete scratch snippets of its own, including **one public one** (listed in GitLab's Explore until it is deleted) to time the cache, and try one project creation that must be refused. When it finishes, revoke the tokens on the same page and run `security delete-generic-password -s warpcad-gitlab-test -a gitlab` (and `-a gitlab-read`).

Steps 1-4 follow GitLab's published pages (https://docs.gitlab.com/auth/tokens/fine_grained_access_tokens/ and its REST permission table), read 2026-12-05 without signing in. Since `io-045` the same steps are in `docs/sharing.md` "Connect GitLab once", marked as not checked against a real account; the agent corrects that section and the connect sheet's wording from what you find. **Not verified:** the screen itself, and whether the form insists on a choice under **Group and project access** when only User permissions are ticked (the page lists no options). A legacy-token check (A1's other half) is not asked for here.

**Pass if:** The Keychain holds the token (`security find-generic-password -s warpcad-gitlab-test -a gitlab` finds it, without `-w`).

**Answer:** action

---

#### K9 · Release the app, then run the home page's `pages` workflow again, for the new hero picture

`warpcad.github.io TODO/docs-050` · 3 min · filed 2026-12-18 · **waits on:** the next app release

warpcad.com's new picture (a Pi 5 case) is published by the app, so it exists only after a release. A home page build before then keeps the old overview picture; it does not fail.

**Steps:** 1. Release the app as usual, so `https://app.warpcad.com/help/img/screenshots/home-hero.png` loads. 2. Push `warpcad.github.io` if K0 has not already done it, then run Actions → pages → Run workflow, from `main`. 3. Open `https://warpcad.com/` in light and in dark.

**Pass if:** The picture shows the Pi case and its lid, with no magenta bar and no `dev` or `v0.0.0` beside the logo.

**Answer:** action

#### K10 · Hand the break loads back so the material table can be updated

`testing-076` #2 · 5 min · filed 2026-12-22 · **waits on:** X19

**Steps:** 1. Run `node bench/coupon-strength.mjs <your csv> --write` in the app folder; it saves `bench/results/analysis/coupons-<date>.md`. 2. Commit that file. 3. Type "done" in Other (or ask the runner to take the across-layer range in `src/core/analysis/materialData.js`, and the measured spread in `docs/strength-checks.md`, from it).

**Pass if:** `bench/results/analysis/coupons-<date>.md` exists with a row for each material and pose, and its standing over flat figure is the one you want the table's across-layer range to follow.

**Answer:** action

## 5. Device sessions

### 5a. iPad session (24 checks, ~65 min)

**Setup (action):** 1. Plug Socrates in over the cable and unlock it. 2. Say `/owner ipad`. The agent
installs the current local build (`scripts/ios-release.sh --install "Socrates"`) and writes three test files to
`~/Desktop/warpcad-ipad-test/`: `x.warpcad`, `y.ndjson`, and `log.ndjson` (three lines of log JSON, not a
project). 3. AirDrop the folder to the iPad and save it in Files → On My iPad. Answer **Done**.

The Live MCP checks (marked *waits on I20*) come last and are skipped until `I20` passes. `I20` is the device re-check of Gate 1 F1, now that `ai-043` made the sheet say why when the Wi-Fi address is missing.

#### I1 · Save as name.warpcad, keep opening .ndjson

`io-035` #3 · iPad · filed 2026-11-16

**Check:** Acceptance scenario 28 on the iPad: Save in the app, then the file shows as a WarpCad project in Files (needs io-036's device pass too)

**Recorded under:** `testing-043` (VERIFY.md, row 7). Scenario 28 now exists in `TODO/ACCEPTANCE.md` (steps 3 and 9 are this item); `testing-011` writes its first **Last run**. The desktop half (Save As… suggests `warpcad-project.warpcad`, the chip reads `Saved to bracket.warpcad`) was driven 2026-11-23 and is OK; only Files' label **WarpCad project** needs the iPad.

**Answer:** validation

#### I2 · Save as name.warpcad, keep opening .ndjson

`io-035` #5 · iPad · filed 2026-11-16

**Check:** iPad Safari (PWA, not the app): Open… can select a `.warpcad` file (ACCEPT_ATTRIBUTE). WebKit's accept list was checked by spec; the greying-out cannot be reproduced in Playwright

**Recorded under:** `testing-043` (VERIFY.md, row 3). On desktop Chromium the Open… chooser's accept list reads `.warpcad,.ndjson,.json,.txt,…` and a `.warpcad` file opens (OK, 2026-11-23); what is left is Safari's own picker greying a `.warpcad` file out or not, which only Safari shows.

**Answer:** validation

#### I3 · iOS declares .warpcad and imports .ndjson

`io-036` #3 · iPad · filed 2026-11-16

**Check:** iPad, owner present, local build over the cable: the same three files, plus io-034's reproduction (Open in lists WarpCad with the app closed and open)

**Closes:** `io-034` (closed 2026-11-23 on the simulator evidence; the built plist is correct). If WarpCad is not offered in Open in… on Socrates with a current build, reopen `io-034` and compare the installed app's `Info.plist` with `Info.ios.plist`.

**Recorded under:** `testing-043` (VERIFY.md, rows 1 and 2). The Files app labels (`bracket.warpcad` reads **WarpCad project**, `log.ndjson` does not) and Open in WarpCad from the share sheet for an old `.ndjson` project are the two iPad checks it left. The legacy half on desktop (old `.ndjson` fixtures still open through **Open…**) was driven 2026-11-23 and is OK.

**Answer:** validation

#### I4 · iOS declares .warpcad and imports .ndjson

`io-036` #4 · iPad · filed 2026-11-16

**Check:** Acceptance scenario 28 step 9 and the inbound-file steps, on the iPad

**Recorded under:** `testing-043` (VERIFY.md, rows 2 and 7). Step 9 of scenario 28 in `TODO/ACCEPTANCE.md` (written by `testing-043`) is this item: tap `scenario-28.warpcad` in Files and choose **Open in WarpCad**, then an old `.ndjson`, then a plain `log.ndjson`.

**Answer:** validation

#### I5 · Five-minute free-form pass on the iPad (Gate 1 H)

`testing-037` #H · iPad · 5 min · filed 2026-11-16

**Check:** Five-minute free-form pass

**Already known:** Deferred by owner.

**Answer:** validation

#### I6 · One set of overlay behaviours

`ui-110` #1 · iPad · filed 2026-11-13

**Check:** On a real iPad or iPhone with a hardware keyboard attached, open the Key sheet and press Tab: focus cycles inside it and never reaches the toolbar behind (the trap moves focus itself, because Safari does not Tab to buttons)

**Answer:** validation

#### I7 · Native app icons, launch background and accent

`build-023` #1 · iPad · filed 2026-11-07

**Check:** iPhone and iPad home screen: the WarpCad mark is full-bleed with no ring or pre-rounded corners

**Answer:** validation

#### I8 · Native app icons, launch background and accent

`build-023` #2 · iPad · filed 2026-11-07

**Check:** Launch screen is `#10131a` with no white frame, on iPhone and iPad

**Answer:** validation

#### I20 · Live MCP access turns on, or says why, on the iPad (Gate 1 F1 re-check)

`ai-043` #F1 · iPad · 3 min · filed 2026-11-23

**Steps:** 1. Join the iPad to your home Wi-Fi, with any VPN off. Install the build that includes `ai-043`. 2. Open **Assistant → Live MCP access…**, choose **1 hour**, tap **Enable access**. 3. Turn on **Allow devices on this Wi-Fi**. 4. Take a screenshot of the sheet. 5. Note whether iOS showed a Local Network prompt. 6. Open Settings → Wi-Fi, tap the (i) next to your network and read the IP Address. 7. Optional: turn the VPN on and repeat step 3 to read the VPN reason.

**Pass if:** the sheet shows the Wi-Fi address, the token and the `claude mcp add` line, and the address equals the one in Settings → Wi-Fi. If it shows a red reason line instead, the reason names what is wrong (VPN, cellular, carrier address, IPv6 only) and lists the addresses, and the switch is off. Record in the answer whether a Local Network prompt appeared. **Expected: no prompt** (TN3179: a listener that only accepts connections needs no Local Network access). A prompt means the plist needs `NSBonjourServices`; say so.

**Answer:** validation

#### I9 · Live MCP (Gate 1 F2): paste on the Mac, a cylinder lands, Undo removes it

`testing-037` #F2 · iPad · filed 2026-11-16 · **waits on:** I20 (Live MCP access turns on, or says why, on the iPad)

**Check:** Paste on Mac; 20 mm cylinder lands; Undo removes it

**Already known:** Not run: blocked by F1.

**Answer:** validation

#### I10 · Live MCP (Gate 1 F3): no token and a wrong token both get 401

`testing-037` #F3 · iPad · filed 2026-11-16 · **waits on:** I20 passes

**Check:** `curl` with no token and a wrong token: 401 both

**Already known:** Not run: blocked by F1.

**Answer:** validation

#### I11 · Live MCP (Gate 1 F4): lock the iPad 60 s mid-request

`testing-037` #F4 · iPad · filed 2026-11-16 · **waits on:** I20 passes

**Check:** Lock 60 s mid-request: agent told the call may not have landed

**Already known:** Not run: blocked by F1.

**Answer:** validation

#### I12 · Live MCP (Gate 1 F5): access off, a request from the Mac is refused

`testing-037` #F5 · iPad · filed 2026-11-16 · **waits on:** I20 passes

**Check:** Access off, ask from Mac: refused

**Already known:** Not run: blocked by F1.

**Answer:** validation

#### I13 · Device measurements (Gate 1 G) from the probe build

`build-018` · iPad · 40 min, plus a 24 h gap for step 8 · filed 2026-11-16, rewritten 2026-11-23 · **waits on:** nothing (the probe build is ready; the Mac-side half is in `native-mobile-shell.md` "Measured on device")

The agent has already done sizes (Mac build), wry's handling of a killed web view, the Claude iOS connector question and a simulator launch. What is left needs the iPad. **Probe build: branch `probe/build-018`, commit `1f8ad1f5f948ad5926d9709613d8598ba92fc063`** (`1f8ad1f`, on top of `main` `99566ae`; it builds and `ios:install` accepts it). Never merge it. Its runbook is `PROBE-build-018.md` in that checkout. The probe writes `probe-build-018.log` into the app's Documents folder, which also answers item 9.

**Steps:**
1. Plug Socrates in over the cable and unlock it. In Terminal: `cd /Users/johncole/src/@WarpCad/warpcad-native && git worktree add ../warpcad-native-probe probe/build-018 && cd ../warpcad-native-probe && git rev-parse HEAD` (it prints `1f8ad1f5f948ad5926d9709613d8598ba92fc063`).
2. **Release build, for the numbers that only a release build gives (items 1 to 3):** `npm run ios:install -- "Socrates"`. Note the iPadOS version (Settings > General > About).
3. Item 1: Settings > General > iPad Storage > WarpCad: write down the app size. (The `.ipa` is 6,734,510 B and the unpacked `.app` 12,512 KiB; the installed size is the new number.)
4. Item 2: force-quit WarpCad, open it from the Home Screen (not Xcode), then in Files > On My iPad > WarpCad open `probe-build-018.log` and read the `first-frame perf.now=` line. Repeat five times and write all five. (Each launch appends; read the new last line.)
5. Item 3: in Xcode choose Debug > Attach to Process > WarpCad, then the Debug navigator > Memory gauge. Note the app and the WebContent process with an empty scene, then after you drag in the parts scenario 3 names. If attaching is not possible on a release build, say so; do not guess a number.
6. **Debug build, for the inspector (items 4 to 11):** `npm run ios:install -- "Socrates" --debug`. On the iPad: Settings > Safari > Advanced > Web Inspector on. On the Mac: Safari > Develop > Socrates > WarpCad.
7. Item 4: place two bodies. Send WarpCad to the background (Home) for 1 min, return; then 5 min; then 15 min. After each, read the new lines in the log: `visibility`, `webglcontextlost`, `WEB CONTENT PROCESS TERMINATED` (the shell then reloads once, `build-033`), `script start` (a reload). Write what fired and whether the scene came back or the app was blank.
8. Item 5: save a project in the app (that is acceptance scenario 10: it must come back after the relaunch), force-quit, relaunch: is it there? Read the `storage.persist()=` line in the log. Come back after 24 h, relaunch and check once more.
9. Item 6: on the Mac run `npm run dev` in `warpcad` and find the Mac's LAN address. In the inspector console run `__probe.ws('<mac LAN address>', 5173)`. Write whether the log says `ws OPEN` or `ws ERROR`, and whether iPadOS showed a **Local Network** prompt. (The probe branch lets the CSP through, so this is WebKit's and ATS's answer. The shipped `main` build would be refused by its own `connect-src` first.)
10. Item 7: in the app tap **File > Open**: does the document picker open and return the file? In the inspector run `__probe.download()`: write whether anything happened (a sheet, a file, nothing).
11. Item 8: save a copy of any `.ndjson` into iCloud Drive. In the app **File > Open** that file, edit, force-quit, relaunch, then **Save**. Write whether the save reaches the iCloud file or fails, and the path shown.
12. Item 9: Files > On My iPad: is there a **WarpCad** folder, and is `probe-build-018.log` in it?
13. Item 10: the log shows `listener: bound 0.0.0.0:5199` after launch. Write the iPad's Wi-Fi address (Settings > Wi-Fi > i). From the Mac Terminal: `curl http://<ipad address>:5199`. On the iPad, in Safari: `http://127.0.0.1:5199`. Repeat both with WarpCad in the background for 10 s, 60 s and 5 min. Also try the Claude Desktop app on the Mac as a connector client only if you want: its custom connectors need a public HTTPS address (see the decision record), so expect no. Write whether any of this raised a **Local Network** prompt on first listen.
14. Item 11: in the inspector console and the log, list every `CSP violation` line.
15. Put the main build back so the probe is not what stays on the iPad: `cd /Users/johncole/src/@WarpCad/warpcad-native && npm run ios:install -- "Socrates"`. Then remove the checkout: `git worktree remove ../warpcad-native-probe`.
16. Give the agent the numbers (type them in **Other**, or paste `probe-build-018.log`). It writes them into `native-mobile-shell.md` "Measured on device" in the cells that read "waits on OWNER.md I13", amends `io-014` or `ai-026` or files a finding if a result contradicts them, and closes this item.

**Pass if:** every item 1 to 11 has a value or a stated reason it could not be taken, and acceptance scenario 10 (save and reload) passed on the device. A surprising value is still a pass here; it is a finding for the agent to file.

**Answer:** action

#### I14 · The in-app MCP listener binds one Wi-Fi address, caps requests and does not follow a network change

`ai-036` #1 · iPad · filed 2026-11-15 · **waits on:** I20 passes

**Check:** Mac shell (`npm run mac:dev`) or the iPad: enable access, turn on **Allow devices on this Wi-Fi**. From a second computer on that Wi-Fi: `curl -i http://<address>:5184/mcp -X POST -H 'Content-Type: application/json' -d '{}'` gets 401 without the token.

**Seen 2026-12-05 (`testing-054`):** not driven against a Wi-Fi address. Turning access on takes a click inside the native window (computer use or an Accessibility grant), and the macOS firewall is on, so the agent opened no listener on the LAN. On loopback and with stand-in peers, `cargo test mcp::` in `warpcad-native` ran 58 of 58, and the gate test `a_lan_client_without_the_token_gets_401` passes. `testing-058` (computer use) could drive the real check.

**Answer:** validation

#### I15 · The in-app MCP listener binds one Wi-Fi address, caps requests and does not follow a network change

`ai-036` #2 · iPad · filed 2026-11-15 · **waits on:** I20 passes

**Check:** Same, with `-H "Authorization: Bearer <token>"` and a small valid `initialize` body: the request gets past the gate (not 401, not 413).

**Seen 2026-12-05 (`testing-054`):** not driven against a Wi-Fi address. Turning access on takes a click inside the native window (computer use or an Accessibility grant), and the macOS firewall is on, so the agent opened no listener on the LAN. On loopback and with stand-in peers, `cargo test mcp::` in `warpcad-native` ran 58 of 58, and the gate test `a_lan_client_with_the_token_passes` passes. `testing-058` (computer use) could drive the real check.

**Answer:** validation

#### I16 · The in-app MCP listener binds one Wi-Fi address, caps requests and does not follow a network change

`ai-036` #3 · iPad · filed 2026-11-15 · **waits on:** I20 passes

**Check:** Same, with the token and a 2 MiB body (`head -c 2097152 /dev/zero \| tr '\0' a`): the reply is `413`. With `-H 'Transfer-Encoding: chunked'` it is `411`.

**Seen 2026-12-05 (`testing-054`):** not driven against a Wi-Fi address. Turning access on takes a click inside the native window (computer use or an Accessibility grant), and the macOS firewall is on, so the agent opened no listener on the LAN. On loopback and with stand-in peers, `cargo test mcp::` in `warpcad-native` ran 58 of 58, and the host test `a_request_over_the_cap_is_refused_413_before_its_body_is_read` passes (413 over the cap, 411 for chunked). `testing-058` (computer use) could drive the real check.

**Answer:** validation

#### I17 · The in-app MCP listener binds one Wi-Fi address, caps requests and does not follow a network change

`ai-036` #4 · iPad · filed 2026-11-15 · **waits on:** I20 passes

**Check:** On the iPad with access and the Wi-Fi switch on, move to a different Wi-Fi network and return to WarpCad: **Allow devices on this Wi-Fi** is off and the sheet says the address changed. The old address no longer answers. Turn it on again: the new address shows and answers.

**Answer:** validation

#### I18 · The in-app MCP listener binds one Wi-Fi address, caps requests and does not follow a network change

`ai-036` #5 · iPad · filed 2026-11-15 · **waits on:** I20 passes

**Check:** With the Wi-Fi switch on, turn Wi-Fi off on the iPad (cellular on) and return to WarpCad: the switch is off with a message, and the cellular address does not answer.

**Answer:** validation

#### I21 · Another app on the iPad needs the token to reach the MCP loopback address

`ai-042` #1 · iPad · 3 min · filed 2026-11-23 · **waits on:** I20 passes

**Steps:** 1. With Live MCP access on (**1 hour**) and **Allow devices on this Wi-Fi** off, open **Assistant → Live MCP access…**. The sheet shows `http://127.0.0.1:5184/mcp`, a token, **Copy token** and **Copy Claude Code command** under the line *An app on this device needs this token too*. 2. Switch to another app on the iPad that can make an HTTP request (an HTTP client app, or Shortcuts with **Get Contents of URL**). 3. POST to `http://127.0.0.1:5184/mcp` with no `Authorization` header. Note the status. 4. Repeat with the header `Authorization: Bearer <the token>` (paste it with **Copy token**) and a JSON-RPC `initialize` body. Note the status. 5. Return to WarpCad and tap **Enable access** again or turn access off. Repeat step 3: nothing answers.

**Pass if:** step 3 is `401` with *Refused: this WarpCad server needs its access token*, step 4 is `200` with an `mcp-session-id` header, and step 5 gets no answer. Record any app that could connect without the token.

**Answer:** validation

#### I19 · Help shows the version line (Gate 1 A2 re-check)

`build-040` · iPad · 2 min · filed 2026-11-23

**Check:** On Socrates with the build that includes `build-040`: 1. Open WarpCad. 2. Tap **File ▾ → Help and documentation**, or the **?** button. 3. Scroll to the bottom of the page. 4. Read the version line. 5. Switch on Airplane mode, close and reopen Help: the line is still there under "Help needs a connection".

**Pass if:** the line reads `WarpCad <version> (<commit>) · iOS app <version>` in both cases, and the version matches the header's `v<version> · <commit>`.

**Answer:** validation

#### I23 · A project tapped in iCloud Drive opens (does iOS let the app read it in place?)

`io-061` · iPad · 5 min · filed 2026-12-21

**Why:** `Info.ios.plist` sets `LSSupportsOpeningDocumentsInPlace`, so a file tapped in Files arrives as its own URL outside the app's folder. The shell hands the page its path and the page reads it with `plugin:fs|read_text_file`. `tauri-plugin-fs` 2.7.1 starts iOS security-scoped access only for a `file://` URL, not a plain path. Nobody has run it on a device; the simulator's iCloud Drive does not prove it.

**Steps:** 1. With a local build installed (`scripts/ios-release.sh --install "Socrates"`), open WarpCad on the iPad, build a small project and **Save** it, then in **Files → iCloud Drive** save or move a copy of a `.warpcad` file there (AirDrop `x.warpcad` from `~/Desktop/warpcad-ipad-test/` and choose iCloud Drive). 2. Quit WarpCad. In Files, tap the `.warpcad` in iCloud Drive. 3. Note whether WarpCad opens the project or shows *Couldn't open <name>*. 4. In Files → iCloud Drive, long-press `y.ndjson` → **Share → Open in WarpCad** (or **Open in…**). Note the same. 5. In Files → On My iPad, open the folder of another app (any app that keeps files there), tap a `.ndjson` there, and choose WarpCad. Note the same.

**Pass if:** all three open the project and it shows in the Library with its bodies. **Fail if** any shows *Couldn't open <name>* or nothing happens. A pass closes `io-061` as verified with no code change. A fail runs its fix: start security-scoped access for the delivered URL, preferably in the shell around a copy into Documents (`src-tauri/src/lib.rs`, `queue_opened`), else hand the page the `file://` URL (`src/native/files.js`, `importOpenedFile`). Then re-run this item, acceptance scenario 28, `io-014` and `io-036`.

**Answer:** validation

#### I24 · A project tapped in Files while WarpCad is beside it in Split View opens (io-063)

`io-063` · iPad · 5 min · filed 2026-12-21

**Why:** With WarpCad and Files side by side in Split View, WarpCad is in front the whole time, so the file arrives with no focus change and no return to the front. Before this change the page asked for a queued file only on those two events, so the file may have waited until you left and re-entered WarpCad. The shell now tells the page when it queues a file. That fix is defensive and unseen on a device.

**Steps:** 1. With a local build installed, open WarpCad on the iPad, then open Files in Split View beside it (drag Files up from the Dock onto a screen edge). 2. In Files → On My iPad → WarpCad, tap `bracket.warpcad` (any saved project). Do not touch WarpCad. 3. Note whether WarpCad opens the project, and how long it takes. 4. Tap a second project the same way and note the same.

**Pass if:** each tap opens its project in WarpCad within a second or two, without you touching WarpCad, and the chip reads `Opened <name>`. A pass closes `io-063` as verified for the iPad. **Fail if** the project opens only after you tap WarpCad or leave and return: say so. A fail means the event does not reach the page: open a task, with whether the first or second tap failed.

**Answer:** validation

#### I25 · The Assistant sheet above the update strip on a real iPad, with the keyboard

`ui-228` #1 · iPad · 2 min · filed 2026-12-27 · **waits on:** `ui-228` being deployed, and a later release after it

**Why:** the keyboard was only simulated, and the home-indicator edge cannot be emulated.

**Steps:** 1. On the iPad, held upright, use https://app.warpcad.com with your API key saved (no message needs to be sent). 2. When **A new version of WarpCad is available** shows at the foot, do not tap **Reload**. 3. Tap **Assistant** in the header. 4. Tap the message box so the keyboard comes up, then put the keyboard away. 5. Tap **Later**.

**Pass if:** in step 3 the sheet stands on the strip with **Reload** and **Later** clear of the home indicator; in step 4 the message box and **Send** stay just above the keyboard with no gap the height of the strip; step 5 removes the strip and the sheet drops to the screen's foot.

**Answer:** validation

### 5b. iPhone session (22 checks, ~54 min)

**Setup (action):** iPhone in hand, Safari on https://app.warpcad.com (or the home-screen app where a check
says so). Unless a check says otherwise, start each from a fresh project (File ▾ → New).

#### H0 · Ten-minute free-form pass on the iPhone

free-form · iPhone · 10 min · added 2026-11-17 by Q1

**Steps:** Use the app on the iPhone for ten minutes with no script: place and move parts, sketch an outline and extrude it, use the Library and Inspector sheets, Undo, save and reopen. Note anything hard to hit, hard to read or broken.

**Pass if:** nothing got in your way. **Fail** with what you saw (type it in Other); each thing is filed as a finding.

**Answer:** validation

#### H1 · does the simulated fingertip match a real thumb?

`testing-031` #1 · iPhone · filed 2026-11-15

**Check:** On a real phone, tap each of the six orientation caps and the Orbit, Pan and Select buttons ten times, aiming at the middle of each, and count taps that hit a neighbour (the model predicts 22-35 % for the caps and 5-9 % for the buttons). If real thumbs are far better, say by how much; the three findings' thresholds are written against the model.

**Answer:** validation

#### H2 · One NumberField for every size field

`ui-115` #1 · iPhone, then iPad · filed 2026-11-14

**Check:** On the iPhone and iPad, tap Fillet **Radius**, Split **Offset** and the Inspector **Size X**: the keyboard is the decimal pad, the whole value is selected on focus (a typed digit replaces it), and the page does not zoom

**Answer:** validation

#### H3 · Safe-area chrome on a real notched phone

`ui-120` #2 · iPhone · filed 2026-11-11

**Check:** Same device, Safari with the app added to the home screen (standalone mode): repeat row 1

**Answer:** validation

#### H4 · Import model… from the File menu, placed in the view

`ui-107` #1 · iPhone, then iPad · filed 2026-11-10

**Check:** On a real iPhone and iPad: File → Import model…, then drag the waiting ghost with one finger and lift. Does the ghost start where you can see it (with and without a model already selected and the Inspector sheet open), and does it follow the finger without lag on a 30k-triangle file?

**Answer:** validation

#### H5 · Refusal message under the edited field

`ui-100` #1 · iPhone · filed 2026-11-08

**Check:** On a real phone, refuse a Cube's Corner radius (for example 12 on a 40x20 box) and confirm the message reads clearly above Delete with no overlap

**Answer:** validation

#### H6 · Save to library checks names against My parts only, no Adjustable sizes

`ui-105` #1 · iPhone, then iPad · filed 2026-11-08

**Check:** On the iPhone and the iPad, select a group, tap **To library**: the sheet is shorter, Name/Category/Cancel/Save are still thumb-sized, and the *built from a part with that name* line wraps cleanly under the field

**Answer:** validation

#### H7 · A My parts entry that fails to load can be deleted

`ui-095` #2 · iPhone, then iPad · filed 2026-11-06

**Check:** On iPhone and iPad hardware: the broken row's reason wraps and the ⋯ sheet's Delete is easy to hit. On iPad, the rail tile's pop-out shows the reason (the rail has no banner)

**Already known:** 2026-11-07: The wrap and iPad pop-out half, in the iOS Simulator moved to `FIND-testing-027`; whether Delete is easy to hit stays here.

**Answer:** validation

#### H8 · Rename a part of a group

`ui-094` #1 · iPhone · filed 2026-11-05

**Check:** On an iPhone, name all 29 parts of `esp8266 feather.3mf` (tap the row, tap the name, type, Done). Count the gestures per part and the minutes in total; say whether a batch-naming table is worth filing

**Already known:** 2026-11-07: The measured part (emulation, 4-6x CPU throttle, or simulated fingertip taps with jitter) moved to `FIND-testing-031`; the real-device feel stays here. 2026-11-15 (testing-031, measured half): phone 390x844 touch, a copy of ~/Downloads/esp8266 feather.3mf (original not touched), 29 parts renamed. The Objects list collapses after each rename, so per part: 4 taps (3 for the first: Objects header, part row, …

**Answer:** validation

#### H9 · Prompts view, highlight, part links and editing

`ui-092` #3 · iPhone · filed 2026-11-05

**Check:** The same hand check on a real phone, if one is available (390 px, touch only).

**Answer:** validation

#### H10 · phone header grouped AI menu

`ui-078` #1 · iPhone · filed 2026-11-05

**Check:** At 390x844 on a real phone, tap ✦ then Live MCP access; the access sheet opens and the menu closes. Judge the tap target and the popover placement.

**Answer:** validation

#### H11 · Group popover on real hardware

`core-076` #2 · iPhone · filed 2026-11-02

**Check:** With five or more rows (two Pis and three Cubes) on the same phone, does the list scroll inside the panel without the page moving behind it?

**Answer:** validation

#### H12 · Paste a link into the iOS app

`ui-191` #1 · iPhone · 3 min · filed 2026-12-20 · **waits on:** an app build that includes `ui-191`

**Steps:** 1. In Safari or Messages, copy a WarpCad link (in WarpCad on any device: **Share → Copy link**). 2. In the WarpCad app, tap **File ▾ → Open link…**. 3. Tap **Paste**, and allow it if iOS asks. 4. Tap **Open**. 5. Tap **Back to my project**.

**Pass if:** the link appears in the field, the model opens under its name, and **Back to my project** returns to what you had.

**Answer:** validation

#### H13 · Open a Mail attachment in the iOS app

`io-057` #1 · iPhone · 4 min · filed 2026-12-20 · **waits on:** an app build that includes `io-057`

**Steps:** 1. Mail yourself a project saved from WarpCad and a small text log renamed `log.ndjson`. 2. In Mail, touch and hold the project attachment, then **Share → Open in WarpCad**. 3. Do the same with `log.ndjson`. 4. In the Files app, open **On My iPhone → WarpCad**.

**Pass if:** the project opens; the log says *Couldn't open log.ndjson*; the folder has a copy of the project and no `log.ndjson`.

**Answer:** validation

#### I22 · Export STL from a shared link on the iPhone

`ui-166` #1 · iPhone · filed 2026-12-02 · after the next deploy

**Steps:** 1. After the change is live at app.warpcad.com, open a share or gist link with two parts in Safari. 2. Tap **Export STL…**, leave both ticked, tap **Export**. 3. Open the download in Files and tap the zip. 4. Repeat with one part ticked, and share that STL to your slicer app if you have one.

**Pass if:** The sheet's buttons are easy to hit with a thumb, some model stays visible, the zip unpacks to two STLs, and the single STL opens or shares.

**Answer:** validation

#### H14 · The result colours and their legend on a real phone

`render-012` #1 · iPhone · filed 2026-12-22 · after the next deploy

**Steps:** 1. After the change is live at app.warpcad.com, a stored example field stands in for the real tool (`analyse_stress`, `ai-080`, is not built yet), so use the e2e build or the dev bridge if the hosted app cannot show it: run the clamped-bar strength check in the Assistant and tap **Show on part**. 2. Look at the bar under the toolbar: are the lowest and highest values and **Peak** readable, and is **Close** easy to hit with a thumb? 3. Select two parts so the toolbar grows a row: does the bar still clear it? 4. Tap **Deflection**, then orbit with one finger and zoom with two. 5. Tap **Close**: do the part's own colours and the move handles come back?

**Pass if:** the bar never covers the toolbar, the view cube or the navigation pad; the colours run smoothly from blue to red with no stray purple edges; orbiting and zooming stay smooth with the colours on; **Close** returns the exact colour. **Fail** with what you saw (type it in Other).

**Answer:** validation

#### H15 · The navigation button above an Analyse panel on a real iPhone

`ui-215` #1 · iPhone · 2 min · filed 2026-12-25 · **waits on:** `ui-215` being in the deployed app

**Steps:** 1. Add a Cube, open the Inspector and tap **Will it tip?**. 2. Tap the navigation button above the panel, then **+** once. 3. Close the popup with the same button, tap **Show on part**, and open it again.

**Pass if:** the button is just above the panel both times, the popup is wholly on screen above the home indicator, the marker stays visible with it open, and **+** zooms.

**Answer:** validation

#### H16 · Show on part above the Assistant sheet on a real iPhone

`ui-217` #1 · iPhone · 2 min · filed 2026-12-25 · **waits on:** `ui-217` being in the deployed app, and an Assistant key or a connected agent

**Steps:** 1. Ask the Assistant: *Make a 10 x 10 x 500 mm spar standing up, then check it as a clamped bar with 2 kg on its top end.* 2. Tap **Show on part** on the result card. 3. Drag to orbit once around the part.

**Pass if:** after step 2 the whole bar, the ring and its label are above the sheet without tapping **Fold**, and orbiting in step 3 feels normal.

**Answer:** validation

#### H17 · Scroll a long list of names in History on a real iPhone

`ui-220` #1 · iPhone · 2 min · filed 2026-12-25 · **waits on:** `ui-220` being in the deployed app

**Steps:** 1. Drag in a Cube and then four Cylinders that overlap it. 2. Select the Cube first, tick the four Cylinders in the **Objects** list and press **Subtract**. 3. Open History and tap the Subtract row. 4. Swipe up inside the list of names under the row.

**Pass if:** the row reads `Subtract` with three names and `+ 2 more`, and the swipe in step 4 moves the names (to `Cylinder 4`) without dragging the whole sheet or page.

**Answer:** validation

#### H18 · The offline strip under an Analyse panel on a real iPhone

`ui-223` #1 · iPhone · 2 min · filed 2026-12-26 · **waits on:** `ui-223` being in the deployed app

**Steps:** 1. In Safari, Settings → Safari → Advanced → Website Data, remove `app.warpcad.com` (this removes projects saved there, so save any you want first). 2. Open https://app.warpcad.com and wait for **WarpCad is ready to work offline**; do not tap **OK**. 3. Drag in a Cube, open the Inspector and tap **Will it tip?**. 4. Tap the Inspector's tab, then fold it again.

**Pass if:** the panel sits on the two tabs, the tabs sit on the strip, step 4 opens the Inspector, and **OK** is above the home indicator. **Fail** also if the empty space under the Library tab looks wrong.

**Answer:** validation

#### H19 · The Assistant's message box on a small iPhone with the keyboard up

`ui-233` #2 · iPhone (SE or mini size best) · 3 min · filed 2026-12-27 · **waits on:** `ui-233` being in the deployed app

**Steps:** 1. Open https://app.warpcad.com with your API key saved and tap **Assistant**. 2. Tap the message box so the keyboard comes up, type a few words. 3. With the keyboard still up, drag the conversation above the box. 4. Put the keyboard away and tap **Tall**, then **Half**.

**Pass if:** the message box and **Send** stay above the keyboard the whole time, the middle of the sheet scrolls, and after step 4 nothing is cut off.

**Answer:** validation

#### H20 · The Assistant on an iPhone held sideways, with the keyboard up

`ui-236` #1 · iPhone · 3 min · filed 2026-12-27 · **waits on:** `ui-236` being in the deployed app

**Steps:** 1. Open https://app.warpcad.com with your API key saved and turn the phone on its side. 2. Tap **Assistant**, then **Half**. 3. Tap the message box so the keyboard comes up and type a few words. 4. Put the keyboard away, tap **Tall**, then **Half**, then **Fold**.

**Pass if:** the message box and **Send** stay on screen and can be tapped in Half and Tall, with and without the keyboard, and **Fold** gives the view back.

**Answer:** validation

### 5c. Either device (14 checks, ~41 min)

Do these on whichever device you are holding at the end of 5a or 5b.

#### E1 · overlay and annotation sync out of Viewport.vue

`ui-108` #2 · either · filed 2026-11-17

**Check:** Scenario 7 touch navigation by hand on a touch device (this run used mouse only)

**Answer:** validation

#### E2 · Three sketch pickers moved onto SegmentedToggle

`ui-122` #2 · either · filed 2026-11-16

**Check:** Feel: the three adopted rows read as the segmented style on a phone and a tablet, with tap targets at tap size.

**Answer:** validation

#### E3 · The iOS status bar and launch screen follow the theme

`ui-121` #1 · either · filed 2026-11-16

**Check:** On the iPhone or iPad, with the device in Dark, open Help, tap **Light** (then **Minimal**, then **System**): the clock and battery turn dark at once, and back to light on System

**Answer:** validation

#### E4 · The iOS status bar and launch screen follow the theme

`ui-121` #2 · either · filed 2026-11-16

**Check:** Cold-launch with the device in Light: the launch frame is light grey, not dark, before the app draws (the asset catalog has both variants; the frame was not captured)

**Answer:** validation

#### E5 · The 3D view's colours on a real GPU and screen

`render-008` #1 · either · filed 2026-11-14

**Check:** On a real phone or iPad, switch System/Dark/Light in the Help footer with a cube, a cylinder and both selected: the body, amber selection, teal secondary selection and red/green axis lines are distinct and comfortable against the ground in both themes (light-theme axes are now deeper than dark's).

**Answer:** validation

#### E7 · Theme switch: System, Dark, Light

`ui-113` #1 · either · filed 2026-11-13

**Check:** On a real iPhone or iPad set to Dark, choose Light in Help, then reload and cold-start the installed app: the dark frame before the light theme applies is brief enough not to read as a flash

**Answer:** validation

#### E8 · Hinge between: tapping an edge with a real finger

`core-098` #1 · either · filed 2026-12-02

**Check:** 1. Place two cubes side by side so their top edges meet. 2. Select both and tap **⊶ Hinge between**. 3. Tap the edge where they meet. 4. Tap **Hinge**, then Undo. Use the current local build; a deployed build does not have this yet.

**Pass if:** the shared edge is picked within two taps without zooming, a one-finger drag turns the view without picking, and Undo brings both cubes back.

**Recorded under:** `core-098` (VERIFY.md, row 1). Playwright's emulated touch picked the edge on all three engines' phone projects.

**Answer:** validation

---

#### E9 · Opacity slider under a real finger, inside the scrolling Inspector sheet

`ui-174` #1 · either (iPhone best) · filed 2026-12-06

**Check:** 1. Use the current local build; a deployed build does not have this yet. Drag a Cube into the view and tap it so the Inspector sheet opens. 2. In the Color section, tap **See-through**, then drag the **Opacity** slider's thumb left and right with one finger. 3. Start a swipe on the slider that is mostly up or down, so the sheet scrolls. 4. Tap **Undo** once.

**Pass if:** the thumb follows the finger and the cube changes as it moves, a mostly vertical swipe scrolls the sheet and leaves the opacity as it was, and one Undo takes the whole drag back.

**Recorded under:** `ui-174` (VERIFY.md, row 1). Emulated touch on Chromium at 390 and 820 px passed, and the slider drops its preview if a touch is cancelled (`pointercancel`); a real iOS scroll gesture was not driven.

**Answer:** validation

---

#### E10 · Tilt test with a finger on real glass (ui-177)

`ui-177` #2 · either · filed 2026-12-13

**Check:** On the live app, put a Pi and a cube beside it, select the cube, tap **Tilt test**, tap one of its bottom edges and drag **Tilt** slowly with your finger. The edge is easy to hit, the thumb follows without lagging or scrolling the page, red appears as the finger moves, and at iPhone width the panel leaves the model visible.

**Answer:** validation

---

#### E11 · Show collisions with a finger on real glass (ui-178)

`ui-178` #1 · either · 3 min · filed 2026-12-13

**Steps:** 1. Use the current local build or the live app once it is deployed. Put a Raspberry Pi 5 in the view, then a Cube beside it, and tap the cube. 2. Drag one of its arrows with one finger, slowly, all the way over the board, and keep the finger down for a moment. 3. Lift. 4. Tap **Undo**.

**Pass if:** the cube follows the finger the whole way (it does not stop part-way), the parts it touches turn red while the finger is still down, a note above it names what it hits after you lift, the page never scrolls, and Undo puts it back with the red gone.

**Answer:** validation

#### E12 · Installed app's title bar follows the chosen theme (ui-194)

`ui-194` #1 · either (desktop Chrome, then Android) · 2 min · filed 2026-12-20

**Steps:** 1. Install the app from the live site (Chrome: the install icon in the address bar; Android Chrome: Add to Home screen). Open the installed app. 2. File ▾ → Appearance…, choose **Light**. 3. Look at the title bar (desktop) or status bar (Android), then open the task switcher and look at the app's card. 4. Choose **System** again and, if the device is dark, look once more.

**Pass if:** with Light chosen the title bar and status bar are the pale grey-blue of the app's background, not near-black; with System they follow the device again.

**Answer:** validation

#### E13 · Solve about 100,000 unknowns on a phone (core-139)

`core-139` #1 · iPhone or iPad · 5 min · filed 2026-12-23

**Steps:** 1. On the Mac, run `node bench/analysis-solve.mjs --case laplace --runs 3` and note the laptop figure (0.14 s on the M4 Pro). 2. The solver is not mounted in the app yet, so there is nothing to tap; when `core-141` lands its Analysis card, this item becomes: open a 100,000-voxel part on the phone, run the stress check, and time it. 3. Until then, say **Defer**. `core-141` has landed the solver (default mesh: 30,000 cells, about 95,000 unknowns) and it now also gates the solver's default mesh: the throttled-Chromium proxy on the main-thread fallback measured 24 s at 4x and 36 s at 6x slowdown (5.6 s in a worker, 5.8 s unthrottled), so a real phone reading decides whether the default of 30,000 cells and the 100 ms slices of the fallback are right. `ai-080` is the first thing that mounts it.

**Pass if:** the solve finishes in under 10 s on the phone (the laptop does it in 0.14 to 4.2 s), the stress solve of the default 30,000-cell mesh finishes in tens of seconds at most, and the page stays responsive while it runs. Record the figure in `bench/results/` and in `docs/decisions/3d-print-analysis.md`.

**Answer:** validation

#### E14 · Time Vibration on a phone or tablet (perf-011)

`perf-011` #1 · iPhone or iPad · 4 min · filed 2026-12-24 · **waits on:** the next release on `app.warpcad.com`

**Steps:** 1. Open the app. Drag in two cubes. Size one 40 x 20 x 4 mm, centred at X 0, Y 0, Z 2. Size the other 4 x 20 x 34 mm, centred at X -18, Y 0, Z 17. 2. Select both and **Union**, then select the new body. 3. Scroll the Inspector to **Analyse**, tap **Stress analysis**, choose **Vibration**, tap **-X** under **Held face**, tap **Run** and start a stopwatch. 4. Note the seconds, the frequency, and whether the page stayed open and answered to a drag.

**Pass if:** a frequency of about 741 Hz appears before the two-minute cap (the Mac takes 10 to 21 s), the view still turns while it solves, and the tab is not reloaded or closed. Type the seconds in Other.

**Answer:** validation

---

#### E16 · Time Vibration on a thin-walled box on a phone or tablet (perf-012)

`perf-012` #1 · iPhone or iPad · 5 min · filed 2026-12-24 · **waits on:** the next release on `app.warpcad.com`

**Steps:** 1. Open the app. Drag in a cube and size it 60 x 40 x 30 mm at X 0, Y 0, Z 15. 2. Drag in a second cube and size it 56 x 36 x 40 mm at the same position. 3. Select the large one, then the small one, and tap **Subtract**, so a rectangular tube with 2 mm walls is left. Select it. 4. Scroll the Inspector to **Analyse**, tap **Stress analysis**, choose **Vibration**, tap **-X** under **Held face**, tap **Run** and start a stopwatch. 5. Note the seconds, the frequency, and whether the page stayed open and answered to a drag.

**Pass if:** a frequency of about 175 Hz appears before the two-minute cap (the Mac takes 23 to 44 s), the view still turns while it solves, and the tab is not reloaded or closed. This one holds about twice the memory of E14's bracket. Type the seconds in Other.

**Answer:** validation

#### E17 · A new Analyse result comes into view on a real phone (ui-232)

`ui-232` #5 · iPhone or iPad · 3 min · filed 2026-12-26 · **waits on:** the next release on `app.warpcad.com`

**Steps:** 1. Open the app. Drag in a cube and size it 60 x 12 x 6 mm. 2. In the Inspector, scroll to **Analyse** and tap **Strength check**. 3. Type `2` in **Load** and, with the keyboard still up, tap **Check**. 4. Scroll the panel up to the form, change **2** to **3**, and tap **Check** again.

**Pass if:** both times the figures (**Load**, **Peak stress** and "Most stressed…") are at the top of the panel without you scrolling, and the page behind does not move.

**Answer:** validation

---

#### E15 · Does Lighten finish within its 5 minutes on a phone (ui-210, ai-086)

`ui-210` #1, `ai-086` #1 and #2, `perf-016` #1, `perf-018` #1 · iPhone or iPad · 14 min · filed 2026-12-24, widened 2026-12-25, figures updated 2026-12-26 (perf-014, core-156), 2026-12-27 (perf-016) · **waits on:** the next release on `app.warpcad.com`

**Steps:** 1. Open the app. Drag in two cubes. Size one 40 x 20 x 4 mm, centred at X 0, Y 0, Z 2. Size the other 4 x 20 x 34 mm, centred at X -18, Y 0, Z 17. 2. Select both and **Union**. 3. In the Inspector, scroll to **Analyse** and tap **Lighten**. Tap **−X** under Held face, **+X** under Load face, type `20` in Force, tap **−X** under Keep solid, set Keep to `40`, and tap **Lighten**. 4. Time it until the figures appear, keeping the screen on. 5. Tap **Discard**, then **Done**. Start a new project, drag in a cube, size it 60 x 20 x 30 mm at X 0, Y 0, Z 15, and lighten it the same way with `222` in Force. Time it again. 6. When it says **Editable**, tap **Apply**, open **History**, tap **Pockets**, **Edit**, drag one point with a finger, tap **Done**, then **Undo** twice.

**Pass if:** both results appear without the page being reloaded or closed (on the laptop the bracket, which prints as it sits, takes about 80 s and now peaks at 265 to 350 MB of WebKit tab memory, where before `perf-016` it could reach 5 GB; other brackets up to 185 s; the block about 1¼ minutes; it stops by itself at 5). The bracket should say either **Editable: 2 pockets in two sketches** or a mesh with a reason: on a phone the app may give up on pockets early and give the mesh, a point can be picked and dragged, and two Undos bring the block back. Type both times in Other, and whether the outlines were easy to edit.

**Answer:** validation

---

## 6. Start now, check later

Each has a start step and a check step, hours or days apart. `/owner later` asks for the start, records the
date, and asks for the check when it falls due.

#### W1 · Overnight relaunch (Gate 1 D4)

`testing-037` #D4 · iPad · 2 min · filed 2026-11-16 · **start:** in the evening

**Steps:** Evening: open a project in the iPad app, wait for Saved, leave the app in the background. Next morning: open WarpCad from the home screen.

**Pass if:** The project is there, unchanged, with no error.

**Answer:** validation

#### W2 · iPad: 15 minutes in the background with a heavy project

`build-033` #1 · iPad · 3 min · filed 2026-11-15

**Steps:** Open a heavy project (24 bodies), wait for the saved indicator, switch to another app for 15 minutes, come back.

**Pass if:** The project is there with no tap, and History lists what you placed.

**Answer:** validation

#### W3 · iPhone Safari: seven days unused

`io-028` #1 · iPhone · 2 min · filed 2026-11-13

**Steps:** Day 0: in iPhone Safari (not the home-screen app) make a project, wait for Saved. Do not open WarpCad in that Safari for seven days. Day 7: open it.

**Pass if:** Either the project is back, or a clear **Your browser cleared WarpCad's saved data** message shows. Fail on a silent empty project.

**Answer:** validation

#### W4 · Installed PWA picks up a new deploy on reload

`build-005` #1 · iPhone · 3 min · filed 2026-10-17 · **waits on:** the next deploy to Pages

**Steps:** After the next deploy: on the home-screen app, reload once or twice, then open Help.

**Pass if:** Help's version line shows the new commit, with no site-data clearing.

**Answer:** validation

#### W5 · Update banner across a deploy

`build-005` #2 · iPhone · 2 min · filed 2026-10-17 · **waits on:** the next deploy to Pages

**Steps:** Leave the home-screen app open across a deploy, then return to it within 30 minutes.

**Pass if:** The banner *A new version of WarpCad is available.* appears; **Reload** applies it and the project survives.

**Answer:** validation

#### W6 · iPhone Safari: standing instructions after seven days

`ai-003` #2 · iPhone · 2 min · filed 2026-10-06

**Steps:** Day 0: open a file with standing instructions, press **Use this project's instructions**. Day 7+: come back.

**Pass if:** The choice is remembered, or the app asks again cleanly. Fail on a broken state.

**Answer:** validation

#### W9 · Playwright 1.66.0 is out

`testing-059` #3 · Mac · 1 min · filed 2026-12-05 · **waits on:** the 1.66.0 release

**Steps:** 1. In Terminal: `cd ~/src/@WarpCad/warpcad && npm view @playwright/test version`. 2. If it prints 1.66.0 or later, run `/fix-todo testing-059`.

**Pass if:** It prints 1.66.0 or later and the task has been started. If it still prints 1.65.x, choose Skip.

**Answer:** action

---

## 7. At the printer or bench

Needs printed parts, calipers or a real object. Print the files the item names, then answer.

#### X1 · seam profiles: sliding dovetail, puzzle tabs, half lap, finger joint

`core-075` (seam profiles: sliding) #1 · filed 2026-10-27

**Check:** Print both halves of a 200 x 60 x 8 mm panel split with **Half lap** at 0.2 mm clearance: does the lap go together without sanding, and does `assembly.txt` read correctly against what is on the bench?

**Answer:** validation

#### X2 · seam profiles: sliding dovetail, puzzle tabs, half lap, finger joint

`core-075` (seam profiles: sliding) #2 · filed 2026-10-27

**Check:** Print a **Sliding dovetail** split: does B slide on along the rail the way `assembly.txt` says, snug but not stuck?

**Answer:** validation

#### X3 · loose tenons and disc magnets

`core-075` (loose tenons and disc) #1 · filed 2026-10-27

**Check:** Print `plank-tenon-x2.stl` flat on the owner's printer at 0.2 mm clearance: does the chamfered side print clean without supports, and does the tenon go into both mortises with a push fit (not slop, not a hammer)?

**Answer:** validation

#### X4 · loose tenons and disc magnets

`core-075` (loose tenons and disc) #2 · filed 2026-10-27

**Check:** Glue a real 6 × 3 mm magnet into a pocket: does it sit flush with the cut face, and do the pieces attract with the `assembly.txt` mark-out / mark-in rule?

**Answer:** validation

#### X5 · Butterfly keys

`core-075` (Butterfly) #1 · filed 2026-10-27

**Check:** Print the plank's `plank-butterfly-key-x2.stl` and press a key into its pocket on the owner's printer: does it go in by hand, and does it hold?

**Answer:** validation

#### X6 · Phone library item: plateau width and length, and the case's size

`core-057` #1 · filed 2026-10-15

**Narrowed 2026-12-05 (`testing-055`):** Apple's iPhone 17 Pro drawing (https://developer.apple.com/download/files/accessories/dimensional-drawings/iphone-17-pro.pdf, sheet 1) settles the body (150.01 x 71.85 x 8.75; WarpCad 150.0 x 71.9 x 8.75) and the depth of the back: plateau face 2.55 mm, camera glass 4.43 mm (2.55 + 1.88) behind the back plate, against the stand-in's single 4 mm block (`core-110`). The lenses it places all fall inside the stand-in's 71.9 x 44 mm plateau. It dimensions no plateau width or length, and no case. Other phone models were not compared.

**Check:** Hold a real phone in its case against the placed stand-in (iPhone 17 Pro, or whichever you own): is the plateau's width and length, and the case's added width and length, within a millimetre or two? Adjust with Case enlarge and note the real caliper numbers here.

**Answer:** validation

#### X7 · Phone library item: model, case, enlarge and separate plateau

`core-057` #2 · filed 2026-10-15

**Check:** Print or cut a pocket from a Subtract of `plateau` and test-fit the phone: does it lie flat with the camera in the pocket?

**Answer:** validation

#### X8 · Print prep: split, joint and Print pieces

`io-007` #1 · filed 2026-10-10

**Check:** Print the tongue-and-groove wing halves (and a pins-and-sockets pair on a thicker bar) with the default 0.2 mm clearance and see whether they press together. There is no printer-tolerance setting, so 0.2 mm is a guess for a typical FDM printer.

**Answer:** validation

#### X9 · Curve helpers and a lofted wing

`sketch-008` #1 · filed 2026-10-09

**Check:** Print the docs' wing panel (2412, 120 mm to 70 mm, Offset X 30, Twist -2, 200 mm span) and judge whether the sweep and washout look right; also whether twisting about the leading edge (the slice origin) is the pivot a wing designer expects, or the quarter-chord would feel better

**Answer:** validation

#### X10 · AI vision and measurement tools

`ai-007` #3 · filed 2026-10-09

**Check:** `check_clearance` over-reads slightly where two edges cross at the closest point (documented). Compare against a real Pi-and-case gap you can measure by hand.

**Answer:** validation

#### X11 · Auto-trace a photographed part to scale

`sketch-004` #1 · filed 2026-10-06

**Check:** **Real phone photo, start to finish (scenario 20 with a real object):** photograph a ~100 mm part beside a ruler from straight above, load it, Set scale, Auto-trace, clean up, Linear to its thickness, Done, then measure the body's width in the Inspector against the object (expect within 1 mm). Then **Share via gist and load it in a second browser**: the photo and its scale come back. The fixture is a flat-shaded JPEG; a real photo has shadows, glare and uneven light.

**Answer:** validation

#### X12 · Auto-trace a photographed part to scale

`sketch-004` #2 · filed 2026-10-06

**Check:** **Trace quality on a real photo:** does a tap inside the part follow its edge, or does the shadow join the part (outline too big on one side) or a glare patch split it? Try **Adjust → Threshold** off Auto and nudge it: does the outline re-trace in place to something better, and is the *Auto (n)* readout useful as a starting point? Is the default **Tolerance 0.5 mm** a good balance between point count and fidelity for a printed replacement?

**Answer:** validation

#### X13 · Design resolution and export resolution

`core-035` #1 · filed 2026-09-28

**Check:** Print a Ø22 bore (or a bearing seat) exported at **Normal** and again with **Export → Resolution: Print**, and measure both across the flats with calipers. Print should be measurably closer to nominal (docs/resolution.md's table: 0.084 vs 0.019 mm undersize). Open both STLs in a real slicer first; it should report no repairs

**Already known:** 2026-11-07: The slicer half (both STLs open in Cura with no repairs) moved to `FIND-testing-023`; printing and caliper measurement stay here. 2026-11-14 (`FIND-testing-023`, slicer half **OK**): a 40 x 40 x 20 mm block with a Ø22 mm cylinder subtracted, exported through File ▾ → Export… with Resolution **Same as design (Normal)** and with **Print**. `CuraEngine` 5.13.0 (stock Ultimaker Original) slices both with …

**Answer:** validation

#### X14 · A printed gear's bore, flat, keyway and set screw fit

`core-048` #1 · printer · 20 min plus print · filed 2026-11-26

**Steps:** 1. In WarpCad drag **Spur gear** into the view. 2. Open **Shaft & hub**: set **Bore** to your shaft's diameter, **Bore fit** to **Close**, turn on **D-flat** (or **Keyway**) at your shaft's size, then **Hub** and **Set screw** with **Trapped nut** set to Yes. 3. **File ▾ → Export**, STL, and print it flat. 4. Push it on the shaft, slide an M3 nut into the slot and tighten the screw.

**Pass if:** the gear goes on by hand without play, the nut slides into its slot without trimming, and the screw holds the gear on the shaft.

**Answer:** validation

#### X15 · A printed gear pair turns

`ui-057` #1 · printer · 10 min plus print · filed 2026-11-26

**Steps:** 1. Drag **Gear pair** into the view and export it as STL. 2. In your slicer, split it into two objects, lay both flat and print. 3. Put them on two pins 42 mm apart (the **Centre distance** the Inspector shows) and turn one by hand.

**Pass if:** they turn through a full revolution without binding. If they bind, say how much play they would need (this decides Q144).

**Answer:** validation

#### X16 · A printed planetary set assembles and turns

`core-049` #1 · printer · 15 min plus print · filed 2026-11-27

**Steps:** 1. Drag **Planetary gear set** into the view, set **Module** to `2` and keep the other sizes. 2. **File ▾ → Export**, STL. 3. Open it in your slicer and note any mesh repair warning. 4. Split it into separate objects (nine: sun, three planets, ring, carrier, three pins), lay each flat on the bed and print. 5. Push the pins into the carrier, put the sun and planets on, slide the ring round them and turn the sun with the ring held.

**Pass if:** the slicer splits the file into its parts, the pins fit the carrier, the planets spin on the pins and the set turns a full revolution without binding.

**Answer:** validation

---

#### X17 · A printed M10 thread rod turns into its nut

`core-074` (threads) #1 · filed 2026-11-28

**Check:** 1. Print `TODO/owner-media/core-074-m10-rod.stl` (20 mm long) and `core-074-m10-nut.stl`, both standing on end, 0.2 mm layers or finer, no supports. 2. Thread the nut onto the rod by hand. **Pass if** it starts without cross-threading and runs the full length without tools and without rattling. If it binds or is loose, type which. (Since `ui-080` you can also make a pair at any size in the app: Library, **Threads**, **Rod + hole pair**.)

**Answer:** validation

---

#### X18 · A printed hinge turns, and a bolted clevis holds an angle

`ui-165` (hinges in the Library) #1, moved from `core-095` #1 · filed 2026-11-29

**Check:** 1. Open the app, Library, **Hinges**. On the **Hinge** row leave **Pin** on **Print-in-place hinge**, drag it into the view, and export it as STL (defaults: 40 mm, 5 knuckles, 0.4 mm clearance). 2. Print it flat, hinge axis parallel to the bed, no supports, and snap the knuckles free with a gentle twist. 3. On the **Clevis pivot** row set **Pin** to **Bolted clevis pivot**, drag it in, set **Bolt** M5, **Spring washer** Split at Head, **Nut** Trap, and export it. 4. Print it, press an M5 nut into the trap, fit a split washer and a plain washer under the head of an M5 × 20 socket bolt, and tighten from the head. **Pass if** the butt hinge turns through its range without breaking a knuckle, and the clevis holds any angle you leave it at without the nut spinning in its trap. If either fails, type what happened (fused knuckles, loose, nut spins).

**Answer:** validation

#### X19 · Print and break the test coupons (PLA and PETG)

`testing-076` #1 · printer · 180 min plus print · filed 2026-12-22

**Steps:** 1. Open `bench/fixtures/analysis-coupons.warpcad` in the app and export the three bending bars (flat, on edge, standing) as STL, one file each. 2. Print three of each pose in PLA and three in PETG (18 bars) with the settings in `bench/fixtures/analysis-coupons.md`, and caliper each bar's width and height at mid-length. 3. Break each bar over a 60 mm span at mid-span, with a luggage scale or stacked weights, as that page says, and read the load at break in kg. 4. Fill one row per bar in a copy of `bench/fixtures/analysis-coupons-template.csv` (`material,orientation,bar,load_kg`); leave a bar blank if it slipped.

**Pass if:** all 18 bars have a load, and `node bench/coupon-strength.mjs <your csv>` prints a table with three bars per group and standing over flat below 1 for both plastics. Type the CSV's path in Other, or paste its rows.

**Answer:** action

#### X20 · Print a two-colour part from a WarpCad 3MF

`io-066` #2 · printer · 20 min plus print · filed 2026-12-25 · **waits on:** M50

**Steps:** 1. Take the two-colour file from M50, or one of your own made the same way. 2. In your slicer give each part a filament and slice it. 3. Print it on the multicolour printer.

**Pass if:** each colour prints where the model has it, and the two bond where they touch with no gap. In Other, name the printer and slicer.

**Answer:** validation

## 8. Older device feel checks

Closed 2026-11-17 by Q1: the 89 rows are `N/A` in VERIFY.md (superseded), replaced by the free-form iPhone pass in §5b.

---

## 9. Parked — not asked

Reopen any of these by telling an agent "unpark Z<n>".

| Item | Row | Check | Why it is parked |
|---|---|---|---|
| Z1 | `testing-037` #E6 | Anthropic key survives relaunch (optional, spends tokens) | needs a real Anthropic API key (bills tokens; parked 2026-11-07) |
| Z2 | `build-035` #3 | Gate 3 of `TODO/RELEASE-CHECKLIST.md`: after `ios:release` validates the signed archive, App Store Connect raises no privacy-manifest … | App Store Connect; native uploads are held |
| Z3 | `build-035` #4 | App Store Connect, App Privacy: answer **Crash Data** collected, **not linked to you**, **not used for tracking**, purpose **App … | App Store Connect; native uploads are held |
| Z4 | `build-033` #2 | On the iPad, if iOS kills the web content a second time within a few seconds of a reload, the window stays as it is (dark, empty); closing … | cannot be triggered on demand; note it if it ever happens |
| Z5 | `testing-032` #1 | With the in-app Assistant and a key (deferred, cost): does the activity row read *Set piModel to 5* with the impact line once `FIND-ai-040` … | needs a real Anthropic API key (bills tokens; parked 2026-11-07) |
| Z6 | `build-029` #4 | Windows and Android: the same, when a machine or emulator is available | needs Windows or Android hardware you do not have here |
| Z7 | `build-024` #1 | Android launcher and recents show the WarpCad cube under circle, squircle and square masks | needs Windows or Android hardware you do not have here |
| Z8 | `build-024` #2 | No white frame at launch, status and navigation bars are `#10131a` | needs Windows or Android hardware you do not have here |
| Z9 | `build-023` #4 | Windows taskbar and Start menu show the tile | needs Windows or Android hardware you do not have here |
| Z10 | `io-016` #5 | Stage 2: how a share link looks and behaves in Gmail on Android (linkified whole? the Shared view opens in Chrome from the Gmail in-app … | needs Windows or Android hardware you do not have here |
| Z11 | `build-016` #6 | Part 6 lawyer review of `CLA.md`, governing-law clause (placeholder), AI authorship, docs-licence choice; record reviewer and date in the … | Part 6 legal review: you decided 2026-11-07 not to use a lawyer; it gates only the App Store submission, which is held |
| Z12 | `ai-023` #1 | Register the live endpoint with GitHub Copilot's MCP support (the reported failure was never reproduced), enable 15 minutes, and ask it to … | only if you use GitHub Copilot |
| Z13 | `ai-011` #1 | Run `ANTHROPIC_API_KEY=… npm run eval:ai` once (about $1-3 at the default model; `--max-cost` caps it), look at `bench/results/ai/*.md`, … | needs a real Anthropic API key (bills tokens; parked 2026-11-07) |
| Z14 | `ai-011` #2 | Calibrate the case thresholds against that first run: the hole volume range (60500-63800), bracket fill (at most 0.85), wing length … | needs a real Anthropic API key (bills tokens; parked 2026-11-07) |
| Z15 | `ai-008` #2 | Real iPhone: **Attach** opens the camera / photo picker, the phone half sheet shows the Confirm card without scrolling, the overlay … | needs a real Anthropic API key (bills tokens; parked 2026-11-07) |
| Z16 | `ai-006` #2 | On a phone, **Attach image** offers the camera as well as the photo library, and a photo taken there arrives as a thumbnail | needs a real Anthropic API key (bills tokens; parked 2026-11-07) |
| Z17 | `ai-004` #2 | On a real iPhone and iPad (Safari), save a key, close the tab, reopen the next day: still **Connected**, or it falls back to the key sheet … | needs a real Anthropic API key (bills tokens; parked 2026-11-07) |
| Z18 | `ai-002` #1 | Send `createToolRegistry().definitions('ai')` as `tools`, each `{ name, description, input_schema: toStrictWire(inputSchema) … | needs a real Anthropic API key (bills tokens; parked 2026-11-07) |
| Z19 | `ai-002` #2 | Measure the real tool-list size with `count_tokens`. If `apply_records`' duplicated schemas cost too much, decide (with `ai-011`) whether … | needs a real Anthropic API key (bills tokens; parked 2026-11-07) |
| Z20 | `io-065` #1 | Android: tap a `.warpcad` in Files, from Gmail and from Drive; WarpCad is offered, the project opens, a second tap while the app runs opens the next one, and a file that is not a project is refused by name | needs Android hardware you do not have here; the Kotlin and the manifest filters have never run on a device or emulator |

---

## Answered

One line per answered item, newest first: `YYYY-MM-DD · <code> · <answer> · <where it was recorded>`.

- 2026-12-24 · Q278 · Decided by you: keep saying that no safety factor is applied and asking for theirs; no unsourced minimum is named · `ai-078`
- 2026-12-24 · Q279 · Decided by you: keep both: a cancelled solve is a result with a reason, and a singular system stops early with its reason · `core-139`
- 2026-12-24 · Q277 · Decided by you: keep XFOIL off the allow-list; thin-airfoil theory covers a model wing's loads · `docs-051`
- 2026-12-24 · Q290 · Decided by you: do not download the toolchain or mesher sources yet; this task stays parked until a curved-surface stress error matters · `core-150`
- 2026-12-24 · Q289 · Decided by you: decide on `'wasm-unsafe-eval'` at adoption; the policies stay as they are, and this task checks the worker route on all three engines first · `core-150`
- 2026-12-24 · Q288 · Decided by you: measure the GMP-free fTetWild build only · `core-150`
- 2026-12-24 · Q276 · Decided by you: keep Gmsh off the list; it is looked at again only if fTetWild fails · `core-150`
- 2026-12-24 · Q275 · Decided by you: keep TetGen off the list, and do not build it even to measure it; this task covers fTetWild only · `core-150`
- 2026-12-24 · Q274 · Decided by you: keep CalculiX off the allow-list; ask again if our own solver falls short · `docs-051`
- 2026-12-24 · Q281 · Decided by you: keep both: parts touching face to face are bonded, and edge-only or corner-only contacts are separate pieces · `core-140`
- 2026-12-24 · Q280 · Decided by you: keep how the voxel mesh refuses, caps and sizes itself · `core-140`
- 2026-12-24 · Q291 · Decided by you: the result should be re-expressed as editable features; filed the research task `core-152`, and the mesh asset stays until it leads to something better · `ai-081`
- 2026-12-24 · Q301 · Decided by you: look into the modal solver's speed on the L-shaped bracket; filed `perf-011` for Opus · `ui-209`
- 2026-12-24 · Q284 · Decided by you: keep both: thermal conductivity is a required input, and still air defaults to 10 W/m²K with its warning · `core-145`
- 2026-12-24 · Q286 · Decided by you: keep all three: no default profile drag, stall warnings at 1.2 or 12°, and the real span asked for or the assumption stated · `core-146`
- 2026-12-24 · Q294 · Decided by you: keep all five assumptions, each stated in the reply · `ai-083`
- 2026-12-24 · Q295 · Decided by you: keep all four: the `balances` verdict, the signed angle, the `tilt` hand-off and the trimmed guide wording · `ai-085`
- 2026-12-24 · Q293 · Decided by you: keep all five assumptions, each stated in the reply · `ai-082`
- 2026-12-24 · Q285 · Decided by you: keep both references: 2π·AR/(AR + 2) at aspect ratio 12, and Tuck eq. 5.2 for rectangular wings · `core-146`
- 2026-12-24 · Q287 · Decided by you: keep the rough wave-making fit (1.5 % of the weight at hull speed, sixth power), stated as rough · `core-147`
- 2026-12-24 · Q283 · Decided by you: judge the plate-with-a-hole case on the finite-width factor (2.506) and maximum principal stress, and keep the warning about a peak beside a clamp, which `solveStatic.js` and `analyse_stress` already give · `core-141`
- 2026-12-24 · Q282 · Decided by you: keep refusing a body with an unsupported piece, and keep the stated default Poisson's ratio of 0.35 · `core-141`
- 2026-12-24 · Q300 · Decided by you: snap-fit, gear tooth and pressure stay with the Assistant; the Strength check panel keeps its three cases · `ui-208`
- 2026-12-24 · Q299 · Decided by you: resistance and effective power stay on both the Analyse panel and the Assistant's Hull waterline card · `ui-207`
- 2026-12-24 · Q298 · Decided by you: `analyse_frame` stays with the Assistant; no frame editor is filed · `ui-206`
- 2026-12-24 · Q297 · Decided by you: the panels keep calling each tool's own `run()`, with the smaller set of inputs; the rest stays with the Assistant · `ui-206`
- 2026-12-24 · Q296 · Decided by you: keep the analyses in the Inspector's Analyse section, not on the Operations toolbar · `ui-206`
- 2026-12-05 · Q92 · Decided by you: faces within 0.01 mm are treated as flush so the cut goes through; thicker skins are kept as entered, and a note will say when a cut leaves one · `core-111`, `ui-172`; VERIFY `ui-014` #1 Moved
- 2026-12-05 · Q93 · Settled (agent, `testing-057`, a test-only choice): leave the `> 4` guards and the fixture until someone next touches the file. The guarded X gap is 4.69 to 4.70 mm on all three phone projects, 6.57 to 6.58 mm on tablet and 33.98 mm on laptop, the same on Chromium, Firefox and WebKit, against a 0.05 mm assertion tolerance and at most 0.01 mm of measured error; 9 of 9 passed · VERIFY `data-003` #3 OK
- 2026-12-05 · M21 · Settled against Raspberry Pi's drawings (agent, `testing-055`): on the B+, 3B, 3B+, 4 and 5 sheets every dimensioned position of a modelled part agrees within 0.3 mm, and one height is out, the Pi 2/3 HDMI socket (7.4 against 6.5); no separate Pi 2 B sheet was read, and hole diameter is Q173 · VERIFY `core-014` #1 Issue; filed `FIND-core-109`
- 2026-12-05 · M6 · Pass (agent, `testing-054`): all three prompts listed; `/mcp__warpcad__start` on an empty scratch file said it was empty, asked what to build and left the file byte-identical, 5 of 5 `claude -p` runs (4 Haiku, 1 Sonnet) · VERIFY `ai-029` #1 OK
- 2026-12-05 · M9 · Fail (agent, `testing-054`): a fresh reader of the Transform fields, not told which are read-only, read Size as probably not editable in dark (medium confidence) and only weakly so in light, "in neither obvious at a glance" · VERIFY `ui-029` #1 Issue; filed `FIND-ui-170`
- 2026-12-05 · M12 · Pass (agent, `testing-054`): a box-select starts at the canvas's top-left corner through a 12 px margin, nothing and two bodies selected, 1440x900 and 820x1180, three engines; the dead zone is the visible toolbar card (712 x 126 px at laptop, 12 % of the canvas) · VERIFY `ui-083` #1 OK
- 2026-12-05 · M24 · Pass (agent, `testing-054`): throttled loads of the local build, video frames from navigation to UI in Chromium, Firefox and WebKit: no white frame after navigation or on reload · VERIFY `build-002` #1 OK
- 2026-12-05 · E6 · Pass (agent, `testing-054`): `de-DE` locale, typed `2,5` shows `2.5` in Size X, Fillet Radius and Split Offset, three engines at laptop and phone sizes; all three are text fields, so a device keyboard adds only the comma · VERIFY `ui-115` #2 OK
- 2026-12-05 · Q165 · Not asked: overtaken, `core-099` closed every remaining row on 2026-12-03, so there was nothing to accept · `done/core-099`; VERIFY `core-094` #1 N/A
- 2026-12-05 · Q151 · Not asked: overtaken, `core-091`, the task it asked to move up, shipped 2026-11-29 · `done/core-091`; see Q159
- 2026-12-05 · Q111 · Not asked: overtaken, `ui-158` (your request of 2026-11-22) replaced the triad and its phone picker with the view cube · `done/ui-158`; Q120 asks the live form
- 2026-12-05 · Q98 · Not asked: overtaken, the split ran in full: `ui-146` shipped the broken row's layout 2026-11-20 · `done/ui-146`, `done/ui-154`
- 2026-12-05 · Q97 · Not asked: overtaken, the split ran in full: `docs-038` re-recorded the five movies (dated 2026-11-19) · `done/docs-038`; remainders ran as `docs-039` to `-041`, see Q125
- 2026-12-05 · Q96 · Not asked: overtaken, the split ran in full: `ui-145` shipped all five remaining items, 7 to 9 included, 2026-11-20 · `done/ui-145`; remainders ran as `ui-153`
- 2026-12-05 · Q89 · Not asked: overtaken, the board already renders drilled: `core-034` (2026-09-30) subtracts the mounting holes from the plate and keeps `hole1`-`hole4` as hidden parts · `src/core/kernel/recipes/raspberrypi.bplus.js:66`; `done/core-034`; VERIFY `core-014` #2 OK
- 2026-12-05 · Q82 · Not asked: overtaken, there is no mismatch: V1 says `z: 1`, as this port does; "7 mm" was a misreading that `render-005` corrected (2026-10-01) · `src/core/kernel/recipes/raspberrypi.touchDisplay7inch.js:155`; `done/render-005`; VERIFY `core-033` #1 N/A
- 2026-12-05 · Q78 · Not asked: overtaken, the longest label now reads in full: driven 2026-12-05 at 1440x900 and 820x1180 on Chromium, WebKit and Firefox (select 155 to 175 px) · VERIFY `core-060` #1 OK
- 2026-12-05 · Q73 · Not asked: overtaken, fixed by `testing-001` (2026-10-15, `min-width: 132px`): driven 2026-12-05, no header button moves between `Saving…` and `Saved` on Chromium, WebKit and Firefox at 1440x900 and 820x1180 · `src/components/display/SaveStatus.vue:95`; VERIFY `docs-015` #1 OK
- 2026-12-05 · Q35 · Not asked: overtaken, `core-063` (2026-10-17) removed that refusal: **Apply** stays enabled and the foreign step is left out of the copies; it refuses only when that step is the only one aimed at the seed · `src/stores/repeat.js` `applyReason`; `done/core-063`; VERIFY `ui-069` #1 N/A; Q37 asks the live form
- 2026-12-03 · W8 · Passed: two loads from v1.30.0 in Safari (the owner’s word) arrived with `browser` = `webkit` on all six timings · `VERIFY.md` perf-008 #1
- 2026-12-03 · W7 · Passed: three loads from v1.29.0 arrived with a release and a `visit`, and no label of ours outside `docs/privacy.md`; the SDK also adds a sequence counter, now listed there. The browser name Sentry was said to add did not arrive · `VERIFY.md` perf-007 #1; `done/perf-008`
- 2026-12-03 · Q168 · Not asked: overtaken, `core-103` was run by id and the crests are round · `done/core-103`; see Q170
- 2026-12-03 · Q166 · Not asked: overtaken, `core-100` was run by id · `done/core-100`; see Q168
- 2026-11-28 · Q139 · Build the bevel hub features (`core-087` run by id) · `core-087` done; see Q149
- 2026-11-17 · M3 · Pass · VERIFY `ui-018` #1 OK
- 2026-11-17 · M1 · Fail: the cube mark is small inside the tile · VERIFY `build-023` #3 Issue; filed warpcad-native `M19-build-041`
- 2026-11-17 · Q15 · Keep the siblings · filed `FIND-ui-141`, Next up row 89
- 2026-11-17 · Q14 · Add the result to the text and redo the GIF · `FIND-docs-036`; VERIFY `docs-013` #2 Moved
- 2026-11-17 · Q13 · Label + one sentence · `FIND-docs-036`; VERIFY `docs-014` #3 Moved
- 2026-11-17 · Q12 · New image-notice wording · `FIND-ui-129`; VERIFY `ai-008` #6 Moved
- 2026-11-17 · Q11 · Add Min/Max fields · filed `FIND-ui-140`, Next up row 88
- 2026-11-17 · Q10 · Reword the paragraph and re-record both GIFs · filed `FIND-docs-037`, Next up row 87
- 2026-11-17 · Q9 · Hide the lines while rotating · filed `FIND-ui-139`, Next up row 86
- 2026-11-17 · Q8 · Strengthen the hover tint · filed `FIND-ui-138`, Next up row 85
- 2026-11-17 · Q7 · Note it for the screws work · `DEFER-core-065`; VERIFY `core-027` #1 Moved
- 2026-11-17 · Q6 · Reword for one mesh · `FIND-ui-127`; VERIFY `ui-107` #4 Moved
- 2026-11-17 · Q5 · Keep it like the Library toast · VERIFY `ui-107` #3 OK
- 2026-11-17 · Q4 · Keep the clearance defaults · `docs/decisions/ai-partner.md` Decision 14; VERIFY `ai-035` #5 OK
- 2026-11-17 · Q3 · Build all five AI tool gaps · `FIND-ai-044` Decided; un-held, Findings row
- 2026-11-17 · Q2 · Radius and spacing · `FIND-ui-123` Decided; `ROADMAP.md` row
- 2026-11-17 · Q1 · Close the 89 older feel checks; add a free-form iPhone pass · `VERIFY.md` 89 rows N/A; §5b H0
- 2026-11-17 · U5 · Done (saved as `warcad-test-nogist-token`; agent copied it to `warpcad-test-nogist-token`). Probe answered 404, not 403 · `VERIFY.md` io-017 #1 Issue; filed `FIND-io-037`, Next up row 83
- 2026-11-17 · U4 · Done (agent verified the Keychain DSN matches `SENTRY_DSN`; `--check` output unconfirmed) · `VERIFY.md` build-035 #1 OK; `FIND-testing-028`
- 2026-11-17 · U3 · Done: Safari quit, safaridriver enabled · `FIND-testing-026`; `ROADMAP.md` Next up row 82
- 2026-11-17 · U2 · Done: `testing-028` started in the Claude desktop app with computer use · `FIND-testing-028`, `ROADMAP.md` Held
- 2026-11-17 · U1 · Use my gh login (secret gists, private `warpcad-scratch`) · `FIND-testing-045`; `ROADMAP.md` Next up row 81

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

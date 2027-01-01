# BlueSky Posts

## [2026-12-28T20:20:00Z] — A groove Strength check did not see (core-215)

**Post:** WarpCad fix, not released yet: its quick Strength check could miss a narrow groove. On a test bar with a 2 mm groove it gave the same stress as with no groove; it now reads about 11 times higher. Still a hand estimate, not proof a part will hold. #CAD #3DPrinting

Built with Claude Code.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code.
**Evidence:**
2 mm groove, same as no groove, about 11 times higher -> production builds driven by script, 80 x 30 x 10 mm bar, 200 lbf down: 142 MPa before, 1590 MPa after
a hand estimate -> docs/strength-checks.md; parts that are not straight can still read low
not released yet -> committed, not pushed
**Not checked:** nothing was printed or broken; no real phone or tablet

## [2026-12-28T18:00:00Z] — Each pair of Loft slices decides for itself (core-195)

**Post:** WarpCad fix, not released yet: in a Loft of 3+ slices, one with a different number of corners could stop the others joining corner to corner. A test block's lower part read 956 mm3; it now reads the correct 1056. Some saved Lofts change shape. #CAD #OpenSource

Built with Claude Code.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
956 to 1056 -> app drive figures, this task (whole Loft 1676 to 1776, production builds, driven by script)
some saved Lofts change shape -> random-shape script, 467 of 7,700 changed
not released yet -> committed, not pushed
**Not checked:** nothing was printed or opened in a slicer; no real phone or tablet

## [2026-12-28T06:30:00Z] — Cut a wing, get a closed file (core-190)

**Post:** A box joined to or cut from a lofted wing in WarpCad could export with open sides and no warning. In one test 10 of 90 tries did; none do now. Every solid boolean merges flat faces the corrected way. Not released yet. #CAD #3DPrinting

Built with Claude Code.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code.
**Evidence:**
10 of 90 before, 0 now -> Node, 24-slice wing with a box through the registry, this task
nothing said -> production build of HEAD before the change, driven by script: 9 open sides, status Exported
every boolean on solids -> the diff, and booleans.spec.js
not released yet -> committed, not pushed
**Not checked:** nothing was printed or opened in a slicer; no real phone or tablet

## [2026-12-28T04:50:00Z] — Keep more than prints, and be told (core-198)

**Post:** Ask WarpCad's Lighten to keep more of a part than prints without support, and the extra could hang with nothing said in the panel. Now it says how much, about what share needs none, and which face to print on when it can tell. Not released yet. #CAD #3DPrinting

Built with Claude Code.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code.
**Evidence:**
1,200 mm², 71 %, −Y or +Y take 80 % -> production build, the docs' shelf example, run by script this session
nothing said before -> Node, the old source
not released yet -> committed, not pushed
**Not checked:** nothing was printed or load-tested; no real phone or tablet

## [2026-12-28T02:22:00Z] — A straight pull that bent the part (core-202)

**Post:** A straight pull could bend a lightened part in WarpCad's Stress analysis: 0.70 mm where Lighten worked out 0.26. Newly lightened meshes now save where each face's middle was, and read 0.27. Older ones need lightening again. Not released yet. #CAD #OpenSource

Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
0.704 mm before, 0.267 after, Lighten 0.261 -> Node, the 80 x 30 x 10 mm pulled bar, docs/decisions/3d-print-analysis.md, 'Stress analysis on a landed mesh'; recomputed this session
peak 17.2 MPa before, 15.2 after -> built app, Chromium and WebKit, driven by script this session
saved field, older files unchanged -> same drive: a project saved by the main build opened and gave 17.2 MPa
not released yet -> committed, not pushed
**Not checked:** nothing was printed or load-tested; no real phone or tablet

## [2026-12-28T01:14:00Z] — A phone too short for its own panel

**Post:** On a short phone window, WarpCad's analysis panel and camera button sat on top of the toolbar. Sideways, at 568x320, only 42 px can be left under it, so the panel now stands beside it, and its buttons scroll with the fields. #CAD #OpenSource

Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** production builds measured and driven by script in Chromium, Firefox and WebKit at phone, tablet and laptop sizes
**Not checked:** no real phone or tablet; no real finger

## [2026-12-27T21:34:00Z] — Turn the outlines, get the same solid

**Post:** Turning both outlines of a WarpCad Loft could change the solid: a rhombus under an L made 484 or 603 mm3. Irregular outlines and wing sections now come out the same either way. Some saved Lofts change shape. #CAD #OpenSource

Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** scripted drives of a production build (Chromium at 1440x900, WebKit at 390x844); random shapes measured by script
**Not checked:** nothing was sliced or printed; no real phone or tablet

## [2026-12-27T05:58:00Z] — A rounded corner, a stray point

**Post:** A rare WarpCad Loft bug: a point partway along a straight side of a rounded rectangle pinched the walls. 60x20 to 20x20 mm came out at 4547 mm3, now 4753. Some saved Lofts will change shape. #CAD #OpenSource

Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** old and new production builds driven in Chromium at 1440x900, the STL and 3MF exports read back closed; random shapes measured by script
**Not checked:** nothing was sliced or printed; no phone or tablet drive; no live model

## [2026-12-27T04:58:00Z] — A Loft that kept its corners

**Post:** A WarpCad Loft between two 5-point outlines, the extra point on a different side of each, joined a corner to a side point: 869.576 mm3 where 872 is right. Side points are now looked past. Some saved Lofts will change shape. #CAD #OpenSource

Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** old and new production builds driven in Chromium at 1440x900, the STL and 3MF exports read back closed; random shapes measured by script
**Not checked:** nothing was sliced or printed; no phone or tablet drive

## [2026-12-26T22:35:00Z] — Lighten waits less, and gives the same answer

**Post:** WarpCad's Lighten now cuts a quarter to half off the wait on parts pocketed in one direction: its solver works in blocks and gives the same result to the last bit. A test block went from 76 s to 40. Pockets in two directions gain little. #CAD #OpenSource

Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** old and new production builds driven in Chromium, Firefox and WebKit on one Apple M4 Pro; unit specs compare the solver bit for bit
**Not checked:** a phone or tablet
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-25T23:39:39Z] — The Analyse panel stops above the navigation pad

**Post:** In WarpCad, a tall analysis form could sit on top of the camera buttons: you clicked Pan and hit the form. The panel now stops above them, and scrolls inside itself. In a very short window it keeps 240 px and still overlaps some. #CAD #OpenSource

Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** the new laptop spec failed before the change and passes in emulated Chromium, Firefox and WebKit at laptop and tablet size; hand-driven by script in a production build
**Not checked:** a real tablet or touch laptop
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-25T18:19:00Z] — Show on part no longer hides behind the Assistant

**Post:** On a phone, "Show on part" could put the marker behind the Assistant sheet: the camera centred the part on the whole screen, sheet and all. It now frames the part in the space the sheet leaves. Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** new unit and phone specs failed before the change; marker clear of the sheet in emulated Chromium, Firefox and WebKit at phone and tablet size
**Not checked:** a real phone or tablet, and a live model (the replies were scripted)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-25T17:45:00Z] — The orbit button is no longer stuck under the Analyse panel

**Post:** On a phone, WarpCad's Analyse panel sat on top of the one button that opens orbit, pan and zoom. The button now rides just above the panel, however tall it is, and its popup opens low so your marker stays visible. Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** the new phone specs failed before the change and pass in emulated Chromium, Firefox and WebKit
**Not checked:** a real phone
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-25T06:10:00Z] — An exported union no longer loses a flat face

**Post:** Some unions of overlapping shapes exported with a whole flat face missing, and WarpCad's own check said they were fine. The face's corner directions cancelled to zero, so the exporter took it for empty. It is now written as triangles. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the filed case's downloaded STL, OBJ and 3MF had 6 unmatched sides before and 0 after, in Chromium and WebKit; CuraEngine slices the STL with no mesh warning
**Not checked:** a mesh viewer or a printer. Rare small open edges remain (2 of 5,000 random groups)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T02:15:00Z] — Double-click a project and WarpCad opens it, on Mac and Windows

**Post:** WarpCad projects are .warpcad files, and until now the Mac and Windows apps never told the system so: Finder and Explorer had no idea the app could open one. The bundles now declare .warpcad as WarpCad's own type and .ndjson as an old-format alternate, and on Windows a second double-click hands its file to the open window instead of starting another copy.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 129 Rust tests pass and the seven new ones failed before the change; a real Mac build's Info.plist lists both types; the dependency check passes
**Not checked:** a Finder double-click, and anything on Windows or Android (no machine; the Windows code was never compiled here)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T01:25:00Z] — Dropping a file works in the Mac app again

**Post:** Drag an STL, a 3MF or an image from Finder onto WarpCad's Mac app and nothing happened: the app's window shell was taking the drag before the page saw it. One window setting, and a test that pins it, hands the drop back to the page.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the native checks pass, and the new test failed before the setting changed
**Not checked:** the built Mac app and the Windows app; nobody dragged a file onto either yet
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T18:15:00Z] — Opening another project now lets go of the old one's save targets

**Post:** WarpCad now forgets where the last project was saved when you open a different one. The next Save asks where to put it, and GitHub auto-push pauses, with a line in the Replace dialog saying so. Before, a save target could carry over from one project to the next. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** new store specs and two browser specs, green in the full unit run and on two engine and screen-size combinations (Firefox tablet, Chromium laptop)
**Not checked:** the native app on a device, and a real GitHub repository (the tests use a fake)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T12:10:00Z] — The app told people their key was stored in a browser

**Post:** WarpCad's native app keeps your Anthropic key and repository token in the Keychain on iPhone, iPad and Mac, but the sheets where you paste them still said "Stored only in this browser", and the key store named an iPhone on an iPad. A wrong privacy line at the moment someone pastes a secret. Every one of those screens now takes one phrase from the store that really holds the secret: in this browser, in this device's Keychain, in this Mac's Keychain, or in this app (Android and Windows keep it in web storage). The GitHub and GitLab token dialogs say "in this app" in any native shell, because those tokens stay in web storage. The shell only reports iOS, not iPhone or iPad, so the iOS wording is "device".

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Privacy #Tauri #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `src/components/secretWording.spec.js` (every dialog on five platforms, red first) and `e2e/native-keychain.e2e.js`
**Not checked:** the wording on a real iPad or Mac (the native shell was a fake bridge in the browser), and the Android and Windows apps at all
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T10:50:00Z] — The test run now looks at how busy the machine is before it starts

**Post:** WarpCad's browser tests run on two engine and screen-size pairs at a time, with a fixed half of the computer's cores as workers. On a machine already at a load of 30 to 35 on 14 cores, that fixed count turned a 30-second per-test limit into the failure: 23 unrelated tests timed out in one run, 6 in the next, none twice, and all of them passed alone. The runner now reads the load first, prints it as its first line, and uses fewer workers when the machine is busy (one at a load of 14 or more, after waiting up to two minutes for it to fall). The limit stays at 30 seconds. A red run is followed by one re-run of just its failures with one worker; what passes alone is reported as "passed alone" and the run stays red.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Testing #Playwright #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `scripts/e2e-load.spec.js` (17 specs: idle, busy, very busy, few cores, no load figure, a fake-clock wait), red first
**Not checked:** that it ends the failures: at a synthetic load of 36 the run used one worker and had no 30-second timeouts, but 4 fast-drag tests still failed on their assertions, and the run was stopped at 1,194 of 1,901
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T09:55:00Z] — Five dialogs kept the stock button in every style

**Post:** WarpCad has six looks (Kids, Glass and so on), but only 23 of about 150 form fields used the shared field parts, so most dropdowns and tick boxes stayed in the default look. Now they all do, and a guard test fails if someone adds a raw one. #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #CSS #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `src/styles/guard.spec.js` (a failing fixture for the new rule, red first), 16 e2e specs on 9 of 9 projects, 16 docs pictures re-recorded and looked at
**Not checked:** the buttons in each of the six styles by eye (the specs run in the default one), and the real iOS app
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T06:50:00Z] — The style guard passed while 130 lines ignored the chosen style

**Post:** WarpCad has six looks, and a guard that fails the build on a hard-coded colour. It was strict and green, and an audit still found 39 focus rings written as `2px solid` in the accent colour, 67 button heights typed as 44 px, 21 blur amounts and a font stack that never read the look's own settings. Each look redefines those settings, so the typed copies ignored it. Kids raises the tap size to 48, and its neighbours stayed 44. Now the guard fails on each of them, the tree is swept, and Pixel's panels have no blur, as its design says. My first end-to-end test passed on the old code, because Kids restyles number fields on its own, so it now reads the rule from a control that does not. Not checked: a real phone, or a person using the keyboard through each look.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #CSS #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `src/styles/guard.spec.js` (a failing example per rule), `e2e/appearance.e2e.js` on 9 of 9 projects (red on the old rule, green on the token)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T05:40:00Z] — Making a shape see-through no longer saved the theme's colour

**Post:** In WarpCad, telling the AI "make the case 30% opaque" also saved the body's colour, taken from the Dark theme whatever theme you were in. In Light the blue changed and stayed changed. The slider had the same habit: it saved whatever colour was on screen as if you had picked it. A record can now hold an opacity with no colour, so the shape keeps following the theme. Older builds open the file and just draw that shape solid. Not checked: a real Claude Code client, or a build from before the change.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #MCP #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `e2e/color-opacity.e2e.js` and `e2e/webmcp.e2e.js` on 9 of 9 projects, `src/core/documentColorOpacity.spec.js`
**To Add:** repo URL once public, docs site URL once it exists

## [2026-11-23T22:48:00Z] — The Show button opened History but left the answer off screen

**Post:** WarpCad's merge banner says "1 step conflicted" and has a Show button. Show did open History on the right row, but the row, its red chip and its Suppress button sat below the fold at 900 px high. The test passed anyway, because Playwright scrolls a target into view before it clicks. The fix is one option on an existing watcher, and the test now checks the boxes are inside the window. Not checked: a real iPad.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Testing #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `e2e/merge-file.e2e.js` and `e2e/timeline-panel.e2e.js` on 9 of 9 projects, `src/components/timeline/TimelineRowScroll.spec.js`
**To Add:** repo URL once public, docs site URL once it exists

## [2026-11-23T19:30:00Z] — The navigation pad can now get out of the way

**Post:** On an iPad, WarpCad's orbit and zoom pad took a big bite out of the 3D view and there was no way to put it away. It now has a fold button that shrinks it to one View button, remembers the choice, and a one-finger drag still orbits. The catch: my first spot for the button sat under Select and stole 1.75% of the taps aimed at it, so the test I'd written earlier for that caught it. Not checked: a real iPad.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #UX #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `e2e/nav-chrome-fold.e2e.js` and `e2e/nav-chrome-tap.e2e.js` on 9 of 9 projects; touch-only drive at 820x1180 and 1180x820 on Chromium and WebKit
**To Add:** repo URL once public, docs site URL once it exists

## [2026-11-23T18:25:00Z] — The view cube learned to say which way is up

**Post:** WarpCad's view cube was a plain grey box. Now each face says what it is: TOP +Z, FRONT −Y, RIGHT +X, tinted red, green and blue like the grid's axis lines. A spec holds label contrast at 4.5:1 in both themes and all six skins. Not checked: how it reads on a real iPad.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #UX #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `src/styles/viewCubeContrast.spec.js`, `e2e/orientation-tap.e2e.js` on 9 of 9 projects; touch-only drive at 820x1180 and 390x844 on Chromium and WebKit
**To Add:** repo URL once public, docs site URL once it exists

## [2026-11-20T08:20:00Z] — A bug report that had already fixed itself

**Post:** A WarpCad e2e test said the Sketch toolbar overlapped the orientation gizmo on two browser/viewport combos. By the time I picked it up it passed on all nine. Instead of calling it flaky, I replayed the commit before and after a tablet layout fix: fails on the parent, passes on the fix. Closed with a better failure message and no new code. #CAD

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Testing #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** spec green on 9 of 9 projects at HEAD; `bd10e7e4^` fails on webkit-tablet and firefox-laptop, `bd10e7e4` passes → clean-worktree runs this session
**To Add:** repo URL once public, docs site URL once it exists

## [2026-11-20T04:30:00Z] — A refactor that only half hit its target

**Post:** Second pass at shrinking WarpCad's viewport component: three more pieces moved out (overlay state, mount/unmount, raycast picking), no behaviour change, nine browser/viewport combos green. The script went 964 to 819 lines. The target was 600, so I filed the rest as a new finding instead of calling it done. #CAD

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Refactoring #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `npm run test:e2e:full` 6180 passed, 0 failed; a unit spec beside each new module → `src/composables/useViewportOverlays.spec.js`, `useViewportLifecycle.spec.js`, `src/render/picking.spec.js`
**To Add:** repo URL once public, docs site URL once it exists

## [2026-10-15T09:10:00Z] — Three ways to place a shape became one

**Post:** WarpCad had three ways to put a shape exactly where you mean: Snap, Align, and an Align-to-origin row buried in the Inspector. Two UIs, and I kept reaching for the worse one. They are now one Align button with a Target (the other shape, or the origin), per-axis taps that commit on the spot, and a Snap row. #CAD

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #UX #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** old project files replay to the same bounds → `src/core/snapAlignReplay.spec.js`; Pi onto the origin by X ctr, Y ctr, Z min, then Undo x3 → driven at 1440 and 390 px Chromium this session
**To Add:** repo URL once public, docs site URL once it exists

## [2026-10-11T15:09:00Z] — Undo that knows what the assistant took out

**Post:** WarpCad's AI can now set a project variable: "make this for a Pi 5" is one call, not a hunt for the Pi. The catch: variable edits revise and delete rows, and Undo AI turn only knew how to remove new ones. A turn now lands and undoes as a diff. #CAD

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #AI #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Undo AI turn restores a deleted user-made variable with its origin → `src/ai/agent.spec.js` (delete_variable keepValues case); the user's own Undo untouched → header title read "Undo: Set wall to 25 mm" before, during and after, in a scripted run
**To Add:** repo URL once public, docs site URL once it exists

## [2026-10-11T04:29:00Z] — The batch that wasn't one step

**Post:** Found while shipping variables in WarpCad: wrap "define a variable" and "bind a field to it" in one batch and Undo took two presses. The batch only knew how to merge appended records. A revision of an existing row was left as its own step.

Fixed properly instead of papered over: a batch can now hold both, as one step that undoes newest-first, redoes oldest-first, and puts everything back if either half is refused.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #UndoRedo #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two Undo steps → the pinned test in `src/core/variables.spec.js` as `ui-059` wrote it, now asserting one; 13 new batch specs fail on the previous `document.js`
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-21T15:55:00Z] — The export format I'd argued didn't need fixing

**Post:** Shipped: WarpCad's .glb exports are watertight now. This was the format I'd argued didn't need to be — a viewer draws triangles, it never asks whether they share edges.

Measured before deciding: 271 of 920 open edges on a Raspberry Pi board. Now 0.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** "a viewer or a game engine, which does not need [a watertight solid]" → `src/render/export.js` module header as written by `io-003`; 271 of 920 → re-measured this session off `geom3ToBufferGeometry`'s position attribute, strict criterion (`uses === 2 && net === 0`); 0 after → same criterion on the `.glb`'s POSITION accessor, in `src/render/export.spec.js` and in a real downloaded file from `npm run dev`; the catch → 101 of 672 zero-area triangles measured on a repaired `raspberrypi.bplus` before the triangulation changed
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-17T13:56:00Z] — The test that disagreed with my code, and was right

**Post:** Shipped angled bisect in WarpCad — cutting a solid on a tilted plane. Roadmap called it the risky one: "needs a rotated cut-plane construction the kernel has no primitive for."

It didn't. Cutting with a tilted plane = rotate the solid the other way, cut with the flat plane you already have, rotate both halves back. New feature, no new geometry.

Then the fixtures — real output from the 2015 library, recorded and diffed — failed three cases, all on Y, all off by a whole half. I assumed my new fixtures were wrong. They weren't: the old library builds that one axis's cut plane from a left-handed basis pair, so it keeps the opposite piece. My port had assumed all three axes matched, and the previous task's fixtures only covered X and Z. A passing test had been asserting the wrong number the whole time.

Also wrong: my own note predicting the extra rotations would cost precision. Worst error, measured, was 4.5e-10 mm.

Built with Claude Code, reviewed by me.

#CAD #ComputationalGeometry #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #ComputationalGeometry #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `cut(S, T·P) = T(cut(T⁻¹S, P))` → `bisect` in `src/core/kernel/group.js`; Y defect → `NEGATIVE_IS_MAX_SIDE`, two new straight-y fixture cases; 4.5e-10 mm → worst residual across 10 angled cases; 848 unit tests green (+22), bisect e2e green on chromium-laptop
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-11T20:02:00Z] — Clicking into a group: the feature that turned out to live in the render path

**Post:** WarpCad can now click *into* a group: select it once, click a member again, and the selection narrows to that part — breadcrumb, its own dimensions, its own params.

Filed as a click-handler task. Wasn't one. Groups were flattened via a CSG union before ever reaching a mesh, and after a union no polygon knows which part it came from — there was nothing for a handler to resolve. Real fix: one mesh per part.

Best bug of the day: 45 e2e cases passed while the gizmo visibly sat on screen. Drilling in changes no body id, so nothing invalidated the render. Only the app itself showed it.

Built with Claude Code, reviewed by me.

#CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Union loses per-part identity → `src/core/kernel/group.js` `toGeom3`/`combine`, replaced at the mesh call site by `createBodyObject` in `src/render/mesh.js` (diff), pinned by `mesh.spec.js`; stale gizmo → this session's RED run (`toHaveCount(0)` saw 1 element across 14 polls until the `selection.subPart` watcher landed); suite green → this session's `npm run test` (521 unit, 653 e2e, 0 failures)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-11T14:33:33Z] — Group.assemble: the toolbar's fourth button, and the Firefox bug it exposed

**Post:** WarpCad's Operations toolbar just got a 4th button: Group. Unlike Union/Subtract/Intersect, nothing is merged or cut away — every solid keeps its own geometry, addressable by name, while acting as one selectable/movable body.

Found and fixed a real Firefox-only layout bug along the way: the wider toolbar started overlapping the orientation gizmo on narrow panes. Built with Claude Code, reviewed by me.

#CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Group keeps every solid's own geometry intact → `src/core/kernel/registry.js` `group.assemble` entry (diff), pinned by `registry.spec.js`; Firefox-only overlap bug → this-session bounding-box probe (ops toolbar 548px right edge vs. gizmo 458px left edge at tablet width; Firefox button row measured 308.0px wide vs. Chromium's 293.2px at phone width)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-05T16:20:34Z] — Kickoff commit: third CAD attempt + geometry kernel decision

**Post:** Kicking off a third build of a browser CAD app — this time the first commit leads with two retrospectives instead of a feature list. Baking in what broke the last two attempts (untested-until-assembled UI, tests that pass while the app doesn't) plus JSCAD V3 as the geometry kernel. #CAD #WebGL #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** This is the repo's first commit → `git log` this session ("does not have any commits yet"); JSCAD V3 chosen as kernel → diff (`docs/decisions/geometry-kernel.md`, `CLAUDE.md` Stack table)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-05T16:27:47Z] — Recorded the no-CRDT-for-v1 document-sync deferral

**Post:** Documented a deliberate non-decision for WarpCad: no CRDT for v1's document sync. Single-writer action log doesn't need merge semantics yet — named the one condition that would change that (concurrent AI + human editing) instead of leaving it a silent gap. #CAD #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Document model/sync row stays Open, not resolved → `TODO/docs-002-document-sync-decision.md` Goal section; revival trigger is concurrent MCP+human editing → `Initial design.md` §1 and `CLAUDE.md` AI Partner section
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-05T17:05:00Z] — Interaction-model Q&A for the six core controls (TODO/ui-001)

**Post:** Wrote up the interaction-model Q&A for WarpCad's six core UI controls before any of them hit the roadmap — exact selection counts, phone-width behavior, and a couple of gaps the mockups left implicit (like how Subtract shows you which solid is the base). Boring but load-bearing. #CAD #WebGL

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Must exist before ROADMAP.md names tasks → `CLAUDE.md` Working Files section; resolves gaps in §7's mockups (Transform section, phone auto-open, Subtract indicator) → diff (`docs/decisions/interaction-model-qa.md`) vs. `Initial design.md` §7
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-05T18:10:00Z] — Project scaffold: Vite + Vue 3 + Vitest (TODO/build-001)

**Post:** WarpCad finally has a package.json. Vite + Vue 3 + Pinia, Vitest, Playwright across Chromium/Firefox/WebKit, Storybook, PWA plugin — and a guard test that fails the build if an e2e spec accidentally points at Storybook instead of the real app. #CAD #Vue #WebGL

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Vue #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Repo had no package.json before this commit → `git status`/diff this session; all three engines pass on the e2e-naming guard → Playwright run this session (3 passed); typecheck/unit/e2e chain runs clean → `npm test` output this session
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-05T19:40:00Z] — Kernel-adapter spike: JSCAD V1→V3 proven on a real bolt (TODO/core-001)

**Post:** Ported jscad-utils' Group (snap/align/combine/pick) to JSCAD V3 as pure functions, then dimensionally diffed a composite hardware.bolt recipe against the real 2022-vintage V1 library's output. Matches to better than 1e-6mm — and required patching two actual bugs in jscad-utils along the way. #CAD #JSCAD #WebGL

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #JSCAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Dimensional diff tolerance and pass → `hardware.bolt.spec.js` + this session's independent test run; jscad-utils bugs found → `scripts/generate-v1-bolt-fixture.cjs` header (diff)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-05T20:15:00Z] — Resilient document replay + a bug found in yesterday's own code (TODO/core-002)

**Post:** Built WarpCad's NDJSON action-log replay engine — the fold that turns a document into geometry. Wiring it up surfaced a real bug in code from a few hours earlier: an operand-count check was silently ignoring any registry but the real one. Fixed, regression-tested, zero shortcuts. #CAD #WebGL

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Bug and fix → `registry.js`/`index.js` diff, this session; mutation check confirming the fix matters → this session (disabled try/catch, 7 tests failed; restored, 106 passed)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-05T20:20:00Z] — WarpCad's build roadmap, written from real spike results (TODO/docs-003)

**Post:** Wrote WarpCad's milestone roadmap today — but from actual kernel-spike and interaction-model results, not from the original design doc's plan. One real limitation found while building the kernel (a recipe can't measure geometry it didn't create) now blocks its own named spike in M4 instead of getting silently rediscovered later. #CAD #SoftwareEngineering

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #SoftwareEngineering
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Roadmap built from real core-001/core-002/ui-001 results, not the design doc alone → `TODO/ROADMAP.md` diff, this session; snap-before-measurement limitation carried forward as its own blocking task → `TODO/done/core-001-kernel-adapter-spike.md` retirement note
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-05T19:35:00Z] — 8 acceptance scenarios written before any UI exists (TODO/docs-004)

**Post:** Wrote the 8 fixed acceptance scenarios for WarpCad before a single UI control exists — on purpose, per the project's own rule that these get written up front, not filed reactively. Each one now names real controls (an Operations toolbar, an Inspector Transform section) instead of provisional design-doc language, thanks to the Q&A pass that ran first. #CAD #WebGL

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 8 scenarios transcribed → `TODO/ACCEPTANCE.md` diff, this session; control names sourced from a prior Q&A pass → `docs/decisions/interaction-model-qa.md`; one scenario already passing via an existing test → `src/core/replay.spec.js` line 233
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-05T19:58:00Z] — Fillet spike: the rim ports, the edge doesn't (TODO/core-003)

**Post:** Spiked fillet on JSCAD V3. V1 never had an edge fillet either: both were one rim loft over a single cross-section, which ports exactly. Arbitrary-edge fillet doesn't. Boolean results leave 42% of edges unmatched, so there's nothing to select. #CAD #Geometry

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Geometry
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** V1 fillet/chamfer are both `util.reShape`, a rim loft over one cross-section → `node_modules/jscad-utils/src/util.js:1023-1068`, read this session; 112 of 264 undirected edges unmatched (42%) after subtracting a cylinder from a cube → edge-adjacency measurement, this session, pinned in `src/core/kernel/fillet.spec.js`; rim ops match analytic volumes to 2e-7 → `npm test`, this session
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-05T21:10:00Z] — WarpCad's viewport is on screen, and the acceptance drive earned its keep (TODO/render-001)

**Post:** WarpCad has a viewport: grid, orientation triad, on-screen orbit/pan/zoom. three.js confirmed over Babylon.js and PlayCanvas first, since it was still only a "default to reconsider". Then the hand-driven touch pass caught what 131 passing e2e tests couldn't — light chrome around a hardcoded dark scene. #CAD #WebGL #ThreeJS

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #ThreeJS
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** three.js compared against Babylon.js and PlayCanvas on GitHub/npm health metrics → `docs/decisions/rendering.md`, figures queried from the GitHub and npm APIs this session; 131 e2e tests passed across 3 viewports × 3 engines → `npm run test:e2e:headless`, this session; light-mode scene defect found by the hand-driven scenario-7 pass, not by any test → `TODO/ACCEPTANCE.md` scenario 7 Last-run note, this session
**To Add:** screenshot of the viewport at iPad width in both colour schemes; repo URL once public


## [2026-09-06T00:58:00Z] — Drag-place lands, and with it the command layer (TODO/ui-010)

**Post:** WarpCad can make things now: drag any of 7 primitives out of the Library panel into the 3D view. One mechanism driven off the kernel registry, not 7 copies.

Turns out @jscad/modeling's triangle primitive is 2D. A solid one needs extruding. #CAD #WebGL

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `@jscad/modeling`'s `triangle` returns a geom2 (`Object.keys` gives `sides`, `transforms`), not a geom3 → node inspection of `node_modules/@jscad/modeling@2.13.0`, this session; the Library's 7 rows are derived from the registry's own `ui` metadata, not a hand-written list → `src/core/library.js` and `src/core/library.spec.js` in the diff; 223 unit + 225 e2e tests green → `npm run test:unit`/`npm run test:e2e:headless`, this session
**To Add:** short screen recording of a cube and a sphere being dragged in; repo URL once public


## [2026-09-06T01:22:00Z] — Click a shape, see what it is (TODO/ui-011)

**Post:** Clicking a solid in WarpCad now does something: a gizmo, three dimension lines in millimetres, and an Inspector reading that shape's params straight off the kernel registry — so an 8th primitive gets a correct panel with no component change.

Hand-driving it on a phone found two layout bugs 315 green e2e tests couldn't. #CAD #WebGL #Vue

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Vue
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Inspector fields derived from each op's own `ui.defaults` in the kernel registry rather than a per-primitive form → `src/core/inspector.js` + `src/core/inspector.spec.js` in the diff, including a test asserting all 7 primitives get a non-empty field list; 315 e2e tests passing across 3 viewports × 3 engines → `npm test`, this session; two phone-width defects (the Inspector and Library bottom sheets stacking illegibly; the nav chrome and scale readout sitting behind the sheet's top edge) found only by hand-driving the running app → `TODO/ACCEPTANCE.md` scenario 2 Last-run note, this session, with the overlap measured at 406-451px against a sheet top of 426px before the fix and 362-407px after
**To Add:** screenshot of a selected cylinder with its three dimension lines at laptop width; phone screenshot showing the sheet and the cleared nav chrome; repo URL once public


## [2026-09-06T13:09:00Z] — Moving a shape must not clone it (TODO/ui-012)

**Post:** WarpCad's gizmo handles are draggable now, and the Inspector's numbers count along with the drag rather than jumping at release.

The hard part wasn't the drag. In an append-only document a move is a *new* record with its own id, so the obvious render loop draws the moved body and the one it moved from. One shape, two on screen, first try. Fixed with a lineage index that reports one body per logical object while keeping every intermediate record for undo. #CAD #WebGL

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** a transform record gets its own id and its own `scene.byId` entry, so a records-based `bodies()` returns 2 for one moved body → `src/core/document.spec.js`'s "a transform does not add a second body" failed with "expected length 1 but got 2" before the fix, this session; nothing is deleted by supersession → `src/core/document.js` keeps every record in `entries` and `scene.byId`, asserted in that same spec; fields update mid-drag rather than at release → Inspector Position X sampled at six points during a hand-driven drag (-42.40 → -17.69, settling -16.09), `TODO/ACCEPTANCE.md` scenario 2 Last-run note, this session
**To Add:** short screen recording of a cube being dragged by its X arrow with the Inspector visible; repo URL once public


## [2026-09-06T15:50:29Z] — The gizmo now sizes itself to the shape (TODO/ui-017)

**Post:** Fixed WarpCad's gizmo handles: they were drawn at a fixed 58px, so on anything bigger than a small default cube the rotate rings sat inside the shape's own silhouette. Now they size off the body's real on-screen bounds and scale with zoom, floored so a tiny part still gets a grabbable handle. #CAD #WebGL #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** old fixed constants were `GIZMO_ARM_PX = 58`/`GIZMO_RING_PX = 40` → removed in this session's diff to `Viewport.vue`; new sizing floors at those same values and caps growth → `gizmoSizeForBounds` in `src/render/annotate.js`, this session's diff; 302 unit and 423 e2e tests passing (19 legitimate skips) → `npm run test` output, this session
**To Add:** before/after screenshot of the gizmo on a selected cube at default vs. zoomed-in size; repo URL once public

## [2026-09-06T15:50:29Z] — Gizmo scaling regression caught by re-running the full suite (TODO/ui-017)

**Post:** Small lesson from today's fix: making WarpCad's gizmo bigger broke an existing test that grabbed the arm's rendered midpoint to simulate a stationary click — a longer arm can now legitimately extend past the shape it's on. Fixed by grabbing near the hub instead, where the design already guarantees the body is underneath. #WebGL #TestingInProduction

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #WebGL #TestingInProduction
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the pre-existing e2e spec and its fix → this session's diff to `e2e/gizmo-transform.e2e.js` (`dragHandle`'s new `grabFraction` option) plus the `npx playwright test` runs this session that reproduced and then resolved the failure
**To Add:** repo URL once public

## [2026-09-06T16:09:07Z] — Shift+drag and right-drag pan the viewport without touching the mode toggle

**Post:** Desktop 3D apps let you pan with Shift+drag or a right-drag, no mode switch needed. WarpCad's viewport only had a click-to-toggle Orbit/Pan button until now — fine for touch, friction on a mouse. Added both shortcuts on top of the toggle, reusing the same click-vs-drag threshold that already gates Shift-click multi-select so the two don't collide. #WebGL #CAD

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #WebGL #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the toggle-only pan and its `dragMode` ref predating this change → `src/components/viewport/Viewport.vue` before this session's diff; Shift-click already meaning additive multi-select → same file, pre-existing `pickAt` call this session's diff leaves untouched; full suite green (typecheck, 302 unit, 432 e2e passed / 19 skipped, all three engines) → `npm run test`/`npx playwright test` output, this session
**To Add:** repo URL once public

## [2026-09-06T16:25:49Z] — Mouse pan/orbit mapping is now a saved preference (TODO/ui-019)

**Post:** WarpCad's viewport pan/orbit was one fixed mouse mapping. Now it's a preference: a gear icon in the nav chrome opens two presets (default, or left-drag pans/right-drag orbits), saved to localStorage and live on your next drag. #WebGL #CAD

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #WebGL #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `ui-018`'s original hardcoded mapping (Shift+Left or Right-drag pans) → `TODO/done/ui-018-*.md` and this session's diff to `src/components/viewport/Viewport.vue`; this is the project's first `localStorage` use → grep of `src/` and `e2e/` found no prior reference, confirmed this session before implementing; a blocked/throwing store falls back to the default rather than crashing → `src/stores/settings.js`'s try/catch, exercised by 7 passing unit tests in `settings.spec.js`, this session; the preset applies without a reload and survives a real one → hand-driven at the iPad viewport (WebKit, touch) and a desktop Chromium context this session, plus new e2e coverage in `e2e/viewport-scaffold.e2e.js`; full suite green (typecheck, 309 unit, 459/478 e2e passed with 19 skips, all three engines and viewports) → `npm run test` output, this session
**To Add:** screenshot of the open preset popover next to the nav chrome; repo URL once public

## [2026-09-06T18:24:35Z] — Killed the white-flash-on-load bug (again)

**Post:** Fixed a white-screen flash on app load — the dark UI now paints on the very first frame instead of after the JS module graph fetches the stylesheet that sets it. Verified the race is actually closed with a throttled-load check across Chromium, Firefox, and WebKit, not just eyeballing a fast local reload. #WebGL #CAD

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #WebGL #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the flash's root cause (empty `<head>`, dark background only arriving via a JS-module-triggered CSS fetch) → `TODO/done/build-002-fix-load-white-flash.md`'s Problem section and the diff to `index.html`; this exact bug class shipped on Safari/iPad in both previous attempts → `CLAUDE.md`'s Browser Support section; verified with a 2s artificial JS/CSS delay across Chromium/Firefox/WebKit, background read `#10131a` and the `color-scheme` meta was present 150ms after navigation commit → Playwright script output, this session; full suite green (typecheck, 313 unit tests across 19 files, 459 e2e passed/19 skipped) → `npm run test` output, this session
**To Add:** repo URL once public

## [2026-09-06T19:02:00Z] — Dimension lines now measure the part, not its shadow (TODO/ui-023)

**Post:** WarpCad measured a selected solid with its world-axis bounding box. Fine until you rotate something: a tipped cylinder stopped showing its diameter and length and started showing the crate it fits inside. Now the lines follow the part's own axes. Tilt it 62°, still reads 40/40/50. #CAD #WebGL #Geometry

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Geometry
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the world-AABB measurement and its effect on a rotated body → `TODO/done/ui-023-oriented-dimension-lines.md`'s Problem section, plus the pre-change e2e assertion `toBeCloseTo(40 * Math.SQRT2, 0)` at `e2e/gizmo-transform.e2e.js:410` in commit 0fa21e6; rotation has only been reachable since `ui-012` landed the same day → git log 660f042, dated 2026-09-06; a ⌀40×50 cylinder tilted 62° reports 40/40/50 → hand-driven against the running app this session, screenshot captured; a real X rotate-ring drag turned it to −34.61° with the lines unchanged → same drive; full suite green (typecheck, 327 unit, 468 e2e passed/19 skipped across 3 engines × 3 viewports) → `npm run test` stages, this session
**To Add:** the screenshot of the tilted cylinder with its 50 mm line running down its own axis; repo URL once public

## [2026-09-06T19:19:00Z] — A body's rotation was a running total, not its actual orientation (TODO/core-004)

**Post:** Rotations don't commute, so adding up rotation deltas isn't the same as composing them. WarpCad had been adding. Turn a ⌀40×50 cylinder 45° about Y then 45° about X and it reported its size as 46.82/51.05/59.42 — three numbers, not one of them a dimension of the part. Now composed properly: 40/40/50. #CAD #Geometry #WebGL

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Geometry #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the carried sum vs. composed geometry, and the measured 46.82/51.05/59.42 and 50/40/40 rows → `TODO/done/core-004-rotation-carried-as-sum-not-composition.md`'s Problem and Measured-reproduction sections; the old `rotation: [current[0] + angles[0], …]` → diff to `src/core/transform.js`; both rows now read 40/40/50 → hand-driven against the running app this session at laptop/Chromium and phone/WebKit, screenshots captured; a Z-ring then X-ring drag leaves a Y term the drags never touched (`20.92 / −8.54 / 21.23`), which a sum cannot produce → same drive; full suite green (typecheck, 346 unit, 477 e2e passed/19 skipped) → `npm run test` stages, this session
**To Add:** the screenshot of the 45°/45° cylinder reading 40/40/50; repo URL once public

## [2026-09-07T16:18:46Z] — Rotate rings now show which way they spin (TODO/ui-022)

**Post:** WarpCad's rotate-ring handles were just thin circles — nothing told you they were drag targets rather than decoration or a selection halo. Added small arrow markers along each ring pointing the drag direction, the same cue the move arrows already carry. #CAD #WebGL #Geometry

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Geometry
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the rings carried no visual cue distinguishing "drag handle" from decoration → `TODO/done/ui-022-rotate-ring-direction-arrows.md`'s Problem section; the fix draws two chevrons per ring tangent to the circle, reusing the existing `writeArrowhead()` convention → diff to `src/render/annotate.js` (`ringArrowheads`) and `src/components/viewport/Gizmo.vue`; full suite green (typecheck, 349 unit tests across 20 files, 480 e2e passed/25 skipped across 3 engines × 3 viewports) → `npm run test` stages, this session; the markers render and the ring's drag still works with them present, both translate and rotate → hand-driven against the running app this session, screenshots captured
**To Add:** screenshot of the arrow markers on a selected cylinder's gizmo; repo URL once public

## [2026-09-07T17:10:41Z] — The transform gizmo gets a shaded, 3D look (TODO/ui-021)

**Post:** WarpCad's gizmo arrows and rotate rings read as flat 2D lines over a 3D scene. Gave them gradient shading, a double-stroke ring band, and a soft drop shadow — same SVG overlay, zero new geometry. #CAD #WebGL #Geometry

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Geometry
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the handles were a uniform-width `<line>`/flat `<polygon>` with no shading before this change → `TODO/done/ui-021-gizmo-3d-appearance.md`'s Problem section; the fix is per-axis SVG `<linearGradient>`s plus a double-stroke ring band and a shared `drop-shadow` filter, no changes to `src/render/annotate.js` → diff to `src/components/viewport/Gizmo.vue`; `color-mix()` (new to this repo) resolves correctly rather than falling back to black in Chromium, Firefox and WebKit → this session's manual cross-engine check; full suite green (typecheck, 349 unit tests across 20 files, 483 e2e passed/31 skipped across 3 engines × 3 viewports) → `npm run test` stages, this session; `ui-022`'s rotate-ring arrow markers still render (2 per visible ring) after the restyle → this session's hand-drive of the running app
**To Add:** before/after screenshot of a selected cube's gizmo; repo URL once public

## [2026-09-07T18:05:52Z] — Drag-box (marquee) multi-select (TODO/ui-024)

**Post:** WarpCad's viewport now supports drag-box (marquee) multi-select — grab several parts at once by dragging a box, the standard CAD/DCC gesture and the only way to multi-select on touch. Ctrl/Cmd+drag on desktop, a new Select toggle for touch.

Built with Claude Code, reviewed by me. #CAD #WebGL #UX
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #UX
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** multi-select previously required Shift-clicking each body individually → `src/stores/selection.js`'s pre-existing `toggle()` and `TODO/done/ui-024-drag-box-multi-select.md`'s own Goal section; the drag-box gesture projects each body's world-axis bounding box to screen space and tests overlap with the dragged rectangle, partial overlap counts as enclosed → diff to `src/render/annotate.js` (`updateBoxScreenBounds`, `marqueeIntersectsBox`); the trigger is Ctrl/Cmd+drag on desktop and a new "Select" chrome toggle on touch, not the TODO's own literal "plain left-drag" suggestion, because that would have broken the existing plain-drag-orbits default → `docs/decisions/interaction-model-qa.md`'s new addendum, and `e2e/viewport-scaffold.e2e.js`'s pre-existing orbit-drag regression test which was re-run and still passes; typecheck and 356 unit tests across 21 files passed, and every e2e spec touching this change (marquee's own two new tests, the pan-gesture regressions, and the click-select regressions) passed across all 3 engines × 3 viewports when run in isolation → this session's `npm run typecheck`/`test:unit`/`playwright test` runs
**To Add:** screenshot of the marquee rectangle mid-drag; repo URL once public

## [2026-09-07T18:56:08Z] — Orientation gizmo legibility fix (TODO/ui-025)

**Post:** WarpCad's orientation gizmo had six identical caps burying the colored spoke triad that's supposed to show your camera angle. Made caps translucent, gave each spoke a visible tail past its button, and faded the back-facing axes.

Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the six 32px caps nearly tiled the 116px dial, leaving only a sliver of the triad visible before this change → this session's before-screenshot of the shipped component plus `TODO/ui-025-orientation-gizmo-label-legibility.md`'s own Problem section; `RADIUS` (cap anchor) was left unchanged because growing it would overflow the mobile 96px dial, which sits at zero margin already (33 + 15 cap-radius = 48 = 96/2) → arithmetic on `OrientationGizmo.vue`'s own constants in the diff; the fix is a separate, larger spoke-only radius (`SPOKE_SCALE`), translucent `color-mix()` cap backgrounds, and a further-receded `.gizmo__cap--negative` → diff to `src/components/viewport/OrientationGizmo.vue`; `color-mix()` resolves identically (not falling back) in Chromium, Firefox and WebKit → this session's manual cross-engine `getComputedStyle` check; full suite green (typecheck, 356 unit tests/21 files, 504 e2e passed/37 skipped across 3 engines × 3 viewports) → this session's `npm run typecheck`/`test:unit`/`test:e2e:headless` runs; this was the last open row in `TODO/ROADMAP.md`'s M1.5 table, now fully ✅ → diff to `TODO/ROADMAP.md`
**To Add:** before/after screenshot of the dial; repo URL once public

## [2026-09-09T13:08:36Z] — Snap guides for drag placement (TODO/ui-013)

**Post:** Dropping a second part in WarpCad now grows dashed guides on the nearest one, and the ghost snaps to them before you let go. Five alignments per axis — centre line, flush face, touching face — nearest wins inside a screen-pixel radius, so it reads the same at any zoom.

Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** five candidate alignments per working-plane axis, nearest within tolerance wins → `SNAP_ALIGNMENTS`/`updateSnap` in the diff to `src/core/library.js`; the tolerance is a screen-pixel constant converted through `mmPerPixel` → `SNAP_TOLERANCE_PX`/`snapToleranceMm` in the same diff, plus `src/core/library.spec.js`'s conversion tests passing this session; the ghost snaps before release and the snapped position is what commits → this session's hand-drive, where the identical screen gesture landed at `-110.70,70.22` with a reference present and `-97.21,70.61` on an empty page (laptop/Chromium)
**To Add:** short screen capture of a ghost snapping onto a placed cube; repo URL once public

## [2026-09-09T13:23:11Z] — hardware.nut composite recipe (TODO/core-010)

**Post:** Added hardware.nut to WarpCad's geometry kernel: one hex-prism recipe, dimensionally diffed against real jscad-hardware V1 output across loose, tap and close fits. Still no Library-panel row for it yet.

Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** one hexagonal-prism op record, no group/translate → `src/core/kernel/recipes/hardware.nut.js` in the diff; diffed against real V1 `Hardware.Nut()` output for `m4`/loose, `m4`/tap and `1/4 hex`/close → `hardware.nut.spec.js`'s "dimensional diff" describe block and the generated `hardware.nut.v1-reference.json` fixture; Library panel still only reads `primitive.*` registry rows → `src/core/library.js`'s `buildRows` filter, read this session; full suite green (typecheck, 395 unit tests, 571 e2e passed/42 skipped) → this session's `npm run typecheck`/`test:unit`/`test:e2e:headless` runs
**To Add:** repo URL once public

## [2026-09-09T13:33:39Z] — hardware.washer composite recipe (TODO/core-011)

**Post:** WarpCad's kernel now builds washers too — one tube for the body, an optional hidden clearance cylinder when a fit class is given. The metric sizes have no source in jscad-hardware at any version, so they're ported from ISO 7089 instead and checked against the spec, not a V1 diff.

Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** one `primitive.tube` record always, one hidden `primitive.cylinder` only when `fit` is given → `src/core/kernel/recipes/hardware.washer.js` in the diff; diffed against real V1 `Hardware.Washer()` output for `ImperialWashers['1/4']` with `fit: 'loose'` and with `fit` omitted → `hardware.washer.spec.js`'s "dimensional diff" describe block and the generated `hardware.washer.v1-reference.json` fixture; no `MetricWashers` table exists in `jscad-hardware` at any version this project has access to → `TODO/core-011-hardware-washer-recipe.md`'s Goal section, citing the vendored 1.1.0, the author's own current 5.0.0 tree, and the `jscad-hardware2` v1 tree; metric sizes checked against ISO 7089 by table-conformance test, not a V1 diff → `hardware.washer.spec.js`'s "washer spec table" describe block; full suite green (typecheck, 413 unit tests across 23 files, 571 e2e passed/42 skipped) → this session's `npm run typecheck`/`test:unit`/`test:e2e:headless` runs
**To Add:** repo URL once public

## [2026-09-09T14:26:00Z] — Kit-part composite recipes: Board, BoardFrame, Anchor (TODO/core-012)

**Post:** WarpCad's kernel grew a 2D layer. Porting jscad-utils' BoardFrame meant keeping V1's ordering: subtract the two rounded rectangles while flat, then extrude. Doing that to same-height solids is the non-manifold trap V1's own comment warns about.

Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** V1 subtracts the two rounded rectangles in 2D specifically to avoid "BSP non-manifold artifacts that occur when subtracting two same-height `Board` solids" → `parts.js`'s own doc comment on `BoardFrame` in `~/src/jscad/jscad-utils` (6.0.0), read directly this session; the port preserves that ordering as records → `src/core/kernel/recipes/kit.boardFrame.js` in the diff, with `kit.boardFrame.spec.js` asserting the extrude's `target` is the subtract's `id`; the 2D layer is new (`profile.roundedRectangle`, `profile.extrudeLinear`) → this diff's `src/core/kernel/registry.js`; full suite green (typecheck, 457 unit tests across 26 files, 571 e2e passed/42 skipped) → this session's `npm run typecheck`/`test:unit`/`test:e2e:headless` runs
**To Add:** repo URL once public

## [2026-09-10T15:47:00Z] — group.snap/group.align wired to the op registry (TODO/core-013)

**Post:** WarpCad can now place one part against another by name: this bolt's head, flush with that hinge's body. Sub-part addressing on both sides.

I surveyed 2,147 real .snap/.align calls in my JSCAD projects first. A third reach into another item's .parts.

Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 1,361 `.snap(` + 786 `.align(` = 2,147 calls across 123 `*.jscad` files in `~/src/jscad/`, of which 719 (~33%) name `.parts.` on the reference side → grep run this session with `--include='*.jscad' --exclude-dir=node_modules --exclude-dir=dist`; sub-part addressing on both `target` and `operands` → `src/core/kernel/index.js`'s `normalizeRef` and the two `rawNative` entries in `registry.js`, this diff, with `registry.spec.js`'s "reaches a named piece of a *different* placed item as the reference" test; full suite green (typecheck, 477 unit tests across 26 files, 571 e2e passed/42 skipped) → this session's `npm run typecheck`/`test:unit`/`test:e2e:headless` runs
**To Add:** repo URL once public

## [2026-09-10T17:20:00Z] — Boolean operations toolbar with selection-count gating (TODO/ui-014)

**Post:** WarpCad can cut one solid out of another now. Union, Subtract, Intersect.

The buttons stay dimmed until two solids are selected, and the first one you pick turns amber while the rest turn teal, so you can see which one Subtract is about to cut before you press anything.

Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** three operations, count-gated at 2+ → `src/components/viewport/OperationsToolbar.vue` in this diff, `disabled = selection.count < 2`; amber base / teal subtrahend → `BODY_COLORS.*.secondary` in `src/render/mesh.js` and `selectionRole()` in `Viewport.vue`, this diff, with `mesh.spec.js` asserting body/selected/secondary are three distinct colours in both schemes; visible before the button is pressed → `TODO/ACCEPTANCE.md` scenario 4 hand-drive this session, screenshotted at laptop/Chromium and phone/tablet WebKit; full suite green (typecheck, 490 unit tests across 26 files, 598 e2e passed/96 skipped) → this session's `npm test` run
**To Add:** repo URL once public; a screenshot of the amber/teal pair mid-selection would carry this one

## [2026-09-10T22:25:00Z] — Composite absorbed every earlier body into its own group (TODO/core-020)

**Post:** Found a good one in WarpCad. Place a plate, then place a bolt, and the bolt quietly swallowed the plate — it listed the plate as one of its own parts and grew to span it. Subtract that "bolt" and the whole plate vanished.

Cause: a spread operator. The recipe expansion inherited the caller's scene as its starting group.

Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** bolt stored as `["Shell 1","head","thread","tap"]` spanning `-20,-20,0 .. 20,20,27` before the fix, `["head","thread","tap"]` at `-9.25,-8.01,0 .. 9.25,8.01,27` after → RED test run and browser drive against the real modules, this session; subtract returned an empty solid (`0,0,0 .. 0,0,0`) before and a real hole after (bounds `-20,-20,0 .. 20,20,6`, volume 8 266.2 mm³ of a 9 600 mm³ plate) → same drive; cause is `{ ...options }` carrying `initial` into the recipe's nested `evaluate` → this diff, `src/core/kernel/index.js`
**To Add:** repo URL once public; a before/after render of the plate would carry this one

## [2026-09-11T20:23:14Z] — Snap and Align: two buttons that move a shape without consuming it (TODO/ui-026)

**Post:** Two new buttons landed on WarpCad's Operations toolbar: Snap and Align. Select two solids, move one flush against the other or centered on it. Unlike Union/Subtract/Group, neither solid gets consumed here, both stay selectable.

Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** exactly-2 gating, distinct from the other four buttons' "2+" → `src/components/viewport/OperationsToolbar.vue` in this diff, `EXACT_OPERANDS`/`snapAlignDisabled`; Union/Subtract/Intersect/Group retire operands via `consumes` → same file's pre-existing `run()`, unchanged by this diff; Snap/Align append a `supersedes` record instead, so both solids stay independently selectable → this diff, `commitSnapAlign()`, confirmed by `e2e/snap-align-operation.e2e.js`'s body-count and click-through assertions this session; `Body.name`/`op`/`params` read from a lineage's root record, never a superseding one → `src/core/document.js`'s own module doc, pre-existing; kernel side (`group.snap`/`group.align` registered) landed 2026-09-10 → `git log` commit 39fc42f; full suite green (typecheck, 521 unit tests across 27 files, 671 e2e passed / 158 skipped) → this session's `npm run test` output
**To Add:** repo URL once public; a screenshot of the Snap/Align popover mid-selection would carry this one

## [2026-09-11T20:41:00Z] — Three more ops: Enlarge, Fit, Bisect (TODO/core-019)

**Post:** WarpCad's kernel picked up three more ops ported from an older JSCAD library: Enlarge (grow by a delta), Fit (scale to a target size), Bisect (cut a solid into two named halves).

Bisect's own positive/negative naming reads backwards in the old library's source — only running the real thing and measuring the output showed which half is which.

Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** no prior port of these three existed, unlike Snap/Align → `TODO/done/core-019-enlarge-fit-bisect.md`'s own Goal section, this diff; `bisect`'s `negative`/`positive` naming and offset-sign convention read backwards from V1's source, resolved only by running it → `src/core/kernel/group.js`'s `bisect` doc comment, this diff; measured against real `jscad-utils@3.2.0` output via a generator script, not a source-reading guess → `scripts/generate-v1-modify-fixture.cjs`, this diff, mirroring `core-010`/`core-011`'s same-shaped fixture scripts; half-space-box `intersect`/`subtract` substitutes for V1's `OrthoNormalBasis` cutplane, since `@jscad/modeling` has no infinite-plane primitive → same doc comment; straight cuts only, ~15% of ~55 surveyed real `.bisect(` call sites use the deferred angled form → `TODO/done/core-019-enlarge-fit-bisect.md`'s survey section; `enlarge` throws by axis name on a delta that would collapse/invert an axis, where V1 silently mirrored → `group.js`'s `enlarge`, this diff; registry entries are `operandCount: 1` with no `ui` metadata, so they can't leak into the Library panel → `src/core/kernel/registry.js`, this diff, `registry.spec.js`'s gating test; `ui-010`'s Library-panel repro re-run and PASS against the new registry entries → `TODO/ACCEPTANCE.md` re-check dated 2026-09-11 20:41; full suite green (typecheck, 559 unit tests across 27 files, 671 e2e passed / 158 skipped) → this session's `npm run typecheck`/`test:unit` runs plus the e2e figures from this task's own independent re-verification
**To Add:** repo URL once public; a render of a bisected part (two named halves, pulled apart) would carry this one

## [2026-09-12T16:52:00Z] — The survey was wrong, the decision was right (TODO/core-014a)

**Post:** A decision doc I wrote to confirm a survey ended up overturning it. The survey said no real recipe measures geometry it didn't build. Eight do, and two of them require it. The decision still held, but on completely different reasoning.

Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the scoping pass claimed no real recipe attaches a separately-built accessory to a separately-built board → `TODO/done/core-014a-recipe-geometry-measurement-decision.md`'s own investigation section; eight recipes take an externally-built board group as a parameter → `~/src/jscad/jscad-raspberrypi/src/` at `62a8e3b`, re-surveyed this session: `hat.js:24`, `hyper-pixel-4-rectangular.js:17`, `touch-display-7inch.js:16`, `touch-screen2.js:16`, `miniPiTFT.js:81`, `pi-tft22.js:28`, `pi-tft24.js:48`, `spacer.js:51`; two require it (no guard, unconditional use) → `touch-screen2.js:16` used at `:179-181`, `touch-display-7inch.js:16` used at `:153-154`; the decision (no two-phase expansion) unchanged → `docs/decisions/composite-recipe-geometry.md`, this diff
**To Add:** repo URL once public; nothing visual — this commit is a decision doc

## [2026-09-12T17:35:00Z] — Sketch mode: the bug only a hand-drive could see (TODO/ui-020)

**Post:** Shipped 2D sketch mode. Typecheck green, 584 unit tests green, 90 new e2e assertions green across 3 browsers x 3 viewports.

Then I drove it by hand and found every drawn line was an invisible dead strip that swallowed clicks. The specs fired pointer events straight at the canvas, so they skipped the browser hit-testing that was the whole bug.

Built with Claude Code, reviewed by me. #CAD #WebGL #Testing
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Testing
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** typecheck clean, 584 unit tests across 28 files, 761 e2e passed / 158 skipped → this session's `npm run typecheck`, `npm run test:unit -- --run` and `npm run test:e2e:headless` runs; 90 new e2e assertions = 10 tests x 9 projects → `npx playwright test e2e/sketch-line-entity.e2e.js` this session, `playwright.config.js`'s 3-engine x 3-viewport matrix; each stroke carried a transparent 18px `pointer-events: stroke` hit target that swallowed `pointerdown` → the removed markup in this diff, `SketchStrokes.vue`'s header note; every spec in this file dispatches synthetic `PointerEvent`s at the canvas element and bypasses hit-testing → `e2e/sketch-line-entity.e2e.js`'s own helpers, this diff
**To Add:** repo URL once public; a screen recording of drawing a line and dragging an endpoint would carry this one

## [2026-09-12T21:03:00Z] — Fillet/Chamfer, and a toolbar that keeps running out of room (TODO/ui-027)

**Post:** WarpCad's toolbar now has Fillet and Chamfer: select one shape, pick a face, round or bevel its rim. Adding two buttons broke the phone-width layout the same way twice before -- fixed a third time with icon-only buttons below 640px.

Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `modify.filletRim`/`chamferRim` and their registry entries already existed and were already tested → `src/core/kernel/registry.js:715-733`, `src/core/kernel/fillet.spec.js` (pre-existing, not part of this diff); the kernel deliberately leaves a rim-filleted shape's bounding box unchanged → `src/core/kernel/fillet.js`'s own module doc and `fillet.spec.js`'s "leaves the bounding box alone" test (pre-existing); e2e spec checks volume instead, added `volumeOf` → `src/core/kernel/group.js`, `e2e/fillet-chamfer-operation.e2e.js`, this diff; adding two buttons pushed the phone-width toolbar from 3 wrapped rows to 4, reaching into `NavigationChrome` (measured `y≈207` vs. the new row's `y≈242`) → this session's own bounding-box measurement against the running dev server; this is the third time this same toolbar hit a phone-width collision as buttons were added → `TODO/ROADMAP.md`'s own `ui-015` and `ui-026` completion-log rows; fix hides button text labels below 640px, matching an existing pattern → this diff's `OperationsToolbar.vue` CSS, `NavigationChrome.vue`'s pre-existing `--tap-compact` icon buttons; full suite green (typecheck clean, 588 unit tests / 29 files, 797 e2e passed / 158 skipped) → this session's `npm run typecheck`/`test:unit -- --run`/`test:e2e:headless` runs; new spec 36/36 passed (4 tests × 9 projects) → `npx playwright test e2e/fillet-chamfer-operation.e2e.js`, this session; `ui-026`'s own e2e spec re-run unchanged, 18/18 passed → `npx playwright test e2e/snap-align-operation.e2e.js`, this session; `ui-026` shipped 2026-09-11 → `git log 7f1a2f8`
**To Add:** repo URL once public; a before/after screenshot of a filleted cube (a Front-view render shows the rounded-dome-on-a-box shape most clearly) would carry this one

## [2026-09-12T22:10:00Z] — Editable parameters, and the edit the app refuses to make (TODO/ui-029)

**Post:** WarpCad: type a new diameter in the Inspector and the cylinder narrows, staying where you put it.

The interesting part is what it refuses. A shape with a fillet keeps its parameters frozen -- rebuilding from numbers would silently eat the rim.

#CAD #WebGL

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** typing a diameter narrows the solid and leaves its centre byte-identical (`-60.51,36.03,25.00` before and after, size `[40,40,50]` -> `[10,10,50]`) → this session's hand-drive against the dev server at laptop/Chromium, laptop/Firefox and phone/WebKit; a filleted body's Parameters section reports `data-editable="false"`, every field is `readonly`, and forcing a value into it changes the solid's volume by nothing (13094.015 both times) → same drive; the fields were read-only by deliberate deferral, not oversight → `src/components/inspector/Inspector.vue`'s pre-existing doc comment and `TODO/ui-029`'s own Goal section; full suite green (typecheck clean, 613 unit tests / 30 files, 842 e2e passed / 158 skipped, against a 797-passed baseline before this task) → this session's `npm run typecheck` / `test:unit -- --run` / `test:e2e:headless` runs
**To Add:** repo URL once public; a short screen recording of the diameter edit (the shape narrowing in place, dimension lines resizing with it) would carry this one better than a still

## 2026-09-13T18:44:00Z — Raspberry Pi board recipe, diffed against the real V1 library

**Post:** Ported jscad-raspberrypi's BPlus() into WarpCad's kernel: a Pi board, 4 variants, ~50 parts, one param.

Then I ran the real V1 library and diffed every part: 115 boxes, matching to 1.4e-14 mm.

My tests passed first try. That's when I trust them least.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #RaspberryPi #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 294 characters including the disclosure line → counted this session; one recipe covering models 2/3/4/5 from one `model` param, 23/25/33/38 emitted parts per model → `src/core/kernel/recipes/raspberrypi.bplus.js` and this session's browser drive; 115 parts diffed against the real `jscad-raspberrypi@62a8e3b` library with 0 mismatches and a worst delta of 1.4210854715202004e-14 mm → the V1-vs-V3 comparison run this session, now committed as `recipes/__fixtures__/raspberrypi.bplus.v1-reference.json` and asserted in `raspberrypi.bplus.spec.js`; the 36 hand-written assertions all passed on their first run, before the V1 fixture existed → this session's vitest output
**To Add:** repo URL once public; the viewport screenshot of the rendered Pi 4 board (ethernet/USB stack, connector row, GPIO strip) carries this one better than text

## 2026-09-13T19:15:00Z — Five Pi camera modules, and a spec that was wrong three ways

**Post:** Five Raspberry Pi camera modules, one kernel recipe, a model param.

The spec said rotate the HQ mounting holes about each part's own centre. V1 turns them about the world origin. Follow the spec and all four stack in one corner.

The fixture caught it.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #RaspberryPi #OpenSource
**Evidence:** 294 characters including the disclosure line → counted this session; five variants (v1/v2/v3/hq/arducam-hq) behind one `model` param → `src/core/kernel/recipes/raspberrypi.cameraModule.js`; the spec's instruction "each rotate about the part's own centre, per `ui-012`'s convention" → `TODO/done/core-015-camera-module-recipes.md` Proposed fix; V1 rotating about the world origin → `hq_camera-module.js:57-59`'s `hole.rotateZ(90)` plus the fixture's own hole bounds, and `registry.js`'s `transform.rotate` defaulting `center` to `[0,0,0]`; "all four stack in one corner" → mutation test run this session, which reported the hole2→hole1 angle step as 0° instead of 90° when `center` was set to the part's own centre
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a viewport screenshot of the rendered HQ camera (38 mm board, lens-mount ring with a real bore, tripod block) would carry this better than text

## 2026-09-13T19:50:00Z — Two touch displays, and a library method that mutates

**Post:** Ported two Raspberry Pi touch displays into WarpCad's kernel.

The spec said one mounting pad gets rotated. The jscad-utils `rotate` mutates the group in place, and the source rotates before it clones, so all four inherit the turn. Its sibling recipe clones first and only turns two.

Same method, opposite result, one `clone()` apart.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #RaspberryPi #OpenSource
**Evidence:** 297 characters including the disclosure line → counted this session; "rotate mutates the group in place" → `jscad-utils/src/group.js:246-272`, whose own docstring reads "This mutates the group"; "rotates before it clones, so all four inherit the turn" → `touch-display-7inch.js:69` vs `:75,81,87`, confirmed by the V1 execution fixture recording all four pads at 12x8 rather than the built 8x12; "its sibling clones first and only turns two" → `touch-screen2.js:97,103` call `clone()` before `rotate()`, fixture shows pads 1/2 at 5.6x12 and pads 3/4 at 12x5.6; "the spec said one mounting pad" → `TODO/done/core-016-touch-display-recipes.md` Proposed fix
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; the viewport screenshot of the 7-inch display with a B+ board seated on it (captured this session) is the strongest visual here

---

## 2026-09-14T19:34Z · core-017 — four small-display recipes, and a twisted loft

Ported four Raspberry Pi display boards into WarpCad's kernel. Best bug: an outward chamfer lofted 556mm3 where 1596 was right. jscad's offset hands back the outline rotated one vertex, extrudeFromSlices walls by index, so every side came out twisted.

Built with Claude Code, reviewed by me.

**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** none — the post is already at 292 characters including the disclosure, and none of #CAD/#RaspberryPi would fit without cutting the actual finding
**Evidence:** 292 characters including the disclosure line → counted this session; "four Raspberry Pi display boards" → `raspberrypi.miniPiTFT`, `piTFT22`, `piTFT24`, `hyperPixel4Rectangular`, all four registered in `src/core/kernel/registry.js` in this commit; "556mm3 where 1596 was right" → measured this session against `@jscad/modeling` 2.13.0, a 3mm outward flare on a 20mm cube (analytic frustum volume (5/6)(400 + 4·529 + 676) = 1596mm3); "offset hands back the outline rotated one vertex" → `expansions.offset({delta: 3, corners: 'edge'})` on a 20mm square returns `[[13,-13],[13,13],[-13,13],[-13,-13]]` against a base of `[[-10,-10],[10,-10],[10,10],[-10,10]]`, printed this session; "extrudeFromSlices walls by index" → the convergence signature (556 → 1136 → 1381mm3 at 2/3/5 slices) measured this session, which is a twist rather than a fixed error
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public

---

## 2026-09-16T23:28Z · core-018 — four accessory recipes, and a silent clamp

Ported four Raspberry Pi accessories into WarpCad's kernel. Best find: the spacer asks jscad for a 3.1mm corner radius on a 6.2mm brace. Old CSG silently clamps that to 3.0. Modern jscad throws. Reproduce the clamp and the volume matches V1 to 12 digits.

Built with Claude Code, reviewed by me.

**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** none — the post is at 295 characters including the disclosure, and no tag fits without cutting the finding itself
**Evidence:** 295 characters including the disclosure line → counted this session; "four Raspberry Pi accessories" → `raspberrypi.activeCoolingFan`, `hat`, `hatStandoff`, `spacer`, all four registered in `src/core/kernel/registry.js` in this commit; "asks jscad for a 3.1mm corner radius on a 6.2mm brace" → `jscad-raspberrypi@62a8e3b` `src/spacer.js:82`, `Parts.Board(tri.C + 5.5, 6.2, 3.1, options.thickness)`; "old CSG silently clamps that to 3.0" → `@jscad/csg/src/api/primitives2d.js` `roundedRectangle`, `maxroundradius = Math.min(radius.x, radius.y); maxroundradius -= 0.1`, read this session; "modern jscad throws" → `@jscad/modeling` 2.13.0 rejects a roundRadius not strictly under half the shortest side, as does this repo's own `assertCornerRadiusFits` in `src/core/kernel/registry.js`; "matches V1 to 12 digits" → V1 execution fixture 496.94410833398206 mm³ against this port's 496.94410833398257 mm³, both measured this session
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a render of the spacer's diagonal cross-brace would carry this one visually

## 2026-09-17T13:33Z · ui-028 — Enlarge, Fit, Bisect: a solid becomes a group mid-lineage

**Post:** WarpCad's Operations toolbar just got Enlarge, Fit and Bisect: grow/shrink a solid, resize to an exact target, or cut it into two selectable parts along an axis.

Bisect turns a solid into a group mid-lineage, proven end to end for the first time.

#CAD #WebGL
Built with Claude Code, reviewed by me.

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Evidence:** Three new controls, `supersedes`-based unnamed records → `src/components/viewport/OperationsToolbar.vue` `commitResize` (this commit), pinned by `e2e/resize-bisect-operation.e2e.js` (6/6 on chromium-laptop, this session); Bisect is the first `supersedes` record to change `KernelGeometry` kind from solid to `Group` → `TODO/done/ui-028-resize-bisect-controls.md`'s own Proposed fix text, flagging it as previously unexercised; full matrix 8/9 cells green (`chromium`/`webkit` x phone/tablet/laptop, 36/36 tests), Firefox blocked at browser launch and confirmed pre-existing by reproducing against the already-shipped `e2e/fillet-chamfer-operation.e2e.js` → this session's `npx playwright test` output, logged in `TROUBLESHOOTING.md`'s 2026-09-17 entry; hand-driven `TODO/ACCEPTANCE.md` scenario 1 and `ui-016`'s grouped-body repro against Bisect's own output, both PASS → this session's Playwright-driven Node script output and `TODO/ACCEPTANCE.md`'s 2026-09-17 13:26 re-check entry
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public, docs site URL once it exists

## 2026-09-17T14:32Z · core-022 — Bisect's negative half stops changing meaning on one axis

**Post:** WarpCad's Bisect names two halves negative/positive. The 2015-era library it ports gets Y backwards from X/Z, a left-handed basis, faithfully reproduced at first. Stopped carrying that forward: negative is always the min-side half now, every axis.

#CAD #WebGL
Built with Claude Code, reviewed by me.

**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Evidence:** Y-axis bisect swapped negative/positive vs. X/Z because V1's cut-plane basis is left-handed only on Y → `TODO/done/core-021-angled-bisect.md`, prior `group.js` doc comment; user decided explicitly (2026-09-17) to diverge from V1 rather than keep the per-axis exception → `TODO/done/core-022-bisect-negative-always-min-side.md`'s Goal section; `NEGATIVE_IS_MAX_SIDE` table and its branch deleted, `negative` always the min-side half now → `src/core/kernel/group.js`, this commit; the real V1 fixture measurements are untouched, only which recorded half this port's own names are checked against changed for Y → `src/core/kernel/group.spec.js`'s new `expectedPartsFor` helper, this commit; 848 unit tests + typecheck green, `e2e/resize-bisect-operation.e2e.js` green on chromium-laptop → this session's test runs
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a render of a cube bisected on Y showing which half is which would make the naming fix concrete

## 2026-09-17T15:45Z · core-023 — hardware.bearing, the one recipe with no source to port

**Post:** WarpCad's kernel now registers hardware.bearing. Its source library has no Bearing factory -- nothing to diff against. Table from DIN 625, cross-checked against two catalogs. Built a 608 through the fold: 2305.363mm3, matching an earlier spike exactly.

Built with Claude Code, reviewed by me.

**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** none — the post is at 293 characters including the disclosure, and no tag fits without cutting the finding itself
**Evidence:** 293 characters including the disclosure line → counted this session; "no Bearing factory" → `docs/decisions/geometry-kernel.md` Finding 2, confirmed directly against vendored `jscad-hardware@1.1.0`, whose only factories are `Bolt`/`Washer`/`Nut`; "table from DIN 625, cross-checked against two catalogs" → `src/core/kernel/tables/bearing-specs.js`'s own module doc, cites igus's DIN 625 table and ISK's/Be-cu's 6200/6300-series charts; "608 through the fold" → `src/core/kernel/recipes/hardware.bearing.spec.js`'s geometric sanity check, built via `evaluateOp('hardware.bearing', { spec: '608', segments: 64 })`; "2305.363mm3, matching an earlier spike exactly" → `docs/decisions/geometry-kernel.md` Finding 2's own recorded measurement at 64 segments, reproduced to three decimal places this session against an ideal 2309.071mm³ (735π)
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a render of a 608 bearing mated to its shaft (already verified in Finding 2's own spike) would make the "no source, verify differently" story concrete

## 2026-09-17T19:35Z · ui-030 — the fastener recipes finally have a Library row

**Post:** WarpCad's bolt recipe has existed since 2026-09-05 and you couldn't put one on screen: the Library panel filtered its rows to primitive.*. Now there's a Hardware section. The catch was placement -- no recipe takes a position param, so a drop commits the recipe plus a translate that supersedes it.

Built with Claude Code, reviewed by me.

**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** none — the post is at 297 characters including the disclosure, and a tag would cost the mechanism sentence
**Evidence:** "bolt recipe has existed since 2026-09-05" → `git log -1 -- src/core/kernel/recipes/hardware.bolt.js` = f9bbfa4, 2026-09-05; "the Library panel filtered its rows to primitive.*" → `src/core/library.js`'s `buildRows` before this commit, `op.startsWith('primitive.')`; "no recipe takes a position param" → true of `hardware.bolt` only in the strict sense — nut/washer/bearing do accept a `center` and pass it to their own primitive, corrected in the retired TODO's note; the *mechanism* claim (drop commits recipe + superseding translate) → `recordsForDrop` in `src/core/library.js`, this commit; 297 characters including the disclosure → counted this session
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; the drive screenshot (a bolt, nut, washer and bearing on the grid beside a cube and a sphere) would carry this post

## 2026-09-18T00:05Z · ui-031 — the rest of the catalogue, and a row that asks which model

**Post:** WarpCad's Library went from 11 rows to 26: every kit part and the whole Raspberry Pi catalogue, built for days and only now draggable. The Pi and camera rows carry a model dropdown -- one factory, not one row per revision. #CAD #WebGL

Built with Claude Code, reviewed by me.

**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL — 275 characters including the disclosure, counted this session
**Evidence:** "11 rows to 26" → `LIBRARY_SECTIONS` totals measured this session (primitive 7 + hardware 4 + kit 3 + raspberrypi 12); ui-030's own eleven-row figure → `TODO/ACCEPTANCE.md` scenario 1's 2026-09-17 entry; "built for days" → `git log -1` per recipe: `kit.board` 2026-09-09 (70da2a4), `raspberrypi.bplus` 2026-09-13 (47e2857), `raspberrypi.spacer` 2026-09-16 (3fc97b5); "one factory, not one row per revision" → `core-014a`'s decision as quoted in `TODO/ui-031`'s own Goal
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; the laptop drive screenshot (Kit Parts + Raspberry Pi sections with both Model dropdowns visible, a Pi 5 and a camera on the grid) carries this one

## 2026-09-18T00:52:00Z — A boolean can name a composite's sub-part, and a moved part keeps its parts

**Post:** A bolt you moved is still a bolt. WarpCad's transforms flattened composites into one solid, so a placed fastener had no head or thread left to name. Booleans can now cut with one named piece. Driving it found a silent bug: moving a group destroyed it.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Evidence:** "transforms used to flatten a composite" → measured this session in the running browser, A/B with the change stashed: `names` null before, `["head","thread","tap"]` after; "booleans can now cut with a named piece" → this commit's `subPartOperands` flag plus measured cuts (whole bolt 60352.953 mm³ remaining vs `head,thread` 61071.390); "moving a group destroyed the group" → stashed A/B this session, `group.assemble` then a gizmo-style `transform.translate`: `isGroup:false, names:null` before, `["Cube 1","Cube 2"]` after
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a screen recording of drilling into a placed Bolt (breadcrumb reads "Bolt 1 > tap") would carry this one

## 2026-09-18T01:55:00Z — Snap/Align can finally address one named part of a composite

**Post:** WarpCad's Snap/Align popover used to print "sub-part addressing isn't available yet". It doesn't anymore. Drill into a Raspberry Pi's Ethernet jack, snap a part flush to that instead of the whole board. Checked to a hundredth of a mm against the kernel.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Evidence:** "the popover printed that line" → the exact string removed in this diff, shipped by `ui-026` (git log 3f5c87b, 2026-09-11); "drill into a Pi's Ethernet jack and snap to it" → driven live this session against a real `raspberrypi.bplus` model 5 at laptop 1440x900 and phone 390x844, popover read "Aligning Raspberry Pi 1 › ethernet to Cube 1"; "checked to a hundredth of a mm" → independent kernel probe this session puts the `ethernet` part at (+34.50, -17.30) mm from the board's bbox centre, and `cube - board_after` in the running app came out (34.50, -17.30) at both viewports
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; the phone-width screenshot of the popover reading "Aligning Raspberry Pi 1 › ethernet to Cube 1" carries this one

## 2026-09-18T19:14:00Z — Angled Bisect finally has controls, and one popover had to move

**Post:** WarpCad's Bisect can cut along a tilted plane now. The kernel supported it since yesterday with no way to reach it. A 30 degree tilt on a 40 mm cube gives halves 31.5 mm tall, not 20. A phone-width check caught the bigger popover hiding under a sheet.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Evidence:** "kernel supported it since yesterday with no way to reach it" → `core-021`'s Completion Log row (2026-09-17 13:56) and its own retirement note (angled form, "no control anywhere that can reach it"); "31.5 mm tall, not 20" → measured live this session (drilled halves 31.547 and 41.547 mm on a 50 mm cylinder, Z extent of a 40 mm cube half in the e2e), equal to 20 + 20*tan(30 deg) and to a direct kernel `bisect()` call; "hiding under a sheet" → the phone e2e projects timing out with "`p.inspector__op` intercepts pointer events" on the Commit button before the z-index change
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a short clip of the tilted halves being drilled into at phone width

## 2026-09-18T19:27:00Z — Four copies of the same 200 lines, now one

**Post:** WarpCad's Raspberry Pi recipes each carried a private copy of the same place-and-measure helpers. Four files, one module now, 1,047 fewer lines. No behaviour change, and I checked that the dumb way: 34 recipe outputs serialised before and after, compared byte for byte. Identical.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Evidence:** "four files each carried a private copy" → the four `function makePart`/`chain`/`addVectors` definitions removed in this diff, in `raspberrypi.bplus.js`, `cameraModule.js`, `touchDisplay7inch.js`, `touchScreen2.js`; "1,047 fewer lines" → `wc -l` on `src/core/kernel/recipes/*.js` this session, 10,865 before and 9,818 after; "34 recipe outputs ... byte for byte, identical" → `cmp` on JSON dumps of 34 recipe/param variants this session, 180,793 bytes both times
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public

## 2026-09-18T20:19:00Z — Measuring an export path instead of arguing about it

**Post:** Picked WarpCad's STL export path by measuring, not arguing. three.js's exporter, fed by my own mesh bridge, emits a non-watertight solid: 100 of 362 edges lack a second face. JSCAD's serializer repairs them first. Slicers care.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Evidence:** "100 of 362 edges lack a second face" → edge audit this session, feeding `src/render/mesh.js`'s `geom3ToBufferGeometry` output through three.js `STLExporter` on a 10mm cube minus a Ø6mm cylinder; "JSCAD's serializer repairs them first" → `@jscad/stl-serializer@2.1.23/index.js:63` calls `modifiers.generalize({snap:true, triangulate:true})`, read from source this session, and the same audit returns 292 triangles / 0 unmatched edges
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a diagram of a T-junction edge for the non-watertight case

## 2026-09-19T03:12:00Z — Rollback where later steps point at earlier records

**Post:** Designing WarpCad's timeline rollback: insert a step at the marker and later steps replay after it. Catch: history is an append-only log where records point at earlier records by id. Move a body while rolled back and a later step that builds on it is now broken. Flag it, never guess.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Evidence:** "append-only log where records point at earlier records by id" → `src/core/document.js` module doc (immutable entries, `supersedes` lineage), read this session; "a later step that builds on it is now broken" → `docs/decisions/interaction-model-qa.md` section 18 (design, not yet built or reproduced); "Flag it, never guess" → the same section's shadow-check and atomic roll-forward contract
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a diagram of a log with a rollback marker and a flagged tail row

## 2026-09-19T03:58:00Z — Undo in an append-only log: remove the step, don't invent its opposite

**Post:** WarpCad's document is an append-only log, so undo looked like "append the inverse". Except a boolean's record retires its two operands into itself, and no record you can append un-retires them. So undo splices the step out and re-folds through the same code an append uses. Redo is then insert-at-index.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Evidence:** "retires its two operands into itself" → `src/core/document.js`'s `consumes`/`mergedInto` mechanism, which `bodies()` reads to stop reporting an absorbed lineage; "no record you can append un-retires them" → `mergedInto` is set by the consuming record's existence, so the inverse would need a new anti-record concept — reasoning recorded in the retirement note of `TODO/done/data-003-undo-redo-transaction-origin.md`; "re-folds through the same code an append uses" → `rebuildFrom` calls `ingest`, the function `append` calls, this diff; "Redo is then insert-at-index" → `document.redo()` splices the step back at its original index, this diff, and `docs/decisions/interaction-model-qa.md` section 18 names insert-at-index as a fixed requirement on `data-004`
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a short clip of undoing a subtract and both operands coming back selected

## 2026-09-19T04:59:00Z — One re-fold, four timeline features

**Post:** Timeline editing in WarpCad: edit a past step, suppress one, reorder, roll back and insert at the marker. Four features, one primitive — splice the log, re-fold it through the same function an append uses. Editing the first of 200 fillet-heavy records costs 67ms. Slow enough to notice, not slow enough to optimise yet.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Evidence:** "four features, one primitive" → this diff: `replaceRecord`/`setSuppressed`/`moveStep`/`rollBackTo`+`insertAt` all call `rebuildFrom(nextEntries, nextRollbackAt)`; "the same function an append uses" → `rebuildFrom` calls `ingest`, which `appendAll` calls, this diff; "67ms editing the first of 200 records" → benchmark run this session on this Mac, 50 bodies each cuboid+move+filletRim+move, median of 5 (17ms at 40 records, 34ms at 100, 67ms at 200); "not slow enough to optimise yet" → CLAUDE.md Performance's measure-before-optimising rule, and the 16ms budget is pan/zoom/drag, not a row action
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a clip of a chamfer radius edited mid-history with a later body sitting still

## 2026-09-19T04:59:30Z — The guard I went to relax and didn't

**Post:** A fillet in a body's history freezes its size fields in WarpCad — rebuilding the creation record would silently drop the rounded rim. The timeline task was meant to relax that. It shouldn't: an *append* discards the fillet, a mid-history *replace* leaves it in place to replay. Same-looking rule, different question. Writing the difference down found a gap neither test had.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Evidence:** "freezes its size fields" → `paramEditability` in `src/core/paramEdit.js`, built by `TODO/done/ui-029-editable-primitive-parameters.md`; "the timeline task was meant to relax that" → `TODO/done/data-004-timeline-entry-edit-replay.md`'s Affected files: the guard "needs revisiting … since replaying past such an op is exactly this task's whole point"; "an append discards the fillet, a replace leaves it in place" → `paramEdit.js` module doc, this diff; "found a gap neither test had" → `stepParamEditability` shows a `transform.rotate` row has only the absolute `rotation` param `core-004` carries forward, so it is not editable at all — stated in this diff, in the retirement note and in `TODO/VERIFY.md` row 2
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public

## 2026-09-19T13:31:00Z — Saving on pagehide does not survive a reload

**Post:** WarpCad autosaves to IndexedDB and flushes on pagehide, per spec. I placed a solid and reloaded inside half a second: gone. The put was issued but never committed before the page died. Fix: a synchronous localStorage copy, cleared once IndexedDB has it.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebDev
**Evidence:** "autosaves to IndexedDB and flushes on pagehide, as specced" → `docs/decisions/interaction-model-qa.md` section 8 and `src/storage/autosave.js`, this diff; "placed a solid, reloaded within half a second, it was gone" → a hand-driven Playwright run in real Chromium this session, and `e2e/local-persistence.e2e.js`'s "reloading immediately after an edit" test, which failed before `localMirror.js` existed and passes in chromium and webkit after; "the put was issued but never committed" → the same session's debug run: a patched `IDBObjectStore.put` logged the call and neither `complete` nor `abort` ever fired before the reload; "synchronous localStorage copy, cleared once IndexedDB has it" → `src/storage/localMirror.js` and `createAutosaver`'s `flushSync`, this diff
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; the failing-then-passing test output side by side

## 2026-09-19T14:09:00Z — The blob sha is the conflict check

**Post:** Hosted saves in WarpCad: the GitHub Contents API blob sha IS the conflict check. Stale sha, 409, so the app asks (overwrite / load / cancel) instead of merging. Trap: never echo the server error text, a 401 body can quote the token it just rejected.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebDev
**Evidence:** "the blob sha is the conflict check, stale sha returns 409" → `docs/decisions/persistence-export.md` sub-decision 3 (commit 86ff04b), implemented in `src/storage/hostedBackend.js` and exercised by `hostedBackend.spec.js`'s 409/422 case, this diff; "asks overwrite / load / cancel instead of merging" → `docs/decisions/interaction-model-qa.md` §11 and `resolveConflict` in `src/stores/hosted.js`, this diff; "never echo the server error text, a 401 body can quote the token" → `failureOf` in `hostedBackend.js` reads the body for classification only and every message is this module's own wording; asserted by `hostedBackend.spec.js`'s "never puts the token in a message, a URL, or a serialised error", which feeds GitHub a 401 body containing the sentinel token
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public

## 2026-09-19T15:25:00Z — STL from the kernel, not the render mesh

**Post:** WarpCad export, serialization half: STL and OBJ come from the CAD kernel, not the render mesh. three.js's STLExporter on a cube-minus-bore left 100 of 362 edges open. The kernel path: 0 of 438. glTF gets a root node for mm/Z-up to m/Y-up. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #WebGL
**Evidence:** "100 of 362 edges open on three.js's STLExporter" → `docs/decisions/persistence-export.md` sub-decision 4 (commit 86ff04b); "kernel path 0 of 438" → numpy edge count on the STL this session, and `src/core/export.spec.js`; "glTF root node mm/Z-up to m/Y-up" → `src/render/export.js`, this diff
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a slicer screenshot of the exported part once the Export dialog (ui-034) exists

## 2026-09-20T22:05:00Z — Timeline (History) panel: edit a past step, everything after it replays

**Post:** WarpCad has a History panel now. Chamfered an edge 5mm, placed more parts, want it at 3mm? Edit that step; everything after it replays. Suppress, reorder and Fusion-style rollback too. Driving it by hand at 390px found two overlap bugs the green suite could not see. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Vue
**Evidence:** "edit a step, everything after replays" → `ACCEPTANCE.md` scenario 12 steps 6-7 driven this session (cube volume 62166.718 → 63316.033, sphere byte-identical); "two overlap bugs at 390px" → measured this session, Inspector tab over the sheet's last rows and nav chrome 44px into the Operations toolbar at 46vh; "green suite could not see them" → the 862-test e2e matrix passed before and after both fixes
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a short screen recording of the 5mm → 3mm edit rebuilding downstream


## 2026-09-20T23:59:00Z — Cut a case with one port, not the whole board

**Post:** WarpCad booleans can now cut with ONE named part of a multi-part model. Click a Raspberry Pi, click its Ethernet jack, Subtract: 1207.743mm³ removed. Subtract the whole board instead and it's 5661.317mm³ — a missing wall, not a port. The selection store needed no change; a shipped idiom already held the state.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Vue
**Evidence:** "1207.743 vs 5661.317 mm³ out of a 40mm cube" → both measured from `data-body-volume` in the running app this session (64000 → 62792.257 with `ethernet`, → 58338.683 whole); "the selection store needed no change" → `src/stores/selection.js` is absent from this diff, because `toggle` deliberately does not prune a pick depth (its own doc comment, shipped in `ui-035`)
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a render of the cut port opening

## 2026-09-21T13:46:00Z — A File menu that won't call a download "Save"

**Post:** WarpCad has a File menu now. On browsers that can't write a file in place, the item says "Download copy", never "Save". A hosted repo that changed under you gets a three-button dialog instead of a merge, held back until your drag ends. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Vue
**Evidence:** "Download copy, never Save" → `src/components/storage/FileMenu.vue` labels from `persistence.fileCapabilities`, and `e2e/save-load-ui.e2e.js` asserts it on chromium and webkit; "three-button dialog instead of a merge" → `src/components/storage/ConflictDialog.vue` (Overwrite remote / Load remote / Cancel); "held back until your drag ends" → driven this session: a conflict came due at 30s while a Library drag was held to 40s, the dialog did not appear until the release (webkit/laptop, webkit/phone, chromium/laptop, chromium/phone, against a mocked `api.github.com`)
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a screen recording of the conflict dialog appearing after a drag ends

## 2026-09-21T14:50:00Z — Export says which file you'll get before you press it

**Post:** WarpCad exports STL, OBJ and glTF now. The panel names the exact file before you press. Undo with it open and the line changes; "just this body" never quietly widens to the whole scene. Reading the bytes back found T-junctions I'd assumed weren't there. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Vue
**Evidence:** "STL, OBJ and glTF" → `e2e/export-ui.e2e.js` downloads and parses all three on chromium and webkit at three viewports; "says which file you'll get" → `export-summary` (`Exports Union 1 as union-1.stl`), asserted there; "Undo with it open and the line changes" → the e2e presses Ctrl+Z with the popover open and asserts the line goes from `Union 1` to `2 bodies together as warpcad-scene.stl`; "never widens" → the explicit-Selection-vanishes e2e and unit case; "found T-junctions" → cylinder-plus-cube union read back this session: 9 of 300 edges unmatched, volume 88074.774 vs the kernel's 88074.793, filed as `TODO/io-004`
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a short recording of Ctrl+Z changing the popover's line

## 2026-09-21T16:10:00Z — The mesh repair that ran, and repaired nothing

**Post:** My STL exporter called a T-junction repair pass. It ran every time and fixed nothing on half my shapes. It snaps vertices to a grid sized from the bounding box, then asks whether a vertex is on an edge using a fixed 1e-5mm — after moving it up to 4.2e-4mm. Move the same solid to the origin and the bug vanishes. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Evidence:** "snaps to a grid sized from the bounding box" → `@jscad/modeling` `measurements/calculateEpsilonFromBounds.js` (`EPS * total / dimensions`), measured at 4.799e-4 mm for the union under test this session; "fixed 1e-5mm" → `operations/modifiers/insertTjunctions.js` compares against `constants.EPS`, which `maths/constants.js` defines as 1e-5; "up to 4.2e-4mm" → √3/2 × 4.799e-4, the worst-case displacement of `vec3.snap` on that grid; "move it to the origin and the bug vanishes" → measured both ways this session: the same cylinder ∪ cube read 6 of 303 edges open at centre (-100.89, 66.93, 25) and 0 of 429 at the origin, and io-003's origin-centred union developed 34 open edges once translated and rotated
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a diagram of the snap-then-test ordering


## 2026-09-21T19:33:00Z — I made the slow part 5.6x faster and the freeze didn't move

**Post:** Export froze my CAD app for a third of a second. The obvious culprit was a mesh-repair pass I'd added last week, so I optimised it — 5.6x faster. The freeze went from 224ms to 233ms. Then I measured the phases properly: the repair was 28ms of 80. Combining composite bodies was 43. I'd optimised the wrong thing first, and only the measurement said so. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebDev #Performance
**Evidence:** "a third of a second" → worst animation-frame gap 346.1 ms at 6x CPU throttling on a 24-body export, Chromium, measured this session via `bench/export-mainthread.mjs`; "5.6x faster" → `makeWatertight` on that scene, 27.01 → 4.82 ms median of 20 runs, Apple M4 Pro / Node 24, `bench/export-benchmark.mjs`; "224ms to 233ms" → same scene, worst frame gap at 4x CPU throttling before and after the repair optimisation, both measured this session; "28ms of 80" / "43" → phase breakdown of the same 24-body export: `toGeom3` 43.4 ms, `makeWatertight` 28.0 ms, serialize 8.7 ms
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; the phase-breakdown table as an image


## 2026-09-21T20:40:00Z — Selecting a body you can't see

**Post:** A bolt sat fully inside a 40mm cube in my CAD app. My new list selected it fine: Inspector, gizmo, all there. The canvas changed zero pixels; the cube wins the depth test everywhere. Fix: redraw the hidden part with the depth test flipped. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #ThreeJS
**Evidence:** "bolt sat fully inside a 40mm cube" → fixture in `e2e/objects-panel.e2e.js` (cube -20,-20,0..20,20,40; bolt -9.50,-8.23,8.00..9.50,8.23,27.50), read off `data-body-bounds` this session; "Inspector, gizmo, all there" → the same e2e asserts `inspector` contains the bolt's name and `transform-gizmo` is visible after the row is tapped; "zero pixels" → WebGL canvas alone with every overlay hidden, before/after selecting the bolt from the list, before the fix: 0 changed pixels (Chromium, 1440x900, this session); "redraw the hidden part with the depth test flipped" → `createXrayMaterial` in `src/render/mesh.js` (`depthFunc: GreaterDepth`), after: 1185 changed pixels in Chromium and 1186 in WebKit
**Disclosure:** Built with Claude Code, reviewed by me.
**To Add:** repo URL once public; a before/after pair of the cube with the bolt's tint showing through

## [2026-09-22T13:41:00Z] — The worked example in the task file was backwards

**Post:** Shipped: WarpCad's Objects list can now expand a composite (a Raspberry Pi, a bolt) and address one of its pieces directly — even when it's sealed inside another shape and no click can reach it.

The task file's own suggested flow was: tap the part, then add the enclosing shape. I drove it before building anything else. It's backwards — Subtract cuts from whatever you select *first*, so that order makes the tiny part the base and the case the thing removed from it.

Fixed by making the list's "add" gesture always append at the end of the selection, depth and all. Case first, then the part's check, reaches the right order — and the toolbar names it before you commit, so you never have to guess.

Measured: an enclosed Pi's ethernet jack cuts 4,545 mm³ out of a case. The whole board would have cut 23,168.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** "backwards" order → driven by hand against the running app, confirmed by the Operations toolbar's own operand-line text reading "Raspberry Pi B+ › ethernet then Shell 1"; "append at the end" → `selection.selectPart`'s additive branch in `src/stores/selection.js`; "4,545 / 23,168" → `shell.volumeMm3 - result.volumeMm3` and `shell.volumeMm3 - wholeBoardResult.volumeMm3` computed directly against `@jscad/modeling`'s own `booleans.subtract`, independent of the app, in `e2e/objects-panel.e2e.js`
**To Add:** repo URL once public, docs site URL once it exists

## 2026-09-22T14:32:57Z — Fixed a phone-width layout overlap in WarpCad's toolbar/nav-chrome

**Post:** Fixed a phone-width bug in WarpCad (browser CAD app): the on-screen nav chrome was overlapping the Operations toolbar at 390px. The known overlap was 21px — measuring further turned up a second, unrecorded 6px overlap in a different selection state, same root cause. One CSS fix, one new standing test. #WebGL #CAD #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #WebGL #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** "21px overlap reproduced exactly" → this session's Playwright measurement against `npm run dev`, matching `TODO/ui-043`'s own recorded numbers (toolbar bottom 228, chrome top 207); "a second, unrecorded 6px overlap" → this session's own measurement at two-selected + Inspector-sheet-open, a combination `TODO/ui-043`'s own Problem section says was never measured; "one new standing test" → `e2e/phone-toolbar-chrome-fit.e2e.js`, 2 cases, 12/12 passing across chromium/webkit × phone/tablet/laptop, this session
**To Add:** repo URL once public, docs site URL once it exists

## [2026-09-24T02:55:00Z] — The worker I was asked to build, and the cost it was really for

**Post:** WarpCad was freezing 440 ms on a phone-speed CPU when you dropped a cube next to 24 parts. I assumed the slow part was building geometry. It was the readout: every drop re-unioned every part to measure it.

Moved that to a Web Worker. Same drop: 78 ms.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebWorkers #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 440 → 78 ms → `bench/evaluation-mainthread.mjs`, 24-bodies drag-place, 4× CPU throttling, production build, headless Chromium, M4 Pro, n=5 medians, this session; "every drop re-unioned every part" → `bench/fold-benchmark.mjs`, store summary 97-144 ms per mutation vs fold 0.0-4.2 ms, this session; "assumed the slow part was building geometry" → `TODO/core-029`'s own Problem section framed it as evaluate()/the fold
**To Add:** repo URL once public, docs site URL once it exists; a before/after frame-gap chart from `bench/results/2026-09-24-core-029.md`

## [2026-09-24T16:00:35Z] — Undo that puts things back instead of rebuilding them

**Post:** Undo in WarpCad used to re-run the whole model history: 474 ms of frozen screen per press on a 24-part scene at phone-class CPU speed. Now it puts back the state saved with that step. Same press: 18.5 ms.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 474 → 18.5 ms → `bench/evaluation-mainthread.mjs`, 24-bodies Undo worst frame gap, 4× CPU throttling (the bench's phone stand-in), production build, headless Chromium, M4 Pro, n=5 medians, before build 335d361 vs this tree, this session; 296 → 22.0 ms → same run, fillet-50 (200 records); "re-run the whole model history" → `src/core/document.js` undo() at 335d361 calls rebuildFrom (full re-fold), TODO/core-030 Problem; "every Undo in a single-user session is a restore" → `bench/fold-benchmark.mjs` coverage section, this session (3/3, 20/20; 3/4 with an MCP write between); "no caller changed" → the diff (only src/core/document.js in src/ changes); "timeline edits and Open still re-run" → fold-benchmark after-run (edit first row 74.0 / 157.2 ms) and TODO/core-031
**To Add:** repo URL once public, docs site URL once it exists; the before/after Undo frame-gap table from `bench/results/2026-09-24-core-030.md` as a chart

## 2026-09-24T16:36:18Z — One Undo takes back a whole Inspector param edit (TODO/ui-044)

**Post:** Resizing a moved part in WarpCad took two Undo presses, and the first one left it thin but back at its drop spot, a state you never made. Now the edit plus the moves that keep it in place are one step, and a rejected value changes nothing. #CAD

Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two presses / drop-spot state → TODO/ui-044 Problem, reproduced this session by the new e2e case against the old composable ("Undo: Move Cylinder 1"); one step + atomic refusal → src/core/documentBatch.spec.js and useParamCommands.spec.js, 1552/1552 this session
**To Add:** a before/after GIF of the Undo press

## 2026-09-24T17:57:55Z — History row actions reuse unchanged builds instead of re-folding the whole log (TODO/core-031)

**Post:** Editing a step in WarpCad's History used to rebuild every body in the part. Now each step's build is cached against its exact inputs, so only what changed rebuilds. At 4x CPU throttling, a row action's worst frame gap went 458 ms → 20 ms on a 24-body scene. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebDev #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 458 → 20 ms (24-bodies, row action = Suppress, 4x CPU, Chromium headless, production build, M4 Pro) → bench/evaluation-mainthread.mjs run this session, recorded in bench/results/2026-09-24-core-031.md; "only what changed rebuilds" → src/core/foldReuse.spec.js build counts
**To Add:** a before/after frame-gap chart from bench/results/2026-09-24-core-031.md

## [2026-09-24T20:43:07Z] — A "WebKit touch bug" that turned out not to be one (TODO/ui-045)

**Post:** A filed bug said trusted touch taps stopped selecting bodies in WarpCad after a tap on empty space, WebKit only. I could not reproduce it as a real bug — every failure traced back to the tap landing on nav chrome or a sheet instead of the canvas, invisible to every existing test because they all dispatch synthetic events straight at the canvas. Shipped a real fix for the one thing I could confirm, plus new trusted-touch e2e coverage, and filed the actual chrome-overlap hazard separately.

Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebDev #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** no raycast discrepancy found → this session's instrumented onPointerUp/pickAt runs, webkit-phone and chromium-phone, `git stash` A/B of the code change; stray-tap-hits-chrome mechanism → capture-phase event.target log showing `target=nav-step-right` for a tap aimed at a body; full non-Firefox matrix 1237 passed / 198 skipped / 0 failed both before and after this commit; new coverage → e2e/selection-inspector.e2e.js's page.touchscreen.tap test
**To Add:** repo URL once public; a short GIF of the trusted-touch test passing at phone width

## 2026-09-24T21:16:41Z — Phone nav controls fold away while a panel is open (TODO/ui-046)

**Post:** On a phone, WarpCad's navigation pad used to rise above an open panel and cover ~194×200px of the 3D view. A tap on a cube under it hit "orbit right" instead. Now the pad folds to one 48px ✥ button while a panel is open. Tap it to expand. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebDev
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 194×200 raised footprint, tap landing on nav-step-right → TODO/ui-046 Problem + this session's throwaway repro (chrome box 8,207 194×200; tap left Cylinder selected) in WebKit and Chromium at 390×844; 48×48 collapsed → this session's drive (x 8-56, y 359-407) and the new e2e size assertion
**To Add:** before/after phone screenshots (shots/webkit-phone-1 and -3 from this session's drive)

## 2026-09-25T01:36:34Z — Composite parts keep their V1 colours (TODO/core-026)

**Post:** WarpCad's ports of the V1 JSCAD hardware parts kept every dimension and dropped every colour. V1 drew a washer gray with a red clearance; the port drew neither. Recipe records now carry V1's .color() as 0xRRGGBB plus alpha, diffed against V1's own output. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** washer gray/red in V1 → jscad-hardware.jscad:57-76 and the regenerated hardware.washer.v1-reference.json (V1's real .color() loaded, this session); ports dropped it → TODO/core-026 Problem; 0xRRGGBB + alpha → src/core/kernel/colors.js in the diff; diffed against V1 output → hardware.washer/bolt specs, 84 files / 1647 unit tests passing this session
**To Add:** a V1 render of the gray washer / red clearance beside WarpCad's once data-005/ui-037 draw the colour

## [2026-09-25T13:59:15Z] — A colour override that shows up in the timeline (TODO/data-005)

**Post:** WarpCad bodies can now carry a colour override, per body or per named sub-part — recolour a Pi board's USB-C port without touching the rest. It's a history-visible edit record, not a silent overwrite. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** per-body/per-part override, history-visible via a new supersedes record → src/core/document.js/kernel/registry.js diff, this session; sub-part example (Pi board USB-C) → TODO/data-005-per-body-color-override.md's own Goal wording (a Pi board's `usbc` part)
**To Add:** a screenshot once `ui-037` gives this a control to drive from — none exists yet.

## [2026-09-25T21:17:28Z] — Recolour a body from the Inspector, live, one Undo step per pick (TODO/ui-037)

**Post:** WarpCad has a colour picker. Select a body, tap the swatch, and the mesh changes live as you move around the picker. Settling on a colour is one Undo step, not one per mouse move. Colour one part of a group and it keeps that colour when you recolour the rest. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** live preview with no history write, one record per pick → useColorCommands.spec.js ("previewing … writes nothing", "a second edit … supersedes the first") and e2e/inspector-color-control.e2e.js "the picker previews live …", 24/24 this session; part keeps its colour when the whole group is recoloured → src/core/colorOverride.js precedence + this session's group drive (Cube 1 182/4/4 red, Cube 2 5/5/171 blue, laptop Chromium and phone WebKit)
**To Add:** screenshot pair from this session's drive: shots/grp-chromium-1440-1-whole-red-partB-blue.png and shots/s13-webkit-390-4-picked-selected.png

## [2026-09-26T11:41:55Z] — Ready-made parts finally look like themselves (TODO/render-003)

**Post:** WarpCad's bolts, washers and Raspberry Pi boards have carried their own colours in the document model for a while — nothing drew them. A dropped Washer rendered the app's default blue, not V1's gray. Now it does: Washer is gray, a Pi board's PCB is translucent green, and a user's own colour pick still wins over both. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #ThreeJS
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** washer gray, not theme blue → e2e/hardware-library-placement.e2e.js's new pixel-sample test (all 3 viewports × chromium/webkit), proven to bite via a `git stash` A/B of the `Viewport.vue` wiring (blue-biased sample r:80 g:105 b:139 without it); Reset returns to the recipe colour, not the app default → this session's laptop Chromium + phone WebKit drive (Inspector readout `#808080` → pick → Reset → `#808080` again); translucent Pi board reads cleanly, no z-fight → this session's screenshot, inspected by eye; one real finding surfaced and filed, not patched inline → TODO/render-004 (hardware.bolt's opaque V1-faithful `tap` now visibly encloses its own head/thread)
**To Add:** a before/after screenshot of a dropped Washer (theme blue vs. its own gray)

## [2026-09-26T12:33:56Z] — A bolt finally looks like a bolt (TODO/render-004)

**Post:** WarpCad's bolts render as themselves now: gray head, silver thread. The red clearance envelope that used to enclose both — V1-faithful, but not a great first look — is a hidden part instead, same as a washer's clearance already was. Still there, still addressable for a proper clearance-fit hole; just not drawn by default. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** freshly-dropped bolt reads gray/silver, not red → this session's screenshots at laptop Chromium + phone WebKit; `tap` hidden, same divergence as washer's `clearance` → `hardware.bolt.js`/`hardware.washer.js` diff, this session; whole-bolt subtract now differs from `tap` subtract for the first time → `ui-041`'s enclosed-bolt fixture re-driven live, 61 695.679 mm³ (metal) vs 61 108.343 mm³ (clearance); full regression check → 1717 unit tests (was 1715), typecheck clean, full non-Firefox Playwright matrix all green
**To Add:** the before/after freshbolt screenshot pair from this session (render004-chromium-laptop-freshbolt.png vs render-003's red-cylinder shot)

## [2026-09-26T13:19:52Z] — Hiding a bolt's clearance also hid it from the user (TODO/ui-047)

**Post:** Last task hid a bolt's clearance envelope by default so a fresh drop reads as an actual bolt, not a red cylinder. Side effect: nothing on screen said the clearance still existed. WarpCad's Inspector now has a Hidden parts list — tap `tap`, see it as a translucent overlay, select just that piece for the correctly-sized cut. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** discoverability gap after `tap` was hidden → `TODO/done/render-004-bolt-tap-clearance-visibility.md`'s own retirement note, and the user's own request quoted in this task's file ("the 'hidden' parts should have an option to show them"); Hidden parts list + translucent toggle (fixed 0.35 alpha, `depthWrite:false`), no document record or Undo step → `src/components/inspector/Inspector.vue`/`src/stores/hiddenPartVisibility.js`/`src/render/mesh.js` diff, this session; tap-to-drill route → `e2e/inspector-hidden-parts.e2e.js`'s breadcrumb assertion, 24/24 across 6 non-Firefox projects; correct clearance-sized cut via the new route → live drive this session, 61 108.343 mm³ against the whole-bolt route's 61 695.679 mm³ on the identical `ui-041` fixture; full regression check → 1734 unit tests (was 1717), typecheck clean, full non-Firefox Playwright matrix 1299 passed / 280 skipped / 0 failed, Firefox environment-blocked as every task since `ui-028`
**To Add:** a screenshot of the translucent red clearance overlay around a bolt, toggle on vs off

## [2026-09-26T16:55:32Z] — 150 Raspberry Pi part colours that had never once rendered (TODO/core-033)

**Post:** WarpCad's Raspberry Pi boards only ever painted the PCB itself — every jack, header, camera lens and clearance was colourless, dropped on the way over from the original library. Ported the rest by hand, part by part: lightgray USB jacks, an orange ethernet jack, a gold camera ribbon, gray GPIO headers, across all twelve board/screen recipes. Where two differently-coloured pieces get fused into one part, it stays uncoloured on purpose rather than guessing. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #RaspberryPi
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 113 colour call sites ported across 12 recipe files → `src/core/kernel/recipes/raspberrypi.*.js` diff, this session; 237 records gained/changed a colour field with zero non-colour differences → a 22-variant expansion sweep, before/after, this session; a Pi sub-part recolours and Resets to its own recipe colour → this session's live drive at laptop Chromium + phone WebKit (`#ffa500` → pick blue → Reset → `#ffa500`); full regression check → 1832 unit tests (was 1734), typecheck clean, full non-Firefox Playwright matrix 1299 passed / 280 skipped / 0 failed; one real finding surfaced and filed, not patched inline → TODO/render-005 (`touchDisplay7inch`'s `noGoPower` keep-out is V1-faithful opaque red and visible by default)
**To Add:** a screenshot of a Pi 5 + Camera Module V3 showing the newly-coloured parts through the translucent board

## [2026-09-27T17:17:47Z] — The gizmo's move arrows were signposts, not handles (TODO/ui-048)

**Post:** Select a Raspberry Pi in WarpCad and the move arrowheads used to grow to ~57px, big enough to hide the board. Now they're 13-16px cones that end just past their rings. Also found the old shading drew nothing at all on a perfectly vertical shaft. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #SVG #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** old head ~57px at the 220px arm cap → TODO/ui-048's own Problem section (0.26 × 220) and the removed `armPx * 0.26` line in the diff; 13-16px heads → `gizmoHeadPx` clamp in the diff, and 13.5 px (floor) / 16.5 px (cap) measured in this session's live drive; tips end 18px past their ring → `ringPx + 18` in the diff, and arm − ring = 18 px measured in the drive; vertical shaft drew nothing → this session's pixel probe scored 5 (background) against the pre-change code in Chromium and WebKit, versus > 30 after
**To Add:** before/after screenshot of a selected Pi at laptop width

## [2026-09-27T20:20:13Z] — Aligning a shape to the grid without doing the math by hand (TODO/ui-050)

**Post:** WarpCad's Inspector just got an Align to origin row: pick a reference part, tap min/center/max per axis, or one shortcut to centre-and-drop on the grid. Built because a Pi's micro-SD card hangs 1.5mm below the board, so "flush" has to measure the board alone. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Vue
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** typed Position only ever set the bounding-box centre, and Snap/Align needs exactly two bodies with neither being the origin → `src/core/transform.js`/`docs/snap-align.md`, existing code; user request 2026-09-27, worked example is the Pi/micro-SD case → `TODO/done/ui-050-align-to-origin.md`'s own Goal section, quoted; micro-SD hangs 1.5mm below the board (`mb` min Z 0, whole body min Z -1.5) → measured this session via `boundsOf()` on a real `raspberrypi.bplus` body, and pinned by a new `transform.spec.js` test; one tap commits one record, reusing the existing `transform.translate` shape (gizmo/field sync, Undo, replay all unchanged) → diff, this session; full regression check → 1864 unit tests (was 1840, +24), typecheck clean, 0 Chromium failures across the full 27-file/3-viewport e2e matrix, Firefox environment-blocked as every task since `ui-028`
**To Add:** a screenshot of the Align to origin row with a Raspberry Pi selected and Reference set to `mb`

## [2026-09-27T22:36:43Z] — The Inspector lists the scene, and a tap that pretended to be a mouse

**Post:** WarpCad's Inspector now lists the whole scene. Point at a row and that body, or one part of it, lights up in the 3D view, even inside a case.

Driving it at phone size, taps lit rows up too: after a tap the browser keeps a phantom mouse. Fixed.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** one list, pointing lights body or part → diff (`ObjectList.vue`, `stores/hoverHighlight.js`, `Viewport.vue`) and `e2e/inspector-object-list.e2e.js`; two panels answering one question → `TODO/done/ui-049` Goal; phantom mouse after a tap → pointer-event logs captured this session at 390x844 in Playwright WebKit and Chromium (mouse-typed pointerover/pointerenter, and a WebKit pointermove, at the tap point after the reflow); name squeezed to nothing → drive screenshot this session plus the new e2e failing at all three widths on the old CSS; ~90 ms on enter/leave of the Pi's translucent board → `bench/hover-sweep.mjs` 1× run this session (p99 90.0, worst 105.7 ms) and a frame/hover log; recompile is inferred, not CPU-profiled; p99 19.6 vs 18.5 ms → `bench/results/2026-09-27-ui-049.md` (Apple M4 Pro, headless Chromium, production build, 5 runs)
**To Add:** a short clip of pointing down a Raspberry Pi's part list with each part lighting up; repo/docs URLs once public

## [2026-09-28T03:14:49Z] — Deleting a shape, as one more step in the history (TODO/ui-051)

**Post:** WarpCad can delete things now. Select a shape and press Delete, or tap the red button pinned to the bottom of the Inspector on a phone. Undo puts it back exactly where it was. A delete is one more step added to the history, never an erased one. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** no way to delete a placed object before this → the user's own request quoted in `TODO/done/ui-051`'s Goal (2026-09-27); Delete key and a pinned Inspector button → diff (`useDeleteShortcut.js`, `DeleteButton.vue`) and `e2e/delete-body.e2e.js`; Undo restores it exactly where it was → this session's drives (byte-identical bounds before/after, laptop Chromium and phone WebKit) and `document.spec.js`'s undo cases; appended, never erased → the `body.delete` tombstone in `src/core/document.js`'s diff
**To Add:** a short phone clip: tap a cube, tap Delete, tap Undo

## [2026-09-28T06:07:01Z] — Curve resolution: why printed holes come out small (TODO/core-035)

**Post:** WarpCad has a Resolution setting now. Faceted holes print small, and at a fixed 32 sides a Ø50 bore is 0.24 mm under across the flats. Draft/Normal/Fine/Print cap that error in mm, and Export can go finer for one file. Old projects keep their exact shape. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Ø50 at 32 sides 0.24 mm under, Ø3 fine → TODO/done/core-035 Goal table, recomputed this session (0.241 / 0.014); old projects fold byte-identically → golden digests captured from `git archive HEAD` (2233c53), 41 cases in `resolution.spec.js`, and 61 108.343 mm³ reproduced in the real app from a legacy file this session (laptop Chromium, phone WebKit); 24-body Print export ~172 ms in the worker → `bench/resolution-benchmark.mjs`, 171.9 ms median, Apple M4 Pro, Node v24.14.1 (`bench/results/2026-09-28-core-035.md`); no frame over 17 ms during it → drive this session, worst rAF gap 16.7 ms Chromium / 17.0 ms WebKit; export finer for one file, design unchanged → diff (`exportJob.js` refold) and `e2e/resolution.e2e.js` + scenario 11 drive
**To Add:** a side-by-side screenshot of one cylinder at Draft and at Print (File ▾ → Resolution…)

## [2026-09-28T19:07:18Z] — Escape wasn't actually closing the Operations popovers (TODO/ui-053)

**Post:** Fixed a WarpCad bug: Escape on the Fillet/Chamfer popover looked like it closed, but its backdrop stayed and ate the next click. A Library drag right after silently failed; a second try worked. Root-caused with a live repro, fixed at one shared spot. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** no Escape handler existed for any of the three Operations popovers before this fix → diff (`OperationsToolbar.vue`) and a `grep -rn "'Escape'" src/` sweep this session finding no match there; the backdrop absorbed the next pointerdown → this session's live Playwright repro (`document.elementFromPoint` at the Library row returned the backdrop div, not the row); first drag failed, second worked → RED confirmed this session by `git stash`-ing the fix and re-running the repro (`data-body-count` stuck at 1), GREEN confirmed after restoring it (reached 2 on the first drag); filed by `core-035`'s scenario 12 re-drive, pre-existing on HEAD `2233c53` → `TODO/done/ui-053-first-library-drag-after-escape-ignored.md`'s own Problem section
**To Add:** none

## [2026-09-29T21:26:01Z] — Change a placed part's model, and repair what the change breaks (TODO/ui-052)

**Post:** WarpCad: a placed Raspberry Pi's Model is now a dropdown. Swap a Pi 4 for a Pi 5 with something snapped to its AV jack and a dialog asks first: remap it, detach it, leave it flagged, or keep it "only when Pi 4", so one design can hold both boards. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Model was read-only before → `TODO/done/ui-052` Goal ("Today every composite recipe's Parameters section is read-only"), and the two e2e assertions this commit changes (`kit-rpi-library-placement`, `hardware-library-placement`); the Pi 5 has no AV jack and the dialog appears before anything commits → `e2e/composite-param-edit.e2e.js` (60/60 on Chromium+WebKit, this session) and scenario 15 hand-driven this session at laptop Chromium and phone WebKit; the four fixes and "only when Pi 4" → diff (`DependentRepairDialog.vue`, `repair.js`, `condition.js`); one design holding both boards → the same drive: back on a Pi 4 the cube returned to exactly -76.10, -16.36, -17.38, its snapped position
**To Add:** a short phone clip: Model → Pi 5, the dialog, "Only when", then back to Pi 4

## [2026-09-30T14:40:00Z] — hardware.screw recipe, checked against real V1 output (TODO/core-027)

**Post:** WarpCad's kernel now has a screw recipe (pan head and flat head) that I diffed against the real JSCAD V1 library's output. Reading the V1 source said "countersink cut". Running it said it's just a cone-shaped head. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** FlatHead is a cone, no countersink cut → `node_modules/jscad-hardware/jscad-hardware.jscad` `FlatHeadScrew` (`Parts.Cone(...)`, `countersink` never read) and the diff (`hardware.screw.js`); diffed against V1 output → `hardware.screw.v1-reference.json` generated this session, `hardware.screw.spec.js` 23 passing
**To Add:** none

## [2026-09-30T15:30:00Z] — transform.mirror: a mirror makes a second body (TODO/core-028)

**Post:** WarpCad's kernel can now mirror a body across an axis plane. The geometry was one library call. The real question was the document: a mirror keeps the original and adds a copy, like V1's cableTie2 = cableTie.mirrorY(). Needed no new registry flag. Built with Claude Code, reviewed by me. #CAD #JSCAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #JSCAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two bodies afterward, no registry flag → document.spec.js mirror tests, this session (2330 unit tests passing); cableTie2 example → TODO/core-028 file text
**To Add:** none

## [2026-09-30T15:55:00Z] — Open says "Opening…" before it blocks (TODO/core-032)

**Post:** Opening a big file in WarpCad still freezes the page for a bit, because the fold runs on the main thread. I measured a worker fold first and passed on it: it would still cost ~80-150 ms at 4x throttle and slow small files down. So the freeze stays, but a frame with "Opening…" paints first. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** worker fold would leave ~80-150 ms at 4x and slow small docs → the subagent's estimate, recorded in docs/decisions/kernel-evaluation-worker.md slice 4 (an estimate, not a measured worker fold); frame gap unchanged → bench/results/2026-09-30-core-032.md
**To Add:** none

## [2026-09-30T18:05:00Z] — Raspberry Pi boards now have their mounting holes drilled (TODO/core-034)

**Post:** Drag a Raspberry Pi into WarpCad and the board now has its mounting holes. Before, they existed only as hidden parts, so it rendered as a solid slab. Pi 5 gets the two fan holes too. Only the board is cut, and the holes stay snappable. Built with Claude Code, reviewed by me. #CAD #JSCAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #JSCAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** holes were hidden parts only → TODO/core-034 file text; fan holes drilled → V1 bplus.js:761-788 read this session; board-only cut and still snappable → diff + e2e/unit runs this session (2390 unit tests passing)
**To Add:** close-up screenshot of the drilled Pi 5 from above

## [2026-09-30T20:55:00Z] — A boolean's History row now names both operands (TODO/core-036)

**Post:** WarpCad's History row for a Union read "Union Cylinder 1". The base body was missing, and on Subtract that reads like the cylinder is the thing being cut. Rows now read "Union Cylinder 1 + Cube 1", base first. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** old row "Union Cylinder 1" and new row "Union Cylinder 1 + Cube 1" → hand drive this session at laptop Chromium and phone WebKit; base missing because the toolbar writes it as target → TODO/core-036 file text and diff
**To Add:** screenshot of the History panel

## [2026-10-01T15:10:00Z] — Resizing a shape now moves what's snapped to it (TODO/data-007)

**Post:** In WarpCad you could snap a small cube onto the top of a 40 mm cube, grow the big one to 60, and watch the small one stay floating inside it. Resizes now re-run the whole history, so snapped parts follow, fillets re-apply, and one Undo takes it all back. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** old behaviour (snapped cube stays at the old height) → TODO/data-007 Problem text; follows after resize, one Undo restores → unit tests and e2e run this session, hand drive at laptop Chromium (cube moved -55..-15 after cylinder height 80)
**To Add:** short screen recording of the resize

## [2026-10-01T17:55:00Z] — A Text row in the Library: drag a label in, retype it in the Inspector (TODO/render-002)

**Post:** WarpCad's Library has a Text row now. Drag it in, type your own wording in the Inspector, and it rebuilds as a thin raised label. The JSCAD text function returns open strokes rather than shapes, so each stroke gets thickened and unioned. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** vector_text returns open polylines, not geom2 → TODO/render-002 shipped note and src/core/kernel/text.js; retype rebuilds wider → e2e/text-label-placement.e2e.js run this session and hand drive at laptop Chromium ("Hi there" measured 59.67 mm wide)
**To Add:** screenshot of a placed label with the Inspector open

## [2026-10-01T20:50:00Z] — Bill of materials in the Inspector (TODO/ui-038)

**Post:** WarpCad now keeps a running bill of materials. Place three M4 bolts and a washer and the Inspector lists "Bolt M4 × 12 mm × 3" and "Washer M6 × 1", updating as you add or delete. Bolt fit is ignored on purpose: loose and tight are the same part you'd buy. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** tally keys on spec and length, fit ignored → src/core/bom.js and src/core/bom.spec.js; updates live on add/delete → e2e/bill-of-materials.e2e.js run this session (9 passed at three viewports, Chromium)
**To Add:** screenshot of the Inspector with a BOM section

## [2026-10-01T21:15:00Z] — Mirror, a reflected copy across an axis plane (TODO/ui-039)

**Post:** WarpCad has a Mirror button. Select one shape, pick X, Y or Z and a plane position, and a reflected copy appears on the far side while the original stays put and the copy becomes the selection. Plane defaults to the world origin, since mirroring a cube about its own centre just lands it on itself. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** copy added, original untouched, copy selected → e2e/mirror-operation.e2e.js (9 passed at laptop, tablet, phone) and hand drive at laptop Chromium (sphere centre 35.99,81.26 → 35.99,-81.26); symmetric body lands on itself → TODO/done/core-028 shipped note
**To Add:** screenshot of the popover with a copy placed


## [2026-10-01T22:58:00Z] — File ▸ New starts an empty project (TODO/ui-054)

**Post:** WarpCad's File menu has a New item. It asks before throwing work away, empties the scene and history, and makes the next Save ask where to save instead of overwriting the old file. Connected to a GitHub repo, it pauses auto-push so the empty project can't clobber yours. Ctrl/Cmd+Alt+N too. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** next Save asks for a file → e2e/save-load-ui.e2e.js (fake native picker, pickerCalls 1 → 2), run this session; auto-push pauses and nothing is pushed → same spec, mocked host; shortcut → same spec laptop project
**To Add:** screenshot of the New confirm dialog

## [2026-10-02T19:10:00Z] — A sketch is now a primitive that always becomes a solid (TODO/sketch-001)

**Post:** WarpCad's Sketch is now a Library shape: drag it in, draw circles, rectangles, polygons or a line outline, mark the inner one Hole, pick Linear/Revolve/Helical/Outline/Loft, tap Done. Out comes a solid you can subtract or export. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** five methods → registry.spec.js + exportJob.spec.js (0 open edges each), run this session; tube subtracted from a cube → hand drive phone Chromium touch-only, 47 527.035 mm³ = 64 000 − 16 472.965; export → loft STL 0 open edges, hand drive laptop Chromium
**To Add:** screenshot of the tube preview in the editor (test-results/sketch-snapshots/chromium-laptop-editor.png)

## [2026-10-02T19:49:00Z] — WarpCad is licensed: AGPL-3.0 code, CC BY-SA 4.0 prompts and specs

**Post:** WarpCad now has a license: AGPL-3.0 for the code, CC BY-SA 4.0 for the TODO specs, prompts and slash commands that built it. Fork either and share your changes under the same terms. CI fails on a missing license marker or an off-list dependency. Built with Claude Code, reviewed by me. #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** AGPL code / CC BY-SA prose split → LICENSING.md in the diff; CI fails on a missing marker or off-list dependency → .github/workflows/ci.yml, scripts/spdx.mjs and the package.json licenses script in the diff
**To Add:** none

## [2026-10-02T21:00:00Z] — Two Firefox-only e2e failures were the tests, not the app

**Post:** Two e2e specs failed on Firefox only. One grabbed a rotate ring at its bounding-box centre, which is the gizmo's pivot, so the drag direction was sub-pixel noise. Chromium got lucky. The other waited a fixed two frames for a canvas to revert. Now it grabs a real ring vertex and polls. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** both ring starts at (174.89, 324.675) on Firefox, 2.26° turn → debug log of the drag plan this session; hidden-parts passed 4/4 alone, 119 changed pixels in the full run → test output pasted by the user and repeat run this session; full suite clean after the fix → user's report this session
**To Add:** none

## [2026-10-02T22:00:00Z] — Scope docs media: Playwright screenshots and GIFs for every documented feature

**Post:** WarpCad's docs have no pictures. I scoped 16 todos to add them: Playwright specs write screenshots straight into docs/screenshots, so updating a test baseline updates the docs. Drags and booleans get recorded, then converted to GIFs. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 16 todos → 16 TODO/docs-005..020 files plus ROADMAP.md in the diff; no pictures today → docs/screenshots and docs/media do not exist and docs/ has no image links, checked this session; baseline folder is docs/screenshots → docs-005 text (planned, not built); GIF conversion → docs-006 text (planned), ffmpeg found at /opt/homebrew/bin/ffmpeg this session
**To Add:** none until the first pilot GIF exists

## 2026-10-02T21:05:00Z — Docs screenshot harness: Playwright baselines are the documentation images

**Post:** WarpCad's doc screenshots are now a side effect of a test. Playwright baselines live in docs/screenshots, so a UI change fails the check and --update-snapshots rewrites the image the docs link to. Two pilot stills so far. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** baselines in docs/screenshots → snapshotPathTemplate in playwright.config.js diff; two stills → empty-scene.png and cube-selected.png in the diff; drift fails and update rewrites → this session's runs (changed --surface-1 failed both shots, :update changed the empty-scene md5)
**To Add:** the cube-selected still

## 2026-10-02T21:10:00Z — Docs movie pipeline: Playwright records, ffmpeg makes the GIF

**Post:** WarpCad docs can now show motion. A Playwright spec drags a cube out of the Library, records the run, and ffmpeg turns it into a looping GIF. The cursor is drawn in by hand since headless video has none. First GIF: 4.6 s, 0.8 MB. Built with Claude Code, reviewed by me. #CAD #Playwright
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Playwright
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** spec records and ffmpeg converts → scripts/docs-gifs.mjs and e2e/docs/primitive-drag-cube.docs.js in diff; cursor drawn in → installCursor in e2e/docs/support.js; 4.6 s, 0.8 MB → ffprobe output and ls this session (duration 4.6, 812182 bytes)
**To Add:** the GIF itself (docs/media/primitive-drag-cube.gif)

## 2026-10-02T21:50:00Z — Viewport navigation docs: orbit, pan, zoom and view snaps as GIFs

**Post:** WarpCad's navigation page now shows orbit, pan, zoom, the on-screen pad and the view-cube snaps as GIFs. Each recording ends by asserting the camera actually moved, so a drag that does nothing fails instead of shipping a GIF of a still scene. Built with Claude Code, reviewed by me. #CAD #Playwright
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Playwright
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** five movies (orbit, pan, zoom, pad buttons, view snaps) → e2e/docs/viewport-navigation.docs.js in diff; each asserts a camera attribute changed → same file; GIFs under the 1.5 MB budget → ls this session (largest nav-pan 1.34 MB)
**To Add:** the nav-orbit GIF

## 2026-10-02T21:30:00Z — Where WarpCad came from: a montage of JSCAD v1 work and the script that rebuilds it

**Post:** WarpCad's README now has a montage of 12 things I've modeled in JSCAD v1: Pi cases, gears, hardware, a Bahtinov mask. Same code-render-tweak loop, now in the browser. One JSON file lists the images and a small ffmpeg script rebuilds it. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 12 images and subjects → docs/montage/jscad1.json in diff; JSON plus ffmpeg script rebuilds it → docs/montage/jscad1.json and scripts/docs-montage.mjs in diff; same loop → user's own description this session
**To Add:** the montage image (docs/images/jscad1-montage.jpg)

## 2026-10-02T21:45:00Z — Placement docs: drag-to-place movies, every primitive, snap guides

**Post:** WarpCad's "Placing a shape" page now shows the drag instead of describing it: a cube then a cylinder dropped in (both stay), the ghost preview mid-drag, and the dashed snap guides lighting up as a part nears another. Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Playwright
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two movies and six stills → e2e/docs/primitive-placement.docs.js in diff; each movie asserts data-body-count after release → same file; ghost frame taken with the button held → heldShot in same file
**To Add:** primitive-drag-two.gif, placement-snap-guides.gif

## 2026-10-02T22:30:00Z — README rewrite: what WarpCad is, why, and how it got here

**Post:** WarpCad's README now says what it is and why: a browser CAD that came out of years of JSCAD v1 scripts and out of my PiPiece project, a test of building a whole app with Claude on the Pro plan. Two earlier attempts were shelved, and the README says why. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** README covers purpose, JSCAD v1 roots, PiPiece, two shelved attempts → README.md in diff; Pro plan and PiPiece as a second purpose → user's own words this session
**To Add:** the cube-selected screenshot

## 2026-10-03T01:40:00Z — Sketch editor: a Select tool, and a Delete that deletes the outline

**Post:** Hand-testing WarpCad's sketch editor, I couldn't pick a drawn outline and delete it. With a draw tool armed, pressing on a circle's edge and moving a few pixels drew a stray new circle. Now there's an arrow Select tool, a trash button, and a line naming what's picked. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** couldn't select and delete an outline → TODO/done/sketch-005 Problem text (user's hand-use finding); 8 px press drew a stray third circle → hand repro this session, count 2 to 3; Select tool, trash button, status line → diff (SketchToolbar.vue, sketchEditor.js)
**To Add:** docs/screenshots/sketch-select-outline.png


## 2026-10-03T02:34:00Z — Sketch editor: drag, add and delete an outline's points

**Post:** WarpCad's sketch editor now edits an outline's points: drag a dot to move one, drag the hollow mid-edge dot to add one, tap one and Delete. Circles and rectangles convert to outlines. Dots show only under Select; in testing they swallowed a drawing drag. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** move/add/delete, Convert to outline, Select-only dots → diff (profile.js, VertexHandles.vue, Viewport.vue, SketchProfileFields.vue); dots swallowed a drawing drag → first acceptance drive this session (Rectangle drag from a converted circle's stroke left paths at 2, expected 3)
**To Add:** docs/media/sketch-vertex-edit.gif


## 2026-10-03T13:23:00Z — Docs: select, move, edit and delete, with pictures

**Post:** WarpCad's docs now show selecting and editing as short animations. Drag a gizmo arrow and the Inspector's X field changes as you drag; type 25 into it and the cube jumps there. Nine animations, five stills, each recorded by a test that fails if the drag did nothing. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 9 GIFs, 5 stills, end-state assertions → diff (e2e/docs/selection-inspector.docs.js, docs/media/manifest.json); live field during drag → hand drive this session (X read 29.8, 39.6, 49.3, 59.1 mid-drag)
**To Add:** docs/media/gizmo-translate.gif


## 2026-10-03T14:12:00Z — Docs: Union, Subtract and Intersect, with pictures

**Post:** WarpCad's boolean docs now show each operation as it happens. Click a cube, Shift-click a cylinder, press Subtract and a round hole appears. Picking them in the other order gives a different shape, and there's a clip of that too. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 6 GIFs, 4 stills, end-state and volume assertions → diff (e2e/docs/booleans.docs.js, docs/media/manifest.json); order movie compares the two results' bounds and volumes → e2e/docs/booleans.docs.js; scenario 4 subtract left 48 006 of 64 000 mm³ → hand drive this session
**To Add:** docs/media/boolean-subtract.gif


## 2026-10-03T14:55:00Z — Docs: Group, Snap, Align and Mirror, with pictures

**Post:** WarpCad's docs now show Group, Snap, Align and Mirror working. Snap slides a lug flush against a plate without merging them, Align centres it, and Mirror drops a reflected copy on the far side. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 6 GIFs, 4 stills, end-state assertions → diff (e2e/docs/groups.docs.js, snap-align.docs.js, mirror.docs.js, docs/media/manifest.json); snap face plane within 0.01 mm, mirror copy at the negated X → assertions in those specs; full run 2560 e2e passed → test output this session
**To Add:** docs/media/snap-operation.gif

## 2026-10-03T15:25:00Z — Docs: Fillet, Chamfer, Enlarge, Fit and Bisect, with pictures

**Post:** The WarpCad docs now show Fillet, Chamfer, Enlarge, Fit and Bisect working. Pick a face, type a radius, and the rim rounds or bevels; Bisect cuts a cube at an offset, or tilts the cut 30 degrees. Recording them found that a part snapped to a plate stays put when you Enlarge the plate. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 7 GIFs, 4 stills, end-state assertions → diff (e2e/docs/fillet-chamfer.docs.js, resize-bisect.docs.js, docs/media/manifest.json); Enlarge left the snapped lug at Z 8 while the plate's top moved to 16 → measured in the snapped-dependents spec run; full run 2571 e2e passed → test output this session
**To Add:** docs/media/fillet-operation.gif

## 2026-10-03T15:55:00Z — Docs: the parts catalogue, BOM and resolution, with pictures

**Post:** The WarpCad docs now cover the real-parts Library: drag a Bolt in, set it to M12 and 30 mm, and the bill of materials lists it. Another clip drills a Raspberry Pi's mounting hole into a plate with Subtract. Writing it showed the Library has no Screw row yet. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 3 GIFs, 10 stills, new page docs/hardware-library.md → diff; plate volume and outline asserted → e2e/docs/hardware-library.docs.js; no Screw row → registry.js (no ui block)
**To Add:** docs/media/rpi-mounting-holes.gif

## 2026-10-03T16:37:00Z — Docs: History, step editing, undo and redo, with pictures

**Post:** The WarpCad docs now show History working. Click the Cube row to rewind to just the cube, change its size to 30 mm, and the cylinder and Subtract replay on the new size. Another clip shows undo and redo, and that one param edit is one Undo. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 4 GIFs, 5 stills, row-count and body-count assertions at each beat → diff (e2e/docs/timeline.docs.js, undo-redo.docs.js, docs/media/manifest.json); edit to 30 mm replays the Subtract (volume 27000 minus the cylinder's share) → assertion in the timeline-edit-step movie; scenario 12 hand drive → TODO/ACCEPTANCE.md
**To Add:** docs/media/timeline-edit-step.gif

## 2026-10-03T17:50:00Z — Docs: saving, opening, exporting and the GitHub connection, with pictures

**Post:** WarpCad's save, open and export docs now have pictures: the File menu, the Saving / Saved / Not saved light, both confirm dialogs and the GitHub connect and conflict prompts. Two clips show a reload bringing your model back and an STL export. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 3 GIFs, 8 stills -> diff (docs/media/, docs/screenshots/); body count after reload and a real .stl download -> e2e/docs/save-load.docs.js and export.docs.js; scenarios 1, 8, 10, 11, 14 -> hand drive this session, TODO/ACCEPTANCE.md
**To Add:** docs/media/save-reload-roundtrip.gif

## 2026-10-03T18:40:00Z — Docs: sketching a part, with pictures

**Post:** WarpCad's sketch page now shows the whole flow: drag Sketch in, draw a closed outline, mark an inner circle as a hole, type 10 mm and get a solid. Four short clips, five stills. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 4 GIFs, 5 stills -> diff (docs/media/, docs/screenshots/); solid 10 mm tall and a bore by measured volume -> e2e/docs/sketch-mode.docs.js; scenario 9 and 1 hand drive -> TODO/ACCEPTANCE.md
**To Add:** docs/media/sketch-extrude.gif

## 2026-10-03T19:08:00Z — Docs: using WarpCad on a phone or tablet

**Post:** WarpCad has a phone and tablet page now: where the Library and Inspector sheets live, why the nav pad folds to one button, and three short clips of real touch input: drag a cube in, two-finger pan and pinch, select two and Subtract. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 12 stills, 3 GIFs -> diff (docs/media/, docs/screenshots/); camera target and distance changed, Subtract 2 to 1 bodies -> e2e/docs/mobile.docs.js assertions; scenario 7 and 1 hand drive -> TODO/ACCEPTANCE.md
**To Add:** docs/media/mobile-pinch-pan.gif


## 2026-10-03T20:22:00Z — Docs: getting started in five minutes, and a README tour

**Post:** WarpCad now has a five-minute getting-started page: drag in a cube and a cylinder, Subtract, nudge the result with the gizmo, export an STL. The README opens with a 17 s clip of the whole run, a one-off exception to the 12 s GIF limit. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** five steps (place Cube and Cylinder, select, Subtract, nudge with the gizmo, export STL) -> docs/getting-started.md; tour is 17 s and 1,309,436 bytes (1.25 MiB) -> docs/media/manifest.json; default 12 s limit, 20 s ceiling for a movie that asks, size limit unchanged -> scripts/docs-gifs.mjs diff
**To Add:** docs/media/tour.gif

## 2026-10-03T20:55:00Z — Sketch Line tool is now continuous

**Post:** WarpCad's Line tool now keeps going: click a point and the next segment is already running from it to your pointer, with its length in mm. Click the first point to close, or Esc / Finish to leave it open. Finish and Undo point are 44 px buttons, so a phone can do it all. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** continuous chain, live length, close on first point, Esc/Finish/Undo point -> diff (src/stores/sketchEditor.js, Viewport.vue, SketchToolbar.vue); 44 px buttons -> e2e/sketch-primitive.e2e.js touch spec and this session's phone drive (45x44 and 69x44 px)
**To Add:** docs/media/sketch-draw-line.gif

## 2026-10-03T21:58:00Z — Sketch snapping: new points land on existing corners, centres and edges

**Post:** WarpCad's sketch tools now snap. Press near a rectangle's corner with Circle and the centre lands exactly on it, with a small marker saying Corner. Centre, Midpoint and On edge too. Hold Shift, or tap Snap off on a phone, to place freely. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** snap tiers, labels and markers -> src/sketch/snap.js, SketchStrokes.vue diff; circle centre exactly on the corner -> e2e "pressed 6 px from a rectangle corner" reads Centre X/Y "20"/"10" on 9 projects, and this session's drive read 40, 25; Shift and the Snap toggle -> same e2e spec and the touch spec on chromium-phone
**To Add:** docs/media/sketch-snap.gif, docs/screenshots/sketch-snap-corner.png

## 2026-10-04T16:54:00Z — Chamfer on a shape with a hole is wrong (found, written up)

**Post:** A 2 mm chamfer on a plate with a hole made WarpCad's solid bigger: 687 mm³ added where about 2,100 should come off. The rim sweep pairs corners by index, and the kernel interleaves outer and hole outlines. Plain plates are fine. Not fixed yet. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 687 mm³ added by a 2 mm chamfer, about 2,100 expected (r²/2 x perimeter) -> Node run this session on the user's saved project plate (examples/chamfer error.ndjson), recorded in TODO/core-051; index-paired loft and interleaved contours -> src/core/kernel/fillet.js alignVertices/sweepRim and the contour dump from the same run; "not fixed yet" -> TODO/core-051 status: open
**To Add:** a before/after render of the chamfered plate once core-051 lands

## 2026-10-04T20:45:00Z — Sketch reference photo: load it, set its scale from a ruler, trace at real size

**Post:** WarpCad sketches can now hold a photo. Load a picture of a broken part beside a ruler, drag along the ruler, type 10 cm, then trace it at real size. The photo is redrawn from its pixels on the way in, so its GPS tag stays out of the project. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** load / Set scale / units -> diff (ReferenceImagePanel.vue, ScaleTool.vue, calibration.js); traced at real size -> this session's hand drive (fixture L-bracket traced to 120.00 x 100.00 mm Chromium, 120.67 x 100.13 mm WebKit/Firefox against 120 x 100); redrawn from pixels, metadata incl. GPS dropped -> src/sketch/imageJob.js importImage (decode, draw to canvas, re-encode JPEG/PNG)
**To Add:** docs/media/sketch-trace-scale.gif, docs/screenshots/sketch-trace-scaled.png

## 2026-10-06T01:58:00Z — Sketch Auto-trace: tap inside a photographed part to get its outline and holes to scale

**Post:** WarpCad sketches can now auto-trace a photo: tap inside the part and its outline, holes included, lands at the photo's real scale. A test bracket came out 120.11 x 100.19 mm against a true 120 x 100. Hand-written tracer, no new dependency. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** tap inside, outline + holes, at the photo's scale -> src/sketch/trace.js, src/sketch/referenceImage.js tracedProfiles, TODO/done/sketch-004; 120.11 x 100.19 mm vs 120 x 100 -> this session's hand drive, laptop Chromium, on e2e/fixtures/trace-bracket.jpg (true size stated in e2e/sketch-auto-trace.e2e.js's header); no new dependency -> package.json not in the diff
**To Add:** docs/media/sketch-trace-auto.gif

## 2026-10-06T02:53:00Z — Fillet and chamfer on hexagon and cylinder rims now export closed STL/OBJ/glTF

**Post:** A 2 mm fillet on a hexagon exported an STL with 12 open edges: the section the rim sweep lofts from came back ~0.0001 mm off the solid's corners. Snapped back, it's 0, and a filleted cylinder at Print resolution went from 119 open edges to 0. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 12 open edges on a hexagon + 2 mm fillet -> TODO/done/io-006 Problem table, reproduced this session (Node, runExportJob, Normal: 88 triangles, 12 open); section ~1e-4 mm off the solid's corners -> this session's coordinate dump ((12.5, 21.650635) solid vs (12.500032, 21.650543) projected); sliver holes not T-junctions -> unmatched-edge dump this session (three edges per corner, two corners ~1e-4 mm apart); 0 after -> src/core/exportJob.spec.js new cases (11 passing) and the hand drive on Chromium/WebKit/Firefox (STL 60 / OBJ 60 / GLB 56 triangles, 0 open); filleted cylinder 119 -> 0 at Print (32 -> 0 at Normal) -> before/after Node run this session (git stash of fillet.js); fillet kept ~0.013 mm3 too much on a 20 mm cube -> fillet.spec convergence run this session (old converged 7855.854, exact 7855.841); holes still open -> TODO/core-051 status open, 160 -> 118 measured this session
**To Add:** a slicer screenshot of the filleted hexagon STL (nobody has opened one in a real slicer yet)

## 2026-10-06T15:05:00Z — Bolt Spec list goes from 3 sizes to 45, m2 and m2.5 included

**Post:** The Bolt's Spec list had three entries: m10 hex, m12 hex, 1/4 socket. My own Pi projects live on m2 and m2.5. The port had copied an old jscad-hardware release instead of the one I actually used. Now there are 45 sizes, generated from its source, plus matching nuts. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 3 entries before -> diff of bolt-specs.js; 45 sizes -> generator output "bolts: 45" this session; m2/m2.5 are the author's usual sizes -> TODO/done/core-052 Problem (user report); wrong version ported -> TODO/done/core-052 Problem (package.json pinned 1.1.0)
**To Add:** screenshot of the open Spec dropdown


## 2026-10-06T15:44:00Z — AI partner architecture decided: raw fetch, MCP SDK v2, a branch per AI turn, no CRDT

**Post:** Before WarpCad gets an AI assistant, I wrote down how it should work. One surprise: the official Anthropic SDK fails my own licence check, via an Unlicense dependency in webhook code a browser never runs. So the client is plain fetch. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** SDK fails the licence check via Unlicense -> license-checker@25.0.1 --production over a scratch install of @anthropic-ai/sdk@0.131.0 this session (fast-sha256@1.3.0 Unlicense, via standardwebhooks), against the allow-list in package.json's "licenses" script; plain fetch -> docs/decisions/ai-partner.md decision 2
**To Add:** —

## 2026-10-06T16:16:00Z — AI tool registry: the AI writes the same records a person does

**Post:** WarpCad's AI assistant has its tools now: read the scene, place a part, run an operation. Each writes the same record a human's drag or toolbar click would. A test builds cube, sphere, subtract in plain Node and checks the log matches the human one. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** same record as a drag -> create.spec.js "matches recordsForDrop for every Library row" (passed this session); same record as a toolbar click -> operate.spec.js record-shape tests (passed); cube/sphere/subtract in plain Node, log equals the human one -> index.spec.js session test, expect(document.records).toEqual(human.records), both origins (passed, unit run 2949/2949 this session)
**To Add:** —

## 2026-10-06T21:35:00Z — Design intent: every AI-made step keeps why it exists

**Post:** Each step an AI adds to a WarpCad project now keeps why it exists: what you asked for, plus a one-line reason, readable in History. Projects carry standing rules too (bed size, min wall). Text from a file shows as plain text, never markup. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** steps keep request + one-line reason -> src/ai/tools/batch.js composeIntent(ctx.request, rationale), src/ai/tools/intent.spec.js (passed this session); readable in History -> TimelineRow.vue note-icon expand, e2e/design-intent.e2e.js (36/36 then full matrix 2674 passed this session); standing rules -> ProjectSettingsDialog.vue + project.js standingInstructions; plain text never markup -> no v-html, hostile fixture drive this session (no <img> created, window.__pwned undefined)
**To Add:** docs/screenshots/history-intent.png

## 2026-10-09T16:40:00Z — Assistant chat: a sheet on phones, a column on laptops, Undo AI turn

**Post:** WarpCad's assistant has a chat now. On a phone it's a bottom sheet with three heights; on a laptop, a column. Each tool call is a row you can tap to select what it made. Undo AI turn takes a whole turn back. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** chat is a sheet below 1100px with three heights, a column above -> ChatPanel.vue + AppView.vue styles; nav chrome inset above the sheet -> e2e/ai-chat.e2e.js layout test, 24/24 chromium laptop/phone/tablet this session; row labels and tap to select -> transcript.spec.js, ai-chat.e2e.js; Stop keeps nothing -> useAgent.spec.js + ai-chat.e2e.js; Undo AI turn off after a user edit -> useAgent.spec.js; tokens only, no price -> TokenReadout.vue, transcript.js formatUsage; Library then Inspector sheet showing through at phone width -> hand-drive screenshots this session, fixed in AppView.vue (visibility rule); full suite green -> typecheck clean, 3198 unit, 3034 e2e passed / 0 failed, this session
**To Add:** docs/screenshots of the chat sheet at phone and laptop width (not yet generated)

## 2026-10-09T19:45:00Z — The assistant can look at its own work and measure it

**Post:** WarpCad's assistant can now render the scene from a named view and read numbers back: volume, bounds, thinnest wall, gap between two parts. Thin-wall sampling on a 100-slice wing went from 219 ms to 13 ms with a BVH. A 0.3 mm fin gets flagged. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** four tools (capture_view, measure, check_printability, check_clearance) -> src/ai/tools/index.js; 218.6 ms to 12.8 ms on a 100-slice wing -> bench/results/2026-10-09-ai-007.md, Apple M4 Pro, Node 24, median of 9 (agent-run, this session); 0.3 mm fin flagged -> printability.spec.js and e2e/ai-capture.e2e.js, e2e matrix 3052 passed / 0 failed this session
**To Add:** a capture thumbnail screenshot in the activity row

## 2026-10-09T20:30:00Z — Cheaper TODO runner: Haiku runs the tests, Opus only writes code

**Post:** Reworked how my TODO runner spends tokens. Haiku now runs the test suites and hands back a short report. Opus tasks are split so Opus only writes the failing test and the fix, and Sonnet does the rest. A green stamp skips re-running an unchanged tree. Built with Claude Code, reviewed by me. #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** diff only (no cost numbers claimed; none measured this session)
**To Add:** real token-cost comparison once a few batches have run under the new scheme

## 2026-10-09T21:15:00Z — Curve tool: a NACA airfoil and a tapered, twisted wing from the sketch editor

**Post:** WarpCad's sketch editor has a Curve tool now. Type NACA 2412 and a 120 mm chord, drag the airfoil into place, add a second slice with a 70 mm chord, 30 mm sweep and 2 degrees of washout, Loft. You get a 200 mm wing panel that exports as STL. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Curve tool, Offset and Twist fields, 2412/120 recipe -> docs/sketch-mode.md and e2e/sketch-airfoil.e2e.js (loft volume within 2% of the frustum estimate, STL non-empty), e2e matrix 3083 passed / 0 failed this session; 200 mm span, 120 mm chord by finger at 390 px -> hand drive this session (bounds 0..200 in Z)
**To Add:** the airfoil-placed and Slices-card screenshots from docs/screenshots

## [2026-10-10T03:16:00Z] — A touch drag that passed every test and failed on a finger

**Post:** WarpCad now splits a 300 mm part into pieces that fit a 220 mm bed and exports each as a flat STL in a zip.

The drag handle passed its spec and failed under a real finger: a sheet covered it, and a cancelled touch reports (0, 0).

Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #3DPrinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** split, joint, zip of flat STLs, handle -> docs/print-prep.md, src/core/kernel/split.js, src/core/printPrep.js; 300 mm vs 220 mm default bed -> docs/print-prep.md and src/core/buildVolume.js default; sheet on top of the handle and cancel at (0, 0) -> TROUBLESHOOTING.md 2026-10-10 entry and the retirement note in TODO/done/io-007-print-prep-split-and-multi-part-export.md; found by hand -> CDP touch drive this session (offset jumped 157 to 0.5 at move 7)
**To Add:** the split-sheet screenshot from docs/screenshots

## [2026-10-10T04:20:00Z] — Library parts as data: a group captured as op records, carried by the project file

**Post:** Under the hood, WarpCad can now capture a group as a library part that is data, not code: op records plus parameters. The project file carries the parts it uses. A bad part loads as a broken row with a warning, not a refused file. Built with Claude Code, reviewed by me. #CAD
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** capture, op records plus parameters, state-line parts -> docs/decisions/user-library.md and src/core/userPart.js; broken row with a warning on a missing, disallowed-op, self-containing or oversize part -> hand drive this session (Chromium and WebKit, chip text named the part and the reason); core only, no UI yet -> TODO/done/core-037 retirement note
**To Add:** a screenshot of the History rows with the broken badge once ui-055 gives the part a visible control

## [2026-10-10T07:40:00Z] — Save a group as a part, and the three bugs only a hand found

**Post:** Shipped: select a group in WarpCad, name it, and it becomes a My parts row you drag into any project, sub-part names intact. Driving it on a phone caught what specs missed: an off-screen menu, a tab over the last row, a page-shifting hidden input.

Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** group saved and dropped complete with `Cube 1`/`Cylinder 1` intact → `e2e/user-library.e2e.js` (12 tests per engine, chromium/webkit/firefox, three viewports, all passed) and a hand drive; off-screen menu → a bottom-row My parts ⋯ popover measured at y=997 in a 900 px window, fixed by clamping to the window; tab over the last row → at 390 px the Inspector's collapsed tab sat over the open Library sheet's last row (`elementFromPoint` returned the tab), fixed with bottom padding; hidden input → a visually hidden file input in the sheet grew the page in WebKit/Firefox and moved other specs' click points (`e2e/align-to-origin.e2e.js` red in WebKit/Firefox until fixed); 293 characters → measured with `node`
**To Add:** repo URL once public, docs site URL once it exists

## [2026-10-10T19:15:00Z] — A saved part now keeps the colour you gave it

**Post:** Fixed in WarpCad: colour a group by hand, save it to the library, and the copy you drag in later keeps that colour. Before, the part saved fine and came back in default colours, because the colour lived beside the build steps instead of in them.

Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** copy came back in default colours before -> TODO/done/core-054 problem text and the failing unit tests (3 red before the fix, this session); colour lived beside the lineage -> document.js `colorOverridesOf` reads `style.recolor` off the lineage, kernel fold ignores it (registry.js comment); copy keeps `#cc3322` after File > New and after a reload -> hand drive this session, Chromium and WebKit
**To Add:** before/after screenshot of the Standoff in red once a docs shot exists

## [2026-10-11T00:15:00Z] — Export at another resolution keeps a row you left broken

**Post:** Fixed in WarpCad: a project with a row you chose to leave broken now exports at Draft, Fine or Print. The export worker re-folded the log without that flag and failed on a design the app showed without complaint. One line. Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** export failed with `evaluation-failed` on a left-broken row -> TODO/done/core-053 problem text and the two unit specs that went red before the fix (this session); one line -> diff to src/core/exportJob.js
**To Add:** repo URL once public

## [2026-10-11T00:42:00Z] — Saving a placed part again no longer gets refused

**Post:** Fixed in WarpCad: drag a saved part in, select the copy, Save to library again, and it used to refuse on an exact-geometry check. The cause was last-bit float noise (about 2e-15 mm) between a baked translate and a composed one. Capture now allows 1e-9 mm; structure stays exact. Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** refused on the exact-geometry check -> TODO/done/core-055 problem text and the unit test that failed before the fix (this session); differed by ~2e-15 mm -> last-digit diff printed from the debug run this session (15.851949702904731 vs ...733); 1e-9 mm -> CAPTURE_TOLERANCE_MM in the diff
**To Add:** repo URL once public

## [2026-10-11T02:06:00Z] — Project variables in the document model

**Post:** Core of project variables landed in WarpCad: define a named value, bind any part's parameter to it with {"$var": name}, and one change rebuilds every bound part in one undo step. No UI yet. Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** one value drives three params in one undo step -> in-app probe this session (volumes 4000/6000/2000 -> 6000/9000/3000 -> back on one Undo); no UI yet -> TODO/ui-059 is still open
**To Add:** repo URL once public

## [2026-10-11T03:11:00Z] — One number, bound to many fields

**Post:** Shipped in WarpCad: name a value once, bind any Inspector field to it, change it in one place. Flip a Pi from 4 to 5 and the board swaps, the case cut-out goes, and one Undo puts it all back. The batch helper I was told to use turned out to be two Undo steps.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Pi 4 to 5 with a variable-bound Model, cube conditioned on it, one Undo restoring both → `e2e/variables.e2e.js` first test (chromium and webkit, three viewports) and the scenario 21 / 15 hand-drives in `TODO/ACCEPTANCE.md`; batch gives two Undo steps → `src/core/variables.spec.js` "document.batch(define; bind) is two Undo steps" and `TODO/core-056-*.md`
**To Add:** repo URL once public, docs site URL once it exists

## [2026-10-11T18:40:00Z] — A subscription isn't an API key, and the app now says so

**Post:** WarpCad's AI chat needs an API key, and a Claude Pro/Max subscription isn't one. The no-key screen now says that and gives you the Claude Code + MCP command that does run on your subscription. Chat turns also show an estimated cost. Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** chat needs an API key, subscription route is Claude Code + MCP -> `docs/decisions/ai-partner.md` decision 10 and `docs/mcp.md` in the diff; third parties may not route through Pro/Max credentials -> Claude Code legal-and-compliance page read this session (search result, wording summarised in decision 10); estimated cost shown -> `e2e/ai-subscription-route.e2e.js` second test (1,200 in / 340 out on Opus 5.5 reads "≈ $0.01 · session $0.01", then "$0.02" after a second turn)
**To Add:** screenshot `docs/screenshots/assistant-subscription-route.png`, repo URL once public

## [2026-10-12T14:40:00Z] — The subscription command printed paths that don't exist

**Post:** WarpCad's "use my Claude subscription" screen showed a command with placeholder paths. Pasted as written, Claude Code reported CONNECTION_CLOSED. It's now `npm run mcp:add -- my-part.ndjson`: the script works out the paths, replaces old entries, and a spec connects a real MCP client to what it registered. Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the pasted command's placeholder paths made Claude Code report `CONNECTION_CLOSED` -> `TODO/done/ai-016-*.md` Problem section; script resolves paths, replaces old entries -> `scripts/mcp-add.mjs` in the diff; a real MCP client connects to the produced argv -> `mcp/mcp-add.spec.js` last test, passing in this session's unit run (3885 passed, 187 files)
**To Add:** screenshot `docs/screenshots/assistant-subscription-route.png`, repo URL once public

## [2026-10-12T15:50:00Z] — Decided: a hand-rolled state-based merge, no CRDT library

**Post:** WarpCad's project file now has a decided merge design: hand-rolled, state-based, no CRDT library. Replica ids, Lamport stamps, tombstones; record lines stay byte-identical. Yjs, Automerge and Loro were re-checked and passed over. Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** merge shape, mechanism, version rule -> `docs/decisions/document-sync.md` in the diff; Yjs/Automerge/Loro re-checked and rejected -> same file's options and rejection tables (figures from `npm view`/`gh api` run this session, 2026-10-12)
**To Add:** repo URL once public

## [2026-10-12T17:20:00Z] — Record ids are replica-scoped: two writers can no longer mint the same id

**Post:** WarpCad record ids now read prefix-replica-counter, like cuboid-khovb4-1. Each document gets a random replica id and a Lamport clock, so a browser tab and an AI fork can't both hand out cuboid-1. Old files load untouched. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** ids read `prefix-replica-counter`, six-character replica id, Lamport clock -> `src/core/replica.js`, `src/core/document.js` in the diff; `cuboid-khovb4-1` is what the running app minted -> the hand drive of scenarios 10 and 14, this session; a tab and an AI fork would both mint the next id -> `TODO/done/data-008-*.md` Goal section; old files load untouched, legacy ids read as zero -> `counterOfId` and its spec in the diff
**To Add:** repo URL once public

## [2026-10-12T18:25:00Z] — The merge core: one pure function that joins two project states

**Post:** WarpCad's merge is now one pure function over two project states. Last-writer-wins per field, tombstones for deletes, fractional position keys so two writers' runs of inserts don't interleave. Seeded fuzz over three replicas checks commutative, associative, idempotent. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** last-writer-wins, tombstones, position keys, no interleaving -> `src/core/merge/merge.js`, `positionKey.js` in the diff; fuzz over three replicas checking the three laws -> `src/core/merge/fuzz.spec.js` in the diff, 40/40 targeted specs passing this session
**To Add:** repo URL once public

## [2026-10-12T19:10:00Z] — The document carries merge state and can mergeFrom another replica

**Post:** WarpCad's document now keeps merge metadata per record: every edit gets a stamp, deletes leave a tombstone, and mergeFrom() folds another copy in. A row that can't build is flagged, not dropped. Nothing in the UI calls it yet. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** stamps, tombstones, mergeFrom, flagged rows -> src/core/document.js in the diff; nothing calls it -> TODO/data-010 (Interaction model: does not apply)
**To Add:** repo URL once public

## [2026-10-12T23:10:00Z] — File ▾ → Merge file…, the merge strip, conflict chips and Undo merge

**Post:** WarpCad can now merge a copy of your project: File ▾ → Merge file…, pick the other device's save, and both sets of changes land. A step that can't survive gets a red chip saying why. Undo merge takes it back. Known gap: two unrelated projects still merge. #CAD Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Merge file…, strip, red chip with reason, Undo merge -> diff (`src/stores/merge.js`, `FileMenu.vue`, `MergeToast.vue`, `MergeBanner.vue`); unrelated projects still merge -> hand drive this session, filed as `TODO/data-013`
**To Add:** `docs/screenshots/merging-toast.png`, `merging-conflict.png`; repo URL once public

## [2026-10-13T22:40:00Z] — Snap and Align can name a part on both sides

**Post:** Mounting a Raspberry Pi on a screen in WarpCad used to measure the whole board, SD card and all, because picking the screen's post silently dropped the Pi's hole. Each selected body now keeps its own picked part, so hole1 goes on the post and mb rests on its top. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** second pick overwrote the first (one slot) -> TODO/ui-063 Problem and `src/stores/selection.js` diff; hole1 and post coincide in x/y, mb bottom 15.2 = post top 15.2 -> hand drive this session; microsd reaches below mb -> hand-back report from the implementing agent, asserted in `src/core/snap-align-both-subparts.spec.js`
**To Add:** `docs/media/snap-subpart-both-sides.gif`; repo URL once public

## [2026-10-14T14:50:00Z] — You can keep editing while the Assistant works

**Post:** In WarpCad the Assistant used to lock the viewport until its turn finished. Now it works on its own copy and lands by merge: I dropped a sphere in mid-turn and it sat next to the Assistant's parts, and Undo AI turn took out only theirs. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** lock replaced by merge landing -> diff (`src/ai/agent.js`, decision 5 amendment); sphere placed mid-turn, count 3 then 5, Undo AI turn left 3 -> hand drive this session, scripted transcript (laptop and phone Chromium)
**To Add:** `docs/screenshots/ai-working-chip.png`, `ai-watch.png`; repo URL once public

## [2026-10-14T17:50:00Z] — Claude Code edits the project you have open

**Post:** WarpCad now lets Claude Code edit the project open in your browser tab, on your own plan, no API key. Each request lands as one step; Undo AI turn takes the whole group back and leaves your own edits alone. Dev host only for now. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Claude Code edits the open tab under `npm run dev` -> diff (`mcp/liveBridge.js`, `src/ai/bridge/tabEndpoint.js`); cube and sphere landed, Undo AI turn took the group back, held-drag call refused and drop kept -> hand drive this session (MCP client stand-in, not a real Claude Code); wrong pairing code refused, phone control disabled with its reason -> same drive; Safari/real Claude Code not driven -> TODO/ACCEPTANCE.md scenario 25 Last run
**To Add:** `docs/screenshots/ai-live-bridge.png` (already generated); repo URL once public

## 2026-10-14T23:40:00Z — A browser agent can drive the open WarpCad tab

**Post:** WarpCad now registers its tools on WebMCP, so an agent living in your browser can drive the open tab with no API key and no helper process. Chrome only, behind a flag for now. Its changes land as one group that Undo AI turn removes, your own edits untouched. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** tools register on document.modelContext, abort-signal unregister, JSON results -> diff (`src/ai/webmcp/register.js`) and `docs/decisions/ai-partner.md` Decision 13; Chrome 146+ and `#enable-webmcp-testing` -> Decision 13 facts table (Chrome guide, fetched this session); 19 tools registered, capture_view absent, Undo AI turn removed only the agent's group -> hand drive this session against a fake `document.modelContext`; real Chrome not driven -> TODO/VERIFY.md rows 1-3
**To Add:** `docs/screenshots/webmcp-chip.png` (already generated); repo URL once public

## 2026-10-15T01:10:00Z — Rotate rings get a watchface dial, Shift 5° steps and speed-sensitive touch

**Post:** Dragging a rotate ring in WarpCad now draws a watchface in the ring's own plane: ticks, a start hand, a live hand, a shaded sweep and a readout like +37.5°. Shift snaps to 5° steps. On touch, drag speed picks the step, from 15° down to 0.1°. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** dial, Shift 5° steps, speed bands 0.1/1/5/15° -> diff (`src/render/rotateSnap.js`, `src/components/viewport/RotateDial.vue`); readout moved in 5° steps with Shift in a real-mouse drive this session; touch band thresholds untuned on a real device -> `TODO/VERIFY.md`
**To Add:** `docs/screenshots/gizmo-rotate-dial.png` and `docs/media/gizmo-rotate-dial.gif` (already generated); repo URL once public

## 2026-10-15T01:55:00Z — Translate arrows get a ruler, Shift 1 mm steps and speed-sensitive steps

**Post:** Dragging a translate arrow in WarpCad now draws a ruler along the arm from where you pressed, with a live marker, a shaded span and a readout like +12.5 mm. Shift snaps to 1 mm. Without Shift, drag speed picks the step, 10 mm down to 0.1 mm, on mouse and touch alike. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** ruler, Shift 1 mm, speed bands 0.1/1/5/10 mm on every pointer type -> diff (`src/render/translateSnap.js`, `src/components/viewport/TranslateRuler.vue`); readout moved in whole mm with Shift and Position X moved by exactly the final +50.0 mm in a real-mouse drive this session; speed bands untuned on a real device -> `TODO/VERIFY.md`
**To Add:** `docs/screenshots/gizmo-translate-ruler.png` and `docs/media/gizmo-translate-ruler.gif` (already generated); repo URL once public

## 2026-10-15T02:45:00Z — Fillet and chamfer now get the rim of a hole right

**Post:** A WarpCad chamfer on a plate with a hole was adding material instead of removing it: the loft walled the outer rim to the wrong neighbours. Each contour of a face now pairs with its own inset and the pairing is checked, not assumed. A hole's rim bevels too, and a radius too big for the wall between holes is refused in plain words. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** per-contour correspondence with a mitre check -> diff (`src/core/kernel/fillet.js`); the reported plate now loses the expected rim volume in a real-app Open on Chromium, Firefox and WebKit (`e2e/chamfer-with-hole.e2e.js`); a holed sketch chamfered by hand removed 522-534 mm3 against 528 expected
**To Add:** `docs/screenshots/chamfer-with-hole.png` (already generated); repo URL once public

## 2026-10-15T03:20:00Z — A body or group can be renamed, as one undoable record

**Post:** WarpCad can now rename a body in the document: one undoable record overrides the name wherever it shows, from History rows to refusal messages. Blank puts the generated name back, and the next drop keeps its own count. The Inspector field is next. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `style.rename` record, newest wins, blank clears, `nextName` unchanged -> diff (`src/core/document.js`, `src/core/naming.js`); name survived a size edit, a move, a union plus undo and a reload in a real-mouse drive this session; full suite 4502 unit and 3545 e2e passed; no Inspector control yet (`ui-056`)
**To Add:** nothing yet, the Inspector field and its screenshot land with `ui-056`; repo URL once public

## 2026-10-15T04:00:00Z — Name a part in the Inspector: pencil, F2, Enter

**Post:** WarpCad's Inspector now lets you name a part or group in place. Tap the name or its pencil (or F2), type, Enter. Escape puts the old name back, blank restores the generated one, and a name another part already has shows a hint but still goes through. The new name shows in the Inspector, the object list and the phone tab at once, and Undo takes it back. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `NameField.vue` over `documentStore.renameBody` -> diff (`src/components/inspector/NameField.vue`, `src/stores/document.js`); `e2e/rename-part.e2e.js` passes on Chromium, Firefox and WebKit at phone, tablet and laptop widths (full run 3596 passed, 0 failed, this session); 4519 unit tests passed; a real-mouse drive on Chromium kept the selection through a rename and a following size edit
**To Add:** `docs/media/inspector-rename.gif` (generated); repo URL once public

## 2026-10-15T05:30:00Z — Save no longer dead-ends when the browser refuses the write

**Post:** Some browsers offer the file picker and then refuse the write. WarpCad's Save used to stop at an error there. Now the same click downloads a copy, the menu switches to Download copy, and the notice names the file it downloaded and the empty one the picker may have left behind. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** refusal (`NotAllowedError`/`SecurityError`) -> download in the same call, handle dropped, `capabilities` getter flips -> diff (`src/storage/fileSystem.js`, `src/stores/persistence.js`); `e2e/save-load-ui.e2e.js` against a refusing picker passes on Chromium, Firefox and WebKit at three widths; full e2e matrix 4516 passed, 0 failed this session; a real-mouse drive on Chromium downloaded, reloaded and re-opened the copy
**To Add:** `docs/screenshots/save-refused-notice.png`; repo URL once public

## 2026-10-15T06:55:00Z — The docs now ship inside the app

**Post:** WarpCad's documentation is in the app now. Every tool pop-up has a ? in its header that opens the docs at that tool's section, over the pop-up, without losing your selection. It works offline. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `scripts/help-build.mjs` renders `docs/*.md` at build time -> `help/<page>.html`, precached by the service worker (`vite.config.js`); `e2e/help.e2e.js` passes on Chromium, Firefox and WebKit at three widths, offline under `E2E_PREVIEW=1`; 4580 unit tests passed
**To Add:** `docs/screenshots/help-from-popup.png`, `docs/media/help-open-close.gif` (generated); repo URL once public


## 2026-10-15T07:05:00Z — A mouse drags a rotate ring the way a finger does

**Post:** Rotating a part with a mouse in WarpCad used to be continuous while a finger got speed-picked steps. Now both do: drag fast and the ring moves in big steps, slow right down and it falls to 0.1 degrees, and Shift still snaps to 5. Same rule as the move arrows. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `rotateStepDeg` no longer takes a pointer type (`src/render/rotateSnap.js`), unit tests pin mouse/touch/pen to the same bands; `e2e/rotate-dial.e2e.js` and `e2e/gizmo-transform.e2e.js` pass on Chromium, Firefox and WebKit at three widths; a real-mouse drive reloaded `-45.0°` and `-87.3°` exactly
**To Add:** `docs/media/gizmo-rotate-dial.gif` (generated); repo URL once public


## 2026-10-15T10:10:00Z — Claude Code and the app edit one file

**Post:** Claude Code and WarpCad can now edit the same project file without anyone losing work. Move a part in the app, ask Claude Code for a sphere, switch back: the sphere merges in, your move stays, one note says what came in, and Undo merge takes it back. A dialog only shows up if the file is a different project. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `mcp/server.spec.js` and `src/stores/diskChange.spec.js` pin one replica id per server process, a bounded re-read when the file changes mid-call, and merge-before-save; `e2e/mcp-merge.e2e.js` drives the real `mcp/server.js` against a real file (handle path Chromium only, Merge file… route on Chromium, Firefox and WebKit at three widths); 4618 unit tests passed
**To Add:** `docs/screenshots/mcp-merged.png` (generated); repo URL once public


## 2026-10-15T13:42:00Z — A merge now refuses a project that isn't a copy

**Post:** WarpCad's Merge file… used to fold in any project you handed it, including a completely different one. Each project now gets an id on its first change, saved with the file, so unrelated projects get refused and real copies still merge. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two projects each started from New were merged silently -> `TODO/done/ui-062` retirement note in `TODO/ROADMAP.md` and the old caveat removed from `docs/merging.md` in this diff; refusal and copy-merge driven by hand this session (scenarios 10 and 22, `TODO/ACCEPTANCE.md`); typecheck clean, unit 4650 passed, full e2e 3739 passed / 909 skipped / exit 0, run this session
**To Add:** repo URL once public


## 2026-10-15T14:55:00Z — The Phone part picks its handset and case, and the plateau is its own part

**Post:** WarpCad's Phone stand-in is no longer one hard-coded slab. Pick a handset (ten iPhones, three Android phones) and a case beside the Library row, drag it in, and the camera plateau is its own selectable part, so Subtract cuts only the camera pocket. Handset sizes are marked verified or estimate. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 13 handset rows and 6 case presets, each with source, date and status -> `src/core/kernel/recipes/phoneModels.js` and its spec; plate minus `{ id, pieces: 'plateau' }` removes the plateau's volume only -> `kit.phone.spec.js` and `e2e/phone-library.e2e.js`; typecheck clean, unit 4730 passed, full e2e 3776 passed / 915 skipped / 2 docs stills regenerated, run this session
**To Add:** `docs/screenshots/phone-plateau-pocket.png` (generated); repo URL once public


## 2026-10-15T18:34:00Z — Import an STL into My parts

**Post:** WarpCad can now take an STL you already have. Import model file... in My parts reads it off the main thread, shows its size in mm with a Units control (STL has none), and the row drags into the view like any part. You can move it, subtract a cube from it, and export it closed. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** a 100,352-triangle import held the longest frame gap to 17 ms, against 133 ms with the parse on the main thread -> measured in a browser, table in `docs/decisions/mesh-import.md`; a hand-made L-bracket with a T-junction exported with 0 open edges after a Subtract -> driven by hand this session (scenario 26); typecheck clean, unit 4825 passed, `e2e/import-model.e2e.js` 27 of 27 across three engines and three widths, run this session
**To Add:** `docs/screenshots/import-model-row.png`, `docs/media/import-model-place.gif` (generated); repo URL once public


## 2026-10-15T19:50:00Z — A stale hosted save merges

**Post:** Saving a WarpCad project to a git repository from two devices used to end in a three-button dialog where every answer threw something away. Now the second save fetches the repository's copy, merges it in, pushes the result and tells you what came in. The dialog is left for the one case that deserves it: the file in the repository is a different project. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource #git
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** laptop and phone both edit and save, the second save lands both changes and one push -> `e2e/hosted-persistence.e2e.js` and `e2e/save-load-ui.e2e.js` (226 passed on Chromium and WebKit, mocked host), driven by hand against the mock this session; a different project still opens the dialog and Cancel leaves the dot at `!` -> same specs; typecheck clean, unit 4833 passed
**To Add:** `docs/screenshots/hosted-merged.png` (generated); repo URL once public


## 2026-10-15T20:26:27Z — WarpCad gets an icon

**Post:** WarpCad has an icon: a cube in a warp flash, picked from 20 concepts. Ten start from the app (a Pi B+, a bolt, a bearing, cube minus sphere), ten add Warp. One SVG feeds the favicon, home-screen icons and manifest. Built with Claude Code, reviewed by me. #CAD #PWA
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #PWA
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 20 concepts → 20 SVGs in `design/logo-concepts/` (commit 1fdb565); ten "cad" and ten "warp" → `set` field in `design/logo-concepts/index.json`; Pi B+, bolt, bearing, cube−sphere → kinds `raspberrypi.bplus`, `hardware.bolt`, `hardware.bearing`, "Cube − sphere scenario" in `index.json`; the pick is concept 16, the warp flash → `scripts/app-icons.mjs` header and `TODO/done/build-006` retirement note; one SVG feeds every icon → `scripts/app-icons.mjs` renders the PNGs and the .ico from `public/favicon.svg` and supplies the manifest list to `vite.config.js` (commit 1fdb565)
**To Add:** `public/pwa-512x512.png` as the image; repo URL once public


## 2026-10-15T21:30:00Z — Choose where a split joint goes

**Post:** WarpCad's split tool can now take connectors you place by hand: pins, tongues, wedge keys or screw bosses, at exact coordinates on the cut face. A connector that would break through a wall or overlap another is refused, with its name and position. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** pins, tongue, wedge and screw-boss kinds accepted with `placements` → commit `c2b1e25` diff (`split.js`, `joint.wedge.js`, `joint.screwBoss.js`); refusal of walls breaking out and overlaps by name and position → `split.spec.js`, `joint.placements.spec.js` in the same commit, passing in the independent run at HEAD `c2b1e25` (unit 4885/4885); screw bosses are not in the post's claims beyond the kind name
**To Add:** none yet; the drag-to-place UI is `ui-067`, not built


## 2026-10-15T23:50:00Z — Place split connectors by hand, on the cut face

**Post:** WarpCad's Split sheet now has Place connectors: tick it, and the cut face shows what the search found as markers over a red map of where nothing fits. Tap to drop a post, wedge or screw boss, drag to move it. A bad spot snaps back with the reason. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** toggle, kind picker, draggable markers, red clearance map, snap-back with reason -> `e2e/print-prep.e2e.js` "Place connectors" specs, 3884 passed / 0 failed in the full run at this commit; reasons are `core-059`'s refusals (`joint.placements.js`); the red map is `previewSplitFace` in `split.js` (`splitFace.spec.js`)
**To Add:** `docs/screenshots/split-sheet-manual-joints.png` or `docs/media/print-prep-manual-joint.gif`; repo URL once public


## 2026-10-16T02:22:00Z — The AI assistant's snap description

**Post:** WarpCad's AI assistant was told the wrong side for one snap option. outside+ puts the first body on the second's − side, but the tool's own description said +. Fixed, with a test that measures the kernel against the words. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** description said + side → `operate.js` diff; outside+ is the − side → `SNAP_SIDES` in `group.js` and the measured test in `operate.spec.js`; unit 4918 passed and snap-align e2e 90/90 this session
**To Add:** none; a live Assistant check is logged in `TODO/VERIFY.md`

## 2026-10-16T03:55:00Z — Six Raspberry Pi screens, one Library row

**Post:** WarpCad's Library had six separate rows for Raspberry Pi screens. Now it's one: Raspberry Pi Screen, with a Screen model dropdown you can change again in the Inspector after placing. Projects that used the old rows still open unchanged. #CAD #RaspberryPi #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #RaspberryPi #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** six rows → one → `library.spec.js` row list (7 rows), `ROW_ORDER` diff; Inspector change rebuilds in place → `e2e/raspberrypi-screen-library.e2e.js`, acceptance 15 drive 2026-10-16; old projects open → `raspberrypi.screen.spec.js` replay tests + tessellation goldens carried over
**To Add:** `docs/screenshots/library-rpi-screen-models.png`

## 2026-10-16T04:21:47Z — Planned: Repeat a placement on every mounting hole

**Post:** Next up for WarpCad (planned, not built yet): Repeat. Place one M2.5 screw on a Raspberry Pi's first hole, press Apply, and the other three holes get one too. The repeats stay linked: change the first screw's length and all four follow. #CAD #RaspberryPi #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #RaspberryPi #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** planned, not built → TODO/core-061 and TODO/ui-069 are status: open; one screw then Apply for the other three → ui-069 Goal and Interaction model; linked, length change follows → ui-069 Decisions 1 and core-061 decisions 3–4, chosen by the user 2026-10-15
**To Add:** none until it ships; then `repeat-placement.gif` from ui-069's Media

## 2026-10-16T04:20:00Z — A phone-layout overlap, filed

**Post:** Found by hand on a phone, not by a test: in WarpCad, select a part while the Library sheet is open and the Inspector's tab gets drawn over the Library's rows. Filed as ui-070, and the fix stacks the tab below the sheet. #CAD #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** found by hand on a phone → user's screenshot and report, this session; tab over rows → `Inspector.vue` phone `bottom`/`z-index` vs `LibraryPanel.vue` phone sheet; fix proposed, not built → `TODO/ui-070`
**To Add:** the user's phone screenshot, if they want it public

## 2026-10-16T04:24:22Z — Overnight runner config: M16 then gears, one flaky test parked

**Post:** Planning the overnight run for WarpCAD: finish the last two M16 rows, then start the gears milestone, no stops. A known flaky unit test (lens volume, times out under full-suite load) is parked behind the gears, with a written rule for how the runner treats it. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** testing-004 moved out of M16 → diff of TODO/ROADMAP.md; runner rule → diff of TODO/BUDGET.md; gears are M11 and run after M16 → ROADMAP.md milestone table in the diff
**To Add:** nothing

## 2026-10-16T04:32:08Z — Overnight runner: no batch stops, resume after the usage window

**Post:** Tonight's WarpCAD backlog run has no batch limit and no milestone stops: M16, the gears, then a new M17 (Repeat across matching parts plus a phone layout fix). If the usage window runs out mid-task, an hourly cron restarts the run and resumes the half-done task. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** batch and milestone stops waived → TODO/BUDGET.md diff; M17 rows ui-070, core-061, ui-069 → TODO/ROADMAP.md diff; cron restart and resume rules → TODO/BUDGET.md diff
**To Add:** nothing

## [2026-10-16T06:20:00Z] — A gear is now a registry entry, not a library row yet

**Post:** WarpCad can now fold a spur gear from one document line: teeth, module, pressure angle, thickness, bore. The bore is cut in 2D before a single extrude, so the solid stays watertight. It has no Library row yet, on purpose: the panel comes next. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `gear.spur` composite with parts gear, bore, pitch → `src/core/kernel/recipes/gear.spur.spec.js`; bore cut in 2D by `profile.circle` before the extrude → `src/core/kernel/recipes/gear.spur.js`; no Library row → `src/core/library.spec.js`; full suite 5115 unit and 3909 e2e passing → test run this session
**To Add:** nothing

## [2026-10-16T07:10:00Z] — A helical gear is a spur gear's outline with a twist

**Post:** WarpCad's spur gear now takes a helix angle, a hand and a herringbone flag. There is no helical-gear op: the recipe computes the twist from the angle and hands it to the same extrude. Module and pressure angle stay the normal values, as on a store-bought gear, and the outline is the true transverse section. Built with Claude Code, reviewed by me. #CAD #OpenSource

**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** twist = t·tan(β)/r, transverse module mₙ/cos β → `src/core/gear/helix.spec.js`; herringbone as one chevron extrude, β = 0 still valid → `src/core/kernel/recipes/gear.spur.helical.spec.js`; step count and vertex budget → `src/core/kernel/tessellation.spec.js`; full run 5194 unit, 3908 e2e passing → test run this session
**To Add:** nothing

## [2026-10-16T09:35:00Z] — A ring gear without the pinion it meshes with

**Post:** WarpCad now builds an internal (ring) gear and a rack from their own parameters. The old V1 library cut a ring by sweeping the pinion it meshed with. Here the tooth shape comes straight from the involute, and a test checks a 64-tooth ring against a 14-tooth pinion for zero overlap at 12 angles. Built with Claude Code, reviewed by me. #CAD #OpenSource

**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** ring defined by own params, `connectedGear` refused by name → `src/core/kernel/recipes/gear.ring.spec.js`; zero overlap at 12 angles, 64T/14T and 96T/14T → same file, "meshing proof" block; V1 swept the pinion → `TODO/done/core-043-internal-ring-gear-and-rack.md` Goal; no Library row → same spec, "no ui yet"
**To Add:** nothing

## [2026-10-16T10:14:00Z] — Two gears that mesh, by arithmetic

**Post:** WarpCad can now place two gears so their teeth interleave: centre distance, phase and a signed ratio. Boolean-intersecting the built bodies gives 0 mm³ overlap on 36T/12T, 30T/8T and a helical pair; wrong phase gives 14 to 48. Built with Claude Code, reviewed by me. #CAD #OpenSource

**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** centre distance, phase, signed ratio from params → `src/core/gear/mesh.spec.js`; 0 mm³ overlap on 36T/12T, 30T/8T at 14.5° and helical 20T/12T, wrong-phase controls 13.9, 47.6 and 17.4 mm³ → `src/core/kernel/recipes/gear.pair.spec.js` and `docs/decisions/gears.md` core-044 addendum
**To Add:** nothing

## [2026-10-16T12:05:00Z] — A bevel gear whose cone is computed, not eyeballed

**Post:** WarpCad can now build a straight bevel gear from tooth counts and shaft angle. The cone angle is computed: a 32T/32T pair at 90 degrees is exactly 45, a 1:2 pair 26.565. The V1 bevel tapered about 43. Built with Claude Code, reviewed by me. #CAD #OpenSource

**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** cone angle from tooth counts and shaft angle, miter 45°, 1:2 at 26.565° → `src/core/gear/bevel.spec.js`; V1 tapered about 43° → `TODO/done/core-045-straight-bevel-gear.md` Goal; full run 5546 unit, 3909 e2e passing → test run this session
**To Add:** nothing

## [2026-10-16T19:40:00Z] — Live MCP access with a timer instead of a pairing code

**Post:** WarpCad's live MCP link no longer uses a pairing code. You switch access on in the app for 15 minutes, an hour, this tab, or until you turn it off, and any MCP agent on your machine can edit the open project. Finishing it turned up a bug: a client that crashed stayed counted and blocked every later call. #CAD #OpenSource Built with Claude Code, reviewed by me.

**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** lease options and no code → `TODO/done/ai-023-pairing-code-works-for-any-mcp-agent.md`; crashed client stayed counted, fixed by a five-minute idle sweep → `mcp/liveHttp.js`, `mcp/liveHttp.spec.js`
**To Add:** screenshot of the Live MCP access sheet

## [2026-10-16T22:40:00Z] — Worm gears, built without a boolean

**Post:** WarpCad now builds worms and worm wheels: 1 to 4 starts, a wheel cut at the worm's lead angle, and a pair placed at the right centre distance and phase. I planned to sweep a thread and union it onto a core, but that union left open edges every time. So the worm is its cross-section twisted once per lead, one pass, no boolean. A 200 mm worm comes out watertight at about 200k vertices.

**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** union left 10/49/6/30 open edges, twisted section watertight, 198,612 vertices at 200 mm → `docs/decisions/gears.md` core-047 addendum; interference 0 mm^3 across 12 positions → `src/core/kernel/recipes/gear.wormPair.spec.js`
**To Add:** screenshot of a 2-start worm meshed with its wheel

## [2026-10-16T23:40:00Z] — The backlog runner prints its plan first, and gears move to the end

**Post:** My task runner for WarpCad now prints the order it will work in before it starts, and doesn't stop to ask. I read the list, interrupt if something looks wrong. The gear tasks moved to the very end of the queue so the rest of the backlog clears first.

**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** diff only
**To Add:** none

## [2026-10-17T00:09:20Z] — WARPCAD_LIVE_BRIDGE=0 turns off the dev live MCP bridge

**Post:** WarpCad's dev server now has a switch for its live MCP endpoint: WARPCAD_LIVE_BRIDGE=0 npm run dev leaves /mcp out entirely. I wanted to test Chrome's WebMCP tools with nothing else listening. On by default.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** off for 0/false/off/no → `mcp/liveBridge.spec.js`; bridge landed 2026-10-15 → git log (ai-012)
**To Add:** none

## [2026-10-17T00:09:20Z] — A fast test mode: Chrome desktop and Safari on iPad only

**Post:** Added a fast mode to WarpCad's tests: touch .test-fast and Playwright runs everything on just Chrome desktop and Safari on iPad instead of all nine engine/viewport combos. The file is gitignored.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** config resolves to guards + chromium-laptop + webkit-tablet with the marker → node check this session; 3x3 matrix → `playwright.config.js`
**To Add:** none

## [2026-10-17T00:18:33Z] — Test runs now say when the code already passed

**Post:** WarpCad's test runner now fingerprints the whole working tree with a sha256 when a full run goes green. Ask for another run on identical code and it shows the hash, then asks, or waits 60 seconds with no terminal, before re-running. #OpenSource Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** gate exits 1 on stale, waits then exits 1 with no TTY, stamp check unchanged → run by hand this session; sha256 → `scripts/todo-progress.mjs`
**To Add:** none

## [2026-10-17T01:40:00Z] — One Bolt / screw part with a Type dropdown

**Post:** WarpCad's bolts and screws are now one Library part. Pick a Type (socket cap, hex, pan, flat head, or a wood screw) and a Size list that only offers sizes that exist for it, then drag it in. Files saved with the old bolts open and build exactly as before.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** six types and their size lists → `src/core/kernel/tables/fastener-specs.js`; legacy bolts replay identically → `src/core/kernel/recipes/fasteners.legacy-oracle.json` oracle test
**To Add:** none

## [2026-10-17T02:30:00Z] — The Library remembers your last part

**Post:** WarpCad's Library now remembers what you last picked for each part. Drag a screw in, make it an M2.5 socket cap, 8 mm long, and the next screw you drag in is already that one. A small button on the row puts it back to the default.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the merge and validation rules → `src/core/libraryDefaults.js`; real-mouse drag, reload and Reset checks → `e2e/library-remember-params.e2e.js`
**To Add:** none

## [2026-10-17T02:36:00Z] — The tab that sat on top of the list

**Post:** On a phone, WarpCad's Library is a bottom sheet. Drop a part and the Inspector's little tab, named after what you just placed, appeared right across the sheet's rows, covering Active Cooling Fan and half of Raspberry Pi Screen. Both panels anchored to the bottom edge and only one knew the other might be open. The tab now docks on the bottom edge and the Library lifts above it. Built with Claude Code, reviewed by me.

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #UX #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** tab overlapped the sheet by 44 px before, 0 after, every row's centre hit-tested → `e2e/phone-sheet-stacking.e2e.js` (failed on chromium-phone before the change); drawn from the user's own phone report 2026-10-16 → `TODO/done/ui-070-phone-inspector-tab-covers-open-library-sheet.md`
**To Add:** the new `mobile-library-with-selection.png` screenshot, repo URL once public, docs site URL once it exists

## [2026-10-17T06:00:00Z] — One bolt, three more, still linked

**Post:** In WarpCad you can now finish one screw on a Raspberry Pi's first mounting hole, then repeat it on the other three as one History row, "Bolt 1 ×3". It is linked, not copied: change the first bolt's length and all three resize, change its Align and all three move. A later move of the first bolt moves only that bolt, because a row only sees what came before it. The Bill of Materials counts four. Built with Claude Code, reviewed by me.

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Length 10 to 14 mm took the repeat from 274.506 to 333.033 mm³, exactly three times one bolt (111.011), driven by hand in the app; the record, its refusals and the repair rows → `src/core/repeat.js`, `src/core/repeat.fold.spec.js`; the `repeat` tool against the real MCP server → `mcp/server.spec.js`
**To Add:** none (no UI yet, that is the next task)

## [2026-10-17T07:55:00Z] — Press Repeat, make one screw, get four

**Post:** WarpCad has a Repeat button now. Pick a Raspberry Pi's first mounting hole, press it, make one M2.5 screw the normal way (drag it in, turn it, align it, sink it 5 mm), and Apply puts the same screw on the other three holes. One Undo step, one History row, and it stays linked: lengthen the first screw and all four grow. Built with Claude Code, reviewed by me.

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** real-pointer flow on Chromium, Firefox and WebKit at phone, tablet and laptop size → `e2e/repeat-placement.e2e.js`; the record → `src/core/repeat.js`; the walkthrough and a recorded run → `docs/snap-align.md`
**To Add:** `docs/media/repeat-placement.gif` (the whole flow), repo URL once public, docs site URL once it exists

## [2026-10-17T10:35:00Z] — The Assistant folds up when an agent is driving

**Post:** When an MCP agent is connected to WarpCad, the Assistant panel used to keep a whole empty chat on screen. Now it folds to its header: the "MCP agent · connected" chip and Undo AI turn. On a phone that is 159 px instead of about 300, and the nav chrome drops down with it. Turn live access off and the chat is back. Built with Claude Code, reviewed by me. #CAD #OpenSource

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** panel 159 px on a 390x844 phone, 111 px at 820 wide, scale readout within 40 px of the sheet → `e2e/mcp-connected-assistant.e2e.js` (9 engine-viewport projects); the hidden chat keeps its state → `src/components/ai/ChatPanel.spec.js`
**To Add:** `docs/screenshots/mcp-connected.png`, repo URL once public, docs site URL once it exists

## [2026-10-17T11:20:00Z] — A reload should show the new version

**Post:** WarpCad is a PWA that caches its whole shell so Help works offline. The catch: after a deploy, a reload kept serving the old build until the new service worker had taken over, and an open tab was never told. Now a reload or two picks up the new version, a tab left open checks every 30 minutes, and a bottom banner says "A new version is available" with Reload, which asks first if you are mid-drag. Built with Claude Code, reviewed by me. #CAD #OpenSource

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two simulated deploys, banner, Reload, project intact, on Chromium, Firefox and WebKit at three sizes (36 of 36 passed) → `e2e/pwa-update.e2e.js`; generated worker has skipWaiting, clientsClaim, cleanupOutdatedCaches → `dist/sw.js` after `npm run build`
**To Add:** `docs/screenshots/pwa-update-toast.png`, real Pages delay once measured, repo URL once public, docs site URL once it exists


## [2026-10-17T11:50:00Z] — Docs pictures for the Assistant, and none of them used a real model

**Post:** Swept WarpCad's docs for gaps in pictures. Most were already filled by the tasks that built each feature. Added movies for the Assistant building a model wing, the Assistant turning a drawing into a library part, select-and-delete in sketch mode, and re-linking a broken history step. The AI ones replay a recorded turn: no model, no key, no network, and the panel says Scripted.

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** every picture comes from a Playwright spec and the media guard checks links and orphans → `e2e/docs/ai-chat.docs.js`, `e2e/docs-media.spec.js`; any call to the Anthropic API fails the spec → `e2e/docs/ai-chat.docs.js`
**To Add:** `docs/media/ai-wing-airfoil.gif`, repo URL once public, docs site URL once it exists


## [2026-10-17T12:10:00Z] — Flaky unit timeouts were seventeen slow specs, not one

**Post:** A unit test kept timing out in the full run and passing alone. I assumed one slow test; it was seventeen kernel and library specs whose slowest test takes 1-4 s on a quiet machine. The 5 s default has no headroom once the CPU is shared. Two full runs at once: 2-4 timeouts every time (6 of 6). After giving those specs a 30 s budget: 0 of 6.

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Testing #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** per-run timeout counts and per-spec timings → `TODO/done/testing-004-measure-spec-lens-volume-times-out-under-full-suite-load.md`; guard → `scripts/heavySpecTimeouts.spec.js`
**To Add:** none


## [2026-10-17T12:17:00Z] — Error reporting that is off until you give it a key

Hooked up Sentry to the browser build, with the rule that a build with no DSN sends nothing and allows nothing. Two surprises: Sentry 11 dropped `sendDefaultPii` for `dataCollection`, whose defaults are all on, so the old privacy flag would have been a silent no-op. And the CSP names the ingest host straight from the DSN at build time, one exact host, never `https:`.

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Sentry #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** one tested scrubber and the init options → `src/core/errorReporting.spec.js`; build and CSP host logic → `scripts/sentry-build.spec.js`, `e2e/csp.e2e.js`; decision and bundle cost → `docs/decisions/error-reporting.md`
**To Add:** none (not yet run against a real Sentry project)


## [2026-10-17T12:35:00Z] — Page views, and a list of what it will not send

**Post:** Added Google Analytics to WarpCad's hosted build, with the rules written first: a build with no Measurement ID has no script and allows no Google host, the URL hash never leaves the browser, and localhost, previews and test runs report nothing. It sends one page view with just the origin and path. I could not check any of it against a real property, so that part is on the owner's list.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #WebDev #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** loader and gates → `src/analytics/analytics.spec.js`; CSP additions → `scripts/analytics-build.spec.js`, `e2e/csp.e2e.js`; decision → `docs/decisions/analytics.md`
**To Add:** none (not yet run against a real GA property)


## [2026-10-17T15:55:00Z] — The 500 kB warning did not cost load time; unused boot code did

**Post:** Vite warned my entry chunk is 1.8 MB. I measured before splitting: 3 engines, cold vs repeat, throttled link. Vendor chunks changed nothing in Chromium/WebKit. Deferring 4 modules unused at boot saved ~330 ms (9%) cold. No real phone or HTTP/2 yet. #WebPerf Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #WebPerf #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** method, tables and the not-measured list → `bench/results/2026-10-17-perf-002.md`; bench → `bench/bundle-load.mjs`; follow-up → `TODO/perf-003-defer-code-unused-at-boot.md`
**To Add:** none (headless engines on one laptop; no real device or HTTP/2 yet)


## [2026-10-17T19:31:00Z] — The build now ships its own licence notices

**Post:** WarpCad's build now carries a THIRD-PARTY-NOTICES.txt: every production dependency with its version, licence and full text, generated from the lock file. A unit spec fails if one is missing. Linked from Help's footer. #OpenSource #WebDev Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #WebDev
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** generator, sorted output and per-package guard → `scripts/third-party-notices.spec.js` (8 tests, passing this session); file size and Help link → `dist/THIRD-PARTY-NOTICES.txt` 80,890 B and `e2e/help.e2e.js`, commit 5546188
**To Add:** none


## [2026-10-17T19:55:00Z] — A trademark notice that a test keeps honest

**Post:** WarpCad names real parts (Raspberry Pi, Adafruit, Pimoroni) and phones (iPhone, Pixel, Galaxy). LICENSING.md now says who owns each name and that nothing implies an endorsement. A unit spec fails if a brand name appears in src/ without being listed there. #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** guard and name list → `scripts/trademarkNotice.spec.js`; section → `LICENSING.md` "Trademarks and names", commit 1e94338
**To Add:** none


## [2026-10-17T20:10:00Z] — Where the ported code came from, in writing

**Post:** Some of WarpCad's fastener and Raspberry Pi tables started life in my own JSCAD v1 libraries. LICENSING.md now lists each ported file, the library it came from, and says I relicense it as AGPL-3.0-or-later. A unit spec fails if a file says "ported from jscad-" and isn't listed. #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** guard and file list → `scripts/portedCodeProvenance.spec.js` (15 tests, passing this session); section → `LICENSING.md` "Ported code and data", commit b54ee71
**To Add:** none


## [2026-10-17T20:12:00Z] — Stop CI from spending the LFS quota

**Post:** WarpCad's 74 docs GIFs (73 MB) live in Git LFS, and four CI jobs downloaded them on every push. Now only the Pages build gets them, from a cache. The test jobs run on pointer files, which I checked by running the suite on a pointer-only checkout. #OpenSource #GitHubActions Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #GitHubActions
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** guard → `scripts/workflowLfs.spec.js` (6 tests, passing this session); pointer-only run → 6142 unit tests and the guards project, see `TODO/done/build-012-cut-lfs-bandwidth-in-ci-and-pages.md`; cache action → `.github/actions/lfs-media/action.yml`
**To Add:** the byte counts from the first two runs on GitHub (cache miss, then hit); not measurable before the push


## [2026-10-17T20:22:00Z] — A CNAME file and a guard for app.warpcad.com

**Post:** WarpCad's repo now carries the CNAME file for app.warpcad.com, so every GitHub Pages deploy keeps the custom domain. A unit spec fails if the file goes missing or the built dist/ lacks it. The DNS record and Pages settings are still my job, so it is not live yet. #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** guard → `scripts/cname.spec.js` (3 tests, failing before the file, passing after); built `dist/CNAME` from a real `npm run build`; section → `docs/decisions/hosting.md` "Custom domain"
**To Add:** a screenshot of the live site once the DNS record and certificate are in place


## [2026-10-17T21:00:00Z] — Dropping a build plugin over its licence

**Post:** WarpCad's Sentry source-map upload used a build plugin that pulls in a package under the Functional Source License, which is source-available, not open source. For an AGPL project that did not fit, so the plugin is gone and the Pages workflow uploads maps with curl instead. I could not test the upload against a real Sentry project yet. #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** guards -> `scripts/sentry-upload.spec.js` (7 tests, failing before, passing after); lockfile -> 495 lines removed, none added; decision note -> `docs/decisions/error-reporting.md`
**To Add:** the log line from the first real upload run


## [2026-10-17T21:30:00Z] — The phone bug that was my test's aim

**Post:** A WarpCad test failed on every phone browser: the second Library drag placed nothing. It looked like a touch bug. It was the test. An earlier fix lifted the open Library sheet 44 px above the Inspector's tab, and the test still released the drag at a point that is now under the sheet. The app was right to ignore it. The helper now says what covers the drop point instead of just failing a body count.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Testing #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `e2e/save-load-ui.e2e.js` green on chromium, webkit and firefox phone projects (it failed on all three before); drop point y=369 against a sheet top of y=366 -> probed with `elementFromPoint`; driven by hand with real touch events at 390x844
**To Add:** none


## [2026-10-17T23:30:00Z] — One Raspberry Pi, four holes

**Post:** In WarpCad, drilling a plate with a Raspberry Pi's mounting hole used the Pi up, so four holes meant four Pis. Now the Pi stays after the Subtract and one board drills all four. Only the Pi's own hole parts do that: the Ethernet jack, a keep-out or a bolt's clearance still get used up. I also made Repeat refuse a cut plate, since it would copy the whole plate per hole.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #RaspberryPi
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `e2e/pi-hole-subtract.e2e.js` drills hole1-hole3 with one Pi on nine projects; it failed on the old code with body-count 1; the docs movie `rpi-mounting-holes.gif` regenerated to show a second hole
**To Add:** none


## [2026-10-17T23:59:00Z] — Repeat no longer stops at a step you didn't make

**Post:** In WarpCad, Repeat used to grey out Apply if the Assistant had touched the part you were copying. Now Apply stays on: the step is listed as not part of the repeat, with who made it, and the copies are built from your steps alone. The first part keeps the Assistant's change.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #RaspberryPi
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `e2e/repeat-placement.e2e.js` new case on nine projects (scripted Assistant lifts the bolt 3 mm; copies sit 3 mm below it); it failed on the old sheet at the reason line; hand-driven at 1440x900 and 390x844
**To Add:** none

## [2026-10-17T23:59:30Z] — Save to library refuses a repeat

**Post:** In WarpCad, a repeat like "Bolt 1 ×3" can no longer be saved to your parts library. The button greys out and says why: a repeat is a live link to its source, so save the source instead. Saving stays a one-shot final step. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** new unit specs failed before the fix; `e2e/user-library.e2e.js` new case 9/9 projects, session run; unit 6197 passed, session run
**To Add:** none

## [2026-10-18T00:30:00Z] — Filed a TODO after a browser agent failed to drive WarpCad

**Post:** A browser agent tried to add ten cubes to WarpCad and added none. It probed navigator.modelContext; WarpCad registers on document.modelContext, and only while the tab is visible. Filed the finding. The WebMCP specs only ever used a fake. Built with Claude Code, reviewed by me. #CAD #WebMCP
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebMCP
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** registers on document.modelContext, navigator fallback → src/ai/webmcp/toolShape.js:108-115; visibility gate → src/composables/useWebMcp.js:49; fake-only specs → TODO/ROADMAP.md ai-021 Runner Log; the agent's probe and the failed task → the report pasted this session
**To Add:** none

## [2026-10-18T03:00:00Z] — WebMCP: WarpCad's side checked on real Chrome, chip now says why

**Post:** Checked WarpCad's WebMCP on real Chrome: getTools() lists all 20 tools. Claude in Chrome never found them because it only probes navigator.modelContext; with that aliased it added ten cubes and one undo removed them. The app now sets the alias. The chip shows a tool count or why there are none. Built with Claude Code, reviewed by me. #CAD #WebMCP
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebMCP
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** alias made the agent succeed, undo removed ten cubes → screenshots pasted this session; 20 tools via getTools() → console screenshot pasted this session; agent probed navigator only → its reply pasted this session; chip label → src/ai/webmcp/status.js
**To Add:** chip screenshot (docs/screenshots/webmcp-chip.png)

## 2026-10-18 — Live MCP access button in the phone header

**Post:** On a phone, WarpCad's Live MCP access switch was only reachable from a panel that doesn't fit at 390 px. It now has its own button in the header. Fitting it meant Firefox's scrollWidth, which counts padding the others ignore. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebMCP
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Firefox overflow 397 vs 390 → e2e/ai-key.e2e.js run this session; panel row laptop-only → src/components/ai/ConnectButton.vue
**To Add:** docs/screenshots/file-menu-phone.png

## 2026-10-18 — A red e2e run traced to drop points, not the app

**Post:** 29 e2e failures after a full run. 21 were one cause: on a phone, once a body exists the Library sheet sits higher, and the specs dropped the second part right onto its handle. Moved the drops up, regenerated four stale Firefox/WebKit baselines. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Playwright
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 29 failed, 21 phone second-body → playwright report this session; sheet handle y≈367, drop y≈369 → debug spec output this session; four baselines regenerated → git diff
**To Add:** none

## 2026-10-19 — Docs for the phone header's Live MCP button

**Post:** The phone header has a ⇄ button that opens the live MCP access sheet, but no doc said so. The docs now give the phone route (tap ⇄, pick a lease, enable) and say it's absent on a hosted copy. The header still is generated by a Playwright spec, not captured by hand. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Playwright
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** button added in ui-075 → git log 511cf15; still generated by spec → e2e/docs/ai-live-mcp-header.docs.js in diff; guards 4/4 passed → test run this session
**To Add:** the generated still, docs/screenshots/ai-live-mcp-header.png

## 2026-10-19 — Closing the phone Live MCP button after a hand-drive

**Post:** Closed out the phone header's Live MCP button today. Full suite green on Chromium, Firefox and WebKit, then I drove it by hand at 390 and 1440 px with a real mouse and an MCP client stand-in: off refuses writes, on lets an agent add a cube and sphere, the header dot changes state. Not yet tried on a real iPhone. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** full e2e 4152 passed / 0 failed / 1136 skipped, 6262 unit → test runs this session; hand-drive results → drive script output this session; iPhone untested → TODO/VERIFY.md row
**To Add:** none

## 2026-10-20 — Merge ties now go to the person's step

**Post:** When a person's move and an AI fillet land on the same clock tick, which one got flagged as the conflict used to depend on random replica ids. Now the step a person made wins the tie; the rest still fall back to replica order. The rank lives in the position key, so every copy agrees. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** replica ids decided ties → agent probe, reported this session, and TODO/data-014 Problem; rank in the key → positionKey.js `insertTag` in diff
**To Add:** none

## 2026-10-20 — CI off for push; a pre-push hook checks the tests ran

**Post:** Pushing to main no longer starts a GitHub Actions run, because hosted minutes cost money. A pre-push hook now refuses the push unless the unit suite and the full e2e matrix were recorded against the exact commit going out. Failures don't block it, but each has to be named in a commit trailer. Built with Claude Code, reviewed by me. #OpenSource #DevTools
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #DevTools
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** hook, trailer rule, ci.yml triggers → diff; 6312 unit passed, typecheck and guards clean → test runs this session
**To Add:** none

## 2026-10-21 — e2e now runs against the production build

**Post:** WarpCad's browser tests now run against the built app, not the dev server. Doing that surfaced 20 specs importing source files by URL, 12 helpers the production CSP blocks, and a service-worker banner that resized canvases mid-snapshot. 57-spec subset: 23.9s to 9.6s. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 20 specs / 12 helpers → diff (grep counts this session); banner resized canvas (53 px height difference) → debug output this session; 23.9s → 9.6s on 57 tests, chromium-laptop → two timed runs this session
**To Add:** none

## 2026-10-20T21:59:09-0500 — fingerprint covers src/ only

**Post:** Our pre-push gate decides whether tests "already passed" by hashing the code. That hash covered lockfiles and specs, so touching a doc made green results look stale. It now hashes src/ only. Built with Claude Code, reviewed by me. #OpenSource #CAD
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** hash scope before/after, spec assertions → diff; typecheck and 6314 unit tests green, stamp match 24af4d68… for src/ → test runs and stamp gate this session; pre-push gate exists → git log 54aa578
**To Add:** none

## 2026-10-21T08:24:54-0500 — native mobile shell research, and the App Store licence gap

**Post:** Wrote up how WarpCad could ship as an iOS/Android app. Capacitor 8 wins; the tool surface stays in the page. The finding I didn't expect: AGPL plus DCO sign-offs isn't enough for the App Store, since I can only relicense code I own. So a CLA task is filed before any outside PR lands. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #AGPL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Capacitor 8 recommended, status proposed → docs/decisions/native-mobile-shell.md; DCO grants no relicensing right, one author in git history → TODO/build-016 text and git shortlog (466 commits, John Cole), 2026-10-21
**To Add:** none

## 2026-10-21T09:20:44-0500 — Capacitor vs Tauri 2 for the iOS app

**Post:** Reopened the mobile-shell decision with only two contenders: Capacitor and Tauri 2. Tauri has the better security story (two published audits, default-deny capabilities). Capacitor still wins for iOS: ~1 MB native vs 4.5-7.8 MB, official share plugin, fewer open iOS bugs. Built with Claude Code, reviewed by me. #OpenSource #CAD
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two audits, default-deny capabilities, ~1 MB vs 4.5-7.8 MB, share plugin, 10 vs 46 open iOS issues → docs/decisions/native-mobile-shell.md Question 7 (figures measured/fetched 2026-10-21 per the record, not re-run at commit time)
**To Add:** none

## 2026-10-21T19:30:00-0500 — Library icon rail and compact viewport chrome (ui-084)

**Post:** At tablet width, WarpCad's Library was still a 200 px column of labelled rows while the toolbar beside it had gone to icons. Now it's a 72 px icon rail: drag to place, tap for sizes. The nav pad and triad shrink too. #CAD #WebGL Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 200 px labelled column at tablet before, 72 px rail after → TODO/done/ui-084 text and src/views/AppView.vue diff; toolbar had gone to icons → commit fe01ae5 (ui-079 stages 1-3)
**To Add:** docs/screenshots/library-icon-rail.png, viewport-chrome-compact.png

## 2026-10-21T20:00:00-0500 — Release CI no longer runs Playwright guards

**Post:** Release workflow kept dying on an "e2e" step that CI never needed. It was the Playwright guards project, reading LFS pointer files instead of GIFs. Removed it; the guards stay in the local pre-push hook. Built with Claude Code, reviewed by me. #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** release calls ci.yml → release.yml; lfs: false, pointer files → ci.yml comment; four stale-movie errors → pasted CI log; diff only otherwise
**To Add:** none

## 2026-10-23T17:55:00-0500 — Operations toolbar folds into group launchers at ~720 px

**Post:** At about 720 px wide the Operations toolbar had no room for a button per operation. It now folds into Combine, Arrange and Shape launchers with a count badge on each, and the badge tells you how many of its operations can run before you open it. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** launchers, badge and groups → diff (src/core/operationGroups.js, OperationsToolbar.vue); 720 px → TODO/done/ui-082 text; badge 4 with two bodies selected → hand-driven run this session, WebKit and Chromium
**To Add:** docs/screenshots/operations-groups.png

## 2026-10-25T15:26:34-05:00 — Roadmap split into open and done; iOS app and home page planned

**Post:** WarpCad's roadmap file had grown to 1,477 lines, most of it finished work. It now holds open work only (411 lines); the done milestones moved to their own file. Also planned: the iOS app on Tauri 2 (10 tasks) and a warpcad.com home page. Built with Claude Code, reviewed by me. #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 1,477 → 411 lines → `git show HEAD:TODO/ROADMAP.md | wc -l` and `wc -l TODO/ROADMAP.md` this session; Tauri 2 → docs/decisions/native-mobile-shell.md owner decision 2026-10-24; 10 M19 tasks, 5 M20 → `grep milestone:` over TODO/ this session
**To Add:** none

## 2026-10-26T02:17:08-05:00 — Align popover: seven positions per axis

**Post:** WarpCad's Align popover made you pick a mode from a dropdown, then decode a button. Now each axis has one row of seven icon buttons, outside − to outside +, with the words in a shared header. Tap one and the body lands there. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** one row of seven icon buttons per axis, shared header → diff (AlignPopover.vue, AlignGrid.vue, AlignPositionIcon.vue); previous dropdown plus two grids → git show 39a5a2d (ui-060, 2026-10-15) and the removed code in this diff
**To Add:** docs/screenshots/align-positions.png

## 2026-10-26T22:00:00-05:00 — Align icons: in vs half now readable

**Post:** The Align popover's "in" and "half" icons were about a pixel apart, so you had to hover to tell them apart. The block is now a quarter of the target's width and a dashed line marks the target's centre. Same button size. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** block 6 to 4 wide of a 16-wide target, dashed centre line at x=12 → diff (AlignPositionIcon.vue); "a pixel apart" → TODO/ui-088 Problem text; same button size → diff touches no sizing
**To Add:** docs/screenshots/align-positions.png

## 2026-10-26T17:24:09-05:00 — Panels ease between layouts as a window narrows

**Post:** As a WarpCad window narrows, the Library and the Operations toolbar shrink one step at a time, and each step now eases over 180 ms. Compact content goes in before a column narrows and wide content waits until it has widened, so labels never squash. Reduced motion turns it off. #CAD #Vue Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Vue
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 180 ms track transition, 220 ms flag → diff (AppView.vue, panelLayout.js PANEL_ANIMATING_MS); compact-first / wide-after ordering → diff (contentTierFor + spec); reduced motion instant → diff (prefersReducedMotion, CSS media query) and e2e/panel-tiers.e2e.js
**To Add:** docs/media/window-shrink.gif

## 2026-10-26T23:30:00-05:00 — Operation panels can be moved

**Post:** WarpCad's Align panel opened right on top of the two solids you were aligning, so you couldn't see which way a move went. It now has a grip: drag it, nudge it with the arrow keys, double-click to put it back. Works on the other operation panels too. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** grip drag, arrow-key nudge, double-click reset, other operation panels → diff (PopoverGrip.vue, usePopoverDrag.js, OperationsToolbar.vue); panel covered the solids → TODO/done/ui-087 Problem text
**To Add:** docs/screenshots/align-popover-moved.png

## 2026-10-26T19:31:00-05:00 — Release version no longer breaks the header snapshots

**Post:** Bumped WarpCad to 1.0.0 and the header snapshots broke: the version label got wider and nudged the hint text beside it. A mask can't fix that, because the mask moves with the label. The tests now pin the label to a fixed string before the screenshot. #CAD #Playwright Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Playwright
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** package.json at 1.0.0 → git log cf6c2d8 (2026-10-21); label wider, hint shifted → diff of the failing run's actual vs expected PNG this session; mask moves with the element → Playwright mask paints the element's own box (this session's failing run); fix → diff (app-header-version.e2e.js, docs/support.js)
**To Add:** none

## 2026-10-27T07:55:18-05:00 — Split with loose dowels, printed or bought

**Post:** WarpCad's Split sheet can now join pieces with a loose dowel: a socket in both cut faces and a separate pin that prints lying down, so its layers run along it. Or buy it: steel pin or 1.75 mm filament. #CAD #3DPrinting Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** socket in both faces, separate pin → diff (joint.dowel.js header); prints lying down on a flat → diff (docs/print-prep.md "Orientation", printPrep.js); steel or 1.75 mm filament → diff (DOWEL_STOCKS, docs/print-prep.md)
**To Add:** docs/screenshots/split-joint-picker.png

## 2026-10-27T13:50:00Z — Butterfly keys for split pieces

**Post:** Split a long part in WarpCad and lock the halves with butterfly keys: bowtie inlays across the seam that you print flat and press in from the top. No glue needed to stop the pieces pulling apart. Place them automatically or tap the cut face. #CAD #3DPrinting Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** bowtie inlays across the seam, pressed in from the top → diff (joint.butterfly.js, docs/print-prep.md "Try it: butterfly keys across the wing", docs/screenshots/split-butterfly-keys.png); printed flat → diff (printPrep.js bed normal) and e2e minZ ≈ 0 check; auto or tap placement → diff (splitSheet.js, CutPlaneOverlay path) and e2e `a hand-placed Butterfly snaps…` passing this session
**To Add:** docs/screenshots/split-butterfly-keys.png

## 2026-10-27T14:55:00Z — Tenons and magnets for split pieces

**Post:** Two more ways to join a split part in WarpCad. Tenons: a flat stadium-shaped key in a slot in both pieces, so one key stops sliding and twisting. Magnets: pockets in both faces so a model comes apart on purpose, with the buy list and polarity rule in assembly.txt. #CAD #3DPrinting Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** flat stadium key in a slot in each piece, stops sliding and twisting → diff (joint.tenon.js, docs/print-prep.md); magnet pockets in both faces, comes apart on purpose → diff (joint.magnet.js, docs/print-prep.md); buy list and polarity rule → driven this session, magnets assembly.txt read (4 × magnets 6 × 3 mm, mark-out / mark-in)
**To Add:** docs/screenshots/split-joint-picker.png

## 2026-10-27T17:10:00Z — Seam joints for split pieces: dovetail, puzzle tabs, half lap, finger

**Post:** WarpCad's Split now has joints cut into the seam itself: sliding dovetail, puzzle tabs, half lap and finger joint. Nothing extra to print. The pieces list shows each piece's real length, since a lap or finger makes one longer than the cut. #CAD #3DPrinting Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** four seam joints, nothing extra printed → diff (joint.profiles.js, docs/print-prep.md); pieces list shows real length → driven this session (finger: piece A 150 to 174 mm; dovetail 156 mm; half lap on a 200 x 60 x 8 mm panel 100 to 116 mm)
**To Add:** screenshot of the Split sheet with Half lap chosen

## 2026-10-27T18:20:00Z — Share links: a whole WarpCad project inside a URL fragment

**Post:** Groundwork for sending a WarpCad project as a link: the whole project, deflated and base64url-encoded, lives in the URL fragment, so no server ever sees it. The biggest example project comes to 2,303 characters. The Share button is next. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** project in the fragment, deflated + base64url → diff (shareLink.js); no server sees it → diff (docs/decisions/share-link.md; a fragment is not sent in HTTP requests); 2,303 characters for the biggest example → measure script run this session on examples/dovetail-phone-holder.ndjson (7,203 bytes raw); Share button is next → TODO/FIND-io-016 Stage 2 still open
**To Add:** nothing until the Share sheet exists

## 2026-10-27T19:15:00Z — Share a project by link: Share button, Shared view, one-button copy to edit

**Post:** WarpCad can now send a project as a link. Tap Share, send it, and the other person sees the model on their phone and turns it with a finger. No install, no account. The project rides in the URL fragment, so no server sees it. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Share, then send → diff (ShareSheet.vue, docs/sharing.md); recipient sees the model and turns it by touch → hand-driven this session (CDP touch orbit at 390x844 and 820x1180, Chromium; WebKit used a mouse fallback); no install, no account → diff (static app, docs/sharing.md); fragment so no server sees it → docs/decisions/share-link.md; Not driven: a real iPhone receiving the link in Messages (TODO/VERIFY.md row 7)
**To Add:** docs/screenshots/share-sheet.png and shared-view.png

## 2026-10-27T20:00:00Z — Bundle treemap in the build, and a Workbox limit the main bundle outgrew

**Post:** WarpCad's main bundle hit 2.14 MB and tripped Workbox's 2 MiB precache limit, so the build failed. The limit is raised, and every build now writes a treemap. It showed about 380 kB of geometry code sitting in a bundle that shouldn't need it. #WebDev #Vite Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #WebDev #Vite
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 2.14 MB main bundle, Workbox 2 MiB limit, build failed, ~380 kB of kernel code → TODO/FIND-perf-004 and the perf-003 note (measured 2026-10-27 from the source map); limit raised, treemap on every build → diff (vite.config.js)
**To Add:** screenshot of stats.html

## 2026-10-28T12:49:12Z — Gist storage: measured GitHub first, then built the link, README and client

**Post:** Before building gist sharing for WarpCad I tried it for real. A fine-grained token with only the Gists permission can create, update and delete gists, and gets a 403 on repositories. Files over about 1 MB come back truncated. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** fine-grained Gists-only token creates, updates and deletes gists → real calls this session (201/200/204), docs/decisions/gist-storage.md; 403 on repositories → same run (POST /user/repos); files over about 1 MB truncated → a 2 MB file came back truncated: true with about 0.92 MB inline, docs/decisions/gist-storage.md
**To Add:** nothing until the Share sheet has the gist group (Stage 2)

## 2026-10-28T14:30:00Z — Gist sharing: publish, update, open and stop from a short link

**Post:** WarpCad can now publish a project as a GitHub gist and share one short link. The recipient gets a read-only view with no account, and updating keeps the link. Tested against a fake GitHub API so far. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** publish, share one link, read-only view with no account, update keeps the link → diff (ShareGistGroup.vue, gistBackend.js, docs/sharing.md); hand-driven this session at 390x844 against the fake gist API (TODO/ACCEPTANCE.md scenario 30); Gists-only token → real calls this session, docs/decisions/gist-storage.md; tested against a fake API only → no real gist was published, TODO/VERIFY.md row 2
**To Add:** docs/screenshots/share-gist.png

## 2026-10-28T17:45:00Z — Agents save the request that made a part

**Post:** An agent built a fan duct in WarpCad and the project file kept the three bodies but not the request. Now an agent records your words first, and the Inspector shows them under the part. Capped at 4,000 characters, shown as plain text. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** project kept bodies but not the request → TODO/done/ai-031 Goal; Inspector Prompt row → src/components/inspector/PromptRow.vue, screenshot docs/screenshots/agent-prompt-row.png; 4,000-character cap, plain text → src/core/prompt.js (PROMPT_LIMITS.maxTextLength), PromptRow.vue (no v-html)
**To Add:** docs/screenshots/agent-prompt-row.png

## 2026-10-28T19:00:00Z — Releases stop re-running the test suite on GitHub

**Post:** WarpCad's release workflow no longer re-runs the whole test suite on GitHub's paid runners. Tests run on my machine, and a pre-push hook refuses a push of main without a stored full run. Release goes straight to bump, tag, Pages. #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** release no longer calls ci.yml → diff (.github/workflows/release.yml); pre-push refuses a push without stored full runs → CLAUDE.md Conventions, .githooks/pre-push as described there; guard spec updated → diff (scripts/release-workflow.spec.js)
**To Add:** nothing

## 2026-10-29T13:40:00Z — Update gist merges the other device's changes instead of refusing

**Post:** WarpCad's Update gist used to refuse if you'd edited on another device. Now it merges that device's steps into the open project first, then publishes the result. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** second tap used to refuse with changed-remotely → diff (useGistPublish.js, removed branch; TODO/done/io-019 Goal); now merges then publishes → diff (mergeRemote, update()) and e2e/gist-share case 11 passing this session (all 9 projects, 1666 passed, 0 failed across 24 specs)
**To Add:** nothing

## 2026-10-29T16:12:50Z — Retry opening the Share sheet in the io-019 two-device e2e spec

**Post:** A flaky e2e spec in WarpCad: the Share button press right after a panel closed sometimes opened nothing under load. The helper now retries the whole open step instead of asserting once. Built with Claude Code, reviewed by me. #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** failed once in a 7-worker full run, passed alone on 9 projects, 81 passed after fix → test output this session; cause is an inference → not observed
**To Add:** nothing

## 2026-11-02T13:29:13Z — Triage the VERIFY.md open rows (testing-005)

**Post:** WarpCad's manual-check queue had 437 open rows. A triage pass moved 10 into the standing acceptance scenarios, closed 6 with evidence, and filed one task to automate the WebGL depth and translucency checks. About 416 stay open: they need a real device or a person's eye. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 437 → 421 Open, 10 moved, 6 closed, 5 pointed at FIND-testing-015 → TODO/done/testing-005 "What shipped" and ROADMAP-DONE row
**To Add:** nothing

## 2026-11-02T18:56:13Z — File five owner requests as tasks and park STEP import

**Post:** WarpCad's backlog took five new tasks today: a prompting guide for browser agents, a raisable AI step limit, 3MF import with selectable sub-parts, group merging, and hidden-by-default parts. STEP import is parked behind a licence question. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** five tasks filed 2026-11-02 → TODO/ROADMAP.md rows 16b-16f; STEP parked, readers LGPL → TODO/DEFER-io-025 Goal
**To Add:** nothing

## 2026-11-02T20:06:01Z — Group merges the parts of groups, with an optional prefix

**Post:** WarpCad: grouping two groups used to flatten each into one opaque part. Now their parts merge into one flat group, hidden parts and colours included, with an optional name prefix. Cut with a hidden clearance and the board stays, ready for the next cut.

Built with Claude Code, reviewed by me.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource #3DPrinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:**
- "flatten each into one opaque part" → TODO/done/core-076 Problem, reproduced on the owner's file; `group.assemble` test in registry.spec.js
- "hidden parts and colours included" → groupMerge.spec.js; driven on the real file, 66/66 Chromium, 22/22 WebKit, 22/22 Firefox
- "the board stays" → booleanConsumes.spec.js; two cuts driven on the real file
- "still one click" → e2e/group-combine.e2e.js unedited and green; e2e/group-merge.e2e.js first test
- "21 parts, 50.8 x 22.86 x 11.84 mm, no part moved" → scenario 32 drive, 2026-11-02
**To Add:** docs/media/group-merge.gif

## 2026-11-02T21:44:55Z — Group keeps a recoloured body's colour (core-077)

**Post:** WarpCad fix: colour a cube red, group it with a second cube, and the red now stays. A plain Group used to drop the colour with no warning. 7,784 unit tests and the full e2e matrix pass. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** colour lost on plain Group → TODO/FIND-core-077 Problem (measured at 3ecbaf8); fix → diff of src/core/groupMerge.js; 7,784 unit tests passed → unit run this session; 4715 e2e passed, 0 failed → full e2e run this session; red survives Group, deselect, reload → manual drive this session
**To Add:** screenshot of the red cube kept red after Group

## 2026-11-02T23:21:04Z — Per-project AI step limit for WarpCad's assistant

**Post:** WarpCad's AI assistant used to stop at 200 operations per turn. The cap is now a project setting: 1,000 by default, adjustable from the Assistant panel up to 5,000. A project file can't raise it on its own; the person approves it in their browser. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** default 1,000 and range 50–5,000 → TODO/done/ai-033-project-ai-step-limit.md; project-file raise needs browser approval → same file, Proposed fix step 4; committed 0f99845
**To Add:** screenshot of the sheet (docs/screenshots/ai-step-limit.png)

## 2026-11-03T18:50:00Z — Assistant button no longer shows the key sheet over a saved key (ai-034)

**Post:** WarpCad fix: click Assistant in the first moments after the app opens and you could get asked for an API key you'd already saved, and the sheet stayed. The click now waits for the stored key to load, then opens the right view. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** early click opened the key sheet and left it → TODO/done/ai-034 Problem; 3 of 6 default-worker runs failed before → same file's table; 10 consecutive runs with no assistant-panel failure → e2e runs this session (chromium-laptop, E2E_DEV=1)
**To Add:** none

## 2026-11-03T19:37:42Z — Agent prompting guide for WarpCad

**Post:** WarpCad now has a public guide for prompting a browser agent to design a part. It lists every WebMCP tool with its schema, the coordinate conventions, and a worked box-and-lid example. The tool list and example results are generated from the code, so they can't drift. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Guide](https://app.warpcad.com/help/agent-prompting.html)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** tool list matches the registry → scripts/agent-docs.spec.js and `npm run docs:agent -- --check` (this session); example runs → scripts/agent-example.spec.js (31 targeted unit tests passed, this session); commit c4186eb.
**To Add:** none; the guide URL is live only after deploy (TODO/VERIFY.md row 1).

## 2026-11-04T12:50:45Z — Decision records for editable AI requests

**Post:** WarpCad's decision records now cover editable AI requests. The newest stamped edit wins, a removal stays as a stamped tombstone, and Undo writes a newer stamp, so merging an older copy can't bring old wording back. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** newest stamp wins, stamped tombstone, Undo writes newer stamps, older copy cannot restore → diff of docs/decisions/document-sync.md.
**To Add:** none

## 2026-11-04T12:50:45Z — Calculated variables specced as TODO/core-078

**Post:** Specced, not built yet: WarpCad formula variables, like a.b.width - (c.d.width / 2). A tally of 20 JSCAD project files set the scope: bounds faces, four operators, a few helpers. Hand-written parser, no eval, no new dependency. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 20 project files, the vocabulary, no eval, no new dependency → TODO/FIND-core-078-calculated-variables.md; not built → the same file, status: open.
**To Add:** none

## 2026-11-04T13:52:04Z — Question routing and /commit yolo mode

**Post:** WarpCad's process prompts now send every question through a structured prompt, so it reaches the owner's phone instead of sitting in a chat log. The /commit helper also got a yolo mode: it answers its own stop points with fixed defaults, runs the tests, and commits only on green. It never pushes on its own. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 8 Markdown files, 170 insertions and 22 deletions → git diff --stat (this session); every question goes through AskUserQuestion, sent to the phone → CLAUDE.md "Asking the user" section; yolo never pushes → .claude/commands/commit.md Step 10; green run this session → typecheck exit 0, unit 8036 passed, e2e 5064 passed and 0 failed.
**To Add:** none

## 2026-11-04T15:55:35Z — 3MF import as selectable parts (io-024)

**Post:** WarpCad can now import a 3MF file as one part with selectable sub-parts. An Adafruit Feather converted from STEP comes in as 29 parts instead of one fused shell, so a cube can be aligned to a single component. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 29 parts from a 3MF of the Feather's STEP → TODO/done/io-024-import-3mf-assembly-as-named-parts.md (Testing and acceptance 31); align to one part → acceptance scenario 31, PASS at laptop and phone viewports (implementation agent's drive, 2026-11-04); unit 357 files / 8125 tests passed → full stage this session.
**To Add:** none

## 2026-11-04T19:06:47Z — Hand test runs now count for the commit check

**Post:** A green test run you start by hand now counts for the commit check. Before, the agent re-ran the full 20-minute suite even when you had just passed it. The stored results decide now, whoever ran them. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #DevTools
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** re-ran the 20-minute suite before commit → the user's report in this session; hand runs count now → `stamp check` exit 0 this session, reading `.todo-progress/_runs.json` (unit passed in full, 8131 tests; e2e passed in full, stored 2026-11-04T15:54Z); typecheck exit 0 this session.
**To Add:** none

## 2026-11-05T17:53Z — warpcad.com home page is live

**Post:** warpcad.com now has a home page for WarpCad, with links into the app's help pages. The app stays at app.warpcad.com. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://warpcad.com/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** warpcad.com serves the home page (title and Open WarpCad button) → curl this session; app.warpcad.com returns 200 → curl this session; help links from the home page → TODO/done/docs-027 spec, not re-checked on the live page.
**To Add:** none

## 2026-11-05T20:45Z — Name the parts of a group or an imported 3MF

**Post:** A 3MF with no names used to arrive in WarpCad as Part 1, Part 2… and stay that way. Now you tap a part, tap its name in the Inspector and type. It keeps its colour, its place in the list and the selection, and one Undo puts it back. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** unnamed 3MF parts arrive as Part 1, Part 2 → TODO/done/ui-094 and docs/user-library.md; nothing could rename them before → TODO/done/ui-094 ("Nothing in the app can change them afterwards"); keeps colour, list position, selection, one Undo → src/core/documentRenamePart.spec.js, src/stores/documentRenamePart.spec.js, e2e/rename-part-of-group.e2e.js (18/18 across 9 projects), all run this session.
**To Add:** docs/screenshots/inspector-rename-part.png

## 2026-11-05T20:47Z — warpcad.com home page is live

**Post:** warpcad.com is live. The home page links to the app at app.warpcad.com and to the help pages. HTTPS is on. #CAD #WebGL #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://warpcad.com/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** warpcad.com live → TODO/VERIFY.md rows 4-7, 2026-11-05 checks; HTTPS enforced → VERIFY row 5 (Pages API https_enforced: true); home page links to the app and the help pages → VERIFY row 9 (Open WarpCad link to app.warpcad.com) and row 10 (33 help pages linked, 2026-11-05 check).
**To Add:** none

## 2026-11-06T01:10Z — A saved part that can't be loaded can now be deleted

**Post:** A saved WarpCad part that can't be loaded used to vanish from My parts, leaving only a warning and no way to delete it. Now it shows as a ⚠ row with the reason and a Delete. You also can't delete a part that another saved part uses. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** broken part had no row and no Delete → TODO/done/ui-095 Problem 1-2; ⚠ row with reason and Delete → src/components/layout/LibraryRow.vue diff, e2e/user-library.e2e.js (passed in this session's full e2e run); deleting a nested part refused → src/stores/library.js confirmDelete diff, library.spec.js, driven this session (scenario 18 library half).
**To Add:** docs/screenshots/user-library-broken-part.png

## 2026-11-06T15:53Z — The live MCP bridge now runs from the preview server

**Post:** WarpCad's live MCP bridge now runs from npm run preview, not only the dev server. Build with VITE_LIVE_BRIDGE=1 and a local MCP agent can edit the project open in your tab. Default builds carry no bridge. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** preview endpoint on 127.0.0.1:4173 → vite.config.js diff (staged); VITE_LIVE_BRIDGE=1 build only, default build carries no bridge → docs/mcp.md diff (staged); full e2e and unit green on the tree → stored run 2026-11-06T15:53Z (scripts/todo-progress stamp check)
**To Add:** none

## 2026-11-06T16:19Z — Two bugs from real use are filed as open findings

**Post:** Two bugs from real use are now open findings in WarpCad: a second tick on a part's check quietly aligns to the whole body, and an overlapping cutter may be the one selected instead of the one under the pointer. No fixes yet. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two findings filed → TODO/FIND-ui-097-align-target-part-dropped-to-whole-body.md and TODO/FIND-ui-098-colour-set-on-selected-cutter-shows-on-the-other-one.md (new in this commit); second tick aligns to whole body → FIND-ui-097 reproduction table, built app at 934656a, Chromium 1440x900; overlapping cutter may be selected → FIND-ui-098, explicitly unconfirmed hypothesis; no fixes → both files' Status: open and "Do not fix yet".
**To Add:** none

## 2026-11-06T16:25Z — WarpCad's rules file gets shorter, not looser

**Post:** WarpCad's CLAUDE.md, the rules file its AI workflows read, drops from 620 to 351 lines. The history of two shelved attempts moves behind a pointer, and the stack table links to decision records instead of pinned versions. Every rule is kept, reworded shorter. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 620 → 351 lines → `git show HEAD:CLAUDE.md | wc -l` and `wc -l CLAUDE.md`, this session; history replaced by pointer and stack versions removed → CLAUDE.md diff (staged); rule headings kept for cited references → grep of .claude/ and TODO/ for CLAUDE.md section names, this session.
**To Add:** none


## 2026-11-06T20:13:44Z — A part's colour now survives Hidden by default

**Post:** A cutter you colour, then mark Hidden by default, keeps its colour when you show hidden parts. It had quietly reverted to its recipe blue. Now a regression test checks the pixels on all nine engine and viewport combinations.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** test passes 9/9 with the fix and fails 0/9 with the old rule → e2e run this session (part-default-hidden, --grep ui-099); fix is commit e0309ea → git log.
**To Add:** none


## 2026-11-07T21:23:07Z — WarpCad gets groundwork for a native shell

**Post:** WarpCad is getting a native shell. This commit lays the groundwork: a build mode for it, a check for whether the page runs inside it, and no service worker or analytics in that bundle. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/)
**Hashtags:** #CAD #Tauri #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** native mode, shell probe, service-worker skip, analytics skip → vite.config.js, src/native/shell.js, src/pwa.js diff (staged); unit suite 8615 passed, 0 failed → stamp results, this session; e2e 5281 passed, 0 failed → stamp results, this session.
**To Add:** none

## 2026-11-08T03:46:54Z — A Cube inside a group takes a corner radius

**Post:** WarpCad: a Cube inside a group can now take a corner radius and a rounded axis, the same as a standalone Cube. Its name, colour and hidden flag survive the edit. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** rounded radius and axis on a grouped Cube → unit inspector.spec.js and paramEdit.spec.js, full run this session (8621 passed, 0 failed); group-case e2e → full e2e run this session (5290 passed, 0 failed).
**To Add:** none

## 2026-11-08T21:42:22Z — Save to library: My parts only, fixed parts

**Post:** WarpCad: saving a group to My parts no longer trips over the project's own copy of a part. Names clash only with My parts, parts nested inside come along, and a saved part is fixed: to get another size, change it and save it under a new name. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** name check against My parts only, nested parts carried, Adjustable sizes removed → diff (src/stores/library.js, src/core/userPart.js, SaveToLibrarySheet.vue); owner's group saved under a new name with 2 nested parts carried → hand drive this session; unit 8670 passed, e2e stored full green → stamp check this session.
**To Add:** docs/screenshots/user-library-save-sheet.png

## 2026-11-08T21:56:40Z — Native shell groundwork: Help names the platform and shell version

**Post:** WarpCad's native shell is in progress. Inside the native app, Help's version line now names the platform and the shell's version. The web version line is unchanged. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Help line reads `WarpCad <version> (<commit>) · <platform> app <shell version>` inside a shell and `WarpCad build <commit>` on the web → src/native/shell.spec.js and src/stores/appUpdate.spec.js (diff in this commit); unit suite passed in full on this code 2026-11-08T21:37:18Z → stored run, `stamp check` this session; e2e suite passed in full 2026-11-08T21:41:58Z → stored run, `stamp check` this session.
**To Add:** screenshot of the Help version line inside the native shell, once a shell build runs on a device or simulator.

## 2026-11-09T01:17:01Z — History edit form matches the Inspector for a rounded Cube

**Post:** The History edit form now shows a rounded Cube's corner radius and rounded axis under the Inspector's own labels, with the default axis visible even when the record doesn't store it. The fields also got bigger tap targets on phones. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** labels and default-axis field → unit spec in useTimelineCommands.spec.js (25/25); rounded-cube e2e History case 45/45 on the full 3x3 matrix; tap size 34/23px → 44px measured by that e2e, this session
**To Add:** none


## 2026-11-10T17:57:00Z — Import model… now brings an STL or 3MF into your project

**Post:** WarpCad's File menu has Import model… now. Pick an STL or 3MF, a see-through ghost waits on the grid, and a click (or a drag and lift on touch) puts it in your project, selected. It no longer lands in your parts library. Undo takes it back in one step. #CAD #OpenSource
Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** File → Import model…, ghost placement, never saved to My parts, one Undo → diff (FileMenu.vue, placement.js, document.js importUserPart) and e2e/import-model.e2e.js passing on all nine projects this session
**To Add:** docs/media/import-model-place.gif


## 2026-11-11T00:24:03Z — Architecture audit files 25 roadmap rows, no code changed

**Post:** WarpCad ran an architecture audit over the web app and its native shell. It filed 25 roadmap rows: theme tokens, shared overlays, and a few security and build checks. No source code changed. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 25 rows (11c–11h, 22zb–22zt) → git diff of TODO/ROADMAP.md, this commit; audit writes only TODO files and roadmap rows → header of .claude/prompts/architecture-audit.md; no src/ file in the commit → git status, this session
**To Add:** none

## 2026-11-11T15:14:58Z — build-026: release bundles fail on dev-only code

**Post:** WarpCad's release builds now fail if the e2e test hook or the preview live bridge is compiled in. Native builds force both flags off, and a bundle check runs in CI. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** native build with both flags exported: zero __e2eImport and zero preview-marker hits (this session); bundle check exits 0 on dist-native (this session); pwa-update 36/36 and pair run 1080 passed, 0 failed (this session)
**To Add:** none

## 2026-11-13T16:49:00Z — io-028: ask the browser to keep WarpCad's saved data

**Post:** WarpCad now asks the browser to keep its storage, after your first save with something in it. If a browser that saved before later finds nothing, the top bar says so instead of showing a silent empty scene. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** persist() not called at boot, called once after the save (drive, this session); cleared-data notice shown with DB deleted and flag set (drive and e2e on chromium, firefox, webkit, this session)
**To Add:** none

## 2026-11-13T23:10:00Z — ui-113: choose System, Dark or Light in Help

**Post:** WarpCad now has a Theme control in the Help sheet: System, Dark or Light. One module decides the theme, so the panels, the 3D view and the Help pictures change together, and the choice is remembered. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** theme-switch e2e and Help picture specs: 373 passed, 0 failed on all nine engine-viewport projects (this session); cube and cylinder drive in both forced themes against the opposite system scheme (this session)
**To Add:** docs/screenshots/help-theme-control.png

## 2026-11-14T00:25:00Z — ui-115: one number field for every size

**Post:** In WarpCad, typing 2,5 or 12.5 mm into the Inspector always worked, but the Fillet popover and the Split sheet used the browser's number input and rejected the same text. One NumberField now serves all of them. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** new number-entry spec on all nine engine-viewport projects; full e2e matrix 5763 passed, 0 failed, unit 9338 passed (this session)
**To Add:** none

## 2026-11-14T05:25:00Z — render-008: the 3D view follows the theme tokens

**Post:** WarpCad's 3D view kept its own colour palette in JavaScript, so a theme change stopped at the canvas edge and the light-mode X axis was a different red in WebGL than in the dimension lines. The scene now reads the same theme tokens as the UI, once per theme change, never per frame. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** full e2e matrix on the final tree 5799 passed, 0 failed, unit 9359 passed (this session); orbit frame time unchanged and zero getComputedStyle calls in a 5 s orbit (this session); cube, cylinder, selection and recolour drive in both themes (this session)
**To Add:** none

## 2026-11-14T12:00:00Z — ui-114: one button for the whole app

**Post:** WarpCad had 352 buttons and 68 components each styling their own, which is how two dialogs ended up 16 px apart for no reason anyone could find. BaseButton and IconButton now draw them, with one focus ring and one tap size, so restyling a button is a one-file edit. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** unit 9386 passed (this session); e2e on the firefox-laptop and webkit-phone pair 1167 passed, one Help screenshot drifted and was fixed, then the Help, pwa-update and color specs passed (this session); 68 component files now use BaseButton or IconButton (grep this session); 352 buttons in 97 components and the 80 px vs 96 px dialog widths come from TODO/done/ui-114
**To Add:** none

## 2026-11-14T14:00:00Z — ui-116: one frame for dialogs, sheets and popovers

**Post:** WarpCad's overlays each drew their own backdrop, frame and shadow. Dialogs, sheets and popovers now sit on three base frames: BaseDialog, BaseSheet, BasePopover. Non-modal sheets stay non-modal, draggable popovers stay draggable, and every test id is unchanged. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** unit 9415 passed (this session); e2e on the chromium-tablet and webkit-laptop pair 1221 passed, 0 failed, rest skipped by project (this session); chromium-phone repro specs and docs-laptop print-prep 8/8 (this session); frames and the 14 ModalShell importers from TODO/done/ui-116
**To Add:** none

## 2026-11-14T16:40:00Z — ui-117: toasts that queue, and five more shared parts

**Post:** In WarpCad, two toasts raised together used to land on the same spot, so the second hid the first. They now go through one queue and stack. Banners, chips, section headings, hidden text and list rows each got one shared part too. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** unit 9450 passed (this session); e2e on the chromium-laptop and firefox-phone pair 1198 passed, 3 failed that also fail on the commit before this task (this session); toast-queue spec 3 of 3 at chromium laptop, tablet and phone (this session); the queue, the 12 regenerated pictures and the 7 copies of the clip rule from TODO/done/ui-117
**To Add:** none

## 2026-11-14T19:00:00Z — ui-118: one place to restyle type, layers and motion

**Post:** In WarpCad, 620 hand-written font sizes, weights, layers and colours across 100+ components are now tokens, and a guard fails the build if a new literal appears. One rule now stops every transition for people who ask for reduced motion. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** unit 9452 passed (this session); e2e on every spec at chromium phone, tablet and laptop 1868 passed, 3 failed on one deliberate snapshot (this session); rotating pair webkit-laptop + chromium-phone 1222 passed (this session); the allow-list from 620 to empty, TODO/done/ui-118
**To Add:** none

## 2026-11-14T21:00:00Z — ui-111: the theme work is finished, and there is one place to restyle

**Post:** WarpCad's theme work is finished: palette, type, layers, motion and the 3D view's colours now come from a few files in src/styles, and a strict guard fails the build on a stray literal. Light, Dark or System, chosen in the app. Spacing and corner radius are still hand-written, and I filed that as its own task. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `npx vitest run src/styles` 67 passed (this session); typecheck and SPDX check clean (this session); all nine steps of the umbrella in TODO/done/ui-111
**To Add:** none

## 2026-11-15T05:05:00Z — testing-031: I simulated fingertips, and the orientation dial lost

**Post:** I scattered 200 fake fingertip taps (3.5 mm of wobble) over WarpCad's phone controls. The orientation dial's six cap buttons fired the cap I aimed at 50-60% of the time and a neighbour 22-35%. The Orbit/Pan/Select row is 30 px tall and hit a wrong control 5-9%. Five findings filed, no code changed.
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 200 scattered taps per target, Chromium touch emulation at 390x844 (WebKit and 820 px tablet at 100), production build; bench/results/2026-11-15-testing-031.md
**To Add:** none

## 2026-11-15T05:20:00Z — perf-005: the live site loads an error reporter before you can use it

**Post:** I pointed my load-time bench at the real deployed WarpCad instead of a local build. Cold start is 344 ms with no throttling, and a repeat visit is 190 ms from the service worker with zero requests. But the live site fetches a 144 kB (gzipped) error-reporting SDK before the app is usable, and my local runs never saw it because they had no key set. One finding filed.
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `bench/bundle-load.mjs --url https://app.warpcad.com/ --runs 7`, Chromium 153, 7 runs per cell; the localhost run through the same code path reproduces local mode's byte counts; bench/results/2026-11-15-perf-005.md
**To Add:** none

## 2026-11-15T05:55:00Z — ai-035: skills over MCP, and the first one lost a part

**Post:** WarpCad's MCP server now serves skills: written workflows an AI client loads only when the job needs them. First two: add a clearance gap to a group of parts, and build an enclosure around a part. I drove Claude Code at both. The enclosure run measured a 0.2 mm gap. The clearance skill's first draft deleted a part of the group, and the model said so and rebuilt it. Fixed, driven again.
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #MCP #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 7 headless `claude -p --model haiku` runs on scratch files, transcripts in bench/results/ai/2026-11-15-skills-over-mcp.md
**To Add:** none

## 2026-11-15T06:15:00Z — ui-124: two overlays that were 10 px short of fitting

**Post:** Sweeping WarpCad's window from 1440 px down to 390 and back in 10 px steps, one band was wrong: at about 650 px the navigation pad covered the first letter of the grid scale readout, by 10 px. The canvas was too narrow for both. Under 380 px of canvas the pad now folds to a 38 px toggle and opens on a tap. The sweep is now a spec, on three engines.
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** e2e/nav-chrome-scale-readout.e2e.js (650 and 660 px plus the 1440-390-1440 sweep, Chromium, Firefox, WebKit); driven by hand at 650, 660 and 820 px
**To Add:** none

## 2026-11-15T07:02:00Z — testing-039: two hand checks that became a spec

**Post:** Twice I checked by hand that WarpCad's "Show hidden parts" toggle leaves no ghost behind and that the move arrows stay red, green and blue with a lit and a dark side. Twice is the rule for turning it into a test. It now is one: pixel counts before and after the toggle, with and without the overlays on screen, then Subtract and a forced redraw, plus colour samples across every arrow. Chromium, Firefox and WebKit.
**Links:** [Repo](<repo-url>)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** e2e/gizmo-overlay-pixels.e2e.js; broke the toggle-off, swapped an axis gradient and flattened the shading to watch it go red
**To Add:** none

---

**Date:** 2026-11-15
**Commit:** fix(core): a sketch's Linear twist takes its steps from the resolution (TODO/core-083)

A 30 × 16 mm rectangle twisted 90° in WarpCad read 3 820 mm³ instead of 14 400. One slab can't turn, so it folded into a bow-tie. Now twisted sketches get a step count from the resolution, capped at 3° a step: 14 091 mm³, and a too-coarse count is refused.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** registry.spec.js; production build drive on Chromium and WebKit (97.8% of untwisted volume)
**To Add:** none

---

**Date:** 2026-11-15
**Commit:** fix(ui): the Undo refusal says what to do, in the status chip (TODO/ui-125)

Undo refused because an agent's step builds on yours, and said `document.undo: "cuboid-oprfjy-1-move-oprfjy-2"...`. Now: "Can't undo Place Cube 1: a step added by a browser agent (Move Cube 1) builds on it. Open History to suppress that step first." In the status chip, as an alert.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** history.spec.js; undo-refusal.e2e.js on Chromium, Firefox and WebKit at three widths
**To Add:** none

---

**Date:** 2026-11-15
**Commit:** test(e2e): the Library rail's long-press and save pulse on a real clock (TODO/testing-040)

Two Library rail behaviours were only tested with fake timers: the long-press that names a tile (500 ms) and the pulse on a freshly saved part (900 ms). Now a spec holds a real finger down on a tablet-width rail: no name at 300 ms, a name at 700, gone about 2 s after release, and one CSS pulse that ends inside 1.1 s.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** e2e/library-rail-touch.e2e.js, 10 of 10 over five repeats; slowed the press to 1500 ms, the linger to 4 s and the pulse to 2 s, and each went red
**To Add:** none

---

**Date:** 2026-11-15
**Commit:** fix(ai): the dev server binds IPv4 loopback so the registered MCP endpoint answers (TODO/ai-037)

`npm run dev` listened on ::1 only, so the endpoint the docs and `mcp:add --dev` name, 127.0.0.1:5183/mcp, refused every connection while localhost:5183 worked. One config line binds the IPv4 loopback (not the LAN); `claude mcp get warpcad` now says Connected.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** scripts/dev-server-host.spec.js starts the real dev server and asks 127.0.0.1, localhost and [::1]; red before the fix
**To Add:** none

---

**Date:** 2026-11-15
**Commit:** TODO/ai-038

A one-shot Claude Code run that finished normally still counted as connected to WarpCad for up to five minutes, so the next one was refused as "ambiguous". The live bridge now drops a client once its connections are gone, and a second client that is really running is still refused. #MCP #CAD Built with Claude Code, reviewed by me.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** mcp/liveHttp.spec.js (red, then green; a live second client is still refused); four `claude -p --model haiku` drives against the dev bridge: three back-to-back clean exits all served, two concurrent clients both refused
**To Add:** none

---

**Date:** 2026-11-15
**Commit:** TODO/io-031

Cut a cube out of a 30,000-triangle scan in WarpCad and the exported STL used to have a couple of dozen open edges where the cut met the scan. It is now a closed surface (0 open edges at file precision, 32k to 240k triangles). Cura still prints one "overlapping faces" warning on it, so that is filed, not hidden. #CAD #3DPrinting Built with Claude Code, reviewed by me.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** src/core/kernel/watertightDense.spec.js (generated scans, red then green); bench/results/2026-11-15-io-031.md (CuraEngine before and after, open-edge counts); STL exported through File > Export on Chromium and WebKit, 0 open edges of 41,442
**To Add:** none

---

**Date:** 2026-11-15
**Commit:** TODO/build-031

The iOS release script could have uploaded a probe build to TestFlight: it checked the team and the API key and nothing else. It now refuses unless the native repo is on main with a clean tree, the web repo is clean and pushed, no probe text is in the shipped sources, and the Rust checks pass. Nothing was pushed or uploaded.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** npm run ios:release -- --check refused on probe/io-026 (branch, dirty trees, probe text named) and on main with dirty trees; npm run check green on main (45 tests)
**To Add:** none

---

**Date:** 2026-11-15
**Commit:** TODO/build-032

The iOS app's Help would have said "needs a connection" on a working connection: the page carried its own security policy beside the shell's, and the browser enforces both. The native build now drops the page's copy, so the shell's is the only one. Reproduced in WebKit before and after.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** WebKit under both policies: Refused to connect to app.warpcad.com before, Help text and pictures with no violations after; web and native unit specs and npm run check green
**To Add:** none

---

**Date:** 2026-11-15
**Commit:** TODO/build-033

Turns out my iOS app already reloaded itself when iOS killed its web view, because Tauri does that by default. What it lacked was a brake: a page that crashes on load would reload forever, and an MCP call in flight would never be told. Now it reloads once per five seconds and tells the agent.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** kill -9 of the WebContent process in the iOS 27.2 simulator: reloaded in the foreground and in the background, and a second kill 0.4 s later was left alone; native npm run check green (51 tests)
**To Add:** none

---

**Date:** 2026-11-15
**Commit:** TODO/io-029

My Mac and Windows apps could have listed, read and deleted every file in your Documents folder: the permission I copied from the iOS app, where Documents is the app's own, covers your whole folder on a desktop. It is now just Documents/WarpCad, and a Rust test fails if anyone widens it again.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** three Rust tests (capability files, plus the real fs scope refusing Documents itself), 49 unit tests in files.spec.js, and native-files e2e on nine engine-viewport projects; native npm run check green
**To Add:** none

---

**Date:** 2026-11-15
**Commit:** TODO/ai-036

When you let another computer drive my iPad app over Wi-Fi, the server was listening on every network the device has, cellular and hotspot included. It now listens on the Wi-Fi address and the device itself, and nothing else. It also refuses any request over 1 MiB, and says on screen that the token travels unencrypted.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 39 Rust tests on real sockets (bound addresses, 413, 411, an address change), 18 web specs, native-mcp e2e on two projects; native npm run check green
**To Add:** none

---

**Date:** 2026-11-16
**Commit:** TODO/build-034

The Mac, Android and Windows builds of my CAD app said they were version 1.13.0 around a 1.17.0 web app, and the iOS build had three different answers for the oldest OS it supports. There is now one version, copied from the web app by a script before every build, and one minimum, iOS and macOS 26, written in a single config file that the build and the Xcode files are tested against.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 4 new Rust tests, red on the old mismatch first; native npm run check green; the built Mac app reads 1.17.0 and 26.0; the Keychain library ran on the iOS simulator
**To Add:** none

---

**Date:** 2026-11-16
**Commit:** TODO/ui-121

In the light theme my iPhone app's clock and battery were white on a near-white header, so you couldn't read the time. The fix was one setting for following the system, plus a new command so a theme chosen inside the app moves the status bar too. Tauri's own window theme call does nothing on iOS, so a 20-line Swift file sets it instead. Checked on iPhone and iPad simulators in 20 combinations, readable in all.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Rust and web unit tests, theme-switch e2e on six projects, 20 simulator screenshots measured for glyph-to-header contrast (206 to 255, was 6 on the old iPhone build); native npm run check green
**To Add:** none

---

**Date:** 2026-11-16
**Commit:** TODO/build-035

Three files in my iOS app disagreed about crash reporting: the decision said on, the privacy manifest said no data collected, and the security policy would have blocked the reports anyway. Now the release script refuses to build without a Sentry address, adds only that one host to the policy, and the manifest declares crash data. A test fails if they drift apart.

**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Rust test and 7 node tests, red first; native npm run check green; required-reason APIs found by scanning a linked app binary
**To Add:** none

## 2026-11-16T17:25:48Z — ui-122: three sketch pickers on SegmentedToggle

**Post:** WarpCad's sketch pickers (curve kind, extrude method, Solid/Hole) now share one segmented toggle component, so a restyle reaches them. Arrow keys work on them too. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** curve kind, extrude method, Solid/Hole moved to SegmentedToggle → git diff (src/components/sketch/*); arrow-key selection → TODO/done/ui-115 says SegmentedToggle renders roving tabindex; twelve kept with a comment → git diff (12 files, one-line additions)
**To Add:** none

## 2026-11-17T18:56:00Z — ui-108 slice 2: sketch outline sync out of Viewport.vue

**Post:** WarpCad's 3D viewport component lost another chunk: the code that redraws sketch outlines only when something changed now lives in its own module with seven unit tests, no behaviour change. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** seven unit tests → vitest run this session; no behaviour change → sketch e2e specs green on webkit-tablet, firefox-laptop, chromium-laptop, chromium-phone this session
**To Add:** none

## 2026-11-17T19:20:00Z — ui-108 slice 3: sketch keyboard rules out of Viewport.vue

**Post:** The Line tool's keyboard rules in WarpCad (Esc finishes, Enter finishes, Backspace drops a point, never inside a text field) are now their own module with seven unit tests instead of living inside the viewport component. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** seven unit tests, key rules → src/render/sketchChainKeys.spec.js, vitest this session
**To Add:** none

## 2026-11-17T19:40:00Z — ui-108 slice 4: camera framing out of Viewport.vue

**Post:** The code that points WarpCad's camera at a project you just opened or restored now lives in its own module, with five unit tests that include the case where you hid parts before saving. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** five unit tests → src/render/frameContent.spec.js, vitest this session
**To Add:** none

## 2026-11-17T20:00:00Z — ui-108 slice 5: Library drop target out of Viewport.vue

**Post:** The code that decides whether a Library drag is over WarpCad's 3D view, and what a drop does (place a body, open the sketch editor, hand off to an import), is now its own module with 14 unit tests. One of them covers a bottom sheet sitting on top of the viewport. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 14 unit tests → src/composables/useViewportDropTarget.spec.js, vitest this session
**To Add:** none

## 2026-11-17T20:30:00Z — ui-108 slice 6: WebGL context recovery out of Viewport.vue

**Post:** What WarpCad's 3D view does when the browser takes the GPU away (stop drawing, wait, rebuild, or restore onto a fresh canvas) is now its own module with ten unit tests that run without a GPU. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** ten unit tests → src/render/contextHandlers.spec.js, vitest this session
**To Add:** none

## 2026-11-17T21:00:00Z — ui-108 slice 7: viewport watchers out of Viewport.vue

**Post:** About twenty watchers keep WarpCad's 3D view in step with the document, selection and sketch editor. They now live in one composable, with ten unit tests that pin the order that matters: bodies sync before the camera frames them. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource #Vue
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** ten unit tests → src/composables/useViewportWatchers.spec.js, vitest this session
**To Add:** none

## 2026-11-17T21:25:00Z — ui-108 closed: Viewport.vue split into controllers

**Post:** WarpCad's 3D viewport component is now mostly wiring: seven more pieces of its logic moved into their own modules with unit tests, and it no longer imports three.js. It is 1,261 lines, not the under-600 I aimed for, so the rest is filed as a follow-up. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource #Vue
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 1,261 lines, no three.js import → git (Viewport.vue after 0e23af74); target not met → TODO/done/ui-108 note; full matrix 5,929 passed, 1 failed (not reproduced alone) → e2e run this session
**To Add:** none

## 2026-11-17T22:16:00Z — testing-033: 76 parked decisions turned into answerable questions

**Post:** WarpCad had about 80 product decisions buried as "Open" rows in a verification file. Each is now a one-minute question with a recommended answer, grouped by area, so a sitting is "accept all" or overrule the odd one. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 76 questions Q18-Q93 in seven groups, 77 VERIFY rows set to Owner → git diff (TODO/OWNER.md, TODO/VERIFY.md)
**To Add:** none

## 2026-11-17T22:40:00Z — ui-123 part 1: the style guard now covers border-radius

**Post:** WarpCad's style guard now fails on a hard-coded border-radius. 34 components moved onto radius tokens, so a restyle of corner shape is one file instead of a search. Spacing is next. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 34 files changed, new style-radius rule → git diff; unit 9748 passed, e2e pair chromium-laptop + firefox-phone 1225 passed → /test run this session
**To Add:** none

## 2026-11-17T23:40:00Z — ui-123 part 2: the style guard now covers padding and gap

**Post:** WarpCad's style guard now rejects hard-coded padding and gap. 627 values across 116 components moved onto the spacing scale, with two half steps so the common 10px and 14px did not move. A full 3x3 browser run caught 42 drifted screenshots, all regenerated. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 627 values, 116 files → git diff; 42 drifted tests, 84 failures across nine projects → full e2e run this session
**To Add:** none

## 2026-11-18T00:15:00Z — ui-126: Pan mode no longer lets a gizmo ring turn the body

**Post:** In WarpCad, a drag that started on a selected body's rotate ring turned the body even with Pan pressed. Now in Pan the gizmo handles step aside and the drag pans the view; Orbit and Select keep them. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Cube rotated -14° then -26° in Pan mode before the fix → TODO/done/ui-126 problem table; new spec green on webkit-tablet + firefox-laptop (34 passed) and chromium-phone, chromium-tablet, webkit-phone (141 passed) → test runs this session
**To Add:** none

## 2026-11-18T00:30:00Z — build-039: the home page's Help list and the release checklist

**Post:** The warpcad.com home page lists the app's Help pages, but it only rebuilds when someone runs its workflow, so two new pages were missing. Both are grouped now and the release notes make that workflow the last step. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** live index lists 35 pages, home links 33, missing native-apps and import → TODO/done/build-039; workflow manual-only since b3c72b6 → git log in warpcad.github.io
**To Add:** none

## 2026-11-18T00:30:11Z — core-084: automatic Twist steps for long, thin sketch outlines

**Post:** WarpCad's automatic Twist steps now get finer on long, thin sketch outlines. A 30 x 5 mm rectangle twisted 90° lost 5.4% of its volume; now it loses 1.7% in Chromium and WebKit. Very thin outlines through a full turn still hit the 360-step cap. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 5.42% loss on 30x5 at default Twist 3° before the change → throwaway vitest run this session; 4500 vs 4422 mm³ (Chromium) and 4435 vs 4358 mm³ (WebKit) at Twist 90 → real-mouse drive of acceptance scenario 9, this session; 360-step cap → MAX_TWIST_STEPS in src/core/kernel/registry.js and docs/sketch-mode.md
**To Add:** none

## 2026-11-18T01:53:41Z — ui-127: clearer Bill of materials, Repeat and Save-sheet wording

**Post:** WarpCad's Bill of materials now reads "Bolt / screw M10 hex, 20 mm long" with "qty 2" at the right and "Total parts: 3" in the heading, instead of "× 20 mm × 2" and "(3)". Two fresh readers found the old strings unclear. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** "Two fresh readers found the old strings unclear" → TODO/done/ui-127-repeat-bolt-and-bom-wording.md (filed from the testing-029 cold-read panel); new BOM strings "Bolt / screw M10 hex, 20 mm long", "qty 2", "Total parts: 3" → hand-driven acceptance scenario 2, Chromium laptop, this session; the Bolt length reads ", 8 mm long" in the Library and BOM → src/core/bom.js diff
**To Add:** the docs/media/bom-updates.gif movie still shows the old count; re-record it before a post with a screenshot.

## 2026-11-18T02:40:34Z — ui-128: Share in File, View on the nav toggle, axis letters on Size

**Post:** The File menu now lists Share and Export near the top, and an empty project says "Add a shape first". The folded nav button reads ✥ View. The Size X/Y/Z bind buttons carry their letters. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Share and Export under Save as gist, and "Add a shape first" → diff of src/components/storage/FileMenu.vue and src/components/layout/ShareSheet.vue; ✥ View on the folded toggle → diff of src/components/viewport/NavigationChrome.vue; axis letters on the Size bind buttons → diff of src/components/inspector/ParamBindButton.vue; unit 441 files / 9757 tests passed and e2e pair run 1225 passed, 0 failed → test output this session; cold-read re-check not run → TODO/VERIFY.md ui-128 row 1 (moved to ui-145)
**To Add:** six docs/screenshots pictures were regenerated; the docs/media movies still show the old File menu and nav toggle (TODO/VERIFY.md ui-128 row 3)

## 2026-11-18T03:47:10Z — docs-036: cold-read sentences and the labelled keep-out picture

**Post:** WarpCad's help now names the Align buttons as the screen does, says Rotation X is in degrees, and labels the power-connector keep-out in its Pi picture. The wording came from a cold-read panel. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** "named by position" and the button labels out, in, half, ctr → TODO/done/docs-036-cold-read-docs-pictures-and-sentences.md Problem item 4; Rotation X in degrees → diff of docs/snap-align.md; keep-out label "Keep-out: power connector" → diff of e2e/docs/hardware-library.docs.js and regenerated docs/screenshots/rpi-keepout.png (light and dark); "a cold-read panel" → TODO/done/docs-036-cold-read-docs-pictures-and-sentences.md Problem section; docs:screenshots 312 passed, 0 failed, and e2e/docs-media.spec.js 2/2 → test output this session
**To Add:** the five docs/media movies still show the old wording (TODO/FIND-docs-038-cold-read-gif-rerecords.md); the new sentences have not been read by a fresh pair (TODO/VERIFY.md docs-036 row)

## 2026-11-18T11:18:34Z — ui-129: plain fillet, size and broken-step messages

**Post:** WarpCad's error messages now say what to change. A fillet too big for a part reads "A 45 mm radius is too large for this 40 mm part", not an op id and an extent. The Assistant's log shows cuboid-k3f5xa-1 as "Cuboid 1". Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** "A 45 mm radius is too large for this 40 mm part" → src/core/userReason.js and userReason.spec.js; e2e/fillet-chamfer-operation.e2e.js green on pair runs 57 and 58, this session; "Cuboid 1" for cuboid-k3f5xa-1 → plainRecordId in src/core/userReason.js, spec green this session; the Assistant's log → diff of src/components/ai/ActivityRow.vue
**To Add:** the broken History row layout is open as TODO/FIND-ui-146-broken-history-row-one-name-and-visible-repair.md; the new sentences have not had a fresh cold read (TODO/VERIFY.md ui-129)

## 2026-11-18T11:56:02Z — ai-039: reword the origin chip, stale refusal and conflict strip

**Post:** History said "via another program" for any origin it didn't recognise, which claimed a program had acted. It now says "via unknown source". A clashing Assistant step is marked broken in History. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** "via unknown source" and "via a merge" → diff of src/core/origin.js and src/core/origin.spec.js (stored unit run passed in full, 2026-11-18T11:31:48Z); "via another program" claimed a program acted → src/core/origin.js JSDoc in the diff; a clashing step is marked broken in History → diff of src/stores/merge.js (describeAiConflict) and src/stores/merge.spec.js
**To Add:** a fresh cold read of the new wording (not done yet)

## 2026-11-18T12:13:34Z — ui-130: keep dimension labels in view, thicken phone ring

**Post:** Dimension labels in WarpCad now stay inside the view while you orbit. At phone width a label had crossed the edge in 57 of 72 test orbit views. The selected part's gizmo ring is also thicker on phones now. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** labels stay inside the view while orbiting → diff of src/render/annotate.js (keepLabelInside) and the new unit test in src/render/annotate.spec.js, which fails with the clamp disabled and passes with it (this session); 57 of 72 orbit views at phone width → TODO/done/ui-130-small-hardware-labels-and-ring-cue-on-real-screen.md; ring thicker on phones → diff of src/components/viewport/Gizmo.vue (max-width: 640px rule)
**To Add:** a hand check on a real iPhone at DPR 3 (TODO/VERIFY.md ui-130); the ring still crossing label digits is TODO/FIND-ui-147-dimension-label-crossed-by-gizmo-rings.md

## 2026-11-18T13:05:00Z — ui-131: rotate dial readout stays clear of the toolbar

**Post:** Turning a part with the rotate ring on a phone drew its angle readout under the toolbar, hiding about half of it. WarpCad now moves the readout to the nearest clear spot. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** readout hid about half behind the toolbar on a phone → TODO/done/ui-131-rotate-dial-readout-sits-under-the-operations-toolbar-on-phone.md (51 of 112 px); now moves clear → diff of src/render/annotate.js (clearOfKeepOut), new unit test in src/render/annotate.spec.js and no-overlap assertion in e2e/rotate-dial.e2e.js, rotate-dial 10/10 on firefox-phone + chromium-tablet (this session)
**To Add:** a screenshot of the readout beside the toolbar at 390 px

## 2026-11-18T13:20:08Z — ui-132: select a text label by its whole box

**Post:** Clicking a text label in WarpCad only worked on its letter strokes. A grid of clicks across its box hit 27 of 72 points. Now a click anywhere inside the box selects it, with 8 px of slack around the edge. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** "only worked on its letter strokes" and "27 of 72 points" → TODO/done/ui-132-text-label-can-only-be-picked-on-its-letter-strokes.md (measured 27 of 72 box points, 38%); 8 px slack → LABEL_PICK_PAD_PX = 8 in the diff of src/render/pick.js; a click inside the box selects → new spec in e2e/text-label-placement.e2e.js, passing on chromium-laptop, firefox-tablet, chromium-phone and webkit-tablet (test runs this session, caller-supplied; the stored unit record is 2026-11-18T13:15:02Z)
**To Add:** a short clip of a click in the gap between two letters selecting the label (docs/primitive-placement.md has the text but no picture of it)

## 2026-11-18T13:45:00Z — ui-133: give each save-status dot its own shape

**Post:** WarpCad's save light now has five shapes, not two lookalikes: grey dash idle, amber ring saving, green disc saved, amber triangle paused, red square failed. Before, idle and saved were both discs and paused and failed both squares, so only hue told them apart. Built with Claude Code, reviewed by me. #CAD #Accessibility
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Accessibility
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** idle and saved both discs, paused and failed both rounded squares → TODO/done/ui-133-save-status-dot-idle-and-saved-share-a-shape.md (Problem); five shapes → diff of src/components/display/SaveStatus.vue; checked at `/` → new spec in e2e/local-persistence.e2e.js, green this session
**To Add:** a close-up of the five dots side by side

## 2026-11-18T08:05:26-06:00 — testing-038: Storybook Playwright project for base-component snapshots

**Post:** WarpCad's base components now get screenshot checks in Storybook. 13 states, light and dark, run on Chromium, Firefox and WebKit: 78 baselines in all. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 13 states in light and dark, 78 baselines → e2e/base-components.story.e2e.js (13 story ids, two colour schemes) and the snapshot folder (78 files, 26 per engine, counted this session); Storybook runs in Chromium, Firefox and WebKit → storybookFor and the storybook-<engine> projects in playwright.config.js (diff only); base components had waived snapshots → TODO/done/testing-038-storybook-playwright-project.md (Problem)
**To Add:** a close-up of one base button in light and dark side by side

## 2026-11-18T08:17:26-0600 — testing-041: re-shoot two stale phone-width docs pictures

**Post:** Two WarpCad docs pictures still showed a phone header from before the AI entry moved into one menu. Re-shot both, fixed the spec helper that couldn't find the Assistant button at 390px, and added an npm script so the dev-only docs specs can be run on demand. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** pictures stale and Assistant inside the grouped menu since ui-078 → TODO/done/testing-041-dev-only-docs-stills-stale-at-phone-width.md (Problem); fix → diff of e2e/docs/ai-chat.docs.js and package.json; docs-phone, docs-tablet, docs-phone-dark dev specs 7 passed, 0 failed → run this session
**To Add:** before/after of the phone header

## 2026-11-18T10:18:49-0600 — ui-134: bigger orientation dial and nearest-cap taps on tablet

**Post:** WarpCad's orientation dial had six 30px caps on a 106px dial, so a scattered fingertip hit a neighbouring cap 22 to 35 percent of the time. Taps now go to the nearest cap centre, and on a touch tablet the dial grows to 190px with 44px caps: 6 of 150 simulated taps still miss, 4 percent. Phone keeps the small dial for now. Built with Claude Code, reviewed by me. #CAD #Accessibility
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Accessibility
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 22-35 % wrong-cap rate before → TODO/done/ui-134 Problem (Chromium 390px, n=200, measured 2026-11-15); 6 of 150 (4 %) after on tablet → e2e/orientation-tap.e2e.js failure report then pass, this session, sigma 3.5 mm Gaussian scatter, simulated touch; 190px dial, 44px caps → diff of OrientationGizmo.vue; phone unchanged → diff (media query min-width 600px) and the ui-148 finding
**To Add:** the old and new dial side by side at tablet width

## 2026-11-18T16:33:45Z — Phone nav buttons: partial fix for the 44px tap target (TODO/ui-135)

**Post:** Phone nav buttons: still 30px tall, not 44. Real height broke two layout budgets, so this is a partial fix: wider gear, 8px gaps, invisible 6px hit extension. Simulated fingertip taps hit the intended button 76 to 77 percent of the time. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Accessibility
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 30-32px painted, 42-44px hit area → diff of NavigationChrome.vue (::before inset -6px 0) and TODO/FIND-ui-135 progress note; height would overlap toolbar 12px (ui-043) and exceed ui-084 budgets → TODO/FIND-ui-135 progress note; 76 to 77 percent intended-control rate → TODO/FIND-ui-135 progress note (400 taps each, sigma 13.2px, Chromium 390x844); 8px gap is --space-4 → diff and src/styles/base.css:81; unit 444 files / 9784 tests passed and changed e2e specs 189 passed, 0 failed, 63 skipped → this session's test runs
**To Add:** the nav row at phone width, before and after

## 2026-11-18T16:42:06Z — Phone Inspector: refusal message scrolls above the pinned Delete row (TODO/ui-136)

**Post:** Phone Inspector: type a size a fillet can't take and the reason appeared 67px under the pinned Delete row, so you had to swipe to read it. Now the message scrolls into view above the footer. Tested at phone width on Chromium and WebKit. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #Accessibility
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 67px under the Delete row at 390x844 → TODO/done/ui-136 Problem (measured 2026-11-15); scrolls above it, scroll margin = Delete row height → diff of ParamFields.vue and .params__error; filleted-body test passes at phone width, Chromium and WebKit (2/2) → e2e run this session; changed inspector specs 180 passed, 0 failed, 12 skipped across six projects → e2e run this session
**To Add:** the sheet at phone width with the refusal line visible, before and after

## 2026-11-18T17:35:00Z — describe_scene shows which params follow a project variable (TODO/ai-040)

**Post:** An AI asked to "make this case for a Pi 5" placed a second Pi instead of changing the project's Pi, because the scene read-back never said its model was bound to a variable. describe_scene now lists boundTo per body. Re-run: 2 of 3 Haiku runs call set_variable, up from 0 of 3. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #MCP #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 0 of 3 before → bench/results/ai/2026-11-15-claude-code-over-mcp.md; 2 of 3 after → three claude -p --model haiku runs this session; boundTo field → diff of src/ai/tools/read.js
**To Add:** a describe_scene result showing boundTo

## 2026-11-18T19:45:00Z — Cura stops flagging overlapping faces on a cut dense scan (TODO/io-032)

**Post:** Cut a hole in a 32k-triangle scan and export it: the STL was closed, but Cura still said "Mesh has overlapping faces!". The cause was 1-17 µm sliver strips the boolean leaves on flat faces, which Cura melds unevenly. A new pass re-triangulates only those faces. Cura now loads the 32k, 96k and 240k cuts clean. #CAD #3DPrinting Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** warnings before/after → CuraEngine 5.13.0 runs this session on the bench-path 32k/96k/240k cuts; 1-17 µm strips → agent measurement on the 32k file, this session; flatFaces.js pass → diff
**To Add:** the cutter's flat face before and after, as a wireframe

## 2026-11-18T19:55:00Z — WarpCad rejects a gist token with no Gists permission at Connect (TODO/io-037)

**Post:** A GitHub token with no permissions at all passed WarpCad's "Connect gists" check. The probe, PATCH on an all-zero gist id, answers 404 whether or not the token can write gists. Switched to POST /gists with no files: 422 means the permission is there and nothing is created, 403 means it isn't. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** old probe 404 for a permissionless token → TODO/done/io-037 Problem section (2026-11-17 drive); 422 with permission, gist count unchanged → gh api run this session; 403 without → curl with the permissionless token this session
**To Add:** none

## 2026-11-18T21:00:00Z — WarpCad AI tools can read any step's params and copy a part (TODO/ai-045)

**Post:** WarpCad's AI tools can now read the op and params of any step, even one a boolean already used up, and copy a part. That let the clearance skill cut a hole for a round pin, not just a box. Haiku ran it: 0.198 mm gap on a 10 mm pin. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 0.198 mm gap on a round pin, Haiku via claude -p → check_clearance in this session's drive; tools are describe_step and copy → diff
**To Add:** none

## 2026-11-18T21:15:00Z — WarpCad AI tools can resize a placed body directly (TODO/ai-046)

**Post:** WarpCad's AI tools can now resize a body directly. A new set_params tool changes a box's size or a cylinder's diameter in one step, and anything snapped to it follows. It refuses a size a later step can't build at, and a setting tied to a variable. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** set_params exists and its refusals → diff and src/ai/tools/params.spec.js (9 tests green this session); snapped body follows → params.spec.js "the snapped body follows" test
**To Add:** none

## 2026-11-18T21:40:00Z — WarpCad tongue joints work on a hollow box (TODO/ai-048)

**Post:** A hollow box can take a tongue joint now. A lid split used to skip the joint, since a 2 mm shell wall is below the ordinary tongue's 3.8 mm. The tongue is sized from the wall: 0.53 mm at 2 mm walls, 0.2 mm clearance. Not printed yet. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** lid split used to skip the joint, 3.8 mm needed → joint.tongueWall.js header comment (this diff); 0.53 mm at 2 mm and 0.2 clearance → joint.tongueWall.spec.js "a 2 mm wall" test, unit run 9829 passed this session; not printed → OWNER.md Q102 background
**To Add:** none

## 2026-11-19T14:02:27Z — WarpCad's roadmap check refuses a stale plan at push

**Post:** WarpCad's build plan has counts and ids typed by hand, so they drifted out of step with its tables. A pre-push check now compares them and refuses a stale plan before it leaves your machine. Built with Claude Code, reviewed by me. #OpenSource #CAD
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** counts and ids hand-kept → scripts/roadmap-waits.mjs header comment (this diff); drifted when only /fix-todo Step 8 checked → .githooks/pre-push comment (this diff); pre-push refuses → .githooks/pre-push runs roadmap-waits.mjs (this diff); plan passes today → `node scripts/roadmap-waits.mjs` exit 0, this session
**To Add:** none
---

## 2026-11-19T16:25:00Z — WarpCad stops loading its error reporter before the app is usable

**Post:** WarpCad's error reporter (144 kB gzip) used to download during boot. It now waits for the first drawn 3D frame, and errors thrown earlier are buffered and sent once it loads. On a throttled link the JS fetched before usable fell from 838 to 694 kB; time to usable was unchanged. Live site not yet measured. Built with Claude Code, reviewed by me. #OpenSource #WebPerformance
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #WebPerformance
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 838.4 to 694.0 kB, usable 4324 ms both → bench/results/2026-11-19-perf-006.md; buffered boot errors → src/core/errorReporting.spec.js (this diff).
**To Add:** none
---

---

## 2026-11-19T16:45:00Z — One pinched edge left in a cut 3D scan export is closed

**Post:** One 1.4 micrometre edge was still shared by four triangles in WarpCad's STL export of a 96,600-triangle scan with a cut in it. A repair step had put a corner on two lines where it belonged on one. It now takes it back off, moving no coordinate, and the file has 0 open edges. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 96,600 triangles, one 1.4 micrometre four-face edge before, 0 open edges at 1e-5 mm and 1e-3 mm after → TODO/done/io-033 and src/core/kernel/watertightDense.spec.js (this diff, run this session); no coordinate moves → src/core/kernel/watertight.spec.js (this diff).
**To Add:** none

## 2026-11-19T17:50:00Z — WarpCad gets an offset that moves every face by the same distance

**Post:** WarpCad now has an offset: every face moves along its own normal by one distance, so 0.2 mm of clearance is 0.2 mm on every face. The JSCAD expand call can't shrink and rounds every corner, so I wrote a mitred one. Exact on boxes, L-shapes and cylinders. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** expand throws on a negative delta, rounds convex edges, 2.6 s on a bored block → docs/decisions/geometry-kernel.md and src/core/kernel/offset.js (this diff); Housing clearance read back 0.2 mm → bench/results/ai/2026-11-19-offset-over-mcp.md (run this session).
**To Add:** none
---

## 2026-11-19T18:10:00Z — WarpCad's hover highlight now shows on light bodies

**Post:** Hover a row in WarpCad's object list and the body lights up violet. On the default light-blue body it barely did: a colour difference of 5 to 8, where about 10 reads as clearly different. I doubled the glow. It now measures 15 to 19, and still sits 43+ away from the amber selection. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** hover vs unhovered 18.9 dark, 14.6 light (was 7.7 and 6.2); vs selected 42.9 and 47.9 → e2e/objects-hover-tint.e2e.js (this diff, run this session, nine projects); constant in src/render/mesh.js (this diff).
**To Add:** none
---

## 2026-11-19T18:25:00Z — WarpCad hides its size lines while you turn a part

**Post:** Turn a part with WarpCad's rotate ring and the three size lines used to stay on the old, unturned box until you let go. Two reviewers split on whether that was misleading. They now hide while the ring moves and come back on release, on the turned part. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** lines stayed on the old box mid-drag, reviewers split → TODO/done/ui-139 and TODO/VERIFY.md ui-012 #1 (testing-029); hidden mid-drag, back at 40 mm on release → e2e/gizmo-transform.e2e.js (this diff, run this session).
**To Add:** none
---

## 2026-11-19T19:05:00Z — WarpCad's Assistant docs say what "Scripted" means

**Post:** WarpCad's Assistant help page showed a "Scripted" badge in its pictures and explained it in jargon. Two cold readers split. I reworded it to one plain sentence (a recorded replay, no model, no key, no network) and re-recorded the two movies so the wing and the image notice are readable. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource #Documentation
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two readers split, owner chose reword + re-record → TODO/done/docs-037 and TODO/VERIFY.md docs-020 #1 (testing-029); movies re-recorded, docs-media spec green → this session; fresh-agent cold read CLEAR → VERIFY.md docs-020 #1.
**To Add:** none
---

## 2026-11-19T19:20:00Z — A variable can finally say how far it may go

**Post:** WarpCad variables had a min and max in the file, but the panel hid them, so typing -5 into a cube's size committed and then failed with a kernel message. Each number variable now shows Min and Max, and a value outside them is refused under its own field ("Must be 5 or more") before anything changes.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource #UX
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Min 30, Value 20 refused and the cube stayed 40, Value 35 resized it, Undo restored, at 1440 and 390 px Chromium; e2e green on four engine-viewport projects → e2e/variables.e2e.js.
**To Add:** none
---

## 2026-11-19T19:55:00Z — Cut one part of a group from the toolbar, keep the rest

**Post:** In WarpCad, subtracting a cube from one part of a group through the AI path kept the group's other parts. The Operations toolbar threw them away. Both now write the same record, so cutting Cube 1 leaves the Cylinder and Cube 2 where they were, and one Undo puts it all back. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource #UX
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** toolbar dropped the other parts, owner chose to match the AI path → TODO/done/ui-141 (OWNER.md Q15); Chromium and WebKit drive, volume 145358 from 190653 and one Undo restoring both → this session; unit and e2e pair webkit-laptop + chromium-phone green → this session.
**To Add:** none
---

## 2026-11-19T20:05:00Z — Two devices, one gist, no lost edit

**Post:** WarpCad's Update gist could silently drop an edit: update from a phone, then from a laptop a few seconds later, and the laptop's write won. The merge read a copy GitHub may serve a minute old. It now reads with your token, checks what its write landed on, and merges the missed edit in the same tap. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the loss and the 65 s control run → TODO/done/io-038 (testing-045 drive, real GitHub, 2026-11-17); the fix verified against a fake gist API that serves a stale read, e2e green on chromium, webkit and firefox → this session; real-GitHub re-run not done yet (OWNER.md K7).
**To Add:** none
---

## 2026-11-19T21:25:00Z — Subtract a dense model without freezing the page

**Post:** Cutting a dense 3MF from another froze WarpCad for 210 ms at the click: nested arrays being cloned to the worker. Now typed arrays, transferred. Click gap 14 ms on a real GPU, landing 47. Headless landing is still 140 ms, filed separately. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource #Performance
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 210 to median 20 ms headless, 208 to 14 ms GPU at the click; 119 to 47 ms GPU landing, 137-147 ms headless (not met) → bench/results/2026-11-19-core-085.md; CPU profile 195 ms in structured clone → Opus half of core-085; import-3mf e2e green on three engines, pair firefox-tablet + chromium-laptop green → this session.
**To Add:** none
---

## 2026-11-19T22:05:00Z — Pick a look from File, not from the bottom of Help

**Post:** You could already restyle WarpCad (Kids, Glass, Art Deco, Minimal, Blueprint, Pixel), but the picker sat at the bottom of the Help sheet and vanished if Help hadn't loaded. It's now File > Appearance, works offline, and Help keeps its copy. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** picker at the bottom of Help and only once the page loaded → TODO/done/ui-151; File > Appearance, Help copy kept and no longer gated → this session; new spec green on chromium, webkit and firefox at phone, tablet and laptop (45 of 45) → this session.
**To Add:** none
---

## 2026-11-19T22:50:00Z — The half-height Assistant sheet now shows what it changed

**Post:** On a phone, WarpCad's Assistant sheet at half height left the transcript a 26 px strip, so you saw its last words and none of what it changed. Half is now taller and drops a status line, so the activity row and Undo AI turn show together. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** transcript 26 px (0 px with a body selected) at 390x844 in Half → VERIFY.md ai-014 #2; row inside the transcript, at least 40 px, on nine engine-viewport projects → e2e/ai-half-sheet.e2e.js, this session.
**To Add:** none
---

## 2026-11-20T03:35:00Z — A Butterfly key can be placed on a small cut face without zooming first

**Post:** On a phone, tapping the cut face to drop a Butterfly key did nothing until you pinched in, and said nothing about why. The plane's own drag handle covered the whole small face and swallowed the tap. A tap on it now places the key; a drag still moves the plane. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** ten taps near the edge at 2.27 px/mm placed nothing → VERIFY.md core-075 stage 2 #2; red then green at 390x844 with no zoom, and 153 of 153 print-prep specs on nine projects → this session.
**To Add:** none
---

## 2026-11-20T04:35:00Z — A test that hung for three minutes once, and the wait that had no limit

**Post:** One end-to-end test timed out in its cleanup hook once in 6,000 runs and never again. Timing the cleanup across every browser showed why: closing a test server waits for the browser's open connections, up to 5 s, with no limit at all. Now it closes them itself and fails in seconds, naming the browser. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #Testing
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** server close took 3.9 s and 5.6 s on two of 36 runs against 0 to 1 ms on the rest → this session; 36 of 36 on nine projects, pair chromium-tablet + webkit-laptop green → this session.
**To Add:** none
---

## 2026-11-20T05:25:00Z — Five small chrome fixes, and a fresh reader's verdict on them

**Post:** WarpCad: "Edit variable" now lights the row it jumps to, a shown bolt clearance says so on its row, the connector kind row names the pressed kind, and Align and Split have glyphs of their own. A fresh reader found one clear and four only partly better, so those got a follow-up. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #UX
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** pair chromium-laptop + firefox-phone, 1323 passed, 0 failed; new specs on nine projects → this session; cold-read verdicts → TODO/VERIFY.md ui-145.
**To Add:** none
---

## 2026-11-20T05:55:00Z — WarpCad's docs movies now say what they show

**Post:** Two cold readers could not follow five of WarpCad's help movies: no visible hole, a base named in tiny grey text, Y and Z changes you could not see. I re-recorded them with big on-canvas captions, and the Subtract-order one ends on both results side by side. A fresh reader rated that one clear and still found four partial. Those are filed. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource #Documentation
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two readers unclear → TODO/VERIFY.md docs-019 #1, docs-020 #2, docs-011 #1, docs-013 #2 (testing-029); 26 GIFs re-recorded, docs-media spec green, pair run green → this session; fresh-agent verdicts → same VERIFY rows and TODO/FIND-docs-039.
**To Add:** none
---

## 2026-11-20T06:15:00Z — A broken step in WarpCad now has one amber look and a button you can see

**Post:** Roll WarpCad back, move a part, and a later step breaks. Two readers found it greyed with a red chip, a repair button hidden at the bottom of a tiny panel, and a second box with another name for the same fix. The step is now amber with Re-link on its own row; the Inspector says Re-link too. A fresh reader rated the button clear and the naming still partial. Filed. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource #UX
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two readers' complaints → TODO/VERIFY.md data-006 #1; new specs on nine projects, pair run firefox-laptop + webkit-tablet, 1303 passed, 0 failed → this session; fresh-agent verdict → TODO/VERIFY.md ui-146 #1 and TODO/FIND-ui-154.
**To Add:** none
---

## 2026-11-20T06:40:00Z — WarpCad's dimension numbers now step off the gizmo's rings

**Post:** Select a part in WarpCad and tip it, and a ring or arrow could run straight through the "50 mm" and "40 mm" labels, worst on a phone. The number now moves to the other side of its line, or slides along it, until it is clear. A number already clear never moves. Orbit sweeps on a 390 px screen show none left crossing, bar a part that fills the screen. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource #UX
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two readers saw digits cut by a ring → TODO/done/ui-130-small-hardware-labels-and-ring-cue-on-real-screen.md; unit sweep and new e2e on nine projects, pair run webkit-laptop + chromium-phone, 1351 passed, 0 failed → this session; screenshots at 390x844 read by eye.
**To Add:** none
---

## 2026-11-20T07:12:00Z — WarpCad's phone view picker: six big buttons instead of six overlapping caps

**Post:** On a phone, WarpCad's orientation triad had six caps packed into 96 px. With a fingertip's worth of scatter, 47 of 150 simulated taps fired a neighbouring view. Tapping the triad now opens a picker of six big buttons: 2 of 150 miss. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** wrong-cap rate 47 of 150 before, 2 of 150 after → `e2e/orientation-tap.e2e.js` runs this session (chromium-phone before via a throwaway copy of the spec; after on chromium-phone and webkit-phone, seed 134, sigma 3.5 mm); 23 px cap spacing and 22-35 % earlier measurement → `TODO/done/ui-148-phone-orientation-caps-overlap-and-miss-on-touch.md`; tablet dial unchanged → `e2e/orientation-tap.e2e.js` tablet runs green on all touch projects
**To Add:** `docs/screenshots/orientation-picker.png`
---

## 2026-11-20T08:05:00Z — WarpCad's phone mode buttons: 44 px tall, 12 px apart

**Post:** WarpCad's Orbit, Pan and Select buttons were 30 px tall on a phone. With simulated fingertip scatter, 4 to 7 % of taps on the middle button fired its neighbour. Now they are 44 px tall with 12 px gaps: 1.5 % at worst. The 14 px came from the toolbar above, not the sheets below. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** wrong-control rate (400 taps per button, seed 149, sigma 3.5 mm, chromium-phone) Orbit 2 %, Pan 7.25 %, Select 4.5 %, gear 1.5 % before; Orbit 0.5 %, Pan 1.25 %, Select 1.5 %, gear 1 % after → `e2e/nav-chrome-tap.e2e.js`; painted heights → `e2e/viewport-scaffold.e2e.js`; toolbar clear of the chrome → `e2e/phone-toolbar-chrome-fit.e2e.js` and `e2e/panel-tiers.e2e.js`, all nine projects; screenshot → `docs/screenshots/nav-chrome-open-phone.png`
**To Add:** `docs/screenshots/nav-chrome-open-phone.png`
---

## 2026-11-20T14:00:00Z — WarpCad's docs movies, second pass after a cold read

**Post:** A fresh reader got one WarpCad docs GIF right on the second try: the tour is now clear frame by frame. Its fix was small: hover on Subtract with a caption for 1.5 s before pressing. The other three still read as partial, so they are filed for another round. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** tour CLEAR, resize-fit, timeline-relink and boolean-subpart-operand PARTIAL → one fresh Sonnet agent reading frames every 1 s, this session (`TODO/done/docs-039-cold-read-gif-remainders-after-docs-038.md`); 1.5 s hover → `e2e/docs/getting-started.docs.js` diff; first pass shipped 2026-11-19 → `git log` 8e07edfd
**To Add:** `docs/media/tour.gif`
---

## 2026-11-20T15:17:22Z — WarpCad: one name for a broken step

**Post:** In WarpCad a broken step now says the same thing in History and the Inspector: the box reads "1 step is broken: Chamfer Top (+Z) 5 mm (step 3)" and both Re-link buttons are the same blue. A fresh reader still rated "one name, one colour" partial, so the remainders are filed. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** box wording and button variant → `src/components/inspector/DependentsBanner.vue`; cold read (button visibility CLEAR, one name and colour PARTIAL) → one fresh Sonnet agent shown two phone screenshots, this session; remainders → `TODO/FIND-ui-155-broken-step-box-still-partial-in-cold-read-truncation-step-number-and-the-move-above-the-marker.md`
**To Add:** `docs/media/timeline-relink.gif`
---

## 2026-11-20T16:25:00Z — WarpCad: Export says a cut left nothing

**Post:** In WarpCad, if a Subtract's cutter swallows the whole part, File > Export now says so up front: "Subtract 1" is empty, nothing is left of it. I could not reproduce the silent press that was reported (it already refused in words), so this pins that with tests and adds the early note. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** refusal and note on a 32,320-triangle scan swallowed by a Cube → `e2e/export-ui.e2e.js` "io-039" on nine projects; full unit 9975 passed; pair webkit-phone + firefox-tablet 1267 passed → `/test` runs this session
**To Add:** none
---

## 2026-11-20T20:30:00Z — WarpCad: a browser agent can see every op on the first page

**Post:** A browser agent told me WarpCad only had a cuboid and a cone. It had read page one of a paged list and stopped. A bare list_ops over WebMCP now returns every op name on one page, spheres included, and a partial page opens with "NOT complete". Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `list_ops` first-page sizes and the `primitive.cuboid`-ending page → TODO/done/ai-050 file; new specs `toolShape.spec.js`, `listOps.spec.js`, `webmcp.e2e.js` (E2E_DEV=1, chromium-laptop, webkit-tablet, firefox-laptop passed); full unit 9978 passed and pair e2e 1308 passed (this session)
**To Add:** none
---

## 2026-11-20T21:15:00Z — WarpCad: Copy setup for a browser agent

**Post:** WarpCad's Assistant now has a "Copy setup for a browser agent" button. Paste it into Claude in Chrome first, then type what you want built after it; the copied text ends with a labelled slot for your request. The docs quote the same constant, and a unit spec fails if they drift. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** button, hint line, slot → diff; docs/constant match → `src/ai/mcpPrompts.spec.js` run this session; clipboard copy and switch-off hiding → `e2e/webmcp.e2e.js` run this session on webkit-laptop, chromium-phone, chromium-tablet, firefox-laptop (clipboard read is Chromium-only)
**To Add:** none
---

## 2026-11-20T22:30:00Z — WarpCad: agents can delete bodies

**Post:** A browser agent driving WarpCad told its owner "WarpCad has no delete" and hid its discarded attempts in a scratch body. The app could delete; the agent's tools couldn't. There's now a delete_bodies tool, and Undo AI turn brings the bodies back. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** agent's report and the missing tool → `TODO/done/ai-051-agents-cannot-delete-a-body.md`; tool and Undo AI turn → `src/ai/tools/delete.spec.js` and `e2e/webmcp.e2e.js` run this session
**To Add:** none
---

## 2026-11-20T23:00:00Z — WarpCad: variables get a description

**Post:** An agent-made WarpCad project showed a variable's label as "Wall / thic / kne / ss…", one syllable per line. Two causes: variables had nowhere to say why, so the 80-char label took the reasoning, and the row squeezed the title. Variables now have a description, labels stay short, the row wraps. Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** screenshot report and two causes → `TODO/done/ui-157-variable-description-separate-from-short-label.md`; description field, 40-char write cap, Describe step → `src/core/variables.spec.js` run this session; row fixed at three viewports → `e2e/variables.e2e.js` ui-157 test run this session
**To Add:** docs/screenshots/variable-describe.png
---

## 2026-11-21T16:35:00Z — WarpCad: an agent can leave the project ready to publish as a gist

**Post:** A WarpCad agent can now finish a part ready to publish: it sets the gist's name, stages an STL and notes, and checks a readiness report. Open Share and the files are already listed under "Also include". A person still taps Publish. #CAD Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the three gaps and the existing description tool → `TODO/done/io-040-agent-leaves-the-project-ready-to-publish-as-a-gist.md`; three tools on MCP, in-app and WebMCP → `src/ai/tools/index.spec.js` and `e2e/gist-share.e2e.js` case 15, run this session (pair run 1344 passed, 0 failed)
**To Add:** docs/screenshots/share-gist-staged-by-agent.png
---

## 2026-11-22T15:20:00Z — WarpCad: a speed-up that measured as no speed-up

**Post:** I tried drawing a dense WarpCad cut from shared vertices (110k instead of 660k) to speed up a software rasteriser. 141 ms before, 144 ms after. The rasteriser's frame follows triangle count, not vertex count, so I reverted it and kept the benchmark. #WebGL Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** before and after, and 22/39/74 ms at 54k/109k/218k triangles → `bench/results/2026-11-22-render-009.md`, from the bench scripts run this session
**To Add:** none
---

## 2026-11-22T15:50:00Z — WarpCad: the worker remembers what it was already sent

**Post:** A WarpCad cut of two dense 3D models re-sent both to the background worker, which then rebuilt what it had already built to measure them. Now the worker keeps them. Click to result, median of 8 runs: 6.4 s down to 60 ms (models side by side). #Performance Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Performance #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 6,392 ms before, 60 ms after, 8 runs each, two copies of a 25-part 3MF placed side by side → `bench/results/2026-11-22-core-086.md`, from `node bench/evaluation-mainthread.mjs --only whole-model-cut` run this session
**To Add:** none
---

## 2026-11-22T16:40:00Z — WarpCad: the viewport component finally fits under 600 lines

**Post:** WarpCad's 3D viewport component had been a 964-line script that kept resisting cleanup. Three more rounds of pulling controllers into their own modules took it from 819 to 593 lines, each with its own unit tests and no behaviour change. #Refactoring Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Refactoring #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Viewport.vue script 819 to 593 lines (`awk` between the script tags), pointerGestures.js 781 to 655 (`wc -l`); 10,127 unit tests passing, nine-project e2e matrix 6,293 passed with 2 failures on an untouched longtask-budget test that passes alone → `TODO/done/ui-152-viewport-script-and-pointer-gestures-remainder.md`, `TODO/ACCEPTANCE.md`
**To Add:** none
---

## 2026-11-22T17:45:00Z — WarpCad: naming the red ghost, and a Split sheet that shows its kind

**Post:** A shown clearance in WarpCad is a red translucent body around a bolt's hole, and a fresh reader took it for a stray object. It now carries a tag in the 3D view saying it is room kept clear, not a part. The Split sheet pins its connector kind to the top on a phone, and the Align pictures got bigger. #CAD Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** a rotating e2e pair (firefox-phone + chromium-tablet) 1,314 passed, 0 failed; a cold read by a fresh agent still rated all four items partial (filed as `ui-159`) → `TODO/done/ui-153-cold-read-chrome-partials-after-ui-145.md`, `TODO/VERIFY.md`
**To Add:** none
---

## 2026-11-23T00:30:00Z — WarpCad: the axis triad is now a shaded view cube

**Post:** WarpCad's orientation gizmo is a solid grey cube again: white on top, darker below, bare in the corner. It turns with the camera; tap a face to snap to that view. Plain DOM, no second WebGL canvas. Tablet taps miss a face 2.7% (Chromium) and 0.7% (WebKit).

Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** orientation-tap spec on all nine projects, wrong-face rate from its attached measurement (150 seeded taps per face set): chromium-tablet 2.7%, webkit-tablet 0.7% → this session's run; the gizmo is DOM faces placed by `src/render/viewCube.js` → the diff
**To Add:** none
---

## 2026-11-23T02:25:00Z — WarpCad: two screenshot baselines that were 19 px stale

**Post:** Two of WarpCad's Align screenshots failed on Firefox and WebKit, taller than their baselines. I read the diff images before touching anything: the extra height was the new axis rule and mirror caption, shown whole, nothing clipped. So I refreshed the baselines, not the layout. #CAD Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** both specs 49 passed, 1 skipped on firefox-laptop + webkit-phone; the rotating pair 1,340 e2e passed, 0 failed, 10,192 unit tests → `TODO/done/testing-047-align-popover-and-help-from-align-baselines-fifteen-pixels-short-on-firefox-laptop-and-webkit-phone.md`
**To Add:** none
---

## 2026-11-23T02:50:00Z — WarpCad: one amber, not two

**Post:** A broken step in WarpCad showed an amber outlined chip on an amber-tinted row, so a cold reader saw two ambers. The chip is now filled, the same swatch in History and the Inspector, and the Inspector's box says what "broken" means under its text. The green save dot stays: the file is saved. #CAD Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** pair chromium-phone + webkit-tablet 1,363 e2e passed, 0 failed, 10,192 unit → `TODO/done/ui-160-broken-step-cold-read-remainders-after-ui-155-colour-pill-green-dot-and-rolled-back-marker.md`
**To Add:** the phone History and Inspector screenshots of a broken step
---

## 2026-11-23T03:00:00Z — WarpCad: captions that arrive with the click

**Post:** A fresh reader still could not see WarpCad's Subtract button being pressed in a docs movie. The pointer now rests on it with its caption for 1.5 s, then presses. Same for Re-link and the Fit popover. Cold read: the bolt-groove movie is clear, two others still partial. #CAD Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 24 GIFs re-recorded, docs-media guard 2/2, unit 10,192 → this session's run; cold read: 1 CLEAR, 2 PARTIAL → the fresh agent's report, remainder filed as `TODO/FIND-docs-041-cold-read-gif-remainders-after-docs-040.md`
**To Add:** none
---

## 2026-11-23T03:30:00Z — WarpCad: press, hover, zoom

**Post:** Two more WarpCad docs movies re-cut. Each toolbar press now has its caption while the pointer rests on the button, the Fit popover and the History panel are enlarged so the small text reads, and the build-up steps are captioned. A fresh reader rated the Fit movie clear. #CAD Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 12 GIFs re-recorded, docs-media guard, unit and typecheck → this session's run; cold read: Fit CLEAR, relink PARTIAL → the fresh agent's report
**To Add:** none
---

## 2026-11-23T20:40:00Z — WarpCad: the version line shows even when Help can't load

**Post:** On an iPad, WarpCad's Help showed no version line. It read Help from the network and only drew the version once the page had loaded, so a slow or failed fetch hid it. It now sits under the loading and "needs a connection" messages too. When Help is online it is still at the bottom of the page. #CAD Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** line shown in 18 of 18 web, native-online and native-offline combinations at phone, tablet and laptop on Chromium and WebKit → this session's drive; unit 10,220 passed, e2e pair chromium-laptop + firefox-phone 1,378 passed, 1 known failure (`import-3mf`) → this session's run; iPad simulator opened Help, the bottom line not read there → `TODO/VERIFY.md` build-040
**To Add:** none
---

## 2026-11-23T20:47:00Z — WarpCad: the Mac icon's cube is no longer lost in its tile

**Post:** On the Mac, WarpCad's Dock icon read small next to Chrome and Xcode. The tile was the right size, but the cube inside filled about a third of it. The cube now fills roughly three quarters of the tile, with the starburst turned down. Only the Mac icon changed. #CAD Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** cube 31% x 36% of the tile before, 69% x 79% after → `scripts/icon-svg.test.mjs` and the rendered PNG; iOS, Windows and Android icons unchanged → `git status` after `npm run icons`; built app launched and Dock captured beside Chrome and Xcode → this session; owner's own Dock re-check not yet done → `TODO/OWNER.md` M1
**To Add:** none
---

## 2026-11-23T22:30:00Z — WarpCad: the Wi-Fi switch now says why it won't turn on

**Post:** On an iPad, WarpCad's "Allow devices on this Wi-Fi" switch gave no sign of why it did nothing. Now it snaps back to off and a red line names the reason: a VPN, cellular data, a carrier address, IPv6 only, or no network, plus the addresses it saw. One bug was worse: a VPN with a 10.x address was being accepted as Wi-Fi. #CAD Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 84 Rust tests incl. 10 new for the address choice → `cargo test`; sheet specs on all 9 engine x viewport projects, 54 passed → this session's run; unit 10,223 passed → this session's run; iPad simulator booted the build but could not be tapped, so the sheet was not seen there → `TODO/VERIFY.md` ai-043; real iPad re-check → `TODO/OWNER.md` I20
**To Add:** none
---

## 2026-11-24T00:10:00Z — WarpCad: other apps on a phone now need the token to reach the MCP port

**Post:** WarpCad's live agent access listens on 127.0.0.1 so Claude Code can edit the open project. On a phone, any other app can reach that address too. On iOS and Android it now asks for the access token, like a Wi-Fi device. Macs unchanged. #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 92 Rust tests incl. loopback 401 without and 200 with the token, and 413 over 1 MiB with it → `cargo test`; sheet specs 75 passed, 6 Chromium-only skips on 9 projects → this session's run; unit 10,231 passed → this session's run; on-iPad check not done → `TODO/OWNER.md` I21
**To Add:** none
---

## 2026-11-26T20:34:20Z — WarpCad: gears take a shaft's D-flat, keyway, nut trap and set-screw hole

**Post:** WarpCad gears can now take a motor shaft's D-flat, keyway, nut trap, hub, set-screw hole and lightening holes. The body is built from its faces, not a 3D boolean, which left open edges at some gear sizes. No app UI yet. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** options on spur and worm wheel, bore shape only on bevel → diff of `src/core/kernel/recipes/gear.spur.js`, `gear.wormWheel.js`, `gear.bevel.js`; body from faces, open edges at some sizes → `src/core/kernel/shaft.js` header comment; no app UI yet → `TODO/DEFER-ui-057-gears-library-section-and-inspector.md` still deferred; unit 10,365 passed, e2e 1,368 passed, 0 failed → stored run `.todo-progress/_runs.json`
**To Add:** none
---

## 2026-11-26T21:56:51Z — WarpCad Library gains a Gears section

**Post:** Gears are in the WarpCad Library now. Drag a spur gear into the 3D view, set its teeth, module and bore in the Inspector, and read the pitch and outside diameters right there. Ring, rack, bevel and worm gears too. #CAD #WebGL #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Gears section with nine rows, drag to place → `src/core/library.js` gear ids (lines 149-157) and `TODO/done/ui-057-gears-library-section-and-inspector.md` header; teeth, module, bore in the Inspector → same TODO header and `docs/gears.md`; pitch and outside diameters read out → `src/core/gear/readouts.js`, `src/components/display/DerivedReadouts.vue`
**To Add:** none

---

## 2026-11-27T15:34:11Z — WarpCad Library gains a planetary gear set

**Post:** Planetary gear sets are in the WarpCad Library. Drag one into the 3D view and get a sun, planets, a ring and a carrier, already meshed. A planet count that doesn't fit is refused, and the Inspector says which counts do. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** sun, planets, ring and carrier placed as one meshed body → `src/core/kernel/recipes/gear.planetary.spec.js` expectClear, overlap under 1e-4 mm³ at 12 sun angles; refused and nearest count named → `src/core/gear/planetary.js` header and the negative-control spec at 12/17/46; Library row → `src/components/layout/LibraryRow.vue` and `docs/gears.md` table row; unit 10,546 passed, gears e2e 87 passed on all projects → this session's runs
**To Add:** none

---

## 2026-11-27T20:40:42Z — WarpCad gear sets export as separate closed pieces

**Post:** WarpCad exports gear pairs and planetary sets as separate closed pieces, one shell per gear. Before, export merged touching parts, so a planetary set came out as 6 shells instead of 9. The printability check uses the same shells. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** pair and set exported as one closed shell per part → `src/core/export.js` header (separateParts mark) and `TODO/done/core-088-group-export-union-leaves-open-edges.md` header; 6 shells instead of 9 at zero backlash → same TODO, Problem section, measured 2026-11-27; printability check uses the same shells → same TODO header; unit 10,573 passed, gears and export e2e 276 passed on all projects → this session's runs
**To Add:** none

---

## 2026-11-27T23:15:07Z — WarpCad merged and holed gear sets export separate shells

**Post:** Gear sets that were merged or given a hole exported open edges. Parts that overlap nothing are now separate shells: a pair beside a cube went from 103 open edges to 0 at exact corners. Five exports sliced in CuraEngine with no warning. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** merged or holed set exported open edges before the fix → `TODO/done/core-089-merged-gear-assembly-exports-open-edges.md` Problem section; parts that overlap nothing are separate shells → `src/core/export.js` header (clearSets rule), staged diff; pair beside a cube 103 → 0 open edges at exact corners → this session's STL byte count (no TODO row records it, re-measure before reuse); five exports sliced in CuraEngine with no warning → `TODO/VERIFY.md` core-089 row 1 (CuraEngine 5.13.0)
**To Add:** none

## 2026-11-28T20:38:19Z — WarpCad herringbone gears take a relief groove

**Post:** WarpCad herringbone gears can take a relief groove at mid-thickness, cut back to the root circle so a cutter can run out. It is built from the gear's own faces: a 3D boolean left open edges on 17 to 19 of 48 test gears. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** groove cuts teeth to the root circle at mid-thickness → `src/core/kernel/groove.js` header and `docs/gears.md` diff; boolean left open edges on 17 to 19 of 48 gears → `groove.js` header (prototype this session); built from faces, neighbours close by construction → `groove.js` header; set in the project file, Inspector Groove width → `docs/gears.md` diff and `e2e/gears.e2e.js` new test
**To Add:** none

## 2026-11-28T22:23:01Z — WarpCad bevel gears take a hub, set screw and nut trap

**Post:** Bevel gears in WarpCad now take a sized hub, a set screw and a nut trap, like spur gears. They're built into the tapered body with no 3D boolean, and the mesh came out closed in tests at 12, 30, 60 and 120 teeth. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** bevel takes a hub, set screw and nut trap, as spur gears could → staged diff (`src/core/kernel/recipes/gear.bevel.js`, `src/core/gear/hub.js`); features cut into the taper with no boolean step → `gear.bevel.js` header (measured open edges on a boolean cut while building this); closed-solid check 12 to 120 teeth at Draft and Print → `gear.bevel.shaft.spec.js`, unit run 2026-11-28 22:02 UTC (stamp check)
**To Add:** none

---

## 2026-11-28T23:36:00Z — WarpCad helical thread rod, hole cutter and nut

**Post:** WarpCad's kernel can now build helical threads: external rods, tapped-hole cutters and nuts. A block minus an M6 rod exported with no open edges. Not in the Library yet. Some block-minus-thread settings still export open. #CAD #WebGL #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** kernel builds thread rod, hole cutter and nut, no UI → `TODO/done/core-074-thread-geometry-recipes.md` retirement note ("None has `ui`"); block minus M6 rod, no open edges, production build, laptop Chromium and tablet WebKit → this session's driven run; some block-minus-thread settings open → `TODO/FIND-core-091-subtracting-a-thread-leaves-open-edges.md` Problem section (21 of 80, measured 2026-11-28)
**To Add:** none

## 2026-11-28T23:44:41Z — WarpCad keeps STEP import parked, points STEP users at step23mf

**Post:** WarpCad looked again at reading STEP files in the browser and kept it parked. The converter npx @warpcad/step23mf already keeps part names, so a new task will point the app's STEP refusal at it. Filed, not built. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [step23mf](https://github.com/WarpCad/step23mf) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** io-025 kept parked by the owner on 2026-11-28, no new dependency → `TODO/DEFER-io-025-read-step-directly.md` 2026-11-28 section; step23mf keeps part names → same file, "lost names" paragraph; step23mf is 1.0.0, MIT → `TODO/FIND-io-042-step-refusal-points-to-step23mf.md` Problem section; io-042 filed, not built, no code changed → `TODO/FIND-io-042-…` and the ROADMAP 2026-11-28 decision line, `git diff --stat` (TODO and chat files only)
**To Add:** none

---
## 2026-11-29T01:55:46Z — WarpCad meshes two gears from the Operations toolbar

**Post:** WarpCad can mesh two gears now. Select two gears, run Mesh, and the second one moves into mesh at the right centre distance and tooth phase. One Undo puts it back. Bevel and worm gears get a reason instead of a move. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Mesh button beside Align, shown once a gear exists → `src/components/viewport/OperationsToolbar.vue` diff (meshShown); second-picked gear moves onto the first at centre distance and tooth phase, one record → `src/core/gear/meshOperation.js` header and `TODO/done/ui-058-gear-mesh-operation.md` Goal; one Undo restores the drop position → hand drive of the docs example, production build, this session (caller-reported); bevel and worm refused with a reason → `meshOperation.js` NOT_YET table (lines 118 to 122)
**To Add:** none

---


## 2026-11-29T02:56:14Z — WarpCad's Library gets Threads (ui-080)

**Post:** WarpCad's Library has Threads now: a threaded rod, a hole cutter, a nut, and a rod with its matching hole. Drag one in, set its size in the Inspector. Known gap: a block cut by a thread can export with open edges at the default clearance. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Threads section, four rows, drag-to-place → `src/core/library.js` diff (ROW_ORDER, SECTION_DEFINITIONS); `src/core/thread/catalogue.spec.js` "lists the four thread parts"; Inspector fields and size/diameter/pitch consistency → `src/core/thread/catalogue.js`; cutter 0.15 mm default clearance → `src/core/thread/catalogue.js` (DEFAULT_CLEARANCE_MM via profile.js); open edges, M8 at 0.15 mm leaves 3, 0.2 mm leaves 0 → `TODO/FIND-core-091-subtracting-a-thread-leaves-open-edges.md` (measured); workaround documented → `docs/threads.md` "One thing to check before printing"; unit 11006 passed, 0 failed → `.todo-progress/_runs.json` unit record (2026-11-29T02:32:44Z); e2e run, 1438 passed, 0 failed → `_runs.json` e2e record (2026-11-29T02:54:07Z); production-build scripted drives, laptop and phone viewport → this session
**To Add:** none

---


## 2026-11-29T03:14:51Z — The Assistant stops sending strict tool schemas (ai-052)

**Post:** WarpCad's Assistant no longer asks Anthropic to enforce strict tool schemas. The registry was past the API's documented per-request limits, so a real turn would likely have been refused. WarpCad's own check still runs on every call. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** no tool sent `strict: true` → `src/ai/client.js` diff (buildRequest), `client.spec.js` "sends tools sorted by name, not strict"; the documented limits (20 strict tools, 24 optional parameters, 16 union parameters) → `docs/decisions/ai-partner.md` amendment in this diff, structured-outputs page read 2026-11-28 (caller-reported); "would likely have been refused" is not confirmed against the live API → `TODO/OWNER.md` Z18; local check refuses inherited names → `src/ai/tools/schema.js` diff and `schema.spec.js` new case; production build with API stubbed, no strict tool sent, retry made the cube, Undo removed it → this session (caller-reported)
**To Add:** none

---


## 2026-11-29T04:13:35Z — WarpCad's Assistant stops calling gear teeth millimetres (ai-053)

**Post:** WarpCad's AI assistant described a gear's tooth count as millimetres. It now reads a count as a whole number, and takes each unit from the gear's own parameter schema. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** count described as a whole number, not millimetres → `src/ai/tools/schema.js` diff (`unitSentence`, `registryEnumsOf`); the two new `schema.spec.js` cases read "Teeth, in millimetres." before the fix and pass after → test output this session (caller-reported); `vitest run src/ai` 883/883 passed → test output this session (caller-reported); input check unchanged, counts keep JSON type `number` → `schema.js` diff
**To Add:** none

---

## 2026-11-29T05:09:16Z — The assistant can now change a placed gear's herringbone and groove (ai-054)

**Post:** WarpCad's assistant could make a herringbone gear, but not turn a placed gear into one. Now tooth style, hand and relief groove change in place, as do a thread's pitch and a cube's corner radius. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** could make a herringbone gear but not turn a placed one into one → `TODO/done/ai-054-agent-set-params-cannot-reach-gear-tooth-style.md` Problem section; tooth style, hand, groove, thread pitch and corner radius change in place → `src/ai/tools/params.spec.js` tests, green in this session's full unit run
**To Add:** none

---

## 2026-11-29T15:30:45Z — MCP tools can set a gear's hub and set screw (ai-055)

**Post:** WarpCad's MCP tools can now give a gear a hub, a set screw, a keyway or lightening holes, and remove any of them with null. One Claude Code run added a hub and an M3 screw in a single call. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** hub, set screw, keyway and lightening holes settable and removable with null → `src/ai/tools/params.js` and `schema.js` diffs (`GEAR_FEATURE_SCHEMAS`, null handling); one Claude Code run over MCP added a 20 mm hub and an M3 set screw in one `set_params` call, and removed both with one `null` call → real Claude Code drive this session (caller-reported); unit tests for these paths green in this session's full unit run (11035 passed) → test output this session (caller-reported)
**To Add:** none

---

## 2026-11-29T17:46:24Z — Gear caps close in the export when a hole or union runs through them (core-090)

**Post:** A hole or union through a gear's cap could leave strips under 10 µm in WarpCad's export. For a gear pair with a hole, open edges at a 10 µm weld went from 48 to 0, and the bounding box is unchanged to the bit. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** strips on caps, box corners treated as fixed → `src/core/kernel/flatFaces.js` diff, module comment "On the bounding box"; hole in a gear pair 0 / 0 / 48 → 0 / 0 / 0 open edges, bit for bit / 1 µm / 10 µm → `src/core/export.spec.js` comment and the session's unit run (11041 passed); bounding box bit-identical → new export.spec case, unit run this session
**To Add:** none

---

## 2026-11-29T19:34:45Z — A block minus a thread no longer exports with open edges (core-091)

**Post:** Subtracting a thread from a block could export a mesh with open edges. An M6 hole in a 16×16×10 mm block had 9 in its STL. Now STL, OBJ and glTF all read 0, even at a 10 µm weld. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 9 open edges before → TODO/done/core-091-subtracting-a-thread-leaves-open-edges.md Problem section (9 open edges, 59,919 triangles); 0 unmatched in STL, OBJ and glTF at exact, 1 µm and 10 µm after → app drive this session, production build, Chromium 1440x900 and WebKit 820x1180 (caller-reported, 59,660 triangles); cause and closeLeftoverLoops → TODO/done/core-091 Shipped section and the watertight.js diff
**To Add:** none
---

## 2026-11-29T21:22:57Z — Corners stop reading as thin walls in the print check (core-093)

**Post:** The print check flagged five 0.01 mm walls on every helical gear. They were the sloped teeth meeting the end faces: corners a nozzle can fill, not thin walls. Those corners now pass, and knife edges still get flagged. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** sloped flank meets an end face, ray leaves through the other face at about 66° → `TODO/done/core-093-print-check-reports-thin-walls-on-every-helical-gear.md` "What shipped" note and the staged `measure.js` diff; 0.0052 mm and five thin spots on a 24-tooth, 25° helix gear before the fix, none after (thinnest 2.43 mm) → measurement run this session; corners the nozzle fills → `CORNER_COS` comment in the staged `measure.js` diff (38.9°)
**To Add:** none


---

## 2026-11-29T22:14:05Z — Print-in-place and bolted hinges in the kernel (TODO/core-095)

**Post:** WarpCad's kernel now has butt hinges and clevis pivots. Each prints in place with a captive pin or bolts together with real hardware, from one resolver that derives every dimension. The UI comes next. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two ops, hinge.butt and hinge.clevis, with print-in-place pin, bolt or bought rod → staged `src/core/kernel/recipes/hinge.butt.js`, `hinge.clevis.js`, `hinge.common.js`; one resolver derives the dimensions → staged `src/core/hinge/dimensions.js`; each pin and nut style closed (0 open edges) → `hinge.butt.spec.js` open-edge assertions, unit run 11228 passed, 0 failed (`.todo-progress/_runs.json`, fingerprint ddd1b8a8); Library and Inspector not yet built → `TODO/done/core-095-...md` retirement note, `TODO/FIND-ui-165-...md`
**To Add:** none

---

## 2026-11-29T23:04:22Z — Hinges in the Library and Inspector (TODO/ui-165)

**Post:** WarpCad's Library now has a Hinges section: a butt hinge and a clevis pivot, each print-in-place or bolted. Drag one into the view and its fields show in the Inspector. A bolted clevis's readout names the bolt: M5 × 20 for the default stack. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Hinges section with a butt hinge and a clevis pivot, each with a Pin choice (print-in-place or bolted) → staged `src/core/library.js` and `src/core/hinge/catalogue.js` (`HINGE_UI`), `src/core/hinge/ui.spec.js`; drag places a hinge, fields in the Inspector → staged `e2e/hinges.e2e.js` (45/45 on nine projects, this session); M5 × 20 default readout → `src/core/hinge/ui.spec.js` assertion `M5 × 20 (needs ≥ 19.6 mm)`, and the hand drive in a production build this session (caller-reported)
**To Add:** none

---

## 2026-12-02T18:32:07Z — Name a gist's README after its project (TODO/io-043)

**Post:** Save a few WarpCad projects as gists and they all showed up as README.md. Now each README is named after its project, like phone-stand.md. Tested against a fake GitHub so far; the real one is next. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** several projects saved as gists all appear as README.md → owner's report, quoted in `TODO/done/io-043-gist-readme-named-after-the-project.md` "Problem" (not confirmed on GitHub); README is `<stem>.md`, e.g. phone-stand.md → staged `src/core/gistLink.js` (`gistReadmeFileName`); Update removes the old generated README in the same call, a person's README is left → staged `src/stores/gistPublish.js` and `src/storage/gistBackend.js`, gist specs 68/68 on four projects (test output this session); real GitHub not checked, no gist created → `TODO/VERIFY.md` io-043 row and `TODO/OWNER.md` M28
**To Add:** none

---

## 2026-12-02T19:14:21Z — Export STLs from the shared view (TODO/ui-166)

**Post:** A WarpCad gist or shared link now has an Export STL button. Tick the parts you want, keep the print resolution, and download without making a copy of the project. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Export STL button opens a sheet with parts, resolution (Print default) and file choices → diff: `src/components/layout/SharedExportSheet.vue`, `SharedView.vue`; export reads the shared model, not the visitor's project → diff: `src/stores/sharedExport.js`, `src/stores/share.js`; TODO/ui-166 Interaction model; typecheck passed and unit 11316/11316 (test output, 2026-12-02); e2e pair run 1490 passed, 1 failed (testing-048 on webkit-laptop, `TODO/FIND-testing-048-...md`); not tested on a real iPhone → `TODO/VERIFY.md` ui-166 row, `TODO/OWNER.md` I22
**To Add:** none

---

## 2026-12-02T20:35:52Z — Planetary gear neck cases close open STL edges (TODO/core-094)

**Post:** WarpCad's planetary gear cuts left open edges in STL exports. The fix handles three neck cases. One planetary placement now has zero open edges at every weld tested; the other has 12 at 10 µm. Sliced in CuraEngine, no warnings. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** planetary gear cuts left open edges in STL exports → `TODO/done/core-094-turned-gear-cuts-leave-open-edges.md` and the staged FIND table; three neck cases fixed → staged `src/core/kernel/flatFaces.js` (`spliceAtSharedCorner`, `cutSharedRuns`, `foldsNeighbour`); planetary 89.1,0,86.8 0/0/12 and 0,0,268.2 0/0/0 at exact/1 µm/10 µm → caller-supplied STL measurement, HEAD before and after, this session; sliced in CuraEngine with no warnings → caller-supplied CuraEngine 5.13.0 run, this session, no physical print
**To Add:** none

---

## 2026-12-02T22:13:30Z — Re-run the thread-cut sliver cleanup after a cap closes (TODO/core-096)

**Post:** A WarpCad thread cut that a slicer flagged for overlapping faces now logs 12 of those lines, down from 238 in CuraEngine 5.13. 16 of 83 test cuts still warn. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** M4 square left rod 238 → 12 overlap lines in CuraEngine 5.13.0 → caller-supplied run this session on the 83 cuts; the cleanup ran before the cap closed → diff `src/core/kernel/watertight.js` (comment and the second `cleanFlatFaces` call); 16 of 83 still warn, causes pinned in `watertightThreadCut.spec.js` → caller-supplied run, this session; no cut logs disconnected faces → caller-supplied CuraEngine run, this session; Cura window and printing not checked → `TODO/OWNER.md` M29
**To Add:** none

## 2026-12-02T22:39:01Z — Turn the captive hinge pin half a facet so flush bodies union closed (TODO/core-097)

**Post:** A WarpCad hinge flush against a body used to union with open edges: its round pin touched the body along one line. The pin is now turned half a facet, clearing by about 4 µm. The test STL has no open edges, and CuraEngine raised no mesh warning. Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** open edges in the kernel's union, pin touching the body along a line → `TODO/FIND-core-097-body-flush-with-a-hinge-leaf-face-leaves-open-edges.md` (moved to `TODO/done/`), staged; pin turned half a facet, about 4.3 µm clear → staged diff `src/core/kernel/recipes/hinge.common.js` (`pinTurn`) and `hinge.butt.spec.js` (asserts clearance above 4e-3 mm); no open edges in the test STL, 2,098 triangles → caller-supplied run this session, recorded in staged `TODO/ACCEPTANCE.md` scenario 11; CuraEngine raised no mesh warning → same run, this session; not printed → caller-supplied, no print
**To Add:** none

## 2026-12-03T04:09:14Z — Hinge between: hinge two selected bodies in one step (TODO/core-098)

**Post:** WarpCad can now hinge two shapes in one step. Select both, press Hinge between, tap the edge where they meet, and press Hinge: both shapes are cut and joined to it. One Undo gives both back. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two shapes, Hinge between, tap the edge, hinge placed, both cut and joined → staged `docs/hinges.md` Example 3 steps 2 to 5 and staged `src/core/hinge/between.js` records; one Undo gives both back → `TODO/done/core-098-hinge-between-two-selected-bodies.md` ("one undoable step") and staged `e2e/hinges.e2e.js` test "Hinge between: two touching boxes…", passed in the caller-supplied e2e run this session (only failure was the import-3mf test)
**To Add:** screenshot of the Hinge between panel, `docs/screenshots/hinges-between.png` (staged)

## 2026-12-03T15:33:00Z — Turned and tilted gear cuts export closed (TODO/core-099)

**Post:** Five turned or tilted gear cuts in WarpCad (2 mm hole) had up to 18 open edges when a reader welded them at 10 µm. Now every one reads 0 at exact corners, 1 µm and 10 µm. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** five gears, 2 mm hole, before 0/0/12, 0/2/18, 0/4/4, 0/0/6, 0/0/6 → before column in staged `src/core/export.spec.js` (core-094 block); after 0/0/0 on all five at exact, 1 µm and 10 µm welds → caller-supplied test run this session, the same spec; bounding box identical and volume within 1e-5 → same run, staged spec assertions
**To Add:** none

## 2026-12-03T16:26:05Z — M4 to M8 thread cuts stop drawing a slicer warning (TODO/core-100)

**Post:** Thread cuts in WarpCad drew a slicer warning at M4 to M8: their rows sat 14.6 to 26 µm apart, under CuraEngine's 30 µm weld. Default M4 to M8 coarse threads now keep rows over 31 µm apart. Of 83 test cuts, 16 warned before and 1 after. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** rows 14.6 to 26 µm at 48 a turn → `TODO/done/core-100-small-threads-fold-at-a-slicers-weld.md` shipped note and `src/core/kernel/thread.js` cost table; 31 µm row floor and 30 µm weld → `src/core/thread/profile.js` `MIN_ROW_GAP_MM` doc; 16 warned before, 1 after, of 83 cuts → same TODO shipped note (CuraEngine 5.13.0, measured 2026-12-03 this session); "coarse" means M4 to M8 defaults only → `defaultSegmentsPerTurn` doc (M1 and M3 to M5 fine pitches still fold)
**To Add:** none

## 2026-12-03T17:04:50Z — A centred hinge with a body under its knuckles exports closed (TODO/core-101)

**Post:** A body joined under a centred WarpCad hinge, then cut by its keep-out, was left with an open edge. The cause was a row of knuckle corners lying on the body's edge. The knuckles now turn half a facet, and it reads closed. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** four faces on one line, knuckle corners on the body's top front edge, keep-out ends cut the line short → `TODO/done/core-101-centred-hinge-keep-out-leaves-one-open-edge.md` shipped note; half-facet turn, 8.6 µm clear → `src/core/kernel/recipes/hinge.butt.js` comment and `hinge.butt.spec.js` core-101 block (targeted 201 hinge tests passed this session); 0 open edges → same spec, plus `TODO/ACCEPTANCE.md` 2026-12-03 16:57 UTC scenario 11 steps 3-5 run (2,278 triangles, 0 edges at 0.01 µm, 1 µm, 30 µm)
**To Add:** none

## 2026-12-03T19:24:40Z — dense-cut click timing test stops counting a browser stall (TODO/testing-048)

**Post:** A WarpCad timing test counted a browser pause as the click. Under load, a stall about a second after the cut reached the worker fell inside a 1.5 s window. It now closes 250 ms after the job is posted, and the click reads 0 to 10 ms. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** fixed 1.5 s window now closes 250 ms after the job is posted → `e2e/support/mainThreadReadings.js` (CLICK_SETTLE_MS) in this commit; 12 of 21 loaded click readings 70 to 171 ms, a gap 1.0 to 1.7 s after the click → 2026-12-03 test output, 21 copies run 7 at a time, before the fix; 0 of 21 with the job withheld → same run; 42 stressed readings 0 to 10 ms and ten pair runs 9 to 10 ms → 2026-12-03 test output after the fix, and `TODO/done/testing-048-dense-cut-click-budget-fails-under-load.md`; click 0 to 11 ms overall → same outputs and the alone run (9 to 11 ms)
**To Add:** none

## 2026-12-03T20:01:31Z — a flush body no longer keeps a sliver under the hinge pin (TODO/core-102)

**Post:** Flush hinge bodies in WarpCad kept a sliver under the captive pin. The keep-out spared the pin plus half the clearance, leaving a crescent. It now spares the pin exactly. Both boolean orders are tested, and the slice came out clean. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** keep-out spared pin plus half the clearance (2.2 mm radius) → `src/core/kernel/recipes/hinge.common.js` before this commit; 0.72 mm³ per B knuckle at body top −2 before the fix → figures in the `hinge.butt.spec.js` core-102 comment, measured this session; none after, 0 open edges, one piece, both orders → same spec, run in the stored unit pass (2026-12-03 19:44 UTC); CuraEngine slice with no overlapping or disconnected faces → `TODO/ACCEPTANCE.md` scenario 11 run, 2026-12-03 20:01 UTC
**To Add:** none

## 2026-12-03T20:29:16Z — Right-hand thread crests rounded (TODO/core-103)

**Post:** Right-hand M4 thread crests dipped 81 µm inside their round, about four times a left hand's. Wall quads now split on the diagonal each hand needs: right-hand M4 is 20 µm, M6 14.5 µm. CuraEngine still warns on 1 of 83 test cuts, as before. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** right-hand M4 crest 81 µm inside round, about 4x a left hand (80.8 vs 20.4 µm in the implementer's measurement run, this session; the same figures in the `thread.js` comment in the diff) → implementer's measurement run, 2026-12-03; M4 20 µm and M6 14.5 µm after the change → same run; CuraEngine 5.13.0 logs overlapping faces on 1 of 83 cuts before and after → all-83 slice run, 2026-12-03 (this session)
**To Add:** none

## 2026-12-03T21:00:54Z — side B's knuckles turn with the pose, so a body under them closes (TODO/core-104)

**Post:** A hinge's side B knuckles left an open edge on a body tucked under them at 90°. They now turn with the pose, so a flat facet sits lowest. That 90° case went from 2 open edges to 0, and 51 variant poses in a sweep went to 0, none worse. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 2 open edges at 90° before the fix, 0 after → new spec cases in `src/core/kernel/recipes/hinge.butt.spec.js` (8 new tests failed before, pass after; TODO/core-104 text records the 2); 51 variant-pose readings to 0, none worse → sweep script run this session; flat facet 8.6 µm clear → `hinge.butt.js` `turnOf` comment in the diff
**To Add:** none

## 2026-12-03T21:28:49Z — A posed clevis tang turns with the pose, so a body under it closes (TODO/core-105)

**Post:** A clevis tang left an open edge in a body under it at 90°. Its disc now turns with the pose, like the butt hinge's side B. Sweep of 231 readings: 95 with an open edge, now 2, none worse. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** rod clevis at 90° left 1 open edge, four faces sharing y = 0, z = −6 → TODO/done/core-105 text; 231 readings, 95 open to 2, none worse → TODO/done/core-105 text (sweep run this session); the tang turns as side B does → `sideBTurnDeg` in the diff of `hinge.common.js`, `hinge.clevis.js`, `hinge.butt.js`
**To Add:** none

## 2026-12-03T21:48:24Z — A baseless clevis's tang block starts behind the axis, so a body under it closes at ±180° (TODO/core-106)

**Post:** A baseless clevis left an open edge in a body under its tang at ±180°, and the export repair could not close it. The tang block now starts one disc sagitta behind the axis, so it overlaps the body. Sweep of 228 readings: 8 open before, 0 after. Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [Docs](https://app.warpcad.com/help/) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** four faces met on y = 0, z = −7.5 at ±180° → face inspection this session; 16 µm sagitta, R(1 − cos(π/48)) at R = 7.5 → arithmetic on the diff's code, run this session; sweep of 228 readings, 8 open before, 0 after → sweep run this session; only the baseless clevis reaches ±180° → session facts this session
**To Add:** none

## 2026-12-03T22:22:39Z — Four drifted docs screenshots re-recorded; the tolerance that let them drift gets tightened (TODO/docs-042)

**Post:** Four docs screenshots had drifted from the app. Each diff was an intended change, so eight PNGs were re-recorded. A 1% pixel tolerance let one new button pass unnoticed, so tightening it is the next docs task. #CAD #WebGL Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** four drifted stills, all intended changes → TODO/done/docs-042-four-docs-stills-drifted-from-the-app.md "What shipped"; eight PNGs re-recorded → staged diff, 8 PNG files under docs/screenshots/; 1% tolerance = 12,960 px of a 1440x900 still → arithmetic on the ratio in TODO/FIND-docs-043-stale-docs-stills-pass-under-the-tolerance.md; docs:screenshots 330 passed, 690 skipped, none failed → run this session
**To Add:** none

## 2026-12-03T23:26:02Z — Docs screenshot tolerance tightened to 50 pixels; 263 stale stills re-recorded (TODO/docs-043)

**Post:** Docs screenshots were passing while they were out of date. A 1% pixel tolerance let a whole new button through, so the check now allows 50 changed pixels, and 263 stills were re-recorded. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 1% of a 1440x900 still = 12,960 px → arithmetic on the old ratio (MAX_DIFF_PIXEL_RATIO 0.01 in e2e/docs/support.js, staged diff); new limit 50 px at threshold 0.05 → staged diff, e2e/docs/support.js; a new button passed the old check → TODO/done/docs-043 "Problem" and "What shipped"; 263 PNG stills re-recorded → staged diff, 263 PNG files under docs/screenshots/; docs:screenshots passed twice in a row at the final tolerance → TODO/done/docs-043 "Testing" (recorded by the docs-043 session, not re-run for this commit)
**To Add:** none

## 2026-12-04T00:03:20Z — Page-load timings recorded in stages and sent to Sentry as metrics (TODO/perf-007)

**Post:** WarpCad now times each page load in stages: first byte, first paint, and the 3D view's first frame, shown in DevTools as warpcad:load:*. The hosted build will send them to Sentry once deployed, using a fixed list of names and attributes. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** stages first byte, first paint, first frame → LOAD_STAGES in src/core/loadMetrics.js (staged diff); warpcad:load:* entries in DevTools → LOAD_MARK_PREFIX in src/loadTimings.js (staged diff), e2e/load-timings.e2e.js 9/9 on all nine projects this session; fixed list of names and attributes → src/core/loadMetrics.js and scrubMetric in src/core/errorReporting.js (staged diff); not yet deployed → TODO/done/perf-007 "What shipped" ("No deploy has happened")
**To Add:** none

## 2026-12-04T02:01:22Z — Open design-intent note toggle shows its accent again (TODO/ui-167)

**Post:** WarpCad's History panel highlights the design-intent note icon again while its note is open, so you can see which step is showing its reason. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** open toggle takes the accent again → `expanded` prop and `icon-button--active` in src/components/controls/IconButton.vue (staged diff); row uses it → src/components/timeline/TimelineRow.vue (staged diff); accent kept under the pointer → `.icon-button--expanded` hover rule in IconButton.vue (staged diff); the highlight was dropped on purpose → git log 47264b17; filed by docs-043 → TODO/done/ui-167-open-intent-toggle-lost-its-highlight.md
**To Add:** none

## 2026-12-04T02:28:46Z — Box-select no longer turns the camera (TODO/ui-168)

**Post:** WarpCad's box-select no longer turns the camera. The first pixels of a drag used to orbit the view before the selection box appeared. Now it holds still for a box, and an orbit or pan catches up from the press point. #CAD #WebGL Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** no camera motion while the press is undecided, and the deciding move applies the travel from the press point → `applyDrag` call sites and `settledThisMove` in src/render/pointerGestures.js (staged diff); the orbit before the box appeared → TODO/done/ui-168-box-select-nudges-the-camera.md "Problem"; unit block and e2e spec → src/render/pointerGestures.spec.js and e2e/box-select-camera.e2e.js (staged diff); box-select-camera, selection-inspector and viewport-scaffold on all nine projects, 379 passed, 0 failed, 26 skipped → this session's run
**To Add:** none

## 2026-12-04T03:03:47Z — Load timings name the browser engine (TODO/perf-008)

**Post:** From the next release, WarpCad's load timings name the browser engine with each reading: chromium, firefox, webkit or unknown. The app sends that one word, never the user agent string. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** each timing carries a browser word → `browser` attribute from `browserEngine` in src/loadTimings.js (staged diff); the word is one of chromium, firefox, webkit, unknown → `LOAD_ATTRIBUTES.browser` in src/core/loadMetrics.js (staged diff); the user agent string is not sent → "never the user agent itself" test in src/loadTimings.spec.js and the wire spec in src/core/loadMetrics.wire.spec.js (staged diff)
**To Add:** none

## 2026-12-04T21:30:26Z — Install fix: Storybook aligned, dependencies pinned

**Post:** A fresh npm install of WarpCad failed with ERESOLVE: Storybook 11.0.0 was pinned, but its Vite plugin needs 11.0.2. Storybook is now 11.0.2, the lockfile is regenerated, and TypeScript and Playwright stay on versions that work. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** npm install ERESOLVE, storybook 11.0.0 against a plugin needing storybook ^11.0.2 → error pasted by the user this session; storybook 11.0.2 and @storybook/vue3-vite 11.0.2 → package.json diff (staged); TypeScript and Playwright held → .ncurc.cjs reject list and its comments (staged); lockfile regenerated → package-lock.json diff (staged); typecheck passes → this session's run; unit suite 11525 passed, 0 failed → this session's run
**To Add:** none

## 2026-12-04T21:56:13Z — STEP refusal names step23mf; dropped STEP goes to the importer

**Post:** STEP files are still not read inside WarpCad. A .step or .stp that is picked or dropped now gets a line naming npx @warpcad/step23mf, which converts it to 3MF with its part names. The Adafruit Feather example comes out as 45 parts. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** STEP refusal names npx @warpcad/step23mf → STEP_REFUSAL in src/io/meshFormats/index.js (staged diff); dropped .step goes to the importer, not the Assistant → src/composables/useImageDrop.js and useImageDrop.spec.js (staged diff), unit run 2026-12-04T21:44:49Z passed in full; the old drop path opened the Assistant key dialog → TODO/done/io-042-step-refusal-points-to-step23mf.md; converter keeps part names → app reads ESP-12E on the Feather import, TODO/done/io-042-step-refusal-points-to-step23mf.md; Feather converts to 45 parts → step23mf 1.0.0 output "wrote feather.3mf (45 part(s), 5 color(s))", this session; STEP still not read in the app → TODO/ROADMAP.md (io-025 parked)
**To Add:** none

## 2026-12-04T22:23:34Z — Assistant edit-while-working test holds its scripted reply (TODO/testing-049)

**Post:** WarpCad's Assistant can take edits while it replies. The end-to-end test for that raced the reply, so it now holds the scripted reply open until its edit is in. 20 repeats on two browser projects: 360 passed, 0 failed. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** three ai-017 tests edit during a scripted turn and relied on delayMs → TODO/done/testing-049-ai-conflict-test-races-the-scripted-turn.md "Problem" and e2e/ai-scripted.e2e.js (staged diff); hold flag holds a reply until cleared → src/ai/providers/scripted.js (staged diff); the working chip shows before the turn forks → TROUBLESHOOTING.md 2026-12-04 entry; 360 passed, 0 failed, 40 skipped at E2E_DEV=1 --repeat-each=20 on chromium-tablet and webkit-laptop → this session's run; unit 11529 passed, 0 failed → this session's run
**To Add:** none

## 2026-12-04T23:50:48Z — Dense-cut landing timed without the frame (TODO/testing-050)

**Post:** WarpCad's dense 3MF cut test failed its landing timing under load. The app's own work took 30 to 60 ms, and the slow part was a software GPU frame. The test now skips that draw while it times the landing. The app did not get faster. #CAD #WebGL Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** test failed its 90 ms landing bound on chromium-laptop under a pair run → TODO/done/testing-050-dense-cut-landing-budget-fails-under-load.md "What shipped" and the finding's Problem section; app's own task 30 ms alone, up to 60 ms with seven copies, and frame 55 ms alone, 60 to 150 ms loaded, waiting on the software GPU process → Chromium trace, 2026-12-04 (done file, "What shipped"); test now skips clear and draw calls from the landing and asserts draws were skipped → e2e/import-3mf.e2e.js (staged diff); the app did not get faster → diff only (one test file changed, no src/ change); 90 ms bound unchanged → e2e/import-3mf.e2e.js (staged diff)
**To Add:** none

## 2026-12-05T00:32:24Z — Changed-files test scope runs its related tests (TODO/testing-051)

**Post:** WarpCad's changed-files test scope ran no tests and exited 0: `npm run test:unit -- related <file>` read "related" as a file-name filter. The documented command now runs the related specs: 283 test files for two kernel modules. #CAD #WebGL Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the old command ran no tests and exited 0 (2026-12-03 output: "No test files found, exiting with code 0" for src/core/kernel/thread.js) → TODO/done/testing-051-related-tests-command-runs-nothing.md "Problem"; "related" read as a file-name filter under test:unit = vitest run → same file, "Problem"; the documented command now runs the related specs, 283 test files for thread.js and watertight.js → this session's run (283 files, 7,179 tests, all passed, stored partial), also TODO/done/testing-051 "What shipped"
**To Add:** none


## 2026-12-05T00:53:26Z — Gear export test gets a 20 s budget (TODO/testing-052)

**Post:** A gear export test that hit its 5 s timeout on a loaded Mac now has 20 s, as do slow tests in five other spec files. Timed one file at a time, 41 tests in 15 files took over 1 s. Test-only change. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** gear export test timed out at the 5 s default in full unit runs at load average 58 to 62 (2026-12-03) → TODO/done/testing-052 "Problem"; six spec files now have a 20 s timeout → git diff of this commit; 41 tests in 15 files over 1 s with file parallelism off → TODO/done/testing-052 "What shipped" (this session's measurement); 11,543 of 11,543 unit tests passed → this session's run
**To Add:** none

## 2026-12-05T01:42:16Z — Move arrow shadow no longer draws a box in Firefox tests (TODO/testing-053)

**Post:** A WarpCad pixel test kept tripping on Firefox. The render wasn't stale: in Playwright's Firefox, a CSS drop-shadow on an upright SVG arrow shaft drew a grey box beside it, though not in every shot. One shadow on the arrow's group fixed it. #SVG #CAD Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #SVG #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Subtract left nothing stale, canvas differed by 0 px in three failing copies (81, 137, 198 px in the overlay view) -> this session's firefox-tablet repro, 2026-12-05, and TODO/done/testing-053 "What shipped"; box drawn by Playwright Firefox 157 from the CSS drop-shadow on the Z shaft line -> this session's probe (no box with the shaft filter off) and playwright-core browsers.json; 266 of 280 redraw pictures before, 0 of 280 with the shadow on the group -> this session's probe, 14 copies x 20 redraws, firefox-tablet; test failed when its two pictures disagreed -> saved failing pictures; 40 px limit unchanged -> diff; mutation skipping the redraw still fails (2949 to 6139 px, 3 of 3) -> this session's mutation run; desktop Firefox on screen not checked -> TODO/OWNER.md M30
**To Add:** a crop of the box beside the arrow, before and after

## 2026-12-05T02:47:02Z — Documentation stills pass again after a browser update (TODO/docs-044)

**Post:** 40 WarpCad docs screenshot tests were failing. 38 came from a Playwright update that moved headless Chromium from 153 to 156, which draws <select> differently. 2 pictured the release number. Re-recorded, number pinned. Built with Claude Code, reviewed by me. #Playwright #OpenSource
**Links:** none
**Hashtags:** #Playwright #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 40 failed, 290 passed -> this session's docs:screenshots run on 430fec44; 38 over the limit from the browser alone -> run0 vs ab153 pixel counts above (69 px of arrows on the 3 shared stills), 35 passing on 153, TODO/done/testing-053; Playwright 1.63.0 to 1.64.1 -> package-lock.json at 2cb79c97 and HEAD, commit 2934287a; Chromium 153.0.8010.12 vs 156.0.8078.4 -> browsers.json of the playwright-core 1.63.0 package (tarball integrity matched the lockfile at 2cb79c97) and node_modules/playwright-core/browsers.json; 325 passed 5 failed on 153 with current code -> this session's A/B docs run; auto-width select 42 vs 38 CSS px and arrow 4 device px further right at scale 2 -> this session's bare-page probe on both builds; 6 of 6 passed on 153 with Gizmo.vue from 430fec44~1 -> this session's run; release number 1.27.0 in the old picture, 1.30.0 now -> expected and actual pictures this session; all 40 pairs compared, no regression seen -> this session's comparison sheets; docs:screenshots twice 330 passed 690 skipped, unit 11543/11543, pair firefox-phone + chromium-tablet 1460 passed 275 skipped -> this session's verification runs; 50 px limit unchanged -> diff
**To Add:** an old and new crop of a select arrow


## 2026-12-05T14:37:18Z — Owner question list: 11 closed as overtaken (TODO/testing-056)

**Post:** WarpCad's owner question list had 154 questions, and later work had already settled some. 11 are now closed as overtaken, 8 narrowed to what is still open, and 143 remain. No product or taste question was decided. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 154 questions in OWNER.md section 2 read against closed tasks and source -> TODO/done/testing-056 "Shipped"; 11 closed as overtaken (Q35, Q73, Q78, Q82, Q89, Q96, Q97, Q98, Q111, Q151, Q165) -> TODO/OWNER.md entries dated 2026-12-05; 8 narrowed (Q47, Q49, Q50, Q77, Q119, Q140, Q144, Q159) -> TODO/done/testing-056 "Shipped"; 143 remain -> TODO/OWNER.md "At a glance"; no live product or taste question answered -> TODO/done/testing-056 "Shipped"; no product code changed -> git diff --stat (no src/ paths); typecheck passed and 11,543 of 11,543 unit tests passed -> this session's run
**To Add:** none

## 2026-12-05T15:32:53Z — Agent tools settle five owner checks (TODO/testing-054)

**Post:** Agent tools settled 5 of WarpCad's owner checks: 4 passed (Claude Code's prompt list, marquee start, no white frame on a throttled load, comma decimals). The read-only size boxes read weakly as read-only, so that one is now a finding. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** five owner rows (M6, M9, M12, M24, E6) closed or annotated 2026-12-05 in TODO/OWNER.md -> git diff of TODO/OWNER.md; M6 all three prompts listed, /mcp__warpcad__start on an empty file asked what to build and left it unchanged, 5 of 5 claude -p runs -> this session's Claude Code 2.1.322 runs; marquee starts at the canvas corner at 1440x900 and 820x1180 in three engines -> this session's Playwright runs; no white frame on throttled loads of the local production build in Chromium, Firefox, WebKit -> this session's video-frame captures; 2,5 shows 2.5 in Size X, Fillet Radius, Split Offset under de-DE in three engines -> this session's Playwright runs; read-only Size boxes read as probably not editable in dark, weakly so in light -> this session's fresh model reader (medium confidence), filed as TODO/FIND-ui-170 -> git diff of TODO/ROADMAP.md; typecheck clean, 11,543 of 11,543 unit tests -> this session's runs
**To Add:** none

## 2026-12-05T15:50:16Z — Owner items checked against published drawings and standards (testing-055)

**Post:** Checked WarpCad's Pi, camera and phone stand-ins against published drawings. Much agreed. The HQ camera holes, Camera Module 3 lens, a Pi HDMI height and the iPhone 17 Pro plateau did not. Filed, not yet fixed. #CAD #RaspberryPi

Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #RaspberryPi
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** differences and tolerances -> TODO/done/testing-055 comparison record and TODO/FIND-core-107..110; 34 metric / 20 Unified -> comparison script run this session, recorded in TODO/done/testing-055; Sentry release without events -> read-only Sentry queries this session, recorded in TODO/OWNER.md M13; tests -> this session's /test run
**To Add:** nothing required

## 2026-12-05T16:42:40Z — View on GitHub link in the shared view of a gist link (TODO/ui-171)

**Post:** WarpCad's shared view now has a View on GitHub link beside About when you open a gist link. It opens the gist's README, STL files and revision history in a new tab, and the model stays up. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** gist page holds README, published STL files and revision history -> TODO/done/ui-171 Goal; link beside About, new tab, model stays on screen -> TODO/done/ui-171 Interaction model and src/components/layout/SharedView.vue diff; typecheck exit 0 -> this session's run
**To Add:** none

## 2026-12-05T17:25:34Z — GitLab snippet client, no screens yet (TODO/io-044)

**Post:** WarpCad has a GitLab snippet client under the hood now. No screens yet, and so far only tested against a fake API. It follows no redirects, so the token header isn't re-sent to another site. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** client operations and no screen -> TODO/done/io-044-gitlab-snippet-client.md and src/storage/gitlabSnippetBackend.js; follows no redirects -> module comment src/storage/gitlabSnippetBackend.js lines 25-28 and redirect specs in src/storage/gitlabSnippetBackend.spec.js; tested against a fake API only -> TODO/OWNER.md K8; post is 247 characters -> counted this session
**To Add:** none

## 2026-12-05T20:12:52Z — Save and share a project as a GitLab snippet (TODO/io-045)

**Post:** WarpCad can now save a project to a GitLab snippet, private by default. Tick Public for a link that opens the model in the browser; GitLab lists public snippets for anyone to browse. So far tested only against a fake GitLab. Built with Claude Code. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** private by default, public link, View on GitLab, STL export -> TODO/done/io-045-share-a-project-as-a-gitlab-snippet.md and e2e/gitlab-share.e2e.js; public snippets listed, no unlisted -> docs/decisions/snippet-storage.md and docs/sharing.md; visibility once, write window -> docs/decisions/snippet-storage.md and docs/sharing.md; fine-grained token only -> src/storage/gitlabSnippetBackend.js; fake GitLab only, not real -> TODO/OWNER.md K8 and TODO/VERIFY.md io-045; three engines -> this session's runs (new snippet spec on all nine engine-viewport projects, 78 passed, 3 skipped); post is 265 characters -> counted this session
**To Add:** post only after the commit is pushed and released; owner to review


## 2026-12-05T21:03:11Z — Two cubes, a 0.001 mm offset, and a Subtract that reads 40 mm (TODO/testing-057)

**Post:** Measured before deciding: two 40 mm cubes overlap by 20 mm, one sits 0.001 mm off sideways. Subtract, and the size reads 40 mm, not 20: a skin 0.001 mm thick is left. The math is exact. What a CAD app should do about it is still open. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 40 mm cubes, 20 mm overlap, 0.001 mm offset, Subtract reads 40 mm -> kernel sweep through src/core/kernel evaluate, this session (at 0.001 mm bbox 40x40x40); skin volume exact -> this session's sweep, volume 32000.8 = 32000 + 20*40*0.001; 0.000001 mm reads 20x40x40 -> this session's sweep; reads 40 on production build -> this session, Inspector Size and dimension lines on the app's Subtract button; post is 291 characters -> counted this session
**To Add:** none


## 2026-12-05T21:23:30Z — Docs screenshot that skipped the movie check (TODO/docs-045)

**Post:** One of our docs screenshots still showed an old orientation control weeks after the swap. It was taken at the end of a movie test, and the screenshot check skips movies. It has its own test, and a guard fails on any still taken in a movie. #OpenSource #CAD Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #OpenSource #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** still taken at the end of a @movie test -> e2e/docs/primitive-drag-cube.docs.js diff in this commit; screenshot check skips movies -> docs:screenshots passes --grep-invert @movie, scripts/docs-media-check.mjs and .claude/commands/test.md diff; guard fails on a still in a movie -> scripts/docs-media-check.spec.js, this commit; weeks after the swap (replaced 2026-11-22, found 2026-12-05) -> TODO/done/docs-045-movie-spec-stills-go-stale-unnoticed.md text; post is 297 characters -> counted this session
**To Add:** none



## 2026-12-05T21:53:34Z — Playwright 1.65 made Firefox file picks look cancelled; holding at 1.64.1 (TODO/testing-059)

**Post:** A Playwright update failed 134 Firefox tests, mostly lost file picks. The app wasn't at fault: the test browser fired "cancel" as the chooser opened. Desktop Firefox 158 with a real dialog didn't. We're holding at 1.64.1 until 1.66 ships. #OpenSource Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 134 failures and 1.65.2 -> TODO/FIND-testing-059 Problem section; app not at fault, cancel as the chooser opens -> TODO/FIND-testing-059 Problem and Evidence sections, TODO/VERIFY.md testing-059 row 1; desktop Firefox 158 with a real dialog fired no cancel -> desktop drive over WebDriver BiDi this session, TODO/VERIFY.md testing-059 row 1, TROUBLESHOOTING.md 2026-12-05 entry; holding at 1.64.1 until 1.66 ships -> TODO/FIND-testing-059 held note, TODO/OWNER.md W9; post is 290 characters -> counted this session
**To Add:** none


## 2026-12-05T22:35:08Z — vue-tsc 3.4.0 flagged two dynamic frames; fixed with a type annotation (TODO/testing-060)

**Post:** vue-tsc 3.4.0 flagged two spots in WarpCad where a Vue dynamic component switches between a sheet and a plain div. Fixed with a type annotation; both components compile to the same code as before. #Vue #TypeScript
Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #Vue #TypeScript
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TS2345 at FormulaInsertList.vue:71 and ParamBindPopover.vue:116 with vue-tsc 3.4.0 -> npm run typecheck run this session, before the fix; both components compile to the same code as before -> compile of HEAD and the new components with @vue/compiler-sfc and vite minify, this session; post is 253 characters -> counted this session
**To Add:** none


## 2026-12-05T23:26:05Z — Header fix for 641 to 819 px windows (TODO/ui-169)

**Post:** WarpCad's header was cramped in windows between phone and tablet width, where an iPad in Split View lands: History's label spilled out of its button, and at 720 px Assistant covered the save status. Up to 819 px both are now icons. Built with Claude Code. #CAD
**Links:** none
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code.
**Evidence:** at 720 px History had 42 px of box for 52 px of content (62 in Firefox) and the Assistant button overlapped the save status box by 40 px (118 px at 641) -> measured on a local production build this session, before the change; History also spilled at 780 px (and 800 px in Firefox) -> same measurements; an iPad in Split View lands in that range -> TODO/done/ui-169 text; icon-only History and Assistant and the stacked version from 641 to 819 px -> this commit's diff; the new tests failed on chromium-tablet, webkit-tablet and firefox-tablet before the fix (6 of 6) -> this session's red run; after it, 72 passed and 9 skipped (header-width-budget and app-header-version, all nine projects) -> this session; post is 260 characters -> counted this session
**To Add:** none


## 2026-12-06T02:44:55Z — Binding a second field beside a measuring formula now works (TODO/core-112)

**Post:** WarpCad fix: once one field of a step was bound to a formula measuring a part, binding another field to a plain variable was refused, and the error blamed the binding that already worked. Both now bind. Built with Claude Code. #CAD
**Links:** none
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code.
**Evidence:** once one field was bound to a measuring formula, a plain variable was refused and the error named the working binding -> TODO/done/core-112-binding-a-plain-variable-is-refused-beside-a-measuring-formula.md Problem section; before the fix variables.spec.js 8 failed with "nothing measures parts" (this session); all five binding orders in the table accepted after the fix -> MCP repro this session, TODO/done/core-112 repro table; both now bind -> variables.spec.js 151 of 151 and formula.e2e.js 6 of 6 after the fix (this session); post is 231 characters -> counted this session
**To Add:** none



## 2026-12-06T13:33:00Z — See-through: an Opacity slider and chip in the Inspector (TODO/ui-174)

**Post:** WarpCad's Inspector now has an Opacity slider and a See-through chip. Tap it and a case turns 30 % opaque, so the board and its jacks show through; drag for 10 to 100 %. A Raspberry Pi keeps each part's own colour. Built with Claude Code, reviewed by me. #CAD
**Links:** none
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** a case can be made 30 % opaque with one tap and the slider runs 10 to 100 % in 5 % steps -> e2e/color-opacity.e2e.js (12 passed on chromium-laptop + firefox-phone) and ColorOpacity.spec.js, this session; a Raspberry Pi keeps each part's own colour -> e2e/color-opacity.e2e.js Pi 5 test and useColorCommands.spec.js 'does not recolour a multi-colour body', this session; draw-order claim (LinkedIn only) -> TROUBLESHOOTING.md 2026-12-05 entry and the pixel test failing with the call removed (redness 93 and 90 against a limit of 60), this session
**To Add:** the docs picture docs/screenshots/checking-fit-see-through.png (a see-through case over a Pi 5)


## 2026-12-06T17:30:41Z — Connect an agent: npm start serves WarpCad for a local agent (TODO/ai-058)

**Post:** WarpCad's local agent setup is down to npm install and npm start. The app serves on 127.0.0.1:5183, and its Assistant shows a Connect an agent card with the one-time Claude Code command to copy. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** setup is npm install then npm start -> scripts/start.mjs and package.json "start" script, this session; serves on 127.0.0.1:5183 -> scripts/start.spec.js 'serves on 5183 with --strictPort on the IPv4 loopback', unit run stored this session; the Assistant shows the Connect an agent card with a copy setup command -> src/components/ai/ConnectAgentCard.vue and e2e/ai-connect-agent-card.e2e.js 2 of 2 on chromium-laptop, this session
**To Add:** none


## 2026-12-06T18:25:34Z — Overlaps by part and closest gap between bodies (TODO/core-113)

**Post:** check_clearance now names which parts of two bodies overlap, with volume and box, and the closest gap for pairs that don't. Up to eight bodies. Clearance zones, like a plug's space, can be checked. The agent tool has it; the app view is not built yet. Built with Claude Code. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code.
**Evidence:** check_clearance names each overlap's parts, volume and box, and gives the closest gap for non-overlapping pairs -> src/ai/tools/clearance.js diff, this session; up to eight bodies -> MAX_OVERLAP_BODIES = 8 in src/core/kernel/overlap.js; clearance zones checked with includeHidden -> clearance.js tool description and src/core/overlap.spec.js 'clearance-ethernet' test; no app view yet -> brief for this commit (ui-176 not done)
**To Add:** none

## 2026-12-06T19:10:00Z — The agent can make a case see-through and draw where parts overlap (TODO/ai-056)

**Post:** A WarpCad agent can now set a shape's colour and opacity, then take a picture with the overlaps drawn in red over everything, even through a 30% see-through case. It already named the parts that hit; now it shows them too. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** colour and opacity tool, opacity 0.1 to 1 -> src/ai/tools/style.js diff and style.spec.js; overlaps drawn in red over everything -> offscreenCapture.js diff, e2e/ai-capture.e2e.js red-pixel check passing on chromium-laptop, webkit-tablet, firefox-phone this session; names the parts that hit already -> core-113 commit 16001845
**To Add:** none

## 2026-12-06T20:42:14Z — The agent tilts a part about an edge and names what it hits (TODO/ai-057)

**Post:** WarpCad's agent can now tilt a part about one of its edges. Ask whether a case hits anything as it turns onto a board, and it finds the edge, sweeps 45° each way, names the part it hits, and draws the turned copy with the overlap in red. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** lists up to 24 straight edges with ids -> MAX_LISTED_EDGES = 24 in src/ai/tools/edgeList.js; check_clearance takes tilt and sweeps ±45° -> src/ai/tools/tilt.js diff and checkTiltTool; capture_view draws the turned copy with overlaps in red -> src/ai/tools/capture.js diff, this session; names the part it hits (Pi 5 › ethernet on the case fixture) -> e2e/webmcp.e2e.js ai-057 test passing in this session's full e2e run (1503 passed, 0 failed); sweeps 45° each way -> tilt.js description and checkTiltTool sweep
**To Add:** none

## 2026-12-06T22:32:42Z — Assistant stills re-recorded for the 35-tool count

**Post:** WarpCad's browser-agent chip reads 35 tools now, up from 34 when the tilt tool (ai-057) landed. The two Assistant screenshots in the docs were stale, so I re-recorded them. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** chip reads 35 tools now -> docs/screenshots/webmcp-chip.png, viewed this session; chip read 34 before -> git show HEAD:docs/screenshots/webmcp-chip.png, viewed this session; tilt tool added -> git show 6546fdc5 --stat lists src/ai/tools/tilt.js (155 lines); ai-057 landed 2026-12-06 -> git log 6546fdc5; stills re-recorded -> 4/4 passed in 8.1s on docs-laptop and docs-laptop-dark (caller's run output)
**To Add:** none

## 2026-12-08T21:07:59Z — Agents can set a step condition, so one project holds per-Pi cuts (ai-060)

**Post:** WarpCad's AI agents can now set a step's condition, so one project can hold a port cut for each Raspberry Pi model. Each cut exists only for its own board. Switched through 2, 3, 4, 5 and back to 2: one body, no broken steps. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** agents can set a step condition -> set_condition in src/ai/tools/condition.js, this session; get_timeline and describe_step report conditions -> src/ai/tools/read.js diff, this session; per-Pi cut switched 2, 3, 4, 5, 2 gives one body and no broken steps -> MCP run on a scratch file, this session (caller-reported); unit 12050 passed, 4 skipped -> unit run this session (caller-reported)
**To Add:** none

## 2026-12-08T21:46:32Z — A rotation can follow a variable, and its turn stays on the spot (core-118)

**Post:** WarpCad's Rotate steps can follow a variable now. The assistant can bind a turn's angle to a choice, so one part turns one way or the other. A turn also stays on the spot when an earlier move shifts the part. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** turn stays on the spot as the step is evaluated (pivot: 'body') -> src/core/kernel/registry.js and src/core/transform.js diff, rotateRecord; a Rotate angle binds through bind_param -> src/ai/tools/variables.spec.js 'binds a rotate step's angle', unit run this session (12,087 passed, caller-reported); the Assistant does the binding, no in-app bind control on a Rotate row -> docs/variables.md diff, caller-reported intent
**To Add:** none

## 2026-12-09T17:21:32Z — Live MCP works from npm start alone, with no click in the app (ai-059)

**Post:** Live MCP in WarpCad now works from npm start alone. Several Claude Code sessions share one tab, access turns on when the tab opens, and the preview server's stream reconnects after a restart. Nothing to click in the app first. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** several sessions share one tab, access opens with the tab, stream reconnects after a restart -> TODO/done/ai-059-live-mcp-needs-nothing-done-in-the-window.md Proposed fix, plus diff of mcp/bridge.js, mcp/liveBridge.js and src/ai/bridge/previewTransport.js; nothing to click first -> owner request quoted in the TODO file's Problem section; stored unit and e2e runs pass in full -> node scripts/todo-progress.mjs stamp check, this session, exit 0
**To Add:** none

## 2026-12-09T17:35:41Z — MCP server speaks protocol 2026-07-28 with cache hints (ai-061)

**Post:** WarpCad's MCP server now speaks protocol revision 2026-07-28 alongside 2025-11-25. Lists, the guide and skill files are cached for an hour, the live scene gets no cache lifetime, and an unknown warpcad:// URI returns the standard not-found error. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** speaks 2026-07-28 alongside 2025-11-25 -> TODO/done/ai-061 'What shipped' (SDK 2.4.0 already served 2026-07-28; 2025-11-25 still served to initialize clients); lists, guide and skill files cached one hour -> mcp/server.js diff (CACHE_TTL_MS) and TODO/done/ai-061 'What shipped'; live scene no cache lifetime -> mcp/server.js diff (ttlMs 0) and TODO/done/ai-061 'What shipped'; unknown URI returns the standard not-found error -> mcp/server.js diff (ResourceNotFoundError) and TODO/done/ai-061 'What shipped'; stored unit and e2e runs pass in full -> node scripts/todo-progress.mjs stamp check, this session, exit 0
**To Add:** none

## 2026-12-09T18:25:00Z — Native MCP host tested against a 2026-07-28 client (ai-063)

**Post:** WarpCad's native app now has tests that drive its MCP host with a session-less 2026-07-28 client: discover, list, call, idle sweep, and the mobile token rule. The Rust MCP crate moved from 3.9.0 to 3.13.0 with no API change. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** tests added, rmcp 3.9.0 to 3.13.0 -> diff of warpcad-native host_tests.rs and Cargo.toml; npm run check green in warpcad-native this session
**To Add:** none

## 2026-12-09T18:50:00Z — WebMCP honours a cancelled call (ai-064)

**Post:** WarpCad's WebMCP tools now read the cancel signal the 8 December 2026 draft passes to execute. A call the agent cancels before it reaches the tab queue is refused with a plain message and changes nothing; one already handed over finishes, and Undo AI turn takes it back. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** behaviour -> diff of register.js, toolShape.js and the two new register.spec.js cases; draft date and changes -> TODO/done/ai-064 Problem section; unit 12,156 passed and webmcp e2e green this session
**To Add:** none

## 2026-12-09T19:30:00Z — A section plane in the live viewport (render-010)

**Post:** WarpCad's viewport can now be sliced by a plane in the renderer, with the cut face filled in the section colour. A click on the cut-away half goes through to whatever is behind it. No button yet, that's the next task. #CAD #WebGL Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** clipping, caps and click-through -> diff of sectionPlane.js, picking.js and section-view.e2e.js; no control yet -> TODO/done/render-010 "No user-visible control"; section-view e2e passed on chromium, firefox and webkit this session
**To Add:** a screenshot of a cube cut at half height, once ui-175 gives it a control

## 2026-12-10T18:29:35Z — Section control in the viewport chrome (ui-175)

**Post:** WarpCad's viewport has a Section button under the view cube. Pick X, Y or Z, flip the side kept, then drag the plane with a handle, a slider or a number field. It can cut only the selected bodies. The cut lasts the session, not the file. #CAD #WebGL Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Section button, panel, X/Y/Z, flip, slider and number field -> diff of SectionControl.vue, SectionOverlay.vue and sectionView.js; cut is session state, not document state -> TODO/done/ui-175 Goal section; section-view e2e 45/45 across nine engine-viewport projects -> run this session (scratch config, port 5195); orbit frame time 16.67 ms mean with section on and off, 9 bodies -> bench run this session, chromium-laptop headless
**To Add:** the drag movie asked for by the TODO was not made (OWNER Q198); screenshot docs/screenshots/checking-fit-section.png

## 2026-12-10T19:13Z — Prompt and command files brought back in line with the repo

**Post:** Cleaned up the prompts and commands that still called WarpCad a greenfield project. They named a token file that was split into several, and called library choices that are settled still open. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** token split → TODO/done/ui-112 (shipped 2026-11-13); stale text → git blame of the greenfield block, 2026-09-05 kickoff
**To Add:** none

## 2026-12-10T21:09:07Z — Agent requests recorded, and a warning before an agent-made project publishes (ai-065)

**Post:** WarpCad's MCP writes now record the request as the prompt when none was saved, and results remind the agent a reply is owed. The Share sheet warns about a missing prompt but still publishes. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** project published with no prompt section, request on two writes, no record_prompt -> TODO/done/ai-065 Problem, read 2026-12-10; write request records the prompt when none is bound -> TODO/done/ai-065 Proposed fix 1 (shipped per session record); replyOwed once per prompt -> staged diff (20 added lines mention replyOwed), driven run where only the first write carried it; Share note blocks nothing -> ACCEPTANCE.md Last run note, staged (chromium laptop, webkit phone); changed-scope 43 passed; pair run 30 failed, 28 identical at HEAD b592111b
**To Add:** screenshot docs/screenshots/share-gist-prompts-missing.png (in the diff)

## 2026-12-11T20:36Z — Gist publish can include the project's STL files (io-048)

**Post:** Saving a WarpCad project as a gist can now include its STL files. Tick Include STL files, pick Draft, Normal, Fine or Print, and see the size before you publish. Too large for GitHub's 10 MB file limit is refused before upload. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Include STL files in Save as gist and the Share sheet -> diff of src/components/storage/GistStlOption.vue, SaveAsGistDialog.vue, ShareGistGroup.vue; Draft, Normal, Fine, Print levels -> src/core/gistExtras.js (quality list) and GistStlOption.vue Quality select; refusal over 10 MB per file -> SHARE_FILE_LIMITS.gist in src/core/gistExtras.js; unit 12,298 passed in 536 files and gist-share e2e 174 passed on nine projects -> session runs on this tree (E2E_DEV=1)
**To Add:** docs/screenshots/gist-stl-option.png (in the diff)

## 2026-12-13T16:44Z — Gist STL export names the hidden bodies it leaves out (io-050)

**Post:** A WarpCad gist could leave out a hidden part of a model with no word about it. Now each body gets a tick in the gist's STL options, and the publish result names any hidden part it skipped. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** hidden body got no STL with no notice -> TODO/done/io-050 Problem table (evidence from the owner's published project, replayed); per-body Parts tick list -> diff of src/components/storage/GistStlOption.vue; hidden bodies named in the result -> hiddenNoStlWords in src/core/gistExtras.js, used by src/stores/fileMenu.js and src/components/layout/ShareGistGroup.vue; unit 12,322 passed in 536 files and gist-share e2e 174 passed, 6 skipped on nine projects -> test output this session
**To Add:** docs/screenshots/gist-stl-option.png (in the diff)

## 2026-12-13T17:37:47Z — Read-only Inspector boxes drawn as plain text (ui-170)

**Post:** WarpCad's Size boxes looked like fields you could type in. Read-only boxes in the Inspector now have no border and no fill, so they read as plain text next to the fields you can edit. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Size drawn like the editable boxes, dimmer text and fainter border -> TODO/done/ui-170 Problem; one rule for every readonly box in the panel -> diff of src/components/inspector/Inspector.vue; fresh AI reader read Size as not editable (medium confidence) -> TODO/done/ui-170 Shipped, this session's subagent check
**To Add:** none

## 2026-12-13T18:04:14Z — HQ camera mounting holes now match Raspberry Pi's drawing (core-107)

**Post:** WarpCad's HQ camera holes were 29.25 mm apart and 3.25 mm across. Raspberry Pi's drawing says 30 mm apart and 2.5 mm across, and the model now matches it. In the Inspector the centres read ±15 mm. Not checked on a printed board yet. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** holes were 29.25 mm apart, 3.25 mm across -> diff of src/core/kernel/recipes/raspberrypi.cameraModule.js (hole1 diameter 3.25 before) and TODO/done/core-107 Problem; drawing says 30 mm apart, ⌀2.5 -> Raspberry Pi CS-mount mechanical drawing, re-read this session; ±15 mm in the Inspector -> driven in the production build, Chromium and WebKit, laptop viewport, this session; unit 12,323 passed in 536 files -> test output this session
**To Add:** none

## 2026-12-13T18:27:21Z — Camera Module 3 lens diameter now matches Raspberry Pi's drawing (core-108)

**Post:** WarpCad's Camera Module 3 lens was 8.1 mm across. Raspberry Pi's drawing says 5.75, and the model now matches. The depth still differs from the drawing: I left the heights alone. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** lens 8.1 mm across (V1's number) -> src/core/kernel/recipes/raspberrypi.cameraModule.js comment ("V1 draws 8.1") and TODO/done/core-108 Problem table; drawing gives ⌀5.75 -> TODO/done/core-108 Problem table; model now 5.75 -> diff of raspberrypi.cameraModule.js (cylinderPart('lens', 5.75, ...)); depth 11.3 vs 12.675 and heights kept -> TODO/done/core-108 Problem table and What shipped note; depth still open -> TODO/OWNER.md Q174; unit 12,324 passed in 536 files -> test output for this commit
**To Add:** none


## 2026-12-13T19:14:17Z — Pi 2 and 3 HDMI socket now 6.5 mm tall, as Raspberry Pi draws it (core-109)

**Post:** WarpCad's Pi 2 and 3 HDMI socket was 7.4 mm tall, V1's number. Raspberry Pi's drawings for the B+, 3B and 3B+ give 6.5, and the model now uses that. A case cut from the old block got an opening 0.9 mm too tall. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** HDMI block was 7.4 mm tall on models 2 and 3, V1's number -> TODO/done/core-109 Problem and the diff of src/core/kernel/tables/rpi-parts.js (hdmi size 7.4 before); B+, 3B and 3B+ drawings give Z-Height=6.5, read 2026-12-05 -> TODO/done/core-109 Problem; now 6.5 -> diff of rpi-parts.js; case cut from the old block got a taller opening than needed -> TODO/done/core-109 Problem; 0.9 mm -> arithmetic on 7.4 - 6.5; unit 12,326 passed -> stored unit run for this code (stamp check, 2026-12-13T18:42Z)
**To Add:** none


## 2026-12-13T20:09:50Z — iPhone 17 Pro plateau reaches Apple's drawn camera glass (TODO/core-110)

**Post:** WarpCad's iPhone 17 Pro stand-in had a 4 mm camera plateau, an estimate. Apple's drawing puts the lens glass 4.43 mm behind the back, so a pocket cut from the old one left the phone on its lenses. Fixed. #CAD #3DPrinting
Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 4 mm plateau, an estimate -> diff of src/core/kernel/recipes/phoneModels.js (old height 4, status estimate); 4.43 mm behind the back (2.55 + 1.88) -> TODO/done/core-110 Problem (Apple iPhone 17 Pro sheet 1, read 2026-12-13); pocket from the old one left the phone on its lenses -> TODO/done/core-110 Problem (0.43 mm shallower than the lenses); Fixed (plateau now 4.43 mm) -> diff of phoneModels.js and the new kit.phone.spec.js case "protrudes 4.43 mm"; unit 12,333 passed -> stored unit run for this code (stamp check, this session)
**To Add:** none

## 2026-12-13T21:15:16Z — Thread-pitch table source comment now records the 5 December check (docs-046)

**Post:** WarpCad's thread table was checked against ISO 261 and a 1969 NBS handbook, with no mismatch. The source comment now says so, and says ISO 262 is still unread. Comments only. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** metric pitches checked against ISO 261:1998 Table 2 and Unified against NBS Handbook H28 (1969) Part I Table 2.7, no mismatch, check run 2026-12-05 -> TODO/done/testing-055 (What shipped and Comparison record, "no mismatch"); source comment now records that -> diff of src/core/kernel/tables/thread-pitches.js; ISO 262 and ASME B1.1 not read -> same diff and TODO/done/docs-046 Problem; comments only -> diff, no code lines changed
**To Add:** none

## 2026-12-13T21:55:11Z — Save to snippet names GitLab's 10-file limit (TODO/io-046)

**Post:** A GitLab snippet holds 10 files at most. WarpCad refused an 11th with "GitLab did not accept this project" and no reason. Now it names the limit, sends nothing, and saves once a file is deleted. Checked on a fake GitLab, not gitlab.com. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** GitLab snippet holds 10 files at most -> diff of src/storage/gitlabSnippetBackend.js (MAX_SNIPPET_FILES check) and TODO/done/io-046 Problem; old message "GitLab did not accept this project" -> TODO/done/io-046 Problem; names the limit and says nothing was sent -> diff of src/core/snippetMessages.js ('too-many-files' sentence); refused before any request -> unit test in src/storage/gitlabSnippetBackend.spec.js (fetch not called); saves once a file is deleted -> hand drive 2026-12-13 on fake GitLab (webkit iPhone 13, chromium 1440x900) and e2e/gitlab-share.e2e.js item 5; checked against a fake GitLab, not gitlab.com -> diff of the e2e spec (fakeGitlabApi) and this session's run record
**To Add:** none

## [2026-12-13T22:35:36Z] — The save chip stopped counting a no-op merge as an unsaved change (TODO/io-047)

**Post:** The save chip said "1 change not saved" after opening your own gist link with nothing new in it. A merge bumps the document version even when it adds nothing. Now a merge that leaves the project file unchanged doesn't count. Fake GitHub and GitLab only. Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** "1 change not saved" after an own-link Open it to edit with nothing new -> TODO/done/io-047-open-it-to-edit-marks-the-gist-one-change-behind.md Problem (reproduced 2026-12-05); chip counts document-version bumps -> docs/decisions/gist-storage.md (Save as gist section); a merge bumps the version whatever it brings -> TODO/done/io-047 Shipped note; a merge that leaves the file unchanged is not counted -> diff of src/stores/persistence.js (countingOnlyChanges); fake GitHub and GitLab only -> TODO/ACCEPTANCE.md Last run line for scenario 30 (the drive used fake APIs)
**To Add:** none

## 2026-12-13T22:51:00Z — The native shell's policy now lets the page reach gitlab.com (TODO/build-043)

**Post:** The WarpCad native shell's security policy did not allow gitlab.com, so a GitLab snippet link said "No network". The policy now allows it. In an iOS Simulator probe, a link to a missing snippet says the project can't be found. Not published or released. Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** shell connect-src lacked gitlab.com, now has it -> diff of src-tauri/tauri.conf.json in warpcad-native commit 298d87f; the web app reads and saves snippets from gitlab.com -> commit 298d87f message; a snippet link said "No network" before the fix -> commit 298d87f message (iOS 26.0 Simulator, old policy); a missing snippet now says the project can't be found -> commit 298d87f message (scripted probe run by the AI agent, iOS 26.0 Simulator debug build); not published or released -> TODO/ROADMAP.md M19 row, "Never push warpcad-native"
**To Add:** none

## 2026-12-13T23:48:00Z — Booleans treat faces within 0.01 mm as flush

**Post:** WarpCad fix: two cubes 0.001 mm off flush used to leave a 0.001 mm skin after Subtract. Faces within 0.01 mm now count as flush, so the cut goes through. 0.01 mm or thicker stays as entered.

Built with Claude Code, reviewed by me. #CAD #OpenSource

**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Skin left, Size 40 instead of 20 -> TODO/done/core-111 Problem section; 0.01 mm rule, base never moves, gap kept -> the diff (src/core/kernel/flush.js); 4.3 micron hinge clearance -> src/core/kernel/flush.js module doc; 53 open edges, +234 mm3 -> src/core/kernel/flush.spec.js comment and TROUBLESHOOTING.md 2026-12-13
**To Add:** none

## 2026-12-13T19:05:30-06:00 — Tilt test shows what a part hits as it rocks in

**Post:** WarpCad has a Tilt test now. Select the part you rock into place, tap the edge it turns on, drag one slider: whatever it hits turns red, with its name. Made for a Pi case whose screw mount catches the Ethernet jack. Built with Claude Code, reviewed by me. #CAD #3DPrinting
**Links:** none
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Tilt test, tap the edge, one slider, red hit with part name -> the diff (src/composables/useTiltTestView.js, src/core/tiltReadout.js); Pi case screw mount hits the Ethernet jack -> TODO/done/ui-177-tilt-test.md owner quote
**To Add:** none

## 2026-12-13T20:08:59-06:00 — Overlap check shows where selected solids hit

**Post:** WarpCad now has an Overlap check. Select 2 to 8 solids and tap Overlap: every spot where they share space turns red on the model, and a list names the part, volume and size. Nudge a part and the list re-checks. Nothing in the file changes. Built with Claude Code, reviewed by me. #CAD #OpenSource

**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Overlap button gated on 2 to 8 selected, "select 2 or more solids" / "select at most 8" -> diff (src/components/viewport/OperationsToolbar.vue) and TODO/done/ui-176-show-where-selected-bodies-overlap.md Interaction model; overlaps drawn red and listed by part, volume and size -> diff (src/render/overlapOverlay.js, src/components/viewport/OverlapResults.vue); re-checks after a committed move or Undo -> TODO/done/ui-176 Live update section; nothing written to the document -> TODO/done/ui-176 Dismissal section and the diff (src/stores/overlapCheck.js)
**To Add:** none

## 2026-12-13T21:21:04-06:00 — Show collisions in red while a body is moved or turned

**Post:** Drag or turn a part in WarpCad and whatever it hits turns red as you move. Let go and the exact overlap stays drawn, with a chip naming the part. Gizmo drag p99 on a 9-body project: 18.7 ms check off, 18.6 ms on. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** red tint while dragging or turning a body, switch in the navigation pad menu (default on) -> diff (src/composables/useCollisionView.js, src/components/viewport/NavigationChrome.vue, src/stores/collisionWatch.js); exact overlap and "Hits ..." chip on release -> diff (src/components/viewport/CollisionChip.vue, src/core/collision.js); gizmo p99 18.7 off vs 18.6 on, 9-body project, Apple M4 Pro, headless Chromium, production build -> bench/results/2026-12-13-show-collisions.md
**To Add:** none

## 2026-12-13T22:23:48-06:00 — Tilt test exact check: each part intersected with its own piece

**Post:** WarpCad's Tilt test now answers faster when you let go of the slider. On an eight-body project the exact check went from 125-138 ms to 36-39 ms at the median, by cutting the moving part down to what each other part can reach. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** exact check runs on slider release -> TODO/done/ui-177-tilt-test.md (exact check on release); each fixed part intersected with its own posed piece, gaps from the whole body -> diff (src/core/kernel/overlap.js, src/core/kernel/tilt.js); 125.3/138.2 ms before and 36.0/39.1 ms after at the median, eight bodies besides the case, headless Chromium with the real worker -> bench/results/2026-12-13-perf-009.md
**To Add:** none

## 2026-12-13T23:20:07-06:00 — Thin-skin note on a Subtract result (ui-172)

**Post:** WarpCad now tells you when a Subtract leaves a thin skin: "This cut leaves a skin 0.2 mm thick." It covers 0.01 mm up to 0.4 mm, one common nozzle width, and never changes your geometry. Tapered skins get no note. #CAD #3DPrinting Built with Claude Code, reviewed by me.
**Links:** none
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** note says "This cut leaves a skin 0.2 mm thick." and the 0.01 mm to 0.4 mm range -> TODO/done/ui-172-say-when-a-cut-leaves-a-thin-skin.md (Goal, Proposed); 0.4 mm as one common nozzle width -> TODO/done/ui-172-say-when-a-cut-leaves-a-thin-skin.md (Proposed); geometry never changed -> TODO/done/ui-172-say-when-a-cut-leaves-a-thin-skin.md (Goal); no note for tapered skins -> TODO/done/ui-172-say-when-a-cut-leaves-a-thin-skin.md (Shipped paragraph)
**To Add:** none

## 2026-12-14T00:06:42-06:00 — History keeps its padding with a release version label (ui-173)

**Post:** WarpCad's History button keeps its padding with a release build's longer version label. At 820 px the button went from 65 px wide to about 85. The save status cuts its text off instead. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** release label `v1.30.0 · d9f8e8a` is longer than the local `v1.30.0 · dev` and History was about 65 px wide (63 px clientWidth) at 820 px before the fix -> TODO/done/ui-173-release-version-label-leaves-history-no-padding-at-820-and-1100.md (Problem, measured 2026-12-05); about 85 px after, on Chromium, WebKit and Firefox at 820 px and during a turn at 1100 px -> this session's header-width-budget run (measurements reported for this session; the spec asserts History stays at its 900 px width); save status cuts its text off -> diff (src/components/timeline/TimelineToggle.vue, `flex: none`)
**To Add:** none

## 2026-12-14T00:52:03-06:00 — Conditions survive a measured sibling field (core-115)

**Post:** WarpCad conditions now survive a measured sibling field. A cube shown only while its bolt is m3 socket now stays in view after the bolt's Length was bound to a formula that measures a part. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** cube conditioned on a bolt's Spec stays after the bolt's Length is bound to a measuring formula, no broken row -> unit spec "another field of the target is measured (TODO/core-115)" in src/core/condition.spec.js, 12,523 of 12,523 unit tests passed this session; the same repro driven in the built app on Chromium 1440x900, Firefox 820x1180 and WebKit 390x844, all 3 bodies kept before and after reload -> this session's drive (recorded in TODO/done/core-115-condition-unevaluable-beside-a-measuring-binding.md); a condition on the measured field is refused by name -> same unit spec; choice fields the condition now follows (bolt Size/Fit, thread Series, hinge fields) -> diff (src/core/kernel/registry.js, src/core/hinge/catalogue.js)
**To Add:** none

## 2026-12-14T01:17:55-0600 — A renamed body is named by its new name in refusals (core-116)

**Post:** WarpCad's bind and unbind refusals now use a body's new name. A cube renamed Box used to still say "Cube 2" in the refusal, its Undo label and the delete-variable dialog. #CAD #OpenSource Built with Claude Code.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** refusal, Undo label and delete dialog said "Box" for a cube renamed from "Cube 2" -> this session's drive in the built app on Chromium 1440x900 and WebKit 390x844, and the four new specs in src/core/variables.spec.js that failed with "Cube 2" before the fix (153 passed) and pass after it (unit 12528 passed, 0 failed); the fix reads names through buildNameIndex -> diff (src/core/variables.js, displayNameOf)
**To Add:** none

## 2026-12-14T01:17:55-0600 — History's creation row keeps the creation name (core-116)

**Post:** One thing this fix does not change: WarpCad's History still shows a renamed cube as "Cube 2 — placed", the name it was created with. Only the refusals and Undo labels follow the rename. Built with Claude Code.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** creation row still shows the creation name -> diff only (describeRow untouched) and TODO/done/core-116-bind-refusals-use-a-renamed-bodys-old-name.md (What shipped)
**To Add:** none

## 2026-12-14T01:53:30-0600 — A refused binding's reason scrolls into view (ui-179)

**Post:** In WarpCad, a refused variable binding now scrolls its reason into view. At laptop width that reason could sit behind the Inspector's Delete row, so a tap looked like it did nothing. #CAD #OpenSource Built with Claude Code.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** reason could sit under the pinned Delete row at Chromium 1440x900 -> TODO/done/ui-179-bind-refusal-sits-under-the-delete-footer.md (Repro, step 4); reason now scrolled into view with a 96 px scroll margin -> diff (src/components/inspector/ParamBindPopover.vue); scroll runs in the refusal's catch, not a watcher -> diff (attempt())
**To Add:** none


## 2026-12-14T02:19:05-06:00 — A switched-off cut passes its base through when its cutter is off too (core-119)

**Post:** In WarpCad, a cut stays correct when its cutting body carries the same condition as the cut. Switched off, the cut now passes its base through, and the steps after it still build. Built with Claude Code. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** a switched-off cut passes its base through, later steps build -> diff (src/core/document.js, passThroughOrSkip with isLeftOut); the new cases in src/core/condition.spec.js failed before the fix with "needs cut-4, which only exists when piModel is Pi 4" -> this session's unit run (12,533 passed, 0 failed); the two-cut case with one body and no broken row -> this session's drive in the built app (Chromium 1440x900, WebKit 390x844)
**To Add:** none

## 2026-12-14T03:15:39-06:00 — The dev-server e2e failures and the four product bugs behind them (testing-062)

**Post:** 28 WarpCad e2e tests failed under dev server, a mode no gate ran. Most clicked a header button a 390 px phone folds into a menu. Four were real bugs: focus lost on close, a card pushing a row out of view, a transcript reopening at its top, a disabled button over the sketch. Built with Claude Code.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 28 failures under E2E_DEV=1 -> TODO/done/testing-062-twenty-eight-e2e-specs-fail-on-head-under-the-dev-server.md (Problem); 21 from the header Assistant button -> same file (What shipped); no gate runs dev-only specs -> TODO/FIND-testing-065-dev-only-specs-and-stills-run-in-no-gate.md (title); focus, card, transcript and Section fixes -> diff (src/components/ai/AiHeaderEntry.vue, src/components/ai/ChatPanel.vue, src/components/viewport/SectionControl.vue)

## 2026-12-14T00:33:52-06:00 — Share-link tests wait for the read, not timer ticks (testing-061)

**Post:** WarpCad's share-link unit tests waited for a link to open by counting eight timer ticks. Decompressing the link finishes off the main thread, so under load the ticks could run out first. The tests now wait for the read itself. Built with Claude Code, reviewed by me. #OpenSource #CAD
**Links:** none
**Hashtags:** #OpenSource #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** tests counted eight setTimeout(0) turns before the link read finished -> diff (src/composables/useShareLink.spec.js, old settle()); link decompression finishes off the main thread -> TODO/done/testing-061-share-link-specs-count-timer-turns-instead-of-waiting.md (Problem); tests now wait for the read itself -> diff (linkRead() in src/composables/useShareLink.spec.js)

**To Add:** none

## 2026-12-17T16:42:31Z — File 20 audit findings and log the 2026-12-17 decisions

**Post:** WarpCad's latest architecture audit filed 20 new findings into the backlog, across the UI, file import, the AI tool bridge and the test gates. The queue now starts with an align bug. Built with Claude Code. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 20 new TODO/FIND-*.md files -> git status and git diff --staged --stat in this commit; align bug first in the queue -> diff (TODO/ROADMAP.md, row 165 and decided line); findings filed from the architecture audit -> diff (TODO/ROADMAP.md, "Filed 2026-12-17" line)
**To Add:** none


## 2026-12-17T17:32:00Z — Escape acts on the menu or field in use before it closes Section or the Assistant (ui-183)

**Post:** In WarpCad, pressing Esc with Section on used to turn the cut off while a File menu stayed open, or a half-typed rename stayed half-typed. Now the menu, field or placement in use takes the key first; a second Esc closes Section or the Assistant. Built with Claude Code. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** Section on, File menu open, Esc turned the cut off and left the menu -> TODO/done/ui-183-escape-closes-section-or-chat-before-the-thing-in-use.md Problem (read off the event order); menu, rename and offset field take the first Esc, the second closes Section or the Assistant -> new specs in e2e/overlay-focus.e2e.js, 60 of 60 passed on chromium, firefox and webkit at laptop and tablet; they failed 8 of 8 before the fix on chromium -> this session's first run; two tiers on the overlay stack -> diff (src/composables/useOverlayStack.js)
**To Add:** none

## 2026-12-17T19:22:00Z — The Claude desktop extension finds WarpCad again after a failed call (ai-066)

**Post:** Open Claude before WarpCad, or ask while WarpCad is closed, and the Claude desktop extension used to give up until you restarted Claude. It now searches for the app again on the next call, and resends once only when the connection was refused. Built with Claude Code. #MCP #OpenSource
**Links:** none
**Hashtags:** #MCP #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** one failed call left the extension without an endpoint until a restart -> TODO/done/ai-066-desktop-extension-never-reconnects.md Problem; it searches again on the next call and shares one search between concurrent calls -> diff (reconnect() in mcp/desktop-extension/server/forwarder.js) and the new specs in forwarder.spec.js, 22 of 22 passed; resends once only after a refused connection -> diff (isRefused, send) and the spec "does not resend a call that failed in a way that is not a refused connection"
**To Add:** none

## 2026-12-17T19:32:00Z — A crashed image worker no longer freezes photo attach (io-052)

**Post:** In WarpCad, if the image worker died while you attached a photo, the Assistant's Send button stayed dead until a reload and the sketch photo panel sat on "Preparing image…". The photo reader now answers every waiting request when its worker stops, so you get "That image could not be read" and the next try works. Built with Claude Code. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** Send stayed disabled and the panel stuck after a worker death -> TODO/done/io-052-crashed-image-worker-leaves-import-pending.md Problem (reproduced there with a fake worker, import still pending after 500 ms); requests now rejected on error and messageerror -> diff (outstanding map in src/sketch/imageClient.js) and 5 new specs in imageClient.spec.js, all timing out before the fix and passing after; message shown and Send works with the worker script blocked -> new test in e2e/ai-chat.e2e.js, red then green on chromium-laptop and firefox-phone, green on webkit-laptop and webkit-phone
**To Add:** none

## 2026-12-17T19:55:00Z — The docs pictures were already back in step with the app (docs-047)

**Post:** A check had flagged about 150 of WarpCad's help pictures as out of step with the app. Before re-recording anything I re-ran the comparison on current code: 356 passed, none failed, twice. Two later feature commits had already re-recorded about 300 stills. Closed with no picture changed. Built with Claude Code. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 150 drifting stills filed on 2026-12-13 -> TODO/done/docs-047-docs-stills-no-longer-match-head.md Problem; 356 passed, 0 failed, exit 0 on two runs of npm run docs:screenshots, working tree unchanged -> this session's runs; about 300 stills re-recorded later -> git show --stat of bda979f8 (186 files) and 79eb2ca3 (119 files)
**To Add:** none

## 2026-12-17T21:40:08Z — Every iPhone stand-in reaches Apple's drawn camera glass (TODO/core-120)

**Post:** WarpCad's Phone stand-in had camera plateaus 0.2 to 2 mm shallower than Apple's drawings on every iPhone but the 17 Pro, so a pocket cut from it left the phone resting on its lenses. All eight rows now use Apple's drawn figure. #CAD #3DPrinting
Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** shallower by 0.18 to 1.98 mm -> diff of src/core/kernel/recipes/phoneModels.js (old heights 4, 2.5, 5.2, 3.5, 3.5, 1.5, 1.5, 1.5 against 4.43, 3.45, 5.68, 4.28, 4.28, 3.48, 3.48, 1.68); Apple's drawn figure -> TODO/done/core-120 (sheet 1 of each dimensional drawing, read 2026-12-17, extension lines checked); eight rows -> new phoneModels.spec.js and kit.phone.spec.js cases; unit 12,586 passed -> unit run for this code (this session)
**To Add:** none

## 2026-12-17T22:10:00Z — Bringing in your own gist's newer copy no longer reads as an unsaved change (TODO/io-051)

**Post:** In WarpCad, open your own gist link on a device that was level with it, tap Open it to edit, and the step from your other device came in. Then the save chip said "Gist: 1 change not saved". It was counting the gist's own step. Now it reads Saved. #CAD #OpenSource
Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** chip read "1 change not saved" after the merge notice left -> new e2e cases gist-share 22 and gitlab-share 6 failed before the fix on webkit-phone and firefox-tablet; both pass after; unit 12,592 passed and pair 1,544 passed -> test runs for this code (this session)
**To Add:** none

## 2026-12-17T23:00:00Z — The header buttons hold still while the AI works (TODO/ui-181)

**Post:** In WarpCad, an agent driving the app saw the File button at x = 898, then 846, then 1004. Its clicks landed on Help twice. Cause: the "agent working" chip and the save status sat to the right of the buttons, so each one appearing pushed them left. They now sit at the left end, and the buttons stay put. Measured within 1 px. #CAD #OpenSource
Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** undo button moved 22 and 158 px when the chip mounted -> new spec e2e/header-buttons-still.e2e.js failed before the fix, passes after on chromium x3, webkit x2 and two rotating pairs; unit 12,592 passed -> test runs this session
**To Add:** none

## 2026-12-17T23:58:00Z — The Mac and iPhone app now hands agents the guide it tells them to read (TODO/ai-069)

**Post:** WarpCad's first line to a connected AI agent is "read warpcad://guide before your first write." The native app's MCP server did not serve it, so the very first instruction failed, and the agent never got the working method or the printing defaults. The app now serves the guide and the three prompts, with the text kept in one place. #CAD #MCP
Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #MCP
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** seven new Rust host tests failed with "method not found" before the change, 109 pass after; web surface spec 9 passed; unit 12,601 and a rotating pair 1,579 passed -> test runs this session
**To Add:** none

## 2026-12-18T00:04:00Z — Removing a warning no server can raise (TODO/ai-074)

**Post:** WarpCad's AI bridge no longer refuses a second connected agent, but the page still carried a warning chip and sheet text for that case. Deleted them. An older app build that still sends the old status now reads as "connected", pinned by a unit case that failed first.
Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #MCP
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** route spec got "ambiguous" where it expected "connected" before the change; unit 12,601 and ten MCP e2e specs on a rotating pair passed -> test runs this session
**To Add:** none

## 2026-12-18T00:52:00Z — A timing test that stops blaming the machine (TODO/testing-063)

**Post:** One WarpCad test times how long the page freezes when a 217,800-triangle model is cut. On WebKit it counts time the page was not scheduled, so a busy laptop failed a clean cut. It now takes the best of four cuts. A real regression, a 300 ms freeze, still fails all four.
Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #Testing
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** with a 300 ms spin put back in the click and the landing, all four cuts read 303 to 338 ms and the test failed; 21 of 21 repeats pass at seven workers with the spin removed -> test runs this session
**To Add:** none

## 2026-12-18T01:06:00Z — One body, one name in History (TODO/core-121)

**Post:** Rename a part in WarpCad and History used to call it two things: "Cube 2 — placed" on the row that made it, "Rename Lid" on the next. The placement row now reads the new name, and Undo brings the old one back.
Built with Claude Code, reviewed by me.
**Links:** [Repo](https://github.com/WarpCad/warpcad)
**Hashtags:** #CAD #UX
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** unit and browser specs failed before the fix and pass after; History reads "Lid — placed" then "Cube 2 — placed" after Undo -> test runs this session
**To Add:** none

## [2026-12-18T02:20:00Z] — The setup card ate the message box on short phones

**Post:** On a short phone (360x640, 375x667) WarpCad's Assistant sheet ran out of room: the "Connect an agent" card, already squeezed to a sliver, still left the Send button 12 to 25 px off the bottom of the screen once there was a reply on screen. Now the card folds to one row with a Show steps button, Half gets a little taller there, and Send stays on screen. One spec measures both sizes on Chromium and WebKit.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #UX #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `e2e/ai-half-sheet.e2e.js` on chromium and webkit at phone, tablet and laptop (22 passed); Send ended at y 679 of 667 and y 665 of 640 before the change
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T03:00:00Z] — A 15-minute lease that ended while the Mac slept left the door open

**Post:** WarpCad's Mac app lets an AI agent edit your project for a time you pick, say 15 minutes. When time is up the app closes its local port. I found a gap: if the lease ended while the Mac slept, one late call from the agent used up the "it just expired" signal, so the timer found nothing to do and the port stayed open. Calls were still refused, but the port you thought was closed was not. Now one path ends a lease, and the timer, a late call and the 30-second sweep all use it. Three new tests failed first on the open port.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Rust #Security #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** three Rust host tests red before the fix and green after; `npm run check` passes (112 Rust tests). The real sleep-and-wake check on a Mac is still to do
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T03:10:00Z] — Four phone sheets, four copies of the same number

**Post:** On an iPhone, three of WarpCad's bottom sheets (Repeat, Tilt test, Hinge between) sat 52 px up from the screen edge. The Library tab they should clear is 52 px plus the home-indicator inset, 86 px on a notched phone, so each sheet covered the top 34 px of the tab you need to open the Library. A fourth sheet had it right, which is how I spotted it. The number now lives once, on the page root, and all four sheets read it. A new test opens each sheet with iPhone and zero insets and checks its bottom edge against the tab's top. Three of the first eight failed, as they should.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CSS #iOS #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `e2e/safe-area.e2e.js` on chromium, webkit and firefox at phone width (34 passed); bottom edge 792 against a tab top of 766 before the change
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T03:20:00Z] — Crash reports listed what they were meant to drop

**Post:** WarpCad's crash reporter drops any request note that names a secret GitHub gist. When I added GitLab snippets and a GitHub repository backend, nobody extended that list, so a note could carry a snippet id, a repo name or a file name like acme-secret-hinge.warpcad. Now every URL in a report is cut to its site name, so a backend added next year is safe by default. GitLab tokens and the private-token header are covered, and folder paths and project file names are blanked from error text. A new test fails if a storage file reaches a network host it does not list.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Privacy #OpenSource #JavaScript
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 17 new unit tests red before the fix and green after; the storage guard drives the real gist, snippet and repository request URLs through the scrubber
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T03:30:00Z] — The native build downloaded and ran whatever npm served that day

**Post:** WarpCad's native build ran npx --yes on a packer with no version, on the Mac that signs the app, to zip three files. No lockfile covered it. Now the repo's own zip writer does it. Checked: the packer's own unpack reads our file back identical. Not checked: Claude desktop opening it.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #BuildSecurity #SupplyChain #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `scripts/build-mcpb.spec.js` and a guard `scripts/npx-pinned.spec.js`, both red before the change; `npm run mcpb:build` run with an unreachable proxy and npm offline
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T03:50:00Z] — On Android and Windows the app could not save your API key

**Post:** WarpCad's native app picked the iOS Keychain for every platform. Android and Windows have none, so saving an API key or a GitHub token failed there and the key lasted one session. Now only iOS and Mac use the Keychain. Elsewhere the key goes to the app's own storage, and a failed Apple write still refuses rather than quietly using it. Checked in a fake Android shell on three engines. Not checked: a real Android phone.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Android #Security #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `src/storage/keychainCredentials.spec.js` and `e2e/native-keychain.e2e.js` (Android and Windows save and reload on Chromium, Firefox and WebKit), red before the change
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T04:35:00Z] — A 2 kB link could freeze the tab for seconds

**Post:** A WarpCad share link is a whole project in the URL, and a 2 kB link of 60 chained sphere unions blocked the tab for 5.7 to 6.5 seconds when opened, with no way out. Links are now built in a worker of their own: the page stays live (longest frame gap 17 ms), and a Cancel button stops it in about 40 ms. #CAD

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Performance #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `e2e/share-link-heavy.e2e.js` on 9 of 9 projects, frame gap measured before and after in a production build; unit specs for the build client, the seeded fold and the linear tombstone pass
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T07:15:00Z] — Pixel's labels failed contrast and nothing noticed

**Post:** Pixel's phone tab labels read at 3.49:1, under the 4.5:1 text needs, and no test could see it. One spec now reads all eight WarpCad themes and checks the pairs the components really use, then I nudged five tokens to pass. #Accessibility

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Accessibility #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `src/styles/themeContrast.spec.js`, red on five pairs before the token changes and green after; Storybook 78 of 78 on three engines
**Not checked:** a real phone screen in Pixel, and four hint-text pairs that still miss 4.5:1 but that no component is confirmed to use
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T08:15:00Z] — One table for every project setting, and a failed batch now puts them back

**Post:** WarpCad's project settings (name, description, gist, build volume and the rest) were wired by hand in a dozen places, and a batch that threw left them half changed. Now one table drives them all, a failed batch restores every one, and saved files are byte-identical. #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #CAD #Refactoring
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `src/core/documentSettings.spec.js`; nine golden saves captured before the change, re-derived from the old commit and compared byte for byte; the merge fuzz specs unchanged
**Not checked:** by hand in a browser (no control changed, so the scenarios were covered by their specs), and user parts a failed batch adopts, which still stay (filed as core-127)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T08:45:00Z] — The Wi-Fi switch now refuses an address it cannot name

**Post:** WarpCad's native app has a switch that opens its MCP port to other devices on your Wi-Fi, never a VPN or carrier network. It only checked the network's name when it knew one, and on Windows it never does. Now an address with no known owner is refused, and Android's cellular names join the list. #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #Security #Rust
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** two new Rust tests failed first (the address was chosen) and pass now; `npm run check` in warpcad-native, 115 Rust tests, clippy and cargo deny
**Not checked:** a real Android phone or a Windows machine: the `rmnet` and `ccmni` names come from general knowledge, and Windows keeps the switch off until its adapter list is read
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T09:00:00Z] — Two MCP servers could both think they held the lock

**Post:** WarpCad lets two Claude Code servers edit one project file behind a lock file. If one crashed, several waiting servers each deleted the next one's fresh lock, and in 21 of 400 trials two or more of them held it at once. Takeovers now go one at a time. #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #MCP #NodeJS
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `mcp/lock.spec.js` 400 trials, red on the old code (9 to 19 trials with two holders), 0 of 400 five times after; a stress run of 3000 rounds with live holders went from 31 overlaps to 0
**Not checked:** a real Claude Code killed mid-write, Windows (the code uses only create-if-missing, delete and hard-link, but no Windows machine ran it), and whether this was the cause of one flaky `server.spec.js` run (the old code did not reproduce it in 48 runs)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T09:15:00Z] — The Anthropic key no longer follows a redirect

**Post:** WarpCad's chat sends your own Anthropic key in a custom header. A browser drops the standard Authorization header on a cross-origin redirect but re-sends custom ones. Both calls now refuse redirects, and the refusal shows the usual "couldn't reach api.anthropic.com" message. #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #Security #JavaScript
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `src/ai/client.spec.js`, two new specs red first (option missing), green after; the endpoint is mocked, no real key used
**Not checked:** a real redirect in a real browser (never reproduced), and the live Anthropic API
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T09:30:00Z] — Fourteen functions only their own tests called are gone

**Post:** An architecture audit of WarpCad found functions and constants that nothing in the app called, so their tests passed on a path users never run. Fourteen are deleted, and the tests that guarded real behaviour now call what the app calls. The suite is green at 12,936 unit tests. #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #JavaScript #Refactoring
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** a name-by-name search of src, mcp, e2e, scripts, docs and .claude before each deletion; typecheck clean, 12,936 unit tests pass
**Not checked:** an unused-export tool (the repo has none, so a grep did the check), and one pair e2e run is red only on the known Inspector screenshot baseline
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T09:40:00Z] — The desktop extension no longer sends its token while it looks for the app

**Post:** WarpCad's Claude desktop extension finds the Mac app by trying ports 5184 to 5199. If you had set an access token, it sent that token to every listener it tried, before knowing which one was WarpCad. The search now carries no token. It goes only to the address you set, or to an app that identified itself as WarpCad. #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #MCP #Security
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `forwarder.spec.js`, six new specs, the probe one red first (the header was on every request), 30 tests green; the extension bundle still builds
**Not checked:** a real Mac app answering the 401 (the wording comes from its tests), and a program that copies the app's 401 text would still get the token
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T13:40:00Z] — Every form field now takes the style you choose

**Post:** WarpCad has six looks (Kids, Glass and so on) that restyle buttons and fields. But only 23 of about 150 form fields used the shared field parts, so pick a style and most dropdowns, text boxes and tick boxes stayed in the default look. They all use the shared parts now: dropdowns, text fields, text areas, tick boxes and radios, sliders and file pickers. A guard test fails if anyone writes a raw one again. #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #Vue #Refactoring
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the style guard's raw-control list went from 123 controls in 55 files to none; a new Kids test checks the Split sheet's dropdowns and the Inspector's boxes take the style's border; unit tests and the touched browser specs pass
**Not checked:** the full browser matrix on all nine engine and screen combinations, and a real iPhone: WebKit draws a dropdown with its own corner whatever the style says (logged as an owner question)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T14:30:00Z] — One token dialog for GitHub and GitLab, and the wrong expiry day fixed

**Post:** WarpCad had two near-identical dialogs for pasting a GitHub or GitLab access token, plus a third for repositories, and the token handling lived in three copies. A credential fix meant three edits, and they had already drifted: the GitHub one showed a token's expiry in your local time, so west of UTC it could name the wrong day. There is now one dialog and one token store behind both, and the date is read in UTC. #OpenSource

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #Vue #Security
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** a new test set the timezone to Los Angeles and failed first (26 Nov for a token expiring 27 Nov), then passed; the gist, GitLab and Save-as browser specs unchanged and green
**Not checked:** a real GitHub or GitLab token (the fakes stand in), and the native app's own wording of where the token is kept
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T15:05:00Z] — Three hand-kept lists now read from one settings table

**Post:** WarpCad keeps its project settings (name, description, build volume, gist and GitLab snippet links and more) in one table, but three places still listed them by hand: what Undo merge puts back, the words in the "Merged ..." line, and which fields a save writes itself. Adding a setting meant remembering all three. Now each is a column on the table and a spec fails if a row leaves one blank. It also turned up a small bug: a merge that only brought in a GitLab snippet link said "has nothing this project doesn't already have". It now says what it brought.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #Vue #Refactoring
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** a table-driven spec pins every row's answers and what Undo merge does for each, and a new test for the snippet-only merge line; unit and the merge, save and load browser specs green
**Not checked:** the full browser matrix on all nine combinations, and one merge-file browser spec that fails under load and passes alone
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-18T16:02:16Z] — The release guard looks for a probe branch's markers, not the word

**Post:** The iOS release guard in WarpCad refused a clean main because the word "probe" appeared in shipped code. It now looks only for a probe branch's own markers, and both probe branches are still refused. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Tauri #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** `warpcad-native` commit c238ff2 (`scripts/probe-guard.sh`, `scripts/probe-guard.test.mjs`, `scripts/ios-release.sh`); `npm run check` green in that session (23 node tests, 115 cargo tests)
**Not checked:** a real `validate` or upload run (waits on build-019); the `--check` results in scratch clones are from the commit message, not re-run for this post
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-19T01:16:53Z] — A project file can no longer quietly overwrite your own gist

**Post:** A WarpCad project file could name one of your own gists as its save target, and Save would replace it. Now the gist must hold the same project, and the first write from a browser that has never written it asks, showing the gist's title and date. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/io-056 (the problem, confirmed over a fake GitHub backend); the diff; gist and GitLab share specs green on all nine engine and screen-size combinations
**Not checked:** real GitHub or GitLab, a real phone
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-19T16:47:12Z] — Re-recorded two help screenshots

**Post:** Two WarpCad help screenshot tests were red. One picture predated new help pages, the other differed by a sub-pixel text shift. Both are re-recorded and the browser test pair is green. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** expected/actual/diff images from this session; e2e pair run 1658/1939 passed, 281 skipped, 2026-12-19
**To Add:** nothing; optional post

## [2026-12-20T03:30:36Z] — Test waits longer for a refusal on a busy machine

**Post:** A WarpCad browser test failed on busy machines. It checked a save status after 5 seconds while the app still said Opening. That one check now waits 30 seconds. A 7 second stall reproduced it, and the fixed test passed 120/120 idle and 120/120 under load. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #Testing
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** unmodified spec 20/20 idle and 20/20 under synthetic load (no repro); 7 s stall of the paint wait reproduced the failure before the fix and passed after (session output); 120/120 idle and 120/120 under load on chromium-laptop after the fix (session output); the 30 s limit is in the diff; app code unchanged (diff stat)
**To Add:** repo URL once public, docs site URL once it exists

## 2026-12-20T03:57:59Z — A failed batch no longer keeps a part definition it adopted

**Post:** WarpCad fix: a batch that failed after placing a My parts part left that part's definition in the project. Now a failed batch, or a re-fold that throws, puts it back, and Undo still keeps a placed part's copy. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** RED run of src/ai/tools/batch.spec.js, 2 failed 14 passed before the fix (session output); typecheck clean and 9,599 unit tests passed in src/core, src/ai, src/stores, src/storage, src/io after the fix (session output); the fix is in the diff (src/core/document.js); the reproduction through apply_records does not happen, per TODO/done/core-127 (TODO text)
**To Add:** nothing; optional post

## [2026-12-20T04:11:01Z] — Fast-drag browser tests own their own clock

**Post:** WarpCad's browser tests paced gizmo drags with real timers, and the app picks coarse or fine steps from pointer speed. On a busy machine a late timer made a fling read as a creep. The tests now own the drag clock. Built with Claude Code, reviewed by me. #CAD #Testing
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Testing
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** stall-injected repro failed all four fast-drag tests (steps seen 1, 0.1), and the old specs passed 24/24 at load 36 (caller's session output); new specs 400/400 over 20 repeats, 20/20 with the stall, 60/60 at load 36 with one worker, on firefox-tablet + chromium-laptop (caller's session output); no src/ change (diff stat); the clock and the two-frame wait are in the diff (e2e/dragClock.js, rotate-dial and translate-ruler specs)
**To Add:** nothing; optional post

## 2026-12-20T04:26:14Z — Shortcuts are off while a dialog is open (ui-196)

**Post:** Fixed in WarpCad: with a dialog open, Backspace could delete the part hidden behind it. Shortcuts now ask whether a modal is up. That replaced a hand-kept list that had missed four dialogs.

Built with Claude Code, reviewed by me. #CAD #Vue #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Vue #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:**
Backspace deleted a body behind Project settings -> RED e2e run of e2e/shortcuts-behind-dialog.e2e.js, this session
hand-kept list missed four dialogs (key sheet, Project settings, repair dialog, Share sheet) -> TODO/done/ui-196 Problem section
modals register a focus trap (BaseDialog, BaseSheet, HelpSheet) -> src/components/layout, useFocusTrap() call sites
**To Add:** none

## 2026-12-20T04:40:09Z — A project's shape detail is bounded (core-128)

**Post:** WarpCad now checks the detail count on each shape in a project file. A file that asks for more detail than the modeling kernel can handle opens with just those shapes marked broken; everything else still builds. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** a count outside 4 to 256 is refused at eight operations (diff: src/core/kernel/registry.js, requireSegments and its eight call sites; MAX_SEGMENTS in src/core/kernel/tessellation.js); out-of-range rows open broken and the rest builds (diff: src/core/document.js overLimit; src/core/project.spec.js first test); a local edit is still refused (src/core/project.spec.js third test); a file with an out-of-range count opened through File ▾ → Open… in Chromium and WebKit, good shape built, other row broken, no page error (caller's session output); shipped note 2026-12-20 (TODO/done/core-128-a-records-own-segments-has-no-upper-bound.md, What shipped)
**To Add:** nothing; optional post


## [2026-12-20T04:56:00Z] — Pop-ups stay below the status bar

**Post:** In WarpCad's iOS build the page runs under the status bar. The header allowed for that; Help, toasts, dialogs and tool popovers did not. They are now all placed from one "bottom of the header" value, and a style check rejects the old hardcoded numbers. #CSS #OpenSource Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CSS #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** diff; `e2e/safe-area.e2e.js` and the `style-fixed-top` fixture in `src/styles/guard.spec.js`, red first
**Not checked:** the real iOS app (insets were faked in browsers)
**To Add:** repo URL once public, docs site URL once it exists


## [2026-12-20T05:29:11Z] — Forced Light or Dark now sets the browser's own color scheme

**Post:** A forced Light or Dark in WarpCad now sets the browser's own color-scheme too. Native tick boxes, scrollbars and select popups follow the chosen theme, not the device. Built with Claude Code, reviewed by me. #CSS #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CSS #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** diff (src/styles/themes/dark.css and light.css set color-scheme on their own `:root[data-theme]` rules; bare :root left at `dark light`); the problem statement in TODO/done/ui-192-forced-light-or-dark-leaves-color-scheme-on-the-device-setting.md; landing run 2026-12-20 (13,512 unit passed; 1,598 E2E passed on webkit-phone and firefox-tablet, 357 skipped)
**Not checked:** real phones and tablets
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T06:19:55Z] — Focus rings and text colours now checked in every theme

**Post:** WarpCad's Kids theme drew its focus ring in yellow, about 1.3:1 against its surfaces. The ring is now ink with a yellow halo, and a contrast spec checks every theme's focus ring at 3:1 or better. Built with Claude Code, reviewed by me. #CSS #A11y #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CSS #A11y #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** diff (src/styles/skins/kids.css, glass.css, semantic.css, themeContrast.spec.js); RED run this session (Kids ring 1.32 to 1.44:1, Glass ring 2.22 to 2.38:1, both below 3:1); landing run this session (unit 13575 passed; e2e 1641 passed, 318 skipped on webkit-tablet and firefox-laptop; e2e:dev 64 passed, 22 skipped)
**Not checked:** real phones and tablets; the Help stills (TODO/docs-049)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T06:50:00Z] — The header buttons now take the chosen style

**Post:** In WarpCad's six styles, History, Share, File, Help and Assistant stayed plain beside restyled Undo and Redo. They now use the shared button, so each style reaches them. The lint rule that missed them now does too. Built with Claude Code, reviewed by me. #CAD #CSS
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #CSS
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** diff (six header components use BaseButton; guardScan.js matches `height` and `min-height`); TODO/done/testing-072 Problem section; landing run this session
**To Add:** side-by-side of the Kids header before and after

## [2026-12-20T07:02:46Z] — Your own copy of a shared project no longer freezes the tab

**Post:** Making your own copy of a shared WarpCad project froze the tab for about 6 seconds on a 60-sphere union. It now reuses the worker's builds: the longest frame gap fell to 183 ms (Chromium, laptop) and 24 ms (WebKit, phone). Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** docs/decisions/kernel-evaluation-worker.md amendment (TODO/FIND-core-129): longest frame gap from the Replace tap, 5.7-5.9 s before and 183 ms after on chromium-laptop, 6.25-6.5 s before and 24 ms after on webkit-phone, production build, 60-union link; diff (src/stores/share.js keeps the seeds; src/core/kernel/index.js seededFoldCache keeps each offer)
**Not checked:** real phones and tablets; the no-worker fallback; the owner's own link (TODO/core-133)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T07:15:36Z] — Error messages now say they are errors

**Post:** Seven error messages in WarpCad appeared on screen without telling a screen reader anything had failed. Every error line now comes from one component or the shared banner box, both announced as alerts, and a lint rule fails a hand-coloured one. Built with Claude Code, reviewed by me. #a11y
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #a11y
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/ui-197 (four silent lines; three more found in OperationsToolbar); staged diff (42 ErrorLine, 15 BaseBanner tags; guardScan.js style-error-line; CSS removed); unit specs red first for the alert role and the raw Align text; full unit run (13,587 passed) and the firefox-tablet + chromium-laptop pair (1,696 passed)
**Not checked:** a real screen reader (VoiceOver, TalkBack), and real phones or tablets
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T07:23:51Z] — The Claude desktop extension no longer waits for ever

**Post:** A silent program on the wrong port could stall WarpCad's Claude Desktop extension: no reply after 15 s in my test. Each port now gets 1.5 s, and an unanswered request ends at 70 s without being re-sent. Built with Claude Code, reviewed by me. #MCP #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #MCP #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** drive of server/index.js on real sockets this session (silent listener on 127.0.0.1:5184, stand-in app on 5185): no initialize reply in 15 s before, 1,549 ms after; hung tools/call answered at 71,514 ms and sent once; staged diff (forwarder.js, manifest 1.0.4)
**Not checked:** a real Claude Desktop with a rebuilt Mac app (TODO/OWNER.md M40); Windows
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T17:54:00Z] — The hosted app sends its page view without Google's script

**Post:** The hosted WarpCad app no longer loads Google's tag script beside the API key it keeps in your browser. It sends its one page view with its own request, sets no cookie, and its policy allows one Google host. Built with Claude Code, reviewed by me. #CAD #Privacy
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #Privacy
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/build-046 (problem, owner decision 2026-12-18); staged diff (src/analytics/analytics.js: one fetch POST, credentials omitted, no title; scripts/analytics-build.mjs: connect-src only, one host); unit run 13,596 passed and e2e pair 1,685 passed this session (run brief)
**Not checked:** whether GA4 counts the hand-built request; nothing is deployed or pushed; real phones and tablets
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T18:06:33Z] — The native app stops calling itself a browser

**Post:** WarpCad's native app still said "this browser" in several places, and Help had a Check for updates button that could only say no. Now the screens say "this app", and Help says updates come from the store you installed it from. A test guards the wording. Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/ui-190 (finding: native screens said "this browser" or "Download", Help showed Check for updates); staged diff (HelpSheet.vue: v-else button, native line "Updates come from the store you installed it from."; secretPlace.js hostWord(); src/components/secretWording.spec.js reads string literals with the TypeScript parser); unit run 13,619 passed and e2e 1,712 passed this session (run brief, land check green)
**Not checked:** a real phone or tablet running the native shell (acceptance scenario 28); the native shell itself
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T18:25:22Z] — Android, Windows and Mac apps now say when saved data is gone

**Post:** WarpCad's Android, Windows and Mac apps opened empty when their saved data was cleared, and said nothing. Now they say so, as the browser does. The iOS app keeps its own backup, so it stays quiet. A full storage wipe still goes unnoticed. Built with Claude Code, reviewed by me. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/io-058 finding text (bootStorage skipped the watch for every native shell; only iOS runs the app-data mirror); staged diff (useStorageBoot.js nativeMirrorRuns; persistentStorage.js clearedDataMessage); TODO/FIND-io-064 (flag in localStorage, open); landing run unit 13,622 passed, e2e chromium-laptop + firefox-phone 1,697 passed, 280 skipped, 0 failed (run brief, land check green)
**Not checked:** a real Android, Windows or Mac device
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T18:44:45Z] — Open a pasted WarpCad link from the File menu

**Post:** Native WarpCad apps and installed web apps have no address bar, so a shared link had nowhere to go. File ▾ → Open link… now takes a pasted share, gist or snippet link and opens it in the Shared view. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/ui-191 finding text (Problem: the Shared view is reached only through location.hash, and native apps and installed PWAs have no address bar); staged diff (FileMenu.vue and OpenLinkDialog.vue add the File menu row and dialog; src/core/openLink.js decodes, never navigates); committed locally, not pushed (run brief)
**Not checked:** a real phone, tablet or native app; committed locally only, not released or deployed
**To Add:** repo URL once public, docs site URL once it exists

## 2026-12-20T12:57:00-06:00 — Keep a red e2e run's evidence before its re-run

**Post:** A red end-to-end run re-ran its failures once with one worker. That re-run cleared the first run's error folders, so a test could "pass alone" with no failure text left to read. The runner now copies the first run's results and report aside before the re-run. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/testing-071 finding text (the re-run overwrites the first run's failure evidence); staged diff (scripts/e2e-rotate.mjs keepFirstRun, test-results-first-run/ and test-report-first-run/ in .gitignore); session live run with a throwaway spec failing once on webkit-phone and firefox-tablet kept both error-context.md folders and the report (run brief)
**Not checked:** trace.zip (only kept when a run passes --trace, none recorded by default); committed locally, not pushed
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T19:41:32Z] — Check a file opened from outside before copying it in

**Post:** Opening a WarpCad file from Files or Mail on iOS, iPadOS and macOS now checks that it is a project before copying it in. A non-project file leaves nothing behind. Files from outside over 100 MB are refused before they are read. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** staged diff src/stores/fileMenu.js (parseProject runs before importOpenedFile; a parse failure returns before the copy); staged diff src/native/files.js (readOpenedFile stats the file and refuses above MAX_OPENED_FILE_BYTES = 100 MiB before readPickedFile); TODO/done/io-057 text (platforms iOS, iPadOS, macOS; refusal shown as an alert)
**Not checked:** on-device behaviour (owner item H13); committed locally, not pushed
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T20:49:07Z] — Keyboard focus draws the style's ring everywhere

**Post:** Seven focus rules in WarpCad hid the outline and showed focus as a border or shade, so no style's focus ring reached them. File menu rows, the toolbar and the view cube now draw it, and a guard rule catches the next one. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/ui-193 text (seven rules, token bypass); staged diff (six components, guardScan.js style-focus-outline, overlay-focus.e2e.js); committed locally, not pushed (run brief)
**Not checked:** a real phone, tablet or screen reader; no release or deployment
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T20:58:00Z] — Installed app's title bar follows the theme

**Post:** An installed WarpCad kept a near-black title bar and status bar even with Light chosen. The page now sets its theme-color from the chosen theme's background, and System goes back to following the device. Built with Claude Code, reviewed by me. #CAD #PWA
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #PWA #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/ui-194 text (manifest colour hard-coded dark, apply() wrote only data-theme); staged diff (two theme-color tags in index.html, syncChromeColor in useTheme.js); theme-switch e2e 12/12 and unit 13666/13666 this session
**Not checked:** an installed app on desktop Chrome or Android (owner item E12); no release or deployment
**To Add:** a screenshot of the installed title bar in Light, repo URL once public, docs site URL once it exists

## [2026-12-20T21:13:49Z] — The key sheet shares the secret-field code

**Post:** The Anthropic key sheet in WarpCad kept its own copy of the code that reads a pasted secret and wipes the field, beside a shared version the connect dialogs already used. It now uses the shared one, and a new guard fails any password field that does not. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/ui-200 text (fourth copy of the uncontrolled field); staged diff (KeySheet.vue uses useTokenField, secretField.guard.spec.js); unit 613/613 on the touched areas and ai-key, ai-chat, csp e2e 60/60 this session
**Not checked:** a real key against the live API; no release or deployment
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T21:40:00Z] — Restyling now reaches the popovers, the easing and the dimmed controls

**Post:** Editing a WarpCad style file did nothing for a few things: the popover shadow, the easing of seven transitions, two corner radii that Pixel left rounded, and the dimming of 21 disabled rules, each hand-written. They are now tokens every style can set, and three new guard rules stop them coming back. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/ui-195 text; staged diff (semantic.css, pixel.css, guardScan.js, 22 components); styles unit specs 348/348 and appearance e2e 90/90 on three engines at three viewports this session; a driven check in Kids and Pixel
**Not checked:** the Deco, Glass and Blueprint looks by eye; no release or deployment
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T21:50:00Z] — File sizes now read the same everywhere

**Post:** The same STL read about 4.6% smaller in WarpCad's Export list than in the GitHub gist size warning, because one used 1000 bytes per KB and the other 1024. Sizes now come from one function in decimal, as GitHub counts them, and the three copies of the bytes-to-base64 loop became one.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/core-130 text (six size sites on two bases); staged diff (core/byteSize.js and its spec, the callers); unit 8,877/8,877 on the touched areas and the share, export, print and storage e2e green on chromium-tablet + webkit-laptop this session
**Not checked:** a real GitHub gist near the 10 MB limit; no release or deployment
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-20T21:58:00Z] — An invalid field is marked in every style

**Post:** In WarpCad, a number field marked invalid lost its red border under all six styles, because each style's plain field border outranked it. Text boxes, dropdowns and text areas now take the same invalid flag, and one rule draws it. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/ui-198 text (cascade read, then rendered: Kids showed its ink border); staged diff (fieldInvalid.css, four base parts, four callers' copies deleted); the new appearance e2e 18/18 on three engines at three viewports, and variables, formula, inspector and user-library specs green on three projects this session
**Not checked:** the look under Deco, Glass, Blueprint, Minimal and Pixel by eye (the rule is shared and the spec reads the colour under Dark and Kids); no release or deployment
**To Add:** a screenshot of a refused Min under Kids, repo URL once public, docs site URL once it exists

## [2026-12-21T00:50:00Z] — Adding a WarpCad style is now checked, not remembered

**Post:** Adding a visual style to WarpCad meant editing seven places by hand, and only two were cross-checked. A spec now reads the style names off disk and fails if any list disagrees, or if a style names a CSS class no component has. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/docs-048 text; staged diff (themeContrast.spec.js, skinSelectors.spec.js); each check failed first against a throwaway style file, a renamed class, a dropped scene token and a dropped label (this session); unit 13,712 passed, landing run this session
**Not checked:** no release or deployment
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T00:55:00Z] — The repair dialog stops lighting the wrong row on a tap

**Post:** In WarpCad, the dialog that lists what a part change would break lit the wrong item in the 3D view on a phone, because it never learned the touch rules the object list already had. Both now share one small module for them, so a tap lights the item you tapped. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/ui-199 text (two copies of the row-hover rules, the dialog on neither); staged diff (useRowHover.js, DependentRepairDialog.vue); new two-row dialog case failed on the touch projects before the fix, then 424 passed, 0 failed on nine projects this session
**Not checked:** a real phone or iPad; no release or deployment
**To Add:** a short capture of a tap in the dialog, repo URL once public, docs site URL once it exists

## [2026-12-21T01:10:00Z] — A model import or export that goes quiet now ends instead of hanging

**Post:** In WarpCad, a model import or export whose worker went silent left "Importing…" or "Exporting…" on screen until you reloaded the page. Four hand-copied worker clients are down to one shared helper that rejects every pending request when a worker dies, and gives up after three minutes with a way out. Built with Claude Code, reviewed by me. #CAD #WebWorkers
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebWorkers
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/io-059 text (only the image client listened for messageerror, only the shared-build client had a time limit); staged diff (src/core/kernel/workerAsk.js and its 11-case spec, imageClient.js, meshClient.js, exportClient.js); the new spec failed first on the missing module; import, export, photo and assistant e2e specs green on chromium, firefox and webkit this session
**Not checked:** a real out-of-memory worker on a large file; a real phone or iPad; no release or deployment
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T01:35:00Z] — An AI client with no handshake no longer has its first call refused

**Post:** In WarpCad's Mac app, an AI client that skips the handshake had its first tool call refused as "session not known", and again after five quiet minutes. The host now registers the client before the call runs, and forgets it if the request fails. Built with Claude Code, reviewed by me. #CAD #MCP
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #MCP
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/ai-076 text; diff (gate_layer in src-tauri/src/mcp/mod.rs, five new tests in host_tests.rs); the first-call and after-idle tests failed first with the refusal text, then all 121 cargo tests and npm run check passed this session
**Not checked:** the built Mac app and a real client (TODO/OWNER.md M43); no release or deployment
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T01:45:00Z] — A guard now fails on any export that no code uses

**Post:** WarpCad had 17 exports that only their own specs called, so the tests read as coverage of code the app never reaches. I deleted them and added a spec that lists every named export in src and mcp that no code uses. It failed on 36 names first. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/core-131 text; scripts/export-use.spec.js failed on 36 names before the cleanup (the 16 audited names plus 20 constants and seams, run this session) and on one throwaway export, then passed; 107 targeted files (3569 tests), 13,732 unit tests and the e2e pair run green this session
**Not checked:** no release or deployment
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T02:30:00Z] — A project can no longer ask for a million-turn spring or a 100,000-character label

**Post:** A WarpCad project file is untrusted input, and two numbers in it had no ceiling: the turns of a helical sketch and the length of a text label. A tiny file could freeze or kill the tab on open. Now a helical sketch is capped at 20,000 slices and a label at 256 characters. A file over either still opens, with that row marked broken. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/core-132 text; label timing measured this session (about 0.7 s for 200 characters); five new tests failed before the fix (one by aborting the worker out of memory); 13,742 unit tests and the e2e pair run green this session
**Not checked:** how each browser reports a tab that runs out of memory; no release or deployment
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T02:40:00Z] — WarpCad on Android is now offered for .warpcad files (not yet tried on a phone)

**Post:** Android hands a tapped file to an app as a content:// link, not a path, so the app can't just open it. WarpCad's Android shell now copies the file into its own folder first and opens that copy, so your original is untouched and no project of yours is overwritten. The manifest and the Rust side are tested; I haven't run it on a phone yet. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/io-065 text; 16 cargo tests for the name cleaning and the staged-folder reader and 6 new manifest tests, written before the code; `cargo check --target aarch64-linux-android` compiles the Android-only Rust
**Not checked:** the Kotlin has never been compiled (no JDK or Android SDK here) and nothing has run on an Android device or emulator; no release or deployment
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T02:46:00Z] — A file opened beside WarpCad now opens at once (a guess, not yet seen on a device)

**Post:** If WarpCad is already on screen and a project arrives from Files in Split View, the app only looked for it when you left and came back. I couldn't confirm that on a device, so the native shell now just tells the page "a file is waiting" and the page opens it. Harmless if it was never needed. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** TODO/done/io-063 text; one cargo test for the script, one unit test and one e2e case on three engines
**Not checked:** whether the original problem exists on an iPad or Mac; nothing ran on a device; no release or deployment
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T03:37:00Z] — Two unused shell permissions removed from the native app (not yet checked by hand on a Mac)

**Post:** WarpCad's native shell asked for two permissions nothing used: raw-byte reads of granted or picked files, and the desktop app-data folder. Both are gone, so injected page script has less to reach. The Mac build hasn't been checked by hand yet. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** commit body (`build-047`): each grant widened what injected page script could do; the page reads with `read_text_file` only; desktop app-data has no caller; two new cargo tests failed before and pass after; `npm run check` in warpcad-native passed (148 cargo tests); native E2E specs green on chromium-laptop, webkit-tablet, firefox-phone
**Not checked:** the built Mac app (OWNER.md M47); no iOS device or Windows run; nothing pushed or released
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T03:50:00Z] — Two Help pictures reported stale were already current

**Post:** Two WarpCad help pictures were reported stale. An earlier commit had already refreshed them, so nothing needed re-shooting. The same screenshot run found two other outdated ones, now filed. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Help spec 4 passed, 8 skipped; full docs:screenshots 390 passed, 4 failed (print-prep), 818 skipped, this session; TODO/done/docs-049
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T04:08:47Z] — Your own shared link's copy and edit reuse the builds the Shared view made (not timed)

**Post:** Making a copy of your own shared WarpCad link rebuilt the whole project on the page's main thread. Now it reuses the builds the Shared view already made, and so does Open to edit. Not timed or driven by hand yet. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** before-state read from the pre-change `src/stores/remoteShare.js` (not timed); `src/stores/share.js` `foldSeeds()` and the `remoteShare.js` diff passing it to both paths; two new unit tests in `share.spec.js` failed first (4 kernel booleans, expected 0; 5, expected 1) and pass now; typecheck clean, unit 13,745 passed, this session
**Not checked:** timing of either path; a hand drive; real GitHub or GitLab (fakes only); Open to edit still runs one boolean, for a new row whose operand is the browser's own
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T04:21:34Z] — The operations toolbar's three popovers get their own components (ui-201)

**Post:** The operations toolbar in WarpCad was 3,180 lines. Fillet/Chamfer, Resize/Bisect and Mirror are now their own popover components, and the toolbar is 2,407 lines. Their specs pass on all nine engine and viewport pairs. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** OperationsToolbar.vue 3,180 lines at HEAD (git show HEAD), 2,407 now (wc -l, this session); fillet-chamfer, resize-bisect and mirror specs on all nine engine-viewport projects 138 passed, 6 skipped, 0 failed, before landing, this session; landing unit run 13,758 passed, 0 failed, this session
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T04:34:42Z] — The native apps keep the cleared-data flag outside web storage (io-064)

**Post:** WarpCad's "saved data was cleared" notice read a flag from web storage, which a full clear wipes, so the app opened empty and said nothing. Android, Windows and Mac now keep a second copy in app data. Browser unchanged. Built apps untested. #CAD #WebGL Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** notice read a localStorage flag, cleared with web storage → pre-change src/composables/useStorageBoot.js and TODO/done/io-064 text; second copy in app data read by either → diff of src/composables/useStorageBoot.js (readSavedBeforeFlag) and src/native/savedFlag.js; browser unchanged → diff of docs/save-load.md; built apps not driven → TODO/OWNER.md M48; unit 13,767 passed, e2e pair 1,683 passed, 326 skipped, 0 failed, native check 150 cargo tests passed, landing turn this session
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T04:57:23Z] — Assistant opens the panel while WebMCP tools load (testing-074)

**Post:** WarpCad's Assistant could open the API key sheet on a browser with WebMCP, if clicked while its tools were still loading. It now opens the panel. A dev spec that read a bolt's volume too early now waits for it. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** click during the registry import opened the key sheet → diff of src/composables/useWebMcp.js (chat.webMcp set before the import) and the new unit case in useWebMcp.spec.js, unit case RED first (landing evidence); bolt volume read once → diff of e2e/library-remember-params.e2e.js; dev set on chromium-phone + webkit-laptop 7 workers, 72 passed, 16 skipped, 0 failed, three runs in a row (landing evidence supplied with the commit request, not re-run in this session)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T05:10:16Z] — Four millimetre formatters share one rounding helper (core-134)

**Post:** WarpCad had six private millimetre formatters. Four fmt copies now share trimMm from units.js, same output, NaN included. Two formatMm stay separate: one breaks rounding ties differently, the other differs in trailing zeros. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** four of six formatters were `String(Number(x.toFixed(n)))` → diff of src/core/units.js (trimMm exported), joint.placements.js, split.js, splitSheet.js (3 decimals) and gear/mesh.js (4 decimals); NaN and Infinity output unchanged → src/core/units.spec.js (7 tests, RED first); two formatMm kept separate (curves.js -0.125 ties, tessellation.js trailing zeros) → comments in src/sketch/curves.js and src/core/kernel/tessellation.js, Q270 in TODO/OWNER.md; unit 13,775/13,775 and e2e no failures → landing evidence supplied with the commit request, not re-run in this session
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T05:25:16Z] — Print pieces stills re-recorded with the current file sizes (docs-050)

**Post:** WarpCad's Print pieces docs stills showed "2.2 KB" where the app shows "2 KB". The wording changed in an earlier commit, and the screenshots were not re-recorded after that change. All four stills are re-recorded and checked by eye. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** stills read "2.2 KB" where the app shows "2 KB" → TODO/FIND-docs-050 text; wording is core-130's shared formatFileSize, no code change → TODO/FIND-docs-050 text and commit ed080f7a; four stills re-recorded and looked at → docs/screenshots diff in this commit, e2e/docs/print-prep.docs.js; landing run unit 13,775/13,775, e2e pair 1,733 passed 0 failed → landing evidence supplied with the commit request, not re-run in this session
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T05:37:07Z] — roadmap check counts placeholder finding ids (build-048)

**Post:** WarpCad's roadmap check now counts a finding that a lane filed under a placeholder id such as build-NEW-1. Before this, the count came out wrong, and a lane had to take its real number before the landing check would pass. Built with Claude Code, reviewed by me. #OpenSource #DevTools
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #DevTools
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** count was wrong for placeholder ids, and the lane had to renumber first → TODO/done/build-048-roadmap-check-rejects-lane-placeholder-ids.md, Problem section; both id patterns now accept the placeholder form → diff of scripts/roadmap-waits.mjs in this commit; placeholder row in both tables counted → new case in scripts/roadmap-waits.spec.js; unit case red before the fix and spec 8/8 after → session evidence supplied with the commit request, not re-run in this session
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T20:55:40Z] — theme colour, WebMCP chip and export fallback fixes (fix(core))

**Post:** WarpCad: Light or Dark now recolours an installed app's title bar. The theme-color tag came after the static ones. Also fixed: a failed WebMCP load no longer leaves its chip on, and a timed-out export no longer sends later exports to the main thread. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #OpenSource #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Light or Dark not recolouring the title bar, theme-color tag after the static tags → index.html lines 44-45 and the diff of src/composables/useTheme.js in this commit; WebMCP chip stuck on → diff of src/composables/useWebMcp.js; export fallback to main thread for the session → diff of src/core/exportClient.js and src/core/kernel/workerAsk.js; new unit tests for each fix, 5 red with the fix stashed earlier this session → session run output; stored unit and e2e runs green on the committed tree → stamp check 2026-12-21T20:55Z
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-21T22:12:15Z] — WarpCad app screenshots with labelled region IDs (design/app-sections, v1.33.0)

**Post:** WarpCad's design folder now has 77 labelled screenshots of the v1.33.0 app, laptop and phone. Every region has an ID (A12 is the operations toolbar), so a change can be asked for by ID. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 77 screenshots, index.md and capture.mjs added → diff of this commit (79 files under design/app-sections); v1.33.0 → design/app-sections/index.md line 3 and package.json version 1.33.0; laptop and phone sets → index.md sections A to R; A12 is the operations toolbar → index.md section A table; change asked for by ID → index.md line 3
**To Add:** repo URL once public, docs site URL once it exists
---

## [2026-12-21T22:20:52Z] — Planned fixes for navigation controls, Section and phone operations toolbar (TODO ui-202, ui-203, ui-204)

**Post:** WarpCad's library panel collapses cleanly. The navigation controls and operations toolbar don't yet. Planned as three TODO fixes: one popup icon for the controls, Section moved inside it, group launchers on phone toolbars. Nothing built yet. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** library collapses cleanly, navigation controls and operations toolbar do not → owner's request, this session (2026-12-21); three planned fixes → TODO/FIND-ui-202, TODO/FIND-ui-203, TODO/FIND-ui-204 (new in this commit); popup icon, Section inside it, group launchers on phone → each TODO's Trigger and Proposed fix sections; nothing built yet → diff of this commit is TODO/ROADMAP.md and three TODO files only
**To Add:** repo URL once public, docs site URL once it exists

## 2026-12-21T18:28:08-06:00 — Navigation controls fold into one popup icon below the Library

**Post:** WarpCad's viewport navigation controls now fold into one icon below the Library. Tap it and the drag-mode popover opens above it, so the 3D view keeps its space. Verified by touch on phone and tablet. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** controls now fold to one icon below the Library, popover opens above it → diff of src/stores/panelLayout.js (navTier) and src/components/viewport/NavigationChrome.vue (BasePopover, nav:chrome slot); touch-driven acceptance scenarios 7 and 9 PASS on phone Chromium, tablet Chromium and tablet WebKit → acceptance run output, this session (2026-12-21)
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-21T21:11:40-06:00 — Operations toolbar collapses to four launchers on phones and narrow tablets

**Post:** WarpCad's operations toolbar on a phone used to be three rows of icons. It is now one row of four buttons: Combine, Arrange, Shape and To library. Subtract lives inside Combine. Driven by touch at 390 px. Built with Claude Code, reviewed by me. #CAD #WebGL #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** phone toolbar is four launchers, 175 x 60 px (was 216 x 190) → measured at 390 x 844 with the built app, diff of src/stores/panelLayout.js (phone opsTier 'groups') and src/components/viewport/OperationsToolbar.vue; one-row icons need a 938 px pane → OPS_ICONS_MIN_PANE_PX comment (716 px measured in Chromium and Firefox); Subtract inside Combine, driven by touch → TODO/ACCEPTANCE.md scenario 4 Last run; Mirror via Arrange → scenario 16 Last run
**To Add:** repo URL once public, docs site URL once it exists

## 2026-12-22T18:04:39Z — The Section button joins the navigation controls (TODO ui-203)

**Post:** WarpCad's Section button moved into the navigation controls, out of its own box under the view cube. The cut panel now opens beside them, and a dot on the collapsed icon shows a cut is on. Built with Claude Code, reviewed by me. #CAD #WebGL
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Section was a separate box under the view cube that never collapsed → TODO/FIND-ui-203 Problem section (now TODO/done/ui-203-section-button-joins-the-navigation-controls.md); button in the mode row, panel beside the cluster, collapsed icon dot, Shift+S/Esc/chip kept → TODO/done/ui-203 "What shipped" note and the commit diff (NavigationChrome.vue, SectionPanel.vue, SectionControl.vue)
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-22T13:25:36-06:00 — The 3D-print analysis tasks join the roadmap, none built yet

**Post:** WarpCad's roadmap now queues 28 analysis tasks for 3D-printed parts: hand strength formulas, a PLA and PETG material model, a frame solver, then whole-body stress, vibration, wings and hulls. Two are ready. None of the tools exist yet. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 28 tasks queued as roadmap rows 241 to 268 → TODO/ROADMAP.md diff, this commit; two ready (docs-051, core-135) and 26 waiting → same rows, Ready and Waits-on cells; `npm run roadmap:check` agrees on Waits-on cells, counts and Findings ids → output this session; parked 2026-12-18 → docs/decisions/3d-print-analysis.md status line and Tasks filed section; none of the tools built yet, no library adopted → all 28 task files are `status: open` and `src/core/analysis/` does not exist, ROADMAP.md "No library is adopted by this"
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-22T18:36:55-06:00 — A sparse linear solver that handles 100,000 unknowns in seconds

**Post:** WarpCad now has a sparse-matrix conjugate-gradient solver in plain typed arrays, the engine for stress analysis of a whole part. On a laptop it solves about 100,000 unknowns in 0.14 s to 4.2 s. Phone untested, nothing in the app uses it yet. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** about 100,000 unknowns in 0.14 s to 4.15 s, Apple M4 Pro, Node v24.22.2, tolerance 1e-8 → bench/results/2026-12-23-core-139.md, `node bench/analysis-solve.mjs --runs 1 --write`; phone untested → TODO/OWNER.md E13; nothing in the app uses it yet → the new modules are imported only by their own specs and the benchmark (import-cycles spec green this session)
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-22T19:30:40-06:00 — A voxel mesh of any watertight body, for the stress solver

**Post:** WarpCad can now cut a watertight body into small cubes for stress analysis. Voxels are crude at curves but can't fail on a messy mesh. At the default 30,000 cells the volume lands within 1.8 % of the faceted body for a box, sphere, tube, bracket and helical gear. Nothing in the app uses it yet. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** volume errors box -1.74 %, sphere -0.22 %, tube -0.24 %, bracket -0.37 %, gear -1.27 %, default 30,000 cells, against the faceted body → src/core/analysis/mesh/voxelize.spec.js, run this session (unit stage green, 14299 passed); nothing in the app uses it yet → TODO/done/core-140-voxel-mesh-of-a-body.md (first use is ai-080)
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-22T20:01:56-06:00 — A stress solver for any voxel body, and the number that matters for a print

**Post:** WarpCad now has a linear static stress solver for whole bodies, in a worker with progress and cancel. Beyond von Mises it reports the stress across the print layers, the one FDM parts fail on. Cantilever tip within 0.2 %, bar in tension within 0.6 %, plate with a hole within 3 % of finite-width K_t. Nothing in the app calls it yet. Built with Claude Code, reviewed by me. #CAD #FEA #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #FEA #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** cantilever -0.20 %, bar -0.53 %, plate -2.9 % against K_t 2.506, patch test exact → src/core/analysis/fem/solveStatic.spec.js and bench/analysis-validation.mjs, run this session; 94,500 unknowns in 5.6 s in a worker → decision record; nothing in the app uses it yet → TODO/done/core-141-linear-static-fem.md (first use is ai-080)
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-22T21:44:57-06:00 — How hot does the part get, and is that too hot for PLA?

**Post:** WarpCad can now solve steady heat flow through a whole body: faces held at a temperature, heat in, convection to air, and the region above the plastic's softening point. A bar is linear to 1e-6 °C and a fin lands within 5 % of the closed form. Nothing in the app uses it yet. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** bar linear within 1e-6 °C, fin tip rise +4.4 % and root heat -1.6 % against the 1D closed form → src/core/analysis/fem/solveThermal.spec.js and __fixtures__/validation/thermal.json, run this session (unit stage green, 14572 passed); nothing in the app uses it yet → TODO/done/core-145-steady-heat-conduction.md
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-22T22:14:56-06:00 — What does the spar carry in a 4 g pull-up?

**Post:** WarpCad can now work out how lift spreads along a model wing and what the spar carries at 4 g: a vortex-lattice solver, checked against published rectangular-wing values to under 1 %. It is attached flow only and says so. Nothing in the app uses it yet. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** rectangles within 0.9 % of Tuck (1993) at aspect ratios 4 to 8, spar example 4.13 N·m against 4.16 closed form → src/core/analysis/aero/vlm.spec.js and loads.spec.js, run this session; nothing in the app uses it yet → TODO/done/core-146-vortex-lattice-wing-solver.md
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-22T23:36:37-06:00 — A mesher survey with nothing built, and the bug it found

**Post:** WarpCad's tetrahedral-meshing spike closed narrow: licences read from source, the CSP checked, eight test bodies written out, no mesher built or timed. It did find that the STL export's repair halves a deliberate 0.0101 mm skin. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** closed narrow, nothing built → TODO/done/core-148-tetrahedral-meshing-spike.md; skin 32,008.08 to 32,004.04 mm³ → `node bench/analysis-tet-mesh.mjs`, run this session; filed as core-149 → TODO/FIND-core-149-watertight-repair-halves-a-thin-skin.md
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-23T01:10:00-06:00 — The export no longer halves a deliberate thin skin

**Post:** WarpCad's STL export repair was halving a 0.0101 mm skin: the volume went from 32,008.08 to 32,004.04 mm³. The culprit was not the corner fuse we suspected but a short-side collapse that tilted the cut face. It now refuses a collapse that moves more than a millionth of the part's volume. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** skins of 0.0101 to 0.4 mm keep the kernel's volume with 0 open edges → `src/core/kernel/watertight.spec.js` and `src/core/export.spec.js`; 20 of 23 new cases failed before the change; byte-identical output on ten benchmark shapes → `bench/watertight-equivalence.mjs`
**Not checked:** a slicer run on threads, hinges or gears (the guard also refuses collapses there); a cube of 140 mm or more still wedges the skin (`core-151`)
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-23T01:40:00-06:00 — Will the spar take a 4 g pull-up?

**Post:** Ask WarpCad's Assistant "the plane weighs 1 kg, will the spar take 4 g?" and it works it out: 19.6 N of lift a half wing, 4.43 N·m at the root, the spar's stress, and the g where PLA gives up. Inviscid, no stall, no flutter, and it says so. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 19.6 N a half wing, 4.43 N·m, 26.6 MPa at the root of a 10 mm square PLA spar, about 7.9 g to its allowable, for the scenario 17 wing stretched to a 1 m span → src/ai/tools/wing.js run in this session's unit run (src/ai/tools/wing.spec.js, 27 cases green); inviscid, no stall or flutter → the tool's own assumptions and notChecked lists; TODO/done/ai-082-analyse-wing-tool.md
**Not checked:** a real model asking for the span and quoting the assumptions (needs a key); a printed spar broken on a rig
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-23T02:10:00-06:00 — Where does my model boat float, and will it tip?

**Post:** Ask WarpCad's Assistant "all up it weighs 1.5 kg with the battery 100 mm behind the middle, where does it float?" and it gives the draught (40.9 mm on my test barge), the freeboard, how far the stern sits down, GM and whether it is stable, hull speed, and the power to push it. Tap Show on part and the waterline is drawn on the hull. It tells you an FDM hull must be sealed. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** draught 40.9 mm, freeboard 19.0 mm, trim 2.77 degrees, GM 24.6 mm, hull speed 1.54 knots for a 400 x 120 x 60 mm box barge at 1.5 kg with 0.3 kg 100 mm back → src/ai/tools/hull.spec.js (24 cases, closed forms for the box barge) and e2e/ai-hull.e2e.js; waterline on the hull → docs/screenshots/hull-waterline.png
**Not checked:** a real model asking for the weights; a printed hull floated in a bath; the unsourced wave-resistance term (OWNER.md Q287)
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-23T12:10:33-06:00 — Will it tip over? The Assistant now answers the tilt angle

**Post:** Ask WarpCad's Assistant how far a part can tilt before it falls over. A 60 x 60 x 200 mm box standing on its end tips at 16.7 degrees, over the edge it reaches first. Friction is always stated as not checked. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 16.7 degrees (atan(30/100)) for a 60 x 60 x 200 mm box on its end → src/core/analysis/tipping.spec.js and e2e/ai-tipping.e2e.js (green, firefox-phone and chromium-tablet, 2 tests); friction stated as not checked → src/ai/tools/tipping.spec.js; docs in docs/strength-checks.md "Will it tip over?"
**Not checked:** a real model choosing analyse_tipping over measure (needs a key); a lay-on-its-side and weighted-top case driven in a browser (covered by unit specs only)
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-23T12:44:23-06:00 — Will it tip? now runs without the Assistant

**Post:** WarpCad's tipping check no longer needs an API key. Select a part, tap Analyse → Will it tip? in the Inspector: a 60 x 60 x 200 mm box stands and tips at 16.7°. Show on part draws the edge it goes over; Tilt it stands the part on that edge. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 16.7 degrees for the 60 x 60 x 200 mm box, 31 degrees at 100 mm tall, no key → e2e/analysis-panel.e2e.js, green on all nine engine x viewport projects before landing; the panel runs analyse_tipping's own run() → src/stores/analysisPanel.js; docs/screenshots/tipping-panel.png; TODO/done/ui-206-analyse-section-and-tipping-check.md
**Not checked:** a real phone or iPad in hand (driven at the phone and tablet viewports with touch emulation only)
**To Add:** docs/media/tipping-panel.gif; repo URL once public, docs site URL once it exists

---

## 2026-12-23T14:30:30-06:00 — Will it float? now runs without the Assistant

**Post:** WarpCad can check whether a printed hull floats, no API key needed. Analyse: Where does it float? in the Inspector. A 300 x 100 x 60 mm box at 1 kg sits at 33.3 mm draught and is stable. At 20 kg it sinks; it carries 1.8 kg. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 33.3 mm draught and Stable for the 300 x 100 x 60 mm box at 1 kg, 20 kg sinks, 1.8 kg carried → caller's landing test runs (unit 15037 passed; e2e pair firefox-laptop + webkit-phone 1694 passed; e2e:dev 117 passed), e2e/analysis-panel.e2e.js and src/ai/analysisCard.spec.js; Where does it float? button → diff, src/components/inspector/AnalyseSection.vue; panel runs analyse_hull's own run() → diff, src/stores/analysisPanel.js; no key needed → diff, src/components/viewport/AnalysisPanel.vue
**Not checked:** a real phone in hand; a real hull other than the box; a real model driving the tool
**To Add:** docs/screenshots/hull-panel.png; repo URL once public, docs site URL once it exists

---

## 2026-12-23T21:08:33Z — Strength check in the Analyse section (ui-208)

**Post:** WarpCad's Analyse section gets a strength check: pick a side, a load and how the part is held. A 60x12x6 mm bar clamped at one end, 2 kg, reads 19.6 N and 16.3 MPa at the clamped end. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Strength check button and side chooser → diff (AnalyseSection.vue, SideChooser.vue); 19.6 N and 16.3 MPa at the clamped end → landing evidence for ui-208 (strength-check e2e run, this landing, not re-run in this commit); clamped-end example inputs → e2e/docs/strength-checks.docs.js
**To Add:** screenshot docs/screenshots/strength-panel.png

---

## 2026-12-24T04:39:56Z — Stress analysis in the Analyse section (ui-209)

**Post:** WarpCad's Analyse section now has a Stress analysis panel, stress or vibration, with no API key. Pick the held face and the load face, choose PLA or PETG, and Stop ends a long solve at once. Show on part colours the body. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Stress analysis button and the Stress or Vibration choice, held and load face, PLA or PETG, no key → diff (AnalyseSection.vue, AnalysisPanel.vue, StressInputs.vue); Stop ends a solve → diff (analysisPanel.js) and docs/strength-checks.md "Without the Assistant"; Show on part colours the body → docs/strength-checks.md; same whole-body solve as the Assistant → TODO/done/ui-209 "What shipped" and "Goal"; e2e spec green on chromium-tablet, webkit-laptop, chromium-phone → TODO/VERIFY.md ui-209 row (by spec, not hand-driven)
**To Add:** docs/screenshots/stress-panel.png; repo URL once public, docs site URL once it exists

---

## 2026-12-24T04:39:56Z — Stress analysis in the Analyse section (ui-209)

**Post:** WarpCad's Inspector now has a Stress analysis button in the Analyse section. It runs the same whole-body solve the AI Assistant uses, so the card and its numbers match, and it needs no key and no connection.

You choose Stress or Vibration, the side that is held, and for Stress the side that is loaded, plus the force and the material. While the solve runs a progress bar shows, with Stop beside it. Show on part colours the body from blue to red.

Vibration on the docs' L-shaped bracket still runs past the two-minute solve cap in the browser, so that is open for a look at the modal solver. Built with Claude Code, reviewed by me.

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Analyse button, Stress or Vibration, held and load face, material → diff (AnalyseSection.vue, StressInputs.vue, analysisChoices.js); same whole-body solve as the Assistant and same card → TODO/done/ui-209 "What shipped" and "Goal"; progress bar with Stop → diff (AnalysisPanel.vue, analysisPanel.js) and docs/strength-checks.md; Show on part colours the body blue to red → docs/strength-checks.md; Vibration past the two-minute cap in the browser → TODO/OWNER.md Q301 (open question, not fixed)
**To Add:** docs/screenshots/stress-panel.png

---

## 2026-12-24T19:06:27Z — Vibration on thin parts (perf-011)

**Post:** Vibration on the docs' L-shaped bracket in WarpCad used to run past the two-minute cap. Factoring the stiffness matrix once cut the solve from 482 s to 12 s in Node. Thin-walled open boxes are still slow. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Vibration past the two-minute cap on the docs bracket → TODO/done/perf-011 "What shipped"; Node 482 s to 12.3 s → TODO/done/perf-011 (median of 3); thin-walled open box still slow → TODO/FIND-perf-012; factor once and precondition → diff (factorStiffness.js, solveModal.js)
**To Add:** repo URL once public

---
## 2026-12-24T19:53:13Z — Lighten in the Analyse section (ui-210)

**Post:** WarpCad's Analyse section can lighten a part without the AI Assistant or a key. Set the held and load faces, then the share to keep (20-80%). The lighter shape previews see-through; Apply lands one new body and one Undo takes it back. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Lighten in the Analyse section, no Assistant or API key → docs/strength-checks.md "Lightening without the Assistant" and diff (AnalyseSection.vue); held and load faces, share kept 20-80 % → docs/strength-checks.md steps 1-4 and TODO/done/ui-210 "Interaction model"; preview see-through, Apply lands one new body, one Undo takes it back → docs/strength-checks.md steps 5-7; Discard writes nothing → docs/strength-checks.md ("Discard drops the result")
**To Add:** docs/screenshots/lighten-panel.png

---

## 2026-12-24T20:14:00Z — Vibration on a thin tube open at both ends (perf-012)

**Post:** WarpCad's Vibration solves a thin tube, open at both ends, in 25.9 s in Node. Its stiffness factor stores shared row lists once, so it fits the 512 MiB limit. In the browser, one run each on one Mac at laptop size: 23.7 to 43.5 s. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 25.9 s in Node, median of 3, shared M4 Pro → TODO/done/perf-012 "What shipped" and docs/decisions/3d-print-analysis.md; factor 398 MiB under the 512 MiB limit → TODO/done/perf-012 and diff (ldl.js, solveModal.js); 23.7 to 43.5 s in WebKit, Chromium and Firefox, laptop size, one Mac, one run each → TODO/done/perf-012 "What shipped" (caller-supplied timings, not re-run in this session)
**To Add:** repo URL once public

---


---
## 2026-12-24T21:30:00Z — Wing loads in the Analyse section (ui-211)

**Post:** WarpCad's Analyse section now gives a model wing's lift, root bending moment and a stall-speed estimate without the AI Assistant. Pick a spar from the project to see its stress and the g at which it fails. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** Wing loads in the Analyse section, no Assistant or key → docs/model-aircraft.md "Without the Assistant" and e2e/analysis-panel.e2e.js (ui-211); lift, root moment, stall estimate, spar stress and failing g → docs/model-aircraft.md steps 2 and 4
**To Add:** docs/screenshots/wing-panel.png

## 2026-12-24T22:26:32Z — Lightened part as editable pockets, research (core-152)

**Post:** Can a topology-optimised part come back as editable sketches? In WarpCad research: sometimes. Pockets beat the mesh in 5 of 7 block runs, but printed as it sits, their clear-of-clamp peak stress came out 26% and 155% higher. Not shipped. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** research only, nothing shipped → docs/decisions/3d-print-analysis.md "A lightened part as editable features" and TODO/done/core-152-lightened-part-as-editable-features.md; pockets beat the mesh in 5 of 7 block runs at equal mass → same section, Results table; 26% and 155% higher clear-of-clamp peak, printed as it sits → same table, rows "printed as it sits (+Z)"; not shipped → TODO/ROADMAP.md open rows (ai-086 and core-155 unbuilt)
**To Add:** repo URL once public

---

## 2026-12-24T22:44:55Z — Analyse panel refusals worded for a person (ui-212)

**Post:** WarpCad's Analyse panel used to tell a person to change a cellCount, or to run a tool, when a stress or Lighten run was refused. Those sentences now name the panel's own Run and Lighten buttons. The Assistant's wording is unchanged. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** the panel showed the tool's sentence as it was, with a cellCount advised → TODO/done/ui-212-stress-panel-advises-a-cell-count.md "Problem"; the panel's stress runner passes byHand → diff (src/stores/analysisPanel.js); the time-cap, edited-meanwhile and solver sentences → diff (src/ai/tools/stress.js, src/ai/tools/lighten.js); Assistant's sentences unchanged → stress.spec.js and lighten.spec.js assertions, unit 15161 passed (landing run)
**To Add:** repo URL once public

---

## 2026-12-24T23:30:26Z — Analyse panel folds so it no longer covers its marker (ui-213)

**Post:** WarpCad's Show on part could draw its marker right underneath the panel you asked from. The panel now folds to its title and buttons until you want the figures back. #CAD #OpenSource
Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** marker drawn under the panel at 820 x 1180 with Wing loads → TODO/done/ui-213-analyse-panel-covers-the-marker.md "Problem"; panel folds to title row and buttons while a marker or colours are on, See the figures unfolds → diff (src/components/viewport/AnalysisPanel.vue, data-testid analysis-panel-fold); the marker clear of the panel → e2e/analysis-panel.e2e.js expectMarkerClearOfPanel (green in the landing check, e2e headless and dev)
**To Add:** repo URL once public

---

## 2026-12-25T00:02:09Z — Lighten keeps flat faces on the original's planes (core-153)

**Post:** WarpCad's Lighten tool used to leave a kept flat face up to half a cell off the original. On a 60 x 20 x 30 mm block that face now sits on the original's plane. In a Chromium build the block went from 44.6 g to 17.6 g, with 0 open edges in the exported STL. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** kept face up to half a cell off, 0.302 mm on the 60 x 20 x 30 mm block → measurement supplied with this commit's brief (plain Node, this session); block 44.6 g to 17.6 g and 0 open edges in the exported STL → production build in Chromium, this session; face sits on the original's plane → diff (src/core/analysis/topopt/keptFaces.js, src/ai/tools/lighten.js)
**Not checked:** no real printed part, no real model run.
**To Add:** repo URL once public

---

## 2026-12-25T01:39:40Z — Lighten asks which face of a part prints on the bed (ui-214)

**Post:** WarpCad's Lighten panel now asks which face of a lightened part sits on the print bed, and shapes the new part for that direction. It used to assume the part prints as it sits. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** "used to assume it prints as it sits" → TODO/done/ui-214-lighten-panel-asks-which-way-it-prints.md "Goal" (always assumes as it sits) and the removed `as it sits` note in src/stores/analysisPanel.js lightenInputOf (diff); asks which face is on the bed, shapes for that direction → diff (src/components/viewport/LightenInputs.vue Prints on chooser, src/stores/analysisPanel.js buildDirection, analysisPanel.lighten.spec.js it.each)
**To Add:** repo URL once public

---

## 2026-12-25T02:03:25Z — Lightening benchmark's mesh baseline matches the Lighten tool (core-157)

**Post:** Internal fix, nothing changes in WarpCad itself: our lightening benchmark now builds its mesh baseline the way the Lighten tool does. On a 60 x 20 x 30 mm test block, the baseline's kept faces went from up to 0.30 mm off the original to 0 mm. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** internal benchmark, no product change → diff (bench/lighten-as-features.mjs; nothing under src/); block mesh faces 0.3024 mm off before and 0.0000 mm after → bench output, this session (Apple M4 Pro, Node 24, as reported in the commit brief); 17.93 g before and 17.58 g after → same bench output
**To Add:** repo URL once public

---

## 2026-12-25T03:17:26Z — Straight-through cuts pass the bar, fragilely

**Post:** WarpCad's topology optimiser can now be held to straight-through cuts. It meets the 10% stress bar on the seven agreed blocks, then misses a fresh one by 31% over the plain mesh. Too fragile to trust alone, so no part of the app turns it on yet. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** seven rows within 10% and the fresh block at +31% → docs/decisions/3d-print-analysis.md "Against the mesh the tool lands now"; no part of the app sets cutAxis → grep of src/ (only the optimiser, its spec, and doc comments mention it)
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-25T04:30:36Z — Cut layouts trace into a sketch of pockets (core-155)

**Post:** WarpCad's topology optimiser can now turn its cut layout into one sketch of pockets, subtracted from the original. Not in the app yet, and it says nothing about strength. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** fitPockets and pocketRecords added in src/core/analysis/topopt/pockets.js → diff (this commit); 27 unit tests → pockets.spec.js (24 plain it/test calls plus one it.each over three axes); not in the app yet → grep of src/, bench/, e2e/, mcp/ finds callers only in topopt and the bench; says nothing about strength, and no browser run → TODO/done/core-155 "Limits"; full unit run 15233 passed in 691 files, e2e pair webkit-tablet and firefox-laptop passed, dev-server e2e passed → caller-supplied run output, this session
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-25T04:45:00Z — 3MF export keeps your part colours (io-066)

**Post:** WarpCad now exports 3MF with each part's colour: every colour is its own closed part, already in place, for multicolour printing. Not yet tried in a slicer or printed. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** export-ui.e2e.js parses the download for two parts, two colours, no open edges; a production-build drive did the same and re-imported the file
**Not checked:** no slicer opened a file; nothing was printed
**To Add:** repo URL once public, docs site URL once it exists

---

## 2026-12-25T05:19:08Z — Fewer gaps in overlapping-part exports (core-159)

**Post:** Overlapping parts now export with far fewer gaps. On one test seed, 4 of 2,500 STL unions and 2 of 6,611 3MF colour parts had open edges; now none do. A second seed still shows rare gaps, so the export docs no longer promise every file is closed. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** STL unions open 4 to 0 and 3MF shells 2 of 6,611 to 0 on seed 7 (2,500 groups), measured this session → caller-run sweep output; second seed still has failing groups (8 to 3) → caller-run sweep output, this session; docs/export.md no longer says every file is closed → diff of docs/export.md (staged)
**Not checked:** no slicer or printer run on these files beyond the CuraEngine slice reported for the commit
**To Add:** repo URL once public, docs site URL once it exists

---

---

## 2026-12-25T05:46:04Z — Smaller 3MF exports (io-068)

**Post:** WarpCad's 3MF files are now compressed. A 229,452-triangle scan went from 16.3 MB to 3.1 MB, for about 0.13 s more export time. No new dependency: the browser does the compression.

Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 16,266,646 to 3,144,649 bytes and 1,170 to 1,302 ms median of 3 → Node 24 measurement of the export function, this session, load average 5 to 11; no new dependency → diff (CompressionStream, package.json unchanged)
**Not checked:** no slicer has opened a compressed file (OWNER.md M50); export time not measured in a browser or on a phone
**To Add:** repo URL once public

---

## 2026-12-25T06:40:00Z — Tests that tell slow from broken (testing-078)

**Post:** Some WarpCad tests failed only because the computer was busy. I timed them quiet and loaded, gave the slow process-starting ones 30 s instead of 5 s, and cut a solver test from 69 s to 6 s with the same checks. Hangs still fail. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Testing #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** slowest cases 6.5 s under load against the old 5 s limit; temporary hanging tests failed at 30 s; thin-walled tube 69.5 s to 5.9 s at load 7 to 9
**Not checked:** load above 42
**To Add:** repo URL once public

---

## 2026-12-25T07:15:37Z — Closed exports for overlapping parts (core-161)

**Post:** Overlapping WarpCad parts could export with open sides in three cases. All three now write closed files. One of 7,500 random test groups still does, and the printability check now reads the triangles the file holds. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** three cases 1267, 1239, 1978 closed → TODO/done/core-161 "What shipped" and this session's sweep output; one of 7,500 groups still open (seed 31337, group 362) → sweep output this session, TODO/FIND-core-163; printability check reads the written triangles → diff of src/core/kernel/watertight.js and docs/export.md (staged)
**Not checked:** no slicer or viewer opened the changed files; no printer run; rare gaps remain
**To Add:** repo URL once public

---

## 2026-12-25T12:17:09Z — Print pieces lays turned parts on the right face (core-162)

**Post:** WarpCad's Print pieces export could lay a turned part with a drilled hole on a small side instead of its largest face, and flag it as needing supports. It now measures each face from its outline. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 30 x 20 x 10 mm drilled plate turned 30/30/30: old 300 mm² bed face with supports flagged, new 550.55 mm² → Node comparison and chromium and webkit drive this session; unit test fails on the old code → src/core/printPrep.spec.js
**Not checked:** no slicer or viewer opened the file; no printer run
**To Add:** repo URL once public

## 2026-12-25T12:58:08Z — Overlap closing no longer leaves a four-face side (core-163)

**Post:** WarpCad export fix: closing a tiny gap between overlapping parts could leave four faces on one short edge. Both cases found, one STL and one 3MF, now export closed. 2 of 12,500 random groups still write a small gap, filed for later. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** seed 31337 group 362 open file 1->0 across a 2,500-group sweep → sweep output from the implementing session (copied in the handoff); two of 12,500 groups still open (seed 77120263) → same sweep output, TODO/DEFER-core-165-two-small-gaps-on-seed-77120263.md; strip join and release change → staged diff of src/core/kernel/watertight.js
**Not checked:** no slicer or viewer opened the changed files; no printer run; the two open groups remain
**To Add:** repo URL once public

---

---

## 2026-12-25T12:59:50Z — Surface area after Offset (core-164)

**Post:** WarpCad's measure tool could report the wrong surface area after Offset on a turned part with a hole: 1712 mm2 instead of 1839. It now sums each face's outline. The same faces could also break a later cut, fixed separately (core-166). Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** drilled 30 x 20 x 10 mm plate turned 30 deg, Offset -1 mm: 1711.79 before, 1838.79 after → src/core/kernel/measure.spec.js, failing then passing this session; same flow over a live MCP client in Chromium and WebKit: 1839.64 mm2, hand-checked; booleans broke after that Offset → Node measurements this session, TODO/done/core-166
**Not checked:** no slicer, viewer or printer run; the boolean fault was open when this was written and is fixed by core-166
**To Add:** repo URL once public

---

## 2026-12-25T15:58:00Z — Booleans after Offset on a turned part (core-166)

**Post:** WarpCad fix: a cut after Offset on a turned, drilled part could leave holes in the solid. A test plate read 2286 mm3 instead of 3411. Offset now splits those faces into triangles, and files saved before the fix reopen closed. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** bisect of the turned, offset plate in the app, Chromium: 2286.57 mm3 and 44 open edges before, 3410.88 mm3 and closed after → MCP drive this session; eight files saved by the old build reopened closed in Chromium and WebKit → same drive; faces cut into triangles → staged diff of src/core/kernel/offset.js
**Not checked:** no slicer, viewer or printer run
**To Add:** repo URL once public

---

## 2026-12-25T17:04:04Z — Lighten lands editable pockets (ai-086)

**Post:** WarpCad's Lighten can now land straight pockets as an editable sketch, turn and Subtract when a stress check passes, and the mesh otherwise. The wait is longer: 130-142 s for a small block, up from 23-36 s. Pockets landed in 6 of 10 test cases. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #AI #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** pockets land only when peak stress is within 10 % of the mesh's, and landed in 6 of 10 test cases → caller's run report this session, not re-run here; 23-36 s before and 130-142 s now, 540-600 MB → caller's run report (Chromium, production build, one laptop, one run each); TODO file moved → git status this session shows the staged rename TODO/FIND-ai-086 to TODO/done/ai-086
**Not checked:** full-size times in Firefox or WebKit, phones, larger parts; the wait is open as owner question Q312
**To Add:** repo URL once public

## 2026-12-25T19:15:00Z — Multigrid makes Lighten's stress checks faster

**Post:** WarpCad's static stress solves now use multigrid. Lighten on a test block dropped from 129.5 s to 45.9 s (Chromium, one laptop). That is still slower than the 23-36 s it took before it looked for editable pockets. Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** multigrid on every static solve -> diff; 129.5 s and 45.9 s -> Lighten runs this session (production build, one run each); 23-36 s -> docs/decisions/3d-print-analysis.md
**To Add:** screenshot of a lightened block with its pockets

## 2026-12-25T13:55:29-0600 — analyse_hull's waterline can be drawn back onto a capture

**Post:** capture_view can now draw the waterline analyse_hull finds, as outlines over the picture. An agent gets the hull's flotation outline from one call and can check it in the next. Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #WebGL #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** marker.pathsMm draws over the picture -> diff (src/render/analysisMarker.js, src/render/offscreenCapture.js); analyse_hull thins its waterline to 240 points at most (0.1 mm tolerance unless more is needed to fit), rounded to 0.01 mm -> diff (src/core/analysis/hydro/waterline.js); 75 points, 1,539 characters for a 360 x 120 x 60 mm hull -> MCP client drive this session, headless Chromium, WebKit and Firefox against the production build
**To Add:** screenshot of a capture_view picture with the waterline drawn over a hull

## 2026-12-25T20:06:20Z — Use the mesh now ends Lighten's pocket search (ui-216)

**Post:** Lighten spent most of its wait hunting for editable pockets, and Stop threw the mesh away too. A button beside Stop now ends only that search and keeps the mesh. One laptop: button at 23 s, mesh shown 0.2 s after the press. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** button after 23.4 s (25.5 s and 22.9 s in two other runs), press shows mesh in 0.2 s, CPU 103 % to 0 % -> caller's hand-measurement report this session (production build, Chromium 1440x900, one laptop; not re-run here); button only while mesh is ready and search runs -> diff of src/stores/analysisPanel.js (onMeshReady, meshNow)
**Not checked:** real phones and tablets; WebKit timing beyond the caller's one phone-size run (21.9 s)
**To Add:** screenshot of the Use the mesh now button beside Stop

## 2026-12-25T21:18:41Z — A used sketch can be moved again (ui-219)

**Post:** In WarpCad, a shape made by Subtract now says where its ingredients went: History. A sketch a cut has used also has a Position button there again, so you can move it and the hole is re-cut without rolling back. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** note wording and Position button -> diff of ParamFields.vue and TimelineRow.vue; hole re-cut after a move -> e2e/timeline-panel.e2e.js run this session (chromium-laptop, webkit-phone, firefox-tablet) and a hand drive at 390 px and 1440 px
**To Add:** screenshot of a sketch's History row with the Position button

## 2026-12-25T21:42:02Z — A long History row names fewer steps (ui-220)

**Post:** A Subtract with 60 cutters used to fill a WarpCad History row with every name. Now the row names the first three, then "+ 58 more", and selecting it lists them all in a box that scrolls. That row went from 124 px to 44 px at laptop width. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 124 px to 44 px at 1440x900 -> TODO/done/ui-220-many-cutter-subtract-row-taller-than-history.md ("Shipped" paragraph), measured in this session's production build (Chromium); first three names then "+ 58 more" -> diff of src/core/timelineLabel.js
**Not checked:** real phones
**To Add:** screenshot of the 60-hole Subtract row, closed and open

## [2026-12-25T22:20:10Z] — Lighten gives the same verdict at any load

**Post:** WarpCad's Lighten gave a block a mesh at 100 N and editable pockets at 222 N. A linear analysis should not care. The cause was rounding the optimiser amplified, so it now solves at unit load. The same verdict at 100, 222 and 300 N in each browser engine. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 100 N mesh and 222 N ten pockets (before) → TODO/done/core-167-pocket-outcome-changes-with-the-size-of-the-load.md, Problem table; unit-load solve and multiply-back → diff of src/core/analysis/topopt/unitLoads.js, simp.js, asPockets.js; same verdict at 100, 222, 300 N with ten pockets in Chromium and WebKit and eight in Firefox → docs/decisions/3d-print-analysis.md, core-167 table (built app, this session)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-25T22:37:00Z] — Loft joins outline corners instead of crossing to the middle of a side

**Post:** A Loft paired outline points by distance, so a face could run from one corner to the middle of the other shape's side. Outlines with equal point counts now join corner to corner when that is flatter. Some saved Lofts change shape on open. Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** pairing rule and same-count condition → diff of src/sketch/resample.js in this commit (TODO/core-168); saved Lofts change shape on open → TODO/done/core-168-loft-cuts-corners-when-proportions-differ.md
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-25T23:11:53Z] — The Mac app waits long enough for Lighten (ai-089)

**Post:** An AI agent working in WarpCad's Mac app was told a long Lighten "did not answer", though it could still land. The app now waits 5½ minutes for that one call, and a minute for the rest. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** told "did not answer" though it could land → pre-change docs/mcp.md and TODO/done/ai-089, Problem; 330 s and 60 s → diff of warpcad-native src-tauri/src/mcp/gate.rs, tests run this session
**Not checked:** a built Mac app (TODO/OWNER.md M51)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-26T00:23:32Z] — Stop marks only its own turn's rows (ai-088)

**Post:** In WarpCad, pressing Stop on the AI Assistant marked earlier, finished turns "not kept" and hid their result cards, though that work was still in the project. Now only the stopped turn's rows say so. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** earlier rows marked and cards hidden → TODO/done/ai-088, Problem, and the failing e2e run this session; only the turn's own rows now → diff of src/ai/transcript.js, unit and e2e runs this session
**Not checked:** a live model, a real phone or tablet
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-26T00:45:00Z] — Multigrid in Lighten's mesh optimisation (perf-014)

**Post:** WarpCad's Lighten now uses multigrid in its mesh optimisation. Ten test parts went from about 1,031 s to 554 s in total with the same outcomes, on one laptop. Some parts use about 100 MB more memory. #CAD #OpenSource
Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** ten cases 1,031 s to 554 s, slab 183 to 38 s, same outcomes, about 100 MB more memory on some parts → measurements in docs/decisions/3d-print-analysis.md, 'The optimiser's own solves'; multigrid with Jacobi fallback → diff of src/core/analysis/topopt/innerSolve.js
**Not checked:** a phone, Firefox and WebKit beyond the block case.
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-26T02:38:23Z] — Lighten cuts a bracket along two axes (core-156)

**Post:** WarpCad's Lighten can now give an L bracket editable pockets: two sketches, two cuts, one Undo. Of 14 test cases, 7 passed in every run, 4 in some, 3 never (mesh instead). Brackets wait 45 to 165 s longer. Built with Claude Code, reviewed by me. #CAD #3Dprinting
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3Dprinting
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 14 cases on 6 bodies, 7 / 4 / 3 split → docs/decisions/3d-print-analysis.md, "Cuts along two axes"; two sketches, two Subtracts, one Undo → same section, Rules, and TODO/VERIFY.md core-156 row 2; 45 to 165 s longer, 14 s to 142 s → same section, "Wait and memory"
**Not checked:** a phone was not timed; one laptop
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-26T03:21:08Z] — Large models stay drawn at every zoom (render-013)

**Post:** WarpCad hid big models when zoomed out. The camera goes to 100 m, but its far clipping plane stopped at 40 m, so a 5 m cube vanished past about 40 m. The far plane is now a fixed 1 km. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 40 m far plane, 100 m camera limit, 5 m cube gone past about 40 m → TODO/done/render-013-far-plane-hides-models-past-40-m.md, "Problem" and the request quoted there; far plane now 1 km (10 x MAX_DISTANCE_MM) → diff of src/render/scene.js, FAR_MM
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-26T03:42:03Z] — The Analyse panel steps aside for History on phones (ui-222)

**Post:** On a phone, a tap on History's first row landed on the Analyse panel, which sat over History's sheet. The panel now steps aside while History is open and comes back when it closes. Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** tap landed on the panel, History's sheet under it → TODO/done/ui-222-phone-history-sheet-opens-under-the-analyse-panel.md, "Problem"; panel steps aside on phone only, keeps its session → diff of src/stores/analysisPanel.js and its spec; five phone specs 15 of 15 failing before, 15 of 15 passing after, on three engines → caller's test runs this session (not re-run here)
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-26T04:12:00Z] — Phone sheets stand on the offline strip (ui-223)

**Post:** On a phone's first visit, WarpCad's "ready to work offline" strip shortens the app, but the bottom sheets didn't know. The Analyse panel covered the Inspector's tab. Now the strip's measured height is published and those sheets stand on it. Built with Claude Code. #CAD #PWA
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #PWA
**Disclosure:** Built with Claude Code.
**Evidence:**
- the strip shortens the app and the Analyse panel covered the Inspector tab -> TODO/done/ui-223 Problem text; red run of e2e/offline-strip.e2e.js this session
- height published as --layout-app-strip-height via ResizeObserver, sheets listed -> diff
- spec green on three engines -> 24/24 passed on chromium-phone, webkit-phone, firefox-phone this session
**To Add:** phone screenshot of the panel above the strip.

## [2026-12-26T05:00:00Z] — A twisted Loft is the same size whichever way it turns

**Post:** In WarpCad, twisting a Loft left or right gave two different volumes: every curved wall was split on the same diagonal. Each one now gets a middle point and four triangles. A 20x10 mm rectangle to a rhombus goes from 600 to 800 mm3. Saved Lofts can change size. Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** rectangle to rhombus 800 mm3 -> e2e/sketch-primitive.e2e.js, green in the landing run, and a production-build drive; 600 before -> the same spec's red run; twisted square 6,309 / 8,976 -> 7,643 -> TODO/done/core-171 file (7,642.7 also read in the app); saved Lofts and rim Fillet -> TODO/done/core-171 file
**To Add:** repo URL once public, docs site URL once it exists

## 2026-12-26T15:05:00Z — Loft looks past a point in the middle of a straight side (core-172)

**Post:** In WarpCad, one extra point halfway along a straight side could make a Loft cut its corners off. Fixed when the slices have different point counts: a 16 x 6 mm top with such a point over 20 x 10 mm now builds 872 mm³. Equal counts aren't covered yet. Built with Claude Code. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 872 mm³ → unit, e2e and hand-scripted drive this session; corners cut off (869.6 mm³ before) → RED e2e run and TODO/core-172; equal counts not covered → diff (`chooseLoftPlan`) and TODO/core-180
**To Add:** screenshot of the block

## [2026-12-26T15:20:00Z] — Every browser now cuts the same pockets

**Post:** WarpCad's Lighten cut different pockets in Chrome, Safari and Firefox. JavaScript leaves the last digit of tanh and ** to the engine, and 200 optimiser steps grew it. Own arithmetic fixed that. It is still touchy: a tiny change of load can flip the verdict. Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #JavaScript
**Disclosure:** Built with Claude Code.
**Evidence:** different pockets per engine, identical after, seven cases one run each -> docs/decisions/3d-print-analysis.md, "How far the pocket layout moves on tiny differences"; cause -> same section and TROUBLESHOOTING.md; sensitivity left -> the finding filed with the task
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-26T16:40:05Z] — A Loft turns by the Twist you type (core-173)

**Post:** A twisted Loft in WarpCad now turns by the angle you type. It used to slip to the next corner partway through. The walls run straight between slices, so a big twist narrows the middle, and saved twisted Lofts change shape. Very large turns still fall back. #CAD Built with Claude Code.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** volumes 1,600 / 2,400 / 2,339 mm3 -> production-build drive this session; slips past 30 to 65 degrees before -> e2e run red on the old source (935.6 mm3 at 64.7 degrees) and TODO/done/core-173; saved Lofts change and the fallback -> diff
**To Add:** a picture of the twisted square with two and with five slices

## [2026-12-26T17:17:30Z] — An agent's session stays open while its call runs (ai-090)

**Post:** WarpCad's local MCP server could drop an AI agent's session while its call was still running, if the call waited more than 5 minutes. Now the session stays open until the answer is sent. Built with Claude Code. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** old behaviour -> unit test red on the old source; new behaviour -> mcp/liveHttp.spec.js and a scripted drive this session (tab frozen 6 min 12 s, answer after 369 s)
**To Add:** nothing

## [2026-12-26T17:39:21Z] — The Tilt test and Overlap panels stop above the navigation pad (ui-224)

**Post:** From tablet width up, WarpCad's Tilt test and Overlap panels could sit on top of the navigation pad. Now they stop above it and scroll inside. In the Tilt test, Change edge and Done stay pinned at the foot. In a window too short for both, a few buttons stay covered. Built with Claude Code.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** panels stop above the pad, measured by useNavigationReach -> diff (TiltTestPanel.vue, OverlapResults.vue, useNavigationReach.js); Change edge and Done held at the foot -> diff (.tilt-panel__actions sticky); a few buttons still covered in a short window -> TODO/done/ui-224 ("it did at 1280 x 660 and 600"); phone unchanged -> diff (@media min-width 641px)
**To Add:** nothing

## [2026-12-26T18:00:00Z] — Long MCP calls are no longer dropped (ai-091)

**Post:** An agent asking WarpCad for a slow job could be cut off: Claude Code gave up after 60 s with no start of an answer, or 5 minutes with no progress. SSE keep-alives didn't count. The MCP host now sends progress every 30 s. #CAD #MCP Built with Claude Code.
**Links:** none
**Hashtags:** #CAD #MCP
**Disclosure:** Built with Claude Code.
**Evidence:** 60 s and 300 s drops and the same calls succeeding afterwards -> claude -p runs against the real local host this session (Claude Code 2.1.358); 30 s interval -> diff (PROGRESS_EVERY_MS)
**To Add:** nothing

## [2026-12-26T18:11:39Z] — Lighten no longer refuses pockets over a small jump in volume

**Post:** WarpCad's Lighten could refuse to cut pockets over a 0.5 % miss in volume: a new pocket arrives all at once and steps past the target. Now it widens the ones already there. The catch: my test part still gets the mesh, with a truer reason. #CAD #OpenSource

Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** new specs red on the old code; the reproducer driven in emulated Chromium, Firefox and WebKit on production builds before and after
**Not checked:** a real phone or tablet
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-26T19:18:46Z] — Undo AI turn stays on after an AI turn that kept nothing (ai-092)

**Post:** Undo AI turn stays on after an AI turn that kept nothing. Before, a stopped or failed turn switched it off, even when the turn before was still the newest change. An edit of your own still switches it off. Built with Claude Code. #CAD #OpenSource

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** unit specs in useAgent.spec.js red before the change and green after; e2e case in e2e/ai-scripted.e2e.js red without the composable fix and green with it; landing run unit 15711 passed; e2e pair firefox-phone + chromium-tablet 1762 passed, 0 failed; a temporary drive script (not committed) passed 171 of 171 checks on chromium, firefox and webkit at 390x844, 820x1180 and 1440x900, scripted model, no live model
**Not checked:** a live model; a real phone or tablet
**To Add:** repo URL once public, docs site URL once it exists

## 2026-12-26T20:13:45Z — Analyse panel buttons stay in sight (ui-225)

**Post:** WarpCad's Analyse panel could scroll Show on part and Done out of sight. They now stay at the panel's foot while the form and figures scroll above, on laptop, tablet and phone. Built with Claude Code.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** buttons out of sight before -> red e2e runs and before-build screenshots, this session; held on laptop, tablet, phone -> e2e/analysis-panel.e2e.js green on 9 engine/viewport projects for the ui-225 test, this session
**To Add:** screenshot of the panel at 1280 x 720

## 2026-12-26T21:10:37Z — Analyse panel steps aside for the Assistant on phones (ui-226)

**Post:** On a phone, WarpCad's Analyse panel used to poke out above the Assistant's sheet. It now steps aside while the chat is open and comes back when you close it, with your inputs and results intact. Built with Claude Code.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** panel above the sheet before -> drive of a build of the previous commit and red e2e runs, this session; inputs and results intact after -> ui-226 specs in e2e/analysis-panel.e2e.js green, this session
**To Add:** screenshot at 390 x 844

## 2026-12-26T22:05:29Z — Lighten's landed mesh shows its stress from finer cells (core-175)

**Post:** Lighten's landed mesh now reports its stress from a finer solve. The coarse cells it used read low: on the docs' bracket the peak goes from 15.7 to 23.4 MPa and the margin from 2.33 to 1.56. Use the mesh now waits 2 to 6 s longer for that figure. Built with Claude Code. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** docs' bracket on the bed at -Z, coarse 15.73 MPa / margin 2.33 -> fine 23.45 / 1.56, docs/decisions/3d-print-analysis.md "The landed mesh's stress (`core-175`, 2026-12-26)" table; use the mesh now waits 2 to 6 s longer -> same section, "Cost" and solve column (1.8 to 5.1 s, Node, one laptop)
**Not checked:** a phone; a live browser run of the Lighten panel in this commit
**To Add:** repo URL once public, docs site URL once it exists

## 2026-12-26T23:20:41Z · Analyse result comes into view at the panel's top (ui-232)

**Post:** The Analyse panel now scrolls a new result into view. After Check or Run, the answer used to start under the form, partly behind the held buttons. Now a result, a Lighten preview or a refusal opens at the top, and stays put while you type or once a result goes stale. Built with Claude Code.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** new result starts under the form and held buttons cover part of it before -> TODO/done/ui-232-a-new-analyse-result-arrives-below-the-fold.md, Problem section; new answer scrolls to the top, stays put for edits, stale results and typing -> src/composables/useAnswerInView.js and src/stores/analysisPanel.js (arrive()), staged diff; emulated Chromium, Firefox and WebKit only -> the ui-232 specs on all nine engine and viewport projects, and the landing pair chromium-laptop and firefox-phone
**Not checked:** a real phone or tablet
**To Add:** before and after screenshot of a Stress result at 1280 x 720

## 2026-12-27T00:01:00Z · The Library sheet opened under the Analyse panel on phones (ui-227)

**Post:** On a phone, WarpCad's Library could open underneath the analysis panel, and on a small one you couldn't reach its tab to close it. The panel now steps aside while the Library is open and comes back as you left it. Built with Claude Code. #CAD #OpenSource
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** opened underneath, and the tab covered at 320x568 -> TODO/done/ui-227 Problem section and the RED phone e2e run this session (12 of 15 failed); steps aside and comes back as left -> staged src/stores/analysisPanel.js and the ui-227 specs in e2e/analysis-panel.e2e.js, 0 failed in the landing e2e pair run this session
**Not checked:** a real phone
**To Add:** before and after screenshot at 320 x 568

## 2026-12-27T00:14:00Z · The Assistant sheet covered the strip's buttons on tablets (ui-228)

**Post:** On a tablet-width screen, WarpCad's Assistant sheet sat on top of the strip that offers Reload after an update. Tapping the strip's OK hit the Assistant. The sheet now stands on the strip. Checked in emulated Chromium and WebKit, not yet on a real tablet. #CAD #OpenSource

Built with Claude Code.
**Links:** none
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** covered before, tap on OK landed on the Assistant -> before and after drive with taps in emulated Chromium and WebKit at 820x1180 this session; new tablet specs failed before the change and pass on Chromium, Firefox and WebKit -> e2e/offline-strip.e2e.js runs this session; up to 1099 px -> ChatPanel.vue diff
**Not checked:** a real tablet
**To Add:** before and after screenshot at 820 x 1180

## 2026-12-27T01:23:22Z — Plain words when Fillet meets a sloped wall (core-176)

**Post:** WarpCad used to answer a Fillet on a sloped wall with things like "geometry is not closed at vertex -9.999999999999996". Now it says the walls slope or curve, and what to do about it. Built with Claude Code, reviewed by me. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** raw messages ("geometry is not closed at vertex", "0.00mm wide") -> probe run on the unchanged kernel, this session; new sentence and unchanged accepted shapes -> diff; way out works -> fillet.spec.js and a driven run at 390x844 and 1440x900, this session
**To Add:** screenshot of the Fillet popover showing the new message on a phone

## [2026-12-27T01:34:18Z] — A cut wing that stays closed

**Post:** Splitting a lofted wing in WarpCad could leave one half with open edges, so it would not export. The geometry library's tidy-up of the cut face was losing part of it. I ported that routine and fixed two faults. 200 test cuts: 26 open before, none after. Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** wing export refused before and accepted after, driven in the app this session; 26 of 200 and 0 of 200 from the sweep scripts this session
**Not checked:** no slicer opened the files
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-27T02:40:00Z] — A mirrored Loft that really mirrors

**Post:** Draw a Loft's outlines mirrored in WarpCad and you could get a different solid. One L-shaped test part came out at 450 mm³, pinched in the middle, or 703 mm³, depending on which way the L faced. Now it is 703 both ways. Some saved Lofts change shape. Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 450 and 703 mm³ -> resample.spec.js on the old and new code, and the L driven both ways round in the app this session; 78 and 50 of 32,000 -> sweep scripts this session
**Not checked:** no real phone or tablet; some saved Lofts between irregular outlines change shape
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-27T03:20:00Z] — 24,000 triangles, gigabytes of garbage

**Post:** WarpCad's Lighten could use 5 GB of tab memory in WebKit on a small bracket. It was garbage, not data: simplifying the mesh refilled two Sets for each edge it weighed. Arrays give the same mesh, and runs now peak at 265 to 350 MB. One Mac, no phone yet. Built with Claude Code. #CAD #JavaScript
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #JavaScript
**Disclosure:** Built with Claude Code.
**Evidence:** "5 GB": 5,425 MB physical footprint, one WebKit rep on the old build; cause: unit spec counted 30,494 Set.clear calls, decimation alone 1.2 to 8.8 GB old and 111 to 114 MB new; 265-350: four new-build reps, two runs each; same mesh: saved projects matched
**Not checked:** a phone or tablet; other parts than the docs' bracket and block
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-27T03:59:37Z] — fix(core): make a left and a right twist the same size (core-179)

**Post:** A 20 mm square twisted 30° in WarpCad was 7,898 mm³ turned one way and 8,098 mm³ turned the other. It should be 8,000 both ways. It is now 7,998 either way, for sketch twists and helical gears alike. Saved twisted models change slightly. Built with Claude Code. #CAD #OpenSource

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 7,898 / 8,098 / 7,998 mm3 and saved models changing: production-build drive and diff, this session
**To Add:** before/after screenshot of the twisted square

## [2026-12-27T04:04:13Z] — fix(ui): keep the phone Analyse panel under the toolbar with the offline strip up (ui-229)

**Post:** On a 320 x 568 screen, WarpCad's "ready to work offline" strip pushed the Analyse panel up over 28 px of the toolbar. The panel now gives up the strip's height from its own and scrolls inside instead, with its buttons held at the foot. Built with Claude Code. #CAD #CSS

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #CSS
**Disclosure:** Built with Claude Code.
**Evidence:** 320 x 568 and 28 px: probe and red run on the old build (chromium, webkit, firefox phone); 25 px clear after: probe on the new build
**To Add:** before/after screenshot at 320 x 568

## [2026-12-27T04:57:07Z] — fix(ai): say how a loft twist narrows the middle (ai-093)

**Post:** A WarpCad loft's walls run straight between slices, so a twist narrows the middle. A 20 mm square 6 mm up holds 2,400 mm³, and 1,600 with a 90 degree twist. The create tool now says to add a slice every 30 to 45 degrees. Built with Claude Code, reviewed by me. #CAD #OpenSource

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** 2,400 / 1,600 mm3 from the TODO/done/ai-093 text (re-measured after core-178 and core-179); create-tool description text from the diff of src/ai/tools/schema.js in this commit
**To Add:** before/after picture of the 90 degree twisted square

## [2026-12-27T04:45:00Z] — A refusal that now says what to change

**Post:** WarpCad's Lighten refused some parts with advice that could not work, like keeping more of the part. On that print bed the loaded end hung over nothing. It now says the part needs support that way up, and names the faces that do work. Built with Claude Code. #CAD #3DPrinting
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** four refusals and old sentences: TODO/done/core-174 and Node runs this session; printable set in two pieces: docs/decisions/3d-print-analysis.md, 'The four refused beds'; new sentence driven in Chromium, WebKit and Firefox this session; 6 of 600 random parts: same section
**Not checked:** nothing was printed; no real phone or tablet
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-27T06:52:45Z] — fix(ai): listen once for a kept-alive socket closing (ai-094)

**Post:** WarpCad's local MCP host added a close listener to a socket on every request. On a kept-alive connection they piled up, and Node warned after 11. Now it adds one per socket and session, and 14 calls on one connection give no warning. Built with Claude Code. #CAD #OpenSource

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** on every request the host added a socket close listener (diff of mcp/liveHttp.js, this commit); 11 listeners and the MaxListenersExceededWarning: preview-server run this session, old file; 14 calls on one session: one warning before, none after: same run
**To Add:** none

## [2026-12-27T08:33:38Z] — A Twist that says when it is too much

**Post:** A WarpCad Loft twisted too far between two slices joined other corners and said nothing. A 150 degree Twist looked like 30 the other way. The Slices card now says so, and what Twist to give a slice in between. #CAD #OpenSource

Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** fallback and row text: diff; 150 degree example: TODO/done/ui-230; 479 of 482 and 663 of 748: a measuring script this session; unchanged solids: same ring lists for 1,500 random Lofts, this session
**Not checked:** no phone or tablet hardware; no screen reader; nothing printed
**To Add:** a screenshot of the Slices card

## [2026-12-27T09:02:08Z] — A steadier Lighten layout that was not kept

**Post:** WarpCad's Lighten pockets can change when the load changes by a billionth. A per-density step limit made them far steadier in tests, but one part broke a rule set beforehand, so it was not kept. The app is unchanged.

Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** billionth load change → TODO/FIND-core-182 Problem section (1e-9); spread 14.5 to 1.0, and one part's rule failure → docs/decisions/3d-print-analysis.md 'The second attempt' tables (Node 24, Apple M4 Pro, 2026-12-26 and 27); app unchanged → staged diff has no src/ file
**To Add:** none needed

## [2026-12-27T09:05:00Z] — fix(ui): show the Tilt test angle whole (ui-231)

**Post:** WarpCad's Tilt test showed "16.69" with its last digit cut in half. The field now reads 16.7, and the angle behind it stays unrounded. Rounding the text alone would have written 16.7 back on a focus and blur, so an untouched number field now writes nothing. Built with Claude Code. #CAD

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code.
**Evidence:** cut-off "16.69": TODO/done/ui-231; reads 16.7 and angle unrounded: e2e/analysis-panel.e2e.js, this commit, nine-project run this session; write-back: RED unit run this session (NumberField emitted 16.7)
**To Add:** none

## [2026-12-27T13:20:13Z] — fix(ai): the Claude desktop extension passes progress on as it arrives (ai-095)

**Post:** WarpCad's Claude desktop extension (1.0.6) now passes the app's progress notices on as they arrive, not with the answer. A 204 s lighten sent progress at each 30 s step in a test with a real MCP client. Whether Claude desktop asks for progress is unknown. Built with Claude Code. #CAD
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** extension 1.0.6 and progress passed on as it arrives → staged diff of mcp/desktop-extension/server/forwarder.js and manifest.json; 204 s lighten at each 30 s step, then the answer → real MCP client over stdio against the real web endpoint, headless Chromium, this Mac, this session (204.13 s answer); whether Claude desktop asks for progress → not known, the Claude desktop app was not run (TODO/OWNER.md M51)
**To Add:** none

## [2026-12-27T14:03:20Z] — fix(ui): keep the Assistant's composer on screen in a short phone window (ui-233)

**Post:** WarpCad's Assistant sheet on a 320 px phone pushed its message box and Send button below the screen. Send's foot sat at y 634 of a 568 px window. The composer now stays at the sheet's foot and what sits above it scrolls. #CAD #OpenSource Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** Send's foot at y 634 of 568 before the fix, failing on Chromium, WebKit and Firefox → new case in e2e/ai-half-sheet.e2e.js, run this session before the fix; composer held at the foot in windows up to 480 x 720 → src/components/ai/ChatPanel.vue diff, this commit; Send now spans y 514 to 558 at 320 x 568 → measured this session after the fix
**To Add:** none needed

## [2026-12-27T14:33:50Z] — fix(render): section cap wins over a coplanar face (testing-080)

**Post:** A box standing on a slab showed the slab through about half of its cut face in WarpCad's Section view. The cut cap now has a polygon offset, so it wins the depth tie. The checking-fit docs picture is regenerated. Checked in headless browsers only. #CAD #OpenSource Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** box on slab showed slab through about half of cut face on Chromium, WebKit, Firefox before the fix (19102 of 36088, 2365 of 4290, 2187 of 3800 cut-face pixels) → new case in e2e/section-view.e2e.js, run this session; cap polygon offset -1 → src/render/sectionPlane.js diff, this commit; section-view.e2e.js 36/36 on six engine-viewport projects → run this session; checking-fit docs picture failed only dark, 51 px against 50 → reproduced three times this session; far-plane change in 755a7a7f (2026-12-25) flipped a depth tie → git log 755a7a7f and TODO/done/testing-080-checking-fit-section-still-differs.md; checked in headless browsers only, not real GPUs → this session's test scope
**To Add:** none

## [2026-12-27T15:07:28Z] — fix(ai): say when a lightened part's margin is below 1 (core-184)

**Post:** WarpCad's Lighten now says when a lightened part would break at this load. A 40 x 10 x 10 mm PLA bar at 60 N had margins of 0.08 to 1.86 across Keep 25 to 80%, and the ones under 1 now show a line saying so. #CAD #OpenSource Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** before the change a margin below 1 was shown like any other → diff of src/ai/analysisCard.js and src/ai/tools/lighten.js, this commit; margins 0.08, 0.93, 1.36, 1.86 at Keep 25, 40, 60, 80 % on a 40 x 10 x 10 mm PLA bar at 60 N → Node runs of lighten_part this session; line shown on the Analyse panel and in lighten_part's answer → src/ai/analysisCard.js marginLine and the judged() step in lighten.js, this commit
**To Add:** none

## [2026-12-27T14:54:39Z] — fix(core): keep a load on its line when checking a lightened mesh (core-185)

**Post:** WarpCad checks a lightened part again on finer cells. For a bar pulled straight that check moved 0.75 mm, not 0.26: the new mesh was slightly lopsided, so the pull landed off its axis and bent it. The load now keeps its line: 0.27 mm. Stress analysis still has the fault. Built with Claude Code. #CAD

**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 0.26 and 0.75 mm before, 0.27 mm after → docs/decisions/3d-print-analysis.md "The load keeps its line of action" (Node, one run each); cause → same section, crossed test table; Stress analysis still affected → TODO finding filed by this commit (Node, and 17.2 MPa read in the built app); mesh still lopsided → the other finding filed by this commit
**To Add:** none

## [2026-12-27T17:15:28Z] — fix(ui): keep the File button out from under the Assistant on narrow phones (ui-235)

**Post:** WarpCad's header put the File button under the Assistant button on a 320 px phone. Five buttons and the save dot do not fit that width with tighter gaps, so below 375 px the title leaves the row and Help shows the version. Buttons keep their tap size. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** on a 320 px phone the File button ran under the Assistant button, overlapping by 20 px with the local version label and reaching 362 px wide with a release-length label → TODO/done/ui-235-file-button-overlaps-the-assistant-button-at-320.md "Shipped as" and Problem sections; five buttons and the save dot need about 296 px, so gaps alone could not fix it → same file, "Shipped as"; below 375 px the title block leaves the row and Help shows the version label → src/views/AppView.vue and src/components/layout/HelpSheet.vue diffs, this commit; no header buttons overlap from 320 to 390 px, buttons keep tap size → driven on a production build this session (TODO/VERIFY.md ui-235 row)
**To Add:** none

## [2026-12-27T17:22:24Z] — fix(ai): say which lightened-mesh peak is at the held and loaded faces (core-186)

**Post:** Lightened parts with a peak near a held or loaded face now also show the highest stress farther away, from the same solve. The margin stays on the peak. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** peak within 5 mm of a held or loaded face → the new sentence in the panel and lighten_part, same solve, no extra solve → src/ai/analysisCard.js clearLine and src/core/analysis/topopt/asPockets.js diffs, this commit; margin stays on the peak → src/ai/tools/lighten.js diff, this commit; 390 x 844, 820 x 1180, 1440 x 900 light and dark drive, real phone not tried → TODO/VERIFY.md core-186 row
**To Add:** none

## [2026-12-27T18:57:53Z] — fix(ui): open Strength check and Stress analysis at their head (ui-234)

**Post:** WarpCad's Strength check and Stress analysis opened scrolled past their own titles when another analysis was already open. The load field they focus is no longer scrolled to, so the form opens at its head. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** opened 170 px and 266 px scrolled at 1280 x 720 with another analysis open, in Chromium and Firefox, not WebKit → TODO/done/ui-234-strength-check-opens-scrolled-past-its-first-choices.md "What shipped" and Problem; the form focuses with preventScroll → src/components/viewport/StrengthInputs.vue and StressInputs.vue diffs, this commit
**To Add:** none

## [2026-12-27T19:06:00Z] — perf(core): shorten Lighten's two-axis pocket layout (perf-017)

**Post:** WarpCad's Lighten is faster on brackets: the docs' example went from 75 s to 45 s in Chromium on one laptop, with the same result to the last bit. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 45 s against 75 s in Chromium, 34 against 80 in WebKit, 69 and 80 against 178 and 192 in Firefox, docs' bracket, production builds, one Apple M4 Pro → docs/decisions/3d-print-analysis.md "The two-axis layout's solve", this commit; same records after Apply old and new → same section; same additions in the same order → diffs of assemble.js, multigrid.js and filters.js and their bit-for-bit specs, this commit; no phone or tablet timed → same section
**To Add:** none

## [2026-12-27T20:32:08Z] — fix(ui): keep Send inside the Assistant's sheet in a short window (ui-236)

**Post:** In a short window, WarpCad's Assistant could push Send off the screen. The message box now stays at the foot of the sheet and the rest scrolls above it, on a sideways phone too. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** Send 101 px below the sheet's foot at 820 x 600 and 176 px at 844 x 390 before, inside after → scripted drive on the dev host, Chromium; inside on Chromium, Firefox and WebKit → e2e/ai-half-sheet.e2e.js diff and the lane's targeted runs, this commit; 81 px of 3D view at 844 x 390 in Half → same drive, TODO/OWNER.md Q335; no real phone or keyboard tried → TODO/VERIFY.md ui-236
**To Add:** none

## 2026-12-27T20:50:45Z — Fillet and Chamfer refuse leaning walls (core-187)

**Post:** A 3 mm Chamfer on a Loft whose top was shifted 3 mm sideways came back 21.5 mm wide where it was 23, with no error. WarpCad now refuses it in plain words. Saved projects with such a step no longer open. #CAD #OpenSource Built with Claude Code.
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 21.5 mm vs 23 mm -> measured, TODO/done/core-187 and docs/decisions/geometry-kernel.md; refusal -> e2e/fillet-chamfer-operation.e2e.js, landing run 2026-12-27; 0.05 mm -> src/core/kernel/fillet.js; saved projects -> driven 2026-12-27, TODO/FIND-core-204
**To Add:** screenshot of the refusal in the popover

## [2026-12-27T21:10:53Z] — fix(core): stop a wing cut writing one STL side from four faces

**Post:** A wing cut at 555 mm in WarpCad wrote an STL side shared by four triangles, while the kernel counted zero open edges. The join now splits at the repeated corner, and pieces with bad sides fell from 20 to 14 of 1,258. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** 555 mm and 71 mm cuts writing four triangles on one side, 0 open edges counted → TODO/done/core-189-needle-face-and-its-reverse-left-on-one-side.md (Shipped and Problem sections), this commit; 20 to 14 of 1,258 pieces, cuts at every whole mm 1 to 629 → test output this session, lane run for TODO/core-189; export bytes unchanged on 10 shapes → bench/watertight-equivalence.mjs output this session; every STL side walked once each way in Chromium, WebKit and Firefox → production build driven by script this session
**To Add:** none

## [2026-12-27T21:47:50Z] — fix(core): say where a step stops a Fillet or Chamfer

**Post:** Ask WarpCad for a 5 mm Fillet above a 4 mm step and it used to answer with kernel text about prismatic solids. Now it says there is a step or floor 4 mm in, and that the radius must be less than 4 mm. Chamfer does the same. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:** old kernel text → red test output this session; new sentence at 5 mm over a 4 mm step, Fillet and Chamfer → production build driven by script this session
**To Add:** screenshot of the popover

## 2026-12-27T23:05:00Z — Lighten's pocket layout reuses its factor's memory (perf-018)

**Post:** Lighten in WarpCad made a new 17 MB matrix factor at each of 200 steps and left WebKit to clean up. It now refills one. Alone in a worker, that layout peaks at 250-335 MB, down from about 700, with identical results. Built with Claude Code. #CAD #WebKit #OpenSource
**Links:** none yet
**Hashtags:** #CAD #WebKit #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
3.4 GB of 3.9 GB typed arrays, 200 steps, 17 MB a step -> Node allocation count, this session
250-335 MB vs 687-734 MB, 11 s -> four fresh WebKit worker sessions each, Playwright WebKit, 14-CPU Mac, this session
identical results -> old/new comparison: 400 random grids, 150 random layouts, 9 real layouts, this session
1,018 MB not repeated -> TODO/done/perf-018, and 13 app sessions this session
**To Add:** a before/after memory chart

## [2026-12-27T23:50:39Z] — Even walls between symmetric Loft outlines (not released)

**Post:** A WarpCad Loft between a rectangle and a circle leaned one way, so its volume depended on which way the rectangle faced. Outlines symmetric in the same direction now get even walls. Some saved Lofts change shape. Not released yet. #CAD #OpenSource Built with Claude Code, reviewed by me.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code, reviewed by me.
**Evidence:** a 5 mm radius circle under a 6 x 16 mm rectangle was about 424 mm3 and under 16 x 6 about 515 before the change (figures from docs/decisions/geometry-kernel.md core-192, which records them as measured before this change) → both now 531.81 mm3 (production build driven by script, this session, 531.811 mm3 in both orientations); outlines symmetric in one direction get even walls → diff of src/sketch/resample.js (evenedOut); some saved Lofts change shape → docs/decisions/geometry-kernel.md core-192 "Saved Lofts between symmetric outlines change shape"; not released → Q338 in TODO/OWNER.md and the caller's instruction for this run
**Not checked:** a hand drive of the change at phone, tablet and laptop viewports; it is not released
**To Add:** repo URL once public, docs site URL once it exists

## [2026-12-28T00:18:47Z] — A worm's two hands are now one size (core-193)

**Post:** WarpCad worms: a right hand and a left hand are now the same size, and far fewer cuts through a worm export with open sides (219 of 4,320 test cuts before, 18 after). Saved worms change size slightly when reopened. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
219 of 4,320 seeded cuts open before, 18 after, both hands one volume -> measurement scripts this session, table in docs/decisions/geometry-kernel.md, 'A worm's thread'
saved worms change size -> same section
nothing printed -> TODO/OWNER.md Q327
**To Add:** screenshot of a right and a left worm

## [2026-12-28T00:43:46Z] — Open loads a project with a step it can't build, not released (core-204)

**Post:** WarpCad opens a project even when one step can't be built. A new Fillet/Chamfer check refuses some walls, and one such step used to block the whole file. That step and what depends on it are left out with a banner, and saving writes back the same bytes. Not released yet. Built with Claude Code.
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
Fillet/Chamfer check refuses some walls -> TODO/done/core-204-open-keeps-the-good-steps.md, Problem section (core-187)
one step blocks Open and restore, restore starts empty -> same file, Problem section, driven 2026-12-27
step and dependents left out, banner -> same file, What shipped
saving writes back the same bytes -> same file, What shipped (derived flag, file byte for byte)
not released yet -> git tag --contains 018c2e4c (core-187) lists no tag; latest tag v1.36.0 (2026-12-23)
**To Add:** screenshot of the banner with the project open

## [2026-12-28T01:55:12Z] — Fillet and Chamfer take a turned and moved part with a hole (core-206)

**Post:** WarpCad fix: Fillet and Chamfer could refuse a plate with a hole after you turned and moved it. Leftover corners in its straight edges threw the 2D inset off. They're dropped first now. Built with Claude Code. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
plate with a hole refused after turn and move -> TODO/done/core-206 file, Problem section; new E2E test red on the old code this session
leftover corners threw the inset off; now dropped -> diff (dropStraightCorners) and TODO/done/core-206 file
**To Add:** screenshot of a turned, holed plate with a filleted rim

## [2026-12-28T02:08:00Z] — An STL with open sides that nothing warned about (core-207)

**Post:** WarpCad fix, not released yet: a split wing could write an STL with open sides while the app's own count read zero. The STL writer was dropping a face. The count now asks the writer's own code which faces it drops. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
4 open sides, openEdgesOf 0 -> TODO/done/core-207 file, Problem section
writer dropped a face; count runs the writer's snap -> diff (leftOutOfFile) and TODO/done/core-207 file
not released -> not pushed, lane landing
**To Add:** slicer screenshot of the open wing piece before the fix

## [2026-12-28T03:12:00Z] — Lighten says when a kept face needs support (core-197)

**Post:** WarpCad fix, not released yet: Lighten could keep a face that hangs over nothing on your print bed and say nothing. For a mesh result it now says about how much area needs support, and which way up avoids it when that is certain. Built with Claude Code. #CAD #3DPrinting
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #3DPrinting
**Disclosure:** Built with Claude Code.
**Evidence:**
said nothing before -> TODO/done/core-197 file, Problem section; the old code gives an empty note for the docs bracket on +X, run this session
area and beds in the new sentence -> diff and docs/strength-checks.md
not released -> not pushed, lane landing
**To Add:** docs/screenshots/lighten-panel.png shows the note

## [2026-12-28T03:15:00Z] — Text labels that exported as open solids (core-213)

**Post:** WarpCad fix, not released yet: many Text labels, even the default "Label", exported an STL with open sides and no warning. Strokes are now merged flat and extruded once, and "8" has its holes back. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](<repo-url>) | [Docs](<docs-url>) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
default Label open, no warning -> TODO/done/core-213 file, Problem section
merged flat, extruded once, "8" holes -> diff and this session's outline comparison
not released -> not pushed, lane landing
**To Add:** screenshot of an engraved "8"

## [2026-12-28T05:24:48Z] — Playwright 1.66.1 and the browser drift (testing-059)

**Post:** WarpCad's tests are on Playwright 1.66.1. 26 pictures differed. Rather than trust the old baselines, I retook them with the old browsers on the same code: only shifts of about 1 px. Two that looked like browser restyles were our own old pictures.

Built with Claude Code. #Playwright #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #Playwright #OpenSource #CAD
**Disclosure:** Built with Claude Code.
**Evidence:**
held because of early cancel in 1.65 -> TODO/done/testing-059 file, Problem and Evidence sections
40 of 40 bare page on three engines -> probe run this session
26 picture failures, nothing else -> full matrix log this session
only about 1 px old vs new; dropdown and tick box were earlier app changes -> same tests run under 1.64.1 this session
**To Add:** nothing

## [2026-12-28T15:29:18Z] — The grid that had three rows (testing-082)

**Post:** A WarpCad test sometimes saw three rows in a 3 x 2 button grid. The grid never wrapped. The panel scrolled between two of the test's six reads. An earlier fix had already stopped the scroll; the test now reads all six buttons at once. #Playwright #OpenSource

Built with Claude Code.
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [jwc.dev](https://jwc.dev)
**Hashtags:** #Playwright #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
three or four button tops on chromium-phone -> TODO/done/testing-082 file, Problem section
18 px scroll, put back two frames later -> per-frame probe in Chromium with the old focus() call, this session
13 of 200 old check, 200 of 200 new check -> runs this session, 24 workers, old focus() put back
removed by ui-234 before this task -> git log 75b699d7, and 200 of 200 on current code
**To Add:** nothing

## [2026-12-28T16:09:57Z] — Fillet and Chamfer refuse a rim op that loses a small step (core-205)

**Post:** WarpCad's Fillet and Chamfer could silently cut off a narrow lip, or fill in a small pocket, inside their radius. Now they refuse and say how far in the step is, so you can pick a smaller one. Built with Claude Code. #CAD #OpenSource


**Links:** [Repo](https://github.com/WarpCad/warpcad) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
0.5 mm lip cut off, pocket filled by a 3 mm rim -> TODO/done/core-205-rim-fills-a-small-step.md and docs/decisions/geometry-kernel.md
refused with the step depth -> src/core/kernel/fillet.spec.js and e2e/fillet-chamfer-operation.e2e.js in this commit
**To Add:** nothing

## [2026-12-28T16:15:09Z] — Strength and stress cards say when a part would break (core-200)

**Post:** WarpCad's Strength check and Stress analysis showed a margin below 1 like any other number. Now the card says the part would break at that load, and in which plastic. 1 or more still is not a pass. Built with Claude Code. #CAD #OpenSource

**Links:** [Repo](https://github.com/WarpCad/warpcad) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
a margin below 1 was listed like any other -> TODO/done/core-200 task text
line on the card and in the tools' answers -> diff of src/ai/tools/strength.js and stress.js; e2e/analysis-panel.e2e.js, 9 of 9 projects this session
unrounded judgement, never shown as 1 -> src/ai/tools/strength.spec.js and stress.spec.js in this commit
Stress analysis margin is across layers only -> layerCheck in src/core/analysis/fem/solveStatic.js
**To Add:** a screenshot of the card with the line

## [2026-12-28T16:25:00Z] — Lofts over round outlines no longer depend on facing (core-212)

**Post:** WarpCad fix, not released yet: a Loft from a circle up to an L shape held 582 or 610 mm3 depending on which way the L faced. It holds 618 both ways now. A circle has no corner to start from, so the start is now taken from the outlines above. Built with Claude Code. #CAD #OpenSource
**Links:** [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
582 or 610 before -> script figures from the Opus half, and TODO/done/core-192 drive
618 both ways -> app drive and e2e/sketch-primitive.e2e.js, this run
start taken from the rings above -> diff (src/sketch/resample.js)
not released -> not pushed, lane landing
**To Add:** picture of the circle under the L

## [2026-12-28T17:00:02Z] — An AI write says when a Loft could not follow a Twist (ai-096)

**Post:** Ask an AI to loft two slices with a big twist in WarpCad and the walls join different corners. The person drawing it was told; the AI was not. Now its tool result says so, in the same words. Built with Claude Code. #CAD #OpenSource

**Links:** [Repo](https://github.com/WarpCad/warpcad) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
the card said it and the tools did not -> TODO/done/ai-096 task text
create, copy and apply_records carry the line -> src/ai/tools/twistNotes.spec.js; driven over the live MCP bridge in a production build, this session
same sentence as the Slices card -> twistSentence in src/sketch/profile.js, used by SlicePanel.vue and batch.js
**To Add:** nothing

## [2026-12-28T17:21:10Z] — Fillet and Chamfer say a face is too narrow in plain words (core-211)

**Post:** A Fillet or Chamfer too wide for a narrow face used to answer in the geometry kernel's own words, areas and insets included. WarpCad now says the face is too narrow and, for most faces, names a radius that works. Built with Claude Code. #CAD #OpenSource

**Links:** [Repo](https://github.com/WarpCad/warpcad) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
kernel text with areas and insets shown before -> the old-code e2e run (Received text) and TODO/done/core-211-rim-too-wide-for-the-face-shows-kernel-text.md
plain sentence and a radius that works -> src/core/kernel/fillet.spec.js and e2e/fillet-chamfer-operation.e2e.js in this commit
no number on very detailed outlines or hairline faces -> widestRim in src/core/kernel/fillet.js
only words change -> old-against-new runs this session (hashes identical, nothing newly accepted or refused)
**To Add:** nothing

## [2026-12-28T17:59:47Z] — The Claude desktop extension says when a broken call may have landed (ai-097)

**Post:** WarpCad's Claude desktop extension could answer "not reachable" for a change the app had already received, so Claude might make it again. Extension 1.0.7 says it may or may not have happened, and to check first. Built with Claude Code. #CAD #OpenSource

**Links:** [Repo](https://github.com/WarpCad/warpcad) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
not reachable for a received call -> old index.js driven over stdio against a fake loopback app this session
Claude might make it again -> the task file's Problem section (a risk, not observed)
1.0.7 says it may or may not have happened -> the same drive with the new code; mcp/desktop-extension/server/forwarder.spec.js
**To Add:** nothing

## [2026-12-28T18:57:00Z] — No more list bullets beside the Analyse panel's buttons (ui-238)

**Post:** WarpCad's Analyse panel holds its buttons at the foot while the results scroll. A list bullet from behind could show beside them. The held row now reaches both sides of the panel. Built with Claude Code. #CAD #OpenSource

**Links:** [Repo](https://github.com/WarpCad/warpcad) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
a list bullet showed beside the buttons -> probe screenshots before the change, Chromium, at 320x568, 390x844, 820x1180 and 1440x900, this session
the held row now reaches both sides -> row box equals the panel's inner width, same probe after; e2e/analysis-panel.e2e.js (ui-238)
**To Add:** a before and after of the panel's foot

## [2026-12-28T18:57:00Z] — Send stays in the Assistant's sheet on a tablet in landscape (ui-240)

**Post:** On a tablet in landscape, WarpCad's Assistant could push Send off the bottom while its Connect an agent card was showing. The message box now stays at the foot of the sheet. Local and native copies only; the hosted app has no card. Built with Claude Code. #CAD

**Links:** [Repo](https://github.com/WarpCad/warpcad) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD
**Disclosure:** Built with Claude Code.
**Evidence:**
Send ran past the sheet with the card offered -> e2e red run this session: 40 px at 1024x768, 65 px at 820x700
it stays at the foot now -> measurement after the change, 481 to 1099 px wide, Chromium, Firefox and WebKit, this session
the hosted app has no card -> the task file's Problem section
**To Add:** a before and after at 1024x768

## [2026-12-28T19:00:00Z] — Strength check stops bending a lightened bar that is only pulled (core-214)

**Post:** In WarpCad, a lightened bar under a straight pull could read 48.9 MPa of bending: its ends were no longer centred. Strength check now uses the middles the solid faces had, when both ends have one, and says a straight pull bends nothing. Built with Claude Code. #CAD #OpenSource

**Links:** [Repo](https://github.com/WarpCad/warpcad) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
48.9 MPa before -> scripted drive of a HEAD production build this session
refusal after -> scripted drives in Chromium, Firefox and WebKit this session
only when both ends have one -> endPointsOf in src/core/analysis/sidePoint.js
solid faces = loaded or kept -> src/ai/tools/lighten.js saves middles for loads and keep only
**To Add:** nothing

## 2027-01-01T15:43:27-06:00 — npm install now also installs the MCP server's dependencies

**Post:** npm install now also installs the MCP server's own dependencies, so a fresh WarpCad checkout can run npm run build without an extra step. Built with Claude Code. #CAD #OpenSource
**Links:** [Repo](https://github.com/WarpCad/warpcad) | [jwc.dev](https://jwc.dev)
**Hashtags:** #CAD #OpenSource
**Disclosure:** Built with Claude Code.
**Evidence:**
npm run build failed on a missing @modelcontextprotocol/server -> pasted build error from the user, this session
root prepare script now runs the MCP install -> package.json diff in this commit
**To Add:** nothing

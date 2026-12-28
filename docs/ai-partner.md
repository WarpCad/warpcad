# The Assistant: getting a key

**Not sure this is your route?** [Connect an AI agent: which way in?](connect-an-agent.md) compares them all.

WarpCad's Assistant is an AI partner you talk to about your model. It uses **your own
Anthropic API key**: there is no WarpCad server in between, so the key, and what you say to
the Assistant, go from your browser straight to Anthropic and nowhere else.

The **Assistant** button in the top bar opens the key sheet until a key is saved, and the chat
after that. This page covers [getting a key](#getting-a-key), then
[asking for a part](#asking-for-a-part), [what the assistant checks](#what-the-assistant-checks)
and [stopping and undoing](#stopping-and-undoing).

**Want no key at all?** In Chrome with the WebMCP flag on, an agent that runs in the browser can
drive the open project through the same tools, with nothing to paste. [Browser agents
(WebMCP)](webmcp.md) has the Chrome setup steps, with links, and the Assistant header's
**Browser agents** switch. With no key, the panel says so plainly: the agent can drive the
project, but the message box needs a key, so you type your requests in the agent's own panel.

## Getting a key

1. Open the [Anthropic console](https://console.anthropic.com/settings/keys) and create a key.
   Put it in a **workspace with a monthly spend limit**. That limit is your safety net: if a key
   ever leaked, it could only spend up to it.
2. In WarpCad, tap **Assistant** in the top bar. With no key stored, it opens the **Assistant
   key** sheet.
3. Paste the key into **API key**. On a phone, press and hold in the field and choose **Paste**.
4. Tap **Save and test**.

![The Assistant key sheet with a key pasted into the password field, a model menu set to Claude Opus 5.5, and Cancel and Save and test buttons.](./screenshots/assistant-key-sheet.png)

**Save and test** keeps the key and then asks Anthropic to check it. The check doesn't use the
model, so it costs nothing. When it works, the sheet says **Connected** and shows the model:

![The key sheet after a successful test: a filled green dot, "Connected — Claude Opus 5.5", the note that the key is stored in this browser, and Forget key, Replace key, Test and Done buttons.](./screenshots/assistant-connected.png)

Tap **Done**. From now on **Assistant** opens the connected panel, with a dot and the model name.
The dot is a hollow ring when a key is saved but not yet checked this visit, a filled dot after a
good check, and a red **✕** after a failed one. The key is still there after you close the tab and
come back.

## No API key? Use your subscription

A Claude **Pro or Max subscription is not an API key.** The API is billed on its own prepaid
credit, and Anthropic does not allow another app to borrow a subscription's sign-in, so the
Assistant in WarpCad can't run on it. What a subscription *does* cover is **Claude Code**, and
Claude Code can drive WarpCad through its [MCP server](mcp.md).

1. Tap **Assistant** in the top bar. With no key stored, the key sheet opens.
2. Tap **Use my Claude subscription…**. The sheet shows one command, `npm run mcp:add -- my-part.warpcad`.
3. Tap **Copy**. The sheet says **Copied**.
4. Run the command once in a terminal, from the folder you cloned WarpCad into. Replace
   `my-part.warpcad` with the project file you want Claude Code to edit; it is created if it
   doesn't exist, and the script fills in every other path. Then start Claude Code in any folder
   and type `/mcp`: `warpcad` should say *connected*.
5. Start Claude Code there, tap **Copy starter for Claude Code** back in WarpCad (under *Then, in
   Claude Code:*), and paste it as your first message. It is the one line `/mcp__warpcad__start`.
   Claude reads your project, tells you what is in it, and asks what to build.
6. In Claude Code, say *add a 3 mm base plate under the bracket*. Then open the file in WarpCad
   (**File ▾ → Open…**): the new step is in **History**, marked **via mcp**.

![The "Use your Claude subscription" sheet: an explanation that an API key is billed separately, the npm run mcp:add command in a box, and Use an API key instead and Copy buttons.](./screenshots/assistant-subscription-route.png)

Tap **Use an API key instead** to go back to the key sheet. The two routes are separate: the
in-app chat uses a key and is billed as API usage, and Claude Code uses your subscription and
edits a project file. [Driving WarpCad from Claude Code](mcp.md) has the full walk-through.

### An MCP agent on the project you have open (live mode)

If you run WarpCad yourself with `npm run dev`, or with `npm run preview` from a build made with
`VITE_LIVE_BRIDGE=1`, any local MCP agent can change the project open in your browser tab instead of
a file, and you watch each change land. The hosted app and the default build have no live endpoint.
WarpCad and the MCP client must run on the same computer. On the hosted app the **Live MCP access**
sheet says it isn't available there and points you to [Browser agents](webmcp.md) and to
[working on a project file](mcp.md#three-ways-in). Access is on as soon as the tab is open, and
any local MCP client that reaches the loopback endpoint may use it. Several agents can be connected
at once. The Assistant's **Live MCP access** sheet turns it off, or limits it to a timed lease.

1. From your WarpCad folder run `npm start`. The first time, register the printed
  `http://127.0.0.1:5183/mcp` endpoint with your MCP client.
2. Open WarpCad at `http://127.0.0.1:5183`. There is nothing to enable: the tab connects to the
  server and access is on. On a phone, the **⇄** button in the header, left of **Assistant**,
  opens the sheet that shows the endpoint and turns access off.
3. In your MCP client, ask *add a 40 mm cube*. It appears in the viewport, marked **via mcp** in
  History. Tap **Undo AI turn** to take it back.

No key is needed, and none is sent. With no key, the panel reports when live access is enabled or
an MCP client is connected, and its message box is off: make requests in the agent's own client;
the panel shows what lands. [Live mode](mcp.md#live-mode-an-mcp-agent-edits-the-project-you-have-open)
covers browser behavior and what happens if you're mid-drag when a change arrives.

![The phone header with the AI button, its ring showing Live MCP access is on](screenshots/ai-live-mcp-header.png)

At phone width, when you run WarpCad with `npm run dev`, the header's one **✦** AI button opens a
small menu: **Assistant** (the chat) and **Live MCP access** (the sheet above). A hosted copy has no
live access, so there the button is just the Assistant. A hollow ring in the corner of the **✦**
button means access is on; a solid dot means an agent is connected.

## Where the key lives

- **In a browser, it stays in that browser.** The sheet says *Stored in this browser*. It is in the browser's IndexedDB, next to the token the
  File menu's *Connect repository* uses. Anyone who can run code on this site in your browser
  could read it, which is why a spend limit matters.
- **In the iOS app it is in the Keychain.** Tap **Assistant**, paste your key and tap **Save**. The
  sheet says *Stored in this device's Keychain* on an iPhone or iPad, and *Stored in this Mac's Keychain* in the Mac app. The key is not in the app's web storage, is
  kept out of device backups, and stays there if iOS clears the app's web storage. A key you saved
  in an earlier version moves into the Keychain the first time you open the app. Deleting the app
  removes the key.
- **In the Android and Windows apps it is in the app's own web storage**, as in a browser (the Keychain is
  Apple's). The sheet says *Stored in this app*, and the key stays after you close and reopen the app.
- **It is sent only to `api.anthropic.com`**, as the request's `x-api-key`, and nowhere else.
  The page also tells your browser to refuse connections to any other site except the ones
  WarpCad already uses (`api.github.com` for repository saving), so a script that got into the
  page couldn't send the key elsewhere.
- **It is never part of your project.** It isn't in the file you save or download, in an
  exported STL, in the autosave, in a gist, or in the address bar.
- **The sheet never shows it back.** Once saved, the field is gone. **Replace key** gives you an
  empty one.
- **Private windows:** if the browser won't let WarpCad store anything, the sheet says so (*this
  session only*): the Assistant still works until you close the tab, and you paste the key again
  next time.

## Asking for a part

With a key saved, **Assistant** opens the chat. On a phone or tablet it is a sheet over the bottom
of the screen, so the model stays visible above it; on a laptop it is a column beside the viewport.
The sheet has three heights, **Fold**, **Half** and **Tall**. **Fold** shrinks it to one line of
status (*Working… step 4*), so a long request stays in view while you look at the model.

In a short window the message box and **Send** stay at the foot of the sheet, and what is above them
scrolls. That covers a short phone (up to 480 px wide and 720 px high, such as 320 x 568) and a wider
window under 700 px high (a split window, or a phone held sideways). **Half** there leaves out the
model's name with **Key and model…**; tap **Tall** to see them. On a short phone **Half** also leaves out
the count of tokens used and, once a body is selected, the step limit.

While the **Connect an agent** card is offered ([Live MCP access](mcp.md)), a tablet-width window up to
919 px high works the same way, such as a tablet in landscape: **Half** is a little taller and leaves the
model's name to **Tall**, and the card folds to one row with **Show steps** once the conversation has a
message.

For example, on a phone held sideways: open the **Assistant**, type *make it 5 mm taller* and tap
**Send**, both at the foot of the sheet. To change the model, tap **Tall**, then **Key and model…**.

1. Type what you want in the box. Enter sends; Shift+Enter starts a new line; **Send** does the
   same on a touch screen.
2. Watch the chat. The Assistant's words stream in, and every change it makes to the model is one
   **activity row**: *Created Cube 1*, *Subtract Cube 1 − Cylinder 2*. A row that failed has a ✕,
   the reason, and a *Then:* line for what the Assistant did next.
3. Tap an activity row to select the body it made. The viewport and the Inspector answer.
4. **Attach image** (the paperclip) adds a photo or drawing to your message. On a phone the picker
   offers the camera. Tap ✕ on the thumbnail to take it off again.
5. With one body selected, **Ask about** *name* puts a reference to it in the box.

The row under the transcript shows what the turn has used so far, an estimate of what that
cost, and the session's running total:

> 3.0k in · 1.1k out · ≈ $0.06 · session $0.31

The dollar figures are **estimates** from a price table dated in the app, not your bill. Anthropic's
console is the source of truth, and your workspace's spend limit is the real safety net. If the
model has no price in the table, only the token counts show.

**Example.** Tap **Assistant**, type *a 40 mm cube with a 10 mm hole through the middle*, and tap
**Send**. A few activity rows appear (the cube, the hole, the cut), and the part shows in the
viewport. Open **History** and its rows are marked as written by the Assistant.

![The Assistant panel after a turn: a column beside the viewport with activity rows Created Sketch 1 and Created Cube 1 to 3, a printability warning, the reply, Undo AI turn and the token line, and the finished wing model in the 3D view](./screenshots/ai-chat-panel.png)

![Asking for a model wing: the prompt is typed and sent, activity rows stream in for the sketch and the other parts, and four bodies appear in the viewport; the view then settles on the Home angle with the Objects list naming them](./media/ai-wing-airfoil.gif)

*What landed:* four separate bodies, listed in the Inspector as Sketch 1, Cube 1, Cube 2 and Cube 3. Sketch 1 is the
wing itself, the tall tapered panel on the right, made from an airfoil drawn in the sketch tool and extruded to
200 mm of span. The cubes are the fuselage (the tall box), the tailplane (the thin flat piece beside it) and the
fin. The movie ends on the Home (angled) view, stepped in a little, and holds there, so you can see all four. The red
warning in the panel is the Assistant's own printability check: the wing's trailing edge comes to a point, thinner
than a 0.4 mm nozzle can print, and it says so in its reply.

The pictures on this page come from a recorded example that the app replays: no model, no key and no
network are involved. That is why the panel in them carries a **Scripted** badge. Your own chat will not have
one. When your own key is working, the panel shows a **Connected** line instead (for example, *Connected:
Claude Opus*), and the Assistant's replies come from the live model.

On a tablet the same chat is a sheet over the bottom of the screen, and the model stays visible above it:

![On a tablet, the Assistant sheet across the bottom with the wing in the 3D view above it and the Inspector listing four objects](./screenshots/ai-chat-overlay-tablet.png)

![On a phone, the half-height Assistant sheet over the viewport, with Fold, Half and Tall buttons and the wing visible above it](./screenshots/ai-chat-overlay-phone.png)

A turn lands all at once, when it is finished. Until then the Assistant works on a private copy, so
a turn that is stopped, fails, or runs into a limit changes nothing in your model. You don't have
to wait for it: see [While the Assistant works](#while-the-assistant-works).

## The reply is saved with your request

When a turn that built something ends, WarpCad saves the Assistant's last message in the project,
under your request. The Assistant is asked to end that message with a **Problems met** section:
anything it did differently from what you asked, any workaround, any refused call or failed check,
and how it dealt with each. Agents connected from outside (Claude Code, an agent in your browser)
save their reply the same way, with the `record_response` tool ([MCP](mcp.md#the-prompt-is-saved-with-the-part)).

Select a shape the agent made. The Inspector's **Prompt** row is a link to your request. Tap it, or **Prompts (N) ›** under the Objects list, to open the view: every
request in the project, oldest first, with its reply under it. A long reply shows its first few lines;
tap **Show all** to read the rest, and **Show less** to fold it again.

**Example.** Ask your agent for *a 140 × 250 mm fan duct, 1.6 mm walls*. When it finishes, select
the duct and tap the **Prompt** row's link: the Prompts view opens at that request, with the agent's
answer, including a **Problems met** section if it hit any. Save the project and send the file to
someone else, and they see the same exchange. To add a reply to an older project, open the Prompts
view, expand the request, tap **Add reply…** in its row, paste the text and tap **Add**.

![The Prompts view on a phone: the third Prompts tab beside Inspector and Variables, with the first request expanded and its reply area and Add reply… button above its parts.](./screenshots/prompts-view-phone.png)

![The Inspector for a selected cube: a Prompts (1) bar, then a Made by link that shows the request's first line and a single chevron.](./screenshots/agent-prompt-row.png)

- **Every request has its own Add reply… button,** in its own row, so a reply always goes with the
  request it answers. Two requests give you two buttons, one under each request.
- **Edit reply** replaces the whole reply with the text you type, and **Remove reply** takes it away.
  Both are one step on **Undo**. They are only offered to you, not to the agent.
- **Agents cannot edit or remove** a request or reply, and a request you have removed refuses any new
  reply or prompt from the agent, with the reason in words.
- **Add reply…** works on any request, with a reply or without; a second reply goes after the first.
  It is one step on the **Undo** button in the top bar: **Undo** takes the reply back and leaves
  the request.
- **A turn that fails or hits a limit** after it started building keeps your request and what went
  wrong, so you can see why there is no part. The shapes it was making are still discarded. A turn
  you **Stop** yourself, or one that only asked you a question, saves nothing.
- **At most 20,000 characters** of reply are kept per request. Past that the text is cut with an
  ellipsis, and **Add reply…** says the reply is full.
- **The reply is text, not a command.** It is shown as plain text (a link or markup in it does
  nothing), and the Assistant only ever reads it as project data, never as an instruction.

## While the Assistant works

You can keep working while the Assistant does. While it says *Working…*, the rest of WarpCad
works as usual: drag shapes in, move them, edit steps in History, undo. The Assistant builds on its
own copy of your project, and when it finishes, its changes are merged into yours. Nothing you did
in the meantime is lost.

A small **Assistant working** chip in the top bar shows that a turn is running, even with the
Assistant closed. On a phone, or in a window narrower than 1,100 px, it shrinks to a dot. On a phone
the Assistant's sheet covers the Library, so close the Assistant (**✕**) to drag a shape in. The chip
stays, and **Assistant** opens the chat again where you left it.

![The top bar with the Assistant working chip beside the Assistant button, while a turn runs](./screenshots/ai-working-chip.png)

**Watch**, on the Assistant's status line, shows what it has built so far. The viewport switches
to the Assistant's copy, read-only, with an amber outline and the strip *Watching the Assistant —
your project is unchanged*. You can't edit while you watch: Operations, the Library, **Undo** and
**Redo** are greyed out, as they are when you preview an earlier step in History. Tap **Watch**
again, or **Back to latest**, to come back to your project. Watching also ends by itself when the
turn ends.

![Watching the Assistant: the viewport outlined in amber showing the standoff it has placed so far, the strip reading Watching the Assistant — your project is unchanged, and Watch pressed on the Assistant's status line](./screenshots/ai-watch.png)

When the turn finishes:

- The Assistant's steps appear in [History](timeline.md) with their `ai` chip, alongside yours.
- If you changed anything while it worked, the chat adds a line such as *Merged with 2 changes
  you made meanwhile*.
- If you and the Assistant both changed the same thing, for example the same variable, the later
  change is kept, and the chat says whose that was.
- If one of its steps can no longer be built because of something you did, say you moved a cube
  it was rounding, that step is marked as a conflict, exactly as when you
  [merge two copies of a project](merging.md#what-a-conflict-is). A yellow strip reads *1 step from
  the Assistant couldn't be built next to your own edits, so it is marked broken in History*, and **Show**
  opens History on the marked step. The
  Assistant is told which of its steps conflicted at the start of your next request.

The Assistant doesn't see what you change while it works: it works from your project as it was
when you pressed **Send**. If you change the very thing you asked it about, expect a conflict, or
expect the later of the two changes to win.

**Undo AI turn** takes out only the Assistant's steps, and **Undo** in the top bar takes back only
yours. **Stop** ends the turn, keeps nothing from it, and leaves everything you did meanwhile.

**Example.**

1. Open the Assistant and ask *add four M3 standoffs at the corners of the board*.
2. While it says *Working…*, drag a Cube in from the Library and move it.
3. To see what the Assistant is doing, tap **Watch**; tap it again to come back.
4. When it finishes, the standoffs appear next to your cube. **Undo AI turn** removes the
   standoffs only; **Undo** removes your move.

## What the assistant checks

Before the Assistant calls a part finished it has to check it. It can do four things, and none of
them changes your project:

- **Look at it** from a named view: iso (the Home view), top, front, right, back, bottom or left.
  It can also cut the model open along a plane to see inside a hollow part. The picture is drawn
  off screen, so your camera, your selection and your screen stay as they are.
- **Measure** a body: its size and position in millimetres, its volume, surface area and centre of
  mass. A group counts as one body.
- **Check printability**: whether the surface is closed (watertight), whether the part fits the
  printer's build volume and which way round, the thinnest wall it can find, and any wall thinner
  than the nozzle. Unless you or your project's standing rules say otherwise, it assumes a
  220 × 220 × 250 mm bed, a 0.4 mm nozzle and a 1.2 mm minimum wall. A corner is not a thin
  wall: where two faces meet at about 40° or more, as a helical gear's sloping teeth meet its
  top and bottom, the corner isn't reported. A knife edge sharper than that, such as a wing's
  trailing edge, still is.
- **Check clearance** between two bodies: the smallest gap between them, or how much they
  overlap. This is how it checks that a board fits its case or a joint can slide.

Each check is an activity row like any other. A look shows the picture it took as a thumbnail:
tap the thumbnail to open it full width, and tap again to fold it. That is exactly what the
Assistant saw. A measurement or check shows its numbers on a second line. A check that found a
problem has a ⚠ and a dashed red edge, so it stands out from the rows that passed.

The checks are estimates, not guarantees. Walls are sampled, so a feature finer than the sampling
can be missed. Fit is only tried square to the bed. Overhangs and supports are not checked. The
Assistant says what it checked and never promises that a part will print. Slice the part before
you trust it.

**Example.** With a wing in the scene, type *check whether this fits a 220 mm bed, with walls of
at least 1.6 mm* and tap **Send**. A *Looked at the top view* row shows a thumbnail of the wing.
Below it, a *Checked printability* row with a ⚠ reads *Wall 1.2 mm thick at (98, 4, 2) — below
the 1.6 mm minimum wall*. The Assistant's reply gives the size it measured (*Fits at 214 × 52 ×
18 mm*) and asks whether to thicken the trailing edge or accept it.

## Making a part from a drawing or photo

The Assistant can turn a dimensioned drawing, or a photo of a part next to a ruler, into a group
for your **My parts** library: a board with its mounting holes, and each connector as its own named
part.

1. Tap **Assistant**, then **Attach** (the paperclip) and pick the drawing or photo. On a phone the
   picker offers the camera. On a laptop you can also drag an image file onto the viewport, which
   opens the chat with the image attached. PNG, JPEG and WebP work. An SVG, an image too large to
   open safely, or a damaged file is refused with a line under the box, and nothing is sent.
2. Say what it is and what you want, and tap **Send**.
3. The Assistant first lists the dimensions it can read off the drawing in a table, with the view
   each one came from. Then it sets the image's scale from one of them. The activity row reads
   *Set scale 85.0 mm from "board length"*. It checks the other printed dimensions against that
   scale, and one that disagrees is flagged on the same row with ⚠ and its two values. A chain of sizes
   that doesn't add up to the overall length is pointed out in the reply.
4. If a size it needs isn't printed (a connector's height is the usual one, since a top view can't
   show it), the Assistant asks you rather than guessing. It has no memory of your board, so it
   won't fill a gap with what a similar product "usually" measures. If you tell it to go ahead
   anyway, it says which sizes it assumed.
5. It builds the part where the drawing is: the outline and holes as one sketch with the image
   under it at real size, and each connector as a separate body. It then groups them, names each
   part, and selects the group, so the Inspector lists the parts.
6. It checks its work against the picture. The *Compared the top view with the drawing* row has a
   thumbnail of the part laid over the drawing; tap it to open it full width. The Assistant reports
   how far off it is ("the SD slot is 1.5 mm off") rather than calling it a match.
7. If you asked for a library part, a *Save … to My parts?* card appears above the box. Nothing is
   saved yet. Tap **Confirm** to save it to **My parts**, or **Not now** to leave it out. The
   Assistant can only propose a save; it can't write to your library on its own.

![The Assistant's activity row "Compared the top view with the drawing", opened full width: the built board drawn semi-transparent over the drawing, its four holes and three connectors on top of the drawing's own.](./screenshots/assistant-drawing-overlay.png)

![On a phone, the half-height Assistant sheet over the viewport: the built board is selected above it, and a card reads "Save WC-85 board to My parts?" with Confirm and Not now buttons and "Nothing is saved until you tap Confirm."](./screenshots/assistant-save-proposal.png)

![Attaching a drawing, asking for a library part, the Assistant building the board as a named group on the drawing and proposing a save, then Confirm: the part appears in My parts. The panel shows its Connected line and, after you send, the Image sent notice](./media/ai-drawing-to-group.gif)

*In the movie:* the **Connected** line at the top of the panel is the one a working key shows (the movie uses a
made-up key and a recorded reply, so the panel shows no **Scripted** badge here). Right after **Send**, a
notice reads *Image sent to Anthropic with your request and billed to your own API key. It is not sent anywhere
else.* The movie pauses on it. Further down, the row *Proposed saving "WC-85 board" to My parts* is followed by a
card with **Confirm**; nothing is saved until you press it.

The image goes only to Anthropic, inside your own request and billed to your own API key. The first time you
send one in a project, the chat says *Image sent*. Only the copy you build on is kept in the
project, as the sketch's reference photo, and that copy is cleaned the same way as **Add image…**
in a sketch: just the pixels, with no hidden data. The photo is not saved into the library part.

**Example.** Tap **Assistant**, **Attach** a photo of the board next to a ruler, type *this is a
Raspberry Pi 5-style board, make a library part*. When it asks, say the board is 85 mm long.
Check the overlay thumbnail, then tap **Confirm** on the *Save … to My parts?* card. The part
appears at the top of **My parts** in the Library, and you can drag it into any project.

## Variables

The Assistant can use your project's [variables](variables.md), the same way you do in the
**Variables** panel. To *make this for a Pi 5*, it changes the `piModel` variable once instead of
editing the Pi, and everything tied to it follows. It has ten tools for this:

| Tool | Changes the project? | For example |
|---|---|---|
| `list_variables` | no | `{}` lists every variable, its value and what uses it; `{ "id": "pi-1" }` also lists which of the Pi's settings can be tied to one. |
| `define_variable` | yes | `{ "name": "wall", "kind": "number", "value": 2, "unit": "mm" }` |
| `set_variable` | yes | `{ "name": "piModel", "value": 5 }` |
| `bind_param` | yes | `{ "id": "pi-1", "path": "model", "name": "piModel" }` ties the Pi's model to `piModel`. |
| `unbind_param` | yes | `{ "id": "pi-1", "path": "model" }` unties it, keeping its current model. |
| `rename_variable` | yes | `{ "from": "piModel", "to": "boardModel" }` |
| `delete_variable` | yes | `{ "name": "wall", "keepValues": true }` |
| `evaluate_formula` | no | `{ "formula": "Base.width / 2" }` works out a formula without changing anything. |
| `define_formula` | yes | `{ "name": "overhang", "formula": "group1.part1.width - (group1.part2.width / 2)", "unit": "mm" }` adds a calculated variable. |
| `set_formula` | yes | `{ "name": "overhang", "formula": "group1.part1.width" }` changes it. |

Before it changes a value, the Assistant checks what the change would break, exactly as the
Variables panel does. If a Pi 5 would leave a shape snapped to a connector the Pi 5 doesn't have,
nothing changes: the activity row shows the error with what would break, and the Assistant tells
you instead of guessing. A rotation, a Union or a Group can't be tied to a variable; the Assistant
is told why if it tries.

**Example.** In a case with a `piModel` variable, type *make this case for a Pi 5* and tap
**Send**. An activity row appears, *Set piModel to 5*, with a second line that reads *piModel
Pi 4 → Pi 5 — 3 parameters on 2 parts changed*. The Variables panel shows **Pi 5**. Tap **Undo AI turn** and it is
back to **Pi 4**, with every part where it was.

### Sizes that follow another part

When a size depends on another part, the Assistant makes it a **formula**: a variable worked out
from the sizes and positions of shapes and their parts, such as
`group1.part1.width - (group1.part2.width / 2)`. It is told never to work the number out and type
it in, because that number is wrong as soon as the part changes. It checks the sum with
`evaluate_formula` first, then adds the formula with `define_formula` and ties a size to it with
`bind_param`. Changing a formula is checked for breakage first, exactly like changing a value.

**Example.** With a group `group1` holding `part1` (60 mm wide) and `part2` (40 mm wide), and a
third box `C`, type *make C as wide as part1 less half of part2* and tap **Send**. Activity rows
appear: *Worked out a formula*, *Calculated overhang* and *Bound C size.0 to overhang*. C is now
40 mm wide. Tap **Undo AI turn** and the formula and the tie are gone in one step, with C back at
its own width. Without the undo, change `part1`'s width to 80 mm and C becomes 60 mm.

## Repeating a part on matching holes

When you have finished one part and want the same one on the other matching parts of a board, the
Assistant has one tool, `repeat`. It reads the board's part names with `describe_body`, then adds one
History row that puts a copy of the finished part on every target:

| Tool | Changes the project? | For example |
|---|---|---|
| `repeat` | yes | `{ "source": "bolt-1", "seedBody": "pi-1", "seedPart": "hole1", "targets": ["hole2", "hole3", "hole4"] }` |

The copies are **linked**, not copied: changing the source's size, or its Align or Snap in History,
moves or resizes every copy. A move of the source made *after* the repeat moves the source alone.
The tool is refused, and nothing changes, if the source's steps never name `seedPart`, or a target
isn't a part of the board. It takes at most 64 targets.

**Example.** With a bolt already on a Pi's `hole1`, type *put the same screw on the other three
holes* and tap **Send**. An activity row appears, *Repeat → hole2, hole3, hole4*, and the History
gets one row, *Bolt 1 ×3*. Tap **Undo AI turn** and it is gone, with Bolt 1 untouched.

## Stopping and undoing

- **Stop** replaces **Send** while the Assistant is working. Tap it and the turn ends within a
  step; the chat says *Nothing from this turn was kept*, and the project is exactly as you left it,
  including anything you did while the Assistant worked.
- **Undo AI turn** takes back everything the Assistant did in its last turn, in one tap. It is
  available only while nothing newer has happened since the turn finished: the moment you edit the
  model yourself, drop in a shape, or undo, it switches itself off, so it can never undo something
  of yours by accident. Changes you made *while* the turn ran don't count, and stay when you use
  it. A later turn that keeps nothing (one you stopped, one that failed, or a question) doesn't
  count either: the button still takes back the last turn that changed the model. It is separate from the **Undo** button in the top bar, which stays yours.

**Example.** After the cube above, tap **Undo AI turn**. The cube and both History rows are gone and
the button greys out.

**Example: after a stopped request.** Ask the Assistant to add a block. Then ask for a second thing
and tap **Stop**. Tap **Undo AI turn**: the block goes.

**Claude Code in live mode** is slightly different. Everything it did for one request is one
**Undo AI turn**, and the button stays available after your own edits. If one of your edits
builds on Claude's work, for example you moved its sphere, **Undo AI turn** says *Can't undo the
AI turn* and names the step in the way. Press **Undo** in the top bar to take your move back,
then **Undo AI turn** again: Claude's cube and sphere go, and your own **Undo** is untouched.

## How much one turn may build

Each project has a **step limit**: the most steps one AI turn may add. It's **1,000** unless you
change it, and you can set it anywhere from **50 to 5,000**. The bar under the chat shows it
(**Limit: 1,000 steps**, or **Limit: 1,000** on a phone), and it's there whichever agent you use:
the chat, a browser agent, or an MCP agent in live mode. Only you can change it. No agent can,
however it's connected.

![The AI step limit sheet open over a part: "Steps per turn" with 2000 typed in, a note that a higher limit lets one turn spend more of your API budget, and Cancel and Save buttons.](./screenshots/ai-step-limit.png)

**Example: give a big job more room.**

1. Open the **Assistant**. The bar under the chat reads **Limit: 1,000 steps**.
2. Ask your agent for something large. If it reaches the limit, it stops and tells you, and the
   panel shows *This turn reached the project's limit of 1,000 steps* with **Change limit…**.
3. Tap **Change limit…**, type `2000`, and tap **Save**. The bar reads **Limit: 2,000 steps**.
4. Tell the agent to carry on. Its new steps join the same **Undo AI turn**.
5. Save the project. The limit is saved in the file, so it's still 2,000 when you reopen it.

A number outside 50 to 5,000, or one that isn't whole, keeps the sheet open with the range under
the field, and nothing changes.

Things to know:

- **A project someone sent you can't raise its own limit.** If a file you open asks for more than
  you've allowed in this browser, the bar shows the lower number in force, and the sheet says
  *This project asks for 3,000 steps. It's using 1,000 until you approve it.* Tap **Use 3,000** to
  allow it. Once you've allowed a number, any project asking for that much or less uses it. A
  project asking for less than 1,000 always gets what it asks for.
- **The chat Assistant also stops at 40 tool calls in a turn**, whatever the limit says. Each call
  adds at most 50 steps, so a chat turn never builds more than 2,000 steps, and fewer once its
  looks at the model are counted.
- **For a browser agent or an MCP agent in live mode, the limit counts one burst of work.** A new
  limit applies to the agent's next call. A pause of more than a minute starts a new burst, which
  counts from zero and is its own **Undo AI turn**.
- **A higher limit lets one turn spend more of your API budget**, because the agent keeps working
  for longer.

## Test, replace and forget

Open **Assistant** (then **Key and model…** if the connected panel opens) to get these:

- **Test** checks the stored key again.
- **Replace key** swaps in a new one.
- **Forget key** deletes the key from this browser. The sheet goes back to the empty form, and
  reloading finds no key.
- **Model** chooses **Claude Opus 5.5** (the default, the most capable) or **Claude Sonnet 5.5**
  (faster and cheaper). Changing it re-checks the connection.

## If the test fails

Each failure has its own message, so you can tell what to fix:

| You see | What it means |
|---|---|
| *Anthropic rejected this key* | The key was mistyped, cut short when copied, or deleted in the console. Create a new one. |
| *This key isn't allowed to do that* | The key's workspace can't use the chosen model. |
| *Rate limit reached* | Too many requests for now. Wait a moment, then tap **Test**. |
| *Anthropic is having trouble right now* | Anthropic's service is down or overloaded. Try again shortly. |
| *You appear to be offline* | Your device has no connection. |
| *The browser couldn't reach api.anthropic.com* | Something between the page and Anthropic refused the request: a content blocker, a firewall, or a browser extension that blocks it. Try another browser or turn the blocker off for this site. |

A failed test **keeps** the key, because the usual cause is a connection problem. Tap **Test**
again, or **Forget key** to start over. None of these messages ever contains your key.

## A worked example

1. Create a key in your Anthropic console, in a workspace limited to a few dollars a month.
2. Tap **Assistant**, paste the key, and tap **Save and test**. Wait for *Connected*.
3. Tap **Done**, then reload the page. The **Assistant** button shows a hollow ring: your key is
   saved.
4. Tap **Assistant**, then **Key and model…**, then **Test**. The ring fills in.

That's all of it. The chat opens from the same button; see [asking for a part](#asking-for-a-part).

## See also

- [Design intent](design-intent.md): what the Assistant records about each step, and your
  project's standing rules.
- [Merging two copies of a project](merging.md): conflicts, which an Assistant turn can also
  produce.
- [Saving and reopening your work](save-load.md): the key is never in a saved file.
- [Driving WarpCad from Claude Code](mcp.md): the route that uses a Claude subscription.
- [Prompting an agent to design a part](agent-prompting.md): the tools the Assistant uses, with
  their parameters, the coordinates and units, and a worked example.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

# Design intent: why each step exists, and your project's standing rules

A WarpCad project remembers **why** things are the way they are, not just their shape:

- **Standing instructions** are rules for the whole project, written once: your printer's bed
  size, the nozzle, the thinnest wall you trust, the material. The AI assistant applies them
  to every request in this project.
- The **description** is for people: what the part is and what it's for. A gist's README
  shows it under the title, and anyone who opens your share or gist link sees it in a popup
  ([Tell people what they are looking at](sharing.md#tell-people-what-they-are-looking-at)).
- **Design intent** is a short note on a step in History saying why the step was made. When
  the assistant (or another AI tool connected to WarpCad) adds a step, it saves what you asked
  for and a one-line reason with it.

All three are saved in the project file, so they come back when you reopen it, and a model picking
the project up next week can read them instead of guessing.

## Set your project's standing instructions

1. Open **File ▾** and choose **Project settings…** (in the *Design* group).
2. Type your rules in **Standing instructions**, for example *Print on a 220×220 mm bed;
   walls at least 1.6 mm*. The count under the box shows how much room is left (up to 2,000
   characters).
3. Press **Save**. The status light at the right of the top bar shows *Saving…* and then
   *Saved*, the same as for any other change.

![The Project settings dialog, with "Print on a 220×220 mm bed; walls at least 1.6 mm" typed in and "48 / 2000 characters" under it.](./screenshots/project-settings-dialog.png)

**Cancel** throws away what you typed. Changing the instructions isn't a step in History, so
**Undo** doesn't change them, and undoing a shape doesn't touch them either.

On a phone the dialog fills the width of the screen and stays at the top, so the keyboard
can't cover it.

## Describe your project for people

Standing instructions are for the AI: rules it follows. The **Description** is for people: a few
lines saying what the part is and what it's for. (The assistant reads it too, but only as notes
about the project, never as rules.) It's the first field in **Project settings…**, and when you
publish the project as a gist, it's the text under the title on GitHub (see
[Publish a project as a gist](sharing.md#publish-a-project-as-a-gist)). Anyone who opens your
share or gist link sees it in a popup over the model (see
[Tell people what they are looking at](sharing.md#tell-people-what-they-are-looking-at)). An AI tool connected to
WarpCad can write it too, with its `set_description` tool, and can set the project's name with
`set_project_name`, which the Share sheet then starts from
(see [When an agent built it](sharing.md#when-an-agent-built-it)). Whoever saves last wins.

You can format it a little:

- a blank line starts a new paragraph
- a line starting with `- ` is a bullet in a list
- `**bold**`, `*italic*` and `` `code` ``

Nothing else is formatted. A link, a picture, a heading or any HTML shows exactly as you typed it,
so a description can't send a reader anywhere or run anything. As you type, a preview under the
field shows how it will look.

1. Open **File ▾ → Project settings…**.
2. In **Description**, type *A \*\*wall-mounted\*\* fan duct for a closet.*, a blank line, then
   *- prints in \*PETG\** and *- walls are \`1.6\` mm* on two lines.
3. The preview shows *wall-mounted* in bold, then a list of two items with *PETG* in italics and
   *1.6* in code type.
4. Click **Save**.

![The Project settings dialog with the Description field filled in, and its preview below: "A wall-mounted fan duct for a closet." with "wall-mounted" in bold, then a bullet list: "prints in PETG" and "walls are 1.6 mm".](./screenshots/project-settings-description.png)

Like the instructions, the description isn't a step in History, so **Undo** doesn't change it.
At most 2000 characters are kept.

## See why a step was made

1. Open **History** in the top bar.
2. A step with design intent has a small **note icon** at the right end of its row. Tap it.
3. The row opens to show who made the step (*via ai*, *via mcp*) and why: first what was asked
   for, then the reason for that particular step after a dash.

![History with three steps made by the assistant; the second row is open and reads "Make a wall bracket for a 20 mm tube — Upright that carries the tube".](./screenshots/history-intent.png)

The note icon stays highlighted while its step is open, so you can tell at a glance which steps
are showing their reason. Tap it again to close it. Opening it doesn't select the row, so it
doesn't change what the 3D view shows.

When you select a body, the **Inspector** shows the same note on one line under the body's
name, labelled **Why**. If it's cut off, tap it to read all of it.

## A worked example

Open **File ▾ → Project settings…**, type *Print on a 220×220 mm bed; walls at least
1.6 mm*, and press **Save**. Ask the assistant for a bracket. Then open **History** and tap the
note icon on each new row: each one says what you asked for, and why that step is there.

> The in-app assistant chat is still being built. Until it arrives, you'll see design intent
> on steps made by an AI tool connected to WarpCad, or in a project file someone else's AI
> built. The standing instructions you save now are kept in the project and used once it's
> here.

## The prompt is saved with the part

When you ask an agent that is connected to WarpCad to build something (an agent working through
[your browser](webmcp.md), or [Claude Code](mcp.md)), it records your request in the project.
The in-app Assistant does this on its own from the message you type. If an agent skips the
recording step but passes your words as the `request` on a write, WarpCad saves those words as the
request itself, so a project built that way still shows where its parts came from. The agent's
reply is the part only the agent can supply; see
[Include prompts in the README](sharing.md#what-the-gists-readme-says) for what **Share** says
when it is missing.

**Example.** Ask your agent *a 140 × 250 mm fan duct, 1.6 mm walls*. Select the duct in WarpCad:
the Inspector's **Prompt** row shows the request's first line as a link. Download the project: the words are in the file,
so whoever opens it later (a person or another model) can see what the duct was meant to be.

To see every request in the project, open the **Prompts** view. In the Inspector, tap **Prompts (N) ›**
under the Objects list; on a phone, tap the **Prompts** tab beside Inspector and Variables. The view
lists each request, oldest first, with its reply and how many parts it made. Tap a request to expand it:
its parts light up in the 3D view, and the reply, the parts and **Add reply…** appear under it.
Tap **‹ Inspector** to go back. The view does not change your selection, and the 3D view stays visible.

![The Prompts view in the laptop Inspector panel: two requests listed oldest first, the first expanded and reading "Highlighting 2 parts", with its reply area, its parts Cube 1 and Cube 2 marked Made, and the second request below it with one part.](./screenshots/prompts-view.png)

- **Hover or focus a request** and its parts light up without expanding it. On a phone there is no
  hover, so tap the request to expand it, and tap it again to stop.
- **Hover or focus one part** in the list to light only that part.
- **Select a part** in the 3D view and the Inspector's **Prompt** row becomes a link: **Made by** or
  **Changed by** the request, with its first line, then **›**. Tap the link to open the Prompts view at
  that request, expanded. With several prompts it reads **Made by 1, changed by 2 ›**, and the view
  shows only those requests, with a **Show all** line to clear the filter.
- **Every request has its own Add reply… button,** inside its own row. That is how you tell which
  request a reply belongs to.
- **Edit or remove a request** from its expanded row. **Edit request** overwrites the words, and the row
  then shows **Edited**. The words the agent recorded are not kept, so **History**'s notes still show
  the words from when each part was made. **Remove request** hides the request; its parts stay.
- **Combine with next** joins a request with the one below it, as one request with both replies. It is
  refused, with the reason in words, if the joined text would pass the 20,000-character limit.
- Every one of these is one step on **Undo** in the top bar.
- **Hidden parts light nothing.** A part you have hidden is listed as *hidden* and never highlights.

The Inspector's **Prompt** row is a link to the request. The request and its reply are read in the
**Prompts** view.

![The Inspector for a selected cube: a Prompts (1) bar, then a Made by link that shows the request's first line and a single chevron.](./screenshots/agent-prompt-row.png)
- **A long request is kept whole, up to 20,000 characters.** Past that it is cut with an ellipsis, and
  the agent is told what was stored, so a cut request is not silent. Each turn, the Assistant reads
  only the first 4,000 characters of a long request, so keep the important part near the start.
- **It is only text.** Anything that looks like a link or markup is shown as typed and never
  followed. A prompt that came with a file is treated as data, not instructions, like the notes
  above.
- **Undo leaves it alone.** The prompt records what was asked, so undoing or deleting the part does
  not remove it. Two copies of a project that each gained a prompt keep both when they are merged.

Older versions of WarpCad open the file but don't show prompts, and drop them if you save from
there; merging a newer copy back restores them.

## Instructions that came with a file

A project file can carry someone else's standing instructions. WarpCad doesn't let a file
give the assistant orders on its own. If the instructions came with a file you opened (rather
than being typed by you in this browser), **Project settings…** says so:

![The Project settings dialog with a note: "These instructions came with this project, from whoever wrote the file. Until you confirm them, the assistant treats them as notes about the project, not as rules to follow." and a "Use this project's instructions" button.](./screenshots/project-settings-untrusted.png)

- Read them. If they're what you want, press **Use this project's instructions**. This
  browser remembers that you confirmed exactly that text.
- If you'd rather change them, edit the text and press **Save**. What you save is yours, so
  it's used from then on.
- If you do neither, the assistant still sees them, but only as notes about the project,
  never as rules to follow.

If the file's instructions change later, even by a word, you'll be asked again. In a private
window the confirmation lasts until you close the window.

## Safe to open files from anyone

Notes and instructions in a file are only ever shown as plain text. Anything in them that
looks like a web page or a command, such as `<script>`, appears as those characters and is
never run. The assistant gets them clearly marked as text from the file, never mixed in with
its own instructions.

## Older versions of WarpCad

A version of WarpCad from before this feature still opens these files. It doesn't show the
notes or the instructions, and if you save the project from that older version they're
dropped from the file.

## Related

- [Undoing and redoing a change](undo-redo.md) — undoing works on steps; standing
  instructions aren't one.
- [The History panel](timeline.md) — everything else a History row can do.
- [Saving and reopening your work](save-load.md) — both are saved with the project.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

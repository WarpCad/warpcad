# WarpCad with Claude Code, step by step

Ask Claude Code for a part in plain words and see it in WarpCad. This page is one path from an
empty folder to a finished part. It works with a Claude Pro or Max subscription; no API key is
needed. [MCP](mcp.md) is the full reference, and [Connect an AI agent](connect-an-agent.md)
compares the other routes.

There are two ways to work. Pick one:

- **A project file** (steps 1 to 5). Claude edits a saved `.warpcad` file, and you open or merge
  it in WarpCad. It works with [app.warpcad.com](https://app.warpcad.com).
- **[Live mode](#live-mode-watch-each-change-land)**. Claude edits the project open in your own
  copy of WarpCad, and each change appears as it lands.

## What you need

- [Claude Code](https://claude.com/claude-code), installed and signed in.
- Node.js 24 or newer (`node -v` prints the version).
- A copy of WarpCad's source code on your computer (see
  [Run it yourself](../README.md#run-it-yourself) for how to clone it).

## 1. Install, once

In the WarpCad folder you cloned:

```sh
npm install
npm run mcp:install
```

## 2. Give Claude Code a project file

In the same folder:

```sh
npm run mcp:add -- box.warpcad
```

This creates `box.warpcad` if it doesn't exist, registers the server for every folder, and prints
the two full paths it used. To work on a part you already have, save it from WarpCad with
**File ▾ → Save** (or **Download copy**) and give that file's path instead.

Start Claude Code in any folder and type `/mcp`. `warpcad` should say *connected*.

## 3. Ask for a part

Say:

> make a 60 × 40 × 20 mm box with 2 mm walls and a lid

Claude reads WarpCad's modelling guide, builds the part, checks it and reports the sizes. The tool
calls are listed in the transcript. These are the calls that build this box. Claude's own calls
and order may differ:

| Call | What it does here |
|---|---|
| `record_prompt` | Saves your words in the file. |
| `apply_records` | Places a 60 × 40 × 20 mm block and a 56 × 36 × 16 mm block 2 mm up inside it, then subtracts the second from the first. |
| `operate` with `modify.splitWithJoint` | Splits the closed box 14 mm up into **Base** and **Lid**, joined by a tongue with 0.2 mm clearance. |
| `measure`, `check_printability` | Reads back the size and checks that it can be printed. |
| `record_response` | Saves Claude's reply beside your request. |

A split can be refused, for example when the height leaves no room for the tongue. The message
says why and nothing is written, so Claude tries another height or asks you.

To see inside, follow with *make the lid 35 % opaque*. Claude calls `set_color`.

## 4. See it in WarpCad

Choose **File ▾ → Open…** and pick `box.warpcad`. The box is 60 × 40 × 20 mm, and each **History**
row is marked **via mcp**.

![WarpCad showing a 60 × 40 × 20 mm box with a see-through lid over a hollow base, and History rows marked "via mcp".](./screenshots/claude-code-box.png)

## 5. Keep working

Leave the file open and ask for the next change.

- **Chrome or Edge on a computer:** switch back to WarpCad. The new steps are merged in, and a
  note says **Merged 1 step from Claude Code** (with the number of steps), with **Undo merge**.
- **Safari, Firefox, phones and tablets:** choose **File ▾ → Merge file…** and pick the file again.

[Working on a project you have open](mcp.md#working-on-a-project-you-have-open) covers conflicts
and saving.

## Slash commands and skills

| Type in Claude Code | What it does |
|---|---|
| `/mcp__warpcad__start` | Says what is in the project and asks what to build. Changes nothing. |
| `/mcp__warpcad__build <request>` | Builds what you describe and checks it. |
| `/mcp__warpcad__check-print [body]` | Print-checks every body, or the one you name. Changes nothing. |

The project-file server also offers two [skills](mcp.md#skills-written-workflows-claude-loads-when-a-job-needs-them):
`create-enclosure` (a case around a board or part) and `add-clearances` (a fit gap between parts).
Claude loads one when your request matches, for example *make an enclosure around the Pi*. Live
mode does not offer skills.

## Live mode: watch each change land

1. In the WarpCad folder, run `npm install` once, then `npm start`. It builds WarpCad and serves
   it at `http://127.0.0.1:5183`.
2. Open that address in a browser on the same computer.
3. Register the running app with Claude Code, once. If you did step 2 above, remove that
   registration first, because both use the name `warpcad`:

   ```sh
   claude mcp remove warpcad --scope user
   claude mcp add --scope user --transport http warpcad http://127.0.0.1:5183/mcp
   ```

   The first line says there is nothing to remove if you never added one. Without
   `--scope user`, Claude Code registers the server for the current folder only. **Copy setup
   command** in WarpCad copies the line without it.
4. Start Claude Code and type `/mcp__warpcad__start`, then ask for your part.

The changes appear in the viewport as they land. **Undo AI turn** takes them back. To return to a
project file, run `npm run mcp:add -- box.warpcad` again.
[Live mode](mcp.md#live-mode-an-mcp-agent-edits-the-project-you-have-open) has the details.

## When something goes wrong

| What you see | What to do |
|---|---|
| `CONNECTION_CLOSED` | Run `claude mcp get warpcad` and check that both paths exist. Then run `npm run mcp:add -- box.warpcad` again. |
| `ECONNREFUSED` in live mode | WarpCad isn't running. Run `npm start` and keep that terminal open. |
| *No WarpCad tab is connected* | Open `http://127.0.0.1:5183` in a browser on this computer. |
| `npm start` says port 5183 is already in use | Stop the other `npm start` or `npm run dev` with Ctrl+C. |
| `claude` command not found | Install Claude Code, then open a new terminal. |

For messages about the project file, see [When something goes wrong](mcp.md#when-something-goes-wrong).
Causes that took some digging are written up in WarpCad's
[troubleshooting notes](../TROUBLESHOOTING.md).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

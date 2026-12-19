# Run it yourself

You don't need this to use WarpCad. [app.warpcad.com](https://app.warpcad.com) runs in your
browser with nothing to install. This page is for running your own copy of WarpCad on your own
computer.

## Why you would

- **Live mode.** An MCP client such as Claude Code can
  [change the project open in your browser](mcp.md#live-mode-an-mcp-agent-edits-the-project-you-have-open)
  while you watch. The hosted app cannot do this.
- **Offline, on your terms.** The hosted app also [works offline](help.md#offline) after your
  first visit. Your own copy needs no website at all, and changes only when you update it.
- **Development.** Change the code and see the result.

## What you need

- A computer with a terminal. These steps were checked on a Mac, and have not been tried on
  Windows or Linux.
- [Git](https://git-scm.com).
- [Git LFS](https://git-lfs.com). The moving pictures in Help are stored with it.
- [Node.js](https://nodejs.org) 24 or newer (`node -v` prints the version). npm comes with it.
- An internet connection for the first install.

## Steps

### 1. Turn on Git LFS

Install Git LFS, then run this once per computer, **before** you clone:

```sh
git lfs install
```

### 2. Get the code

```sh
git clone https://github.com/WarpCad/warpcad.git
cd warpcad
```

### 3. Install what WarpCad is built with

```sh
npm install
```

### 4. Build and start it

```sh
npm start
```

### 5. Open it

Open `http://127.0.0.1:5183` in a browser on the same computer.

Keep the terminal open while you use it, and press **Ctrl+C** there to stop. Next time, run
`npm start` in the same folder.

Only this computer can reach that address. A phone or tablet on your network cannot.

To connect Claude Code to the open tab, follow
[live mode](claude-code.md#live-mode-watch-each-change-land).

## Updating

Press **Ctrl+C** in the terminal where `npm start` is running. Then, in the `warpcad` folder, run:

```sh
git pull
npm install
npm start
```

In a WarpCad tab that was already open, click **Reload** when the
[update banner](help.md#updating-warpcad) appears.

`git pull` gets the newest code, which can be ahead of what app.warpcad.com is running.

## How it differs from app.warpcad.com

| | app.warpcad.com | Your own copy |
|---|---|---|
| Address | `https://app.warpcad.com` | `http://127.0.0.1:5183` |
| Updates | By itself | When you run the steps above |
| Projects, **My parts**, saved keys and tokens | Kept in your browser for that address | Kept separately, for your address |
| Live mode for MCP clients | No | Yes |
| Share links | Open in app.warpcad.com | Also open in app.warpcad.com, not your copy |

**Your projects don't come across.** A browser keeps each address's storage apart, so your own
copy starts empty. The same is true of `http://localhost:5183`, so always use one spelling.

To move a project, choose **File ▾ → Save** (or **Download copy**) where it is, then
**File ▾ → Open…** in the other one. Set up keys and repository connections again.

## For development

`npm run dev` serves the same address with changes reloaded as you edit. Run `npm run mcp:install`
once first if you want live mode with it. For tests and how to contribute, see
[CONTRIBUTING](https://github.com/WarpCad/warpcad/blob/main/CONTRIBUTING.md).

## When something goes wrong

| What you see | What to do |
|---|---|
| Help shows broken moving pictures | You cloned without Git LFS. Run `git lfs install`, then `git lfs pull` in the `warpcad` folder, then `npm start` again. |
| *Port 5183 is already in use* | Another `npm start` or `npm run dev` is running. Stop it with **Ctrl+C**. |

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

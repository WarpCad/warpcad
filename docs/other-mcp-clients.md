# Claude desktop and other MCP clients

**Not sure this is your route?** [Connect an AI agent: which way in?](connect-an-agent.md) compares them all.

This page is a walkthrough for two cases: the [Claude desktop app](#claude-desktop-app), and
[other MCP clients](#other-mcp-clients), such as Copilot or any program that speaks MCP. For
Claude Code, see [WarpCad with Claude Code](claude-code.md). The full reference, including every
tool, is [Driving WarpCad from an MCP client](mcp.md).

No API key goes into WarpCad on either route. The model runs in your client, and WarpCad supplies
the tools. **app.warpcad.com cannot be reached this way**: you need the WarpCad app or your own
copy of WarpCad.

## Claude desktop app

The Claude desktop app cannot connect to WarpCad by address alone. Its connectors are called from
Anthropic's servers, which cannot reach `127.0.0.1` on your computer. A small extension,
`warpcad.mcpb`, is the bridge: Claude starts it on your computer, and it passes each request to
WarpCad. It uses the Node that ships inside Claude.

**It currently needs the WarpCad Mac app** (macOS 26.0 or later), which is **not in the app stores
yet**. To get the app now, you have to
[build it yourself](native-apps.md#building-the-apps-yourself). The Windows app has the same
button, but this route has not been tried there.

### Add a cube from Claude desktop

1. In the WarpCad Mac app, choose **Assistant → Live MCP access…**.
2. Under **Allow local MCP access for**, pick how long, then choose **Enable access**.
3. In the same sheet, choose **Install for Claude desktop**. WarpCad reads *Opened in Claude:
   choose Install there, then ask Claude to change this project.*
4. In Claude, choose **Install** and leave both settings (**WarpCad address** and **Access
   token**) empty.
5. Start a new chat and ask *add a 40 mm cube*. The cube appears in WarpCad, and **History** marks
   the row **via mcp**.

![The Live MCP access sheet in the Mac app with access enabled and the Install for Claude desktop button, with the note "Opened in Claude: choose Install there, then ask Claude to change this project" beneath it.](./screenshots/native-mcp-install-claude-desktop.png)

### Building the extension yourself

In a checkout of WarpCad (see [Run it yourself](run-it-yourself.md)), with Node.js 24
or newer:

```sh
npm install
npm run mcpb:build
```

This writes `dist/warpcad.mcpb`. Double-click it to install it in Claude.

If you have the checkout but not the Mac app, you can point the extension at your own copy
instead: run `npm start`, open `http://127.0.0.1:5183`, and set the extension's **WarpCad
address** to `http://127.0.0.1:5183/mcp`. The extension's messages still name the Mac app. We
have checked the extension's program against `npm start`, but not from inside Claude.

### If something goes wrong

| You see | What to do |
|---|---|
| *Could not open the Claude extension: …* | Choose **Show in Finder** and double-click `warpcad.mcpb` yourself. |
| *…`warpcad.mcpb` was not bundled in this build* | The app was built without the extension. Run `npm run mcpb:build`, then build the app again, or install the file as above. |
| *WarpCad is not reachable. Open the WarpCad app on this computer, then turn on Assistant → Live MCP access, and try again.* | Open WarpCad, enable access, and ask again. Claude does not need restarting. |
| *WarpCad refused the request: it needs its access token…* | You set an address on another device. Copy the token from **Assistant → Live MCP access…** into the extension's **Access token** setting. |
| *WarpCad dropped the connection during this call and has been reconnected…* | Check **History** before asking again, so the step is not added twice. |
| *WarpCad did not answer this call in time…* | WarpCad gave no answer for about a minute, or for nearly six when lightening a part. A call made while a part is being lightened waits behind it and can get this too. Check WarpCad is still responding, then check **History** before asking again. |

## Other MCP clients

WarpCad's live endpoint is a standard MCP server. There is no pairing code.

| Setting | Value |
|---|---|
| Name | `warpcad` |
| Transport | Streamable HTTP (often listed as **HTTP**) |
| Address, your own copy (`npm start`) | `http://127.0.0.1:5183/mcp` |
| Address, the Mac app | `http://127.0.0.1:5184/mcp`, or the next free port. The sheet shows the real one. |
| Token | None on the same computer. A [phone, tablet or another computer](mcp.md#from-the-ios-app) needs one. |
| Protocol versions | **2026-07-28** and **2025-11-25**, whichever your client opens with |

### Connect to a copy you run yourself

1. In your WarpCad folder, run `npm install`, then `npm start`.
2. Open `http://127.0.0.1:5183` in a browser on this computer. Access turns on by itself.
3. In your client, add an HTTP MCP server with the name and address above. Where to add it
   depends on the client, so check its documentation.
4. In WarpCad, open the **Assistant**, choose **Live MCP access…**, and choose **Copy for another
   agent**. Paste it as your first message:

   > Use the warpcad MCP server to work on my WarpCad project. Before your first change, read the
   > resource warpcad://guide (WarpCad’s modelling method), then call describe_scene to see what is
   > there, and ask me what to build.

5. Ask for something: *a 60 × 40 × 3 mm plate*. The Assistant header reads **MCP agent ·
   connected**, the plate appears, and **History** marks it **via mcp**. **Undo AI turn** takes it
   back.

![The Live MCP access sheet at phone width with the Start the agent row: the /mcp__warpcad__start command and the Copy for Claude Code and Copy for another agent buttons.](./screenshots/ai-connect-starter.png)

### A client that cannot use HTTP

Many clients can instead start a server as a program (the **stdio** transport). That route works
on a saved project file, not on the open tab. Install once with `npm install` and
`npm run mcp:install`, then register this command, with full paths:

```sh
node /full/path/to/warpcad/mcp/server.js /full/path/to/bracket.warpcad
```

WarpCad merges the client's changes when you come back to the project, or with
**File ▾ → Merge file…**. See [Working on a project you have open](mcp.md#working-on-a-project-you-have-open).

## What a client can reach

Over the live endpoint, a client gets WarpCad's [modelling tools](agent-tools.md) for **the open
project**: it can read the shapes and History, see your selection, take a picture of the 3D view,
and add, change or delete shapes. No tool opens other files, saves or publishes, or reads your API
key or GitHub token. Whatever the tools return goes to whichever model your client uses.

Over a project file, the server reads and writes that one file and nothing else.

## Safety, and switching access off

- **Any program on your computer that can reach the address can edit the open project** while
  access is on. It needs no token. Web pages from other addresses are refused.
- **With `npm start`, access is on as soon as WarpCad opens.** In the apps it is off until you
  enable it, and you choose how long it lasts.
- **To switch it off,** choose **Assistant → Live MCP access… → Turn off**. This covers that tab
  only. If WarpCad is open in another tab with access on, that tab takes the requests, so turn it
  off there too, or close it.
- **To keep it off from the start,** run `WARPCAD_LIVE_ACCESS=explicit npm start`, and enable
  access only when you want it.
- **To take back what a client did,** choose **Undo AI turn**. Your own **Undo** is separate.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

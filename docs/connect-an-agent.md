# Connect an AI agent: which way in?

An AI can work on your WarpCad model in several ways. Find the row that matches what you have,
then follow its guide. Every route uses the same modelling tools.

Two words used below: **app.warpcad.com** is the hosted app you open in a browser with nothing to
install, and a **[checkout](run-it-yourself.md)** is a copy of WarpCad's source code on your own computer.

| What you have | Way in (opens its guide) and what it needs | Works with app.warpcad.com? |
|---|---|---|
| An Anthropic API key, or you're willing to get one | [The **Assistant** panel](ai-partner.md#getting-a-key). Needs the key; use is billed to your Anthropic account | Yes |
| Claude Code | [WarpCad with Claude Code](claude-code.md). Needs a checkout, Node.js 24 or newer and a saved `.warpcad` file | Yes, through the file. The open tab changes only when the file is opened or merged |
| Another MCP client on your computer | [Other MCP clients](other-mcp-clients.md#other-mcp-clients). Needs the same; register `node mcp/server.js your-part.warpcad`, with full paths, as a local (stdio) server | Yes, through the file |
| Claude Code or another MCP client, and you want to watch each change land | [Live mode](mcp.md#live-mode-an-mcp-agent-edits-the-project-you-have-open). Needs a checkout, [running with `npm start`](run-it-yourself.md) on the client's computer | No. You work in your own copy, at `http://127.0.0.1:5183` |
| An agent that runs in your browser, such as Claude in Chrome | [Browser agents (WebMCP), step by step](webmcp-guide.md). Needs desktop Chrome with the WebMCP flag on (experimental) | Yes, on the open tab |
| The Claude desktop app, on a Mac | [The WarpCad Mac app and its Claude extension](other-mcp-clients.md#claude-desktop-app). Needs the Mac app | No. It works in the Mac app |
| WarpCad's Mac, iPhone or iPad app, and an MCP client such as Claude Code | [The app's own MCP server](mcp.md#from-the-ios-app) (the Mac works the same way). For an iPhone or iPad, needs a computer on the same Wi-Fi | No. It works in the app |

The [native apps](native-apps.md) are not in the app stores yet.

## Hosted app or your own computer

- **The Assistant** works on app.warpcad.com. Your key goes from your browser straight to
  Anthropic.
- **Browser agents** work on app.warpcad.com, on the tab you're looking at. It's the only way an
  outside agent can change that open tab.
- **A project file** works with app.warpcad.com, but not on the open tab. Save the project with
  **File ▾ → Save** (or **Download copy**), and point the agent at that file. In Chrome or Edge on
  a computer, a project you opened from the file merges the changes when you switch back to it.
  Elsewhere, use **File ▾ → Merge file…**. The agent itself needs a checkout on your computer.
- **Live mode** does not work on app.warpcad.com. It needs `npm start` on your own computer.
- **The native apps** carry their own copy of WarpCad, so app.warpcad.com is not involved.

## Using a Claude subscription instead of an API key

A Claude Pro or Max subscription is not an API key, so the **Assistant** panel can't use it. Claude
Code is covered by the subscription, so take one of the Claude Code rows above. In WarpCad, tap
**Assistant**, then **Use my Claude subscription…** for the command to copy. See
[No API key? Use your subscription](ai-partner.md#no-api-key-use-your-subscription).

## Example: a part you already have on app.warpcad.com

You have a bracket open on app.warpcad.com, a subscription and no API key, and you use Claude Code.

1. In WarpCad, choose **File ▾ → Save** (or **Download copy**) and note where `bracket.warpcad` is.
2. In your checkout, run `npm install` and `npm run mcp:install` once, then
   `npm run mcp:add -- /path/to/bracket.warpcad`.
3. Start Claude Code and ask *add a 3 mm base plate under the bracket*.
4. In WarpCad, choose **File ▾ → Merge file…** and pick `bracket.warpcad`. The new step is in
   **History**, marked **via mcp**. In Chrome or Edge, if the project was opened from that file,
   switching back to WarpCad merges it without this step.

Once an agent is connected, [Prompting an agent to design a part](agent-prompting.md) lists the
tools and shows how to word a request.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

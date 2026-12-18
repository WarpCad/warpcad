# Build a part with a browser agent (WebMCP), step by step

This takes you from nothing to an agent working on a part in **https://app.warpcad.com**. There is
nothing to install on your computer except Chrome and a browser extension, and WarpCad needs no
API key. Your agent may need its own account.

For every switch state, limit and error message, see the reference page,
[Browser agents (WebMCP)](webmcp.md).

## It's experimental

Facts as of **18 December 2026**:

- WebMCP is a proposed web standard that Chrome is still changing. These steps can stop working
  with a Chrome update.
- Chrome also runs it as an **origin trial**, where a site can switch it on for its visitors.
  [Chrome's trial listing](https://chromestatus.com/feature/5117755740913664) shows it from
  Chrome 149 to Chrome 166, ending 25 May 2027. Extensions have already moved that end twice.
- WarpCad doesn't take part in the trial, so you switch WebMCP on yourself with a flag.
- It is for desktop computers. Phones and tablets have no switch.

## 1. Turn on WebMCP in Chrome

1. Update Chrome: Chrome menu, **Help → About Google Chrome**. The inspector in step 2 needs
   Chrome 155 or newer. These steps were run in Chrome 159.
2. Paste `chrome://flags/#enable-webmcp-testing` into the address bar, set the entry to
   **Enabled**, and press **Relaunch**.

## 2. Install the inspector

Install the
[Model Context Tool Inspector](https://chromewebstore.google.com/detail/model-context-tool-inspec/gbpdfapgefenggkahomfgkhfehlcenpd)
from the Chrome Web Store (its
[source](https://github.com/beaufortfrancois/model-context-tool-inspector) is public). It lists the
tools a page offers and lets you run them by hand or with Gemini. Its icon in the Chrome toolbar
opens it in a side panel. The extension can read the pages you visit, so remove it when you're done
if you don't want that.

## 3. Check that WarpCad offers its tools

1. Open **https://app.warpcad.com** and keep that tab in front.
2. Choose **Assistant**. Its header shows **Browser agents · on — 36 tools** (the number on
   18 December 2026; it grows as WarpCad does). The switch is on by default.
3. Open the inspector. It lists the same tools, `create`, `operate` and `describe_scene` among them.

No **Browser agents** switch means Chrome isn't offering WebMCP: redo step 1. For anything else,
see [If your agent can't see the tools](webmcp.md#if-your-agent-cant-see-the-tools).

## 4. Ask for a part

The inspector is for checking. To ask in words, use an agent that runs in your browser.
[Claude in Chrome](webmcp.md#using-claude-in-chrome) can call WarpCad's tools once you tell it how:

1. In WarpCad's Assistant, press **Copy setup for a browser agent**.
2. Paste it into the agent's own panel, then type on the line after it (Shift+Enter makes a new
   line): *Add a 30 mm cube and fillet the edges of its top face with a 3 mm radius.*

Don't type the request in WarpCad's own box. Without an API key that box is greyed out.

The agent calls two tools for the shape. You can run the same two by hand in the inspector:

| Tool | Arguments |
|---|---|
| `create` | `{"op":"primitive.cuboid","positionMm":[0,0,0],"params":{"size":[30,30,30]}}` |
| `operate` | `{"op":"modify.filletRim","operands":[{"id":"…"}],"params":{"radius":3,"orientation":"z+"}}` |

For `"…"`, use the `bodyId` in the answer to `create`. A fillet rounds the rim of one face at a
time, named by `orientation` (`z+` is the top).

## 5. See what the agent did, and take it back

Open **History**. There are two rows, **Cube 1 — placed** and **Fillet Top (+Z) 3 mm on Cube 1**,
each marked **via webmcp**. They are ordinary steps that you can edit like your own.

![WarpCad with the Assistant header reading "Browser agents · on — 36 tools" and a History panel whose two rows, "Cube 1 — placed" and "Sphere 1 — placed", are each marked "via webmcp".](./screenshots/webmcp-chip.png)

The picture shows the same marks on another example, a cube with a sphere on top.

In the Assistant panel, press **Undo AI turn**. Both rows go at once. Your own **Undo** never takes
back the agent's steps, and **Undo AI turn** never takes back yours.

## 6. Switch agents off

While the switch is on, any agent running in this browser can read and change the open project.
Press **Browser agents · on** in the Assistant header. It changes to **Browser agents · off** and
WarpCad withdraws every tool at once. WarpCad remembers the choice in this browser.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

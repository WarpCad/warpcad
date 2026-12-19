# Frequently asked questions

Short answers to the first questions people ask about WarpCad, each with a link to the full page.

## Is WarpCad free?

Yes: as of 18 December 2026 the web app at app.warpcad.com is free, with no paid plan and no
advertising, and its code is [open source](https://github.com/WarpCad/warpcad/blob/main/LICENSING.md).
The one thing that can cost you money is the Assistant, which Anthropic bills to your own key.
[What WarpCad can do](features.md) lists what you get.

## Do I need an account?

No, you can open WarpCad and start modelling, and you can [send a project as a link](sharing.md)
without one. A GitHub or GitLab account is needed only to keep or publish projects there, and the
Assistant needs an Anthropic account for its key.

## Where are my files kept?

WarpCad saves your work in your browser, on your device, as you go; there is no WarpCad server that
stores your projects. A browser can clear that storage, so keep a copy you care about with
**File ▾ → Save** (or **Download copy**). [Saving and reopening your work](save-load.md) covers
files, GitHub and GitLab.

## Does it work offline, or on a phone?

Yes to both: after the first visit WarpCad opens with no connection, though the Assistant needs
one. Every tool works by touch on a phone or tablet, as
[Using WarpCad on a phone or tablet](mobile.md) shows.

## Which browsers does it work in?

Use a current Chrome, Edge, Firefox or Safari with WebGL switched on; WarpCad is tested on the
Chromium, Firefox and WebKit engines. Some things differ by browser, such as
[saving back into the same file](save-load.md#the-file-menu), which needs Chrome or Edge on a
computer. If the 3D view stays empty, see
[If the view doesn't appear](viewport-navigation.md#if-the-view-doesnt-appear).

## Which AI can I use, and what does it cost?

The built-in Assistant takes your own Anthropic API key and runs
Claude Opus 5.5 or Claude Sonnet 5.5; Anthropic bills the use, and the panel shows an estimate for each request
([The Assistant](ai-partner.md)). A Claude Pro or Max subscription is not an API key, but it covers
Claude Code, which can edit your project from [a copy of WarpCad on your computer](claude-code.md).
[Which way in?](connect-an-agent.md) compares these with browser agents and other MCP clients.

## Can I import STEP files?

Not directly. With Node 20 or newer, convert the file with
`npx @warpcad/step23mf part.step -o part.3mf`, then choose **File ▾ → Import model…** and pick
`part.3mf`. [Importing a model file](import.md) also covers STL, and converting with FreeCAD.

## Is there a desktop or mobile app?

You can install the web app on a phone, tablet or computer, from
[your browser](getting-started.md#keep-warpcad-on-your-home-screen). As of 18 December 2026 the
native apps for iPhone, iPad, Mac, Android and Windows are not in any app store;
[The native apps](native-apps.md) says how to build them yourself.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

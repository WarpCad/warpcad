# Sharing a project by link

You can send a project to anyone as a link in a text message or an email. They tap it and see
your model on their phone or computer. They don't need to install anything or sign up, and they
don't need to know what CAD is. The project itself is inside the link, so it doesn't pass through
any WarpCad server.

A project that is too big for a link, or one you want to keep updating, can be published as a
**GitHub gist** instead: a short link to a copy of the project on GitHub. See
[Publish a project as a gist](#publish-a-project-as-a-gist). If you use GitLab, you can
[save a project as a GitLab snippet](#save-a-project-as-a-gitlab-snippet) instead; only a public
snippet has a link.

## Send a project

1. Open your project. It needs at least one shape. On an empty project **Share** is greyed out,
   and it says *Add a shape first*.
2. Tap **Share**, at the top of the screen to the left of **File ▾**. On a phone it is the icon
   with an arrow pointing up out of a box. **File ▾ → Share…**, just under the Save rows, near the top of the menu, opens the same sheet, if you can't
   find the button.
3. Check the **Name**. It is the title the other person will see over the model. It starts as
   your project's name, or *Untitled*.
4. Send it:
   - **On a phone or tablet**, tap **Send…**. Your device's own share sheet opens, the one with
     Messages, Mail, WhatsApp and AirDrop. Pick one and send. If you change your mind, close the
     share sheet. Nothing else happens.
   - **On a computer**, click **Copy link** and paste it into an email or a chat. A note at the
     top says *Link copied* and how big the link is, for example *Link copied, 2.3 KB*.

![The Share sheet on a phone: the Name field reading "Phone stand", a Copy link button, Send the file underneath, and the line about who can open the link, then the Short link with GitHub group with its Connect GitHub for short links button, and under it the GitLab snippet group with Connect GitLab for snippets.](./screenshots/share-sheet.png)

### Tell people what they are looking at

Someone who opens your link lands on a 3D model with no explanation. Give it one: the
**description** is shown to them in a popup the moment the link opens. It's the same description
that leads a gist's README ([below](#what-the-gists-readme-says)).

The Share sheet shows what they will see, under the **Copy link** button: *People who open this
will see: Fan duct for a 120 mm fan…*, the first line of your description, with **Edit…**. If
you haven't written one, it says *Add a description for the people you are sending this to*, with
**Add…**. Either button closes the sheet and opens **File ▾ → Project settings…**, where the
**Description** field is. You can use a little formatting there: bold, italic, bullet lists and
paragraphs (see [Describe your project for people](design-intent.md#describe-your-project-for-people)).
**Save as gist…** shows the same line.

**Example.** Open your project. **File ▾ → Project settings…**. Under **Description** type *Fan
duct for a \*\*120 mm\*\* fan to a 40 mm hose.* and, on new lines after a blank one, *- Print the
three parts upright* and *- The elbow needs \*supports\**. **Save.** Tap **Share**. The sheet
shows *People who open this will see: Fan duct for a 120 mm fan to a 40 mm hose.* Tap **Copy
link** and open the link in another browser: a popup shows your text over the model. Tap **View
the model**, then **About** in the header to read it again. Publish as a gist and open it on
GitHub: the same text is under the title.

**Example.** Open your project. Tap **Share**. Tap **Send…**, pick **Messages** and your dad's
name, and tap send. Dad's message reads *"Here's a model I made in WarpCad: Phone stand"*
followed by the link.

Before you send it, read the line at the bottom of the sheet: *Anyone with this link can open and
copy this project, including its notes. It can't be taken back.* The link holds the whole project,
including the notes and instructions you gave the Assistant. Anyone who has it can make their own
copy, and you can't recall a link once it's sent.

**If your project is too big for a link**, the sheet says *This project is too big to send as a
link*. A project with an imported 3D model file usually is. Publish it as a gist for a short link
([below](#publish-a-project-as-a-gist)), or use **Send the file** instead. It saves
the project file, which you can attach to an email or a message. The person you send it to opens
it with **File ▾ → Open…** ([Saving and reopening your work](save-load.md)). **Send the file** is
always at the bottom of the sheet, for anyone who already uses WarpCad.

**If you send it again after changing it**, the person who already has your project open is asked
whether to **Merge their changes** into theirs. See *Sending an update* below.

## If someone sent you a WarpCad link

You don't need to know anything about WarpCad to look at it.

1. **Tap the link.** WarpCad opens in your browser and the model appears, with its name above it.
2. **Look around.** Drag one finger across the model to turn it. Pinch two fingers to zoom in and
   out. On a computer, drag with the mouse and scroll to zoom. The buttons in the bottom corner do
   the same thing if you prefer to tap, and **Home** in the box at the top right turns it back to
   a standard view.
3. **That's all you have to do.** If the sender wrote a description, it opens over the model as
   a popup: read it, then tap **View the model**. The **About** button under the name opens it
   again. A link with no description opens straight onto the model. Tapping the model doesn't change it. Nothing you do on this
   screen changes the model, and nothing on your device is saved or overwritten.

![The Shared view on a phone: the project's name at the top, a cube and a sphere in the middle with the navigation buttons and the view box in the corners, and a large Make my own copy to edit button at the bottom.](./screenshots/shared-view.png)

![The Shared view on a phone with a popup over the model titled About this project: a description of a fan duct with 120 mm in bold and a two-item list, and a large View the model button.](./screenshots/shared-about-popup.png)

**Example.** Tap the link. The model appears. Drag one finger to turn it, pinch to zoom. Tap
**Make my own copy to edit** only if you want to change it.

There are three buttons:

- **Make my own copy to edit** opens the model in the full WarpCad editor as **your own new
  project**, so you can change it. Your copy is separate from the sender's. Changing it doesn't
  change theirs, and theirs doesn't change yours. If you already had a project open in WarpCad on
  this device, it first asks **Replace the project?**. Tap **Download yours first** (or **Save
  yours first**) to keep a copy of yours, then **Replace**. Tap **Cancel** to go back to the shared
  model.
- **Export STL…** downloads the parts as files a slicer reads, without making a copy. See
  [Download parts to 3D print](#download-parts-to-3d-print).
- **Save a copy of the file** saves the shared project as a file on your device, without opening
  the editor.

**If the link doesn't work**, WarpCad shows *This link looks incomplete*. Some email programs cut
long links short. Ask the person who sent it to send it again, or to send the file instead. Tap
**Start WarpCad** to go to the app anyway.

### Open a link someone sent you

In a web browser, tapping the link is enough. The **WarpCad app** and an **installed web app** have no address bar to put
a link in, so give it to them this way. It works in a browser too.

1. **Copy the link** where it reached you. Copying the whole message is fine; WarpCad finds the link inside it.
2. In WarpCad, tap **File ▾ → Open link…**, just under **Open…**.
3. Tap **Paste**. If there is no Paste button, or your device won't let WarpCad read the clipboard, tap the field and
   paste with your device's own menu (on a computer, **Ctrl+V** or **Cmd+V**).
4. Tap **Open**. The model appears on the same screen a tapped link opens.
5. Look around, then either tap **Make my own copy to edit**, or tap **Back to my project** under the name to return to
   your own work. Looking changes nothing of yours.

![The Open link dialog on a phone: the WarpCad link field holding a gist link, with Paste, Cancel and Open buttons under it.](./screenshots/open-link.png)

While you are drawing a sketch, **Open link…** is greyed out and says *Finish or cancel the sketch first*, so a drawing
is never lost.

It takes all three kinds of link: one with the project inside it (`#/share/`), a GitHub gist (`#/gist/`) and a GitLab
snippet (`#/snippet/`). Anything else is refused in the dialog, and nothing on your screen changes:

- **That isn't a WarpCad link** means none of those three is in what you pasted.
- **This link looks incomplete** means it was cut short on the way. Ask for it again, or for the file.

**Example.** Your dad texts *"Here's a model I made in WarpCad: Phone stand"* and a link. Hold the message and tap
**Copy**. Open the WarpCad app, tap **File ▾ → Open link…**, tap **Paste**, then **Open**. Turn the stand around. Tap
**Make my own copy to edit** to keep it: it is now your own project, saved with your others.

### If a link takes a long time to open

Most links open in a moment. A very large project, or one made to be slow to build, can take
seconds. WarpCad builds it in the background, so the page stays alive and nothing freezes.

1. **Tap the link.** The screen says *Opening the shared project…*, with a turning circle and a
   **Cancel** button under it.
2. **Wait, or tap Cancel.** If the model appears, that's all. If you would rather not wait, tap
   **Cancel**. It stops at once.
3. **Read what it says.** *Opening stopped* means you cancelled. *This project took too long to
   open* means WarpCad gave up on its own after 20 seconds. Neither means the link is broken.
4. **Tap Start WarpCad** to go to the editor. Nothing from the shared project is in it.

![The Shared view on a phone while a large project opens: the title Opening at the top, a turning circle with the words Opening the shared project, and a Cancel button under it.](./screenshots/shared-opening.png)

**Example.** A friend's link stands for sixty spheres joined one after another. Tap it. The screen
says *Opening the shared project…*. Tap **Cancel**. The screen says *Opening stopped*. Tap **Start
WarpCad**, and the editor is empty and ready.

### Download parts to 3D print

You can get **STL files**, the kind a 3D printer's slicer opens, straight from the shared screen.
You need no account and no copy, and nothing saved on your device changes.

1. Tap **Export STL…**.
2. Under **Parts**, tick the parts you want. **All** and **None** tick or untick every one. While
   only some are ticked, they light up on the model. A part the sender hid from view starts
   unticked and says *hidden in the view*.
3. **Resolution** is how smooth curves come out. It starts on **Print**, the finest. **Same as
   design** gives exactly the facets you see. [Resolution](resolution.md) explains each one.
4. With a choice of **Files**, pick one:
   - **One file per part (.zip)**: a separate STL for each ticked part, in one zip.
   - **All in one file**: a single STL holding every ticked part where it sits in the model.
   - **Print pieces, laid flat (.zip)**: offered for a part that was split into pieces. Each piece
     is its own STL, turned to lie flat.
5. The line above the buttons says what you will get. Tap **Export**. A big model shows
   *Exporting…* while it works; **Cancel** stops it.

![The Export STL sheet on a phone: a list of two parts, a cube and a sphere, both ticked, Resolution set to Print, One file per part (.zip) chosen, a line saying Exports 2 parts as phone-stand-stl.zip, and Cancel and Export buttons.](./screenshots/shared-export.png)

**Example.** Open the link. Tap **Export STL…**. Tap **None**, then tick **Bottom section**. Leave
**Resolution** on **Print**. Tap **Export**. Your browser downloads `bottom-section.stl`. To get
every part, tap **All** and leave **Files** on **One file per part (.zip)**.

Sizes in the files are in **millimetres**. In **One file per part** and **All in one file**, each
part faces the same way it does in the model, so you may need to turn it in your slicer. The
sender's **About** text may say which way up to print it.

If the project holds a step this version of WarpCad can't build, the shared screen still shows the rest of the
model and says which step is missing, for example **1 step can't be built, so the model is shown without it:
step 2 (Chamfer Top (+Z) 3 mm on Loft 1).** The Export STL sheet says the same about the file.

If WarpCad can't write a part, it says which one and downloads nothing. If it says the model
couldn't be re-evaluated at that resolution, choose **Same as design**.

### Sending an update

If you send a newer version of a project to someone who already has **that same project** open,
not a copy they made of it, their **Make my own copy to edit** asks **Merge their changes?**
instead. **Merge their changes** brings in what's new and keeps their own changes, the same as
**File ▾ → Merge file…** ([Merging two copies of a project](merging.md)), with **Undo merge** if it
wasn't what they wanted. **Open theirs instead** replaces their copy with yours.

## Publish a project as a gist

A **gist** is a small page on GitHub that holds a few files. Publishing puts two there: your
project file, and a short page anyone can read on GitHub (the README, named after the project, such
as `phone-stand.md`, so your gists are easy to tell apart in your list): the project's name and
description, an **Open in WarpCad** link, its shapes, how it was made and the numbers you can
change (see [What the gist's README says](#what-the-gists-readme-says)). You get a short link,
`https://app.warpcad.com/#/gist/` followed by the gist's id. It works for a project of any size,
and when you publish again the **same link** shows the newer version.

You need a free GitHub account, and you connect WarpCad to it once with a **token**, a password
made just for this. Nothing is sent to GitHub until you tap **Publish to a gist**.

### Connect GitHub once

1. Tap **Share**. Under **Short link with GitHub**, tap **Connect GitHub for short links**.
   **File ▾ → Connect GitHub for gists…** opens the same thing.
2. Tap **Open GitHub's token page**, and sign in to GitHub if it asks.
3. Create a fine-grained token with **no repository access** and only the account permission
   **Gists: Read and write**. Give it a name you'll recognise, like *WarpCad gists*, and an expiry
   date. Copy the token GitHub shows you.

   A **classic** token works too, if that's what you have: tick only the **gist** box.
4. Back in WarpCad, paste the token into **GitHub token** and tap **Connect**. WarpCad checks it
   with GitHub first. It then says *Connected as* your GitHub name, which kind of token it is and
   when it expires. Tap **Done**.

![The Connect GitHub for short links sheet on a phone: the GitHub token field at the top, filled in and shown as dots, Cancel and Connect buttons, then the link to GitHub's token page and what kind of token to make.](./screenshots/gist-connect.png)

GitHub can't limit a token to one gist: this one can create, change and delete any of your gists.
It can't reach your repositories. WarpCad keeps it in this browser only, separately from a
[repository token](save-load.md#two-github-tokens-and-how-they-differ), and never shows it again.

### Publish

1. Open your project. It needs at least one shape.
2. Tap **Share**. Under **Short link with GitHub**, read the line at the bottom of the group:
   *A secret gist is not private: anyone with the link can read it, including this project's
   notes and instructions. Publishing sends the whole project to GitHub.*
3. Check **Name**. It is the gist's title: the gist, its README and its file are all called what is
   typed there. Type *Fan Duct* in **Name** and tap **Publish to a gist**: the gist is called *Fan Duct*.
4. Tap **Publish to a gist**. When it's done a note says *Published. Link copied*: the short link
   is on your clipboard, ready to paste.

![The Share sheet on a phone after publishing: Short link with GitHub shows Published, secret, 14:05, with Copy gist link, Update gist, Open on GitHub and Stop sharing, the line about who can read a secret gist, and the GitHub account it uses.](./screenshots/share-gist.png)

**Example.** Open your project. Tap **Share**. Under **Short link with GitHub**, tap **Connect
GitHub for short links**, tap **Open GitHub's token page**, make a fine-grained token with only
**Gists: Read and write**, paste it, and tap **Connect**, then **Done**. Back in the sheet tap
**Publish to a gist**. The short link is copied. Paste it into a text to your dad. Change the
model, tap **Share → Update gist**, and the same link now shows the new version.

A gist is **secret** unless you tick **Make it public** before publishing. Secret means it isn't
listed anywhere, but anyone who has the link can open it. A public gist is listed on your GitHub
profile and can be found by searching. GitHub can't change one into the other later, so the box
is only there before the first publish.

A small **Published** mark appears beside **Share** while the open project is published from
your account. On a phone it's a dot on the Share button.

### When an agent built it

An assistant that has finished a part can leave the project ready to publish, so you have nothing to
type. It sets the project's **name** and **description**, stages any extra files a reader would want,
and checks the result. You still make the last tap: an agent never publishes, and it never asks you
for a GitHub token.

**Example.** Ask the assistant: *make a 40 mm cable clip and get it ready to share*. When it
finishes, tap **Share**. The **Name** already reads *Cable clip*, and under **Also include** is
`cable-clip.stl` (about 240 KB), ticked, with a note such as `print-notes.md` if the assistant wrote
one. Tap **Publish to a gist**. The note says *Published Cable clip with 3 files. Link copied*. On
GitHub the gist shows `cable-clip.md`, `cable-clip.stl` and `cable-clip.warpcad`, and the README
(`cable-clip.md`) has a **Files** line saying what each one is.

![The Share sheet's gist group on a phone with the name Cable clip already filled in and an Also include list holding cable-clip.stl, about 240 KB, ticked.](./screenshots/share-gist-staged-by-agent.png)

- **Also include** lists each staged file with its size and a tick box. Untick a file to leave it out
  of that publish; nothing is changed in the project, so it's ticked again next time. **Update gist**
  removes a file it wrote earlier that you unticked or the assistant no longer stages. A file you
  added yourself on github.com is left alone.
- A gist holds text only, so an STL is published as **ASCII STL** (bigger than the binary one
  **Export** writes, about five times). A file over about 1 MB still publishes; GitHub just shows it
  in full only through its raw link.
- The **Name** the sheet starts from is the one you typed last, then the gist's own title when you
  update, then the assistant's name for the project, then the file name you saved it under.
- If a staged STL's shapes were deleted since, the file is left out and the note names it.

### What the gist's README says

The README is the project's brief, so a person or a model landing on the gist understands the part
without opening WarpCad. Its file name is the project's name plus `.md`, such as `phone-stand.md`,
so each gist of yours is titled differently on GitHub. A gist published by an older WarpCad holds
`README.md` instead; it changes to the new name the next time you tap **Update gist**. If the gist
already has a file of your own with that name, the README is saved as `phone-stand-readme.md`
instead, and yours is left alone. The README is written again every time you publish, in this order:

1. **The title**, then the project's **description**: what the part is and what it's for. You
   write it in **File ▾ → Project settings… → Description**, or an agent writes it for you (see
   [Describe your project for people](design-intent.md#describe-your-project-for-people)). Its
   **bold**, *italic*, `code` and bullet lists show on GitHub; a link, picture or heading in it
   shows as plain text.
2. The **Open in WarpCad** link, how many shapes there are and what they're called, when it was
   last published and a link to the project file.
3. **How this was made**: each request an agent was given (see [the AI partner](ai-partner.md)) as
   a quote, then the agent's answer as a second quote headed **Reply**, then *Made:* and the shapes
   it produced. Oldest first.
4. **Variables**: a table of every [project variable](variables.md), with its value and its
   **Range**: *40–120 mm* when the variable has a smallest and largest value, *≥ 40 mm* or
   *≤ 120 mm* when it has one of them, the choices for a list, *yes / no* for a switch, and *—*
   when it has none. When no variable has a range, the table has no Range column.

![A gist README as text: the title Fan duct, the description with wall-mounted in bold and a two-item list, the Open in WarpCad link and the shapes, How this was made with the request quoted and the agent's Reply quoted under it, then a Variables table with inlet_diameter, 80 mm, 40–120 mm.](./screenshots/gist-readme-brief.png)

The range is what the agent says is safe to change, so WarpCad asks agents to give one to every
variable you're meant to change. A variable without one shows *—*.

Under **Short link with GitHub** the box **Include prompts in the README** is on by default. Its
note says how many prompts the README will carry, with the request and the reply. Untick it to keep
the requests and the replies out of the README. The description and the variables stay: they
describe the part, not the conversation. The project file still has everything, so the gist's
file is the same either way.

With the box ticked, **README text limit** sets how many characters of requests and replies the
README carries in all. It starts at 6,000 and takes 500 to 60,000; WarpCad remembers your number on
this device. The line under it tells you before you publish whether anything would be cut: *All 3
requests and replies fit (4,120 of 6,000)*, or *Over the limit: 1 reply is left out, 1 request is
left out. Raise the limit to 9,400 to show everything.* Where a reply doesn't fit, the README says
*Reply omitted, see project file.* under that request, and a request left out whole is counted as
*and N more, see project file*. The project file always keeps every request and reply; only the README
is shortened.

![The Share sheet on a phone before publishing: Short link with GitHub has Make it public unticked and Publish to a gist, then Include prompts in the README ticked, with the note 1 prompt — the request and the reply — will be in the README, the README text limit field at 6000 characters with the line All 1 request and reply fit, and the line about who can read a secret gist.](./screenshots/gist-prompts.png)

When an agent made the project but its request was never recorded, or the latest request has no
reply, a note sits above that box (it replaces the box when there is no request at all). It reads
*An agent made this project but its request isn't recorded, so the README won't say how it was
made*, or *The latest request has no reply recorded*. It blocks nothing: **Publish to a gist** still
works, and the README just leaves out **How this was made**. There are two ways to clear it.

- **Ask the agent.** Tell it to *record your final message in WarpCad*. The agent saves its reply
  with `record_response`. A write the agent made with a `request` has already saved your words as
  the request, so for most projects the reply is the only part still missing.
- **Add the reply yourself.** When the note says the reply is missing, select a part, tap the
  Inspector's **Prompt** row, expand the request in the **Prompts** view and tap **Add reply…**.

The note goes away as soon as the request and reply exist, and **Include prompts in the README**
appears.

![The Share sheet on a phone, Short link with GitHub: Make it public unticked and Publish to a gist, then the note An agent made this project but its request isn't recorded, so the README won't say how it was made, with a line asking the agent to record the request and its reply, and the line about who can read a secret gist.](./screenshots/share-gist-prompts-missing.png)

A **public** gist is listed on GitHub for anyone to read, and that includes the requests and the
replies. Untick the box before you publish a project whose conversation you would not show to
strangers.

**Example.** Ask your agent for a fan duct with an `inlet_diameter` variable between 40 and
120 mm. Publish to a gist and open it on GitHub. Under **How this was made** is your request and
the agent's answer. Under **Variables** is a table with `inlet_diameter`, its value and
*40–120 mm*. Untick **Include prompts in the README** and tap **Update gist** to leave the request
and the answer out; the variables stay.

**Example: a reply that was never recorded.** Ask Claude in the desktop app to build a part over
[Live MCP access](mcp.md). Open **Share**. If the note says the reply isn't recorded, go back to
Claude and say *record your final message in WarpCad*. Then reopen **Share**: the note is gone and
**Include prompts in the README** is ticked. Press **Publish to a gist**. The gist's README now has
**How this was made** with your request and Claude's reply.

**Example: a long session.** After three long turns with your agent, open **Share**, connect, and
read the line under **README text limit**: *Over the limit: 1 request is cut. Raise the limit to
6,030 to show everything.* Type `9000` in the field. The line turns to *All 3 requests and replies
fit (6,030 of 9,000).* Tap **Publish to a gist**, and the README's **How this was made** shows all
three turns whole.

### Update it, copy the link, or stop sharing

Once a project is published, the group in the Share sheet offers:

- **Copy gist link** puts the short link on the clipboard again.
- **Update gist** publishes the project as it is now, to the same gist. Anyone who opens the link
  afterwards sees the new version. Change **Name** and tap **Update gist** to rename the gist too:
  change it to *Desk stand* and the gist, its README and its file become *Desk stand*. A gist called
  *Fan Duct* holds `fan-duct.md`; once renamed it holds `desk-stand.md`, and the old README is removed. If the gist changed somewhere else since you last published it
  (you updated it from another device, or edited it on GitHub), **Update gist** merges those
  changes into your project first, the same way **File ▾ → Merge file…** does, and then updates
  the gist with both. The merge note says what came in (*Merged 1 step from the gist*), with
  **Undo merge**, then *Gist updated*. Nothing of yours is thrown away and nothing of theirs is
  overwritten.

  **Example.** Edit the project on your laptop and tap **Update gist**. Edit it on your phone, tap
  **Update gist**: the phone merges the laptop's changes first, then updates the gist. Open the
  link on either device and both edits are there.

  Updating the same gist from two devices within about a minute keeps both edits too. GitHub can
  show one device an out-of-date copy for a short while, so WarpCad checks what its write landed on.
  If it finds an update it had not seen, it merges it and writes again in the same tap: you may see
  *Merged 1 step from the gist*, and the gist's history on GitHub gains two revisions instead of
  one. If it says *Another device updated this gist a moment ago. Update gist again to merge its
  changes.*, tap **Update gist** again.

  Some updates stop before anything is sent to GitHub, and say why:

  - If a step from the gist clashes with one of yours (both changed the same shape), the merge
    note turns into the conflict banner and the gist is not updated. Tap **Show** to see the step,
    fix or keep it, then tap **Update gist** again: this time it publishes.
  - If the gist now holds a different project, WarpCad says *This gist now holds a different
    project, so nothing was sent to it.*
  - While you're looking at an earlier step in **History**, or the Assistant is working, return to
    the latest step or let it finish, then update.
- **Open on GitHub** shows the gist's page on github.com, with the readable page first.
- **Stop sharing** deletes the gist from GitHub, after asking: the link stops working. People who
  already opened or saved a copy keep it, and GitHub may keep serving it for a few minutes.

If publishing fails, the sheet says why in plain words (the token was rejected or has expired, no
network, GitHub is busy). Your project is always still saved in this browser.

### The first time this browser writes to a gist

A project file remembers which gist it was published to, and anyone can make a file that names one
of yours. So the first time **this browser** updates or deletes a gist it has never written (a file
from your other device, or one somebody sent you), WarpCad asks, naming the gist by its own title and
date:

![A confirmation titled Update this gist? This project says it is your gist Bracket, last updated Dec 3, 2026. Update it with this project? with Cancel and Update buttons.](./screenshots/write-target-confirm.png)

**Example.** You published *Bracket* from your laptop. On your phone, open the project file with
**File ▾ → Open…**, connect GitHub, add a shape and tap **File ▾ → Save to gist**. WarpCad asks
*This project says it is your gist Bracket, last updated Dec 3, 2026. Update it with this project?*
Tap **Update**. This phone does not ask about that gist again. **Cancel** sends nothing and changes
nothing. If the title is not the project you meant to share, cancel: the file claimed the wrong gist.

**Stop sharing** asks the same way. And if the gist holds a different project from the one you have
open, neither one happens: WarpCad says *This gist now holds a different project, so nothing was
sent to it.* GitLab snippets work the same way. After this version you are asked once for each gist
or snippet you published earlier.

### Save as gist, from the File menu

You don't need the Share sheet to save to a gist. **File ▾ → Save as gist…** sits under **Save as…**,
and it works the same way as **Publish to a gist**: it asks for the **Name** (pre-filled), **Secret**
or **Public**, and, if no token is connected yet, shows the connect step first. Once the project has
a gist, the same item reads **Save to gist**, and it updates that gist with no dialog (except
[the first time this browser writes to it](#the-first-time-this-browser-writes-to-a-gist)).

**Example.** Open a project that has at least one shape. Choose **File ▾ → Save as gist…**, keep the
name, choose **Secret**, and tap **Save**. The save chip reads *Saved to gist · 14:05*, and a note
names the gist and offers **Copy link**. Make more changes, then choose **File ▾ → Save to gist**: the
chip reads *Gist: 2 changes not saved* until that update goes through.

**Ctrl/Cmd+S** still saves only to this browser. It never sends anything to GitHub, so the gist is
changed only by the File menu or the Share sheet.

If the item is dimmed, the reason is printed under it: a project with no shapes has nothing to put in
a gist yet.

### Include STL files in a gist

A gist can carry STL files of your parts beside the project, so someone can print them without
opening WarpCad. Tick **Include STL files** under the Share sheet's **Short link with GitHub** group,
or in the **File ▾ → Save as gist…** dialog. You need to be connected to GitHub and to have at least
one shape. With none, the box is greyed out and the reason is printed under it.

Ticking it shows a **Quality** list and a line with the size. The levels are the ones
[Export](export.md) offers: **Draft**, **Normal**, **Fine** and **Print**. The one that matches your
design's [resolution](resolution.md) is chosen to start with, and each level shows about how big its
files will be.

Under it, **Parts** lists every shape with a tick box. A shape you can see starts ticked. A shape you
hid with its eye starts unticked and says *hidden in the view*, and a shape with nothing to export
(one a subtract emptied, say) says *nothing to export*. The line under the list says how many files,
at which level, and the total, and names any hidden shape that is not included.

If the project holds a step this version of WarpCad can't build, the STL files are made without it, and a line
under the sizes says so: **1 step can't be built, so the exported file won't include it:** and the step's name.

**Example.**

1. Add a cube and a cylinder from the Library. They are named *Cube 1* and *Cylinder 1*.
2. Hide *Cylinder 1* with its eye.
3. Choose **File ▾ → Save as gist…**, type **Part** as the name, tick **Include STL files** and set
   **Quality** to **Fine**. *Cylinder 1* is unticked and says *hidden in the view*, and the size line
   reads *1 STL file at Fine, about … in all … Not included (hidden in the view): Cylinder 1*.
4. Tick *Cylinder 1*. The size line now says *2 STL files*.
5. Tap **Save**. The note reads *Saved to gist: Part with 4 files (STL at Fine: part_cube-1.stl,
   part_cylinder-1.stl)*.
6. Open the gist on GitHub. It holds `part.md` (the README, listed first),
   `part.warpcad`, `part_cube-1.stl` and `part_cylinder-1.stl`. Each STL's name starts with the
   project's, because GitHub lists a gist's files in alphabetical order and this keeps the README on top. The README's **Files** line says each STL is *ASCII STL at Fine resolution, for
   printing*.

![The Save as gist dialog on a phone: the name Part, Secret chosen, Include STL files ticked, Quality set to Fine with its size, a Parts list with Cube 1 ticked and Cylinder 1 unticked and marked hidden in the view, the line saying 1 STL file at Fine and naming Cylinder 1 as not included, and Cancel and Save buttons.](./screenshots/gist-stl-option.png)

- **One STL per ticked shape**, named after the shape. A shape you hid with its eye is left out
  unless you tick it, and you are told: the size line names it, the note after saving says
  *(hidden, no STL: …)*, and the README says *No STL for: …*.
  Two shapes with the same name get `leg.stl` and `leg-2.stl`, and a shape whose name has no letters
  or digits is called `body-1.stl` (its place in the list).
- **Your choice is remembered for this project** on this device, including any tick you changed. The
  next **File ▾ → Save to gist**, which asks nothing, writes the STL files again at the same level. If
  you have hidden a shape since, its STL is removed from the gist and the note names it. Another project starts with the
  box unticked.
- **Untick it and update** (**Update gist** in the Share sheet) and the STL files the earlier save
  wrote are removed from the gist. A file you added yourself on github.com is never touched.
- **Files an assistant staged stay.** Your STL files are added next to them, never in their place,
  and a name already taken gets a number. Every STL in that save is built at the level you chose.
- **ASCII only.** A gist holds text, so the STL files are ASCII STL, about five times the size of
  the binary STL that **Export** writes. Every slicer reads them.
- **Too big is refused before you tap.** GitHub serves one gist file whole up to 10 MB. If a file
  would be bigger at the level you chose, the dialog says which file, how big, and which coarser
  level fits, and **Save** (or **Publish**, **Update gist**) stays greyed out until you pick it.
- **A shape that can't be exported** (one a subtract emptied, say) is left out, and the note names
  its file.
- **With nothing ticked**, the dialog says *Tick a part to include* and **Save** stays greyed out.

## If someone sent you a gist link

It opens exactly like a long link: tap it and the model appears, with its name above it. You
don't need a GitHub account, and nothing is saved on your device unless you tap **Make my own
copy to edit**. The three buttons and the controls are the ones in
[If someone sent you a WarpCad link](#if-someone-sent-you-a-warpcad-link), and so is the popup:
if the project has a description it opens over the model, **View the model** closes it and
**About** opens it again. If the link is your own, you don't get the popup (you wrote it), but
**About** is there. **Export STL…** works here too
([Download parts to 3D print](#download-parts-to-3d-print)), and is the easy way to get one part
at print resolution: the STL files listed at the bottom of a gist's GitHub page are the ones the
sender chose to publish.

**View on GitHub**, under the name and beside **About**, opens that gist page in a new tab: its
README, the published files and the history of its changes. The model stays open where you were. A
long link has no gist behind it, so it has no **View on GitHub**; nor does your copy once you have
tapped **Make my own copy to edit**.

![The top of the Shared view on a phone, opened from a gist link: the project's name, Fan duct, with About and View on GitHub side by side under it.](./screenshots/shared-gist-header.png)

**Example.** Your daughter texts you a link that starts `https://app.warpcad.com/#/gist/`. Tap it.
The phone stand appears. Drag to turn it. To see what else she published, tap **View on GitHub**
under the name: the gist opens in a new tab with its README and files. Close that tab and you are
back at the model. Tap **Make my own copy to edit** if you want to change it; your copy has nothing
to do with her gist, and changing it never changes hers.

If WarpCad shows **Can't show this shared project**, the line under it says why:

- *This shared project can't be found.* The gist was deleted (its owner stopped sharing it), or
  the link was copied wrong.
- *GitHub is busy. Try again in a few minutes.* GitHub lets each internet connection open 60 gists
  an hour without an account. A classroom or an office shares one connection, so it can run out.
  Wait a few minutes and reload.
- *This shared project can't be opened.* The gist holds something that isn't a WarpCad project.

Tap **Start WarpCad** to go to the app anyway.

**If it's your own link**, opened where your project is, WarpCad doesn't offer a read-only copy
of your own work. **Open it to edit** keeps your project open and brings in anything newer from
the gist (with **Undo merge**, as in [Merging](merging.md)). **Make a copy** opens it as a
separate new project instead. When the gist has nothing new, nothing is merged and the save chip
keeps what it said before: *Saved to gist · 14:05*, or the count of changes you haven't saved there.
A step that comes in from the gist is not counted as unsaved: if you had nothing unsaved, the chip
goes back to *Saved to gist · 14:05* once the *Merged 1 step* note goes. A step you had made and not
saved still shows as *Gist: 1 change not saved*.

## Save a project as a GitLab snippet

A **snippet** is GitLab's small page that holds a few files. WarpCad can save your project to a
snippet on [gitlab.com](https://gitlab.com), save to it again, and delete it. A **public** snippet
also gets a short link, `https://app.warpcad.com/#/snippet/` followed by the snippet's number, that
opens the model for anyone.

Read this before you pick it over a gist:

- A snippet is **private** unless you tick **Public**. Only you can open a private snippet, signed in
  to GitLab, so it has **no share link**. It still keeps a copy of your project away from this
  device.
- GitLab **lists public snippets for anyone to browse**, including your project's notes and
  instructions. GitLab has nothing like a secret gist, where only people with the link can find it.
  If you want that, [publish a gist](#publish-a-project-as-a-gist).

You need a free GitLab account and a **token**, a password made just for this. WarpCad works with
gitlab.com only, not with a GitLab server a company or school runs itself.

### Connect GitLab once

You can connect from **File ▾ → Connect GitLab for snippets…**, from **Share → GitLab snippet →
Connect GitLab for snippets**, or on the way through **File ▾ → Save as snippet…**. All three open
the same sheet.

1. In the sheet, tap **Open GitLab's token page**, and sign in to GitLab if it asks. (On GitLab
   itself the way there is: your avatar → **Edit profile** → **Access** → **Personal access
   tokens**.)
2. Open **Generate token** and choose **Fine-grained token**.
3. Type a **Name**, such as *WarpCad snippets*, and pick an **Expiration date**. GitLab uses one
   year if you leave the date empty.
4. Under **Add resource permissions**, open the **User** tab, select **Snippet** in the list on the
   left, and on the right choose **Create**, **Read**, **Update** and **Delete**. Add nothing else.
   WarpCad needs no group or project access.
5. Click **Generate token** and copy the token. GitLab shows it only once.
6. Back in WarpCad, paste it into **GitLab token** and tap **Connect**. WarpCad checks it with
   GitLab before keeping it. Tap **Done**.

The GitLab steps (1 to 5) follow
[GitLab's own instructions for fine-grained tokens](https://docs.gitlab.com/auth/tokens/fine_grained_access_tokens/)
as read in December 2026. They have **not been checked against a real GitLab account** from
WarpCad, and GitLab may rename or move a button. If what you see differs, GitLab's page is the one
to follow: the aim is a fine-grained token with only the user **Snippet** permission.

![The Connect GitLab for snippets sheet on a phone: the GitLab token field at the top, filled in and shown as dots, Cancel and Connect buttons, then the link to GitLab's token page, what kind of token to make and what it can do.](./screenshots/snippet-connect.png)

A token with only the Snippet permission may not tell WarpCad your account name or when it expires.
The sheet then reads **Connected to GitLab** and *no expiry date reported*, and saving works all
the same. If GitLab does tell, it reads *Connected as* your name.

A **legacy** token is refused with *This is a legacy GitLab token. Make a fine-grained token with
only the Snippet permission.*, because to write a snippet it would need full access to your account.

The token can create, change and delete any of your snippets. WarpCad keeps it in this browser
only, sends it only to `gitlab.com`, never shows it again, and keeps it apart from your GitHub
tokens. **Disconnect**, in the same sheet, deletes it from this browser. To cancel it on GitLab too,
revoke it on its token page.

### Save, and get a link

1. Open your project. It needs at least one shape.
2. Choose **File ▾ → Save as snippet…**. If GitLab isn't connected yet, tap **Connect GitLab for
   snippets** and follow the steps above.
3. Check the **Name**: it is the snippet's title and its file's name.
4. Leave **Public** unticked for a private copy, or tick it if you want a link. The note under the
   box says what each choice means.
5. Tap **Save**. The save chip reads *Saved to snippet · 14:05* and a note names the snippet. For a
   public snippet the note offers **Copy link**; for a private one it says there is no share link.

The **Share** sheet does the same under **GitLab snippet**: tick **Public** if you want, then tap
**Save as a snippet**. It uses the sheet's **Name**.

**Example.** Open your project. Choose **File ▾ → Save as snippet…**. Tap **Connect GitLab for
snippets**, tap **Open GitLab's token page**, choose **Generate token → Fine-grained token**, name
it *WarpCad snippets*, add the **User → Snippet** resource with **Create**, **Read**, **Update** and
**Delete**, click **Generate token**, and copy it. Back in WarpCad paste it, tap **Connect**, then
**Done**. Type *Phone stand* in **Name**, tick **Public**, tap **Save**. Tap **Copy link** in the
note. Open a private (incognito) window, paste the link and press Enter: the phone stand appears,
with **View on GitLab** under its name.

### Save to it again, open it on GitLab, or delete it

Once the project has a snippet, **File ▾ → Save as snippet…** reads **Save to snippet** and saves at
once, with no dialog. The first time this browser saves to or deletes a snippet it has never
written, it [asks first](#the-first-time-this-browser-writes-to-a-gist), naming the snippet's title
and date. The Share sheet's GitLab group then offers:

- **Copy snippet link**, with the link in a box above it. Public snippets only; a private one shows
  *Private snippets have no share link: only you can open them, signed in to GitLab. To share a
  link, save a new public snippet.*
- **Save to snippet**, the same as the File menu's item. The snippet keeps its title.
- **Open on GitLab**, the snippet's page on gitlab.com.
- **Delete snippet**, which asks first. The snippet is deleted from GitLab and a public link stops
  working. Copies people already opened or saved may remain.

**Ctrl/Cmd+S** still saves only to this browser. Nothing goes to GitLab until you tap one of these.

If the snippet changed since this device last saved it (you saved from another device, or edited it
on GitLab), **Save to snippet** merges those changes into your project first, the same way
**File ▾ → Merge file…** does, and then saves both. If a step clashes with one of yours, the merge
note turns into the conflict banner and nothing is sent: tap **Show**, fix or keep the step, and
**Save to snippet** again. If the snippet now holds a different project, WarpCad says so and sends
nothing.

**Example.** On your laptop, save a project as a snippet. Open the same project on your tablet (a
copy of the file you saved after that first snippet save), connect GitLab there, add a shape and
choose **File ▾ → Save to snippet**. Back on the laptop, move another shape and choose **File ▾ →
Save to snippet**: a note says what was merged in from the snippet, and the snippet now holds both
changes.

### What a snippet can't do here

GitLab's snippets differ from gists, and WarpCad does not paper over it:

- **No unlisted link.** A snippet is private (no link) or public (listed for anyone to browse).
- **Visibility is chosen once.** WarpCad doesn't change it after the first save. To share a private
  one, **Delete snippet** and save a new public one.
- **No check after writing.** GitLab gives no revision history to compare against. WarpCad re-reads
  the snippet just before saving, but a save from another device that arrives in the moment between
  that read and the write is replaced without notice. Save from one device at a time.
- **No README.** The snippet holds your project file, plus any files an agent staged. It has no
  readable summary page and no **Open in WarpCad** link on GitLab. The title is the project's name.
- **Staged files are all included, and none is removed.** The GitLab group has no **Also include**
  list, so every file staged for sharing is saved. A file that is later no longer staged **stays in
  the snippet**; delete it on GitLab if you don't want it there.
- **10 files at most.** That is GitLab's limit, and it counts every file in the snippet: the project,
  staged files, ones left from earlier saves and ones you added on GitLab. A save that would pass it
  says *This snippet would hold more than GitLab's 10 files, so nothing was sent. Delete files you
  don't need on GitLab, then save again.* **Example:** your snippet holds the project and nine notes
  you added on GitLab, and an agent stages one more. Choose **File ▾ → Save to snippet**: the message
  appears and the snippet is unchanged. Open the snippet on GitLab, delete one of the notes, then
  choose **File ▾ → Save to snippet** again.
- **No renaming from WarpCad.** **Name** is used on the first save. Later saves keep the snippet's
  title.

## If someone sent you a snippet link

A link that starts `https://app.warpcad.com/#/snippet/` opens like any other WarpCad link: the model
appears with the snippet's title above it. You don't need a GitLab account, and nothing is saved on
your device unless you tap **Make my own copy to edit**. **View on GitLab**, under the name, opens
the snippet's page in a new tab. **Export STL…** works too
([Download parts to 3D print](#download-parts-to-3d-print)).

![The top of the Shared view on a phone, opened from a snippet link: the project's name, Fan duct, with About and View on GitLab side by side under it.](./screenshots/shared-snippet-header.png)

**Example.** A friend sends you a snippet link. Tap it, drag to turn the model, then tap
**Export STL…** and **Export** to get the files for your printer.

If WarpCad shows **Can't show this shared project**, the line under it says why:

- *This shared project can't be found. It may have been deleted, made private, or the link may be
  wrong.* A private snippet always answers this, even to its owner: the link is read without any
  token.
- *GitLab is busy. Try again in a few minutes.* GitLab limits how often one internet connection can
  read without an account.
- *This shared project can't be opened.* The snippet holds something that isn't a WarpCad project.

**If it's your own link**, opened where your project is, WarpCad offers **Open it to edit** and
**Make a copy**, as for your own gist link.

## Where the project goes

The project is packed into the part of the link after `#`. Browsers never send that part to any
server, so the project doesn't pass through WarpCad's host and isn't recorded by its page-view
counter ([Privacy](privacy.md)). The link is opened only in the browser of the person who taps it.
Once the project has loaded, WarpCad removes it from the address bar. Reloading the page then opens
WarpCad as normal, and a screenshot of the address bar doesn't show the project.

Opening a link never saves anything on that device. Only **Make my own copy to edit** does, and
it asks before replacing anything.

A **gist link** is different: it carries only the gist's id, and the project is on GitHub, in the
gist you published. Opening it reads the gist from GitHub without an account. Publishing, updating
and stopping are the only times WarpCad sends anything to GitHub, and only when you tap them
([Privacy](privacy.md)).

A **snippet link** works the same way with GitLab: it carries only the snippet's number, and opening
it reads the public snippet from gitlab.com without an account. WarpCad sends anything to GitLab
only when you connect a token, save, or delete.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

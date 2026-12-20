# Privacy: what the hosted app measures

WarpCad keeps your projects in your own browser (or in the files you save). This page covers what the
**hosted** app can report: page views and load times, and how to switch them off.

## Page views, through Google Analytics

When the hosted app was built with a Google Analytics 4 measurement ID, it counts visits with
Google Analytics. The app sends the count itself, with one request; no Google script runs in it. A
copy you build or run yourself has no ID and sends nothing.

| What is sent | What is never sent |
|---|---|
| One **page view** each time the app loads: the site address and path (for example `https://app.warpcad.com/`), your browser and operating system, screen size and language, the address of the website that linked you here (its name only, never the page), a random number made new on each load, and a rough location Google derives from your IP address | The part of the address after `#` (shared-project and help links), your project, its name or its parts, anything you type, your Assistant API key, or anything stored in your browser's database |

- **No cookies.** The app sets no analytics cookie and stores nothing about your visit, so two visits
  cannot be linked: each load counts as a new visitor. If you used WarpCad when it loaded Google's tag,
  cookies named `_ga` may still be in your browser; the app no longer reads or sends them to Google, and
  clearing the site's data removes them.
- **IP address.** Google Analytics 4 does not log or store IP addresses; it uses the address to work
  out a rough location (country and city) and then discards it.
- **Ad personalisation is switched off** in the request. The app asks for no advertising features
  and no cross-device tracking.
- **Where your Assistant API key and GitHub repository token are kept depends on where you run WarpCad.** In the
  iOS and Mac apps they are in the Keychain, not in the app's web storage, and stay on that device (an iPhone
  keeps them out of backups). Deleting the app removes them. In a web browser, and in the Android and Windows
  apps, which have no Keychain yet, they are in that browser's or app's own web storage (IndexedDB) on your
  device, unencrypted, and are never sent anywhere but Anthropic or GitHub. For example, on an Android phone
  tap **Assistant**, paste your key and tap **Save**: the key is still there after you close and reopen the
  app, and **Forget** deletes it ([The Assistant](ai-partner.md)).
- **Every screen where you paste a secret says where it goes, in the same words.** The key sheet and the
  repository dialog say *Stored in this browser* in a web browser, *Stored in this device's Keychain* in the iPhone
  and iPad app, *Stored in this Mac's Keychain* in the Mac app, and *Stored in this app* in the Android and Windows
  apps. The GitHub (short links) and GitLab (snippets) token dialogs keep their token in web storage on every
  platform, so they say *It is kept in this browser only* on the web and *It is kept in this app only* in any
  native app. For example, in the Mac app open **Assistant** and read the sheet: *Stored in this Mac's Keychain.
  It is sent only to api.anthropic.com.* After you tap **Connect** in the repository dialog it says *Token saved
  in this Mac's Keychain.*
- **A shared-project link contains the project itself**, after the `#`, and is read only in the
  browser of the person who opens it; it is never sent to WarpCad's host or to Google Analytics
  ([Sharing a project by link](sharing.md)).
- **Publishing a gist sends your project to GitHub.** **Share → Publish to a gist** uploads the
  whole project file to a gist under your GitHub account; nothing is sent to GitHub until you tap
  it ([Publish a project as a gist](sharing.md#publish-a-project-as-a-gist)).
- **Saving a snippet sends your project to GitLab.** **File ▾ → Save as snippet…** and **Share →
  Save as a snippet** upload the whole project file, and any staged files, to a snippet under your
  account on `gitlab.com`. Connecting a GitLab token also calls `gitlab.com` to check it. Opening a
  snippet link reads the public snippet from `gitlab.com` without any token. Nothing else is sent
  there ([Save a project as a GitLab snippet](sharing.md#save-a-project-as-a-gitlab-snippet)).
- **Nothing is sent from your own machine.** `npm run dev`, a local preview, `localhost`, a page
  served over plain `http`, and automated test browsers all skip it.

## Load times

When the hosted app was built with a Sentry address, each visit sends how long it took to load, so a
change that makes WarpCad slower gets noticed. A copy you build or run yourself has no address and
sends nothing. The iPhone and iPad app sends no load times.

| What is sent | What is never sent |
|---|---|
| Up to six times in milliseconds: the server's first reply, the first text or picture on screen, the app's code starting, the app appearing, the first drawing of the 3D view, and that drawing reaching the screen. If the 3D view never draws, a count of one instead. | Your projects, their names or their parts; anything you type; your Assistant API key; any web address; a name, an account or a visitor ID |
| With each: whether it was a first or repeat visit, how the page was opened (a new visit, a reload, back or forward, loaded ahead), whether the window was phone, tablet or laptop width, whether the app is installed, the connection speed your browser reports (such as `4g`), your browser's engine as one word (`chromium`, `firefox`, `webkit` or `unknown`), and the app's version | Cookies, or anything stored in your browser |

- **These words are all there is.** The app removes any measurement or label that is not on this list
  before it leaves. Sentry's library adds its own name, version and a counter, and the environment name
  (`production`) goes with each. The engine word is worked out in your browser; Sentry is told not to
  read your browser or IP address from the request. Every browser on an iPhone or iPad counts as
  `webkit`.
- **Load times and a crash report from the same visit may share a random ID**, so the two can be
  matched to each other. The ID is new on each load and names nobody.
- **A load in a background tab is not sent**, because its times would be wrong.
- **Nothing is sent from your own machine**, a page served over plain `http`, or an automated browser.

## Crash reports, in the iPhone and iPad app

The app you install from the App Store sends a **crash report** to Sentry when something in its
screens breaks (an error the app did not expect). The App Store's privacy label for it reads
**Crash data, not linked to your identity, used for app functionality**.

| A report contains | A report never contains |
|---|---|
| The error's code or short message, the file and line where it happened, the app's version and commit, and your system and web view versions | Your projects, their names, their parts or your file names; anything you type; your Assistant API key; the part of an address after `#`; a name or account |

- **Only problems in the app's screens are reported.** A crash in the app's native shell itself, or
  iOS closing the app to free memory, is not.
- **There is no switch for it inside the app in this version.** The hosted web app and a build
  you make yourself send nothing unless they were built with a Sentry address.
- **Names are removed before sending.** An error message that quotes a body, part or file name is
  reported by its fixed code, and any text that looks like an API key (an Assistant, GitHub or GitLab
  key) makes the report be dropped. A folder path on your computer and a project file name
  (`.warpcad`, `.ndjson`) are replaced by `<path>` and `<file>`. The list of recent network requests that
  can travel with a report keeps only each site's name (for example `gitlab.com`), never an account, a
  repository, a gist or snippet number or a file name.

To see what the build does, ask for the app's privacy details: in the App Store, open **WarpCad**,
scroll to **App Privacy** and tap **See Details**. It lists **Diagnostics: Crash Data**, **Not Linked to You**.

## Opting out

- Turn on **Do Not Track** or **Global Privacy Control** in your browser. The app checks both, and
  sends no page view and no load times. Crash reports are separate and do not depend on it.
- To stop only page views, use a content blocker that blocks `google-analytics.com`. Google's opt-out
  browser add-on works on Google's own script, which the app does not load, so it has no effect here.
- To stop load times (and web crash reports), use a content blocker that blocks `sentry.io`.

## Try it: check what a visit sends

1. Open the hosted app in a desktop browser and press **F12** to open the developer tools.
2. Open the **Network** tab and reload the page. Type `collect` in the filter box.
3. Click the request to `google-analytics.com`. Its **Payload** lists everything that is sent:
   the page address (`dl`) has no `#` part, next to `en=page_view`. If you turned on Do
   Not Track first, no request appears.
4. To see the load times, open the **Console** tab and type
   `performance.getEntriesByType('mark').map((m) => [m.name, Math.round(m.startTime)])`, then press
   Enter. Entries such as `warpcad:load:frame` are the stages, in milliseconds. A copy you run
   yourself records them too, and the **Performance** tab shows them in a recording of a reload.
5. On the hosted app, filter the **Network** tab for `envelope`. The request to `sentry.io` carries
   the load times. With Do Not Track on, no load times are sent (a crash report still can be).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

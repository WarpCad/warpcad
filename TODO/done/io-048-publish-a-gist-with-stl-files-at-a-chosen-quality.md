---
title: Offer "Include STL files" when saving a gist, and ask for the quality level
category: io
kind: feature
priority: medium
model: opus
milestone: none — Findings table, outside the milestone plan (filed 2026-12-10 at the owner's request)
depends: []
status: done
---

> **What shipped (2026-12-11).** As specified, with these differences. The section went into `docs/sharing.md`
> ("Include STL files in a gist"), because `docs/share-gist.md` does not exist; `docs/export.md` cross-links it. One
> export-worker job (`gist-stl` mode, `runGistStlJob`) builds every STL and measures each level's size; the choice
> (`includeStl`, `stlQuality`) is kept in `localStorage` per project id (`src/stores/gistStlChoice.js`), never in the
> document. "Visible" means not hidden with the eye. The level applies to agent-staged STLs only while the option is
> ticked. Limits: gist 10 MB a file and 300 files; snippet 10 files and 50 MB in all (the 50 MB figure is an unverified
> assumption, `TODO/OWNER.md` Q199). Library shapes are named `Cube 1`, so the example's files are `cube-1.stl` and
> `cylinder-1.stl`. Shared with the GitLab snippet publisher through `buildStagedExtras`, with no snippet UI yet.

> Filed 2026-12-10. Owner: "When I saved a gist earlier, it also saved the exported STL files. I really liked that. Add a
> todo to have that as an option when creating or saving a gist. When saving the STL files, it should ask for the
> quality level."

## Goal

**In user terms:** a person who publishes or updates a gist can tick **Include STL files** in the Share sheet or in
**File ▾ → Save as gist…**, pick a **quality level**, and get the project's STL files in the gist next to the
`.warpcad` file and README, without an agent having staged anything.

**What exists today (read from the code, 2026-12-10).** The STL files the owner saw came from `io-040`: an *agent*
calls `stage_gist_files` (`src/ai/tools/gistExtras.js`), and the publish builds each staged STL from the live timeline
(`buildStagedExtras`, `src/core/gistExtras.js`, called from `buildExtras` in `src/stores/gistPublish.js`). There is no
control a person can use to ask for them, and the STL's tessellation quality is not chosen at publish: it is whatever the
design resolution gives (`core-035`: a design-wide curve resolution with a per-export override). Done means:

- A person can turn **Include STL files** on in the gist publish UI with no agent involved. Default **off**, so a
  plain publish is unchanged. The choice is remembered per project, not globally.
- Turning it on shows a **Quality** picker before the publish: the same levels the **Export** popover offers
  (`core-035`; Draft / Normal / Fine / Print, or whatever names that task shipped, so read it first), with the level
  that matches the design resolution preselected, and a one-line size estimate per level (an ASCII STL is large and a
  gist file has a size limit, `docs/decisions/gist-storage.md`).
- Which bodies go in: one STL per visible body, or one combined STL, chosen in the same step (open question 1). Bodies
  an agent already staged keep working, and a person's ticked option adds to them, never replaces them.
- Both **Create** and **Update** honour it. An Update that unticks the option removes the STLs the earlier publish
  wrote, the way `io-040` already removes unstaged extras (the README's **Files** line names them).
- A level too fine for the gist's file limit is refused before the tap with the size and the level that would fit, not
  after a failed upload. Also covers the GitLab snippet's ten-file limit (`io-046`).
- The README's **Files** line lists the STLs and the quality they were built at.

## Interaction model

- **Precondition** — the project has at least one visible solid body. With none, the checkbox is disabled and says
  why. Signed in to GitHub (gist) as the publish already requires.
- **Trigger** — a checkbox **Include STL files** in `ShareGistGroup.vue` (Share sheet) and in the **Save as gist…**
  dialog. Ticking it reveals a **Quality** select and an estimate line. Nothing else is asked.
- **Feedback** — the estimate line updates with the level. After the publish, the result row lists each STL file by
  name, and the README shows them. A body that would not build is named, as `io-040`'s `dropped` list already does.
- **Placement** — n/a (no geometry is created).
- **Selection response** — n/a. Selection does not change what is exported; open question 1 decides whether it could.
- **Selection count** — n/a.
- **Small-screen behavior** — the select and estimate stack under the checkbox at 390 px; the select is a native
  `<select>` so it opens the OS picker on a phone. Tap targets stay at tap size.

## Documentation

- **Page** — `docs/share-gist.md` (and `docs/export.md`'s cross-link, if that page names the levels).
- **Example** — 1. Build a box and a cylinder. 2. **File ▾ → Save as gist…**. 3. Tick **Include STL files**, set
  **Quality** to **Fine**, read the size estimate. 4. **Publish**. 5. Open the gist link: `part.warpcad`, `README.md`
  and `box.stl`, `cylinder.stl` are there, and the README's **Files** line says *Fine*.
- **Media** — one shot in `e2e/docs/share-gist.docs.js`: the checkbox ticked with the Quality select open; embedded in
  `docs/share-gist.md`. Generated with `npm run docs:media`, never by hand.

## Open questions (take the recommendation and log it if no answer comes)

1. One STL per body, or one combined? **Recommend per visible body**, named from the body, plus a checkbox-free combined
   file only if the owner asks. It matches how `stage_gist_files` names them.
2. Does the quality also apply to agent-staged STLs? **Recommend yes**: one level for the whole publish.
3. Binary STL is smaller but a gist carries text only (`io-040`), so ASCII stays. Say so in the docs.

## Affected files

- `src/components/layout/ShareGistGroup.vue` (the checkbox and select), and the Save as gist dialog's component
- `src/stores/gistPublish.js` (`buildExtras`: merge the person's STLs with the staged extras; read the level)
- `src/core/gistExtras.js` (a quality field on an `stl` entry, a size estimate helper)
- `src/core/gistReadme.js` (the **Files** line names the quality)
- `src/core/kernel/` export refold, only if the level reuses `core-035`'s per-export override (it should)
- `docs/share-gist.md`, `e2e/docs/share-gist.docs.js`

## Proposed fix

Persist `{ includeStl: boolean, stlQuality: level }` as a project-level share preference next to the other share
options (so it survives a reload and stays out of the timeline). In `buildExtras`, when `includeStl` is set, synthesize
one `{ kind: 'stl', name, ids }` entry per visible body and run it through the existing `buildStagedExtras` with the
per-export resolution override. Reuse the export worker; never run the refold on the main thread. Add the estimate from
the body's triangle count at the level times the ASCII line size, and refuse before the tap when it exceeds the limit.

## Effort

M.

## Testing

- **Unit** (`src/core/gistExtras.spec.js`, `src/stores/gistPublish.spec.js`): the option on and off; per-body entries;
  a staged STL plus the option together (no duplicate names); the estimate within 5% of the built file's size; the
  too-large refusal; Update with the option turned off removes the STLs; a body with no solid is named in `dropped`.
  Degenerate cases: no bodies, one empty body, two bodies with the same name, a name that slugs to nothing.
- **E2E**: extend `e2e/gist-share.e2e.js` (navigates to `/`, fake gist API) with a case that ticks the option, picks a
  level, publishes, and checks the fake API received the STL files and the README lists them. Run at **all three
  viewports** with a snapshot at each (the Small-screen bullet is not "same as desktop"). **All three engines**
  (WebGL, worker and persistence paths).
- **Acceptance scenarios that could break:** the gist and snippet scenarios in `TODO/ACCEPTANCE.md` (publish, update,
  open from link). Re-drive them.
- **Closed findings re-run:** `io-040`'s agent-staged STL case (e2e case 15), `io-037` and `io-038` (token and
  second-device update), and `FIND-io-047`'s open-to-edit chip, since the chip counts changes since the last write.
- No API key is needed: the gist API is the fake one the existing specs use.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

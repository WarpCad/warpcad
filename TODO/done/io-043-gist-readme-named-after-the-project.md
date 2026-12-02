---
title: Name a gist's README after its project, so gists can be told apart
category: io
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-02 from the owner's report
depends: []
status: done
---

> **Shipped 2026-12-02.** As proposed, with two additions. (1) If a person's files hold `<stem>.md` and `<stem>-readme.md`, the README falls back to `README.md`; if they hold that too, no README is written. (2) Testing step 1 (real GitHub) was not done: the session's permission rules refused to create a gist, so it is `TODO/OWNER.md` M28. An older WarpCad that updates a new gist adds `README.md` back (Q163).

## Problem

Owner, 2026-12-02: save several projects as gists and they all appear as `README.md`. "The title of the readme should
be a safe slug of the project title, so it can be differentiated between other saved projects."

GitHub titles a gist with its first file. Every gist WarpCad publishes holds a `README.md`, and that capital `R` sorts
before the lower-case project file, so every gist gets the same title. The project's name is only in the gist's
description. (The sort order is the owner's observation plus the file names; step 1 of Testing confirms it on GitHub.)

The name is fixed in three places:

- `README` in `src/stores/gistPublish.js:96`, used for the create, the second write with the link, and the update.
- `GIST_README_FILE` in `src/core/gistExtras.js:61`, used to refuse a staged file with that name.
- The literal `'README.md'` in `extraFilesOf` (`src/storage/gistBackend.js:590-592`), which reads the **Files** line to
  learn which extra files the last publish wrote.

Changing only the first would break the third: an Update would no longer remove extra files that are not staged.

## Interaction model

- **Precondition**: unchanged. GitHub is connected and the project has a body.
- **Trigger**: unchanged. **Share → Publish to a gist** or **Update gist**, and the **File ▾** gist saves.
- **Feedback**: on GitHub, *Phone stand* holds `phone-stand.md` and `phone-stand.warpcad`, and the gist is titled
  `phone-stand.md`. Nothing new shows in the app.
- **Placement**, **Selection response**, **Selection count**: n/a.
- **Small-screen behavior**: same as desktop.

## Documentation

- **Page**: `docs/sharing.md`. The README is called "the README" throughout, which stays true; change the places that
  name the file.
- **Example**: in the Cable clip example, GitHub shows `cable-clip.md`, `cable-clip.stl` and `cable-clip.warpcad`. In
  the rename example, *Fan Duct* → *Desk stand* changes `fan-duct.md` to `desk-stand.md`. Say that an older gist
  changes from `README.md` the next time it is updated.
- **Media**: none new. `e2e/docs/share-gist.docs.js` reads `files['README.md']` for `gist-readme-brief.png`, so update
  that key. The picture should not change.
- `docs/decisions/gist-storage.md`: record the new name, the rename rule and the reason. `docs/agent-prompting.md` and
  the `stage_gist_files` description name `README.md`; update the description and regenerate the page.

## Affected files

- `src/core/gistLink.js` (new `gistReadmeFileName`), `src/core/gistReadme.js` (recognise a generated README)
- `src/core/gistExtras.js:61`, `:168-181` (collision rule) and its refusal text
- `src/stores/gistPublish.js:96`, `:230`, `:326`, `:347`, `:465-513`
- `src/storage/gistBackend.js` (`readGist`, `GistRead`, `extraFilesOf`)
- `src/ai/tools/gistExtras.js` (tool text)
- The specs under Testing, `docs/sharing.md`, `docs/decisions/gist-storage.md`, `e2e/docs/share-gist.docs.js`

## Proposed fix

1. **Name.** Add `gistReadmeFileName(projectFile)` beside `gistFileName`: the project file's stem plus `.md`. Build it
   from the project file, not the project name, so the two always match and the slug rules (accents, emoji, 60
   characters, fallback `project`) stay in one place. `phone-stand.warpcad` and the older `phone-stand.ndjson` both
   give `phone-stand.md`, which sorts before either.
2. **Recognise our own README.** Add `isGeneratedReadme(text)` in `gistReadme.js`: it starts with `# ` and its last
   non-blank line is `FOOTER`. Every version that wrote the footer is recognised; check `git log -S` for older wording.
3. **Find the README on read.** In `readGist`, look for a generated README under `<stem>-readme.md`, `<stem>.md`, then
   `README.md`. `<stem>` is the gist's current project file. Return its **name** as `readmeFile` (or `null`) and read
   the **Files** line from it. Its text still never leaves the module.
4. **Update removes the old one.** If `remote.readmeFile` differs from the new name and is not a file being written, set
   it to `null` in the same `updateGist` call. This covers gists that still hold `README.md`, and renamed projects. A
   `README.md` without the footer is a person's own file, so leave it alone.
5. **Never overwrite someone's file.** Use `<stem>-readme.md` when `<stem>.md` is already a staged note, or is a file in
   the gist that WarpCad did not generate.
6. **Staging.** Refuse a new staged note that would be named `<stem>.md`. Keep refusing `README.md` in any letter case.
   Do not drop a note already stored under that name on load; rule 5 handles it.
7. Do not rewrite old gists in the background. Each one changes on its next Update.

Out of scope, and accepted:

- Two projects with the same name, or with names that leave no slug (only emoji or only Hebrew, say, which give
  `project.md`), still look alike.
- An extra file that sorts earlier, such as `bracket.stl` beside `phone-stand.md`, becomes the gist's title. A title
  like that still differs from project to project.

## Effort

M

## Testing

1. **Real GitHub, before building**: one secret gist with `phone-stand.md` and `phone-stand.warpcad`. Confirm its title,
   and that GitHub renders the Markdown. Delete it and list its id in the commit message. Follow `testing-045`'s rules;
   if its permission no longer holds, log the check in `TODO/OWNER.md` and go on.
2. **Unit**:
   - `gistLink.spec.js`: `.warpcad`, `.ndjson`, accents, emoji only (`project.md`), a 60-character slug, and a project
     titled *README* (`readme.md`).
   - `gistReadme.spec.js`: `isGeneratedReadme` for the placeholder, a full README, a person's README and an empty file.
   - `gistBackend.spec.js`: `readmeFile` and `extraFiles` from each of the three names, and `null` for a person's README.
   - `gistExtras.spec.js` (core and tool): the new refusal, and a stored `<stem>.md` note surviving a load.
   - `useGistPublish.spec.js`: create and both writes use the slug; updating a `README.md` gist removes it and still
     removes an unstaged extra; a rename removes the old README; a person's `README.md` is left; the rule 5 fallback; a
     legacy `.ndjson` gist keeps its project file; *README* as a title (`README.md` removed, `readme.md` written).
   - Update the key in `fileMenu.spec.js` and `ShareGistGroup.spec.js`.
3. **E2E** (both navigate to `/`): `e2e/gist-share.e2e.js` and `e2e/gist-save-as.e2e.js` expect the new names. Add to
   `gist-share`: publish two projects and expect two different README names; update a seeded `README.md` gist and expect
   only the new one. The specs' existing viewports and all three engines (persistence path), by the rotating pair. No new
   snapshot, because nothing in the app looks different.
4. **`TODO/ACCEPTANCE.md`**: scenario 30.
5. **Closed findings to re-run**: `io-020` (a rename leaves no stray file), `io-019` and `io-038` (merge before update),
   `io-040` (Update removes only its own extras), `io-035` (a `.ndjson` gist keeps its file).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

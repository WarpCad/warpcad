---
title: A received project file can name one of your own gists or snippets as its Save target
category: io
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> Shipped 2026-12-18 as proposed, with these differences. `gist.rememberRevision` was session memory, so the
> proof is a new persisted list of ids (`src/storage/writtenTargets.js`, `localStorage`), for snippets too.
> The question is asked by the publishers themselves (`stores/targetConfirm.js`,
> `WriteTargetDialog.vue`), so the File menu and the Share sheet share it, and before any merge, so Cancel
> changes nothing. **Stop sharing** now reads the remote first and deletes neither a different project's copy
> nor one whose project does not read. Limits are recorded in `docs/decisions/gist-storage.md`.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

The project file carries `merge.gist = { id, owner, lastRevision, public }`, and the app treats the project as "published
from this account" whenever `owner` equals the connected login (`gistPublish.js:164`). `owner` is file data, checked for
shape only (`gistField.js:57-66`). So a file can claim to be any gist of the person who opens it.

- **Attacker:** anyone who knows one of the victim's gists. For a public gist the id, login and head revision come from
  an anonymous `GET /gists/<id>`. **Entry point:** the victim opens the attacker's `.warpcad` file (File → Open, or a
  merge whose `gist` register is newer). **Impact:** **File ▾ → Save to gist** runs `update()` at once, with no dialog,
  and replaces the victim's gist with the attacker's project; **Stop sharing** deletes it. People holding the gist link
  get the attacker's geometry under the victim's name. An overwrite can be recovered from gist revisions; a delete cannot.

Why nothing stops it: the only different-project check is inside the merge, and the merge runs only when
`remote.revision !== current.lastRevision` (`gistPublish.js:542`). A forged field with the current head revision skips
it and goes to `updateGist` (`:622`). `stop()` (`:650-662`) has no check at all. Snippets have the same shape
(`snippetPublish.js:108`, where a `null` owner on both sides also counts as owned, `:276`, `:349`).

Confirmed 2026-12-18 with the real gist, publish, persistence and document stores over a fake GitHub backend (scratch
script, not committed): after opening the forged file `published` and `canUpdate` were true, `update()` returned ok and
the victim's gist held the attacker's project id, and `stop()` deleted it. Not run: the variant where the revision does
not match and the attacker copies `merge.project` from the public gist so the merge accepts it.

## Affected files

- `src/core/gistField.js:57-66`, `src/core/snippetField.js`
- `src/stores/gistPublish.js:164`, `:525-560`, `:612-665`; `src/stores/snippetPublish.js:108`, `:276`, `:349`
- `src/stores/fileMenu.js:557-590` (Save to gist saves at once)
- `src/stores/gist.js` (`rememberRevision` / `wroteRevision`: what this browser has written)
- `docs/decisions/gist-storage.md:81-84`

## Proposed fix

The field is a claim until this browser has proof. `gist.rememberRevision` already records the gists this browser has
written; use it as the proof.

**Decided 2026-12-18 (owner): ask once.** The first time this browser writes to a gist or snippet that a received file
claims (Update or Stop, for an id it has never written), it shows a confirmation that names the remote gist's own title
and last-updated date ("This project says it is your gist *Bracket*, last updated 3 Dec. Update it with this project?").
After one confirmed write the id is remembered. This keeps the second-device case (`io-017`) working with one extra tap.
Offered and not chosen: refusing an unproven field (offer Publish as new), and leaving it with the limit recorded in
`docs/decisions/gist-storage.md`.

Also, before every write and before a delete, compare the remote project file's project id with the open project's,
not only on the merge path. That alone stops the forged-revision case for a secret gist.

## Interaction model

- **Precondition:** the open project names a gist or snippet owned by the connected account that this browser has never
  written. **Trigger:** Save to gist / Update / Stop sharing. **Feedback:** a `BaseDialog` naming the remote title and
  date, with Update (or Stop) and Cancel.
- **Placement / Selection response / Selection count:** n/a. **Small-screen behavior:** same dialog, buttons at tap size.

## Documentation

`docs/sharing.md`: one paragraph and one still of the confirmation, from an `e2e/docs/` shot.

## Effort

M

## Testing

- Unit: `gistPublish.spec.js` and `snippetPublish.spec.js`: a loaded field for an unwritten id asks first; a different
  remote project id is refused on Update and on Stop; a remembered id does not ask.
- E2E at `/`: `e2e/gist-share.e2e.js` and `e2e/gitlab-share.e2e.js` (mocked backends) open a forged file and assert no
  PATCH or DELETE before the confirmation. All three engines and viewports, with a snapshot of the dialog.
- **Acceptance scenarios:** 30. **Closed findings to re-run:** `io-017`, `io-019`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---
title: Answer the owner items that a service query or a published source settles
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from an owner-queue read at the owner's request
depends: []
status: open
---

## Problem

Some `TODO/OWNER.md` items ask the owner to look up a fact that an agent can read itself.

## Affected files

- `TODO/OWNER.md`, `TODO/VERIFY.md`
- New `TODO/FIND-…` files for any failure

## Proposed fix

| Item | Route |
|---|---|
| M13 | The Sentry connector: the release named by the latest tagged commit exists, and a recent issue's stack trace shows source file names. Read only |
| K1 | GitHub's published Git LFS billing page; correct `docs/decisions/hosting.md` if the figures differ |
| M20, M21 | Compare the Pi board and camera recipes with Raspberry Pi's published mechanical drawings, dimension by dimension, with tolerances stated |
| X6 (dimensions only) | Compare the phone stand-in's plateau with Apple's published dimensional drawing. The test fit stays with the owner |
| Q83, Q85, Q86 (Q82 closed by `testing-056`) | Check each Pi accessory question against the V1 source and the part's drawing; attach the facts, and close it only where they leave nothing to decide |
| Q150 | Check the thread pitch tables against the ISO and ASME values from a primary or two independent sources; fix or file any mismatch. The clearance and form choices stay open |

If the Sentry connector is not available to the run, leave M13 and say so. Put no personal or project data in a web
query.

## Effort

M

## Testing

Every item listed is settled, moved or annotated with dated evidence; `npm run roadmap:check` and `npm run spdx` pass.
No acceptance scenario is affected (no product change in this task).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

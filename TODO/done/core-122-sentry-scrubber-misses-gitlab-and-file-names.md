---
title: Error reports can carry GitLab snippet links, repository paths and file names
category: core
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

`src/core/errorReporting.js` drops breadcrumbs that name a gist (`GIST_PATH_PATTERN`, `:28`), but it was not extended when
`io-044` and `io-045` added GitLab, and it never covered the hosted repository. Run against the real `scrubBreadcrumb`,
both of these pass unchanged:

- `https://gitlab.com/api/v4/snippets/4901234/files/HEAD/acme-secret-hinge.warpcad/raw` (`rawFileUrl()` in
  `src/storage/gitlabSnippetBackend.js`)
- `https://api.github.com/repos/acme/private-cad/contents/parts/secret-hinge.warpcad` (`contentsUrl()` in
  `src/storage/hostedBackend.js`)

Also: `KEY_PATTERN` (`:20`) has no GitLab `glpat-` shape and `SECRET_HEADERS` (`:30`) has no `private-token`. Only
double-quoted text is redacted from exceptions, so an absolute path such as `/Users/jane/Documents/WarpCad/x.warpcad`
passes.

- **Attacker:** anyone who can read the Sentry project, or a breach of it. **Entry point:** any error sent after such a
  request. **Impact:** project names, repository names and possibly an account name leave the device, against the rule
  that they never do.

Not confirmed: that a native file error (`src/native/files.js`, `call()`) reaches Sentry uncaught. A spec that rejects
`plugin:fs|*` at each call site would settle it. No token was seen reaching an event.

## Affected files

- `src/core/errorReporting.js`, `src/core/errorReporting.spec.js`

## Proposed fix

Stop listing what to drop. Reduce every breadcrumb URL to its origin plus a fixed route label, so a new backend is safe by
default. Add the GitLab token shape and header. Redact absolute paths and `*.warpcad` / `*.ndjson` names in exception text.

## Interaction model

n/a: no control is added or changed.

## Documentation

`docs/privacy.md`: check its statement about error reports still matches. Update `docs/decisions/error-reporting.md`.

## Effort

S

## Testing

Unit only: a spec that feeds each storage client's real URLs through the scrubber and fails for a new client until it is
covered; token, header and path cases. No e2e.

**Acceptance scenarios:** none. **Closed findings to re-run:** `core-082`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

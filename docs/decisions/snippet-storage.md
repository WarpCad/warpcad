# Other places to store and share a project with a narrow token

Status: **proposed** (2026-12-05). GitLab snippets are accepted for building (`io-044`, `io-045`).
No GitLab write has been made with a real token yet; see "Not yet measured".

The bar is what [`gist-storage.md`](gist-storage.md) set: a static page calls the service from the
browser (so it must allow CORS), the person pastes a token that cannot do much else, and a link can
be opened without an account.

## Decision

Add **GitLab.com personal snippets** as a second share target beside GitHub gists. Accept only a
**fine-grained personal access token** with the user **Snippet** permission (create, read, update,
delete). A legacy token needs the `api` scope to write, which is full read and write access to the
account, so it is refused.

The difference that matters to a person: **GitLab has no unlisted snippet.**

| Snippet visibility | Who can open the link | Listed publicly |
|---|---|---|
| Private (default) | Only the owner, signed in or with their token | No |
| Public | Anyone, no account | Yes, in GitLab's Explore |

A secret gist is "anyone with the link". GitLab cannot do that. A private snippet works for saving
and moving between your own devices; a share link needs a public snippet, chosen with an explicit
tick. `internal` is not available on GitLab.com.

## Measured 2026-12-05 (anonymous requests to gitlab.com, `Origin: https://example.com`)

| Question | Result |
|---|---|
| CORS preflight for `POST /api/v4/snippets`, `PUT` and `DELETE /api/v4/snippets/:id` with `PRIVATE-TOKEN` | 200, `access-control-allow-origin: *` |
| Anonymous `GET /api/v4/snippets/:id` of a public snippet | 200, CORS `*`. Fields include `visibility`, `files[].path`, `updated_at` |
| Anonymous `GET /api/v4/snippets/:id/files/HEAD/:path/raw` | 200, CORS `*`. `main` also answered; `master` was 404, so use `HEAD` |
| `https://gitlab.com/-/snippets/:id/raw` | 200 but **no CORS header**. The app must read through the API; `files[].raw_url` is this kind of address and cannot be fetched |
| Anonymous `GET /api/v4/snippets/public` | 401 |
| `ratelimit-limit` on anonymous reads | 500 |
| Revision id on the raw file read | None seen: no `x-gitlab-commit-id` header, although CORS would expose it |

## From GitLab's documentation (read 2026-12-05, not exercised)

- Fine-grained tokens: beta in 18.10, generally available in 19.2, Free tier included. Default and
  maximum lifetime 365 days (administrators can change the maximum).
- The REST permission table lists, at the **User** boundary: `POST /snippets`, `GET /snippets`,
  `GET /snippets/:id`, `GET /snippets/:id/files/:ref/:file_path/raw`, `PUT /snippets/:id`,
  `DELETE /snippets/:id`.
- Up to 10 files in a snippet. Multi-file updates use `files[]` with an `action` of `create`,
  `update`, `delete` or `move`.
- Each save is a git commit, but the Snippets API has no endpoint that lists revisions.
- Snippet creation is limited to 300 an hour for each user.

## Not yet measured (needs a throwaway fine-grained token)

1. Do create, update and delete succeed with only the Snippet permission, and does a repository
   write fail?
2. A probe that proves the permission and writes nothing (the gist equivalent is
   `POST /gists` with no files).
3. Which call gives the account name and the expiry date, and does it need another permission?
4. What does `PUT` return, and can a write made by another device be detected? With no revision
   list, the `io-038` parent check has no direct equivalent.
5. The size at which a file read is cut or refused on GitLab.com.
6. How long a deleted or updated public snippet keeps being served from a cache.

## Options compared

| Service | Narrow token | Browser CORS | Link without an account | Verdict |
|---|---|---|---|---|
| **GitHub gist** (shipped) | Fine-grained, Gists only | Yes | Yes, unlisted | Stays the default |
| **GitLab snippet** | Fine-grained, user Snippet | Yes (measured) | Public snippets only | **Build** |
| **Bitbucket Cloud snippet** | API token with `read:`, `write:`, `delete:snippet:bitbucket` | Preflight `*` (measured) | Public snippets (unverified) | Later, if asked. Snippets belong to a workspace, and the token may need the account email beside it |
| **Codeberg / Forgejo / Gitea repository file** | Forgejo 15 can limit a token to chosen repositories | Yes on codeberg.org and gitea.com (measured) | Public repositories | Best next candidate, as another **hosted save** (`io-002`) host. No snippet API was found |
| **Hugging Face dataset repository** | Fine-grained, one repository | Origin reflected (measured) | Public repositories | Technically fits; the audience does not |
| **SourceHut paste** | Scoped tokens | Preflight carried no CORS headers (measured) | Not assessed | Rejected: a browser cannot send the token |
| **Gitee** | Not assessed | Preflight gave no usable answer | Not assessed | Not assessed |
| **Dropbox, Google Drive** | OAuth app scopes, not a pasted token | Not measured | Share links | Rejected for this approach: needs a registered OAuth app |
| **WebDAV (Nextcloud and others)** | App passwords are not narrow | Not measured | Server dependent | Rejected for this approach |

Self-managed GitLab and self-hosted Forgejo are out of scope. The content security policy names
each host it may call and allows no wildcard (`e2e/csp.e2e.js`), so a host the person types in
cannot be reached by a static build.

## Sources

- <https://docs.gitlab.com/api/snippets/>
- <https://docs.gitlab.com/user/snippets/>
- <https://docs.gitlab.com/auth/tokens/fine_grained_access_tokens/>
- <https://docs.gitlab.com/auth/tokens/fine_grained_access_tokens_rest/>
- <https://docs.gitlab.com/security/tokens/access_token_scopes/>
- <https://developer.atlassian.com/cloud/bitbucket/rest/api-group-snippets/>
- <https://forgejo.codeberg.page/docs/latest/user/token-scope/>
- <https://huggingface.co/docs/hub/security-tokens>
- <https://docs.sourcehut.org/paste.sr.ht>

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

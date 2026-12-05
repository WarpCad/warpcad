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

## How the client is built while those are open (`io-044`, 2026-12-05)

`src/storage/gitlabSnippetBackend.js` is built against GitLab's documented behaviour and the fake in
`e2e/support/fakeGitlabApi.js`. What is not yet measured is written as assumptions A1 to A8 in the
module comment (A1 to A6 cover the open items above, A7 and A8 are rate limits and redirects), so a
real token that disagrees should fail one named assumption, not the whole client. `TODO/OWNER.md`
K8 asks for that token. GitLab's REST permission table (read 2026-12-05, not exercised) lists
**User: Read** for `GET /user` and **Personal Access Token: Read** for
`GET /personal_access_tokens/self`, both separate from the Snippet permissions, so a token with only
those is expected to get 403 from both.

- **Items 1 and 3 (A1):** `GET /api/v4/personal_access_tokens/self` tells a legacy token by its
  `scopes`. Any legacy scope at all is refused, not only `api`. A fine-grained token that may not
  read itself (403) is accepted, and its expiry is then unknown.
- **Item 2 (A2):** the write probe is `POST /api/v4/snippets` with an empty body. A 400 (a missing
  field) means the token may create snippets, and nothing is created. A 403 means it may not.
- **Item 3 (A3):** `GET /api/v4/user` gives the username; a 403 leaves it unknown rather than
  failing the check.
- **Item 4 (A4):** `POST` and `PUT` answer the snippet's JSON with a new `updated_at`.
- **Item 5 (A5):** the client caps a read at `io-016`'s limit on `Content-Length` and on the bytes,
  whatever GitLab does.
- **Item 6 (A6):** authenticated reads are assumed not to be served stale from a cache.
- **Rate limits (A7):** a limit answers 429 with `Retry-After` or `RateLimit-Reset`.
- **No redirects (A8):** no API call the client makes, the raw file read included, is assumed to
  answer with a redirect. GitLab documents none, and none has been measured. Every request, anonymous
  reads included, is sent with `redirect: 'manual'`, and a redirect answer fails as `untrusted-host`
  without being followed. A browser drops `Authorization` on a cross-origin redirect but re-sends a
  custom header, so following one could hand the `PRIVATE-TOKEN` to another origin. If GitLab does
  redirect a call, that call fails safely and the client needs a change. It does not fall back to
  following.

### Stale writes, and the window left

There is no revision list and `PUT` has no precondition. `updateSnippet` takes the `updated_at` and
project text this device last wrote or read. It re-reads the snippet with the token and writes
nothing when either differs: it returns the current read, the caller merges onto it, and calls
again with that read as the base.

The window this leaves: **a write by another device that lands between the re-read and the `PUT`**
is overwritten without notice. It spans the rest of the re-read (the raw file) and the write itself,
so a large project or a slow link widens it; its length has not been measured. A gist update can
also replace such a write, but there the app notices afterwards: the write's own answer names the
parent revision (`io-038`), and the app merges and writes again. A snippet write answers with no
revision to check. If A6 is wrong and an authenticated read can be served from a cache, the window
grows to the cache's lifetime. Measuring item 6 settles that. A change to another file only (a
README) is expected to move `updated_at` too, and would then be reported as stale.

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

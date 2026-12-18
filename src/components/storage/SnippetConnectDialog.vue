<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * **Connect GitLab for snippets** — the GitLab token dialog (`TODO/io-045`;
 * `docs/decisions/snippet-storage.md`). Opened from **File ▾ → Connect GitLab for snippets…**
 * (`snippet-connect-open`), from the Save-as-snippet dialog's connect step and from the Share
 * sheet's GitLab group; all set `snippetMenu.connectOpen`.
 *
 * ## What it asks for
 *
 * A **fine-grained personal access token** with only the user **Snippet** permission. A legacy token
 * is refused (it would need the `api` scope, full access to the account), and the dialog says so in
 * `snippetMessages.js`'s words. It is a separate credential from the gist and repository tokens.
 *
 * ## Credential rules and layout
 *
 * All in `TokenConnectDialog.vue` (`TODO/ui-187`), shared with the GitHub dialog. This file is the
 * GitLab description and the words only it has.
 *
 * ## No username, no expiry
 *
 * GitLab may not tell a fine-grained token its account or expiry (`validateSnippetToken` answers
 * `null`). The connected view then reads *Connected to GitLab* and *no expiry date reported*.
 */
import { useSnippetMenuStore } from '../../stores/snippetMenu.js'
import { useSnippetStore } from '../../stores/snippet.js'
import TokenConnectDialog from './TokenConnectDialog.vue'

/** What this dialog says about GitLab. @type {import('./TokenConnectDialog.vue').TokenProvider} */
const PROVIDER = Object.freeze({
  id: 'snippet',
  service: 'GitLab',
  noun: 'snippets',
  helpTopic: 'snippet',
  /** GitLab's personal access token page. */
  tokenPage: 'https://gitlab.com/-/user_settings/personal_access_tokens',
  tokenPageTestid: 'snippet-connect-gitlab-link',
  revokeVerb: 'revoke',
})

const menu = useSnippetMenuStore()
const snippet = useSnippetStore()
</script>

<template>
  <TokenConnectDialog :provider="PROVIDER" :store="snippet" :open="menu.connectOpen" @close="menu.closeConnect()">
    <template #help="{ place }">
      <p>
        Create a <strong>fine-grained</strong> token with only the user <strong>Snippet</strong> permission
        (create, read, update and delete). Copy it and paste it above.
      </p>
      <p>A legacy token is refused: to write snippets it would need full access to your account.</p>
      <p>
        This token can create, change and delete any of your snippets. It is kept {{ place }} only,
        sent only to <code>gitlab.com</code>, and is separate from your GitHub tokens.
      </p>
    </template>

    <template #status="{ expiry }">
      <p class="token-connect__connected">
        <template v-if="snippet.username !== null">
          Connected as <strong data-testid="snippet-connect-username">{{ snippet.username }}</strong>
        </template>
        <template v-else>Connected to GitLab</template>
      </p>
      <p class="token-connect__meta" data-testid="snippet-connect-kind">Fine-grained token · {{ expiry }}</p>
      <p v-if="snippet.username === null" class="token-connect__meta" data-testid="snippet-connect-no-username">
        This token may not read your account name, so WarpCad doesn't show it. Saving still works.
      </p>
    </template>
  </TokenConnectDialog>
</template>

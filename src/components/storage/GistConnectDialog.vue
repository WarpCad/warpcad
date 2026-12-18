<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * **Connect GitHub for short links** — the gist token dialog (`TODO/io-017`, Stage 2;
 * `docs/decisions/gist-storage.md`). Opened from **File ▾ → Connect GitHub for gists…**
 * (`gist-connect-open`) and from the Share sheet's gist group; both set
 * `fileMenu.gistConnectOpen`.
 *
 * ## What it asks for
 *
 * The recommended token is **fine-grained, no repository access, only Gists: Read and write**
 * (it cannot reach a repository; GitHub answers 403). A **classic** token with only the `gist`
 * box ticked is the plainly worded fallback. Neither can be limited to one gist, and the dialog
 * says so. It is a separate credential from the repository token (`ConnectDialog.vue`): a person
 * may hold both, and each is removed on its own.
 *
 * ## Credential rules and layout
 *
 * All in `TokenConnectDialog.vue` (`TODO/ui-187`), shared with the GitLab dialog: an uncontrolled
 * password field, fixed wording from `gistMessages.js` through the store, **Disconnect really
 * deletes** (the repository token is untouched), a bottom sheet on a phone. This file is the GitHub
 * description and the words only it has.
 */
import { computed } from 'vue'

import { BROADER_THAN_NEEDED_MESSAGE } from '../../core/gistMessages.js'
import { useFileMenuStore } from '../../stores/fileMenu.js'
import { useGistStore } from '../../stores/gist.js'
import TokenConnectDialog from './TokenConnectDialog.vue'

/** What this dialog says about GitHub. @type {import('./TokenConnectDialog.vue').TokenProvider} */
const PROVIDER = Object.freeze({
  id: 'gist',
  service: 'GitHub',
  noun: 'short links',
  helpTopic: 'gist',
  /** GitHub's page for a new fine-grained token. */
  tokenPage: 'https://github.com/settings/personal-access-tokens/new',
  tokenPageTestid: 'gist-connect-github-link',
  revokeVerb: 'delete',
})

const menu = useFileMenuStore()
const gist = useGistStore()

const kindText = computed(() => {
  if (gist.tokenKind === 'fine-grained') return 'Fine-grained token'
  if (gist.tokenKind === 'classic') return 'Classic token'
  return 'Token'
})
</script>

<template>
  <TokenConnectDialog :provider="PROVIDER" :store="gist" :open="menu.gistConnectOpen" @close="menu.closeGistConnect()">
    <template #help="{ place }">
      <p>
        Create a fine-grained token with no repository access and only
        <strong>Gists: Read and write</strong>. Copy it and paste it above.
      </p>
      <p>Or use a classic token with only the <strong>gist</strong> box ticked.</p>
      <p>
        GitHub can't limit a token to one gist: this one can create, change and delete any of your
        gists. It can't reach your repositories. It is kept {{ place }} only, sent only to
        <code>api.github.com</code>, and is separate from a repository token.
      </p>
    </template>

    <template #status="{ expiry }">
      <p class="token-connect__connected">
        Connected as <strong data-testid="gist-connect-login">{{ gist.login }}</strong>
      </p>
      <p class="token-connect__meta" data-testid="gist-connect-kind">{{ kindText }} · {{ expiry }}</p>
    </template>

    <template #warning>
      <p v-if="gist.broaderThanNeeded" class="token-connect__warning" role="alert" data-testid="gist-connect-warning">
        {{ BROADER_THAN_NEEDED_MESSAGE }}
      </p>
    </template>
  </TokenConnectDialog>
</template>

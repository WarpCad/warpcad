<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * **Connect an agent** (`TODO/ai-058`): the three steps from "WarpCad found a local MCP host" to
 * an agent working on the open project, shown in the Assistant panel on a local copy (`npm start`,
 * `npm run dev`) and in the native app alike.
 *
 * - Precondition: the live bridge found a host (`chat.bridge` is not `unavailable`); the parent
 *   decides when to mount it (`stores/connectCard.js`).
 * - Trigger: none to show it. **Enable access** (the lease), **Copy setup command**, **Copy
 *   starter prompt**; **Not now** hides it for the session.
 * - Feedback: each step ticks; the lease shows its countdown; **Waiting for an agent…** until the
 *   first call arrives, then the parent swaps the card for the **MCP agent · connected** chip.
 *
 * Discovery never enables anything: access stays off until **Enable access** is pressed.
 */
import { computed, ref } from 'vue'

import { liveEndpointUrl } from '../../ai/bridge/protocol.js'
import { STARTER_CLAUDE_CODE, STARTER_OTHER_AGENT, claudeMcpAddLine } from '../../ai/mcpPrompts.js'
import { browserEngine, nativeLiveHost, useLiveBridge } from '../../composables/useLiveBridge.js'
import { loopbackClaudeCodeCommand } from '../../native/mcp.js'
import { useAiChatStore } from '../../stores/aiChat.js'
import BaseButton from '../controls/BaseButton.vue'
import StarterCopy from './StarterCopy.vue'

defineProps({
  /** Show **Not now**. */
  dismissible: { type: Boolean, default: true },
})
const emit = defineEmits(['dismiss'])

const chat = useAiChatStore()
const bridge = useLiveBridge()
const native = nativeLiveHost()
const lease = ref(/** @type {'15m' | '1h' | 'tab' | 'unlimited'} */ ('15m'))
const engine = browserEngine()

const accessEnabled = computed(() => chat.bridge === 'enabled' || chat.bridge === 'connected' || chat.bridge === 'paused')

/** The address the setup line registers: this page's own server, or the native app's once it listens. */
const setupCommand = computed(() => {
  if (native) return loopbackClaudeCodeCommand(chat.nativeMcp)
  return claudeMcpAddLine(typeof window === 'undefined' ? liveEndpointUrl({ protocol: 'http:', port: '5183' }) : liveEndpointUrl(window.location))
})

const countdown = computed(() => {
  if (!accessEnabled.value) return 'Access is off.'
  return chat.bridgeExpiresAt === null ? 'Access is on until you turn it off.' : `Access is on until ${new Date(chat.bridgeExpiresAt).toLocaleTimeString()}.`
})

const engineNote = computed(() => {
  if (native) return ''
  if (engine === 'chromium') return 'Chrome and Edge may ask to let this page reach devices on your local network. If they do, choose Allow.'
  return ''
})
</script>

<template>
  <section class="card" aria-label="Connect an agent" data-testid="ai-connect-card" :data-access="accessEnabled ? 'on' : 'off'">
    <h3 class="card__title">Connect an agent</h3>
    <p class="card__text">WarpCad found a local MCP server. Let Claude Code (or another MCP agent on this {{ native ? 'device' : 'computer' }}) work on the open project in three steps.</p>
    <ol class="card__steps">
      <li class="card__step" :data-done="accessEnabled ? 'true' : 'false'" data-testid="ai-card-step-access">
        <strong>1. Enable access</strong>
        <div class="card__row">
          <select v-model="lease" class="card__select" aria-label="Allow local MCP access for" data-testid="ai-card-lease">
            <option value="15m">15 minutes</option>
            <option value="1h">1 hour</option>
            <option value="tab">{{ native ? 'Until the app closes' : 'This tab' }}</option>
            <option value="unlimited">Until turned off</option>
          </select>
          <BaseButton variant="primary" data-testid="ai-card-enable" @click="bridge.setAccess(lease)">{{ accessEnabled ? 'Update access' : 'Enable access' }}</BaseButton>
          <BaseButton v-if="accessEnabled" data-testid="ai-card-disable" @click="bridge.setAccess('off')">Turn off</BaseButton>
        </div>
        <span class="card__note" data-testid="ai-card-countdown">{{ countdown }}</span>
      </li>
      <li class="card__step" data-testid="ai-card-step-setup">
        <strong>2. Copy setup command</strong>
        <span class="card__note">Paste it into a terminal once per computer, then start Claude Code.</span>
        <pre v-if="setupCommand" class="card__command" data-testid="ai-card-setup-command">{{ setupCommand }}</pre>
        <span v-else class="card__note" data-testid="ai-card-setup-pending">The address appears here once access is on.</span>
        <StarterCopy v-if="setupCommand" :text="setupCommand" label="Copy setup command" testid="ai-card-copy-setup" />
      </li>
      <li class="card__step" data-testid="ai-card-step-prompt">
        <strong>3. Copy starter prompt</strong>
        <span class="card__note">Paste it as your first message. A plain request also works with clients that read the server’s instructions.</span>
        <div class="card__row">
          <StarterCopy :text="STARTER_CLAUDE_CODE" label="Copy for Claude Code" testid="ai-card-copy-starter" />
          <StarterCopy :text="STARTER_OTHER_AGENT" label="Copy for another agent" testid="ai-card-copy-starter-other" />
        </div>
      </li>
    </ol>
    <p v-if="accessEnabled" class="card__status" role="status" data-testid="ai-card-waiting">Waiting for an agent…</p>
    <p v-if="engineNote" class="card__note" role="note" data-testid="ai-card-engine-note">{{ engineNote }}</p>
    <div v-if="dismissible" class="card__row card__row--end">
      <BaseButton data-testid="ai-card-dismiss" @click="emit('dismiss')">Not now</BaseButton>
    </div>
  </section>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4h);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--text-1);
}

.card__title {
  margin: 0;
  font-size: var(--text-size-lg);
}

.card__text,
.card__status {
  margin: 0;
  font-size: var(--text-size-md);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.card__status {
  color: var(--accent);
}

.card__steps {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}

.card__step {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.card__step[data-done='true'] > strong::after {
  content: ' ✓';
  color: var(--accent);
}

.card__note {
  font-size: var(--text-size-sm);
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.card__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  align-items: center;
}

.card__row--end {
  justify-content: flex-end;
}

/* 16px: iOS zooms the page on focus of anything smaller. */
.card__select {
  min-height: var(--tap);
  box-sizing: border-box;
  padding: 0 var(--space-4h);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-0);
  color: var(--text-1);
  font-family: inherit;
  font-size: var(--text-size-xl);
}

.card__command {
  margin: 0;
  padding: var(--space-4h);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-0);
  font-size: var(--text-size-sm);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: all;
}

/* Stacked on a phone: each button is a full-width tap target. */
@media (max-width: 479px) {
  .card__row {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>

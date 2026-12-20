<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The header's **Assistant** button (`TODO/ai-004`). Always present — never gated on a
 * selection, a key or anything else. Pressing it opens the chat if a key is stored and the key
 * sheet if not, so "how do I connect it" is never a hunt: the button *is* the way in.
 *
 * Its dot (`ConnectionDot`) shows the connection with every sheet closed. At phone width the
 * word gives way to a glyph (the header has ~320 px of budget and the document-bar cluster needs
 * it); the accessible name stays "Assistant" and the tap target stays 44 px.
 */
import BaseButton from '../controls/BaseButton.vue'
import ConnectionDot from '../display/ConnectionDot.vue'
import { useAssistantStore } from '../../stores/assistant.js'

const assistant = useAssistantStore()
</script>

<template>
  <BaseButton
    class="assistant-button header-button header-button--assistant header-button--icon-compact"
    data-testid="assistant-button"
    :aria-label="`Assistant — ${assistant.statusText}`"
    title="Assistant"
    @click="assistant.open()"
  >
    <span class="assistant-button__glyph" aria-hidden="true">✦</span>
    <span class="assistant-button__label visually-hidden-compact">Assistant</span>
    <span v-if="assistant.dotState !== 'none'" class="assistant-button__badge">
      <ConnectionDot :state="assistant.dotState" testid="assistant-dot" />
    </span>
  </BaseButton>
</template>

<style scoped>
.base-button.assistant-button {
  position: relative;
  flex: none;
  /* A whole-pixel width (`header-button.css`), and the same width with or without the dot: the dot is a corner badge
     (like the File button's), not a flex child. A content-sized button had a fractional width,
     which put every header control to its left on a fractional x and made the docs stills'
     1px edges flicker between runs; it would also have shifted them whenever a key was saved.
     A style with a wider typeface may grow it. */
  box-sizing: border-box;
  height: var(--tap);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  background: var(--surface-1);
  color: var(--text-2);
  font-size: var(--text-size-md);
  line-height: 1;
}

.base-button.assistant-button:where(:hover) {
  border-color: var(--accent);
  color: var(--accent);
}

.assistant-button__glyph {
  font-size: var(--text-size-title);
}

.assistant-button__badge {
  position: absolute;
  top: 3px;
  right: 3px;
  display: flex;
  /* The ring of surface colour lifts the 14px badge off the button's border. */
  border-radius: var(--radius-round);
  box-shadow: 0 0 0 2px var(--surface-1);
  pointer-events: none;
}

/* Phone, and the narrow header up to 819px (`TODO/ui-169`, `AppView.vue`): the glyph alone. */
@media (max-width: 819px) {
  .base-button.assistant-button {
    width: var(--tap);
  }
}
</style>

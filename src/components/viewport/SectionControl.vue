<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The Section cut's keyboard routes and chip (`TODO/FIND-ui-175`, `ui-183`, `ui-203`). The **Section**
 * button is in the navigation controls' mode row and its panel (`SectionPanel.vue`) opens beside
 * them, both inside `NavigationChrome.vue`; what stays here is what is not a control: **Shift+S**,
 * **Esc** (the cut is a persistent mode on the overlay stack, so a transient overlay takes the first
 * Esc) and the chip at the top of the view that says what is cut, so a cut model is never mistaken
 * for missing geometry. The state is the store's; nothing here touches the document.
 */
import { onBeforeUnmount, onMounted } from 'vue'

import { useOverlayStack } from '../../composables/useOverlayStack.js'
import { useSectionBlocked } from '../../composables/useSectionBlocked.js'
import { shortcutBlocked } from '../../composables/textEntry.js'
import { useSectionViewStore } from '../../stores/sectionView.js'

const props = defineProps({
  /** Disabled while the sketch editor owns the view. */
  disabled: { type: Boolean, default: false },
})

const section = useSectionViewStore()
const blockedReason = useSectionBlocked(() => props.disabled)

useOverlayStack(
  () => section.on,
  () => section.turnOff(),
  { persistent: true },
)

/** @param {KeyboardEvent} event */
function onKeydown(event) {
  if (event.key !== 'S' || !event.shiftKey) return
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented) return
  if (shortcutBlocked(event)) return
  if (!section.on && blockedReason.value) return
  event.preventDefault()
  section.toggle()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <p v-if="section.chip" class="section__chip" data-testid="section-chip" role="status">{{ section.chip }}</p>
</template>

<style scoped>
.section__chip {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  margin: 0;
  padding: var(--space-2) var(--space-5);
  border-radius: var(--radius-pill);
  background: var(--surface-1);
  border: 1px solid var(--accent);
  color: var(--text-1);
  font-size: var(--text-size-sm);
  pointer-events: none;
  z-index: calc(var(--z-canvas-overlay) + 4);
}
</style>

<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * One catalogue section of the labelled Library column (`TODO/ui-084`, extracted from
 * `LibraryPanel.vue`): its heading and its rows, each a {@link LibraryRow}. The sections and their
 * rows come from `src/core/library.js`; this file names no section and no recipe.
 *
 * A `collapsible` section (`TODO/ui-057`: Gears) has its heading as a toggle, closed at first.
 * Which ones are open is the library store's, so a tier change or a closed sheet keeps it.
 */
import { computed } from 'vue'

import LibraryRow from './LibraryRow.vue'
import SectionHeading from '../display/SectionHeading.vue'
import { useLibraryStore } from '../../stores/library.js'

const props = defineProps({
  /** A section of `LIBRARY_SECTIONS`. */
  section: {
    type: /** @type {import('vue').PropType<import('../../core/library.js').LibrarySection>} */ (Object),
    required: true,
  },
})

const library = useLibraryStore()
const open = computed(() => !props.section.collapsible || library.openSections.includes(props.section.id))
</script>

<template>
  <SectionHeading :level="2" class="library__heading" :data-testid="`library-heading-${section.id}`">
    <button
      v-if="section.collapsible"
      type="button"
      class="library__section-fold"
      :data-testid="`library-section-toggle-${section.id}`"
      :aria-expanded="open"
      @click="library.toggleSection(section.id)"
    >
      <span class="library__fold-chevron" aria-hidden="true">{{ open ? '▾' : '▸' }}</span>
      {{ section.title }}
      <span class="library__fold-count">{{ section.rows.length }}</span>
    </button>
    <template v-else>{{ section.title }}</template>
  </SectionHeading>
  <!-- The primitives list keeps the bare `library-rows` id it has had since ui-010: a dozen
       existing specs open the panel by waiting on it, and renaming it would be churn with no
       reader-facing gain. Every other section is `library-rows-<id>`. -->
  <ul v-show="open" class="library__rows" :data-testid="section.id === 'primitive' ? 'library-rows' : `library-rows-${section.id}`">
    <LibraryRow v-for="row in section.rows" :key="row.op" :row="row" />
  </ul>
</template>

<style scoped>
/* A section heading that is not the first one needs room above it, or the two
   lists read as one long list with a word in the middle. Both elements carry this
   component's scope, so the rule holds across one section's list and the next's heading. */
.library__rows + .library__heading {
  margin-top: 14px;
}

/* A closed section's hidden list still separates the headings around it. */
.library__rows[style*='display: none'] + .library__heading {
  margin-top: 0;
}

.library__section-fold {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  min-height: var(--tap);
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  text-align: left;
  cursor: pointer;
}

.library__section-fold:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.library__fold-count {
  color: var(--text-3);
}

.library__rows {
  display: grid;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>

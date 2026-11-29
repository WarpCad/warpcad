<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * Numbers derived from a part's parameters, read-only, with any warnings about them
 * (`TODO/ui-057`: a gear's pitch, outside and root diameters, centre distance and ratio;
 * `TODO/ui-080`: a thread's minor diameter, lead and triangle count).
 * Every value arrives formatted from `core/`; nothing is worked out here.
 */
import SectionHeading from './SectionHeading.vue'

defineProps({
  readouts: {
    type: /** @type {import('vue').PropType<import('../../core/gear/readouts.js').GearReadouts>} */ (Object),
    required: true,
  },
})
</script>

<template>
  <section class="readouts" data-testid="inspector-readouts">
    <SectionHeading class="readouts__title">Derived sizes</SectionHeading>
    <dl class="readouts__list">
      <template v-for="row in readouts.rows" :key="row.key">
        <dt class="readouts__label">{{ row.label }}</dt>
        <dd class="readouts__value" :data-testid="`${readouts.prefix ?? 'gear'}-readout-${row.key}`">{{ row.value }}</dd>
      </template>
    </dl>
    <p v-for="warning in readouts.warnings" :key="warning" class="readouts__warning" role="status" :data-testid="`${readouts.prefix ?? 'gear'}-readout-warning`">
      {{ warning }}
    </p>
  </section>
</template>

<style scoped>
.readouts {
  margin-top: 10px;
  padding-top: var(--space-4);
  border-top: 1px solid var(--border);
}

.readouts__list {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--space-2) var(--space-4);
  margin: 0;
}

.readouts__label {
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.readouts__value {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--text-size-sm);
  color: var(--text-1);
  text-align: right;
}

.readouts__warning {
  margin: var(--space-4) 0 0;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--warn);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font-size: var(--text-size-xs);
  line-height: 1.4;
}
</style>

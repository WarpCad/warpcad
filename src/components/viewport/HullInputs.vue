<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The inputs of the analysis panel's **Where does it float?** (`TODO/ui-207`): the boat's all-up weight
 * (required, no default, because the tool needs one), fresh or salt water, an optional speed, and
 * **Check**. Enter in a field runs the check. Everything is UI state in `stores/analysisPanel.js`, never
 * the document. Three fields on one row from tablet width up, stacked on a phone.
 */
import { onMounted, ref } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import FieldLabel from '../controls/FieldLabel.vue'
import NumberField from '../controls/NumberField.vue'
import SegmentedToggle from '../controls/SegmentedToggle.vue'
import { useAnalysisPanelStore } from '../../stores/analysisPanel.js'

const panel = useAnalysisPanelStore()
const weight = ref(/** @type {{ focus: () => void } | null} */ (null))

const WATER = [
  { value: 'fresh', label: 'Fresh' },
  { value: 'salt', label: 'Salt' },
]

/** A weight or speed that was typed and is not above zero: shown invalid, never run. */
const notPositive = (/** @type {number | null} */ value) => value !== null && !(value > 0)

onMounted(() => weight.value?.focus())
</script>

<template>
  <form class="hull-inputs" data-testid="analysis-panel-hull-inputs" @submit.prevent="panel.check()">
    <div class="hull-inputs__row">
      <FieldLabel>
        Weight (kg)
        <NumberField ref="weight" v-model="panel.hullInputs.weightKg" nullable submit :step="0.1" :invalid="notPositive(panel.hullInputs.weightKg)" placeholder="all up" data-testid="analysis-panel-hull-weight" />
      </FieldLabel>
      <div class="hull-inputs__field">
        <span class="hull-inputs__caption">Water</span>
        <SegmentedToggle v-model="panel.hullInputs.water" :options="WATER" label="Water" testid="analysis-panel-hull-water" />
      </div>
      <FieldLabel>
        Speed (m/s)
        <NumberField v-model="panel.hullInputs.speedMPerS" nullable submit :step="0.1" :invalid="notPositive(panel.hullInputs.speedMPerS)" placeholder="hull speed" data-testid="analysis-panel-hull-speed" />
      </FieldLabel>
    </div>
    <p class="hull-inputs__hint">One weight at the hull's own centre. For a battery or motor at a place, ask the Assistant.</p>
    <BaseButton type="submit" variant="primary" :disabled="!panel.canCheck" data-testid="analysis-panel-hull-check">Check</BaseButton>
  </form>
</template>

<style scoped>
.hull-inputs {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.hull-inputs__row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-2);
  align-items: end;
}

.hull-inputs__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}

.hull-inputs__caption {
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.hull-inputs__hint {
  margin: 0;
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

@media (max-width: 640px) {
  .hull-inputs__row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

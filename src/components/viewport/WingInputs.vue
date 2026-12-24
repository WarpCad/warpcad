<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The inputs of the analysis panel's **Wing loads** (`TODO/ui-211`): the plane's all-up mass (required), the
 * load factor, the real span when the body is one printed panel (its placeholder is the span the tool would
 * assume), the spar from the project's other bodies, the spar's plastic, and **Check**. Enter in a field runs
 * the check. Everything is UI state in `stores/analysisPanel.js`, never the document.
 */
import { onMounted, ref } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import FieldLabel from '../controls/FieldLabel.vue'
import NumberField from '../controls/NumberField.vue'
import SegmentedToggle from '../controls/SegmentedToggle.vue'
import SelectInput from '../controls/SelectInput.vue'
import { LOAD_FACTOR, useAnalysisPanelStore } from '../../stores/analysisPanel.js'
import { PRINT_MATERIAL_OPTIONS as MATERIALS } from './analysisChoices.js'

const panel = useAnalysisPanelStore()
const mass = ref(/** @type {{ focus: () => void } | null} */ (null))
const inputs = panel.wingInputs

/** A value that was typed and is not above zero: shown invalid, never run. */
const notPositive = (/** @type {number | null} */ value) => value !== null && !(value > 0)

onMounted(() => mass.value?.focus())
</script>

<template>
  <form class="wing-inputs" data-testid="analysis-panel-wing-inputs" @submit.prevent="panel.check()">
    <div class="wing-inputs__row">
      <FieldLabel>
        Mass (kg)
        <NumberField ref="mass" v-model="inputs.massKg" nullable submit :step="0.1" :invalid="notPositive(inputs.massKg)" placeholder="required" data-testid="analysis-panel-wing-mass" />
      </FieldLabel>
      <FieldLabel>
        Load factor (g)
        <NumberField v-model="inputs.loadFactor" submit :min="LOAD_FACTOR.min" :max="LOAD_FACTOR.max" :step="0.5" data-testid="analysis-panel-wing-factor" />
      </FieldLabel>
      <FieldLabel>
        Real span (mm)
        <NumberField v-model="inputs.spanMm" nullable submit :step="10" :invalid="notPositive(inputs.spanMm)" :placeholder="panel.wingDefaultSpanMm === null ? 'tip to tip' : String(panel.wingDefaultSpanMm)" data-testid="analysis-panel-wing-span" />
      </FieldLabel>
    </div>
    <div class="wing-inputs__row wing-inputs__row--spar">
      <FieldLabel>
        Spar
        <SelectInput v-model="inputs.sparId" data-testid="analysis-panel-wing-spar">
          <option value="">None</option>
          <option v-for="spar in panel.wingSpars" :key="spar.id" :value="spar.id">{{ spar.name }}</option>
        </SelectInput>
      </FieldLabel>
      <div v-if="inputs.sparId !== ''" class="wing-inputs__field">
        <span class="wing-inputs__caption">Material</span>
        <SegmentedToggle v-model="inputs.material" :options="MATERIALS" label="Material" testid="analysis-panel-wing-material" />
      </div>
    </div>
    <p class="wing-inputs__hint">The body is read as the right half of the wing. Real span is tip to tip.</p>
    <BaseButton type="submit" variant="primary" :disabled="!panel.canCheck" data-testid="analysis-panel-wing-check">Check</BaseButton>
  </form>
</template>

<style scoped>
.wing-inputs {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.wing-inputs__row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-2);
  align-items: end;
}

.wing-inputs__row--spar {
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
}

.wing-inputs__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}

.wing-inputs__caption {
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.wing-inputs__hint {
  margin: 0;
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

@media (max-width: 640px) {
  .wing-inputs__row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

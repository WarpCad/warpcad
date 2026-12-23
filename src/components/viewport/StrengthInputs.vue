<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The inputs of the analysis panel's **Strength check** (`TODO/ui-208`): how the part is held (clamped at
 * one end, resting on two supports, pushed along its length), which side is held, the load and its
 * direction, a column's ends, whether it holds or hangs over a person, and **Check**. The sides are
 * chosen, never typed: `core/analysis/sidePoint.js` turns them into points on the body. Enter in the
 * load field runs the check. Everything is UI state in `stores/analysisPanel.js`, never the document.
 *
 * Snap-fit, gear tooth and pressure are not offered here; the line under **Held** says to ask the Assistant.
 */
import { computed, onMounted, ref } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import CheckboxRow from '../controls/CheckboxRow.vue'
import FieldLabel from '../controls/FieldLabel.vue'
import NumberField from '../controls/NumberField.vue'
import SegmentedToggle from '../controls/SegmentedToggle.vue'
import SelectInput from '../controls/SelectInput.vue'
import SideChooser from '../controls/SideChooser.vue'
import { useAnalysisPanelStore } from '../../stores/analysisPanel.js'

const panel = useAnalysisPanelStore()
const load = ref(/** @type {{ focus: () => void } | null} */ (null))

const HELD = [
  { value: 'cantilever', label: 'Clamped at one end', title: 'A cantilever: held at one end, loaded at the other' },
  { value: 'beam', label: 'Resting on two supports', title: 'A beam: resting on both ends, loaded midway' },
  { value: 'column', label: 'Pushed along its length', title: 'A column: pushed along its length, standing on one end' },
]

const UNITS = [
  { value: 'N', label: 'N' },
  { value: 'kg', label: 'kg' },
  { value: 'lb', label: 'lb' },
]

const DIRECTIONS = [
  { value: '-z', label: 'Down (\u2212Z)' },
  { value: '+z', label: 'Up (+Z)' },
  { value: '-x', label: 'Towards \u2212X' },
  { value: '+x', label: 'Towards +X' },
  { value: '-y', label: 'Towards \u2212Y' },
  { value: '+y', label: 'Towards +Y' },
]

/** The tool's four end conditions, in words (`END_CONDITIONS` in `core/analysis/loadCases.js`). */
const ENDS = [
  { value: 'pinned-pinned', label: 'Both pinned' },
  { value: 'fixed-free', label: 'Fixed and free' },
  { value: 'fixed-fixed', label: 'Both fixed' },
  { value: 'fixed-pinned', label: 'Fixed and pinned' },
]

const inputs = panel.strengthInputs
const heldLabel = computed(() => (inputs.held === 'beam' ? 'Supports along' : inputs.held === 'column' ? 'Base at' : 'Held at'))

/** A load that was typed and is not above zero: shown invalid, never run. */
const notPositive = (/** @type {number | null} */ value) => value !== null && !(value > 0)

onMounted(() => load.value?.focus())
</script>

<template>
  <form class="strength-inputs" data-testid="analysis-panel-strength-inputs" @submit.prevent="panel.check()">
    <div class="strength-inputs__field">
      <span class="strength-inputs__caption">Held</span>
      <SegmentedToggle v-model="inputs.held" :options="HELD" label="Held" testid="analysis-panel-strength-held" class="strength-inputs__held" />
      <p class="strength-inputs__hint">For a snap-fit, a gear tooth or a pressure part, ask the Assistant.</p>
    </div>
    <div class="strength-inputs__field">
      <span class="strength-inputs__caption">{{ heldLabel }}</span>
      <SideChooser v-if="inputs.held === 'beam'" v-model="inputs.axis" axes :label="heldLabel" testid="analysis-panel-strength-axis" />
      <SideChooser v-else v-model="inputs.side" :label="heldLabel" testid="analysis-panel-strength-side" />
    </div>
    <div class="strength-inputs__row">
      <FieldLabel>
        Load
        <NumberField ref="load" v-model="inputs.load" nullable submit :step="1" :invalid="notPositive(inputs.load)" placeholder="required" data-testid="analysis-panel-strength-load" />
      </FieldLabel>
      <div class="strength-inputs__field">
        <span class="strength-inputs__caption">Unit</span>
        <SegmentedToggle v-model="inputs.unit" :options="UNITS" label="Load unit" testid="analysis-panel-strength-unit" />
      </div>
      <FieldLabel v-if="inputs.held !== 'column'">
        Direction
        <SelectInput v-model="inputs.direction" data-testid="analysis-panel-strength-direction">
          <option v-for="option in DIRECTIONS" :key="option.value" :value="option.value">{{ option.label }}</option>
        </SelectInput>
      </FieldLabel>
      <FieldLabel v-else>
        Ends
        <SelectInput v-model="inputs.endCondition" data-testid="analysis-panel-strength-ends">
          <option value="" disabled>Choose</option>
          <option v-for="option in ENDS" :key="option.value" :value="option.value">{{ option.label }}</option>
        </SelectInput>
      </FieldLabel>
    </div>
    <div class="strength-inputs__checks">
      <CheckboxRow v-model="inputs.holdsPerson" data-testid="analysis-panel-strength-person">Holds a person</CheckboxRow>
      <CheckboxRow v-model="inputs.overhead" data-testid="analysis-panel-strength-overhead">Over a person</CheckboxRow>
    </div>
    <BaseButton type="submit" variant="primary" :disabled="!panel.canCheck" data-testid="analysis-panel-strength-check">Check</BaseButton>
  </form>
</template>

<style scoped>
.strength-inputs {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.strength-inputs__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.3fr);
  gap: var(--space-2);
  align-items: end;
}

.strength-inputs__checks {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-4);
}

.strength-inputs__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}

.strength-inputs__caption {
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.strength-inputs__hint {
  margin: 0;
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

/* Three long choices: side by side from tablet width up, one to a row on a phone. */
.strength-inputs__held {
  gap: var(--space-2);
}

.strength-inputs__held :deep(.segmented__option) {
  padding: 0 var(--space-2);
  font-size: var(--text-size-sm);
  line-height: 1.2;
}

@media (max-width: 640px) {
  .strength-inputs__row {
    grid-template-columns: minmax(0, 1fr);
  }

  .strength-inputs__held {
    flex-direction: column;
  }
}
</style>

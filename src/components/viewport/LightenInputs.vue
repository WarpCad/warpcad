<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The inputs of the analysis panel's **Lighten** (`TODO/ui-210`): the held face, the loaded face with its
 * force and direction, the faces to keep solid (several may be pressed), the face on the print bed
 * (`TODO/ui-214`), how much of the volume to keep, the material, and **Lighten**. While it works the button becomes a progress bar with **Stop**. The
 * faces are chosen, never typed; `lighten_part` takes them by name. Everything is UI state in
 * `stores/analysisPanel.js`: nothing is written until **Apply**, which the panel shows with the result.
 */
import { computed } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import FieldLabel from '../controls/FieldLabel.vue'
import NumberField from '../controls/NumberField.vue'
import RangeInput from '../controls/RangeInput.vue'
import SegmentedToggle from '../controls/SegmentedToggle.vue'
import SelectInput from '../controls/SelectInput.vue'
import SideChooser from '../controls/SideChooser.vue'
import RunProgress from './RunProgress.vue'
import { KEEP_PERCENT, useAnalysisPanelStore } from '../../stores/analysisPanel.js'
import { LOAD_DIRECTION_OPTIONS as DIRECTIONS, LOAD_UNIT_OPTIONS as UNITS, PRINT_MATERIAL_OPTIONS as MATERIALS } from './analysisChoices.js'

const panel = useAnalysisPanelStore()
const inputs = panel.lightenInputs

/** A load that was typed and is not above zero: shown invalid, never run. */
const notPositive = (/** @type {number | null} */ value) => value !== null && !(value > 0)
/** The same face held and loaded: nothing to carry, so Lighten stays off and the line says why. */
const sameFace = computed(() => inputs.heldSide !== '' && inputs.heldSide === inputs.loadSide)
</script>

<template>
  <form class="lighten-inputs" data-testid="analysis-panel-lighten-inputs" @submit.prevent="panel.check()">
    <div class="lighten-inputs__field">
      <span class="lighten-inputs__caption">Held face</span>
      <SideChooser v-model="inputs.heldSide" label="Held face" testid="analysis-panel-lighten-held" />
    </div>
    <div class="lighten-inputs__field">
      <span class="lighten-inputs__caption">Load face</span>
      <SideChooser v-model="inputs.loadSide" label="Load face" testid="analysis-panel-lighten-load-face" />
      <p v-if="sameFace" class="lighten-inputs__hint" data-testid="analysis-panel-lighten-same">Load a different face from the one that is held.</p>
    </div>
    <div class="lighten-inputs__row">
      <FieldLabel>
        Force
        <NumberField v-model="inputs.load" nullable :step="1" :invalid="notPositive(inputs.load)" placeholder="required" data-testid="analysis-panel-lighten-force" />
      </FieldLabel>
      <div class="lighten-inputs__field">
        <span class="lighten-inputs__caption">Unit</span>
        <SegmentedToggle v-model="inputs.unit" :options="UNITS" label="Force unit" testid="analysis-panel-lighten-unit" />
      </div>
      <FieldLabel>
        Direction
        <SelectInput v-model="inputs.direction" data-testid="analysis-panel-lighten-direction">
          <option v-for="option in DIRECTIONS" :key="option.value" :value="option.value">{{ option.label }}</option>
        </SelectInput>
      </FieldLabel>
    </div>
    <div class="lighten-inputs__field">
      <span class="lighten-inputs__caption">Keep solid</span>
      <SideChooser v-model="inputs.keepSides" multiple label="Keep solid" testid="analysis-panel-lighten-keep-solid" />
      <p v-if="inputs.keepSides.length === 0" class="lighten-inputs__hint" data-testid="analysis-panel-lighten-keep-hint">Tap every face that must stay, at least one: where it is bolted, or where something sits on it.</p>
    </div>
    <div class="lighten-inputs__field">
      <span class="lighten-inputs__caption">Prints on</span>
      <SideChooser v-model="inputs.bedSide" label="Prints on" testid="analysis-panel-lighten-bed" />
      <p class="lighten-inputs__hint">The face on the print bed. −Z is as it sits now.</p>
    </div>
    <div class="lighten-inputs__field">
      <span class="lighten-inputs__caption">Keep, % of its volume</span>
      <div class="lighten-inputs__keep">
        <RangeInput v-model="inputs.keepPercent" :min="KEEP_PERCENT.min" :max="KEEP_PERCENT.max" step="1" aria-label="Keep, percent of its volume" data-testid="analysis-panel-lighten-keep" />
        <NumberField
          v-model="inputs.keepPercent"
          class="lighten-inputs__percent"
          integer
          :min="KEEP_PERCENT.min"
          :max="KEEP_PERCENT.max"
          aria-label="Keep, percent of its volume, typed"
          data-testid="analysis-panel-lighten-keep-percent"
        />
      </div>
    </div>
    <div class="lighten-inputs__field">
      <span class="lighten-inputs__caption">Material</span>
      <SegmentedToggle v-model="inputs.material" :options="MATERIALS" label="Material" testid="analysis-panel-lighten-material" />
    </div>
    <RunProgress v-if="panel.status === 'running'" label="Lightening" />
    <BaseButton v-else type="submit" variant="primary" :disabled="!panel.canCheck" data-testid="analysis-panel-lighten-run">Lighten</BaseButton>
  </form>
</template>

<style scoped>
.lighten-inputs {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.lighten-inputs__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.3fr);
  gap: var(--space-2);
  align-items: end;
}

.lighten-inputs__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}

.lighten-inputs__caption {
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.lighten-inputs__hint {
  margin: 0;
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

.lighten-inputs__keep {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 5rem;
  gap: var(--space-3);
  align-items: center;
}

@media (max-width: 640px) {
  .lighten-inputs__row,
  .lighten-inputs__keep {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

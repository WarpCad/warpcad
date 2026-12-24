<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The inputs of the analysis panel's **Stress analysis** (`TODO/ui-209`): Stress or Vibration, the held
 * face, for Stress the loaded face with its force and direction, the material, whether the part holds or
 * hangs over a person, and **Run**. While a run is in flight the button becomes a progress bar with
 * **Stop**. The faces are chosen, never typed (`controls/SideChooser.vue`); the tool takes them by name.
 * Everything is UI state in `stores/analysisPanel.js`, never the document.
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
import { LOAD_DIRECTION_OPTIONS as DIRECTIONS, LOAD_UNIT_OPTIONS as UNITS } from './analysisChoices.js'

const panel = useAnalysisPanelStore()
const load = ref(/** @type {{ focus: () => void } | null} */ (null))
const inputs = panel.stressInputs

const MODES = [
  { value: 'static', label: 'Stress', title: 'Where the part is stressed under a load' },
  { value: 'modal', label: 'Vibration', title: 'How the part vibrates: its lowest frequencies' },
]

const MATERIALS = [
  { value: 'pla', label: 'PLA' },
  { value: 'petg', label: 'PETG' },
]

const stress = computed(() => inputs.mode === 'static')
const running = computed(() => panel.status === 'running')
const percent = computed(() => Math.round(Math.max(0, Math.min(1, panel.progress)) * 100))
/** A load that was typed and is not above zero: shown invalid, never run. */
const notPositive = (/** @type {number | null} */ value) => value !== null && !(value > 0)
/** The same face held and loaded: nothing to solve, so Run stays off and the line says why. */
const sameFace = computed(() => stress.value && inputs.heldSide !== '' && inputs.heldSide === inputs.loadSide)

onMounted(() => load.value?.focus())
</script>

<template>
  <form class="stress-inputs" data-testid="analysis-panel-stress-inputs" @submit.prevent="panel.check()">
    <SegmentedToggle v-model="inputs.mode" :options="MODES" label="Analysis" testid="analysis-panel-stress-mode" />
    <div class="stress-inputs__field">
      <span class="stress-inputs__caption">Held face</span>
      <SideChooser v-model="inputs.heldSide" label="Held face" testid="analysis-panel-stress-held" />
      <p v-if="inputs.heldSide === ''" class="stress-inputs__hint">Tap the face that is held still: a part held nowhere would just fly away.</p>
    </div>
    <template v-if="stress">
      <div class="stress-inputs__field">
        <span class="stress-inputs__caption">Load face</span>
        <SideChooser v-model="inputs.loadSide" label="Load face" testid="analysis-panel-stress-load-face" />
        <p v-if="sameFace" class="stress-inputs__hint" data-testid="analysis-panel-stress-same">Load a different face from the one that is held.</p>
      </div>
      <div class="stress-inputs__row">
        <FieldLabel>
          Force
          <NumberField ref="load" v-model="inputs.load" nullable submit :step="1" :invalid="notPositive(inputs.load)" placeholder="required" data-testid="analysis-panel-stress-force" />
        </FieldLabel>
        <div class="stress-inputs__field">
          <span class="stress-inputs__caption">Unit</span>
          <SegmentedToggle v-model="inputs.unit" :options="UNITS" label="Force unit" testid="analysis-panel-stress-unit" />
        </div>
        <FieldLabel>
          Direction
          <SelectInput v-model="inputs.direction" data-testid="analysis-panel-stress-direction">
            <option v-for="option in DIRECTIONS" :key="option.value" :value="option.value">{{ option.label }}</option>
          </SelectInput>
        </FieldLabel>
      </div>
    </template>
    <div class="stress-inputs__field">
      <span class="stress-inputs__caption">Material</span>
      <SegmentedToggle v-model="inputs.material" :options="MATERIALS" label="Material" testid="analysis-panel-stress-material" />
    </div>
    <div v-if="stress" class="stress-inputs__checks">
      <CheckboxRow v-model="inputs.holdsPerson" data-testid="analysis-panel-stress-person">Holds a person</CheckboxRow>
      <CheckboxRow v-model="inputs.overhead" data-testid="analysis-panel-stress-overhead">Over a person</CheckboxRow>
    </div>
    <div v-if="running" class="stress-inputs__run" data-testid="analysis-panel-stress-running">
      <div
        class="stress-inputs__bar"
        role="progressbar"
        aria-label="Analysing"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="percent"
        data-testid="analysis-panel-progress"
        :data-percent="percent"
      >
        <span class="stress-inputs__fill" :style="{ width: `${percent}%` }" />
      </div>
      <span class="stress-inputs__percent">{{ percent }}%</span>
      <BaseButton data-testid="analysis-panel-stop" @click="panel.stop()">Stop</BaseButton>
    </div>
    <BaseButton v-else type="submit" variant="primary" :disabled="!panel.canCheck" data-testid="analysis-panel-stress-run">Run</BaseButton>
  </form>
</template>

<style scoped>
.stress-inputs {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.stress-inputs__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.3fr);
  gap: var(--space-2);
  align-items: end;
}

.stress-inputs__checks {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-4);
}

.stress-inputs__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}

.stress-inputs__caption {
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.stress-inputs__hint {
  margin: 0;
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

.stress-inputs__run {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.stress-inputs__bar {
  flex: 1;
  min-width: 0;
  height: 10px;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-pill);
  background: var(--surface-0);
}

.stress-inputs__fill {
  display: block;
  height: 100%;
  background: var(--accent);
  transition: width 0.15s linear;
}

.stress-inputs__percent {
  min-width: 3ch;
  font-size: var(--text-size-sm);
  font-variant-numeric: tabular-nums;
  color: var(--text-2);
}

@media (prefers-reduced-motion: reduce) {
  .stress-inputs__fill {
    transition: none;
  }
}

@media (max-width: 640px) {
  .stress-inputs__row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

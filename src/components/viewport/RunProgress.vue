<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * A long analysis under way (`TODO/ui-209`, shared with Lighten in `TODO/ui-210`): the progress bar, the
 * percent, **Stop** and, when the run says, what it is doing, in the place of the form's run button. It reads `stores/analysisPanel.js`.
 *
 * Lighten's row also offers **Use the mesh now** once its mesh is ready (`TODO/FIND-ui-216`); Stress analysis never does.
 */
import { computed } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import { useAnalysisPanelStore } from '../../stores/analysisPanel.js'

defineProps({
  /** What is running, for a screen reader. */
  label: { type: String, required: true },
})

const panel = useAnalysisPanelStore()
const percent = computed(() => Math.round(Math.max(0, Math.min(1, panel.progress)) * 100))
</script>

<template>
  <div class="run-progress" :class="{ 'run-progress--offer': panel.meshReady }">
    <div
      class="run-progress__bar"
      role="progressbar"
      :aria-label="label"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="percent"
      data-testid="analysis-panel-progress"
      :data-percent="percent"
    >
      <span class="run-progress__fill" :style="{ width: `${percent}%` }" />
    </div>
    <span class="run-progress__percent">{{ percent }}%</span>
    <BaseButton data-testid="analysis-panel-stop" @click="panel.stop()">Stop</BaseButton>
    <BaseButton v-if="panel.meshReady" data-testid="analysis-panel-use-mesh" @click="panel.useMeshNow()">Use the mesh now</BaseButton>
    <span v-if="panel.stage" class="run-progress__stage" role="status" data-testid="analysis-panel-stage">{{ panel.stage }}</span>
  </div>
</template>

<style scoped>
.run-progress {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
}

/* While there is a choice to make, the row stays at the sheet's foot, above the panel's own held buttons
   (`TODO/ui-225`, one tap target high): the form above it is longer than a phone's sheet. */
.run-progress--offer {
  position: sticky;
  bottom: var(--tap);
  padding-block: var(--space-2);
  background: var(--surface-1);
}

/* Its own row under the bar. */
.run-progress__stage {
  flex-basis: 100%;
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.run-progress__bar {
  flex: 1;
  /* A second button (Use the mesh now) wraps to the next line rather than squeeze the bar away. */
  min-width: 8rem;
  height: 10px;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-pill);
  background: var(--surface-0);
}

.run-progress__fill {
  display: block;
  height: 100%;
  background: var(--accent);
  transition: width 0.15s linear;
}

.run-progress__percent {
  min-width: 3ch;
  font-size: var(--text-size-sm);
  font-variant-numeric: tabular-nums;
  color: var(--text-2);
}

@media (prefers-reduced-motion: reduce) {
  .run-progress__fill {
    transition: none;
  }
}
</style>

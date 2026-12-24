<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * A long analysis under way (`TODO/ui-209`, shared with Lighten in `TODO/ui-210`): the progress bar, the
 * percent and **Stop**, in the place of the form's run button. It reads `stores/analysisPanel.js`.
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
  <div class="run-progress">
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
  </div>
</template>

<style scoped>
.run-progress {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.run-progress__bar {
  flex: 1;
  min-width: 0;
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

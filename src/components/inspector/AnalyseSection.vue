<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The Inspector's **Analyse** section (`TODO/ui-206`): one button per analysis a person can run on the
 * one selected body without the Assistant. Each opens the analysis panel over the viewport
 * (`viewport/AnalysisPanel.vue`, `stores/analysisPanel.js`), which runs the tool the Assistant would.
 *
 * The Inspector mounts it only for exactly one whole body (not a drilled-into part), so its buttons
 * need no disabled state of their own: the selection gate is the Inspector's. Pressing the button of
 * the analysis already open closes it. **Lighten** (`TODO/ui-210`) is last: it is the one that can change the project.
 */
import BaseButton from '../controls/BaseButton.vue'
import SectionHeading from '../display/SectionHeading.vue'
import { useAnalysisPanelStore } from '../../stores/analysisPanel.js'

const props = defineProps({
  bodyId: { type: String, required: true },
})

const panel = useAnalysisPanelStore()

/** @param {import('../../stores/analysisPanel.js').AnalysisKind} kind */
const isOpen = (kind) => panel.kind === kind && panel.bodyId === props.bodyId

/** @param {import('../../stores/analysisPanel.js').AnalysisKind} kind */
function toggle(kind) {
  if (isOpen(kind)) panel.close()
  else panel.start(kind, props.bodyId)
}
</script>

<template>
  <section class="inspector__section analyse" data-testid="inspector-analyse">
    <SectionHeading class="inspector__section-title">Analyse</SectionHeading>
    <div class="analyse__buttons">
      <BaseButton
        data-testid="inspector-analyse-tipping"
        :pressed="isOpen('tipping')"
        :aria-expanded="isOpen('tipping') ? 'true' : 'false'"
        title="Will it tip? — the angle this part tips over at, standing on a level surface"
        @click="toggle('tipping')"
      >
        Will it tip?
      </BaseButton>
      <BaseButton
        data-testid="inspector-analyse-hull"
        :pressed="isOpen('hull')"
        :aria-expanded="isOpen('hull') ? 'true' : 'false'"
        title="Where does it float? — the waterline, stability and hull speed of a boat hull"
        @click="toggle('hull')"
      >
        Where does it float?
      </BaseButton>
      <BaseButton
        data-testid="inspector-analyse-strength"
        :pressed="isOpen('strength')"
        :aria-expanded="isOpen('strength') ? 'true' : 'false'"
        title="Strength check — where a bar held one way and loaded another is most stressed, and the margin in PLA and PETG"
        @click="toggle('strength')"
      >
        Strength check
      </BaseButton>
      <BaseButton
        data-testid="inspector-analyse-stress"
        :pressed="isOpen('stress')"
        :aria-expanded="isOpen('stress') ? 'true' : 'false'"
        title="Stress analysis — where the whole part is stressed under a load, or how it vibrates; it takes a few seconds"
        @click="toggle('stress')"
      >
        Stress analysis
      </BaseButton>
      <BaseButton
        data-testid="inspector-analyse-wing"
        :pressed="isOpen('wing')"
        :aria-expanded="isOpen('wing') ? 'true' : 'false'"
        title="Wing loads — a model wing's lift, root shear and bending moment, stall speed and, with a spar, its stress"
        @click="toggle('wing')"
      >
        Wing loads
      </BaseButton>
      <BaseButton
        data-testid="inspector-analyse-lighten"
        :pressed="isOpen('lighten')"
        :aria-expanded="isOpen('lighten') ? 'true' : 'false'"
        title="Lighten — remove the material the loads do not need; you see the result before it changes the project"
        @click="toggle('lighten')"
      >
        Lighten
      </BaseButton>
    </div>
  </section>
</template>

<style scoped>
.analyse__buttons {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
</style>

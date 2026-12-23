<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **analysis panel** (`TODO/ui-206`, `stores/analysisPanel.js`): what the Inspector's Analyse
 * section opens. It shows the tool's own result for the one selected body, laid out by
 * `src/ai/analysisCard.js`: the verdict, the numbers with their units, the tool's sentences, and the
 * assumptions and what was not checked, folded. Nothing is worked out here.
 *
 * **Show on part** puts `ui-205`'s marker on the edge it tips over (and draws the edge); **Tilt it**
 * opens the Tilt test on that edge at the tip angle. Non-modal, so the view still orbits and pans.
 * From tablet width up it sits under the Operations toolbar; on a phone it is a short sheet along the
 * bottom, above the Library and Inspector tabs; it steps aside while the Inspector's sheet is open, so
 * the part can be edited, and comes back when the sheet folds.
 */
import { computed } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import ErrorLine from '../display/ErrorLine.vue'
import BaseSheet from '../layout/BaseSheet.vue'
import AnalysisCardBody from '../display/AnalysisCardBody.vue'
import HullInputs from './HullInputs.vue'
import StrengthInputs from './StrengthInputs.vue'
import { analysisCardOf, hullPanelCardOf, tippingCardOf } from '../../ai/analysisCard.js'
import { useBelowToolbar } from '../../composables/useBelowToolbar.js'
import { useAnalysisMarkerStore } from '../../stores/analysisMarker.js'
import { PANEL_MARKER_ID, useAnalysisPanelStore } from '../../stores/analysisPanel.js'

const panel = useAnalysisPanelStore()
const marker = useAnalysisMarkerStore()

const card = computed(() => (panel.kind === 'tipping' ? tippingCardOf(panel.result) : panel.kind === 'hull' ? hullPanelCardOf(panel.result) : null))
/** `TODO/ui-208`: a strength result, as the Assistant's card reads it (one template, `AnalysisCardBody`). */
const strengthCard = computed(() => (panel.kind === 'strength' ? analysisCardOf(panel.result) : null))
/** Whatever the open kind shows: what Show on part marks, and what the assumptions come from. */
const shownCard = computed(() => card.value ?? strengthCard.value)
const shown = computed(() => marker.isShown(PANEL_MARKER_ID))

function toggleMarker() {
  const value = shownCard.value
  if (value === null || value.pointMm === null) return
  if (shown.value) {
    marker.hide()
    return
  }
  marker.show({ itemId: PANEL_MARKER_ID, bodyId: panel.bodyId, pointMm: value.pointMm, label: value.label, pathsMm: value.pathsMm, caption: value.caption })
}

const anchor = useBelowToolbar(() => panel.open)
</script>

<template>
  <BaseSheet
    :open="panel.open && !panel.covered"
    tier="dock"
    class="analysis-panel"
    testid="analysis-panel"
    :title="panel.title"
    :help-topic="panel.helpTopic"
    :style="anchor"
    :data-kind="panel.kind ?? ''"
    :data-status="panel.status"
    @escape="panel.close()"
  >
    <HullInputs v-if="panel.kind === 'hull'" />
    <StrengthInputs v-else-if="panel.kind === 'strength'" />
    <ErrorLine v-if="panel.status === 'failed'" class="analysis-panel__error" :text="panel.error ?? ''" data-testid="analysis-panel-error" />
    <template v-else-if="card">
      <p class="analysis-panel__verdict" :class="`analysis-panel__verdict--${card.verdict.toLowerCase()}`" :data-stale="panel.stale ? 'true' : 'false'" role="status" aria-live="polite" data-testid="analysis-panel-verdict">
        {{ card.verdict }}
      </p>
      <dl class="analysis-panel__numbers" :data-stale="panel.stale ? 'true' : 'false'">
        <div v-for="entry in card.numbers" :key="entry.label" class="analysis-panel__number">
          <dt>{{ entry.label }}</dt>
          <dd data-testid="analysis-panel-number" :data-label="entry.label">{{ entry.value }}</dd>
        </div>
      </dl>
      <p class="analysis-panel__summary" data-testid="analysis-panel-summary">{{ card.summary }}</p>
      <p v-if="card.note" class="analysis-panel__summary" data-testid="analysis-panel-note">{{ card.note }}</p>
      <details class="analysis-panel__list" data-testid="analysis-panel-assumptions">
        <summary>Assumptions</summary>
        <ul>
          <li v-for="line in card.assumptions" :key="line">{{ line }}</li>
        </ul>
      </details>
      <details class="analysis-panel__list" data-testid="analysis-panel-not-checked">
        <summary>Not checked</summary>
        <ul>
          <li v-for="line in card.notChecked" :key="line">{{ line }}</li>
        </ul>
      </details>
    </template>
    <template v-else-if="strengthCard">
      <AnalysisCardBody :card="strengthCard" prefix="analysis-panel" compact :data-stale="panel.stale ? 'true' : 'false'" data-testid="analysis-panel-strength-result" />
      <details class="analysis-panel__list" data-testid="analysis-panel-assumptions">
        <summary>Assumptions</summary>
        <ul>
          <li v-for="line in strengthCard.assumptions" :key="line">{{ line }}</li>
        </ul>
      </details>
      <details class="analysis-panel__list" data-testid="analysis-panel-not-checked">
        <summary>Not checked</summary>
        <ul>
          <li v-for="line in strengthCard.notChecked" :key="line">{{ line }}</li>
        </ul>
      </details>
    </template>
    <div class="analysis-panel__actions">
      <BaseButton v-if="shownCard && shownCard.pointMm" data-testid="analysis-panel-show-on-part" :pressed="shown" @click="toggleMarker()">
        {{ shown ? 'Hide marker' : 'Show on part' }}
      </BaseButton>
      <BaseButton v-if="card && card.tilt" data-testid="analysis-panel-tilt-it" title="Open the Tilt test on the edge it tips over, at the tip angle" @click="panel.tiltIt()">
        Tilt it
      </BaseButton>
      <BaseButton variant="primary" data-testid="analysis-panel-done" @click="panel.close()">Done</BaseButton>
    </div>
  </BaseSheet>
</template>

<style scoped>
/* Tablet and laptop: hung under the Operations toolbar, at the view's left (the Tilt test's place). */
body :global(.sheet.analysis-panel) {
  top: var(--layout-below-top);
  right: auto;
  bottom: auto;
  left: var(--layout-below-left);
  width: min(340px, calc(100vw - 32px));
  max-height: calc(100dvh - var(--layout-below-top) - 8px);
  overflow-y: auto;
  border-radius: var(--radius-lg);
  background: var(--surface-1);
  padding: var(--space-3) var(--space-4);
  gap: var(--space-2);
}

/* The hull's three inputs sit on one row, so its panel is a little wider (a phone keeps its full width). */
@media (min-width: 641px) {
  body :global(.sheet.analysis-panel[data-kind='hull']) {
    width: min(400px, calc(100vw - 32px));
  }

  /* The strength form has three choices on a row, so it is wider again. */
  body :global(.sheet.analysis-panel[data-kind='strength']) {
    width: min(460px, calc(100vw - 32px));
  }
}

.analysis-panel__error {
  margin: 0;
  font-size: var(--text-size-sm);
}

.analysis-panel__verdict {
  margin: 0;
  font-size: var(--text-size-lg);
  font-weight: var(--weight-medium);
}

.analysis-panel__verdict--falls,
.analysis-panel__verdict--balances,
.analysis-panel__verdict--capsizes,
.analysis-panel__verdict--sinks {
  color: var(--danger);
}

[data-stale='true'] {
  opacity: 0.55;
}

.analysis-panel__numbers {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2) var(--space-3);
  margin: 0;
}

.analysis-panel__number dt {
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

.analysis-panel__number dd {
  margin: 0;
  font-size: var(--text-size-md);
  font-variant-numeric: tabular-nums;
}

.analysis-panel__summary {
  margin: 0;
  font-size: var(--text-size-sm);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.analysis-panel__list {
  font-size: var(--text-size-sm);
}

/* The fold's row is a full tap target. */
.analysis-panel__list > summary {
  display: flex;
  align-items: center;
  min-height: var(--tap);
  cursor: pointer;
  color: var(--text-2);
}

.analysis-panel__list ul {
  margin: 0;
  padding-left: var(--space-4);
  line-height: 1.4;
}

.analysis-panel__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}

/* Phone: a short sheet along the bottom, scrolling inside itself. It docks above the Library tab and
   the Inspector's tab both: one body is always selected while it is open, so the Inspector's tab is
   always there, and it must stay reachable to edit the part under the panel. */
@media (max-width: 640px) {
  body :global(.sheet.analysis-panel) {
    top: auto;
    bottom: calc(var(--layout-library-tab-height) + var(--layout-inspector-tab-height));
    left: 0;
    width: 100%;
    max-height: 50dvh;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  }

  .analysis-panel__summary {
    font-size: var(--text-size-xs);
  }
}
</style>

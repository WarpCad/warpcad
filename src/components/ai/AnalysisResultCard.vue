<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * A `check_strength` result as a card under its activity row (`TODO/ui-205`): the headline numbers
 * with their units, the margins, and **Show on part**, which frames the body and puts a marker with
 * a short label at the critical point (`stores/analysisMarker.js`, drawn by
 * `viewport/AnalysisMarker.vue`). The button reads **Hide marker** while the marker is shown.
 *
 * Everything on it is read from the tool's result by `src/ai/analysisCard.js`; nothing is
 * calculated here. A pressure result's fixed warning is shown in full, as a plain paragraph with
 * nothing to fold it, and the card has no verdict: a margin is not a pass. With no point in the
 * result there is nothing to mark, so there is no button. Pressing the button leaves the selection,
 * the Inspector and the document alone; on a small screen it drops a Tall Assistant sheet to Half so
 * the marker shows above it.
 *
 * A result that carries a field handle (`TODO/FIND-render-012`, from `analyse_stress`) colours the
 * body instead: the same button shows the field with its legend in the view (`stores/resultField.js`)
 * and marks the peak, and reads **Hide colours** while it is shown; the legend's **Close** does the same.
 */
import { computed } from 'vue'

import { analysisCardOf } from '../../ai/analysisCard.js'
import { resultFieldOf } from '../../core/analysis/resultField.js'
import { useAiChatStore } from '../../stores/aiChat.js'
import { useAnalysisMarkerStore } from '../../stores/analysisMarker.js'
import { useResultFieldStore } from '../../stores/resultField.js'
import BaseButton from '../controls/BaseButton.vue'

const props = defineProps({
  item: { type: /** @type {import('vue').PropType<import('../../ai/transcript.js').ToolItem>} */ (Object), required: true },
})

const chat = useAiChatStore()
const marker = useAnalysisMarkerStore()
const resultField = useResultFieldStore()

const card = computed(() => (props.item.status === 'ok' ? analysisCardOf(props.item.analysis) : null))
/** A field to colour the body by, still held (only the last few are kept). */
const hasField = computed(() => card.value !== null && card.value.fieldHandle !== '' && resultFieldOf(card.value.fieldHandle) !== null)
const markable = computed(() => card.value !== null && card.value.bodyId !== '' && (hasField.value || card.value.pointMm !== null))
const shown = computed(() => (hasField.value ? resultField.isShown(props.item.id) : marker.isShown(props.item.id)))

function toggle() {
  const value = card.value
  if (value === null) return
  if (hasField.value) {
    if (shown.value) {
      resultField.hide()
      return
    }
    if (!resultField.show({ itemId: props.item.id, handle: value.fieldHandle })) return
  } else {
    if (value.pointMm === null) return
    if (shown.value) {
      marker.hide()
      return
    }
    if (!marker.show({ itemId: props.item.id, bodyId: value.bodyId, pointMm: value.pointMm, label: value.label, pathsMm: value.pathsMm, caption: value.caption })) return
  }
  // The sheet covers the lower part of a small view at Tall: Half leaves the marker above it.
  if (chat.sheet === 'full') chat.setSheet('half')
}
</script>

<template>
  <section v-if="card" class="analysis-card" :aria-label="card.title" data-testid="analysis-card" :data-shown="shown ? 'true' : 'false'">
    <h3 class="analysis-card__title">{{ card.title }}</h3>
    <dl class="analysis-card__numbers">
      <div v-for="entry in card.numbers" :key="entry.label" class="analysis-card__number">
        <dt>{{ entry.label }}</dt>
        <dd data-testid="analysis-number">{{ entry.value }}</dd>
      </div>
    </dl>
    <p v-if="card.where" class="analysis-card__where" data-testid="analysis-where">{{ card.whereLead }} {{ card.where }}.</p>
    <ul v-if="card.margins.length > 0" class="analysis-card__margins" data-testid="analysis-margins">
      <li v-for="margin in card.margins" :key="margin.material">
        <strong>{{ margin.material }}</strong> margin {{ margin.value }}
      </li>
    </ul>
    <p v-if="card.margins.length > 0" class="analysis-card__note">
      Margin is the strength over the peak{{ card.orientation ? `, printed ${card.orientation}` : '' }}. No safety factor, and not a pass.
    </p>
    <p v-if="card.note" class="analysis-card__note" data-testid="analysis-note">{{ card.note }}</p>
    <p v-if="card.warning" class="analysis-card__warning" role="alert" data-testid="analysis-warning">{{ card.warning }}</p>
    <p v-if="card.loadTest" class="analysis-card__warning" data-testid="analysis-load-test">{{ card.loadTest }}</p>
    <BaseButton v-if="markable" class="analysis-card__show" data-testid="analysis-show-on-part" :pressed="shown" @click="toggle">
      {{ shown ? (hasField ? 'Hide colours' : 'Hide marker') : 'Show on part' }}
    </BaseButton>
  </section>
</template>

<style scoped>
.analysis-card {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  width: 100%;
  min-width: 0;
  margin-top: var(--space-2);
  padding: var(--space-4);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface-2);
  color: var(--text-1);
  font-size: var(--text-size-md);
  overflow-wrap: anywhere;
}

.analysis-card__title {
  margin: 0;
  font-size: var(--text-size-lg);
}

.analysis-card__numbers {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3) var(--space-6);
  margin: 0;
}

.analysis-card__number dt {
  color: var(--text-2);
  font-size: var(--text-size-sm);
}

.analysis-card__number dd {
  margin: 0;
  font-size: var(--text-size-lg);
  font-weight: var(--weight-medium);
}

.analysis-card__where,
.analysis-card__note {
  margin: 0;
}

.analysis-card__note {
  color: var(--text-2);
  font-size: var(--text-size-sm);
}

.analysis-card__margins {
  margin: 0;
  padding-left: var(--space-5);
}

.analysis-card__warning {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--danger);
  border-radius: var(--radius-md);
  line-height: 1.45;
}

.analysis-card__show {
  align-self: flex-start;
}
</style>

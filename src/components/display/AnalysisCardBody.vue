<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The body of a strength-check card (`TODO/ui-208`): the headline numbers with their units, where it is
 * most stressed, the margins, the fixed note, the pressure warning and the load-test line. It is the one
 * template the Assistant's chat card (`ai/AnalysisResultCard.vue`) and the Analyse panel
 * (`viewport/AnalysisPanel.vue`) both render, so the two readers show the same figures from one result.
 * Everything comes from `src/ai/analysisCard.js`; nothing is worked out here, and there is no verdict: a
 * margin is a ratio, not a pass.
 *
 * `prefix` names the test ids: `<prefix>-number`, `-where`, `-margins`, `-note`, `-warning`, `-load-test`
 * (`analysis` in the chat, `analysis-panel` in the panel). `compact` is the panel's two-column numbers.
 */
defineProps({
  card: { type: /** @type {import('vue').PropType<import('../../ai/analysisCard.js').AnalysisCard>} */ (Object), required: true },
  prefix: { type: String, default: 'analysis' },
  compact: { type: Boolean, default: false },
})
</script>

<template>
  <div class="card-body" :class="{ 'card-body--compact': compact }">
    <dl class="card-body__numbers">
      <div v-for="entry in card.numbers" :key="entry.label" class="card-body__number">
        <dt>{{ entry.label }}</dt>
        <dd :data-testid="`${prefix}-number`" :data-label="entry.label">{{ entry.value }}</dd>
      </div>
    </dl>
    <p v-if="card.where" class="card-body__where" :data-testid="`${prefix}-where`">{{ card.whereLead }} {{ card.where }}.</p>
    <ul v-if="card.margins.length > 0" class="card-body__margins" :data-testid="`${prefix}-margins`">
      <li v-for="margin in card.margins" :key="margin.material">
        <strong>{{ margin.material }}</strong> margin {{ margin.value }}
      </li>
    </ul>
    <p v-if="card.margins.length > 0" class="card-body__note">
      Margin is the strength over the peak{{ card.orientation ? `, printed ${card.orientation}` : '' }}. No safety factor, and not a pass.
    </p>
    <p v-if="card.note" class="card-body__note" :data-testid="`${prefix}-note`">{{ card.note }}</p>
    <p v-if="card.warning" class="card-body__warning" role="alert" :data-testid="`${prefix}-warning`">{{ card.warning }}</p>
    <p v-if="card.loadTest" class="card-body__warning" :data-testid="`${prefix}-load-test`">{{ card.loadTest }}</p>
    <p v-if="card.footnote" class="card-body__note" :data-testid="`${prefix}-footnote`">{{ card.footnote }}</p>
  </div>
</template>

<style scoped>
.card-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
}

.card-body__numbers {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3) var(--space-6);
  margin: 0;
}

.card-body--compact .card-body__numbers {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2) var(--space-3);
}

.card-body__number dt {
  color: var(--text-2);
  font-size: var(--text-size-sm);
}

.card-body--compact .card-body__number dt {
  font-size: var(--text-size-xs);
}

.card-body__number dd {
  margin: 0;
  font-size: var(--text-size-lg);
  font-weight: var(--weight-medium);
}

.card-body--compact .card-body__number dd {
  font-size: var(--text-size-md);
  font-variant-numeric: tabular-nums;
}

.card-body__where,
.card-body__note {
  margin: 0;
}

.card-body__note {
  color: var(--text-2);
  font-size: var(--text-size-sm);
}

.card-body__margins {
  margin: 0;
  padding-left: var(--space-5);
}

.card-body__warning {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--danger);
  border-radius: var(--radius-md);
  line-height: 1.45;
}
</style>

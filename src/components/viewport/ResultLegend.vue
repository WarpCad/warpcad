<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The legend chip while an analysis result colours a body (`TODO/FIND-render-012`): what the colours
 * are, the range from blue to red with its units, the peak, and two controls: **Deflection** (a
 * toggle, only when the result carries a displacement) draws the bend exaggerated, and **Close**
 * returns every body to its own colours and brings the transform gizmo back.
 *
 * Laid out only: the numbers come from `stores/resultField.js`, and the bar is drawn from the same
 * five `--result-scale-*` tokens the 3D view reads (`render/resultField.js`), so bar and part agree.
 *
 * At laptop and tablet width it is a narrow card in the column under the view cube: the Operations
 * toolbar's `max-width` always leaves that column free (`--layout-gizmo-reserve`, 150 to 220px), so
 * the card covers neither the toolbar, however many rows it wraps to, nor the cube, nor the Section
 * chip at the top centre. At phone width that column is too narrow, so it is a compact bar directly
 * under the toolbar, stopping short of the view cube's column and well above the navigation pad,
 * with **Close** at tap size.
 */
import { computed } from 'vue'

import BaseButton from '../controls/BaseButton.vue'

const props = defineProps({
  quantity: { type: String, default: '' },
  unit: { type: String, default: '' },
  min: { type: Number, default: Number.NaN },
  max: { type: Number, default: Number.NaN },
  peak: { type: Number, default: Number.NaN },
  deflection: { type: Boolean, default: false },
  canDeflect: { type: Boolean, default: false },
})

const emit = defineEmits(['toggle-deflection', 'close'])

/** @param {number} value @returns {string} Three significant figures, with the unit. */
const withUnit = (value) => `${Number(value.toPrecision(3))} ${props.unit}`.trim()

const hasValues = computed(() => Number.isFinite(props.min) && Number.isFinite(props.max))
const label = computed(() => `Result colours: ${props.quantity || 'value'}${props.unit ? ` in ${props.unit}` : ''}`)
</script>

<template>
  <section
    class="result-legend"
    role="group"
    :aria-label="label"
    data-testid="result-legend"
  >
    <div class="result-legend__key">
      <p v-if="quantity" class="result-legend__title">{{ quantity }}</p>
      <template v-if="hasValues">
        <span class="result-legend__scale" data-testid="result-legend-scale" aria-hidden="true"></span>
        <span class="result-legend__ends">
          <span data-testid="result-legend-min">{{ withUnit(min) }}</span>
          <span data-testid="result-legend-max">{{ withUnit(max) }}</span>
        </span>
      </template>
    </div>
    <div class="result-legend__actions">
      <p class="result-legend__peak" data-testid="result-legend-peak">{{ Number.isFinite(peak) ? `Peak ${withUnit(peak)}` : 'No values' }}</p>
      <BaseButton
        v-if="canDeflect"
        class="result-legend__deflection"
        :pressed="deflection"
        data-testid="result-field-deflection"
        @click="emit('toggle-deflection')"
      >
        Deflection
      </BaseButton>
      <BaseButton
        variant="quiet"
        class="result-legend__close"
        aria-label="Close result colours"
        data-testid="result-field-close"
        @click="emit('close')"
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
          <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none" />
        </svg>
      </BaseButton>
    </div>
  </section>
</template>

<style scoped>
/* Under the view cube's column (cube, Home and Views, the angle readout: about 155px from the top at
   laptop and 165px on a touch tablet), inside the toolbar's gizmo reserve. */
.result-legend {
  position: absolute;
  top: 172px;
  right: 12px;
  z-index: calc(var(--z-canvas-overlay) + 4);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  box-sizing: border-box;
  width: 172px;
  padding: var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface-glass);
  backdrop-filter: var(--blur-panel);
  box-shadow: var(--shadow-overlay);
  color: var(--text-1);
  font-size: var(--text-size-sm);
}

.result-legend__key {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.result-legend__title {
  margin: 0;
  font-weight: var(--weight-medium);
}

.result-legend__scale {
  display: block;
  width: 100%;
  height: 10px;
  box-sizing: border-box;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: linear-gradient(
    to right,
    var(--result-scale-0),
    var(--result-scale-1),
    var(--result-scale-2),
    var(--result-scale-3),
    var(--result-scale-4)
  );
}

.result-legend__ends {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
  color: var(--text-2);
  white-space: nowrap;
}

.result-legend__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.result-legend__peak {
  flex: 1 1 100%;
  margin: 0;
  font-weight: var(--weight-medium);
  white-space: nowrap;
}

.result-legend__close {
  min-width: var(--tap);
}

/*
 * Phone (`TODO/FIND-render-012`, Small-screen behavior): a compact bar along the top of the view,
 * under the Operations toolbar (`.ops`, about 100px tall at this width from 8px down), from the left
 * inset to the view cube's column (106px wide, 8px in), so it covers neither the cube nor the
 * navigation pad in the bottom-left corner. The title goes; the scale stretches to fill.
 */
@media (max-width: 640px) {
  .result-legend {
    top: 116px;
    left: 8px;
    right: 122px;
    width: auto;
    flex-direction: row;
    flex-wrap: wrap;
    gap: var(--space-1) var(--space-3);
    padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
  }

  .result-legend__title {
    display: none;
  }

  .result-legend__key {
    flex: 1 1 100%;
    padding-top: var(--space-2);
  }

  .result-legend__peak {
    flex: 0 1 auto;
  }

  .result-legend__actions {
    flex: 1 1 100%;
  }
}
</style>

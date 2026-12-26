<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Hinge between** panel (TODO/core-098). It is open while the operation waits for an edge
 * (`stores/hingeBetween.js`). It says what to do, offers the four Library kinds, Swap sides,
 * Hinge and Cancel, and shows a refusal in words. Escape cancels too. The 3D view draws the edges
 * and the preview (`composables/useHingeBetweenView.js`); this file only lays out the controls.
 *
 * Non-modal, so the view stays usable: a tap there picks an edge, and a drag orbits or pans.
 * On a phone it is a short bar along the bottom, above the Library tab, so it never covers the
 * middle of the view and never scrolls sideways. Wider, it floats over the view's lower middle.
 */
import { computed } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import SelectInput from '../controls/SelectInput.vue'
import BaseSheet from '../layout/BaseSheet.vue'
import { HINGE_BETWEEN_KINDS } from '../../core/hinge/between.js'
import { userReason } from '../../core/userReason.js'
import { useHingeBetweenStore } from '../../stores/hingeBetween.js'
import ErrorLine from '../display/ErrorLine.vue'

const hinge = useHingeBetweenStore()

/** What the panel asks for, or what the picked edge will do. */
const prompt = computed(() => {
  if (hinge.picked === null) return 'Tap an edge of either shape'
  return `Side A joins ${hinge.nameOf(hinge.sideAId)}, side B joins ${hinge.nameOf(hinge.sideBId)}`
})

const kindModel = computed({
  get: () => hinge.kindId,
  set: (id) => hinge.setKind(String(id)),
})
</script>

<template>
  <BaseSheet
    :open="hinge.armed"
    tier="dock"
    class="hinge-between"
    testid="hinge-between-panel"
    title="Hinge between"
    :data-picked="hinge.picked === null ? 'false' : 'true'"
    :data-kind="hinge.kindId"
    :data-swapped="hinge.swapped ? 'true' : 'false'"
    @escape="hinge.cancel()"
  >
    <p class="hinge-between__prompt" role="status" aria-live="polite" data-testid="hinge-between-prompt">{{ prompt }}</p>
    <div class="hinge-between__row">
      <label class="hinge-between__kind">
        <span class="hinge-between__label">Kind</span>
        <SelectInput v-model="kindModel" data-testid="hinge-between-kind" aria-label="Hinge kind">
          <option v-for="kind in HINGE_BETWEEN_KINDS" :key="kind.id" :value="kind.id">{{ kind.label }}</option>
        </SelectInput>
      </label>
      <BaseButton data-testid="hinge-between-swap" :pressed="hinge.swapped" title="Swap which shape each half joins" @click="hinge.swap()">
        Swap sides
      </BaseButton>
    </div>
    <ErrorLine v-if="hinge.error" class="hinge-between__error" data-testid="hinge-between-error" :text="hinge.error" />
    <div class="hinge-between__actions">
      <BaseButton variant="quiet" data-testid="hinge-between-cancel" @click="hinge.cancel()">Cancel</BaseButton>
      <BaseButton
        variant="primary"
        data-testid="hinge-between-commit"
        :disabled="!hinge.canCommit"
        :title="hinge.canCommit ? 'Hinge the two shapes together on this edge' : 'Tap an edge first'"
        @click="hinge.commit()"
      >
        Hinge
      </BaseButton>
    </div>
  </BaseSheet>
</template>

<style scoped>
/* Tablet and laptop: over the view's lower middle, clear of the toolbar, gizmo and chrome. */
body :global(.sheet.hinge-between) {
  right: auto;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  width: min(360px, calc(100vw - 32px));
  padding: var(--space-4) var(--space-5);
  border-radius: var(--radius-lg);
  background: var(--surface-glass);
  backdrop-filter: var(--blur-panel);
  gap: var(--space-3);
}

.hinge-between__prompt {
  margin: 0;
  font-size: var(--text-size-md);
  font-weight: var(--weight-medium);
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.hinge-between__row,
.hinge-between__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-3);
}

.hinge-between__actions {
  justify-content: flex-end;
}

.hinge-between__kind {
  display: flex;
  flex: 1 1 160px;
  min-width: 0;
  flex-direction: column;
  gap: var(--space-1);
}

/* WebKit ignores `min-height` on a natively drawn select (it measured 23px), so the tap height is
   explicit, as the Inspector's selects do (TODO/ui-101). */
.hinge-between__kind :deep(select) {
  width: 100%;
  min-width: 0;
  height: var(--tap);
}

.hinge-between__label {
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

.hinge-between__error {
  line-height: 1.4;
}

/* Tablet: the pane between the Library and the Inspector is narrow; lift clear of the chrome. */
@media (min-width: 641px) and (max-width: 1099px) {
  body :global(.sheet.hinge-between) {
    bottom: 232px;
  }
}

/*
 * Phone: a short bar along the bottom, above the Library tab, full width. Kind, Swap and
 * the two actions share rows so the bar stays low, and nothing reaches past the screen's edge.
 */
@media (max-width: 640px) {
  body :global(.sheet.hinge-between) {
    bottom: calc(var(--layout-library-tab-height) + var(--layout-app-strip-height));
    left: 0;
    transform: none;
    width: 100%;
    max-width: 100vw;
    box-sizing: border-box;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    padding: var(--space-3) var(--space-4);
    gap: var(--space-2);
    /* Solid, not glass: at this width it sits over the Inspector sheet, whose text would show through. */
    background: var(--surface-1);
    backdrop-filter: none;
  }

  .hinge-between__kind {
    flex-basis: 150px;
  }
}
</style>

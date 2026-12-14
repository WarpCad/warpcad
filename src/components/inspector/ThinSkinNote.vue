<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * "This cut leaves a skin 0.2 mm thick." (`TODO/FIND-ui-172`): part of the Inspector's selection
 * response for a Subtract result, so an accidental skin is noticed. Says nothing otherwise, and
 * never changes geometry.
 */
import { computed } from 'vue'

import { useThinSkin } from '../../composables/useThinSkin.js'
import { thinSkinText } from '../../core/thinSkin.js'

const props = defineProps({
  /** The selected body's id (its lineage root). */
  bodyId: { type: String, required: true },
})

const thicknessMm = useThinSkin(() => props.bodyId)
const text = computed(() => (thicknessMm.value === null ? '' : thinSkinText(thicknessMm.value)))
</script>

<template>
  <p v-if="text" class="thin-skin" data-testid="inspector-thin-skin" role="status">{{ text }}</p>
</template>

<style scoped>
.thin-skin {
  margin: 0;
  font-size: var(--text-size-sm);
  color: var(--warn);
  overflow-wrap: anywhere;
}
</style>

<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The banner for a project with steps this build can't build (`TODO/core-204`).
 *
 * - **Precondition**: the open project was loaded (Open, restore, Reload, a hosted or linked copy)
 *   with an active step that can't be built.
 * - **Trigger**: none; it shows with the project. **Show** (`unbuilt-banner-show`) opens History at
 *   the first such step, whose row has the reason and the usual Edit and Suppress. **✕** hides it
 *   until another project is loaded.
 * - **Feedback**: it names the steps, says the model is missing them and that they are still saved.
 *   It goes by itself once every step builds, is suppressed or is removed.
 *
 * Same in-flow slot as the merge banner, so a phone shows the words and not only the header's dot.
 */
import { useUnbuiltStore } from '../../stores/unbuilt.js'
import BaseButton from '../controls/BaseButton.vue'
import BaseBanner from './BaseBanner.vue'

const unbuilt = useUnbuiltStore()
</script>

<template>
  <div class="unbuilt-banner-slot" role="status" aria-live="polite">
    <BaseBanner v-if="unbuilt.text" tone="warn" data-testid="unbuilt-banner" text-testid="unbuilt-banner-text"
      >{{ unbuilt.text }} Nothing was removed from your project.<template #actions>
        <BaseButton narrow data-testid="unbuilt-banner-show" @click="unbuilt.show()">Show</BaseButton>
        <BaseButton
          variant="quiet"
          narrow
          data-testid="unbuilt-banner-dismiss"
          aria-label="Dismiss"
          title="Dismiss"
          @click="unbuilt.dismiss()"
        >
          ✕
        </BaseButton>
      </template>
    </BaseBanner>
  </div>
</template>

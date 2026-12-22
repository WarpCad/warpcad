// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Why the Section cut cannot be turned on right now (`TODO/FIND-ui-175`, `ui-203`): the one answer
 * the **Section** button in the navigation controls and the Shift+S shortcut in `SectionControl.vue`
 * both read, so they cannot disagree.
 */
import { computed, toValue } from 'vue'

import { useSectionViewStore } from '../stores/sectionView.js'
import { useSplitSheetStore } from '../stores/splitSheet.js'

/**
 * @param {import('vue').MaybeRefOrGetter<boolean>} sketching Whether the sketch editor owns the view.
 * @returns {import('vue').ComputedRef<string>} A sentence, or `''` when Section can be turned on.
 */
export function useSectionBlocked(sketching) {
  const section = useSectionViewStore()
  const split = useSplitSheetStore()
  return computed(() => {
    if (toValue(sketching)) return 'Section is unavailable while sketching'
    if (!section.hasBodies) return 'Add a body to cut it open'
    if (split.isOpen) return 'Close the Split sheet to use Section'
    return ''
  })
}

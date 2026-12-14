// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where a panel hangs under the Operations toolbar (tablet and laptop): the Tilt test's
 * (`TODO/ui-177`) and the Overlap list (`TODO/ui-176`). Watches the toolbar's size while open.
 *
 * @module composables/useBelowToolbar
 */

import { onBeforeUnmount, ref, watch } from 'vue'

/**
 * @param {() => boolean} isOpen
 * @returns {import('vue').Ref<{ '--layout-below-top': string, '--layout-below-left': string }>} The
 *   toolbar's lower left corner, as style variables for the panel.
 */
export function useBelowToolbar(isOpen) {
  const anchor = ref({ '--layout-below-top': '64px', '--layout-below-left': '12px' })
  /** @type {ResizeObserver | null} */
  let observer = null

  function measure() {
    const toolbar = document.querySelector('[data-testid="operations-toolbar"]')
    if (!toolbar) return
    const box = toolbar.getBoundingClientRect()
    anchor.value = { '--layout-below-top': `${Math.round(box.bottom + 8)}px`, '--layout-below-left': `${Math.round(box.left)}px` }
  }

  function unwatchToolbar() {
    observer?.disconnect()
    observer = null
    window.removeEventListener('resize', measure)
  }

  watch(isOpen, (open) => {
    if (!open) {
      unwatchToolbar()
      return
    }
    measure()
    const toolbar = document.querySelector('[data-testid="operations-toolbar"]')
    if (observer === null && toolbar && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure)
      observer.observe(toolbar)
      window.addEventListener('resize', measure)
    }
  })
  onBeforeUnmount(unwatchToolbar)

  return anchor
}

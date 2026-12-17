// SPDX-License-Identifier: AGPL-3.0-or-later
import { getCurrentScope, onScopeDispose, watch } from 'vue'

/**
 * One module-level stack of the overlays that are open, oldest first (`TODO/ui-110`). Escape
 * closes the TOP one only, so with a popover and the Help sheet over it the key closes whichever
 * opened last, not whichever registered its listener first.
 *
 * One capture-phase `keydown` listener on `window`, installed while the stack is non-empty. It
 * swallows Escape only when it closes something, so an Escape with nothing open still reaches
 * whatever else listens for it (the sketch Line chain's "finish chain", the History strip's
 * "leave preview").
 *
 * Two tiers (`TODO/ui-183`): a **transient** overlay (menu, popover, sheet, dialog) is above a
 * **persistent** mode (Section, the docked Assistant, History's preview) however they opened.
 * Escape closes the newest transient one; only with none open does it reach the newest persistent
 * mode.
 *
 * @type {Array<{ close: () => void, persistent: boolean }>}
 */
const stack = []
let listening = false

/**
 * Predicates for Escape handlers that must stay AHEAD of the stack (the sketch Line chain's
 * "finish the chain", `Viewport.vue`). While any returns true the stack leaves the key alone.
 *
 * Each gets the event, so a claim can be about what has focus: a text entry with an edit not yet
 * committed, a live placement.
 *
 * @type {Map<(event: KeyboardEvent) => boolean, boolean>} Claim -> whether it applies only when
 *   the key would close a persistent mode (a text entry in a popover still loses it to the popover).
 */
const yields = new Map()

/**
 * Let something outside the stack keep first claim on Escape while `claims()` is true.
 *
 * @param {(event: KeyboardEvent) => boolean} claims
 * @param {{ persistentOnly?: boolean }} [options]  `persistentOnly`: consulted only when the entry
 *   Escape would close is a persistent mode.
 * @returns {() => void} Unregister.
 */
export function registerEscapeYield(claims, options = {}) {
  yields.set(claims, options.persistentOnly === true)
  return () => void yields.delete(claims)
}

/**
 * {@link registerEscapeYield} for a component: unregisters when its scope ends.
 *
 * @param {(event: KeyboardEvent) => boolean} claims
 * @param {{ persistentOnly?: boolean }} [options]
 * @returns {void}
 */
export function useEscapeYield(claims, options) {
  const off = registerEscapeYield(claims, options)
  if (getCurrentScope()) onScopeDispose(off)
}

/** @returns {{ close: () => void, persistent: boolean } | undefined} The entry Escape closes. */
function topEntry() {
  for (let i = stack.length - 1; i >= 0; i -= 1) if (!stack[i].persistent) return stack[i]
  return stack[stack.length - 1]
}

/** @param {KeyboardEvent} event */
function onKeydown(event) {
  if (event.key !== 'Escape') return
  const top = topEntry()
  if (!top) return
  for (const [claims, persistentOnly] of yields) if ((!persistentOnly || top.persistent) && claims(event)) return
  event.preventDefault()
  event.stopImmediatePropagation()
  top.close()
}

function sync() {
  if (typeof window === 'undefined') return
  if (stack.length > 0 && !listening) {
    window.addEventListener('keydown', onKeydown, true)
    listening = true
  } else if (stack.length === 0 && listening) {
    window.removeEventListener('keydown', onKeydown, true)
    listening = false
  }
}

/**
 * Register an overlay on the stack while `isOpen()` is true. Position in the stack is the order
 * the overlays opened in. Call from `setup` (or inside an effect scope); it unregisters itself
 * when the scope ends.
 *
 * @param {() => boolean} isOpen
 * @param {() => void} close  Runs when Escape reaches this overlay at the top of the stack.
 * @param {{ persistent?: boolean }} [options]  `persistent`: a mode that stays on (Section, the
 *   docked Assistant), closed by Escape only when no transient overlay is open.
 * @returns {void}
 */
export function useOverlayStack(isOpen, close, options = {}) {
  const entry = { close: () => close(), persistent: options.persistent === true }
  const remove = () => {
    const at = stack.indexOf(entry)
    if (at !== -1) stack.splice(at, 1)
    sync()
  }
  const stop = watch(
    isOpen,
    (open) => {
      remove()
      if (open) {
        stack.push(entry)
        sync()
      }
    },
    { immediate: true, flush: 'sync' },
  )
  if (getCurrentScope()) {
    onScopeDispose(() => {
      stop()
      remove()
    })
  }
}

/**
 * How many overlays are open right now.
 *
 * @returns {number}
 */
export function overlayStackDepth() {
  return stack.length
}

/**
 * Empty the stack and drop the listener. For tests.
 *
 * @returns {void}
 */
export function resetOverlayStack() {
  stack.length = 0
  yields.clear()
  sync()
}

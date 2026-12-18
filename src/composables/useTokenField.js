// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The access-token field every connect dialog shares (`TODO/ui-187`): **uncontrolled**, so the
 * secret never enters a reactive ref, a `v-model`, a prop or an emit. The dialog binds the
 * returned `tokenInput` as the template ref of its `TextInput` (`ref="tokenInput"`), reads the
 * value only at submit through {@link read}, and calls {@link wipe} straight after.
 *
 * `tokenFilled` is a flag about the field (is it empty?), never its value.
 *
 * @module composables/useTokenField
 */

import { nextTick, ref } from 'vue'

/** The secret-field state for one dialog. */
export function useTokenField() {
  /** @type {import('vue').Ref<any>} The `TextInput` component instance, which exposes the input's `value`/`focus`. */
  const tokenInput = ref(null)
  /** Whether the field has anything in it. A flag about the field, never its value. */
  const tokenFilled = ref(false)

  /** The field's current text, for the one call that needs it. Never store or log the result. @returns {string} */
  function read() {
    return tokenInput.value?.value ?? ''
  }

  /** Empty the field and the flag. */
  function wipe() {
    if (tokenInput.value) tokenInput.value.value = ''
    tokenFilled.value = false
  }

  /** The field's `@input` handler. */
  function onInput() {
    tokenFilled.value = read() !== ''
  }

  /** Focus the field once the DOM has settled. */
  async function focus() {
    await nextTick()
    tokenInput.value?.focus()
  }

  return { tokenInput, tokenFilled, read, wipe, onInput, focus }
}

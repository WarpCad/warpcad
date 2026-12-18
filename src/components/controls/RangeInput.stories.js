// SPDX-License-Identifier: AGPL-3.0-or-later
import RangeInput from './RangeInput.vue'

/** @type {import('@storybook/vue3-vite').Meta} */
export default { title: 'controls/RangeInput', component: RangeInput }

export const Default = { args: { modelValue: 60, min: 0, max: 100, 'aria-label': 'Opacity' } }
export const Disabled = { args: { modelValue: 60, min: 0, max: 100, disabled: true, 'aria-label': 'Opacity' } }
